'use strict';
// ---------------------------------------------------------------------------
// The galaxy: the black holes (forms 9 and 10). A realm in light-years, the
// galaxy's centre at the origin, its disk about 50,000 ly in radius. Storybook
// scale: stars here are a few light-years across, so they show.
//
// Your supernova goes off out in a spiral arm, in a stellar nursery, and leaves
// you a black hole. Its pull (the ring where the starfield bends round you)
// catches things into orbit; they're stretched into streams as they fall and
// feed the accretion disk round you (its glow and width are your progress).
//   - the stellar black hole eats its own supernova remnant, stars, nebulae
//     (drunk as streams), star clusters and pulsars once they fit, and smaller
//     black holes (they spiral together and gravitational waves ripple across
//     the screen). Stars and clusters too big push you off; pulsars sweep
//     lighthouse beams that knock you back; a bigger black hole catches you in
//     a dance until you push out of it. The galactic core glows at the edge of
//     the sky, its jet across it.
//   - the galactic black hole sweeps up the galaxy itself as it goes (leaving
//     dark lanes), star-forming complexes, globular clusters and dwarf
//     galaxies; the core is a wall until the finale: you spiral in and take
//     it over, jets fire across the galaxy, and the galaxy collapses into your
//     disk. Then the end (web.js).
// ---------------------------------------------------------------------------

const GAL_R = 50000, GAL_HOME = 26000;
const GTEX = 512, GTEX_SPAN = 112000, GTEX_LY = GTEX_SPAN / GTEX; // the galaxy's picture: density and colour
const GMASK = 2048, GMASK_LY = GTEX_SPAN / GMASK;                 // what's been swept up, finer
const STAR_CELL = 12, BIG_CELL = 160;
const CORE_FIT = 22000;     // the core's size (bulge and its black hole), a wall until it fits
const GAL_K = { star: 0.028, remnant: 0.022, nebula: 0.03, cluster: 0.03, pulsar: 0.06, blackhole: 0.045, globular: 0.3, complex: 0.25, dwarf: 0.3 }; // (the stellar ones trimmed when it got quicker on its jets)
const GAL = {
  on: false, t: 0, view: null, img: null, buf: null, stars: null, starKey: '',
  tex: null, mask: null, texK: 0,
  gone: new Set(),          // local things eaten, by id
  cells: new Map(),         // generated cells of local things
  drain: new Map(),         // how much of each nebula is left (0..1), by id
  falling: [], bits: [], ripples: [], sparks: [], flies: [],
  remnant: [], dance: null, merge: null, core: null, cool: new Map(),
  big: [],                  // the galactic-scale things: complexes, globulars, dwarf galaxies
  flash: 0, zoomK: 1, feed: 0, camX: 0, camY: 0, swept: 0, kick: 0, jetA: 0,
};

// ---- the galaxy's picture ------------------------------------------------------------------
// Two spiral arms (logarithmic), a warm bulge, dust lanes along the arms' inner edges,
// pink star-forming knots in the arms. Returns density (0..1.4) and colour.
const GAL_PITCH = 0.24;
function galField(x, y) {
  const r = Math.hypot(x, y), th = Math.atan2(y, x);
  const disk = Math.exp(-r / 17000) * smooth01(57000, 44000, r);
  const ph = th - Math.log(Math.max(r, 900) / 3000) / GAL_PITCH;
  const arm = Math.pow(0.5 + 0.5 * Math.cos(2 * ph), 3), dust = Math.pow(0.5 + 0.5 * Math.cos(2 * (ph + 0.42)), 10);
  const n = vnoise(x / 4200, y / 4200, 9500) * 0.6 + vnoise(x / 1400, y / 1400, 9501) * 0.4;
  const bulge = Math.exp(-((r / 4300) ** 2));
  const d = clamp(disk * (0.22 + 1.05 * arm * (0.55 + 0.9 * n)) * (1 - 0.6 * dust) + bulge * 1.2, 0, 1.4);
  return { d, arm, bulge, n, dust };
}
function galColour(f) {
  if (f.bulge > 0.25) return [255, 226 - f.bulge * 30, 170 - f.bulge * 60];
  if (f.arm > 0.45 && f.n > 0.62) return [255, 138, 184]; // a star-forming knot
  const a = clamp(f.arm * 1.3, 0, 1);
  return [200 + 30 * (1 - a), 210 + 20 * a, 200 + 55 * a];
}
function galBuild() {
  if (GAL.tex) return;
  const d = new Float32Array(GTEX * GTEX), col = new Uint32Array(GTEX * GTEX);
  let sum = 0;
  for (let j = 0; j < GTEX; j++) for (let i = 0; i < GTEX; i++) {
    const x = (i + 0.5) * GTEX_LY - GTEX_SPAN / 2, y = (j + 0.5) * GTEX_LY - GTEX_SPAN / 2, f = galField(x, y), [r, g, b] = galColour(f);
    d[j * GTEX + i] = f.d; sum += f.d;
    col[j * GTEX + i] = (255 << 24 | (b | 0) << 16 | (g | 0) << 8 | (r | 0)) >>> 0;
  }
  GAL.tex = { d, col };
  GAL.mask = new Uint8Array(GMASK * GMASK);
  // what sweeping up all of it is worth: enough (with the rest) to carry the galactic
  // black hole to about 85% (each mask cell is worth its density times this)
  const S = STAGES.find(s => s.def === 'quasar'), L1 = S.len0 + (S.maxLen - S.len0) * 0.85;
  GAL.texK = ((L1 * L1 - S.len0 * S.len0) / GROW_K) * 0.8 / (sum * (GMASK / GTEX) ** 2);
}
function galDensAt(x, y) {
  const i = Math.floor((x + GTEX_SPAN / 2) / GTEX_LY), j = Math.floor((y + GTEX_SPAN / 2) / GTEX_LY);
  return i < 0 || j < 0 || i >= GTEX || j >= GTEX ? 0 : GAL.tex.d[j * GTEX + i];
}
function maskAt(x, y) {
  const i = Math.floor((x + GTEX_SPAN / 2) / GMASK_LY), j = Math.floor((y + GTEX_SPAN / 2) / GMASK_LY);
  return i < 0 || j < 0 || i >= GMASK || j >= GMASK ? 1 : GAL.mask[j * GMASK + i];
}

// ---- entering and leaving -----------------------------------------------------------------
function galaxyEnter() {
  galBuild();
  const a = galArmAngle(GAL_HOME);
  boat.x = Math.cos(a) * GAL_HOME; boat.y = Math.sin(a) * GAL_HOME; boat.vx = boat.vy = 0;
  cam.x = boat.x; cam.y = boat.y;
  Object.assign(GAL, { on: true, t: 0, falling: [], bits: [], ripples: [], sparks: [], flies: [], dance: null, merge: null, core: null, flash: 1.3, zoomK: 1, feed: 0, camX: 0, camY: 0 });
  GAL.cool.clear();
  if (boat.cls.def === 'bh') { GAL.gone.clear(); GAL.cells.clear(); GAL.drain.clear(); GAL.mask.fill(0); GAL.swept = 0; }
  // your supernova's remnant: clumps of glowing gas flying out from where you went off
  GAL.remnant = [];
  for (let i = 0; i < 46; i++) {
    const t = i / 46 * Math.PI * 2 + Math.random() * 0.1;
    GAL.remnant.push({ ox: boat.x, oy: boat.y, px: boat.x, py: boat.y, a: t, r: 0, v: 7 + Math.random() * 4, fit: 0.9 + Math.random() * 1.8, col: rpick(['#ff8a5a', '#ffd080', '#7fd8e8', '#ff6aa0', '#c8f0ff']), id: 'r' + i });
  }
  galBig();
  lastView = null;
  zoomTo(zoomFor(boat.len), true);
}
function galaxyLeave() { GAL.on = false; }
// the angle at which radius r lies on an arm
function galArmAngle(r) { return Math.log(r / 3000) / GAL_PITCH + 0.15; }

