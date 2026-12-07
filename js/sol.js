'use strict';
// ---------------------------------------------------------------------------
// The star system (form 9), realm 'sol': the wrecking ball again (ball.js),
// in km, with the Sun at the origin, impossibly huge: from where you start it
// fills half the sky, and it's always there, burning.
//
// You come out of the planet's end in the inner system, among its moons, with
// the planets beyond and two gas giants further in, and the Sun past them all.
// Every moon, planet and giant is solid all the way through (vox.js), and you
// take them one at a time, smallest first, on rails as you took the planet
// (ball.js): flung across to the next world, you swing into an orbit that
// slams through it, over and over, until what's left of it crumbles into you;
// then you're flung on to the next. Every world swings you round at the same
// pace, whatever its size. Swarms of rocks at your own scale drift across the
// way ahead. You grow by volume, and each world makes you much bigger, so you
// grow faster and faster: from 140 km across to hundreds of thousands.
// The Sun is last. It won't have you (you glance off its surface in a spray of
// flame) until you're nearly full grown; once it opens you're flung to it, and
// you punch into it, and as you plunge through to its heart you collapse: into
// a black hole, which hollows the Sun out from within. On to the galaxy
// (hole.js).
// ---------------------------------------------------------------------------

const SOL = { on: false, t: 0, sun: null, bodies: [], rocks: [], ring: null, world: null, open: false, col: null, nextSwarm: 0, target: null, prim: null, to: null };
const SUN_R = 1.6e6;                                    // the Sun's radius (km): over twice the real one's
const SOL_HOME = [0, 0, SUN_R / Math.sin(0.42)];        // where you start: the Sun 48° across
const SOL_K_ROCK = 3.2, SOL_K_MOON = 0.9, SOL_K_BODY = 0.55, SOL_K_GAS = 1.0; // compaction: volume gained per volume eaten (rocks, moons, planets, the giants' gas)
const SOL_SKIM = 6.5, SUN_SKIM = 8;                       // a world's pull: a skimming orbit takes this long (s); the Sun's
const SOL_APO = [1.3, 3.2], SOL_APO0 = 2.1;              // how high your apogee may go round a world (its radii), and where it starts
const SOL_LEFT = 0.2;                                    // a world eaten down to this share of it (by volume) crumbles into you
const SUN_OPEN = 0.86;                                  // grown this far (log), the Sun lets you in
const SOL_PUNCH = 0.95;                                 // ...and once you're in (this deep, of its radius) you collapse
const COL_HOLE = 1.1, COL_EAT = 3.6, COL_END = 4.6;     // the collapse: the hole forms, the Sun is eaten, on to the galaxy

