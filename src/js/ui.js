// Shared UI pieces: icons, avatars, toasts, modals, popovers and event wiring.

const svg = (body, { fill = false, w = 1.9 } = {}) =>
  `<svg viewBox="0 0 24 24" class="ic" aria-hidden="true" fill="${fill ? 'currentColor' : 'none'}" stroke="${fill ? 'none' : 'currentColor'}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const I = {
  home: svg('<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>'),
  homeFill: svg('<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>', { fill: true }),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
  bell: svg('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>'),
  bookmark: svg('<path d="M6 3h12v18l-6-4-6 4z"/>'),
  bookmarkFill: svg('<path d="M6 3h12v18l-6-4-6 4z"/>', { fill: true }),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>'),
  sliders: svg('<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>'),
  globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  grid: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  reply: svg('<path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1.4-4.9A8.5 8.5 0 1 1 21 11.5z"/>', { w: 1.7 }),
  resquawk: svg('<path d="M7 4 4 7l3 3"/><path d="M4 7h11a4 4 0 0 1 4 4v1"/><path d="m17 20 3-3-3-3"/><path d="M20 17H9a4 4 0 0 1-4-4v-1"/>', { w: 1.7 }),
  heart: svg('<path d="M12 20s-7.5-4.6-9.3-9.4A5 5 0 0 1 12 7.2a5 5 0 0 1 9.3 3.4C19.5 15.4 12 20 12 20z"/>', { w: 1.7 }),
  heartFill: svg('<path d="M12 20s-7.5-4.6-9.3-9.4A5 5 0 0 1 12 7.2a5 5 0 0 1 9.3 3.4C19.5 15.4 12 20 12 20z"/>', { fill: true }),
  views: svg('<path d="M5 20v-7M10 20V6M15 20v-10M20 20V9"/>', { w: 1.7 }),
  share: svg('<path d="M12 3v12M7 8l5-5 5 5"/><path d="M4 14v6h16v-6"/>', { w: 1.7 }),
  image: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-10 9"/>'),
  more: svg('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>', { fill: true }),
  back: svg('<path d="M20 12H5M11 18l-6-6 6-6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  sparkle: svg('<path d="M12 3c.6 4.5 2.5 6.4 7 7-4.5.6-6.4 2.5-7 7-.6-4.5-2.5-6.4-7-7 4.5-.6 6.4-2.5 7-7z"/>'),
  feather: svg('<path d="M20 4C11 4 6 10 5 19"/><path d="M20 4c0 8-5 12-11 12"/><path d="M9 12h6"/>'),
  plug: svg('<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0z"/><path d="M12 17v4"/>'),
  check: svg('<path d="m5 12 5 5 9-10"/>'),
  calendar: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>'),
  moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  palette: svg('<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-.5-.2-.9-.5-1.3-.3-.3-.5-.8-.5-1.2 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>'),
  quest: svg('<path d="M5 21V4"/><path d="M5 4h12l-2.5 4.5L17 13H5"/>'),
  send: svg('<path d="M4 12 20 4l-6 16-3-7z"/><path d="m11 13 9-9"/>'),
  log: svg('<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>'),
  branch: svg('<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="7" r="2"/><path d="M6 7v10"/><path d="M18 9v1a4 4 0 0 1-4 4H9a3 3 0 0 0-3 3"/>'),
  undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  pause: svg('<path d="M9 5v14M15 5v14"/>', { w: 2.4 }),
  life: svg('<path d="M3 12h4l2.5-6 4 12 2.5-6h5"/>'),
  trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H4.5a3.5 3.5 0 0 0 3.8 4M16 6h3.5a3.5 3.5 0 0 1-3.8 4"/><path d="M12 13v4M8 21h8M9.5 17h5"/>'),
  news: svg('<rect x="3" y="4" width="15" height="16" rx="2"/><path d="M18 8h3v10a2 2 0 0 1-2 2"/><path d="M7 8h7M7 12h7M7 16h4"/>'),
  cards: svg('<rect x="7" y="3" width="13" height="17" rx="2"/><path d="M4 6.5V19a2 2 0 0 0 2 2h9"/><path d="M11 9h5M11 13h5"/>'),
  shop: svg('<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>'),
  cash: svg('<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>'),
  pin: svg('<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'),
  favor: svg('<path d="M8 11V5.5a1.5 1.5 0 0 1 3 0V10M11 9.5V4.5a1.5 1.5 0 0 1 3 0V10M14 9.5V6a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6 7-2.5 0-4-1.3-5.5-3.5L4 13.5a1.5 1.5 0 0 1 2.4-1.8L8 13.5"/>'),
  candle: svg('<rect x="9" y="10" width="6" height="11" rx="1"/><path d="M12 10V8"/><path d="M12 2.5c1.6 1.8 1.6 3.4 0 4.5-1.6-1.1-1.6-2.7 0-4.5z"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  bolt: svg('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  group: svg('<circle cx="9" cy="8" r="3.3"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M15.5 4.8a3.3 3.3 0 0 1 0 6.4M17.5 14.3c2.4.6 4 2.7 4 5.7"/>'),
  live: svg('<circle cx="12" cy="12" r="2.5"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>'),
};

const VERIFIED = `<svg viewBox="0 0 24 24" class="verified" aria-label="Verified"><path fill="currentColor" d="M12 1.8l2.4 1.8 3-.2 1 2.8 2.6 1.6-.7 2.9 1.2 2.8-2.1 2.1-.2 3-2.9.8-1.7 2.5-2.8-1-2.8 1-1.7-2.5-2.9-.8-.2-3-2.1-2.1 1.2-2.8-.7-2.9 2.6-1.6 1-2.8 3 .2z"/><path d="m8 12.3 2.7 2.7 5.3-5.6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function avatarHTML(who, size = 40, clickable = false) {
  const style = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.4)}px`;
  const attrs = clickable && who.id ? ` data-act="profile" data-pid="${esc(who.id)}"` : '';
  if (who.avatar) return `<img class="avatar" style="${style}" src="${who.avatar}" alt=""${attrs}>`;
  return `<div class="avatar avatar-ph" style="${style};background:${esc(who.color || '#333')}"${attrs}>${esc(initials(who.name))}</div>`;
}

function nameHTML(who) {
  return `<span class="nm">${esc(who.name)}</span>${who.verified ? VERIFIED : ''}`;
}

// ---------- toasts ----------

function toast(msg, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), kind === 'error' ? 6000 : 2600);
  setTimeout(() => el.remove(), kind === 'error' ? 6500 : 3100);
}

// ---------- modals ----------

function openModal(html, { wide = false, onClose } = {}) {
  closeModal();
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-back"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  root._onClose = onClose;
  const first = root.querySelector('textarea, input, button.primary');
  first?.focus();
  return root.firstElementChild.firstElementChild;
}

function closeModal() {
  const root = $('#modal-root');
  if (!root.firstChild) return;
  const cb = root._onClose;
  root._onClose = null;
  root.innerHTML = '';
  cb?.();
}

function confirmBox(message, { okText = 'Delete', danger = true } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const done = (v) => { if (!answered) { answered = true; resolve(v); } };
    openModal(`
      <div class="confirm">
        <p>${esc(message)}</p>
        <button class="btn ${danger ? 'danger' : 'primary'} block" data-confirm="1">${esc(okText)}</button>
        <button class="btn ghost block" data-confirm="0">Cancel</button>
      </div>`, { onClose: () => done(false) });
    $('#modal-root').addEventListener('click', function onClick(e) {
      const b = e.target.closest('[data-confirm]');
      if (!b) return;
      $('#modal-root').removeEventListener('click', onClick);
      done(b.dataset.confirm === '1');
      closeModal();
    });
  });
}

function lightbox(src) {
  openModal(`<img class="lightbox-img" src="${src}" alt="">`, { wide: true });
  $('#modal-root .modal').classList.add('bare');
}

// ---------- popover menus ----------

function openPopover(anchor, items) {
  closePopover();
  const el = document.createElement('div');
  el.className = 'popover';
  el.innerHTML = items.map((it, i) => `<button class="pop-item ${it.danger ? 'danger' : ''}" data-pop="${i}">${it.icon || ''}<span>${esc(it.label)}</span></button>`).join('');
  document.body.appendChild(el);
  const r = anchor.getBoundingClientRect();
  el.style.top = `${Math.min(r.bottom + 4, innerHeight - el.offsetHeight - 8)}px`;
  el.style.left = `${Math.max(8, r.right - el.offsetWidth)}px`;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pop]');
    if (!b) return;
    closePopover();
    items[+b.dataset.pop].run();
  });
  setTimeout(() => document.addEventListener('mousedown', outside), 0);
  function outside(e) { if (!el.contains(e.target)) closePopover(); }
  el._outside = outside;
}

function closePopover() {
  const el = $('.popover');
  if (!el) return;
  document.removeEventListener('mousedown', el._outside);
  el.remove();
}

// ---------- event delegation ----------
// Elements declare data-act="name"; handlers live in ACTIONS (filled by menu.js and world.js).

const ACTIONS = {};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  e.stopPropagation();
  fn(el, e);
});

ACTIONS['modal-close'] = () => closeModal();

// Clicking the dimmed backdrop (not the dialog) closes the modal.
document.addEventListener('mousedown', (e) => {
  if (e.target.classList?.contains('modal-back')) closeModal();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closePopover(); closeModal(); }
});
