// Relationships, direct messages and in-person events.

// ---------- relationships ----------
// Kept per pair of people (see setRelationship in store.js): a character's with you (whoever you
// play now), or between two characters. Yours while playing A belongs to A and that character.

function relationshipRowHTML(w, c) {
  const rel = relationshipOf(w, c.id);
  return `
  <div class="rel-box">
    <button class="rel-pill" data-act="edit-rel" data-a="${meId(w)}" data-b="${c.id}">${I.heart}<span>Relationship with ${w.playAs ? `you (${esc(w.user.name)})` : 'you'}: <b>${esc(rel?.name || 'World default')}</b>${rel?.auto ? ' <small class="muted">from their lives</small>' : ''}</span><span class="rel-change">Change</span></button>
    ${rel?.description ? `<p class="rel-desc">${esc(rel.description)}</p>` : ''}
    ${feelingsHTML(w, c)}
    ${isDead(w, c.id) ? '' : relActionsHTML(w, c)}
    <label class="switch-row">
      <span><b>Can message you first</b><small>${esc(c.name)} may send you DMs on their own.</small></span>
      <input type="checkbox" class="switch" data-act-change="auto-dm" data-id="${c.id}" ${w.autoDm[c.id] ? 'checked' : ''}>
    </label>
  </div>`;
}

const relPresets = () => [...RELATIONSHIPS, ...Store.data.relationshipPresets.map((p) => ({ ...p, custom: true }))];
// One side of a relationship: 'self' is your own profile, anything else a character.
const relPerson = (w, id) => (id === 'self' ? (w.playAs ? { name: 'You', handle: 'you', ...w.selfUser } : w.user) : getChar(id));
const relIsYours = (w, d) => d.a === meId(w); // you and a character, rather than two characters

// What the editor starts with for the pair a & b (b may still be unpicked).
function relDraft(w, a, b) {
  const own = b && w.relationships[dmKey(a, b)], r = b && a !== 'self' && Society.relOf(w, a, b);
  return { a, b, name: own?.name || (r ? relLabel(r.kind) : ''), description: own?.description || '', score: r?.score ?? 0, savePreset: false };
}

// data-a / data-b: the two people (data-b missing: pick who). Your own side always goes first.
ACTIONS['edit-rel'] = (el) => {
  const w = curWorld();
  let { a, b = '' } = el.dataset;
  if (b === meId(w)) [a, b] = [b, a];
  S.draft = relDraft(w, a, b);
  S.modalRedraw = drawRelModal;
  drawRelModal();
};

ACTIONS['rel-with'] = (el) => {
  S.draft = relDraft(curWorld(), S.draft.a, el.dataset.id);
  drawRelModal();
};

function drawRelModal() {
  const w = curWorld();
  const d = S.draft;
  const yours = relIsYours(w, d);
  const a = relPerson(w, d.a), b = d.b && getChar(d.b);
  const set = b && w.relationships[dmKey(d.a, d.b)];
  const title = !b ? `${a.name}'s relationship with…` : yours ? `Relationship with ${b.name}` : `${a.name} & ${b.name}`;
  const others = w.characterIds.filter((id) => id !== d.a).map((id) => getChar(id, w)).filter(Boolean);
  const body = !b ? `
      <p class="muted">Who with?</p>
      <div class="rel-who">${others.map((o) => `<button class="rel-who-btn" data-act="rel-with" data-id="${o.id}">${avatarHTML(o, 32)}<span><b>${esc(o.name)}</b>${o.id === w.playAs ? '<small class="muted">you</small>' : Society.relOf(w, d.a, o.id) ? `<small class="muted">${esc(relLabel(Society.relOf(w, d.a, o.id).kind))}</small>` : ''}</span></button>`).join('') || '<p class="muted">There is nobody else in this world.</p>'}</div>`
    : `
      ${yours && w.playAs ? `<p class="muted">This is between ${esc(a.name)}, who you play now, and ${esc(b.name)}. When you play someone else, they have their own relationship with ${esc(b.name)}.</p>` : ''}
      ${!yours ? `<p class="muted">${esc(a.name)} and ${esc(b.name)} remember this, and it colours how they talk about each other. Their lives keep changing how they feel, but not what you call it.</p>` : ''}
      ${yours ? `<div class="field"><span>Presets</span><div class="chips">${relPresets().map((p, i) =>
        `<button class="chip ${p.name === d.name ? 'on' : ''}" data-act="rel-preset" data-i="${i}">${esc(p.name)}${p.custom ? `<span class="chip-x" data-act="rel-del" data-name="${esc(p.name)}" title="Delete this preset">×</span>` : ''}</button>`).join('')}</div></div>` : ''}
      ${field('Relationship name', 'name', { placeholder: yours ? 'e.g. Secret admirer, Ex, Business partner, Nemesis' : 'e.g. Best friends, Rivals, Siblings, Exes, Mentor and student', max: 40 })}
      ${field('Description', 'description', { type: 'textarea', rows: 4, placeholder: yours ? 'How do they feel about you and treat you? Or leave this empty: the AI writes it when you save.' : 'How do they feel about and treat each other? Or leave this empty: the AI writes it when you save.' })}
      <div class="rel-ai"><button class="btn ghost sm" data-act="rel-ai">${I.sparkle}<span>Write description with AI</span></button><span id="rel-ai-status" class="muted"></span></div>
      ${yours ? checkbox('Save as a reusable preset', 'savePreset', 'Adds it to the preset chips for every character.')
        : field('How they feel about each other', 'score', { type: 'number', hint: 'From -100 (hate) through 0 to +100 (love).' })}`;
  const html = `
    <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>${esc(title)}</h2></div>
    <div class="modal-body">${body}</div>
    ${b ? `<div class="modal-foot">
      ${set ? `<button class="btn ghost sm" data-act="rel-clear">${yours && !w.playAs ? 'Reset to world default' : 'Let their lives decide'}</button>` : ''}
      <span class="grow"></span>
      <button class="btn primary sm" data-act="rel-save">Save</button>
    </div>` : ''}`;
  if ($('#modal-root .modal')) $('#modal-root .modal').innerHTML = html;
  else openModal(html, { onClose: () => { S.modalRedraw = null; S.draft = null; } });
}

