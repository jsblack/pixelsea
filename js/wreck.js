'use strict';
// ---------------------------------------------------------------------------
// The wrecking ball (form 8), realm 'core': the planet, in 3D, in km.
//
// At the end of the planetoid's stage its debris ring crashes in and it
// crushes down into a dense, white-hot iron ball, and drops. The camera
// swings down out of the view from orbit into a chase camera behind it, and
// it punches into the planet: the same planet (its map, its cities, every
// trench and track you cut), now solid all the way through (vox.js). Crust,
// then a glowing mantle, a molten outer core and a white-hot inner core that
// is too hard to break until you're halfway grown: the richest meal of all.
//
// You fly free, in any direction (6DOF): W/A/S/D or the arrows (or the
// pointer) turn you the way you push on screen, Q/E roll, Space boosts. There
// is no top speed to speak of: gravity is your engine. Fall toward the planet
// and you pick up speed, whip round it or through it, and are flung out the
// far side; slingshot round the moon too. Tunnelling slows you as you plough
// through rock; everything you carve out is eaten, and you grow by its volume
// (the core weighs most). The moon orbits on a tilt: tunnel through it as well.
// When the planet is mostly hollowed out its remains break up and fall into
// you, and you're as heavy as a world: on to the star system.
// ---------------------------------------------------------------------------

const WRECK = {
  on: false, t: 0, planet: null, moon: null, sun: null,
  p: [0, 0, 0], v: [0, 0, 0], spin: null, heat: 0, rock: 0, wasIn: false,
  F: [0, 0, -1], U: [0, -1, 0], clip: 0, intro: null, fin: null, K: 1, bs: null, roll: 0,
  moonA: 0, moonE1: null, moonE2: null,
};
const WK_GM = 945000;             // the planet's pull (km³/s²): a skimming orbit takes about 10 s
const WK_MOON_GM = 0.06;          // the moon's pull, of the planet's
const WK_TURN = 1.7;              // how fast you turn (rad/s)
const WK_BOOST = 2.6;             // Space: thrust, in cruising speeds per second
const WK_TOP = 6;                 // ...up to this many cruising speeds (gravity can take you past it)
const WK_DRAG = 1.3;              // ploughing through solid rock slows you this much a second
const WK_CHASE = 6.5;             // the camera rides this many radii behind you
const WK_HARD = 0.2, WK_HARD_UNTIL = 0.5; // the inner core (radius fraction): too hard to break until this far grown
const WK_EAT = 0.82;              // eat this share of the planet (by mass) to reach WK_EAT_TO grown
const WK_EAT_TO = 0.9;
const WK_FIN_AT = 0.9;            // ...and at this far grown (or the planet mostly gone) its remains fall in

// The planet's insides, outermost first: [radius fraction, colours dark → bright, glow, density]
const WK_PLANET_LAYERS = [
  { r: 1.0, pal: ['#1a120e', '#33251c', '#54402f', '#755a42', '#9a7a58', '#c4a27a'], emis: 0, dens: 1 },
  { r: 0.86, pal: ['#260806', '#461208', '#6a1c0a', '#922c0e', '#ba4614', '#e0661e'], emis: 0.18, dens: 1.3 },
  { r: 0.62, pal: ['#6a1c0a', '#a4300e', '#d44812', '#f46a1c', '#ff9838', '#ffc060'], emis: 0.42, dens: 1.6 },
  { r: 0.4, pal: ['#c4480e', '#ee781c', '#ffa838', '#ffd060', '#ffe89a', '#fff6d0'], emis: 0.6, dens: 2.2 },
  { r: WK_HARD, pal: ['#ffd88a', '#ffe8b0', '#fff2d0', '#fffbea', '#ffffff', '#ffffff'], emis: 0.85, dens: 3 },
];
const WK_MOON_LAYERS = [
  { r: 1.0, pal: ['#1c1d26', '#33353f', '#4d5062', '#73768a', '#9a9daf', '#bfc2cf'], emis: 0, dens: 0.8 },
  { r: 0.78, pal: ['#2a1210', '#4a1e16', '#6e2e1e', '#94442a', '#b8603a', '#d8844e'], emis: 0.12, dens: 1 },
  { r: 0.3, pal: ['#a4300e', '#d44812', '#f46a1c', '#ff9838', '#ffc060', '#ffe89a'], emis: 0.5, dens: 1.6 },
];

