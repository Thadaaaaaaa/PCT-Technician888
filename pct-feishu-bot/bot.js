/**
 * ============================================================================
 * PCT -> Feishu Standalone RPA Bot (Playwright CDP — Zero Chrome Extension!)
 * ============================================================================
 * Why this works 100% on China Feishu Canvas Sheets (mi-p.feishu.cn/sheets/...):
 *   1. Uses Playwright's native Chromium DevTools Protocol (CDP) `filechooser`
 *      event — intercepts ANY file upload trigger from Feishu's Canvas/WASM UI
 *      and injects real local image/video files (`fileChooser.setFiles(...)`)
 *      without popping up the Windows file picker!
 *   2. Uses Playwright `keyboard.insertText(...)` — types "No", Order numbers,
 *      and Problem Descriptions cleanly regardless of Thai/English keyboard!
 *   3. Saves a clean local backup folder (`downloads/YYYY-MM-DD/ASTH.../`)
 *      for every case automatically.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const PORT = 4789;
const PCT_API_URL = 'https://script.google.com/macros/s/AKfycbz3NNqb8zRf_3xv-7ulNCYhPNufI-Ju_g96s6y-GiTJI0e7Vui3X1InccYWxbXaREje/exec';
const FEISHU_URL = 'https://mi-p.feishu.cn/sheets/ByETsEvWuhIPVRtSu7McB3TWnTg?sheet=837dc7';
const PROFILE_DIR = path.join(__dirname, 'feishu-profile');
const DOWNLOADS_DIR = path.join(__dirname, 'downloads');

fs.mkdirSync(PROFILE_DIR, { recursive: true });
fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });

const botState = {
  session: null,
  jobs: [],
  selectedJob: null,
  cols: [],
  armedColIdx: -1,
  lastEvent: 'พร้อมใช้งาน — กรุณาล็อกอิน PCT ด้านล่าง (และล็อกอิน Feishu ในหน้าต่างเบราว์เซอร์ที่เปิดขึ้นมา)',
  caseDir: ''
};

let feishuPage = null;

function extractDriveFileId(url) {
  const s = String(url || '');
  const m = s.match(/\/d\/([a-zA-Z0-9_-]+)/) || s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return m ? m[1] : '';
}

async function pctApi(action, payload = {}) {
  const resp = await fetch(PCT_API_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action,
      token: botState.session ? botState.session.token : '',
      payload
    })
  });
  const txt = await resp.text();
  return JSON.parse(txt);
}

function mapJobTo9Cols(j) {
  const f = j.forms || {};
  let photos = [];
  try { photos = JSON.parse(f.Photos_JSON || '[]'); } catch (_) {}
  const byTag = {};
  photos.forEach(p => { if (p && p.tag && p.url) byTag[p.tag] = p; });
  const mainTags = new Set(['MI_HOME_APP','SURVEY_PHOTO','RISK_WAIVER_IMG','LINE_OA_PHOTO','CLEANING_VIDEO','SERVICE_CHARGE_IMG','SLIP']);
  const otherPhotos = photos.filter(p => p && p.url && !mainTags.has(p.tag));
  const probDesc = String(f.Custom_Risk_Note || (j.formSummary && j.formSummary.problemDescription) || '').trim() || 'No';

  return [
    { idx: 0, code: '7.1', key: 'miHome',       col: 'Connected to Mi Home App？',      type: 'file',  items: byTag.MI_HOME_APP ? [byTag.MI_HOME_APP] : [], prefix: '1_MiHome', done: false, localPaths: [] },
    { idx: 1, code: '7.2', key: 'satisfaction', col: 'SatisfactionForm',                type: 'file',  items: byTag.SURVEY_PHOTO ? [byTag.SURVEY_PHOTO] : (f.Survey_Photo_URL ? [{ tag: 'SURVEY_PHOTO', url: f.Survey_Photo_URL }] : []), prefix: '2_SatisfactionForm', done: false, localPaths: [] },
    { idx: 2, code: '7.3', key: 'riskSig',      col: 'Service Order Signature',         type: 'file',  items: byTag.RISK_WAIVER_IMG ? [byTag.RISK_WAIVER_IMG] : [], prefix: '3_RiskWaiver', done: false, localPaths: [] },
    { idx: 3, code: '7.4', key: 'probDesc',     col: 'Problem description',             type: 'text',  text: probDesc, items: [], prefix: '4_ProblemDesc', done: false, localPaths: [] },
    { idx: 4, code: '7.5', key: 'lineOa',       col: 'Phone number on the User Manual', type: 'file',  items: byTag.LINE_OA_PHOTO ? [byTag.LINE_OA_PHOTO] : [], prefix: '5_LineOA', done: false, localPaths: [] },
    { idx: 5, code: '7.6', key: 'cleaning',     col: 'Video of cleaning the room',      type: 'file',  items: byTag.CLEANING_VIDEO ? [byTag.CLEANING_VIDEO] : [], prefix: '6_Cleaning', done: false, localPaths: [] },
    { idx: 6, code: '7.7', key: 'serviceChg',   col: 'Service Charge Form',             type: 'file',  items: byTag.SERVICE_CHARGE_IMG ? [byTag.SERVICE_CHARGE_IMG] : [], prefix: '7_ServiceCharge', done: false, localPaths: [] },
    { idx: 7, code: '7.8', key: 'invoiceSlip',  col: 'Invoice No',                      type: 'file',  items: byTag.SLIP ? [byTag.SLIP] : (j.Slip_Drive_URL ? [{ tag: 'SLIP', url: j.Slip_Drive_URL }] : []), prefix: '8_InvoiceSlip', done: false, localPaths: [] },
    { idx: 8, code: '7.9', key: 'others',       col: 'รูปอื่นๆ',                         type: 'multi', items: otherPhotos, prefix: '9_Other', done: false, localPaths: [] }
  ];
}

async function downloadFileToDisk(url, destDir, baseName) {
  const fid = extractDriveFileId(url);
  if (fid) {
    const res = await pctApi('fetchDriveFileBase64', { fileId: fid });
    if (res && res.ok && res.base64) {
      const mime = String(res.mimeType || 'image/jpeg');
      const ext = mime.includes('png') ? 'png' : (mime.includes('mp4') ? 'mp4' : (mime.includes('video') ? 'mp4' : 'jpg'));
      const fullPath = path.join(destDir, `${baseName}.${ext}`);
      fs.writeFileSync(fullPath, Buffer.from(res.base64, 'base64'));
      return fullPath;
    }
  }
  const direct = fid ? `https://lh3.googleusercontent.com/d/${fid}` : url;
  const r = await fetch(direct, { redirect: 'follow' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const mime = String(r.headers.get('content-type') || 'image/jpeg');
  const ext = mime.includes('png') ? 'png' : (mime.includes('mp4') ? 'mp4' : 'jpg');
  const fullPath = path.join(destDir, `${baseName}.${ext}`);
  fs.writeFileSync(fullPath, Buffer.from(await r.arrayBuffer()));
  return fullPath;
}

async function downloadSelectedCase() {
  const j = botState.selectedJob;
  if (!j) throw new Error('ยังไม่ได้เลือกใบงาน');
  const dateFolder = String(j.Service_Date || 'UnknownDate').slice(0, 10);
  const soFolder = String(j.SO_Number || j.Job_ID || 'JOB').replace(/[^\w-]/g, '');
  const caseDir = path.join(DOWNLOADS_DIR, dateFolder, soFolder);
  const othersDir = path.join(caseDir, '9_Other');
  fs.mkdirSync(othersDir, { recursive: true });
  botState.caseDir = caseDir;

  let totalSaved = 0;
  for (const c of botState.cols) {
    c.localPaths = [];
    if (!c.items.length) continue;
    for (let i = 0; i < c.items.length; i++) {
      const it = c.items[i];
      const targetDir = c.type === 'multi' ? othersDir : caseDir;
      const base = c.type === 'multi'
        ? `Other_${String(i + 1).padStart(2, '0')}_${it.tag || 'img'}`
        : `${c.prefix}_${it.tag || 'file'}`;
      try {
        const savedPath = await downloadFileToDisk(it.url, targetDir, base);
        c.localPaths.push(savedPath);
        totalSaved++;
      } catch (e) {
        console.warn('Download warning:', base, e.message);
      }
    }
  }
  // Auto-arm first column with files
  const firstFile = botState.cols.find(c => c.localPaths.length > 0);
  botState.armedColIdx = firstFile ? firstFile.idx : -1;
  botState.lastEvent = `✅ ดาวน์โหลดแล้ว ${totalSaved} ไฟล์ที่ ${caseDir}` + (firstFile ? ` | พร้อมแทรกช่อง ${firstFile.code} ${firstFile.col}` : '');
  return { totalSaved, caseDir };
}

function advanceNextArmed(fromIdx) {
  for (let i = fromIdx; i < botState.cols.length; i++) {
    const c = botState.cols[i];
    if (!c.done && c.localPaths && c.localPaths.length > 0) {
      botState.armedColIdx = i;
      botState.lastEvent = `🎯 พร้อมแทรกช่องถัดไป: ${c.code} ${c.col} (${c.localPaths.length} ไฟล์) — กดปุ่มแทรกไฟล์ใน Feishu ได้เลย!`;
      return;
    }
  }
  botState.armedColIdx = -1;
  botState.lastEvent = '🎉 แทรกไฟล์ครบทุกช่องที่มีรูปแล้ว! (ช่องไหนไม่มีไฟล์กดปุ่มพิมพ์ "No" ได้เลย)';
}

async function launchFeishuBrowser() {
  const ctx = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: false,
    viewport: null,
    args: ['--start-maximized']
  });
  feishuPage = ctx.pages()[0] || await ctx.newPage();

  // CDP Native FileChooser Interceptor — 100% reliable on Feishu Canvas!
  feishuPage.on('filechooser', async (fileChooser) => {
    const idx = botState.armedColIdx;
    const col = idx >= 0 ? botState.cols[idx] : null;
    if (!col || !col.localPaths || !col.localPaths.length) {
      botState.lastEvent = 'ℹ️ ไม่มีช่องที่เตรียมไว้ (เลือกไฟล์เองได้ตามปกติ)';
      return;
    }
    try {
      const filesToSend = fileChooser.isMultiple() ? col.localPaths : [col.localPaths[0]];
      await fileChooser.setFiles(filesToSend);
      col.done = true;
      console.log(`[INJECTED] ${col.code} ${col.col} -> ${filesToSend.length} file(s)`);
      advanceNextArmed(idx + 1);
    } catch (err) {
      botState.lastEvent = '❌ แทรกไฟล์ผิดพลาด: ' + err.message;
    }
  });

  await feishuPage.goto(FEISHU_URL, { waitUntil: 'domcontentloaded' });
  const ctrlPage = await ctx.newPage();
  await ctrlPage.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded' });
  console.log(`\n=============================================================`);
  console.log(`  PCT -> Feishu RPA Bot กำลังทำงาน!`);
  console.log(`  หน้าควบคุม (Control Panel): http://127.0.0.1:${PORT}/`);
  console.log(`  หน้า Feishu Sheet เปิดอยู่ในแท็บข้างๆ แล้ว`);
  console.log(`=============================================================\n`);
}

/* ============================================================
 * LOCAL CONTROL PANEL HTTP SERVER (http://127.0.0.1:4789)
 * ============================================================ */
function readJsonBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (_) { resolve({}); } });
  });
}

const CONTROL_HTML = `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8" />
<title>PCT → Feishu RPA Bot Control Panel</title>
<style>
  body { font-family: "Segoe UI", Tahoma, sans-serif; background:#F1F5F9; color:#0F172A; margin:0; padding:16px; }
  .wrap { max-width:900px; margin:0 auto; }
  .card { background:#fff; border:1px solid #CBD5E1; border-radius:12px; padding:16px; margin-bottom:14px; box-shadow:0 2px 10px rgba(15,23,42,.06); }
  h2 { margin:0 0 6px; color:#0F4C81; font-size:18px; }
  .row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
  input, select { padding:8px 10px; border:1px solid #CBD5E1; border-radius:8px; font-size:13px; }
  .btn { border:none; border-radius:8px; padding:8px 12px; font-size:13px; font-weight:700; cursor:pointer; }
  .btn-pri { background:#0F4C81; color:#fff; }
  .btn-suc { background:#059669; color:#fff; }
  .btn-out { background:#fff; color:#0F4C81; border:1px solid #93C5FD; }
  .btn-ghost { background:#E2E8F0; color:#1E293B; }
  .status { background:#EFF6FF; border:1px solid #93C5FD; color:#0369A1; padding:10px 12px; border-radius:10px; font-weight:700; font-size:13px; margin-bottom:12px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:10px; }
  .col-box { border:1.5px solid #E2E8F0; border-radius:10px; padding:10px; background:#F8FAFC; }
  .col-box.armed { border-color:#059669; background:#ECFDF5; box-shadow:0 0 0 2px rgba(5,150,105,.25); }
  .col-box.done { border-color:#93C5FD; background:#EFF6FF; }
  .badge { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; }
  .bg-g { background:#DCFCE7; color:#166534; }
  .bg-a { background:#FEF3C7; color:#92400E; }
  .bg-z { background:#E2E8F0; color:#475569; }
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <h2>🤖 PCT → Feishu RPA Bot (Playwright CDP — ไม่ใช้ Extension)</h2>
    <div style="font-size:12.5px;color:#475569;">แยกหน้าต่างนี้ออกไปวางข้างหน้าต่าง Feishu แล้วกดเลือกเคส → โหลดไฟล์ → แค่กดปุ่มแทรกไฟล์ใน Feishu บอทจะส่งรูปจริงเข้าเซลล์ทันที!</div>
  </div>
  <div id="status-bar" class="status">กำลังเชื่อมต่อ...</div>
  <div id="main-area"></div>
</div>
<script>
let st = null;
async function api(url, body) {
  const r = await fetch(url, body ? { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) } : {});
  return r.json();
}
async function refresh() {
  st = await api('/api/state');
  document.getElementById('status-bar').textContent = st.lastEvent || '';
  render();
}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function render() {
  const m = document.getElementById('main-area');
  if (!st.session) {
    m.innerHTML = \`<div class="card">
      <div style="font-weight:700;margin-bottom:8px;">เข้าสู่ระบบ PCT (ADMIN01 / ADMIN02)</div>
      <div class="row">
        <input id="uid" value="ADMIN01" placeholder="User ID" />
        <input id="pin" type="password" value="1111" placeholder="PIN" />
        <button class="btn btn-pri" onclick="doLogin()">🔐 เข้าสู่ระบบ</button>
      </div>
    </div>\`;
    return;
  }
  const curId = st.selectedJob ? st.selectedJob.Job_ID : '';
  const opts = (st.jobs||[]).map(j => \`<option value="\${esc(j.Job_ID)}" \${j.Job_ID===curId?'selected':''}>\${esc(j.SO_Number)} | \${esc(j.Customer_Name||'-')} (\${esc(j.Service_Date||'')})</option>\`).join('');
  let colsHtml = '';
  if (st.selectedJob) {
    colsHtml = \`
      <div class="row" style="margin-top:10px;">
        <button class="btn btn-pri" onclick="doDownload()">1. ⬇️ โหลดรูปเคสนี้ลงเครื่อง</button>
        <button class="btn btn-out" onclick="doFindInFeishu()">2. 🔍 ค้นหาแถว \${esc(st.selectedJob.SO_Number)} ใน Feishu</button>
        <button class="btn btn-ghost" onclick="doDisarm()">หยุดดักไฟล์ชั่วคราว</button>
      </div>
      <div class="grid" style="margin-top:12px;">
        \${(st.cols||[]).map(c => {
          const isArmed = st.armedColIdx === c.idx;
          const hasLocal = c.localPaths && c.localPaths.length > 0;
          const hasRemote = c.items && c.items.length > 0;
          return \`<div class="col-box \${isArmed?'armed':(c.done?'done':'')}">
            <div class="row" style="justify-content:space-between;">
              <strong style="font-size:12px;color:#0F4C81;">\${esc(c.code)} \${esc(c.col)}</strong>
              \${isArmed?'<span class="badge bg-g">🎯 พร้อมแทรก</span>':(c.done?'<span class="badge bg-g">✅ เสร็จ</span>':(hasRemote?'<span class="badge bg-a">'+c.items.length+' ไฟล์</span>':'<span class="badge bg-z">No</span>'))}
            </div>
            <div style="font-size:11.5px;color:#334155;margin:6px 0;">
              \${c.type==='text' ? esc(c.text||'No') : (hasLocal ? '✅ โหลดลงเครื่องแล้ว '+c.localPaths.length+' ไฟล์' : (hasRemote ? 'กดปุ่ม "1. โหลดรูปเคสนี้ลงเครื่อง" ก่อน' : 'ไม่มีไฟล์ -> ใส่ "No"'))}
            </div>
            <div class="row">
              \${c.type==='text' || !hasRemote
                ? \`<button class="btn btn-ghost" style="padding:4px 8px;font-size:11.5px;" onclick="doTypeText(\${c.idx})">⌨️ พิมพ์ "\${c.type==='text'?'ข้อความ':'No'}" ลง Feishu</button>\`
                : \`<button class="btn \${isArmed?'btn-suc':'btn-out'}" style="padding:4px 8px;font-size:11.5px;" onclick="doArm(\${c.idx})" \${hasLocal?'':'disabled'}>\${isArmed?'🎯 คลิกแทรกใน Feishu เลย!':'เตรียมแทรกช่องนี้'}</button>\`}
            </div>
          </div>\`;
        }).join('')}
      </div>\`;
  }
  m.innerHTML = \`<div class="card">
    <div class="row">
      <select id="job-sel" style="flex:1;min-width:260px;" onchange="doSelect(this.value)">
        <option value="">-- เลือกใบงาน (\${(st.jobs||[]).length} เคส) --</option>\${opts}
      </select>
      <button class="btn btn-ghost" onclick="doLoadJobs()">🔄 รีเฟรชเคส</button>
    </div>
    \${colsHtml}
  </div>\`;
}
async function doLogin(){ const r = await api('/api/login',{userId:document.getElementById('uid').value,pin:document.getElementById('pin').value}); if(!r.ok) alert(r.error); await refresh(); }
async function doLoadJobs(){ await api('/api/loadJobs',{}); await refresh(); }
async function doSelect(jobId){ await api('/api/selectJob',{jobId}); await refresh(); }
async function doDownload(){ document.getElementById('status-bar').textContent='⏳ กำลังดาวน์โหลดไฟล์ทั้งหมดลงเครื่อง...'; await api('/api/downloadCase',{}); await refresh(); }
async function doFindInFeishu(){ await api('/api/findOrder',{}); await refresh(); }
async function doArm(idx){ await api('/api/arm',{idx}); await refresh(); }
async function doDisarm(){ await api('/api/arm',{idx:-1}); await refresh(); }
async function doTypeText(idx){ await api('/api/typeText',{idx}); await refresh(); }
refresh();
setInterval(refresh, 2500);
</script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  const sendJson = (obj, code = 200) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  };
  try {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(CONTROL_HTML);
      return;
    }
    if (req.method === 'GET' && req.url === '/api/state') {
      return sendJson({
        session: botState.session ? { userId: botState.session.userId, fullName: botState.session.fullName } : null,
        jobs: botState.jobs.map(j => ({ Job_ID: j.Job_ID, SO_Number: j.SO_Number, Customer_Name: j.Customer_Name, Service_Date: j.Service_Date })),
        selectedJob: botState.selectedJob ? { Job_ID: botState.selectedJob.Job_ID, SO_Number: botState.selectedJob.SO_Number, Customer_Name: botState.selectedJob.Customer_Name } : null,
        cols: botState.cols,
        armedColIdx: botState.armedColIdx,
        lastEvent: botState.lastEvent
      });
    }
    if (req.method === 'POST' && req.url === '/api/login') {
      const b = await readJsonBody(req);
      const r = await pctApi('login', { userId: b.userId, pin: b.pin });
      if (!r.ok) return sendJson(r);
      botState.session = r.session;
      const jr = await pctApi('getMyJobs', {});
      botState.jobs = (jr.jobs || []).filter(j => j.Review_Status !== 'PRE_INSTALL');
      botState.lastEvent = `✅ เข้าสู่ระบบ ${r.session.userId} แล้ว (พบ ${botState.jobs.length} เคส)`;
      return sendJson({ ok: true });
    }
    if (req.method === 'POST' && req.url === '/api/loadJobs') {
      const jr = await pctApi('getMyJobs', {});
      if (jr.ok) {
        botState.jobs = (jr.jobs || []).filter(j => j.Review_Status !== 'PRE_INSTALL');
        botState.lastEvent = `🔄 โหลดรายการล่าสุดแล้ว (${botState.jobs.length} เคส)`;
      }
      return sendJson(jr);
    }
    if (req.method === 'POST' && req.url === '/api/selectJob') {
      const b = await readJsonBody(req);
      const found = botState.jobs.find(x => x.Job_ID === b.jobId) || null;
      botState.selectedJob = found;
      botState.cols = found ? mapJobTo9Cols(found) : [];
      botState.armedColIdx = -1;
      botState.lastEvent = found ? `เลือกเคส ${found.SO_Number} แล้ว — กด "1. โหลดรูปเคสนี้ลงเครื่อง"` : 'พร้อมใช้งาน';
      return sendJson({ ok: true });
    }
    if (req.method === 'POST' && req.url === '/api/downloadCase') {
      const info = await downloadSelectedCase();
      return sendJson({ ok: true, ...info });
    }
    if (req.method === 'POST' && req.url === '/api/findOrder') {
      if (!feishuPage || !botState.selectedJob) return sendJson({ ok: false, error: 'Not ready' });
      const so = botState.selectedJob.SO_Number;
      await feishuPage.bringToFront();
      await feishuPage.keyboard.press('Control+f');
      await feishuPage.waitForTimeout(350);
      await feishuPage.keyboard.press('Control+a');
      await feishuPage.keyboard.insertText(so);
      await feishuPage.keyboard.press('Enter');
      botState.lastEvent = `🔍 ค้นหา "${so}" บนหน้า Feishu เรียบร้อยแล้ว!`;
      return sendJson({ ok: true });
    }
    if (req.method === 'POST' && req.url === '/api/arm') {
      const b = await readJsonBody(req);
      botState.armedColIdx = Number(b.idx);
      const col = botState.cols[botState.armedColIdx];
      botState.lastEvent = col
        ? `🎯 เตรียมแทรก "${col.code} ${col.col}" (${col.localPaths.length} ไฟล์) — สลับไปแท็บ Feishu แล้วกดปุ่มแทรกไฟล์ในเซลล์ได้เลย!`
        : 'หยุดโหมดดักไฟล์ชั่วคราวแล้ว';
      return sendJson({ ok: true });
    }
    if (req.method === 'POST' && req.url === '/api/typeText') {
      const b = await readJsonBody(req);
      const col = botState.cols[Number(b.idx)];
      if (!feishuPage || !col) return sendJson({ ok: false, error: 'Not ready' });
      const txt = col.type === 'text' ? (col.text || 'No') : 'No';
      await feishuPage.bringToFront();
      await feishuPage.waitForTimeout(250);
      await feishuPage.keyboard.insertText(txt);
      await feishuPage.keyboard.press('Enter');
      col.done = true;
      botState.lastEvent = `⌨️ พิมพ์ "${txt}" ลงช่องปัจจุบันใน Feishu แล้ว!`;
      return sendJson({ ok: true });
    }
    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    sendJson({ ok: false, error: String(err && err.message ? err.message : err) }, 500);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  launchFeishuBrowser().catch(err => {
    console.error('Failed to launch Playwright browser:', err);
  });
});
