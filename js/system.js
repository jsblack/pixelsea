'use strict';
// ---------------------------------------------------------------------------
// The star system: the gas giant (form 8).
//
// Having swallowed its home planet, the planetoid's debris ring collapses
// into it and it flares into a small gas giant, out on the home planet's old
// orbit. This realm is in km too, centred on the Sun: a vast churning star
// up-sun of you, its corona glowing across space, far too big to eat (touch
// it and its heat throws you back). Around it, on their orbits:
//   - small rocky planets with their moons, a dwarf planet, the asteroid belt
//   - comets diving in toward the Sun, tails streaming away from it
//   - the giants: banded, ringed, with big moons; walls until you fit them
//   - and drifting rocks sized to you, so there's always something to eat
// Everything is lit from the Sun. A ring round the gas giant thickens as it
// grows. At full size it swallows the Sun, and is left to light the system.
// ---------------------------------------------------------------------------

const SUN_R = 6000, HOME_ORBIT = 9000, SUN_PULL = 8500;
const SYS = {
  on: false, t: 0, img: null, buf: null, view: null,
  bodies: [], belt: null, drift: [], comets: [], bits: [], flies: [],
  sun: null, flash: 0, zoomK: 1, light: null,
};
const orbitW = r => ((Math.PI * 2) / 240) * Math.pow(r / HOME_ORBIT, -1.5); // the home planet's year: 4 minutes

// [name, kind, orbit km, radius km, look, moons: [orbit, radius, look], rings [inner, outer] in radii]
const SYS_PLANETS = [
  ['cinder', 'rock', 7100, 120, 'cinder', []],
  ['veil', 'rock', 8000, 230, 'veil', []],
  ['rust', 'rock', 10400, 170, 'rust', [[430, 24, 'moonlet'], [650, 32, 'moonlet']]],
  ['dwarf', 'rock', 13100, 150, 'dwarf', []],
  ['jove', 'giant', 19000, 1500, 'jove', [[2400, 110, 'io'], [3000, 95, 'europa'], [3800, 165, 'ganymede'], [4700, 145, 'callisto']]],
  ['ringed', 'giant', 27000, 1200, 'ringed', [[3300, 155, 'titan'], [2400, 60, 'moonlet']], [1.35, 2.3]],
  ['azure', 'giant', 35000, 650, 'azure', [[1400, 75, 'moonlet']], [1.6, 1.85]],
  ['deep', 'giant', 42000, 620, 'deep', [[1250, 95, 'triton']]],
];
const LOOKS = {
  cinder: { base: '#8a7f74', dark: '#5f5650', craters: 0.9 },
  veil: { base: '#e8cf8a', dark: '#c9a85e', bands: ['#e8cf8a', '#f2e0a8', '#d9b874'], haze: true },
  rust: { base: '#c1623a', dark: '#8e3f25', caps: true, craters: 0.4 },
  dwarf: { base: '#9b938c', dark: '#6b625c', craters: 0.7 },
  moonlet: { base: '#9a9daf', dark: '#5f6274', craters: 0.8 },
  io: { base: '#e8d25a', dark: '#c98a3a', craters: 0.3 },
  europa: { base: '#e6dcc8', dark: '#a8805a', lines: true },
  ganymede: { base: '#8a8478', dark: '#5f5a55', craters: 0.6 },
  callisto: { base: '#5f5a55', dark: '#3f3b38', craters: 1 },
  titan: { base: '#d9a441', dark: '#b07e2e', haze: true, bands: ['#d9a441', '#e2b45a'] },
  triton: { base: '#d8d4e6', dark: '#b39fb0', caps: true, craters: 0.3 },
  jove: { bands: ['#e8d3b0', '#c9895a', '#f1e4c8', '#a8643c', '#ddb98a', '#b97a4c'], spot: '#c0553a' },
  ringed: { bands: ['#ecd9a0', '#d8bd7a', '#f3e6bd', '#c9a862'], ring: ['#d9c79a', '#b8a578', '#efe2bd'] },
  azure: { bands: ['#7fd8ee', '#8fe0f2', '#6fc8e0'], ring: ['#a6d8e4', '#7fb8c8'] },
  deep: { bands: ['#3f6fd1', '#4a7ad8', '#2f55b0'], spot: '#1f3a80' },
  self: { bands: ['#e6dcc0', '#7fb8b0', '#f2ead4', '#4f8a8a', '#c9b98a'], spot: '#4f8a8a' },
  star: { bands: ['#fff6d0', '#ffd75e', '#fff0b8', '#ffc04a'], glow: true },
};

// ---- entering and leaving ---------------------------------------------------------------
function systemEnter() {
  const R = rng(ihash(8, 9, 9000));
  const home = Math.PI / 4; // the Sun is up and to the left of the home orbit, where the light comes from
  SYS.bodies = [];
  for (const [name, kind, orbit, rad, look, moons, rings] of SYS_PLANETS) {
    const ph = name === 'rust' ? home + 0.16 : name === 'veil' ? home - 0.3 : name === 'cinder' ? home + 0.5 : R() * Math.PI * 2;
    const b = { name, kind, orbit, R: rad, look, rings: rings || null, ph, w: orbitW(orbit), parent: null, eaten: false, moons: [], x: 0, y: 0 };
    SYS.bodies.push(b);
    for (const [mo, mr, ml] of moons) {
      const m = { name: name + ':' + ml + mo, kind: 'moon', orbit: mo, R: mr, look: ml, rings: null, ph: R() * Math.PI * 2, w: (Math.PI * 2) / (20 + mo / 60), parent: b, eaten: false, moons: [], x: 0, y: 0 };
      b.moons.push(m);
      SYS.bodies.push(m);
    }
  }
  // the asteroid belt: mostly small, a few big ones
  const N = 1300, belt = { n: N, r: new Float32Array(N), ph: new Float32Array(N), w: new Float32Array(N), fit: new Float32Array(N), seed: new Int32Array(N), gone: new Uint8Array(N), x: new Float32Array(N), y: new Float32Array(N) };
  for (let i = 0; i < N; i++) {
    const r = 11800 + R() * 2400 + (R() - 0.5) * 600;
    belt.r[i] = r; belt.ph[i] = R() * Math.PI * 2; belt.w[i] = orbitW(r) * (0.97 + R() * 0.06);
    belt.fit[i] = 14 + Math.pow(R(), 3.2) * 260; belt.seed[i] = (R() * 1e6) | 0;
  }
  SYS.belt = belt;
  // comets: long ellipses diving in toward the Sun
  SYS.comets = [];
  for (let i = 0; i < 6; i++) SYS.comets.push({ a: 16000 + R() * 26000, e: 0.6 + R() * 0.3, om: R() * Math.PI * 2, M: R() * Math.PI * 2, fit: 24 + R() * 50, seed: (R() * 1e6) | 0, gone: false, x: 0, y: 0 });
  SYS.drift = []; SYS.bits = []; SYS.flies = [];
  SYS.sun = { state: 0, t: 0, x: 0, y: 0, shrink: 1, ang: 0, stretch: 1 };
  SYS.light = null; SYS.zoomK = 1; SYS.flash = 1; SYS.t = 0; SYS.rg = null;
  if (boat.cls.def === 'redgiant') { SYS.sun.state = 2; SYS.light = true; } // (it was swallowed: dev keys straight here)
  boat.x = Math.cos(home) * HOME_ORBIT; boat.y = Math.sin(home) * HOME_ORBIT; boat.vx = boat.vy = 0; boat.alt = 0;
  cam.x = boat.x; cam.y = boat.y;
  SYS.on = true;
  lastView = null;
  systemPlace(0);
  zoomTo(zoomFor(boat.len), true);
}

