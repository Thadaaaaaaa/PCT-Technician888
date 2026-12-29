/**
 * PCT v2 — Shared Production API Client, RBAC, Order Validation, Media Uploader & Utilities
 * Built for 35-50+ concurrent technicians on Google Apps Script with retry+jitter
 * and clean API Adapter interface for future Supabase migration.
 */
(function (global) {
  'use strict';

  const STORAGE_API_URL = 'pct.v1.apiUrl';
  const STORAGE_SESSION = 'pct.v1.session';
  const STORAGE_LAST_UID = 'pct.v2.lastUid';

  function round2(n) {
    return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
  }

  function fmtMoney(n) {
    return Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtPhone(raw) {
    let s = String(raw == null ? '' : raw).trim().replace(/^'+/, '');
    if (!s) return '';
    const digitsOnly = s.replace(/[\s\-()]/g, '');
    // Restore leading 0 if Google Sheets coerced a 10-digit Thai mobile (06x/08x/09x) into 9 digits
    if (/^[689]\d{8}$/.test(digitsOnly)) {
      s = '0' + digitsOnly;
    } else if (/^[23457]\d{7}$/.test(digitsOnly)) {
      s = '0' + digitsOnly;
    }
    return s;
  }

  function toBangkokDateStr(input) {
    if (input == null || input === '') return '';
    if (input instanceof Date && !isNaN(input.getTime())) {
      const bkk = new Date(input.getTime() + 7 * 3600 * 1000);
      return `${bkk.getUTCFullYear()}-${String(bkk.getUTCMonth() + 1).padStart(2, '0')}-${String(bkk.getUTCDate()).padStart(2, '0')}`;
    }
    const s = String(input).trim().replace(/^'+/, '');
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
      const dt = new Date(s);
      if (!isNaN(dt.getTime())) return toBangkokDateStr(dt);
    }
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) return toBangkokDateStr(parsed);
    return s.slice(0, 10);
  }

  function todayStr() {
    return toBangkokDateStr(new Date());
  }

  function formatDateDMY(input) {
    const iso = toBangkokDateStr(input) || todayStr();
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return String(input || '');
  }

  function nowIso() {
    const bkk = new Date(Date.now() + 7 * 3600 * 1000);
    const pad = n => String(n).padStart(2, '0');
    return `${bkk.getUTCFullYear()}-${pad(bkk.getUTCMonth() + 1)}-${pad(bkk.getUTCDate())}T${pad(bkk.getUTCHours())}:${pad(bkk.getUTCMinutes())}:${pad(bkk.getUTCSeconds())}+07:00`;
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
    try {
      const ls = localStorage.getItem(STORAGE_SESSION);
      if (ls) return JSON.parse(ls);
      const ss = sessionStorage.getItem(STORAGE_SESSION);
      if (ss) return JSON.parse(ss);
      return null;
    } catch (e) { return null; }
  }

  function setSession(sess, rememberMe = true) {
    if (!sess) {
      localStorage.removeItem(STORAGE_SESSION);
      sessionStorage.removeItem(STORAGE_SESSION);
      if (global.PCT_DB && global.PCT_DB.setCache) global.PCT_DB.setCache('session', null);
    } else {
      const raw = JSON.stringify(sess);
      if (rememberMe) {
        localStorage.setItem(STORAGE_SESSION, raw);
        sessionStorage.setItem(STORAGE_SESSION, raw);
        if (global.PCT_DB && global.PCT_DB.setCache) global.PCT_DB.setCache('session', sess);
      } else {
        localStorage.removeItem(STORAGE_SESSION);
        sessionStorage.setItem(STORAGE_SESSION, raw);
        if (global.PCT_DB && global.PCT_DB.setCache) global.PCT_DB.setCache('session', null);
      }
      if (sess.userId) localStorage.setItem(STORAGE_LAST_UID, String(sess.userId).trim().toUpperCase());
    }
  }

  async function restoreSessionAsync() {
    const local = getSession();
    if (local && local.token) return local;
    if (global.PCT_DB && global.PCT_DB.getCache) {
      try {
        const idbSess = await global.PCT_DB.getCache('session');
        if (idbSess && idbSess.token) {
          localStorage.setItem(STORAGE_SESSION, JSON.stringify(idbSess));
          return idbSess;
        }
      } catch (_) {}
    }
    return null;
  }

  function getSavedLoginId() {
    return localStorage.getItem(STORAGE_LAST_UID) || '';
  }

  function setSavedLoginId(uid) {
    if (uid) localStorage.setItem(STORAGE_LAST_UID, String(uid).trim().toUpperCase());
  }

  /* ============================================================
   * 3-TIER RBAC HELPERS (MANAGER = ADMIN01 > ADMIN > TECHNICIAN)
   * ============================================================ */
  function normalizeRole(sess) {
    if (!sess) return 'GUEST';
    const uid = String(sess.userId || '').trim().toUpperCase();
    const r = String(sess.role || '').trim().toUpperCase();
    if (r === 'MANAGER' || r === 'ผู้จัดการ' || uid === 'ADMIN01') return 'MANAGER';
    if (r === 'ADMIN') return 'ADMIN';
    return 'TECHNICIAN';
  }

  function isManager(sess) {
    return normalizeRole(sess || getSession()) === 'MANAGER';
  }

  function isAdminOrManager(sess) {
    const r = normalizeRole(sess || getSession());
    return r === 'MANAGER' || r === 'ADMIN';
  }

  /* ============================================================
   * STRICT ORDER NUMBER VALIDATOR (Default: ASTH + 14 digits = 18 chars)
   * ============================================================ */
  function getOrderRule(companyConfig) {
    const cfg = global.PCT_CONFIG && global.PCT_CONFIG.orderRule ? global.PCT_CONFIG.orderRule : {};
    const rawPrefixes = (companyConfig && (companyConfig.orderPrefix || companyConfig.ORDER_PREFIX))
      || (cfg.prefixes ? cfg.prefixes.join(',') : 'ASTH');
    const prefixes = String(rawPrefixes).split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    const length = Number((companyConfig && (companyConfig.orderLength || companyConfig.ORDER_LENGTH)) || cfg.length || 18);
    return {
      prefixes: prefixes.length ? prefixes : ['ASTH'],
      length: length > 0 ? length : 18,
      example: cfg.example || 'ASTH..............'
    };
  }

  function validateOrderNumber(raw, companyConfig) {
    const rule = getOrderRule(companyConfig);
    const normalized = String(raw || '').replace(/\s+/g, '').toUpperCase();
    const len = normalized.length;
    if (!normalized) {
      return { valid: false, normalized, length: 0, rule, reason: 'EMPTY' };
    }
    const matchedPrefix = rule.prefixes.find(p => normalized.startsWith(p));
    if (!matchedPrefix) {
      return { valid: false, normalized, length: len, rule, reason: 'PREFIX' };
    }
    if (len !== rule.length) {
      return { valid: false, normalized, length: len, rule, reason: 'LENGTH' };
    }
    const suffix = normalized.slice(matchedPrefix.length);
    if (!/^\d+$/.test(suffix)) {
      return { valid: false, normalized, length: len, rule, reason: 'DIGITS' };
    }
    return { valid: true, normalized, length: len, rule, reason: 'OK' };
  }

  /* ============================================================
   * RESILIENT API ADAPTER (Auto-Retry + Exponential Backoff + Jitter)
   * ============================================================ */
  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  function isRetryableError(errMsg) {
    const s = String(errMsg || '').toLowerCase();
    return s.includes('failed to fetch') || s.includes('network') || s.includes('429')
      || s.includes('too many') || s.includes('lock') || s.includes('timeout')
      || s.includes('busy') || s.includes('503') || s.includes('502');
  }

  async function api(action, payload = {}, opts = {}) {
    const url = getApiUrl();
    if (!url) {
      return {
        ok: false,
        error: global.PCT_I18N
          ? global.PCT_I18N.t('err.no_api_url')
          : 'ยังไม่ได้ตั้งค่าลิงก์ Google Apps Script (/exec)'
      };
    }
    const maxRetries = opts.retries != null ? opts.retries : (action === 'submitJob' ? 2 : 3);
    const sess = getSession();
    let lastErr = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action, token: sess ? sess.token : '', payload })
        });
        if (!resp.ok) {
          throw new Error('HTTP ' + resp.status);
        }
        const text = await resp.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch (parseErr) {
          throw new Error('INVALID_JSON_RESPONSE');
        }
        if (!data.ok && String(data.error || '').startsWith('UNAUTHORIZED')) {
          setSession(null);
          return data;
        }
        if (!data.ok && attempt < maxRetries && isRetryableError(data.error)) {
          const delay = Math.round((700 * Math.pow(2, attempt)) + Math.random() * 500);
          await sleep(delay);
          continue;
        }
        return data;
      } catch (err) {
        lastErr = err;
        if (attempt < maxRetries) {
          const delay = Math.round((800 * Math.pow(2, attempt)) + Math.random() * 600);
          await sleep(delay);
          continue;
        }
      }
    }
    return {
      ok: false,
      offline: !navigator.onLine,
      error: (lastErr && lastErr.message) || 'Network error'
    };
  }

  /* ============================================================
   * LOCK-FREE SEQUENTIAL MEDIA UPLOADER (Prevents GAS 30-concurrent Lock Bottleneck)
   * ============================================================ */
  function normalizeMediaDataUrl(raw) {
    const s = String(raw || '');
    const marker = ';base64,';
    const idx = s.indexOf(marker);
    if (!s.startsWith('data:') || idx < 5) return s;
    const header = s.slice(5, idx);
    const cleanMime = (header.split(';')[0] || 'application/octet-stream').trim();
    if (cleanMime === header) return s;
    return 'data:' + cleanMime + marker + s.slice(idx + marker.length);
  }

  async function uploadMediaList(mediaList, meta, onProgress) {
    const results = {};
    const valid = (mediaList || []).filter(m => m && m.dataUrl && String(m.dataUrl).startsWith('data:'));
    let folderId = meta.folderId || '';
    let folderUrl = meta.folderUrl || '';

    for (let i = 0; i < valid.length; i++) {
      const m = valid[i];
      if (onProgress) onProgress(i + 1, valid.length, m.label || m.tag);
      const normalizedDataUrl = normalizeMediaDataUrl(m.dataUrl);
      const res = await api('uploadJobMedia', {
        soNumber: meta.soNumber,
        serviceDate: meta.serviceDate,
        folderId,
        tag: m.tag,
        fileName: m.fileName || (m.tag + (m.type === 'video' ? '.' + (m.ext || 'mp4') : '.jpg')),
        type: m.type || 'image',
        dataUrl: normalizedDataUrl
      }, { retries: 3 });

      if (!res.ok) {
        // Fallback compatibility: if backend is still v1 without uploadJobMedia, signal caller
        if (String(res.error || '').toLowerCase().includes('unknown action')) {
          return { ok: false, unsupported: true, results, folderId, folderUrl };
        }
        return { ok: false, error: res.error || 'Upload failed: ' + m.tag, failedTag: m.tag, results, folderId, folderUrl };
      }
      if (res.folderId) folderId = res.folderId;
      if (res.folderUrl) folderUrl = res.folderUrl;
      results[m.tag] = {
        tag: m.tag,
        label: m.label || m.tag,
        type: (res.isVideo || m.type === 'video') ? 'video' : (m.type || 'image'),
        mimeType: res.mimeType || (m.type === 'video' ? 'video/mp4' : 'image/jpeg'),
        url: res.url,
        fileId: res.fileId || ''
      };
    }
    return { ok: true, results, folderId, folderUrl };
  }

  /* ============================================================
   * SIGNATURE PAD (With Restore Support for Auto-Save!)
   * ============================================================ */
  function createSignaturePad(canvas, onChange) {
    const ctx = canvas.getContext('2d');
    let drawing = false, hasDrawn = false;
    function setupStroke() {
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0F172A';
    }
    function resize(preserve) {
      const prev = preserve && hasDrawn ? canvas.toDataURL('image/png') : '';
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(300, Math.floor((rect.width || 300) * ratio));
      canvas.height = Math.max(120, Math.floor((rect.height || 130) * ratio));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(ratio, ratio);
      setupStroke();
      if (prev) loadDataURL(prev);
    }
    function loadDataURL(dataUrl) {
      if (!dataUrl || !String(dataUrl).startsWith('data:image')) return;
      const img = new Image();
      img.onload = () => {
        const rect = canvas.getBoundingClientRect();
        const w = rect.width || 300;
        const h = rect.height || 130;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        hasDrawn = true;
      };
      img.src = dataUrl;
    }
    resize(false);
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
    function end() {
      if (drawing) {
        drawing = false;
        if (typeof onChange === 'function') onChange();
      }
    }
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
        if (typeof onChange === 'function') onChange();
      },
      isEmpty() { return !hasDrawn; },
      toDataURL() { return hasDrawn ? canvas.toDataURL('image/png') : ''; },
      loadDataURL,
      resize
    };
  }

  function formatTimestampDMYHMS(d) {
    const dt = d || new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()} ${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
  }

  function compressImageFile(file, maxWidth = 1100, quality = 0.72, opts = {}) {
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
          if (opts && opts.watermarkTimestamp) {
            const stamp = formatTimestampDMYHMS(new Date());
            const fontSize = Math.max(18, Math.round(c.width * 0.028));
            ctx.font = `700 ${fontSize}px Consolas, "Courier New", monospace`;
            const tw = ctx.measureText(stamp).width;
            const padX = Math.round(fontSize * 0.55);
            const padY = Math.round(fontSize * 0.35);
            const boxW = tw + padX * 2;
            const boxH = fontSize + padY * 2;
            const margin = Math.max(12, Math.round(c.width * 0.018));
            const x = c.width - boxW - margin;
            const y = c.height - boxH - margin;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
            ctx.fillRect(x, y, boxW, boxH);
            ctx.fillStyle = '#FFFFFF';
            ctx.textBaseline = 'middle';
            ctx.fillText(stamp, x + padX, y + boxH / 2 + 1);
          }
          resolve(c.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function buildQuotationDataUrl(dataObj, comp) {
    const c = comp || (global.PCT_CONFIG && global.PCT_CONFIG.defaultCompany) || {};
    const lines = dataObj.lines || [];
    const width = 980;
    const rowH = 40;
    const noteText = String(dataObj.note || '').trim();
    const custAddr = String(dataObj.customerAddress || '').trim();
    const custTax = String(dataObj.customerTaxId || '').trim().replace(/^'+/, '');
    const metaBoxH = (custAddr || custTax) ? 132 : 98;
    const noteLines = noteText ? noteText.split(/\r?\n/).flatMap(p => {
      const out = [];
      let s = p.trim();
      while (s.length > 88) { out.push(s.slice(0, 88)); s = s.slice(88); }
      if (s) out.push(s);
      return out;
    }).slice(0, 4) : [];
    const noteBoxH = noteLines.length ? (30 + noteLines.length * 22) : 0;
    const height = Math.max(820, 410 + metaBoxH + Math.max(1, lines.length) * rowH + (noteBoxH ? noteBoxH + 16 : 0) + 120);
    const cv = document.createElement('canvas');
    cv.width = width;
    cv.height = height;
    const ctx = cv.getContext('2d');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    const grad = ctx.createLinearGradient(0, 0, width, 134);
    grad.addColorStop(0, '#0B2D52');
    grad.addColorStop(1, '#0F4C81');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, 134);
    ctx.fillStyle = '#0EA5E9';
    ctx.fillRect(0, 130, width, 5);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('ใบเสนอราคา / ประมาณการค่าบริการ (QUOTATION)', 36, 44);
    if (dataObj.quoteNo) {
      ctx.textAlign = 'right';
      ctx.font = 'bold 20px "Segoe UI", Tahoma, sans-serif';
      ctx.fillStyle = '#FDE68A';
      ctx.fillText(`เลขที่: ${dataObj.quoteNo}`, width - 36, 44);
      if (dataObj.parentQuoteNo) {
        ctx.font = '13px "Segoe UI", Tahoma, sans-serif';
        ctx.fillStyle = '#BAE6FD';
        ctx.fillText(`(แก้ไขจาก ${dataObj.parentQuoteNo})`, width - 36, 66);
      }
      ctx.textAlign = 'left';
    }
    ctx.font = 'bold 17px "Segoe UI", Tahoma, sans-serif';
    ctx.fillStyle = '#E0F2FE';
    ctx.fillText(c.nameTh || 'บริษัท พรีซิชั่น คอมมิวนิเคชั่น เทคโนโลยี จำกัด', 36, 76);
    ctx.font = '13.5px "Segoe UI", Tahoma, sans-serif';
    ctx.fillStyle = '#BAE6FD';
    ctx.fillText(`${c.address || 'เลขที่ 465-465/1-2 หมู่ที่ 3 ต.เทพารักษ์ อ.เมืองสมุทรปราการ จ.สมุทรปราการ 10270'}`, 36, 99);
    ctx.fillText(`เลขประจำตัวผู้เสียภาษี: ${String(c.taxId || '0105568165636').replace(/^'+/, '')} | โทร: ${c.phone || '-'}`, 36, 120);

    // Customer & Document Metadata Box
    const metaY = 152;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(36, metaY, width - 72, metaBoxH);
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(36, metaY, width - 72, metaBoxH);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 15.5px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`อ้างอิง Order: ${dataObj.soNumber || '-'}`, 52, metaY + 28);
    ctx.fillText(`วันที่เสนอราคา: ${formatDateDMY(dataObj.serviceDate)}`, width - 320, metaY + 28);
    ctx.font = '15px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`ลูกค้า: ${dataObj.customerName || '-'}`, 52, metaY + 55);
    ctx.fillText(`โทร: ${fmtPhone(dataObj.customerPhone) || '-'}`, 52, metaY + 80);
    ctx.fillText(`ทีมช่าง / ทะเบียนรถ: ${dataObj.plateNo || '-'}`, width - 320, metaY + 55);
    ctx.fillText(`ยืนราคา: ${Number(dataObj.validDays || 15)} วัน`, width - 320, metaY + 80);
    if (custTax || custAddr) {
      ctx.font = '13.5px "Segoe UI", Tahoma, sans-serif';
      ctx.fillStyle = '#334155';
      const extraInfo = [custTax ? `Tax ID: ${custTax}` : '', custAddr ? `ที่อยู่: ${custAddr}` : ''].filter(Boolean).join('  |  ');
      ctx.fillText(extraInfo.slice(0, 102), 52, metaY + 110);
    }

    let y = metaY + metaBoxH + 18;
    ctx.fillStyle = '#0F4C81';
    ctx.fillRect(36, y, width - 72, 38);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 15px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('รายการอุปกรณ์ / ค่าบริการ', 48, y + 24);
    ctx.textAlign = 'right';
    ctx.fillText('จำนวน', 600, y + 24);
    ctx.fillText('ราคา/หน่วย', 735, y + 24);
    ctx.fillText('ส่วนลด', 830, y + 24);
    ctx.fillText('รวม (บาท)', width - 48, y + 24);
    ctx.textAlign = 'left';
    y += 38;

    if (!lines.length) {
      ctx.fillStyle = '#64748B';
      ctx.font = '15px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText('ไม่มีค่าใช้จ่ายอุปกรณ์ส่วนเกิน (0.00 บาท)', 48, y + 26);
      y += rowH;
    } else {
      lines.forEach((l, idx) => {
        ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        ctx.fillRect(36, y, width - 72, rowH);
        ctx.strokeStyle = '#E2E8F0';
        ctx.beginPath(); ctx.moveTo(36, y + rowH); ctx.lineTo(width - 36, y + rowH); ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.font = '14.5px "Segoe UI", Tahoma, sans-serif';
        const nm = String(l.name || '').slice(0, 44);
        ctx.fillText(`${idx + 1}. ${nm}`, 48, y + 25);
        ctx.textAlign = 'right';
        ctx.fillText(`${l.qty} ${l.unit || ''}`.trim(), 600, y + 25);
        ctx.fillText(fmtMoney(l.unitPrice), 735, y + 25);
        const discPct = Number(l.discountPct || 0);
        const discAmt = Number(l.discountAmt || 0);
        ctx.fillStyle = (discPct > 0 || discAmt > 0) ? '#059669' : '#94A3B8';
        ctx.fillText(discPct > 0 ? `-${discPct}%` : (discAmt > 0 ? `-${fmtMoney(discAmt)}` : '-'), 830, y + 25);
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 14.5px "Segoe UI", Tahoma, sans-serif';
        ctx.fillText(fmtMoney(l.lineTotal), width - 48, y + 25);
        ctx.textAlign = 'left';
        y += rowH;
      });
    }

    y += 20;
    const tx = width - 390;
    const drawTot = (lbl, val, bold, color) => {
      ctx.fillStyle = color || '#0F172A';
      ctx.font = (bold ? 'bold 19px' : '15px') + ' "Segoe UI", Tahoma, sans-serif';
      ctx.fillText(lbl, tx, y);
      ctx.textAlign = 'right';
      ctx.fillText(val, width - 48, y);
      ctx.textAlign = 'left';
      y += bold ? 32 : 25;
    };
    const beforeVat = dataObj.beforeVat != null
      ? Number(dataObj.beforeVat)
      : Math.max(0, Number(dataObj.subtotal || 0) - Number(dataObj.discount || 0));
    const vatRate = dataObj.vatRate != null ? Number(dataObj.vatRate) : 7;

    drawTot('รวมเป็นเงิน', '฿' + fmtMoney(dataObj.subtotal), false, '#334155');
    if (Number(dataObj.discount || 0) > 0) {
      drawTot('ส่วนลดท้ายบิล', '-฿' + fmtMoney(dataObj.discount), false, '#059669');
      drawTot('มูลค่าหลังหักส่วนลด', '฿' + fmtMoney(beforeVat), false, '#334155');
    }
    drawTot(`ภาษีมูลค่าเพิ่ม (VAT ${vatRate}%)`, '฿' + fmtMoney(dataObj.vat), false, '#334155');
    ctx.strokeStyle = '#0F4C81';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tx, y - 16); ctx.lineTo(width - 48, y - 16); ctx.stroke();
    ctx.lineWidth = 1;
    drawTot('ยอดรวมสุทธิทั้งสิ้น', '฿' + fmtMoney(dataObj.grandTotal), true, '#0F4C81');

    ctx.fillStyle = '#475569';
    ctx.font = 'bold 14.5px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`(${thaiBahtText(dataObj.grandTotal)})`, 36, y - 10);

    if (noteLines.length) {
      y += 10;
      ctx.fillStyle = '#FFFBEB';
      ctx.fillRect(36, y, width - 72, noteBoxH);
      ctx.strokeStyle = '#FDE68A';
      ctx.strokeRect(36, y, width - 72, noteBoxH);
      ctx.fillStyle = '#92400E';
      ctx.font = 'bold 14px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText('หมายเหตุ / เงื่อนไข:', 48, y + 22);
      ctx.fillStyle = '#78350F';
      ctx.font = '14px "Segoe UI", Tahoma, sans-serif';
      noteLines.forEach((ln, i) => ctx.fillText(ln, 185, y + 22 + i * 22));
      y += noteBoxH + 14;
    }

    // Signatures Row
    const sigY = height - 88;
    ctx.strokeStyle = '#94A3B8';
    ctx.beginPath();
    ctx.moveTo(90, sigY); ctx.lineTo(360, sigY);
    ctx.moveTo(620, sigY); ctx.lineTo(890, sigY);
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.font = '13.5px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ผู้เสนอราคา / Prepared by (PCT)', 225, sigY + 20);
    ctx.fillText('ผู้อนุมัติสั่งซื้อ / ลูกค้า (Customer)', 755, sigY + 20);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#065F46';
    ctx.font = 'bold 13px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('ช่องทางชำระเงิน: สแกน QR Code K SHOP (บจก. พรีซิชั่น คอมมิวนิเคชั่น เทคโนโลยี) เท่านั้น', 36, height - 38);
    ctx.fillStyle = '#64748B';
    ctx.font = '12px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`ออกใบเสนอราคาเมื่อ: ${formatTimestampDMYHMS(new Date())}`, 36, height - 18);

    return cv.toDataURL('image/png');
  }

  let _sharedQrImg = null;
  function preloadSharedKShopQr() {
    if (_sharedQrImg) return _sharedQrImg;
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = 'assets/qr-payment.jpg?v=4';
      _sharedQrImg = img;
    } catch (_) {}
    return _sharedQrImg;
  }
  if (typeof window !== 'undefined') setTimeout(preloadSharedKShopQr, 50);

  function wrapSimpleCanvasText(ctx, text, maxW) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    const lines = [];
    raw.split(/\r?\n/).forEach(p => {
      let cur = '';
      for (const ch of p) {
        if (ctx.measureText(cur + ch).width > maxW && cur.length > 0) {
          lines.push(cur);
          cur = ch;
        } else {
          cur += ch;
        }
      }
      if (cur) lines.push(cur);
    });
    return lines;
  }

  function buildServiceChargeSummaryDataUrl(dataObj, comp, qrImgOpt) {
    const defComp = (global.PCT_CONFIG && global.PCT_CONFIG.defaultCompany) || {};
    const c = Object.assign({}, defComp, comp || {});
    const lines = Array.isArray(dataObj && dataObj.lines) ? dataObj.lines : [];
    const cleanNote = String((dataObj && dataObj.note) || '').replace(/^\[ลด\s*[\d.]+%\]\s*/, '').trim();

    const W = 1000;
    const rowH = 44;
    const tmpC = document.createElement('canvas');
    const tmpCtx = tmpC.getContext('2d');
    tmpCtx.font = '15px "Segoe UI", Tahoma, sans-serif';
    const noteLines = cleanNote ? wrapSimpleCanvasText(tmpCtx, cleanNote, W - 110).slice(0, 6) : [];
    const noteBoxH = noteLines.length ? (44 + noteLines.length * 24) : 0;

    const H = 810 + Math.max(1, lines.length) * rowH + (noteBoxH ? noteBoxH + 18 : 0);
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');

    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0F4C81'; ctx.fillRect(0, 0, W, 126);
    ctx.fillStyle = '#00A8E8'; ctx.fillRect(0, 126, W, 6);

    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 26px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(c.nameTh || 'บริษัท พรีซิชั่น คอมมิวนิเคชั่น เทคโนโลยี จำกัด', 36, 48);
    ctx.font = '15px "Segoe UI", Tahoma, sans-serif'; ctx.fillStyle = '#BAE6FD';
    ctx.fillText(`${c.nameEn || 'PRECISION COMMUNICATION TECHNOLOGY CO., LTD.'} | Tax ID: ${String(c.taxId || '0105568165636').replace(/^'+/, '')}`, 36, 78);
    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 18px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('ใบสรุปค่าอุปกรณ์ส่วนเกินและค่าบริการ (Service Charge Summary)', 36, 110);

    let y = 166;
    const soText = (dataObj && dataObj.soNumber) || '-';
    const dateText = formatDateDMY((dataObj && dataObj.serviceDate) || todayStr());
    const custName = (dataObj && dataObj.customerName) || '-';
    const custPhone = fmtPhone((dataObj && dataObj.customerPhone) || '');

    ctx.fillStyle = '#0F172A'; ctx.font = 'bold 17px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`Order: ${soText}   |   Date: ${dateText}`, 36, y); y += 28;
    ctx.font = '16px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`Customer: ${custName} ${custPhone ? '(' + custPhone + ')' : ''}`, 36, y); y += 34;

    ctx.fillStyle = '#EFF6FF'; ctx.fillRect(32, y - 22, W - 64, 34);
    ctx.fillStyle = '#0F4C81'; ctx.font = 'bold 15px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('รายการ', 44, y);
    ctx.textAlign = 'right';
    ctx.fillText('จำนวน', 680, y);
    ctx.fillText('ราคา/หน่วย', 810, y);
    ctx.fillText('รวม (฿)', W - 44, y);
    ctx.textAlign = 'left';
    y += 32;

    ctx.fillStyle = '#0F172A'; ctx.font = '15px "Segoe UI", Tahoma, sans-serif';
    if (!lines.length) {
      ctx.fillStyle = '#64748B';
      ctx.fillText('ไม่มีค่าใช้จ่ายอุปกรณ์ส่วนเกิน (0.00 บาท)', 44, y);
      y += rowH;
    } else {
      lines.forEach(l => {
        const discPct = Number(l.itemDiscountPct != null ? l.itemDiscountPct : (l.discountPct || 0));
        const nameDisp = discPct > 0 ? `${String(l.name || '').slice(0, 34)} (-${discPct}%)` : String(l.name || '').slice(0, 44);
        ctx.fillStyle = '#0F172A';
        ctx.fillText(nameDisp, 44, y);
        ctx.textAlign = 'right';
        ctx.fillText(`${l.qty} ${l.unit || ''}`.trim(), 680, y);
        ctx.fillText(fmtMoney(l.unitPrice), 810, y);
        ctx.fillText(fmtMoney(l.lineTotal), W - 44, y);
        ctx.textAlign = 'left';
        ctx.strokeStyle = '#E2E8F0'; ctx.beginPath(); ctx.moveTo(32, y + 12); ctx.lineTo(W - 32, y + 12); ctx.stroke();
        y += rowH;
      });
    }

    const subtotal = round2(Number((dataObj && dataObj.subtotal) != null ? dataObj.subtotal : lines.reduce((s, x) => s + Number(x.lineTotal || 0), 0)));
    const discount = round2(Math.max(0, Number((dataObj && dataObj.discount) || 0)));
    const beforeVat = round2(Math.max(0, (dataObj && dataObj.beforeVat) != null ? Number(dataObj.beforeVat) : (subtotal - discount)));
    const vatRate = Number((dataObj && dataObj.vatRate) != null ? dataObj.vatRate : (c.vatRate || 7));
    const vat = round2((dataObj && dataObj.vat) != null ? Number(dataObj.vat) : (beforeVat * (vatRate / 100)));
    const grandTotal = round2((dataObj && dataObj.grandTotal) != null ? Number(dataObj.grandTotal) : (beforeVat + vat));

    y += 16;
    ctx.fillStyle = '#F8FAFC'; ctx.fillRect(32, y - 10, W - 64, 150);
    ctx.fillStyle = '#0F172A'; ctx.font = '16px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('รวมค่าอุปกรณ์/บริการ', 52, y + 20); ctx.textAlign = 'right'; ctx.fillText(`฿${fmtMoney(subtotal)}`, W - 52, y + 20); ctx.textAlign = 'left';
    if (discount > 0) {
      ctx.fillStyle = '#059669';
      ctx.fillText('ส่วนลดท้ายบิล', 52, y + 48); ctx.textAlign = 'right'; ctx.fillText(`-฿${fmtMoney(discount)}`, W - 52, y + 48); ctx.textAlign = 'left';
      ctx.fillStyle = '#0F172A';
    }
    ctx.fillText(`VAT ${vatRate}%`, 52, y + 76); ctx.textAlign = 'right'; ctx.fillText(`฿${fmtMoney(vat)}`, W - 52, y + 76); ctx.textAlign = 'left';
    ctx.fillStyle = '#0F4C81'; ctx.font = 'bold 24px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('ยอดชำระสุทธิ (รวม VAT)', 52, y + 120); ctx.textAlign = 'right'; ctx.fillText(`฿${fmtMoney(grandTotal)}`, W - 52, y + 120); ctx.textAlign = 'left';

    y += 156;
    if (noteLines.length) {
      ctx.fillStyle = '#FFFBEB';
      ctx.fillRect(32, y, W - 64, noteBoxH);
      ctx.strokeStyle = '#F59E0B';
      ctx.strokeRect(32, y, W - 64, noteBoxH);
      ctx.fillStyle = '#92400E'; ctx.font = 'bold 15px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText('หมายเหตุ / เงื่อนไข:', 48, y + 24);
      ctx.fillStyle = '#0F172A'; ctx.font = '15px "Segoe UI", Tahoma, sans-serif';
      noteLines.forEach((ln, idx) => ctx.fillText(ln, 48, y + 48 + idx * 24));
      y += noteBoxH + 22;
    } else {
      y += 20;
    }

    const ks = getKShopDisplay(c);
    ctx.fillStyle = '#F0FDF4';
    ctx.fillRect(32, y - 8, W - 64, 210);
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(32, y - 8, W - 64, 210);

    const qrImg = qrImgOpt || preloadSharedKShopQr();
    if (qrImg && qrImg.complete && qrImg.naturalWidth > 0) {
      try { ctx.drawImage(qrImg, W - 216, y + 4, 168, 186); } catch (_) {}
    }

    ctx.fillStyle = '#065F46'; ctx.font = 'bold 17px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(ks.channel, 48, y + 28);
    ctx.fillStyle = '#0F172A'; ctx.font = 'bold 15px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`ชื่อร้านค้า: ${ks.merchantTh}`, 48, y + 58);
    ctx.fillStyle = '#475569'; ctx.font = '14px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`Ref / Biller ID: ${ks.refNo}`, 48, y + 84);
    ctx.fillStyle = '#64748B'; ctx.font = '12.5px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`อัปเดตล่าสุด: ${formatTimestampDMYHMS(new Date())}`, 48, y + 178);

    return cv.toDataURL('image/png');
  }

  function downloadQuotationPng(dataObj, comp) {
    const dataUrl = buildQuotationDataUrl(dataObj, comp);
    const idPart = dataObj.quoteNo || dataObj.soNumber || 'PCT';
    const qFileName = `Quotation_${String(idPart).replace(/[^A-Za-z0-9_-]/g, '')}.png`;
    downloadDataUrl(dataUrl, qFileName, 'image/png');
    toast('✅ ดาวน์โหลดใบเสนอราคา (PNG) เรียบร้อยแล้ว!', 'success');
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
      try { a.remove(); } catch (_) {}
      URL.revokeObjectURL(url);
    }, 60000);
  }

  function downloadDataUrl(dataUrl, filename, fallbackMime) {
    try {
      const parts = String(dataUrl || '').split(',');
      const mimeMatch = (parts[0] || '').match(/data:([^;]+);/);
      const mime = (mimeMatch && mimeMatch[1]) || fallbackMime || 'application/octet-stream';
      const bin = atob(parts[1] || '');
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      downloadBlob(new Blob([bytes], { type: mime }), filename);
    } catch (_) {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { try { a.remove(); } catch (__) {} }, 5000);
    }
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
    downloadBlob(blob, filename);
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
    const bg = type === 'error' ? '#DC2626' : (type === 'success' ? '#059669' : (type === 'warning' ? '#D97706' : '#0F172A'));
    el.style.cssText = `background:${bg};color:#fff;padding:10px 16px;border-radius:10px;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.22);font-family:inherit;`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  /* ============================================================
   * V3.6 PRODUCT-SPECIFIC SURVEY TEMPLATES (ALL 6 CATEGORIES — TH/EN/ZH)
   * Shared by both index.html (Step 5) and survey.html (Online QR)
   * ============================================================ */
  const SURVEY_TEMPLATES = {
    air: {
      title: 'แบบสำรวจความพึงพอใจในการติดตั้งเครื่องปรับอากาศ Xiaomi',
      titleEn: 'Xiaomi Air Conditioner Installation Survey',
      titleZh: '小米空调安装服务满意度评价',
      dateLabel: 'วันที่ติดตั้ง',
      techRows: ['ชื่อผู้ติดตั้งยูนิตภายในอาคาร', 'ชื่อผู้ติดตั้งชุดภายนอก'],
      qs: [
        { id: 'q1', type: 'yn', text: 'เครื่องปรับอากาศได้รับการติดตั้งในสถานที่ที่ตกลงไว้ถูกต้องหรือไม่', en: 'Was the AC installed in the agreed location?', zh: '空调是否按约定位置正确安装？' },
        { id: 'q2', type: 'yn', text: 'เจ้าหน้าที่ได้แวคคั่มและทดสอบความเย็นหลังการติดตั้งหรือไม่', en: 'Did the technician vacuum and test cooling after install?', zh: '安装后是否抽真空并测试制冷？' },
        { id: 'q3', type: 'yn', text: 'ยืนยันว่าไม่มีเสียงผิดปกติ การสั่นสะเทือน หรือน้ำหยด/รั่วซึม', en: 'Confirmed no abnormal noise, vibration, or water leak?', zh: '确认无异常噪音、震动或漏水？' },
        { id: 'q4', type: 'yn', text: 'คุณเข้าใจรายละเอียดค่าใช้จ่ายเพิ่มเติมชัดเจนและสมเหตุสมผลหรือไม่', en: 'Were all extra charges clearly explained?', zh: '是否清楚了解附加费用明细？' },
        { id: 'q5', type: 'yn', text: 'ความเรียบร้อยของการเดินท่อทองแดง ท่อน้ำทิ้ง และสายไฟ', en: 'Neatness of copper pipe, drain pipe & wiring?', zh: '铜管、排水管与电线走线是否整齐？' },
        { id: 'q6', type: 'rate', text: 'ความสะอาดและความเรียบร้อยของตัวเครื่องแอร์หลังติดตั้ง', en: 'Cleanliness of AC unit after installation', zh: '安装后空调机身整洁度' },
        { id: 'q7', type: 'rate', text: 'ความสะอาดของพื้นที่ทำงานหลังติดตั้งเสร็จสิ้น', en: 'Cleanliness of work area after completion', zh: '施工现场清理整洁度' },
        { id: 'q8', type: 'rate', text: 'ประสิทธิภาพการทำความเย็นของเครื่องปรับอากาศ', en: 'Cooling performance of the air conditioner', zh: '空调制冷效果满意度' },
        { id: 'q9', type: 'rate', text: 'ความพึงพอใจต่อบริการติดตั้งแอร์โดยรวม', en: 'Overall satisfaction with AC installation', zh: '空调安装服务总体满意度' }
      ]
    },
    washer: {
      title: 'แบบสำรวจความพึงพอใจในการติดตั้งเครื่องซักผ้า Xiaomi',
      titleEn: 'Xiaomi Washing Machine Installation Survey',
      titleZh: '小米洗衣机安装服务满意度评价',
      dateLabel: 'วันที่ติดตั้ง',
      techRows: ['ชื่อช่างผู้ติดตั้ง', 'ทะเบียนรถ / ทีมช่าง'],
      qs: [
        { id: 'q1', type: 'yn', text: 'เครื่องซักผ้าได้รับการติดตั้งในตำแหน่งที่ตกลงไว้ถูกต้องหรือไม่', en: 'Was the washer installed in the agreed spot?', zh: '洗衣机是否按约定位置安装？' },
        { id: 'q2', type: 'yn', text: 'เจ้าหน้าที่ได้ถอดน็อตล็อกถัง 4 ตัวและทดสอบซัก/ปั่นหมาดหรือไม่', en: 'Removed 4 transit bolts and ran test wash/spin?', zh: '是否拆除4颗运输螺栓并试机？' },
        { id: 'q3', type: 'yn', text: 'ยืนยันว่าไม่มีเสียงผิดปกติ การสั่นสะเทือน หรือน้ำรั่วซึม', en: 'Confirmed no abnormal vibration, noise, or water leak?', zh: '确认无异常震动、噪音或漏水？' },
        { id: 'q4', type: 'yn', text: 'คุณเข้าใจรายละเอียดค่าใช้จ่ายเพิ่มเติมชัดเจนและสมเหตุสมผลหรือไม่', en: 'Were all extra charges clearly explained?', zh: '是否清楚了解附加费用明细？' },
        { id: 'q5', type: 'yn', text: 'ความเรียบร้อยของระบบน้ำเข้า-น้ำทิ้ง ก๊อกน้ำ ปลั๊กไฟ และการปรับระดับ', en: 'Neatness of water inlet/drain, faucet, plug & leveling?', zh: '进排水、水龙头、电源及调平是否规范？' },
        { id: 'q6', type: 'rate', text: 'ความสะอาดและความเรียบร้อยของตัวเครื่องซักผ้าหลังติดตั้ง', en: 'Cleanliness of washer after installation', zh: '安装后机身整洁度' },
        { id: 'q7', type: 'rate', text: 'ความสะอาดของพื้นที่ทำงานหลังติดตั้งเสร็จสิ้น', en: 'Cleanliness of work area after completion', zh: '现场清理整洁度' },
        { id: 'q8', type: 'rate', text: 'ประสิทธิภาพการซัก/ปั่นหมาดและการทำงานของเครื่อง', en: 'Wash/spin performance of the machine', zh: '洗涤脱水运行效果满意度' },
        { id: 'q9', type: 'rate', text: 'ความพึงพอใจต่อบริการติดตั้งเครื่องซักผ้าโดยรวม', en: 'Overall satisfaction with washer installation', zh: '洗衣机安装服务总体满意度' }
      ]
    },
    fridge: {
      title: 'แบบสำรวจความพึงพอใจในการติดตั้งตู้เย็น Xiaomi',
      titleEn: 'Xiaomi Refrigerator Installation Survey',
      titleZh: '小米冰箱安装服务满意度评价',
      dateLabel: 'วันที่ติดตั้ง',
      techRows: ['ชื่อช่างผู้ติดตั้ง', 'ทะเบียนรถ / ทีมช่าง'],
      qs: [
        { id: 'q1', type: 'yn', text: 'จัดวางตู้เย็นในตำแหน่งที่ตกลงไว้และเว้นระยะระบายความร้อนเหมาะสมหรือไม่', en: 'Placed in agreed spot with proper ventilation clearance?', zh: '冰箱摆放位置及散热间距是否合适？' },
        { id: 'q2', type: 'yn', text: 'เจ้าหน้าที่ได้ปรับระดับขาตั้งตู้เย็นแน่นหนาไม่โยกคลอนหรือไม่', en: 'Did technician level the feet firmly without wobble?', zh: '工程师是否调平底脚且机身稳固？' },
        { id: 'q3', type: 'yn', text: 'ประตูตู้เย็นเปิด-ปิดสนิท ตัวเครื่องสมบูรณ์ไม่มีรอยขีดข่วนจากการขนย้าย', en: 'Doors seal properly with no transit scratches?', zh: '冰箱门开关严密且无搬运刮痕？' },
        { id: 'q4', type: 'yn', text: 'เจ้าหน้าที่ได้แจ้งข้อควรระวัง (เช่น ตั้งทิ้ง 4–6 ชม. ก่อนเสียบปลั๊ก) ชัดเจนหรือไม่', en: 'Did technician explain 4–6 hr settle time clearly?', zh: '是否清楚告知静置4-6小时后通电？' },
        { id: 'q5', type: 'yn', text: 'คุณเข้าใจรายละเอียดค่าบริการและการตั้งค่าอุณหภูมิชัดเจนหรือไม่', en: 'Clear explanation of charges & temperature setup?', zh: '费用与温控设置说明是否清晰？' },
        { id: 'q6', type: 'rate', text: 'ความสะอาดและความเรียบร้อยของตัวเครื่องตู้เย็นหลังติดตั้ง', en: 'Cleanliness of refrigerator after setup', zh: '冰箱外观清洁度' },
        { id: 'q7', type: 'rate', text: 'ความสะอาดของพื้นที่ทำงานและเก็บกล่องบรรจุภัณฑ์', en: 'Cleanliness of work area & packaging removal', zh: '现场清理整洁度' },
        { id: 'q8', type: 'rate', text: 'ความสุภาพและการแนะนำการใช้งานตู้เย็นของเจ้าหน้าที่', en: 'Technician politeness & product guidance', zh: '工程师态度与使用指导满意度' },
        { id: 'q9', type: 'rate', text: 'ความพึงพอใจต่อบริการติดตั้งตู้เย็นโดยรวม', en: 'Overall satisfaction with refrigerator installation', zh: '冰箱安装服务总体满意度' }
      ]
    },
    tv: {
      title: 'แบบสำรวจความพึงพอใจในการติดตั้งทีวี Xiaomi',
      titleEn: 'Xiaomi TV Installation Survey',
      titleZh: '小米电视安装服务满意度评价',
      dateLabel: 'วันที่ติดตั้ง',
      techRows: ['ชื่อช่างผู้ติดตั้ง', 'ทะเบียนรถ / ทีมช่าง'],
      qs: [
        { id: 'q1', type: 'yn', text: 'ติดตั้งทีวีในตำแหน่งและระดับความสูงที่ตกลงไว้ถูกต้องหรือไม่', en: 'Installed at the agreed location and viewing height?', zh: '电视是否按约定位置与高度安装？' },
        { id: 'q2', type: 'yn', text: 'การยึดขาแขวนผนัง (VESA) หรือขาตั้งแน่นหนา ได้ระดับน้ำหรือไม่', en: 'Wall mount (VESA) or stand secured level and firm?', zh: '壁挂架 (VESA) 或底座安装是否水平牢固？' },
        { id: 'q3', type: 'yn', text: 'ทดสอบเปิดหน้าจอ ตรวจภาพ สี เสียง และพอร์ตเชื่อมต่อเรียบร้อยหรือไม่', en: 'Tested screen display, colors, audio & ports?', zh: '是否开机测试画面、声音及接口正常？' },
        { id: 'q4', type: 'yn', text: 'เชื่อมต่อ Wi-Fi จับคู่รีโมท และแนะนำการใช้งานเบื้องต้นเรียบร้อยหรือไม่', en: 'Connected Wi-Fi, paired remote & guided setup?', zh: '是否完成 Wi-Fi 连接、遥控器配对与指导？' },
        { id: 'q5', type: 'yn', text: 'คุณเข้าใจรายละเอียดค่าใช้จ่ายเพิ่มเติมชัดเจนและสมเหตุสมผลหรือไม่', en: 'Were extra charges clearly explained?', zh: '附加费用明细是否清晰合理？' },
        { id: 'q6', type: 'rate', text: 'ความสะอาดของหน้าจอทีวีและตัวเครื่อง (ไม่มีรอยนิ้วมือ)', en: 'Screen & body cleanliness (no fingerprints)', zh: '电视屏幕及机身整洁度' },
        { id: 'q7', type: 'rate', text: 'ความเรียบร้อยของการเก็บสายไฟและความสะอาดพื้นที่ทำงาน', en: 'Cable tidiness & work area cleanliness', zh: '理线整齐度与现场清洁度' },
        { id: 'q8', type: 'rate', text: 'ความคมชัดของภาพ เสียง และความพร้อมใช้งานหลังติดตั้ง', en: 'Picture/sound quality & readiness', zh: '画质音效及交付状态满意度' },
        { id: 'q9', type: 'rate', text: 'ความพึงพอใจต่อบริการติดตั้งทีวีโดยรวม', en: 'Overall satisfaction with TV installation', zh: '电视安装服务总体满意度' }
      ]
    },
    vacuum: {
      title: 'แบบสำรวจความพึงพอใจในการติดตั้งหุ่นยนต์ดูดฝุ่น Xiaomi',
      titleEn: 'Xiaomi Robot Vacuum Setup Survey',
      titleZh: '小米扫地机器人安装服务满意度评价',
      dateLabel: 'วันที่ติดตั้ง',
      techRows: ['ชื่อช่างผู้ติดตั้ง', 'ทะเบียนรถ / ทีมช่าง'],
      qs: [
        { id: 'q1', type: 'yn', text: 'วางตำแหน่งแท่น Omni Station / แท่นชาร์จเหมาะสมและมีระยะเผื่อตามคู่มือหรือไม่', en: 'Placed Omni/docking station with proper clearance?', zh: '基站位置及周围净空是否符合规范？' },
        { id: 'q2', type: 'yn', text: 'เชื่อมต่อแอป Mi Home (Wi-Fi 2.4GHz) และอัปเดตสถานะออนไลน์สำเร็จหรือไม่', en: 'Connected Mi Home app (2.4GHz Wi-Fi) successfully?', zh: '是否成功连接米家 App (2.4GHz Wi-Fi)？' },
        { id: 'q3', type: 'yn', text: 'ทดสอบการเดินเครื่องทำความสะอาดและการกลับแท่นชาร์จทำงานปกติหรือไม่', en: 'Tested cleaning run & auto-return to dock?', zh: '清扫测试及自动回充是否正常？' },
        { id: 'q4', type: 'yn', text: 'เจ้าหน้าที่แนะนำการดูแลถังน้ำ ผ้าม็อบ และถุงเก็บฝุ่นชัดเจนหรือไม่', en: 'Explained water tank, mop & dust bag care clearly?', zh: '是否清楚说明水箱、拖布与尘袋维护？' },
        { id: 'q5', type: 'yn', text: 'คุณเข้าใจรายละเอียดค่าบริการ (ถ้ามี) ชัดเจนหรือไม่', en: 'Were all service details clearly explained?', zh: '服务与费用说明是否清晰？' },
        { id: 'q6', type: 'rate', text: 'ความสะอาดและความเรียบร้อยของตัวหุ่นยนต์และแท่นชาร์จ', en: 'Cleanliness of robot & base station', zh: '机器人及基站整洁度' },
        { id: 'q7', type: 'rate', text: 'ความสะอาดของพื้นที่ติดตั้งหลังเสร็จงาน', en: 'Cleanliness of installation area', zh: '现场清理整洁度' },
        { id: 'q8', type: 'rate', text: 'ประสิทธิภาพการทำงานและการกลับแท่นชาร์จ', en: 'Cleaning & auto-docking performance', zh: '清扫与回充效果满意度' },
        { id: 'q9', type: 'rate', text: 'ความพึงพอใจต่อบริการติดตั้งโดยรวม', en: 'Overall satisfaction with setup service', zh: '安装服务总体满意度' }
      ]
    },
    oow: {
      title: 'แบบสำรวจความพึงพอใจในการซ่อมเครื่องใช้ไฟฟ้า Xiaomi',
      titleEn: 'Xiaomi Repair Service (OOW) Survey',
      titleZh: '小米家电维修服务满意度评价',
      dateLabel: 'วันที่เข้าซ่อม',
      techRows: ['ชื่อช่างผู้ดำเนินการซ่อม', 'ทะเบียนรถ / ทีมช่าง'],
      qs: [
        { id: 'q1', type: 'yn', text: 'เจ้าหน้าที่ได้ชี้แจงสาเหตุอาการเสียและขั้นตอนการซ่อมอย่างชัดเจนหรือไม่', en: 'Explained fault cause & repair steps clearly?', zh: '是否清楚说明故障原因与维修方案？' },
        { id: 'q2', type: 'yn', text: 'เจ้าหน้าที่ได้ทดสอบการทำงานของเครื่องหลังการซ่อมเรียบร้อยหรือไม่', en: 'Tested appliance thoroughly after repair?', zh: '维修完成后是否进行试机检测？' },
        { id: 'q3', type: 'yn', text: 'ยืนยันว่าไม่มีเสียงผิดปกติ การสั่นสะเทือน หรืออาการเสียเดิมหลังซ่อม', en: 'Confirmed no abnormal noise, vibration, or recurring fault?', zh: '确认修后无异常噪音、震动或旧故障？' },
        { id: 'q4', type: 'yn', text: 'คุณเข้าใจรายละเอียดค่าใช้จ่ายและค่าอะไหล่อย่างชัดเจนและสมเหตุสมผลหรือไม่', en: 'Were repair & parts costs clear and fair?', zh: '维修及配件费用是否清晰合理？' },
        { id: 'q5', type: 'yn', text: 'ความเรียบร้อยในการประกอบเครื่องและจัดเก็บงานซ่อม', en: 'Neatness of reassembly & repair finish?', zh: '机器装配与维修收尾是否整齐？' },
        { id: 'q6', type: 'rate', text: 'ความสะอาดและความเรียบร้อยของผลิตภัณฑ์หลังการซ่อม', en: 'Product cleanliness after repair', zh: '修后产品整洁度' },
        { id: 'q7', type: 'rate', text: 'ความสะอาดของพื้นที่ทำงานหลังการซ่อมเสร็จสิ้น', en: 'Work area cleanliness after repair', zh: '维修现场清洁度' },
        { id: 'q8', type: 'rate', text: 'ประสิทธิภาพการทำงานของเครื่องหลังการซ่อม', en: 'Appliance performance after repair', zh: '修后设备运行效果满意度' },
        { id: 'q9', type: 'rate', text: 'ความพึงพอใจต่อบริการซ่อมโดยรวม', en: 'Overall satisfaction with repair service', zh: '维修服务总体满意度' }
      ]
    }
  };

  function getSurveyTemplate(cat) {
    const k = String(cat || 'air').toLowerCase();
    return SURVEY_TEMPLATES[k] || SURVEY_TEMPLATES.air;
  }

  /* ============================================================
   * V3.6 STOCK ROLL FORMATTER, CONFIRMABLE >=200฿ / BULK RULES & K SHOP INFO
   *   - Wire VAF 90m/100m unified into ONE SKU (CM11)
   *   - Air: Copper pipes, VAF/THW wire, Drain Pump (ปั๊มชู๊ต), Standard & Basket brackets
   *   - Washer: PVC water supply FREE 8m (CM60), Water inlet hose (CM80), Drain pipe (CM81), Ground socket (CM82)
   * ============================================================ */
  const CONFIRMABLE_STOCK_RULES = {
    // 1. อุปกรณ์หลักมูลค่า >= 200 บาท (Main Equipment >= 200 THB)
    CM53: { group: 'MAIN_200', categories: ['air', 'oow'], freeQuota: {}, whUnit: 'เครื่อง', convFactor: 1, vanUnit: 'เครื่อง', step: 1, labelTh: 'ปั๊มชู๊ต / กาลักน้ำ Drain Pump (Small Hippo)', labelEn: 'Condensate Drain Pump (Small Hippo)', labelZh: '冷凝水提升排水泵' },
    CM14: { group: 'MAIN_200', categories: ['air'], freeQuota: {}, whUnit: 'กล่อง', convFactor: 1, vanUnit: 'ชุด', step: 1, labelTh: 'ขาแขวนแอร์ธรรมดา (เหล็ก 50 ซม.)', labelEn: 'Standard Steel AC Bracket 50cm', labelZh: '普通空调室外机支架 50cm' },
    CM78: { group: 'MAIN_200', categories: ['air'], freeQuota: {}, whUnit: 'ชิ้น', convFactor: 1, vanUnit: 'ชุด', step: 1, labelTh: 'ขาแขวนแอร์แบบกระเช้า (85 ซม.)', labelEn: 'Basket AC Wall Bracket 85cm', labelZh: '吊篮式空调支架 85cm' },
    CM67: { group: 'MAIN_200', categories: ['air'], freeQuota: {}, whUnit: 'ชุด', convFactor: 1, vanUnit: 'ชุด', step: 1, labelTh: 'ขาแขวนแอร์แบบกระเช้า (100 ซม.)', labelEn: 'Basket AC Wall Bracket 100cm', labelZh: '吊篮式空调支架 100cm' },
    CM40: { group: 'MAIN_200', categories: ['air', 'washer'], freeQuota: { air: 1, washer: 1 }, whUnit: 'ตัว', convFactor: 1, vanUnit: 'ชุด', step: 1, labelTh: 'เบรกเกอร์ 20A/16A + กล่องเซต', labelEn: 'Breaker + Box Set', labelZh: '断路器及配电盒' },
    CM59: { group: 'MAIN_200', categories: ['air'], freeQuota: {}, whUnit: 'ตัว', convFactor: 1, vanUnit: 'ตัว', step: 1, labelTh: 'ลูกเซอร์กิตเบรกเกอร์ 20A', labelEn: 'Circuit Breaker MCB 20A', labelZh: '空气开关 20A' },
    CM09: { group: 'MAIN_200', categories: ['air'], freeQuota: {}, whUnit: 'เส้น', convFactor: 2, vanUnit: 'm', step: 0.5, labelTh: 'รางครอบท่อน้ำยา #75 (75MD)', labelEn: 'Pipe Trunking Cover #75', labelZh: '空调装饰管槽 #75' },
    CM50: { group: 'MAIN_200', categories: ['air', 'oow'], freeQuota: {}, whUnit: 'ถัง', convFactor: 7, vanUnit: 'kg', step: 0.2, labelTh: 'น้ำยาแอร์ R32 / R410A (ถัง 7 กก.)', labelEn: 'Refrigerant R32/R410A (kg)', labelZh: 'R32 制冷剂 (kg)' },
    CM66: { group: 'MAIN_200', categories: ['washer'], freeQuota: { washer: 1 }, whUnit: 'ตัว', convFactor: 1, vanUnit: 'ตัว', step: 1, labelTh: 'ก๊อกสนาม 1/2" (เครื่องซักผ้า)', labelEn: 'Outdoor Faucet 1/2"', labelZh: '1/2" 室外水龙头' },
    CM82: { group: 'MAIN_200', categories: ['washer', 'fridge', 'tv', 'vacuum'], freeQuota: {}, whUnit: 'ชุด', convFactor: 1, vanUnit: 'ชุด', step: 1, labelTh: 'ปลั๊กเต้ารับ / ปลั๊กกราวด์คู่', labelEn: 'Double Ground Power Socket', labelZh: '双位接地插座' },

    // 2. ท่อทองแดง / สายไฟ / ท่อน้ำ (Bulk Roll & Length Consumables)
    CM08: { group: 'BULK_ROLL', categories: ['air'], freeQuota: { air: 4 }, whUnit: 'ม้วน', convFactor: 15, vanUnit: 'm', step: 0.5, labelTh: 'ท่อทองแดง 1/4" (ม้วน 15 ม.)', labelEn: 'Copper Pipe 1/4" (15m Coil)', labelZh: '铜管 1/4" (15米卷)' },
    CM07: { group: 'BULK_ROLL', categories: ['air'], freeQuota: { air: 4 }, whUnit: 'ม้วน', convFactor: 15, vanUnit: 'm', step: 0.5, labelTh: 'ท่อทองแดง 3/8" (ม้วน 15 ม.)', labelEn: 'Copper Pipe 3/8" (15m Coil)', labelZh: '铜管 3/8" (15米卷)' },
    CM06: { group: 'BULK_ROLL', categories: ['air'], freeQuota: {}, whUnit: 'ม้วน', convFactor: 15, vanUnit: 'm', step: 0.5, labelTh: 'ท่อทองแดง 1/2" (ม้วน 15 ม.)', labelEn: 'Copper Pipe 1/2" (15m Coil)', labelZh: '铜管 1/2" (15米卷)' },
    CM05: { group: 'BULK_ROLL', categories: ['air'], freeQuota: {}, whUnit: 'ม้วน', convFactor: 15, vanUnit: 'm', step: 0.5, labelTh: 'ท่อทองแดง 5/8" (ม้วน 15 ม.)', labelEn: 'Copper Pipe 5/8" (15m Coil)', labelZh: '铜管 5/8" (15米卷)' },
    CM11: { group: 'BULK_ROLL', categories: ['air', 'washer'], freeQuota: { air: 20, washer: 4 }, whUnit: 'ม้วน', convFactor: 100, vanUnit: 'm', step: 0.5, labelTh: 'สายไฟ VAF 2x2.5 (แอร์ฟรี 5 ม.×4 เส้น = 20 ม.)', labelEn: 'VAF Power Cable 2x2.5 (AC Free 5m×4 = 20m)', labelZh: 'VAF 电源线 2x2.5 (空调免5米×4=20米)' },
    CM12: { group: 'BULK_ROLL', categories: ['air', 'washer'], freeQuota: { air: 5, washer: 4 }, whUnit: 'ม้วน', convFactor: 100, vanUnit: 'm', step: 0.5, labelTh: 'สายดิน THW 1x1.5 เขียว (แอร์ฟรี 5 ม.)', labelEn: 'THW Ground Wire 1x1.5 Green (AC Free 5m)', labelZh: 'THW 接地线 1x1.5 绿 (空调免5米)' },
    CM13: { group: 'BULK_ROLL', categories: ['air'], freeQuota: {}, whUnit: 'ม้วน', convFactor: 100, vanUnit: 'm', step: 0.5, labelTh: 'สายไฟ THW 1x2.5 ดำ (ม้วน 100 ม.)', labelEn: 'THW Wire 1x2.5 Black', labelZh: 'THW 电线 1x2.5 黑' },
    CM10: { group: 'BULK_ROLL', categories: ['air'], freeQuota: { air: 4 }, whUnit: 'เส้น', convFactor: 4, vanUnit: 'm', step: 0.5, labelTh: 'ท่อน้ำทิ้ง PVC เทา 3/8" (เส้น 4 ม.)', labelEn: 'Gray PVC Drain Pipe 3/8"', labelZh: '灰色排水管 3/8"' },
    CM60: { group: 'BULK_ROLL', categories: ['washer', 'air'], freeQuota: { washer: 8 }, whUnit: 'เส้น', convFactor: 2, vanUnit: 'm', step: 0.5, labelTh: 'ท่อน้ำดี PVC ฟ้า 1/2" (เครื่องซักผ้าฟรี 8 ม.)', labelEn: 'Blue PVC Water Supply Pipe 1/2" (WM Free 8m)', labelZh: '蓝色 PVC 进水管 1/2" (洗衣机免8米)' },
    CM49: { group: 'BULK_ROLL', categories: ['air', 'washer'], freeQuota: {}, whUnit: 'เส้น', convFactor: 2, vanUnit: 'm', step: 0.5, labelTh: 'รางครอบสายไฟพลาสติก T4 (เส้น 2 ม.)', labelEn: 'Cable Trunking T4 (2m)', labelZh: '塑料线槽 T4' }
  };

  function getSeedConsumMap() {
    const map = {};
    const list = (global.PCT_CATALOG_SEED && global.PCT_CATALOG_SEED.consumItems) || [];
    list.forEach(c => { if (c && c.sku) map[String(c.sku).trim().toUpperCase()] = c; });
    return map;
  }

  function formatRollBalance(qty, convFactor, whUnit, vanUnit) {
    const q = round2(Number(qty || 0));
    const conv = Number(convFactor || 1);
    const vU = vanUnit || whUnit || 'ชิ้น';
    const wU = whUnit || vU;
    if (!(conv > 1)) return `${q} ${vU}`;
    const sign = q < 0 ? '-' : '';
    const absQ = Math.abs(q);
    const fullRolls = Math.floor((absQ + 1e-9) / conv);
    const rem = round2(absQ - fullRolls * conv);
    if (fullRolls > 0 && rem > 0) return `${sign}${fullRolls} ${wU} + เศษ ${rem} ${vU}`;
    if (fullRolls > 0) return `${sign}${fullRolls} ${wU}เต็ม (${q} ${vU})`;
    return `${q} ${vU} (0 ${wU})`;
  }

  function getKShopDisplay(comp) {
    const def = (global.PCT_CONFIG && global.PCT_CONFIG.defaultCompany) || {};
    const c = comp || def;
    return {
      channel: 'K SHOP — Thai QR Payment / PromptPay',
      merchantTh: c.kshopMerchantName || def.bankAccountName || 'บจก. พรีซิชั่น คอมมิวนิเคชั่น เทคโนโลยี',
      merchantEn: c.nameEn || def.nameEn || 'PRECISION COMMUNICATION TECHNOLOGY CO., LTD.',
      refNo: c.kshopRefNo || def.kshopRefNo || 'KPS004KB000002280471'
    };
  }

  global.PCT = {
    api, uploadMediaList, getApiUrl, setApiUrl, getSession, setSession,
    restoreSessionAsync, getSavedLoginId, setSavedLoginId,
    normalizeRole, isManager, isAdminOrManager,
    getOrderRule, validateOrderNumber,
    CONFIRMABLE_STOCK_RULES, SURVEY_TEMPLATES, getSurveyTemplate, getSeedConsumMap, formatRollBalance, getKShopDisplay,
    isLiveMode: () => Boolean(getApiUrl()),
    round2, fmtMoney, fmtPhone, toBangkokDateStr, todayStr, formatDateDMY, nowIso, esc, thaiBahtText,
    createSignaturePad, compressImageFile, formatTimestampDMYHMS, downloadBlob, downloadDataUrl, buildQuotationDataUrl, buildServiceChargeSummaryDataUrl, downloadQuotationPng, exportCsv, toast
  };
})(window);
