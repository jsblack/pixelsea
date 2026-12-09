'use strict';
// ---------------------------------------------------------------------------
// The star system (form 9), realm 'sol': a comet on rails, seen whole.
//
// The planet's end (wreck.js) leaves you a tiny white-hot cometoid where the
// earth was, and the view pulls straight back from you, out and out, to the
// edge of the star system, and stays there: one fixed view of all of it. The
// Sun in the middle, the worlds going round it on their orbits (faint dotted
// rings), the earth's remains smeared along its own, and behind it all, faint
// and vast, the spiral arms of the galaxy (the next form's meal).
// You zip round it on rails: a dotted way laid out ahead, slung round the Sun
// or a world for a gravity assist (each one leaves you faster) and on into the
// next world, straight through it: a hole punched in, a plume out the far
// side, and you that much bigger. At first you're a speck and they're walls;
// once you're a fair share of a world's size a punch or two shatters it, and
// it falls into you. Moons go first, then the small worlds, then the giants.
// Speed up or slow down along the way (W/S); A/D pick the next target, to the
// left or right of the one you're bound for (the autopilot picks otherwise).
// Two tails stream away from the Sun, longer the nearer you are.
// Once you're nearly full grown (or there's nothing else), the Sun's the
// target: you punch into it and collapse into a black hole, which eats it
// from within. On to the galaxy (hole.js).
// ---------------------------------------------------------------------------

const SOL = {
  on: false, t: 0, sun: null, bodies: [], planets: [], rocks: [], ring: null, open: false, col: null, intro: null,
  leg: null, cruise: 0, rate: 1, tgt: null, want: null, aimWas: 0, inside: new Map(), shards: [], trail: [],
  dust: null, wreck: [], shake: 0, stop: 0, bg: null, label: null, punches: 0, assists: 0, earth: null, view: null,
};
const SUN_R = 17500;                                    // the Sun's radius (km): a storybook sun, everything in reach of the view
// the view, fixed: looking down at the Sun from this high (rad) and this way round, this far
// out (Sun radii), the Sun this many px across (its radius), and aimed this far (Sun radii) your
// side of the Sun, so it sits a little above the middle
const SOL_VIEW = { elev: 0.44, az: -1.95, dist: 44, px: 19, lift: 1.4 };
const SOL_INTRO = 5;                                    // the pull back out to the view (s)
const SOL_YEAR = 26;                                    // a world 2 Sun radii out goes round in this long (s); further out, longer (Kepler)
const SOL_V0 = 2.4, SOL_VMAX = 7.5;                      // your cruising speed (Sun radii/s), at first and at most
const SOL_ASSIST = { sun: 0.09, giant: 0.07, body: 0.04 }; // a gravity assist speeds you up by this share
const SOL_SWING = { sun: 1.3, body: 1.8 };              // swung round at this many of its radii from its middle...
const SOL_PERI = { sun: 1.4, body: 0.7 };               // ...faster by up to this share, nearest it
const SOL_ROCK = 0.35;                                  // in a world, you go at this share of your speed
const SOL_GAIN = 0.12, SOL_GAIN_CAP = 6;                // a punch: you grow by this share of yourself, times (its radius over yours, up to the cap)^0.6, times how much of its width you went through
const SOL_DMG = 1.4;                                    // ...and it's worn by this, times (your radius over its)², times your way through it (its radii): at 1 it shatters
const SOL_SHATTER = 0.04;                               // shattered, what's left of it falls into you: this share of its volume
const SOL_CRATER = 1.6;                                 // the hole you punch is this many of your radii across
const SOL_SEEN = 20;                                    // a world punched is passed over for a while (its memory fades over this long, s)
const SOL_K_ROCK = 0.8;                                 // a belt rock eaten: volume gained per volume
const SUN_OPEN = 0.95;                                  // grown this far (or with nothing else left), the Sun's the target
const COL_HOLE = 1.1, COL_EAT = 3.6, COL_END = 4.6;     // the collapse: the hole forms, the Sun is eaten, on to the galaxy
const SOL_DS = 0.06;                                    // the way is laid out in steps this long (Sun radii)
const SOL_AHEAD = 2.4;                                  // the dotted way shows this far ahead (s)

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
  desert: [L_(1, 'rust', 0, 1), L_(0.86, 'mantle', 0.18, 1.3), L_(0.6, 'magma', 0.42, 1.6), L_(0.3, 'core', 0.65, 2.2)],
  lava: [L_(1, 'basalt', 0.05, 1), L_(0.9, 'magma', 0.55, 1.4), L_(0.5, 'core', 0.75, 2)],
  giant: [L_(1, 'band', 0.02, 0.25), L_(0.75, 'deep', 0.15, 0.4), L_(0.45, 'metal', 0.5, 0.9), L_(0.15, 'core', 0.45, 2)],
  giant2: [L_(1, 'blue', 0.02, 0.25), L_(0.75, 'sea', 0.12, 0.4), L_(0.45, 'violet', 0.5, 0.9), L_(0.15, 'core', 0.45, 2)],
  sun: [L_(1, 'photo', 0.75, 1), L_(0.7, 'conv', 0.85, 1), L_(0.4, 'rad', 0.95, 1), L_(0.18, 'heart', 1.1, 1)],
};
// the worlds: kind, its name, its radius and orbit (Sun radii; a moon's orbit in its world's
// radii, and how long it takes, s), where it starts round (rad), the orbit's tilt, voxel detail
const SOL_WORLDS = [
  { kind: 'lava', name: 'LAVA WORLD', R: 0.15, a: 1.95, th: 2.3, inc: 0.05, N: 32 },
  { kind: 'moon', name: 'ROCK WORLD', R: 0.12, a: 2.8, th: 4.6, inc: -0.07, N: 24 },
  { kind: 'desert', name: 'RED WORLD', R: 0.19, a: 4.6, th: 0.5, inc: 0.04, N: 32 },
  {
    kind: 'giant', name: 'GAS GIANT', R: 0.55, a: 7.1, th: 2.7, inc: -0.03, N: 48, ring: true,
    moons: [{ kind: 'ice', name: 'ICE MOON', R: 0.08, a: 2.7, T: 9, th: 1, N: 24 }, { kind: 'lava', name: 'FIRE MOON', R: 0.07, a: 3.5, T: 14, th: 4, N: 24 }],
  },
  { kind: 'giant2', name: 'ICE GIANT', R: 0.38, a: 8.6, th: 5.4, inc: 0.06, N: 48, moons: [{ kind: 'moon', name: 'GREY MOON', R: 0.075, a: 2.6, T: 10, th: 2, N: 24 }] },
  { kind: 'ice', name: 'ICE DWARF', R: 0.13, a: 10.2, th: 1.2, inc: 0.12, N: 24 },
];
const SOL_EARTH = { a: 3.6, th: 3.55, inc: 0 };          // where the earth went round (you start where it was)
const ROCK_PALS = ['grey', 'brown', 'ice', 'rust'].map(k => SP[k].map(c => pk(c)));
const PK = a => a.map(c => pk(c));
const EARTH_COLS = PK(['#2a5a2a', '#3e7a34', '#1a3470', '#3060aa', '#94704c', '#e8f0fa', '#ff9838', '#d44812']);
const ICE_COLS = PK(['#ffffff', '#e0f0fa', '#b8d8ee', '#8ab0d0']), STEAM_COLS = PK(['#ffffff', '#eef2f6', '#d0d8e0', '#aab4c0']);

