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
  CATALOG:     '1yekgpddfvcl0l1aSYTrRvU_iEwktS8C5ka-w87hFneI',
  INVENTORY:   '1z-4PJbWGgiffqCafRkF9vahrPIRPpA-udJBMnGO8fJ0',
  JOBS:        '15AfnDARQLZN-wMPfk6Fdg6crAvsBFB1Ez0gJtmYMcRo',
  KNOWLEDGE:   '19u1BqX6yKBDqzm1xsRH5S_FRA8MQKRzmegcHvim6ns8',
  DEFAULT_WB5: '1U_CLRcYbNUtSEDzZpQ3shZi4XhQsz0vtCRyCelsW1VQ'
};

var _WB_OPEN_CACHE_ = {};
function openWbCached_(id) {
  var clean = String(id || '').trim();
  if (!clean) return null;
  if (!_WB_OPEN_CACHE_[clean]) {
    _WB_OPEN_CACHE_[clean] = SpreadsheetApp.openById(clean);
  }
  return _WB_OPEN_CACHE_[clean];
}

function getSystemWb_(fallbackWb3) {
  try {
    var sysId = PropertiesService.getScriptProperties().getProperty('SYSTEM_AUTH_SHEET_ID');
    if (sysId) {
      var wb7 = openWbCached_(sysId);
      if (wb7 && wb7.getSheetByName('Users_Auth')) return wb7;
    }
  } catch (_) {}
  return fallbackWb3 || openWbCached_(WB_IDS.JOBS);
}

function getVanStockWb_(fallbackWb2) {
  try {
    var vanId = PropertiesService.getScriptProperties().getProperty('VAN_STOCK_SHEET_ID');
    if (!vanId) {
      var cfg = getConfigMap_();
      vanId = cfg.VAN_STOCK_SHEET_ID || '';
      if (vanId) PropertiesService.getScriptProperties().setProperty('VAN_STOCK_SHEET_ID', String(vanId).trim());
    }
    if (vanId) {
      var wb6 = openWbCached_(vanId);
      if (wb6 && wb6.getSheetByName('Vehicle_Stock_Balance')) return wb6;
    }
  } catch (_) {}
  return fallbackWb2 || openWbCached_(WB_IDS.INVENTORY);
}

function getTaxInvoiceWb_() {
  var cfg = getConfigMap_();
  var wb5Id = String(cfg.TAX_INVOICE_SHEET_ID || WB_IDS.DEFAULT_WB5 || '').trim();
  if (wb5Id) {
    try {
      var wb5 = openWbCached_(wb5Id);
      if (wb5 && wb5.getSheetByName('Documents_INV_RE')) return wb5;
    } catch (_) {}
  }
  return openWbCached_(WB_IDS.JOBS);
}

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

  // 2. WB7/WB3: Upgrade ADMIN01 -> MANAGER & add Password_Updated_At
  const shUsers = getSystemWb_(wb3).getSheetByName('Users_Auth');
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
  return jsonOut_({ ok: true, service: 'PCT API', time: new Date().toISOString() });
}

function isFileInsidePctRoot_(file) {
  try {
    var cfg = getConfigMap_();
    var rootId = cfg.DRIVE_ROOT_FOLDER_ID || DEFAULT_DRIVE_ROOT_ID;
    var queue = [];
    var parents = file.getParents();
    while (parents.hasNext()) queue.push({ folder: parents.next(), depth: 1 });
    while (queue.length) {
      var cur = queue.shift();
      if (cur.folder.getId() === rootId) return true;
      if (cur.depth < 5) {
        var gp = cur.folder.getParents();
        while (gp.hasNext()) queue.push({ folder: gp.next(), depth: cur.depth + 1 });
      }
    }
  } catch (_) {}
  return false;
}

function handleFeishuMediaGet_(rawFileId) {
  var fileId = String(rawFileId || '').trim();
  if (!fileId) return { ok: false, error: 'Missing fileId' };
  try {
    var file = DriveApp.getFileById(fileId);
    if (!isFileInsidePctRoot_(file)) {
      return { ok: false, error: 'FORBIDDEN: File is outside PCT media root' };
    }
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
    if (bytes.length > 36 * 1024 * 1024) {
      return { ok: false, error: 'Video larger than 36MB' };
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
      case 'bootstrap':           return jsonOut_(handleBootstrap_(sess, payload));
      case 'getMyVanStock':       return jsonOut_(handleGetMyVanStock_(sess, payload));
      case 'getTransfers':        return jsonOut_(handleGetTransfers_(sess, payload));
      case 'getMyJobs':           return jsonOut_(handleGetMyJobs_(sess, payload));
      case 'getMyDrafts':         return jsonOut_(handleGetMyDrafts_(sess, payload));
      case 'getAdminDashboard':   requireAdmin_(sess); return jsonOut_(handleGetAdminDashboard_());
      case 'getDocuments':        requireAdmin_(sess); return jsonOut_(handleGetDocuments_());
      case 'getInventoryMatrix':  requireAdmin_(sess); return jsonOut_(handleGetInventoryMatrix_());
      case 'getStockLedger':      requireAdmin_(sess); return jsonOut_(handleGetStockLedger_(payload));
      case 'getStockUsageReport': requireAdmin_(sess); return jsonOut_(handleGetStockUsageReport_(payload));
      case 'getAudits':           requireAdmin_(sess); return jsonOut_(handleGetAudits_());
      case 'getDriveHealth':      requireAdmin_(sess); return jsonOut_(handleGetDriveHealth_());
      case 'listDriveMediaDates': requireAdmin_(sess); return jsonOut_(handleListDriveMediaDates_());
      case 'getCostAnalytics':    requireAdmin_(sess); return jsonOut_(handleGetCostAnalytics_(payload));
      case 'fetchDriveFileBase64': requireAdmin_(sess); return jsonOut_(handleFetchDriveFileBase64_(payload));
      case 'getCatalogAdmin':     requireAdmin_(sess); return jsonOut_(handleGetCatalogAdmin_());
      case 'getAuditLog':         requireManager_(sess); return jsonOut_(handleGetAuditLog_(payload));
      case 'getKnowledgeAdmin':   requireAdmin_(sess); return jsonOut_(handleGetKnowledgeAdmin_());
      case 'getQuotations':       requireAdmin_(sess); return jsonOut_(handleGetQuotations_(payload));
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
        case 'techUpdateJobDate':      return jsonOut_(handleTechUpdateJobDate_(sess, payload));
        case 'replaceJobMedia':        requireAdmin_(sess); return jsonOut_(handleReplaceJobMedia_(sess, payload));
        case 'requestTransfer':        return jsonOut_(handleRequestTransfer_(sess, payload));
        case 'confirmTransferReceipt': return jsonOut_(handleConfirmTransferReceipt_(sess, payload));

        // Admin + Manager Actions (QA inspection, job/doc editing, catalog pricing, WB4 knowledge, per-van sheets)
        case 'saveJobCustomerDraft':   requireAdmin_(sess); return jsonOut_(handleSaveJobCustomerDraft_(sess, payload));
        case 'adminUpdateJob':         requireAdmin_(sess); return jsonOut_(handleAdminUpdateJob_(sess, payload));
        case 'repairTodayDates':       requireAdmin_(sess); return jsonOut_(handleRepairTodayDates_(sess, payload));
        case 'reviewJob':              requireAdmin_(sess); return jsonOut_(handleReviewJob_(sess, payload));
        case 'deleteJob':              requireAdmin_(sess); return jsonOut_(handleDeleteJob_(sess, payload));
        case 'issueDocument':          requireAdmin_(sess); return jsonOut_(handleIssueDocument_(sess, payload));
        case 'updateDocumentCustomer': requireAdmin_(sess); return jsonOut_(handleUpdateDocumentCustomer_(sess, payload));
        case 'updateDocumentFull':     requireAdmin_(sess); return jsonOut_(handleUpdateDocumentFull_(sess, payload));
        case 'saveQuotation':          requireAdmin_(sess); return jsonOut_(handleSaveQuotation_(sess, payload));
        case 'voidQuotation':          requireAdmin_(sess); return jsonOut_(handleVoidQuotation_(sess, payload));
        case 'saveCatalogItem':        requireAdmin_(sess); invalidateBootstrapCache_(); return jsonOut_(handleSaveCatalogItem_(sess, payload));
        case 'saveKnowledgeItem':      requireAdmin_(sess); return jsonOut_(handleSaveKnowledgeItem_(sess, payload));
        case 'deleteKnowledgeItem':    requireAdmin_(sess); return jsonOut_(handleDeleteKnowledgeItem_(sess, payload));
        case 'syncVanStockSheets':     requireAdmin_(sess); invalidateBootstrapCache_(); return jsonOut_(handleSyncVanStockSheets_(sess, payload));
        case 'importVanSheetAudit':    requireAdmin_(sess); return jsonOut_(handleImportVanSheetAudit_(sess, payload));

        // MANAGER-ONLY ACTIONS (ADMIN01 / MANAGER — Strict Cost, Stock, Auth & System Control)
        case 'restoreVoidJob':         requireManager_(sess); return jsonOut_(handleRestoreVoidJob_(sess, payload));
        case 'adminCreateJob':         requireManager_(sess); return jsonOut_(handleAdminCreateJob_(sess, payload));
        case 'regenerateEditCode':     requireManager_(sess); return jsonOut_(handleRegenerateEditCode_(sess, payload));
        case 'voidDocument':           requireManager_(sess); return jsonOut_(handleVoidDocument_(sess, payload));
        case 'voidDuplicateDocuments': requireManager_(sess); return jsonOut_(handleVoidDuplicateDocuments_(sess, payload));
        case 'createWarehouseSku':     requireManager_(sess); invalidateBootstrapCache_(); return jsonOut_(handleCreateWarehouseSku_(sess, payload));
        case 'updateWarehouseSku':     requireManager_(sess); invalidateBootstrapCache_(); return jsonOut_(handleUpdateWarehouseSku_(sess, payload));
        case 'stockInPO':              requireManager_(sess); return jsonOut_(handleStockInPO_(sess, payload));
        case 'updateVehicleCap':       requireManager_(sess); return jsonOut_(handleUpdateVehicleCap_(sess, payload));
        case 'approveTransfer':        requireManager_(sess); return jsonOut_(handleApproveTransfer_(sess, payload));
        case 'submitStockAudit':       requireManager_(sess); return jsonOut_(handleSubmitStockAudit_(sess, payload));
        case 'saveVehicle':            requireManager_(sess); invalidateBootstrapCache_(); return jsonOut_(handleSaveVehicle_(sess, payload));
        case 'cleanupDailyMedia':      requireManager_(sess); return jsonOut_(handleCleanupDailyMedia_(sess, payload));
        case 'cleanupApprovedDailyMedia': requireManager_(sess); return jsonOut_(handleCleanupApprovedDailyMedia_(sess, payload));
        case 'saveUser':               requireManager_(sess); invalidateBootstrapCache_(); return jsonOut_(handleSaveUser_(sess, payload));
        case 'updateCompanyConfig':    requireManager_(sess); invalidateBootstrapCache_(); return jsonOut_(handleUpdateCompanyConfig_(sess, payload));
        case 'migrateTo7Workbooks':    requireManager_(sess); invalidateBootstrapCache_(); return jsonOut_(handleMigrateTo7Workbooks_(sess));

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

function resolveEffectivePlate_(sess, requestedPlate) {
  const role = normalizeUserRole_(sess.userId, sess.role);
  if (role === 'TECHNICIAN' && sess.defaultPlate) {
    return String(sess.defaultPlate).trim();
  }
  return String(requestedPlate || sess.defaultPlate || '').trim();
}

function createSignedToken_(sessObj) {
  const payload = {
    u: sessObj.userId,
    n: sessObj.fullName,
    r: sessObj.role,
    p: sessObj.defaultPlate || '',
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS
  };
  const b64 = Utilities.base64EncodeWebSafe(Utilities.newBlob(JSON.stringify(payload), 'application/json').getBytes()).replace(/=+$/, '');
  return 'PCT2.' + b64 + '.' + hmacSign_(b64);
}

function handleLogin_(payload) {
  const uid = String(payload.userId || '').trim().toUpperCase();
  const pin = String(payload.pin || '').trim();
  const sysWb = getSystemWb_();
  const shU = sysWb.getSheetByName('Users_Auth');
  const data = shU.getDataRange().getValues();
  const hdr = data[0];
  const rows = sheetToObjects_(shU);
  let rowIdx = -1;
  const user = rows.find((u, idx) => {
    if (String(u.User_ID || '').trim().toUpperCase() === uid) { rowIdx = idx + 2; return true; }
    return false;
  });
  if (!user || String(user.Active || '').trim() === 'ไม่') {
    return { ok: false, error: 'ไม่พบรหัสผู้ใช้งานหรือบัญชีถูกปิดใช้งาน' };
  }
  const stored = String(user.PIN_Hash || '').trim();
  const saltedHash = sha256Hex_(uid + ':' + pin);
  const match = (stored === pin) || (stored.toLowerCase() === sha256Hex_(pin)) || (stored.toLowerCase() === saltedHash);
  if (!match) return { ok: false, error: 'รหัสผ่าน / PIN ไม่ถูกต้อง' };

  // Auto-upgrade legacy plaintext/unsalted hash to salted SHA-256 on successful login
  if (rowIdx > 1 && stored.toLowerCase() !== saltedHash) {
    const cHash = hdr.indexOf('PIN_Hash') + 1;
    if (cHash > 0) shU.getRange(rowIdx, cHash).setValue(saltedHash);
  }

  const role = normalizeUserRole_(uid, user.Role);
  const sessBase = { userId: uid, fullName: user.Full_Name, role, defaultPlate: user.Default_Plate || '' };
  const token = createSignedToken_(sessBase);
  const sess = Object.assign({}, sessBase, { token });
  try { CacheService.getScriptCache().put('SESS_' + token, JSON.stringify(sess), 21600); } catch (e) {}
  appendAudit_(sess, 'LOGIN', 'USER', uid, { role });
  return { ok: true, session: sess };
}

function getUserAuthStateCached_(uid) {
  const cache = CacheService.getScriptCache();
  const key = 'UINFO_' + uid;
  const cached = cache.get(key);
  if (cached) {
    try { return JSON.parse(cached); } catch (_) {}
  }
  const sysWb = getSystemWb_();
  const rows = sheetToObjects_(sysWb.getSheetByName('Users_Auth'));
  const user = rows.find(u => String(u.User_ID || '').trim().toUpperCase() === uid);
  const active = Boolean(user && String(user.Active || '').trim() !== 'ไม่');
  let pwdMs = 0;
  if (user && user.Password_Updated_At) {
    const parsed = new Date(String(user.Password_Updated_At).replace(' ', 'T') + '+07:00').getTime();
    if (!isNaN(parsed)) pwdMs = parsed;
  }
  const info = { active, pwdMs };
  try { cache.put(key, JSON.stringify(info), 300); } catch (e) {}
  return info;
}

function verifyToken_(token) {
  if (!token) return null;
  if (token.indexOf('PCT2.') === 0) {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const b64 = parts[1], sig = parts[2];
    if (hmacSign_(b64) !== sig) return null;
    try {
      const jsonStr = Utilities.newBlob(Utilities.base64DecodeWebSafe(b64)).getDataAsString('UTF-8');
      const data = JSON.parse(jsonStr);
      if (!data.u || !data.exp || Date.now() > Number(data.exp)) return null;
      const uInfo = getUserAuthStateCached_(String(data.u).toUpperCase());
      if (!uInfo.active) return null;
      // Revoke old tokens automatically if password was changed after token issuance
      if (data.iat && uInfo.pwdMs && uInfo.pwdMs <= (Date.now() + 5000) && Number(data.iat) < (uInfo.pwdMs - 5000)) return null;
      return { userId: data.u, fullName: data.n || data.u, role: normalizeUserRole_(data.u, data.r), defaultPlate: data.p || '', token };
    } catch (e) {
      return null;
    }
  }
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
  const sysWb = getSystemWb_();
  const sh = sysWb.getSheetByName('Users_Auth');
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
      sh.getRange(foundRow, col('PIN_Hash')).setValue(sha256Hex_(uid + ':' + pin));
      sh.getRange(foundRow, col('Note')).setValue('Updated by ' + sess.userId);
      if (col('Password_Updated_At') > 0) sh.getRange(foundRow, col('Password_Updated_At')).setValue(nowStr);
    }
  } else {
    if (!pin) return { ok: false, error: 'กรุณากำหนดรหัสผ่าน / PIN สำหรับผู้ใช้ใหม่' };
    sh.appendRow([uid, fullName, role, sha256Hex_(uid + ':' + pin), payload.defaultPlate || '', payload.active || 'ใช่', 'Created by ' + sess.userId, nowStr]);
  }
  try { CacheService.getScriptCache().remove('UACT_' + uid); CacheService.getScriptCache().remove('UINFO_' + uid); } catch (_) {}
  appendAudit_(sess, 'SAVE_USER', 'USER', uid, { role, passwordChanged: Boolean(pin), active: payload.active || 'ใช่' });
  return { ok: true, userId: uid, role };
}

/* ============================================================
 * BOOTSTRAP & CONFIG (5-MIN APPS SCRIPT RAM CACHE + AUTO-INVALIDATION)
 * ============================================================ */
const BOOT_CACHE_KEY_SHARED_ = 'BOOT_SHARED_V396';
const BOOT_CACHE_KEY_USERS_  = 'BOOT_USERS_V396';

function invalidateBootstrapCache_() {
  try {
    const c = CacheService.getScriptCache();
    c.removeAll([BOOT_CACHE_KEY_SHARED_, BOOT_CACHE_KEY_USERS_]);
  } catch (_) {}
}

function handleBootstrap_(sess, payload) {
  const userRole = normalizeUserRole_(sess.userId, sess.role);
  const force = Boolean(payload && payload.forceRefresh);
  const scriptCache = CacheService.getScriptCache();

  let shared = null;
  if (!force) {
    try {
      const raw = scriptCache.get(BOOT_CACHE_KEY_SHARED_);
      if (raw) shared = JSON.parse(raw);
    } catch (_) { shared = null; }
  }

  if (!shared) {
    const cfg = getConfigMap_();
    const wb1 = openWbCached_(WB_IDS.CATALOG);
    const wb2 = openWbCached_(WB_IDS.INVENTORY);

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
    })).filter(p => !/ข้องอ|elbow/i.test(String(p.name || '')));

    const vehicles = sheetToObjects_(wb2.getSheetByName('Vehicles')).filter(v => v.Plate_No);
    const props = PropertiesService.getScriptProperties();
    const wb5Id = String(cfg.TAX_INVOICE_SHEET_ID || WB_IDS.DEFAULT_WB5 || '').trim();
    const wb5Url = cfg.TAX_INVOICE_SHEET_URL || (wb5Id ? 'https://docs.google.com/spreadsheets/d/' + wb5Id + '/edit' : '');
    const wb6Id = String(props.getProperty('VAN_STOCK_SHEET_ID') || cfg.VAN_STOCK_SHEET_ID || '').trim();
    const wb6Url = cfg.VAN_STOCK_SHEET_URL || (wb6Id ? 'https://docs.google.com/spreadsheets/d/' + wb6Id + '/edit' : '');
    const wb7Id = String(props.getProperty('SYSTEM_AUTH_SHEET_ID') || cfg.SYSTEM_AUTH_SHEET_ID || '').trim();
    const wb7Url = cfg.SYSTEM_AUTH_SHEET_URL || (wb7Id ? 'https://docs.google.com/spreadsheets/d/' + wb7Id + '/edit' : '');

    shared = {
      companyBase: {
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
        taxInvoiceSheetId: wb5Id,
        taxInvoiceSheetUrl: wb5Url,
        vanStockSheetId: wb6Id,
        vanStockSheetUrl: wb6Url
      },
      wb7Meta: { id: wb7Id, url: wb7Url },
      migrated7: Boolean(wb6Id && wb7Id),
      wb5: { id: wb5Id, url: wb5Url },
      wb6: { id: wb6Id, url: wb6Url },
      catalog,
      packages,
      vehicles,
      vanSheetGids: getVanSheetGidsMap_(wb2, getVanStockWb_(wb2))
    };
    try {
      const serialized = JSON.stringify(shared);
      if (serialized.length < 95000) scriptCache.put(BOOT_CACHE_KEY_SHARED_, serialized, 300);
    } catch (_) {}
  }

  let users = [];
  if (userRole !== 'TECHNICIAN') {
    let cachedUsers = null;
    if (!force) {
      try {
        const uRaw = scriptCache.get(BOOT_CACHE_KEY_USERS_);
        if (uRaw) cachedUsers = JSON.parse(uRaw);
      } catch (_) { cachedUsers = null; }
    }
    if (cachedUsers) {
      users = cachedUsers;
    } else {
      const wb3 = openWbCached_(WB_IDS.JOBS);
      const sysWb = getSystemWb_(wb3);
      users = sheetToObjects_(sysWb.getSheetByName('Users_Auth')).filter(u => u.User_ID).map(u => ({
        userId: String(u.User_ID),
        fullName: String(u.Full_Name || ''),
        role: normalizeUserRole_(u.User_ID, u.Role),
        defaultPlate: String(u.Default_Plate || ''),
        active: String(u.Active || 'ใช่'),
        note: String(u.Note || '')
      }));
      try {
        const uSer = JSON.stringify(users);
        if (uSer.length < 95000) scriptCache.put(BOOT_CACHE_KEY_USERS_, uSer, 300);
      } catch (_) {}
    }
  }

  const isMgr = userRole === 'MANAGER';
  return {
    ok: true,
    company: Object.assign({}, shared.companyBase, {
      systemAuthSheetId: isMgr ? shared.wb7Meta.id : '',
      systemAuthSheetUrl: isMgr ? shared.wb7Meta.url : ''
    }),
    workbooks: {
      migrated7: shared.migrated7,
      wb1: { id: WB_IDS.CATALOG, url: 'https://docs.google.com/spreadsheets/d/' + WB_IDS.CATALOG + '/edit' },
      wb2: { id: WB_IDS.INVENTORY, url: 'https://docs.google.com/spreadsheets/d/' + WB_IDS.INVENTORY + '/edit' },
      wb3: { id: WB_IDS.JOBS, url: 'https://docs.google.com/spreadsheets/d/' + WB_IDS.JOBS + '/edit' },
      wb4: { id: WB_IDS.KNOWLEDGE, url: 'https://docs.google.com/spreadsheets/d/' + WB_IDS.KNOWLEDGE + '/edit' },
      wb5: shared.wb5,
      wb6: shared.wb6,
      wb7: isMgr ? shared.wb7Meta : { id: '', url: '' }
    },
    catalog: shared.catalog,
    packages: shared.packages,
    vehicles: shared.vehicles,
    vanSheetGids: shared.vanSheetGids,
    users
  };
}

