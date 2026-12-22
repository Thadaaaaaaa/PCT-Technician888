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
    if (!sess) {
      localStorage.removeItem(STORAGE_SESSION);
      if (global.PCT_DB && global.PCT_DB.setCache) global.PCT_DB.setCache('session', null);
    } else {
      localStorage.setItem(STORAGE_SESSION, JSON.stringify(sess));
      if (sess.userId) localStorage.setItem(STORAGE_LAST_UID, String(sess.userId).trim().toUpperCase());
      if (global.PCT_DB && global.PCT_DB.setCache) global.PCT_DB.setCache('session', sess);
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
    if (r === 'MANAGER' || uid === 'ADMIN01') return 'MANAGER';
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
  async function uploadMediaList(mediaList, meta, onProgress) {
    const results = {};
    const valid = (mediaList || []).filter(m => m && m.dataUrl && String(m.dataUrl).startsWith('data:'));
    let folderId = meta.folderId || '';
    let folderUrl = meta.folderUrl || '';

    for (let i = 0; i < valid.length; i++) {
      const m = valid[i];
      if (onProgress) onProgress(i + 1, valid.length, m.label || m.tag);
      const res = await api('uploadJobMedia', {
        soNumber: meta.soNumber,
        serviceDate: meta.serviceDate,
        folderId,
        tag: m.tag,
        fileName: m.fileName || (m.tag + (m.type === 'video' ? '.' + (m.ext || 'mp4') : '.jpg')),
        type: m.type || 'image',
        dataUrl: m.dataUrl
      }, { retries: 3 });

      if (!res.ok) {
        // Fallback compatibility: if backend is still v1 without uploadJobMedia, signal caller
        if (String(res.error || '').toLowerCase().includes('unknown action')) {
          return { ok: false, unsupported: true, results, folderId, folderUrl };
        }
        return { ok: false, error: res.error || 'Upload failed: ' + m.tag, results, folderId, folderUrl };
      }
      if (res.folderId) folderId = res.folderId;
      if (res.folderUrl) folderUrl = res.folderUrl;
      results[m.tag] = {
        tag: m.tag,
        label: m.label || m.tag,
        type: m.type || 'image',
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
    const bg = type === 'error' ? '#DC2626' : (type === 'success' ? '#059669' : (type === 'warning' ? '#D97706' : '#0F172A'));
    el.style.cssText = `background:${bg};color:#fff;padding:10px 16px;border-radius:10px;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.22);font-family:inherit;`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  /* ============================================================
   * V3.5 STOCK ROLL FORMATTER, CONFIRMABLE >=200฿ / BULK RULES & K SHOP INFO
   * ============================================================ */
  const CONFIRMABLE_STOCK_RULES = {
    // 1. อุปกรณ์หลักมูลค่า >= 200 บาท (Main Equipment >= 200 THB)
    CM40: { group: 'MAIN_200', categories: ['air', 'washer'], freeQuota: { air: 1, washer: 1 }, whUnit: 'ตัว', convFactor: 1, vanUnit: 'ตัว', step: 1, labelTh: 'เบรคเกอร์ 20A + กล่องเซต', labelEn: '20A Breaker + Box Set', labelZh: '20A 断路器及配电盒' },
    CM59: { group: 'MAIN_200', categories: ['air'], freeQuota: {}, whUnit: 'ตัว', convFactor: 1, vanUnit: 'ตัว', step: 1, labelTh: 'ลูกเซอร์กิตเบรกเกอร์ 20A', labelEn: 'Circuit Breaker MCB 20A', labelZh: '空气开关 20A' },
    CM14: { group: 'MAIN_200', categories: ['air'], freeQuota: {}, whUnit: 'กล่อง', convFactor: 1, vanUnit: 'กล่อง', step: 1, labelTh: 'ขาแขวนเหล็กคอยล์ร้อน 50 ซม.', labelEn: 'ODU Steel Bracket 50cm', labelZh: '室外机钢支架 50cm' },
    CM78: { group: 'MAIN_200', categories: ['air'], freeQuota: {}, whUnit: 'ชิ้น', convFactor: 1, vanUnit: 'ชิ้น', step: 1, labelTh: 'ขาแขวนกระเช้าติดผนัง PROTEMP 85 ซม.', labelEn: 'PROTEMP Basket Wall Bracket 85cm', labelZh: 'PROTEMP 吊篮支架 85cm' },
    CM67: { group: 'MAIN_200', categories: ['air'], freeQuota: {}, whUnit: 'ชุด', convFactor: 1, vanUnit: 'ชุด', step: 1, labelTh: 'ขาแขวนกระเช้าติดผนัง PROTEMP 100 ซม.', labelEn: 'PROTEMP Basket Wall Bracket 100cm', labelZh: 'PROTEMP 吊篮支架 100cm' },
    CM09: { group: 'MAIN_200', categories: ['air'], freeQuota: {}, whUnit: 'เส้น', convFactor: 2, vanUnit: 'm', step: 0.5, labelTh: 'รางครอบท่อน้ำยา #75 (75MD)', labelEn: 'Pipe Trunking Cover #75', labelZh: '空调装饰管槽 #75' },
    CM50: { group: 'MAIN_200', categories: ['air', 'oow'], freeQuota: {}, whUnit: 'ถัง', convFactor: 7, vanUnit: 'kg', step: 0.2, labelTh: 'น้ำยาแอร์ R32 / R410A (ถัง 7 กก.)', labelEn: 'Refrigerant R32/R410A (kg)', labelZh: 'R32 制冷剂 (kg)' },
    CM53: { group: 'MAIN_200', categories: ['air'], freeQuota: {}, whUnit: 'เครื่อง', convFactor: 1, vanUnit: 'เครื่อง', step: 1, labelTh: 'กาลักน้ำ Drain Pump (Small Hippo)', labelEn: 'Condensate Drain Pump', labelZh: '冷凝水提升排水泵' },
    CM66: { group: 'MAIN_200', categories: ['washer'], freeQuota: { washer: 1 }, whUnit: 'ตัว', convFactor: 1, vanUnit: 'ตัว', step: 1, labelTh: 'ก๊อกสนาม 1/2" (เครื่องซักผ้า)', labelEn: 'Outdoor Faucet 1/2"', labelZh: '1/2" 室外水龙头' },

    // 2. วัสดุสิ้นเปลืองเบิกเป็นม้วน / เป็นเส้น มูลค่ารวมสูง (Bulk Roll & Length Consumables)
    CM11: { group: 'BULK_ROLL', categories: ['air', 'washer'], freeQuota: { air: 8, washer: 4 }, whUnit: 'ม้วน', convFactor: 90, vanUnit: 'm', step: 0.5, labelTh: 'สายไฟ VAF 2x2.5 (ม้วน 90 ม.)', labelEn: 'VAF Cable 2x2.5 (90m Roll)', labelZh: 'VAF 电源线 2x2.5 (90米卷)' },
    CM77: { group: 'BULK_ROLL', categories: ['air', 'washer'], freeQuota: {}, whUnit: 'ม้วน', convFactor: 100, vanUnit: 'm', step: 0.5, labelTh: 'สายไฟ VAF 2x2.5 (ม้วน 100 ม.)', labelEn: 'VAF Cable 2x2.5 (100m Roll)', labelZh: 'VAF 电源线 2x2.5 (100米卷)' },
    CM12: { group: 'BULK_ROLL', categories: ['air', 'washer'], freeQuota: { air: 4, washer: 4 }, whUnit: 'ม้วน', convFactor: 100, vanUnit: 'm', step: 0.5, labelTh: 'สายดิน THW 1x1.5 เขียว (ม้วน 100 ม.)', labelEn: 'THW Ground Wire 1x1.5 Green (100m Roll)', labelZh: 'THW 接地线 1x1.5 绿 (100米卷)' },
    CM13: { group: 'BULK_ROLL', categories: ['air', 'washer'], freeQuota: {}, whUnit: 'ม้วน', convFactor: 100, vanUnit: 'm', step: 0.5, labelTh: 'สายไฟ THW 1x2.5 ดำ (ม้วน 100 ม.)', labelEn: 'THW Wire 1x2.5 Black (100m Roll)', labelZh: 'THW 电线 1x2.5 黑 (100米卷)' },
    CM08: { group: 'BULK_ROLL', categories: ['air'], freeQuota: { air: 4 }, whUnit: 'ม้วน', convFactor: 15, vanUnit: 'm', step: 0.5, labelTh: 'ท่อทองแดง 1/4" (ม้วน 15 ม.)', labelEn: 'Copper Pipe 1/4" (15m Coil)', labelZh: '铜管 1/4" (15米卷)' },
    CM07: { group: 'BULK_ROLL', categories: ['air'], freeQuota: { air: 4 }, whUnit: 'ม้วน', convFactor: 15, vanUnit: 'm', step: 0.5, labelTh: 'ท่อทองแดง 3/8" (ม้วน 15 ม.)', labelEn: 'Copper Pipe 3/8" (15m Coil)', labelZh: '铜管 3/8" (15米卷)' },
    CM06: { group: 'BULK_ROLL', categories: ['air'], freeQuota: {}, whUnit: 'ม้วน', convFactor: 15, vanUnit: 'm', step: 0.5, labelTh: 'ท่อทองแดง 1/2" (ม้วน 15 ม.)', labelEn: 'Copper Pipe 1/2" (15m Coil)', labelZh: '铜管 1/2" (15米卷)' },
    CM05: { group: 'BULK_ROLL', categories: ['air'], freeQuota: {}, whUnit: 'ม้วน', convFactor: 15, vanUnit: 'm', step: 0.5, labelTh: 'ท่อทองแดง 5/8" (ม้วน 15 ม.)', labelEn: 'Copper Pipe 5/8" (15m Coil)', labelZh: '铜管 5/8" (15米卷)' },
    CM01: { group: 'BULK_ROLL', categories: ['air'], freeQuota: { air: 4 }, whUnit: 'เส้น', convFactor: 2, vanUnit: 'm', step: 0.5, labelTh: 'อินซูเรชั่นหุ้มท่อ 3814 (เส้น 2 ม.)', labelEn: 'Pipe Insulation 3814 (2m)', labelZh: '保温管 3814 (2米)' },
    CM02: { group: 'BULK_ROLL', categories: ['air'], freeQuota: { air: 4 }, whUnit: 'เส้น', convFactor: 2, vanUnit: 'm', step: 0.5, labelTh: 'อินซูเรชั่นหุ้มท่อ 3838 (เส้น 2 ม.)', labelEn: 'Pipe Insulation 3838 (2m)', labelZh: '保温管 3838 (2米)' },
    CM03: { group: 'BULK_ROLL', categories: ['air'], freeQuota: {}, whUnit: 'เส้น', convFactor: 2, vanUnit: 'm', step: 0.5, labelTh: 'อินซูเรชั่นหุ้มท่อ 3812 (เส้น 2 ม.)', labelEn: 'Pipe Insulation 3812 (2m)', labelZh: '保温管 3812 (2米)' },
    CM04: { group: 'BULK_ROLL', categories: ['air'], freeQuota: {}, whUnit: 'เส้น', convFactor: 2, vanUnit: 'm', step: 0.5, labelTh: 'อินซูเรชั่นหุ้มท่อ 3858 (เส้น 2 ม.)', labelEn: 'Pipe Insulation 3858 (2m)', labelZh: '保温管 3858 (2米)' },
    CM10: { group: 'BULK_ROLL', categories: ['air'], freeQuota: { air: 4 }, whUnit: 'เส้น', convFactor: 4, vanUnit: 'm', step: 0.5, labelTh: 'ท่อน้ำทิ้ง PVC เทา 3/8" (เส้น 4 ม.)', labelEn: 'Gray PVC Drain Pipe 3/8" (4m)', labelZh: '灰色排水管 3/8" (4米)' },
    CM60: { group: 'BULK_ROLL', categories: ['air', 'washer'], freeQuota: { washer: 4 }, whUnit: 'เส้น', convFactor: 2, vanUnit: 'm', step: 0.5, labelTh: 'ท่อประปา/น้ำทิ้ง PVC ฟ้า 1/2" (เส้น 2 ม.)', labelEn: 'Blue PVC Pipe 1/2" (2m)', labelZh: '蓝色 PVC 管 1/2" (2米)' },
    CM49: { group: 'BULK_ROLL', categories: ['air', 'washer'], freeQuota: {}, whUnit: 'เส้น', convFactor: 2, vanUnit: 'm', step: 0.5, labelTh: 'รางครอบสายไฟพลาสติก T4 (เส้น 2 ม.)', labelEn: 'Cable Trunking T4 (2m)', labelZh: '塑料线槽 T4 (2米)' }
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
    CONFIRMABLE_STOCK_RULES, getSeedConsumMap, formatRollBalance, getKShopDisplay,
    isLiveMode: () => Boolean(getApiUrl()),
    round2, fmtMoney, fmtPhone, todayStr, formatDateDMY, nowIso, esc, thaiBahtText,
    createSignaturePad, compressImageFile, exportCsv, toast
  };
})(window);
