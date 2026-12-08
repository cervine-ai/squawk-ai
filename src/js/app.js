// App state, routing, engine events, background activity and boot.

const S = {
  route: { screen: 'menu', tab: 'worlds' },
  stack: [],          // back stack inside a world
  draft: null,        // object being edited (world / character / connection / profile)
  compose: {},        // composer drafts by id
  keyStatus: {},      // providerId -> has saved key
  models: {},         // providerId -> fetched model ids
  feedCutoff: 0,      // home feed shows AI squawks up to this time; newer ones wait behind the pill
  enteredWorld: null,
  autoPaused: null,   // error message when background activity was paused
  lastInteraction: Date.now(),
  modalRedraw: null,
  eventId: null,      // event shown in the event modal
  eventDraft: '',     // what the user is typing in an event
};

function go(route) {
  closePopover();
  document.body.classList.remove('drawer-open');
  if (route.screen !== 'world') S.enteredWorld = null;
  S.route = route;
  render();
  window.scrollTo(0, route.scrollY || 0);
}

function render() {
  const r = S.route;
  Activity.sync();
  Theme.sync(); // the theme of whoever you are on this screen
  if (r.screen === 'world') return renderWorld();
  const app = $('#app');
  app.className = 'menu-app';
  if (r.screen === 'worldEdit') app.innerHTML = worldEditHTML();
  else if (r.screen === 'worldDanger') app.innerHTML = dangerZoneHTML();
  else if (r.screen === 'charEdit') app.innerHTML = charEditHTML();
  else if (r.screen === 'providerEdit') app.innerHTML = providerEditHTML();
  else app.innerHTML = menuHTML();
  document.title = 'Squawk AI';
}

// Re-render after a draft change: the open modal if it owns the draft, else the page.
function redraw() {
  if (S.modalRedraw) S.modalRedraw(); else render();
}

const inWorld = (id) => S.route.screen === 'world' && S.route.worldId === id;

// Events from the engine.
function emit(type, p) {
  if (type === 'typing') { if (inWorld(p.worldId)) updateTyping(); return; }
  if (type === 'squawk' || type === 'stats') { if (inWorld(p.worldId)) refreshWorld(); return; }
  if (type === 'ai-ok') { if (p.auto) Activity.failures = 0; return; }
  if (type === 'log') {
    if (!inWorld(p.worldId)) return;
    const w = getWorld(p.worldId);
    const last = w.log.at(-1);
    if (S.route.view !== 'log' && last && !last.quiet) {
      const moved = last.entries.filter((e) => e.delta).map((e) => `${getChar(e.charId)?.name || '?'} ${e.delta > 0 ? '+' : ''}${e.delta}`);
      if (last.followers) moved.push(`${last.followers > 0 ? '+' : ''}${last.followers} followers`);
      if (moved.length) toast('Feelings: ' + moved.join(', '));
    }
    refreshWorld();
    return;
  }
  if (type === 'story') {
    if (!inWorld(p.worldId)) return;
    if (S.story) drawStory(); else refreshWorld();
    return;
  }
  if (type === 'npcs') { if (inWorld(p.worldId)) refreshWorld(); return; }
  if (type === 'card') {
    if (!inWorld(p.worldId)) return;
    if (!$('#modal-root').firstChild) openCard(); else toast('Something happened in your life. Check Home to decide.');
    refreshWorld();
    return;
  }
  if (type === 'event') {
    if (!inWorld(p.worldId)) return;
    if (S.eventId === p.eventId) drawEvent();
    if (S.route.view === 'messages' && S.route.dmId) refreshWorld(); // quest cards in the chat
    return;
  }
  if (type === 'group') {
    if (!inWorld(p.worldId)) return;
    const viewing = S.route.view === 'messages' && S.route.groupId === p.groupId;
    const g = p.groupId && getWorld(p.worldId).groups.find((x) => x.id === p.groupId);
    if (g && p.fromChar && !viewing && (document.hasFocus() || window.squawk.mobile)) toast(`New messages in ${Groups.groupName(getWorld(p.worldId), g)}`);
    refreshWorld();
    return;
  }
  if (type === 'society') { if (inWorld(p.worldId)) refreshWorld(); return; }
  if (type === 'dm') {
    if (!inWorld(p.worldId)) return;
    const viewing = S.route.view === 'messages' && S.route.dmId === p.charId;
    if (p.fromChar && !viewing && (document.hasFocus() || window.squawk.mobile)) toast(`New message from ${getChar(p.charId)?.name || 'someone'}`);
    refreshWorld();
    return;
  }
  if (type === 'ai-error') {
    const msg = p.error?.message || String(p.error);
    console.warn('AI error:', msg);
    if (!p.auto) return toast(msg, 'error');
    if (++Activity.failures >= 2) {
      S.autoPaused = msg;
      Activity.schedule();
      toast('Background activity paused: ' + msg, 'error');
      if (S.route.screen === 'world') refreshWorld();
    }
  }
}

// ---------- background activity ----------

const IDLE_LIMIT = 10 * 60_000; // stop spending API calls when nobody is around

// While the event sheet is open on the new-event setup or an unfinished event, the rest of the
// world holds still; it picks up again when the sheet closes or the event ends.
function eventHolds() {
  if (S.route.screen !== 'world' || !$('#modal-root .modal.event-modal')) return false;
  if (!S.eventId) return true;
  const ev = curWorld()?.events.find((e) => e.id === S.eventId);
  return Boolean(ev && !ev.done);
}

