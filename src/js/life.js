// The life-sim layer of a world: your stats and traits, fame milestones (viral,
// verified, cancelled, comeback, blocks), general and world achievements,
// activities, choice cards, one-tap relationship actions and the daily
// Squawk Times. The data lives on the world (see newLife() in store.js).

const STATS = [
  { k: 'happiness', label: 'Happiness', color: '#ffd400' },
  { k: 'health', label: 'Health', color: '#00ba7c' },
  { k: 'smarts', label: 'Smarts', color: '#1d9bf0' },
  { k: 'looks', label: 'Looks', color: '#f91880' },
  { k: 'clout', label: 'Clout', color: '#7856ff' },
];

// mult: multipliers on gains (stat keys, 'followers', 'feeling') and on feeling losses ('feelingHit').
// viral: multiplier on the chance a squawk goes viral.
const TRAITS = {
  funny: { label: 'Funny', desc: 'Your jokes land. Fun things make you happier.', prompt: 'funny: their jokes usually land', mult: { happiness: 1.2, feeling: 1.1 } },
  charming: { label: 'Charming', desc: 'People warm to you faster.', prompt: 'charming: people warm to them quickly', mult: { feeling: 1.3 } },
  chaotic: { label: 'Chaotic', desc: 'Unpredictable. More drama, more virality.', prompt: 'chaotic: unpredictable and drawn to drama', mult: { clout: 1.2 }, viral: 1.4 },
  shy: { label: 'Shy', desc: 'Quiet and thoughtful. Learns well, struggles with attention.', prompt: 'shy: quiet and awkward with bold moves', mult: { smarts: 1.15, clout: 0.8 } },
  petty: { label: 'Petty', desc: 'You never forget a slight, and neither do they.', prompt: 'petty: holds grudges and always claps back', mult: { clout: 1.1, feelingHit: 1.25 } },
  smart: { label: 'Smart', desc: 'Learns fast.', prompt: 'smart: sharp and well-read', mult: { smarts: 1.4 } },
  kind: { label: 'Kind', desc: 'People like you more and forgive you more easily.', prompt: 'kind: generous and warm', mult: { feeling: 1.15, feelingHit: 0.8 } },
  dramatic: { label: 'Dramatic', desc: 'Everything is a scene. Big swings.', prompt: 'dramatic: turns everything into a scene', mult: { clout: 1.2, happiness: 0.9 }, viral: 1.3 },
  lucky: { label: 'Lucky', desc: 'Things tend to break your way.', prompt: 'lucky: things tend to break their way', mult: { followers: 1.15 }, viral: 1.6 },
  ambitious: { label: 'Ambitious', desc: 'Chasing fame. Followers come faster, joy slower.', prompt: 'ambitious: hungry for fame and success', mult: { followers: 1.25, clout: 1.15, happiness: 0.85 } },
  athletic: { label: 'Athletic', desc: 'Workouts pay off more.', prompt: 'athletic: fit and sporty', mult: { health: 1.4, looks: 1.1 } },
  mysterious: { label: 'Mysterious', desc: 'Hard to read. People are curious about you.', prompt: 'mysterious: hard to read, people are curious about them', mult: { clout: 1.15, feeling: 1.05 } },
};
const MAX_TRAITS = 2;
const VERIFIED_AT = 2500;
const ROMANTIC = /dating|lover|partner|married|spouse|girlfriend|boyfriend|engaged|crush/i;


const charsAt = (w, test) => worldChars(w).filter((c) => test(bondOf(w, c.id).affinity)).length;

// General achievements, the same in every world. Ones without a test are unlocked by an event.
const ACHIEVEMENTS = [
  { id: 'first_squawk', name: 'Hello, World', desc: 'Post your first squawk.', test: (w) => w.squawks.some((s) => s.authorId === 'user') },
  { id: 'verified', name: 'Verified', desc: `Reach ${VERIFIED_AT.toLocaleString('en')} followers and get the check mark.`, test: (w) => w.fame.verified },
  { id: 'main_character', name: 'Main Character', desc: 'Reach 10,000 followers.', test: (w) => (w.user.followers || 0) >= 10_000 },
  { id: 'celebrity', name: 'Celebrity', desc: 'Reach 100,000 followers.', test: (w) => (w.user.followers || 0) >= 100_000 },
  { id: 'viral', name: 'Gone Viral', desc: 'Have one of your squawks blow up.' },
  { id: 'cancelled', name: 'Cancelled', desc: 'Get cancelled by the timeline.' },
  { id: 'comeback', name: 'The Comeback', desc: 'Win the timeline back after being cancelled.' },
  { id: 'blocked', name: 'Persona Non Grata', desc: 'Get blocked by a character.' },
  { id: 'menace', name: 'Menace', desc: 'Have three characters at -50% or lower at once.', test: (w) => charsAt(w, (a) => a <= -50) >= 3 },
  { id: 'butterfly', name: 'Social Butterfly', desc: 'Have five characters (everyone, in smaller worlds) at +50% or higher.', test: (w) => { const n = worldChars(w).length; return n >= 2 && charsAt(w, (a) => a >= 50) >= Math.min(5, n); } },
  { id: 'lovebird', name: 'Lovebird', desc: 'Be in a romance with someone who adores you (+90% or more).', test: (w) => worldChars(w).some((c) => ROMANTIC.test(relationshipOf(w, c.id)?.name || '') && bondOf(w, c.id).affinity >= 90) },
  { id: 'hopeless', name: 'Hopeless Romantic', desc: 'Get turned down three times.', test: (w) => (w.counters.rejected || 0) >= 3 },
  { id: 'gym_rat', name: 'Gym Rat', desc: 'Hit the gym 10 times.', test: (w) => (w.counters.gym || 0) >= 10 },
  { id: 'party_animal', name: 'Party Animal', desc: 'Go to 10 parties.', test: (w) => (w.counters.party || 0) >= 10 },
  { id: 'big_brain', name: 'Big Brain', desc: 'Get your Smarts to 95%.', test: (w) => w.stats.smarts >= 95 },
  { id: 'peak', name: 'Peak Condition', desc: 'Get your Health to 95%.', test: (w) => w.stats.health >= 95 },
  { id: 'glow_up', name: 'Glow Up', desc: 'Get your Looks to 95%.', test: (w) => w.stats.looks >= 95 },
  { id: 'pure_joy', name: 'Pure Joy', desc: 'Get your Happiness to 95%.', test: (w) => w.stats.happiness >= 95 },
  { id: 'rock_bottom', name: 'Rock Bottom', desc: 'Let your Happiness fall to 5% or less.', test: (w) => w.stats.happiness <= 5 },
  { id: 'adventurer', name: 'Adventurer', desc: 'Complete a quest with someone.', test: (w) => w.events.some((e) => e.quest && e.outcome === 'success') },
  { id: 'storyteller', name: 'Storyteller', desc: 'Finish 10 events.', test: (w) => w.events.filter((e) => e.done).length >= 10 },
  { id: 'decisive', name: 'Decision Maker', desc: 'Make 25 choices on choice cards.', test: (w) => (w.counters.cards || 0) >= 25 },
];

const ACTIVITIES = [
  { k: 'gym', label: 'Hit the gym', desc: 'Health and looks.', focus: 'mostly health and looks; it can also be tiring or embarrassing' },
  { k: 'party', label: 'Go to a party', desc: 'Fun and clout, maybe a hangover.', focus: 'happiness and clout, sometimes health goes down', company: true },
  { k: 'study', label: 'Study', desc: 'Smarts.', focus: 'mostly smarts; it can be boring' },
  { k: 'doctor', label: 'See a doctor', desc: 'Health.', focus: 'mostly health; it may bring bad news' },
  { k: 'work', label: 'Work a shift', desc: 'Earn some money. Can be tiring.', focus: 'earning money; it can be tiring, boring or stressful', earns: true },
  { k: 'meditate', label: 'Meditate', desc: 'Happiness and calm. Eases grief a little.', focus: 'happiness and a little health', eases: 4 },
  // Only while someone in the world is dead. Pick who to mourn, alone or with someone who misses them too.
  { k: 'mourn', label: 'Mourn', desc: 'Remember someone you lost, alone or with someone who misses them too. Eases grief.', focus: 'grief and remembering; it is sad and tender, and it slowly lifts happiness', eases: 10, mourn: true },
  { k: 'date', label: 'Go on a date', desc: 'Pick someone. Feelings can soar or crash.', focus: "happiness and how the date feels about the player", needsChar: true },
  { k: 'stunt', label: 'Try to go viral', desc: 'Pull a stunt. Big clout or big embarrassment.', focus: 'a risky stunt for attention: clout and followers swing big either way', risky: true },
];

