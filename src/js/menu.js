// Main menu (worlds, characters, AI connections) and the three editors.

function menuHTML() {
  const tab = S.route.tab || 'worlds';
  const p = activeProvider();
  const tabs = [['worlds', I.globe, 'Worlds'], ['characters', I.user, 'Characters'], ['avatars', I.image, 'NPC avatars'], ['connections', I.plug, 'AI connections']];
  const body = tab === 'characters' ? charactersTab() : tab === 'connections' ? connectionsTab() : tab === 'avatars' ? avatarsTab() : worldsTab();
  return `
  <div class="menu">
    <aside class="menu-side">
      <div class="brand"><img src="../assets/icon.png" alt=""><div><b>Squawk AI</b><span>worlds full of voices</span></div></div>
      <nav>${tabs.map(([id, icon, label]) => `<button class="menu-tab ${tab === id ? 'on' : ''}" data-act="menu-tab" data-tab="${id}">${icon}<span>${label}</span></button>`).join('')}
        <button class="menu-tab" data-act="theme-open">${I.palette}<span>Theme</span></button></nav>
      <div class="menu-status ${p ? 'ok' : 'warn'}" data-act="menu-tab" data-tab="connections">
        <span class="dot-status"></span>
        <div>${p ? `<b>${esc(p.name)}</b><span>${esc(p.model || 'no model')}${p.vision ? ' · sees images' : ''}</span>` : '<b>No AI connected</b><span>Add a connection to start</span>'}</div>
      </div>
    </aside>
    <main class="menu-main">${body}</main>
  </div>`;
}

function worldsTab() {
  // One card per story: the branch played last.
  const worlds = Store.data.worlds.filter((w) => shownBranch(w) === w).sort((a, b) => (b.lastOpened || b.createdAt) - (a.lastOpened || a.createdAt));
  const cards = worlds.map((w) => {
    const chars = worldChars(w), n = branchesOf(w).length;
    return `
    <div class="world-card" data-act="enter-world" data-id="${w.id}">
      <div class="world-banner" style="--c:${esc(w.color)}">${w.banner ? `<img src="${w.banner}" alt="">` : ''}</div>
      <div class="world-card-icon">${worldIconHTML(w, 56)}</div>
      <div class="world-info">
        <h3>${esc(w.name)}${n > 1 ? `<span class="pill branch-pill">${I.branch}${esc(w.branch.name)}</span>` : ''}</h3>
        <p>${esc(w.description || 'No description yet.')}</p>
        <div class="world-meta">
          <div class="stack">${chars.slice(0, 6).map((c) => avatarHTML(c, 26)).join('')}</div>
          <span>${chars.length} character${chars.length === 1 ? '' : 's'} · ${fmtCount(w.squawks.length)} squawks</span>
        </div>
      </div>
      <div class="world-actions">
        <button class="btn primary sm" data-act="enter-world" data-id="${w.id}">Enter</button>
        <button class="btn ghost sm" data-act="edit-world" data-id="${w.id}">Edit</button>
        <button class="btn ghost sm" data-act="world-export" data-id="${w.id}" title="Export">${I.share}<span>Export</span></button>
        <button class="btn ghost sm" data-act="branches-open" data-id="${w.id}" title="Branches: other versions of this story">${I.branch}<span>Branches${n > 1 ? ` · ${n}` : ''}</span></button>
      </div>
    </div>`;
  }).join('');
  return `
    <header class="menu-head">
      <div><h1>Choose a world</h1><p>Each world has its own characters, rules and timeline.</p></div>
      <div class="head-btns">
        <button class="btn ghost" data-act="import-pack">${I.plus}<span>Import</span></button>
        <button class="btn primary" data-act="new-world">${I.plus}<span>Create world</span></button>
      </div>
    </header>
    ${!activeProvider() ? `<div class="notice">${I.plug}<div><b>Connect an AI first.</b> Characters need an AI connection (DeepSeek, Gemini, NVIDIA, Ollama…) to squawk. <a data-act="menu-tab" data-tab="connections">Set one up →</a></div></div>` : ''}
    <div class="world-grid">${cards || '<div class="empty">No worlds yet. Create one to get started.</div>'}</div>
    ${Updater.menuRowHTML()}`;
}

function charactersTab() {
  const cards = Store.data.characters.map((c) => `
    <div class="char-card" data-act="edit-char" data-id="${c.id}">
      ${avatarHTML(c, 56)}
      <div class="char-info">
        <div class="char-name">${nameHTML(c)}</div>
        <div class="muted">@${esc(c.handle)}</div>
        <p>${esc(c.bio || c.personality || 'No bio.')}</p>
      </div>
      <button class="icon-btn card-export" data-act="export-char" data-id="${c.id}" title="Export ${esc(c.name)}">${I.share}</button>
    </div>`).join('');
  return `
    <header class="menu-head">
      <div><h1>Characters</h1><p>Presets you can drop into any world.</p></div>
      <div class="head-btns">
        <button class="btn ghost" data-act="import-pack">${I.plus}<span>Import</span></button>
        <button class="btn ghost" data-act="export-all-chars" ${Store.data.characters.length ? '' : 'disabled'}>${I.share}<span>Export all</span></button>
        <button class="btn primary" data-act="new-char">${I.plus}<span>New character</span></button>
      </div>
    </header>
    <div class="char-grid">${cards || '<div class="empty">No characters yet.</div>'}</div>`;
}

function connectionsTab() {
  const list = Store.data.providers.map((p) => {
    const on = p.id === Store.data.activeProviderId;
    const preset = PROVIDER_PRESETS.find((x) => x.id === p.preset);
    const keyNote = S.keyStatus[p.id] ? 'key saved' : preset?.needsKey === false ? 'no key needed' : 'no key';
    return `
    <div class="conn ${on ? 'on' : ''}">
      <button class="radio ${on ? 'on' : ''}" data-act="use-provider" data-id="${p.id}" title="Use this connection"></button>
      <div class="conn-info" data-act="edit-provider" data-id="${p.id}">
        <b>${esc(p.name)}</b>
        <span>${esc(p.model || 'no model')} · ${esc(keyNote)}${p.vision ? ' · <em>sees images</em>' : ''}</span>
      </div>
      ${on ? '<span class="pill">Active</span>' : ''}
      <button class="btn ghost sm" data-act="edit-provider" data-id="${p.id}">Edit</button>
    </div>`;
  }).join('');
  return `
    <header class="menu-head">
      <div><h1>AI connections</h1><p>The active connection powers every character. Keys are stored encrypted on this PC.</p></div>
      <button class="btn primary" data-act="new-provider">${I.plus}<span>Add connection</span></button>
    </header>
    <div class="conn-list">${list || '<div class="empty">No connections yet. Add DeepSeek, NVIDIA, Gemini, Ollama, OpenAI, Claude, OpenRouter, Groq or any OpenAI-compatible server.</div>'}</div>
    <div class="hint-box">
      <b>Tips</b>
      <ul>
        <li><b>Ollama</b> runs models on your PC for free — install it, run <code>ollama pull llama3.2</code>, then add the Ollama preset (no key needed).</li>
        <li>Image uploads only appear when the active connection's <b>“Model can see images”</b> box is ticked (e.g. Gemini, GPT-4o, Claude, Llama 3.2 Vision, Gemma 3).</li>
        <li>Characters only ever write text — they can't create images.</li>
      </ul>
    </div>`;
}

ACTIONS['menu-tab'] = (el) => go({ screen: 'menu', tab: el.dataset.tab });
ACTIONS['enter-world'] = (el) => {
  const w = getWorld(el.dataset.id);
  if (!w.askPlayAs || !w.characterIds.some((id) => getChar(id))) return go({ screen: 'world', worldId: w.id, view: 'home' });
  S.enterPick = { worldId: w.id, playAs: w.playAs || null };
  S.modalRedraw = drawEnterPicker;
  drawEnterPicker();
};
ACTIONS['use-provider'] = (el) => { Store.data.activeProviderId = el.dataset.id; Store.save(); render(); };

// ---------- shared editor bits ----------

function field(label, path, { type = 'text', placeholder = '', hint = '', rows = 3, max } = {}) {
  const v = getPath(S.draft, path) ?? '';
  const input = type === 'textarea'
    ? `<textarea data-bind="${path}" rows="${rows}" placeholder="${esc(placeholder)}"${max ? ` maxlength="${max}"` : ''}>${esc(v)}</textarea>`
    : `<input type="${type}" data-bind="${path}" value="${esc(v)}" placeholder="${esc(placeholder)}"${max ? ` maxlength="${max}"` : ''}>`;
  return `<label class="field"><span>${label}</span>${input}${hint ? `<small>${hint}</small>` : ''}</label>`;
}

function checkbox(label, path, hint = '') {
  return `<label class="check"><input type="checkbox" data-bind="${path}" ${getPath(S.draft, path) ? 'checked' : ''}><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ''}</span></label>`;
}

