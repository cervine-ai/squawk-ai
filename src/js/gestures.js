// Touch gestures for phones (and narrow touch screens):
//  - swipe right anywhere in a world to pull out the side drawer, swipe left to put it away;
//    the drawer follows the finger
//  - pull down at the top of Home to make a character squawk (like pull-to-refresh)
(function () {
  let g = null; // current gesture

  const drawerOn = () => window.innerWidth <= 1000 && S.route.screen === 'world' && !$('#modal-root').firstChild;
  const drawerWidth = () => $('.x-side')?.offsetWidth || 300;

  function setDrawer(px, animate) {
    const side = $('.x-side'), back = $('.m-backdrop');
    if (!side) return;
    side.style.transition = animate ? '' : 'none';
    side.style.transform = px === null ? '' : `translateX(${px}px)`;
    if (back) {
      back.style.display = px === null ? '' : 'block';
      back.style.transition = animate ? '' : 'none';
      back.style.opacity = px === null ? '' : String(1 + px / drawerWidth());
    }
  }

  function ptr() {
    let el = $('#ptr');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ptr';
      el.innerHTML = I.feather;
      document.body.appendChild(el);
    }
    return el;
  }

  document.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { g = null; return; }
    const t = e.touches[0];
    const inScroller = e.target.closest?.('.stories, .menu-side nav, .ev-who-row, textarea, input, select, .story');
    g = { x: t.clientX, y: t.clientY, dx: 0, dy: 0, mode: null, open: document.body.classList.contains('drawer-open'), inScroller, t0: Date.now() };
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!g) return;
    const t = e.touches[0];
    g.dx = t.clientX - g.x;
    g.dy = t.clientY - g.y;
    if (!g.mode) {
      if (Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3 && !g.inScroller && drawerOn() && (g.open || g.dx > 0)) g.mode = 'drawer';
      else if (g.dy > 12 && g.dy > Math.abs(g.dx) && !g.open && window.scrollY <= 0 && S.route.screen === 'world' && S.route.view === 'home' && !g.inScroller && !$('#modal-root').firstChild) g.mode = 'pull';
      else if (Math.abs(g.dx) > 12 || Math.abs(g.dy) > 12) { g = null; return; }
      else return;
    }
    if (g.mode === 'drawer') {
      const w = drawerWidth();
      setDrawer(clamp(g.open ? g.dx : g.dx - w, -w, 0), false);
    } else if (g.mode === 'pull') {
      const d = Math.min(g.dy * 0.5, 90);
      const el = ptr();
      el.style.transform = `translate(-50%, ${d}px) rotate(${d * 4}deg)`;
      el.style.opacity = String(Math.min(1, d / 60));
      el.classList.toggle('ready', d >= 60);
    }
  }, { passive: true });

  document.addEventListener('touchend', () => {
    if (!g?.mode) { g = null; return; }
    if (g.mode === 'drawer') {
      const w = drawerWidth();
      const fast = Date.now() - g.t0 < 250 && Math.abs(g.dx) > 40;
      const open = g.open ? !(g.dx < -w * 0.3 || (fast && g.dx < 0)) : (g.dx > w * 0.3 || (fast && g.dx > 0));
      setDrawer(null, true);
      document.body.classList.toggle('drawer-open', open);
    } else if (g.mode === 'pull') {
      const el = ptr();
      const go = el.classList.contains('ready');
      el.style.transform = '';
      el.style.opacity = '';
      el.classList.remove('ready');
      if (go) {
        el.classList.add('spin');
        setTimeout(() => el.classList.remove('spin'), 900);
        if (worldActors(curWorld()).length) ACTIONS.nudge();
      }
    }
    g = null;
  });
})();