ACTIONS['rel-preset'] = (el) => {
  const p = relPresets()[+el.dataset.i];
  Object.assign(S.draft, { name: p.name, description: p.description });
  drawRelModal();
};

ACTIONS['rel-del'] = (el) => {
  Store.data.relationshipPresets = Store.data.relationshipPresets.filter((p) => p.name !== el.dataset.name);
  Store.save();
  drawRelModal();
};

async function writeRelDescription() {
  const w = curWorld(), d = S.draft;
  const status = $('#rel-ai-status');
  if (status) status.textContent = 'Writing…';
  try {
    S.draft.description = relIsYours(w, d)
      ? await Engine.describeRelationship(w, getChar(d.b), w.user, d.name.trim())
      : await Engine.describeRelationship(w, getChar(d.a), getChar(d.b), d.name.trim());
  } finally {
    if ($('#rel-ai-status')) $('#rel-ai-status').textContent = '';
  }
}

ACTIONS['rel-ai'] = async (el) => {
  if (!S.draft.name.trim()) return toast('Type a relationship name first.', 'error');
  el.disabled = true;
  try {
    await writeRelDescription();
    drawRelModal();
  } catch (err) {
    toast(err.message, 'error');
    el.disabled = false;
  }
};

ACTIONS['rel-save'] = async (el) => {
  const w = curWorld();
  const d = S.draft;
  const yours = relIsYours(w, d);
  const name = d.name.trim();
  if (!name) return toast('Give the relationship a name.', 'error');
  if (!d.description.trim() && activeProvider()) {
    el.disabled = true;
    try { await writeRelDescription(); } catch (err) { el.disabled = false; return toast(err.message, 'error'); }
  }
  const description = d.description.trim();
  if (yours && d.savePreset && !relPresets().some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    Store.data.relationshipPresets.push({ name, description });
  }
  Undo.mark(w, 'the relationship change');
  setRelationship(w, d.a, d.b, { name, description, score: yours ? null : d.score });
  userActed(w);
  Store.save();
  closeModal();
  toast(yours ? `${getChar(d.b).name} is now: ${name}` : `${relPerson(w, d.a).name} & ${getChar(d.b).name}: ${name}`, 'ok');
  refreshWorld();
};

ACTIONS['rel-clear'] = () => {
  const w = curWorld();
  Undo.mark(w, 'the relationship change');
  setRelationship(w, S.draft.a, S.draft.b, null);
  Store.save();
  closeModal();
  refreshWorld();
};

function setAutoDm(charId, on) {
  const w = curWorld();
  if (on) w.autoDm[charId] = true; else delete w.autoDm[charId];
  Store.save();
  toast(on ? `${getChar(charId).name} can now message you first` : `${getChar(charId).name} will only reply to your messages`);
}

// ---------- direct messages ----------

ACTIONS['open-dm'] = (el) => nav({ view: 'messages', dmId: el.dataset.id });

