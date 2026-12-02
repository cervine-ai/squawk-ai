// Themes: the colors live in themes.css ([data-theme] on <html>); this file draws the moving
// backgrounds into #theme-fx, opens the picker and remembers who picked what. Your own pick is
// Store.data.theme; while you play a character, the theme you pick is saved on that character.

const THEMES = [
  // k: key, sw: preview [page, card, text, accent], fx: moving background
  { k: 'midnight', name: 'Midnight', note: 'The classic black', sw: ['#000000', '#16181c', '#e7e9ea', '#4c7dff'] },
  { k: 'dim', name: 'Dim', note: 'Soft dark blue-gray', sw: ['#15202b', '#1e2732', '#f7f9f9', '#1d9bf0'] },
  { k: 'daylight', name: 'Daylight', note: 'Clean and bright', sw: ['#ffffff', '#f7f9f9', '#0f1419', '#1d9bf0'] },
  { k: 'overcast', name: 'Overcast', note: 'Drifting gray clouds', sw: ['#b9c0c8', '#e2e6ea', '#151a20', '#3f5f80'], fx: 'clouds' },
  { k: 'rainy', name: 'Rainy window', note: 'Rain on the glass', sw: ['#b1b8c1', '#e2e6ea', '#151a20', '#3f5f80'], fx: 'rain' },
  { k: 'sunset', name: 'Sunset', note: 'Warm evening glow', sw: ['linear-gradient(180deg,#ff9a62,#c2549e,#4a2d6e)', '#36203f', '#fff3ea', '#ffb347'], fx: 'sunset' },
  { k: 'ocean', name: 'Ocean', note: 'Slow rolling waves', sw: ['#0b2a3a', '#123a4d', '#e2f4f7', '#2ec4b6'], fx: 'waves' },
  { k: 'forest', name: 'Forest', note: 'Fireflies in the dark', sw: ['#13201a', '#1c2e25', '#e6efe2', '#7cb342'], fx: 'fireflies' },
  { k: 'sakura', name: 'Sakura', note: 'Falling cherry petals', sw: ['#fde8ef', '#fff5f8', '#4a2533', '#d9547f'], fx: 'petals' },
  { k: 'snow', name: 'Snowfall', note: 'Gentle snow', sw: ['#dfeaf4', '#f3f8fc', '#1d2b3a', '#3a7fb4'], fx: 'snow' },
  { k: 'starry', name: 'Starry night', note: 'Twinkling stars', sw: ['#0b1030', '#151c45', '#e6e9ff', '#8c9eff'], fx: 'stars' },
  { k: 'neon', name: 'Neon city', note: 'Pink and cyan glow', sw: ['#0a0612', '#150d24', '#22e6ff', '#ff2fa8'] },
  { k: 'terminal', name: 'Retro terminal', note: 'Green on black', sw: ['#050805', '#0b120b', '#39ff7a', '#39ff7a'] },
  { k: 'paper', name: 'Paper notebook', note: 'Ink on lined paper', sw: ['repeating-linear-gradient(#f6efdf 0 9px,#e3d6ba 9px 10px)', '#fbf6e9', '#2a241d', '#2f5d8c'] },
  { k: 'coffee', name: 'Coffee house', note: 'Warm browns', sw: ['#2b1d16', '#3a281f', '#f3e6d8', '#d4935a'] },
  { k: 'lavender', name: 'Lavender dream', note: 'Soft pastel purple', sw: ['#efe9fb', '#ffffff', '#2e2547', '#8a6bd9'] },
  { k: 'candy', name: 'Candy pop', note: 'Bright and bubbly', sw: ['#fff4fb', '#ffffff', '#3a2140', '#f0509f'] },
  { k: 'autumn', name: 'Autumn', note: 'Falling leaves', sw: ['#2a1a12', '#3a2418', '#fbe9d7', '#e07a2f'], fx: 'leaves' },
  { k: 'space', name: 'Deep space', note: 'Nebula and planets', sw: ['#05060d', '#0e1124', '#e8ecff', '#b07cff'], fx: 'space' },
  { k: 'contrast', name: 'High contrast', note: 'Easiest to read', sw: ['#000000', '#000000', '#ffffff', '#ffd400'] },
];

