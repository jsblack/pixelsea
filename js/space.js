'use strict';
// ---------------------------------------------------------------------------
// Orbit: the planetoid (form 7).
//
// When the moon blots out the view, the floating island collapses into a
// planetoid in orbit over the very spot it was flying above. This realm has
// its own coordinates, in km, with the planet (globe.js) at the origin,
// spinning so every continent comes round. The planetoid stays in orbit over
// the planet's face (free flight comes with the gas giant): you push the way
// you want to go across it, and the planet turns beneath you:
//   - it tears whole landmasses off the planet as it passes over them, once
//     they fit: islets first, then small continents, then the great ones
//     (ice caps give a little sooner); the rest is too big and stays put
//   - ring stations circle in low orbit, over the face, and asteroids drift
//     by: snacks
//   - once big enough its gravity pulls the moon out of orbit and in
//   - and finally it swallows the planet itself
// A ring of debris round it thickens as it grows (its progress cue).
// ---------------------------------------------------------------------------

const SPACE = {
  on: false, spin: 0, spinRate: (Math.PI * 2) / 55, // one turn of the planet in 55 s
  home: null,              // world position to return to (dev keys)
  img: null, buf: null, tex: null,
  view: null,              // the last frame: { ox, oy, Z, pcx, pcy, P }
  moon: null, planet: null,
  zoomK: 1,                // the camera leans in for the set pieces
  rocks: [], stations: [], bits: [], flies: [],
};
const MOON_ORBIT = 250, MOON_KM = 36;   // its orbit's radius and its own
// The moon's orbit is tilted toward us: an ellipse (squashed to MOON_TILT, rolled by
// MOON_ROLL) whose near half crosses in front of the planet's lower face and whose far
// half passes behind it. Once a minute and a bit (MOON_W) it swings round.
const MOON_TILT = 0.45, MOON_ROLL = -0.3, MOON_W = (Math.PI * 2) / 75;
const MOON_PULL = 90, PLANET_PULL = 170; // planetoid sizes (km) at which they come in
const MOON_MASS = 3800;
const LAND_SLACK = 1.3, ICE_SLACK = 2.5; // how much bigger than the planetoid a landmass / ice cap can be and still come away

// ---- entering and leaving ---------------------------------------------------------------
function spaceEnter(wx, wy) {
  if (GLOBE.next < 0) globeStart(wx, wy);
  globeBuild(Infinity);
  globeLabels();
  const [lon, lat] = globeLonLat(wx, wy), la = clamp(lat, -0.5, 0.5); // (well over the planet, even if it had flown off the map's edge)
  SPACE.home = { x: wx, y: wy };
  SPACE.spin = lon;
  // over the very spot it was flying above
  boat.x = 0; boat.y = -PLANET_KM * Math.sin(la); boat.vx = boat.vy = 0; boat.alt = 0;
  cam.x = boat.x; cam.y = boat.y;
  // the moon carries on from its pass across the island's view: it left toward the lower
  // left, in front, and swings on round the planet from there
  SPACE.moon = { a: Math.PI / 2 + 0.5, dir: 1, r: MOON_ORBIT, w: MOON_W, state: 0, t: 0, x: 0, y: 0, z: 1, sc: 1, grab: false, back: false };
  moonPlace(SPACE.moon);
  SPACE.planet = { state: 0, t: 0, x: 0, y: 0, k: 0, shrink: 1, ang: 0, stretch: 1 };
  SPACE.zoomK = 1;
  SPACE.rocks = []; SPACE.bits = []; SPACE.flies = [];
  SPACE.stations = [];
  const R = rng(ihash(3, 4, 8900));
  for (let i = 0; i < 12; i++) SPACE.stations.push({ r: PLANET_KM * (0.3 + R() * 0.62), a: R() * Math.PI * 2, w: (R() < 0.5 ? -1 : 1) * (0.18 + R() * 0.2), s: 3 + R() * 6, seed: (R() * 1e6) | 0 });
  SPACE.on = true;
  lastView = null;
  zoomTo(zoomFor(boat.len), true);
}

// Where the moon is on its tilted orbit: screen-plane x, y (km), depth z (km, + toward us)
// and a perspective scale.
function moonPlace(m) {
  const c = Math.cos(m.a), s = Math.sin(m.a), ex = c * m.r, ey = s * m.r * MOON_TILT, cr = Math.cos(MOON_ROLL), sr = Math.sin(MOON_ROLL);
  m.x = ex * cr - ey * sr; m.y = ex * sr + ey * cr; m.z = s * m.r; m.sc = 1 + 0.25 * s;
}