function systemLeave() { SYS.on = false; }

// Where everything is now.
function systemPlace(dt) {
  SYS.t += dt;
  const t = SYS.t;
  for (const b of SYS.bodies) {
    const a = b.ph + b.w * t, px = b.parent ? b.parent.x : 0, py = b.parent ? b.parent.y : 0;
    b.x = px + Math.cos(a) * b.orbit; b.y = py + Math.sin(a) * b.orbit * (b.parent ? 0.9 : 1);
  }
  const B = SYS.belt;
  for (let i = 0; i < B.n; i++) { const a = B.ph[i] + B.w[i] * t; B.x[i] = Math.cos(a) * B.r[i]; B.y[i] = Math.sin(a) * B.r[i]; }
  for (const c of SYS.comets) {
    const n = (Math.PI * 2) / (240 * Math.pow(c.a / HOME_ORBIT, 1.5)), M = c.M + n * t * 3, e = c.e;
    let E = M; for (let k = 0; k < 4; k++) E = M + e * Math.sin(E);
    const x = c.a * (Math.cos(E) - e), y = c.a * Math.sqrt(1 - e * e) * Math.sin(E), co = Math.cos(c.om), so = Math.sin(c.om);
    c.x = x * co - y * so; c.y = x * so + y * co;
  }
}

// The light: from the Sun, or (once it's eaten) from the gas giant itself.
function lightFrom() { return SYS.light ? [boat.x, boat.y] : [SYS.sun.x, SYS.sun.y]; }
function lightBucket(x, y) {
  const [lx, ly] = lightFrom(), a = Math.atan2(ly - y, lx - x);
  return ((Math.round(a / (Math.PI * 2) * 32) % 32) + 32) % 32;
}

// ---- sprites ----------------------------------------------------------------------------
// A world R px in radius with the given look, lit from direction bucket k (of
// 32), with its rings if it has them. Planets' faces are fixed (their bands
// and craters would barely move at this scale); the gas giant's own drifts.
function sphereBuf(look, R, k, seed, spin = 0, ringsK = null) {
  const L = LOOKS[look], la = (k / 32) * Math.PI * 2, lv = [Math.cos(la) * 0.85, Math.sin(la) * 0.85, 0.55];
  const rings = ringsK || null, RO = rings ? rings[1] : 1, W = Math.ceil(2 * R * RO) + 4, H = rings ? Math.ceil(2 * R * Math.max(1, RO * 0.34)) + 4 : W;
  const c = new Uint32Array(W * H), cx = W / 2, cy = H / 2;
  const bands = L.bands && L.bands.map(b => SS(b)), base = SS(L.base || (L.bands && L.bands[0])), dark = SS(L.dark || L.base || L.bands[1]);
  const cr = [];
  if (L.craters) { const Rg = rng(seed); for (let i = 0; i < 14 * L.craters; i++) cr.push([Rg() * 2 - 1, Rg() * 2 - 1, 0.06 + Rg() * 0.18]); }
  const shade = (S, l, i, j) => { const q = l + (bayer(i, j) - 0.5) * 0.2; return q > 0.8 ? S.l2 : q > 0.55 ? S.l1 : q > 0.3 ? S.base : q > 0.1 ? S.d1 : q > -0.05 ? S.d2 : S.d3; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5 - cx) / R, y = (j + 0.5 - cy) / R, r2 = x * x + y * y;
    // rings: an inclined ellipse, the near half in front of the planet, the far half behind
    if (rings) {
      const ry = y / 0.32, rr = Math.hypot(x, ry);
      if (rr > rings[0] && rr < rings[1] && (y > 0 || r2 > 1)) {
        const band = Math.floor((rr - rings[0]) / (rings[1] - rings[0]) * 7 + hash01(seed & 255, Math.floor(rr * 40), 9010) * 0.6);
        if (band !== 2) { const Rc = SS(L.ring[band % L.ring.length]); c[j * W + i] = r2 < 1.4 && y < 0.5 && y > 0 ? Rc.d1 : (x * lv[0] + y * lv[1] > 0 ? Rc.l1 : Rc.base); continue; }
      }
    }
    if (r2 > 1) continue;
    const z = Math.sqrt(1 - r2), lit = x * lv[0] + y * lv[1] + z * lv[2], lat = Math.asin(y), lon = Math.atan2(x, z) + spin;
    let S;
    if (L.bands && !L.haze) {
      const tw = Math.sin(lon * 3 + lat * 9 + seed) * 0.05 + vnoise(lon * 2.5, lat * 12, seed & 1023) * 0.12;
      S = bands[((Math.floor((lat + 1.6 + tw) * 5.2) % bands.length) + bands.length) % bands.length];
      if (L.spot) { const dx = (lon - 0.5 - spin) * 1.6, dy = (lat + 0.32) * 3.2; if (dx * dx + dy * dy < 0.09) S = SS(L.spot); }
    } else if (L.haze) {
      S = bands[Math.floor((lat + 1.6) * 3 + vnoise(lon * 2, lat * 5, seed & 1023) * 1.5) % bands.length];
    } else {
      const n = vnoise(x * 3 + seed % 7, y * 3, 9011);
      S = n > 0.62 ? dark : base;
      for (const [ux, uy, ur] of cr) { const d = Math.hypot(x - ux, y - uy); if (d < ur) { S = d > ur * 0.7 ? base : dark; break; } }
      if (L.lines && Math.abs(Math.sin(x * 9 + y * 4 + seed)) < 0.08) S = dark;
      if (L.caps && Math.abs(lat) > 1.15) S = SS('#eef3fb');
    }
    c[j * W + i] = shade(S, L.glow ? 1 : lit, i, j);
  }
  outlineBuf(c, W, H, pk('#0b0d18'));
  return { c, W, H };
}
const _sysSpr = new Map();
function bodySprite(b, R, k) {
  const key = b.name + ':' + R + ':' + k;
  let s = _sysSpr.get(key);
  if (!s) {
    if (_sysSpr.size > 200) _sysSpr.delete(_sysSpr.keys().next().value);
    const { c, W, H } = sphereBuf(b.look, R, k, ihash(b.name.length, b.orbit | 0, 9012), 0, b.rings);
    s = { cv: bufToCanvas(c, W, H), W, H };
    _sysSpr.set(key, s);
  }
  return s;
}