function dmListHTML(w) {
  const chars = worldChars(w);
  if (!chars.length) return `<div class="empty-state"><h3>No one to message</h3><p>Add characters to this world first.</p></div>`;
  const last = (c) => dmPeek(w, c.id).at(-1);
  const sorted = [...chars].sort((a, b) => (last(b)?.createdAt || 0) - (last(a)?.createdAt || 0));
  return sorted.map((c) => {
    const m = last(c);
    const unread = dmPeek(w, c.id).filter((x) => !fromMe(w, x) && !x.read).length;
    return `
    <div class="dm-row ${unread ? 'unread' : ''}" data-act="open-dm" data-id="${c.id}">
      ${avatarHTML(c, 48)}
      <div class="dm-row-txt">
        <div class="dm-row-top">${nameHTML(c)}<span class="handle">@${esc(c.handle)}</span>${m ? `<span class="sep">·</span><span class="time">${timeAgo(m.createdAt)}</span>` : ''}</div>
        <p>${m ? `${fromMe(w, m) ? 'You: ' : ''}${esc(m.text)}` : `<span class="muted">Start a conversation${w.autoDm[c.id] ? ' · can message you first' : ''}</span>`}</p>
      </div>
      ${unread ? '<span class="dot-unread"></span>' : ''}
    </div>`;
  }).join('');
}