// ask: the question in the "how do you do it?" pop-up ({name} is the character's first name).
const REL_ACTIONS = [
  { k: 'compliment', label: 'Compliment', verb: 'gives them a sincere compliment', ask: 'How do you compliment {name}?', example: 'I tell them their last squawk made my whole day' },
  { k: 'hangout', label: 'Hang out', verb: 'spends some time hanging out with them', ask: 'What do you and {name} do together?', example: 'we grab food and people-watch for the afternoon' },
  { k: 'gift', label: 'Give a gift', verb: 'gives them a gift picked out for them', ask: 'What do you give {name}, and how?', example: 'a vintage notebook, wrapped in yesterday\'s newspaper' },
  { k: 'askout', label: 'Ask out', verb: 'asks them out on a date', yesno: true, ask: 'How do you ask {name} out?', example: 'I slip a note under their door asking them to dinner' },
  { k: 'insult', label: 'Insult', verb: 'insults them to their face', ask: 'What do you say to {name}?', example: 'I tell them their opinions sound like a fridge humming' },
  { k: 'feud', label: 'Start a feud', verb: 'publicly picks a fight with them to start a feud', ask: 'How do you start the feud with {name}?', example: 'I quote their squawk and call it the worst take of the year' },
  { k: 'money', label: 'Give money', verb: 'gives them money', money: true, ask: 'How do you give it to {name}, and why?', example: 'I slip it into their jacket pocket for the rent' },
  { k: 'apologize', label: 'Apologize', verb: 'apologizes to them for how things have gone between them', yesno: true, ask: 'What do you say to {name}?', example: 'I admit I was wrong and promise to make it up to them' },
];

