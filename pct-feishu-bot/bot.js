/**
 * ============================================================================
 * PCT -> Feishu Standalone RPA Bot v2.0 (18-Column WHY0De Full-Row Auto-Filler)
 * Target: https://mi-p.feishu.cn/sheets/ByETsEvWuhIPVRtSu7McB3TWnTg?sheet=WHY0De
 * ============================================================================
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const PORT = 4789;
const PCT_API_URL = 'https://script.google.com/macros/s/AKfycbz3NNqb8zRf_3xv-7ulNCYhPNufI-Ju_g96s6y-GiTJI0e7Vui3X1InccYWxbXaREje/exec';
const FEISHU_URL = 'https://mi-p.feishu.cn/sheets/ByETsEvWuhIPVRtSu7McB3TWnTg?sheet=WHY0De';
const PROFILE_DIR = path.join(__dirname, 'feishu-profile');
const DOWNLOADS_DIR = path.join(__dirname, 'downloads');

fs.mkdirSync(PROFILE_DIR, { recursive: true });
fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });

const DEFAULT_18_HEADERS = [
  'Wire and plug in (WM)',
  'Water system (WM)',
  'Service charge (Have / No have)',
  'Total Price 总价',
  'Time Consuming/hours 耗时/小时',
  'Reason for Overtime 超时原因',
  'Old Unit from Cx',
  'QA Result',
  'QA Not Pass Reason',
  'Connected to Mi Home App？ 是否连接米家',
  'Satisfaction Form 服务满意表',
  'Service Order Signature',
  'Problem description 问题描述',
  'Phone number on the User Manual 用户号码注册',
  'Video of cleaning the room 清洁视频',
  'Service Charge Form 服务收费表',
  'Invoice No 发票单号',
  'Tax No. 税号'
];

const botState = {
  session: null,
  jobs: [],
  selectedJob: null,
  headers: DEFAULT_18_HEADERS.slice(),
  cols: [],
  armedColIdx: -1,
  lastEvent: 'พร้อมใช้งาน — กรุณาล็อกอิน PCT ด้านล่าง (และล็อกอิน Feishu WHY0De ในแท็บข้างๆ)',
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
    body: JSON.stringify({ action, token: botState.session ? botState.session.token : '', payload })
  });
  return JSON.parse(await resp.text());
}

function mapJobToFeishuCols(j) {
  const f = j.forms || {};
  let photos = [];
  try { photos = JSON.parse(f.Photos_JSON || '[]'); } catch (_) {}
  const byTag = {};
  photos.forEach(p => { if (p && p.tag && p.url) byTag[p.tag] = p; });
  const probDesc = String(f.Custom_Risk_Note || (j.formSummary && j.formSummary.problemDescription) || '').trim() || 'No';
  const cat = String(j.Category || 'air').toLowerCase();
  const grand = Number(j.Grand_Total || 0);
  const linkedDoc = String(j.Linked_Doc_No || '').trim();
  const custTax = String(j.Customer_Tax_ID || '').replace(/^'+/, '').trim();

  return botState.headers.map((headerRaw, idx) => {
    const h = String(headerRaw || '').replace(/\s+/g, ' ').trim();
    const hl = h.toLowerCase();
    const fileC = (key, it, prefix) => ({ idx, code: `#${idx + 1}`, key, col: h, type: 'file', items: it ? [it] : [], prefix, done: false, localPaths: [], b64Png: '' });
    const textC = (key, txt) => ({ idx, code: `#${idx + 1}`, key, col: h, type: 'text', text: String(txt == null || txt === '' ? 'No' : txt), items: [], prefix: key, done: false, localPaths: [] });
    const skipC = (key) => ({ idx, code: `#${idx + 1}`, key, col: h, type: 'skip', text: '(ข้าม Tab)', items: [], prefix: key, done: true, localPaths: [] });

    if (/service\s*charge\s*form|服务收费表/.test(hl)) return fileC('serviceChg', byTag.SERVICE_CHARGE_IMG, `${idx + 1}_ServiceCharge`);
    if (/service\s*charge|\bhave\s*\/\s*no\s*have\b/.test(hl)) return textC('hasServiceChg', grand > 0 ? 'Have' : 'No have');
    if (/total\s*price|总价/.test(hl)) return textC('totalPrice', grand > 0 ? String(grand) : '0');
    if (/time\s*consuming|耗时|overtime|超时|old\s*unit|qa\s*result|qa\s*not\s*pass/.test(hl)) return skipC('skipQa_' + idx);
    if (/mi\s*home|是否连接米家/.test(hl)) return fileC('miHome', byTag.MI_HOME_APP, `${idx + 1}_MiHome`);
    if (/satisfaction|服务满意表/.test(hl)) return fileC('satisfaction', byTag.SURVEY_PHOTO || (f.Survey_Photo_URL ? { tag: 'SURVEY_PHOTO', url: f.Survey_Photo_URL } : null), `${idx + 1}_Satisfaction`);
    if (/service\s*order\s*signature/.test(hl)) return fileC('riskSig', byTag.RISK_WAIVER_IMG, `${idx + 1}_RiskWaiver`);
    if (/problem\s*description|问题描述/.test(hl)) return textC('probDesc', probDesc || 'No');
    if (/user\s*manual|phone\s*number\s*on|用户号码注册/.test(hl)) return fileC('lineOa', byTag.LINE_OA_PHOTO, `${idx + 1}_LineOA`);
    if (/cleaning\s*the\s*room|video\s*of\s*cleaning|清洁视频/.test(hl)) return fileC('cleaning', byTag.CLEANING_VIDEO, `${idx + 1}_Cleaning`);
    if (/invoice\s*no|发票单号/.test(hl)) {
      const slip = byTag.SLIP || (j.Slip_Drive_URL ? { tag: 'SLIP', url: j.Slip_Drive_URL } : null);
      return (slip && slip.url) ? fileC('invoiceSlip', slip, `${idx + 1}_InvoiceSlip`) : textC('invoiceNo', linkedDoc || 'No');
    }
    if (/tax\s*no|税号/.test(hl)) return textC('taxNo', linkedDoc || custTax || 'No');
    if (/wire\s*and\s*plug/.test(hl)) return fileC('wmWire', cat === 'washer' ? (byTag.WM_WIRE_PLUG || byTag.WM_FULL_VIEW || byTag.WM_OPERATION) : null, `${idx + 1}_WM_WirePlug`);
    if (/water\s*system/.test(hl)) return fileC('wmWater', cat === 'washer' ? byTag.WM_PIPING : null, `${idx + 1}_WM_Water`);
    if (/indoor|\bidu\b|室内机/.test(hl)) return fileC('acIdu', cat === 'air' ? byTag.IDU_16C : null, `${idx + 1}_AC_IDU`);
    if (/outdoor|\bodu\b|室外机/.test(hl)) return fileC('acOdu', cat === 'air' ? byTag.ODU_WIDE : null, `${idx + 1}_AC_ODU`);
    if (/vacuum|抽真空/.test(hl) && !/robot|扫地/.test(hl)) return fileC('acVac', cat === 'air' ? byTag.VACUUM_APP : null, `${idx + 1}_AC_Vacuum`);
    if (/\bsn\b|serial|序列号/.test(hl)) return fileC('sn', byTag.REMOTE_SN || byTag.PRODUCT_SN, `${idx + 1}_SN`);
    return skipC('skip_' + idx);
  });
}

async function downloadFileToDisk(url, destDir, baseName) {
  const fid = extractDriveFileId(url);
  if (fid) {
    const res = await pctApi('fetchDriveFileBase64', { fileId: fid });
    if (res && res.ok && res.base64) {
      const mime = String(res.mimeType || 'image/jpeg');
      const isVid = mime.includes('mp4') || mime.includes('video');
      const ext = mime.includes('png') ? 'png' : (isVid ? 'mp4' : 'jpg');
      const fullPath = path.join(destDir, `${baseName}.${ext}`);
      fs.writeFileSync(fullPath, Buffer.from(res.base64, 'base64'));
      return { fullPath, mime, base64: res.base64, isVid };
    }
  }
  const direct = fid ? `https://lh3.googleusercontent.com/d/${fid}` : url;
  const r = await fetch(direct, { redirect: 'follow', headers: { Accept: 'image/png,image/jpeg,*/*;q=0.1' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const mime = String(r.headers.get('content-type') || 'image/jpeg');
  const isVid = mime.includes('mp4') || mime.includes('video');
  const ext = mime.includes('png') ? 'png' : (isVid ? 'mp4' : 'jpg');
  const buf = Buffer.from(await r.arrayBuffer());
  const fullPath = path.join(destDir, `${baseName}.${ext}`);
  fs.writeFileSync(fullPath, buf);
  return { fullPath, mime, base64: buf.toString('base64'), isVid };
}

