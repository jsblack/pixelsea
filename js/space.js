'use strict';
// ---------------------------------------------------------------------------
// Orbit: the planetoid (form 7).
//
// When the moon blots out the view, the floating island collapses into a
// planetoid in orbit over the very spot it was flying above. This realm has
// its own coordinates, in km, with the planet (globe.js) at the origin and the
// planetoid hanging over the middle of its face. You don't fly about: you roll
// the planet under you. Push the way you want to go and the planet turns that
// way beneath you, over the poles and all (and it turns slowly on its own):
//   - landmasses that fit tear off whole as they pass under you: islets
//     first, then small continents, then the great ones; the ice caps are
//     ripped up wherever you roll over them (and pieces that fit go whole)
//   - cities, volcanoes, hurricanes and satellites go whole (surface.js)
//   - asteroids fall in toward you: snacks
//   - the moon goes round on a tilted orbit, in front and behind; once you're
//     big enough its gravity pulls it in
//   - at 90% grown the planet starts to break up: it swings out from under
//     you, cracks open and glows, and its magma streams up into you; then it
//     bursts, and the pieces are drawn into you, worn away as they come
// A ring of debris round it thickens as it grows (its progress cue).
// ---------------------------------------------------------------------------

const SPACE = {
  on: false,
  rot: null,               // the planet's orientation (see globe.js): rolling it turns this
  prot: null,              // the planetoid's own (it rolls along as the planet turns under it)
  wx: 0, wy: 0,            // how fast you're rolling the planet (rad/s, in screen directions)
  home: null,              // world position to return to (dev keys)
  img: null, buf: null, tex: null,
  view: null,              // the last frame: { ox, oy, Z, pcx, pcy, P }
  moon: null, planet: null,
  zoomK: 1,                // the camera leans in or out for the set pieces
  camX: 0, camY: 0,        // and looks this far off the planetoid (km)
  flash: 0,
  rocks: [], bits: [], flies: [], sparks: [],
};
const MOON_ORBIT = 250, MOON_KM = 36;   // its orbit's radius and its own
// The moon's orbit is tilted toward us: an ellipse (squashed to MOON_TILT, rolled by
// MOON_ROLL) whose near half crosses in front of the planet's lower face and whose far
// half passes behind it. Once a minute and a bit (MOON_W) it swings round.
const MOON_TILT = 0.45, MOON_ROLL = -0.3, MOON_W = (Math.PI * 2) / 75;
const MOON_PULL = 90;                   // planetoid size (km) at which the moon comes in
const MOON_MASS = 3800;
const LAND_SLACK = 1.15, ICE_SLACK = 1.15; // how much bigger than the planetoid a landmass / piece of ice cap can be and still come away
const SPIN_W = (Math.PI * 2) / 150;     // the planet turning on its own
const ROLL_MAX = 0.28;                  // the fastest you can roll it (rad/s): a turn in about 22 s
const CRACK_AT = 0.9, CRACK_T = 12;     // it breaks up from 90% grown, cracking for 12 s before it bursts

// ---- entering and leaving ---------------------------------------------------------------
function spaceEnter(wx, wy) {
  if (GLOBE.next < 0) globeStart(wx, wy);
  globeBuild(Infinity);
  globeLabels();
  GLOBE.hot.fill(0); GLOBE.cloud.fill(0); GLOBE.burn = 0;
  surfaceInit();
  const S = SPACE, [lon, lat] = globeLonLat(wx, wy);
  S.home = { x: wx, y: wy };
  // over the very spot it was flying above, north up
  S.rot = m3id(); m3turn(S.rot, 0, 1, 0, -lon); m3turn(S.rot, 1, 0, 0, -clamp(lat, -1.4, 1.4));
  S.prot = m3id(); S.wx = S.wy = 0;
  boat.x = boat.y = boat.vx = boat.vy = 0; boat.alt = 0;
  cam.x = cam.y = 0; S.camX = S.camY = 0; S.flash = 0;
  // the moon carries on from its pass across the island's view: it left toward the lower
  // left, in front, and swings on round the planet from there
  S.moon = { a: Math.PI / 2 + 0.5, dir: 1, r: MOON_ORBIT, w: MOON_W, state: 0, t: 0, x: 0, y: 0, z: 1, sc: 1, grab: false, back: false };
  moonPlace(S.moon);
  S.planet = { state: 0, t: 0, x: 0, y: 0 };
  S.zoomK = 1;
  S.rocks = []; S.bits = []; S.flies = []; S.sparks = [];
  S.on = true;
  lastView = null;
  zoomTo(zoomFor(boat.len), true);
}

