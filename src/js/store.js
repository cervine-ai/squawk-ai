// Data model, persistence and lookups.

const PROVIDER_PRESETS = [
  { id: 'deepseek', name: 'DeepSeek', type: 'openai', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', vision: false, needsKey: true },
  { id: 'nvidia', name: 'NVIDIA NIM', type: 'openai', baseUrl: 'https://integrate.api.nvidia.com/v1', model: 'meta/llama-3.3-70b-instruct', vision: false, needsKey: true },
  { id: 'gemini', name: 'Google Gemini', type: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', vision: true, needsKey: true },
  { id: 'ollama', name: 'Ollama (local)', type: 'openai', baseUrl: 'http://localhost:11434/v1', model: 'llama3.2', vision: false, needsKey: false },
  { id: 'lmstudio', name: 'LM Studio (local)', type: 'openai', baseUrl: 'http://localhost:1234/v1', model: '', vision: false, needsKey: false },
  { id: 'openai', name: 'OpenAI', type: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', vision: true, needsKey: true },
  { id: 'anthropic', name: 'Anthropic Claude', type: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-haiku-5-5', vision: true, needsKey: true },
  { id: 'openrouter', name: 'OpenRouter', type: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'openrouter/auto', vision: false, needsKey: true },
  { id: 'groq', name: 'Groq', type: 'openai', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', vision: false, needsKey: true },
  { id: 'mistral', name: 'Mistral', type: 'openai', baseUrl: 'https://api.mistral.ai/v1', model: 'mistral-small-latest', vision: false, needsKey: true },
  { id: 'xai', name: 'xAI Grok', type: 'openai', baseUrl: 'https://api.x.ai/v1', model: '', vision: false, needsKey: true },
  { id: 'together', name: 'Together AI', type: 'openai', baseUrl: 'https://api.together.xyz/v1', model: '', vision: false, needsKey: true },
  { id: 'custom', name: 'Custom (OpenAI-compatible)', type: 'openai', baseUrl: 'http://localhost:8000/v1', model: '', vision: false, needsKey: false },
];

const ATTITUDES = {
  friendly: 'Everyone likes the user and treats them as a friend: warm, supportive and playful.',
  neutral: 'The user is just another account. React honestly to what they actually say — agree, disagree or joke as your character naturally would.',
  skeptical: 'Characters are doubtful of the user. They question the user\'s claims and push back, but stay civil.',
  hostile: 'Characters dislike the user: they roast, mock and argue with them (keep it fictional — no slurs or real-world threats).',
  fans: 'Characters are huge fans of the user and hype up everything they post.',
};

// Built-in relationship presets; users can save their own as well.
const RELATIONSHIPS = [
  { name: 'Neutral', description: 'They have no strong feelings about the user either way and react to them like anyone else.' },
  { name: 'Friendly', description: 'They like the user and treat them warmly, with jokes and support.' },
  { name: 'Best friends', description: 'The user is their closest friend. They share inside jokes, defend the user, and tease them affectionately.' },
  { name: 'Rivals', description: 'They see the user as a rival and constantly try to one-up them, though there is grudging respect.' },
  { name: 'Enemies', description: 'They openly dislike the user, argue with them and throw shade whenever they can.' },
  { name: 'Crush', description: 'They secretly have a crush on the user and get flustered, awkward and a little too eager around them.' },
  { name: 'Lovers', description: 'They are in a romantic relationship with the user: affectionate, protective and openly devoted.' },
  { name: 'Family', description: 'They treat the user like family: caring, nosy and comfortable enough to embarrass them.' },
  { name: 'Superfan', description: 'They idolise the user and hype up everything they do.' },
  { name: 'Mentor', description: 'They see themselves as the user’s mentor, giving advice (wanted or not) and checking on their progress.' },
];

const ACTIVITY = {
  off: { label: 'Off', ms: 0 },
  slow: { label: 'Slow', ms: 90_000 },
  normal: { label: 'Normal', ms: 40_000 },
  fast: { label: 'Fast', ms: 15_000 },
};

function defaultInteraction() {
  return { attitude: 'friendly', attitudeText: ATTITUDES.friendly, replyMin: 1, replyMax: 3, aiToAi: true, mentionUser: true, activity: 'normal', maxAiSquawks: 6, difficulty: 'normal', chaos: 3, stories: true, choiceCards: true,
    currency: 'Cash', death: false, revives: true };
}

function newCharacter(fields = {}) {
  const verified = Boolean(fields.verified);
  return {
    id: uid(), name: '', handle: '', bio: '', personality: '', style: '', examples: '',
    avatar: null, color: pick(PALETTE), verified,
    followers: verified ? randInt(40_000, 2_000_000) : randInt(80, 25_000),
    following: randInt(30, 900), createdAt: Date.now(),
    ...fields,
  };
}

function newWorld(fields = {}) {
  return {
    id: uid(), name: '', description: '', rules: '', color: pick(PALETTE), characterIds: [],
    user: { name: 'You', handle: 'you', bio: '', avatar: null, color: '#4c7dff', followers: 0 },
    interaction: defaultInteraction(),
    squawks: [], notifications: [], createdAt: Date.now(), lastOpened: 0,
    npcEnabled: false, npcCount: 8, npcs: [], playAs: null, selfUser: null, askPlayAs: true,
    startDate: '', dayShift: 0, // the world's calendar (see worldTime)
    meLabels: true, notificationsBy: {}, // 'user' = whoever you play (see relabelMe)
    relationships: {}, autoDm: {}, dms: {}, events: [], aiSinceUser: 0, bonds: {}, log: [], banner: null, icon: null, stories: [],
    charRoles: {}, // character id -> who they are in this world (a setting, edited in World settings)
    charEdits: {}, // character id -> { field: value }: edits made to them from inside this world (see getChar)
    ...newLife(),
    ...newSociety(),
    ...fields,
  };
}

// The characters' own lives in a world: money, places, how they feel about each other, what they
// want, how they've changed, secrets, favors, group chats, live rooms, memories and deaths.
// See society.js and groups.js.
function newSociety() {
  return {
    wallets: {},      // person ('self' or a character id) -> money
    places: [],       // [{ id, name, desc, regulars: [character ids] }]
    whereabouts: {},  // character id -> place id
    movedAt: 0,       // when everyone last moved around
    charRels: {},     // 'idA|idB' (sorted) -> { kind, score -100..100, note, updatedAt }
    arcs: {},         // character id -> { goal, progress 0..100, stage, status: active|won|lost, known, history }
    drift: {},        // character id -> [{ at, text }]: how they've changed
    secrets: [],      // [{ id, charId, text, trust, known, spread, learnedAt }]
    favors: [],       // [{ id, charId, title, task, reward, dueDay, status: open|done|failed|betrayed|declined|forgotten, outcome, createdAt }]
    groups: [],       // group chats: [{ id, name, ownerId, memberIds, messages: [{ id, from, text, createdAt, read }] }]
    rooms: [],        // live rooms: [{ id, topic, hostId, memberIds, lines: [{ id, from, text, at }], live, createdAt }]
    memories: {},     // character id -> [{ id, at, text, kind }]: what they remember about you
    dead: {},         // character id -> { at, cause, options }
    happenings: [],   // [{ id, at, text }]: what went on in the characters' lives
    shop: { items: [], day: 0 }, // today's stock: [{ id, name, desc, price, effects }] (shop.js)
    inventory: [],    // what you bought: [{ id, name, desc, price, at }]
    pulseAt: 0,       // when the characters' lives last moved on (Society.pulse)
  };
}

// What changes as you play, as opposed to settings. The world editor edits a copy without these,
// so saving it never touches them.
const WORLD_STATE_KEYS = [
  'squawks', 'notifications', 'lastOpened', 'dms', 'events', 'relationships', 'autoDm', 'aiSinceUser', 'bonds', 'log',
  'stats', 'achievements', 'worldAchievements', 'counters', 'blocked', 'fame', 'pendingCard', 'news', 'lastNewsAt', 'activityLog',
  'charStats', 'notificationsBy', 'stories', 'charEdits', 'branch', ...Object.keys(newSociety()),
];

// ---------- branches ----------
// A branch is a copy of a world as it is at that moment, to play out another version of the story.
// The copies of one world share w.branch.root (the first world's id) and each has a name. The main
// menu shows one card per story: the branch played last (Branches picks another).
const branchRoot = (w) => w.branch?.root || w.id;
const branchesOf = (w) => Store.data.worlds.filter((x) => branchRoot(x) === branchRoot(w));
const shownBranch = (w) => branchesOf(w).reduce((a, b) => ((b.lastOpened || b.createdAt) > (a.lastOpened || a.createdAt) ? b : a));
const isBranched = (w) => branchesOf(w).length > 1;

function branchWorld(w, name) {
  w.branch ||= { root: w.id, name: 'Main', at: w.createdAt };
  Undo.clear(w); // undoing past this would drop its branch name
  const copy = structuredClone(w);
  copy.id = uid();
  copy.branch = { root: w.branch.root, name: String(name || '').trim().slice(0, 40) || `Branch ${branchesOf(w).length}`, at: Date.now() };
  copy.lastOpened = Date.now(); // the one in use now
  for (const e of copy.events) e.busy = false;
  Store.data.worlds.push(copy);
  Store.save();
  return copy;
}

function seedData() {
  const edgar = newCharacter({
    name: 'Edgar Quill', handle: 'nevermore_ed', verified: true, color: '#4c7dff',
    bio: 'Poet. Raven. Professional brooder. Author of "Caw of the Void".',
    personality: 'A melodramatic raven poet who finds tragedy in everything, from rain to a dropped french fry. Secretly very soft-hearted. Feuds with Mayor Gull.',
    style: 'Lowercase, gloomy, poetic. Occasional rhyme. Uses "alas". No emojis except 🖤.',
  });
  const pip = newCharacter({
    name: 'Pip Sparrow', handle: 'pipsqueak', color: '#ff7a00',
    bio: 'micro-influencer 🐦✨ seed reviews • collabs in DMs',
    personality: 'A hyperactive sparrow influencer who reviews seeds, chases trends and gets wildly excited about everything. Thinks Edgar is "so aesthetic".',
    style: 'ALL the emojis, lots of exclamation marks, trendy slang, hashtags like #SeedTok.',
  });
  const gull = newCharacter({
    name: 'Mayor Gull', handle: 'MayorGull', verified: true, color: '#8b98a5',
    bio: 'Mayor of The Rookery. Re-elect Gull! Fries for all (mostly me).',
    personality: 'The pompous, slightly corrupt seagull mayor of the city. Obsessed with fries and boardwalk development. Spins every scandal into a campaign promise.',
    style: 'Formal political announcements that slide into fry-related tangents. Signs off with "- MG" sometimes.',
  });
  const world = newWorld({
    name: 'The Rookery',
    description: 'A seaside city where every citizen is a bird. Ravens run the night poetry scene, sparrows run the influencer economy and gulls run City Hall.',
    rules: 'Everyone is a bird; there are no humans except the user, who is a newly arrived bird in town.\nKeep things light-hearted and funny.',
    color: '#4c7dff', characterIds: [edgar.id, pip.id, gull.id],
  });
  world.user = { name: 'You', handle: 'newbird', bio: 'Just flew into town.', avatar: null, color: '#00ba7c' };
  return { version: 1, characters: [edgar, pip, gull], worlds: [world], providers: [], activeProviderId: null, relationshipPresets: [], avatarReview: {}, customAvatars: [] };
}

const Store = {
  data: null,
  _timer: null,
  _saving: Promise.resolve(),

  async load() {
    const res = await window.squawk.loadData();
    if (!res.ok) toast('Could not read saved data: ' + res.error, 'error');
    this.fresh = !(res.ok && res.value); // a first launch: nothing saved yet
    this.data = migrate(res.ok && res.value ? res.value : seedData());
    if (!res.value) this.saveNow();
  },

  save() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.saveNow(), 400);
  },

  saveNow() {
    clearTimeout(this._timer);
    this._saving = this._saving.then(async () => {
      const res = await window.squawk.saveData(this.data);
      if (!res.ok) toast('Saving failed: ' + res.error, 'error');
    });
    return this._saving;
  },
};

// Your "life" in a world: stats, traits, fame, achievements, cards and the news.
function newLife() {
  return {
    stats: { happiness: 60, health: 70, smarts: 50, looks: 50, clout: 20 },
    traits: [], traitsAsked: false, achievements: {}, worldAchievements: [], counters: {}, blocked: {},
    fame: { verified: false, cancelled: false, cancelledAt: 0, negStreak: 0, posStreak: 0 },
    pendingCard: null, news: [], lastNewsAt: 0, activityLog: {},
    dmLog: true, // user DMs carry `logged` once a reaction covered them
    naps: 0, napTimes: [], wokeAt: 0, // each nap skips the world one day ahead (see worldTime)
  };
}

// Fill in fields added in later versions so old saves keep working.
function migrate(d) {
  d.characters ??= [];
  d.worlds ??= [];
  d.providers ??= [];
  d.activeProviderId ??= null;
  d.relationshipPresets ??= [];
  d.avatarReview ??= {};
  d.customAvatars ??= [];
  d.theme ??= 'midnight'; // your own theme; a character you play keeps theirs in c.theme
  for (const w of d.worlds) {
    w.npcEnabled ??= false;
    w.playAs ??= null;
    w.selfUser ??= null;
    w.askPlayAs ??= true;
    w.npcCount ??= 8;
    w.npcs ??= [];
    w.relationships ??= {};
    w.charRoles ??= {};
    w.charEdits ??= {};
    // Before 1.19 a relationship was keyed by the character alone and belonged to whoever you
    // played at the time. Key it by the pair, like DMs.
    for (const k of Object.keys(w.relationships)) {
      if (k.includes('|')) continue;
      const rel = w.relationships[k];
      delete w.relationships[k];
      w.relationships[dmKey(w.playAs && w.playAs !== k ? w.playAs : 'self', k)] ??= rel;
    }
    w.autoDm ??= {};
    w.dms ??= {};
    w.events ??= [];
    w.aiSinceUser ??= 0;
    w.bonds ??= {};
    w.log ??= [];
    w.stories ??= [];
    w.charStats ??= {};
    w.notificationsBy ??= {};
    // Before 1.12 the character you were playing kept their own id on what they'd posted.
    if (!w.meLabels) {
      if (w.playAs) {
        for (const s of w.squawks || []) {
          if (s.authorId === w.playAs) s.authorId = 'user';
          if (s.likedBy?.includes(w.playAs)) { s.liked = true; s.likedBy = s.likedBy.filter((x) => x !== w.playAs); }
        }
        for (const st of w.stories || []) {
          if (st.authorId === w.playAs) st.authorId = 'user';
          for (const c of st.comments || []) if (c.authorId === w.playAs) c.authorId = 'user';
        }
      }
      w.meLabels = true;
    }
    w.startDate ??= '';
    w.dayShift ??= 0;
    w.napTimes ??= Array(w.naps || 0).fill(0); // naps from before 1.10 count as long ago
    // DMs from before DM reactions existed count as already logged.
    if (!w.dmLog) for (const t of Object.values(w.dms)) for (const m of t) if (m.from === 'user') m.logged = true;
    // Before 1.9 a thread was keyed by the character, and from: 'user' meant whoever you played
    // at the time. Re-key it as a conversation between your current identity and that character.
    for (const k of Object.keys(w.dms)) {
      if (k.includes('|')) continue;
      const me = w.playAs && w.playAs !== k ? w.playAs : 'self';
      const t = w.dms[k];
      delete w.dms[k];
      for (const m of t) if (m.from === 'user') m.from = me; else m.logged = true; // AI-written: never react to it
      const into = (w.dms[dmKey(me, k)] ||= []);
      into.push(...t);
      into.sort((a, b) => a.createdAt - b.createdAt);
    }
    w.user.followers ??= 0;
    w.banner ??= null;
    w.icon ??= null;
    const life = newLife();
    for (const k of Object.keys(life)) w[k] ??= life[k];
    // Before 1.17 the only memories were event summaries.
    if (!w.memories) {
      w.memories = {};
      for (const e of w.events) if (e.done && e.summary) for (const id of [e.charId, ...(e.withIds || [])]) (w.memories[id] ||= []).push({ id: uid(), at: e.createdAt, text: e.summary, kind: e.quest ? 'quest' : 'event' });
    }
    const soc = newSociety();
    for (const k of Object.keys(soc)) w[k] ??= soc[k];
    for (const r of w.rooms) r.live = false; // a room cut off by closing the app
    w.stats = { ...life.stats, ...w.stats };
    w.fame = { ...life.fame, ...w.fame };
    for (const e of w.events) e.busy = false; // a call cut off by closing the app
    w.interaction = { ...defaultInteraction(), ...(w.interaction || {}) };
    w.user = { name: 'You', handle: 'you', bio: '', avatar: null, color: '#4c7dff', ...(w.user || {}) };
    w.squawks ??= [];
    w.notifications ??= [];
    w.characterIds ??= [];
  }
  return d;
}

// ---------- lookups ----------

const getWorld = (id) => Store.data.worlds.find((w) => w.id === id);
// A character as they are everywhere: their own profile, edited from Main menu → Characters.
const baseChar = (id) => Store.data.characters.find((c) => c.id === id);
// What can be changed about a character in one world only (the handle is the same everywhere).
const WORLD_CHAR_KEYS = ['name', 'avatar', 'banner', 'color', 'bio', 'followers', 'following', 'verified', 'personality', 'style', 'examples'];
// The world on screen, if any: characters look the way they are there.
const lensWorld = () => (typeof S !== 'undefined' && S.route?.worldId ? getWorld(S.route.worldId) : null);
// A character as they are in world w: their own profile with the edits made in that world on top.
// w defaults to the world on screen; pass it when working on a world you may not be looking at.
// The result is a copy when that world has edits, so change characters through baseChar.
function getChar(id, w = lensWorld()) {
  const c = baseChar(id), e = c && w?.charEdits?.[id];
  return e ? { ...c, ...e } : c;
}
const getProvider = (id) => Store.data.providers.find((p) => p.id === id);
const activeProvider = () => getProvider(Store.data.activeProviderId) || null;
const canSeeImages = () => Boolean(activeProvider()?.vision);
// The characters living in a world, besides the one you play. allChars also has the dead.
const allChars = (w) => w.characterIds.filter((id) => id !== w.playAs).map((id) => getChar(id, w)).filter(Boolean);
const isDead = (w, id) => Boolean(w.dead?.[id]);
const worldChars = (w) => allChars(w).filter((c) => !isDead(w, c.id));
// The world had characters and every one of them has died: you can only be yourself (or add more).
const everyoneDied = (w) => w.characterIds.some((id) => getChar(id)) && w.characterIds.every((id) => !getChar(id) || isDead(w, id));
const worldNpcs = (w) => (w.npcEnabled ? w.npcs : []);
const worldActors = (w) => [...worldChars(w), ...worldNpcs(w)];
// A character or NPC of this world, by id.
const getActor = (w, id) => (w.characterIds.includes(id) && getChar(id, w)) || w.npcs.find((n) => n.id === id) || getChar(id, w) || null;
const findSq = (w, id) => w.squawks.find((s) => s.id === id);
const childrenOf = (w, id) => w.squawks.filter((s) => s.parentId === id).sort((a, b) => a.createdAt - b.createdAt);
const replyCount = (w, id) => w.squawks.reduce((n, s) => n + (s.parentId === id ? 1 : 0), 0);

function ancestors(w, sq) {
  const chain = [];
  let cur = sq.parentId && findSq(w, sq.parentId);
  while (cur && chain.length < 50) { chain.unshift(cur); cur = cur.parentId && findSq(w, cur.parentId); }
  return chain;
}

// Display info for the author of a squawk: 'user' (whoever you play now), 'self' (your own
// profile, while you play a character) or a character / NPC id.
function author(w, id) {
  if (id === 'user') return { id: 'user', isUser: true, ...w.user, verified: Boolean((w.playAs && w.user.verified) || w.fame?.verified) };
  if (id === 'self') return { id: 'self', name: 'You', handle: 'you', color: '#4c7dff', ...(w.selfUser || {}), verified: false };
  const c = getActor(w, id);
  if (c) return c;
  return { id, missing: true, name: 'Deleted account', handle: 'deleted', color: '#333639', verified: false };
}

function findByHandle(w, handle) {
  const h = String(handle).toLowerCase();
  if (w.user.handle.toLowerCase() === h) return 'user';
  if (w.playAs && w.selfUser?.handle?.toLowerCase() === h) return 'self';
  return worldActors(w).find((c) => c.handle.toLowerCase() === h)?.id || null;
}

function addSquawk(w, fields) {
  const sq = {
    id: uid(), authorId: 'user', text: '', image: null, parentId: null, createdAt: Date.now(),
    likes: 0, resquawks: 0, views: 0, liked: false, resquawked: false, bookmarked: false, likedBy: [],
    ...fields,
  };
  w.squawks.push(sq);
  Store.save();
  return sq;
}

function deleteSquawk(w, id) {
  // Remove the squawk and its whole reply tree.
  const doomed = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of w.squawks) if (s.parentId && doomed.has(s.parentId) && !doomed.has(s.id)) { doomed.add(s.id); grew = true; }
  }
  w.squawks = w.squawks.filter((s) => !doomed.has(s.id));
  w.notifications = w.notifications.filter((n) => !doomed.has(n.squawkId));
  Store.save();
}

function notify(w, type, actorId, squawkId) {
  w.notifications.push({ id: uid(), type, actorId, squawkId, createdAt: Date.now(), read: false });
  if (w.notifications.length > 500) w.notifications.splice(0, w.notifications.length - 500);
  Store.save();
}

function deleteCharacter(id) {
  const d = Store.data;
  d.characters = d.characters.filter((c) => c.id !== id);
  for (const w of d.worlds) {
    if (w.playAs === id) setPlayAs(w, null);
    w.characterIds = w.characterIds.filter((x) => x !== id);
  }
  Store.save();
}

// The user did something: the world may keep generating squawks again.
function userActed(w) {
  S.lastInteraction = Date.now();
  if (w && w.aiSinceUser) { w.aiSinceUser = 0; Store.save(); }
}

// Undo: a copy of the world taken right before each of your actions (kept in memory, not saved).
// Undoing swaps the copy back in, so AI work still running for the undone action lands on the
// old object and is dropped; queued AI jobs from before the undo are skipped (see Engine.enqueue).
const Undo = {
  stacks: {}, // worldId -> [{ label, snap }]
  epoch: 0,
  // label finishes "Undo …" ("your squawk"); restore() runs after undoing, e.g. to refill a draft.
  mark(w, label, restore = null) {
    if (!w) return;
    const s = (this.stacks[w.id] ||= []);
    s.push({ label, restore, snap: JSON.stringify(w) });
    if (s.length > 10) s.shift();
    updateUndoButtons();
  },
  clear(w) { if (w) delete this.stacks[w.id]; },
  last(w) { return (w && this.stacks[w.id]?.at(-1)) || null; },
  undo(w) {
    const e = this.stacks[w.id]?.pop();
    const i = Store.data.worlds.indexOf(w);
    if (!e || i < 0) return null;
    const back = JSON.parse(e.snap);
    for (const ev of back.events) ev.busy = false;
    Store.data.worlds[i] = back;
    this.epoch++;
    Store.save();
    e.restore?.(back);
    return e;
  },
};

// ---------- the world's calendar ----------
// A world can start on any date (startDate, 'YYYY-MM-DD'). Its clock runs on from there with
// real time, plus a day for every nap. worldTime() maps a real timestamp to the world's clock.

const DAY_MS = 86_400_000;
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

function worldTime(w, ts = Date.now()) {
  const naps = (w.napTimes || []).filter((t) => t <= ts).length;
  return ts + ((w.dayShift || 0) + naps) * DAY_MS;
}
const worldDate = (w) => new Date(worldTime(w)).toDateString();
const worldDay = (w) => (w.naps || 0) + 1;

// The dayShift that makes today `date` in this world (0 for no date: the real calendar).
function dayShiftFor(w, date) {
  if (!date) return 0;
  const target = new Date(date + 'T00:00').getTime();
  if (Number.isNaN(target)) return 0;
  return Math.round((target - startOfDay(Date.now())) / DAY_MS) - (w.napTimes || []).length;
}

const budgetLeft = (w) => !w.interaction.maxAiSquawks || w.aiSinceUser < w.interaction.maxAiSquawks;

// Relationships you set are kept per pair of people ('self' = your own profile, or a character id),
// like DMs: the one you set while playing A is between A and that character, so playing C gives
// C its own. Between two characters it also names what their lives made of them (w.charRels).
// relationshipOf: theirs with whoever you play now. While you play a character and haven't set
// one, it's what their lives made of the two of them (auto).
function relationshipOf(w, charId, me = meId(w)) {
  const own = w.relationships[dmKey(me, charId)];
  if (own) return own;
  const r = me !== 'self' && w.charRels?.[dmKey(me, charId)];
  return r?.kind ? { name: relLabel(r.kind), description: r.note || '', auto: true } : null;
}

// What two people are to each other, for showing: "best friends" → "Best friends"; a name you
// typed stays as you typed it.
const relLabel = (kind) => { const k = String(kind || ''); return k && k[0].toUpperCase() + k.slice(1); };

// rel: { name, description, score } (score: how two characters feel about each other), or null to
// drop the one you set.
function setRelationship(w, a, b, rel) {
  const key = dmKey(a, b);
  if (!rel) { delete w.relationships[key]; return; }
  w.relationships[key] = { name: String(rel.name).trim().slice(0, 40), description: String(rel.description || '').trim().slice(0, 1000) };
  if (a === 'self' || b === 'self') return;
  const r = (w.charRels[key] ||= { kind: '', score: 0, note: '', updatedAt: 0 });
  r.kind = w.relationships[key].name;
  if (rel.score != null) r.score = clamp(Math.round(Number(rel.score)) || 0, -100, 100);
  r.updatedAt = Date.now();
}

// Who a character is in this particular world (World settings), on top of who they are anywhere.
const charRole = (w, id) => String(w.charRoles?.[id] || '').trim();

// DMs are stored per pair of people ('self' = your own profile, or a character id), so a
// conversation stays the same whoever you play as; each side sees it from their point of view.
// m.from is the sender's id; read is whether the receiver has seen it.
const meId = (w) => w.playAs || 'self';
const dmKey = (a, b) => [a, b].sort().join('|');
const fromMe = (w, m) => m.from === meId(w);
function dmThread(w, charId) { return (w.dms[dmKey(meId(w), charId)] ||= []); }
const dmPeek = (w, charId) => w.dms[dmKey(meId(w), charId)] || [];
const unreadDms = (w) => worldChars(w).reduce((n, c) => n + dmPeek(w, c.id).filter((m) => !fromMe(w, m) && !m.read).length, 0);

// ---------- money ----------
// Everyone has a wallet: you ('user' = whoever you play now, kept under their own id) and every
// character. A character you haven't met yet starts with money that fits them.

const currencyName = (w) => String(w.interaction?.currency || '').trim() || 'Cash';
const fmtCash = (w, n) => `${Math.round(n).toLocaleString('en')} ${currencyName(w)}`;
const walletId = (w, id) => (id === 'user' ? meId(w) : id);

function cashOf(w, id) {
  const k = walletId(w, id);
  w.wallets ||= {};
  return (w.wallets[k] ??= k === 'self' ? 100 : seedCash(getChar(k)));
}

// Adds (or takes, if negative) money; never below zero. Returns what actually changed.
function addCash(w, id, n) {
  const before = cashOf(w, id);
  w.wallets[walletId(w, id)] = Math.max(0, Math.round(before + (Number(n) || 0)));
  return w.wallets[walletId(w, id)] - before;
}

function seedCash(c) {
  if (!c) return 100;
  const roll = seededRoll(c.id + ':cash');
  return c.verified ? roll(2000, 18000) : roll(40, 1500);
}

// ---------- NPC avatar pool ----------

const Avatars = {
  bundled: [], // [{ file, alt, topic, source }]
  async load() {
    const res = await window.squawk.listAvatars();
    this.bundled = res.ok ? res.value : [];
  },
  src: (file) => `../assets/avatars/${file}`,
  // Everything NPCs may use: bundled pictures that weren't declined, plus uploads.
  usable() {
    const review = Store.data.avatarReview;
    return [...this.bundled.filter((a) => review[a.file] !== 'declined').map((a) => this.src(a.file)), ...Store.data.customAvatars];
  },
};

// How a character currently feels about the user (0-100), plus their status and last thought.
// affinity runs from -100 (hates you) through 0 (neutral) to +100 (adores you).
function bondOf(w, charId) {
  const b = (w.bonds[charId] ||= { affinity: 0, status: '', thought: '', updatedAt: 0 });
  if (b.affinity === undefined) { b.affinity = b.score !== undefined ? (b.score - 50) * 2 : 0; delete b.score; } // pre-1.3 saves used 0-100
  return b;
}

const fmtAffinity = (a) => `${a > 0 ? '+' : ''}${Math.round(a)}%`;

function feelingLabel(a) {
  if (a <= -70) return 'hates you';
  if (a <= -35) return 'dislikes you';
  if (a <= -10) return 'wary of you';
  if (a < 10) return 'neutral';
  if (a < 35) return 'likes you';
  if (a < 70) return 'close to you';
  return 'adores you';
}

// ---------- difficulty & chaos ----------

const DIFFICULTY = {
  easy: { label: 'Easy', gain: 1.6, hit: 0.5, text: 'Forgiving. Characters warm up quickly, shrug off mistakes, and followers come easily.' },
  normal: { label: 'Normal', gain: 1, hit: 1, text: 'Balanced. Good and bad moves both matter about as much as in real life.' },
  hard: { label: 'Hard', gain: 0.6, hit: 1.6, text: 'Unforgiving. Characters hold grudges, trust is slow to earn, followers are hard to win and quick to leave.' },
  brutal: { label: 'Brutal', gain: 0.35, hit: 2.3, text: 'Merciless. Every slip is remembered, drama escalates, and approval is rare.' },
};

const CHAOS = {
  1: { label: 'Grounded', text: 'Completely realistic and mundane. People behave believably and nothing strange happens.' },
  2: { label: 'Realistic', text: 'Realistic, with ordinary everyday drama and humour.' },
  3: { label: 'Lively', text: 'Mostly realistic but lively: gossip, petty feuds, the occasional surprising twist.' },
  4: { label: 'Wild', text: 'Dramatic and over the top: big reactions, wild coincidences, escalating feuds.' },
  5: { label: 'Absurd', text: 'Surreal and absurd: bizarre events, ridiculous logic, chaotic energy. Characters still stay true to who they are.' },
};

const difficultyOf = (w) => DIFFICULTY[w.interaction.difficulty] || DIFFICULTY.normal;
const chaosOf = (w) => CHAOS[w.interaction.chaos] || CHAOS[3];

// Tone block added to every AI prompt for this world.
function worldTone(w) {
  const c = chaosOf(w), d = difficultyOf(w);
  return `## Tone of this world
Chaos (${c.label}): ${c.text}
Difficulty (${d.label}): ${d.text}`;
}

// ---------- playing as a character ----------
// w.user is always the identity you post with. Playing as a character copies that
// character's identity into w.user (and keeps your own profile in w.selfUser).

function playAsIdentity(c, followers, role = '') {
  return { name: c.name, handle: c.handle, bio: c.bio || '', avatar: c.avatar || null, banner: c.banner || null, color: c.color,
    persona: [c.personality, role && `In this world: ${role}`].filter(Boolean).join(' '), verified: Boolean(c.verified), followers: followers ?? c.followers ?? 0 };
}

// ---------- grief ----------
// Losing someone close caps a person's happiness for as long as they're dead (bring them back and it
// lifts). That's you and every character in the world: each grieves on their own. The closer they
// were, the lower the cap: +20% → at most 70%, +50% → 60%, +80% → 50%, and on in between and beyond
// (about 43% at +100%). Closeness is how the dead felt about you (or, between two characters, what
// their lives made of them), or at least what they were: friends count as +20%, best friends +50%,
// lovers +80%. Mourning and meditating ease it: each raises the cap (w.dead[id].healed, per
// mourner) until it's gone. What the cap took is kept (w.dead[id].griefs, per person) so it can be
// given back.
const GRIEF_FLOORS = [
  [/lover|dating|partner|couple|married|spouse|girlfriend|boyfriend|wife|husband|sweetheart/i, 80],
  [/best ?friend/i, 50],
  [/friend/i, 20],
];
function closenessTo(w, charId, me = meId(w)) {
  // How they felt about you (w.bonds) counts for you, whoever you play; not for the characters you don't.
  let c = me === 'self' || me === meId(w) ? (w.bonds?.[charId] ? bondOf(w, charId).affinity : 0) : -100;
  if (me !== 'self') c = Math.max(c, w.charRels?.[dmKey(me, charId)]?.score ?? -100); // a character: what their lives made of them
  const name = relationshipOf(w, charId, me)?.name || '';
  const floor = GRIEF_FLOORS.find(([re]) => re.test(name));
  return floor ? Math.max(c, floor[1]) : c;
}
const griefCapFor = (closeness) => (closeness < 20 ? 100 : Math.round(70 - (Math.min(closeness, 100) - 20) / 3));
// Everyone a person (you, whoever you play, by default) is grieving, lowest cap first: [{ cap, charId }].
function griefsOf(w, me = meId(w)) {
  if (isDead(w, me)) return [];
  return Object.keys(w.dead || {}).filter((id) => id !== me && w.characterIds.includes(id))
    .map((id) => ({ cap: Math.min(100, griefCapFor(closenessTo(w, id, me)) + (w.dead[id].healed?.[me] || 0)), charId: id }))
    .filter((g) => g.cap < 100).sort((a, b) => a.cap - b.cap);
}
// The grief that caps someone's happiness: { cap, charId }, or null.
const griefOf = (w, me = meId(w)) => griefsOf(w, me)[0] || null;
const happinessMax = (w, me = meId(w)) => griefOf(w, me)?.cap ?? 100;
// Eases someone's grief for one person (or everyone, with no id) by `points` of cap. Returns what
// changed: [{ charId, from, to }] (to is 100 once it's gone). A character you don't play can't
// cheer themselves up, so what grief took from them comes back as far as the new cap allows.
function easeGrief(w, points, charId = null, me = meId(w)) {
  return griefsOf(w, me).filter((g) => !charId || g.charId === charId).map((g) => {
    const d = w.dead[g.charId];
    (d.healed ||= {})[me] = (d.healed[me] || 0) + points;
    if (me !== meId(w)) giveBackGrief(w, d, me);
    return { charId: g.charId, from: g.cap, to: griefsOf(w, me).find((x) => x.charId === g.charId)?.cap ?? 100 };
  });
}
// Brings someone's happiness down to their cap; returns how much it fell. keep: grief took it, so
// it's kept to give back (not for happiness you were just about to gain).
function capHappiness(w, me = meId(w), st = statsOf(w, me), keep = false) {
  const g = griefOf(w, me), fell = g ? Math.max(0, st.happiness - g.cap) : 0;
  st.happiness -= fell;
  if (fell && keep) { const d = w.dead[g.charId]; (d.griefs ||= {})[me] = (d.griefs[me] || 0) + fell; }
  return fell;
}
// Right after a death: everyone left who was close to them takes the blow. Returns { [id]: fell }.
function griefStrikes(w) {
  const fell = {};
  if (!w.stats) return fell;
  for (const id of new Set(['self', meId(w), ...w.characterIds])) {
    const f = !isDead(w, id) && capHappiness(w, id, undefined, true);
    if (f) fell[id] = f;
  }
  return fell;
}
// What grief over a death (d, from w.dead) took from someone, given back as far as their cap allows
// now (all of it once the dead are back). Returns how much came back.
function giveBackGrief(w, d, id) {
  const taken = d.griefs?.[id];
  if (!taken) return 0;
  const st = statsOf(w, id), back = Math.max(0, Math.min(taken, happinessMax(w, id) - st.happiness));
  st.happiness += back;
  d.griefs[id] -= back;
  return back;
}
// The dead are back (or never died): everyone gets back what grieving them took, as far as any
// other grief allows (what that one holds back, it keeps to give back in turn).
function liftGrief(w, d) {
  if (d.grief && !d.griefs) d.griefs = { [d.grief.me]: d.grief.fell }; // 1.24-1.25 kept only yours
  for (const id of Object.keys(d.griefs || {})) {
    giveBackGrief(w, d, id);
    const left = d.griefs[id], g = left > 0 && griefOf(w, id);
    if (g) { const o = w.dead[g.charId]; (o.griefs ||= {})[id] = (o.griefs[id] || 0) + left; }
  }
}

// ---------- stats per person ----------
// w.stats belong to whoever you play right now ('self' or a character); everyone else's are kept
// in w.charStats. A character you haven't played yet gets stats made up from who they are.

// The same numbers every time for the same seed: lo + 0..span.
function seededRoll(seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return (lo, span) => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; return lo + (h % (span + 1)); };
}