// palettes, dark → bright
const SP = {
  grey: ['#151722', '#2c2f3e', '#4d5062', '#73768a', '#9a9daf', '#bfc2cf'],
  brown: ['#2a1e16', '#4a3626', '#6e5238', '#94704c', '#b89068', '#d8b48a'],
  ice: ['#3a4a6a', '#5a7aa0', '#8ab0d0', '#b8d8ee', '#e0f0fa', '#ffffff'],
  rust: ['#3a160c', '#5a2410', '#8a3a18', '#b85a28', '#d88040', '#e8a868'],
  mantle: ['#260806', '#461208', '#6a1c0a', '#922c0e', '#ba4614', '#e0661e'],
  magma: ['#6a1c0a', '#a4300e', '#d44812', '#f46a1c', '#ff9838', '#ffc060'],
  core: ['#c4480e', '#ee781c', '#ffa838', '#ffd060', '#ffe89a', '#fff6d0'],
  sea: ['#0a1430', '#122250', '#1a3470', '#24488e', '#3060aa', '#4a7cc4'],
  basalt: ['#0e0b0c', '#1a1414', '#2a2020', '#3a2c28', '#4a3a34', '#5e4a42'],
  band: ['#4a2814', '#7a4424', '#a8683a', '#c88a4c', '#e8b878', '#f4dcb0'],
  deep: ['#2a0e0a', '#4a1a12', '#6a2818', '#8a3a20', '#a85030', '#c86a40'],
  metal: ['#3a4a8a', '#5a72b8', '#7a9ad8', '#a8c4f0', '#d0e4ff', '#ffffff'],
  blue: ['#10204a', '#1a3470', '#2a5498', '#3a7ac0', '#6aa8e0', '#a8dcf8'],
  violet: ['#3a2a6a', '#5a4a98', '#7a6ac0', '#a898e0', '#d0c8f8', '#ffffff'],
  photo: ['#c8401a', '#f47a22', '#ffa838', '#ffd060', '#ffe89a', '#fff6d0'],
  conv: ['#e8601a', '#ff9838', '#ffc060', '#ffe08a', '#fff2c0', '#ffffff'],
  rad: ['#ffd060', '#ffe89a', '#fff4d0', '#fffbea', '#ffffff', '#ffffff'],
  heart: ['#d8ecff', '#e8f4ff', '#f4f8ff', '#ffffff', '#ffffff', '#ffffff'],
};
const L_ = (r, pal, emis, dens) => ({ r, pal: SP[pal], emis, dens });
const SOL_LAYERS = {
  moon: [L_(1, 'grey', 0, 0.8), L_(0.78, 'mantle', 0.12, 1), L_(0.3, 'magma', 0.5, 1.6)],
  ice: [L_(1, 'ice', 0, 0.9), L_(0.85, 'sea', 0.05, 1), L_(0.55, 'brown', 0.05, 1.3), L_(0.25, 'core', 0.5, 2)],
  desert: [L_(1, 'rust', 0, 1), L_(0.8, 'mantle', 0.18, 1.3), L_(0.45, 'core', 0.55, 2)],
  ocean: [L_(1, 'brown', 0, 1), L_(0.86, 'mantle', 0.18, 1.3), L_(0.62, 'magma', 0.42, 1.6), L_(0.3, 'core', 0.65, 2.2)],
  lava: [L_(1, 'basalt', 0.05, 1), L_(0.9, 'magma', 0.55, 1.4), L_(0.5, 'core', 0.75, 2)],
  giant: [L_(1, 'band', 0.02, 0.25), L_(0.75, 'deep', 0.15, 0.4), L_(0.45, 'metal', 0.5, 0.9), L_(0.15, 'core', 0.45, 2)],
  giant2: [L_(1, 'blue', 0.02, 0.25), L_(0.75, 'sea', 0.12, 0.4), L_(0.45, 'violet', 0.5, 0.9), L_(0.15, 'core', 0.45, 2)],
  sun: [L_(1, 'photo', 0.75, 1), L_(0.7, 'conv', 0.85, 1), L_(0.4, 'rad', 0.95, 1), L_(0.18, 'heart', 1.1, 1)],
};
// the worlds: kind, what the marker calls it, radius (km), where (from where you start), detail
const SOL_WORLDS = [ // (each about twice the last: you come to each well under its size, and take it in a few slams)
  { kind: 'moon', name: 'MOON', R: 300, at: [2.5e3, 0.6e3, -5e3], N: 40 },
  { kind: 'ice', name: 'MOON', R: 700, at: [-14e3, -3e3, -22e3], N: 40 },
  { kind: 'moon', name: 'MOON', R: 1500, at: [30e3, 8e3, -55e3], N: 40 },
  { kind: 'desert', name: 'PLANET', R: 3500, at: [90e3, -15e3, -150e3], N: 56 },
  { kind: 'lava', name: 'PLANET', R: 7500, at: [-200e3, 40e3, -330e3], N: 56 },
  { kind: 'ocean', name: 'PLANET', R: 16000, at: [120e3, 50e3, -600e3], N: 56, atmo: true },
  { kind: 'giant', name: 'GIANT', R: 40e3, at: [-1.0e6, 90e3, -1.2e6], N: 64, ring: true },
  { kind: 'giant2', name: 'GIANT', R: 85e3, at: [1.2e6, -140e3, -1.8e6], N: 64 },
];
const ROCK_PALS = ['grey', 'brown', 'ice', 'rust'].map(k => SP[k].map(c => pk(c)));