async function downloadSelectedCase() {
  const j = botState.selectedJob;
  if (!j) throw new Error('ยังไม่ได้เลือกใบงาน');
  const dateFolder = String(j.Service_Date || 'UnknownDate').slice(0, 10);
  const soFolder = String(j.SO_Number || j.Job_ID || 'JOB').replace(/[^\w-]/g, '');
  const caseDir = path.join(DOWNLOADS_DIR, dateFolder, soFolder);
  fs.mkdirSync(caseDir, { recursive: true });
  botState.caseDir = caseDir;

  let totalSaved = 0;
  for (const c of botState.cols) {
    c.localPaths = [];
    if (!c.items || !c.items.length) continue;
    for (let i = 0; i < c.items.length; i++) {
      const it = c.items[i];
      try {
        const dl = await downloadFileToDisk(it.url, caseDir, `${c.prefix}_${it.tag || 'file'}`);
        c.localPaths.push(dl.fullPath);
        c.mime = dl.mime;
        c.base64 = dl.base64;
        c.isVid = dl.isVid;
        totalSaved++;
      } catch (e) {
        console.warn('Download warning:', c.col, e.message);
      }
    }
  }
  botState.lastEvent = `✅ ดาวน์โหลดแล้ว ${totalSaved} ไฟล์ — คลิกเซลล์เริ่มต้นใน Feishu แล้วกด "⚡ วางทั้งแถวอัตโนมัติ" ได้เลย!`;
  return { totalSaved, caseDir };
}