// ---- the worlds' faces --------------------------------------------------------------------------
function solTex(kind, seed) {
  const P = k => SP[k].map(c => pk(c)), pick = (pal, v) => pal[clamp(Math.floor(v * pal.length), 0, pal.length - 1)];
  const cr = craterList(ihash(seed, 5, 7840), 60, 0.03, 0.18);
  switch (kind) {
    case 'moon': { const g = P('grey'); return bakeTex(n => pick(g, 0.55 - smooth01(0.5, 0.6, sphNoise(n, 1.6, seed)) * 0.2 + craterAt(n, cr) * 0.16 + (sphNoise(n, 8, seed + 1) - 0.5) * 0.15)); }
    case 'ice': { const g = P('ice'), crack = pk('#a87a5a'); return bakeTex(n => Math.abs(sphNoise(n, 5, seed + 1) - 0.5) < 0.018 ? crack : pick(g, 0.45 + sphNoise(n, 2, seed) * 0.55)); }
    case 'desert': {
      const g = P('rust'), cap = pk('#f4f0ec');
      return bakeTex((n, lat) => Math.abs(lat) > 1.2 + (sphNoise(n, 4, seed + 2) - 0.5) * 0.3 ? cap : pick(g, 0.62 - smooth01(0.52, 0.62, sphNoise(n, 1.8, seed)) * 0.3 + craterAt(n, cr) * 0.12 + (sphNoise(n, 7, seed + 1) - 0.5) * 0.18));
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
  const g = (texAt(B.tex, nx, ny, nz) & 255) / 255 + (vnoise(nx * 61 + nz * 23 + T * 0.7, ny * 61 - nz * 17, 7871) - 0.5) * 0.7;
  const k = Math.pow(Math.max(0, mu), 0.45) * 5.6 + (g - 0.5) * 2.4 + 1 + (bayer(i, j) - 0.5) * 0.9;
  return SUN_FACE[k < 0 ? 0 : k > 7 ? 7 : k | 0];
}
const SUN_CORONA = ['#fff2c0', '#ffd060', '#ffa838', '#f47a22', '#c8401a', '#6a1c0a', '#3a0e08'].map(c => pk(c));

// ---- where things are ---------------------------------------------------------------------------
// An orbit: a (km) out from its middle (the Sun, or its world), th round at time 0, w rad/s,
// tilted inc. Where a body is at time t (the Sun: the middle).
function solOrbit(a, th, w, inc, P) { return { a, th, w, si: Math.sin(inc), ci: Math.cos(inc), P }; }
function solPosAt(b, t) {
  const o = b && b.orb;
  if (!o) return [0, 0, 0];
  const th = o.th + o.w * t, ca = Math.cos(th) * o.a, sa = Math.sin(th) * o.a;
  const c = o.P ? solPosAt(o.P, t) : null;
  return c ? [c[0] + ca, c[1] + sa * o.si, c[2] + sa * o.ci] : [ca, sa * o.si, sa * o.ci];
}
function solYear(a) { return SOL_YEAR * Math.pow(a / 2, 1.5); } // (a in Sun radii)
function solR() { return boat.len / 2; }
function solRT() { return boat.lenTarget / 2; }

// ---- entering and leaving ----------------------------------------------------------------------
function solEnter() {
  const S = SOL;
  let idx = 2;
  const mk = (w, P) => {
    const B = voxBody({ id: w.kind + idx, idx: idx++, R: w.R * SUN_R, N: w.N, layers: SOL_LAYERS[w.kind], surf: texSurf, tex: solTex(w.kind, 7850 + idx * 13) });
    B.orb = P ? solOrbit(w.a * P.R, w.th, (Math.PI * 2) / w.T, 0.25, P) : solOrbit(w.a * SUN_R, w.th, (Math.PI * 2) / solYear(w.a), w.inc, null);
    B.name = w.name; B.kind = w.kind; B.spinW = 0.25 + hash01(idx, 1, 7860) * 0.3; B.dmg = 0; B.hits = 0; B.seen = 0; B.moon = !!P; B.fade = 1;
    m3turn(B.rot, 1, 0, 0, hash01(idx, 2, 7861) * 0.6 - 0.3);
    return B;
  };
  S.planets = []; S.bodies = [];
  for (const w of SOL_WORLDS) {
    const B = mk(w, null);
    S.planets.push(B); S.bodies.push(B);
    for (const m of w.moons || []) S.bodies.push(mk(m, B));
  }
  S.sun = voxBody({ id: 'sun', idx: 1, R: SUN_R, N: 64, layers: SOL_LAYERS.sun, surf: sunSurf, tex: solTex('sun', 7870) });
  S.sun.name = 'THE SUN'; S.sun.spinW = 0.02; S.sun.dmg = 0; S.sun.hits = 0; S.sun.seen = 0;
  const G = S.planets.find(b => b.kind === 'giant');
  S.ring = G ? { B: G, n: 1400, rIn: G.R * 1.4, rOut: G.R * 2.2, nrm: vnorm([0.15, 1, 0.3]), gone: new Uint8Array(1400) } : null;
  // the asteroid belt: rocks between the red world and the giants
  S.rocks = [];
  const Rr = rng(7890);
  for (let i = 0; i < 80; i++) {
    const a = 5.5 + Rr() * 0.7;
    S.rocks.push({ orb: solOrbit(a * SUN_R, Rr() * Math.PI * 2, (Math.PI * 2) / solYear(a), (Rr() - 0.5) * 0.06, null), rad: SUN_R * (0.01 + Rr() ** 2 * 0.025), pal: ROCK_PALS[(Rr() * 4) | 0], seed: (Rr() * 1e6) | 0, gone: false });
  }
  S.earth = { orb: solOrbit(SOL_EARTH.a * SUN_R, SOL_EARTH.th, (Math.PI * 2) / solYear(SOL_EARTH.a), SOL_EARTH.inc, null) };
  Object.assign(S, { t: 0, open: false, col: null, leg: null, cruise: SOL_V0, rate: 1, tgt: null, want: null, aimWas: 0, shards: [], trail: [], shake: 0, stop: 0, label: null, punches: 0, assists: 0, wreck: [] });
  S.inside = new Map();
  // the earth's remains, smeared along its orbit as you watch
  const D = [];
  for (let i = 0; i < 700; i++) D.push({ d: (Rr() - 0.5) * 2, k: Rr() ** 2, rr: (Rr() - 0.5) * 0.25, y: (Rr() - 0.5) * 0.05, c: EARTH_COLS[(Rr() * EARTH_COLS.length) | 0] });
  S.dust = D;
  // you: where the earth was, going round the way it went
  const p0 = solPosAt(S.earth, 0), p1 = solPosAt(S.earth, 0.05);
  ballReset(p0, vnorm(vsub(p1, p0)), [0, 1, 0]);
  BALL.heat = 1;
  // what's left of it, all round you, flying apart
  const r = solR();
  for (let i = 0; i < 420; i++) { const d = vrand(); vxPart(vadd(p0, d, r * (1.2 + Math.random() * 5)), vadd(vscale(d, r * (0.4 + Math.random() * 2.2)), vrand(), r * 0.3), rpick(EARTH_COLS), 2.5 + Math.random() * 3, Math.random() < 0.3); }
  for (let i = 0; i < 26; i++) { const d = vrand(); S.wreck.push({ p: vadd(p0, d, r * (1.5 + Math.random() * 4)), v: vadd(vscale(d, r * (0.3 + Math.random() * 1.2)), vrand(), r * 0.2), s: r * (0.15 + Math.random() ** 2 * 0.6), pal: rpick([ROCK_PALS[0], ROCK_PALS[1], ROCK_PALS[3]]), seed: (Math.random() * 1e6) | 0 }); }
  solViewSet();
  S.intro = { t: 0, dur: SOL_INTRO };
  S.bg = null;
  solPlan(null);
  VX.flash = 1; VX.flashCol = [255, 246, 224];
  S.on = true;
  S.world = null;
  lastView = null;
}
function solLeave() { SOL.on = false; VX.flashCol = [255, 246, 224]; }

// The view: where it looks from (unit, from the Sun), at, how far, and its focal length.
function solViewSet() {
  const V = SOL_VIEW, ce = Math.cos(V.elev), dir = [ce * Math.cos(V.az), Math.sin(V.elev), ce * Math.sin(V.az)];
  const hz = vnorm([dir[0], 0, dir[2]]);
  SOL.view = { dir, at: vscale(hz, V.lift * SUN_R), D: V.dist * SUN_R, f: V.px * V.dist };
}
// The camera: fixed, where it'll stay; but at the start it zooms out from right on you to the
// whole system. Only the lens changes (nothing swings past, and the sky stays put), and you're
// kept in view, sliding from the middle out to where you are in the system.
function solIntroS() { const I = SOL.intro, e = I ? clamp(I.t / I.dur, 0, 1) : 1; return e * e * e * (e * (e * 6 - 15) + 10); }
function solCamPos() { const V = SOL.view; return vadd(V.at, V.dir, V.D); }
function solZoom() { // (times the view's focal length: you start as big as at the end of the last form)
  if (!SOL.intro) return 1;
  const z0 = Math.max(1, vlen(vsub(BALL.p, solCamPos())) / (solR() * 26));
  return Math.pow(z0, 1 - solIntroS());
}
function solCam(dt) {
  const S = SOL, V = S.view, z = solZoom();
  vcamSet(solCamPos(), vscale(V.dir, -1), [0, 1, 0], V.f * z, V.D * 0.002);
  if (S.intro) {
    const q = vproj(BALL.p), g = smooth01(0.3, 0.92, solIntroS());
    if (q) { VCAM.cx += (g / z - 1) * (q[0] - VCAM.cx); VCAM.cy += (g / z - 1) * (q[1] - VCAM.cy); }
  }
  if (S.shake > 0.05) { VCAM.cx += (Math.random() - 0.5) * S.shake; VCAM.cy += (Math.random() - 0.5) * S.shake; }
}

// ---- a frame ------------------------------------------------------------------------------------
function solFrame(dt) {
  updateBoat(dt);
  solUpdate(dt);
  if (boat.cls.space !== 'sol') return; // just left for the galaxy
  solCam(dt);
  solRender();
}

function solUpdate(dt) {
  const S = SOL, B = BALL;
  // (a punch stops the clock for a blink)
  const ds = S.stop > 0 ? dt * 0.12 : dt;
  S.stop -= dt;
  S.t += ds;
  S.shake *= Math.exp(-dt * 7);
  VX.flash = Math.max(0, VX.flash - dt * 1.1);
  if (S.intro && (S.intro.t += dt) >= S.intro.dur) S.intro = null;
  for (const b of S.bodies) { const p = solPosAt(b, S.t); b.x = p[0]; b.y = p[1]; b.z = p[2]; if (!b.gone) m3spin(b.rot, ds * b.spinW); b.seen *= Math.exp(-ds / SOL_SEEN); }
  m3spin(S.sun.rot, ds * S.sun.spinW);
  m3spin(B.spin, ds * 2.2);
  vxParticles(ds);
  solShards(ds);
  solWreck(ds);
  if (S.col) { solCollapse(ds); return; }
  // the Sun's the target once you're nearly full grown (or there's nothing else left)
  if (!S.open && (growthProgress() >= SUN_OPEN || S.bodies.every(b => b.gone))) {
    S.open = true; S.want = S.sun;
    S.label = { b: S.sun, t: 0 };
  }
  const lock = !!(S.intro && S.intro.t < S.intro.dur * 0.5), ctl = ballInput(lock);
  S.rate += (1 + 0.6 * ctl.thr * speedMult() - S.rate) * (1 - Math.exp(-dt * 3)); // (Full Steam: W and S do more)
  // A/D: the next target, to the left or right on screen of the one you're bound for
  const aim = Math.sign(ctl.aim);
  if (aim && aim !== S.aimWas && !S.open && S.tgt) { const n = solNeighbour(S.tgt, aim); if (n) { S.want = n; S.label = { b: n, t: 0 }; } }
  S.aimWas = aim;
  if (S.want && !solInAny()) { const w = S.want; S.want = null; solPlan(w); }
  solMove(ds);
  if (S.label && (S.label.t += dt) > 1.6) S.label = null;
  B.heat = 1;
}
function solInAny() { for (const v of SOL.inside.values()) if (v) return true; return false; }

// ---- the way: laid out ahead, round what it swings by, into what it punches through --------------
// A leg of it is a run of points, each tied to the motion of up to two bodies (anch: the body and
// when it was planned to be where the point was laid out against it): as a world moves on, the
// part of the way laid out against it moves with it, so you always meet it where you meant to,
// however fast you go. Each point has a speed (times your cruise): faster swinging close by
// something, slow in rock.
function solLegBuild(P0, u0, T, X, aim, coarse, force, t0 = SOL.t) {
  const S = SOL, v = S.cruise * SUN_R, r = solRT(), ds = SOL_DS * SUN_R * (coarse ? 4 : 1), sun = S.sun;
  const anch = [{ b: null, tau: t0 }];
  let Xp = null, tX = t0, q = 0, iX = 0;
  if (X) {
    Xp = solPosAt(X, t0);
    for (let k = 0; k < 3; k++) { tX = t0 + vlen(vsub(Xp, P0)) / v * 0.85; Xp = solPosAt(X, tX); }
    q = (X === sun ? SUN_R * SOL_SWING.sun : X.R * SOL_SWING.body) + r * 2;
    iX = anch.length; anch.push({ b: X === sun ? null : X, tau: tX });
  }
  const base = X ? Xp : P0, tb = X ? tX + Math.PI * q / v * 0.5 : t0;
  let Tp = solPosAt(T, tb), tT = tb;
  for (let k = 0; k < 3; k++) { tT = tb + vlen(vsub(Tp, base)) / v; Tp = solPosAt(T, tT); }
  const iT = anch.length; anch.push({ b: T === sun ? null : T, tau: tT });
  // the swing: round X, from the way in to the way out (a turn of dl about nrm)
  let E = null, Q = null, dIn = null, dOut = null, nrm = null, dl = 0;
  if (X) {
    dIn = vnorm(vsub(Xp, P0)); dOut = vnorm(vsub(Tp, Xp));
    const c = vcross(dIn, dOut), sn = vlen(c);
    dl = Math.atan2(sn, vdot(dIn, dOut));
    if (dl > 2.85 && !force) return null; // (too tight a turn)
    nrm = sn > 1e-4 ? vscale(c, 1 / sn) : vnorm(vsub([0, 1, 0], vscale(dIn, dIn[1])));
    E = vsub(Xp, vscale(vcross(nrm, dIn), q)); Q = vsub(Xp, vscale(vcross(nrm, dOut), q));
  }
  // where it goes in, how far through it and out the far side
  const from = X ? Q : P0, dHit = vnorm(vsub(Tp, from));
  let H, Z1, Z2;
  if (T === sun) { H = vsub(Tp, vscale(dHit, SUN_R)); Z1 = Tp; Z2 = Tp; }
  else {
    const side = vnorm(vcross(dHit, [0, 1, 0])), up2 = vcross(side, dHit), off = vadd(vscale(side, aim[0] * T.R), up2, aim[1] * T.R);
    const h = Math.sqrt(Math.max(0, T.R * T.R - vdot(off, off)));
    H = vadd(vadd(Tp, off), dHit, -h); Z1 = vadd(vadd(Tp, off), dHit, h); Z2 = vadd(Z1, dHit, T.R * 1.5 + SUN_R * 0.7);
  }
  // how far the start turns you (a loop to get round is no way to go)
  const first = X ? E : H, turn0 = Math.acos(clamp(vdot(u0, vnorm(vsub(first, P0))), -1, 1));
  if (!force && (turn0 > 2.0 || (turn0 > 1.3 && vlen(vsub(first, P0)) < SUN_R * 2))) return null;
  const pts = [], push = (p, ia, ib, w, vk) => pts.push({ p, ia, ib, w, vk });
  const herm = (A, MA, Bp, MB, ia, ib) => {
    const n = Math.max(3, Math.ceil(vlen(vsub(Bp, A)) * 1.2 / ds));
    for (let k = 0; k < n; k++) {
      const s = k / n, s2 = s * s, s3 = s2 * s, a = 2 * s3 - 3 * s2 + 1, b = s3 - 2 * s2 + s, c = -2 * s3 + 3 * s2, d = s3 - s2;
      push([A[0] * a + MA[0] * b + Bp[0] * c + MB[0] * d, A[1] * a + MA[1] * b + Bp[1] * c + MB[1] * d, A[2] * a + MA[2] * b + Bp[2] * c + MB[2] * d], ia, ib, s2 * (3 - 2 * s), 1);
    }
  };
  const line = (A, Bp, ia, vk) => { const n = Math.max(1, Math.ceil(vlen(vsub(Bp, A)) / ds)); for (let k = 0; k < n; k++) push(vlerp(A, Bp, k / n), ia, ia, 0, vk); };
  let periI = -1;
  if (X) {
    const k1 = vlen(vsub(E, P0)), k3 = vlen(vsub(H, Q));
    herm(P0, vscale(u0, k1), E, vscale(dIn, k1), 0, iX);
    const na = Math.max(2, Math.ceil(dl * q / ds)), i0 = pts.length;
    for (let k = 0; k < na; k++) { const d = vrot(dIn, nrm, dl * k / na); push(vsub(Xp, vscale(vcross(nrm, d), q)), iX, iX, 0, 1); }
    periI = i0 + (na >> 1);
    herm(Q, vscale(dOut, k3), H, vscale(dHit, k3), iX, iT);
  } else {
    const k1 = vlen(vsub(H, P0));
    herm(P0, vscale(u0, k1), H, vscale(dHit, k1), 0, iT);
  }
  const hitI = pts.length;
  if (T === sun) { line(H, Z1, iT, 0.5); push(Z1, iT, iT, 0, 0.5); }
  else { line(H, Z1, iT, SOL_ROCK); line(Z1, Z2, iT, 1); push(Z2, iT, iT, 0, 1); }
  const outI = T === sun ? pts.length - 1 : hitI + Math.max(1, Math.ceil(vlen(vsub(Z1, H)) / ds));
  // faster swinging close round X; and never through the Sun, unless it's the target
  const n = pts.length, L = new Float64Array(n);
  let time = 0;
  for (let i = 0; i < n; i++) {
    const P = pts[i];
    if (X && i < hitI) { const d = vlen(vsub(P.p, Xp)); P.vk += (X === sun ? SOL_PERI.sun : SOL_PERI.body) * Math.pow(clamp(q / d, 0, 1), 3); }
    if (T !== sun && i < hitI && vlen(P.p) < SUN_R * 1.12 && !force) return null;
    if (i) { L[i] = L[i - 1] + vlen(vsub(P.p, pts[i - 1].p)); time += (L[i] - L[i - 1]) / (v * P.vk); }
  }
  return { pts, L, len: L[n - 1], anch, T, X, Xp, q, hitL: L[hitI], outL: L[outI], periL: periI >= 0 ? L[periI] : -1, boosted: false, time, l: 0, i: 0, d: anch.map(() => [0, 0, 0]) };
}
// Headed out, away from everything: coast on out, slow, and fall back in, as a comet does at the
// far end of its orbit; then on as usual.
function solLegTurn(P0, u0, T, X, aim, coarse) {
  const S = SOL, v = S.cruise * SUN_R, ds = SOL_DS * SUN_R * (coarse ? 4 : 1);
  const to = vnorm(vsub(solPosAt(X || T, S.t), P0));
  let s = vsub(to, vscale(u0, vdot(to, u0)));
  if (vlen(s) < 0.2) s = vcross([0, 1, 0], u0); // (right behind you: round the way the worlds go)
  if (vlen(s) < 1e-6) s = vperp(u0);
  s = vnorm(s);
  const A = SUN_R * 1.4, W = vadd(vadd(P0, u0, A), s, A * 0.9), uW = vnorm(vsub(s, vscale(u0, 0.5))), k = vlen(vsub(W, P0)) * 1.3;
  const n = Math.max(3, Math.ceil(k / ds)), hp = [];
  for (let i = 0; i < n; i++) {
    const t = i / n, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, d = t3 - t2;
    hp.push({ p: [0, 1, 2].map(j => P0[j] * a + u0[j] * k * b + W[j] * c + uW[j] * k * d), ia: 0, ib: 0, w: 0, vk: 1 - 0.35 * Math.sin(Math.PI * t) });
  }
  let Lh = 0, th = 0;
  for (let i = 1; i <= n; i++) { const dl = vlen(vsub(i < n ? hp[i].p : W, hp[i - 1].p)); Lh += dl; th += dl / (v * hp[i - 1].vk); }
  const leg = solLegBuild(W, uW, T, X, aim, coarse, false, S.t + th);
  if (!leg) return null;
  const pts = hp.concat(leg.pts), L = new Float64Array(pts.length);
  for (let i = 1; i < pts.length; i++) L[i] = L[i - 1] + vlen(vsub(pts[i].p, pts[i - 1].p));
  return Object.assign(leg, { pts, L, len: L[pts.length - 1], hitL: leg.hitL + Lh, outL: leg.outL + Lh, periL: leg.periL >= 0 ? leg.periL + Lh : -1, time: leg.time + th, turn: true });
}
// Where the way is, l along it (with the bodies it's tied to where they are now).
function solLegAt(leg, l) {
  const pts = leg.pts, L = leg.L, n = pts.length;
  let i = clamp(leg.i, 0, n - 2);
  while (i < n - 2 && L[i + 1] < l) i++;
  while (i > 0 && L[i] > l) i--;
  const P = pts[i], Q = pts[i + 1], f = clamp((l - L[i]) / Math.max(1e-9, L[i + 1] - L[i]), 0, 1);
  const da = leg.d[P.ia], db = leg.d[P.ib], ea = leg.d[Q.ia], eb = leg.d[Q.ib], w0 = P.w, w1 = Q.w;
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const d0 = da[k] * (1 - w0) + db[k] * w0, d1 = ea[k] * (1 - w1) + eb[k] * w1;
    out[k] = P.p[k] + (Q.p[k] - P.p[k]) * f + d0 + (d1 - d0) * f;
  }
  return { p: out, i, vk: P.vk + (Q.vk - P.vk) * f };
}
// How far each body the way is tied to has moved on since it was planned.
function solLegAnchors(leg) {
  for (let k = 0; k < leg.anch.length; k++) {
    const A = leg.anch[k];
    leg.d[k] = A.b ? vsub(solPosAt(A.b, SOL.t), solPosAt(A.b, A.tau)) : [0, 0, 0];
  }
}
// Your way now.
function solHeading() {
  const S = SOL, leg = S.leg;
  if (leg) {
    solLegAnchors(leg);
    const a = solLegAt(leg, leg.l).p, b = solLegAt(leg, Math.min(leg.len, leg.l + SUN_R * 0.05)).p, d = vsub(b, a);
    if (vlen(d) > 1e-6) return vnorm(d);
  }
  return vlen(BALL.v) > 1e-9 ? vnorm(BALL.v) : BALL.F;
}

// What a punch through b is worth now (in doublings), for picking the next.
function solGainOf(b) {
  if (b === SOL.sun) return 1;
  const r = solRT(), rel = Math.min(b.R / r, SOL_GAIN_CAP);
  let g = Math.log2(1 + SOL_GAIN * Math.pow(rel, 0.6) * 0.8) / 3;
  b.shatters = b.dmg + SOL_DMG * (r / b.R) ** 2 * 1.6 >= 1;
  if (b.shatters) g += Math.log2(1 + SOL_SHATTER * (b.R / r) ** 3) / 3; // (and it'll shatter into you)
  return g;
}
// The next leg: to T (or the best target), swung round whatever gets you there best. Swinging
// round something is worth a little for its own sake (it speeds you up); turning back on
// yourself is not done.
const SOL_BONUS = X => !X ? 0 : X === SOL.sun ? 0.5 : X.kind === 'giant' || X.kind === 'giant2' ? 0.35 : 0.15;
function solPlan(T0) {
  const S = SOL, B = BALL, u0 = solHeading(), P0 = B.p.slice();
  const Ts = T0 ? [T0] : S.open ? [S.sun] : S.bodies.filter(b => !b.gone);
  if (!Ts.length) { S.leg = null; return; }
  const Xs = [null, S.sun, ...S.planets.filter(b => !b.gone)];
  const build = (T, X, aim, coarse, turn) => turn ? solLegTurn(P0, u0, T, X, aim, coarse) : solLegBuild(P0, u0, T, X, aim, coarse);
  let best = null;
  for (const turn of [false, true]) { // (and if there's no way on ahead, turn back)
    for (const T of Ts) {
      const g = solGainOf(T);
      for (const X of Xs) {
        if (X === T || (X && T.moon && T.orb.P === X)) continue;
        const aim = T === S.sun ? [0, 0] : [(Math.random() - 0.5) * 1.0, (Math.random() - 0.5) * 0.5];
        const leg = build(T, X, aim, true, turn);
        if (!leg) continue;
        let val = g * (1 + SOL_BONUS(X)) / (leg.time + 1.2);
        if (!T.shatters) val /= 1 + 0.9 * T.seen; // (on round the system, rather than back at the same one, unless it'll finish it)
        val *= 0.9 + Math.random() * 0.2;
        if (!best || val > best.val) best = { T, X, aim, val, turn };
      }
    }
    if (best) break;
  }
  let leg = best && build(best.T, best.X, best.aim, false, best.turn);
  if (!leg) { // (nothing fits the rules: on to the nearest you've left alone longest, round the Sun if need be)
    const far = b => vlen(vsub(bodyAt(b), P0)) * (1 + b.seen);
    const T = Ts.reduce((a, b) => far(a) < far(b) ? a : b);
    for (const X of [S.sun, null, ...S.planets.filter(b => !b.gone && b !== T)]) {
      if (X === T) continue;
      leg = solLegBuild(P0, u0, T, X, [0, 0], false) || solLegTurn(P0, u0, T, X, [0, 0], false);
      if (leg) break;
    }
    if (!leg) leg = solLegBuild(P0, u0, T, T === S.sun ? null : S.sun, [0, 0], false, true);
  }
  S.leg = leg;
  S.tgt = leg ? leg.T : null;
}
// The next target to the left (k -1) or right (k 1) of b, on screen.
function solNeighbour(b, k) {
  const S = SOL, pb = vproj(bodyAt(b));
  if (!pb) return null;
  let best = null, bd = Infinity, wrap = null, wd = -Infinity;
  for (const c of S.bodies) {
    if (c.gone || c === b) continue;
    const pc = vproj(bodyAt(c));
    if (!pc) continue;
    const dx = (pc[0] - pb[0]) * k;
    if (dx > 0 && dx < bd) { bd = dx; best = c; }
    if (dx < 0 && -dx > wd) { wd = -dx; wrap = c; } // (none that way: round to the far side)
  }
  return best || wrap;
}

// ---- moving along it ------------------------------------------------------------------------------
function solMove(dt) {
  const S = SOL, B = BALL, leg = S.leg;
  if (!leg) { if (!S.open || !S.col) solPlan(null); return; }
  solLegAnchors(leg);
  const r = solR();
  // (as the view zooms out at the start, you drift out of the wreck at its pace)
  const k0 = S.intro ? clamp(1.2 / solZoom(), 0, 1) : 1;
  const spd = S.cruise * SUN_R * S.rate * k0;
  let prev = B.p.slice(), left = dt;
  while (left > 1e-6) {
    const at = solLegAt(leg, leg.l), h = Math.min(left, (SUN_R * 0.08) / Math.max(1e-9, spd * at.vk));
    leg.l = Math.min(leg.len, leg.l + spd * at.vk * h);
    left -= h;
    const now = solLegAt(leg, leg.l);
    leg.i = now.i;
    solContact(prev, now.p, r);
    if (S.col || S.leg !== leg) { B.p = now.p; return; }
    prev = now.p;
  }
  B.v = vscale(vsub(prev, B.p), 1 / Math.max(1e-6, dt));
  B.p = prev;
  if (vlen(B.v) > 1e-9) B.F = vnorm(B.v);
  S.trail.push(B.p.slice());
  if (S.trail.length > 16) S.trail.shift();
  // a gravity assist: swung round it, you come away faster
  if (leg.X && !leg.boosted && leg.periL >= 0 && leg.l >= leg.periL) {
    leg.boosted = true;
    const g = leg.X === S.sun ? SOL_ASSIST.sun : leg.X.kind === 'giant' || leg.X.kind === 'giant2' ? SOL_ASSIST.giant : SOL_ASSIST.body;
    S.cruise = Math.min(SOL_VMAX, S.cruise * (1 + g));
    S.assists++;
  }
  // out the far side of it (or it's gone): on to the next
  if ((leg.l >= leg.outL + SUN_R * 0.15 && !solInAny()) || leg.l >= leg.len || (leg.T.gone && leg.T !== S.sun)) {
    solPlan(S.want || null); S.want = null;
  }
}

// What you go through between a and b: worlds (punched through), the Sun (once it'll have you),
// belt rocks and ring grains (swept up).
function solContact(a, b, r) {
  const S = SOL, seg = vsub(b, a), sl = vlen(seg);
  for (const w of S.bodies) {
    if (w.gone) continue;
    const c = bodyAt(w), Rc = w.R + r * 0.3, was = !!S.inside.get(w);
    const now = vlen(vsub(b, c)) < Rc;
    // the stretch of a..b inside it
    const len = solSegIn(a, seg, sl, c, Rc);
    if (!was && now) solPunchIn(w, b);
    if (len > 0 && (was || now)) {
      w.cur = (w.cur || 0) + len;
      const f0 = solSegT(a, seg, sl, c, Rc);
      voxCarve(w, vadd(a, seg, f0[0]), vadd(a, seg, f0[1]), Math.max(r * SOL_CRATER, w.h * 0.75));
    }
    if (was && !now) solPunchOut(w, b);
    S.inside.set(w, now);
    if (S.leg === null) return;
  }
  if (S.open && !S.col && vlen(b) < SUN_R * 0.95) { solCollapseStart(); return; }
  // belt rocks: eaten whole
  for (const k of S.rocks) {
    if (k.gone) continue;
    const c = solPosAt(k, S.t), t = clamp(vdot(vsub(c, a), seg) / Math.max(1e-9, sl * sl), 0, 1);
    if (vlen(vsub(c, vadd(a, seg, t))) > r + k.rad) continue;
    k.gone = true;
    ateSpace(spaceT('belt', 0));
    const vs = (4 / 3) * Math.PI * solRT() ** 3;
    ballGrow(Math.min(vs * 0.3, (4 / 3) * Math.PI * k.rad ** 3 * SOL_K_ROCK), 1, null);
    for (let j = 0; j < 14; j++) vxPart(c, vadd(vscale(BALL.v, 0.2), vrand(), SUN_R * (0.2 + Math.random() * 0.6)), rpick(k.pal.slice(2)), 0.4 + Math.random() * 0.5, Math.random() < 0.3);
  }
  solRingSweep(b, r);
}
// The share of the segment a + seg·t (t in 0..1) inside the ball (c, R): as a length, and as [t0, t1].
function solSegT(a, seg, sl, c, R) {
  if (sl < 1e-9) return vlen(vsub(a, c)) < R ? [0, 1] : [0, 0];
  const u = vscale(seg, 1 / sl), m = vsub(a, c), bq = vdot(m, u), cq = vdot(m, m) - R * R, disc = bq * bq - cq;
  if (disc <= 0) return [0, 0];
  const s = Math.sqrt(disc), t0 = clamp((-bq - s) / sl, 0, 1), t1 = clamp((-bq + s) / sl, 0, 1);
  return t1 > t0 ? [t0, t1] : [0, 0];
}
function solSegIn(a, seg, sl, c, R) { const t = solSegT(a, seg, sl, c, R); return (t[1] - t[0]) * sl; }

// ---- punching through ---------------------------------------------------------------------------
// In: a flash, and a spray of its ground back out the way you came. Out: a plume of its insides
// after you, glowing; you're bigger by what you took (more for a world bigger than you, up to a
// point), and it's worn by your share of it; worn through, it shatters.
function solKpx(p) { const q = vproj(p); return q ? 1 / q[3] : SUN_R / SOL_VIEW.px; } // (km a pixel, there)
function solPunchIn(b, p) {
  const S = SOL, B = BALL, r = solR(), u = solHeading(), kp = solKpx(p);
  b.cur = 0; b.hits++;
  if (b === S.sun) return;
  S.stop = 0.06 + 0.06 * clamp(r / b.R, 0, 1);
  S.shake = Math.max(S.shake, 1.2 + 4 * clamp(r / b.R * 1.5, 0, 1));
  VX.flash = Math.max(VX.flash, 0.05 + 0.15 * clamp(r / b.R, 0, 1)); VX.flashCol = b.kind === 'lava' ? [255, 170, 90] : [255, 246, 224];
  const n = 26 + Math.min(60, (b.R / kp) * 6) | 0, cols = b.layers[0].pal.slice(2);
  for (let i = 0; i < n; i++) vxPart(vadd(p, vrand(), r), vadd(vscale(u, -kp * (20 + Math.random() * 50)), vrand(), kp * (10 + Math.random() * 25)), rpick(cols), 0.5 + Math.random() * 0.8, Math.random() < 0.25);
}
function solPunchOut(b, p) {
  const S = SOL, r = solRT(), u = solHeading(), kp = solKpx(p);
  if (b === S.sun) return;
  recordWorld(b, false); // (the record: record.js)
  const through = b.cur || 0, rel = Math.min(b.R / r, SOL_GAIN_CAP), vs = (4 / 3) * Math.PI * r ** 3;
  ballGrow(vs * SOL_GAIN * Math.pow(rel, 0.6) * clamp(through / (2 * b.R), 0, 1), 1);
  b.dmg += SOL_DMG * (r / b.R) ** 2 * (through / b.R);
  b.seen++;
  S.punches++;
  // the plume: its insides, glowing, out after you (and a burst of its ground)
  const inner = voxLayer(b, 0.45).pal, hot = b.kind === 'lava' || b.kind === 'giant' || b.kind === 'giant2' ? inner : b.kind === 'ice' ? ICE_COLS : inner.slice(2);
  const n = 40 + Math.min(120, (b.R / kp) * 10) | 0;
  for (let i = 0; i < n; i++) vxPart(vadd(p, vrand(), solR() * 0.8), vadd(vscale(u, kp * (30 + Math.random() * 90)), vrand(), kp * (8 + Math.random() * 30)), rpick(hot), 0.6 + Math.random() * 1.1, Math.random() < 0.35);
  if (b.kind === 'ice') for (let i = 0; i < 30; i++) vxPart(p, vadd(vscale(u, kp * 20), vrand(), kp * 40), rpick(STEAM_COLS), 1 + Math.random(), false);
  S.shake = Math.max(S.shake, 1 + 2.5 * clamp(r / b.R * 1.5, 0, 1));
  if (b.dmg >= 1) solShatter(b, u);
}

// Worn through: it shatters. Its pieces fly apart, then are drawn into you, worn away as they
// come; you swell with each (its moons go on round where it was).
function solShatter(b, u) {
  const S = SOL, c = bodyAt(b), r = solRT(), kp = solKpx(c), n = b.moon ? 22 : b.R > SUN_R * 0.3 ? 70 : 44;
  const share = SOL_SHATTER * (4 / 3) * Math.PI * b.R ** 3 * clamp(b.vol / b.vol0, 0.4, 1) / n;
  for (let i = 0; i < n; i++) {
    let p = null, rf = 1;
    for (let k = 0; k < 6 && !p; k++) { const d = vrand(), x = 0.3 + 0.7 * Math.cbrt(Math.random()), q = vadd(c, d, b.R * x); if (voxSolid(b, q) || k === 5) { p = q; rf = x; } }
    const L = voxLayer(b, rf), out = vnorm(vsub(p, c)), surf = rf > 0.88;
    S.shards.push({
      p, v: vadd(vadd(vscale(out, b.R * (0.6 + Math.random() * 0.9)), u, b.R * 0.4), vrand(), b.R * 0.2), s: b.R * (0.06 + Math.random() ** 2 * 0.14),
      pal: surf && b.kind !== 'giant' && b.kind !== 'giant2' ? b.layers[0].pal : L.pal, seed: (Math.random() * 1e6) | 0, hot: L.emis > 0.3, delay: 0.25 + Math.random() * 0.6, t: 0, share,
    });
  }
  b.gone = true;
  if (b !== S.sun) recordWorld(b, true);
  S.inside.set(b, false);
  if (S.ring && S.ring.B === b) { // (its ring goes too, flung out as dust)
    const R = S.ring, q = [0, 0, 0];
    for (let i = 0; i < R.n; i += 5) if (!R.gone[i]) { const p = solRingPos(R, i, q).slice(), d = vnorm(vsub(p, c)); vxPart(p, vadd(vscale(d, kp * (10 + Math.random() * 30)), vrand(), kp * 5), rpick(['#c8a888', '#e0d0b8', '#b8d8ee']), 1.2 + Math.random() * 1.5, false); }
    S.ring = null;
  }
  VX.flash = Math.max(VX.flash, 0.22); VX.flashCol = b.kind === 'lava' ? [255, 160, 80] : [255, 246, 224];
  S.shake = Math.max(S.shake, 3 + 4 * clamp(b.R / (SUN_R * 0.3), 0, 1));
  boat.flash = 0.5;
  const cols = b.kind === 'ice' ? STEAM_COLS : b.layers[0].pal.slice(2).concat(voxLayer(b, 0.5).pal.slice(3));
  for (let i = 0; i < 240; i++) { const d = vrand(); vxPart(vadd(c, d, b.R * (0.5 + Math.random() * 0.5)), vadd(vscale(d, b.R * (0.4 + Math.random() * 1.4)), vrand(), kp * 6), rpick(cols), 1 + Math.random() * 1.8, Math.random() < 0.4); }
}
function solShards(dt) {
  const S = SOL, B = BALL, r = solR();
  for (let i = S.shards.length - 1; i >= 0; i--) {
    const P = S.shards[i];
    P.t += dt;
    const d = vsub(B.p, P.p), dl = vlen(d);
    if (P.t > P.delay) { // (drawn in, harder and harder)
      const pull = Math.min(1, (P.t - P.delay) * 1.2);
      P.v = vlerp(P.v, vscale(d, (2 + 6 * pull) / Math.max(dl, 1e-9) * Math.max(dl, SUN_R * 0.3)), 1 - Math.exp(-dt * (1.5 + 7 * pull)));
      P.s *= Math.exp(-dt * 0.5 * pull);
    } else P.v = vscale(P.v, Math.exp(-dt * 1.2));
    P.p = vadd(P.p, P.v, dt);
    if (dl < r * 1.2 + P.s || P.t > 3.5) {
      S.shards.splice(i, 1);
      if (!S.col) ballGrow(P.share, 1);
      boat.flash = Math.max(boat.flash, 0.15);
      for (let k = 0; k < 3; k++) vxBit(vscale(vsub(P.p, B.p), 0.3 + Math.random() * 0.5), rpick(P.pal.slice(2)), 0.3 + Math.random() * 0.2, true);
    }
  }
}
// The earth's wreck at the start: lumps of it, drifting apart round you.
function solWreck(dt) {
  for (const w of SOL.wreck) { w.p = vadd(w.p, w.v, dt); w.v = vscale(w.v, Math.exp(-dt * 0.4)); }
  if (!SOL.intro) SOL.wreck = [];
}

// ---- the gas giant's ring: grains of ice and rock round it, swept up as you pass through ---------
function solRingPos(R, i, out) {
  const G = R.B, e1 = vperp(R.nrm), e2 = vcross(R.nrm, e1), rr = R.rIn + (R.rOut - R.rIn) * Math.sqrt(hash01(i, 1, 7880));
  const a = hash01(i, 2, 7881) * Math.PI * 2 + SOL.t * 0.6 * Math.pow(R.rIn / rr, 1.5), ca = Math.cos(a), sa = Math.sin(a);
  out[0] = G.x + (e1[0] * ca + e2[0] * sa) * rr; out[1] = G.y + (e1[1] * ca + e2[1] * sa) * rr; out[2] = G.z + (e1[2] * ca + e2[2] * sa) * rr;
  return out;
}
function solRingSweep(p, r) {
  const R = SOL.ring;
  if (!R || R.B.gone || vlen(vsub(p, bodyAt(R.B))) > R.rOut + r) return;
  const q = [0, 0, 0], gr = R.rOut * 0.01;
  let n = 0;
  for (let i = 0; i < R.n; i++) {
    if (R.gone[i]) continue;
    solRingPos(R, i, q);
    if (vlen(vsub(q, p)) < r * 1.5 + gr) { R.gone[i] = 1; n++; }
  }
  if (n) ballGrow(Math.min((4 / 3) * Math.PI * solRT() ** 3 * 0.15, n * (4 / 3) * Math.PI * gr ** 3 * 2), 1);
}

// ---- the collapse ---------------------------------------------------------------------------------
// Deep in the Sun, too heavy to hold up: you fall in on yourself. White-hot, shrinking, then
// black: a black hole, its horizon rimmed with light, bending the fire round it, growing as the
// Sun falls into it from within, hollowed out in a sphere racing outward, its plasma spiralling
// down into a disk; then a flash, and on to the galaxy.
function solCollapseStart() {
  const V = SOL.view;
  SOL.col = { t: 0, L0: boat.lenTarget, nrm: vnorm(vadd([0, 1, 0], V.dir, 0.5)) }; // (the disk seen from a little above)
  SOL.leg = null;
  VX.flash = 0.6; VX.flashCol = [255, 246, 224];
  boat.flash = 1;
  SOL.shake = 6;
}
function solCollapse(dt) {
  const S = SOL, c = S.col, B = BALL, St = STAGES[boat.stage], r = solR(), sun = S.sun;
  c.t += dt;
  B.p = vlerp(B.p, [0, 0, 0], 1 - Math.exp(-dt * 2.5 * smooth01(0, 0.5, c.t))); // (down to its heart)
  boat.lenTarget = Math.max(boat.lenTarget, c.L0 + (St.maxLen - c.L0) * smooth01(0, COL_EAT, c.t));
  B.hole = smooth01(COL_HOLE - 0.3, COL_HOLE + 0.2, c.t);
  B.scale = 1 - 0.55 * smooth01(0, COL_HOLE, c.t);
  if (c.t > COL_HOLE && !sun.gone) {
    const e = smooth01(COL_HOLE, COL_EAT, c.t), R = r * 1.5 + SUN_R * 1.3 * e * e;
    voxCarve(sun, B.p, B.p, R);
    S.shake = Math.max(S.shake, 1.5 * (1 - e));
    for (let i = 0; i < 6; i++) { const d = vrand(); vxPart(vadd(B.p, d, R * (0.8 + Math.random() * 0.3)), vscale(d, -R * 0.8), rpick(SUN_CORONA.slice(0, 4)), 0.5 + Math.random() * 0.5, Math.random() < 0.5); }
    for (const b of S.bodies) if (!b.gone && vlen(bodyAt(b)) < R * 1.6) solShatter(b, vnorm(vscale(bodyAt(b), -1)));
    if (c.t >= COL_EAT) { sun.gone = true; VX.flash = 1; boat.flash = 1; ateSpace(spaceThing('sun', 0)); }
  }
  if (c.t >= COL_END && boat.stage < STAGES.length - 1) evolve();
}

// ---- drawing --------------------------------------------------------------------------------------
function solRender() {
  const S = SOL, B = BALL, r = solR(), Lp = [0, 0, 0], c = S.col;
  vxFrame();
  solSky();
  const e = c ? smooth01(COL_HOLE, COL_EAT, c.t) : 0;
  if (!S.sun.gone) vxCorona([0, 0, 0], SUN_R, SUN_CORONA, 1.3 * (1 - 0.8 * e));
  solOrbits();
  solEarthDust();
  const sc = { Lpos: Lp, ball: B.p, ballR: r, heat: 1 };
  voxDraw(S.sun, sc);
  for (const b of S.bodies) voxDraw(b, sc);
  for (const k of S.rocks) if (!k.gone) vxRock(solPosAt(k, S.t), k.rad, Lp, k.pal, k.seed);
  for (const w of S.wreck) vxRock(w.p, w.s, Lp, w.pal, w.seed);
  for (const P of S.shards) vxRock(P.p, P.s, P.hot ? P.p : Lp, P.pal, P.seed);
  solRingDraw();
  solWay();
  solTrail();
  solTail();
  vxDrawParticles(B.p, false);
  // you: a white-hot speck (with a glow round it) until you're big enough to see as a ball
  let bp = vproj(B.p);
  if (c && B.hole > 0) {
    holeDisk(B.p, r * 0.4 * (1 + 2 * e), c.nrm, boat.len * (1 + 4 * e), 900, S.t, 1);
    bp = vxHole(B.p, r * 0.4 * (1 + 2.5 * e), B.hole, false) || bp;
  } else if (bp) {
    const rp = r * (B.scale ?? 1) * bp[3];
    if (rp >= 1.3) vxBall(B.p, r * (B.scale ?? 1), null, 1, B.spin, Lp, false, 1);
    solSpeck(bp, rp);
  }
  solMarker();
  vxPresent();
  if (bp) { B.bs = bp; setPlayerScreen(bp[0], bp[1]); }
  solLabel();
}

// The sky: stars, and behind them the galaxy's arms, faint and vast. (The view never turns, so
// it's worked out once.)
function solSky() {
  const S = SOL, w = VX.w, h = VX.h;
  if (!S.bg || S.bg.length !== w * h) { // (as the view sees it, unshaken and unzoomed)
    const c = { f: VCAM.f, cx: VCAM.cx, cy: VCAM.cy };
    Object.assign(VCAM, { f: S.view.f, cx: w / 2, cy: h / 2 });
    S.bg = solSkyBake(w, h);
    Object.assign(VCAM, c);
  }
  VX.buf.set(S.bg);
}
function solSkyBake(w, h) {
  const out = new Uint32Array(w * h), dens = new Float32Array(w * h);
  // the arms: a great spiral seen aslant, its heart just off the top left, one arm curled
  // round the corner and the next swept right across the sky; broken into clouds, dark lanes
  // along their inner edges, pink knots in them
  const ramp = PK(['#060918', '#080c1e', '#0b1026', '#0f162f', '#141c3a', '#1a2446', '#212d54', '#2a3864', '#354676']);
  const warm = PK(['#060918', '#0e0c1c', '#18121e', '#241a22', '#302226', '#3e2c2a', '#4e3830', '#604836']);
  const pink = PK(['#060918', '#100b22', '#1a102c', '#261436', '#341a42', '#44204e', '#56285a']);
  const gx = -0.06 * w, gy = -0.16 * h, sc = w * 0.5, tilt = 0.52, rot = -0.42, cot = 1 / Math.tan(0.27);
  const cr = Math.cos(rot), sr = Math.sin(rot), TAU = Math.PI * 2;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const X = (i - gx) / sc, Y = (j - gy) / sc, x = X * cr + Y * sr, y = (-X * sr + Y * cr) / tilt;
    const rr = Math.hypot(x, y), ph = Math.atan2(y, x), sp = Math.log(Math.max(rr, 0.03)) * cot;
    let arm = 0, lane = 0;
    for (let k = 0; k < 2; k++) {
      let d = ph - sp - k * Math.PI - 1.1;
      d -= Math.round(d / TAU) * TAU;
      arm += Math.exp(-d * d / (2 * 0.34 * 0.34));
      const dl = d + 0.32;
      lane += Math.exp(-dl * dl / (2 * 0.075 * 0.075));
    }
    const cl = fbm(x * 6 + 3.1, y * 6, 7901, 4), kn = fbm(x * 15, y * 15, 7903, 3), fall = Math.exp(-rr / 2.2);
    const lanes = 1 - 0.7 * Math.min(1, lane) * (0.6 + 0.8 * cl);
    const v = (0.12 + arm * (0.5 + 1.5 * (cl - 0.4))) * fall * lanes + Math.exp(-rr / 0.13) * 1.1;
    dens[j * w + i] = v;
    const core = Math.exp(-rr / 0.22), bd = bayer(i, j);
    const pw = smooth01(0.6, 0.74, kn) * Math.min(1, arm) * fall * 2.2;
    const pal = core > 0.3 + bd * 0.4 ? warm : pw > bd ? pink : ramp;
    out[j * w + i] = pal[clamp(Math.floor(v * 10 + (bd - 0.5) * 0.9), 0, pal.length - 1)];
  }
  // the stars, over it (as the rest of the 3D forms see them), and more of them in the arms
  vxSky();
  const base = pk('#060918'), sb = VX.buf, R = rng(7905), fs = PK(['#3a4670', '#4a5684', '#6f7fb0', '#9aa6d6']);
  for (let o = 0; o < w * h; o++) if (sb[o] !== base) out[o] = sb[o];
  for (let k = 0; k < w * h * 0.06; k++) { const o = (R() * w * h) | 0; if (R() < dens[o] * 1.6) out[o] = fs[(R() * (dens[o] > 0.4 ? 4 : 2)) | 0]; }
  return out;
}

