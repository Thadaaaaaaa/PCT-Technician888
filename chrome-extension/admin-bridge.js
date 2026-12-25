/**
 * PCT Back Office -> Chrome Extension Direct Bridge
 * Automatically receives the 1 active case clicked in admin.html and saves it
 * into chrome.storage.local + notifies all open Feishu tabs immediately.
 */
(function () {
  'use strict';
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.type !== 'PCT_PUSH_CASE_TO_EXT') return;
    if (!ev.data.packet) return;
    chrome.runtime.sendMessage({ type: 'PCT_SAVE_ACTIVE_CASE', packet: ev.data.packet }, (resp) => {
      window.postMessage({
        type: 'PCT_PUSH_CASE_ACK',
        ok: Boolean(resp && resp.ok),
        soNumber: ev.data.packet.soNumber || ''
      }, '*');
    });
  });
})();