// ---- frame ------------------------------------------------------------------------------
function systemFrame(dt) {
  updateBoat(dt);
  const k = 1 - Math.exp(-dt * 3.2);
  cam.x += (boat.x + boat.vx * 0.55 - cam.x) * k;
  cam.y += (boat.y + boat.vy * 0.55 - cam.y) * k;
  stepZoom(dt, true, SYS.zoomK);
  updateSystem(dt);
  if (boat.cls.space !== 'system') return; // just left for the galaxy
  renderSystem();
}

function updateSystem(dt) {
  const L = boat.cls.len;
  systemPlace(dt);
  SYS.flash = Math.max(0, SYS.flash - dt * 1.2);
  // the Sun: too big, then (at full size) swallowed: it is drawn in, stretched toward the gas giant
  const s = SYS.sun;
  if (s.state === 0 && L >= SUN_PULL) { s.state = 1; s.t = 0; SYS.zoomK = 0.6; }
  if (s.state === 1) {
    s.t += dt;
    const e = smooth01(0.8, 7, s.t);
    s.x = boat.x * e * e * 0.95; s.y = boat.y * e * e * 0.95;
    s.shrink = Math.max(0.01, 1 - Math.pow(e, 1.2) * 0.99);
    s.ang = Math.atan2(boat.y - s.y, boat.x - s.x); s.stretch = 1 + 1.1 * Math.sin(Math.min(1, e * 1.15) * Math.PI);
    for (let i = 0; i < 4 + 10 * e; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * SUN_R * s.shrink;
      sysBit(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, rpick(['#fff6d0', '#ffd75e', '#ffae3b', '#ff7a2a']));
    }
    if (s.t >= 7.3) {
      s.state = 2; SYS.zoomK = 1; SYS.light = true; SYS.flash = 1.2;
      const top = STAGES[boat.stage].maxLen || boat.lenTarget * 1.3;
      grow((top * top - boat.lenTarget * boat.lenTarget) / GROW_K + 1);
    }
  }
  // the Sun gone, the giant burns: it swells into a red giant (the next stage)
  if (s.state === 2 && boat.cls.def === 'giant') { s.after = (s.after || 0) + dt; if (s.after > 2.4 && boat.stage < STAGES.length - 1) { evolve(); return; } }
  let still = false;
  if (boat.cls.def === 'redgiant') { const r = updateRedGiant(dt); if (r === 'gone') return; still = r; }
  // drifting rocks, sized to the gas giant
  const diag = Math.hypot(VW, VH) / ZOOM;
  if (!still && SYS.drift.length < 10 && Math.random() < dt * 2) {
    const a = Math.random() * Math.PI * 2, d = diag * (0.65 + Math.random() * 0.3), big = Math.random() < 0.15;
    const r = L * (big ? 0.6 + Math.random() * 0.3 : 0.03 + Math.pow(Math.random(), 1.5) * 0.22), h = a + Math.PI + (Math.random() - 0.5) * 1.4, v = L * (0.08 + Math.random() * 0.2);
    SYS.drift.push({ x: cam.x + Math.cos(a) * d, y: cam.y + Math.sin(a) * d, vx: Math.cos(h) * v, vy: Math.sin(h) * v, r, seed: (Math.random() * 1e6) | 0 });
  }
  for (let i = SYS.drift.length - 1; i >= 0; i--) {
    const r = SYS.drift[i];
    r.x += r.vx * dt; r.y += r.vy * dt;
    if (Math.hypot(r.x - cam.x, r.y - cam.y) > diag * 1.4) SYS.drift.splice(i, 1);
  }
  for (let i = SYS.bits.length - 1; i >= 0; i--) { const b = SYS.bits[i]; b.t += dt / b.dur; if (b.t >= 1) SYS.bits.splice(i, 1); }
  for (let i = SYS.flies.length - 1; i >= 0; i--) { const f = SYS.flies[i]; f.t += dt / 0.7; if (f.t >= 1) SYS.flies.splice(i, 1); }
}

function sysBit(x, y, col) {
  if (SYS.bits.length < 400) SYS.bits.push({ dx: x - boat.x, dy: y - boat.y, col, t: -Math.random() * 0.1, dur: 0.6 + Math.random() * 0.5, sw: 1 + Math.random() });
}
function sysFly(cv, x, y) { if (SYS.flies.length < 30) SYS.flies.push({ cv, x, y, t: 0, Z: ZOOM }); }

