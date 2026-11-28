// Mobile (Capacitor) implementation of window.squawk — the same interface Electron's
// preload provides on desktop. On desktop window.squawk already exists and this file
// does nothing.
//
// Storage: IndexedDB inside the app's private data (other apps can't read it).
// AI calls: providers.js runs in the page; Capacitor's native HTTP (enabled in
// capacitor.config.json) carries the requests, so provider CORS rules don't apply.
(function () {
  if (window.squawk) return;

  const DB_NAME = 'squawk-ai';
  const STORE = 'kv';
  let dbPromise;

  function db() {
    dbPromise ||= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function get(key) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const req = d.transaction(STORE).objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function put(key, value) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Storage write was aborted (the phone may be out of space).'));
    });
  }

  const wrap = (fn) => async (...args) => {
    try { return { ok: true, value: await fn(...args) }; } catch (err) { return { ok: false, error: err.message || String(err) }; }
  };

  const keyFor = async (id) => ((await get('keys')) || {})[id] || '';
  // Capacitor exposes the WebView's own fetch here; use it for files bundled with the app.
  const localFetch = (url) => (window.CapacitorWebFetch || window.fetch)(url);

  // Ask the OS not to evict our data under storage pressure.
  navigator.storage?.persist?.();

  window.squawk = {
    mobile: true,
    loadData: wrap(async () => (await get('data')) ?? null),
    saveData: wrap(async (data) => {
      if (!data || typeof data !== 'object' || !Array.isArray(data.worlds)) throw new Error('Refusing to save invalid data.');
      await put('data', data);
      return true;
    }),
    setKey: wrap(async (id, key) => {
      const keys = (await get('keys')) || {};
      const k = String(key || '').trim();
      if (k) keys[String(id)] = k; else delete keys[String(id)];
      await put('keys', keys);
    }),
    keyStatus: wrap(async (ids) => {
      const keys = (await get('keys')) || {};
      return Object.fromEntries((ids || []).map((id) => [id, Boolean(keys[id])]));
    }),
    chat: wrap(async ({ provider, messages, temperature }) =>
      window.SquawkProviders.chat(provider, await keyFor(provider?.id), messages, temperature)),
    listModels: wrap(async (provider) => window.SquawkProviders.listModels(provider, await keyFor(provider?.id))),
    listAvatars: wrap(async () => (await localFetch('../assets/avatars/credits.json')).json()),
    // Export into Download/ (or Download/<folder>/) through the app's FileSaver plugin.
    // The Android WebView silently ignores browser-style downloads, so the app never uses them;
    // they're only for testing in a plain browser. Resolves to the path shown to the user.
    saveFile: wrap(async (name, text, { folder = '' } = {}) => {
      const saver = window.squawk.nativePlugin('FileSaver');
      if (saver) {
        try {
          return (await saver.saveToDownloads({ folder, name, text })).path;
        } catch (err) {
          if (err?.code === 'UNAVAILABLE') throw new Error('Exporting files needs Android 10 or newer.');
          throw err;
        }
      }
      if (window.Capacitor?.isNativePlatform?.()) throw new Error('Exporting is not available in this build.');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return `Download/${name}`;
    }),
    // Native plugins (only inside the Android app). Capacitor's core script registers them.
    nativePlugin: (name) => {
      if (!window.Capacitor?.isNativePlatform?.() || !window.capacitorExports) return null;
      return (plugins[name] ||= window.capacitorExports.registerPlugin(name));
    },
  };
  const plugins = {};

  // Android back button: close whatever is on top, then step back through the app.
  document.addEventListener('DOMContentLoaded', () => {
    const App = window.squawk.nativePlugin('App');
    if (!App) return;
    App.addListener('backButton', () => {
      if (document.querySelector('.popover')) return closePopover();
      if (document.querySelector('#modal-root').firstChild) return closeModal();
      if (document.body.classList.contains('drawer-open')) return document.body.classList.remove('drawer-open');
      const r = S.route;
      if (r.screen === 'world') {
        if (S.stack.length) return ACTIONS.back();
        if (r.view !== 'home') return navTop('home');
        return go({ screen: 'menu', tab: 'worlds' });
      }
      if (r.screen !== 'menu') return ACTIONS['editor-cancel']();
      if ((r.tab || 'worlds') !== 'worlds') return go({ screen: 'menu', tab: 'worlds' });
      App.exitApp();
    });
  });
})();
