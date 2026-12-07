'use strict';
// ---------------------------------------------------------------------------
// The star system (form 9), realm 'sol': the wrecking ball again (ball.js),
// in km, and now a comet: white-hot, its tails streaming away from the Sun,
// longer and brighter the nearer it is. The Sun is at the origin, impossibly
// huge, and the worlds go round it close in, so it looms over everything.
//
// You take the worlds one at a time, smallest first, each over three times the
// last, so you come to each a fraction of its size. To get to one you're slung
// round the Sun: launched down at it, skimming its fire so fast it blurs, swung
// round and out, and the next world grows from a dot to a wall ahead of you in
// a couple of seconds before you slam into it. Speed up through the dash to hit
// harder (or slow down to take it in); aim to choose where you hit. Then you're
// on rails round it, as you were round the planet (ball.js): out the far side,
// round at apogee, back in. Each world takes it its own way: the ice moon
// cracks and spouts geysers, and the spray freezes into a ring round it; the
// lava world bursts into fountains of magma; the ocean world throws up a crown
// of water that boils off, and a tidal wave races round it; in the gas giants
// you dive through the cloud bands in lightning, and leave dark scars on their
// tops. After three slams (two hard ones) what's left of it breaks up into you, and
// you're slung on round the Sun to the next. Swarms of rocks at your own scale
// drift across the way. Each world makes you about its size, so you grow faster
// and faster: from 140 km across to hundreds of thousands.
// The Sun is last: once you're nearly full grown (or there's nothing else),
// the dash takes you into it, and as you plunge through to its heart you
// collapse: into a black hole, which hollows the Sun out from within. On to the
// galaxy (hole.js).
// ---------------------------------------------------------------------------

const SOL = {
  on: false, t: 0, sun: null, bodies: [], rocks: [], ring: null, world: null, open: false, col: null, nextSwarm: 0, target: null, prim: null, to: null,
  dash: null, crumb: null, fx: [], bolts: [], wide: 1, lastIn: null,
};
const SUN_R = 1.6e6;                                    // the Sun's radius (km): over twice the real one's
const SOL_AXIS = [0, -1, 0];                            // the way the worlds go round the Sun (and you, slung round it)
const SOL_STEP = Math.PI + 0.45;                        // each world is this far round the Sun from the last (rad): every dash swings round it
const SOL_K_ROCK = 3.2, SOL_K_MOON = 0.9, SOL_K_BODY = 0.55, SOL_K_GAS = 0.55; // compaction: volume gained per volume eaten (rocks, moons, planets, the giants' gas)
const SOL_SKIM = 5.5, SUN_SKIM = 8;                       // a world's pull: a skimming orbit takes this long (s); the Sun's
const SOL_APO = [1.3, 3.2], SOL_APO0 = 1.9;              // how high your apogee may go round a world (its radii), and where it starts
const SOL_HITS = 3;                                     // slammed this much (the dash's slam too; a slam from the usual height counts one, harder more), a world breaks up into you...
const SOL_LEFT = 0.25;                                  // ...or sooner, if it's eaten down to this share of it (by volume)
const SOL_CHEW = 0.3;                                   // of the rock you plough through, this share stays in you (the rest sprays out): the world's yours when it breaks up
const SUN_OPEN = 0.97;                                  // grown this far (log), the Sun lets you in (or once there's nothing else)
const SOL_PUNCH = 0.95;                                 // ...and once you're in (this deep, of its radius) you collapse
const COL_HOLE = 1.1, COL_EAT = 3.6, COL_END = 4.6;     // the collapse: the hole forms, the Sun is eaten, on to the galaxy
// the dash round the Sun
const SOL_PERI = 1.05;                                  // it skims the Sun this close (its radii, from its middle; higher once you're big)
const SOL_DASH_V = 4.2;                                 // its speed: this many of the Sun's radii a second at the Sun's surface, less further out...
const SOL_DASH_K = 4.5;                                 // ...and closing on the world, the gap shrinks this fast (e-folds a second)...
const SOL_DASH_HIT = 0.6;                               // ...to hit at this many of its radii (times SOL_DASH_K) a second
const SOL_DASH_UP = 0.5;                                // launched: up to speed in this long (s)
const SOL_HOOK = [0.3, 0.16, 0.55];                    // the dash's hook onto a world: from this far short of it (rad round the Sun) and this much further out (of its orbit), coming in this far off straight at the Sun (rad)
const SOL_OFF = 0.4;                                    // you come in this far off the world's middle (its radii), so your orbit round it turns
const SOL_AIM = 0.8;                                    // aiming moves where you'll hit by up to this far (its radii)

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
  ocean: [L_(1, 'brown', 0, 1), L_(0.86, 'mantle', 0.18, 1.3), L_(0.62, 'magma', 0.42, 1.6), L_(0.3, 'core', 0.65, 2.2)],
  lava: [L_(1, 'basalt', 0.05, 1), L_(0.9, 'magma', 0.55, 1.4), L_(0.5, 'core', 0.75, 2)],
  giant: [L_(1, 'band', 0.02, 0.25), L_(0.75, 'deep', 0.15, 0.4), L_(0.45, 'metal', 0.5, 0.9), L_(0.15, 'core', 0.45, 2)],
  giant2: [L_(1, 'blue', 0.02, 0.25), L_(0.75, 'sea', 0.12, 0.4), L_(0.45, 'violet', 0.5, 0.9), L_(0.15, 'core', 0.45, 2)],
  sun: [L_(1, 'photo', 0.75, 1), L_(0.7, 'conv', 0.85, 1), L_(0.4, 'rad', 0.95, 1), L_(0.18, 'heart', 1.1, 1)],
};
// the worlds: kind, what the marker calls it, radius (km), its orbit round the Sun (the Sun's
// radii) and the orbit's tilt, detail. (Each over three times the last: you come to each a few
// times smaller than it, and leave it about its size.)
const SOL_WORLDS = [
  { kind: 'moon', name: 'MOON', R: 320, a: 2.3, inc: -0.06, N: 40 },
  { kind: 'ice', name: 'ICE MOON', R: 1100, a: 3.1, inc: 0.12, N: 48 },
  { kind: 'lava', name: 'LAVA WORLD', R: 3600, a: 1.8, inc: -0.1, N: 56 },
  { kind: 'ocean', name: 'OCEAN WORLD', R: 12000, a: 2.5, inc: 0.05, N: 56 },
  { kind: 'giant', name: 'GAS GIANT', R: 48000, a: 3.3, inc: -0.14, N: 64 },
  { kind: 'giant2', name: 'ICE GIANT', R: 120000, a: 2.7, inc: 0.1, N: 64 },
];
// A place on an orbit round the Sun: a (its radii) out, th round, tilted inc.
function solOrbitAt(a, th, inc) { const d = a * SUN_R; return [Math.cos(th) * Math.cos(inc) * d, Math.sin(inc) * d, Math.sin(th) * Math.cos(inc) * d]; }
const SOL_HOME = solOrbitAt(2.6, 0.6 - SOL_STEP, 0.08);  // where you start: where the planet was, the Sun 45° across
const ROCK_PALS = ['grey', 'brown', 'ice', 'rust'].map(k => SP[k].map(c => pk(c)));
const PK = a => a.map(c => pk(c));
const ICE_COLS = PK(['#ffffff', '#e0f0fa', '#b8d8ee', '#8ab0d0']), WATER_COLS = PK(['#ffffff', '#cfeeff', '#8ac8f0', '#4a90d0']), STEAM_COLS = PK(['#ffffff', '#eef2f6', '#d0d8e0', '#aab4c0']);
const LAVA_COLS = PK(['#fff2c0', '#ffc060', '#ff9838', '#f46a1c', '#d44812']), MOONDUST_COLS = PK(['#d8dae6', '#9a9daf', '#73768a']);

