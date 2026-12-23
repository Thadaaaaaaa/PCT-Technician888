/**
 * ============================================================================
 * PCT Technician & Back-Office v2.0 — Production Google Apps Script (Code.gs)
 * ============================================================================
 * Connected Live Workbooks (Owner: thada.konklang96@gmail.com):
 *   WB1 Catalog:     1yekgpddfvcl0l1aSYTrRvU_iEwktS8C5ka-w87hFneI
 *   WB2 Inventory:   1z-4PJbWGgiffqCafRkF9vahrPIRPpA-udJBMnGO8fJ0
 *   WB3 Jobs:        15AfnDARQLZN-wMPfk6Fdg6crAvsBFB1Ez0gJtmYMcRo
 *   WB4 Knowledge:   19u1BqX6yKBDqzm1xsRH5S_FRA8MQKRzmegcHvim6ns8
 *   WB5 TaxInvoices: Auto-created by setupV2Schema() and saved in Company_Config
 *   Drive Root:      13FQKKzrVDlgBBJNCrS24X2N3l2BNdG5G (PCT_Technician_Files)
 *
 * FIRST-TIME UPGRADE:
 *   1. Paste this Code.gs into Google Apps Script (bound or standalone under Manager account)
 *   2. Run function `setupV2Schema()` once from the Apps Script editor
 *   3. Deploy -> New deployment (or Manage deployments -> Edit -> New version) -> Web App
 *      Execute as: Me (thada.konklang96@gmail.com) | Who has access: Anyone
 * ============================================================================
 */

const WB_IDS = {
  CATALOG:   '1yekgpddfvcl0l1aSYTrRvU_iEwktS8C5ka-w87hFneI',
  INVENTORY: '1z-4PJbWGgiffqCafRkF9vahrPIRPpA-udJBMnGO8fJ0',
  JOBS:      '15AfnDARQLZN-wMPfk6Fdg6crAvsBFB1Ez0gJtmYMcRo',
  KNOWLEDGE: '19u1BqX6yKBDqzm1xsRH5S_FRA8MQKRzmegcHvim6ns8'
};

const DEFAULT_DRIVE_ROOT_ID = '13FQKKzrVDlgBBJNCrS24X2N3l2BNdG5G';
const DEFAULT_MANAGER_EMAIL = 'thada.konklang96@gmail.com';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days persistent signed token (never evicted like CacheService!)

/* ============================================================
 * ONE-CLICK V2 MIGRATION & SCHEMA SETUP (SAFE / IDEMPOTENT)
 * ============================================================ */
function setupV2Schema() {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const wb4 = SpreadsheetApp.openById(WB_IDS.KNOWLEDGE);

  // 1. WB2: Add Item_Name_EN, WH_Unit_Cost, Van_Unit_Cost to Warehouse_Stock
  ensureHeaders_(wb2.getSheetByName('Warehouse_Stock'), ['Item_Name_EN', 'WH_Unit_Cost', 'Van_Unit_Cost']);
  ensureHeaders_(wb2.getSheetByName('Stock_Ledger'), ['Unit_Cost_Snapshot', 'Total_Cost']);

  // 2. WB3: Upgrade ADMIN01 -> MANAGER & add Password_Updated_At
  const shUsers = wb3.getSheetByName('Users_Auth');
  ensureHeaders_(shUsers, ['Password_Updated_At']);
  const uData = shUsers.getDataRange().getValues();
  const uHdr = uData[0];
  const iUid = uHdr.indexOf('User_ID');
  const iRole = uHdr.indexOf('Role');
  for (let r = 1; r < uData.length; r++) {
    if (String(uData[r][iUid] || '').trim().toUpperCase() === 'ADMIN01') {
      shUsers.getRange(r + 1, iRole + 1).setValue('MANAGER');
    }
  }

  // 3. WB3: Fix COMPANY_TAX_ID scientific notation & ensure v2 config keys
  const cfg = getConfigMap_();
  setConfigKey_('COMPANY_TAX_ID', "'0105568165636", 'เลขประจำตัวผู้เสียภาษี 13 หลัก (ข้อความ)');
  if (!cfg.ORDER_PREFIX) setConfigKey_('ORDER_PREFIX', 'ASTH', 'คำนำหน้าเลข Order ที่บังคับ');
  if (!cfg.ORDER_LENGTH) setConfigKey_('ORDER_LENGTH', '18', 'จำนวนหลักเลข Order ที่บังคับ');
  if (!cfg.MANAGER_DRIVE_EMAIL) setConfigKey_('MANAGER_DRIVE_EMAIL', DEFAULT_MANAGER_EMAIL, 'อีเมล Google Drive ของ Manager');
  if (!cfg.DRIVE_ROOT_FOLDER_ID) setConfigKey_('DRIVE_ROOT_FOLDER_ID', DEFAULT_DRIVE_ROOT_ID, 'ID โฟลเดอร์ Google Drive หลัก');

  // 4. WB3: Add cost & risk/survey columns + Private_Feedback tab
  ensureHeaders_(wb3.getSheetByName('Job_Items'), ['Unit_Cost_Snapshot', 'Line_Cost']);
  ensureHeaders_(wb3.getSheetByName('Digital_Forms'), ['Custom_Risk_Note', 'Survey_Photo_URL', 'WM_Wire_Plug', 'WM_Water_System', 'WM_Inlet_Pipe', 'WM_Drain_Pipe']);
  if (!wb3.getSheetByName('Private_Feedback')) {
    const pf = wb3.insertSheet('Private_Feedback');
    pf.appendRow(['Feedback_ID', 'SO_Number', 'Service_Date', 'Plate_No', 'Category', 'Lang', 'Answers_JSON', 'Private_Note', 'Signature_URL', 'Source', 'Submitted_At']);
  }

  // 5. WB4: Ensure Product_Specs tab exists & auto-seed 15 Xiaomi Thailand models if empty
  let ps = wb4.getSheetByName('Product_Specs');
  if (!ps) {
    ps = wb4.insertSheet('Product_Specs');
    ps.appendRow(['Model_ID', 'Category', 'Model_Code', 'Name_TH', 'Name_EN', 'Name_ZH', 'Main_Dims', 'Sub_Dims', 'W_mm', 'D_mm', 'H_mm', 'Sub_W_mm', 'Sub_D_mm', 'Sub_H_mm', 'VESA', 'Weight', 'Clearance_TH', 'Clearance_EN', 'Clearance_ZH', 'Image_URL', 'Ref_URL', 'Keywords']);
  }
  if (ps.getLastRow() < 2) {
    const seedSpecs = [
      ['spec-ac-pro-eco-1hp','ac','Mijia AC Pro Eco 1.0-1.5HP','แอร์ Mijia Pro Eco Inverter 9,000-12,000 BTU','Mijia AC Pro Eco Inverter 1.0-1.5HP','米家空调 Pro Eco 变频 1.0-1.5匹','IDU: 840 × 200 × 311 มม.','ODU: 860 × 331 × 551 มม.',840,200,311,860,331,551,'','IDU ~9.5 / ODU ~24-28 กก.','เว้นเพดาน ≥15ซม. ข้าง ≥15ซม. หน้า ODU ≥50ซม. | เบรกเกอร์ 15-20A','Top ≥15cm, sides ≥15cm, ODU front ≥50cm','顶距≥15cm 侧距≥15cm 外机前≥50cm','','https://www.mi.com/th/smart-home/','ac,pro eco,9000,12000'],
      ['spec-ac-eco-compact','ac','Mijia AC Eco Compact','แอร์ Mijia Eco Inverter รุ่นกะทัดรัด 9,000 BTU','Mijia AC Eco Compact','米家空调 Eco 标准款','IDU: 795 × 205 × 295 มม.','ODU: 804 × 331 × 551 มม.',795,205,295,804,331,551,'','IDU ~8.5 / ODU ~23 กก.','เว้นเพดาน ≥15ซม. เหมาะกับผนังแคบ <80ซม.','Ceiling ≥15cm, narrow wall <80cm','顶距≥15cm 适合窄墙面','','https://www.mi.com/th/smart-home/','ac,eco,compact,795'],
      ['spec-ac-gentleair-24k','ac','Mijia AC GentleAir 7.0kW','แอร์ Mijia GentleAir 18,000-24,000 BTU','Mijia AC GentleAir 7.0kW','米家柔风空调 GentleAir 7.0kW','IDU: 920 × 224 × 328 มม.','ODU: 943 × 396 × 670 มม.',920,224,328,943,396,670,'','IDU ~12 / ODU ~38 กก.','ใช้ขาแขวน ODU ใหญ่ 50-60ซม. | เบรกเกอร์ 20-32A','Heavy ODU bracket 50-60cm | Breaker 20-32A','需大外机支架50-60cm 空开20-32A','','https://www.mi.com/th/smart-home/','ac,gentleair,18000,24000'],
      ['spec-fridge-cross-510l','fridge','Mijia Refrigerator Cross Door 510L','ตู้เย็น Mijia 4 ประตู Cross Door 510L','Mijia Refrigerator Cross Door 510L','米家十字四门冰箱 510L','852 × 600 × 1,912 มม.','กล่อง: 910 × 655 × 1,995 มม.',852,600,1912,0,0,0,'','สุทธิ ~85 กก.','ประตูบ้าน/ลิฟต์ ≥68ซม. | เว้นข้าง ≥5ซม. หลัง ≥5-10ซม. ตั้งทิ้ง 4-6 ชม.ก่อนเสียบปลั๊ก','Doorway ≥68cm | Sides ≥5cm, back ≥5-10cm | Wait 4-6h','门宽≥68cm 两侧≥5cm 背≥5-10cm 静置4-6h','','https://www.mi.com/th/smart-home/','fridge,510l,cross door'],
      ['spec-fridge-sbs-635l','fridge','Mijia Refrigerator Side-by-Side 635L','ตู้เย็น Mijia Side-by-Side 635L','Mijia Refrigerator Side-by-Side 635L','米家对开门冰箱 635L','910 × 715 × 1,770 มม.','เปิดประตู 120°: 1,378 × 1,150 มม.',910,715,1770,0,0,0,'','สุทธิ ~92 กก.','ประตูทางเข้า ≥75ซม. | พื้นที่เปิดประตู 120° กว้าง ≥138ซม. ลึก ≥115ซม.','Doorway ≥75cm | 120° swing needs 138×115cm','门宽≥75cm 120°开门需138×115cm','','https://www.mi.com/th/smart-home/','fridge,635l,side by side'],
      ['spec-fridge-pro-560l','fridge','Mijia Refrigerator Pro Cross Door 560L','ตู้เย็น Mijia Pro Cross Door 560L','Mijia Refrigerator Pro Cross Door 560L','米家 Pro 十字四门冰箱 560L','911 × 600 × 1,912 มม.','บิวท์อินลึก 60 ซม.',911,600,1912,0,0,0,'','สุทธิ ~96 กก.','ทางเข้า ≥68ซม. | ปรับขาตั้งหน้าให้แน่นได้ระดับ','Entry ≥68cm | Level front feet firmly','入户≥68cm 调平前脚','','https://www.mi.com/th/smart-home/','fridge,560l,pro'],
      ['spec-washer-9kg','washer','Mijia Washer Dryer 9kg','เครื่องซักอบฝาหน้า Mijia 9 กก.','Mijia Front Load Washer Dryer 9kg','米家滚筒洗烘一体机 9kg','598 × 535 × 850 มม.','กล่อง: 650 × 570 × 890 มม. | ท่อน้ำทิ้ง OD 26 มม.',598,535,850,0,0,0,'','สุทธิ ~62 กก.','ถอดน็อตล็อกถัง 4 ตัว! เว้นข้าง ≥2ซม. หลัง ≥10ซม. หน้า ≥55ซม.','Remove 4 transit bolts! Sides ≥2cm, back ≥10cm','拆4颗运输螺栓 两侧≥2cm 后≥10cm','','https://www.mi.com/th/smart-home/','washer,9kg,598,535'],
      ['spec-washer-10.5kg','washer','Mijia Washer Dryer 10.5kg','เครื่องซักอบฝาหน้า Mijia 10.5 กก.','Mijia Front Load Washer Dryer 10.5kg','米家滚筒洗烘一体机 10.5kg','598 × 570 × 850 มม.','รวมฝาและท่อด้านหลัง ~630-650 มม.',598,570,850,0,0,0,'','สุทธิ ~68 กก.','ถอดน็อต 4 ตัว | ช่องใต้เคาน์เตอร์ ก≥64 ล≥65 ส≥87ซม. | น้ำทิ้งสูง 60-90ซม.','Remove 4 bolts | Niche 64×65×87cm | Drain 60-90cm','拆4颗螺栓 预留64×65×87cm 上排水60-90cm','','https://www.mi.com/th/smart-home/','washer,10.5kg,598,570'],
      ['spec-tv-32','tv','Xiaomi TV A 32"','ทีวี Xiaomi TV A 32 นิ้ว','Xiaomi TV A 32"','小米电视 A 32英寸','ไม่รวมขา: 719 × 72 × 421 มม.','รวมขา: 719 × 160 × 467 มม. | VESA 100×100',719,72,421,0,0,0,'100 × 100 มม.','~3.6 กก.','VESA 100×100 มม. | ตรวจแนวสายไฟในผนังก่อนเจาะ','VESA 100×100 mm','VESA 100×100mm','','https://www.mi.com/th/smart-home/','tv,32,vesa,100'],
      ['spec-tv-43','tv','Xiaomi TV 43"','ทีวี Xiaomi 43 นิ้ว (A / A Pro / Mini LED)','Xiaomi TV 43"','小米电视 43英寸','ไม่รวมขา: 957 × 66-81 × 560 มม.','รวมขา: 957 × 197 × 609 มม. | VESA 200×200',957,72,560,0,0,0,'200 × 200 มม.','~6.5 กก.','VESA 200×200 มม. | ความสูงกลางจอแนะนำ 105-115 ซม.','VESA 200×200 mm | Center height 105-115cm','VESA 200×200mm 中心离地105-115cm','','https://www.mi.com/th/smart-home/','tv,43,vesa,200'],
      ['spec-tv-55','tv','Xiaomi TV A Pro 55"','ทีวี Xiaomi TV A Pro 55 นิ้ว (4K QLED)','Xiaomi TV A Pro 55"','小米电视 A Pro 55英寸','ไม่รวมขา: 1,226 × 76-82 × 711-715 มม.','รวมขา: 1,226 × 312 × 770 มม. | VESA 200×200 / 300×300',1226,80,715,0,0,0,'200×200 / 300×300 มม.','~11 กก.','VESA 200×200 ถึง 300×300 | เช็กความยาวน็อต | ยก 2 คน','VESA 200×200 / 300×300 mm | 2-person lift','VESA 200/300mm 需双人搬运','','https://www.mi.com/th/smart-home/','tv,55,vesa,300'],
      ['spec-tv-65','tv','Xiaomi TV S Mini LED 65"','ทีวี Xiaomi S Mini LED / A Pro 65 นิ้ว','Xiaomi TV S Mini LED 65"','小米电视 S Mini LED 65英寸','ไม่รวมขา: 1,445 × 66 × 833 มม.','รวมขา: 1,445 × 312 × 901 มม. | VESA 400×400',1445,66,833,0,0,0,'400 × 400 มม.','~19 กก.','⚠️ VESA 400×400 มม. ห้ามแขวนผนังยิปซั่มเปล่า ยก 2 คนขึ้นไป','⚠️ VESA 400×400 mm | Solid wall required | 2+ person lift','⚠️ VESA 400×400mm 必须承重墙 双人以上安装','','https://www.mi.com/th/smart-home/','tv,65,mini led,400'],
      ['spec-vac-x20plus','vacuum','Xiaomi Robot Vacuum X20+','หุ่นยนต์ดูดฝุ่น Xiaomi X20+ (Omni Station)','Xiaomi Robot Vacuum X20+','小米扫拖机器人 X20+','หุ่นยนต์: Ø350 × ส 97 มม.','แท่น Omni: 340 × 427 × 586 มม.',350,350,97,340,427,586,'','หุ่น ~3.7 / แท่น ~8.5 กก.','เว้นข้างแท่น ≥50ซม. หน้า ≥150ซม. บน ≥85ซม. | Wi-Fi 2.4GHz','Sides ≥50cm, front ≥150cm, top ≥85cm | Wi-Fi 2.4GHz','两侧≥50cm 前≥150cm 顶≥85cm 2.4G Wi-Fi','','https://www.mi.com/th/smart-home/','vacuum,robot,x20+'],
      ['spec-vac-x20','vacuum','Xiaomi Robot Vacuum X20','หุ่นยนต์ดูดฝุ่น Xiaomi X20','Xiaomi Robot Vacuum X20','小米扫拖机器人 X20','หุ่นยนต์: Ø350 × ส 103.5 มม.','แท่นซักม็อบ: 402 × 428 × 420 มม.',350,350,104,402,428,420,'','หุ่น ~3.8 กก.','ใต้โซฟา ≥11ซม. | ข้างแท่น ≥50ซม. หน้า ≥150ซม.','Under furniture ≥11cm | Sides ≥50cm, front ≥150cm','家具底≥11cm 两侧≥50cm 前≥150cm','','https://www.mi.com/th/smart-home/','vacuum,robot,x20'],
      ['spec-vac-mop2-ultra','vacuum','Mi Robot Vacuum-Mop 2 Ultra','หุ่นยนต์ดูดฝุ่น Mi Robot Vacuum-Mop 2 Ultra','Mi Robot Vacuum-Mop 2 Ultra','米家扫拖机器人 2 Ultra','หุ่นยนต์: 353 × 350 × 98.8 มม.','แท่นเก็บฝุ่น: 285 × 397 × 468 มม.',353,350,99,285,397,468,'','หุ่น ~4.1 กก.','เว้นข้าง ≥50ซม. หน้า ≥150ซม. หลีกเลี่ยงแดดส่องตรงแท่น','Sides ≥50cm, front ≥150cm, avoid direct sunlight','两侧≥50cm 前≥150cm 避免阳光直射','','https://www.mi.com/th/smart-home/','vacuum,mop 2 ultra,5 pro']
    ];
    ps.getRange(2, 1, seedSpecs.length, seedSpecs[0].length).setValues(seedSpecs);
  }

  // 6. WB5: Create Separate Tax Invoice Spreadsheet if not yet created
  if (!cfg.TAX_INVOICE_SHEET_ID) {
    const wb5 = SpreadsheetApp.create('PCT Technician — ใบกำกับภาษีและใบเสร็จรับเงิน (WB5 Tax Invoices)');
    const shDocs = wb5.getSheets()[0];
    shDocs.setName('Documents_INV_RE');
    shDocs.appendRow(['Doc_No', 'Doc_Type', 'Doc_Date', 'Source_Job_ID', 'SO_Number', 'Customer_Name', 'Customer_Tax_ID', 'Branch_Code', 'Customer_Address', 'Customer_Phone', 'Items_JSON', 'Subtotal', 'Discount_Amount', 'Before_VAT', 'VAT_Rate', 'VAT_Amount', 'Grand_Total', 'Baht_Text', 'Payment_Status', 'Payment_Method', 'Transfer_Date', 'Note', 'Issued_By', 'Issued_At', 'Void_Reason', 'Voided_By', 'Voided_At']);
    const shLines = wb5.insertSheet('Tax_Invoice_Lines');
    shLines.appendRow(['Doc_No', 'Line_No', 'Code', 'Item_Name', 'Qty', 'Unit', 'Unit_Price', 'Discount', 'Line_Total']);
    setConfigKey_('TAX_INVOICE_SHEET_ID', wb5.getId(), 'Workbook 5: ไฟล์ Google Sheet ใบกำกับภาษีแยกต่างหาก');
    setConfigKey_('TAX_INVOICE_SHEET_URL', wb5.getUrl(), 'ลิงก์เปิด Workbook 5 ใบกำกับภาษี');
    Logger.log('Created WB5 Tax Invoices Sheet: ' + wb5.getUrl());
  }

  Logger.log('PCT v2.0 Schema Setup Completed Successfully!');
}

