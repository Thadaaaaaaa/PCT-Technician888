/**
 * PCT -> Feishu Auto-Uploader v1.1 (Background Service Worker)
 * - Clicking the extension icon in Chrome toolbar ALWAYS opens/toggles the panel
 *   (auto-injecting scripts into already-open Feishu tabs without needing refresh!)
 * - Handles all PCT API & Drive media requests cleanly without Feishu CSP issues.
 */
const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbz3NNqb8zRf_3xv-7ulNCYhPNufI-Ju_g96s6y-GiTJI0e7Vui3X1InccYWxbXaREje/exec';

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'PCT_TOGGLE_PANEL' });
  } catch (_) {
    // Tab was opened before extension install or script not injected yet -> inject now!
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: ['page-hook.js'],
        world: 'MAIN'
      });
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      });
    } catch (err) {
      console.error('PCT inject failed:', err);
    }
  }
});

async function getConfig() {
  const data = await chrome.storage.local.get(['pctApiUrl', 'pctSession']);
  return {
    apiUrl: data.pctApiUrl || DEFAULT_API_URL,
    session: data.pctSession || null
  };
}

async function pctApi(action, payload = {}) {
  const cfg = await getConfig();
  const resp = await fetch(cfg.apiUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action,
      token: cfg.session ? cfg.session.token : '',
      payload
    })
  });
  const text = await resp.text();
  try {
    return JSON.parse(text);
  } catch (e) {
    return { ok: false, error: 'ไม่สามารถอ่านข้อมูลจากระบบ PCT ได้' };
  }
}

function extractDriveFileId(url) {
  const s = String(url || '');
  const m = s.match(/\/d\/([a-zA-Z0-9_-]+)/) || s.match(/[?&](?:id|fileId)=([a-zA-Z0-9_-]+)/);
  return m ? m[1] : '';
}

function arrayBufferToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

async function fetchMediaFile(url, fallbackName) {
  const rawUrl = String(url || '').trim();
  const fid = extractDriveFileId(rawUrl);

  // 1. If URL is our GAS feishuMedia proxy (returns JSON { ok, mimeType, base64, name }), parse JSON directly!
  if (rawUrl.includes('action=feishuMedia') || rawUrl.includes('action=feishuPng')) {
    try {
      const resp = await fetch(rawUrl, { redirect: 'follow' });
      if (resp.ok) {
        const ct = String(resp.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('json') || ct.includes('text/plain')) {
          const j = JSON.parse(await resp.text());
          if (j && j.ok && j.base64) {
            const mime = j.mimeType || 'image/png';
            const ext = mime.includes('png') ? 'png' : (mime.includes('video') || mime.includes('mp4') ? 'mp4' : 'jpg');
            const baseName = fallbackName || j.name || ('media_' + (fid || Date.now()));
            const name = /\.[a-z0-9]{2,4}$/i.test(baseName) ? baseName : (baseName + '.' + ext);
            return { ok: true, name, mimeType: mime, base64: j.base64 };
          }
        }
      }
    } catch (_) {}
  }

  // 2. Fallback: authenticated pctApi fetchDriveFileBase64 if session exists
  if (fid) {
    try {
      const res = await pctApi('fetchDriveFileBase64', { fileId: fid });
      if (res && res.ok && res.base64) {
        const mime = res.mimeType || 'image/jpeg';
        const ext = mime.includes('png') ? 'png' : (mime.includes('mp4') || mime.includes('video') ? 'mp4' : 'jpg');
        const baseName = fallbackName || res.name || ('media_' + fid);
        const name = /\.[a-z0-9]{2,4}$/i.test(baseName) ? baseName : (baseName + '.' + ext);
        return { ok: true, name, mimeType: mime, base64: res.base64 };
      }
    } catch (_) {}
  }

  // 3. Fallback: direct public lh3 image URL (never raw script.google.com JSON!)
  const targetUrl = fid ? ('https://lh3.googleusercontent.com/d/' + fid) : rawUrl;
  const resp = await fetch(targetUrl, { redirect: 'follow' });
  if (!resp.ok) return { ok: false, error: 'HTTP ' + resp.status };
  const mime = String(resp.headers.get('content-type') || 'image/jpeg').toLowerCase();
  if (mime.includes('json') || mime.includes('text/html')) {
    return { ok: false, error: 'Non-media response (' + mime + ')' };
  }
  const buf = await resp.arrayBuffer();
  const ext = mime.includes('png') ? 'png' : (mime.includes('mp4') ? 'mp4' : 'jpg');
  const baseName = fallbackName || ('media_' + Date.now());
  const name = /\.[a-z0-9]{2,4}$/i.test(baseName) ? baseName : (baseName + '.' + ext);
  return { ok: true, name, mimeType: mime, base64: arrayBufferToBase64(buf) };
}

const attachedTabs = new Set();
if (chrome.debugger && chrome.debugger.onDetach) {
  chrome.debugger.onDetach.addListener((source) => {
    if (source && source.tabId) attachedTabs.delete(source.tabId);
  });
}

