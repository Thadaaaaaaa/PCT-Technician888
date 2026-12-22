/**
 * PCT -> Feishu Auto-Uploader v2.0 (MAIN World Interceptor — all_frames: true)
 * Fixes:
 *   - Cross-iframe postMessage tagged with pctSource: 'PCT_HOOK' so top window always receives events
 *   - Forwards armed state to dynamically mounted child iframes via MutationObserver
 *   - Checks inputEl.accept so .mp4 videos are never injected into image-only pickers by mistake
 */
(function () {
  'use strict';
  if (window.__PCT_PAGE_HOOK_INSTALLED__) return;
  window.__PCT_PAGE_HOOK_INSTALLED__ = true;

  let armedPayload = null;

  function base64ToFile(item) {
    const bin = atob(item.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], item.name || 'image.jpg', {
      type: item.mimeType || 'image/jpeg',
      lastModified: Date.now()
    });
  }

  function notifyTop(msg) {
    const tagged = Object.assign({ pctSource: 'PCT_HOOK' }, msg);
    try { window.top.postMessage(tagged, '*'); } catch (_) { window.postMessage(tagged, '*'); }
  }

  function forwardToChildIframes(msg) {
    document.querySelectorAll('iframe').forEach(fr => {
      try { fr.contentWindow && fr.contentWindow.postMessage(msg, '*'); } catch (_) {}
    });
  }

  function isAcceptCompatible(inputEl, firstItem) {
    const acc = String((inputEl && inputEl.accept) || '').trim().toLowerCase();
    if (!acc || acc === '*/*') return true;
    const mime = String((firstItem && firstItem.mimeType) || '').toLowerCase();
    if (mime.startsWith('video/') && acc.includes('image/') && !acc.includes('video/') && !acc.includes('.mp4')) {
      return false;
    }
    return true;
  }

  function injectIntoFileInput(inputEl) {
    if (!inputEl || inputEl.type !== 'file' || !armedPayload || !armedPayload.files || !armedPayload.files.length) {
      return false;
    }
    if (!isAcceptCompatible(inputEl, armedPayload.files[0])) {
      notifyTop({
        type: 'PCT_UPLOAD_ERROR',
        error: 'ไฟล์นี้เป็นวิดีโอ (.mp4) กรุณากดเมนูแนบไฟล์ (Attachment) แทนแทรกรูปภาพ'
      });
      return false;
    }
    const payload = armedPayload;
    armedPayload = null;
    try {
      const dt = new DataTransfer();
      const maxFiles = inputEl.multiple ? payload.files.length : 1;
      for (let i = 0; i < maxFiles; i++) {
        dt.items.add(base64ToFile(payload.files[i]));
      }
      inputEl.files = dt.files;
      inputEl.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      inputEl.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
      notifyTop({
        type: 'PCT_UPLOAD_INJECTED',
        colIndex: payload.colIndex,
        colName: payload.colName,
        count: maxFiles
      });
      return true;
    } catch (err) {
      notifyTop({ type: 'PCT_UPLOAD_ERROR', error: String(err) });
      return false;
    }
  }

  window.addEventListener('message', (ev) => {
    if (!ev.data) return;
    if (ev.data.type === 'PCT_ARM_UPLOAD') {
      armedPayload = ev.data.payload || null;
      forwardToChildIframes(ev.data);
    } else if (ev.data.type === 'PCT_DISARM_UPLOAD') {
      armedPayload = null;
      forwardToChildIframes(ev.data);
    }
  });

  // Forward armed payload whenever Feishu mounts a new iframe dynamically
  try {
    const mo = new MutationObserver((muts) => {
      if (!armedPayload) return;
      muts.forEach(m => {
        m.addedNodes.forEach(n => {
          if (n && n.tagName === 'IFRAME') {
            try { n.contentWindow && n.contentWindow.postMessage({ type: 'PCT_ARM_UPLOAD', payload: armedPayload }, '*'); } catch (_) {}
          }
        });
      });
    });
    if (document.documentElement) mo.observe(document.documentElement, { childList: true, subtree: true });
  } catch (_) {}

  const origClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this && this.type === 'file' && armedPayload) {
      if (injectIntoFileInput(this)) return;
    }
    return origClick.apply(this, arguments);
  };

  window.addEventListener('click', (e) => {
    if (!armedPayload) return;
    const t = e.target;
    if (!t) return;
    let fileInput = null;
    if (t.tagName === 'INPUT' && t.type === 'file') {
      fileInput = t;
    } else if (t.closest) {
      const lbl = t.closest('label');
      if (lbl) {
        if (lbl.htmlFor) {
          const el = document.getElementById(lbl.htmlFor);
          if (el && el.tagName === 'INPUT' && el.type === 'file') fileInput = el;
        }
        if (!fileInput) fileInput = lbl.querySelector('input[type="file"]');
      }
    }
    if (fileInput) {
      e.preventDefault();
      e.stopPropagation();
      injectIntoFileInput(fileInput);
    }
  }, true);

  if (typeof window.showOpenFilePicker === 'function') {
    const origPicker = window.showOpenFilePicker.bind(window);
    window.showOpenFilePicker = async function (opts) {
      if (armedPayload && armedPayload.files && armedPayload.files.length > 0) {
        const payload = armedPayload;
        armedPayload = null;
        const allowMulti = Boolean(opts && opts.multiple);
        const list = (allowMulti ? payload.files : payload.files.slice(0, 1)).map(item => {
          const f = base64ToFile(item);
          return {
            kind: 'file', name: f.name,
            getFile: async () => f,
            isSameEntry: async () => false,
            queryPermission: async () => 'granted',
            requestPermission: async () => 'granted'
          };
        });
        notifyTop({ type: 'PCT_UPLOAD_INJECTED', colIndex: payload.colIndex, colName: payload.colName, count: list.length });
        return list;
      }
      return origPicker(opts);
    };
  }
})();