/* ============================================================
 * HTTP ENTRY POINTS (+ GUARANTEED PNG PROXY FOR FEISHU AUTO-PASTER)
 * ============================================================ */
function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  if (params.fileId && (params.action === 'feishuMedia' || params.action === 'feishuPng')) {
    return jsonOut_(handleFeishuMediaGet_(params.fileId));
  }
  return jsonOut_({ ok: true, service: 'PCT v3.5 API', version: '3.5.0', time: new Date().toISOString() });
}

function handleFeishuMediaGet_(rawFileId) {
  var fileId = String(rawFileId || '').trim();
  if (!fileId) return { ok: false, error: 'Missing fileId' };
  try {
    var file = DriveApp.getFileById(fileId);
    var blob = file.getBlob();
    var mime = String(blob.getContentType() || 'application/octet-stream').toLowerCase();
    if (mime.indexOf('image/') === 0) {
      // Convert ANY image (including WebP/HEIC/JPEG) to standard PNG so Windows .NET Clipboard.SetImage never fails!
      var pngBlob = mime === 'image/png' ? blob : blob.getAs('image/png');
      var pngBytes = pngBlob.getBytes();
      return {
        ok: true,
        isVideo: false,
        name: file.getName().replace(/\.[a-z0-9]+$/i, '') + '.png',
        mimeType: 'image/png',
        base64: Utilities.base64Encode(pngBytes)
      };
    }
    var bytes = blob.getBytes();
    if (bytes.length > 22 * 1024 * 1024) {
      return { ok: false, error: 'Video larger than 22MB' };
    }
    return {
      ok: true,
      isVideo: mime.indexOf('video/') === 0,
      name: file.getName(),
      mimeType: mime,
      base64: Utilities.base64Encode(bytes)
    };
  } catch (err) {
    return { ok: false, error: 'Drive media error: ' + String(err) };
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = String(body.action || '').trim();
    const token = String(body.token || '').trim();
    const payload = body.payload || {};

    // Public endpoints (no auth required)
    if (action === 'login') return jsonOut_(handleLogin_(payload));
    if (action === 'getKnowledgeBase') return jsonOut_(handleGetKnowledgeBase_());
    if (action === 'submitPublicSurvey') return jsonOut_(handleSubmitPrivateFeedback_(payload, 'ONLINE_QR'));

    // Authenticated endpoints
    const sess = verifyToken_(token);
    if (!sess) return jsonOut_({ ok: false, error: 'UNAUTHORIZED: กรุณาเข้าสู่ระบบใหม่' });

    // Lock-free media upload (scales smoothly to 50+ concurrent technicians!)
    if (action === 'uploadJobMedia') return jsonOut_(handleUploadJobMedia_(sess, payload));

    // Read endpoints (Lock-Free)
    switch (action) {
      case 'bootstrap':           return jsonOut_(handleBootstrap_(sess));
      case 'getMyVanStock':       return jsonOut_(handleGetMyVanStock_(payload));
      case 'getTransfers':        return jsonOut_(handleGetTransfers_(payload));
      case 'getMyJobs':           return jsonOut_(handleGetMyJobs_(sess, payload));
      case 'getMyDrafts':         return jsonOut_(handleGetMyDrafts_(sess, payload));
      case 'getAdminDashboard':   requireAdmin_(sess); return jsonOut_(handleGetAdminDashboard_());
      case 'getDocuments':        requireAdmin_(sess); return jsonOut_(handleGetDocuments_());
      case 'getInventoryMatrix':  requireAdmin_(sess); return jsonOut_(handleGetInventoryMatrix_());
      case 'getStockLedger':      requireAdmin_(sess); return jsonOut_(handleGetStockLedger_(payload));
      case 'getAudits':           requireAdmin_(sess); return jsonOut_(handleGetAudits_());
      case 'getDriveHealth':      requireAdmin_(sess); return jsonOut_(handleGetDriveHealth_());
      case 'listDriveMediaDates': requireAdmin_(sess); return jsonOut_(handleListDriveMediaDates_());
      case 'getCostAnalytics':    requireAdmin_(sess); return jsonOut_(handleGetCostAnalytics_(payload));
      case 'fetchDriveFileBase64': requireAdmin_(sess); return jsonOut_(handleFetchDriveFileBase64_(payload));
      case 'getCatalogAdmin':     requireAdmin_(sess); return jsonOut_(handleGetCatalogAdmin_());
    }

    // Write endpoints (Short Script Lock for consistency)
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) {
      return jsonOut_({ ok: false, error: 'LOCK_BUSY: ระบบกำลังบันทึกข้อมูลจำนวนมาก กรุณารอสักครู่' });
    }
    try {
      switch (action) {
        case 'savePreInstallDraft':    return jsonOut_(handleSavePreInstallDraft_(sess, payload));
        case 'submitPrivateFeedback':  return jsonOut_(handleSubmitPrivateFeedback_(payload, 'DEVICE_LOCKED'));
        case 'submitJob':              return jsonOut_(handleSubmitJob_(sess, payload));
        case 'verifyAndEditJob':       return jsonOut_(handleVerifyAndEditJob_(sess, payload));
        case 'requestTransfer':        return jsonOut_(handleRequestTransfer_(sess, payload));
        case 'confirmTransferReceipt': return jsonOut_(handleConfirmTransferReceipt_(sess, payload));

        // Admin + Manager Actions (QA inspection, pre-invoice customer prep, issue doc, catalog pricing, per-van sheets)
        case 'saveJobCustomerDraft':   requireAdmin_(sess); return jsonOut_(handleSaveJobCustomerDraft_(sess, payload));
        case 'reviewJob':              requireAdmin_(sess); return jsonOut_(handleReviewJob_(sess, payload));
        case 'issueDocument':          requireAdmin_(sess); return jsonOut_(handleIssueDocument_(sess, payload));
        case 'saveCatalogItem':        requireAdmin_(sess); return jsonOut_(handleSaveCatalogItem_(sess, payload));
        case 'syncVanStockSheets':     requireAdmin_(sess); return jsonOut_(handleSyncVanStockSheets_(sess, payload));
        case 'importVanSheetAudit':    requireAdmin_(sess); return jsonOut_(handleImportVanSheetAudit_(sess, payload));

        // MANAGER-ONLY ACTIONS (ADMIN01 / MANAGER — Strict Edit & System Control)
        case 'restoreVoidJob':         requireManager_(sess); return jsonOut_(handleRestoreVoidJob_(sess, payload));
        case 'adminCreateJob':         requireManager_(sess); return jsonOut_(handleAdminCreateJob_(sess, payload));
        case 'regenerateEditCode':     requireManager_(sess); return jsonOut_(handleRegenerateEditCode_(sess, payload));
        case 'updateDocumentCustomer': requireManager_(sess); return jsonOut_(handleUpdateDocumentCustomer_(sess, payload));
        case 'voidDocument':           requireManager_(sess); return jsonOut_(handleVoidDocument_(sess, payload));
        case 'createWarehouseSku':     requireManager_(sess); return jsonOut_(handleCreateWarehouseSku_(sess, payload));
        case 'stockInPO':              requireManager_(sess); return jsonOut_(handleStockInPO_(sess, payload));
        case 'updateVehicleCap':       requireManager_(sess); return jsonOut_(handleUpdateVehicleCap_(sess, payload));
        case 'approveTransfer':        requireManager_(sess); return jsonOut_(handleApproveTransfer_(sess, payload));
        case 'submitStockAudit':       requireManager_(sess); return jsonOut_(handleSubmitStockAudit_(sess, payload));
        case 'saveVehicle':            requireManager_(sess); return jsonOut_(handleSaveVehicle_(sess, payload));
        case 'cleanupDailyMedia':      requireManager_(sess); return jsonOut_(handleCleanupDailyMedia_(sess, payload));
        case 'cleanupApprovedDailyMedia': requireManager_(sess); return jsonOut_(handleCleanupApprovedDailyMedia_(sess, payload));
        case 'saveUser':               requireManager_(sess); return jsonOut_(handleSaveUser_(sess, payload));
        case 'updateCompanyConfig':    requireManager_(sess); return jsonOut_(handleUpdateCompanyConfig_(sess, payload));

        default:
          return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
      }
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/* ============================================================
 * AUTH & 3-TIER RBAC (MANAGER = ADMIN01 > ADMIN > TECHNICIAN)
 * ============================================================ */
function sha256Hex_(str) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(str), Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}

function normalizeUserRole_(uid, rawRole) {
  const u = String(uid || '').trim().toUpperCase();
  const r = String(rawRole || '').trim().toUpperCase();
  if (u === 'ADMIN01' || r === 'MANAGER' || r === 'ผู้จัดการ') return 'MANAGER';
  if (r === 'ADMIN') return 'ADMIN';
  return 'TECHNICIAN';
}

function requireAdmin_(sess) {
  const r = normalizeUserRole_(sess.userId, sess.role);
  if (r !== 'MANAGER' && r !== 'ADMIN') throw new Error('FORBIDDEN: ต้องใช้สิทธิ์ ADMIN หรือ MANAGER');
}

function requireManager_(sess) {
  const r = normalizeUserRole_(sess.userId, sess.role);
  if (r !== 'MANAGER') throw new Error('FORBIDDEN: MANAGER_ONLY — เฉพาะ Manager (ADMIN01) เท่านั้นที่ทำรายการนี้ได้');
}

function getSigningSecret_() {
  const props = PropertiesService.getScriptProperties();
  let sec = props.getProperty('PCT_SIGN_SECRET');
  if (!sec) {
    sec = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('PCT_SIGN_SECRET', sec);
  }
  return sec;
}

function hmacSign_(dataStr) {
  const bytes = Utilities.computeHmacSha256Signature(String(dataStr), getSigningSecret_(), Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function createSignedToken_(sessObj) {
  const payload = {
    u: sessObj.userId,
    n: sessObj.fullName,
    r: sessObj.role,
    p: sessObj.defaultPlate || '',
    exp: Date.now() + SESSION_TTL_MS
  };
  const b64 = Utilities.base64EncodeWebSafe(Utilities.newBlob(JSON.stringify(payload), 'application/json').getBytes()).replace(/=+$/, '');
  return 'PCT2.' + b64 + '.' + hmacSign_(b64);
}

function handleLogin_(payload) {
  const uid = String(payload.userId || '').trim().toUpperCase();
  const pin = String(payload.pin || '').trim();
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const rows = sheetToObjects_(wb3.getSheetByName('Users_Auth'));
  const user = rows.find(u => String(u.User_ID || '').trim().toUpperCase() === uid);
  if (!user || String(user.Active || '').trim() === 'ไม่') {
    return { ok: false, error: 'ไม่พบรหัสพนักงานหรือบัญชีถูกปิดใช้งาน' };
  }
  const stored = String(user.PIN_Hash || '').trim();
  const match = (stored === pin) || (stored.toLowerCase() === sha256Hex_(pin)) || (stored.toLowerCase() === sha256Hex_(uid + ':' + pin));
  if (!match) return { ok: false, error: 'รหัสผ่าน / PIN ไม่ถูกต้อง' };

  const role = normalizeUserRole_(uid, user.Role);
  const sessBase = { userId: uid, fullName: user.Full_Name, role, defaultPlate: user.Default_Plate || '' };
  const token = createSignedToken_(sessBase);
  const sess = Object.assign({}, sessBase, { token });
  try { CacheService.getScriptCache().put('SESS_' + token, JSON.stringify(sess), 21600); } catch (e) {}
  appendAudit_(sess, 'LOGIN', 'USER', uid, { role });
  return { ok: true, session: sess };
}

function isUserActiveCached_(uid) {
  const cache = CacheService.getScriptCache();
  const key = 'UACT_' + uid;
  const cached = cache.get(key);
  if (cached !== null) return cached === '1';
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const rows = sheetToObjects_(wb3.getSheetByName('Users_Auth'));
  const user = rows.find(u => String(u.User_ID || '').trim().toUpperCase() === uid);
  const active = Boolean(user && String(user.Active || '').trim() !== 'ไม่');
  try { cache.put(key, active ? '1' : '0', 300); } catch (e) {}
  return active;
}

function verifyToken_(token) {
  if (!token) return null;
  // 1. Stateless 30-day signed token (never evicted by Google CacheService!)
  if (token.indexOf('PCT2.') === 0) {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const b64 = parts[1], sig = parts[2];
    if (hmacSign_(b64) !== sig) return null;
    try {
      const jsonStr = Utilities.newBlob(Utilities.base64DecodeWebSafe(b64)).getDataAsString('UTF-8');
      const data = JSON.parse(jsonStr);
      if (!data.u || !data.exp || Date.now() > Number(data.exp)) return null;
      if (!isUserActiveCached_(String(data.u).toUpperCase())) return null;
      return { userId: data.u, fullName: data.n || data.u, role: normalizeUserRole_(data.u, data.r), defaultPlate: data.p || '', token };
    } catch (e) {
      return null;
    }
  }
  // 2. Legacy CacheService token fallback
  const raw = CacheService.getScriptCache().get('SESS_' + token);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function handleSaveUser_(sess, payload) {
  const uid = String(payload.userId || '').trim().toUpperCase();
  const fullName = String(payload.fullName || '').trim();
  const pin = String(payload.pin || '').trim();
  if (!uid || !fullName) return { ok: false, error: 'กรุณากรอก User ID และชื่อ-สกุล' };

  const role = uid === 'ADMIN01' ? 'MANAGER' : normalizeUserRole_(uid, payload.role);
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const sh = wb3.getSheetByName('Users_Auth');
  ensureHeaders_(sh, ['Password_Updated_At']);
  const data = sh.getDataRange().getValues();
  const hdr = data[0];
  const col = name => hdr.indexOf(name) + 1;
  const nowStr = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');

  let foundRow = -1;
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0] || '').trim().toUpperCase() === uid) { foundRow = r + 1; break; }
  }

  if (foundRow > 0) {
    sh.getRange(foundRow, col('Full_Name')).setValue(fullName);
    sh.getRange(foundRow, col('Role')).setValue(role);
    sh.getRange(foundRow, col('Default_Plate')).setValue(payload.defaultPlate || '');
    sh.getRange(foundRow, col('Active')).setValue(payload.active || 'ใช่');
    if (pin) {
      sh.getRange(foundRow, col('PIN_Hash')).setValue(sha256Hex_(pin));
      sh.getRange(foundRow, col('Note')).setValue('Updated by ' + sess.userId);
      if (col('Password_Updated_At') > 0) sh.getRange(foundRow, col('Password_Updated_At')).setValue(nowStr);
    }
  } else {
    if (!pin) return { ok: false, error: 'กรุณากำหนดรหัสผ่าน / PIN สำหรับผู้ใช้ใหม่' };
    sh.appendRow([uid, fullName, role, sha256Hex_(pin), payload.defaultPlate || '', payload.active || 'ใช่', 'Created by ' + sess.userId, nowStr]);
  }
  appendAudit_(sess, 'SAVE_USER', 'USER', uid, { role, passwordChanged: Boolean(pin) });
  return { ok: true, userId: uid, role };
}

/* ============================================================
 * BOOTSTRAP & CONFIG
 * ============================================================ */
function handleBootstrap_(sess) {
  const cfg = getConfigMap_();
  const wb1 = SpreadsheetApp.openById(WB_IDS.CATALOG);
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);

  const catRows = sheetToObjects_(wb1.getSheetByName('ราคาและประวัติ'));
  const catalog = catRows.filter(r => String(r['เปิดใช้'] || '').trim() !== 'ไม่' && r['รหัสรายการ']).map(r => ({
    id: String(r['รหัสรายการ']),
    category: String(r['หมวด'] || 'air').toLowerCase(),
    nameTh: String(r['ชื่อไทย'] || ''),
    nameEn: String(r['ชื่ออังกฤษ'] || ''),
    nameZh: String(r['ชื่อจีน'] || ''),
    price: Number(r['ราคา THB'] || 0),
    unit: String(r['หน่วย'] || 'ชิ้น'),
    pricingMode: String(r['วิธีคิด'] || 'fixed'),
    stockSku: String(r['รหัสสต็อก (Consum)'] || '').trim()
  }));

  const pkgRows = sheetToObjects_(wb1.getSheetByName('แพ็กเกจและประวัติ'));
  const packages = pkgRows.filter(r => r['รหัสแพ็กเกจ']).map(r => ({
    id: String(r['รหัสแพ็กเกจ']),
    category: String(r['หมวด'] || 'air').toLowerCase(),
    name: String(r['รายการมาตรฐาน'] || ''),
    includedQty: Number(r['จำนวนที่รวม'] || 0),
    unit: String(r['หน่วย'] || '')
  }));

  const vehicles = sheetToObjects_(wb2.getSheetByName('Vehicles')).filter(v => v.Plate_No);
  let users = [];
  if (normalizeUserRole_(sess.userId, sess.role) !== 'TECHNICIAN') {
    users = sheetToObjects_(wb3.getSheetByName('Users_Auth')).filter(u => u.User_ID).map(u => ({
      userId: String(u.User_ID),
      fullName: String(u.Full_Name || ''),
      role: normalizeUserRole_(u.User_ID, u.Role),
      defaultPlate: String(u.Default_Plate || ''),
      active: String(u.Active || 'ใช่')
    }));
  }

  return {
    ok: true,
    company: {
      nameTh: cfg.COMPANY_NAME_TH || '',
      nameEn: cfg.COMPANY_NAME_EN || '',
      taxId: String(cfg.COMPANY_TAX_ID || '0105568165636').replace(/^'/, ''),
      branch: cfg.COMPANY_BRANCH || 'สำนักงานใหญ่',
      address: cfg.COMPANY_ADDRESS || '',
      phone: cfg.COMPANY_PHONE || '-',
      site: cfg.SITE_NAME || 'Bangna 邦纳',
      bankName: cfg.BANK_NAME || '',
      bankAccountNo: cfg.BANK_ACCOUNT_NO || '',
      bankAccountName: cfg.BANK_ACCOUNT_NAME || '',
      vatRate: Number(cfg.DEFAULT_VAT_RATE || 7),
      orderPrefix: cfg.ORDER_PREFIX || 'ASTH',
      orderLength: Number(cfg.ORDER_LENGTH || 18),
      managerDriveEmail: cfg.MANAGER_DRIVE_EMAIL || DEFAULT_MANAGER_EMAIL,
      taxInvoiceSheetId: cfg.TAX_INVOICE_SHEET_ID || '',
      taxInvoiceSheetUrl: cfg.TAX_INVOICE_SHEET_URL || (cfg.TAX_INVOICE_SHEET_ID ? 'https://docs.google.com/spreadsheets/d/' + cfg.TAX_INVOICE_SHEET_ID + '/edit' : '')
    },
    catalog,
    packages,
    vehicles,
    users
  };
}