// ---- the worlds' faces --------------------------------------------------------------------------
function solTex(kind, seed) {
  const P = k => SP[k].map(c => pk(c)), pick = (pal, v) => pal[clamp(Math.floor(v * pal.length), 0, pal.length - 1)];
  const cr = craterList(ihash(seed, 5, 7840), 60, 0.03, 0.18);
  switch (kind) {
    case 'moon': { const g = P('grey'); return bakeTex(n => pick(g, 0.55 - smooth01(0.5, 0.6, sphNoise(n, 1.6, seed)) * 0.2 + craterAt(n, cr) * 0.16 + (sphNoise(n, 8, seed + 1) - 0.5) * 0.15)); }
    case 'ice': { const g = P('ice'), crack = pk('#a87a5a'); return bakeTex(n => Math.abs(sphNoise(n, 5, seed + 1) - 0.5) < 0.018 ? crack : pick(g, 0.45 + sphNoise(n, 2, seed) * 0.55)); }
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
    const P = solOrbitAt(w.a, 0.6 + i * SOL_STEP, w.inc);
    B.x = P[0]; B.y = P[1]; B.z = P[2];
    B.name = w.name; B.kind = w.kind; B.spinW = 0.08 + hash01(i, 1, 7860) * 0.06; B.hits = 0; B.dmg = 0; // (turning briskly, so each slam lands on fresh ground)
    m3turn(B.rot, 1, 0, 0, hash01(i, 2, 7861) * 0.6 - 0.3);
    return B;
  });
  S.sun = voxBody({ id: 'sun', idx: 1, R: SUN_R, N: 128, layers: SOL_LAYERS.sun, surf: sunSurf, tex: solTex('sun', 7870), hard: 1 });
  S.sun.name = 'THE SUN'; S.sun.spinW = 0.01; S.sun.hits = 0; S.sun.dmg = 0;
  S.sun.hardCols = ['#fff6d0', '#ffd060', '#ffa838', '#f47a22'];
  S.sun.onBounce = () => { VX.flash = Math.max(VX.flash, 0.25); VX.flashCol = [255, 214, 140]; };
  const all = [S.sun, ...S.bodies];
  // the gas giant's ring: grains of ice and rock round it, which you can sweep up
  const G = S.bodies.find(b => b.kind === 'giant');
  S.ring = G ? { B: G, n: 1800, rIn: G.R * 1.4, rOut: G.R * 2.3, nrm: vnorm([0.25, 1, 0.15]), gone: new Uint8Array(1800) } : null;
  S.rocks = []; S.nextSwarm = 0; S.open = false; S.col = null; S.t = 0; S.target = null; S.prim = null; S.to = null;
  S.dash = null; S.crumb = null; S.fx = []; S.bolts = []; S.wide = 1; S.lastIn = null;
  S.world = {
    bodies: all, prim: null, light: { Lpos: [0, 0, 0] },
    hards: solHards, targets: solTargets, intro: solIntro, povOK: () => !SOL.col,
    drawBack: solDrawBack, drawMid: solDrawMid, drawPost: solDrawPost, drawOver: solDrawOver,
  };
  // you: where the planet was, coming out of its end, slung round the Sun to the first world
  const up = vnorm(H), toSun = vscale(up, -1), side = vnorm(vcross(SOL_AXIS, up)), r = boat.len / 2;
  ballReset(H, vscale(vnorm(vadd(toSun, side, 0.6)), boat.cls.maxSpd * 1.2), up);
  solDashTo(solNext());
  // the camera: from beside you, close in, swinging round behind you to show the Sun ahead
  BALL.intro = { t: 0, dur: 3.2, u: vnorm(vadd(side, up, 0.4)), D: r * 3, U: up, f: (VH / 2) / Math.tan(0.5) };
  VX.flash = 1; VX.flashCol = [255, 246, 224];
  S.on = true;
  lastView = null;
}
function solLeave() { SOL.on = false; VX.flashCol = [255, 246, 224]; }
function solIntro(I, e, cam) { camSwing(BALL.p, I, e, cam); }

