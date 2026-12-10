/**
 * Shared Core Utilities + API Client (Live Apps Script + Local Demo Mode Mirror)
 */
(function (global) {
  'use strict';

  const STORAGE_API_URL = 'pct.v4.apiUrl';
  const STORAGE_SESSION = 'pct.v4.session';
  const STORAGE_DEMO_DB = 'pct.v4.demoDb';

  function round2(n) {
    return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
  }

  function fmtMoney(n) {
    return Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatDateDMY(input) {
    const s = String(input || '').trim();
    if (!s) return formatDateDMY(todayStr());
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return s;
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function thaiBahtText(amount) {
    const num = Number(amount || 0);
    if (isNaN(num) || num === 0) return 'ศูนย์บาทถ้วน';
    const digits = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
    const places = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน'];
    function readInt(str) {
      let out = '';
      const len = str.length;
      for (let i = 0; i < len; i++) {
        const d = Number(str[i]);
        const pos = len - i - 1;
        if (d === 0) continue;
        if (pos === 1 && d === 1) out += 'สิบ';
        else if (pos === 1 && d === 2) out += 'ยี่สิบ';
        else if (pos === 0 && d === 1 && len > 1) out += 'เอ็ด';
        else out += digits[d] + places[pos];
      }
      return out;
    }
    const parts = Math.abs(num).toFixed(2).split('.');
    let text = num < 0 ? 'ลบ' : '';
    if (parts[0].length > 6) text += readInt(parts[0].slice(0, -6)) + 'ล้าน' + readInt(parts[0].slice(-6));
    else text += readInt(parts[0]);
    text += 'บาท';
    text += parts[1] === '00' ? 'ถ้วน' : readInt(parts[1]) + 'สตางค์';
    return text;
  }

  function getApiUrl() {
    const saved = localStorage.getItem(STORAGE_API_URL);
    if (saved && saved.trim()) return saved.trim();
    return (global.PCT_CONFIG && global.PCT_CONFIG.apiUrl) ? global.PCT_CONFIG.apiUrl.trim() : '';
  }

  function setApiUrl(url) {
    localStorage.setItem(STORAGE_API_URL, String(url || '').trim());
  }

  function getSession() {
    try { return JSON.parse(localStorage.getItem(STORAGE_SESSION) || 'null'); } catch (e) { return null; }
  }

  function setSession(sess) {
    if (!sess) localStorage.removeItem(STORAGE_SESSION);
    else localStorage.setItem(STORAGE_SESSION, JSON.stringify(sess));
  }

  /* ============================================================
   * LOCAL DEMO ENGINE (1:1 Mirror of Apps Script for Instant Testing)
   * ============================================================ */
  function initDemoDb() {
    const raw = localStorage.getItem(STORAGE_DEMO_DB);
    if (raw) {
      try { return JSON.parse(raw); } catch (e) {}
    }
    const seed = global.PCT_CATALOG_SEED || { catalog: [], packages: [], consumItems: [] };
    const plates = (global.PCT_CONFIG && global.PCT_CONFIG.defaultVehicles) || [];
    const skus = (seed.consumItems && seed.consumItems.length)
      ? seed.consumItems.map(c => ({
          sku: c.sku, nameTh: c.nameTh, nameZh: c.nameZh || '', whUnit: c.whUnit || 'ชิ้น',
          convFactor: Number(c.convFactor || 1), unit: c.vanUnit || c.whUnit || 'ชิ้น',
          maxCap: Number(c.maxCap || 10), minWh: Number(c.minWh || 10),
          openQty: Number(c.openQty || 5), whInit: Number(c.whInit || 30)
        }))
      : [];

    const users = [
      { userId: 'ADMIN01', fullName: 'ผู้ดูแลระบบหลัก (Admin)', role: 'ADMIN', pin: '1234', defaultPlate: '', active: 'ใช่' },
      { userId: 'ADMIN02', fullName: 'ฝ่ายบัญชีและคลังสินค้า', role: 'ADMIN', pin: '1234', defaultPlate: '', active: 'ใช่' }
    ];
    const vehicles = [];
    plates.forEach((p, i) => {
      const n = String(i + 1).padStart(2, '0');
      users.push({ userId: `TECH${n}`, fullName: `ช่างทีม ${n} (${p})`, role: 'TECHNICIAN', pin: '1111', defaultPlate: p, active: 'ใช่' });
      vehicles.push({ Vehicle_ID: `VEH-${n}`, Plate_No: p, Site: 'Bangna 邦纳', Assigned_Tech_ID: `TECH${n}`, Assigned_Tech_Name: `ช่างประจำรถ ${p}`, Status: 'ใช้งาน' });
    });

    const ledger = [];
    let lSeq = 1;
    const capConfig = {};
    skus.forEach(s => {
      ledger.push({ Ledger_ID: `LED-${String(lSeq++).padStart(5, '0')}`, Timestamp: nowIso(), Location: 'WH-BANGNA', Stock_SKU: s.sku, Item_Name: s.nameTh, Unit: s.unit, Move_Type: 'OPENING', Qty_Delta: s.whInit, Ref_Doc_No: 'INIT-WH', Actor_ID: 'ADMIN01', Note: 'ยอดยกมาคลังกลาง' });
    });
    plates.forEach(p => {
      skus.forEach(s => {
        capConfig[`${p}|${s.sku}`] = { plate: p, sku: s.sku, name: s.nameTh, unit: s.unit, openQty: s.openQty, maxCap: s.maxCap };
        ledger.push({ Ledger_ID: `LED-${String(lSeq++).padStart(5, '0')}`, Timestamp: nowIso(), Location: p, Stock_SKU: s.sku, Item_Name: s.nameTh, Unit: s.unit, Move_Type: 'OPENING', Qty_Delta: s.openQty, Ref_Doc_No: `INIT-${p}`, Actor_ID: 'ADMIN01', Note: `สต็อกตั้งต้นรถ ${p}` });
      });
    });

    const db = {
      company: Object.assign({}, global.PCT_CONFIG.defaultCompany),
      catalog: seed.catalog,
      packages: seed.packages,
      skus: skus,
      vehicles: vehicles,
      users: users,
      capConfig: capConfig,
      ledger: ledger,
      transfers: [],
      jobs: [],
      documents: [],
      audits: [],
      auditLog: [],
      seq: { JOB: 0, INV: 0, RE: 0, TF: 0, PO: 0, AUD: 0 }
    };
    saveDemoDb(db);
    return db;
  }

  function saveDemoDb(db) {
    localStorage.setItem(STORAGE_DEMO_DB, JSON.stringify(db));
  }

  function nextDemoNo(db, prefix) {
    db.seq[prefix] = (db.seq[prefix] || 0) + 1;
    const ym = todayStr().replace('-', '').slice(0, 6);
    return `${prefix}-${ym}-${String(db.seq[prefix]).padStart(4, '0')}`;
  }

  function computeWarehouse(db) {
    const sums = {};
    db.ledger.forEach(l => {
      if (l.Location === 'WH-BANGNA') sums[l.Stock_SKU] = round2((sums[l.Stock_SKU] || 0) + Number(l.Qty_Delta || 0));
    });
    return db.skus.map(s => {
      const onHand = sums[s.sku] || 0;
      return {
        Stock_SKU: s.sku, Item_Name_TH: s.nameTh, Item_Name_ZH: s.nameZh || '',
        Unit: s.whUnit || s.unit, Conversion_Factor: s.convFactor || 1, Van_Unit: s.unit,
        WH_On_Hand: onHand, Min_Reorder_Qty: s.minWh, Status: onHand <= s.minWh ? 'ต้องสั่งซื้อ' : 'ปกติ', Last_Updated: formatDateDMY(todayStr())
      };
    });
  }

  function computeVanStock(db, plate) {
    const whMap = {};
    computeWarehouse(db).forEach(w => { whMap[w.Stock_SKU] = w.WH_On_Hand; });
    const sums = {};
    db.ledger.forEach(l => {
      if (l.Location !== plate) return;
      if (!sums[l.Stock_SKU]) sums[l.Stock_SKU] = { open: 0, in: 0, used: 0, ret: 0, adj: 0, curr: 0 };
      const d = Number(l.Qty_Delta || 0);
      sums[l.Stock_SKU].curr = round2(sums[l.Stock_SKU].curr + d);
      if (l.Move_Type === 'OPENING') sums[l.Stock_SKU].open += d;
      if (l.Move_Type === 'TF_IN') sums[l.Stock_SKU].in += d;
      if (l.Move_Type === 'JOB_USED') sums[l.Stock_SKU].used += -d;
      if (l.Move_Type === 'RETURN_OUT') sums[l.Stock_SKU].ret += -d;
      if (l.Move_Type === 'AUDIT_ADJ') sums[l.Stock_SKU].adj += d;
    });
    return db.skus.map(s => {
      const cfg = db.capConfig[`${plate}|${s.sku}`] || { maxCap: s.maxCap, openQty: s.openQty };
      const st = sums[s.sku] || { open: 0, in: 0, used: 0, ret: 0, adj: 0, curr: 0 };
      const avail = Math.max(0, round2(cfg.maxCap - st.curr));
      const status = st.curr < 0 ? 'ติดลบ/ตรวจด่วน' : (st.curr > cfg.maxCap ? 'เกินเพดาน' : (st.curr === 0 ? 'หมด' : 'ปกติ'));
      return {
        plate, sku: s.sku, name: s.nameTh, unit: s.unit,
        whUnit: s.whUnit || s.unit, convFactor: s.convFactor || 1, vanUnit: s.unit,
        opening: round2(st.open), transferIn: round2(st.in), jobUsed: round2(st.used),
        returnOut: round2(st.ret), auditAdj: round2(st.adj), onVan: round2(st.curr),
        maxCap: cfg.maxCap, availableToRequest: avail, whOnHand: whMap[s.sku] || 0, status
      };
    });
  }

  async function callDemo(action, payload, session) {
    const db = initDemoDb();
    const user = session ? session.user : null;

    if (action === 'login') {
      const uid = String(payload.userId || '').trim().toUpperCase();
      const pin = String(payload.pin || '').trim();
      const u = db.users.find(x => x.userId === uid && x.active === 'ใช่');
      if (!u) return { ok: false, error: 'ไม่พบรหัสพนักงานนี้' };
      if (u.pin !== pin) return { ok: false, error: 'รหัส PIN ไม่ถูกต้อง (Demo: ADMIN01=1234, TECH01=1111)' };
      const sessUser = { userId: u.userId, fullName: u.fullName, role: u.role, defaultPlate: u.defaultPlate };
      return { ok: true, token: 'DEMO-' + u.userId + '-' + Date.now(), user: sessUser };
    }

    if (action === 'submitPublicSurvey') {
      if (!payload.soNumber) return { ok: false, error: 'ไม่พบเลข SO Number' };
      if (!payload.signatureDataUrl) return { ok: false, error: 'กรุณาลงลายมือชื่อก่อนส่งแบบสำรวจ' };
      if (!db.onlineSurveys) db.onlineSurveys = [];
      const sid = 'SRV-' + String(db.onlineSurveys.length + 1).padStart(4, '0');
      db.onlineSurveys.unshift({
        Survey_ID: sid, SO_Number: payload.soNumber, Category: payload.category || 'air',
        Answers: payload.answers || {}, Signature: payload.signatureDataUrl, Submitted_At: nowIso()
      });
      saveDemoDb(db);
      return { ok: true, surveyId: sid, soNumber: payload.soNumber };
    }

    if (!user) return { ok: false, error: 'UNAUTHORIZED: กรุณาเข้าสู่ระบบใหม่' };

    if (action === 'bootstrap') {
      return {
        ok: true, user, catalog: db.catalog, packages: db.packages,
        vehicles: db.vehicles, company: db.company,
        users: user.role === 'ADMIN' ? db.users.map(u => ({ userId: u.userId, fullName: u.fullName, role: u.role, defaultPlate: u.defaultPlate, active: u.active })) : undefined
      };
    }

    if (action === 'getMyVanStock') {
      const p = payload.plate || user.defaultPlate || db.vehicles[0].Plate_No;
      return { ok: true, plate: p, items: computeVanStock(db, p) };
    }

    if (action === 'requestTransfer') {
      const plate = payload.plate || user.defaultPlate;
      const items = (payload.items || []).filter(i => Number(i.qty) > 0);
      if (!items.length) return { ok: false, error: 'กรุณาเลือกรายการที่ต้องการเบิก' };
      const vMap = {};
      computeVanStock(db, plate).forEach(v => { vMap[v.sku] = v; });
      const clean = [];
      for (const it of items) {
        const v = vMap[it.sku];
        if (!v) return { ok: false, error: 'ไม่พบ SKU ' + it.sku };
        const conv = Math.max(1, Number(v.convFactor || 1));
        const whQty = Number(it.qty);
        const vanQty = round2(whQty * conv);
        if (v.onVan + vanQty > v.maxCap) {
          return { ok: false, error: `เบิกเกินเพดานรถ (${v.name}): บนรถมี ${v.onVan} ${v.unit}, ขอเบิก ${whQty} ${v.whUnit} (=${vanQty} ${v.unit}) / เพดาน ${v.maxCap} ${v.unit}` };
        }
        if (whQty > v.whOnHand) return { ok: false, error: `สต็อกคลังกลางไม่พอ (${v.name}: คลังเหลือ ${v.whOnHand} ${v.whUnit})` };
        clean.push({ sku: v.sku, name: v.name, unit: v.whUnit, vanUnit: v.unit, qty: whQty, vanQty, convFactor: conv, onVanBefore: v.onVan, maxCap: v.maxCap });
      }
      const tfNo = nextDemoNo(db, 'TF');
      db.transfers.unshift({
        TF_No: tfNo, Date: todayStr(), Type: 'ISSUE_TO_VAN', Plate_No: plate,
        Tech_ID: user.userId, Tech_Name: user.fullName, items: clean, Total_Lines: clean.length,
        Status: 'REQUESTED', Request_Note: payload.note || '', Approved_By: '', Approved_At: '', Received_At: '', Reject_Reason: ''
      });
      saveDemoDb(db);
      return { ok: true, tfNo };
    }

    if (action === 'returnToWarehouse') {
      const plate = payload.plate || user.defaultPlate;
      const items = (payload.items || []).filter(i => Number(i.qty) > 0);
      const vMap = {};
      computeVanStock(db, plate).forEach(v => { vMap[v.sku] = v; });
      const clean = [];
      for (const it of items) {
        const v = vMap[it.sku];
        if (!v || Number(it.qty) > v.onVan) return { ok: false, error: `คืนเกินสต็อกบนรถ (${v ? v.name : it.sku})` };
        clean.push({ sku: v.sku, name: v.name, unit: v.unit, qty: Number(it.qty) });
      }
      const tfNo = nextDemoNo(db, 'TF');
      db.transfers.unshift({
        TF_No: tfNo, Date: todayStr(), Type: 'RETURN_TO_WH', Plate_No: plate,
        Tech_ID: user.userId, Tech_Name: user.fullName, items: clean, Total_Lines: clean.length,
        Status: 'REQUESTED', Request_Note: payload.note || 'คืนของเข้าคลัง', Approved_By: '', Approved_At: '', Received_At: '', Reject_Reason: ''
      });
      saveDemoDb(db);
      return { ok: true, tfNo };
    }

    if (action === 'approveTransfer') {
      const tf = db.transfers.find(t => t.TF_No === payload.tfNo);
      if (!tf) return { ok: false, error: 'ไม่พบใบโอน ' + payload.tfNo };
      if (payload.decision === 'REJECT') {
        tf.Status = 'REJECTED'; tf.Approved_By = user.userId; tf.Approved_At = nowIso(); tf.Reject_Reason = payload.reason || '';
        saveDemoDb(db);
        return { ok: true, tfNo: tf.TF_No, status: 'REJECTED' };
      }
      if (tf.Type === 'RETURN_TO_WH') {
        tf.items.forEach(it => {
          db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: tf.Plate_No, Stock_SKU: it.sku, Item_Name: it.name, Unit: it.unit, Move_Type: 'RETURN_OUT', Qty_Delta: -it.qty, Ref_Doc_No: tf.TF_No, Actor_ID: user.userId, Note: 'คืนคลังกลาง' });
          db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: 'WH-BANGNA', Stock_SKU: it.sku, Item_Name: it.name, Unit: it.unit, Move_Type: 'RETURN_IN', Qty_Delta: it.qty, Ref_Doc_No: tf.TF_No, Actor_ID: user.userId, Note: 'รับคืนจากรถ ' + tf.Plate_No });
        });
        tf.Status = 'RECEIVED'; tf.Approved_By = user.userId; tf.Approved_At = nowIso(); tf.Received_At = nowIso();
      } else {
        const vMap = {};
        computeVanStock(db, tf.Plate_No).forEach(v => { vMap[v.sku] = v; });
        for (const it of tf.items) {
          const v = vMap[it.sku];
          const vanQty = Number(it.vanQty || round2(it.qty * Math.max(1, Number(v.convFactor || 1))));
          if (v.onVan + vanQty > v.maxCap) return { ok: false, error: `เกินเพดานรถ: ${v.name}` };
          if (it.qty > v.whOnHand) return { ok: false, error: `สต็อกคลังกลางไม่พอ: ${v.name}` };
        }
        tf.Approved_By = user.userId; tf.Approved_At = nowIso();
        if (payload.instantReceive) {
          tf.items.forEach(it => {
            const vanQty = Number(it.vanQty || round2(it.qty * Math.max(1, Number(it.convFactor || 1))));
            db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: 'WH-BANGNA', Stock_SKU: it.sku, Item_Name: it.name, Unit: it.unit, Move_Type: 'TF_OUT', Qty_Delta: -it.qty, Ref_Doc_No: tf.TF_No, Actor_ID: user.userId, Note: 'จ่ายขึ้นรถ ' + tf.Plate_No });
            db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: tf.Plate_No, Stock_SKU: it.sku, Item_Name: it.name, Unit: it.vanUnit || it.unit, Move_Type: 'TF_IN', Qty_Delta: vanQty, Ref_Doc_No: tf.TF_No, Actor_ID: user.userId, Note: `รับจากคลัง (${it.qty} ${it.unit} = ${vanQty} ${it.vanUnit || it.unit})` });
          });
          tf.Status = 'RECEIVED'; tf.Received_At = nowIso();
        } else {
          tf.Status = 'APPROVED';
        }
      }
      saveDemoDb(db);
      return { ok: true, tfNo: tf.TF_No, status: tf.Status };
    }

    if (action === 'confirmTransferReceipt') {
      const tf = db.transfers.find(t => t.TF_No === payload.tfNo);
      if (!tf || tf.Status !== 'APPROVED') return { ok: false, error: 'ใบเบิกไม่อยู่ในสถานะรอกดรับของ' };
      tf.items.forEach(it => {
        db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: 'WH-BANGNA', Stock_SKU: it.sku, Item_Name: it.name, Unit: it.unit, Move_Type: 'TF_OUT', Qty_Delta: -it.qty, Ref_Doc_No: tf.TF_No, Actor_ID: user.userId, Note: 'จ่ายขึ้นรถ ' + tf.Plate_No });
        db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: tf.Plate_No, Stock_SKU: it.sku, Item_Name: it.name, Unit: it.unit, Move_Type: 'TF_IN', Qty_Delta: it.qty, Ref_Doc_No: tf.TF_No, Actor_ID: user.userId, Note: 'ช่างยืนยันรับของขึ้นรถ' });
      });
      tf.Status = 'RECEIVED'; tf.Received_At = nowIso();
      saveDemoDb(db);
      return { ok: true, tfNo: tf.TF_No, status: 'RECEIVED' };
    }

    if (action === 'getTransfers') {
      let list = db.transfers;
      if (user.role !== 'ADMIN') list = list.filter(t => t.Plate_No === (payload.plate || user.defaultPlate) || t.Tech_ID === user.userId);
      else if (payload.plate) list = list.filter(t => t.Plate_No === payload.plate);
      return { ok: true, transfers: list };
    }

    if (action === 'submitJob') {
      const so = String(payload.soNumber || '').trim();
      const plate = String(payload.plate || user.defaultPlate || '').trim();
      if (!so) return { ok: false, error: 'กรุณากรอกเลขคำสั่งบริการ (SO Number)' };
      const catMap = {};
      db.catalog.forEach(c => { catMap[c.id] = c; });
      const jobId = nextDemoNo(db, 'JOB');
      const vatRate = Number(db.company.vatRate || 7);
      let subtotal = 0, lineDiscTotal = 0;
      const verified = [];
      (payload.items || []).forEach((it, idx) => {
        const qty = Number(it.qty || 0);
        if (qty <= 0) return;
        const c = catMap[it.itemId];
        if (!c) return;
        const unitPrice = c.pricingMode === 'accessory50' ? round2(Number(it.accessoryBasePrice || 0) * 0.5) : Number(c.price || 0);
        const gross = round2(unitPrice * qty);
        const disc = Math.min(gross, Math.max(0, round2(Number(it.lineDiscount || 0))));
        subtotal = round2(subtotal + gross);
        lineDiscTotal = round2(lineDiscTotal + disc);
        verified.push({
          Line_ID: `${jobId}-${String(idx + 1).padStart(2, '0')}`, Job_ID: jobId, SO_Number: so, Plate_No: plate,
          Category: c.category, Item_ID: c.id, Stock_SKU: c.stockSku, Item_Name: c.nameTh,
          Qty: qty, Unit: c.unit, Locked_Unit_Price: unitPrice, Line_Discount: disc, Line_Total: round2(gross - disc),
          Track_Stock: c.trackStock ? 'ใช่' : 'ไม่', Stock_Deducted: c.trackStock ? 'TRUE' : 'FALSE'
        });
        if (c.trackStock && c.stockSku) {
          db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: plate, Stock_SKU: c.stockSku, Item_Name: c.nameTh, Unit: c.unit, Move_Type: 'JOB_USED', Qty_Delta: -qty, Ref_Doc_No: so, Actor_ID: user.userId, Note: 'ใช้หน้างาน ' + jobId });
        }
      });
      const totalDisc = Math.min(subtotal, round2(lineDiscTotal + Math.max(0, Number(payload.extraDiscount || 0))));
      const beforeVat = round2(subtotal - totalDisc);
      const vatAmount = round2(beforeVat * (vatRate / 100));
      const grandTotal = round2(beforeVat + vatAmount);

      const jobRec = {
        Job_ID: jobId, SO_Number: so, Service_Date: formatDateDMY(payload.serviceDate || todayStr()), Site: db.company.site,
        Category: payload.category || 'air', Tech_ID: user.userId, Tech_Name: user.fullName, Plate_No: plate,
        Customer_Name: payload.customerName || '', Customer_Phone: payload.customerPhone || '',
        Customer_Tax_ID: payload.customerTaxId || '', Customer_Branch: payload.customerBranch || '',
        Customer_Address: payload.customerAddress || '',
        Subtotal: subtotal, Discount_Amount: totalDisc, Discount_Note: payload.discountNote || '',
        Before_VAT: beforeVat, VAT_Rate: vatRate, VAT_Amount: vatAmount, Grand_Total: grandTotal,
        Payment_Method: payload.paymentMethod || 'TRANSFER',
        Slip_Drive_URL: payload.slipImage || '', Drive_Folder_URL: '',
        Review_Status: 'PENDING_REVIEW', Reviewed_By: '', Reviewed_At: '', Linked_Doc_No: '', Created_At: nowIso(),
        Edit_Code: String(Math.floor(100000 + Math.random() * 900000)),
        items: verified,
        forms: Object.assign({
          Statement_Sig_Cust_URL: payload.sigCustomer || '',
          Statement_Sig_Tech_URL: payload.sigTech || '',
          Risk_Waiver_Sig_URL: payload.waiverSig || '',
          Survey_Sig_URL: payload.surveySig || '',
          Photos_JSON: JSON.stringify(
            (payload.photos || []).map(p => ({ tag: p.tag, label: p.label, url: p.dataUrl, type: 'image' }))
              .concat(payload.cleaningVideo && payload.cleaningVideo.dataUrl ? [{ tag: 'CLEANING_VIDEO', label: 'วีดีโอทำความสะอาด', url: payload.cleaningVideo.dataUrl, type: 'video' }] : [])
          )
        }, payload.digitalForms || {})
      };
      db.jobs.unshift(jobRec);
      saveDemoDb(db);
      return { ok: true, jobId, soNumber: so, subtotal, discount: totalDisc, beforeVat, vatAmount, grandTotal };
    }

    if (action === 'getMyJobs') {
      let list = db.jobs;
      if (user.role !== 'ADMIN') list = list.filter(j => j.Tech_ID === user.userId || j.Plate_No === user.defaultPlate);
      if (payload.status) list = list.filter(j => j.Review_Status === payload.status);
      if (payload.plate) list = list.filter(j => j.Plate_No === payload.plate);
      if (payload.date) list = list.filter(j => j.Service_Date === payload.date);
      return {
        ok: true,
        jobs: list.map(j => Object.assign({}, j, { Edit_Code: user.role === 'ADMIN' ? (j.Edit_Code || '') : '' }))
      };
    }

    if (action === 'regenerateEditCode') {
      const j = db.jobs.find(x => x.Job_ID === payload.jobId);
      if (!j) return { ok: false, error: 'ไม่พบใบงาน' };
      j.Edit_Code = String(Math.floor(100000 + Math.random() * 900000));
      saveDemoDb(db);
      return { ok: true, jobId: j.Job_ID, editCode: j.Edit_Code };
    }

    if (action === 'verifyAndEditJob') {
      const j = db.jobs.find(x => x.Job_ID === payload.jobId);
      if (!j) return { ok: false, error: 'ไม่พบใบงาน' };
      if (!payload.editCode || String(payload.editCode).trim() !== String(j.Edit_Code || '')) {
        return { ok: false, error: 'รหัสแก้ไขไม่ถูกต้อง กรุณาติดต่อหลังบ้านเพื่อขอรหัสสำหรับเคสนี้' };
      }
      if (j.Review_Status === 'INVOICED' || j.Review_Status === 'VOID') {
        return { ok: false, error: 'ไม่สามารถแก้ไขใบงานที่ออกใบกำกับภาษีแล้วหรือถูกยกเลิกแล้วได้' };
      }
      if (payload.customerName !== undefined) j.Customer_Name = payload.customerName;
      if (payload.customerPhone !== undefined) j.Customer_Phone = payload.customerPhone;
      if (Array.isArray(payload.items)) {
        (j.items || []).forEach(oi => {
          if (oi.Stock_Deducted === 'TRUE') {
            db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: oi.Plate_No, Stock_SKU: oi.Stock_SKU, Item_Name: oi.Item_Name, Unit: oi.Unit, Move_Type: 'AUDIT_ADJ', Qty_Delta: Number(oi.Qty), Ref_Doc_No: 'EDIT-REV-' + j.Job_ID, Actor_ID: user.userId, Note: 'คืนสต็อกก่อนแก้ไขใบงาน' });
          }
        });
        const catMap = {};
        db.catalog.forEach(c => { catMap[c.id] = c; });
        let subtotal = 0;
        const newItems = [];
        payload.items.forEach((it, idx) => {
          const qty = Number(it.qty || 0);
          if (qty <= 0) return;
          const c = catMap[it.itemId];
          if (!c) return;
          const unitPrice = c.pricingMode === 'accessory50' ? round2(Number(it.accessoryBasePrice || 0) * 0.5) : Number(c.price || 0);
          const lineTotal = round2(unitPrice * qty);
          subtotal = round2(subtotal + lineTotal);
          if (c.trackStock && c.stockSku) {
            db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: j.Plate_No, Stock_SKU: c.stockSku, Item_Name: c.nameTh, Unit: c.unit, Move_Type: 'JOB_USED', Qty_Delta: -qty, Ref_Doc_No: j.SO_Number, Actor_ID: user.userId, Note: 'แก้ไขใบงาน ' + j.Job_ID });
          }
          newItems.push({
            Line_ID: `${j.Job_ID}-E${idx + 1}`, Job_ID: j.Job_ID, SO_Number: j.SO_Number, Plate_No: j.Plate_No,
            Category: c.category, Item_ID: c.id, Stock_SKU: c.stockSku, Item_Name: c.nameTh,
            Qty: qty, Unit: c.unit, Locked_Unit_Price: unitPrice, Line_Discount: 0, Line_Total: lineTotal,
            Track_Stock: c.trackStock ? 'ใช่' : 'ไม่', Stock_Deducted: c.trackStock ? 'TRUE' : 'FALSE'
          });
        });
        const disc = Math.min(subtotal, Math.max(0, round2(Number(payload.extraDiscount || 0))));
        const beforeVat = round2(subtotal - disc);
        const vatAmt = round2(beforeVat * (Number(j.VAT_Rate || 7) / 100));
        j.items = newItems;
        j.Subtotal = subtotal;
        j.Discount_Amount = disc;
        if (payload.discountNote !== undefined) j.Discount_Note = payload.discountNote;
        j.Before_VAT = beforeVat;
        j.VAT_Amount = vatAmt;
        j.Grand_Total = round2(beforeVat + vatAmt);
      }
      // Rotate random edit code immediately after successful edit
      j.Edit_Code = String(Math.floor(100000 + Math.random() * 900000));
      saveDemoDb(db);
      return { ok: true, jobId: j.Job_ID };
    }

    if (action === 'getAdminDashboard') {
      const todayDmy = formatDateDMY(todayStr()), monthDmy = todayDmy.slice(3);
      let todaySales = 0, monthSales = 0, pendingJobs = 0;
      db.jobs.forEach(j => {
        if (j.Review_Status === 'VOID') return;
        if (j.Review_Status === 'PENDING_REVIEW') pendingJobs++;
        const sd = formatDateDMY(j.Service_Date);
        if (sd === todayDmy) todaySales += Number(j.Grand_Total || 0);
        if (sd.slice(3) === monthDmy) monthSales += Number(j.Grand_Total || 0);
      });
      const wh = computeWarehouse(db);
      const lowStock = wh.filter(w => w.WH_On_Hand <= w.Min_Reorder_Qty);
      return {
        ok: true,
        kpi: {
          todaySales: round2(todaySales), monthSales: round2(monthSales), pendingJobs,
          pendingTransfers: db.transfers.filter(t => t.Status === 'REQUESTED').length,
          lowStockCount: lowStock.length,
          issuedDocsCount: db.documents.filter(d => d.Payment_Status !== 'VOID').length
        },
        lowStockItems: lowStock, recentJobs: db.jobs.slice(0, 15)
      };
    }

    if (action === 'getInventoryMatrix') {
      const vanBalances = [];
      db.vehicles.forEach(v => {
        computeVanStock(db, v.Plate_No).forEach(r => {
          vanBalances.push({
            Plate_No: r.plate, Stock_SKU: r.sku, Item_Name: r.name, Unit: r.unit,
            Opening_Qty: r.opening, Total_Transfer_In: r.transferIn, Total_Job_Used: r.jobUsed,
            Total_Return_Out: r.returnOut, Audit_Adj: r.auditAdj, Current_On_Van: r.onVan,
            Max_Cap: r.maxCap, Available_To_Request: r.availableToRequest, Status: r.status
          });
        });
      });
      return { ok: true, warehouse: computeWarehouse(db), vanBalances, vehicles: db.vehicles };
    }

    if (action === 'getStockLedger') {
      let rows = db.ledger.slice().reverse();
      if (payload.location) rows = rows.filter(r => r.Location === payload.location);
      if (payload.sku) rows = rows.filter(r => r.Stock_SKU === payload.sku);
      return { ok: true, rows: rows.slice(0, 250) };
    }

    if (action === 'stockInPO') {
      const poNo = nextDemoNo(db, 'PO');
      (payload.items || []).forEach(it => {
        const s = db.skus.find(x => x.sku === it.sku);
        db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: 'WH-BANGNA', Stock_SKU: it.sku, Item_Name: s ? s.nameTh : it.sku, Unit: s ? s.unit : '', Move_Type: 'PO_IN', Qty_Delta: Number(it.qty), Ref_Doc_No: poNo, Actor_ID: user.userId, Note: 'รับเข้าคลัง: ' + (payload.supplier || '') });
      });
      saveDemoDb(db);
      return { ok: true, poNo };
    }

    if (action === 'updateVehicleCap') {
      const plate = payload.plate;
      (payload.updates || []).forEach(u => {
        const k = `${plate}|${u.sku}`;
        if (!db.capConfig[k]) return;
        if (u.maxCap !== undefined) db.capConfig[k].maxCap = Number(u.maxCap);
        if (u.openingQty !== undefined && u.adjustOpeningDelta) {
          const delta = Number(u.openingQty) - Number(db.capConfig[k].openQty || 0);
          db.capConfig[k].openQty = Number(u.openingQty);
          if (delta !== 0) {
            db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: plate, Stock_SKU: u.sku, Item_Name: db.capConfig[k].name, Unit: db.capConfig[k].unit, Move_Type: 'OPENING', Qty_Delta: delta, Ref_Doc_No: 'ADJ-OPEN-' + plate, Actor_ID: user.userId, Note: 'ปรับสต็อกตั้งต้นของรถ' });
          }
        }
      });
      saveDemoDb(db);
      return { ok: true, plate };
    }

    if (action === 'submitStockAudit') {
      const audId = nextDemoNo(db, 'AUD');
      const vMap = {};
      computeVanStock(db, payload.plate).forEach(v => { vMap[v.sku] = v; });
      const results = [];
      (payload.counts || []).forEach(c => {
        const v = vMap[c.sku];
        if (!v) return;
        const variance = round2(Number(c.physicalCount) - v.onVan);
        const status = variance === 0 ? 'ตรงยอด' : (variance < 0 ? 'ของขาด/หาย' : 'ของเกิน');
        const rec = { Audit_ID: audId, Audit_Date: payload.date || todayStr(), Plate_No: payload.plate, Stock_SKU: v.sku, Item_Name: v.name, Unit: v.unit, System_Qty: v.onVan, Physical_Count: Number(c.physicalCount), Variance: variance, Status: status, Auditor_ID: user.userId, Note: c.note || '' };
        db.audits.unshift(rec);
        if (payload.applyAdjustment && variance !== 0) {
          db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: payload.plate, Stock_SKU: v.sku, Item_Name: v.name, Unit: v.unit, Move_Type: 'AUDIT_ADJ', Qty_Delta: variance, Ref_Doc_No: audId, Actor_ID: user.userId, Note: 'ปรับยอดตรวจนับ: ' + status });
        }
        results.push(rec);
      });
      saveDemoDb(db);
      return { ok: true, auditId: audId, results };
    }

    if (action === 'getAudits') {
      let list = db.audits;
      if (payload.plate) list = list.filter(a => a.Plate_No === payload.plate);
      return { ok: true, audits: list };
    }

    if (action === 'reviewJob') {
      const j = db.jobs.find(x => x.Job_ID === payload.jobId);
      if (!j) return { ok: false, error: 'ไม่พบใบงาน' };
      const oldStatus = j.Review_Status;
      j.Review_Status = payload.status; j.Reviewed_By = user.userId; j.Reviewed_At = nowIso();
      if (payload.customerName !== undefined) j.Customer_Name = payload.customerName;
      if (payload.customerPhone !== undefined) j.Customer_Phone = payload.customerPhone;
      if (payload.customerTaxId !== undefined) j.Customer_Tax_ID = payload.customerTaxId;
      if (payload.customerBranch !== undefined) j.Customer_Branch = payload.customerBranch;
      if (payload.customerAddress !== undefined) j.Customer_Address = payload.customerAddress;
      if (payload.status === 'VOID' && oldStatus !== 'VOID') {
        (j.items || []).forEach(it => {
          if (it.Stock_Deducted === 'TRUE') {
            db.ledger.push({ Ledger_ID: 'LED-' + (db.ledger.length + 1), Timestamp: nowIso(), Location: it.Plate_No, Stock_SKU: it.Stock_SKU, Item_Name: it.Item_Name, Unit: it.Unit, Move_Type: 'AUDIT_ADJ', Qty_Delta: Number(it.Qty), Ref_Doc_No: 'VOID-' + j.Job_ID, Actor_ID: user.userId, Note: 'คืนสต็อกรถจากการยกเลิกใบงาน' });
          }
        });
      }
      saveDemoDb(db);
      return { ok: true, jobId: j.Job_ID, status: j.Review_Status };
    }

    if (action === 'issueDocument') {
      const docType = payload.docType || 'TAX_INVOICE';
      const docNo = nextDemoNo(db, docType === 'RECEIPT' ? 'RE' : 'INV');
      const vatRate = Number(payload.vatRate !== undefined ? payload.vatRate : 7);
      let subtotal = 0, lineDisc = 0;
      const clean = (payload.items || []).map(it => {
        const g = round2(Number(it.qty) * Number(it.unitPrice));
        const d = Number(it.discount || 0);
        subtotal = round2(subtotal + g); lineDisc = round2(lineDisc + d);
        return { code: it.code || '', name: it.name, qty: Number(it.qty), unit: it.unit || '', unitPrice: Number(it.unitPrice), discount: d, total: round2(g - d) };
      });
      const totalDisc = round2(Math.max(lineDisc, Number(payload.discountAmount || 0)));
      const beforeVat = round2(subtotal - totalDisc);
      const vatAmount = round2(beforeVat * (vatRate / 100));
      const grandTotal = round2(beforeVat + vatAmount);
      const doc = {
        Doc_No: docNo, Doc_Type: docType, Doc_Date: payload.docDate || todayStr(),
        Source_Job_ID: payload.sourceJobId || '', SO_Number: payload.soNumber || '',
        Customer_Name: payload.customerName || 'ลูกค้าทั่วไป', Customer_Tax_ID: payload.customerTaxId || '',
        Branch_Code: payload.branchCode || 'สำนักงานใหญ่', Customer_Address: payload.customerAddress || '',
        Customer_Phone: payload.customerPhone || '', items: clean,
        Subtotal: subtotal, Discount_Amount: totalDisc, Before_VAT: beforeVat, VAT_Rate: vatRate,
        VAT_Amount: vatAmount, Grand_Total: grandTotal, Baht_Text: thaiBahtText(grandTotal),
        Payment_Status: payload.paymentStatus || 'PAID', Payment_Method: payload.paymentMethod || 'TRANSFER',
        Transfer_Date: payload.transferDate || todayStr(), Note: payload.note || '',
        Issued_By: user.userId, Issued_At: nowIso(), Void_Reason: ''
      };
      db.documents.unshift(doc);
      if (payload.sourceJobId) {
        const j = db.jobs.find(x => x.Job_ID === payload.sourceJobId);
        if (j) { j.Review_Status = 'INVOICED'; j.Linked_Doc_No = docNo; j.Reviewed_By = user.userId; j.Reviewed_At = nowIso(); }
      }
      saveDemoDb(db);
      return { ok: true, docNo, grandTotal, bahtText: doc.Baht_Text };
    }

    if (action === 'listDriveMediaDates') {
      const byDate = {};
      db.jobs.forEach(j => {
        const d = formatDateDMY(j.Service_Date);
        if (!byDate[d]) byDate[d] = { folderId: 'DEMO-' + d, dateLabel: d, fileCount: 0, videoCount: 0, sizeMB: 0 };
        let ph = [];
        try { ph = JSON.parse((j.forms && j.forms.Photos_JSON) || '[]'); } catch (e) {}
        ph.forEach(p => {
          byDate[d].fileCount++;
          if (p.type === 'video' || p.tag === 'CLEANING_VIDEO') byDate[d].videoCount++;
          byDate[d].sizeMB = round2(byDate[d].sizeMB + ((p.url || '').length * 0.75) / (1024 * 1024));
        });
      });
      return { ok: true, dates: Object.values(byDate).filter(x => x.fileCount > 0) };
    }

    if (action === 'cleanupDailyMedia') {
      const targetDate = String(payload.folderId || '').replace('DEMO-', '');
      const mode = String(payload.mode || 'VIDEO_ONLY').toUpperCase();
      let deletedCount = 0;
      db.jobs.forEach(j => {
        if (formatDateDMY(j.Service_Date) !== targetDate || !j.forms) return;
        let ph = [];
        try { ph = JSON.parse(j.forms.Photos_JSON || '[]'); } catch (e) {}
        const kept = ph.filter(p => {
          const isVid = p.type === 'video' || p.tag === 'CLEANING_VIDEO';
          if (mode === 'ALL_MEDIA' || isVid) { deletedCount++; return false; }
          return true;
        });
        j.forms.Photos_JSON = JSON.stringify(kept);
      });
      saveDemoDb(db);
      return { ok: true, deletedCount, freedMB: round2(deletedCount * 2.5) };
    }

    if (action === 'getDocuments') return { ok: true, documents: db.documents };

    if (action === 'voidDocument') {
      const d = db.documents.find(x => x.Doc_No === payload.docNo);
      if (!d) return { ok: false, error: 'ไม่พบเอกสาร' };
      d.Payment_Status = 'VOID'; d.Void_Reason = payload.reason || '';
      saveDemoDb(db);
      return { ok: true, docNo: d.Doc_No, status: 'VOID' };
    }

    if (action === 'updateCompanyConfig') {
      const map = {
        COMPANY_NAME_TH: 'nameTh', COMPANY_NAME_EN: 'nameEn', COMPANY_TAX_ID: 'taxId',
        COMPANY_BRANCH: 'branch', COMPANY_ADDRESS: 'address', COMPANY_PHONE: 'phone',
        BANK_NAME: 'bankName', BANK_ACCOUNT_NO: 'bankAccountNo', BANK_ACCOUNT_NAME: 'bankAccountName',
        DEFAULT_VAT_RATE: 'vatRate'
      };
      Object.keys(payload || {}).forEach(k => {
        if (map[k]) db.company[map[k]] = k === 'DEFAULT_VAT_RATE' ? Number(payload[k]) : payload[k];
      });
      saveDemoDb(db);
      return { ok: true };
    }

    if (action === 'saveUser') {
      const uid = String(payload.userId || '').toUpperCase();
      const idx = db.users.findIndex(u => u.userId === uid);
      if (idx >= 0) {
        if (payload.fullName) db.users[idx].fullName = payload.fullName;
        if (payload.role) db.users[idx].role = payload.role;
        if (payload.pin) db.users[idx].pin = payload.pin;
        if (payload.defaultPlate !== undefined) db.users[idx].defaultPlate = payload.defaultPlate;
        if (payload.active) db.users[idx].active = payload.active;
      } else {
        db.users.push({ userId: uid, fullName: payload.fullName || uid, role: payload.role || 'TECHNICIAN', pin: payload.pin || '1111', defaultPlate: payload.defaultPlate || '', active: 'ใช่' });
      }
      saveDemoDb(db);
      return { ok: true, userId: uid };
    }

    if (action === 'saveVehicle') {
      const p = String(payload.plate || '').trim();
      if (db.vehicles.some(v => v.Plate_No === p)) return { ok: false, error: 'ทะเบียนรถซ้ำ' };
      db.vehicles.push({ Vehicle_ID: 'VEH-' + String(db.vehicles.length + 1).padStart(2, '0'), Plate_No: p, Site: 'Bangna 邦纳', Assigned_Tech_ID: payload.techId || '', Assigned_Tech_Name: payload.techName || '', Status: 'ใช้งาน' });
      db.skus.forEach(s => { db.capConfig[`${p}|${s.sku}`] = { plate: p, sku: s.sku, name: s.nameTh, unit: s.unit, openQty: 0, maxCap: s.maxCap }; });
      saveDemoDb(db);
      return { ok: true, plate: p };
    }

    return { ok: false, error: 'Unsupported demo action: ' + action };
  }

  /* ============================================================
   * UNIFIED API DISPATCHER
   * ============================================================ */
  async function api(action, payload = {}) {
    const url = getApiUrl();
    const sess = getSession();
    if (!url) {
      return await callDemo(action, payload, sess);
    }
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: sess ? sess.token : '', payload })
    });
    const data = await resp.json();
    if (!data.ok && String(data.error || '').startsWith('UNAUTHORIZED')) {
      setSession(null);
    }
    return data;
  }

  /* ============================================================
   * SIGNATURE PAD + IMAGE COMPRESSION + CSV EXPORT
   * ============================================================ */
  function createSignaturePad(canvas) {
    const ctx = canvas.getContext('2d');
    let drawing = false, hasDrawn = false;
    function resize() {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(300, Math.floor(rect.width * ratio));
      canvas.height = Math.max(120, Math.floor(rect.height * ratio));
      ctx.scale(ratio, ratio);
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0F172A';
    }
    resize();
    function pos(e) {
      const r = canvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return { x: t.clientX - r.left, y: t.clientY - r.top };
    }
    function start(e) {
      e.preventDefault();
      drawing = true; hasDrawn = true;
      const p = pos(e);
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
    }
    function move(e) {
      if (!drawing) return;
      e.preventDefault();
      const p = pos(e);
      ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    function end() { drawing = false; }
    canvas.addEventListener('mousedown', start);
    canvas.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    canvas.addEventListener('touchend', end);

    return {
      clear() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        hasDrawn = false;
      },
      isEmpty() { return !hasDrawn; },
      toDataURL() { return hasDrawn ? canvas.toDataURL('image/png') : ''; },
      resize
    };
  }

  function compressImageFile(file, maxWidth = 1100, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => {
        const img = new Image();
        img.onload = () => {
          const scale = img.width > maxWidth ? (maxWidth / img.width) : 1;
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function exportCsv(filename, headers, rows) {
    const csvSafe = v => {
      let s = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const lines = [headers.map(csvSafe).join(',')];
    rows.forEach(r => lines.push(r.map(csvSafe).join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  function toast(msg, type = 'info') {
    let box = document.getElementById('pct-toast-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'pct-toast-box';
      box.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);z-index:9999;display:flex;flex-direction:column;gap:8px;max-width:92vw;pointer-events:none;';
      document.body.appendChild(box);
    }
    const el = document.createElement('div');
    const bg = type === 'error' ? '#DC2626' : (type === 'success' ? '#059669' : '#0F172A');
    el.style.cssText = `background:${bg};color:#fff;padding:10px 16px;border-radius:10px;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.22);font-family:inherit;`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }

  global.PCT = {
    api, getApiUrl, setApiUrl, getSession, setSession,
    isLiveMode: () => Boolean(getApiUrl()),
    round2, fmtMoney, todayStr, formatDateDMY, nowIso, esc, thaiBahtText,
    createSignaturePad, compressImageFile, exportCsv, toast
  };
})(window);