function handleUpdateCompanyConfig_(sess, payload) {
  Object.keys(payload || {}).forEach(k => setConfigKey_(k, payload[k]));
  appendAudit_(sess, 'UPDATE_CONFIG', 'CONFIG', 'Company_Config', { keys: Object.keys(payload || {}) });
  return { ok: true };
}

/* ============================================================
 * LOCK-FREE PER-FILE MEDIA UPLOAD TO MANAGER GOOGLE DRIVE
 * Structure: PCT_Technician_Files / YYYY-MM / DD-MM-YYYY / SO_<order>
 * ============================================================ */
function getOrCreateJobFolder_(soNumber, serviceDate, existingFolderId) {
  if (existingFolderId) {
    try { return DriveApp.getFolderById(existingFolderId); } catch (e) {}
  }
  const cfg = getConfigMap_();
  const rootId = cfg.DRIVE_ROOT_FOLDER_ID || DEFAULT_DRIVE_ROOT_ID;
  const root = DriveApp.getFolderById(rootId);
  const d = String(serviceDate || Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd')).slice(0, 10);
  const parts = d.split('-');
  const ymName = parts.length === 3 ? (parts[0] + '-' + parts[1]) : Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM');
  const dmyName = parts.length === 3 ? (parts[2] + '-' + parts[1] + '-' + parts[0]) : Utilities.formatDate(new Date(), 'Asia/Bangkok', 'dd-MM-yyyy');

  const ymFolder = getOrCreateSubFolder_(root, ymName);
  const dayFolder = getOrCreateSubFolder_(ymFolder, dmyName);
  return getOrCreateSubFolder_(dayFolder, 'SO_' + String(soNumber || 'DRAFT').replace(/[^\w-]/g, ''));
}

function handleUploadJobMedia_(sess, payload) {
  const dataUrl = String(payload.dataUrl || '');
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return { ok: false, error: 'Invalid base64 dataUrl' };
  const mime = m[1];
  const bytes = Utilities.base64Decode(m[2]);
  const folder = getOrCreateJobFolder_(payload.soNumber, payload.serviceDate, payload.folderId);
  try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (_) {}
  const fileName = String(payload.fileName || ((payload.tag || 'MEDIA') + '.jpg'));
  const blob = Utilities.newBlob(bytes, mime, fileName);
  const file = folder.createFile(blob);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (_) {}
  const fid = file.getId();
  const isImg = String(mime).indexOf('image/') === 0;
  const publicUrl = isImg ? ('https://lh3.googleusercontent.com/d/' + fid) : ('https://drive.google.com/file/d/' + fid + '/view');
  return {
    ok: true,
    fileId: fid,
    url: publicUrl,
    driveUrl: file.getUrl(),
    folderId: folder.getId(),
    folderUrl: folder.getUrl()
  };
}

/* ============================================================
 * ORDER VALIDATION, PRE-SAVE DRAFT, PRIVATE FEEDBACK & SUBMIT JOB
 * ============================================================ */
function validateOrderServer_(rawSo) {
  const cfg = getConfigMap_();
  const prefixes = String(cfg.ORDER_PREFIX || 'ASTH').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  const len = Number(cfg.ORDER_LENGTH || 18);
  const clean = String(rawSo || '').replace(/\s+/g, '').toUpperCase();
  const matched = prefixes.find(p => clean.startsWith(p));
  if (!matched || clean.length !== len || !/^\d+$/.test(clean.slice(matched.length))) {
    throw new Error('INVALID_ORDER: เลข Order ต้องขึ้นต้นด้วย ' + prefixes.join('/') + ' และครบ ' + len + ' หลักเท่านั้น');
  }
  return clean;
}

function handleSavePreInstallDraft_(sess, payload) {
  const so = validateOrderServer_(payload.soNumber);
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const shH = wb3.getSheetByName('Jobs_Header');
  const shF = wb3.getSheetByName('Digital_Forms');
  ensureHeaders_(shF, ['Custom_Risk_Note', 'Survey_Photo_URL']);

  const nowIso = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
  const jobId = payload.jobId || nextSeq_('SEQ_JOB', 'JOB');
  const rows = shH.getDataRange().getValues();
  let existingRow = -1;
  for (let r = 1; r < rows.length; r++) {
    if (String(rows[r][0]) === jobId || (String(rows[r][1]) === so && String(rows[r][23]) === 'PRE_INSTALL')) {
      existingRow = r + 1; break;
    }
  }

  const hdrH = rows[0];
  const rowObj = {
    Job_ID: jobId, SO_Number: so, Service_Date: payload.serviceDate || todayIso_(), Site: 'Bangna 邦纳',
    Category: payload.category || 'air', Tech_ID: sess.userId, Tech_Name: sess.fullName,
    Plate_No: payload.plateNo || sess.defaultPlate || '', Customer_Name: payload.customerName || '',
    Customer_Phone: formatPhoneForSheet_(payload.customerPhone), Drive_Folder_URL: payload.driveFolderUrl || '',
    Review_Status: 'PRE_INSTALL', Created_At: nowIso
  };
  if (existingRow > 0) writeRowByHeader_(shH, existingRow, hdrH, rowObj);
  else appendByHeader_(shH, hdrH, rowObj);

  const photos = payload.riskWaiverImageUrl ? [{ tag: 'RISK_WAIVER_IMG', label: 'Risk Waiver', url: payload.riskWaiverImageUrl }] : [];
  appendByHeader_(shF, shF.getRange(1, 1, 1, shF.getLastColumn()).getValues()[0], {
    Job_ID: jobId, SO_Number: so,
    Risk_Waiver_Enabled: payload.riskWaiverEnabled ? 'ใช่' : 'ไม่',
    Risk_Waiver_JSON: JSON.stringify(payload.riskWaiverData || {}),
    Risk_Waiver_Sig_URL: payload.riskWaiverSigUrl || '',
    Photos_JSON: JSON.stringify(photos),
    Drive_Folder_URL: payload.driveFolderUrl || '',
    Submitted_At: nowIso,
    Custom_Risk_Note: payload.customRiskNote || ''
  });

  return { ok: true, jobId, soNumber: so, status: 'PRE_INSTALL' };
}

function handleGetMyDrafts_(sess, payload) {
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const jobs = sheetToObjects_(wb3.getSheetByName('Jobs_Header')).filter(j => j.Review_Status === 'PRE_INSTALL');
  const forms = sheetToObjects_(wb3.getSheetByName('Digital_Forms'));
  const formMap = {};
  forms.forEach(f => { formMap[f.Job_ID] = f; });
  const plate = payload.plate || '';
  const filtered = jobs.filter(j => !plate || j.Plate_No === plate || normalizeUserRole_(sess.userId, sess.role) !== 'TECHNICIAN');
  return {
    ok: true,
    drafts: filtered.map(j => Object.assign({}, j, { Custom_Risk_Note: (formMap[j.Job_ID] && formMap[j.Job_ID].Custom_Risk_Note) || '' }))
  };
}

function getOrCreateProductSurveySheet_(wb3, category) {
  var cat = String(category || 'air').toLowerCase().replace(/[^a-z0-9_]/g, '') || 'air';
  var valid = { air: 1, washer: 1, fridge: 1, tv: 1, vacuum: 1, oow: 1 };
  if (!valid[cat]) cat = 'air';
  var tabName = 'Survey_' + cat;
  var sh = wb3.getSheetByName(tabName);
  if (!sh) {
    sh = wb3.insertSheet(tabName);
    sh.appendRow([
      'Feedback_ID', 'SO_Number', 'Service_Date', 'Plate_No', 'Category', 'Lang',
      'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9',
      'Private_Note', 'Signature_URL', 'Source', 'Submitted_At'
    ]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function handleSubmitPrivateFeedback_(payload, source) {
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  let sh = wb3.getSheetByName('Private_Feedback');
  if (!sh) {
    sh = wb3.insertSheet('Private_Feedback');
    sh.appendRow(['Feedback_ID', 'SO_Number', 'Service_Date', 'Plate_No', 'Category', 'Lang', 'Answers_JSON', 'Private_Note', 'Signature_URL', 'Source', 'Submitted_At']);
  }
  const fbId = 'FB-' + Date.now().toString(36).toUpperCase();
  const nowIso = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
  const cat = String(payload.category || 'air').toLowerCase();
  const ans = payload.answers || {};
  let sigUrl = '';
  if (payload.signatureDataUrl && String(payload.signatureDataUrl).startsWith('data:')) {
    try {
      const up = handleUploadJobMedia_({}, {
        soNumber: payload.soNumber || 'SURVEY',
        serviceDate: payload.serviceDate || todayIso_(),
        tag: 'SURVEY_SIG', fileName: 'SURVEY_SIG_' + fbId + '.png',
        dataUrl: payload.signatureDataUrl
      });
      if (up.ok) sigUrl = up.url;
    } catch (e) {}
  }
  sh.appendRow([
    fbId, String(payload.soNumber || ''), payload.serviceDate || todayIso_(), payload.plateNo || '',
    cat, payload.lang || 'th', JSON.stringify(ans),
    String(payload.privateNote || ''), sigUrl, source || 'DEVICE_LOCKED', nowIso
  ]);
  try {
    const shCat = getOrCreateProductSurveySheet_(wb3, cat);
    shCat.appendRow([
      fbId, String(payload.soNumber || ''), payload.serviceDate || todayIso_(), payload.plateNo || '',
      cat, payload.lang || 'th',
      ans.q1 || '', ans.q2 || '', ans.q3 || '', ans.q4 || '', ans.q5 || '',
      ans.q6 || '', ans.q7 || '', ans.q8 || '', ans.q9 || '',
      String(payload.privateNote || ''), sigUrl, source || 'DEVICE_LOCKED', nowIso
    ]);
  } catch (e) {}
  return { ok: true, feedbackId: fbId };
}

function handleSubmitJob_(sess, payload) {
  const so = validateOrderServer_(payload.soNumber);
  const wb1 = SpreadsheetApp.openById(WB_IDS.CATALOG);
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);

  const catMap = {};
  sheetToObjects_(wb1.getSheetByName('ราคาและประวัติ')).forEach(r => { if (r['รหัสรายการ']) catMap[String(r['รหัสรายการ'])] = r; });

  const whCostMap = buildVanUnitCostMap_(wb2);
  const items = (payload.items || []).map((sel, i) => {
    const isCustom = sel.isCustom || sel.itemId === 'CUSTOM';
    const c = isCustom ? null : catMap[String(sel.itemId)];
    const qty = Number(sel.qty || 0);
    const unitPrice = isCustom ? Number(sel.customUnitPrice || 0) : (c && String(c['วิธีคิด']) === 'accessory50' ? round2_(Number(sel.accessoryBasePrice || 0) * 0.5) : Number((c && c['ราคา THB']) || 0));
    const itemDiscountPct = Math.min(100, Math.max(0, Number(sel.itemDiscountPct || 0)));
    const grossTotal = round2_(qty * unitPrice);
    const itemDiscountAmt = round2_(grossTotal * (itemDiscountPct / 100));
    const lineTotal = round2_(Math.max(0, grossTotal - itemDiscountAmt));
    const sku = isCustom ? '' : String((c && c['รหัสสต็อก (Consum)']) || '').trim();
    const unitCost = sku ? (whCostMap[sku] || 0) : 0;
    return {
      lineNo: i + 1, itemId: isCustom ? 'CUSTOM' : String(sel.itemId),
      stockSku: sku,
      name: isCustom ? String(sel.customName || 'Custom') : String((c && c['ชื่อไทย']) || sel.itemId),
      qty, unit: isCustom ? String(sel.customUnit || 'ชิ้น') : String((c && c['หน่วย']) || 'ชิ้น'),
      unitPrice, itemDiscountPct, itemDiscountAmt, lineTotal,
      unitCostSnapshot: unitCost, lineCost: round2_(qty * unitCost)
    };
  }).filter(x => x.qty > 0);

  const subtotal = round2_(items.reduce((s, it) => s + it.lineTotal, 0));
  const discount = round2_(Math.min(subtotal, Math.max(0, Number(payload.extraDiscount || 0))));
  const beforeVat = round2_(subtotal - discount);
  const vatRate = Number(getConfigMap_().DEFAULT_VAT_RATE || 7);
  const vatAmt = round2_(beforeVat * (vatRate / 100));
  const grandTotal = round2_(beforeVat + vatAmt);
  const nowIso = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
  const editCode = String(Math.floor(100000 + Math.random() * 900000));

  const shH = wb3.getSheetByName('Jobs_Header');
  const hdrH = shH.getRange(1, 1, 1, shH.getLastColumn()).getValues()[0];
  const jobId = payload.preSavedJobId || nextSeq_('SEQ_JOB', 'JOB');

  // Remove old PRE_INSTALL row if upgrading
  const hData = shH.getDataRange().getValues();
  let upgradeRow = -1;
  for (let r = 1; r < hData.length; r++) {
    if (String(hData[r][0]) === jobId && String(hData[r][23]) === 'PRE_INSTALL') { upgradeRow = r + 1; break; }
  }

  const headObj = {
    Job_ID: jobId, SO_Number: so, Service_Date: payload.serviceDate || todayIso_(), Site: 'Bangna 邦纳',
    Category: payload.category || 'air', Tech_ID: sess.userId, Tech_Name: sess.fullName,
    Plate_No: payload.plateNo || sess.defaultPlate || '', Customer_Name: payload.customerName || '',
    Customer_Phone: formatPhoneForSheet_(payload.customerPhone), Customer_Tax_ID: payload.customerTaxId ? "'" + String(payload.customerTaxId).replace(/^'/, '') : '',
    Customer_Branch: payload.customerBranch || '', Customer_Address: payload.customerAddress || '',
    Subtotal: subtotal, Discount_Amount: discount, Discount_Note: payload.discountNote || '',
    Before_VAT: beforeVat, VAT_Rate: vatRate, VAT_Amount: vatAmt, Grand_Total: grandTotal,
    Payment_Method: payload.paymentMethod || 'TRANSFER',
    Slip_Drive_URL: payload.slipDriveUrl || '', Drive_Folder_URL: payload.driveFolderUrl || '',
    Review_Status: 'PENDING_REVIEW', Created_At: nowIso, Edit_Code: editCode
  };
  if (upgradeRow > 0) writeRowByHeader_(shH, upgradeRow, hdrH, headObj);
  else appendByHeader_(shH, hdrH, headObj);

  const shI = wb3.getSheetByName('Job_Items');
  ensureHeaders_(shI, ['Unit_Cost_Snapshot', 'Line_Cost', 'Item_Discount_Pct', 'Item_Discount_Amt']);
  const hdrI = shI.getRange(1, 1, 1, shI.getLastColumn()).getValues()[0];
  const useConfirmedMaterials = Boolean(payload.materialUsageConfirmed && Array.isArray(payload.actualMaterials));

  items.forEach(it => {
    const deductedDirect = !useConfirmedMaterials && Boolean(it.stockSku);
    appendByHeader_(shI, hdrI, {
      Line_ID: jobId + '-' + String(it.lineNo).padStart(2, '0'),
      Job_ID: jobId, SO_Number: so, Plate_No: headObj.Plate_No, Category: headObj.Category,
      Item_ID: it.itemId, Stock_SKU: it.stockSku, Item_Name: it.name, Qty: it.qty, Unit: it.unit,
      Locked_Unit_Price: it.unitPrice, Line_Discount: it.itemDiscountAmt || 0, Line_Total: it.lineTotal,
      Item_Discount_Pct: it.itemDiscountPct || 0, Item_Discount_Amt: it.itemDiscountAmt || 0,
      Track_Stock: it.stockSku ? 'ใช่' : 'ไม่',
      Stock_Deducted: useConfirmedMaterials ? (it.stockSku ? 'VIA_ACTUAL_USAGE' : 'FALSE') : (deductedDirect ? 'TRUE' : 'FALSE'),
      Created_At: nowIso, Unit_Cost_Snapshot: it.unitCostSnapshot, Line_Cost: it.lineCost
    });
    if (deductedDirect) {
      adjustVanBalance_(wb2, headObj.Plate_No, it.stockSku, 'Total_Job_Used', it.qty, -it.qty, 'JOB_USE', jobId, sess.userId, it.unitCostSnapshot, 'Order ' + so);
    }
  });

  // V3.5: Record post-job confirmed Main Equipment (>=200 THB) & Bulk Roll Materials and deduct ONCE (no double deduction!)
  if (useConfirmedMaterials) {
    const shU = getOrCreateMaterialUsageSheet_(wb3);
    const hdrU = shU.getRange(1, 1, 1, shU.getLastColumn()).getValues()[0];
    const shBal = wb2.getSheetByName('Vehicle_Stock_Balance');
    ensureHeaders_(shBal, ['Free_Pkg_Used', 'Billed_Extra_Used']);
    (payload.actualMaterials || []).forEach((m, idx) => {
      const rawSku = String(m.stockSku || '').trim().toUpperCase();
      const sku = rawSku === 'CM77' ? 'CM11' : rawSku;
      const actualQty = round2_(Number(m.actualQty || 0));
      const billedQty = round2_(Number(m.billedQty || 0));
      const freeQty = round2_(Math.max(0, m.freePkgQty != null ? Number(m.freePkgQty) : (actualQty - billedQty)));
      if (!sku || actualQty <= 0) return;
      const uCost = whCostMap[sku] || 0;
      const totCost = round2_(actualQty * uCost);
      appendByHeader_(shU, hdrU, {
        Usage_ID: jobId + '-MAT-' + String(idx + 1).padStart(2, '0'),
        Job_ID: jobId,
        SO_Number: so,
        Service_Date: headObj.Service_Date,
        Plate_No: headObj.Plate_No,
        Category: headObj.Category,
        Tech_ID: sess.userId,
        Tech_Name: sess.fullName,
        Stock_SKU: sku,
        Item_Name: String(m.itemName || sku),
        Unit: String(m.unit || 'ชิ้น'),
        Free_Package_Qty: freeQty,
        Billed_Extra_Qty: billedQty,
        Actual_Used_Qty: actualQty,
        Unit_Cost_Snapshot: uCost,
        Total_Cost: totCost,
        Confirmed_At: nowIso
      });
      adjustVanBalance_(
        wb2, headObj.Plate_No, sku, 'Total_Job_Used', actualQty, -actualQty,
        'JOB_ACTUAL_USE', jobId, sess.userId, uCost,
        'Order ' + so + ' (ฟรีในเซ็ต ' + freeQty + ' + คิดเงิน ' + billedQty + ')',
        { freeDelta: freeQty, billedDelta: billedQty }
      );
    });
  }
  try { syncSingleVanSheetTab_(wb2, headObj.Plate_No, false); } catch (_) {}

  const shF = wb3.getSheetByName('Digital_Forms');
  ensureHeaders_(shF, ['Custom_Risk_Note', 'Survey_Photo_URL', 'WM_Wire_Plug', 'WM_Water_System', 'WM_Inlet_Pipe', 'WM_Drain_Pipe']);
  const hdrF = shF.getRange(1, 1, 1, shF.getLastColumn()).getValues()[0];
  appendByHeader_(shF, hdrF, {
    Job_ID: jobId, SO_Number: so,
    Statement_Sig_Cust_URL: payload.sigCustUrl || '',
    Statement_Sig_Tech_URL: payload.sigTechUrl || '',
    Risk_Waiver_Enabled: payload.riskWaiverEnabled ? 'ใช่' : 'ไม่',
    Risk_Waiver_JSON: JSON.stringify(payload.riskWaiverData || {}),
    Risk_Waiver_Sig_URL: payload.sigWaiverUrl || '',
    Checklist_JSON: JSON.stringify(payload.checklistData || {}),
    Checklist_Passed: payload.checklistPassed ? 'ใช่' : 'ไม่',
    Survey_Category: payload.surveyCategory || headObj.Category,
    Survey_JSON: '{}', // Kept private in Private_Feedback tab!
    Photos_JSON: JSON.stringify(payload.uploadedPhotos || []),
    Drive_Folder_URL: payload.driveFolderUrl || '',
    Submitted_At: nowIso,
    Custom_Risk_Note: payload.customRiskNote || '',
    Survey_Photo_URL: payload.surveyPhotoUrl || '',
    WM_Wire_Plug: headObj.Category === 'washer' ? (payload.wmWirePlug || 'No') : 'No',
    WM_Water_System: headObj.Category === 'washer' ? (payload.wmWaterSystem || 'No') : 'No',
    WM_Inlet_Pipe: headObj.Category === 'washer' ? (payload.wmInletPipe || 'No') : 'No',
    WM_Drain_Pipe: headObj.Category === 'washer' ? (payload.wmDrainPipe || 'No') : 'No'
  });

  // Sync 9-column Feishu QA Export row
  try { syncFeishuQaExportRow_(wb3, headObj, payload, nowIso); } catch (e) {}

  return { ok: true, jobId, soNumber: so, grandTotal };
}

function handleGetMyJobs_(sess, payload) {
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const isAdm = normalizeUserRole_(sess.userId, sess.role) !== 'TECHNICIAN';
  let jobs = sheetToObjects_(wb3.getSheetByName('Jobs_Header')).filter(j => j.Job_ID);
  if (payload.status) jobs = jobs.filter(j => j.Review_Status === payload.status);
  if (payload.plate) jobs = jobs.filter(j => j.Plate_No === payload.plate);
  if (!isAdm && !payload.plate) jobs = jobs.filter(j => j.Tech_ID === sess.userId);

  const itemsAll = sheetToObjects_(wb3.getSheetByName('Job_Items'));
  const formsAll = sheetToObjects_(wb3.getSheetByName('Digital_Forms'));
  const shUsage = wb3.getSheetByName('Job_Material_Usage');
  const usageAll = shUsage ? sheetToObjects_(shUsage) : [];
  const itemsByJob = {};
  itemsAll.forEach(it => { (itemsByJob[it.Job_ID] = itemsByJob[it.Job_ID] || []).push(it); });
  const usageByJob = {};
  usageAll.forEach(u => { (usageByJob[u.Job_ID] = usageByJob[u.Job_ID] || []).push(u); });
  const formByJob = {};
  formsAll.forEach(f => { formByJob[f.Job_ID] = f; });

  // ONLY load Private_Feedback for ADMIN / MANAGER (NEVER expose to TECHNICIAN!)
  const fbBySo = {};
  if (isAdm) {
    const shFb = wb3.getSheetByName('Private_Feedback');
    if (shFb) {
      sheetToObjects_(shFb).forEach(fb => {
        if (fb.SO_Number) fbBySo[String(fb.SO_Number).trim()] = fb.Private_Note || '';
      });
    }
  }

  jobs.reverse();
  return {
    ok: true,
    jobs: jobs.slice(0, 250).map(j => {
      const f = formByJob[j.Job_ID] || {};
      let parsedPhotos = [];
      try { parsedPhotos = JSON.parse(f.Photos_JSON || '[]'); } catch (_) {}
      const probDesc = String(f.Custom_Risk_Note || '').trim() || 'No';
      const out = Object.assign({}, j, {
        Customer_Phone: normalizePhoneDisplay_(j.Customer_Phone),
        items: itemsByJob[j.Job_ID] || [],
        materialUsage: usageByJob[j.Job_ID] || [],
        forms: f,
        formSummary: {
          problemDescription: probDesc,
          riskWaiverEnabled: f.Risk_Waiver_Enabled || 'ไม่',
          checklistPassed: f.Checklist_Passed || '-',
          photoCount: parsedPhotos.length,
          photoTags: parsedPhotos.map(p => p.tag || p.label).filter(Boolean)
        }
      });
      if (isAdm) out.privateFeedback = fbBySo[String(j.SO_Number).trim()] || '';
      else delete out.Edit_Code; // Keep edit code hidden from technician
      return out;
    })
  };
}

function handleRestoreVoidJob_(sess, payload) {
  const jobId = String(payload.jobId || '');
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const shH = wb3.getSheetByName('Jobs_Header');
  const data = shH.getDataRange().getValues();
  const hdr = data[0];
  const iStatus = hdr.indexOf('Review_Status');
  const iPlate = hdr.indexOf('Plate_No');
  let rowIdx = -1, plate = '';
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === jobId) {
      if (String(data[r][iStatus]) !== 'VOID') return { ok: false, error: 'เคสนี้ไม่ได้อยู่ในสถานะ VOID' };
      rowIdx = r + 1; plate = String(data[r][iPlate]); break;
    }
  }
  if (rowIdx < 0) return { ok: false, error: 'ไม่พบใบงาน ' + jobId };

  shH.getRange(rowIdx, iStatus + 1).setValue('PENDING_REVIEW');
  const whCostMap = buildVanUnitCostMap_(wb2);
  const shUsage = wb3.getSheetByName('Job_Material_Usage');
  const usageRows = shUsage ? sheetToObjects_(shUsage).filter(u => u.Job_ID === jobId && u.Stock_SKU) : [];
  if (usageRows.length > 0) {
    usageRows.forEach(u => {
      const q = Number(u.Actual_Used_Qty || 0);
      const fq = Number(u.Free_Package_Qty || 0);
      const bq = Number(u.Billed_Extra_Qty || 0);
      if (q > 0) adjustVanBalance_(wb2, plate, u.Stock_SKU, 'Total_Job_Used', q, -q, 'RESTORE_JOB', jobId, sess.userId, whCostMap[u.Stock_SKU] || 0, 'Restored by ' + sess.userId, { freeDelta: fq, billedDelta: bq });
    });
  } else {
    sheetToObjects_(wb3.getSheetByName('Job_Items')).filter(it => it.Job_ID === jobId && it.Stock_SKU).forEach(it => {
      const q = Number(it.Qty || 0);
      if (q > 0) adjustVanBalance_(wb2, plate, it.Stock_SKU, 'Total_Job_Used', q, -q, 'RESTORE_JOB', jobId, sess.userId, whCostMap[it.Stock_SKU] || 0, 'Restored by ' + sess.userId);
    });
  }
  try { syncSingleVanSheetTab_(wb2, plate, false); } catch (_) {}
  appendAudit_(sess, 'RESTORE_JOB', 'JOB', jobId, { plate });
  return { ok: true, jobId };
}

function handleAdminCreateJob_(sess, payload) {
  return handleSubmitJob_(sess, payload);
}

/* ============================================================
 * WB5 SEPARATE TAX INVOICES & RECEIPTS
 * ============================================================ */
function getTaxInvoiceSheet_() {
  const cfg = getConfigMap_();
  if (cfg.TAX_INVOICE_SHEET_ID) {
    try { return SpreadsheetApp.openById(cfg.TAX_INVOICE_SHEET_ID).getSheetByName('Documents_INV_RE'); } catch (e) {}
  }
  return SpreadsheetApp.openById(WB_IDS.JOBS).getSheetByName('Documents_INV_RE');
}

function handleGetDocuments_() {
  const sh = getTaxInvoiceSheet_();
  const docs = sheetToObjects_(sh).filter(d => d.Doc_No).reverse();
  return { ok: true, documents: docs.slice(0, 300) };
}

function handleIssueDocument_(sess, payload) {
  const sh = getTaxInvoiceSheet_();
  const hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const isRe = payload.docType === 'RECEIPT';
  const docNo = nextSeq_(isRe ? 'SEQ_RE' : 'SEQ_INV', isRe ? 'RE' : 'INV');
  const items = payload.items || [];
  const sub = round2_(items.reduce((s, it) => {
    const gross = Number(it.qty || 0) * Number(it.unitPrice || 0);
    const lineDisc = it.discountAmount != null ? Number(it.discountAmount) : Number(it.discount || 0);
    return s + Math.max(0, gross - lineDisc);
  }, 0));
  const disc = round2_(Number(payload.discountAmount || 0));
  const beforeVat = round2_(Math.max(0, sub - disc));
  const vatRate = Number(payload.vatRate || 7);
  const vatAmt = round2_(beforeVat * (vatRate / 100));
  const grand = round2_(beforeVat + vatAmt);
  const nowIso = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");

  const doc = {
    Doc_No: docNo, Doc_Type: payload.docType || 'TAX_INVOICE', Doc_Date: payload.docDate || todayIso_(),
    Source_Job_ID: payload.sourceJobId || '', SO_Number: payload.soNumber || '',
    Customer_Name: payload.customerName || '', Customer_Tax_ID: payload.customerTaxId ? "'" + String(payload.customerTaxId).replace(/^'/, '') : '',
    Branch_Code: payload.branchCode || 'สำนักงานใหญ่', Customer_Address: payload.customerAddress || '',
    Customer_Phone: formatPhoneForSheet_(payload.customerPhone), Items_JSON: JSON.stringify(items),
    Subtotal: sub, Discount_Amount: disc, Before_VAT: beforeVat, VAT_Rate: vatRate, VAT_Amount: vatAmt, Grand_Total: grand,
    Payment_Status: 'ACTIVE', Payment_Method: payload.paymentMethod || 'TRANSFER', Issued_By: sess.userId, Issued_At: nowIso
  };
  appendByHeader_(sh, hdr, doc);

  if (payload.sourceJobId) {
    const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
    const shH = wb3.getSheetByName('Jobs_Header');
    const hData = shH.getDataRange().getValues();
    const hHdr = hData[0];
    for (let r = 1; r < hData.length; r++) {
      if (String(hData[r][0]) === payload.sourceJobId) {
        shH.getRange(r + 1, hHdr.indexOf('Review_Status') + 1).setValue('INVOICED');
        shH.getRange(r + 1, hHdr.indexOf('Linked_Doc_No') + 1).setValue(docNo);
        break;
      }
    }
    try { updateFeishuExportDocNo_(wb3, payload.sourceJobId, docNo, payload.docType); } catch (_) {}
  }
  return { ok: true, doc };
}

function handleVoidDocument_(sess, payload) {
  const sh = getTaxInvoiceSheet_();
  const data = sh.getDataRange().getValues();
  const hdr = data[0];
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === payload.docNo) {
      sh.getRange(r + 1, hdr.indexOf('Payment_Status') + 1).setValue('VOID');
      sh.getRange(r + 1, hdr.indexOf('Void_Reason') + 1).setValue(payload.reason || '');
      sh.getRange(r + 1, hdr.indexOf('Voided_By') + 1).setValue(sess.userId);
      sh.getRange(r + 1, hdr.indexOf('Voided_At') + 1).setValue(new Date().toISOString());
      return { ok: true };
    }
  }
  return { ok: false, error: 'Document not found' };
}

function handleUpdateDocumentCustomer_(sess, payload) {
  const docNo = String(payload.docNo || '').trim();
  if (!docNo) return { ok: false, error: 'Missing docNo' };
  const sh = getTaxInvoiceSheet_();
  const data = sh.getDataRange().getValues();
  const hdr = data[0];
  const col = name => hdr.indexOf(name) + 1;
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === docNo) {
      const rowNum = r + 1;
      const cname = String(payload.customerName || '').trim();
      const cphone = formatPhoneForSheet_(payload.customerPhone);
      const ctax = payload.customerTaxId ? "'" + String(payload.customerTaxId).trim().replace(/^'+/, '') : '';
      const cbranch = String(payload.branchCode || 'สำนักงานใหญ่').trim();
      const caddr = String(payload.customerAddress || '').trim();
      const cnote = payload.note != null ? String(payload.note).trim() : null;

      if (col('Customer_Name') > 0 && cname) sh.getRange(rowNum, col('Customer_Name')).setValue(cname);
      if (col('Customer_Phone') > 0) sh.getRange(rowNum, col('Customer_Phone')).setValue(cphone);
      if (col('Customer_Tax_ID') > 0) sh.getRange(rowNum, col('Customer_Tax_ID')).setValue(ctax);
      if (col('Branch_Code') > 0) sh.getRange(rowNum, col('Branch_Code')).setValue(cbranch);
      if (col('Customer_Address') > 0) sh.getRange(rowNum, col('Customer_Address')).setValue(caddr);
      if (col('Note') > 0 && cnote !== null) sh.getRange(rowNum, col('Note')).setValue(cnote);

      // Sync back to linked job in Jobs_Header if present
      const srcJobId = col('Source_Job_ID') > 0 ? String(data[r][col('Source_Job_ID') - 1] || '').trim() : '';
      if (srcJobId) {
        try {
          const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
          const shH = wb3.getSheetByName('Jobs_Header');
          const hData = shH.getDataRange().getValues();
          const hHdr = hData[0];
          for (let j = 1; j < hData.length; j++) {
            if (String(hData[j][0]) === srcJobId) {
              if (cname && hHdr.indexOf('Customer_Name') >= 0) shH.getRange(j + 1, hHdr.indexOf('Customer_Name') + 1).setValue(cname);
              if (hHdr.indexOf('Customer_Phone') >= 0) shH.getRange(j + 1, hHdr.indexOf('Customer_Phone') + 1).setValue(cphone);
              if (hHdr.indexOf('Customer_Tax_ID') >= 0) shH.getRange(j + 1, hHdr.indexOf('Customer_Tax_ID') + 1).setValue(ctax);
              if (hHdr.indexOf('Customer_Branch') >= 0) shH.getRange(j + 1, hHdr.indexOf('Customer_Branch') + 1).setValue(cbranch);
              if (hHdr.indexOf('Customer_Address') >= 0) shH.getRange(j + 1, hHdr.indexOf('Customer_Address') + 1).setValue(caddr);
              break;
            }
          }
        } catch (_) {}
      }

      appendAudit_(sess, 'UPDATE_DOC_CUSTOMER', 'DOCUMENT', docNo, { customerName: cname, hasAddress: Boolean(caddr) });
      return { ok: true, docNo };
    }
  }
  return { ok: false, error: 'Document not found' };
}