// Where the moon is on its tilted orbit: screen-plane x, y (km), depth z (km, + toward us)
// and a perspective scale.
function moonPlace(m) {
  const c = Math.cos(m.a), s = Math.sin(m.a), ex = c * m.r, ey = s * m.r * MOON_TILT, cr = Math.cos(MOON_ROLL), sr = Math.sin(MOON_ROLL);
  m.x = ex * cr - ey * sr; m.y = ex * sr + ey * cr; m.z = s * m.r; m.sc = 1 + 0.25 * s;
}

// Rolling the planet: push the way you want to go, and the planet turns under the
// planetoid that way (its surface sliding back beneath it), over the poles and all.
// The planetoid stays put, rolling along over it.
function spaceRoll(dt) {
  const C = boat.cls, S = SPACE, [px, py] = spaceControls();
  boat.thrust = px || py ? 1 : 0;
  const top = Math.min(ROLL_MAX, C.maxSpd * 0.36 / PLANET_KM), k = 1 - Math.exp(-dt * (boat.thrust ? C.push : C.drag));
  S.wx += (px * top - S.wx) * k; S.wy += (py * top - S.wy) * k;
  if (boat.thrust) boat.a += angDiff(Math.atan2(py, px), boat.a) * (1 - Math.exp(-dt * 8));
  const w = Math.hypot(S.wx, S.wy);
  if (w > 1e-5) {
    m3turn(S.rot, S.wy / w, -S.wx / w, 0, w * dt);
    m3turn(S.prot, -S.wy / w, S.wx / w, 0, w * dt * clamp(PLANET_KM / (boat.len * 0.5), 1, 6) * 0.5);
  }
  boat.x = boat.y = boat.vx = boat.vy = 0;
  boat.bump = Math.max(0, boat.bump - dt);
}

// Leaving orbit: back down to the world (dev keys), or on to the star system.
function spaceLeave(to) {
  SPACE.on = false;
  if (!to && SPACE.home) { boat.x = SPACE.home.x; boat.y = SPACE.home.y; cam.x = boat.x; cam.y = boat.y; }
}
// Back from the star system (dev keys): orbit as it was left.
function spaceResume() {
  if (!SPACE.planet) { spaceEnter(boat.x, boat.y); return; }
  SPACE.on = true;
  boat.x = boat.y = boat.vx = boat.vy = 0;
  cam.x = SPACE.camX; cam.y = SPACE.camY;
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
// seas, snow, the odd city glinting), rolling as it goes.
function drawPlanetoid(cx, cy, R) {
  const W = 2 * R + 2, img = new ImageData(W, W), c = new Uint32Array(img.data.buffer), M = SPACE.prot;
  const P = [ROCK, ROCKD, SS('#4c9a4a'), SS('#3f7fd1'), SS('#e6edf8'), SS('#b8b3c9')];
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5 - W / 2) / R, y = (j + 0.5 - W / 2) / R, r2 = x * x + y * y;
    if (r2 > 1) continue;
    const z = Math.sqrt(1 - r2), bx = M[0] * x + M[3] * y + M[6] * z, by = M[1] * x + M[4] * y + M[7] * z, bz = M[2] * x + M[5] * y + M[8] * z;
    const lat = Math.asin(clamp(by, -1, 1)), lon = Math.atan2(bx, bz);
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
  const k = 1 - Math.exp(-dt * 2.4);
  cam.x += (boat.x + SPACE.camX - cam.x) * k;
  cam.y += (boat.y + SPACE.camY - cam.y) * k;
  stepZoom(dt, true, SPACE.zoomK);
  updateSpace(dt);
  if (boat.cls.space !== 'orbit') return; // just left for the star system
  updateMoon(dt); // the moon's pass from the floating island's finale may still be going
  renderSpace();
  drawMoonPass();
}