// The galactic-scale things, placed once: star-forming complexes along the arms, globular
// clusters in the halo, and dwarf galaxies orbiting outside the disk.
function galBig() {
  const R = rng(ihash(9, 9, 9510)), big = [];
  for (let k = 0; k < 400 && big.filter(b => b.kind === 'complex').length < 44; k++) {
    const r = 6000 + R() * 40000, a = galArmAngle(r) + (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 0.35;
    big.push({ kind: 'complex', x: Math.cos(a) * r, y: Math.sin(a) * r, fit: 260 + Math.pow(R(), 1.6) * 1500, seed: (R() * 1e6) | 0, left: 1, id: 'c' + k });
  }
  for (let k = 0; k < 56; k++) { const r = 3000 + Math.pow(R(), 0.8) * 42000, a = R() * Math.PI * 2; big.push({ kind: 'globular', x: Math.cos(a) * r, y: Math.sin(a) * r, fit: 80 + Math.pow(R(), 1.5) * 340, seed: (R() * 1e6) | 0, id: 'g' + k }); }
  for (let k = 0; k < 7; k++) { const r = 60000 + R() * 32000, a = R() * Math.PI * 2; big.push({ kind: 'dwarf', r, a, w: 0.004 / (r / 60000), x: 0, y: 0, fit: 2600 + R() * 7000, seed: (R() * 1e6) | 0, id: 'd' + k }); }
  GAL.big = big;
}

// ---- the local things, generated cell by cell ---------------------------------------------
// Stars (12-ly cells, as many as the galaxy is dense there) and, in 160-ly cells, now and
// then a nebula, a star cluster, a pulsar or another black hole.
const STAR_TYPES = [
  [0.55, 1.0, 2.2, '#ff9a6a'], [0.85, 2.4, 4.0, '#fff0c0'], [0.95, 4.5, 8, '#bcd4ff'], [1, 9, 16, '#ffb070'],
];
function galCell(kind, cx, cy) {
  const key = kind + cx + ',' + cy;
  let c = GAL.cells.get(key);
  if (c) return c;
  c = [];
  if (kind === 's') {
    const x0 = cx * STAR_CELL, y0 = cy * STAR_CELL, d = galDensAt(x0, y0), n = Math.floor(d * 2.6 + hash01(cx, cy, 9520));
    for (let k = 0; k < n; k++) {
      const x = x0 + hash01(cx, cy, 9521 + k) * STAR_CELL, y = y0 + hash01(cx, cy, 9531 + k) * STAR_CELL, h = hash01(cx, cy, 9541 + k);
      const T2 = STAR_TYPES.find(t => h < t[0]), fit = T2[1] + hash01(cx, cy, 9551 + k) * (T2[2] - T2[1]);
      c.push({ kind: 'star', id: 's' + cx + ',' + cy + ',' + k, x, y, fit, col: T2[3] });
    }
  } else {
    const x = (cx + 0.2 + hash01(cx, cy, 9560) * 0.6) * BIG_CELL, y = (cy + 0.2 + hash01(cx, cy, 9561) * 0.6) * BIG_CELL, f = galField(x, y), h = hash01(cx, cy, 9562), id = 'b' + cx + ',' + cy;
    const pn = 0.08 + f.arm * 0.4;
    if (h < pn) c.push({ kind: 'nebula', id, x, y, fit: 14 + hash01(cx, cy, 9563) * 42, seed: (hash01(cx, cy, 9564) * 1e6) | 0, pal: (hash01(cx, cy, 9565) * 3) | 0 });
    else if (h < pn + 0.1) c.push({ kind: 'cluster', id, x, y, fit: 18 + hash01(cx, cy, 9563) * 27, seed: (hash01(cx, cy, 9564) * 1e6) | 0 });
    else if (h < pn + 0.16) c.push({ kind: 'pulsar', id, x, y, fit: 6 + hash01(cx, cy, 9563) * 3, w: (hash01(cx, cy, 9564) < 0.5 ? -1 : 1) * (0.9 + hash01(cx, cy, 9565) * 0.8), a0: hash01(cx, cy, 9566) * 6.3 });
    else if (h < pn + 0.24) c.push({ kind: 'blackhole', id, x, y, fit: 3 * Math.pow(13, hash01(cx, cy, 9563)), seed: (hash01(cx, cy, 9564) * 1e6) | 0 });
  }
  GAL.cells.set(key, c);
  if (GAL.cells.size > 6000) GAL.cells.delete(GAL.cells.keys().next().value);
  return c;
}
// Local things in a rectangle (ly), not yet eaten. Stars only while they still matter.
function galLocal(x0, y0, x1, y1) {
  const out = [], L = boat.len;
  if (16 > L * 0.04) {
    const c0 = Math.floor(x0 / STAR_CELL), c1 = Math.floor(x1 / STAR_CELL), r0 = Math.floor(y0 / STAR_CELL), r1 = Math.floor(y1 / STAR_CELL);
    if ((c1 - c0) * (r1 - r0) < 9000) for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) for (const s of galCell('s', cx, cy)) if (!GAL.gone.has(s.id) && !maskAt(s.x, s.y)) out.push(s);
  }
  if (56 > L * 0.04) {
    const c0 = Math.floor(x0 / BIG_CELL), c1 = Math.floor(x1 / BIG_CELL), r0 = Math.floor(y0 / BIG_CELL), r1 = Math.floor(y1 / BIG_CELL);
    if ((c1 - c0) * (r1 - r0) < 9000) for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) for (const s of galCell('b', cx, cy)) if (!GAL.gone.has(s.id) && !maskAt(s.x, s.y)) out.push(s);
  }
  return out;
}
const galFits = fit => fit <= boat.lenTarget * fitSlack() && smallFade(fit) > 0;

// ---- frame ----------------------------------------------------------------------------------
function galaxyFrame(dt) {
  updateBoat(dt);
  const k = 1 - Math.exp(-dt * 3);
  cam.x += (boat.x + boat.vx * 0.5 + GAL.camX - cam.x) * k;
  cam.y += (boat.y + boat.vy * 0.5 + GAL.camY - cam.y) * k;
  stepZoom(dt, true, GAL.zoomK);
  updateGalaxy(dt);
  if (boat.cls.space !== 'galaxy') return; // just left for the end
  renderGalaxy();
}

