// The Twitter-style world screen: nav, timelines, threads, profiles, composer.
// Static parts (composers, search boxes) render once per route; data-driven parts
// (#dyn-top, #list, #side-dyn, badges) re-render on every change via refreshWorld().

const MAX_LEN = SQUAWK_LIMIT;
const curWorld = () => getWorld(S.route.worldId);

// ---------- navigation ----------

function nav(route) {
  S.route.scrollY = window.scrollY;
  S.stack.push(S.route);
  go({ screen: 'world', worldId: S.route.worldId, ...route });
}

function navTop(view, extra = {}) {
  S.stack = [];
  go({ screen: 'world', worldId: S.route.worldId, view, ...extra });
}

ACTIONS['back'] = () => {
  const prev = S.stack.pop();
  go(prev || { screen: 'world', worldId: S.route.worldId, view: 'home' });
};
ACTIONS['nav'] = (el) => navTop(el.dataset.view);
ACTIONS['nav-menu'] = () => { S.stack = []; go({ screen: 'menu', tab: 'worlds' }); };
ACTIONS['open'] = (el, e) => {
  if (getSelection().toString()) return; // let people select text
  nav({ view: 'thread', threadId: el.dataset.id });
};
ACTIONS['profile'] = (el) => {
  const pid = el.dataset.pid === curWorld().playAs ? 'user' : el.dataset.pid; // the character you play is you here
  if (S.route.view === 'profile' && S.route.profileId === pid) return;
  nav({ view: 'profile', profileId: pid, ptab: 'squawks' });
};
ACTIONS['mention'] = (el) => {
  const w = curWorld();
  const id = findByHandle(w, el.dataset.handle) || allChars(w).find((c) => c.handle.toLowerCase() === el.dataset.handle.toLowerCase())?.id; // the dead too
  if (!id) return toast(`@${el.dataset.handle} isn't on Squawk in this world.`);
  nav({ view: 'profile', profileId: id, ptab: 'squawks' });
};
ACTIONS['hashtag'] = (el) => nav({ view: 'explore', query: '#' + el.dataset.tag });
ACTIONS['ptab'] = (el) => { S.route.ptab = el.dataset.tab; renderWorld(); };

// ---------- shell ----------

function renderWorld() {
  const w = curWorld();
  if (!w) return go({ screen: 'menu', tab: 'worlds' });
  Theme.sync(); // whoever you play may have changed
  if (S.enteredWorld !== w.id) {
    S.enteredWorld = w.id;
    syncPlayAs(w);
    S.seenSq = new Set(w.squawks.map((s) => s.id));
    S.feedCutoff = Date.now();
    w.lastOpened = Date.now();
    Store.save();
    setTimeout(() => { if (inWorld(w.id)) Life.onEnter(w); }, 250);
  }
  const app = $('#app');
  app.className = '';
  app.innerHTML = `
  <div class="x view-${esc(S.route.view || 'home')}">
    <header class="x-nav">${navHTML(w)}</header>
    <main class="x-main">${centerHTML(w)}<div id="typing" class="typing"></div></main>
    <aside class="x-side">
      ${drawerHeadHTML(w)}
      <div class="side-search">${I.search}<input id="side-q" placeholder="Search ${esc(w.name)}" value=""></div>
      <div id="side-dyn"></div>
    </aside>
    <div class="m-backdrop" data-act="drawer"></div>
    ${tabBarHTML()}
    <button class="fab" data-act="compose-modal" title="Squawk">${I.feather}</button>
    <button class="undo-fab" id="undo-fab" data-act="undo" hidden>${I.undo}<span>Undo</span></button>
  </div>`;
  refreshWorld();
  for (const cid of ['home', 'reply']) if (S.compose[cid]) updateComposer(cid); // fit saved drafts
  updateTyping();
  if (S.route.view === 'notifications') markNotificationsRead(w);
  if (S.route.view === 'log') markLogRead(w);
  if (S.route.focusReply) { S.route.focusReply = false; $('[data-composer="reply"] textarea')?.focus(); }
}

function navHTML(w) {
  const v = S.route.view;
  const isMe = v === 'profile' && S.route.profileId === 'user';
  const item = (view, icon, label, on, extra = '') =>
    `<button class="nav-item ${on ? 'on' : ''}" data-act="nav" data-view="${view}">${icon}<span>${label}</span>${extra}</button>`;
  return `
    <button class="logo" data-act="nav-menu" title="Main menu — switch world"><img src="../assets/icon.png" alt="Squawk AI"></button>
    <nav>
      ${item('home', v === 'home' ? I.homeFill : I.home, 'Home', v === 'home')}
      ${item('explore', I.search, 'Explore', v === 'explore')}
      ${item('life', I.life, 'Life', v === 'life')}
      ${item('shop', `<span class="shop-ic">${I.shop}</span>`, 'Shop', v === 'shop')}
      ${item('notifications', I.bell, 'Notifications', v === 'notifications', '<span class="badge" data-badge="notif"></span>')}
      ${item('messages', I.mail, 'Messages', v === 'messages', '<span class="badge" data-badge="dm"></span>')}
      ${item('log', I.log, 'Log', v === 'log', '<span class="badge" data-badge="log"></span>')}
      ${item('bookmarks', v === 'bookmarks' ? I.bookmarkFill : I.bookmark, 'Bookmarks', v === 'bookmarks')}
      <button class="nav-item ${isMe ? 'on' : ''}" data-act="profile" data-pid="user">${I.user}<span>Profile</span></button>
      <button class="nav-item" data-act="edit-world" data-id="${w.id}">${I.sliders}<span>World settings</span></button>
      <button class="nav-item" data-act="theme-open">${I.palette}<span>Theme</span></button>
      <button class="nav-item" data-act="nav-menu">${I.grid}<span>Main menu</span></button>
      <button class="nav-item undo-nav" id="undo-nav" data-act="undo" hidden>${I.undo}<span>Undo</span></button>
    </nav>
    <button class="btn primary squawk-btn" data-act="compose-modal"><span class="lbl">Squawk</span>${I.feather}</button>
    <div class="nav-user" data-act="profile" data-pid="user">
      ${avatarHTML(author(w, 'user'), 40)}
      <div class="nav-user-txt"><b>${esc(w.user.name)}</b><span>@${esc(w.user.handle)}</span></div>
      <div class="nav-world" title="Current world">${esc(w.name)}</div>
    </div>`;
}

