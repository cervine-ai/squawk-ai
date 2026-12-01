// Stories: short full-screen posts on a coloured background that disappear after a day.
// Characters post them after big moments (see Engine.react) and now and then on their own.

const STORY_TTL = 24 * 3600e3;
const STORY_SECONDS = 7;

function liveStories(w) {
  return w.stories.filter((s) => Date.now() - s.createdAt < STORY_TTL && (s.authorId === 'user' || getActor(w, s.authorId)));
}

// Authors with live stories: unseen first, then newest.
function storyAuthors(w) {
  const by = new Map();
  for (const s of liveStories(w)) (by.get(s.authorId) || by.set(s.authorId, []).get(s.authorId)).push(s);
  return [...by.entries()]
    .map(([id, list]) => ({ id, list, unseen: list.some((s) => !s.seen), latest: list.at(-1).createdAt }))
    .sort((a, b) => (b.unseen - a.unseen) || (b.latest - a.latest));
}

function storiesRowHTML(w) {
  if (w.interaction.stories === false) return '';
  const authors = storyAuthors(w);
  if (!authors.length) return '';
  return `
    <div class="stories">
      ${authors.map((a) => {
        const who = author(w, a.id);
        return `<button class="story-bubble ${a.unseen ? 'unseen' : ''}" data-act="open-story" data-id="${a.id}">
          <span class="story-ring">${avatarHTML(who, 58)}</span><span class="story-name">${esc(who.name.split(' ')[0])}</span></button>`;
      }).join('')}
    </div>`;
}

ACTIONS['open-story'] = (el) => {
  const w = curWorld();
  const authors = storyAuthors(w).map((a) => a.id);
  const ai = Math.max(0, authors.indexOf(el.dataset.id));
  const list = storyAuthors(w)[ai].list;
  const firstUnseen = list.findIndex((s) => !s.seen);
  S.story = { authors, ai, si: firstUnseen >= 0 ? firstUnseen : 0, comments: false, draft: '' };
  userActed(w);
  drawStory(true);
};

function currentStory(w) {
  const v = S.story;
  if (!v) return null;
  const group = storyAuthors(w).find((a) => a.id === v.authors[v.ai]);
  return group ? { group, story: group.list[clamp(v.si, 0, group.list.length - 1)] } : null;
}

function drawStory(opening = false) {
  const w = curWorld();
  const cur = currentStory(w);
  if (!cur) { closeStory(); return; }
  const { group, story } = cur;
  const a = author(w, story.authorId);
  if (!story.seen) { story.seen = true; Store.save(); }
  const v = S.story;
  const html = `
    <div class="story" style="--a:${story.bg[0]};--b:${story.bg[1]}">
      <div class="story-bars">${group.list.map((s, i) => `<span class="${i < v.si ? 'done' : i === v.si ? 'now' : ''}"><i style="animation-duration:${STORY_SECONDS}s"></i></span>`).join('')}</div>
      <div class="story-head">
        ${avatarHTML(a, 36, true)}
        <div><b>${esc(a.name)}</b><span>${timeAgo(story.createdAt)}</span></div>
        <span class="grow"></span>
        <button class="icon-btn" data-act="story-close" title="Close">${I.x}</button>
      </div>
      <button class="story-tap left" data-act="story-prev" aria-label="Previous"></button>
      <button class="story-tap right" data-act="story-next" aria-label="Next"></button>
      <div class="story-text">${richText(story.text)}</div>
      <div class="story-foot">
        ${v.comments ? `
        <div class="story-comments">
          ${story.comments.length ? story.comments.map((m) => {
            const ma = author(w, m.authorId);
            return `<div class="story-comment">${avatarHTML(ma, 28, true)}<div><b>${esc(ma.name)}</b> ${richText(m.text)}</div></div>`;
          }).join('') : '<p class="muted">No comments yet. Say something.</p>'}
          ${Engine.typingIn(w.id).some((id) => id === story.authorId) ? `<div class="story-comment muted"><span class="dots"><i></i><i></i><i></i></span></div>` : ''}
        </div>` : ''}
        <div class="story-reply">
          <button class="story-ccount" data-act="story-comments">${I.reply}<span>${story.comments.length}</span></button>
          <input id="story-input" placeholder="Reply to ${esc(a.name.split(' ')[0])}…" maxlength="300" value="${esc(v.draft)}" autocomplete="off">
          <button class="icon-btn" data-act="story-send" title="Send">${I.send}</button>
        </div>
      </div>
    </div>`;
  const typing = document.activeElement?.id === 'story-input';
  const modal = $('#modal-root .modal.story-modal');
  if (modal) modal.innerHTML = html;
  else {
    openModal(html, { onClose: () => { clearTimeout(S.storyTimer); S.story = null; } });
    $('#modal-root .modal').classList.add('story-modal', 'bare');
    $('#story-input')?.blur(); // openModal focuses inputs; that would pause the story
  }
  if (v.comments) { const list = $('.story-comments'); if (list) list.scrollTop = list.scrollHeight; }
  if (typing) { const inp = $('#story-input'); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  scheduleStory();
  if (opening) refreshWorld();
}

// Auto-advance unless the viewer is reading comments or typing.
function scheduleStory() {
  clearTimeout(S.storyTimer);
  const story = $('.story');
  const paused = S.story?.comments || document.activeElement?.id === 'story-input';
  story?.classList.toggle('paused', Boolean(paused));
  if (paused) return;
  S.storyTimer = setTimeout(() => stepStory(1), STORY_SECONDS * 1000);
}

function stepStory(dir) {
  const w = curWorld();
  const v = S.story;
  const cur = currentStory(w);
  if (!v || !cur) return closeStory();
  v.comments = false;
  v.si += dir;
  if (v.si >= cur.group.list.length) { v.ai++; v.si = 0; }
  if (v.si < 0) {
    v.ai--;
    if (v.ai < 0) { v.ai = 0; v.si = 0; }
    else v.si = (storyAuthors(w).find((a) => a.id === v.authors[v.ai])?.list.length || 1) - 1;
  }
  if (v.ai >= v.authors.length) return closeStory();
  drawStory();
}

function closeStory() {
  clearTimeout(S.storyTimer);
  S.story = null;
  if ($('#modal-root .story-modal')) closeModal();
  refreshWorld();
}

ACTIONS['story-next'] = () => stepStory(1);
ACTIONS['story-prev'] = () => stepStory(-1);
ACTIONS['story-close'] = () => closeStory();
ACTIONS['story-comments'] = () => { S.story.comments = !S.story.comments; drawStory(); };

function sendStoryComment() {
  const w = curWorld();
  const text = (S.story?.draft || '').trim();
  const cur = currentStory(w);
  if (!text || !cur) return;
  S.story.draft = '';
  S.story.comments = true;
  userActed(w);
  Engine.commentOnStory(w.id, cur.story.id, text);
  drawStory();
}

ACTIONS['story-send'] = () => sendStoryComment();