function handleUpdateCompanyConfig_(sess, payload) {
  Object.keys(payload || {}).forEach(k => {
    setConfigKey_(k, payload[k]);
    if (k === 'VAN_STOCK_SHEET_ID' || k === 'SYSTEM_AUTH_SHEET_ID') {
      const v = String(payload[k] || '').trim();
      if (v) PropertiesService.getScriptProperties().setProperty(k, v);
    }
  });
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
  const marker = ';base64,';
  const markerIdx = dataUrl.indexOf(marker);
  if (dataUrl.indexOf('data:') !== 0 || markerIdx < 5) {
    return { ok: false, error: 'Invalid base64 dataUrl' };
  }
  const rawHeader = dataUrl.slice(5, markerIdx); // Handles "video/mp4;codecs=avc1..." cleanly without regex failure
  const mime = String(rawHeader.split(';')[0] || 'application/octet-stream').trim().toLowerCase();
  const b64Body = dataUrl.slice(markerIdx + marker.length);
  const bytes = Utilities.base64Decode(b64Body);
  const folder = getOrCreateJobFolder_(payload.soNumber, payload.serviceDate, payload.folderId);
  try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (_) {}
  const isImg = mime.indexOf('image/') === 0;
  const isVid = !isImg && (mime.indexOf('video/') === 0 || payload.type === 'video' || /\.(mp4|mov|webm|m4v|3gp)$/i.test(String(payload.fileName || '')));
  const defaultExt = isImg ? '.jpg' : (isVid ? '.mp4' : '.bin');
  const fileName = String(payload.fileName || ((payload.tag || 'MEDIA') + defaultExt));
  const effectiveMime = (isVid && (mime === 'application/octet-stream' || !mime)) ? 'video/mp4' : mime;
  const blob = Utilities.newBlob(bytes, effectiveMime, fileName);
  const file = folder.createFile(blob);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (_) {}
  const fid = file.getId();
  const publicUrl = isImg
    ? ('https://lh3.googleusercontent.com/d/' + fid)
    : ('https://drive.google.com/file/d/' + fid + '/view?usp=sharing');
  return {
    ok: true,
    fileId: fid,
    mimeType: effectiveMime,
    isVideo: !isImg,
    url: publicUrl,
    driveUrl: file.getUrl(),
    folderId: folder.getId(),
    folderUrl: folder.getUrl()
  };
}

/* ============================================================
 * ORDER VALIDATION, PRE-SAVE DRAFT, PRIVATE FEEDBACK & SUBMIT JOB
 * ============================================================ */
function getVanSheetGidsMap_(wb2, vanWbOpt) {
  const map = {};
  try {
    const targetWb = vanWbOpt || getVanStockWb_(wb2);
    const shVeh = wb2 && wb2.getSheetByName('Vehicles');
    if (!shVeh || !targetWb) return map;
    const vehicles = sheetToObjects_(shVeh).filter(v => v.Plate_No);
    vehicles.forEach(v => {
      const p = String(v.Plate_No || '').trim();
      if (!p) return;
      const sh = targetWb.getSheetByName(p);
      if (sh) map[p] = sh.getSheetId();
    });
  } catch (_) {}
  return map;
}

function validateOrderServer_(rawSo, plateNo) {
  const cfg = getConfigMap_();
  const prefixes = String(cfg.ORDER_PREFIX || 'ASTH').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  const len = Number(cfg.ORDER_LENGTH || 18);
  const clean = String(rawSo || '').replace(/\s+/g, '').toUpperCase();
  if (String(plateNo || '').trim().toUpperCase() === 'DEMO-TEST' && clean.indexOf('DEMO') === 0 && clean.length >= 4) {
    return clean;
  }
  const matched = prefixes.find(p => clean.startsWith(p));
  if (!matched || clean.length !== len || !/^\d+$/.test(clean.slice(matched.length))) {
    throw new Error('INVALID_ORDER: เลข Order ต้องขึ้นต้นด้วย ' + prefixes.join('/') + ' และครบ ' + len + ' หลักเท่านั้น');
  }
  return clean;
}

function handleSavePreInstallDraft_(sess, payload) {
  const effectivePlate = resolveEffectivePlate_(sess, payload.plateNo);
  payload.plateNo = effectivePlate;
  const so = validateOrderServer_(payload.soNumber, effectivePlate);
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
  const effectivePlate = resolveEffectivePlate_(sess, payload.plateNo);
  payload.plateNo = effectivePlate;
  const so = validateOrderServer_(payload.soNumber, effectivePlate);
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

  // Remove old PRE_INSTALL row if upgrading + guard against duplicate active SO_Number
  const hData = shH.getDataRange().getValues();
  let upgradeRow = -1;
  const iSoH = hdrH.indexOf('SO_Number');
  const iStH = hdrH.indexOf('Review_Status');
  for (let r = 1; r < hData.length; r++) {
    if (String(hData[r][0]) === jobId && String(hData[r][iStH >= 0 ? iStH : 23]) === 'PRE_INSTALL') { upgradeRow = r + 1; break; }
  }
  if (upgradeRow < 0 && iSoH >= 0) {
    for (let r = 1; r < hData.length; r++) {
      const rowSo = String(hData[r][iSoH] || '').trim().toUpperCase();
      const rowSt = String(hData[r][iStH >= 0 ? iStH : 23] || '').trim().toUpperCase();
      if (rowSo === so && rowSt !== 'VOID' && rowSt !== 'PRE_INSTALL' && rowSt !== 'RESCHEDULED') {
        throw new Error('DUPLICATE_ORDER: เลข Order ' + so + ' ถูกบันทึกปิดงานไปแล้วในระบบ (ป้องกันการส่งซ้ำ/ตัดสต็อกซ้ำ)');
      }
    }
  }

  const outcome = String(payload.jobOutcome || 'NORMAL').toUpperCase();
  const isCancelOrResched = outcome === 'CANCELLED' || outcome === 'RESCHEDULED';
  ensureHeaders_(shH, ['QA_Result', 'QA_Not_Pass_Reason', 'Old_Unit_Cx']);
  const hdrH2 = shH.getRange(1, 1, 1, shH.getLastColumn()).getValues()[0];
  const headObj = {
    Job_ID: jobId, SO_Number: so, Service_Date: payload.serviceDate || todayIso_(), Site: 'Bangna 邦纳',
    Category: payload.category || 'air', Tech_ID: sess.userId, Tech_Name: sess.fullName,
    Plate_No: payload.plateNo || sess.defaultPlate || '', Customer_Name: payload.customerName || '',
    Customer_Phone: formatPhoneForSheet_(payload.customerPhone), Customer_Tax_ID: payload.customerTaxId ? "'" + String(payload.customerTaxId).replace(/^'/, '') : '',
    Customer_Branch: payload.customerBranch || '', Customer_Address: payload.customerAddress || '',
    Subtotal: isCancelOrResched ? 0 : subtotal, Discount_Amount: isCancelOrResched ? 0 : discount, Discount_Note: payload.discountNote || '',
    Before_VAT: isCancelOrResched ? 0 : beforeVat, VAT_Rate: vatRate, VAT_Amount: isCancelOrResched ? 0 : vatAmt, Grand_Total: isCancelOrResched ? 0 : grandTotal,
    Payment_Method: payload.paymentMethod || 'TRANSFER',
    Slip_Drive_URL: payload.slipDriveUrl || '', Drive_Folder_URL: payload.driveFolderUrl || '',
    Review_Status: isCancelOrResched ? outcome : 'PENDING_REVIEW', Created_At: nowIso, Edit_Code: editCode,
    QA_Result: '', QA_Not_Pass_Reason: '', Old_Unit_Cx: payload.oldUnitCx || 'No have'
  };
  if (upgradeRow > 0) writeRowByHeader_(shH, upgradeRow, hdrH2, headObj);
  else appendByHeader_(shH, hdrH2, headObj);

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
    const shBal = getVanStockWb_(wb2).getSheetByName('Vehicle_Stock_Balance');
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
  ensureHeaders_(shF, ['Custom_Risk_Note', 'Survey_Photo_URL', 'WM_Wire_Plug', 'WM_Water_System', 'WM_Inlet_Pipe', 'WM_Drain_Pipe', 'Old_Unit_Cx', 'Survey_Cx_Not_Home', 'Survey_Not_Home_Note', 'Cancel_Reason', 'Mi_Home_Waiver_JSON']);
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
    Custom_Risk_Note: payload.customRiskNote || payload.cancelReason || '',
    Survey_Photo_URL: payload.surveyPhotoUrl || '',
    WM_Wire_Plug: headObj.Category === 'washer' ? (payload.wmWirePlug || 'No') : 'No',
    WM_Water_System: headObj.Category === 'washer' ? (payload.wmWaterSystem || 'No') : 'No',
    WM_Inlet_Pipe: headObj.Category === 'washer' ? (payload.wmInletPipe || 'No') : 'No',
    WM_Drain_Pipe: headObj.Category === 'washer' ? (payload.wmDrainPipe || 'No') : 'No',
    Old_Unit_Cx: payload.oldUnitCx || 'No have',
    Survey_Cx_Not_Home: payload.surveyCxNotHome ? 'ใช่' : 'ไม่',
    Survey_Not_Home_Note: payload.surveyNotHomeNote || '',
    Cancel_Reason: payload.cancelReason || '',
    Mi_Home_Waiver_JSON: payload.miHomeWaiver ? JSON.stringify(payload.miHomeWaiver) : ''
  });

  // Sync 9-column Feishu QA Export row
  try { syncFeishuQaExportRow_(wb3, headObj, payload, nowIso); } catch (e) {}

  return { ok: true, jobId, soNumber: so, grandTotal };
}