// ---- the planet's surface: the globe's own map, shaded as the globe draws it (globe.js) -------
function wreckGlobeSurf(B, nx, ny, nz, lit, i, j, mu) {
  const G = GLOBE, TW = G.TW, TH = G.TH;
  const row = Math.min(TH - 1, ((1.57079637 - fatan2(ny, Math.sqrt(nx * nx + nz * nz))) * TH / Math.PI) | 0); // (body y is north here: the globe's is south)
  const t = row * TW + Math.min(TW - 1, ((fatan2(nx, nz) + 3.14159274) * TW / (Math.PI * 2)) | 0);
  const d = bayer(i, j) - 0.5;
  const ht = G.hot[t];
  if (ht) return G_MAGMA[Math.min(5, ((ht / 255) * 3.1 + hash01(t, Math.floor(T * 9), 7600) * 1.5 + d * 0.6) | 0)];
  if (lit < 0.1 && G.city[t]) { const hl = hash01(t, Math.floor(T * 2), 7560); if (hl < 0.3) return hl < 0.06 ? G_LIGHT2 : G_LIGHT; }
  const c = G.col[t], s = clamp(Math.floor((0.12 + Math.max(0, lit) * 1.05) * 6 + d) / 6, 0.1, 1.15);
  let R2 = Math.min(255, (c & 255) * s), G2 = Math.min(255, ((c >>> 8) & 255) * s), B2 = Math.min(255, ((c >>> 16) & 255) * s);
  const cl = G.cloud[t];
  if (cl) {
    const k = (cl / 255) * 1.3 + d * 0.35;
    if (k > 0.2) { const A = k > 0.85 ? 1 : k * 0.9, cs = Math.min(1, s * 1.08); R2 += (236 * cs - R2) * A; G2 += (241 * cs - G2) * A; B2 += (250 * cs - B2) * A; }
  }
  // haze toward the limb on the day side
  const r2 = 1 - mu * mu;
  if (r2 > 0.38) {
    const a = G_HAZE[Math.min(256, ((r2 - 0.38) * 412.9) | 0)] * clamp(lit + 0.35, 0, 1) * (0.85 - 0.45 * ny * ny) + d * 0.1;
    if (a > 0.05) { const A = Math.min(1, a), [hr, hg, hb] = PLANET_HAZE; R2 += (hr - R2) * A; G2 += (hg - G2) * A; B2 += (hb - B2) * A; }
  }
  return (255 << 24 | (B2 > 255 ? 255 : B2 | 0) << 16 | (G2 > 255 ? 255 : G2 | 0) << 8 | (R2 > 255 ? 255 : R2 | 0)) >>> 0;
}

// The moon's face: grey, with dark seas and craters.
function wreckMoonTex() {
  const cr = craterList(ihash(3, 4, 7730), 70, 0.03, 0.2);
  return bakeTex((n, lat, lon, c, r) => {
    const sea = smooth01(0.5, 0.58, sphNoise(n, 1.6, 7731)), k = craterAt(n, cr);
    const v = (0.62 - sea * 0.2 + k * 0.16) * (0.9 + vnoise(c * 0.5, r * 0.5, 7732) * 0.2);
    return MOON_COLS[clamp(Math.floor(v * 8), 0, 7)];
  });
}

// The planetoid crushed into the ball, in the orbit view (space.js): white-hot, lit by the sun
// L (the view's: y down), drawn over a share `cover` of its pixels (dithered in).
function drawCrushBall(cx, cy, R, L, cover) {
  if (cover <= 0) return;
  const W2 = 2 * R + 2, img = ctx.getImageData(cx - R - 1, cy - R - 1, W2, W2), c = new Uint32Array(img.data.buffer), [Lx, Ly, Lz] = L || G_SUN;
  for (let j = 0; j < W2; j++) for (let i = 0; i < W2; i++) {
    const x = (i + 0.5 - W2 / 2) / R, y = (j + 0.5 - W2 / 2) / R, r2 = x * x + y * y;
    if (r2 > 1 || bayer(i, j) >= cover) continue;
    const z = Math.sqrt(1 - r2), ln = Lx * x + Ly * y + Lz * z, seam = Math.abs(vnoise(x * 2.4 + 9, y * 2.4 + T * 0.6, 7710) - 0.5);
    const k = 0.5 + Math.max(0, ln) * 0.3 + (0.25 - seam) * 1.2 + z * 0.15 + (bayer(i, j) - 0.5) * 0.15;
    c[j * W2 + i] = BALL_HOT[clamp(Math.floor(k * 7), 0, 6)];
  }
  ctx.putImageData(img, cx - R - 1, cy - R - 1);
}