// ---- the worlds' faces --------------------------------------------------------------------------
function solTex(kind, seed) {
  const P = k => SP[k].map(c => pk(c)), pick = (pal, v) => pal[clamp(Math.floor(v * pal.length), 0, pal.length - 1)];
  const cr = craterList(ihash(seed, 5, 7840), 60, 0.03, 0.18);
  switch (kind) {
    case 'moon': { const g = P('grey'); return bakeTex(n => pick(g, 0.55 - smooth01(0.5, 0.6, sphNoise(n, 1.6, seed)) * 0.2 + craterAt(n, cr) * 0.16 + (sphNoise(n, 8, seed + 1) - 0.5) * 0.15)); }
    case 'ice': { const g = P('ice'), crack = pk('#a87a5a'); return bakeTex(n => Math.abs(sphNoise(n, 5, seed + 1) - 0.5) < 0.018 ? crack : pick(g, 0.45 + sphNoise(n, 2, seed) * 0.55)); }
    case 'desert': {
      const g = P('rust'), cap = pk('#f0f4fa');
      return bakeTex((n, lat) => Math.abs(lat) > 1.22 + sphNoise(n, 4, seed + 2) * 0.2 ? cap : pick(g, 0.35 + (sphNoise(n, 2.2, seed) - 0.5) * 0.9 + craterAt(n, cr) * 0.12));
    }
    case 'ocean': {
      const sea = P('sea'), land = ['#2a5a2a', '#3e7a34', '#6a8a3a', '#9a8a5a'].map(c => pk(c)), cloud = pk('#e8f0fa');
      return bakeTex(n => {
        if (sphNoise(n, 4.5, seed + 9) > 0.62) return cloud;
        const h = sphNoise(n, 1.8, seed);
        return h > 0.53 ? pick(land, (h - 0.53) * 5) : pick(sea, 0.2 + h * 1.2);
      });
    }
    case 'lava': {
      const g = P('basalt'), m = P('magma');
      return bakeTex(n => {
        const k = Math.abs(sphNoise(n, 4, seed + 1) - 0.5);
        if (k < 0.04) return (pick(m, 1 - k / 0.04 * 0.7) & 0x00ffffff | 0xfe000000) >>> 0; // (glowing: see texSurf)
        return pick(g, 0.3 + sphNoise(n, 3, seed) * 0.6);
      });
    }
    case 'giant': case 'giant2': {
      const g = P(kind === 'giant' ? 'band' : 'blue'), spot = pk(kind === 'giant' ? '#c8401a' : '#e8f4ff');
      return bakeTex((n, lat, lon) => {
        if (Math.hypot((lon - 1) / 0.28, (lat + 0.35) / 0.11) < 1 + (sphNoise(n, 9, seed) - 0.5) * 0.4) return spot;
        const b = Math.sin(lat * 9 + (sphNoise(n, 2.5, seed) - 0.5) * 3.2);
        return pick(g, 0.18 + (b + 1) * 0.38 + (sphNoise(n, 7, seed + 3) - 0.5) * 0.25);
      });
    }
    default: // the Sun: boiling granules and a few dark spots, kept as a level (0..255) for sunSurf
      return bakeTex(n => {
        const spot = smooth01(0.7, 0.76, sphNoise(n, 3, seed + 5)), g = clamp(0.5 + (sphNoise(n, 18, seed, 2) - 0.5) * 2.2, 0, 1) * (1 - spot * 0.9);
        return (255 << 24 | Math.round(g * 255)) >>> 0;
      });
  }
}
// The Sun's face: its own light, white-hot in the middle, darkening to deep orange at the limb,
// its granules boiling.
const SUN_FACE = ['#7a2210', '#c8401a', '#f47a22', '#ffa838', '#ffd060', '#ffe89a', '#fff6d0', '#ffffff'].map(c => pk(c));
function sunSurf(B, nx, ny, nz, lit, i, j, mu) {
  // (plus fine granules boiling over the coarse ones, so it never shows its texels close up)
  const g = (texAt(B.tex, nx, ny, nz) & 255) / 255 + (vnoise(nx * 61 + nz * 23 + T * 0.7, ny * 61 - nz * 17, 7871) - 0.5) * 0.7;
  const k = Math.pow(Math.max(0, mu), 0.45) * 5.6 + (g - 0.5) * 2.4 + 1 + (bayer(i, j) - 0.5) * 0.9;
  return SUN_FACE[k < 0 ? 0 : k > 7 ? 7 : k | 0];
}
const SUN_CORONA = ['#fff2c0', '#ffd060', '#ffa838', '#f47a22', '#c8401a', '#6a1c0a', '#3a0e08'].map(c => pk(c));