function updateSpace(dt) {
  const S = SPACE, L = boat.cls.len, p = S.planet;
  m3spin(S.rot, dt * (SPIN_W + (p.state === 1 && !p.boom ? smooth01(0, CRACK_T, p.t) * 0.8 : 0)));
  m3spin(S.prot, dt * 0.3);
  surfaceUpdate(dt);
  S.flash = Math.max(0, S.flash - dt * 1.3);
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
  // the planet: whole, breaking up, or gone
  if (p.state === 0 && growthProgress() >= CRACK_AT && m.state === 2) planetBreak();
  if (p.state === 1) planetBreaking(dt);
  // the planet gone, its debris ring collapses into the planetoid, and it flares into the next form
  if (p.state === 2) {
    p.after = (p.after || 0) + dt;
    if (p.after > 1.8 && STAGES[boat.stage].finale === 'planet' && boat.stage < STAGES.length - 1) { evolve(); return; }
  }
  // asteroids (sized to the planetoid, so there's always something to eat), falling in from
  // off screen toward it, or across the planet's face
  const diag = Math.hypot(VW, VH) / ZOOM;
  // (in a drought, when nothing on the planet fits yet, more of them, and more aimed at you)
  if ((S.droughtT = (S.droughtT || 0) - dt) <= 0) { S.droughtT = 0.5; S.drought = p.state === 0 && !planetFood(); }
  if (p.state === 0 && S.rocks.length < (S.drought ? 14 : 10) && Math.random() < dt * (S.drought ? 2.6 : 1.3)) {
    const a = Math.random() * Math.PI * 2, d = diag * (0.65 + Math.random() * 0.3), big = Math.random() < 0.15;
    const r = L * (big ? 0.6 + Math.random() * 0.3 : 0.03 + Math.pow(Math.random(), 1.5) * 0.22), v = L * (0.12 + Math.random() * 0.2);
    const x = cam.x + Math.cos(a) * d, y = cam.y + Math.sin(a) * d;
    let tx, ty;
    if (Math.random() < (S.drought ? 0.7 : 0.45)) { tx = boat.x + (Math.random() - 0.5) * L * 3; ty = boat.y + (Math.random() - 0.5) * L * 3; }
    else { const b = Math.random() * Math.PI * 2, q = Math.sqrt(Math.random()) * PLANET_KM; tx = p.x + Math.cos(b) * q; ty = p.y + Math.sin(b) * q; }
    const h = Math.atan2(ty - y, tx - x);
    S.rocks.push({ x, y, vx: Math.cos(h) * v, vy: Math.sin(h) * v, r, seed: (Math.random() * 1e6) | 0 });
  }
  for (let i = S.rocks.length - 1; i >= 0; i--) {
    const r = S.rocks[i];
    r.x += r.vx * dt; r.y += r.vy * dt;
    if (Math.hypot(r.x - cam.x, r.y - cam.y) > diag * 1.4) S.rocks.splice(i, 1);
  }
  // debris spiralling in, sparks flying out, and things flying in whole
  for (let i = S.bits.length - 1; i >= 0; i--) { const b = S.bits[i]; b.t += dt / b.dur; if (b.t >= 1) S.bits.splice(i, 1); }
  for (let i = S.sparks.length - 1; i >= 0; i--) { const s = S.sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= Math.exp(-dt * 1.2); s.vy *= Math.exp(-dt * 1.2); if ((s.life -= dt) <= 0) S.sparks.splice(i, 1); }
  for (let i = S.flies.length - 1; i >= 0; i--) { const f = S.flies[i]; f.t += dt / 0.7; if (f.t >= 1) S.flies.splice(i, 1); }
  // a puff of dust behind it while it rolls
  if (boat.thrust && Math.random() < dt * 25) {
    const ca = Math.cos(boat.a), sa = Math.sin(boat.a);
    S.bits.push({ dx: -ca * L * 0.55 + (Math.random() - 0.5) * L * 0.3, dy: -sa * L * 0.55 + (Math.random() - 0.5) * L * 0.3, col: '#c9a77a', t: 0, dur: 0.5, out: true });
  }
}

// Is there anything on the planet that fits now?
function planetFood() {
  for (let i = 1; i < GLOBE.labels.length; i++) { const Lb = GLOBE.labels[i]; if (Lb && Lb.km2 > 400 && !Lb.eaten && landFits(Lb)) return true; }
  for (const f of SURF.feats) if (!featGone(f) && featFits(f.fit)) return true;
  return false;
}