function handleGetMyJobs_(sess, payload) {
  const wb3 = openWbCached_(WB_IDS.JOBS);
  const isAdm = normalizeUserRole_(sess.userId, sess.role) !== 'TECHNICIAN';
  let jobs = sheetToObjects_(wb3.getSheetByName('Jobs_Header')).filter(j => j.Job_ID);
  if (payload.status) jobs = jobs.filter(j => j.Review_Status === payload.status);
  if (payload.plate) jobs = jobs.filter(j => j.Plate_No === payload.plate);
  if (payload.category) jobs = jobs.filter(j => String(j.Category || '').toLowerCase() === String(payload.category).toLowerCase());
  if (payload.soNumber) {
    const soQ = String(payload.soNumber).trim().toUpperCase();
    jobs = jobs.filter(j => String(j.SO_Number || '').toUpperCase().indexOf(soQ) >= 0 || String(j.Job_ID || '').toUpperCase().indexOf(soQ) >= 0);
  }
  if (payload.dateFrom) jobs = jobs.filter(j => normalizeDateStr_(j.Service_Date) >= String(payload.dateFrom).slice(0, 10));
  if (payload.dateTo) jobs = jobs.filter(j => normalizeDateStr_(j.Service_Date) <= String(payload.dateTo).slice(0, 10));
  if (!isAdm && !payload.plate) jobs = jobs.filter(j => j.Tech_ID === sess.userId);

  jobs.reverse();
  const maxLimit = Math.min(1000, Math.max(50, Number(payload.limit || (isAdm ? 400 : 120))));
  const slicedJobs = jobs.slice(0, maxLimit);
  const targetJobSet = {};
  const targetSoSet = {};
  slicedJobs.forEach(j => {
    targetJobSet[j.Job_ID] = true;
    if (j.SO_Number) targetSoSet[String(j.SO_Number).trim()] = true;
  });

  const itemsAll = sheetToObjects_(wb3.getSheetByName('Job_Items'));
  const formsAll = sheetToObjects_(wb3.getSheetByName('Digital_Forms'));
  const shUsage = wb3.getSheetByName('Job_Material_Usage');
  const usageAll = shUsage ? sheetToObjects_(shUsage) : [];
  const itemsByJob = {};
  itemsAll.forEach(it => { if (targetJobSet[it.Job_ID]) (itemsByJob[it.Job_ID] = itemsByJob[it.Job_ID] || []).push(it); });
  const usageByJob = {};
  usageAll.forEach(u => { if (targetJobSet[u.Job_ID]) (usageByJob[u.Job_ID] = usageByJob[u.Job_ID] || []).push(u); });
  const formByJob = {};
  formsAll.forEach(f => { if (targetJobSet[f.Job_ID]) formByJob[f.Job_ID] = f; });

  // ONLY load Private_Feedback for ADMIN / MANAGER (NEVER expose to TECHNICIAN!)
  const fbBySo = {};
  if (isAdm) {
    const shFb = wb3.getSheetByName('Private_Feedback');
    if (shFb) {
      sheetToObjects_(shFb).forEach(fb => {
        const soKey = fb.SO_Number ? String(fb.SO_Number).trim() : '';
        if (soKey && targetSoSet[soKey]) fbBySo[soKey] = fb.Private_Note || '';
      });
    }
  }

  return {
    ok: true,
    jobs: slicedJobs.map(j => {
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
  return getTaxInvoiceWb_().getSheetByName('Documents_INV_RE');
}

function syncTaxInvoiceLines_(wb5, docNo, items) {
  try {
    var shLines = wb5 && wb5.getSheetByName('Tax_Invoice_Lines');
    if (!shLines) return;
    if (shLines.getLastRow() >= 2) {
      var lData = shLines.getDataRange().getValues();
      for (var lr = lData.length - 1; lr >= 1; lr--) {
        if (String(lData[lr][0]) === docNo) shLines.deleteRow(lr + 1);
      }
    }
    (items || []).forEach(function (it, idx) {
      var lDisc = it.discountAmount != null ? Number(it.discountAmount) : Number(it.discount || 0);
      var lTot = round2_(Math.max(0, Number(it.qty || 0) * Number(it.unitPrice || 0) - lDisc));
      shLines.appendRow([docNo, idx + 1, it.code || '', it.name || '', Number(it.qty || 0), it.unit || 'งาน', Number(it.unitPrice || 0), lDisc, lTot]);
    });
  } catch (_) {}
}

function refreshTaxMonthlySummarySafe_(wb5) {
  try {
    if (!wb5 || !wb5.getSheetByName('Documents_INV_RE')) return;
    var docs = sheetToObjects_(wb5.getSheetByName('Documents_INV_RE')).filter(function (d) { return d.Doc_No; });
    var dYm = {};
    docs.forEach(function (d) {
      var ym = normalizeDateStr_(d.Doc_Date).slice(0, 7) || 'UNKNOWN';
      if (!dYm[ym]) dYm[ym] = { inv: 0, re: 0, voided: 0, beforeVat: 0, vat: 0, grand: 0 };
      if (d.Payment_Status === 'VOID') {
        dYm[ym].voided++;
      } else {
        if (d.Doc_Type === 'RECEIPT') dYm[ym].re++;
        else dYm[ym].inv++;
        dYm[ym].beforeVat = round2_(dYm[ym].beforeVat + Number(d.Before_VAT || 0));
        dYm[ym].vat = round2_(dYm[ym].vat + Number(d.VAT_Amount || 0));
        dYm[ym].grand = round2_(dYm[ym].grand + Number(d.Grand_Total || 0));
      }
    });
    var shTm = wb5.getSheetByName('Tax_Monthly_Summary') || wb5.insertSheet('Tax_Monthly_Summary');
    shTm.clearContents();
    shTm.appendRow(['เดือนภาษี (YYYY-MM)', 'ใบกำกับภาษี (INV)', 'ใบเสร็จรับเงิน (RE)', 'บิลยกเลิก (VOID)', 'มูลค่าก่อนภาษีรวม (บาท)', 'ภาษีขาย VAT 7% (บาท)', 'ยอดสุทธิรวม (บาท)', 'อัปเดตล่าสุด']);
    shTm.getRange(1, 1, 1, 8).setBackground('#065F46').setFontColor('#FFFFFF').setFontWeight('bold');
    shTm.setFrozenRows(1);
    var nowStr2 = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm');
    Object.keys(dYm).sort().reverse().forEach(function (ym) {
      var t = dYm[ym];
      shTm.appendRow([ym, t.inv, t.re, t.voided, t.beforeVat, t.vat, t.grand, nowStr2]);
    });
  } catch (_) {}
}

function handleGetDocuments_() {
  const sh = getTaxInvoiceSheet_();
  const docs = sheetToObjects_(sh).filter(d => d.Doc_No).reverse();
  return { ok: true, documents: docs.slice(0, 1500) };
}

function handleIssueDocument_(sess, payload) {
  const wb5 = getTaxInvoiceWb_();
  const sh = wb5.getSheetByName('Documents_INV_RE');
  const existingDocs = sheetToObjects_(sh).filter(d => d.Doc_No);
  const targetDocType = String(payload.docType || 'TAX_INVOICE').trim().toUpperCase();
  const targetJobId = String(payload.sourceJobId || '').trim();
  const targetSo = String(payload.soNumber || '').trim().toUpperCase();
  const customNo = String(payload.customDocNo || '').trim();

  // Strict server-side duplicate guard: block active doc of same type for same Job_ID or SO_Number
  if (customNo) {
    const sameNo = existingDocs.find(d => String(d.Doc_No || '').trim().toUpperCase() === customNo.toUpperCase() && String(d.Payment_Status || 'ACTIVE') !== 'VOID');
    if (sameNo) {
      return {
        ok: false,
        duplicate: true,
        existingDoc: sameNo,
        error: 'เลขที่เอกสาร ' + sameNo.Doc_No + ' มีอยู่ในระบบและยังใช้งานอยู่ (ACTIVE) แล้ว'
      };
    }
  }
  if (targetJobId || targetSo) {
    const dupDoc = existingDocs.find(d => {
      if (String(d.Payment_Status || 'ACTIVE') === 'VOID') return false;
      const dType = String(d.Doc_Type || 'TAX_INVOICE').trim().toUpperCase();
      if (dType !== targetDocType) return false;
      const dJob = String(d.Source_Job_ID || '').trim();
      const dSo = String(d.SO_Number || '').trim().toUpperCase();
      return (targetJobId && dJob && dJob === targetJobId) || (targetSo && dSo && dSo === targetSo);
    });
    if (dupDoc) {
      return {
        ok: false,
        duplicate: true,
        existingDoc: dupDoc,
        error: 'ไม่สามารถออกเอกสารซ้ำได้: Order ' + (targetSo || targetJobId) + ' มีเอกสาร ' + dupDoc.Doc_No + ' ที่ยังใช้งานอยู่ (ACTIVE) แล้ว — กรุณาเปิดแก้ไขบิลเดิม หรือยกเลิก (Void) บิลเดิมก่อนออกใหม่'
      };
    }
  }

  const hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const isRe = targetDocType === 'RECEIPT';
  const docNo = customNo || (isRe ? nextSeq_('SEQ_RE', 'RE') : nextCompactDocSeq_('SEQ_TI', 'TI'));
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
    Doc_No: docNo, Doc_Type: targetDocType, Doc_Date: payload.docDate || todayIso_(),
    Source_Job_ID: targetJobId, SO_Number: targetSo,
    Customer_Name: payload.customerName || '', Customer_Tax_ID: payload.customerTaxId ? "'" + String(payload.customerTaxId).replace(/^'/, '') : '',
    Branch_Code: payload.branchCode || 'สำนักงานใหญ่', Customer_Address: payload.customerAddress || '',
    Customer_Phone: formatPhoneForSheet_(payload.customerPhone), Items_JSON: JSON.stringify(items),
    Subtotal: sub, Discount_Amount: disc, Before_VAT: beforeVat, VAT_Rate: vatRate, VAT_Amount: vatAmt, Grand_Total: grand,
    Payment_Status: 'ACTIVE', Payment_Method: payload.paymentMethod || 'TRANSFER', Issued_By: sess.userId, Issued_At: nowIso
  };
  appendByHeader_(sh, hdr, doc);
  syncTaxInvoiceLines_(wb5, docNo, items);

  if (targetJobId) {
    const wb3 = openWbCached_(WB_IDS.JOBS);
    const shH = wb3.getSheetByName('Jobs_Header');
    const hData = shH.getDataRange().getValues();
    const hHdr = hData[0];
    for (let r = 1; r < hData.length; r++) {
      if (String(hData[r][0]) === targetJobId) {
        shH.getRange(r + 1, hHdr.indexOf('Review_Status') + 1).setValue('INVOICED');
        shH.getRange(r + 1, hHdr.indexOf('Linked_Doc_No') + 1).setValue(docNo);
        break;
      }
    }
    try { updateFeishuExportDocNo_(wb3, targetJobId, docNo, targetDocType); } catch (_) {}
  }
  refreshTaxMonthlySummarySafe_(wb5);
  try { appendAuditLog_(sess, 'ISSUE_DOCUMENT', 'DOCUMENT', docNo, { docType: targetDocType, soNumber: targetSo, sourceJobId: targetJobId, grandTotal: grand }); } catch (_) {}
  return { ok: true, doc };
}

function syncJobLinkedDocAfterVoid_(wb5, voidedDocNo, srcJobId, soNumber) {
  try {
    const wb3 = openWbCached_(WB_IDS.JOBS);
    const shH = wb3.getSheetByName('Jobs_Header');
    if (!shH || shH.getLastRow() < 2) return;
    const hData = shH.getDataRange().getValues();
    const hHdr = hData[0];
    const iJob = 0;
    const iSo = hHdr.indexOf('SO_Number');
    const iStatus = hHdr.indexOf('Review_Status');
    const iLinked = hHdr.indexOf('Linked_Doc_No');
    if (iLinked < 0) return;

    const allDocs = sheetToObjects_(wb5.getSheetByName('Documents_INV_RE')).filter(d => d.Doc_No && String(d.Payment_Status || 'ACTIVE') !== 'VOID');
    const cleanSo = String(soNumber || '').trim().toUpperCase();

    for (let r = 1; r < hData.length; r++) {
      const rowJobId = String(hData[r][iJob] || '').trim();
      const rowSo = iSo >= 0 ? String(hData[r][iSo] || '').trim().toUpperCase() : '';
      const rowLinked = String(hData[r][iLinked] || '').trim();
      const matched = (srcJobId && rowJobId === srcJobId) || (rowLinked && rowLinked === voidedDocNo) || (cleanSo && rowSo && rowSo === cleanSo && rowLinked === voidedDocNo);
      if (!matched) continue;

      const remaining = allDocs.find(d => {
        const dJob = String(d.Source_Job_ID || '').trim();
        const dSo = String(d.SO_Number || '').trim().toUpperCase();
        return (rowJobId && dJob === rowJobId) || (rowSo && dSo === rowSo);
      });
      if (remaining) {
        shH.getRange(r + 1, iLinked + 1).setValue(remaining.Doc_No);
      } else {
        shH.getRange(r + 1, iLinked + 1).setValue('');
        if (iStatus >= 0 && String(hData[r][iStatus]) === 'INVOICED') {
          shH.getRange(r + 1, iStatus + 1).setValue('APPROVED');
        }
      }
      break;
    }
  } catch (_) {}
}

function handleVoidDocument_(sess, payload) {
  const wb5 = getTaxInvoiceWb_();
  const sh = wb5.getSheetByName('Documents_INV_RE');
  const data = sh.getDataRange().getValues();
  const hdr = data[0];
  const iStatus = hdr.indexOf('Payment_Status');
  const iReason = hdr.indexOf('Void_Reason');
  const iVoidBy = hdr.indexOf('Voided_By');
  const iVoidAt = hdr.indexOf('Voided_At');
  const iJob = hdr.indexOf('Source_Job_ID');
  const iSo = hdr.indexOf('SO_Number');
  const nowIso = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");

  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === String(payload.docNo || '').trim()) {
      sh.getRange(r + 1, iStatus + 1).setValue('VOID');
      if (iReason >= 0) sh.getRange(r + 1, iReason + 1).setValue(payload.reason || '');
      if (iVoidBy >= 0) sh.getRange(r + 1, iVoidBy + 1).setValue(sess.userId);
      if (iVoidAt >= 0) sh.getRange(r + 1, iVoidAt + 1).setValue(nowIso);
      const srcJobId = iJob >= 0 ? String(data[r][iJob] || '').trim() : '';
      const soNo = iSo >= 0 ? String(data[r][iSo] || '').trim() : '';
      syncJobLinkedDocAfterVoid_(wb5, String(payload.docNo || '').trim(), srcJobId, soNo);
      refreshTaxMonthlySummarySafe_(wb5);
      try { appendAuditLog_(sess, 'VOID_DOCUMENT', 'DOCUMENT', payload.docNo, { reason: payload.reason || '', soNumber: soNo }); } catch (_) {}
      return { ok: true };
    }
  }
  return { ok: false, error: 'Document not found' };
}

function handleVoidDuplicateDocuments_(sess, payload) {
  const docNos = Array.isArray(payload.docNos) ? payload.docNos.map(x => String(x || '').trim()).filter(Boolean) : [];
  if (!docNos.length) return { ok: false, error: 'ไม่พบเลขที่เอกสารซ้ำที่ต้องการยกเลิก' };
  const voidSet = {};
  docNos.forEach(n => { voidSet[n] = true; });
  const reason = String(payload.reason || 'ล้างเอกสารซ้ำอัตโนมัติ (Duplicate SO/Doc_Type)').trim();

  const wb5 = getTaxInvoiceWb_();
  const sh = wb5.getSheetByName('Documents_INV_RE');
  const data = sh.getDataRange().getValues();
  const hdr = data[0];
  const iType = hdr.indexOf('Doc_Type');
  const iJob = hdr.indexOf('Source_Job_ID');
  const iSo = hdr.indexOf('SO_Number');
  const iStatus = hdr.indexOf('Payment_Status');
  const iReason = hdr.indexOf('Void_Reason');
  const iVoidBy = hdr.indexOf('Voided_By');
  const iVoidAt = hdr.indexOf('Voided_At');
  const nowIso = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");

  // Count how many ACTIVE docs will remain per (SO/Job + DocType) key so we NEVER void the last active copy!
  const remainingCount = {};
  for (let r = 1; r < data.length; r++) {
    const dNo = String(data[r][0] || '').trim();
    if (!dNo) continue;
    const st = iStatus >= 0 ? String(data[r][iStatus] || 'ACTIVE') : 'ACTIVE';
    if (st === 'VOID') continue;
    if (voidSet[dNo]) continue;
    const keySo = iSo >= 0 ? String(data[r][iSo] || '').trim().toUpperCase() : '';
    const keyJob = iJob >= 0 ? String(data[r][iJob] || '').trim() : '';
    const dType = iType >= 0 ? String(data[r][iType] || 'TAX_INVOICE').trim().toUpperCase() : 'TAX_INVOICE';
    const grpKey = (keySo || keyJob) ? (dType + '|' + (keySo || keyJob)) : '';
    if (grpKey) remainingCount[grpKey] = (remainingCount[grpKey] || 0) + 1;
  }

  const voided = [];
  const skipped = [];
  const touchedJobs = [];
  for (let r = 1; r < data.length; r++) {
    const dNo = String(data[r][0] || '').trim();
    if (!dNo || !voidSet[dNo]) continue;
    const st = iStatus >= 0 ? String(data[r][iStatus] || 'ACTIVE') : 'ACTIVE';
    if (st === 'VOID') { skipped.push({ docNo: dNo, reason: 'ALREADY_VOID' }); continue; }
    const keySo = iSo >= 0 ? String(data[r][iSo] || '').trim().toUpperCase() : '';
    const keyJob = iJob >= 0 ? String(data[r][iJob] || '').trim() : '';
    const dType = iType >= 0 ? String(data[r][iType] || 'TAX_INVOICE').trim().toUpperCase() : 'TAX_INVOICE';
    const grpKey = (keySo || keyJob) ? (dType + '|' + (keySo || keyJob)) : '';
    if (!grpKey || !(remainingCount[grpKey] >= 1)) {
      skipped.push({ docNo: dNo, reason: 'NO_REMAINING_ACTIVE_COPY' });
      continue;
    }
    sh.getRange(r + 1, iStatus + 1).setValue('VOID');
    if (iReason >= 0) sh.getRange(r + 1, iReason + 1).setValue(reason);
    if (iVoidBy >= 0) sh.getRange(r + 1, iVoidBy + 1).setValue(sess.userId);
    if (iVoidAt >= 0) sh.getRange(r + 1, iVoidAt + 1).setValue(nowIso);
    voided.push(dNo);
    touchedJobs.push({ docNo: dNo, srcJobId: keyJob, soNo: keySo });
  }

  touchedJobs.forEach(t => syncJobLinkedDocAfterVoid_(wb5, t.docNo, t.srcJobId, t.soNo));
  if (voided.length) {
    refreshTaxMonthlySummarySafe_(wb5);
    try { appendAuditLog_(sess, 'VOID_DUPLICATE_DOCUMENTS', 'DOCUMENT', voided.join(','), { voidedCount: voided.length, skippedCount: skipped.length, reason }); } catch (_) {}
  }
  return { ok: true, voidedCount: voided.length, voided, skipped };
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

  // Add to every active vehicle in Vehicle_Cap_Config (WB2) & Vehicle_Stock_Balance (WB6/WB2)
  const vehicles = sheetToObjects_(wb2.getSheetByName('Vehicles')).filter(v => v.Plate_No);
  const shCap = wb2.getSheetByName('Vehicle_Cap_Config');
  const shBal = getVanStockWb_(wb2).getSheetByName('Vehicle_Stock_Balance');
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
    const jd = normalizeDateStr_(j.Service_Date);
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

  const jobs = sheetToObjects_(wb3.getSheetByName('Jobs_Header')).filter(j => j.Job_ID && j.Review_Status !== 'VOID' && j.Review_Status !== 'PRE_INSTALL' && String(j.Plate_No || '').toUpperCase() !== 'DEMO-TEST');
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
function handleGetMyVanStock_(sess, payload) {
  const wb2 = openWbCached_(WB_IDS.INVENTORY);
  const vanWb = getVanStockWb_(wb2);
  const effectivePlate = resolveEffectivePlate_(sess, payload.plate);
  const all = sheetToObjects_(vanWb.getSheetByName('Vehicle_Stock_Balance')).filter(r => r.Plate_No === effectivePlate);
  return { ok: true, plate: effectivePlate, stock: all };
}

function handleGetInventoryMatrix_() {
  const wb2 = openWbCached_(WB_IDS.INVENTORY);
  const vanWb = getVanStockWb_(wb2);
  return {
    ok: true,
    warehouse: sheetToObjects_(wb2.getSheetByName('Warehouse_Stock')).filter(w => w.Stock_SKU),
    vanBalances: sheetToObjects_(vanWb.getSheetByName('Vehicle_Stock_Balance')).filter(r => r.Plate_No && r.Stock_SKU),
    vanSheetGids: getVanSheetGidsMap_(wb2, vanWb)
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
  const wb2 = openWbCached_(WB_IDS.INVENTORY);
  const wb3 = openWbCached_(WB_IDS.JOBS);
  const allJobs = sheetToObjects_(wb3.getSheetByName('Jobs_Header')).filter(j => j.Job_ID);
  const jobs = allJobs.filter(j => String(j.Plate_No || '').toUpperCase() !== 'DEMO-TEST');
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
    recentJobs: allJobs.slice(-10).reverse(),
    lowStock: lowStock.slice(0, 12)
  };
}

function deleteRowsMatchingCol_(sh, colName, targetVal) {
  if (!sh || sh.getLastRow() < 2) return 0;
  const data = sh.getDataRange().getValues();
  const idx = data[0].indexOf(colName);
  if (idx < 0) return 0;
  let removed = 0;
  for (let r = data.length - 1; r >= 1; r--) {
    if (String(data[r][idx]).trim() === String(targetVal).trim()) {
      sh.deleteRow(r + 1);
      removed++;
    }
  }
  return removed;
}

function handleDeleteJob_(sess, payload) {
  const jobId = String(payload.jobId || '').trim();
  if (!jobId) return { ok: false, error: 'Missing jobId' };
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const shH = wb3.getSheetByName('Jobs_Header');
  const data = shH.getDataRange().getValues();
  const hdr = data[0];
  let found = null;
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim() === jobId) {
      found = {};
      hdr.forEach((h, i) => { found[h] = data[r][i]; });
      break;
    }
  }
  if (!found) return { ok: false, error: 'ไม่พบใบงานที่ต้องการลบ' };

  const plate = String(found.Plate_No || '').trim();
  const oldStatus = String(found.Review_Status || '').trim();

  // Refund stock if job was not already VOID or PRE_INSTALL
  if (oldStatus !== 'VOID' && oldStatus !== 'PRE_INSTALL' && plate) {
    const whCostMap = buildVanUnitCostMap_(wb2);
    const shUsage = wb3.getSheetByName('Job_Material_Usage');
    const usageRows = shUsage ? sheetToObjects_(shUsage).filter(u => String(u.Job_ID) === jobId && u.Stock_SKU) : [];
    if (usageRows.length > 0) {
      usageRows.forEach(u => {
        const q = Number(u.Actual_Used_Qty || 0);
        const fq = Number(u.Free_Package_Qty || 0);
        const bq = Number(u.Billed_Extra_Qty || 0);
        if (q > 0) adjustVanBalance_(wb2, plate, u.Stock_SKU, 'Total_Job_Used', -q, q, 'JOB_DELETE_REFUND', jobId, sess.userId, whCostMap[itSku_(u)] || 0, payload.reason || 'DELETE_JOB', { freeDelta: -fq, billedDelta: -bq });
      });
    } else {
      sheetToObjects_(wb3.getSheetByName('Job_Items')).filter(it => String(it.Job_ID) === jobId && it.Stock_SKU).forEach(it => {
        const q = Number(it.Qty || 0);
        if (q > 0) adjustVanBalance_(wb2, plate, it.Stock_SKU, 'Total_Job_Used', -q, q, 'JOB_DELETE_REFUND', jobId, sess.userId, whCostMap[it.Stock_SKU] || 0, payload.reason || 'DELETE_JOB');
      });
    }
    try { syncSingleVanSheetTab_(wb2, plate, false); } catch (_) {}
  }

  // Permanently delete rows from job tables
  deleteRowsMatchingCol_(wb3.getSheetByName('Job_Items'), 'Job_ID', jobId);
  deleteRowsMatchingCol_(wb3.getSheetByName('Digital_Forms'), 'Job_ID', jobId);
  deleteRowsMatchingCol_(wb3.getSheetByName('Job_Material_Usage'), 'Job_ID', jobId);
  deleteRowsMatchingCol_(wb3.getSheetByName('Feishu_QA_Export'), 'Job_ID', jobId);
  deleteRowsMatchingCol_(shH, 'Job_ID', jobId);

  appendAudit_(sess, 'DELETE_JOB', 'JOB', jobId, {
    soNumber: found.SO_Number,
    plateNo: plate,
    grandTotal: found.Grand_Total,
    reason: payload.reason || ''
  });
  return { ok: true, jobId, soNumber: found.SO_Number };
}

function handleReviewJob_(sess, payload) {
  if (payload.status === 'VOID') requireManager_(sess);
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const shH = wb3.getSheetByName('Jobs_Header');
  ensureHeaders_(shH, ['QA_Result', 'QA_Not_Pass_Reason', 'Old_Unit_Cx']);
  const data = shH.getDataRange().getValues();
  const hdr = data[0];
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === payload.jobId) {
      const oldStatus = String(data[r][hdr.indexOf('Review_Status')]);
      const plate = String(data[r][hdr.indexOf('Plate_No')]);
      shH.getRange(r + 1, hdr.indexOf('Review_Status') + 1).setValue(payload.status);
      shH.getRange(r + 1, hdr.indexOf('Reviewed_By') + 1).setValue(sess.userId);
      shH.getRange(r + 1, hdr.indexOf('Reviewed_At') + 1).setValue(new Date().toISOString());
      const qaResultVal = payload.qaResult || (payload.status === 'APPROVED' ? 'Pass' : (payload.status === 'QA_NOT_PASS' ? 'Not Pass' : ''));
      const qaReasonVal = payload.status === 'QA_NOT_PASS' ? String(payload.qaNotPassReason || '') : (payload.status === 'APPROVED' ? '' : undefined);
      if (qaResultVal && hdr.indexOf('QA_Result') >= 0) shH.getRange(r + 1, hdr.indexOf('QA_Result') + 1).setValue(qaResultVal);
      if (qaReasonVal !== undefined && hdr.indexOf('QA_Not_Pass_Reason') >= 0) shH.getRange(r + 1, hdr.indexOf('QA_Not_Pass_Reason') + 1).setValue(qaReasonVal);
      if (qaResultVal) {
        try {
          var shFq = wb3.getSheetByName('Feishu_QA_Export');
          if (shFq && shFq.getLastRow() >= 2) {
            ensureHeaders_(shFq, ['Old Unit from Cx', 'QA Result', 'QA Not Pass Reason']);
            var fqData = shFq.getDataRange().getValues();
            var fqHdr = fqData[0];
            var iJob = fqHdr.indexOf('Job_ID');
            var iQr = fqHdr.indexOf('QA Result');
            var iQn = fqHdr.indexOf('QA Not Pass Reason');
            for (var fr = 1; fr < fqData.length; fr++) {
              if (String(fqData[fr][iJob]) === String(payload.jobId)) {
                if (iQr >= 0) shFq.getRange(fr + 1, iQr + 1).setValue(qaResultVal);
                if (iQn >= 0) shFq.getRange(fr + 1, iQn + 1).setValue(qaReasonVal || '');
              }
            }
          }
        } catch (_) {}
      }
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

function upsertJobMediaTagInSheets_(wb3, jobId, soNumber, tag, label, mediaUrl, mediaType) {
  var cleanTag = String(tag || '').trim();
  var cleanUrl = String(mediaUrl || '').trim();
  if (!jobId || !cleanTag || !cleanUrl) return false;

  // 1. Update Digital_Forms.Photos_JSON (+ Survey_Photo_URL if SURVEY_PHOTO)
  var shF = wb3.getSheetByName('Digital_Forms');
  if (shF && shF.getLastRow() >= 2) {
    var fData = shF.getDataRange().getValues();
    var fHdr = fData[0];
    var iFJob = fHdr.indexOf('Job_ID');
    var iFSo = fHdr.indexOf('SO_Number');
    var iFPhotos = fHdr.indexOf('Photos_JSON');
    var iFSurvey = fHdr.indexOf('Survey_Photo_URL');
    var foundFormRow = -1;
    for (var r = fData.length - 1; r >= 1; r--) {
      if (String(fData[r][iFJob]) === String(jobId) || (soNumber && iFSo >= 0 && String(fData[r][iFSo]) === String(soNumber))) {
        foundFormRow = r + 1;
        var arr = [];
        try { arr = JSON.parse(String(fData[r][iFPhotos] || '[]')); } catch (_) { arr = []; }
        if (!Array.isArray(arr)) arr = [];
        var entry = {
          tag: cleanTag,
          label: String(label || cleanTag),
          type: String(mediaType || (cleanTag === 'CLEANING_VIDEO' && cleanUrl.indexOf('drive.google.com/file/d/') >= 0 ? 'video' : 'image')),
          url: cleanUrl
        };
        var idx = -1;
        for (var k = 0; k < arr.length; k++) {
          if (arr[k] && arr[k].tag === cleanTag) { idx = k; break; }
        }
        if (idx >= 0) arr[idx] = Object.assign({}, arr[idx], entry);
        else arr.push(entry);
        if (iFPhotos >= 0) shF.getRange(foundFormRow, iFPhotos + 1).setValue(JSON.stringify(arr));
        if (cleanTag === 'SURVEY_PHOTO' && iFSurvey >= 0) shF.getRange(foundFormRow, iFSurvey + 1).setValue(cleanUrl);
        break;
      }
    }
    if (foundFormRow < 0 && iFPhotos >= 0) {
      var nowIso = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
      appendByHeader_(shF, fHdr, {
        Job_ID: jobId,
        SO_Number: soNumber || '',
        Photos_JSON: JSON.stringify([{ tag: cleanTag, label: String(label || cleanTag), type: String(mediaType || 'image'), url: cleanUrl }]),
        Submitted_At: nowIso
      });
    }
  }

  // 2. Update Jobs_Header.Slip_Drive_URL if SLIP
  if (cleanTag === 'SLIP') {
    var shH = wb3.getSheetByName('Jobs_Header');
    if (shH && shH.getLastRow() >= 2) {
      var hData = shH.getDataRange().getValues();
      var hHdr = hData[0];
      var iSlip = hHdr.indexOf('Slip_Drive_URL');
      if (iSlip >= 0) {
        for (var hr = 1; hr < hData.length; hr++) {
          if (String(hData[hr][0]) === String(jobId)) {
            shH.getRange(hr + 1, iSlip + 1).setValue(cleanUrl);
            break;
          }
        }
      }
    }
  }

  // 3. Update Feishu_QA_Export matching column
  var tagToFeishuCol = {
    'MI_HOME_APP': 'Connected to Mi Home App？',
    'SURVEY_PHOTO': 'SatisfactionForm',
    'RISK_WAIVER_IMG': 'Service Order Signature',
    'LINE_OA_PHOTO': 'Phone number on the User Manual',
    'CLEANING_VIDEO': 'Video of cleaning the room',
    'SERVICE_CHARGE_IMG': 'Service Charge Form',
    'SLIP': 'Invoice No',
    'IDU_16C': 'IDU (AC)',
    'ODU_WIDE': 'ODU (AC)',
    'VACUUM_APP': 'Vacuum (AC)',
    'REMOTE_SN': 'SN (AC/Product)',
    'PRODUCT_SN': 'SN (AC/Product)'
  };
  var targetCol = tagToFeishuCol[cleanTag] || '';
  var shFq = wb3.getSheetByName('Feishu_QA_Export');
  if (shFq && shFq.getLastRow() >= 2 && targetCol) {
    var fqData = shFq.getDataRange().getValues();
    var fqHdr = fqData[0];
    var iFqJob = fqHdr.indexOf('Job_ID');
    var iFqSo = fqHdr.indexOf('SO_Number');
    var iTarget = fqHdr.indexOf(targetCol);
    if (iTarget >= 0) {
      for (var fr = fqData.length - 1; fr >= 1; fr--) {
        if ((iFqJob >= 0 && String(fqData[fr][iFqJob]) === String(jobId)) || (soNumber && iFqSo >= 0 && String(fqData[fr][iFqSo]) === String(soNumber))) {
          shFq.getRange(fr + 1, iTarget + 1).setValue(cleanUrl);
          break;
        }
      }
    }
  }
  return true;
}

function handleReplaceJobMedia_(sess, payload) {
  var jobId = String(payload.jobId || '').trim();
  var soNumber = String(payload.soNumber || '').trim();
  var tag = String(payload.tag || '').trim();
  var mediaUrl = String(payload.url || '').trim();
  var label = String(payload.label || tag);
  var mediaType = String(payload.type || 'image');
  if (!jobId || !tag || !mediaUrl) return { ok: false, error: 'ข้อมูลไม่ครบ (jobId, tag, url)' };
  var wb3 = openWbCached_(WB_IDS.JOBS);
  upsertJobMediaTagInSheets_(wb3, jobId, soNumber, tag, label, mediaUrl, mediaType);
  appendAudit_(sess, 'REPLACE_JOB_MEDIA', 'JOB', jobId, { soNumber: soNumber, tag: tag, type: mediaType, url: mediaUrl });
  return { ok: true, jobId: jobId, tag: tag, url: mediaUrl };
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
      // Delegate full item, total & van stock recalculation to handleAdminUpdateJob_ while preserving tech auth
      const delegated = handleAdminUpdateJob_(
        { userId: sess.userId, fullName: sess.fullName, role: 'MANAGER' },
        {
          jobId: payload.jobId,
          serviceDate: payload.serviceDate || normalizeDateStr_(data[r][hdr.indexOf('Service_Date')]),
          customerName: payload.customerName,
          customerPhone: payload.customerPhone,
          extraDiscount: payload.extraDiscount,
          discountNote: payload.discountNote,
          items: Array.isArray(payload.items) ? payload.items : undefined,
          serviceChargeImgUrl: payload.serviceChargeImgUrl || ''
        }
      );
      shH.getRange(r + 1, hdr.indexOf('Edit_Code') + 1).setValue(String(Math.floor(100000 + Math.random() * 900000)));
      appendAudit_(sess, 'EDIT_JOB', 'JOB', payload.jobId, { itemsCount: (payload.items || []).length, serviceDate: payload.serviceDate || '' });
      return delegated && delegated.ok ? delegated : { ok: true };
    }
  }
  return { ok: false, error: 'Job not found' };
}