// What a body's rock is worth, eaten: volume gained per volume (by its density) eaten.
function solK(b) { return b === SOL.sun ? 0.3 : b.kind === 'giant' || b.kind === 'giant2' ? SOL_K_GAS : b.kind === 'moon' || b.kind === 'ice' ? SOL_K_MOON : SOL_K_BODY; }
// How much a slam counts toward breaking a world up: one, from the usual height; more from higher
// up (speeding up flings you higher, so you come round less often but hit harder: two big slams
// do it), less from lower (slowing down drops you in sooner, softer).
function solHitWeight(b) {
  const W = solWell(b), k = (BALL.E - W.phi(W.R)) / (wellE(W, SOL_APO0) - W.phi(W.R));
  return clamp(Math.pow(Math.max(0, k), 1.5), 0.6, 2);
}
// The well of a world (or the Sun), for the orbit round it.
function solWell(b) { return orbitWell(bodyAt(b), b.R, b === SOL.sun ? SUN_SKIM : SOL_SKIM, SOL_APO[0], SOL_APO[1]); }
// What you glance off: the Sun, until it opens.
function solHards() { const s = SOL.sun; return s.gone || !(s.hard > 0) ? [] : [{ c: [0, 0, 0], R: s.R, b: s }]; }
// What you'd slam into (none of it moves).
function solTargets() { return SOL.world.bodies.filter(b => !b.gone).map(b => ({ c: bodyAt(b), R: b.R, b })); }
// The next world to take: the smallest one left (or, once it opens, the Sun).
function solNext() {
  const S = SOL;
  if (S.open) return S.sun;
  let best = null;
  for (const b of S.bodies) if (!b.gone && b !== S.prim && (!best || b.R < best.R)) best = b;
  return best || S.sun;
}