/* ============================================================
 * CREATE NEW SKU IN CENTRAL WAREHOUSE (Admin #2)
 * ============================================================ */
function handleCreateWarehouseSku_(sess, payload) {
  const sku = String(payload.sku || '').trim().toUpperCase();
  const nameTh = String(payload.nameTh || '').trim();
  if (!sku || !nameTh) return { ok: false, error: 'SKU และชื่อสินค้าไทยห้ามว่าง' };

  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const shWh = wb2.getSheetByName('Warehouse_Stock');
  ensureHeaders_(shWh, ['Item_Name_EN', 'WH_Unit_Cost', 'Van_Unit_Cost']);
  const whRows = sheetToObjects_(shWh);
  if (whRows.some(w => String(w.Stock_SKU || '').trim().toUpperCase() === sku)) {
    return { ok: false, error: 'รหัส SKU ' + sku + ' มีอยู่ในคลังแล้ว' };
  }

  const conv = Math.max(0.001, Number(payload.conversionFactor || 1));
  const whCost = Number(payload.whUnitCost || 0);
  const vanCost = round2_(whCost / conv);
  const openQty = Number(payload.openingQty || 0);
  const minQty = Number(payload.minReorderQty || 10);
  const cap = Number(payload.defaultMaxCap || 10);
  const vanUnit = payload.vanUnit || payload.unit || 'ชิ้น';
  const nowStr = todayIso_();

  const whHdr = shWh.getRange(1, 1, 1, shWh.getLastColumn()).getValues()[0];
  appendByHeader_(shWh, whHdr, {
    Stock_SKU: sku, Item_Name_TH: nameTh, Item_Name_EN: payload.nameEn || '', Item_Name_ZH: payload.nameZh || '',
    Unit: payload.unit || 'ชิ้น', Conversion_Factor: conv, Van_Unit: vanUnit,
    WH_On_Hand: openQty, Min_Reorder_Qty: minQty, Status: openQty <= minQty ? 'ใกล้หมด' : 'ปกติ',
    Last_Updated: nowStr, WH_Unit_Cost: whCost, Van_Unit_Cost: vanCost
  });

  // Add to every active vehicle in Vehicle_Cap_Config & Vehicle_Stock_Balance
  const vehicles = sheetToObjects_(wb2.getSheetByName('Vehicles')).filter(v => v.Plate_No);
  const shCap = wb2.getSheetByName('Vehicle_Cap_Config');
  const shBal = wb2.getSheetByName('Vehicle_Stock_Balance');
  vehicles.forEach(v => {
    shCap.appendRow([v.Plate_No, sku, nameTh, vanUnit, 0, cap, nowStr, sess.userId]);
    shBal.appendRow([v.Plate_No, sku, nameTh, vanUnit, 0, 0, 0, 0, 0, 0, cap, cap, 'ปกติ']);
    try { syncSingleVanSheetTab_(wb2, v.Plate_No, false); } catch (_) {}
  });

  if (openQty > 0) {
    appendLedger_(wb2, 'WH-BANGNA', sku, nameTh, payload.unit || 'ชิ้น', 'NEW_SKU_OPEN', openQty, 'NEW-' + sku, sess.userId, whCost, 'สร้าง SKU ใหม่');
  }

  // Optionally link to WB1 Master Catalog for customer pricing
  if (payload.linkToCatalog) {
    const wb1 = SpreadsheetApp.openById(WB_IDS.CATALOG);
    const shCat = wb1.getSheetByName('ราคาและประวัติ');
    const itemId = (payload.catalogCategory || 'air') + '-' + sku.toLowerCase();
    shCat.appendRow([
      itemId, '2.0', nowStr, 'เผยแพร่', 'ใช่', payload.catalogCategory || 'air',
      nameTh, payload.nameEn || nameTh, payload.nameZh || nameTh,
      Number(payload.sellingPrice || 0), vanUnit, 'fixed', 'exclusive', 'Admin Created', '', '',
      'Created via Admin v2', sess.userId, 'New SKU', nowStr, sku, 'ใช่', cap, minQty
    ]);
  }

  appendAudit_(sess, 'CREATE_SKU', 'SKU', sku, { nameTh, whCost, vanCost, linkToCatalog: Boolean(payload.linkToCatalog) });
  return { ok: true, sku, vanCost };
}

