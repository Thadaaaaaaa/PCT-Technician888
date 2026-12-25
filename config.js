window.PCT_CONFIG = {
  appName: 'PCT v3',
  version: '3.7.0',
  apiMode: 'gas', // 'gas' (Google Apps Script) | future: 'supabase'
  apiUrl: 'https://script.google.com/macros/s/AKfycbz3NNqb8zRf_3xv-7ulNCYhPNufI-Ju_g96s6y-GiTJI0e7Vui3X1InccYWxbXaREje/exec',

  sheets: {
    catalog:     'https://docs.google.com/spreadsheets/d/1yekgpddfvcl0l1aSYTrRvU_iEwktS8C5ka-w87hFneI/edit',
    inventory:   'https://docs.google.com/spreadsheets/d/1z-4PJbWGgiffqCafRkF9vahrPIRPpA-udJBMnGO8fJ0/edit',
    jobs:        'https://docs.google.com/spreadsheets/d/15AfnDARQLZN-wMPfk6Fdg6crAvsBFB1Ez0gJtmYMcRo/edit',
    knowledge:   'https://docs.google.com/spreadsheets/d/19u1BqX6yKBDqzm1xsRH5S_FRA8MQKRzmegcHvim6ns8/edit',
    taxInvoices: 'https://docs.google.com/spreadsheets/d/1U_CLRcYbNUtSEDzZpQ3shZi4XhQsz0vtCRyCelsW1VQ/edit', // Workbook 5: แยกไฟล์ใบกำกับภาษีเฉพาะบัญชี
    vanStock:    '', // Workbook 6: สต็อกรายรถและตรวจนับ (สร้างอัตโนมัติเมื่อกดแยก 7 ชีท)
    systemAuth:  ''  // Workbook 7: ผู้ใช้งาน รหัสผ่าน & ตั้งค่าระบบ (เฉพาะ Manager)
  },

  drive: {
    managerEmail: 'thada.konklang96@gmail.com',
    rootFolderId: '13FQKKzrVDlgBBJNCrS24X2N3l2BNdG5G',
    rootFolderName: 'PCT_Technician_Files'
  },

  orderRule: {
    prefixes: ['ASTH'],
    length: 18,
    digitsAfterPrefix: true,
    example: 'ASTH..............'
  },

  defaultVehicles: [
    '4ฒฌ3421','4ฒฌ3422','4ฒฌ3423','4ฒฌ3425','4ฒฌ3426',
    '4ฒฌ3429','4ฒฌ3430','4ฒฌ3433','4ฒญ4172','4ฒญ4173','4ฒญ4174'
  ],

  defaultCompany: {
    nameTh: 'บริษัท พรีซิชั่น คอมมิวนิเคชั่น เทคโนโลยี จำกัด',
    nameEn: 'PRECISION COMMUNICATION TECHNOLOGY CO., LTD.',
    taxId: '0105568165636',
    branch: 'สำนักงานใหญ่ (Head Office)',
    address: 'เลขที่ 465-465/1-2 หมู่ที่ 3 ตำบลเทพารักษ์ อำเภอเมืองสมุทรปราการ จังหวัดสมุทรปราการ 10270',
    phone: '-',
    site: 'Bangna 邦纳',
    bankName: 'K SHOP (Thai QR Payment / PromptPay)',
    bankAccountNo: '',
    bankAccountName: 'บจก. พรีซิชั่น คอมมิวนิเคชั่น เทคโนโลยี',
    kshopRefNo: 'KPS004KB000002280471',
    lineOaId: '@703mukgs',
    lineOaUrl: 'https://lin.ee/PiNJCZ6',
    vatRate: 7,
    vatMode: 'exclusive',
    orderPrefix: 'ASTH',
    orderLength: 18,
    managerDriveEmail: 'thada.konklang96@gmail.com',
    taxInvoiceSheetUrl: ''
  }
};