// ---- entering and leaving ----------------------------------------------------------------------
function solEnter() {
  const S = SOL, H = SOL_HOME;
  S.bodies = SOL_WORLDS.map((w, i) => {
    const B = voxBody({ id: w.kind + i, idx: 2 + i, R: w.R, N: w.N, layers: SOL_LAYERS[w.kind], surf: texSurf, tex: solTex(w.kind, 7850 + i * 13), atmo: w.kind === 'ocean' ? VX_GLOW : null });
    B.x = H[0] + w.at[0]; B.y = H[1] + w.at[1]; B.z = H[2] + w.at[2];
    B.name = w.name; B.kind = w.kind; B.spinW = 0.02 + hash01(i, 1, 7860) * 0.05;
    m3turn(B.rot, 1, 0, 0, hash01(i, 2, 7861) * 0.6 - 0.3);
    return B;
  });
  S.sun = voxBody({ id: 'sun', idx: 1, R: SUN_R, N: 128, layers: SOL_LAYERS.sun, surf: sunSurf, tex: solTex('sun', 7870), hard: 1 });
  S.sun.name = 'THE SUN'; S.sun.spinW = 0.01;
  S.sun.hardCols = ['#fff6d0', '#ffd060', '#ffa838', '#f47a22'];
  S.sun.onBounce = () => { VX.flash = Math.max(VX.flash, 0.25); VX.flashCol = [255, 214, 140]; };
  const all = [S.sun, ...S.bodies];
  // the gas giant's ring: grains of ice and rock round it, which you can sweep up
  const G = S.bodies.find(b => b.kind === 'giant');
  S.ring = G ? { B: G, n: 1800, rIn: G.R * 1.4, rOut: G.R * 2.3, nrm: vnorm([0.25, 1, 0.15]), gone: new Uint8Array(1800) } : null;
  S.rocks = []; S.nextSwarm = 0; S.open = false; S.col = null; S.t = 0; S.target = null; S.prim = null; S.to = null;
  S.world = {
    bodies: all, prim: null, light: { Lpos: [0, 0, 0] },
    hards: solHards, targets: solTargets, intro: solIntro, povOK: () => !SOL.col,
    drawBack: solDrawBack, drawMid: solDrawMid, drawOver: solDrawOver,
  };
  // you: coming out of the planet's end, heading in toward the Sun, flung on to the first moon
  const toSun = vnorm(vsub([0, 0, 0], H)), side = [1, 0, 0], dir = vnorm(vadd(toSun, side, 0.35)), r = boat.len / 2;
  ballReset(H, vscale(dir, boat.cls.maxSpd * 1.2), [0, 1, 0]);
  solFlingTo(solNext());
  // the camera: from beside you, close in, swinging round behind you to show the Sun ahead
  BALL.intro = { t: 0, dur: 3.2, u: vnorm(vadd(side, [0, 1, 0], 0.4)), D: r * 3, U: [0, 1, 0], f: (VH / 2) / Math.tan(0.5) };
  VX.flash = 1; VX.flashCol = [255, 246, 224];
  S.on = true;
  lastView = null;
}
function solLeave() { SOL.on = false; VX.flashCol = [255, 246, 224]; }
function solIntro(I, e, cam) { camSwing(BALL.p, I, e, cam); }

// What a body's rock is worth, eaten: volume gained per volume (by its density) eaten.
function solK(b) { return b === SOL.sun ? 0.3 : b.kind === 'giant' || b.kind === 'giant2' ? SOL_K_GAS : b.name === 'MOON' ? SOL_K_MOON : SOL_K_BODY; }
// The well of a world (or the Sun), for the orbit round it.
function solWell(b) { return orbitWell(bodyAt(b), b.R, b === SOL.sun ? SUN_SKIM : SOL_SKIM, SOL_APO[0], SOL_APO[1]); }
// What you glance off: the Sun, until it opens.
function solHards() { const s = SOL.sun; return s.gone || !(s.hard > 0) ? [] : [{ c: [0, 0, 0], R: s.R, b: s }]; }
// What you'd slam into (none of it moves).
function solTargets() { return SOL.world.bodies.filter(b => !b.gone).map(b => ({ c: bodyAt(b), R: b.R, b })); }
// The next world to take: the smallest one left (or, once it opens or there's nothing else, the Sun).
function solNext() {
  const S = SOL;
  if (S.open) return S.sun;
  let best = null;
  for (const b of S.bodies) if (!b.gone && b !== S.prim && (!best || b.R < best.R)) best = b;
  return best || S.sun;
}
// Flung across to world b: along a curve to a point off to the side of it, near the top of the
// orbit you'll take round it, arriving slow, falling toward a point off its centre; it takes over
// from there. The further, the longer (a few seconds, at most).
function solFlingTo(b) {
  const S = SOL, B = BALL, c = bodyAt(b), d = vsub(c, B.p), dist = vlen(d), u = vscale(d, 1 / dist), W = solWell(b);
  let s = vsub(B.v, vscale(u, vdot(B.v, u)));
  s = vlen(s) > 1e-9 ? vnorm(s) : vperp(u);
  const dA = Math.min(SOL_APO0 * 0.92 * b.R, dist * 0.7), P1 = vadd(vadd(c, u, -dA * 0.95), s, dA * 0.3);
  const E = wellE(W, SOL_APO0), V1 = vscale(vnorm(vsub(vadd(c, s, -b.R * 0.35), P1)), Math.sqrt(Math.max(0, 2 * (E - W.phi(vlen(vsub(P1, c)))))));
  S.prim = null; S.world.prim = null; S.to = b;
  ballTransit(P1, V1, clamp(1.2 + 0.3 * Math.log2(Math.max(1, dist / b.R)), 1.6, 3.6), () => {
    S.prim = b; S.to = null; S.world.prim = W;
    ballHold(W);
  });
}