function spaceBit(x, y, col, big) {
  if (SPACE.bits.length < 500) SPACE.bits.push({ dx: x - boat.x, dy: y - boat.y, col, t: -Math.random() * 0.1, dur: 0.6 + Math.random() * 0.5, sw: 1 + Math.random(), big: !!big });
}
// ---- the planet's end --------------------------------------------------------------------
// At 90% grown it starts to break up: it swings out from under the planetoid (the camera
// framing both), cracks open across its face with magma glowing through, its land
// scorched, turning faster; magma streams up into the planetoid, carrying it to 99%.
// Then it bursts: a flash, a shockwave, and its pieces fly apart and are drawn back
// into the planetoid, worn away as they come; and the planetoid is full grown.
function planetBreak() {
  const S = SPACE, p = S.planet, L = boat.len, a = 0.15, dist = PLANET_KM * 1.04 + L * 0.5 + 30;
  S.rocks = S.rocks.filter(r => canEat('asteroid', 2 * r.r));
  Object.assign(p, { state: 1, t: 0, boom: false, L0: boat.lenTarget, dx: Math.cos(a) * dist, dy: Math.sin(a) * dist, walk: [], hot: [], dil: 0, shards: [] });
  // frame the two of them
  const PR = PLANET_KM * 1.06, x0 = Math.min(-L / 2, p.dx - PR), x1 = Math.max(L / 2, p.dx + PR), y0 = Math.min(-L / 2, p.dy - PR), y1 = Math.max(L / 2, p.dy + PR);
  p.cx = (x0 + x1) / 2; p.cy = (y0 + y1) / 2;
  p.zk = clamp(Math.min(VW * 0.46 / ((x1 - x0) / 2), VH * 0.46 / ((y1 - y0) / 2)) / zoomFor(boat.len), 0.4, 3);
  // cracks start all over the planet and wander, branching
  const R = rng(ihash(5, 5, 9200)), TW = GLOBE.TW, TH = GLOBE.TH;
  for (let i = 0; i < 22; i++) p.walk.push({ c: R() * TW, r: TH * (0.1 + R() * 0.8), a: R() * Math.PI * 2, life: 260 + R() * 340 });
}

function planetBreaking(dt) {
  const S = SPACE, p = S.planet, G = GLOBE, S2 = STAGES[boat.stage], L99 = S2.len0 + (S2.maxLen - S2.len0) * 0.99;
  p.t += dt;
  const e = smooth01(0, 2.2, p.t);
  p.x = p.dx * e; p.y = p.dy * e;
  if (!p.boom) {
    S.camX = p.cx * e; S.camY = p.cy * e; S.zoomK = 1 + (p.zk - 1) * e;
    const c = clamp((p.t - 0.8) / CRACK_T, 0, 1);
    crackGrow(dt, c);
    G.burn = c * 0.8;
    // the magma it draws in carries it to 99%
    boat.lenTarget = Math.max(boat.lenTarget, Math.sqrt(p.L0 * p.L0 + (L99 * L99 - p.L0 * p.L0) * c));
    for (let i = 0; i < 1 + c * 9; i++) magmaBit();
    if (c >= 1 && p.t > CRACK_T + 1.4) planetBoom();
    return;
  }
  // the pieces: flung apart, then drawn in, worn away as they come
  p.bt += dt;
  const per = (S2.maxLen * S2.maxLen - L99 * L99) / p.shards.length;
  let left = 0;
  for (const s of p.shards) {
    if (s.done) continue;
    left++;
    s.rot += s.vr * dt;
    if (p.bt < s.delay) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= Math.exp(-dt * 1.8); s.vy *= Math.exp(-dt * 1.8); continue; }
    if (!s.home) s.home = { x: s.x, y: s.y, t: p.bt, sw: Math.random() < 0.5 ? -1 : 1 };
    const u = (p.bt - s.home.t) / s.dur;
    if (u >= 1) {
      s.done = true; boat.lenTarget = Math.min(S2.maxLen, Math.sqrt(boat.lenTarget * boat.lenTarget + per)); boat.flash = 0.25;
      continue;
    }
    const q = u * u, th = s.home.sw * 1.7 * u, c = Math.cos(th), sn = Math.sin(th), dx = s.home.x - boat.x, dy = s.home.y - boat.y;
    s.x = boat.x + (dx * c - dy * sn) * (1 - q); s.y = boat.y + (dx * sn + dy * c) * (1 - q);
    s.k = 1 - 0.85 * q; // worn away as it comes
    if (Math.random() < dt * 24) spaceBit(s.x + (Math.random() - 0.5) * 20, s.y + (Math.random() - 0.5) * 20, rpick(['#ff8a2a', '#ffc85a', '#e8501a', '#8a7f74']));
  }
  if (!left && p.bt > 1) {
    p.state = 2; p.after = 0; S.zoomK = 1; S.camX = S.camY = 0;
    boat.lenTarget = S2.maxLen; boat.flash = 1;
  }
}