function avatarPicker(path, who) {
  return `
    <div class="avatar-pick">
      ${avatarHTML(who, 72)}
      <div>
        <button class="btn ghost sm" data-act="pick-avatar" data-path="${path}">${I.image}<span>Upload picture</span></button>
        ${getPath(S.draft, path) ? `<button class="btn ghost sm" data-act="clear-avatar" data-path="${path}">Remove</button>` : ''}
        <div class="swatches">${PALETTE.map((c) => `<button class="swatch ${who.color === c ? 'on' : ''}" style="background:${c}" data-act="set-color" data-path="${path.replace(/avatar$/, 'color')}" data-color="${c}"></button>`).join('')}</div>
      </div>
    </div>`;
}

function editorShell(title, body, footer, headEnd = '') {
  return `
  <div class="editor">
    <header class="editor-head">
      <button class="icon-btn" data-act="editor-cancel" title="Back">${I.back}</button>
      <h1>${title}</h1>
      ${headEnd ? `<div class="head-end">${headEnd}</div>` : ''}
    </header>
    <div class="editor-body">${body}</div>
    <footer class="editor-foot">${footer}</footer>
  </div>`;
}

ACTIONS['pick-avatar'] = async (el) => {
  const file = await pickFile();
  if (!file) return;
  try {
    setPath(S.draft, el.dataset.path, await readImage(file, 400, true));
    redraw();
  } catch (err) { toast(err.message, 'error'); }
};
ACTIONS['clear-avatar'] = (el) => { setPath(S.draft, el.dataset.path, null); redraw(); };
ACTIONS['set-color'] = (el) => { setPath(S.draft, el.dataset.path, el.dataset.color); redraw(); };
ACTIONS['editor-cancel'] = () => {
  // A key saved while testing an unsaved new connection would otherwise be orphaned.
  if (S.route.screen === 'providerEdit' && S.route.isNew && S.keyStatus[S.draft.id]) {
    window.squawk.setKey(S.draft.id, '');
    S.keyStatus[S.draft.id] = false;
  }
  leaveEditor();
};

function leaveEditor() {
  const back = S.route.back || { screen: 'menu', tab: 'worlds' };
  S.draft = S.route.parentDraft || null;
  go(back);
}

// ---------- world editor ----------

ACTIONS['new-world'] = () => {
  S.draft = newWorld({ name: '' });
  const last = [...Store.data.worlds].sort((a, b) => b.lastOpened - a.lastOpened)[0];
  if (last) S.draft.user = { ...(last.playAs ? last.selfUser || last.user : last.user), persona: '', verified: false }; // your own profile, not a borrowed character
  go({ screen: 'worldEdit', isNew: true, back: S.route });
};

ACTIONS['edit-world'] = (el) => {
  const w = getWorld(el.dataset.id);
  S.draft = structuredClone(Object.fromEntries(Object.entries(w).filter(([k]) => !WORLD_STATE_KEYS.includes(k)))); // settings only
  go({ screen: 'worldEdit', back: S.route.screen === 'world' ? S.route : { screen: 'menu', tab: 'worlds' } });
};

