/**
 * PCT -> Feishu Row Auto-Uploader v2.0 (Shadow DOM Floating Panel for sheet=WHY0De)
 * - Exact 18-Column Xiaomi Feishu Schema (Wire and plug in WM .. Tax No. 税号) + Dynamic Header Calibration
 * - 1-Click In-Cell Image Copy (`image/png` ClipboardItem -> Ctrl+V embeds image directly inside Feishu cell!)
 * - File-Picker Interceptor for .mp4 Cleaning Video / Multi-File Attachments (cross-iframe fixed!)
 */
(function () {
  'use strict';
  if (window !== window.top || window.__PCT_FEISHU_EXT_LOADED__) return;
  window.__PCT_FEISHU_EXT_LOADED__ = true;

  const STORAGE_HDR_KEY = 'pct.ext.feishuHeaders.v2';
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

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function sendBg(msg) {
    return new Promise(resolve => chrome.runtime.sendMessage(msg, resp => resolve(resp || { ok: false, error: 'No response' })));
  }

  function parseHeaderTsv(raw) {
    const s = String(raw || '').trim();
    if (!s) return [];
    const cells = [];
    let cur = '', inQ = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inQ) {
        if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else inQ = false; }
        else cur += (ch === '\r' || ch === '\n') ? ' ' : ch;
      } else {
        if (ch === '"' && !cur.trim()) inQ = true;
        else if (ch === '\t') { cells.push(cur.replace(/\s+/g, ' ').trim()); cur = ''; }
        else if (ch === '\r' || ch === '\n') break;
        else cur += ch;
      }
    }
    if (cur.trim() || cells.length) cells.push(cur.replace(/\s+/g, ' ').trim());
    return cells.filter(Boolean);
  }

  function getHeaders() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_HDR_KEY) || 'null');
      if (Array.isArray(s) && s.length >= 3) return s;
    } catch (_) {}
    return DEFAULT_18_HEADERS.slice();
  }

  function extractDriveFileIdFromAny(rawUrl) {
    const s = String(rawUrl || '');
    const m = s.match(/\/d\/([a-zA-Z0-9_-]+)/) || s.match(/[?&](?:id|fileId)=([a-zA-Z0-9_-]+)/);
    return m ? m[1] : '';
  }

  function toPublicDriveVideoUrl(rawUrl) {
    const fid = extractDriveFileIdFromAny(rawUrl);
    return fid ? `https://drive.google.com/file/d/${fid}/view?usp=sharing` : String(rawUrl || 'No');
  }

  function isLikelyVideoEntry(item, colKey) {
    if (!item || !item.url) return false;
    if (item.type === 'video' || item.isVideo) return true;
    const u = String(item.url || '');
    if (/\.(mp4|mov|webm|m4v|3gp)(\?|$)/i.test(u)) return true;
    if (colKey === 'cleaning' && u.includes('drive.google.com/file/d/')) return true;
    return false;
  }

  function resolveCol(headerRaw, idx, j, f, byTag, probDesc) {
    const h = String(headerRaw || '').replace(/\s+/g, ' ').trim();
    const hl = h.toLowerCase();
    const cat = String((j && j.Category) || 'air').toLowerCase();
    const grand = Number((j && j.Grand_Total) || 0);
    const linkedDoc = String((j && j.Linked_Doc_No) || '').trim();
    const custTax = String((j && j.Customer_Tax_ID) || '').replace(/^'+/, '').trim();

    const fileC = (key, it, prefix) => ({ idx, code: `#${idx + 1}`, key, col: h, type: 'file', items: it ? [it] : [], prefix, done: false, cache: null });
    const textC = (key, txt) => ({ idx, code: `#${idx + 1}`, key, col: h, type: 'text', text: String(txt == null || txt === '' ? 'No' : txt), items: [], done: false, cache: null });
    const skipC = (key) => ({ idx, code: `#${idx + 1}`, key, col: h, type: 'skip', text: '(กด Tab ข้าม)', items: [], done: true, cache: null });

    if (/service\s*charge\s*form|服务收费表/.test(hl)) return fileC('serviceChg', byTag.SERVICE_CHARGE_IMG, 'ServiceCharge');
    if (/service\s*charge|\bhave\s*\/\s*no\s*have\b/.test(hl)) return textC('hasServiceChg', grand > 0 ? 'Have' : 'No have');
    if (/total\s*price|总价/.test(hl)) return textC('totalPrice', grand > 0 ? String(grand) : '0');
    if (/time\s*consuming|耗时|overtime|超时/.test(hl)) return skipC('skipTime_' + idx);
    if (/old\s*unit/.test(hl)) return textC('oldUnitCx', (f && f.Old_Unit_Cx) || (j && j.Old_Unit_Cx) || 'No have');
    if (/qa\s*not\s*pass/.test(hl)) {
      const qaR = String((j && j.QA_Result) || '').trim();
      const reason = String((j && j.QA_Not_Pass_Reason) || '').trim();
      if (qaR === 'Not Pass' || reason) return textC('qaNotPassReason', reason || 'No');
      return skipC('skipQaReason_' + idx);
    }
    if (/qa\s*result/.test(hl)) {
      const qaR = String((j && j.QA_Result) || (j && j.Review_Status === 'APPROVED' || j && j.Review_Status === 'INVOICED' ? 'Pass' : (j && j.Review_Status === 'QA_NOT_PASS' ? 'Not Pass' : ''))).trim();
      return qaR ? textC('qaResult', qaR) : skipC('skipQaRes_' + idx);
    }
    if (/mi\s*home|是否连接米家/.test(hl)) return fileC('miHome', byTag.MI_HOME_APP, 'MiHome');
    if (/satisfaction|服务满意表/.test(hl)) {
      if (f && (f.Survey_Cx_Not_Home === 'ใช่' || f.Survey_Cx_Not_Home === true || f.Survey_Cx_Not_Home === 'CX not at home')) {
        return textC('satisfaction', 'CX not at home');
      }
      return fileC('satisfaction', byTag.SURVEY_PHOTO || (f.Survey_Photo_URL ? { tag: 'SURVEY_PHOTO', url: f.Survey_Photo_URL } : null), 'Satisfaction');
    }
    if (/service\s*order\s*signature/.test(hl)) return fileC('riskSig', byTag.RISK_WAIVER_IMG, 'RiskWaiver');
    if (/problem\s*description|问题描述/.test(hl)) return textC('probDesc', probDesc || 'No');
    if (/user\s*manual|phone\s*number\s*on|用户号码注册/.test(hl)) return fileC('lineOa', byTag.LINE_OA_PHOTO, 'LineOA');
    if (/cleaning\s*the\s*room|video\s*of\s*cleaning|清洁视频/.test(hl)) {
      if (byTag.CLEANING_VIDEO && isLikelyVideoEntry(byTag.CLEANING_VIDEO, 'cleaning')) {
        return textC('cleaning', toPublicDriveVideoUrl(byTag.CLEANING_VIDEO.url));
      }
      return fileC('cleaning', byTag.CLEANING_VIDEO, 'Cleaning');
    }
    if (/invoice\s*no|发票单号/.test(hl)) {
      const slip = byTag.SLIP || (j.Slip_Drive_URL ? { tag: 'SLIP', url: j.Slip_Drive_URL } : null);
      return (slip && slip.url) ? fileC('invoiceSlip', slip, 'InvoiceSlip') : textC('invoiceNo', linkedDoc || 'No');
    }
    if (/tax\s*no|税号/.test(hl)) return textC('taxNo', linkedDoc || custTax || 'No');
    if (/wire\s*and\s*plug/.test(hl)) return textC('wmWire', cat === 'washer' ? (f.WM_Wire_Plug || 'No') : 'No');
    if (/water\s*system/.test(hl)) return textC('wmWater', cat === 'washer' ? (f.WM_Water_System || 'No') : 'No');
    if (/indoor|\bidu\b|室内机/.test(hl)) return fileC('acIdu', cat === 'air' ? byTag.IDU_16C : null, 'AC_IDU');
    if (/outdoor|\bodu\b|室外机/.test(hl)) return fileC('acOdu', cat === 'air' ? byTag.ODU_WIDE : null, 'AC_ODU');
    if (/vacuum|抽真空/.test(hl) && !/robot|扫地/.test(hl)) return fileC('acVac', cat === 'air' ? byTag.VACUUM_APP : null, 'AC_Vacuum');
    if (/\bsn\b|serial|序列号/.test(hl)) return fileC('sn', byTag.REMOTE_SN || byTag.PRODUCT_SN, 'Product_SN');
    if (/fridge|refrigerator|冰箱/.test(hl)) return fileC('fridge', cat === 'fridge' ? (hl.includes('level') ? byTag.FR_LEVEL : byTag.FR_FULL_VIEW) : null, 'Fridge');
    if (/\btv\b|电视|vesa/.test(hl)) return fileC('tv', cat === 'tv' ? (hl.includes('mount') || hl.includes('vesa') ? byTag.TV_MOUNT : byTag.TV_SCREEN_TEST) : null, 'TV');
    return skipC('skip_' + idx);
  }

  function mapJobToFeishuCols(j) {
    const f = j.forms || {};
    let photos = [];
    try { photos = JSON.parse(f.Photos_JSON || '[]'); } catch (_) {}
    const byTag = {};
    photos.forEach(p => { if (p && p.tag && p.url) byTag[p.tag] = p; });
    const probDesc = String(f.Custom_Risk_Note || (j.formSummary && j.formSummary.problemDescription) || '').trim() || 'No';
    return getHeaders().map((hdr, idx) => resolveCol(hdr, idx, j, f, byTag, probDesc));
  }

  const state = {
    open: true,
    calibrating: false,
    selectedJob: null,
    cols: [],
    armedColIdx: -1,
    busy: false,
    autoPasting: false,
    stopRequested: false,
    statusMsg: 'พร้อมรับเคสใหม่ (ทีละ 1 เคส)'
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const host = document.createElement('div');
  host.id = 'pct-feishu-ext-host';
  host.style.cssText = 'position:fixed;top:60px;right:12px;z-index:2147483647;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;';
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      * { box-sizing: border-box; }
      .fab { background:#065F46; color:#fff; border:none; border-radius:999px; padding:10px 16px; font-weight:800; font-size:13px; cursor:pointer; box-shadow:0 6px 20px rgba(6,95,70,.4); display:flex; align-items:center; gap:6px; }
      .panel { width:375px; max-height:calc(100vh - 82px); background:#fff; border:2px solid #065F46; border-radius:14px; box-shadow:0 14px 40px rgba(15,23,42,.28); display:flex; flex-direction:column; overflow:hidden; color:#0F172A; font-size:12.5px; }
      .head { background:linear-gradient(135deg,#064E3B,#059669); color:#fff; padding:10px 12px; display:flex; justify-content:space-between; align-items:center; gap:8px; }
      .head-title { font-weight:800; font-size:13.5px; }
      .body { padding:10px 12px; overflow-y:auto; flex:1; display:flex; flex-direction:column; gap:8px; }
      .btn { border:none; border-radius:8px; padding:6px 10px; font-size:11.5px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:4px; }
      .btn:disabled { opacity:.5; cursor:not-allowed; }
      .btn-pri { background:#0F4C81; color:#fff; }
      .btn-suc { background:#059669; color:#fff; }
      .btn-out { background:#fff; color:#0F4C81; border:1px solid #93C5FD; }
      .btn-ghost { background:#F1F5F9; color:#334155; }
      .btn-danger { background:#DC2626; color:#fff; }
      .btn-close-iso { background:#DC2626; color:#fff; border:1.5px solid rgba(255,255,255,.65); border-radius:999px; padding:5px 10px; font-size:11.5px; font-weight:800; cursor:pointer; }
      .btn-sm { padding:5px 8px; font-size:11px; }
      .inp { width:100%; padding:7px 9px; border:1px solid #CBD5E1; border-radius:8px; font-size:12px; }
      .status-bar { background:#ECFDF5; color:#065F46; font-size:11.5px; font-weight:700; padding:6px 10px; border-top:1px solid #A7F3D0; }
      .col-card { border:1.5px solid #E2E8F0; border-radius:9px; padding:7px 9px; background:#F8FAFC; }
      .col-card.armed { border-color:#059669; background:#ECFDF5; box-shadow:0 0 0 2px rgba(5,150,105,.25); }
      .col-card.done { border-color:#93C5FD; background:#EFF6FF; opacity:.82; }
      .col-top { display:flex; justify-content:space-between; align-items:center; gap:6px; }
      .col-name { font-weight:800; font-size:11.5px; color:#0F4C81; }
      .badge { display:inline-block; padding:1px 6px; border-radius:999px; font-size:10px; font-weight:700; }
      .b-green { background:#DCFCE7; color:#166534; }
      .b-gray { background:#E2E8F0; color:#475569; }
      .b-amber { background:#FEF3C7; color:#92400E; }
      .hidden { display:none !important; }
      .row { display:flex; gap:5px; align-items:center; flex-wrap:wrap; }
    </style>
    <button id="pct-fab" class="fab hidden">🚀 PCT → Feishu</button>
    <div id="pct-panel" class="panel">
      <div class="head">
        <div>
          <div class="head-title">🚀 PCT → Feishu</div>
          <div style="font-size:10.5px;color:#A7F3D0;" id="pct-user-lbl">วางทั้งแถวแนวนอน (คลิกเซลล์แรกแล้ววางทันที)</div>
        </div>
        <div class="row" style="gap:6px;">
          <button id="btn-hdr-cfg" class="btn btn-sm" style="background:rgba(255,255,255,.18);color:#fff;" title="ตั้งค่าหัวคอลัมน์">⚙️</button>
          <button id="btn-min" class="btn-close-iso" title="ซ่อนหน้าต่าง">✕ ปิด</button>
        </div>
      </div>
      <div class="body" id="pct-body"></div>
      <div class="status-bar" id="pct-status">สถานะ: พร้อมทำงาน</div>
    </div>
  `;

  const $ = id => shadow.getElementById(id);
  function setStatus(msg) {
    state.statusMsg = msg;
    if ($('pct-status')) $('pct-status').textContent = 'สถานะ: ' + msg;
  }

  // Fixed cross-iframe listener: checks pctSource === 'PCT_HOOK' instead of ev.source === window!
  window.addEventListener('message', (ev) => {
    if (!ev.data || ev.data.pctSource !== 'PCT_HOOK') return;
    if (ev.data.type === 'PCT_UPLOAD_INJECTED') {
      const idx = ev.data.colIndex;
      if (state.cols[idx]) state.cols[idx].done = true;
      state.armedColIdx = -1;
      setStatus(`✅ แนบไฟล์ "${ev.data.colName}" ลง Feishu สำเร็จ!`);
      renderBody();
    } else if (ev.data.type === 'PCT_UPLOAD_ERROR') {
      setStatus('❌ ' + ev.data.error);
    }
  });

  async function ensureColumnCached(colIdx) {
    const col = state.cols[colIdx];
    if (!col || !col.items.length) return [];
    if (col.cache && col.cache.length) return col.cache;
    setStatus(`⏳ กำลังโหลดไฟล์ ${col.code} ${col.col}...`);
    const files = [];
    for (let i = 0; i < col.items.length; i++) {
      const it = col.items[i];
      const r = await sendBg({ type: 'PCT_FETCH_MEDIA', url: it.url, fileName: `${col.prefix}_${it.tag || 'file'}` });
      if (r.ok && r.base64) files.push({ name: r.name, mimeType: r.mimeType, base64: r.base64 });
    }
    col.cache = files;
    return files;
  }

  async function copyInCellImage(colIdx) {
    const col = state.cols[colIdx];
    if (!col) return;
    const files = await ensureColumnCached(colIdx);
    if (!files.length) return setStatus(`⚠️ โหลดรูปไม่สำเร็จสำหรับ ${col.code}`);
    const f = files[0];
    if (String(f.mimeType || '').startsWith('video/')) {
      const vidLink = col.items[0] ? toPublicDriveVideoUrl(col.items[0].url) : 'No';
      await navigator.clipboard.writeText(vidLink);
      col.done = true;
      setStatus(`🎬 คัดลอกลิงก์วิดีโอสาธารณะ "${col.col}" แล้ว! กด Ctrl+V วางในเซลล์ Feishu ได้เลย`);
      renderBody();
      return;
    }
    try {
      await writePngClipboard(f);
      col.done = true;
      setStatus(`🖼️ คัดลอกรูป "${col.col}" แล้ว! คลิกเซลล์ใน Feishu แล้วกด Ctrl+V เพื่อฝังรูปในช่องได้เลย`);
      renderBody();
    } catch (e) {
      setStatus('❌ คัดลอกรูปไม่สำเร็จ: ' + (e && e.message ? e.message : String(e)));
    }
  }

  async function armAttachment(colIdx) {
    const col = state.cols[colIdx];
    if (!col) return;
    const files = await ensureColumnCached(colIdx);
    if (!files.length) return setStatus(`⚠️ โหลดไฟล์ไม่สำเร็จสำหรับ ${col.code}`);
    state.armedColIdx = colIdx;
    window.postMessage({ type: 'PCT_ARM_UPLOAD', payload: { colIndex: colIdx, colName: col.col, files } }, '*');
    setStatus(`🎯 พร้อมแนบไฟล์ "${col.col}" — กดเมนูแนบไฟล์ (Attachment) ในเซลล์ Feishu ได้เลย!`);
    renderBody();
  }

  function copyColText(colIdx) {
    const col = state.cols[colIdx];
    if (!col) return;
    const txt = col.type === 'text' ? (col.text || 'No') : 'No';
    navigator.clipboard.writeText(txt).catch(() => {});
    col.done = true;
    setStatus(`📋 คัดลอก "${txt}" แล้ว! คลิกเซลล์ ${col.col} แล้วกด Ctrl+V ได้เลย`);
    renderBody();
  }

  async function preloadAll() {
    if (!state.selectedJob || state.busy) return 0;
    state.busy = true; renderBody();
    let count = 0;
    for (let i = 0; i < state.cols.length; i++) {
      if (state.cols[i].items.length) {
        const f = await ensureColumnCached(i);
        count += f.length;
      }
    }
    state.busy = false;
    setStatus(`✅ โหลดครบ ${count} ไฟล์แล้ว! พร้อมวางทั้งแถวทีเดียว`);
    renderBody();
    return count;
  }

  function base64ToBlob(b64, mime) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime || 'image/png' });
  }

  async function writePngClipboard(f) {
    const mime = String(f.mimeType || 'image/png').toLowerCase();
    // Fast direct path for PNG (bypasses any Feishu CSP img-src data: restriction!)
    if (mime === 'image/png') {
      const pngBlob = base64ToBlob(f.base64, 'image/png');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      return;
    }
    const rawBlob = base64ToBlob(f.base64, mime);
    const bmp = await createImageBitmap(rawBlob);
    const cv = document.createElement('canvas');
    cv.width = bmp.width;
    cv.height = bmp.height;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(bmp, 0, 0);
    if (bmp.close) bmp.close();
    const pngBlob = await new Promise(r => cv.toBlob(r, 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
  }

  function sanitizeSingleLine(s) {
    return String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim() || 'No';
  }

  function waitForFeishuCellClick() {
    return new Promise((resolve) => {
      const handler = (ev) => {
        // Ignore clicks inside the extension panel itself
        if (ev.target === host || (ev.composedPath && ev.composedPath().includes(host))) return;
        cleanup();
        resolve(true);
      };
      const pollStop = setInterval(() => {
        if (state.stopRequested) { cleanup(); resolve(false); }
      }, 150);
      function cleanup() {
        clearInterval(pollStop);
        window.removeEventListener('pointerdown', handler, true);
      }
      window.addEventListener('pointerdown', handler, true);
    });
  }

  function applyPacketToActiveCase(pkt) {
    if (!pkt || !Array.isArray(pkt.cols) || !pkt.cols.length) return false;
    state.selectedJob = {
      Job_ID: pkt.soNumber || 'IMPORTED',
      SO_Number: pkt.soNumber || 'IMPORTED',
      Customer_Name: pkt.customerName || '',
      Category: pkt.category || 'air'
    };
    state.cols = pkt.cols.map((c, idx) => {
      if (c.type === 'skip') {
        return { idx, code: `#${idx + 1}`, key: c.key || ('skip_' + idx), col: c.col, type: 'skip', text: '(ข้าม)', items: [], done: true, cache: null };
      }
      if (c.type === 'text') {
        return { idx, code: `#${idx + 1}`, key: c.key || ('txt_' + idx), col: c.col, type: 'text', text: sanitizeSingleLine(c.text), items: [], done: false, cache: null };
      }
      const rawUrl = c.url || (Array.isArray(c.urls) ? c.urls[0] : '') || '';
      if (c.isVideoLink || isLikelyVideoEntry({ url: rawUrl, type: c.mediaType }, c.key)) {
        return { idx, code: `#${idx + 1}`, key: c.key || ('vid_' + idx), col: c.col, type: 'text', text: toPublicDriveVideoUrl(rawUrl), items: [], done: false, cache: null };
      }
      const url = c.proxyUrl || rawUrl;
      const items = url ? [{ tag: c.key || 'MEDIA', url, rawUrl }] : [];
      return { idx, code: `#${idx + 1}`, key: c.key || ('file_' + idx), col: c.col, type: 'file', items, prefix: c.key || 'File', done: false, cache: null };
    });
    state.armedColIdx = -1;
    setStatus(`✅ รับเคส ${state.selectedJob.SO_Number} (${state.cols.length} คอลัมน์) แล้ว! กดปุ่มเขียววางทั้งแถวได้เลย`);
    renderBody();
    return true;
  }

  async function importCaseFromAdminClipboard() {
    try {
      const saved = await sendBg({ type: 'PCT_GET_ACTIVE_CASE' });
      let pkt = null;
      try {
        const raw = (await navigator.clipboard.readText() || '').trim();
        if (raw.startsWith('PCT_FEISHU_JOB:')) {
          pkt = JSON.parse(raw.slice('PCT_FEISHU_JOB:'.length));
        } else if (raw.startsWith('PCT_FEISHU_AUTOPASTE_V4:')) {
          pkt = JSON.parse(raw.slice('PCT_FEISHU_AUTOPASTE_V4:'.length));
        }
      } catch (_) {}
      if (!pkt && saved && saved.ok && saved.packet) {
        pkt = saved.packet;
      }
      if (!pkt || !Array.isArray(pkt.cols) || !pkt.cols.length) {
        return setStatus('⚠️ ยังไม่พบเคสที่ส่งมา — กดปุ่มเขียว "⚡ ส่งเคสนี้เข้า Extension" ที่หน้า Back Office ก่อนนะครับ');
      }
      await sendBg({ type: 'PCT_SAVE_ACTIVE_CASE', packet: pkt });
      applyPacketToActiveCase(pkt);
    } catch (e) {
      setStatus('❌ อ่านข้อมูลเคสไม่สำเร็จ: ' + (e && e.message ? e.message : String(e)));
    }
  }

  async function pasteEntireRowOneClick() {
    if (!state.selectedJob || state.autoPasting) return;
    state.stopRequested = false;
    state.autoPasting = true;
    renderBody();
    try {
      await preloadAll();
      if (state.stopRequested) throw new Error('หยุดโดยผู้ใช้');

      const firstColName = state.cols[0] ? state.cols[0].col : 'Wire and plug in (WM)';
      setStatus(`🎯 พร้อมแล้ว! คลิก 1 ครั้งที่เซลล์ "${firstColName}" ในแถว Feishu แล้วปล่อยเมาส์ (ระบบจะเริ่มวางแนวนอนทันที)`);
      const clicked = await waitForFeishuCellClick();
      if (!clicked || state.stopRequested) throw new Error('หยุดโดยผู้ใช้');
      await sleep(400);

      const videoCols = [];
      const failedCols = [];
      for (let i = 0; i < state.cols.length; i++) {
        if (state.stopRequested) break;
        const c = state.cols[i];
        setStatus(`🚀 กำลังวางแนวนอน ${c.code}/${state.cols.length}: ${c.col}`);

        if (c.type === 'skip') {
          const r = await sendBg({ type: 'PCT_CDP_PRESS_KEY', key: 'ArrowRight' });
          if (!r.ok) throw new Error(r.error || 'เลื่อนช่องขวาไม่สำเร็จ');
          await sleep(220);
          continue;
        }

        try {
          if (c.type === 'text' || !c.items.length) {
            const txt = c.type === 'text' ? sanitizeSingleLine(c.text) : 'No';
            await navigator.clipboard.writeText(txt);
            await sleep(100);
            const p = await sendBg({ type: 'PCT_CDP_PRESS_KEY', key: 'Paste' });
            if (!p.ok) throw new Error(p.error || 'วางข้อความไม่สำเร็จ');
            c.done = true;
            await sleep(320);
          } else {
            const files = await ensureColumnCached(i);
            const f = files[0];
            if (!f) {
              await navigator.clipboard.writeText('No');
              await sleep(100);
              await sendBg({ type: 'PCT_CDP_PRESS_KEY', key: 'Paste' });
              c.done = true;
              await sleep(280);
            } else if (String(f.mimeType || '').startsWith('video/')) {
              const rawVidUrl = (c.items[0] && (c.items[0].rawUrl || c.items[0].url)) || '';
              const publicVidLink = toPublicDriveVideoUrl(rawVidUrl);
              await navigator.clipboard.writeText(publicVidLink);
              await sleep(100);
              const p = await sendBg({ type: 'PCT_CDP_PRESS_KEY', key: 'Paste' });
              if (!p.ok) throw new Error(p.error || 'วางลิงก์วิดีโอไม่สำเร็จ');
              c.done = true;
              await sleep(340);
            } else {
              await writePngClipboard(f);
              await sleep(140);
              const p = await sendBg({ type: 'PCT_CDP_PRESS_KEY', key: 'Paste' });
              if (!p.ok) throw new Error(p.error || 'วางรูปไม่สำเร็จ');
              c.done = true;
              await sleep(1900);
            }
          }
        } catch (colErr) {
          failedCols.push(c.col);
          console.warn('PCT column paste error:', c.col, colErr);
        }

        if (i < state.cols.length - 1) {
          await sendBg({ type: 'PCT_CDP_PRESS_KEY', key: 'ArrowRight' });
          await sleep(240);
        }
      }

      if (state.stopRequested) {
        setStatus('🛑 หยุดการวางอัตโนมัติแล้ว');
      } else {
        const notes = [];
        if (videoCols.length) notes.push(`เหลือแนบวิดีโอ: ${videoCols.join(', ')}`);
        if (failedCols.length) notes.push(`ข้ามช่องที่โหลดไม่ได้: ${failedCols.join(', ')}`);
        setStatus(notes.length
          ? `✅ วางจนจบแถวแล้ว! (${notes.join(' | ')})`
          : `✅ วางครบทั้งแถวแนวนอน ${state.cols.length} คอลัมน์เรียบร้อยแล้ว!`);
      }
    } catch (e) {
      setStatus('❌ ' + (e && e.message ? e.message : String(e)));
    } finally {
      await sendBg({ type: 'PCT_CDP_DETACH' });
      state.autoPasting = false;
      state.stopRequested = false;
      renderBody();
    }
  }

  async function clearActiveCase() {
    state.selectedJob = null;
    state.cols = [];
    state.armedColIdx = -1;
    state.stopRequested = true;
    await sendBg({ type: 'PCT_CLEAR_ACTIVE_CASE' });
    window.postMessage({ type: 'PCT_DISARM_UPLOAD' }, '*');
    setStatus('🧹 ล้างข้อมูลเคสเดิมออกเรียบร้อยแล้ว พร้อมรับเคสใหม่');
    renderBody();
  }

  function renderBody() {
    const body = $('pct-body');

    if (state.calibrating) {
      const cur = getHeaders();
      body.innerHTML = `
        <div style="font-weight:800;color:#0F4C81;">⚙️ ตั้งค่าหัวคอลัมน์จากชีท Feishu (WHY0De)</div>
        <div style="font-size:11.5px;color:#475569;">ลากคลุมหัวตารางใน Feishu กด Ctrl+C แล้วนำมาวางด้านล่าง:</div>
        <textarea id="hdr-tsv" class="inp" rows="6">${esc(cur.join('\t'))}</textarea>
        <div class="row" style="justify-content:space-between;">
          <button id="btn-hdr-reset" class="btn btn-ghost btn-sm">รีเซ็ต 18 คอลัมน์</button>
          <div class="row">
            <button id="btn-hdr-cancel" class="btn btn-ghost btn-sm">ยกเลิก</button>
            <button id="btn-hdr-save" class="btn btn-suc btn-sm">บันทึก</button>
          </div>
        </div>`;
      $('btn-hdr-cancel').onclick = () => { state.calibrating = false; renderBody(); };
      $('btn-hdr-reset').onclick = () => {
        localStorage.removeItem(STORAGE_HDR_KEY);
        state.calibrating = false;
        if (state.selectedJob) state.cols = mapJobToFeishuCols(state.selectedJob);
        setStatus('รีเซ็ตเป็น 18 คอลัมน์มาตรฐานแล้ว');
        renderBody();
      };
      $('btn-hdr-save').onclick = () => {
        const raw = $('hdr-tsv').value;
        const parsed = raw.includes('\t') ? parseHeaderTsv(raw) : raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        if (parsed.length < 3) return setStatus('กรุณาวางอย่างน้อย 3 คอลัมน์');
        localStorage.setItem(STORAGE_HDR_KEY, JSON.stringify(parsed));
        state.calibrating = false;
        if (state.selectedJob) state.cols = mapJobToFeishuCols(state.selectedJob);
        setStatus(`✅ บันทึกหัวตาราง ${parsed.length} คอลัมน์แล้ว`);
        renderBody();
      };
      return;
    }

    if (!state.selectedJob) {
      $('pct-user-lbl').textContent = 'โหมดทีละ 1 เคส (ไม่ดึงเคสเก่า)';
      body.innerHTML = `
        <div style="background:#F0FDF4;border:1.5px solid #86EFAC;border-radius:12px;padding:16px 12px;text-align:center;">
          <div style="font-size:13.5px;font-weight:800;color:#065F46;margin-bottom:6px;">📌 พร้อมรับเคสใหม่ (ทีละ 1 เคส)</div>
          <div style="font-size:11.5px;color:#047857;margin-bottom:12px;line-height:1.5;">
            1. กด <strong>"⚡ 1. ส่งแถวนี้เข้า Auto-Paster"</strong> จากหน้า Back Office<br/>
            2. กดปุ่มสีเขียวด้านล่างเพื่อดึงเคสนั้นมาวางใน Feishu
          </div>
          <button id="btn-import-admin" class="btn btn-suc" style="width:100%;padding:11px;font-size:13px;">📥 ดึงเคสที่ Copy จากหน้า Back Office</button>
        </div>`;
      $('btn-import-admin').onclick = importCaseFromAdminClipboard;
      return;
    }

    $('pct-user-lbl').textContent = `เคสปัจจุบัน: ${state.selectedJob.SO_Number}`;
    const colsHtml = `
        <div style="background:#EFF6FF;border:1.5px solid #93C5FD;border-radius:10px;padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <div style="min-width:0;">
            <div style="font-weight:800;color:#0F4C81;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📌 ${esc(state.selectedJob.SO_Number)}</div>
            <div style="font-size:11px;color:#475569;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(state.selectedJob.Customer_Name || '-')} (${esc(state.selectedJob.Category || '')})</div>
          </div>
          <button id="btn-clear-case" class="btn btn-danger btn-sm" style="flex-shrink:0;" ${state.autoPasting ? 'disabled' : ''}>🧹 ล้างเคส</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${state.autoPasting
            ? `<button id="btn-stop-auto" class="btn btn-danger" style="width:100%;padding:9px;font-size:12.5px;">🛑 หยุดการวางอัตโนมัติ</button>`
            : `<button id="btn-paste-row" class="btn btn-suc" style="width:100%;padding:9px;font-size:12.5px;" ${state.busy ? 'disabled' : ''}>⚡ โหลดทั้งหมด & วางทั้งแถวทีเดียว</button>`}
          <div class="row">
            <button id="btn-copy-so" class="btn btn-out btn-sm" style="flex:1;">📋 Copy ${esc(state.selectedJob.SO_Number)}</button>
            <button id="btn-preload" class="btn btn-pri btn-sm" style="flex:1;" ${state.busy || state.autoPasting ? 'disabled' : ''}>📥 โหลดรูปเก็บไว้</button>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${state.cols.map(c => {
            if (c.type === 'skip') {
              return `<div class="col-card" style="opacity:.6;padding:5px 9px;"><div class="col-top"><span class="col-name">${esc(c.code)} ${esc(c.col)}</span><span class="badge b-gray">⏭️ ข้าม</span></div></div>`;
            }
            const hasFiles = c.items && c.items.length > 0;
            const isArmed = state.armedColIdx === c.idx;
            return `
              <div class="col-card ${isArmed ? 'armed' : (c.done ? 'done' : '')}">
                <div class="col-top">
                  <div class="col-name">${esc(c.code)} ${esc(c.col)}</div>
                  ${c.done ? '<span class="badge b-green">✅ เสร็จ</span>' : (c.type === 'text' ? '<span class="badge b-amber">ข้อความ</span>' : (hasFiles ? '<span class="badge b-green">มีไฟล์</span>' : '<span class="badge b-gray">No</span>'))}
                </div>
                <div class="row" style="margin-top:5px;justify-content:space-between;">
                  <span style="font-size:11px;color:#334155;max-width:165px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                    ${c.type === 'text' ? esc(c.text) : (hasFiles ? (c.cache ? '✅ โหลดแล้ว' : 'พร้อมโหลด') : 'ใส่ "No"')}
                  </span>
                  <div class="row">
                    ${c.type === 'text' || !hasFiles
                      ? `<button class="btn btn-ghost btn-sm act-txt" data-idx="${c.idx}">📋 Copy "${c.type === 'text' ? esc(c.text.slice(0, 10)) : 'No'}"</button>`
                      : `<button class="btn btn-suc btn-sm act-img" data-idx="${c.idx}">🖼️ Copy รูป</button>
                         <button class="btn ${isArmed ? 'btn-pri' : 'btn-out'} btn-sm act-att" data-idx="${c.idx}">📎 แนบ</button>`}
                  </div>
                </div>
              </div>`;
          }).join('')}
        </div>`;

    body.innerHTML = colsHtml;

    if ($('btn-clear-case')) $('btn-clear-case').onclick = clearActiveCase;
    if ($('btn-copy-so')) $('btn-copy-so').onclick = () => {
      navigator.clipboard.writeText(state.selectedJob.SO_Number).catch(() => {});
      setStatus(`คัดลอก ${state.selectedJob.SO_Number} แล้ว! กด Ctrl+F ใน Feishu เพื่อหาแถวได้เลย`);
    };
    if ($('btn-preload')) $('btn-preload').onclick = preloadAll;
    if ($('btn-paste-row')) $('btn-paste-row').onclick = pasteEntireRowOneClick;
    if ($('btn-stop-auto')) $('btn-stop-auto').onclick = () => { state.stopRequested = true; setStatus('กำลังหยุด...'); };
    shadow.querySelectorAll('.act-txt').forEach(b => { b.onclick = () => copyColText(Number(b.dataset.idx)); });
    shadow.querySelectorAll('.act-img').forEach(b => { b.onclick = () => copyInCellImage(Number(b.dataset.idx)); });
    shadow.querySelectorAll('.act-att').forEach(b => { b.onclick = () => armAttachment(Number(b.dataset.idx)); });
  }

  $('btn-hdr-cfg').onclick = () => { state.calibrating = !state.calibrating; renderBody(); };
  $('btn-min').onclick = () => { $('pct-panel').classList.add('hidden'); $('pct-fab').classList.remove('hidden'); };
  $('pct-fab').onclick = () => { $('pct-fab').classList.add('hidden'); $('pct-panel').classList.remove('hidden'); };

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'PCT_TOGGLE_PANEL') {
      const h = $('pct-panel').classList.contains('hidden');
      $('pct-panel').classList.toggle('hidden', !h);
      $('pct-fab').classList.toggle('hidden', h);
    } else if (msg && msg.type === 'PCT_ACTIVE_CASE_UPDATED' && msg.packet) {
      applyPacketToActiveCase(msg.packet);
      $('pct-fab').classList.add('hidden');
      $('pct-panel').classList.remove('hidden');
    }
  });

  (async function init() {
    const saved = await sendBg({ type: 'PCT_GET_ACTIVE_CASE' });
    if (saved && saved.ok && saved.packet) {
      applyPacketToActiveCase(saved.packet);
    } else {
      renderBody();
    }
  })();
})();