// Cracks: walkers across the planet's map, painting magma as they go, now and then
// branching; and every so often the cracks widen.
function crackGrow(dt, c) {
  const p = SPACE.planet, G = GLOBE, TW = G.TW, TH = G.TH, steps = Math.round(dt * 90);
  for (let wi = p.walk.length - 1; wi >= 0; wi--) {
    const w = p.walk[wi];
    for (let s = 0; s < steps && w.life > 0; s++, w.life--) {
      w.a += (Math.random() - 0.5) * 0.5;
      const lat = Math.PI / 2 - (w.r / TH) * Math.PI;
      w.c += Math.cos(w.a) / Math.max(0.2, Math.cos(lat)); w.r += Math.sin(w.a); // (texels narrow toward the poles)
      if (w.r < 2 || w.r > TH - 3) { w.a = -w.a; w.r = clamp(w.r, 2, TH - 3); }
      w.c = (w.c % TW + TW) % TW;
      crackPaint((w.r | 0) * TW + (w.c | 0), 255);
      if (Math.random() < 0.006 && p.walk.length < 90) p.walk.push({ c: w.c, r: w.r, a: w.a + (Math.random() < 0.5 ? 1 : -1) * (0.6 + Math.random() * 0.6), life: w.life * 0.6 });
    }
    if (w.life <= 0) p.walk.splice(wi, 1);
  }
  if ((p.dil -= dt) <= 0 && c > 0.15) {
    p.dil = 0.35;
    for (let k = 0, n = p.hot.length; k < n; k++) {
      const t = p.hot[k], h = G.hot[t];
      if (h < 90 || Math.random() > 0.3 + c * 0.4) continue;
      const r = (t / TW) | 0, cc = t % TW;
      crackPaint([r * TW + (cc + 1) % TW, r * TW + (cc + TW - 1) % TW, r > 0 ? t - TW : t, r < TH - 1 ? t + TW : t][(Math.random() * 4) | 0], h * 0.72);
    }
  }
}
function crackPaint(t, h) {
  const G = GLOBE;
  if (G.hot[t] >= h) return;
  if (!G.hot[t]) SPACE.planet.hot.push(t);
  G.hot[t] = h;
}

// A gout of magma off the planet's near face (from a crack, mostly), into the planetoid.
function magmaBit() {
  const p = SPACE.planet, M = SPACE.rot;
  for (let k = 0; k < 4; k++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.97, u = Math.cos(a) * r, v = Math.sin(a) * r, z = Math.sqrt(1 - r * r);
    const t = globeTexAt(M, u, v, z);
    if (!GLOBE.hot[t] && k < 3) continue;
    spaceBit(p.x + u * PLANET_KM, p.y + v * PLANET_KM, rpick(['#ff6a1c', '#ffb040', '#ffd36a', '#e8501a', '#c8320e']), true);
    return;
  }
}

