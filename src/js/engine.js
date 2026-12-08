// The AI side: builds prompts, calls the active connection, and decides which
// characters post, reply, DM or narrate events. All AI calls run one at a time
// through a queue so replies land in a natural order and rate limits are respected.
//
// Emits (handled in app.js):
//   emit('squawk', { worldId, squawk })   – a new AI squawk was added
//   emit('stats', { worldId })            – counts or text changed
//   emit('typing', { worldId })           – the set of "is squawking…" actors changed
//   emit('dm', { worldId, charId, fromChar }) – a DM thread changed
//   emit('event', { worldId, eventId })   – an event changed
//   emit('npcs', { worldId })             – NPC list changed
//   emit('ai-error', { error, auto }) / emit('ai-ok', { auto })

const Engine = (() => {
  let queue = Promise.resolve();
  let pending = 0;
  const typing = new Map(); // `${worldId}:${actorId}` -> count

  // Jobs queued before an undo are skipped (onSkip is told), since they belong to the undone past.
  const SKIPPED = Symbol('skipped');
  function enqueue(job, { auto = false, onSkip } = {}) {
    pending++;
    const epoch = Undo.epoch;
    const run = queue.then(() => {
      if (epoch === Undo.epoch) return job();
      onSkip?.();
      return SKIPPED;
    }).then(
      (r) => { if (r !== SKIPPED) emit('ai-ok', { auto }); },
      (error) => emit('ai-error', { error, auto }),
    ).finally(() => { pending--; });
    queue = run;
    return run;
  }

  function setTyping(worldId, id, on) {
    const k = `${worldId}:${id}`;
    const n = (typing.get(k) || 0) + (on ? 1 : -1);
    if (n > 0) typing.set(k, n); else typing.delete(k);
    emit('typing', { worldId });
  }

  function typingIn(worldId) {
    return [...typing.keys()].filter((k) => k.startsWith(worldId + ':')).map((k) => k.slice(worldId.length + 1));
  }

  async function withTyping(worldId, id, fn) {
    setTyping(worldId, id, true);
    try { return await fn(); } finally { setTyping(worldId, id, false); }
  }

  // ---------- AI calls ----------

  const stripThink = (t) => String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*<\/think>/i, '').trim();

  async function raw(messages, temperature) {
    const p = activeProvider();
    if (!p) throw new Error('No AI connection set up. Add one in Main menu → AI connections.');
    const res = await window.squawk.chat({ provider: p, messages, temperature: temperature ?? p.temperature ?? 0.9 });
    if (!res.ok) throw new Error(res.error);
    const text = stripThink(res.value);
    if (!text) throw new Error('The AI returned an empty answer. Try another model or raise its token limit.');
    return text;
  }

  function cleanOutput(text, c, kind = 'squawk') {
    let t = humanize(stripThink(text));
    t = t.replace(/^\d+\.\s+/, '').replace(/^\[[^\]\n]*\]\s*:?\s*/, '');
    const names = [c.name, '@' + c.handle, c.handle, 'squawk', 'reply', 'message', 'dm'].map(escRe).join('|');
    t = t.replace(new RegExp(`^\\s*\\**(?:${names})(?:\\s*\\(@?${escRe(c.handle)}\\))?(?:,[^:\\n]{0,20})?\\**\\s*[:：]\\s*`, 'i'), '');
    if (/^"[\s\S]*"$/.test(t)) t = t.slice(1, -1).trim();
    if (kind === 'squawk') return fitSquawk(t);
    return t.length > 800 ? t.slice(0, 797).trimEnd() + '…' : t;
  }

  async function ask(messages, c, kind = 'squawk') {
    const text = cleanOutput(await raw(messages), c, kind);
    if (!text) throw new Error('The AI returned an empty squawk. Try another model or raise its token limit.');
    return text;
  }

  // ---------- prompts ----------

  function line(w, sq) {
    const a = author(w, sq.authorId);
    const img = sq.image ? ' [attached an image]' : '';
    return `${a.name} (@${a.handle}), ${agoWords(sq.createdAt)}${img}: ${sq.text}`;
  }

  function characterCard(w, c) {
    if (c.npc) {
      return `Name: ${c.name}\nHandle: @${c.handle}\nYou are an ordinary, random resident of ${w.name} with no special backstory — just a regular account. Write like a typical social media user here: casual, varied, sometimes mundane, sometimes funny. Have your own small opinions.`;
    }
    return [
      `Name: ${c.name}`, `Handle: @${c.handle}`,
      c.bio && `Bio: ${c.bio}`,
      c.personality && `Personality & background:\n${c.personality}`,
      charRole(w, c.id) && `Who you are in ${w.name} (where this differs from the above, this comes first):\n${charRole(w, c.id)}`,
      c.style && `Writing style: ${c.style}`,
      c.examples?.trim() && `Example squawks you have written:\n${c.examples.trim()}`,
    ].filter(Boolean).join('\n');
  }

  // What a character remembers about the player (Society keeps it; you can make them forget).
  function memories(w, c) {
    return Society.memoriesOf(w, c.id).slice(-8).map((m) => `- ${m.text}`).join('\n');
  }

  function relationshipBlock(w, c) {
    const u = w.user;
    const rel = !c.npc && relationshipOf(w, c.id);
    const parts = [];
    if (rel) parts.push(`## Your relationship with @${u.handle}: ${rel.name}\n${rel.description || ''}\n(This overrides the general attitude above.)`);
    if (!c.npc) {
      const b = bondOf(w, c.id);
      parts.push(`## Your current feelings toward @${u.handle}: ${fmtAffinity(b.affinity)} (${feelingLabel(b.affinity)}), on a scale from -100% (hate) through 0 (neutral) to +100% (adore)${b.thought ? `\nYour latest private thought about them: "${b.thought}"` : ''}${b.status ? `\nYour current status: "${b.status}"` : ''}\nLet these colour how you talk to and about them.`);
    }
    const mem = !c.npc && memories(w, c);
    if (mem) parts.push(`## What you remember about @${u.handle}\n${mem}`);
    return parts.join('\n\n');
  }

  function systemPrompt(w, c, mode = 'squawk') {
    const u = w.user;
    const others = worldChars(w).filter((x) => x.id !== c.id);
    const npcs = worldNpcs(w);
    const accounts = [
      ...others.map((o) => `- ${o.name} (@${o.handle})${o.bio ? ': ' + o.bio : ''}${charRole(w, o.id) ? ` (here: ${charRole(w, o.id).slice(0, 160)})` : ''}`),
      npcs.length && `- plus ${npcs.length} ordinary residents, e.g. ${npcs.slice(0, 4).map((n) => '@' + n.handle).join(', ')}`,
      `- ${u.name} (@${u.handle}) — the user${u.bio ? ': ' + u.bio : ''}${u.persona ? `. The user is playing this character: ${u.persona}` : ''}`,
    ].filter(Boolean).join('\n');
    const rules = mode === 'story'
      ? `## Output rules\n- You are posting a short STORY (full-screen text on a coloured background, gone in 24 hours), not a squawk.\n- Follow the exact output format you are given. Story text: max 110 characters, punchy, in your own voice.\n- Never say you are an AI or that this is roleplay.`
      : mode === 'comment'
      ? `## Output rules\n- You are replying in the comments under a story. Reply with ONLY your comment: one short line, max 140 characters, in your own voice.\n- No "${c.name}:" prefix, no quotation marks. Never say you are an AI or that this is roleplay.`
      : mode === 'dm'
      ? `## Output rules\n- This is a PRIVATE direct-message chat with @${u.handle} on Squawk, not a public post.\n- Reply with ONLY your next chat message, casual and natural, usually 1–3 short sentences.\n- No "${c.name}:" prefix, no quotation marks, no stage directions.\n- Text only — you cannot send images. Never say you are an AI or that this is roleplay.`
      : `## Output rules\n- Reply with ONLY the text of one squawk. HARD LIMIT: 280 characters, and most squawks should be much shorter (under 140).\n- No quotation marks around it, no "${c.name}:" or "@${c.handle}:" prefix, no explanations or stage directions.\n- You cannot post images, videos or links — text only. Emojis, hashtags and @mentions are fine when they suit your character.\n- Never say you are an AI or that this is roleplay.`;
    return [
      `You are roleplaying as ${c.name} (@${c.handle}) on Squawk, a Twitter-like social network inside a fictional world. Posts are called "squawks". Stay completely in character.`,
      `## The world: ${w.name}\n${w.description || '(no description given)'}`,
      w.rules?.trim() && `## World rules — always follow these\n${w.rules.trim()}`,
      `## Your character\n${characterCard(w, c)}`,
      `## Other accounts on Squawk\n${accounts}`,
      w.interaction.attitudeText?.trim() && `## How everyone treats @${u.handle} (the user)\n${w.interaction.attitudeText.trim()}`,
      relationshipBlock(w, c),
      Society.charBlock(w, c),
      Society.worldBlock(w),
      Life.userStateBlock(w),
      worldTone(w),
      HUMAN_RULES,
      rules,
    ].filter(Boolean).join('\n\n');
  }

  function imageParts(w, sqs) {
    if (!canSeeImages()) return [];
    return sqs.filter((s) => s.image).slice(-2).map((s) => ({ type: 'image_url', image_url: { url: s.image } }));
  }

  const userContent = (text, images) => (images.length ? [{ type: 'text', text }, ...images] : text);

  function postMessages(w, c, hint = '') {
    const recent = w.squawks.filter((s) => !s.parentId).slice(-14).reverse();
    const mine = w.squawks.filter((s) => s.authorId === c.id).slice(-5);
    const parts = [];
    parts.push(recent.length
      ? `Recent squawks on the timeline (newest first):\n${recent.map((s) => line(w, s)).join('\n')}`
      : 'The timeline is empty — you are one of the first to squawk.');
    if (mine.length) parts.push(`Your own recent squawks (don't repeat them):\n${mine.map((s) => '- ' + s.text).join('\n')}`);
    const hints = [];
    if (w.interaction.mentionUser) hints.push(`You may mention @${w.user.handle} if it feels natural.`);
    else hints.push(`Don't @mention @${w.user.handle} unless replying to them.`);
    if (w.interaction.aiToAi) hints.push('You may react to or @mention the other accounts.');
    if (hint) hints.push(hint);
    parts.push(`Write a brand-new squawk as ${c.name}. It can be about your life, the world, or a reaction to the timeline — say something new. ${hints.join(' ')}`);
    return [{ role: 'system', content: systemPrompt(w, c) }, { role: 'user', content: parts.join('\n\n') }];
  }

  function replyMessages(w, c, target) {
    const chain = [...ancestors(w, target), target];
    const siblings = childrenOf(w, target.id).slice(-8);
    const ta = author(w, target.authorId);
    const parts = [`Thread (oldest first):\n${chain.map((s, i) => `${i + 1}. ${line(w, s)}`).join('\n')}`];
    if (siblings.length) parts.push(`Replies already posted under the last squawk:\n${siblings.map((s) => '- ' + line(w, s)).join('\n')}`);
    const images = imageParts(w, chain);
    if (images.length) parts.push('The attached image(s) belong to the squawks above marked [attached an image].');
    parts.push(`Write ${c.name}'s reply to ${ta.name} (@${ta.handle})'s last squawk. Respond to what they actually said, in character, without repeating the other replies.`);
    return [{ role: 'system', content: systemPrompt(w, c) }, { role: 'user', content: userContent(parts.join('\n\n'), images) }];
  }

  function userActivity(w, n = 10) {
    return w.squawks.filter((s) => s.authorId === 'user').slice(-n).reverse().map((s) => {
      const parent = s.parentId && findSq(w, s.parentId);
      const pa = parent && author(w, parent.authorId);
      return `- ${agoWords(s.createdAt)}: ${parent ? `replied to ${pa.name} ("${parent.text.slice(0, 120)}") with: ` : 'squawked: '}"${s.text}"${s.image ? ' [with an image]' : ''}`;
    }).join('\n');
  }

  // note: what the character should bring up (a secret, a favor…) when they write first.
  function dmMessages(w, c, { initiate = false, note = '' } = {}) {
    const thread = dmPeek(w, c.id).slice(-30);
    const activity = userActivity(w, 5);
    const msgs = [{ role: 'system', content: systemPrompt(w, c, 'dm') }];
    msgs.push({ role: 'user', content: `${activity ? `For context, @${w.user.handle}'s recent public squawks:\n${activity}\n\n` : ''}(The private chat starts below.)` });
    for (const m of thread) msgs.push({ role: fromMe(w, m) ? 'user' : 'assistant', content: m.text });
    if (note) {
      msgs.push({ role: 'user', content: `(System note: ${note} Write only the message.)` });
    } else if (initiate) {
      msgs.push({ role: 'user', content: `(System note: @${w.user.handle} hasn't written yet. Send them a new private message — about something on your mind, something they squawked, or your relationship. Write only the message.)` });
    }
    return msgs;
  }

  // ---------- squawks ----------

  function engagement(c) {
    const likes = c.verified ? randInt(150, 6000) : randInt(0, 260);
    return { likes, resquawks: Math.round(likes * rand(0.03, 0.25)), views: Math.round(likes * rand(12, 45) + randInt(20, 400)) };
  }

  const mentionsUser = (w, text) => new RegExp(`(^|[^\\w])@${escRe(w.user.handle)}\\b`, 'i').test(text);

  function countAi(w) { w.aiSinceUser = (w.aiSinceUser || 0) + 1; }

  async function genPost(worldId, actorId, hint = '') {
    const w = getWorld(worldId);
    const c = w && getActor(w, actorId);
    if (!c || isDead(w, c.id)) return;
    await withTyping(worldId, actorId, async () => {
      const text = await ask(postMessages(w, c, hint), c);
      if (!getWorld(worldId)) return;
      const sq = addSquawk(w, { authorId: c.id, text, ...engagement(c) });
      countAi(w);
      if (mentionsUser(w, text)) notify(w, 'mention', c.id, sq.id);
      emit('squawk', { worldId, squawk: sq });
    });
  }

  // `answering`: a reply to what you just posted. It's part of your action, so it doesn't count
  // toward the AI squawks the world makes on its own while you're away (maxAiSquawks).
  async function genReply(worldId, actorId, targetId, { answering = false } = {}) {
    const w = getWorld(worldId);
    const c = w && getActor(w, actorId);
    const target = w && findSq(w, targetId);
    if (!c || !target || isDead(w, c.id)) return;
    await sleep(randInt(400, 1600));
    await withTyping(worldId, actorId, async () => {
      const text = await ask(replyMessages(w, c, target), c);
      if (!getWorld(worldId) || !findSq(w, targetId)) return;
      const e = engagement(c);
      const sq = addSquawk(w, { authorId: c.id, text, parentId: targetId, likes: Math.round(e.likes / 4), resquawks: Math.round(e.resquawks / 6), views: Math.round(e.views / 3) });
      if (!answering) countAi(w);
      if (target.authorId === 'user') {
        notify(w, 'reply', c.id, sq.id);
        if (!target.likedBy.includes(c.id) && Math.random() < 0.6) {
          target.likedBy.push(c.id);
          target.likes++;
          notify(w, 'like', c.id, target.id);
        }
      } else if (mentionsUser(w, text)) {
        notify(w, 'mention', c.id, sq.id);
      }
      emit('squawk', { worldId, squawk: sq });
    });
  }

  // Characters (and a few NPCs) react to something the user just posted.
  function onUserSquawk(worldId, sq) {
    const w = getWorld(worldId);
    const chars = worldChars(w).filter((c) => !Life.blocked(w, c.id));
    const pool = shuffle([...chars, ...shuffle(worldNpcs(w)).slice(0, 2)]);
    simulateEngagement(worldId, sq.id);
    if (!pool.length) return;
    if (!activeProvider()) { emit('ai-error', { error: new Error('No AI connection set up, so nobody can reply. Add one in Main menu → AI connections.'), auto: false }); return; }

    const ix = w.interaction;
    const max = clamp(ix.replyMax | 0, 0, pool.length);
    const min = clamp(ix.replyMin | 0, 0, max);
    const responders = [];
    const add = (id) => { if (id && id !== 'user' && !responders.includes(id) && !Life.blocked(w, id) && getActor(w, id)) responders.push(id); };

    const parent = sq.parentId && findSq(w, sq.parentId);
    if (parent && parent.authorId !== 'user' && worldActors(w).some((a) => a.id === parent.authorId)) add(parent.authorId);
    for (const m of sq.text.matchAll(/@(\w{1,30})/g)) add(findByHandle(w, m[1]));
    const target = sq.parentId ? Math.max(responders.length, randInt(0, Math.ceil(max / 2))) : Math.max(responders.length, randInt(min, max));
    for (const c of pool) if (responders.length < target) add(c.id);

    enqueue(() => react(worldId, { kind: sq.parentId ? 'reply' : 'squawk', squawkId: sq.id, text: sq.text, charIds: reactors(w, sq) }));
    for (const id of responders) enqueue(() => genReply(worldId, id, sq.id, { answering: true }));
    if (Math.random() < 0.18) enqueue(() => Life.makeCard(worldId, 'squawk'));

    // Sometimes someone jumps in on another account's reply.
    if (ix.aiToAi && responders.length && pool.length > 1 && Math.random() < 0.45) {
      enqueue(async () => {
        const w2 = getWorld(worldId);
        if (!w2) return;
        const replies = childrenOf(w2, sq.id).filter((s) => s.authorId !== 'user');
        if (!replies.length) return;
        const r = pick(replies);
        const other = shuffle(worldActors(w2)).find((c) => c.id !== r.authorId);
        if (other) await genReply(worldId, other.id, r.id, { answering: true });
      });
    }
  }

  // Likes, resquawks and views trickle in over the next half minute.
  function simulateEngagement(worldId, sqId) {
    const w = getWorld(worldId);
    const actors = worldActors(w);
    const fans = shuffle(actors).slice(0, randInt(0, actors.length));
    let delay = 0;
    for (const c of fans) {
      delay += randInt(1500, 7000);
      setTimeout(() => {
        const w2 = getWorld(worldId), s = w2 && findSq(w2, sqId);
        if (!s || s.likedBy.includes(c.id)) return;
        s.likedBy.push(c.id);
        s.likes++;
        s.views += randInt(3, 40);
        if (Math.random() < 0.2) { s.resquawks++; notify(w2, 'resquawk', c.id, s.id); }
        notify(w2, 'like', c.id, s.id);
        emit('stats', { worldId });
      }, delay);
    }
    const s = findSq(w, sqId);
    const f = w.user.followers || 0;
    s.views += randInt(5, 30) + Math.round(f * rand(0.3, 1.2));
    s.likes += Math.round(f * rand(0.01, 0.06));
    s.resquawks += Math.round(f * rand(0, 0.01));
    Life.rollViral(w, s);
  }

  // One unit of background activity: a post, a reply, or a DM from a character allowed to DM first.
  function tick(worldId, { auto = false } = {}) {
    const w = getWorld(worldId);
    if (!w) return Promise.resolve();
    const dmers = worldChars(w).filter((c) => w.autoDm[c.id] && !spamming(w, c.id) && !Life.blocked(w, c.id));
    if (dmers.length && Math.random() < 0.2) return enqueue(() => sendDm(worldId, pick(dmers).id, { initiate: true }), { auto });
    if (Life.cardsOn(w) && !w.pendingCard && Math.random() < 0.1) return enqueue(async () => { if (await Life.makeCard(worldId, 'tick')) countAi(w); }, { auto });
    const life = Society.backgroundJob(w); // the characters' own lives: setup, the pulse, secrets, favors, groups, rooms
    if (life) return enqueue(async () => { if (await life()) countAi(w); }, { auto });
    if (w.interaction.stories !== false && worldChars(w).length && Math.random() < 0.12) {
      return enqueue(() => genStory(worldId, pick(worldChars(w)).id, ''), { auto });
    }

    const chars = worldChars(w), npcs = worldNpcs(w);
    if (!chars.length && !npcs.length) return Promise.resolve();
    const c = npcs.length && (!chars.length || Math.random() < 0.4) ? pick(npcs) : pick(chars);
    const recent = w.squawks.slice(-20).filter((s) => s.authorId !== c.id && (w.interaction.aiToAi || s.authorId === 'user') && !(s.authorId === 'user' && Life.blocked(w, c.id)));
    if (!recent.length || Math.random() < 0.55) return enqueue(() => genPost(worldId, c.id), { auto });
    const userOnes = recent.filter((s) => s.authorId === 'user');
    const target = userOnes.length && Math.random() < 0.4 ? pick(userOnes) : pick(recent);
    return enqueue(() => genReply(worldId, c.id, target.id), { auto });
  }

  // Fill an empty world with a first round of squawks.
  function wake(worldId) {
    const w = getWorld(worldId);
    const actors = [...shuffle(worldChars(w)).slice(0, 4), ...shuffle(worldNpcs(w)).slice(0, 2)];
    for (const c of actors) enqueue(() => genPost(worldId, c.id));
  }

  // Replace an AI squawk's text with a fresh generation.
  function regenerate(worldId, sqId) {
    return enqueue(async () => {
      const w = getWorld(worldId), sq = w && findSq(w, sqId), c = sq && getActor(w, sq.authorId);
      if (!c) return;
      await withTyping(worldId, c.id, async () => {
        const parent = sq.parentId && findSq(w, sq.parentId);
        const original = w.squawks;
        w.squawks = original.filter((s) => s.createdAt < sq.createdAt); // hide it (and later ones) from its own prompt
        let messages;
        try { messages = parent ? replyMessages(w, c, parent) : postMessages(w, c); } finally { w.squawks = original; }
        sq.text = await ask(messages, c);
        Store.save();
        emit('stats', { worldId });
      });
    });
  }

  // ---------- DMs ----------

  // Don't let a character send more than two messages in a row without an answer.
  function spamming(w, charId) {
    const t = dmPeek(w, charId);
    return t.length >= 2 && t.slice(-2).every((m) => !fromMe(w, m));
  }

  async function sendDm(worldId, charId, { initiate = false, note = '' } = {}) {
    const w = getWorld(worldId), c = w && getChar(charId);
    if (!c || Life.blocked(w, charId) || isDead(w, charId)) return;
    await sleep(randInt(500, 1500));
    return withTyping(worldId, 'dm:' + charId, async () => {
      const text = await ask(dmMessages(w, c, { initiate, note }), c, 'dm');
      if (!getWorld(worldId)) return;
      dmThread(w, charId).push({ id: uid(), from: charId, text, createdAt: Date.now(), read: false, logged: true }); // only your own messages get reactions
      if (initiate) countAi(w);
      Store.save();
      emit('dm', { worldId, charId, fromChar: true });
      return true;
    });
  }

  // The character answers, then reacts privately to what the user wrote (logged like squawks).
  const replyToDm = (worldId, charId) => enqueue(async () => {
    await sendDm(worldId, charId);
    const w = getWorld(worldId);
    const fresh = w ? dmPeek(w, charId).filter((m) => fromMe(w, m) && !m.logged) : [];
    if (!fresh.length) return; // an earlier reply already covered these messages
    for (const m of fresh) m.logged = true;
    await react(worldId, { kind: 'dm', text: fresh.map((m) => m.text).join('\n'), charIds: [charId] });
  });
  const startDm = (worldId, charId) => enqueue(() => sendDm(worldId, charId, { initiate: true }));

  // ---------- relationships ----------

  // c: a character; other: another character, or w.user (the player: c's relationship with you).
  async function describeRelationship(w, c, other, name) {
    const you = other === w.user;
    const who = (p) => `${p.name} (@${p.handle})${p.bio ? ' — ' + p.bio : ''}${p.personality ? '\n' + p.personality : ''}${p.id && charRole(w, p.id) ? `\nIn this world: ${charRole(w, p.id)}` : ''}`;
    return raw([
      { role: 'system', content: 'You write short relationship descriptions for an interactive fiction app. Output only the description.\n\n' + HUMAN_RULES },
      { role: 'user', content: `World: ${w.name} — ${w.description || ''}\n\nCharacter: ${who(c)}\n\n${you ? 'The user' : 'Other character'}: ${who(other)}\n\nRelationship type: "${name}"\n\nIn 1–2 sentences, describe ${you ? `how ${c.name} feels about and treats ${other.name}` : `how ${c.name} and ${other.name} feel about and treat each other`} given this relationship. Write in third person, specific to their personalities. Output only the description.` },
    ], 0.8).then((t) => humanize(t).replace(/^"|"$/g, '').trim());
  }

  // ---------- events ----------

  // Everyone the player is with in an event: the lead character first, then anyone who came along.
  const inCast = (ev, id) => ev.charId === id || (ev.withIds || []).includes(id);
  const castOf = (w, ev) => [ev.charId, ...(ev.withIds || [])].map((id) => getChar(id, w)).filter((c) => c && w.characterIds.includes(c.id));
  const names = (cast) => cast.length < 2 ? cast[0]?.name || '' : `${cast.slice(0, -1).map((c) => c.name).join(', ')} and ${cast.at(-1).name}`;

  function personInScene(w, c) {
    const rel = relationshipOf(w, c.id), a = bondOf(w, c.id).affinity;
    return [
      `## ${c.name} (@${c.handle})\n${c.bio ? `Bio: ${c.bio}\n` : ''}${c.personality ? `Personality & background:\n${c.personality}` : ''}${charRole(w, c.id) ? `\nIn this world: ${charRole(w, c.id)}` : ''}`,
      rel && `${c.name}'s relationship with the player: ${rel.name}. ${rel.description || ''}`,
      `${c.name}'s feelings toward the player: ${fmtAffinity(a)} (${feelingLabel(a)}) on a -100% to +100% scale.`,
    ].filter(Boolean).join('\n');
  }

  function narratorSystem(w, cast, ev) {
    const u = w.user;
    const who = names(cast) || 'the people they meet';
    return [
      `You are the narrator of an interactive story set in the world "${w.name}". ${w.description || ''}`,
      w.rules?.trim() && `World rules:\n${w.rules.trim()}`,
      `The player is ${u.name} (@${u.handle})${u.bio ? ' — ' + u.bio : ''}.${u.persona ? ` They are playing this character, so treat them as ${u.name}: ${u.persona}` : ''} Address the player as "you". You control ${who} and everyone else, but never decide the player's actions, words or feelings beyond what they tell you.`,
      !cast.length && `The player is on their own in this scene. Anyone they run into is a stranger, a passer-by or a local you make up; none of the characters below show up unless the player goes looking for them.\nThe characters of ${w.name}, who are elsewhere right now: ${worldChars(w).map((c) => `${c.name} (@${c.handle})`).join(', ') || 'none'}.`,
      cast.length > 1 && `With the player in this scene: ${who}. Give each of them their own voice, opinions and moments.`,
      ...cast.map((c) => personInScene(w, c)),
      Society.castBlock(w, cast),
      Life.userStateBlock(w),
      ev?.quest && `## This scene is a quest\n${ev.quest.title ? `Quest: ${ev.quest.title}\nGoal: ${ev.quest.goal}` : 'You will define the quest from their private chat.'}\nThe player and ${who} are really doing it together, in person. Give it real obstacles, danger or stakes that fit the world, and let the player's choices decide how it goes: good ideas help, bad ones cost them. ${cast.length > 1 ? 'Each companion helps' : `${who} helps`} in their own way and has opinions. Keep it moving toward the goal; it should be won or lost within about 6-10 exchanges.`,
      worldTone(w),
      `Write vivid but concise prose in present tense. Output only the narration: no headings, no lists, no notes.`,
      HUMAN_RULES,
      `## How ${who} talk${cast.length > 1 ? '' : 's'} in this scene (overrides the voice rule above)\nThis scene happens in person, not on Squawk. When someone speaks aloud, they talk naturally and in character, true to their personality, but NOT in their social-media writing style: normal capitalisation and punctuation, no hashtags, no emoji, no internet abbreviations. Only use a posting style if they are literally typing a squawk or a message inside the scene.`,
    ].filter(Boolean).join('\n\n');
  }

  // c: who leads the scene, or null when you're on your own (someone may have joined you since).
  function eventMessages(w, ev, c, mode) {
    const u = w.user;
    const cast = castOf(w, ev).length ? castOf(w, ev) : c ? [c] : [];
    c ||= cast[0] || null;
    const who = names(cast) || 'the world';
    const along = cast.length > 1 ? ` ${names(cast.slice(1))} ${cast.length > 2 ? 'come' : 'comes'} along too.` : '';
    const activity = userActivity(w, 10);
    const dms = c && dmPeek(w, c.id).slice(ev.quest ? -16 : -8).map((m) => `- ${fromMe(w, m) ? u.name : c.name}: ${m.text}`).join('\n');
    const mem = c && memories(w, c);
    const opening = !ev.charId && !ev.quest ? [
      activity ? `Recent things @${u.handle} did on Squawk (newest first):\n${activity}` : `@${u.handle} hasn't squawked much yet.`,
      ev.premise
        ? `The player wrote this setup for the scene. Follow it closely and don't contradict it:\n---\n${ev.premise}\n---\n\nWrite the opening of this scene, with the player on their own. 70–140 words, second person, present tense. End with a question asking the player what they do, phrased your own way.`
        : `Write the opening of a scene away from Squawk, with the player on their own somewhere in ${w.name}: out and about, at home, at work, exploring. It can be sparked by something they did above, or by the world itself. 70–140 words, second person, present tense. End with a question asking the player what they do, phrased your own way.`,
    ].filter(Boolean).join('\n\n') : [
      activity ? `Recent things @${u.handle} did on Squawk (newest first):\n${activity}` : `@${u.handle} hasn't squawked much yet.`,
      dms && `Recent private messages between ${c.name} and ${u.name}:\n${dms}`,
      mem && `Earlier in-person events between ${c.name} and the player:\n${mem}`,
      ev.quest
        ? ev.quest.title
          ? `The quest: "${ev.quest.title}". Goal: ${ev.quest.goal}\n\nWrite the opening of this quest: 80-150 words, second person, present tense, with ${who} there, acting and speaking in character, setting up the goal and the first challenge.${along} End with a question asking the player what they do, phrased your own way.`
          : `Turn what ${c.name} and the player were talking about in their private messages into a quest the two of them now actually go on together, in person: a plan they made, a dare, a mission, a place they wanted to go, something they wanted to do. If they made a concrete plan (like raiding a dungeon), that plan IS the quest. If nothing in the chat suits, invent an adventure that fits their relationship and the world.${along}\n\nFirst line, exactly in this format:\nQUEST: <quest name, max 6 words> | <the goal, one sentence>\nThen a blank line, then the opening of the quest: 80-150 words, second person, present tense, with ${who} there, acting and speaking in character, setting up the goal and the first challenge. End with a question asking the player what they do, phrased your own way.`
        : ev.premise
        ? `The player wrote this setup for the scene. Follow it closely and don't contradict it:\n---
${ev.premise}
---\n\nWrite the opening of this in-person event between ${who} and the player. 70–140 words, second person, present tense, with ${who} acting and speaking in character. End with a question asking the player what they do, phrased your own way.`
        : `Write the opening of an in-person event — a scene away from Squawk — between ${who} and the player, somewhere in ${w.name}. It must be sparked by something specific the player actually did above (refer to it concretely); if they've done little, build it from their relationship or bio instead. 70–140 words, second person, present tense, with ${who} acting and speaking in character. Vary the setup — don't open with a stock line like "${c.name} has been noticing…". End with a question asking the player what they do, phrased your own way.`,
    ].filter(Boolean).join('\n\n');
    const msgs = [{ role: 'system', content: narratorSystem(w, cast, ev) }, { role: 'user', content: opening }];
    let joined = [];
    for (const t of ev.turns) {
      if (t.role === 'join') { const j = getChar(t.id); if (j) joined.push(j.name); continue; }
      const note = joined.length && t.role === 'user' ? `(${joined.join(' and ')} just joined us. Bring them into the scene.) ` : '';
      if (t.role === 'user') joined = [];
      msgs.push({ role: t.role === 'user' ? 'user' : 'assistant', content: t.role === 'user' ? `${note}What I do: ${t.text}` : t.text });
    }
    if (joined.length) msgs.push({ role: 'user', content: `(${joined.join(' and ')} just joined us. Bring them into the scene.)` });
    if (mode === 'continue') {
      msgs[msgs.length - 1].content += ev.quest
        ? `\n\n(Continue the quest in 50–120 words, showing how ${who} and the world react. End by asking what I do next. When the goal is clearly reached, finish with "(Quest complete)" instead; if it is clearly lost, finish with "(Quest failed)".)`
        : `\n\n(Continue the scene in 50–120 words, showing how ${who} and the world react. End by asking what I do next — or, if the scene has reached a natural ending, finish with "(The End)".)`;
    } else if (mode === 'summary') {
      msgs.push({ role: 'user', content: `(Out of character: summarise what happened in this event in ONE sentence of at most 35 words, past tense, naming ${cast.length ? `${who} and ` : ''}${u.name}. Output only the sentence.)` });
    }
    return msgs;
  }

  // How a narration (or your own last move) ends: "(The End)" for a scene; for a quest
  // "(Quest complete)", "[QUEST COMPLETE]", "[QUEST DONE]"… or "(Quest failed)", in any brackets.
  const ENDING = /[([]\s*(the end|quest\s+(?:complete|completed|done|finished|won|success(?:ful)?)|quest\s+(?:failed|lost))\s*[!.]?\s*[)\]][\s*_.!]*$/i;
  function ending(text) {
    const m = ENDING.exec(text);
    if (!m) return { text, ended: false, outcome: null };
    const k = m[1].toLowerCase();
    const outcome = /^quest\s+(failed|lost)/.test(k) ? 'failure' : k.startsWith('quest') ? 'success' : null;
    return { text: text.slice(0, m.index).replace(/[\s*_]+$/, '').trim(), ended: true, outcome };
  }

  // The outcome written at the end of the latest turns, if any (a marker the narrator or you typed).
  function markedOutcome(ev) {
    for (const t of ev.turns.slice(-3).reverse()) {
      const e = ending(String(t.text || '').trim());
      if (e.ended) return e.outcome;
    }
    return null;
  }

  // A new quest's opening starts with "QUEST: name | goal"; store it and return the rest.
  function takeQuestLine(ev, text, c) {
    const m = /^[^\n]*?QUEST\W*:\s*([^|\n]+?)\s*\|\s*([^\n]+)/i.exec(text);
    if (m) {
      ev.quest.title = humanize(m[1]).replace(/^["'*]+|["'*]+$/g, '').trim().slice(0, 60);
      ev.quest.goal = humanize(m[2]).replace(/^["'*]+|["'*]+$/g, '').trim().slice(0, 240);
      text = text.slice(m.index + m[0].length).trim();
    }
    ev.quest.title ||= `A quest with ${c.name}`;
    return text;
  }

  // Pick who an event happens with: favour characters the user interacts with.
  function eventPartner(w) {
    const chars = worldChars(w).filter((c) => !Life.blocked(w, c.id));
    if (!chars.length) return null;
    const weight = (c) => 1 + (relationshipOf(w, c.id) ? 2 : 0) + (dmPeek(w, c.id).length ? 2 : 0) +
      w.squawks.filter((s) => s.authorId === c.id && s.parentId && findSq(w, s.parentId)?.authorId === 'user').length;
    const total = chars.reduce((n, c) => n + weight(c), 0);
    let r = Math.random() * total;
    return chars.find((c) => (r -= weight(c)) < 0) || chars[0];
  }

  // quest: the AI turns the DM conversation with this character into a quest they go on together.
  // withIds: more characters who come along.
  // revive: the id of a dead character this quest is meant to bring back.
  // solo: you on your own, with none of the characters (they can still be brought along).
  function startEvent(worldId, charId, { premise = '', quest = false, withIds = [], revive = null, solo = false } = {}) {
    const w = getWorld(worldId);
    const c = solo ? null : charId ? getChar(charId) : eventPartner(w);
    if (!c && !solo) return null;
    const ev = { id: uid(), charId: c?.id || null, withIds: [...new Set(withIds)].filter((id) => id !== c.id && getChar(id)), premise: premise.trim().slice(0, 2000), turns: [], summary: '', createdAt: Date.now(), done: false, ended: false, busy: true };
    if (quest) { ev.quest = typeof quest === 'object' ? { title: quest.title || '', goal: quest.goal || '' } : { title: '', goal: '' }; ev.outcome = null; }
    if (revive) ev.revive = revive;
    w.events.push(ev);
    Store.save();
    enqueue(async () => {
      try {
        let text = await raw(eventMessages(w, ev, c, 'open'));
        if (ev.quest && !ev.quest.title && c) text = takeQuestLine(ev, text, c);
        ev.turns.push({ role: 'narrator', text: humanize(text) });
        watchEvent(w, ev, ev.turns.at(-1).text);
      } finally {
        ev.busy = false;
        Store.save();
        emit('event', { worldId, eventId: ev.id });
      }
    });
    return ev;
  }

  // Whether anyone in the scene died in the narrator's latest words. A narration you rewrite or
  // regenerate takes back the deaths of the old one first.
  const turnRef = (ev) => `${ev.id}:${ev.turns.length - 1}`;
  function watchEvent(w, ev, text, redo = false) {
    if (redo) Society.undoDeathsFrom(w, turnRef(ev));
    Society.watchForDeaths(w, text, [ev.charId, ...(ev.withIds || [])], turnRef(ev));
  }

  // Someone joins an event or quest that's under way.
  function addToEvent(worldId, eventId, charId) {
    const w = getWorld(worldId), ev = w?.events.find((e) => e.id === eventId);
    if (!ev || ev.done || ev.busy || inCast(ev, charId) || !getChar(charId)) return false;
    (ev.withIds ||= []).push(charId);
    ev.turns.push({ role: 'join', id: charId });
    Store.save();
    emit('event', { worldId, eventId });
    return true;
  }

  function actInEvent(worldId, eventId, text) {
    const w = getWorld(worldId), ev = w?.events.find((e) => e.id === eventId), c = ev && getChar(ev.charId);
    if (!ev || ev.busy) return;
    ev.turns.push({ role: 'user', text });
    ev.busy = true;
    emit('event', { worldId, eventId });
    enqueue(async () => {
      try {
        const e = ending(humanize(await raw(eventMessages(w, ev, c, 'continue'))));
        if (e.ended) { ev.ended = true; if (ev.quest) ev.outcome = e.outcome; }
        ev.turns.push({ role: 'narrator', text: e.text });
        watchEvent(w, ev, e.text);
      } finally {
        ev.busy = false;
        Store.save();
        emit('event', { worldId, eventId });
      }
    });
  }

  // Close an event: summarise it into the character's memory; they may squawk about it.
  // summed: called once the event is over (its summary written, or it couldn't be), before the
  // reactions and squawks that follow it.
  function endEvent(worldId, eventId, summed = () => {}) {
    const w = getWorld(worldId), ev = w?.events.find((e) => e.id === eventId), c = ev && getChar(ev.charId);
    if (!ev || (ev.charId && !c)) { summed(); return Promise.resolve(); }
    if (!ev.turns.some((t) => t.role === 'user') && !ev.ended) {
      w.events = w.events.filter((e) => e.id !== eventId); // nothing happened; don't keep it
      Store.save();
      summed();
      return Promise.resolve();
    }
    ev.busy = true;
    return enqueue(async () => {
      let res = null;
      try {
        if (ev.quest) {
          ev.outcome ||= markedOutcome(ev); // e.g. "[QUEST COMPLETE]" at the end counts as finished
          res = await json(questEndMessages(w, ev, c), 0.6);
          ev.summary = str(res.summary, 300).split('\n')[0] || `${w.user.name} and ${c.name} went on a quest: ${ev.quest.title}.`;
          ev.outcome ||= ['success', 'failure'].includes(res.outcome) ? res.outcome : 'unfinished';
        } else {
          ev.summary = humanize(await raw(eventMessages(w, ev, c, 'summary'), 0.3)).split('\n')[0].slice(0, 300);
        }
        ev.done = true;
      } finally {
        ev.busy = false;
        Store.save();
        emit('event', { worldId, eventId });
        summed();
      }
      if (!ev.done) return;
      for (const p of castOf(w, ev)) Society.remember(w, p.id, ev.summary, ev.quest ? 'quest' : 'event');
      if (ev.revive && isDead(w, ev.revive) && ev.outcome === 'success') Society.revive(w, ev.revive, ev.quest.title);
      if (ev.quest) {
        const label = `${{ success: 'Quest complete', failure: 'Quest failed' }[ev.outcome] || 'Quest abandoned'}: ${ev.quest.title}`;
        const people = castOf(w, ev).map((p) => {
          const r = (Array.isArray(res.people) ? res.people : []).find((x) => String(x?.handle || '').replace(/^@/, '').toLowerCase() === p.handle.toLowerCase()) || (p.id === c.id ? res : {});
          return { charId: p.id, feeling: r.feeling, status: str(r.status, 70), thought: str(r.thought, 220) };
        });
        Life.apply(w, res, { kind: 'quest', label, text: ev.summary, people, eventId: ev.id });
      } else if (castOf(w, ev).length) {
        await react(worldId, { kind: 'event', eventId: ev.id, text: ev.summary, charIds: castOf(w, ev).map((p) => p.id) });
      } else {
        Life.apply(w, {}, { kind: 'event', label: 'A scene on your own', text: ev.summary, eventId: ev.id, inPerson: false }); // in the log
      }
      if (c && Math.random() < 0.6 && !isDead(w, c.id)) await genPost(worldId, c.id, `Something just happened between you and @${w.user.handle} in person: ${ev.summary} You might squawk about it — openly or vaguely — or about how you feel now.`);
    });
  }

  // An event or quest you haven't finished, gone as if it never happened (deaths in it too).
  function deleteEvent(worldId, eventId) {
    const w = getWorld(worldId), ev = w?.events.find((e) => e.id === eventId);
    if (!ev || ev.done || ev.busy) return false;
    ev.turns.forEach((_, i) => Society.undoDeathsFrom(w, `${ev.id}:${i}`));
    w.events = w.events.filter((e) => e !== ev);
    Store.save();
    emit('event', { worldId, eventId });
    return true;
  }

  // Asks how a quest turned out and what it did to the player and their companion (JSON).
  function questEndMessages(w, ev, c) {
    const u = w.user;
    const cast = castOf(w, ev).length ? castOf(w, ev) : [c];
    const known = ev.outcome ? `It ended in ${ev.outcome}.` : ev.ended ? '' : 'The player stopped here, before the end.';
    const ach = Life.achievementAsk(w, 'json');
    return [...eventMessages(w, ev, c, 'result'), { role: 'user', content: `(Out of character: the quest "${ev.quest.title}" is over. ${known} Return ONLY a JSON object, no markdown, with these keys:
"outcome": "success" if the goal was reached, "failure" if it was lost, "unfinished" if they stopped before either
"summary": ONE sentence, at most 35 words, past tense, naming ${names(cast)} and ${u.name}, saying what they did and how it ended
"effects": how it changed the player, each from -15 to 15, mostly 0: {"happiness": 0, "health": 0, "smarts": 0, "looks": 0, "clout": 0}
"followers": followers won or lost if word got around, from -200 to 400 (0 if nobody would know)
"people": one entry for each of ${cast.map((p) => '@' + p.handle).join(', ')}: {"handle": "@handle", "feeling": how their feelings toward the player changed, from -15 to 15, "status": their new Squawk status, max 8 words, "thought": their private thought about the player now, first person, max 20 words}${ach ? `\n"achievement": see below\n\n${ach}` : ''})` }];
  }

  // ---------- NPCs ----------

  const STOP = new Set('this that with from where every their there have been they them into over your about which while very just only city world town than then also some most more like what when were will would could should because people everyone nobody'.split(' '));

  function localNpcNames(w, n) {
    const words = [...new Set(`${w.name} ${w.description}`.toLowerCase().match(/[a-z]{4,10}/g) || [])].filter((x) => !STOP.has(x));
    const pool = words.length ? words : ['squawk', 'feather', 'local', 'nightowl'];
    const first = ['connie', 'dave', 'mo', 'lulu', 'kev', 'tina', 'bex', 'sam', 'jo', 'rico', 'pat', 'nina'];
    const out = [];
    for (let i = 0; i < n; i++) {
      const word = pick(pool).replace(/s$/, '');
      const handle = pick([
        () => `${word}${randInt(10, 9999)}`,
        () => `${word}${pick(first)}`,
        () => `${pick(first)}_${word}`,
        () => `${word}${pick(['ler', 'ster', 'fan', 'head', 'lord', 'gal', 'guy'])}${randInt(1, 99)}`,
        () => `the_${word}_${pick(['enjoyer', 'watcher', 'kid', 'critic'])}`,
      ])();
      out.push({ handle });
    }
    return out;
  }

  async function aiNpcNames(w, n) {
    const text = await raw([
      { role: 'system', content: 'You invent usernames for background accounts in a fictional social network. Output only the requested lines.' },
      { role: 'user', content: `World: ${w.name}\n${w.description || ''}\n\nInvent ${n} ordinary, random accounts that live in this world. Their usernames should clearly belong to this world and its theme (for a world of crows: "squabbler1923", "crowconnie"). Mix styles: word+numbers, puns, nicknames, lowercase. Display names can be a short nickname or name.\n\nOutput exactly ${n} lines in this format and nothing else:\nDisplay Name | username` },
    ], 1);
    return text.split('\n').map((l) => l.replace(/^[\s\-*\d.)]+/, '').split('|')).filter((p) => p.length >= 2)
      .map(([name, handle]) => ({ name: name.trim().slice(0, 40), handle: cleanHandle(handle) }));
  }

  function displayFromHandle(h) {
    const t = h.replace(/\d+/g, '').replace(/_/g, ' ').trim();
    return t ? t.replace(/\b\w/g, (m) => m.toUpperCase()) : h;
  }

  // Bring the world's NPC list up to its configured size.
  function ensureNpcs(worldId) {
    const w = getWorld(worldId);
    if (!w?.npcEnabled) return;
    const want = clamp(w.npcCount | 0, 0, 40);
    if (w.npcs.length > want) { w.npcs = w.npcs.slice(0, want); Store.save(); emit('npcs', { worldId }); }
    const missing = want - w.npcs.length;
    if (missing <= 0) return;
    enqueue(async () => {
      let names = [];
      if (activeProvider()) { try { names = await aiNpcNames(w, missing); } catch (err) { console.warn('NPC names via AI failed:', err.message); } }
      const taken = new Set([w.user.handle, ...worldActors(w).map((a) => a.handle)].map((h) => h.toLowerCase()));
      names = [...names, ...localNpcNames(w, missing * 2)];
      const pics = shuffle(Avatars.usable().filter((src) => !w.npcs.some((n) => n.avatar === src)));
      for (const nm of names) {
        if (w.npcs.length >= want) break;
        if (!nm.handle || taken.has(nm.handle.toLowerCase())) continue;
        taken.add(nm.handle.toLowerCase());
        w.npcs.push({
          id: 'npc_' + uid(), npc: true, handle: nm.handle, name: nm.name || displayFromHandle(nm.handle),
          avatar: Math.random() < 0.85 ? pics.pop() || null : null, color: pick(PALETTE), verified: false,
          followers: randInt(3, 2400), following: randInt(20, 800), createdAt: Date.now() - randInt(0, 3e10),
        });
      }
      Store.save();
      emit('npcs', { worldId });
    });
  }

  // ---------- reactions: feelings, status and private thoughts ----------

  // Which characters react to a user squawk: the ones involved first, at most 8.
  function reactors(w, sq) {
    const chars = worldChars(w);
    const first = new Set();
    const parent = sq.parentId && findSq(w, sq.parentId);
    if (parent && chars.some((c) => c.id === parent.authorId)) first.add(parent.authorId);
    for (const m of sq.text.matchAll(/@(\w{1,30})/g)) {
      const id = findByHandle(w, m[1]);
      if (chars.some((c) => c.id === id)) first.add(id);
    }
    return [...first, ...shuffle(chars.map((c) => c.id)).filter((id) => !first.has(id))].slice(0, 8);
  }

  function reactionMessages(w, chars, trigger) {
    const u = w.user;
    let what;
    if (trigger.kind === 'event') {
      what = `@${u.handle} just spent time in person with ${chars[0].name}. What happened: ${trigger.text}`;
    } else if (trigger.kind === 'dm') {
      const c = chars[0];
      const chat = dmPeek(w, c.id).slice(-8).map((m) => `- ${fromMe(w, m) ? u.name : c.name}: ${m.text}`).join('\n');
      what = `@${u.handle} just sent ${c.name} a private message (a DM only ${c.name} can see). The end of their chat, newest last:\n${chat}\n\nReact to what @${u.handle} wrote most recently.`;
    } else if (trigger.kind === 'group') {
      what = `@${u.handle} just wrote in a private group chat${trigger.group ? ` called "${trigger.group}"` : ''} with ${chars.map((c) => c.name).join(', ')}. The end of the chat, newest last:\n${trigger.chat || trigger.text}\n\nReact to what @${u.handle} wrote most recently.`;
    } else if (trigger.kind === 'room') {
      what = `@${u.handle} took part in a live room about "${trigger.group}" with ${chars.map((c) => c.name).join(', ')}, where everyone could listen. What they said:\n${trigger.text}`;
    } else {
      const sq = findSq(w, trigger.squawkId);
      const parent = sq?.parentId && findSq(w, sq.parentId);
      what = parent
        ? `@${u.handle} just replied to ${author(w, parent.authorId).name}'s squawk ("${parent.text}") with: "${trigger.text}"`
        : `@${u.handle} just posted this squawk: "${trigger.text}"`;
    }
    const cards = chars.map((c) => {
      const b = bondOf(w, c.id);
      const rel = relationshipOf(w, c.id);
      return `@${c.handle} (${c.name}): ${(c.personality || c.bio || '').slice(0, 320)}${charRole(w, c.id) ? ` In this world: ${charRole(w, c.id).slice(0, 200)}` : ''}\n  Relationship: ${rel ? rel.name + ' - ' + (rel.description || '') : 'default'}; feelings toward the user now ${fmtAffinity(b.affinity)} (-100% hate to +100% adore); current status: "${b.status || 'none'}"`;
    }).join('\n');
    const recent = w.squawks.filter((s) => s.authorId === 'user' && s.id !== trigger.squawkId).slice(-3).map((s) => `- "${s.text}"`).join('\n');
    return [
      { role: 'system', content: `You simulate the private inner reactions of characters in a social-network roleplay set in "${w.name}". ${w.description || ''}\n${w.rules?.trim() ? 'World rules:\n' + w.rules.trim() + '\n' : ''}\nGeneral attitude toward the user: ${w.interaction.attitudeText || 'neutral'}\n\n${Life.userStateBlock(w)}\n\n${worldTone(w)}\n\n${HUMAN_RULES}` },
      { role: 'user', content: `${what}\n${recent ? `\nEarlier squawks by @${u.handle}:\n${recent}\n` : ''}\nCharacters:\n${cards}\n\nFor EACH character above decide:\n- delta: how their feelings toward @${u.handle} change, an integer from -15 to 15 (percentage points). Most changes are small (-5 to 5); use 0 if they wouldn't care or didn't see it. Stay true to their personality and relationship.\n- status: their new social-media status, max 8 words, like "stuck at the pier again" (one emoji allowed).\n- thought: what they privately think about this, one short first-person sentence in their own voice, max 20 words.\n\nOutput exactly one line per character and nothing else, in this format:\n@handle | delta | status | thought${Life.achievementAsk(w, 'line')}` },
    ];
  }

  function parseReactions(text, chars) {
    const out = [];
    for (const line of humanize(stripThink(text)).split('\n')) {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length < 4) continue;
      const h = parts[0].replace(/^[\s\-*\d.)]*@?/, '').toLowerCase();
      const c = chars.find((x) => x.handle.toLowerCase() === h || x.name.toLowerCase() === h);
      if (!c || out.some((o) => o.charId === c.id)) continue;
      const delta = clamp(parseInt(parts[1].replace(/[^\d-]/g, ''), 10) || 0, -15, 15);
      const clean = (s, n) => s.replace(/^["']|["']$/g, '').trim().slice(0, n);
      out.push({ charId: c.id, delta, status: clean(parts[2], 70), thought: clean(parts.slice(3).join(' | '), 220) });
    }
    return out;
  }

  async function react(worldId, trigger) {
    const w = getWorld(worldId);
    const chars = (trigger.charIds || []).map((id) => getChar(id)).filter((c) => c && w.characterIds.includes(c.id));
    if (!chars.length) return;
    const out = await raw(reactionMessages(w, chars, trigger), 0.8);
    const entries = parseReactions(out, chars);
    if (!entries.length) { console.warn('Reactions skipped: the AI reply was not in the expected format.'); return; }
    const d = difficultyOf(w);
    for (const e of entries) {
      const b = bondOf(w, e.charId);
      e.delta = Math.round(e.delta * (e.delta > 0 ? d.gain : d.hit)); // difficulty: easier gains, harder hits
      b.affinity = clamp(b.affinity + e.delta, -100, 100);
      if (e.status) b.status = e.status;
      if (e.thought) b.thought = e.thought;
      b.updatedAt = Date.now();
      e.affinity = b.affinity;
    }
    // Followers follow the mood: liked moves win some, disliked ones lose some.
    const sum = entries.reduce((n, e) => n + e.delta, 0);
    const f = w.user.followers || 0;
    let followers = trigger.kind === 'dm' || trigger.kind === 'group' ? 0 // private: nobody else saw it
      : trigger.kind === 'event'
      ? Math.round(sum * 0.4)
      : Math.round(sum * 1.2 + randInt(0, 4) + Math.sqrt(f) * rand(0, 0.6));
    followers = Math.round(followers * (followers >= 0 ? d.gain : d.hit));
    w.user.followers = Math.max(0, f + followers);
    w.log.push({ id: uid(), createdAt: Date.now(), kind: trigger.kind, text: trigger.text, squawkId: trigger.squawkId || null, eventId: trigger.eventId || null, dmId: trigger.kind === 'dm' ? chars[0].id : null, groupId: trigger.groupId || null, as: w.playAs || null, entries, followers, read: false });
    if (w.log.length > 300) w.log.splice(0, w.log.length - 300);
    Life.afterReaction(w, entries, trigger, /^\W*ACHIEVEMENT\W*:\s*(.+)$/im.exec(out)?.[1]);
    Store.save();
    emit('log', { worldId });

    // Sometimes the most affected character posts a story about it.
    if (trigger.kind !== 'dm' && trigger.kind !== 'group' && w.interaction.stories !== false && Math.random() < 0.4) {
      const top = [...entries].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0];
      const what = trigger.kind === 'event' ? `what just happened with @${w.user.handle} in person: ${trigger.text}` : `@${w.user.handle}'s squawk: "${trigger.text}"`;
      enqueue(() => genStory(worldId, top.charId, `You just reacted to ${what}. Your private thought: "${top.thought}".`));
    }
  }

  // ---------- event regeneration ----------

  // Rewrite the latest narration; every version is kept so the player can flip back.
  function regenEventTurn(worldId, eventId) {
    const w = getWorld(worldId), ev = w?.events.find((e) => e.id === eventId), c = ev && getChar(ev.charId);
    const last = ev?.turns.at(-1);
    if (!ev || ev.busy || ev.done || last?.role !== 'narrator') return;
    ev.busy = true;
    emit('event', { worldId, eventId });
    enqueue(async () => {
      try {
        const before = { ...ev, turns: ev.turns.slice(0, -1) };
        const mode = before.turns.length ? 'continue' : 'open';
        const { text: out, ended, outcome } = ending(humanize(await raw(eventMessages(w, before, c, mode), 1)));
        last.alts ||= [{ text: last.text, ended: Boolean(ev.ended), outcome: ev.outcome || null }];
        last.alts.push({ text: out, ended, outcome });
        last.alt = last.alts.length - 1;
        last.text = out;
        ev.ended = ended;
        if (ev.quest) ev.outcome = outcome;
        watchEvent(w, ev, out, true);
      } finally {
        ev.busy = false;
        Store.save();
        emit('event', { worldId, eventId });
      }
    });
  }

  // ---------- stories ----------

  const STORY_BACKGROUNDS = [
    ['#ff512f', '#dd2476'], ['#4776e6', '#8e54e9'], ['#00b09b', '#96c93d'], ['#f7971e', '#ffd200'],
    ['#0f2027', '#2c5364'], ['#ee0979', '#ff6a00'], ['#11998e', '#38ef7d'], ['#654ea3', '#eaafc8'],
    ['#232526', '#414345'], ['#c94b4b', '#4b134f'], ['#1d976c', '#93f9b9'], ['#3a1c71', '#d76d77'],
  ];

  async function genStory(worldId, charId, context) {
    const w = getWorld(worldId), c = w && getChar(charId);
    if (!c) return;
    const others = worldActors(w).filter((a) => a.id !== c.id);
    const recent = w.squawks.slice(-8).map((s) => line(w, s)).join('\n');
    const out = await withTyping(worldId, c.id, () => raw([
      { role: 'system', content: systemPrompt(w, c, 'story') },
      { role: 'user', content: `${context ? context + '\n\n' : ''}${recent ? `Recent squawks:\n${recent}\n\n` : ''}Post a story about what you're doing or feeling right now${context ? ', related to what just happened' : ''}. Then write 0 to 2 comments other accounts leave under it (pick from: ${others.slice(0, 10).map((o) => '@' + o.handle).join(', ')}).\n\nOutput exactly this format and nothing else:\nSTORY: <story text>\n@handle: <comment>\n@handle: <comment>` },
    ], 1));
    const lines = humanize(stripThink(out)).split('\n').map((l) => l.trim()).filter(Boolean);
    const storyLine = lines.find((l) => /^story\s*:/i.test(l)) || lines[0];
    const text = (storyLine || '').replace(/^story\s*:\s*/i, '').replace(/^"|"$/g, '').trim().slice(0, 160);
    if (!text || !getWorld(worldId)) return;
    const comments = [];
    for (const l of lines) {
      const m = /^@?(\w{1,30})\s*:\s*(.+)$/.exec(l);
      if (!m || /^story$/i.test(m[1])) continue;
      const id = findByHandle(w, m[1]);
      if (!id || id === 'user' || id === c.id || comments.length >= 2) continue;
      comments.push({ id: uid(), authorId: id, text: m[2].replace(/^"|"$/g, '').slice(0, 160), createdAt: Date.now() + comments.length * 1000 });
    }
    w.stories.push({ id: uid(), authorId: c.id, text, bg: pick(STORY_BACKGROUNDS), createdAt: Date.now(), comments, seen: false });
    if (w.stories.length > 80) w.stories.splice(0, w.stories.length - 80);
    countAi(w);
    Store.save();
    emit('story', { worldId });
  }

  // The user comments on a story: the owner answers, sometimes someone else chimes in.
  function commentOnStory(worldId, storyId, text) {
    const w = getWorld(worldId), st = w?.stories.find((s) => s.id === storyId);
    if (!st) return;
    st.comments.push({ id: uid(), authorId: 'user', text, createdAt: Date.now() });
    Store.save();
    emit('story', { worldId });
    const replyAs = (actorId) => enqueue(async () => {
      const c = getActor(w, actorId);
      if (!c) return;
      const thread = st.comments.slice(-10).map((m) => `${author(w, m.authorId).name} (@${author(w, m.authorId).handle}): ${m.text}`).join('\n');
      const reply = await withTyping(worldId, c.id, async () => cleanOutput(await raw([
        { role: 'system', content: systemPrompt(w, c, 'comment') },
        { role: 'user', content: `Story by ${author(w, st.authorId).name}: "${st.text}"\n\nComments so far:\n${thread}\n\nWrite ${c.name}'s next comment, answering @${w.user.handle}.` },
      ]), c, 'dm'));
      if (!reply) return;
      st.comments.push({ id: uid(), authorId: c.id, text: reply.slice(0, 200), createdAt: Date.now() });
      Store.save();
      emit('story', { worldId });
    });
    replyAs(st.authorId);
    if (Math.random() < 0.3) {
      const other = shuffle(worldChars(w)).find((c) => c.id !== st.authorId);
      if (other) replyAs(other.id);
    }
  }

  // ---------- AI-written characters and worlds ----------

  function parseJson(text) {
    const t = stripThink(text);
    const start = t.indexOf('{'), end = t.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error("The AI didn't return usable details. Try again.");
    try { return JSON.parse(t.slice(start, end + 1)); } catch { throw new Error("The AI's answer wasn't valid JSON. Try again."); }
  }

  const str = (v, max) => humanize(typeof v === 'string' ? v : Array.isArray(v) ? v.join('\n') : '').slice(0, max);

  async function generateCharacter(idea, worldHint) {
    const out = await raw([
      { role: 'system', content: `You invent characters for Squawk, a social-network roleplay app where every account is an AI character. Output ONLY a JSON object.\n\n${HUMAN_RULES}` },
      { role: 'user', content: `${worldHint ? `The character lives in this world: ${worldHint}\n\n` : ''}${idea ? `What the user has written so far (keep their choices and build on them, fill in what's missing):\n${idea}` : 'The user has written nothing yet: surprise them with someone memorable.'}\n\nReturn JSON with these keys:\n"name": display name\n"handle": username, letters/numbers/underscore only, max 20 chars\n"bio": profile bio, max 160 chars\n"personality": 3-5 sentences about who they are, what they care about, quirks, flaws and relationships\n"style": one sentence on how they write posts (e.g. "all lowercase, dry jokes, no emoji")\n"examples": three example squawks in their voice, one per line\n"verified": true only if they are famous in their world` },
    ], 1);
    const j = parseJson(out);
    return {
      name: str(j.name, 50), handle: cleanHandle(j.handle) || handleFromName(j.name), bio: str(j.bio, 200),
      personality: str(j.personality, 2000), style: str(j.style, 300), examples: str(j.examples, 1000), verified: j.verified === true,
    };
  }

  // Writes one box of a character (empty) or rewrites it in fresh words (filled).
  const CHAR_FIELDS = {
    bio: { label: 'profile bio', spec: 'one or two lines, max 160 characters', max: 200 },
    personality: { label: 'personality and backstory', spec: '3-5 sentences about who they are, what they care about, quirks, flaws and relationships', max: 2000 },
    style: { label: 'writing style', spec: 'one sentence on how they write posts (e.g. "all lowercase, dry jokes, no emoji")', max: 300 },
    examples: { label: 'example squawks', spec: 'three short example posts in their voice, one per line, nothing else', max: 1000 },
    role: { label: 'place in this world', spec: '2-3 sentences, third person, on who they are in this world: their job or standing here, where they fit in, and how this world shapes them, true to who they are', max: 1000 },
  };

  // "Write my own": the player's rough setup for an event, rewritten into full prose about as long
  // as a Surprise me opening, keeping everything they wrote.
  async function enhancePremise(worldId, text, castIds = []) {
    const w = getWorld(worldId), u = w.user;
    const cast = castIds.map((id) => getChar(id, w)).filter(Boolean);
    const out = await raw([
      { role: 'system', content: [
        `You help a player write the setup for an in-person scene they are about to play in "${w.name}", a world in Squawk, a social-network roleplay app. ${w.description || ''}`,
        w.rules?.trim() && `World rules:\n${w.rules.trim()}`,
        `The player is ${u.name} (@${u.handle})${u.bio ? `: ${u.bio}` : ''}.${u.persona ? ` They are playing this character: ${u.persona}` : ''}`,
        cast.length ? `With them in the scene: ${cast.map((c) => `${c.name} (@${c.handle})${c.bio ? `: ${c.bio}` : ''}`).join('; ')}.` : 'They go on their own, though they may meet strangers and locals.',
        `Output only the setup itself: no title, no label, no quotes, no notes.\n\n${HUMAN_RULES}`,
      ].filter(Boolean).join('\n\n') },
      { role: 'user', content: `The player's setup for the scene:\n---\n${text}\n---\n\nRewrite it as vivid, specific prose of 70–140 words (if theirs is already longer, keep its length): where they are, what's going on, the mood, and what they want to happen. Keep every fact, name, action and intention they wrote, and their point of view (if they wrote "I", keep "I"). Add only detail that fits this world and the people in it. Don't play out the scene or decide how it ends: it's the setup, not the story.` },
    ], 0.8);
    const premise = humanize(out).replace(/^\s*\**\s*(setup|scene)\s*\**\s*:\s*/i, '').replace(/^"|"$/g, '').trim();
    if (!premise) throw new Error('The AI returned nothing. Try again.');
    return premise.slice(0, 2000);
  }

  async function characterField(seed, worldHint, key, current = '') {
    const f = CHAR_FIELDS[key];
    if (!f) throw new Error('Nothing to write there.');
    const task = current
      ? `Rephrase the character's ${f.label} below in fresh words. Keep every fact, name and detail and the same meaning, at about the same length (${f.spec}).\n---\n${current}\n---`
      : `Write the character's ${f.label}: ${f.spec}. Stay true to everything the user wrote about them.`;
    const out = await raw([
      { role: 'system', content: `You help write characters for Squawk, a social-network roleplay app where every account is an AI character. Output only the requested text: no label, no quotes, no notes.\n\n${HUMAN_RULES}` },
      { role: 'user', content: `${worldHint ? `The character lives in this world: ${worldHint}\n\n` : ''}${seed ? `What the user has written about the character:\n${seed}\n\n` : ''}${task}` },
    ], current ? 0.8 : 1);
    const text = humanize(out).replace(/^\s*\**\s*(bio|personality(?: (?:and|&) backstory)?|writing style|example squawks|place in this world)\s*\**\s*:\s*/i, '').replace(/^"|"$/g, '').trim();
    if (!text) throw new Error('The AI returned nothing. Try again.');
    return text.slice(0, f.max);
  }

  async function generateWorld(idea) {
    const out = await raw([
      { role: 'system', content: `You invent settings for Squawk, a social-network roleplay app where every account is an AI character. Output ONLY a JSON object.\n\n${HUMAN_RULES}` },
      { role: 'user', content: `${idea ? `What the user has written so far (keep their name, stay true to their description and expand it, fill in what's missing):\n${idea}` : 'The user has written nothing yet: surprise them with something fun and specific.'}\n\nReturn JSON with these keys:\n"name": world name, max 40 chars\n"description": 2-4 sentences about the setting, who lives there and what's going on right now\n"rules": 3-5 short rules the characters must follow, one per line` },
    ], 1);
    const j = parseJson(out);
    return { name: str(j.name, 60), description: str(j.description, 1500), rules: str(j.rules, 1500) };
  }

  async function test(provider) {
    const res = await window.squawk.chat({ provider, messages: [{ role: 'user', content: 'Reply with exactly: Squawk!' }], temperature: 0 });
    if (!res.ok) throw new Error(res.error);
    return stripThink(res.value);
  }

  // For life.js: one JSON-returning AI call, run through the queue.
  // After a nap: a few accounts squawk about the new morning (unless world activity is off).
  function overnight(worldId) {
    const w = getWorld(worldId);
    if (!w || w.interaction.activity === 'off') return;
    for (const c of shuffle(worldActors(w)).slice(0, randInt(2, 4))) {
      enqueue(() => genPost(worldId, c.id, `It's a new morning in ${w.name}${w.startDate ? '' : ` (${worldDate(w)})`}. You might squawk about how your night went, your plans for today, or something left over from yesterday.`));
    }
  }

  const json = (messages, temperature = 1) => raw(messages, temperature).then(parseJson);
  const post = (worldId, actorId, hint) => enqueue(() => genPost(worldId, actorId, hint));

  return {
    json, enqueue, withTyping, post, overnight, characterCard, relationshipBlock, userActivity,
    onUserSquawk, tick, wake, regenerate, test, typingIn,
    replyToDm, startDm, sendDm, watchEvent, describeRelationship, systemPrompt, raw,
    startEvent, addToEvent, actInEvent, endEvent, deleteEvent, inCast, castOf, regenEventTurn, ensureNpcs, react,
    genStory, commentOnStory, generateCharacter, characterField, generateWorld, enhancePremise,
    idle: () => pending === 0,
  };
})();