function header(title, sub = '', back = false) {
  return `<div class="col-head">${back ? `<button class="icon-btn" data-act="back" title="Back">${I.back}</button>` : menuButtonHTML()}<div><h2>${esc(title)}</h2>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>`;
}

function centerHTML(w) {
  const r = S.route;
  switch (r.view) {
    case 'explore':
      return `<div class="col-head search-head">${S.stack.length ? `<button class="icon-btn" data-act="back">${I.back}</button>` : menuButtonHTML()}
        <div class="search-box">${I.search}<input id="explore-q" placeholder="Search squawks, #tags and characters" value="${esc(r.query || '')}"></div></div>
        <div id="list"></div>`;
    case 'notifications':
      return `${header('Notifications', w.name)}<div id="list"></div>`;
    case 'log':
      return `${header('Log', 'How characters feel about what you do')}<div id="list"></div>`;
    case 'life':
      return `${header('Life', `@${w.user.handle} in ${w.name}`)}<div id="list"></div>`;
    case 'shop':
      return `${header('Shop', w.name)}<div id="list"></div>`;
    case 'messages':
      return r.groupId ? groupChatShellHTML(w, r.groupId) : r.dmId ? dmChatShellHTML(w, r.dmId) : `${header('Messages', w.name)}<div id="list"></div>`;
    case 'bookmarks':
      return `${header('Bookmarks', '@' + w.user.handle)}<div id="list"></div>`;
    case 'profile': {
      const a = author(w, r.profileId);
      return `${header(a.name, `${w.squawks.filter((s) => s.authorId === r.profileId).length} squawks`, true)}<div id="dyn-top"></div><div id="list"></div>`;
    }
    case 'thread':
      return `${header('Squawk', '', true)}<div id="dyn-top"></div>
        ${findSq(w, r.threadId) ? composerHTML(w, 'reply', 'Squawk your reply', r.threadId) : ''}
        <div id="list"></div>`;
    default:
      return `${header('Home', w.name)}
        <div id="stories"></div>
        <div id="life-banner"></div>
        ${composerHTML(w, 'home', "What's happening?", null)}
        <button id="newpill" class="newpill" data-act="show-new" hidden></button>
        <div id="list"></div>`;
  }
}

// ---------- undo ----------

function updateUndoButtons() {
  const last = S.route.screen === 'world' && Undo.last(curWorld());
  for (const el of [$('#undo-nav'), $('#undo-fab')]) {
    if (!el) continue;
    el.hidden = !last;
    if (last) el.title = `Undo ${last.label}`;
  }
}

// Puts the world back to how it was right before your last action.
ACTIONS['undo'] = () => {
  const w = curWorld();
  const evId = S.eventId;
  const e = w && Undo.undo(w);
  if (!e) return;
  closeModal();
  if (S.route.view === 'thread' && !findSq(curWorld(), S.route.threadId)) { S.route = S.stack.pop() || { screen: 'world', worldId: w.id, view: 'home' }; }
  renderWorld();
  // Undoing a move in an event or quest keeps you in it.
  if (evId && curWorld().events.some((x) => x.id === evId && x.turns.length)) { S.eventId = evId; drawEvent(); }
  toast(`Undid ${e.label}`, 'ok');
};

// Re-render everything that depends on data, leaving inputs alone.
function refreshWorld() {
  const w = curWorld();
  if (!w || S.route.screen !== 'world') return;
  const r = S.route;
  const list = $('#list');
  const top = $('#dyn-top');
  if (r.view === 'home') {
    if (window.scrollY < 80) S.feedCutoff = Date.now();
    list.innerHTML = homeFeed(w);
    $('#stories').innerHTML = storiesRowHTML(w);
    $('#life-banner').innerHTML = lifeBannerHTML(w) + liveBannerHTML(w);
    const fresh = w.squawks.filter((s) => !s.parentId && s.authorId !== 'user' && s.createdAt > S.feedCutoff);
    const pill = $('#newpill');
    pill.hidden = !fresh.length;
    pill.innerHTML = `<span class="stack">${[...new Set(fresh.map((s) => s.authorId))].slice(0, 3).map((id) => avatarHTML(author(w, id), 22)).join('')}</span> Show ${fresh.length} new squawk${fresh.length === 1 ? '' : 's'}`;
  } else if (r.view === 'explore') list.innerHTML = exploreHTML(w, r.query || '');
  else if (r.view === 'notifications') list.innerHTML = notificationsHTML(w);
  else if (r.view === 'log') list.innerHTML = logHTML(w);
  else if (r.view === 'life') list.innerHTML = lifeHTML(w, r.ltab || 'you');
  else if (r.view === 'shop') { openShop(w); list.innerHTML = shopHTML(w); }
  else if (r.view === 'messages') { if (r.groupId) refreshGroupChat(w, r.groupId); else if (r.dmId) refreshDmChat(w, r.dmId); else list.innerHTML = groupRowsHTML(w) + dmListHTML(w); }
  else if (r.view === 'bookmarks') list.innerHTML = feedList(w, w.squawks.filter((s) => s.bookmarked).reverse(), 'Save squawks for later', 'Bookmark squawks to find them here.');
  else if (r.view === 'profile') { top.innerHTML = profileTopHTML(w, r.profileId); list.innerHTML = profileListHTML(w, r.profileId, r.ptab); }
  else if (r.view === 'thread') { top.innerHTML = threadTopHTML(w, r.threadId); list.innerHTML = childrenOf(w, r.threadId).map((s) => squawkHTML(w, s)).join(''); }

  $('#side-dyn').innerHTML = sideHTML(w);
  updateUndoButtons();
  const unread = w.notifications.filter((n) => !n.read).length;
  setBadge('notif', unread);
  const logUnread = w.log.filter((l) => !l.read).length;
  setBadge('log', logUnread);
  const dmUnread = unreadDms(w) + unreadGroups(w);
  setBadge('dm', dmUnread);
  document.title = `${unread + dmUnread ? `(${unread + dmUnread}) ` : ''}${w.name} / Squawk AI`;
}

ACTIONS['show-new'] = () => {
  userActed(curWorld());
  S.feedCutoff = Date.now();
  window.scrollTo({ top: 0 });
  refreshWorld();
};