// The planetoid stays in orbit over the planet's face, eating the planet below. Moving out
// toward the limb it slows (its outward speed falls to nothing at ORBIT_HOLD of the
// planet's radius) and slides along the edge instead. Let go while the planet is whole.
const ORBIT_SOFT = 0.55, ORBIT_HOLD = 0.8;
function holdInOrbit() {
  const p = SPACE.planet;
  if (!p || p.state !== 0) return;
  const dx = boat.x - p.x, dy = boat.y - p.y, d = Math.hypot(dx, dy), R0 = PLANET_KM * ORBIT_SOFT, R1 = PLANET_KM * ORBIT_HOLD;
  if (d <= R0) return;
  const nx = dx / d, ny = dy / d, out = boat.vx * nx + boat.vy * ny, cap = boat.cls.maxSpd * clamp((R1 - d) / (R1 - R0), 0, 1);
  if (out > cap) { boat.vx -= (out - cap) * nx; boat.vy -= (out - cap) * ny; }
  if (d > R1) { boat.x = p.x + nx * R1; boat.y = p.y + ny * R1; } // (knocked out by a rock)
}

// Leaving orbit: back down to the world (dev keys), or on to the star system.
function spaceLeave(to) {
  SPACE.on = false;
  if (!to && SPACE.home) { boat.x = SPACE.home.x; boat.y = SPACE.home.y; cam.x = boat.x; cam.y = boat.y; }
  else SPACE.resume = { x: boat.x, y: boat.y };
}
// Back from the star system (dev keys): orbit as it was left.
function spaceResume() {
  if (!SPACE.planet) { spaceEnter(boat.x, boat.y); return; }
  SPACE.on = true;
  boat.x = SPACE.resume ? SPACE.resume.x : 0; boat.y = SPACE.resume ? SPACE.resume.y : 0; boat.vx = boat.vy = 0;
  cam.x = boat.x; cam.y = boat.y;
  if (SPACE.planet.state === 2) SPACE.planet.after = 0;
  zoomTo(zoomFor(boat.len), true);
}

// ---- sprites ------------------------------------------------------------------------------
const _spaceSpr = new Map();
function spaceSprite(key, make) {
  let s = _spaceSpr.get(key);
  if (!s) {
    if (_spaceSpr.size > 300) _spaceSpr.delete(_spaceSpr.keys().next().value);
    s = make();
    _spaceSpr.set(key, s);
  }
  return s;
}
const ROCK = SS('#8a7f74'), ROCKD = SS('#6b625c');

// A lumpy asteroid R px across, lit from the upper left.
function rockSprite(seed, R) {
  return spaceSprite('r' + seed + ':' + R, () => {
    const W = 2 * R + 2, c = new Uint32Array(W * W), S = seed % 2 ? ROCK : ROCKD;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5 - W / 2) / R, y = (j + 0.5 - W / 2) / R, a = Math.atan2(y, x);
      const lim = 0.82 + 0.18 * vnoise(a * 1.6 + 3, seed & 255, 8910);
      const r = Math.hypot(x, y);
      if (r > lim) continue;
      const z = Math.sqrt(Math.max(0, 1 - (r / lim) ** 2)), l = -0.55 * x / lim - 0.48 * y / lim + 0.68 * z + (vnoise(x * 3 + seed, y * 3, 8911) - 0.5) * 0.5;
      c[j * W + i] = l > 0.7 ? S.l1 : l > 0.35 ? S.base : l > 0.05 ? S.d1 : S.d3;
    }
    outlineBuf(c, W, W, pk('#0b0d18'));
    return { cv: bufToCanvas(c, W, W), R: W / 2 };
  });
}

// A wheel station: a ring on spokes round a hub, with solar panels.
function stationSprite(R) {
  return spaceSprite('s' + R, () => {
    const W = 2 * R + 3, c = new Uint32Array(W * W), WH = SS('#e8ebf2'), PAN = SS('#3f7fd1');
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5 - W / 2) / R, y = (j + 0.5 - W / 2) / R * 1.6, r = Math.hypot(x, y), e = 1 / R;
      let col = 0;
      if (Math.abs(r - 0.85) < Math.max(0.12, e)) col = y < 0 ? WH.l1 : WH.d1;
      else if (r < 0.85 && (Math.abs(x) < e * 0.8 || Math.abs(y) < e * 0.8)) col = WH.d2;
      if (r < 0.22) col = WH.base;
      if (Math.abs(y) < 0.18 && Math.abs(x) > 1 && Math.abs(x) < 1.45) col = (i & 1) ? PAN.base : PAN.l1;
      if (col) c[j * W + i] = col;
    }
    outlineBuf(c, W, W, pk('#0b0d18'));
    return { cv: bufToCanvas(c, W, W), R: W / 2 };
  });
}

