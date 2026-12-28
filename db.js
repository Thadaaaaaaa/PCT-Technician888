/**
 * PCT v2 — IndexedDB Local-First Storage & Offline Sync Queue
 * Supports unlimited drafts (including images/signatures/videos) grouped by date
 * and resilient offline sync with exponential backoff + jitter for 50+ concurrent users.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'PCT_Technician_v2';
  const DB_VERSION = 1;
  const STORE_DRAFTS = 'drafts';
  const STORE_QUEUE = 'syncQueue';
  const STORE_CACHE = 'cache';

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        return reject(new Error('IndexedDB not supported'));
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          const ds = db.createObjectStore(STORE_DRAFTS, { keyPath: 'draftId' });
          ds.createIndex('serviceDate', 'serviceDate', { unique: false });
          ds.createIndex('soNumber', 'soNumber', { unique: false });
          ds.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          const qs = db.createObjectStore(STORE_QUEUE, { keyPath: 'queueId' });
          qs.createIndex('status', 'status', { unique: false });
          qs.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function txOp(storeName, mode, fn) {
    return openDb().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let result;
      try {
        result = fn(store);
      } catch (err) {
        reject(err);
        return;
      }
      if (result && typeof result.onsuccess !== 'undefined') {
        result.onsuccess = () => resolve(result.result);
        result.onerror = () => reject(result.error);
      } else {
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error);
      }
    }));
  }

  /* ---- DRAFTS (Auto-Save & Pre-Install Cases) ---- */
  async function saveDraft(draft) {
    if (!draft || !draft.draftId) return null;
    const rec = Object.assign({}, draft, {
      updatedAt: global.PCT && global.PCT.nowIso ? global.PCT.nowIso() : new Date().toISOString(),
      serviceDate: (global.PCT && global.PCT.toBangkokDateStr)
        ? (global.PCT.toBangkokDateStr(draft.serviceDate) || global.PCT.todayStr())
        : (draft.serviceDate || new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10))
    });
    try {
      await txOp(STORE_DRAFTS, 'readwrite', s => s.put(rec));
      return rec;
    } catch (e) {
      // Fallback to localStorage without heavy video if IDB unavailable
      try {
        const slim = Object.assign({}, rec, { cleaningVideo: null });
        localStorage.setItem('pct.v2.fallbackDraft', JSON.stringify(slim));
      } catch (_) {}
      return rec;
    }
  }

  async function getDraft(draftId) {
    try {
      return await txOp(STORE_DRAFTS, 'readonly', s => s.get(draftId));
    } catch (e) {
      return null;
    }
  }

  async function listDrafts() {
    try {
      const all = await txOp(STORE_DRAFTS, 'readonly', s => s.getAll());
      return (all || []).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    } catch (e) {
      return [];
    }
  }

  async function deleteDraft(draftId) {
    try {
      await txOp(STORE_DRAFTS, 'readwrite', s => s.delete(draftId));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---- OFFLINE SYNC QUEUE ---- */
  async function enqueueSync(item) {
    const rec = {
      queueId: item.queueId || ('Q-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7)),
      type: item.type, // 'SUBMIT_JOB' | 'PRE_SAVE_DRAFT' | 'PRIVATE_FEEDBACK'
      soNumber: item.soNumber || '',
      serviceDate: item.serviceDate || '',
      payload: item.payload,
      mediaList: item.mediaList || [],
      uploadedMedia: item.uploadedMedia || {},
      status: 'PENDING', // 'PENDING' | 'SYNCING' | 'FAILED'
      retries: 0,
      lastError: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    await txOp(STORE_QUEUE, 'readwrite', s => s.put(rec));
    return rec;
  }

  async function updateQueueItem(rec) {
    rec.updatedAt = new Date().toISOString();
    await txOp(STORE_QUEUE, 'readwrite', s => s.put(rec));
    return rec;
  }

  async function removeQueueItem(queueId) {
    await txOp(STORE_QUEUE, 'readwrite', s => s.delete(queueId));
  }

  async function listQueue() {
    try {
      const all = await txOp(STORE_QUEUE, 'readonly', s => s.getAll());
      return (all || []).sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    } catch (e) {
      return [];
    }
  }

  /* ---- STATIC CACHE ---- */
  async function setCache(key, value) {
    try {
      await txOp(STORE_CACHE, 'readwrite', s => s.put({ key, value, savedAt: Date.now() }));
    } catch (_) {}
  }

  async function getCache(key, maxAgeMs) {
    try {
      const row = await txOp(STORE_CACHE, 'readonly', s => s.get(key));
      if (!row) return null;
      if (maxAgeMs && (Date.now() - row.savedAt > maxAgeMs)) return null;
      return row.value;
    } catch (_) {
      return null;
    }
  }

  global.PCT_DB = {
    saveDraft, getDraft, listDrafts, deleteDraft,
    enqueueSync, updateQueueItem, removeQueueItem, listQueue,
    setCache, getCache
  };
})(window);