// ---------- squawk cards ----------

function actionsHTML(sq, replies, big = false) {
  return `
  <div class="sq-actions ${big ? 'big' : ''}">
    <button class="act reply" data-act="reply" data-id="${sq.id}" title="Reply">${I.reply}<span>${replies ? fmtCount(replies) : ''}</span></button>
    <button class="act rs ${sq.resquawked ? 'on' : ''}" data-act="resquawk" data-id="${sq.id}" title="Resquawk">${I.resquawk}<span>${sq.resquawks ? fmtCount(sq.resquawks) : ''}</span></button>
    <button class="act like ${sq.liked ? 'on' : ''}" data-act="like" data-id="${sq.id}" title="Like">${sq.liked ? I.heartFill : I.heart}<span>${sq.likes ? fmtCount(sq.likes) : ''}</span></button>
    <button class="act views" data-act="open" data-id="${sq.id}" title="Views">${I.views}<span>${sq.views ? fmtCount(sq.views) : ''}</span></button>
    <span class="act-right">
      <button class="act bm ${sq.bookmarked ? 'on' : ''}" data-act="bookmark" data-id="${sq.id}" title="Bookmark">${sq.bookmarked ? I.bookmarkFill : I.bookmark}</button>
      <button class="act share" data-act="share" data-id="${sq.id}" title="Copy text">${I.share}</button>
    </span>
  </div>`;
}

function squawkHTML(w, sq, { chained = false, label = '' } = {}) {
  const a = author(w, sq.authorId);
  const parent = sq.parentId && findSq(w, sq.parentId);
  const pa = parent && author(w, parent.authorId);
  const showReplying = parent && !chained && S.route.threadId !== sq.parentId;
  const fresh = S.seenSq && !S.seenSq.has(sq.id);
  S.seenSq?.add(sq.id);
  return `
  <article class="sq ${chained ? 'chained' : ''} ${fresh ? 'sq-in' : ''}" data-act="open" data-id="${sq.id}">
    ${label ? `<div class="sq-label">${label}</div>` : ''}
    <div class="sq-row">
      <div class="sq-left">${avatarHTML(a, 40, true)}${chained ? '<div class="thread-line"></div>' : ''}</div>
      <div class="sq-body">
        <div class="sq-head">
          <a class="who" data-act="profile" data-pid="${a.id}">${nameHTML(a)}</a>
          <span class="handle">@${esc(a.handle)}</span><span class="sep">·</span>
          <span class="time" title="${esc(fullDate(sq.createdAt))}">${timeAgo(sq.createdAt)}</span>
          <button class="icon-btn more" data-act="more" data-id="${sq.id}" title="More">${I.more}</button>
        </div>
        ${showReplying ? `<div class="replying">Replying to <a data-act="profile" data-pid="${pa.id}">@${esc(pa.handle)}</a></div>` : ''}
        ${sq.text ? `<div class="sq-text">${richText(sq.text)}</div>` : ''}
        ${sq.image ? `<div class="sq-media"><img src="${sq.image}" data-act="lightbox" data-id="${sq.id}" alt=""></div>` : ''}
        ${actionsHTML(sq, replyCount(w, sq.id))}
      </div>
    </div>
  </article>`;
}

function focalHTML(w, sq) {
  const a = author(w, sq.authorId);
  const parent = sq.parentId && findSq(w, sq.parentId);
  return `
  <article class="focal">
    <div class="focal-head">
      ${avatarHTML(a, 44, true)}
      <div class="focal-who"><a class="who" data-act="profile" data-pid="${a.id}">${nameHTML(a)}</a><span class="handle">@${esc(a.handle)}</span></div>
      <button class="icon-btn more" data-act="more" data-id="${sq.id}">${I.more}</button>
    </div>
    ${parent ? `<div class="replying">Replying to <a data-act="profile" data-pid="${parent.authorId}">@${esc(author(w, parent.authorId).handle)}</a></div>` : ''}
    ${sq.text ? `<div class="focal-text">${richText(sq.text)}</div>` : ''}
    ${sq.image ? `<div class="sq-media"><img src="${sq.image}" data-act="lightbox" data-id="${sq.id}" alt=""></div>` : ''}
    <div class="focal-time">${esc(fullDate(sq.createdAt))} · <b>${fmtCount(sq.views)}</b> Views</div>
    ${actionsHTML(sq, replyCount(w, sq.id), true)}
  </article>`;
}

function threadTopHTML(w, id) {
  const sq = findSq(w, id);
  if (!sq) return `<div class="empty-state"><h3>This squawk was deleted</h3><button class="btn ghost" data-act="back">Go back</button></div>`;
  return ancestors(w, sq).map((s) => squawkHTML(w, s, { chained: true })).join('') + focalHTML(w, sq);
}

function feedList(w, sqs, emptyTitle, emptyText) {
  if (!sqs.length) return `<div class="empty-state"><h3>${esc(emptyTitle)}</h3><p>${esc(emptyText)}</p></div>`;
  return sqs.slice(0, 300).map((s) => squawkHTML(w, s)).join('');
}

// When the world has made its AI squawks for now, it waits for you. Said at the top of the feed,
// since on phones the right column (which also says it) is tucked away in the menu.
function waitNoticeHTML(w) {
  if (budgetLeft(w) || !activeProvider()) return '';
  return `<div class="notice wait-notice">${I.pause}<div><b>The world is waiting for you.</b> ${w.aiSinceUser} AI squawks since you last did something. Post, reply or like something, or <a data-act="continue-world">let it keep going</a>.</div></div>`;
}

function homeFeed(w) {
  const sqs = w.squawks.filter((s) => !s.parentId && (s.createdAt <= S.feedCutoff || s.authorId === 'user')).reverse();
  if (sqs.length) return waitNoticeHTML(w) + feedList(w, sqs);
  const chars = worldChars(w);
  return `<div class="empty-state">
    <img class="empty-crow" src="../assets/icon.png" alt="">
    <h3>Welcome to ${esc(w.name)}</h3>
    ${chars.length
      ? `<p>It's quiet… ${chars.slice(0, 3).map((c) => esc(c.name)).join(', ')}${chars.length > 3 ? ' and others' : ''} haven't squawked yet. Post something or wake them up.</p>
         <button class="btn primary" data-act="wake">${I.sparkle}<span>Wake up the world</span></button>`
      : `<p>This world has no characters yet.</p><button class="btn primary" data-act="edit-world" data-id="${w.id}">Add characters</button>`}
  </div>`;
}