// ---- the swell and collapse ------------------------------------------------------------
// Having eaten the Sun you burn, and swell into a red giant: from 9,000 to 90,000 km over
// about RG_SWELL s (sooner if you feed), your surface rolling out across the orbits and
// engulfing whatever it reaches. At full size the fuel runs out: you flicker, fall in on
// yourself to a single bright point, hold in near silence, and blow apart in a supernova
// (into the galaxy realm: galaxy.js).
const RG_SWELL = 100;
const NOVA = { flicker: 2.6, fall: 3.8, still: 5.6 };
function updateRedGiant(dt) {
  const S2 = STAGES[boat.stage];
  if (!SYS.rg) SYS.rg = { t: 0, nova: null };
  const rg = SYS.rg;
  if (rg.nova) {
    const n = rg.nova;
    n.t += dt;
    if (n.t > NOVA.flicker && n.t < NOVA.fall) { // everything falls in
      for (let i = 0; i < 12; i++) { const a = Math.random() * Math.PI * 2, r = boat.len * (0.3 + Math.random() * 0.6); sysBit(boat.x + Math.cos(a) * r, boat.y + Math.sin(a) * r, rpick(['#ff9a40', '#e8601e', '#ffd080', '#c03a12'])); }
    }
    if (n.t >= NOVA.still && boat.stage < STAGES.length - 1) { SYS.flash = 1.4; evolve(); return 'gone'; } // the supernova
    return true;
  }
  rg.t += dt;
  boat.lenTarget = Math.min(S2.maxLen, boat.lenTarget * Math.exp(dt * Math.log(S2.maxLen / S2.len0) / RG_SWELL)); // (a steady swell, from wherever it is)
  // whatever the surface reaches is engulfed
  const R = boat.len * 0.5, R2 = R * R, near = (x, y, r) => (x - boat.x) ** 2 + (y - boat.y) ** 2 < (R * 0.95 + r) ** 2;
  let mass = 0;
  for (const b of SYS.bodies) {
    if (b.eaten || !near(b.x, b.y, b.R * 0.3)) continue;
    b.eaten = true; mass += 0.2 * b.R * b.R;
    for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2; sysBit(b.x + Math.cos(a) * b.R, b.y + Math.sin(a) * b.R, rpick(['#ffd080', '#ff9a40', '#e8601e'])); }
  }
  const B = SYS.belt;
  for (let i = 0; i < B.n; i++) if (!B.gone[i] && (B.x[i] - boat.x) ** 2 + (B.y[i] - boat.y) ** 2 < R2 * 0.9) { B.gone[i] = 1; mass += 0.05 * B.fit[i] * B.fit[i]; if (Math.random() < 0.1) sysBit(B.x[i], B.y[i], '#ff9a40'); }
  for (const c of SYS.comets) if (!c.gone && near(c.x, c.y, 0)) { c.gone = true; mass += c.fit * c.fit; }
  for (let i = SYS.drift.length - 1; i >= 0; i--) { const r = SYS.drift[i]; if (near(r.x, r.y, 0)) { SYS.drift.splice(i, 1); mass += 0.1 * r.r * r.r; } }
  if (mass > 0) grow(mass);
  if (boat.lenTarget >= S2.maxLen * 0.999 && boat.len >= S2.maxLen * 0.97) rg.nova = { t: 0 };
  return false;
}

// The red giant, R px: huge churning convection cells, darker toward the limb, breathing
// slowly, in a dim red corona. k shrinks it (the collapse), bright dims or flares it.
const RG_COLS = ['#2a0804', '#5a1206', '#8e1e0a', '#c03a12', '#e8601e', '#ff9a40', '#ffd080'].map(h => pk(h));
function drawRedGiant(cx, cy, R, k, bright) {
  const Rr = Math.max(1, R * k * (1 + 0.025 * Math.sin(T * 1.7))), E = 1.45, W = Math.ceil(Rr * E) * 2 + 2, c = new Uint32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5 - W / 2) / Rr, y = (j + 0.5 - W / 2) / Rr, r = Math.hypot(x, y);
    if (r > E) continue;
    const o = j * W + i;
    if (r > 1) { const q = Math.pow(1 - (r - 1) / (E - 1), 2.2) * 0.75 * Math.min(1, bright); if (q > bayer(i, j)) c[o] = r < 1.12 ? RG_COLS[3] : RG_COLS[2]; continue; }
    const limb = Math.sqrt(1 - r * r), n = vnoise(x * 2.6 + T * 0.12, y * 2.6 - T * 0.08, 9400) * 0.7 + vnoise(x * 6 - T * 0.2, y * 6, 9401) * 0.3;
    const b = (0.16 + limb * 0.62 + (n - 0.5) * 0.6) * bright;
    c[o] = RG_COLS[clamp(Math.floor(b * 7 + bayer(i, j) - 0.5), 0, 6)];
  }
  ctx.drawImage(bufToCanvas(c, W, W), Math.round(cx - W / 2), Math.round(cy - W / 2));
}

// ---- eating -----------------------------------------------------------------------------
const SYS_K = { rock: 0.75, moon: 0.85, giant: 0.75, comet: 1.5, belt: 0.65, drift: 0.14 }; // mass per km² of size (tuned for about 7 minutes)
function captureSystem(dt) {
  if (boat.cls.def === 'redgiant') return; // (it engulfs: updateRedGiant)
  const L = boat.cls.len, reach = L * 0.58;
  const push = (x, y, min) => { // too big: knocked aside
    const d = Math.hypot(boat.x - x, boat.y - y);
    if (d >= min) return;
    const nx = (boat.x - x) / (d || 1), ny = (boat.y - y) / (d || 1), c = boat.vx * nx + boat.vy * ny;
    boat.x = x + nx * min; boat.y = y + ny * min;
    if (c < 0) { boat.vx -= 1.6 * c * nx; boat.vy -= 1.6 * c * ny; }
    boat.bump = 0.25;
  };
  // the Sun: its heat throws you back until you can swallow it
  if (SYS.sun.state === 0) push(SYS.sun.x, SYS.sun.y, SUN_R + L * 0.5);
  // planets, moons and giants (a world going takes its moons with it)
  for (const b of SYS.bodies) {
    if (b.eaten) continue;
    const fit = 2 * b.R, d = Math.hypot(b.x - boat.x, b.y - boat.y);
    if (!canEat(b.kind === 'giant' ? 'giant' : b.kind === 'moon' ? 'moon' : 'planet', fit)) {
      if (smallFade(fit) > 0) push(b.x, b.y, b.R + L * 0.5);
      continue;
    }
    if (d > reach + b.R) continue;
    let mass = SYS_K[b.kind === 'giant' ? 'giant' : b.kind === 'moon' ? 'moon' : 'rock'] * fit * fit;
    b.eaten = true;
    const s = bodySprite(b, Math.max(1, Math.round(b.R * ZOOM)), lightBucket(b.x, b.y));
    sysFly(s.cv, b.x, b.y);
    for (const m of b.moons) if (!m.eaten) { m.eaten = true; mass += SYS_K.moon * 4 * m.R * m.R; }
    for (let i = 0; i < 30; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * b.R; sysBit(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, LOOKS[b.look].base || LOOKS[b.look].bands[0]); }
    grow(mass);
  }
  // the asteroid belt
  const B = SYS.belt;
  let mass = 0;
  for (let i = 0; i < B.n; i++) {
    if (B.gone[i]) continue;
    const dx = B.x[i] - boat.x, dy = B.y[i] - boat.y, fit = B.fit[i];
    if (Math.abs(dx) > reach + fit || Math.abs(dy) > reach + fit || !canEat('asteroid', fit)) continue;
    if (dx * dx + dy * dy > (reach + fit * 0.4) ** 2) continue;
    B.gone[i] = 1;
    mass += SYS_K.belt * fit * fit;
    if (fit * ZOOM > 2) sysFly(rockSprite(B.seed[i], Math.max(1, Math.round(fit * ZOOM / 2))).cv, B.x[i], B.y[i]);
  }
  if (mass) grow(mass);
  // comets
  for (const c of SYS.comets) {
    if (c.gone || !canEat('comet', c.fit) || Math.hypot(c.x - boat.x, c.y - boat.y) > reach + c.fit) continue;
    c.gone = true;
    for (let i = 0; i < 20; i++) sysBit(c.x + (Math.random() - 0.5) * c.fit * 4, c.y + (Math.random() - 0.5) * c.fit * 4, '#cfefff');
    grow(SYS_K.comet * c.fit * c.fit);
  }
  // drifting rocks: small ones are drawn in by gravity and swallowed, big ones knock you aside
  for (let i = SYS.drift.length - 1; i >= 0; i--) {
    const r = SYS.drift[i], d = Math.hypot(r.x - boat.x, r.y - boat.y), fit = 2 * r.r;
    if (canEat('asteroid', fit)) {
      if (d < reach * 2.5) { const pull = dt * L * 0.6 / Math.max(d, 1); r.x += (boat.x - r.x) * pull; r.y += (boat.y - r.y) * pull; }
      if (d < reach + r.r * 0.8) { sysFly(rockSprite(r.seed, Math.max(1, Math.round(r.r * ZOOM))).cv, r.x, r.y); SYS.drift.splice(i, 1); grow(SYS_K.drift * fit * fit); }
    } else push(r.x, r.y, L * 0.5 + r.r);
  }
}

