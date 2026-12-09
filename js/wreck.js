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
// You're on rails (ball.js): an orbit that dips into the planet. You punch
// through it, are flung out the far side, wheel round at apogee and slam back
// in, over and over, the orbit turning a little each time and the planet
// turning under it; speed up or slow down to change how high you swing and how
// deep you plunge, and aim left and right for where the next slam lands.
// Everything you carve out is eaten, and you grow by its volume (the core
// weighs most); the harder you slam in, the bigger the crater. The moon orbits
// on a tilt: aim for it and tunnel through it as well.
// When the planet is mostly hollowed out its remains break up and fall into
// you, and you're as heavy as a world: on to the star system.
// ---------------------------------------------------------------------------

const WRECK = {
  on: false, t: 0, planet: null, moon: null, sun: null, K: 1, world: null,
  moonA: 0, moonDir: 1, moonE1: null, moonE2: null,
};
const WK_SKIM = 5.5;              // the planet's pull: an orbit skimming its surface would take this long (s)
const WK_APO = [1.3, 3.2];        // how high your apogee may go (planet radii)...
const WK_APO0 = 2.0;              // ...and where it starts
const WK_HARD = 0.2, WK_HARD_UNTIL = 0.5; // the inner core (radius fraction): too hard to break until this far grown
const WK_EAT = 0.75;              // eat this share of the planet (by mass) to reach WK_EAT_TO grown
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
  W.planet.mass0 = voxMass(W.planet);
  W.K = ((Lt / 2) ** 3 - (St.len0 / 2) ** 3) / (WK_EAT * W.planet.mass0 * 0.2387);
  W.world = {
    bodies: [W.planet, W.moon], prim: orbitWell([0, 0, 0], PLANET_KM, WK_SKIM, WK_APO[0], WK_APO[1]), light: { L: W.sun },
    hards: wreckHards, targets: wreckTargets, intro: wreckIntro,
    drawOver: () => { if (!W.planet.gone && !BALL.fin && !BALL.intro) ballPointTo([0, 0, 0], PLANET_KM, '#7fb8ff', '#e8f4ff'); },
  };
  // you: over the very spot the planetoid hung above (as orbit saw it: x right, y down, z toward
  // you; here y is up), dropping onto the planet's face on an orbit that falls from WK_APO0 out
  const a = boat.a, alt = PLANET_KM + 70, Wl = W.world.prim;
  ballReset([0, 0, alt], vnorm(vadd([Math.cos(a), -Math.sin(a), 0], [0, 0, -1], 1.1)), [0, 0, 1]);
  BALL.E = wellE(Wl, WK_APO0);
  BALL.v = vscale(BALL.v, Math.sqrt(2 * (BALL.E - Wl.phi(alt))));
  // the camera swoops down from where it looked from orbit (straight down at the planet, north up,
  // the planet filling the view at the planetoid's zoom) to its place behind you
  const P0 = PLANET_KM * (fromOrbit ? ZOOM : planetoidMinZoom()), Dc = 1500;
  BALL.intro = { t: 0, dur: fromOrbit ? 3 : 1.8, D: Dc, u: [0, 0, 1], U: [0, 1, 0], f: P0 * Math.sqrt(Dc * Dc - PLANET_KM * PLANET_KM) / PLANET_KM };
  VX.flash = fromOrbit ? 0.9 : 0.4;
  W.t = 0; W.recFin = false;
  W.on = true;
  lastView = null;
}
function wreckLeave() { WRECK.on = false; }
function wreckIntro(I, e, cam) { camSwing([0, 0, 0], I, e, cam); }

// The orbit realm's view is x right, y down, z toward you (space.js, globe.js); here y is up.
// A turn from there, as one here (with the body's y flipped too, so it stays a turn).
function m3flipY(M) { const N = new Float64Array(M); N[1] = -N[1]; N[3] = -N[3]; N[5] = -N[5]; N[7] = -N[7]; return N; }

function wreckMoonPlace(dt) {
  const W = WRECK, M = W.moon;
  W.moonA += MOON_W * W.moonDir * dt;
  const p = vadd(vscale(W.moonE1, Math.cos(W.moonA) * MOON_ORBIT), W.moonE2, Math.sin(W.moonA) * MOON_ORBIT);
  M.x = p[0]; M.y = p[1]; M.z = p[2];
  if (dt) m3spin(M.rot, dt * MOON_W);
}

// What you glance off: the inner core, until you're big enough for it.
function wreckHards() {
  const P = WRECK.planet;
  return P.gone || !(P.hard > 0) ? [] : [{ c: [0, 0, 0], R: P.hard * P.R, b: P }];
}
// What you'd slam into, tau s from now: the planet, and the moon where it will be by then.
function wreckTargets(tau) {
  const W = WRECK, P = W.planet, M = W.moon, out = [];
  if (!P.gone) out.push({ c: [0, 0, 0], R: P.R, b: P });
  if (!M.gone) {
    const a = W.moonA + MOON_W * W.moonDir * tau;
    out.push({ c: vadd(vscale(W.moonE1, Math.cos(a) * MOON_ORBIT), W.moonE2, Math.sin(a) * MOON_ORBIT), R: M.R, b: M });
  }
  return out;
}

// ---- a frame ------------------------------------------------------------------------------------
function wreckFrame(dt) {
  updateBoat(dt);
  wreckUpdate(dt);
  if (boat.cls.space !== 'core') return; // just left for the star system
  ballCamera(dt, WRECK.world);
  ballRender(WRECK.world);
}

function wreckUpdate(dt) {
  const W = WRECK, P = W.planet, M = W.moon, B = BALL;
  W.t += dt;
  VX.flash = Math.max(0, VX.flash - dt * 1.2);
  m3spin(P.rot, dt * SPIN_W);
  wreckMoonPlace(dt);
  P.hard = growthProgress() < WK_HARD_UNTIL ? WK_HARD : 0;
  if (B.fin) { if (ballFinale(dt, [P, M]) && boat.stage < STAGES.length - 1) { evolve(); return; } }
  const lock = (B.intro && B.intro.t < B.intro.dur * 0.45) || !!B.fin;
  const eaten = ballFly(dt, W.world, ballInput(lock));
  if (eaten > 0) { ballBank(eaten, W.K); recordDeep([P, M], P); } // (the record: record.js)
  if (B.fin && !W.recFin) { // (its remains, all of it, into the record too)
    W.recFin = true;
    for (const b of [P, M]) b.layers.forEach((L, i) => { const r1 = i + 1 < b.layers.length ? b.layers[i + 1].r : 0; if (b.lAte[i] > 0 || b === P) b.lAte[i] = (4 / 3) * Math.PI * (L.r ** 3 - r1 ** 3) * b.R ** 3; });
    recordDeep([P, M], P);
  }
  if (M.vol < M.vol0 * 0.04 && !M.gone) { M.gone = true; ballSparks(bodyAt(M), 50, ['#bfc2cf', '#9a9daf', '#ffb040']); }
  // the planet mostly gone (or you're as heavy as it was): its remains fall into you
  if (!B.fin && (growthProgress() >= WK_FIN_AT || P.vol < P.vol0 * 0.15)) B.fin = { t: 0, shards: null };
}