// ---------- explore / notifications / profile ----------

function trends(w) {
  const counts = new Map();
  for (const s of w.squawks.slice(-400)) {
    for (const m of s.text.matchAll(/(?:^|[^\w&])#([\p{L}\p{N}_]+)/gu)) {
      const k = m[1].toLowerCase();
      const e = counts.get(k) || { tag: m[1], n: 0 };
      e.n++;
      counts.set(k, e);
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n);
}

function charRow(w, c) {
  return `<div class="char-row" data-act="profile" data-pid="${c.id}">
    ${avatarHTML(c, 40)}
    <div class="char-row-txt"><div>${nameHTML(c)}</div><span class="handle">@${esc(c.handle)}</span>${w.bonds?.[c.id]?.status ? `<span class="row-status">${esc(w.bonds[c.id].status)}</span>` : ''}${c.bio ? `<p>${esc(c.bio)}</p>` : ''}</div>
    <button class="btn light sm" data-act="profile" data-pid="${c.id}">View</button>
  </div>`;
}

function exploreHTML(w, query) {
  const q = query.trim().toLowerCase();
  const chars = worldChars(w);
  if (!q) {
    const t = trends(w).slice(0, 10);
    return `
      ${roomsSectionHTML(w)}
      <h3 class="list-title">Trending in ${esc(w.name)}</h3>
      ${t.length ? t.map((x, i) => `<div class="trend" data-act="hashtag" data-tag="${esc(x.tag)}"><span class="muted">${i + 1} · Trending</span><b>#${esc(x.tag)}</b><span class="muted">${x.n} squawk${x.n === 1 ? '' : 's'}</span></div>`).join('') : '<p class="muted pad">No hashtags yet.</p>'}
      <h3 class="list-title">Characters</h3>
      ${chars.map((c) => charRow(w, c)).join('') || '<p class="muted pad">No characters in this world.</p>'}`;
  }
  const people = chars.filter((c) => `${c.name} ${c.handle} ${c.bio}`.toLowerCase().includes(q.replace(/^@/, '')));
  const sqs = w.squawks.filter((s) => s.text.toLowerCase().includes(q)).reverse();
  return `
    ${people.length ? `<h3 class="list-title">People</h3>${people.map((c) => charRow(w, c)).join('')}` : ''}
    <h3 class="list-title">Squawks</h3>
    ${feedList(w, sqs, `No results for “${query}”`, 'Try searching for something else.')}`;
}

function notificationsHTML(w) {
  const ns = [...w.notifications].reverse().slice(0, 200);
  if (!ns.length) return `<div class="empty-state"><h3>Nothing to see here — yet</h3><p>Likes, replies and @mentions from characters show up here.</p></div>`;
  // Likes and resquawks of the same squawk become one row ("Edgar and 13 others liked…"),
  // placed where the newest of them is.
  const rows = [];
  const groups = new Map();
  for (const n of ns) {
    if (n.type !== 'like' && n.type !== 'resquawk') { rows.push(n); continue; }
    const key = `${n.type}:${n.squawkId}`;
    let g = groups.get(key);
    if (!g) { g = { group: true, type: n.type, squawkId: n.squawkId, createdAt: n.createdAt, read: true, actorIds: [] }; groups.set(key, g); rows.push(g); }
    if (!g.actorIds.includes(n.actorId)) g.actorIds.push(n.actorId);
    if (!n.read) g.read = false;
  }
  return rows.map((n) => {
    const sq = findSq(w, n.squawkId);
    if (!sq) return '';
    if (!n.group) {
      return `<div class="notif-wrap ${n.read ? '' : 'unread'}">${squawkHTML(w, sq, { label: n.type === 'mention' ? `${I.bell}<span>Mentioned you</span>` : '' })}</div>`;
    }
    const like = n.type === 'like';
    const a = author(w, n.actorIds[0]);
    // Everyone counts, not only the accounts that sent a notification (your own like doesn't).
    const total = Math.max(n.actorIds.length, like ? sq.likes - (sq.liked ? 1 : 0) : sq.resquawks - (sq.resquawked ? 1 : 0));
    const others = total - 1;
    const shown = n.actorIds.slice(0, 10);
    return `<div class="notif ${n.read ? '' : 'unread'}" data-act="open" data-id="${sq.id}">
      ${like ? `<span class="n-ic like">${I.heartFill}</span>` : `<span class="n-ic rs">${I.resquawk}</span>`}
      <div class="notif-body">
        <div class="n-avs">${shown.map((id) => avatarHTML(author(w, id), 32, true)).join('')}</div>
        <p><b>${esc(a.name)}</b>${others > 0 ? ` and ${fmtCount(others)} other${others === 1 ? '' : 's'}` : ''} ${like ? 'liked' : 'resquawked'} your ${sq.parentId ? 'reply' : 'squawk'} <span class="muted">· ${timeAgo(n.createdAt)}</span></p>
        <p class="muted">${esc(sq.text.slice(0, 200)) || '[image]'}</p>
      </div>
    </div>`;
  }).join('');
}

function markNotificationsRead(w) {
  if (!w.notifications.some((n) => !n.read)) return;
  setTimeout(() => {
    for (const n of w.notifications) n.read = true;
    Store.save();
    setBadge('notif', 0);
    document.title = `${w.name} / Squawk AI`;
  }, 1200);
}

function profileTopHTML(w, pid) {
  const a = author(w, pid);
  if (a.missing) return `<div class="empty-state"><h3>This account doesn't exist</h3></div>`;
  const isUser = pid === 'user';
  const isChar = !isUser && !a.npc && pid !== 'self'; // 'self': your own profile while you play someone else
  const chars = worldChars(w);
  const following = isUser ? chars.length : a.following;
  const followers = isUser ? w.user.followers || 0 : a.followers;
  const tabs = [['squawks', 'Squawks'], ['replies', 'Replies'], ...(isUser ? [['likes', 'Likes']] : []), ...(isChar ? [['life', 'Life'], ['memories', 'Memories'], ['events', 'Events']] : [])];
  const dead = isChar && isDead(w, a.id);
  return `
  <div class="profile">
    <div class="banner" style="--c:${esc(a.color)}">${a.banner ? `<img src="${a.banner}" alt="">` : ''}</div>
    <div class="profile-row">
      <div class="profile-av">${avatarHTML(a, 134)}</div>
      <div class="profile-btns">${isUser
        ? (w.playAs ? `<button class="btn outline" data-act="edit-char" data-id="${w.playAs}">Edit character</button>` : `<button class="btn outline" data-act="edit-profile">Edit profile</button>`)
        : isChar && dead ? `<button class="btn outline" data-act="edit-char" data-id="${a.id}">Edit character</button>`
        : isChar
          ? `<button class="icon-btn outline-ic" data-act="event-with" data-id="${a.id}" title="Start an event with ${esc(a.name)}">${I.sparkle}</button>
             <button class="icon-btn outline-ic" data-act="open-dm" data-id="${a.id}" title="Message">${I.mail}</button>
             <button class="btn outline" data-act="edit-char" data-id="${a.id}">Edit character</button>`
          : pid === 'self' ? `<span class="pill">Your own profile</span>` : `<span class="pill">NPC</span>`}</div>
    </div>
    <div class="profile-name">${nameHTML(a)}${dead ? `<span class="pill bad">${I.candle}Died</span>` : ''}</div>
    <div class="handle">@${esc(a.handle)}</div>
    ${dead ? `<p class="dead-line">${esc(w.dead[a.id].cause)}</p>` : isChar ? statusBarHTML(w, a) : ''}
    ${a.bio ? `<p class="profile-bio">${richText(a.bio)}</p>` : ''}
    ${(isChar || (isUser && w.playAs)) && charRole(w, isUser ? w.playAs : a.id) ? `<p class="profile-role"><b>In ${esc(w.name)}:</b> ${esc(charRole(w, isUser ? w.playAs : a.id))}</p>` : ''}
    ${isUser ? profileLifeHTML(w) : isChar ? charStatsHTML(w, a.id) : ''}
    <div class="profile-meta muted">${I.calendar}<span>${joinedDate(isUser ? w.createdAt : a.createdAt)}</span></div>
    <div class="profile-counts"><span><b>${fmtCount(following)}</b> Following</span><span><b>${fmtCount(followers)}</b> Followers</span>${isUser || isChar ? `<span class="cash-text">${I.cash}<b>${esc(fmtCash(w, cashOf(w, isUser ? 'user' : a.id)))}</b></span>` : ''}</div>
    ${isChar ? relationshipRowHTML(w, a) : ''}
  </div>
  <div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${S.route.ptab === k ? 'on' : ''}" data-act="ptab" data-tab="${k}"><span>${l}</span></button>`).join('')}</div>`;
}

function profileListHTML(w, pid, tab) {
  if (author(w, pid).missing) return '';
  const name = author(w, pid).name;
  if (tab === 'events') return eventsListHTML(w, pid);
  if (tab === 'life' && getChar(pid)) return charLifeHTML(w, getChar(pid));
  if (tab === 'memories' && getChar(pid)) return memoriesHTML(w, getChar(pid));
  if (tab === 'likes') return feedList(w, w.squawks.filter((s) => s.liked).reverse(), 'No likes yet', 'Tap the heart on any squawk.');
  if (tab === 'replies') return feedList(w, w.squawks.filter((s) => s.authorId === pid && s.parentId).reverse(), 'No replies yet', `${name} hasn't replied to anyone.`);
  return feedList(w, w.squawks.filter((s) => s.authorId === pid && !s.parentId).reverse(), 'No squawks yet', `When ${pid === 'user' ? 'you squawk' : name + ' squawks'}, it'll show up here.`);
}

// ---------- right column ----------

function sideHTML(w) {
  const p = activeProvider();
  const chars = worldChars(w);
  const ix = w.interaction;
  const t = trends(w).slice(0, 5);
  const status = !p
    ? `<p class="err-text">No AI connection. <a data-act="nav-menu-conn">Set one up</a></p>`
    : !budgetLeft(w)
      ? `<p class="wait-text">Waiting for you: ${w.aiSinceUser} AI squawks since you last did something. Post, reply, like, or press Continue.</p><button class="btn light sm" data-act="continue-world">Continue</button>`
    : S.autoPaused
      ? `<p class="err-text">Paused after errors: ${esc(S.autoPaused)}</p><button class="btn light sm" data-act="resume-auto">Resume</button>`
      : `<p class="muted">${esc(p.name)} · ${esc(p.model)}${p.vision ? ' · sees images' : ''}</p>`;
  return `
    <section class="side-card">
      <div class="side-world" style="--c:${esc(w.color)}">${w.banner ? `<img class="side-banner" src="${w.banner}" alt="">` : ''}${worldIconHTML(w, 40)}<h3>${esc(w.name)}${isBranched(w) ? `<small class="side-branch">${I.branch}${esc(w.branch.name)}</small>` : ''}</h3></div>
      <p class="side-desc">${esc(w.description || 'No description.')}</p>
      <button class="btn sm event-btn" data-act="event">${I.sparkle}<span>Start an event</span></button>
    </section>
    <section class="side-card">
      <h3>World activity</h3>
      <div class="activity-row">
        <select data-act-change="activity">${Object.entries(ACTIVITY).map(([k, v]) => `<option value="${k}" ${ix.activity === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
        <button class="btn primary sm" data-act="nudge" ${worldActors(w).length ? '' : 'disabled'}>${I.feather}<span>Let them squawk</span></button>
      </div>
      ${status}
    </section>
    ${t.length ? `<section class="side-card"><h3>Trends in ${esc(w.name)}</h3>${t.map((x) => `<div class="trend" data-act="hashtag" data-tag="${esc(x.tag)}"><b>#${esc(x.tag)}</b><span class="muted">${x.n} squawk${x.n === 1 ? '' : 's'}</span></div>`).join('')}</section>` : ''}
    <section class="side-card">
      <h3>Who's here</h3>
      ${chars.map((c) => charRow(w, c)).join('') || (everyoneDied(w)
        ? `<p class="muted">Everyone here has died. You can only play as yourself now, or add other characters.</p><button class="btn ghost sm" data-act="add-chars" data-id="${w.id}">${I.plus}<span>Add characters</span></button>`
        : '<p class="muted">No characters yet.</p>')}
      ${worldNpcs(w).length ? `<div class="muted npc-line"><span class="stack">${worldNpcs(w).slice(0, 5).map((n) => avatarHTML(n, 22, true)).join('')}</span> + ${worldNpcs(w).length} NPCs</div>` : ''}
      <button class="link-btn" data-act="edit-world" data-id="${w.id}">Manage characters</button>
    </section>
    <footer class="side-foot">Squawk AI · characters are AI-generated fiction</footer>`;
}

ACTIONS['nav-menu-conn'] = () => { S.stack = []; go({ screen: 'menu', tab: 'connections' }); };
ACTIONS['nudge'] = () => { userActed(curWorld()); Engine.tick(curWorld().id); };
ACTIONS['continue-world'] = () => { userActed(curWorld()); Activity.schedule(); refreshWorld(); };
ACTIONS['wake'] = () => Engine.wake(curWorld().id);
ACTIONS['resume-auto'] = () => { S.autoPaused = null; Activity.failures = 0; Activity.schedule(); refreshWorld(); };

// ---------- typing indicator ----------

function updateTyping() {
  const el = $('#typing');
  const w = curWorld();
  if (!el || !w) return;
  if (S.route.view === 'messages' && S.route.groupId) updateGroupTyping(w);
  else if (S.route.view === 'messages' && S.route.dmId) updateDmTyping(w);
  const ids = Engine.typingIn(w.id).filter((id) => !id.startsWith('dm:'));
  const list = $('#list');
  $('#typing-skel')?.remove();
  if (ids.length && list && S.route.view === 'home') {
    const a = author(w, ids[0]);
    list.insertAdjacentHTML('afterbegin', `<div id="typing-skel" class="skel">${avatarHTML(a, 40)}<div><b>${esc(a.name)}</b><span class="muted"> is writing…</span><i></i><i></i></div></div>`);
  }
  if (!ids.length) { el.classList.remove('on'); return; }
  const names = ids.map((id) => author(w, id).name);
  const text = names.length === 1 ? `${names[0]} is squawking` : names.length === 2 ? `${names[0]} and ${names[1]} are squawking` : `${names.length} characters are squawking`;
  el.innerHTML = `<span class="stack">${ids.slice(0, 3).map((id) => avatarHTML(author(w, id), 22)).join('')}</span><span>${esc(text)}</span><span class="dots"><i></i><i></i><i></i></span>`;
  el.classList.add('on');
}

// ---------- squawk actions ----------

function sqFromEl(el) { return findSq(curWorld(), el.dataset.id); }

ACTIONS['like'] = (el) => {
  userActed(curWorld());
  const sq = sqFromEl(el);
  Undo.mark(curWorld(), sq.liked ? 'your unlike' : 'your like');
  sq.liked = !sq.liked;
  sq.likes = Math.max(0, sq.likes + (sq.liked ? 1 : -1));
  Store.save();
  refreshWorld();
  if (sq.liked) for (const b of $$(`[data-act="like"][data-id="${sq.id}"]`)) b.classList.add('burst');
};
ACTIONS['resquawk'] = (el) => {
  userActed(curWorld());
  const sq = sqFromEl(el);
  Undo.mark(curWorld(), sq.resquawked ? 'your un-resquawk' : 'your resquawk');
  sq.resquawked = !sq.resquawked;
  sq.resquawks = Math.max(0, sq.resquawks + (sq.resquawked ? 1 : -1));
  Store.save();
  refreshWorld();
};
ACTIONS['bookmark'] = (el) => {
  const sq = sqFromEl(el);
  sq.bookmarked = !sq.bookmarked;
  Store.save();
  toast(sq.bookmarked ? 'Added to Bookmarks' : 'Removed from Bookmarks');
  refreshWorld();
};
ACTIONS['share'] = async (el) => {
  const sq = sqFromEl(el);
  await navigator.clipboard.writeText(sq.text);
  toast('Copied to clipboard');
};
ACTIONS['reply'] = (el) => {
  if (S.route.view === 'thread' && S.route.threadId === el.dataset.id) return $('[data-composer="reply"] textarea')?.focus();
  nav({ view: 'thread', threadId: el.dataset.id, focusReply: true });
};
ACTIONS['lightbox'] = (el) => lightbox(el.src);

ACTIONS['more'] = (el) => {
  const w = curWorld();
  const sq = sqFromEl(el);
  const c = getActor(w, sq.authorId);
  const items = [{ label: 'Copy text', icon: I.share, run: () => navigator.clipboard.writeText(sq.text).then(() => toast('Copied')) }];
  if (c) items.push({ label: 'Regenerate squawk', icon: I.refresh, run: () => Engine.regenerate(w.id, sq.id) });
  if (c && !c.npc) items.push({ label: `Edit ${c.name}`, icon: I.edit, run: () => ACTIONS['edit-char']({ dataset: { id: c.id } }) });
  items.push({
    label: 'Delete squawk', icon: I.trash, danger: true,
    run: async () => {
      const n = replyCount(w, sq.id);
      if (!(await confirmBox(n ? `Delete this squawk and its replies?` : 'Delete this squawk?'))) return;
      Undo.mark(w, 'deleting that squawk');
      deleteSquawk(w, sq.id);
      if (S.route.view === 'thread' && !findSq(w, S.route.threadId)) ACTIONS.back();
      else refreshWorld();
    },
  });
  openPopover(el, items);
};

// ---------- composer ----------

function composerHTML(w, cid, placeholder, parentId) {
  const d = (S.compose[cid] ||= { text: '', image: null });
  const vision = canSeeImages();
  return `
  <div class="composer" data-composer="${cid}" data-parent="${parentId || ''}">
    ${avatarHTML(author(w, 'user'), 40)}
    <div class="composer-main">
      <textarea data-composer-text="${cid}" rows="${cid === 'modal' ? 3 : 1}" placeholder="${esc(placeholder)}" maxlength="${MAX_LEN + 200}">${esc(d.text)}</textarea>
      <div class="composer-img">${composerImgHTML(cid)}</div>
      <div class="composer-bar">
        <button class="icon-btn accent" data-act="compose-img" data-cid="${cid}" ${vision ? '' : 'disabled'}
          title="${vision ? 'Add an image' : "Your AI connection can't see images — enable a vision model to upload"}">${I.image}</button>
        <span class="grow"></span>
        <span class="counter" data-counter="${cid}"></span>
        <button class="btn primary sm" data-act="compose-send" data-cid="${cid}" ${d.text.trim() || d.image ? '' : 'disabled'}>${parentId ? 'Reply' : 'Squawk'}</button>
      </div>
    </div>
  </div>`;
}

function composerImgHTML(cid) {
  const img = S.compose[cid]?.image;
  return img ? `<div class="img-prev"><img src="${img}" alt=""><button class="icon-btn rm" data-act="compose-rm-img" data-cid="${cid}" title="Remove">${I.x}</button></div>` : '';
}

function updateComposer(cid) {
  const d = S.compose[cid];
  const box = $(`[data-composer="${cid}"]`);
  if (!box || !d) return;
  const len = d.text.trim().length;
  const counter = box.querySelector('[data-counter]');
  counter.textContent = len > MAX_LEN - 60 ? MAX_LEN - len : '';
  counter.classList.toggle('over', len > MAX_LEN);
  box.querySelector('[data-act="compose-send"]').disabled = (!len && !d.image) || len > MAX_LEN;
  const ta = box.querySelector('textarea');
  ta.style.height = 'auto';
  ta.style.height = Math.min(ta.scrollHeight, 400) + 'px';
}

ACTIONS['compose-img'] = async (el) => {
  const cid = el.dataset.cid;
  const file = await pickFile();
  if (!file) return;
  try {
    S.compose[cid].image = await readImage(file, 1280);
    $(`[data-composer="${cid}"] .composer-img`).innerHTML = composerImgHTML(cid);
    updateComposer(cid);
  } catch (err) { toast(err.message, 'error'); }
};

ACTIONS['compose-rm-img'] = (el) => {
  const cid = el.dataset.cid;
  S.compose[cid].image = null;
  $(`[data-composer="${cid}"] .composer-img`).innerHTML = '';
  updateComposer(cid);
};

ACTIONS['compose-send'] = (el) => submitComposer(el.dataset.cid);

function submitComposer(cid) {
  const w = curWorld();
  const box = $(`[data-composer="${cid}"]`);
  const d = S.compose[cid];
  const text = d.text.trim();
  if ((!text && !d.image) || text.length > MAX_LEN) return;
  const parentId = box.dataset.parent || null;
  if (parentId && !findSq(w, parentId)) return toast('That squawk was deleted.', 'error');
  const image = d.image;
  Undo.mark(w, parentId ? 'your reply' : 'your squawk', () => { S.compose[cid === 'modal' ? 'home' : cid] = { text, image }; });
  const sq = addSquawk(w, { authorId: 'user', text, image, parentId });
  const spill = cid === 'modal' && S.spill;
  S.spill = null;
  if (spill?.worldId === w.id) Society.spilled(w, spill.secretId, sq); // squawking someone's secret
  S.compose[cid] = { text: '', image: null };
  userActed(w);
  if (cid === 'modal') closeModal();
  else {
    box.querySelector('textarea').value = '';
    box.querySelector('.composer-img').innerHTML = '';
    updateComposer(cid);
  }
  refreshWorld();
  toast(parentId ? 'Your reply was sent' : 'Your squawk was sent');
  Engine.onUserSquawk(w.id, sq);
}

ACTIONS['compose-modal'] = () => {
  const w = curWorld();
  openModal(`<div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button></div>${composerHTML(w, 'modal', "What's happening?", null)}`, { onClose: () => { S.spill = null; } });
  $('[data-composer="modal"] textarea').focus();
  updateComposer('modal');
};

// ---------- edit own profile ----------

ACTIONS['edit-profile'] = () => {
  const w = curWorld();
  S.draft = structuredClone(w.user);
  const draw = () => {
    const html = `
      <div class="modal-head"><button class="icon-btn" data-act="modal-close">${I.x}</button><h2>Edit profile</h2><span class="grow"></span><button class="btn light sm" data-act="save-profile">Save</button></div>
      <div class="modal-body">
        ${avatarPicker('avatar', S.draft)}
        ${field('Name', 'name', { max: 50 })}
        ${field('Handle', 'handle', { max: 20 })}
        ${field('Bio', 'bio', { type: 'textarea', rows: 3, hint: 'Characters know this about you.' })}
      </div>`;
    if ($('#modal-root .modal')) $('#modal-root .modal').innerHTML = html;
    else openModal(html, { onClose: () => { S.modalRedraw = null; S.draft = null; } });
  };
  S.modalRedraw = draw;
  draw();
};

ACTIONS['save-profile'] = () => {
  const w = curWorld();
  const d = S.draft;
  d.name = d.name.trim() || 'You';
  d.handle = cleanHandle(d.handle);
  if (!d.handle) return toast('Pick a handle (letters, numbers, _).', 'error');
  if (worldChars(w).some((c) => c.handle.toLowerCase() === d.handle.toLowerCase())) return toast(`@${d.handle} is a character's handle.`, 'error');
  w.user = { ...w.user, ...d };
  Store.save();
  closeModal();
  renderWorld();
};

// ---------- log ----------

function logHTML(w) {
  if (!w.log.length) return `<div class="empty-state"><h3>Nothing logged yet</h3><p>Every time you squawk, reply, message someone or finish an event, each character's change in feelings, new status and private thought shows up here.</p></div>`;
  return [...w.log].reverse().map((l) => {
    const dmWith = l.kind === 'dm' && (getChar(l.dmId) || author(w, l.dmId));
    const group = l.kind === 'group' && w.groups.find((g) => g.id === l.groupId);
    const label = l.label || (l.kind === 'event' ? 'You finished an event' : l.kind === 'reply' ? 'You replied' : dmWith ? `You messaged ${dmWith.name}` : l.kind === 'group' ? `You wrote in ${group ? Groups.groupName(w, group) : 'a group chat'}` : l.kind === 'room' ? 'You spoke in a live room' : 'You squawked');
    const quoted = !l.label || l.kind === 'viral' || l.kind === 'cancel';
    const icon = { event: I.sparkle, quest: I.quest, dm: I.mail, nap: I.moon, activity: I.life, card: I.cards, action: I.heart, viral: I.views, cancel: I.x, comeback: I.refresh,
      secret: I.lock, favor: I.favor, shop: I.shop, meddle: I.bolt, goal: I.quest, place: I.pin, revive: I.sparkle, death: I.candle, group: I.group, room: I.live }[l.kind] || I.feather;
    const statChips = STATS.filter((x) => l.stats?.[x.k]).map((x) => `<span class="delta ${l.stats[x.k] > 0 ? 'pos' : 'neg'}">${l.stats[x.k] > 0 ? '+' : ''}${l.stats[x.k]} ${x.label}</span>`).join('');
    const link = l.eventId ? `data-act="view-event" data-id="${l.eventId}"` : group ? `data-act="open-group" data-id="${group.id}"` : l.dmId ? `data-act="open-dm" data-id="${l.dmId}"` : findSq(w, l.squawkId) ? `data-act="open" data-id="${l.squawkId}"` : '';
    const rows = l.entries.map((e) => {
      const c = getChar(e.charId) || author(w, e.charId);
      const cls = e.delta > 0 ? 'pos' : e.delta < 0 ? 'neg' : 'zero';
      return `
      <div class="log-row">
        ${avatarHTML(c, 36, true)}
        <div class="log-txt">
          <div class="log-name"><b>${esc(c.name)}</b><span class="delta ${cls}">${e.delta > 0 ? '+' : ''}${e.delta}</span><span class="muted">${fmtAffinity(e.affinity ?? (e.score - 50) * 2)} · ${feelingLabel(e.affinity ?? (e.score - 50) * 2)}</span></div>
          ${e.thought ? `<p class="log-thought">"${esc(e.thought)}"</p>` : ''}
          ${e.status ? `<p class="log-status">Status: ${esc(e.status)}</p>` : ''}
        </div>
      </div>`;
    }).join('');
    return `
    <section class="log-entry ${l.read ? '' : 'unread'}">
      <div class="log-head">${icon}<b>${esc(label)}</b>${l.as && (getChar(l.as) || null) ? `<span class="muted">as ${esc(getChar(l.as).name)}</span>` : ''}<span class="muted">· ${timeAgo(l.createdAt)}</span>${l.followers ? `<span class="delta ${l.followers > 0 ? 'pos' : 'neg'}">${l.followers > 0 ? '+' : ''}${l.followers} followers</span>` : ''}${l.cash ? `<span class="delta ${l.cash > 0 ? 'pos' : 'neg'}">${l.cash > 0 ? '+' : '-'}${esc(fmtCash(w, Math.abs(l.cash)))}</span>` : ''}${statChips}</div>
      ${l.text ? `<p class="log-trigger" ${link}>${quoted ? `"${esc(l.text.slice(0, 220))}"` : esc(l.text.slice(0, 400))}</p>` : ''}
      ${rows}
    </section>`;
  }).join('');
}

function markLogRead(w) {
  if (!w.log.some((l) => !l.read)) return;
  setTimeout(() => { for (const l of w.log) l.read = true; Store.save(); refreshWorld(); }, 1500);
}

function statusBarHTML(w, c) {
  const b = bondOf(w, c.id);
  return `<div class="status-bar"><span class="status-label">Status</span><span class="status-text">${b.status ? esc(b.status) : '<span class="muted">No status yet. It changes when you squawk or finish an event.</span>'}</span>${b.updatedAt ? `<span class="muted status-time">${timeAgo(b.updatedAt)}</span>` : ''}</div>`;
}

function worldIconHTML(w, size) {
  const style = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.38)}px;background:${esc(w.color)}`;
  return w.icon ? `<img class="world-icon" style="width:${size}px;height:${size}px" src="${w.icon}" alt="">` : `<span class="world-icon" style="${style}">${esc(initials(w.name))}</span>`;
}

// ---------- phone layout pieces (shown by CSS on narrow screens) ----------

function setBadge(name, n) {
  for (const b of $$(`[data-badge="${name}"]`)) { b.textContent = n > 99 ? '99+' : n || ''; b.hidden = !n; }
}

function menuButtonHTML() {
  const w = curWorld();
  return w ? `<button class="m-menu" data-act="drawer" title="Menu">${avatarHTML(author(w, 'user'), 32)}</button>` : '';
}

function drawerHeadHTML(w) {
  const link = (act, icon, label, extra = '') => `<button class="m-link" data-act="${act}" ${extra}>${icon}<span>${label}</span></button>`;
  return `
    <div class="m-drawer-head">
      <div class="m-user" data-act="profile" data-pid="user">
        ${avatarHTML(author(w, 'user'), 44)}
        <div><b>${esc(w.user.name)}</b><span>@${esc(w.user.handle)}</span></div>
      </div>
      <div class="m-world">${worldIconHTML(w, 22)}<span>${esc(w.name)}</span></div>
      <nav class="m-links">
        ${link('profile', I.user, 'Profile', 'data-pid="user"')}
        ${link('nav', `<span class="shop-ic">${I.shop}</span>`, 'Shop', 'data-view="shop"')}
        ${link('nav', I.bookmark, 'Bookmarks', 'data-view="bookmarks"')}
        ${link('edit-world', I.sliders, 'World settings', `data-id="${w.id}"`)}
        ${link('theme-open', I.palette, 'Theme')}
        ${link('nav-menu', I.grid, 'Main menu · switch world')}
      </nav>
    </div>`;
}

function tabBarHTML() {
  const v = S.route.view;
  const tab = (view, icon, iconOn, badge = '') =>
    `<button class="m-tab ${v === view ? 'on' : ''}" data-act="nav" data-view="${view}">${v === view ? iconOn : icon}${badge ? `<span class="badge" data-badge="${badge}" hidden></span>` : ''}</button>`;
  return `
    <nav class="m-tabs">
      ${tab('home', I.home, I.homeFill)}
      ${tab('explore', I.search, I.search)}
      ${tab('life', I.life, I.life)}
      ${tab('messages', I.mail, I.mail, 'dm')}
      ${tab('notifications', I.bell, I.bell, 'notif')}
      ${tab('log', I.log, I.log, 'log')}
    </nav>`;
}

ACTIONS['drawer'] = () => document.body.classList.toggle('drawer-open');