// ---- entering and leaving ----------------------------------------------------------------------
function wreckEnter() {
  const W = WRECK, S = SPACE, fromOrbit = S.rot && boat.stage > 0 && STAGES[boat.stage - 1].def === 'planetoid' && S.drop;
  // the planet (built from the world round here if we started at this stage)
  if (GLOBE.next < 0) globeStart(boat.x, boat.y);
  if (!GLOBE.done) globeBuild(Infinity);
  W.planet = voxBody({ id: 'planet', idx: 1, R: PLANET_KM, N: 128, layers: WK_PLANET_LAYERS, surf: wreckGlobeSurf, atmo: VX_GLOW, rot: m3flipY(S.rot || m3id()) });
  W.moon = voxBody({ id: 'moon', idx: 2, R: MOON_KM, N: 48, layers: WK_MOON_LAYERS, surf: texSurf, tex: wreckMoonTex() });
  const sun = S.sun || G_SUN;
  W.sun = vnorm([sun[0], -sun[1], sun[2]]);
  // the moon's orbit: tilted toward us, as it went round in orbit (space.js)
  const cr = Math.cos(MOON_ROLL), sr = Math.sin(MOON_ROLL);
  W.moonE1 = [cr, -sr, 0]; W.moonE2 = vnorm([-sr * MOON_TILT, -cr * MOON_TILT, 1]);
  W.moonA = S.moon ? S.moon.a : 2; W.moonDir = S.moon ? S.moon.dir : 1;
  wreckMoonPlace(0);
  // how much the planet is worth: eating WK_EAT of it (by mass) takes you to WK_EAT_TO grown
  const St = STAGES[boat.stage], Lt = St.len0 + (St.maxLen - St.len0) * WK_EAT_TO;
  W.planet.mass0 = wreckMass(W.planet);
  W.K = ((Lt / 2) ** 3 - (St.len0 / 2) ** 3) / (WK_EAT * W.planet.mass0 * 0.2387);
  // you: over the very spot the planetoid hung above, dropping onto the planet's face
  const a = boat.a, alt = PLANET_KM + 70, vo = Math.sqrt(WK_GM / alt);
  W.p = [0, 0, alt];
  W.v = vadd(vscale([Math.cos(a), -Math.sin(a), 0], vo * 0.8), [0, 0, -1], vo * 0.3);
  W.spin = m3id(); W.heat = 1; W.rock = 0; W.wasIn = false; W.clip = 0; W.roll = 0; W.fin = null; W.t = 0;
  W.F = vnorm(W.v); W.U = vnorm(vsub([0, 0, 1], vscale(W.F, W.F[2])));
  // the camera swoops down from where it looked from orbit (straight down at the planet, north up,
  // the planet filling the view at the planetoid's zoom) to its place behind you
  const P0 = PLANET_KM * (fromOrbit ? ZOOM : planetoidMinZoom()), Dc = 1500;
  W.intro = { t: 0, dur: fromOrbit ? 3 : 1.8, D: Dc, U: [0, 1, 0], f: P0 * Math.sqrt(Dc * Dc - PLANET_KM * PLANET_KM) / PLANET_KM };
  VX.parts.length = 0; VX.bits.length = 0; VX.flash = fromOrbit ? 0.9 : 0.4;
  boat.x = boat.y = boat.vx = boat.vy = 0; boat.alt = 0;
  W.on = true;
  lastView = null;
}
function wreckLeave() { WRECK.on = false; }

// The orbit realm's view is x right, y down, z toward you (space.js, globe.js); here y is up.
// A turn from there, as one here (with the body's y flipped too, so it stays a turn).
function m3flipY(M) { const N = new Float64Array(M); N[1] = -N[1]; N[3] = -N[3]; N[5] = -N[5]; N[7] = -N[7]; return N; }