function handleTechUpdateJobDate_(sess, payload) {
  const jobId = String(payload.jobId || '').trim();
  const newDate = normalizeDateStr_(payload.serviceDate);
  if (!jobId || !newDate) return { ok: false, error: 'กรุณาระบุใบงานและวันที่ให้ถูกต้อง' };
  const wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  const shH = wb3.getSheetByName('Jobs_Header');
  const data = shH.getDataRange().getValues();
  const hdr = data[0];
  const isAdm = normalizeUserRole_(sess.userId, sess.role) !== 'TECHNICIAN';
  const iTech = hdr.indexOf('Tech_ID');
  const iPlate = hdr.indexOf('Plate_No');
  const iStatus = hdr.indexOf('Review_Status');
  const iSo = hdr.indexOf('SO_Number');
  const iDate = hdr.indexOf('Service_Date');
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === jobId) {
      const st = String(data[r][iStatus] || '');
      if (!isAdm && (st === 'VOID' || st === 'INVOICED')) {
        return { ok: false, error: 'ใบงานที่ออกใบกำกับภาษีแล้วหรือยกเลิกแล้ว กรุณาแจ้งแอดมินแก้ไข' };
      }
      if (!isAdm) {
        const sameTech = String(data[r][iTech] || '') === String(sess.userId || '');
        const samePlate = sess.defaultPlate && String(data[r][iPlate] || '') === String(sess.defaultPlate);
        if (!sameTech && !samePlate) {
          return { ok: false, error: 'FORBIDDEN: คุณแก้ไขได้เฉพาะใบงานของทีมตัวเอง' };
        }
      }
      const oldDate = normalizeDateStr_(data[r][iDate]);
      const soNo = String(data[r][iSo] || '');
      if (iDate >= 0) shH.getRange(r + 1, iDate + 1).setNumberFormat('@').setValue("'" + newDate);
      syncLinkedDatesForJob_(wb3, jobId, soNo, newDate, false);
      appendAudit_(sess, 'TECH_UPDATE_JOB_DATE', 'JOB', jobId, { soNumber: soNo, oldDate: oldDate, newDate: newDate });
      return { ok: true, jobId: jobId, soNumber: soNo, serviceDate: newDate };
    }
  }
  return { ok: false, error: 'ไม่พบใบงาน ' + jobId };
}

function handleGetTransfers_(sess, payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  let rows = sheetToObjects_(wb2.getSheetByName('Stock_Transfer_TF')).filter(t => t.TF_No);
  const role = normalizeUserRole_(sess.userId, sess.role);
  if (role === 'TECHNICIAN' && sess.defaultPlate) {
    rows = rows.filter(t => t.Plate_No === sess.defaultPlate);
  } else if (payload.plate) {
    rows = rows.filter(t => t.Plate_No === payload.plate);
  }
  return { ok: true, transfers: rows.reverse() };
}

function handleRequestTransfer_(sess, payload) {
  const wb2 = SpreadsheetApp.openById(WB_IDS.INVENTORY);
  const effectivePlate = resolveEffectivePlate_(sess, payload.plate);
  const tfNo = nextSeq_('SEQ_TF', 'TF');
  wb2.getSheetByName('Stock_Transfer_TF').appendRow([
    tfNo, todayIso_(), payload.type || 'REQUEST', effectivePlate, sess.userId, sess.fullName,
    JSON.stringify(payload.items || []), (payload.items || []).length, 'PENDING', payload.note || '', '', '', '', ''
  ]);
  return { ok: true, tfNo, plate: effectivePlate };
}

function handleApproveTransfer_(sess, payload) {
  const wb2 = openWbCached_(WB_IDS.INVENTORY);
  const sh = wb2.getSheetByName('Stock_Transfer_TF');
  const data = sh.getDataRange().getValues();
  const hdr = data[0];
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]) === payload.tfNo) {
      const prevStatus = String(data[r][hdr.indexOf('Status')] || '');
      const st = payload.decision === 'REJECT' ? 'REJECTED' : (payload.instantReceive ? 'RECEIVED' : 'APPROVED');
      if (Array.isArray(payload.adjustedItems) && payload.adjustedItems.length && prevStatus !== 'RECEIVED') {
        const cleanItems = payload.adjustedItems.map(it => ({
          sku: String(it.sku || '').trim().toUpperCase(),
          name: String(it.name || it.sku || ''),
          qty: round2_(Math.max(0, Number(it.qty || 0))),
          unit: String(it.unit || 'ชิ้น')
        })).filter(it => it.sku && it.qty > 0);
        const iJson = hdr.indexOf('Items_JSON');
        const iTot = hdr.indexOf('Total_Items');
        if (iJson >= 0) {
          sh.getRange(r + 1, iJson + 1).setValue(JSON.stringify(cleanItems));
          data[r][iJson] = JSON.stringify(cleanItems);
        }
        if (iTot >= 0) {
          sh.getRange(r + 1, iTot + 1).setValue(cleanItems.length);
          data[r][iTot] = cleanItems.length;
        }
      }
      if (payload.adminNote != null && hdr.indexOf('Note') >= 0) {
        const prevNote = String(data[r][hdr.indexOf('Note')] || '').trim();
        const addNote = String(payload.adminNote || '').trim();
        if (addNote) sh.getRange(r + 1, hdr.indexOf('Note') + 1).setValue(prevNote ? (prevNote + ' | Mgr: ' + addNote) : ('Mgr: ' + addNote));
      }
      sh.getRange(r + 1, hdr.indexOf('Status') + 1).setValue(st);
      sh.getRange(r + 1, hdr.indexOf('Approved_By') + 1).setValue(sess.userId);
      sh.getRange(r + 1, hdr.indexOf('Approved_At') + 1).setValue(new Date().toISOString());
      if (st === 'RECEIVED' && prevStatus !== 'RECEIVED') {
        if (hdr.indexOf('Received_At') >= 0) sh.getRange(r + 1, hdr.indexOf('Received_At') + 1).setValue(new Date().toISOString());
        applyReceivedTransferToStock_(wb2, data[r], hdr, sess.userId);
      }
      appendAudit_(sess, 'DECIDE_TRANSFER', 'TRANSFER', payload.tfNo, { status: st, adjusted: Boolean(payload.adjustedItems) });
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
  const wb2 = openWbCached_(WB_IDS.INVENTORY);
  let rows = sheetToObjects_(wb2.getSheetByName('Stock_Ledger')).filter(r => r.Ledger_ID);
  if (payload.location) rows = rows.filter(r => r.Location === payload.location);
  if (payload.moveType) rows = rows.filter(r => String(r.Move_Type || '') === String(payload.moveType));
  if (payload.sku) {
    const q = String(payload.sku).trim().toUpperCase();
    rows = rows.filter(r =>
      String(r.Stock_SKU || '').toUpperCase().indexOf(q) >= 0 ||
      String(r.Ref_Doc_No || '').toUpperCase().indexOf(q) >= 0 ||
      String(r.Item_Name || '').toUpperCase().indexOf(q) >= 0 ||
      String(r.Note || '').toUpperCase().indexOf(q) >= 0
    );
  }
  if (payload.dateFrom) rows = rows.filter(r => normalizeDateStr_(r.Timestamp) >= normalizeDateStr_(payload.dateFrom));
  if (payload.dateTo) rows = rows.filter(r => normalizeDateStr_(r.Timestamp) <= normalizeDateStr_(payload.dateTo));
  const lim = Math.min(5000, Math.max(100, Number(payload.limit || 2500)));
  return { ok: true, ledger: rows.reverse().slice(0, lim) };
}

function handleGetStockUsageReport_(payload) {
  const wb2 = openWbCached_(WB_IDS.INVENTORY);
  const wb3 = openWbCached_(WB_IDS.JOBS);
  const vanWb = getVanStockWb_(wb2);

  const whList = sheetToObjects_(wb2.getSheetByName('Warehouse_Stock')).filter(r => r.Stock_SKU);
  const whMap = {};
  whList.forEach(w => {
    const sku = String(w.Stock_SKU || '').trim();
    const conv = Number(w.Conversion_Factor || 1);
    const whCost = Number(w.WH_Unit_Cost || 0);
    const vanCost = Number(w.Van_Unit_Cost || (conv > 0 ? round2_(whCost / conv) : whCost));
    whMap[sku] = {
      sku: sku,
      name: String(w.Item_Name || w.Item_Name_TH || sku),
      whUnit: String(w.Unit || 'ชิ้น'),
      vanUnit: String(w.Van_Unit || w.Unit || 'ชิ้น'),
      conv: conv,
      whQty: round2_(Number(w.Current_Qty || 0)),
      reorderPoint: round2_(Number(w.Reorder_Point || 0)),
      whCost: whCost,
      vanCost: vanCost
    };
  });

  // Build voided job set + job lookup from Jobs_Header
  const shH = wb3.getSheetByName('Jobs_Header');
  const jobsMap = {};
  const voidJobIds = {};
  if (shH && shH.getLastRow() >= 2) {
    sheetToObjects_(shH).forEach(j => {
      const jid = String(j.Job_ID || '').trim();
      if (!jid) return;
      jobsMap[jid] = j;
      if (String(j.Review_Status || '').toUpperCase() === 'VOID') voidJobIds[jid] = true;
    });
  }

  const dFrom = payload.dateFrom ? normalizeDateStr_(payload.dateFrom) : '';
  const dTo = payload.dateTo ? normalizeDateStr_(payload.dateTo) : '';
  const plateFilter = String(payload.plate || '').trim();

  const rows = [];
  const seenKeys = {};

  // 1. Primary source: Job_Material_Usage (exact Free vs Billed split)
  const shMu = wb3.getSheetByName('Job_Material_Usage');
  if (shMu && shMu.getLastRow() >= 2) {
    sheetToObjects_(shMu).forEach(u => {
      const sku = String(u.Stock_SKU || '').trim();
      const qty = round2_(Number(u.Actual_Used_Qty || 0));
      if (!sku || !(qty > 0)) return;
      const jid = String(u.Job_ID || '').trim();
      if (jid && voidJobIds[jid]) return;

      const jobRec = jid ? jobsMap[jid] : null;
      const dt = normalizeDateStr_(u.Service_Date || (jobRec && jobRec.Service_Date) || u.Confirmed_At);
      const plate = String(u.Plate_No || (jobRec && jobRec.Plate_No) || '').trim();
      if (dFrom && dt && dt < dFrom) return;
      if (dTo && dt && dt > dTo) return;
      if (plateFilter && plate !== plateFilter) return;

      const meta = whMap[sku] || {};
      const uCost = Number(u.Unit_Cost_Snapshot || 0) || Number(meta.vanCost || 0);
      const tCost = Number(u.Total_Cost || 0) || round2_(qty * uCost);
      const freeQty = round2_(Number(u.Free_Package_Qty || 0));
      const billedQty = round2_(Number(u.Billed_Extra_Qty || 0));

      if (jid) seenKeys[jid + '|' + sku] = true;
      rows.push({
        date: dt,
        jobId: jid,
        soNumber: String(u.SO_Number || (jobRec && jobRec.SO_Number) || '').trim(),
        plate: plate || 'ไม่ระบุรถ',
        category: String(u.Category || (jobRec && jobRec.Category) || '').trim(),
        techId: String(u.Tech_ID || (jobRec && jobRec.Tech_ID) || '').trim(),
        techName: String(u.Tech_Name || (jobRec && jobRec.Tech_Name) || '').trim(),
        sku: sku,
        itemName: String(u.Item_Name || meta.name || sku),
        unit: String(u.Unit || meta.vanUnit || 'ชิ้น'),
        freeQty: freeQty,
        billedQty: billedQty,
        actualQty: qty,
        unitCost: round2_(uCost),
        totalCost: round2_(tCost),
        source: 'USAGE_LOG'
      });
    });
  }

  // 2. Fallback for older jobs recorded only in Stock_Ledger
  const shLed = wb2.getSheetByName('Stock_Ledger');
  if (shLed && shLed.getLastRow() >= 2) {
    sheetToObjects_(shLed).forEach(r => {
      const mt = String(r.Move_Type || '').trim();
      if (mt !== 'JOB_ACTUAL_USE' && mt !== 'JOB_USE') return;
      const sku = String(r.Stock_SKU || '').trim();
      const qty = round2_(Math.abs(Number(r.Qty_Delta || 0)));
      if (!sku || !(qty > 0)) return;
      const refId = String(r.Ref_Doc_No || '').trim();
      if (refId && (voidJobIds[refId] || seenKeys[refId + '|' + sku])) return;

      const jobRec = refId ? jobsMap[refId] : null;
      const dt = normalizeDateStr_((jobRec && jobRec.Service_Date) || r.Timestamp);
      const plate = String(r.Location || (jobRec && jobRec.Plate_No) || '').trim();
      if (dFrom && dt && dt < dFrom) return;
      if (dTo && dt && dt > dTo) return;
      if (plateFilter && plate !== plateFilter) return;

      const meta = whMap[sku] || {};
      const uCost = Number(r.Unit_Cost_Snapshot || 0) || Number(meta.vanCost || 0);
      const tCost = Math.abs(Number(r.Total_Cost || 0)) || round2_(qty * uCost);

      rows.push({
        date: dt,
        jobId: refId,
        soNumber: String((jobRec && jobRec.SO_Number) || refId).trim(),
        plate: plate || 'ไม่ระบุรถ',
        category: String((jobRec && jobRec.Category) || '').trim(),
        techId: String((jobRec && jobRec.Tech_ID) || r.Actor_ID || '').trim(),
        techName: String((jobRec && jobRec.Tech_Name) || r.Actor_ID || '').trim(),
        sku: sku,
        itemName: String(r.Item_Name || meta.name || sku),
        unit: String(r.Unit || meta.vanUnit || 'ชิ้น'),
        freeQty: 0,
        billedQty: 0,
        actualQty: qty,
        unitCost: round2_(uCost),
        totalCost: round2_(tCost),
        source: 'LEDGER'
      });
    });
  }

  rows.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.soNumber || '').localeCompare(String(a.soNumber || '')));

  const vanBalances = sheetToObjects_(vanWb.getSheetByName('Vehicle_Stock_Balance')).filter(r => r.Plate_No && r.Stock_SKU);
  return {
    ok: true,
    rows: rows,
    warehouse: whList,
    vanBalances: vanBalances
  };
}

function handleUpdateVehicleCap_(sess, payload) {
  const wb2 = openWbCached_(WB_IDS.INVENTORY);
  const sh = getVanStockWb_(wb2).getSheetByName('Vehicle_Stock_Balance');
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
  const wb2 = openWbCached_(WB_IDS.INVENTORY);
  const vanWb = getVanStockWb_(wb2);
  return { ok: true, audits: sheetToObjects_(vanWb.getSheetByName('Stock_Audit')).filter(a => a.Audit_ID).reverse().slice(0, 800) };
}

