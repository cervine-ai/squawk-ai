// Export and import of characters, worlds, and world + character packs (.squawk.json).
// Imports are untrusted files: every field is whitelisted, length-limited and type-checked,
// and pictures must be embedded image data (no outside URLs).

const PACK_FORMAT = 'squawk-ai-pack';

// ---------- export ----------

function exportCharacter(c) {
  const { id, name, handle, bio, personality, style, examples, avatar, banner, color, verified, followers, following } = c;
  return { ref: id, name, handle, bio, personality, style, examples, avatar, banner, color, verified, followers, following };
}

function exportWorld(w) {
  return {
    name: w.name, description: w.description, rules: w.rules, color: w.color, banner: w.banner, icon: w.icon,
    user: ((u) => ({ name: u.name, handle: u.handle, bio: u.bio, avatar: u.avatar, color: u.color }))(w.playAs ? w.selfUser || w.user : w.user),
    interaction: w.interaction, npcEnabled: w.npcEnabled, npcCount: w.npcCount,
    npcs: w.npcs.map(({ name, handle, avatar, color, followers, following }) => ({ name, handle, avatar, color, followers, following })),
    characterRefs: [...w.characterIds],
    charRoles: Object.fromEntries(w.characterIds.filter((id) => charRole(w, id)).map((id) => [id, charRole(w, id)])), // by ref
    charEdits: Object.fromEntries(w.characterIds.filter((id) => w.charEdits?.[id]).map((id) => [id, w.charEdits[id]])), // by ref
    characterHandles: w.characterIds.map((id) => getChar(id)?.handle || null), // same order as characterRefs
  };
}

const slug = (s) => String(s || 'squawk').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'squawk';

// folder: on the phone, a subfolder of Downloads to save into (desktop shows a Save dialog instead).
async function savePack(filename, pack, folder) {
  const text = JSON.stringify({ format: PACK_FORMAT, version: 1, exportedAt: new Date().toISOString(), ...pack }, null, 1);
  const res = await window.squawk.saveFile(filename, text, { folder });
  if (!res.ok) return toast('Export failed: ' + res.error, 'error');
  if (!res.value) return; // save dialog cancelled
  toast(`${window.squawk.mobile ? 'Saved to' : 'Exported to'} ${res.value}`, 'ok');
}

ACTIONS['export-char'] = (el) => {
  const c = getChar(el.dataset.id);
  savePack(`${slug(c.name)}.character.squawk.json`, { kind: 'characters', characters: [exportCharacter(c)], world: null }, 'Characters');
};

ACTIONS['export-all-chars'] = () =>
  savePack('characters.squawk.json', { kind: 'characters', characters: Store.data.characters.map(exportCharacter), world: null }, 'Characters');

ACTIONS['world-export'] = (el) => {
  const w = getWorld(el.dataset.id);
  openPopover(el, [
    { label: 'World + its characters (pack)', icon: I.globe, run: () => savePack(`${slug(w.name)}.pack.squawk.json`, { kind: 'pack', world: exportWorld(w), characters: worldChars(w).map(exportCharacter) }) },
    { label: 'World only', icon: I.share, run: () => savePack(`${slug(w.name)}.world.squawk.json`, { kind: 'world', world: exportWorld(w), characters: [] }) },
  ]);
};

// ---------- full saves: a world with everything that happened in it ----------
// A save carries the whole world (timeline, DMs, events and quests, feelings, relationships, log,
// stats, news, stories...) plus every character in it, so the story continues on another device.

ACTIONS['world-save'] = (el) => {
  const w = getWorld(el.dataset.id);
  if (!w) return toast('Save the world first.', 'error');
  const chars = w.characterIds.map(baseChar).filter(Boolean); // their own profiles; this world's edits are in the world
  const world = JSON.parse(JSON.stringify(w)); // a snapshot of everything in it
  savePack(`${slug(w.name)}.save.squawk.json`, { kind: 'save', world, characters: chars.map(exportCharacter) }, 'Worlds');
};

const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// Character ids differ between devices: swap every old id (as a value, a key, or half of a
// DM key "a|b") for the id that character has here. Ids are long random strings, so an exact
// match is always an id.
function remapIds(v, map) {
  if (typeof v === 'string') return map.get(v) ?? v;
  if (Array.isArray(v)) return v.map((x) => remapIds(x, map));
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      if (BAD_KEYS.has(k)) continue;
      const key = k.includes('|') ? k.split('|').map((p) => map.get(p) ?? p).sort().join('|') : map.get(k) ?? k;
      out[key] = remapIds(x, map);
    }
    return out;
  }
  return v;
}

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