// ---- the dash: slung round the Sun to the next world --------------------------------------------
// The way is laid out ahead of time: from where you are, in the plane through you, the Sun and
// the world, round the Sun the way the worlds go, dipping to skim its surface halfway, and out to
// the world's middle (or, for the Sun itself, spiralling into it); bent at the end toward where
// you'll hit, off the middle. Along it you go fastest by the Sun, and as you close on the world
// the gap shrinks by the same share each second, so it grows steadily from a dot to a wall; the
// way ends where you hit it. (Rate: speeding up or slowing down runs the whole dash faster or
// slower, and the faster you hit the harder.)
function solDashTo(b) {
  const S = SOL, B = BALL, r = boat.len / 2, c = bodyAt(b), P0 = B.p.slice();
  const pts = b === S.sun ? solPathIn(P0) : solPathRound(P0, c, r);
  const n = pts.length, L = new Float64Array(n);
  for (let i = 1; i < n; i++) L[i] = L[i - 1] + vlen(vsub(pts[i], pts[i - 1]));
  // (off the middle: away from the Sun, across the way in)
  const d = vnorm(vsub(pts[n - 1], pts[n - 6])), out = vsub(vnorm(c), vscale(d, vdot(vnorm(c), d)));
  const off = b === S.sun || vlen(out) < 1e-3 ? [0, 0, 0] : vscale(vnorm(out), SOL_OFF * b.R);
  S.dash = { b, c, R: b.R, pts, L, len: L[n - 1], l: 0, t: 0, v0: vlen(B.v), rate: 1, off, aim: [0, 0, 0], last: P0 };
  S.prim = null; S.world.prim = null; S.to = b;
  B.tr = { step: solDashStep, done: false, arrive: solArrive, up: vnorm(P0), pov: true };
  B.path = null;
}
// Round the Sun from P0 to c: a curve in angle round it, its distance dipping to the Sun's
// surface (just over it) halfway, climbing out past c's orbit just short of it; then hooking back
// in onto c from outside, so as you close on it the Sun is beyond it (c's night side to you, lit
// round its rim).
function solPathRound(P0, c, r) {
  const rho0 = vlen(P0), rhoc = vlen(c), e1 = vscale(P0, 1 / rho0), ch = vscale(c, 1 / rhoc);
  let n = vcross(e1, ch);
  if (vlen(n) < 0.05) n = vsub(SOL_AXIS, vscale(e1, vdot(SOL_AXIS, e1))); // (straight across the Sun: round it the way the worlds go)
  n = vnorm(n);
  if (vdot(n, SOL_AXIS) < 0) n = vscale(n, -1);
  const e2 = vcross(n, e1);
  let Phi = Math.atan2(vdot(ch, e2), vdot(ch, e1));
  if (Phi < 0.6) Phi += Math.PI * 2;
  const low = Math.max(SOL_PERI, 1 + 6 * r / SUN_R) * SUN_R, rhoP = Phi > 2.4 ? low : Math.max(low, Math.min(rho0, rhoc) * 0.8);
  const phB = Phi - SOL_HOOK[0], rhoB = rhoc * (1 + SOL_HOOK[1]), pP = phB * 0.5, N = 200, pts = [];
  const at = (ph, rho) => vadd(vscale(e1, Math.cos(ph) * rho), e2, Math.sin(ph) * rho);
  for (let k = 0; k < N; k++) {
    const ph = phB * k / (N - 1), x = ph < pP ? 1 - ph / pP : (ph - pP) / (phB - pP);
    pts.push(at(ph, rhoP + ((ph < pP ? rho0 : rhoB) - rhoP) * x * x));
  }
  // the hook: a curve from there (on the way it was going) onto c, coming in from outside and on
  // round the way the worlds go
  const B0 = pts[N - 1], T0 = vnorm(vsub(B0, pts[N - 2])), th = vcross(n, ch), ain = vnorm(vadd(vscale(ch, -Math.cos(SOL_HOOK[2])), th, Math.sin(SOL_HOOK[2])));
  const L = vlen(vsub(c, B0)), B1 = vadd(B0, T0, L * 0.55), B2 = vadd(c, ain, -L * 0.6);
  for (let k = 1; k <= 80; k++) {
    const u = k / 80, v = 1 - u;
    pts.push(vadd(vadd(vadd(vscale(B0, v * v * v), B1, 3 * v * v * u), B2, 3 * v * u * u), c, u * u * u));
  }
  return pts;
}
// Into the Sun from P0: a spiral the way the worlds go, down to its heart.
function solPathIn(P0) {
  const rho0 = vlen(P0), e1 = vscale(P0, 1 / rho0), n = vnorm(vsub(SOL_AXIS, vscale(e1, vdot(SOL_AXIS, e1)))), e2 = vcross(n, e1), N = 160, pts = [];
  for (let k = 0; k < N; k++) {
    const x = k / (N - 1), ph = 1.7 * (1 - (1 - x) ** 2), rho = rho0 * Math.pow(1 - x, 0.8);
    pts.push(vadd(vscale(e1, Math.cos(ph) * rho), e2, Math.sin(ph) * rho));
  }
  return pts;
}
// Where along the dash l (its length) is: on the way, bent toward where you'll hit.
function solDashAt(D, l) {
  const L = D.L, n = L.length;
  let lo = 0, hi = n - 1;
  if (l >= L[hi]) lo = hi - 1;
  else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= l) lo = m; else hi = m; }
  const f = clamp((l - L[lo]) / Math.max(1e-9, L[hi] - L[lo]), 0, 1), a = D.pts[lo], b = D.pts[hi], w = smooth01(0.3, 1, l / D.len);
  return [a[0] + (b[0] - a[0]) * f + (D.off[0] + D.aim[0]) * w, a[1] + (b[1] - a[1]) * f + (D.off[1] + D.aim[1]) * w, a[2] + (b[2] - a[2]) * f + (D.off[2] + D.aim[2]) * w];
}
// How fast you go there, t s into the dash: the least of your speed round the Sun (faster the
// nearer it), of closing on the world, and of getting up to speed.
function solDashSpeed(D, p, t) {
  const rho = Math.max(1, vlen(p) / SUN_R), gap = Math.max(0, vlen(vsub(p, D.c)) - D.R);
  const round = SOL_DASH_V * SUN_R / rho, close = SOL_DASH_K * (gap + SOL_DASH_HIT * D.R), launch = D.v0 + round * Math.min(1, (t / SOL_DASH_UP) ** 2);
  return Math.min(round, close, launch) * D.rate;
}
// A step along it (ballFly), to where you hit.
function solDashStep(h) {
  const D = SOL.dash, B = BALL, r = boat.len / 2;
  if (!(h > 0)) return [B.p.slice(), B.v.slice()]; // (a frame that takes no time: the very first)
  D.t += h;
  D.l = Math.min(D.len, D.l + solDashSpeed(D, solDashAt(D, D.l), D.t) * h);
  const p = solDashAt(D, D.l), v = vscale(vsub(p, D.last), 1 / h);
  D.last = p;
  if (vlen(vsub(p, D.c)) <= D.R + r * 0.02 || D.l >= D.len) B.tr.done = true;
  return [p, v];
}
// The controls in a dash: speed up or slow down (the whole dash, and how hard you hit), aim
// (where you'll hit, side to side on screen).
function solDashCtl(dt, ctl) {
  const D = SOL.dash, B = BALL;
  D.rate += (1 + 0.4 * ctl.thr - D.rate) * (1 - Math.exp(-dt * 3));
  if (ctl.aim && D.b !== SOL.sun) {
    const toC = vnorm(vsub(D.c, B.p)), s = vsub(VCAM.R, vscale(toC, vdot(VCAM.R, toC)));
    if (vlen(s) > 1e-3) {
      D.aim = vadd(D.aim, vnorm(s), ctl.aim * D.R * 0.9 * speedMult() * dt);
      const tot = vadd(D.off, D.aim), tl = vlen(tot);
      if (tl > SOL_AIM * D.R) D.aim = vsub(vscale(tot, SOL_AIM * D.R / tl), D.off);
    }
  }
  if (B.tr) { // (the camera's up: away from the Sun, so it's the ground you skim; and it looks down at it as you do)
    const away = vnorm(B.p), near = clamp((1.9 - vlen(B.p) / SUN_R) / 0.8, 0, 1), sp = vlen(B.v), u = sp > 1e-9 ? vscale(B.v, 1 / sp) : B.F;
    const toC = vnorm(vsub(D.c, B.p)), w = smooth01(0.4, 0.62, D.l / D.len); // (and once past the Sun, round at the world you're swinging onto)
    B.tr.up = away;
    B.tr.fwd = vnorm(vadd(vscale(vnorm(vadd(u, away, -0.75 * near * near)), 1 - w), toC, w));
  }
}
// The line ahead: the rest of the dash, at its pace, to where you'll hit.
function solDashAhead() {
  const D = SOL.dash, B = BALL, r = boat.len / 2, h = 1 / 30, pts = [B.p.slice()];
  let l = D.l, t = D.t, hit = null;
  for (let k = 1; k <= BALL_AHEAD * 30 && !hit; k++) {
    l = Math.min(D.len, l + solDashSpeed(D, solDashAt(D, l), t) * h); t += h;
    const p = solDashAt(D, l);
    pts.push(p);
    if (vlen(vsub(p, D.c)) <= D.R + r * 0.02 || l >= D.len) { const n = vnorm(vsub(p, D.c)); hit = { p: vadd(D.c, n, D.R), n, b: D.b, t: k * h }; }
  }
  B.path = { pts, hit };
}
// You hit: the world takes you on its rails, your orbit as high as you hit hard (within bounds),
// and the slam is as hard as the dash.
function solArrive() {
  const S = SOL, D = S.dash, B = BALL, b = D.b, W = solWell(b), d = vlen(vsub(B.p, W.c));
  S.prim = b; S.to = null; S.world.prim = W; S.dash = null;
  B.E = clamp(0.5 * vdot(B.v, B.v) + W.phi(d), wellE(W, W.lo), wellE(W, b === S.sun ? W.hi : SOL_APO0 + 0.6 * Math.max(0, D.rate - 1)));
  const sp = vlen(B.v), want = Math.sqrt(Math.max(0, 2 * (B.E - W.phi(d))));
  if (sp > 1e-9) B.v = vscale(B.v, want / sp);
  B.boost = b === S.sun ? 0 : 1 + 0.8 * (D.rate - 1);
}