function updateGalaxy(dt) {
  const L = boat.cls.len;
  GAL.t += dt;
  // surging along on your jets: the view scales out with your speed, the jets swing round after you
  const spd = Math.hypot(boat.vx, boat.vy) / Math.max(1e-9, boat.cls.maxSpd);
  GAL.kick += (clamp(spd, 0, 1) * (boat.thrust ? 1 : 0.6) - GAL.kick) * (1 - Math.exp(-dt * 2.2));
  if (spd > 0.05) GAL.jetA = Math.atan2(boat.vy, boat.vx);
  GAL.flash = Math.max(0, GAL.flash - dt * 0.9);
  GAL.feed = Math.max(0, GAL.feed - dt * 0.6);
  for (const b of GAL.big) if (b.kind === 'dwarf') { b.a += b.w * dt; b.x = Math.cos(b.a) * b.r; b.y = Math.sin(b.a) * b.r; }
  // the remnant flies outward, slowing
  for (const c of GAL.remnant) { c.r += c.v * dt; c.v *= Math.exp(-dt * 0.12); c.px = c.ox + Math.cos(c.a) * c.r; c.py = c.oy + Math.sin(c.a) * c.r; }
  // things falling in: a spiral, faster as they near, stretched along the way
  for (let i = GAL.falling.length - 1; i >= 0; i--) {
    const f = GAL.falling[i];
    f.t += dt / f.dur;
    if (Math.random() < dt * 30) galBit(f.x, f.y, f.col);
    if (f.t >= 1) { GAL.falling.splice(i, 1); grow(f.mass); GAL.feed = Math.min(1.5, GAL.feed + 0.15 + f.mass / (L * L) * 2); boat.flash = 0.15; continue; }
    const e = f.t * f.t, th = f.sw * f.t * 2.2, c = Math.cos(th), s = Math.sin(th), k = 1 - e;
    f.x = boat.x + (f.dx * c - f.dy * s) * k; f.y = boat.y + (f.dx * s + f.dy * c) * k;
  }
  for (let i = GAL.bits.length - 1; i >= 0; i--) { const b = GAL.bits[i]; b.t += dt / b.dur; if (b.t >= 1) GAL.bits.splice(i, 1); }
  for (let i = GAL.sparks.length - 1; i >= 0; i--) { const s = GAL.sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; if ((s.life -= dt) <= 0) GAL.sparks.splice(i, 1); }
  for (let i = GAL.flies.length - 1; i >= 0; i--) { const f = GAL.flies[i]; f.t += dt / f.dur; if (f.t >= 1) { GAL.flies.splice(i, 1); grow(f.mass); } }
  for (let i = GAL.ripples.length - 1; i >= 0; i--) { const r = GAL.ripples[i]; r.t += dt; if (r.t > 3) GAL.ripples.splice(i, 1); }
  for (const [id, t] of GAL.cool) if (t < GAL.t) GAL.cool.delete(id);
  // swallowing a smaller black hole: they spiral together, gravitational waves rippling out
  const m = GAL.merge;
  if (m) {
    m.t += dt;
    const e = Math.min(1, m.t / 3), th = m.sw * (e * e) * 9, k = (1 - e) ** 1.5;
    m.h.x = boat.x + (m.dx * Math.cos(th) - m.dy * Math.sin(th)) * k; m.h.y = boat.y + (m.dx * Math.sin(th) + m.dy * Math.cos(th)) * k;
    if ((m.wave = (m.wave || 0) - dt) <= 0) { m.wave = 0.45 * (1 - e) + 0.08; GAL.ripples.push({ x: boat.x, y: boat.y, t: 0, a: 0.4 + e }); }
    if (m.t >= 3) { GAL.merge = null; grow(GAL_K.blackhole * m.h.fit * m.h.fit); GAL.flash = 0.5; GAL.feed = 1.5; GAL.ripples.push({ x: boat.x, y: boat.y, t: 0, a: 2.2 }); }
  }
  // caught by a bigger black hole: you're swung round it until you push your way out
  const d = GAL.dance;
  if (d) {
    d.t += dt;
    const dx = boat.x - d.h.x, dy = boat.y - d.h.y, dist = Math.hypot(dx, dy) || 1, nx = dx / dist, ny = dy / dist, want = d.h.fit * 1.25;
    const vt = boat.cls.maxSpd * 0.9 * d.sw, k = 1 - Math.exp(-dt * 3);
    boat.vx += ((-ny * vt) + nx * (want - dist) * 1.5 - boat.vx) * k; boat.vy += ((nx * vt) + ny * (want - dist) * 1.5 - boat.vy) * k;
    const [px, py] = spaceControls();
    d.esc = Math.max(0, d.esc + (px * nx + py * ny > 0.4 ? dt : -dt * 0.4));
    if ((d.wave = (d.wave || 0) - dt) <= 0) { d.wave = 0.9; GAL.ripples.push({ x: d.h.x, y: d.h.y, t: 0, a: 0.35 }); }
    if (d.esc > 1.3 || d.t > 14) { boat.vx += nx * boat.cls.maxSpd * 1.6; boat.vy += ny * boat.cls.maxSpd * 1.6; GAL.cool.set(d.h.id, GAL.t + 4); GAL.dance = null; }
  }
  // pulsars' beams sweep round; one that crosses you while you're too small knocks you back
  const v = GAL.view;
  if (v) for (const p of v.local) {
    if (p.kind !== 'pulsar' || galFits(p.fit)) continue;
    const dx = boat.x - p.x, dy = boat.y - p.y, dist = Math.hypot(dx, dy);
    if (dist > p.fit * 22 || dist < 1) continue;
    const ang = p.a0 + p.w * GAL.t, da = Math.abs(Math.sin(Math.atan2(dy, dx) - ang));
    if (da < 0.05 + boat.len * 0.3 / dist && Math.cos(Math.atan2(dy, dx) - ang) !== 0 && !GAL.cool.has(p.id)) {
      boat.vx += dx / dist * boat.cls.maxSpd * 1.4; boat.vy += dy / dist * boat.cls.maxSpd * 1.4; boat.bump = 0.3;
      GAL.cool.set(p.id, GAL.t + 0.6);
      for (let i = 0; i < 12; i++) GAL.sparks.push({ x: boat.x, y: boat.y, vx: (Math.random() - 0.5) * L * 3, vy: (Math.random() - 0.5) * L * 3, life: 0.4, col: '#c8f0ff' });
    }
  }
  if (boat.cls.def === 'quasar' && galCoreStep(dt)) return;
}

function galBit(x, y, col) { if (GAL.bits.length < 500) GAL.bits.push({ dx: x - boat.x, dy: y - boat.y, col, t: -Math.random() * 0.1, dur: 0.5 + Math.random() * 0.5, sw: 1 + Math.random() }); }
// something caught: it falls in, spiralling, over a second or two
function galFall(o, mass, col) {
  GAL.gone.add(o.id);
  GAL.falling.push({ x: o.x, y: o.y, dx: o.x - boat.x, dy: o.y - boat.y, fit: o.fit, col, mass, t: 0, dur: 0.9 + Math.random() * 0.9, sw: Math.random() < 0.5 ? -1 : 1, kind: o.kind, seed: o.seed });
}