// The orbits: faint dotted rings (fading out once their world is gone); and the earth's.
const ORBIT_COL = pk('#1c2650'), ORBIT_COL2 = pk('#26346a');
function solOrbits() {
  const S = SOL, fadeIn = S.intro ? smooth01(0.5, 1, S.intro.t / S.intro.dur) : 1;
  if (fadeIn <= 0) return;
  for (const b of S.planets.concat([S.earth])) {
    if (b.gone) b.fade = Math.max(0, (b.fade ?? 1) - 0.01);
    const k = (b === S.earth ? 0.5 : b.fade ?? 1) * fadeIn;
    if (k <= 0.02) continue;
    const o = b.orb, n = Math.round(o.a / SUN_R * 34);
    for (let i = 0; i < n; i++) {
      const th = i / n * Math.PI * 2, ca = Math.cos(th) * o.a, sa = Math.sin(th) * o.a, q = vproj([ca, sa * o.si, sa * o.ci]);
      if (!q || k < bayer(Math.round(q[0]) & 3, Math.round(q[1]) & 3)) continue;
      vxPx(q[0], q[1], q[2], i % 2 ? ORBIT_COL : ORBIT_COL2, false);
    }
  }
}
// The earth's remains: a smear of its dust along its orbit, spreading round from where it was.
function solEarthDust() {
  const S = SOL, k = S.intro ? smooth01(0.3, 0.9, S.intro.t / S.intro.dur) : 1, E = S.earth.orb;
  if (k <= 0) return;
  const spread = 0.05 + S.t * 0.012;
  for (const m of S.dust) {
    const th = E.th + E.w * S.t * (1 - m.rr * 0.08) + m.d * spread * (0.3 + m.k), a = E.a * (1 + m.rr * 0.08);
    const q = vproj([Math.cos(th) * a, m.y * SUN_R, Math.sin(th) * a]);
    if (!q || k * (0.6 - Math.abs(m.d) * 0.35) < bayer(Math.round(q[0]) & 3, Math.round(q[1]) & 3) * 0.9) continue;
    vxPx(q[0], q[1], q[2], m.c, false);
  }
}
function solRingDraw() {
  const R = SOL.ring;
  if (!R || R.B.gone) return;
  const q = [0, 0, 0], cols = PK(['#c8a888', '#e0d0b8', '#b8d8ee', '#8a7a6a']);
  for (let i = 0; i < R.n; i++) {
    if (R.gone[i]) continue;
    const p = vproj(solRingPos(R, i, q));
    if (p && hash01(i, 3, 7882) < 0.75) vxPx(p[0], p[1], p[2], cols[i & 3], false);
  }
}
// The way ahead, dotted, the dots running along it (behind whatever's in front of it), to where
// you'll come out of the world you're bound for.
const WAY_COLS = PK(['#ffffff', '#c8e4ff', '#7fb0ff', '#3a5a9a']), WAY_SUN = PK(['#ffffff', '#fff2c0', '#ffd060', '#c8701a']);
function solWay() {
  const S = SOL, leg = S.leg;
  if (!leg || (S.intro && S.intro.t < S.intro.dur * 0.6)) return;
  const end = Math.min(leg.len, leg.outL, leg.l + S.cruise * SUN_R * S.rate * SOL_AHEAD * 1.4), cols = leg.T === S.sun ? WAY_SUN : WAY_COLS;
  let prev = null, run = (T * 18) % 4;
  for (let i = leg.i + 1; i < leg.pts.length && leg.L[i] <= end; i++) {
    const q = vproj(solLegAt(leg, leg.L[i]).p);
    if (!q) { prev = null; continue; }
    if (prev) {
      const dx = q[0] - prev[0], dy = q[1] - prev[1], L = Math.hypot(dx, dy), k = (leg.L[i] - leg.l) / Math.max(1, end - leg.l);
      const col = cols[Math.min(3, (k * 4) | 0)];
      for (let s = 4 - run; s <= L; s += 4) { const f = s / L; vxPx(prev[0] + dx * f, prev[1] + dy * f, prev[2] + (q[2] - prev[2]) * f, col, false); }
      run = (run + L) % 4;
    }
    prev = q;
  }
}
// Where you've just been: a streak, fading.
function solTrail() {
  const S = SOL, tr = S.trail, n = tr.length;
  for (let i = 1; i < n; i++) {
    const a = vproj(tr[i - 1]), b = vproj(tr[i]);
    if (!a || !b) continue;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = i / n, col = BALL_HOT[clamp(Math.floor(2 + k * 4.5), 0, 6)];
    for (let s = 0; s < L; s += 1) { const f = s / L; if (k * 1.3 > bayer(Math.round(a[0] + (b[0] - a[0]) * f) & 3, Math.round(a[1] + (b[1] - a[1]) * f) & 3)) vxPx(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, b[2], col, false); }
  }
}
// You, while you're too small to see as a ball: a white-hot point, and a glow round it.
function solSpeck(bp, rp) {
  const g = 2.2 + rp * 1.6 + (SOL.stop > 0 ? 2 : 0), x0 = bp[0], y0 = bp[1];
  for (let j = -Math.ceil(g); j <= Math.ceil(g); j++) for (let i = -Math.ceil(g); i <= Math.ceil(g); i++) {
    const d = Math.hypot(i, j) / g;
    if (d > 1) continue;
    const k = (1 - d) * (1 - d), x = Math.round(x0) + i, y = Math.round(y0) + j;
    if (k * 1.2 < bayer(x & 3, y & 3)) continue;
    vxPx(x, y, bp[2] - 1, BALL_HOT[clamp(Math.floor(3 + k * 4), 0, 6)], false);
  }
  if (rp < 1.3) vxPx(x0 - 0.5, y0 - 0.5, bp[2] - 1, pk('#ffffff'), rp > 0.5);
}
// The target: a ring round it, turning, pulsing (gold for the Sun).
function solMarker() {
  const S = SOL, b = S.tgt;
  if (!b || b.gone || S.col || (S.intro && S.intro.t < S.intro.dur * 0.6)) return;
  const p = vproj(bodyAt(b));
  if (!p) return;
  const R = b.R * p[3] + 3 + (Math.sin(T * 6) > 0 ? 1 : 0), m = clamp(Math.round(R * 2 * Math.PI / 2), 12, 200), col = b === S.sun ? pk('#ffd060') : pk('#9acaff');
  for (let k = 0; k < m; k++) {
    if (((k * 8 / m) | 0) % 2) continue; // (in dashes)
    const a = k / m * Math.PI * 2 + T * 1.2;
    vxPx(p[0] + Math.cos(a) * R, p[1] + Math.sin(a) * R, 0, col, false);
  }
}
// Its name, a moment, when you pick it (or the Sun opens).
function solLabel() {
  const L = SOL.label;
  if (!L || L.b.gone) return;
  const p = vproj(bodyAt(L.b));
  if (!p) return;
  const s = pixText(L.b.name, L.b === SOL.sun ? '#ffd060' : '#9acaff');
  ctx.drawImage(s.cv, Math.round(clamp(p[0] - s.W / 2, 2, VW - s.W - 2)), Math.round(clamp(p[1] - L.b.R * p[3] - 8 - s.H, 2, VH - s.H - 2)));
}