// The planetoid: a rocky little world, mottled with what it ate (fields,
// seas, snow, the odd city glinting), turning as it goes.
function drawPlanetoid(cx, cy, R) {
  const W = 2 * R + 2, img = new ImageData(W, W), c = new Uint32Array(img.data.buffer), spin = T * 0.35;
  const P = [ROCK, ROCKD, SS('#4c9a4a'), SS('#3f7fd1'), SS('#e6edf8'), SS('#b8b3c9')];
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5 - W / 2) / R, y = (j + 0.5 - W / 2) / R, r2 = x * x + y * y;
    if (r2 > 1) continue;
    const z = Math.sqrt(1 - r2), lon = Math.atan2(x, z) + spin, lat = Math.asin(y);
    const u = Math.cos(lat) * Math.cos(lon), v = Math.cos(lat) * Math.sin(lon), n = fbm(u * 2 + 5, v * 2 + lat * 1.3, 8920, 3);
    let S = n > 0.62 ? P[2] : n < 0.32 ? P[3] : n > 0.55 ? P[5] : P[(vnoise(u * 5, v * 5 + lat * 2, 8921) > 0.55) | 0];
    if (Math.abs(lat) > 1.2) S = P[4];
    const l = -0.52 * x - 0.46 * y + 0.72 * z + (bayer(i, j) - 0.5) * 0.18;
    c[j * W + i] = l > 0.75 ? S.l2 : l > 0.45 ? S.l1 : l > 0.15 ? S.base : l > -0.15 ? S.d1 : S.d3;
  }
  outlineBuf(c, W, W, pk('#0b0d18'));
  const cv = makeCanvas(W, W);
  cv.getContext('2d').putImageData(img, 0, 0);
  ctx.drawImage(cv, Math.round(cx - W / 2), Math.round(cy - W / 2));
}

// The debris ring: back half behind the planetoid, front half before it.
const DEBRIS_COLS = ['#c9a77a', '#9b938c', '#e6edf8', '#7cc15a', '#8a7f74', '#f0b043'];
function drawRing(cx, cy, R, front) {
  const n = Math.round(14 + growthProgress() * 150), spread = 0.15 + growthProgress() * 0.5;
  const p = SPACE.planet, fall = p && p.state === 2 ? clamp(1 - (p.after || 0) / 1.6, 0, 1) : 1; // collapsing at the end
  for (let i = 0; i < n; i++) {
    const a = hash01(i, 0, 8930) * Math.PI * 2 + T * (0.4 + hash01(i, 1, 8931) * 0.3), rr = R * (1 + (0.35 + hash01(i, 2, 8932) * spread * 1.6) * fall);
    const s = Math.sin(a);
    if ((s > 0) !== front) continue;
    ctx.fillStyle = DEBRIS_COLS[i % DEBRIS_COLS.length];
    ctx.fillRect(Math.round(cx + Math.cos(a) * rr), Math.round(cy + s * rr * 0.32), 1, 1);
  }
}

// ---- frame ----------------------------------------------------------------------------
function spaceFrame(dt) {
  updateBoat(dt);
  const lead = 0.55, k = 1 - Math.exp(-dt * 3.2);
  cam.x += (boat.x + boat.vx * lead - cam.x) * k;
  cam.y += (boat.y + boat.vy * lead - cam.y) * k;
  stepZoom(dt, true, SPACE.zoomK);
  updateSpace(dt);
  if (boat.cls.space !== 'orbit') return; // just left for the star system
  updateMoon(dt); // the moon's pass from the floating island's finale may still be going
  renderSpace();
  drawMoonPass();
}