function seedStats(c) {
  const base = newLife().stats;
  if (!c) return { ...base };
  const roll = seededRoll(c.id + c.handle);
  const fame = c.verified ? 45 : Math.min(40, Math.round(Math.log10((c.followers || 0) + 1) * 9));
  return { happiness: roll(30, 50), health: roll(40, 50), smarts: roll(30, 55), looks: roll(30, 55), clout: clamp(roll(5, 25) + fame, 0, 100) };
}

function statsOf(w, id) {
  if (id === 'user' || id === meId(w)) return w.stats;
  w.charStats ||= {};
  const st = (w.charStats[id] ||= seedStats(getChar(id)));
  if (w.dead) capHappiness(w, id, st, true); // grieving someone, even if their stats were made up just now
  return st;
}

// Put away the stats of who you were and take out the stats of who you become.
function swapStats(w, fromId, toId) {
  if (!w.stats || (fromId || 'self') === (toId || 'self')) return;
  w.charStats ||= {};
  w.charStats[fromId || 'self'] = w.stats;
  w.stats = w.charStats[toId || 'self'] || seedStats(toId ? getChar(toId) : null);
  delete w.charStats[toId || 'self'];
}

// In squawks, stories and likes, 'user' always means whoever you play right now. On a switch,
// what the old you made goes back under their own id ('self' for your own profile) and what
// the new character made becomes yours, so you keep seeing a character's squawks as theirs.
function relabelMe(w, fromId, toId) {
  const from = fromId || 'self', to = toId || 'self';
  const swap = (id) => (id === 'user' ? from : id === to ? 'user' : id);
  for (const s of w.squawks || []) {
    s.authorId = swap(s.authorId);
    const likedBy = (s.likedBy || []).filter((x) => x !== to);
    if (s.liked) likedBy.push(from); // your like is a flag; everyone else's are listed
    s.liked = (s.likedBy || []).includes(to);
    s.likedBy = likedBy;
  }
  for (const st of w.stories || []) {
    st.authorId = swap(st.authorId);
    for (const c of st.comments || []) c.authorId = swap(c.authorId);
  }
  // Notifications are about your squawks, so each person keeps their own.
  if (w.notifications) {
    w.notificationsBy ||= {};
    w.notificationsBy[from] = w.notifications;
    w.notifications = w.notificationsBy[to] || [];
    delete w.notificationsBy[to];
  }
}