// ---- drawing ------------------------------------------------------------------------------
// Sun granulation: a tile of noise, sampled in screen pixels so the granules
// stay a few pixels across at any zoom.
let SUN_TILE = null;
function sunTile() {
  if (SUN_TILE) return SUN_TILE;
  const N = 128, t = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2, b = j / N * Math.PI * 2; // periodic: sample a torus
    t[j * N + i] = fbm(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + Math.cos(b) * 3, 9020, 3) * 0.6 + vnoise(Math.sin(b) * 9 + i * 0.37, j * 0.41, 9021) * 0.4;
  }
  return (SUN_TILE = { N, t });
}
const SUN_COLS = ['#ff6a24', '#ff8a2e', '#ffae3b', '#ffd75e', '#fff0a8', '#fffbe6'].map(c => hexRGB(c));
const SUN_SPOTS = [[0.3, -0.2, 0.07], [-0.42, 0.25, 0.05], [0.05, 0.48, 0.06], [-0.15, -0.55, 0.04]];

// The Sun (and its corona) into the frame, centred at (cx, cy) with radius
// P px, stretched by s along angle ang (while it's swallowed).
// Corona falloff by squared radius (1 .. CR²): dither strength, wash alpha, colour mix.
const SUN_CR = 1.9, SUN_LUT_N = 512, _sunLut = (() => {
  const q = new Float32Array(SUN_LUT_N), m = new Float32Array(SUN_LUT_N);
  for (let k = 0; k < SUN_LUT_N; k++) {
    const r = Math.sqrt(1 + (SUN_CR * SUN_CR - 1) * (k + 0.5) / SUN_LUT_N), f = 1 - (r - 1) / (SUN_CR - 1);
    q[k] = Math.pow(f, 2.2); m[k] = 1 - f;
  }
  return { q, m };
})();
const SUN_SPOTS_F = new Float32Array(SUN_SPOTS.flat());

function drawSun(buf, w, h, cx, cy, P, ang, s) {
  const G2 = sunTile(), N = G2.N, ca = Math.cos(ang), sa = Math.sin(ang), s2 = 1 / Math.sqrt(s), CR = SUN_CR, CR2 = CR * CR;
  const ext = P * CR * Math.max(s, 1);
  const x0 = Math.max(0, Math.floor(cx - ext)), x1 = Math.min(w, Math.ceil(cx + ext)), y0 = Math.max(0, Math.floor(cy - ext)), y1 = Math.min(h, Math.ceil(cy + ext));
  const drift = (T * 3) | 0, rot = T * 0.02, cr = Math.cos(rot), sr = Math.sin(rot);
  const iP2 = 1 / (P * P), iP = 1 / P, is = 1 / s, is2 = 1 / s2, lutK = SUN_LUT_N / (CR2 - 1), LQ = _sunLut.q, LM = _sunLut.m;
  const cA = SUN_COLS[4], cB = SUN_COLS[1], dR = cB[0] - cA[0], dG = cB[1] - cA[1], dB = cB[2] - cA[2];
  const spots = SUN_SPOTS_F, nS = spots.length, gt = G2.t, gi = ((drift >> 1) % N + N) % N;
  for (let j = y0; j < y1; j++) {
    const dy = j + 0.5 - cy, uy = dy * sa * is, vy = dy * ca * is2, row = ((j + drift) % N + N) % N * N;
    for (let i = x0; i < x1; i++) {
      const dx = i + 0.5 - cx, u = dx * ca * is + uy, v = -dx * sa * is2 + vy, r2 = (u * u + v * v) * iP2;
      if (r2 > CR2) continue;
      const o = j * w + i;
      if (r2 > 1) { // the corona: a faint wash, and a dither of bright pixels thinning outward
        const k = ((r2 - 1) * lutK) | 0, q = LQ[k < SUN_LUT_N ? k : SUN_LUT_N - 1];
        if (q <= 0.004) continue;
        const m = LM[k < SUN_LUT_N ? k : SUN_LUT_N - 1], cr2 = cA[0] + dR * m, cg = cA[1] + dG * m, cb = cA[2] + dB * m;
        if (q * 0.85 > bayer(i, j)) { buf[o] = (255 << 24 | (cb | 0) << 16 | (cg | 0) << 8 | (cr2 | 0)) >>> 0; continue; }
        const c = buf[o], A = q * 0.45, B = 1 - A;
        buf[o] = (255 << 24 | ((((c >>> 16) & 255) * B + cb * A) | 0) << 16 | ((((c >>> 8) & 255) * B + cg * A) | 0) << 8 | (((c & 255) * B + cr2 * A) | 0)) >>> 0;
        continue;
      }
      // the disc: granules, darker toward the limb, the odd sunspot
      const nx = u * iP, ny = v * iP, limb = Math.sqrt(1 - r2);
      const g = gt[row + (i + gi) % N];
      let b = 0.35 + limb * 0.55 + (g - 0.5) * 0.45;
      const sx = nx * cr - ny * sr, sy = nx * sr + ny * cr;
      for (let k = 0; k < nS; k += 3) {
        const ex = sx - spots[k], ey = sy - spots[k + 1], pr = spots[k + 2], d2 = ex * ex + ey * ey;
        if (d2 < pr * pr) b = d2 < pr * pr * 0.3025 ? 0.05 : Math.min(b, 0.25);
      }
      const ci = Math.floor(b * 6 + bayer(i, j) - 0.5), col = SUN_COLS[ci < 0 ? 0 : ci > 5 ? 5 : ci];
      buf[o] = (255 << 24 | col[2] << 16 | col[1] << 8 | col[0]) >>> 0;
    }
  }
}