// What a body's rock weighs in all (by its layers).
function wreckMass(B) {
  const N = B.N, h = B.h, h3 = h * h * h;
  let m = 0;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (B.sdf[(z * N + y) * N + x] <= 0) continue;
    const cx = x + 0.5 - N / 2, cy = y + 0.5 - N / 2, cz = z + 0.5 - N / 2;
    m += voxLayer(B, Math.sqrt(cx * cx + cy * cy + cz * cz) * h / B.R).dens * h3;
  }
  return m;
}

function wreckMoonPlace(dt) {
  const W = WRECK, M = W.moon;
  W.moonA += MOON_W * W.moonDir * dt;
  const p = vadd(vscale(W.moonE1, Math.cos(W.moonA) * MOON_ORBIT), W.moonE2, Math.sin(W.moonA) * MOON_ORBIT);
  M.x = p[0]; M.y = p[1]; M.z = p[2];
  if (dt) m3spin(M.rot, dt * MOON_W);
}

// ---- a frame ------------------------------------------------------------------------------------
function wreckFrame(dt) {
  updateBoat(dt);
  wreckUpdate(dt);
  if (boat.cls.space !== 'core') return; // just left for the star system
  wreckCamera(dt);
  wreckRender();
}

// The pull of a body on the ball at p: as a point outside it, falling off linearly inside it.
function gravityOf(p, c, GM, R) {
  const d = vsub(c, p), r = vlen(d), k = r > R ? GM / (r * r * r) : GM / (R * R * R);
  return vscale(d, k);
}