// Everything that belongs to "you" moves to the new you.
function switchIdentity(w, fromId, toId) {
  if ((fromId || 'self') === (toId || 'self')) return;
  swapStats(w, fromId, toId);
  relabelMe(w, fromId, toId);
  if (toId && w.pendingCard?.charId === toId) w.pendingCard = null; // a choice card about meeting the character you now are
}

function setPlayAs(w, charId) {
  charId = charId || null;
  if (charId && !getChar(charId)) charId = null;
  if (w.playAs === charId) return;
  if (Store.data.worlds.includes(w)) Undo.clear(w); // undoing past the switch would switch you back (a draft changes nothing yet)
  switchIdentity(w, w.playAs, charId);
  if (w.playAs) {
    // Followers earned while playing them stay with them: in this world if their followers were edited here.
    const e = w.charEdits?.[w.playAs];
    if (e && 'followers' in e) e.followers = w.user.followers;
    else if (baseChar(w.playAs)) baseChar(w.playAs).followers = w.user.followers;
  } else {
    w.selfUser = { ...w.user };
  }
  w.playAs = charId;
  w.user = charId ? playAsIdentity(getChar(charId, w), undefined, charRole(w, charId)) : { ...(w.selfUser || w.user), persona: '', verified: false };
  if (w.stats && w.dead) capHappiness(w, undefined, undefined, true); // whoever you are now may be grieving someone
}

// Keep the copied identity up to date if the character was edited.
function syncPlayAs(w) {
  if (!w.playAs) return;
  const c = getChar(w.playAs, w);
  if (!c || !w.characterIds.includes(w.playAs)) { setPlayAs(w, null); return; }
  w.user = playAsIdentity(c, w.user.followers, charRole(w, c.id));
}
