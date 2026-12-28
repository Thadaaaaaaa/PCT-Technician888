/**
 * PCT v3.0 — Zero-Dependency Client-Side ZIP & Official Tax Invoice (.xlsx) Generator
 * - PCTExport.buildZip(entries): Creates standard ZIP Blob (CRC32 + UTF-8 filenames)
 * - PCTExport.buildTaxInvoiceXlsx(doc, company): Creates 1-page A4 Excel (.xlsx) matching
 *   "ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า" (Original Tax Invoice / Delivery Order) with live formulas + BAHTTEXT
 * - PCTExport.downloadBlob(blob, filename): Triggers browser download
 */
(function (global) {
  'use strict';

  const te = new TextEncoder();

  /* ============================================================
   * 1. PURE-JS ZIP BUILDER (STORE + CRC32 + UTF-8 Flag)
   * ============================================================ */
  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function u16(v) { return [v & 0xFF, (v >>> 8) & 0xFF]; }
  function u32(v) { return [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF]; }

  function dosDateTime(date) {
    const d = date || new Date();
    const yr = Math.max(1980, d.getFullYear());
    const dosDate = ((yr - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    return { dosDate, dosTime };
  }

  function buildZipBytes(entries) {
    const now = dosDateTime(new Date());
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const ent of entries) {
      const nameBytes = te.encode(String(ent.name || 'file.bin').replace(/^\/+/, ''));
      const dataBytes = ent.data instanceof Uint8Array
        ? ent.data
        : te.encode(String(ent.data || ''));
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local File Header (30 + nameLen)
      const lh = new Uint8Array([
        0x50, 0x4B, 0x03, 0x04,
        20, 0,                  // version needed 2.0
        0x00, 0x08,             // UTF-8 filename flag (bit 11)
        0, 0,                   // compression: 0 (STORE)
        ...u16(now.dosTime),
        ...u16(now.dosDate),
        ...u32(crc),
        ...u32(size),
        ...u32(size),
        ...u16(nameBytes.length),
        0, 0
      ]);
      localParts.push(lh, nameBytes, dataBytes);

      // Central Directory Header (46 + nameLen)
      const ch = new Uint8Array([
        0x50, 0x4B, 0x01, 0x02,
        20, 0,                  // version made by
        20, 0,                  // version needed
        0x00, 0x08,             // UTF-8 flag
        0, 0,                   // compression: STORE
        ...u16(now.dosTime),
        ...u16(now.dosDate),
        ...u32(crc),
        ...u32(size),
        ...u32(size),
        ...u16(nameBytes.length),
        0, 0, 0, 0, 0, 0,       // extraLen(2) + commentLen(2) + diskStart(2)
        0, 0, 0, 0, 0, 0,       // internalAttr(2) + externalAttr(4)
        ...u32(offset)
      ]);
      centralParts.push(ch, nameBytes);
      offset += lh.length + nameBytes.length + size;
    }

    let cdSize = 0;
    for (const p of centralParts) cdSize += p.length;

    const eocd = new Uint8Array([
      0x50, 0x4B, 0x05, 0x06,
      0, 0, 0, 0,
      ...u16(entries.length),
      ...u16(entries.length),
      ...u32(cdSize),
      ...u32(offset),
      0, 0
    ]);

    const totalLen = offset + cdSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of localParts) { out.set(p, pos); pos += p.length; }
    for (const p of centralParts) { out.set(p, pos); pos += p.length; }
    out.set(eocd, pos);
    return out;
  }

  function buildZip(entries, mime) {
    const bytes = buildZipBytes(entries);
    return new Blob([bytes], { type: mime || 'application/zip' });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try { document.body.removeChild(a); } catch (_) {}
      URL.revokeObjectURL(url);
    }, 60000);
  }

  /* ============================================================
   * 2. OFFICIAL PRECISION 5-COPY TAX INVOICE / DELIVERY ORDER + RECEIPT (.xlsx)
   *    Matches TI26120000_precision_-_For_Copy.xls ("เอกสารออกเป็นชุด")
   *    - Supports copyMode: 'full5' (5 sheets), 'customer2' (2 sheets), 'orig1' (1 sheet)
   *    - 6 trilingual columns, live formulas + BAHTTEXT, 100% editable in Excel
   * ============================================================ */
  function xmlEsc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colLetter(idx1) {
    let n = idx1;
    let s = '';
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function formatShortDateDMYY(raw) {
    if (!raw) return '';
    const s = String(raw).trim().replace(/^'+/, '');
    if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(s)) return s;
    const iso = (global.PCT && global.PCT.toBangkokDateStr)
      ? global.PCT.toBangkokDateStr(raw)
      : (() => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
          const d = new Date(s);
          if (!isNaN(d.getTime())) {
            const bkk = new Date(d.getTime() + 7 * 3600 * 1000);
            return `${bkk.getUTCFullYear()}-${String(bkk.getUTCMonth() + 1).padStart(2, '0')}-${String(bkk.getUTCDate()).padStart(2, '0')}`;
          }
          return '';
        })();
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${Number(m[3])}/${Number(m[2])}/${m[1].slice(-2)}`;
    return s;
  }

  const XLSX_COPY_SETS = {
    full5: [
      { tabName: 'ต้นฉบับใบกำกับภาษี(ลูกค้า)', kind: 'tax_invoice', copyCorner: 'สำหรับลูกค้า客户联', titleTh: 'ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า', titleEn: 'ORIGINAL TAX INVOICE / ORIGINAL DELIVERY ORDER' },
      { tabName: 'ต้นฉบับใบเสร็จ(ลูกค้า)', kind: 'receipt', copyCorner: 'สำหรับลูกค้า客户联', titleTh: 'ต้นฉบับใบเสร็จรับเงิน', titleEn: 'ORIGINAL RECEIPT' },
      { tabName: 'สำเนาใบกำกับภาษี(บัญชี)', kind: 'tax_invoice', copyCorner: 'สำหรับบัญชี会计联', titleTh: 'สำเนาใบกำกับภาษี / ใบส่งสินค้า', titleEn: 'COPY TAX INVOICE / COPY DELIVERY ORDER' },
      { tabName: 'สำเนาใบเสร็จ(บัญชี)', kind: 'receipt', copyCorner: 'สำหรับบัญชี会计联', titleTh: 'สำเนาใบเสร็จรับเงิน', titleEn: 'COPY RECEIPT' },
      { tabName: 'สำเนาใบกำกับภาษี(บริษัท)', kind: 'tax_invoice', copyCorner: 'สำหรับบริษัท公司留存', titleTh: 'สำเนาใบกำกับภาษี / ใบส่งสินค้า', titleEn: 'COPY TAX INVOICE / COPY DELIVERY ORDER' }
    ],
    customer2: [
      { tabName: 'ต้นฉบับใบกำกับภาษี(ลูกค้า)', kind: 'tax_invoice', copyCorner: 'สำหรับลูกค้า客户联', titleTh: 'ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า', titleEn: 'ORIGINAL TAX INVOICE / ORIGINAL DELIVERY ORDER' },
      { tabName: 'ต้นฉบับใบเสร็จ(ลูกค้า)', kind: 'receipt', copyCorner: 'สำหรับลูกค้า客户联', titleTh: 'ต้นฉบับใบเสร็จรับเงิน', titleEn: 'ORIGINAL RECEIPT' }
    ],
    orig1: [
      { tabName: 'ต้นฉบับใบกำกับภาษี(ลูกค้า)', kind: 'tax_invoice', copyCorner: 'สำหรับลูกค้า客户联', titleTh: 'ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า', titleEn: 'ORIGINAL TAX INVOICE / ORIGINAL DELIVERY ORDER' }
    ]
  };

  function buildSinglePrecisionSheetXml(spec, data, isFirstTab) {
    const isRc = spec.kind === 'receipt';
    const rowsMap = new Map();
    const merges = [];

    function setCell(r, c, value, styleId, opts) {
      if (!rowsMap.has(r)) rowsMap.set(r, { cells: new Map(), height: null });
      rowsMap.get(r).cells.set(c, { value, styleId: styleId || 0, opts: opts || {} });
    }
    function setRowHeight(r, h) {
      if (!rowsMap.has(r)) rowsMap.set(r, { cells: new Map(), height: h });
      else rowsMap.get(r).height = h;
    }
    function merge(r1, c1, r2, c2, fillStyleId) {
      merges.push(`${colLetter(c1)}${r1}:${colLetter(c2)}${r2}`);
      if (fillStyleId != null) {
        for (let r = r1; r <= r2; r++) {
          for (let c = c1; c <= c2; c++) {
            if (!rowsMap.has(r) || !rowsMap.get(r).cells.has(c)) {
              setCell(r, c, '', fillStyleId);
            }
          }
        }
      }
    }

    // 6-column layout (A..F):
    // A: ลำดับ (9) | B: รายละเอียด (44) | C: จำนวน (12) | D: หน่วย (10) | E: ราคา/หน่วย (16) | F: จำนวนเงิน (17)

    // --- HEADER BLOCK (Rows 1-5) ---
    setRowHeight(1, 22);
    setCell(1, 1, data.compNameTh, 1);
    merge(1, 1, 1, 5);
    setCell(1, 6, spec.copyCorner, 19);

    setRowHeight(2, 18);
    setCell(2, 1, data.compNameEn, 2);
    merge(2, 1, 2, 5);
    setCell(2, 6, 'เอกสารออกเป็นชุด', 20);

    setRowHeight(3, 16);
    setCell(3, 1, data.compAddrTh, 3);
    merge(3, 1, 3, 6);

    setRowHeight(4, 16);
    setCell(4, 1, data.compAddrEn, 3);
    merge(4, 1, 4, 6);

    setRowHeight(5, 16);
    setCell(5, 1, data.compTaxLine, 3);
    merge(5, 1, 5, 6);

    setRowHeight(6, 6);

    // --- TITLE BANNER (Rows 7-8) ---
    setRowHeight(7, 22);
    setCell(7, 1, spec.titleTh, 4);
    merge(7, 1, 7, 6, 4);

    setRowHeight(8, 18);
    setCell(8, 1, spec.titleEn, 5);
    merge(8, 1, 8, 6, 5);

    setRowHeight(9, 6);

    // --- CUSTOMER & DOC META BLOCK (Rows 10-12) ---
    setRowHeight(10, 20);
    setCell(10, 1, `นามลูกค้า/Customer Name:  ${data.custName}`, 6);
    merge(10, 1, 10, 4, 6);
    setCell(10, 5, 'เลขที่/No./编号', 21);
    setCell(10, 6, data.docNo, 22);

    setRowHeight(11, 28);
    setCell(11, 1, `ที่อยู่/Address:  ${data.custAddr}`, 6);
    merge(11, 1, 11, 4, 6);
    setCell(11, 5, 'วันที่/Date/日期', 21);
    setCell(11, 6, data.docDate, 22);

    setRowHeight(12, 22);
    const hoMark = data.isHeadOffice ? '[X]' : '[ ]';
    const brMark = !data.isHeadOffice ? '[X]' : '[ ]';
    const brTxt = !data.isHeadOffice && data.branchText ? ` ${data.branchText}` : '';
    setCell(12, 1, `เลขประจำตัวผู้เสียภาษี/Tax ID:  ${data.custTax}    ${hoMark} สำนักงานใหญ่ (Head Office)   ${brMark} สาขาที่ (Branch)${brTxt}`, 6);
    merge(12, 1, 12, 4, 6);
    setCell(12, 5, 'อ้างอิง/SO', 21);
    setCell(12, 6, data.soNo || '-', 22);

    setRowHeight(13, 6);

    // --- ITEM TABLE HEADER (Row 14) ---
    setRowHeight(14, 30);
    const hdrStyle = isRc ? 23 : 7;
    const headers = [
      'ลำดับ\nNo.序号',
      'รายละเอียด\nDetail摘要',
      'จำนวน\nQuantity数量',
      'หน่วย\nUnit单位',
      'ราคา/หน่วย\nUnit Price单价',
      'จำนวนเงิน\nAmount金额'
    ];
    headers.forEach((h, i) => setCell(14, i + 1, h, hdrStyle));

    // --- ITEM ROWS (Rows 15..endItemRow) ---
    const startItemRow = 15;
    const minItemRows = Math.max(14, data.items.length);
    const endItemRow = startItemRow + minItemRows - 1;
    for (let i = 0; i < minItemRows; i++) {
      const r = startItemRow + i;
      setRowHeight(r, 19);
      const it = data.items[i];
      if (it) {
        setCell(r, 1, i + 1, 9, { type: 'n' });
        setCell(r, 2, it.name, 8);
        setCell(r, 3, it.qty, 9, { type: 'n' });
        setCell(r, 4, it.unit, 9);
        setCell(r, 5, it.unitPrice, 10, { type: 'n' });
        setCell(r, 6, it.lineNet, 10, { type: 'f', formula: `ROUND(C${r}*E${r},2)` });
      } else {
        setCell(r, 1, '', 9);
        setCell(r, 2, '', 8);
        setCell(r, 3, '', 9);
        setCell(r, 4, '', 9);
        setCell(r, 5, '', 10);
        setCell(r, 6, '', 10);
      }
    }

    // --- TOTALS & LEFT NOTES/PAYMENT BLOCK (5 rows: rSub..rGrand) ---
    const rSub = endItemRow + 1;
    const rDisc = endItemRow + 2;
    const rBefore = endItemRow + 3;
    const rVat = endItemRow + 4;
    const rGrand = endItemRow + 5;

    setRowHeight(rSub, 22);
    setRowHeight(rDisc, 24);
    setRowHeight(rBefore, 26);
    setRowHeight(rVat, 24);
    setRowHeight(rGrand, 24);

    // Left row 1: ตัวอักษร./大写 + BAHTTEXT formula
    setCell(rSub, 1, 'ตัวอักษร./大写', 15);
    setCell(rSub, 2, `(${data.bahtTextVal})`, 15, { type: 'f', formula: `"("&BAHTTEXT(F${rGrand})&")"` });
    merge(rSub, 2, rSub, 3, 15);

    // Left rows 2-5: Notes (Tax Invoice) OR Payment Details (Receipt)
    if (isRc) {
      const cX = data.payMethod === 'CASH' ? '[X]' : '[ ]';
      const tX = data.payMethod === 'TRANSFER' ? '[X]' : '[ ]';
      const qX = data.payMethod === 'CHEQUE' ? '[X]' : '[ ]';
      setCell(rDisc, 1, `${cX} 现金 เงินสด วันที่ ${data.payMethod === 'CASH' ? data.payDate : '............'}  จำนวนเงิน ${data.payMethod === 'CASH' ? data.payAmtStr : '............'} บาท`, 16);
      merge(rDisc, 1, rDisc, 3);
      setCell(rBefore, 1, `${tX} 转账 เงินโอนวันที่/日期 ${data.payMethod === 'TRANSFER' ? data.payDate : '............'}  จำนวนเงิน/金额 ${data.payMethod === 'TRANSFER' ? data.payAmtStr : '............'} บาท`, 16);
      merge(rBefore, 1, rBefore, 3);
      setCell(rVat, 1, `${qX} 支票 เช็คธนาคาร/银行 ${data.chequeBank || '............'}  เลขที่/支票号 ${data.chequeNo || '............'}`, 16);
      merge(rVat, 1, rVat, 3);
      setCell(rGrand, 1, `    ลงวันที่ ${data.chequeDate || '............'}  จำนวนเงิน ${data.payMethod === 'CHEQUE' ? data.payAmtStr : '............'} บาท`, 16);
      merge(rGrand, 1, rGrand, 3);
    } else {
      setCell(rDisc, 1, 'หมายเหตุ : 1. ได้รับสินค้าตามรายการข้างบนนี้ไว้ถูกต้องแล้ว ถ้าสินค้าไม่เรียบร้อยต้องแจ้งภายใน 5 วัน มิฉะนั้นจะไม่รับผิดชอบใดๆ', 16);
      merge(rDisc, 1, rDisc, 3);
      setCell(rBefore, 1, '2. บริษัทฯจะออกใบเสร็จรับเงิน เมื่อได้มีการชำระเงินเรียบร้อยแล้ว บัญชีที่ค้างเกินกำหนด บริษัทฯจะคิดดอกเบี้ยในอัตราของธนาคาร', 16);
      merge(rBefore, 1, rBefore, 3);
      setCell(rVat, 1, '3. โปรดสั่งจ่ายเช็คในนามของ"บริษัท พรีซิชั่น คอมมิวนิเคชั่น จํากัด" เท่านั้น', 16);
      merge(rVat, 1, rVat, 3);
      setCell(rGrand, 1, '备注：1、已收到上述所列商品，如商品有问题需在5天内告知。2、收到付款后开具收据。3、支票抬头仅开给"PRECISION COMMUNICATION TECHNOLOGY CO.,LTD."', 16);
      merge(rGrand, 1, rGrand, 3);
    }

    // Right side totals (Cols D, E, F)
    setCell(rSub, 4, 'รวมเงิน\nTOTAL/合计', 11);
    merge(rSub, 4, rSub, 5, 11);
    setCell(rSub, 6, data.subtotalVal, 12, { type: 'f', formula: `SUM(F${startItemRow}:F${endItemRow})` });

    setCell(rDisc, 4, 'ส่วนลด\nDISCOUNT/折扣', 11);
    setCell(rDisc, 5, `${data.discountPct}%`, 9);
    setCell(rDisc, 6, data.billDiscount, 12, { type: 'n' });

    setCell(rBefore, 4, 'มูลค่าสินค้าหลังหักส่วนลด\nTOTAL AMOUNT AFTER DISCOUNT/折扣后金额', 11);
    merge(rBefore, 4, rBefore, 5, 11);
    setCell(rBefore, 6, data.beforeVatVal, 12, { type: 'f', formula: `F${rSub}-F${rDisc}` });

    setCell(rVat, 4, 'ภาษีมูลค่าเพิ่ม\nVAT/增值税', 11);
    setCell(rVat, 5, `${data.vatRate}%`, 9);
    setCell(rVat, 6, data.vatVal, 12, { type: 'f', formula: `ROUND(F${rBefore}*${data.vatRate}/100,2)` });

    setCell(rGrand, 4, 'ยอดรวมสุทธิ\nGRAND TOTAL/合计', 13);
    merge(rGrand, 4, rGrand, 5, 13);
    setCell(rGrand, 6, data.grandVal, 14, { type: 'f', formula: `F${rBefore}+F${rVat}` });

    // --- CHEQUE CLAUSE + 3 SIGNATURE BLOCKS ---
    const rClause = rGrand + 2;
    setRowHeight(rGrand + 1, 6);
    setRowHeight(rClause, 16);
    setCell(rClause, 1, 'กรณีชำระด้วยเช็ค ใบเสร็จฯ นี้จะสมบูรณ์ต่อเมื่อบริษัทฯ ได้รับเงินแล้วเท่านั้น如以支票支付，只有在公司收到款项后，此收据方为有效', 18);
    merge(rClause, 1, rClause, 6);

    const rSigTop = rClause + 1;
    const rSigLine = rClause + 3;
    const rSigDate = rClause + 4;
    setRowHeight(rSigTop, 22);
    setRowHeight(rClause + 2, 20);
    setRowHeight(rSigLine, 18);
    setRowHeight(rSigDate, 16);

    const sig1 = isRc ? 'ผู้รับเงิน/收款人' : 'ผู้รับสินค้า/收货人';
    const sig2 = isRc ? 'ผู้รับใบเสร็จ/签收人' : 'ผู้ส่งสินค้า/送货人';

    setCell(rSigTop, 5, `ในนาม ${data.compNameTh}\n${data.compNameEn}`, 18);
    merge(rSigTop, 5, rSigTop, 6);

    setCell(rSigLine, 1, sig1, 17);
    merge(rSigLine, 1, rSigLine, 2, 17);
    setCell(rSigDate, 1, 'ลงวันที่/日期 ........../........../..........', 18);
    merge(rSigDate, 1, rSigDate, 2);

    setCell(rSigLine, 3, sig2, 17);
    merge(rSigLine, 3, rSigLine, 4, 17);
    setCell(rSigDate, 3, 'ลงวันที่/日期 ........../........../..........', 18);
    merge(rSigDate, 3, rSigDate, 4);

    setCell(rSigLine, 5, 'ผู้มีอำนาจลงนาม/有权签字人', 17);
    merge(rSigLine, 5, rSigLine, 6, 17);
    setCell(rSigDate, 5, 'วันที่/日期 ........../........../..........', 18);
    merge(rSigDate, 5, rSigDate, 6);

    // Serialize sheetData
    const sortedRowNums = Array.from(rowsMap.keys()).sort((a, b) => a - b);
    let sheetDataXml = '';
    for (const r of sortedRowNums) {
      const rowObj = rowsMap.get(r);
      const htAttr = rowObj.height ? ` ht="${rowObj.height}" customHeight="1"` : '';
      let cellsXml = '';
      const sortedCols = Array.from(rowObj.cells.keys()).sort((a, b) => a - b);
      for (const c of sortedCols) {
        const cell = rowObj.cells.get(c);
        const ref = `${colLetter(c)}${r}`;
        const sAttr = ` s="${cell.styleId}"`;
        if (cell.opts && cell.opts.type === 'f') {
          const isStrRes = typeof cell.value === 'string';
          const tAttr = isStrRes ? ' t="str"' : '';
          cellsXml += `<c r="${ref}"${sAttr}${tAttr}><f>${xmlEsc(cell.opts.formula)}</f><v>${xmlEsc(cell.value)}</v></c>`;
        } else if (cell.opts && cell.opts.type === 'n') {
          cellsXml += `<c r="${ref}"${sAttr}><v>${Number(cell.value || 0)}</v></c>`;
        } else {
          cellsXml += `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(cell.value)}</t></is></c>`;
        }
      }
      sheetDataXml += `<row r="${r}"${htAttr}>${cellsXml}</row>`;
    }

    const mergeXml = merges.length
      ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
      : '';
    const maxRow = sortedRowNums.length ? sortedRowNums[sortedRowNums.length - 1] : 1;

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <dimension ref="A1:F${maxRow}"/>
  <sheetViews><sheetView${isFirstTab ? ' tabSelected="1"' : ''} workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>
    <col min="1" max="1" width="11" customWidth="1"/>
    <col min="2" max="2" width="46" customWidth="1"/>
    <col min="3" max="3" width="13" customWidth="1"/>
    <col min="4" max="4" width="12" customWidth="1"/>
    <col min="5" max="5" width="16" customWidth="1"/>
    <col min="6" max="6" width="18" customWidth="1"/>
  </cols>
  <sheetData>${sheetDataXml}</sheetData>
  ${mergeXml}
  <pageMargins left="0.35" right="0.35" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/>
</worksheet>`;
  }

  function buildTaxInvoiceXlsx(doc, company, opts) {
    const comp = company || (global.PCT_CONFIG && global.PCT_CONFIG.defaultCompany) || {};
    const bahtTextFn = (global.PCT && global.PCT.thaiBahtText) ? global.PCT.thaiBahtText : (() => '');
    const fmtMoneyFn = (global.PCT && global.PCT.fmtMoney) ? global.PCT.fmtMoney : (n => Number(n || 0).toFixed(2));

    let items = [];
    try {
      items = typeof doc.Items_JSON === 'string' ? JSON.parse(doc.Items_JSON) : (doc.items || []);
    } catch (_) { items = []; }

    const normalizedItems = items.map(it => {
      const qty = Number(it.qty || 0);
      const unitPrice = Number(it.unitPrice || 0);
      const gross = Math.round((qty * unitPrice + Number.EPSILON) * 100) / 100;
      const discPct = Number(it.discountPct || 0);
      const discAmt = it.discountAmount != null ? Number(it.discountAmount) : Math.round((gross * (discPct / 100) + Number.EPSILON) * 100) / 100;
      const lineNet = Math.round((Math.max(0, gross - discAmt) + Number.EPSILON) * 100) / 100;
      return {
        name: String(it.name || '') + (discPct > 0 ? ` (ส่วนลด ${discPct}%)` : ''),
        qty,
        unit: String(it.unit || 'ชิ้น'),
        unitPrice,
        lineNet
      };
    });

    const sumLineNet = Math.round((normalizedItems.reduce((s, x) => s + x.lineNet, 0) + Number.EPSILON) * 100) / 100;
    const subtotalVal = normalizedItems.length ? sumLineNet : Number(doc.Subtotal || 0);
    const billDiscount = Number(doc.Discount_Amount || 0);
    const discountPct = doc.Discount_Pct != null ? Number(doc.Discount_Pct) : (subtotalVal > 0 && billDiscount > 0 ? Math.round(((billDiscount / subtotalVal) * 100 + Number.EPSILON) * 100) / 100 : 0);
    const beforeVatVal = Math.round((Math.max(0, subtotalVal - billDiscount) + Number.EPSILON) * 100) / 100;
    const vatRate = Number(doc.VAT_Rate != null ? doc.VAT_Rate : 7);
    const vatVal = Math.round((beforeVatVal * (vatRate / 100) + Number.EPSILON) * 100) / 100;
    const grandVal = Math.round((beforeVatVal + vatVal + Number.EPSILON) * 100) / 100;
    const bahtTextVal = String(doc.Baht_Text || bahtTextFn(grandVal));

    const branchStr = String(doc.Branch_Code || 'สำนักงานใหญ่').trim();
    const isBranch = /สาขา|branch|\d{4,5}/i.test(branchStr) && !/สำนักงานใหญ่|head\s*office/i.test(branchStr);
    const docDateShort = formatShortDateDMYY(doc.Doc_Date || '');
    const payMethod = String(doc.Payment_Method || 'TRANSFER').toUpperCase();

    const data = {
      compNameTh: comp.nameTh || 'บริษัท พรีซิชั่น คอมมิวนิเคชั่น เทคโนโลยี จำกัด',
      compNameEn: comp.nameEn || 'PRECISION COMMUNICATION TECHNOLOGY CO.,LTD.',
      compAddrTh: 'สำนักงานใหญ่ :เลขที่ 465-465/1-2 หมู่ที่ 3 ต.เทพารักษ์ อ.เมืองสมุทรปราการ จ.สมุทรปราการ 10270',
      compAddrEn: 'Head Office :No.465–465/1-2 Moo 3, Thepharak Subdistrict, Mueang Samut Prakan District, Samut Prakan 10270, Thailand',
      compTaxLine: `โทร. ${comp.phone || '-'}   fax. -   เลขประจำตัวผู้เสียภาษี/Tax ID ${String(comp.taxId || '0105568165636').replace(/^'/, '')} ( สำนักงานใหญ่/Head Office)`,
      docNo: String(doc.Doc_No || '-'),
      docDate: docDateShort,
      soNo: String(doc.SO_Number || ''),
      custName: String(doc.Customer_Name || ''),
      custAddr: String(doc.Customer_Address || ''),
      custTax: String(doc.Customer_Tax_ID || '').replace(/^'/, ''),
      isHeadOffice: !isBranch,
      branchText: isBranch ? branchStr : '',
      items: normalizedItems,
      subtotalVal,
      discountPct,
      billDiscount,
      beforeVatVal,
      vatRate,
      vatVal,
      grandVal,
      bahtTextVal,
      payMethod: payMethod === 'CASH' ? 'CASH' : (payMethod === 'CHEQUE' ? 'CHEQUE' : 'TRANSFER'),
      payDate: doc.Pay_Date || docDateShort,
      payAmtStr: fmtMoneyFn(grandVal),
      chequeBank: String(doc.Cheque_Bank || ''),
      chequeNo: String(doc.Cheque_No || ''),
      chequeDate: String(doc.Cheque_Date || '')
    };

    const mode = (opts && opts.copyMode) || 'full5';
    const specs = XLSX_COPY_SETS[mode] || XLSX_COPY_SETS.full5;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0.00"/>
  </numFmts>
  <fonts count="11">
    <font><sz val="10"/><name val="Tahoma"/></font>
    <font><b/><sz val="13"/><color rgb="FF000000"/><name val="Tahoma"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF000000"/><name val="Tahoma"/></font>
    <font><sz val="8.5"/><color rgb="FF111111"/><name val="Tahoma"/></font>
    <font><b/><sz val="12.5"/><color rgb="FF000000"/><name val="Tahoma"/></font>
    <font><b/><sz val="9.5"/><color rgb="FF000000"/><name val="Tahoma"/></font>
    <font><b/><sz val="9"/><color rgb="FF000000"/><name val="Tahoma"/></font>
    <font><sz val="9.5"/><color rgb="FF000000"/><name val="Tahoma"/></font>
    <font><b/><sz val="9"/><color rgb="FF000000"/><name val="Tahoma"/></font>
    <font><b/><sz val="10"/><color rgb="FF000000"/><name val="Tahoma"/></font>
    <font><b/><sz val="8.5"/><color rgb="FF111111"/><name val="Tahoma"/></font>
  </fonts>
  <fills count="6">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFF7ED"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="6">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF000000"/></left>
      <right style="thin"><color rgb="FF000000"/></right>
      <top style="thin"><color rgb="FF000000"/></top>
      <bottom style="thin"><color rgb="FF000000"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="medium"><color rgb="FF00AEEF"/></left>
      <right style="medium"><color rgb="FF00AEEF"/></right>
      <top style="medium"><color rgb="FF00AEEF"/></top>
      <bottom/><diagonal/>
    </border>
    <border>
      <left/><right/>
      <top style="thin"><color rgb="FF333333"/></top>
      <bottom/><diagonal/>
    </border>
    <border>
      <left style="medium"><color rgb="FF00AEEF"/></left>
      <right style="medium"><color rgb="FF00AEEF"/></right>
      <top/>
      <bottom style="medium"><color rgb="FF00AEEF"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="medium"><color rgb="FF000000"/></left>
      <right style="medium"><color rgb="FF000000"/></right>
      <top style="medium"><color rgb="FF000000"/></top>
      <bottom style="medium"><color rgb="FF000000"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="24">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="4" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="2" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="6" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="7" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="8" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="9" fillId="3" borderId="5" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="9" fillId="3" borderId="5" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="3" borderId="5" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="10" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="10" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="9" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

    const sheetEntries = [];
    const sheetTags = [];
    const relTags = [];
    const ctOverrides = [];

    specs.forEach((spec, idx) => {
      const n = idx + 1;
      const xml = buildSinglePrecisionSheetXml(spec, data, idx === 0);
      sheetEntries.push({ name: `xl/worksheets/sheet${n}.xml`, data: xml });
      sheetTags.push(`<sheet name="${xmlEsc(spec.tabName)}" sheetId="${n}" r:id="rId${n}"/>`);
      relTags.push(`<Relationship Id="rId${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${n}.xml"/>`);
      ctOverrides.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    });

    const styleRid = specs.length + 1;
    relTags.push(`<Relationship Id="rId${styleRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`);

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetTags.join('')}</sheets>
</workbook>`;

    const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relTags.join('')}
</Relationships>`;

    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  ${ctOverrides.join('')}
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

    return buildZip([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: workbookXml },
      { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
      { name: 'xl/styles.xml', data: stylesXml },
      ...sheetEntries
    ], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  global.PCTExport = {
    buildZip,
    buildZipBytes,
    buildTaxInvoiceXlsx,
    downloadBlob
  };
})(window);