function handleSaveVehicle_(sess, payload) {
  const wb2 = openWbCached_(WB_IDS.INVENTORY);
  const vanWb = getVanStockWb_(wb2);
  const shV = wb2.getSheetByName('Vehicles');
  ensureHeaders_(shV, ['Driver_Name', 'Phone', 'Status', 'Note']);
  const plate = String(payload.plate || '').trim();
  if (!plate) return { ok: false, error: 'กรุณาระบุทะเบียนรถ' };
  const oldPlate = String(payload.oldPlate || '').trim();
  const vehicleId = String(payload.vehicleId || '').trim();
  const site = String(payload.site || 'Bangna 邦纳').trim();
  const driver = String(payload.driverName || '').trim();
  const phone = formatPhoneForSheet_(payload.phone || '');
  const status = String(payload.status || 'ใช้งาน').trim();
  const note = String(payload.note || ('Updated by ' + sess.userId)).trim();

  const vData = shV.getDataRange().getValues();
  const vHdr = vData[0];
  let editRow = -1;
  let actualOldPlate = oldPlate;
  for (let r = 1; r < vData.length; r++) {
    const rId = String(vData[r][0] || '').trim();
    const rPlate = String(vData[r][1] || '').trim();
    if ((vehicleId && rId === vehicleId) || (oldPlate && rPlate === oldPlate) || (!vehicleId && !oldPlate && rPlate === plate)) {
      editRow = r + 1;
      actualOldPlate = rPlate;
      break;
    }
  }

  if (editRow > 0) {
    writeRowByHeader_(shV, editRow, vHdr, {
      Plate_No: plate,
      Site: site,
      Driver_Name: driver,
      Phone: phone,
      Status: status,
      Note: note
    });
    if (actualOldPlate && actualOldPlate !== plate) {
      [vanWb.getSheetByName('Vehicle_Stock_Balance'), wb2.getSheetByName('Vehicle_Cap_Config')].forEach(sh => {
        if (!sh || sh.getLastRow() < 2) return;
        const vals = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
        for (let i = 0; i < vals.length; i++) {
          if (String(vals[i][0]).trim() === actualOldPlate) sh.getRange(i + 2, 1).setValue(plate);
        }
      });
      const oldTab = vanWb.getSheetByName(actualOldPlate);
      if (oldTab && !vanWb.getSheetByName(plate)) oldTab.setName(plate);
    }
    try { syncSingleVanSheetTab_(wb2, plate, false); } catch (_) {}
    appendAudit_(sess, 'UPDATE_VEHICLE', 'VEHICLE', plate, { oldPlate: actualOldPlate, site, status });
    return { ok: true, plate, updated: true };
  }

  const nextId = 'VEH-' + String(shV.getLastRow()).padStart(2, '0');
  appendByHeader_(shV, vHdr, {
    Vehicle_ID: nextId,
    Plate_No: plate,
    Site: site,
    Driver_Name: driver,
    Phone: phone,
    Status: status,
    Note: note
  });
  const whRows = sheetToObjects_(wb2.getSheetByName('Warehouse_Stock')).filter(w => w.Stock_SKU);
  const shBal = vanWb.getSheetByName('Vehicle_Stock_Balance');
  const existing = sheetToObjects_(shBal).some(b => String(b.Plate_No) === plate);
  if (!existing && whRows.length) {
    whRows.forEach(w => {
      const cap = 20;
      shBal.appendRow([plate, w.Stock_SKU, w.Item_Name_TH, w.Van_Unit || w.Unit || 'ชิ้น', 0, 0, 0, 0, 0, 0, cap, cap, 'ปกติ']);
    });
  }
  try { syncSingleVanSheetTab_(wb2, plate, false); } catch (_) {}
  appendAudit_(sess, 'CREATE_VEHICLE', 'VEHICLE', plate, { vehicleId: nextId, site, status });
  return { ok: true, plate, created: true };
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
  const sh = getVanStockWb_(wb2).getSheetByName('Vehicle_Stock_Balance');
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
    const sh = getSystemWb_().getSheetByName('Audit_Log');
    const id = 'LOG-' + String(sh.getLastRow()).padStart(6, '0');
    sh.appendRow([id, Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'"), sess.userId, sess.role, action, targetType, targetId, JSON.stringify(details || {})]);
  } catch (e) {}
}

function getConfigMap_() {
  const sh = getSystemWb_().getSheetByName('Company_Config');
  const map = {};
  sh.getDataRange().getValues().slice(1).forEach(r => { if (r[0]) map[String(r[0]).trim()] = r[1]; });
  return map;
}

function setConfigKey_(key, val, desc) {
  const sh = getSystemWb_().getSheetByName('Company_Config');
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

function nextCompactDocSeq_(key, prefix) {
  const cfg = getConfigMap_();
  const ym = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyMM');
  const monthKey = key + '_' + ym;
  const n = Number(cfg[monthKey] || 0) + 1;
  setConfigKey_(monthKey, n);
  return prefix + ym + String(n).padStart(4, '0');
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

var DATE_ONLY_COLS_ = {
  Service_Date: 1, Doc_Date: 1, Audit_Date: 1, Date: 1,
  Transfer_Date: 1, Pay_Date: 1, Cheque_Date: 1
};

function formatDateForSheet_(v) {
  var s = normalizeDateStr_(v);
  return s ? "'" + s : '';
}

function sheetToObjects_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  const data = sh.getDataRange().getValues();
  const hdr = data[0].map(h => String(h || '').trim());
  return data.slice(1).map(r => {
    const obj = {};
    hdr.forEach((h, i) => {
      if (!h) return;
      const val = r[i];
      if (val instanceof Date && !isNaN(val.getTime())) {
        if (DATE_ONLY_COLS_[h] || Utilities.formatDate(val, 'Asia/Bangkok', 'HH:mm:ss') === '00:00:00') {
          obj[h] = Utilities.formatDate(val, 'Asia/Bangkok', 'yyyy-MM-dd');
        } else {
          obj[h] = Utilities.formatDate(val, 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
        }
      } else if (DATE_ONLY_COLS_[h] && typeof val === 'string' && val) {
        obj[h] = normalizeDateStr_(val);
      } else {
        obj[h] = val;
      }
    });
    return obj;
  });
}

function appendByHeader_(sh, hdr, obj) {
  sh.appendRow(hdr.map(h => {
    if (obj[h] === undefined) return '';
    if (DATE_ONLY_COLS_[h] && obj[h]) return formatDateForSheet_(obj[h]);
    return obj[h];
  }));
}

function writeRowByHeader_(sh, rowNum, hdr, obj) {
  hdr.forEach((h, i) => {
    if (obj[h] !== undefined) {
      var cell = sh.getRange(rowNum, i + 1);
      if (DATE_ONLY_COLS_[h] && obj[h]) {
        cell.setNumberFormat('@').setValue(formatDateForSheet_(obj[h]));
      } else {
        cell.setValue(obj[h]);
      }
    }
  });
}

function getOrCreateSubFolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function normalizeDateStr_(v) {
  if (v == null || v === '') return '';
  if (v instanceof Date && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, 'Asia/Bangkok', 'yyyy-MM-dd');
  }
  var s = String(v).trim().replace(/^'+/, '');
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    var dt = new Date(s);
    if (!isNaN(dt.getTime())) return Utilities.formatDate(dt, 'Asia/Bangkok', 'yyyy-MM-dd');
  }
  var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
  var dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmy) return dmy[3] + '-' + ('0' + dmy[2]).slice(-2) + '-' + ('0' + dmy[1]).slice(-2);
  return s.slice(0, 10);
}

function syncLinkedDatesForJob_(wb3, jobId, soNumber, newDate, syncDocs) {
  var cleanDate = normalizeDateStr_(newDate);
  if (!cleanDate) return;
  var soKey = String(soNumber || '').trim();
  // 1. Job_Material_Usage
  try {
    var shU = wb3.getSheetByName('Job_Material_Usage');
    if (shU && shU.getLastRow() >= 2) {
      var uData = shU.getDataRange().getValues();
      var uHdr = uData[0];
      var iUJ = uHdr.indexOf('Job_ID');
      var iUD = uHdr.indexOf('Service_Date');
      if (iUJ >= 0 && iUD >= 0) {
        for (var r = 1; r < uData.length; r++) {
          if (String(uData[r][iUJ]) === String(jobId)) {
            shU.getRange(r + 1, iUD + 1).setNumberFormat('@').setValue("'" + cleanDate);
          }
        }
      }
    }
  } catch (_) {}
  // 2. Feishu_QA_Export
  try {
    var shFq = wb3.getSheetByName('Feishu_QA_Export');
    if (shFq && shFq.getLastRow() >= 2) {
      var fqData = shFq.getDataRange().getValues();
      var fqHdr = fqData[0];
      var iFJ = fqHdr.indexOf('Job_ID');
      var iFD = fqHdr.indexOf('Service_Date');
      if (iFJ >= 0 && iFD >= 0) {
        for (var fr = 1; fr < fqData.length; fr++) {
          if (String(fqData[fr][iFJ]) === String(jobId)) {
            shFq.getRange(fr + 1, iFD + 1).setNumberFormat('@').setValue("'" + cleanDate);
          }
        }
      }
    }
  } catch (_) {}
  // 3. Private_Feedback & Survey_* sheets by SO_Number
  if (soKey) {
    try {
      wb3.getSheets().forEach(function (sh) {
        var name = sh.getName();
        if (name !== 'Private_Feedback' && name.indexOf('Survey_') !== 0) return;
        if (sh.getLastRow() < 2) return;
        var sData = sh.getDataRange().getValues();
        var sHdr = sData[0];
        var iSo = sHdr.indexOf('SO_Number');
        var iSd = sHdr.indexOf('Service_Date');
        if (iSo < 0 || iSd < 0) return;
        for (var sr = 1; sr < sData.length; sr++) {
          if (String(sData[sr][iSo]).trim() === soKey) {
            sh.getRange(sr + 1, iSd + 1).setNumberFormat('@').setValue("'" + cleanDate);
          }
        }
      });
    } catch (_) {}
  }
  // 4. Tax_Invoices (Doc_Date) when requested by Admin/Manager
  if (syncDocs) {
    try {
      var shDocs = getTaxInvoiceSheet_();
      if (shDocs && shDocs.getLastRow() >= 2) {
        var dData = shDocs.getDataRange().getValues();
        var dHdr = dData[0];
        var iSrc = dHdr.indexOf('Source_Job_ID');
        var iDSo = dHdr.indexOf('SO_Number');
        var iDD = dHdr.indexOf('Doc_Date');
        var iSt = dHdr.indexOf('Payment_Status');
        if (iDD >= 0) {
          for (var dr = 1; dr < dData.length; dr++) {
            if (iSt >= 0 && String(dData[dr][iSt]) === 'VOID') continue;
            var matchJob = iSrc >= 0 && String(dData[dr][iSrc]) === String(jobId);
            var matchSo = soKey && iDSo >= 0 && String(dData[dr][iDSo]).trim() === soKey;
            if (matchJob || matchSo) {
              shDocs.getRange(dr + 1, iDD + 1).setNumberFormat('@').setValue("'" + cleanDate);
            }
          }
        }
      }
    } catch (_) {}
  }
}

function handleRepairTodayDates_(sess, payload) {
  var targetDate = normalizeDateStr_((payload && payload.targetDate) || todayIso_());
  var mode = String((payload && payload.mode) || 'preview').toLowerCase();
  var selectedIds = Array.isArray(payload && payload.jobIds) ? payload.jobIds.map(String) : null;
  var wb3 = SpreadsheetApp.openById(WB_IDS.JOBS);
  var shH = wb3.getSheetByName('Jobs_Header');
  if (!shH || shH.getLastRow() < 2) return { ok: true, targetDate: targetDate, candidates: [], repairedCount: 0 };

  var data = shH.getDataRange().getValues();
  var hdr = data[0];
  var iJob = hdr.indexOf('Job_ID');
  var iSo = hdr.indexOf('SO_Number');
  var iDate = hdr.indexOf('Service_Date');
  var iCreated = hdr.indexOf('Created_At');
  var iCust = hdr.indexOf('Customer_Name');
  var iPlate = hdr.indexOf('Plate_No');
  var iTech = hdr.indexOf('Tech_Name');
  var iStatus = hdr.indexOf('Review_Status');

  var candidates = [];
  var repaired = [];

  for (var r = 1; r < data.length; r++) {
    var jobId = String(data[r][iJob] || '').trim();
    if (!jobId) continue;
    var st = String(data[r][iStatus] || '');
    if (st === 'VOID') continue;
    var createdDay = normalizeDateStr_(data[r][iCreated]);
    var svcDay = normalizeDateStr_(data[r][iDate]);
    // Match jobs created on targetDate (Bangkok time) whose Service_Date was saved as an earlier date (e.g. yesterday)
    if (createdDay === targetDate && svcDay && svcDay < targetDate) {
      var info = {
        rowNum: r + 1,
        jobId: jobId,
        soNumber: String(data[r][iSo] || ''),
        customerName: String(data[r][iCust] || ''),
        plateNo: String(data[r][iPlate] || ''),
        techName: String(data[r][iTech] || ''),
        status: st,
        oldServiceDate: svcDay,
        newServiceDate: targetDate,
        createdAt: String(data[r][iCreated] || '')
      };
      candidates.push(info);
      if (mode === 'apply' && (!selectedIds || selectedIds.indexOf(jobId) >= 0)) {
        shH.getRange(r + 1, iDate + 1).setNumberFormat('@').setValue("'" + targetDate);
        syncLinkedDatesForJob_(wb3, jobId, info.soNumber, targetDate, true);
        repaired.push(info);
      }
    }
  }

  if (mode === 'apply' && repaired.length) {
    appendAudit_(sess, 'REPAIR_TODAY_DATES', 'JOB', targetDate, {
      count: repaired.length,
      jobIds: repaired.map(function (x) { return x.jobId; })
    });
  }
  return {
    ok: true,
    mode: mode,
    targetDate: targetDate,
    candidates: candidates,
    repairedCount: repaired.length,
    repaired: repaired
  };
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
  ensureHeaders_(sh, ['Old Unit from Cx', 'QA Result', 'QA Not Pass Reason']);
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
    'Old Unit from Cx': payload.oldUnitCx || headObj.Old_Unit_Cx || 'No have',
    'QA Result': headObj.QA_Result || '',
    'QA Not Pass Reason': headObj.QA_Not_Pass_Reason || '',
    'Connected to Mi Home App？': byTag.MI_HOME_APP || 'No',
    'SatisfactionForm': payload.surveyCxNotHome ? 'CX not at home' : (byTag.SURVEY_PHOTO || payload.surveyPhotoUrl || 'No'),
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
  var vanWb = getVanStockWb_(wb2);
  var whMap = {};
  sheetToObjects_(wb2.getSheetByName('Warehouse_Stock')).forEach(function (w) {
    if (w.Stock_SKU) whMap[String(w.Stock_SKU).trim().toUpperCase()] = w;
  });
  var balRows = sheetToObjects_(vanWb.getSheetByName('Vehicle_Stock_Balance')).filter(function (b) {
    return String(b.Plate_No || '').trim() === plate && b.Stock_SKU;
  });
  if (!balRows.length) return null;

  var sh = vanWb.getSheetByName(plate);
  var savedCounts = {};
  if (!sh) {
    sh = vanWb.insertSheet(plate);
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
  var wb2 = openWbCached_(WB_IDS.INVENTORY);
  var vanWb = getVanStockWb_(wb2);
  var plates = sheetToObjects_(wb2.getSheetByName('Vehicles'))
    .map(function (v) { return String(v.Plate_No || '').trim(); })
    .filter(Boolean);
  var synced = [];
  plates.forEach(function (pl) {
    var r = syncSingleVanSheetTab_(wb2, pl, false);
    if (r) synced.push(r.plate);
  });
  return { ok: true, plates: synced, count: synced.length, sheetUrl: vanWb.getUrl() };
}

function handleSyncVanStockSheets_(sess, payload) {
  var wb2 = openWbCached_(WB_IDS.INVENTORY);
  var vanWb = getVanStockWb_(wb2);
  if (payload && payload.plate && payload.plate !== 'ALL') {
    var one = syncSingleVanSheetTab_(wb2, payload.plate, Boolean(payload.clearInputs));
    return { ok: true, plates: one ? [one.plate] : [], count: one ? 1 : 0, sheetUrl: vanWb.getUrl() };
  }
  var res = syncAllVanSheetTabs();
  appendAudit_(sess, 'SYNC_VAN_TABS', 'INVENTORY', 'ALL_VANS', { count: res.count });
  return res;
}

function applyPhysicalCountsToVan_(wb2, plate, counts, actorId, sourceTag) {
  var vanWb = getVanStockWb_(wb2);
  var shBal = vanWb.getSheetByName('Vehicle_Stock_Balance');
  var shAud = vanWb.getSheetByName('Stock_Audit');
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
  var realWb2 = openWbCached_(WB_IDS.INVENTORY);
  var vanWb = getVanStockWb_(realWb2);
  var sh = vanWb.getSheetByName(plate);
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
  var res = applyPhysicalCountsToVan_(realWb2, plate, counts, actorId, 'SHEET_TAB');
  syncSingleVanSheetTab_(realWb2, plate, true);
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
  var wb3 = openWbCached_(WB_IDS.JOBS);
  getOrCreateMaterialUsageSheet_(wb3);
  var wb2 = openWbCached_(WB_IDS.INVENTORY);
  ensureHeaders_(getVanStockWb_(wb2).getSheetByName('Vehicle_Stock_Balance'), ['Free_Pkg_Used', 'Billed_Extra_Used']);
  var res = syncAllVanSheetTabs();
  Logger.log('PCT v3.5 Setup Complete! Created/Synced ' + res.count + ' per-vehicle stock tabs.');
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
        if (pid === 'pkg-air-9') shPkg.getRange(r + 1, iQty + 1).setValue(5);
      }
    }
  }

  // 4. Refresh per-vehicle stock tabs in WB6/WB2
  var res = syncAllVanSheetTabs();
  Logger.log('PCT v3.6 Setup Complete! Survey tabs created, CM80-CM82 added, pkg-washer-20=8m, synced ' + res.count + ' van tabs.');
}

/* ============================================================================
 * V3.7 UPGRADE:
 *   1. 7-WORKBOOK DEPARTMENT SPLIT (WB1..WB7) WITH 1-CLICK LOSSLESS MIGRATION
 *   2. FULL JOB EDITING WITH AUTOMATIC VAN STOCK DELTA RECONCILIATION
 *   3. FULL WB5 TAX INVOICE / RECEIPT EDITING + LINE ITEMS SYNC
 *   4. CENTRAL WAREHOUSE SKU EDITING (MANAGER ONLY)
 *   5. WB4 KNOWLEDGE BASE (ERROR CODES, PRODUCT SPECS & QA ARTICLES) CRUD
 * ============================================================================ */