function updateSpace(dt) {
  const S = SPACE, L = boat.cls.len;
  S.spin += S.spinRate * (S.planet.state === 1 ? 1 + 10 * S.planet.k : 1) * dt;
  // the moon, in its orbit or being pulled in
  const m = S.moon;
  if (m.state === 0) {
    // once big enough its gravity takes hold: the moon whips round faster, its orbit
    // tightening, swings round behind the planet, and comes out at you
    if (L >= MOON_PULL && !m.grab) { m.grab = true; S.zoomK = 0.9; } // (pulling back a little to watch it come)
    m.w += ((m.grab ? 0.95 : MOON_W) - m.w) * (1 - Math.exp(-dt * 0.8));
    if (m.grab) m.r += (MOON_ORBIT * 0.8 - m.r) * (1 - Math.exp(-dt * 0.6));
    m.a += m.w * m.dir * dt;
    moonPlace(m);
    if (m.grab && m.z < -0.5 * m.r) m.back = true;
    if (m.back && m.z > 0.25 * m.r) {
      m.state = 1; m.t = 0; m.k = 1; m.sx = m.x; m.sy = m.y; m.sc0 = m.sc;
      // spiral in the way it was already going round the planetoid
      const n = { a: m.a + m.dir * 0.01, r: m.r }; moonPlace(n);
      m.spin = Math.sign((m.x - boat.x) * (n.y - m.y) - (m.y - boat.y) * (n.x - m.x)) || 1;
    }
  } else if (m.state === 1) {
    m.t += dt;
    const e = smooth01(0, 4.5, m.t), th = m.spin * e * 1.1 * Math.PI;
    const dx = m.sx - boat.x, dy = m.sy - boat.y, c = Math.cos(th), s = Math.sin(th);
    m.x = boat.x + (dx * c - dy * s) * (1 - e); m.y = boat.y + (dx * s + dy * c) * (1 - e);
    m.k = 1 - e * 0.75; // chunks tear off it as it comes
    if (Math.random() < dt * 40 * e) spaceBit(m.x + (Math.random() - 0.5) * MOON_KM * m.k, m.y + (Math.random() - 0.5) * MOON_KM * m.k, rpick(['#bfc2cf', '#9a9daf', '#dfe1e9', '#73768a']));
    if (m.t >= 4.5) { m.state = 2; S.zoomK = 1; grow(MOON_MASS); boat.flash = 0.6; for (let i = 0; i < 40; i++) spaceBit(boat.x + (Math.random() - 0.5) * L * 2, boat.y + (Math.random() - 0.5) * L * 2, '#dfe1e9'); }
  }
  // the planet: whole, being swallowed, or gone. Swallowing it: the camera
  // leans in; the planet swings out from under the planetoid, then spirals in,
  // stretched toward it, its seas and lands streaming off into it.
  const p = S.planet;
  if (p.state === 0 && L >= PLANET_PULL && m.state === 2) {
    p.state = 1; p.t = 0; p.sx = p.x; p.sy = p.y; S.zoomK = 1.7;
    const d = Math.hypot(p.x - boat.x, p.y - boat.y);
    p.side = d > 1 ? [(p.y - boat.y) / d, -(p.x - boat.x) / d] : [Math.cos(boat.a + 1.6), Math.sin(boat.a + 1.6)];
  }
  if (p.state === 1) {
    p.t += dt;
    const e = smooth01(1, 6, p.t), tur = (1 - e) * 1.3 * Math.PI, c = Math.cos(tur), s = Math.sin(tur);
    const dx = p.sx - boat.x, dy = p.sy - boat.y, swing = (PLANET_KM + L * 0.5) * 1.1 * Math.sin(Math.min(1, p.t / 1.6) * Math.PI / 2) * (1 - e);
    p.x = boat.x + (dx * c - dy * s) * (1 - e) + p.side[0] * swing; p.y = boat.y + (dx * s + dy * c) * (1 - e) + p.side[1] * swing;
    p.k = e; p.shrink = Math.max(0.02, 1 - Math.pow(e, 1.3) * 0.98);
    p.ang = Math.atan2(boat.y - p.y, boat.x - p.x); p.stretch = 1 + 0.9 * Math.sin(Math.min(1, e * 1.2) * Math.PI) * (p.t > 1 ? 1 : p.t);
    for (let i = 0; i < 2 + 8 * e; i++) spaceBitFromPlanet();
    if (p.t >= 6.2) {
      p.state = 2; S.zoomK = 1;
      const S2 = STAGES[boat.stage], top = S2.maxLen || boat.lenTarget * 1.5;
      grow((top * top - boat.lenTarget * boat.lenTarget) / GROW_K + 1);
      boat.flash = 1;
      for (let i = 0; i < 80; i++) spaceBit(boat.x + (Math.random() - 0.5) * L * 3, boat.y + (Math.random() - 0.5) * L * 3, rpick(['#3ea7d8', '#66b552', '#e6edf8', '#f1d79e']));
    }
  }
  // the planet gone, its debris ring collapses into the planetoid, and it flares into the next form
  if (p.state === 2) {
    p.after = (p.after || 0) + dt;
    if (p.after > 1.8 && STAGES[boat.stage].finale === 'planet' && boat.stage < STAGES.length - 1) { evolve(); return; }
  }
  // ring stations circling in low orbit
  for (const st of S.stations) { st.a += st.w * dt; st.x = p.x + Math.cos(st.a) * st.r * (p.state ? 1 - p.k : 1); st.y = p.y + Math.sin(st.a) * st.r * (p.state ? 1 - p.k : 1); }
  // asteroids (sized to the planetoid, so there's always something to eat), falling in from
  // off screen across the planet's face, where the planetoid keeps its orbit
  const [vw, vh] = [VW / ZOOM, VH / ZOOM], diag = Math.hypot(vw, vh);
  // (in a drought, when nothing on the planet fits yet, more of them, and more aimed at you)
  if ((S.droughtT = (S.droughtT || 0) - dt) <= 0) {
    S.droughtT = 0.5; S.drought = false;
    if (p.state === 0) { S.drought = true; for (let i = 1; i < GLOBE.labels.length; i++) { const Lb = GLOBE.labels[i]; if (Lb && Lb.km2 > 400 && !Lb.eaten && landFits(Lb)) { S.drought = false; break; } } }
  }
  if (S.rocks.length < (S.drought ? 14 : 10) && Math.random() < dt * (S.drought ? 2.6 : 1.3)) {
    const a = Math.random() * Math.PI * 2, d = diag * (0.65 + Math.random() * 0.3), big = Math.random() < 0.15;
    const r = L * (big ? 0.6 + Math.random() * 0.3 : 0.03 + Math.pow(Math.random(), 1.5) * 0.22), v = L * (0.12 + Math.random() * 0.2);
    const x = cam.x + Math.cos(a) * d, y = cam.y + Math.sin(a) * d;
    let tx, ty; // aimed near the planetoid, or anywhere over the face
    if (Math.random() < (S.drought ? 0.6 : 0.3)) { tx = boat.x + (Math.random() - 0.5) * L * 4; ty = boat.y + (Math.random() - 0.5) * L * 4; }
    else { const b = Math.random() * Math.PI * 2, q = Math.sqrt(Math.random()) * PLANET_KM * ORBIT_HOLD; tx = p.x + Math.cos(b) * q; ty = p.y + Math.sin(b) * q; }
    const h = Math.atan2(ty - y, tx - x);
    S.rocks.push({ x, y, vx: Math.cos(h) * v, vy: Math.sin(h) * v, r, seed: (Math.random() * 1e6) | 0 });
  }
  for (let i = S.rocks.length - 1; i >= 0; i--) {
    const r = S.rocks[i];
    r.x += r.vx * dt; r.y += r.vy * dt;
    if (Math.hypot(r.x - cam.x, r.y - cam.y) > diag * 1.4) S.rocks.splice(i, 1);
  }
  // debris spiralling in, and things flying in whole
  for (let i = S.bits.length - 1; i >= 0; i--) { const b = S.bits[i]; b.t += dt / b.dur; if (b.t >= 1) S.bits.splice(i, 1); }
  for (let i = S.flies.length - 1; i >= 0; i--) { const f = S.flies[i]; f.t += dt / 0.7; if (f.t >= 1) S.flies.splice(i, 1); }
  // a puff of dust behind it while it thrusts
  if (boat.thrust && Math.random() < dt * 25) {
    const ca = Math.cos(boat.a), sa = Math.sin(boat.a);
    S.bits.push({ dx: -ca * L * 0.55 + (Math.random() - 0.5) * L * 0.3, dy: -sa * L * 0.55 + (Math.random() - 0.5) * L * 0.3, col: '#c9a77a', t: 0, dur: 0.5, out: true });
  }
}