// The gas giant you've become: no calm banded world but a churning, menacing one. Its
// bands shear past each other (each latitude turning at its own speed), torn by
// turbulence; storms wheel in them, the biggest a baleful red eye; lightning forks in
// the dark. Having swallowed the Sun it burns: the same churn, in fire, its storms dark
// as sunspots, plasma arcing where the lightning was.
const GSELF = {
  turb: null,
  storms: [ // latitude, longitude, size (rad), swirl, the eye?
    { lat: 0.38, lon: 0.6, rx: 0.42, ry: 0.24, swirl: 3.2, eye: true },
    { lat: -0.52, lon: 2.4, rx: 0.24, ry: 0.15, swirl: -3.6 },
    { lat: -0.12, lon: 4.1, rx: 0.2, ry: 0.12, swirl: 4.2 },
    { lat: 0.78, lon: 3.3, rx: 0.2, ry: 0.13, swirl: -3 },
  ],
  bolts: [],
};
const GS_DARK = ['#1e1426', '#3d1a30', '#6e2230', '#9c3a2a', '#c06a34', '#5a3a5e', '#2c2440', '#7a2a3a'].map(h => SS(h));
const GS_FIRE = ['#7a1408', '#c8320e', '#ff6a1c', '#ffb040', '#ffe8a0', '#ff8a2a', '#e8501a', '#ffd36a'].map(h => SS(h));
// band speeds by latitude: the bands shear past each other
const gsSpin = lat => 0.32 + 0.16 * Math.sin(lat * 7.3) + 0.06 * Math.sin(lat * 17);

// turbulence in (longitude, latitude), wrapping east-west
function gsTurb() {
  if (GSELF.turb) return GSELF.turb;
  const W = 256, H = 128, t = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const a = i / W * Math.PI * 2, y = j / H * 6;
    t[j * W + i] = fbm(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + y * 1.7, 9300, 4) - 0.5;
  }
  return (GSELF.turb = { W, H, t });
}

function drawGiant(cx, cy, R) {
  const star = !!SYS.light, [lx0, ly0] = lightFrom(), la = Math.atan2(ly0 - boat.y, lx0 - boat.x);
  const L = [Math.cos(la) * 0.9, Math.sin(la) * 0.9, 0.25], ll = Math.hypot(...L); // (from the side: half of it in shadow, where the lightning shows)
  const PAL = star ? GS_FIRE : GS_DARK, TB = gsTurb(), W = 2 * R + 2, c = new Uint32Array(W * W), tt = T;
  // lightning: forks spring up in the storms and along the dark bands, flicker and die
  const B = GSELF.bolts;
  if (Math.random() < (star ? 0.35 : 0.22)) {
    const st = GSELF.storms[(Math.random() * GSELF.storms.length) | 0], near = Math.random() < 0.6;
    B.push({ lat: near ? st.lat + (Math.random() - 0.5) * st.ry * 2 : (Math.random() - 0.5) * 2.4, lon: near ? st.lon + tt * gsSpin(st.lat) + (Math.random() - 0.5) * st.rx * 2 : Math.random() * Math.PI * 2, life: 0.12 + Math.random() * 0.22, seed: (Math.random() * 1e6) | 0 });
  }
  for (let i = B.length - 1; i >= 0; i--) if ((B[i].life -= 1 / 60) <= 0) B.splice(i, 1);
  const flashes = [];
  for (const b of B) {
    const sl = b.lon - tt * gsSpin(b.lat); // it rides its band round: where that puts it on the disc
    flashes.push({ x: Math.cos(b.lat) * Math.sin(sl), y: Math.sin(b.lat), z: Math.cos(b.lat) * Math.cos(sl), b });
  }
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5 - W / 2) / R, y = (j + 0.5 - W / 2) / R, r2 = x * x + y * y;
    if (r2 > 1) continue;
    const z = Math.sqrt(1 - r2), lat = Math.asin(y), cl = Math.cos(lat);
    let lon = Math.atan2(x, z) + tt * gsSpin(lat), lt = lat, tint = 0, eye = 0;
    // storms: the bands are wound round them
    for (const st of GSELF.storms) {
      const slon = st.lon + tt * gsSpin(st.lat);
      let dl = ((lon - slon) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      const du = dl * cl / st.rx, dv = (lat - st.lat) / st.ry, d = Math.hypot(du, dv);
      if (d >= 1) continue;
      const a = st.swirl * (1 - d) * (1 - d) + tt * 0.8 * Math.sign(st.swirl), ca = Math.cos(a), sa = Math.sin(a);
      const ru = du * ca - dv * sa, rv = du * sa + dv * ca;
      lon = slon + ru * st.rx / Math.max(0.2, cl); lt = st.lat + rv * st.ry;
      tint = Math.max(tint, 1 - d);
      if (st.eye) eye = 1 - d;
    }
    const ti = TB.t[(((lt / Math.PI + 0.5) * TB.H) | 0) * TB.W + ((((lon / (Math.PI * 2)) % 1 + 1) % 1 * TB.W) | 0)] || 0;
    const band = lt * 5.5 + ti * 2.2 + 0.35 * Math.sin(lon * 2 + lt * 4);
    let S = PAL[((Math.floor(band) % PAL.length) + PAL.length) % PAL.length];
    const fr = band - Math.floor(band);
    // the storms darken (or, in fire, blacken like sunspots); the great one is an eye
    if (tint > 0) S = star ? (tint > 0.55 ? GS_DARK[0] : tint > 0.3 ? GS_DARK[2] : S) : (tint > 0.5 ? GS_DARK[2] : tint > 0.25 ? GS_DARK[1] : S);
    if (eye > 0.72) S = star ? GS_FIRE[4] : GS_DARK[0];
    else if (eye > 0.55) S = star ? GS_DARK[0] : GS_FIRE[2];
    let l = star ? 0.55 + (fr - 0.5) * 0.3 + ti * 0.4 : (x * L[0] + y * L[1] + z * L[2]) / ll * 1.3 - 0.2;
    l += (bayer(i, j) - 0.5) * 0.22 - (1 - z) * 0.25; // and darker toward the limb
    if (eye > 0.55 && eye <= 0.72 && !star) l = Math.max(l, 0.5); // the eye's ring glows, day or night
    let col = l > 0.85 ? S.l2 : l > 0.55 ? S.l1 : l > 0.25 ? S.base : l > 0 ? S.d1 : l > -0.3 ? S.d2 : S.d3;
    // lightning lights up the cloud round it (it shows in the shadow; by day only the bolt does)
    if (star || l < 0.35) for (const f of flashes) {
      if (f.z <= 0) continue;
      const dd = (x - f.x) ** 2 + (y - f.y) ** 2;
      if (dd < 0.008 && bayer(i, j) < (1 - dd / 0.008) * 0.8) col = star ? pk('#fff6d0') : pk('#8f7fe0');
    }
    c[j * W + i] = col;
  }
  outlineBuf(c, W, W, pk('#0b0d18'));
  if (star) { // it shines now: a dithered halo, breathing
    const g = haloSprite(R, Math.floor(T * 4) % 4);
    ctx.drawImage(g, Math.round(cx - g.width / 2), Math.round(cy - g.height / 2));
  }
  ctx.drawImage(bufToCanvas(c, W, W), Math.round(cx - W / 2), Math.round(cy - W / 2));
  // the bolts themselves: a jagged fork of light
  for (const f of flashes) {
    if (f.z <= 0) continue;
    // a main stroke zigzagging one way, and a branch off it
    const seg = Math.max(2, R * 0.075), dir = hash01(f.b.seed, 0, 9311) * Math.PI * 2;
    ctx.fillStyle = star ? '#ffffff' : '#f4f2ff';
    for (const [n, a0, x0, y0] of [[4 + (f.b.seed % 3), dir, cx + f.x * R, cy + f.y * R], [2, dir + 0.9, null, null]]) {
      let px = x0 === null ? f.bx : x0, py = y0 === null ? f.by : y0;
      if (px === undefined) continue;
      for (let k = 0; k < n; k++) {
        const a = a0 + (hash01(f.b.seed, k + (x0 === null ? 9 : 0), 9310) - 0.5) * 1.6, nx = px + Math.cos(a) * seg, ny = py + Math.sin(a) * seg;
        for (let q = 0; q <= 4; q++) { const qx = px + (nx - px) * q / 4, qy = py + (ny - py) * q / 4; if ((qx - cx) ** 2 + (qy - cy) ** 2 < (R - 1) * (R - 1)) ctx.fillRect(Math.round(qx), Math.round(qy), 1, 1); }
        px = nx; py = ny;
        if (x0 !== null && k === 1) { f.bx = px; f.by = py; }
      }
    }
  }
}