// ---- a frame ------------------------------------------------------------------------------------
function solFrame(dt) {
  updateBoat(dt);
  solUpdate(dt);
  if (boat.cls.space !== 'sol') return; // just left for the galaxy
  const S = SOL, c = S.col, B = BALL, H = B.path && B.path.hit;
  // (pulled back through the swing round the Sun, to show you and your tails against it; in close
  // as you come to the world)
  S.wide += ((S.dash && !(H && H.t < 2) ? 1 : 0) - S.wide) * (1 - Math.exp(-dt * 1.5));
  ballCamera(dt, S.world, BALL_CHASE * (1 + 0.9 * S.wide) * (c ? 1 + 2.2 * smooth01(0.3, COL_EAT, c.t) : 1));
  ballRender(S.world);
}

function solUpdate(dt) {
  const S = SOL, B = BALL, sun = S.sun, r = boat.len / 2;
  S.t += dt;
  VX.flash = Math.max(0, VX.flash - dt * 1.2);
  for (const b of S.world.bodies) if (!b.gone) m3spin(b.rot, dt * b.spinW);
  if (S.col) { solCollapse(dt); return; }
  // the Sun lets you in once you're nearly full grown (or there's nothing else left)
  if (!S.open && (growthProgress() >= SUN_OPEN || S.bodies.every(b => b.gone))) { S.open = true; sun.hard = 0; }
  const lock = !!(B.intro && B.intro.t < B.intro.dur * 0.4), ctl = ballInput(lock);
  if (S.dash) solDashCtl(dt, ctl);
  const eaten = ballFly(dt, S.world, ctl);
  if (eaten > 0) for (const b of S.world.bodies) if (b.ate > 0) ballBank(b.ate, solK(b) * SOL_CHEW);
  // (each time you go into a world is a slam: it counts, and the world takes it its own way)
  if (B.wasIn && B.wasIn !== S.lastIn && !B.wasIn.gone) { const b = B.wasIn; b.hits++; if (b !== sun) { b.dmg += solHitWeight(b); solOnSlam(b); } }
  S.lastIn = B.wasIn;
  // a world slammed enough times, once you're out of it (or eaten down): it breaks up into you
  if (!S.crumb) for (const b of S.bodies) if (!b.gone && (b.vol < b.vol0 * SOL_LEFT || (b.dmg >= SOL_HITS - 0.1 && B.wasIn !== b))) { solCrumbleStart(b); break; }
  if (S.crumb) solCrumble(dt);
  // the world you were on is all in you: slung round the Sun to the next
  if (S.prim && S.prim.gone && !S.crumb && !S.dash) solDashTo(solNext());
  if (S.dash) {
    solDashAhead(); // (after ballFly, which clears the line in transit)
    const near = clamp((3.4 - vlen(B.p) / SUN_R) / 2.2, 0, 1);
    B.heat = Math.max(B.heat, 0.35 + 0.65 * near); // (scorched by the Sun)
  }
  solFx(dt);
  solBolts(dt);
  solRocks(dt);
  solRing();
  // punching into the Sun: you collapse
  if (S.open && !sun.gone && vlen(B.p) < SUN_R * SOL_PUNCH) solCollapseStart();
}

