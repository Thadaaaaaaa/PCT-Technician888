/**
 * PCT Technician & FlowAccount-Style Back-Office Configuration
 * เมื่อ Deploy Google Apps Script (apps-script/Code.gs) เป็น Web App แล้ว
 * นำ URL (/exec) มาวางที่ apiUrl ด้านล่าง หรือใส่ในหน้า "ตั้งค่า" ของเว็บได้เลย
 */
window.PCT_CONFIG = {
  appName: 'PCT Technician & Back-Office',
  version: '4.0.0',
  apiUrl: '', // วาง URL ของ Google Apps Script Web App (/exec) ที่นี่ หรือตั้งค่าผ่านหน้าเว็บ

  sheets: {
    catalog:   'https://docs.google.com/spreadsheets/d/1yekgpddfvcl0l1aSYTrRvU_iEwktS8C5ka-w87hFneI/edit',
    inventory: 'https://docs.google.com/spreadsheets/d/1z-4PJbWGgiffqCafRkF9vahrPIRPpA-udJBMnGO8fJ0/edit',
    jobs:      'https://docs.google.com/spreadsheets/d/15AfnDARQLZN-wMPfk6Fdg6crAvsBFB1Ez0gJtmYMcRo/edit'
  },

  defaultVehicles: [
    '4ฒฌ3421','4ฒฌ3422','4ฒฌ3423','4ฒฌ3425','4ฒฌ3426',
    '4ฒฌ3429','4ฒฌ3430','4ฒฌ3433','4ฒญ4172','4ฒญ4173','4ฒญ4174'
  ],

  defaultCompany: {
    nameTh: 'บริษัท อี้ฉี อินเทลลิเจนท์ เทคโนโลยี (ประเทศไทย) จำกัด',
    nameEn: 'YIQI INTELLIGENT TECHNOLOGY (THAILAND) CO., LTD.',
    taxId: '0105568165636',
    branch: 'สำนักงานใหญ่ (Head Office)',
    address: 'เลขที่ 465-465/1-2 หมู่ที่ 3 ต.เทพารักษ์ อ.เมืองสมุทรปราการ จ.สมุทรปราการ 10270',
    phone: '-',
    site: 'Bangna 邦纳',
    bankName: 'ธนาคารกสิกรไทย (KBank)',
    bankAccountNo: '216-8-17329-9',
    bankAccountName: 'Precision Communication Technology Co., Ltd.',
    lineOaId: '@703mukgs',
    lineOaUrl: 'https://lin.ee/PiNJCZ6',
    vatRate: 7,
    vatMode: 'exclusive'
  }
};