const Life = (() => {
  const fresh = []; // achievement names unlocked since the last clearFresh()

  const blocked = (w, id) => Boolean(w.blocked?.[id]);
  const cardsOn = (w) => w.interaction.choiceCards !== false;
  const num = (v, lo, hi) => clamp(Math.round(Number(v)) || 0, lo, hi);
  const str = (v, n) => humanize(typeof v === 'string' ? v : '').slice(0, n);
  const say = (w, msg, kind) => { if (inWorld(w.id)) toast(msg, kind); };

  function mult(w, key) {
    return w.traits.reduce((m, t) => m * (TRAITS[t]?.mult?.[key] ?? 1), 1);
  }

  // ---------- prompt pieces ----------

  function userStateBlock(w) {
    const u = w.user, s = w.stats;
    const traits = w.traits.map((k) => TRAITS[k]).filter(Boolean);
    const lines = [
      `Stats (0-100): ${STATS.map((x) => `${x.label} ${Math.round(s[x.k])}`).join(', ')}.`,
      traits.length && `Traits: ${traits.map((t) => t.prompt).join('; ')}.`,
      `Followers: ${fmtCount(u.followers || 0)}${w.fame.verified ? ', verified on Squawk' : ''}.`,
      `Money: ${fmtCash(w, cashOf(w, 'user'))}.`,
      w.inventory?.length && `Things they bought lately: ${[...new Set(w.inventory.slice(-8).map((x) => x.name))].join(', ')}.`,
      w.wokeAt && Date.now() - w.wokeAt < 30 * 60_000
        ? `It's a new day${w.startDate ? '' : ` (${worldDate(w)})`}: they just woke up from a good sleep.`
        : !w.startDate && `It's ${worldDate(w)}.`,
      s.health < 20 && 'Their health is poor right now.',
      s.happiness < 20 && 'They have been miserable lately.',
      w.fame.cancelled && "They were recently CANCELLED on Squawk: the timeline turned on them and many accounts are wary of them, mocking them or openly critical until they win people back.",
    ];
    return `## About @${u.handle} (the user) right now\n${lines.filter(Boolean).join('\n')}\nLet this colour how people see and treat them, but never quote the numbers.`;
  }

  const lockedWorld = (w) => w.worldAchievements.filter((a) => !w.achievements['w:' + a.id]);

  // Asks the AI to award a world achievement when something clearly earns it.
  function achievementAsk(w, mode) {
    const locked = lockedWorld(w);
    if (!locked.length) return '';
    const list = locked.map((a) => `- ${a.name}: ${a.desc}`).join('\n');
    return mode === 'line'
      ? `\n\nLocked achievements in this world:\n${list}\nOnly if what @${w.user.handle} just did clearly fulfils one of them, add one more final line: ACHIEVEMENT: <its exact name>. Otherwise leave that line out.`
      : `## Locked achievements in this world\n${list}\nSet "achievement" to the exact name of one of these only if this outcome clearly fulfils it; otherwise "".`;
  }

  function personBlock(w, c) {
    const rel = relationshipOf(w, c.id), a = bondOf(w, c.id).affinity;
    return [
      `## ${c.name} (@${c.handle})`,
      c.bio && `Bio: ${c.bio}`,
      c.personality && `Personality & background: ${c.personality}`,
      charRole(w, c.id) && `In this world: ${charRole(w, c.id)}`,
      `Relationship with the player: ${rel ? `${rel.name}${rel.description ? ' - ' + rel.description : ''}` : 'nothing special'}.`,
      `Feelings toward the player: ${fmtAffinity(a)} (${feelingLabel(a)}) on a -100% to +100% scale.${blocked(w, c.id) ? ` ${c.name} has blocked the player on Squawk.` : ''}`,
      `${c.name}'s money: ${fmtCash(w, cashOf(w, c.id))}.`,
    ].filter(Boolean).join('\n');
  }

  function lifeSystem(w, c) {
    const u = w.user;
    return [
      `You run the life simulation of "${w.name}", a world on Squawk, a Twitter-like social network where every other account is a character. ${w.description || ''}`,
      w.rules?.trim() && `World rules:\n${w.rules.trim()}`,
      `The player is ${u.name} (@${u.handle})${u.bio ? ' - ' + u.bio : ''}.${u.persona ? ` They are playing this character: ${u.persona}` : ''} Address the player as "you". Never decide their words or feelings beyond what they chose.`,
      c && personBlock(w, c),
      userStateBlock(w),
      achievementAsk(w, 'json'),
      worldTone(w),
      HUMAN_RULES,
      'Output ONLY a JSON object: no markdown fences, no notes.',
    ].filter(Boolean).join('\n\n');
  }

  // Runs a job in the engine's queue and hands back its result (or error).
  const queued = (job) => new Promise((resolve, reject) =>
    Engine.enqueue(() => job().then(resolve, reject), { onSkip: () => reject(new Error('Cancelled by undo.')) }));

  // ---------- applying effects ----------

  // fx: { effects: {stat: -15..15}, followers, feeling, cash }. Gains are scaled by difficulty and
  // traits, losses by difficulty. Logs the change and checks milestones.
  // people: [{ charId, feeling, status, thought }] for effects on several characters at once.
  // What happens in person, so its story may kill someone (see Society.checkDeaths).
  const IN_PERSON = new Set(['card', 'activity', 'action', 'favor', 'meddle', 'goal', 'place', 'secret']);

  function apply(w, fx = {}, { kind, label, text = '', charId = null, damp = false, status = '', thought = '', free = false, eventId = null, people = null, inPerson = IN_PERSON.has(kind) } = {}) {
    const d = difficultyOf(w);
    const stats = {};
    for (const { k } of STATS) {
      let v = num(fx.effects?.[k], free ? -100 : -15, free ? 100 : 15);
      if (!v) continue;
      v = v > 0 ? v * d.gain * mult(w, k) * (damp ? 0.5 : 1) : v * d.hit;
      v = Math.round(v) || Math.sign(v);
      const before = w.stats[k];
      w.stats[k] = clamp(before + v, 0, 100);
      if (k === 'happiness') capHappiness(w); // grief: never above its cap
      if (w.stats[k] !== before) stats[k] = w.stats[k] - before;
    }
    const f = w.user.followers || 0;
    let fl = num(fx.followers, -1e7, 1e7);
    if (!free) {
      fl = Math.round(fl > 0 ? fl * d.gain * mult(w, 'followers') * (damp ? 0.5 : 1) : fl * d.hit);
      fl = clamp(fl, -Math.round(Math.max(20, f * 0.3)), Math.round(Math.max(60, f * 0.25)));
    }
    w.user.followers = Math.max(0, f + fl);
    const entries = [];
    for (const p of people || (charId ? [{ charId, feeling: fx.feeling, status, thought }] : [])) {
      if (!getChar(p.charId)) continue;
      const b = bondOf(w, p.charId);
      let v = num(p.feeling, -25, 25);
      v = Math.round(v > 0 ? v * d.gain * mult(w, 'feeling') : v * d.hit * mult(w, 'feelingHit'));
      const before = b.affinity;
      b.affinity = clamp(before + v, -100, 100);
      if (p.status) b.status = p.status;
      if (p.thought) b.thought = p.thought;
      b.updatedAt = Date.now();
      entries.push({ charId: p.charId, delta: b.affinity - before, affinity: b.affinity, status: p.status || '', thought: p.thought || '' });
    }
    const followers = w.user.followers - f;
    const cash = fx.cash ? addCash(w, 'user', num(fx.cash, -1e9, 1e9)) : 0;
    w.log.push({ id: uid(), createdAt: Date.now(), kind, label, text, squawkId: null, eventId, as: w.playAs || null, entries, followers, cash, stats, read: false, quiet: true });
    if (w.log.length > 300) w.log.splice(0, w.log.length - 300);
    if (fx.achievement) unlockWorld(w, fx.achievement);
    check(w);
    // The character you play dies when their health runs out (if this world allows death).
    if (stats.health < 0 && w.stats.health <= 0 && w.playAs) Society.kill(w, w.playAs, `Their health gave out${label ? ` (${label})` : ''}.`);
    if (inPerson && text) Society.watchForDeaths(w, text, people ? people.map((p) => p.charId) : [charId]);
    Store.save();
    emit('log', { worldId: w.id });
    return { stats, followers, entries, cash };
  }

  function unlock(w, id, name) {
    if (w.achievements[id]) return;
    w.achievements[id] = Date.now();
    fresh.push(name);
    Store.save();
    say(w, `Achievement unlocked: ${name}`, 'ok');
  }

  function unlockWorld(w, name) {
    const n = String(name || '').replace(/["'*.]/g, '').trim().toLowerCase();
    if (!n || n === 'none') return;
    const a = lockedWorld(w).find((x) => x.name.toLowerCase().replace(/["'*.]/g, '').trim() === n);
    if (a) unlock(w, 'w:' + a.id, a.name);
  }

  // Milestones and achievements that follow from the current numbers.
  function check(w) {
    if (!w.fame.verified && (w.user.followers || 0) >= VERIFIED_AT) {
      w.fame.verified = true;
      say(w, "You're verified! The check mark is yours.", 'ok');
    }
    for (const c of worldChars(w)) {
      const a = bondOf(w, c.id).affinity;
      if (!blocked(w, c.id) && a <= -90) {
        w.blocked[c.id] = Date.now();
        say(w, `${c.name} blocked you.`, 'error');
        unlock(w, 'blocked', 'Persona Non Grata');
      } else if (blocked(w, c.id) && a >= -60) {
        delete w.blocked[c.id];
        say(w, `${c.name} unblocked you.`, 'ok');
      }
    }
    for (const a of ACHIEVEMENTS) if (a.test && !w.achievements[a.id] && a.test(w)) unlock(w, a.id, a.name);
  }

  // ---------- fame ----------

  function rollViral(w, sq) {
    if (sq.authorId !== 'user' || (sq.parentId && Math.random() < 0.5)) return;
    let p = (0.03 + (w.stats.clout / 100) * 0.07) * (1 + ((w.interaction.chaos || 3) - 3) * 0.15);
    for (const t of w.traits) p *= TRAITS[t]?.viral || 1;
    if (Math.random() >= p) return;
    const f = w.user.followers || 0;
    sq.viral = true;
    sq.views += randInt(20_000, 400_000) + f * randInt(5, 20);
    sq.likes += Math.round(sq.views * rand(0.02, 0.06));
    sq.resquawks += Math.round(sq.likes * rand(0.1, 0.3));
    w.counters.viral = (w.counters.viral || 0) + 1;
    const gain = Math.round((randInt(80, 600) + f * rand(0.1, 0.4)) * difficultyOf(w).gain * mult(w, 'followers'));
    const res = apply(w, { effects: { clout: 8, happiness: 5 }, followers: gain }, { kind: 'viral', label: 'Your squawk went viral', text: sq.text, free: true });
    unlock(w, 'viral', 'Gone Viral');
    say(w, `Your squawk went viral! +${fmtCount(res.followers)} followers`, 'ok');
  }

  function cancel(w, trigger) {
    const fm = w.fame;
    const f = w.user.followers || 0;
    fm.cancelled = true;
    fm.cancelledAt = Date.now();
    fm.posStreak = fm.negStreak = 0;
    const res = apply(w, { effects: { clout: -25, happiness: -15 }, followers: -Math.round(f * rand(0.25, 0.45)) }, { kind: 'cancel', label: 'You got cancelled', text: trigger.text, free: true });
    unlock(w, 'cancelled', 'Cancelled');
    say(w, `You've been cancelled.${res.followers ? ` -${fmtCount(-res.followers)} followers` : ''}`, 'error');
    const critic = pick(worldActors(w).filter((a) => !a.npc || Math.random() < 0.5));
    if (critic) Engine.post(w.id, critic.id, `@${w.user.handle} is being cancelled on Squawk right now over this: "${trigger.text}". Squawk about it: pile on, defend them or be smug, true to who you are.`);
  }

  function comeback(w) {
    w.fame.cancelled = false;
    w.fame.posStreak = w.fame.negStreak = 0;
    const res = apply(w, { effects: { clout: 10, happiness: 10 }, followers: Math.round((w.user.followers || 0) * 0.15) + randInt(20, 120) }, { kind: 'comeback', label: 'You made a comeback', free: true });
    unlock(w, 'comeback', 'The Comeback');
    say(w, `Comeback! The timeline is on your side again. +${fmtCount(res.followers)} followers`, 'ok');
  }

  // After characters react to something you did: world achievements, small stat nudges,
  // and the cancelled / comeback arc.
  function afterReaction(w, entries, trigger, achievement) {
    if (achievement) unlockWorld(w, achievement);
    const sum = entries.reduce((n, e) => n + e.delta, 0);
    const priv = trigger.kind === 'dm' || trigger.kind === 'group';
    const pub = trigger.kind !== 'event' && !priv; // only public squawks move clout and fame
    if (!priv) w.stats.clout = clamp(w.stats.clout + clamp(Math.round(sum / 8), -3, 3), 0, 100);
    w.stats.happiness = clamp(w.stats.happiness + clamp(Math.round(sum / 10), -2, 2), 0, happinessMax(w));
    const fm = w.fame;
    if (pub) {
      if (sum <= -5) { fm.negStreak++; fm.posStreak = 0; } else if (sum >= 5) { fm.posStreak++; fm.negStreak = 0; }
      if (!fm.cancelled && entries.length >= 2 && (sum <= -25 || fm.negStreak >= 3)) cancel(w, trigger);
      else if (fm.cancelled && Date.now() - fm.cancelledAt > 60_000 && (sum >= 20 || fm.posStreak >= 3)) comeback(w);
    }
    check(w);
  }

  // ---------- choice cards ----------

  const effectsShape = '{"happiness": 0, "health": 0, "smarts": 0, "looks": 0, "clout": 0}';

  // Called from inside the engine queue. Returns true when a new card was dealt.
  async function makeCard(worldId, reason = '') {
    const w = getWorld(worldId);
    if (!w || !cardsOn(w) || w.pendingCard || !activeProvider()) return false;
    const chars = worldChars(w).filter((c) => !blocked(w, c.id));
    const low = STATS.filter((x) => w.stats[x.k] <= 15).map((x) => x.label);
    const recent = Engine.userActivity(w, 5);
    const j = await Engine.json([
      { role: 'system', content: lifeSystem(w, null) },
      { role: 'user', content: [
        recent && `What the player squawked lately:\n${recent}`,
        chars.length && `People in this world: ${chars.map((c) => `${c.name} (@${c.handle}, feels ${fmtAffinity(bondOf(w, c.id).affinity)} toward the player)`).join(', ')}`,
        low.length && `The player's ${low.join(' and ')} ${low.length > 1 ? 'are' : 'is'} very low, so the situation may come from that.`,
        `Invent a sudden situation in the player's life, like a choice card in a life simulator: a dilemma, opportunity, temptation or bit of drama that fits this world${reason === 'squawk' ? ', maybe sparked by their latest squawk' : ''}. It may involve one of the people above.`,
        `Return JSON:\n{"title": "max 6 words", "situation": "1-3 sentences, second person, present tense", "character": "@handle of the person involved, or empty", "options": [{"label": "a choice, max 8 words", "outcome": "1-2 sentences on what happens if they pick it", "effects": ${effectsShape}, "followers": 0, "feeling": 0, "achievement": ""}]}\nGive 2 to 4 options with genuinely different trade-offs. Effects are integers from -15 to 15, mostly small. followers is usually 0 or small. feeling (-20 to 20) is how the person involved changes their feelings toward the player.`,
      ].filter(Boolean).join('\n\n') },
    ]);
    if (!getWorld(worldId) || w.pendingCard) return false;
    const options = (Array.isArray(j.options) ? j.options : []).slice(0, 4)
      .map((o) => ({ label: str(o?.label, 90), outcome: str(o?.outcome, 500), effects: o?.effects || {}, followers: o?.followers, feeling: o?.feeling, achievement: str(o?.achievement, 80) }))
      .filter((o) => o.label);
    if (options.length < 2) { console.warn('Choice card skipped: the AI gave fewer than two options.'); return false; }
    const id = findByHandle(w, String(j.character || '').replace(/^@/, '').trim());
    w.pendingCard = { id: uid(), title: str(j.title, 70) || 'A choice', situation: str(j.situation, 600), charId: chars.some((c) => c.id === id) ? id : null, options, createdAt: Date.now() };
    Store.save();
    emit('card', { worldId });
    return true;
  }

  function pickCard(w, i) {
    const card = w.pendingCard, o = card?.options[i];
    if (!o) return null;
    w.pendingCard = null;
    w.counters.cards = (w.counters.cards || 0) + 1;
    const res = apply(w, o, { kind: 'card', label: card.title, text: `${o.label}. ${o.outcome}`, charId: card.charId });
    return { card, option: o, res };
  }

  // ---------- activities and relationship actions ----------

  // lostId: who you mourn (Mourn only).
  async function doActivity(worldId, k, charId, lostId = null) {
    const w = getWorld(worldId), a = ACTIVITIES.find((x) => x.k === k), c = charId ? getChar(charId) : null;
    const lost = a.mourn ? getChar(lostId) : null;
    if (a.mourn && (!lost || !isDead(w, lost.id))) throw new Error('There is nobody to mourn.');
    const repeat = Date.now() - (w.activityLog[k] || 0) < 30 * 60_000;
    const what = lost ? `Mourn ${lost.name}${c ? ` with ${c.name}` : ''}` : a.label + (c ? ` with ${c.name}` : '');
    const have = cashOf(w, 'user');
    const money = a.earns ? ` They have ${fmtCash(w, have)} now.` : '';
    const cashKey = a.earns ? ', "cash": what they earn for the shift, a positive number that fits the pay in this world' : '';
    const j = await Engine.json([
      { role: 'system', content: lifeSystem(w, c) },
      { role: 'user', content: `The player chooses this activity: ${lost ? `mourning ${lost.name} (@${lost.handle}), who died: ${w.dead[lost.id].cause}${c ? ` They mourn together with ${c.name} (@${c.handle}), who misses ${lost.name} too.` : ' They mourn alone.'}` : `${a.label}${c ? ` with ${c.name} (@${c.handle})` : ''}.`} It affects ${a.focus}.${money}${repeat ? ' They did this very recently too, so it feels less fresh.' : ''}\n\nWrite what happens and how it affects them. Money here is called ${currencyName(w)}. Return JSON:\n{"story": "2-4 sentences, second person, present tense, specific to this world${c ? ` and to ${c.name}` : ''}", "effects": ${effectsShape}, "followers": 0${cashKey}${c ? `, "feeling": 0, "status": "${c.name}'s new Squawk status, max 8 words", "thought": "${c.name}'s private thought about the player, max 20 words, first person"` : ''}, "achievement": ""}\nEffects are integers from -15 to 15${a.risky ? '; this is a gamble, so they swing big either way' : ', mostly between -5 and 8'}. followers is usually 0 or small${a.risky ? ' (it can be large, positive or negative, for this stunt)' : ''}.${c ? ` feeling (-20 to 20) is how ${c.name}'s feelings toward the player change.` : ''}` },
    ]);
    w.activityLog[k] = Date.now();
    w.counters[k] = (w.counters[k] || 0) + 1;
    const story = str(j.story, 900);
    j.cash = a.earns ? Math.max(1, num(j.cash, 0, 1e9)) : 0;
    // Grief eases first, so the happiness this brings can go past the old cap. Mourning with someone
    // who misses them too helps most; doing it again right away, less.
    const pts = Math.round((a.eases + (lost && c ? 5 : 0)) * (repeat ? 0.5 : 1));
    const eased = a.eases ? easeGrief(w, pts, lost?.id) : [];
    const theirs = lost && c ? easeGrief(w, pts, lost.id, c.id)[0] : null; // it helps them as much as you
    if (lost && c) Society.remember(w, c.id, `${w.user.name} mourned ${lost.name} together with them`, 'event');
    const res = apply(w, j, { kind: 'activity', label: what, text: story, charId: c?.id, damp: repeat, status: str(j.status, 70), thought: str(j.thought, 220), inPerson: !lost }); // a story about a death isn't a new one
    const note = [...eased.map((e) => e.to >= 100 ? `You've made peace with losing ${getChar(e.charId)?.name}.` : `Your grief for ${getChar(e.charId)?.name} eases: your happiness can go up to ${e.to}% now (was ${e.from}%).`),
      theirs && (theirs.to >= 100 ? `${c.name} has made peace with it too.` : `${c.name}'s grief eases too: their happiness can go up to ${theirs.to}% now (was ${theirs.from}%).`)].filter(Boolean).join(' ');
    return { title: what, story, res, note };
  }

  // how: the player's own words for how they do it (optional).
  async function doRelAction(worldId, k, charId, how = '', amount = 0) {
    const w = getWorld(worldId), act = REL_ACTIONS.find((x) => x.k === k), c = getChar(charId);
    const said = String(how).trim().slice(0, 500);
    amount = act.money ? clamp(Math.round(amount) || 0, 1, cashOf(w, 'user')) : 0;
    if (act.money && !amount) throw new Error(`You don't have any ${currencyName(w)} to give.`);
    const j = await Engine.json([
      { role: 'system', content: lifeSystem(w, c) },
      { role: 'user', content: `In person, the player ${act.verb}${amount ? ` (${fmtCash(w, amount)})` : ''}: to ${c.name}.${said ? ` How they do it, in their own words: "${said}". Follow that closely and react to exactly that.` : ''}${blocked(w, c.id) ? ` (${c.name} has blocked the player on Squawk.)` : ''} Decide how ${c.name} reacts, true to their personality, the relationship and their current feelings.\n\nReturn JSON:\n{"story": "1-3 sentences, second person, present tense, with ${c.name} reacting in character (they may speak)", ${act.yesno ? `"accepted": true or false (does ${c.name} say yes / accept it?), ` : ''}"feeling": 0, "effects": ${effectsShape}, "followers": 0, "status": "${c.name}'s new Squawk status, max 8 words", "thought": "${c.name}'s private thought about the player, max 20 words, first person", "achievement": ""}\nfeeling is an integer from -25 to 25: how ${c.name}'s feelings toward the player change. Effects are integers from -10 to 10 for the player, mostly small; followers is usually 0.` },
    ]);
    const accepted = j.accepted === true || j.accepted === 'true';
    const story = str(j.story, 900);
    w.counters[k] = (w.counters[k] || 0) + 1;
    let note = '';
    if (k === 'askout') {
      if (accepted) { setRelationship(w, meId(w), c.id, { name: 'Dating', description: `They are dating the user: affectionate, flirty and invested in the relationship.` }); note = `You and ${c.name} are now dating.`; }
      else { w.counters.rejected = (w.counters.rejected || 0) + 1; note = `${c.name} turned you down.`; }
    }
    if (k === 'feud') { setRelationship(w, meId(w), c.id, RELATIONSHIPS.find((r) => r.name === 'Rivals')); note = `You and ${c.name} are now rivals.`; }
    if (amount) { j.cash = -amount; addCash(w, c.id, amount); Society.remember(w, c.id, `${w.user.name} gave them ${fmtCash(w, amount)}`, 'money'); }
    const res = apply(w, j, { kind: 'action', label: `${act.label}: ${c.name}`, text: story, charId: c.id, status: str(j.status, 70), thought: str(j.thought, 220) });
    if (k === 'apologize' && accepted && blocked(w, c.id)) {
      const b = bondOf(w, c.id);
      b.affinity = Math.max(b.affinity, -55); // accepting an apology lifts the block
      if (res.entries[0]) res.entries[0].affinity = b.affinity;
      check(w);
      Store.save();
    }
    return { title: `${act.label}: ${c.name}`, story, note, res };
  }

  // Sleep until tomorrow: the world moves one day on, you're rested and activities feel fresh.
  function nap(w) {
    w.naps = (w.naps || 0) + 1;
    w.napTimes.push(Date.now());
    w.wokeAt = Date.now();
    w.activityLog = {};
    w.counters.naps = (w.counters.naps || 0) + 1;
    const day = worldDay(w);
    const story = pick([
      'You crawl into bed, sleep like a log and wake up to sunlight and a buzzing phone.',
      'You nap, the nap turns into a full night, and you wake up to a brand new day.',
      'You sleep through the night without a single dream and wake up feeling human again.',
      'You doze off mid-scroll and wake up the next morning with your phone on your face.',
    ]);
    const res = apply(w, { effects: { health: 5, happiness: 3 } }, { kind: 'nap', label: `You slept until day ${day}`, text: story });
    return { title: `Good morning! Day ${day}`, story, res, note: `It's ${worldDate(w)}. Your activities feel fresh again.` };
  }

  // ---------- world achievements ----------

  async function makeWorldAchievements(worldId, { replace = false } = {}) {
    const w = getWorld(worldId);
    const chars = worldChars(w);
    const j = await Engine.json([
      { role: 'system', content: `You design achievements for a life simulation set in "${w.name}", a world on Squawk, a Twitter-like social network. ${w.description || ''}\n${w.rules?.trim() ? 'World rules:\n' + w.rules.trim() : ''}\n\n${HUMAN_RULES}\n\nOutput ONLY a JSON object.` },
      { role: 'user', content: `${chars.length ? `Characters: ${chars.map((c) => `${c.name} (@${c.handle})${c.bio ? ': ' + c.bio : ''}`).join('; ')}\n\n` : ''}Invent 6 achievements that only make sense in this world, tied to its characters, places and rules. The player earns them through what they squawk, in-person events, relationships and life choices. Mix easy, medium and hard ones.${replace && w.worldAchievements.length ? `\nDon't reuse these: ${w.worldAchievements.map((a) => a.name).join(', ')}.` : ''}\n\nReturn JSON: {"achievements": [{"name": "fun name, max 4 words", "desc": "what to do, max 14 words"}]}` },
    ]);
    if (!getWorld(worldId)) return;
    const keep = replace ? w.worldAchievements.filter((a) => w.achievements['w:' + a.id]) : w.worldAchievements;
    const names = new Set(keep.map((a) => a.name.toLowerCase()));
    const add = (Array.isArray(j.achievements) ? j.achievements : [])
      .map((a) => ({ id: uid(), name: str(a?.name, 40), desc: str(a?.desc, 140) }))
      .filter((a) => a.name && !names.has(a.name.toLowerCase()) && names.add(a.name.toLowerCase()))
      .slice(0, 6);
    if (!add.length) throw new Error("The AI didn't come up with any achievements. Try again.");
    w.worldAchievements = [...keep, ...add];
    Store.save();
    emit('stats', { worldId });
  }

  // ---------- the Squawk Times ----------

  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

  async function makeNews(worldId, { force = false } = {}) {
    const w = getWorld(worldId);
    const since = w.lastNewsAt || 0;
    const sqs = w.squawks.filter((s) => s.createdAt > since).slice(-30);
    const logs = w.log.filter((l) => l.createdAt > since).slice(-15);
    if (!force && sqs.length + logs.length < 5) return null;
    const line = (s) => { const a = author(w, s.authorId); return `- ${a.name} (@${a.handle})${s.parentId ? ' replied' : ''}: ${s.text}${s.viral ? ' [went viral]' : ''}`; };
    const evs = w.events.filter((e) => e.done && e.createdAt > since).slice(-5).map((e) => `- ${e.summary}`);
    const happenings = logs.filter((l) => l.label).map((l) => `- ${l.label}${l.text ? ': ' + l.text.slice(0, 200) : ''}`);
    const achs = [...ACHIEVEMENTS, ...w.worldAchievements.map((a) => ({ ...a, id: 'w:' + a.id }))].filter((a) => (w.achievements[a.id] || 0) > since).map((a) => a.name);
    const j = await Engine.json([
      { role: 'system', content: `You write "The Squawk Times", the daily tabloid newspaper of ${w.name}. ${w.description || ''}\n${w.rules?.trim() ? 'World rules:\n' + w.rules.trim() + '\n' : ''}\n${userStateBlock(w)}\n\n${worldTone(w)}\n\n${HUMAN_RULES}\n\nOutput ONLY a JSON object.` },
      { role: 'user', content: [
        sqs.length ? `Squawks since the last edition:\n${sqs.map(line).join('\n')}` : 'Squawk has been quiet.',
        evs.length && `Things that happened in person:\n${evs.join('\n')}`,
        happenings.length && `Things in ${w.user.name}'s life:\n${happenings.join('\n')}`,
        achs.length && `${w.user.name} unlocked: ${achs.join(', ')}`,
        w.fame.cancelled && `${w.user.name} is currently cancelled.`,
        `Write today's edition about what actually happened above, covering ${w.user.name} (@${w.user.handle}) and the other accounts. Return JSON: {"headline": "front-page headline, max 10 words", "stories": [{"title": "max 10 words", "body": "1-3 sentences in a newspaper voice"}]} with 3 to 5 stories.`,
      ].filter(Boolean).join('\n\n') },
    ]);
    if (!getWorld(worldId)) return null;
    const stories = (Array.isArray(j.stories) ? j.stories : []).slice(0, 5).map((s) => ({ title: str(s?.title, 90), body: str(s?.body, 500) })).filter((s) => s.title || s.body);
    if (!stories.length) throw new Error("The AI didn't write any stories for the paper. Try again.");
    const ed = { id: uid(), createdAt: Date.now(), date: worldDate(w), headline: str(j.headline, 120) || stories[0].title, stories };
    w.news.push(ed);
    if (w.news.length > 30) w.news.splice(0, w.news.length - 30);
    w.lastNewsAt = ed.createdAt;
    Store.save();
    return ed;
  }

  // ---------- entering a world ----------

  function onEnter(w) {
    if (!w.traitsAsked && !w.traits.length) return openTraits(w.id, { entering: true });
    afterEnter(w.id);
  }

  function afterEnter(worldId) {
    const w = getWorld(worldId);
    if (!w) return;
    Society.onEnter(w);
    if (!activeProvider()) return;
    if (!w.worldAchievements.length && worldChars(w).length) queued(() => makeWorldAchievements(worldId)).catch((e) => console.warn('World achievements:', e.message));
    if (!sameDay(w.lastNewsAt || 0, Date.now())) {
      queued(() => makeNews(worldId)).then((ed) => { if (ed && inWorld(worldId)) showNews(ed, true); }).catch((e) => console.warn('Squawk Times:', e.message));
    }
    if (w.pendingCard && !$('#modal-root').firstChild) openCard();
  }

  return {
    STATS, FX_SHAPE: effectsShape, blocked, cardsOn, userStateBlock, personBlock, lifeSystem, achievementAsk, apply, check, unlock, rollViral, afterReaction,
    makeCard, pickCard, doActivity, doRelAction, nap, makeWorldAchievements, makeNews, onEnter, afterEnter, queued,
    clearFresh: () => fresh.splice(0), fresh: () => [...fresh],
  };
})();

// ================= UI =================

const signed = (n) => `${n > 0 ? '+' : ''}${n}`;

function fxHTML(w, res, extra = []) {
  const chips = [];
  for (const x of STATS) if (res.stats[x.k]) chips.push(`<span class="fx ${res.stats[x.k] > 0 ? 'pos' : 'neg'}" style="--c:${x.color}">${signed(res.stats[x.k])} ${x.label}</span>`);
  if (res.followers) chips.push(`<span class="fx ${res.followers > 0 ? 'pos' : 'neg'}">${res.followers > 0 ? '+' : '-'}${fmtCount(Math.abs(res.followers))} followers</span>`);
  if (res.cash) chips.push(`<span class="fx cash ${res.cash > 0 ? 'pos' : 'neg'}">${res.cash > 0 ? '+' : '-'}${esc(fmtCash(w, Math.abs(res.cash)))}</span>`);
  for (const e of res.entries) if (e.delta) chips.push(`<span class="fx ${e.delta > 0 ? 'pos' : 'neg'}">${esc(getChar(e.charId)?.name || '?')} ${signed(e.delta)}%</span>`);
  for (const n of extra) chips.push(`<span class="fx ach">${I.trophy}${esc(n)}</span>`);
  return chips.length ? `<div class="fx-row">${chips.join('')}</div>` : '<p class="muted">Nothing much changed.</p>';
}

// Someone's stats (yours by default), with the cap grief puts on their happiness.
function statBarsHTML(w, compact = false, id = meId(w)) {
  const stats = statsOf(w, id), you = id === meId(w), grief = griefOf(w, id), lost = grief && getChar(grief.charId, w);
  return `<div class="stats ${compact ? 'compact' : ''}">${STATS.map((x) => {
    const v = Math.round(stats[x.k] ?? 0), cap = x.k === 'happiness' && grief ? grief.cap : null;
    return `<div class="stat"><span class="stat-l">${x.label}</span><div class="stat-track">${cap != null ? `<s class="stat-cap" style="left:${cap}%"></s>` : ''}<i style="width:${v}%;background:${x.color}"></i></div><b>${v}%</b></div>`;
  }).join('')}${lost && (!compact || !you) ? `<small class="grief-note">${I.candle}<span>Grieving ${esc(lost.name)}: ${you ? 'your' : 'their'} happiness can't go above ${grief.cap}% while ${esc(lost.name.split(' ')[0])} is gone.</span></small>` : ''}</div>`;
}

function traitChipsHTML(w) {
  return w.traits.length ? `<div class="trait-chips">${w.traits.map((k) => TRAITS[k] ? `<span class="trait" title="${esc(TRAITS[k].desc)}">${esc(TRAITS[k].label)}</span>` : '').join('')}</div>` : '';
}

// Shown on your own profile.
function profileLifeHTML(w) {
  return `<div class="profile-life" data-act="nav" data-view="life">${traitChipsHTML(w)}${statBarsHTML(w, true)}</div>`;
}

// Shown on a character's profile: their own stats (they become yours while you play them).
function charStatsHTML(w, id) {
  return `<div class="profile-life char-stats"><small class="muted">Stats</small>${statBarsHTML(w, true, id)}</div>`;
}

// Shown at the top of Home when a choice card is waiting.
function lifeBannerHTML(w) {
  const c = w.pendingCard;
  return c ? `<button class="life-banner" data-act="card-open">${I.cards}<span><b>${esc(c.title)}</b><small>Something's happening. Tap to decide.</small></span></button>` : '';
}

function lifeHTML(w, tab) {
  const tabs = [['you', 'You'], ['activities', 'Activities'], ['places', 'Places'], ['people', 'People'], ['achievements', 'Achievements'], ['news', 'News']];
  const bar = `<div class="tabs life-tabs">${tabs.map(([k, l]) => `<button class="tab ${tab === k ? 'on' : ''}" data-act="ltab" data-tab="${k}"><span>${l}</span></button>`).join('')}</div>`;
  const body = tab === 'activities' ? activitiesHTML(w) : tab === 'places' ? placesHTML(w) : tab === 'people' ? peopleHTML(w) : tab === 'achievements' ? achievementsHTML(w) : tab === 'news' ? newsListHTML(w) : youHTML(w);
  return bar + `<div class="life">${body}</div>`;
}

function youHTML(w) {
  const u = author(w, 'user');
  const blockedBy = worldChars(w).filter((c) => Life.blocked(w, c.id));
  const fame = [
    w.fame.verified ? `<span class="pill">Verified</span>` : `<span class="muted">${fmtCount(Math.max(0, VERIFIED_AT - (u.followers || 0)))} followers to go until you're verified</span>`,
    w.fame.cancelled && `<span class="pill bad">Cancelled</span>`,
    w.counters.viral && `<span class="pill">${w.counters.viral} viral squawk${w.counters.viral === 1 ? '' : 's'}</span>`,
  ].filter(Boolean).join(' ');
  return `
    ${lifeBannerHTML(w)}
    <section class="life-card">
      <div class="life-me">${avatarHTML(u, 56)}<div><div>${nameHTML(u)}</div><span class="muted">@${esc(u.handle)} · ${fmtCount(u.followers || 0)} followers</span></div>
        <span class="grow"></span><span class="life-day">Day ${worldDay(w)} · ${esc(dateOnly(Date.now()))}</span></div>
      <div class="fame">${fame}</div>
      <p class="cash-line">${I.cash}<span>${esc(fmtCash(w, cashOf(w, 'user')))}</span></p>
      ${statBarsHTML(w)}
    </section>
    ${favorsSectionHTML(w)}
    <section class="life-card">
      <div class="sec-head"><h3>Traits</h3><button class="btn ghost sm" data-act="traits-open">${I.edit}<span>Change</span></button></div>
      ${w.traits.length ? w.traits.map((k) => TRAITS[k] ? `<p class="trait-line"><span class="trait">${esc(TRAITS[k].label)}</span><span class="muted">${esc(TRAITS[k].desc)}</span></p>` : '').join('') : '<p class="muted">No traits yet. Pick up to two: they change how people react to you and what each activity gives you.</p>'}
    </section>
    ${blockedBy.length ? `<section class="life-card"><h3>Blocked you</h3><p class="muted">They won't reply to you, message you or meet you until their feelings recover to -60% or better. Try apologizing on their profile.</p>${blockedBy.map((c) => charRow(w, c)).join('')}</section>` : ''}
    ${Life.cardsOn(w) ? `<section class="life-card"><h3>Shake things up</h3><p class="muted">Get a choice card: a situation in your life with a few ways to handle it.</p><button class="btn ghost sm" data-act="card-new" ${w.pendingCard ? 'disabled' : ''}>${I.cards}<span>Something happens…</span></button></section>` : ''}`;
}

function activitiesHTML(w) {
  const busy = S.lifeBusy;
  return `<p class="muted pad-x">Spend your time. Each one changes your stats; doing the same thing again within 30 minutes gives less. A nap resets that.</p>
    <div class="act-grid">
      <button class="act-card nap-card" data-act="life-nap" ${busy ? 'disabled' : ''}>
        <b>${I.moon}Take a nap</b><small>Sleep until tomorrow (day ${worldDay(w) + 1}). Rested, and everything feels fresh.</small>
      </button>${ACTIVITIES.filter((a) => !a.mourn || lostIn(w).length).map((a) => `
      <button class="act-card ${busy === a.k ? 'loading' : ''}" data-act="life-do" data-k="${a.k}" ${busy ? 'disabled' : ''}>
        <b>${a.earns ? I.cash : ''}${esc(a.label)}</b><small>${esc(a.desc)}${a.earns ? ` You have ${esc(fmtCash(w, cashOf(w, 'user')))}.` : ''}</small>
      </button>`).join('')}</div>`;
}

function achCardHTML(name, desc, at) {
  return `<div class="ach ${at ? 'on' : ''}">${I.trophy}<div><b>${esc(name)}</b><small>${esc(desc)}</small>${at ? `<small class="ach-at">Unlocked ${esc(agoWords(at))}</small>` : ''}</div></div>`;
}

function achievementsHTML(w) {
  const gen = ACHIEVEMENTS.map((a) => achCardHTML(a.name, a.desc, w.achievements[a.id]));
  const wld = w.worldAchievements.map((a) => achCardHTML(a.name, a.desc, w.achievements['w:' + a.id]));
  const got = (list) => list.filter((h) => h.includes('ach on')).length;
  const making = S.achBusy === w.id;
  return `
    <h3 class="list-title">${esc(w.name)} achievements <span class="muted">${got(wld)} / ${wld.length}</span></h3>
    ${wld.length ? `<div class="ach-grid">${wld.join('')}</div>` : `<p class="muted pad-x">${making ? 'Coming up with achievements for this world…' : 'This world has no achievements of its own yet.'}</p>`}
    <div class="pad-x"><button class="btn ghost sm ${making ? 'loading' : ''}" data-act="ach-new" ${making ? 'disabled' : ''}>${I.sparkle}<span>${wld.length ? 'New world achievements' : 'Make world achievements'}</span></button>
    ${wld.length ? '<small class="muted">Replaces the ones you haven\'t unlocked.</small>' : ''}</div>
    <h3 class="list-title">General achievements <span class="muted">${got(gen)} / ${gen.length}</span></h3>
    <div class="ach-grid">${gen.join('')}</div>`;
}

function newsListHTML(w) {
  const making = S.newsBusy === w.id;
  return `<div class="pad-x news-top"><p class="muted">A new edition prints once a day when you open the world, if enough happened.</p>
      <button class="btn ghost sm ${making ? 'loading' : ''}" data-act="news-now" ${making ? 'disabled' : ''}>${I.news}<span>Print today's edition</span></button></div>
    ${w.news.length ? [...w.news].reverse().map((ed) => `
      <button class="news-row" data-act="news-open" data-id="${ed.id}"><span class="muted">${esc(fullDate(ed.createdAt))}</span><b>${esc(ed.headline)}</b><small class="muted">${ed.stories.length} stories</small></button>`).join('')
      : '<div class="empty-state"><h3>No editions yet</h3><p>Squawk, meet people and live your life. The paper writes about it.</p></div>'}`;
}

function newsPaperHTML(w, ed) {
  const [lead, ...rest] = ed.stories;
  return `
    <div class="paper">
      <div class="paper-mast"><span>${esc(w.name)}</span><h1>The Squawk Times</h1><span>${esc(ed.date || new Date(ed.createdAt).toDateString())}</span></div>
      <h2 class="paper-head">${esc(ed.headline)}</h2>
      ${lead ? `<article class="paper-lead"><h3>${esc(lead.title)}</h3><p>${esc(lead.body)}</p></article>` : ''}
      <div class="paper-cols">${rest.map((s) => `<article><h4>${esc(s.title)}</h4><p>${esc(s.body)}</p></article>`).join('')}</div>
    </div>`;
}

function showNews(ed, auto = false) {
  const w = curWorld();
  if (!w) return;
  if (auto && $('#modal-root').firstChild) return toast("Today's Squawk Times is out. Find it in Life → News.");
  openModal(`<div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><span class="grow"></span></div><div class="modal-body">${newsPaperHTML(w, ed)}</div>`, { wide: true });
}

// ---------- result / loading modals ----------

function lifeLoading(text) {
  openModal(`<div class="modal-body life-wait" id="life-wait"><span class="spin"></span><p>${esc(text)}</p></div>`);
}

function lifeResult(title, story, res, note = '') {
  const w = curWorld();
  const achs = Life.clearFresh();
  const html = `
    <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>${esc(title)}</h2></div>
    <div class="modal-body life-result">
      ${story ? `<p class="life-story">${esc(story)}</p>` : ''}
      ${note ? `<p class="life-note">${esc(note)}</p>` : ''}
      ${fxHTML(w, res, achs)}
    </div>
    <div class="modal-foot"><span class="grow"></span><button class="btn primary" data-act="modal-close">Continue</button></div>`;
  if ($('#life-wait')) openModal(html);
  else toast(`${title}: done. Details are in your Log.`);
}

// Runs an AI life action with a loading sheet, then shows what happened.
async function runLife(text, job, after) {
  const w = curWorld();
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  userActed(w);
  Undo.mark(w, 'your last action');
  Life.clearFresh();
  lifeLoading(text);
  try {
    const out = await Life.queued(job);
    lifeResult(out.title, out.story, out.res, out.note);
    after?.(out);
  } catch (err) {
    if ($('#life-wait')) closeModal();
    toast(err.message, 'error');
  } finally {
    S.lifeBusy = null;
    refreshWorld();
  }
}

// After living a bit, life may throw a choice card at you.
function maybeCardAfter(w) {
  const low = STATS.some((x) => w.stats[x.k] <= 15);
  if (Life.cardsOn(w) && !w.pendingCard && Math.random() < (low ? 0.3 : 0.12)) Engine.enqueue(() => Life.makeCard(w.id, 'activity'));
}

// ---------- actions ----------

ACTIONS['ltab'] = (el) => { S.route.ltab = el.dataset.tab; refreshWorld(); };

// The characters of this world who are dead (not the one you play).
const lostIn = (w) => allChars(w).filter((c) => isDead(w, c.id));

// Mourn: who you mourn (if more than one is gone), then alone or with someone who misses them too.
function mournPick(w, el) {
  const lost = lostIn(w);
  const lostId = el.dataset.lost || (lost.length === 1 ? lost[0].id : null);
  const grief = (id) => griefsOf(w).find((g) => g.charId === id);
  if (!lostId) {
    return openModal(`<div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>Mourn who?</h2></div>
      <div class="modal-body"><div class="play-grid">${lost.map((c) => `<button class="play-card" data-act="life-do" data-k="mourn" data-lost="${c.id}">${avatarHTML(c, 44)}<span><b>${esc(c.name)}</b><small>${grief(c.id) ? `Your happiness: at most ${grief(c.id).cap}%` : esc(w.dead[c.id].cause)}</small></span></button>`).join('')}</div></div>`);
  }
  const c = getChar(lostId);
  const missed = worldChars(w).filter((x) => !Life.blocked(w, x.id))
    .map((x) => ({ x, r: Society.relOf(w, x.id, lostId) })).filter(({ r }) => r && r.score >= 10).sort((p, q) => q.r.score - p.r.score);
  openModal(`<div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>Mourn ${esc(c.name)}</h2></div>
    <div class="modal-body">
      <p class="muted">${grief(lostId) ? `Losing them caps your happiness at ${grief(lostId).cap}%. Mourning eases it, most of all with someone who misses them too.` : 'Remember them, alone or with someone who misses them too.'}</p>
      <div class="play-grid">
        <button class="play-card" data-act="life-do" data-k="mourn" data-lost="${lostId}" data-with="">${I.candle}<span><b>Alone</b><small>A quiet moment to remember them</small></span></button>
        ${missed.map(({ x, r }) => `<button class="play-card" data-act="life-do" data-k="mourn" data-lost="${lostId}" data-with="${x.id}">${avatarHTML(x, 44)}<span><b>With ${esc(x.name)}</b><small>${esc(relLabel(r.kind) || 'Close')} · ${r.score > 0 ? '+' : ''}${r.score}${griefsOf(w, x.id).some((g) => g.charId === lostId) ? ' · grieving too' : ''}</small></span></button>`).join('')}
      </div>
      ${missed.length ? '' : `<p class="muted">Nobody else here was close to ${esc(c.name)}.</p>`}
    </div>`);
}

ACTIONS['life-do'] = (el) => {
  const w = curWorld(), a = ACTIVITIES.find((x) => x.k === el.dataset.k);
  if (!a) return;
  if (a.mourn) {
    if (!lostIn(w).length) return toast('There is nobody to mourn.');
    if (!el.dataset.lost || el.dataset.with === undefined) return mournPick(w, el);
    const lost = getChar(el.dataset.lost), withId = el.dataset.with || null;
    S.lifeBusy = a.k;
    return runLife(`Mourning ${lost.name}…`, () => Life.doActivity(w.id, a.k, withId, lost.id));
  }
  const chars = worldChars(w).filter((c) => !Life.blocked(w, c.id));
  let charId = el.dataset.char || null;
  if (a.needsChar && !charId) {
    if (!chars.length) return toast('There is nobody here to take on a date.');
    return openModal(`<div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>${esc(a.label)} with…</h2></div>
      <div class="modal-body"><div class="play-grid">${chars.map((c) => `<button class="play-card" data-act="life-do" data-k="${a.k}" data-char="${c.id}">${avatarHTML(c, 44)}<span><b>${esc(c.name)}</b><small>${fmtAffinity(bondOf(w, c.id).affinity)} · ${esc(feelingLabel(bondOf(w, c.id).affinity))}</small></span></button>`).join('')}</div></div>`);
  }
  if (!charId && a.company && chars.length && Math.random() < 0.5) charId = pick(chars).id;
  S.lifeBusy = a.k;
  const who = charId ? getChar(charId)?.name : '';
  runLife(`${a.label}${who ? ` with ${who}` : ''}…`, () => Life.doActivity(w.id, a.k, charId), () => maybeCardAfter(w));
};

// Skip to the next day. Characters squawk about the new morning and the next paper comes out.
ACTIONS['life-nap'] = () => {
  const w = curWorld();
  if (S.lifeBusy) return;
  userActed(w);
  Undo.mark(w, 'your nap');
  const out = Life.nap(w);
  lifeLoading('');
  lifeResult(out.title, out.story, out.res, out.note);
  refreshWorld();
  Society.afterNap(w);
  if (!activeProvider()) return;
  Engine.overnight(w.id);
  Life.queued(() => Life.makeNews(w.id, { force: true }))
    .then((ed) => { if (ed && inWorld(w.id)) showNews(ed, true); })
    .catch((e) => { if (!/undo/i.test(e.message)) toast(`The Squawk Times: ${e.message}`, 'error'); });
};

// First ask how you do it; then the character reacts to exactly that.
ACTIONS['rel-act'] = (el) => {
  const c = getChar(el.dataset.id), act = REL_ACTIONS.find((x) => x.k === el.dataset.k);
  if (!c || !act) return;
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  const w = curWorld();
  if (act.money && cashOf(w, 'user') < 1) return toast(`You don't have any ${currencyName(w)} to give.`, 'error');
  S.relHow = { k: act.k, id: c.id };
  const first = esc(c.name.split(' ')[0]);
  openModal(`
    <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>${esc(act.label)}: ${esc(c.name)}</h2></div>
    <div class="modal-body">
      ${act.money ? `<label class="field"><span>How much? You have ${esc(fmtCash(w, cashOf(w, 'user')))}.</span><input id="rel-amount" type="number" min="1" max="${cashOf(w, 'user')}" value="${Math.min(cashOf(w, 'user'), 20)}"></label>` : ''}
      <label class="field"><span>${act.ask.replace('{name}', first)}</span>
        <textarea id="rel-how" rows="3" maxlength="500" placeholder="e.g. ${esc(act.example)}"></textarea>
        <small>Leave it empty to let the AI decide.</small></label>
    </div>
    <div class="modal-foot"><span class="grow"></span><button class="btn ghost sm" data-act="modal-close">Cancel</button><button class="btn primary sm" data-act="rel-go">${esc(act.label)}</button></div>`, { onClose: () => { S.relHowOpen = false; } });
  S.relHowOpen = true;
  setTimeout(() => $('#rel-how')?.focus(), 0);
};

ACTIONS['rel-go'] = () => {
  const w = curWorld(), r = S.relHow, act = REL_ACTIONS.find((x) => x.k === r?.k), c = r && getChar(r.id);
  if (!act || !c) return closeModal();
  const how = $('#rel-how')?.value.trim() || '';
  const amount = Math.round(Number($('#rel-amount')?.value) || 0);
  if (act.money && (amount < 1 || amount > cashOf(w, 'user'))) return toast(`Pick an amount from 1 to ${cashOf(w, 'user')}.`, 'error');
  runLife(`${act.label}: ${c.name}…`, () => Life.doRelAction(w.id, act.k, c.id, how, amount));
};

// Choice cards
function openCard() {
  const w = curWorld(), card = w?.pendingCard;
  if (!card) return;
  const c = card.charId && getChar(card.charId);
  openModal(`
    <div class="modal-head"><button class="icon-btn" data-act="modal-close" title="Decide later">${I.x}</button><h2>${esc(card.title)}</h2></div>
    <div class="modal-body life-cardm">
      ${c ? `<div class="card-who">${avatarHTML(c, 36)}<b>${esc(c.name)}</b><span class="muted">@${esc(c.handle)}</span></div>` : ''}
      <p class="life-story">${esc(card.situation)}</p>
      <div class="card-opts">${card.options.map((o, i) => `<button class="card-opt" data-act="card-pick" data-i="${i}">${esc(o.label)}</button>`).join('')}</div>
      <div class="card-foot"><button class="link-btn" data-act="modal-close">Decide later</button><button class="link-btn muted" data-act="card-ignore">Ignore it</button></div>
    </div>`);
}

ACTIONS['card-open'] = () => openCard();
ACTIONS['card-pick'] = (el) => {
  const w = curWorld();
  userActed(w);
  Undo.mark(w, 'your choice');
  Life.clearFresh();
  const out = Life.pickCard(w, +el.dataset.i);
  if (!out) return closeModal();
  lifeLoading('');
  lifeResult(out.card.title, out.option.outcome, out.res, `You chose: ${out.option.label}`);
  refreshWorld();
};
ACTIONS['card-ignore'] = () => { const w = curWorld(); w.pendingCard = null; Store.save(); closeModal(); refreshWorld(); };
ACTIONS['card-new'] = (el) => {
  const w = curWorld();
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  el.disabled = true;
  el.classList.add('loading');
  userActed(w);
  Life.queued(async () => { if (!(await Life.makeCard(w.id, 'asked'))) throw new Error("The AI didn't deal a usable card. Try again."); })
    .catch((e) => toast(e.message, 'error'))
    .finally(() => refreshWorld());
};

// World achievements
ACTIONS['ach-new'] = () => {
  const w = curWorld();
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  S.achBusy = w.id;
  refreshWorld();
  Life.queued(() => Life.makeWorldAchievements(w.id, { replace: w.worldAchievements.length > 0 }))
    .then(() => toast('New achievements are in.', 'ok'), (e) => toast(e.message, 'error'))
    .finally(() => { S.achBusy = null; refreshWorld(); });
};

// News
ACTIONS['news-now'] = () => {
  const w = curWorld();
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  S.newsBusy = w.id;
  refreshWorld();
  Life.queued(() => Life.makeNews(w.id, { force: true }))
    .then((ed) => ed && inWorld(w.id) && showNews(ed), (e) => toast(e.message, 'error'))
    .finally(() => { S.newsBusy = null; refreshWorld(); });
};
ACTIONS['news-open'] = (el) => { const ed = curWorld().news.find((n) => n.id === el.dataset.id); if (ed) showNews(ed); };

// Traits: picked in the world editor, from the Life page, or once when you first enter.
function traitGridHTML(sel, act) {
  return `<div class="trait-grid">${Object.entries(TRAITS).map(([k, t]) => `
    <button class="trait-card ${sel.includes(k) ? 'on' : ''}" data-act="${act}" data-k="${k}"><b>${esc(t.label)}</b><small>${esc(t.desc)}</small></button>`).join('')}</div>`;
}

function toggleTrait(list, k) {
  const i = list.indexOf(k);
  if (i >= 0) list.splice(i, 1);
  else if (list.length >= MAX_TRAITS) return toast(`Pick up to ${MAX_TRAITS} traits. Tap one to remove it first.`);
  else list.push(k);
}

function openTraits(worldId, { entering = false } = {}) {
  const w = getWorld(worldId);
  S.traitPick = { worldId, sel: [...w.traits], entering };
  const draw = () => {
    const html = `
      <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>${entering ? `Who are you in ${esc(w.name)}?` : 'Your traits'}</h2></div>
      <div class="modal-body"><p class="muted">Pick up to ${MAX_TRAITS} traits. They shape how people react to you and what each activity gives you.</p>${traitGridHTML(S.traitPick.sel, 'trait-pick')}</div>
      <div class="modal-foot"><span class="grow"></span><button class="btn ghost" data-act="modal-close">${entering ? 'Skip' : 'Cancel'}</button><button class="btn primary" data-act="traits-save">Save</button></div>`;
    if ($('#modal-root .modal')) $('#modal-root .modal').innerHTML = html;
    else openModal(html, { onClose: () => {
      S.modalRedraw = null;
      const p = S.traitPick;
      S.traitPick = null;
      const ww = getWorld(p.worldId);
      if (!ww) return;
      ww.traitsAsked = true;
      Store.save();
      if (p.entering) setTimeout(() => Life.afterEnter(p.worldId), 0);
    } });
  };
  S.modalRedraw = draw;
  draw();
}

ACTIONS['traits-open'] = () => openTraits(curWorld().id);
ACTIONS['trait-pick'] = (el) => { toggleTrait(S.traitPick.sel, el.dataset.k); S.modalRedraw?.(); };
ACTIONS['traits-save'] = () => {
  const w = getWorld(S.traitPick.worldId);
  w.traits = [...S.traitPick.sel];
  Store.save();
  closeModal();
  if (S.route.screen === 'world') refreshWorld();
};
ACTIONS['draft-trait'] = (el) => { S.draft.traits ||= []; toggleTrait(S.draft.traits, el.dataset.k); render(); };

// One-tap relationship actions on a character's profile.
function relActionsHTML(w, c) {
  const isBlocked = Life.blocked(w, c.id);
  return `
    ${isBlocked ? `<p class="blocked-note">${esc(c.name)} has blocked you. Only an apology might fix it.</p>` : ''}
    <div class="rel-acts">${REL_ACTIONS.map((a) => `<button class="chip ${a.k === 'insult' || a.k === 'feud' ? 'chip-bad' : ''}" data-act="rel-act" data-k="${a.k}" data-id="${c.id}" ${isBlocked && a.k !== 'apologize' ? 'disabled' : ''}>${esc(a.label)}</button>`).join('')}</div>`;
}
