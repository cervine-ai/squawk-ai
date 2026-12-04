// Group chats (a private chat with two or more characters, who answer you and each other) and
// live rooms (a topic, a few characters talking in real time, and you can jump in).
// Both live on the world: w.groups and w.rooms (see newSociety() in store.js).

const Groups = (() => {
  const handleKey = (h) => String(h || '').replace(/^@/, '').trim().toLowerCase();
  const membersOf = (w, g) => g.memberIds.map((id) => getChar(id, w)).filter((c) => c && w.characterIds.includes(c.id) && c.id !== w.playAs && !isDead(w, c.id));
  const groupById = (w, id) => w.groups.find((g) => g.id === id) || null;
  const roomById = (w, id) => w.rooms.find((r) => r.id === id) || null;
  const isMine = (w, m) => m.from === meId(w);
  const unread = (w, g) => g.messages.filter((m) => !isMine(w, m) && !m.read).length;

  // Lines like "@handle: text" from one AI answer, by people in `people`.
  function parseLines(text, people) {
    const out = [];
    for (const raw of humanize(String(text || '')).split('\n')) {
      const m = /^[\s\-*]*@?([\w.]{1,30})\s*[:|]\s*(.+)$/.exec(raw.trim());
      if (!m) continue;
      const c = people.find((p) => p.handle.toLowerCase() === m[1].toLowerCase() || p.name.toLowerCase() === m[1].toLowerCase());
      const said = m[2].replace(/^["']|["']$/g, '').trim();
      if (c && said) out.push({ charId: c.id, text: said.slice(0, 600) });
    }
    return out;
  }

  function peopleBlock(w, people) {
    return people.map((c) => {
      const b = bondOf(w, c.id), mem = Society.memoriesOf(w, c.id).slice(-3).map((m) => m.text).join('; ');
      const a = Society.arcOf(w, c.id);
      return `## ${c.name} (@${c.handle})\n${Engine.characterCard(w, c).split('\n').slice(2).join('\n')}\nFeelings toward @${w.user.handle}: ${fmtAffinity(b.affinity)} (${feelingLabel(b.affinity)}).${a?.status === 'active' && a.goal ? `\nPrivately wants: ${a.goal}.` : ''}${mem ? `\nRemembers about @${w.user.handle}: ${mem}` : ''}`;
    }).join('\n\n');
  }

  function sceneSystem(w, people, what) {
    return [
      `You voice several characters at once in ${what}, inside "${w.name}", a world on Squawk, a Twitter-like social network. ${w.description || ''}`,
      w.rules?.trim() && `## World rules: always follow these\n${w.rules.trim()}`,
      `## The people\n${peopleBlock(w, people)}`,
      Society.castBlock(w, people),
      Society.worldBlock(w),
      `The user is ${w.user.name} (@${w.user.handle})${w.user.bio ? ': ' + w.user.bio : ''}.${w.user.persona ? ` They are playing this character: ${w.user.persona}` : ''}`,
      Life.userStateBlock(w),
      worldTone(w),
      HUMAN_RULES,
      `## Output format\nOnly lines of the form "@handle: what they say", one message per line, by the people above. Never write lines for @${w.user.handle}. Each person keeps their own voice and writing style. No narration, no stage directions, no quotation marks. Never say you are an AI.`,
    ].filter(Boolean).join('\n\n');
  }

  // ---------- group chats ----------

  function create(w, memberIds, name = '') {
    const g = { id: uid(), name: String(name).trim().slice(0, 50), ownerId: meId(w), memberIds: [...new Set(memberIds)], messages: [], createdAt: Date.now() };
    w.groups.push(g);
    Store.save();
    return g;
  }

  const groupName = (w, g) => g.name || membersOf(w, g).map((c) => c.name.split(' ')[0]).join(', ') || 'Empty group';

  function chatMessages(w, g, people, banter) {
    const log = g.messages.slice(-30).map((m) => `${isMine(w, m) ? `@${w.user.handle}` : `@${getChar(m.from)?.handle || '?'}`}: ${m.text}`).join('\n');
    return [
      { role: 'system', content: sceneSystem(w, people, `a private group chat${g.name ? ` called "${g.name}"` : ''} with @${w.user.handle}`) },
      { role: 'user', content: `${log ? `The chat so far (oldest first):\n${log}` : 'The chat was just created.'}\n\n${banter
        ? `@${w.user.handle} is quiet. Write the next 2-3 messages between the others: they talk among themselves, about each other, their lives or the world, maybe tagging @${w.user.handle}.`
        : `Write what happens next: 1-4 messages. Not everyone has to answer; they can answer @${w.user.handle} or each other, agree, argue or tease, true to how they feel about each other.`} Messages are short, like texting: usually one or two sentences.` },
    ];
  }

  async function reply(worldId, groupId, { banter = false } = {}) {
    const w = getWorld(worldId), g = w && groupById(w, groupId);
    const people = g ? membersOf(w, g).filter((c) => !Life.blocked(w, c.id)) : [];
    if (!people.length) return false;
    let out = [];
    await Engine.withTyping(worldId, 'dm:g:' + groupId, async () => {
      out = parseLines(await Engine.raw(chatMessages(w, g, people, banter)), people).slice(0, banter ? 3 : 4);
    });
    if (!getWorld(worldId) || !groupById(w, groupId) || !out.length) return false;
    const t = Date.now();
    out.forEach((l, i) => g.messages.push({ id: uid(), from: l.charId, text: l.text, createdAt: t + i, read: false }));
    if (g.messages.length > 300) g.messages.splice(0, g.messages.length - 300);
    Store.save();
    emit('group', { worldId, groupId, fromChar: true });
    return true;
  }

  // You wrote something: they answer, then react privately to it.
  function onUserMessage(worldId, groupId) {
    return Engine.enqueue(async () => {
      await reply(worldId, groupId);
      const w = getWorld(worldId), g = w && groupById(w, groupId);
      if (!g) return;
      const fresh = g.messages.filter((m) => isMine(w, m) && !m.logged);
      if (!fresh.length) return;
      for (const m of fresh) m.logged = true;
      const chat = g.messages.slice(-10).map((m) => `- ${isMine(w, m) ? w.user.name : getChar(m.from)?.name || '?'}: ${m.text}`).join('\n');
      await Engine.react(worldId, { kind: 'group', groupId, group: groupName(w, g), chat, text: fresh.map((m) => m.text).join('\n'), charIds: membersOf(w, g).map((c) => c.id) });
    });
  }

  // ---------- live rooms ----------

  const ROOM_ROUNDS = 8;
  const liveRooms = (w) => w.rooms.filter((r) => r.live && Date.now() - r.createdAt < 30 * 60_000 && roomPeople(w, r).length >= 2);
  const roomPeople = (w, r) => r.memberIds.map((id) => getChar(id, w)).filter((c) => c && w.characterIds.includes(c.id) && c.id !== w.playAs && !isDead(w, c.id));

  function openRoom(w, topic, memberIds, hostId = null) {
    const r = { id: uid(), topic: String(topic).trim().slice(0, 120), hostId: hostId || memberIds[0], memberIds: [...new Set(memberIds)].slice(0, 5), lines: [], live: true, rounds: 0, spoke: false, createdAt: Date.now() };
    w.rooms.push(r);
    if (w.rooms.length > 20) w.rooms.splice(0, w.rooms.length - 20);
    Store.save();
    return r;
  }

  // A character starts a room on their own (only the topic is made now; the talk starts when you join).
  async function hostRoom(worldId) {
    const w = getWorld(worldId);
    const pool = shuffle(worldChars(w).filter((c) => !Life.blocked(w, c.id)));
    if (pool.length < 2 || liveRooms(w).length) return false;
    const host = pool[0], others = pool.slice(1, 4);
    const j = await Engine.json([
      { role: 'system', content: `${Engine.systemPrompt(w, host)}\n\nOutput ONLY a JSON object.` },
      { role: 'user', content: `You're starting a live room on Squawk: people join and talk out loud about one topic. Pick a topic you'd really host, from your life, the timeline or the world. Return JSON: {"topic": "the room's title, max 8 words"}` },
    ]);
    const topic = String(j.topic || '').trim();
    if (!topic || !getWorld(worldId)) return false;
    openRoom(w, humanize(topic), [host.id, ...others.map((c) => c.id)], host.id);
    emit('group', { worldId, room: true });
    return true;
  }

  // The next few lines in a room. Runs through the engine queue.
  async function roomBatch(worldId, roomId) {
    const w = getWorld(worldId), r = w && roomById(w, roomId);
    const people = r ? roomPeople(w, r) : [];
    if (!r?.live || !people.length) return [];
    const host = getChar(r.hostId);
    const log = r.lines.slice(-24).map((l) => `${l.from === 'user' ? `@${w.user.handle}` : `@${getChar(l.from)?.handle || '?'}`}: ${l.text}`).join('\n');
    const youSpoke = r.lines.length && r.lines.at(-1).from === 'user';
    const text = await Engine.raw([
      { role: 'system', content: sceneSystem(w, people, `a live audio room on Squawk about "${r.topic}"${host ? `, hosted by ${host.name}` : ''}, which anyone can listen to`) },
      { role: 'user', content: `${log ? `What was said so far (oldest first):\n${log}` : `The room just started.${host ? ` ${host.name} opens it.` : ''}`}\n\n${youSpoke ? `@${w.user.handle} just spoke: respond to them first, then carry on.` : 'Carry on the conversation.'} Write the next 3-5 lines. They talk to each other, interrupt, disagree, joke, stay on the topic or drift from it naturally.${r.rounds >= ROOM_ROUNDS - 1 ? ' The room is wrapping up: the host closes it in the last line.' : ''}` },
    ]);
    const out = parseLines(text, people).slice(0, 5);
    if (!getWorld(worldId) || !r.live) return [];
    r.rounds++;
    return out;
  }

  // ---------- in the background ----------

  // For Society.backgroundJob: r is its random draw, from 0.19 up.
  function backgroundJob(w, r) {
    if (r < 0.25) {
      const g = shuffle(w.groups).find((x) => membersOf(w, x).length >= 2 && x.messages.length && Date.now() - x.messages.at(-1).createdAt > 10 * 60_000 && !x.messages.slice(-3).every((m) => !isMine(w, m)));
      if (g) return () => reply(w.id, g.id, { banter: true });
    } else if (r < 0.28 && !liveRooms(w).length) {
      return () => hostRoom(w.id);
    }
    return null;
  }

  return { membersOf, groupById, roomById, unread, create, groupName, onUserMessage, liveRooms, roomPeople, openRoom, roomBatch, isMine, backgroundJob, ROOM_ROUNDS };
})();

// ================= UI: group chats =================

function groupRowsHTML(w) {
  const rows = [...w.groups].sort((a, b) => (b.messages.at(-1)?.createdAt || b.createdAt) - (a.messages.at(-1)?.createdAt || a.createdAt)).map((g) => {
    const people = Groups.membersOf(w, g), m = g.messages.at(-1), n = Groups.unread(w, g);
    const who = m && (Groups.isMine(w, m) ? 'You' : getChar(m.from)?.name.split(' ')[0]);
    return `<div class="dm-row ${n ? 'unread' : ''}" data-act="open-group" data-id="${g.id}">
      <span class="group-av">${people.slice(0, 2).map((c) => avatarHTML(c, 32)).join('') || `<span class="group-ic">${I.group}</span>`}</span>
      <div class="dm-row-txt">
        <div class="dm-row-top"><span class="nm">${esc(Groups.groupName(w, g))}</span><span class="handle">${people.length + 1} people</span>${m ? `<span class="sep">·</span><span class="time">${timeAgo(m.createdAt)}</span>` : ''}</div>
        <p>${m ? `${esc(who || '?')}: ${esc(m.text)}` : '<span class="muted">Say hi to the group</span>'}</p>
      </div>
      ${n ? '<span class="dot-unread"></span>' : ''}
    </div>`;
  }).join('');
  return `<div class="dm-tools pad-x"><button class="btn ghost sm" data-act="group-new">${I.group}<span>New group chat</span></button></div>${rows}`;
}

const unreadGroups = (w) => w.groups.reduce((n, g) => n + Groups.unread(w, g), 0);

ACTIONS['open-group'] = (el) => nav({ view: 'messages', groupId: el.dataset.id });

ACTIONS['group-new'] = () => {
  const w = curWorld();
  if (worldChars(w).length < 2) return toast('A group chat needs at least two characters in this world.');
  S.groupPick = { ids: [], name: '' };
  drawGroupPick();
};

function drawGroupPick() {
  const w = curWorld(), p = S.groupPick;
  const chars = worldChars(w).filter((c) => !Life.blocked(w, c.id));
  const html = `<div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>New group chat</h2></div>
    <div class="modal-body">
      <label class="field"><span>Name (optional)</span><input id="group-name" maxlength="50" value="${esc(p.name)}" placeholder="e.g. The night shift"></label>
      <p class="muted">Pick two or more people.</p>
      <div class="play-grid">${chars.map((c) => `<button class="play-card ${p.ids.includes(c.id) ? 'on' : ''}" data-act="group-pick" data-id="${c.id}">${avatarHTML(c, 40)}<span><b>${esc(c.name)}</b><small>@${esc(c.handle)}</small></span></button>`).join('')}</div>
    </div>
    <div class="modal-foot"><span class="grow"></span><button class="btn ghost sm" data-act="modal-close">Cancel</button><button class="btn primary sm" data-act="group-create" ${p.ids.length < 2 ? 'disabled' : ''}>Create (${p.ids.length})</button></div>`;
  if ($('#modal-root .modal')) $('#modal-root .modal').innerHTML = html;
  else openModal(html, { onClose: () => { S.groupPick = null; S.modalRedraw = null; } });
  S.modalRedraw = drawGroupPick;
}

ACTIONS['group-pick'] = (el) => {
  const p = S.groupPick, id = el.dataset.id;
  p.name = $('#group-name')?.value || p.name;
  p.ids = p.ids.includes(id) ? p.ids.filter((x) => x !== id) : [...p.ids, id];
  drawGroupPick();
};

ACTIONS['group-create'] = () => {
  const w = curWorld(), p = S.groupPick;
  if (!p || p.ids.length < 2) return;
  Undo.mark(w, 'making the group');
  const g = Groups.create(w, p.ids, $('#group-name')?.value || p.name);
  closeModal();
  nav({ view: 'messages', groupId: g.id });
};

ACTIONS['group-delete'] = async (el) => {
  const w = curWorld(), g = Groups.groupById(w, el.dataset.id);
  if (!g || !(await confirmBox(`Leave and delete "${Groups.groupName(w, g)}"? The chat is gone for good.`, { okText: 'Delete' }))) return;
  w.groups = w.groups.filter((x) => x.id !== g.id);
  Store.save();
  ACTIONS['back']();
};

function groupChatShellHTML(w, groupId) {
  const g = Groups.groupById(w, groupId);
  if (!g) return `${header('Messages', '', true)}<div class="empty-state"><h3>This group chat is gone</h3></div>`;
  const people = Groups.membersOf(w, g);
  return `
    <div class="col-head dm-head">
      <button class="icon-btn" data-act="back" title="Back">${I.back}</button>
      <span class="stack">${people.slice(0, 3).map((c) => avatarHTML(c, 28)).join('')}</span>
      <div><h2><span class="nm">${esc(Groups.groupName(w, g))}</span></h2><span>You, ${esc(Society.listNames(people.map((c) => c.name.split(' ')[0])))}</span></div>
      <span class="grow"></span>
      <button class="icon-btn" data-act="group-delete" data-id="${g.id}" title="Leave and delete the group">${I.trash}</button>
    </div>
    <div class="dm-intro group-intro">
      <span class="stack">${people.map((c) => avatarHTML(c, 44, true)).join('')}</span>
      <b>${esc(Groups.groupName(w, g))}</b><span class="handle">${people.length + 1} people</span>
    </div>
    <div id="dm-log" class="dm-log"></div>
    ${people.length ? `<div class="dm-compose">
      <textarea id="group-input" rows="1" placeholder="Message the group" maxlength="1000"></textarea>
      <button class="icon-btn accent" data-act="group-send" title="Send (Enter)">${I.send}</button>
    </div>` : '<div class="dm-compose dm-blocked">Nobody is left in this group.</div>'}`;
}

function refreshGroupChat(w, groupId) {
  const log = $('#dm-log'), g = Groups.groupById(w, groupId);
  if (!log || !g) return;
  const nearBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 120;
  let changed = false;
  for (const m of g.messages) if (!Groups.isMine(w, m) && !m.read) { m.read = true; changed = true; }
  if (changed) Store.save();
  log.innerHTML = g.messages.map((m, i) => {
    const mine = Groups.isMine(w, m), c = !mine && getChar(m.from);
    const prev = g.messages[i - 1];
    const first = !prev || prev.from !== m.from;
    return `${first && !mine ? `<div class="bubble-who">${c ? avatarHTML(c, 20, true) : ''}<span>${esc(c?.name || 'Someone')}</span></div>` : ''}<div class="bubble-row ${mine ? 'mine' : ''}"><div class="bubble">${esc(m.text)}</div></div>`;
  }).join('') + '<div id="dm-typing"></div>';
  updateGroupTyping(w);
  if (nearBottom || changed) window.scrollTo(0, document.body.scrollHeight);
}

function updateGroupTyping(w) {
  const el = $('#dm-typing');
  if (!el) return;
  const on = Engine.typingIn(w.id).includes('dm:g:' + S.route.groupId);
  el.innerHTML = on ? `<div class="bubble-row"><div class="bubble typing-bubble"><span class="dots"><i></i><i></i><i></i></span></div></div>` : '';
  if (on) window.scrollTo(0, document.body.scrollHeight);
}

function sendGroup() {
  const w = curWorld(), input = $('#group-input'), text = input?.value.trim();
  const g = Groups.groupById(w, S.route.groupId);
  if (!text || !g) return;
  Undo.mark(w, 'your message');
  g.messages.push({ id: uid(), from: meId(w), text, createdAt: Date.now(), read: true });
  userActed(w);
  Store.save();
  input.value = '';
  input.style.height = 'auto';
  refreshWorld();
  window.scrollTo(0, document.body.scrollHeight);
  if (activeProvider()) Groups.onUserMessage(w.id, g.id);
  else toast('Connect an AI first (Main menu → AI connections).', 'error');
}
ACTIONS['group-send'] = () => sendGroup();

// ================= UI: live rooms =================

function liveBannerHTML(w) {
  const r = Groups.liveRooms(w)[0];
  if (!r) return '';
  const people = Groups.roomPeople(w, r);
  return `<button class="live-banner" data-act="room-join" data-id="${r.id}"><span class="live-dot">${I.live}LIVE</span><span class="stack">${people.slice(0, 3).map((c) => avatarHTML(c, 24)).join('')}</span><span><b>${esc(r.topic)}</b><small>${esc(Society.listNames(people.map((c) => c.name.split(' ')[0])))} ${people.length > 1 ? 'are' : 'is'} talking. Tap to listen in.</small></span></button>`;
}

function roomsSectionHTML(w) {
  const live = Groups.liveRooms(w);
  const past = w.rooms.filter((r) => !live.includes(r) && r.lines.length).slice(-3).reverse();
  return `<h3 class="list-title">Live rooms</h3>
    ${live.map((r) => liveBannerHTML({ ...w, rooms: [r] })).join('')}
    <div class="pad-x"><button class="btn ghost sm" data-act="room-new">${I.live}<span>Start a room</span></button></div>
    ${past.length ? `<p class="muted pad-x">Earlier: ${past.map((r) => esc(r.topic)).join(' · ')}</p>` : ''}`;
}

ACTIONS['room-new'] = () => {
  const w = curWorld();
  if (worldChars(w).length < 2) return toast('A room needs at least two characters in this world.');
  S.roomPick = { ids: [], topic: '' };
  drawRoomPick();
};

function drawRoomPick() {
  const w = curWorld(), p = S.roomPick;
  const chars = worldChars(w).filter((c) => !Life.blocked(w, c.id));
  const html = `<div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>Start a live room</h2></div>
    <div class="modal-body">
      <label class="field"><span>What's it about?</span><input id="room-topic" maxlength="120" value="${esc(p.topic)}" placeholder="e.g. Is the new mayor any good?"></label>
      <p class="muted">Pick who's speaking (up to 4), or leave it to whoever shows up.</p>
      <div class="play-grid">${chars.map((c) => `<button class="play-card ${p.ids.includes(c.id) ? 'on' : ''}" data-act="room-pick" data-id="${c.id}">${avatarHTML(c, 40)}<span><b>${esc(c.name)}</b><small>@${esc(c.handle)}</small></span></button>`).join('')}</div>
    </div>
    <div class="modal-foot"><span class="grow"></span><button class="btn ghost sm" data-act="modal-close">Cancel</button><button class="btn primary sm" data-act="room-start">Go live</button></div>`;
  if ($('#modal-root .modal')) $('#modal-root .modal').innerHTML = html;
  else openModal(html, { onClose: () => { S.roomPick = null; S.modalRedraw = null; } });
  S.modalRedraw = drawRoomPick;
}

ACTIONS['room-pick'] = (el) => {
  const p = S.roomPick, id = el.dataset.id;
  p.topic = $('#room-topic')?.value || p.topic;
  if (p.ids.includes(id)) p.ids = p.ids.filter((x) => x !== id);
  else if (p.ids.length >= 4) return toast('Up to 4 speakers.');
  else p.ids.push(id);
  drawRoomPick();
};

ACTIONS['room-start'] = () => {
  const w = curWorld(), p = S.roomPick;
  const topic = ($('#room-topic')?.value || '').trim();
  if (!topic) return toast('Give the room a topic.');
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  const ids = p.ids.length >= 2 ? p.ids : [...p.ids, ...shuffle(worldChars(w).filter((c) => !p.ids.includes(c.id) && !Life.blocked(w, c.id))).slice(0, 3 - p.ids.length).map((c) => c.id)];
  userActed(w);
  Undo.mark(w, 'starting the room');
  const r = Groups.openRoom(w, topic, ids);
  S.roomPick = null;
  S.modalRedraw = null;
  enterRoom(r.id);
};

ACTIONS['room-join'] = (el) => {
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  userActed(curWorld());
  enterRoom(el.dataset.id);
};

// The room sheet: lines appear one by one while the characters talk; you can add your own.
function enterRoom(roomId) {
  const w = curWorld(), r = Groups.roomById(w, roomId);
  if (!r) return;
  S.room = { worldId: w.id, id: roomId, queue: [], busy: false, timer: null };
  openModal(`<div class="modal-head"><span class="live-dot">${I.live}LIVE</span><h2>${esc(r.topic)}</h2><span class="grow"></span><button class="btn ghost sm" data-act="room-leave">Leave</button></div>
    <div class="modal-body room-body">
      <div class="room-people" id="room-people"></div>
      <div class="room-log" id="room-log"></div>
    </div>
    <div class="dm-compose room-compose"><textarea id="room-input" rows="1" maxlength="400" placeholder="Say something to the room"></textarea><button class="icon-btn accent" data-act="room-say" title="Speak (Enter)">${I.send}</button></div>`,
  { wide: true, onClose: () => leaveRoom() });
  drawRoom();
  roomStep();
}

function drawRoom(speaking = null) {
  const st = S.room, w = st && getWorld(st.worldId), r = w && Groups.roomById(w, st.id);
  if (!r || !$('#room-log')) return;
  $('#room-people').innerHTML = [...Groups.roomPeople(w, r), author(w, 'user')].map((c) => `<span class="room-p ${speaking === (c.id || 'user') ? 'on' : ''}">${avatarHTML(c, 48)}<small>${esc(c.name.split(' ')[0])}</small></span>`).join('');
  const log = $('#room-log');
  log.innerHTML = r.lines.map((l) => { const a = l.from === 'user' ? author(w, 'user') : getChar(l.from); return `<p class="room-line ${l.from === 'user' ? 'mine' : ''}"><b>${esc(a?.name || '?')}</b> ${esc(l.text)}</p>`; }).join('')
    + (st.busy && !st.queue.length ? '<p class="muted room-wait"><span class="dots"><i></i><i></i><i></i></span></p>' : '')
    + (!r.live ? '<p class="muted room-end">The room has ended.</p>' : '');
  log.scrollTop = log.scrollHeight;
}

// Reveal queued lines one at a time; when they run out, ask for more (up to ROOM_ROUNDS times).
function roomStep() {
  const st = S.room, w = st && getWorld(st.worldId), r = w && Groups.roomById(w, st.id);
  if (!r) return;
  clearTimeout(st.timer);
  if (st.queue.length) {
    const l = st.queue.shift();
    r.lines.push({ id: uid(), from: l.charId, text: l.text, at: Date.now() });
    if (r.lines.length > 120) r.lines.splice(0, r.lines.length - 120);
    drawRoom(l.charId);
    st.timer = setTimeout(roomStep, clamp(900 + l.text.length * 35, 1400, 4200));
    return;
  }
  if (!r.live || st.busy) return drawRoom();
  if (r.rounds >= Groups.ROOM_ROUNDS) { r.live = false; Store.save(); return drawRoom(); }
  st.busy = true;
  drawRoom();
  Life.queued(() => Groups.roomBatch(st.worldId, r.id))
    .then((lines) => { if (S.room !== st) return; st.queue.push(...lines); if (!lines.length) r.live = false; })
    .catch((e) => { if (S.room === st) toast(e.message, 'error'); r.live = false; })
    .finally(() => { if (S.room !== st) return; st.busy = false; Store.save(); roomStep(); });
}

function sayInRoom() {
  const st = S.room, w = st && getWorld(st.worldId), r = w && Groups.roomById(w, st.id);
  const input = $('#room-input'), text = input?.value.trim();
  if (!r || !text) return;
  if (!r.live) return toast('The room has ended.');
  r.lines.push({ id: uid(), from: 'user', text, at: Date.now() });
  r.spoke = true;
  st.queue = []; // they stop to answer you
  input.value = '';
  userActed(w);
  Store.save();
  drawRoom('user');
  if (!st.busy) roomStep();
}
ACTIONS['room-say'] = () => sayInRoom();
ACTIONS['room-leave'] = () => closeModal();

function leaveRoom() {
  const st = S.room;
  S.room = null;
  if (!st) return;
  clearTimeout(st.timer);
  const w = getWorld(st.worldId), r = w && Groups.roomById(w, st.id);
  if (!r) return;
  const said = r.lines.filter((l) => l.from === 'user' && !l.logged);
  if (r.rounds >= Groups.ROOM_ROUNDS || !r.lines.length) r.live = false;
  Store.save();
  if (!said.length || !activeProvider()) return refreshWorld();
  for (const l of said) l.logged = true;
  Engine.enqueue(() => Engine.react(w.id, { kind: 'room', group: r.topic, text: said.map((l) => `- ${l.text}`).join('\n'), charIds: Groups.roomPeople(w, r).map((c) => c.id) }));
  refreshWorld();
}