// ---- a frame ------------------------------------------------------------------------------------
function solFrame(dt) {
  updateBoat(dt);
  solUpdate(dt);
  if (boat.cls.space !== 'sol') return; // just left for the galaxy
  const c = SOL.col;
  ballCamera(dt, SOL.world, BALL_CHASE * (c ? 1 + 2.2 * smooth01(0.3, COL_EAT, c.t) : 1));
  ballRender(SOL.world);
}

function solUpdate(dt) {
  const S = SOL, B = BALL, sun = S.sun, r = boat.len / 2;
  S.t += dt;
  VX.flash = Math.max(0, VX.flash - dt * 1.2);
  for (const b of S.world.bodies) if (!b.gone) m3spin(b.rot, dt * b.spinW);
  if (S.col) { solCollapse(dt); return; }
  // the Sun lets you in once you're nearly full grown: you're flung to it (once you're clear of rock)
  if (!S.open && growthProgress() >= SUN_OPEN) { S.open = true; sun.hard = 0; }
  if (S.open && S.prim && S.prim !== sun && !B.wasIn) solFlingTo(sun);
  const lock = !!(B.intro && B.intro.t < B.intro.dur * 0.4);
  const eaten = ballFly(dt, S.world, ballInput(lock));
  // (the Sun's plasma counts for less: it's the end of the stage, not a meal)
  if (eaten > 0) for (const b of S.world.bodies) if (b.ate > 0) ballBank(b.ate, solK(b));
  for (const b of S.bodies) {
    if (b.gone) continue;
    // a world mostly eaten crumbles into you, what's left of it and all
    if (b.vol < b.vol0 * SOL_LEFT) {
      b.gone = true;
      ballGrow(voxMass(b) * solK(b), 1);
      ballSparks(bodyAt(b), 60, b.layers[0].pal.slice(2)); boat.flash = 0.4; VX.flash = Math.max(VX.flash, 0.3);
      for (let i = 0; i < 40; i++) vxBit(vscale(vrand(), Math.min(b.R, r * 4) * (0.5 + Math.random())), rpick(b.layers[0].pal.slice(2).concat(voxLayer(b, 0.5).pal.slice(3))), 0.6 + Math.random() * 0.6, Math.random() < 0.5);
    }
  }
  // the world you're on is done: on to the next
  if (S.prim && S.prim.gone) solFlingTo(solNext());
  solRocks(dt);
  solRing();
  // punching into the Sun: you collapse
  if (S.open && !sun.gone && vlen(B.p) < SUN_R * SOL_PUNCH) solCollapseStart();
}