function wreckUpdate(dt) {
  const W = WRECK, C = boat.cls, r = boat.len / 2, P = W.planet, M = W.moon;
  W.t += dt;
  VX.flash = Math.max(0, VX.flash - dt * 1.2);
  m3spin(P.rot, dt * SPIN_W);
  wreckMoonPlace(dt);
  P.hard = growthProgress() < WK_HARD_UNTIL ? WK_HARD : 0;
  if (W.fin) { wreckFinale(dt); if (boat.cls.space !== 'core') return; }
  // steering: turn the way you push on screen; roll; boost
  const intro = W.intro && W.intro.t < W.intro.dur * 0.45;
  let sx = 0, sy = 0, roll = 0;
  if (!intro && !W.fin) {
    if (keys.KeyA || keys.ArrowLeft) sx -= 1;
    if (keys.KeyD || keys.ArrowRight) sx += 1;
    if (keys.KeyW || keys.ArrowUp) sy -= 1;
    if (keys.KeyS || keys.ArrowDown) sy += 1;
    if (keys.KeyQ) roll -= 1;
    if (keys.KeyE) roll += 1;
    if (!sx && !sy && touch.active) {
      const [dx, dy] = pointerFromPlayer(), l = Math.hypot(dx, dy);
      if (l > 12) { const k = clamp(l / (innerHeight * 0.25), 0, 1) / l; sx = dx * k; sy = dy * k; }
    }
  }
  W.roll = roll;
  const boost = !intro && !W.fin && (keys.Space || keys.ShiftLeft || keys.ShiftRight);
  boat.thrust = sx || sy || boost ? 1 : 0;
  const cruise = C.maxSpd, sub = dt > 1 / 50 ? 3 : 2, h = dt / sub, gGrow = (boat.len / STAGES[boat.stage].len0) ** 2;
  let eaten = 0, ateMoon = 0;
  const p0 = W.p.slice();
  for (let k = 0; k < sub; k++) {
    let sp = vlen(W.v);
    const u = sp > 1e-6 ? vscale(W.v, 1 / sp) : W.F;
    // turn: the velocity swings toward the push, keeping its speed
    const push = vadd(vscale(VCAM.R, sx), VCAM.U, -sy), pl = vlen(push);
    if (pl > 1e-3) {
      const ax = vcross(u, push), al = vlen(ax);
      if (al > 1e-6) { W.v = vrot(W.v, vscale(ax, 1 / al), Math.min(pl, 1) * WK_TURN * h * Math.min(1, al / pl + 0.3)); }
    }
    // gravity: the planet (lighter as it's eaten) and the moon. (It pulls harder as you grow, so a
    // slingshot feels the same at any size: orbits take the same number of your own lengths.)
    const frac = P.vol / P.vol0, gk = WK_GM * gGrow, a = P.gone ? [0, 0, 0] : gravityOf(W.p, [P.x, P.y, P.z], gk * (0.3 + 0.7 * frac), P.R);
    if (!M.gone) { const am = gravityOf(W.p, [M.x, M.y, M.z], gk * WK_MOON_GM * (M.vol / M.vol0), M.R); a[0] += am[0]; a[1] += am[1]; a[2] += am[2]; }
    // far out, a tether back (so you can't get lost in the dark)
    const dc = vlen(W.p);
    if (dc > PLANET_KM * 5.5) { const k2 = (dc - PLANET_KM * 5.5) / PLANET_KM * 8; a[0] -= W.p[0] / dc * k2 * cruise; a[1] -= W.p[1] / dc * k2 * cruise; a[2] -= W.p[2] / dc * k2 * cruise; }
    W.v = vadd(W.v, a, h);
    sp = vlen(W.v);
    // cruise (never slower than this), boost, and a cap well past it
    let want = sp;
    if (sp < cruise) want = sp + (cruise - sp) * (1 - Math.exp(-h * 1.6));
    if (boost && want < cruise * WK_TOP) want = Math.min(cruise * WK_TOP, want + cruise * WK_BOOST * h);
    if (want > cruise * WK_TOP * 1.6) want = cruise * WK_TOP * 1.6;
    if (sp > 1e-6) W.v = vscale(W.v, want / sp);
    // move, carving out everything in the way
    const q0 = W.p.slice();
    W.p = vadd(W.p, W.v, h);
    if (!W.fin) {
      const m1 = voxCarve(P, q0, W.p, r * 1.06), m2 = voxCarve(M, q0, W.p, r * 1.06);
      eaten += m1 + m2; ateMoon += m2;
      // ploughing through rock slows you, by how much of the way was solid
      const swept = Math.PI * r * r * vlen(vsub(W.p, q0)) * 1.4;
      const solid = swept > 0 ? clamp((m1 / 1.4 + m2) / swept, 0, 1) : 0;
      if (solid > 0) W.v = vscale(W.v, Math.exp(-h * WK_DRAG * solid));
    }
    // the inner core: a wall until you're halfway grown
    if (P.hard > 0 && !P.gone) {
      const cp = vsub(W.p, [P.x, P.y, P.z]), d = vlen(cp), lim = P.hard * P.R + r;
      if (d < lim) {
        const n = vscale(cp, 1 / (d || 1)), vn = vdot(W.v, n);
        W.p = vadd([P.x, P.y, P.z], n, lim);
        if (vn < 0) { W.v = vadd(W.v, n, -1.7 * vn); wreckSparks(vadd(W.p, n, -r), 30, ['#ffffff', '#fff2d0', '#ffd88a']); boat.bump = 0.25; }
      }
    }
  }
  // the ball's own roll, and its heat (up when you're in rock)
  const sp = vlen(W.v), u = sp > 1e-6 ? vscale(W.v, 1 / sp) : W.F, ax = vnorm(vcross(W.U, u));
  if (sp > 1e-6) m3turnW(W.spin, ax, sp * dt / Math.max(r, 1e-3));
  W.rock = eaten > 0 ? Math.min(1, W.rock + dt * 6) : Math.max(0, W.rock - dt * 2.5);
  W.heat += ((eaten > 0 ? 1 : 0.18) - W.heat) * (1 - Math.exp(-dt * (eaten > 0 ? 4 : 0.6)));
  // punching in: a burst of rock where you hit, and debris
  const inRock = eaten > 0;
  if (inRock && !W.wasIn && sp > cruise * 0.8) { wreckSparks(vadd(W.p, u, r), 40, ['#c4a27a', '#9a7a58', '#ffb040', '#ffffff']); boat.flash = 0.3; }
  W.wasIn = inRock;
  if (inRock) {
    // rock spraying back out of the hole, and bits drawn into you
    const deep = vlen(W.p) / PLANET_KM;
    const cols = deep > 0.86 ? ['#54402f', '#755a42', '#9a7a58', '#c4a27a'] : deep > 0.62 ? ['#922c0e', '#ba4614', '#e0661e', '#ffb040'] : ['#ffa838', '#ffd060', '#ffe89a', '#ffffff'];
    for (let k = 0; k < 3; k++) {
      const off = vadd(vscale(vrand(), r * (0.9 + Math.random() * 0.6)), u, r * 0.6);
      vxBit(off, rpick(cols), 0.35 + Math.random() * 0.3, Math.random() < 0.3);
    }
    if (Math.random() < 0.6) vxPart(vadd(W.p, u, -r), vadd(vscale(W.v, -0.25), vrand(), sp * 0.25), rpick(cols), 0.6 + Math.random() * 0.6, Math.random() < 0.3);
  }
  vxParticles(dt);
  // growth: by volume (the core weighs most)
  if (eaten > 0) wreckGrow(eaten);
  if (M.vol < M.vol0 * 0.04 && !M.gone) { M.gone = true; wreckSparks([M.x, M.y, M.z], 50, ['#bfc2cf', '#9a9daf', '#ffb040']); }
  if (!W.fin && (growthProgress() >= WK_FIN_AT || P.vol < P.vol0 * 0.15)) W.fin = { t: 0, shards: null };
  boat.bump = Math.max(0, boat.bump - dt);
}