const Theme = (() => {
  let shown = null; // the key drawn right now

  const byKey = (k) => THEMES.find((t) => t.k === k) || THEMES[0];

  // Whose theme applies: the character you're playing (if they picked one), else your own.
  function keyFor(w) {
    const c = w?.playAs && getChar(w.playAs);
    return byKey(c?.theme || Store.data.theme).k;
  }

  // The world on screen, or none on the menus.
  const curW = () => (S.route.screen === 'world' ? getWorld(S.route.worldId) : null);

  // ---------- moving backgrounds ----------

  const rnd = (a, b) => a + Math.random() * (b - a);
  const at = (x, y) => `left:${x.toFixed(1)}vw;top:${y.toFixed(1)}vh;`;
  const anim = (dur, delay) => `animation-duration:${dur.toFixed(1)}s;animation-delay:${(-delay).toFixed(1)}s;`;

  function clouds(n = 7) {
    let h = '';
    for (let i = 0; i < n; i++) {
      const w = rnd(28, 55), d = rnd(70, 150);
      h += `<div class="tfx tfx-cloud" style="top:${rnd(-6, 80).toFixed(1)}vh;width:${w.toFixed(1)}vw;height:${(w * 0.42).toFixed(1)}vw;${anim(d, rnd(0, d))}"></div>`;
    }
    return h;
  }

  function rain() {
    let h = clouds(5);
    for (let i = 0; i < 34; i++) {
      const s = Math.random() < 0.75 ? rnd(5, 10) : rnd(12, 20);
      h += `<div class="tfx tfx-bead" style="${at(rnd(0, 100), rnd(0, 100))}width:${s.toFixed(1)}px;height:${(s * 1.15).toFixed(1)}px"></div>`;
    }
    for (let i = 0; i < 5; i++) {
      const s = rnd(15, 22), d = rnd(70, 110);
      h += `<div class="tfx tfx-slide" style="left:${(8 + i * 19 + rnd(-4, 4)).toFixed(1)}vw;${anim(d, rnd(0, d))}"><div class="tfx-trail"></div><div class="tfx-bead" style="position:relative;width:${s.toFixed(1)}px;height:${(s * 1.15).toFixed(1)}px"></div></div>`;
    }
    return h;
  }

  const wave = (cls, color, y) => `<svg class="tfx tfx-waves ${cls}" viewBox="0 0 2000 200" preserveAspectRatio="none"><path d="M0 ${y} Q 125 ${y - 40} 250 ${y} T 500 ${y} T 750 ${y} T 1000 ${y} T 1250 ${y} T 1500 ${y} T 1750 ${y} T 2000 ${y} V200 H0Z" fill="${color}"/></svg>`;

  function fall(n, cls, style, dMin, dMax, sway = false) {
    let h = '';
    for (let i = 0; i < n; i++) {
      const d = rnd(dMin, dMax);
      h += `<div class="tfx ${sway ? 'tfx-sway' : 'tfx-fall'} ${cls}" style="left:${rnd(0, 100).toFixed(1)}vw;${anim(d, rnd(0, d))}${style(i)}"></div>`;
    }
    return h;
  }

  function stars(n) {
    let h = '';
    for (let i = 0; i < n; i++) {
      const s = Math.random() < 0.85 ? 2 : 3;
      h += `<div class="tfx tfx-star" style="${at(rnd(0, 100), rnd(0, 100))}width:${s}px;height:${s}px;${anim(rnd(2.5, 6), rnd(0, 6))}"></div>`;
    }
    return h;
  }

  const FX = {
    clouds: () => clouds(),
    rain,
    sunset: () => `<div class="tfx tfx-sun"></div>`,
    waves: () => wave('back', '#14506a', 90) + wave('', '#1d6f86', 120),
    fireflies: () => {
      let h = '';
      for (let i = 0; i < 18; i++) h += `<div class="tfx tfx-fly" style="${at(rnd(0, 100), rnd(10, 100))}${anim(rnd(4, 9), rnd(0, 9))}"></div>`;
      return h;
    },
    petals: () => fall(18, 'tfx-petal', () => '', 14, 26, true),
    snow: () => fall(45, 'tfx-flake', () => { const s = rnd(2.5, 6).toFixed(1); return `width:${s}px;height:${s}px;opacity:${rnd(0.6, 1).toFixed(2)};`; }, 12, 24),
    leaves: () => fall(14, 'tfx-leaf', (i) => `background:${['#e07a2f', '#c9462c', '#e3a33b', '#b5562a'][i % 4]};`, 15, 28, true),
    stars: () => stars(90) + '<div class="tfx tfx-shoot"></div>',
    space: () => stars(70)
      + '<div class="tfx tfx-nebula" style="left:10vw;top:12vh;width:60vw;height:45vh;background:radial-gradient(ellipse at center,rgba(122,63,209,.45),rgba(43,26,106,.2) 50%,transparent 70%);animation-duration:40s"></div>'
      + '<div class="tfx tfx-nebula" style="left:45vw;top:45vh;width:50vw;height:40vh;background:radial-gradient(ellipse at center,rgba(40,120,200,.3),transparent 70%);animation-duration:55s;animation-delay:-20s"></div>'
      + '<div class="tfx tfx-planet" style="right:6vw;top:62vh;width:70px;height:70px"></div>',
  };

  // ---------- applying ----------

  function apply(key) {
    const t = byKey(key);
    if (shown === t.k) return;
    shown = t.k;
    const root = document.documentElement;
    if (t.k === 'midnight') delete root.dataset.theme; else root.dataset.theme = t.k;
    let layer = document.getElementById('theme-fx');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'theme-fx';
      layer.setAttribute('aria-hidden', 'true');
      document.body.prepend(layer);
    }
    layer.innerHTML = t.fx ? FX[t.fx]() : '';
    // the phone's status bar follows the theme
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg').trim() || '#000000';
  }

  // Called on every render: shows the theme of whoever you are right now.
  const sync = () => apply(keyFor(curW()));

  // Saves a pick for whoever you are right now.
  function pick(key) {
    const w = curW();
    const c = w?.playAs && getChar(w.playAs);
    if (c) c.theme = key; else Store.data.theme = key;
    Store.save();
    apply(key);
  }

  // ---------- the picker ----------

  function tileHTML(t, on) {
    const [page, card, text, accent] = t.sw;
    return `<button class="theme-tile ${on ? 'on' : ''}" data-act="theme-pick" data-k="${t.k}">
      <div class="tt-prev" style="background:${page}">
        <div class="tt-card" style="background:${card};color:${text}"><span class="tt-dot" style="background:${accent}"></span><span class="tt-line" style="background:${text};opacity:.55"></span></div>
        <div class="tt-card" style="background:${card};color:${text}"><span class="tt-dot" style="background:${text};opacity:.4"></span><span class="tt-line" style="background:${text};opacity:.35"></span></div>
        <div class="tt-card" style="background:${accent};width:46%;height:12px;margin-left:auto"></div>
      </div>
      <b>${esc(t.name)}</b><small>${esc(t.note)}</small>
    </button>`;
  }

  function open() {
    const w = curW();
    const c = w?.playAs && getChar(w.playAs);
    const cur = keyFor(w);
    const html = `
      <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>Theme</h2></div>
      <div class="modal-body">
        <p class="theme-for">${c ? `Saved for <b>${esc(c.name)}</b> while you play them.` : 'Your own theme.'}</p>
        <div class="theme-grid">${THEMES.map((t) => tileHTML(t, t.k === cur)).join('')}</div>
      </div>`;
    const modal = $('#modal-root .modal.theme-modal');
    if (modal) modal.innerHTML = html;
    else { openModal(html, { wide: true }); $('#modal-root .modal').classList.add('theme-modal'); }
  }

  return { THEMES, keyFor, apply, sync, pick, open };
})();

ACTIONS['theme-open'] = () => Theme.open();
ACTIONS['theme-pick'] = (el) => { Theme.pick(el.dataset.k); Theme.open(); };