/* ============================================================
 * MANAGER GOOGLE DRIVE HEALTH & APPROVED-ONLY END-OF-DAY WIPE (Admin #5)
 * ============================================================ */
function handleGetDriveHealth_() {
  const cfg = getConfigMap_();
  const rootId = cfg.DRIVE_ROOT_FOLDER_ID || DEFAULT_DRIVE_ROOT_ID;
  const folder = DriveApp.getFolderById(rootId);
  let ownerEmail = '';
  try { ownerEmail = folder.getOwner() ? folder.getOwner().getEmail() : Session.getEffectiveUser().getEmail(); } catch (e) { ownerEmail = Session.getEffectiveUser().getEmail(); }
  return {
    ok: true,
    folderId: folder.getId(),
    folderName: folder.getName(),
    folderUrl: folder.getUrl(),
    ownerEmail: ownerEmail,
    expectedManagerEmail: cfg.MANAGER_DRIVE_EMAIL || DEFAULT_MANAGER_EMAIL
  };
}

function handleListDriveMediaDates_() {
  const cfg = getConfigMap_();
  const root = DriveApp.getFolderById(cfg.DRIVE_ROOT_FOLDER_ID || DEFAULT_DRIVE_ROOT_ID);
  const dates = [];
  const ymIter = root.getFolders();
  while (ymIter.hasNext()) {
    const ymF = ymIter.next();
    const dayIter = ymF.getFolders();
    while (dayIter.hasNext()) {
      const dayF = dayIter.next();
      let fileCount = 0, videoCount = 0, totalBytes = 0;
      const soIter = dayF.getFolders();
      while (soIter.hasNext()) {
        const fi = soIter.next().getFiles();
        while (fi.hasNext()) {
          const f = fi.next();
          fileCount++;
          if (String(f.getMimeType()).indexOf('video/') === 0) videoCount++;
          totalBytes += f.getSize();
        }
      }
      if (fileCount > 0) {
        dates.push({ folderId: dayF.getId(), dateLabel: dayF.getName(), fileCount, videoCount, sizeMB: round2_(totalBytes / (1024 * 1024)) });
      }
    }
  }
  dates.sort((a, b) => String(b.dateLabel).localeCompare(String(a.dateLabel)));
  return { ok: true, dates };
}

function handleCleanupApprovedDailyMedia_(sess, payload) {
  const rawDate = String(payload.date || todayIso_()).trim();
  const dmyTarget = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? (rawDate.slice(8, 10) + '-' + rawDate.slice(5, 7) + '-' + rawDate.slice(0, 4)) : rawDate;
  const isoTarget = /^\d{2}-\d{2}-\d{4}$/.test(rawDate) ? (rawDate.slice(6, 10) + '-' + rawDate.slice(3, 5) + '-' + rawDate.slice(0, 2)) : rawDate;

  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const jobs = sheetToObjects_(wb3.getSheetByName('Jobs_Header'));
  const approvedSet = {};
  let skippedPending = 0;
  jobs.forEach(j => {
    const jd = String(j.Service_Date || '').slice(0, 10);
    if (jd === isoTarget || jd === dmyTarget) {
      if (j.Review_Status === 'APPROVED' || j.Review_Status === 'INVOICED') {
        approvedSet['SO_' + String(j.SO_Number).replace(/[^\w-]/g, '')] = true;
      } else if (j.Review_Status === 'PENDING_REVIEW') {
        skippedPending++;
      }
    }
  });

  const cfg = getConfigMap_();
  const root = DriveApp.getFolderById(cfg.DRIVE_ROOT_FOLDER_ID || DEFAULT_DRIVE_ROOT_ID);
  let deletedJobs = 0, deletedFiles = 0, freedBytes = 0;
  const ymIter = root.getFolders();
  while (ymIter.hasNext()) {
    const dayIter = ymIter.next().getFoldersByName(dmyTarget);
    while (dayIter.hasNext()) {
      const dayF = dayIter.next();
      const soIter = dayF.getFolders();
      while (soIter.hasNext()) {
        const soF = soIter.next();
        if (!approvedSet[soF.getName()]) continue;
        const fi = soF.getFiles();
        let touched = false;
        while (fi.hasNext()) {
          const f = fi.next();
          freedBytes += f.getSize();
          f.setTrashed(true);
          deletedFiles++;
          touched = true;
        }
        if (touched) deletedJobs++;
      }
    }
  }
  appendAudit_(sess, 'WIPE_APPROVED_MEDIA', 'DRIVE', dmyTarget, { deletedJobs, deletedFiles, skippedPending });
  return { ok: true, deletedJobs, deletedFiles, freedMB: round2_(freedBytes / (1024 * 1024)), skippedPending };
}

/* ============================================================
 * TEAM / VEHICLE COST & SPARE PARTS ANALYTICS (Admin #6)
 * 100% Automatic: Actual Qty Used * (WH_Unit_Cost / Conversion_Factor)
 * ============================================================ */
function handleGetCostAnalytics_(payload) {
  const mode = String(payload.mode || 'MONTH');
  const periodA = String(payload.periodA || todayIso_().slice(0, 7));
  const periodB = String(payload.periodB || '');

  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const wh = sheetToObjects_(wb2.getSheetByName('Warehouse_Stock')).filter(w => w.Stock_SKU);
  const vanCostMap = buildVanUnitCostMap_(wb2);

  const jobs = sheetToObjects_(wb3.getSheetByName('Jobs_Header')).filter(j => j.Job_ID && j.Review_Status !== 'VOID' && j.Review_Status !== 'PRE_INSTALL');
  const jobMap = {};
  jobs.forEach(j => { jobMap[j.Job_ID] = j; });
  const shUsage = wb3.getSheetByName('Job_Material_Usage');
  const usageRows = shUsage ? sheetToObjects_(shUsage).filter(u => u.Stock_SKU && jobMap[u.Job_ID]) : [];
  const jobsWithUsage = {};
  usageRows.forEach(u => { jobsWithUsage[u.Job_ID] = true; });
  // Combine v3.5 actual material usage (free set + billed) with legacy pre-v3.5 Job_Items
  const items = [
    ...usageRows.map(u => ({
      Job_ID: u.Job_ID,
      Stock_SKU: u.Stock_SKU,
      Item_Name: u.Item_Name,
      Unit: u.Unit,
      Qty: Number(u.Actual_Used_Qty || 0),
      Unit_Cost_Snapshot: Number(u.Unit_Cost_Snapshot || 0),
      Line_Cost: Number(u.Total_Cost || 0)
    })),
    ...sheetToObjects_(wb3.getSheetByName('Job_Items')).filter(it => it.Stock_SKU && jobMap[it.Job_ID] && !jobsWithUsage[it.Job_ID] && it.Stock_Deducted !== 'VIA_ACTUAL_USAGE')
  ];

  function inPeriod(dateVal, p) {
    const d = normalizeDateStr_(dateVal);
    if (!p) return true;
    if (/^\d{4}-\d{2}$/.test(p)) return d.indexOf(p) === 0;
    const qm = p.match(/^(\d{4})-Q([1-4])$/);
    if (qm) {
      const m = Number(d.slice(5, 7));
      const q = Number(qm[2]);
      return d.indexOf(qm[1]) === 0 && m >= (q - 1) * 3 + 1 && m <= q * 3;
    }
    return true;
  }

  function calcPeriod(p) {
    const veh = {}, parts = {};
    wh.forEach(w => { parts[w.Stock_SKU] = { sku: w.Stock_SKU, name: w.Item_Name_TH, unit: w.Van_Unit || w.Unit, qty: 0, totalCost: 0 }; });
    let totalCost = 0, totalQty = 0;
    const jobCounted = {};
    jobs.filter(j => inPeriod(j.Service_Date, p)).forEach(j => {
      jobCounted[j.Job_ID] = true;
      const pl = j.Plate_No || 'UNKNOWN';
      if (!veh[pl]) veh[pl] = { plate: pl, jobs: 0, qty: 0, totalCost: 0 };
      veh[pl].jobs++;
    });
    items.forEach(it => {
      if (!jobCounted[it.Job_ID]) return;
      const j = jobMap[it.Job_ID];
      const pl = j.Plate_No || 'UNKNOWN';
      const sku = String(it.Stock_SKU).trim();
      const q = Number(it.Qty || 0);
      const uCost = Number(it.Unit_Cost_Snapshot || vanCostMap[sku] || 0);
      const lineC = round2_(Number(it.Line_Cost || (q * uCost)));
      if (!veh[pl]) veh[pl] = { plate: pl, jobs: 0, qty: 0, totalCost: 0 };
      veh[pl].qty = round2_(veh[pl].qty + q);
      veh[pl].totalCost = round2_(veh[pl].totalCost + lineC);
      totalQty = round2_(totalQty + q);
      totalCost = round2_(totalCost + lineC);
      if (!parts[sku]) parts[sku] = { sku, name: it.Item_Name || sku, unit: it.Unit || '', qty: 0, totalCost: 0 };
      parts[sku].qty = round2_(parts[sku].qty + q);
      parts[sku].totalCost = round2_(parts[sku].totalCost + lineC);
    });
    return { veh, parts: Object.keys(parts).map(k => parts[k]), totalCost, totalJobs: Object.keys(jobCounted).length, totalQty };
  }

  const a = calcPeriod(periodA);
  const b = periodB ? calcPeriod(periodB) : null;
  const vehicles = Object.keys(a.veh).map(pl => {
    const v = a.veh[pl];
    const prev = b && b.veh[pl] ? b.veh[pl].totalCost : null;
    const diff = prev != null ? round2_(v.totalCost - prev) : null;
    const pct = (prev && prev > 0) ? round2_((diff / prev) * 100) : null;
    return { plate: pl, jobs: v.jobs, qty: v.qty, totalCost: v.totalCost, avgPerJob: v.jobs ? round2_(v.totalCost / v.jobs) : 0, prevCost: prev, diff, pct };
  }).sort((x, y) => y.totalCost - x.totalCost);

  const topParts = a.parts.slice().sort((x, y) => y.qty - x.qty || y.totalCost - x.totalCost).slice(0, 15);
  const leastParts = a.parts.slice().sort((x, y) => x.qty - y.qty || x.totalCost - y.totalCost).slice(0, 15);

  return {
    ok: true,
    periodLabel: periodB ? (periodA + ' vs ' + periodB) : periodA,
    summary: {
      totalCost: a.totalCost, prevTotalCost: b ? b.totalCost : null,
      totalJobs: a.totalJobs, totalQty: a.totalQty,
      avgPerVehicle: vehicles.length ? round2_(a.totalCost / vehicles.length) : 0,
      topPart: topParts[0] || null
    },
    vehicles, topParts, leastParts
  };
}

/* ============================================================
 * KNOWLEDGE BASE (+ XIAOMI PRODUCT SPECS FROM WB4)
 * ============================================================ */
function handleGetKnowledgeBase_() {
  const wb4 = SpreadsheetApp.openById(WB_IDS.KNOWLEDGE);
  const prodMap = { 'Error_แอร์': 'ac', 'Error_เครื่องซักผ้า': 'washer', 'Error_ตู้เย็น': 'fridge', 'Error_ทีวี': 'tv', 'Error_เครื่องดูดฝุ่น': 'vacuum' };
  const errors = [];
  Object.keys(prodMap).forEach(tab => {
    const sh = wb4.getSheetByName(tab);
    if (!sh) return;
    sheetToObjects_(sh).forEach(r => {
      if (!r['รหัส Error']) return;
      errors.push({
        product: prodMap[tab], code: String(r['รหัส Error']), meaning: String(r['ความหมาย / อาการ'] || ''),
        severity: String(r['ระดับความรุนแรง'] || 'standard'), rootCause: String(r['สาเหตุที่เป็นไปได้'] || ''),
        steps: String(r['ขั้นตอนตรวจสอบและแก้ไข'] || ''), keywords: String(r['คำค้นหาเพิ่มเติม'] || '')
      });
    });
  });

  const qaMap = { 'ข้อมูล_QA_แอร์': 'ac', 'ข้อมูล_QA_เครื่องซักผ้า': 'washer', 'ข้อมูล_QA_ตู้เย็น': 'fridge' };
  const articles = [];
  Object.keys(qaMap).forEach(tab => {
    const sh = wb4.getSheetByName(tab);
    if (!sh) return;
    sheetToObjects_(sh).forEach(r => {
      if (!r['หัวข้อ / คำถาม']) return;
      articles.push({ product: qaMap[tab], type: String(r['ประเภท'] || 'ข้อมูลทั่วไป'), title: String(r['หัวข้อ / คำถาม']), content: String(r['รายละเอียด / คำตอบ'] || '') });
    });
  });

  const productSpecs = [];
  const shSpecs = wb4.getSheetByName('Product_Specs');
  if (shSpecs) {
    sheetToObjects_(shSpecs).forEach(r => {
      if (!r.Model_Code) return;
      productSpecs.push({
        id: r.Model_ID || r.Model_Code, category: String(r.Category || 'ac').toLowerCase(),
        modelCode: r.Model_Code, nameTh: r.Name_TH, nameEn: r.Name_EN, nameZh: r.Name_ZH,
        mainDims: r.Main_Dims, subDims: r.Sub_Dims, w: Number(r.W_mm || 0), d: Number(r.D_mm || 0), h: Number(r.H_mm || 0),
        subW: Number(r.Sub_W_mm || 0), subD: Number(r.Sub_D_mm || 0), subH: Number(r.Sub_H_mm || 0),
        vesa: r.VESA || '', weight: r.Weight || '', clearanceTh: r.Clearance_TH || '', clearanceEn: r.Clearance_EN || '',
        clearanceZh: r.Clearance_ZH || '', imageUrl: r.Image_URL || '', refUrl: r.Ref_URL || 'https://www.mi.com/th/smart-home/', keywords: r.Keywords || ''
      });
    });
  }
  return { ok: true, errors, articles, productSpecs, updatedAt: new Date().toISOString() };
}

/* ============================================================
 * INVENTORY, TRANSFERS, STOCK-IN, AUDIT & STANDARD ENDPOINTS
 * ============================================================ */
function handleGetMyVanStock_(payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const all = sheetToObjects_(wb2.getSheetByName('Vehicle_Stock_Balance')).filter(r => r.Plate_No === payload.plate);
  return { ok: true, stock: all };
}

function handleGetInventoryMatrix_() {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  return {
    ok: true,
    warehouse: sheetToObjects_(wb2.getSheetByName('Warehouse_Stock')).filter(w => w.Stock_SKU),
    vanBalances: sheetToObjects_(wb2.getSheetByName('Vehicle_Stock_Balance')).filter(r => r.Plate_No && r.Stock_SKU)
  };
}

function handleStockInPO_(sess, payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const shWh = wb2.getSheetByName('Warehouse_Stock');
  ensureHeaders_(shWh, ['Item_Name_EN', 'WH_Unit_Cost', 'Van_Unit_Cost']);
  const shPo = wb2.getSheetByName('Stock_In_PO');
  const poNo = nextSeq_('SEQ_PO', 'PO');
  const data = shWh.getDataRange().getValues();
  const hdr = data[0];
  const iSku = hdr.indexOf('Stock_SKU'), iQty = hdr.indexOf('WH_On_Hand'), iConv = hdr.indexOf('Conversion_Factor');
  const iWhCost = hdr.indexOf('WH_Unit_Cost'), iVanCost = hdr.indexOf('Van_Unit_Cost'), iName = hdr.indexOf('Item_Name_TH'), iUnit = hdr.indexOf('Unit');

  (payload.items || []).forEach(it => {
    for (let r = 1; r < data.length; r++) {
      if (String(data[r][iSku]).trim() === String(it.sku).trim()) {
        const newQty = round2_(Number(data[r][iQty] || 0) + Number(it.qty || 0));
        const conv = Math.max(0.001, Number(data[r][iConv] || 1));
        shWh.getRange(r + 1, iQty + 1).setValue(newQty);
        if (Number(it.unitCost) > 0) {
          shWh.getRange(r + 1, iWhCost + 1).setValue(Number(it.unitCost));
          shWh.getRange(r + 1, iVanCost + 1).setValue(round2_(Number(it.unitCost) / conv));
        }
        shPo.appendRow([poNo, payload.date || todayIso_(), payload.supplier || '', it.sku, data[r][iName], it.qty, data[r][iUnit], it.unitCost || 0, round2_(it.qty * (it.unitCost || 0)), '', sess.userId, new Date().toISOString()]);
        appendLedger_(wb2, 'WH-BANGNA', it.sku, data[r][iName], data[r][iUnit], 'STOCK_IN_PO', it.qty, poNo, sess.userId, it.unitCost || 0, payload.supplier || '');
        break;
      }
    }
  });
  return { ok: true, poNo };
}

function handleGetAdminDashboard_() {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const jobs = sheetToObjects_(wb3.getSheetByName('Jobs_Header')).filter(j => j.Job_ID);
  const ym = todayIso_().slice(0, 7);
  const pendingReviewJobs = jobs.filter(j => j.Review_Status === 'PENDING_REVIEW').length;
  const monthRevenue = round2_(jobs.filter(j => j.Review_Status !== 'VOID' && normalizeDateStr_(j.Service_Date).indexOf(ym) === 0).reduce((s, j) => s + Number(j.Grand_Total || 0), 0));
  const tfs = sheetToObjects_(wb2.getSheetByName('Stock_Transfer_TF'));
  const wh = sheetToObjects_(wb2.getSheetByName('Warehouse_Stock')).filter(w => w.Stock_SKU);
  const lowStock = wh.filter(w => Number(w.WH_On_Hand || 0) <= Number(w.Min_Reorder_Qty || 0));
  const docs = sheetToObjects_(getTaxInvoiceSheet_()).filter(d => d.Doc_No && d.Payment_Status !== 'VOID');

  return {
    ok: true,
    kpis: { pendingReviewJobs, pendingTransfers: tfs.filter(t => t.Status === 'PENDING').length, monthRevenue, lowStockCount: lowStock.length, issuedDocsCount: docs.length },
    recentJobs: jobs.slice(-10).reverse(),
    lowStock: lowStock.slice(0, 12)
  };
}