// ---- eating ---------------------------------------------------------------------------------
function captureGalaxy(dt) {
  const L = boat.cls.len, pull = L * 1.6, v = GAL.view;
  if (GAL.core) return;
  const near = (x, y, r) => (x - boat.x) ** 2 + (y - boat.y) ** 2 < (pull + r) ** 2;
  const push = (x, y, min) => { // too big: you're pushed off
    const dx = boat.x - x, dy = boat.y - y, dd = Math.hypot(dx, dy);
    if (dd >= min) return;
    const nx = dx / (dd || 1), ny = dy / (dd || 1), c = boat.vx * nx + boat.vy * ny;
    boat.x = x + nx * min; boat.y = y + ny * min;
    if (c < 0) { boat.vx -= 1.6 * c * nx; boat.vy -= 1.6 * c * ny; }
    boat.bump = 0.25;
  };
  // the remnant
  for (const c of GAL.remnant) {
    if (GAL.gone.has(c.id) || !near(c.px, c.py, c.fit) || !galFits(c.fit)) continue;
    galFall({ id: c.id, x: c.px, y: c.py, fit: c.fit, kind: 'remnant' }, GAL_K.remnant * c.fit * c.fit + 0.1, c.col);
  }
  if (v) for (const o of v.local) {
    if (GAL.gone.has(o.id) || smallFade(o.fit) <= 0) continue; // (too small to matter any more: neither food nor walls)
    const fits = galFits(o.fit);
    if (o.kind === 'nebula') { // drunk as a stream while it's in reach, whatever its size
      if (!near(o.x, o.y, o.fit * 0.4)) continue;
      const left = GAL.drain.has(o.id) ? GAL.drain.get(o.id) : 1, rate = Math.min(left, dt * clamp(L / o.fit, 0.15, 2) * 0.45);
      GAL.drain.set(o.id, left - rate);
      grow(GAL_K.nebula * o.fit * o.fit * rate, 'flow'); GAL.feed = Math.min(1.5, GAL.feed + dt * 0.8);
      for (let i = 0; i < 3; i++) { const a = Math.random() * 6.3, r = Math.random() * o.fit * 0.5 * left; galBit(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r, NEB_PALS[o.pal][(Math.random() * 3) | 0]); }
      if (left - rate <= 0.02) GAL.gone.add(o.id);
      continue;
    }
    if (o.kind === 'blackhole') {
      if (fits && !GAL.merge && near(o.x, o.y, 0)) { GAL.gone.add(o.id); GAL.merge = { h: o, t: 0, dx: o.x - boat.x, dy: o.y - boat.y, sw: Math.random() < 0.5 ? -1 : 1 }; }
      else if (!fits && !GAL.dance && !GAL.cool.has(o.id) && Math.hypot(boat.x - o.x, boat.y - o.y) < o.fit * 1.6) GAL.dance = { h: o, t: 0, esc: 0, sw: Math.random() < 0.5 ? -1 : 1 };
      continue;
    }
    if (fits) { if (near(o.x, o.y, o.fit * 0.5)) galFall(o, (GAL_K[o.kind] || 0.3) * o.fit * o.fit, o.kind === 'star' ? o.col : o.kind === 'pulsar' ? '#c8f0ff' : '#fff0d0'); continue; }
    if (o.kind === 'star' || o.kind === 'cluster') push(o.x, o.y, L * 0.5 + o.fit * 0.5);
  }
  // the galactic-scale things
  for (const b of GAL.big) {
    if (GAL.gone.has(b.id) || smallFade(b.fit) <= 0) continue;
    if (!galFits(b.fit)) continue;
    if (!near(b.x, b.y, b.fit * 0.4)) continue;
    GAL.gone.add(b.id);
    const sp = b.kind === 'dwarf' ? dwarfSprite(Math.max(2, Math.round(b.fit * ZOOM / 2)), b.seed) : b.kind === 'globular' ? clusterSprite(Math.max(2, Math.round(b.fit * ZOOM / 2)), b.seed, true) : nebulaSprite(Math.max(2, Math.round(b.fit * ZOOM / 2)), b.seed, 0);
    GAL.flies.push({ cv: sp.cv, x: b.x, y: b.y, t: 0, dur: 1.3, Z: ZOOM, mass: GAL_K[b.kind] * b.fit * b.fit, stretch: b.kind === 'dwarf' });
    GAL.feed = 1.5;
  }
  // sweeping up the galaxy itself (the galactic black hole): what's under your disk goes,
  // leaving a dark lane
  if (boat.cls.def === 'quasar') {
    const er = L * 0.2, i0 = Math.floor((boat.x - er + GTEX_SPAN / 2) / GMASK_LY), i1 = Math.floor((boat.x + er + GTEX_SPAN / 2) / GMASK_LY);
    const j0 = Math.floor((boat.y - er + GTEX_SPAN / 2) / GMASK_LY), j1 = Math.floor((boat.y + er + GTEX_SPAN / 2) / GMASK_LY);
    let mass = 0;
    for (let j = Math.max(0, j0); j <= Math.min(GMASK - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(GMASK - 1, i1); i++) {
      const o = j * GMASK + i;
      if (GAL.mask[o]) continue;
      const x = (i + 0.5) * GMASK_LY - GTEX_SPAN / 2, y = (j + 0.5) * GMASK_LY - GTEX_SPAN / 2;
      if ((x - boat.x) ** 2 + (y - boat.y) ** 2 > er * er) continue;
      GAL.mask[o] = 1; GAL.swept++;
      const dd = galDensAt(x, y);
      mass += dd * GAL.texK;
      if (Math.random() < 0.05) galBit(x, y, dd > 0.9 ? '#ffe6b0' : '#cfe0ff');
    }
    if (mass > 0) { grow(mass, 'flow'); GAL.feed = Math.min(1.5, GAL.feed + dt * 1.2); }
    // the core holds you off until you're big enough to take it
    if (!galFits(CORE_FIT)) push(0, 0, L * 0.3 + 3000); // (close enough to sweep the bulge's edge)
  }
}

// ---- the galactic black hole's finale -------------------------------------------------------
// Big enough, you're drawn in to the core: spiral in, take it over (a flash, jets firing out
// across the galaxy), and the galaxy collapses into your disk. Then the end.
function galCoreStep(dt) {
  const L = boat.cls.len;
  if (!GAL.core) {
    if (galFits(CORE_FIT) && Math.hypot(boat.x, boat.y) < L * 0.5 + 12000) GAL.core = { t: 0, x0: boat.x, y0: boat.y, sw: Math.random() < 0.5 ? -1 : 1 };
    return false;
  }
  const c = GAL.core;
  c.t += dt;
  const e = smooth01(0, 3, c.t), th = c.sw * (1 - e) * 2.5, k = 1 - e;
  boat.x = (c.x0 * Math.cos(th) - c.y0 * Math.sin(th)) * k; boat.y = (c.x0 * Math.sin(th) + c.y0 * Math.cos(th)) * k; boat.vx = boat.vy = 0;
  GAL.camX = -boat.x; GAL.camY = -boat.y; // the camera settles on the core
  if (c.t > 3 && !c.lit) { c.lit = true; GAL.flash = 1; GAL.ripples.push({ x: 0, y: 0, t: 0, a: 3 }); }
  const S2 = STAGES[boat.stage];
  if (c.t > 3) {
    const q = smooth01(3, 9.5, c.t);
    boat.lenTarget = Math.max(boat.lenTarget, S2.len0 + (S2.maxLen - S2.len0) * (0.85 + 0.15 * q)); GAL.feed = 1.5;
    // the camera holds still, so your disk swells over the galaxy as it spins down into you
    if (!c.z0) c.z0 = ZOOM;
    GAL.zoomK = c.z0 / zoomFor(boat.len);
  }
  if (c.t > 10.5 && boat.stage < STAGES.length - 1) { evolve(); return true; }
  return false;
}

// ---- drawing --------------------------------------------------------------------------------
const NEB_PALS = [['#5a1a4a', '#c8467a', '#ff9ac0'], ['#123a4a', '#2f8fa0', '#9fe8f0'], ['#2a1a5a', '#6a4ac8', '#c0a8ff']];
const DISK_PALS = [ // the accretion disk, inner to outer, as it heats up (and, at the very end, violet)
  ['#fff0c0', '#ffc060', '#f08030', '#c04018', '#7a1a0a', '#3a0a06'],
  ['#fff8e0', '#ffd890', '#ffa040', '#e86020', '#a02810', '#4a0e08'],
  ['#ffffff', '#fff0c0', '#ffc870', '#ff8a3a', '#d04a1a', '#6a1a0a'],
  ['#ffffff', '#e8f4ff', '#fff0c0', '#ffc060', '#ff7a30', '#a02810'],
  ['#ffffff', '#f4e4ff', '#e0b0ff', '#b070f0', '#7a38d0', '#3a1478'],
].map(p => p.map(h => pk(h)));
const DISK_VIOLET = 4;
const BH_BLACK = pk('#000000'), BH_RING = pk('#fff4dc'), BH_RING_V = pk('#f4e4ff');

// A black hole, R px to its disk's rim, the way Interstellar drew one: the shadow, ringed by
// a thin bright photon ring, and the accretion disk seen almost edge-on: its near side a thin
// band across the shadow, its far side bent by the hole up over the top in a thick arc (and
// under the bottom in a thin one). The side turning toward us is brighter; streaks in the
// gas wind round (frame f of 8, the inner gas faster). disk 0..1 grows it in: at 0 there's
// no disk at all, only the shadow and the bent light (the stellar black hole starts so).
function bhSprite(R, f, heat, disk = 1) {
  const dq = Math.round(clamp(disk, 0, 1) * 8);
  return spaceSprite('bh' + R + ':' + f + ':' + heat + ':' + dq, () => {
    const D = dq / 8, W = 2 * R + 3, c = new Uint32Array(W * W), C = W / 2;
    const rh = Math.max(1.5, R * 0.3), ring = rh * 1.08 + 0.6, t = 0.12, ph = f / 8 * Math.PI * 2;
    const rin = rh * 1.5, rout = rin + (R - rin) * (0.25 + 0.75 * D), arcA = (rout - rin) * 0.55;
    const pal = DISK_PALS[heat], N = pal.length, ringC = heat === DISK_VIOLET ? BH_RING_V : BH_RING;
    const gas = (x, q, a, dim) => {
      const streak = vnoise(a * 4 + ph * (2.2 - q * 1.4), q * 16, 9600) - 0.5;
      const b = (Math.pow(1 - q, 0.7) * 0.95 * (1 + 0.55 * (-x / R)) + streak * 0.45) * (0.45 + 0.55 * D) * dim + (bayer(Math.round(x + 64), Math.round(a * 40)) - 0.5) * 0.2;
      return pal[clamp(N - 1 - Math.floor(b * N), 0, N - 1)];
    };
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = i + 0.5 - C, y = j + 0.5 - C, r = Math.hypot(x, y), ud = Math.hypot(x, y / t), a = Math.atan2(y / t, x);
      const inDisk = D > 0 && ud >= rin && ud <= rout, q = (ud - rin) / (rout - rin);
      let col = 0;
      if (inDisk && y >= 0) col = gas(x, q, a, 1);                       // the near side, across the shadow
      else if (r < rh) col = BH_BLACK;                                   // the shadow
      else if (r < ring) col = ringC;                                    // the photon ring
      else if (D > 0) {
        const rr = r - ring, up = -y / r, thick = up > 0 ? arcA * (0.25 + 0.75 * up) : arcA * 0.3 * -up;
        if (rr < thick) col = gas(x, rr / Math.max(1, thick) * 0.9, Math.atan2(y, x) * 2, 0.9); // the far side, bent over the top (and under)
        else if (inDisk) col = gas(x, q, a, 0.8);                        // the far side, beside the shadow
      }
      if (col) c[j * W + i] = col;
    }
    return { cv: bufToCanvas(c, W, W), R: W / 2 };
  });
}