async function autoFillEntireFeishuRow() {
  if (!feishuPage || !botState.selectedJob) throw new Error('ยังไม่ได้เปิดหน้า Feishu หรือยังไม่ได้เลือกเคส');
  if (botState.cols.some(c => c.items && c.items.length && (!c.localPaths || !c.localPaths.length))) {
    await downloadSelectedCase();
  }
  await feishuPage.bringToFront();
  await feishuPage.waitForTimeout(400);

  for (let i = 0; i < botState.cols.length; i++) {
    const c = botState.cols[i];
    botState.lastEvent = `⏳ กำลังวางช่อง ${i + 1}/${botState.cols.length}: ${c.col}...`;
    if (c.type === 'skip') {
      await feishuPage.waitForTimeout(120);
    } else if (c.type === 'text' || !c.localPaths || !c.localPaths.length) {
      const val = c.type === 'text' ? (c.text || 'No') : 'No';
      await feishuPage.evaluate(async (t) => { await navigator.clipboard.writeText(t); }, val.replace(/[\r\n\t]+/g, ' '));
      await feishuPage.keyboard.press('Control+v');
      await feishuPage.waitForTimeout(340);
      c.done = true;
    } else if (!c.isVid && c.base64) {
      await feishuPage.evaluate(async ({ mime, b64 }) => {
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = `data:${mime};base64,${b64}`; });
        const cv = document.createElement('canvas');
        cv.width = img.naturalWidth || img.width;
        cv.height = img.naturalHeight || img.height;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, 0, 0);
        const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      }, { mime: c.mime || 'image/jpeg', b64: c.base64 });
      await feishuPage.keyboard.press('Control+v');
      await feishuPage.waitForTimeout(1900);
      c.done = true;
    }
    if (i < botState.cols.length - 1) {
      await feishuPage.keyboard.press('Tab');
      await feishuPage.waitForTimeout(260);
    }
  }
  botState.lastEvent = `🎉 วางรูปและข้อมูลครบทั้ง ${botState.cols.length} คอลัมน์ในแถวเดียวเรียบร้อยแล้ว!`;
}