// ---- each world in its own way ------------------------------------------------------------------
// After a slam (each time you go in): effects on the world, kept in its own frame so they turn
// with it: rings racing out over its surface from where you hit (fx.ring), and jets spouting
// from it (fx.jet).
function solFxAdd(b, nB, o) { SOL.fx.push(Object.assign({ b, n: nB, t: 0, delay: 0 }, o)); }
function solOnSlam(b) {
  const B = BALL, r = boat.len / 2, c = bodyAt(b), nW = vnorm(vsub(B.p, c)), nB = m3tv(b.rot, nW), R = b.R;
  const near = (spread) => m3tv(b.rot, vnorm(vadd(nW, vrand(), spread)));
  switch (b.kind) {
    case 'moon': // a curtain of dust racing out
      solFxAdd(b, nB, { ring: MOONDUST_COLS, reach: 0.9, dur: 2.4 });
      break;
    case 'ice': // the crust cracks, geysers spout, and the spray freezes into a ring round it
      solFxAdd(b, nB, { ring: ICE_COLS, reach: 1.3, dur: 1.6 });
      for (let k = 0; k < 4; k++) solFxAdd(b, near(1.1), { jet: ICE_COLS, sp: R * 0.5, spread: 0.07, rate: 80, life: 1.6, dur: 5, delay: 0.2 + k * 0.4 + Math.random() * 0.3, big: 0.3 });
      solFxAdd(b, nB, { icering: 1, rate: 70, dur: 2.5, delay: 0.3 });
      break;
    case 'lava': // it bursts: a fountain of magma where you hit, and eruptions all round
      solFxAdd(b, nB, { ring: LAVA_COLS, reach: 0.7, dur: 1.4 });
      solFxAdd(b, nB, { jet: LAVA_COLS, sp: R * 0.35, spread: 0.3, rate: 120, life: 1.3, dur: 3, hot: 0.35, big: 0.4 });
      for (let k = 0; k < 3; k++) solFxAdd(b, near(1.6), { jet: LAVA_COLS, sp: R * 0.28, spread: 0.25, rate: 70, life: 1.2, dur: 2.5, hot: 0.3, delay: 0.4 + k * 0.6 + Math.random() * 0.4, big: 0.4 });
      break;
    case 'ocean': { // a crown of water thrown up, boiling off; a tidal wave racing round
      const e1 = vperp(nW), e2 = vcross(nW, e1), cr = Math.min(r * 2.2, R * 0.3), hp = vadd(c, nW, R);
      for (let i = 0; i < 220; i++) {
        const a = Math.random() * Math.PI * 2, t = vadd(vscale(e1, Math.cos(a)), e2, Math.sin(a)), up = r * (2.5 + Math.random() * 4);
        vxPart(vadd(hp, t, cr * (0.8 + Math.random() * 0.4)), vadd(vadd(vscale(nW, up), t, up * (0.3 + Math.random() * 0.4)), vrand(), r * 0.4), rpick(WATER_COLS), 0.8 + Math.random() * 0.8, Math.random() < 0.35);
      }
      solFxAdd(b, nB, { jet: STEAM_COLS, sp: Math.max(r * 2, R * 0.12), spread: 0.45, rate: 90, life: 2.4, dur: 4, w: cr / R, big: 0.5 });
      solFxAdd(b, nB, { ring: WATER_COLS, reach: 1.7, dur: 6.5 });
      break;
    }
    case 'giant': case 'giant2': { // a dark scar spreading over the cloud tops, a plume of it thrown up
      const dark = b.kind === 'giant' ? PK(['#2a1408', '#4a2814', '#7a4424']) : PK(['#0a1430', '#1a3470', '#3a7ac0']);
      solFxAdd(b, nB, { ring: dark, reach: 0.5, dur: 7, slow: 1 });
      solFxAdd(b, nB, { jet: dark, sp: R * 0.18, spread: 0.25, rate: 90, life: 2.2, dur: 2.5, big: 0.5 });
      break;
    }
  }
}
function solFx(dt) {
  const S = SOL;
  for (let i = S.fx.length - 1; i >= 0; i--) {
    const f = S.fx[i];
    if (f.b.gone || (f.t += f.delay > 0 ? 0 : dt) >= f.dur) { S.fx.splice(i, 1); continue; }
    if (f.delay > 0) { f.delay -= dt; continue; }
    if (f.jet || f.icering) solJet(f, dt);
  }
}
// A jet's spray this frame (fading as it dies down): bits of it, and (hot) blobs of magma that
// arc and fall back; or the ice moon's spray going into orbit round it, freezing into a ring.
function solJet(f, dt) {
  const b = f.b, r = boat.len / 2, c = bodyAt(b), nW = m3v(b.rot, f.n), fade = 1 - f.t / f.dur;
  let n = f.rate * dt * (0.3 + 0.7 * fade);
  n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
  if (f.icering) {
    const W = solWell(b), nrm = m3v(b.rot, [0, 1, 0]), e1 = vperp(nrm), e2 = vcross(nrm, e1);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, rr = b.R * (1.3 + Math.random() * 0.8), dir = vadd(vscale(e1, Math.cos(a)), e2, Math.sin(a));
      const v = vscale(vcross(nrm, dir), Math.sqrt(W.GM / rr) * (0.98 + Math.random() * 0.04));
      ballChunk(vadd(vadd(c, dir, rr), nrm, (Math.random() - 0.5) * b.R * 0.03), v, rpick(ICE_COLS), r * (0.02 + Math.random() ** 3 * 0.09), 25 + Math.random() * 20, false, W, null);
    }
    return;
  }
  const base = vadd(c, nW, b.R), W = f.hot ? solWell(b) : null;
  for (let i = 0; i < n; i++) {
    const p = vadd(base, vrand(), b.R * (f.w || 0.02)), v = vadd(vscale(nW, f.sp * (0.6 + Math.random() * 0.6)), vrand(), f.sp * f.spread);
    if (W && Math.random() < f.hot) ballChunk(p, vscale(v, 1.6), rpick(f.jet), r * (0.04 + Math.random() ** 2 * 0.12), 3 + Math.random() * 3, true, W, b);
    else vxPart(p, v, rpick(f.jet), f.life * (0.6 + Math.random() * 0.6), Math.random() < (f.big || 0));
  }
}
// The rings over the worlds' surfaces: a bright front and a fading wake behind it.
function solFxDraw() {
  for (const f of SOL.fx) {
    if (!f.ring || f.delay > 0) continue;
    const b = f.b, c = bodyAt(b), pc = vproj(c);
    if (!pc) continue;
    const nW = m3v(b.rot, f.n), e1 = vperp(nW), e2 = vcross(nW, e1), e = f.t / f.dur, fade = 1 - e;
    const al0 = f.reach * (f.slow ? 1 - (1 - e) ** 3 : 1 - (1 - e) ** 2), R = b.R * 1.004;
    for (let ci = 0; ci < f.ring.length; ci++) {
      const al = al0 - f.reach * 0.035 * ci;
      if (al <= 0.01) continue;
      const m = clamp(Math.round(2 * Math.PI * R * Math.sin(al) * pc[3] / 1.3), 16, 500), ca = Math.cos(al), sa = Math.sin(al), k = fade * (1 - ci * 0.22);
      for (let j = 0; j < m; j++) {
        const ph = j / m * Math.PI * 2, cp = Math.cos(ph) * sa, sp = Math.sin(ph) * sa;
        const q = vproj([c[0] + (nW[0] * ca + e1[0] * cp + e2[0] * sp) * R, c[1] + (nW[1] * ca + e1[1] * cp + e2[1] * sp) * R, c[2] + (nW[2] * ca + e1[2] * cp + e2[2] * sp) * R]);
        if (!q || k <= bayer(Math.round(q[0]) & 3, Math.round(q[1]) & 3) * 0.9) continue;
        vxPx(q[0], q[1], q[2] - b.R * 0.01, f.ring[ci], ci === 0 && k > 0.6);
      }
    }
  }
}