// A round glow round the ignited giant: bright pixels dithered thinner outward.
const _halo = new Map();
function haloSprite(R, f) {
  const key = R + ':' + f;
  let cv = _halo.get(key);
  if (cv) return cv;
  const E = 1.9 + 0.08 * Math.sin(f * Math.PI / 2), W = Math.ceil(2 * R * E) + 2, c = new Uint32Array(W * W), A = pk('#ffd75e'), B = pk('#ff9a3c'), C = pk('#fff0a8');
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const r = Math.hypot(i + 0.5 - W / 2, j + 0.5 - W / 2) / R;
    if (r < 1 || r > E) continue;
    const q = Math.pow(1 - (r - 1) / (E - 1), 1.8);
    if (q * 0.95 > bayer(i + f, j)) c[j * W + i] = r < 1.15 ? C : r < 1.4 ? A : B;
  }
  cv = bufToCanvas(c, W, W);
  if (_halo.size > 40) _halo.delete(_halo.keys().next().value);
  _halo.set(key, cv);
  return cv;
}

// The gas giant's own rings, thickening as it grows (back half behind it, front half before).
const GIANT_RING = ['#8a6a7a', '#5a4a6a', '#b0848a', '#3d2a40', '#c98a6a'];
function drawGiantRing(cx, cy, R, front) {
  const n = Math.round(20 + growthProgress() * 260), spread = 0.2 + growthProgress() * 0.9;
  for (let i = 0; i < n; i++) {
    const a = hash01(i, 0, 9040) * Math.PI * 2 + T * (0.2 + hash01(i, 1, 9041) * 0.2), rr = R * (1.4 + hash01(i, 2, 9042) * spread);
    const s = Math.sin(a);
    if ((s > 0) !== front) continue;
    ctx.fillStyle = GIANT_RING[i % GIANT_RING.length];
    ctx.fillRect(Math.round(cx + Math.cos(a) * rr), Math.round(cy + s * rr * 0.3), 1, 1);
  }
}