function importSave(raw, refMap, stats) {
  if (!isObj(raw) || typeof raw.name !== 'string') return null;
  const w = remapIds(raw, refMap);
  w.id = uid(); // a new world here, even if this device has the original
  delete w.branch; // a story of its own here, not a branch of one on the other device
  w.name = cleanStr(w.name, 60).trim() || 'Imported world';
  // Shapes the app relies on; anything missing or wrong is rebuilt by migrate().
  for (const k of ['squawks', 'notifications', 'events', 'log', 'stories', 'npcs', 'news', 'worldAchievements', 'characterIds', 'napTimes', 'traits']) if (!Array.isArray(w[k])) delete w[k];
  for (const k of ['dms', 'bonds', 'relationships', 'charRoles', 'autoDm', 'blocked', 'charStats', 'notificationsBy', 'counters', 'achievements', 'fame', 'stats', 'interaction', 'user', 'selfUser', 'activityLog']) if (k in w && !isObj(w[k])) delete w[k];
  // The characters' own lives (1.17): wrong shapes are dropped and rebuilt empty by migrate().
  for (const k of ['places', 'secrets', 'favors', 'groups', 'rooms', 'happenings', 'inventory']) w[k] = Array.isArray(w[k]) ? w[k].filter(isObj) : undefined;
  if (!isObj(w.shop) || !Array.isArray(w.shop.items)) delete w.shop;
  else w.shop.items = w.shop.items.filter((x) => isObj(x) && typeof x.name === 'string' && isObj(x.effects));
  for (const k of ['wallets', 'whereabouts', 'charRels', 'arcs', 'drift', 'memories', 'dead']) if (k in w && !isObj(w[k])) delete w[k];
  for (const k of ['drift', 'memories']) if (w[k]) for (const id of Object.keys(w[k])) if (!Array.isArray(w[k][id])) delete w[k][id];
  if (w.charRoles) for (const id of Object.keys(w.charRoles)) w.charRoles[id] = cleanStr(w.charRoles[id], 1000);
  w.charEdits = Object.fromEntries(Object.entries(isObj(w.charEdits) ? w.charEdits : {}).map(([id, e]) => [id, cleanEdits(e)]).filter(([, e]) => e));
  if (w.relationships) for (const [k, r] of Object.entries(w.relationships)) if (!isObj(r) || typeof r.name !== 'string') delete w.relationships[k];
  for (const p of w.places || []) if (!Array.isArray(p.regulars)) p.regulars = [];
  for (const g of w.groups || []) { if (!Array.isArray(g.memberIds)) g.memberIds = []; g.messages = Array.isArray(g.messages) ? g.messages.filter(isObj) : []; }
  for (const r of w.rooms || []) { if (!Array.isArray(r.memberIds)) r.memberIds = []; r.lines = Array.isArray(r.lines) ? r.lines.filter(isObj) : []; }
  if (!isObj(w.user)) w.user = { name: 'You', handle: 'you', bio: '', avatar: null, color: '#4c7dff', followers: 0 };
  // Pictures must be embedded image data; nothing is loaded from elsewhere.
  for (const who of [w.user, w.selfUser]) if (isObj(who)) { who.avatar = cleanImg(who.avatar); who.banner = cleanImg(who.banner); }
  w.banner = cleanImg(w.banner);
  w.icon = cleanImg(w.icon);
  w.squawks = (w.squawks || []).filter(isObj).slice(-20000);
  for (const s of w.squawks) {
    s.image = cleanImg(s.image);
    if (typeof s.text !== 'string') s.text = '';
    if (!Array.isArray(s.likedBy)) s.likedBy = [];
  }
  w.npcs = (w.npcs || []).filter(isObj).slice(0, 40);
  for (const n of w.npcs) n.avatar = cleanImg(n.avatar, true);
  // Only characters that came with the save (or were already here) stay in the world.
  w.characterIds = (w.characterIds || []).filter((id) => getChar(id));
  if (w.playAs && !w.characterIds.includes(w.playAs)) { w.playAs = null; w.user = { ...(w.selfUser || w.user) }; }
  for (const ev of w.events || []) ev.busy = false;
  migrate({ worlds: [w] });
  Store.data.worlds.push(w);
  stats.worlds++;
  return w;
}

// ---------- import ----------

