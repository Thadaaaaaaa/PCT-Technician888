/**
 * PCT Back-Office v2 — Admin Console
 * Features:
 *  - Responsive Mobile/Tablet + Collapsible Sidebar
 *  - 3-Language UI (TH / EN / ZH) via PCT_I18N
 *  - 3-Tier RBAC: ADMIN01 = MANAGER (exclusive user/password & system config management)
 *  - Central Warehouse New SKU Creation (with Conversion_Factor & Unit Cost + optional WB1 Catalog link)
 *  - Separate Workbook 5 (Tax Invoices & Receipts) integration
 *  - Restore VOID Jobs + Admin Create New Order (with 18-char Order validation)
 *  - Manager Google Drive Owner Verification + One-Click Approved-Only End-of-Day Bulk Media Wipe
 *  - 100% Automatic Team/Vehicle Cost & Most/Least Used Spare Parts Analytics (Month / MoM / Quarter / QoQ)
 *  - Private Customer Feedback Viewer (Admin/Manager ONLY)
 */
(function () {
  'use strict';

  const PAGE_SIZE = 50;

  const state = {
    boot: null,
    page: 'dashboard',
    jobs: [],
    docs: [],
    quotations: [],
    qtEditor: null,
    matrix: { warehouse: [], vanBalances: [] },
    transfers: [],
    ledger: [],
    audits: [],
    knowledge: { tab: 'ERROR', errors: [], specs: [], articles: [] },
    analytics: null,
    stockUsage: { loaded: false, rows: [], warehouse: [], vanBalances: [], tab: 'SKU' },
    fetchedAt: {},
    inFlight: {},
    manualItems: [],
    adminOrderItems: [],
    editJobItems: [],
    editJobMaterials: [],
    editDocItems: [],
    pagers: { jobs: 1, docs: 1, ledger: 1, stockUsage: 1 },
    globalLoaded: false
  };

  const $ = id => document.getElementById(id);
  const T = (k, p) => (window.PCT_I18N ? PCT_I18N.t(k, p) : k);

  /* ============================================================
   * DATE, PAGINATION & WORKBOOK DIRECTORY HELPERS (v3.7)
   * ============================================================ */
  function localIsoOffset(daysOffset) {
    const ms = Date.now() + (daysOffset || 0) * 86400000;
    return PCT.toBangkokDateStr(new Date(ms));
  }

  function normIsoDate(raw) {
    return PCT.toBangkokDateStr(raw);
  }

  function computePresetDates(preset) {
    const today = localIsoOffset(0);
    if (preset === 'TODAY') return { from: today, to: today };
    if (preset === 'YESTERDAY') {
      const y = localIsoOffset(-1);
      return { from: y, to: y };
    }
    if (preset === '7D') return { from: localIsoOffset(-6), to: today };
    if (preset === 'MONTH') return { from: today.slice(0, 8) + '01', to: today };
    if (preset === 'PREV_MONTH') {
      const y = Number(today.slice(0, 4));
      const m = Number(today.slice(5, 7)); // 1-12
      const prevY = m === 1 ? y - 1 : y;
      const prevM = m === 1 ? 12 : m - 1;
      const lastDay = new Date(prevY, prevM, 0).getDate();
      const mm = String(prevM).padStart(2, '0');
      return { from: `${prevY}-${mm}-01`, to: `${prevY}-${mm}-${String(lastDay).padStart(2, '0')}` };
    }
    return { from: '', to: '' };
  }

  function paginateList(list, key) {
    const p = state.pagers[key] || 1;
    if (p === 'ALL' || list.length <= PAGE_SIZE) {
      return { slice: list, html: '' };
    }
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const safePage = Math.min(totalPages, Math.max(1, Number(p) || 1));
    state.pagers[key] = safePage;
    const start = (safePage - 1) * PAGE_SIZE;
    const slice = list.slice(start, start + PAGE_SIZE);
    const html = `
      <div style="color:var(--muted);">แสดง <strong>${start + 1}–${Math.min(list.length, start + PAGE_SIZE)}</strong> จาก <strong>${list.length}</strong> รายการ</div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
        <button type="button" class="btn btn-ghost btn-sm" ${safePage <= 1 ? 'disabled' : ''} onclick="AdminApp.setPager('${key}', ${safePage - 1})">← ก่อนหน้า</button>
        <span class="badge badge-blue">หน้า ${safePage} / ${totalPages}</span>
        <button type="button" class="btn btn-ghost btn-sm" ${safePage >= totalPages ? 'disabled' : ''} onclick="AdminApp.setPager('${key}', ${safePage + 1})">ถัดไป →</button>
        <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.setPager('${key}', 'ALL')">แสดงทั้งหมด (${list.length})</button>
      </div>`;
    return { slice, html };
  }

  function setPager(key, page) {
    state.pagers[key] = page;
    if (key === 'jobs') renderJobsTable(true);
    else if (key === 'docs') renderDocumentsTable(true);
    else if (key === 'ledger') renderLedgerTable(true);
    else if (key === 'stockUsage') renderStockUsageReport(true);
  }

  function getWorkbookUrls() {
    const s = (window.PCT_CONFIG && window.PCT_CONFIG.sheets) || {};
    const c = (state.boot && state.boot.company) || {};
    const w = (state.boot && state.boot.workbooks) || {};
    const wb1 = (w.wb1 && w.wb1.url) || s.catalog || '';
    const wb2 = (w.wb2 && w.wb2.url) || s.inventory || '';
    const wb3 = (w.wb3 && w.wb3.url) || s.jobs || '';
    const wb4 = (w.wb4 && w.wb4.url) || s.knowledge || '';
    const wb5 = (w.wb5 && w.wb5.url) || c.taxInvoiceSheetUrl || (c.taxInvoiceSheetId ? `https://docs.google.com/spreadsheets/d/${c.taxInvoiceSheetId}/edit` : s.taxInvoices) || '';
    const wb6 = (w.wb6 && w.wb6.url) || c.vanStockSheetUrl || (c.vanStockSheetId ? `https://docs.google.com/spreadsheets/d/${c.vanStockSheetId}/edit` : s.vanStock) || '';
    const wb7 = (w.wb7 && w.wb7.url) || c.systemAuthSheetUrl || (c.systemAuthSheetId ? `https://docs.google.com/spreadsheets/d/${c.systemAuthSheetId}/edit` : s.systemAuth) || '';
    return {
      migrated7: Boolean(w.migrated7 || (wb6 && wb7)),
      wb1, wb2, wb3, wb4, wb5,
      wb6: wb6 || wb2,
      wb6Dedicated: wb6,
      wb7
    };
  }

  function syncWorkbookLinkButtons() {
    const urls = getWorkbookUrls();
    const bind = (id, url, labelIfDedicated, labelFallback) => {
      const el = $(id);
      if (!el) return;
      if (url) {
        el.href = url;
        el.classList.remove('hidden');
        if (labelIfDedicated) el.textContent = urls.wb6Dedicated ? labelIfDedicated : (labelFallback || labelIfDedicated);
      } else {
        el.classList.add('hidden');
      }
    };
    bind('btn-open-wb1', urls.wb1);
    bind('btn-open-wb2', urls.wb2);
    bind('btn-open-wb3', urls.wb3);
    bind('btn-open-wb4', urls.wb4);
    bind('btn-open-wb5', urls.wb5);
    bind('btn-open-wb6', urls.wb6, '🚚 เปิดชีทสต็อกรถ (WB6)', '🚚 เปิดชีทสต็อกรถ (WB2)');
    bind('btn-open-wb6-audit', urls.wb6, '🚚 เปิดชีท WB6', '🚚 เปิดชีท WB2');
  }

  function updateSidebarBadges(pendingJobs, pendingTfs) {
    const bj = $('sb-badge-jobs');
    const bt = $('sb-badge-tf');
    if (bj && pendingJobs != null) {
      bj.textContent = String(pendingJobs);
      bj.classList.toggle('hidden', !(Number(pendingJobs) > 0));
    }
    if (bt && pendingTfs != null) {
      bt.textContent = String(pendingTfs);
      bt.classList.toggle('hidden', !(Number(pendingTfs) > 0));
    }
  }

  /* ============================================================
   * SIDEBAR TOGGLE (DESKTOP COLLAPSE + MOBILE/TABLET DRAWER)
   * ============================================================ */
  function toggleSidebar() {
    const app = $('admin-app');
    if (window.innerWidth <= 1024) {
      app.classList.toggle('sidebar-open');
    } else {
      app.classList.toggle('sidebar-collapsed');
      localStorage.setItem('pct.v2.admSidebarCollapsed', app.classList.contains('sidebar-collapsed') ? '1' : '0');
    }
  }

  function closeMobileSidebar() {
    $('admin-app').classList.remove('sidebar-open');
  }

  async function init() {
    const lang = PCT_I18N.getLang();
    PCT_I18N.setLang(lang);
    [$('adm-lang-login'), $('adm-lang-select')].forEach(sel => {
      if (!sel) return;
      sel.value = lang;
      sel.addEventListener('change', e => {
        const l = PCT_I18N.setLang(e.target.value);
        if ($('adm-lang-login')) $('adm-lang-login').value = l;
        if ($('adm-lang-select')) $('adm-lang-select').value = l;
        updatePageHeading();
        if (state.boot) refreshCurrent();
      });
    });

    const savedUid = localStorage.getItem('pct.v2.lastAdmUid') || PCT.getSavedLoginId();
    if (savedUid && $('adm-uid')) $('adm-uid').value = savedUid;

    // Back-button guard for Admin modals & print view
    try { history.pushState({ pctAdm: true }, ''); } catch (_) {}
    window.addEventListener('popstate', () => {
      if ($('print-overlay') && !$('print-overlay').classList.contains('hidden')) {
        closePrint();
        try { history.pushState({ pctAdm: true }, ''); } catch (_) {}
      } else if ($('adm-modal') && !$('adm-modal').classList.contains('hidden')) {
        closeModal();
        try { history.pushState({ pctAdm: true }, ''); } catch (_) {}
      } else if ($('admin-app') && !$('admin-app').classList.contains('hidden')) {
        if (state.page !== 'dashboard') {
          goPage('dashboard');
          try { history.pushState({ pctAdm: true }, ''); } catch (_) {}
        }
      }
    });

    if (localStorage.getItem('pct.v2.admSidebarCollapsed') === '1' && window.innerWidth > 1024) {
      $('admin-app').classList.add('sidebar-collapsed');
    }

    if ($('adm-login-form')) {
      $('adm-login-form').addEventListener('submit', e => { e.preventDefault(); doLogin(); });
    } else if ($('btn-adm-login')) {
      $('btn-adm-login').addEventListener('click', doLogin);
    }
    $('btn-adm-logout').addEventListener('click', () => { PCT.setSession(null); location.reload(); });
    $('btn-adm-api-login').addEventListener('click', promptApiUrl);

    document.querySelectorAll('.sb-item').forEach(btn => {
      btn.addEventListener('click', () => {
        goPage(btn.dataset.page);
        closeMobileSidebar();
      });
    });

    $('wh-search').addEventListener('input', renderWarehouseTable);
    $('van-matrix-plate').addEventListener('change', renderVansTable);
    $('van-matrix-search').addEventListener('input', renderVansTable);
    $('tf-filter-plate').addEventListener('change', () => renderTransfersTable());
    $('filter-job-search').addEventListener('input', () => renderJobsTable());
    if ($('filter-job-so')) $('filter-job-so').addEventListener('input', () => renderJobsTable());

    initGlobalSearch();

    // Default Analytics month & Wipe date
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevYm = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
    if ($('an-month-a')) $('an-month-a').value = ym;
    if ($('an-month-b')) $('an-month-b').value = prevYm;
    if ($('wipe-date')) $('wipe-date').value = PCT.todayStr();

    const sess = await PCT.restoreSessionAsync();
    if (sess && PCT.isAdminOrManager(sess)) {
      enterConsole();
    }
  }

  async function doLogin() {
    const uid = $('adm-uid').value.trim();
    const pin = $('adm-pin').value.trim();
    const rememberMe = $('adm-remember') ? $('adm-remember').checked : true;
    if (!uid || !pin) return PCT.toast('กรุณากรอกรหัสผู้ดูแลระบบและรหัสผ่าน', 'error');
    const res = await PCT.api('login', { userId: uid, pin });
    if (!res.ok) return PCT.toast(res.error || 'เข้าสู่ระบบไม่สำเร็จ', 'error');
    if (!PCT.isAdminOrManager(res.session)) {
      return PCT.toast('บัญชีนี้เป็นสิทธิ์ช่างหน้างาน ไม่มีสิทธิ์เข้าหลังบ้าน', 'error');
    }
    localStorage.setItem('pct.v2.lastAdmUid', uid.toUpperCase());
    PCT.setSession(res.session, rememberMe);
    enterConsole();
  }

  function applyAdminBootstrapUI(bootData) {
    state.boot = bootData;
    const sess = PCT.getSession();
    if (!sess) return;
    const role = PCT.normalizeRole(sess);

    $('admin-login-view').classList.add('hidden');
    $('admin-app').classList.remove('hidden');
    $('sb-user-name').innerHTML = `${PCT.esc(sess.fullName)} <span class="badge ${role === 'MANAGER' ? 'badge-amber' : 'badge-blue'}" style="margin-left:4px;">${role}</span>`;
    const urls = getWorkbookUrls();
    $('sb-mode-label').textContent = `${PCT.esc(sess.userId)} • ${urls.migrated7 ? '7-Sheets Ready' : 'LIVE'}`;

    const isMgr = role === 'MANAGER';
    document.querySelectorAll('.mgr-only').forEach(el => el.classList.toggle('hidden', !isMgr));

    syncWorkbookLinkButtons();
    populatePlateSelects();
  }

  async function enterConsole() {
    // 1. Instant (<0.2s) Cache-First Console Open
    let cachedBoot = null;
    if (window.PCT_DB && PCT_DB.getCache) {
      cachedBoot = await PCT_DB.getCache('adm_bootstrap') || await PCT_DB.getCache('bootstrap');
    }
    if (cachedBoot && cachedBoot.ok) {
      applyAdminBootstrapUI(cachedBoot);
      goPage('dashboard');
      // Refresh bootstrap silently in background
      PCT.api('bootstrap').then(res => {
        if (res && res.ok) {
          if (window.PCT_DB && PCT_DB.setCache) PCT_DB.setCache('adm_bootstrap', res);
          applyAdminBootstrapUI(res);
          if (state.page === 'settings') renderSettings();
        }
      }).catch(() => {});
      return;
    }

    const res = await PCT.api('bootstrap');
    if (!res.ok) return PCT.toast(res.error || 'โหลดข้อมูลไม่สำเร็จ', 'error');
    if (window.PCT_DB && PCT_DB.setCache) PCT_DB.setCache('adm_bootstrap', res);
    applyAdminBootstrapUI(res);
    goPage('dashboard');
  }

  function populatePlateSelects() {
    const plates = (state.boot.vehicles || []).map(v => v.Plate_No);
    const optsAll = '<option value="">รถทุกคัน</option>' + plates.map(p => `<option value="${PCT.esc(p)}">${PCT.esc(p)}</option>`).join('');
    const optsOnly = plates.map(p => `<option value="${PCT.esc(p)}">${PCT.esc(p)}</option>`).join('');
    $('filter-job-plate').innerHTML = optsAll;
    $('tf-filter-plate').innerHTML = optsAll;
    if ($('su-plate')) $('su-plate').innerHTML = optsAll;
    if ($('audit-hist-plate')) $('audit-hist-plate').innerHTML = optsAll;
    $('van-matrix-plate').innerHTML = optsOnly;
    $('audit-plate').innerHTML = optsOnly;
    $('led-loc').innerHTML = '<option value="">ทุกตำแหน่ง</option><option value="WH-BANGNA">WH-BANGNA (คลังกลาง)</option>' + optsOnly;
  }

  function updatePageHeading() {
    const map = {
      dashboard: '📈 ภาพรวมวันนี้ (Dashboard)',
      'stock-usage': '📊 รายงานสต็อกที่ใช้ & ต้นทุนรายทีม',
      jobs: '📥 ตรวจใบงาน & สลิปโอนเงิน',
      quotations: '📝 ทะเบียนใบเสนอราคา & Template แก้ไขใบเสนอราคา',
      documents: '🧾 ใบกำกับภาษี & ใบเสร็จรับเงิน',
      catalog: '🏷️ ตารางราคาสินค้าและบริการ',
      warehouse: '🏭 คลังสินค้ากลาง',
      vans: '🚚 สต็อกรายรถ & เพดานเบิก',
      transfers: '🔁 ใบเบิก / คืนของ (TF)',
      ledger: '📑 ประวัติเคลื่อนไหวสต็อก (Stock Card)',
      audit: '🔎 ตรวจนับสต็อกรถ',
      knowledge: '📚 คู่มือช่าง, Error Code & ขนาดสินค้า',
      settings: '⚙️ ผู้ใช้งาน รถ & ตั้งค่าระบบ'
    };
    $('page-heading').textContent = map[state.page] || 'PCT Back Office';
  }

  function getPageCacheKey(page) {
    if (page === 'warehouse' || page === 'vans') return 'matrix';
    return page;
  }

  function renderPageFromMemory(page) {
    if (page === 'jobs' && state.jobs.length) { renderJobsTable(true); return true; }
    if (page === 'quotations' && state.quotations.length) { renderQuotationsTable(); return true; }
    if (page === 'documents' && state.docs.length) { renderDocumentsTable(true); return true; }
    if (page === 'stock-usage' && state.stockUsage.loaded) {
      if (state.stockUsage.tab === 'MOM' && state.analytics) renderAnalytics(state.analytics);
      else renderStockUsageReport(true);
      return true;
    }
    if (page === 'warehouse' && (state.matrix.warehouse || []).length) { renderWarehouseTable(); return true; }
    if (page === 'vans' && (state.matrix.vanBalances || []).length) { renderVansTable(); return true; }
    if (page === 'transfers' && state.transfers.length) { renderTransfersTable(); return true; }
    if (page === 'ledger' && state.ledger.length) { renderLedgerTable(true); return true; }
    if (page === 'audit' && (state.matrix.vanBalances || []).length) { loadAuditForm(); renderAuditsHistory(); return true; }
    if (page === 'knowledge' && ((state.knowledge.errors || []).length || (state.knowledge.specs || []).length)) { renderKnowledgeAdmin(); return true; }
    if (page === 'settings') { renderSettings(); return true; }
    return false;
  }

  function goPage(page) {
    let targetPage = page;
    let switchToMom = false;
    if (page === 'analytics') {
      targetPage = 'stock-usage';
      switchToMom = true;
    }
    state.page = targetPage;
    document.querySelectorAll('.adm-page').forEach(s => s.classList.add('hidden'));
    if ($('page-' + targetPage)) $('page-' + targetPage).classList.remove('hidden');
    document.querySelectorAll('.sb-item').forEach(b => b.classList.toggle('active', b.dataset.page === targetPage));
    updatePageHeading();

    if (switchToMom) {
      setStockUsageTab('MOM');
      return;
    }

    // Instant (<10ms) tab switch if already cached in memory; revalidate silently if >25s old
    const ck = getPageCacheKey(targetPage);
    const ageMs = Date.now() - (state.fetchedAt[ck] || 0);
    const renderedInstant = renderPageFromMemory(targetPage);
    if (renderedInstant && ageMs < 25000) return;
    refreshCurrent(false);
  }

  let _refreshBusy = false;

  async function refreshCurrent(isManual) {
    if (_refreshBusy && isManual) return;
    const btn = $('btn-adm-refresh');
    const oldTxt = btn ? btn.textContent : '🔄 รีเฟรช';
    if (isManual) {
      _refreshBusy = true;
      state.fetchedAt = {};
      if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังรีเฟรช...'; }
      PCT.toast('🔄 กำลังรีเฟรชข้อมูลสดจาก Google Sheets...', 'info');
    }
    try {
      syncWorkbookLinkButtons();
      if (isManual) {
        try {
          const bootRes = await PCT.api('bootstrap', { forceRefresh: true });
          if (bootRes && bootRes.ok) {
            if (window.PCT_DB && PCT_DB.setCache) PCT_DB.setCache('adm_bootstrap', bootRes);
            state.boot = bootRes;
            if (typeof syncWorkbookLinkButtons === 'function') syncWorkbookLinkButtons();
          }
        } catch (_) {}
      }
      const ck = getPageCacheKey(state.page);
      if (state.page === 'dashboard') await loadDashboard();
      else if (state.page === 'jobs') await loadJobs();
      else if (state.page === 'quotations') await loadQuotations();
      else if (state.page === 'documents') await loadDocuments();
      else if (state.page === 'catalog') await loadCatalogAdmin();
      else if (state.page === 'stock-usage') {
        if (state.stockUsage.tab === 'MOM') await loadAnalytics();
        else await loadStockUsageReport(isManual);
      }
      else if (state.page === 'warehouse' || state.page === 'vans') await loadMatrix();
      else if (state.page === 'transfers') await loadTransfers();
      else if (state.page === 'ledger') await loadLedger();
      else if (state.page === 'audit') { await loadMatrix(); loadAuditForm(); loadAuditsHistory(); }
      else if (state.page === 'auditlog') await loadAuditLog();
      else if (state.page === 'knowledge') await loadKnowledgeAdmin();
      else if (state.page === 'settings') renderSettings();
      state.fetchedAt[ck] = Date.now();
      if (isManual) PCT.toast('✅ รีเฟรชข้อมูลล่าสุดเรียบร้อยแล้ว!', 'success');
    } catch (err) {
      if (isManual) PCT.toast('รีเฟรชไม่สำเร็จ: ' + ((err && err.message) || err), 'error');
    } finally {
      if (isManual) {
        _refreshBusy = false;
        if (btn) { btn.disabled = false; btn.textContent = oldTxt || '🔄 รีเฟรช'; }
      }
    }
  }

  /* ============================================================
   * GLOBAL QUICK SEARCH (Ctrl+K / /) — SO / DOC / TF / SKU
   * ============================================================ */
  function initGlobalSearch() {
    const inp = $('adm-global-search');
    const box = $('adm-global-results');
    if (!inp || !box) return;

    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inp.focus();
        inp.select();
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((document.activeElement && document.activeElement.tagName) || '')) {
        e.preventDefault();
        inp.focus();
      } else if (e.key === 'Escape' && !box.classList.contains('hidden')) {
        box.classList.add('hidden');
      }
    });

    document.addEventListener('click', e => {
      const wrap = $('adm-global-search-wrap');
      if (wrap && !wrap.contains(e.target)) box.classList.add('hidden');
    });

    let timer = null;
    inp.addEventListener('input', () => {
      clearTimeout(timer);
      const q = inp.value.trim();
      if (q.length < 2) {
        box.classList.add('hidden');
        return;
      }
      timer = setTimeout(() => runGlobalSearch(q), 140);
    });
    inp.addEventListener('focus', () => {
      if (inp.value.trim().length >= 2) runGlobalSearch(inp.value.trim());
    });
  }

  async function ensureGlobalSearchCache() {
    if (state.globalLoaded) return;
    state.globalLoaded = true;
    const tasks = [];
    if (!state.jobs.length) tasks.push(PCT.api('getMyJobs', { limit: 600 }).then(r => { if (r.ok) state.jobs = r.jobs || []; }));
    if (!state.docs.length) tasks.push(PCT.api('getDocuments').then(r => { if (r.ok) state.docs = r.documents || []; }));
    if (!state.transfers.length) tasks.push(PCT.api('getTransfers', {}).then(r => { if (r.ok) state.transfers = r.transfers || []; }));
    if (!(state.matrix.warehouse || []).length) tasks.push(PCT.api('getInventoryMatrix').then(r => { if (r.ok) state.matrix = r; }));
    await Promise.all(tasks).catch(() => {});
  }

  async function runGlobalSearch(rawQ) {
    const box = $('adm-global-results');
    if (!box) return;
    const q = String(rawQ || '').trim().toLowerCase();
    if (q.length < 2) { box.classList.add('hidden'); return; }

    if (!state.globalLoaded) {
      box.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--muted);">⏳ กำลังค้นหาข้อมูลทั้งระบบ...</div>';
      box.classList.remove('hidden');
      await ensureGlobalSearchCache();
    }

    const jobHits = (state.jobs || []).filter(j =>
      `${j.SO_Number} ${j.Job_ID} ${j.Customer_Name} ${j.Customer_Phone || ''} ${j.Linked_Doc_No || ''} ${j.Plate_No}`.toLowerCase().includes(q)
    ).slice(0, 6);

    const docHits = (state.docs || []).filter(d =>
      `${d.Doc_No} ${d.SO_Number || ''} ${d.Customer_Name} ${d.Customer_Tax_ID || ''}`.toLowerCase().includes(q)
    ).slice(0, 5);

    const tfHits = (state.transfers || []).filter(t =>
      `${t.TF_No} ${t.Plate_No} ${t.Requester_Name || ''} ${t.Items_JSON || ''}`.toLowerCase().includes(q)
    ).slice(0, 4);

    const skuHits = (state.matrix.warehouse || []).filter(w =>
      `${w.Stock_SKU} ${w.Item_Name_TH} ${w.Item_Name_EN || ''} ${w.Item_Name_ZH || ''}`.toLowerCase().includes(q)
    ).slice(0, 5);

    const sections = [];
    if (jobHits.length) {
      sections.push(`<div class="gs-group">📥 งานหน้างาน (WB3)</div>` + jobHits.map(j => `
        <button type="button" class="gs-item" onclick="AdminApp.globalJumpJob('${PCT.esc(j.Job_ID)}')">
          <div><strong>${PCT.esc(j.SO_Number)}</strong> <span style="color:var(--muted);">(${PCT.esc(j.Customer_Name || '-')})</span><div style="font-size:11px;color:var(--muted);">${PCT.esc(PCT.formatDateDMY(j.Service_Date))} • รถ ${PCT.esc(j.Plate_No)}</div></div>
          <div>${jobStatusBadge(j.Review_Status)}</div>
        </button>`).join(''));
    }
    if (docHits.length) {
      sections.push(`<div class="gs-group">🧾 ใบกำกับภาษี / ใบเสร็จ (WB5)</div>` + docHits.map(d => `
        <button type="button" class="gs-item" onclick="AdminApp.globalJumpDoc('${PCT.esc(d.Doc_No)}')">
          <div><strong>${PCT.esc(d.Doc_No)}</strong> • ${PCT.esc(d.Customer_Name || '-')}<div style="font-size:11px;color:var(--muted);">SO: ${PCT.esc(d.SO_Number || '-')} • ฿${PCT.fmtMoney(d.Grand_Total)}</div></div>
          <span class="badge ${d.Payment_Status === 'VOID' ? 'badge-red' : 'badge-green'}">${PCT.esc(d.Payment_Status || 'ACTIVE')}</span>
        </button>`).join(''));
    }
    if (tfHits.length) {
      sections.push(`<div class="gs-group">🔁 ใบเบิก / คืนของ (TF)</div>` + tfHits.map(t => `
        <button type="button" class="gs-item" onclick="AdminApp.globalJumpTf('${PCT.esc(t.TF_No)}')">
          <div><strong>${PCT.esc(t.TF_No)}</strong> • รถ ${PCT.esc(t.Plate_No)}<div style="font-size:11px;color:var(--muted);">${PCT.esc(t.Date)} • ${PCT.esc(t.Type)}</div></div>
          <span class="badge ${t.Status === 'RECEIVED' ? 'badge-green' : 'badge-amber'}">${PCT.esc(t.Status)}</span>
        </button>`).join(''));
    }
    if (skuHits.length) {
      sections.push(`<div class="gs-group">🏭 คลังสินค้ากลาง (SKU)</div>` + skuHits.map(w => `
        <button type="button" class="gs-item" onclick="AdminApp.globalJumpSku('${PCT.esc(w.Stock_SKU)}')">
          <div><code>${PCT.esc(w.Stock_SKU)}</code> <strong>${PCT.esc(w.Item_Name_TH)}</strong></div>
          <span class="badge badge-blue">คงเหลือ ${w.WH_On_Hand} ${PCT.esc(w.Unit)}</span>
        </button>`).join(''));
    }

    box.innerHTML = sections.length
      ? sections.join('')
      : `<div style="padding:12px;text-align:center;color:var(--muted);font-size:12.5px;">ไม่พบข้อมูลที่ตรงกับ "${PCT.esc(rawQ)}"</div>`;
    box.classList.remove('hidden');
  }

  async function globalJumpJob(jobId) {
    $('adm-global-results').classList.add('hidden');
    state.page = 'jobs';
    document.querySelectorAll('.adm-page').forEach(s => s.classList.add('hidden'));
    $('page-jobs').classList.remove('hidden');
    document.querySelectorAll('.sb-item').forEach(b => b.classList.toggle('active', b.dataset.page === 'jobs'));
    updatePageHeading();
    if ($('filter-job-status')) $('filter-job-status').value = '';
    if (!state.jobs.some(j => j.Job_ID === jobId)) await loadJobs();
    else renderJobsTable();
    const idx = state.jobs.findIndex(j => j.Job_ID === jobId);
    if (idx >= 0) inspectJob(idx);
  }

  async function globalJumpDoc(docNo) {
    $('adm-global-results').classList.add('hidden');
    await goPage('documents');
    if ($('filter-doc-search')) $('filter-doc-search').value = docNo;
    renderDocumentsTable();
  }

  async function globalJumpTf(tfNo) {
    $('adm-global-results').classList.add('hidden');
    await goPage('transfers');
    if ($('tf-search')) $('tf-search').value = tfNo;
    renderTransfersTable();
    openInspectTransferModal(tfNo);
  }

  async function globalJumpSku(sku) {
    $('adm-global-results').classList.add('hidden');
    await goPage('warehouse');
    if ($('wh-search')) $('wh-search').value = sku;
    renderWarehouseTable();
  }

  /* ============================================================
   * 1. DASHBOARD
   * ============================================================ */
  async function loadDashboard() {
    const res = await PCT.api('getAdminDashboard');
    if (!res.ok) return PCT.toast(res.error || 'Dashboard error', 'error');
    const k = res.kpis || {};
    updateSidebarBadges(k.pendingReviewJobs || 0, k.pendingTransfers || 0);
    $('dash-kpis').innerHTML = `
      <div class="kpi-card amber" style="cursor:pointer;" onclick="AdminApp.jumpToPendingJobs()"><div class="kpi-label">งานรอตรวจสลิป (Pending)</div><div class="kpi-value">${k.pendingReviewJobs || 0} งาน</div><div class="kpi-sub">คลิกเพื่อกรองงานรอตรวจ →</div></div>
      <div class="kpi-card" style="cursor:pointer;" onclick="AdminApp.jumpToPendingTransfers()"><div class="kpi-label">ใบเบิกรออนุมัติ (TF)</div><div class="kpi-value">${k.pendingTransfers || 0} ใบ</div><div class="kpi-sub">คลิกเพื่อเปิดใบเบิก →</div></div>
      <div class="kpi-card green"><div class="kpi-label">ยอดเก็บเงินเดือนนี้</div><div class="kpi-value">฿${PCT.fmtMoney(k.monthRevenue || 0)}</div></div>
      <div class="kpi-card ${(k.lowStockCount || 0) > 0 ? 'red' : 'green'}" style="cursor:pointer;" onclick="AdminApp.goPage('warehouse')"><div class="kpi-label">สต็อกต่ำ / บิล WB5</div><div class="kpi-value">${k.lowStockCount || 0} SKU / ${k.issuedDocsCount || 0} บิล</div></div>`;

    $('dash-recent-jobs').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Order / Job</th><th>วันที่</th><th>รถ</th><th class="num">ยอดสุทธิ</th><th>สถานะ</th></tr></thead>
        <tbody>
          ${(res.recentJobs || []).map(j => `
            <tr style="cursor:pointer;" onclick="AdminApp.globalJumpJob('${PCT.esc(j.Job_ID)}')">
              <td><strong style="color:var(--primary);">${PCT.esc(j.SO_Number)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(j.Customer_Name || '-')}</div></td>
              <td>${PCT.esc(PCT.formatDateDMY(j.Service_Date))}</td>
              <td>${PCT.esc(j.Plate_No)}</td>
              <td class="num"><strong>฿${PCT.fmtMoney(j.Grand_Total)}</strong></td>
              <td>${jobStatusBadge(j.Review_Status)}</td>
            </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--muted);">ยังไม่มีใบงาน</td></tr>'}
        </tbody>
      </table>`;

    $('dash-low-stock').innerHTML = `
      <table class="data-table">
        <thead><tr><th>SKU / สินค้า</th><th class="num">คงเหลือ</th><th class="num">ขั้นต่ำ</th></tr></thead>
        <tbody>
          ${(res.lowStock || []).map(w => `
            <tr>
              <td><strong>${PCT.esc(w.Stock_SKU)}</strong> ${PCT.esc(w.Item_Name_TH)}</td>
              <td class="num" style="color:var(--danger);font-weight:700;">${w.WH_On_Hand}</td>
              <td class="num">${w.Min_Reorder_Qty}</td>
            </tr>`).join('') || '<tr><td colspan="3" style="text-align:center;color:var(--success);">✅ สต็อกคลังกลางทุกรายการอยู่ในเกณฑ์ปกติ</td></tr>'}
        </tbody>
      </table>`;
  }

  function jobStatusBadge(st) {
    const m = {
      PRE_INSTALL: '<span class="badge badge-purple">ความเสี่ยงล่วงหน้า</span>',
      PENDING_REVIEW: '<span class="badge badge-amber">รอตรวจสลิป</span>',
      APPROVED: '<span class="badge badge-blue">QA ผ่าน</span>',
      QA_NOT_PASS: '<span class="badge badge-red">❌ ไม่ผ่าน QA</span>',
      INVOICED: '<span class="badge badge-green">ออกบิลแล้ว</span>',
      CANCELLED: '<span class="badge badge-red">🚫 ยกเลิกหน้างาน</span>',
      RESCHEDULED: '<span class="badge badge-amber">📅 เลื่อนนัด</span>',
      VOID: '<span class="badge badge-red">ยกเลิก (VOID)</span>'
    };
    return m[st] || `<span class="badge badge-gray">${PCT.esc(st)}</span>`;
  }

  /* ============================================================
   * 1B. TEAM / VEHICLE COST & SPARE PARTS ANALYTICS (Admin #6)
   * ============================================================ */
  function onAnalyticsModeChange() {
    const m = $('an-mode').value;
    $('an-month-a').classList.toggle('hidden', !(m === 'MONTH' || m === 'MOM'));
    $('an-month-b').classList.toggle('hidden', m !== 'MOM');
    $('an-quarter-a').classList.toggle('hidden', !(m === 'QUARTER' || m === 'QOQ'));
    $('an-quarter-b').classList.toggle('hidden', m !== 'QOQ');
  }

  async function loadAnalytics() {
    onAnalyticsModeChange();
    const mode = $('an-mode').value;
    const periodA = (mode === 'MONTH' || mode === 'MOM') ? $('an-month-a').value : $('an-quarter-a').value;
    const periodB = mode === 'MOM' ? $('an-month-b').value : (mode === 'QOQ' ? $('an-quarter-b').value : '');

    $('an-vehicles-wrap').innerHTML = '<p style="color:var(--muted);font-size:13px;">⏳ กำลังคำนวณต้นทุนสต็อกรายคันและสถิติอะไหล่...</p>';

    const res = await PCT.api('getCostAnalytics', { mode, periodA, periodB });
    if (res.ok && res.summary) {
      state.analytics = res;
      renderAnalytics(res);
      return;
    }

    // Client-side fallback calculation from live jobs & warehouse stock if GAS hasn't been upgraded yet
    const [jobsRes, matRes] = await Promise.all([PCT.api('getMyJobs', {}), PCT.api('getInventoryMatrix')]);
    const jobs = (jobsRes.ok ? jobsRes.jobs : []).filter(j => j.Review_Status !== 'VOID' && j.Review_Status !== 'PRE_INSTALL');
    const wh = (matRes.ok ? matRes.warehouse : []) || [];
    const costMap = {};
    wh.forEach(w => {
      const conv = Math.max(0.001, Number(w.Conversion_Factor || 1));
      const vanCost = Number(w.Van_Unit_Cost || (Number(w.WH_Unit_Cost || 0) / conv));
      costMap[w.Stock_SKU] = { name: w.Item_Name_TH, unit: w.Van_Unit || w.Unit, unitCost: vanCost };
    });

    function matchPeriod(dateStr, period) {
      const d = normIsoDate(dateStr);
      if (!period) return true;
      if (/^\d{4}-\d{2}$/.test(period)) return d.startsWith(period);
      const qm = period.match(/^(\d{4})-Q([1-4])$/);
      if (qm) {
        const y = qm[1], q = Number(qm[2]);
        const m = Number(d.slice(5, 7));
        return d.startsWith(y) && m >= (q - 1) * 3 + 1 && m <= q * 3;
      }
      return true;
    }

    function agg(period) {
      const veh = {};
      const parts = {};
      wh.forEach(w => {
        parts[w.Stock_SKU] = { sku: w.Stock_SKU, name: w.Item_Name_TH, unit: w.Van_Unit || w.Unit, qty: 0, totalCost: 0 };
      });
      let totalCost = 0, totalJobs = 0, totalQty = 0;
      jobs.filter(j => matchPeriod(j.Service_Date, period)).forEach(j => {
        totalJobs++;
        const plate = j.Plate_No || 'UNKNOWN';
        if (!veh[plate]) veh[plate] = { plate, jobs: 0, qty: 0, totalCost: 0, revenue: 0 };
        veh[plate].jobs++;
        veh[plate].revenue += Number(j.Grand_Total || 0);
        const usageList = (j.materialUsage && j.materialUsage.length)
          ? j.materialUsage.map(u => ({
              Stock_SKU: u.Stock_SKU,
              Item_Name: u.Item_Name,
              Unit: u.Unit,
              Qty: Number(u.Actual_Used_Qty || 0),
              Unit_Cost_Snapshot: Number(u.Unit_Cost_Snapshot || 0)
            }))
          : (j.items || []);
        usageList.forEach(it => {
          const sku = it.Stock_SKU;
          if (!sku) return;
          const q = Number(it.Qty || 0);
          const uCost = Number(it.Unit_Cost_Snapshot || (costMap[sku] ? costMap[sku].unitCost : 0));
          const c = PCT.round2(q * uCost);
          veh[plate].qty = PCT.round2(veh[plate].qty + q);
          veh[plate].totalCost = PCT.round2(veh[plate].totalCost + c);
          totalCost = PCT.round2(totalCost + c);
          totalQty = PCT.round2(totalQty + q);
          if (!parts[sku]) parts[sku] = { sku, name: it.Item_Name || sku, unit: it.Unit || '', qty: 0, totalCost: 0 };
          parts[sku].qty = PCT.round2(parts[sku].qty + q);
          parts[sku].totalCost = PCT.round2(parts[sku].totalCost + c);
        });
      });
      return { veh, parts: Object.values(parts), totalCost, totalJobs, totalQty };
    }

    const a = agg(periodA);
    const b = periodB ? agg(periodB) : null;
    const vehicles = Object.values(a.veh).map(v => {
      const prevV = b && b.veh[v.plate] ? b.veh[v.plate] : null;
      const diff = prevV ? PCT.round2(v.totalCost - prevV.totalCost) : null;
      const pct = prevV && prevV.totalCost > 0 ? PCT.round2((diff / prevV.totalCost) * 100) : null;
      return Object.assign({}, v, { avgPerJob: v.jobs ? PCT.round2(v.totalCost / v.jobs) : 0, prevCost: prevV ? prevV.totalCost : null, diff, pct });
    }).sort((x, y) => y.totalCost - x.totalCost);

    const sortedParts = [...a.parts].sort((x, y) => y.qty - x.qty || y.totalCost - x.totalCost);
    const leastParts = [...a.parts].sort((x, y) => x.qty - y.qty || x.totalCost - y.totalCost);

    const built = {
      ok: true,
      periodLabel: periodB ? `${periodA} vs ${periodB}` : periodA,
      summary: {
        totalCost: a.totalCost,
        prevTotalCost: b ? b.totalCost : null,
        totalJobs: a.totalJobs,
        totalQty: a.totalQty,
        avgPerVehicle: vehicles.length ? PCT.round2(a.totalCost / vehicles.length) : 0,
        topPart: sortedParts[0] || null
      },
      vehicles,
      topParts: sortedParts.slice(0, 15),
      leastParts: leastParts.slice(0, 15)
    };
    state.analytics = built;
    renderAnalytics(built);
  }

  function renderAnalytics(data) {
    const s = data.summary || {};
    $('an-period-badge').textContent = data.periodLabel || '-';
    const deltaHtml = (s.prevTotalCost != null)
      ? `<div class="kpi-sub">ช่วงก่อน: ฿${PCT.fmtMoney(s.prevTotalCost)} (${s.totalCost >= s.prevTotalCost ? '▲' : '▼'} ฿${PCT.fmtMoney(Math.abs(s.totalCost - s.prevTotalCost))})</div>`
      : '';

    $('an-kpis').innerHTML = `
      <div class="kpi-card"><div class="kpi-label">ต้นทุนสต็อกใช้จริงรวม</div><div class="kpi-value">฿${PCT.fmtMoney(s.totalCost || 0)}</div>${deltaHtml}</div>
      <div class="kpi-card green"><div class="kpi-label">ต้นทุนเฉลี่ยต่อรถ 1 คัน</div><div class="kpi-value">฿${PCT.fmtMoney(s.avgPerVehicle || 0)}</div><div class="kpi-sub">${(data.vehicles || []).length} คันที่มีการใช้งาน</div></div>
      <div class="kpi-card amber"><div class="kpi-label">จำนวนงาน & สต็อกที่ใช้</div><div class="kpi-value">${s.totalJobs || 0} งาน</div><div class="kpi-sub">รวม ${PCT.fmtMoney(s.totalQty || 0)} หน่วย</div></div>
      <div class="kpi-card purple"><div class="kpi-label">อะไหล่ใช้มากที่สุด</div><div class="kpi-value" style="font-size:17px;">${s.topPart ? PCT.esc(s.topPart.name) : '-'}</div><div class="kpi-sub">${s.topPart ? `${s.topPart.qty} ${PCT.esc(s.topPart.unit)} (฿${PCT.fmtMoney(s.topPart.totalCost)})` : ''}</div></div>`;

    const maxCost = Math.max(1, ...(data.vehicles || []).map(v => Number(v.totalCost || 0)));
    $('an-vehicles-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>ทะเบียนรถ / ทีม</th><th class="num">จำนวนงาน</th><th class="num">สต็อกใช้ไป</th><th class="num">ต้นทุนรวม (฿)</th><th class="num">เฉลี่ย/งาน</th><th>สัดส่วนต้นทุน</th>${s.prevTotalCost != null ? '<th class="num">เทียบช่วงก่อน</th>' : ''}</tr></thead>
        <tbody>
          ${(data.vehicles || []).map(v => {
            const pctBar = Math.round((Number(v.totalCost || 0) / maxCost) * 100);
            const cmp = v.diff != null
              ? `<span style="color:${v.diff > 0 ? 'var(--danger)' : 'var(--success)'};font-weight:700;">${v.diff >= 0 ? '+' : ''}฿${PCT.fmtMoney(v.diff)}${v.pct != null ? ` (${v.pct}%)` : ''}</span>`
              : '-';
            return `
              <tr>
                <td><strong>${PCT.esc(v.plate)}</strong></td>
                <td class="num">${v.jobs}</td>
                <td class="num">${PCT.fmtMoney(v.qty)}</td>
                <td class="num"><strong style="color:var(--primary);">฿${PCT.fmtMoney(v.totalCost)}</strong></td>
                <td class="num">฿${PCT.fmtMoney(v.avgPerJob)}</td>
                <td><div class="bar-track"><div class="bar-fill" style="width:${pctBar}%"></div></div></td>
                ${s.prevTotalCost != null ? `<td class="num">${cmp}</td>` : ''}
              </tr>`;
          }).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--muted);">ยังไม่มีข้อมูลการใช้สต็อกในช่วงเวลานี้ (กรุณาระบุราคาทุน SKU ในคลังกลางหรือรับเข้า PO)</td></tr>'}
        </tbody>
      </table>`;

    const renderPartTbl = list => `
      <table class="data-table">
        <thead><tr><th>SKU</th><th>ชื่ออะไหล่</th><th class="num">จำนวนที่ใช้</th><th class="num">ต้นทุนรวม (฿)</th></tr></thead>
        <tbody>
          ${(list || []).map(p => `
            <tr>
              <td><code>${PCT.esc(p.sku)}</code></td>
              <td>${PCT.esc(p.name)}</td>
              <td class="num"><strong>${PCT.fmtMoney(p.qty)}</strong> ${PCT.esc(p.unit || '')}</td>
              <td class="num">฿${PCT.fmtMoney(p.totalCost)}</td>
            </tr>`).join('') || '<tr><td colspan="4" style="text-align:center;color:var(--muted);">-</td></tr>'}
        </tbody>
      </table>`;
    $('an-top-parts-wrap').innerHTML = renderPartTbl(data.topParts);
    $('an-bottom-parts-wrap').innerHTML = renderPartTbl(data.leastParts);
  }

  function exportAnalyticsCsv() {
    if (!state.analytics) return;
    const headers = ['Period', 'Plate_No', 'Jobs', 'Qty_Used', 'Total_Cost_THB', 'Avg_Cost_Per_Job'];
    const rows = (state.analytics.vehicles || []).map(v => [
      state.analytics.periodLabel, v.plate, v.jobs, v.qty, v.totalCost, v.avgPerJob
    ]);
    PCT.exportCsv(`PCT_Team_Cost_${state.analytics.periodLabel}.csv`, headers, rows);
  }

  /* ============================================================
   * 2. JOB INBOX (WB3): SO/DATE FILTERS, PAGINATION, FULL EDIT & RESTORE VOID
   * ============================================================ */
  function jumpToPendingJobs() {
    if ($('filter-job-status')) $('filter-job-status').value = 'PENDING_REVIEW';
    goPage('jobs');
  }

  function jumpToPendingTransfers() {
    if ($('tf-filter-status')) $('tf-filter-status').value = 'PENDING';
    goPage('transfers');
  }

  function setJobDatePreset(preset) {
    const r = computePresetDates(preset);
    if ($('filter-job-from')) $('filter-job-from').value = r.from;
    if ($('filter-job-to')) $('filter-job-to').value = r.to;
    document.querySelectorAll('#job-date-pills .date-pill').forEach(b => b.classList.toggle('active', b.dataset.preset === preset));
    state.pagers.jobs = 1;
    renderJobsTable();
  }

  function onJobCustomDateChange() {
    document.querySelectorAll('#job-date-pills .date-pill').forEach(b => b.classList.remove('active'));
    state.pagers.jobs = 1;
    renderJobsTable();
  }

  function onJobFilterChange() {
    state.pagers.jobs = 1;
    renderJobsTable();
  }

  function resetJobFilters() {
    if ($('filter-job-so')) $('filter-job-so').value = '';
    if ($('filter-job-search')) $('filter-job-search').value = '';
    if ($('filter-job-status')) $('filter-job-status').value = '';
    if ($('filter-job-cat')) $('filter-job-cat').value = '';
    if ($('filter-job-plate')) $('filter-job-plate').value = '';
    setJobDatePreset('ALL');
  }

  const LOCAL_MEDIA_OVERRIDES_KEY = 'pct.v4.mediaOverrides';

  function getLocalMediaOverridesMap() {
    try {
      const m = JSON.parse(localStorage.getItem(LOCAL_MEDIA_OVERRIDES_KEY) || '{}');
      return (m && typeof m === 'object') ? m : {};
    } catch (_) { return {}; }
  }

  function saveLocalMediaOverride(jobId, tag, entry) {
    if (!jobId || !tag || !entry || !entry.url) return;
    const map = getLocalMediaOverridesMap();
    if (!map[jobId]) map[jobId] = {};
    map[jobId][tag] = entry;
    try { localStorage.setItem(LOCAL_MEDIA_OVERRIDES_KEY, JSON.stringify(map)); } catch (_) {}
  }

  function applyMediaOverridesToJob(j) {
    if (!j || !j.Job_ID) return j;
    const map = getLocalMediaOverridesMap();
    const ov = map[j.Job_ID];
    if (!ov || typeof ov !== 'object') return j;
    if (!j.forms) j.forms = {};
    let arr = [];
    try { arr = JSON.parse(j.forms.Photos_JSON || '[]'); } catch (_) { arr = []; }
    if (!Array.isArray(arr)) arr = [];
    Object.keys(ov).forEach(tag => {
      const entry = ov[tag];
      if (!entry || !entry.url) return;
      const idx = arr.findIndex(p => p && p.tag === tag);
      if (idx >= 0) arr[idx] = Object.assign({}, arr[idx], entry);
      else arr.push(entry);
      if (tag === 'SLIP') j.Slip_Drive_URL = entry.url;
      if (tag === 'SURVEY_PHOTO') j.forms.Survey_Photo_URL = entry.url;
    });
    j.forms.Photos_JSON = JSON.stringify(arr);
    return j;
  }

  async function persistJobMediaTagReplacement(job, tag, label, mediaUrl, mediaType) {
    if (!job || !job.Job_ID || !tag || !mediaUrl) return false;
    const entry = { tag, label: label || tag, type: mediaType || 'image', url: mediaUrl };
    saveLocalMediaOverride(job.Job_ID, tag, entry);
    applyMediaOverridesToJob(job);
    try {
      await PCT.api('replaceJobMedia', {
        jobId: job.Job_ID,
        soNumber: job.SO_Number || '',
        tag,
        label: label || tag,
        type: mediaType || 'image',
        url: mediaUrl
      });
    } catch (_) {}
    return true;
  }

  async function loadJobs() {
    const res = await PCT.api('getMyJobs', { limit: 800 });
    if (!res.ok) return PCT.toast(res.error, 'error');
    state.jobs = (res.jobs || []).map(applyMediaOverridesToJob);
    const pendingCnt = state.jobs.filter(j => j.Review_Status === 'PENDING_REVIEW').length;
    updateSidebarBadges(pendingCnt, null);
    renderJobsTable();
  }

  function getFilteredJobs() {
    const soQ = ($('filter-job-so') ? $('filter-job-so').value.trim().toLowerCase() : '');
    const q = ($('filter-job-search') ? $('filter-job-search').value.trim().toLowerCase() : '');
    const st = ($('filter-job-status') ? $('filter-job-status').value : '');
    const cat = ($('filter-job-cat') ? $('filter-job-cat').value.toLowerCase() : '');
    const plate = ($('filter-job-plate') ? $('filter-job-plate').value : '');
    const dFrom = ($('filter-job-from') ? $('filter-job-from').value : '');
    const dTo = ($('filter-job-to') ? $('filter-job-to').value : '');

    return (state.jobs || []).filter(j => {
      if (st && j.Review_Status !== st) return false;
      if (cat && String(j.Category || '').toLowerCase() !== cat) return false;
      if (plate && j.Plate_No !== plate) return false;
      const jd = normIsoDate(j.Service_Date);
      if (dFrom && jd < dFrom) return false;
      if (dTo && jd > dTo) return false;
      if (soQ && !`${j.SO_Number || ''} ${j.Job_ID || ''} ${j.Linked_Doc_No || ''}`.toLowerCase().includes(soQ)) return false;
      if (q && !`${j.SO_Number || ''} ${j.Job_ID || ''} ${j.Customer_Name || ''} ${j.Customer_Phone || ''} ${j.Tech_Name || ''} ${j.Plate_No || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderJobsTable(keepPage) {
    if (!keepPage) state.pagers.jobs = 1;
    const list = getFilteredJobs();
    const isMgr = PCT.isManager();
    const activeSum = list.filter(j => j.Review_Status !== 'VOID').reduce((s, j) => s + Number(j.Grand_Total || 0), 0);
    const pendingInList = list.filter(j => j.Review_Status === 'PENDING_REVIEW').length;

    if ($('jobs-summary-bar')) {
      $('jobs-summary-bar').innerHTML = `
        <div>พบใบงาน <strong>${list.length}</strong> รายการ (รอตรวจสลิป <strong style="color:var(--warning);">${pendingInList}</strong> งาน)</div>
        <div>ยอดรวมสุทธิ (ไม่รวม VOID): <strong style="color:var(--primary);font-size:14px;">฿${PCT.fmtMoney(activeSum)}</strong></div>`;
    }

    const pg = paginateList(list, 'jobs');
    $('jobs-table-wrap').innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>Order (SO) / Job</th><th>วันที่บริการ</th><th>หมวด</th><th>ช่าง / รถ</th><th>ลูกค้า</th><th class="num">ยอดสุทธิ</th><th>สถานะ</th><th>จัดการ</th></tr>
        </thead>
        <tbody>
          ${pg.slice.map(j => {
            const idx = state.jobs.indexOf(j);
            const canEdit = isMgr || (j.Review_Status !== 'INVOICED' && j.Review_Status !== 'VOID');
            return `
              <tr>
                <td><strong>${PCT.esc(j.SO_Number)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(j.Job_ID)}</div></td>
                <td>${PCT.esc(PCT.formatDateDMY(j.Service_Date))}</td>
                <td><span class="badge badge-gray">${PCT.esc(j.Category || 'air')}</span></td>
                <td>${PCT.esc(j.Tech_Name)}<div style="font-size:11px;color:var(--primary);font-weight:600;">${PCT.esc(j.Plate_No)}</div></td>
                <td>${PCT.esc(j.Customer_Name || '-')}<div style="font-size:11px;color:var(--muted);">${PCT.esc(PCT.fmtPhone(j.Customer_Phone) || '')}</div></td>
                <td class="num"><strong>฿${PCT.fmtMoney(j.Grand_Total)}</strong></td>
                <td>${jobStatusBadge(j.Review_Status)} ${j.Linked_Doc_No ? `<div style="font-size:11px;font-weight:700;color:var(--success);">${PCT.esc(j.Linked_Doc_No)}</div>` : ''}</td>
                <td style="white-space:nowrap;">
                  <button class="btn btn-primary btn-sm" onclick="AdminApp.inspectJob(${idx})">🔍 ตรวจ</button>
                  ${canEdit ? `<button class="btn btn-outline btn-sm" onclick="AdminApp.openAdminEditJobModal(${idx})">✏️ แก้ไข</button>` : ''}
                  ${isMgr && j.Review_Status === 'VOID' ? `<button class="btn btn-success btn-sm" onclick="AdminApp.restoreVoidJob('${PCT.esc(j.Job_ID)}')">♻️ กู้คืน</button>` : ''}
                </td>
              </tr>`;
          }).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">ไม่พบใบงานตามเงื่อนไขที่กรอง</td></tr>'}
        </tbody>
      </table>`;
    if ($('jobs-pager')) $('jobs-pager').innerHTML = pg.html;
  }

  function exportJobsCsv() {
    const list = getFilteredJobs();
    if (!list.length) return PCT.toast('ไม่มีข้อมูลใบงานสำหรับ Export', 'warning');
    const headers = ['Job_ID', 'SO_Number', 'Service_Date', 'Category', 'Plate_No', 'Tech_Name', 'Customer_Name', 'Customer_Phone', 'Subtotal', 'Discount_Amount', 'VAT_Amount', 'Grand_Total', 'Payment_Method', 'Review_Status', 'QA_Result', 'QA_Not_Pass_Reason', 'Old_Unit_Cx', 'Linked_Doc_No'];
    const rows = list.map(j => headers.map(h => h === 'Customer_Phone' ? PCT.fmtPhone(j[h]) : (j[h] != null ? j[h] : '')));
    PCT.exportCsv(`PCT_Jobs_${PCT.todayStr()}.csv`, headers, rows);
  }

  function exportJobsReportXlsx() {
    const list = getFilteredJobs();
    if (!list.length) return PCT.toast('ไม่มีข้อมูลใบงานสำหรับออกรายงาน', 'warning');
    const jobRows = [
      ['เลข Order', 'Job ID', 'วันที่บริการ', 'หมวดสินค้า', 'ทะเบียนรถ', 'ช่าง', 'ลูกค้า', 'เบอร์โทร', 'แอร์เก่า (Old Unit)', 'สถานะ', 'ผล QA', 'เหตุผลไม่ผ่าน QA', 'ยอดสุทธิ (฿)', 'เลขที่บิล'],
      ...list.map(j => [
        j.SO_Number || '', j.Job_ID || '', PCT.formatDateDMY(j.Service_Date), j.Category || '',
        j.Plate_No || '', j.Tech_Name || '', j.Customer_Name || '', PCT.fmtPhone(j.Customer_Phone) || '',
        j.Old_Unit_Cx || (j.forms && j.forms.Old_Unit_Cx) || 'No have',
        j.Review_Status || '', j.QA_Result || '', j.QA_Not_Pass_Reason || '',
        Number(j.Grand_Total || 0), j.Linked_Doc_No || ''
      ])
    ];
    const byPlate = {};
    list.forEach(j => {
      const p = j.Plate_No || 'ไม่ระบุรถ';
      if (!byPlate[p]) byPlate[p] = { total: 0, qaPass: 0, qaFail: 0, cancel: 0, rev: 0 };
      byPlate[p].total++;
      if (j.Review_Status === 'APPROVED' || j.Review_Status === 'INVOICED' || j.QA_Result === 'Pass') byPlate[p].qaPass++;
      if (j.Review_Status === 'QA_NOT_PASS' || j.QA_Result === 'Not Pass') byPlate[p].qaFail++;
      if (j.Review_Status === 'CANCELLED' || j.Review_Status === 'RESCHEDULED') byPlate[p].cancel++;
      if (j.Review_Status !== 'VOID') byPlate[p].rev += Number(j.Grand_Total || 0);
    });
    const sumRows = [
      ['ทะเบียนรถ', 'งานทั้งหมด', 'QA ผ่าน', 'ไม่ผ่าน QA', 'ยกเลิก/เลื่อนนัด', 'ยอดรวมค่าบริการ (฿)'],
      ...Object.keys(byPlate).sort().map(p => [p, byPlate[p].total, byPlate[p].qaPass, byPlate[p].qaFail, byPlate[p].cancel, PCT.round2(byPlate[p].rev)])
    ];
    if (window.PCTExport && window.PCTExport.buildXlsx) {
      const blob = PCTExport.buildXlsx([
        { name: 'รายงานใบงาน', rows: jobRows },
        { name: 'สรุปรายคัน', rows: sumRows }
      ]);
      PCTExport.downloadBlob(blob, `PCT_Report_${PCT.todayStr()}.xlsx`);
      PCT.toast(`📊 ดาวน์โหลดรายงาน Excel (${list.length} เคส) เรียบร้อยแล้ว!`, 'success');
    } else {
      exportJobsCsv();
    }
  }

  async function loadAuditLog() {
    const wrap = $('settings-audit-log-wrap');
    if (!wrap) return;
    wrap.innerHTML = '<div style="padding:12px;font-size:12.5px;color:var(--muted);">⏳ กำลังโหลดประวัติความปลอดภัย...</div>';
    const res = await PCT.api('getAuditLog', { limit: 150 });
    if (!res.ok) {
      wrap.innerHTML = `<div style="padding:12px;color:var(--danger);font-size:12.5px;">❌ ${PCT.esc(res.error || 'โหลดไม่สำเร็จ')}</div>`;
      return;
    }
    const logs = res.logs || [];
    wrap.innerHTML = `
      <table class="data-table">
        <thead><tr><th>เวลา</th><th>ผู้ใช้งาน</th><th>กิจกรรม</th><th>เป้าหมาย</th><th>รายละเอียด</th></tr></thead>
        <tbody>
          ${logs.map(l => `
            <tr>
              <td style="white-space:nowrap;font-size:11.5px;">${PCT.esc(l.Timestamp || l.Time || '-')}</td>
              <td><strong>${PCT.esc(l.Actor_ID || l.User_ID || '-')}</strong></td>
              <td><span class="badge ${/DELETE|VOID/.test(String(l.Action)) ? 'badge-red' : (/EDIT|SAVE/.test(String(l.Action)) ? 'badge-amber' : 'badge-blue')}">${PCT.esc(l.Action || '-')}</span></td>
              <td><code>${PCT.esc(l.Target_ID || l.Entity_ID || '-')}</code></td>
              <td style="font-size:11.5px;max-width:300px;word-break:break-word;">${PCT.esc(l.Details_JSON || l.Details || '-')}</td>
            </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--muted);">ยังไม่มีประวัติ</td></tr>'}
        </tbody>
      </table>`;
  }

  function inspectJob(idx) {
    const j = state.jobs[idx];
    if (!j) return;
    const f = j.forms || {};
    let photos = [];
    try { photos = JSON.parse(f.Photos_JSON || '[]'); } catch (e) {}
    let riskObj = {};
    try { riskObj = JSON.parse(f.Risk_Waiver_JSON || '{}'); } catch (e) {}
    const customRiskNote = f.Custom_Risk_Note || riskObj.customRiskNote || '';
    const privateFeedback = j.privateFeedback || f.Private_Feedback || '';

    const imgPreview = url => {
      if (!url) return '<span style="color:var(--muted);font-size:12px;">ไม่มีรูป</span>';
      if (url.startsWith('data:')) return `<img src="${url}" style="max-width:100%;max-height:200px;border-radius:8px;border:1px solid #CBD5E1;" />`;
      return `<a href="${PCT.esc(url)}" target="_blank" class="btn btn-outline btn-sm">🔗 เปิดดูไฟล์ใน Google Drive</a>`;
    };

    $('adm-modal-body').innerHTML = `
      <div class="adm-modal-top">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <h3 style="margin:0;">Order: ${PCT.esc(j.SO_Number)} (${PCT.esc(j.Job_ID)})</h3>
            <div style="font-size:12px;color:var(--muted);">ช่าง: ${PCT.esc(j.Tech_Name)} | รถ: ${PCT.esc(j.Plate_No)} | วันที่: ${PCT.esc(PCT.formatDateDMY(j.Service_Date))}</div>
          </div>
          ${jobStatusBadge(j.Review_Status)}
        </div>
        <button type="button" class="adm-close-btn" onclick="AdminApp.closeModal()">✕ ปิดหน้าต่าง</button>
      </div>

      ${String(j.Category || '').toLowerCase() === 'air' ? `
        <div style="background:#EFF6FF;border:1px solid #93C5FD;border-radius:10px;padding:10px 12px;margin-bottom:12px;display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;">
          <span>❄️ <strong>Old Unit from Cx:</strong> <span class="badge badge-blue">${PCT.esc(f.Old_Unit_Cx || j.Old_Unit_Cx || 'No have')}</span></span>
          ${f.Survey_Cx_Not_Home === 'ใช่' ? `<span>🏠 <strong>Satisfaction:</strong> <span class="badge badge-amber">CX not at home</span>${f.Survey_Not_Home_Note ? ` <span style="color:#78350F;">(${PCT.esc(f.Survey_Not_Home_Note)})</span>` : ''}</span>` : ''}
        </div>` : (f.Survey_Cx_Not_Home === 'ใช่' ? `<div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:8px 12px;margin-bottom:12px;font-size:12.5px;">🏠 <strong>แบบประเมิน:</strong> <span class="badge badge-amber">CX not at home</span>${f.Survey_Not_Home_Note ? ` — ${PCT.esc(f.Survey_Not_Home_Note)}` : ''}</div>` : '')}

      ${(j.Review_Status === 'QA_NOT_PASS' || j.QA_Result === 'Not Pass') ? `
        <div style="background:#FEF2F2;border:1.5px solid #EF4444;border-radius:10px;padding:10px 12px;margin-bottom:12px;">
          <div style="font-size:12px;font-weight:800;color:#991B1B;">❌ เคสไม่ผ่าน QA (Not Pass) — แสดงแจ้งเตือนบนหน้าช่างแล้ว</div>
          <div style="font-size:13px;color:#7F1D1D;margin-top:3px;">เหตุผล: ${PCT.esc(j.QA_Not_Pass_Reason || '-')}</div>
        </div>` : ''}

      ${(j.Review_Status === 'CANCELLED' || j.Review_Status === 'RESCHEDULED') ? `
        <div style="background:#FFF7ED;border:1.5px solid #FB923C;border-radius:10px;padding:10px 12px;margin-bottom:12px;">
          <div style="font-size:12px;font-weight:800;color:#9A3412;">${j.Review_Status === 'CANCELLED' ? '🚫 งานถูกยกเลิกหน้างาน (CANCELLED)' : '📅 งานขอเลื่อนนัด (RESCHEDULED)'}</div>
          <div style="font-size:13px;color:#7C2D12;margin-top:3px;">เหตุผล: ${PCT.esc(f.Cancel_Reason || customRiskNote || '-')}</div>
        </div>` : ''}

      ${String(j.Category || '').toLowerCase() === 'washer' ? `
        <div style="background:#EFF6FF;border:1px solid #93C5FD;border-radius:10px;padding:10px 12px;margin-bottom:12px;display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;">
          <span>⚡ <strong>Wire and plug in (WM):</strong> <span class="badge ${f.WM_Wire_Plug === 'Yes' ? 'badge-green' : 'badge-gray'}">${PCT.esc(f.WM_Wire_Plug || 'No')}</span></span>
          <span>💧 <strong>Water system (WM):</strong> <span class="badge ${f.WM_Water_System === 'Yes' ? 'badge-green' : 'badge-gray'}">${PCT.esc(f.WM_Water_System || 'No')}</span></span>
          <span>🔵 <strong>ท่อน้ำดี:</strong> <span class="badge ${f.WM_Inlet_Pipe === 'Yes' ? 'badge-green' : 'badge-gray'}">${f.WM_Inlet_Pipe === 'Yes' ? 'ใช้' : 'ไม่ใช้'}</span></span>
          <span>🚿 <strong>ท่อน้ำทิ้ง:</strong> <span class="badge ${f.WM_Drain_Pipe === 'Yes' ? 'badge-green' : 'badge-gray'}">${f.WM_Drain_Pipe === 'Yes' ? 'ใช้' : 'ไม่ใช้'}</span></span>
        </div>` : ''}

      ${privateFeedback ? `
        <div style="background:#F5F3FF;border:1.5px solid #C4B5FD;border-radius:10px;padding:12px;margin-bottom:12px;">
          <div style="font-size:12px;font-weight:800;color:#5B21B6;margin-bottom:4px;">🔒 หมายเหตุปรับปรุงลับจากลูกค้า (Private Feedback — ช่างมองไม่เห็น)</div>
          <div style="font-size:13.5px;color:#1E1B4B;white-space:pre-line;">${PCT.esc(typeof privateFeedback === 'string' ? privateFeedback : (privateFeedback.privateNote || JSON.stringify(privateFeedback)))}</div>
        </div>` : ''}

      ${customRiskNote ? `
        <div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:10px 12px;margin-bottom:12px;">
          <div style="font-size:12px;font-weight:700;color:#991B1B;">⚠️ หมายเหตุความเสี่ยงอื่นๆ ที่แจ้งลูกค้าก่อนติดตั้ง:</div>
          <div style="font-size:13px;color:#7F1D1D;margin-top:3px;">${PCT.esc(customRiskNote)}</div>
        </div>` : ''}

      ${j.Edit_Code && PCT.isManager() ? `
      <div style="background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:10px;padding:10px 14px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div>
          <div style="font-size:11px;font-weight:700;color:#92400E;">🔑 รหัสสุ่มสำหรับปลดล็อกแก้ไขเคสนี้ (เฉพาะ Manager)</div>
          <div style="font-size:20px;font-weight:900;letter-spacing:4px;color:#B45309;" id="adm-edit-code-val">${PCT.esc(j.Edit_Code)}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-warning btn-sm" onclick="AdminApp.copyEditCode('${PCT.esc(j.Edit_Code)}')">📋 คัดลอก</button>
          <button class="btn btn-ghost btn-sm" onclick="AdminApp.regenEditCode('${PCT.esc(j.Job_ID)}')">🔄 สุ่มใหม่</button>
        </div>
      </div>` : ''}

      <div style="background:#F8FAFC;border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:12px;">
        <div style="font-weight:700;font-size:13px;margin-bottom:8px;">ข้อมูลลูกค้าสำหรับออกใบกำกับภาษี (WB5)</div>
        <div class="form-grid">
          <div class="field"><label>ชื่อลูกค้า / นิติบุคคล</label><input id="rev-cname" class="input" value="${PCT.esc(j.Customer_Name || '')}" /></div>
          <div class="field"><label>เบอร์โทร</label><input id="rev-cphone" class="input" value="${PCT.esc(PCT.fmtPhone(j.Customer_Phone) || '')}" /></div>
          <div class="field"><label>เลขประจำตัวผู้เสียภาษี (13 หลัก)</label><input id="rev-ctax" class="input" value="${PCT.esc(j.Customer_Tax_ID || '')}" /></div>
          <div class="field"><label>สาขา</label><input id="rev-cbranch" class="input" value="${PCT.esc(j.Customer_Branch || 'สำนักงานใหญ่')}" /></div>
        </div>
        <div class="field"><label>ที่อยู่</label><input id="rev-caddr" class="input" value="${PCT.esc(j.Customer_Address || '')}" /></div>
      </div>

      <div class="table-wrap" style="margin-bottom:12px;">
        <div style="font-weight:700;font-size:12.5px;margin-bottom:6px;color:#0F4C81;">🧾 รายการที่คิดเงินลูกค้า (Customer Billing — Step 3)</div>
        <table class="data-table">
          <thead><tr><th>รายการ</th><th class="num">จำนวน</th><th class="num">ราคา/หน่วย</th><th class="num">รวม (฿)</th><th>สต็อก</th></tr></thead>
          <tbody>
            ${(j.items || []).map(it => `
              <tr>
                <td>${PCT.esc(it.Item_Name)}${Number(it.Item_Discount_Pct || 0) > 0 ? ` <span class="badge badge-green">ลด ${it.Item_Discount_Pct}%</span>` : ''} <span style="font-size:11px;color:var(--muted);">(${PCT.esc(it.Stock_SKU || it.Item_ID)})</span></td>
                <td class="num">${it.Qty} ${PCT.esc(it.Unit)}</td>
                <td class="num">${PCT.fmtMoney(it.Locked_Unit_Price)}</td>
                <td class="num">${PCT.fmtMoney(it.Line_Total)}</td>
                <td>${it.Stock_Deducted === 'VIA_ACTUAL_USAGE' ? '<span class="badge badge-blue">ตัดตามยอดยืนยันใช้จริง</span>' : (it.Stock_Deducted === 'TRUE' ? '<span class="badge badge-green">ตัดแล้ว</span>' : '<span class="badge badge-gray">บริการ</span>')}</td>
              </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--muted);">ไม่มีค่าใช้จ่ายส่วนเกิน (0.00 บาท)</td></tr>'}
          </tbody>
        </table>
      </div>

      ${(j.materialUsage && j.materialUsage.length) ? `
      <div class="table-wrap" style="margin-bottom:12px;background:#F0FDF4;border:1px solid #86EFAC;border-radius:10px;padding:10px;">
        <div style="font-weight:800;font-size:12.5px;margin-bottom:6px;color:#065F46;">📦 รายการอุปกรณ์หลัก (≥200฿) และวัสดุเบิกยกม้วนที่ช่างยืนยันใช้จริงหลังจบงาน (ตัดสต็อกรถ ${PCT.esc(j.Plate_No)})</div>
        <table class="data-table">
          <thead><tr><th>SKU</th><th>อุปกรณ์ / วัสดุ</th><th class="num">ในเซ็ตฟรี</th><th class="num">คิดเงินเพิ่ม</th><th class="num">ใช้จริงรวม (ตัดสต็อก)</th><th class="num">ต้นทุนจริง (฿)</th></tr></thead>
          <tbody>
            ${j.materialUsage.map(u => `
              <tr>
                <td><code>${PCT.esc(u.Stock_SKU)}</code></td>
                <td><strong>${PCT.esc(u.Item_Name)}</strong></td>
                <td class="num">${u.Free_Package_Qty || 0} ${PCT.esc(u.Unit || '')}</td>
                <td class="num">${u.Billed_Extra_Qty || 0} ${PCT.esc(u.Unit || '')}</td>
                <td class="num"><strong style="color:#065F46;">${u.Actual_Used_Qty || 0} ${PCT.esc(u.Unit || '')}</strong></td>
                <td class="num">฿${PCT.fmtMoney(u.Total_Cost || 0)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>` : ''}

      <div class="grid-equal" style="margin-bottom:14px;">
        <div style="border:1px solid var(--border);border-radius:10px;padding:10px;">
          <div style="font-weight:700;font-size:12px;margin-bottom:6px;">💳 หลักฐานสลิปโอนเงิน</div>
          ${imgPreview(j.Slip_Drive_URL)}
        </div>
        <div style="border:1px solid var(--border);border-radius:10px;padding:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            <div style="font-weight:700;font-size:12px;">📂 หลักฐานปิดงาน (${photos.length} ไฟล์)</div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" id="btn-regen-svc-img" class="btn btn-outline btn-sm" style="padding:3px 8px;font-size:11px;background:#EFF6FF;border-color:#93C5FD;color:#0F4C81;" onclick="AdminApp.regenerateJobServiceChargeImg(${idx})" title="วาดรูปใบสรุปราคาใหม่ตามยอดปัจจุบัน ฿${PCT.fmtMoney(j.Grand_Total || 0)} แล้วบันทึกลงเคส">🔄 อัปเดตรูปใบสรุปราคา (฿${PCT.fmtMoney(j.Grand_Total || 0)})</button>
              <button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px;font-size:11px;background:#F0FDF4;border-color:#86EFAC;color:#065F46;" onclick="AdminApp.triggerAdminUploadJobMedia(${idx}, 'CLEANING_VIDEO', 'Video of cleaning the room', 'video/*,image/*')">🎥 แนบ/เปลี่ยนวิดีโอทำความสะอาด</button>
            </div>
          </div>
          <div style="font-size:12px;line-height:1.6;">
            ${photos.map(ph => ph.url ? `<div>• <a href="${PCT.esc(ph.url)}" target="_blank">${PCT.esc(ph.label || ph.tag)}</a></div>` : '').join('')}
            ${f.Survey_Photo_URL ? `<div>• <a href="${PCT.esc(f.Survey_Photo_URL)}" target="_blank">⭐ รูปใบประเมินความพึงพอใจ</a></div>` : ''}
            ${j.Drive_Folder_URL ? `<a href="${PCT.esc(j.Drive_Folder_URL)}" target="_blank" class="btn btn-outline btn-sm" style="margin-top:8px;">📁 เปิดโฟลเดอร์ Drive</a>` : ''}
          </div>
        </div>
      </div>

      ${buildFeishuQaPanelHtml(idx, j, f, photos, customRiskNote)}

      <div style="display:flex;flex-direction:column;gap:12px;border-top:2px solid var(--border);padding-top:14px;margin-top:8px;">
        <!-- ZONE 1: QA & CUSTOMER ACTIONS (Primary daily workflow) -->
        <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:12px;padding:12px 14px;">
          <div style="font-size:11.5px;font-weight:800;color:#475569;margin-bottom:8px;">1. ตรวจสอบ QA และข้อมูลลูกค้า</div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button class="btn btn-primary" onclick="AdminApp.openQuotationFromJob(${idx})">📝 แก้ไขใบเสนอราคา / เซฟใบใหม่</button>
              <button class="btn btn-outline" onclick="AdminApp.downloadJobQuotation(${idx})">📥 ดาวน์โหลด PNG เดิม</button>
              ${j.Review_Status !== 'VOID' && (j.Review_Status !== 'INVOICED' || PCT.isManager()) ? `
                <button class="btn btn-outline" onclick="AdminApp.saveJobCustomerDraft(${idx})">💾 บันทึกข้อมูลลูกค้า</button>
              ` : ''}
            </div>
            <div style="display:flex;gap:12px;flex-wrap:wrap;">
              ${j.Review_Status === 'PENDING_REVIEW' || j.Review_Status === 'QA_NOT_PASS' ? `
                <button class="btn btn-primary" onclick="AdminApp.confirmJobQa(${idx})">✅ ยืนยันเคสถูกต้อง (QA Pass)</button>
              ` : ''}
              ${j.Review_Status !== 'VOID' && j.Review_Status !== 'CANCELLED' && j.Review_Status !== 'RESCHEDULED' ? `
                <button class="btn btn-warning" style="background:#EA580C;color:#fff;" onclick="AdminApp.markJobQaNotPass(${idx})">⚠️ ไม่ผ่าน QA (Not Pass)</button>
              ` : ''}
            </div>
          </div>
        </div>

        <!-- ZONE 2: BILLING & EDITING -->
        <div style="background:#F0FDF4;border:1px solid #BBF7D0;border-radius:12px;padding:12px 14px;">
          <div style="font-size:11.5px;font-weight:800;color:#166534;margin-bottom:8px;">2. ออกเอกสารบัญชี & แก้ไขใบงาน</div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              ${j.Review_Status !== 'VOID' && !j.Linked_Doc_No ? `
                <button id="btn-issue-re" class="btn btn-outline" style="background:#fff;" onclick="AdminApp.convertJobToDoc(${idx}, 'RECEIPT')">🧾 ออกใบเสร็จ (RE)</button>
                <button id="btn-issue-inv" class="btn btn-success" onclick="AdminApp.convertJobToDoc(${idx}, 'TAX_INVOICE')">📄 ออกใบกำกับภาษี (INV)</button>
              ` : (j.Linked_Doc_No
                ? `<span style="font-size:12px;color:#065F46;font-weight:700;align-self:center;">✅ ออกเอกสารแล้ว: <code>${PCT.esc(j.Linked_Doc_No)}</code></span>
                   <button class="btn btn-outline btn-sm" style="background:#fff;" onclick="AdminApp.openLinkedDocFromJob('${PCT.esc(j.Linked_Doc_No)}')">🔎 เปิดดู / แก้ไขบิลเดิม</button>`
                : '<span style="font-size:12px;color:#475569;align-self:center;">ใบงานถูกยกเลิก (VOID)</span>')}
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              ${(PCT.isManager() || (j.Review_Status !== 'INVOICED' && j.Review_Status !== 'VOID'))
                ? `<button class="btn btn-warning" onclick="AdminApp.openAdminEditJobModal(${idx})">✏️ แก้ไขใบงาน / รายการ / สต็อก</button>`
                : ''}
            </div>
          </div>
        </div>

        <!-- ZONE 3: DANGER ZONE (Isolated at bottom so it can never be misclicked) -->
        <div style="background:#FEF2F2;border:1.5px dashed #FCA5A5;border-radius:12px;padding:10px 14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div style="font-size:11.5px;font-weight:800;color:#991B1B;">⚠️ โซนจัดการยกเลิก / ลบใบงาน (Danger Zone)</div>
          <div style="display:flex;gap:14px;flex-wrap:wrap;">
            ${PCT.isManager() ? (j.Review_Status !== 'VOID'
              ? `<button class="btn btn-danger btn-sm" onclick="AdminApp.voidJob('${PCT.esc(j.Job_ID)}')">❌ ยกเลิกใบงาน (VOID)</button>`
              : `<button class="btn btn-success btn-sm" onclick="AdminApp.restoreVoidJob('${PCT.esc(j.Job_ID)}')">♻️ กู้คืนใบงาน</button>
                 <button class="btn btn-outline btn-sm" style="background:#fff;" onclick="AdminApp.openAdminCreateJobModal(${idx})">📋 คัดลอกสร้าง Order ใหม่</button>`)
              : ''}
            <button class="btn btn-danger btn-sm" style="background:#7F1D1D;" onclick="AdminApp.deleteJob('${PCT.esc(j.Job_ID)}','${PCT.esc(j.SO_Number)}')">🗑️ ลบ Order ถาวร</button>
          </div>
        </div>
      </div>`;
    $('adm-modal').classList.remove('hidden');
  }

  async function voidJob(jobId) {
    const reason = prompt('ระบุเหตุผลการยกเลิกใบงาน (ระบบจะคืนสต็อกให้รถอัตโนมัติ):');
    if (!reason) return;
    const res = await PCT.api('reviewJob', { jobId, status: 'VOID', reason });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    PCT.toast('ยกเลิกใบงานและคืนสต็อกรถแล้ว (หากกดผิดสามารถกดกู้คืนได้ในสถานะ VOID)', 'success');
    loadJobs();
  }

  async function restoreVoidJob(jobId) {
    if (!confirm(`ยืนยันกู้คืนใบงาน ${jobId} กลับมาเป็น PENDING_REVIEW และตัดสต็อกรถคืนตามรายการเดิม?`)) return;
    const res = await PCT.api('restoreVoidJob', { jobId });
    if (!res.ok) return PCT.toast(res.error || 'กู้คืนไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast('กู้คืนใบงานและตัดสต็อกรถเรียบร้อยแล้ว!', 'success');
    loadJobs();
  }

  /* ---- ADMIN & MANAGER FULL EDIT JOB MODAL (v3.7 — Auto Stock Reconciliation) ---- */
  function openAdminEditJobModal(idx) {
    const j = state.jobs[idx];
    if (!j) return;
    const isMgr = PCT.isManager();
    if (!isMgr && (j.Review_Status === 'INVOICED' || j.Review_Status === 'VOID')) {
      return PCT.toast('ใบงานที่ออกบิลแล้วหรือยกเลิกแล้ว แก้ไขได้เฉพาะ Manager เท่านั้น', 'error');
    }

    state.editJobIdx = idx;
    state.editJobItems = (j.items || []).map(it => ({
      itemId: String(it.Item_ID || 'CUSTOM'),
      isCustom: String(it.Item_ID || '') === 'CUSTOM',
      name: String(it.Item_Name || ''),
      qty: Number(it.Qty || 1),
      unit: String(it.Unit || 'ชิ้น'),
      unitPrice: Number(it.Locked_Unit_Price || 0),
      itemDiscountPct: Number(it.Item_Discount_Pct || 0),
      stockSku: String(it.Stock_SKU || '')
    }));

    state.editJobMaterials = (j.materialUsage || []).map(u => ({
      stockSku: String(u.Stock_SKU || ''),
      itemName: String(u.Item_Name || u.Stock_SKU || ''),
      unit: String(u.Unit || 'ชิ้น'),
      freePkgQty: Number(u.Free_Package_Qty || 0),
      billedQty: Number(u.Billed_Extra_Qty || 0),
      actualQty: Number(u.Actual_Used_Qty || 0)
    }));

    const plates = (state.boot.vehicles || []).map(v => `<option value="${PCT.esc(v.Plate_No)}" ${j.Plate_No === v.Plate_No ? 'selected' : ''}>${PCT.esc(v.Plate_No)}</option>`).join('');
    const catOpts = (state.boot.catalog || []).map(c => `<option value="${PCT.esc(c.id)}">[${PCT.esc(c.category)}] ${PCT.esc(c.nameTh)} (฿${PCT.fmtMoney(c.price || 0)}/${PCT.esc(c.unit)})</option>`).join('');
    const rules = PCT.CONFIRMABLE_STOCK_RULES || {};
    const matSkuOpts = Object.keys(rules).map(sku => `<option value="${PCT.esc(sku)}">${PCT.esc(sku)} — ${PCT.esc(rules[sku].labelTh)} (${PCT.esc(rules[sku].vanUnit)})</option>`).join('');

    $('adm-modal-body').innerHTML = `
      <div class="adm-modal-top">
        <div>
          <h3 style="margin:0;">✏️ แก้ไขใบงาน ${PCT.esc(j.SO_Number)} (${PCT.esc(j.Job_ID)})</h3>
          <div style="font-size:12px;color:var(--muted);">ระบบจะคำนวณยอดเงินใหม่ และปรับคืน/ตัดสต็อกรถให้อัตโนมัติทันทีที่บันทึก</div>
        </div>
        <button type="button" class="adm-close-btn" onclick="AdminApp.closeModal()">✕ ปิด</button>
      </div>

      <div class="form-grid">
        <div class="field">
          <label>เลข Order (SO 18 หลัก) *</label>
          <input id="ej-so" class="input" value="${PCT.esc(j.SO_Number || '')}" style="text-transform:uppercase;font-weight:700;" />
        </div>
        <div class="field">
          <label>วันที่ให้บริการ *</label>
          <input id="ej-date" type="date" class="input" value="${PCT.esc(normIsoDate(j.Service_Date) || PCT.todayStr())}" />
        </div>
        <div class="field">
          <label>ทะเบียนรถ (หากเปลี่ยนคัน ระบบจะคืนสต็อกคันเดิมและตัดคันใหม่ให้อัตโนมัติ)</label>
          <select id="ej-plate" class="input">${plates}</select>
        </div>
        <div class="field">
          <label>หมวดสินค้า</label>
          <select id="ej-cat" class="input">
            ${['air','washer','fridge','tv','vacuum','oow'].map(c => `<option value="${c}" ${String(j.Category || 'air').toLowerCase() === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>ชื่อช่างผู้ปฏิบัติงาน</label><input id="ej-tech" class="input" value="${PCT.esc(j.Tech_Name || '')}" /></div>
        <div class="field">
          <label>วิธีชำระเงิน</label>
          <select id="ej-pay" class="input">
            <option value="TRANSFER" ${j.Payment_Method === 'TRANSFER' ? 'selected' : ''}>โอนเงิน QR K SHOP (TRANSFER)</option>
            <option value="CASH" ${j.Payment_Method === 'CASH' ? 'selected' : ''}>เงินสด (CASH)</option>
            <option value="NONE" ${j.Payment_Method === 'NONE' ? 'selected' : ''}>ไม่มีค่าใช้จ่าย (NONE)</option>
          </select>
        </div>
      </div>

      <div style="background:#F8FAFC;border:1px solid var(--border);border-radius:10px;padding:12px;margin:8px 0 12px;">
        <div style="font-weight:700;font-size:13px;margin-bottom:8px;color:var(--primary);">👤 ข้อมูลลูกค้า & ที่อยู่ใบกำกับภาษี</div>
        <div class="form-grid">
          <div class="field"><label>ชื่อลูกค้า / นิติบุคคล *</label><input id="ej-cname" class="input" value="${PCT.esc(j.Customer_Name || '')}" /></div>
          <div class="field"><label>เบอร์โทรลูกค้า</label><input id="ej-cphone" class="input" value="${PCT.esc(PCT.fmtPhone(j.Customer_Phone) || '')}" /></div>
          <div class="field"><label>เลขประจำตัวผู้เสียภาษี (13 หลัก)</label><input id="ej-ctax" class="input" maxlength="13" value="${PCT.esc(String(j.Customer_Tax_ID || '').replace(/^'+/, ''))}" /></div>
          <div class="field"><label>สาขา</label><input id="ej-cbranch" class="input" value="${PCT.esc(j.Customer_Branch || 'สำนักงานใหญ่')}" /></div>
        </div>
        <div class="field" style="margin-bottom:0;"><label>ที่อยู่</label><input id="ej-caddr" class="input" value="${PCT.esc(j.Customer_Address || '')}" /></div>
      </div>

      <div style="border:1px solid #BAE6FD;background:#F0F9FF;border-radius:10px;padding:12px;margin-bottom:12px;">
        <div style="font-weight:800;font-size:13px;color:#0F4C81;margin-bottom:8px;">🧾 รายการอุปกรณ์/บริการที่คิดเงินลูกค้า (Customer Billing)</div>
        <div class="toolbar">
          <select id="ej-pick-cat" class="input" style="flex:1;"><option value="">-- เลือกเพิ่มรายการจาก Catalog (WB1) --</option>${catOpts}</select>
          <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.addEditJobCatalogItem()">➕ เพิ่มจากราคากลาง</button>
          <button type="button" class="btn btn-ghost btn-sm" style="background:#fff;" onclick="AdminApp.addEditJobCustomItem()">➕ เพิ่มรายการพิมพ์เอง</button>
        </div>
        <div id="ej-items-wrap"></div>
        <div class="form-grid" style="margin-top:8px;">
          <div class="field"><label>ส่วนลดท้ายบิล (บาท)</label><input id="ej-disc" type="number" min="0" step="0.01" class="input" value="${Number(j.Discount_Amount || 0)}" oninput="AdminApp.renderEditJobTotals()" /></div>
          <div class="field"><label>หมายเหตุส่วนลด / เงื่อนไข</label><input id="ej-disc-note" class="input" value="${PCT.esc(j.Discount_Note || '')}" /></div>
        </div>
        <div id="ej-totals-preview" style="text-align:right;font-size:13px;font-weight:700;color:#0F4C81;"></div>
      </div>

      <div style="border:1px solid #86EFAC;background:#F0FDF4;border-radius:10px;padding:12px;margin-bottom:14px;">
        <div style="font-weight:800;font-size:13px;color:#065F46;margin-bottom:6px;">📦 ยอดวัสดุใช้จริงสำหรับตัดสต็อกรถ (ในเซ็ตฟรี + ส่วนเกินคิดเงิน)</div>
        <div class="toolbar">
          <select id="ej-pick-mat" class="input" style="flex:1;"><option value="">-- เพิ่มวัสดุตัดสต็อกรถ (SKU) --</option>${matSkuOpts}</select>
          <button type="button" class="btn btn-outline btn-sm" style="background:#fff;" onclick="AdminApp.addEditJobMaterial()">➕ เพิ่มวัสดุตัดสต็อก</button>
        </div>
        <div id="ej-mats-wrap"></div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button type="button" class="btn btn-primary" onclick="AdminApp.submitAdminEditJob()">💾 บันทึกการแก้ไขใบงาน & ปรับสต็อกอัตโนมัติ</button>
      </div>`;
    renderEditJobItems();
    renderEditJobMaterials();
    $('adm-modal').classList.remove('hidden');
  }

  function renderEditJobItems() {
    const wrap = $('ej-items-wrap');
    if (!wrap) return;
    if (!state.editJobItems.length) {
      wrap.innerHTML = '<div style="padding:8px;text-align:center;color:var(--muted);font-size:12px;background:#fff;border-radius:8px;">ไม่มีรายการคิดเงินเพิ่ม (0.00 บาท)</div>';
      renderEditJobTotals();
      return;
    }
    wrap.innerHTML = `
      <div class="table-wrap" style="background:#fff;border-radius:8px;border:1px solid #E2E8F0;">
        <table class="data-table">
          <thead><tr><th>รายการ</th><th style="width:82px;">จำนวน</th><th style="width:74px;">หน่วย</th><th style="width:105px;">ราคา/หน่วย</th><th style="width:76px;">ลด (%)</th><th class="num">รวม</th><th></th></tr></thead>
          <tbody>
            ${state.editJobItems.map((it, i) => {
              const gross = PCT.round2(Number(it.qty || 0) * Number(it.unitPrice || 0));
              const disc = PCT.round2(gross * (Number(it.itemDiscountPct || 0) / 100));
              const net = PCT.round2(Math.max(0, gross - disc));
              return `
                <tr>
                  <td><input class="input" style="width:100%;min-width:150px;" value="${PCT.esc(it.name)}" oninput="AdminApp.setEditJobItemField(${i},'name',this.value)" /></td>
                  <td><input type="number" step="0.5" min="0" class="input" style="width:76px;" value="${it.qty}" oninput="AdminApp.setEditJobItemField(${i},'qty',Number(this.value))" /></td>
                  <td><input class="input" style="width:68px;" value="${PCT.esc(it.unit)}" oninput="AdminApp.setEditJobItemField(${i},'unit',this.value)" /></td>
                  <td><input type="number" step="0.01" min="0" class="input" style="width:98px;" value="${it.unitPrice}" oninput="AdminApp.setEditJobItemField(${i},'unitPrice',Number(this.value))" /></td>
                  <td><input type="number" step="1" min="0" max="100" class="input" style="width:68px;" value="${it.itemDiscountPct || 0}" oninput="AdminApp.setEditJobItemField(${i},'itemDiscountPct',Number(this.value))" /></td>
                  <td class="num"><strong id="ej-line-net-${i}">฿${PCT.fmtMoney(net)}</strong></td>
                  <td><button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="AdminApp.removeEditJobItem(${i})">✕</button></td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
    renderEditJobTotals();
  }

  function renderEditJobTotals() {
    const el = $('ej-totals-preview');
    if (!el) return;
    const sub = PCT.round2(state.editJobItems.reduce((s, it) => {
      const gross = PCT.round2(Number(it.qty || 0) * Number(it.unitPrice || 0));
      const disc = PCT.round2(gross * (Number(it.itemDiscountPct || 0) / 100));
      return s + Math.max(0, gross - disc);
    }, 0));
    const extraDisc = Math.min(sub, Math.max(0, Number(($('ej-disc') && $('ej-disc').value) || 0)));
    const beforeVat = PCT.round2(sub - extraDisc);
    const vat = PCT.round2(beforeVat * 0.07);
    const grand = PCT.round2(beforeVat + vat);
    el.innerHTML = `รวมก่อนลด: ฿${PCT.fmtMoney(sub)} | หลังหักส่วนลด: ฿${PCT.fmtMoney(beforeVat)} | VAT 7%: ฿${PCT.fmtMoney(vat)} | <span style="font-size:15px;color:#059669;">สุทธิ: ฿${PCT.fmtMoney(grand)}</span>`;
  }

  function setEditJobItemField(i, k, v) {
    if (!state.editJobItems[i]) return;
    state.editJobItems[i][k] = v;
    const it = state.editJobItems[i];
    const gross = PCT.round2(Number(it.qty || 0) * Number(it.unitPrice || 0));
    const disc = PCT.round2(gross * (Number(it.itemDiscountPct || 0) / 100));
    const netEl = $('ej-line-net-' + i);
    if (netEl) netEl.textContent = '฿' + PCT.fmtMoney(Math.max(0, gross - disc));
    renderEditJobTotals();
  }

  function renderEditJobMaterials() {
    const wrap = $('ej-mats-wrap');
    if (!wrap) return;
    if (!state.editJobMaterials.length) {
      wrap.innerHTML = '<div style="padding:8px;text-align:center;color:var(--muted);font-size:12px;background:#fff;border-radius:8px;">ไม่ได้ระบุตารางวัสดุยืนยันหลังจบงาน (ระบบจะตัดสต็อกตาม SKU ของรายการคิดเงินอัตโนมัติ)</div>';
      return;
    }
    wrap.innerHTML = `
      <div class="table-wrap" style="background:#fff;border-radius:8px;border:1px solid #BBF7D0;">
        <table class="data-table">
          <thead><tr><th>SKU</th><th>ชื่อวัสดุ</th><th style="width:95px;">ในเซ็ตฟรี</th><th style="width:95px;">คิดเงินเพิ่ม</th><th style="width:105px;">ใช้จริงรวม (ตัดรถ)</th><th></th></tr></thead>
          <tbody>
            ${state.editJobMaterials.map((m, i) => `
              <tr>
                <td><code>${PCT.esc(m.stockSku)}</code></td>
                <td>${PCT.esc(m.itemName)} <span style="color:var(--muted);font-size:11px;">(${PCT.esc(m.unit)})</span></td>
                <td><input type="number" step="0.5" min="0" class="input" style="width:86px;" value="${m.freePkgQty}" oninput="AdminApp.setEditJobMatField(${i},'freePkgQty',Number(this.value))" /></td>
                <td><input type="number" step="0.5" min="0" class="input" style="width:86px;" value="${m.billedQty}" oninput="AdminApp.setEditJobMatField(${i},'billedQty',Number(this.value))" /></td>
                <td><input type="number" step="0.5" min="0" id="ej-mat-act-${i}" class="input" style="width:92px;font-weight:800;background:#ECFDF5;" value="${m.actualQty}" oninput="AdminApp.setEditJobMatField(${i},'actualQty',Number(this.value))" /></td>
                <td><button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="AdminApp.removeEditJobMat(${i})">✕</button></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function setEditJobMatField(i, k, v) {
    const m = state.editJobMaterials[i];
    if (!m) return;
    m[k] = Math.max(0, Number(v || 0));
    if (k === 'freePkgQty' || k === 'billedQty') {
      m.actualQty = PCT.round2(Number(m.freePkgQty || 0) + Number(m.billedQty || 0));
      if ($('ej-mat-act-' + i)) $('ej-mat-act-' + i).value = m.actualQty;
    }
  }

  async function buildAndUploadServiceChargeForJobData(meta) {
    if (!PCT.buildServiceChargeSummaryDataUrl) return '';
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    const vatRate = Number(meta.vatRate != null ? meta.vatRate : (comp.vatRate || 7));
    const lines = (meta.items || []).map(it => {
      const qty = Number(it.qty != null ? it.qty : (it.Qty || 0));
      const unitPrice = Number(it.unitPrice != null ? it.unitPrice : (it.Locked_Unit_Price || 0));
      const discPct = Number(it.itemDiscountPct != null ? it.itemDiscountPct : (it.Item_Discount_Pct || it.discountPct || 0));
      const gross = PCT.round2(qty * unitPrice);
      const discAmt = PCT.round2(gross * (discPct / 100));
      const lineTotal = it.lineTotal != null ? Number(it.lineTotal) : (it.Line_Total != null ? Number(it.Line_Total) : PCT.round2(Math.max(0, gross - discAmt)));
      return {
        name: it.name || it.Item_Name || '',
        qty,
        unit: it.unit || it.Unit || 'ชิ้น',
        unitPrice,
        itemDiscountPct: discPct,
        lineTotal
      };
    }).filter(x => x.name && x.qty > 0);

    const subtotal = PCT.round2(lines.reduce((s, x) => s + x.lineTotal, 0));
    const discount = PCT.round2(Math.min(subtotal, Math.max(0, Number(meta.extraDiscount || 0))));
    const beforeVat = PCT.round2(Math.max(0, subtotal - discount));
    const vat = PCT.round2(beforeVat * (vatRate / 100));
    const grandTotal = PCT.round2(beforeVat + vat);

    const dataUrl = PCT.buildServiceChargeSummaryDataUrl({
      soNumber: meta.soNumber || meta.jobId || '-',
      serviceDate: meta.serviceDate || PCT.todayStr(),
      customerName: meta.customerName || '-',
      customerPhone: meta.customerPhone || '',
      note: meta.discountNote || '',
      lines,
      subtotal,
      discount,
      beforeVat,
      vatRate,
      vat,
      grandTotal
    }, comp);

    const up = await PCT.uploadMediaList([{
      tag: 'SERVICE_CHARGE_IMG',
      label: 'Service Charge Form',
      type: 'image',
      fileName: `ServiceCharge_${String(meta.soNumber || meta.jobId || 'JOB').replace(/[^\w-]/g, '')}.png`,
      dataUrl
    }], {
      soNumber: meta.soNumber || meta.jobId || 'JOB',
      serviceDate: meta.serviceDate || PCT.todayStr()
    });
    if (up && up.ok && up.results && up.results.SERVICE_CHARGE_IMG) {
      return up.results.SERVICE_CHARGE_IMG.url || '';
    }
    return '';
  }

  async function regenerateJobServiceChargeImg(idx) {
    const j = state.jobs[idx];
    if (!j) return;
    const btn = $('btn-regen-svc-img');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังสร้างรูปใหม่...'; }
    try {
      const url = await buildAndUploadServiceChargeForJobData({
        jobId: j.Job_ID,
        soNumber: j.SO_Number,
        serviceDate: normIsoDate(j.Service_Date) || PCT.todayStr(),
        customerName: j.Customer_Name,
        customerPhone: j.Customer_Phone,
        extraDiscount: Number(j.Discount_Amount || 0),
        discountNote: j.Discount_Note || '',
        vatRate: Number(j.VAT_Rate != null ? j.VAT_Rate : 7),
        items: j.items || []
      });
      if (!url) {
        PCT.toast('อัปโหลดรูปใบสรุปราคาขึ้น Google Drive ไม่สำเร็จ', 'error');
        return;
      }
      await persistJobMediaTagReplacement(j, 'SERVICE_CHARGE_IMG', 'Service Charge Form', url, 'image');
      PCT.toast(`✅ อัปเดตรูปใบสรุปราคาในเคส ${j.SO_Number} (ยอด ฿${PCT.fmtMoney(j.Grand_Total || 0)}) เรียบร้อยแล้ว!`, 'success');
      inspectJob(idx);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = `🔄 อัปเดตรูปใบสรุปราคา (฿${PCT.fmtMoney(j.Grand_Total || 0)})`; }
    }
  }

  function triggerAdminUploadJobMedia(jobIdx, tag, label, acceptStr) {
    const j = state.jobs[jobIdx];
    if (!j) return;
    let inp = document.getElementById('adm-hidden-media-picker');
    if (!inp) {
      inp = document.createElement('input');
      inp.type = 'file';
      inp.id = 'adm-hidden-media-picker';
      inp.style.display = 'none';
      document.body.appendChild(inp);
    }
    inp.value = '';
    inp.accept = acceptStr || 'image/*,video/*';
    inp.onchange = async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const isVid = String(file.type || '').startsWith('video/') || /\.(mp4|mov|webm|m4v|3gp)$/i.test(file.name || '');
      const sizeMB = PCT.round2(file.size / (1024 * 1024));
      if (sizeMB > 35) {
        return PCT.toast(`ไฟล์ขนาด ${sizeMB} MB ใหญ่เกินลิมิต 35 MB กรุณาใช้คลิปสั้นลง`, 'error');
      }
      PCT.toast(`⏳ กำลังอัปโหลด ${isVid ? 'วิดีโอ' : 'รูปภาพ'} (${sizeMB} MB) เข้าเคส ${j.SO_Number}...`, 'info');
      try {
        let dataUrl = '';
        let ext = ((file.name && file.name.includes('.')) ? file.name.split('.').pop() : (isVid ? 'mp4' : 'jpg')).toLowerCase();
        if (!isVid && String(file.type || '').startsWith('image/')) {
          dataUrl = await PCT.compressImageFile(file, 1300, 0.82, { watermarkTimestamp: false });
          ext = 'jpg';
        } else {
          dataUrl = await new Promise((resolve, reject) => {
            const rd = new FileReader();
            rd.onload = e => resolve(String(e.target.result || ''));
            rd.onerror = () => reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
            rd.readAsDataURL(file);
          });
        }
        const up = await PCT.uploadMediaList([{
          tag,
          label: label || tag,
          type: isVid ? 'video' : 'image',
          ext,
          fileName: `${tag}_${String(j.SO_Number || j.Job_ID).replace(/[^\w-]/g, '')}.${ext}`,
          dataUrl
        }], {
          soNumber: j.SO_Number || j.Job_ID,
          serviceDate: normIsoDate(j.Service_Date) || PCT.todayStr()
        });
        if (!up || !up.ok || !up.results || !up.results[tag]) {
          return PCT.toast('อัปโหลดไฟล์ไม่สำเร็จ: ' + ((up && up.error) || 'Network error'), 'error');
        }
        const mediaUrl = up.results[tag].url;
        await persistJobMediaTagReplacement(j, tag, label || tag, mediaUrl, isVid ? 'video' : 'image');
        PCT.toast(`✅ แนบ${isVid ? 'วิดีโอ (ลิงก์สาธารณะพร้อมวาง Feishu)' : 'รูปภาพ'} ในช่อง "${label || tag}" เรียบร้อยแล้ว!`, 'success');
        inspectJob(jobIdx);
      } catch (err) {
        PCT.toast('เกิดข้อผิดพลาด: ' + ((err && err.message) || err), 'error');
      }
    };
    inp.click();
  }

  async function submitAdminEditJob() {
    const j = state.jobs[state.editJobIdx];
    if (!j) return;
    const check = PCT.validateOrderNumber($('ej-so').value, state.boot && state.boot.company);
    if (!check.valid) {
      return PCT.toast(`เลข Order ต้องขึ้นต้นด้วย ${check.rule.prefixes.join('/')} และครบ ${check.rule.length} หลัก`, 'error');
    }
    const cname = $('ej-cname').value.trim();
    if (!cname) return PCT.toast('กรุณากรอกชื่อลูกค้า', 'error');

    const cleanItems = state.editJobItems.filter(it => it.name && Number(it.qty) > 0);
    const svcDate = $('ej-date').value || PCT.todayStr();
    const cphone = PCT.fmtPhone($('ej-cphone').value.trim());
    const extraDisc = Number($('ej-disc').value || 0);
    const discNote = $('ej-disc-note').value.trim();

    PCT.toast('⏳ กำลังบันทึกใบงานและสร้างรูปใบสรุปราคาใหม่...', 'info');
    let serviceChargeImgUrl = '';
    try {
      serviceChargeImgUrl = await buildAndUploadServiceChargeForJobData({
        jobId: j.Job_ID,
        soNumber: check.normalized,
        serviceDate: svcDate,
        customerName: cname,
        customerPhone: cphone,
        extraDiscount: extraDisc,
        discountNote: discNote,
        items: cleanItems
      });
    } catch (_) {}

    const payload = {
      jobId: j.Job_ID,
      soNumber: check.normalized,
      serviceDate: svcDate,
      plateNo: $('ej-plate').value,
      category: $('ej-cat').value,
      techName: $('ej-tech').value.trim(),
      paymentMethod: $('ej-pay').value,
      customerName: cname,
      customerPhone: cphone,
      customerTaxId: $('ej-ctax').value.trim(),
      customerBranch: $('ej-cbranch').value.trim() || 'สำนักงานใหญ่',
      customerAddress: $('ej-caddr').value.trim(),
      extraDiscount: extraDisc,
      discountNote: discNote,
      items: cleanItems,
      actualMaterials: state.editJobMaterials.filter(m => m.stockSku && Number(m.actualQty) > 0),
      useActualMaterials: state.editJobMaterials.length > 0,
      serviceChargeImgUrl
    };

    const res = await PCT.api('adminUpdateJob', payload);
    if (!res.ok) {
      if (String(res.error || '').toLowerCase().includes('unknown action')) {
        return PCT.toast('กรุณาอัปเดตโค้ดไฟล์ apps-script/Code.gs บน Google Apps Script ก่อนใช้งานแก้ไขใบงานเต็มรูปแบบ', 'warning');
      }
      return PCT.toast(res.error || 'บันทึกการแก้ไขไม่สำเร็จ', 'error');
    }
    if (serviceChargeImgUrl) {
      await persistJobMediaTagReplacement(j, 'SERVICE_CHARGE_IMG', 'Service Charge Form', serviceChargeImgUrl, 'image');
    }
    closeModal();
    PCT.toast(`✅ บันทึกการแก้ไขใบงาน ${res.soNumber} (ยอดสุทธิ ฿${PCT.fmtMoney(res.grandTotal)}) + อัปเดตรูปใบสรุปราคาและสต็อกรถเรียบร้อยแล้ว!`, 'success');
    await loadJobs();
  }

  async function openRepairTodayDatesModal() {
    const today = PCT.todayStr();
    PCT.toast('กำลังตรวจสอบเคสวันนี้ที่วันที่ไม่ตรง...', 'info');
    let candidates = [];
    let useServerRepair = true;
    const res = await PCT.api('repairTodayDates', { mode: 'preview', targetDate: today });
    if (res && res.ok) {
      candidates = res.candidates || [];
    } else if (String((res && res.error) || '').toLowerCase().includes('unknown action')) {
      useServerRepair = false;
      if (!state.jobs || !state.jobs.length) await loadJobs();
      candidates = (state.jobs || []).filter(j => {
        if (j.Review_Status === 'VOID') return false;
        const createdDay = normIsoDate(j.Created_At);
        const svcDay = normIsoDate(j.Service_Date);
        return createdDay === today && svcDay && svcDay < today;
      }).map(j => ({
        jobId: j.Job_ID,
        soNumber: j.SO_Number,
        customerName: j.Customer_Name || '-',
        plateNo: j.Plate_No || '-',
        techName: j.Tech_Name || '-',
        status: j.Review_Status,
        oldServiceDate: normIsoDate(j.Service_Date),
        newServiceDate: today
      }));
    } else {
      return PCT.toast((res && res.error) || 'ตรวจสอบข้อมูลไม่สำเร็จ', 'error');
    }

    state._repairDateCandidates = candidates;
    state._repairDateServerReady = useServerRepair;

    $('adm-modal-body').innerHTML = `
      <div class="adm-modal-top">
        <div>
          <h3 style="margin:0;">🛠️ ตรวจสอบและซ่อมวันที่เคสวันนี้ (${PCT.formatDateDMY(today)})</h3>
          <div style="font-size:12px;color:var(--muted);">ค้นหาเคสที่ถูกสร้างวันนี้เวลาไทย แต่ช่องวันที่ให้บริการติดเป็นวันก่อนหน้า และซิงก์อัปเดตทุกตารางที่ผูกกันในคลิกเดียว</div>
        </div>
        <button type="button" class="adm-close-btn" onclick="AdminApp.closeModal()">✕ ปิด</button>
      </div>
      ${!candidates.length
        ? `<div style="background:#ECFDF5;border:1.5px solid #86EFAC;border-radius:12px;padding:18px;text-align:center;color:#065F46;font-weight:700;">
            ✅ ไม่พบเคสของวันนี้ (${PCT.formatDateDMY(today)}) ที่วันที่เพี้ยนเป็นวันก่อนหน้าแล้วครับ!
          </div>`
        : `
          <div style="background:#FFFBEB;border:1.5px solid #FDE68A;border-radius:10px;padding:10px 12px;margin-bottom:10px;font-size:12.5px;color:#92400E;">
            พบเคสที่สร้างวันนี้ (<strong>${PCT.formatDateDMY(today)}</strong>) แต่วันที่ให้บริการติดเป็นวันก่อนหน้าจำนวน <strong>${candidates.length}</strong> รายการ — เลือกรายการที่ต้องการซ่อมแล้วกดยืนยันด้านล่าง
          </div>
          <div class="table-wrap" style="max-height:320px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;margin-bottom:12px;">
            <table class="data-table">
              <thead><tr><th style="width:36px;"><input type="checkbox" checked onchange="document.querySelectorAll('.rep-date-chk').forEach(c=>c.checked=this.checked)" /></th><th>เลข Order (SO)</th><th>ลูกค้า / รถ</th><th>วันที่เดิม</th><th>วันที่ใหม่</th><th>สถานะ</th></tr></thead>
              <tbody>
                ${candidates.map(c => `
                  <tr>
                    <td><input type="checkbox" class="rep-date-chk" value="${PCT.esc(c.jobId)}" checked /></td>
                    <td><strong>${PCT.esc(c.soNumber)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(c.jobId)}</div></td>
                    <td>${PCT.esc(c.customerName || '-')}<div style="font-size:11px;color:var(--muted);">${PCT.esc(c.plateNo || '-')} • ${PCT.esc(c.techName || '-')}</div></td>
                    <td><span class="badge badge-red">${PCT.esc(PCT.formatDateDMY(c.oldServiceDate))}</span></td>
                    <td><span class="badge badge-green">${PCT.esc(PCT.formatDateDMY(c.newServiceDate))}</span></td>
                    <td><span class="badge badge-blue">${PCT.esc(c.status)}</span></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
            <button type="button" id="btn-confirm-repair-dates" class="btn btn-primary" onclick="AdminApp.confirmRepairTodayDates()">✅ ยืนยันซ่อมวันที่และซิงก์ทุกตาราง</button>
          </div>`}`;
    $('adm-modal').classList.remove('hidden');
  }

  async function confirmRepairTodayDates() {
    const chks = Array.from(document.querySelectorAll('.rep-date-chk:checked'));
    const jobIds = chks.map(c => c.value);
    if (!jobIds.length) return PCT.toast('กรุณาเลือกอย่างน้อย 1 รายการ', 'warning');
    const btn = $('btn-confirm-repair-dates');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังซ่อมวันที่และซิงก์ตาราง...'; }
    const today = PCT.todayStr();
    try {
      if (state._repairDateServerReady) {
        const res = await PCT.api('repairTodayDates', { mode: 'apply', targetDate: today, jobIds });
        if (!res.ok) throw new Error(res.error || 'ซ่อมวันที่ไม่สำเร็จ');
        closeModal();
        PCT.toast(`✅ ซ่อมวันที่สำเร็จ ${res.repairedCount} รายการเป็น ${PCT.formatDateDMY(today)} และซิงก์ทุกตารางเรียบร้อยแล้ว!`, 'success');
      } else {
        let okCount = 0;
        for (const jid of jobIds) {
          const r = await PCT.api('adminUpdateJob', { jobId: jid, serviceDate: today });
          if (r && r.ok) okCount++;
        }
        closeModal();
        PCT.toast(`✅ ซ่อมวันที่สำเร็จ ${okCount}/${jobIds.length} รายการเป็น ${PCT.formatDateDMY(today)} เรียบร้อยแล้ว!`, 'success');
      }
      await loadJobs();
      if (typeof loadDocuments === 'function') loadDocuments();
    } catch (e) {
      PCT.toast(e.message || 'เกิดข้อผิดพลาดระหว่างซ่อมวันที่', 'error');
      if (btn) { btn.disabled = false; btn.textContent = '✅ ยืนยันซ่อมวันที่และซิงก์ทุกตาราง'; }
    }
  }

  async function deleteJob(jobId, soNumber) {
    const typed = prompt(`⚠️ ยืนยันลบ Order "${soNumber}" (${jobId}) ถาวร?\nระบบจะลบแถวออกจากชีท คืนสต็อกรถ และบันทึกประวัติใน Audit_Log\n\nพิมพ์เลข Order "${soNumber}" เพื่อยืนยัน:`);
    if (typed === null) return;
    if (typed.trim().toUpperCase() !== String(soNumber || '').trim().toUpperCase()) {
      return PCT.toast('เลข Order ที่พิมพ์ไม่ตรงกัน ยกเลิกการลบ', 'warning');
    }
    const reason = prompt('ระบุเหตุผลการลบ (เช่น สร้างผิด / เทสระบบ):', 'สร้างผิด / ทดสอบระบบ') || 'Deleted by Admin/Manager';
    const res = await PCT.api('deleteJob', { jobId, reason });
    if (!res.ok) return PCT.toast(res.error || 'ลบ Order ไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`🗑️ ลบ Order ${soNumber} ถาวรและคืนสต็อกเรียบร้อยแล้ว`, 'success');
    loadJobs();
  }

  function downloadJobQuotation(idx) {
    const j = state.jobs[idx];
    if (!j) return;
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    PCT.downloadQuotationPng({
      soNumber: j.SO_Number || j.Job_ID,
      serviceDate: j.Service_Date,
      customerName: j.Customer_Name,
      customerPhone: j.Customer_Phone,
      plateNo: j.Plate_No,
      note: j.Discount_Note || '',
      lines: (j.items || []).map(it => ({
        name: it.Item_Name,
        qty: Number(it.Qty || 0),
        unit: it.Unit || '',
        unitPrice: Number(it.Locked_Unit_Price || 0),
        lineTotal: Number(it.Line_Total || 0)
      })),
      subtotal: Number(j.Subtotal || 0),
      discount: Number(j.Discount_Amount || 0),
      vat: Number(j.VAT_Amount || 0),
      vatRate: Number(comp.vatRate || 7),
      grandTotal: Number(j.Grand_Total || 0)
    }, comp);
  }

  /* ---- ADMIN CREATE NEW ORDER MODAL (Admin #4) ---- */
  function openAdminCreateJobModal(cloneIdx) {
    const src = (cloneIdx != null && state.jobs[cloneIdx]) ? state.jobs[cloneIdx] : null;
    state.adminOrderItems = src ? (src.items || []).map(it => ({
      itemId: it.Item_ID, qty: Number(it.Qty || 1),
      isCustom: it.Item_ID === 'CUSTOM', customName: it.Item_Name, customUnit: it.Unit, customUnitPrice: Number(it.Locked_Unit_Price || 0)
    })) : [];
    const plates = (state.boot.vehicles || []).map(v => `<option value="${PCT.esc(v.Plate_No)}" ${src && src.Plate_No === v.Plate_No ? 'selected' : ''}>${PCT.esc(v.Plate_No)}</option>`).join('');
    const catOpts = (state.boot.catalog || []).map(c => `<option value="${PCT.esc(c.id)}">[${PCT.esc(c.category)}] ${PCT.esc(c.nameTh)} (฿${PCT.fmtMoney(c.price || 0)}/${PCT.esc(c.unit)})</option>`).join('');

    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 10px;">➕ สร้าง Order / ใบงานใหม่จากหน้า Admin</h3>
      <div class="form-grid">
        <div class="field">
          <label>เลข Order (ครบ 18 หลัก เช่น ASTH..............) *</label>
          <input id="ao-so" class="input" value="${PCT.esc(src ? src.SO_Number : '')}" placeholder="ASTH.............." style="text-transform:uppercase;font-weight:700;" />
        </div>
        <div class="field"><label>วันที่ให้บริการ</label><input id="ao-date" type="date" class="input" value="${PCT.esc(src ? (normIsoDate(src.Service_Date) || PCT.todayStr()) : PCT.todayStr())}" /></div>
        <div class="field"><label>ทะเบียนรถ (ตัดสต็อกคันนี้) *</label><select id="ao-plate" class="input">${plates}</select></div>
        <div class="field">
          <label>ประเภทสินค้า</label>
          <select id="ao-cat" class="input">
            <option value="air">แอร์ (Air)</option><option value="washer">เครื่องซักผ้า</option>
            <option value="fridge">ตู้เย็น</option><option value="tv">ทีวี</option><option value="vacuum">เครื่องดูดฝุ่น</option><option value="oow">OOW</option>
          </select>
        </div>
        <div class="field"><label>ชื่อลูกค้า *</label><input id="ao-cname" class="input" value="${PCT.esc(src ? src.Customer_Name : '')}" /></div>
        <div class="field"><label>เบอร์โทรลูกค้า</label><input id="ao-cphone" class="input" value="${PCT.esc(src ? src.Customer_Phone : '')}" /></div>
      </div>
      <div class="toolbar">
        <select id="ao-pick" class="input" style="flex:1;"><option value="">-- เพิ่มอุปกรณ์จากราคากลาง --</option>${catOpts}</select>
        <button class="btn btn-outline btn-sm" onclick="AdminApp.addAdminOrderItem()">➕ เพิ่ม</button>
      </div>
      <div id="ao-items-wrap" style="border:1px solid var(--border);border-radius:8px;padding:8px;margin-bottom:10px;"></div>
      <div class="form-grid">
        <div class="field"><label>ส่วนลด (บาท)</label><input id="ao-disc" type="number" class="input" value="0" min="0" /></div>
        <div class="field"><label>วิธีชำระเงิน</label><select id="ao-pay" class="input"><option value="TRANSFER">โอนเงิน (TRANSFER)</option><option value="CASH">เงินสด (CASH)</option><option value="NONE">ไม่มีค่าใช้จ่าย</option></select></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-success" onclick="AdminApp.submitAdminCreateJob()">✅ สร้าง Order & ตัดสต็อกรถ</button>
      </div>`;
    renderAdminOrderItems();
    $('adm-modal').classList.remove('hidden');
  }

  function renderAdminOrderItems() {
    $('ao-items-wrap').innerHTML = state.adminOrderItems.map((it, i) => {
      const c = (state.boot.catalog || []).find(x => x.id === it.itemId);
      const name = it.isCustom ? it.customName : (c ? c.nameTh : it.itemId);
      const price = it.isCustom ? it.customUnitPrice : (c ? Number(c.price || 0) : 0);
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #F1F5F9;font-size:12.5px;">
          <span style="flex:1;"><strong>${PCT.esc(name)}</strong> (฿${PCT.fmtMoney(price)})</span>
          <input type="number" class="input" value="${it.qty}" min="0.5" step="0.5" style="width:72px;" oninput="if(AdminApp.setAdminOrderQtyInPlace)AdminApp.setAdminOrderQtyInPlace(${i}, this.value);else AdminApp.setAdminOrderQty(${i}, this.value)" />
          <button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="AdminApp.removeAdminOrderItem(${i})">✕</button>
        </div>`;
    }).join('') || '<div style="text-align:center;color:var(--muted);font-size:12px;">ยังไม่มีรายการอุปกรณ์</div>';
  }

  async function submitAdminCreateJob() {
    const check = PCT.validateOrderNumber($('ao-so').value, state.boot && state.boot.company);
    if (!check.valid) return PCT.toast(`เลข Order ไม่ครบตามรูปแบบ (${check.rule.prefixes.join('/')} + ตัวเลข รวม ${check.rule.length} หลัก)`, 'error');
    const cname = $('ao-cname').value.trim();
    if (!cname) return PCT.toast('กรุณากรอกชื่อลูกค้า', 'error');
    const res = await PCT.api('adminCreateJob', {
      soNumber: check.normalized,
      serviceDate: $('ao-date').value || PCT.todayStr(),
      plateNo: $('ao-plate').value,
      category: $('ao-cat').value,
      customerName: cname,
      customerPhone: $('ao-cphone').value.trim(),
      items: state.adminOrderItems,
      extraDiscount: Number($('ao-disc').value || 0),
      paymentMethod: $('ao-pay').value
    });
    if (!res.ok) return PCT.toast(res.error || 'สร้าง Order ไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`สร้าง Order ${check.normalized} (${res.jobId}) เรียบร้อยแล้ว!`, 'success');
    loadJobs();
  }

  async function saveJobCustomerDraft(idx) {
    const j = state.jobs[idx];
    if (!j) return;
    const res = await PCT.api('saveJobCustomerDraft', {
      jobId: j.Job_ID,
      customerName: $('rev-cname').value.trim(),
      customerPhone: PCT.fmtPhone($('rev-cphone').value.trim()),
      customerTaxId: $('rev-ctax').value.trim(),
      customerBranch: $('rev-cbranch').value.trim(),
      customerAddress: $('rev-caddr').value.trim()
    });
    if (!res.ok) return PCT.toast(res.error || 'บันทึกไม่สำเร็จ', 'error');
    PCT.toast('💾 บันทึกข้อมูลลูกค้าแล้ว (ยังไม่ยืนยันปิดเคส)', 'success');
    loadJobs();
  }

  async function confirmJobQa(idx) {
    const j = state.jobs[idx];
    if (!j) return;
    if (!confirm(`ยืนยันว่าตรวจสอบข้อมูลและรูปหลักฐานของ ${j.SO_Number} ครบถ้วนถูกต้องแล้ว (QA Pass)?`)) return;
    const res = await PCT.api('reviewJob', {
      jobId: j.Job_ID,
      status: 'APPROVED',
      qaResult: 'Pass',
      qaNotPassReason: '',
      customerName: $('rev-cname').value.trim() || j.Customer_Name,
      customerPhone: PCT.fmtPhone($('rev-cphone').value.trim()),
      customerTaxId: $('rev-ctax').value.trim(),
      customerBranch: $('rev-cbranch').value.trim(),
      customerAddress: $('rev-caddr').value.trim()
    });
    if (!res.ok) return PCT.toast(res.error || 'ยืนยันเคสไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`✅ ยืนยันเคส ${j.SO_Number} ถูกต้อง (QA Pass) และบันทึกพร้อมส่ง Feishu แล้ว!`, 'success');
    loadJobs();
  }

  async function markJobQaNotPass(idx) {
    const j = state.jobs[idx];
    if (!j) return;
    const reason = prompt(`❌ ระบุเหตุผลที่ไม่ผ่าน QA สำหรับ Order ${j.SO_Number}\n(เหตุผลนี้จะแสดงในหน้า ID ทีมช่าง และส่งลง Feishu ช่อง QA Not Pass Reason):`, j.QA_Not_Pass_Reason || '');
    if (reason === null) return;
    if (!reason.trim()) return PCT.toast('กรุณาระบุเหตุผลที่ไม่ผ่าน QA', 'warning');
    const res = await PCT.api('reviewJob', {
      jobId: j.Job_ID,
      status: 'QA_NOT_PASS',
      qaResult: 'Not Pass',
      qaNotPassReason: reason.trim()
    });
    if (!res.ok) return PCT.toast(res.error || 'บันทึกไม่ผ่าน QA ไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`❌ บันทึกเคส ${j.SO_Number} เป็น "Not Pass" แล้ว (แสดงบนหน้าช่าง + พร้อมวาง Feishu)`, 'warning');
    loadJobs();
  }

  async function openLinkedDocFromJob(docNo) {
    if (!docNo) return;
    closeModal();
    if (!state.docs.length) await loadDocuments();
    const doc = (state.docs || []).find(d => String(d.Doc_No || '').trim() === String(docNo).trim());
    if (doc) {
      openPrintDoc(doc);
    } else {
      goPage('documents');
      if ($('filter-doc-search')) $('filter-doc-search').value = docNo;
      renderDocumentsTable();
    }
  }

  async function convertJobToDoc(idx, docType) {
    if (state.inFlight.issueDoc) return;
    const j = state.jobs[idx];
    if (!j) return;

    // Client-side duplicate check against loaded docs
    const cleanSo = String(j.SO_Number || '').trim().toUpperCase();
    const targetType = String(docType || 'TAX_INVOICE').toUpperCase();
    const existingSame = (state.docs || []).find(d => {
      if (String(d.Payment_Status || 'ACTIVE') === 'VOID') return false;
      if (String(d.Doc_Type || 'TAX_INVOICE').toUpperCase() !== targetType) return false;
      const dJob = String(d.Source_Job_ID || '').trim();
      const dSo = String(d.SO_Number || '').trim().toUpperCase();
      return (j.Job_ID && dJob === j.Job_ID) || (cleanSo && dSo === cleanSo);
    });
    if (existingSame) {
      PCT.toast(`⚠️ เคสนี้มีเอกสาร ${existingSame.Doc_No} (ACTIVE) อยู่แล้ว — เปิดดูเอกสารเดิมให้แทนครับ`, 'warning');
      closeModal();
      openPrintDoc(existingSame);
      return;
    }

    if (j.Review_Status === 'PENDING_REVIEW') {
      if (!confirm(`เคส ${j.SO_Number} ยังไม่ได้กด "ยืนยันเคสถูกต้อง (QA ผ่าน)"\nต้องการออกเอกสาร ${docType === 'RECEIPT' ? 'ใบเสร็จ (RE)' : 'ใบกำกับภาษี (INV)'} เลยหรือไม่?`)) return;
    }

    state.inFlight.issueDoc = true;
    const btnRe = $('btn-issue-re');
    const btnInv = $('btn-issue-inv');
    if (btnRe) btnRe.disabled = true;
    if (btnInv) btnInv.disabled = true;
    if (docType === 'RECEIPT' && btnRe) btnRe.textContent = '⏳ กำลังออกใบเสร็จ...';
    if (docType !== 'RECEIPT' && btnInv) btnInv.textContent = '⏳ กำลังออกใบกำกับภาษี...';

    try {
      const custName = $('rev-cname').value.trim() || 'ลูกค้าทั่วไป';
      const custPhone = PCT.fmtPhone($('rev-cphone').value.trim());
      const custTax = $('rev-ctax').value.trim();
      const custBranch = $('rev-cbranch').value.trim();
      const custAddr = $('rev-caddr').value.trim();

      await PCT.api('saveJobCustomerDraft', {
        jobId: j.Job_ID,
        customerName: custName, customerPhone: custPhone, customerTaxId: custTax,
        customerBranch: custBranch, customerAddress: custAddr
      });

      const items = (j.items || []).map(it => ({
        code: it.Item_ID, name: it.Item_Name, qty: Number(it.Qty), unit: it.Unit,
        unitPrice: Number(it.Locked_Unit_Price),
        discountPct: Number(it.Item_Discount_Pct || 0),
        discountAmount: Number(it.Item_Discount_Amt || it.Line_Discount || 0),
        discount: Number(it.Item_Discount_Amt || it.Line_Discount || 0)
      }));

      const res = await PCT.api('issueDocument', {
        docType, docDate: PCT.todayStr(), sourceJobId: j.Job_ID, soNumber: j.SO_Number,
        customerName: custName, customerTaxId: custTax, branchCode: custBranch,
        customerAddress: custAddr, customerPhone: custPhone,
        items, discountAmount: Number(j.Discount_Amount || 0), vatRate: Number(j.VAT_Rate || 7),
        paymentMethod: j.Payment_Method
      });
      if (!res.ok) {
        if (res.duplicate && res.existingDoc) {
          PCT.toast(res.error || `พบเอกสาร ${res.existingDoc.Doc_No} ซ้ำ — เปิดเอกสารเดิมแทน`, 'warning');
          closeModal();
          openPrintDoc(res.existingDoc);
          loadJobs();
          loadDocuments();
          return;
        }
        return PCT.toast(res.error || 'ออกบิลไม่สำเร็จ', 'error');
      }
      closeModal();
      PCT.toast(`ออกเอกสาร ${res.doc.Doc_No} ลงชีทใบกำกับภาษี (WB5) แล้ว!`, 'success');
      openPrintDoc(res.doc);
      loadJobs();
      loadDocuments();
    } finally {
      state.inFlight.issueDoc = false;
      if (btnRe) { btnRe.disabled = false; btnRe.textContent = '🧾 ออกใบเสร็จ (RE)'; }
      if (btnInv) { btnInv.disabled = false; btnInv.textContent = '📄 ออกใบกำกับภาษี (INV)'; }
    }
  }

  /* ============================================================
   * 3. DOCUMENTS (WB5 SEPARATE TAX INVOICE SHEET — DATE/SO FILTER & FULL EDIT)
   * ============================================================ */
  function setDocDatePreset(preset) {
    const r = computePresetDates(preset);
    if ($('filter-doc-from')) $('filter-doc-from').value = r.from;
    if ($('filter-doc-to')) $('filter-doc-to').value = r.to;
    document.querySelectorAll('#doc-date-pills .date-pill').forEach(b => b.classList.toggle('active', b.dataset.preset === preset));
    state.pagers.docs = 1;
    renderDocumentsTable();
  }

  function onDocCustomDateChange() {
    document.querySelectorAll('#doc-date-pills .date-pill').forEach(b => b.classList.remove('active'));
    state.pagers.docs = 1;
    renderDocumentsTable();
  }

  function resetDocFilters() {
    if ($('filter-doc-search')) $('filter-doc-search').value = '';
    if ($('filter-doc-type')) $('filter-doc-type').value = '';
    if ($('filter-doc-status')) $('filter-doc-status').value = '';
    setDocDatePreset('ALL');
  }

  async function loadDocuments() {
    syncWorkbookLinkButtons();
    const res = await PCT.api('getDocuments');
    if (!res.ok) return PCT.toast(res.error, 'error');
    state.docs = res.documents || [];
    renderDocumentsTable();
  }

  function getFilteredDocs() {
    const q = ($('filter-doc-search') ? $('filter-doc-search').value.trim().toLowerCase() : '');
    const dtype = ($('filter-doc-type') ? $('filter-doc-type').value : '');
    const dst = ($('filter-doc-status') ? $('filter-doc-status').value : '');
    const dFrom = ($('filter-doc-from') ? $('filter-doc-from').value : '');
    const dTo = ($('filter-doc-to') ? $('filter-doc-to').value : '');

    return (state.docs || []).filter(d => {
      const st = d.Payment_Status === 'VOID' ? 'VOID' : 'ACTIVE';
      if (dtype && d.Doc_Type !== dtype) return false;
      if (dst && st !== dst) return false;
      const dd = normIsoDate(d.Doc_Date);
      if (dFrom && dd < dFrom) return false;
      if (dTo && dd > dTo) return false;
      if (q && !`${d.Doc_No || ''} ${d.SO_Number || ''} ${d.Customer_Name || ''} ${d.Customer_Tax_ID || ''} ${d.Customer_Phone || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function findDuplicateDocGroups(docsList) {
    const groups = {};
    (docsList || []).forEach(d => {
      if (!d || !d.Doc_No || String(d.Payment_Status || 'ACTIVE') === 'VOID') return;
      const so = String(d.SO_Number || '').trim().toUpperCase();
      const job = String(d.Source_Job_ID || '').trim();
      const keyRef = so || job;
      if (!keyRef) return;
      const dType = String(d.Doc_Type || 'TAX_INVOICE').trim().toUpperCase();
      const k = dType + '|' + keyRef;
      if (!groups[k]) groups[k] = { key: k, docType: dType, ref: keyRef, docs: [] };
      groups[k].docs.push(d);
    });
    const dupGroups = [];
    const dupDocNoSet = new Set();
    let extraCount = 0;
    let extraGrand = 0;
    Object.values(groups).forEach(g => {
      if (g.docs.length <= 1) return;
      // Sort ascending by Doc_No so the earliest issued doc is kept and newer duplicates are marked to void
      g.docs.sort((a, b) => String(a.Doc_No || '').localeCompare(String(b.Doc_No || '')));
      const keep = g.docs[0];
      const extras = g.docs.slice(1);
      g.docs.forEach(d => dupDocNoSet.add(String(d.Doc_No)));
      extraCount += extras.length;
      extras.forEach(e => { extraGrand += Number(e.Grand_Total || 0); });
      dupGroups.push({ docType: g.docType, ref: g.ref, keep, extras });
    });
    return { dupGroups, dupDocNoSet, extraCount, extraGrand: PCT.round2(extraGrand) };
  }

  function openCleanupDuplicateDocsModal() {
    const info = findDuplicateDocGroups(state.docs);
    if (!info.dupGroups.length) return PCT.toast('ไม่พบเอกสารซ้ำที่ยัง ACTIVE อยู่แล้ว', 'success');
    const allExtraNos = [];
    info.dupGroups.forEach(g => g.extras.forEach(e => allExtraNos.push(e.Doc_No)));

    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 8px;color:#991B1B;">🧹 ตรวจสอบและล้างเอกสารซ้ำ (Void ตัวซ้ำอัตโนมัติ)</h3>
      <div style="font-size:12.5px;color:#475569;margin-bottom:12px;">
        ระบบตรวจพบ <strong>${info.dupGroups.length} Order</strong> ที่มีเอกสารประเภทเดียวกันซ้ำซ้อนกัน (ซ้ำเกินมา <strong>${info.extraCount} ฉบับ</strong> รวมยอดเบิ้ล <strong>฿${PCT.fmtMoney(info.extraGrand)}</strong>)<br/>
        การดำเนินการนี้จะ <strong>เก็บใบแรก (เลขที่เก่ากว่า) ไว้เป็น ACTIVE</strong> และเปลี่ยนใบที่ออกซ้ำเป็น <strong>VOID</strong> พร้อมปรับสรุปยอดภาษีและลิงก์ใบงาน WB3 ให้อัตโนมัติ
      </div>
      <div class="table-wrap" style="max-height:320px;overflow-y:auto;margin-bottom:12px;">
        <table class="data-table">
          <thead><tr><th>Order (SO)</th><th>ประเภท</th><th>ลูกค้า</th><th>✅ ใบที่เก็บไว้ (ACTIVE)</th><th>❌ ใบซ้ำที่จะ Void</th><th class="num">ยอดที่ลดการเบิ้ล</th></tr></thead>
          <tbody>
            ${info.dupGroups.map(g => {
              const exSum = g.extras.reduce((s, e) => s + Number(e.Grand_Total || 0), 0);
              return `<tr>
                <td><strong>${PCT.esc(g.ref)}</strong></td>
                <td><span class="badge ${g.docType === 'RECEIPT' ? 'badge-blue' : 'badge-purple'}">${g.docType === 'RECEIPT' ? 'RE' : 'INV'}</span></td>
                <td>${PCT.esc(g.keep.Customer_Name || '-')}</td>
                <td><strong style="color:#065F46;">${PCT.esc(g.keep.Doc_No)}</strong></td>
                <td>${g.extras.map(e => `<span class="badge badge-red" style="margin:2px;">${PCT.esc(e.Doc_No)}</span>`).join(' ')}</td>
                <td class="num" style="color:#DC2626;font-weight:700;">-฿${PCT.fmtMoney(exSum)}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button id="btn-confirm-void-dups" class="btn btn-danger" onclick="AdminApp.confirmVoidDuplicateDocs()">🧹 ยืนยัน Void เอกสารซ้ำทั้งหมด (${allExtraNos.length} ฉบับ)</button>
      </div>`;
    $('adm-modal').classList.remove('hidden');
  }

  async function confirmVoidDuplicateDocs() {
    if (state.inFlight.voidDups) return;
    const info = findDuplicateDocGroups(state.docs);
    const docNos = [];
    info.dupGroups.forEach(g => g.extras.forEach(e => docNos.push(e.Doc_No)));
    if (!docNos.length) { closeModal(); return; }

    state.inFlight.voidDups = true;
    const btn = $('btn-confirm-void-dups');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังล้างเอกสารซ้ำ...'; }
    try {
      const reason = 'ล้างเอกสารซ้ำอัตโนมัติ (Duplicate SO/Doc_Type)';
      let res = await PCT.api('voidDuplicateDocuments', { docNos, reason });
      // Graceful fallback if Apps Script hasn't been redeployed yet
      if (!res.ok && /Unknown action/i.test(String(res.error || ''))) {
        let okCount = 0;
        for (const dNo of docNos) {
          const r1 = await PCT.api('voidDocument', { docNo: dNo, reason });
          if (r1 && r1.ok) okCount++;
        }
        res = { ok: okCount > 0, voidedCount: okCount };
      }
      if (!res.ok) return PCT.toast(res.error || 'ล้างเอกสารซ้ำไม่สำเร็จ', 'error');
      closeModal();
      PCT.toast(`✅ ล้างเอกสารซ้ำเรียบร้อยแล้ว (${res.voidedCount || docNos.length} ฉบับ) ยอดสรุปถูกต้องแล้วครับ!`, 'success');
      await loadDocuments();
      loadJobs();
    } finally {
      state.inFlight.voidDups = false;
      if (btn) { btn.disabled = false; }
    }
  }

  function renderDocumentsTable(keepPage) {
    if (!keepPage) state.pagers.docs = 1;
    const list = getFilteredDocs();
    const activeDocs = list.filter(d => d.Payment_Status !== 'VOID');
    const sumBeforeVat = activeDocs.reduce((s, d) => s + Number(d.Before_VAT != null ? d.Before_VAT : (Number(d.Subtotal || 0) - Number(d.Discount_Amount || 0))), 0);
    const sumVat = activeDocs.reduce((s, d) => s + Number(d.VAT_Amount || 0), 0);
    const sumGrand = activeDocs.reduce((s, d) => s + Number(d.Grand_Total || 0), 0);

    // Detect duplicate ACTIVE documents across all loaded docs
    const dupInfo = findDuplicateDocGroups(state.docs);
    const dupBanner = $('docs-dup-banner');
    if (dupBanner) {
      if (dupInfo.dupGroups.length > 0) {
        dupBanner.className = 'dup-alert-banner';
        dupBanner.innerHTML = `
          <div>
            <strong>⚠️ ตรวจพบเอกสารออกซ้ำ ${dupInfo.dupGroups.length} Order (ซ้ำเกินมา ${dupInfo.extraCount} ฉบับ • ยอดเงินเบิ้ล +฿${PCT.fmtMoney(dupInfo.extraGrand)})</strong>
            <div style="font-size:11.5px;color:#7F1D1D;margin-top:2px;">เอกสารที่ไฮไลต์สีส้มด้านล่างมีเลข SO และประเภทเอกสารเดียวกันและยัง ACTIVE คู่กัน ทำให้ยอดรวมเบิ้ล</div>
          </div>
          ${PCT.isManager()
            ? `<button class="btn btn-danger btn-sm" onclick="AdminApp.openCleanupDuplicateDocsModal()">🧹 ตรวจสอบและล้างบิลซ้ำ (${dupInfo.extraCount} ฉบับ)</button>`
            : `<span style="font-size:11.5px;font-weight:700;">แจ้ง Manager กดล้างบิลซ้ำได้ทันที</span>`}`;
      } else {
        dupBanner.className = 'hidden';
        dupBanner.innerHTML = '';
      }
    }

    const filteredDup = findDuplicateDocGroups(list);
    const netGrandAfterDedup = PCT.round2(sumGrand - filteredDup.extraGrand);

    if ($('docs-summary-bar')) {
      $('docs-summary-bar').innerHTML = `
        <div>
          <span>พบเอกสาร <strong>${list.length}</strong> ฉบับ (ปกติ <strong>${activeDocs.length}</strong> ฉบับ)</span>
          ${filteredDup.extraCount > 0 ? `<span class="badge badge-red">ซ้ำ ${filteredDup.extraCount} ฉบับ (ยอดจริงไม่ซ้ำ ฿${PCT.fmtMoney(netGrandAfterDedup)})</span>` : ''}
        </div>
        <div>
          <span>ก่อนภาษี: <strong>฿${PCT.fmtMoney(sumBeforeVat)}</strong></span>
          <span>• VAT 7%: <strong>฿${PCT.fmtMoney(sumVat)}</strong></span>
          <span>• สุทธิรวม: <strong style="color:var(--primary);font-size:14px;">฿${PCT.fmtMoney(sumGrand)}</strong></span>
        </div>`;
    }

    const pg = paginateList(list, 'docs');
    $('docs-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>เลขที่เอกสาร</th><th>ประเภท</th><th>วันที่</th><th>Order (SO)</th><th>ลูกค้า</th><th class="num">ยอดสุทธิ</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
        <tbody>
          ${pg.slice.map(d => {
            const idx = state.docs.indexOf(d);
            const isDup = d.Payment_Status !== 'VOID' && dupInfo.dupDocNoSet.has(String(d.Doc_No));
            return `
              <tr class="${isDup ? 'row-dup-warn' : ''}">
                <td>
                  <strong>${PCT.esc(d.Doc_No)}</strong>
                  ${isDup ? ' <span class="badge badge-red" title="พบเอกสาร ACTIVE ประเภทเดียวกันซ้ำกับ SO นี้">⚠️ ซ้ำ SO</span>' : ''}
                </td>
                <td><span class="badge ${d.Doc_Type === 'RECEIPT' ? 'badge-blue' : 'badge-purple'}">${d.Doc_Type === 'RECEIPT' ? 'RE (ใบเสร็จ)' : 'INV (ใบกำกับ)'}</span></td>
                <td>${PCT.esc(PCT.formatDateDMY(d.Doc_Date))}</td>
                <td>${PCT.esc(d.SO_Number || '-')}</td>
                <td>${PCT.esc(d.Customer_Name)}${d.Customer_Tax_ID ? `<div style="font-size:11px;color:var(--muted);">Tax: ${PCT.esc(String(d.Customer_Tax_ID).replace(/^'+/, ''))}</div>` : ''}</td>
                <td class="num"><strong>฿${PCT.fmtMoney(d.Grand_Total)}</strong></td>
                <td><span class="badge ${d.Payment_Status === 'VOID' ? 'badge-red' : 'badge-green'}">${PCT.esc(d.Payment_Status || 'ACTIVE')}</span></td>
                <td style="white-space:nowrap;">
                  ${d.Payment_Status !== 'VOID' ? `<button class="btn btn-outline btn-sm" onclick="AdminApp.openEditDocCustomerModal(${idx})">✏️ แก้ไขบิล</button>` : ''}
                  <button class="btn btn-success btn-sm" onclick="AdminApp.downloadDocXlsxByIdx(${idx})">📊 Excel</button>
                  <button class="btn btn-outline btn-sm" onclick="AdminApp.printDocByIdx(${idx})">🖨️ A4/PDF</button>
                  ${PCT.isManager() && d.Payment_Status !== 'VOID' ? `<button class="btn btn-danger btn-sm" onclick="AdminApp.voidDoc('${PCT.esc(d.Doc_No)}')">Void</button>` : ''}
                </td>
              </tr>`;
          }).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">ไม่พบใบกำกับภาษี/ใบเสร็จตามเงื่อนไขที่กรอง</td></tr>'}
        </tbody>
      </table>`;
    if ($('docs-pager')) $('docs-pager').innerHTML = pg.html;
  }

  function exportDocsXlsx() {
    const list = getFilteredDocs();
    if (!list.length) return PCT.toast('ไม่มีข้อมูลเอกสารสำหรับ Export', 'warning');
    const detailRows = [
      ['เลขที่เอกสาร', 'ประเภท', 'วันที่เอกสาร', 'Order (SO)', 'ชื่อลูกค้า', 'เลขผู้เสียภาษี', 'สาขา', 'เบอร์โทร', 'มูลค่าสินค้า', 'ส่วนลด', 'ก่อน VAT', 'VAT 7%', 'ยอดสุทธิ (฿)', 'สถานะ', 'หมายเหตุ'],
      ...list.map(d => [
        d.Doc_No || '', d.Doc_Type === 'RECEIPT' ? 'RE (ใบเสร็จ)' : 'INV (ใบกำกับภาษี)',
        PCT.formatDateDMY(d.Doc_Date), d.SO_Number || '', d.Customer_Name || '',
        String(d.Customer_Tax_ID || '').replace(/^'+/, ''), d.Branch_Code || '',
        PCT.fmtPhone(d.Customer_Phone) || '',
        Number(d.Subtotal || 0), Number(d.Discount_Amount || 0),
        Number(d.Before_VAT != null ? d.Before_VAT : (Number(d.Subtotal || 0) - Number(d.Discount_Amount || 0))),
        Number(d.VAT_Amount || 0), Number(d.Grand_Total || 0),
        d.Payment_Status || 'ACTIVE', d.Note || ''
      ])
    ];
    const byYm = {};
    list.forEach(d => {
      const ym = normIsoDate(d.Doc_Date).slice(0, 7) || 'ไม่ระบุเดือน';
      if (!byYm[ym]) byYm[ym] = { inv: 0, re: 0, voided: 0, beforeVat: 0, vat: 0, grand: 0 };
      if (d.Payment_Status === 'VOID') { byYm[ym].voided++; return; }
      if (d.Doc_Type === 'RECEIPT') byYm[ym].re++; else byYm[ym].inv++;
      byYm[ym].beforeVat = PCT.round2(byYm[ym].beforeVat + Number(d.Before_VAT || 0));
      byYm[ym].vat = PCT.round2(byYm[ym].vat + Number(d.VAT_Amount || 0));
      byYm[ym].grand = PCT.round2(byYm[ym].grand + Number(d.Grand_Total || 0));
    });
    const sumRows = [
      ['เดือนภาษี (YYYY-MM)', 'ใบกำกับ (INV)', 'ใบเสร็จ (RE)', 'ยกเลิก (VOID)', 'ก่อนภาษี (฿)', 'VAT 7% (฿)', 'ยอดสุทธิรวม (฿)'],
      ...Object.keys(byYm).sort().reverse().map(ym => [ym, byYm[ym].inv, byYm[ym].re, byYm[ym].voided, byYm[ym].beforeVat, byYm[ym].vat, byYm[ym].grand])
    ];
    if (window.PCTExport && window.PCTExport.buildXlsx) {
      const blob = PCTExport.buildXlsx([
        { name: 'ทะเบียนเอกสารขาย', rows: detailRows },
        { name: 'สรุปภาษีรายเดือน', rows: sumRows }
      ]);
      PCTExport.downloadBlob(blob, `PCT_TaxInvoices_${PCT.todayStr()}.xlsx`);
      PCT.toast(`📊 ดาวน์โหลด Excel ทะเบียนใบกำกับภาษี (${list.length} รายการ) เรียบร้อยแล้ว!`, 'success');
    } else {
      exportDocsCsv();
    }
  }

  function exportDocsCsv() {
    const list = getFilteredDocs();
    if (!list.length) return PCT.toast('ไม่มีข้อมูลเอกสารสำหรับ Export', 'warning');
    const headers = ['Doc_No', 'Doc_Type', 'Doc_Date', 'SO_Number', 'Customer_Name', 'Customer_Tax_ID', 'Branch_Code', 'Customer_Phone', 'Subtotal', 'Discount_Amount', 'Before_VAT', 'VAT_Amount', 'Grand_Total', 'Payment_Status', 'Note'];
    const rows = list.map(d => headers.map(h => {
      if (h === 'Customer_Tax_ID') return String(d[h] || '').replace(/^'+/, '');
      if (h === 'Customer_Phone') return PCT.fmtPhone(d[h]);
      return d[h] != null ? d[h] : '';
    }));
    PCT.exportCsv(`PCT_WB5_TaxInvoices_${PCT.todayStr()}.csv`, headers, rows);
  }

  function openManualDocModal() {
    state.manualItems = [{ code: '', name: '', qty: 1, unit: 'งาน', unitPrice: 0, discount: 0 }];
    const catOpts = (state.boot && state.boot.catalog || []).map(c => `<option value="${PCT.esc(c.id)}">${PCT.esc(c.nameTh)} (฿${PCT.fmtMoney(c.price || 0)})</option>`).join('');
    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 10px;">➕ ออกใบกำกับภาษี / ใบเสร็จรับเงินใหม่ (WB5)</h3>
      <div class="form-grid">
        <div class="field"><label>ประเภทเอกสาร</label><select id="md-type" class="input"><option value="TAX_INVOICE">ใบกำกับภาษี / ใบเสร็จรับเงิน (INV)</option><option value="RECEIPT">ใบเสร็จรับเงินอย่างย่อ (RE)</option></select></div>
        <div class="field"><label>วันที่เอกสาร</label><input id="md-date" type="date" class="input" value="${PCT.todayStr()}" /></div>
        <div class="field"><label>ชื่อลูกค้า / นิติบุคคล *</label><input id="md-cname" class="input" /></div>
        <div class="field"><label>เลขประจำตัวผู้เสียภาษี (13 หลัก)</label><input id="md-ctax" class="input" maxlength="13" /></div>
        <div class="field"><label>สาขา</label><input id="md-cbranch" class="input" value="สำนักงานใหญ่" /></div>
        <div class="field"><label>เลข Order อ้างอิง</label><input id="md-so" class="input" placeholder="ASTH.............." /></div>
      </div>
      <div class="field"><label>ที่อยู่ลูกค้า</label><input id="md-caddr" class="input" /></div>
      <div class="toolbar">
        <select id="md-pick-cat" class="input" style="flex:1;">${catOpts}</select>
        <button class="btn btn-outline btn-sm" onclick="AdminApp.addManualFromCatalog()">➕ เพิ่มจากราคากลาง</button>
        <button class="btn btn-ghost btn-sm" onclick="AdminApp.addManualBlank()">➕ เพิ่มแถวเปล่า</button>
      </div>
      <div id="md-lines-wrap"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-success" onclick="AdminApp.submitManualDoc()">✅ ออกเอกสาร & พิมพ์ A4</button>
      </div>`;
    renderManualLines();
    $('adm-modal').classList.remove('hidden');
  }

  function renderManualLines() {
    $('md-lines-wrap').innerHTML = state.manualItems.map((it, i) => `
      <div style="display:grid;grid-template-columns:2fr .7fr .7fr 1fr auto;gap:6px;margin-bottom:6px;">
        <input class="input" value="${PCT.esc(it.name)}" placeholder="รายการ" oninput="AdminApp.setManualField(${i},'name',this.value)" />
        <input class="input" type="number" value="${it.qty}" oninput="AdminApp.setManualField(${i},'qty',Number(this.value))" />
        <input class="input" value="${PCT.esc(it.unit)}" oninput="AdminApp.setManualField(${i},'unit',this.value)" />
        <input class="input" type="number" value="${it.unitPrice}" oninput="AdminApp.setManualField(${i},'unitPrice',Number(this.value))" />
        <button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="AdminApp.removeManualLine(${i})">✕</button>
      </div>`).join('');
  }

  async function submitManualDoc() {
    if (state.inFlight.manualDoc) return;
    const cname = $('md-cname').value.trim();
    if (!cname) return PCT.toast('กรุณากรอกชื่อลูกค้า', 'error');
    const items = state.manualItems.filter(i => i.name && Number(i.qty) > 0);
    if (!items.length) return PCT.toast('เพิ่มอย่างน้อย 1 รายการ', 'error');
    const docType = $('md-type').value;
    const soNo = $('md-so').value.trim().toUpperCase();

    if (soNo) {
      const dup = (state.docs || []).find(d =>
        String(d.Payment_Status || 'ACTIVE') !== 'VOID' &&
        String(d.Doc_Type || 'TAX_INVOICE').toUpperCase() === String(docType).toUpperCase() &&
        String(d.SO_Number || '').trim().toUpperCase() === soNo
      );
      if (dup) {
        PCT.toast(`⚠️ Order ${soNo} มีเอกสาร ${dup.Doc_No} (ACTIVE) อยู่แล้ว — เปิดเอกสารเดิมแทนครับ`, 'warning');
        closeModal();
        openPrintDoc(dup);
        return;
      }
    }

    state.inFlight.manualDoc = true;
    try {
      const res = await PCT.api('issueDocument', {
        docType, docDate: $('md-date').value, soNumber: soNo,
        customerName: cname, customerTaxId: $('md-ctax').value.trim(), branchCode: $('md-cbranch').value.trim(),
        customerAddress: $('md-caddr').value.trim(), items, vatRate: 7, paymentMethod: 'TRANSFER'
      });
      if (!res.ok) {
        if (res.duplicate && res.existingDoc) {
          PCT.toast(res.error || `พบเอกสาร ${res.existingDoc.Doc_No} ซ้ำ — เปิดเอกสารเดิมแทน`, 'warning');
          closeModal();
          openPrintDoc(res.existingDoc);
          loadDocuments();
          return;
        }
        return PCT.toast(res.error, 'error');
      }
      closeModal();
      openPrintDoc(res.doc);
      loadDocuments();
    } finally {
      state.inFlight.manualDoc = false;
    }
  }

  async function voidDoc(docNo) {
    const reason = prompt(`เหตุผลการยกเลิก (Void) เอกสาร ${docNo}:`);
    if (!reason) return;
    const res = await PCT.api('voidDocument', { docNo, reason });
    if (!res.ok) return PCT.toast(res.error, 'error');
    PCT.toast('ยกเลิกเอกสารเรียบร้อยแล้ว', 'success');
    loadDocuments();
  }

  function openEditDocCustomerModal(idx) {
    const d = state.docs[idx];
    if (!d) return;
    let parsedItems = [];
    try { parsedItems = typeof d.Items_JSON === 'string' ? JSON.parse(d.Items_JSON || '[]') : (d.items || []); } catch (_) { parsedItems = []; }
    state.editDocItems = parsedItems.map(it => ({
      code: String(it.code || ''),
      name: String(it.name || ''),
      qty: Number(it.qty || 1),
      unit: String(it.unit || 'งาน'),
      unitPrice: Number(it.unitPrice || 0),
      discount: Number(it.discountAmount != null ? it.discountAmount : (it.discount || 0))
    }));
    if (!state.editDocItems.length) {
      state.editDocItems = [{ code: '', name: 'ค่าบริการติดตั้ง/อุปกรณ์', qty: 1, unit: 'งาน', unitPrice: Number(d.Before_VAT || d.Subtotal || 0), discount: 0 }];
    }
    const catOpts = ((state.boot && state.boot.catalog) || []).map(c => `<option value="${PCT.esc(c.id)}">${PCT.esc(c.nameTh)} (฿${PCT.fmtMoney(c.price || 0)})</option>`).join('');

    $('adm-modal-body').innerHTML = `
      <div class="adm-modal-top">
        <div>
          <h3 style="margin:0;">✏️ แก้ไขเอกสารใบกำกับภาษี / ใบเสร็จ (${PCT.esc(d.Doc_No)})</h3>
          <div style="font-size:12px;color:var(--muted);">แก้ไขข้อมูลลูกค้า ที่อยู่ วันที่ เลข SO และรายการบรรทัดในบิลได้ครบในหน้าเดียว (Admin & Manager)</div>
        </div>
        <button type="button" class="adm-close-btn" onclick="AdminApp.closeModal()">✕ ปิด</button>
      </div>
      <div class="form-grid">
        <div class="field"><label>วันที่เอกสาร *</label><input id="eddoc-date" type="date" class="input" value="${PCT.esc(normIsoDate(d.Doc_Date) || PCT.todayStr())}" /></div>
        <div class="field"><label>เลข Order อ้างอิง (SO)</label><input id="eddoc-so" class="input" value="${PCT.esc(d.SO_Number || '')}" style="text-transform:uppercase;font-weight:700;" /></div>
        <div class="field"><label>ชื่อลูกค้า / นิติบุคคล *</label><input id="eddoc-name" class="input" value="${PCT.esc(d.Customer_Name || '')}" /></div>
        <div class="field"><label>เบอร์โทรลูกค้า</label><input id="eddoc-phone" class="input" value="${PCT.esc(PCT.fmtPhone(d.Customer_Phone) || '')}" placeholder="08x-xxx-xxxx" /></div>
        <div class="field"><label>เลขประจำตัวผู้เสียภาษี (13 หลัก)</label><input id="eddoc-tax" class="input" maxlength="13" value="${PCT.esc(String(d.Customer_Tax_ID || '').replace(/^'+/, ''))}" /></div>
        <div class="field"><label>สาขา</label><input id="eddoc-branch" class="input" value="${PCT.esc(d.Branch_Code || 'สำนักงานใหญ่')}" /></div>
      </div>
      <div class="field"><label>ที่อยู่สำหรับออกใบกำกับภาษี</label><textarea id="eddoc-addr" class="input" rows="2" placeholder="บ้านเลขที่ หมู่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์">${PCT.esc(d.Customer_Address || '')}</textarea></div>

      <div style="border:1px solid #BAE6FD;background:#F0F9FF;border-radius:10px;padding:12px;margin:10px 0;">
        <div style="font-weight:800;font-size:13px;color:#0F4C81;margin-bottom:8px;">🧾 รายการสินค้า / บริการในเอกสาร</div>
        <div class="toolbar">
          <select id="eddoc-pick-cat" class="input" style="flex:1;">${catOpts}</select>
          <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.addEditDocFromCatalog()">➕ เพิ่มจากราคากลาง</button>
          <button type="button" class="btn btn-ghost btn-sm" style="background:#fff;" onclick="AdminApp.addEditDocBlank()">➕ เพิ่มแถวเปล่า</button>
        </div>
        <div id="eddoc-lines-wrap"></div>
        <div class="form-grid" style="margin-top:8px;">
          <div class="field"><label>ส่วนลดท้ายบิล (บาท)</label><input id="eddoc-disc" type="number" step="0.01" min="0" class="input" value="${Number(d.Discount_Amount || 0)}" oninput="AdminApp.renderEditDocTotals()" /></div>
          <div class="field"><label>หมายเหตุบนเอกสาร</label><input id="eddoc-note" class="input" value="${PCT.esc(d.Note || '')}" /></div>
        </div>
        <div id="eddoc-totals-preview" style="text-align:right;font-size:13px;font-weight:700;color:#0F4C81;"></div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="AdminApp.submitEditDocCustomer('${PCT.esc(d.Doc_No)}', ${idx})">💾 บันทึกการแก้ไขเอกสาร</button>
      </div>`;
    renderEditDocLines();
    $('adm-modal').classList.remove('hidden');
  }

  function renderEditDocLines() {
    const wrap = $('eddoc-lines-wrap');
    if (!wrap) return;
    wrap.innerHTML = state.editDocItems.map((it, i) => `
      <div style="display:grid;grid-template-columns:2fr .65fr .65fr .95fr .8fr auto;gap:6px;margin-bottom:6px;align-items:center;">
        <input class="input" value="${PCT.esc(it.name)}" placeholder="รายการ" oninput="AdminApp.setEditDocField(${i},'name',this.value)" />
        <input class="input" type="number" step="0.5" min="0" value="${it.qty}" title="จำนวน" oninput="AdminApp.setEditDocField(${i},'qty',Number(this.value))" />
        <input class="input" value="${PCT.esc(it.unit)}" placeholder="หน่วย" oninput="AdminApp.setEditDocField(${i},'unit',this.value)" />
        <input class="input" type="number" step="0.01" min="0" value="${it.unitPrice}" title="ราคา/หน่วย" oninput="AdminApp.setEditDocField(${i},'unitPrice',Number(this.value))" />
        <input class="input" type="number" step="0.01" min="0" value="${it.discount || 0}" placeholder="ส่วนลด(฿)" title="ส่วนลดบรรทัดนี้ (บาท)" oninput="AdminApp.setEditDocField(${i},'discount',Number(this.value))" />
        <button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="AdminApp.removeEditDocLine(${i})">✕</button>
      </div>`).join('');
    renderEditDocTotals();
  }

  function renderEditDocTotals() {
    const el = $('eddoc-totals-preview');
    if (!el) return;
    const sub = PCT.round2(state.editDocItems.reduce((s, it) => s + Math.max(0, Number(it.qty || 0) * Number(it.unitPrice || 0) - Number(it.discount || 0)), 0));
    const disc = Math.min(sub, Math.max(0, Number(($('eddoc-disc') && $('eddoc-disc').value) || 0)));
    const beforeVat = PCT.round2(sub - disc);
    const vat = PCT.round2(beforeVat * 0.07);
    const grand = PCT.round2(beforeVat + vat);
    el.innerHTML = `รวมเป็นเงิน: ฿${PCT.fmtMoney(sub)} | มูลค่าก่อนภาษี: ฿${PCT.fmtMoney(beforeVat)} | VAT 7%: ฿${PCT.fmtMoney(vat)} | <span style="font-size:15px;color:#059669;">ยอดสุทธิ: ฿${PCT.fmtMoney(grand)}</span>`;
  }

  async function submitEditDocCustomer(docNo, idx) {
    const customerName = $('eddoc-name').value.trim();
    if (!customerName) return PCT.toast('กรุณากรอกชื่อลูกค้า', 'error');
    const items = state.editDocItems.filter(it => it.name && Number(it.qty) > 0).map(it => ({
      code: it.code || '',
      name: it.name.trim(),
      qty: Number(it.qty || 0),
      unit: it.unit || 'งาน',
      unitPrice: Number(it.unitPrice || 0),
      discountAmount: Number(it.discount || 0),
      discount: Number(it.discount || 0)
    }));
    if (!items.length) return PCT.toast('ต้องมีรายการอย่างน้อย 1 บรรทัด', 'error');

    const payload = {
      docNo,
      docDate: $('eddoc-date').value || PCT.todayStr(),
      soNumber: $('eddoc-so').value.trim().toUpperCase(),
      customerName,
      customerPhone: PCT.fmtPhone($('eddoc-phone').value.trim()),
      customerTaxId: $('eddoc-tax').value.trim(),
      branchCode: $('eddoc-branch').value.trim() || 'สำนักงานใหญ่',
      customerAddress: $('eddoc-addr').value.trim(),
      discountAmount: Number($('eddoc-disc').value || 0),
      note: $('eddoc-note').value.trim(),
      items
    };
    let res = await PCT.api('updateDocumentFull', payload);
    if (!res.ok && String(res.error || '').toLowerCase().includes('unknown action')) {
      res = await PCT.api('updateDocumentCustomer', payload);
    }
    if (!res.ok) return PCT.toast(res.error || 'บันทึกไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`✅ อัปเดตเอกสาร ${docNo} เรียบร้อยแล้ว!`, 'success');
    await loadDocuments();
    if (state.currentPrintDoc && state.currentPrintDoc.Doc_No === docNo) {
      const updated = state.docs.find(x => x.Doc_No === docNo);
      if (updated) openPrintDoc(updated);
    }
  }

  const PRINT_COPY_SETS = {
    full5: [
      { id: 'orig_ti', kind: 'tax_invoice', copyCorner: 'สำหรับลูกค้า客户联', titleTh: 'ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า', titleEn: 'ORIGINAL TAX INVOICE / ORIGINAL DELIVERY ORDER' },
      { id: 'orig_rc', kind: 'receipt', copyCorner: 'สำหรับลูกค้า客户联', titleTh: 'ต้นฉบับใบเสร็จรับเงิน', titleEn: 'ORIGINAL RECEIPT' },
      { id: 'copy_ti_acc', kind: 'tax_invoice', copyCorner: 'สำหรับบัญชี会计联', titleTh: 'สำเนาใบกำกับภาษี / ใบส่งสินค้า', titleEn: 'COPY TAX INVOICE / COPY DELIVERY ORDER' },
      { id: 'copy_rc_acc', kind: 'receipt', copyCorner: 'สำหรับบัญชี会计联', titleTh: 'สำเนาใบเสร็จรับเงิน', titleEn: 'COPY RECEIPT' },
      { id: 'copy_ti_co', kind: 'tax_invoice', copyCorner: 'สำหรับบริษัท公司留存', titleTh: 'สำเนาใบกำกับภาษี / ใบส่งสินค้า', titleEn: 'COPY TAX INVOICE / COPY DELIVERY ORDER' }
    ],
    customer2: [
      { id: 'orig_ti', kind: 'tax_invoice', copyCorner: 'สำหรับลูกค้า客户联', titleTh: 'ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า', titleEn: 'ORIGINAL TAX INVOICE / ORIGINAL DELIVERY ORDER' },
      { id: 'orig_rc', kind: 'receipt', copyCorner: 'สำหรับลูกค้า客户联', titleTh: 'ต้นฉบับใบเสร็จรับเงิน', titleEn: 'ORIGINAL RECEIPT' }
    ],
    orig1: [
      { id: 'orig_ti', kind: 'tax_invoice', copyCorner: 'สำหรับลูกค้า客户联', titleTh: 'ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า', titleEn: 'ORIGINAL TAX INVOICE / ORIGINAL DELIVERY ORDER' }
    ]
  };

  function formatShortDateDMYY(raw) {
    if (!raw) return '';
    const s = String(raw).trim().replace(/^'+/, '');
    if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(s)) return s;
    const iso = normIsoDate(raw);
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${Number(m[3])}/${Number(m[2])}/${m[1].slice(-2)}`;
    return s;
  }

  function buildPrintModelFromDoc(doc) {
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    let rawItems = [];
    try { rawItems = typeof doc.Items_JSON === 'string' ? JSON.parse(doc.Items_JSON) : (doc.items || []); } catch (e) {}
    const items = rawItems.map(it => {
      const qty = Number(it.qty || 0);
      const unitPrice = Number(it.unitPrice || 0);
      const discPct = Number(it.discountPct || 0);
      const discAmt = it.discountAmount != null ? Number(it.discountAmount) : PCT.round2(qty * unitPrice * (discPct / 100));
      const amount = PCT.round2(Math.max(0, qty * unitPrice - discAmt));
      const name = String(it.name || '') + (discPct > 0 ? ` (ส่วนลด ${discPct}%)` : '');
      return { name, qty, unit: String(it.unit || 'ชิ้น'), unitPrice, amount };
    });
    const subtotal = items.length ? PCT.round2(items.reduce((s, x) => s + x.amount, 0)) : Number(doc.Subtotal || 0);
    const discountAmount = Number(doc.Discount_Amount || 0);
    const discountPct = subtotal > 0 && discountAmount > 0 ? PCT.round2((discountAmount / subtotal) * 100) : 0;
    const beforeVat = doc.Before_VAT != null ? Number(doc.Before_VAT) : PCT.round2(Math.max(0, subtotal - discountAmount));
    const vatRate = Number(doc.VAT_Rate != null ? doc.VAT_Rate : 7);
    const vatAmount = doc.VAT_Amount != null ? Number(doc.VAT_Amount) : PCT.round2(beforeVat * (vatRate / 100));
    const grandTotal = doc.Grand_Total != null ? Number(doc.Grand_Total) : PCT.round2(beforeVat + vatAmount);
    const branchStr = String(doc.Branch_Code || 'สำนักงานใหญ่').trim();
    const isBranch = /สาขา|branch|\d{4,5}/i.test(branchStr) && !/สำนักงานใหญ่|head\s*office/i.test(branchStr);
    const payMethod = String(doc.Payment_Method || 'TRANSFER').toUpperCase();
    const docDateShort = formatShortDateDMYY(doc.Doc_Date || PCT.todayStr());
    return {
      compNameTh: comp.nameTh || 'บริษัท พรีซิชั่น คอมมิวนิเคชั่น เทคโนโลยี จำกัด',
      compNameEn: comp.nameEn || 'PRECISION COMMUNICATION TECHNOLOGY CO.,LTD.',
      compAddrTh: 'สำนักงานใหญ่ :เลขที่ 465-465/1-2 หมู่ที่ 3 ต.เทพารักษ์ อ.เมืองสมุทรปราการ จ.สมุทรปราการ 10270',
      compAddrEn: 'Head Office :No.465–465/1-2 Moo 3, Thepharak Subdistrict, Mueang Samut Prakan District, Samut Prakan 10270, Thailand',
      compTaxLine: `โทร. ${comp.phone || '-'}   fax. -   เลขประจำตัวผู้เสียภาษี/Tax ID ${String(comp.taxId || '0105568165636').replace(/^'/, '')} ( สำนักงานใหญ่/Head Office)`,
      docNo: String(doc.Doc_No || '-'),
      docDate: docDateShort,
      soNumber: String(doc.SO_Number || ''),
      custName: String(doc.Customer_Name || ''),
      custAddress: String(doc.Customer_Address || ''),
      custTaxId: String(doc.Customer_Tax_ID || '').replace(/^'/, ''),
      isHeadOffice: !isBranch,
      branchText: isBranch ? branchStr : '',
      items,
      subtotal,
      discountPct,
      discountAmount,
      beforeVat,
      vatRate,
      vatAmount,
      grandTotal,
      bahtText: String(doc.Baht_Text || PCT.thaiBahtText(grandTotal)),
      payMethod: payMethod === 'CASH' ? 'CASH' : (payMethod === 'CHEQUE' ? 'CHEQUE' : 'TRANSFER'),
      payDate: docDateShort,
      payAmountText: PCT.fmtMoney(grandTotal),
      chequeBank: '',
      chequeNo: '',
      chequeDate: '',
      paymentStatus: String(doc.Payment_Status || 'ACTIVE'),
      note: String(doc.Note || '')
    };
  }

  function renderSinglePrintPageHtml(m, spec, editMode) {
    const ce = editMode ? 'contenteditable="true"' : '';
    const isRc = spec.kind === 'receipt';
    const minRows = Math.max(14, m.items.length);
    const rowsHtml = [];
    for (let i = 0; i < minRows; i++) {
      const it = m.items[i];
      rowsHtml.push(`
        <tr>
          <td class="ctr" data-sync="item_${i}_no" ${ce}>${it ? (i + 1) : ''}</td>
          <td data-sync="item_${i}_name" ${ce}>${it ? PCT.esc(it.name) : ''}</td>
          <td class="ctr" data-sync="item_${i}_qty" data-calc="1" ${ce}>${it ? it.qty : ''}</td>
          <td class="ctr" data-sync="item_${i}_unit" ${ce}>${it ? PCT.esc(it.unit) : ''}</td>
          <td class="num" data-sync="item_${i}_price" data-calc="1" ${ce}>${it ? PCT.fmtMoney(it.unitPrice) : ''}</td>
          <td class="num" data-sync="item_${i}_amt" ${ce}>${it ? PCT.fmtMoney(it.amount) : ''}</td>
        </tr>`);
    }

    const leftFooterHtml = isRc
      ? `<div class="ti-pay-box">
          <div class="ti-pay-line">
            <span class="ti-chk" data-pay="CASH" onclick="AdminApp.togglePrintPayMethod('CASH')">${m.payMethod === 'CASH' ? 'X' : ''}</span>
            <span>现金 เงินสด วันที่</span>
            <span class="ti-dot-fill" style="min-width:74px;" data-sync="cashDate" ${ce}>${m.payMethod === 'CASH' ? PCT.esc(m.payDate) : ''}</span>
            <span>จำนวนเงิน</span>
            <span class="ti-dot-fill" style="min-width:76px;" data-sync="cashAmt" ${ce}>${m.payMethod === 'CASH' ? PCT.esc(m.payAmountText) : ''}</span>
            <span>บาท</span>
          </div>
          <div class="ti-pay-line">
            <span class="ti-chk" data-pay="TRANSFER" onclick="AdminApp.togglePrintPayMethod('TRANSFER')">${m.payMethod === 'TRANSFER' ? 'X' : ''}</span>
            <span>转账 เงินโอนวันที่/日期</span>
            <span class="ti-dot-fill" style="min-width:74px;" data-sync="payDate" ${ce}>${m.payMethod === 'TRANSFER' ? PCT.esc(m.payDate) : ''}</span>
            <span>จำนวนเงิน/金额</span>
            <span class="ti-dot-fill" style="min-width:76px;" data-sync="payAmt" ${ce}>${m.payMethod === 'TRANSFER' ? PCT.esc(m.payAmountText) : ''}</span>
            <span>บาท</span>
          </div>
          <div class="ti-pay-line">
            <span class="ti-chk" data-pay="CHEQUE" onclick="AdminApp.togglePrintPayMethod('CHEQUE')">${m.payMethod === 'CHEQUE' ? 'X' : ''}</span>
            <span>支票 เช็คธนาคาร/银行</span>
            <span class="ti-dot-fill" style="min-width:54px;" data-sync="chequeBank" ${ce}>${PCT.esc(m.chequeBank)}</span>
            <span>เลขที่/支票号</span>
            <span class="ti-dot-fill" style="min-width:54px;" data-sync="chequeNo" ${ce}>${PCT.esc(m.chequeNo)}</span>
          </div>
          <div class="ti-pay-line" style="padding-left:20px;">
            <span>ลงวันที่</span>
            <span class="ti-dot-fill" style="min-width:66px;" data-sync="chequeDate" ${ce}>${PCT.esc(m.chequeDate)}</span>
            <span>จำนวนเงิน</span>
            <span class="ti-dot-fill" style="min-width:76px;" data-sync="chequeAmt" ${ce}>${m.payMethod === 'CHEQUE' ? PCT.esc(m.payAmountText) : ''}</span>
            <span>บาท</span>
          </div>
        </div>`
      : `<div class="ti-notes">
          <div class="ti-notes-title">หมายเหตุ :</div>
          <div>1. ได้รับสินค้าตามรายการข้างบนนี้ไว้ถูกต้องแล้ว ถ้าสินค้าไม่เรียบร้อยต้องแจ้งภายใน 5 วัน มิฉะนั้นจะไม่รับผิดชอบใดๆ</div>
          <div>2. บริษัทฯจะออกใบเสร็จรับเงิน เมื่อได้มีการชำระเงินเรียบร้อยแล้ว บัญชีที่ค้างเกินกำหนด บริษัทฯจะคิดดอกเบี้ยในอัตราของธนาคาร</div>
          <div>3. โปรดสั่งจ่ายเช็คในนามของ"บริษัท พรีซิชั่น คอมมิวนิเคชั่น จํากัด" เท่านั้น</div>
          <div class="ti-notes-title">备注：</div>
          <div>1、已收到上述所列商品，如商品有问题需在5天内告知，否则将不承担任何责任。</div>
          <div>2、公司将在收到付款后开具收据。对于逾期账款，公司将按照银行的利率计算利息</div>
          <div>3、请将支票抬头仅开给"PRECISION COMMUNICATION TECHNOLOGY CO.,LTD."</div>
        </div>`;

    const sig1 = isRc ? 'ผู้รับเงิน/收款人' : 'ผู้รับสินค้า/收货人';
    const sig2 = isRc ? 'ผู้รับใบเสร็จ/签收人' : 'ผู้ส่งสินค้า/送货人';

    return `
      <div class="a4-page" data-copy-id="${spec.id}">
        ${m.paymentStatus === 'VOID' ? '<div style="position:absolute;top:40%;left:24%;font-size:74px;color:rgba(220,38,38,.2);font-weight:900;transform:rotate(-24deg);pointer-events:none;">ยกเลิก / VOID</div>' : ''}
        <div class="ti-head">
          <div class="ti-comp-block">
            <div class="ti-comp-th" data-sync="compNameTh" ${ce}>${PCT.esc(m.compNameTh)}</div>
            <div class="ti-comp-en" data-sync="compNameEn" ${ce}>${PCT.esc(m.compNameEn)}</div>
            <div class="ti-comp-addr" data-sync="compAddrTh" ${ce}>${PCT.esc(m.compAddrTh)}</div>
            <div class="ti-comp-addr" data-sync="compAddrEn" ${ce}>${PCT.esc(m.compAddrEn)}</div>
            <div class="ti-comp-addr" data-sync="compTaxLine" ${ce}>${PCT.esc(m.compTaxLine)}</div>
          </div>
          <div class="ti-copy-corner">
            <div>${PCT.esc(spec.copyCorner)}</div>
            <div class="ti-set-label">เอกสารออกเป็นชุด</div>
          </div>
        </div>

        <div class="ti-title-banner ${isRc ? 'is-receipt' : ''}">
          <div class="ti-title-th">${PCT.esc(spec.titleTh)}</div>
          <div class="ti-title-en">${PCT.esc(spec.titleEn)}</div>
        </div>

        <div class="ti-meta-wrap">
          <div>
            <div class="ti-meta-row">
              <span class="ti-meta-lbl">นามลูกค้า/Customer Name</span>
              <span class="ti-meta-val" data-sync="custName" ${ce}>${PCT.esc(m.custName)}</span>
            </div>
            <div class="ti-meta-row">
              <span class="ti-meta-lbl">ที่อยู่/Address</span>
              <span class="ti-meta-val" data-sync="custAddress" ${ce}>${PCT.esc(m.custAddress)}</span>
            </div>
            <div class="ti-branch-row">
              <span class="ti-meta-lbl">เลขประจำตัวผู้เสียภาษี/Tax ID</span>
              <span class="ti-meta-val" style="max-width:130px;" data-sync="custTaxId" ${ce}>${PCT.esc(m.custTaxId)}</span>
              <span class="ti-branch-opt">
                <span><span class="ti-chk" data-branch="HO" onclick="AdminApp.togglePrintBranch(true)">${m.isHeadOffice ? 'X' : ''}</span>สำนักงานใหญ่</span>
                <span class="ti-branch-sub">Head Office</span>
              </span>
              <span class="ti-branch-opt">
                <span><span class="ti-chk" data-branch="BR" onclick="AdminApp.togglePrintBranch(false)">${!m.isHeadOffice ? 'X' : ''}</span>สาขาที่ <span class="ti-dot-fill" style="min-width:34px;" data-sync="branchText" ${ce}>${PCT.esc(m.branchText)}</span></span>
                <span class="ti-branch-sub">Branch</span>
              </span>
            </div>
          </div>
          <div>
            <div class="ti-meta-row">
              <span class="ti-meta-lbl">เลขที่/No./编号</span>
              <span class="ti-meta-val" style="text-align:center;" data-sync="docNo" ${ce}>${PCT.esc(m.docNo)}</span>
            </div>
            <div class="ti-meta-row">
              <span class="ti-meta-lbl">วันที่/Date/日期</span>
              <span class="ti-meta-val" style="text-align:center;" data-sync="docDate" ${ce}>${PCT.esc(m.docDate)}</span>
            </div>
            ${m.soNumber ? `<div class="ti-meta-row"><span class="ti-meta-lbl">อ้างอิง/SO</span><span class="ti-meta-val" style="text-align:center;" data-sync="soNumber" ${ce}>${PCT.esc(m.soNumber)}</span></div>` : ''}
          </div>
        </div>

        <table class="ti-table ${isRc ? 'is-receipt' : ''}">
          <thead>
            <tr>
              <th style="width:9%;">ลำดับ<br/>No.序号</th>
              <th style="width:45%;">รายละเอียด<br/>Detail摘要</th>
              <th style="width:11%;">จำนวน<br/>Quantity数量</th>
              <th style="width:9%;">หน่วย<br/>Unit单位</th>
              <th style="width:13%;">ราคา/หน่วย<br/>Unit Price单价</th>
              <th style="width:13%;">จำนวนเงิน<br/>Amount金额</th>
            </tr>
          </thead>
          <tbody>${rowsHtml.join('')}</tbody>
        </table>

        <div class="ti-bottom-grid">
          <div>
            <div class="ti-baht-bar">
              <div class="ti-baht-lbl">ตัวอักษร./大写</div>
              <div class="ti-baht-val" data-sync="bahtText" ${ce}>(${PCT.esc(m.bahtText)})</div>
            </div>
            ${leftFooterHtml}
          </div>
          <div>
            <table class="ti-totals">
              <tr>
                <td class="t-lbl" colspan="2">รวมเงิน<br/>TOTAL/合计</td>
                <td class="t-val" data-sync="subtotal" ${ce}>${PCT.fmtMoney(m.subtotal)}</td>
              </tr>
              <tr>
                <td class="t-lbl">ส่วนลด<br/>DISCOUNT/折扣</td>
                <td class="t-pct" data-sync="discountPct" data-calc="1" ${ce}>${m.discountPct}%</td>
                <td class="t-val" data-sync="discountAmount" data-calc="1" ${ce}>${PCT.fmtMoney(m.discountAmount)}</td>
              </tr>
              <tr>
                <td class="t-lbl" colspan="2">มูลค่าสินค้าหลังหักส่วนลด<br/>TOTAL AMOUNT AFTER DISCOUNT/折扣后金额</td>
                <td class="t-val" data-sync="beforeVat" ${ce}>${PCT.fmtMoney(m.beforeVat)}</td>
              </tr>
              <tr>
                <td class="t-lbl">ภาษีมูลค่าเพิ่ม<br/>VAT/增值税</td>
                <td class="t-pct" data-sync="vatRate" data-calc="1" ${ce}>${m.vatRate}%</td>
                <td class="t-val" data-sync="vatAmount" ${ce}>${PCT.fmtMoney(m.vatAmount)}</td>
              </tr>
              <tr class="t-grand">
                <td class="t-lbl" colspan="2">ยอดรวมสุทธิ<br/>GRAND TOTAL/合计</td>
                <td class="t-val" data-sync="grandTotal" ${ce}>${PCT.fmtMoney(m.grandTotal)}</td>
              </tr>
            </table>
          </div>
        </div>

        <div class="ti-cheque-clause">
          กรณีชำระด้วยเช็ค ใบเสร็จฯ นี้จะสมบูรณ์ต่อเมื่อบริษัทฯ ได้รับเงินแล้วเท่านั้น如以支票支付，只有在公司收到款项后，此收据方为有效
        </div>

        <div class="ti-sigs">
          <div class="ti-sig-box">
            <div class="ti-sig-line"></div>
            <div><strong>${sig1}</strong></div>
            <div>ลงวันที่/日期 ........../........../..........</div>
          </div>
          <div class="ti-sig-box">
            <div class="ti-sig-line"></div>
            <div><strong>${sig2}</strong></div>
            <div>ลงวันที่/日期 ........../........../..........</div>
          </div>
          <div class="ti-sig-box">
            <div class="ti-sig-co">ในนาม ${PCT.esc(m.compNameTh)}<br/>${PCT.esc(m.compNameEn)}</div>
            <div class="ti-sig-line" style="height:18px;"></div>
            <div><strong>ผู้มีอำนาจลงนาม/有权签字人</strong></div>
          </div>
        </div>
      </div>`;
  }

  function renderPrintPages() {
    const m = state.printModel;
    if (!m) return;
    const mode = state.printCopyMode || 'full5';
    const specs = PRINT_COPY_SETS[mode] || PRINT_COPY_SETS.full5;
    const pagesEl = $('print-pages');
    pagesEl.classList.toggle('print-editing', !!state.printEditMode);
    pagesEl.innerHTML = specs.map(spec => renderSinglePrintPageHtml(m, spec, !!state.printEditMode)).join('');
    if ($('print-edit-banner')) $('print-edit-banner').classList.toggle('hidden', !state.printEditMode);
    if ($('btn-toggle-print-edit')) {
      $('btn-toggle-print-edit').textContent = state.printEditMode ? '✅ เสร็จสิ้นการแก้ไข' : '✏️ แก้ไขข้อความในฟอร์ม';
      $('btn-toggle-print-edit').className = state.printEditMode ? 'btn btn-warning btn-sm' : 'btn btn-outline btn-sm';
    }
    if (!pagesEl._syncBound) {
      pagesEl._syncBound = true;
      pagesEl.addEventListener('input', onPrintFieldInput);
    }
  }

  function parseNumSafe(txt) {
    const n = parseFloat(String(txt || '').replace(/[^\d.-]/g, ''));
    return isNaN(n) ? 0 : n;
  }

  function syncDomValue(key, val, skipEl) {
    document.querySelectorAll(`#print-pages [data-sync="${key}"]`).forEach(el => {
      if (el !== skipEl) el.textContent = val;
    });
  }

  function onPrintFieldInput(e) {
    const el = e.target.closest('[data-sync]');
    if (!el || !state.printModel) return;
    const key = el.getAttribute('data-sync');
    const txt = el.textContent.trim();
    syncDomValue(key, txt, el);

    const m = state.printModel;
    const itemMatch = key.match(/^item_(\d+)_(no|name|qty|unit|price|amt)$/);
    if (itemMatch) {
      const idx = Number(itemMatch[1]);
      const fld = itemMatch[2];
      while (m.items.length <= idx) m.items.push({ name: '', qty: 0, unit: '', unitPrice: 0, amount: 0 });
      if (fld === 'name') m.items[idx].name = txt;
      else if (fld === 'unit') m.items[idx].unit = txt;
      else if (fld === 'qty') m.items[idx].qty = parseNumSafe(txt);
      else if (fld === 'price') m.items[idx].unitPrice = parseNumSafe(txt);
      else if (fld === 'amt') m.items[idx].amount = parseNumSafe(txt);
      if (fld === 'qty' || fld === 'price') {
        m.items[idx].amount = PCT.round2(m.items[idx].qty * m.items[idx].unitPrice);
        syncDomValue(`item_${idx}_amt`, m.items[idx].amount ? PCT.fmtMoney(m.items[idx].amount) : '', null);
        recalcPrintModelTotals();
      }
      return;
    }

    if (key === 'discountPct') {
      m.discountPct = parseNumSafe(txt);
      m.discountAmount = PCT.round2(m.subtotal * (m.discountPct / 100));
      syncDomValue('discountAmount', PCT.fmtMoney(m.discountAmount), null);
      recalcPrintModelTotals();
    } else if (key === 'discountAmount') {
      m.discountAmount = parseNumSafe(txt);
      m.discountPct = m.subtotal > 0 ? PCT.round2((m.discountAmount / m.subtotal) * 100) : 0;
      syncDomValue('discountPct', `${m.discountPct}%`, null);
      recalcPrintModelTotals();
    } else if (key === 'vatRate') {
      m.vatRate = parseNumSafe(txt);
      recalcPrintModelTotals();
    } else if (key === 'bahtText') {
      m.bahtText = txt.replace(/^\(|\)$/g, '');
    } else if (key in m) {
      m[key] = txt;
    }
  }

  function recalcPrintModelTotals() {
    const m = state.printModel;
    if (!m) return;
    m.subtotal = PCT.round2(m.items.reduce((s, it) => s + Number(it.amount || 0), 0));
    m.beforeVat = PCT.round2(Math.max(0, m.subtotal - Number(m.discountAmount || 0)));
    m.vatAmount = PCT.round2(m.beforeVat * (Number(m.vatRate || 0) / 100));
    m.grandTotal = PCT.round2(m.beforeVat + m.vatAmount);
    m.bahtText = PCT.thaiBahtText(m.grandTotal);
    m.payAmountText = PCT.fmtMoney(m.grandTotal);
    syncDomValue('subtotal', PCT.fmtMoney(m.subtotal), null);
    syncDomValue('beforeVat', PCT.fmtMoney(m.beforeVat), null);
    syncDomValue('vatAmount', PCT.fmtMoney(m.vatAmount), null);
    syncDomValue('grandTotal', PCT.fmtMoney(m.grandTotal), null);
    syncDomValue('bahtText', `(${m.bahtText})`, null);
    if (m.payMethod === 'TRANSFER') syncDomValue('payAmt', m.payAmountText, null);
    if (m.payMethod === 'CASH') syncDomValue('cashAmt', m.payAmountText, null);
    if (m.payMethod === 'CHEQUE') syncDomValue('chequeAmt', m.payAmountText, null);
  }

  function togglePrintEditMode() {
    state.printEditMode = !state.printEditMode;
    renderPrintPages();
  }

  function onPrintCopyModeChange(mode) {
    state.printCopyMode = mode || 'full5';
    renderPrintPages();
  }

  function togglePrintBranch(isHeadOffice) {
    if (!state.printModel) return;
    state.printModel.isHeadOffice = !!isHeadOffice;
    document.querySelectorAll('#print-pages [data-branch="HO"]').forEach(el => { el.textContent = isHeadOffice ? 'X' : ''; });
    document.querySelectorAll('#print-pages [data-branch="BR"]').forEach(el => { el.textContent = !isHeadOffice ? 'X' : ''; });
  }

  function togglePrintPayMethod(method) {
    if (!state.printModel) return;
    state.printModel.payMethod = method;
    document.querySelectorAll('#print-pages [data-pay]').forEach(el => {
      el.textContent = el.getAttribute('data-pay') === method ? 'X' : '';
    });
  }

  function openPrintDoc(doc) {
    state.currentPrintDoc = doc;
    state.printModel = buildPrintModelFromDoc(doc);
    state.printCopyMode = 'full5';
    state.printEditMode = false;
    if ($('print-copy-mode')) $('print-copy-mode').value = 'full5';
    renderPrintPages();
    $('print-overlay').classList.remove('hidden');
  }

  function buildDocPayloadFromPrintModel(doc, m) {
    if (!m) return doc;
    const cleanItems = (m.items || []).filter(it => (it.name && it.name.trim()) || Number(it.qty) > 0 || Number(it.amount) > 0);
    return Object.assign({}, doc || {}, {
      Doc_No: m.docNo,
      Doc_Date: m.docDate,
      SO_Number: m.soNumber,
      Customer_Name: m.custName,
      Customer_Address: m.custAddress,
      Customer_Tax_ID: m.custTaxId,
      Branch_Code: m.isHeadOffice ? 'สำนักงานใหญ่' : (m.branchText || 'สาขา'),
      Items_JSON: JSON.stringify(cleanItems.map(it => ({
        name: it.name, qty: it.qty, unit: it.unit || 'ชิ้น', unitPrice: it.unitPrice, discountPct: 0, discountAmount: 0
      }))),
      Subtotal: m.subtotal,
      Discount_Pct: m.discountPct,
      Discount_Amount: m.discountAmount,
      Before_VAT: m.beforeVat,
      VAT_Rate: m.vatRate,
      VAT_Amount: m.vatAmount,
      Grand_Total: m.grandTotal,
      Baht_Text: m.bahtText,
      Payment_Method: m.payMethod,
      Pay_Date: m.payDate,
      Cheque_Bank: m.chequeBank,
      Cheque_No: m.chequeNo,
      Cheque_Date: m.chequeDate
    });
  }

  function downloadDocXlsx(doc, opts) {
    if (!doc || !window.PCTExport) return PCT.toast('ไม่พบข้อมูลเอกสารหรือตัวสร้าง Excel', 'error');
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    const mode = (opts && opts.copyMode) || 'full5';
    const blob = PCTExport.buildTaxInvoiceXlsx(doc, comp, { copyMode: mode });
    const safeDoc = String(doc.Doc_No || 'TI').replace(/[^\w-]/g, '');
    const safeSo = String(doc.SO_Number || '').replace(/[^\w-]/g, '');
    const suffix = mode === 'customer2' ? 'CustomerSet2' : (mode === 'orig1' ? 'OriginalTaxInvoice' : 'FullSet5');
    PCTExport.downloadBlob(blob, `${safeDoc}${safeSo ? '_' + safeSo : ''}_${suffix}.xlsx`);
    PCT.toast(`ดาวน์โหลด Excel (.xlsx) ชุด ${doc.Doc_No} แล้ว`, 'success');
  }

  function downloadDocXlsxByIdx(idx) {
    if (state.docs[idx]) downloadDocXlsx(state.docs[idx], { copyMode: 'full5' });
  }

  function downloadCurrentPrintXlsx() {
    if (!state.currentPrintDoc) return;
    const mergedDoc = buildDocPayloadFromPrintModel(state.currentPrintDoc, state.printModel);
    downloadDocXlsx(mergedDoc, { copyMode: state.printCopyMode || 'full5' });
  }

  /* ============================================================
   * FEISHU / LARK FULL-ROW (18+ COLUMNS) DYNAMIC MAPPER + IN-CELL IMAGE AUTO-PASTER
   * Target Sheet: https://mi-p.feishu.cn/sheets/ByETsEvWuhIPVRtSu7McB3TWnTg?sheet=WHY0De
   * ============================================================ */
  const FEISHU_SHEET_URL_DEFAULT = 'https://mi-p.feishu.cn/sheets/ByETsEvWuhIPVRtSu7McB3TWnTg?sheet=WHY0De';
  const STORAGE_FEISHU_HEADERS = 'pct.v35.feishuHeaders';
  const STORAGE_FEISHU_START_IDX = 'pct.v35.feishuStartIdx';

  const DEFAULT_FEISHU_18_HEADERS = [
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

  // Parse TSV header row copied directly from Feishu Sheets (handles quoted multiline cells cleanly!)
  function parseFeishuHeaderTsv(raw) {
    const s = String(raw || '').trim();
    if (!s) return [];
    const cells = [];
    let cur = '', inQuotes = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inQuotes) {
        if (ch === '"') {
          if (s[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = false;
        } else {
          cur += (ch === '\r' || ch === '\n') ? ' ' : ch;
        }
      } else {
        if (ch === '"' && !cur.trim()) {
          inQuotes = true;
        } else if (ch === '\t') {
          cells.push(cur.replace(/\s+/g, ' ').trim());
          cur = '';
        } else if (ch === '\r' || ch === '\n') {
          break; // Stop at end of first copied header row
        } else {
          cur += ch;
        }
      }
    }
    if (cur.trim() || cells.length) cells.push(cur.replace(/\s+/g, ' ').trim());
    return cells.filter(Boolean);
  }

  function getActiveFeishuHeaders() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_FEISHU_HEADERS) || 'null');
      if (Array.isArray(saved) && saved.length >= 3) return saved;
    } catch (_) {}
    return DEFAULT_FEISHU_18_HEADERS.slice();
  }

  function resolveFeishuColumnSpec(headerRaw, colIdx, j, f, byTag, otherPhotos, probDesc) {
    const h = String(headerRaw || '').replace(/\s+/g, ' ').trim();
    const hl = h.toLowerCase();
    const cat = String((j && j.Category) || 'air').toLowerCase();
    const grand = Number((j && j.Grand_Total) || 0);
    const linkedDoc = String((j && j.Linked_Doc_No) || '').trim();
    const custTax = String((j && j.Customer_Tax_ID) || '').replace(/^'+/, '').trim();

    const fileCol = (key, item, prefix) => ({
      idx: colIdx, key, col: h, type: 'file', item: item || null, prefix
    });
    const textCol = (key, text) => ({
      idx: colIdx, key, col: h, type: 'text', text: String(text == null || text === '' ? 'No' : text)
    });
    const skipCol = (key) => ({
      idx: colIdx, key, col: h, type: 'skip', text: '(ข้าม — ไม่เขียนทับ)'
    });

    // 1. Common Closing Columns (check specific form titles BEFORE generic 'service charge'!)
    if (/service\s*charge\s*form|服务收费表/.test(hl)) {
      const stmt = byTag.SERVICE_CHARGE_IMG || null;
      return fileCol('serviceChg', grand > 0 ? stmt : stmt, 'ServiceChargeForm');
    }
    if (/service\s*charge|\bhave\s*\/\s*no\s*have\b/.test(hl)) {
      return textCol('hasServiceCharge', grand > 0 ? 'Have' : 'No have');
    }
    if (/total\s*price|总价/.test(hl)) {
      return textCol('totalPrice', grand > 0 ? String(grand) : '0');
    }
    if (/time\s*consuming|耗时/.test(hl)) return skipCol('timeConsuming');
    if (/reason\s*for\s*overtime|超时原因/.test(hl)) return skipCol('overtimeReason');
    if (/old\s*unit\s*from\s*cx/.test(hl)) {
      return textCol('oldUnitCx', (f && f.Old_Unit_Cx) || (j && j.Old_Unit_Cx) || 'No have');
    }
    if (/qa\s*not\s*pass|不通过原因/.test(hl)) {
      const qaR = String((j && j.QA_Result) || '').trim();
      const reason = String((j && j.QA_Not_Pass_Reason) || '').trim();
      if (qaR === 'Not Pass' || reason) return textCol('qaNotPassReason', reason || 'No');
      return skipCol('qaNotPassReason');
    }
    if (/qa\s*result|质检结果/.test(hl)) {
      const qaR = String((j && j.QA_Result) || ((j && (j.Review_Status === 'APPROVED' || j.Review_Status === 'INVOICED')) ? 'Pass' : (j && j.Review_Status === 'QA_NOT_PASS' ? 'Not Pass' : ''))).trim();
      return qaR ? textCol('qaResult', qaR) : skipCol('qaResult');
    }

    if (/mi\s*home|是否连接米家/.test(hl)) {
      return fileCol('miHome', byTag.MI_HOME_APP, 'MiHome');
    }
    if (/satisfaction|服务满意表/.test(hl)) {
      if (f && (f.Survey_Cx_Not_Home === 'ใช่' || f.Survey_Cx_Not_Home === true || f.Survey_Cx_Not_Home === 'CX not at home')) {
        return textCol('satisfaction', 'CX not at home');
      }
      const sv = byTag.SURVEY_PHOTO || (f && f.Survey_Photo_URL ? { tag: 'SURVEY_PHOTO', url: f.Survey_Photo_URL, label: 'SatisfactionForm' } : null);
      return fileCol('satisfaction', sv, 'SatisfactionForm');
    }
    if (/service\s*order\s*signature|风险确认/.test(hl)) {
      return fileCol('riskSig', byTag.RISK_WAIVER_IMG, 'ServiceOrderSignature');
    }
    if (/problem\s*description|问题描述/.test(hl)) {
      return textCol('probDesc', probDesc || 'No');
    }
    if (/user\s*manual|phone\s*number\s*on|用户号码注册/.test(hl)) {
      return fileCol('lineOa', byTag.LINE_OA_PHOTO, 'LineOA_Manual');
    }
    if (/cleaning\s*the\s*room|video\s*of\s*cleaning|清洁视频/.test(hl)) {
      return fileCol('cleaning', byTag.CLEANING_VIDEO, 'Cleaning');
    }
    if (/invoice\s*no|发票单号/.test(hl)) {
      const slip = byTag.SLIP || (j && j.Slip_Drive_URL ? { tag: 'SLIP', url: j.Slip_Drive_URL, label: 'Payment Slip' } : null);
      if (slip && slip.url) return fileCol('invoiceSlip', slip, 'InvoiceSlip');
      return textCol('invoiceNo', linkedDoc || 'No');
    }
    if (/tax\s*no|税号/.test(hl)) {
      return textCol('taxNo', linkedDoc || custTax || 'No');
    }
    if (/รูปอื่นๆ|other\s*photo/.test(hl)) {
      return { idx: colIdx, key: 'others', col: h, type: 'multi', items: otherPhotos, prefix: 'Other' };
    }

    // 2. Washing Machine (WM) Front Checklist (Yes / No) & Photo Columns
    if (/wire\s*and\s*plug|电源线.*wm/.test(hl)) {
      return textCol('wmWirePlug', cat === 'washer' ? (f.WM_Wire_Plug || 'No') : 'No');
    }
    if (/water\s*system|进排水.*wm/.test(hl)) {
      return textCol('wmWater', cat === 'washer' ? (f.WM_Water_System || 'No') : 'No');
    }
    if (/\(wm\)|washing\s*machine|洗衣机/.test(hl)) {
      if (/bolt|螺栓/.test(hl)) return fileCol('wmBolts', cat === 'washer' ? byTag.WM_BOLTS : null, 'WM_Bolts');
      if (/run|operation|test|试机/.test(hl)) return fileCol('wmOp', cat === 'washer' ? byTag.WM_OPERATION : null, 'WM_Operation');
      return fileCol('wmFull', cat === 'washer' ? byTag.WM_FULL_VIEW : null, 'WM_Full');
    }

    // 3. Air Conditioner (AC) Specific Photo Columns (when admin calibrates from left-side AC columns!)
    if (/indoor|\bidu\b|室内机/.test(hl)) {
      return fileCol('acIdu', cat === 'air' ? byTag.IDU_16C : null, 'AC_IDU');
    }
    if (/outdoor|\bodu\b|室外机/.test(hl)) {
      return fileCol('acOdu', cat === 'air' ? byTag.ODU_WIDE : null, 'AC_ODU');
    }
    if (/vacuum|抽真空/.test(hl) && !/robot|扫地/.test(hl)) {
      return fileCol('acVacuum', cat === 'air' ? byTag.VACUUM_APP : null, 'AC_Vacuum');
    }
    if (/\bsn\b|serial|序列号/.test(hl)) {
      if (/\(ac\)/.test(hl)) return fileCol('acSn', cat === 'air' ? byTag.REMOTE_SN : null, 'AC_SN');
      return fileCol('prodSn', byTag.REMOTE_SN || byTag.PRODUCT_SN || null, 'Product_SN');
    }

    // 4. Fridge / TV / Robot Vacuum Columns (if present on left side of sheet=WHY0De)
    if (/fridge|refrigerator|冰箱/.test(hl)) {
      if (/level|clearance|调平/.test(hl)) return fileCol('frLevel', cat === 'fridge' ? byTag.FR_LEVEL : null, 'FR_Level');
      return fileCol('frFull', cat === 'fridge' ? byTag.FR_FULL_VIEW : null, 'FR_Full');
    }
    if (/\btv\b|television|电视|vesa/.test(hl)) {
      if (/mount|vesa|bracket|壁挂/.test(hl)) return fileCol('tvMount', cat === 'tv' ? byTag.TV_MOUNT : null, 'TV_Mount');
      return fileCol('tvScreen', cat === 'tv' ? byTag.TV_SCREEN_TEST : null, 'TV_Screen');
    }
    if (/robot|omni|扫地/.test(hl)) {
      if (/test|return|回充/.test(hl)) return fileCol('vcTest', cat === 'vacuum' ? byTag.VC_TEST_DOCK : null, 'VC_Test');
      return fileCol('vcDock', cat === 'vacuum' ? byTag.VC_DOCK_POS : null, 'VC_Dock');
    }

    // 5. Left-side metadata columns -> default to SKIP so existing Xiaomi order info is never overwritten
    return skipCol('skip_' + colIdx);
  }

  function mapJobToFeishu9Cols(j, f, photos, customRiskNote) {
    const byTag = {};
    (photos || []).forEach(p => { if (p && p.tag && p.url) byTag[p.tag] = p; });
    const knownMainTags = new Set([
      'MI_HOME_APP', 'SURVEY_PHOTO', 'RISK_WAIVER_IMG',
      'LINE_OA_PHOTO', 'CLEANING_VIDEO', 'SERVICE_CHARGE_IMG', 'SLIP'
    ]);
    const otherPhotos = (photos || []).filter(p => p && p.url && !knownMainTags.has(p.tag));
    const probDesc = String(customRiskNote || (f && f.Custom_Risk_Note) || '').trim() || 'No';
    const headers = getActiveFeishuHeaders();
    return headers.map((hdr, idx) => resolveFeishuColumnSpec(hdr, idx, j, f, byTag, otherPhotos, probDesc));
  }

  function getFeishuStartColIndex(cols) {
    const saved = Number(localStorage.getItem(STORAGE_FEISHU_START_IDX) || 0);
    if (!isNaN(saved) && saved >= 0 && saved < cols.length) return saved;
    return 0;
  }

  function buildGuaranteedFeishuMediaUrl(rawUrl, mayBeVideo) {
    const fid = extractDriveFileId(rawUrl);
    if (!fid) return String(rawUrl || '');
    const apiBase = PCT.getApiUrl();
    if (apiBase && apiBase.startsWith('http')) {
      const sep = apiBase.includes('?') ? '&' : '?';
      return `${apiBase}${sep}action=feishuMedia&fileId=${encodeURIComponent(fid)}`;
    }
    return toDirectPublicImageUrl(rawUrl, mayBeVideo);
  }

  const FEISHU_KEY_TO_MEDIA_TAG = {
    miHome: { tag: 'MI_HOME_APP', label: 'Connected to Mi Home App？', accept: 'image/*' },
    satisfaction: { tag: 'SURVEY_PHOTO', label: 'SatisfactionForm', accept: 'image/*' },
    riskSig: { tag: 'RISK_WAIVER_IMG', label: 'Service Order Signature', accept: 'image/*' },
    lineOa: { tag: 'LINE_OA_PHOTO', label: 'Phone number on the User Manual', accept: 'image/*' },
    cleaning: { tag: 'CLEANING_VIDEO', label: 'Video of cleaning the room', accept: 'video/*,image/*' },
    serviceChg: { tag: 'SERVICE_CHARGE_IMG', label: 'Service Charge Form', accept: 'image/*' },
    invoiceSlip: { tag: 'SLIP', label: 'Invoice No (Slip)', accept: 'image/*' },
    acIdu: { tag: 'IDU_16C', label: 'IDU (AC)', accept: 'image/*' },
    acOdu: { tag: 'ODU_WIDE', label: 'ODU (AC)', accept: 'image/*' },
    acVacuum: { tag: 'VACUUM_APP', label: 'Vacuum (AC)', accept: 'image/*' },
    acSn: { tag: 'REMOTE_SN', label: 'SN (AC)', accept: 'image/*' },
    prodSn: { tag: 'PRODUCT_SN', label: 'Product SN', accept: 'image/*' }
  };

  function isVideoMediaItem(item, colKey) {
    if (!item || !item.url) return false;
    if (item.type === 'video' || item.isVideo) return true;
    const u = String(item.url || '');
    if (/\.(mp4|mov|webm|m4v|3gp)(\?|$)/i.test(u)) return true;
    if (colKey === 'cleaning' && u.includes('drive.google.com/file/d/')) return true;
    return false;
  }

  function toPublicDriveVideoLink(rawUrl) {
    const fid = extractDriveFileId(rawUrl);
    if (!fid) return String(rawUrl || '');
    return `https://drive.google.com/file/d/${fid}/view?usp=sharing`;
  }

  function buildFeishuQaPanelHtml(idx, j, f, photos, customRiskNote) {
    const cols = mapJobToFeishu9Cols(j, f, photos, customRiskNote);
    const otherPhotos = (photos || []).filter(p => p && p.url && !['MI_HOME_APP','SURVEY_PHOTO','RISK_WAIVER_IMG','LINE_OA_PHOTO','CLEANING_VIDEO','SERVICE_CHARGE_IMG','SLIP'].includes(p.tag));
    state._lastFeishuCols = { idx, job: j, cols, otherPhotos };
    const startIdx = getFeishuStartColIndex(cols);
    const activeCount = cols.length - startIdx;
    const startColName = (cols[startIdx] && cols[startIdx].col) || cols[0].col;

    return `
      <div style="background:#F0FDF4;border:1.5px solid #10B981;border-radius:12px;padding:12px;margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div>
            <div style="font-size:13.5px;font-weight:800;color:#065F46;">🚀 ส่งรูป+ข้อมูลเข้าแถว Feishu อัตโนมัติ (${cols.length} คอลัมน์ — รูปฝังในเซลล์ + ลิงก์วิดีโอสาธารณะ)</div>
            <div style="font-size:11.5px;color:#047857;">รองรับชีท Xiaomi <code>WHY0De</code> • วิดีโอทำความสะอาดวางเป็นลิงก์สาธารณะอัตโนมัติ (เปิดดูได้ทันทีไม่ต้องขอสิทธิ์)</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <a href="${FEISHU_SHEET_URL_DEFAULT}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;background:#fff;">🔗 เปิดชีท Feishu (WHY0De)</a>
            <button type="button" class="btn btn-ghost btn-sm" style="background:#fff;" onclick="AdminApp.openFeishuHeaderCalibrateModal()">⚙️ ตั้งค่าหัวคอลัมน์ Feishu</button>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;background:#fff;border:1px solid #A7F3D0;border-radius:10px;padding:10px 12px;margin-bottom:10px;">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <label style="font-size:12px;font-weight:700;color:#0F4C81;margin:0;">จุดเริ่มต้นวาง:</label>
            <select id="feishu-start-col" class="input" style="padding:6px 10px;font-size:12px;max-width:290px;" onchange="AdminApp.onFeishuStartColChange(this.value)">
              ${cols.map((c, ci) => `<option value="${ci}" ${ci === startIdx ? 'selected' : ''}>คอลัมน์ที่ ${ci + 1}: ${PCT.esc(c.col)} (${cols.length - ci} ช่อง)</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-success btn-sm" style="padding:8px 14px;" onclick="AdminApp.copyForFeishuAutoPaster()">⚡ ส่งเคสนี้เข้า Extension (${activeCount} ช่อง)</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.downloadFeishuZip('all')">📦 ZIP ทั้งเคส (${(photos || []).length})</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:8px;">
          ${cols.map((c, ci) => {
            const dimStyle = ci < startIdx ? 'opacity:0.48;' : '';
            if (c.type === 'skip') {
              return `
                <div style="background:#F8FAFC;border:1px dashed #CBD5E1;border-radius:8px;padding:8px;font-size:11.5px;${dimStyle}">
                  <div style="font-weight:700;color:#64748B;">#${ci + 1} ${PCT.esc(c.col)}</div>
                  <div style="margin-top:4px;"><span class="badge badge-gray">⏭️ กด Tab ข้าม (ไม่เขียนทับ)</span></div>
                </div>`;
            }
            if (c.type === 'text') {
              return `
                <div style="background:#fff;border:1px solid #BAE6FD;border-radius:8px;padding:8px;font-size:11.5px;${dimStyle}">
                  <div style="font-weight:700;color:#0F4C81;">#${ci + 1} ${PCT.esc(c.col)}</div>
                  <div style="margin-top:4px;display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <strong style="color:#0F172A;word-break:break-word;">${PCT.esc(c.text || 'No')}</strong>
                    <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 7px;font-size:10.5px;" onclick="AdminApp.copyFeishuText(${ci})">📋 Copy</button>
                  </div>
                </div>`;
            }
            if (c.type === 'multi') {
              return `
                <div style="background:#fff;border:1px solid #E2E8F0;border-radius:8px;padding:8px;font-size:11.5px;${dimStyle}">
                  <div style="font-weight:700;color:#0F4C81;">#${ci + 1} ${PCT.esc(c.col)} (${c.items.length})</div>
                  <div style="margin-top:4px;color:#475569;">${c.items.length ? c.items.map(it => `<a href="${PCT.esc(toDirectPublicImageUrl(it.url))}" target="_blank">${PCT.esc(it.tag)}</a>`).join(', ') : '<span class="badge badge-gray">No</span>'}</div>
                </div>`;
            }
            const has = Boolean(c.item && c.item.url);
            const isVid = has && isVideoMediaItem(c.item, c.key);
            const directUrl = has ? (isVid ? toPublicDriveVideoLink(c.item.url) : toDirectPublicImageUrl(c.item.url, c.key === 'cleaning')) : '';
            const uploadMeta = FEISHU_KEY_TO_MEDIA_TAG[c.key] || null;
            const uploadBtnHtml = uploadMeta
              ? `<button type="button" class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:10px;" title="อัปโหลดหรือเปลี่ยนไฟล์ช่องนี้" onclick="AdminApp.triggerAdminUploadJobMedia(${idx}, '${uploadMeta.tag}', '${PCT.esc(uploadMeta.label)}', '${uploadMeta.accept}')">📤 ${has ? 'เปลี่ยน' : 'แนบ'}</button>`
              : '';
            const regenSvcBtnHtml = (c.key === 'serviceChg')
              ? `<button type="button" class="btn btn-outline btn-sm" style="padding:2px 6px;font-size:10px;background:#EFF6FF;" title="วาดรูปใบสรุปราคาใหม่ตามยอดปัจจุบัน ฿${PCT.fmtMoney(j.Grand_Total || 0)}" onclick="AdminApp.regenerateJobServiceChargeImg(${idx})">🔄 วาดใหม่</button>`
              : '';
            return `
              <div style="background:#fff;border:1.5px solid ${has ? '#86EFAC' : '#E2E8F0'};border-radius:8px;padding:8px;font-size:11.5px;${dimStyle}">
                <div style="font-weight:700;color:#0F4C81;">#${ci + 1} ${PCT.esc(c.col)}</div>
                <div style="margin-top:5px;display:flex;justify-content:space-between;align-items:center;gap:4px;flex-wrap:wrap;">
                  ${has
                    ? `<a href="${PCT.esc(directUrl)}" target="_blank" style="color:#059669;font-weight:700;text-decoration:none;">✅ ${isVid ? '🎬 ลิงก์วิดีโอ' : 'เปิดรูป'}</a>
                       <div style="display:flex;gap:3px;flex-wrap:wrap;">
                         ${isVid
                           ? `<button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px;font-size:10.5px;" onclick="AdminApp.copyFeishuLink(${ci})">🔗 Copy ลิงก์</button>`
                           : `<button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px;font-size:10.5px;" onclick="AdminApp.copyFeishuImage(${ci})">🖼️ Copy รูป</button>`}
                         ${regenSvcBtnHtml}
                         ${uploadBtnHtml}
                       </div>`
                    : `<span class="badge badge-gray">No</span>
                       <div style="display:flex;gap:3px;flex-wrap:wrap;">
                         ${regenSvcBtnHtml}
                         ${uploadBtnHtml}
                         <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:10px;" onclick="AdminApp.copyLiteralNo()">📋 No</button>
                       </div>`}
                </div>
              </div>`;
          }).join('')}
        </div>
      </div>`;
  }

  function onFeishuStartColChange(val) {
    localStorage.setItem(STORAGE_FEISHU_START_IDX, String(Number(val || 0)));
    if (state._lastFeishuCols && state._lastFeishuCols.idx != null) {
      inspectJob(state._lastFeishuCols.idx);
    }
  }

  function copyLiteralNo() {
    navigator.clipboard.writeText('No').then(() => PCT.toast('คัดลอก "No" แล้ว', 'success'));
  }

  function openFeishuHeaderCalibrateModal() {
    const cur = getActiveFeishuHeaders();
    const curIdx = state._lastFeishuCols ? state._lastFeishuCols.idx : null;
    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 8px;">⚙️ ตั้งค่าลำดับหัวคอลัมน์จากชีท Feishu (WHY0De)</h3>
      <p style="font-size:12.5px;color:#334155;line-height:1.6;margin:0 0 10px;">
        หากด้านซ้ายก่อนหน้า <code>Wire and plug in (WM)</code> มีคอลัมน์รูปแอร์ (AC) / ตู้เย็น / ทีวี ให้คุณลากคลุม<strong>แถวหัวตารางใน Feishu</strong> ตั้งแต่คอลัมน์แรกที่ต้องการเริ่มวางไปจนถึง <code>Tax No. 税号</code> กด <strong>Ctrl+C</strong> แล้วนำมาวาง (Ctrl+V) ในกล่องด้านล่าง ระบบจะจับคู่ทุกคอลัมน์อัตโนมัติ!
      </p>
      <div class="field">
        <label>วางหัวตารางที่ Copy มาจาก Feishu (คั่นด้วย Tab หรือบรรทัดละ 1 คอลัมน์):</label>
        <textarea id="feishu-hdr-tsv" class="input" rows="5" placeholder="ลากคลุมหัวคอลัมน์ใน Feishu กด Ctrl+C แล้วกด Ctrl+V วางที่นี่...">${PCT.esc(cur.join('\t'))}</textarea>
      </div>
      <div style="font-size:12px;color:var(--muted);margin-bottom:10px;">ปัจจุบันตั้งไว้ ${cur.length} คอลัมน์: ${PCT.esc(cur.map((h, i) => `${i + 1}.${h}`).join(' | '))}</div>
      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.resetFeishuHeadersDefault(${curIdx})">🔄 รีเซ็ตเป็นค่าเริ่มต้น 18 คอลัมน์ (WM → Tax No.)</button>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-ghost" onclick="${curIdx != null ? `AdminApp.inspectJob(${curIdx})` : 'AdminApp.closeModal()'}">ยกเลิก</button>
          <button type="button" class="btn btn-success" onclick="AdminApp.saveFeishuHeaderCalibration(${curIdx})">💾 บันทึกลำดับคอลัมน์</button>
        </div>
      </div>`;
    $('adm-modal').classList.remove('hidden');
  }

  function saveFeishuHeaderCalibration(returnJobIdx) {
    const raw = ($('feishu-hdr-tsv') && $('feishu-hdr-tsv').value) || '';
    let parsed = raw.includes('\t') ? parseFeishuHeaderTsv(raw) : raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (parsed.length < 3) return PCT.toast('กรุณาวางหัวคอลัมน์อย่างน้อย 3 คอลัมน์ขึ้นไป', 'error');
    localStorage.setItem(STORAGE_FEISHU_HEADERS, JSON.stringify(parsed));
    localStorage.setItem(STORAGE_FEISHU_START_IDX, '0');
    PCT.toast(`✅ บันทึกลำดับหัวตาราง Feishu แล้ว (${parsed.length} คอลัมน์)!`, 'success');
    if (returnJobIdx != null) inspectJob(returnJobIdx);
    else closeModal();
  }

  function resetFeishuHeadersDefault(returnJobIdx) {
    localStorage.removeItem(STORAGE_FEISHU_HEADERS);
    localStorage.setItem(STORAGE_FEISHU_START_IDX, '0');
    PCT.toast('รีเซ็ตเป็น 18 คอลัมน์มาตรฐาน (Wire and plug in WM → Tax No.) แล้ว', 'info');
    if (returnJobIdx != null) inspectJob(returnJobIdx);
    else closeModal();
  }

  function extractDriveFileId(url) {
    const s = String(url || '');
    const m = s.match(/\/d\/([a-zA-Z0-9_-]+)/) || s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    return m ? m[1] : '';
  }

  function toDirectPublicImageUrl(url, mayBeVideo) {
    const fid = extractDriveFileId(url);
    if (!fid) return String(url || '');
    if (mayBeVideo && String(url || '').indexOf('drive.google.com') >= 0) {
      return `https://drive.google.com/file/d/${fid}/view?usp=sharing`;
    }
    return `https://lh3.googleusercontent.com/d/${fid}`;
  }

  function base64ToUint8Array(b64) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  async function copyFeishuRowTsv() {
    const ctx = state._lastFeishuCols;
    if (!ctx) return;
    PCT.toast('กำลังดึงรูปภาพทั้งแถวเพื่อวางลง Feishu (ช่องที่ไม่ได้แนบจะขึ้น No)...', 'info');

    const htmlCells = [];
    const plainCells = [];

    for (const c of ctx.cols) {
      if (c.type === 'skip') {
        htmlCells.push('<td></td>');
        plainCells.push('');
        continue;
      }
      if (c.type === 'text') {
        const val = String(c.text || '').replace(/[\t\r\n]+/g, ' ').trim() || 'No';
        htmlCells.push(`<td>${PCT.esc(val)}</td>`);
        plainCells.push(val);
        continue;
      }
      if (c.type === 'multi') {
        if (!c.items || !c.items.length) {
          htmlCells.push('<td>No</td>');
          plainCells.push('No');
          continue;
        }
        const imgsHtml = [];
        const urlsPlain = [];
        for (const it of c.items) {
          const direct = toDirectPublicImageUrl(it.url);
          urlsPlain.push(direct);
          const fid = extractDriveFileId(it.url);
          if (fid) {
            const res = await PCT.api('fetchDriveFileBase64', { fileId: fid });
            if (res.ok && res.base64 && String(res.mimeType || '').startsWith('image/')) {
              imgsHtml.push(`<img src="data:${res.mimeType};base64,${res.base64}" />`);
              continue;
            }
          }
          imgsHtml.push(`<img src="${PCT.esc(direct)}" />`);
        }
        htmlCells.push(`<td>${imgsHtml.join(' ')}</td>`);
        plainCells.push(urlsPlain.join(' | '));
        continue;
      }

      // Single file column
      if (!c.item || !c.item.url) {
        htmlCells.push('<td>No</td>');
        plainCells.push('No');
        continue;
      }
      const fid = extractDriveFileId(c.item.url);
      const direct = toDirectPublicImageUrl(c.item.url, c.key === 'cleaning');
      if (fid) {
        const res = await PCT.api('fetchDriveFileBase64', { fileId: fid });
        if (res.ok && res.base64 && String(res.mimeType || '').startsWith('image/')) {
          htmlCells.push(`<td><img src="data:${res.mimeType};base64,${res.base64}" /></td>`);
          plainCells.push(direct);
          continue;
        }
      }
      htmlCells.push(`<td><a href="${PCT.esc(direct)}">${PCT.esc(direct)}</a></td>`);
      plainCells.push(direct);
    }

    const htmlStr = `<table><tr>${htmlCells.join('')}</tr></table>`;
    const plainStr = plainCells.join('\t');

    try {
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([htmlStr], { type: 'text/html' }),
            'text/plain': new Blob([plainStr], { type: 'text/plain' })
          })
        ]);
        PCT.toast('✅ Copy แถว 9 คอลัมน์ (รูปภาพจริง + No) แล้ว! คลิกช่อง Connected to Mi Home App？ ใน Feishu แล้วกด Ctrl+V ได้เลย', 'success');
        return;
      }
    } catch (_) {}

    navigator.clipboard.writeText(plainStr).then(
      () => PCT.toast('คัดลอกแถว 9 คอลัมน์ (ลิงก์รูปตรง + No) แล้ว! กด Ctrl+V วางใน Feishu ได้เลย', 'success'),
      () => PCT.toast('คัดลอกไม่สำเร็จ', 'error')
    );
  }

  async function downloadChromeExtensionZip() {
    const btn = (typeof event !== 'undefined' && event && event.currentTarget) ? event.currentTarget : null;
    const oldTxt = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังดาวน์โหลด...'; }
    try {
      const url = './tools/PCT-Suite-Helper-v4.1.zip?v=410';
      const resp = await fetch(url, { cache: 'no-store' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = 'PCT-Suite-Helper-v4.1.zip';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(objUrl); }, 1500);
      PCT.toast('✅ ดาวน์โหลด PCT Suite Helper v4.1 แล้ว! แตกไฟล์แล้วเลือกโฟลเดอร์ PCT-Suite-Helper ใน chrome://extensions', 'success');
    } catch (e) {
      PCT.toast('เกิดข้อผิดพลาดในการดาวน์โหลด: ' + e.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = oldTxt; }
    }
  }

  function copyForFeishuAutoPaster() {
    const ctx = state._lastFeishuCols;
    if (!ctx) return;
    const j = ctx.job || {};
    const startIdx = getFeishuStartColIndex(ctx.cols);
    const activeCols = ctx.cols.slice(startIdx);
    const startColName = (activeCols[0] && activeCols[0].col) || 'ช่องแรก';
    const packet = {
      version: '4.1',
      feishuUrl: FEISHU_SHEET_URL_DEFAULT,
      apiUrl: (typeof PCT !== 'undefined' && PCT.getApiUrl) ? PCT.getApiUrl() : '',
      adminToken: (state.session && state.session.token) || '',
      soNumber: j.SO_Number || j.Job_ID || '',
      category: j.Category || 'air',
      customerName: j.Customer_Name || '',
      startColumn: startColName,
      cols: activeCols.map(c => {
        if (c.type === 'skip') return { key: c.key, col: c.col, type: 'skip', text: '' };
        if (c.type === 'text') return { key: c.key, col: c.col, type: 'text', text: String(c.text || '').trim() || 'No' };
        if (c.type === 'multi') {
          return {
            key: c.key, col: c.col, type: 'multi',
            urls: (c.items || []).map(it => toDirectPublicImageUrl(it.url)),
            proxyUrls: (c.items || []).map(it => buildGuaranteedFeishuMediaUrl(it.url, false))
          };
        }
        const has = Boolean(c.item && c.item.url);
        if (has && isVideoMediaItem(c.item, c.key)) {
          const publicVideoLink = toPublicDriveVideoLink(c.item.url);
          return {
            key: c.key,
            col: c.col,
            type: 'text',
            isVideoLink: true,
            text: publicVideoLink,
            url: publicVideoLink
          };
        }
        return {
          key: c.key,
          col: c.col,
          type: 'file',
          url: has ? toDirectPublicImageUrl(c.item.url, c.key === 'cleaning') : '',
          proxyUrl: has ? buildGuaranteedFeishuMediaUrl(c.item.url, c.key === 'cleaning') : ''
        };
      })
    };
    // 0. Persist on window + hidden DOM JSON node so Extension can ALWAYS read it even without MAIN world
    try { window.__PCT_LAST_FEISHU_PACKET__ = packet; } catch (_) {}
    try {
      let node = document.getElementById('pct-feishu-staged-json');
      if (!node) {
        node = document.createElement('script');
        node.id = 'pct-feishu-staged-json';
        node.type = 'application/json';
        document.body.appendChild(node);
      }
      node.textContent = JSON.stringify(packet);
    } catch (_) {}

    // 1. Direct push to Chrome Extension via tech-admin-bridge.js + ACK check
    let acked = false;
    const onAck = (ev) => {
      if (ev.data && ev.data.type === 'PCT_PUSH_CASE_ACK' && ev.data.ok) {
        acked = true;
        window.removeEventListener('message', onAck);
        PCT.toast(`✅ ส่งเคส ${j.SO_Number} (${activeCols.length} ช่อง) เข้า Extension สำเร็จแล้ว! สลับไปแท็บ Feishu วางได้เลย`, 'success');
      }
    };
    window.addEventListener('message', onAck);
    setTimeout(() => window.removeEventListener('message', onAck), 1200);
    try { window.postMessage({ type: 'PCT_PUSH_CASE_TO_EXT', packet }, '*'); } catch (_) {}
    try { window.dispatchEvent(new CustomEvent('pct:feishu-case', { detail: packet })); } catch (_) {}

    // 2. Also copy to clipboard for fallback & Auto-Paster
    const payloadStr = 'PCT_FEISHU_JOB:' + JSON.stringify(packet);
    navigator.clipboard.writeText(payloadStr).then(
      () => { if (!acked) PCT.toast(`⚡ ส่งเคส ${j.SO_Number} (${activeCols.length} ช่อง) เข้าคลิปบอร์ด & Extension แล้ว!`, 'success'); },
      () => { if (!acked) PCT.toast(`⚡ เตรียมเคส ${j.SO_Number} แล้ว — สลับไปแท็บ Feishu หรือกด "ดึงเคส" ใน Side Panel`, 'info'); }
    );
  }

  async function downloadAutoPasterTool() {
    if (!window.PCTExport) return PCT.toast('ไม่พบตัวสร้าง ZIP', 'error');
    PCT.toast('กำลังเตรียมไฟล์โปรแกรมช่วยวาง Feishu v4.0 (Windows)...', 'info');
    try {
      const [psResp, batResp] = await Promise.all([
        fetch('./tools/PCT-Feishu-AutoPaster.ps1?v=350'),
        fetch('./tools/Start-PCT-Feishu-AutoPaster.bat?v=350')
      ]);
      if (!psResp.ok || !batResp.ok) throw new Error('โหลดไฟล์โปรแกรมไม่สำเร็จ');
      const psText = await psResp.text();
      const batText = await batResp.text();
      const readme = [
        '======================================================',
        'PCT -> Feishu Auto-Paster v4.0 (18+ คอลัมน์ • รูปฝังในเซลล์)',
        'รองรับ: https://mi-p.feishu.cn/sheets/ByETsEvWuhIPVRtSu7McB3TWnTg?sheet=WHY0De',
        '======================================================',
        '',
        'วิธีใช้งาน (ไม่ต้องติดตั้งโปรแกรมเสริมใดๆ):',
        '1. แตกไฟล์ ZIP นี้ลงโฟลเดอร์ใดก็ได้บนเครื่องคอม',
        '2. ดับเบิลคลิกไฟล์ Start-PCT-Feishu-AutoPaster.bat (หน้าต่างเล็กจะลอยอยู่มุมขวาบนจอ)',
        '3. ในหน้า Admin (ตรวจใบงาน) เลือกจุดเริ่มต้นคอลัมน์ แล้วกดปุ่มเขียว "⚡ 1. ส่งแถวนี้เข้า Auto-Paster"',
        '4. กดปุ่ม "1. โหลดข้อมูลเคสจากคลิปบอร์ด" ในโปรแกรม (โหลดรูปจริงแปลงเป็น PNG มาตรฐานครบทุกช่อง)',
        '5. เปิดหน้า Feishu Sheet (WHY0De) ค้นหาแถวเลข ASTH... แล้วคลิก "ครั้งเดียว" ที่เซลล์เริ่มต้น (ห้ามดับเบิลคลิกเข้าโหมดพิมพ์)',
        '6. กดปุ่มสีเขียว "2. เริ่มวางอัตโนมัติลง Feishu" -> คลิกกลับไปที่เซลล์เริ่มต้นภายใน 3 วินาที',
        '   โปรแกรมจะวางรูปฝังในเซลล์ + พิมพ์ Have/No have + ราคา + กด Tab ข้ามช่อง QA ของ Xiaomi ให้อัตโนมัติจนครบทั้งแถว!',
        ''
      ].join('\r\n');

      const te = new TextEncoder();
      const zipBlob = PCTExport.buildZip([
        { name: 'PCT-Feishu-AutoPaster.ps1', data: new Uint8Array([0xEF, 0xBB, 0xBF, ...te.encode(psText)]) },
        { name: 'Start-PCT-Feishu-AutoPaster.bat', data: te.encode(batText) },
        { name: 'วิธีใช้งาน_v4.txt', data: new Uint8Array([0xEF, 0xBB, 0xBF, ...te.encode(readme)]) }
      ]);
      PCTExport.downloadBlob(zipBlob, 'PCT-Feishu-AutoPaster-v4-Windows.zip');
      PCT.toast('✅ ดาวน์โหลด PCT-Feishu-AutoPaster-v4-Windows.zip แล้ว! แตกไฟล์และดับเบิลคลิก Start-PCT-Feishu-AutoPaster.bat ได้เลย', 'success');
    } catch (e) {
      PCT.toast('เกิดข้อผิดพลาด: ' + e.message, 'error');
    }
  }

  function copyFeishuText(ci) {
    const ctx = state._lastFeishuCols;
    if (!ctx || !ctx.cols[ci]) return;
    navigator.clipboard.writeText(ctx.cols[ci].text || 'No').then(() => PCT.toast('คัดลอกข้อความแล้ว', 'success'));
  }

  function copyFeishuLink(ci) {
    const ctx = state._lastFeishuCols;
    if (!ctx || !ctx.cols[ci] || !ctx.cols[ci].item) return;
    const direct = toDirectPublicImageUrl(ctx.cols[ci].item.url, ctx.cols[ci].key === 'cleaning');
    navigator.clipboard.writeText(direct).then(() => PCT.toast('คัดลอกลิงก์รูปตรง (เปิดดูได้ไม่ต้องขอสิทธิ์) แล้ว', 'success'));
  }

  const _driveFileCache = new Map();
  let _zipBusy = false;

  async function fetchDriveFileCached(fileId) {
    if (!fileId) return { ok: false, error: 'Missing fileId' };
    if (_driveFileCache.has(fileId)) return _driveFileCache.get(fileId);
    const res = await PCT.api('fetchDriveFileBase64', { fileId });
    if (res && res.ok && res.base64) _driveFileCache.set(fileId, res);
    return res;
  }

  async function copyFeishuImage(ci) {
    const ctx = state._lastFeishuCols;
    if (!ctx || !ctx.cols[ci] || !ctx.cols[ci].item) return;
    const fileId = extractDriveFileId(ctx.cols[ci].item.url);
    if (!fileId) return PCT.toast('ไม่พบ Google Drive File ID', 'error');
    PCT.toast('กำลังดึงรูปเข้า Clipboard...', 'info');

    const buildPngBlob = async () => {
      const res = await fetchDriveFileCached(fileId);
      if (!res || !res.ok || !res.base64) throw new Error((res && res.error) || 'ดึงไฟล์ไม่สำเร็จ');
      if (!String(res.mimeType || '').startsWith('image/')) {
        throw new Error('ไฟล์นี้เป็นวิดีโอ (ไม่สามารถ Copy เป็นรูปได้ — กดโหลด ZIP หรือเปิดลิงก์แทน)');
      }
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = `data:${res.mimeType};base64,${res.base64}`;
      });
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth || img.width;
      cv.height = img.naturalHeight || img.height;
      cv.getContext('2d').drawImage(img, 0, 0);
      const pngBlob = await new Promise(r => cv.toBlob(r, 'image/png'));
      if (!pngBlob) throw new Error('แปลงรูปเป็น PNG ไม่สำเร็จ');
      return pngBlob;
    };

    try {
      // Pass Promise directly into ClipboardItem synchronously inside click gesture so 1st click always works!
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': buildPngBlob() })]);
        PCT.toast('✅ Copy รูปลง Clipboard แล้ว! กด Ctrl+V วางในเซลล์ Feishu ได้เลย', 'success');
        return;
      }
      throw new Error('เบราว์เซอร์ไม่รองรับ ClipboardItem');
    } catch (e) {
      PCT.toast(e.message || 'เบราว์เซอร์ไม่อนุญาต Copy รูปอัตโนมัติ', 'warning');
    }
  }

  async function downloadFeishuZip(scope) {
    if (_zipBusy) return PCT.toast('กำลังสร้างไฟล์ ZIP อยู่ กรุณารอสักครู่...', 'info');
    const ctx = state._lastFeishuCols;
    if (!ctx || !window.PCTExport) return;
    const btn = (typeof event !== 'undefined' && event && event.currentTarget) ? event.currentTarget : null;
    const oldTxt = btn ? btn.textContent : '';
    const targets = [];
    if (scope === 'others') {
      const others = ctx.otherPhotos || [];
      others.forEach((it, i) => {
        const fid = extractDriveFileId(it.url);
        if (fid) targets.push({ fid, name: `${String(i + 1).padStart(2, '0')}_${it.tag || 'Other'}.jpg` });
      });
    } else {
      const seenFid = new Set();
      ctx.cols.forEach((c, ci) => {
        if (c.type === 'file' && c.item && c.item.url) {
          const fid = extractDriveFileId(c.item.url);
          if (fid && !seenFid.has(fid)) {
            seenFid.add(fid);
            targets.push({ fid, name: `${String(ci + 1).padStart(2, '0')}_${c.prefix || c.key}_${c.item.tag || 'file'}` });
          }
        } else if (c.type === 'multi' && c.items) {
          c.items.forEach((it, i) => {
            const fid = extractDriveFileId(it.url);
            if (fid && !seenFid.has(fid)) {
              seenFid.add(fid);
              targets.push({ fid, name: `Other_${String(i + 1).padStart(2, '0')}_${it.tag || 'img'}` });
            }
          });
        }
      });
      (ctx.otherPhotos || []).forEach((it, i) => {
        const fid = extractDriveFileId(it.url);
        if (fid && !seenFid.has(fid)) {
          seenFid.add(fid);
          targets.push({ fid, name: `Product_${String(i + 1).padStart(2, '0')}_${it.tag || 'img'}` });
        }
      });
    }
    if (!targets.length) return PCT.toast('ไม่มีไฟล์สำหรับดาวน์โหลด ZIP', 'warning');
    _zipBusy = true;
    if (btn) { btn.disabled = true; btn.textContent = `⏳ กำลังเตรียม ZIP (0/${targets.length})...`; }
    PCT.toast(`กำลังเตรียมไฟล์ ZIP (${targets.length} ไฟล์)...`, 'info');

    try {
      const zipEntries = [];
      const BATCH_SIZE = 4;
      for (let i = 0; i < targets.length; i += BATCH_SIZE) {
        const chunk = targets.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(chunk.map(t => fetchDriveFileCached(t.fid).then(res => ({ t, res })).catch(() => ({ t, res: null }))));
        results.forEach(({ t, res }) => {
          if (res && res.ok && res.base64) {
            const ext = (res.mimeType && res.mimeType.includes('png')) ? '.png'
              : ((res.mimeType && res.mimeType.includes('mp4')) ? '.mp4'
                : ((res.mimeType && res.mimeType.includes('video')) ? '.mp4' : '.jpg'));
            const fname = /\.[a-z0-9]{2,4}$/i.test(t.name) ? t.name : (t.name + ext);
            zipEntries.push({ name: fname, data: base64ToUint8Array(res.base64) });
          }
        });
        if (btn) btn.textContent = `⏳ กำลังเตรียม ZIP (${Math.min(i + BATCH_SIZE, targets.length)}/${targets.length})...`;
      }
      if (!zipEntries.length) return PCT.toast('ไม่สามารถดึงไฟล์จาก Google Drive ได้ (กรุณาอัปเดต Apps Script เป็น v3)', 'error');
      const zipBlob = PCTExport.buildZip(zipEntries);
      const soSafe = String((ctx.job && ctx.job.SO_Number) || 'JOB').replace(/[^\w-]/g, '');
      PCTExport.downloadBlob(zipBlob, `${soSafe}_${scope === 'others' ? 'OtherPhotos' : 'AllFeishuMedia'}.zip`);
      PCT.toast(`✅ ดาวน์โหลด ZIP เรียบร้อย (${zipEntries.length} ไฟล์)`, 'success');
    } finally {
      _zipBusy = false;
      if (btn) { btn.disabled = false; btn.textContent = oldTxt; }
    }
  }

  /* ============================================================
   * 4. MAIN WAREHOUSE + CREATE NEW SKU (Admin #2) + VANS
   * ============================================================ */
  async function loadMatrix() {
    const res = await PCT.api('getInventoryMatrix');
    if (!res.ok) return PCT.toast(res.error, 'error');
    state.matrix = res;
    renderWarehouseTable();
    renderVansTable();
  }

  function renderWarehouseTable() {
    const q = (($('wh-search') && $('wh-search').value) || '').trim().toLowerCase();
    const stFilter = ($('wh-filter-status') && $('wh-filter-status').value) || '';
    const isMgr = PCT.isManager();
    const allWh = state.matrix.warehouse || [];
    const lowTotal = allWh.filter(w => Number(w.WH_On_Hand) <= Number(w.Min_Reorder_Qty)).length;
    const totalWhValue = allWh.reduce((s, w) => s + Number(w.WH_On_Hand || 0) * Number(w.WH_Unit_Cost || 0), 0);

    const list = allWh.filter(w => {
      const low = Number(w.WH_On_Hand) <= Number(w.Min_Reorder_Qty);
      if (stFilter === 'LOW' && !low) return false;
      if (stFilter === 'NORMAL' && low) return false;
      if (q && !`${w.Stock_SKU} ${w.Item_Name_TH} ${w.Item_Name_EN || ''} ${w.Item_Name_ZH || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if ($('wh-summary-bar')) {
      $('wh-summary-bar').innerHTML = `
        <div>แสดง <strong>${list.length}</strong> จาก <strong>${allWh.length}</strong> SKU (ของใกล้หมด <strong style="color:var(--danger);">${lowTotal}</strong> รายการ)</div>
        <div>มูลค่าสต็อกคลังกลางรวม: <strong style="color:var(--primary);">฿${PCT.fmtMoney(totalWhValue)}</strong></div>`;
    }

    $('wh-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>SKU</th><th>ชื่อสินค้า (TH / EN / ZH)</th><th>หน่วยคลัง → รถ</th><th class="num">ทุนคลัง / ทุนรถ</th><th class="num">คงเหลือคลัง</th><th class="num">จุดสั่งซื้อ</th><th>สถานะ</th>${isMgr ? '<th>จัดการ</th>' : ''}</tr></thead>
        <tbody>
          ${list.map(w => {
            const low = Number(w.WH_On_Hand) <= Number(w.Min_Reorder_Qty);
            const conv = Number(w.Conversion_Factor || 1);
            const whCost = Number(w.WH_Unit_Cost || 0);
            const vanCost = Number(w.Van_Unit_Cost || (conv > 0 ? whCost / conv : 0));
            return `
              <tr>
                <td><code>${PCT.esc(w.Stock_SKU)}</code></td>
                <td><strong>${PCT.esc(w.Item_Name_TH)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(w.Item_Name_EN || '')} ${PCT.esc(w.Item_Name_ZH || '')}</div></td>
                <td>1 ${PCT.esc(w.Unit)} = ${conv} ${PCT.esc(w.Van_Unit || w.Unit)}</td>
                <td class="num">฿${PCT.fmtMoney(whCost)} <div style="font-size:11px;color:var(--muted);">฿${PCT.fmtMoney(vanCost)}/${PCT.esc(w.Van_Unit || w.Unit)}</div></td>
                <td class="num"><strong>${w.WH_On_Hand}</strong> ${PCT.esc(w.Unit)}</td>
                <td class="num">${w.Min_Reorder_Qty}</td>
                <td><span class="badge ${low ? 'badge-red' : 'badge-green'}">${low ? 'ใกล้หมด' : 'ปกติ'}</span></td>
                ${isMgr ? `<td><button class="btn btn-outline btn-sm" onclick="AdminApp.openEditSkuModal('${PCT.esc(w.Stock_SKU)}')">✏️ แก้ไข</button></td>` : ''}
              </tr>`;
          }).join('') || `<tr><td colspan="${isMgr ? 8 : 7}" style="text-align:center;color:var(--muted);">ไม่พบรายการ SKU</td></tr>`}
        </tbody>
      </table>`;
  }

  function exportWarehouseCsv() {
    const list = state.matrix.warehouse || [];
    if (!list.length) return;
    const headers = ['Stock_SKU', 'Item_Name_TH', 'Item_Name_EN', 'Item_Name_ZH', 'Unit', 'Conversion_Factor', 'Van_Unit', 'WH_Unit_Cost', 'Van_Unit_Cost', 'WH_On_Hand', 'Min_Reorder_Qty', 'Status'];
    PCT.exportCsv(`PCT_WB2_Warehouse_${PCT.todayStr()}.csv`, headers, list.map(w => headers.map(h => w[h] != null ? w[h] : '')));
  }

  function openEditSkuModal(sku) {
    if (!PCT.isManager()) return PCT.toast(T('adm.manager_only'), 'error');
    const w = (state.matrix.warehouse || []).find(x => String(x.Stock_SKU).toUpperCase() === String(sku).toUpperCase());
    if (!w) return;
    const conv = Number(w.Conversion_Factor || 1);
    const whCost = Number(w.WH_Unit_Cost || 0);
    $('adm-modal-body').innerHTML = `
      <div class="adm-modal-top">
        <h3 style="margin:0;">✏️ แก้ไขข้อมูล SKU คลังกลาง: ${PCT.esc(w.Stock_SKU)} (Manager Only)</h3>
        <button type="button" class="adm-close-btn" onclick="AdminApp.closeModal()">✕ ปิด</button>
      </div>
      <div class="form-grid">
        <div class="field"><label>รหัส SKU</label><input id="es-sku" class="input" value="${PCT.esc(w.Stock_SKU)}" readonly /></div>
        <div class="field"><label>ชื่อสินค้า (ภาษาไทย) *</label><input id="es-th" class="input" value="${PCT.esc(w.Item_Name_TH || '')}" /></div>
        <div class="field"><label>ชื่อสินค้า (English)</label><input id="es-en" class="input" value="${PCT.esc(w.Item_Name_EN || '')}" /></div>
        <div class="field"><label>ชื่อสินค้า (中文)</label><input id="es-zh" class="input" value="${PCT.esc(w.Item_Name_ZH || '')}" /></div>
        <div class="field"><label>หน่วยคลังกลาง (Unit)</label><input id="es-unit" class="input" value="${PCT.esc(w.Unit || 'ชิ้น')}" /></div>
        <div class="field"><label>ตัวแปลงหน่วย (1 หน่วยคลัง = ? หน่วยรถ)</label><input id="es-conv" type="number" step="0.1" min="0.1" class="input" value="${conv}" oninput="AdminApp.previewEditSkuVanCost()" /></div>
        <div class="field"><label>หน่วยบนรถ (Van Unit)</label><input id="es-vunit" class="input" value="${PCT.esc(w.Van_Unit || w.Unit || 'ชิ้น')}" /></div>
        <div class="field">
          <label>ราคาทุนต่อหน่วยคลัง (฿)</label>
          <input id="es-cost" type="number" step="0.01" min="0" class="input" value="${whCost}" oninput="AdminApp.previewEditSkuVanCost()" />
          <span id="es-vcost-preview" style="font-size:11px;color:var(--primary);font-weight:700;">ทุนต่อหน่วยบนรถ: ฿${PCT.fmtMoney(whCost / Math.max(0.001, conv))}</span>
        </div>
        <div class="field"><label>จุดแจ้งเตือนสต็อกต่ำ (Min Reorder)</label><input id="es-min" type="number" min="0" class="input" value="${Number(w.Min_Reorder_Qty || 0)}" /></div>
        <div class="field"><label>ยอดคงเหลือคลังกลาง (หากแก้ ระบบจะบันทึก Stock Card อัตโนมัติ)</label><input id="es-qty" type="number" step="0.5" class="input" value="${Number(w.WH_On_Hand || 0)}" style="background:#FEF9C3;font-weight:700;" /></div>
      </div>
      <div class="field"><label>หมายเหตุการปรับแก้ (บันทึกลง Stock Card & Audit Log)</label><input id="es-reason" class="input" placeholder="เช่น ปรับราคาทุนล็อตใหม่ / ปรับยอดตรวจนับคลังกลาง" /></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="AdminApp.submitEditSku()">💾 บันทึกข้อมูล SKU</button>
      </div>`;
    $('adm-modal').classList.remove('hidden');
  }

  function previewEditSkuVanCost() {
    const c = Number(($('es-cost') && $('es-cost').value) || 0);
    const conv = Math.max(0.001, Number(($('es-conv') && $('es-conv').value) || 1));
    if ($('es-vcost-preview')) $('es-vcost-preview').textContent = `ทุนต่อหน่วยบนรถ: ฿${PCT.fmtMoney(c / conv)}`;
  }

  async function submitEditSku() {
    if (!PCT.isManager()) return PCT.toast(T('adm.manager_only'), 'error');
    const payload = {
      sku: $('es-sku').value.trim().toUpperCase(),
      nameTh: $('es-th').value.trim(),
      nameEn: $('es-en').value.trim(),
      nameZh: $('es-zh').value.trim(),
      unit: $('es-unit').value.trim() || 'ชิ้น',
      conversionFactor: Number($('es-conv').value || 1),
      vanUnit: $('es-vunit').value.trim() || 'ชิ้น',
      whUnitCost: Number($('es-cost').value || 0),
      minReorderQty: Number($('es-min').value || 0),
      whOnHand: Number($('es-qty').value || 0),
      adjustReason: $('es-reason').value.trim()
    };
    if (!payload.nameTh) return PCT.toast('กรุณากรอกชื่อสินค้าภาษาไทย', 'error');
    const res = await PCT.api('updateWarehouseSku', payload);
    if (!res.ok) return PCT.toast(res.error || 'บันทึก SKU ไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`✅ อัปเดตข้อมูล SKU ${payload.sku} เรียบร้อยแล้ว!`, 'success');
    loadMatrix();
  }

  function openCreateSkuModal() {
    const nextNum = (state.matrix.warehouse || []).length + 1;
    const suggested = 'CM' + String(nextNum).padStart(2, '0');
    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 10px;">➕ สร้าง SKU สินค้าใหม่ในคลังกลาง (WH-BANGNA)</h3>
      <div class="form-grid">
        <div class="field"><label>รหัส SKU * (เช่น ${suggested})</label><input id="ns-sku" class="input" value="${suggested}" style="text-transform:uppercase;font-weight:700;" /></div>
        <div class="field"><label>ชื่อสินค้า (ภาษาไทย) *</label><input id="ns-th" class="input" placeholder="เช่น ท่อทองแดง 1/4 นิ้ว" /></div>
        <div class="field"><label>ชื่อสินค้า (English)</label><input id="ns-en" class="input" placeholder="Copper Pipe 1/4 inch" /></div>
        <div class="field"><label>ชื่อสินค้า (中文)</label><input id="ns-zh" class="input" placeholder="1/4英寸铜管" /></div>
        <div class="field"><label>หน่วยคลังกลาง (Unit) *</label><input id="ns-unit" class="input" value="ชิ้น" /></div>
        <div class="field"><label>ตัวแปลงหน่วย (1 หน่วยคลัง = ? หน่วยบนรถ)</label><input id="ns-conv" type="number" step="0.1" min="0.1" class="input" value="1" oninput="AdminApp.previewSkuVanCost()" /></div>
        <div class="field"><label>หน่วยบนรถ (Van Unit) *</label><input id="ns-vunit" class="input" value="ชิ้น" /></div>
        <div class="field"><label>ราคาทุนต่อหน่วยคลัง (฿) — ใช้คำนวณต้นทุนทีม</label><input id="ns-cost" type="number" step="0.01" min="0" class="input" value="0" oninput="AdminApp.previewSkuVanCost()" /><span id="ns-vcost-preview" style="font-size:11px;color:var(--primary);font-weight:700;">ทุนต่อหน่วยบนรถ: ฿0.00</span></div>
        <div class="field"><label>สต็อกตั้งต้นคลังกลาง</label><input id="ns-qty" type="number" min="0" class="input" value="0" /></div>
        <div class="field"><label>จุดแจ้งเตือนสต็อกต่ำ (Min Reorder)</label><input id="ns-min" type="number" min="0" class="input" value="10" /></div>
        <div class="field"><label>เพดานเบิกตั้งต้นต่อรถ 1 คัน (Max Cap)</label><input id="ns-cap" type="number" min="0" class="input" value="10" /></div>
      </div>
      <div style="background:#EFF6FF;border:1px solid #93C5FD;border-radius:10px;padding:12px;margin:10px 0;">
        <label style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:13px;cursor:pointer;">
          <input type="checkbox" id="ns-link-cat" onchange="document.getElementById('ns-cat-box').classList.toggle('hidden', !this.checked)" />
          ผูกเข้าตารางราคากลาง (WB1) ให้ช่างเลือกคิดเงินลูกค้าหน้างานด้วย
        </label>
        <div id="ns-cat-box" class="hidden form-grid" style="margin-top:10px;">
          <div class="field"><label>หมวดหมู่ในแอปช่าง</label><select id="ns-cat" class="input"><option value="air">air (แอร์)</option><option value="washer">washer (เครื่องซักผ้า)</option><option value="oow">oow (นอกประกัน)</option></select></div>
          <div class="field"><label>ราคาขายลูกค้าต่อหน่วยบนรถ (฿)</label><input id="ns-sell" type="number" min="0" class="input" value="0" /></div>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-success" onclick="AdminApp.submitCreateSku()">✅ สร้าง SKU ใหม่เข้าคลัง</button>
      </div>`;
    $('adm-modal').classList.remove('hidden');
  }

  function previewSkuVanCost() {
    const c = Number($('ns-cost').value || 0);
    const conv = Math.max(0.001, Number($('ns-conv').value || 1));
    $('ns-vcost-preview').textContent = `ทุนต่อหน่วยบนรถ: ฿${PCT.fmtMoney(c / conv)}`;
  }

  async function submitCreateSku() {
    const sku = $('ns-sku').value.trim().toUpperCase();
    const nameTh = $('ns-th').value.trim();
    if (!sku || !nameTh) return PCT.toast('กรุณากรอกรหัส SKU และชื่อสินค้าไทย', 'error');
    const res = await PCT.api('createWarehouseSku', {
      sku, nameTh,
      nameEn: $('ns-en').value.trim(),
      nameZh: $('ns-zh').value.trim(),
      unit: $('ns-unit').value.trim() || 'ชิ้น',
      conversionFactor: Number($('ns-conv').value || 1),
      vanUnit: $('ns-vunit').value.trim() || 'ชิ้น',
      whUnitCost: Number($('ns-cost').value || 0),
      openingQty: Number($('ns-qty').value || 0),
      minReorderQty: Number($('ns-min').value || 10),
      defaultMaxCap: Number($('ns-cap').value || 10),
      linkToCatalog: $('ns-link-cat').checked,
      catalogCategory: $('ns-cat').value,
      sellingPrice: Number($('ns-sell').value || 0)
    });
    if (!res.ok) return PCT.toast(res.error || 'สร้าง SKU ไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`สร้าง SKU ${sku} เข้าคลังกลางและกระจายให้รถทุกคันเรียบร้อย!`, 'success');
    const b = await PCT.api('bootstrap');
    if (b.ok) state.boot = b;
    loadMatrix();
  }

  function getWhMetaForSku(sku) {
    const k = String(sku || '').trim().toUpperCase();
    const w = (state.matrix.warehouse || []).find(x => String(x.Stock_SKU || '').trim().toUpperCase() === k);
    const rules = PCT.CONFIRMABLE_STOCK_RULES || {};
    const seedMap = PCT.getSeedConsumMap ? PCT.getSeedConsumMap() : {};
    const r = rules[k] || null;
    const s = seedMap[k] || null;
    const conv = Number((w && w.Conversion_Factor) || (r && r.convFactor) || (s && s.convFactor) || 1);
    const whUnit = (w && w.Unit) || (r && r.whUnit) || (s && s.whUnit) || 'ชิ้น';
    const grpOrder = (r && r.group === 'MAIN_200') ? 1 : ((r && r.group === 'BULK_ROLL') || conv > 1 ? 2 : 3);
    const grpBadge = grpOrder === 1
      ? '<span class="badge badge-blue">หลัก ≥200฿</span>'
      : (grpOrder === 2 ? '<span class="badge badge-green">ยกม้วน/เส้น</span>' : '<span class="badge badge-gray">ทั่วไป</span>');
    return { conv, whUnit, grpOrder, grpBadge };
  }

  function getFilteredVanStockRows() {
    const plate = $('van-matrix-plate').value;
    const q = (($('van-matrix-search') && $('van-matrix-search').value) || '').trim().toLowerCase();
    const grpFilter = ($('van-filter-group') && $('van-filter-group').value) || '';
    const stkFilter = ($('van-filter-stock') && $('van-filter-stock').value) || '';
    return (state.matrix.vanBalances || [])
      .filter(r => r.Plate_No === plate && (!q || `${r.Stock_SKU} ${r.Item_Name}`.toLowerCase().includes(q)))
      .map(r => Object.assign({}, r, { _meta: getWhMetaForSku(r.Stock_SKU) }))
      .filter(r => {
        if (grpFilter && String(r._meta.grpOrder) !== grpFilter) return false;
        const cur = Number(r.Current_On_Van || 0);
        const cap = Number(r.Max_Cap || 0);
        if (stkFilter === 'HAS_STOCK' && !(cur > 0)) return false;
        if (stkFilter === 'NEED_REFILL' && !(cur < cap)) return false;
        if (stkFilter === 'LOW' && !(cap > 0 && cur <= cap * 0.3)) return false;
        if (stkFilter === 'ZERO_NEG' && !(cur <= 0)) return false;
        return true;
      })
      .sort((a, b) => a._meta.grpOrder - b._meta.grpOrder || String(a.Stock_SKU).localeCompare(String(b.Stock_SKU)));
  }

  function updateDirectVanSheetLink(plate) {
    const btn = $('btn-open-van-sheet');
    if (!btn) return;
    const gids = (state.matrix && state.matrix.vanSheetGids) || (state.boot && state.boot.vanSheetGids) || {};
    const gid = plate && gids[plate];
    const urls = getWorkbookUrls();
    const base = urls.wb6 || 'https://docs.google.com/spreadsheets/d/1z-4PJbWGgiffqCafRkF9vahrPIRPpA-udJBMnGO8fJ0/edit';
    btn.href = gid != null ? `${base}#gid=${gid}` : base;
    btn.textContent = plate ? `📘 เปิดชีทคัน ${plate}` : '📘 เปิดชีทสต็อกรถ';
  }

  function renderVansTable() {
    const plate = $('van-matrix-plate').value;
    updateDirectVanSheetLink(plate);
    const list = getFilteredVanStockRows();
    $('vans-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>SKU</th><th>กลุ่ม</th><th>อุปกรณ์</th><th class="num">ตั้งต้น</th><th class="num">เบิกเข้า</th><th class="num">ใช้จริง</th><th class="num">คืนคลัง</th><th class="num">คงเหลือ</th><th>แปลงหน่วยนับง่าย</th><th class="num">เพดาน</th><th class="num">เบิกได้อีก</th></tr></thead>
        <tbody>
          ${list.map(r => `
            <tr>
              <td><code>${PCT.esc(r.Stock_SKU)}</code></td>
              <td>${r._meta.grpBadge}</td>
              <td><strong>${PCT.esc(r.Item_Name)}</strong></td>
              <td class="num">${r.Opening_Qty}</td>
              <td class="num">${r.Total_Transfer_In}</td>
              <td class="num">${r.Total_Job_Used}</td>
              <td class="num">${r.Total_Return_Out}</td>
              <td class="num"><strong>${r.Current_On_Van}</strong> ${PCT.esc(r.Unit)}</td>
              <td style="font-weight:700;color:#065F46;background:#F0FDF4;">${PCT.esc(PCT.formatRollBalance(r.Current_On_Van, r._meta.conv, r._meta.whUnit, r.Unit))}</td>
              <td class="num">${r.Max_Cap}</td>
              <td class="num">${r.Available_To_Request}</td>
            </tr>`).join('') || '<tr><td colspan="11" style="text-align:center;color:var(--muted);">ไม่พบรายการตามตัวกรองที่เลือก</td></tr>'}
        </tbody>
      </table>`;
  }

  function exportVanStockExcel() {
    const plate = $('van-matrix-plate').value || 'ALL';
    const list = getFilteredVanStockRows();
    if (!list.length) return PCT.toast('ไม่มีรายการสต็อกให้ดาวน์โหลดตามตัวกรองที่เลือก', 'warning');
    const headers = ['ทะเบียนรถ', 'SKU', 'ชื่ออุปกรณ์/วัสดุ', 'ตั้งต้น', 'เบิกเข้า', 'ใช้จริง', 'คืนคลัง', 'คงเหลือ', 'หน่วย', 'แปลงหน่วยนับง่าย', 'เพดานเบิก', 'เบิกได้อีก', 'ยอดนับจริง (กรอกตรวจนับ)'];
    const rows = [
      headers,
      ...list.map(r => [
        r.Plate_No, r.Stock_SKU, r.Item_Name,
        Number(r.Opening_Qty || 0), Number(r.Total_Transfer_In || 0), Number(r.Total_Job_Used || 0),
        Number(r.Total_Return_Out || 0), Number(r.Current_On_Van || 0), r.Unit || '',
        PCT.formatRollBalance(r.Current_On_Van, r._meta.conv, r._meta.whUnit, r.Unit),
        Number(r.Max_Cap || 0), Number(r.Available_To_Request || 0), ''
      ])
    ];
    if (window.PCTExport && window.PCTExport.buildXlsx) {
      const blob = PCTExport.buildXlsx([{ name: ('Stock_' + plate).slice(0, 31), rows }]);
      PCTExport.downloadBlob(blob, `Stock_${plate}_${PCT.todayStr()}.xlsx`);
      PCT.toast(`📊 ดาวน์โหลด Excel สต็อกรถ ${plate} (${list.length} รายการ) เรียบร้อยแล้ว!`, 'success');
    } else {
      PCT.exportCsv(`Stock_${plate}_${PCT.todayStr()}.csv`, headers, rows.slice(1));
    }
  }

  async function syncVanStockSheets(targetPlate) {
    const wbTag = getWorkbookUrls().wb6Dedicated ? 'WB6' : 'WB2';
    PCT.toast(`⏳ กำลังสร้าง/อัปเดตแท็บชีทแยกตามทะเบียนรถใน ${wbTag}...`, 'info');
    const res = await PCT.api('syncVanStockSheets', { plate: targetPlate || 'ALL' });
    if (!res.ok) return PCT.toast(res.error || 'ซิงก์แท็บชีทไม่สำเร็จ', 'error');
    PCT.toast(`✅ สร้าง/อัปเดตแท็บชีทรายคันสำเร็จ (${res.count || 0} คัน)! เปิดดูและพิมพ์ยอดนับจริงใน ${wbTag} ได้เลย`, 'success');
  }

  async function importVanSheetAudit(targetPlate) {
    const wbTag = getWorkbookUrls().wb6Dedicated ? 'WB6' : 'WB2';
    const label = (!targetPlate || targetPlate === 'ALL') ? 'รถทุกคัน' : `รถทะเบียน ${targetPlate}`;
    if (!confirm(`ดึงตัวเลขช่อง "ยอดนับจริง (คอลัมน์ K)" ที่พิมพ์ไว้ในแท็บชีท ${wbTag} ของ ${label} มาบันทึกผลตรวจนับและปรับสต็อกระบบทันทีหรือไม่?`)) return;
    PCT.toast(`⏳ กำลังดึงยอดนับจริงจากชีท ${wbTag} (${label})...`, 'info');
    const res = await PCT.api('importVanSheetAudit', { plate: targetPlate || 'ALL' });
    if (!res.ok) return PCT.toast(res.error || 'ดึงยอดนับจริงไม่สำเร็จ', 'error');
    if (!res.totalChecked) {
      return PCT.toast(`ยังไม่มีตัวเลขกรอกไว้ในช่องสีเหลือง "ยอดนับจริง (คอลัมน์ K)" ของ ${label}`, 'warning');
    }
    PCT.toast(`✅ ซิงก์ยอดนับจริงสำเร็จ! ตรวจนับ ${res.totalChecked} รายการ | ปรับปรุงสต็อกต่าง ${res.adjustedCount} รายการ (${(res.processedPlates || []).join(', ')})`, 'success');
    await loadMatrix();
    if (state.page === 'audit') {
      loadAuditForm();
      loadAuditsHistory();
    }
  }

  function openStockInModal() {
    const rows = (state.matrix.warehouse || []).map(w => `
      <tr>
        <td><code>${PCT.esc(w.Stock_SKU)}</code> ${PCT.esc(w.Item_Name_TH)}</td>
        <td><input type="number" class="input po-qty" data-sku="${PCT.esc(w.Stock_SKU)}" min="0" placeholder="จำนวนเข้า" style="width:90px;" /></td>
        <td><input type="number" class="input po-cost" data-sku="${PCT.esc(w.Stock_SKU)}" min="0" value="${Number(w.WH_Unit_Cost || 0)}" placeholder="ทุน/หน่วยคลัง" style="width:105px;" /></td>
      </tr>`).join('');
    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 10px;">📦 รับสินค้าเข้าคลังกลาง (Stock-In PO — อัปเดตราคาทุนอัตโนมัติ)</h3>
      <div class="form-grid">
        <div class="field"><label>วันที่รับเข้า</label><input id="po-date" type="date" class="input" value="${PCT.todayStr()}" /></div>
        <div class="field"><label>ผู้จำหน่าย (Supplier)</label><input id="po-sup" class="input" placeholder="ชื่อร้าน/บริษัท" /></div>
      </div>
      <div class="table-wrap" style="max-height:340px;overflow-y:auto;">
        <table class="data-table"><thead><tr><th>SKU / สินค้า</th><th>จำนวนเข้า</th><th>ราคาทุน/หน่วยคลัง (฿)</th></tr></thead><tbody>${rows}</tbody></table>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-success" onclick="AdminApp.submitStockIn()">✅ บันทึกรับเข้าคลัง</button>
      </div>`;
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
    if (!items.length) return PCT.toast('กรอกจำนวนอย่างน้อย 1 รายการ', 'error');
    const res = await PCT.api('stockInPO', { date: $('po-date').value, supplier: $('po-sup').value.trim(), items });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    PCT.toast('รับสินค้าเข้าคลังและอัปเดตราคาทุนเรียบร้อย!', 'success');
    loadMatrix();
  }

  function openEditCapModal() {
    const plate = $('van-matrix-plate').value;
    const rows = (state.matrix.vanBalances || []).filter(r => r.Plate_No === plate).map(r => `
      <tr>
        <td><code>${PCT.esc(r.Stock_SKU)}</code> ${PCT.esc(r.Item_Name)}</td>
        <td><input type="number" class="input cap-open" data-sku="${PCT.esc(r.Stock_SKU)}" data-old="${r.Opening_Qty}" value="${r.Opening_Qty}" style="width:88px;" /></td>
        <td><input type="number" class="input cap-max" data-sku="${PCT.esc(r.Stock_SKU)}" data-old="${r.Max_Cap}" value="${r.Max_Cap}" style="width:88px;" /></td>
      </tr>`).join('');
    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 10px;">⚙️ ปรับสต็อกตั้งต้น & เพดานรถ ${PCT.esc(plate)}</h3>
      <div class="table-wrap" style="max-height:360px;overflow-y:auto;">
        <table class="data-table"><thead><tr><th>สินค้า</th><th>ตั้งต้น</th><th>เพดานสูงสุด</th></tr></thead><tbody>${rows}</tbody></table>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="AdminApp.saveVehicleCap('${PCT.esc(plate)}')">บันทึก</button>
      </div>`;
    $('adm-modal').classList.remove('hidden');
  }

  async function saveVehicleCap(plate) {
    const updates = [];
    document.querySelectorAll('.cap-max').forEach(inp => {
      const sku = inp.dataset.sku;
      const openInp = document.querySelector(`.cap-open[data-sku="${sku}"]`);
      const newMax = Number(inp.value || 0), oldMax = Number(inp.dataset.old || 0);
      const newOpen = Number(openInp.value || 0), oldOpen = Number(openInp.dataset.old || 0);
      if (newMax !== oldMax || newOpen !== oldOpen) {
        updates.push({ sku, maxCap: newMax, openingQty: newOpen, adjustOpeningDelta: newOpen !== oldOpen });
      }
    });
    if (!updates.length) return closeModal();
    const res = await PCT.api('updateVehicleCap', { plate, updates });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    PCT.toast('อัปเดตเพดานรถเรียบร้อย', 'success');
    loadMatrix();
  }

  /* ============================================================
   * 6-8. TRANSFERS (INSPECT & ADJUST), LEDGER & AUDIT
   * ============================================================ */
  function parseTfItems(t) {
    try { return JSON.parse(t.Items_JSON || '[]') || []; } catch (_) { return []; }
  }

  function resetTransferFilters() {
    if ($('tf-search')) $('tf-search').value = '';
    if ($('tf-filter-status')) $('tf-filter-status').value = '';
    if ($('tf-filter-type')) $('tf-filter-type').value = '';
    if ($('tf-filter-plate')) $('tf-filter-plate').value = '';
    if ($('tf-date-from')) $('tf-date-from').value = '';
    if ($('tf-date-to')) $('tf-date-to').value = '';
    renderTransfersTable();
  }

  async function loadTransfers() {
    const res = await PCT.api('getTransfers', {});
    if (!res.ok) return;
    state.transfers = res.transfers || [];
    const pendingCnt = state.transfers.filter(t => t.Status === 'PENDING').length;
    updateSidebarBadges(null, pendingCnt);
    renderTransfersTable();
  }

  function renderTransfersTable() {
    const q = (($('tf-search') && $('tf-search').value) || '').trim().toLowerCase();
    const st = ($('tf-filter-status') && $('tf-filter-status').value) || '';
    const tp = ($('tf-filter-type') && $('tf-filter-type').value) || '';
    const pl = ($('tf-filter-plate') && $('tf-filter-plate').value) || '';
    const dFrom = ($('tf-date-from') && $('tf-date-from').value) || '';
    const dTo = ($('tf-date-to') && $('tf-date-to').value) || '';

    const list = (state.transfers || []).filter(t => {
      if (st && t.Status !== st) return false;
      if (tp && String(t.Type || '').toUpperCase() !== tp) return false;
      if (pl && t.Plate_No !== pl) return false;
      const td = normIsoDate(t.Date);
      if (dFrom && td < dFrom) return false;
      if (dTo && td > dTo) return false;
      if (q && !`${t.TF_No} ${t.Plate_No} ${t.Requester_Name || ''} ${t.Items_JSON || ''} ${t.Note || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if ($('tf-summary-bar')) {
      const pend = list.filter(t => t.Status === 'PENDING').length;
      $('tf-summary-bar').innerHTML = `<div>พบใบเบิก/คืน <strong>${list.length}</strong> ใบ (รออนุมัติ <strong style="color:var(--warning);">${pend}</strong> ใบ)</div>`;
    }

    $('tf-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>เลข TF</th><th>วันที่</th><th>ประเภท</th><th>ทะเบียนรถ / ผู้เบิก</th><th>สรุปรายการอะไหล่</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
        <tbody>
          ${list.map(t => {
            const items = parseTfItems(t);
            const preview = items.slice(0, 3).map(it => `${PCT.esc(it.sku)} × ${it.qty}`).join(', ') + (items.length > 3 ? ` (+${items.length - 3})` : '');
            const stBadge = t.Status === 'RECEIVED' ? 'badge-green' : (t.Status === 'REJECTED' ? 'badge-red' : 'badge-amber');
            return `
              <tr>
                <td><strong>${PCT.esc(t.TF_No)}</strong></td>
                <td>${PCT.esc(PCT.formatDateDMY(t.Date))}</td>
                <td><span class="badge ${t.Type === 'RETURN' ? 'badge-purple' : 'badge-blue'}">${t.Type === 'RETURN' ? '↩️ คืนคลัง' : '📦 เบิกขึ้นรถ'}</span></td>
                <td><strong>${PCT.esc(t.Plate_No)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(t.Requester_Name || t.Requester_ID || '')}</div></td>
                <td style="font-size:12px;">${preview || '-'}</td>
                <td><span class="badge ${stBadge}">${PCT.esc(t.Status)}</span></td>
                <td style="white-space:nowrap;">
                  <button class="btn btn-outline btn-sm" onclick="AdminApp.openInspectTransferModal('${PCT.esc(t.TF_No)}')">🔍 ดูรายการ${t.Status === 'PENDING' && PCT.isManager() ? '/ปรับยอด' : ''}</button>
                  ${t.Status === 'PENDING' && PCT.isManager() ? `
                    <button class="btn btn-success btn-sm" onclick="AdminApp.decideTransfer('${PCT.esc(t.TF_No)}','APPROVE',true)">✅ อนุมัติทันที</button>
                    <button class="btn btn-danger btn-sm" onclick="AdminApp.decideTransfer('${PCT.esc(t.TF_No)}','REJECT',false)">✕</button>
                  ` : ''}
                </td>
              </tr>`;
          }).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--muted);">ไม่พบใบเบิก/คืนตามเงื่อนไข</td></tr>'}
        </tbody>
      </table>`;
  }

  async function openInspectTransferModal(tfNo) {
    const t = (state.transfers || []).find(x => x.TF_No === tfNo);
    if (!t) return;
    if (!(state.matrix.warehouse || []).length) {
      const m = await PCT.api('getInventoryMatrix');
      if (m.ok) state.matrix = m;
    }
    const whMap = {};
    (state.matrix.warehouse || []).forEach(w => { whMap[String(w.Stock_SKU).toUpperCase()] = w; });
    const items = parseTfItems(t);
    const canEdit = t.Status === 'PENDING' && PCT.isManager();

    $('adm-modal-body').innerHTML = `
      <div class="adm-modal-top">
        <div>
          <h3 style="margin:0;">🔁 รายละเอียดใบเบิก/คืน: ${PCT.esc(t.TF_No)} (${t.Type === 'RETURN' ? 'คืนคลังกลาง' : 'เบิกขึ้นรถ'})</h3>
          <div style="font-size:12px;color:var(--muted);">รถทะเบียน: <strong>${PCT.esc(t.Plate_No)}</strong> • ผู้ขอ: ${PCT.esc(t.Requester_Name || '-')} • วันที่: ${PCT.esc(PCT.formatDateDMY(t.Date))}</div>
        </div>
        <button type="button" class="adm-close-btn" onclick="AdminApp.closeModal()">✕ ปิด</button>
      </div>
      ${t.Note ? `<div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;padding:8px 12px;margin-bottom:10px;font-size:12.5px;">📝 หมายเหตุ: ${PCT.esc(t.Note)}</div>` : ''}
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>SKU</th><th>รายการอะไหล่</th><th class="num">คงเหลือคลังกลาง</th><th class="num">${canEdit ? 'ยอดอนุมัติจริง (แก้ไขได้)' : 'จำนวน'}</th><th>หน่วยรถ</th></tr></thead>
          <tbody>
            ${items.map((it, idx) => {
              const sku = String(it.sku || '').toUpperCase();
              const w = whMap[sku] || {};
              const unit = it.unit || w.Van_Unit || w.Unit || 'ชิ้น';
              return `
                <tr>
                  <td><code>${PCT.esc(sku)}</code></td>
                  <td><strong>${PCT.esc(it.name || w.Item_Name_TH || sku)}</strong></td>
                  <td class="num">${w.WH_On_Hand != null ? `${w.WH_On_Hand} ${PCT.esc(w.Unit || '')}` : '-'}</td>
                  <td class="num">
                    ${canEdit
                      ? `<input type="number" step="0.5" min="0" class="input tf-adj-qty" data-idx="${idx}" data-sku="${PCT.esc(sku)}" data-name="${PCT.esc(it.name || w.Item_Name_TH || sku)}" data-unit="${PCT.esc(unit)}" value="${Number(it.qty || 0)}" style="width:96px;font-weight:800;background:#FEF9C3;text-align:right;" />`
                      : `<strong>${it.qty}</strong>`}
                  </td>
                  <td>${PCT.esc(unit)}</td>
                </tr>`;
            }).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--muted);">ไม่มีรายการในใบ TF นี้</td></tr>'}
          </tbody>
        </table>
      </div>
      ${canEdit ? `
        <div class="field" style="margin-top:10px;"><label>หมายเหตุผู้อนุมัติ (ถ้ามีการปรับลด/เพิ่มจำนวน)</label><input id="tf-mgr-note" class="input" placeholder="เช่น ปรับยอดจ่ายจริงตามของในคลัง" /></div>
        <div style="display:flex;justify-content:space-between;gap:8px;margin-top:12px;flex-wrap:wrap;">
          <button class="btn btn-danger" onclick="AdminApp.decideTransfer('${PCT.esc(t.TF_No)}','REJECT',false)">✕ ปฏิเสธใบเบิกนี้</button>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ปิด</button>
            <button class="btn btn-success" onclick="AdminApp.submitAdjustedTransfer('${PCT.esc(t.TF_No)}')">✅ อนุมัติตามยอดนี้ & ตัดสต็อกทันที</button>
          </div>
        </div>
      ` : ''}`;
    $('adm-modal').classList.remove('hidden');
  }

  async function submitAdjustedTransfer(tfNo) {
    const adjustedItems = [];
    document.querySelectorAll('.tf-adj-qty').forEach(inp => {
      const q = Number(inp.value || 0);
      if (q > 0) {
        adjustedItems.push({
          sku: inp.dataset.sku,
          name: inp.dataset.name,
          unit: inp.dataset.unit,
          qty: q
        });
      }
    });
    if (!adjustedItems.length) return PCT.toast('ต้องมียอดอนุมัติมากกว่า 0 อย่างน้อย 1 รายการ (หรือกดปฏิเสธใบเบิก)', 'error');
    const adminNote = ($('tf-mgr-note') && $('tf-mgr-note').value.trim()) || '';
    const res = await PCT.api('approveTransfer', { tfNo, decision: 'APPROVE', instantReceive: true, adjustedItems, adminNote });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    PCT.toast(`✅ อนุมัติใบเบิก ${tfNo} และตัดสต็อกเรียบร้อยแล้ว!`, 'success');
    loadTransfers();
  }

  async function decideTransfer(tfNo, decision, instantReceive) {
    if (decision === 'REJECT' && !confirm(`ยืนยันปฏิเสธใบเบิก ${tfNo}?`)) return;
    const res = await PCT.api('approveTransfer', { tfNo, decision, instantReceive });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    PCT.toast('อัปเดตใบเบิกเรียบร้อย', 'success');
    loadTransfers();
  }

  function resetLedgerFilters() {
    if ($('led-loc')) $('led-loc').value = '';
    if ($('led-type')) $('led-type').value = '';
    if ($('led-date-from')) $('led-date-from').value = '';
    if ($('led-date-to')) $('led-date-to').value = '';
    if ($('led-sku')) $('led-sku').value = '';
    loadLedger();
  }

  async function loadLedger() {
    const res = await PCT.api('getStockLedger', { location: $('led-loc').value });
    if (!res.ok) return;
    state.ledger = res.ledger || [];
    renderLedgerTable();
  }

  function getFilteredLedger() {
    const tp = ($('led-type') && $('led-type').value) || '';
    const dFrom = ($('led-date-from') && $('led-date-from').value) || '';
    const dTo = ($('led-date-to') && $('led-date-to').value) || '';
    const q = (($('led-sku') && $('led-sku').value) || '').trim().toLowerCase();

    return (state.ledger || []).filter(r => {
      if (tp && r.Move_Type !== tp) return false;
      const rd = normIsoDate(r.Timestamp);
      if (dFrom && rd < dFrom) return false;
      if (dTo && rd > dTo) return false;
      if (q && !`${r.Stock_SKU || ''} ${r.Item_Name || ''} ${r.Ref_Doc_No || ''} ${r.Note || ''} ${r.Actor_ID || ''} ${r.Location || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderLedgerTable(keepPage) {
    if (!keepPage) state.pagers.ledger = 1;
    const list = getFilteredLedger();
    if ($('ledger-summary-bar')) {
      $('ledger-summary-bar').innerHTML = `<div>พบรายการเคลื่อนไหวสต็อก <strong>${list.length}</strong> รายการ</div>`;
    }
    const pg = paginateList(list, 'ledger');
    $('ledger-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>เวลา</th><th>ตำแหน่ง</th><th>SKU</th><th>สินค้า</th><th>ประเภท</th><th class="num">จำนวน</th><th>อ้างอิง (Job/TF/PO)</th><th>หมายเหตุ / ผู้ทำ</th></tr></thead>
        <tbody>
          ${pg.slice.map(r => `
            <tr>
              <td style="white-space:nowrap;">${PCT.esc(String(r.Timestamp || '').slice(0, 16).replace('T', ' '))}</td>
              <td><strong>${PCT.esc(r.Location)}</strong></td>
              <td><code>${PCT.esc(r.Stock_SKU)}</code></td>
              <td>${PCT.esc(r.Item_Name)}</td>
              <td><span class="badge badge-gray">${PCT.esc(r.Move_Type)}</span></td>
              <td class="num" style="font-weight:700;color:${Number(r.Qty_Delta) < 0 ? 'var(--danger)' : 'var(--success)'};">${Number(r.Qty_Delta) > 0 ? '+' : ''}${r.Qty_Delta}</td>
              <td><strong>${PCT.esc(r.Ref_Doc_No || '-')}</strong></td>
              <td style="font-size:11.5px;color:var(--muted);">${PCT.esc(r.Note || '')} (${PCT.esc(r.Actor_ID || '-')})</td>
            </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">ไม่พบประวัติเคลื่อนไหวตามเงื่อนไข</td></tr>'}
        </tbody>
      </table>`;
    if ($('ledger-pager')) $('ledger-pager').innerHTML = pg.html;
  }

  function exportLedgerCsv() {
    const list = getFilteredLedger();
    const headers = ['Ledger_ID', 'Timestamp', 'Location', 'Stock_SKU', 'Item_Name', 'Unit', 'Move_Type', 'Qty_Delta', 'Ref_Doc_No', 'Actor_ID', 'Note'];
    PCT.exportCsv(`PCT_Stock_Ledger_${PCT.todayStr()}.csv`, headers, list.map(r => headers.map(h => r[h] || '')));
  }

  function loadAuditForm() {
    const plate = $('audit-plate').value;
    const rows = (state.matrix.vanBalances || [])
      .filter(r => r.Plate_No === plate)
      .map(r => Object.assign({}, r, { _meta: getWhMetaForSku(r.Stock_SKU) }))
      .sort((a, b) => a._meta.grpOrder - b._meta.grpOrder || String(a.Stock_SKU).localeCompare(String(b.Stock_SKU)));
    $('audit-form-wrap').innerHTML = `
      <div class="table-wrap" style="max-height:380px;overflow-y:auto;">
        <table class="data-table">
          <thead><tr><th>SKU</th><th>กลุ่ม</th><th>อุปกรณ์</th><th class="num">ระบบ</th><th>แปลงหน่วยนับง่าย</th><th>นับจริง (หน่วยย่อย)</th><th class="num">ส่วนต่าง</th><th>หมายเหตุ</th></tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr class="aud-form-row" data-search="${PCT.esc(`${r.Stock_SKU} ${r.Item_Name}`.toLowerCase())}">
                <td><code>${PCT.esc(r.Stock_SKU)}</code></td>
                <td>${r._meta.grpBadge}</td>
                <td><strong>${PCT.esc(r.Item_Name)}</strong></td>
                <td class="num">${r.Current_On_Van} ${PCT.esc(r.Unit)}</td>
                <td style="font-weight:700;color:#065F46;background:#F0FDF4;">${PCT.esc(PCT.formatRollBalance(r.Current_On_Van, r._meta.conv, r._meta.whUnit, r.Unit))}</td>
                <td><input type="number" step="0.5" class="input aud-phy" data-sku="${PCT.esc(r.Stock_SKU)}" data-sys="${r.Current_On_Van}" value="${r.Current_On_Van}" style="width:92px;background:#FEF9C3;font-weight:700;" oninput="AdminApp.recalcAuditRow(this)" /></td>
                <td class="num aud-var" data-sku="${PCT.esc(r.Stock_SKU)}" style="font-weight:700;color:var(--success);">0</td>
                <td><input class="input aud-note" data-sku="${PCT.esc(r.Stock_SKU)}" style="width:150px;" /></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div style="text-align:right;margin-top:10px;">
        ${PCT.isManager() ? `<button class="btn btn-primary" onclick="AdminApp.submitAudit('${PCT.esc(plate)}')">✅ บันทึกผลตรวจนับ & ปรับสต็อกรถ + อัปเดตแท็บชีท</button>` : '<span class="badge badge-gray">🔒 บันทึกผลตรวจนับผ่านหน้าเว็บเฉพาะ Manager (หรือพิมพ์ในชีทสต็อกรถ WB6 แล้วให้ Admin กดซิงก์ได้)</span>'}
      </div>`;
    filterAuditFormRows();
  }

  function filterAuditFormRows() {
    const q = (($('audit-form-search') && $('audit-form-search').value) || '').trim().toLowerCase();
    document.querySelectorAll('.aud-form-row').forEach(tr => {
      tr.classList.toggle('hidden', Boolean(q && !String(tr.dataset.search || '').includes(q)));
    });
  }

  function recalcAuditRow(inp) {
    const diff = PCT.round2(Number(inp.value || 0) - Number(inp.dataset.sys || 0));
    const td = document.querySelector(`.aud-var[data-sku="${inp.dataset.sku}"]`);
    if (td) { td.textContent = diff > 0 ? `+${diff}` : diff; td.style.color = diff < 0 ? 'var(--danger)' : 'var(--success)'; }
  }

  async function submitAudit(plate) {
    const counts = [];
    document.querySelectorAll('.aud-phy').forEach(inp => {
      const phy = Number(inp.value || 0), sys = Number(inp.dataset.sys || 0);
      const note = document.querySelector(`.aud-note[data-sku="${inp.dataset.sku}"]`).value.trim();
      if (phy !== sys || note) counts.push({ sku: inp.dataset.sku, physicalCount: phy, note });
    });
    if (!counts.length) return PCT.toast('ยอดตรงทุกรายการ', 'info');
    const res = await PCT.api('submitStockAudit', { plate, counts });
    if (!res.ok) return PCT.toast(res.error, 'error');
    PCT.toast('บันทึกตรวจนับเรียบร้อย', 'success');
    loadMatrix(); loadAuditsHistory();
  }

  async function loadAuditsHistory() {
    const res = await PCT.api('getAudits');
    if (!res.ok) return;
    state.audits = res.audits || [];
    renderAuditsHistory();
  }

  function renderAuditsHistory() {
    const pl = ($('audit-hist-plate') && $('audit-hist-plate').value) || '';
    const st = ($('audit-hist-status') && $('audit-hist-status').value) || '';
    const dFrom = ($('audit-hist-from') && $('audit-hist-from').value) || '';
    const dTo = ($('audit-hist-to') && $('audit-hist-to').value) || '';
    const q = (($('audit-hist-search') && $('audit-hist-search').value) || '').trim().toLowerCase();

    const list = (state.audits || []).filter(a => {
      if (pl && a.Plate_No !== pl) return false;
      const hasDiff = Number(a.Variance || 0) !== 0;
      if (st === 'DIFF' && !hasDiff) return false;
      if (st === 'MATCH' && hasDiff) return false;
      const ad = normIsoDate(a.Audit_Date);
      if (dFrom && ad < dFrom) return false;
      if (dTo && ad > dTo) return false;
      if (q && !`${a.Audit_ID} ${a.Plate_No} ${a.Stock_SKU || ''} ${a.Item_Name} ${a.Note || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    $('audit-history-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Audit ID</th><th>วันที่</th><th>รถ</th><th>SKU / สินค้า</th><th class="num">ระบบ</th><th class="num">นับจริง</th><th class="num">ส่วนต่าง</th><th>สถานะ</th></tr></thead>
        <tbody>
          ${list.slice(0, 150).map(a => `
            <tr>
              <td>${PCT.esc(a.Audit_ID)}</td><td>${PCT.esc(PCT.formatDateDMY(a.Audit_Date))}</td><td><strong>${PCT.esc(a.Plate_No)}</strong></td>
              <td>${a.Stock_SKU ? `<code>${PCT.esc(a.Stock_SKU)}</code> ` : ''}${PCT.esc(a.Item_Name)}</td><td class="num">${a.System_Qty}</td><td class="num">${a.Physical_Count}</td>
              <td class="num" style="font-weight:700;color:${Number(a.Variance) < 0 ? 'var(--danger)' : 'var(--success)'};">${Number(a.Variance) > 0 ? '+' : ''}${a.Variance}</td>
              <td><span class="badge ${a.Status === 'ตรงยอด' ? 'badge-green' : 'badge-red'}">${PCT.esc(a.Status)}</span></td>
            </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">ไม่พบประวัติการตรวจนับตามเงื่อนไข</td></tr>'}
        </tbody>
      </table>`;
  }

  /* ============================================================
   * 8B. KNOWLEDGE BASE & PRODUCT SPECS MANAGER (WB4 — ADMIN + MANAGER)
   * ============================================================ */
  async function loadKnowledgeAdmin() {
    syncWorkbookLinkButtons();
    let res = await PCT.api('getKnowledgeAdmin');
    if (!res.ok) {
      // Fallback to public getKnowledgeBase if Code.gs v3.7 isn't deployed yet
      const pub = await PCT.api('getKnowledgeBase');
      if (!pub.ok) return PCT.toast(res.error || 'โหลดข้อมูล WB4 ไม่สำเร็จ', 'error');
      res = { ok: true, errors: pub.errors || [], specs: pub.productSpecs || [], articles: pub.articles || [] };
    }
    state.knowledge.errors = res.errors || [];
    state.knowledge.specs = res.specs || [];
    state.knowledge.articles = res.articles || [];
    renderKnowledgeAdmin();
  }

  function setKnowledgeTab(kind) {
    state.knowledge.tab = kind;
    document.querySelectorAll('#kb-adm-tabs .sub-tab').forEach(b => b.classList.toggle('active', b.dataset.kind === kind));
    renderKnowledgeAdmin();
  }

  function renderKnowledgeAdmin() {
    const kind = state.knowledge.tab || 'ERROR';
    const cat = (($('kb-adm-cat') && $('kb-adm-cat').value) || '').toLowerCase();
    const q = (($('kb-adm-search') && $('kb-adm-search').value) || '').trim().toLowerCase();

    if (kind === 'ERROR') {
      const list = (state.knowledge.errors || []).filter(e => {
        if (cat && String(e.product || '').toLowerCase() !== cat) return false;
        if (q && !`${e.code} ${e.meaning} ${e.rootCause} ${e.steps} ${e.keywords}`.toLowerCase().includes(q)) return false;
        return true;
      });
      if ($('kb-adm-summary')) $('kb-adm-summary').innerHTML = `<div>พบรายการ Error Code <strong>${list.length}</strong> รายการ</div>`;
      $('kb-adm-table-wrap').innerHTML = `
        <table class="data-table">
          <thead><tr><th>หมวด</th><th>รหัส Error</th><th>ความหมาย / อาการ</th><th>สาเหตุ & ขั้นตอนแก้ไข</th><th>ความรุนแรง</th><th>จัดการ</th></tr></thead>
          <tbody>
            ${list.map(e => {
              const idx = state.knowledge.errors.indexOf(e);
              return `
                <tr>
                  <td><span class="badge badge-blue">${PCT.esc(e.product)}</span></td>
                  <td><strong style="font-size:14px;color:var(--danger);">${PCT.esc(e.code)}</strong></td>
                  <td><strong>${PCT.esc(e.meaning)}</strong>${e.keywords ? `<div style="font-size:11px;color:var(--muted);">คำค้น: ${PCT.esc(e.keywords)}</div>` : ''}</td>
                  <td style="font-size:12px;max-width:360px;"><div style="color:#334155;"><strong>สาเหตุ:</strong> ${PCT.esc(e.rootCause || '-')}</div><div style="color:#065F46;margin-top:2px;"><strong>วิธีแก้:</strong> ${PCT.esc(e.steps || '-')}</div></td>
                  <td><span class="badge ${e.severity === 'critical' ? 'badge-red' : 'badge-amber'}">${PCT.esc(e.severity || 'standard')}</span></td>
                  <td style="white-space:nowrap;">
                    <button class="btn btn-outline btn-sm" onclick="AdminApp.openKnowledgeEditModal(${idx})">✏️ แก้ไข</button>
                    <button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="AdminApp.deleteKnowledgeItem(${idx})">🗑️</button>
                  </td>
                </tr>`;
            }).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--muted);">ไม่พบรหัส Error Code ตามเงื่อนไข</td></tr>'}
          </tbody>
        </table>`;
      return;
    }

    if (kind === 'SPEC') {
      const list = (state.knowledge.specs || []).filter(s => {
        if (cat && String(s.category || '').toLowerCase() !== cat) return false;
        if (q && !`${s.modelCode} ${s.nameTh} ${s.nameEn || ''} ${s.mainDims || ''} ${s.vesa || ''} ${s.keywords || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });
      if ($('kb-adm-summary')) $('kb-adm-summary').innerHTML = `<div>พบรุ่นสินค้า (Product Specs) <strong>${list.length}</strong> รุ่น</div>`;
      $('kb-adm-table-wrap').innerHTML = `
        <table class="data-table">
          <thead><tr><th>หมวด</th><th>รุ่นสินค้า (Model)</th><th>ขนาดหลัก / ย่อย</th><th>น้ำหนัก / VESA</th><th>ระยะเว้นติดตั้ง (Clearance)</th><th>จัดการ</th></tr></thead>
          <tbody>
            ${list.map(s => {
              const idx = state.knowledge.specs.indexOf(s);
              return `
                <tr>
                  <td><span class="badge badge-purple">${PCT.esc(s.category)}</span></td>
                  <td><strong>${PCT.esc(s.nameTh || s.modelCode)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(s.modelCode)}</div></td>
                  <td style="font-size:12px;">${PCT.esc(s.mainDims || '-')}<div style="color:var(--muted);">${PCT.esc(s.subDims || '')}</div></td>
                  <td style="font-size:12px;">${PCT.esc(s.weight || '-')}${s.vesa ? `<div class="badge badge-gray">VESA ${PCT.esc(s.vesa)}</div>` : ''}</td>
                  <td style="font-size:12px;max-width:290px;">${PCT.esc(s.clearanceTh || '-')}</td>
                  <td style="white-space:nowrap;">
                    <button class="btn btn-outline btn-sm" onclick="AdminApp.openKnowledgeEditModal(${idx})">✏️ แก้ไข</button>
                    <button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="AdminApp.deleteKnowledgeItem(${idx})">🗑️</button>
                  </td>
                </tr>`;
            }).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--muted);">ไม่พบรุ่นสินค้า</td></tr>'}
          </tbody>
        </table>`;
      return;
    }

    // QA Articles
    const list = (state.knowledge.articles || []).filter(a => {
      if (cat && String(a.product || '').toLowerCase() !== cat) return false;
      if (q && !`${a.title} ${a.content} ${a.type}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if ($('kb-adm-summary')) $('kb-adm-summary').innerHTML = `<div>พบบทความคู่มือ & Q&A <strong>${list.length}</strong> รายการ</div>`;
    $('kb-adm-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>หมวด</th><th>ประเภท</th><th>หัวข้อ / คำถาม</th><th>รายละเอียด / คำตอบ</th><th>จัดการ</th></tr></thead>
        <tbody>
          ${list.map(a => {
            const idx = state.knowledge.articles.indexOf(a);
            return `
              <tr>
                <td><span class="badge badge-green">${PCT.esc(a.product)}</span></td>
                <td>${PCT.esc(a.type)}</td>
                <td><strong>${PCT.esc(a.title)}</strong></td>
                <td style="font-size:12px;max-width:420px;white-space:pre-line;">${PCT.esc(a.content)}</td>
                <td style="white-space:nowrap;">
                  <button class="btn btn-outline btn-sm" onclick="AdminApp.openKnowledgeEditModal(${idx})">✏️ แก้ไข</button>
                  <button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="AdminApp.deleteKnowledgeItem(${idx})">🗑️</button>
                </td>
              </tr>`;
          }).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--muted);">ไม่พบบทความคู่มือ</td></tr>'}
        </tbody>
      </table>`;
  }

  function openKnowledgeEditModal(idx) {
    const kind = state.knowledge.tab || 'ERROR';
    const prodOpts = sel => ['ac','washer','fridge','tv','vacuum'].map(c => `<option value="${c}" ${sel === c ? 'selected' : ''}>${c.toUpperCase()}</option>`).join('');

    if (kind === 'ERROR') {
      const e = idx != null ? state.knowledge.errors[idx] : null;
      $('adm-modal-body').innerHTML = `
        <div class="adm-modal-top">
          <h3 style="margin:0;">🧰 ${e ? `แก้ไขรหัส Error: ${PCT.esc(e.code)}` : 'เพิ่มรหัส Error Code ใหม่ (WB4)'}</h3>
          <button type="button" class="adm-close-btn" onclick="AdminApp.closeModal()">✕ ปิด</button>
        </div>
        <div class="form-grid">
          <div class="field"><label>หมวดเครื่องใช้ไฟฟ้า *</label><select id="kb-e-prod" class="input">${prodOpts(e ? e.product : 'ac')}</select></div>
          <div class="field"><label>รหัส Error Code *</label><input id="kb-e-code" class="input" value="${PCT.esc(e ? e.code : '')}" placeholder="เช่น E1, F3, H6" style="font-weight:800;" /></div>
          <div class="field"><label>ความหมาย / อาการ *</label><input id="kb-e-mean" class="input" value="${PCT.esc(e ? e.meaning : '')}" /></div>
          <div class="field"><label>ระดับความรุนแรง</label>
            <select id="kb-e-sev" class="input">
              <option value="standard" ${!e || e.severity !== 'critical' ? 'selected' : ''}>standard (ทั่วไป)</option>
              <option value="critical" ${e && e.severity === 'critical' ? 'selected' : ''}>critical (รุนแรง/ห้ามฝืนเปิด)</option>
            </select>
          </div>
        </div>
        <div class="field"><label>สาเหตุที่เป็นไปได้</label><textarea id="kb-e-cause" class="input" rows="2">${PCT.esc(e ? e.rootCause : '')}</textarea></div>
        <div class="field"><label>ขั้นตอนตรวจสอบและแก้ไขหน้างาน</label><textarea id="kb-e-steps" class="input" rows="3">${PCT.esc(e ? e.steps : '')}</textarea></div>
        <div class="field"><label>คำค้นหาเพิ่มเติม (คั่นด้วยลูกน้ำ)</label><input id="kb-e-kw" class="input" value="${PCT.esc(e ? e.keywords : '')}" /></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
          <button class="btn btn-primary" onclick="AdminApp.submitKnowledgeItem(${idx != null ? idx : 'null'})">💾 บันทึกลงชีท WB4</button>
        </div>`;
      $('adm-modal').classList.remove('hidden');
      return;
    }

    if (kind === 'SPEC') {
      const s = idx != null ? state.knowledge.specs[idx] : null;
      $('adm-modal-body').innerHTML = `
        <div class="adm-modal-top">
          <h3 style="margin:0;">📐 ${s ? `แก้ไขขนาดสินค้า: ${PCT.esc(s.modelCode)}` : 'เพิ่มรุ่นขนาดสินค้า Xiaomi ใหม่ (WB4)'}</h3>
          <button type="button" class="adm-close-btn" onclick="AdminApp.closeModal()">✕ ปิด</button>
        </div>
        <div class="form-grid">
          <div class="field"><label>หมวดสินค้า *</label><select id="kb-s-cat" class="input">${prodOpts(s ? s.category : 'ac')}</select></div>
          <div class="field"><label>รหัสรุ่น / Model Code *</label><input id="kb-s-code" class="input" value="${PCT.esc(s ? s.modelCode : '')}" placeholder="เช่น Mijia AC Pro Eco 1.5HP" /></div>
          <div class="field"><label>ชื่อภาษาไทย *</label><input id="kb-s-th" class="input" value="${PCT.esc(s ? s.nameTh : '')}" /></div>
          <div class="field"><label>ชื่อภาษาอังกฤษ</label><input id="kb-s-en" class="input" value="${PCT.esc(s ? s.nameEn : '')}" /></div>
          <div class="field"><label>ขนาดตัวเครื่องหลัก (Main Dims)</label><input id="kb-s-main" class="input" value="${PCT.esc(s ? s.mainDims : '')}" placeholder="เช่น 840 × 200 × 311 มม." /></div>
          <div class="field"><label>ขนาดคอยล์ร้อน/กล่อง/แท่น (Sub Dims)</label><input id="kb-s-sub" class="input" value="${PCT.esc(s ? s.subDims : '')}" /></div>
          <div class="field"><label>น้ำหนักสุทธิ</label><input id="kb-s-wt" class="input" value="${PCT.esc(s ? s.weight : '')}" /></div>
          <div class="field"><label>มาตรฐานรูยึด VESA (สำหรับทีวี)</label><input id="kb-s-vesa" class="input" value="${PCT.esc(s ? s.vesa : '')}" placeholder="เช่น 200 × 200 มม." /></div>
        </div>
        <div class="field"><label>ข้อกำหนดระยะเว้นติดตั้ง / เบรกเกอร์ / ข้อควรระวัง (ภาษาไทย)</label><textarea id="kb-s-clr" class="input" rows="2">${PCT.esc(s ? s.clearanceTh : '')}</textarea></div>
        <div class="field"><label>คำค้นหา (Keywords)</label><input id="kb-s-kw" class="input" value="${PCT.esc(s ? s.keywords : '')}" /></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
          <button class="btn btn-primary" onclick="AdminApp.submitKnowledgeItem(${idx != null ? idx : 'null'})">💾 บันทึกขนาดสินค้าลง WB4</button>
        </div>`;
      $('adm-modal').classList.remove('hidden');
      return;
    }

    const a = idx != null ? state.knowledge.articles[idx] : null;
    $('adm-modal-body').innerHTML = `
      <div class="adm-modal-top">
        <h3 style="margin:0;">📋 ${a ? 'แก้ไขคู่มือ & Q&A' : 'เพิ่มหัวข้อคู่มือ & Q&A ใหม่ (WB4)'}</h3>
        <button type="button" class="adm-close-btn" onclick="AdminApp.closeModal()">✕ ปิด</button>
      </div>
      <div class="form-grid">
        <div class="field"><label>หมวดสินค้า</label><select id="kb-q-prod" class="input">${prodOpts(a ? a.product : 'ac')}</select></div>
        <div class="field"><label>ประเภทหัวข้อ</label><input id="kb-q-type" class="input" value="${PCT.esc(a ? a.type : 'แนวทางหน้างาน')}" /></div>
      </div>
      <div class="field"><label>หัวข้อ / คำถาม *</label><input id="kb-q-title" class="input" value="${PCT.esc(a ? a.title : '')}" /></div>
      <div class="field"><label>รายละเอียด / คำตอบ *</label><textarea id="kb-q-content" class="input" rows="4">${PCT.esc(a ? a.content : '')}</textarea></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="AdminApp.submitKnowledgeItem(${idx != null ? idx : 'null'})">💾 บันทึกคู่มือลง WB4</button>
      </div>`;
    $('adm-modal').classList.remove('hidden');
  }

  async function submitKnowledgeItem(idx) {
    const kind = state.knowledge.tab || 'ERROR';
    let payload = { kind };
    if (kind === 'ERROR') {
      const old = idx != null ? state.knowledge.errors[idx] : null;
      payload = {
        kind: 'ERROR',
        product: $('kb-e-prod').value,
        code: $('kb-e-code').value.trim(),
        meaning: $('kb-e-mean').value.trim(),
        severity: $('kb-e-sev').value,
        rootCause: $('kb-e-cause').value.trim(),
        steps: $('kb-e-steps').value.trim(),
        keywords: $('kb-e-kw').value.trim(),
        oldProduct: old ? old.product : '',
        oldCode: old ? old.code : ''
      };
    } else if (kind === 'SPEC') {
      const old = idx != null ? state.knowledge.specs[idx] : null;
      payload = {
        kind: 'SPEC',
        id: old ? old.id : '',
        oldId: old ? old.id : '',
        category: $('kb-s-cat').value,
        modelCode: $('kb-s-code').value.trim(),
        nameTh: $('kb-s-th').value.trim(),
        nameEn: $('kb-s-en').value.trim(),
        mainDims: $('kb-s-main').value.trim(),
        subDims: $('kb-s-sub').value.trim(),
        weight: $('kb-s-wt').value.trim(),
        vesa: $('kb-s-vesa').value.trim(),
        clearanceTh: $('kb-s-clr').value.trim(),
        keywords: $('kb-s-kw').value.trim()
      };
    } else {
      const old = idx != null ? state.knowledge.articles[idx] : null;
      payload = {
        kind: 'QA',
        product: $('kb-q-prod').value,
        type: $('kb-q-type').value.trim(),
        title: $('kb-q-title').value.trim(),
        content: $('kb-q-content').value.trim(),
        oldTitle: old ? old.title : ''
      };
    }

    const res = await PCT.api('saveKnowledgeItem', payload);
    if (!res.ok) return PCT.toast(res.error || 'บันทึกไม่สำเร็จ (กรุณาอัปเดต Code.gs v3.7)', 'error');
    closeModal();
    PCT.toast('✅ บันทึกข้อมูลคลังความรู้ (WB4) เรียบร้อยแล้ว!', 'success');
    loadKnowledgeAdmin();
  }

  async function deleteKnowledgeItem(idx) {
    const kind = state.knowledge.tab || 'ERROR';
    let payload = { kind };
    let label = '';
    if (kind === 'ERROR') {
      const e = state.knowledge.errors[idx];
      if (!e) return;
      label = `${e.product.toUpperCase()} — ${e.code}`;
      payload = { kind: 'ERROR', product: e.product, code: e.code };
    } else if (kind === 'SPEC') {
      const s = state.knowledge.specs[idx];
      if (!s) return;
      label = s.modelCode;
      payload = { kind: 'SPEC', id: s.id };
    } else {
      const a = state.knowledge.articles[idx];
      if (!a) return;
      label = a.title;
      payload = { kind: 'QA', product: a.product, title: a.title };
    }
    if (!confirm(`ยืนยันลบรายการ "${label}" ออกจากชีท WB4?`)) return;
    const res = await PCT.api('deleteKnowledgeItem', payload);
    if (!res.ok) return PCT.toast(res.error || 'ลบไม่สำเร็จ', 'error');
    PCT.toast('ลบรายการออกจาก WB4 เรียบร้อยแล้ว', 'success');
    loadKnowledgeAdmin();
  }

  /* ============================================================
   * 9. SETTINGS, MANAGER DRIVE VERIFICATION, APPROVED WIPE & MANAGER RBAC
   * ============================================================ */
  function renderSettings() {
    const c = state.boot.company || window.PCT_CONFIG.defaultCompany;
    const isMgr = PCT.isManager();
    const dis = isMgr ? '' : 'disabled';

    $('settings-company-form').innerHTML = `
      <div class="field"><label>ชื่อบริษัท (ไทย)</label><input id="sc-nameth" class="input" value="${PCT.esc(c.nameTh)}" ${dis} /></div>
      <div class="field"><label>ชื่อบริษัท (EN)</label><input id="sc-nameen" class="input" value="${PCT.esc(c.nameEn)}" ${dis} /></div>
      <div class="form-grid">
        <div class="field"><label>เลขประจำตัวผู้เสียภาษี (เก็บเป็นข้อความ 13 หลัก)</label><input id="sc-taxid" class="input" value="${PCT.esc(String(c.taxId || '0105568165636'))}" ${dis} /></div>
        <div class="field"><label>สาขา</label><input id="sc-branch" class="input" value="${PCT.esc(c.branch)}" ${dis} /></div>
      </div>
      <div class="field"><label>ที่อยู่</label><textarea id="sc-addr" class="input" rows="2" ${dis}>${PCT.esc(c.address)}</textarea></div>
      <div class="form-grid">
        <div class="field"><label>Prefix เลข Order (เช่น ASTH)</label><input id="sc-oprefix" class="input" value="${PCT.esc(c.orderPrefix || 'ASTH')}" ${dis} /></div>
        <div class="field"><label>จำนวนหลักเลข Order (เช่น 18)</label><input id="sc-olen" type="number" class="input" value="${Number(c.orderLength || 18)}" ${dis} /></div>
      </div>
      <div class="form-grid">
        <div class="field"><label>อีเมล Google Drive ของ Manager</label><input id="sc-mgr-email" class="input" value="${PCT.esc(c.managerDriveEmail || window.PCT_CONFIG.drive.managerEmail)}" ${dis} /></div>
        <div class="field"><label>ID ไฟล์ชีทใบกำกับภาษี (Workbook 5)</label><input id="sc-wb5-id" class="input" value="${PCT.esc(c.taxInvoiceSheetId || '')}" placeholder="วาง Spreadsheet ID ของ WB5" ${dis} /></div>
      </div>
      ${isMgr
        ? `<button class="btn btn-primary btn-sm" onclick="AdminApp.saveCompanyConfig()">💾 บันทึกการตั้งค่าระบบ (Manager)</button>`
        : `<div class="badge badge-amber">${T('adm.manager_only')}</div>`}`;

    $('set-api-url').value = PCT.getApiUrl();
    const urls = getWorkbookUrls();
    if ($('wb7-arch-status')) {
      $('wb7-arch-status').innerHTML = urls.migrated7
        ? '<span class="badge badge-green">✅ จัดระเบียบแยกครบ 7 ไฟล์ตามแผนกแล้ว (WB1–WB7)</span>'
        : '<span class="badge badge-amber">⚡ พร้อมอัปเกรดเป็น 7 ชีทแยกตามแผนก — กดปุ่มสีเขียวด้านขวาเพื่อสร้าง WB6 & WB7 อัตโนมัติ</span>';
    }
    if ($('btn-migrate-7wb')) {
      $('btn-migrate-7wb').textContent = urls.migrated7
        ? '🔄 ซิงก์สรุปรายเดือน & ตรวจโครงสร้าง 7 ชีท'
        : '🗂️ สร้าง & จัดระเบียบครบ 7 ชีท (WB1–WB7)';
      $('btn-migrate-7wb').classList.toggle('hidden', !isMgr);
    }

    const wbCard = (tag, colorBg, colorFg, title, sub, url, mgrLock) => {
      if (mgrLock && !isMgr) {
        return `<div class="wb-card-link" style="opacity:.65;cursor:not-allowed;"><div><strong>${PCT.esc(title)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(sub)}</div></div><span class="badge badge-gray">🔒 Manager Only</span></div>`;
      }
      if (!url) {
        return `<div class="wb-card-link" style="border-style:dashed;"><div><strong>${PCT.esc(title)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(sub)}</div></div><span class="badge badge-amber">รอสร้างอัตโนมัติ</span></div>`;
      }
      return `
        <a href="${PCT.esc(url)}" target="_blank" class="wb-card-link">
          <div>
            <div><span class="wb-tag" style="background:${colorBg};color:${colorFg};margin-right:6px;">${tag}</span><strong>${PCT.esc(title)}</strong></div>
            <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${PCT.esc(sub)}</div>
          </div>
          <span style="font-size:12px;font-weight:700;color:var(--primary);">เปิดชีท ↗</span>
        </a>`;
    };

    $('sheet-links-box').innerHTML = [
      wbCard('WB1', '#DCFCE7', '#166534', 'ราคากลางและแพ็กเกจ (Master Catalog)', 'ฝ่ายราคาสินค้า: ราคาและประวัติ, แพ็กเกจมาตรฐาน', urls.wb1, false),
      wbCard('WB2', '#DBEAFE', '#1E40AF', 'คลังสินค้ากลาง & ต้นทุน (Main Warehouse)', 'ฝ่ายคลังกลาง: Warehouse_Stock, PO, TF, Stock_Ledger', urls.wb2, false),
      wbCard('WB3', '#FEF3C7', '#92400E', 'ใบงานหน้างาน, QA & สรุปรายเดือน (Field Jobs)', 'ฝ่ายตรวจงาน/QA: Jobs_Header, Job_Items, Feishu_QA, สรุปรายเดือน', urls.wb3, false),
      wbCard('WB4', '#FCE7F3', '#9D174D', 'คลังความรู้, Error Code & ขนาดสินค้า (Knowledge)', 'ฝ่ายเทคนิคช่าง: Error Code 5 หมวด, Product_Specs, คู่มือ QA', urls.wb4, false),
      wbCard('WB5', '#E0E7FF', '#3730A3', 'ใบกำกับภาษี / ใบเสร็จ & สรุปภาษีรายเดือน (Accounting)', 'ฝ่ายบัญชี: Documents_INV_RE, Tax_Invoice_Lines, Tax_Monthly_Summary', urls.wb5, false),
      wbCard('WB6', '#CCFBF1', '#115E59', 'สต็อกรายรถ & แท็บตรวจนับรายคัน (Van Stock & Audit)', 'ฝ่ายนับสต็อกรถ: แยกจากราคาทุนคลังกลาง พร้อมแท็บทะเบียนรถทุกคัน', urls.wb6Dedicated, false),
      wbCard('WB7', '#FEE2E2', '#991B1B', 'ผู้ใช้งาน, รหัสผ่าน & ประวัติระบบ (System Auth)', 'เฉพาะ Manager: Users_Auth, Company_Config, Audit_Log', urls.wb7, true)
    ].join('');

    // RBAC User Management Guard (ONLY MANAGER / ADMIN01!)
    $('btn-open-user-modal').classList.toggle('hidden', !isMgr);
    $('user-rbac-hint').textContent = isMgr
      ? '✅ คุณเข้าสู่ระบบด้วยสิทธิ์ MANAGER (ADMIN01) — สามารถเพิ่ม/แก้ไขผู้ใช้ รีเซ็ตรหัสผ่าน และแก้ไขทะเบียนรถได้'
      : T('adm.manager_only');

    renderUsersTable();
    renderVehiclesTable();
    loadDriveCleanup();
  }

  function renderUsersTable() {
    const isMgr = PCT.isManager();
    const q = (($('user-search') && $('user-search').value) || '').trim().toLowerCase();
    const rf = ($('user-role-filter') && $('user-role-filter').value) || '';
    const all = state.boot.users || [];
    const list = all.filter(u => {
      const r = String(u.userId).toUpperCase() === 'ADMIN01' ? 'MANAGER' : (u.role || 'TECHNICIAN');
      if (rf && r !== rf) return false;
      if (q && !`${u.userId} ${u.fullName} ${u.defaultPlate || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    $('settings-users-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>ID</th><th>ชื่อ-สกุล</th><th>สิทธิ์</th><th>รถประจำ</th><th>สถานะ</th>${isMgr ? '<th>จัดการ</th>' : ''}</tr></thead>
        <tbody>
          ${list.map(u => {
            const idx = all.indexOf(u);
            const r = String(u.userId).toUpperCase() === 'ADMIN01' ? 'MANAGER' : (u.role || 'TECHNICIAN');
            const badge = r === 'MANAGER' ? 'badge-amber' : (r === 'ADMIN' ? 'badge-blue' : 'badge-gray');
            return `
              <tr>
                <td><strong>${PCT.esc(u.userId)}</strong></td>
                <td>${PCT.esc(u.fullName)}</td>
                <td><span class="badge ${badge}">${PCT.esc(r)}</span></td>
                <td>${PCT.esc(u.defaultPlate || '-')}</td>
                <td><span class="badge ${u.active === 'ไม่' ? 'badge-red' : 'badge-green'}">${PCT.esc(u.active)}</span></td>
                ${isMgr ? `<td><button class="btn btn-outline btn-sm" onclick="AdminApp.openUserModal(${idx})">✏️ แก้ไข / รหัส</button></td>` : ''}
              </tr>`;
          }).join('') || `<tr><td colspan="${isMgr ? 6 : 5}" style="text-align:center;color:var(--muted);">ไม่พบผู้ใช้งาน</td></tr>`}
        </tbody>
      </table>`;
  }

  function renderVehiclesTable() {
    const isMgr = PCT.isManager();
    const q = (($('veh-search') && $('veh-search').value) || '').trim().toLowerCase();
    const all = state.boot.vehicles || [];
    const list = all.filter(v => !q || `${v.Vehicle_ID || ''} ${v.Plate_No || ''} ${v.Driver_Name || ''} ${v.Site || ''}`.toLowerCase().includes(q));

    $('settings-vehicles-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>รหัส</th><th>ทะเบียนรถ</th><th>คนขับ / ทีม</th><th>สาขา</th><th>สถานะ</th>${isMgr ? '<th>จัดการ</th>' : ''}</tr></thead>
        <tbody>
          ${list.map(v => {
            const idx = all.indexOf(v);
            return `
              <tr>
                <td>${PCT.esc(v.Vehicle_ID || '-')}</td>
                <td><strong>${PCT.esc(v.Plate_No)}</strong></td>
                <td>${PCT.esc(v.Driver_Name || '-')}${v.Phone ? `<div style="font-size:11px;color:var(--muted);">${PCT.esc(PCT.fmtPhone(v.Phone))}</div>` : ''}</td>
                <td>${PCT.esc(v.Site || 'Bangna 邦纳')}</td>
                <td><span class="badge ${v.Status === 'งดใช้' ? 'badge-red' : 'badge-green'}">${PCT.esc(v.Status || 'ใช้งาน')}</span></td>
                ${isMgr ? `<td><button class="btn btn-outline btn-sm" onclick="AdminApp.openVehicleModal(${idx})">✏️ แก้ไข</button></td>` : ''}
              </tr>`;
          }).join('') || `<tr><td colspan="${isMgr ? 6 : 5}" style="text-align:center;color:var(--muted);">ไม่พบทะเบียนรถ</td></tr>`}
        </tbody>
      </table>`;
  }

  async function migrateTo7Workbooks() {
    if (!PCT.isManager()) return PCT.toast(T('adm.manager_only'), 'error');
    if (!confirm('ยืนยันสร้างและจัดระเบียบ Google Sheets ครบ 7 ไฟล์ตามแผนก (WB1–WB7)?\n\n• คัดลอกสต็อกรายรถและแท็บนับสต็อกไปไว้ใน WB6 (แยกจากราคาทุนคลังกลาง)\n• คัดลอกบัญชีผู้ใช้ รหัสผ่าน และ Audit Log ไปไว้ใน WB7 (เฉพาะ Manager)\n• สร้างแท็บสรุปยอดรายเดือนอัตโนมัติใน WB3 และ WB5\n• ข้อมูลเดิมปลอดภัย 100% และแอปช่างใช้งานต่อได้ทันทีโดยไม่สะดุด')) return;

    PCT.toast('⏳ กำลังสร้างและจัดระเบียบ Google Sheets ทั้ง 7 ไฟล์ (ใช้เวลาประมาณ 10–25 วินาที)...', 'info');
    const res = await PCT.api('migrateTo7Workbooks', {});
    if (!res.ok) {
      if (String(res.error || '').toLowerCase().includes('unknown action')) {
        return PCT.toast('กรุณาคัดลอกไฟล์ apps-script/Code.gs (v3.7) ไปวางและกด Deploy New Version บน Google Apps Script ก่อนกดปุ่มนี้ครับ', 'warning');
      }
      return PCT.toast(res.error || 'จัดระเบียบ 7 ชีทไม่สำเร็จ', 'error');
    }
    const b = await PCT.api('bootstrap');
    if (b.ok) state.boot = b;
    syncWorkbookLinkButtons();
    renderSettings();
    PCT.toast(`🎉 จัดระเบียบครบ 7 ชีท (WB1–WB7) สำเร็จ! ซิงก์แท็บรถ ${res.syncedVanTabs || 0} คันเรียบร้อย`, 'success');
  }

  async function loadDriveCleanup() {
    const hCard = $('drive-health-card');
    const wrap = $('drive-cleanup-wrap');
    hCard.innerHTML = '<div style="font-size:12px;color:var(--muted);">⏳ กำลังตรวจสอบสิทธิ์เจ้าของ Google Drive ของ Manager...</div>';

    const [health, res] = await Promise.all([
      PCT.api('getDriveHealth'),
      PCT.api('listDriveMediaDates')
    ]);

    const expectedMgr = (state.boot && state.boot.company && state.boot.company.managerDriveEmail) || window.PCT_CONFIG.drive.managerEmail;
    if (health.ok) {
      const match = String(health.ownerEmail || '').toLowerCase() === String(expectedMgr || '').toLowerCase();
      hCard.innerHTML = `
        <div class="${match ? 'health-ok' : 'health-warn'}">
          <strong>${match ? '✅ ยืนยันแล้ว: เชื่อมต่อ Google Drive ของ Manager ถูกต้อง' : '⚠️ คำเตือน: เจ้าของโฟลเดอร์ Drive ไม่ตรงกับอีเมล Manager ที่ตั้งค่าไว้!'}</strong><br/>
          โฟลเดอร์หลัก: <strong>${PCT.esc(health.folderName)}</strong> (<code>${PCT.esc(health.folderId)}</code>) |
          เจ้าของ (Owner): <strong>${PCT.esc(health.ownerEmail || '-')}</strong> |
          อีเมล Manager ที่กำหนด: <strong>${PCT.esc(expectedMgr)}</strong>
          ${health.folderUrl ? ` &nbsp;<a href="${PCT.esc(health.folderUrl)}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;margin-left:6px;">📁 เปิด Google Drive</a>` : ''}
        </div>`;
    } else {
      hCard.innerHTML = `
        <div class="health-ok">
          <strong>📁 โฟลเดอร์ที่ผูกในระบบ:</strong> <code>${PCT.esc(window.PCT_CONFIG.drive.rootFolderName)}</code> (${PCT.esc(window.PCT_CONFIG.drive.rootFolderId)}) |
          Manager: <strong>${PCT.esc(expectedMgr)}</strong>
          <a href="https://drive.google.com/drive/folders/${PCT.esc(window.PCT_CONFIG.drive.rootFolderId)}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;margin-left:8px;">📁 เปิด Drive</a>
        </div>`;
    }

    if (!res.ok) { wrap.innerHTML = `<div style="color:var(--danger);font-size:12px;">${PCT.esc(res.error)}</div>`; return; }
    const dates = res.dates || [];
    wrap.innerHTML = `
      <table class="data-table">
        <thead><tr><th>วันที่ (DD-MM-YYYY)</th><th class="num">ไฟล์ทั้งหมด</th><th class="num">วิดีโอ</th><th class="num">ขนาดรวม (MB)</th><th>จัดการพื้นที่ Drive</th></tr></thead>
        <tbody>
          ${dates.map(d => `
            <tr>
              <td><strong>${PCT.esc(d.dateLabel)}</strong></td>
              <td class="num">${d.fileCount} ไฟล์</td>
              <td class="num">${d.videoCount} คลิป</td>
              <td class="num"><strong>${PCT.fmtMoney(d.sizeMB)} MB</strong></td>
              <td style="white-space:nowrap;">
                <button class="btn btn-warning btn-sm" onclick="AdminApp.cleanupDrive('${PCT.esc(d.folderId)}','${PCT.esc(d.dateLabel)}','VIDEO_ONLY')">🎬 ลบวิดีโอ</button>
                <button class="btn btn-danger btn-sm" onclick="AdminApp.wipeApprovedDailyMedia('${PCT.esc(d.dateLabel)}')">🗑️ ลบเคสผ่านตรวจวันนี้</button>
              </td>
            </tr>`).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--muted);">ยังไม่มีไฟล์สื่อค้างอยู่ในโฟลเดอร์รายวัน</td></tr>'}
        </tbody>
      </table>`;
  }

  async function wipeApprovedDailyMedia(dateLabelOverride) {
    const targetDate = dateLabelOverride || ($('wipe-date') ? $('wipe-date').value : PCT.todayStr());
    if (!confirm(`ยืนยันลบสื่อ (รูป+วิดีโอ) ทั้งหมดรวดเดียวของวันที่ ${targetDate}\nเฉพาะเคสที่ตรวจผ่าน/ออกบิลแล้ว (APPROVED / INVOICED)?\n(ระบบจะข้ามเคสที่ยังรอตรวจสลิป PENDING_REVIEW โดยอัตโนมัติ)`)) return;
    const res = await PCT.api('cleanupApprovedDailyMedia', { date: targetDate });
    if (!res.ok) return PCT.toast(res.error || 'ลบไม่สำเร็จ', 'error');
    PCT.toast(`ลบสื่อเคสที่ตรวจผ่านแล้ว ${res.deletedJobs || 0} เคส (${res.deletedFiles || 0} ไฟล์, คืนพื้นที่ ~${res.freedMB || 0} MB) | ข้ามเคสรอตรวจ ${res.skippedPending || 0} เคส`, 'success');
    loadDriveCleanup();
  }

  async function cleanupDrive(folderId, dateLabel, mode) {
    if (!confirm(`ยืนยันลบไฟล์ (${mode}) ของวันที่ ${dateLabel}?`)) return;
    const res = await PCT.api('cleanupDailyMedia', { folderId, mode });
    if (!res.ok) return PCT.toast(res.error, 'error');
    PCT.toast(`ลบแล้ว ${res.deletedCount} ไฟล์`, 'success');
    loadDriveCleanup();
  }

  async function saveCompanyConfig() {
    if (!PCT.isManager()) return PCT.toast(T('adm.manager_only'), 'error');
    const res = await PCT.api('updateCompanyConfig', {
      COMPANY_NAME_TH: $('sc-nameth').value.trim(),
      COMPANY_NAME_EN: $('sc-nameen').value.trim(),
      COMPANY_TAX_ID: "'" + $('sc-taxid').value.trim().replace(/^'/, ''),
      COMPANY_BRANCH: $('sc-branch').value.trim(),
      COMPANY_ADDRESS: $('sc-addr').value.trim(),
      ORDER_PREFIX: $('sc-oprefix').value.trim().toUpperCase() || 'ASTH',
      ORDER_LENGTH: String(Number($('sc-olen').value || 18)),
      MANAGER_DRIVE_EMAIL: $('sc-mgr-email').value.trim(),
      TAX_INVOICE_SHEET_ID: $('sc-wb5-id').value.trim()
    });
    if (!res.ok) return PCT.toast(res.error, 'error');
    const b = await PCT.api('bootstrap');
    if (b.ok) state.boot = b;
    renderSettings();
    PCT.toast('บันทึกการตั้งค่าระบบเรียบร้อย!', 'success');
  }

  function openUserModal(editIdx) {
    if (!PCT.isManager()) return PCT.toast(T('adm.manager_only'), 'error');
    const u = (editIdx != null && state.boot.users[editIdx]) ? state.boot.users[editIdx] : null;
    const curRole = u ? (String(u.userId).toUpperCase() === 'ADMIN01' ? 'MANAGER' : u.role) : 'TECHNICIAN';
    const vOpts = (state.boot.vehicles || []).map(v => `<option value="${PCT.esc(v.Plate_No)}" ${u && u.defaultPlate === v.Plate_No ? 'selected' : ''}>${PCT.esc(v.Plate_No)}</option>`).join('');

    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 12px;">👤 ${u ? 'แก้ไขข้อมูล & รีเซ็ตรหัสผ่าน: ' + PCT.esc(u.userId) : 'เพิ่มผู้ใช้งานใหม่ (Manager Only)'}</h3>
      <div class="form-grid">
        <div class="field"><label>รหัสพนักงาน / Admin ID *</label><input id="u-id" class="input" value="${PCT.esc(u ? u.userId : '')}" ${u ? 'readonly' : ''} placeholder="เช่น TECH12 หรือ ADMIN03" /></div>
        <div class="field"><label>ชื่อ-นามสกุล *</label><input id="u-name" class="input" value="${PCT.esc(u ? u.fullName : '')}" /></div>
        <div class="field">
          <label>สิทธิ์การใช้งาน (Role)</label>
          <select id="u-role" class="input" ${u && String(u.userId).toUpperCase() === 'ADMIN01' ? 'disabled' : ''}>
            <option value="TECHNICIAN" ${curRole === 'TECHNICIAN' ? 'selected' : ''}>${T('adm.role_tech')}</option>
            <option value="ADMIN" ${curRole === 'ADMIN' ? 'selected' : ''}>${T('adm.role_admin')}</option>
            <option value="MANAGER" ${curRole === 'MANAGER' ? 'selected' : ''}>${T('adm.role_manager')}</option>
          </select>
        </div>
        <div class="field"><label>ตั้งรหัสผ่าน / PIN ใหม่ ${u ? '(เว้นว่างถ้าไม่เปลี่ยน)' : '*'}</label><input id="u-pin" class="input" type="text" placeholder="ตัวเลขหรือตัวอักษร เช่น 4–20 ตัว" /></div>
        <div class="field"><label>ทะเบียนรถประจำ</label><select id="u-plate" class="input"><option value="">ไม่ผูก (Admin/Manager)</option>${vOpts}</select></div>
        <div class="field"><label>สถานะบัญชี</label><select id="u-active" class="input"><option value="ใช่" ${!u || u.active === 'ใช่' ? 'selected' : ''}>เปิดใช้งาน</option><option value="ไม่" ${u && u.active === 'ไม่' ? 'selected' : ''}>ปิดใช้งาน</option></select></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="AdminApp.saveUser()">💾 บันทึกผู้ใช้งาน & รหัสผ่าน</button>
      </div>`;
    $('adm-modal').classList.remove('hidden');
  }

  async function saveUser() {
    if (!PCT.isManager()) return PCT.toast(T('adm.manager_only'), 'error');
    const res = await PCT.api('saveUser', {
      userId: $('u-id').value.trim().toUpperCase(),
      fullName: $('u-name').value.trim(),
      role: $('u-role').value,
      pin: $('u-pin').value.trim(),
      defaultPlate: $('u-plate').value,
      active: $('u-active').value
    });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    const b = await PCT.api('bootstrap');
    if (b.ok) state.boot = b;
    renderSettings();
    PCT.toast('บันทึกข้อมูลผู้ใช้งานและรหัสผ่านเรียบร้อย!', 'success');
  }

  function openVehicleModal(editIdx) {
    if (!PCT.isManager()) return PCT.toast(T('adm.manager_only'), 'error');
    const v = (editIdx != null && state.boot.vehicles[editIdx]) ? state.boot.vehicles[editIdx] : null;
    $('adm-modal-body').innerHTML = `
      <div class="adm-modal-top">
        <h3 style="margin:0;">🚚 ${v ? `แก้ไขข้อมูลรถทะเบียน: ${PCT.esc(v.Plate_No)}` : 'เพิ่มรถใหม่เข้าระบบ'}</h3>
        <button type="button" class="adm-close-btn" onclick="AdminApp.closeModal()">✕ ปิด</button>
      </div>
      <div class="form-grid">
        <div class="field"><label>ทะเบียนรถ *</label><input id="veh-plate" class="input" value="${PCT.esc(v ? v.Plate_No : '')}" placeholder="เช่น 4ฒฌ3421" style="font-weight:800;" /></div>
        <div class="field"><label>สาขา (Site)</label><input id="veh-site" class="input" value="${PCT.esc(v ? (v.Site || 'Bangna 邦纳') : 'Bangna 邦纳')}" /></div>
        <div class="field"><label>ชื่อคนขับ / หัวหน้าทีม</label><input id="veh-driver" class="input" value="${PCT.esc(v ? (v.Driver_Name || '') : '')}" /></div>
        <div class="field"><label>เบอร์โทรประจำรถ</label><input id="veh-phone" class="input" value="${PCT.esc(v ? PCT.fmtPhone(v.Phone || '') : '')}" /></div>
        <div class="field"><label>สถานะรถ</label>
          <select id="veh-status" class="input">
            <option value="ใช้งาน" ${!v || v.Status !== 'งดใช้' ? 'selected' : ''}>ใช้งานปกติ</option>
            <option value="งดใช้" ${v && v.Status === 'งดใช้' ? 'selected' : ''}>ซ่อมบำรุง / งดใช้</option>
          </select>
        </div>
        <div class="field"><label>หมายเหตุ</label><input id="veh-note" class="input" value="${PCT.esc(v ? (v.Note || '') : '')}" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="AdminApp.submitVehicle('${PCT.esc(v ? (v.Vehicle_ID || '') : '')}', '${PCT.esc(v ? (v.Plate_No || '') : '')}')">💾 บันทึกข้อมูลรถ</button>
      </div>`;
    $('adm-modal').classList.remove('hidden');
  }

  async function submitVehicle(vehicleId, oldPlate) {
    if (!PCT.isManager()) return PCT.toast(T('adm.manager_only'), 'error');
    const plate = $('veh-plate').value.trim();
    if (!plate) return PCT.toast('กรุณากรอกทะเบียนรถ', 'error');
    const res = await PCT.api('saveVehicle', {
      vehicleId,
      oldPlate,
      plate,
      site: $('veh-site').value.trim() || 'Bangna 邦纳',
      driverName: $('veh-driver').value.trim(),
      phone: PCT.fmtPhone($('veh-phone').value.trim()),
      status: $('veh-status').value,
      note: $('veh-note').value.trim()
    });
    if (!res.ok) return PCT.toast(res.error || 'บันทึกข้อมูลรถไม่สำเร็จ', 'error');
    closeModal();
    const b = await PCT.api('bootstrap');
    if (b.ok) { state.boot = b; populatePlateSelects(); renderSettings(); }
    PCT.toast(`✅ บันทึกข้อมูลรถทะเบียน ${res.plate} เรียบร้อยแล้ว`, 'success');
  }

  function openAddVehicleModal() {
    openVehicleModal();
  }

  function promptApiUrl() {
    const val = prompt('วาง Google Apps Script Web App URL (/exec):', PCT.getApiUrl());
    if (val === null) return;
    PCT.setApiUrl(val.trim()); PCT.setSession(null); location.reload();
  }
  /* ============================================================
   * CATALOG PRICING MANAGER (MANAGER + ADMIN) — WB1 ราคาและประวัติ
   * ============================================================ */
  async function loadCatalogAdmin() {
    const res = await PCT.api('getCatalogAdmin');
    if (!res.ok) return PCT.toast(res.error || 'โหลดแคตตาล็อกราคาไม่สำเร็จ', 'error');
    state.catalogAdmin = res.items || [];
    renderCatalogTable();
  }

  function renderCatalogTable() {
    const grp = ($('cat-filter-group') && $('cat-filter-group').value) || '';
    const act = ($('cat-filter-active') && $('cat-filter-active').value) || '';
    const q = ($('cat-search') && $('cat-search').value.trim().toLowerCase()) || '';
    const list = (state.catalogAdmin || []).filter(it => {
      if (grp && it.category !== grp) return false;
      const isAct = it.active === 'ไม่' ? 'ไม่' : 'ใช่';
      if (act && isAct !== act) return false;
      if (q && !`${it.id} ${it.nameTh} ${it.nameEn} ${it.nameZh} ${it.stockSku}`.toLowerCase().includes(q)) return false;
      return true;
    });
    $('catalog-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>รหัส</th><th>หมวด</th><th>ชื่อรายการสินค้า / บริการ</th><th class="num">ราคา (฿)</th><th>หน่วย</th><th>สถานะ</th><th>อัปเดตล่าสุด</th><th>จัดการ</th></tr></thead>
        <tbody>
          ${list.map(it => `
            <tr>
              <td><code>${PCT.esc(it.id)}</code>${it.stockSku ? `<div style="font-size:10.5px;color:var(--muted);">SKU: ${PCT.esc(it.stockSku)}</div>` : ''}</td>
              <td><span class="badge badge-blue">${PCT.esc(it.category)}</span></td>
              <td><strong>${PCT.esc(it.nameTh)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(it.nameEn || '')}</div></td>
              <td class="num"><strong style="color:var(--primary);font-size:14px;">฿${PCT.fmtMoney(it.price)}</strong></td>
              <td>${PCT.esc(it.unit)}</td>
              <td><span class="badge ${it.active === 'ไม่' ? 'badge-red' : 'badge-green'}">${it.active === 'ไม่' ? 'ปิดใช้' : 'เปิดใช้'}</span></td>
              <td style="font-size:11px;color:var(--muted);">${PCT.esc(it.updatedBy || '-')}<br/>${PCT.esc(it.updatedAt || '')}</td>
              <td><button class="btn btn-outline btn-sm" onclick="AdminApp.openCatalogEditModal('${PCT.esc(it.id)}')">✏️ แก้ราคา</button></td>
            </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">ไม่พบรายการสินค้า</td></tr>'}
        </tbody>
      </table>`;
  }

  function openCatalogEditModal(itemId) {
    const it = itemId ? (state.catalogAdmin || []).find(x => x.id === itemId) : null;
    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 10px;">${it ? `✏️ แก้ไขราคาสินค้า (${PCT.esc(it.id)})` : '➕ เพิ่มรายการราคาสินค้าใหม่ (WB1)'}</h3>
      <div class="form-grid">
        <div class="field"><label>รหัสรายการ</label><input id="cat-ed-id" class="input" value="${PCT.esc(it ? it.id : '')}" ${it ? 'readonly' : 'placeholder="ปล่อยว่างให้ระบบสร้างอัตโนมัติ"'} /></div>
        <div class="field"><label>หมวดสินค้า</label>
          <select id="cat-ed-cat" class="input">
            ${['air','washer','fridge','tv','vacuum','oow'].map(c => `<option value="${c}" ${(it ? it.category : 'air') === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>ราคาขาย (บาท ไม่รวม VAT) *</label><input id="cat-ed-price" type="number" step="0.01" min="0" class="input" value="${it ? it.price : 0}" style="font-weight:800;font-size:15px;" /></div>
        <div class="field"><label>หน่วย *</label><input id="cat-ed-unit" class="input" value="${PCT.esc(it ? it.unit : 'ชิ้น')}" /></div>
      </div>
      <div class="field"><label>ชื่อรายการ (ภาษาไทย) *</label><input id="cat-ed-th" class="input" value="${PCT.esc(it ? it.nameTh : '')}" /></div>
      <div class="form-grid">
        <div class="field"><label>ชื่อภาษาอังกฤษ</label><input id="cat-ed-en" class="input" value="${PCT.esc(it ? it.nameEn : '')}" /></div>
        <div class="field"><label>ชื่อภาษาจีน</label><input id="cat-ed-zh" class="input" value="${PCT.esc(it ? it.nameZh : '')}" /></div>
      </div>
      <div class="form-grid">
        <div class="field"><label>สถานะเปิดใช้งาน</label>
          <select id="cat-ed-active" class="input">
            <option value="ใช่" ${(!it || it.active !== 'ไม่') ? 'selected' : ''}>ใช่ (แสดงหน้าช่าง)</option>
            <option value="ไม่" ${(it && it.active === 'ไม่') ? 'selected' : ''}>ไม่ (ซ่อนจากหน้าช่าง)</option>
          </select>
        </div>
        <div class="field"><label>เหตุผลการเปลี่ยนราคา</label><input id="cat-ed-reason" class="input" placeholder="เช่น ปรับราคากลางตามประกาศ" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="AdminApp.submitCatalogItem()">💾 บันทึกราคาลง Master Catalog</button>
      </div>`;
    $('adm-modal').classList.remove('hidden');
  }

  async function submitCatalogItem() {
    const payload = {
      id: $('cat-ed-id').value.trim(),
      category: $('cat-ed-cat').value,
      price: Number($('cat-ed-price').value || 0),
      unit: $('cat-ed-unit').value.trim() || 'ชิ้น',
      nameTh: $('cat-ed-th').value.trim(),
      nameEn: $('cat-ed-en').value.trim(),
      nameZh: $('cat-ed-zh').value.trim(),
      active: $('cat-ed-active').value,
      reason: $('cat-ed-reason').value.trim()
    };
    if (!payload.nameTh) return PCT.toast('กรุณากรอกชื่อรายการภาษาไทย', 'error');
    const res = await PCT.api('saveCatalogItem', payload);
    if (!res.ok) return PCT.toast(res.error || 'บันทึกราคาไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`✅ บันทึกราคา ${res.id} (฿${PCT.fmtMoney(res.price)}) เรียบร้อยแล้ว!`, 'success');
    loadCatalogAdmin();
  }

  function saveApiUrl() { PCT.setApiUrl($('set-api-url').value.trim()); PCT.setSession(null); location.reload(); }
  /* ============================================================
   * STOCK USAGE REPORT (EASY VIEW + MULTI-SHEET EXCEL EXPORT)
   * ============================================================ */
  function setStockUsagePreset(preset) {
    const r = computePresetDates(preset);
    if ($('su-date-from')) $('su-date-from').value = r.from;
    if ($('su-date-to')) $('su-date-to').value = r.to;
    document.querySelectorAll('#su-date-pills .date-pill').forEach(b => b.classList.toggle('active', b.dataset.preset === preset));
    state.pagers.stockUsage = 1;
    renderStockUsageReport();
  }

  function onStockUsageCustomDate() {
    document.querySelectorAll('#su-date-pills .date-pill').forEach(b => b.classList.remove('active'));
    state.pagers.stockUsage = 1;
    renderStockUsageReport();
  }

  function resetStockUsageFilters() {
    if ($('su-plate')) $('su-plate').value = '';
    if ($('su-type')) $('su-type').value = '';
    if ($('su-search')) $('su-search').value = '';
    setStockUsagePreset('MONTH');
  }

  function setStockUsageTab(tab) {
    state.stockUsage.tab = tab || 'SKU';
    document.querySelectorAll('#su-sub-tabs .sub-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === state.stockUsage.tab));
    const isMom = state.stockUsage.tab === 'MOM';
    if ($('su-main-panel')) $('su-main-panel').classList.toggle('hidden', isMom);
    if ($('su-mom-panel')) $('su-mom-panel').classList.toggle('hidden', !isMom);
    if (isMom) {
      if (state.analytics) renderAnalytics(state.analytics);
      else loadAnalytics();
      return;
    }
    state.pagers.stockUsage = 1;
    renderStockUsageReport();
  }

  async function loadStockUsageReport(forceReload) {
    // Initialize default date range to current month on first open
    if (!state.stockUsage.loaded && $('su-date-from') && !$('su-date-from').value) {
      const r = computePresetDates('MONTH');
      $('su-date-from').value = r.from;
      $('su-date-to').value = r.to;
    }
    if (state.stockUsage.loaded && !forceReload) {
      renderStockUsageReport();
      return;
    }
    if ($('su-table-wrap')) {
      $('su-table-wrap').innerHTML = '<div style="padding:18px;text-align:center;color:var(--muted);">⏳ กำลังโหลดข้อมูลการใช้วัสดุและสต็อก...</div>';
    }
    let res = await PCT.api('getStockUsageReport', {});
    // Graceful fallback if Apps Script hasn't been redeployed yet
    if (!res.ok && /Unknown action/i.test(String(res.error || ''))) {
      const [ledRes, matRes] = await Promise.all([
        PCT.api('getStockLedger', { limit: 2500 }),
        PCT.api('getInventoryMatrix')
      ]);
      const whList = (matRes && matRes.warehouse) || (state.matrix && state.matrix.warehouse) || [];
      const vanBalances = (matRes && matRes.vanBalances) || (state.matrix && state.matrix.vanBalances) || [];
      const whMap = {};
      whList.forEach(w => { whMap[w.Stock_SKU] = w; });
      const fallbackRows = ((ledRes && ledRes.ledger) || [])
        .filter(r => r.Move_Type === 'JOB_ACTUAL_USE' || r.Move_Type === 'JOB_USE')
        .map(r => {
          const qty = PCT.round2(Math.abs(Number(r.Qty_Delta || 0)));
          const w = whMap[r.Stock_SKU] || {};
          const conv = Number(w.Conversion_Factor || 1);
          const uCost = Number(r.Unit_Cost_Snapshot || 0) || Number(w.Van_Unit_Cost || (conv > 0 ? Number(w.WH_Unit_Cost || 0) / conv : 0));
          return {
            date: normIsoDate(r.Timestamp),
            jobId: String(r.Ref_Doc_No || ''),
            soNumber: String(r.Ref_Doc_No || ''),
            plate: String(r.Location || 'ไม่ระบุรถ'),
            category: '',
            techId: String(r.Actor_ID || ''),
            techName: String(r.Actor_ID || ''),
            sku: String(r.Stock_SKU || ''),
            itemName: String(r.Item_Name || w.Item_Name || r.Stock_SKU || ''),
            unit: String(r.Unit || w.Van_Unit || w.Unit || 'ชิ้น'),
            freeQty: 0,
            billedQty: 0,
            actualQty: qty,
            unitCost: PCT.round2(uCost),
            totalCost: Math.abs(Number(r.Total_Cost || 0)) || PCT.round2(qty * uCost),
            source: 'LEDGER_FALLBACK'
          };
        });
      res = { ok: true, rows: fallbackRows, warehouse: whList, vanBalances };
    }
    if (!res.ok) {
      if ($('su-table-wrap')) $('su-table-wrap').innerHTML = `<div style="padding:16px;color:var(--danger);">❌ ${PCT.esc(res.error || 'โหลดข้อมูลไม่สำเร็จ')}</div>`;
      return PCT.toast(res.error || 'โหลดรายงานสต็อกไม่สำเร็จ', 'error');
    }
    state.stockUsage.loaded = true;
    state.stockUsage.rows = res.rows || [];
    state.stockUsage.warehouse = res.warehouse || [];
    state.stockUsage.vanBalances = res.vanBalances || [];
    if (res.warehouse && res.warehouse.length) state.matrix.warehouse = res.warehouse;
    if (res.vanBalances && res.vanBalances.length) state.matrix.vanBalances = res.vanBalances;
    renderStockUsageReport();
  }

  function getFilteredStockUsageRows() {
    const dFrom = ($('su-date-from') && $('su-date-from').value) || '';
    const dTo = ($('su-date-to') && $('su-date-to').value) || '';
    const plate = ($('su-plate') && $('su-plate').value) || '';
    const usageType = ($('su-type') && $('su-type').value) || '';
    const q = (($('su-search') && $('su-search').value) || '').trim().toLowerCase();

    return (state.stockUsage.rows || []).filter(r => {
      const dt = normIsoDate(r.date);
      if (dFrom && dt && dt < dFrom) return false;
      if (dTo && dt && dt > dTo) return false;
      if (plate && r.plate !== plate) return false;
      if (usageType === 'FREE' && !(Number(r.freeQty || 0) > 0)) return false;
      if (usageType === 'BILLED' && !(Number(r.billedQty || 0) > 0)) return false;
      if (q && !`${r.sku || ''} ${r.itemName || ''} ${r.soNumber || ''} ${r.jobId || ''} ${r.plate || ''} ${r.techName || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function aggregateStockUsage(rows) {
    const whMap = {};
    (state.stockUsage.warehouse || state.matrix.warehouse || []).forEach(w => {
      whMap[w.Stock_SKU] = w;
    });
    const vanSumBySku = {};
    (state.stockUsage.vanBalances || state.matrix.vanBalances || []).forEach(v => {
      const s = v.Stock_SKU;
      if (!s) return;
      vanSumBySku[s] = PCT.round2((vanSumBySku[s] || 0) + Number(v.Current_On_Van || 0));
    });

    const bySku = {};
    const byVehicle = {};
    const jobSet = new Set();
    let totalQty = 0, totalFree = 0, totalBilled = 0, totalCost = 0;

    rows.forEach(r => {
      const qty = Number(r.actualQty || 0);
      const fq = Number(r.freeQty || 0);
      const bq = Number(r.billedQty || 0);
      const cost = Number(r.totalCost || 0);
      totalQty = PCT.round2(totalQty + qty);
      totalFree = PCT.round2(totalFree + fq);
      totalBilled = PCT.round2(totalBilled + bq);
      totalCost = PCT.round2(totalCost + cost);
      const jKey = r.jobId || r.soNumber;
      if (jKey) jobSet.add(jKey);

      const sKey = r.sku || 'UNKNOWN';
      if (!bySku[sKey]) {
        const w = whMap[sKey] || {};
        bySku[sKey] = {
          sku: sKey,
          name: r.itemName || w.Item_Name || sKey,
          unit: r.unit || w.Van_Unit || w.Unit || 'ชิ้น',
          whUnit: w.Unit || r.unit || 'ชิ้น',
          conv: Number(w.Conversion_Factor || 1),
          whQty: Number(w.Current_Qty || 0),
          vanTotalQty: Number(vanSumBySku[sKey] || 0),
          freeQty: 0, billedQty: 0, actualQty: 0, totalCost: 0, jobs: new Set()
        };
      }
      bySku[sKey].freeQty = PCT.round2(bySku[sKey].freeQty + fq);
      bySku[sKey].billedQty = PCT.round2(bySku[sKey].billedQty + bq);
      bySku[sKey].actualQty = PCT.round2(bySku[sKey].actualQty + qty);
      bySku[sKey].totalCost = PCT.round2(bySku[sKey].totalCost + cost);
      if (jKey) bySku[sKey].jobs.add(jKey);

      const vKey = r.plate || 'ไม่ระบุรถ';
      if (!byVehicle[vKey]) {
        byVehicle[vKey] = { plate: vKey, jobs: new Set(), freeQty: 0, billedQty: 0, actualQty: 0, totalCost: 0 };
      }
      if (jKey) byVehicle[vKey].jobs.add(jKey);
      byVehicle[vKey].freeQty = PCT.round2(byVehicle[vKey].freeQty + fq);
      byVehicle[vKey].billedQty = PCT.round2(byVehicle[vKey].billedQty + bq);
      byVehicle[vKey].actualQty = PCT.round2(byVehicle[vKey].actualQty + qty);
      byVehicle[vKey].totalCost = PCT.round2(byVehicle[vKey].totalCost + cost);
    });

    const skuList = Object.values(bySku).map(x => Object.assign({}, x, { jobCount: x.jobs.size }))
      .sort((a, b) => b.totalCost - a.totalCost || b.actualQty - a.actualQty);
    const vehicleList = Object.values(byVehicle).map(v => {
      const jc = v.jobs.size;
      return Object.assign({}, v, { jobCount: jc, avgCostPerJob: jc ? PCT.round2(v.totalCost / jc) : 0 });
    }).sort((a, b) => b.totalCost - a.totalCost || b.actualQty - a.actualQty);

    return { skuList, vehicleList, totalQty, totalFree, totalBilled, totalCost, totalJobs: jobSet.size };
  }

  function renderStockUsageReport(keepPage) {
    if (!keepPage) state.pagers.stockUsage = 1;
    const rows = getFilteredStockUsageRows();
    const agg = aggregateStockUsage(rows);
    const topSku = agg.skuList[0] || null;

    if ($('su-kpis')) {
      $('su-kpis').innerHTML = `
        <div class="kpi-card">
          <div class="kpi-label">วัสดุใช้จริงรวม</div>
          <div class="kpi-value">${PCT.fmtMoney(agg.totalQty)} <span style="font-size:13px;font-weight:600;">หน่วย</span></div>
          <div class="kpi-sub">🎁 แถมฟรี ${PCT.fmtMoney(agg.totalFree)} • 💵 คิดเงิน ${PCT.fmtMoney(agg.totalBilled)}</div>
        </div>
        <div class="kpi-card green">
          <div class="kpi-label">ต้นทุนวัสดุรวม (฿)</div>
          <div class="kpi-value">฿${PCT.fmtMoney(agg.totalCost)}</div>
          <div class="kpi-sub">เฉลี่ย ฿${PCT.fmtMoney(agg.totalJobs ? agg.totalCost / agg.totalJobs : 0)} / ใบงาน</div>
        </div>
        <div class="kpi-card amber">
          <div class="kpi-label">ใบงาน & รถที่ใช้งาน</div>
          <div class="kpi-value">${agg.totalJobs} งาน / ${agg.vehicleList.length} คัน</div>
          <div class="kpi-sub">จำนวน ${rows.length} รายการเบิกใช้ • ${agg.skuList.length} SKU</div>
        </div>
        <div class="kpi-card purple">
          <div class="kpi-label">อุปกรณ์ใช้มากสุด (ต้นทุน)</div>
          <div class="kpi-value" style="font-size:15px;">${topSku ? PCT.esc(topSku.name) : '-'}</div>
          <div class="kpi-sub">${topSku ? `${PCT.fmtMoney(topSku.actualQty)} ${PCT.esc(topSku.unit)} (฿${PCT.fmtMoney(topSku.totalCost)})` : 'ไม่มีข้อมูลในช่วงที่เลือก'}</div>
        </div>`;
    }

    const tab = state.stockUsage.tab || 'SKU';
    const dFrom = ($('su-date-from') && $('su-date-from').value) || 'ทั้งหมด';
    const dTo = ($('su-date-to') && $('su-date-to').value) || 'ปัจจุบัน';

    if ($('su-summary-bar')) {
      $('su-summary-bar').innerHTML = `
        <div><span>ช่วงข้อมูล: <strong>${PCT.esc(dFrom)}</strong> ถึง <strong>${PCT.esc(dTo)}</strong></span> • <span>พบ <strong>${rows.length}</strong> รายการ (${agg.skuList.length} SKU / ${agg.vehicleList.length} คัน)</span></div>
        <div><span>ต้นทุนรวม: <strong style="color:var(--primary);font-size:14px;">฿${PCT.fmtMoney(agg.totalCost)}</strong></span></div>`;
    }

    const wrap = $('su-table-wrap');
    const pager = $('su-pager');
    if (!wrap) return;

    if (tab === 'SKU') {
      if (pager) pager.innerHTML = '';
      wrap.innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th>SKU</th><th>ชื่ออุปกรณ์ / วัสดุ</th><th class="num">จำนวนงาน</th>
              <th class="num">🎁 แถมฟรี</th><th class="num">💵 คิดเงิน</th>
              <th class="num">รวมใช้จริง</th><th>แปลงหน่วยนับง่าย</th>
              <th class="num">ต้นทุนรวม (฿)</th><th class="num">คงเหลือคลังกลาง</th><th class="num">คงเหลือรวมทุกคัน</th>
            </tr>
          </thead>
          <tbody>
            ${agg.skuList.map(s => `
              <tr>
                <td><code>${PCT.esc(s.sku)}</code></td>
                <td><strong>${PCT.esc(s.name)}</strong></td>
                <td class="num">${s.jobCount}</td>
                <td class="num" style="color:#0369A1;">${PCT.fmtMoney(s.freeQty)}</td>
                <td class="num" style="color:#059669;">${PCT.fmtMoney(s.billedQty)}</td>
                <td class="num"><strong>${PCT.fmtMoney(s.actualQty)}</strong> ${PCT.esc(s.unit)}</td>
                <td style="font-weight:700;color:#065F46;background:#F0FDF4;">${PCT.esc(PCT.formatRollBalance(s.actualQty, s.conv, s.whUnit, s.unit))}</td>
                <td class="num"><strong style="color:var(--primary);">฿${PCT.fmtMoney(s.totalCost)}</strong></td>
                <td class="num">${PCT.fmtMoney(s.whQty)} ${PCT.esc(s.whUnit)}</td>
                <td class="num">${PCT.fmtMoney(s.vanTotalQty)} ${PCT.esc(s.unit)}</td>
              </tr>`).join('') || '<tr><td colspan="10" style="text-align:center;color:var(--muted);">ไม่พบข้อมูลการใช้วัสดุในช่วงเวลาที่เลือก</td></tr>'}
          </tbody>
        </table>`;
    } else if (tab === 'VEHICLE') {
      if (pager) pager.innerHTML = '';
      const maxCost = Math.max(1, ...agg.vehicleList.map(v => v.totalCost));
      wrap.innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th>ทะเบียนรถ / ทีมช่าง</th><th class="num">จำนวนงาน</th>
              <th class="num">🎁 แถมฟรี</th><th class="num">💵 คิดเงิน</th>
              <th class="num">รวมใช้จริง (หน่วย)</th><th class="num">ต้นทุนรวม (฿)</th>
              <th class="num">เฉลี่ย / งาน</th><th>สัดส่วนต้นทุน</th>
            </tr>
          </thead>
          <tbody>
            ${agg.vehicleList.map(v => {
              const pctBar = Math.round((v.totalCost / maxCost) * 100);
              return `<tr>
                <td><strong>${PCT.esc(v.plate)}</strong></td>
                <td class="num">${v.jobCount}</td>
                <td class="num" style="color:#0369A1;">${PCT.fmtMoney(v.freeQty)}</td>
                <td class="num" style="color:#059669;">${PCT.fmtMoney(v.billedQty)}</td>
                <td class="num"><strong>${PCT.fmtMoney(v.actualQty)}</strong></td>
                <td class="num"><strong style="color:var(--primary);">฿${PCT.fmtMoney(v.totalCost)}</strong></td>
                <td class="num">฿${PCT.fmtMoney(v.avgCostPerJob)}</td>
                <td><div class="bar-track"><div class="bar-fill" style="width:${pctBar}%"></div></div></td>
              </tr>`;
            }).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">ไม่พบข้อมูลการใช้วัสดุรายรถในช่วงเวลาที่เลือก</td></tr>'}
          </tbody>
        </table>`;
    } else {
      const pg = paginateList(rows, 'stockUsage');
      wrap.innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th>วันที่บริการ</th><th>Order (SO)</th><th>ทะเบียนรถ</th><th>ช่าง</th>
              <th>SKU</th><th>อุปกรณ์ / วัสดุ</th>
              <th class="num">🎁 แถมฟรี</th><th class="num">💵 คิดเงิน</th>
              <th class="num">ใช้จริงรวม</th><th class="num">ต้นทุน (฿)</th>
            </tr>
          </thead>
          <tbody>
            ${pg.slice.map(r => `
              <tr>
                <td style="white-space:nowrap;">${PCT.esc(PCT.formatDateDMY(r.date))}</td>
                <td><strong>${PCT.esc(r.soNumber || r.jobId || '-')}</strong></td>
                <td>${PCT.esc(r.plate)}</td>
                <td style="font-size:12px;">${PCT.esc(r.techName || r.techId || '-')}</td>
                <td><code>${PCT.esc(r.sku)}</code></td>
                <td>${PCT.esc(r.itemName)}</td>
                <td class="num" style="color:#0369A1;">${r.freeQty ? PCT.fmtMoney(r.freeQty) : '-'}</td>
                <td class="num" style="color:#059669;">${r.billedQty ? PCT.fmtMoney(r.billedQty) : '-'}</td>
                <td class="num"><strong>${PCT.fmtMoney(r.actualQty)}</strong> ${PCT.esc(r.unit)}</td>
                <td class="num">฿${PCT.fmtMoney(r.totalCost)}</td>
              </tr>`).join('') || '<tr><td colspan="10" style="text-align:center;color:var(--muted);">ไม่พบรายการตัดสต็อกตามเงื่อนไขที่เลือก</td></tr>'}
          </tbody>
        </table>`;
      if (pager) pager.innerHTML = pg.html;
    }
  }

  function exportStockUsageXlsx() {
    const rows = getFilteredStockUsageRows();
    if (!rows.length && !(state.stockUsage.warehouse || []).length) {
      return PCT.toast('ไม่มีข้อมูลสำหรับออกรายงาน Excel', 'warning');
    }
    const agg = aggregateStockUsage(rows);
    const s1 = [
      ['SKU', 'ชื่ออุปกรณ์/วัสดุ', 'หน่วยย่อย', 'จำนวนงาน', 'ใช้แถมฟรี', 'ใช้คิดเงินเพิ่ม', 'รวมใช้จริง', 'แปลงหน่วยนับง่าย', 'ต้นทุนรวม (฿)', 'คงเหลือคลังกลาง', 'หน่วยคลัง', 'คงเหลือรวมทุกคัน'],
      ...agg.skuList.map(s => [
        s.sku, s.name, s.unit, s.jobCount, s.freeQty, s.billedQty, s.actualQty,
        PCT.formatRollBalance(s.actualQty, s.conv, s.whUnit, s.unit),
        s.totalCost, s.whQty, s.whUnit, s.vanTotalQty
      ])
    ];
    const s2 = [
      ['ทะเบียนรถ / ทีมช่าง', 'จำนวนใบงาน', 'ใช้แถมฟรี', 'ใช้คิดเงินเพิ่ม', 'รวมใช้จริง (หน่วย)', 'ต้นทุนรวม (฿)', 'ต้นทุนเฉลี่ย/งาน (฿)'],
      ...agg.vehicleList.map(v => [v.plate, v.jobCount, v.freeQty, v.billedQty, v.actualQty, v.totalCost, v.avgCostPerJob])
    ];
    const s3 = [
      ['วันที่บริการ', 'Order (SO)', 'Job ID', 'ทะเบียนรถ', 'ช่าง', 'หมวดสินค้า', 'SKU', 'ชื่ออุปกรณ์/วัสดุ', 'หน่วย', 'ใช้แถมฟรี', 'ใช้คิดเงินเพิ่ม', 'ใช้จริงรวม', 'ต้นทุน/หน่วย (฿)', 'ต้นทุนรวม (฿)'],
      ...rows.map(r => [
        PCT.formatDateDMY(r.date), r.soNumber || '', r.jobId || '', r.plate || '', r.techName || r.techId || '',
        r.category || '', r.sku || '', r.itemName || '', r.unit || '',
        Number(r.freeQty || 0), Number(r.billedQty || 0), Number(r.actualQty || 0),
        Number(r.unitCost || 0), Number(r.totalCost || 0)
      ])
    ];
    const s4 = [
      ['ตำแหน่ง (คลัง/รถ)', 'SKU', 'ชื่ออุปกรณ์/วัสดุ', 'คงเหลือปัจจุบัน', 'หน่วย', 'แปลงหน่วยนับง่าย', 'ใช้จริงสะสม', 'เพดาน/จุดสั่งซื้อ'],
      ...(state.stockUsage.warehouse || state.matrix.warehouse || []).map(w => [
        'WH-BANGNA (คลังกลาง)', w.Stock_SKU || '', w.Item_Name || '', Number(w.Current_Qty || 0),
        w.Unit || '', `${Number(w.Current_Qty || 0)} ${w.Unit || ''}`, '', Number(w.Reorder_Point || 0)
      ]),
      ...(state.stockUsage.vanBalances || state.matrix.vanBalances || []).map(v => {
        const meta = getWhMetaForSku(v.Stock_SKU);
        return [
          v.Plate_No || '', v.Stock_SKU || '', v.Item_Name || '', Number(v.Current_On_Van || 0),
          v.Unit || '', PCT.formatRollBalance(v.Current_On_Van, meta.conv, meta.whUnit, v.Unit),
          Number(v.Total_Job_Used || 0), Number(v.Max_Cap || 0)
        ];
      })
    ];

    const dFrom = ($('su-date-from') && $('su-date-from').value) || 'ALL';
    const dTo = ($('su-date-to') && $('su-date-to').value) || PCT.todayStr();
    if (window.PCTExport && window.PCTExport.buildXlsx) {
      const blob = PCTExport.buildXlsx([
        { name: 'สรุปการใช้วัสดุ_SKU', rows: s1 },
        { name: 'สรุปการใช้รายรถ', rows: s2 },
        { name: 'รายละเอียดรายใบงาน_SO', rows: s3 },
        { name: 'สต็อกคงเหลือคลังและรถ', rows: s4 }
      ]);
      PCTExport.downloadBlob(blob, `PCT_StockUsage_Report_${dFrom}_to_${dTo}.xlsx`);
      PCT.toast(`📊 ดาวน์โหลดรายงานสต็อก 4 ชีท (${rows.length} รายการ) เรียบร้อยแล้ว!`, 'success');
    } else {
      PCT.exportCsv(`PCT_StockUsage_${dFrom}_to_${dTo}.csv`, s1[0], s1.slice(1));
    }
  }

  function closeModal() { $('adm-modal').classList.add('hidden'); }
  function closePrint() {
    $('print-overlay').classList.add('hidden');
    if ($('print-copy-mode')) $('print-copy-mode').classList.remove('hidden');
    if ($('btn-toggle-print-edit')) $('btn-toggle-print-edit').classList.remove('hidden');
  }

  /* ============================================================================
   * QUOTATION TEMPLATE EDITOR & SAVE-AS-NEW REGISTRY (Admin & Manager)
   * ============================================================================ */
  const LOCAL_QT_STORAGE = 'pct.v4.localQuotations';

  function getLocalQuotationsBackup() {
    try { return JSON.parse(localStorage.getItem(LOCAL_QT_STORAGE) || '[]'); } catch (_) { return []; }
  }

  function saveLocalQuotationBackup(qtObj) {
    const list = getLocalQuotationsBackup();
    const idx = list.findIndex(x => x.Quote_No === qtObj.Quote_No);
    if (idx >= 0) list[idx] = qtObj;
    else list.unshift(qtObj);
    localStorage.setItem(LOCAL_QT_STORAGE, JSON.stringify(list.slice(0, 300)));
  }

  async function loadQuotations() {
    const res = await PCT.api('getQuotations', {});
    if (res && res.ok) {
      const serverList = res.quotations || [];
      const seen = new Set(serverList.map(q => q.Quote_No));
      const localExtra = getLocalQuotationsBackup().filter(q => q.Quote_No && !seen.has(q.Quote_No));
      state.quotations = [...serverList, ...localExtra];
    } else {
      state.quotations = getLocalQuotationsBackup();
    }
    renderQuotationsTable();
  }

  function parseQtItems(qt) {
    try {
      const raw = typeof qt.Items_JSON === 'string' ? JSON.parse(qt.Items_JSON || '[]') : (qt.items || []);
      return Array.isArray(raw) ? raw : [];
    } catch (_) { return []; }
  }

  function renderQuotationsTable() {
    const wrap = $('quotations-table-wrap');
    if (!wrap) return;
    const q = (($('filter-qt-search') && $('filter-qt-search').value) || '').trim().toLowerCase();
    const stFilter = ($('filter-qt-status') && $('filter-qt-status').value) || '';
    const list = (state.quotations || []).filter(qt => {
      const st = String(qt.Status || 'ACTIVE').toUpperCase();
      if (stFilter && st !== stFilter) return false;
      if (q && !`${qt.Quote_No} ${qt.Parent_Quote_No || ''} ${qt.SO_Number || ''} ${qt.Customer_Name || ''} ${qt.Customer_Phone || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    wrap.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>เลขใบเสนอราคา</th>
            <th>วันที่ / ยืนราคา</th>
            <th>อ้างอิง Order (SO)</th>
            <th>ลูกค้า</th>
            <th class="num">ยอดสุทธิ (฿)</th>
            <th>ผู้บันทึก</th>
            <th>สถานะ</th>
            <th>จัดการ</th>
          </tr>
        </thead>
        <tbody>
          ${list.map(qt => {
            const realIdx = state.quotations.indexOf(qt);
            const isVoid = String(qt.Status || 'ACTIVE').toUpperCase() === 'CANCELLED';
            return `
              <tr>
                <td>
                  <strong>${PCT.esc(qt.Quote_No)}</strong>
                  ${qt.Parent_Quote_No ? `<div style="font-size:10.5px;color:#0369A1;">↳ สร้างใหม่จาก ${PCT.esc(qt.Parent_Quote_No)}</div>` : ''}
                </td>
                <td>${PCT.esc(PCT.formatDateDMY(qt.Quote_Date))}<div style="font-size:10.5px;color:var(--muted);">ยืนราคา ${Number(qt.Valid_Days || 15)} วัน</div></td>
                <td>${PCT.esc(qt.SO_Number || '-')}<div style="font-size:10.5px;color:var(--muted);">${PCT.esc(qt.Plate_No || '')}</div></td>
                <td><strong>${PCT.esc(qt.Customer_Name || '-')}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(PCT.fmtPhone(qt.Customer_Phone) || '')}</div></td>
                <td class="num"><strong style="color:var(--primary);font-size:14px;">฿${PCT.fmtMoney(qt.Grand_Total)}</strong></td>
                <td style="font-size:11px;color:var(--muted);">${PCT.esc(qt.Updated_By || qt.Created_By || '-')}</td>
                <td><span class="badge ${isVoid ? 'badge-red' : 'badge-green'}">${isVoid ? 'CANCELLED' : 'ACTIVE'}</span></td>
                <td style="white-space:nowrap;">
                  <button class="btn btn-primary btn-sm" onclick="AdminApp.openEditQuotationByIdx(${realIdx})">✏️ แก้ไข / เซฟใบใหม่</button>
                  <button class="btn btn-outline btn-sm" onclick="AdminApp.downloadQuotationPngByIdx(${realIdx})">📥 PNG</button>
                  <button class="btn btn-outline btn-sm" onclick="AdminApp.printQuotationByIdx(${realIdx})">🖨️ A4/PDF</button>
                  ${!isVoid ? `<button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="AdminApp.cancelQuotationByNo('${PCT.esc(qt.Quote_No)}')">✕</button>` : ''}
                </td>
              </tr>`;
          }).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:18px;">ยังไม่มีใบเสนอราคาที่บันทึกไว้ — กด "➕ สร้างใบเสนอราคาใหม่" หรือเปิดจากหน้าตรวจใบงานได้เลยครับ</td></tr>'}
        </tbody>
      </table>`;
  }

  function openNewQuotationModal() {
    openQuotationEditorModal({
      quoteNo: '',
      parentQuoteNo: '',
      quoteDate: PCT.todayStr(),
      validDays: 15,
      sourceJobId: '',
      soNumber: '',
      plateNo: '',
      customerName: '',
      customerPhone: '',
      customerTaxId: '',
      customerAddress: '',
      discountAmount: 0,
      vatRate: 7,
      note: '',
      items: [{ code: '', name: '', qty: 1, unit: 'งาน', unitPrice: 0, discountPct: 0 }]
    });
  }

  function openQuotationFromJob(jobIdx) {
    const j = state.jobs[jobIdx];
    if (!j) return;
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    openQuotationEditorModal({
      quoteNo: '',
      parentQuoteNo: '',
      quoteDate: normIsoDate(j.Service_Date) || PCT.todayStr(),
      validDays: 15,
      sourceJobId: j.Job_ID || '',
      soNumber: j.SO_Number || '',
      plateNo: j.Plate_No || '',
      customerName: j.Customer_Name || '',
      customerPhone: PCT.fmtPhone(j.Customer_Phone || ''),
      customerTaxId: String(j.Customer_Tax_ID || '').replace(/^'+/, ''),
      customerAddress: j.Customer_Address || '',
      discountAmount: Number(j.Discount_Amount || 0),
      vatRate: Number(j.VAT_Rate != null ? j.VAT_Rate : (comp.vatRate || 7)),
      note: String(j.Discount_Note || '').replace(/^\[ลด\s*[\d.]+%\]\s*/, '').trim(),
      items: (j.items || []).length
        ? (j.items || []).map(it => ({
            code: it.Item_ID || '',
            name: it.Item_Name || '',
            qty: Number(it.Qty || 1),
            unit: it.Unit || 'ชิ้น',
            unitPrice: Number(it.Locked_Unit_Price || 0),
            discountPct: Number(it.Item_Discount_Pct || 0)
          }))
        : [{ code: '', name: 'ค่าบริการติดตั้ง / อุปกรณ์', qty: 1, unit: 'งาน', unitPrice: 0, discountPct: 0 }],
      returnToJobIdx: jobIdx
    });
  }

  function openEditQuotationByIdx(qtIdx) {
    const qt = state.quotations[qtIdx];
    if (!qt) return;
    const parsed = parseQtItems(qt);
    openQuotationEditorModal({
      quoteNo: qt.Quote_No || '',
      parentQuoteNo: qt.Parent_Quote_No || '',
      quoteDate: normIsoDate(qt.Quote_Date) || PCT.todayStr(),
      validDays: Number(qt.Valid_Days || 15),
      sourceJobId: qt.Source_Job_ID || '',
      soNumber: qt.SO_Number || '',
      plateNo: qt.Plate_No || '',
      customerName: qt.Customer_Name || '',
      customerPhone: PCT.fmtPhone(qt.Customer_Phone || ''),
      customerTaxId: String(qt.Customer_Tax_ID || '').replace(/^'+/, ''),
      customerAddress: qt.Customer_Address || '',
      discountAmount: Number(qt.Discount_Amount || 0),
      vatRate: Number(qt.VAT_Rate != null ? qt.VAT_Rate : 7),
      note: qt.Note || '',
      items: parsed.length ? parsed.map(it => ({
        code: it.code || '',
        name: it.name || '',
        qty: Number(it.qty || 1),
        unit: it.unit || 'ชิ้น',
        unitPrice: Number(it.unitPrice || 0),
        discountPct: Number(it.discountPct || 0)
      })) : [{ code: '', name: '', qty: 1, unit: 'งาน', unitPrice: 0, discountPct: 0 }]
    });
  }

  function openQuotationEditorModal(draft) {
    state.qtEditor = JSON.parse(JSON.stringify(draft));
    const ed = state.qtEditor;
    const catOpts = ((state.boot && state.boot.catalog) || []).map(c =>
      `<option value="${PCT.esc(c.id)}">[${PCT.esc(c.category)}] ${PCT.esc(c.nameTh)} (฿${PCT.fmtMoney(c.price || 0)}/${PCT.esc(c.unit)})</option>`
    ).join('');
    const plateOpts = '<option value="">- ไม่ระบุ -</option>' + ((state.boot && state.boot.vehicles) || []).map(v =>
      `<option value="${PCT.esc(v.Plate_No)}" ${ed.plateNo === v.Plate_No ? 'selected' : ''}>${PCT.esc(v.Plate_No)}</option>`
    ).join('');

    $('adm-modal-body').innerHTML = `
      <div class="adm-modal-top">
        <div>
          <h3 style="margin:0;">📝 Template แก้ไขใบเสนอราคา ${ed.quoteNo ? `(${PCT.esc(ed.quoteNo)})` : '(สร้างใบใหม่)'}</h3>
          <div style="font-size:12px;color:var(--muted);">แก้ไขชื่อลูกค้า รายการ ราคา ส่วนลด หมายเหตุ แล้วกด <strong>"🆕 เซฟเป็นใบเสนอราคาใบใหม่"</strong> เพื่อออกเลข QT ใหม่ได้ทันที</div>
        </div>
        <button type="button" class="adm-close-btn" onclick="${ed.returnToJobIdx != null ? `AdminApp.inspectJob(${ed.returnToJobIdx})` : 'AdminApp.closeModal()'}">✕ ปิด</button>
      </div>

      <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;padding:12px;margin-bottom:10px;">
        <div class="form-grid">
          <div class="field">
            <label>อ้างอิงเลข Order (SO)</label>
            <div style="display:flex;gap:6px;">
              <input id="qt-so" class="input" value="${PCT.esc(ed.soNumber || '')}" placeholder="ASTH.............." style="text-transform:uppercase;font-weight:700;flex:1;" />
              <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.fillQuotationFromSo()" title="ดึงข้อมูลลูกค้าและรายการจากใบงานนี้">🔍 ดึงจาก SO</button>
            </div>
          </div>
          <div class="field"><label>วันที่เสนอราคา *</label><input id="qt-date" type="date" class="input" value="${PCT.esc(ed.quoteDate || PCT.todayStr())}" /></div>
          <div class="field"><label>ยืนราคา (วัน)</label><input id="qt-valid" type="number" min="1" max="180" class="input" value="${Number(ed.validDays || 15)}" /></div>
          <div class="field"><label>ทะเบียนรถ / ทีมช่าง</label><select id="qt-plate" class="input">${plateOpts}</select></div>
          <div class="field"><label>ชื่อลูกค้า / บริษัท *</label><input id="qt-cname" class="input" value="${PCT.esc(ed.customerName || '')}" placeholder="ชื่อ-นามสกุล หรือชื่อบริษัทลูกค้า" /></div>
          <div class="field"><label>เบอร์โทรลูกค้า</label><input id="qt-cphone" class="input" value="${PCT.esc(ed.customerPhone || '')}" placeholder="08x-xxx-xxxx" /></div>
          <div class="field"><label>เลขประจำตัวผู้เสียภาษี (ถ้ามี)</label><input id="qt-ctax" class="input" maxlength="13" value="${PCT.esc(ed.customerTaxId || '')}" /></div>
          <div class="field"><label>อัตราภาษี (VAT)</label>
            <select id="qt-vat-rate" class="input" onchange="AdminApp.renderQuotationEditorTotals()">
              <option value="7" ${Number(ed.vatRate) !== 0 ? 'selected' : ''}>คิด VAT 7% (มาตรฐานบริษัท)</option>
              <option value="0" ${Number(ed.vatRate) === 0 ? 'selected' : ''}>ไม่คิด VAT (0%)</option>
            </select>
          </div>
        </div>
        <div class="field" style="margin-top:6px;"><label>ที่อยู่ลูกค้า (ถ้ามี)</label><input id="qt-caddr" class="input" value="${PCT.esc(ed.customerAddress || '')}" placeholder="บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์" /></div>
      </div>

      <div style="border:1.5px solid #93C5FD;background:#F0F9FF;border-radius:10px;padding:12px;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <div style="font-weight:800;font-size:13px;color:#0F4C81;">📋 รายการสินค้า / ค่าบริการในใบเสนอราคา (แก้ไขได้ทุกช่อง)</div>
          <button type="button" class="btn btn-outline btn-sm" style="background:#fff;" onclick="AdminApp.addQtBlankLine()">➕ เพิ่มรายการพิมพ์เอง</button>
        </div>
        <div class="toolbar" style="margin-bottom:8px;">
          <select id="qt-pick-cat" class="input" style="flex:1;"><option value="">-- เลือกเพิ่มรายการจากตารางราคากลาง --</option>${catOpts}</select>
          <button type="button" class="btn btn-primary btn-sm" onclick="AdminApp.addQtFromCatalog()">➕ เพิ่มจากราคากลาง</button>
        </div>
        <div style="display:grid;grid-template-columns:2.2fr .6fr .6fr .9fr .7fr .9fr auto;gap:6px;font-size:11px;font-weight:700;color:#475569;padding:0 4px 4px;">
          <div>รายการ</div><div>จำนวน</div><div>หน่วย</div><div>ราคา/หน่วย</div><div>ลด (%)</div><div style="text-align:right;">รวม (฿)</div><div></div>
        </div>
        <div id="qt-lines-wrap" style="max-height:240px;overflow-y:auto;"></div>

        <div class="form-grid" style="margin-top:10px;">
          <div class="field"><label>ส่วนลดท้ายบิลเพิ่มเติม (บาท)</label><input id="qt-disc-amt" type="number" step="0.01" min="0" class="input" value="${Number(ed.discountAmount || 0)}" oninput="AdminApp.renderQuotationEditorTotals()" /></div>
          <div class="field"><label>หมายเหตุ / เงื่อนไขใบเสนอราคา</label><input id="qt-note" class="input" value="${PCT.esc(ed.note || '')}" placeholder="เช่น ราคารวมค่าแรงติดตั้งแล้ว, รับประกันงานติดตั้ง..." /></div>
        </div>
        <div id="qt-totals-preview" style="background:#fff;border:1px solid #BAE6FD;border-radius:8px;padding:10px 12px;margin-top:8px;text-align:right;font-size:13px;"></div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding-top:8px;border-top:1px solid var(--border);">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.downloadCurrentEditorQuotationPng()">📥 ดาวน์โหลด PNG</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.previewCurrentEditorQuotationA4()">🖨️ ดูตัวอย่าง A4 / PDF</button>
          ${ed.sourceJobId ? `
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:#065F46;background:#ECFDF5;border:1px solid #A7F3D0;padding:5px 9px;border-radius:8px;cursor:pointer;">
              <input type="checkbox" id="qt-sync-case-img" checked />
              <span>อัปเดตรูปใบเสนอราคานี้เข้าเคส ${PCT.esc(ed.soNumber || ed.sourceJobId)} ด้วย</span>
            </label>` : ''}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-ghost" onclick="${ed.returnToJobIdx != null ? `AdminApp.inspectJob(${ed.returnToJobIdx})` : 'AdminApp.closeModal()'}">ยกเลิก</button>
          ${ed.quoteNo ? `<button type="button" class="btn btn-outline" onclick="AdminApp.saveQuotationSubmit('UPDATE')">💾 บันทึกทับใบเดิม (${PCT.esc(ed.quoteNo)})</button>` : ''}
          <button type="button" id="btn-qt-save-new" class="btn btn-success" onclick="AdminApp.saveQuotationSubmit('NEW')">🆕 เซฟเป็นใบเสนอราคาใบใหม่</button>
        </div>
      </div>`;

    renderQuotationEditorLines();
    $('adm-modal').classList.remove('hidden');
  }

  async function fillQuotationFromSo() {
    const so = (($('qt-so') && $('qt-so').value) || '').trim().toUpperCase();
    if (!so) return PCT.toast('กรุณาพิมพ์เลข Order (ASTH...) ก่อนกดดึงข้อมูล', 'warning');
    if (!state.jobs || !state.jobs.length) await loadJobs();
    const j = (state.jobs || []).find(x => String(x.SO_Number || '').trim().toUpperCase() === so);
    if (!j) return PCT.toast(`ไม่พบใบงานเลข ${so} ในระบบ`, 'warning');
    state.qtEditor.sourceJobId = j.Job_ID || '';
    state.qtEditor.soNumber = j.SO_Number || so;
    if ($('qt-cname')) $('qt-cname').value = j.Customer_Name || '';
    if ($('qt-cphone')) $('qt-cphone').value = PCT.fmtPhone(j.Customer_Phone || '');
    if ($('qt-ctax')) $('qt-ctax').value = String(j.Customer_Tax_ID || '').replace(/^'+/, '');
    if ($('qt-caddr')) $('qt-caddr').value = j.Customer_Address || '';
    if ($('qt-plate') && j.Plate_No) $('qt-plate').value = j.Plate_No;
    if ($('qt-disc-amt')) $('qt-disc-amt').value = Number(j.Discount_Amount || 0);
    if ($('qt-note')) $('qt-note').value = String(j.Discount_Note || '').replace(/^\[ลด\s*[\d.]+%\]\s*/, '').trim();
    if ((j.items || []).length) {
      state.qtEditor.items = j.items.map(it => ({
        code: it.Item_ID || '',
        name: it.Item_Name || '',
        qty: Number(it.Qty || 1),
        unit: it.Unit || 'ชิ้น',
        unitPrice: Number(it.Locked_Unit_Price || 0),
        discountPct: Number(it.Item_Discount_Pct || 0)
      }));
      renderQuotationEditorLines();
    }
    PCT.toast(`✅ ดึงข้อมูลลูกค้าและรายการจาก ${so} เรียบร้อยแล้ว`, 'success');
  }

  function computeQtEditorSnapshot() {
    const ed = state.qtEditor || { items: [] };
    const lines = (ed.items || []).map((it, idx) => {
      const qty = Math.max(0, Number(it.qty || 0));
      const unitPrice = Math.max(0, Number(it.unitPrice || 0));
      const gross = PCT.round2(qty * unitPrice);
      const discountPct = Math.min(100, Math.max(0, Number(it.discountPct || 0)));
      const discountAmt = PCT.round2(gross * (discountPct / 100));
      const lineTotal = PCT.round2(Math.max(0, gross - discountAmt));
      return {
        idx, code: it.code || '', name: String(it.name || ''),
        qty, unit: String(it.unit || 'ชิ้น'), unitPrice, discountPct, discountAmt, lineTotal
      };
    });
    const subtotal = PCT.round2(lines.reduce((s, l) => s + l.lineTotal, 0));
    const discount = PCT.round2(Math.min(subtotal, Math.max(0, Number(($('qt-disc-amt') && $('qt-disc-amt').value) || 0))));
    const beforeVat = PCT.round2(Math.max(0, subtotal - discount));
    const vatRate = Number(($('qt-vat-rate') && $('qt-vat-rate').value) != null ? $('qt-vat-rate').value : 7);
    const vat = PCT.round2(beforeVat * (vatRate / 100));
    const grandTotal = PCT.round2(beforeVat + vat);
    return {
      quoteNo: ed.quoteNo || '',
      parentQuoteNo: ed.parentQuoteNo || '',
      sourceJobId: ed.sourceJobId || '',
      soNumber: (($('qt-so') && $('qt-so').value) || '').trim().toUpperCase(),
      serviceDate: ($('qt-date') && $('qt-date').value) || PCT.todayStr(),
      validDays: Number(($('qt-valid') && $('qt-valid').value) || 15),
      plateNo: ($('qt-plate') && $('qt-plate').value) || '',
      customerName: (($('qt-cname') && $('qt-cname').value) || '').trim(),
      customerPhone: PCT.fmtPhone((($('qt-cphone') && $('qt-cphone').value) || '').trim()),
      customerTaxId: (($('qt-ctax') && $('qt-ctax').value) || '').trim(),
      customerAddress: (($('qt-caddr') && $('qt-caddr').value) || '').trim(),
      note: (($('qt-note') && $('qt-note').value) || '').trim(),
      lines, subtotal, discount, beforeVat, vatRate, vat, grandTotal,
      bahtText: PCT.thaiBahtText(grandTotal)
    };
  }

  function renderQuotationEditorLines() {
    const wrap = $('qt-lines-wrap');
    if (!wrap || !state.qtEditor) return;
    const snap = computeQtEditorSnapshot();
    wrap.innerHTML = snap.lines.map((l, i) => `
      <div style="display:grid;grid-template-columns:2.2fr .6fr .6fr .9fr .7fr .9fr auto;gap:6px;margin-bottom:6px;align-items:center;">
        <input class="input" value="${PCT.esc(l.name)}" placeholder="ชื่อรายการสินค้า / บริการ" oninput="AdminApp.setQtField(${i},'name',this.value,true)" />
        <input class="input" type="number" step="0.5" min="0" value="${l.qty}" oninput="AdminApp.setQtField(${i},'qty',Number(this.value),true)" />
        <input class="input" value="${PCT.esc(l.unit)}" placeholder="หน่วย" oninput="AdminApp.setQtField(${i},'unit',this.value,true)" />
        <input class="input" type="number" step="0.01" min="0" value="${l.unitPrice}" oninput="AdminApp.setQtField(${i},'unitPrice',Number(this.value),true)" />
        <input class="input" type="number" step="1" min="0" max="100" value="${l.discountPct}" title="ส่วนลดรายการนี้ (%)" oninput="AdminApp.setQtField(${i},'discountPct',Number(this.value),true)" />
        <div id="qt-line-sum-${i}" style="text-align:right;font-weight:800;font-size:12.5px;color:#0F4C81;">฿${PCT.fmtMoney(l.lineTotal)}</div>
        <button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);padding:4px 7px;" onclick="AdminApp.removeQtLine(${i})">✕</button>
      </div>`).join('') || '<div style="text-align:center;color:var(--muted);padding:10px;font-size:12.5px;">ยังไม่มีรายการ กดเพิ่มรายการด้านบน</div>';
    renderQuotationEditorTotals();
  }

  function renderQuotationEditorTotals() {
    const el = $('qt-totals-preview');
    if (!el) return;
    const s = computeQtEditorSnapshot();
    s.lines.forEach((l, i) => {
      const cell = $('qt-line-sum-' + i);
      if (cell) cell.textContent = '฿' + PCT.fmtMoney(l.lineTotal);
    });
    el.innerHTML = `
      รวมเป็นเงิน: <strong>฿${PCT.fmtMoney(s.subtotal)}</strong>
      ${s.discount > 0 ? ` &nbsp;|&nbsp; ส่วนลดท้ายบิล: <strong style="color:#059669;">-฿${PCT.fmtMoney(s.discount)}</strong> &nbsp;|&nbsp; หลังหักส่วนลด: <strong>฿${PCT.fmtMoney(s.beforeVat)}</strong>` : ''}
      &nbsp;|&nbsp; VAT ${s.vatRate}%: <strong>฿${PCT.fmtMoney(s.vat)}</strong>
      &nbsp;|&nbsp; <span style="font-size:15.5px;font-weight:900;color:#059669;">ยอดสุทธิ: ฿${PCT.fmtMoney(s.grandTotal)}</span>
      <div style="font-size:11.5px;color:#64748B;margin-top:2px;">(${PCT.esc(s.bahtText)})</div>`;
  }

  function setQtField(i, key, val, inPlace) {
    if (!state.qtEditor || !state.qtEditor.items[i]) return;
    state.qtEditor.items[i][key] = val;
    if (inPlace) renderQuotationEditorTotals();
    else renderQuotationEditorLines();
  }

  function addQtFromCatalog() {
    const id = $('qt-pick-cat') && $('qt-pick-cat').value;
    if (!id || !state.qtEditor) return;
    const c = ((state.boot && state.boot.catalog) || []).find(x => x.id === id);
    if (!c) return;
    state.qtEditor.items.push({
      code: c.id, name: c.nameTh, qty: 1, unit: c.unit || 'ชิ้น',
      unitPrice: Number(c.price || 0), discountPct: 0
    });
    $('qt-pick-cat').value = '';
    renderQuotationEditorLines();
  }

  function addQtBlankLine() {
    if (!state.qtEditor) return;
    state.qtEditor.items.push({ code: 'CUSTOM', name: '', qty: 1, unit: 'งาน', unitPrice: 0, discountPct: 0 });
    renderQuotationEditorLines();
  }

  function removeQtLine(i) {
    if (!state.qtEditor) return;
    state.qtEditor.items.splice(i, 1);
    renderQuotationEditorLines();
  }

  async function saveQuotationSubmit(mode) {
    const snap = computeQtEditorSnapshot();
    if (!snap.customerName) {
      if ($('qt-cname')) $('qt-cname').focus();
      return PCT.toast('กรุณาระบุชื่อลูกค้าก่อนบันทึกใบเสนอราคา', 'warning');
    }
    const validLines = snap.lines.filter(l => l.name.trim() && l.qty > 0);
    if (!validLines.length) {
      return PCT.toast('กรุณาระบุรายการสินค้า/บริการอย่างน้อย 1 รายการ', 'warning');
    }

    const btn = $('btn-qt-save-new');
    if (btn) btn.disabled = true;
    try {
      const payload = {
        mode: mode === 'UPDATE' ? 'UPDATE' : 'NEW',
        quoteNo: snap.quoteNo,
        parentQuoteNo: mode === 'NEW' ? (snap.quoteNo || snap.parentQuoteNo || '') : snap.parentQuoteNo,
        quoteDate: snap.serviceDate,
        validDays: snap.validDays,
        sourceJobId: snap.sourceJobId,
        soNumber: snap.soNumber,
        plateNo: snap.plateNo,
        customerName: snap.customerName,
        customerPhone: snap.customerPhone,
        customerTaxId: snap.customerTaxId,
        customerAddress: snap.customerAddress,
        items: validLines,
        discountAmount: snap.discount,
        vatRate: snap.vatRate,
        bahtText: snap.bahtText,
        note: snap.note
      };

      const res = await PCT.api('saveQuotation', payload);
      let savedQt = null;
      if (res && res.ok && res.quotation) {
        savedQt = res.quotation;
      } else {
        // Fallback local versioned quotation if GAS script is awaiting deploy
        const sess = PCT.getSession() || {};
        const ym = snap.serviceDate.slice(0, 7).replace('-', '');
        const seq = String(getLocalQuotationsBackup().length + 1).padStart(4, '0');
        const newNo = (mode === 'UPDATE' && snap.quoteNo) ? snap.quoteNo : `QT-${ym}-${seq}`;
        savedQt = {
          Quote_No: newNo,
          Parent_Quote_No: payload.parentQuoteNo,
          Quote_Date: snap.serviceDate,
          Valid_Days: snap.validDays,
          Source_Job_ID: snap.sourceJobId,
          SO_Number: snap.soNumber,
          Plate_No: snap.plateNo,
          Customer_Name: snap.customerName,
          Customer_Phone: snap.customerPhone,
          Customer_Tax_ID: snap.customerTaxId,
          Customer_Address: snap.customerAddress,
          Items_JSON: JSON.stringify(validLines),
          Subtotal: snap.subtotal,
          Discount_Amount: snap.discount,
          Before_VAT: snap.beforeVat,
          VAT_Rate: snap.vatRate,
          VAT_Amount: snap.vat,
          Grand_Total: snap.grandTotal,
          Baht_Text: snap.bahtText,
          Note: snap.note,
          Status: 'ACTIVE',
          Created_By: sess.userId || 'ADMIN',
          Updated_By: sess.userId || 'ADMIN'
        };
      }

      saveLocalQuotationBackup(savedQt);
      const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
      const finalQtSnap = Object.assign({}, snap, { quoteNo: savedQt.Quote_No, parentQuoteNo: savedQt.Parent_Quote_No, lines: validLines });

      // Optionally sync this Quotation PNG directly into the linked Job's SERVICE_CHARGE_IMG slot!
      const syncCaseChk = $('qt-sync-case-img');
      if (snap.sourceJobId && syncCaseChk && syncCaseChk.checked) {
        try {
          const qtDataUrl = PCT.buildQuotationDataUrl(finalQtSnap, comp);
          const upQt = await PCT.uploadMediaList([{
            tag: 'SERVICE_CHARGE_IMG',
            label: 'Service Charge Form',
            type: 'image',
            fileName: `Quotation_${savedQt.Quote_No}_${snap.soNumber || snap.sourceJobId}.png`,
            dataUrl: qtDataUrl
          }], {
            soNumber: snap.soNumber || snap.sourceJobId,
            serviceDate: snap.serviceDate || PCT.todayStr()
          });
          if (upQt && upQt.ok && upQt.results && upQt.results.SERVICE_CHARGE_IMG) {
            const linkedJob = (state.jobs || []).find(x => x.Job_ID === snap.sourceJobId) || { Job_ID: snap.sourceJobId, SO_Number: snap.soNumber };
            await persistJobMediaTagReplacement(linkedJob, 'SERVICE_CHARGE_IMG', 'Service Charge Form', upQt.results.SERVICE_CHARGE_IMG.url, 'image');
          }
        } catch (_) {}
      }

      closeModal();
      PCT.toast(`✅ ${mode === 'UPDATE' ? 'บันทึกแก้ไข' : 'เซฟเป็นใบเสนอราคาใบใหม่'} (${savedQt.Quote_No}) เรียบร้อยแล้ว!`, 'success');
      // Auto-download PNG of the newly saved quotation so admin has it immediately!
      PCT.downloadQuotationPng(finalQtSnap, comp);
      goPage('quotations');
      await loadQuotations();
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function downloadCurrentEditorQuotationPng() {
    const snap = computeQtEditorSnapshot();
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    PCT.downloadQuotationPng(Object.assign({}, snap, { lines: snap.lines.filter(l => l.name.trim() && l.qty > 0) }), comp);
  }

  function qtRecordToSnap(qt) {
    const items = parseQtItems(qt).map(it => {
      const qty = Number(it.qty || 0);
      const unitPrice = Number(it.unitPrice || 0);
      const gross = PCT.round2(qty * unitPrice);
      const discountPct = Number(it.discountPct || 0);
      const discountAmt = it.discountAmt != null ? Number(it.discountAmt) : PCT.round2(gross * (discountPct / 100));
      const lineTotal = it.lineTotal != null ? Number(it.lineTotal) : PCT.round2(Math.max(0, gross - discountAmt));
      return { name: it.name, qty, unit: it.unit || 'ชิ้น', unitPrice, discountPct, discountAmt, lineTotal };
    });
    return {
      quoteNo: qt.Quote_No || '',
      parentQuoteNo: qt.Parent_Quote_No || '',
      soNumber: qt.SO_Number || '',
      serviceDate: qt.Quote_Date || PCT.todayStr(),
      validDays: Number(qt.Valid_Days || 15),
      plateNo: qt.Plate_No || '',
      customerName: qt.Customer_Name || '-',
      customerPhone: PCT.fmtPhone(qt.Customer_Phone || ''),
      customerTaxId: String(qt.Customer_Tax_ID || '').replace(/^'+/, ''),
      customerAddress: qt.Customer_Address || '',
      note: qt.Note || '',
      lines: items,
      subtotal: Number(qt.Subtotal || 0),
      discount: Number(qt.Discount_Amount || 0),
      beforeVat: qt.Before_VAT != null ? Number(qt.Before_VAT) : Math.max(0, Number(qt.Subtotal || 0) - Number(qt.Discount_Amount || 0)),
      vatRate: Number(qt.VAT_Rate != null ? qt.VAT_Rate : 7),
      vat: Number(qt.VAT_Amount || 0),
      grandTotal: Number(qt.Grand_Total || 0),
      bahtText: qt.Baht_Text || PCT.thaiBahtText(qt.Grand_Total || 0)
    };
  }

  function downloadQuotationPngByIdx(idx) {
    const qt = state.quotations[idx];
    if (!qt) return;
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    PCT.downloadQuotationPng(qtRecordToSnap(qt), comp);
  }

  function openPrintQuotationSnap(snap) {
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    const minRows = Math.max(8, snap.lines.length);
    const rowsHtml = [];
    for (let i = 0; i < minRows; i++) {
      const l = snap.lines[i];
      if (l) {
        rowsHtml.push(`
          <tr>
            <td style="text-align:center;">${i + 1}</td>
            <td>${PCT.esc(l.name)}</td>
            <td class="num">${l.qty}</td>
            <td style="text-align:center;">${PCT.esc(l.unit || 'ชิ้น')}</td>
            <td class="num">${PCT.fmtMoney(l.unitPrice)}</td>
            <td class="num">${l.discountPct > 0 ? `-${l.discountPct}%` : '-'}</td>
            <td class="num"><strong>${PCT.fmtMoney(l.lineTotal)}</strong></td>
          </tr>`);
      } else {
        rowsHtml.push('<tr><td style="height:22px;">&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>');
      }
    }

    if ($('print-toolbar-title')) $('print-toolbar-title').textContent = `ใบเสนอราคา / QUOTATION ${snap.quoteNo ? '(' + snap.quoteNo + ')' : ''}`;
    if ($('print-copy-mode')) $('print-copy-mode').classList.add('hidden');
    if ($('btn-toggle-print-edit')) $('btn-toggle-print-edit').classList.add('hidden');

    $('print-pages').innerHTML = `
      <div class="a4-page" style="position:relative;">
        <div class="inv-top" style="border-bottom:2px solid #0F4C81;padding-bottom:10px;margin-bottom:10px;">
          <div style="flex:1;">
            <div style="font-size:15px;font-weight:800;color:#0F4C81;">${PCT.esc(comp.nameTh)}</div>
            <div style="font-size:11px;font-weight:700;color:#1E293B;">${PCT.esc(comp.nameEn)}</div>
            <div style="font-size:10.5px;margin-top:3px;color:#334155;">${PCT.esc(comp.address)}</div>
            <div style="font-size:10.5px;color:#334155;">เลขประจำตัวผู้เสียภาษี (Tax ID): <strong>${PCT.esc(String(comp.taxId || '0105568165636').replace(/^'+/, ''))}</strong> (${PCT.esc(comp.branch || 'สำนักงานใหญ่')})</div>
          </div>
          <div class="inv-doc-badge" style="min-width:230px;background:#EFF6FF;border:2px solid #0F4C81;border-radius:8px;padding:8px 12px;text-align:center;">
            <div class="title-th" style="font-size:16px;font-weight:800;color:#0F4C81;">ใบเสนอราคา</div>
            <div style="font-size:11px;font-weight:700;color:#0F4C81;">QUOTATION</div>
            ${snap.quoteNo ? `<div style="font-size:12px;font-weight:800;color:#B45309;margin-top:3px;">${PCT.esc(snap.quoteNo)}</div>` : ''}
          </div>
        </div>

        <div class="inv-meta-grid" style="margin-bottom:10px;">
          <div class="inv-box" style="font-size:11.5px;line-height:1.55;">
            <strong>ชื่อลูกค้า / Customer:</strong> ${PCT.esc(snap.customerName || '-')}<br/>
            <strong>เบอร์โทร / Tel.:</strong> ${PCT.esc(snap.customerPhone || '-')}<br/>
            <strong>ที่อยู่ / Address:</strong> ${PCT.esc(snap.customerAddress || '-')}<br/>
            ${snap.customerTaxId ? `<strong>เลขประจำตัวผู้เสียภาษี:</strong> ${PCT.esc(snap.customerTaxId)}` : ''}
          </div>
          <div class="inv-box" style="font-size:11.5px;line-height:1.55;">
            <strong>เลขที่ใบเสนอราคา / Quote No.:</strong> ${PCT.esc(snap.quoteNo || 'DRAFT')}<br/>
            ${snap.parentQuoteNo ? `<strong>อ้างอิงใบเดิม:</strong> ${PCT.esc(snap.parentQuoteNo)}<br/>` : ''}
            <strong>วันที่เสนอราคา / Date:</strong> ${PCT.esc(PCT.formatDateDMY(snap.serviceDate))}<br/>
            <strong>ยืนราคา / Validity:</strong> ${Number(snap.validDays || 15)} วัน<br/>
            <strong>อ้างอิง Order / SO:</strong> ${PCT.esc(snap.soNumber || '-')} ${snap.plateNo ? `(${PCT.esc(snap.plateNo)})` : ''}
          </div>
        </div>

        <table class="inv-table" style="font-size:11px;">
          <thead>
            <tr style="background:#0F4C81;color:#fff;">
              <th style="width:42px;text-align:center;">ลำดับ</th>
              <th>รายการสินค้า / บริการ (Description)</th>
              <th style="width:58px;" class="num">จำนวน</th>
              <th style="width:58px;text-align:center;">หน่วย</th>
              <th style="width:86px;" class="num">ราคา/หน่วย</th>
              <th style="width:68px;" class="num">ส่วนลด</th>
              <th style="width:94px;" class="num">จำนวนเงิน</th>
            </tr>
          </thead>
          <tbody>${rowsHtml.join('')}</tbody>
        </table>

        <div class="inv-summary" style="margin-top:10px;">
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div class="inv-baht-box" style="font-size:12px;font-weight:700;">(${PCT.esc(snap.bahtText || PCT.thaiBahtText(snap.grandTotal))})</div>
            <div style="border:1px solid #CBD5E1;border-radius:6px;padding:6px 10px;font-size:10.5px;">
              <strong>หมายเหตุ / เงื่อนไข:</strong> ${PCT.esc(snap.note || `กำหนดยืนราคาภายใน ${Number(snap.validDays || 15)} วัน นับจากวันที่เสนอราคา`)}
            </div>
          </div>
          <table class="inv-totals" style="width:100%;border-collapse:collapse;font-size:11.5px;">
            <tr><td>รวมเป็นเงิน / Subtotal</td><td class="num">${PCT.fmtMoney(snap.subtotal)}</td></tr>
            ${snap.discount > 0 ? `<tr><td>ส่วนลดท้ายบิล / Discount</td><td class="num">-${PCT.fmtMoney(snap.discount)}</td></tr>` : ''}
            <tr><td>มูลค่าก่อนภาษี / Before VAT</td><td class="num">${PCT.fmtMoney(snap.beforeVat)}</td></tr>
            <tr><td>ภาษีมูลค่าเพิ่ม ${snap.vatRate}% / VAT ${snap.vatRate}%</td><td class="num">${PCT.fmtMoney(snap.vat)}</td></tr>
            <tr style="font-weight:800;background:#EFF6FF;color:#0F4C81;font-size:13px;"><td>จำนวนเงินรวมทั้งสิ้น / Grand Total</td><td class="num">฿${PCT.fmtMoney(snap.grandTotal)}</td></tr>
          </table>
        </div>

        <div class="inv-sigs" style="margin-top:34px;">
          <div class="inv-sig-box"><div class="inv-sig-line"></div>ผู้อนุมัติสั่งซื้อ / ลูกค้า<br/><span style="font-size:9.5px;color:#64748B;">Customer Acceptance</span></div>
          <div class="inv-sig-box"><div class="inv-sig-line"></div>ผู้เสนอราคา<br/><span style="font-size:9.5px;color:#64748B;">Prepared by</span></div>
          <div class="inv-sig-box"><div class="inv-sig-line"></div>ผู้อนุมัติ<br/><span style="font-size:9.5px;color:#64748B;">Authorized Signature</span></div>
        </div>
      </div>`;
    $('print-overlay').classList.remove('hidden');
  }

  function previewCurrentEditorQuotationA4() {
    const snap = computeQtEditorSnapshot();
    snap.lines = snap.lines.filter(l => l.name.trim() && l.qty > 0);
    openPrintQuotationSnap(snap);
  }

  function printQuotationByIdx(idx) {
    const qt = state.quotations[idx];
    if (!qt) return;
    openPrintQuotationSnap(qtRecordToSnap(qt));
  }

  async function cancelQuotationByNo(quoteNo) {
    const reason = prompt(`ระบุเหตุผลการยกเลิกใบเสนอราคา ${quoteNo}:`);
    if (reason === null) return;
    await PCT.api('voidQuotation', { quoteNo, reason });
    const list = getLocalQuotationsBackup();
    const found = list.find(x => x.Quote_No === quoteNo);
    if (found) {
      found.Status = 'CANCELLED';
      localStorage.setItem(LOCAL_QT_STORAGE, JSON.stringify(list));
    }
    PCT.toast(`ยกเลิกใบเสนอราคา ${quoteNo} แล้ว`, 'info');
    loadQuotations();
  }

  window.AdminApp = {
    toggleSidebar, closeMobileSidebar, goPage, refreshCurrent, setPager,
    globalJumpJob, globalJumpDoc, globalJumpTf, globalJumpSku,
    jumpToPendingJobs, jumpToPendingTransfers,
    onAnalyticsModeChange, loadAnalytics, exportAnalyticsCsv,
    setJobDatePreset, onJobCustomDateChange, onJobFilterChange, resetJobFilters, exportJobsCsv, exportJobsReportXlsx, loadAuditLog,
    loadJobs, renderJobsTable, inspectJob, regenerateJobServiceChargeImg, triggerAdminUploadJobMedia, saveJobCustomerDraft, confirmJobQa, markJobQaNotPass, voidJob, restoreVoidJob, deleteJob, downloadJobQuotation, convertJobToDoc, openLinkedDocFromJob,
    loadQuotations, renderQuotationsTable, openNewQuotationModal, openQuotationFromJob, openEditQuotationByIdx, fillQuotationFromSo,
    renderQuotationEditorLines, renderQuotationEditorTotals, setQtField, addQtFromCatalog, addQtBlankLine, removeQtLine,
    saveQuotationSubmit, downloadCurrentEditorQuotationPng, previewCurrentEditorQuotationA4, downloadQuotationPngByIdx, printQuotationByIdx, cancelQuotationByNo,
    openAdminEditJobModal, renderEditJobItems, renderEditJobTotals, setEditJobItemField, renderEditJobMaterials, setEditJobMatField, submitAdminEditJob,
    openRepairTodayDatesModal, confirmRepairTodayDates,
    addEditJobCatalogItem() {
      const id = $('ej-pick-cat').value;
      if (!id) return;
      const c = (state.boot.catalog || []).find(x => x.id === id);
      if (!c) return;
      state.editJobItems.push({
        itemId: c.id, isCustom: false, name: c.nameTh, qty: 1, unit: c.unit || 'ชิ้น',
        unitPrice: Number(c.price || 0), itemDiscountPct: 0, stockSku: c.stockSku || ''
      });
      $('ej-pick-cat').value = '';
      renderEditJobItems();
    },
    addEditJobCustomItem() {
      state.editJobItems.push({ itemId: 'CUSTOM', isCustom: true, name: '', qty: 1, unit: 'งาน', unitPrice: 0, itemDiscountPct: 0, stockSku: '' });
      renderEditJobItems();
    },
    removeEditJobItem(i) { state.editJobItems.splice(i, 1); renderEditJobItems(); },
    addEditJobMaterial() {
      const sku = $('ej-pick-mat').value;
      if (!sku) return;
      if (state.editJobMaterials.some(m => m.stockSku === sku)) return PCT.toast('มี SKU นี้อยู่ในรายการแล้ว', 'warning');
      const rule = (PCT.CONFIRMABLE_STOCK_RULES || {})[sku] || {};
      state.editJobMaterials.push({
        stockSku: sku,
        itemName: rule.labelTh || sku,
        unit: rule.vanUnit || 'ชิ้น',
        freePkgQty: 0,
        billedQty: 0,
        actualQty: 1
      });
      $('ej-pick-mat').value = '';
      renderEditJobMaterials();
    },
    removeEditJobMat(i) { state.editJobMaterials.splice(i, 1); renderEditJobMaterials(); },
    loadCatalogAdmin, renderCatalogTable, openCatalogEditModal, submitCatalogItem,
    openAdminCreateJobModal, submitAdminCreateJob,
    addAdminOrderItem() {
      const id = $('ao-pick').value;
      if (!id) return;
      state.adminOrderItems.push({ itemId: id, qty: 1 });
      $('ao-pick').value = '';
      renderAdminOrderItems();
    },
    setAdminOrderQty(i, v) { if (state.adminOrderItems[i]) state.adminOrderItems[i].qty = Math.max(0.5, Number(v || 1)); },
    removeAdminOrderItem(i) { state.adminOrderItems.splice(i, 1); renderAdminOrderItems(); },
    copyEditCode(code) { navigator.clipboard && navigator.clipboard.writeText(code); PCT.toast('Copied ' + code, 'success'); },
    async regenEditCode(jobId) {
      const res = await PCT.api('regenerateEditCode', { jobId });
      if (!res.ok) return PCT.toast(res.error, 'error');
      if ($('adm-edit-code-val')) $('adm-edit-code-val').textContent = res.editCode;
      PCT.toast('New Edit Code: ' + res.editCode, 'success');
      loadJobs();
    },
    setDocDatePreset, onDocCustomDateChange, resetDocFilters, renderDocumentsTable, exportDocsCsv, exportDocsXlsx,
    openCleanupDuplicateDocsModal, confirmVoidDuplicateDocs,
    openManualDocModal, renderManualLines, submitManualDoc, voidDoc,
    openEditDocCustomerModal, renderEditDocLines, renderEditDocTotals, submitEditDocCustomer,
    addEditDocFromCatalog() {
      const c = (state.boot.catalog || []).find(x => x.id === $('eddoc-pick-cat').value);
      if (!c) return;
      state.editDocItems.push({ code: c.id, name: c.nameTh, qty: 1, unit: c.unit || 'ชิ้น', unitPrice: Number(c.price || 0), discount: 0 });
      renderEditDocLines();
    },
    addEditDocBlank() {
      state.editDocItems.push({ code: '', name: '', qty: 1, unit: 'งาน', unitPrice: 0, discount: 0 });
      renderEditDocLines();
    },
    setEditDocField(i, k, v) {
      if (state.editDocItems[i]) {
        state.editDocItems[i][k] = v;
        renderEditDocTotals();
      }
    },
    removeEditDocLine(i) { state.editDocItems.splice(i, 1); renderEditDocLines(); },
    printDocByIdx(idx) { if (state.docs[idx]) openPrintDoc(state.docs[idx]); },
    downloadDocXlsxByIdx, downloadCurrentPrintXlsx,
    onPrintCopyModeChange, togglePrintEditMode, togglePrintBranch, togglePrintPayMethod,
    copyFeishuRowTsv, copyForFeishuAutoPaster, downloadAutoPasterTool, downloadChromeExtensionZip, copyFeishuText, copyFeishuLink, copyFeishuImage, downloadFeishuZip,
    onFeishuStartColChange, copyLiteralNo, openFeishuHeaderCalibrateModal, saveFeishuHeaderCalibration, resetFeishuHeadersDefault,
    syncVanStockSheets, importVanSheetAudit, renderVansTable, exportVanStockExcel,
    addManualFromCatalog() {
      const c = (state.boot.catalog || []).find(x => x.id === $('md-pick-cat').value);
      if (!c) return;
      state.manualItems.push({ code: c.id, name: c.nameTh, qty: 1, unit: c.unit, unitPrice: Number(c.price || 0), discount: 0 });
      renderManualLines();
    },
    addManualBlank() { state.manualItems.push({ code: '', name: '', qty: 1, unit: 'งาน', unitPrice: 0, discount: 0 }); renderManualLines(); },
    setManualField(i, k, v) { state.manualItems[i][k] = v; },
    removeManualLine(i) { state.manualItems.splice(i, 1); renderManualLines(); },
    loadStockUsageReport, setStockUsagePreset, onStockUsageCustomDate, resetStockUsageFilters, setStockUsageTab, renderStockUsageReport, exportStockUsageXlsx,
    renderWarehouseTable, renderVansTable, exportWarehouseCsv,
    openEditSkuModal, previewEditSkuVanCost, submitEditSku,
    openCreateSkuModal, previewSkuVanCost, submitCreateSku,
    openStockInModal, submitStockIn, openEditCapModal, saveVehicleCap,
    resetTransferFilters, renderTransfersTable, openInspectTransferModal, submitAdjustedTransfer, decideTransfer,
    resetLedgerFilters, loadLedger, renderLedgerTable, exportLedgerCsv,
    loadAuditForm, filterAuditFormRows, recalcAuditRow, submitAudit, renderAuditsHistory,
    loadKnowledgeAdmin, setKnowledgeTab, renderKnowledgeAdmin, openKnowledgeEditModal, submitKnowledgeItem, deleteKnowledgeItem,
    migrateTo7Workbooks, renderUsersTable, renderVehiclesTable, openVehicleModal, submitVehicle,
    saveCompanyConfig, openUserModal, saveUser, openAddVehicleModal, saveApiUrl,
    loadDriveCleanup, cleanupDrive, wipeApprovedDailyMedia, closeModal, closePrint
  };

  document.addEventListener('DOMContentLoaded', init);
})();