function worldEditHTML() {
  const d = S.draft;
  const ix = d.interaction;
  const chars = Store.data.characters;
  const charGrid = chars.map((c) => {
    const on = d.characterIds.includes(c.id);
    return `<button class="pick-char ${on ? 'on' : ''}" data-act="toggle-char" data-id="${c.id}">
      ${avatarHTML(c, 40)}<div><div class="char-name">${nameHTML(c)}</div><div class="muted">@${esc(c.handle)}</div></div>
      <span class="tick">${on ? I.check : ''}</span></button>`;
  }).join('');
  const attitudes = [...Object.keys(ATTITUDES), 'custom'].map((k) =>
    `<button class="chip ${ix.attitude === k ? 'on' : ''}" data-act="attitude" data-k="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('');

  const body = `
    <section class="card-sec">
      <h2>World</h2>
      ${field('Name', 'name', { placeholder: 'e.g. Neo-Tokyo 2099', max: 60 })}
      ${field('Description', 'description', { type: 'textarea', rows: 4, placeholder: 'What is this world? Setting, era, what is going on…' })}
      ${field('Start date', 'startDate', { type: 'date', hint: "The world's calendar starts on this day: dates on squawks, DMs and the Squawk Times follow it, and naps move it on. It doesn't change the story unless you mention it in the description. Leave empty for today." })}
      ${field('World rules', 'rules', { type: 'textarea', rows: 4, placeholder: 'Rules every character must follow. One per line.\ne.g. Magic is real but illegal.\nNobody knows the user is a time traveller.', hint: 'Sent to the AI with every squawk.' })}
      <div class="gen-wrap">
        <button class="btn ghost sm gen-btn" data-act="gen-world">${I.sparkle}<span>Generate with AI</span></button>
        ${S.genUndo?.draftId === d.id ? `<button class="btn ghost sm" data-act="gen-undo">${I.undo}<span>Undo</span></button>` : ''}
        <small class="muted">Fills in only the empty boxes, based on what you've written.</small>
      </div>
    </section>

    <section class="card-sec">
      <h2>Banner & icon</h2>
      ${bannerPicker('banner', d)}
      <div class="avatar-pick">
        ${worldIconHTML({ ...d, icon: d.icon }, 72)}
        <div>
          <button class="btn ghost sm" data-act="pick-icon" data-path="icon">${I.image}<span>Upload icon</span></button>
          ${d.icon ? `<button class="btn ghost sm" data-act="clear-avatar" data-path="icon">Remove</button>` : ''}
          <div class="swatches">${PALETTE.map((c) => `<button class="swatch ${d.color === c ? 'on' : ''}" style="background:${c}" data-act="set-color" data-path="color" data-color="${c}" title="Fallback colour"></button>`).join('')}</div>
        </div>
      </div>
    </section>

    <section class="card-sec">
      <div class="sec-head"><h2>Characters in this world</h2><button class="btn ghost sm" data-act="new-char-from-world">${I.plus}<span>New character</span></button></div>
      <p class="muted">${d.characterIds.length} selected</p>
      <div class="pick-grid">${charGrid || '<div class="empty">No characters yet — create one.</div>'}</div>
      ${d.characterIds.length ? `
      <h3 class="sub-h">Who they are in this world</h3>
      <p class="muted">Characters can live in several worlds. Say who each one is here (their job, standing, powers, history in this place) so they fit in. It counts on top of their own profile, and wins where the two differ.</p>
      <div class="role-list">${d.characterIds.map(baseChar).filter(Boolean).map((c) => `<div class="role-row">
        ${avatarHTML(c, 36)}
        <div class="role-main">
          ${field(`${esc(c.name)} in ${esc(d.name.trim() || 'this world')}`, `charRoles.${c.id}`, { type: 'textarea', rows: 2, max: 1000, placeholder: 'e.g. Runs the night market and owes the mayor a favor.' })}
          <button class="btn ghost sm" data-act="gen-role" data-id="${c.id}">${I.sparkle}<span>${isBlank(d.charRoles?.[c.id]) ? 'Generate with AI' : 'Rephrase with AI'}</span></button>
        </div>
      </div>`).join('')}</div>` : ''}
    </section>

    <section class="card-sec">
      <h2>You in this world</h2>
      <div class="field"><span>Play as</span>${playAsChooserHTML(d, 'draft-play-as')}</div>
      ${d.playAs
        ? `<p class="muted play-note">You'll post as <b>${esc(d.user.name)}</b> (@${esc(d.user.handle)}). The AI stops playing them, and everyone else treats you as them. Edit their profile in Characters.</p>`
        : `${avatarPicker('user.avatar', d.user)}
      <div class="row2">${field('Display name', 'user.name', { max: 50 })}${field('Handle', 'user.handle', { placeholder: 'you', max: 20 })}</div>
      ${field('Bio / who you are here', 'user.bio', { type: 'textarea', rows: 2, placeholder: 'Characters will know this about you.' })}`}
      ${checkbox('Ask who to play as when entering', 'askPlayAs', 'Shows the picker each time you open this world.')}
      <div class="field"><span>Your traits (up to ${MAX_TRAITS})</span>${traitGridHTML(d.traits || [], 'draft-trait')}<small>They shape how people react to you and what activities give you. See your stats on the Life page.</small></div>
    </section>

    <section class="card-sec">
      <h2>How characters interact with you</h2>
      <div class="field"><span>Attitude towards you</span><div class="chips">${attitudes}</div></div>
      ${field('Attitude details', 'interaction.attitudeText', { type: 'textarea', rows: 3, placeholder: 'Describe how characters treat you…' })}
      <div class="row2">
        ${field('Min replies to your squawks', 'interaction.replyMin', { type: 'number' })}
        ${field('Max replies to your squawks', 'interaction.replyMax', { type: 'number' })}
      </div>
      <label class="field"><span>Background activity</span>
        <select data-bind="interaction.activity">${Object.entries(ACTIVITY).map(([k, v]) => `<option value="${k}" ${ix.activity === k ? 'selected' : ''}>${v.label}${v.ms ? ` — about every ${Math.round(v.ms / 1000)}s` : ' — only when you post'}</option>`).join('')}</select>
        <small>How often characters squawk on their own while the world is open. Uses API calls.</small>
      </label>
      ${checkbox('Characters talk to each other', 'interaction.aiToAi', 'They reply to and mention each other, not just you.')}
      ${checkbox('Characters may mention you unprompted', 'interaction.mentionUser', 'Your notifications will light up with @mentions.')}
      <div class="row2">
        <label class="field"><span>Difficulty</span>
          <select data-bind="interaction.difficulty">${Object.entries(DIFFICULTY).map(([k, v]) => `<option value="${k}" ${ix.difficulty === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
          <small>${esc(difficultyOf(d).text)} Affects how fast you gain followers and how hard bad moves hit.</small>
        </label>
        <label class="field"><span>Chaos</span>
          <select data-bind="interaction.chaos">${Object.entries(CHAOS).map(([k, v]) => `<option value="${k}" ${String(ix.chaos) === k ? 'selected' : ''}>${k} · ${v.label}</option>`).join('')}</select>
          <small>${esc(chaosOf(d).text)}</small>
        </label>
      </div>
      ${checkbox('Stories', 'interaction.stories', 'Characters post short TikTok-style stories after big moments. You can comment on them.')}
      ${checkbox('Choice cards', 'interaction.choiceCards', 'Now and then life deals you a situation with a few choices, like in a life sim. Uses an API call each time.')}
      ${field('Max AI squawks before waiting for you', 'interaction.maxAiSquawks', { type: 'number', hint: 'After this many AI squawks and DMs in a row, the world pauses until you post, reply, like, message or press Continue. 0 = no limit.' })}
    </section>

    <section class="card-sec">
      <h2>Money, life and death</h2>
      ${field('Money is called', 'interaction.currency', { max: 24, placeholder: 'Cash', hint: 'Rename it to fit the world: Gold, Credits, Shells, Seeds… You and every character have some.' })}
      ${checkbox('Character death', 'interaction.death', 'Characters can die, in their own lives as the days go by or on quests. The more chaos, the likelier. A character you play can die too, on a quest or when their health runs out: you go back to being yourself. Your own profile never dies.')}
      ${checkbox('Revives', 'interaction.revives', 'With death on: you can try to bring the dead back, in ways that fit this world (a ritual, a rare cure, a quest…) that cost money or a quest. Off: death is final.')}
    </section>

    <section class="card-sec">
      <h2>NPCs</h2>
      ${checkbox('Fill the world with NPCs', 'npcEnabled', 'Random background accounts you didn\'t make. No backstory; generic usernames themed on this world (e.g. a crow world gets squabbler1923, crowconnie). They post and reply too.')}
      ${field('Number of NPCs', 'npcCount', { type: 'number', hint: '1–40. Their pictures come from Main menu → NPC avatars (declined pictures are never used).' })}
      ${d.npcs.length
        ? `<div class="npc-chips">${d.npcs.map((n) => `<span class="npc-chip">${avatarHTML(n, 24)}<span>@${esc(n.handle)}</span><button class="chip-x" data-act="npc-remove" data-id="${n.id}" title="Remove">×</button></span>`).join('')}</div>
           <button class="btn ghost sm" data-act="npc-reroll">${I.refresh}<span>Replace all NPCs</span></button>`
        : `<p class="muted">NPCs are created when you save, if enabled.</p>`}
    </section>
    ${S.route.isNew ? '' : `
    <section class="card-sec">
      <h2>Branches</h2>
      <p class="muted">Want to try a different version of what's happening? Branch the story: it makes a copy of this world as it is now, and you play on in the copy while the original stays as it was. Pick which branch you play from the main menu: Branches, next to Edit and Export.</p>
      ${getWorld(d.id) && isBranched(getWorld(d.id)) ? `<p>You're in <b>${esc(getWorld(d.id).branch.name)}</b>, one of ${branchesOf(getWorld(d.id)).length} branches of this story.</p>` : ''}
      <button class="btn ghost sm" data-act="world-branch">${I.branch}<span>Branch the story</span></button>
      <small class="muted save-note">Changes you haven't saved in this editor aren't included.</small>
    </section>
    <section class="card-sec">
      <h2>Continue on another device</h2>
      <p class="muted">Saves this world and everything every character remembers into one file: squawks and replies, DMs, events and quests, feelings and thoughts, relationships, the log, your stats and the Squawk Times. Open the file on another device with <b>Import</b> on the main menu to pick up the story where you left off.</p>
      <button class="btn ghost sm" data-act="world-save" data-id="${d.id}">${I.share}<span>Save world with memories</span></button>
      <small class="muted save-note">Changes you haven't saved in this editor aren't included.</small>
    </section>
    <section class="card-sec danger-sec">
      <h2>Danger Zone</h2>
      <p class="muted">Risky things you can do to this world: mark a character as dead, make everyone forget you, clear the timeline or delete the world.</p>
      <button class="btn danger-ghost sm" data-act="danger-zone">${I.bolt}<span>Open the Danger Zone</span></button>
    </section>`}`;

  const footer = `
    <span class="grow"></span>
    <button class="btn ghost" data-act="editor-cancel">Cancel</button>
    <button class="btn primary" data-act="save-world">${S.route.isNew ? 'Create world' : 'Save'}</button>`;
  return editorShell(S.route.isNew ? 'Create world' : 'Edit world', body, footer);
}

ACTIONS['toggle-char'] = (el) => {
  const ids = S.draft.characterIds;
  const i = ids.indexOf(el.dataset.id);
  if (i >= 0) ids.splice(i, 1); else ids.push(el.dataset.id);
  if (S.draft.playAs && !ids.includes(S.draft.playAs)) setPlayAs(S.draft, null); // can't play someone who isn't here
  render();
};

ACTIONS['attitude'] = (el) => {
  const k = el.dataset.k;
  S.draft.interaction.attitude = k;
  if (k !== 'custom') S.draft.interaction.attitudeText = ATTITUDES[k];
  render();
};

ACTIONS['new-char-from-world'] = () => {
  const worldDraft = S.draft;
  S.draft = newCharacter();
  go({ screen: 'charEdit', isNew: true, back: S.route, parentDraft: worldDraft });
};

ACTIONS['save-world'] = () => {
  const d = S.draft;
  d.name = d.name.trim();
  d.user.handle = cleanHandle(d.user.handle);
  d.user.name = d.user.name.trim() || 'You';
  if (!d.name) return toast('Give your world a name.', 'error');
  if (!d.user.handle) return toast('Pick a handle for yourself (letters, numbers, _).', 'error');
  if (worldChars(d).some((c) => c.handle.toLowerCase() === d.user.handle.toLowerCase())) return toast(`@${d.user.handle} is already a character's handle in this world.`, 'error');
  const ix = d.interaction;
  ix.replyMin = clamp(parseInt(ix.replyMin, 10) || 0, 0, 10);
  ix.replyMax = clamp(parseInt(ix.replyMax, 10) || 0, ix.replyMin, 10);
  ix.maxAiSquawks = clamp(parseInt(ix.maxAiSquawks, 10) || 0, 0, 500);
  ix.chaos = clamp(parseInt(ix.chaos, 10) || 3, 1, 5);
  ix.currency = String(ix.currency || '').trim().slice(0, 24) || 'Cash';
  if (!DIFFICULTY[ix.difficulty]) ix.difficulty = 'normal';
  d.npcCount = clamp(parseInt(d.npcCount, 10) || 0, 0, 40);

  let w = getWorld(d.id);
  d.startDate = /^\d{4}-\d{2}-\d{2}$/.test(d.startDate || '') ? d.startDate : '';
  if (!w || d.startDate !== (w.startDate || '')) d.dayShift = dayShiftFor(w || d, d.startDate); // today becomes that date
  if (w) {
    // The draft has only settings, so what changes as you play (WORLD_STATE_KEYS) stays as it is.
    const wasPlaying = w.playAs;
    Undo.clear(w); // undo would also roll back these settings
    Object.assign(w, d);
    switchIdentity(w, wasPlaying, w.playAs); // the editor's play-as change, applied to the real world
    syncPlayAs(w); // who they are in this world may have changed
    if (d.traits?.length) w.traitsAsked = true;
  } else {
    w = { ...d, squawks: [], notifications: [], dms: {}, events: [], log: [], bonds: {} };
    Store.data.worlds.push(w);
  }
  Store.save();
  Engine.ensureNpcs(w.id);
  S.draft = null;
  toast(S.route.isNew ? 'World created' : 'World saved', 'ok');
  if (S.route.isNew) go({ screen: 'world', worldId: w.id, view: 'home' });
  else go(S.route.back);
};

// ---------- adding characters to a world ----------
// When everyone in a world has died (from the enter picker, the You died sheet or Who's here):
// characters from Main menu → Characters who aren't in it yet.

ACTIONS['add-chars'] = (el) => {
  S.addChars = { worldId: el.dataset.id || curWorld()?.id, ids: [], back: S.enterPick?.worldId === el.dataset.id && $('#enter-dont-ask') ? 'enter' : null };
  drawAddChars();
};

function drawAddChars() {
  const w = getWorld(S.addChars.worldId), picked = S.addChars.ids;
  const free = Store.data.characters.filter((c) => !w.characterIds.includes(c.id));
  openModal(`<div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>Add characters to ${esc(w.name)}</h2></div>
    <div class="modal-body">
      ${free.length
        ? `<p class="muted">They join the world as they are in Main menu → Characters. Say who they are here in World settings.</p>
           <div class="play-grid">${free.map((c) => `<button class="play-card ${picked.includes(c.id) ? 'on' : ''}" data-act="add-chars-pick" data-id="${c.id}">${avatarHTML(c, 44)}<span><b>${esc(c.name)}</b><small>@${esc(c.handle)}</small></span></button>`).join('')}</div>`
        : `<p class="muted">Every character you have is already in ${esc(w.name)}. Make a new one in Main menu → Characters, then add them here.</p>`}
    </div>
    <div class="modal-foot"><span class="grow"></span>
      ${free.length ? '' : `<button class="btn ghost" data-act="add-chars-new">${I.plus}<span>New character</span></button>`}
      <button class="btn primary" data-act="add-chars-go" ${picked.length ? '' : 'disabled'}>Add${picked.length ? ` ${picked.length}` : ''}</button>
    </div>`);
}

ACTIONS['add-chars-pick'] = (el) => {
  const ids = S.addChars.ids, id = el.dataset.id;
  S.addChars.ids = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  drawAddChars();
};

ACTIONS['add-chars-new'] = () => { closeModal(); S.stack = []; go({ screen: 'menu', tab: 'characters' }); ACTIONS['new-char'](); };

ACTIONS['add-chars-go'] = () => {
  const { worldId, ids, back } = S.addChars, w = getWorld(worldId);
  const added = ids.map((id) => getChar(id)).filter((c) => c && !w.characterIds.includes(c.id));
  if (!added.length) return;
  Undo.clear(w);
  w.characterIds.push(...added.map((c) => c.id));
  Store.save();
  Society.onEnter(w); // where they are, what they want
  toast(`${added.map((c) => c.name).join(', ')} ${added.length === 1 ? 'is' : 'are'} in ${w.name} now.`, 'ok');
  S.addChars = null;
  closeModal();
  if (back === 'enter') { S.enterPick.worldId = w.id; drawEnterPicker(); }
  else if (S.route.screen === 'world') refreshWorld();
};

// ---------- branches ----------
// From the main menu (Branches on a world's card): pick which branch the card opens, branch the one
// in use, or delete one. From World settings (inWorld): branch the world you're in and play on in
// the copy, or go to another branch.

ACTIONS['branches-open'] = (el) => { S.branches = { worldId: el.dataset.id, inWorld: false }; drawBranches(); };
ACTIONS['world-branch'] = () => { S.branches = { worldId: S.draft.id, inWorld: true }; drawBranches(); };

function drawBranches() {
  const w = getWorld(S.branches.worldId);
  if (!w) return closeModal();
  const { inWorld } = S.branches;
  const list = branchesOf(w).sort((a, b) => (a.branch?.at || a.createdAt) - (b.branch?.at || b.createdAt));
  const current = inWorld ? w : shownBranch(w);
  const rows = list.map((b) => `<div class="branch-row ${b === current ? 'on' : ''}">
      <button class="branch-pick" data-act="branch-use" data-id="${b.id}" ${b === current ? 'disabled' : ''}>
        <span class="branch-ic">${I.branch}</span>
        <span><b>${esc(b.branch?.name || 'Main')}</b><small class="muted">${b.id === branchRoot(b) ? 'The original' : `Made ${esc(fullDate(b.branch.at))}`} · ${fmtCount(b.squawks.length)} squawks${b.lastOpened ? ` · played ${esc(timeAgo(b.lastOpened))}` : ''}</small></span>
      </button>
      ${b === current ? `<span class="pill">${inWorld ? "You're here" : 'In use'}</span>` : ''}
      ${list.length > 1 && !(inWorld && b === w) ? `<button class="icon-btn" data-act="branch-delete" data-id="${b.id}" title="Delete this branch">${I.trash}</button>` : ''}
    </div>`).join('');
  const html = `
    <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>Branches of ${esc(w.name)}</h2></div>
    <div class="modal-body">
      <p class="muted">Each branch is its own copy of the story, from the moment it was made. ${inWorld ? 'Pick one to go there.' : 'Enter opens the one in use: pick another to play it.'}</p>
      <div class="branch-list">${rows}</div>
      <h3 class="sub-h">${inWorld ? 'Branch the story here' : `Branch ${esc(current.branch?.name || 'it')}`}</h3>
      <p class="muted">Copies ${inWorld ? 'this world' : 'the branch in use'} as it is now${inWorld ? ' and takes you into the copy' : ''}. Nothing in the original changes.</p>
      <div class="branch-new">
        <input id="branch-name" maxlength="40" placeholder="Name it, e.g. What if I said yes" value="">
        <button class="btn primary sm" data-act="branch-make">${I.branch}<span>Branch</span></button>
      </div>
    </div>`;
  if ($('#modal-root .modal .branch-list')) $('#modal-root .modal').innerHTML = html;
  else openModal(html);
}

// Back in the main menu, or into a branch from World settings.
function afterBranching(to) {
  if (!S.branches.inWorld) { render(); return drawBranches(); }
  S.draft = null;
  closeModal();
  S.stack = [];
  go({ screen: 'world', worldId: to.id, view: 'home' });
}

ACTIONS['branch-make'] = () => {
  const w = getWorld(S.branches.worldId);
  const from = S.branches.inWorld ? w : shownBranch(w);
  const copy = branchWorld(from, $('#branch-name')?.value);
  if (!S.branches.inWorld) S.branches.worldId = copy.id;
  toast(`Made the branch “${copy.branch.name}”${S.branches.inWorld ? ". You're playing it now." : '. Enter plays it.'}`, 'ok');
  afterBranching(copy);
};

ACTIONS['branch-use'] = (el) => {
  const b = getWorld(el.dataset.id);
  if (!b) return;
  if (!S.branches.inWorld) { b.lastOpened = Date.now(); Store.save(); S.branches.worldId = b.id; }
  afterBranching(b);
};

ACTIONS['branch-delete'] = async (el) => {
  const b = getWorld(el.dataset.id), back = { ...S.branches };
  if (!b || !(await confirmBox(`Delete the branch “${b.branch?.name || 'Main'}” of ${b.name} and all ${b.squawks.length} of its squawks? This can't be undone. The other branches are kept.`))) return drawBranches();
  const rest = branchesOf(b).filter((x) => x !== b);
  Undo.clear(b);
  Store.data.worlds = Store.data.worlds.filter((x) => x !== b);
  if (rest.length === 1) delete rest[0].branch; // the only version left: no longer a branch of anything
  Store.save();
  S.branches = { ...back, worldId: back.worldId === b.id ? shownBranch(rest[0]).id : back.worldId };
  render();
  drawBranches();
};

// ---------- the Danger Zone: risky things done to a world right away ----------
// Opened from World settings. What happens here changes the saved world at once (not when you
// save the editor), so the editor's draft is kept as it was, apart from who you play.

ACTIONS['danger-zone'] = () => go({ screen: 'worldDanger', worldId: S.draft.id, back: S.route, parentDraft: S.draft });

const dangerWorld = () => getWorld(S.route.worldId);

function dangerZoneHTML() {
  const w = dangerWorld();
  if (!w) return '';
  const people = w.characterIds.map((id) => getChar(id, w)).filter(Boolean); // the one you play too
  const rows = people.map((c) => {
    const d = w.dead[c.id];
    return `<div class="dz-person ${d ? 'dead' : ''}">${avatarHTML(c, 36)}
      <span class="dz-txt"><b>${esc(c.name)}</b>${c.id === w.playAs ? ' <span class="muted">· you play them</span>' : ''}<small class="muted">${d ? `Dead. ${esc(d.cause)}` : `@${esc(c.handle)}`}</small></span>
      ${d ? `<button class="btn ghost sm" data-act="dz-alive" data-id="${c.id}">Bring back to life</button>`
        : `<button class="btn danger-ghost sm" data-act="dz-kill" data-id="${c.id}">${I.candle}<span>Mark as dead</span></button>`}
    </div>`;
  }).join('');
  const mems = Object.values(w.memories || {}).reduce((n, l) => n + l.length, 0);
  const item = (title, text, act, label) => `<div class="dz-item"><div class="dz-txt"><b>${title}</b><small class="muted">${text}</small></div><button class="btn danger-ghost sm" data-act="${act}">${label}</button></div>`;
  const body = `
    <section class="card-sec dz-intro">
      <p>${I.bolt}<span>Risky things you can do to <b>${esc(w.name)}</b>. Each one happens as soon as you confirm it, not when you save World settings, and most can't be undone.</span></p>
    </section>
    <section class="card-sec">
      <h2>Mark a character as dead</h2>
      <p class="muted">They die right away, even with character death off. They stop squawking, the people closest to them react, and the world remembers. If it's the one you play, you go back to being yourself.</p>
      <div class="dz-list">${rows || '<div class="empty">This world has no characters.</div>'}</div>
    </section>
    <section class="card-sec dz-items">
      ${item('Make everyone forget you', `Wipes what every character remembers about you (${mems} ${mems === 1 ? 'memory' : 'memories'}, the Memories tab on profiles). Squawks, DMs and how they feel about you stay.`, 'dz-forget', 'Wipe memories')}
      ${item('Clear the timeline', `Deletes all ${w.squawks.length} squawks and every notification. DMs, events and the log stay.`, 'clear-timeline', 'Clear timeline')}
      ${item('Delete this world', `Deletes ${esc(w.name)} and everything that happened in it. Your characters are kept.`, 'delete-world', `${I.trash}<span>Delete world</span>`)}
    </section>`;
  return editorShell('Danger Zone', body, `<span class="grow"></span><button class="btn ghost" data-act="editor-cancel">Done</button>`);
}

ACTIONS['dz-kill'] = (el) => {
  const w = dangerWorld(), c = getChar(el.dataset.id);
  if (!w || !c) return;
  openModal(`<div class="confirm dz-kill">
      <h2>Mark ${esc(c.name)} as dead?</h2>
      <p class="muted">${c.id === w.playAs ? `You play ${esc(c.name)}, so you go back to being yourself.` : `Everyone in ${esc(w.name)} will hear about it.`} ${w.interaction.death && w.interaction.revives ? 'You can try to revive them in the world, or bring them back here.' : 'You can bring them back here.'}</p>
      <label class="field"><span>How did they die?</span><textarea id="dz-cause" rows="3" maxlength="200" placeholder="e.g. Lost at sea in the great storm."></textarea><small>Optional. The characters will talk about it.</small></label>
      <button class="btn danger block" data-act="dz-kill-go" data-id="${c.id}">Mark as dead</button>
      <button class="btn ghost block" data-act="modal-close">Cancel</button>
    </div>`);
};

ACTIONS['dz-kill-go'] = (el) => {
  const w = dangerWorld(), id = el.dataset.id, c = getChar(id), you = id === w?.playAs;
  const cause = $('#dz-cause')?.value.trim() || '';
  closeModal();
  if (!w || !c) return;
  Undo.clear(w); // undoing something older would bring them back
  if (!Society.kill(w, id, cause, null, true)) return toast(`${c.name} couldn't be marked as dead.`, 'error');
  const d = S.route.parentDraft;
  if (you && d?.playAs === id) setPlayAs(d, null); // so saving the editor doesn't play them again
  toast(you ? `${c.name} is dead. You're yourself again.` : `${c.name} is dead.`, 'ok');
  render();
};

ACTIONS['dz-alive'] = (el) => {
  const w = dangerWorld(), c = getChar(el.dataset.id);
  if (!w || !c || !Society.bringBack(w, c.id)) return;
  Undo.clear(w);
  toast(`${c.name} is alive again.`, 'ok');
  render();
};

ACTIONS['dz-forget'] = async () => {
  const w = dangerWorld();
  if (!w || !(await confirmBox(`Make every character in “${w.name}” forget everything they remember about you? This can't be undone.`, { okText: 'Wipe memories' }))) return;
  w.memories = {};
  Undo.clear(w);
  Store.save();
  toast('Everyone forgot you', 'ok');
  render();
};

ACTIONS['delete-world'] = async () => {
  const w = dangerWorld();
  if (!w || !(await confirmBox(`Delete “${w.name}” and all ${w.squawks.length} of its squawks? This can't be undone. Your characters are kept.`))) return;
  Undo.clear(w);
  Store.data.worlds = Store.data.worlds.filter((x) => x.id !== w.id);
  Store.save();
  S.draft = null;
  go({ screen: 'menu', tab: 'worlds' });
};

ACTIONS['clear-timeline'] = async () => {
  const w = dangerWorld();
  if (!w || !(await confirmBox(`Delete all ${w.squawks.length} squawks and notifications in “${w.name}”? This can't be undone.`))) return;
  w.squawks = [];
  w.notifications = [];
  Undo.clear(w);
  Store.save();
  toast('Timeline cleared', 'ok');
  render();
};

// ---------- character editor ----------

ACTIONS['new-char'] = () => { S.draft = newCharacter(); go({ screen: 'charEdit', isNew: true, back: S.route }); };
// From inside a world, the editor changes who they are in that world only (w.charEdits); from
// Main menu → Characters, it changes their own profile, which every world starts from.
ACTIONS['edit-char'] = (el) => {
  const w = S.route.screen === 'world' ? curWorld() : null;
  S.draft = structuredClone(getChar(el.dataset.id, w));
  go(w ? { screen: 'charEdit', worldId: w.id, back: S.route } : { screen: 'charEdit', back: { screen: 'menu', tab: 'characters' } });
};

// The world the character editor is editing them in, if any.
const charEditWorld = () => (S.route.screen === 'charEdit' && S.route.worldId ? getWorld(S.route.worldId) : null);

// Undo in the character editor: every change to the draft, typed or from a button, can be taken
// back one step at a time. `last` is the draft as of the latest step; a run of typing in one box
// is one step, and a new box or a pause starts the next.
const CharUndo = {
  draft: null, stack: [], last: '', typing: null, typedAt: 0,
  sync() { // a new draft starts a new history
    if (this.draft === S.draft) return;
    Object.assign(this, { draft: S.draft, stack: [], last: JSON.stringify(S.draft), typing: null });
  },
  step() { // records the change since the latest step, if any
    this.sync();
    const cur = JSON.stringify(S.draft);
    if (cur === this.last) return;
    this.stack.push(this.last);
    if (this.stack.length > 100) this.stack.shift();
    this.last = cur;
  },
  typed(path) { // just before a keystroke lands in a box
    if (path !== this.typing || Date.now() - this.typedAt > 1500) this.step();
    this.typing = path;
    this.typedAt = Date.now();
  },
  undo() {
    this.step();
    this.typing = null;
    const prev = this.stack.pop();
    if (prev === undefined) return false;
    const d = S.draft; // the same object, so a generation still running sees the editor as open
    for (const k of Object.keys(d)) delete d[k];
    Object.assign(d, JSON.parse(prev));
    this.last = prev;
    return true;
  },
};

// A button ends a run of typing: what was typed and what the button does are separate steps.
// (Capture phase, so this runs before the button's own action.)
document.addEventListener('click', (e) => {
  if (S.route?.screen === 'charEdit' && e.target.closest('[data-act]')) CharUndo.step();
}, true);

ACTIONS['char-undo'] = () => {
  if (!CharUndo.undo()) return;
  S.genUndo = null; // its saved boxes may no longer be what's on screen
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
};

function charEditHTML() {
  const d = S.draft;
  CharUndo.step(); // whatever a button just changed is one step
  const inW = charEditWorld();
  const used = Store.data.worlds.filter((w) => w.characterIds.includes(d.id)).map((w) => `${w.name}${w.charEdits?.[d.id] ? ' (edited there)' : ''}`);
  const handle = inW
    ? `<label class="field"><span>Handle</span><input value="@${esc(d.handle)}" disabled><small>The same in every world.</small></label>`
    : field('Handle', 'handle', { placeholder: 'captain_nova', max: 20, hint: 'Letters, numbers and _ only.' });
  const body = `
    ${inW ? `<section class="card-sec in-world-note">
      <p>${I.globe}<span>You're editing <b>${esc(baseChar(d.id)?.name || d.name)}</b> in <b>${esc(inW.name)}</b>. Changes apply in this world only; everywhere else they stay as they are. To change them in every world, edit them from Main menu → Characters.</span></p>
      ${inW.charEdits?.[d.id] ? `<button class="btn ghost sm" data-act="char-world-reset">${I.refresh}<span>Use their own profile here</span></button>` : ''}
    </section>` : ''}
    <section class="card-sec">
      <h2>Profile</h2>
      ${avatarPicker('avatar', d)}
      ${bannerPicker('banner', d)}
      <div class="row2">${field('Display name', 'name', { placeholder: 'e.g. Captain Nova', max: 50 })}${handle}</div>
      ${field('Bio', 'bio', { type: 'textarea', rows: 2, placeholder: 'Shown on their profile.', max: 200 })}
      ${aiFieldHTML('bio')}
      <div class="row2">${field('Followers', 'followers', { type: 'number' })}${field('Following', 'following', { type: 'number' })}</div>
      ${checkbox('Verified badge', 'verified', 'Famous accounts get a badge and bigger like counts.')}
    </section>
    <section class="card-sec">
      <h2>Personality</h2>
      ${field('Personality & backstory', 'personality', { type: 'textarea', rows: 5, placeholder: 'Who are they? What do they care about, love, hate? Relationships with other characters?' })}
      ${aiFieldHTML('personality')}
      ${field('Writing style', 'style', { type: 'textarea', rows: 2, placeholder: 'e.g. all lowercase, sarcastic, lots of emojis, formal, uses old-timey slang…' })}
      ${aiFieldHTML('style')}
      ${field('Example squawks (optional)', 'examples', { type: 'textarea', rows: 3, placeholder: 'A few sample posts, one per line, to nail their voice.' })}
      ${aiFieldHTML('examples')}
      <div class="gen-wrap">
        <button class="btn ghost sm gen-btn" data-act="gen-char">${I.sparkle}<span>Generate all with AI</span></button>
        ${S.genUndo?.draftId === d.id && !S.genUndo.field ? `<button class="btn ghost sm" data-act="gen-undo">${I.undo}<span>Undo</span></button>` : ''}
        <small class="muted">Fills in only the empty boxes, based on what you've written.</small>
      </div>
    </section>
    ${used.length && !inW ? `<p class="muted pad">In worlds: ${used.map(esc).join(', ')}</p>` : ''}`;
  const footer = `
    ${S.route.isNew || inW ? '' : `<button class="btn danger-ghost" data-act="delete-char">${I.trash}<span>Delete character</span></button>`}
    <span class="grow"></span>
    <button class="btn ghost" data-act="editor-cancel">Cancel</button>
    <button class="btn primary" data-act="save-char">${S.route.isNew ? 'Create character' : 'Save'}</button>`;
  const undo = `<button class="btn ghost sm" data-act="char-undo" title="Undo your last change" ${CharUndo.stack.length ? '' : 'disabled'}>${I.undo}<span>Undo</span></button>`;
  return editorShell(S.route.isNew ? 'New character' : inW ? `Edit character in ${esc(inW.name)}` : 'Edit character', body, footer, undo);
}

ACTIONS['save-char'] = () => {
  const d = S.draft, inW = charEditWorld(), base = baseChar(d.id);
  d.name = d.name.trim();
  if (!d.name) return toast('Give your character a name.', 'error');
  d.followers = clamp(parseInt(d.followers, 10) || 0, 0, 2e9);
  d.following = clamp(parseInt(d.following, 10) || 0, 0, 2e9);
  if (inW && base) {
    // Only what differs from their own profile is kept, so the rest still follows it.
    const edits = Object.fromEntries(WORLD_CHAR_KEYS.filter((k) => JSON.stringify(d[k] ?? null) !== JSON.stringify(base[k] ?? null)).map((k) => [k, d[k]]));
    if (Object.keys(edits).length) inW.charEdits[d.id] = edits; else delete inW.charEdits[d.id];
    Undo.clear(inW); // undo would also take back these edits
    syncPlayAs(inW);
    Store.save();
    toast(`${d.name} saved, in ${inW.name} only`, 'ok');
    return leaveEditor();
  }
  d.handle = cleanHandle(d.handle) || handleFromName(d.name);
  if (Store.data.characters.some((c) => c.id !== d.id && c.handle.toLowerCase() === d.handle.toLowerCase())) return toast(`@${d.handle} is taken by another character.`, 'error');
  if (base) Object.assign(base, d); else Store.data.characters.push(d);
  Store.save();
  toast(S.route.isNew ? 'Character created' : 'Character saved', 'ok');
  const parent = S.route.parentDraft;
  if (parent && !parent.characterIds.includes(d.id)) parent.characterIds.push(d.id);
  leaveEditor();
};

ACTIONS['char-world-reset'] = async () => {
  const w = charEditWorld(), c = baseChar(S.draft.id);
  if (!w || !c || !(await confirmBox(`Drop the changes made to ${c.name} in ${w.name}? They'll be the same as everywhere else.`, { okText: 'Use their own profile' }))) return;
  delete w.charEdits[c.id];
  Undo.clear(w);
  syncPlayAs(w);
  Store.save();
  S.draft = structuredClone(c);
  toast(`${c.name} is their usual self in ${w.name}`, 'ok');
  render();
};

ACTIONS['delete-char'] = async () => {
  const c = baseChar(S.draft.id);
  if (!c || !(await confirmBox(`Delete ${c.name}? They'll be removed from every world; their old squawks will show as “Deleted character”.`))) return;
  deleteCharacter(c.id);
  S.draft = null;
  const back = S.route.back;
  go(back?.screen === 'world' && back.profileId === c.id ? { ...back, view: 'home' } : back || { screen: 'menu', tab: 'characters' });
};

// ---------- connection editor ----------

ACTIONS['new-provider'] = () => {
  const pr = PROVIDER_PRESETS[0];
  S.draft = { id: uid(), preset: pr.id, name: pr.name, type: pr.type, baseUrl: pr.baseUrl, model: pr.model, vision: pr.vision, temperature: 0.9, newKey: '' };
  go({ screen: 'providerEdit', isNew: true, back: { screen: 'menu', tab: 'connections' } });
};
ACTIONS['edit-provider'] = (el) => {
  S.draft = { ...structuredClone(getProvider(el.dataset.id)), newKey: '' };
  go({ screen: 'providerEdit', back: { screen: 'menu', tab: 'connections' } });
};

function providerEditHTML() {
  const d = S.draft;
  const preset = PROVIDER_PRESETS.find((p) => p.id === d.preset);
  const hasKey = S.keyStatus[d.id];
  const models = S.models[d.id] || [];
  const body = `
    <section class="card-sec">
      <h2>Service</h2>
      <label class="field"><span>Preset</span>
        <select data-act-change="preset">${PROVIDER_PRESETS.map((p) => `<option value="${p.id}" ${p.id === d.preset ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      </label>
      ${field('Name', 'name', { max: 40 })}
      ${field('Base URL', 'baseUrl', { hint: d.type === 'anthropic' ? 'Anthropic Messages API.' : 'Any OpenAI-compatible /v1 endpoint.' })}
      <label class="field"><span>API key</span>
        <input type="password" data-bind="newKey" value="${esc(d.newKey)}" placeholder="${hasKey ? '•••••••• saved — type to replace' : preset?.needsKey === false ? 'Not needed for local servers' : 'Paste your API key'}" autocomplete="off">
        <small>Stored encrypted on this PC and only sent to the base URL above.${hasKey ? ' <a data-act="remove-key">Remove saved key</a>' : ''}</small>
      </label>
    </section>
    <section class="card-sec">
      <h2>Model</h2>
      <div class="row-fetch">
        <label class="field grow"><span>Model</span><input list="model-list" data-bind="model" value="${esc(d.model)}" placeholder="model id"></label>
        <button class="btn ghost" data-act="fetch-models">${I.refresh}<span>Fetch models</span></button>
      </div>
      <datalist id="model-list">${models.map((m) => `<option value="${esc(m)}">`).join('')}</datalist>
      ${models.length ? `<p class="muted">${models.length} models found — click the model box to pick one.</p>` : ''}
      ${checkbox('Model can see images', 'vision', 'Turn on only for vision models. Enables image uploads in your squawks.')}
      ${field('Creativity (temperature)', 'temperature', { type: 'number', hint: '0 = predictable, 1 = creative, up to 2 = chaotic.' })}
      <div class="test-row"><button class="btn ghost" data-act="test-provider">${I.sparkle}<span>Test connection</span></button><span id="test-result" class="muted"></span></div>
    </section>`;
  const footer = `
    ${S.route.isNew ? '' : `<button class="btn danger-ghost" data-act="delete-provider">${I.trash}<span>Delete</span></button>`}
    <span class="grow"></span>
    <button class="btn ghost" data-act="editor-cancel">Cancel</button>
    <button class="btn primary" data-act="save-provider">Save</button>`;
  return editorShell(S.route.isNew ? 'Add AI connection' : 'Edit AI connection', body, footer);
}

function onPresetChange(id) {
  const p = PROVIDER_PRESETS.find((x) => x.id === id);
  if (!p) return;
  Object.assign(S.draft, { preset: p.id, name: p.name, type: p.type, baseUrl: p.baseUrl, model: p.model, vision: p.vision });
  S.models[S.draft.id] = [];
  render();
}

function providerFromDraft() {
  const { newKey, ...p } = S.draft;
  p.name = p.name.trim() || 'AI connection';
  p.baseUrl = p.baseUrl.trim().replace(/\/+$/, '');
  p.model = p.model.trim();
  p.temperature = clamp(parseFloat(p.temperature), 0, 2);
  if (Number.isNaN(p.temperature)) p.temperature = 0.9;
  return p;
}

// The key must be stored before a test/fetch so the main process can use it.
async function storeDraftKey() {
  const key = S.draft.newKey.trim();
  if (!key) return;
  const res = await window.squawk.setKey(S.draft.id, key);
  if (!res.ok) throw new Error(res.error);
  S.keyStatus[S.draft.id] = true;
  S.draft.newKey = '';
  $('input[data-bind="newKey"]')?.setAttribute('placeholder', '•••••••• saved — type to replace');
  if ($('input[data-bind="newKey"]')) $('input[data-bind="newKey"]').value = '';
}

ACTIONS['fetch-models'] = async (el) => {
  el.disabled = true;
  try {
    await storeDraftKey();
    const res = await window.squawk.listModels(providerFromDraft());
    if (!res.ok) throw new Error(res.error);
    S.models[S.draft.id] = res.value;
    toast(`${res.value.length} models found`, 'ok');
    render();
  } catch (err) {
    toast('Could not fetch models: ' + err.message, 'error');
    el.disabled = false;
  }
};

ACTIONS['test-provider'] = async (el) => {
  const out = $('#test-result');
  el.disabled = true;
  out.className = 'muted';
  out.textContent = 'Testing…';
  try {
    await storeDraftKey();
    const reply = await Engine.test(providerFromDraft());
    out.className = 'ok-text';
    out.textContent = `Works! The model said: “${reply.slice(0, 80)}”`;
  } catch (err) {
    out.className = 'err-text';
    out.textContent = err.message;
  } finally {
    el.disabled = false;
  }
};

ACTIONS['remove-key'] = async () => {
  await window.squawk.setKey(S.draft.id, '');
  S.keyStatus[S.draft.id] = false;
  render();
};

ACTIONS['save-provider'] = async () => {
  const p = providerFromDraft();
  try { new URL(p.baseUrl); } catch { return toast('The base URL is not valid.', 'error'); }
  try { await storeDraftKey(); } catch (err) { return toast('Could not save key: ' + err.message, 'error'); }
  const list = Store.data.providers;
  const i = list.findIndex((x) => x.id === p.id);
  if (i >= 0) list[i] = p; else list.push(p);
  if (!activeProvider()) Store.data.activeProviderId = p.id;
  Store.save();
  toast('Connection saved', 'ok');
  S.draft = null;
  go({ screen: 'menu', tab: 'connections' });
};

ACTIONS['delete-provider'] = async () => {
  const p = getProvider(S.draft.id);
  if (!p || !(await confirmBox(`Delete the “${p.name}” connection and its saved key?`))) return;
  Store.data.providers = Store.data.providers.filter((x) => x.id !== p.id);
  if (Store.data.activeProviderId === p.id) Store.data.activeProviderId = Store.data.providers[0]?.id || null;
  await window.squawk.setKey(p.id, '');
  Store.save();
  S.draft = null;
  go({ screen: 'menu', tab: 'connections' });
};

ACTIONS['npc-remove'] = (el) => { S.draft.npcs = S.draft.npcs.filter((n) => n.id !== el.dataset.id); render(); };
ACTIONS['npc-reroll'] = () => { S.draft.npcs = []; S.draft.npcEnabled = true; render(); };

// ---------- NPC avatar review ----------

function avatarsTab() {
  const review = Store.data.avatarReview;
  const state = (f) => review[f] || 'undecided';
  const filter = S.avFilter || 'all';
  const counts = { all: Avatars.bundled.length, undecided: 0, approved: 0, declined: 0 };
  for (const a of Avatars.bundled) counts[state(a.file)]++;
  const shown = Avatars.bundled.filter((a) => filter === 'all' || state(a.file) === filter);
  const tiles = shown.map((a) => `
    <div class="av-tile ${state(a.file)}">
      <img src="${Avatars.src(a.file)}" alt="${esc(a.alt)}" title="${esc(a.alt)}">
      <div class="av-btns">
        <button class="av-ok ${state(a.file) === 'approved' ? 'on' : ''}" data-act="av-set" data-file="${a.file}" data-state="approved" title="Approve">${I.check}</button>
        <button class="av-no ${state(a.file) === 'declined' ? 'on' : ''}" data-act="av-set" data-file="${a.file}" data-state="declined" title="Decline">${I.x}</button>
      </div>
      <a class="av-credit" href="${esc(a.source)}" target="_blank" title="View on Unsplash">Unsplash</a>
    </div>`).join('');
  const custom = Store.data.customAvatars.map((src, i) => `
    <div class="av-tile approved">
      <img src="${src}" alt="">
      <div class="av-btns"><button class="av-no" data-act="av-del" data-i="${i}" title="Remove">${I.trash}</button></div>
    </div>`).join('');
  return `
    <header class="menu-head">
      <div><h1>NPC avatars</h1><p>Profile pictures NPCs can use. Approved and undecided pictures are used; declined ones never are.</p></div>
      <div class="head-btns">
        <button class="btn ghost" data-act="av-approve-rest" ${counts.undecided ? '' : 'disabled'}>${I.check}<span>Approve all undecided</span></button>
        <button class="btn primary" data-act="av-upload">${I.plus}<span>Upload pictures</span></button>
      </div>
    </header>
    <div class="chips av-filter">${['all', 'undecided', 'approved', 'declined'].map((k) => `<button class="chip ${filter === k ? 'on' : ''}" data-act="av-filter" data-k="${k}">${k[0].toUpperCase() + k.slice(1)} · ${counts[k]}</button>`).join('')}</div>
    <div class="av-grid">${tiles || '<div class="empty">Nothing here.</div>'}</div>
    ${custom ? `<h2 class="sub-title">Your uploads</h2><div class="av-grid">${custom}</div>` : ''}
    <p class="muted credit-note">Bundled photos are from Unsplash under the Unsplash License (free to use). Hover a picture for its description.</p>`;
}

// Give NPCs whose picture is no longer usable a different one.
function reassignNpcAvatars() {
  const usable = new Set(Avatars.usable());
  for (const w of Store.data.worlds) {
    for (const n of w.npcs) {
      if (!n.avatar || usable.has(n.avatar)) continue;
      const free = [...usable].filter((src) => !w.npcs.some((x) => x.avatar === src));
      n.avatar = pick(free.length ? free : [...usable]) || null;
    }
  }
}

ACTIONS['av-filter'] = (el) => { S.avFilter = el.dataset.k; render(); };

ACTIONS['av-set'] = (el) => {
  const review = Store.data.avatarReview;
  const { file, state } = el.dataset;
  if (review[file] === state) delete review[file]; else review[file] = state;
  reassignNpcAvatars();
  Store.save();
  render();
};

ACTIONS['av-approve-rest'] = () => {
  for (const a of Avatars.bundled) Store.data.avatarReview[a.file] ??= 'approved';
  Store.save();
  render();
};

ACTIONS['av-upload'] = async () => {
  const files = await pickFile('image/*', true);
  if (!files?.length) return;
  let added = 0;
  for (const f of files) {
    try { Store.data.customAvatars.push(await readImage(f, 256, true)); added++; } catch (err) { toast(`${f.name}: ${err.message}`, 'error'); }
  }
  Store.save();
  toast(`${added} picture${added === 1 ? '' : 's'} added`, 'ok');
  render();
};

ACTIONS['av-del'] = async (el) => {
  if (!(await confirmBox('Remove this picture from the NPC pool? NPCs using it get another one.', { okText: 'Remove' }))) return;
  Store.data.customAvatars.splice(+el.dataset.i, 1);
  reassignNpcAvatars();
  Store.save();
  render();
};

// ---------- banner & icon pickers ----------

function bannerPicker(path, who) {
  const src = getPath(S.draft, path);
  return `
    <div class="banner-pick">
      <div class="banner-prev" style="--c:${esc(who.color || '#4c7dff')}">${src ? `<img src="${src}" alt="">` : '<span>No banner: the colour is used</span>'}</div>
      <div class="banner-btns">
        <button class="btn ghost sm" data-act="pick-banner" data-path="${path}">${I.image}<span>Upload banner</span></button>
        ${src ? `<button class="btn ghost sm" data-act="clear-avatar" data-path="${path}">Remove</button>` : ''}
        <small class="muted">Wide pictures work best (about 3:1).</small>
      </div>
    </div>`;
}

ACTIONS['pick-banner'] = async (el) => {
  const file = await pickFile();
  if (!file) return;
  try {
    setPath(S.draft, el.dataset.path, await readImage(file, 1500));
    redraw();
  } catch (err) { toast(err.message, 'error'); }
};

ACTIONS['pick-icon'] = async (el) => {
  const file = await pickFile();
  if (!file) return;
  try {
    setPath(S.draft, el.dataset.path, await readImage(file, 256, true));
    redraw();
  } catch (err) { toast(err.message, 'error'); }
};

// ---------- AI generation in the editors ----------

// What the user has typed so far, as the seed for generation.
const seedText = (pairs) => pairs.filter(([, v]) => String(v || '').trim()).map(([k, v]) => `${k}: ${String(v).trim()}`).join('\n');

const isBlank = (v) => !String(v ?? '').trim();

// Generates text for the editor's empty boxes only; boxes with anything in them are left alone.
// The previous values are kept so Undo can put them back.
async function runGenerate(el, keys, fn) {
  const d = S.draft;
  const empty = keys.filter((k) => isBlank(d[k]));
  if (!empty.length) return toast('Every box already has text. Clear the ones you want the AI to write.');
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  el.disabled = true;
  el.classList.add('loading');
  try {
    const gen = await fn();
    if (S.draft !== d) return; // left the editor meanwhile
    const before = {};
    for (const k of empty) if (!isBlank(gen[k])) { before[k] = d[k]; d[k] = gen[k]; }
    S.genUndo = Object.keys(before).length ? { draftId: d.id, before } : null;
    render();
    toast(S.genUndo ? `Filled in: ${Object.keys(before).join(', ')}. Check it over, then save.` : 'The AI had nothing new to add.', 'ok');
  } catch (err) {
    toast(err.message, 'error');
    el.disabled = false;
    el.classList.remove('loading');
  }
}

// One box at a time: "Generate with AI" writes an empty box, "Rephrase with AI" rewrites a filled one.
const aiFieldLabel = (key) => (isBlank(S.draft?.[key]) ? 'Generate with AI' : 'Rephrase with AI');

function aiFieldHTML(key) {
  const d = S.draft;
  return `<div class="field-ai">
    <button class="btn ghost sm" data-act="gen-field" data-k="${key}">${I.sparkle}<span data-ai-label="${key}">${aiFieldLabel(key)}</span></button>
    ${S.genUndo?.draftId === d.id && S.genUndo.field === key ? `<button class="btn ghost sm" data-act="gen-undo">${I.undo}<span>Undo</span></button>` : ''}
  </div>`;
}

ACTIONS['gen-field'] = async (el) => {
  const d = S.draft, key = el.dataset.k;
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  const current = String(d[key] || '').trim();
  el.disabled = true;
  el.classList.add('loading');
  try {
    const parent = S.route.parentDraft;
    const text = await Engine.characterField(
      seedText([['Name', d.name], ['Bio', d.bio], ['Personality', d.personality], ['Writing style', d.style], ['Example squawks', d.examples]]),
      parent ? `${parent.name || 'unnamed world'}: ${parent.description || ''}` : '',
      key, current,
    );
    if (S.draft !== d) return; // left the editor meanwhile
    S.genUndo = { draftId: d.id, field: key, before: { [key]: d[key] } };
    d[key] = text;
    render();
    toast(current ? 'Rephrased. Check it over, then save.' : 'Written. Check it over, then save.', 'ok');
  } catch (err) {
    toast(err.message, 'error');
    el.disabled = false;
    el.classList.remove('loading');
  }
};

// World editor: who a character is in this world, written (or rephrased) by the AI.
ACTIONS['gen-role'] = async (el) => {
  const d = S.draft, c = getChar(el.dataset.id);
  if (!c) return;
  if (!activeProvider()) return toast('Connect an AI first (Main menu → AI connections).', 'error');
  const current = String(d.charRoles?.[c.id] || '').trim();
  el.disabled = true;
  el.classList.add('loading');
  try {
    const text = await Engine.characterField(
      seedText([['Name', c.name], ['Bio', c.bio], ['Personality', c.personality], ['Writing style', c.style]]),
      `${d.name || 'unnamed world'}: ${d.description || ''}${d.rules?.trim() ? `\nWorld rules:\n${d.rules.trim()}` : ''}${d.characterIds.length > 1 ? `\nOthers here: ${d.characterIds.filter((id) => id !== c.id).map(baseChar).filter(Boolean).map((o) => `${o.name}${d.charRoles?.[o.id] ? ` (${d.charRoles[o.id].slice(0, 120)})` : ''}`).join(', ')}` : ''}`,
      'role', current,
    );
    if (S.draft !== d) return; // left the editor meanwhile
    setPath(d, `charRoles.${c.id}`, text);
    render();
    toast(current ? 'Rephrased. Check it over, then save.' : 'Written. Check it over, then save.', 'ok');
  } catch (err) {
    toast(err.message, 'error');
    el.disabled = false;
    el.classList.remove('loading');
  }
};

ACTIONS['gen-undo'] = () => {
  const u = S.genUndo;
  if (!u || u.draftId !== S.draft?.id) return;
  Object.assign(S.draft, u.before);
  S.genUndo = null;
  render();
  toast('Undone');
};

ACTIONS['gen-char'] = (el) => runGenerate(el, ['name', 'handle', 'bio', 'personality', 'style', 'examples'], async () => {
  const d = S.draft;
  const parent = S.route.parentDraft;
  const ch = await Engine.generateCharacter(
    seedText([['Name', d.name], ['Bio', d.bio], ['Personality', d.personality], ['Writing style', d.style], ['Example squawks', d.examples]]),
    parent ? `${parent.name || 'unnamed world'}: ${parent.description || ''}` : '',
  );
  if (!isBlank(d.name)) ch.handle = handleFromName(d.name); // a missing handle should match the name they chose
  // keep the handle unique among characters
  let h = ch.handle, n = 2;
  while (Store.data.characters.some((c) => c.id !== S.draft.id && c.handle.toLowerCase() === h.toLowerCase())) h = `${ch.handle.slice(0, 17)}${n++}`;
  return { ...ch, handle: h };
});

ACTIONS['gen-world'] = (el) => runGenerate(el, ['name', 'description', 'rules'], () => {
  const d = S.draft;
  return Engine.generateWorld(seedText([['Name', d.name], ['Description', d.description], ['Rules so far', d.rules]]));
});

// ---------- play-as chooser (world editor + enter picker) ----------

// Cards for "Yourself" and each character in the world; act = the action that picks one.
function playAsChooserHTML(w, act, selected = w.playAs || null) {
  const self = w.playAs ? (w.selfUser || { name: 'You', handle: 'you', color: '#4c7dff' }) : w.user;
  const card = (id, who, sub) => `
    <button class="play-card ${selected === id ? 'on' : ''}" data-act="${act}" data-id="${id || ''}">
      ${avatarHTML(who, 44)}<span><b>${esc(who.name)}</b><small>${esc(sub)}</small></span>
    </button>`;
  const real = getWorld(w.id) || w; // a draft has no record of who died
  const chars = w.characterIds.map((id) => getChar(id, real)).filter((c) => c && !isDead(real, c.id));
  return `<div class="play-grid">
    ${card(null, self, 'Yourself · @' + (self.handle || 'you'))}
    ${chars.map((c) => card(c.id, c, '@' + c.handle)).join('')}
  </div>`;
}

ACTIONS['draft-play-as'] = (el) => { setPlayAs(S.draft, el.dataset.id || null); render(); };

function drawEnterPicker() {
  const w = getWorld(S.enterPick.worldId);
  const html = `
    <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>Who are you playing as?</h2></div>
    <div class="modal-body">
      <p class="muted">Entering <b>${esc(w.name)}</b>. Play as yourself, or take over one of its characters: you post as them and the AI stops playing them.</p>
      ${playAsChooserHTML(w, 'enter-pick', S.enterPick.playAs)}
      ${everyoneDied(w) ? `<div class="all-gone">${I.candle}<span>Everyone in ${esc(w.name)} has died, so you can only play as yourself, or add other characters to the world.</span><button class="btn ghost sm" data-act="add-chars" data-id="${w.id}">${I.plus}<span>Add characters</span></button></div>` : ''}
      <label class="check"><input type="checkbox" id="enter-dont-ask"><span><b>Don't ask again for this world</b><small>You can change it in World settings.</small></span></label>
    </div>
    <div class="modal-foot"><span class="grow"></span><button class="btn primary" data-act="enter-go">Enter world</button></div>`;
  if ($('#modal-root .modal')) $('#modal-root .modal').innerHTML = html;
  else openModal(html, { onClose: () => { S.modalRedraw = null; } });
}

ACTIONS['enter-pick'] = (el) => { S.enterPick.playAs = el.dataset.id || null; drawEnterPicker(); };

ACTIONS['enter-go'] = () => {
  const w = getWorld(S.enterPick.worldId);
  if ($('#enter-dont-ask')?.checked) w.askPlayAs = false;
  setPlayAs(w, S.enterPick.playAs);
  Store.save();
  closeModal();
  go({ screen: 'world', worldId: w.id, view: 'home' });
};
