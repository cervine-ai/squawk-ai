// In-app updates for the Android app. Checks the public releases repository, and when
// there's a newer version downloads its APK and hands it to Android's installer.
// On desktop and in a plain browser there's no installer plugin, so this does nothing.

const Updater = (() => {
  const REPO = 'cervine-ai/squawk-ai-releases';
  const CHECK_EVERY = 12 * 3600e3;
  const st = { checking: false, latest: null, needsPermission: false, downloading: false, percent: 0, opened: false, error: '' };

  const installer = () => window.squawk.nativePlugin?.('ApkInstaller') || null;
  const enabled = () => Boolean(installer());
  const current = () => window.SQUAWK_VERSION || '0.0.0';
  const parts = (v) => String(v).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  function isNewer(a, b) {
    const x = parts(a), y = parts(b);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  }

  async function fetchLatest() {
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
    if (st.opened) {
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
      buttons = `<button class="btn ghost sm" data-act="update-skip">Skip this version</button><span class="grow"></span>
        <button class="btn ghost" data-act="modal-close">Later</button><button class="btn primary" data-act="update-now">Update now</button>`;
    }
    return `
      <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>${st.opened ? 'Almost done' : 'Update available'}</h2></div>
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

  async function install() {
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
    const sub = await inst.addListener('progress', (e) => {
      st.percent = e.percent;
      const bar = $('.update-bar i'), pct = $('.update-pct');
      if (bar) bar.style.width = st.percent + '%';
      if (pct) pct.textContent = st.percent + '%';
    });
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
  ACTIONS['update-settings'] = () => installer()?.openInstallSettings();
  ACTIONS['update-skip'] = () => { localStorage.setItem('squawk.update.skip', st.latest.version); closeModal(); redrawRow(); };
  ACTIONS['update-check'] = () => (st.latest ? showDialog() : check({ manual: true }));

  // ---------- version row in the main menu ----------

  function menuRowHTML() {
    if (!enabled()) return '';
    const label = st.checking ? 'Checking…' : st.latest ? `Update to ${esc(st.latest.version)}` : 'Check for updates';
    return `<div class="app-version" id="update-row">
      <span>Squawk AI <b>${esc(current())}</b></span>
      <button class="btn ${st.latest ? 'primary' : 'ghost'} sm" data-act="update-check" ${st.checking ? 'disabled' : ''}>${label}</button>
    </div>`;
  }

  function redrawRow() {
    const el = $('#update-row');
    if (el) el.outerHTML = menuRowHTML();
  }

  window.addEventListener('load', () => setTimeout(autoCheck, 3000));
  return { check, menuRowHTML };
})();