// ---- the comet's tails ------------------------------------------------------------------------------
// Two of them, as a comet has, longer and brighter the nearer the Sun (and the bigger and faster
// you are), each a stream of motes flowing out along it: the ion tail, straight away from the
// Sun, blue, in streamers that waver; and the dust tail, broad and warm, trailing back along your
// way and curving out away from the Sun. And a haze round you, the coma. (Their sizes are in
// pixels, as the view sees them.)
const TAIL_ION = PK(['#1e2c6a', '#2e56b8', '#5a94f0', '#9acaff', '#d8f0ff', '#ffffff']);
const TAIL_DUST = PK(['#4a2214', '#9a4a26', '#dc8440', '#ffc060', '#ffe8a8', '#fffbe6']);
const TAIL_N_DUST = 600, TAIL_N_ION = 360;
function solTail() {
  const S = SOL, B = BALL, r = solR();
  if (S.col) return;
  const P = B.p, q0 = vproj(P);
  if (!q0) return;
  const kp = 1 / q0[3], rho = Math.max(vlen(P), 1), away = vscale(P, 1 / rho), near = clamp((5 - rho / SUN_R) / 3.6, 0, 1);
  const grown = clamp(growthProgress(), 0, 1), fast = clamp((S.cruise * S.rate - SOL_V0) / (SOL_VMAX - SOL_V0), 0, 1);
  const hot = 0.55 + 0.45 * near, e1 = vperp(away), e2 = vcross(away, e1), t = S.t, wpx = Math.max(r / kp, 0.6);
  // the dust tail: away from the Sun too, but broad, and swept back the way you came
  const Ld = kp * (10 + 30 * near + 14 * grown + 10 * fast), sp = vlen(B.v), back = sp > 1e-9 ? vscale(B.v, -1 / sp) : vscale(B.F, -1);
  for (let i = 0; i < TAIL_N_DUST; i++) {
    const h1 = hash01(i, 1, 7900), h2 = hash01(i, 2, 7901), h3 = hash01(i, 3, 7902), s = ((h1 + t * 0.4 * (0.6 + 0.8 * h2)) % 1) ** 1.6;
    const base = vadd(vadd(P, away, Ld * (0.05 + 0.6 * s)), back, Ld * 0.8 * s), a = h3 * Math.PI * 2, w = kp * (0.3 + wpx * 0.5 + 5 * s) * Math.sqrt(h2);
    tailMote(vadd(vadd(base, e1, Math.cos(a) * w), e2, Math.sin(a) * w), hot * 1.1 * Math.pow(1 - s, 1.1) * (0.6 + 0.4 * h3), TAIL_DUST, s < 0.1 && h2 < 0.3 && wpx > 1);
  }
  // the ion tail: straight out from the Sun, three streamers fanning a little, wavering
  const Li = kp * (16 + 46 * near + 18 * grown);
  for (let i = 0; i < TAIL_N_ION; i++) {
    const kk = i % 3, h1 = hash01(i, 4, 7903), h2 = hash01(i, 5, 7904), h3 = hash01(i, 6, 7905), s = ((h1 + t * 1.1 * (0.7 + 0.6 * h2)) % 1) ** 1.3;
    const fan = (kk - 1) * 0.07, dir = vnorm(vadd(away, vadd(vscale(e1, Math.cos(kk * 2.1 + t * 0.3)), e2, Math.sin(kk * 2.1 + t * 0.3)), fan));
    const wob = (vnoise(s * 5 - t * 2.2, kk * 7.3, 7891) - 0.5) * kp * 3 * s, a = h3 * Math.PI * 2, w = kp * (0.2 + wpx * 0.2 + 1.2 * s) * h2;
    const q = vadd(vadd(vadd(vadd(P, dir, r * 0.7 + Li * s), e2, wob), e1, Math.cos(a) * w), e2, Math.sin(a) * w);
    tailMote(q, hot * (kk === 1 ? 1 : 0.75) * Math.pow(1 - s, 1.1), TAIL_ION, false);
  }
  // the coma: a haze of motes round you
  for (let i = 0; i < 60; i++) {
    const d = vrand(), x = 1.05 + Math.random() * 1.2;
    tailMote(vadd(P, d, Math.max(r, kp) * x * (1 + wpx * 0.2)), hot * 0.8 * (2.25 - x), Math.random() < 0.5 ? TAIL_DUST : TAIL_ION, false);
  }
}
// A mote of a tail: a pixel (or a 2x2), as bright (0..1) as k, dithered away when faint.
function tailMote(p, k, pal, big) {
  if (k < 0.04) return;
  const q = vproj(p);
  if (!q || q[0] < -2 || q[1] < -2 || q[0] > VX.w + 2 || q[1] > VX.h + 2) return;
  if (k * 1.6 < bayer(Math.round(q[0]) & 3, Math.round(q[1]) & 3)) return;
  vxPx(q[0], q[1], q[2], pal[Math.min(pal.length - 1, (k * pal.length * 1.2) | 0)], big);
}