function handleReviewJob_(sess, payload) {
  if (payload.status === 'VOID') requireManager_(sess);
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const shH = wb3.getSheetByName('Jobs_Header');
  const data = shH.getDataRange().getValues();
  const hdr = data[0];
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === payload.jobId) {
      const oldStatus = String(data[r][hdr.indexOf('Review_Status')]);
      const plate = String(data[r][hdr.indexOf('Plate_No')]);
      shH.getRange(r + 1, hdr.indexOf('Review_Status') + 1).setValue(payload.status);
      shH.getRange(r + 1, hdr.indexOf('Reviewed_By') + 1).setValue(sess.userId);
      shH.getRange(r + 1, hdr.indexOf('Reviewed_At') + 1).setValue(new Date().toISOString());
      if (payload.customerName) shH.getRange(r + 1, hdr.indexOf('Customer_Name') + 1).setValue(payload.customerName);
      if (payload.customerPhone != null) shH.getRange(r + 1, hdr.indexOf('Customer_Phone') + 1).setValue(formatPhoneForSheet_(payload.customerPhone));
      if (payload.customerTaxId != null) shH.getRange(r + 1, hdr.indexOf('Customer_Tax_ID') + 1).setValue(payload.customerTaxId ? "'" + String(payload.customerTaxId).replace(/^'/, '') : '');
      if (payload.customerBranch != null) shH.getRange(r + 1, hdr.indexOf('Customer_Branch') + 1).setValue(payload.customerBranch);
      if (payload.customerAddress != null) shH.getRange(r + 1, hdr.indexOf('Customer_Address') + 1).setValue(payload.customerAddress);

      if (payload.status === 'VOID' && oldStatus !== 'VOID') {
        const whCostMap = buildVanUnitCostMap_(wb2);
        const shUsage = wb3.getSheetByName('Job_Material_Usage');
        const usageRows = shUsage ? sheetToObjects_(shUsage).filter(u => u.Job_ID === payload.jobId && u.Stock_SKU) : [];
        if (usageRows.length > 0) {
          usageRows.forEach(u => {
            const q = Number(u.Actual_Used_Qty || 0);
            const fq = Number(u.Free_Package_Qty || 0);
            const bq = Number(u.Billed_Extra_Qty || 0);
            if (q > 0) adjustVanBalance_(wb2, plate, u.Stock_SKU, 'Total_Job_Used', -q, q, 'VOID_RETURN', payload.jobId, sess.userId, whCostMap[itSku_(u)] || 0, payload.reason || 'VOID', { freeDelta: -fq, billedDelta: -bq });
          });
        } else {
          sheetToObjects_(wb3.getSheetByName('Job_Items')).filter(it => it.Job_ID === payload.jobId && it.Stock_SKU).forEach(it => {
            const q = Number(it.Qty || 0);
            if (q > 0) adjustVanBalance_(wb2, plate, it.Stock_SKU, 'Total_Job_Used', -q, q, 'VOID_RETURN', payload.jobId, sess.userId, whCostMap[it.Stock_SKU] || 0, payload.reason || 'VOID');
          });
        }
        try { syncSingleVanSheetTab_(wb2, plate, false); } catch (_) {}
      }
      return { ok: true };
    }
  }
  return { ok: false, error: 'Job not found' };
}

function handleRegenerateEditCode_(sess, payload) {
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const sh = wb3.getSheetByName('Jobs_Header');
  const data = sh.getDataRange().getValues();
  const col = data[0].indexOf('Edit_Code') + 1;
  const code = String(Math.floor(100000 + Math.random() * 900000));
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === payload.jobId) { sh.getRange(r + 1, col).setValue(code); return { ok: true, editCode: code }; }
  }
  return { ok: false, error: 'Job not found' };
}

function handleVerifyAndEditJob_(sess, payload) {
  const isMgr = normalizeUserRole_(sess.userId, sess.role) === 'MANAGER';
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const shH = wb3.getSheetByName('Jobs_Header');
  const data = shH.getDataRange().getValues();
  const hdr = data[0];
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === payload.jobId) {
      if (!isMgr && String(data[r][hdr.indexOf('Edit_Code')]).trim() !== String(payload.editCode || '').trim()) {
        return { ok: false, error: 'รหัสสุ่ม 6 หลักไม่ถูกต้อง' };
      }
      shH.getRange(r + 1, hdr.indexOf('Edit_Code') + 1).setValue(String(Math.floor(100000 + Math.random() * 900000)));
      if (payload.customerName) shH.getRange(r + 1, hdr.indexOf('Customer_Name') + 1).setValue(payload.customerName);
      if (payload.customerPhone != null) shH.getRange(r + 1, hdr.indexOf('Customer_Phone') + 1).setValue(formatPhoneForSheet_(payload.customerPhone));
      if (payload.discountNote != null) shH.getRange(r + 1, hdr.indexOf('Discount_Note') + 1).setValue(payload.discountNote);
      appendAudit_(sess, 'EDIT_JOB', 'JOB', payload.jobId, { itemsCount: (payload.items || []).length });
      return { ok: true };
    }
  }
  return { ok: false, error: 'Job not found' };
}

function handleGetTransfers_(payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  let rows = sheetToObjects_(wb2.getSheetByName('Stock_Transfer_TF')).filter(t => t.TF_No);
  if (payload.plate) rows = rows.filter(t => t.Plate_No === payload.plate);
  return { ok: true, transfers: rows.reverse() };
}

function handleRequestTransfer_(sess, payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const tfNo = nextSeq_('SEQ_TF', 'TF');
  wb2.getSheetByName('Stock_Transfer_TF').appendRow([
    tfNo, todayIso_(), payload.type || 'REQUEST', payload.plate, sess.userId, sess.fullName,
    JSON.stringify(payload.items || []), (payload.items || []).length, 'PENDING', payload.note || '', '', '', '', ''
  ]);
  return { ok: true, tfNo };
}

function handleApproveTransfer_(sess, payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const sh = wb2.getSheetByName('Stock_Transfer_TF');
  const data = sh.getDataRange().getValues();
  const hdr = data[0];
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === payload.tfNo) {
      const prevStatus = String(data[r][hdr.indexOf('Status')] || '');
      const st = payload.decision === 'REJECT' ? 'REJECTED' : (payload.instantReceive ? 'RECEIVED' : 'APPROVED');
      sh.getRange(r + 1, hdr.indexOf('Status') + 1).setValue(st);
      sh.getRange(r + 1, hdr.indexOf('Approved_By') + 1).setValue(sess.userId);
      sh.getRange(r + 1, hdr.indexOf('Approved_At') + 1).setValue(new Date().toISOString());
      if (st === 'RECEIVED' && prevStatus !== 'RECEIVED') {
        if (hdr.indexOf('Received_At') >= 0) sh.getRange(r + 1, hdr.indexOf('Received_At') + 1).setValue(new Date().toISOString());
        applyReceivedTransferToStock_(wb2, data[r], hdr, sess.userId);
      }
      return { ok: true, status: st };
    }
  }
  return { ok: false, error: 'TF not found' };
}

function handleConfirmTransferReceipt_(sess, payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const sh = wb2.getSheetByName('Stock_Transfer_TF');
  const data = sh.getDataRange().getValues();
  const hdr = data[0];
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === payload.tfNo) {
      const prevStatus = String(data[r][hdr.indexOf('Status')] || '');
      sh.getRange(r + 1, hdr.indexOf('Status') + 1).setValue('RECEIVED');
      sh.getRange(r + 1, hdr.indexOf('Received_At') + 1).setValue(new Date().toISOString());
      if (prevStatus !== 'RECEIVED') {
        applyReceivedTransferToStock_(wb2, data[r], hdr, sess.userId);
      }
      return { ok: true };
    }
  }
  return { ok: false, error: 'TF not found' };
}

function applyReceivedTransferToStock_(wb2, rowArr, hdr, actorId) {
  const tfNo = String(rowArr[0] || '');
  const tfType = String(rowArr[hdr.indexOf('Type')] || 'REQUEST').toUpperCase();
  const plate = String(rowArr[hdr.indexOf('Plate_No')] || '');
  let items = [];
  try { items = JSON.parse(rowArr[hdr.indexOf('Items_JSON')] || '[]'); } catch (_) {}
  if (!plate || !items.length) return;

  const shWh = wb2.getSheetByName('Warehouse_Stock');
  const whData = shWh.getDataRange().getValues();
  const whHdr = whData[0];
  const iWhSku = whHdr.indexOf('Stock_SKU'), iWhQty = whHdr.indexOf('WH_On_Hand'), iWhConv = whHdr.indexOf('Conversion_Factor');
  const iWhName = whHdr.indexOf('Item_Name_TH'), iWhUnit = whHdr.indexOf('Unit'), iWhCost = whHdr.indexOf('WH_Unit_Cost');
  const vanCostMap = buildVanUnitCostMap_(wb2);

  items.forEach(it => {
    const sku = String(it.sku || '').trim().toUpperCase();
    const vanQty = round2_(Number(it.qty || 0));
    if (!sku || vanQty <= 0) return;
    if (tfType === 'RETURN') {
      adjustVanBalance_(wb2, plate, sku, 'Total_Return_Out', vanQty, -vanQty, 'TF_RETURN_OUT', tfNo, actorId, vanCostMap[sku] || 0, 'คืนคลัง ' + tfNo);
    } else {
      adjustVanBalance_(wb2, plate, sku, 'Total_Transfer_In', vanQty, vanQty, 'TF_IN', tfNo, actorId, vanCostMap[sku] || 0, 'เบิกขึ้นรถ ' + tfNo);
    }
    for (let r = 1; r < whData.length; r++) {
      if (String(whData[r][iWhSku]).trim().toUpperCase() === sku) {
        const conv = Math.max(0.001, Number(whData[r][iWhConv] || 1));
        const whDelta = round2_((tfType === 'RETURN' ? 1 : -1) * (vanQty / conv));
        const nextWh = round2_(Number(whData[r][iWhQty] || 0) + whDelta);
        shWh.getRange(r + 1, iWhQty + 1).setValue(nextWh);
        appendLedger_(wb2, 'WH-BANGNA', sku, whData[r][iWhName], whData[r][iWhUnit], tfType === 'RETURN' ? 'TF_RETURN_IN' : 'TF_ISSUE_OUT', whDelta, tfNo, actorId, Number(whData[r][iWhCost] || 0), plate);
        break;
      }
    }
  });
  try { syncSingleVanSheetTab_(wb2, plate, false); } catch (_) {}
}

function handleGetStockLedger_(payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  let rows = sheetToObjects_(wb2.getSheetByName('Stock_Ledger')).filter(r => r.Ledger_ID);
  if (payload.location) rows = rows.filter(r => r.Location === payload.location);
  if (payload.sku) rows = rows.filter(r => String(r.Stock_SKU).toUpperCase().indexOf(String(payload.sku).toUpperCase()) >= 0);
  return { ok: true, ledger: rows.reverse().slice(0, 300) };
}

function handleUpdateVehicleCap_(sess, payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const sh = wb2.getSheetByName('Vehicle_Stock_Balance');
  const data = sh.getDataRange().getValues();
  const hdr = data[0];
  const iOpen = hdr.indexOf('Opening_Qty');
  const iMax = hdr.indexOf('Max_Cap');
  const iCur = hdr.indexOf('Current_On_Van');
  const iAvail = hdr.indexOf('Available_To_Request');
  (payload.updates || []).forEach(u => {
    for (let r = 1; r < data.length; r++) {
      if (String(data[r][0]) === payload.plate && String(data[r][1]) === u.sku) {
        const oldOpen = Number(data[r][iOpen] || 0);
        const newOpen = Number(u.openingQty || 0);
        const newMax = Number(u.maxCap || 0);
        const deltaOpen = round2_(newOpen - oldOpen);
        const newCur = round2_(Number(data[r][iCur] || 0) + deltaOpen);
        sh.getRange(r + 1, iOpen + 1).setValue(newOpen);
        sh.getRange(r + 1, iMax + 1).setValue(newMax);
        if (deltaOpen !== 0 && iCur >= 0) sh.getRange(r + 1, iCur + 1).setValue(newCur);
        if (iAvail >= 0) sh.getRange(r + 1, iAvail + 1).setValue(Math.max(0, round2_(newMax - newCur)));
        break;
      }
    }
  });
  try { syncSingleVanSheetTab_(wb2, payload.plate, false); } catch (_) {}
  return { ok: true };
}

function handleSubmitStockAudit_(sess, payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const applied = applyPhysicalCountsToVan_(wb2, payload.plate, payload.counts || [], sess.userId, 'ADMIN_WEB');
  try { syncSingleVanSheetTab_(wb2, payload.plate, true); } catch (_) {}
  return { ok: true, adjustedCount: applied.adjustedCount, totalChecked: applied.totalChecked };
}

function handleGetAudits_() {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  return { ok: true, audits: sheetToObjects_(wb2.getSheetByName('Stock_Audit')).filter(a => a.Audit_ID).reverse() };
}

function handleSaveVehicle_(sess, payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const shV = wb2.getSheetByName('Vehicles');
  const plate = String(payload.plate || '').trim();
  const nextId = 'VEH-' + String(shV.getLastRow()).padStart(2, '0');
  shV.appendRow([nextId, plate, 'Bangna 邦纳', '', '', 'ใช้งาน', 'Added by ' + sess.userId]);
  // Seed default SKU rows in Vehicle_Stock_Balance & create dedicated per-van sheet tab immediately!
  const whRows = sheetToObjects_(wb2.getSheetByName('Warehouse_Stock')).filter(w => w.Stock_SKU);
  const shBal = wb2.getSheetByName('Vehicle_Stock_Balance');
  const existing = sheetToObjects_(shBal).some(b => String(b.Plate_No) === plate);
  if (!existing && whRows.length) {
    whRows.forEach(w => {
      const cap = 20;
      shBal.appendRow([plate, w.Stock_SKU, w.Item_Name_TH, w.Van_Unit || w.Unit || 'ชิ้น', 0, 0, 0, 0, 0, 0, cap, cap, 'ปกติ']);
    });
  }
  try { syncSingleVanSheetTab_(wb2, plate, false); } catch (_) {}
  return { ok: true, plate };
}

function handleCleanupDailyMedia_(sess, payload) {
  const dayF = DriveApp.getFolderById(payload.folderId);
  let deletedCount = 0, freed = 0;
  const soIter = dayF.getFolders();
  while (soIter.hasNext()) {
    const fi = soIter.next().getFiles();
    while (fi.hasNext()) {
      const f = fi.next();
      if (payload.mode === 'VIDEO_ONLY' && String(f.getMimeType()).indexOf('video/') !== 0) continue;
      freed += f.getSize(); f.setTrashed(true); deletedCount++;
    }
  }
  return { ok: true, deletedCount, freedMB: round2_(freed / (1024 * 1024)) };
}

/* ============================================================
 * INTERNAL UTILITIES
 * ============================================================ */
function buildVanUnitCostMap_(wb2) {
  const map = {};
  sheetToObjects_(wb2.getSheetByName('Warehouse_Stock')).forEach(w => {
    if (!w.Stock_SKU) return;
    const conv = Math.max(0.001, Number(w.Conversion_Factor || 1));
    map[String(w.Stock_SKU).trim()] = round2_(Number(w.Van_Unit_Cost || (Number(w.WH_Unit_Cost || 0) / conv)));
  });
  return map;
}

function adjustVanBalance_(wb2, plate, sku, colName, colDelta, ledgerDelta, moveType, refDoc, actorId, unitCost, note, splitUsage) {
  const sh = wb2.getSheetByName('Vehicle_Stock_Balance');
  if (splitUsage) ensureHeaders_(sh, ['Free_Pkg_Used', 'Billed_Extra_Used']);
  const data = sh.getDataRange().getValues();
  const hdr = data[0];
  const iCol = hdr.indexOf(colName);
  const iCur = hdr.indexOf('Current_On_Van');
  const iCap = hdr.indexOf('Max_Cap');
  const iAvail = hdr.indexOf('Available_To_Request');
  const iFree = hdr.indexOf('Free_Pkg_Used');
  const iBilled = hdr.indexOf('Billed_Extra_Used');
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === plate && String(data[r][1]) === sku) {
      if (iCol >= 0) sh.getRange(r + 1, iCol + 1).setValue(round2_(Number(data[r][iCol] || 0) + colDelta));
      if (splitUsage && iFree >= 0 && splitUsage.freeDelta) {
        sh.getRange(r + 1, iFree + 1).setValue(round2_(Number(data[r][iFree] || 0) + Number(splitUsage.freeDelta)));
      }
      if (splitUsage && iBilled >= 0 && splitUsage.billedDelta) {
        sh.getRange(r + 1, iBilled + 1).setValue(round2_(Number(data[r][iBilled] || 0) + Number(splitUsage.billedDelta)));
      }
      const newCur = round2_(Number(data[r][iCur] || 0) + ledgerDelta);
      sh.getRange(r + 1, iCur + 1).setValue(newCur);
      if (iAvail >= 0 && iCap >= 0) sh.getRange(r + 1, iAvail + 1).setValue(Math.max(0, round2_(Number(data[r][iCap] || 0) - newCur)));
      appendLedger_(wb2, plate, sku, data[r][2], data[r][3], moveType, ledgerDelta, refDoc, actorId, unitCost, note);
      return;
    }
  }
}

function appendLedger_(wb2, location, sku, name, unit, moveType, qtyDelta, refDoc, actorId, unitCost, note) {
  const sh = wb2.getSheetByName('Stock_Ledger');
  ensureHeaders_(sh, ['Unit_Cost_Snapshot', 'Total_Cost']);
  const id = 'LED-' + String(sh.getLastRow()).padStart(5, '0');
  sh.appendRow([id, new Date().toISOString(), location, sku, name, unit, moveType, qtyDelta, refDoc, actorId, note || '', unitCost || 0, round2_(Math.abs(qtyDelta) * Number(unitCost || 0))]);
}

function appendAudit_(sess, action, targetType, targetId, details) {
  try {
    const sh = SpreadsheetApp.openById(WB_IDS.JOBS).getSheetByName('Audit_Log');
    const id = 'LOG-' + String(sh.getLastRow()).padStart(6, '0');
    sh.appendRow([id, Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'"), sess.userId, sess.role, action, targetType, targetId, JSON.stringify(details || {})]);
  } catch (e) {}
}

function getConfigMap_() {
  const sh = SpreadsheetApp.openById(WB_IDS.JOBS).getSheetByName('Company_Config');
  const map = {};
  sh.getDataRange().getValues().slice(1).forEach(r => { if (r[0]) map[String(r[0]).trim()] = r[1]; });
  return map;
}

function setConfigKey_(key, val, desc) {
  const sh = SpreadsheetApp.openById(WB_IDS.JOBS).getSheetByName('Company_Config');
  const data = sh.getDataRange().getValues();
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim() === key) { sh.getRange(r + 1, 2).setValue(val); return; }
  }
  sh.appendRow([key, val, desc || '']);
}

function nextSeq_(key, prefix) {
  const cfg = getConfigMap_();
  const n = Number(cfg[key] || 0) + 1;
  setConfigKey_(key, n);
  const ym = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyyMM');
  return prefix + '-' + ym + '-' + String(n).padStart(4, '0');
}

function ensureHeaders_(sh, extraCols) {
  if (!sh) return;
  const hdr = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  extraCols.forEach(c => {
    if (hdr.indexOf(c) === -1) {
      sh.getRange(1, sh.getLastColumn() + 1).setValue(c);
      hdr.push(c);
    }
  });
}

function sheetToObjects_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  const data = sh.getDataRange().getValues();
  const hdr = data[0].map(h => String(h || '').trim());
  return data.slice(1).map(r => {
    const obj = {};
    hdr.forEach((h, i) => { if (h) obj[h] = r[i]; });
    return obj;
  });
}

function appendByHeader_(sh, hdr, obj) {
  sh.appendRow(hdr.map(h => obj[h] !== undefined ? obj[h] : ''));
}

