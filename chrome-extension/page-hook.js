/**
 * PCT -> Feishu Auto-Uploader v1.1 (MAIN World Interceptor — all_frames: true)
 * Catches ALL 3 ways Feishu triggers file uploads:
 *   1. input.click()
 *   2. Direct user click on <input type="file"> or <label> wrapping it
 *   3. window.showOpenFilePicker()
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
    try { window.top.postMessage(msg, '*'); } catch (_) { window.postMessage(msg, '*'); }
  }

  function injectIntoFileInput(inputEl) {
    if (!inputEl || inputEl.type !== 'file' || !armedPayload || !armedPayload.files || !armedPayload.files.length) {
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
      // Forward to any child iframes too
      document.querySelectorAll('iframe').forEach(fr => {
        try { fr.contentWindow && fr.contentWindow.postMessage(ev.data, '*'); } catch (_) {}
      });
    } else if (ev.data.type === 'PCT_DISARM_UPLOAD') {
      armedPayload = null;
      document.querySelectorAll('iframe').forEach(fr => {
        try { fr.contentWindow && fr.contentWindow.postMessage(ev.data, '*'); } catch (_) {}
      });
    }
  });

  // Hook 1: Programmatic input.click()
  const origClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this && this.type === 'file' && armedPayload) {
      if (injectIntoFileInput(this)) return;
    }
    return origClick.apply(this, arguments);
  };

  // Hook 2: Direct click on <input type="file"> or <label> wrapping/targeting it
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

  // Hook 3: File System Access API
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