function dmChatShellHTML(w, charId) {
  const c = getChar(charId);
  if (!c) return `${header('Messages', '', true)}<div class="empty-state"><h3>This account doesn't exist</h3></div>`;
  return `
    <div class="col-head dm-head">
      <button class="icon-btn" data-act="back" title="Back">${I.back}</button>
      ${avatarHTML(c, 32, true)}
      <div><h2>${nameHTML(c)}</h2><span>@${esc(c.handle)}${relationshipOf(w, c.id) ? ' · ' + esc(relationshipOf(w, c.id).name) : ''}</span></div>
      <span class="grow"></span>
      ${Life.blocked(w, c.id) || isDead(w, c.id) ? '' : `<button class="btn sm quest-btn" data-act="dm-quest" data-id="${c.id}" title="Go on a quest with ${esc(c.name)} based on what you've been talking about">${I.quest}<span>Quest</span></button>`}
    </div>
    <div class="dm-intro" data-act="profile" data-pid="${c.id}">
      ${avatarHTML(c, 64)}
      <b>${esc(c.name)}</b><span class="handle">@${esc(c.handle)}</span>
      ${c.bio ? `<p>${esc(c.bio)}</p>` : ''}
    </div>
    <div id="dm-log" class="dm-log"></div>
    ${isDead(w, c.id) ? `<div class="dm-compose dm-blocked">${esc(c.name)} has died.</div>`
      : Life.blocked(w, c.id)
      ? `<div class="dm-compose dm-blocked">${esc(c.name)} has blocked you. You can't message them until things get better between you.</div>`
      : `<div class="dm-compose">
      <textarea id="dm-input" rows="1" placeholder="Start a new message" maxlength="1000">${S.dmDraft?.charId === c.id ? esc(S.dmDraft.text) : ''}</textarea>
      <button class="icon-btn accent" data-act="dm-send" title="Send (Enter)">${I.send}</button>
    </div>`}`;
}

function refreshDmChat(w, charId) {
  const log = $('#dm-log');
  const c = getChar(charId);
  if (!log || !c) return;
  const nearBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 120;
  const thread = dmPeek(w, charId);
  let changed = false;
  for (const m of thread) if (!fromMe(w, m) && !m.read) { m.read = true; changed = true; }
  if (changed) Store.save();
  // Quests with this character sit in the chat at the moment they started.
  const quests = w.events.filter((e) => e.quest && e.charId === charId);
  let q = 0;
  const questsUntil = (t) => { let out = ''; while (q < quests.length && quests[q].createdAt <= t) out += questCardHTML(quests[q++]); return out; };
  log.innerHTML = thread.map((m, i) => {
    const mine = fromMe(w, m);
    const next = thread[i + 1];
    const lastOfGroup = !next || next.from !== m.from || next.createdAt - m.createdAt > 5 * 60e3;
    return `${questsUntil(m.createdAt)}<div class="bubble-row ${mine ? 'mine' : ''}"><div class="bubble">${esc(m.text)}</div></div>${lastOfGroup ? `<div class="bubble-time ${mine ? 'mine' : ''}">${esc(fullDate(m.createdAt))}</div>` : ''}`;
  }).join('') + questsUntil(Infinity) + `<div id="dm-typing"></div>`;
  updateDmTyping(w);
  if (nearBottom || changed) window.scrollTo(0, document.body.scrollHeight);
}

function updateDmTyping(w) {
  const el = $('#dm-typing');
  if (!el) return;
  const on = Engine.typingIn(w.id).includes('dm:' + S.route.dmId);
  el.innerHTML = on ? `<div class="bubble-row"><div class="bubble typing-bubble"><span class="dots"><i></i><i></i><i></i></span></div></div>` : '';
  if (on) window.scrollTo(0, document.body.scrollHeight);
}

function sendDm() {
  const w = curWorld();
  const input = $('#dm-input');
  const text = input?.value.trim();
  if (!text) return;
  S.dmDraft = null;
  const charId = S.route.dmId;
  if (Life.blocked(w, charId)) return toast(`${getChar(charId)?.name || 'They'} blocked you.`, 'error');
  Undo.mark(w, 'your message', () => { S.dmDraft = { charId, text }; });
  dmThread(w, charId).push({ id: uid(), from: meId(w), text, createdAt: Date.now(), read: true });
  userActed(w);
  Store.save();
  input.value = '';
  input.style.height = 'auto';
  refreshWorld();
  window.scrollTo(0, document.body.scrollHeight);
  Engine.replyToDm(w.id, charId);
}

ACTIONS['dm-send'] = () => sendDm();

// ---------- quests ----------
// A quest is an event the AI builds from your DM conversation: you and the character
// actually go and do what you were talking about, and it can be won or lost.

const openQuest = (w, charId) => w.events.find((e) => e.quest && e.charId === charId && !e.done);
const QUEST_OUTCOME = { success: 'Complete', failure: 'Failed', unfinished: 'Abandoned' };

function questCardHTML(e) {
  const state = e.done ? QUEST_OUTCOME[e.outcome] || 'Over' : e.busy && !e.turns.length ? 'Starting…' : 'In progress';
  return `
  <button class="quest-card ${e.done ? e.outcome || '' : 'live'}" data-act="view-event" data-id="${e.id}">
    ${I.quest}
    <span class="quest-card-txt"><b>${esc(e.quest.title || 'New quest')}</b><span>${esc(e.done ? e.summary : e.quest.goal || 'Planning what you two will do…')}</span></span>
    <span class="quest-state">${state}</span>
  </button>`;
}

ACTIONS['dm-quest'] = (el) => {
  const w = curWorld();
  const id = el.dataset.id;
  const open = openQuest(w, id);
  if (open) { S.eventId = open.id; return drawEvent(); }
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  if (Life.blocked(w, id)) return toast(`${getChar(id)?.name || 'They'} blocked you.`, 'error');
  userActed(w);
  Undo.mark(w, 'starting the quest');
  const ev = Engine.startEvent(w.id, id, { quest: true });
  S.eventId = ev.id;
  drawEvent();
  refreshWorld();
};

// ---------- events ----------

ACTIONS['event'] = () => openEventSetup(null);
ACTIONS['event-with'] = (el) => openEventSetup(el.dataset.id);
ACTIONS['view-event'] = (el) => { S.eventId = el.dataset.id; drawEvent(); };

// The "new event" sheet: who it's with, and whether the AI or the user sets the scene.
function openEventSetup(charId) {
  const w = curWorld();
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  // first picked leads the scene; solo: just you, with none of the characters
  S.evSetup = { charIds: charId ? [charId] : [], solo: !charId && !worldChars(w).length, mode: 'ai', premise: '' };
  S.eventId = null;
  S.modalRedraw = drawEventSetup;
  drawEventSetup();
}

function drawEventSetup() {
  const w = curWorld();
  const st = S.evSetup;
  const open = w.events.filter((e) => !e.done && e.turns.length);
  const chip = (id, label, inner) => `<button class="ev-who ${(id === 'solo' ? st.solo : id ? st.charIds.includes(id) : !st.solo && !st.charIds.length) ? 'on' : ''}" data-act="ev-who" data-id="${id || ''}">${inner}<span>${esc(label)}</span></button>`;
  const html = `
    <div class="event-setup">
      <div class="event-head">
        <div>${I.sparkle}</div>
        <div><span class="eyebrow">New event</span><h2>${st.solo ? 'Head out on your own' : 'Meet someone in person'}</h2></div>
        <span class="grow"></span>
        <button class="icon-btn" data-act="modal-close" title="Close">${I.x}</button>
      </div>
      <div class="ev-setup-body">
        ${open.length ? `<div class="ev-continue"><span class="muted">Unfinished</span>${open.map((e) => {
          const cast = Engine.castOf(w, e);
          const c = cast[0] || (e.charId ? author(w, e.charId) : author(w, 'user'));
          return `<div class="ev-cont-row"><button class="ev-cont" data-act="view-event" data-id="${e.id}">${avatarHTML(c, 28)}<span>${cast.length || e.charId ? `Continue with <b>${esc(castNames(cast) || c.name)}</b>` : 'Continue <b>on your own</b>'}</span><span class="muted">${timeAgo(e.createdAt)}</span></button>
            <button class="icon-btn ev-del" data-act="event-delete" data-id="${e.id}" title="Delete this event" ${e.busy ? 'disabled' : ''}>${I.trash}</button></div>`;
        }).join('')}</div>` : ''}
        <h3>Who with? <small class="muted">Pick one or more, or go alone</small></h3>
        <div class="ev-who-row">
          ${chip('solo', 'Just me', `<span class="ev-dice ev-solo">${I.user}</span>`)}
          ${worldChars(w).length ? chip(null, 'Random', `<span class="ev-dice">?</span>`) : ''}
          ${worldChars(w).map((c) => chip(c.id, c.name.split(' ')[0], avatarHTML(c, 48))).join('')}
        </div>
        <h3>How does it start?</h3>
        <div class="ev-modes">
          <button class="ev-mode ${st.mode === 'ai' ? 'on' : ''}" data-act="ev-mode" data-mode="ai">${I.sparkle}<b>Surprise me</b><span>The AI builds a scene from what you've been doing lately.</span></button>
          <button class="ev-mode ${st.mode === 'own' ? 'on' : ''}" data-act="ev-mode" data-mode="own">${I.edit}<b>Write my own</b><span>Describe the scene and the AI plays it out.</span></button>
        </div>
        ${st.mode === 'own' ? `<textarea id="ev-premise" rows="${st.premiseBefore != null ? 7 : 4}" maxlength="2000" placeholder="${st.solo ? "Where are you, what's happening, what do you want to happen? e.g. I sneak into the old lighthouse at night to see what's making the light flicker." : "Where are you, what's happening, what do you want to happen? e.g. I bump into Edgar at the midnight fish market and he's selling his poems for fries."}">${esc(st.premise)}</textarea>
        <div class="ev-enhance">
          <button class="btn ghost sm ${st.enhancing ? 'loading' : ''}" data-act="ev-enhance" ${st.enhancing ? 'disabled' : ''}>${I.sparkle}<span>Enhance prose with AI</span></button>
          ${st.premiseBefore != null && !st.enhancing ? `<button class="btn ghost sm" data-act="ev-enhance-undo">${I.undo}<span>Undo</span></button>` : ''}
          <small class="muted">Rewrites what you wrote into a full scene setup, as long as a Surprise me one.</small>
        </div>` : ''}
      </div>
      <div class="event-foot"><div class="event-btns"><button class="btn primary" data-act="ev-start">${I.sparkle}<span>Start event</span></button></div></div>
    </div>`;
  const modal = $('#modal-root .modal.event-modal');
  if (modal) modal.innerHTML = html;
  else {
    openModal(html, { wide: true, onClose: () => { S.eventId = null; S.modalRedraw = null; } });
    $('#modal-root .modal').classList.add('event-modal');
  }
  $('#ev-premise')?.focus();
}

ACTIONS['ev-who'] = (el) => {
  const st = S.evSetup, id = el.dataset.id;
  st.solo = id === 'solo';
  st.charIds = !id || id === 'solo' ? [] : st.charIds.includes(id) ? st.charIds.filter((x) => x !== id) : [...st.charIds, id];
  if (!st.solo && !st.charIds.length && !worldChars(curWorld()).length) st.solo = true; // nobody to pick at random
  drawEventSetup();
};
ACTIONS['ev-mode'] = (el) => { S.evSetup.mode = el.dataset.mode; drawEventSetup(); };

// Write my own: the AI turns what you wrote into a full setup (Undo puts yours back).
ACTIONS['ev-enhance'] = async () => {
  const w = curWorld(), st = S.evSetup, text = st.premise.trim();
  if (!text) return toast('Write something first, then the AI can build on it.', 'error');
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  st.enhancing = true;
  drawEventSetup();
  try {
    const premise = await Engine.enhancePremise(w.id, text, st.solo ? [] : st.charIds);
    if (S.evSetup !== st) return; // closed meanwhile
    st.premiseBefore = st.premise;
    st.premise = premise;
  } catch (e) {
    toast('Could not enhance it: ' + e.message, 'error');
  } finally {
    st.enhancing = false;
    if (S.evSetup === st && $('#ev-premise')) drawEventSetup();
  }
};
ACTIONS['ev-enhance-undo'] = () => {
  const st = S.evSetup;
  st.premise = st.premiseBefore ?? st.premise;
  st.premiseBefore = null;
  drawEventSetup();
};

ACTIONS['ev-start'] = () => {
  const w = curWorld();
  const st = S.evSetup;
  const premise = st.mode === 'own' ? st.premise.trim() : '';
  if (st.mode === 'own' && !premise) return toast('Describe your scene first, or pick “Surprise me”.', 'error');
  userActed(w);
  Undo.mark(w, 'starting the event');
  const [lead = null, ...withIds] = st.solo ? [] : st.charIds;
  const ev = Engine.startEvent(w.id, lead, { premise, withIds, solo: st.solo });
  S.modalRedraw = null;
  S.eventId = ev.id;
  drawEvent();
};

const castNames = (cast) => cast.length < 2 ? cast[0]?.name || '' : `${cast.slice(0, -1).map((c) => c.name).join(', ')} & ${cast.at(-1).name}`;

function eventHTML(w, ev) {
  const lead = ev.charId && (getChar(ev.charId) || author(w, ev.charId)); // none: you went on your own
  const cast = Engine.castOf(w, ev).length ? Engine.castOf(w, ev) : lead ? [lead] : [];
  const who = castNames(cast);
  const faces = cast.length ? cast : [author(w, 'user')];
  const canAdd = worldChars(w).filter((x) => !Engine.inCast(ev, x.id) && !Life.blocked(w, x.id));
  const paras = (t) => t.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const failed = !ev.busy && !ev.turns.length;
  const ready = !ev.busy && !ev.done && !failed;
  const lastIdx = ev.turns.length - 1;
  const log = ev.turns.map((t, i) => {
    if (t.role === 'user') return `<div class="ev-you"><span>You</span>${paras(t.text)}</div>`;
    if (t.role === 'join') { const j = getChar(t.id); return j ? `<div class="ev-join">${avatarHTML(j, 22)}<span><b>${esc(j.name)}</b> joined</span></div>` : ''; }
    const n = t.alts?.length || 1;
    if (i === lastIdx && ready && S.evEdit?.eventId === ev.id) {
      return `<div class="ev-narr ev-editing">
        <textarea id="ev-edit-text" rows="8">${esc(S.evEdit.text)}</textarea>
        <div class="ev-alt"><button class="btn ghost sm" data-act="ev-edit-cancel">Cancel</button><button class="btn primary sm" data-act="ev-edit-save">${I.check}<span>Save</span></button></div>
      </div>`;
    }
    const controls = i === lastIdx && ready
      ? `<div class="ev-alt">
          ${n > 1 ? `<button class="icon-btn" data-act="ev-alt" data-dir="-1" title="Previous version" ${t.alt === 0 ? 'disabled' : ''}>‹</button><span class="muted">${(t.alt ?? 0) + 1} / ${n}</span><button class="icon-btn" data-act="ev-alt" data-dir="1" title="Next version" ${t.alt === n - 1 ? 'disabled' : ''}>›</button>` : ''}
          <button class="btn ghost sm" data-act="ev-regen">${I.refresh}<span>Regenerate</span></button>
          <button class="btn ghost sm" data-act="ev-edit">${I.edit}<span>Edit</span></button>
        </div>`
      : '';
    return `<div class="ev-narr ev-in">${paras(t.text)}${controls}</div>`;
  }).join('');
  return `
    <div class="event">
      <div class="event-head">
        <span class="ev-cast">${faces.slice(0, 4).map((p) => avatarHTML(p, faces.length > 1 ? 34 : 44)).join('')}</span>
        ${ev.quest
          ? `<div><span class="eyebrow">${ev.done ? `Quest · ${QUEST_OUTCOME[ev.outcome] || 'Over'}` : `Quest with ${esc(who)}`}</span><h2>${esc(ev.quest.title || 'Planning the quest…')}</h2></div>`
          : `<div><span class="eyebrow">${ev.done ? 'Past event' : ev.premise ? 'Your scene' : 'Event'}</span><h2>${who ? `With ${esc(who)}` : 'On your own'}</h2></div>`}
        <span class="grow"></span>
        ${!ev.done && !failed && canAdd.length ? `<button class="icon-btn" data-act="ev-add" title="Bring someone along" ${ev.busy ? 'disabled' : ''}>${I.plus}</button>` : ''}
        ${!ev.done && ev.turns.length ? `<button class="icon-btn ev-del" data-act="event-delete" data-id="${ev.id}" title="${ev.quest ? 'Delete this quest' : 'Delete this event'}" ${ev.busy ? 'disabled' : ''}>${I.trash}</button>` : ''}
        <button class="icon-btn" data-act="modal-close" title="Close (you can continue later)">${I.x}</button>
      </div>
      ${S.evAdd === ev.id && !ev.done ? `<div class="ev-add-row"><span class="muted">Bring along:</span>${canAdd.map((x) => `<button class="ev-who" data-act="ev-add-who" data-id="${x.id}">${avatarHTML(x, 36)}<span>${esc(x.name.split(' ')[0])}</span></button>`).join('')}</div>` : ''}
      <div class="event-log" id="event-log">
        ${ev.premise ? `<div class="ev-premise"><b>Your setup:</b> ${esc(ev.premise)}</div>` : ''}
        ${ev.quest?.goal ? `<div class="ev-premise"><b>Goal:</b> ${esc(ev.quest.goal)}</div>` : ''}
        ${log}
        ${ev.busy ? `<div class="ev-busy"><span class="dots"><i></i><i></i><i></i></span>${ev.turns.length ? (ev.summary || ev.ended ? 'Wrapping up…' : 'The story continues…') : ev.quest ? 'Planning the quest from your chat…' : 'Setting the scene…'}</div>` : ''}
        ${failed ? `<div class="ev-fail">The event couldn't start. Check your AI connection. <button class="btn light sm" data-act="event-retry">Try again</button></div>` : ''}
        ${ev.done ? `<div class="ev-summary">${I.bookmarkFill}<div><b>${ev.quest ? `${QUEST_OUTCOME[ev.outcome] || 'Over'}. ` : ''}${who ? `${esc(who)} will remember:` : 'What happened:'}</b> ${esc(ev.summary)}</div></div>` : ''}
      </div>
      ${ev.done ? '' : `
      <div class="event-foot">
        ${ev.ended ? `<p class="muted">${ev.quest ? { success: 'Quest complete! End it to see what it earned you.', failure: 'The quest has failed. End it to see what it cost you.' }[ev.outcome] || 'The quest has reached its end.' : 'The scene has reached its end.'}</p>` : `<textarea id="event-input" rows="2" placeholder="What do you do?" enterkeyhint="enter" ${ready ? '' : 'disabled'}>${esc(S.eventDraft || '')}</textarea>`}
        <div class="event-btns">
          <button class="btn ghost sm" data-act="event-end" ${ready && ev.turns.length ? '' : 'disabled'}>${ev.quest ? 'End quest' : 'End event'}</button>
          ${ev.ended ? '' : `<button class="btn primary sm" data-act="event-act" ${ready ? '' : 'disabled'}>Do it</button>`}
        </div>
      </div>`}
    </div>`;
}

function drawEvent() {
  const w = curWorld();
  const ev = w?.events.find((e) => e.id === S.eventId);
  if (!ev) { closeModal(); return; }
  S.modalRedraw = null;
  const modal = $('#modal-root .modal.event-modal');
  if (modal) modal.innerHTML = eventHTML(w, ev);
  else {
    openModal(eventHTML(w, ev), { wide: true, onClose: () => { S.eventId = null; S.evEdit = null; } });
    $('#modal-root .modal').classList.add('event-modal');
  }
  const log = $('#event-log');
  if (log) log.scrollTop = log.scrollHeight;
  ($('#ev-edit-text') || $('#event-input:not([disabled])'))?.focus();
}

// Bring another character into an event or quest that's under way.
ACTIONS['ev-add'] = () => { S.evAdd = S.evAdd === S.eventId ? null : S.eventId; drawEvent(); };
ACTIONS['ev-add-who'] = (el) => {
  const w = curWorld();
  Undo.mark(w, `bringing ${getChar(el.dataset.id)?.name || 'someone'} along`);
  Engine.addToEvent(w.id, S.eventId, el.dataset.id);
  S.evAdd = null;
  drawEvent();
};

ACTIONS['event-act'] = () => {
  const text = (S.eventDraft || '').trim();
  if (!text) return $('#event-input')?.focus();
  const w = curWorld();
  const ev = w.events.find((e) => e.id === S.eventId);
  if (!ev || ev.busy || ev.done || ev.ended) return; // keep the text until the narrator is ready
  S.eventDraft = '';
  userActed(w);
  Undo.mark(w, 'your move', () => { S.eventDraft = text; });
  Engine.actInEvent(w.id, S.eventId, text);
  drawEvent();
};

// Edit the latest narration by hand; the story continues from the edited text.
ACTIONS['ev-edit'] = () => {
  const ev = curWorld().events.find((e) => e.id === S.eventId);
  const last = ev?.turns.at(-1);
  if (!last || last.role !== 'narrator' || ev.busy) return;
  S.evEdit = { eventId: ev.id, text: last.text };
  drawEvent();
};

ACTIONS['ev-edit-cancel'] = () => { S.evEdit = null; drawEvent(); };

ACTIONS['ev-edit-save'] = () => {
  const ev = curWorld().events.find((e) => e.id === S.eventId);
  const last = ev?.turns.at(-1);
  const text = (S.evEdit?.text || '').trim();
  if (!text) return toast("The scene can't be empty.", 'error');
  if (last?.role === 'narrator') {
    last.text = text;
    if (last.alts) last.alts[last.alt ?? 0].text = text; // keep the version switcher in step
    Store.save();
    Engine.watchEvent(curWorld(), ev, text, true); // your words can kill someone too, or save them
  }
  S.evEdit = null;
  drawEvent();
};

ACTIONS['ev-regen'] = () => {
  S.evEdit = null;
  Engine.regenEventTurn(curWorld().id, S.eventId);
  drawEvent();
};

// Flip between generated versions of the latest narration.
ACTIONS['ev-alt'] = (el) => {
  const w = curWorld();
  const ev = w.events.find((e) => e.id === S.eventId);
  const last = ev?.turns.at(-1);
  if (!last?.alts || ev.busy) return;
  last.alt = clamp((last.alt ?? 0) + Number(el.dataset.dir), 0, last.alts.length - 1);
  last.text = last.alts[last.alt].text;
  ev.ended = last.alts[last.alt].ended;
  if (ev.quest) ev.outcome = last.alts[last.alt].outcome || null;
  Store.save();
  drawEvent();
};

ACTIONS['event-end'] = () => {
  const w = curWorld();
  const id = S.eventId;
  Undo.mark(w, w.events.find((e) => e.id === id)?.quest ? 'ending the quest' : 'ending the event');
  Engine.endEvent(w.id, id).then(() => { if (S.eventId === id) drawEvent(); });
  drawEvent();
};

// Delete an event or quest you haven't finished: it's gone as if it never happened.
ACTIONS['event-delete'] = async (el) => {
  const w = curWorld(), ev = w.events.find((e) => e.id === el.dataset.id);
  if (!ev || ev.done || ev.busy) return;
  const what = ev.quest ? 'quest' : 'event';
  const fromSetup = Boolean(el.closest('.ev-cont-row')); // the confirm box replaces the window it came from
  const reopen = () => { if (fromSetup) { S.modalRedraw = drawEventSetup; drawEventSetup(); } else { S.eventId = ev.id; drawEvent(); } };
  if (!(await confirmBox(`Delete this unfinished ${what}? It's gone as if it never happened: nobody remembers it, and anyone who died in it is alive again.`, { okText: `Delete ${what}` }))) return reopen();
  Undo.mark(w, `deleting the ${what}`);
  Engine.deleteEvent(w.id, ev.id);
  toast(ev.quest ? 'Quest deleted' : 'Event deleted', 'ok');
  if (fromSetup) reopen();
  refreshWorld();
};

