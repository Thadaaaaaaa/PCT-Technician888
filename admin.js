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

  const state = {
    boot: null,
    page: 'dashboard',
    jobs: [],
    docs: [],
    matrix: { warehouse: [], vanBalances: [] },
    transfers: [],
    ledger: [],
    analytics: null,
    manualItems: [],
    adminOrderItems: []
  };

  const $ = id => document.getElementById(id);
  const T = (k, p) => (window.PCT_I18N ? PCT_I18N.t(k, p) : k);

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

    $('btn-adm-login').addEventListener('click', doLogin);
    $('adm-pin').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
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
    $('tf-filter-plate').addEventListener('change', loadTransfers);
    $('filter-job-search').addEventListener('input', renderJobsTable);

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
    if (!uid || !pin) return PCT.toast('กรุณากรอกรหัสผู้ดูแลระบบและรหัสผ่าน', 'error');
    const res = await PCT.api('login', { userId: uid, pin });
    if (!res.ok) return PCT.toast(res.error || 'เข้าสู่ระบบไม่สำเร็จ', 'error');
    if (!PCT.isAdminOrManager(res.session)) {
      return PCT.toast('บัญชีนี้เป็นสิทธิ์ช่างหน้างาน ไม่มีสิทธิ์เข้าหลังบ้าน', 'error');
    }
    localStorage.setItem('pct.v2.lastAdmUid', uid.toUpperCase());
    PCT.setSession(res.session);
    enterConsole();
  }

  async function enterConsole() {
    const res = await PCT.api('bootstrap');
    if (!res.ok) return PCT.toast(res.error || 'โหลดข้อมูลไม่สำเร็จ', 'error');
    state.boot = res;
    const sess = PCT.getSession();
    const role = PCT.normalizeRole(sess);

    $('admin-login-view').classList.add('hidden');
    $('admin-app').classList.remove('hidden');
    $('sb-user-name').innerHTML = `${PCT.esc(sess.fullName)} <span class="badge ${role === 'MANAGER' ? 'badge-amber' : 'badge-blue'}" style="margin-left:4px;">${role}</span>`;
    $('sb-mode-label').textContent = `${PCT.esc(sess.userId)} • LIVE Sheets v3.4`;

    // Enforce Manager-only UI locks cleanly across all static toolbar buttons
    const isMgr = role === 'MANAGER';
    document.querySelectorAll('.mgr-only').forEach(el => el.classList.toggle('hidden', !isMgr));

    populatePlateSelects();
    goPage('dashboard');
  }

  function populatePlateSelects() {
    const plates = (state.boot.vehicles || []).map(v => v.Plate_No);
    const optsAll = '<option value="">รถทุกคัน</option>' + plates.map(p => `<option value="${PCT.esc(p)}">${PCT.esc(p)}</option>`).join('');
    const optsOnly = plates.map(p => `<option value="${PCT.esc(p)}">${PCT.esc(p)}</option>`).join('');
    $('filter-job-plate').innerHTML = optsAll;
    $('tf-filter-plate').innerHTML = optsAll;
    $('van-matrix-plate').innerHTML = optsOnly;
    $('audit-plate').innerHTML = optsOnly;
    $('led-loc').innerHTML = '<option value="">ทุกตำแหน่ง</option><option value="WH-BANGNA">WH-BANGNA (คลังกลาง)</option>' + optsOnly;
  }

  function updatePageHeading() {
    const map = {
      dashboard: 'adm.nav_dashboard',
      analytics: 'adm.nav_analytics',
      jobs: 'adm.nav_jobs',
      documents: 'adm.nav_documents',
      catalog: '🏷️ จัดการราคาสินค้า (Catalog)',
      warehouse: 'adm.nav_warehouse',
      vans: 'adm.nav_vans',
      transfers: 'adm.nav_transfers',
      ledger: 'adm.nav_ledger',
      audit: 'adm.nav_audit',
      settings: 'adm.nav_settings'
    };
    $('page-heading').textContent = map[state.page] && map[state.page].startsWith('adm.') ? T(map[state.page]) : (map[state.page] || T('adm.nav_dashboard'));
  }

  function goPage(page) {
    state.page = page;
    document.querySelectorAll('.adm-page').forEach(s => s.classList.add('hidden'));
    $('page-' + page).classList.remove('hidden');
    document.querySelectorAll('.sb-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
    updatePageHeading();
    refreshCurrent();
  }

  async function refreshCurrent() {
    if (state.page === 'dashboard') await loadDashboard();
    else if (state.page === 'analytics') await loadAnalytics();
    else if (state.page === 'jobs') await loadJobs();
    else if (state.page === 'documents') await loadDocuments();
    else if (state.page === 'catalog') await loadCatalogAdmin();
    else if (state.page === 'warehouse' || state.page === 'vans') await loadMatrix();
    else if (state.page === 'transfers') await loadTransfers();
    else if (state.page === 'ledger') await loadLedger();
    else if (state.page === 'audit') { await loadMatrix(); loadAuditForm(); loadAuditsHistory(); }
    else if (state.page === 'settings') renderSettings();
  }

  /* ============================================================
   * 1. DASHBOARD
   * ============================================================ */
  async function loadDashboard() {
    const res = await PCT.api('getAdminDashboard');
    if (!res.ok) return PCT.toast(res.error || 'Dashboard error', 'error');
    const k = res.kpis || {};
    $('dash-kpis').innerHTML = `
      <div class="kpi-card amber"><div class="kpi-label">งานรอตรวจสลิป (Pending)</div><div class="kpi-value">${k.pendingReviewJobs || 0} งาน</div></div>
      <div class="kpi-card"><div class="kpi-label">ใบเบิกรออนุมัติ (TF)</div><div class="kpi-value">${k.pendingTransfers || 0} ใบ</div></div>
      <div class="kpi-card green"><div class="kpi-label">ยอดเก็บเงินเดือนนี้</div><div class="kpi-value">฿${PCT.fmtMoney(k.monthRevenue || 0)}</div></div>
      <div class="kpi-card ${(k.lowStockCount || 0) > 0 ? 'red' : 'green'}"><div class="kpi-label">สต็อกต่ำ / บิล WB5</div><div class="kpi-value">${k.lowStockCount || 0} SKU / ${k.issuedDocsCount || 0} บิล</div></div>`;

    $('dash-recent-jobs').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Order / Job</th><th>วันที่</th><th>รถ</th><th class="num">ยอดสุทธิ</th><th>สถานะ</th></tr></thead>
        <tbody>
          ${(res.recentJobs || []).map(j => `
            <tr>
              <td><strong>${PCT.esc(j.SO_Number)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(j.Customer_Name || '-')}</div></td>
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
      APPROVED: '<span class="badge badge-blue">ตรวจผ่านแล้ว</span>',
      INVOICED: '<span class="badge badge-green">ออกบิลแล้ว</span>',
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
      const d = String(dateStr || '').slice(0, 10);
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
   * 2. JOB INBOX, PRIVATE FEEDBACK, RESTORE VOID & CREATE ORDER
   * ============================================================ */
  async function loadJobs() {
    const status = $('filter-job-status').value;
    const plate = $('filter-job-plate').value;
    const res = await PCT.api('getMyJobs', { status, plate });
    if (!res.ok) return PCT.toast(res.error, 'error');
    state.jobs = res.jobs || [];
    renderJobsTable();
  }

  function renderJobsTable() {
    const q = ($('filter-job-search') ? $('filter-job-search').value.trim().toLowerCase() : '');
    const list = state.jobs.filter(j => !q || `${j.SO_Number} ${j.Job_ID} ${j.Customer_Name} ${j.Plate_No}`.toLowerCase().includes(q));
    $('jobs-table-wrap').innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>Order / Job</th><th>วันที่</th><th>ช่าง / รถ</th><th>ลูกค้า</th><th class="num">ยอดสุทธิ</th><th>สถานะ</th><th>จัดการ</th></tr>
        </thead>
        <tbody>
          ${list.map(j => {
            const idx = state.jobs.indexOf(j);
            return `
              <tr>
                <td><strong>${PCT.esc(j.SO_Number)}</strong><div style="font-size:11px;color:var(--muted);">${PCT.esc(j.Job_ID)}</div></td>
                <td>${PCT.esc(PCT.formatDateDMY(j.Service_Date))}</td>
                <td>${PCT.esc(j.Tech_Name)}<div style="font-size:11px;color:var(--primary);font-weight:600;">${PCT.esc(j.Plate_No)}</div></td>
                <td>${PCT.esc(j.Customer_Name || '-')}<div style="font-size:11px;color:var(--muted);">${PCT.esc(PCT.fmtPhone(j.Customer_Phone) || '')}</div></td>
                <td class="num"><strong>฿${PCT.fmtMoney(j.Grand_Total)}</strong></td>
                <td>${jobStatusBadge(j.Review_Status)} ${j.Linked_Doc_No ? `<div style="font-size:11px;font-weight:700;color:var(--success);">${PCT.esc(j.Linked_Doc_No)}</div>` : ''}</td>
                <td style="white-space:nowrap;">
                  <button class="btn btn-primary btn-sm" onclick="AdminApp.inspectJob(${idx})">🔍 ตรวจ</button>
                  ${j.Review_Status === 'VOID' ? `<button class="btn btn-success btn-sm" onclick="AdminApp.restoreVoidJob('${PCT.esc(j.Job_ID)}')">♻️ กู้คืน</button>` : ''}
                </td>
              </tr>`;
          }).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--muted);">ไม่พบใบงานตามเงื่อนไข</td></tr>'}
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
          <div style="font-weight:700;font-size:12px;margin-bottom:6px;">📂 หลักฐานปิดงาน (${photos.length} ไฟล์)</div>
          <div style="font-size:12px;line-height:1.6;">
            ${photos.map(ph => ph.url ? `<div>• <a href="${PCT.esc(ph.url)}" target="_blank">${PCT.esc(ph.label || ph.tag)}</a></div>` : '').join('')}
            ${f.Survey_Photo_URL ? `<div>• <a href="${PCT.esc(f.Survey_Photo_URL)}" target="_blank">⭐ รูปใบประเมินความพึงพอใจ</a></div>` : ''}
            ${j.Drive_Folder_URL ? `<a href="${PCT.esc(j.Drive_Folder_URL)}" target="_blank" class="btn btn-outline btn-sm" style="margin-top:8px;">📁 เปิดโฟลเดอร์ Drive</a>` : ''}
          </div>
        </div>
      </div>

      ${buildFeishuQaPanelHtml(idx, j, f, photos, customRiskNote)}

      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;border-top:1px solid var(--border);padding-top:12px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${PCT.isManager() ? (j.Review_Status !== 'VOID'
            ? `<button class="btn btn-danger btn-sm" onclick="AdminApp.voidJob('${PCT.esc(j.Job_ID)}')">❌ ยกเลิกใบงาน (Manager)</button>`
            : `<button class="btn btn-success btn-sm" onclick="AdminApp.restoreVoidJob('${PCT.esc(j.Job_ID)}')">♻️ กู้คืนใบงาน (Manager)</button>
               <button class="btn btn-outline btn-sm" onclick="AdminApp.openAdminCreateJobModal(${idx})">📋 คัดลอกสร้าง Order ใหม่</button>`)
            : '<span class="badge badge-gray" style="align-self:center;">🔒 ยกเลิก/กู้คืนเฉพาะ Manager</span>'}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${j.Review_Status !== 'VOID' && (j.Review_Status !== 'INVOICED' || PCT.isManager()) ? `
            <button class="btn btn-outline" onclick="AdminApp.saveJobCustomerDraft(${idx})">💾 บันทึกข้อมูลลูกค้า (ยังไม่ยืนยัน)</button>
          ` : ''}
          ${j.Review_Status === 'PENDING_REVIEW' ? `
            <button class="btn btn-primary" onclick="AdminApp.confirmJobQa(${idx})">✅ ยืนยันเคสถูกต้อง (QA ผ่าน)</button>
          ` : ''}
          ${j.Review_Status !== 'VOID' && !j.Linked_Doc_No ? `
            <button class="btn btn-outline" onclick="AdminApp.convertJobToDoc(${idx}, 'RECEIPT')">🧾 ออกใบเสร็จ (RE)</button>
            <button class="btn btn-success" onclick="AdminApp.convertJobToDoc(${idx}, 'TAX_INVOICE')">📄 ออกใบกำกับภาษี (INV)</button>
          ` : ''}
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
        <div class="field"><label>วันที่ให้บริการ</label><input id="ao-date" type="date" class="input" value="${PCT.esc(src ? src.Service_Date : PCT.todayStr())}" /></div>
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
          <input type="number" class="input" value="${it.qty}" min="0.5" step="0.5" style="width:72px;" onchange="AdminApp.setAdminOrderQty(${i}, this.value)" />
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
    if (!confirm(`ยืนยันว่าตรวจสอบข้อมูลและรูปหลักฐานของ ${j.SO_Number} ครบถ้วนถูกต้องแล้ว (เปลี่ยนสถานะเป็น APPROVED)?`)) return;
    const res = await PCT.api('reviewJob', {
      jobId: j.Job_ID,
      status: 'APPROVED',
      customerName: $('rev-cname').value.trim() || j.Customer_Name,
      customerPhone: PCT.fmtPhone($('rev-cphone').value.trim()),
      customerTaxId: $('rev-ctax').value.trim(),
      customerBranch: $('rev-cbranch').value.trim(),
      customerAddress: $('rev-caddr').value.trim()
    });
    if (!res.ok) return PCT.toast(res.error || 'ยืนยันเคสไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`✅ ยืนยันเคส ${j.SO_Number} ถูกต้อง (QA ผ่าน) เรียบร้อยแล้ว!`, 'success');
    loadJobs();
  }

  async function convertJobToDoc(idx, docType) {
    const j = state.jobs[idx];
    if (j.Review_Status === 'PENDING_REVIEW') {
      if (!confirm(`เคส ${j.SO_Number} ยังไม่ได้กด "ยืนยันเคสถูกต้อง (QA ผ่าน)"\nต้องการออกเอกสาร ${docType === 'RECEIPT' ? 'ใบเสร็จ (RE)' : 'ใบกำกับภาษี (INV)'} เลยหรือไม่?`)) return;
    }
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
    if (!res.ok) return PCT.toast(res.error || 'ออกบิลไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`ออกเอกสาร ${res.doc.Doc_No} ลงชีทใบกำกับภาษี (WB5) แล้ว!`, 'success');
    openPrintDoc(res.doc);
    loadJobs();
  }

  /* ============================================================
   * 3. DOCUMENTS (WB5 SEPARATE TAX INVOICE SHEET)
   * ============================================================ */
  async function loadDocuments() {
    const wb5 = (state.boot && state.boot.company && state.boot.company.taxInvoiceSheetUrl) || window.PCT_CONFIG.sheets.taxInvoices;
    const btnWb5 = $('btn-open-wb5');
    if (btnWb5) {
      if (wb5) { btnWb5.href = wb5; btnWb5.classList.remove('hidden'); }
      else btnWb5.classList.add('hidden');
    }
    const res = await PCT.api('getDocuments');
    if (!res.ok) return PCT.toast(res.error, 'error');
    state.docs = res.documents || [];
    $('docs-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>เลขที่เอกสาร</th><th>ประเภท</th><th>วันที่</th><th>Order</th><th>ลูกค้า</th><th class="num">ยอดสุทธิ</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
        <tbody>
          ${state.docs.map((d, idx) => `
            <tr>
              <td><strong>${PCT.esc(d.Doc_No)}</strong></td>
              <td>${PCT.esc(d.Doc_Type)}</td>
              <td>${PCT.esc(PCT.formatDateDMY(d.Doc_Date))}</td>
              <td>${PCT.esc(d.SO_Number || '-')}</td>
              <td>${PCT.esc(d.Customer_Name)}</td>
              <td class="num"><strong>฿${PCT.fmtMoney(d.Grand_Total)}</strong></td>
              <td><span class="badge ${d.Payment_Status === 'VOID' ? 'badge-red' : 'badge-green'}">${PCT.esc(d.Payment_Status || 'ACTIVE')}</span></td>
              <td style="white-space:nowrap;">
                ${PCT.isManager() && d.Payment_Status !== 'VOID' ? `<button class="btn btn-outline btn-sm" onclick="AdminApp.openEditDocCustomerModal(${idx})">✏️ แก้ลูกค้า/ที่อยู่</button>` : ''}
                <button class="btn btn-success btn-sm" onclick="AdminApp.downloadDocXlsxByIdx(${idx})">📊 Excel</button>
                <button class="btn btn-outline btn-sm" onclick="AdminApp.printDocByIdx(${idx})">🖨️ A4/PDF</button>
                ${PCT.isManager() && d.Payment_Status !== 'VOID' ? `<button class="btn btn-danger btn-sm" onclick="AdminApp.voidDoc('${PCT.esc(d.Doc_No)}')">Void</button>` : ''}
              </td>
            </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">ยังไม่มีใบกำกับภาษี/ใบเสร็จใน WB5</td></tr>'}
        </tbody>
      </table>`;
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
    const cname = $('md-cname').value.trim();
    if (!cname) return PCT.toast('กรุณากรอกชื่อลูกค้า', 'error');
    const items = state.manualItems.filter(i => i.name && Number(i.qty) > 0);
    if (!items.length) return PCT.toast('เพิ่มอย่างน้อย 1 รายการ', 'error');
    const res = await PCT.api('issueDocument', {
      docType: $('md-type').value, docDate: $('md-date').value, soNumber: $('md-so').value.trim(),
      customerName: cname, customerTaxId: $('md-ctax').value.trim(), branchCode: $('md-cbranch').value.trim(),
      customerAddress: $('md-caddr').value.trim(), items, vatRate: 7, paymentMethod: 'TRANSFER'
    });
    if (!res.ok) return PCT.toast(res.error, 'error');
    closeModal();
    openPrintDoc(res.doc);
    loadDocuments();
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
    $('adm-modal-body').innerHTML = `
      <h3 style="margin:0 0 10px;">✏️ แก้ไขข้อมูลลูกค้า / เพิ่มที่อยู่ใบกำกับภาษี (${PCT.esc(d.Doc_No)})</h3>
      <div style="font-size:12px;color:var(--muted);margin-bottom:10px;">Order: <strong>${PCT.esc(d.SO_Number || '-')}</strong> • วันที่: ${PCT.esc(PCT.formatDateDMY(d.Doc_Date))}</div>
      <div class="form-grid">
        <div class="field"><label>ชื่อลูกค้า / นิติบุคคล *</label><input id="eddoc-name" class="input" value="${PCT.esc(d.Customer_Name || '')}" /></div>
        <div class="field"><label>เบอร์โทรลูกค้า</label><input id="eddoc-phone" class="input" value="${PCT.esc(PCT.fmtPhone(d.Customer_Phone) || '')}" placeholder="08x-xxx-xxxx" /></div>
        <div class="field"><label>เลขประจำตัวผู้เสียภาษี (13 หลัก)</label><input id="eddoc-tax" class="input" maxlength="13" value="${PCT.esc(String(d.Customer_Tax_ID || '').replace(/^'+/, ''))}" /></div>
        <div class="field"><label>สาขา</label><input id="eddoc-branch" class="input" value="${PCT.esc(d.Branch_Code || 'สำนักงานใหญ่')}" /></div>
      </div>
      <div class="field"><label>ที่อยู่สำหรับออกใบกำกับภาษี</label><textarea id="eddoc-addr" class="input" rows="3" placeholder="บ้านเลขที่ หมู่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์">${PCT.esc(d.Customer_Address || '')}</textarea></div>
      <div class="field"><label>หมายเหตุบนเอกสาร (ถ้ามี)</label><input id="eddoc-note" class="input" value="${PCT.esc(d.Note || '')}" /></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-ghost" onclick="AdminApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="AdminApp.submitEditDocCustomer('${PCT.esc(d.Doc_No)}', ${idx})">💾 บันทึกข้อมูลลูกค้า</button>
      </div>`;
    $('adm-modal').classList.remove('hidden');
  }

  async function submitEditDocCustomer(docNo, idx) {
    const customerName = $('eddoc-name').value.trim();
    if (!customerName) return PCT.toast('กรุณากรอกชื่อลูกค้า', 'error');
    const payload = {
      docNo,
      customerName,
      customerPhone: PCT.fmtPhone($('eddoc-phone').value.trim()),
      customerTaxId: $('eddoc-tax').value.trim(),
      branchCode: $('eddoc-branch').value.trim() || 'สำนักงานใหญ่',
      customerAddress: $('eddoc-addr').value.trim(),
      note: $('eddoc-note').value.trim()
    };
    const res = await PCT.api('updateDocumentCustomer', payload);
    if (!res.ok) return PCT.toast(res.error || 'บันทึกไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`อัปเดตข้อมูลลูกค้า/ที่อยู่ของ ${docNo} เรียบร้อยแล้ว!`, 'success');
    await loadDocuments();
    if (state.currentPrintDoc && state.currentPrintDoc.Doc_No === docNo) {
      const updated = state.docs.find(x => x.Doc_No === docNo);
      if (updated) openPrintDoc(updated);
    }
  }

  function openPrintDoc(doc) {
    state.currentPrintDoc = doc;
    const comp = state.boot.company || window.PCT_CONFIG.defaultCompany;
    let items = [];
    try { items = typeof doc.Items_JSON === 'string' ? JSON.parse(doc.Items_JSON) : (doc.items || []); } catch (e) {}
    const custPhone = PCT.fmtPhone(doc.Customer_Phone || '');
    const custTax = String(doc.Customer_Tax_ID || '-').replace(/^'/, '');
    const minRows = Math.max(8, items.length);
    const rowsHtml = [];
    for (let i = 0; i < minRows; i++) {
      const it = items[i];
      if (it) {
        const qty = Number(it.qty || 0);
        const up = Number(it.unitPrice || 0);
        const discPct = Number(it.discountPct || 0);
        const discAmt = it.discountAmount != null ? Number(it.discountAmount) : PCT.round2(qty * up * (discPct / 100));
        const net = PCT.round2(Math.max(0, qty * up - discAmt));
        rowsHtml.push(`
          <tr>
            <td style="text-align:center;">${i + 1}</td>
            <td>${PCT.esc(it.name)}${discPct > 0 ? ` <span style="font-size:10px;color:#059669;">(ส่วนลด ${discPct}%)</span>` : ''}</td>
            <td class="num">${qty}</td>
            <td style="text-align:center;">${PCT.esc(it.unit || 'ชิ้น')}</td>
            <td class="num">${PCT.fmtMoney(up)}</td>
            <td class="num">${discAmt > 0 ? PCT.fmtMoney(discAmt) : '-'}</td>
            <td class="num"><strong>${PCT.fmtMoney(net)}</strong></td>
          </tr>`);
      } else {
        rowsHtml.push(`<tr><td style="height:22px;">&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`);
      }
    }

    const pageHtml = `
      <div class="a4-page" style="position:relative;">
        ${doc.Payment_Status === 'VOID' ? '<div style="position:absolute;top:40%;left:25%;font-size:72px;color:rgba(220,38,38,.22);font-weight:900;transform:rotate(-24deg);">ยกเลิก / VOID</div>' : ''}
        <div class="inv-top" style="border-bottom:2px solid #0F4C81;padding-bottom:10px;margin-bottom:10px;">
          <div style="flex:1;">
            <div style="font-size:15px;font-weight:800;color:#0F4C81;">${PCT.esc(comp.nameTh)}</div>
            <div style="font-size:11px;font-weight:700;color:#1E293B;">${PCT.esc(comp.nameEn)}</div>
            <div style="font-size:10.5px;margin-top:3px;color:#334155;">${PCT.esc(comp.address)}</div>
            <div style="font-size:10.5px;color:#334155;">เลขประจำตัวผู้เสียภาษี (Tax ID): <strong>${PCT.esc(String(comp.taxId || '0105568165636').replace(/^'/, ''))}</strong> (${PCT.esc(comp.branch || 'สำนักงานใหญ่ / Head Office')})</div>
          </div>
          <div class="inv-doc-badge" style="min-width:240px;background:#EFF6FF;border:2px solid #0F4C81;border-radius:8px;padding:8px 12px;text-align:center;">
            <div class="title-th" style="font-size:15px;font-weight:800;color:#0F4C81;">ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า</div>
            <div style="font-size:10px;font-weight:700;color:#0F4C81;">ORIGINAL TAX INVOICE / DELIVERY ORDER</div>
            <div style="font-size:10px;color:#334155;">税务发票正本 / 送货单</div>
          </div>
        </div>

        <div class="inv-meta-grid" style="margin-bottom:10px;">
          <div class="inv-box" style="font-size:11.5px;line-height:1.55;">
            <strong>ชื่อลูกค้า / Customer:</strong> ${PCT.esc(doc.Customer_Name || '-')}<br/>
            <strong>ที่อยู่ / Address:</strong> ${PCT.esc(doc.Customer_Address || '-')}<br/>
            <strong>เลขประจำตัวผู้เสียภาษี / Tax ID:</strong> ${PCT.esc(custTax)} (${PCT.esc(doc.Branch_Code || 'สำนักงานใหญ่')})
          </div>
          <div class="inv-box" style="font-size:11.5px;line-height:1.55;">
            <strong>เลขที่เอกสาร / Doc No.:</strong> ${PCT.esc(doc.Doc_No)}<br/>
            <strong>วันที่ / Date:</strong> ${PCT.esc(PCT.formatDateDMY(doc.Doc_Date))}<br/>
            <strong>อ้างอิง Order / SO:</strong> ${PCT.esc(doc.SO_Number || '-')}<br/>
            <strong>เบอร์โทร / Tel.:</strong> ${PCT.esc(custPhone || '-')}
          </div>
        </div>

        <table class="inv-table" style="font-size:11px;">
          <thead>
            <tr style="background:#0F4C81;color:#fff;">
              <th style="width:42px;text-align:center;">ลำดับ<br/>No.</th>
              <th>รายการสินค้า / บริการ<br/>Description / 项目明细</th>
              <th style="width:58px;" class="num">จำนวน<br/>Qty</th>
              <th style="width:58px;text-align:center;">หน่วย<br/>Unit</th>
              <th style="width:86px;" class="num">ราคา/หน่วย<br/>Unit Price</th>
              <th style="width:74px;" class="num">ส่วนลด<br/>Disc.</th>
              <th style="width:94px;" class="num">จำนวนเงิน<br/>Amount</th>
            </tr>
          </thead>
          <tbody>${rowsHtml.join('')}</tbody>
        </table>

        <div class="inv-summary" style="margin-top:10px;">
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div class="inv-baht-box" style="font-size:12px;font-weight:700;">(${PCT.esc(doc.Baht_Text || PCT.thaiBahtText(doc.Grand_Total))})</div>
            ${doc.Note ? `<div style="border:1px solid #CBD5E1;border-radius:6px;padding:6px 10px;font-size:10.5px;"><strong>หมายเหตุ / Note:</strong> ${PCT.esc(doc.Note)}</div>` : ''}
          </div>
          <table class="inv-totals" style="width:100%;border-collapse:collapse;font-size:11.5px;">
            <tr><td>รวมเป็นเงิน / Subtotal</td><td class="num">${PCT.fmtMoney(doc.Subtotal)}</td></tr>
            ${Number(doc.Discount_Amount || 0) > 0 ? `<tr><td>ส่วนลดท้ายบิล / Discount</td><td class="num">-${PCT.fmtMoney(doc.Discount_Amount)}</td></tr>` : ''}
            <tr><td>มูลค่าก่อนภาษี / Before VAT</td><td class="num">${PCT.fmtMoney(doc.Before_VAT != null ? doc.Before_VAT : (Number(doc.Subtotal || 0) - Number(doc.Discount_Amount || 0)))}</td></tr>
            <tr><td>ภาษีมูลค่าเพิ่ม ${doc.VAT_Rate || 7}% / VAT ${doc.VAT_Rate || 7}%</td><td class="num">${PCT.fmtMoney(doc.VAT_Amount)}</td></tr>
            <tr style="font-weight:800;background:#EFF6FF;color:#0F4C81;font-size:13px;"><td>จำนวนเงินรวมทั้งสิ้น / Grand Total</td><td class="num">฿${PCT.fmtMoney(doc.Grand_Total)}</td></tr>
          </table>
        </div>

        <div style="margin-top:12px;font-size:9.5px;color:#475569;line-height:1.55;">
          <div>1. กรุณาตรวจสอบสินค้าและบริการให้เรียบร้อยก่อนลงนามรับสินค้า / Please inspect goods & service before signing. / 签收前请核对商品及服务。</div>
          <div>2. ใบกำกับภาษี/ใบส่งสินค้านี้จะสมบูรณ์ต่อเมื่อบริษัทฯ ได้รับชำระเงินเรียบร้อยแล้ว / Valid only upon full payment receipt. / 本单据自款项到账后生效。</div>
          <div>3. หากมีข้อสงสัยหรือต้องการแก้ไขเอกสาร กรุณาติดต่อภายใน 7 วัน / For inquiries or amendments, please contact within 7 days. / 如有疑问请在7日内联系。</div>
        </div>

        <div class="inv-sigs" style="margin-top:26px;">
          <div class="inv-sig-box"><div class="inv-sig-line"></div>ผู้รับสินค้า / ลูกค้า<br/><span style="font-size:9.5px;color:#64748B;">Received by / 收货人</span></div>
          <div class="inv-sig-box"><div class="inv-sig-line"></div>ผู้ส่งสินค้า / ผู้รับเงิน<br/><span style="font-size:9.5px;color:#64748B;">Delivered by / 送货人</span></div>
          <div class="inv-sig-box"><div class="inv-sig-line"></div>ผู้มีอำนาจลงนาม<br/><span style="font-size:9.5px;color:#64748B;">Authorized Signature / 授权签字</span></div>
        </div>
      </div>`;
    $('print-pages').innerHTML = pageHtml;
    $('print-overlay').classList.remove('hidden');
  }

  function downloadDocXlsx(doc) {
    if (!doc || !window.PCTExport) return PCT.toast('ไม่พบข้อมูลเอกสารหรือตัวสร้าง Excel', 'error');
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    const blob = PCTExport.buildTaxInvoiceXlsx(doc, comp);
    const safeDoc = String(doc.Doc_No || 'TAXINV').replace(/[^\w-]/g, '');
    const safeSo = String(doc.SO_Number || '').replace(/[^\w-]/g, '');
    PCTExport.downloadBlob(blob, `${safeDoc}${safeSo ? '_' + safeSo : ''}_OriginalTaxInvoice.xlsx`);
    PCT.toast(`ดาวน์โหลด Excel (.xlsx) สำหรับ ${doc.Doc_No} แล้ว`, 'success');
  }

  function downloadDocXlsxByIdx(idx) {
    if (state.docs[idx]) downloadDocXlsx(state.docs[idx]);
  }

  function downloadCurrentPrintXlsx() {
    if (state.currentPrintDoc) downloadDocXlsx(state.currentPrintDoc);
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
    if (/old\s*unit\s*from\s*cx/.test(hl)) return skipCol('oldUnitCx');
    if (/qa\s*not\s*pass|不通过原因/.test(hl)) return skipCol('qaNotPassReason');
    if (/qa\s*result|质检结果/.test(hl)) return skipCol('qaResult');

    if (/mi\s*home|是否连接米家/.test(hl)) {
      return fileCol('miHome', byTag.MI_HOME_APP, 'MiHome');
    }
    if (/satisfaction|服务满意表/.test(hl)) {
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
            <div style="font-size:13.5px;font-weight:800;color:#065F46;">🚀 ส่งรูป+ข้อมูลเข้าแถว Feishu อัตโนมัติ (${cols.length} คอลัมน์ — รูปฝังในเซลล์)</div>
            <div style="font-size:11.5px;color:#047857;">รองรับชีท Xiaomi <code>WHY0De</code> • กด Tab ข้ามช่อง Time Consuming..QA Result อัตโนมัติไม่ทับข้อมูลเดิม</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <a href="${FEISHU_SHEET_URL_DEFAULT}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;background:#fff;">🔗 เปิดชีท Feishu (WHY0De)</a>
            <button type="button" class="btn btn-ghost btn-sm" style="background:#fff;" onclick="AdminApp.openFeishuHeaderCalibrateModal()">⚙️ ตั้งค่าหัวคอลัมน์ Feishu</button>
          </div>
        </div>

        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:#fff;border:1px solid #A7F3D0;border-radius:9px;padding:8px 10px;margin-bottom:10px;">
          <label style="font-size:12px;font-weight:700;color:#0F4C81;margin:0;">จุดเริ่มต้นคลิกวางใน Feishu:</label>
          <select id="feishu-start-col" class="input" style="padding:5px 8px;font-size:12px;max-width:290px;" onchange="AdminApp.onFeishuStartColChange(this.value)">
            ${cols.map((c, ci) => `<option value="${ci}" ${ci === startIdx ? 'selected' : ''}>คอลัมน์ที่ ${ci + 1}: ${PCT.esc(c.col)} (วาง ${cols.length - ci} ช่อง)</option>`).join('')}
          </select>
          <button type="button" class="btn btn-success btn-sm" onclick="AdminApp.copyForFeishuAutoPaster()">⚡ 1. ส่งแถวนี้เข้า Auto-Paster (${activeCount} ช่อง)</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="AdminApp.downloadAutoPasterTool()">⬇️ โหลดโปรแกรม Auto-Paster (Windows)</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="AdminApp.downloadChromeExtensionZip()">🧩 Chrome Extension</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="AdminApp.downloadFeishuZip('all')">📦 ZIP ทั้งเคส (${(photos || []).length})</button>
        </div>

        <div style="font-size:11.5px;color:#1E3A8A;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:8px;padding:6px 10px;margin-bottom:10px;">
          💡 <strong>วิธีวางรูปลงแถวเดียวกันบน Feishu (เร็วที่สุด):</strong> เปิดโปรแกรม <code>Start-PCT-Feishu-AutoPaster.bat</code> ทิ้งไว้ → กดปุ่มเขียว <strong>"⚡ 1. ส่งแถวนี้เข้า Auto-Paster"</strong> → คลิกช่อง <strong>"${PCT.esc(startColName)}"</strong> ในแถวเคส <strong>${PCT.esc(j.SO_Number)}</strong> บน Feishu → กดเริ่มวาง โปรแกรมจะวางรูปจริงฝังในเซลล์ + ข้อความ + กด Tab เลื่อนจนจบแถวให้อัตโนมัติ!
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
            const directUrl = has ? toDirectPublicImageUrl(c.item.url, c.key === 'cleaning') : '';
            const isVid = has && (c.item.type === 'video' || /\.mp4$/i.test(c.item.url || ''));
            return `
              <div style="background:#fff;border:1.5px solid ${has ? '#86EFAC' : '#E2E8F0'};border-radius:8px;padding:8px;font-size:11.5px;${dimStyle}">
                <div style="font-weight:700;color:#0F4C81;">#${ci + 1} ${PCT.esc(c.col)}</div>
                <div style="margin-top:5px;display:flex;justify-content:space-between;align-items:center;gap:4px;flex-wrap:wrap;">
                  ${has
                    ? `<a href="${PCT.esc(directUrl)}" target="_blank" style="color:#059669;font-weight:700;text-decoration:none;">✅ ${isVid ? 'วิดีโอ' : 'เปิดรูป'}</a>
                       ${!isVid ? `<button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px;font-size:10.5px;" onclick="AdminApp.copyFeishuImage(${ci})">🖼️ Copy รูป</button>` : ''}`
                    : `<span class="badge badge-gray">No</span>
                       <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:10px;" onclick="AdminApp.copyLiteralNo()">📋 No</button>`}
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
      return `https://drive.google.com/file/d/${fid}/view`;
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
    if (!window.PCTExport) return PCT.toast('ไม่พบตัวสร้าง ZIP', 'error');
    PCT.toast('กำลังเตรียมไฟล์ส่วนขยาย Chrome (v2.2)...', 'info');
    try {
      const textFiles = ['manifest.json', 'background.js', 'page-hook.js', 'content.js', 'README_TH.txt'];
      const [fetched, iconBuf] = await Promise.all([
        Promise.all(textFiles.map(f => fetch(`./chrome-extension/${f}?v=361`).then(r => {
          if (!r.ok) throw new Error('โหลดไฟล์ ' + f + ' ไม่สำเร็จ');
          return r.text().then(text => ({ name: f, text }));
        }))),
        fetch('./chrome-extension/icon.png?v=361').then(r => r.ok ? r.arrayBuffer() : null)
      ]);
      const te = new TextEncoder();
      const entries = fetched.map(item => ({
        name: 'PCT-Feishu-Extension/' + item.name,
        data: item.name.endsWith('.txt')
          ? new Uint8Array([0xEF, 0xBB, 0xBF, ...te.encode(item.text)])
          : te.encode(item.text)
      }));
      if (iconBuf) entries.push({ name: 'PCT-Feishu-Extension/icon.png', data: new Uint8Array(iconBuf) });
      const zipBlob = PCTExport.buildZip(entries);
      PCTExport.downloadBlob(zipBlob, 'PCT-Feishu-Chrome-Extension-v2.2.zip');
      PCT.toast('✅ ดาวน์โหลด Extension v2.2 แล้ว! แตกไฟล์ทับของเดิมแล้วกดรีโหลดใน chrome://extensions', 'success');
    } catch (e) {
      PCT.toast('เกิดข้อผิดพลาด: ' + e.message, 'error');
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
      version: '4.0',
      feishuUrl: FEISHU_SHEET_URL_DEFAULT,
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
        return {
          key: c.key,
          col: c.col,
          type: 'file',
          url: has ? toDirectPublicImageUrl(c.item.url, c.key === 'cleaning') : '',
          proxyUrl: has ? buildGuaranteedFeishuMediaUrl(c.item.url, c.key === 'cleaning') : ''
        };
      })
    };
    const payloadStr = 'PCT_FEISHU_JOB:' + JSON.stringify(packet);
    navigator.clipboard.writeText(payloadStr).then(
      () => PCT.toast(`⚡ ส่งข้อมูล ${activeCols.length} คอลัมน์เข้าคลิปบอร์ดแล้ว! เปิด Auto-Paster กด "1. โหลดข้อมูล" แล้วคลิกช่อง "${startColName}" ในแถว ${j.SO_Number} บน Feishu ได้เลย`, 'success'),
      () => PCT.toast('คัดลอกไม่สำเร็จ', 'error')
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

  async function copyFeishuImage(ci) {
    const ctx = state._lastFeishuCols;
    if (!ctx || !ctx.cols[ci] || !ctx.cols[ci].item) return;
    const fileId = extractDriveFileId(ctx.cols[ci].item.url);
    if (!fileId) return PCT.toast('ไม่พบ Google Drive File ID', 'error');
    PCT.toast('กำลังดึงรูปเข้า Clipboard...', 'info');
    const res = await PCT.api('fetchDriveFileBase64', { fileId });
    if (!res.ok || !res.base64) return PCT.toast(res.error || 'ดึงไฟล์ไม่สำเร็จ (กดเปิดลิงก์แทนได้)', 'error');
    if (!String(res.mimeType || '').startsWith('image/')) {
      return PCT.toast('ไฟล์นี้เป็นวิดีโอ (ไม่สามารถ Copy เป็นรูปได้ — กดโหลด ZIP หรือเปิดลิงก์แทน)', 'warning');
    }
    try {
      // Convert image to PNG blob for ClipboardItem compatibility across Chrome/Edge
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
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      PCT.toast('✅ Copy รูปลง Clipboard แล้ว! กด Ctrl+V วางในเซลล์ Feishu ได้เลย', 'success');
    } catch (e) {
      PCT.toast('เบราว์เซอร์ไม่อนุญาต Copy รูปอัตโนมัติ: ' + e.message, 'warning');
    }
  }

  async function downloadFeishuZip(scope) {
    const ctx = state._lastFeishuCols;
    if (!ctx || !window.PCTExport) return;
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
    PCT.toast(`กำลังเตรียมไฟล์ ZIP (${targets.length} ไฟล์)...`, 'info');

    const zipEntries = [];
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const res = await PCT.api('fetchDriveFileBase64', { fileId: t.fid });
      if (res.ok && res.base64) {
        const ext = (res.mimeType && res.mimeType.includes('png')) ? '.png'
          : ((res.mimeType && res.mimeType.includes('mp4')) ? '.mp4'
            : ((res.mimeType && res.mimeType.includes('video')) ? '.mp4' : '.jpg'));
        const fname = /\.[a-z0-9]{2,4}$/i.test(t.name) ? t.name : (t.name + ext);
        zipEntries.push({ name: fname, data: base64ToUint8Array(res.base64) });
      }
    }
    if (!zipEntries.length) return PCT.toast('ไม่สามารถดึงไฟล์จาก Google Drive ได้ (กรุณาอัปเดต Apps Script เป็น v3)', 'error');
    const zipBlob = PCTExport.buildZip(zipEntries);
    const soSafe = String((ctx.job && ctx.job.SO_Number) || 'JOB').replace(/[^\w-]/g, '');
    PCTExport.downloadBlob(zipBlob, `${soSafe}_${scope === 'others' ? 'OtherPhotos' : 'AllFeishuMedia'}.zip`);
    PCT.toast(`✅ ดาวน์โหลด ZIP เรียบร้อย (${zipEntries.length} ไฟล์)`, 'success');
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
    const q = ($('wh-search').value || '').trim().toLowerCase();
    const list = (state.matrix.warehouse || []).filter(w => !q || `${w.Stock_SKU} ${w.Item_Name_TH} ${w.Item_Name_EN || ''} ${w.Item_Name_ZH || ''}`.toLowerCase().includes(q));
    $('wh-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>SKU</th><th>ชื่อสินค้า (TH / EN / ZH)</th><th>หน่วยคลัง → รถ</th><th class="num">ทุนคลัง / ทุนรถ</th><th class="num">คงเหลือคลัง</th><th class="num">จุดสั่งซื้อ</th><th>สถานะ</th></tr></thead>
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
              </tr>`;
          }).join('')}
        </tbody>
      </table>`;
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

  function renderVansTable() {
    const plate = $('van-matrix-plate').value;
    const q = ($('van-matrix-search').value || '').trim().toLowerCase();
    const list = (state.matrix.vanBalances || [])
      .filter(r => r.Plate_No === plate && (!q || `${r.Stock_SKU} ${r.Item_Name}`.toLowerCase().includes(q)))
      .map(r => Object.assign({}, r, { _meta: getWhMetaForSku(r.Stock_SKU) }))
      .sort((a, b) => a._meta.grpOrder - b._meta.grpOrder || String(a.Stock_SKU).localeCompare(String(b.Stock_SKU)));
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
            </tr>`).join('')}
        </tbody>
      </table>`;
  }

  async function syncVanStockSheets(targetPlate) {
    PCT.toast('⏳ กำลังสร้าง/อัปเดตแท็บชีทแยกตามทะเบียนรถใน WB2...', 'info');
    const res = await PCT.api('syncVanStockSheets', { plate: targetPlate || 'ALL' });
    if (!res.ok) return PCT.toast(res.error || 'ซิงก์แท็บชีทไม่สำเร็จ (กรุณาอัปเดต Code.gs เป็น v3.5 ก่อน)', 'error');
    PCT.toast(`✅ สร้าง/อัปเดตแท็บชีทรายคันสำเร็จ (${res.count || 0} คัน)! เปิดดูและพิมพ์ยอดนับจริงใน WB2 ได้เลย`, 'success');
  }

  async function importVanSheetAudit(targetPlate) {
    const label = (!targetPlate || targetPlate === 'ALL') ? 'รถทุกคัน' : `รถทะเบียน ${targetPlate}`;
    if (!confirm(`ดึงตัวเลขช่อง "ยอดนับจริง (คอลัมน์ K)" ที่พิมพ์ไว้ในแท็บชีท WB2 ของ ${label} มาบันทึกผลตรวจนับและปรับสต็อกระบบทันทีหรือไม่?`)) return;
    PCT.toast(`⏳ กำลังดึงยอดนับจริงจากชีท WB2 (${label})...`, 'info');
    const res = await PCT.api('importVanSheetAudit', { plate: targetPlate || 'ALL' });
    if (!res.ok) return PCT.toast(res.error || 'ดึงยอดนับจริงไม่สำเร็จ (กรุณาอัปเดต Code.gs เป็น v3.5 ก่อน)', 'error');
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
   * 6-8. TRANSFERS, LEDGER & AUDIT
   * ============================================================ */
  async function loadTransfers() {
    const res = await PCT.api('getTransfers', { plate: $('tf-filter-plate').value });
    if (!res.ok) return;
    state.transfers = res.transfers || [];
    $('tf-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>เลข TF</th><th>วันที่</th><th>ประเภท</th><th>ทะเบียนรถ</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
        <tbody>
          ${state.transfers.map(t => `
            <tr>
              <td><strong>${PCT.esc(t.TF_No)}</strong></td><td>${PCT.esc(t.Date)}</td><td>${PCT.esc(t.Type)}</td><td>${PCT.esc(t.Plate_No)}</td>
              <td><span class="badge ${t.Status === 'RECEIVED' ? 'badge-green' : 'badge-amber'}">${PCT.esc(t.Status)}</span></td>
              <td style="white-space:nowrap;">
                ${t.Status === 'PENDING' ? (PCT.isManager() ? `
                  <button class="btn btn-success btn-sm" onclick="AdminApp.decideTransfer('${PCT.esc(t.TF_No)}','APPROVE',true)">✅ อนุมัติ+รับของ</button>
                  <button class="btn btn-danger btn-sm" onclick="AdminApp.decideTransfer('${PCT.esc(t.TF_No)}','REJECT',false)">✕ ปฏิเสธ</button>
                ` : '<span class="badge badge-gray">🔒 เฉพาะ Manager</span>') : '-'}
              </td>
            </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--muted);">ไม่มีใบเบิก/คืน</td></tr>'}
        </tbody>
      </table>`;
  }

  async function decideTransfer(tfNo, decision, instantReceive) {
    const res = await PCT.api('approveTransfer', { tfNo, decision, instantReceive });
    if (!res.ok) return PCT.toast(res.error, 'error');
    PCT.toast('อัปเดตใบเบิกเรียบร้อย', 'success');
    loadTransfers();
  }

  async function loadLedger() {
    const res = await PCT.api('getStockLedger', { location: $('led-loc').value, sku: $('led-sku').value.trim() });
    if (!res.ok) return;
    state.ledger = res.ledger || [];
    $('ledger-table-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>เวลา</th><th>ตำแหน่ง</th><th>SKU</th><th>สินค้า</th><th>ประเภท</th><th class="num">จำนวน</th><th>อ้างอิง</th><th>ผู้ทำ</th></tr></thead>
        <tbody>
          ${state.ledger.slice(0, 150).map(r => `
            <tr>
              <td>${PCT.esc(String(r.Timestamp || '').slice(0, 16))}</td><td>${PCT.esc(r.Location)}</td><td><code>${PCT.esc(r.Stock_SKU)}</code></td>
              <td>${PCT.esc(r.Item_Name)}</td><td>${PCT.esc(r.Move_Type)}</td>
              <td class="num" style="font-weight:700;color:${Number(r.Qty_Delta) < 0 ? 'var(--danger)' : 'var(--success)'};">${r.Qty_Delta}</td>
              <td>${PCT.esc(r.Ref_Doc_No)}</td><td>${PCT.esc(r.Actor_ID)}</td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  }

  function exportLedgerCsv() {
    const headers = ['Ledger_ID', 'Timestamp', 'Location', 'Stock_SKU', 'Item_Name', 'Unit', 'Move_Type', 'Qty_Delta', 'Ref_Doc_No', 'Actor_ID', 'Note'];
    PCT.exportCsv('PCT_Stock_Ledger.csv', headers, state.ledger.map(r => headers.map(h => r[h] || '')));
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
              <tr>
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
        ${PCT.isManager() ? `<button class="btn btn-primary" onclick="AdminApp.submitAudit('${PCT.esc(plate)}')">✅ บันทึกผลตรวจนับ & ปรับสต็อกรถ + อัปเดตแท็บชีท</button>` : '<span class="badge badge-gray">🔒 บันทึกผลตรวจนับผ่านหน้าเว็บเฉพาะ Manager (หรือพิมพ์ในชีท WB2 แล้วให้ Admin กดซิงก์ได้)</span>'}
      </div>`;
  }

  function recalcAuditRow(inp) {
    const diff = PCT.round2(Number(inp.value || 0) - Number(inp.dataset.sys || 0));
    const td = document.querySelector(`.aud-var[data-sku="${inp.dataset.sku}"]`);
    if (td) { td.textContent = diff; td.style.color = diff < 0 ? 'var(--danger)' : 'var(--success)'; }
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
    $('audit-history-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Audit ID</th><th>วันที่</th><th>รถ</th><th>สินค้า</th><th class="num">ระบบ</th><th class="num">นับจริง</th><th class="num">ส่วนต่าง</th><th>สถานะ</th></tr></thead>
        <tbody>
          ${(res.audits || []).map(a => `
            <tr>
              <td>${PCT.esc(a.Audit_ID)}</td><td>${PCT.esc(a.Audit_Date)}</td><td><strong>${PCT.esc(a.Plate_No)}</strong></td>
              <td>${PCT.esc(a.Item_Name)}</td><td class="num">${a.System_Qty}</td><td class="num">${a.Physical_Count}</td>
              <td class="num" style="font-weight:700;color:${Number(a.Variance) < 0 ? 'var(--danger)' : 'var(--success)'};">${a.Variance}</td>
              <td><span class="badge ${a.Status === 'ตรงยอด' ? 'badge-green' : 'badge-red'}">${PCT.esc(a.Status)}</span></td>
            </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:var(--muted);">ยังไม่มีประวัติ</td></tr>'}
        </tbody>
      </table>`;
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
    const s = window.PCT_CONFIG.sheets;
    const wb5Url = c.taxInvoiceSheetUrl || (c.taxInvoiceSheetId ? `https://docs.google.com/spreadsheets/d/${c.taxInvoiceSheetId}/edit` : s.taxInvoices);
    $('sheet-links-box').innerHTML = `
      <a href="${s.catalog}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;justify-content:flex-start;">📗 WB1: ราคากลางและประวัติ (Master Catalog)</a>
      <a href="${s.inventory}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;justify-content:flex-start;">📘 WB2: สต็อกคลังกลางและรายรถ (Inventory)</a>
      <a href="${s.jobs}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;justify-content:flex-start;">📙 WB3: ใบงาน, ผู้ใช้ และ Feedback ลับ (Jobs)</a>
      <a href="${s.knowledge}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;justify-content:flex-start;">📕 WB4: คลังความรู้และขนาดสินค้า Xiaomi (KB)</a>
      ${wb5Url
        ? `<a href="${PCT.esc(wb5Url)}" target="_blank" class="btn btn-success btn-sm" style="text-decoration:none;justify-content:flex-start;">🧾 WB5: ชีทใบกำกับภาษีแยกต่างหาก (Tax Invoices)</a>`
        : `<div style="font-size:12px;color:var(--warning);font-weight:600;">⚠️ ยังไม่ได้ผูก WB5 ID — กรอกในช่อง "ID ไฟล์ชีทใบกำกับภาษี (WB5)" ด้านซ้าย (หรือให้ Code.gs v2 สร้างให้อัตโนมัติ)</div>`}`;

    // RBAC User Management Guard (ONLY MANAGER / ADMIN01!)
    $('btn-open-user-modal').classList.toggle('hidden', !isMgr);
    $('user-rbac-hint').textContent = isMgr
      ? '✅ คุณเข้าสู่ระบบด้วยสิทธิ์ MANAGER (ADMIN01) — สามารถเพิ่ม ID และเปลี่ยนรหัสผ่านได้ทุกคน'
      : T('adm.manager_only');

    $('settings-users-wrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>ID</th><th>ชื่อ-สกุล</th><th>สิทธิ์</th><th>รถประจำ</th><th>สถานะ</th>${isMgr ? '<th>จัดการรหัส</th>' : ''}</tr></thead>
        <tbody>
          ${(state.boot.users || []).map((u, idx) => {
            const r = String(u.userId).toUpperCase() === 'ADMIN01' ? 'MANAGER' : (u.role || 'TECHNICIAN');
            const badge = r === 'MANAGER' ? 'badge-amber' : (r === 'ADMIN' ? 'badge-blue' : 'badge-gray');
            return `
              <tr>
                <td><strong>${PCT.esc(u.userId)}</strong></td>
                <td>${PCT.esc(u.fullName)}</td>
                <td><span class="badge ${badge}">${PCT.esc(r)}</span></td>
                <td>${PCT.esc(u.defaultPlate || '-')}</td>
                <td>${PCT.esc(u.active)}</td>
                ${isMgr ? `<td><button class="btn btn-outline btn-sm" onclick="AdminApp.openUserModal(${idx})">🔑 แก้/รีเซ็ตรหัส</button></td>` : ''}
              </tr>`;
          }).join('')}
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

  function openAddVehicleModal() {
    const plate = prompt('กรอกทะเบียนรถใหม่ที่ต้องการเพิ่ม:');
    if (!plate || !plate.trim()) return;
    PCT.api('saveVehicle', { plate: plate.trim() }).then(async res => {
      if (!res.ok) return PCT.toast(res.error, 'error');
      const b = await PCT.api('bootstrap');
      if (b.ok) { state.boot = b; populatePlateSelects(); renderSettings(); }
      PCT.toast(`เพิ่มรถทะเบียน ${res.plate} เรียบร้อยแล้ว`, 'success');
    });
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
    const q = ($('cat-search') && $('cat-search').value.trim().toLowerCase()) || '';
    const list = (state.catalogAdmin || []).filter(it => {
      if (grp && it.category !== grp) return false;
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
  function closeModal() { $('adm-modal').classList.add('hidden'); }
  function closePrint() { $('print-overlay').classList.add('hidden'); }

  window.AdminApp = {
    toggleSidebar, closeMobileSidebar, goPage, refreshCurrent,
    onAnalyticsModeChange, loadAnalytics, exportAnalyticsCsv,
    loadJobs, inspectJob, saveJobCustomerDraft, confirmJobQa, voidJob, restoreVoidJob, convertJobToDoc,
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
    openManualDocModal, renderManualLines, submitManualDoc, voidDoc,
    openEditDocCustomerModal, submitEditDocCustomer,
    printDocByIdx(idx) { if (state.docs[idx]) openPrintDoc(state.docs[idx]); },
    downloadDocXlsxByIdx, downloadCurrentPrintXlsx,
    copyFeishuRowTsv, copyForFeishuAutoPaster, downloadAutoPasterTool, downloadChromeExtensionZip, copyFeishuText, copyFeishuLink, copyFeishuImage, downloadFeishuZip,
    onFeishuStartColChange, copyLiteralNo, openFeishuHeaderCalibrateModal, saveFeishuHeaderCalibration, resetFeishuHeadersDefault,
    syncVanStockSheets, importVanSheetAudit,
    addManualFromCatalog() {
      const c = (state.boot.catalog || []).find(x => x.id === $('md-pick-cat').value);
      if (!c) return;
      state.manualItems.push({ code: c.id, name: c.nameTh, qty: 1, unit: c.unit, unitPrice: Number(c.price || 0), discount: 0 });
      renderManualLines();
    },
    addManualBlank() { state.manualItems.push({ code: '', name: '', qty: 1, unit: 'งาน', unitPrice: 0, discount: 0 }); renderManualLines(); },
    setManualField(i, k, v) { state.manualItems[i][k] = v; },
    removeManualLine(i) { state.manualItems.splice(i, 1); renderManualLines(); },
    openCreateSkuModal, previewSkuVanCost, submitCreateSku,
    openStockInModal, submitStockIn, openEditCapModal, saveVehicleCap,
    decideTransfer, loadLedger, exportLedgerCsv, loadAuditForm, recalcAuditRow, submitAudit,
    saveCompanyConfig, openUserModal, saveUser, openAddVehicleModal, saveApiUrl,
    loadDriveCleanup, cleanupDrive, wipeApprovedDailyMedia, closeModal, closePrint
  };

  document.addEventListener('DOMContentLoaded', init);
})();