async function launchFeishuBrowser() {
  const ctx = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: false,
    viewport: null,
    permissions: ['clipboard-read', 'clipboard-write'],
    args: ['--start-maximized']
  });
  feishuPage = ctx.pages()[0] || await ctx.newPage();

  feishuPage.on('filechooser', async (fileChooser) => {
    const idx = botState.armedColIdx;
    const col = idx >= 0 ? botState.cols[idx] : null;
    if (!col || !col.localPaths || !col.localPaths.length) return;
    try {
      await fileChooser.setFiles(fileChooser.isMultiple() ? col.localPaths : [col.localPaths[0]]);
      col.done = true;
      botState.armedColIdx = -1;
      botState.lastEvent = `✅ แนบไฟล์ ${col.col} สำเร็จ!`;
    } catch (err) {
      botState.lastEvent = '❌ แนบไฟล์ผิดพลาด: ' + err.message;
    }
  });

  await feishuPage.goto(FEISHU_URL, { waitUntil: 'domcontentloaded' });
  const ctrlPage = await ctx.newPage();
  await ctrlPage.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded' });
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (_) { resolve({}); } });
  });
}

const CONTROL_HTML = `<!DOCTYPE html>
<html lang="th"><head><meta charset="UTF-8" /><title>PCT → Feishu RPA Bot v2 (WHY0De)</title>
<style>
  body { font-family: "Segoe UI", Tahoma, sans-serif; background:#F1F5F9; color:#0F172A; margin:0; padding:16px; }
  .wrap { max-width:940px; margin:0 auto; }
  .card { background:#fff; border:1px solid #CBD5E1; border-radius:12px; padding:16px; margin-bottom:14px; }
  .row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
  input, select { padding:8px 10px; border:1px solid #CBD5E1; border-radius:8px; font-size:13px; }
  .btn { border:none; border-radius:8px; padding:8px 12px; font-size:13px; font-weight:700; cursor:pointer; }
  .btn-pri { background:#0F4C81; color:#fff; }
  .btn-suc { background:#059669; color:#fff; }
  .btn-out { background:#fff; color:#0F4C81; border:1px solid #93C5FD; }
  .status { background:#ECFDF5; border:1px solid #6EE7B7; color:#065F46; padding:10px 12px; border-radius:10px; font-weight:700; font-size:13px; margin-bottom:12px; }
</style></head><body><div class="wrap">
  <div class="card"><h2 style="margin:0 0 6px;color:#065F46;">🤖 PCT → Feishu RPA Bot v2.0 (18+ คอลัมน์ WHY0De)</h2>
  <div style="font-size:12.5px;color:#475569;">คลิกเซลล์เริ่มต้นในแถว Feishu แล้วกด "⚡ 3. วางรูปฝังในเซลล์ทั้งแถวอัตโนมัติ" ได้ทันที!</div></div>
  <div id="status-bar" class="status">กำลังเชื่อมต่อ...</div>
  <div id="main-area"></div>
</div>
<script>
let st = null;
async function api(url, body){ const r = await fetch(url, body ? { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) } : {}); return r.json(); }
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
async function refresh(){ st = await api('/api/state'); document.getElementById('status-bar').textContent = st.lastEvent || ''; render(); }
function render(){
  const m = document.getElementById('main-area');
  if(!st.session){
    m.innerHTML = '<div class="card"><div class="row"><input id="uid" value="ADMIN01" /><input id="pin" type="password" placeholder="PIN" /><button class="btn btn-pri" onclick="doLogin()">🔐 เข้าสู่ระบบ PCT</button></div></div>';
    return;
  }
  const curId = st.selectedJob ? st.selectedJob.Job_ID : '';
  const opts = (st.jobs||[]).map(j => '<option value="'+esc(j.Job_ID)+'" '+(j.Job_ID===curId?'selected':'')+'>'+esc(j.SO_Number)+' | '+esc(j.Customer_Name||'-')+' ('+esc(j.Category||'')+')</option>').join('');
  m.innerHTML = '<div class="card"><div class="row"><select style="flex:1;" onchange="doSelect(this.value)"><option value="">-- เลือกใบงาน --</option>'+opts+'</select><button class="btn btn-out" onclick="doLoadJobs()">🔄 รีเฟรช</button></div>'
    + (st.selectedJob ? '<div class="row" style="margin-top:10px;"><button class="btn btn-pri" onclick="doDownload()">1. ⬇️ โหลดรูปลงเครื่อง</button><button class="btn btn-out" onclick="doFind()">2. 🔍 ค้นหาแถว '+esc(st.selectedJob.SO_Number)+'</button><button class="btn btn-suc" onclick="doAutoRow()">⚡ 3. วางรูปฝังในเซลล์ทั้งแถวอัตโนมัติ ('+(st.cols||[]).length+' ช่อง)</button></div>' : '')
    + '</div>';
}
async function doLogin(){ const r = await api('/api/login',{userId:document.getElementById('uid').value,pin:document.getElementById('pin').value}); if(!r.ok) alert(r.error); await refresh(); }
async function doLoadJobs(){ await api('/api/loadJobs',{}); await refresh(); }
async function doSelect(jobId){ await api('/api/selectJob',{jobId}); await refresh(); }
async function doDownload(){ await api('/api/downloadCase',{}); await refresh(); }
async function doFind(){ await api('/api/findOrder',{}); await refresh(); }
async function doAutoRow(){ await api('/api/autoRow',{}); await refresh(); }
refresh(); setInterval(refresh, 2500);
</script></body></html>`;