// M ← R·M, R a turn about the world axis k
function m3turnW(M, k, ang) { m3turn(M, k[0], k[1], k[2], ang); }

// Grow by mass eaten: your volume grows by it (times W.K).
function wreckGrow(mass) {
  const W = WRECK, L = boat.lenTarget, Ln = 2 * Math.cbrt((L / 2) ** 3 + W.K * mass * 0.2387);
  grow((Ln * Ln - L * L) / GROW_K, 'flow');
}

function wreckSparks(p, n, cols) {
  const r = boat.len / 2;
  for (let i = 0; i < n; i++) vxPart(p, vscale(vrand(), r * (1 + Math.random() * 3)), rpick(cols), 0.4 + Math.random() * 0.6, Math.random() < 0.25);
}

// ---- the camera ---------------------------------------------------------------------------------
// It rides behind you along your velocity, its up easing toward "away from the planet" (so the
// horizon stays level as you orbit) unless you roll it. If rock comes between it and you, the
// world is cut away just in front of you.
function wreckCamera(dt) {
  const W = WRECK, r = boat.len / 2, sp = vlen(W.v), P = W.planet;
  const u = sp > 1e-6 ? vscale(W.v, 1 / sp) : W.F;
  W.F = vnorm(vlerp(W.F, u, 1 - Math.exp(-dt * 3.2)));
  // up: level with the planet below (or keep it), and roll
  const ref = P.gone ? W.U : vnorm(vsub(W.p, [P.x, P.y, P.z]));
  let Up = vsub(W.U, vscale(W.F, vdot(W.U, W.F)));
  if (vlen(Up) < 1e-3) Up = vperp(W.F);
  Up = vnorm(Up);
  const lev = vsub(ref, vscale(W.F, vdot(ref, W.F)));
  if (vlen(lev) > 0.15 && !W.roll) Up = vnorm(vlerp(Up, vnorm(lev), 1 - Math.exp(-dt * 1.1)));
  if (W.roll) Up = vrot(Up, W.F, W.roll * 2.2 * dt);
  W.U = Up;
  const cruise = boat.cls.maxSpd, fast = clamp((sp / cruise - 1) / 3, 0, 1);
  const D = r * WK_CHASE * (1 + fast * 0.25), C = vadd(vadd(W.p, W.F, -D), W.U, D * 0.26);
  const look = vnorm(vsub(vadd(W.p, W.F, D * 0.55), C));
  const fov = 1.12 + fast * 0.3, f = (VH / 2) / Math.tan(fov / 2);
  let cam = { C, F: look, U: W.U, f };
  // the swoop down from orbit: from straight over the planet (as orbit saw it) round to behind
  // you, the camera swinging round the planet's centre and closing in as it zooms out, so the
  // planet stays framed all the way
  const I = W.intro;
  if (I) {
    I.t += dt;
    const e = smooth01(0, I.dur, I.t);
    if (I.t >= I.dur) W.intro = null;
    else {
      const Pc = [P.x, P.y, P.z], d1 = vsub(C, Pc), D1 = vlen(d1), u1 = vscale(d1, 1 / D1), u0 = [0, 0, 1];
      const ax = vcross(u0, u1), al = vlen(ax), u = al > 1e-6 ? vrot(u0, vscale(ax, 1 / al), Math.atan2(al, vdot(u0, u1)) * e) : u1;
      const Cq = vadd(Pc, u, Math.exp(Math.log(I.D) + (Math.log(D1) - Math.log(I.D)) * e)), tgt = vlerp(Pc, vadd(W.p, W.F, D * 0.55), e);
      cam = { C: Cq, F: vnorm(vsub(tgt, Cq)), U: vnorm(vlerp(I.U, W.U, e)), f: Math.exp(Math.log(I.f) + (Math.log(f) - Math.log(I.f)) * e) };
    }
  }
  vcamSet(cam.C, cam.F, cam.U, cam.f, r * 0.05);
  // rock in the way: cut it away, just in front of you
  const behind = vadd(W.p, VCAM.F, -r * 1.3), blocked = !P.gone && (voxSolid(P, cam.C) || voxBlocked(P, cam.C, behind)) || (!W.moon.gone && voxBlocked(W.moon, cam.C, behind));
  const want = blocked ? vdot(vsub(W.p, cam.C), VCAM.F) - r * 1.3 : 0;
  W.clip = blocked ? want : 0;
  VCAM.clip = W.clip;
  // (the rest of the game thinks in px per km at your distance)
  ZOOM = VCAM.f / Math.max(1e-6, vlen(vsub(W.p, cam.C)));
  cam.x = 0; cam.y = 0;
}

