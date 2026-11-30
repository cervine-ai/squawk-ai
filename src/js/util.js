// Small shared helpers (global).

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fmtCount(n) {
  n = Math.round(n || 0);
  if (n < 1000) return String(n);
  if (n < 1e6) return (n / 1e3).toFixed(n < 1e4 ? 1 : 0).replace(/\.0$/, '') + 'K';
  return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Dates are shown on the open world's calendar (its start date and naps; see worldTime).
function shownTime(ts) {
  const w = typeof S !== 'undefined' && S.route?.screen === 'world' && getWorld(S.route.worldId);
  return w ? worldTime(w, ts) : ts;
}

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 5) return 'now';
  if (s < 60) return s + 's';
  if (s < 3600) return Math.floor(s / 60) + 'm';
  if (s < 86400) return Math.floor(s / 3600) + 'h';
  const d = new Date(shownTime(ts));
  const sameYear = d.getFullYear() === new Date(shownTime(Date.now())).getFullYear();
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${sameYear ? '' : ', ' + d.getFullYear()}`;
}

function agoWords(ts) {
  const t = timeAgo(ts);
  return /^\d+[smh]$/.test(t) ? t + ' ago' : t === 'now' ? 'just now' : t;
}

function fullDate(ts) {
  const d = new Date(shownTime(ts));
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `${time} · ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function dateOnly(ts) {
  const d = new Date(shownTime(ts));
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function joinedDate(ts) {
  const d = new Date(shownTime(ts));
  return `Joined ${d.toLocaleString([], { month: 'long' })} ${d.getFullYear()}`;
}

// Escaped text with @mentions and #hashtags turned into links.
function richText(text) {
  return esc(text)
    .replace(/(^|[^\w&])#([\p{L}\p{N}_]+)/gu, '$1<a class="tag" data-act="hashtag" data-tag="$2">#$2</a>')
    .replace(/(^|[^\w])@(\w{1,30})/g, '$1<a class="tag" data-act="mention" data-handle="$2">@$2</a>');
}

const cleanHandle = (s) => String(s || '').replace(/^@+/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 20);

function handleFromName(name) {
  const h = cleanHandle(String(name || '').replace(/\s+/g, '_'));
  return h || 'user' + randInt(100, 999);
}

// Reads an image file, scales it down and returns a JPEG/PNG data URL.
async function readImage(file, maxSize, square = false) {
  if (!file || !/^image\//.test(file.type)) throw new Error('That file is not an image.');
  const bmp = await createImageBitmap(file);
  let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height;
  if (square) {
    const s = Math.min(sw, sh);
    sx = (sw - s) / 2; sy = (sh - s) / 2; sw = sh = s;
  }
  const scale = Math.min(1, maxSize / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.round(sw * scale);
  c.height = Math.round(sh * scale);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
  bmp.close();
  return file.type === 'image/png' && square ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
}

function pickFile(accept = 'image/*', multiple = false) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(multiple ? [...input.files] : input.files[0] || null);
    input.click();
  });
}

const PALETTE = ['#1d9bf0', '#7856ff', '#f91880', '#ff7a00', '#00ba7c', '#ffd400', '#4c7dff', '#e0245e', '#17bf63', '#8b98a5'];

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  return ((parts[0]?.[0] || '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj); }
function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => (o[k] ??= {}), obj);
  target[last] = value;
}