ACTIONS['event-retry'] = () => {
  const w = curWorld();
  const old = w.events.find((e) => e.id === S.eventId);
  w.events = w.events.filter((e) => e !== old);
  const ev = Engine.startEvent(w.id, old?.charId, { premise: old?.premise || '', quest: Boolean(old?.quest), withIds: old?.withIds || [], solo: Boolean(old && !old.charId) });
  S.eventId = ev.id;
  drawEvent();
};

function eventsListHTML(w, charId) {
  const evs = w.events.filter((e) => Engine.inCast(e, charId)).reverse();
  if (!evs.length) return `<div class="empty-state"><h3>No events yet</h3><p>Press the ✦ button above to meet ${esc(getChar(charId)?.name || 'them')} away from Squawk.</p></div>`;
  return evs.map((e) => `
    <div class="ev-card" data-act="view-event" data-id="${e.id}">
      <span class="muted">${e.quest ? `Quest: ${esc(e.quest.title || 'New quest')} · ` : ''}${esc(fullDate(e.createdAt))}${e.done ? e.quest ? ' · ' + (QUEST_OUTCOME[e.outcome] || 'Over') : '' : ' · in progress'}</span>
      <p>${esc(e.summary || e.turns[0]?.text.slice(0, 180) || 'Not started')}</p>
    </div>`).join('');
}

function feelingsHTML(w, c) {
  const a = bondOf(w, c.id).affinity;
  const b = bondOf(w, c.id);
  const pos = (a + 100) / 2; // 0..100 across the track, 50 = neutral
  const lo = Math.min(pos, 50), hi = Math.max(pos, 50);
  return `
  <div class="feel">
    <div class="feel-top"><span>Feelings toward you</span><b class="${a > 0 ? 'pos' : a < 0 ? 'neg' : ''}">${fmtAffinity(a)} · ${feelingLabel(a)}</b></div>
    <div class="feel-track" title="${fmtAffinity(a)}">
      <span class="feel-dim" style="left:0;width:${lo}%"></span>
      <span class="feel-dim" style="left:${hi}%;right:0"></span>
      <span class="feel-mid"></span>
      <span class="feel-knob" style="left:${pos}%"></span>
    </div>
    <div class="feel-scale"><span>-100%</span><span>0</span><span>+100%</span></div>
    ${b.thought ? `<p class="feel-thought">Latest thought: "${esc(b.thought)}"</p>` : ''}
  </div>`;
}