// A star, R px: a glowing ball, white-hot in the middle, in a little dithered corona, with
// diffraction spikes (longer on the bigger ones) that twinkle (frame tw of 2).
function starSprite(R, col, tw = 0) {
  return spaceSprite('st' + R + col + tw, () => {
    const E = 1.6, sp = Math.round(R * (2.2 + tw * 0.5) + 2), W = Math.max(Math.ceil(R * E), sp) * 2 + 1, c = new Uint32Array(W * W), S = SS(col), WH = pk('#ffffff');
    const C = (W - 1) / 2;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const dx = i - C, dy = j - C, r = Math.hypot(dx, dy) / R, o = j * W + i;
      if (r <= 1) { const l = Math.sqrt(1 - r * r) + (bayer(i, j) - 0.5) * 0.25; c[o] = l > 0.82 ? WH : l > 0.6 ? S.l2 : l > 0.35 ? S.l1 : S.base; continue; }
      if (r < E && Math.pow(1 - (r - 1) / (E - 1), 2) * 0.65 > bayer(i, j)) { c[o] = S.base; continue; }
      // the spikes: a cross, thinning out
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if ((ax < 0.6 && ay < sp) || (ay < 0.6 && ax < sp)) { const q = Math.max(ax, ay) / sp; if (1 - q > bayer(i, j) * 0.9) c[o] = q < 0.4 ? WH : S.l1; }
    }
    return { cv: bufToCanvas(c, W, W), R: W / 2 };
  });
}

// Sprites of soft things are made at a ladder of sizes and drawn scaled to the size wanted,
// so a nebula draining away (or a camera zooming) doesn't make new ones every frame.
const SIZE_STEPS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 17, 20, 24, 28, 33, 40, 48, 56, 66, 80, 96, 110];
function sizeStep(R, cap) { R = Math.min(R, cap); for (const s of SIZE_STEPS) if (s >= R * 0.92) return s; return cap; }
// A nebula, R px: clouds of glowing gas.
// (Each comes in one of a dozen-odd looks: with hundreds in view, one sprite per nebula
// overran the sprite cache every frame.)
const LOOKS_N = 13;
function nebulaSprite(R, seed, pal) {
  const Rg = sizeStep(R, 96);
  seed = (seed % LOOKS_N) * 7919 + 11;
  const s = spaceSprite('nb' + Rg + ':' + seed + ':' + pal, () => {
    const W = 2 * Rg + 1, c = new Uint32Array(W * W), P = NEB_PALS[pal].map(h => pk(h));
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5 - W / 2) / Rg, y = (j + 0.5 - W / 2) / Rg, r = Math.hypot(x, y);
      if (r > 1) continue;
      const d = fbm(x * 2.2 + (seed % 97), y * 2.2 + (seed % 89), 9610, 4) * (1 - r * r) * 1.6 + (bayer(i, j) - 0.5) * 0.12;
      if (d > 0.62) c[j * W + i] = P[2]; else if (d > 0.48) c[j * W + i] = P[1]; else if (d > 0.36) c[j * W + i] = P[0];
    }
    return { cv: bufToCanvas(c, W, W), R: W / 2 };
  });
  return { cv: s.cv, R: s.R, k: R / Rg };
}

// A star cluster, R px: a swarm of stars packed toward its middle (a globular is denser,
// and yellower).
function clusterSprite(R, seed, glob) {
  const Rg = sizeStep(R, 80);
  seed = (seed % LOOKS_N) * 7919 + 13;
  const s = spaceSprite('cl' + Rg + ':' + seed + ':' + (glob ? 1 : 0), () => {
    const W = 2 * Rg + 1, c = new Uint32Array(W * W), cols = (glob ? ['#fff0c0', '#ffd890', '#ffffff'] : ['#bcd4ff', '#ffffff', '#fff0c0']).map(h => pk(h)), Rr = rng(seed);
    const n = Math.round(Rg * Rg * (glob ? 1.6 : 0.7) + 12);
    for (let k = 0; k < n; k++) {
      const a = Rr() * Math.PI * 2, r = Math.pow(Rr(), glob ? 1.8 : 1.2) * Rg, x = Math.round(W / 2 + Math.cos(a) * r), y = Math.round(W / 2 + Math.sin(a) * r);
      if (x >= 0 && y >= 0 && x < W && y < W) c[y * W + x] = cols[(Rr() * 3) | 0];
    }
    return { cv: bufToCanvas(c, W, W), R: W / 2 };
  });
  return { cv: s.cv, R: s.R, k: R / Rg };
}

