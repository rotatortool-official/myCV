/* The revolver: a picker drum that turns through Rotator's screens, taken from
   Rotator's own landing page. Upright on wide screens, lying flat on phones.
   Without this script the page simply shows the tour as a link to YouTube. */
(() => {
  const deck = document.querySelector('.deck');
  if (!deck) return;
  const drum = deck.querySelector('.drum'), tabs = [...drum.querySelectorAll('button')];
  const panels = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')));
  const upright = matchMedia('(min-width: 860px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const last = tabs.length - 1, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let pos = 0, goal = 0, chosen = 0, frame = 0, grip = null, moved = false;
  const step = () => upright.matches ? 58 : 128;

  function draw() {
    const up = upright.matches, s = step();
    tabs.forEach((t, i) => {
      const d = i - pos, far = Math.abs(d), turn = clamp(-d * 21, -80, 80);
      const size = Math.max(.62, 1 - .13 * far);
      t.style.transform = up
        ? `translate3d(0,${d * s}px,0) rotateX(${turn}deg) scale(${size})`
        : `translate3d(calc(-50% + ${d * s}px),0,0) rotateY(${-turn}deg) scale(${size})`;
      t.style.opacity = Math.max(0, 1 - .27 * far);
      t.style.visibility = far > 3.4 ? 'hidden' : '';
    });
  }
  function turn() {
    pos += (goal - pos) * .17;
    if (Math.abs(goal - pos) < .002) pos = goal;
    draw();
    frame = pos === goal ? 0 : requestAnimationFrame(turn);
  }
  function spin() {
    if (still.matches) { pos = goal; draw(); }
    else if (!frame) frame = requestAnimationFrame(turn);
  }
  function choose(i, focus) {
    goal = i = clamp(i, 0, last);
    if (i !== chosen) stop();
    chosen = i;
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
    panels.forEach((p, k) => p.hidden = k !== i);
    if (focus) tabs[i].focus({ preventScroll: true });
    spin();
  }

  tabs.forEach((t, i) => t.addEventListener('click', () => { if (!moved) choose(i); }));
  drum.addEventListener('keydown', e => {
    const to = { ArrowDown: chosen + 1, ArrowRight: chosen + 1, ArrowUp: chosen - 1, ArrowLeft: chosen - 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault(); choose(to, true);
  });
  // Drag to spin. The page keeps its own scrolling: the mouse wheel is left alone.
  drum.addEventListener('pointerdown', e => {
    if (e.button) return;
    moved = false; grip = { id: e.pointerId, at: upright.matches ? e.clientY : e.clientX, from: pos };
  });
  addEventListener('pointermove', e => {
    if (!grip || e.pointerId !== grip.id) return;
    const by = (upright.matches ? e.clientY : e.clientX) - grip.at;
    if (!moved && Math.abs(by) < 6) return;
    moved = true; drum.classList.add('held');
    goal = pos = clamp(grip.from - by / step(), -.35, last + .35);
    draw();
  });
  const drop = e => {
    if (!grip || e.pointerId !== grip.id) return;
    grip = null; drum.classList.remove('held');
    if (moved) { choose(Math.round(pos)); setTimeout(() => moved = false); }
  };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  upright.addEventListener('change', draw);

  // The YouTube player loads only after a click, and stops when the drum turns on.
  const film = deck.querySelector('.film'), cover = film.querySelector('a');
  function stop() {
    const f = film.querySelector('iframe');
    if (f) { f.remove(); cover.hidden = false; }
  }
  cover.addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/shfXFBE--zI?autoplay=1&rel=0&playsinline=1';
    f.title = 'A 1-minute tour of Rotator'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
    cover.hidden = true; film.append(f); f.focus();
  });

  drum.hidden = false; deck.classList.add('on'); choose(0);
})();
