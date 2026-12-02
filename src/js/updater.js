// In-app updates. Both apps check the public releases repository.
// Android: downloads the APK and hands it to Android's installer.
// PC: an installed copy downloads and installs the update itself (electron-updater in main.js);
// a portable or unpacked copy offers the installer download instead.
// In a plain browser neither exists, so this does nothing.

const Updater = (() => {
  const REPO = 'cervine-ai/squawk-ai-releases';
  const CHECK_EVERY = 12 * 3600e3;
  const st = { checking: false, latest: null, needsPermission: false, downloading: false, percent: 0, opened: false, ready: false, error: '', version: '' };

  const installer = () => window.squawk.nativePlugin?.('ApkInstaller') || null;
  const desktop = () => (!window.squawk.mobile && window.squawk.update) || null;
  const enabled = () => Boolean(installer() || desktop());
  const current = () => window.SQUAWK_VERSION || st.version || CHANGELOG[0].v;
  const parts = (v) => String(v).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  function isNewer(a, b) {
    const x = parts(a), y = parts(b);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  }

  async function fetchLatest() {
    if (desktop()) {
      const r = await desktop().check();
      if (!r.ok) throw new Error(r.error);
      st.version = r.value.current;
      return r.value;
    }
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (res.status === 404) return null; // nothing published yet
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    const j = await res.json();
    const apk = (j.assets || []).find((a) => /\.apk$/i.test(a.name));
    if (!apk) return null;
    return { version: String(j.tag_name || '').replace(/^v/i, ''), notes: String(j.body || '').slice(0, 3000), url: apk.browser_download_url, size: apk.size || 0 };
  }

  async function check({ manual = false } = {}) {
    if (!enabled() || st.checking) return;
    st.checking = true;
    redrawRow();
    try {
      const latest = await fetchLatest();
      localStorage.setItem('squawk.update.lastCheck', String(Date.now()));
      st.latest = latest && isNewer(latest.version, current()) ? latest : null;
      if (st.latest && (manual || localStorage.getItem('squawk.update.skip') !== st.latest.version)) showDialog();
      else if (manual && !st.latest) toast(`You're on the latest version (${current()}).`, 'ok');
    } catch (err) {
      if (manual) toast("Couldn't check for updates: " + err.message, 'error');
    } finally {
      st.checking = false;
      redrawRow();
    }
  }

  function autoCheck() {
    if (!enabled()) return;
    const last = Number(localStorage.getItem('squawk.update.lastCheck')) || 0;
    if (Date.now() - last > CHECK_EVERY) check();
  }

  // ---------- dialog ----------

  function dialogHTML() {
    const u = st.latest;
    const mb = u.size ? ` · ${(u.size / 1048576).toFixed(1)} MB` : '';
    let body, buttons;
    if (st.ready) {
      body = `<p>Version <b>${esc(u.version)}</b> is downloaded. Restart Squawk AI to finish updating. Your worlds and settings are kept.</p>`;
      buttons = `<span class="grow"></span><button class="btn ghost" data-act="modal-close">Later</button><button class="btn primary" data-act="update-restart">Restart now</button>`;
    } else if (st.opened) {
      body = `<p>Android's installer is open. Tap <b>Update</b> there to finish. Squawk AI restarts on the new version and keeps all your worlds.</p>`;
      buttons = `<button class="btn primary" data-act="modal-close">Done</button>`;
    } else if (st.downloading) {
      body = `<p>Downloading version ${esc(u.version)}…</p><div class="update-bar"><i style="width:${st.percent}%"></i></div><p class="muted update-pct">${st.percent}%</p>`;
      buttons = '';
    } else if (st.needsPermission) {
      body = `<p>Android needs your OK once: allow <b>Squawk AI</b> to install apps, then come back and tap <b>Update now</b>.</p>
        <ol class="update-steps"><li>Tap <b>Open settings</b></li><li>Turn on <b>Allow from this source</b></li><li>Come back here</li></ol>`;
      buttons = `<button class="btn ghost" data-act="update-settings">Open settings</button><button class="btn primary" data-act="update-now">Update now</button>`;
    } else {
      body = `<p>Version <b>${esc(u.version)}</b> is ready (you have ${esc(current())})${mb}.</p>
        ${u.notes.trim() ? `<div class="update-notes">${esc(u.notes.trim())}</div>` : ''}
        ${st.error ? `<p class="err-text">${esc(st.error)}</p>` : ''}`;
      const manual = desktop() && !u.auto;
      if (manual) body += `<p class="muted">This copy of Squawk AI wasn't installed with the installer, so it can't update itself. Download and run the installer once; after that, updates install themselves.</p>`;
      buttons = `<button class="btn ghost sm" data-act="update-skip">Skip this version</button><span class="grow"></span>
        <button class="btn ghost" data-act="modal-close">Later</button>${manual
          ? `<button class="btn primary" data-act="update-open">Download installer</button>`
          : `<button class="btn primary" data-act="update-now">Update now</button>`}`;
    }
    return `
      <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>${st.opened || st.ready ? 'Almost done' : 'Update available'}</h2></div>
      <div class="modal-body update-body">${body}</div>
      ${buttons ? `<div class="modal-foot">${buttons}</div>` : ''}`;
  }

  function showDialog() {
    if (!st.latest) return;
    st.opened = false;
    st.needsPermission = false;
    st.error = '';
    const modal = $('#modal-root .modal.update-modal');
    if (modal) { modal.innerHTML = dialogHTML(); return; }
    openModal(dialogHTML());
    $('#modal-root .modal').classList.add('update-modal');
  }

  function redrawDialog() {
    const modal = $('#modal-root .modal.update-modal');
    if (modal) modal.innerHTML = dialogHTML();
  }

  // PC: download in the background (main.js reports progress), then offer a restart.
  async function installDesktop() {
    if (st.downloading) return;
    st.error = '';
    st.downloading = true;
    st.percent = 0;
    redrawDialog();
    const r = await desktop().download();
    st.downloading = false;
    if (r.ok) st.ready = true; else st.error = r.error;
    redrawDialog();
    redrawRow();
  }

  function onProgress(percent) {
    st.percent = percent;
    const bar = $('.update-bar i'), pct = $('.update-pct');
    if (bar) bar.style.width = st.percent + '%';
    if (pct) pct.textContent = st.percent + '%';
  }

  async function install() {
    if (desktop()) return installDesktop();
    const inst = installer();
    if (!inst || !st.latest || st.downloading) return;
    st.error = '';
    try {
      const { allowed } = await inst.canInstall();
      if (!allowed) { st.needsPermission = true; redrawDialog(); return; }
    } catch (err) { st.error = err.message; redrawDialog(); return; }
    st.needsPermission = false;
    st.downloading = true;
    st.percent = 0;
    redrawDialog();
    const sub = await inst.addListener('progress', (e) => onProgress(e.percent));
    try {
      await inst.downloadAndInstall({ url: st.latest.url });
      st.opened = true;
    } catch (err) {
      st.error = err.message || String(err);
    } finally {
      st.downloading = false;
      sub?.remove?.();
      redrawDialog();
    }
  }

  ACTIONS['update-now'] = () => install();
  ACTIONS['update-open'] = async () => {
    const r = await desktop()?.open(st.latest.url);
    if (r && !r.ok) toast(r.error, 'error'); else closeModal();
  };
  ACTIONS['update-restart'] = async () => {
    await Store.saveNow();
    const r = await desktop().install();
    if (!r.ok) toast(r.error, 'error');
  };
  ACTIONS['update-settings'] = () => installer()?.openInstallSettings();
  ACTIONS['update-skip'] = () => { localStorage.setItem('squawk.update.skip', st.latest.version); closeModal(); redrawRow(); };
  ACTIONS['update-check'] = () => (st.latest ? showDialog() : check({ manual: true }));

  // ---------- update log ----------

  const dayText = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

  // All versions, or (after an update) just the ones that are new to you.
  function openLog(entries = CHANGELOG, title = 'Update log') {
    const some = entries.length < CHANGELOG.length;
    openModal(`
      <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>${esc(title)}</h2></div>
      <div class="modal-body changelog">${entries.map((e) => `
        <section class="cl-entry">
          <div class="cl-top"><b>${esc(e.v)}</b>${e.v === current() ? '<span class="pill">You have this</span>' : ''}<span class="grow"></span><span class="muted">${dayText(e.date)}</span></div>
          <h3>${esc(e.title)}</h3>
          <ul>${e.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        </section>`).join('')}
      </div>
      <div class="modal-foot">${some ? '<button class="btn ghost" data-act="changelog">See all updates</button>' : ''}<span class="grow"></span><button class="btn primary" data-act="modal-close">Got it</button></div>`);
  }
  ACTIONS.changelog = () => openLog();

  // Once after an update: what changed since the version you had. A fresh install has nothing to compare.
  function whatsNew() {
    const now = CHANGELOG[0].v, seen = Store.data.seenVersion;
    if (seen === now) return;
    Store.data.seenVersion = now;
    Store.save();
    if (Store.fresh) return;
    const added = seen ? CHANGELOG.filter((e) => isNewer(e.v, seen)) : CHANGELOG.slice(0, 1); // saves from before 1.15 never recorded one
    if (added.length && !$('#modal-root').firstChild) openLog(added, `What's new in ${now}`);
  }

  // ---------- version row in the main menu ----------

  function menuRowHTML() {
    const label = st.checking ? 'Checking…' : st.ready ? 'Restart to update' : st.latest ? `Update to ${esc(st.latest.version)}` : 'Check for updates';
    return `<div class="app-version" id="update-row">
      <span>Squawk AI <b>${esc(current())}</b></span>
      <div class="ver-btns">
        <button class="btn ghost sm" data-act="changelog">${I.news}<span>What's new</span></button>
        ${enabled() ? `<button class="btn ${st.latest ? 'primary' : 'ghost'} sm" data-act="update-check" ${st.checking ? 'disabled' : ''}>${label}</button>` : ''}
      </div>
    </div>`;
  }

  function redrawRow() {
    const el = $('#update-row');
    if (el) el.outerHTML = menuRowHTML();
  }

  window.addEventListener('load', async () => {
    const d = desktop();
    if (d) {
      d.onProgress(onProgress);
      const v = await d.version();
      if (v.ok) { st.version = v.value; redrawRow(); }
    }
    setTimeout(autoCheck, 3000);
  });
  return { check, menuRowHTML, whatsNew };
})();