// ---- drawing ------------------------------------------------------------------------------------
function wreckRender() {
  const W = WRECK, r = boat.len / 2;
  vxFrame();
  vxSky();
  vxSunAt(W.sun);
  const sc = { L: W.sun, ball: W.p, ballR: r, heat: W.heat };
  const bodies = [W.planet, W.moon].filter(B => !B.gone).sort((a, b) => vlen(vsub([b.x, b.y, b.z], VCAM.C)) - vlen(vsub([a.x, a.y, a.z], VCAM.C)));
  for (const B of bodies) voxDraw(B, sc);
  const over = W.clip > 0;
  const bp = W.fin && W.fin.gone ? null : vxBall(W.p, r, W.sun, Math.max(W.heat, W.fin ? 1 : 0), W.spin, null, over);
  vxDrawParticles(W.p, over);
  vxDust(W.v, r, W.intro ? 0 : 1);
  vxPresent();
  W.bs = bp;
  if (bp) setPlayerScreen(bp[0], bp[1]);
  if (W.fin) wreckShards();
  // the planet (or the moon) out of view: a marker at the edge pointing the way
  const P = W.planet;
  if (!P.gone && !W.fin && !W.intro) {
    const pp = vproj([P.x, P.y, P.z]);
    if (!pp || pp[0] < 0 || pp[1] < 0 || pp[0] > VW || pp[1] > VH) {
      const big = pp && Math.abs(pp[0] - VW / 2) < P.R * pp[3] + VW / 2 && Math.abs(pp[1] - VH / 2) < P.R * pp[3] + VH / 2;
      if (!big) edgeChevron(vdirOnScreen([P.x, P.y, P.z]), '#7fb8ff', '#e8f4ff');
    }
  }
}

// ---- the end of the planet ----------------------------------------------------------------------
// Its remains (and the moon's, if any is left) are snapshot from the frame and broken into
// pieces with molten edges, which fly apart and are drawn into you, worn away as they come.
function wreckFinale(dt) {
  const W = WRECK, F = W.fin, St = STAGES[boat.stage];
  F.t += dt;
  if (!F.shards && F.t > 0.05 && VX.idb) wreckShatter();
  if (!F.shards) return;
  F.bt = (F.bt || 0) + dt;
  const n = F.shards.length || 1, L0 = F.L0, per = (St.maxLen * St.maxLen - L0 * L0) / n;
  let left = 0;
  const tx = W.bs ? W.bs[0] : VW / 2, ty = W.bs ? W.bs[1] : VH / 2;
  for (const s of F.shards) {
    if (s.done) continue;
    left++;
    s.rot += s.vr * dt;
    if (F.bt < s.delay) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= Math.exp(-dt * 1.8); s.vy *= Math.exp(-dt * 1.8); continue; }
    if (!s.home) s.home = { x: s.x, y: s.y, t: F.bt, sw: Math.random() < 0.5 ? -1 : 1 };
    const e = (F.bt - s.home.t) / s.dur;
    if (e >= 1) { s.done = true; boat.lenTarget = Math.min(St.maxLen, Math.sqrt(boat.lenTarget * boat.lenTarget + per)); boat.flash = 0.25; continue; }
    const q = e * e, th = s.home.sw * 1.7 * e, c = Math.cos(th), sn = Math.sin(th), dx = s.home.x - tx, dy = s.home.y - ty;
    s.x = tx + (dx * c - dy * sn) * (1 - q); s.y = ty + (dx * sn + dy * c) * (1 - q);
    s.k = 1 - 0.85 * q;
  }
  if (!left && !F.after) { F.after = 0.001; boat.lenTarget = St.maxLen; VX.flash = 1; boat.flash = 1; }
  if (F.after && (F.after += dt) > 1.6 && boat.stage < STAGES.length - 1) evolve();
}