// It bursts: a snapshot of the planet broken into pieces round random seeds.
function planetBoom() {
  const S = SPACE, p = S.planet, Z = ZOOM, P = Math.max(4, Math.round(PLANET_KM * Z)), D = 2 * P + 2;
  p.boom = true; p.bt = 0; S.flash = 1; S.rocks = [];
  const buf = new Uint32Array(D * D), tex = new Int32Array(D * D).fill(-1);
  GLOBE.burn = 0.45; // (a little less scorched for the pieces, so they read)
  drawGlobe(buf, tex, D, D, D / 2, D / 2, P, S.rot);
  const K = 26, seeds = [], own = new Int16Array(D * D).fill(-1), box = [];
  for (let k = 0; k < K; k++) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * P; seeds.push([D / 2 + Math.cos(a) * r, D / 2 + Math.sin(a) * r]); box.push([D, D, -1, -1]); }
  for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) {
    const o = j * D + i;
    if (tex[o] < 0) continue;
    let best = 0, bd = 1e9;
    for (let k = 0; k < K; k++) { const d = Math.hypot(i - seeds[k][0], j - seeds[k][1]) + vnoise(i * 0.3, j * 0.3, 9210 + k) * P * 0.25; if (d < bd) { bd = d; best = k; } }
    own[o] = best;
    const b = box[best];
    if (i < b[0]) b[0] = i; if (j < b[1]) b[1] = j; if (i > b[2]) b[2] = i; if (j > b[3]) b[3] = j;
  }
  p.shards = [];
  for (let k = 0; k < K; k++) {
    const [x0, y0, x1, y1] = box[k];
    if (x1 < 0) continue;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, c = new Uint32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (y0 + j) * D + x0 + i; if (own[o] === k) c[j * w + i] = buf[o]; }
    outlineBuf(c, w, h, pk('#ff6a1c')); // molten edges
    const ox = (x0 + w / 2 - D / 2) / Z, oy = (y0 + h / 2 - D / 2) / Z, l = Math.hypot(ox, oy) || 1, sp = 40 + Math.random() * 90 + l * 0.6;
    p.shards.push({ cv: bufToCanvas(c, w, h), w, h, x: p.x + ox, y: p.y + oy, vx: ox / l * sp, vy: oy / l * sp, rot: 0, vr: (Math.random() - 0.5) * 3, k: 1, Z0: Z, delay: 0.35 + Math.random() * 0.5, dur: 1.3 + Math.random() * 1.5, home: null, done: false });
  }
  // a spray of magma, and the satellites are flung in too
  for (let i = 0; i < 160; i++) {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 260;
    S.sparks.push({ x: p.x + Math.cos(a) * PLANET_KM * 0.8 * Math.random(), y: p.y + Math.sin(a) * PLANET_KM * 0.8 * Math.random(), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.9, col: rpick(['#ffe8a0', '#ffb040', '#ff6a1c', '#e8501a']) });
  }
  for (const s of SURF.sats) if (!s.eaten) { s.eaten = true; const v = globeView(S.rot, s.b); spaceFly(stationSprite(Math.max(2, Math.round(s.s * Z / 2))).cv, p.x + v[0] * PLANET_KM, p.y + v[1] * PLANET_KM); }
  GLOBE.burn = 0;
}

// ---- eating -----------------------------------------------------------------------------
function captureSpace(dt) {
  const S = SPACE, L = boat.cls.len, reach = L * 0.5;
  // while the planet is whole (and under the planetoid): landmasses under it that fit come
  // away whole, read off the last frame, and so do the things on it
  const v = S.view;
  if (v && S.planet.state === 0) {
    const sx = boat.x * v.Z - v.ox, sy = boat.y * v.Z - v.oy, rp = reach * v.Z;
    let mass = 0;
    for (let j = Math.max(0, Math.floor(sy - rp)); j < Math.min(VH, Math.ceil(sy + rp)); j++)
      for (let i = Math.max(0, Math.floor(sx - rp)); i < Math.min(VW, Math.ceil(sx + rp)); i++) {
        if ((i - sx) ** 2 + (j - sy) ** 2 > rp * rp) continue;
        const o = j * VW + i, t = S.tex[o];
        if (t < 0) continue;
        const Lb = GLOBE.labels[GLOBE.label[t]];
        if (Lb && !Lb.eaten && landFits(Lb)) { mass += eatLabel(Lb); continue; }
        // ice is ripped up wherever it rolls under you, whatever your size: chunks fly up
        // into you and dark polar sea opens behind
        if (GLOBE.kind[t] === G_ICE) {
          const c = S.buf[o];
          mass += globeEatTexel(t);
          if (Math.random() < 0.2) spaceBit((i + v.ox) / v.Z, (j + v.oy) / v.Z, rgbHex(c & 255, (c >>> 8) & 255, (c >>> 16) & 255), Math.random() < 0.4);
        }
      }
    if (mass > 0) grow(mass);
    surfaceCapture(rp, v.P, v.Z);
  }
  // asteroids: small ones are swallowed (gravity draws them in), big ones glance off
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
      const nx = (r.x - boat.x) / (d || 1), ny = (r.y - boat.y) / (d || 1), vn = r.vx * nx + r.vy * ny;
      if (vn < 0) { r.vx -= 1.8 * vn * nx; r.vy -= 1.8 * vn * ny; }
      r.x = boat.x + nx * (L * 0.5 + r.r); r.y = boat.y + ny * (L * 0.5 + r.r);
      boat.bump = 0.25;
    }
  }
  // (the moon passes in front of or behind the planetoid, never into it, until it's pulled in)
}