// A character's edits in one world (w.charEdits), with only what a character may have, cleaned.
function cleanEdits(raw) {
  if (!isObj(raw)) return null;
  const e = {};
  for (const [k, max] of [['name', 50], ['bio', 200], ['personality', 4000], ['style', 600], ['examples', 2000]]) if (typeof raw[k] === 'string') e[k] = cleanStr(raw[k], max);
  if (typeof e.name === 'string' && !e.name.trim()) delete e.name;
  if ('avatar' in raw) e.avatar = cleanImg(raw.avatar, true);
  if ('banner' in raw) e.banner = cleanImg(raw.banner);
  if ('color' in raw) e.color = cleanColor(raw.color);
  for (const k of ['followers', 'following']) if (k in raw) e[k] = cleanNum(raw[k], 0, 2e9, 0);
  if ('verified' in raw) e.verified = raw.verified === true;
  return Object.keys(e).length ? e : null;
}

const cleanStr = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanNum = (v, lo, hi, dflt) => (Number.isFinite(+v) ? clamp(Math.round(+v), lo, hi) : dflt);
const cleanColor = (v) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : pick(PALETTE));
function cleanImg(v, allowBundled = false) {
  if (typeof v !== 'string') return null;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 8e6) return v;
  if (allowBundled && /^\.\.\/assets\/avatars\/av\d{2}\.jpg$/.test(v)) return v;
  return null;
}

function uniqueHandle(h) {
  const base = cleanHandle(h) || 'imported';
  let out = base, n = 2;
  while (Store.data.characters.some((c) => c.handle.toLowerCase() === out.toLowerCase())) out = `${base.slice(0, 17)}${n++}`;
  return out;
}

function importCharacter(raw, stats) {
  if (!raw || typeof raw !== 'object') return null;
  const name = cleanStr(raw.name, 50).trim();
  if (!name) return null;
  const handle = cleanHandle(raw.handle);
  // The same character already here (same handle and name): link to it instead of duplicating.
  const existing = Store.data.characters.find((c) => c.handle.toLowerCase() === handle.toLowerCase() && c.name === name);
  if (existing) { stats.linked++; return existing.id; }
  const c = newCharacter({
    name, handle: uniqueHandle(handle || handleFromName(name)),
    bio: cleanStr(raw.bio, 200), personality: cleanStr(raw.personality, 4000), style: cleanStr(raw.style, 600), examples: cleanStr(raw.examples, 2000),
    avatar: cleanImg(raw.avatar, true), banner: cleanImg(raw.banner), color: cleanColor(raw.color), verified: raw.verified === true,
  });
  c.followers = cleanNum(raw.followers, 0, 2e9, c.followers);
  c.following = cleanNum(raw.following, 0, 2e9, c.following);
  Store.data.characters.push(c);
  stats.chars++;
  return c.id;
}