// A dwarf galaxy, R px: a small, ragged swirl of stars round a bright middle.
function dwarfSprite(R, seed) {
  const Rg = sizeStep(R, 80);
  seed = (seed % LOOKS_N) * 7919 + 17;
  const s = spaceSprite('dw' + Rg + ':' + seed, () => {
    const W = 2 * Rg + 1, c = new Uint32Array(W * W), P = ['#5a6aa8', '#a8b8e8', '#e8eeff', '#fff4dc'].map(h => pk(h)), rot = (seed % 628) / 100;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5 - W / 2) / Rg, y = (j + 0.5 - W / 2) / Rg, r = Math.hypot(x, y);
      if (r > 1) continue;
      const a = Math.atan2(y, x) + rot - Math.log(r + 0.1) * 2.2, arm = 0.5 + 0.5 * Math.cos(2 * a);
      const d = (Math.exp(-r * 3) * 1.3 + arm * (1 - r) * 0.6) * (0.6 + 0.8 * vnoise(x * 4 + seed % 50, y * 4, 9620)) + (bayer(i, j) - 0.5) * 0.15;
      if (d > 0.95) c[j * W + i] = P[3]; else if (d > 0.6) c[j * W + i] = P[2]; else if (d > 0.38) c[j * W + i] = P[1]; else if (d > 0.26) c[j * W + i] = P[0];
    }
    return { cv: bufToCanvas(c, W, W), R: W / 2 };
  });
  return { cv: s.cv, R: s.R, k: R / Rg };
}

// A black hole of any size Rp px, from a ladder of sprite sizes, scaled (sizes that change every
// frame, as the view scales out with your speed, would otherwise make a new sprite every frame).
function drawBH(x, y, Rp, f, heat, disk, cap = 110) {
  const R = sizeStep(Math.max(3, Rp), cap), sp = bhSprite(R, f, heat, disk);
  drawScaled({ cv: sp.cv, k: Rp / R }, x, y);
}

function drawScaled(sp, x, y, a) {
  const W2 = Math.max(1, Math.round(sp.cv.width * (sp.k || 1)));
  if (a !== undefined) ctx.globalAlpha = a;
  ctx.drawImage(sp.cv, Math.round(x - W2 / 2), Math.round(y - W2 / 2), W2, W2);
  ctx.globalAlpha = 1;
}

// How far the disk has grown in: the stellar black hole starts as only a shadow and the
// light bent round it, and its disk forms as it feeds (the galactic one has it whole).
function galDisk() { return boat.cls.def === 'bh' ? clamp(smooth01(0.04, 0.6, growthProgress()) + GAL.feed * 0.15, 0, 1) : 1; }
// The disk's colours: hotter as you grow and feed, turning violet as you take the core.
function galHeat() {
  if (GAL.core && GAL.core.t > 3) return DISK_VIOLET;
  return clamp(Math.floor(growthProgress() * 2 + GAL.feed * 1.2), 0, 3);
}

