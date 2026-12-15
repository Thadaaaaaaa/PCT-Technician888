/**
 * PCT -> Feishu Auto-Uploader (Content Script with Shadow DOM Floating Panel)
 * - Fetches live jobs directly from PCT Technician (Google Apps Script)
 * - Auto-finds Order Number (ASTH...) inside Feishu Sheet
 * - Arms Feishu's file upload button so clicking Insert Image / Attachment uploads
 *   the exact PCT photo(s) automatically without opening Windows File Explorer
 * - Automatically outputs "No" for unattached columns
 * - 1-Click Save All Case Photos locally as a neat ZIP archive
 */
(function () {
  'use strict';
  if (window.__PCT_FEISHU_EXT_LOADED__) return;
  window.__PCT_FEISHU_EXT_LOADED__ = true;

  /* ============================================================
   * MINI PURE-JS ZIP BUILDER (for 1-Click Local Archive Save)
   * ============================================================ */
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(b) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  const u16 = v => [v & 255, (v >>> 8) & 255];
  const u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  function buildZipBlob(entries) {
    const te = new TextEncoder();
    const d = new Date();
    const dosDate = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const local = [], central = [];
    let offset = 0;
    for (const ent of entries) {
      const nb = te.encode(ent.name);
      const db = ent.data;
      const crc = crc32(db), sz = db.length;
      const lh = new Uint8Array([0x50,0x4B,0x03,0x04,20,0,0,8,0,0,...u16(dosTime),...u16(dosDate),...u32(crc),...u32(sz),...u32(sz),...u16(nb.length),0,0]);
      const ch = new Uint8Array([0x50,0x4B,0x01,0x02,20,0,20,0,0,8,0,0,...u16(dosTime),...u16(dosDate),...u32(crc),...u32(sz),...u32(sz),...u16(nb.length),0,0,0,0,0,0,0,0,0,0,0,0,...u32(offset)]);
      local.push(lh, nb, db);
      central.push(ch, nb);
      offset += lh.length + nb.length + sz;
    }
    let cdSz = 0; central.forEach(p => cdSz += p.length);
    const eocd = new Uint8Array([0x50,0x4B,0x05,0x06,0,0,0,0,...u16(entries.length),...u16(entries.length),...u32(cdSz),...u32(offset),0,0]);
    const out = new Uint8Array(offset + cdSz + eocd.length);
    let pos = 0;
    local.forEach(p => { out.set(p, pos); pos += p.length; });
    central.forEach(p => { out.set(p, pos); pos += p.length; });
    out.set(eocd, pos);
    return new Blob([out], { type: 'application/zip' });
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function sendBg(msg) {
    return new Promise(resolve => chrome.runtime.sendMessage(msg, resp => resolve(resp || { ok: false, error: 'No response' })));
  }

  /* ============================================================
   * STATE & 9-COLUMN MAPPER (Exact match to Feishu sheet)
   * ============================================================ */
  const state = {
    open: true,
    session: null,
    jobs: [],
    selectedJob: null,
    cols: [],          // 9 mapped columns with cached media
    armedColIdx: -1,   // currently armed column index for auto-injection
    autoAdvance: true,
    busy: false,
    statusMsg: 'พร้อมใช้งาน'
  };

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
      { idx: 0, code: '7.1', key: 'miHome',       col: 'Connected to Mi Home App？',      type: 'file',  items: byTag.MI_HOME_APP ? [byTag.MI_HOME_APP] : [], prefix: '1_MiHome', done: false, cache: null },
      { idx: 1, code: '7.2', key: 'satisfaction', col: 'SatisfactionForm',                type: 'file',  items: (byTag.SURVEY_PHOTO ? [byTag.SURVEY_PHOTO] : (f.Survey_Photo_URL ? [{ tag: 'SURVEY_PHOTO', url: f.Survey_Photo_URL }] : [])), prefix: '2_SatisfactionForm', done: false, cache: null },
      { idx: 2, code: '7.3', key: 'riskSig',      col: 'Service Order Signature',         type: 'file',  items: byTag.RISK_WAIVER_IMG ? [byTag.RISK_WAIVER_IMG] : [], prefix: '3_RiskWaiver', done: false, cache: null },
      { idx: 3, code: '7.4', key: 'probDesc',     col: 'Problem description',             type: 'text',  text: probDesc, items: [], prefix: '4_ProblemDesc', done: false, cache: null },
      { idx: 4, code: '7.5', key: 'lineOa',       col: 'Phone number on the User Manual', type: 'file',  items: byTag.LINE_OA_PHOTO ? [byTag.LINE_OA_PHOTO] : [], prefix: '5_LineOA', done: false, cache: null },
      { idx: 5, code: '7.6', key: 'cleaning',     col: 'Video of cleaning the room',      type: 'file',  items: byTag.CLEANING_VIDEO ? [byTag.CLEANING_VIDEO] : [], prefix: '6_Cleaning', done: false, cache: null },
      { idx: 6, code: '7.7', key: 'serviceChg',   col: 'Service Charge Form',             type: 'file',  items: byTag.SERVICE_CHARGE_IMG ? [byTag.SERVICE_CHARGE_IMG] : [], prefix: '7_ServiceCharge', done: false, cache: null },
      { idx: 7, code: '7.8', key: 'invoiceSlip',  col: 'Invoice No',                      type: 'file',  items: (byTag.SLIP ? [byTag.SLIP] : (j.Slip_Drive_URL ? [{ tag: 'SLIP', url: j.Slip_Drive_URL }] : [])), prefix: '8_InvoiceSlip', done: false, cache: null },
      { idx: 8, code: '7.9', key: 'others',       col: 'รูปอื่นๆ',                         type: 'multi', items: otherPhotos, prefix: '9_Other', done: false, cache: null }
    ];
  }

  /* ============================================================
   * CREATE SHADOW DOM FLOATING PANEL
   * ============================================================ */
  const host = document.createElement('div');
  host.id = 'pct-feishu-ext-host';
  host.style.cssText = 'position:fixed;top:64px;right:14px;z-index:2147483647;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;';
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      * { box-sizing: border-box; }
      .fab { background:#0F4C81; color:#fff; border:none; border-radius:999px; padding:10px 16px; font-weight:800; font-size:13px; cursor:pointer; box-shadow:0 6px 20px rgba(15,76,129,.4); display:flex; align-items:center; gap:6px; }
      .panel { width:360px; max-height:calc(100vh - 90px); background:#fff; border:2px solid #0F4C81; border-radius:14px; box-shadow:0 14px 40px rgba(15,23,42,.28); display:flex; flex-direction:column; overflow:hidden; color:#0F172A; font-size:12.5px; }
      .head { background:linear-gradient(135deg,#0D2B4E,#0F4C81); color:#fff; padding:10px 12px; display:flex; justify-content:space-between; align-items:center; gap:8px; }
      .head-title { font-weight:800; font-size:13.5px; }
      .body { padding:10px 12px; overflow-y:auto; flex:1; display:flex; flex-direction:column; gap:8px; }
      .btn { border:none; border-radius:8px; padding:6px 10px; font-size:12px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:4px; }
      .btn:disabled { opacity:.5; cursor:not-allowed; }
      .btn-pri { background:#0F4C81; color:#fff; }
      .btn-suc { background:#059669; color:#fff; }
      .btn-warn { background:#D97706; color:#fff; }
      .btn-out { background:#fff; color:#0F4C81; border:1px solid #93C5FD; }
      .btn-ghost { background:#F1F5F9; color:#334155; }
      .btn-sm { padding:4px 8px; font-size:11px; }
      .inp { width:100%; padding:7px 9px; border:1px solid #CBD5E1; border-radius:8px; font-size:12.5px; }
      .status-bar { background:#EFF6FF; color:#0369A1; font-size:11.5px; font-weight:700; padding:6px 10px; border-top:1px solid #BAE6FD; }
      .col-card { border:1.5px solid #E2E8F0; border-radius:9px; padding:7px 9px; background:#F8FAFC; transition:all .15s; }
      .col-card.armed { border-color:#059669; background:#ECFDF5; box-shadow:0 0 0 2px rgba(5,150,105,.25); }
      .col-card.done { border-color:#93C5FD; background:#EFF6FF; opacity:.85; }
      .col-top { display:flex; justify-content:space-between; align-items:center; gap:6px; }
      .col-name { font-weight:800; font-size:11.5px; color:#0F4C81; }
      .badge { display:inline-block; padding:1px 6px; border-radius:999px; font-size:10px; font-weight:700; }
      .b-green { background:#DCFCE7; color:#166534; }
      .b-gray { background:#E2E8F0; color:#475569; }
      .b-amber { background:#FEF3C7; color:#92400E; }
      .hidden { display:none !important; }
      .row { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
    </style>
    <button id="pct-fab" class="fab hidden">🚀 PCT → Feishu</button>
    <div id="pct-panel" class="panel">
      <div class="head">
        <div>
          <div class="head-title">🚀 PCT → Feishu Auto-Uploader</div>
          <div style="font-size:10.5px;color:#BAE6FD;" id="pct-user-lbl">เชื่อมตรงกับระบบ PCT</div>
        </div>
        <div class="row">
          <button id="btn-logout" class="btn btn-sm" style="background:rgba(255,255,255,.15);color:#fff;" title="ออกจากระบบ">ออก</button>
          <button id="btn-min" class="btn btn-sm" style="background:rgba(255,255,255,.2);color:#fff;">—</button>
        </div>
      </div>
      <div class="body" id="pct-body"></div>
      <div class="status-bar" id="pct-status">สถานะ: พร้อมทำงาน</div>
    </div>
  `;

  const $ = id => shadow.getElementById(id);

  function setStatus(msg) {
    state.statusMsg = msg;
    const el = $('pct-status');
    if (el) el.textContent = 'สถานะ: ' + msg;
  }

  /* ============================================================
   * PAGE HOOK EVENTS (Auto-Advance after Feishu File Upload!)
   * ============================================================ */
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data) return;
    if (ev.data.type === 'PCT_UPLOAD_INJECTED') {
      const idx = ev.data.colIndex;
      if (state.cols[idx]) {
        state.cols[idx].done = true;
      }
      state.armedColIdx = -1;
      setStatus(`✅ แทรกไฟล์ "${ev.data.colName}" (${ev.data.count} ไฟล์) ลง Feishu สำเร็จ!`);
      if (state.autoAdvance) {
        advanceToNextCol(idx + 1);
      } else {
        renderBody();
      }
    } else if (ev.data.type === 'PCT_UPLOAD_ERROR') {
      setStatus('❌ แทรกไฟล์ผิดพลาด: ' + ev.data.error);
    }
  });

  function armColumn(colIdx) {
    const col = state.cols[colIdx];
    if (!col) return;
    if (col.type === 'text' || !col.items.length) {
      const txt = col.type === 'text' ? (col.text || 'No') : 'No';
      navigator.clipboard.writeText(txt).catch(() => {});
      col.done = true;
      state.armedColIdx = -1;
      window.postMessage({ type: 'PCT_DISARM_UPLOAD' }, '*');
      setStatus(`📋 คัดลอก "${txt}" ให้ช่อง ${col.code} ${col.col} แล้ว! กด Ctrl+V วางได้เลย`);
      renderBody();
      return;
    }
    if (!col.cache || !col.cache.length) {
      loadColumnMediaAndArm(colIdx);
      return;
    }
    state.armedColIdx = colIdx;
    window.postMessage({
      type: 'PCT_ARM_UPLOAD',
      payload: { colIndex: colIdx, colName: col.col, files: col.cache }
    }, '*');
    setStatus(`🎯 พร้อมแทรก "${col.code} ${col.col}" (${col.cache.length} ไฟล์) — กดปุ่มแทรกรูป/แนบไฟล์ใน Feishu ได้เลย!`);
    renderBody();
  }

  async function loadColumnMediaAndArm(colIdx) {
    const col = state.cols[colIdx];
    if (!col || !col.items.length) return armColumn(colIdx);
    setStatus(`⏳ กำลังโหลดไฟล์สำหรับ ${col.code} ${col.col}...`);
    const files = [];
    for (let i = 0; i < col.items.length; i++) {
      const it = col.items[i];
      const fname = col.type === 'multi'
        ? `${col.prefix}_${String(i + 1).padStart(2, '0')}_${it.tag || 'img'}`
        : `${col.prefix}_${it.tag || 'file'}`;
      const r = await sendBg({ type: 'PCT_FETCH_MEDIA', url: it.url, fileName: fname });
      if (r.ok && r.base64) files.push({ name: r.name, mimeType: r.mimeType, base64: r.base64 });
    }
    col.cache = files;
    if (!files.length) {
      setStatus(`⚠️ โหลดไฟล์ไม่สำเร็จสำหรับ ${col.code}`);
      renderBody();
      return;
    }
    armColumn(colIdx);
  }

  function advanceToNextCol(startIdx) {
    for (let i = startIdx; i < state.cols.length; i++) {
      const c = state.cols[i];
      if (c.done) continue;
      if (c.items && c.items.length > 0) {
        armColumn(i);
        return;
      } else {
        // Copy "No" or Problem description ready for quick Ctrl+V
        const txt = c.type === 'text' ? (c.text || 'No') : 'No';
        navigator.clipboard.writeText(txt).catch(() => {});
        setStatus(`📋 ช่องถัดไป ${c.code} ${c.col} = "${txt}" (คัดลอกไว้แล้ว กด Ctrl+V แล้วกดปุ่มช่องไฟล์ถัดไป)`);
        renderBody();
        return;
      }
    }
    setStatus('🎉 ครบทั้ง 9 คอลัมน์แล้ว! สามารถเลือกเคสถัดไปได้เลย');
    renderBody();
  }

  async function preloadAllCaseMedia() {
    if (!state.selectedJob || state.busy) return;
    state.busy = true;
    renderBody();
    let loadedCount = 0;
    for (let i = 0; i < state.cols.length; i++) {
      const col = state.cols[i];
      if (!col.items.length) continue;
      setStatus(`⏳ กำลังโหลดไฟล์เคสนี้ (${col.code} ${col.col})...`);
      const files = [];
      for (let k = 0; k < col.items.length; k++) {
        const it = col.items[k];
        const fname = col.type === 'multi'
          ? `${col.prefix}_${String(k + 1).padStart(2, '0')}_${it.tag || 'img'}`
          : `${col.prefix}_${it.tag || 'file'}`;
        const r = await sendBg({ type: 'PCT_FETCH_MEDIA', url: it.url, fileName: fname });
        if (r.ok && r.base64) {
          files.push({ name: r.name, mimeType: r.mimeType, base64: r.base64 });
          loadedCount++;
        }
      }
      col.cache = files;
    }
    state.busy = false;
    setStatus(`✅ โหลดไฟล์ครบแล้ว (${loadedCount} ไฟล์) — พร้อมแทรกลง Feishu ทันที!`);
    // Auto-arm first file column!
    const firstFileIdx = state.cols.findIndex(c => c.items.length > 0 && c.cache && c.cache.length > 0);
    if (firstFileIdx >= 0) armColumn(firstFileIdx);
    else renderBody();
  }

  async function saveCaseLocallyZip() {
    if (!state.selectedJob) return;
    if (state.cols.some(c => c.items.length > 0 && !c.cache)) {
      await preloadAllCaseMedia();
    }
    const entries = [];
    const summaryLines = [
      `Order: ${state.selectedJob.SO_Number}`,
      `Date: ${state.selectedJob.Service_Date}`,
      `Customer: ${state.selectedJob.Customer_Name}`,
      ''
    ];
    state.cols.forEach(c => {
      if (c.type === 'text') {
        summaryLines.push(`${c.code} ${c.col}: ${c.text || 'No'}`);
      } else if (!c.cache || !c.cache.length) {
        summaryLines.push(`${c.code} ${c.col}: No`);
      } else {
        summaryLines.push(`${c.code} ${c.col}: ${c.cache.map(f => f.name).join(', ')}`);
        c.cache.forEach(f => {
          const folder = c.type === 'multi' ? '9_Other/' : '';
          entries.push({ name: folder + f.name, data: b64ToBytes(f.base64) });
        });
      }
    });
    const te = new TextEncoder();
    entries.push({ name: '0_Summary_9Cols.txt', data: new Uint8Array([0xEF,0xBB,0xBF,...te.encode(summaryLines.join('\r\n'))]) });
    const blob = buildZipBlob(entries);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(state.selectedJob.SO_Number || 'PCT').replace(/[^\w-]/g,'')}_Feishu9Cols.zip`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
    setStatus(`💾 เซฟไฟล์เคสนี้ลงเครื่องแล้ว (${entries.length - 1} ไฟล์)`);
  }

  function findOrderInFeishu() {
    if (!state.selectedJob || !state.selectedJob.SO_Number) return;
    const so = state.selectedJob.SO_Number;
    navigator.clipboard.writeText(so).catch(() => {});
    // Trigger Feishu's Ctrl+F Find bar
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', keyCode: 70, ctrlKey: true, bubbles: true, cancelable: true }));
    setTimeout(() => {
      // Try filling Feishu's search input if opened
      const inputs = Array.from(document.querySelectorAll('input[type="text"], input[type="search"], input[placeholder*="ค้นหา"], input[placeholder*="Find"], input[placeholder*="查找"], input[placeholder*="搜索"]'));
      const active = document.activeElement && document.activeElement.tagName === 'INPUT' ? document.activeElement : inputs.find(el => el.offsetParent !== null);
      if (active) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(active, so);
        active.dispatchEvent(new Event('input', { bubbles: true }));
        active.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
        setStatus(`🔍 ค้นหา "${so}" ใน Feishu แล้ว! (คัดลอกไว้ในคลิปบอร์ดด้วย)`);
      } else {
        setStatus(`📋 คัดลอก "${so}" แล้ว! กด Ctrl+F แล้ว Ctrl+V ในหน้า Feishu เพื่อกระโดดไปแถวนี้ทันที`);
      }
    }, 300);
  }

  /* ============================================================
   * RENDER UI
   * ============================================================ */
  function renderBody() {
    const body = $('pct-body');
    const userLbl = $('pct-user-lbl');
    $('btn-logout').classList.toggle('hidden', !state.session);

    if (!state.session) {
      userLbl.textContent = 'เข้าสู่ระบบ PCT Admin (รหัสเดียวกับหน้าหลังบ้าน)';
      body.innerHTML = `
        <div style="font-weight:700;margin-bottom:2px;">รหัสพนักงาน (เช่น ADMIN01)</div>
        <input id="ext-uid" class="inp" value="ADMIN01" />
        <div style="font-weight:700;margin-top:4px;">รหัสผ่าน / PIN</div>
        <input id="ext-pin" type="password" class="inp" placeholder="1111" />
        <button id="ext-login-btn" class="btn btn-pri" style="width:100%;margin-top:6px;">🔐 เข้าสู่ระบบดึงเคส PCT</button>
      `;
      $('ext-login-btn').onclick = async () => {
        const uid = $('ext-uid').value.trim();
        const pin = $('ext-pin').value.trim();
        if (!uid || !pin) return setStatus('กรุณากรอกรหัสพนักงานและ PIN');
        setStatus('กำลังเข้าสู่ระบบ...');
        const res = await sendBg({ type: 'PCT_LOGIN', userId: uid, pin });
        if (!res.ok) return setStatus('❌ ' + (res.error || 'เข้าสู่ระบบไม่สำเร็จ'));
        state.session = res.session;
        setStatus('เข้าสู่ระบบสำเร็จ กำลังโหลดรายการเคส...');
        await loadJobs();
      };
      return;
    }

    userLbl.textContent = `${state.session.fullName || state.session.userId} • ${state.jobs.length} เคส`;

    const selSo = state.selectedJob ? state.selectedJob.Job_ID : '';
    const optionsHtml = state.jobs.map(j =>
      `<option value="${esc(j.Job_ID)}" ${j.Job_ID === selSo ? 'selected' : ''}>${esc(j.SO_Number)} | ${esc(j.Customer_Name || '-')} (${esc(j.Service_Date || '')})</option>`
    ).join('');

    let colsHtml = '';
    if (state.selectedJob) {
      colsHtml = `
        <div class="row" style="justify-content:space-between;">
          <button id="btn-find-so" class="btn btn-out btn-sm" style="flex:1;">🔍 หาแถว ${esc(state.selectedJob.SO_Number)}</button>
          <button id="btn-preload" class="btn btn-pri btn-sm" style="flex:1;" ${state.busy ? 'disabled' : ''}>⚡ โหลดรูปพร้อมแทรก</button>
        </div>
        <div class="row">
          <button id="btn-save-zip" class="btn btn-suc btn-sm" style="flex:1;" ${state.busy ? 'disabled' : ''}>💾 เซฟไฟล์เคสนี้ลงเครื่อง (ZIP)</button>
          <button id="btn-disarm" class="btn btn-ghost btn-sm">หยุดแทรก</button>
        </div>
        <div style="font-size:11px;color:#475569;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:8px;padding:6px 8px;">
          กด <strong>⚡ โหลดรูปพร้อมแทรก</strong> → ช่องสีเขียวคือคิวถัดไป กดแทรกไฟล์ใน Feishu ได้เลย (ช่องไหนขึ้น <strong>No</strong> กดคัดลอก)
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${state.cols.map(c => {
            const isArmed = state.armedColIdx === c.idx;
            const hasFiles = c.items && c.items.length > 0;
            const cached = c.cache && c.cache.length > 0;
            return `
              <div class="col-card ${isArmed ? 'armed' : (c.done ? 'done' : '')}">
                <div class="col-top">
                  <div class="col-name">${esc(c.code)} ${esc(c.col)}</div>
                  <div>
                    ${isArmed ? '<span class="badge b-green">🎯 พร้อมแทรก</span>'
                      : (c.done ? '<span class="badge b-green">✅ เสร็จ</span>'
                        : (c.type === 'text' ? '<span class="badge b-amber">ข้อความ</span>'
                          : (hasFiles ? `<span class="badge b-amber">${c.items.length} ไฟล์</span>` : '<span class="badge b-gray">No</span>')))}
                  </div>
                </div>
                <div class="row" style="margin-top:5px;justify-content:space-between;">
                  <div style="font-size:11px;color:#334155;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:190px;">
                    ${c.type === 'text' ? esc(c.text || 'No') : (hasFiles ? (cached ? `✅ โหลดแล้ว ${c.cache.length} ไฟล์` : `พร้อมโหลด (${c.items.length} ไฟล์)`) : 'ไม่ได้แนบ -> ใส่ "No"')}
                  </div>
                  ${c.type === 'text' || !hasFiles
                    ? `<button class="btn btn-ghost btn-sm col-act" data-idx="${c.idx}">📋 Copy "${c.type === 'text' ? 'ข้อความ' : 'No'}"</button>`
                    : `<button class="btn ${isArmed ? 'btn-suc' : 'btn-out'} btn-sm col-act" data-idx="${c.idx}">${isArmed ? '🎯 คลิกแทรกใน Feishu!' : '⚡ เตรียมแทรกช่องนี้'}</button>`}
                </div>
              </div>`;
          }).join('')}
        </div>`;
    }

    body.innerHTML = `
      <div class="row">
        <input id="ext-search" class="inp" style="flex:1;" placeholder="🔍 พิมพ์ค้นหาเลข ASTH หรือชื่อลูกค้า..." />
        <button id="btn-refresh" class="btn btn-ghost btn-sm">🔄</button>
      </div>
      <select id="ext-job-sel" class="inp">
        <option value="">-- เลือกใบงาน (${state.jobs.length} เคส) --</option>
        ${optionsHtml}
      </select>
      ${colsHtml}
    `;

    $('btn-refresh').onclick = loadJobs;
    $('ext-search').oninput = (e) => {
      const q = e.target.value.trim().toLowerCase();
      const sel = $('ext-job-sel');
      const filtered = state.jobs.filter(j => !q || `${j.SO_Number} ${j.Customer_Name} ${j.Service_Date}`.toLowerCase().includes(q));
      sel.innerHTML = `<option value="">-- พบ ${filtered.length} เคส --</option>` + filtered.map(j =>
        `<option value="${esc(j.Job_ID)}">${esc(j.SO_Number)} | ${esc(j.Customer_Name || '-')} (${esc(j.Service_Date || '')})</option>`
      ).join('');
    };
    $('ext-job-sel').onchange = (e) => {
      const j = state.jobs.find(x => x.Job_ID === e.target.value);
      state.selectedJob = j || null;
      state.cols = j ? mapJobTo9Cols(j) : [];
      state.armedColIdx = -1;
      window.postMessage({ type: 'PCT_DISARM_UPLOAD' }, '*');
      setStatus(j ? `เลือกเคส ${j.SO_Number} แล้ว — กด "⚡ โหลดรูปพร้อมแทรก"` : 'พร้อมใช้งาน');
      renderBody();
    };
    if ($('btn-find-so')) $('btn-find-so').onclick = findOrderInFeishu;
    if ($('btn-preload')) $('btn-preload').onclick = preloadAllCaseMedia;
    if ($('btn-save-zip')) $('btn-save-zip').onclick = saveCaseLocallyZip;
    if ($('btn-disarm')) $('btn-disarm').onclick = () => {
      state.armedColIdx = -1;
      window.postMessage({ type: 'PCT_DISARM_UPLOAD' }, '*');
      setStatus('หยุดโหมดแทรกอัตโนมัติชั่วคราว (เลือกไฟล์ปกติได้)');
      renderBody();
    };
    shadow.querySelectorAll('.col-act').forEach(btn => {
      btn.onclick = () => armColumn(Number(btn.dataset.idx));
    });
  }

  async function loadJobs() {
    setStatus('กำลังโหลดใบงานล่าสุดจาก PCT...');
    const res = await sendBg({ type: 'PCT_GET_JOBS' });
    if (!res.ok) {
      if (String(res.error || '').startsWith('UNAUTHORIZED')) {
        state.session = null;
        await sendBg({ type: 'PCT_LOGOUT' });
      }
      setStatus('❌ ' + (res.error || 'โหลดเคสไม่สำเร็จ'));
      renderBody();
      return;
    }
    state.jobs = (res.jobs || []).filter(j => j.Review_Status !== 'PRE_INSTALL');
    setStatus(`โหลดสำเร็จ ${state.jobs.length} เคส`);
    renderBody();
  }

  $('btn-min').onclick = () => {
    $('pct-panel').classList.add('hidden');
    $('pct-fab').classList.remove('hidden');
  };
  $('pct-fab').onclick = () => {
    $('pct-fab').classList.add('hidden');
    $('pct-panel').classList.remove('hidden');
  };
  $('btn-logout').onclick = async () => {
    await sendBg({ type: 'PCT_LOGOUT' });
    state.session = null;
    state.selectedJob = null;
    state.cols = [];
    renderBody();
  };

  // Allow clicking the Chrome toolbar icon to open/close this panel anytime!
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'PCT_TOGGLE_PANEL') {
      const hidden = $('pct-panel').classList.contains('hidden');
      $('pct-panel').classList.toggle('hidden', !hidden);
      $('pct-fab').classList.toggle('hidden', hidden);
    }
  });

  (async function init() {
    const st = await sendBg({ type: 'PCT_GET_STATE' });
    state.session = st.session || null;
    renderBody();
    if (state.session) await loadJobs();
  })();
})();
