/* The revolver: a picker drum that turns through Rotator's screens, taken from
   Rotator's own landing page. Upright on wide screens, lying flat on phones.
   It goes all the way round: after the last screen comes the first again.
   Without this script the page simply shows the tour as a link to YouTube. */
(() => {
  const deck = document.querySelector('.deck');
  if (!deck) return;
  const drum = deck.querySelector('.drum'), tabs = [...drum.querySelectorAll('button')];
  const panels = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')));
  const upright = matchMedia('(min-width: 860px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const n = tabs.length, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round = v => ((v % n) + n) % n, near = v => round(v + n / 2) - n / 2; // shortest way round
  let pos = 0, goal = 0, chosen = 0, frame = 0, grip = null, moved = false;
  const step = () => upright.matches ? 64 : 146;

  function draw() {
    const up = upright.matches, s = step();
    tabs.forEach((t, i) => {
      const d = near(i - pos), far = Math.abs(d), turn = clamp(-d * 20, -80, 80);
      const size = Math.max(.7, 1 - .09 * far);
      t.style.transform = up
        ? `translate3d(0,${d * s}px,0) rotateX(${turn}deg) scale(${size})`
        : `translate3d(calc(-50% + ${d * s}px),0,0) rotateY(${-turn}deg) scale(${size})`;
      t.style.opacity = far < 1.5 ? 1 : Math.max(0, 1 - .7 * (far - 1.5));
      t.style.visibility = far > 2.8 ? 'hidden' : '';
      t.classList.toggle('mid', far < .5);
    });
  }
  function turn() {
    pos += (goal - pos) * .15;
    if (Math.abs(goal - pos) < .002) pos = goal;
    draw();
    frame = pos === goal ? 0 : requestAnimationFrame(turn);
  }
  function spin() {
    if (still.matches) { pos = goal; draw(); }
    else if (!frame) frame = requestAnimationFrame(turn);
  }
  function choose(i, focus) {
    i = round(i); goal = pos + near(i - pos);
    if (i !== chosen) film.stop(tour);
    chosen = i;
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
    panels.forEach((p, k) => p.hidden = k !== i);
    if (focus) tabs[i].focus({ preventScroll: true });
    spin();
  }

  tabs.forEach((t, i) => t.addEventListener('click', () => { if (!moved) choose(i); }));
  drum.addEventListener('keydown', e => {
    const to = { ArrowDown: chosen + 1, ArrowRight: chosen + 1, ArrowUp: chosen - 1, ArrowLeft: chosen - 1, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); choose(to, true);
  });
  deck.querySelectorAll('.nudge').forEach(b => b.addEventListener('click', () => choose(chosen + +b.dataset.by)));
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
    goal = pos = grip.from - by / step();
    draw();
  });
  const drop = e => {
    if (!grip || e.pointerId !== grip.id) return;
    grip = null; drum.classList.remove('held');
    if (moved) { choose(Math.round(pos)); setTimeout(() => moved = false); }
  };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  upright.addEventListener('change', draw);

  // The tour (film.js) stops when the drum turns on.
  const tour = deck.querySelector('.film');

  // "See my work" goes straight to the tour and starts it. Muted: nobody asked for
  // music yet, and phones only let a muted video start by itself.
  document.getElementById('see-work').addEventListener('click', e => {
    if (!film.plain(e)) return;
    e.preventDefault(); choose(0); film.play(tour, true);
    deck.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', block: deck.offsetHeight < innerHeight ? 'center' : 'start' });
  });

  deck.querySelector('.dial').hidden = false; deck.classList.add('on'); choose(0);

  // One turn when it first comes into view, to show that it turns.
  if (!still.matches) new IntersectionObserver((seen, eye) => {
    if (!seen[0].isIntersecting) return;
    eye.disconnect();
    if (!grip && !frame) { pos = goal - n; spin(); }
  }, { threshold: .6 }).observe(drum);
})();
