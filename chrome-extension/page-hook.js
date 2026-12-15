/**
 * PCT -> Feishu Auto-Uploader (MAIN World File-Picker Interceptor)
 * Intercepts Feishu's <input type="file">.click() and window.showOpenFilePicker()
 * ONLY when armed by the PCT floating panel, injecting the exact PCT photo/video
 * File objects straight into Feishu WITHOUT popping up the Windows file dialog!
 */
(function () {
  'use strict';

  let armedPayload = null; // { colIndex, colName, files: [{ name, mimeType, base64 }] }

  function base64ToFile(item) {
    const bin = atob(item.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], item.name || 'image.jpg', {
      type: item.mimeType || 'image/jpeg',
      lastModified: Date.now()
    });
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data) return;
    if (ev.data.type === 'PCT_ARM_UPLOAD') {
      armedPayload = ev.data.payload || null;
      window.postMessage({ type: 'PCT_ARM_ACK', armed: Boolean(armedPayload), colIndex: armedPayload ? armedPayload.colIndex : -1 }, '*');
    } else if (ev.data.type === 'PCT_DISARM_UPLOAD') {
      armedPayload = null;
      window.postMessage({ type: 'PCT_ARM_ACK', armed: false, colIndex: -1 }, '*');
    }
  });

  // Hook 1: Standard <input type="file">.click() used by Feishu Sheets
  const origClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this && this.type === 'file' && armedPayload && armedPayload.files && armedPayload.files.length > 0) {
      const payload = armedPayload;
      armedPayload = null; // consume once
      try {
        const dt = new DataTransfer();
        const maxFiles = this.multiple ? payload.files.length : 1;
        for (let i = 0; i < maxFiles; i++) {
          dt.items.add(base64ToFile(payload.files[i]));
        }
        this.files = dt.files;
        this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        window.postMessage({
          type: 'PCT_UPLOAD_INJECTED',
          colIndex: payload.colIndex,
          colName: payload.colName,
          count: maxFiles,
          totalAvailable: payload.files.length,
          inputMultiple: Boolean(this.multiple)
        }, '*');
        return; // Prevent Windows file picker from opening!
      } catch (err) {
        window.postMessage({ type: 'PCT_UPLOAD_ERROR', error: String(err) }, '*');
      }
    }
    return origClick.apply(this, arguments);
  };

  // Hook 2: Modern File System Access API (window.showOpenFilePicker) just in case Feishu uses it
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
            kind: 'file',
            name: f.name,
            getFile: async () => f,
            isSameEntry: async () => false,
            queryPermission: async () => 'granted',
            requestPermission: async () => 'granted'
          };
        });
        window.postMessage({
          type: 'PCT_UPLOAD_INJECTED',
          colIndex: payload.colIndex,
          colName: payload.colName,
          count: list.length,
          totalAvailable: payload.files.length,
          inputMultiple: allowMulti
        }, '*');
        return list;
      }
      return origPicker(opts);
    };
  }
})();