function spaceBit(x, y, col) {
  if (SPACE.bits.length < 400) SPACE.bits.push({ dx: x - boat.x, dy: y - boat.y, col, t: -Math.random() * 0.1, dur: 0.6 + Math.random() * 0.5, sw: 1 + Math.random() });
}
// a fleck of the planet's surface torn off toward the planetoid (while it is swallowed)
function spaceBitFromPlanet() {
  const p = SPACE.planet, LUT = globeLUT(), a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random());
  const u = Math.cos(a) * r, v = Math.sin(a) * r, k = (Math.min(LUT.N - 1, ((v + 1) * 0.5 * LUT.N) | 0)) * LUT.N + Math.min(LUT.N - 1, ((u + 1) * 0.5 * LUT.N) | 0);
  if (LUT.row[k] < 0) return;
  const t = LUT.row[k] * GLOBE.TW + ((((SPACE.spin / (Math.PI * 2)) * GLOBE.TW) % GLOBE.TW + GLOBE.TW + LUT.lon[k]) | 0) % GLOBE.TW, c = GLOBE.col[t];
  const R = PLANET_KM * p.shrink;
  spaceBit(p.x + u * R, p.y + v * R, rgbHex(c & 255, (c >>> 8) & 255, (c >>> 16) & 255));
}