function handleAdminUpdateJob_(sess, payload) {
  var jobId = String(payload.jobId || '').trim();
  if (!jobId) return { ok: false, error: 'Missing jobId' };

  var isMgr = normalizeUserRole_(sess.userId, sess.role) === 'MANAGER';
  var wb1 = openWbCached_(WB_IDS.CATALOG);
  var wb2 = openWbCached_(WB_IDS.INVENTORY);
  var wb3 = openWbCached_(WB_IDS.JOBS);
  var shH = wb3.getSheetByName('Jobs_Header');
  var hData = shH.getDataRange().getValues();
  var hHdr = hData[0];

  var rowIdx = -1;
  var oldRow = null;
  for (var r = 1; r < hData.length; r++) {
    if (String(hData[r][0]) === jobId) {
      rowIdx = r + 1;
      oldRow = {};
      hHdr.forEach(function (colName, ci) { if (colName) oldRow[colName] = hData[r][ci]; });
      break;
    }
  }
  if (rowIdx < 0) return { ok: false, error: 'ไม่พบใบงาน ' + jobId };

  var curStatus = String(oldRow.Review_Status || '');
  if (!isMgr && (curStatus === 'INVOICED' || curStatus === 'VOID')) {
    return { ok: false, error: 'FORBIDDEN: ใบงานที่ออกใบกำกับภาษีแล้วหรือยกเลิกแล้ว แก้ไขได้เฉพาะ Manager เท่านั้น' };
  }

  var newSo = payload.soNumber ? validateOrderServer_(payload.soNumber) : String(oldRow.SO_Number || '');
  var newDate = String(payload.serviceDate || normalizeDateStr_(oldRow.Service_Date) || todayIso_()).slice(0, 10);
  var newCat = String(payload.category || oldRow.Category || 'air').toLowerCase();
  var oldPlate = String(oldRow.Plate_No || '').trim();
  var newPlate = String(payload.plateNo || oldPlate).trim();
  var newTechName = payload.techName != null ? String(payload.techName).trim() : String(oldRow.Tech_Name || '');
  var cname = payload.customerName != null ? String(payload.customerName).trim() : String(oldRow.Customer_Name || '');
  var cphone = payload.customerPhone != null ? formatPhoneForSheet_(payload.customerPhone) : formatPhoneForSheet_(oldRow.Customer_Phone);
  var ctax = payload.customerTaxId != null ? (String(payload.customerTaxId).trim() ? "'" + String(payload.customerTaxId).trim().replace(/^'+/, '') : '') : String(oldRow.Customer_Tax_ID || '');
  var cbranch = payload.customerBranch != null ? String(payload.customerBranch).trim() : String(oldRow.Customer_Branch || '');
  var caddr = payload.customerAddress != null ? String(payload.customerAddress).trim() : String(oldRow.Customer_Address || '');
  var payMethod = String(payload.paymentMethod || oldRow.Payment_Method || 'TRANSFER');
  var discNote = payload.discountNote != null ? String(payload.discountNote).trim() : String(oldRow.Discount_Note || '');

  var whCostMap = buildVanUnitCostMap_(wb2);
  var catMap = {};
  sheetToObjects_(wb1.getSheetByName('ราคาและประวัติ')).forEach(function (c) {
    if (c['รหัสรายการ']) catMap[String(c['รหัสรายการ'])] = c;
  });

  var shI = wb3.getSheetByName('Job_Items');
  ensureHeaders_(shI, ['Unit_Cost_Snapshot', 'Line_Cost', 'Item_Discount_Pct', 'Item_Discount_Amt']);
  var shU = getOrCreateMaterialUsageSheet_(wb3);
  var nowIso = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");

  var shouldRebuildItems = Array.isArray(payload.items);
  var shouldRebuildUsage = Array.isArray(payload.actualMaterials);
  var plateChanged = Boolean(oldPlate && newPlate && oldPlate !== newPlate);

  var subtotal = Number(oldRow.Subtotal || 0);
  var discount = round2_(Math.max(0, payload.extraDiscount != null ? Number(payload.extraDiscount) : Number(oldRow.Discount_Amount || 0)));
  var vatRate = Number(oldRow.VAT_Rate || getConfigMap_().DEFAULT_VAT_RATE || 7);

  if ((shouldRebuildItems || shouldRebuildUsage || plateChanged) && curStatus !== 'VOID' && curStatus !== 'PRE_INSTALL') {
    // 1. Reverse existing stock deductions on oldPlate
    var uData = shU.getDataRange().getValues();
    var uHdr = uData[0];
    var iUJob = uHdr.indexOf('Job_ID');
    var iUSku = uHdr.indexOf('Stock_SKU');
    var iUAct = uHdr.indexOf('Actual_Used_Qty');
    var iUFree = uHdr.indexOf('Free_Package_Qty');
    var iUBill = uHdr.indexOf('Billed_Extra_Qty');
    var hadUsageRows = false;
    var preservedUsage = [];

    for (var ur = uData.length - 1; ur >= 1; ur--) {
      if (String(uData[ur][iUJob]) === jobId) {
        hadUsageRows = true;
        var oldUSku = String(uData[ur][iUSku] || '').trim().toUpperCase();
        var oldUAct = round2_(Number(uData[ur][iUAct] || 0));
        var oldUFree = round2_(Number(uData[ur][iUFree] || 0));
        var oldUBill = round2_(Number(uData[ur][iUBill] || 0));
        if (oldUSku && oldUAct > 0 && oldPlate) {
          adjustVanBalance_(
            wb2, oldPlate, oldUSku, 'Total_Job_Used', -oldUAct, oldUAct,
            'JOB_EDIT_REV', jobId, sess.userId, whCostMap[oldUSku] || 0,
            'คืนยอดเดิมก่อนแก้ใบงาน ' + newSo,
            { freeDelta: -oldUFree, billedDelta: -oldUBill }
          );
        }
        if (!shouldRebuildUsage) {
          preservedUsage.unshift({
            stockSku: oldUSku,
            itemName: uData[ur][uHdr.indexOf('Item_Name')] || oldUSku,
            unit: uData[ur][uHdr.indexOf('Unit')] || 'ชิ้น',
            freePkgQty: oldUFree,
            billedQty: oldUBill,
            actualQty: oldUAct
          });
        }
        shU.deleteRow(ur + 1);
      }
    }

    var iData = shI.getDataRange().getValues();
    var iHdr = iData[0];
    var iIJob = iHdr.indexOf('Job_ID');
    var iISku = iHdr.indexOf('Stock_SKU');
    var iIQty = iHdr.indexOf('Qty');
    var iIDed = iHdr.indexOf('Stock_Deducted');
    var preservedItems = [];

    for (var ir = iData.length - 1; ir >= 1; ir--) {
      if (String(iData[ir][iIJob]) === jobId) {
        var oldISku = String(iData[ir][iISku] || '').trim().toUpperCase();
        var oldIQty = round2_(Number(iData[ir][iIQty] || 0));
        var oldIDed = String(iData[ir][iIDed] || '');
        if (!hadUsageRows && oldISku && oldIQty > 0 && oldIDed !== 'FALSE' && oldIDed !== 'VIA_ACTUAL_USAGE' && oldPlate) {
          adjustVanBalance_(
            wb2, oldPlate, oldISku, 'Total_Job_Used', -oldIQty, oldIQty,
            'JOB_EDIT_REV', jobId, sess.userId, whCostMap[oldISku] || 0,
            'คืนยอดเดิมก่อนแก้ใบงาน ' + newSo
          );
        }
        if (!shouldRebuildItems) {
          preservedItems.unshift({
            itemId: iData[ir][iHdr.indexOf('Item_ID')] || 'CUSTOM',
            isCustom: String(iData[ir][iHdr.indexOf('Item_ID')] || '') === 'CUSTOM',
            customName: iData[ir][iHdr.indexOf('Item_Name')] || '',
            customUnit: iData[ir][iHdr.indexOf('Unit')] || 'ชิ้น',
            customUnitPrice: Number(iData[ir][iHdr.indexOf('Locked_Unit_Price')] || 0),
            stockSku: oldISku,
            qty: oldIQty,
            itemDiscountPct: Number(iData[ir][iHdr.indexOf('Item_Discount_Pct')] || 0)
          });
        }
        shI.deleteRow(ir + 1);
      }
    }

    var rawItems = shouldRebuildItems ? (payload.items || []) : preservedItems;
    var rawUsage = shouldRebuildUsage ? (payload.actualMaterials || []) : preservedUsage;
    var useActual = rawUsage.length > 0 || Boolean(payload.useActualMaterials);

    var builtItems = rawItems.map(function (sel, idx) {
      var isCustom = Boolean(sel.isCustom || sel.itemId === 'CUSTOM' || !catMap[String(sel.itemId)]);
      var c = isCustom ? null : catMap[String(sel.itemId)];
      var qty = round2_(Number(sel.qty || 0));
      var unitPrice = sel.unitPrice != null
        ? Number(sel.unitPrice)
        : (sel.customUnitPrice != null ? Number(sel.customUnitPrice) : Number((c && c['ราคา THB']) || 0));
      var discPct = Math.min(100, Math.max(0, Number(sel.itemDiscountPct || 0)));
      var gross = round2_(qty * unitPrice);
      var discAmt = round2_(gross * (discPct / 100));
      var lineTotal = round2_(Math.max(0, gross - discAmt));
      var sku = String(sel.stockSku != null ? sel.stockSku : ((c && c['รหัสสต็อก (Consum)']) || '')).trim().toUpperCase();
      var uCost = sku ? (whCostMap[sku] || 0) : 0;
      return {
        lineNo: idx + 1,
        itemId: (c ? String(sel.itemId) : (sel.itemId && sel.itemId !== 'CUSTOM' ? String(sel.itemId) : 'CUSTOM')),
        stockSku: sku,
        name: String(sel.name || sel.customName || (c && c['ชื่อไทย']) || sel.itemId || 'รายการเพิ่มเติม'),
        qty: qty,
        unit: String(sel.unit || sel.customUnit || (c && c['หน่วย']) || 'ชิ้น'),
        unitPrice: unitPrice,
        itemDiscountPct: discPct,
        itemDiscountAmt: discAmt,
        lineTotal: lineTotal,
        unitCostSnapshot: uCost,
        lineCost: round2_(qty * uCost)
      };
    }).filter(function (x) { return x.qty > 0; });

    subtotal = round2_(builtItems.reduce(function (s, x) { return s + x.lineTotal; }, 0));
    var hdrI2 = shI.getRange(1, 1, 1, shI.getLastColumn()).getValues()[0];
    builtItems.forEach(function (it) {
      var deductedDirect = !useActual && Boolean(it.stockSku);
      appendByHeader_(shI, hdrI2, {
        Line_ID: jobId + '-' + String(it.lineNo).padStart(2, '0'),
        Job_ID: jobId, SO_Number: newSo, Plate_No: newPlate, Category: newCat,
        Item_ID: it.itemId, Stock_SKU: it.stockSku, Item_Name: it.name, Qty: it.qty, Unit: it.unit,
        Locked_Unit_Price: it.unitPrice, Line_Discount: it.itemDiscountAmt || 0, Line_Total: it.lineTotal,
        Item_Discount_Pct: it.itemDiscountPct || 0, Item_Discount_Amt: it.itemDiscountAmt || 0,
        Track_Stock: it.stockSku ? 'ใช่' : 'ไม่',
        Stock_Deducted: useActual ? (it.stockSku ? 'VIA_ACTUAL_USAGE' : 'FALSE') : (deductedDirect ? 'TRUE' : 'FALSE'),
        Created_At: nowIso, Unit_Cost_Snapshot: it.unitCostSnapshot, Line_Cost: it.lineCost
      });
      if (deductedDirect && newPlate) {
        adjustVanBalance_(
          wb2, newPlate, it.stockSku, 'Total_Job_Used', it.qty, -it.qty,
          'JOB_EDIT_USE', jobId, sess.userId, it.unitCostSnapshot, 'แก้ไขใบงาน ' + newSo
        );
      }
    });

    if (useActual) {
      var hdrU2 = shU.getRange(1, 1, 1, shU.getLastColumn()).getValues()[0];
      rawUsage.forEach(function (m, idx) {
        var rawSku = String(m.stockSku || '').trim().toUpperCase();
        var sku = rawSku === 'CM77' ? 'CM11' : rawSku;
        var freeQty = round2_(Math.max(0, Number(m.freePkgQty != null ? m.freePkgQty : (m.Free_Package_Qty || 0))));
        var billedQty = round2_(Math.max(0, Number(m.billedQty != null ? m.billedQty : (m.Billed_Extra_Qty || 0))));
        var actualQty = round2_(m.actualQty != null ? Number(m.actualQty) : (freeQty + billedQty));
        if (!sku || actualQty <= 0) return;
        var uCost = whCostMap[sku] || 0;
        appendByHeader_(shU, hdrU2, {
          Usage_ID: jobId + '-MAT-' + String(idx + 1).padStart(2, '0'),
          Job_ID: jobId, SO_Number: newSo, Service_Date: newDate, Plate_No: newPlate, Category: newCat,
          Tech_ID: oldRow.Tech_ID || sess.userId, Tech_Name: newTechName,
          Stock_SKU: sku, Item_Name: String(m.itemName || m.Item_Name || sku), Unit: String(m.unit || m.Unit || 'ชิ้น'),
          Free_Package_Qty: freeQty, Billed_Extra_Qty: billedQty, Actual_Used_Qty: actualQty,
          Unit_Cost_Snapshot: uCost, Total_Cost: round2_(actualQty * uCost), Confirmed_At: nowIso
        });
        if (newPlate) {
          adjustVanBalance_(
            wb2, newPlate, sku, 'Total_Job_Used', actualQty, -actualQty,
            'JOB_EDIT_USE', jobId, sess.userId, uCost,
            'แก้ไขใบงาน ' + newSo + ' (ฟรี ' + freeQty + ' + คิดเงิน ' + billedQty + ')',
            { freeDelta: freeQty, billedDelta: billedQty }
          );
        }
      });
    }
  }

  discount = round2_(Math.min(subtotal, Math.max(0, discount)));
  var beforeVat = round2_(Math.max(0, subtotal - discount));
  var vatAmt = round2_(beforeVat * (vatRate / 100));
  var grandTotal = round2_(beforeVat + vatAmt);

  writeRowByHeader_(shH, rowIdx, hHdr, {
    SO_Number: newSo,
    Service_Date: newDate,
    Category: newCat,
    Tech_Name: newTechName,
    Plate_No: newPlate,
    Customer_Name: cname,
    Customer_Phone: cphone,
    Customer_Tax_ID: ctax,
    Customer_Branch: cbranch,
    Customer_Address: caddr,
    Subtotal: subtotal,
    Discount_Amount: discount,
    Discount_Note: discNote,
    Before_VAT: beforeVat,
    VAT_Rate: vatRate,
    VAT_Amount: vatAmt,
    Grand_Total: grandTotal,
    Payment_Method: payMethod
  });

  // Update Digital_Forms & Feishu_QA_Export media if serviceChargeImgUrl was regenerated
  if (payload.serviceChargeImgUrl) {
    try {
      upsertJobMediaTagInSheets_(wb3, jobId, newSo, 'SERVICE_CHARGE_IMG', 'Service Charge Form', payload.serviceChargeImgUrl, 'image');
    } catch (_) {}
  }

  // Update Feishu_QA_Export row if present
  try {
    var shFq = wb3.getSheetByName('Feishu_QA_Export');
    if (shFq && shFq.getLastRow() >= 2) {
      var fqData = shFq.getDataRange().getValues();
      var fqHdr = fqData[0];
      var iFqJob = fqHdr.indexOf('Job_ID');
      for (var fr = 1; fr < fqData.length; fr++) {
        if (String(fqData[fr][iFqJob]) === jobId) {
          var fqPatch = {
            'SO_Number': newSo,
            'Service_Date': newDate,
            'Category': newCat,
            'Tech_Name': newTechName,
            'Plate_No': newPlate,
            'Customer_Name': cname,
            'Service charge (Have / No have)': grandTotal > 0 ? 'Have' : 'No have',
            'Total Price 总价': grandTotal > 0 ? String(grandTotal) : '0'
          };
          if (payload.serviceChargeImgUrl) {
            fqPatch['Service Charge Form'] = payload.serviceChargeImgUrl;
          }
          writeRowByHeader_(shFq, fr + 1, fqHdr, fqPatch);
          break;
        }
      }
    }
  } catch (_) {}

  // Sync Service_Date across all linked tables (Job_Material_Usage, Feishu_QA_Export, Surveys & linked Tax Invoices)
  try {
    syncLinkedDatesForJob_(wb3, jobId, newSo, newDate, true);
  } catch (_) {}

  try {
    if (oldPlate) syncSingleVanSheetTab_(wb2, oldPlate, false);
    if (newPlate && newPlate !== oldPlate) syncSingleVanSheetTab_(wb2, newPlate, false);
  } catch (_) {}

  appendAudit_(sess, 'ADMIN_UPDATE_JOB', 'JOB', jobId, {
    soNumber: newSo, oldPlate: oldPlate, newPlate: newPlate, grandTotal: grandTotal
  });
  return { ok: true, jobId: jobId, soNumber: newSo, grandTotal: grandTotal };
}

function handleUpdateDocumentFull_(sess, payload) {
  var docNo = String(payload.docNo || '').trim();
  if (!docNo) return { ok: false, error: 'Missing docNo' };
  var isMgr = normalizeUserRole_(sess.userId, sess.role) === 'MANAGER';

  var wb5 = getTaxInvoiceWb_();
  var sh = wb5.getSheetByName('Documents_INV_RE');
  var data = sh.getDataRange().getValues();
  var hdr = data[0];

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][0]) === docNo) {
      var curStatus = String(data[r][hdr.indexOf('Payment_Status')] || 'ACTIVE');
      if (curStatus === 'VOID' && !isMgr) {
        return { ok: false, error: 'เอกสารที่ยกเลิกแล้ว (VOID) แก้ไขไม่ได้' };
      }

      var items = [];
      if (Array.isArray(payload.items) && payload.items.length) {
        items = payload.items.map(function (it) {
          return {
            code: String(it.code || ''),
            name: String(it.name || '').trim(),
            qty: round2_(Number(it.qty || 0)),
            unit: String(it.unit || 'งาน').trim(),
            unitPrice: round2_(Number(it.unitPrice || 0)),
            discountPct: Number(it.discountPct || 0),
            discountAmount: round2_(Number(it.discountAmount != null ? it.discountAmount : (it.discount || 0))),
            discount: round2_(Number(it.discount != null ? it.discount : (it.discountAmount || 0)))
          };
        }).filter(function (it) { return it.name && it.qty > 0; });
      } else {
        try { items = JSON.parse(String(data[r][hdr.indexOf('Items_JSON')] || '[]')); } catch (_) { items = []; }
      }
      if (!items.length) return { ok: false, error: 'ต้องมีรายการสินค้า/บริการอย่างน้อย 1 รายการ' };

      var sub = round2_(items.reduce(function (s, it) {
        var gross = Number(it.qty || 0) * Number(it.unitPrice || 0);
        var lDisc = it.discountAmount != null ? Number(it.discountAmount) : Number(it.discount || 0);
        return s + Math.max(0, gross - lDisc);
      }, 0));
      var disc = round2_(Math.max(0, payload.discountAmount != null ? Number(payload.discountAmount) : Number(data[r][hdr.indexOf('Discount_Amount')] || 0)));
      var beforeVat = round2_(Math.max(0, sub - disc));
      var vatRate = Number(payload.vatRate != null ? payload.vatRate : (data[r][hdr.indexOf('VAT_Rate')] || 7));
      var vatAmt = round2_(beforeVat * (vatRate / 100));
      var grand = round2_(beforeVat + vatAmt);

      var cname = String(payload.customerName || data[r][hdr.indexOf('Customer_Name')] || '').trim();
      var cphone = payload.customerPhone != null ? formatPhoneForSheet_(payload.customerPhone) : data[r][hdr.indexOf('Customer_Phone')];
      var ctax = payload.customerTaxId != null ? (String(payload.customerTaxId).trim() ? "'" + String(payload.customerTaxId).trim().replace(/^'+/, '') : '') : data[r][hdr.indexOf('Customer_Tax_ID')];
      var cbranch = String(payload.branchCode != null ? payload.branchCode : (data[r][hdr.indexOf('Branch_Code')] || 'สำนักงานใหญ่')).trim();
      var caddr = String(payload.customerAddress != null ? payload.customerAddress : (data[r][hdr.indexOf('Customer_Address')] || '')).trim();
      var docDate = String(payload.docDate || normalizeDateStr_(data[r][hdr.indexOf('Doc_Date')]) || todayIso_()).slice(0, 10);
      var soNumber = String(payload.soNumber != null ? payload.soNumber : (data[r][hdr.indexOf('SO_Number')] || '')).trim().toUpperCase();
      var payMethod = String(payload.paymentMethod || data[r][hdr.indexOf('Payment_Method')] || 'TRANSFER');
      var note = payload.note != null ? String(payload.note).trim() : String(data[r][hdr.indexOf('Note')] || '');

      writeRowByHeader_(sh, r + 1, hdr, {
        Doc_Date: docDate,
        SO_Number: soNumber,
        Customer_Name: cname,
        Customer_Phone: cphone,
        Customer_Tax_ID: ctax,
        Branch_Code: cbranch,
        Customer_Address: caddr,
        Items_JSON: JSON.stringify(items),
        Subtotal: sub,
        Discount_Amount: disc,
        Before_VAT: beforeVat,
        VAT_Rate: vatRate,
        VAT_Amount: vatAmt,
        Grand_Total: grand,
        Payment_Method: payMethod,
        Note: note
      });

      // Sync Tax_Invoice_Lines tab & monthly summary in WB5
      syncTaxInvoiceLines_(wb5, docNo, items);
      refreshTaxMonthlySummarySafe_(wb5);

      // Sync customer back to linked Job in WB3
      var srcJobId = hdr.indexOf('Source_Job_ID') >= 0 ? String(data[r][hdr.indexOf('Source_Job_ID')] || '').trim() : '';
      if (srcJobId) {
        try {
          var wb3 = openWbCached_(WB_IDS.JOBS);
          var shH = wb3.getSheetByName('Jobs_Header');
          var hData = shH.getDataRange().getValues();
          var hHdr = hData[0];
          for (var j = 1; j < hData.length; j++) {
            if (String(hData[j][0]) === srcJobId) {
              writeRowByHeader_(shH, j + 1, hHdr, {
                Customer_Name: cname,
                Customer_Phone: cphone,
                Customer_Tax_ID: ctax,
                Customer_Branch: cbranch,
                Customer_Address: caddr
              });
              break;
            }
          }
        } catch (_) {}
      }

      appendAudit_(sess, 'UPDATE_DOCUMENT_FULL', 'DOCUMENT', docNo, { soNumber: soNumber, grandTotal: grand, itemsCount: items.length });
      return { ok: true, docNo: docNo, grandTotal: grand };
    }
  }
  return { ok: false, error: 'ไม่พบเอกสาร ' + docNo };
}

function handleUpdateWarehouseSku_(sess, payload) {
  var sku = String(payload.sku || '').trim().toUpperCase();
  var nameTh = String(payload.nameTh || '').trim();
  if (!sku || !nameTh) return { ok: false, error: 'กรุณาระบุรหัส SKU และชื่อสินค้าไทย' };

  var wb2 = openWbCached_(WB_IDS.INVENTORY);
  var vanWb = getVanStockWb_(wb2);
  var shWh = wb2.getSheetByName('Warehouse_Stock');
  ensureHeaders_(shWh, ['Item_Name_EN', 'WH_Unit_Cost', 'Van_Unit_Cost']);
  var data = shWh.getDataRange().getValues();
  var hdr = data[0];
  var iSku = hdr.indexOf('Stock_SKU');

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][iSku] || '').trim().toUpperCase() === sku) {
      var conv = Math.max(0.001, Number(payload.conversionFactor || data[r][hdr.indexOf('Conversion_Factor')] || 1));
      var whCost = round2_(Number(payload.whUnitCost != null ? payload.whUnitCost : (data[r][hdr.indexOf('WH_Unit_Cost')] || 0)));
      var vanCost = round2_(whCost / conv);
      var unit = String(payload.unit || data[r][hdr.indexOf('Unit')] || 'ชิ้น').trim();
      var vanUnit = String(payload.vanUnit || data[r][hdr.indexOf('Van_Unit')] || unit).trim();
      var minQty = round2_(Number(payload.minReorderQty != null ? payload.minReorderQty : (data[r][hdr.indexOf('Min_Reorder_Qty')] || 0)));
      var oldWhQty = round2_(Number(data[r][hdr.indexOf('WH_On_Hand')] || 0));
      var newWhQty = payload.whOnHand != null && payload.whOnHand !== '' ? round2_(Number(payload.whOnHand)) : oldWhQty;

      writeRowByHeader_(shWh, r + 1, hdr, {
        Item_Name_TH: nameTh,
        Item_Name_EN: payload.nameEn != null ? String(payload.nameEn).trim() : String(data[r][hdr.indexOf('Item_Name_EN')] || ''),
        Item_Name_ZH: payload.nameZh != null ? String(payload.nameZh).trim() : String(data[r][hdr.indexOf('Item_Name_ZH')] || ''),
        Unit: unit,
        Conversion_Factor: conv,
        Van_Unit: vanUnit,
        WH_On_Hand: newWhQty,
        Min_Reorder_Qty: minQty,
        Status: newWhQty <= minQty ? 'ใกล้หมด' : 'ปกติ',
        Last_Updated: todayIso_(),
        WH_Unit_Cost: whCost,
        Van_Unit_Cost: vanCost
      });

      if (newWhQty !== oldWhQty) {
        var delta = round2_(newWhQty - oldWhQty);
        appendLedger_(wb2, 'WH-BANGNA', sku, nameTh, unit, 'SKU_MANUAL_ADJUST', delta, 'EDIT-' + sku, sess.userId, whCost, payload.adjustReason || 'ปรับยอดคลังกลางโดย Manager');
      }

      // Sync item name & van unit across Vehicle_Stock_Balance & Vehicle_Cap_Config
      [vanWb.getSheetByName('Vehicle_Stock_Balance'), wb2.getSheetByName('Vehicle_Cap_Config')].forEach(function (sh) {
        if (!sh || sh.getLastRow() < 2) return;
        var sData = sh.getDataRange().getValues();
        for (var sr = 1; sr < sData.length; sr++) {
          if (String(sData[sr][1] || '').trim().toUpperCase() === sku) {
            sh.getRange(sr + 1, 3).setValue(nameTh);
            sh.getRange(sr + 1, 4).setValue(vanUnit);
          }
        }
      });

      appendAudit_(sess, 'UPDATE_SKU', 'SKU', sku, { nameTh: nameTh, whCost: whCost, vanCost: vanCost, oldWhQty: oldWhQty, newWhQty: newWhQty });
      return { ok: true, sku: sku, vanCost: vanCost };
    }
  }
  return { ok: false, error: 'ไม่พบรหัส SKU ' + sku };
}

