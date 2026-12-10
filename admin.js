/**
 * PCT FlowAccount-Style Back-Office Controller
 */
(function () {
  'use strict';

  const state = {
    boot: null,
    currentPage: 'dashboard',
    jobs: [],
    docs: [],
    matrix: null,
    transfers: [],
    ledgerRows: [],
    manualItems: []
  };

  const $ = id => document.getElementById(id);

  const PAGE_TITLES = {
    dashboard: 'ภาพรวมระบบ (Dashboard)',
    jobs: 'งานหน้างาน & ตรวจสลิป (Job Inbox)',
    documents: 'ใบเสร็จรับเงิน / ใบกำกับภาษี (FlowAccount Style)',
    warehouse: 'สต็อกคลังกลาง Bangna (Warehouse)',
    vans: 'สต็อกแยกรถ & เพดานเบิกสูงสุด (Vehicle Stock)',
    transfers: 'ใบเบิกของขึ้นรถ / คืนคลัง (Stock Transfer TF)',
    ledger: 'Stock Card ประวัติเคลื่อนไหวสินค้า',
    audit: 'ตรวจนับสต็อกจริงบนรถ (Stock Audit)',
    settings: 'ตั้งค่าระบบ & Google Sheets'
  };

  async function init() {
    $('btn-adm-login').addEventListener('click', doLogin);
    $('adm-pin').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
    $('btn-adm-api-login').addEventListener('click', promptApiUrl);
    $('btn-adm-logout').addEventListener('click', () => { PCT.setSession(null); location.reload(); });

    document.querySelectorAll('.sidebar .sb-item').forEach(btn => {
      btn.addEventListener('click', () => goPage(btn.dataset.page));
    });

    $('wh-search').addEventListener('input', renderWarehouseTable);
    $('van-matrix-plate').addEventListener('change', renderVansTable);
    $('van-matrix-search').addEventListener('input', renderVansTable);
    $('tf-filter-plate').addEventListener('change', loadTransfers);

    const sess = PCT.getSession();
    if (sess && sess.token && sess.user && sess.user.role === 'ADMIN') {
      await enterConsole();
    }
  }

  async function doLogin() {
    const userId = $('adm-uid').value.trim();
    const pin = $('adm-pin').value.trim();
    $('btn-adm-login').disabled = true;
    try {
      const res = await PCT.api('login', { userId, pin });
      if (!res.ok) return PCT.toast(res.error || 'เข้าสู่ระบบไม่สำเร็จ', 'error');
      if (res.user.role !== 'ADMIN') return PCT.toast('บัญชีนี้เป็นสิทธิ์ช่างหน้างาน ไม่สามารถเข้าหลังบ้านได้', 'error');
      PCT.setSession({ token: res.token, user: res.user });
      await enterConsole();
    } catch (e) {
      PCT.toast('เชื่อมต่อไม่สำเร็จ: ' + e.message, 'error');
    } finally {
      $('btn-adm-login').disabled = false;
    }
  }

  async function enterConsole() {
    const res = await PCT.api('bootstrap');
    if (!res.ok) { PCT.setSession(null); return PCT.toast(res.error, 'error'); }
    state.boot = res;
    $('admin-login-view').classList.add('hidden');
    $('admin-app').classList.remove('hidden');
    $('sb-user-name').textContent = `${res.user.fullName} (${res.user.userId})`;
    $('sb-mode-label').textContent = '🟢 ระบบจริง (Google Sheets)';

    populatePlateSelects();
    goPage('dashboard');
  }

  function populatePlateSelects() {
    const vOpts = (state.boot.vehicles || []).map(v => `<option value="${PCT.esc(v.Plate_No)}">${PCT.esc(v.Plate_No)}</option>`).join('');
    $('filter-job-plate').innerHTML = '<option value="">รถทุกคัน</option>' + vOpts;
    $('van-matrix-plate').innerHTML = vOpts;
    $('tf-filter-plate').innerHTML = '<option value="">รถทุกคัน</option>' + vOpts;
    $('led-loc').innerHTML = '<option value="">ทุกตำแหน่ง (คลัง+รถ)</option><option value="WH-BANGNA">WH-BANGNA (คลังกลาง)</option>' + vOpts;
    $('audit-plate').innerHTML = vOpts;
  }

  function goPage(page) {
    state.currentPage = page;
    document.querySelectorAll('.adm-page').forEach(p => p.classList.add('hidden'));
    document.querySelectorAll('.sidebar .sb-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
    $('page-' + page).classList.remove('hidden');
    $('page-heading').textContent = PAGE_TITLES[page] || page;
    refreshCurrent();
  }

  async function refreshCurrent() {
    const p = state.currentPage;
    if (p === 'dashboard') await loadDashboard();
    else if (p === 'jobs') await loadJobs();
    else if (p === 'documents') await loadDocuments();
    else if (p === 'warehouse' || p === 'vans') await loadMatrix();
    else if (p === 'transfers') await loadTransfers();
    else if (p === 'ledger') await loadLedger();
    else if (p === 'audit') { await loadMatrix(); loadAuditForm(); await loadAuditsHistory(); }
    else if (p === 'settings') renderSettings();
  }

  /* ============================================================
   * 1. DASHBOARD
   * ============================================================ */
  async function loadDashboard() {
    const res = await PCT.api('getAdminDashboard');
    if (!res.ok) return PCT.toast(res.error, 'error');
    const k = res.kpi;
    $('dash-kpis').innerHTML = `
      <div class="kpi-card green"><div class="kpi-label">ยอดขายหน้างานวันนี้ (รวม VAT)</div><div class="kpi-value">฿${PCT.fmtMoney(k.todaySales)}</div></div>
      <div class="kpi-card"><div class="kpi-label">ยอดขายสะสมเดือนนี้</div><div class="kpi-value">฿${PCT.fmtMoney(k.monthSales)}</div></div>
      <div class="kpi-card amber"><div class="kpi-label">ใบงานรอตรวจสลิป / ใบเบิกรออนุมัติ</div><div class="kpi-value">${k.pendingJobs} งาน / ${k.pendingTransfers} TF</div></div>
      <div class="kpi-card ${k.lowStockCount > 0 ? 'red' : 'green'}"><div class="kpi-label">สินค้าคลังกลางใกล้หมด / บิลที่ออกแล้ว</div><div class="kpi-value">${k.lowStockCount} SKU / ${k.issuedDocsCount} บิล</div></div>
    `;

    $('dash-recent-jobs').innerHTML = `
      <table class="data-table">
        <thead><tr><th>SO / Job</th><th>วันที่</th><th>รถ</th><th>ลูกค้า</th><th class="num">ยอดสุทธิ</th><th>สถานะ</th></tr></thead>
        <tbody>
          ${(res.recentJobs || []).map(j => `
            <tr>
              <td><strong>${PCT.esc(j.SO_Number)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(j.Job_ID)}</div></td>
              <td>${PCT.esc(j.Service_Date)}</td>
              <td>${PCT.esc(j.Plate_No)}</td>
              <td>${PCT.esc(j.Customer_Name || '-')}</td>
              <td class="num"><strong>฿${PCT.fmtMoney(j.Grand_Total)}</strong></td>
              <td>${jobStatusBadge(j.Review_Status)}</td>
            </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--muted);">ยังไม่มีใบงานเข้ามา</td></tr>'}
        </tbody>
      </table>`;

    $('dash-low-stock').innerHTML = `
      <table class="data-table">
        <thead><tr><th>SKU / สินค้า</th><th class="num">คงเหลือ</th><th class="num">จุดสั่งซื้อ</th></tr></thead>
        <tbody>
          ${(res.lowStockItems || []).map(w => `
            <tr>
              <td><strong>${PCT.esc(w.Item_Name_TH)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(w.Stock_SKU)}</div></td>
              <td class="num" style="color:var(--danger);font-weight:700;">${w.WH_On_Hand} ${PCT.esc(w.Unit)}</td>
              <td class="num">${w.Min_Reorder_Qty}</td>
            </tr>`).join('') || '<tr><td colspan="3" style="text-align:center;color:var(--success);font-weight:600;">✅ สต็อกคลังกลางทุกรายการอยู่ในเกณฑ์ปกติ</td></tr>'}
        </tbody>
      </table>`;
  }

  function jobStatusBadge(st) {
    const m = {
      PENDING_REVIEW: '<span class="badge badge-amber">รอตรวจสลิป</span>',
      APPROVED: '<span class="badge badge-blue">อนุมัติแล้ว</span>',
      INVOICED: '<span class="badge badge-green">ออกบิลแล้ว</span>',
      VOID: '<span class="badge badge-red">ยกเลิก</span>'
    };
    return m[st] || `<span class="badge badge-gray">${PCT.esc(st)}</span>`;
  }

  /* ============================================================
   * 2. JOB INBOX & REVIEW -> ISSUE TAX INVOICE
   * ============================================================ */
  async function loadJobs() {
    const status = $('filter-job-status').value;
    const plate = $('filter-job-plate').value;
    const res = await PCT.api('getMyJobs', { status, plate });
    if (!res.ok) return PCT.toast(res.error, 'error');
    state.jobs = res.jobs || [];
    $('jobs-table-wrap').innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>เลขงาน / SO</th><th>วันที่</th><th>ช่าง / รถ</th><th>ลูกค้า</th><th class="num">ส่วนลด</th><th class="num">ยอดสุทธิ (VAT)</th><th>สถานะ</th><th>จัดการ</th></tr>
        </thead>
        <tbody>
          ${state.jobs.map((j, idx) => `
            <tr>
              <td><strong>${PCT.esc(j.SO_Number)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(j.Job_ID)}</div></td>
              <td>${PCT.esc(j.Service_Date)}</td>
              <td>${PCT.esc(j.Tech_Name)}<div style="font-size:11px;color:var(--primary);font-weight:600;">${PCT.esc(j.Plate_No)}</div></td>
              <td>${PCT.esc(j.Customer_Name || '-')}<div style="font-size:11px;color:var(--muted);">${PCT.esc(j.Customer_Phone || '')}</div></td>
              <td class="num">${Number(j.Discount_Amount) > 0 ? `<span style="color:var(--danger);">-฿${PCT.fmtMoney(j.Discount_Amount)}</span><div style="font-size:10px;color:var(--muted);">${PCT.esc(j.Discount_Note || '')}</div>` : '-'}</td>
              <td class="num"><strong>฿${PCT.fmtMoney(j.Grand_Total)}</strong></td>
              <td>${jobStatusBadge(j.Review_Status)} ${j.Linked_Doc_No ? `<div style="font-size:11px;font-weight:700;color:var(--success);">${PCT.esc(j.Linked_Doc_No)}</div>` : ''}</td>
              <td><button class="btn btn-primary btn-sm" onclick="AdminApp.inspectJob(${idx})">🔍 ตรวจ & ออกบิล</button></td>
            </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">ไม่พบใบงานตามเงื่อนไข</td></tr>'}
        </tbody>
      </table>`;
  }

  function inspectJob(idx) {
    const j = state.jobs[idx];
    if (!j) return;
    const f = j.forms || {};
    let photos = [];
    try { photos = JSON.parse(f.Photos_JSON || '[]'); } catch (e) {}

    const imgPreview = url => {
      if (!url) return '<span style="color:var(--muted);font-size:12px;">ไม่มีรูป</span>';
      if (url.startsWith('data:')) return `<img src="${url}" style="max-width:100%;max-height:200px;border-radius:8px;border:1px solid #CBD5E1;" />`;
      return `<a href="${PCT.esc(url)}" target="_blank" class="btn btn-outline btn-sm">🔗 เปิดดูไฟล์ใน Google Drive</a>`;
    };

    $('adm-modal-body').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <h3 style="margin:0;">ตรวจใบงาน SO: ${PCT.esc(j.SO_Number)} (${PCT.esc(j.Job_ID)})</h3>
          <div style="font-size:12px;color:var(--muted);">ช่าง: ${PCT.esc(j.Tech_Name)} | ทะเบียนรถ: ${PCT.esc(j.Plate_No)} | วันที่: ${PCT.esc(j.Service_Date)}</div>
        </div>
        ${jobStatusBadge(j.Review_Status)}
      </div>

      ${j.Edit_Code ? `
      <div style="background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:10px;padding:10px 14px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div>
          <div style="font-size:11px;font-weight:700;color:#92400E;">🔑 รหัสสุ่มสำหรับปลดล็อกแก้ไขเคสนี้ (แสดงเฉพาะหน้าหลังบ้านเท่านั้น)</div>
          <div style="font-size:20px;font-weight:900;letter-spacing:4px;color:#B45309;" id="adm-edit-code-val">${PCT.esc(j.Edit_Code)}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-warning btn-sm" onclick="AdminApp.copyEditCode('${PCT.esc(j.Edit_Code)}')">📋 คัดลอกส่งช่าง</button>
          <button class="btn btn-ghost btn-sm" onclick="AdminApp.regenEditCode('${PCT.esc(j.Job_ID)}')">🔄 สุ่มรหัสใหม่</button>
        </div>
      </div>` : ''}

      <div style="background:#F8FAFC;border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:12px;">
        <div style="font-weight:700;font-size:13px;margin-bottom:8px;">ข้อมูลลูกค้าสำหรับออกใบกำกับภาษี / ใบเสร็จ</div>
        <div class="form-grid">
          <div class="field"><label>ชื่อลูกค้า / นิติบุคคล</label><input id="rev-cname" class="input" value="${PCT.esc(j.Customer_Name || '')}" /></div>
          <div class="field"><label>เบอร์โทร</label><input id="rev-cphone" class="input" value="${PCT.esc(j.Customer_Phone || '')}" /></div>
          <div class="field"><label>เลขประจำตัวผู้เสียภาษี (13 หลัก)</label><input id="rev-ctax" class="input" value="${PCT.esc(j.Customer_Tax_ID || '')}" /></div>
          <div class="field"><label>สาขา</label><input id="rev-cbranch" class="input" value="${PCT.esc(j.Customer_Branch || 'สำนักงานใหญ่')}" /></div>
        </div>
        <div class="field"><label>ที่อยู่</label><input id="rev-caddr" class="input" value="${PCT.esc(j.Customer_Address || '')}" /></div>
      </div>

      <table class="data-table" style="margin-bottom:12px;">
        <thead><tr><th>รายการ</th><th class="num">จำนวน</th><th class="num">ราคา/หน่วย</th><th class="num">รวม (฿)</th><th>ตัดสต็อกรถ</th></tr></thead>
        <tbody>
          ${(j.items || []).map(it => `
            <tr>
              <td>${PCT.esc(it.Item_Name)} ${String(it.Item_ID) === 'CUSTOM' ? '<span class="badge badge-amber">✏️ รายการพิมพ์เอง</span>' : `<span style="font-size:11px;color:var(--muted);">(${PCT.esc(it.Stock_SKU || it.Item_ID)})</span>`}</td>
              <td class="num">${it.Qty} ${PCT.esc(it.Unit)}</td>
              <td class="num">${PCT.fmtMoney(it.Locked_Unit_Price)}</td>
              <td class="num">${PCT.fmtMoney(it.Line_Total)}</td>
              <td>${it.Stock_Deducted === 'TRUE' ? '<span class="badge badge-green">ตัดแล้ว</span>' : '<span class="badge badge-gray">บริการ</span>'}</td>
            </tr>`).join('')}
        </tbody>
      </table>

      <div style="display:flex;justify-content:space-between;background:#EFF6FF;padding:12px;border-radius:10px;margin-bottom:12px;font-size:13px;">
        <div>
          <strong>วิธีชำระ:</strong> ${PCT.esc(j.Payment_Method)}<br/>
          <strong>หมายเหตุส่วนลดจากช่าง:</strong> ${PCT.esc(j.Discount_Note || 'ไม่มี')}
        </div>
        <div style="text-align:right;">
          รวม: ฿${PCT.fmtMoney(j.Subtotal)} | ส่วนลด: -฿${PCT.fmtMoney(j.Discount_Amount)}<br/>
          ก่อน VAT: ฿${PCT.fmtMoney(j.Before_VAT)} | VAT ${j.VAT_Rate}%: ฿${PCT.fmtMoney(j.VAT_Amount)}<br/>
          <strong style="font-size:16px;color:var(--primary);">ยอดสุทธิ: ฿${PCT.fmtMoney(j.Grand_Total)}</strong>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
        <div style="border:1px solid var(--border);border-radius:10px;padding:10px;">
          <div style="font-weight:700;font-size:12px;margin-bottom:6px;">💳 หลักฐานสลิปโอนเงิน</div>
          ${imgPreview(j.Slip_Drive_URL)}
        </div>
        <div style="border:1px solid var(--border);border-radius:10px;padding:10px;">
          <div style="font-weight:700;font-size:12px;margin-bottom:6px;">📂 หลักฐานปิดงาน 8 ช่อง (${photos.length} ไฟล์)</div>
          <div style="font-size:12px;line-height:1.6;">
            • Risk Waiver: <strong>${f.Risk_Waiver_Enabled || (f.riskWaiverEnabled ? 'ใช่' : 'ไม่')}</strong> |
            SO Checklist ผ่าน: <strong>${f.Checklist_Passed || (f.checklistPassed ? 'ใช่' : 'ไม่')}</strong><br/>
            ${photos.map(ph => {
              const isVid = ph.type === 'video' || ph.tag === 'CLEANING_VIDEO';
              if (ph.url && ph.url.startsWith('data:')) {
                return `<div style="margin-top:4px;">• <strong>${PCT.esc(ph.label || ph.tag)}</strong> ${isVid ? '(วิดีโอใน Demo)' : '(แนบแล้ว)'}</div>`;
              }
              return ph.url ? `<div style="margin-top:4px;">• <a href="${PCT.esc(ph.url)}" target="_blank">${isVid ? '🎬' : '🖼️'} ${PCT.esc(ph.label || ph.tag)}</a></div>` : '';
            }).join('')}
            ${j.Drive_Folder_URL ? `<a href="${PCT.esc(j.Drive_Folder_URL)}" target="_blank" class="btn btn-outline btn-sm" style="margin-top:8px;">📁 เปิดโฟลเดอร์ Google Drive งานนี้</a>` : ''}
          </div>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;border-top:1px solid var(--border);padding-top:12px;">
        <div>
          ${j.Review_Status !== 'VOID' ? `<button class="btn btn-danger btn-sm" onclick="AdminApp.voidJob('${PCT.esc(j.Job_ID)}')">❌ ยกเลิกใบงาน (Void & คืนสต็อกรถ)</button>` : ''}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ปิด</button>
          ${j.Review_Status !== 'VOID' && !j.Linked_Doc_No ? `
            <button class="btn btn-outline" onclick="AdminApp.convertJobToDoc(${idx}, 'RECEIPT')">🧾 ออกใบเสร็จอย่างย่อ (RE)</button>
            <button class="btn btn-success" onclick="AdminApp.convertJobToDoc(${idx}, 'TAX_INVOICE')">✅ อนุมัติ & ออกใบกำกับภาษี (INV)</button>
          ` : ''}
        </div>
      </div>
    `;
    $('adm-modal').classList.remove('hidden');
  }

  async function voidJob(jobId) {
    const reason = prompt('ระบุเหตุผลการยกเลิกใบงาน (ระบบจะคืนสต็อกให้รถอัตโนมัติ):');
    if (!reason) return;
    const res = await PCT.api('reviewJob', { jobId, status: 'VOID', reason });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    PCT.toast('ยกเลิกใบงานและคืนสต็อกรถเรียบร้อยแล้ว', 'success');
    loadJobs();
  }

  async function convertJobToDoc(idx, docType) {
    const j = state.jobs[idx];
    const custName = $('rev-cname').value.trim() || 'ลูกค้าทั่วไป';
    const custPhone = $('rev-cphone').value.trim();
    const custTax = $('rev-ctax').value.trim();
    const custBranch = $('rev-cbranch').value.trim();
    const custAddr = $('rev-caddr').value.trim();

    // Update customer details on job record first
    await PCT.api('reviewJob', {
      jobId: j.Job_ID, status: 'APPROVED',
      customerName: custName, customerPhone: custPhone, customerTaxId: custTax,
      customerBranch: custBranch, customerAddress: custAddr
    });

    const items = (j.items || []).map(it => ({
      code: it.Item_ID, name: it.Item_Name, qty: Number(it.Qty), unit: it.Unit,
      unitPrice: Number(it.Locked_Unit_Price), discount: Number(it.Line_Discount || 0)
    }));

    const res = await PCT.api('issueDocument', {
      docType, docDate: PCT.todayStr(), sourceJobId: j.Job_ID, soNumber: j.SO_Number,
      customerName: custName, customerTaxId: custTax, branchCode: custBranch,
      customerAddress: custAddr, customerPhone: custPhone,
      items, discountAmount: Number(j.Discount_Amount || 0), vatRate: Number(j.VAT_Rate || 7),
      paymentStatus: 'PAID', paymentMethod: j.Payment_Method || 'TRANSFER', transferDate: j.Service_Date
    });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    PCT.toast(`ออกเอกสารเลขที่ ${res.docNo} เรียบร้อย!`, 'success');
    await loadDocuments();
    goPage('documents');
    const created = state.docs.find(d => d.Doc_No === res.docNo);
    if (created) openPrintDoc(created);
  }

  /* ============================================================
   * 3. DOCUMENTS (FLOWACCOUNT-STYLE TAX INVOICE / RECEIPT + A4 PRINT)
   * ============================================================ */
  async function loadDocuments() {
    const res = await PCT.api('getDocuments');
    if (!res.ok) return PCT.toast(res.error, 'error');
    state.docs = res.documents || [];
    $('docs-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>เลขที่เอกสาร</th><th>ประเภท</th><th>วันที่</th><th>SO อ้างอิง</th><th>ชื่อลูกค้า</th><th class="num">ยอดรวมสุทธิ</th><th>สถานะ</th><th>ดำเนินการ</th></tr></thead>
        <tbody>
          ${state.docs.map((d, idx) => `
            <tr>
              <td><strong>${PCT.esc(d.Doc_No)}</strong></td>
              <td>${d.Doc_Type === 'RECEIPT' ? '<span class="badge badge-blue">ใบเสร็จ (RE)</span>' : '<span class="badge badge-green">ใบกำกับภาษี (INV)</span>'}</td>
              <td>${PCT.esc(d.Doc_Date)}</td>
              <td>${PCT.esc(d.SO_Number || '-')}</td>
              <td>${PCT.esc(d.Customer_Name)}<div style="font-size:11px;color:var(--muted);">${PCT.esc(d.Customer_Tax_ID || '')}</div></td>
              <td class="num"><strong>฿${PCT.fmtMoney(d.Grand_Total)}</strong></td>
              <td>${d.Payment_Status === 'VOID' ? '<span class="badge badge-red">ยกเลิก VOID</span>' : (d.Payment_Status === 'PAID' ? '<span class="badge badge-green">ชำระแล้ว</span>' : '<span class="badge badge-amber">รอชำระ</span>')}</td>
              <td style="white-space:nowrap;">
                <button class="btn btn-primary btn-sm" onclick="AdminApp.printDocByIdx(${idx})">🖨️ พิมพ์ A4 (2 ชุด)</button>
                ${d.Payment_Status !== 'VOID' ? `<button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="AdminApp.voidDoc('${PCT.esc(d.Doc_No)}')">Void</button>` : ''}
              </td>
            </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">ยังไม่มีใบเสร็จ/ใบกำกับภาษีที่ออก</td></tr>'}
        </tbody>
      </table>`;
  }

  function openManualDocModal() {
    state.manualItems = [{ code: '', name: '', qty: 1, unit: 'งาน', unitPrice: 0, discount: 0 }];
    const catOpts = (state.boot.catalog || []).map(c => `<option value="${PCT.esc(c.id)}">${PCT.esc(c.id)} — ${PCT.esc(c.nameTh)} (฿${c.price || 0})</option>`).join('');
    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 12px;">➕ สร้างใบกำกับภาษี / ใบเสร็จรับเงิน (FlowAccount Style)</h3>
      <div class="form-grid">
        <div class="field"><label>ประเภทเอกสาร</label>
          <select id="md-type" class="input"><option value="TAX_INVOICE">ใบกำกับภาษี / ใบส่งสินค้า / ใบเสร็จ (INV)</option><option value="RECEIPT">ใบเสร็จรับเงินอย่างย่อ (RE)</option></select>
        </div>
        <div class="field"><label>วันที่เอกสาร</label><input id="md-date" class="input" type="date" value="${PCT.todayStr()}" /></div>
        <div class="field"><label>นามลูกค้า / บริษัท *</label><input id="md-cname" class="input" placeholder="ชื่อลูกค้าหรือชื่อบริษัท" /></div>
        <div class="field"><label>เลขประจำตัวผู้เสียภาษี (13 หลัก)</label><input id="md-ctax" class="input" maxlength="13" /></div>
        <div class="field"><label>สาขา</label><input id="md-cbranch" class="input" value="สำนักงานใหญ่" /></div>
        <div class="field"><label>เลข SO อ้างอิง (ถ้ามี)</label><input id="md-so" class="input" placeholder="SO..." /></div>
      </div>
      <div class="field"><label>ที่อยู่ลูกค้า</label><input id="md-caddr" class="input" placeholder="ที่อยู่เต็มสำหรับพิมพ์บนใบกำกับภาษี" /></div>
      <div style="display:flex;gap:8px;align-items:center;margin:10px 0;">
        <select id="md-pick-cat" class="input" style="flex:1;"><option value="">-- เลือกเพิ่มจากราคากลาง --</option>${catOpts}</select>
        <button class="btn btn-outline btn-sm" onclick="AdminApp.addManualFromCatalog()">➕ เพิ่มจากราคากลาง</button>
        <button class="btn btn-ghost btn-sm" onclick="AdminApp.addManualBlank()">+ แถวเปล่า</button>
      </div>
      <div id="md-lines-wrap"></div>
      <div class="form-grid" style="margin-top:10px;">
        <div class="field"><label>ส่วนลดท้ายบิล (%)</label><input id="md-disc" class="input" type="number" min="0" max="100" step="0.5" value="0" oninput="AdminApp.renderManualLines()" /></div>
        <div class="field"><label>วันที่โอนเงิน / สถานะ</label>
          <div style="display:flex;gap:6px;">
            <input id="md-tdate" class="input" type="date" value="${PCT.todayStr()}" style="flex:1;" />
            <select id="md-pstat" class="input"><option value="PAID">ชำระแล้ว</option><option value="UNPAID">รอชำระ</option></select>
          </div>
        </div>
      </div>
      <div id="md-totals-box" style="background:#EFF6FF;padding:12px;border-radius:10px;text-align:right;font-size:13px;margin:10px 0;"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="AdminApp.submitManualDoc()">💾 บันทึก & ออกเลขที่เอกสาร</button>
      </div>
    `;
    renderManualLines();
    $('adm-modal').classList.remove('hidden');
  }

  function renderManualLines() {
    const vatRate = Number(state.boot.company.vatRate || 7);
    let sub = 0;
    const rows = state.manualItems.map((it, i) => {
      const total = PCT.round2(Number(it.qty || 0) * Number(it.unitPrice || 0));
      sub = PCT.round2(sub + total);
      return `
        <tr>
          <td><input class="input" style="width:100%;" value="${PCT.esc(it.name)}" onchange="AdminApp.setManualField(${i},'name',this.value)" placeholder="ชื่อรายการ" /></td>
          <td><input class="input" type="number" step="0.5" style="width:70px;" value="${it.qty}" onchange="AdminApp.setManualField(${i},'qty',Number(this.value))" /></td>
          <td><input class="input" style="width:65px;" value="${PCT.esc(it.unit)}" onchange="AdminApp.setManualField(${i},'unit',this.value)" /></td>
          <td><input class="input" type="number" step="1" style="width:95px;" value="${it.unitPrice}" onchange="AdminApp.setManualField(${i},'unitPrice',Number(this.value))" /></td>
          <td class="num"><strong>${PCT.fmtMoney(total)}</strong></td>
          <td><button class="btn btn-ghost btn-sm" onclick="AdminApp.removeManualLine(${i})">✕</button></td>
        </tr>`;
    }).join('');
    $('md-lines-wrap').innerHTML = `
      <table class="data-table"><thead><tr><th>รายการ</th><th>จำนวน</th><th>หน่วย</th><th>ราคา/หน่วย</th><th class="num">รวม</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
    const discPct = Math.min(100, Math.max(0, Number(($('md-disc') && $('md-disc').value) || 0)));
    const disc = PCT.round2(sub * (discPct / 100));
    state.manualDiscountAmt = disc;
    const beforeVat = PCT.round2(sub - disc);
    const vat = PCT.round2(beforeVat * (vatRate / 100));
    const grand = PCT.round2(beforeVat + vat);
    $('md-totals-box').innerHTML = `
      รวมเงิน: ฿${PCT.fmtMoney(sub)} | ส่วนลด (${discPct}%): -฿${PCT.fmtMoney(disc)} | มูลค่าก่อน VAT: ฿${PCT.fmtMoney(beforeVat)} | VAT ${vatRate}%: ฿${PCT.fmtMoney(vat)}<br/>
      <strong style="font-size:17px;color:var(--primary);">ยอดรวมสุทธิ: ฿${PCT.fmtMoney(grand)} (${PCT.thaiBahtText(grand)})</strong>
    `;
  }

  async function submitManualDoc() {
    const valid = state.manualItems.filter(i => i.name.trim() && Number(i.qty) > 0);
    if (!valid.length) return PCT.toast('กรุณากรอกรายการอย่างน้อย 1 รายการ', 'error');
    const res = await PCT.api('issueDocument', {
      docType: $('md-type').value, docDate: $('md-date').value, soNumber: $('md-so').value.trim(),
      customerName: $('md-cname').value.trim() || 'ลูกค้าทั่วไป', customerTaxId: $('md-ctax').value.trim(),
      branchCode: $('md-cbranch').value.trim() || 'สำนักงานใหญ่', customerAddress: $('md-caddr').value.trim(),
      items: valid, discountAmount: Number(state.manualDiscountAmt || 0),
      vatRate: Number(state.boot.company.vatRate || 7),
      paymentStatus: $('md-pstat').value, transferDate: $('md-tdate').value
    });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    PCT.toast(`สร้างเอกสาร ${res.docNo} เรียบร้อยแล้ว`, 'success');
    await loadDocuments();
    goPage('documents');
    const created = state.docs.find(d => d.Doc_No === res.docNo);
    if (created) openPrintDoc(created);
  }

  async function voidDoc(docNo) {
    const reason = prompt(`ระบุเหตุผลการยกเลิก (Void) เอกสาร ${docNo}:`);
    if (!reason) return;
    const res = await PCT.api('voidDocument', { docNo, reason });
    if (!res.ok) return PCT.toast(res.error, 'error');
    PCT.toast(`ยกเลิกเอกสาร ${docNo} แล้ว`, 'success');
    loadDocuments();
  }

  function openPrintDoc(doc) {
    const c = state.boot.company;
    const isTax = doc.Doc_Type !== 'RECEIPT';
    const copies = [
      { label: isTax ? 'ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า / ใบเสร็จรับเงิน' : 'ต้นฉบับใบเสร็จรับเงิน', sub: 'ORIGINAL (เอกสารออกเป็นชุด)' },
      { label: isTax ? 'สำเนาใบกำกับภาษี / ใบส่งสินค้า / ใบเสร็จรับเงิน' : 'สำเนาใบเสร็จรับเงิน', sub: 'COPY (เอกสารออกเป็นชุด)' }
    ];

    $('print-pages').innerHTML = copies.map(cp => `
      <div class="a4-page">
        ${doc.Payment_Status === 'VOID' ? '<div style="position:absolute;top:40%;left:25%;font-size:72px;color:rgba(220,38,38,.22);font-weight:900;transform:rotate(-24deg);pointer-events:none;">ยกเลิก / VOID</div>' : ''}
        <div class="inv-top" style="border-bottom:3px solid #0F4C81;padding-bottom:12px;">
          <div style="display:flex;align-items:flex-start;gap:12px;max-width:64%;">
            <img src="assets/icon-192.png" alt="PCT" style="width:58px;height:58px;border-radius:12px;flex-shrink:0;" />
            <div>
              <div style="font-size:16px;font-weight:800;color:#0D2B4E;">${PCT.esc(c.nameTh)}</div>
              <div style="font-size:10.5px;font-weight:700;color:#0F4C81;">${PCT.esc(c.nameEn)}</div>
              <div style="font-size:11px;margin-top:4px;line-height:1.45;color:#334155;">
                ${PCT.esc(c.address)}<br/>
                ทะเบียนนิติบุคคลเลขที่ / Tax ID: <strong>${PCT.esc(c.taxId)}</strong> (${PCT.esc(c.branch)}) โทร: ${PCT.esc(c.phone)}
              </div>
            </div>
          </div>
          <div class="inv-doc-badge" style="background:#EFF6FF;border:2px solid #0F4C81;">
            <div class="title-th">${cp.label}</div>
            <div class="copy-tag">${cp.sub}</div>
          </div>
        </div>

        <div class="inv-meta-grid">
          <div class="inv-box">
            <strong>นามลูกค้า / Customer Name:</strong> ${PCT.esc(doc.Customer_Name)}<br/>
            <strong>ที่อยู่ / Address:</strong> ${PCT.esc(doc.Customer_Address || '-')}<br/>
            <strong>เลขประจำตัวผู้เสียภาษี / Tax ID:</strong> ${PCT.esc(doc.Customer_Tax_ID || '-')} &nbsp; <strong>สาขา:</strong> ${PCT.esc(doc.Branch_Code || '-')}
          </div>
          <div class="inv-box">
            <strong>เลขที่ / No.:</strong> <span style="font-size:13px;font-weight:800;color:#0F4C81;">${PCT.esc(doc.Doc_No)}</span><br/>
            <strong>วันที่ / Date:</strong> ${PCT.esc(doc.Doc_Date)}<br/>
            <strong>อ้างอิง SO:</strong> ${PCT.esc(doc.SO_Number || '-')}<br/>
            <strong>วันที่โอนชำระ:</strong> ${PCT.esc(doc.Transfer_Date || doc.Doc_Date)}
          </div>
        </div>

        <table class="inv-table">
          <thead>
            <tr>
              <th style="width:40px;">ลำดับ<br/>No.</th>
              <th style="width:82px;">รหัสสินค้า<br/>Code</th>
              <th>รายการสินค้า / บริการ<br/>Description</th>
              <th style="width:65px;">จำนวน<br/>Qty</th>
              <th style="width:60px;">หน่วย<br/>Unit</th>
              <th style="width:82px;">ราคา/หน่วย<br/>Unit Price</th>
              <th style="width:72px;">ส่วนลด<br/>Discount</th>
              <th style="width:92px;">รวมเงิน<br/>Amount</th>
            </tr>
          </thead>
          <tbody>
            ${(doc.items || []).map((it, i) => `
              <tr>
                <td style="text-align:center;">${i + 1}</td>
                <td>${PCT.esc(it.code || '-')}</td>
                <td>${PCT.esc(it.name)}</td>
                <td class="num">${it.qty}</td>
                <td style="text-align:center;">${PCT.esc(it.unit)}</td>
                <td class="num">${PCT.fmtMoney(it.unitPrice)}</td>
                <td class="num">${Number(it.discount || 0) > 0 ? PCT.fmtMoney(it.discount) : '-'}</td>
                <td class="num">${PCT.fmtMoney(it.total)}</td>
              </tr>`).join('')}
            ${Array.from({ length: Math.max(0, 8 - (doc.items || []).length) }).map(() =>
              '<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>'
            ).join('')}
          </tbody>
        </table>

        <div class="inv-summary">
          <div style="display:flex;flex-direction:column;gap:8px;">
            <div class="inv-baht-box">ตัวอักษร: (${PCT.esc(doc.Baht_Text || PCT.thaiBahtText(doc.Grand_Total))})</div>
            <div style="font-size:10.5px;line-height:1.5;color:#334155;">
              1. ได้รับสินค้าและบริการตามรายการข้างต้นไว้ถูกต้องเรียบร้อยแล้ว<br/>
              2. ชำระเงินโดย: ${doc.Payment_Method === 'CASH' ? 'เงินสด' : `โอนเข้าบัญชี ${PCT.esc(c.bankName)} ${PCT.esc(c.bankAccountNo)}`}<br/>
              3. ใบเสร็จรับเงินนี้จะสมบูรณ์ต่อเมื่อบริษัทฯ ได้รับเงินเรียบร้อยแล้วเท่านั้น
            </div>
          </div>
          <table class="inv-totals" style="width:100%;border-collapse:collapse;">
            <tr><td>รวมเงิน (Subtotal)</td><td class="num">${PCT.fmtMoney(doc.Subtotal)}</td></tr>
            <tr><td>ส่วนลด (Discount)</td><td class="num">${PCT.fmtMoney(doc.Discount_Amount)}</td></tr>
            <tr><td>มูลค่าสินค้าหลังหักส่วนลด</td><td class="num">${PCT.fmtMoney(doc.Before_VAT)}</td></tr>
            <tr><td>ภาษีมูลค่าเพิ่ม VAT ${doc.VAT_Rate || 7}%</td><td class="num">${PCT.fmtMoney(doc.VAT_Amount)}</td></tr>
            <tr style="background:#EFF6FF;font-weight:800;font-size:13px;"><td>ยอดรวมสุทธิ (GRAND TOTAL)</td><td class="num">฿${PCT.fmtMoney(doc.Grand_Total)}</td></tr>
          </table>
        </div>

        <div class="inv-sigs">
          <div class="inv-sig-box"><div class="inv-sig-line"></div><strong>ผู้รับสินค้า / ผู้รับบริการ</strong><br/>วันที่ ____/____/______</div>
          <div class="inv-sig-box"><div class="inv-sig-line"></div><strong>ผู้ส่งสินค้า / ผู้รับเงิน</strong><br/>วันที่ ____/____/______</div>
          <div class="inv-sig-box"><div class="inv-sig-line"></div><strong>ผู้มีอำนาจลงนาม</strong><br/>ในนาม ${PCT.esc(c.nameTh)}</div>
        </div>
      </div>`).join('');

    $('print-overlay').classList.remove('hidden');
  }

  /* ============================================================
   * 4 & 5. WAREHOUSE + VEHICLE STOCK MATRIX + CAP CONFIG
   * ============================================================ */
  async function loadMatrix() {
    const res = await PCT.api('getInventoryMatrix');
    if (!res.ok) return PCT.toast(res.error, 'error');
    state.matrix = res;
    renderWarehouseTable();
    renderVansTable();
  }

  function renderWarehouseTable() {
    if (!state.matrix) return;
    const q = $('wh-search').value.trim().toLowerCase();
    const list = (state.matrix.warehouse || []).filter(w => !q || `${w.Stock_SKU} ${w.Item_Name_TH} ${w.Item_Name_ZH || ''}`.toLowerCase().includes(q));
    $('wh-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>รหัส CM</th><th>ชื่ออุปกรณ์ (Consum)</th><th>หน่วยคลัง</th><th>ตัวแปลง → รถ</th><th class="num">คงเหลือคลังกลาง</th><th class="num">จุดสั่งซื้อ</th><th>สถานะ</th></tr></thead>
        <tbody>
          ${list.map(w => `
            <tr>
              <td><code>${PCT.esc(w.Stock_SKU)}</code></td>
              <td><strong>${PCT.esc(w.Item_Name_TH)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(w.Item_Name_ZH || '')}</div></td>
              <td>${PCT.esc(w.Unit)}</td>
              <td style="font-size:12px;">${Number(w.Conversion_Factor || 1) > 1 ? `1 ${PCT.esc(w.Unit)} = <strong>${w.Conversion_Factor} ${PCT.esc(w.Van_Unit || '')}</strong>` : '1 : 1'}</td>
              <td class="num" style="font-weight:800;font-size:14px;">${w.WH_On_Hand}</td>
              <td class="num">${w.Min_Reorder_Qty}</td>
              <td>${w.Status === 'ต้องสั่งซื้อ' ? '<span class="badge badge-red">ต้องสั่งซื้อ</span>' : '<span class="badge badge-green">ปกติ</span>'}</td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  }

  function renderVansTable() {
    if (!state.matrix) return;
    const plate = $('van-matrix-plate').value;
    const q = $('van-matrix-search').value.trim().toLowerCase();
    const list = (state.matrix.vanBalances || []).filter(r => r.Plate_No === plate && (!q || `${r.Stock_SKU} ${r.Item_Name}`.toLowerCase().includes(q)));
    $('vans-table-wrap').innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>SKU</th><th>อุปกรณ์</th><th class="num">ตั้งต้น</th><th class="num">เบิกเข้า</th><th class="num">ใช้จริง</th><th class="num">คืนคลัง</th><th class="num">ปรับนับ</th><th class="num">คงเหลือบนรถ</th><th class="num">เพดานสูงสุด</th><th class="num">เบิกได้อีก</th><th>สถานะ</th></tr>
        </thead>
        <tbody>
          ${list.map(r => `
            <tr>
              <td><code>${PCT.esc(r.Stock_SKU)}</code></td>
              <td><strong>${PCT.esc(r.Item_Name)}</strong> <span style="font-size:11px;color:var(--muted);">(${PCT.esc(r.Unit)})</span></td>
              <td class="num">${r.Opening_Qty}</td>
              <td class="num" style="color:var(--success);">${r.Total_Transfer_In}</td>
              <td class="num" style="color:var(--primary);">${r.Total_Job_Used}</td>
              <td class="num">${r.Total_Return_Out}</td>
              <td class="num">${r.Audit_Adj}</td>
              <td class="num" style="font-weight:800;font-size:14px;color:${Number(r.Current_On_Van) < 0 ? 'var(--danger)' : 'var(--text)'};">${r.Current_On_Van}</td>
              <td class="num">${r.Max_Cap}</td>
              <td class="num" style="font-weight:700;color:var(--accent);">${r.Available_To_Request}</td>
              <td><span class="badge ${r.Status === 'ปกติ' ? 'badge-green' : (r.Status === 'หมด' ? 'badge-amber' : 'badge-red')}">${PCT.esc(r.Status)}</span></td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  }

  function openStockInModal() {
    const wh = (state.matrix && state.matrix.warehouse) || [];
    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 10px;">📦 รับสินค้าเข้าคลังกลาง Bangna (Stock-In PO)</h3>
      <div class="form-grid">
        <div class="field"><label>วันที่รับเข้า</label><input id="po-date" class="input" type="date" value="${PCT.todayStr()}" /></div>
        <div class="field"><label>ผู้จำหน่าย / Supplier</label><input id="po-sup" class="input" placeholder="ชื่อร้าน/ซัพพลายเออร์" /></div>
      </div>
      <div style="max-height:46vh;overflow-y:auto;border:1px solid var(--border);border-radius:8px;padding:8px;">
        ${wh.map(w => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 4px;border-bottom:1px solid #F1F5F9;">
            <div style="font-size:12px;"><strong>${PCT.esc(w.Item_Name_TH)}</strong> (คงเหลือ: ${w.WH_On_Hand} ${PCT.esc(w.Unit)})</div>
            <div style="display:flex;gap:6px;">
              <input type="number" class="input po-qty" data-sku="${PCT.esc(w.Stock_SKU)}" min="0" placeholder="จำนวนเข้า" style="width:90px;" />
              <input type="number" class="input po-cost" data-sku="${PCT.esc(w.Stock_SKU)}" min="0" placeholder="ทุน/หน่วย" style="width:90px;" />
            </div>
          </div>`).join('')}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-success" onclick="AdminApp.submitStockIn()">✅ บันทึกรับเข้าคลัง</button>
      </div>
    `;
    $('adm-modal').classList.remove('hidden');
  }

  async function submitStockIn() {
    const items = [];
    document.querySelectorAll('.po-qty').forEach(inp => {
      const q = Number(inp.value || 0);
      if (q > 0) {
        const sku = inp.dataset.sku;
        const costInp = document.querySelector(`.po-cost[data-sku="${sku}"]`);
        items.push({ sku, qty: q, unitCost: Number((costInp && costInp.value) || 0) });
      }
    });
    if (!items.length) return PCT.toast('กรุณากรอกจำนวนอย่างน้อย 1 รายการ', 'error');
    const res = await PCT.api('stockInPO', { date: $('po-date').value, supplier: $('po-sup').value.trim(), items });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    PCT.toast(`บันทึกรับเข้าคลังเลขที่ ${res.poNo} เรียบร้อย!`, 'success');
    loadMatrix();
  }

  function openEditCapModal() {
    const plate = $('van-matrix-plate').value;
    const rows = (state.matrix.vanBalances || []).filter(r => r.Plate_No === plate);
    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 6px;">⚙️ ตั้งค่าสต็อกตั้งต้น & เพดานเบิกสูงสุด — รถ ${PCT.esc(plate)}</h3>
      <p style="font-size:12px;color:var(--muted);margin:0 0 10px;">กำหนดเพดาน (Max Cap) เพื่อล็อกไม่ให้รถคันนี้เบิกของเกินจำนวนที่กำหนด</p>
      <div style="max-height:50vh;overflow-y:auto;border:1px solid var(--border);border-radius:8px;">
        <table class="data-table">
          <thead><tr><th>อุปกรณ์</th><th>ตั้งต้น (Opening)</th><th>เพดานสูงสุด (Max Cap)</th></tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td><strong>${PCT.esc(r.Item_Name)}</strong> <span style="font-size:11px;color:var(--muted);">(${PCT.esc(r.Unit)})</span></td>
                <td><input type="number" class="input cap-open" data-sku="${PCT.esc(r.Stock_SKU)}" data-old="${r.Opening_Qty}" value="${r.Opening_Qty}" style="width:90px;" /></td>
                <td><input type="number" class="input cap-max" data-sku="${PCT.esc(r.Stock_SKU)}" data-old="${r.Max_Cap}" value="${r.Max_Cap}" style="width:90px;" /></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="AdminApp.saveVehicleCap('${PCT.esc(plate)}')">💾 บันทึกการตั้งค่า</button>
      </div>
    `;
    $('adm-modal').classList.remove('hidden');
  }

  async function saveVehicleCap(plate) {
    const updates = [];
    document.querySelectorAll('.cap-max').forEach(inp => {
      const sku = inp.dataset.sku;
      const openInp = document.querySelector(`.cap-open[data-sku="${sku}"]`);
      const newMax = Number(inp.value);
      const oldMax = Number(inp.dataset.old);
      const newOpen = Number(openInp.value);
      const oldOpen = Number(openInp.dataset.old);
      if (newMax !== oldMax || newOpen !== oldOpen) {
        updates.push({ sku, maxCap: newMax, openingQty: newOpen, adjustOpeningDelta: newOpen !== oldOpen });
      }
    });
    if (!updates.length) return closeModal();
    const res = await PCT.api('updateVehicleCap', { plate, updates });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    PCT.toast(`อัปเดตเพดานรถ ${plate} (${updates.length} รายการ) แล้ว`, 'success');
    loadMatrix();
  }

  /* ============================================================
   * 6. TRANSFERS (TF)
   * ============================================================ */
  async function loadTransfers() {
    const plate = $('tf-filter-plate').value;
    const res = await PCT.api('getTransfers', { plate });
    if (!res.ok) return PCT.toast(res.error, 'error');
    state.transfers = res.transfers || [];
    const stMap = {
      REQUESTED: '<span class="badge badge-amber">รออนุมัติ</span>',
      APPROVED: '<span class="badge badge-blue">อนุมัติแล้ว (รอช่างกดรับ)</span>',
      RECEIVED: '<span class="badge badge-green">รับของเรียบร้อย</span>',
      REJECTED: '<span class="badge badge-red">ไม่อนุมัติ</span>'
    };
    $('tf-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>เลขที่ TF</th><th>วันที่</th><th>ประเภท</th><th>ทะเบียนรถ / ช่าง</th><th>รายการ</th><th>สถานะ</th><th>อนุมัติ / จัดการ</th></tr></thead>
        <tbody>
          ${state.transfers.map(t => `
            <tr>
              <td><strong>${PCT.esc(t.TF_No)}</strong></td>
              <td>${PCT.esc(t.Date)}</td>
              <td>${t.Type === 'RETURN_TO_WH' ? '<span class="badge badge-blue">↩️ คืนคลัง</span>' : '<span class="badge badge-amber">📦 เบิกขึ้นรถ</span>'}</td>
              <td><strong>${PCT.esc(t.Plate_No)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(t.Tech_Name)}</div></td>
              <td style="font-size:12px;">${(t.items || []).map(i => `• ${PCT.esc(i.name)}: <strong>${i.qty} ${PCT.esc(i.unit)}</strong>`).join('<br/>')}</td>
              <td>${stMap[t.Status] || t.Status}</td>
              <td style="white-space:nowrap;">
                ${t.Status === 'REQUESTED' ? `
                  <button class="btn btn-success btn-sm" onclick="AdminApp.decideTransfer('${PCT.esc(t.TF_No)}','APPROVE',true)">✅ อนุมัติ & โอนทันที</button>
                  ${t.Type === 'ISSUE_TO_VAN' ? `<button class="btn btn-outline btn-sm" onclick="AdminApp.decideTransfer('${PCT.esc(t.TF_No)}','APPROVE',false)">อนุมัติ (รอช่างกดรับ)</button>` : ''}
                  <button class="btn btn-danger btn-sm" onclick="AdminApp.decideTransfer('${PCT.esc(t.TF_No)}','REJECT',false)">ปฏิเสธ</button>
                ` : '-'}
              </td>
            </tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--muted);">ยังไม่มีรายการใบเบิก/คืนของ</td></tr>'}
        </tbody>
      </table>`;
  }

  async function decideTransfer(tfNo, decision, instantReceive) {
    let reason = '';
    if (decision === 'REJECT') {
      reason = prompt('ระบุเหตุผลที่ไม่อนุมัติ:');
      if (!reason) return;
    }
    const res = await PCT.api('approveTransfer', { tfNo, decision, instantReceive, reason });
    if (!res.ok) return PCT.toast(res.error, 'error');
    PCT.toast(`อัปเดตใบโอน ${tfNo} → ${res.status} เรียบร้อย`, 'success');
    loadTransfers();
  }

  /* ============================================================
   * 7. STOCK LEDGER & CSV EXPORT
   * ============================================================ */
  async function loadLedger() {
    const res = await PCT.api('getStockLedger', { location: $('led-loc').value, sku: $('led-sku').value.trim() });
    if (!res.ok) return PCT.toast(res.error, 'error');
    state.ledgerRows = res.rows || [];
    $('ledger-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>เวลา</th><th>ตำแหน่ง</th><th>SKU</th><th>สินค้า</th><th>ประเภท</th><th class="num">จำนวน (+/-)</th><th>อ้างอิง</th><th>ผู้ทำรายการ</th><th>หมายเหตุ</th></tr></thead>
        <tbody>
          ${state.ledgerRows.map(r => `
            <tr>
              <td style="font-size:11px;white-space:nowrap;">${PCT.esc(String(r.Timestamp || '').replace('T', ' ').slice(0, 19))}</td>
              <td><strong>${PCT.esc(r.Location)}</strong></td>
              <td><code>${PCT.esc(r.Stock_SKU)}</code></td>
              <td>${PCT.esc(r.Item_Name)}</td>
              <td><span class="badge badge-gray">${PCT.esc(r.Move_Type)}</span></td>
              <td class="num" style="font-weight:700;color:${Number(r.Qty_Delta) >= 0 ? 'var(--success)' : 'var(--danger)'};">${Number(r.Qty_Delta) > 0 ? '+' : ''}${r.Qty_Delta} ${PCT.esc(r.Unit)}</td>
              <td>${PCT.esc(r.Ref_Doc_No)}</td>
              <td>${PCT.esc(r.Actor_ID)}</td>
              <td style="font-size:12px;color:var(--muted);">${PCT.esc(r.Note || '')}</td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  }

  function exportLedgerCsv() {
    const headers = ['Ledger_ID', 'Timestamp', 'Location', 'Stock_SKU', 'Item_Name', 'Unit', 'Move_Type', 'Qty_Delta', 'Ref_Doc_No', 'Actor_ID', 'Note'];
    const rows = state.ledgerRows.map(r => headers.map(h => r[h]));
    PCT.exportCsv(`Stock_Ledger_${PCT.todayStr()}.csv`, headers, rows);
  }

  /* ============================================================
   * 8. STOCK AUDIT (CYCLE COUNT & VARIANCE)
   * ============================================================ */
  function loadAuditForm() {
    if (!state.matrix) return;
    const plate = $('audit-plate').value;
    const rows = (state.matrix.vanBalances || []).filter(r => r.Plate_No === plate);
    $('audit-form-wrap').innerHTML = `
      <p style="font-size:12px;color:var(--muted);margin-top:0;">กรอกยอดที่นับจริงบนรถ <strong>${PCT.esc(plate)}</strong> ระบบจะคำนวณส่วนต่าง (ของขาด/หาย) ทันที</p>
      <div class="table-wrap" style="max-height:420px;overflow-y:auto;">
        <table class="data-table">
          <thead><tr><th>SKU</th><th>อุปกรณ์</th><th class="num">ยอดในระบบ</th><th>ยอดนับจริง</th><th class="num">ส่วนต่าง</th><th>หมายเหตุ</th></tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td><code>${PCT.esc(r.Stock_SKU)}</code></td>
                <td>${PCT.esc(r.Item_Name)} (${PCT.esc(r.Unit)})</td>
                <td class="num"><strong>${r.Current_On_Van}</strong></td>
                <td><input type="number" step="0.5" class="input aud-phy" data-sku="${PCT.esc(r.Stock_SKU)}" data-sys="${r.Current_On_Van}" value="${r.Current_On_Van}" style="width:90px;" oninput="AdminApp.recalcAuditRow(this)" /></td>
                <td class="num aud-var" data-sku="${PCT.esc(r.Stock_SKU)}" style="font-weight:700;color:var(--success);">0</td>
                <td><input class="input aud-note" data-sku="${PCT.esc(r.Stock_SKU)}" placeholder="หมายเหตุ..." style="width:160px;" /></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px;flex-wrap:wrap;gap:10px;">
        <label style="font-size:13px;font-weight:600;display:flex;align-items:center;gap:6px;">
          <input type="checkbox" id="aud-apply-adj" checked /> ปรับยอดสต็อกรถในระบบให้ตรงตามยอดนับจริงอัตโนมัติ (บันทึก AUDIT_ADJ)
        </label>
        <button class="btn btn-primary" onclick="AdminApp.submitAudit('${PCT.esc(plate)}')">💾 บันทึกผลตรวจนับสต็อก</button>
      </div>
    `;
  }

  function recalcAuditRow(inp) {
    const v = PCT.round2(Number(inp.value || 0) - Number(inp.dataset.sys || 0));
    const td = document.querySelector(`.aud-var[data-sku="${inp.dataset.sku}"]`);
    if (td) {
      td.textContent = (v > 0 ? '+' : '') + v;
      td.style.color = v === 0 ? 'var(--success)' : (v < 0 ? 'var(--danger)' : 'var(--warning)');
    }
  }

  async function submitAudit(plate) {
    const counts = [];
    document.querySelectorAll('.aud-phy').forEach(inp => {
      const sku = inp.dataset.sku;
      const note = document.querySelector(`.aud-note[data-sku="${sku}"]`).value.trim();
      const phy = Number(inp.value);
      const sys = Number(inp.dataset.sys);
      if (phy !== sys || note) counts.push({ sku, physicalCount: phy, note });
    });
    if (!counts.length) return PCT.toast('ยอดนับจริงตรงกับระบบทุกรายการ (ไม่มีส่วนต่าง)', 'info');
    const res = await PCT.api('submitStockAudit', {
      plate, date: PCT.todayStr(), counts, applyAdjustment: $('aud-apply-adj').checked
    });
    if (!res.ok) return PCT.toast(res.error, 'error');
    PCT.toast(`บันทึกผลตรวจนับ ${res.auditId} เรียบร้อย (${counts.length} รายการที่มีส่วนต่าง)`, 'success');
    await loadMatrix();
    loadAuditForm();
    loadAuditsHistory();
  }

  async function loadAuditsHistory() {
    const res = await PCT.api('getAudits');
    if (!res.ok) return;
    $('audit-history-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Audit ID</th><th>วันที่</th><th>ทะเบียนรถ</th><th>สินค้า</th><th class="num">ยอดระบบ</th><th class="num">นับจริง</th><th class="num">ส่วนต่าง</th><th>สถานะ</th></tr></thead>
        <tbody>
          ${(res.audits || []).map(a => `
            <tr>
              <td>${PCT.esc(a.Audit_ID)}</td><td>${PCT.esc(a.Audit_Date)}</td><td><strong>${PCT.esc(a.Plate_No)}</strong></td>
              <td>${PCT.esc(a.Item_Name)}</td><td class="num">${a.System_Qty}</td><td class="num">${a.Physical_Count}</td>
              <td class="num" style="font-weight:700;color:${Number(a.Variance) < 0 ? 'var(--danger)' : 'var(--success)'};">${a.Variance}</td>
              <td><span class="badge ${a.Status === 'ตรงยอด' ? 'badge-green' : (a.Status === 'ของขาด/หาย' ? 'badge-red' : 'badge-amber')}">${PCT.esc(a.Status)}</span></td>
            </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">ยังไม่มีประวัติการตรวจนับ</td></tr>'}
        </tbody>
      </table>`;
  }

  /* ============================================================
   * 9. SETTINGS
   * ============================================================ */
  function renderSettings() {
    const c = state.boot.company;
    $('settings-company-form').innerHTML = `
      <div class="field"><label>ชื่อบริษัท (ภาษาไทย)</label><input id="sc-nameth" class="input" value="${PCT.esc(c.nameTh)}" /></div>
      <div class="field"><label>ชื่อบริษัท (ภาษาอังกฤษ)</label><input id="sc-nameen" class="input" value="${PCT.esc(c.nameEn)}" /></div>
      <div class="form-grid">
        <div class="field"><label>เลขประจำตัวผู้เสียภาษี</label><input id="sc-taxid" class="input" value="${PCT.esc(c.taxId)}" /></div>
        <div class="field"><label>สาขา</label><input id="sc-branch" class="input" value="${PCT.esc(c.branch)}" /></div>
      </div>
      <div class="field"><label>ที่อยู่</label><textarea id="sc-addr" class="input" rows="2">${PCT.esc(c.address)}</textarea></div>
      <div class="form-grid">
        <div class="field"><label>เบอร์โทร</label><input id="sc-phone" class="input" value="${PCT.esc(c.phone)}" /></div>
        <div class="field"><label>อัตรา VAT (%)</label><input id="sc-vat" class="input" type="number" value="${c.vatRate}" /></div>
      </div>
      <div class="form-grid">
        <div class="field"><label>ธนาคารรับโอน</label><input id="sc-bank" class="input" value="${PCT.esc(c.bankName)}" /></div>
        <div class="field"><label>เลขบัญชีธนาคาร</label><input id="sc-acc" class="input" value="${PCT.esc(c.bankAccountNo)}" /></div>
      </div>
      <button class="btn btn-primary btn-sm" onclick="AdminApp.saveCompanyConfig()">💾 บันทึกข้อมูลบริษัท</button>
    `;

    $('set-api-url').value = PCT.getApiUrl();
    const s = window.PCT_CONFIG.sheets;
    $('sheet-links-box').innerHTML = `
      <a href="${s.catalog}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;justify-content:flex-start;">📗 Workbook 1: ทะเบียนราคากลางและแพ็กเกจ (Master Catalog)</a>
      <a href="${s.inventory}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;justify-content:flex-start;">📘 Workbook 2: สต็อกคลังกลางและแยกรถ (Inventory & Vehicles)</a>
      <a href="${s.jobs}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;justify-content:flex-start;">📙 Workbook 3: ใบงาน, เอกสารดิจิทัล และใบกำกับภาษี (Jobs & Accounting)</a>
      <a href="${s.knowledge}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;justify-content:flex-start;">📕 Workbook 4: คลังความรู้และ Error Code (Knowledge Base)</a>
    `;

    $('settings-users-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>รหัส</th><th>ชื่อ-สกุล</th><th>สิทธิ์</th><th>รถประจำ</th><th>สถานะ</th></tr></thead>
        <tbody>
          ${(state.boot.users || []).map(u => `
            <tr>
              <td><strong>${PCT.esc(u.userId)}</strong></td><td>${PCT.esc(u.fullName)}</td>
              <td><span class="badge ${u.role === 'ADMIN' ? 'badge-blue' : 'badge-gray'}">${PCT.esc(u.role)}</span></td>
              <td>${PCT.esc(u.defaultPlate || '-')}</td><td>${PCT.esc(u.active)}</td>
            </tr>`).join('')}
        </tbody>
      </table>`;

    $('settings-vehicles-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>รหัส</th><th>ทะเบียนรถ</th><th>สาขา</th><th>สถานะ</th></tr></thead>
        <tbody>
          ${(state.boot.vehicles || []).map(v => `
            <tr><td>${PCT.esc(v.Vehicle_ID)}</td><td><strong>${PCT.esc(v.Plate_No)}</strong></td><td>${PCT.esc(v.Site)}</td><td>${PCT.esc(v.Status)}</td></tr>`).join('')}
        </tbody>
      </table>`;
    loadDriveCleanup();
  }

  async function loadDriveCleanup() {
    const wrap = $('drive-cleanup-wrap');
    if (!wrap) return;
    wrap.innerHTML = '<div style="font-size:12px;color:var(--muted);">กำลังตรวจสอบโฟลเดอร์รายวันใน Drive...</div>';
    const res = await PCT.api('listDriveMediaDates');
    if (!res.ok) { wrap.innerHTML = `<div style="color:var(--danger);font-size:12px;">${PCT.esc(res.error)}</div>`; return; }
    const dates = res.dates || [];
    wrap.innerHTML = `
      <table class="data-table">
        <thead><tr><th>วันที่ (DD/MM/YYYY)</th><th class="num">จำนวนไฟล์ทั้งหมด</th><th class="num">จำนวนวิดีโอ</th><th class="num">ขนาดรวม (MB)</th><th>ล้างพื้นที่ Drive</th></tr></thead>
        <tbody>
          ${dates.map(d => `
            <tr>
              <td><strong>${PCT.esc(d.dateLabel)}</strong></td>
              <td class="num">${d.fileCount} ไฟล์</td>
              <td class="num">${d.videoCount} คลิป</td>
              <td class="num"><strong>${PCT.fmtMoney(d.sizeMB)} MB</strong></td>
              <td style="white-space:nowrap;">
                <button class="btn btn-warning btn-sm" onclick="AdminApp.cleanupDrive('${PCT.esc(d.folderId)}','${PCT.esc(d.dateLabel)}','VIDEO_ONLY')">🎬 ลบเฉพาะวิดีโอ</button>
                <button class="btn btn-danger btn-sm" onclick="AdminApp.cleanupDrive('${PCT.esc(d.folderId)}','${PCT.esc(d.dateLabel)}','ALL_MEDIA')">🗑️ ลบสื่อทั้งหมดวันนี้</button>
              </td>
            </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--muted);">ยังไม่มีไฟล์สื่อค้างอยู่ในโฟลเดอร์รายวัน</td></tr>'}
        </tbody>
      </table>`;
  }

  async function cleanupDrive(folderId, dateLabel, mode) {
    const msg = mode === 'ALL_MEDIA'
      ? `ยืนยันลบ "รูปและวิดีโอทั้งหมด" ของวันที่ ${dateLabel} ออกจาก Google Drive? (ข้อมูลใน Google Sheets ยังอยู่ครบ)`
      : `ยืนยันลบ "เฉพาะวีดีโอทำความสะอาด" ของวันที่ ${dateLabel} ออกจาก Google Drive?`;
    if (!confirm(msg)) return;
    const res = await PCT.api('cleanupDailyMedia', { folderId, mode });
    if (!res.ok) return PCT.toast(res.error, 'error');
    PCT.toast(`ล้างไฟล์วันที่ ${dateLabel} แล้ว ${res.deletedCount} ไฟล์ (คืนพื้นที่ ~${res.freedMB} MB)`, 'success');
    loadDriveCleanup();
  }

  async function saveCompanyConfig() {
    const res = await PCT.api('updateCompanyConfig', {
      COMPANY_NAME_TH: $('sc-nameth').value.trim(),
      COMPANY_NAME_EN: $('sc-nameen').value.trim(),
      COMPANY_TAX_ID: $('sc-taxid').value.trim(),
      COMPANY_BRANCH: $('sc-branch').value.trim(),
      COMPANY_ADDRESS: $('sc-addr').value.trim(),
      COMPANY_PHONE: $('sc-phone').value.trim(),
      DEFAULT_VAT_RATE: $('sc-vat').value.trim(),
      BANK_NAME: $('sc-bank').value.trim(),
      BANK_ACCOUNT_NO: $('sc-acc').value.trim()
    });
    if (!res.ok) return PCT.toast(res.error, 'error');
    const b = await PCT.api('bootstrap');
    if (b.ok) state.boot = b;
    PCT.toast('บันทึกข้อมูลหัวกระดาษบริษัทเรียบร้อยแล้ว', 'success');
  }

  function openUserModal() {
    const vOpts = (state.boot.vehicles || []).map(v => `<option value="${PCT.esc(v.Plate_No)}">${PCT.esc(v.Plate_No)}</option>`).join('');
    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 12px;">👤 เพิ่ม / แก้ไขผู้ใช้งานและรหัส PIN</h3>
      <div class="form-grid">
        <div class="field"><label>รหัสพนักงาน (เช่น TECH12 หรือ ADMIN03)</label><input id="u-id" class="input" /></div>
        <div class="field"><label>ชื่อ-นามสกุล</label><input id="u-name" class="input" /></div>
        <div class="field"><label>สิทธิ์การใช้งาน</label><select id="u-role" class="input"><option value="TECHNICIAN">TECHNICIAN (ช่างหน้างาน)</option><option value="ADMIN">ADMIN (หลังบ้าน/คลัง/บัญชี)</option></select></div>
        <div class="field"><label>รหัส PIN (ตั้งใหม่หรือรีเซ็ต)</label><input id="u-pin" class="input" placeholder="4-6 หลัก" /></div>
        <div class="field"><label>ทะเบียนรถประจำ</label><select id="u-plate" class="input"><option value="">ไม่ผูก (Admin)</option>${vOpts}</select></div>
        <div class="field"><label>สถานะ</label><select id="u-active" class="input"><option value="ใช่">เปิดใช้งาน</option><option value="ไม่">ปิดใช้งาน</option></select></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="AdminApp.saveUser()">บันทึก</button>
      </div>
    `;
    $('adm-modal').classList.remove('hidden');
  }

  async function saveUser() {
    const res = await PCT.api('saveUser', {
      userId: $('u-id').value.trim(), fullName: $('u-name').value.trim(),
      role: $('u-role').value, pin: $('u-pin').value.trim(),
      defaultPlate: $('u-plate').value, active: $('u-active').value
    });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    const b = await PCT.api('bootstrap');
    if (b.ok) state.boot = b;
    renderSettings();
    PCT.toast('บันทึกผู้ใช้งานเรียบร้อย', 'success');
  }

  function openAddVehicleModal() {
    const plate = prompt('กรอกทะเบียนรถใหม่ที่ต้องการเพิ่ม (ระบบจะสร้างแถวสต็อกและเพดานให้อัตโนมัติ):');
    if (!plate || !plate.trim()) return;
    PCT.api('saveVehicle', { plate: plate.trim() }).then(async res => {
      if (!res.ok) return PCT.toast(res.error, 'error');
      const b = await PCT.api('bootstrap');
      if (b.ok) { state.boot = b; populatePlateSelects(); renderSettings(); }
      PCT.toast(`เพิ่มรถทะเบียน ${res.plate} เรียบร้อยแล้ว`, 'success');
    });
  }

  function promptApiUrl() {
    const val = prompt('วาง Google Apps Script Web App URL (/exec) สำหรับเชื่อมต่อฐานข้อมูลจริง:', PCT.getApiUrl());
    if (val === null) return;
    PCT.setApiUrl(val.trim());
    PCT.setSession(null);
    location.reload();
  }

  function saveApiUrl() {
    PCT.setApiUrl($('set-api-url').value.trim());
    PCT.setSession(null);
    location.reload();
  }

  function closeModal() { $('adm-modal').classList.add('hidden'); }
  function closePrint() { $('print-overlay').classList.add('hidden'); }

  window.AdminApp = {
    goPage, refreshCurrent, loadJobs, inspectJob, voidJob, convertJobToDoc,
    copyEditCode(code) {
      navigator.clipboard && navigator.clipboard.writeText(code);
      PCT.toast('คัดลอกรหัสแก้ไข ' + code + ' แล้ว', 'success');
    },
    async regenEditCode(jobId) {
      const res = await PCT.api('regenerateEditCode', { jobId });
      if (!res.ok) return PCT.toast(res.error, 'error');
      const el = document.getElementById('adm-edit-code-val');
      if (el) el.textContent = res.editCode;
      PCT.toast('สุ่มรหัสแก้ไขใหม่เรียบร้อย: ' + res.editCode, 'success');
      loadJobs();
    },
    openManualDocModal, renderManualLines, submitManualDoc, voidDoc,
    printDocByIdx(idx) { if (state.docs[idx]) openPrintDoc(state.docs[idx]); },
    addManualFromCatalog() {
      const id = $('md-pick-cat').value;
      const c = state.boot.catalog.find(x => x.id === id);
      if (!c) return;
      state.manualItems.push({ code: c.id, name: c.nameTh, qty: 1, unit: c.unit, unitPrice: Number(c.price || 0), discount: 0 });
      renderManualLines();
    },
    addManualBlank() { state.manualItems.push({ code: '', name: '', qty: 1, unit: 'งาน', unitPrice: 0, discount: 0 }); renderManualLines(); },
    setManualField(i, k, v) { state.manualItems[i][k] = v; renderManualLines(); },
    removeManualLine(i) { state.manualItems.splice(i, 1); renderManualLines(); },
    openStockInModal, submitStockIn, openEditCapModal, saveVehicleCap,
    decideTransfer, loadLedger, exportLedgerCsv, loadAuditForm, recalcAuditRow, submitAudit,
    saveCompanyConfig, openUserModal, saveUser, openAddVehicleModal, saveApiUrl, loadDriveCleanup, cleanupDrive,
    closeModal, closePrint
  };

  document.addEventListener('DOMContentLoaded', init);
})();