function renderGalaxy() {
  const S = GAL, w = VW, h = VH, Z = ZOOM * (1 - 0.3 * S.kick); // (the view scales out as you surge along)
  if (!S.img || S.img.width !== w || S.img.height !== h) { S.img = new ImageData(w, h); S.buf = new Uint32Array(S.img.data.buffer); }
  const buf = S.buf, ox = Math.round(boat.x * Z) - Math.round((boat.x - cam.x) * Z + w / 2), oy = Math.round(boat.y * Z) - Math.round((boat.y - cam.y) * Z + h / 2);
  const bx = boat.x * Z - ox, by = boat.y * Z - oy, Rp = Math.max(4, Math.round(boat.len * Z / 2)), rE = Rp * 0.15, rE2 = rE * rE;
  setPlayerScreen(bx, by);
  // the galaxy's glow: faint at a star's scale, the whole spiral further out; dark lanes where you've swept it
  const gain = 0.07 + 0.95 * smooth01(0.03, 0.0005, Z), core = S.core, k = core && core.t > 3 ? 1 - 0.6 * smooth01(3, 9.5, core.t) : 1, spin = core && core.t > 3 ? (core.t - 3) ** 2 * 0.06 : 0;
  const cs = Math.cos(spin), sn = Math.sin(spin), sx = Math.floor(cam.x * Z * 0.03), sy = Math.floor(cam.y * Z * 0.03), TD = S.tex.d, TC = S.tex.col, M = S.mask;
  const rip = S.ripples.map(r => ({ rr: r.t * Math.hypot(w, h) * 0.45, a: r.a * Math.max(0, 1 - r.t / 3) * 3 }));
  const nr = rip.length, r4 = 4 * rE2, dither = gain > 0.3, iZk = 1 / (Z * k), half = GTEX_SPAN / 2;
  if (!S.starTile) { S.starTile = new Uint8Array(65536); for (let q = 0; q < 65536; q++) { const hs = hash01(q & 255, q >> 8, 7991); S.starTile[q] = hs < 0.0012 ? 2 : hs < 0.006 ? 1 : 0; } }
  const ST = S.starTile;
  // the galaxy's colour at screen offset (ux, uy) from you, into G3 (r, g, b, density)
  const G3 = [0, 0, 0, 0];
  const galAt = (ux, uy) => {
    let wx = ux * iZk, wy = uy * iZk;
    if (spin) { const t2 = wx * cs - wy * sn; wy = wx * sn + wy * cs; wx = t2; }
    wx += boat.x + half; wy += boat.y + half;
    const ti = (wx / GTEX_LY) | 0, tj = (wy / GTEX_LY) | 0;
    G3[3] = 0;
    if (wx < 0 || wy < 0 || ti >= GTEX || tj >= GTEX) return;
    const t = tj * GTEX + ti, v = TD[t] * gain * (M[((wy / GMASK_LY) | 0) * GMASK + ((wx / GMASK_LY) | 0)] ? 0.12 : 1), c = TC[t];
    G3[0] = c & 255; G3[1] = (c >>> 8) & 255; G3[2] = (c >>> 16) & 255; G3[3] = v;
  };
  const put = (o, i, j, v, st) => {
    let R2 = 6, G2 = 9, B2 = 20;
    if (dither) v = Math.floor(v * 6 + BAYER4[((j & 3) << 2) | (i & 3)]) / 6; // (faint, it's a smooth tint: dithered it'd be a grid of dots)
    if (v > 0) { R2 += G3[0] * v; G2 += G3[1] * v; B2 += G3[2] * v; }
    if (st) { R2 = Math.max(R2, st > 1 ? 255 : 154); G2 = Math.max(G2, st > 1 ? 255 : 166); B2 = Math.max(B2, st > 1 ? 255 : 214); }
    buf[o] = (255 << 24 | (B2 > 255 ? 255 : B2 | 0) << 16 | (G2 > 255 ? 255 : G2 | 0) << 8 | (R2 > 255 ? 255 : R2 | 0)) >>> 0;
  };
  // Light bent round the hole: what shows at a pixel comes from further out. Near the hole
  // (or where a gravitational wave is passing) that's worked out pixel by pixel; elsewhere the
  // bending is negligible and the galaxy's tint is smooth, so it's found once per 2x2 block
  // (the stars are still looked up per pixel). (Pixel by pixel everywhere was the quasar's
  // slowness.)
  const lensR2 = (rE * 10) ** 2;
  for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) {
    const cx0 = i + 1 - bx, cy0 = j + 1 - by, dd = cx0 * cx0 + cy0 * cy0;
    let fine = dd < lensR2;
    if (!fine && nr) { const d0 = Math.sqrt(dd); for (let k2 = 0; k2 < nr; k2++) if (Math.abs(d0 - rip[k2].rr) < 15) { fine = true; break; } }
    if (!fine) {
      galAt(cx0, cy0);
      const v = G3[3];
      for (let jj = j; jj < j + 2 && jj < h; jj++) for (let ii = i; ii < i + 2 && ii < w; ii++) put(jj * w + ii, ii, jj, v, ST[((ii + sx) & 255) | (((jj + sy) & 255) << 8)]);
      continue;
    }
    for (let jj = j; jj < j + 2 && jj < h; jj++) for (let ii = i; ii < i + 2 && ii < w; ii++) {
      const dx = ii + 0.5 - bx, dy = jj + 0.5 - by, d0 = Math.sqrt(dx * dx + dy * dy) || 1, o = jj * w + ii;
      let d = d0;
      for (let k2 = 0; k2 < nr; k2++) { const r = rip[k2], q = d - r.rr; if (q > -12 && q < 12) d += Math.sin(q * 0.55) * r.a * (1 - Math.abs(q) / 12); }
      if (d * d < r4) { buf[o] = 0xff000000; continue; }
      const f = (d + Math.sqrt(d * d - r4)) / 2 / d0, ux = dx * f, uy = dy * f;
      galAt(ux, uy);
      put(o, ii, jj, G3[3], ST[((Math.round(bx + ux) + sx) & 255) | (((Math.round(by + uy) + sy) & 255) << 8)]);
    }
  }
  ctx.putImageData(S.img, 0, 0);
  // light bent round the hole pushes things near it outward too
  const lens = (x, y) => { const dx = x - bx, dy = y - by, d = Math.hypot(dx, dy) || 1, f = 1 + rE2 / (d * d); return [bx + dx * f, by + dy * f]; };
  // the core: a glow at the edge of the sky (its jet across it) until it's in view, then itself
  const cxp = -ox, cyp = -oy, cR = Math.max(2, Math.round(3000 * Z));
  if (cxp > -cR && cyp > -cR && cxp < w + cR && cyp < h + cR && cR > 2) {
    drawJets(cxp, cyp, cR, 1.2, true);
    drawBH(cxp, cyp, cR, Math.floor(T * 4) % 8, 3, 1, 66);
  } else {
    const a = Math.atan2(-boat.y, -boat.x), ex = w / 2 + Math.cos(a) * w * 0.62, ey = h / 2 + Math.sin(a) * h * 0.62;
    for (let r = 18; r > 0; r -= 3) { ctx.globalAlpha = 0.07; ctx.fillStyle = '#ffe6b0'; ctx.beginPath(); ctx.arc(ex, ey, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#cfe6ff';
    for (let q = 0; q < w * 1.5; q += 2) { const px = ex + Math.cos(a + 1.75) * q, py = ey + Math.sin(a + 1.75) * q; if (hash01(q, 0, 9630) < 0.7) ctx.fillRect(Math.round(px), Math.round(py), 1, 1); }
    ctx.globalAlpha = 1;
  }
  // the galactic-scale things
  for (const b of S.big) {
    if (S.gone.has(b.id)) continue;
    const a = smallFade(b.fit), R = b.fit * Z / 2;
    if (a <= 0 || R < 0.5) continue;
    const [x, y] = [b.x * Z - ox, b.y * Z - oy];
    if (x < -R * 2 || y < -R * 2 || x > w + R * 2 || y > h + R * 2) continue;
    const sp = b.kind === 'dwarf' ? dwarfSprite(Math.max(1, Math.round(R)), b.seed) : b.kind === 'globular' ? clusterSprite(Math.max(1, Math.round(R)), b.seed, true) : nebulaSprite(Math.max(1, Math.round(R)), b.seed, b.seed % 3);
    drawScaled(sp, x, y, a);
  }
  // the local things: nebulae, clusters, stars, pulsars, other black holes
  const m = 60 / Z, local = galLocal((cam.x - w / 2 / Z) - m, (cam.y - h / 2 / Z) - m, (cam.x + w / 2 / Z) + m, (cam.y + h / 2 / Z) + m);
  S.view = { ox, oy, Z, local };
  const order = { nebula: 0, cluster: 1, blackhole: 2, pulsar: 3, star: 4 };
  local.sort((a, b) => order[a.kind] - order[b.kind]);
  for (const o of local) {
    const a = smallFade(o.fit);
    if (a <= 0) continue;
    const [x, y] = lens(o.x * Z - ox, o.y * Z - oy), R = o.fit * Z / 2;
    if (Math.hypot(x - bx, y - by) < Rp * 0.35) continue;
    if ((o.kind === 'nebula' || o.kind === 'cluster') && R < 2.2) { // (too small for a sprite: a little smudge)
      ctx.globalAlpha = a * 0.8; ctx.fillStyle = o.kind === 'nebula' ? NEB_PALS[o.pal][1] : '#dfe8ff';
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1); if (R > 1.1) { ctx.fillRect(Math.round(x) + 1, Math.round(y), 1, 1); ctx.fillRect(Math.round(x), Math.round(y) + 1, 1, 1); }
      ctx.globalAlpha = 1; continue;
    }
    if (o.kind === 'nebula') { const left = S.drain.has(o.id) ? S.drain.get(o.id) : 1, sp = nebulaSprite(Math.max(2, Math.round(R)), o.seed, o.pal); drawScaled({ cv: sp.cv, k: sp.k * (0.4 + 0.6 * left) }, x, y, a * (0.35 + 0.65 * left)); }
    else if (o.kind === 'cluster') drawScaled(clusterSprite(Math.max(2, Math.round(R)), o.seed, false), x, y, a);
    else if (o.kind === 'blackhole') { ctx.globalAlpha = a; drawBH(x, y, R, Math.floor(T * 5 + o.seed) % 8, 1, 1, 80); ctx.globalAlpha = 1; }
    else if (o.kind === 'pulsar') {
      const ang = o.a0 + o.w * S.t, len = o.fit * 22 * Z;
      ctx.fillStyle = '#c8f0ff';
      for (const s2 of [1, -1]) for (let q = 2; q < len; q += 1.5) { if (hash01(q | 0, s2 + 2, 9640) > (1 - q / len) * 0.8) continue; ctx.globalAlpha = a * (1 - q / len) * 0.8; ctx.fillRect(Math.round(x + Math.cos(ang) * q * s2), Math.round(y + Math.sin(ang) * q * s2), 1, 1); }
      ctx.globalAlpha = a; ctx.fillStyle = (FRAME >> 2) & 1 ? '#ffffff' : '#c8f0ff'; const pr = Math.max(1, Math.round(R * 0.4)); ctx.fillRect(Math.round(x) - (pr >> 1), Math.round(y) - (pr >> 1), pr, pr); ctx.globalAlpha = 1;
    } else if (R < 0.7) { ctx.globalAlpha = a; ctx.fillStyle = o.col; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); ctx.globalAlpha = 1; }
    else if (R < 1.4) { ctx.globalAlpha = a; ctx.fillStyle = o.col; ctx.fillRect(Math.round(x) - 1, Math.round(y), 3, 1); ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); ctx.globalAlpha = 1; }
    else drawScaled(starSprite(Math.max(1, Math.round(R)), o.col, ((FRAME >> 4) + (o.x * 7 | 0)) & 1), x, y, a);
  }
  drawJackGalaxy(lens, ox, oy, Z);
  // your supernova's remnant
  for (const c of S.remnant) {
    if (S.gone.has(c.id) || smallFade(c.fit) <= 0) continue;
    const [x, y] = lens(c.px * Z - ox, c.py * Z - oy), R = Math.max(1, Math.round(c.fit * Z / 2));
    ctx.globalAlpha = 0.8; ctx.fillStyle = c.col;
    for (let k2 = 0; k2 < 3; k2++) ctx.fillRect(Math.round(x + (hash01(k2, c.a * 100, 9650) - 0.5) * R * 2), Math.round(y + (hash01(k2, c.a * 100, 9651) - 0.5) * R * 2), Math.max(1, R >> 1), Math.max(1, R >> 1));
    ctx.globalAlpha = 1;
  }
  // things falling in: torn into a stream along the spiral they fall down (the tide spaghettifies
  // them), thick and bright at the head, thinning back along the way they came, hotter as they near
  for (const f of S.falling) {
    const n = 22, back = Math.min(f.t, 0.45);
    for (let q = n; q >= 0; q--) {
      const tt = f.t - back * q / n, e = tt * tt, th = f.sw * tt * 2.2, c2 = Math.cos(th), s2 = Math.sin(th), kk = 1 - e;
      const x = (boat.x + (f.dx * c2 - f.dy * s2) * kk) * Z - ox, y = (boat.y + (f.dx * s2 + f.dy * c2) * kk) * Z - oy, u = 1 - q / n;
      const wid = Math.max(1, Math.min(4, f.fit * Z * 0.35 * u * (1 - f.t * 0.6)));
      ctx.globalAlpha = u * 0.9;
      ctx.fillStyle = f.t > 0.7 && u > 0.6 ? '#fff4dc' : f.col;
      ctx.fillRect(Math.round(x - wid / 2), Math.round(y - wid / 2), Math.ceil(wid), Math.ceil(wid));
    }
    ctx.globalAlpha = 1;
  }
  // whole galaxies and clusters flying in (stretched by the tide)
  for (const f of S.flies) {
    const e = f.t * f.t, th = 2 * f.t, c = Math.cos(th), s2 = Math.sin(th), dx = f.x - boat.x, dy = f.y - boat.y, kk = 1 - e;
    const x = (boat.x + (dx * c - dy * s2) * kk) * Z - ox, y = (boat.y + (dx * s2 + dy * c) * kk) * Z - oy, sc = (Z / f.Z) * (1 - f.t * 0.85);
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(Math.atan2(dy, dx) + th + Math.PI / 2); ctx.scale(sc * (f.stretch ? 0.6 : 1), sc * (f.stretch ? 1 + 2 * f.t : 1));
    ctx.globalAlpha = 1 - f.t * 0.4; ctx.drawImage(f.cv, -f.cv.width / 2, -f.cv.height / 2); ctx.restore(); ctx.globalAlpha = 1;
  }
  // a smaller black hole spiralling into you
  if (S.merge) { const h2 = S.merge.h; drawBH(h2.x * Z - ox, h2.y * Z - oy, h2.fit * Z / 2, Math.floor(T * 6) % 8, 1, 1, 80); }
  // you: rainbow jets streaming out behind as you surge along (and the polar jets when you feed
  // hard), then the hole and its disk
  const disk = galDisk(), heat = galHeat();
  if (S.kick > 0.05) drawRainbowJets(bx, by, Rp, S.jetA, S.kick);
  if ((S.feed > 0.6 || boat.cls.def === 'quasar') && disk > 0.3) drawJets(bx, by, Rp, Math.max(S.feed - 0.4, boat.cls.def === 'quasar' ? 0.5 : 0), false);
  drawBH(bx, by + (boat.bump > 0 ? 1 : 0), Rp, Math.floor(T * 6) % 8, heat, disk);
  // matter spiralling in, and sparks
  for (const b of S.bits) {
    if (b.t < 0) continue;
    const e = Math.pow(b.t, 1.4), th = b.sw * b.t * 2, c = Math.cos(th), s2 = Math.sin(th), kk = 1 - e;
    ctx.fillStyle = b.col;
    ctx.fillRect(Math.round((boat.x + (b.dx * c - b.dy * s2) * kk) * Z - ox), Math.round((boat.y + (b.dx * s2 + b.dy * c) * kk) * Z - oy), 1, 1);
  }
  for (const s2 of S.sparks) { ctx.globalAlpha = Math.min(1, s2.life * 3); ctx.fillStyle = s2.col; ctx.fillRect(Math.round(s2.x * Z - ox), Math.round(s2.y * Z - oy), 1, 1); }
  ctx.globalAlpha = 1;
  if (S.flash > 0) { ctx.fillStyle = `rgba(255,250,236,${Math.min(1, S.flash).toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
}

// Moving, a black hole drives itself on its jets: two beams out along the way it's going (the
// long one streaming out behind), in bands of rainbow light that sweep round like a
// lighthouse's as the hole precesses. power 0..1 (how fast you're going).
const RAINBOW = ['#ff5a5a', '#ffa040', '#ffe060', '#7cff6a', '#5ad8ff', '#7a7aff', '#d870ff'];
function drawRainbowJets(x, y, R, a, power) {
  for (const [s, L0] of [[-1, 4.6], [1, 1.6]]) {
    const len = R * L0 * (0.4 + 0.6 * power), sweep = Math.sin(T * 3.1) * 0.22 * (s < 0 ? 1 : -1), ang = a + (s < 0 ? Math.PI : 0) + sweep;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    for (let q = R * 0.35; q < len; q += 1) {
      const f = 1 - q / len;
      if (hash01(q | 0, (T * 30) | 0, 9670 + s) > f * 0.85 + 0.25) continue; // flickering, thinning out
      const wid = Math.max(1, Math.round((1 - f * 0.5) * R * 0.12 * power + 1)), band = ((q * 0.18 - T * 9) % 7 + 7) % 7;
      const px = x + ca * q - sa * Math.sin(q * 0.15 - T * 6) * (1 - f) * 2, py = y + sa * q + ca * Math.sin(q * 0.15 - T * 6) * (1 - f) * 2;
      ctx.globalAlpha = Math.min(1, f * 1.5) * power;
      ctx.fillStyle = f > 0.85 ? '#ffffff' : RAINBOW[band | 0];
      ctx.fillRect(Math.round(px - wid / 2), Math.round(py - wid / 2), wid, wid);
    }
  }
  ctx.globalAlpha = 1;
}

const JET_COLS = ['#ffffff', '#c8e4ff', '#7fb0ff'];
// Jets: two beams straight out of the disk's poles, up and down the screen, longer the
// harder it feeds.
function drawJets(x, y, R, feed, big, cols = JET_COLS) {
  const len = R * (big ? 5 : 1.2 + 2.4 * Math.min(1.5, feed)), wid = big ? Math.max(1, Math.round(R * 0.08)) : 1;
  for (const s of [-1, 1]) for (let q = R * 0.3; q < len; q += 1) {
    const f = 1 - q / len;
    if (hash01(q | 0, (T * 24) | 0, 9660 + s) > f * 0.8 + 0.2) continue; // flickering, thinning out
    ctx.globalAlpha = Math.min(1, f * 1.3); ctx.fillStyle = f > 0.55 ? cols[0] : f > 0.25 ? cols[1] : cols[2];
    ctx.fillRect(Math.round(x - wid / 2 + Math.sin(q * 0.2 + T * 4) * 0.5 * (1 - f)), Math.round(y + s * q), wid, 1);
  }
  ctx.globalAlpha = 1;
}