async function ensureDebugger(tabId) {
  if (attachedTabs.has(tabId)) return;
  await chrome.debugger.attach({ tabId }, '1.3');
  attachedTabs.add(tabId);
}

async function detachDebugger(tabId) {
  if (!attachedTabs.has(tabId)) return;
  try { await chrome.debugger.detach({ tabId }); } catch (_) {}
  attachedTabs.delete(tabId);
}

async function cdpPressKey(tabId, key) {
  await ensureDebugger(tabId);
  const target = { tabId };
  if (key === 'Paste') {
    await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key: 'v',
      code: 'KeyV',
      windowsVirtualKeyCode: 86,
      nativeVirtualKeyCode: 86,
      modifiers: 2,
      commands: ['paste']
    });
    await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'v',
      code: 'KeyV',
      windowsVirtualKeyCode: 86,
      nativeVirtualKeyCode: 86,
      modifiers: 2
    });
    return { ok: true };
  }
  if (key === 'ArrowRight') {
    await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key: 'ArrowRight',
      code: 'ArrowRight',
      windowsVirtualKeyCode: 39,
      nativeVirtualKeyCode: 39
    });
    await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'ArrowRight',
      code: 'ArrowRight',
      windowsVirtualKeyCode: 39,
      nativeVirtualKeyCode: 39
    });
    return { ok: true };
  }
  if (key === 'Escape') {
    await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key: 'Escape',
      code: 'Escape',
      windowsVirtualKeyCode: 27,
      nativeVirtualKeyCode: 27
    });
    await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Escape',
      code: 'Escape',
      windowsVirtualKeyCode: 27,
      nativeVirtualKeyCode: 27
    });
    return { ok: true };
  }
  if (key === 'Tab') {
    await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key: 'Tab',
      code: 'Tab',
      windowsVirtualKeyCode: 9,
      nativeVirtualKeyCode: 9
    });
    await chrome.debugger.sendCommand(target, 'Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Tab',
      code: 'Tab',
      windowsVirtualKeyCode: 9,
      nativeVirtualKeyCode: 9
    });
    return { ok: true };
  }
  return { ok: false, error: 'Unsupported key: ' + key };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === 'PCT_GET_STATE') {
        const cfg = await getConfig();
        sendResponse({ ok: true, apiUrl: cfg.apiUrl, session: cfg.session });
        return;
      }
      if (msg.type === 'PCT_LOGIN') {
        const res = await pctApi('login', { userId: msg.userId, pin: msg.pin });
        if (res.ok && res.session) {
          await chrome.storage.local.set({ pctSession: res.session });
        }
        sendResponse(res);
        return;
      }
      if (msg.type === 'PCT_LOGOUT') {
        await chrome.storage.local.remove('pctSession');
        sendResponse({ ok: true });
        return;
      }
      if (msg.type === 'PCT_GET_JOBS') {
        const res = await pctApi('getMyJobs', {});
        sendResponse(res);
        return;
      }
      if (msg.type === 'PCT_FETCH_MEDIA') {
        const res = await fetchMediaFile(msg.url, msg.fileName);
        sendResponse(res);
        return;
      }
      if (msg.type === 'PCT_CDP_PRESS_KEY') {
        const tabId = sender && sender.tab ? sender.tab.id : null;
        if (!tabId) { sendResponse({ ok: false, error: 'No active tab' }); return; }
        const res = await cdpPressKey(tabId, msg.key);
        sendResponse(res);
        return;
      }
      if (msg.type === 'PCT_SAVE_ACTIVE_CASE') {
        await chrome.storage.local.set({ pctActiveCase: msg.packet || null });
        const tabs = await chrome.tabs.query({
          url: ['https://*.feishu.cn/*', 'https://*.larkoffice.com/*', 'https://*.larksuite.com/*']
        });
        for (const t of tabs) {
          if (t && t.id) {
            chrome.tabs.sendMessage(t.id, { type: 'PCT_ACTIVE_CASE_UPDATED', packet: msg.packet }).catch(() => {});
          }
        }
        sendResponse({ ok: true });
        return;
      }
      if (msg.type === 'PCT_GET_ACTIVE_CASE') {
        const data = await chrome.storage.local.get(['pctActiveCase']);
        sendResponse({ ok: true, packet: data.pctActiveCase || null });
        return;
      }
      if (msg.type === 'PCT_CLEAR_ACTIVE_CASE') {
        await chrome.storage.local.remove('pctActiveCase');
        sendResponse({ ok: true });
        return;
      }
      if (msg.type === 'PCT_CDP_DETACH') {
        const tabId = sender && sender.tab ? sender.tab.id : null;
        if (tabId) await detachDebugger(tabId);
        sendResponse({ ok: true });
        return;
      }
      sendResponse({ ok: false, error: 'Unknown message' });
    } catch (err) {
      sendResponse({ ok: false, error: String(err && err.message ? err.message : err) });
    }
  })();
  return true;
});