function writeRowByHeader_(sh, rowNum, hdr, obj) {
  hdr.forEach((h, i) => {
    if (obj[h] !== undefined) sh.getRange(rowNum, i + 1).setValue(obj[h]);
  });
}

function getOrCreateSubFolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function normalizeDateStr_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Bangkok', 'yyyy-MM-dd');
  return String(v || '').slice(0, 10);
}

function todayIso_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd'); }
function round2_(n) { return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100; }
function jsonOut_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

/* ============================================================
 * V3 HELPERS: PHONE TEXT PRESERVATION, FEISHU 9-COLUMN EXPORT & DRIVE PROXY
 * ============================================================ */
function normalizePhoneDisplay_(raw) {
  var s = String(raw == null ? '' : raw).trim().replace(/^'+/, '');
  if (!s) return '';
  var d = s.replace(/[\s\-()]/g, '');
  if (/^[689]\d{8}$/.test(d)) return '0' + d;
  if (/^[23457]\d{7}$/.test(d)) return '0' + d;
  return s;
}

function formatPhoneForSheet_(raw) {
  var clean = normalizePhoneDisplay_(raw);
  return clean ? "'" + clean : '';
}

var FEISHU_QA_HEADERS = [
  'SO_Number', 'Service_Date', 'Job_ID', 'Category', 'Tech_Name', 'Plate_No', 'Customer_Name',
  'IDU (AC)', 'ODU (AC)', 'Vacuum (AC)', 'SN (AC/Product)',
  'Wire and plug in (WM)',
  'Water system (WM)',
  'Service charge (Have / No have)',
  'Total Price 总价',
  'Connected to Mi Home App？',
  'SatisfactionForm',
  'Service Order Signature',
  'Problem description',
  'Phone number on the User Manual',
  'Video of cleaning the room',
  'Service Charge Form',
  'Invoice No',
  'Tax No. 税号',
  'รูปอื่นๆ',
  'Drive_Folder_URL',
  'Submitted_At'
];

function getOrCreateFeishuQaSheet_(wb3) {
  var sh = wb3.getSheetByName('Feishu_QA_Export');
  if (!sh) {
    sh = wb3.insertSheet('Feishu_QA_Export');
    sh.appendRow(FEISHU_QA_HEADERS);
    sh.setFrozenRows(1);
  } else {
    ensureHeaders_(sh, FEISHU_QA_HEADERS);
  }
  return sh;
}

function syncFeishuQaExportRow_(wb3, headObj, payload, nowIso) {
  var sh = getOrCreateFeishuQaSheet_(wb3);
  var hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var photos = payload.uploadedPhotos || [];
  var byTag = {};
  photos.forEach(function (p) { if (p && p.tag && p.url) byTag[p.tag] = p.url; });
  var mainTags = {
    MI_HOME_APP: 1, SURVEY_PHOTO: 1, RISK_WAIVER_IMG: 1,
    LINE_OA_PHOTO: 1, CLEANING_VIDEO: 1, SERVICE_CHARGE_IMG: 1, SLIP: 1
  };
  var otherUrls = photos.filter(function (p) { return p && p.url && !mainTags[p.tag]; }).map(function (p) { return p.url; });
  var probDesc = String(payload.customRiskNote || '').trim() || 'No';
  var grandTotal = Number(headObj.Grand_Total || 0);
  var isWasher = String(headObj.Category || '').toLowerCase() === 'washer';
  var isAir = String(headObj.Category || '').toLowerCase() === 'air';

  var rowObj = {
    'SO_Number': headObj.SO_Number || '',
    'Service_Date': headObj.Service_Date || '',
    'Job_ID': headObj.Job_ID || '',
    'Category': headObj.Category || '',
    'Tech_Name': headObj.Tech_Name || '',
    'Plate_No': headObj.Plate_No || '',
    'Customer_Name': headObj.Customer_Name || '',
    'IDU (AC)': isAir ? (byTag.IDU_16C || 'No') : 'No',
    'ODU (AC)': isAir ? (byTag.ODU_WIDE || 'No') : 'No',
    'Vacuum (AC)': isAir ? (byTag.VACUUM_APP || 'No') : 'No',
    'SN (AC/Product)': byTag.REMOTE_SN || byTag.PRODUCT_SN || 'No',
    'Wire and plug in (WM)': isWasher ? (payload.wmWirePlug || 'No') : 'No',
    'Water system (WM)': isWasher ? (payload.wmWaterSystem || 'No') : 'No',
    'Service charge (Have / No have)': grandTotal > 0 ? 'Have' : 'No have',
    'Total Price 总价': grandTotal > 0 ? String(grandTotal) : '0',
    'Connected to Mi Home App？': byTag.MI_HOME_APP || 'No',
    'SatisfactionForm': byTag.SURVEY_PHOTO || payload.surveyPhotoUrl || 'No',
    'Service Order Signature': byTag.RISK_WAIVER_IMG || 'No',
    'Problem description': probDesc || 'No',
    'Phone number on the User Manual': byTag.LINE_OA_PHOTO || 'No',
    'Video of cleaning the room': byTag.CLEANING_VIDEO || 'No',
    'Service Charge Form': grandTotal > 0 ? (byTag.SERVICE_CHARGE_IMG || 'No') : (byTag.SERVICE_CHARGE_IMG || 'No'),
    'Invoice No': byTag.SLIP || headObj.Slip_Drive_URL || headObj.Linked_Doc_No || 'No',
    'Tax No. 税号': headObj.Linked_Doc_No || (headObj.Customer_Tax_ID ? String(headObj.Customer_Tax_ID).replace(/^'/, '') : 'No'),
    'รูปอื่นๆ': otherUrls.length ? otherUrls.join('\n') : 'No',
    'Drive_Folder_URL': headObj.Drive_Folder_URL || '',
    'Submitted_At': nowIso || ''
  };
  appendByHeader_(sh, hdr, rowObj);
}

function updateFeishuExportDocNo_(wb3, jobId, docNo, docType) {
  var sh = wb3.getSheetByName('Feishu_QA_Export');
  if (!sh || sh.getLastRow() < 2) return;
  var data = sh.getDataRange().getValues();
  var hdr = data[0];
  var iJob = hdr.indexOf('Job_ID');
  var iTax = hdr.indexOf('Tax No. 税号');
  var iInv = hdr.indexOf('Invoice No');
  if (iJob < 0) return;
  for (var r = 1; r < data.length; r++) {
    if (String(data[r][iJob]) === String(jobId)) {
      if (iTax >= 0) sh.getRange(r + 1, iTax + 1).setValue(docNo);
      if (iInv >= 0 && (String(data[r][iInv] || '') === '' || String(data[r][iInv]) === 'No') && docType === 'RECEIPT') {
        sh.getRange(r + 1, iInv + 1).setValue(docNo);
      }
      break;
    }
  }
}

function shareAllExistingMediaPublic() {
  var cfg = getConfigMap_();
  var rootId = cfg.DRIVE_ROOT_FOLDER_ID || DEFAULT_DRIVE_ROOT_ID;
  var root = DriveApp.getFolderById(rootId);
  try { root.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (_) {}
  var count = 0;
  function walk(folder) {
    try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (_) {}
    var files = folder.getFiles();
    while (files.hasNext()) {
      try { files.next().setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); count++; } catch (_) {}
    }
    var subs = folder.getFolders();
    while (subs.hasNext()) walk(subs.next());
  }
  walk(root);
  Logger.log('Shared all existing media publicly (ANYONE_WITH_LINK / VIEW): ' + count + ' files');
  return count;
}

function handleFetchDriveFileBase64_(payload) {
  var fileId = String(payload.fileId || '').trim();
  if (!fileId) return { ok: false, error: 'Missing fileId' };
  try {
    var file = DriveApp.getFileById(fileId);
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (_) {}
    var blob = file.getBlob();
    var bytes = blob.getBytes();
    if (bytes.length > 18 * 1024 * 1024) {
      return { ok: false, error: 'File larger than 18MB (open Drive link directly)' };
    }
    return {
      ok: true,
      name: file.getName(),
      mimeType: blob.getContentType() || 'application/octet-stream',
      base64: Utilities.base64Encode(bytes)
    };
  } catch (e) {
    return { ok: false, error: 'Drive read error: ' + String(e) };
  }
}

function setupV3Schema() {
  var wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  getOrCreateFeishuQaSheet_(wb3);
  var shI = wb3.getSheetByName('Job_Items');
  if (shI) ensureHeaders_(shI, ['Item_Discount_Pct', 'Item_Discount_Amt']);

  // Repair existing Jobs_Header Customer_Phone missing leading 0 & force Plain Text format
  var shH = wb3.getSheetByName('Jobs_Header');
  if (shH && shH.getLastRow() > 1) {
    var data = shH.getDataRange().getValues();
    var hdr = data[0];
    var phoneCol = hdr.indexOf('Customer_Phone') + 1;
    var taxCol = hdr.indexOf('Customer_Tax_ID') + 1;
    if (phoneCol > 0) {
      shH.getRange(2, phoneCol, shH.getLastRow() - 1, 1).setNumberFormat('@');
      for (var r = 1; r < data.length; r++) {
        var cur = String(data[r][phoneCol - 1] || '').trim();
        var fixed = normalizePhoneDisplay_(cur);
        if (fixed && fixed !== cur) {
          shH.getRange(r + 1, phoneCol).setValue("'" + fixed);
        }
      }
    }
    if (taxCol > 0) {
      shH.getRange(2, taxCol, shH.getLastRow() - 1, 1).setNumberFormat('@');
    }
  }
  try { shareAllExistingMediaPublic(); } catch (e) { Logger.log('Share warning: ' + e); }
  Logger.log('PCT v3.0 Schema & Phone Leading-Zero Repair Complete!');
}

/* ============================================================
 * V3.4 HELPERS: PRE-INVOICE CUSTOMER DRAFT + CATALOG PRICING (MANAGER & ADMIN)
 * ============================================================ */
function handleSaveJobCustomerDraft_(sess, payload) {
  var jobId = String(payload.jobId || '').trim();
  if (!jobId) return { ok: false, error: 'Missing jobId' };
  var wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  var shH = wb3.getSheetByName('Jobs_Header');
  var data = shH.getDataRange().getValues();
  var hdr = data[0];
  var isMgr = normalizeUserRole_(sess.userId, sess.role) === 'MANAGER';
  for (var r = 1; r < data.length; r++) {
    if (String(data[r][0]) === jobId) {
      var curStatus = String(data[r][hdr.indexOf('Review_Status')] || '');
      if (!isMgr && (curStatus === 'INVOICED' || curStatus === 'VOID')) {
        return { ok: false, error: 'FORBIDDEN: เคสที่ออกบิลหรือยกเลิกแล้ว แก้ไขได้เฉพาะ Manager เท่านั้น' };
      }
      if (payload.customerName != null) shH.getRange(r + 1, hdr.indexOf('Customer_Name') + 1).setValue(String(payload.customerName).trim());
      if (payload.customerPhone != null) shH.getRange(r + 1, hdr.indexOf('Customer_Phone') + 1).setValue(formatPhoneForSheet_(payload.customerPhone));
      if (payload.customerTaxId != null) shH.getRange(r + 1, hdr.indexOf('Customer_Tax_ID') + 1).setValue(payload.customerTaxId ? "'" + String(payload.customerTaxId).trim().replace(/^'+/, '') : '');
      if (payload.customerBranch != null) shH.getRange(r + 1, hdr.indexOf('Customer_Branch') + 1).setValue(String(payload.customerBranch).trim());
      if (payload.customerAddress != null) shH.getRange(r + 1, hdr.indexOf('Customer_Address') + 1).setValue(String(payload.customerAddress).trim());
      appendAudit_(sess, 'PREP_JOB_CUSTOMER', 'JOB', jobId, { statusKept: curStatus });
      return { ok: true, status: curStatus };
    }
  }
  return { ok: false, error: 'Job not found' };
}

function handleGetCatalogAdmin_() {
  var wb1 = SpreadsheetApp.openById(WB_IDS.CATALOG);
  var sh = wb1.getSheetByName('ราคาและประวัติ');
  var rows = sheetToObjects_(sh).filter(function (r) { return r['รหัสรายการ']; });
  return {
    ok: true,
    items: rows.map(function (r) {
      return {
        id: String(r['รหัสรายการ'] || ''),
        category: String(r['หมวด'] || 'air').toLowerCase(),
        nameTh: String(r['ชื่อไทย'] || ''),
        nameEn: String(r['ชื่ออังกฤษ'] || ''),
        nameZh: String(r['ชื่อจีน'] || ''),
        price: Number(r['ราคา THB'] || 0),
        unit: String(r['หน่วย'] || 'ชิ้น'),
        pricingMode: String(r['วิธีคิด'] || 'fixed'),
        active: String(r['เปิดใช้'] || 'ใช่'),
        stockSku: String(r['รหัสสต็อก (Consum)'] || ''),
        updatedBy: String(r['ผู้บันทึก'] || ''),
        updatedAt: String(r['วันที่บันทึก'] || ''),
        reason: String(r['เหตุผลการเปลี่ยน'] || '')
      };
    })
  };
}

function handleSaveCatalogItem_(sess, payload) {
  var itemId = String(payload.id || '').trim();
  var nameTh = String(payload.nameTh || '').trim();
  if (!nameTh) return { ok: false, error: 'กรุณาระบุชื่อรายการสินค้า (ภาษาไทย)' };
  var wb1 = SpreadsheetApp.openById(WB_IDS.CATALOG);
  var sh = wb1.getSheetByName('ราคาและประวัติ');
  var data = sh.getDataRange().getValues();
  var hdr = data[0];
  var col = function (name) { return hdr.indexOf(name) + 1; };
  var nowDate = todayIso_();
  var price = round2_(Number(payload.price || 0));
  var cat = String(payload.category || 'air').trim().toLowerCase();
  var unit = String(payload.unit || 'ชิ้น').trim();
  var active = payload.active === 'ไม่' ? 'ไม่' : 'ใช่';
  var reason = String(payload.reason || 'อัปเดตราคาผ่านระบบหลังบ้าน').trim();

  if (itemId) {
    for (var r = 1; r < data.length; r++) {
      if (String(data[r][0]).trim() === itemId) {
        var rowNum = r + 1;
        if (col('หมวด') > 0) sh.getRange(rowNum, col('หมวด')).setValue(cat);
        if (col('ชื่อไทย') > 0) sh.getRange(rowNum, col('ชื่อไทย')).setValue(nameTh);
        if (col('ชื่ออังกฤษ') > 0 && payload.nameEn != null) sh.getRange(rowNum, col('ชื่ออังกฤษ')).setValue(String(payload.nameEn).trim());
        if (col('ชื่อจีน') > 0 && payload.nameZh != null) sh.getRange(rowNum, col('ชื่อจีน')).setValue(String(payload.nameZh).trim());
        if (col('ราคา THB') > 0) sh.getRange(rowNum, col('ราคา THB')).setValue(price);
        if (col('หน่วย') > 0) sh.getRange(rowNum, col('หน่วย')).setValue(unit);
        if (col('เปิดใช้') > 0) sh.getRange(rowNum, col('เปิดใช้')).setValue(active);
        if (col('ผู้บันทึก') > 0) sh.getRange(rowNum, col('ผู้บันทึก')).setValue(sess.userId);
        if (col('เหตุผลการเปลี่ยน') > 0) sh.getRange(rowNum, col('เหตุผลการเปลี่ยน')).setValue(reason);
        if (col('วันที่บันทึก') > 0) sh.getRange(rowNum, col('วันที่บันทึก')).setValue(nowDate);
        appendAudit_(sess, 'UPDATE_CATALOG_PRICE', 'CATALOG', itemId, { nameTh: nameTh, price: price, unit: unit, active: active });
        return { ok: true, id: itemId, price: price };
      }
    }
  }

  // Create new catalog item
  var newId = itemId || (cat + '-' + Date.now().toString().slice(-5));
  var rowObj = {};
  rowObj['รหัสรายการ'] = newId;
  rowObj['เวอร์ชัน'] = '3.0';
  rowObj['วันที่เริ่มใช้ YYYY-MM-DD'] = nowDate;
  rowObj['สถานะ'] = 'เผยแพร่';
  rowObj['เปิดใช้'] = active;
  rowObj['หมวด'] = cat;
  rowObj['ชื่อไทย'] = nameTh;
  rowObj['ชื่ออังกฤษ'] = String(payload.nameEn || nameTh).trim();
  rowObj['ชื่อจีน'] = String(payload.nameZh || nameTh).trim();
  rowObj['ราคา THB'] = price;
  rowObj['หน่วย'] = unit;
  rowObj['วิธีคิด'] = String(payload.pricingMode || 'fixed');
  rowObj['VAT ต้นทาง'] = 'exclusive';
  rowObj['ผู้บันทึก'] = sess.userId;
  rowObj['เหตุผลการเปลี่ยน'] = reason;
  rowObj['วันที่บันทึก'] = nowDate;
  rowObj['รหัสสต็อก (Consum)'] = String(payload.stockSku || '').trim();
  rowObj['นับสต็อก'] = payload.stockSku ? 'ใช่' : 'ไม่';
  appendByHeader_(sh, hdr, rowObj);
  appendAudit_(sess, 'CREATE_CATALOG_PRICE', 'CATALOG', newId, { nameTh: nameTh, price: price, unit: unit });
  return { ok: true, id: newId, price: price };
}

/* ============================================================
 * V3.5 UPGRADE: ACTUAL MATERIAL USAGE SHEET + PER-VEHICLE STOCK TABS (WB2)
 *   - Dedicated tab per license plate (e.g. 4ฒฌ3421 .. 4ฒญ4174) inside WB2
 *   - Readable roll+remainder conversion ("2 ม้วน + เศษ 35 m")
 *   - Editable yellow Physical Count column + live Variance formula
 *   - Two-way sync from Google Sheets menu OR Admin Console!
 * ============================================================ */
function itSku_(u) { return String((u && u.Stock_SKU) || '').trim(); }

var MATERIAL_USAGE_HEADERS = [
  'Usage_ID', 'Job_ID', 'SO_Number', 'Service_Date', 'Plate_No', 'Category',
  'Tech_ID', 'Tech_Name', 'Stock_SKU', 'Item_Name', 'Unit',
  'Free_Package_Qty', 'Billed_Extra_Qty', 'Actual_Used_Qty',
  'Unit_Cost_Snapshot', 'Total_Cost', 'Confirmed_At'
];

function getOrCreateMaterialUsageSheet_(wb3) {
  var sh = wb3.getSheetByName('Job_Material_Usage');
  if (!sh) {
    sh = wb3.insertSheet('Job_Material_Usage');
    sh.appendRow(MATERIAL_USAGE_HEADERS);
    sh.setFrozenRows(1);
  } else {
    ensureHeaders_(sh, MATERIAL_USAGE_HEADERS);
  }
  return sh;
}

var MAIN_200_SKUS_ = {
  CM40: 1, CM59: 1, CM14: 1, CM78: 1, CM67: 1, CM09: 1, CM50: 1, CM53: 1, CM66: 1
};
var BULK_ROLL_SKUS_ = {
  CM11: 1, CM77: 1, CM12: 1, CM13: 1, CM08: 1, CM07: 1, CM06: 1, CM05: 1,
  CM01: 1, CM02: 1, CM03: 1, CM04: 1, CM10: 1, CM60: 1, CM49: 1
};

function classifySkuGroupServer_(sku, whRow) {
  var k = String(sku || '').trim().toUpperCase();
  if (MAIN_200_SKUS_[k]) return { order: 1, label: '1. อุปกรณ์หลัก (≥200฿)' };
  if (BULK_ROLL_SKUS_[k]) return { order: 2, label: '2. สายไฟ/ท่อเบิกยกม้วน' };
  var conv = Number((whRow && whRow.Conversion_Factor) || 1);
  var whCost = Number((whRow && whRow.WH_Unit_Cost) || 0);
  var vanCost = Number((whRow && whRow.Van_Unit_Cost) || (conv > 0 ? whCost / conv : 0));
  if (vanCost >= 200) return { order: 1, label: '1. อุปกรณ์หลัก (≥200฿)' };
  if (conv > 1 || (whRow && (whRow.Unit === 'ม้วน' || whRow.Unit === 'เส้น'))) return { order: 2, label: '2. สายไฟ/ท่อเบิกยกม้วน' };
  return { order: 3, label: '3. วัสดุสิ้นเปลืองทั่วไป' };
}

function formatRollBalanceServer_(qty, convFactor, whUnit, vanUnit) {
  var q = round2_(Number(qty || 0));
  var conv = Number(convFactor || 1);
  var vU = vanUnit || whUnit || 'ชิ้น';
  var wU = whUnit || vU;
  if (!(conv > 1)) return q + ' ' + vU;
  var sign = q < 0 ? '-' : '';
  var absQ = Math.abs(q);
  var fullRolls = Math.floor((absQ + 1e-9) / conv);
  var rem = round2_(absQ - fullRolls * conv);
  if (fullRolls > 0 && rem > 0) return sign + fullRolls + ' ' + wU + ' + เศษ ' + rem + ' ' + vU;
  if (fullRolls > 0) return sign + fullRolls + ' ' + wU + 'เต็ม (' + q + ' ' + vU + ')';
  return q + ' ' + vU + ' (0 ' + wU + ')';
}

function syncSingleVanSheetTab_(wb2, plateRaw, clearPhysicalInputs) {
  var plate = String(plateRaw || '').trim();
  if (!plate) return null;
  var whMap = {};
  sheetToObjects_(wb2.getSheetByName('Warehouse_Stock')).forEach(function (w) {
    if (w.Stock_SKU) whMap[String(w.Stock_SKU).trim().toUpperCase()] = w;
  });
  var balRows = sheetToObjects_(wb2.getSheetByName('Vehicle_Stock_Balance')).filter(function (b) {
    return String(b.Plate_No || '').trim() === plate && b.Stock_SKU;
  });
  if (!balRows.length) return null;

  var sh = wb2.getSheetByName(plate);
  var savedCounts = {};
  if (!sh) {
    sh = wb2.insertSheet(plate);
  } else if (!clearPhysicalInputs && sh.getLastRow() >= 3) {
    // Preserve any pending physical counts typed into Col K before sync
    var prev = sh.getRange(3, 1, sh.getLastRow() - 2, 13).getValues();
    prev.forEach(function (r) {
      var k = String(r[0] || '').trim().toUpperCase();
      var phyVal = r[10];
      var noteVal = r[12];
      if (k && (phyVal !== '' && phyVal !== null || String(noteVal || '').trim() !== '')) {
        savedCounts[k] = { phy: phyVal, note: noteVal };
      }
    });
  }

  var enriched = balRows.map(function (b) {
    var sku = String(b.Stock_SKU || '').trim().toUpperCase();
    var w = whMap[sku] || {};
    var grp = classifySkuGroupServer_(sku, w);
    var conv = Number(w.Conversion_Factor || 1);
    var whUnit = String(w.Unit || b.Unit || 'ชิ้น');
    var vanUnit = String(b.Unit || w.Van_Unit || whUnit);
    var cur = round2_(Number(b.Current_On_Van || 0));
    return {
      sku: sku,
      grpOrder: grp.order,
      grpLabel: grp.label,
      name: String(b.Item_Name || w.Item_Name_TH || sku),
      openQty: round2_(Number(b.Opening_Qty || 0)),
      tfIn: round2_(Number(b.Total_Transfer_In || 0)),
      used: round2_(Number(b.Total_Job_Used || 0)),
      retOut: round2_(Number(b.Total_Return_Out || 0)),
      cur: cur,
      readable: formatRollBalanceServer_(cur, conv, whUnit, vanUnit),
      unit: vanUnit,
      maxCap: round2_(Number(b.Max_Cap || 0))
    };
  });

  enriched.sort(function (a, b) {
    if (a.grpOrder !== b.grpOrder) return a.grpOrder - b.grpOrder;
    return a.sku.localeCompare(b.sku);
  });

  sh.clearContents();
  var nowStr = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm');
  var banner = '🚚 ใบนับสต็อกประจำรถทะเบียน: ' + plate + '  |  อัปเดตล่าสุด: ' + nowStr + '  |  วิธีนับ: พิมพ์ตัวเลขลงช่องสีเหลือง "ยอดนับจริง (คอลัมน์ K)" แล้วกดปุ่มดึงยอดนับจริงในหน้า Admin (หรือเมนู 📦 สต็อกรถ PCT ด้านบน)';
  sh.getRange(1, 1).setValue(banner);
  sh.getRange(1, 1, 1, 14).merge().setBackground('#EFF6FF').setFontColor('#0F4C81').setFontWeight('bold').setFontSize(11);

  var headers = [
    'รหัส SKU',
    'กลุ่มวัสดุ',
    'รายการอุปกรณ์',
    'ยอดยกมา',
    'เบิกเข้า',
    'ใช้จริงสะสม',
    'คืนคลัง',
    'คงเหลือในระบบ',
    'แปลงหน่วยนับง่าย (ม้วน+เศษ)',
    'หน่วยย่อย',
    '✏️ ยอดนับจริง (กรอกช่องนี้)',
    'ผลต่าง (นับจริง - ระบบ)',
    'หมายเหตุตรวจนับ',
    'เพดานรถ (Max Cap)'
  ];
  sh.getRange(2, 1, 1, headers.length).setValues([headers])
    .setBackground('#0F4C81').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');
  sh.setFrozenRows(2);

  var outRows = [];
  var formulas = [];
  enriched.forEach(function (it, idx) {
    var rNum = idx + 3;
    var sv = savedCounts[it.sku] || null;
    outRows.push([
      it.sku,
      it.grpLabel,
      it.name,
      it.openQty,
      it.tfIn,
      it.used,
      it.retOut,
      it.cur,
      it.readable,
      it.unit,
      sv && sv.phy !== '' && sv.phy != null ? sv.phy : '',
      '',
      sv && sv.note ? sv.note : '',
      it.maxCap
    ]);
    formulas.push(['=IF(ISBLANK(K' + rNum + '), "", K' + rNum + '-H' + rNum + ')']);
  });

  if (outRows.length) {
    sh.getRange(3, 1, outRows.length, headers.length).setValues(outRows);
    sh.getRange(3, 12, formulas.length, 1).setFormulas(formulas);
    // Highlight Physical Count input column (Col K) in soft yellow for easy counting
    sh.getRange(3, 11, outRows.length, 1).setBackground('#FEF9C3').setFontWeight('bold');
    sh.getRange(3, 9, outRows.length, 1).setBackground('#F0FDF4').setFontColor('#065F46').setFontWeight('bold');
  }
  return { plate: plate, rowCount: outRows.length };
}

function syncAllVanSheetTabs() {
  var wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  var plates = sheetToObjects_(wb2.getSheetByName('Vehicles'))
    .map(function (v) { return String(v.Plate_No || '').trim(); })
    .filter(Boolean);
  var synced = [];
  plates.forEach(function (pl) {
    var r = syncSingleVanSheetTab_(wb2, pl, false);
    if (r) synced.push(r.plate);
  });
  return { ok: true, plates: synced, count: synced.length, sheetUrl: wb2.getUrl() };
}

function handleSyncVanStockSheets_(sess, payload) {
  var wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  if (payload && payload.plate && payload.plate !== 'ALL') {
    var one = syncSingleVanSheetTab_(wb2, payload.plate, Boolean(payload.clearInputs));
    return { ok: true, plates: one ? [one.plate] : [], count: one ? 1 : 0, sheetUrl: wb2.getUrl() };
  }
  var res = syncAllVanSheetTabs();
  appendAudit_(sess, 'SYNC_VAN_TABS', 'INVENTORY', 'ALL_VANS', { count: res.count });
  return res;
}

function applyPhysicalCountsToVan_(wb2, plate, counts, actorId, sourceTag) {
  var shBal = wb2.getSheetByName('Vehicle_Stock_Balance');
  var shAud = wb2.getSheetByName('Stock_Audit');
  var data = shBal.getDataRange().getValues();
  var hdr = data[0];
  var iCur = hdr.indexOf('Current_On_Van');
  var iCap = hdr.indexOf('Max_Cap');
  var iAvail = hdr.indexOf('Available_To_Request');
  var vanCostMap = buildVanUnitCostMap_(wb2);
  var adjustedCount = 0;
  var totalChecked = 0;

  (counts || []).forEach(function (c) {
    var sku = String(c.sku || '').trim().toUpperCase();
    if (!sku || c.physicalCount === '' || c.physicalCount === null || isNaN(Number(c.physicalCount))) return;
    var phy = round2_(Number(c.physicalCount));
    for (var r = 1; r < data.length; r++) {
      if (String(data[r][0]).trim() === String(plate).trim() && String(data[r][1]).trim().toUpperCase() === sku) {
        totalChecked++;
        var sys = round2_(Number(data[r][iCur] || 0));
        var diff = round2_(phy - sys);
        var itemName = String(data[r][2] || sku);
        var unit = String(data[r][3] || 'ชิ้น');
        var aid = nextSeq_('SEQ_AUD', 'AUD');
        var statusTxt = diff === 0 ? 'ตรงยอด' : (diff > 0 ? 'เกินระบบ (+' + diff + ')' : 'ขาดจากระบบ (' + diff + ')');
        shAud.appendRow([
          aid, todayIso_(), plate, sku, itemName, unit,
          sys, phy, diff, statusTxt, actorId,
          (sourceTag ? '[' + sourceTag + '] ' : '') + String(c.note || '')
        ]);
        if (diff !== 0) {
          adjustedCount++;
          shBal.getRange(r + 1, iCur + 1).setValue(phy);
          if (iAvail >= 0 && iCap >= 0) {
            shBal.getRange(r + 1, iAvail + 1).setValue(Math.max(0, round2_(Number(data[r][iCap] || 0) - phy)));
          }
          appendLedger_(wb2, plate, sku, itemName, unit, 'AUDIT_ADJUST', diff, aid, actorId, vanCostMap[sku] || 0, 'ปรับยอดตรวจนับสต็อกจริง (' + sys + ' -> ' + phy + ') ' + String(c.note || ''));
        }
        break;
      }
    }
  });
  return { adjustedCount: adjustedCount, totalChecked: totalChecked };
}

function importVanSheetAuditForPlate_(wb2, plate, actorId) {
  var sh = wb2.getSheetByName(plate);
  if (!sh || sh.getLastRow() < 3) return { plate: plate, totalChecked: 0, adjustedCount: 0 };
  var vals = sh.getRange(3, 1, sh.getLastRow() - 2, 13).getValues();
  var counts = [];
  vals.forEach(function (r) {
    var sku = String(r[0] || '').trim().toUpperCase();
    var phy = r[10];
    var note = String(r[12] || '').trim();
    if (sku && phy !== '' && phy !== null && !isNaN(Number(phy))) {
      counts.push({ sku: sku, physicalCount: Number(phy), note: note });
    }
  });
  if (!counts.length) return { plate: plate, totalChecked: 0, adjustedCount: 0 };
  var res = applyPhysicalCountsToVan_(wb2, plate, counts, actorId, 'SHEET_TAB');
  syncSingleVanSheetTab_(wb2, plate, true);
  return { plate: plate, totalChecked: res.totalChecked, adjustedCount: res.adjustedCount };
}

function handleImportVanSheetAudit_(sess, payload) {
  var wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  var targetPlate = String((payload && payload.plate) || '').trim();
  var targets = [];
  if (targetPlate && targetPlate !== 'ALL') {
    targets = [targetPlate];
  } else {
    targets = sheetToObjects_(wb2.getSheetByName('Vehicles')).map(function (v) { return String(v.Plate_No || '').trim(); }).filter(Boolean);
  }
  var totalChecked = 0, adjustedCount = 0, processedPlates = [];
  targets.forEach(function (pl) {
    var r = importVanSheetAuditForPlate_(wb2, pl, sess.userId);
    if (r.totalChecked > 0) {
      totalChecked += r.totalChecked;
      adjustedCount += r.adjustedCount;
      processedPlates.push(pl);
    }
  });
  appendAudit_(sess, 'IMPORT_SHEET_AUDIT', 'INVENTORY', targetPlate || 'ALL', { processedPlates: processedPlates, totalChecked: totalChecked, adjustedCount: adjustedCount });
  return { ok: true, processedPlates: processedPlates, totalChecked: totalChecked, adjustedCount: adjustedCount };
}

/* Custom Menu when opening WB2 directly in Google Sheets */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('📦 สต็อกรถ PCT')
      .addItem('🔄 สร้าง/รีเฟรชแท็บแยกตามทะเบียนรถทุกคัน', 'syncAllVanSheetTabs')
      .addItem('✅ บันทึกยอดนับจริงจากแท็บรถที่เปิดอยู่', 'applyActiveVanSheetAuditMenu')
      .addItem('✅ บันทึกยอดนับจริงจากแท็บรถทุกคัน', 'applyAllVanSheetAuditsMenu')
      .addToUi();
  } catch (_) {}
}

function applyActiveVanSheetAuditMenu() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getActiveSheet();
  var actor = Session.getActiveUser().getEmail() || 'SHEET_USER';
  var r = importVanSheetAuditForPlate_(ss, sh.getName(), actor);
  SpreadsheetApp.getUi().alert('ตรวจนับรถ ' + sh.getName() + ': ตรวจแล้ว ' + r.totalChecked + ' รายการ | ปรับปรุงยอดต่าง ' + r.adjustedCount + ' รายการ');
}

function applyAllVanSheetAuditsMenu() {
  var wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  var actor = Session.getActiveUser().getEmail() || 'SHEET_USER';
  var plates = sheetToObjects_(wb2.getSheetByName('Vehicles')).map(function (v) { return String(v.Plate_No || '').trim(); }).filter(Boolean);
  var totC = 0, totA = 0;
  plates.forEach(function (pl) {
    var r = importVanSheetAuditForPlate_(wb2, pl, actor);
    totC += r.totalChecked;
    totA += r.adjustedCount;
  });
  SpreadsheetApp.getUi().alert('ซิงก์ยอดนับจริงครบทุกคันแล้ว: ตรวจรวม ' + totC + ' รายการ | ปรับปรุงยอดต่าง ' + totA + ' รายการ');
}

function setupV35Schema() {
  setupV3Schema();
  var wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  getOrCreateMaterialUsageSheet_(wb3);
  var wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  ensureHeaders_(wb2.getSheetByName('Vehicle_Stock_Balance'), ['Free_Pkg_Used', 'Billed_Extra_Used']);
  var res = syncAllVanSheetTabs();
  Logger.log('PCT v3.5 Setup Complete! Created/Synced ' + res.count + ' per-vehicle stock tabs in WB2.');
}

function setupV36Schema() {
  setupV35Schema();
  var wb1 = SpreadsheetApp.openById(WB_IDS.CATALOG);
  var wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  var wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);

  // 1. Ensure WM front checklist columns on Digital_Forms & create 6 product-specific survey tabs
  ensureHeaders_(wb3.getSheetByName('Digital_Forms'), ['Custom_Risk_Note', 'Survey_Photo_URL', 'WM_Wire_Plug', 'WM_Water_System', 'WM_Inlet_Pipe', 'WM_Drain_Pipe']);
  ['air', 'washer', 'fridge', 'tv', 'vacuum', 'oow'].forEach(function (c) {
    getOrCreateProductSurveySheet_(wb3, c);
  });

  // 2. Ensure new Washer SKUs (CM80, CM81, CM82) exist in Warehouse_Stock & Vehicle_Stock_Balance
  var shWh = wb2.getSheetByName('Warehouse_Stock');
  if (shWh) {
    var whHdr = shWh.getRange(1, 1, 1, shWh.getLastColumn()).getValues()[0];
    var existingSkus = {};
    sheetToObjects_(shWh).forEach(function (r) { if (r.Stock_SKU) existingSkus[String(r.Stock_SKU).trim().toUpperCase()] = true; });
    var newSkus = [
      { Stock_SKU: 'CM80', Item_Name: 'สายน้ำดีเข้าเครื่องซักผ้า', Category: 'washer', Unit: 'เส้น', Unit_Cost: 220, Current_Stock: 20, Reorder_Point: 5, Status: 'ACTIVE' },
      { Stock_SKU: 'CM81', Item_Name: 'ท่อน้ำทิ้ง PVC เครื่องซักผ้า', Category: 'washer', Unit: 'เมตร', Unit_Cost: 45, Current_Stock: 80, Reorder_Point: 20, Status: 'ACTIVE' },
      { Stock_SKU: 'CM82', Item_Name: 'ปลั๊กเต้ารับกราวด์คู่ (สำหรับเครื่องซักผ้า)', Category: 'washer', Unit: 'ชุด', Unit_Cost: 150, Current_Stock: 20, Reorder_Point: 5, Status: 'ACTIVE' }
    ];
    newSkus.forEach(function (ns) {
      if (!existingSkus[ns.Stock_SKU]) appendByHeader_(shWh, whHdr, ns);
    });
  }

  // 3. Update Washer free PVC water pipe (pkg-washer-20 -> 8m) & Air free VAF wire (pkg-air-8 -> 20m = 5m x 4) in WB1
  var shPkg = wb1.getSheetByName('แพ็กเกจและประวัติ');
  if (shPkg && shPkg.getLastRow() >= 2) {
    var pData = shPkg.getDataRange().getValues();
    var pHdr = pData[0];
    var iId = pHdr.indexOf('รหัสแพ็กเกจ');
    var iQty = pHdr.indexOf('จำนวน');
    if (iId >= 0 && iQty >= 0) {
      for (var r = 1; r < pData.length; r++) {
        var pid = String(pData[r][iId]).trim();
        if (pid === 'pkg-washer-20') shPkg.getRange(r + 1, iQty + 1).setValue(8);
        if (pid === 'pkg-air-8') shPkg.getRange(r + 1, iQty + 1).setValue(20);
      }
    }
  }

  // 4. Refresh per-vehicle stock tabs in WB2
  var res = syncAllVanSheetTabs();
  Logger.log('PCT v3.6 Setup Complete! Survey tabs created, CM80-CM82 added, pkg-washer-20=8m, synced ' + res.count + ' van tabs.');
}