function wreckShatter() {
  const W = WRECK, F = W.fin, w = VX.w, h = VX.h, ids = VX.idb, buf = VX.buf;
  F.L0 = boat.lenTarget;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let o = 0; o < w * h; o++) if (ids[o]) { const i = o % w, j = (o / w) | 0; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  F.shards = [];
  W.planet.gone = true; W.moon.gone = true;
  VX.flash = 0.8;
  if (x1 < 0) return;
  const K = 28, seeds = [], own = new Int16Array(w * h).fill(-1), box = [];
  for (let k = 0; k < K; k++) {
    for (let tries = 0; tries < 40; tries++) {
      const i = x0 + ((Math.random() * (x1 - x0 + 1)) | 0), j = y0 + ((Math.random() * (y1 - y0 + 1)) | 0);
      if (ids[j * w + i]) { seeds.push([i, j]); break; }
    }
  }
  for (const s of seeds) box.push([w, h, -1, -1]);
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    const o = j * w + i;
    if (!ids[o]) continue;
    let best = 0, bd = 1e9;
    for (let k = 0; k < seeds.length; k++) { const d = Math.hypot(i - seeds[k][0], j - seeds[k][1]) + vnoise(i * 0.3, j * 0.3, 9210 + k) * 14; if (d < bd) { bd = d; best = k; } }
    own[o] = best;
    const b = box[best];
    if (i < b[0]) b[0] = i; if (j < b[1]) b[1] = j; if (i > b[2]) b[2] = i; if (j > b[3]) b[3] = j;
  }
  const tx = W.bs ? W.bs[0] : w / 2, ty = W.bs ? W.bs[1] : h / 2;
  for (let k = 0; k < seeds.length; k++) {
    const [bx0, by0, bx1, by1] = box[k];
    if (bx1 < 0) continue;
    const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1, c = new Uint32Array(bw * bh);
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const o = (by0 + j) * w + bx0 + i; if (own[o] === k) c[j * bw + i] = buf[o]; }
    outlineBuf(c, bw, bh, pk('#ff6a1c'));
    const sx = bx0 + bw / 2, sy = by0 + bh / 2, ox = sx - tx, oy = sy - ty, l = Math.hypot(ox, oy) || 1, spd = 20 + Math.random() * 50 + l * 0.4;
    F.shards.push({ cv: bufToCanvas(c, bw, bh), w: bw, h: bh, x: sx, y: sy, vx: ox / l * spd, vy: oy / l * spd, rot: 0, vr: (Math.random() - 0.5) * 3, k: 1, delay: 0.3 + Math.random() * 0.5, dur: 1.2 + Math.random() * 1.4, home: null, done: false });
  }
}

function wreckShards() {
  const F = WRECK.fin;
  if (!F || !F.shards) return;
  for (const s of F.shards) {
    if (s.done) continue;
    ctx.save();
    ctx.translate(Math.round(s.x), Math.round(s.y));
    ctx.rotate(s.rot);
    ctx.scale(s.k, s.k);
    ctx.drawImage(s.cv, -s.w / 2, -s.h / 2);
    ctx.restore();
    if (Math.random() < 0.3) { ctx.fillStyle = rpick(['#ff8a2a', '#ffc85a', '#e8501a']); ctx.fillRect(Math.round(s.x + (Math.random() - 0.5) * s.w * s.k), Math.round(s.y + (Math.random() - 0.5) * s.h * s.k), 1, 1); }
  }
}