const server = http.createServer(async (req, res) => {
  const sendJson = (obj, code = 200) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  };
  try {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(CONTROL_HTML);
    }
    if (req.method === 'GET' && req.url === '/api/state') {
      return sendJson({
        session: botState.session ? { userId: botState.session.userId, fullName: botState.session.fullName } : null,
        jobs: botState.jobs.map(j => ({ Job_ID: j.Job_ID, SO_Number: j.SO_Number, Customer_Name: j.Customer_Name, Category: j.Category })),
        selectedJob: botState.selectedJob ? { Job_ID: botState.selectedJob.Job_ID, SO_Number: botState.selectedJob.SO_Number } : null,
        cols: botState.cols.map(c => ({ idx: c.idx, col: c.col, type: c.type, done: c.done })),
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
      botState.lastEvent = `✅ เข้าสู่ระบบแล้ว (${botState.jobs.length} เคส)`;
      return sendJson({ ok: true });
    }
    if (req.method === 'POST' && req.url === '/api/loadJobs') {
      const jr = await pctApi('getMyJobs', {});
      if (jr.ok) botState.jobs = (jr.jobs || []).filter(j => j.Review_Status !== 'PRE_INSTALL');
      return sendJson(jr);
    }
    if (req.method === 'POST' && req.url === '/api/selectJob') {
      const b = await readJsonBody(req);
      const found = botState.jobs.find(x => x.Job_ID === b.jobId) || null;
      botState.selectedJob = found;
      botState.cols = found ? mapJobToFeishuCols(found) : [];
      botState.lastEvent = found ? `เลือกเคส ${found.SO_Number} แล้ว` : 'พร้อมใช้งาน';
      return sendJson({ ok: true });
    }
    if (req.method === 'POST' && req.url === '/api/downloadCase') {
      const info = await downloadSelectedCase();
      return sendJson({ ok: true, ...info });
    }
    if (req.method === 'POST' && req.url === '/api/findOrder') {
      if (!feishuPage || !botState.selectedJob) return sendJson({ ok: false });
      await feishuPage.bringToFront();
      await feishuPage.keyboard.press('Control+f');
      await feishuPage.waitForTimeout(350);
      await feishuPage.keyboard.press('Control+a');
      await feishuPage.keyboard.insertText(botState.selectedJob.SO_Number);
      await feishuPage.keyboard.press('Enter');
      botState.lastEvent = `🔍 ค้นหา ${botState.selectedJob.SO_Number} บน Feishu แล้ว`;
      return sendJson({ ok: true });
    }
    if (req.method === 'POST' && req.url === '/api/autoRow') {
      await autoFillEntireFeishuRow();
      return sendJson({ ok: true });
    }
    res.writeHead(404); res.end('Not found');
  } catch (err) {
    sendJson({ ok: false, error: String(err && err.message ? err.message : err) }, 500);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  launchFeishuBrowser().catch(err => console.error('Failed to launch Playwright browser:', err));
});