// ---- rocks ----------------------------------------------------------------------------------------
// Swarms of rocks at your own scale, out ahead of you, drifting. They're drawn in when you pass
// close (your gravity), and eaten whole when you touch them (a pickup: they make a combo).
function solRocks(dt) {
  const S = SOL, B = BALL, r = boat.len / 2, cruise = boat.cls.maxSpd, sp = vlen(B.v), u = sp > 1e-9 ? vscale(B.v, 1 / sp) : B.F;
  // keep a few swarms ahead, across the way you're going (1 to 3 s on)
  let ahead = 0;
  const seen = new Set();
  for (const k of S.rocks) if (!seen.has(k.sw) && vdot(vsub(k.p, B.p), u) > r * 8) { seen.add(k.sw); ahead++; }
  if ((S.nextSwarm -= dt) <= 0 && ahead < 4 && S.rocks.length < 70 && !B.intro) {
    S.nextSwarm = 0.5;
    const at = solAhead(1 + Math.random() * 2);
    if (at && !S.world.bodies.some(b => !b.gone && vlen(vsub(at, bodyAt(b))) < b.R + r * 6)) {
      const c = vadd(at, vrand(), r * Math.random() * 2.5), sw = Math.random(), pal = rpick(ROCK_PALS), n = 5 + ((Math.random() * 7) | 0);
      const drift = vscale(vrand(), cruise * 0.15);
      for (let i = 0; i < n; i++) {
        const rad = r * (0.1 + Math.pow(Math.random(), 2) * 0.55);
        S.rocks.push({ p: vadd(c, vrand(), r * (1 + Math.random() * 5)), v: vadd(drift, vrand(), cruise * 0.03), rad, pal, seed: (Math.random() * 1e6) | 0, sw });
      }
    }
  }
  for (let i = S.rocks.length - 1; i >= 0; i--) {
    const k = S.rocks[i], d = vsub(B.p, k.p), dl = vlen(d);
    if (dl < r * 3.5 && !S.col) k.v = vadd(k.v, d, cruise * 2.5 * dt / (dl || 1)); // drawn in
    k.p = vadd(k.p, k.v, dt);
    if (dl < r + k.rad * 0.5 && !S.col) { // eaten
      S.rocks.splice(i, 1);
      ballGrow((4 / 3) * Math.PI * k.rad ** 3, SOL_K_ROCK, null);
      for (let j = 0; j < 10; j++) vxBit(vadd(vscale(d, -1), vrand(), k.rad), rpick(k.pal.slice(2)), 0.3 + Math.random() * 0.3, Math.random() < 0.4);
      for (let j = 0; j < 12; j++) ballChunk(vadd(k.p, vrand(), k.rad), vadd(vadd(vscale(B.v, 0.3 + Math.random() * 0.5), vrand(), sp * 0.25), k.v), rpick(k.pal.slice(1)), k.rad * (0.1 + Math.random() * 0.3), 1.5 + Math.random() * 2.5, false);
      continue;
    }
    if (dl > r * 95 || k.rad < r * 0.03 || (vdot(vsub(k.p, B.p), u) < -r * 20)) S.rocks.splice(i, 1);
  }
}

// Where you'll be tau s from now: along the transit, or the line ahead (null past its end).
function solAhead(tau) {
  const B = BALL;
  if (B.tr) return B.tr.t + tau <= B.tr.T ? transitAt(B.tr, B.tr.t + tau)[0] : null;
  const P = B.path;
  if (!P) return null;
  const k = Math.round(tau * 30);
  return k < P.pts.length ? P.pts[k] : null;
}

// The ring's grains: you sweep them up as you pass through.
function solRingPos(R, i, out) {
  const G = R.B, e1 = vperp(R.nrm), e2 = vcross(R.nrm, e1), rr = R.rIn + (R.rOut - R.rIn) * Math.sqrt(hash01(i, 1, 7880));
  const a = hash01(i, 2, 7881) * Math.PI * 2 + SOL.t * 0.05 * Math.pow(R.rIn / rr, 1.5), ca = Math.cos(a), sa = Math.sin(a);
  out[0] = G.x + (e1[0] * ca + e2[0] * sa) * rr; out[1] = G.y + (e1[1] * ca + e2[1] * sa) * rr; out[2] = G.z + (e1[2] * ca + e2[2] * sa) * rr;
  return out;
}
function solRing() {
  const R = SOL.ring;
  if (!R || R.B.gone) return;
  const B = BALL, r = boat.len / 2, q = [0, 0, 0], gr = R.rOut * 0.012;
  if (vlen(vsub(B.p, bodyAt(R.B))) > R.rOut + r) return;
  let n = 0;
  for (let i = 0; i < R.n; i++) {
    if (R.gone[i]) continue;
    solRingPos(R, i, q);
    if (vlen(vsub(q, B.p)) < r + gr) { R.gone[i] = 1; n++; if (Math.random() < 0.3) vxBit(vsub(q, B.p), rpick(['#e0f0fa', '#b8d8ee', '#c8a888']), 0.4, false); }
  }
  if (n) ballGrow(n * (4 / 3) * Math.PI * gr ** 3 * 40, 1);
}

