/* The hero map. Heights come from open elevation tiles (assets/terrain.bin, a
   380 x 285 grid around Kriva Palanka, 2 m steps). Everything drawn here is
   computed in the browser: relief shading, contours every 50 m, and one
   contour that follows the height under the pointer. No libraries.
   Snow is live: depths from a weather model (Open-Meteo, DWD ICON) on a 7 km
   grid, fitted to the terrain so the snow line follows the slopes. */
(() => {
  const hero = document.querySelector('.hero');
  const base = document.getElementById('map');
  const live = document.getElementById('map-live');
  const outH = document.getElementById('read-h');
  const outP = document.getElementById('read-p');
  const note = document.getElementById('read-note'), hint = note.innerHTML;
  if (!hero || !base.getContext) return;

  const INK = '16,37,45';
  const STEP = 50, INDEX = 250;
  const PALANKA = [22.3317, 42.2019], RUEN = [22.5169, 42.1586];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let pointed = false, W, H, z, west, east, south, north, view, frame = 0, revealed = false;

  const merc = lat => Math.asinh(Math.tan(lat * Math.PI / 180));
  const unmerc = m => Math.atan(Math.sinh(m)) * 180 / Math.PI;
  const toGrid = ([lon, lat]) => [
    (lon - west) / (east - west) * (W - 1),
    (merc(north) - merc(lat)) / (merc(north) - merc(south)) * (H - 1)];
  const toGeo = (gx, gy) => [
    west + gx / (W - 1) * (east - west),
    unmerc(merc(north) - gy / (H - 1) * (merc(north) - merc(south)))];

  function decode(buf) {
    const v = new DataView(buf);
    const w = v.getUint16(0, true), h = v.getUint16(2, true);
    [west, east, south, north] = [4, 8, 12, 16].map(o => v.getFloat32(o, true));
    const q = new Int32Array(w * h);
    let o = 20;
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
      const k = i * w + j;
      const p = i && j ? q[k - 1] + q[k - w] - q[k - w - 1] : j ? q[k - 1] : i ? q[k - w] : 0;
      const d = v.getInt8(o++);
      if (d === -128) { q[k] = v.getInt16(o, true); o += 2; } else q[k] = p + d;
    }
    // Twice the grid with a smooth curve between points, so contours bend instead of kinking.
    W = w * 2 - 1; H = h * 2 - 1;
    const mid = (a, b, c, d) => (9 * (b + c) - a - d) / 16;
    const cl = (n, m) => n < 0 ? 0 : n >= m ? m - 1 : n;
    const t = new Float32Array(W * h);
    for (let i = 0; i < h; i++) for (let j = 0; j < W; j++) {
      const x = j >> 1, r = i * w;
      t[i * W + j] = 2 * (j & 1 ? mid(q[r + cl(x - 1, w)], q[r + x], q[r + x + 1], q[r + cl(x + 2, w)]) : q[r + x]);
    }
    const u = new Float32Array(W * H);
    for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) {
      const y = i >> 1;
      u[i * W + j] = i & 1 ? mid(t[cl(y - 1, h) * W + j], t[y * W + j], t[(y + 1) * W + j], t[cl(y + 2, h) * W + j]) : t[y * W + j];
    }
    z = new Float32Array(u);
    for (let i = 1; i < H - 1; i++) for (let j = 1; j < W - 1; j++) {
      const k = i * W + j;
      z[k] = u[k] * .4 + (u[k - 1] + u[k + 1] + u[k - W] + u[k + W]) * .15;
    }
  }

  // Marching squares: adds the segments of one height to a path.
  function cell(path, k, i, j, L) {
    const a = z[k], b = z[k + 1], c = z[k + W + 1], d = z[k + W];
    const s = view.s, ox = view.x + j * s, oy = view.y + i * s, p = [];
    if ((a < L) !== (b < L)) p.push(ox + (L - a) / (b - a) * s, oy);
    if ((b < L) !== (c < L)) p.push(ox + s, oy + (L - b) / (c - b) * s);
    if ((c < L) !== (d < L)) p.push(ox + (L - d) / (c - d) * s, oy + s);
    if ((d < L) !== (a < L)) p.push(ox, oy + (L - a) / (d - a) * s);
    for (let n = 0; n + 3 < p.length; n += 4) { path.moveTo(p[n], p[n + 1]); path.lineTo(p[n + 2], p[n + 3]); }
  }
  function range() {
    return [Math.max(0, Math.floor(-view.x / view.s)), Math.min(W - 1, Math.ceil((view.w - view.x) / view.s)),
            Math.max(0, Math.floor(-view.y / view.s)), Math.min(H - 1, Math.ceil((view.h - view.y) / view.s))];
  }
  function contour(L) {
    const path = new Path2D(), [j0, j1, i0, i1] = range();
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
      const k = i * W + j, n = (z[k] < L) + (z[k + 1] < L) + (z[k + W] < L) + (z[k + W + 1] < L);
      if (n && n < 4) cell(path, k, i, j, L);
    }
    return path;
  }
  function allContours() {
    const levels = new Map(), [j0, j1, i0, i1] = range();
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
      const k = i * W + j, a = z[k], b = z[k + 1], c = z[k + W], d = z[k + W + 1];
      const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
      for (let L = Math.ceil(lo / STEP) * STEP; L <= hi; L += STEP) {
        if (!levels.has(L)) levels.set(L, new Path2D());
        cell(levels.get(L), k, i, j, L + .01);
      }
    }
    return [...levels].sort((p, q) => p[0] - q[0]);
  }
  function relief() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), im = g.createImageData(W, H);
    for (let i = 1; i < H - 1; i++) for (let j = 1; j < W - 1; j++) {
      const k = i * W + j, dx = (z[k + 1] - z[k - 1]) / 170, dy = (z[k + W] - z[k - W]) / 170;
      // Light from the north-west, the way printed maps are lit.
      const lit = (.7071 + (-dx - dy) * -.5) / Math.hypot(1, dx, dy);
      im.data.set([16, 37, 45, Math.max(0, Math.min(150, (.7071 - lit) * 330))], k * 4);
    }
    g.putImageData(im, 0, 0);
    return c;
  }

  /* Snow. Each model point has a depth and the height the model believes it is
     at. A place on the map takes the depth of points that are near it AND at a
     similar height, so a valley never borrows snow from the peak beside it. */
  const NX = 8, NY = 6, BINS = 24, BIN = 100, CX = 24, CY = 18;
  let snow = null, depth = null, snowIn = 0;
  // One answer is kept for an hour, so a refresh never asks the weather service again.
  async function modelPoints() {
    const KEY = 'snow-1';
    try {
      const kept = JSON.parse(localStorage.getItem(KEY));
      if (kept && Date.now() - kept.at < 36e5) return kept.pts;
    } catch {}
    const lat = [], lon = [];
    for (let i = 0; i < NY; i++) for (let j = 0; j < NX; j++) {
      lat.push((south + (i + .5) / NY * (north - south)).toFixed(3));
      lon.push((west + (j + .5) / NX * (east - west)).toFixed(3));
    }
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&elevation=${lat.map(() => 'nan')}&current=snow_depth`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw 0;
    const pts = (await res.json()).filter(p => Number.isFinite(p.elevation) && Number.isFinite(p.current?.snow_depth))
      .map(p => [p.longitude, p.latitude, p.elevation, p.current.snow_depth * 100]);
    if (pts.length < 20) throw 0;
    try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), pts })); } catch {}
    return pts;
  }
  async function loadSnow() {
    const pts = (await modelPoints()).map(([lon, lat, h, d]) => [...toGrid([lon, lat]), h, d]);

    // A small table of depth by place and height, then read smoothly for every map cell.
    const km = (W - 1) / 74, t = new Float32Array(CX * CY * BINS);
    for (let y = 0; y < CY; y++) for (let x = 0; x < CX; x++) for (let b = 0; b < BINS; b++) {
      const gx = x / (CX - 1) * (W - 1), gy = y / (CY - 1) * (H - 1);
      let sum = 0, all = 0;
      for (const [px, py, pz, d] of pts) {
        const far = Math.hypot(px - gx, py - gy) / km / 9, up = (pz - b * BIN) / 220;
        const w = Math.exp(-far * far / 2) * Math.exp(-up * up / 2) + 1e-12 * Math.exp(-Math.abs(up));
        sum += w * d; all += w;
      }
      t[(y * CX + x) * BINS + b] = sum / all;
    }
    depth = new Float32Array(W * H);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), im = g.createImageData(W, H);
    let any = false;
    for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) {
      const k = i * W + j, fx = j / (W - 1) * (CX - 1), fy = i / (H - 1) * (CY - 1), fb = Math.max(0, Math.min(BINS - 1.001, z[k] / BIN));
      const x = Math.min(CX - 2, fx | 0), y = Math.min(CY - 2, fy | 0), b = fb | 0, u = fx - x, v = fy - y, w = fb - b;
      const at = (yy, xx) => { const o = (yy * CX + xx) * BINS + b; return t[o] * (1 - w) + t[o + 1] * w; };
      const d = (at(y, x) * (1 - u) + at(y, x + 1) * u) * (1 - v) + (at(y + 1, x) * (1 - u) + at(y + 1, x + 1) * u) * v;
      depth[k] = d;
      const e = Math.max(0, Math.min(1, (d - .8) / 4)), cover = e * e * (3 - 2 * e);
      if (cover > .3) any = true;
      // Snow is white; bare ground turns a shade darker so the white can be seen.
      const m = 1 - cover;
      im.data.set([255 - 239 * m, 255 - 218 * m, 255 - 210 * m, 255 * (cover + m * .17)], k * 4);
    }
    g.putImageData(im, 0, 0);
    if (any) snow = c;
    return any;
  }

  let shade, levels;
  function layout() {
    const r = hero.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    const wide = r.width >= 860 && r.width > r.height;
    for (const c of [base, live]) { c.width = r.width * dpr; c.height = r.height * dpr; }
    const s = Math.max(r.width / (W - 1), r.height / (H - 1), wide ? 2.6 : 1.9);
    const p = toGrid(PALANKA), q = toGrid(RUEN);
    const fx = r.width * (wide ? .7 : .5), fy = r.height * (wide ? .47 : .74);
    const fit = (want, size, grid) => Math.min(0, Math.max(size - grid * s, want));
    view = { w: r.width, h: r.height, s, dpr,
      x: fit(fx - (p[0] + q[0]) / 2 * s, r.width, W - 1),
      y: fit(fy - (p[1] + q[1]) / 2 * s, r.height, H - 1) };
    levels = allContours();
    for (const [id, geo] of [['pin-palanka', PALANKA], ['pin-ruen', RUEN]]) {
      const [gx, gy] = toGrid(geo), el = document.getElementById(id);
      el.style.transform = `translate(${view.x + gx * s}px, ${view.y + gy * s}px)`;
      el.hidden = false;
      // Near the right edge the name goes on the other side of its mark.
      el.classList.toggle('left', view.x + gx * s + 130 > r.width);
    }
  }
  function paint(upTo, fade) {
    const g = base.getContext('2d');
    g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    g.clearRect(0, 0, view.w, view.h);
    g.imageSmoothingQuality = 'high';
    if (snow && snowIn) {
      g.globalAlpha = snowIn;
      g.drawImage(snow, view.x, view.y, (W - 1) * view.s, (H - 1) * view.s);
    }
    g.globalAlpha = fade;
    g.drawImage(shade, view.x, view.y, (W - 1) * view.s, (H - 1) * view.s);
    g.globalAlpha = 1; g.lineJoin = g.lineCap = 'round';
    for (const [L, path] of levels) {
      if (L > upTo) break;
      const index = L % INDEX === 0;
      g.strokeStyle = `rgba(${INK},${index ? .62 : .27})`;
      g.lineWidth = index ? 1.15 : .7;
      g.stroke(path);
    }
  }
  function read(x, y, mark) {
    const gx = (x - view.x) / view.s, gy = (y - view.y) / view.s;
    const j = Math.min(W - 2, Math.max(0, Math.floor(gx))), i = Math.min(H - 2, Math.max(0, Math.floor(gy)));
    const fx = gx - j, fy = gy - i, k = i * W + j;
    const m = (z[k] * (1 - fx) + z[k + 1] * fx) * (1 - fy) + (z[k + W] * (1 - fx) + z[k + W + 1] * fx) * fy;
    const [lon, lat] = toGeo(gx, gy), g = live.getContext('2d');
    g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    g.clearRect(0, 0, view.w, view.h);
    g.strokeStyle = `rgb(${INK})`; g.lineWidth = 2.4; g.lineCap = 'round';
    g.stroke(contour(m));
    if (mark) { g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke(); }
    outH.textContent = Math.round(m).toLocaleString('en-US') + ' m';
    outP.textContent = `${lat.toFixed(3)}° N, ${lon.toFixed(3)}° E`;
    if (mark && depth) {
      const d = depth[k];
      note.textContent = d < 1 ? 'No snow here right now.' : `About ${d < 10 ? Math.round(d) : Math.round(d / 5) * 5} cm of snow here right now.`;
    }
  }
  function home() {
    note.innerHTML = (snow ? 'Live snow. ' : '') + hint;
    const [gx, gy] = toGrid(PALANKA);
    read(view.x + gx * view.s, view.y + gy * view.s, false);
  }
  function reveal() {
    if (still.matches || revealed) { paint(9e3, 1); home(); revealed = true; done(); return; }
    revealed = true;
    const lo = levels[0][0], hi = levels[levels.length - 1][0], t0 = performance.now(), T = 1500;
    (function tick(now) {
      const t = Math.min(1, Math.max(0, now - t0) / T), e = 1 - Math.pow(1 - t, 3);
      paint(lo + (hi - lo) * e, e);
      t < 1 ? requestAnimationFrame(tick) : (home(), done());
    })(t0);
  }
  let done; const drawn = new Promise(ok => done = ok);
  function snowfall() {
    if (still.matches) { snowIn = 1; paint(9e3, 1); home(); return; }
    const t0 = performance.now();
    (function tick(now) {
      snowIn = 1 - Math.pow(1 - Math.min(1, Math.max(0, now - t0) / 1100), 3);
      paint(9e3, 1);
      snowIn < 1 ? requestAnimationFrame(tick) : pointed || home();
    })(t0);
  }

  fetch('assets/terrain.bin').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(buf => {
    decode(buf); shade = relief(); layout(); reveal();
    hero.classList.add('mapped');
    // No connection or no snow: the map simply stays as it is.
    loadSnow().then(async any => { await drawn; if (any) snowfall(); }).catch(() => {});
    const move = e => {
      const r = hero.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      pointed = true; cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => read(x, y, true));
    };
    hero.addEventListener('pointermove', move);
    hero.addEventListener('pointerdown', move);
    hero.addEventListener('pointerleave', e => {
      if (e.pointerType !== 'mouse') return;
      pointed = false; cancelAnimationFrame(frame); frame = requestAnimationFrame(home);
    });
    let wait, width = innerWidth;
    addEventListener('resize', () => {
      // Phone address bars change only the height; redrawing for that would flicker.
      if (innerWidth === width && innerWidth < 860) return;
      width = innerWidth; clearTimeout(wait);
      wait = setTimeout(() => { layout(); paint(9e3, 1); home(); }, 120);
    });
  }).catch(() => {});
})();