// ---- eating -----------------------------------------------------------------------------
function captureSpace(dt) {
  const S = SPACE, L = boat.cls.len, reach = L * 0.58;
  // landmasses under it that fit come away whole (only while the planet is whole), read off the last frame
  const v = S.view;
  if (v && S.planet.state === 0) {
    const sx = boat.x * v.Z - v.ox, sy = boat.y * v.Z - v.oy, rp = reach * v.Z;
    let mass = 0;
    for (let j = Math.max(0, Math.floor(sy - rp)); j < Math.min(VH, Math.ceil(sy + rp)); j++)
      for (let i = Math.max(0, Math.floor(sx - rp)); i < Math.min(VW, Math.ceil(sx + rp)); i++) {
        if ((i - sx) ** 2 + (j - sy) ** 2 > rp * rp) continue;
        const t = S.tex[j * VW + i];
        if (t < 0) continue;
        const Lb = GLOBE.labels[GLOBE.label[t]];
        if (Lb && !Lb.eaten && landFits(Lb)) mass += eatLabel(Lb);
      }
    if (mass > 0) grow(mass);
  }
  const near = (x, y, r) => Math.hypot(x - boat.x, y - boat.y) < reach + r;
  // ring stations
  for (let i = S.stations.length - 1; i >= 0; i--) {
    const st = S.stations[i];
    if (st.x === undefined || !near(st.x, st.y, st.s * 0.5) || !canEat('station', st.s)) continue;
    spaceFly(stationSprite(Math.max(2, Math.round(st.s * ZOOM / 2))).cv, st.x, st.y);
    S.stations.splice(i, 1);
    grow(1.1 * st.s * st.s);
  }
  // asteroids: small ones are swallowed, big ones knock it aside; gravity draws the small in
  for (let i = S.rocks.length - 1; i >= 0; i--) {
    const r = S.rocks[i], d = Math.hypot(r.x - boat.x, r.y - boat.y), fit = 2 * r.r;
    if (canEat('asteroid', fit)) {
      if (d < reach * 2.5) { const pull = dt * L * 0.6 / Math.max(d, 1); r.x += (boat.x - r.x) * pull; r.y += (boat.y - r.y) * pull; }
      if (d < reach + r.r * 0.8) {
        spaceFly(rockSprite(r.seed, Math.max(1, Math.round(r.r * ZOOM))).cv, r.x, r.y);
        S.rocks.splice(i, 1);
        grow(0.12 * fit * fit);
      }
    } else if (d < L * 0.5 + r.r) {
      const nx = (boat.x - r.x) / (d || 1), ny = (boat.y - r.y) / (d || 1), closing = boat.vx * nx + boat.vy * ny;
      if (closing < 0) { boat.vx -= 1.6 * closing * nx; boat.vy -= 1.6 * closing * ny; }
      boat.x = r.x + nx * (L * 0.5 + r.r); boat.y = r.y + ny * (L * 0.5 + r.r);
      boat.bump = 0.25;
    }
  }
  // (the moon passes in front of or behind the planetoid, never into it, until it's pulled in)
}

function landFits(Lb) {
  const ice = Lb.kind === G_ICE;
  return EAT_STAGE[ice ? 'icecap' : 'continent'] <= boat.stage && Lb.fit <= boat.lenTarget * (ice ? ICE_SLACK : LAND_SLACK);
}