function landFits(Lb) {
  const ice = Lb.kind === G_ICE;
  return EAT_STAGE[ice ? 'icecap' : 'continent'] <= boat.stage && Lb.fit <= boat.lenTarget * (ice ? ICE_SLACK : LAND_SLACK);
}

// Cut the pixels of the last frame that show texels passing `test` into a sprite (and
// where it is, in km), to fly in, throwing a few of them off as debris.
function frameCut(test) {
  const S = SPACE, v = S.view, W = VW, H = VH;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let o = 0; o < W * H; o++) {
    const t = S.tex[o];
    if (t < 0 || !test(t)) continue;
    const i = o % W, j = (o / W) | 0;
    if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
  }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, c = new Uint32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = (y0 + j) * W + x0 + i, t = S.tex[o];
    if (t >= 0 && test(t)) c[j * w + i] = S.buf[o];
  }
  for (let k = 0; k < 30; k++) {
    const o = (y0 + ((Math.random() * h) | 0)) * W + x0 + ((Math.random() * w) | 0), t = S.tex[o];
    if (t >= 0 && test(t)) { const cc = S.buf[o]; spaceBit((o % W + v.ox) / v.Z, ((o / W | 0) + v.oy) / v.Z, rgbHex(cc & 255, (cc >>> 8) & 255, (cc >>> 16) & 255)); }
  }
  return { cv: bufToCanvas(c, w, h), x: (x0 + w / 2 + v.ox) / v.Z, y: (y0 + h / 2 + v.oy) / v.Z };
}

