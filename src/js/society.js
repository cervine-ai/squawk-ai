// The characters' own lives in a world: where they hang out, how they feel about each other,
// what they're after, how they change, their secrets, the favors they ask you, what they
// remember about you, their money, and (when the world allows it) dying and coming back.
// The data lives on the world (see newSociety() in store.js). Most of it moves on in one AI
// call, the pulse, now and then while the world is open and every time you nap.

const Society = (() => {
  const str = (v, n) => humanize(typeof v === 'string' ? v : '').slice(0, n);
  const num = (v, lo, hi) => clamp(Math.round(Number(v)) || 0, lo, hi);
  const handleKey = (h) => String(h || '').replace(/^@/, '').trim().toLowerCase();
  const findIn = (list, h) => { const k = handleKey(h); return k ? list.find((c) => c.handle.toLowerCase() === k || c.name.toLowerCase() === k) || null : null; };
  const cast = (w) => w.characterIds.map((id) => getChar(id, w)).filter(Boolean); // everyone: the one you play and the dead too
  const living = (w) => cast(w).filter((c) => !isDead(w, c.id));
  const say = (w, msg, kind) => { if (inWorld(w.id)) toast(msg, kind); };
  const listNames = (list) => list.length < 2 ? list[0] || '' : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;

  // Something that went on in the characters' lives (for prompts and the Squawk Times).
  function happen(w, text) {
    w.happenings.push({ id: uid(), at: Date.now(), text: String(text).slice(0, 300) });
    if (w.happenings.length > 120) w.happenings.splice(0, w.happenings.length - 120);
  }

  // ---------- memories: what each character remembers about you ----------

  function remember(w, charId, text, kind = '') {
    if (!getChar(charId) || !text) return;
    const list = (w.memories[charId] ||= []);
    list.push({ id: uid(), at: Date.now(), text: String(text).slice(0, 300), kind });
    if (list.length > 60) list.splice(0, list.length - 60);
  }
  const memoriesOf = (w, id) => w.memories?.[id] || [];
  function forget(w, charId, memId) { w.memories[charId] = memoriesOf(w, charId).filter((m) => m.id !== memId); }

  // ---------- how characters feel about each other ----------

  const relOf = (w, a, b) => w.charRels?.[dmKey(a, b)] || null;
  // The relationship you set between two people, if any (see setRelationship in store.js).
  const setRel = (w, a, b) => w.relationships?.[dmKey(a, b)] || null;
  const relDesc = (w, a, b) => setRel(w, a, b)?.description || '';

  // Returns the new kind of relationship when it changed (e.g. 'dating'), else null. A relationship
  // you set keeps its name: their lives only change how they feel.
  function changeRel(w, a, b, { change = 0, kind = '', note = '' } = {}) {
    if (!a || !b || a === b) return null;
    const r = (w.charRels[dmKey(a, b)] ||= { kind: 'acquaintances', score: 0, note: '', updatedAt: 0 });
    const before = r.kind;
    r.score = clamp(Math.round(r.score + (Number(change) || 0)), -100, 100);
    const k = setRel(w, a, b) ? '' : str(kind, 24).toLowerCase().replace(/[^a-z \-']/g, '').trim();
    if (k) r.kind = k;
    if (note) r.note = str(note, 120);
    r.updatedAt = Date.now();
    return k && k !== before ? k : null;
  }

  // Everyone a character has feelings about, strongest first.
  function relsOf(w, id) {
    return cast(w).filter((o) => o.id !== id).map((o) => ({ other: o, rel: relOf(w, id, o.id) })).filter((x) => x.rel)
      .sort((x, y) => Math.abs(y.rel.score) - Math.abs(x.rel.score));
  }

  // ---------- places ----------

  const placeById = (w, id) => w.places.find((p) => p.id === id) || null;
  const placeOf = (w, charId) => placeById(w, w.whereabouts[charId]);
  const peopleAt = (w, placeId) => worldChars(w).filter((c) => w.whereabouts[c.id] === placeId);

  // Everyone moves around now and then: mostly to their usual places, sometimes anywhere,
  // sometimes nowhere you can find them. No AI call.
  function moveAround(w, force = false) {
    if (!w.places.length || (!force && Date.now() - (w.movedAt || 0) < 40 * 60_000)) return;
    for (const c of worldChars(w)) {
      const usual = w.places.filter((p) => p.regulars?.includes(c.id));
      const r = Math.random();
      w.whereabouts[c.id] = r < 0.2 ? null : (usual.length && r < 0.8 ? pick(usual) : pick(w.places)).id;
    }
    w.movedAt = Date.now();
    Store.save();
  }

  // ---------- goals ----------

  const arcOf = (w, id) => w.arcs?.[id] || null;
  const goalKnown = (w, id) => Boolean(arcOf(w, id)?.known) || bondOf(w, id).affinity >= 25;
  const newArc = (goal, past = []) => ({ goal: str(goal, 120), progress: 10, stage: '', status: 'active', known: false, since: Date.now(), past });

  function setGoal(w, c, goal) {
    const old = arcOf(w, c.id);
    const past = [...(old?.past || []), ...(old?.goal ? [{ goal: old.goal, status: old.status === 'active' ? 'dropped' : old.status, at: Date.now() }] : [])].slice(-6);
    w.arcs[c.id] = newArc(goal, past);
  }

  function endGoal(w, c, status) {
    const a = arcOf(w, c.id);
    if (!a || a.status !== 'active') return;
    a.status = status;
    a.progress = status === 'won' ? 100 : a.progress;
    a.endedAt = Date.now();
    happen(w, status === 'won' ? `${c.name} got what they were after: ${a.goal}.` : `${c.name}'s plan fell apart: ${a.goal}.`);
    say(w, status === 'won' ? `${c.name} got what they wanted: ${a.goal}` : `${c.name}'s plan fell apart: ${a.goal}`, status === 'won' ? 'ok' : '');
    Engine.post(w.id, c.id, status === 'won'
      ? `You just got something you've wanted for a while: ${a.goal}. Squawk about it, true to who you are.`
      : `Something you wanted (${a.goal}) just fell apart. Squawk about it, openly or vaguely.`);
  }

  // Moves a goal on by `delta`; reaching 100 wins it, falling to 0 loses it.
  function pushGoal(w, c, delta, stage = '') {
    const a = arcOf(w, c.id);
    if (!a || a.status !== 'active' || !a.goal) return;
    a.progress = clamp(a.progress + delta, 0, 100);
    if (stage) a.stage = str(stage, 160);
    if (a.progress >= 100) endGoal(w, c, 'won');
    else if (a.progress <= 0) endGoal(w, c, 'lost');
  }

  // ---------- secrets ----------

  const secretsOf = (w, id) => w.secrets.filter((s) => s.charId === id);
  const canMeet = (w, id) => w.characterIds.includes(id) && id !== w.playAs && !isDead(w, id) && !Life.blocked(w, id);

  // Someone who now trusts you enough to tell you their secret.
  const confider = (w) => shuffle(w.secrets).find((s) => !s.known && !s.spread && canMeet(w, s.charId) && bondOf(w, s.charId).affinity >= s.trust) || null;

  async function confide(worldId, secretId) {
    const w = getWorld(worldId), s = w?.secrets.find((x) => x.id === secretId), c = s && getChar(s.charId);
    if (!c || s.known) return false;
    if (!(await Engine.sendDm(worldId, c.id, { note: `You've come to trust @${w.user.handle} enough to tell them a secret you keep from everyone: "${s.text}". Confide it in a private message now, in your own voice: 1-3 sentences, maybe nervous, maybe asking them to keep it quiet.` }))) return false;
    if (!getWorld(worldId)) return true;
    s.known = true;
    s.learnedAt = Date.now();
    remember(w, c.id, `Trusted ${w.user.name} with a secret: ${s.text}`, 'secret');
    Store.save();
    emit('society', { worldId });
    return true;
  }

  // Squawked about it: everyone knows now, and the owner is hurt.
  function spilled(w, secretId, sq) {
    const s = w.secrets.find((x) => x.id === secretId), c = s && getChar(s.charId);
    if (!c || s.spread) return;
    s.spread = true;
    s.known = true;
    happen(w, `${w.user.name} exposed ${c.name}'s secret on Squawk: ${s.text}`);
    remember(w, c.id, `${w.user.name} exposed their secret to everyone on Squawk: ${s.text}`, 'secret');
    Life.apply(w, { feeling: -22, effects: { clout: 3 } }, { kind: 'secret', label: `You exposed ${c.name}'s secret`, text: sq.text, charId: c.id, thought: 'I trusted them.', inPerson: false });
    if (canMeet(w, c.id)) Engine.post(w.id, c.id, `@${w.user.handle} just exposed your secret to everyone on Squawk ("${s.text}"). Squawk your reaction, true to who you are.`);
  }

  // ---------- favors ----------

  const openFavors = (w) => w.favors.filter((f) => f.status === 'open');

  function favorAsker(w) {
    if (openFavors(w).length >= 3) return null;
    return shuffle(worldChars(w)).find((c) => !Life.blocked(w, c.id) && bondOf(w, c.id).affinity > -30 && !w.favors.some((f) => f.charId === c.id && f.status === 'open')) || null;
  }

  async function askFavor(worldId, charId) {
    const w = getWorld(worldId), c = getChar(charId);
    if (!w || !c) return false;
    const goal = arcOf(w, c.id)?.status === 'active' ? arcOf(w, c.id).goal : '';
    const have = cashOf(w, c.id);
    const j = await Engine.json([
      { role: 'system', content: Life.lifeSystem(w, c) },
      { role: 'user', content: `${c.name} (@${c.handle}) needs a favor from the player and asks for it in a private message.${c.style ? ` ${c.name}'s writing style: ${c.style}` : ''}${goal ? `\nWhat ${c.name} is after lately: ${goal}.` : ''}\n\nReturn JSON: {"title": "the favor, max 6 words", "message": "${c.name}'s DM asking for it, in their own voice and writing style, 1-3 sentences", "task": "what the player has to do, one sentence, second person", "reward": money ${c.name} would pay (0 if nothing; they have ${have} ${currencyName(w)}), "days": how many days the player has, 1 to 3}` },
    ]);
    if (!getWorld(worldId) || isDead(w, c.id)) return false;
    const title = str(j.title, 60), message = str(j.message, 600), task = str(j.task, 300);
    if (!title || !message) throw new Error("The AI didn't come up with a favor. Try again.");
    const f = { id: uid(), charId: c.id, title, task: task || title, reward: num(j.reward, 0, have), dueDay: worldDay(w) + num(j.days, 1, 3), status: 'open', outcome: '', createdAt: Date.now() };
    w.favors.push(f);
    if (w.favors.length > 60) w.favors.splice(0, w.favors.length - 60);
    dmThread(w, c.id).push({ id: uid(), from: c.id, text: message, createdAt: Date.now(), read: false, logged: true, favorId: f.id });
    Store.save();
    emit('dm', { worldId, charId: c.id, fromChar: true });
    return true;
  }

  // mode: 'help' or 'betray'. Returns what happened, for the result sheet.
  async function doFavor(worldId, favorId, mode, how = '') {
    const w = getWorld(worldId), f = w.favors.find((x) => x.id === favorId), c = f && getChar(f.charId);
    if (!c || f.status !== 'open') throw new Error('That favor is no longer open.');
    const said = String(how).trim().slice(0, 500);
    const j = await Engine.json([
      { role: 'system', content: Life.lifeSystem(w, c) },
      { role: 'user', content: `${c.name} asked the player for a favor, "${f.title}": ${f.task}${f.reward ? ` They promised ${fmtCash(w, f.reward)} for it.` : ''}\n\n${mode === 'help' ? 'The player does it.' : `The player betrays ${c.name}: they agree, then secretly work against it or do the opposite.`}${said ? ` How, in their own words: "${said}". Follow that closely.` : ''} Decide how it goes, true to this world and the people in it.\n\nReturn JSON: {"story": "2-4 sentences, second person, present tense", ${mode === 'help' ? '"success": true or false (did it work out?)' : `"caught": true or false (does ${c.name} find out it was the player?)`}, "feeling": how ${c.name}'s feelings toward the player change (-25 to 25), "effects": ${Life.FX_SHAPE}, "followers": 0, "cash": money the player gains or loses on top of any promised reward (usually 0), "status": "${c.name}'s new Squawk status, max 8 words", "thought": "${c.name}'s private thought about the player, max 20 words, first person", "achievement": ""}` },
    ]);
    if (f.status !== 'open') throw new Error('That favor is no longer open.');
    const yes = (v) => v === true || v === 'true';
    const story = str(j.story, 900);
    let note = '', extra = num(j.cash, -1e6, 1e6);
    if (mode === 'help' && yes(j.success)) {
      f.status = 'done';
      const paid = Math.min(f.reward, cashOf(w, c.id));
      if (paid) { addCash(w, c.id, -paid); extra += paid; note = `${c.name} paid you ${fmtCash(w, paid)}.`; }
      w.counters.favors = (w.counters.favors || 0) + 1;
      remember(w, c.id, `${w.user.name} came through on a favor: ${f.title}`, 'favor');
    } else if (mode === 'help') {
      f.status = 'failed';
      note = "It didn't work out.";
      remember(w, c.id, `${w.user.name} tried to help with "${f.title}", but it didn't work out`, 'favor');
    } else {
      f.status = 'betrayed';
      const caught = yes(j.caught);
      note = caught ? `${c.name} knows it was you.` : `${c.name} has no idea it was you. For now.`;
      remember(w, c.id, caught ? `${w.user.name} betrayed them over "${f.title}"` : `${w.user.name} said yes to "${f.title}", but it all went wrong`, 'favor');
    }
    f.outcome = story;
    const label = `${mode === 'help' ? 'Favor' : 'Betrayed a favor'} for ${c.name}: ${f.title}`;
    const res = Life.apply(w, { ...j, cash: extra }, { kind: 'favor', label, text: story, charId: c.id, status: str(j.status, 70), thought: str(j.thought, 220) });
    return { title: label, story, note, res };
  }

  function declineFavor(w, favorId) {
    const f = w.favors.find((x) => x.id === favorId), c = f && getChar(f.charId);
    if (!c || f.status !== 'open') return null;
    f.status = 'declined';
    remember(w, c.id, `${w.user.name} turned down their favor: ${f.title}`, 'favor');
    return Life.apply(w, { feeling: -3 }, { kind: 'favor', label: `You said no to ${c.name}: ${f.title}`, charId: c.id });
  }

  // Favors nobody did in time.
  function checkDue(w) {
    for (const f of openFavors(w)) {
      const c = getChar(f.charId);
      if (!c || isDead(w, c.id)) { f.status = 'void'; continue; }
      if (worldDay(w) <= f.dueDay) continue;
      f.status = 'forgotten';
      remember(w, c.id, `${w.user.name} never did the favor they asked for: ${f.title}`, 'favor');
      Life.apply(w, { feeling: -8 }, { kind: 'favor', label: `You forgot ${c.name}'s favor: ${f.title}`, charId: c.id });
    }
  }

  // ---------- death and coming back ----------

  // The character you play can die too: you go back to being yourself (your own profile never dies).
  // from: what killed them, when it can be taken back (an event's narration: "eventId:turn").
  // force: the Danger Zone in World settings, which works even with character death off.
  function kill(w, charId, cause, from = null, force = false) {
    const c = getChar(charId);
    if (!c || (!w.interaction.death && !force) || isDead(w, charId) || !w.characterIds.includes(charId)) return false;
    const you = charId === w.playAs;
    w.dead[charId] = { at: Date.now(), cause: str(cause, 200) || 'Nobody is quite sure how.', options: null, from, you };
    delete w.whereabouts[charId];
    for (const f of openFavors(w)) if (f.charId === charId) f.status = 'void';
    if (w.pendingCard?.charId === charId) w.pendingCard = null;
    happen(w, `${c.name} died. ${w.dead[charId].cause}`);
    // Losing someone close caps the happiness of everyone who was (you too) while they're gone (see griefOf).
    const grief = griefStrikes(w)[meId(w)] || 0;
    w.log.push({ id: uid(), createdAt: Date.now(), kind: 'death', label: you ? `You died as ${c.name}` : `${c.name} died`, text: w.dead[charId].cause, as: w.playAs || null, entries: [], followers: 0, stats: grief ? { happiness: -grief } : {}, read: false, quiet: true, deathOf: charId, from });
    if (you) {
      // What you were in the middle of is over. Events you died in (force: the Danger Zone, which
      // asks the AI nothing) are wrapped up first, as you were; then you're yourself again.
      const open = w.events.filter((e) => !e.done && !e.busy);
      for (const e of open) e.ended = true;
      const toEnd = force ? [] : open.filter((e) => e.turns.length);
      let left = toEnd.length;
      const after = () => {
        if (--left > 0 || w.playAs !== charId || !isDead(w, charId)) return; // brought back meanwhile
        setPlayAs(w, null);
        Store.save();
        if (inWorld(w.id)) { closeModal(); setTimeout(() => youDiedModal(w.id, charId), 400); }
      };
      if (toEnd.length) for (const e of toEnd) Engine.endEvent(w.id, e.id, after);
      else { left = 1; after(); }
    }
    Store.save();
    if (!you) say(w, `${c.name} has died.${griefOf(w)?.charId === charId ? ` Losing them hurts: your happiness can't go above ${griefOf(w).cap}% while they're gone.` : ''}${everyoneDied(w) ? ' Nobody else is left: add characters from Who\'s here.' : ''}`, 'error');
    // The people closest to them say something.
    const close = relsOf(w, charId).filter((x) => canMeet(w, x.other.id) && x.rel.score > -20).slice(0, 2);
    for (const { other } of close) Engine.post(w.id, other.id, `${c.name} (@${c.handle}) just died: ${w.dead[charId].cause} Squawk about it, true to how you felt about them.`);
    emit('society', { worldId: w.id });
    return true;
  }

  function revive(w, charId, how) {
    const c = getChar(charId);
    if (!c || !isDead(w, charId)) return null;
    const d = w.dead[charId];
    delete w.dead[charId];
    liftGrief(w, d);
    const st = statsOf(w, charId);
    st.health = Math.max(st.health, 25); // back on their feet, if not quite well
    w.counters.revives = (w.counters.revives || 0) + 1;
    happen(w, `${c.name} came back from the dead thanks to ${w.user.name}: ${how}`);
    remember(w, charId, `${w.user.name} brought them back from the dead: ${how}`, 'revive');
    const res = Life.apply(w, { feeling: 25 }, { kind: 'revive', label: `You brought ${c.name} back`, text: how, charId, free: true, thought: "I'm back. Because of them." });
    Engine.post(w.id, charId, `You just came back from the dead, thanks to @${w.user.handle} (${how}). Squawk about it, true to who you are.`);
    emit('society', { worldId: w.id });
    return res;
  }

  // The Danger Zone: alive again, no questions asked (no cost, no quest, no credit to you).
  // How someone has changed as a person: from their lives, or written by you (mine). The AI's
  // entries make way for newer ones; yours stay until you remove them.
  // What the AI is told: every change you wrote, and the latest n from their lives.
  function driftFor(w, charId, n) {
    const list = w.drift[charId] || [], theirs = list.filter((d) => !d.mine).slice(-n);
    return list.filter((d) => d.mine || theirs.includes(d));
  }

  function addDrift(w, charId, text, mine = false) {
    const list = (w.drift[charId] ||= []);
    list.push({ at: Date.now(), text, ...(mine && { mine: true }) });
    while (list.filter((d) => !d.mine).length > 8) list.splice(list.findIndex((d) => !d.mine), 1);
  }

  function bringBack(w, charId) {
    const c = getChar(charId);
    if (!c || !isDead(w, charId)) return false;
    const d = w.dead[charId];
    delete w.dead[charId];
    liftGrief(w, d);
    const st = statsOf(w, charId);
    st.health = Math.max(st.health, 25);
    happen(w, `${c.name} is alive again.`);
    Store.save();
    emit('society', { worldId: w.id });
    return true;
  }

  // ---------- spotting deaths in what happens in person ----------
  // Events, quests and in-person actions are stories the AI writes, and someone may die in them.
  // A second, careful AI call reads the story and says who (if anyone) truly died, so that
  // fainting or "dying of laughter" never kills anyone. Only for what happens in person: never
  // squawks, DMs, group chats or live rooms. Only when the world allows death.

  // Examples for the check. Names are placeholders, never the real cast.
  const NOT_DEATHS = [
    "Mara's knees buckle at the top of the hill and she blacks out until sunset.",
    'Tobin collapses from the heat; a splash of cold water brings him round.',
    "Wren hugs the present to her chest and says she could die happy right now.",
    'Tobin is dying of laughter at your terrible pun.',
    'Mara goes limp in your arms. She is out cold, but her chest still rises and falls.',
    'The fall knocks Wren unconscious for the rest of the night.',
    'Tobin nearly drowns before you haul him, coughing, onto the dock.',
    '"Tell anyone and you\'re dead," Mara whispers.',
    'Wren plays dead until the guard walks off, then winks at you.',
    "Tobin's character dies in the last act of the play, and he gets up to take a bow.",
    'Mara dreams that she is falling forever, then wakes with a gasp.',
    'You feel half dead after the night shift.',
  ];
  const DEATHS = [
    "Mara's eyes find yours one final time, and then the spark in them goes out.",
    "Tobin's breathing slows, then stops. His hand goes slack in yours.",
    "When you get back to the cabin, Wren is lying on the floorboards, cold and still. She isn't breathing.",
    "You push the door open and find Tobin's body slumped against the wall, the candle long burned out.",
    'The blade finds its mark. Mara crumples and never gets up again.',
    'The current drags Wren under, and the next morning they find her washed up on the shore.',
    'With one last weak smile, Tobin closes his eyes for good.',
    "The healer pulls the sheet over Mara's face and shakes her head.",
    'The ground rushes up to meet you, and then there is nothing, ever again.',
  ];

  // ids: the people in the scene; the one you play is added. Kills whoever truly died.
  async function checkDeaths(worldId, text, ids, from = null) {
    const w = getWorld(worldId);
    if (!w?.interaction.death || !activeProvider() || !String(text || '').trim()) return [];
    const people = [...new Set([...ids, w.playAs])].map((id) => id && getChar(id)).filter((c) => c && w.characterIds.includes(c.id) && !isDead(w, c.id));
    if (!people.length) return [];
    const j = await Engine.json([
      { role: 'system', content: 'You check story text from an interactive fiction game for character deaths. Be careful: a false alarm kills off a character the player cares about, so only report a death the text makes certain. Output ONLY a JSON object.' },
      { role: 'user', content: `People in this scene:\n${people.map((c) => `- @${c.handle} (${c.name})${c.id === w.playAs ? ', the player: the story calls them "you"' : ''}`).join('\n')}

The story text:
---
${String(text).slice(0, 6000)}
---

Did any of these people die in this text, for real and for good, right here? Count a death only when the text says or clearly shows that they are dead: killed, breathing their last, the life going out of their eyes, found lifeless.
NOT a death: fainting, passing out, being knocked out, falling asleep, a coma, being badly hurt or nearly dying, figures of speech ("dying of laughter", "I could die", "dead tired", "you're dead to me"), jokes, threats, plans, dreams, visions, rumours, a death in a play or a game, faking death, a death that happened long before this scene, or anyone not listed above.

These are NOT deaths:
${NOT_DEATHS.map((x) => '- ' + x).join('\n')}

These ARE deaths:
${DEATHS.map((x) => '- ' + x).join('\n')}

Return JSON: {"deaths": [{"who": "@handle", "how": "one sentence on how they died, past tense"}]}
Use an empty list when nobody died, and whenever you are not sure.` },
    ], 0.1);
    const w2 = getWorld(worldId);
    if (!w2) return [];
    const died = [];
    for (const d of (Array.isArray(j.deaths) ? j.deaths : []).slice(0, 4)) {
      const c = findIn(people, d?.who);
      if (c && kill(w2, c.id, str(d.how, 200) || 'Died.', from)) died.push(c);
    }
    return died;
  }

  // Runs the check in the queue, after what happened is already on screen.
  function watchForDeaths(w, text, ids = [], from = null) {
    if (!w?.interaction.death || !activeProvider() || !String(text || '').trim()) return;
    Life.queued(() => checkDeaths(w.id, text, ids.filter(Boolean), from)).catch((e) => console.warn('Death check:', e.message));
  }

  // A narration was rewritten or regenerated: whoever died in the old one is alive again.
  function undoDeathsFrom(w, from) {
    for (const [id, d] of Object.entries(w.dead)) {
      if (!from || d.from !== from) continue;
      const c = getChar(id);
      delete w.dead[id];
      liftGrief(w, d); // that grief never happened
      w.log = w.log.filter((l) => !(l.kind === 'death' && l.deathOf === id && l.from === from));
      w.happenings = w.happenings.filter((h) => !(h.at >= d.at && c && h.text.startsWith(`${c.name} died.`)));
      if (d.you && !w.playAs) setPlayAs(w, id); // you were playing them
    }
  }

  // In-world ways to bring someone back, made up once per death.
  async function reviveOptions(worldId, charId) {
    const w = getWorld(worldId), c = getChar(charId), d = w?.dead[charId];
    if (!d) throw new Error(`${c?.name || 'They'} isn't dead.`);
    if (d.options?.length) return d.options;
    const j = await Engine.json([
      { role: 'system', content: `You run the life simulation of "${w.name}". ${w.description || ''}\n${w.rules?.trim() ? 'World rules:\n' + w.rules.trim() : ''}\n\n${worldTone(w)}\n\n${HUMAN_RULES}\n\nOutput ONLY a JSON object.` },
      { role: 'user', content: `${c.name} (@${c.handle}) has died: ${d.cause}\nThe player wants to bring them back. Invent 2 or 3 ways to do it that fit this world and its rules (a ritual, a favor from someone powerful, a rare cure, a legal loophole, a quest…). Each costs something: money (the player has ${fmtCash(w, cashOf(w, 'user'))}), or a dangerous quest.\n\nReturn JSON: {"options": [{"label": "max 6 words", "desc": "one sentence: what it takes", "cost": money it costs (0 for a quest), "chance": how likely it works, 10 to 95, "quest": true if it means going on a quest, else false}]}` },
    ]);
    const options = (Array.isArray(j.options) ? j.options : []).slice(0, 3).map((o) => ({
      id: uid(), label: str(o?.label, 60), desc: str(o?.desc, 240), cost: num(o?.cost, 0, 1e9), chance: num(o?.chance, 10, 95), quest: o?.quest === true || o?.quest === 'true',
    })).filter((o) => o.label);
    if (!options.length) throw new Error("The AI didn't come up with a way back. Try again.");
    if (isDead(w, charId)) { w.dead[charId].options = options; Store.save(); }
    return options;
  }

  // Who would come along on a quest to bring someone back: whoever liked them most.
  const reviveCompanion = (w, charId) => relsOf(w, charId).filter((x) => canMeet(w, x.other.id)).sort((a, b) => b.rel.score - a.rel.score)[0]?.other || worldChars(w).find((c) => !Life.blocked(w, c.id)) || null;

  // ---------- you meddling in their lives ----------

  // mode 'bond': bring two characters together; 'split': stir up trouble between them.
  async function meddle(worldId, aId, bId, mode, how = '') {
    const w = getWorld(worldId), a = getChar(aId), b = getChar(bId);
    const r = relOf(w, aId, bId);
    const said = String(how).trim().slice(0, 500);
    const j = await Engine.json([
      { role: 'system', content: `${Life.lifeSystem(w, a)}\n\n${Life.personBlock(w, b)}` },
      { role: 'user', content: `How ${a.name} and ${b.name} feel about each other now: ${r ? `${r.kind} (${r.score > 0 ? '+' : ''}${r.score} from -100 to 100)${r.note ? `, ${r.note}` : ''}` : 'they barely know each other'}.\n\nThe player ${mode === 'bond' ? 'brings them together: introduces them, sets them up, or helps them make up' : 'stirs up trouble between them: plays them against each other'}.${said ? ` How, in their own words: "${said}". Follow that closely.` : ''} Decide what happens, true to both of them.\n\nReturn JSON: {"story": "2-4 sentences, second person, present tense; they may speak", "change": how their feelings for each other change (-30 to 30), "kind": "what they are to each other now in 1-2 words (friends, rivals, dating, enemies…), or empty if unchanged", "note": "why, max 12 words", "people": [{"handle": "@${a.handle}", "feeling": change toward the player (-20 to 20), "thought": "private thought about the player, max 20 words"}, {"handle": "@${b.handle}", "feeling": 0, "thought": ""}], "effects": ${Life.FX_SHAPE}, "followers": 0, "achievement": ""}` },
    ]);
    const story = str(j.story, 900);
    const kind = changeRel(w, aId, bId, { change: num(j.change, -30, 30), kind: j.kind, note: j.note });
    const people = [a, b].map((p) => {
      const e = (Array.isArray(j.people) ? j.people : []).find((x) => handleKey(x?.handle) === p.handle.toLowerCase()) || {};
      return { charId: p.id, feeling: e.feeling, thought: str(e.thought, 220) };
    });
    const label = `${mode === 'bond' ? 'Brought together' : 'Stirred up trouble between'} ${a.name} and ${b.name}`;
    for (const p of [a, b]) remember(w, p.id, `${w.user.name} ${mode === 'bond' ? 'brought them together with' : 'turned them against'} ${(p === a ? b : a).name}`, 'meddle');
    if (kind) happen(w, `${a.name} and ${b.name} are now ${kind}.`);
    const res = Life.apply(w, j, { kind: 'meddle', label, text: story, people });
    return { title: label, story, note: kind ? `${a.name} and ${b.name} are now ${kind}.` : '', res };
  }

  // mode 'help' or 'hinder' a character's goal.
  async function nudgeGoal(worldId, charId, mode, how = '') {
    const w = getWorld(worldId), c = getChar(charId), a = arcOf(w, charId);
    if (!a || a.status !== 'active' || !a.goal) throw new Error(`${c.name} isn't working toward anything right now.`);
    const said = String(how).trim().slice(0, 500);
    const j = await Engine.json([
      { role: 'system', content: Life.lifeSystem(w, c) },
      { role: 'user', content: `${c.name} wants this: ${a.goal} (about ${a.progress}% of the way there${a.stage ? `; lately: ${a.stage}` : ''}).\n\nThe player ${mode === 'help' ? 'helps them get it' : 'gets in their way'}.${said ? ` How, in their own words: "${said}". Follow that closely.` : ''} Decide what happens, true to this world.\n\nReturn JSON: {"story": "2-4 sentences, second person, present tense", "progress": how far it moves ${c.name} toward the goal (-30 to 30), "stage": "where things stand now, max 15 words", "feeling": how ${c.name}'s feelings toward the player change (-25 to 25), "effects": ${Life.FX_SHAPE}, "followers": 0, "cash": money the player gains or loses (usually 0), "status": "${c.name}'s new Squawk status, max 8 words", "thought": "${c.name}'s private thought about the player, max 20 words", "achievement": ""}` },
    ]);
    const story = str(j.story, 900);
    a.known = true;
    pushGoal(w, c, num(j.progress, -30, 30), j.stage);
    remember(w, charId, `${w.user.name} ${mode === 'help' ? 'helped them' : 'got in their way'} with: ${a.goal}`, 'goal');
    const label = `${mode === 'help' ? 'Helped' : 'Got in the way of'} ${c.name}: ${a.goal}`;
    const res = Life.apply(w, j, { kind: 'goal', label, text: story, charId, status: str(j.status, 70), thought: str(j.thought, 220) });
    const now = arcOf(w, charId);
    return { title: label, story, note: now.status === 'won' ? `${c.name} got it!` : now.status === 'lost' ? `${c.name}'s plan fell apart.` : `${c.name} is about ${now.progress}% of the way there.`, res };
  }

  // Going somewhere nobody is.
  async function explore(worldId, placeId) {
    const w = getWorld(worldId), p = placeById(w, placeId);
    const j = await Engine.json([
      { role: 'system', content: Life.lifeSystem(w, null) },
      { role: 'user', content: `The player goes to ${p.name} (${p.desc}). None of the main characters are there right now. Write what they find or get up to there, specific to this place and world.\n\nReturn JSON: {"story": "2-3 sentences, second person, present tense", "effects": ${Life.FX_SHAPE}, "followers": 0, "cash": money found, earned or spent (usually 0 or small), "achievement": ""}\nEffects are integers from -10 to 10, mostly small.` },
    ]);
    const story = str(j.story, 900);
    const res = Life.apply(w, j, { kind: 'place', label: `You went to ${p.name}`, text: story });
    return { title: p.name, story, res };
  }

  // ---------- making their lives ----------

  // What's still missing: the world's places, and for characters who don't have them yet,
  // what they want, a secret, where they hang out and how they feel about everyone else.
  // Tried at most every few minutes, so a failing AI isn't asked over and over.
  const setupTried = {};
  const setupDue = (w) => {
    if (!needsSetup(w) || Date.now() - (setupTried[w.id] || 0) < 4 * 60_000) return false;
    setupTried[w.id] = Date.now();
    return true;
  };
  const needsSetup = (w) => worldChars(w).length > 0 && (!w.places.length || worldChars(w).some((c) => !w.arcs[c.id]));

  async function setup(worldId) {
    const w = getWorld(worldId);
    if (!w || !needsSetup(w)) return false;
    const everyone = living(w);
    const fresh = worldChars(w).filter((c) => !w.arcs[c.id]);
    const makePlaces = !w.places.length;
    const pairs = [];
    for (const c of fresh) for (const o of everyone) {
      if (o.id !== c.id && !relOf(w, c.id, o.id) && !pairs.some(([x, y]) => (x === o && y === c))) pairs.push([c, o]);
    }
    const j = await Engine.json([
      { role: 'system', content: `You build the hidden inner lives of the characters of "${w.name}", a world on Squawk, a Twitter-like social network. ${w.description || ''}\n${w.rules?.trim() ? 'World rules:\n' + w.rules.trim() : ''}\n\n${worldTone(w)}\n\n${HUMAN_RULES}\n\nOutput ONLY a JSON object.` },
      { role: 'user', content: [
        `Characters:\n${everyone.map((c) => `- ${c.name} (@${c.handle})${c.bio ? `: ${c.bio}` : ''}${c.personality ? ` ${c.personality.slice(0, 300)}` : ''}${charRole(w, c.id) ? ` In this world: ${charRole(w, c.id).slice(0, 300)}` : ''}`).join('\n')}`,
        !makePlaces && `Places in this world: ${w.places.map((p) => p.name).join(', ')}`,
        `Return JSON with these keys:`,
        makePlaces && `"places": 5 to 7 places in this world where people hang out, work, shop or get into trouble: [{"name": "max 4 words", "desc": "one sentence"}]`,
        fresh.length && `"hangouts": for each of ${fresh.map((c) => '@' + c.handle).join(', ')}, the 1-3 places they usually are: {"@handle": ["place name"]}`,
        fresh.length && `"people": one entry for each of ${fresh.map((c) => '@' + c.handle).join(', ')}: {"who": "@handle", "goal": "something they want right now and are working toward, max 12 words", "secret": "something they hide from everyone, one sentence", "trust": how close someone must be before they'd tell it, 20 to 80}`,
        pairs.length && `"relationships": one entry for each of these pairs: ${pairs.slice(0, 40).map(([a, b]) => `@${a.handle} & @${b.handle}`).join(', ')}: {"a": "@handle", "b": "@handle", "kind": "1-2 words: friends, rivals, enemies, crush, dating, exes, family, colleagues, acquaintances…", "score": how they feel about each other, -100 to 100, "note": "why, max 12 words"}. Build on anything their bios and personalities say about each other.`,
        pairs.some(([a, b]) => setRel(w, a.id, b.id)) && `The player already decided these, so follow them: ${pairs.filter(([a, b]) => setRel(w, a.id, b.id)).map(([a, b]) => `@${a.handle} & @${b.handle} are ${setRel(w, a.id, b.id).name}${relDesc(w, a.id, b.id) ? ` (${relDesc(w, a.id, b.id)})` : ''}`).join('; ')}.`,
      ].filter(Boolean).join('\n') },
    ]);
    const w2 = getWorld(worldId);
    if (!w2) return false;
    if (makePlaces && !w2.places.length) {
      w2.places = (Array.isArray(j.places) ? j.places : []).slice(0, 8).map((p) => ({ id: uid(), name: str(p?.name, 40), desc: str(p?.desc, 200), regulars: [] })).filter((p) => p.name);
    }
    const hang = j.hangouts && typeof j.hangouts === 'object' ? j.hangouts : {};
    for (const [h, list] of Object.entries(hang)) {
      const c = findIn(fresh, h);
      if (!c) continue;
      for (const name of Array.isArray(list) ? list : [list]) {
        const p = w2.places.find((x) => x.name.toLowerCase() === String(name || '').toLowerCase().trim());
        if (p && !p.regulars.includes(c.id)) p.regulars.push(c.id);
      }
    }
    for (const c of fresh) {
      const e = (Array.isArray(j.people) ? j.people : []).find((x) => findIn([c], x?.who)) || {};
      w2.arcs[c.id] = newArc(e.goal);
      const secret = str(e.secret, 300);
      if (secret) w2.secrets.push({ id: uid(), charId: c.id, text: secret, trust: num(e.trust, 20, 80) || 50, known: false, spread: false, learnedAt: 0 });
    }
    for (const r of Array.isArray(j.relationships) ? j.relationships : []) {
      const a = findIn(everyone, r?.a), b = findIn(everyone, r?.b);
      if (a && b && a !== b && !relOf(w2, a.id, b.id)) changeRel(w2, a.id, b.id, { change: num(r.score, -100, 100), kind: r.kind || 'acquaintances', note: r.note });
    }
    moveAround(w2, true);
    Store.save();
    emit('society', { worldId });
    return true;
  }

  // ---------- the pulse: their lives move on ----------

  const DEATH_ODDS = [0.02, 0.04, 0.07, 0.11, 0.16]; // per pulse, by chaos 1-5

  async function pulse(worldId, { overnight = false } = {}) {
    const w = getWorld(worldId);
    const chars = worldChars(w);
    if (!w || !chars.length || !activeProvider()) return false;
    const mayDie = w.interaction.death && chars.length >= 2 && Math.random() < DEATH_ODDS[(w.interaction.chaos || 3) - 1] * (overnight ? 1.5 : 1);
    const since = w.pulseAt || 0;
    const sqs = w.squawks.slice(-24).map((s) => { const a = author(w, s.authorId); return `- ${a.name} (@${a.handle})${s.parentId ? ' replied' : ''}: ${s.text}`; }).join('\n');
    const youDid = w.log.filter((l) => l.createdAt > since && l.label).slice(-6).map((l) => `- ${l.label}`).join('\n');
    const people = chars.map((c) => {
      const a = arcOf(w, c.id), d = driftFor(w, c.id, 2).map((x) => x.text).join('; ');
      const rels = relsOf(w, c.id).filter((x) => !isDead(w, x.other.id)).slice(0, 5).map((x) => `@${x.other.handle} ${x.rel.kind} ${x.rel.score > 0 ? '+' : ''}${x.rel.score}${setRel(w, c.id, x.other.id) ? ` (set by the player, keep it${relDesc(w, c.id, x.other.id) ? `: ${relDesc(w, c.id, x.other.id).slice(0, 120)}` : ''})` : ''}`).join(', ');
      return `@${c.handle} (${c.name}): ${(c.personality || c.bio || '').slice(0, 200)}${charRole(w, c.id) ? ` In this world: ${charRole(w, c.id).slice(0, 200)}` : ''}\n  Wants: ${a?.status === 'active' && a.goal ? `${a.goal} (${a.progress}%${a.stage ? `; lately: ${a.stage}` : ''})` : 'nothing in particular right now'}. Money: ${cashOf(w, c.id)}.${d ? ` Lately changed: ${d}.` : ''}${rels ? `\n  Feels about others: ${rels}` : ''}`;
    }).join('\n');
    const j = await Engine.json([
      { role: 'system', content: `You move the characters' lives forward in "${w.name}", a world on Squawk, a Twitter-like social network. ${w.description || ''}\n${w.rules?.trim() ? 'World rules:\n' + w.rules.trim() : ''}\nMoney here is called ${currencyName(w)}.\n\n${worldTone(w)}\n\n${HUMAN_RULES}\n\nOutput ONLY a JSON object.` },
      { role: 'user', content: [
        `The characters:\n${people}`,
        sqs && `Recent squawks:\n${sqs}`,
        youDid && `What ${w.user.name} (@${w.user.handle}, the player) did lately:\n${youDid}`,
        w.happenings.length && `Earlier in their lives:\n${w.happenings.slice(-6).map((h) => '- ' + h.text).join('\n')}`,
        `${overnight ? 'A night has passed.' : 'Some time has passed.'} Decide what changed in their lives, off-screen, building on everything above. Small steps; most things stay the same.`,
        `Return JSON:\n{"relationships": [{"a": "@handle", "b": "@handle", "change": -15 to 15, "kind": "what they are now in 1-2 words, or empty if unchanged", "note": "why, max 12 words"}], "goals": [{"who": "@handle", "progress": -20 to 20, "stage": "what they did about it, max 15 words", "done": "won, lost, or empty", "next": "if done, what they want next, max 12 words"}], "drift": [{"who": "@handle", "change": "how they've changed as a person, max 15 words"}], "cash": [{"who": "@handle", "change": money gained or lost}], ${mayDie ? '"death": {"who": "@handle", "cause": "one sentence"} or null, ' : ''}"headline": "the most notable thing that happened, one sentence"}`,
        `Use 1-4 relationship changes, a goal entry for most characters, and drift only when something big changed someone (usually none).${mayDie ? ' This world allows death: one character MAY die now if it fits their story and the tone of this world. Usually nobody dies: use null unless it truly fits.' : ''}`,
      ].filter(Boolean).join('\n\n') },
    ]);
    const w2 = getWorld(worldId);
    if (!w2) return false;
    const live = worldChars(w2);
    for (const r of (Array.isArray(j.relationships) ? j.relationships : []).slice(0, 6)) {
      const a = findIn(live, r?.a), b = findIn(live, r?.b);
      if (!a || !b || a === b) continue;
      const kind = changeRel(w2, a.id, b.id, { change: num(r.change, -15, 15), kind: r.kind, note: r.note });
      if (kind) { happen(w2, `${a.name} and ${b.name} are now ${kind}${r.note ? `: ${str(r.note, 120)}` : ''}.`); say(w2, `${a.name} and ${b.name} are now ${kind}.`); }
    }
    for (const g of Array.isArray(j.goals) ? j.goals : []) {
      const c = findIn(live, g?.who), a = c && arcOf(w2, c.id);
      if (!a) continue;
      if (a.status !== 'active' || !a.goal) { if (g.next) setGoal(w2, c, g.next); continue; }
      pushGoal(w2, c, num(g.progress, -20, 20), g.stage);
      const done = String(g.done || '').toLowerCase();
      if (a.status === 'active' && (done === 'won' || done === 'lost')) endGoal(w2, c, done);
      if (arcOf(w2, c.id).status !== 'active' && g.next) setGoal(w2, c, g.next);
    }
    for (const d of (Array.isArray(j.drift) ? j.drift : []).slice(0, 2)) {
      const c = findIn(live, d?.who), text = str(d?.change, 160);
      if (!c || !text) continue;
      addDrift(w2, c.id, text);
      happen(w2, `${c.name} has changed: ${text}`);
    }
    for (const m of Array.isArray(j.cash) ? j.cash : []) {
      const c = findIn(live, m?.who);
      if (c) addCash(w2, c.id, num(m.change, -Math.max(200, cashOf(w2, c.id)), 50_000));
    }
    if (mayDie && j.death && typeof j.death === 'object') {
      const c = findIn(live, j.death.who);
      if (c) kill(w2, c.id, j.death.cause);
    }
    const headline = str(j.headline, 240);
    if (headline) happen(w2, headline);
    w2.pulseAt = Date.now();
    Store.save();
    emit('society', { worldId });
    return true;
  }

  // ---------- in the background ----------

  // One unit of background life for Engine.tick: a job that resolves to whether it used the AI,
  // or null to let the characters squawk instead.
  function backgroundJob(w) {
    if (setupDue(w)) return () => setup(w.id);
    const r = Math.random();
    if (r < 0.08) return () => pulse(w.id);
    if (r < 0.14) { const s = confider(w); if (s) return () => confide(w.id, s.id); }
    if (r < 0.19) { const c = favorAsker(w); if (c) return () => askFavor(w.id, c.id); }
    return Groups.backgroundJob(w, r);
  }

  // Entering the world: people have moved around, and favors may have run out.
  function onEnter(w) {
    moveAround(w);
    checkDue(w);
    if (setupDue(w) && activeProvider()) Life.queued(() => setup(w.id)).catch((e) => console.warn('Characters\' lives:', e.message));
  }

  // After a nap: a new day for everyone.
  function afterNap(w) {
    moveAround(w, true);
    checkDue(w);
    if (activeProvider()) Life.queued(() => pulse(w.id, { overnight: true })).catch((e) => console.warn('Overnight:', e.message));
  }

  // ---------- prompt pieces ----------

  // Everything about a character's own life they should keep in mind when they write.
  function charBlock(w, c) {
    if (c.npc || !w.characterIds.includes(c.id)) return '';
    const a = arcOf(w, c.id), p = placeOf(w, c.id), drift = driftFor(w, c.id, 3);
    const rels = relsOf(w, c.id).slice(0, 6);
    const secret = secretsOf(w, c.id)[0];
    const favors = w.favors.filter((f) => f.charId === c.id).slice(-3);
    const grieving = griefsOf(w, c.id).map((g) => getChar(g.charId)?.name).filter(Boolean);
    const lines = [
      p && `Where you are right now: ${p.name} (${p.desc}).`,
      `Your money: ${fmtCash(w, cashOf(w, c.id))}.`,
      a?.goal && (a.status === 'active'
        ? `What you want right now (keep it to yourself unless you trust someone): ${a.goal}. You're about ${a.progress}% of the way there${a.stage ? `; lately: ${a.stage}` : ''}.`
        : `You recently ${a.status === 'won' ? 'got what you wanted' : 'failed to get what you wanted'}: ${a.goal}.`),
      drift.length && `How you've changed lately: ${drift.map((d) => d.text).join('; ')}. Let it show.`,
      grieving.length && `You're grieving ${listNames(grieving)}: losing them still weighs on you. Let it show.`,
      secret && (secret.spread
        ? `Everyone knows your secret now, because @${w.user.handle} exposed it: ${secret.text}`
        : `Your secret, which you never reveal in public: ${secret.text}${secret.known ? ` (You told @${w.user.handle}.)` : ''}`),
      rels.length && `How you feel about the others:\n${rels.map(({ other, rel }) => `- ${other.name} (@${other.handle})${isDead(w, other.id) ? ' (died)' : ''}: ${rel.kind}, ${rel.score > 0 ? '+' : ''}${rel.score} on a -100 to +100 scale${rel.note ? `, ${rel.note}` : ''}${relDesc(w, c.id, other.id) ? `. ${relDesc(w, c.id, other.id)}` : ''}`).join('\n')}`,
      favors.length && `Favors you asked @${w.user.handle} for: ${favors.map((f) => `"${f.title}" (${{ open: 'waiting', done: 'they did it', failed: 'they tried, it failed', betrayed: 'it went wrong', declined: 'they said no', forgotten: 'they never did it', void: 'dropped' }[f.status] || f.status})`).join('; ')}.`,
    ];
    return `## Your life right now\n${lines.filter(Boolean).join('\n')}`;
  }

  // What everyone in the world should know about.
  function worldBlock(w) {
    const dead = cast(w).filter((c) => isDead(w, c.id));
    const lines = [
      dead.length && `## Who has died\n${dead.map((c) => `- ${c.name} (@${c.handle}): ${w.dead[c.id].cause} They can't post or reply.`).join('\n')}`,
      w.happenings.length && `## Lately in ${w.name}\n${w.happenings.slice(-4).map((h) => '- ' + h.text).join('\n')}`,
    ];
    return lines.filter(Boolean).join('\n\n');
  }

  // For scenes with several people: how they feel about each other.
  function castBlock(w, people) {
    const out = [];
    for (let i = 0; i < people.length; i++) for (let k = i + 1; k < people.length; k++) {
      const r = relOf(w, people[i].id, people[k].id);
      const desc = relDesc(w, people[i].id, people[k].id);
      if (r) out.push(`- ${people[i].name} and ${people[k].name}: ${r.kind} (${r.score > 0 ? '+' : ''}${r.score})${r.note ? `, ${r.note}` : ''}${desc ? `. ${desc}` : ''}`);
    }
    return out.length ? `## How they feel about each other\n${out.join('\n')}` : '';
  }

  return {
    remember, forget, memoriesOf, relOf, relsOf, changeRel, placeById, placeOf, peopleAt, moveAround,
    arcOf, goalKnown, secretsOf, spilled, confide, openFavors, askFavor, doFavor, declineFavor, checkDue,
    kill, revive, bringBack, addDrift, reviveOptions, checkDeaths, watchForDeaths, undoDeathsFrom, reviveCompanion, meddle, nudgeGoal, explore, needsSetup, setup, pulse,
    backgroundJob, onEnter, afterNap, charBlock, worldBlock, castBlock, canMeet, happen, listNames,
  };
})();

// ================= UI =================

// A sheet asking how you do something, then running it. extra: more fields above the text box.
function howModal({ title, ask, example, button, run, extra = '', hint = 'Leave it empty to let the AI decide.', max = 500 }) {
  S.howRun = run;
  openModal(`
    <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>${esc(title)}</h2></div>
    <div class="modal-body">${extra}
      <label class="field"><span>${esc(ask)}</span>
        <textarea id="how-text" rows="3" maxlength="${max}" placeholder="e.g. ${esc(example)}"></textarea>
        <small>${esc(hint)}</small></label>
    </div>
    <div class="modal-foot"><span class="grow"></span><button class="btn ghost sm" data-act="modal-close">Cancel</button><button class="btn primary sm" data-act="how-go">${esc(button)}</button></div>`, { onClose: () => { S.howRun = null; } });
  setTimeout(() => $('#how-text')?.focus(), 0);
}

ACTIONS['how-go'] = () => {
  const run = S.howRun;
  if (!run) return closeModal();
  S.howRun = null;
  run($('#how-text')?.value.trim() || '');
};

const relScoreClass = (s) => (s >= 25 ? 'pos' : s <= -25 ? 'neg' : '');

function relChipHTML(rel) {
  return `<span class="rel-kind ${relScoreClass(rel.score)}">${esc(relLabel(rel.kind))} · ${rel.score > 0 ? '+' : ''}${rel.score}</span>`;
}

// Names of two people, with why they feel this way and the description you gave them, if any.
function relTextHTML(w, a, b, r, names) {
  const set = w.relationships[dmKey(a.id, b.id)];
  return `<span class="web-txt">${names}${set?.description ? `<small class="rel-set">${esc(set.description)}</small>` : ''}${r.note ? `<small class="muted">${esc(r.note)}</small>` : ''}</span>`;
}
const youTag = (w, c) => (c.id === w.playAs ? ' <small class="muted">(you)</small>' : '');
const relEditHTML = (a, b) => `<button class="icon-btn" data-act="edit-rel" data-a="${a.id}" data-b="${b.id}" title="Edit this relationship">${I.edit}</button>`;

// ---------- Life → Places ----------

function placesHTML(w) {
  if (!w.places.length) {
    return `<div class="empty-state"><h3>No places yet</h3><p>${activeProvider() ? 'The places of this world are being made. Check back in a moment.' : 'Connect an AI to fill this world with places.'}</p></div>`;
  }
  return `<p class="muted pad-x">Where people are right now. Go somewhere to meet whoever's there.</p>
    <div class="place-grid">${w.places.map((p) => {
      const here = Society.peopleAt(w, p.id);
      return `<div class="place-card">
        <div class="place-top">${I.pin}<b>${esc(p.name)}</b></div>
        <small class="muted">${esc(p.desc)}</small>
        <div class="place-who">${here.length ? `<span class="stack">${here.slice(0, 5).map((c) => avatarHTML(c, 26, true)).join('')}</span><span class="muted">${esc(Society.listNames(here.map((c) => c.name.split(' ')[0])))}</span>` : '<span class="muted">Nobody you know is here.</span>'}</div>
        <button class="btn ${here.length ? 'primary' : 'ghost'} sm" data-act="place-go" data-id="${p.id}" ${S.lifeBusy ? 'disabled' : ''}>${here.length ? 'Go meet them' : 'Go anyway'}</button>
      </div>`;
    }).join('')}</div>`;
}

ACTIONS['place-go'] = (el) => {
  const w = curWorld(), p = Society.placeById(w, el.dataset.id);
  if (!p) return;
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  const here = Society.peopleAt(w, p.id).filter((c) => !Life.blocked(w, c.id));
  if (!here.length) { S.lifeBusy = 'place'; return runLife(`Heading to ${p.name}…`, () => Society.explore(w.id, p.id)); }
  userActed(w);
  Undo.mark(w, `going to ${p.name}`);
  const [lead, ...withIds] = here;
  const ev = Engine.startEvent(w.id, lead.id, { premise: `You go to ${p.name} (${p.desc}). ${Society.listNames(here.map((c) => c.name))} ${here.length > 1 ? 'are' : 'is'} there.`, withIds: withIds.map((c) => c.id) });
  S.eventId = ev.id;
  drawEvent();
};

// ---------- Life → People ----------

function peopleHTML(w) {
  const secrets = w.secrets.filter((s) => s.known && getChar(s.charId));
  const rels = [];
  const chars = w.characterIds.map((id) => getChar(id, w)).filter(Boolean);
  for (let i = 0; i < chars.length; i++) for (let k = i + 1; k < chars.length; k++) {
    const r = Society.relOf(w, chars[i].id, chars[k].id);
    if (r) rels.push({ a: chars[i], b: chars[k], r });
  }
  rels.sort((x, y) => Math.abs(y.r.score) - Math.abs(x.r.score));
  const dead = chars.filter((c) => isDead(w, c.id));
  return `
    <section class="life-card">
      <h3>Secrets you know</h3>
      ${secrets.length ? secrets.map((s) => secretRowHTML(w, s)).join('') : '<p class="muted">Nobody has told you anything yet. People open up once they trust you.</p>'}
    </section>
    <section class="life-card">
      <h3>Who feels what about whom</h3>
      ${rels.length ? rels.slice(0, 40).map(({ a, b, r }) => `<div class="web-row">
        <span class="web-pair">${avatarHTML(a, 28, true)}${avatarHTML(b, 28, true)}</span>
        ${relTextHTML(w, a, b, r, `<b>${esc(a.name)}</b>${youTag(w, a)} &amp; <b>${esc(b.name)}</b>${youTag(w, b)}`)}
        ${relChipHTML(r)}
        ${relEditHTML(a, b)}
      </div>`).join('') : `<p class="muted">${activeProvider() ? 'Their relationships are being worked out.' : 'Connect an AI to give them relationships.'}</p>`}
    </section>
    ${dead.length ? `<section class="life-card"><h3>Remembered</h3>${dead.map((c) => `<div class="web-row" data-act="profile" data-pid="${c.id}">
        ${avatarHTML(c, 36)}<span class="web-txt"><b>${esc(c.name)}</b><small class="muted">${esc(w.dead[c.id].cause)}</small></span>
        ${w.interaction.revives !== false ? `<button class="btn ghost sm" data-act="revive-open" data-id="${c.id}">Bring back</button>` : ''}
      </div>`).join('')}</section>` : ''}`;
}

function secretRowHTML(w, s) {
  const c = getChar(s.charId);
  return `<div class="secret-row">
    <div class="secret-top">${avatarHTML(c, 28, true)}<b>${esc(c.name)}</b>${s.spread ? '<span class="pill bad">Exposed</span>' : s.kept ? '<span class="pill">Keeping it</span>' : ''}</div>
    <p>${esc(s.text)}</p>
    ${s.spread ? '' : `<div class="chips">
      ${s.kept ? '' : `<button class="chip" data-act="secret-keep" data-id="${s.id}">Keep it</button>`}
      <button class="chip" data-act="secret-tell" data-id="${s.id}">Tell someone…</button>
      <button class="chip chip-bad" data-act="secret-spill" data-id="${s.id}">Squawk it</button>
    </div>`}
  </div>`;
}

ACTIONS['secret-keep'] = (el) => {
  const w = curWorld(), s = w.secrets.find((x) => x.id === el.dataset.id);
  if (!s) return;
  s.kept = true;
  Store.save();
  toast(`Your lips are sealed.`);
  refreshWorld();
};

ACTIONS['secret-tell'] = (el) => {
  const w = curWorld(), s = w.secrets.find((x) => x.id === el.dataset.id), owner = s && getChar(s.charId);
  if (!owner) return;
  const who = worldChars(w).filter((c) => c.id !== owner.id && !Life.blocked(w, c.id));
  if (!who.length) return toast('There is nobody else to tell.');
  openModal(`<div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>Tell who about ${esc(owner.name)}?</h2></div>
    <div class="modal-body"><div class="play-grid">${who.map((c) => `<button class="play-card" data-act="secret-tell-to" data-id="${s.id}" data-to="${c.id}">${avatarHTML(c, 44)}<span><b>${esc(c.name)}</b><small>${Society.relOf(w, c.id, owner.id) ? esc(relLabel(Society.relOf(w, c.id, owner.id).kind)) + ' with ' + esc(owner.name.split(' ')[0]) : '@' + esc(c.handle)}</small></span></button>`).join('')}</div></div>`);
};

ACTIONS['secret-tell-to'] = (el) => {
  const w = curWorld(), s = w.secrets.find((x) => x.id === el.dataset.id), to = getChar(el.dataset.to);
  if (!s || !to) return;
  runLife(`Telling ${to.name}…`, () => gossip(w.id, s.id, to.id));
};

// Tell one character someone else's secret, in private.
async function gossip(worldId, secretId, toId) {
  const w = getWorld(worldId), s = w.secrets.find((x) => x.id === secretId), owner = getChar(s.charId), c = getChar(toId);
  const r = Society.relOf(w, toId, owner.id);
  const j = await Engine.json([
    { role: 'system', content: `${Life.lifeSystem(w, c)}\n\n${Life.personBlock(w, owner)}` },
    { role: 'user', content: `In private, the player tells ${c.name} ${owner.name}'s secret: "${s.text}". ${c.name} and ${owner.name} are ${r ? `${r.kind} (${r.score > 0 ? '+' : ''}${r.score})` : 'not close'}.\n\nDecide how ${c.name} takes it, and whether ${owner.name} finds out who talked.\n\nReturn JSON: {"story": "2-3 sentences, second person, present tense; ${c.name} may speak", "feeling": how ${c.name}'s feelings toward the player change (-20 to 20), "about": how ${c.name}'s feelings toward ${owner.name} change (-25 to 25), "found_out": true or false (does ${owner.name} learn the player told?), "owner_feeling": how ${owner.name}'s feelings toward the player change if they found out (-30 to 0), "thought": "${c.name}'s private thought, max 20 words", "effects": ${Life.FX_SHAPE}, "followers": 0, "achievement": ""}` },
  ]);
  const found = j.found_out === true || j.found_out === 'true';
  const story = humanize(String(j.story || '')).slice(0, 900);
  s.toldTo = [...(s.toldTo || []), toId];
  Society.changeRel(w, toId, owner.id, { change: clamp(Math.round(+j.about) || 0, -25, 25) });
  Society.remember(w, toId, `${w.user.name} told them ${owner.name}'s secret: ${s.text}`, 'secret');
  if (found) Society.remember(w, owner.id, `${w.user.name} told ${c.name} their secret`, 'secret');
  const people = [{ charId: toId, feeling: j.feeling, thought: String(j.thought || '').slice(0, 220) }, ...(found ? [{ charId: owner.id, feeling: clamp(Math.round(+j.owner_feeling) || -12, -30, 0) }] : [])];
  const res = Life.apply(w, j, { kind: 'secret', label: `You told ${c.name} ${owner.name}'s secret`, text: story, people });
  return { title: `Told ${c.name}`, story, note: found ? `${owner.name} found out you talked.` : `${owner.name} doesn't know you talked.`, res };
}

ACTIONS['secret-spill'] = (el) => {
  const w = curWorld(), s = w.secrets.find((x) => x.id === el.dataset.id), owner = s && getChar(s.charId);
  if (!owner) return;
  S.spill = { worldId: w.id, secretId: s.id };
  S.compose.modal = { text: `@${owner.handle} ${s.text}`.slice(0, SQUAWK_LIMIT), image: null };
  ACTIONS['compose-modal']();
  toast('Edit it how you like, then squawk it. Everyone will see.');
};

// ---------- Life → You: favors ----------

function favorsSectionHTML(w) {
  const open = Society.openFavors(w).filter((f) => getChar(f.charId));
  if (!open.length) return '';
  return `<section class="life-card"><h3>Favors people asked you</h3>${open.map((f) => favorCardHTML(w, f)).join('')}</section>`;
}

function favorCardHTML(w, f) {
  const c = getChar(f.charId);
  if (!c) return '';
  const left = f.dueDay - worldDay(w);
  const state = f.status === 'open'
    ? `<span class="pill">${left <= 0 ? 'Due today' : left === 1 ? 'Due tomorrow' : `Due in ${left} days`}</span>`
    : `<span class="pill ${['done'].includes(f.status) ? '' : 'bad'}">${{ done: 'Done', failed: 'Failed', betrayed: 'Betrayed', declined: 'Declined', forgotten: 'Forgotten', void: 'Dropped' }[f.status] || esc(f.status)}</span>`;
  return `<div class="favor-card">
    <div class="favor-top">${I.favor}<b>${esc(f.title)}</b>${state}</div>
    <p class="muted">${avatarHTML(c, 20)} ${esc(c.name)}: ${esc(f.task)}${f.reward ? ` <b class="cash-text">${esc(fmtCash(w, f.reward))}</b>` : ''}</p>
    ${f.status === 'open' ? `<div class="chips">
      <button class="chip on" data-act="favor-do" data-id="${f.id}" ${S.lifeBusy ? 'disabled' : ''}>Do it</button>
      <button class="chip chip-bad" data-act="favor-betray" data-id="${f.id}" ${S.lifeBusy ? 'disabled' : ''}>Betray</button>
      <button class="chip" data-act="favor-decline" data-id="${f.id}">Say no</button>
    </div>` : f.outcome ? `<p class="favor-out">${esc(f.outcome)}</p>` : ''}
  </div>`;
}

function favorAction(el, mode) {
  const w = curWorld(), f = w.favors.find((x) => x.id === el.dataset.id), c = f && getChar(f.charId);
  if (!c) return;
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  howModal({
    title: `${mode === 'help' ? 'Do it' : 'Betray'}: ${f.title}`,
    ask: mode === 'help' ? `How do you do it?` : `How do you work against ${c.name.split(' ')[0]}?`,
    example: mode === 'help' ? 'I sneak in early before anyone notices' : 'I agree, then tip off the person they were trying to avoid',
    button: mode === 'help' ? 'Do it' : 'Betray them',
    run: (how) => runLife(`${f.title}…`, () => Society.doFavor(w.id, f.id, mode, how)),
  });
}
ACTIONS['favor-do'] = (el) => favorAction(el, 'help');
ACTIONS['favor-betray'] = (el) => favorAction(el, 'betray');
ACTIONS['favor-decline'] = (el) => {
  const w = curWorld();
  userActed(w);
  Undo.mark(w, 'saying no');
  const res = Society.declineFavor(w, el.dataset.id);
  if (res) toast('You said no.');
  refreshWorld();
};

// ---------- a character's profile: their life and their memories of you ----------

function charLifeHTML(w, c) {
  const a = Society.arcOf(w, c.id), p = Society.placeOf(w, c.id), drift = w.drift[c.id] || [];
  const dead = isDead(w, c.id), live = !dead && Society.canMeet(w, c.id);
  const known = Society.goalKnown(w, c.id);
  const secret = Society.secretsOf(w, c.id)[0];
  const others = Society.relsOf(w, c.id);
  const goal = !a ? `<p class="muted">${activeProvider() ? 'Still getting to know them.' : 'Connect an AI to give them a life of their own.'}</p>`
    : !a.goal ? '<p class="muted">Nothing in particular right now.</p>'
    : !known ? `<p class="muted">They're working toward something. Get closer to them (+25% or more) to find out what.</p>`
    : `<p class="goal-text">${esc(a.goal)}</p>
       <div class="stat-track goal-track"><i style="width:${a.progress}%;background:${a.status === 'lost' ? 'var(--bad-text)' : 'var(--good-text)'}"></i></div>
       <small class="muted">${a.status === 'won' ? 'They got it!' : a.status === 'lost' ? 'It fell apart.' : `${a.progress}% of the way there`}${a.stage ? ` · ${esc(a.stage)}` : ''}</small>
       ${a.status === 'active' && live ? `<div class="chips goal-btns"><button class="chip on" data-act="goal-nudge" data-id="${c.id}" data-mode="help">Help them</button><button class="chip chip-bad" data-act="goal-nudge" data-id="${c.id}" data-mode="hinder">Get in the way</button></div>` : ''}`;
  return `<div class="life char-life">
    ${dead ? deadNoticeHTML(w, c) : ''}
    <section class="life-card">
      <div class="sec-head"><h3>What they want</h3>${p && !dead ? `<span class="muted where">${I.pin}${esc(p.name)}</span>` : ''}</div>
      ${goal}
      ${a?.past?.length && known ? `<small class="muted">Before: ${a.past.slice(-3).map((x) => `${esc(x.goal)} (${x.status})`).join(' · ')}</small>` : ''}
      <p class="cash-line">${I.cash}<span>${esc(fmtCash(w, cashOf(w, c.id)))}</span></p>
      ${secret && !secret.known && !dead ? `<p class="muted">${I.lock} They're keeping a secret. They might tell you once they trust you (about +${secret.trust}%).</p>` : ''}
    </section>
    <section class="life-card">
      <div class="sec-head"><h3>How they've changed</h3><button class="btn ghost sm" data-act="drift-add" data-id="${c.id}">${I.plus}<span>Add</span></button></div>
      ${drift.length ? drift.map((d, i) => [d, i]).reverse().map(([d, i]) => `<p class="drift-row"><span>${esc(d.text)}</span><small class="muted">${d.mine ? 'you · ' : ''}${timeAgo(d.at)}</small><button class="chip-x" data-act="drift-del" data-id="${c.id}" data-i="${i}" title="Remove">×</button></p>`).join('')
        : `<p class="muted">Nothing yet. Big moments change people now and then, or add a change yourself.</p>`}
    </section>
    <section class="life-card">
      <div class="sec-head"><h3>Their relationships</h3><button class="btn ghost sm" data-act="edit-rel" data-a="${c.id}">${I.plus}<span>Add</span></button></div>
      ${others.length ? others.map(({ other, rel }) => `<div class="web-row">
        ${avatarHTML(other, 32, true)}
        ${relTextHTML(w, c, other, rel, `<b>${esc(other.name)}</b>${youTag(w, other)}`)}
        ${relChipHTML(rel)}
        ${relEditHTML(c, other)}
        ${live && Society.canMeet(w, other.id) ? `<span class="web-acts"><button class="icon-btn" data-act="meddle" data-a="${c.id}" data-b="${other.id}" data-mode="bond" title="Bring them together">${I.heart}</button><button class="icon-btn bad" data-act="meddle" data-a="${c.id}" data-b="${other.id}" data-mode="split" title="Stir up trouble">${I.bolt}</button></span>` : ''}
      </div>`).join('') : '<p class="muted">No strong feelings about anyone yet.</p>'}
    </section>
  </div>`;
}

function memoriesHTML(w, c) {
  const list = [...Society.memoriesOf(w, c.id)].reverse();
  if (!list.length) return `<div class="empty-state"><h3>No memories of you yet</h3><p>What you do together, the favors, the secrets: ${esc(c.name)} remembers it here. Make them forget something with ×.</p></div>`;
  return `<p class="muted pad-x">What ${esc(c.name)} remembers about you. They bring it up when they talk to you. Tap × to make them forget it.</p>
    ${list.map((m) => `<div class="mem-row"><div><p>${esc(m.text)}</p><small class="muted">${esc(fullDate(m.at))}</small></div><button class="icon-btn" data-act="mem-forget" data-id="${c.id}" data-mem="${m.id}" title="Make them forget this">${I.x}</button></div>`).join('')}`;
}

ACTIONS['mem-forget'] = (el) => {
  const w = curWorld();
  Undo.mark(w, 'forgetting that');
  Society.forget(w, el.dataset.id, el.dataset.mem);
  Store.save();
  toast(`${getChar(el.dataset.id)?.name || 'They'} forgot it.`);
  refreshWorld();
};

ACTIONS['meddle'] = (el) => {
  const w = curWorld(), a = getChar(el.dataset.a), b = getChar(el.dataset.b), mode = el.dataset.mode;
  if (!a || !b) return;
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  howModal({
    title: mode === 'bond' ? `Bring ${a.name.split(' ')[0]} and ${b.name.split(' ')[0]} together` : `Stir up trouble`,
    ask: mode === 'bond' ? 'How do you do it?' : `How do you turn ${a.name.split(' ')[0]} and ${b.name.split(' ')[0]} against each other?`,
    example: mode === 'bond' ? 'I invite them both to the same dinner and leave early' : "I tell each of them what the other said behind their back",
    button: mode === 'bond' ? 'Bring them together' : 'Stir it up',
    run: (how) => runLife(`${a.name} and ${b.name}…`, () => Society.meddle(w.id, a.id, b.id, mode, how)),
  });
};

// Writing how someone has changed yourself, instead of waiting for their life to do it.
ACTIONS['drift-add'] = (el) => {
  const w = curWorld(), c = getChar(el.dataset.id);
  if (!c) return;
  const run = (text) => {
    if (!text) { S.howRun = run; return toast('Write how they have changed.', 'error'); } // the box stays open
    closeModal();
    Undo.mark(w, 'the change you added');
    Society.addDrift(w, c.id, text, true);
    Store.save();
    refreshWorld();
  };
  howModal({
    title: `How ${c.name} has changed`,
    ask: `What's different about ${c.name.split(' ')[0]} now?`,
    example: 'Since the fire she trusts nobody and keeps a bag packed by the door',
    hint: 'Everyone in this world sees them this way from now on, and they act like it.',
    button: 'Add',
    max: 300,
    run,
  });
};

ACTIONS['drift-del'] = (el) => {
  const w = curWorld(), list = w.drift[el.dataset.id], i = +el.dataset.i;
  if (!list?.[i]) return;
  Undo.mark(w, 'removing that change');
  list.splice(i, 1);
  Store.save();
  refreshWorld();
};

ACTIONS['goal-nudge'] = (el) => {
  const w = curWorld(), c = getChar(el.dataset.id), mode = el.dataset.mode, a = Society.arcOf(w, c?.id);
  if (!c || !a) return;
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  howModal({
    title: `${mode === 'help' ? 'Help' : 'Get in the way of'} ${c.name}`,
    ask: mode === 'help' ? `How do you help ${c.name.split(' ')[0]} with: ${a.goal}?` : `How do you get in the way of: ${a.goal}?`,
    example: mode === 'help' ? 'I introduce them to someone who can make it happen' : 'I quietly spread a rumour that it is a scam',
    button: mode === 'help' ? 'Help' : 'Get in the way',
    run: (how) => runLife(`${c.name}…`, () => Society.nudgeGoal(w.id, c.id, mode, how)),
  });
};

// ---------- death ----------

function deadNoticeHTML(w, c) {
  const d = w.dead[c.id];
  return `<section class="life-card dead-card">
    <h3>${I.candle}In memory of ${esc(c.name)}</h3>
    <p>${esc(d.cause)}</p><small class="muted">Died ${esc(fullDate(d.at))}</small>
    ${w.interaction.revives !== false ? `<div><button class="btn ghost sm" data-act="revive-open" data-id="${c.id}">${I.sparkle}<span>Try to bring them back</span></button></div>` : '<p class="muted">Death is final in this world.</p>'}
  </section>`;
}

// The character you played died; you're yourself again.
function youDiedModal(worldId, charId) {
  const w = curWorld(), c = getChar(charId), d = w?.dead[charId];
  if (!d || w.id !== worldId) return;
  render(); // you're someone else now: your name, picture and theme
  const revives = w.interaction.revives !== false;
  openModal(`<div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>You died</h2></div>
    <div class="modal-body died-body">
      ${avatarHTML(c, 72)}
      <p><b>${esc(c.name)}</b> is gone. ${esc(d.cause)}</p>
      <p class="muted">You're yourself again (@${esc(w.user.handle)}). ${revives ? `You can try to bring ${esc(c.name)} back, then play them again.` : 'In this world, death is final.'}</p>
    </div>
    <div class="modal-foot died-foot">
      ${revives ? `<button class="btn ghost sm" data-act="revive-open" data-id="${c.id}">${I.sparkle}<span>Bring them back</span></button>` : ''}
      ${worldChars(w).length ? `<button class="btn ghost sm" data-act="died-switch">Play as someone else</button>` : everyoneDied(w) ? `<button class="btn ghost sm" data-act="add-chars" data-id="${w.id}">${I.plus}<span>Add characters</span></button>` : ''}
      <button class="btn primary sm" data-act="modal-close">OK</button>
    </div>`);
}

ACTIONS['died-switch'] = () => {
  S.enterPick = { worldId: curWorld().id, playAs: null };
  drawEnterPicker();
};

ACTIONS['revive-open'] = async (el) => {
  const w = curWorld(), c = getChar(el.dataset.id);
  if (!c || !isDead(w, c.id)) return;
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  lifeLoading(`Looking for a way to bring ${c.name} back…`);
  try {
    const options = await Life.queued(() => Society.reviveOptions(w.id, c.id));
    if (!$('#life-wait') || !isDead(curWorld(), c.id)) return;
    const cash = cashOf(curWorld(), 'user');
    openModal(`<div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>Bring back ${esc(c.name)}</h2></div>
      <div class="modal-body"><p class="muted">You have ${esc(fmtCash(w, cash))}.</p>
        <div class="card-opts">${options.map((o) => `<button class="card-opt revive-opt" data-act="revive-pick" data-id="${c.id}" data-opt="${o.id}" ${o.cost > cash ? 'disabled' : ''}>
          <b>${esc(o.label)}</b><small>${esc(o.desc)}</small>
          <span class="revive-meta">${o.quest ? `${I.quest}Quest` : `${I.cash}${esc(fmtCash(w, o.cost))}`} · ${o.chance}% chance</span></button>`).join('')}</div>
      </div>`);
  } catch (err) {
    if ($('#life-wait')) closeModal();
    toast(err.message, 'error');
  }
};

ACTIONS['revive-pick'] = (el) => {
  const w = curWorld(), c = getChar(el.dataset.id), o = w.dead[c?.id]?.options?.find((x) => x.id === el.dataset.opt);
  if (!o) return closeModal();
  userActed(w);
  if (o.quest) {
    const lead = Society.reviveCompanion(w, c.id);
    if (!lead) return toast('There is nobody left to go with you.', 'error');
    Undo.mark(w, 'starting the quest');
    closeModal();
    const ev = Engine.startEvent(w.id, lead.id, { quest: { title: o.label, goal: `Bring ${c.name} back from the dead: ${o.desc}` }, revive: c.id });
    S.eventId = ev.id;
    drawEvent();
    return;
  }
  if (cashOf(w, 'user') < o.cost) return toast(`You need ${fmtCash(w, o.cost)}.`, 'error');
  Undo.mark(w, `trying to bring ${c.name} back`);
  addCash(w, 'user', -o.cost);
  lifeLoading('');
  if (Math.random() * 100 < o.chance) {
    const res = Society.revive(w, c.id, o.label);
    lifeResult(`${c.name} is back!`, o.desc, res, `It cost you ${fmtCash(w, o.cost)}.`);
  } else {
    const res = Life.apply(w, { effects: { happiness: -5 } }, { kind: 'revive', label: `Failed to bring ${c.name} back`, text: o.label });
    lifeResult("It didn't work", `${o.desc} But ${c.name} is still gone.`, res, `It cost you ${fmtCash(w, o.cost)}. You can try again.`);
  }
  refreshWorld();
};