// In a gas giant: lightning all round you in the clouds.
function solBolts(dt) {
  const S = SOL, B = BALL, g = B.wasIn && !B.wasIn.gone && (B.wasIn.kind === 'giant' || B.wasIn.kind === 'giant2');
  for (let i = S.bolts.length - 1; i >= 0; i--) if ((S.bolts[i].t += dt) > S.bolts[i].dur) S.bolts.splice(i, 1);
  if (!g || Math.random() > dt * 4) return;
  const pts = [], R = Math.random;
  let x = R() * VW, y = R() * VH * 0.5, a = Math.PI / 2 + (R() - 0.5) * 1.4;
  pts.push([x, y]);
  for (let k = 0, n = 7 + R() * 7; k < n; k++) { a += (R() - 0.5) * 1.2; const L = 8 + R() * 16; x += Math.cos(a) * L; y += Math.sin(a) * L; pts.push([x, y]); }
  const bolt = { t: 0, dur: 0.16 + R() * 0.12, segs: [pts] };
  for (let k = 0; k < 2; k++) { // (a branch or two)
    const s = pts[1 + ((R() * (pts.length - 2)) | 0)], br = [s.slice()];
    let bx = s[0], by = s[1], ba = a + (R() < 0.5 ? -1 : 1) * (0.6 + R() * 0.6);
    for (let j = 0; j < 3 + R() * 3; j++) { ba += (R() - 0.5) * 1.2; const L = 6 + R() * 10; bx += Math.cos(ba) * L; by += Math.sin(ba) * L; br.push([bx, by]); }
    bolt.segs.push(br);
  }
  S.bolts.push(bolt);
  VX.flash = Math.max(VX.flash, 0.2); VX.flashCol = [214, 204, 255];
  boat.bump = Math.max(boat.bump, 0.12);
}
const BOLT_CORE = pk('#ffffff'), BOLT_GLOW = pk('#b8a8ff');
function solBoltsDraw() {
  for (const bo of SOL.bolts) {
    if (Math.sin(bo.t * 70) < -0.3) continue; // (flickering)
    for (const seg of bo.segs) for (let k = 1; k < seg.length; k++) {
      const [x0, y0] = seg[k - 1], [x1, y1] = seg[k], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
      for (let s = 0; s <= n; s++) {
        const x = x0 + (x1 - x0) * s / n, y = y0 + (y1 - y0) * s / n;
        vxPx(x - 1, y, 0, BOLT_GLOW, false); vxPx(x + 1, y, 0, BOLT_GLOW, false);
        vxPx(x, y, 0, BOLT_CORE, seg === bo.segs[0]);
      }
    }
  }
}