// ---- the collapse ---------------------------------------------------------------------------------
// Deep in the Sun, too heavy to hold up: you fall in on yourself. White-hot, shrinking, then
// black: a black hole, its horizon rimmed with light, bending the fire round it. The Sun falls
// into it from within, hollowed out in a sphere racing outward, its plasma spiralling down into
// a disk; then a flash, and you're out among the stars.
function solCollapseStart() {
  SOL.col = { t: 0, L0: boat.lenTarget, nrm: vnorm(vadd(BALL.U, BALL.F, -0.3)) }; // (the disk seen from a little above)
  VX.flash = 0.6; VX.flashCol = [255, 246, 224];
  boat.flash = 1;
}
function solCollapse(dt) {
  const S = SOL, c = S.col, B = BALL, St = STAGES[boat.stage], r = boat.len / 2, sun = S.sun;
  c.t += dt;
  B.path = null;
  B.v = vscale(B.v, Math.exp(-dt * 2.5));
  ballChunks(dt, S.world);
  vxParticles(dt);
  B.p = vlerp(B.p, [0, 0, 0], 1 - Math.exp(-dt * 1.4 * smooth01(0, 0.6, c.t))); // (down to its heart)
  B.heat = 1;
  boat.lenTarget = Math.max(boat.lenTarget, c.L0 + (St.maxLen - c.L0) * smooth01(0, COL_EAT, c.t));
  B.hole = smooth01(COL_HOLE - 0.3, COL_HOLE + 0.2, c.t);
  B.scale = 1 - 0.55 * smooth01(0, COL_HOLE, c.t);
  if (c.t > COL_HOLE && !sun.gone) {
    const e = smooth01(COL_HOLE, COL_EAT, c.t), R = r * 1.5 + SUN_R * 2.1 * e * e;
    voxCarve(sun, B.p, B.p, R);
    for (let i = 0; i < 10; i++) vxBit(vscale(vrand(), R * (0.6 + Math.random() * 0.5)), rpick(SP.photo.concat(SP.conv)), 0.5 + Math.random() * 0.5, Math.random() < 0.5);
    for (const b of S.bodies) if (!b.gone && vlen(vsub(bodyAt(b), B.p)) < R) { b.gone = true; }
    if (c.t >= COL_EAT) { sun.gone = true; VX.flash = 1; boat.flash = 1; }
  }
  if (c.t >= COL_END && boat.stage < STAGES.length - 1) evolve();
}

// ---- drawing --------------------------------------------------------------------------------------
function solDrawBack() {
  const sun = SOL.sun;
  if (!sun.gone) vxCorona([0, 0, 0], SUN_R, SUN_CORONA, 1.2);
}
function solDrawMid() {
  const S = SOL, Lp = [0, 0, 0];
  for (const k of S.rocks) vxRock(k.p, k.rad, Lp, k.pal, k.seed);
  const R = S.ring;
  if (R && !R.B.gone) {
    const q = [0, 0, 0], cols = ['#c8a888', '#e0d0b8', '#b8d8ee', '#8a7a6a'].map(c => pk(c));
    for (let i = 0; i < R.n; i++) {
      if (R.gone[i]) continue;
      const p = vproj(solRingPos(R, i, q));
      if (p) vxPx(p[0], p[1], p[2], cols[i & 3], false);
    }
  }
  // the black hole's disk, forming as the Sun pours in (bent by the hole after: ball.js)
  const c = S.col;
  if (c && BALL.hole > 0) holeDisk(BALL.p, boat.len / 2 * 0.4, c.nrm, boat.len * (1 + 4 * smooth01(COL_HOLE, COL_EAT, c.t)), 900, S.t, 1);
}
// A marker to the world you're on, or being flung to (or, at the last, the Sun), when it's out of view.
function solDrawOver() {
  const S = SOL, B = BALL;
  if (B.intro || S.col) return;
  const best = S.to || S.prim;
  S.target = best;
  if (best) ballPointTo(bodyAt(best), best.R, best === S.sun ? '#ffd060' : '#7fb8ff', best === S.sun ? '#fff6d0' : '#e8f4ff', best.name);
}
