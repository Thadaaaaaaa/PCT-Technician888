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
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try { document.body.removeChild(a); } catch (_) {}
      URL.revokeObjectURL(url);
    }, 1500);
  }

  /* ============================================================
   * 2. OFFICIAL TAX INVOICE / DELIVERY ORDER (.xlsx) BUILDER
   *    "ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า" (1-Page A4)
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

  function buildTaxInvoiceXlsx(doc, company) {
    const comp = company || (global.PCT_CONFIG && global.PCT_CONFIG.defaultCompany) || {};
    const fmtPhone = (global.PCT && global.PCT.fmtPhone) ? global.PCT.fmtPhone : (v => String(v || ''));
    const fmtDate = (global.PCT && global.PCT.formatDateDMY) ? global.PCT.formatDateDMY : (v => String(v || ''));
    const bahtTextFn = (global.PCT && global.PCT.thaiBahtText) ? global.PCT.thaiBahtText : (() => '');

    let items = [];
    try {
      items = typeof doc.Items_JSON === 'string' ? JSON.parse(doc.Items_JSON) : (doc.items || []);
    } catch (_) { items = []; }

    const docNo = String(doc.Doc_No || '-');
    const docDate = fmtDate(doc.Doc_Date || '');
    const soNo = String(doc.SO_Number || '-');
    const custName = String(doc.Customer_Name || '-');
    const custAddr = String(doc.Customer_Address || '-');
    const custPhone = fmtPhone(doc.Customer_Phone || '');
    const custTax = String(doc.Customer_Tax_ID || '-').replace(/^'/, '');
    const custBranch = String(doc.Branch_Code || 'สำนักงานใหญ่');
    const vatRate = Number(doc.VAT_Rate != null ? doc.VAT_Rate : 7);
    const billDiscount = Number(doc.Discount_Amount || 0);
    const payMethod = String(doc.Payment_Method || 'TRANSFER');
    const noteText = String(doc.Note || '');

    // Compute totals cleanly for cached formula results
    const normalizedItems = items.map((it, i) => {
      const qty = Number(it.qty || 0);
      const unitPrice = Number(it.unitPrice || 0);
      const gross = Math.round((qty * unitPrice + Number.EPSILON) * 100) / 100;
      const itemDiscPct = Number(it.discountPct || 0);
      const itemDiscAmt = it.discountAmount != null
        ? Number(it.discountAmount)
        : Math.round((gross * (itemDiscPct / 100) + Number.EPSILON) * 100) / 100;
      const lineNet = Math.round((Math.max(0, gross - itemDiscAmt) + Number.EPSILON) * 100) / 100;
      return {
        no: i + 1,
        name: String(it.name || '') + (itemDiscPct > 0 ? ` (ส่วนลด ${itemDiscPct}%)` : ''),
        qty,
        unit: String(it.unit || 'ชิ้น'),
        unitPrice,
        itemDiscAmt,
        lineNet
      };
    });

    const minItemRows = Math.max(10, normalizedItems.length);
    const startItemRow = 14;
    const endItemRow = startItemRow + minItemRows - 1;

    const sumLineNet = Math.round((normalizedItems.reduce((s, x) => s + x.lineNet, 0) + Number.EPSILON) * 100) / 100;
    const subtotalVal = normalizedItems.length ? sumLineNet : Number(doc.Subtotal || 0);
    const beforeVatVal = Math.round((Math.max(0, subtotalVal - billDiscount) + Number.EPSILON) * 100) / 100;
    const vatVal = Math.round((beforeVatVal * (vatRate / 100) + Number.EPSILON) * 100) / 100;
    const grandVal = Math.round((beforeVatVal + vatVal + Number.EPSILON) * 100) / 100;
    const bahtTextVal = String(doc.Baht_Text || bahtTextFn(grandVal));

    // Style IDs in styles.xml:
    // 0: default normal (10pt)
    // 1: company title (14pt bold navy)
    // 2: company sub (10pt bold)
    // 3: small normal (9pt)
    // 4: doc title badge (13pt bold navy centered, light blue fill, medium border)
    // 5: doc subtitle badge (9pt bold centered, light blue fill, thin border)
    // 6: info box label+value (9.5pt, wrap, thin border, top-left)
    // 7: table header (9.5pt bold white on navy fill, centered, wrap, thin border)
    // 8: table cell text left (9.5pt, wrap, thin border)
    // 9: table cell center (9.5pt, centered, thin border)
    // 10: table cell number right (#,##0.00, 9.5pt, thin border)
    // 11: summary label (9.5pt bold right, thin border)
    // 12: summary value (#,##0.00, 9.5pt bold right, thin border)
    // 13: grand total label (10.5pt bold navy right, light blue fill, medium border)
    // 14: grand total value (#,##0.00, 10.5pt bold navy right, light blue fill, medium border)
    // 15: baht text box (10pt bold centered, light gray fill, thin border, wrap)
    // 16: note text (8.5pt, wrap, left)
    // 17: signature label (9pt centered, top-thin border)
    // 18: signature box title (9pt bold centered)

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

    // Columns A..G (7 columns):
    // A: ลำดับ (6) | B: รายละเอียด (42) | C: จำนวน (9) | D: หน่วย (9) | E: ราคา/หน่วย (14) | F: ส่วนลด (12) | G: จำนวนเงิน (16)

    // --- HEADER BLOCK (Rows 1-5) ---
    setRowHeight(1, 24);
    setCell(1, 1, comp.nameTh || 'บริษัท พรีซิชั่น คอมมิวนิเคชั่น เทคโนโลยี จำกัด', 1);
    merge(1, 1, 1, 4);
    setCell(1, 5, 'ต้นฉบับใบกำกับภาษี / ใบส่งสินค้า', 4);
    merge(1, 5, 2, 7, 4);

    setRowHeight(2, 18);
    setCell(2, 1, comp.nameEn || 'PRECISION COMMUNICATION TECHNOLOGY CO., LTD.', 2);
    merge(2, 1, 2, 4);

    setRowHeight(3, 17);
    setCell(3, 1, comp.address || 'เลขที่ 465-465/1-2 หมู่ที่ 3 ตำบลเทพารักษ์ อำเภอเมืองสมุทรปราการ จังหวัดสมุทรปราการ 10270', 3);
    merge(3, 1, 3, 4);
    setCell(3, 5, 'ORIGINAL TAX INVOICE / DELIVERY ORDER (税务发票正本 / 送货单)', 5);
    merge(3, 5, 3, 7, 5);

    setRowHeight(4, 17);
    setCell(4, 1, `เลขประจำตัวผู้เสียภาษี (Tax ID): ${String(comp.taxId || '0105568165636').replace(/^'/, '')}   (${comp.branch || 'สำนักงานใหญ่ / Head Office'})`, 3);
    merge(4, 1, 4, 4);
    setCell(4, 5, `เลขที่เอกสาร / Doc No.: ${docNo}`, 6);
    merge(4, 5, 4, 7, 6);

    setRowHeight(5, 17);
    setCell(5, 1, `ธนาคาร: ${comp.bankName || 'กสิกรไทย'} เลขที่บัญชี ${comp.bankAccountNo || '216-8-17329-9'}`, 3);
    merge(5, 1, 5, 4);
    setCell(5, 5, `วันที่ / Date: ${docDate}`, 6);
    merge(5, 5, 5, 7, 6);

    setRowHeight(6, 6);

    // --- CUSTOMER & DOC META BLOCK (Rows 7-11) ---
    setRowHeight(7, 20);
    setCell(7, 1, `ชื่อลูกค้า / Customer: ${custName}`, 6);
    merge(7, 1, 7, 4, 6);
    setCell(7, 5, `อ้างอิง Order / SO No.: ${soNo}`, 6);
    merge(7, 5, 7, 7, 6);

    setRowHeight(8, 30);
    setCell(8, 1, `ที่อยู่ / Address: ${custAddr}`, 6);
    merge(8, 1, 9, 4, 6);
    setCell(8, 5, `เบอร์โทร / Tel.: ${custPhone || '-'}`, 6);
    merge(8, 5, 8, 7, 6);

    setRowHeight(9, 20);
    setCell(9, 5, `การชำระเงิน / Payment: ${payMethod === 'CASH' ? 'เงินสด (Cash)' : (payMethod === 'NONE' ? 'ไม่มีค่าใช้จ่าย' : 'โอนเงิน (Transfer)')}`, 6);
    merge(9, 5, 9, 7, 6);

    setRowHeight(10, 20);
    setCell(10, 1, `เลขประจำตัวผู้เสียภาษี / Tax ID: ${custTax}   (${custBranch})`, 6);
    merge(10, 1, 10, 4, 6);
    setCell(10, 5, `เงื่อนไข / Terms: เงินสด / โอนชำระ (Cash / Transfer)`, 6);
    merge(10, 5, 10, 7, 6);

    setRowHeight(11, 8);

    // --- ITEM TABLE HEADER (Rows 12-13) ---
    setRowHeight(12, 28);
    const headers = [
      'ลำดับ\nNo.',
      'รายการสินค้า / บริการ\nDescription / 项目明细',
      'จำนวน\nQty',
      'หน่วย\nUnit',
      'ราคา/หน่วย\nUnit Price',
      'ส่วนลดรายการ\nItem Disc.',
      'จำนวนเงิน (บาท)\nAmount (THB)'
    ];
    headers.forEach((h, i) => setCell(12, i + 1, h, 7));
    setRowHeight(13, 4); // spacer or start items at 14 — actually let's merge 12:13 for clean tall header!
    for (let c = 1; c <= 7; c++) merge(12, c, 13, c, 7);

    // --- ITEM ROWS (Rows 14..endItemRow) ---
    for (let i = 0; i < minItemRows; i++) {
      const r = startItemRow + i;
      setRowHeight(r, 20);
      const it = normalizedItems[i];
      if (it) {
        setCell(r, 1, it.no, 9, { type: 'n' });
        setCell(r, 2, it.name, 8);
        setCell(r, 3, it.qty, 9, { type: 'n' });
        setCell(r, 4, it.unit, 9);
        setCell(r, 5, it.unitPrice, 10, { type: 'n' });
        setCell(r, 6, it.itemDiscAmt, 10, { type: 'n' });
        setCell(r, 7, it.lineNet, 10, { type: 'f', formula: `ROUND(C${r}*E${r}-F${r},2)` });
      } else {
        setCell(r, 1, '', 9);
        setCell(r, 2, '', 8);
        setCell(r, 3, '', 9);
        setCell(r, 4, '', 9);
        setCell(r, 5, '', 10);
        setCell(r, 6, '', 10);
        setCell(r, 7, '', 10);
      }
    }

    // --- SUMMARY BLOCK (5 rows right after items) ---
    const rSub = endItemRow + 1;
    const rDisc = endItemRow + 2;
    const rBefore = endItemRow + 3;
    const rVat = endItemRow + 4;
    const rGrand = endItemRow + 5;

    setRowHeight(rSub, 20);
    setRowHeight(rDisc, 20);
    setRowHeight(rBefore, 20);
    setRowHeight(rVat, 20);
    setRowHeight(rGrand, 24);

    // Left side: BAHTTEXT box (rSub..rBefore) + Note box (rVat..rGrand)
    setCell(rSub, 1, `(${bahtTextVal})`, 15, { type: 'f', formula: `"("&BAHTTEXT(G${rGrand})&")"` });
    merge(rSub, 1, rBefore, 4, 15);

    setCell(rVat, 1, noteText ? `หมายเหตุ / Note: ${noteText}` : 'หมายเหตุ / Note: -', 6);
    merge(rVat, 1, rGrand, 4, 6);

    // Right side: Totals with live Excel formulas
    setCell(rSub, 5, 'รวมเป็นเงิน / Subtotal', 11);
    merge(rSub, 5, rSub, 6, 11);
    setCell(rSub, 7, subtotalVal, 12, { type: 'f', formula: `SUM(G${startItemRow}:G${endItemRow})` });

    setCell(rDisc, 5, 'ส่วนลดท้ายบิล / Bill Discount', 11);
    merge(rDisc, 5, rDisc, 6, 11);
    setCell(rDisc, 7, billDiscount, 12, { type: 'n' });

    setCell(rBefore, 5, 'มูลค่าหลังหักส่วนลด / Before VAT', 11);
    merge(rBefore, 5, rBefore, 6, 11);
    setCell(rBefore, 7, beforeVatVal, 12, { type: 'f', formula: `G${rSub}-G${rDisc}` });

    setCell(rVat, 5, `ภาษีมูลค่าเพิ่ม ${vatRate}% / VAT ${vatRate}%`, 11);
    merge(rVat, 5, rVat, 6, 11);
    setCell(rVat, 7, vatVal, 12, { type: 'f', formula: `ROUND(G${rBefore}*${vatRate}/100,2)` });

    setCell(rGrand, 5, 'จำนวนเงินรวมทั้งสิ้น / Grand Total', 13);
    merge(rGrand, 5, rGrand, 6, 13);
    setCell(rGrand, 7, grandVal, 14, { type: 'f', formula: `G${rBefore}+G${rVat}` });

    // --- 3 BILINGUAL NOTES ---
    const rN1 = rGrand + 2;
    setRowHeight(rGrand + 1, 8);
    setRowHeight(rN1, 16);
    setCell(rN1, 1, '1. กรุณาตรวจสอบสินค้าและบริการให้เรียบร้อยก่อนลงนามรับสินค้า / Please inspect goods & service before signing. / 签收前请核对商品及服务。', 16);
    merge(rN1, 1, rN1, 7);

    setRowHeight(rN1 + 1, 16);
    setCell(rN1 + 1, 1, '2. ใบกำกับภาษี/ใบส่งสินค้านี้จะสมบูรณ์ต่อเมื่อบริษัทฯ ได้รับชำระเงินเรียบร้อยแล้ว / Valid only upon full payment receipt. / 本单据自款项到账后生效。', 16);
    merge(rN1 + 1, 1, rN1 + 1, 7);

    setRowHeight(rN1 + 2, 16);
    setCell(rN1 + 2, 1, '3. หากมีข้อสงสัยหรือต้องการแก้ไขเอกสาร กรุณาติดต่อภายใน 7 วัน / For inquiries or amendments, please contact within 7 days. / 如有疑问请在7日内联系。', 16);
    merge(rN1 + 2, 1, rN1 + 2, 7);

    // --- 3 SIGNATURE BLOCKS ---
    const rSigLine = rN1 + 6;
    setRowHeight(rN1 + 3, 10);
    setRowHeight(rN1 + 4, 24);
    setRowHeight(rN1 + 5, 16);
    setRowHeight(rSigLine, 18);
    setRowHeight(rSigLine + 1, 16);

    setCell(rSigLine, 1, 'ผู้รับสินค้า / ลูกค้า (Received by / 收货人)', 17);
    merge(rSigLine, 1, rSigLine, 2, 17);
    setCell(rSigLine + 1, 1, 'วันที่ / Date: ......../......../............', 18);
    merge(rSigLine + 1, 1, rSigLine + 1, 2);

    setCell(rSigLine, 3, 'ผู้ส่งสินค้า / ผู้รับเงิน (Delivered by / 送货人)', 17);
    merge(rSigLine, 3, rSigLine, 4, 17);
    setCell(rSigLine + 1, 3, 'วันที่ / Date: ......../......../............', 18);
    merge(rSigLine + 1, 3, rSigLine + 1, 4);

    setCell(rSigLine, 5, 'ผู้มีอำนาจลงนาม (Authorized Signature / 授权签字)', 17);
    merge(rSigLine, 5, rSigLine, 7, 17);
    setCell(rSigLine + 1, 5, `ในนาม ${comp.nameTh || 'บริษัท พรีซิชั่น คอมมิวนิเคชั่น เทคโนโลยี จำกัด'}`, 18);
    merge(rSigLine + 1, 5, rSigLine + 1, 7);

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
    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <dimension ref="A1:G${maxRow}"/>
  <sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>
    <col min="1" max="1" width="7" customWidth="1"/>
    <col min="2" max="2" width="42" customWidth="1"/>
    <col min="3" max="3" width="9" customWidth="1"/>
    <col min="4" max="4" width="10" customWidth="1"/>
    <col min="5" max="5" width="14" customWidth="1"/>
    <col min="6" max="6" width="13" customWidth="1"/>
    <col min="7" max="7" width="16" customWidth="1"/>
  </cols>
  <sheetData>${sheetDataXml}</sheetData>
  ${mergeXml}
  <pageMargins left="0.4" right="0.4" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/>
</worksheet>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0.00"/>
  </numFmts>
  <fonts count="10">
    <font><sz val="10"/><name val="Tahoma"/></font>
    <font><b/><sz val="13"/><color rgb="FF0F4C81"/><name val="Tahoma"/></font>
    <font><b/><sz val="9.5"/><color rgb="FF1E293B"/><name val="Tahoma"/></font>
    <font><sz val="8.5"/><color rgb="FF334155"/><name val="Tahoma"/></font>
    <font><b/><sz val="12"/><color rgb="FF0F4C81"/><name val="Tahoma"/></font>
    <font><b/><sz val="8"/><color rgb="FF0F4C81"/><name val="Tahoma"/></font>
    <font><b/><sz val="9"/><color rgb="FFFFFFFF"/><name val="Tahoma"/></font>
    <font><sz val="9.5"/><color rgb="FF0F172A"/><name val="Tahoma"/></font>
    <font><b/><sz val="9.5"/><color rgb="FF0F172A"/><name val="Tahoma"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF0F4C81"/><name val="Tahoma"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F4C81"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="4">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="thin"><color rgb="FF94A3B8"/></top>
      <bottom style="thin"><color rgb="FF94A3B8"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="medium"><color rgb="FF0F4C81"/></left>
      <right style="medium"><color rgb="FF0F4C81"/></right>
      <top style="medium"><color rgb="FF0F4C81"/></top>
      <bottom style="medium"><color rgb="FF0F4C81"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left/><right/>
      <top style="thin"><color rgb="FF334155"/></top>
      <bottom/><diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="19">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="4" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="5" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="6" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="7" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="8" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="9" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="9" fillId="2" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="ต้นฉบับใบกำกับภาษี" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

    const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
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
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

    return buildZip([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: workbookXml },
      { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
      { name: 'xl/styles.xml', data: stylesXml },
      { name: 'xl/worksheets/sheet1.xml', data: sheetXml }
    ], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  global.PCTExport = {
    buildZip,
    buildZipBytes,
    buildTaxInvoiceXlsx,
    downloadBlob
  };
})(window);