var WB4_ERROR_TAB_BY_PROD_ = {
  ac: 'Error_แอร์',
  washer: 'Error_เครื่องซักผ้า',
  fridge: 'Error_ตู้เย็น',
  tv: 'Error_ทีวี',
  vacuum: 'Error_เครื่องดูดฝุ่น'
};

var WB4_QA_TAB_BY_PROD_ = {
  ac: 'ข้อมูล_QA_แอร์',
  washer: 'ข้อมูล_QA_เครื่องซักผ้า',
  fridge: 'ข้อมูล_QA_ตู้เย็น',
  tv: 'ข้อมูล_QA_ทีวี',
  vacuum: 'ข้อมูล_QA_เครื่องดูดฝุ่น'
};

function getOrCreateWb4ErrorSheet_(wb4, prodKey) {
  var p = WB4_ERROR_TAB_BY_PROD_[prodKey] ? prodKey : 'ac';
  var tabName = WB4_ERROR_TAB_BY_PROD_[p];
  var sh = wb4.getSheetByName(tabName);
  if (!sh) {
    sh = wb4.insertSheet(tabName);
    sh.appendRow(['รหัส Error', 'ความหมาย / อาการ', 'ระดับความรุนแรง', 'สาเหตุที่เป็นไปได้', 'ขั้นตอนตรวจสอบและแก้ไข', 'คำค้นหาเพิ่มเติม']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function getOrCreateWb4QaSheet_(wb4, prodKey) {
  var p = WB4_QA_TAB_BY_PROD_[prodKey] ? prodKey : 'ac';
  var tabName = WB4_QA_TAB_BY_PROD_[p];
  var sh = wb4.getSheetByName(tabName);
  if (!sh) {
    sh = wb4.insertSheet(tabName);
    sh.appendRow(['ประเภท', 'หัวข้อ / คำถาม', 'รายละเอียด / คำตอบ']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function handleGetKnowledgeAdmin_() {
  var wb4 = openWbCached_(WB_IDS.KNOWLEDGE);
  var errors = [];
  Object.keys(WB4_ERROR_TAB_BY_PROD_).forEach(function (prod) {
    var tab = WB4_ERROR_TAB_BY_PROD_[prod];
    var sh = wb4.getSheetByName(tab);
    if (!sh || sh.getLastRow() < 2) return;
    sheetToObjects_(sh).forEach(function (r, i) {
      if (!r['รหัส Error']) return;
      errors.push({
        rowId: prod + ':' + (i + 2) + ':' + String(r['รหัส Error']),
        rowNum: i + 2,
        tab: tab,
        product: prod,
        code: String(r['รหัส Error'] || ''),
        meaning: String(r['ความหมาย / อาการ'] || ''),
        severity: String(r['ระดับความรุนแรง'] || 'standard'),
        rootCause: String(r['สาเหตุที่เป็นไปได้'] || ''),
        steps: String(r['ขั้นตอนตรวจสอบและแก้ไข'] || ''),
        keywords: String(r['คำค้นหาเพิ่มเติม'] || '')
      });
    });
  });

  var specs = [];
  var shSpecs = wb4.getSheetByName('Product_Specs');
  if (shSpecs && shSpecs.getLastRow() >= 2) {
    sheetToObjects_(shSpecs).forEach(function (r, i) {
      if (!r.Model_Code && !r.Model_ID) return;
      specs.push({
        rowNum: i + 2,
        id: String(r.Model_ID || r.Model_Code || ''),
        category: String(r.Category || 'ac').toLowerCase(),
        modelCode: String(r.Model_Code || ''),
        nameTh: String(r.Name_TH || ''),
        nameEn: String(r.Name_EN || ''),
        nameZh: String(r.Name_ZH || ''),
        mainDims: String(r.Main_Dims || ''),
        subDims: String(r.Sub_Dims || ''),
        w: Number(r.W_mm || 0),
        d: Number(r.D_mm || 0),
        h: Number(r.H_mm || 0),
        vesa: String(r.VESA || ''),
        weight: String(r.Weight || ''),
        clearanceTh: String(r.Clearance_TH || ''),
        clearanceEn: String(r.Clearance_EN || ''),
        clearanceZh: String(r.Clearance_ZH || ''),
        refUrl: String(r.Ref_URL || ''),
        keywords: String(r.Keywords || '')
      });
    });
  }

  var articles = [];
  Object.keys(WB4_QA_TAB_BY_PROD_).forEach(function (prod) {
    var tab = WB4_QA_TAB_BY_PROD_[prod];
    var sh = wb4.getSheetByName(tab);
    if (!sh || sh.getLastRow() < 2) return;
    sheetToObjects_(sh).forEach(function (r, i) {
      if (!r['หัวข้อ / คำถาม']) return;
      articles.push({
        rowNum: i + 2,
        tab: tab,
        product: prod,
        type: String(r['ประเภท'] || 'ข้อมูลทั่วไป'),
        title: String(r['หัวข้อ / คำถาม'] || ''),
        content: String(r['รายละเอียด / คำตอบ'] || '')
      });
    });
  });

  return { ok: true, errors: errors, specs: specs, articles: articles };
}

function handleSaveKnowledgeItem_(sess, payload) {
  var kind = String(payload.kind || 'ERROR').toUpperCase();
  var wb4 = openWbCached_(WB_IDS.KNOWLEDGE);

  if (kind === 'ERROR') {
    var prod = String(payload.product || 'ac').toLowerCase();
    var code = String(payload.code || '').trim();
    if (!code) return { ok: false, error: 'กรุณาระบุรหัส Error Code' };
    var oldProd = String(payload.oldProduct || prod).toLowerCase();
    var oldCode = String(payload.oldCode || '').trim();

    if (oldCode && oldProd && oldProd !== prod) {
      var oldSh = wb4.getSheetByName(WB4_ERROR_TAB_BY_PROD_[oldProd]);
      if (oldSh && oldSh.getLastRow() >= 2) {
        var oVals = oldSh.getDataRange().getValues();
        for (var or = oVals.length - 1; or >= 1; or--) {
          if (String(oVals[or][0]).trim() === oldCode) { oldSh.deleteRow(or + 1); break; }
        }
      }
    }

    var sh = getOrCreateWb4ErrorSheet_(wb4, prod);
    var data = sh.getDataRange().getValues();
    var hdr = data[0];
    var targetCode = (oldProd === prod && oldCode) ? oldCode : code;
    var rowObj = {
      'รหัส Error': code,
      'ความหมาย / อาการ': String(payload.meaning || '').trim(),
      'ระดับความรุนแรง': String(payload.severity || 'standard').trim(),
      'สาเหตุที่เป็นไปได้': String(payload.rootCause || '').trim(),
      'ขั้นตอนตรวจสอบและแก้ไข': String(payload.steps || '').trim(),
      'คำค้นหาเพิ่มเติม': String(payload.keywords || '').trim()
    };

    for (var r = 1; r < data.length; r++) {
      if (String(data[r][0]).trim() === targetCode) {
        writeRowByHeader_(sh, r + 1, hdr, rowObj);
        appendAudit_(sess, 'SAVE_KB_ERROR', 'WB4', prod + ':' + code, { updated: true });
        return { ok: true, code: code, product: prod };
      }
    }
    appendByHeader_(sh, hdr, rowObj);
    appendAudit_(sess, 'SAVE_KB_ERROR', 'WB4', prod + ':' + code, { created: true });
    return { ok: true, code: code, product: prod };
  }

  if (kind === 'SPEC') {
    var shSpecs = wb4.getSheetByName('Product_Specs');
    if (!shSpecs) {
      shSpecs = wb4.insertSheet('Product_Specs');
      shSpecs.appendRow(['Model_ID', 'Category', 'Model_Code', 'Name_TH', 'Name_EN', 'Name_ZH', 'Main_Dims', 'Sub_Dims', 'W_mm', 'D_mm', 'H_mm', 'Sub_W_mm', 'Sub_D_mm', 'Sub_H_mm', 'VESA', 'Weight', 'Clearance_TH', 'Clearance_EN', 'Clearance_ZH', 'Image_URL', 'Ref_URL', 'Keywords']);
    }
    var modelCode = String(payload.modelCode || '').trim();
    if (!modelCode) return { ok: false, error: 'กรุณาระบุชื่อรุ่นสินค้า (Model Code)' };
    var cat = String(payload.category || 'ac').toLowerCase();
    var modelId = String(payload.id || ('spec-' + cat + '-' + Date.now().toString(36))).trim();
    var sData = shSpecs.getDataRange().getValues();
    var sHdr = sData[0];
    var sObj = {
      Model_ID: modelId,
      Category: cat,
      Model_Code: modelCode,
      Name_TH: String(payload.nameTh || modelCode).trim(),
      Name_EN: String(payload.nameEn || modelCode).trim(),
      Name_ZH: String(payload.nameZh || '').trim(),
      Main_Dims: String(payload.mainDims || '').trim(),
      Sub_Dims: String(payload.subDims || '').trim(),
      W_mm: Number(payload.w || 0),
      D_mm: Number(payload.d || 0),
      H_mm: Number(payload.h || 0),
      VESA: String(payload.vesa || '').trim(),
      Weight: String(payload.weight || '').trim(),
      Clearance_TH: String(payload.clearanceTh || '').trim(),
      Clearance_EN: String(payload.clearanceEn || '').trim(),
      Clearance_ZH: String(payload.clearanceZh || '').trim(),
      Ref_URL: String(payload.refUrl || 'https://www.mi.com/th/smart-home/').trim(),
      Keywords: String(payload.keywords || '').trim()
    };

    for (var sr = 1; sr < sData.length; sr++) {
      if (String(sData[sr][0]).trim() === modelId || (payload.oldId && String(sData[sr][0]).trim() === String(payload.oldId).trim())) {
        writeRowByHeader_(shSpecs, sr + 1, sHdr, sObj);
        appendAudit_(sess, 'SAVE_KB_SPEC', 'WB4', modelId, { modelCode: modelCode, updated: true });
        return { ok: true, id: modelId };
      }
    }
    appendByHeader_(shSpecs, sHdr, sObj);
    appendAudit_(sess, 'SAVE_KB_SPEC', 'WB4', modelId, { modelCode: modelCode, created: true });
    return { ok: true, id: modelId };
  }

  if (kind === 'QA') {
    var qProd = String(payload.product || 'ac').toLowerCase();
    var title = String(payload.title || '').trim();
    if (!title) return { ok: false, error: 'กรุณาระบุหัวข้อ / คำถาม' };
    var shQa = getOrCreateWb4QaSheet_(wb4, qProd);
    var qData = shQa.getDataRange().getValues();
    var qHdr = qData[0];
    var qObj = {
      'ประเภท': String(payload.type || 'แนวทางหน้างาน').trim(),
      'หัวข้อ / คำถาม': title,
      'รายละเอียด / คำตอบ': String(payload.content || '').trim()
    };
    var matchTitle = String(payload.oldTitle || title).trim();
    for (var qr = 1; qr < qData.length; qr++) {
      if (String(qData[qr][qHdr.indexOf('หัวข้อ / คำถาม')] || '').trim() === matchTitle) {
        writeRowByHeader_(shQa, qr + 1, qHdr, qObj);
        appendAudit_(sess, 'SAVE_KB_QA', 'WB4', qProd + ':' + title, { updated: true });
        return { ok: true, title: title };
      }
    }
    appendByHeader_(shQa, qHdr, qObj);
    appendAudit_(sess, 'SAVE_KB_QA', 'WB4', qProd + ':' + title, { created: true });
    return { ok: true, title: title };
  }

  return { ok: false, error: 'Unsupported knowledge kind: ' + kind };
}

function handleDeleteKnowledgeItem_(sess, payload) {
  var kind = String(payload.kind || 'ERROR').toUpperCase();
  var wb4 = openWbCached_(WB_IDS.KNOWLEDGE);

  if (kind === 'ERROR') {
    var prod = String(payload.product || 'ac').toLowerCase();
    var code = String(payload.code || '').trim();
    var sh = wb4.getSheetByName(WB4_ERROR_TAB_BY_PROD_[prod]);
    if (sh && sh.getLastRow() >= 2) {
      var data = sh.getDataRange().getValues();
      for (var r = data.length - 1; r >= 1; r--) {
        if (String(data[r][0]).trim() === code) {
          sh.deleteRow(r + 1);
          appendAudit_(sess, 'DELETE_KB_ERROR', 'WB4', prod + ':' + code, {});
          return { ok: true };
        }
      }
    }
    return { ok: false, error: 'ไม่พบรหัส Error ที่ต้องการลบ' };
  }

  if (kind === 'SPEC') {
    var id = String(payload.id || '').trim();
    var shSpecs = wb4.getSheetByName('Product_Specs');
    if (shSpecs && shSpecs.getLastRow() >= 2) {
      var sData = shSpecs.getDataRange().getValues();
      for (var sr = sData.length - 1; sr >= 1; sr--) {
        if (String(sData[sr][0]).trim() === id) {
          shSpecs.deleteRow(sr + 1);
          appendAudit_(sess, 'DELETE_KB_SPEC', 'WB4', id, {});
          return { ok: true };
        }
      }
    }
    return { ok: false, error: 'ไม่พบรุ่นสินค้าที่ต้องการลบ' };
  }

  if (kind === 'QA') {
    var qProd = String(payload.product || 'ac').toLowerCase();
    var title = String(payload.title || '').trim();
    var shQa = wb4.getSheetByName(WB4_QA_TAB_BY_PROD_[qProd]);
    if (shQa && shQa.getLastRow() >= 2) {
      var qData = shQa.getDataRange().getValues();
      var iTitle = qData[0].indexOf('หัวข้อ / คำถาม');
      for (var qr = qData.length - 1; qr >= 1; qr--) {
        if (String(qData[qr][iTitle] || '').trim() === title) {
          shQa.deleteRow(qr + 1);
          appendAudit_(sess, 'DELETE_KB_QA', 'WB4', qProd + ':' + title, {});
          return { ok: true };
        }
      }
    }
    return { ok: false, error: 'ไม่พบหัวข้อ QA ที่ต้องการลบ' };
  }

  return { ok: false, error: 'Unsupported knowledge kind' };
}

function copyTabLosslessIfMissing_(srcWb, dstWb, tabName, fallbackHeaders) {
  var dstSh = dstWb.getSheetByName(tabName);
  var srcSh = srcWb.getSheetByName(tabName);
  if (dstSh && dstSh.getLastRow() >= 2) return dstSh;
  if (srcSh) {
    if (dstSh) dstWb.deleteSheet(dstSh);
    var copied = srcSh.copyTo(dstWb);
    copied.setName(tabName);
    try { copied.showSheet(); } catch (_) {}
    return copied;
  }
  if (!dstSh) {
    dstSh = dstWb.insertSheet(tabName);
    if (fallbackHeaders && fallbackHeaders.length) {
      dstSh.appendRow(fallbackHeaders);
      dstSh.setFrozenRows(1);
    }
  }
  return dstSh;
}

function removeDefaultBlankSheet_(wb) {
  var sheets = wb.getSheets();
  if (sheets.length <= 1) return;
  ['Sheet1', 'แผ่นงาน 1', '工作表1'].forEach(function (blankName) {
    var s = wb.getSheetByName(blankName);
    if (s && wb.getSheets().length > 1 && s.getLastRow() <= 1) {
      try { wb.deleteSheet(s); } catch (_) {}
    }
  });
}

function refreshMonthlySummarySheets_(wb3, wb5) {
  // 1. WB3: Jobs_Monthly_Summary
  try {
    var jobs = sheetToObjects_(wb3.getSheetByName('Jobs_Header')).filter(function (j) { return j.Job_ID && j.Review_Status !== 'PRE_INSTALL'; });
    var byYm = {};
    jobs.forEach(function (j) {
      var ym = normalizeDateStr_(j.Service_Date).slice(0, 7) || 'UNKNOWN';
      if (!byYm[ym]) byYm[ym] = { total: 0, active: 0, pending: 0, approved: 0, invoiced: 0, voided: 0, revenue: 0 };
      byYm[ym].total++;
      if (j.Review_Status === 'VOID') {
        byYm[ym].voided++;
      } else {
        byYm[ym].active++;
        byYm[ym].revenue = round2_(byYm[ym].revenue + Number(j.Grand_Total || 0));
        if (j.Review_Status === 'PENDING_REVIEW') byYm[ym].pending++;
        else if (j.Review_Status === 'APPROVED') byYm[ym].approved++;
        else if (j.Review_Status === 'INVOICED') byYm[ym].invoiced++;
      }
    });
    var shJm = wb3.getSheetByName('Jobs_Monthly_Summary') || wb3.insertSheet('Jobs_Monthly_Summary');
    shJm.clearContents();
    shJm.appendRow(['เดือน (YYYY-MM)', 'งานทั้งหมด', 'งานปกติ (ไม่รวม VOID)', 'รอตรวจสลิป (PENDING)', 'ตรวจผ่าน (APPROVED)', 'ออกบิลแล้ว (INVOICED)', 'ยกเลิก (VOID)', 'ยอดเก็บเงินสุทธิ (บาท)', 'อัปเดตล่าสุด']);
    shJm.getRange(1, 1, 1, 9).setBackground('#0F4C81').setFontColor('#FFFFFF').setFontWeight('bold');
    shJm.setFrozenRows(1);
    var nowStr = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm');
    Object.keys(byYm).sort().reverse().forEach(function (ym) {
      var m = byYm[ym];
      shJm.appendRow([ym, m.total, m.active, m.pending, m.approved, m.invoiced, m.voided, m.revenue, nowStr]);
    });
  } catch (_) {}

  // 2. WB5: Tax_Monthly_Summary
  try {
    if (wb5 && wb5.getSheetByName('Documents_INV_RE')) {
      var docs = sheetToObjects_(wb5.getSheetByName('Documents_INV_RE')).filter(function (d) { return d.Doc_No; });
      var dYm = {};
      docs.forEach(function (d) {
        var ym = normalizeDateStr_(d.Doc_Date).slice(0, 7) || 'UNKNOWN';
        if (!dYm[ym]) dYm[ym] = { inv: 0, re: 0, voided: 0, beforeVat: 0, vat: 0, grand: 0 };
        if (d.Payment_Status === 'VOID') {
          dYm[ym].voided++;
        } else {
          if (d.Doc_Type === 'RECEIPT') dYm[ym].re++;
          else dYm[ym].inv++;
          dYm[ym].beforeVat = round2_(dYm[ym].beforeVat + Number(d.Before_VAT || 0));
          dYm[ym].vat = round2_(dYm[ym].vat + Number(d.VAT_Amount || 0));
          dYm[ym].grand = round2_(dYm[ym].grand + Number(d.Grand_Total || 0));
        }
      });
      var shTm = wb5.getSheetByName('Tax_Monthly_Summary') || wb5.insertSheet('Tax_Monthly_Summary');
      shTm.clearContents();
      shTm.appendRow(['เดือนภาษี (YYYY-MM)', 'ใบกำกับภาษี (INV)', 'ใบเสร็จรับเงิน (RE)', 'บิลยกเลิก (VOID)', 'มูลค่าก่อนภาษีรวม (บาท)', 'ภาษีขาย VAT 7% (บาท)', 'ยอดสุทธิรวม (บาท)', 'อัปเดตล่าสุด']);
      shTm.getRange(1, 1, 1, 8).setBackground('#065F46').setFontColor('#FFFFFF').setFontWeight('bold');
      shTm.setFrozenRows(1);
      var nowStr2 = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm');
      Object.keys(dYm).sort().reverse().forEach(function (ym) {
        var t = dYm[ym];
        shTm.appendRow([ym, t.inv, t.re, t.voided, t.beforeVat, t.vat, t.grand, nowStr2]);
      });
    }
  } catch (_) {}
}

function setupV37Workbooks(actorLabel) {
  var props = PropertiesService.getScriptProperties();
  var wb2 = openWbCached_(WB_IDS.INVENTORY);
  var wb3 = openWbCached_(WB_IDS.JOBS);

  // Read current config before migrating Company_Config
  var oldCfgSh = getSystemWb_(wb3).getSheetByName('Company_Config');
  var cfgMap = {};
  if (oldCfgSh && oldCfgSh.getLastRow() >= 2) {
    oldCfgSh.getDataRange().getValues().slice(1).forEach(function (r) {
      if (r[0]) cfgMap[String(r[0]).trim()] = r[1];
    });
  }

  // 1. Ensure WB5 (Tax Invoices) ID is saved
  var wb5Id = String(cfgMap.TAX_INVOICE_SHEET_ID || WB_IDS.DEFAULT_WB5 || '').trim();
  var wb5 = null;
  try { wb5 = openWbCached_(wb5Id); } catch (_) { wb5 = null; }
  if (!wb5) {
    wb5 = SpreadsheetApp.create('PCT Technician — ใบกำกับภาษีและใบเสร็จรับเงิน (WB5 Tax Invoices)');
    var shDocs = wb5.getSheets()[0];
    shDocs.setName('Documents_INV_RE');
    shDocs.appendRow(['Doc_No', 'Doc_Type', 'Doc_Date', 'Source_Job_ID', 'SO_Number', 'Customer_Name', 'Customer_Tax_ID', 'Branch_Code', 'Customer_Address', 'Customer_Phone', 'Items_JSON', 'Subtotal', 'Discount_Amount', 'Before_VAT', 'VAT_Rate', 'VAT_Amount', 'Grand_Total', 'Baht_Text', 'Payment_Status', 'Payment_Method', 'Transfer_Date', 'Note', 'Issued_By', 'Issued_At', 'Void_Reason', 'Voided_By', 'Voided_At']);
    var shLines = wb5.insertSheet('Tax_Invoice_Lines');
    shLines.appendRow(['Doc_No', 'Line_No', 'Code', 'Item_Name', 'Qty', 'Unit', 'Unit_Price', 'Discount', 'Line_Total']);
    wb5Id = wb5.getId();
  }

  // 2. Create or open WB6: Van Stock & Audit (separated from WB2 Warehouse costs!)
  var wb6Id = String(props.getProperty('VAN_STOCK_SHEET_ID') || cfgMap.VAN_STOCK_SHEET_ID || '').trim();
  var wb6 = null;
  if (wb6Id) {
    try { wb6 = openWbCached_(wb6Id); } catch (_) { wb6 = null; }
  }
  if (!wb6) {
    wb6 = SpreadsheetApp.create('PCT Technician — สต็อกรายรถและตรวจนับ (WB6 Van Stock & Audit)');
    wb6Id = wb6.getId();
    _WB_OPEN_CACHE_[wb6Id] = wb6;
  }
  copyTabLosslessIfMissing_(wb2, wb6, 'Vehicle_Stock_Balance', ['Plate_No', 'Stock_SKU', 'Item_Name', 'Unit', 'Opening_Qty', 'Total_Transfer_In', 'Total_Job_Used', 'Total_Return_Out', 'Audit_Adjust', 'Current_On_Van', 'Max_Cap', 'Available_To_Request', 'Status', 'Free_Pkg_Used', 'Billed_Extra_Used']);
  copyTabLosslessIfMissing_(wb2, wb6, 'Stock_Audit', ['Audit_ID', 'Audit_Date', 'Plate_No', 'Stock_SKU', 'Item_Name', 'Unit', 'System_Qty', 'Physical_Count', 'Variance', 'Status', 'Auditor_ID', 'Note']);
  removeDefaultBlankSheet_(wb6);
  props.setProperty('VAN_STOCK_SHEET_ID', wb6Id);

  // 3. Create or open WB7: System Auth, Config & Audit Log (Manager Only — separated from WB3 QA!)
  var wb7Id = String(props.getProperty('SYSTEM_AUTH_SHEET_ID') || cfgMap.SYSTEM_AUTH_SHEET_ID || '').trim();
  var wb7 = null;
  if (wb7Id) {
    try { wb7 = openWbCached_(wb7Id); } catch (_) { wb7 = null; }
  }
  if (!wb7) {
    wb7 = SpreadsheetApp.create('PCT Technician — ผู้ใช้งาน ความปลอดภัย & ตั้งค่าระบบ (WB7 System Auth)');
    wb7Id = wb7.getId();
    _WB_OPEN_CACHE_[wb7Id] = wb7;
  }
  copyTabLosslessIfMissing_(wb3, wb7, 'Users_Auth', ['User_ID', 'Full_Name', 'Role', 'PIN_Hash', 'Default_Plate', 'Active', 'Note', 'Password_Updated_At']);
  copyTabLosslessIfMissing_(wb3, wb7, 'Company_Config', ['Config_Key', 'Config_Value', 'Description']);
  copyTabLosslessIfMissing_(wb3, wb7, 'Audit_Log', ['Log_ID', 'Timestamp', 'Actor_ID', 'Role', 'Action', 'Target_Type', 'Target_ID', 'Details_JSON']);
  removeDefaultBlankSheet_(wb7);
  props.setProperty('SYSTEM_AUTH_SHEET_ID', wb7Id);

  // 4. Persist all WB5 / WB6 / WB7 IDs & URLs into WB7 Company_Config (and legacy WB3 Company_Config for safety)
  setConfigKey_('TAX_INVOICE_SHEET_ID', wb5Id, 'Workbook 5: ใบกำกับภาษีและใบเสร็จรับเงิน');
  setConfigKey_('TAX_INVOICE_SHEET_URL', wb5.getUrl(), 'ลิงก์เปิด Workbook 5');
  setConfigKey_('VAN_STOCK_SHEET_ID', wb6Id, 'Workbook 6: สต็อกรายรถและตรวจนับ (แยกจากราคาทุนคลังกลาง)');
  setConfigKey_('VAN_STOCK_SHEET_URL', wb6.getUrl(), 'ลิงก์เปิด Workbook 6');
  setConfigKey_('SYSTEM_AUTH_SHEET_ID', wb7Id, 'Workbook 7: ผู้ใช้งาน รหัสผ่าน และตั้งค่าระบบ (เฉพาะ Manager)');
  setConfigKey_('SYSTEM_AUTH_SHEET_URL', wb7.getUrl(), 'ลิงก์เปิด Workbook 7');

  // 5. Sync all per-vehicle stock tabs into WB6
  var syncRes = syncAllVanSheetTabs();

  // 6. Hide migrated tabs in WB2 & WB3 so each workbook stays clean & department-isolated (zero data deleted!)
  var plates = sheetToObjects_(wb2.getSheetByName('Vehicles')).map(function (v) { return String(v.Plate_No || '').trim(); }).filter(Boolean);
  ['Vehicle_Stock_Balance', 'Stock_Audit'].concat(plates).forEach(function (tabName) {
    var oldTab = wb2.getSheetByName(tabName);
    if (oldTab && wb2.getSheets().length > 1) {
      try { oldTab.hideSheet(); } catch (_) {}
    }
  });
  ['Users_Auth', 'Company_Config', 'Audit_Log'].forEach(function (tabName) {
    var oldTab = wb3.getSheetByName(tabName);
    if (oldTab && wb3.getSheets().length > 1) {
      try { oldTab.hideSheet(); } catch (_) {}
    }
  });

  // 7. Refresh monthly summary tabs in WB3 and WB5
  refreshMonthlySummarySheets_(wb3, wb5);

  Logger.log('PCT v3.7 7-Workbook Architecture Ready! WB6=' + wb6.getUrl() + ' | WB7=' + wb7.getUrl());
  return {
    ok: true,
    syncedVanTabs: syncRes.count,
    workbooks: {
      migrated7: true,
      wb1: { id: WB_IDS.CATALOG, url: 'https://docs.google.com/spreadsheets/d/' + WB_IDS.CATALOG + '/edit' },
      wb2: { id: WB_IDS.INVENTORY, url: 'https://docs.google.com/spreadsheets/d/' + WB_IDS.INVENTORY + '/edit' },
      wb3: { id: WB_IDS.JOBS, url: 'https://docs.google.com/spreadsheets/d/' + WB_IDS.JOBS + '/edit' },
      wb4: { id: WB_IDS.KNOWLEDGE, url: 'https://docs.google.com/spreadsheets/d/' + WB_IDS.KNOWLEDGE + '/edit' },
      wb5: { id: wb5Id, url: wb5.getUrl() },
      wb6: { id: wb6Id, url: wb6.getUrl() },
      wb7: { id: wb7Id, url: wb7.getUrl() }
    }
  };
}

function handleMigrateTo7Workbooks_(sess) {
  var res = setupV37Workbooks(sess.userId);
  appendAudit_(sess, 'MIGRATE_7_WORKBOOKS', 'SYSTEM', 'WB1_TO_WB7', {
    wb5: res.workbooks.wb5.id,
    wb6: res.workbooks.wb6.id,
    wb7: res.workbooks.wb7.id
  });
  return res;
}

function handleGetAuditLog_(payload) {
  const limit = Math.min(300, Math.max(20, Number((payload && payload.limit) || 150)));
  const sysWb = getSystemWb_();
  let sh = sysWb.getSheetByName('Audit_Log');
  if (!sh) {
    const wb3 = openWbCached_(WB_IDS.JOBS);
    sh = wb3.getSheetByName('Audit_Log');
  }
  if (!sh || sh.getLastRow() < 2) return { ok: true, logs: [] };
  const all = sheetToObjects_(sh).filter(r => r.Action || r.Timestamp || r.Actor_ID);
  return { ok: true, logs: all.slice(-limit).reverse() };
}

function setupV38SecurityAndDemo() {
  setupV36Schema();
  var wb1 = openWbCached_(WB_IDS.CATALOG);
  var wb2 = openWbCached_(WB_IDS.INVENTORY);
  var vanWb = getVanStockWb_(wb2);

  // 1. Remove any free elbow (ข้องอ) row from WB1 free packages sheet
  var shPkg = wb1.getSheetByName('แพ็กเกจและประวัติ');
  if (shPkg && shPkg.getLastRow() >= 2) {
    var pData = shPkg.getDataRange().getValues();
    for (var r = pData.length - 1; r >= 1; r--) {
      if (/ข้องอ|elbow/i.test(pData[r].join(' '))) {
        shPkg.deleteRow(r + 1);
      }
    }
  }

  // 2. Ensure DEMO-TEST vehicle exists in Vehicles + initialize mock stock in Vehicle_Stock_Balance (WB6/WB2)
  var shVeh = vanWb.getSheetByName('Vehicles') || wb2.getSheetByName('Vehicles');
  if (shVeh) {
    var vehs = sheetToObjects_(shVeh);
    var hasDemo = vehs.some(function (v) { return String(v.Plate_No || '').trim().toUpperCase() === 'DEMO-TEST'; });
    if (!hasDemo) {
      var vHdr = shVeh.getRange(1, 1, 1, shVeh.getLastColumn()).getValues()[0];
      appendByHeader_(shVeh, vHdr, {
        Plate_No: 'DEMO-TEST',
        Team_Name: 'รถ Demo ทดสอบระบบ (ไม่นับต้นทุนจริง)',
        Driver_Name: 'Admin / Manager Demo',
        Active: 'ใช่',
        Note: 'Demo test vehicle'
      });
    }
  }

  var shBal = vanWb.getSheetByName('Vehicle_Stock_Balance');
  var shWh = wb2.getSheetByName('Warehouse_Stock');
  if (shBal && shWh) {
    var existingDemoSkus = {};
    sheetToObjects_(shBal).forEach(function (b) {
      if (String(b.Plate_No || '').trim().toUpperCase() === 'DEMO-TEST') {
        existingDemoSkus[String(b.Stock_SKU || '').trim().toUpperCase()] = true;
      }
    });
    var bHdr = shBal.getRange(1, 1, 1, shBal.getLastColumn()).getValues()[0];
    var nowIso = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
    sheetToObjects_(shWh).filter(function (w) { return w.Stock_SKU; }).forEach(function (w) {
      var sku = String(w.Stock_SKU).trim().toUpperCase();
      if (existingDemoSkus[sku]) return;
      var cap = Number(w.Default_Van_Cap || 50) || 50;
      appendByHeader_(shBal, bHdr, {
        Plate_No: 'DEMO-TEST',
        Stock_SKU: sku,
        Item_Name: w.Item_Name_TH || w.Item_Name || sku,
        Unit: w.Van_Unit || w.Unit || 'ชิ้น',
        Opening_Qty: cap,
        Total_Transfer_In: 0,
        Total_Job_Used: 0,
        Total_Return_Out: 0,
        Current_On_Van: cap,
        Max_Cap: cap,
        Available_To_Request: 0,
        Free_Pkg_Used: 0,
        Billed_Extra_Used: 0,
        Last_Updated: nowIso
      });
    });
  }

  var res = syncAllVanSheetTabs();
  Logger.log('PCT v3.8 Security & Demo Setup Complete! DEMO-TEST initialized, elbow free removed, synced ' + res.count + ' van tabs.');
}

/* ============================================================================
 * QUOTATION TEMPLATE & VERSIONED REGISTRY (Admin & Manager — Save as New QT)
 * ============================================================================ */
var QUOTATIONS_HEADERS = [
  'Quote_No', 'Parent_Quote_No', 'Quote_Date', 'Valid_Days',
  'Source_Job_ID', 'SO_Number', 'Plate_No',
  'Customer_Name', 'Customer_Phone', 'Customer_Tax_ID', 'Customer_Address',
  'Items_JSON', 'Subtotal', 'Discount_Amount', 'Before_VAT',
  'VAT_Rate', 'VAT_Amount', 'Grand_Total', 'Baht_Text',
  'Note', 'Status', 'Created_By', 'Created_At', 'Updated_By', 'Updated_At'
];

function getOrCreateQuotationsSheet_() {
  var wb3 = openWbCached_(WB_IDS.JOBS);
  var sh = wb3.getSheetByName('Quotations');
  if (!sh) {
    sh = wb3.insertSheet('Quotations');
    sh.appendRow(QUOTATIONS_HEADERS);
    sh.setFrozenRows(1);
  } else {
    ensureHeaders_(sh, QUOTATIONS_HEADERS);
  }
  return sh;
}

function handleGetQuotations_(payload) {
  var sh = getOrCreateQuotationsSheet_();
  var list = sheetToObjects_(sh).filter(function (q) { return q.Quote_No; });
  list.forEach(function (q) {
    q.Customer_Phone = normalizePhoneDisplay_(q.Customer_Phone);
    q.Customer_Tax_ID = String(q.Customer_Tax_ID || '').replace(/^'+/, '');
    q.Quote_Date = normalizeDateStr_(q.Quote_Date);
  });
  list.reverse();
  return { ok: true, quotations: list.slice(0, 400) };
}

function handleSaveQuotation_(sess, payload) {
  var sh = getOrCreateQuotationsSheet_();
  var hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var mode = String(payload.mode || 'NEW').toUpperCase(); // 'NEW' | 'UPDATE'
  var existingNo = String(payload.quoteNo || '').trim();
  var parentNo = String(payload.parentQuoteNo || (mode === 'NEW' && existingNo ? existingNo : '')).trim();
  var nowIso = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");

  var rawItems = Array.isArray(payload.items) ? payload.items : [];
  var items = rawItems.map(function (it) {
    var qty = Math.max(0, Number(it.qty || 0));
    var unitPrice = Math.max(0, Number(it.unitPrice || 0));
    var gross = round2_(qty * unitPrice);
    var discPct = Math.min(100, Math.max(0, Number(it.discountPct || 0)));
    var discAmt = it.discountAmt != null ? Math.max(0, Number(it.discountAmt)) : round2_(gross * (discPct / 100));
    var lineTotal = round2_(Math.max(0, gross - discAmt));
    return {
      code: String(it.code || ''),
      name: String(it.name || '').trim(),
      qty: qty,
      unit: String(it.unit || 'ชิ้น').trim(),
      unitPrice: unitPrice,
      discountPct: discPct,
      discountAmt: discAmt,
      lineTotal: lineTotal
    };
  }).filter(function (x) { return x.name && x.qty > 0; });

  if (!items.length) return { ok: false, error: 'กรุณาระบุรายการในใบเสนอราคาอย่างน้อย 1 รายการ' };
  var custName = String(payload.customerName || '').trim();
  if (!custName) return { ok: false, error: 'กรุณาระบุชื่อลูกค้า' };

  var subtotal = round2_(items.reduce(function (s, x) { return s + x.lineTotal; }, 0));
  var discount = round2_(Math.min(subtotal, Math.max(0, Number(payload.discountAmount || 0))));
  var beforeVat = round2_(Math.max(0, subtotal - discount));
  var vatRate = payload.vatRate != null ? Number(payload.vatRate) : 7;
  var vatAmt = round2_(beforeVat * (vatRate / 100));
  var grandTotal = round2_(beforeVat + vatAmt);

  if (mode === 'UPDATE' && existingNo) {
    var data = sh.getDataRange().getValues();
    for (var r = 1; r < data.length; r++) {
      if (String(data[r][0]).trim() === existingNo) {
        var updObj = {
          Quote_Date: payload.quoteDate || todayIso_(),
          Valid_Days: Number(payload.validDays || 15),
          Source_Job_ID: String(payload.sourceJobId || data[r][hdr.indexOf('Source_Job_ID')] || ''),
          SO_Number: String(payload.soNumber || '').trim().toUpperCase(),
          Plate_No: String(payload.plateNo || '').trim(),
          Customer_Name: custName,
          Customer_Phone: formatPhoneForSheet_(payload.customerPhone),
          Customer_Tax_ID: payload.customerTaxId ? "'" + String(payload.customerTaxId).trim().replace(/^'+/, '') : '',
          Customer_Address: String(payload.customerAddress || '').trim(),
          Items_JSON: JSON.stringify(items),
          Subtotal: subtotal,
          Discount_Amount: discount,
          Before_VAT: beforeVat,
          VAT_Rate: vatRate,
          VAT_Amount: vatAmt,
          Grand_Total: grandTotal,
          Baht_Text: String(payload.bahtText || ''),
          Note: String(payload.note || '').trim(),
          Updated_By: sess.userId,
          Updated_At: nowIso
        };
        writeRowByHeader_(sh, r + 1, hdr, updObj);
        appendAudit_(sess, 'UPDATE_QUOTATION', 'QUOTATION', existingNo, { soNumber: updObj.SO_Number, grandTotal: grandTotal });
        updObj.Quote_No = existingNo;
        updObj.Parent_Quote_No = String(data[r][hdr.indexOf('Parent_Quote_No')] || '');
        updObj.Status = String(data[r][hdr.indexOf('Status')] || 'ACTIVE');
        updObj.Customer_Phone = normalizePhoneDisplay_(updObj.Customer_Phone);
        updObj.Customer_Tax_ID = String(updObj.Customer_Tax_ID || '').replace(/^'+/, '');
        return { ok: true, mode: 'UPDATE', quotation: updObj };
      }
    }
  }

  // Create NEW Quotation (Save as New)
  var newQuoteNo = nextSeq_('SEQ_QT', 'QT');
  var newObj = {
    Quote_No: newQuoteNo,
    Parent_Quote_No: parentNo,
    Quote_Date: payload.quoteDate || todayIso_(),
    Valid_Days: Number(payload.validDays || 15),
    Source_Job_ID: String(payload.sourceJobId || ''),
    SO_Number: String(payload.soNumber || '').trim().toUpperCase(),
    Plate_No: String(payload.plateNo || '').trim(),
    Customer_Name: custName,
    Customer_Phone: formatPhoneForSheet_(payload.customerPhone),
    Customer_Tax_ID: payload.customerTaxId ? "'" + String(payload.customerTaxId).trim().replace(/^'+/, '') : '',
    Customer_Address: String(payload.customerAddress || '').trim(),
    Items_JSON: JSON.stringify(items),
    Subtotal: subtotal,
    Discount_Amount: discount,
    Before_VAT: beforeVat,
    VAT_Rate: vatRate,
    VAT_Amount: vatAmt,
    Grand_Total: grandTotal,
    Baht_Text: String(payload.bahtText || ''),
    Note: String(payload.note || '').trim(),
    Status: 'ACTIVE',
    Created_By: sess.userId,
    Created_At: nowIso,
    Updated_By: sess.userId,
    Updated_At: nowIso
  };
  appendByHeader_(sh, hdr, newObj);
  appendAudit_(sess, 'CREATE_QUOTATION', 'QUOTATION', newQuoteNo, { parentQuoteNo: parentNo, soNumber: newObj.SO_Number, grandTotal: grandTotal });
  newObj.Customer_Phone = normalizePhoneDisplay_(newObj.Customer_Phone);
  newObj.Customer_Tax_ID = String(newObj.Customer_Tax_ID || '').replace(/^'+/, '');
  return { ok: true, mode: 'NEW', quotation: newObj };
}

function handleVoidQuotation_(sess, payload) {
  var qNo = String(payload.quoteNo || '').trim();
  if (!qNo) return { ok: false, error: 'Missing quoteNo' };
  var sh = getOrCreateQuotationsSheet_();
  var data = sh.getDataRange().getValues();
  var hdr = data[0];
  var nowIso = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
  for (var r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim() === qNo) {
      sh.getRange(r + 1, hdr.indexOf('Status') + 1).setValue('CANCELLED');
      sh.getRange(r + 1, hdr.indexOf('Updated_By') + 1).setValue(sess.userId);
      sh.getRange(r + 1, hdr.indexOf('Updated_At') + 1).setValue(nowIso);
      appendAudit_(sess, 'VOID_QUOTATION', 'QUOTATION', qNo, { reason: payload.reason || '' });
      return { ok: true };
    }
  }
  return { ok: false, error: 'Quotation not found' };
}