// A whole continent or ice cap goes at once: cut its visible part out of the
// last frame to fly in, then eat every texel of it.
function eatLabel(Lb) {
  const S = SPACE, v = S.view, W = VW, H = VH;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let o = 0; o < W * H; o++) {
    const t = S.tex[o];
    if (t < 0 || GLOBE.label[t] !== Lb.id) continue;
    const i = o % W, j = (o / W) | 0;
    if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
  }
  if (x1 >= 0) {
    const w = x1 - x0 + 1, h = y1 - y0 + 1, c = new Uint32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const o = (y0 + j) * W + x0 + i, t = S.tex[o];
      if (t >= 0 && GLOBE.label[t] === Lb.id) c[j * w + i] = S.buf[o];
    }
    spaceFly(bufToCanvas(c, w, h), (x0 + w / 2 + v.ox) / v.Z, (y0 + h / 2 + v.oy) / v.Z);
    for (let k = 0; k < 30; k++) {
      const o = (y0 + ((Math.random() * h) | 0)) * W + x0 + ((Math.random() * w) | 0), t = S.tex[o];
      if (t >= 0 && GLOBE.label[t] === Lb.id) { const cc = S.buf[o]; spaceBit((o % W + v.ox) / v.Z, ((o / W | 0) + v.oy) / v.Z, rgbHex(cc & 255, (cc >>> 8) & 255, (cc >>> 16) & 255)); }
    }
  }
  return globeEatLabel(Lb);
}

function spaceFly(cv, x, y) { if (SPACE.flies.length < 30) SPACE.flies.push({ cv, x, y, t: 0, Z: ZOOM }); }