const Activity = {
  timer: null,
  worldId: null,
  failures: 0,

  sync() {
    const id = S.route.screen === 'world' ? S.route.worldId : null;
    if (id !== this.worldId) { this.worldId = id; this.failures = 0; S.autoPaused = null; }
    this.schedule();
  },

  schedule() {
    clearTimeout(this.timer);
    const w = this.worldId && getWorld(this.worldId);
    const ms = w && ACTIVITY[w.interaction.activity]?.ms;
    if (!ms || S.autoPaused || !activeProvider()) return;
    this.timer = setTimeout(() => this.fire(), ms * rand(0.6, 1.4));
  },

  async fire() {
    const onScreen = window.squawk.mobile ? document.visibilityState === 'visible' : document.hasFocus();
    const active = onScreen && Date.now() - S.lastInteraction < IDLE_LIMIT;
    const w = getWorld(this.worldId);
    if (eventHolds()) return this.schedule();
    if (active && w && budgetLeft(w) && Engine.idle()) await Engine.tick(this.worldId, { auto: true });
    else if (w && !budgetLeft(w) && S.route.screen === 'world') refreshWorld();
    this.schedule();
  },
};

// ---------- input wiring ----------

document.addEventListener('input', (e) => {
  const t = e.target;
  S.lastInteraction = Date.now();
  if (t.dataset.bind && S.draft) {
    const v = t.type === 'checkbox' ? t.checked : t.value;
    if (S.route.screen === 'charEdit') {
      CharUndo.typed(t.dataset.bind);
      const u = $('[data-act="char-undo"]');
      if (u) u.disabled = false;
    }
    setPath(S.draft, t.dataset.bind, v);
    const ai = $(`[data-ai-label="${t.dataset.bind}"]`);
    if (ai) ai.textContent = aiFieldLabel(t.dataset.bind); // "Generate" for an empty box, "Rephrase" once it has text
    if (t.dataset.bind === 'interaction.attitudeText') {
      S.draft.interaction.attitude = 'custom';
      $$('[data-act="attitude"]').forEach((b) => b.classList.toggle('on', b.dataset.k === 'custom'));
    }
    return;
  }
  if (t.dataset.composerText) {
    S.compose[t.dataset.composerText].text = t.value;
    updateComposer(t.dataset.composerText);
    return;
  }
  if (t.id === 'event-input') { S.eventDraft = t.value; return; }
  if (t.id === 'ev-premise') { S.evSetup.premise = t.value; return; }
  if (t.id === 'ev-edit-text') { S.evEdit.text = t.value; return; }
  if (t.id === 'story-input') { S.story.draft = t.value; return; }
  if (t.id === 'dm-input' || t.id === 'group-input' || t.id === 'room-input') {
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight, 200) + 'px';
    return;
  }
  if (t.id === 'explore-q') {
    S.route.query = t.value;
    refreshWorld();
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  const act = t.dataset.actChange;
  if (act === 'preset') onPresetChange(t.value);
  if (act === 'auto-dm') setAutoDm(t.dataset.id, t.checked);
  if (act === 'activity') {
    const w = curWorld();
    w.interaction.activity = t.value;
    Store.save();
    S.autoPaused = null;
    Activity.failures = 0;
    Activity.schedule();
    refreshWorld();
  }
});

document.addEventListener('keydown', (e) => {
  S.lastInteraction = Date.now();
  const t = e.target;
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && t.dataset.composerText) {
    e.preventDefault();
    submitComposer(t.dataset.composerText);
  }
  if (e.key === 'Enter' && !e.shiftKey && t.id === 'dm-input') { e.preventDefault(); sendDm(); }
  if (e.key === 'Enter' && !e.shiftKey && t.id === 'group-input') { e.preventDefault(); sendGroup(); }
  if (e.key === 'Enter' && !e.shiftKey && t.id === 'room-input') { e.preventDefault(); sayInRoom(); }
  if (e.key === 'Enter' && !e.shiftKey && t.id === 'how-text' && !window.squawk.mobile) { e.preventDefault(); ACTIONS['how-go'](); }
  // On a phone the keyboard's Enter key adds a line break; "Do it" sends.
  if (e.key === 'Enter' && !e.shiftKey && t.id === 'event-input' && !window.squawk.mobile) { e.preventDefault(); ACTIONS['event-act'](); }
  if (e.key === 'Enter' && t.id === 'story-input') { e.preventDefault(); sendStoryComment(); }
  if (e.key === 'Enter' && !e.shiftKey && t.id === 'rel-how' && !window.squawk.mobile) { e.preventDefault(); ACTIONS['rel-go'](); }
  if (e.key === 'Enter' && t.id === 'side-q') {
    const q = t.value.trim();
    S.stack.push({ ...S.route, scrollY: window.scrollY });
    go({ screen: 'world', worldId: S.route.worldId, view: 'explore', query: q });
    setTimeout(() => $('#explore-q')?.focus(), 0);
  }
});

document.addEventListener('mousemove', () => { S.lastInteraction = Date.now(); }, { passive: true });
// Pause a story while its reply box is focused.
document.addEventListener('focusin', (e) => { if (e.target.id === 'story-input') scheduleStory(); });
document.addEventListener('focusout', (e) => { if (e.target.id === 'story-input') setTimeout(scheduleStory, 0); });

document.addEventListener('touchstart', () => { S.lastInteraction = Date.now(); }, { passive: true });

// Keep relative timestamps fresh.
setInterval(() => { if (S.route.screen === 'world' && !getSelection().toString()) refreshWorld(); }, 30_000);

// Flush pending saves when closing.
window.addEventListener('beforeunload', () => { if (Store._timer) Store.saveNow(); });

// ---------- boot ----------

(async function boot() {
  await Store.load();
  await Avatars.load();
  const ids = Store.data.providers.map((p) => p.id);
  const ks = await window.squawk.keyStatus(ids);
  if (ks.ok) S.keyStatus = ks.value;
  render();
  Updater.whatsNew();
})();