function renderSystem() {
  const w = VW, h = VH, Z = ZOOM;
  if (!SYS.img || SYS.img.width !== w || SYS.img.height !== h) { SYS.img = new ImageData(w, h); SYS.buf = new Uint32Array(SYS.img.data.buffer); }
  const buf = SYS.buf;
  const ox = Math.round(boat.x * Z) - Math.round((boat.x - cam.x) * Z + w / 2), oy = Math.round(boat.y * Z) - Math.round((boat.y - cam.y) * Z + h / 2);
  SYS.view = { ox, oy, Z };
  buf.fill(pk('#070b1f'));
  const sx = Math.floor(cam.x * 0.004), sy = Math.floor(cam.y * 0.004);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const hs = hash01(i + sx, j + sy, 7990);
    if (hs < 0.004) buf[j * w + i] = hs < 0.001 ? pk('#ffffff') : pk('#9aa6d6');
  }
  const s = SYS.sun;
  if (s.state !== 2) drawSun(buf, w, h, s.x * Z - ox, s.y * Z - oy, SUN_R * Z * s.shrink, s.ang, s.state === 1 ? s.stretch : 1);
  ctx.putImageData(SYS.img, 0, 0);
  const on = (x, y, r) => x * Z - ox + r > 0 && x * Z - ox - r < w && y * Z - oy + r > 0 && y * Z - oy - r < h;
  // the belt
  const B = SYS.belt;
  for (let i = 0; i < B.n; i++) {
    if (B.gone[i]) continue;
    const fit = B.fit[i], a = smallFade(fit);
    if (a <= 0 || !on(B.x[i], B.y[i], fit * Z)) continue;
    const R = Math.round(fit * Z / 2);
    if (R < 1) { ctx.fillStyle = '#8a7f74'; ctx.fillRect(Math.round(B.x[i] * Z - ox), Math.round(B.y[i] * Z - oy), 1, 1); continue; }
    const sp = rockSprite(B.seed[i], R);
    ctx.globalAlpha = a;
    ctx.drawImage(sp.cv, Math.round(B.x[i] * Z - ox - sp.R), Math.round(B.y[i] * Z - oy - sp.R));
    ctx.globalAlpha = 1;
  }
  // comets: tails streaming away from the Sun
  for (const c of SYS.comets) {
    if (c.gone || smallFade(c.fit) <= 0) continue;
    const [lx, ly] = lightFrom(), d = Math.hypot(c.x - lx, c.y - ly) || 1, tl = Math.min(9000, 1.6e8 / d) * Z, ux = (c.x - lx) / d, uy = (c.y - ly) / d;
    const cx = c.x * Z - ox, cy = c.y * Z - oy;
    if (!on(c.x, c.y, tl + 4)) continue;
    for (let k = 0; k < tl; k += 1) {
      const f = 1 - k / tl, wob = Math.sin(k * 0.3 + T * 2) * k * 0.04;
      ctx.globalAlpha = f * 0.7;
      ctx.fillStyle = k % 3 ? '#a6ecf6' : '#ffffff';
      ctx.fillRect(Math.round(cx + ux * k - uy * wob), Math.round(cy + uy * k + ux * wob), 1, 1);
    }
    ctx.globalAlpha = 1;
    const R = Math.max(1, Math.round(c.fit * Z / 2));
    ctx.fillStyle = '#eef6ff';
    ctx.fillRect(Math.round(cx) - (R >> 1), Math.round(cy) - (R >> 1), R, R);
  }
  // planets, giants, moons (giants first, so their moons pass in front)
  for (const pass of [0, 1]) for (const b of SYS.bodies) {
    if (b.eaten || (b.kind === 'moon') !== !!pass) continue;
    const fit = 2 * b.R, a = smallFade(fit), R = Math.max(1, Math.round(b.R * Z));
    if (a <= 0 || !on(b.x, b.y, R * (b.rings ? b.rings[1] : 1) + 2) || R > 1500) continue;
    const sp = bodySprite(b, R, lightBucket(b.x, b.y));
    ctx.globalAlpha = a;
    ctx.drawImage(sp.cv, Math.round(b.x * Z - ox - sp.W / 2), Math.round(b.y * Z - oy - sp.H / 2));
    ctx.globalAlpha = 1;
  }
  // drifting rocks
  for (const r of SYS.drift) {
    const sp = rockSprite(r.seed, Math.max(1, Math.round(r.r * Z)));
    ctx.drawImage(sp.cv, Math.round(r.x * Z - ox - sp.R), Math.round(r.y * Z - oy - sp.R));
  }
  // things flying in whole
  for (const f of SYS.flies) {
    const e = f.t * f.t, th = 1.8 * f.t, c = Math.cos(th), sn = Math.sin(th), dx = f.x - boat.x, dy = f.y - boat.y, kk = 1 - e;
    const x = boat.x + (dx * c - dy * sn) * kk, y = boat.y + (dx * sn + dy * c) * kk, sc = (Z / f.Z) * (1 - f.t * 0.85);
    const W2 = Math.max(1, Math.round(f.cv.width * sc)), H2 = Math.max(1, Math.round(f.cv.height * sc));
    ctx.globalAlpha = 1 - f.t * 0.5;
    ctx.drawImage(f.cv, Math.round(x * Z - ox - W2 / 2), Math.round(y * Z - oy - H2 / 2), W2, H2);
  }
  ctx.globalAlpha = 1;
  // the gas giant in its ring (or the red giant it swells into, and its collapse)
  const R = Math.max(2, Math.round(boat.len * Z / 2)), cx = Math.round(boat.x * Z - ox), cy = Math.round(boat.y * Z - oy) + (boat.bump > 0 ? 1 : 0);
  const nova = SYS.rg && SYS.rg.nova;
  if (boat.cls.def === 'redgiant') {
    if (nova && nova.t > NOVA.fall) { ctx.fillStyle = 'rgba(3,4,12,0.9)'; ctx.fillRect(0, 0, w, h); }
    if (!nova) drawRedGiant(cx, cy, R, 1, 1);
    else if (nova.t < NOVA.flicker) drawRedGiant(cx, cy, R, 1 - 0.08 * nova.t / NOVA.flicker, 0.5 + 0.5 * hash01(FRAME >> 1, 0, 9410));
    else if (nova.t < NOVA.fall) drawRedGiant(cx, cy, R, Math.max(0.02, (1 - smooth01(NOVA.flicker, NOVA.fall, nova.t)) ** 2), 1.2);
    else { // a single bright point, in near silence
      ctx.fillStyle = '#fff6e0'; ctx.fillRect(cx - 1, cy - 1, 2, 2);
      if ((FRAME >> 3) & 1) { ctx.fillStyle = 'rgba(255,240,210,0.5)'; ctx.fillRect(cx - 3, cy, 6, 1); ctx.fillRect(cx, cy - 3, 1, 6); }
    }
  } else {
    drawGiantRing(cx, cy, R, false);
    drawGiant(cx, cy, R);
    drawGiantRing(cx, cy, R, true);
  }
  // debris and plasma spiralling in
  for (const b of SYS.bits) {
    if (b.t < 0) continue;
    const e = Math.pow(b.t, 1.4), th = b.sw * b.t, c = Math.cos(th), sn = Math.sin(th), kk = 1 - e;
    const x = boat.x + (b.dx * c - b.dy * sn) * kk, y = boat.y + (b.dx * sn + b.dy * c) * kk;
    ctx.fillStyle = b.col;
    ctx.fillRect(Math.round(x * Z - ox), Math.round(y * Z - oy), 1, 1);
  }
  // a flash: arriving here, and swallowing the Sun
  if (SYS.flash > 0) { ctx.fillStyle = `rgba(255,250,230,${Math.min(1, SYS.flash).toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
}