// A whole continent or piece of ice cap goes at once: its visible part flies in,
// and every texel of it is eaten.
function eatLabel(Lb) {
  const cut = frameCut(t => GLOBE.label[t] === Lb.id);
  if (cut) spaceFly(cut.cv, cut.x, cut.y);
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
  // space, and stars drifting slowly past (drawn again only when they move)
  const sx = Math.floor(cam.x * 0.06), sy = Math.floor(cam.y * 0.06), skey = sx + ',' + sy + ',' + w + ',' + h;
  if (S.starKey !== skey) {
    if (!S.stars || S.stars.length !== w * h) S.stars = new Uint32Array(w * h);
    const st = S.stars, bg = pk('#070b1f'), c1 = pk('#ffffff'), c2 = pk('#9aa6d6');
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const hs = hash01(i + sx, j + sy, 7990); st[j * w + i] = hs < 0.001 ? c1 : hs < 0.004 ? c2 : bg; }
    S.starKey = skey;
  }
  buf.set(S.stars);
  tex.fill(-1);
  // the planet (shaking as it breaks up)
  const p = S.planet, P = PLANET_KM * Z, whole = p.state === 0 || (p.state === 1 && !p.boom);
  const shake = p.state === 1 && !p.boom ? clamp((p.t - 0.8) / CRACK_T, 0, 1) * 2.2 : 0;
  const pcx = p.x * Z - ox + Math.round((Math.random() - 0.5) * shake), pcy = p.y * Z - oy + Math.round((Math.random() - 0.5) * shake);
  // the moon behind the planet goes down first, so the planet (and its glow) cover it
  const m = S.moon, mShow = m.state !== 2 && MOON.state !== 1; // (not while the island's moon pass is still crossing)
  const mR = Math.max(2, Math.round(MOON_KM * (m.state === 1 ? m.sc0 * m.k : m.sc) * Z)), mx = Math.round(m.x * Z - ox) - mR, my = Math.round(m.y * Z - oy) - mR;
  const mBehind = m.state === 0 && m.z < 0, mFront = m.state === 0 && m.z > Math.sqrt(Math.max(0, PLANET_KM * PLANET_KM - (boat.x - p.x) ** 2 - (boat.y - p.y) ** 2)) + boat.len * 0.5;
  if (mShow && mBehind && mR < 400 && mx < w && my < h && mx + 2 * mR > 0 && my + 2 * mR > 0) {
    const sm = smallMoon(mR), W2 = 2 * mR;
    for (let j = Math.max(0, -my); j < Math.min(W2, h - my); j++) for (let i = Math.max(0, -mx); i < Math.min(W2, w - mx); i++) { const c = sm.buf[j * W2 + i]; if (c) buf[(my + j) * w + mx + i] = c; }
  }
  if (whole) drawGlobe(buf, tex, w, h, pcx, pcy, P, S.rot);
  S.view = { ox, oy, Z, pcx, pcy, P };
  ctx.putImageData(S.img, 0, 0);
  if (whole) drawSurface(pcx, pcy, P, Z);
  // the moon in front of the planet (but behind the planetoid), or coming in
  if (mShow && !mBehind && !mFront && mR < 400) ctx.drawImage(smallMoon(mR).cv, mx, my);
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
  // the burst planet's pieces, tumbling
  if (p.state === 1 && p.boom) for (const s of p.shards) {
    if (s.done) continue;
    const sc = (Z / s.Z0) * s.k;
    ctx.save();
    ctx.translate(Math.round(s.x * Z - ox), Math.round(s.y * Z - oy));
    ctx.rotate(s.rot);
    ctx.scale(sc, sc);
    ctx.drawImage(s.cv, -s.w / 2, -s.h / 2);
    ctx.restore();
  }
  // the planetoid, inside its ring
  const R = Math.max(2, Math.round(boat.len * Z / 2)), cx = Math.round(boat.x * Z - ox), cy = Math.round(boat.y * Z - oy) + (boat.bump > 0 ? 1 : 0);
  drawRing(cx, cy, R, false);
  drawPlanetoid(cx, cy, R);
  drawRing(cx, cy, R, true);
  // debris spiralling in (dust puffs drift out behind instead), and sparks flying out
  for (const b of S.bits) {
    if (b.t < 0) continue;
    let x, y;
    if (b.out) { x = boat.x + b.dx * (1 + b.t); y = boat.y + b.dy * (1 + b.t); ctx.globalAlpha = 1 - b.t; }
    else {
      const e = Math.pow(b.t, 1.4), th = b.sw * b.t, c = Math.cos(th), s = Math.sin(th), k = 1 - e;
      x = boat.x + (b.dx * c - b.dy * s) * k; y = boat.y + (b.dx * s + b.dy * c) * k;
    }
    ctx.fillStyle = b.col;
    ctx.fillRect(Math.round(x * Z - ox), Math.round(y * Z - oy), b.big ? 2 : 1, b.big ? 2 : 1);
    ctx.globalAlpha = 1;
  }
  for (const s of S.sparks) { ctx.fillStyle = s.col; ctx.globalAlpha = Math.min(1, s.life * 2); ctx.fillRect(Math.round(s.x * Z - ox), Math.round(s.y * Z - oy), 1, 1); }
  ctx.globalAlpha = 1;
  // the burst's shockwave, a dithered ring racing out
  if (p.state === 1 && p.boom && p.bt < 1) {
    const rr = P * (1.05 + p.bt * 3.2), n = Math.ceil(rr * 6), pxc = p.x * Z - ox, pyc = p.y * Z - oy;
    ctx.fillStyle = p.bt < 0.4 ? '#fff0b0' : '#ffb040';
    for (let i = 0; i < n; i++) {
      if (hash01(i, Math.floor(p.bt * 20), 9220) < p.bt) continue;
      const a = i / n * Math.PI * 2;
      ctx.fillRect(Math.round(pxc + Math.cos(a) * rr), Math.round(pyc + Math.sin(a) * rr), 1, 1);
    }
  }
  // the moon nearer us than the planetoid passes over it, hiding it and its debris
  if (mShow && mFront && mR < 400) ctx.drawImage(smallMoon(mR).cv, mx, my);
  if (S.flash > 0) { ctx.fillStyle = `rgba(255,246,224,${Math.min(1, S.flash).toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
}