// ---- a world breaking up into you ---------------------------------------------------------------
// What's left of it splits into pieces of its rock, crust and all, flung apart and then drawn into
// you, worn away as they come; you swell with each. (The dash waits for the last of them.)
function solCrumbleStart(b) {
  const S = SOL, B = BALL, r = boat.len / 2, c = bodyAt(b), m = voxMass(b) * solK(b), pieces = [], n = 70;
  for (let i = 0; i < n; i++) {
    let p = null, rf = 1;
    for (let k = 0; k < 8 && !p; k++) {
      const d = vrand(), x = 0.35 + 0.65 * Math.cbrt(Math.random()), q = vadd(c, d, b.R * x);
      if (voxSolid(b, q) || k === 7) { p = q; rf = x; }
    }
    const L = voxLayer(b, rf), out = vnorm(vsub(p, c)), surf = rf > 0.9;
    pieces.push({
      p, v: vadd(vscale(out, b.R * (0.25 + Math.random() * 0.45)), vrand(), b.R * 0.1), s: b.R * (0.05 + Math.random() ** 2 * 0.11) * (surf ? 1.3 : 1),
      pal: surf && b.kind !== 'giant' && b.kind !== 'giant2' ? b.layers[0].pal : L.pal, seed: (Math.random() * 1e6) | 0, hot: L.emis > 0.3, delay: 0.25 + Math.random() * 0.7, t: 0, share: m / n,
    });
  }
  b.gone = true;
  S.crumb = { b, pieces, t: 0 };
  boat.flash = 0.5; VX.flash = Math.max(VX.flash, 0.14); VX.flashCol = b.kind === 'lava' ? [255, 160, 80] : [255, 246, 224];
  // and its own way of going: the ocean boils off in a cloud of steam; the lava world bursts; the
  // giants' gas swirls into you
  const cols = b.kind === 'ocean' ? STEAM_COLS : b.kind === 'lava' ? LAVA_COLS : b.layers[0].pal.slice(2);
  for (let i = 0; i < 260; i++) { const d = vrand(); vxPart(vadd(c, d, b.R * (0.7 + Math.random() * 0.4)), vadd(vscale(d, b.R * (0.3 + Math.random() * 0.8)), vrand(), b.R * 0.1), rpick(cols), 1 + Math.random() * 1.8, Math.random() < 0.4); }
  for (let i = 0; i < 60; i++) vxBit(vscale(vrand(), Math.min(b.R, r * 5) * (0.5 + Math.random())), rpick(b.layers[0].pal.slice(2).concat(voxLayer(b, 0.5).pal.slice(3))), 0.6 + Math.random() * 0.8, Math.random() < 0.5);
}
function solCrumble(dt) {
  const S = SOL, C = S.crumb, B = BALL, r = boat.len / 2;
  C.t += dt;
  let left = 0;
  for (const P of C.pieces) {
    if (P.done) continue;
    P.t += dt;
    const d = vsub(B.p, P.p), dl = vlen(d);
    if (P.t > P.delay) { // (drawn in, harder and harder)
      const pull = Math.min(1, (P.t - P.delay) * 1.4);
      P.v = vlerp(P.v, vscale(d, (2.5 + 5 * pull) / Math.max(dl, 1e-9) * Math.max(dl, r * 4)), 1 - Math.exp(-dt * (1 + 6 * pull)));
      P.s *= Math.exp(-dt * 0.6 * pull);
    } else P.v = vscale(P.v, Math.exp(-dt * 1.5));
    P.p = vadd(P.p, P.v, dt);
    if (dl < r * 1.1 + P.s || C.t > 3.2) {
      P.done = true;
      ballGrow(P.share, 1);
      boat.flash = Math.max(boat.flash, 0.15);
      for (let k = 0; k < 4; k++) vxBit(vscale(vsub(P.p, B.p), 0.3 + Math.random() * 0.5), rpick(P.pal.slice(2)), 0.3 + Math.random() * 0.2, true);
      continue;
    }
    left++;
  }
  if (!left) S.crumb = null;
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
  if ((S.nextSwarm -= dt) <= 0 && ahead < 4 && S.rocks.length < 70 && !B.intro && !S.dash) {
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

// Where you'll be tau s from now, along the line ahead (null past its end).
function solAhead(tau) {
  const P = BALL.path;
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
  if (n) ballGrow(n * (4 / 3) * Math.PI * gr ** 3 * 10, 1);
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
  if (S.crumb) for (const P of S.crumb.pieces) if (!P.done) vxRock(P.p, P.s, P.hot ? P.p : Lp, P.pal, P.seed);
  const R = S.ring;
  if (R && !R.B.gone) {
    const q = [0, 0, 0], cols = ['#c8a888', '#e0d0b8', '#b8d8ee', '#8a7a6a'].map(c => pk(c));
    for (let i = 0; i < R.n; i++) {
      if (R.gone[i]) continue;
      const p = vproj(solRingPos(R, i, q));
      if (p) vxPx(p[0], p[1], p[2], cols[i & 3], false);
    }
  }
  solFxDraw();
  solTail();
  // the black hole's disk, forming as the Sun pours in (bent by the hole after: ball.js)
  const c = S.col;
  if (c && BALL.hole > 0) holeDisk(BALL.p, boat.len / 2 * 0.4, c.nrm, boat.len * (1 + 4 * smooth01(COL_HOLE, COL_EAT, c.t)), 900, S.t, 1);
}
function solDrawPost() { solBoltsDraw(); }
// A marker to the world you're on, or being slung to (or, at the last, the Sun), when it's out of view.
function solDrawOver() {
  const S = SOL, B = BALL;
  if (B.intro || S.col) return;
  const best = S.to || S.prim;
  S.target = best;
  if (best && !best.gone) ballPointTo(bodyAt(best), best.R, best === S.sun ? '#ffd060' : '#7fb8ff', best === S.sun ? '#fff6d0' : '#e8f4ff', best.name);
}

// ---- the comet's tails ------------------------------------------------------------------------------
// Two of them, as a comet has, longer and brighter the nearer the Sun (and through the dash), each
// a stream of motes flowing out along it: the ion tail, straight away from the Sun, blue, in
// streamers that waver; and the dust tail, broad and warm, trailing back along your way and
// curving out away from the Sun. And a haze round you, the coma.
const TAIL_ION = PK(['#1e2c6a', '#2e56b8', '#5a94f0', '#9acaff', '#d8f0ff', '#ffffff']);
const TAIL_DUST = PK(['#4a2214', '#9a4a26', '#dc8440', '#ffc060', '#ffe8a8', '#fffbe6']);
const TAIL_N_DUST = 700, TAIL_N_ION = 420;
function solTail() {
  const S = SOL, B = BALL, r = boat.len / 2;
  if (S.col || B.pov > 0.92) return;
  const P = B.p, rho = vlen(P), away = vscale(P, 1 / rho), near = clamp((3.4 - rho / SUN_R) / 2.2, 0, 1);
  const hot = (0.55 + 0.45 * near) * (S.dash ? 1 : 0.8), e1 = vperp(away), e2 = vcross(away, e1), t = S.t;
  // the dust tail: away from the Sun too, but broad, and swept back the way you came
  const Ld = r * (10 + 30 * near), sp = vlen(B.v), back = sp > 1e-9 ? vscale(B.v, -1 / sp) : vscale(B.F, -1);
  for (let i = 0; i < TAIL_N_DUST; i++) {
    const h1 = hash01(i, 1, 7900), h2 = hash01(i, 2, 7901), h3 = hash01(i, 3, 7902), s = ((h1 + t * 0.3 * (0.6 + 0.8 * h2)) % 1) ** 1.6;
    const base = vadd(vadd(P, away, Ld * (0.06 + 0.8 * s)), back, Ld * 0.45 * s * s), a = h3 * Math.PI * 2, w = r * (0.3 + 2.6 * s) * Math.sqrt(h2);
    const b = hot * 1.15 * Math.pow(1 - s, 1.1) * (0.6 + 0.4 * h3);
    tailMote(vadd(vadd(base, e1, Math.cos(a) * w), e2, Math.sin(a) * w), b, TAIL_DUST, s < 0.12 && h2 < 0.3);
  }
  // the ion tail: straight out from the Sun, three streamers fanning a little, wavering
  const Li = r * (14 + 44 * near);
  for (let i = 0; i < TAIL_N_ION; i++) {
    const kk = i % 3, h1 = hash01(i, 4, 7903), h2 = hash01(i, 5, 7904), h3 = hash01(i, 6, 7905), s = ((h1 + t * 1.1 * (0.7 + 0.6 * h2)) % 1) ** 1.3;
    const fan = (kk - 1) * 0.08, dir = vnorm(vadd(away, vadd(vscale(e1, Math.cos(kk * 2.1 + t * 0.3)), e2, Math.sin(kk * 2.1 + t * 0.3)), fan));
    const wob = (vnoise(s * 5 - t * 2.2, kk * 7.3, 7891) - 0.5) * r * 1.8 * s, a = h3 * Math.PI * 2, w = r * (0.08 + 0.3 * s) * h2;
    const q = vadd(vadd(vadd(vadd(P, dir, r * 0.7 + Li * s), e2, wob), e1, Math.cos(a) * w), e2, Math.sin(a) * w);
    tailMote(q, hot * (kk === 1 ? 1 : 0.75) * Math.pow(1 - s, 1.1), TAIL_ION, s < 0.2 && kk === 1 && h3 < 0.5);
  }
  // the coma: a haze of motes round you
  for (let i = 0; i < 90; i++) {
    const d = vrand(), x = 1.05 + Math.random() * 0.9;
    tailMote(vadd(P, d, r * x), hot * 0.9 * (1.95 - x), Math.random() < 0.5 ? TAIL_DUST : TAIL_ION, false);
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