// ---- drawing --------------------------------------------------------------------------------
function renderSpace() {
  const S = SPACE, w = VW, h = VH, Z = ZOOM;
  if (!S.img || S.img.width !== w || S.img.height !== h) {
    S.img = new ImageData(w, h); S.buf = new Uint32Array(S.img.data.buffer); S.tex = new Int32Array(w * h);
  }
  const buf = S.buf, tex = S.tex;
  // the view is anchored on the planetoid's pixel (as in the world), so it never jitters
  const ox = Math.round(boat.x * Z) - Math.round((boat.x - cam.x) * Z + w / 2), oy = Math.round(boat.y * Z) - Math.round((boat.y - cam.y) * Z + h / 2);
  // space, and stars drifting slowly past
  buf.fill(pk('#070b1f'));
  tex.fill(-1);
  const sx = Math.floor(cam.x * 0.06), sy = Math.floor(cam.y * 0.06);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const hs = hash01(i + sx, j + sy, 7990);
    if (hs < 0.004) buf[j * w + i] = hs < 0.001 ? pk('#ffffff') : pk('#9aa6d6');
  }
  // the planet (while it's being swallowed, drawn on its own so it can stretch)
  const p = S.planet, P = PLANET_KM * Z * (p.state === 1 ? p.shrink : 1);
  const pcx = p.x * Z - ox, pcy = p.y * Z - oy;
  // the moon behind the planet goes down first, so the planet (and its glow) cover it
  const m = S.moon, mShow = m.state !== 2 && MOON.state !== 1; // (not while the island's moon pass is still crossing)
  const mR = Math.max(2, Math.round(MOON_KM * (m.state === 1 ? m.sc0 * m.k : m.sc) * Z)), mx = Math.round(m.x * Z - ox) - mR, my = Math.round(m.y * Z - oy) - mR;
  const mBehind = m.state === 0 && m.z < 0, mFront = m.state === 0 && m.z > Math.sqrt(Math.max(0, PLANET_KM * PLANET_KM - (boat.x - p.x) ** 2 - (boat.y - p.y) ** 2)) + boat.len * 0.5;
  if (mShow && mBehind && mR < 400 && mx < w && my < h && mx + 2 * mR > 0 && my + 2 * mR > 0) {
    const sm = smallMoon(mR), W2 = 2 * mR;
    for (let j = Math.max(0, -my); j < Math.min(W2, h - my); j++) for (let i = Math.max(0, -mx); i < Math.min(W2, w - mx); i++) { const c = sm.buf[j * W2 + i]; if (c) buf[(my + j) * w + mx + i] = c; }
  }
  if (p.state === 0) drawGlobe(buf, tex, w, h, pcx, pcy, P, S.spin);
  S.view = { ox, oy, Z, pcx, pcy, P };
  ctx.putImageData(S.img, 0, 0);
  if (p.state === 1 && P >= 0.5) {
    const D = 2 * Math.ceil(P * 1.08) + 2;
    if (!S.pcv || S.pcv.width < D) { S.pcv = makeCanvas(D, D); S.pimg = null; }
    if (!S.pimg || S.pimg.width !== D) { S.pimg = new ImageData(D, D); S.pbuf = new Uint32Array(S.pimg.data.buffer); S.ptex = new Int32Array(D * D); }
    S.pbuf.fill(0);
    drawGlobe(S.pbuf, S.ptex, D, D, D / 2, D / 2, P, S.spin);
    const g = S.pcv.getContext('2d');
    g.clearRect(0, 0, S.pcv.width, S.pcv.height);
    g.putImageData(S.pimg, 0, 0);
    // stretched toward the planetoid without turning it (so the sunlit side stays sunlit)
    const ca = Math.cos(p.ang), sa = Math.sin(p.ang), s1 = p.stretch, s2 = 1 / Math.sqrt(p.stretch);
    ctx.save();
    ctx.translate(Math.round(pcx), Math.round(pcy));
    ctx.transform(ca * ca * s1 + sa * sa * s2, ca * sa * (s1 - s2), ca * sa * (s1 - s2), sa * sa * s1 + ca * ca * s2, 0, 0);
    ctx.drawImage(S.pcv, 0, 0, D, D, -D / 2, -D / 2, D, D);
    ctx.restore();
  }
  // the moon in front of the planet (but behind the planetoid), or coming in
  if (mShow && !mBehind && !mFront && mR < 400) ctx.drawImage(smallMoon(mR).cv, mx, my);
  // stations and asteroids
  for (const st of S.stations) {
    if (st.x === undefined) continue;
    const a = smallFade(st.s);
    if (a <= 0) continue;
    const s = stationSprite(Math.max(2, Math.round(st.s * Z / 2)));
    ctx.globalAlpha = a;
    ctx.drawImage(s.cv, Math.round(st.x * Z - ox - s.R), Math.round(st.y * Z - oy - s.R));
  }
  ctx.globalAlpha = 1;
  for (const r of S.rocks) {
    const s = rockSprite(r.seed, Math.max(1, Math.round(r.r * Z)));
    ctx.drawImage(s.cv, Math.round(r.x * Z - ox - s.R), Math.round(r.y * Z - oy - s.R));
  }
  // things flying in, whole
  for (const f of S.flies) {
    const e = f.t * f.t, th = 1.8 * f.t, c = Math.cos(th), s = Math.sin(th), dx = f.x - boat.x, dy = f.y - boat.y, k = 1 - e;
    const x = boat.x + (dx * c - dy * s) * k, y = boat.y + (dx * s + dy * c) * k, sc = (Z / f.Z) * (1 - f.t * 0.85);
    const W2 = Math.max(1, Math.round(f.cv.width * sc)), H2 = Math.max(1, Math.round(f.cv.height * sc));
    ctx.globalAlpha = 1 - f.t * 0.5;
    ctx.drawImage(f.cv, Math.round(x * Z - ox - W2 / 2), Math.round(y * Z - oy - H2 / 2), W2, H2);
  }
  ctx.globalAlpha = 1;
  // the planetoid, inside its ring
  const R = Math.max(2, Math.round(boat.len * Z / 2)), cx = Math.round(boat.x * Z - ox), cy = Math.round(boat.y * Z - oy) + (boat.bump > 0 ? 1 : 0);
  drawRing(cx, cy, R, false);
  drawPlanetoid(cx, cy, R);
  drawRing(cx, cy, R, true);
  // debris spiralling in (dust puffs drift out behind instead)
  for (const b of S.bits) {
    if (b.t < 0) continue;
    let x, y;
    if (b.out) { x = boat.x + b.dx * (1 + b.t); y = boat.y + b.dy * (1 + b.t); ctx.globalAlpha = 1 - b.t; }
    else {
      const e = Math.pow(b.t, 1.4), th = b.sw * b.t, c = Math.cos(th), s = Math.sin(th), k = 1 - e;
      x = boat.x + (b.dx * c - b.dy * s) * k; y = boat.y + (b.dx * s + b.dy * c) * k;
    }
    ctx.fillStyle = b.col;
    ctx.fillRect(Math.round(x * Z - ox), Math.round(y * Z - oy), 1, 1);
    ctx.globalAlpha = 1;
  }
  // the moon nearer us than the planetoid passes over it (a ghost of the planetoid shows through)
  if (mShow && mFront && mR < 400) {
    ctx.drawImage(smallMoon(mR).cv, mx, my);
    if (Math.hypot(cx - mx - mR, cy - my - mR) < mR + R) { ctx.globalAlpha = 0.35; drawPlanetoid(cx, cy, R); ctx.globalAlpha = 1; }
  }
}