function importWorld(raw, refMap, stats) {
  if (!raw || typeof raw !== 'object') return null;
  const w = newWorld({ name: cleanStr(raw.name, 60).trim() || 'Imported world' });
  w.description = cleanStr(raw.description, 4000);
  w.rules = cleanStr(raw.rules, 4000);
  w.color = cleanColor(raw.color);
  w.banner = cleanImg(raw.banner);
  w.icon = cleanImg(raw.icon);
  const u = raw.user && typeof raw.user === 'object' ? raw.user : {};
  w.user = { name: cleanStr(u.name, 50) || 'You', handle: cleanHandle(u.handle) || 'you', bio: cleanStr(u.bio, 400), avatar: cleanImg(u.avatar), color: cleanColor(u.color), followers: 0 };
  const ix = raw.interaction && typeof raw.interaction === 'object' ? raw.interaction : {};
  const d = defaultInteraction();
  w.interaction = {
    attitude: [...Object.keys(ATTITUDES), 'custom'].includes(ix.attitude) ? ix.attitude : d.attitude,
    attitudeText: cleanStr(ix.attitudeText, 1500) || d.attitudeText,
    replyMin: cleanNum(ix.replyMin, 0, 10, d.replyMin), replyMax: cleanNum(ix.replyMax, 0, 10, d.replyMax),
    aiToAi: typeof ix.aiToAi === 'boolean' ? ix.aiToAi : d.aiToAi, mentionUser: typeof ix.mentionUser === 'boolean' ? ix.mentionUser : d.mentionUser,
    activity: ACTIVITY[ix.activity] ? ix.activity : d.activity, maxAiSquawks: cleanNum(ix.maxAiSquawks, 0, 500, d.maxAiSquawks),
    difficulty: DIFFICULTY[ix.difficulty] ? ix.difficulty : d.difficulty, chaos: cleanNum(ix.chaos, 1, 5, d.chaos),
    stories: typeof ix.stories === 'boolean' ? ix.stories : d.stories,
    choiceCards: typeof ix.choiceCards === 'boolean' ? ix.choiceCards : d.choiceCards,
    currency: cleanStr(ix.currency, 24).trim() || d.currency,
    death: typeof ix.death === 'boolean' ? ix.death : d.death, revives: typeof ix.revives === 'boolean' ? ix.revives : d.revives,
  };
  w.npcEnabled = raw.npcEnabled === true;
  w.npcCount = cleanNum(raw.npcCount, 0, 40, 8);
  w.npcs = (Array.isArray(raw.npcs) ? raw.npcs : []).slice(0, 40).map((n) => ({
    id: 'npc_' + uid(), npc: true, name: cleanStr(n?.name, 40) || 'Resident', handle: cleanHandle(n?.handle) || 'resident' + randInt(10, 999),
    avatar: cleanImg(n?.avatar, true), color: cleanColor(n?.color), verified: false,
    followers: cleanNum(n?.followers, 0, 1e7, 100), following: cleanNum(n?.following, 0, 1e7, 100), createdAt: Date.now(),
  }));
  // Characters: from this pack by ref, otherwise matched by handle to characters already here.
  const ids = new Set();
  const refs = Array.isArray(raw.characterRefs) ? raw.characterRefs.slice(0, 200) : [];
  const handles = Array.isArray(raw.characterHandles) ? raw.characterHandles : [];
  const roles = raw.charRoles && typeof raw.charRoles === 'object' ? raw.charRoles : {};
  const edits = isObj(raw.charEdits) ? raw.charEdits : {};
  for (let i = 0; i < Math.max(refs.length, handles.length); i++) {
    const h = typeof handles[i] === 'string' ? handles[i].toLowerCase() : '';
    const id = refMap.get(refs[i]) || (h && Store.data.characters.find((x) => x.handle.toLowerCase() === h)?.id);
    if (!id) continue;
    ids.add(id);
    const role = typeof refs[i] === 'string' && Object.hasOwn(roles, refs[i]) ? cleanStr(roles[refs[i]], 1000).trim() : '';
    if (role) w.charRoles[id] = role;
    const e = typeof refs[i] === 'string' && Object.hasOwn(edits, refs[i]) ? cleanEdits(edits[refs[i]]) : null;
    if (e) w.charEdits[id] = e;
  }
  w.characterIds = [...ids];
  Store.data.worlds.push(w);
  stats.worlds++;
  return w;
}

ACTIONS['import-pack'] = async () => {
  const file = await pickFile('.json,application/json');
  if (!file) return;
  if (file.size > 80e6) return toast('That file is too big to be a Squawk pack.', 'error');
  let pack;
  try { pack = JSON.parse(await file.text()); } catch { return toast("That file isn't valid JSON.", 'error'); }
  if (!pack || pack.format !== PACK_FORMAT) return toast("That isn't a Squawk AI export file.", 'error');
  const stats = { chars: 0, linked: 0, worlds: 0 };
  const refMap = new Map();
  for (const raw of Array.isArray(pack.characters) ? pack.characters.slice(0, 500) : []) {
    const id = importCharacter(raw, stats);
    if (id && raw.ref) refMap.set(raw.ref, id);
  }
  // Characters a save mentions by id, linked to the same character here when there is one.
  const w = !pack.world ? null : pack.kind === 'save' ? importSave(pack.world, refMap, stats) : importWorld(pack.world, refMap, stats);
  Store.save();
  if (!stats.chars && !stats.worlds && !stats.linked) return toast('Nothing to import in that file.', 'error');
  const parts = [];
  if (stats.worlds) parts.push(pack.kind === 'save' ? `"${w.name}" with all its memories` : `${stats.worlds} world`);
  if (stats.chars) parts.push(`${stats.chars} character${stats.chars === 1 ? '' : 's'}`);
  if (stats.linked) parts.push(`${stats.linked} matched to existing characters`);
  toast('Imported ' + parts.join(', '), 'ok');
  if (w?.npcEnabled) Engine.ensureNpcs(w.id);
  go({ screen: 'menu', tab: w ? 'worlds' : 'characters' });
};
