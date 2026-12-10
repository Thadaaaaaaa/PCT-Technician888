/**
 * PCT v1 — Shared Production API Client (100% Live Google Apps Script + Utilities)
 */
(function (global) {
  'use strict';

  const STORAGE_API_URL = 'pct.v1.apiUrl';
  const STORAGE_SESSION = 'pct.v1.session';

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
   * LIVE-ONLY API DISPATCHER (NO DEMO MODE)
   * ============================================================ */
  async function api(action, payload = {}) {
    const url = getApiUrl();
    if (!url) {
      return {
        ok: false,
        error: 'ยังไม่ได้ตั้งค่าลิงก์ Google Apps Script (/exec) กรุณากดปุ่ม "⚙️ ตั้งค่าลิงก์ Google Script" ก่อนเข้าใช้งาน'
      };
    }
    const sess = getSession();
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
   * SIGNATURE PAD + IMAGE COMPRESSION + CSV EXPORT + TOAST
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
      clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); hasDrawn = false; },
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
