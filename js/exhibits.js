'use strict';
// ---------------------------------------------------------------------------
// The Archive's exhibits (archive.js draws them): what stands on each plinth,
// built from its name or its group as a little flat-shaded model, a few times
// life size in Hall I and a model under glass by Hall IV, an orb of stars by
// Hall IX; what its tablet says; and, for a hall the record has nothing for
// (a first visit, or a run begun further on), a hall's worth made up from the
// seed as the run would have named it.
//
// Each model is built round the top of its plinth (y up, longest along x),
// within about a metre and a half; points (stars, a city's lights, the glint
// of a glass case) are drawn as single pixels over the triangles.
// ---------------------------------------------------------------------------

// ---- which hall a group goes in ---------------------------------------------------------------
const AR_HALL_KINDS = [
  ['wreck', 'flotsam', 'fish'],
  ['craft', 'kayaks', 'harbour'],
  ['island', 'gulls'],
  ['town', 'country', 'air', 'clouds'],
  ['city', 'massif', 'storms'],
  ['continent', 'ice', 'gcity', 'volcano', 'hurricane', 'satellite', 'moon'],
  ['stratum'],
  ['world', 'sun', 'belt'],
  ['stars', 'galcore'],
  ['web', 'supercluster', 'quasar', 'pulsar'],
];
const AR_FORM_HALL = [0, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9]; // (anything else, by the form that ate it)
function arHallOf(g) {
  const h = AR_HALL_KINDS.findIndex(ks => ks.includes(g.kind));
  return h >= 0 ? h : AR_FORM_HALL[clamp(g.form | 0, 0, 10)];
}

// ---- what stands on a plinth --------------------------------------------------------------------
// A thing (Halls I and II), from its name.
function arKind(name) {
  if (/^BARREL/.test(name)) return 'barrel';
  if (/^CRATE/.test(name)) return 'crate';
  if (/PLANK$/.test(name)) return 'plank';
  if (/^LIFE RING/.test(name)) return 'ring';
  if (/WHEEL/.test(name)) return 'wheel';
  if (/SPAR$/.test(name)) return 'spar';
  if (/OAR$/.test(name)) return 'oar';
  if (/BOTTLE/.test(name)) return 'bottle';
  if (/THE SHARK$/.test(name)) return 'shark';
  if (/^TUNA/.test(name)) return 'tuna';
  if (MINNOWS.includes(name)) return 'fish';
  if (/GULL$/.test(name)) return 'gull';
  if (/^BUOY/.test(name)) return 'buoy';
  if (/ROCK$|SEA STACK/.test(name)) return 'rock';
  if (/^SLOOP/.test(name)) return 'sloop';
  if (/^LAUNCH/.test(name)) return 'launch';
  if (/CANOE$/.test(name)) return 'canoe';
  if (/^KAYAK/.test(name)) return 'kayak';
  if (/RAFT$/.test(name)) return 'lograft';
  if (/ PIER$/.test(name)) return 'pier';
  if (/ DOCK$/.test(name)) return 'dock';
  return 'shroud';
}
// A whole group (Hall III on).
function arGroupModel(g) {
  const x = g.x || {};
  switch (g.kind) {
    case 'island': return g.souls > 10 ? 'island' : 'islet';
    case 'gulls': return 'gull';
    case 'air': { const s = g.samples[0] || ''; return /^BALLOON/.test(s) ? 'balloon' : /^AIRSHIP/.test(s) ? 'airship' : /^DRONE/.test(s) ? 'drone' : 'plane'; }
    case 'clouds': return 'cloud';
    case 'city': return g.souls > 500000 ? 'metro' : 'city';
    case 'storms': return 'storm';
    case 'stars': return x.sk || 'reach';
    case 'web': return x.wk || 'filament';
    default: return g.kind;
  }
}

// ---- building them ------------------------------------------------------------------------------
function arSphere(M, X, r, n, mat, squash = 1) {
  const rings = [];
  for (let k = 0; k <= n; k++) { const a = Math.PI * k / n; rings.push([Math.max(0, r * Math.sin(a)), -r * Math.cos(a) * squash]); }
  arLathe(M, X, rings, n * 2, mat, null, [0, 0]);
}
// A flat ring (both sides drawn), radius r0 to r1, in the local xz plane.
function arAnnulus(M, X, r0, r1, n, mat) {
  const f = arX(X), mf = arMat(mat);
  for (let j = 0; j < n; j++) {
    const a = j / n * AR_TAU, b = (j + 1) / n * AR_TAU;
    const P = [[r0 * Math.cos(a), 0, r0 * Math.sin(a)], [r1 * Math.cos(a), 0, r1 * Math.sin(a)], [r1 * Math.cos(b), 0, r1 * Math.sin(b)], [r0 * Math.cos(b), 0, r0 * Math.sin(b)]].map(f);
    arTri(M, P[0], P[1], P[2], mf(j), null, true); arTri(M, P[0], P[2], P[3], mf(j), null, true);
  }
}
// A glass case: a dark wooden base, iron edges, and glints on its panes.
function arCase(M, hx, h, hz) {
  arBox(M, { y: 0.05 }, hx + 0.04, 0.05, hz + 0.04, AM.dwood);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) arBox(M, { x: sx * hx, y: 0.1 + h / 2, z: sz * hz }, 0.02, h / 2, 0.02, AM.iron);
  for (const s of [-1, 1]) { arBox(M, { y: 0.1 + h, z: s * hz }, hx, 0.02, 0.02, AM.iron); arBox(M, { x: s * hx, y: 0.1 + h, z: 0 }, 0.02, 0.02, hz, AM.iron); }
  for (const s of [-1, 1]) for (let k = 0; k < 14; k++) { const u = k / 13; arPt(M, s * hx * 0.3 + (u - 0.5) * hx * 0.5, 0.2 + h * (0.35 + u * 0.4), s * (hz + 0.005), AR_PT.glint); arPt(M, s * (hx + 0.005), 0.2 + h * (0.3 + u * 0.4), (u - 0.5) * hz * 0.5, AR_PT.glint); }
}
function arPt(M, x, y, z, c) { M.pp.push(x, y, z); M.pc.push(c); }
// An orb's stand: a base, a rod, and an armillary of two iron rings round y = 1.05.
function arOrb(M, R = 0.72, rings = 2) {
  arLathe(M, {}, [[0.4, 0], [0.36, 0.08], [0.1, 0.12]], 10, AM.iron);
  arBox(M, { y: 0.2 }, 0.025, 0.12, 0.025, AM.iron);
  arTorus(M, { y: 1.05, rx: Math.PI / 2 }, R, 0.018, 24, 3, AM.gold);
  if (rings > 1) arTorus(M, { y: 1.05 }, R, 0.018, 24, 3, AM.gold);
  if (rings > 2) arTorus(M, { y: 1.05, ry: Math.PI / 2 }, R, 0.018, 24, 3, AM.gold);
}
const arStand = (M, h) => { arLathe(M, {}, [[0.3, 0], [0.26, 0.06], [0.05, 0.09]], 8, AM.iron); arBox(M, { y: h / 2 }, 0.022, h / 2, 0.022, AM.iron); };
// Points scattered by fn(R) → [x, y, z, colour], n of them.
function arScatter(M, n, R, fn) { for (let i = 0; i < n; i++) { const p = fn(R, i); if (p) arPt(M, p[0], p[1], p[2], p[3]); } }
const arGauss = R => (R() + R() + R() - 1.5) / 1.5;

function arExhibit(kind, seed, g) {
  const M = arMesh(), R = rng(seed), PI = Math.PI, x = (g && g.x) || {};
  M.pp = []; M.pc = [];
  const rod = (h) => arBox(M, { y: h / 2 }, 0.03, h / 2, 0.03, AM.iron);
  const house = (px, pz, w, d, h, ry, wall = AM.white, by = 0.1) => {
    arBox(M, { x: px, y: by + h / 2, z: pz, ry }, w, h / 2, d, wall);
    arPrism(M, { x: px, y: by + h, z: pz, ry }, [[-w - 0.01, 0], [w + 0.01, 0], [0, w * 0.9]], d * 2 + 0.02, AM.roof);
  };
  const tree = (px, py, pz, s = 1) => { arBox(M, { x: px, y: py + 0.03 * s, z: pz }, 0.008 * s, 0.03 * s, 0.008 * s, AM.dwood); arLathe(M, { x: px, y: py + 0.05 * s, z: pz }, [[0.045 * s, 0], [0, 0.13 * s]], 5, AM.grass); };
  switch (kind) {
    // ---- I: flotsam ----
    case 'barrel': {
      const ys = [0, 0.08, 0.16, 0.36, 0.42, 0.65, 0.88, 0.94, 1.14, 1.22, 1.3], rings = ys.map(y => [0.42 + 0.13 * Math.sin(PI * y / 1.3), y]);
      arLathe(M, {}, rings, 12, (k, j) => (k < 0 || k === rings.length - 1 ? AM.dwood : k === 0 || k === 3 || k === 6 || k === 9 ? AM.iron : j % 2 ? AM.wood : AM.dwood));
      break;
    }
    case 'crate':
      arBox(M, { y: 0.5 }, 0.5, 0.5, 0.5, AM.wood);
      arBox(M, { y: 0.22 }, 0.53, 0.07, 0.53, AM.dwood); arBox(M, { y: 0.78 }, 0.53, 0.07, 0.53, AM.dwood);
      for (let i = 0; i < 4; i++) arBox(M, { x: i & 1 ? 0.49 : -0.49, y: 0.5, z: i & 2 ? 0.49 : -0.49 }, 0.065, 0.5, 0.065, AM.dwood);
      break;
    case 'plank':
      arBox(M, { y: 0.06 }, 0.3, 0.06, 0.18, AM.dwood);
      arBox(M, { y: 1.05, rz: 0.1 }, 0.17, 1.0, 0.045, AM.wood);
      for (const dx of [-0.08, 0.07]) arBox(M, { x: dx * Math.cos(0.1), y: 1.05, rz: 0.1, z: 0 }, 0.015, 0.97, 0.05, AM.dwood);
      break;
    case 'ring': arTorus(M, { y: 0.66 }, 0.5, 0.15, 16, 6, i => ((i >> 1) & 1 ? AM.red : AM.white)); break;
    case 'wheel':
      arTorus(M, { y: 0.86 }, 0.55, 0.055, 18, 5, AM.dwood);
      arLathe(M, { y: 0.86, rx: PI / 2 }, [[0.12, -0.1], [0.12, 0.1]], 8, AM.dwood);
      for (let k = 0; k < 4; k++) arBox(M, { y: 0.86, rz: k * PI / 4 + 0.2 }, 0.035, 0.8, 0.035, AM.wood);
      break;
    case 'spar': arLathe(M, { y: 0.42, rz: 1.3 }, [[0.13, -1.25], [0.12, 0.5], [0.1, 1.2]], 8, AM.dwood, Array.from({ length: 8 }, () => (R() - 0.5) * 0.3)); break;
    case 'oar':
      arLathe(M, { rz: 0.12 }, [[0.045, 0], [0.045, 1.5]], 6, AM.wood);
      arBox(M, { x: -0.21, y: 1.75, rz: 0.12 }, 0.12, 0.33, 0.025, AM.wood);
      break;
    case 'bottle':
      arLathe(M, {}, [[0.2, 0], [0.22, 0.04], [0.22, 0.55], [0.18, 0.66], [0.08, 0.76], [0.065, 0.92], [0.075, 0.96]], 10, AM.glass);
      arLathe(M, { y: 0.96 }, [[0.055, 0], [0.06, 0.1]], 6, AM.dwood);
      arLathe(M, { x: 0.4, y: 0.06, rz: PI / 2, ry: 0.4 }, [[0.06, -0.22], [0.06, 0.22]], 6, AM.paper);
      break;
    case 'fish': arFish(M, 1.1, 0.19, 0.45, AM.fback, AM.fish, 0.8, 0); rod(0.62); break;
    case 'tuna': arFish(M, 1.8, 0.3, 0.5, AM.fback, AM.fish, 0.95, 1); rod(0.66); break;
    case 'shark': arFish(M, 2.6, 0.36, 0.55, AM.shark, AM.white, 1.05, 2); rod(0.7); break;
    case 'gull':
      arFish(M, 0.75, 0.15, 0.8, AM.white, AM.white, 0.95, 3);
      arLathe(M, { x: 0.4, y: 0.95, rz: -PI / 2 }, [[0.05, 0], [0, 0.16]], 5, AM.gold);
      for (const sg of [-1, 1]) arFlat(M, {}, [[0.12, 0.98, sg * 0.1], [-0.1, 0.98, sg * 0.1], [-0.35, 1.2, sg * 0.85], [0.0, 1.25, sg * 0.8]], AM.shark);
      rod(0.85);
      break;
    case 'buoy':
      arLathe(M, {}, [[0.42, 0], [0.42, 0.25], [0.36, 0.5], [0.3, 0.68], [0.22, 0.95], [0.08, 1.25]], 10, k => (k === 2 ? AM.white : AM.red));
      arLathe(M, { y: 1.25 }, [[0.07, 0], [0.07, 0.12]], 6, AM.gold);
      break;
    case 'rock':
      for (let i = 0; i < 3; i++) { const q = 0.35 + R() * 0.3; arBox(M, { x: (R() - 0.5) * 0.6, y: q * 0.8 + i * 0.25, z: (R() - 0.5) * 0.6, ry: R() * 3, rz: (R() - 0.5) * 0.8 }, q, q * 0.8, q, AM.stone); }
      break;
    // ---- II: craft ----
    case 'sloop':
      for (const s of [-1, 1]) arBox(M, { x: s * 0.5, y: 0.12 }, 0.05, 0.12, 0.2, AM.dwood);
      arFish(M, 2.2, 0.27, 1.25, AM.dwood, AM.wood, 0.42, -1);
      arBox(M, { x: 0.15, y: 1.35 }, 0.03, 0.92, 0.03, AM.dwood);
      arFlat(M, {}, [[0.11, 0.66, 0], [0.11, 2.15, 0], [-0.95, 0.7, 0]], AM.white);
      arFlat(M, {}, [[0.2, 1.95, 0], [0.2, 0.72, 0], [0.98, 0.62, 0]], AM.paper);
      break;
    case 'launch':
      for (const s of [-1, 1]) arBox(M, { x: s * 0.5, y: 0.12 }, 0.05, 0.12, 0.2, AM.dwood);
      arFish(M, 2.0, 0.3, 1.2, AM.red, AM.white, 0.44, -1);
      arBox(M, { x: 0.12, y: 0.8 }, 0.36, 0.2, 0.19, AM.white);
      arBox(M, { x: 0.12, y: 0.85 }, 0.3, 0.06, 0.2, AM.glass);
      arLathe(M, { x: -0.2, y: 0.98 }, [[0.06, 0], [0.06, 0.28]], 6, AM.red);
      break;
    case 'canoe':
      for (const s of [-1, 1]) arBox(M, { x: s * 0.55, y: 0.1 }, 0.05, 0.1, 0.16, AM.dwood);
      arFish(M, 2.4, 0.17, 1.9, AM.wood, AM.dwood, 0.33, -1);
      arBox(M, { y: 0.52, ry: 0.5, rz: 0.08 }, 0.62, 0.018, 0.018, AM.wood); arBox(M, { x: 0.55 * Math.cos(0.5), y: 0.57, z: -0.55 * Math.sin(0.5), ry: 0.5 }, 0.15, 0.012, 0.07, AM.wood);
      break;
    case 'kayak':
      for (const s of [-1, 1]) arBox(M, { x: s * 0.55, y: 0.1 }, 0.05, 0.1, 0.16, AM.dwood);
      arFish(M, 2.5, 0.14, 1.3, AM.red, AM.dwood, 0.31, -1);
      arTorus(M, { y: 0.46, rx: PI / 2 }, 0.15, 0.028, 10, 4, AM.iron);
      arBox(M, { y: 0.62, ry: 1.2 }, 0.8, 0.015, 0.015, AM.iron);
      for (const s of [-1, 1]) arBox(M, { x: s * 0.8 * Math.cos(1.2), y: 0.62, z: -s * 0.8 * Math.sin(1.2), ry: 1.2 }, 0.14, 0.01, 0.06, AM.gold);
      break;
    case 'lograft':
      for (let i = 0; i < 5; i++) arLathe(M, { z: (i - 2) * 0.17, y: 0.2, rz: PI / 2 }, [[0.085, -0.8 + R() * 0.1], [0.085, 0.8 - R() * 0.1]], 6, i % 2 ? AM.wood : AM.dwood);
      arBox(M, { y: 0.9 }, 0.025, 0.65, 0.025, AM.dwood);
      arFlat(M, {}, [[0.02, 0.5, 0], [0.02, 1.45, 0], [-0.55, 0.55, 0]], AM.cloth);
      break;
    case 'pier': case 'dock': {
      const wd = kind === 'dock' ? 0.45 : 0.28;
      arBox(M, { y: 0.56 }, 0.85, 0.04, wd, AM.wood);
      for (let i = 0; i < 6; i++) arBox(M, { x: -0.8 + 0.32 * i, y: 0.565, z: 0 }, 0.006, 0.042, wd + 0.004, AM.dwood);
      for (const px of [-0.75, 0, 0.75]) for (const s of [-1, 1]) arBox(M, { x: px, y: 0.28, z: s * (wd - 0.04) }, 0.04, 0.28, 0.04, AM.dwood);
      arLathe(M, { x: 0.62, y: 0.6, z: wd * 0.5 }, [[0.05, 0], [0.04, 0.1], [0.06, 0.13], [0, 0.15]], 6, AM.iron);
      arTorus(M, { x: -0.4, y: 0.62, rx: PI / 2 }, 0.09, 0.025, 10, 4, AM.sand);
      if (kind === 'dock') { arBox(M, { x: 0.45, y: 1.1, z: -0.2 }, 0.04, 0.5, 0.04, AM.red); arBox(M, { x: 0.2, y: 1.58, z: -0.2 }, 0.32, 0.03, 0.03, AM.red); arBox(M, { x: -0.08, y: 1.35, z: -0.2 }, 0.005, 0.22, 0.005, AM.iron); }
      else { arBox(M, { x: 0.78, y: 0.95, z: -wd * 0.6 }, 0.015, 0.36, 0.015, AM.iron); arSphere(M, { x: 0.78, y: 1.33, z: -wd * 0.6 }, 0.045, 3, AM.light); }
      break;
    }
    // ---- III: islands ----
    case 'island': case 'islet': {
      const big = kind === 'island', rs = big ? 0.92 : 0.6;
      arLathe(M, {}, [[rs, 0], [rs, 0.06]], 16, AM.sea, null, [0, 1]);
      arLathe(M, {}, [[rs * 0.84, 0.06], [rs * 0.76, 0.12]], 14, AM.sand, null, [0, 1]);
      const top = big ? 0.5 : 0.3, mound = [[rs * 0.74, 0.12], [rs * 0.62, 0.25], [rs * 0.42, top * 0.85], [rs * 0.16, top]];
      arLathe(M, {}, mound, 12, (k, j) => (k >= 2 && hash01(k, j, seed) < 0.3 ? AM.stone : AM.grass), Array.from({ length: 12 }, () => (R() - 0.5) * 0.08));
      const hAt = r => { for (let k = 0; k < mound.length - 1; k++) { const a = mound[k], b = mound[k + 1]; if (r <= a[0] && r >= b[0]) return a[1] + (b[1] - a[1]) * (a[0] - r) / (a[0] - b[0]); } return top; };
      if (big) {
        const n = clamp(Math.round(Math.log2(1 + (g ? g.souls : 200)) * 0.9), 3, 11);
        for (let i = 0; i < n; i++) { const a = R() * AR_TAU, r = rs * (0.3 + R() * 0.32); house(Math.cos(a) * r, Math.sin(a) * r, 0.045 + R() * 0.03, 0.04, 0.06 + R() * 0.05, -a, R() < 0.3 ? AM.sand : AM.white, hAt(r) - 0.03); } // (on the slope)
        const la = R() * AR_TAU, lx = Math.cos(la) * rs * 0.68, lz = Math.sin(la) * rs * 0.68;
        arLathe(M, { x: lx, y: hAt(rs * 0.68) - 0.02, z: lz }, [[0.06, 0], [0.055, 0.1], [0.05, 0.2], [0.045, 0.3], [0.04, 0.4]], 8, k => (k % 2 ? AM.red : AM.white));
        arSphere(M, { x: lx, y: hAt(rs * 0.68) + 0.43, z: lz }, 0.04, 3, AM.light);
      }
      for (let i = 0; i < (big ? 7 : 3); i++) { const a = R() * AR_TAU, r = rs * (0.2 + R() * 0.45); tree(Math.cos(a) * r, hAt(r) - 0.02, Math.sin(a) * r, big ? 1 : 1.2); }
      if (!big) for (let i = 0; i < 2; i++) { const q = 0.08 + R() * 0.08; arBox(M, { x: (R() - 0.5) * 0.5, y: 0.1 + q * 0.5, z: (R() - 0.5) * 0.5, ry: R() * 3 }, q, q * 0.7, q, AM.stone); }
      break;
    }
    // ---- IV: the country ----
    case 'town': {
      arCase(M, 0.72, 0.85, 0.72);
      arBox(M, { y: 0.11 }, 0.7, 0.012, 0.7, AM.grass);
      arBox(M, { y: 0.124 }, 0.7, 0.004, 0.05, AM.stone); arBox(M, { y: 0.125 }, 0.05, 0.004, 0.7, AM.stone);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        if (!i || !j || R() < 0.15) continue;
        const px = i * 0.24 + (R() - 0.5) * 0.04, pz = j * 0.24 + (R() - 0.5) * 0.04;
        if (R() < 0.18) { tree(px, 0.12, pz); continue; }
        house(px, pz, 0.06 + R() * 0.03, 0.05 + R() * 0.02, 0.06 + R() * 0.07, (R() < 0.5 ? 0 : PI / 2), R() < 0.2 ? AM.sand : AM.white);
        if (R() < 0.4) arPt(M, px + 0.07, 0.2, pz, AR_PT.gold);
      }
      arBox(M, { x: 0.12, y: 0.25, z: 0.12 }, 0.06, 0.14, 0.06, AM.white); arLathe(M, { x: 0.12, y: 0.39, z: 0.12 }, [[0.06, 0], [0, 0.32]], 4, AM.roof);
      break;
    }
    case 'country': {
      arCase(M, 0.72, 0.6, 0.72);
      const fm = [AM.grass, AM.sand, AM.gold, AM.grass, AM.wood];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) arBox(M, { x: i * 0.46, y: 0.112, z: j * 0.46 }, 0.21, 0.012, 0.21, pick(R, fm));
      for (let i = 0; i < 4; i++) arBox(M, { x: (i < 2 ? (i - 0.5) * 0.46 : 0), y: 0.13, z: (i < 2 ? 0 : (i - 2.5) * 0.46) }, i < 2 ? 0.012 : 0.68, 0.02, i < 2 ? 0.68 : 0.012, AM.grass);
      house(-0.46, -0.46, 0.08, 0.06, 0.07, 0.3); house(-0.3, -0.5, 0.1, 0.07, 0.09, 0.3, AM.red);
      for (let i = 0; i < 6; i++) tree(0.2 + R() * 0.45, 0.12, -0.6 + R() * 0.35, 1.2);
      for (let i = 0; i < 4; i++) arLathe(M, { x: -0.6 + R() * 0.3, y: 0.12, z: 0.3 + R() * 0.3 }, [[0.04, 0], [0.04, 0.04], [0, 0.07]], 6, AM.gold);
      break;
    }
    case 'plane':
      rod(1.0);
      arFish(M, 1.8, 0.12, 1, AM.white, AM.white, 1.08, -1);
      for (const s of [-1, 1]) {
        arFlat(M, {}, [[0.22, 1.05, 0], [-0.12, 1.05, s * 0.88], [-0.28, 1.05, s * 0.88], [-0.06, 1.05, 0]], AM.white);
        arFlat(M, {}, [[-0.66, 1.1, 0], [-0.78, 1.1, s * 0.28], [-0.86, 1.1, s * 0.28], [-0.82, 1.1, 0]], AM.white);
        arLathe(M, { x: 0.0, y: 0.98, z: s * 0.35, rz: -PI / 2 }, [[0.04, -0.1], [0.04, 0.1]], 6, AM.iron);
      }
      arFlat(M, {}, [[-0.62, 1.12, 0], [-0.8, 1.42, 0], [-0.9, 1.42, 0], [-0.86, 1.12, 0]], AM.red);
      break;
    case 'balloon':
      rod(0.42);
      arBox(M, { y: 0.52 }, 0.1, 0.09, 0.1, AM.dwood);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) arBox(M, { x: sx * 0.08, y: 0.78, z: sz * 0.08 }, 0.006, 0.18, 0.006, AM.iron);
      arLathe(M, {}, [[0.12, 0.95], [0.32, 1.06], [0.46, 1.3], [0.5, 1.56], [0.42, 1.82], [0.22, 1.97], [0, 2.0]], 12, (k, j) => (j % 4 < 2 ? AM.red : (j % 4 === 2 ? AM.white : AM.gold)));
      break;
    case 'airship':
      rod(0.9);
      arFish(M, 2.4, 0.3, 1, AM.stone, AM.white, 1.3, -1);
      for (const s of [-1, 1]) { arFlat(M, {}, [[-0.85, 1.3, 0], [-1.2, 1.3, s * 0.35], [-1.15, 1.3, 0]], AM.red); }
      arFlat(M, {}, [[-0.85, 1.32, 0], [-1.2, 1.7, 0], [-1.15, 1.32, 0]], AM.red);
      arBox(M, { x: 0.15, y: 0.95 }, 0.25, 0.06, 0.07, AM.dwood);
      break;
    case 'drone':
      rod(1.0);
      arBox(M, { y: 1.02 }, 0.1, 0.04, 0.1, AM.iron);
      for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2; arBox(M, { y: 1.03, ry: a }, 0.34, 0.015, 0.015, AM.iron); arAnnulus(M, { x: Math.cos(a) * 0.34, y: 1.07, z: -Math.sin(a) * 0.34 }, 0, 0.13, 8, AM.shark); }
      arPt(M, 0.1, 1.0, 0, AR_PT.red);
      break;
    case 'cloud':
      rod(0.9);
      for (let i = 0; i < 6; i++) arSphere(M, { x: (R() - 0.5) * 0.9, y: 1.15 + R() * 0.25, z: (R() - 0.5) * 0.4 }, 0.2 + R() * 0.18, 4, AM.white, 0.75);
      break;
    // ---- V: cities ----
    case 'city': case 'metro': {
      const metro = kind === 'metro', H = metro ? 1.25 : 0.85;
      arCase(M, 0.72, H, 0.72);
      arBox(M, { y: 0.11 }, 0.7, 0.012, 0.7, AM.iron);
      const n = metro ? 5 : 4;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const px = (i - (n - 1) / 2) * (1.3 / n), pz = (j - (n - 1) / 2) * (1.3 / n), d = Math.hypot(px, pz);
        if (metro && d < 0.28) continue;
        const w = 0.05 + R() * 0.05, h = (metro ? 0.2 : 0.1) + R() * R() * (metro ? 0.8 : 0.55) * (1 - d * 0.6), mat = pick(R, [AM.glass, AM.white, AM.stone, AM.iron]);
        arBox(M, { x: px, y: 0.12 + h / 2, z: pz }, w, h / 2, w, mat);
        for (let k = 0; k < h * 30; k++) { const f = R() * 4 | 0, u = (R() - 0.5) * 2 * w; arPt(M, px + (f === 0 ? w + 0.003 : f === 1 ? -w - 0.003 : u), 0.14 + R() * (h - 0.03), pz + (f === 2 ? w + 0.003 : f === 3 ? -w - 0.003 : u), R() < 0.7 ? AR_PT.gold : AR_PT.warm); }
      }
      if (metro) { // the arcology
        for (let k = 0; k < 5; k++) arBox(M, { y: 0.12 + k * 0.18 + 0.09 }, 0.26 - k * 0.045, 0.09, 0.26 - k * 0.045, k % 2 ? AM.glass : AM.white);
        arBox(M, { y: 1.15 }, 0.012, 0.14, 0.012, AM.iron); arPt(M, 0, 1.3, 0, AR_PT.red);
        for (let k = 0; k < 60; k++) { const lv = R() * 5 | 0, hw = 0.26 - lv * 0.045, s = R() < 0.5 ? -1 : 1, u = (R() - 0.5) * 2 * hw; arPt(M, R() < 0.5 ? s * (hw + 0.003) : u, 0.14 + lv * 0.18 + R() * 0.15, R() < 0.5 ? u : s * (hw + 0.003), AR_PT.gold); }
      }
      break;
    }
    case 'massif': {
      const peak = (px, pz, r, h, js) => {
        arLathe(M, { x: px, z: pz }, [[r, 0], [r * 0.72, h * 0.35], [r * 0.4, h * 0.72], [r * 0.12, h]], 9, (k, j) => (k >= 2 ? AM.snow : k === 1 && hash01(j, 3, seed) < 0.5 ? AM.snow : AM.stone), Array.from({ length: 9 }, () => (R() - 0.5) * js));
      };
      peak(0, 0, 0.72, 1.5, 0.25); peak(0.42, 0.25, 0.4, 0.85, 0.15); peak(-0.4, -0.2, 0.38, 0.7, 0.12);
      for (let i = 0; i < 9; i++) { const a = R() * AR_TAU, r = 0.55 + R() * 0.2; tree(Math.cos(a) * r, 0, Math.sin(a) * r, 1.3); }
      break;
    }
    case 'storm': {
      rod(0.6);
      for (let i = 0; i < 7; i++) arSphere(M, { x: (R() - 0.5) * 1.0, y: 1.3 + R() * 0.25, z: (R() - 0.5) * 0.45 }, 0.22 + R() * 0.16, 4, i % 2 ? AM.shark : AM.iron, 0.7);
      arFlat(M, {}, [[0.06, 1.18, 0.05], [0.17, 1.18, 0.05], [0.1, 0.9, 0.05], [0.0, 0.88, 0.05]], AM.light);
      arFlat(M, {}, [[0.0, 0.88, 0.05], [0.14, 0.88, 0.05], [-0.12, 0.48, 0.05]], AM.light);
      for (let i = 0; i < 26; i++) { const px = (R() - 0.5) * 0.9, pz = (R() - 0.5) * 0.4, py = 0.3 + R() * 0.8; arPt(M, px, py, pz, AR_PT.blue); arPt(M, px - 0.02, py - 0.05, pz, AR_PT.dim); }
      break;
    }
    // ---- VI: the world ----
    case 'continent': case 'ice': {
      const ice = kind === 'ice';
      arBox(M, { y: 0.05 }, 0.8, 0.05, 0.8, AM.sea);
      const n = 18, shape = Array.from({ length: n }, (_, k) => { const a = k / n * AR_TAU, r = 0.42 + 0.2 * Math.sin(a * 2 + R() * 6) * R() + R() * 0.12; return [Math.cos(a) * r, Math.sin(a) * r]; });
      if (!ice) arPrism(M, { y: 0.13, rx: PI / 2 }, shape.map(p => [p[0] * 1.08, p[1] * 1.08]), 0.06, AM.sand);
      arPrism(M, { y: ice ? 0.2 : 0.17, rx: PI / 2 }, shape, ice ? 0.2 : 0.1, ice ? AM.snow : AM.grass);
      if (!ice) {
        for (let i = 0; i < 5; i++) { const a = R() * AR_TAU, r = R() * 0.3, h = 0.1 + R() * 0.25; arLathe(M, { x: Math.cos(a) * r, y: 0.2, z: Math.sin(a) * r }, [[0.1 + R() * 0.08, 0], [0.05, h * 0.6], [0, h]], 6, k => (k >= 1 && h > 0.2 ? AM.snow : AM.stone)); }
        for (let i = 0; i < 40; i++) { const a = R() * AR_TAU, r = Math.sqrt(R()) * 0.4; arPt(M, Math.cos(a) * r, 0.225, Math.sin(a) * r, R() < 0.7 ? AR_PT.gold : AR_PT.warm); }
        for (let i = 0; i < 10; i++) { const a = R() * AR_TAU, r = Math.sqrt(R()) * 0.35; tree(Math.cos(a) * r, 0.2, Math.sin(a) * r, 0.9); }
      } else for (let i = 0; i < 9; i++) { const q = 0.06 + R() * 0.1; arBox(M, { x: (R() - 0.5) * 0.6, y: 0.3 + q * 0.4, z: (R() - 0.5) * 0.6, ry: R() * 3, rz: (R() - 0.5) * 0.4 }, q, q * 0.8, q * 1.2, R() < 0.5 ? AM.snow : AM.cyan); }
      break;
    }
    case 'gcity': {
      arLathe(M, {}, [[0.75, 0], [0.75, 0.06], [0.72, 0.09]], 16, AM.black, null, [0, 1]);
      arTorus(M, { y: 0.09, rx: PI / 2 }, 0.75, 0.02, 24, 3, AM.gold);
      const arms = 5 + (R() * 4 | 0);
      for (let i = 0; i < 520; i++) {
        let a, r;
        if (R() < 0.45) { a = (R() * arms | 0) / arms * AR_TAU + (R() - 0.5) * 0.08; r = R() * 0.68; } else { a = R() * AR_TAU; r = Math.abs(arGauss(R)) * 0.45; }
        arPt(M, Math.cos(a) * r, 0.095, Math.sin(a) * r, r < 0.15 ? AR_PT.white : R() < 0.75 ? AR_PT.gold : AR_PT.warm);
      }
      for (let i = 0; i < 9; i++) { const a = R() * AR_TAU, r = R() * 0.12, h = 0.08 + R() * 0.22; arBox(M, { x: Math.cos(a) * r, y: 0.09 + h / 2, z: Math.sin(a) * r }, 0.025, h / 2, 0.025, AM.glass); }
      break;
    }
    case 'volcano': {
      arLathe(M, {}, [[0.78, 0], [0.55, 0.3], [0.3, 0.72], [0.19, 0.86]], 12, (k, j) => (hash01(k, j, seed) < 0.2 ? AM.iron : AM.stone), null, [0, 0]);
      arLathe(M, {}, [[0.19, 0.86], [0.1, 0.74]], 12, AM.lava, null, [0, 1]);
      for (let i = 0; i < 3; i++) { const a = R() * AR_TAU, c = Math.cos(a), s = Math.sin(a); arFlat(M, {}, [[c * 0.18, 0.87, s * 0.18], [c * 0.2 - s * 0.05, 0.85, s * 0.2 + c * 0.05], [c * 0.6 - s * 0.03, 0.4, s * 0.6 + c * 0.03], [c * 0.58, 0.42, s * 0.58]], AM.lava); }
      for (let i = 0; i < 5; i++) arSphere(M, { x: (R() - 0.5) * 0.2 + i * 0.06, y: 1.05 + i * 0.13, z: (R() - 0.5) * 0.2 }, 0.1 + i * 0.03, 3, AM.iron, 0.8);
      for (let i = 0; i < 30; i++) arPt(M, (R() - 0.5) * 0.3, 0.9 + R() * 0.5, (R() - 0.5) * 0.3, R() < 0.5 ? AR_PT.gold : AR_PT.red);
      break;
    }
    case 'hurricane': {
      rod(0.95);
      const hand = x.hand || 1;
      for (let arm = 0; arm < 4; arm++) for (let k = 0; k < 14; k++) {
        const t0 = k / 14, t1 = (k + 1) / 14, a0 = arm * PI / 2 + hand * t0 * 4, a1 = arm * PI / 2 + hand * t1 * 4, r0 = 0.1 + t0 * 0.62, r1 = 0.1 + t1 * 0.62, w = 0.12 * (1 - t0 * 0.6);
        const P = [[Math.cos(a0) * r0, 0, Math.sin(a0) * r0], [Math.cos(a1) * r1, 0, Math.sin(a1) * r1], [Math.cos(a1) * (r1 + w), 0, Math.sin(a1) * (r1 + w)], [Math.cos(a0) * (r0 + w), 0, Math.sin(a0) * (r0 + w)]];
        arFlat(M, { y: 1.1, rx: -0.45 }, P, k % 3 ? AM.white : AM.snow);
      }
      arAnnulus(M, { y: 1.1, rx: -0.45 }, 0.05, 0.11, 10, AM.snow);
      break;
    }
    case 'satellite':
      rod(0.95);
      arBox(M, { y: 1.05 }, 0.14, 0.14, 0.14, AM.gold);
      for (const s of [-1, 1]) { arBox(M, { x: s * 0.24, y: 1.05 }, 0.1, 0.01, 0.01, AM.iron); arFlat(M, {}, [[s * 0.32, 1.05, -0.14], [s * 0.85, 1.05, -0.14], [s * 0.85, 1.05, 0.14], [s * 0.32, 1.05, 0.14]], AM.blue); for (let k = 1; k < 4; k++) arBox(M, { x: s * (0.32 + k * 0.13), y: 1.052, z: 0 }, 0.004, 0.004, 0.14, AM.iron); }
      arLathe(M, { y: 1.19 }, [[0.0, 0], [0.13, 0.12]], 10, AM.white, null, [0, 0]);
      arBox(M, { y: 1.3 }, 0.008, 0.1, 0.008, AM.iron); arPt(M, 0, 1.41, 0, AR_PT.red);
      break;
    case 'moon':
      arTorus(M, { y: 0.32, rx: PI / 2 }, 0.42, 0.025, 20, 3, AM.iron);
      for (let k = 0; k < 3; k++) { const a = k * AR_TAU / 3; arBox(M, { x: Math.cos(a) * 0.4, y: 0.16, z: Math.sin(a) * 0.4 }, 0.02, 0.16, 0.02, AM.iron); }
      arSphere(M, { y: 0.88 }, 0.6, 9, (k, j) => (hash01(k, j, seed) < 0.22 ? AM.iron : AM.stone));
      break;
    // ---- VII: the deep ----
    case 'stratum': {
      const L = x.layer | 0, moon = !!x.moon, cage = (r, y) => { for (let k = 0; k < 3; k++) arTorus(M, { y, ry: k * PI / 3 }, r + 0.06, 0.016, 20, 3, AM.iron); arLathe(M, {}, [[0.3, 0], [0.26, 0.06], [0.05, 0.09]], 8, AM.iron); arBox(M, { y: (y - r) / 2 }, 0.02, (y - r) / 2, 0.02, AM.iron); };
      if (L === 0) { // a core sample, in bands
        const bands = moon ? [[AM.stone, 0.1], [AM.iron, 0.25], [AM.stone, 0.2], [AM.shark, 0.35], [AM.iron, 0.3], [AM.stone, 0.3]] : [[AM.grass, 0.05], [AM.dwood, 0.14], [AM.sand, 0.12], [AM.stone, 0.26], [AM.wood, 0.1], [AM.iron, 0.3], [AM.rust, 0.25], [AM.stone, 0.2]];
        let y = 1.7; const rings = [[0.3, y]], mats = [];
        for (const [m, h] of bands) { y -= h; rings.unshift([0.3, Math.max(0, y)]); mats.unshift(m); }
        arLathe(M, {}, rings.map(r => [r[0], r[1] - rings[0][1]]), 12, (k, j) => (k < 0 ? mats[0] : k >= mats.length ? mats[mats.length - 1] : mats[k]));
      } else if ((moon && L === 1) || (!moon && L <= 2)) { // a chunk of the mantle, glowing in its cracks
        for (let i = 0; i < 6; i++) { const q = 0.2 + R() * 0.22; arBox(M, { x: (R() - 0.5) * 0.6, y: q * 0.8 + i * 0.12, z: (R() - 0.5) * 0.5, ry: R() * 3, rz: (R() - 0.5) * 0.9, rx: (R() - 0.5) * 0.6 }, q, q * 0.85, q * 0.9, (k) => (L === 2 ? (k % 3 ? AM.lava : AM.rust) : (k % 4 ? AM.rust : AM.lava))); }
        for (let i = 0; i < 24; i++) arPt(M, (R() - 0.5) * 0.9, 0.2 + R() * 1.0, (R() - 0.5) * 0.7, AR_PT.gold);
      } else { // a core, molten or white hot, in a cage
        const hot = !moon && L === 4, r = moon ? 0.38 : hot ? 0.42 : 0.55, y = 0.3 + r + 0.15;
        cage(r, y); arSphere(M, { y }, r, 7, hot ? AM.light : AM.lava);
        for (let i = 0; i < 40; i++) { const d = vrandR(R), q = r + 0.08 + R() * 0.25; arPt(M, d[0] * q, y + d[1] * q, d[2] * q, hot ? AR_PT.white : AR_PT.gold); }
      }
      break;
    }
    // ---- VIII: worlds ----
    case 'world': case 'sun': {
      const wk = kind === 'sun' ? 'sun' : x.wk || 'moon', r = kind === 'sun' ? 0.7 : x.moon ? 0.32 : wk === 'giant' ? 0.6 : wk === 'giant2' ? 0.5 : 0.42, y = 0.34 + r * 0.6;
      arTorus(M, { y: 0.34, rx: PI / 2 }, Math.min(0.5, r * 0.8), 0.022, 20, 3, AM.gold);
      for (let k = 0; k < 3; k++) { const a = k * AR_TAU / 3; arBox(M, { x: Math.cos(a) * Math.min(0.5, r * 0.8), y: 0.17, z: Math.sin(a) * Math.min(0.5, r * 0.8) }, 0.018, 0.17, 0.018, AM.gold); }
      const mat = {
        sun: () => AM.light, lava: (k, j) => (hash01(k, j, seed) < 0.45 ? AM.lava : AM.iron), moon: (k, j) => (hash01(k, j, seed) < 0.25 ? AM.iron : AM.stone),
        desert: (k, j) => (hash01(k, j, seed) < 0.3 ? AM.sand : AM.rust), giant: k => [AM.gas, AM.sand, AM.gas, AM.rust, AM.gas, AM.sand][k % 6],
        giant2: k => (k % 3 ? AM.cyan : AM.blue), ice: (k, j) => (hash01(k, j, seed) < 0.3 ? AM.cyan : AM.snow),
      }[wk] || (() => AM.stone);
      if (x.shattered) { // in pieces, round a glowing heart
        arSphere(M, { y }, r * 0.3, 4, AM.lava);
        for (let i = 0; i < 9; i++) { const d = vrandR(R), q = r * (0.75 + R() * 0.25), s = r * (0.22 + R() * 0.14); arBox(M, { x: d[0] * q, y: y + d[1] * q, z: d[2] * q, ry: R() * 3, rx: R() * 3 }, s, s * 0.8, s, mat(i, i * 3)); }
        for (let i = 0; i < 30; i++) { const d = vrandR(R), q = r * (0.5 + R() * 0.7); arPt(M, d[0] * q, y + d[1] * q, d[2] * q, AR_PT.gold); }
      } else arSphere(M, { y }, r, wk === 'giant' || wk === 'giant2' || wk === 'sun' ? 10 : 8, mat);
      if (wk === 'giant') arAnnulus(M, { y, rx: 0.4, rz: 0.2 }, r * 1.3, r * 1.85, 24, j => (j % 3 ? AM.gas : AM.sand));
      if (kind === 'sun') for (let i = 0; i < 90; i++) { const d = vrandR(R), q = r * (1.05 + R() * R() * 0.6); arPt(M, d[0] * q, y + d[1] * q, d[2] * q, R() < 0.5 ? AR_PT.gold : AR_PT.white); }
      if (kind === 'world' && g && g.souls > 0 && !x.shattered) for (let i = 0; i < 50; i++) { const d = vrandR(R); arPt(M, d[0] * r * 1.01, y + d[1] * r * 1.01, d[2] * r * 1.01, AR_PT.gold); }
      break;
    }
    case 'belt':
      arLathe(M, {}, [[0.6, 0], [0.6, 0.05]], 14, AM.iron, null, [0, 1]);
      for (let i = 0; i < 8; i++) { const a = i / 8 * AR_TAU + R() * 0.3, r = 0.35 + R() * 0.2, h = 0.4 + R() * 1.1, q = 0.07 + R() * 0.12; arBox(M, { x: Math.cos(a) * r, y: 0.05 + h / 2, z: Math.sin(a) * r }, 0.006, h / 2, 0.006, AM.iron); arBox(M, { x: Math.cos(a) * r, y: 0.05 + h + q * 0.6, z: Math.sin(a) * r, ry: R() * 3, rz: R() * 2 }, q, q * 0.7, q * 0.9, pick(R, [AM.stone, AM.rust, AM.iron])); }
      break;
    // ---- IX: stars, in orbs ----
    case 'reach': case 'arm': case 'bulge': case 'nebula': case 'globular': case 'galcore': {
      arOrb(M);
      const C = 1.05, tilt = 0.45, tl = (px, py, pz) => [px, C + py * Math.cos(tilt) - pz * Math.sin(tilt), py * Math.sin(tilt) + pz * Math.cos(tilt)];
      if (kind === 'reach') arScatter(M, 520, R, R => { const a = R() * AR_TAU, r = Math.sqrt(R()) * 0.62; return [...tl(Math.cos(a) * r, arGauss(R) * 0.03, Math.sin(a) * r), R() < 0.7 ? AR_PT.warm : AR_PT.white]; });
      if (kind === 'arm') arScatter(M, 560, R, R => { const t = R() * 4.4, r = 0.12 + t * 0.12, a = t * 1.1 + arGauss(R) * 0.18, q = R() < 0.1; return [...tl(Math.cos(a) * r, arGauss(R) * 0.025, Math.sin(a) * r), q ? AR_PT.pink : R() < 0.7 ? AR_PT.blue : AR_PT.white]; });
      if (kind === 'bulge') arScatter(M, 600, R, R => { const d = vrandR(R), q = Math.pow(R(), 0.6) * 0.5; return [d[0] * q, C + d[1] * q * 0.7, d[2] * q, R() < 0.6 ? AR_PT.gold : AR_PT.warm]; });
      if (kind === 'nebula') {
        for (let i = 0; i < 5; i++) arSphere(M, { x: (R() - 0.5) * 0.5, y: C + (R() - 0.5) * 0.35, z: (R() - 0.5) * 0.4 }, 0.16 + R() * 0.12, 4, i % 2 ? AM.pink : AM.violet, 0.8);
        arScatter(M, 160, R, R => { const d = vrandR(R), q = R() * 0.55; return [d[0] * q, C + d[1] * q * 0.7, d[2] * q, R() < 0.4 ? AR_PT.blue : R() < 0.6 ? AR_PT.white : AR_PT.pink]; });
      }
      if (kind === 'globular') arScatter(M, 640, R, R => { const d = vrandR(R), q = R() * R() * 0.5; return [d[0] * q, C + d[1] * q, d[2] * q, R() < 0.5 ? AR_PT.warm : AR_PT.gold]; });
      if (kind === 'galcore') {
        arSphere(M, { y: C }, 0.16, 6, AM.black);
        arTorus(M, { y: C, rx: PI / 2 + 0.35 }, 0.32, 0.06, 20, 4, (i, j) => (j % 2 ? AM.lava : AM.gold));
        for (const s of [-1, 1]) arLathe(M, { y: C, rx: 0.35 }, [[0.03, 0], [0.0, s * 0.62]], 6, AM.light);
        arScatter(M, 300, R, R => { const a = R() * AR_TAU, r = 0.38 + R() * 0.3; return [...tl(Math.cos(a) * r, arGauss(R) * 0.04, Math.sin(a) * r), R() < 0.5 ? AR_PT.gold : AR_PT.warm]; });
      }
      break;
    }
    // ---- X: galaxies, in orbs ----
    case 'cluster': case 'filament': case 'wall': case 'void': case 'firstlight': case 'supercluster': case 'quasar': case 'pulsar': {
      arOrb(M, 0.72, kind === 'void' ? 3 : 2);
      const C = 1.05;
      if (kind === 'cluster') {
        arScatter(M, 360, R, R => { const d = vrandR(R), q = R() * R() * 0.32; return [d[0] * q, C + d[1] * q, d[2] * q, R() < 0.6 ? AR_PT.gold : AR_PT.white]; });
        for (let f = 0; f < 6; f++) { const d = vrandR(R); arScatter(M, 40, R, R => { const t = 0.2 + R() * 0.5; return [d[0] * t + arGauss(R) * 0.02, C + d[1] * t + arGauss(R) * 0.02, d[2] * t + arGauss(R) * 0.02, AR_PT.blue]; }); }
      }
      if (kind === 'filament') { // a galaxy in an orb
        const tilt = 0.6, tl = (px, py, pz) => [px, C + py * Math.cos(tilt) - pz * Math.sin(tilt), py * Math.sin(tilt) + pz * Math.cos(tilt)];
        arScatter(M, 700, R, R => { const core = R() < 0.25, arm = R() < 0.5 ? 0 : PI, t = R() * 3.4, r = core ? Math.abs(arGauss(R)) * 0.12 : 0.08 + t * 0.17, a = core ? R() * AR_TAU : arm + t * 1.25 + arGauss(R) * 0.25; return [...tl(Math.cos(a) * r, arGauss(R) * (core ? 0.06 : 0.02), Math.sin(a) * r), core ? AR_PT.gold : R() < 0.12 ? AR_PT.pink : AR_PT.blue]; });
      }
      if (kind === 'wall') arScatter(M, 520, R, R => { const u = (R() - 0.5) * 1.2, v = (R() - 0.5) * 1.0; if (u * u + v * v > 0.36) return null; return [u, C + v, Math.sin(u * 2.4) * 0.12 + arGauss(R) * 0.03, R() < 0.5 ? AR_PT.blue : AR_PT.warm]; });
      if (kind === 'void') arScatter(M, 40, R, R => { const d = vrandR(R), q = 0.66 + R() * 0.05; return [d[0] * q, C + d[1] * q, d[2] * q, AR_PT.dim]; });
      if (kind === 'firstlight') {
        const rings = []; for (let k = 0; k <= 6; k++) { const a = 0.3 + k * 0.13; rings.push([0.6 * Math.sin(a), C - 0.6 * Math.cos(a) + 0.35]); }
        arScatter(M, 900, R, R => { const th = R() * AR_TAU, ph = 0.5 + R() * 0.9, q = 0.62; const n = vnoise(th * 3, ph * 6, seed & 1023); return [Math.cos(th) * Math.sin(ph) * q, C + Math.cos(ph) * q * 0.9, Math.sin(th) * Math.sin(ph) * q, n < 0.4 ? AR_PT.red : n < 0.6 ? AR_PT.warm : AR_PT.gold]; });
      }
      if (kind === 'supercluster') {
        const nodes = Array.from({ length: 7 }, () => { const d = vrandR(R), q = 0.15 + R() * 0.45; return [d[0] * q, C + d[1] * q, d[2] * q]; });
        for (const nd of nodes) arScatter(M, 70, R, R => { const d = vrandR(R), q = R() * R() * 0.09; return [nd[0] + d[0] * q, nd[1] + d[1] * q, nd[2] + d[2] * q, AR_PT.gold]; });
        for (let i = 0; i < nodes.length; i++) { const a = nodes[i], b = nodes[(i + 1 + (R() * 3 | 0)) % nodes.length]; arScatter(M, 40, R, R => { const t = R(); return [a[0] + (b[0] - a[0]) * t + arGauss(R) * 0.015, a[1] + (b[1] - a[1]) * t + arGauss(R) * 0.015, a[2] + (b[2] - a[2]) * t + arGauss(R) * 0.015, AR_PT.blue]; }); }
      }
      if (kind === 'quasar') {
        arSphere(M, { y: C }, 0.07, 4, AM.light);
        arTorus(M, { y: C, rx: PI / 2 + 0.25 }, 0.18, 0.04, 16, 4, (i, j) => (j % 2 ? AM.gold : AM.light));
        for (const s of [-1, 1]) arLathe(M, { y: C, rx: 0.25 }, [[0.035, 0], [0.012, s * 0.68]], 6, AM.light);
        arScatter(M, 120, R, R => { const s = R() < 0.5 ? -1 : 1, t = R() * 0.7; return [arGauss(R) * 0.03, C + s * t * Math.cos(0.25), s * t * Math.sin(0.25) + arGauss(R) * 0.03, AR_PT.blue]; });
      }
      if (kind === 'pulsar') {
        arSphere(M, { y: C }, 0.09, 5, AM.cyan);
        for (const s of [-1, 1]) arFlat(M, { y: C, rz: 0.5 }, [[0, 0, 0], [-0.07, s * 0.66, 0], [0.07, s * 0.66, 0]], AM.light);
        arScatter(M, 60, R, R => { const a = R() * AR_TAU, r = 0.2 + R() * 0.4; return [Math.cos(a) * r, C + arGauss(R) * 0.05, Math.sin(a) * r, AR_PT.cyan]; });
      }
      break;
    }
    case 'boat': arFish(M, 2.3, 0.3, 1.5, AM.wood, AM.dwood, 0.4, -1); break;
    default:
      arLathe(M, {}, [[0.62, 0], [0.58, 0.35], [0.5, 0.85], [0.32, 1.3], [0.1, 1.55], [0, 1.6]], 7, AM.cloth);
  }
  return M;
}
// A fish (or a gull's body, or a hull): a spindle along x, nose at +x; its back one colour, its belly
// another; fins by kind (0 a small fish, 1 a tuna, 2 a shark, 3 none, -1 a hull: no fins).
function arFish(M, len, h, w, back, belly, y, fins) {
  const us = [0, 0.12, 0.35, 0.6, 0.78, 0.92, 1], rs = [0.05, 0.14, 0.4, 0.5, 0.45, 0.28, 0];
  const sides = 10, mat = (k, j) => (Math.cos(((j + 0.5) / sides) * AR_TAU) < -0.15 ? back : belly);
  arLathe(M, { y, rz: -Math.PI / 2, sz: w }, us.map((u, k) => [rs[k] * h * 2, (u - 0.5) * len]), sides, mat);
  if (fins < 0 || fins === 3) return;
  const tx = -len / 2, up = fins === 2 ? 1.5 : 1;
  arFlat(M, {}, [[tx + 0.03, y, 0], [tx - len * 0.2, y + h * 1.3 * up, 0], [tx - len * 0.12, y, 0], [tx - len * 0.18, y - h * 1.1, 0]], back);
  arFlat(M, {}, [[-len * 0.08, y + h * 0.9, 0], [len * 0.1, y + h * 0.9, 0], [-len * 0.14, y + h * (fins === 2 ? 2.1 : 1.6), 0]], back);
  if (fins === 2) for (const sg of [-1, 1]) arFlat(M, {}, [[len * 0.12, y - h * 0.4, sg * h * w * 0.8], [-len * 0.02, y - h * 0.5, sg * h * w], [-len * 0.06, y - h * 1.2, sg * h * 2.2]], back);
}
function vrandR(R) { const z = R() * 2 - 1, a = R() * AR_TAU, s = Math.sqrt(1 - z * z); return [Math.cos(a) * s, z, Math.sin(a) * s]; }

// ---- the tablets ----------------------------------------------------------------------------------
const AR_AWARE = ['THE {P} NEVER SAW YOU COMING', 'THE {P} HAD HEARD RUMOURS OF YOU', 'THE {P} WERE PREPARING FOR YOU', 'THE {P} HAD MADE THEIR PEACE WITH YOU'];
const AR_FAR = 'THE LIGHT OF YOUR EARLIER FEASTS WAS STILL ON ITS WAY TO THEM';
// What they said out here (the Witnesses' space lines, for the tablets only so far), by awareness.
const AR_SPACE_LINES = {
  continent: [['THE SEA IS GOING THE WRONG WAY'], ['WE CAN SEE IT FROM THE BEACH', 'IT ATE {PREV}. ALL OF IT'], ['TO THE HILLS! THE HILLS ARE GOING TOO', 'WE NEVER FINISHED THE BRIDGE'],
    ['TELL THE OTHER CONTINENT WE\'RE SORRY', 'THE WHOLE COAST IS SINGING {CHANT}', 'WE LEFT THE LIGHTS ON FOR YOU', 'ANYWAY, ABOUT {OBS}...']],
  ice: [['COLD UP HERE. COLDER NOW', 'THE PENGUINS FIRST, PLEASE', 'STATION 4 TO BASE: THE ICE IS LIFTING']],
  gcity: [['{PLACE} IS LEAVING THE MAP'], ['IT\'S ON EVERY CHANNEL'], ['EVACUATE TO WHERE?'], ['{PLACE} WAS NEVER THIS FAMOUS', 'SO LONG, {PLACE}', 'O7 O7 O7', 'WE BUILT YOU A TEMPLE. YOU ATE IT']],
  volcano: [['IT WAS DUE TO GO ANYWAY', 'THE MOUNTAIN IS TAKING ITS FIRE WITH IT']],
  hurricane: [['THE EYE IS LOOKING BACK', 'STORM CHASER HERE: IT CHASED BACK']],
  satellite: [['GROUND CONTROL, WE ARE BEING EATEN', 'SIGNAL... SIGNAL...', 'THE VIEW FROM UP HERE IS ALL {YOU}']],
  moon: [['THE MOONBASE CREW SAYS HELLO', 'WE CAN SEE THE WHOLE THING FROM HERE', 'IT\'S PULLING US IN. IT\'S PULLING US DOWN']],
  stratum: [['DRILL CREW 7: WE HIT SOMETHING', '(THE DEEP SAYS NOTHING)', 'IT\'S WARM DOWN HERE. IT WAS']],
  world: [['A QUIET EVENING ON {PLACE}', 'THE SKY LOOKS WRONG TONIGHT'], ['OUR TELESCOPES SAW YOU COMING', 'IT ATE THE OLD WORLD. WE WATCHED'], ['WE BUILT ARKS. YOU ATE THE ARKS', 'TO THE OUTER MOONS!'],
    ['WE WATCHED YOU EAT OUR SISTER WORLD', 'THE {PEOPLE} WELCOME YOU', 'WE NAMED A STAR AFTER YOU']],
  dead: [['WE LEFT BEFORE YOU CAME', 'SOMETHING WILL COME FOR THE WORLDS', 'WE SAW YOU LAST TIME', 'IT ALWAYS STARTS WITH A RAFT']],
  stars: [['A QUIET NIGHT IN {PLACE}', 'ANYWAY, ABOUT {OBS}...', 'THE STARS LOOK WRONG TONIGHT', 'WHO TURNED OFF THE SKY'], ['THEY SAY A BOAT ATE A STAR', 'IS THE SKY SMALLER?'], ['THE ARKS ARE READY'], ['O7']],
  web: [['{PLACE} (4 BN): A QUIET DAY', 'WE BUILT A TEMPLE TO THE STARS', 'ANYWAY, ABOUT {OBS}...', 'WHO PUT OUT THE NEXT GALAXY OVER'], ['THEY SAY SOMETHING IS EATING THE SKY'], ['WE BUILT A TEMPLE TO THE BOAT'], ['O7']],
};
function arFmtBig(n) {
  n = Math.round(n);
  if (n >= 1e15) return fmtN(n / 1e15) + ' QUADRILLION';
  if (n >= 1e12) return (n / 1e12).toFixed(n < 1e13 ? 1 : 0) + ' TRILLION';
  if (n >= 1e9) return (n / 1e9).toFixed(n < 1e10 ? 1 : 0) + ' BILLION';
  if (n >= 1e7) return (n / 1e6).toFixed(0) + ' MILLION';
  return fmtN(n);
}
// A line for a group that kept none (the sea's kept theirs), from its people, seeded by the group.
function arSpaceLine(g, C, i) {
  const x = g.x || {}, set = g.kind === 'world' && x.dead ? AR_SPACE_LINES.dead : AR_SPACE_LINES[g.kind] || (g.kind === 'galcore' || g.kind === 'supercluster' || g.kind === 'quasar' || g.kind === 'pulsar' || g.kind === 'sun' || g.kind === 'belt' ? null : AR_SPACE_LINES.stars);
  if (!set) return null;
  const R = rng(strHash(g.key + '#' + i, 31)), lines = set[Math.min(g.aware | 0, set.length - 1)];
  const text = pick(R, lines).replace(/\{(\w+)\}/g, (m, k) => ({ PLACE: g.name.replace(/^THE /, ''), PEOPLE: C.people, OBS: C.obs, YOU: (YOU_WORDS[(STAGES[g.form] || STAGES[0]).def] || 'THING'), CHANT: REC.name || 'BIGGEST OF BOATS', PREV: 'THE OLD WORLD' })[k] ?? m);
  const user = g.kind === 'stratum' ? '' : g.kind === 'world' && x.dead ? 'THE OLD RECORDS' : handle(C, g.key + '#' + i, g.kind === 'gcity' || g.kind === 'stars' || g.kind === 'web' ? 'city' : 'land');
  return [user, text];
}
function arTabletLines(e) {
  const g = e.g, x = g.x || {}, [ccx, ccy] = String(g.ck || '0,0').split(',').map(Number), C = culture(ccx || 0, ccy || 0), out = [];
  const youW = YOU_WORDS[(STAGES[g.form] || STAGES[0]).def] || 'RAFT', P = C.people, k = g.kind;
  out.push({ s: e.s, title: true });
  const from = {
    wreck: 'FROM THE ' + g.name, flotsam: 'ADRIFT OFF ' + C.name, fish: 'OF THE WATERS OF ' + C.name, gulls: 'OF THE SKIES OF ' + C.name,
    craft: 'ONE OF THE ' + g.name, kayaks: 'OF THE ' + g.name, harbour: 'FROM THE HARBOUR OF ' + g.name,
    island: 'AN ISLAND OF THE ' + P, town: 'A TOWN OF THE ' + P, country: 'THE FARMS AND FIELDS OF THE ' + P, air: 'WHAT FLEW IN THE ' + g.name, clouds: 'THE WEATHER OVER THE ' + P,
    city: 'A CITY OF THE ' + P, massif: 'A MOUNTAIN OF THE ' + P + '\'S LAND', storms: 'THE STORMS OF THE OLD WORLD',
    continent: 'A CONTINENT OF THE OLD WORLD, HOME OF THE ' + P, ice: 'THE ICE AT THE ' + (/NORTH/.test(g.name) ? 'TOP' : 'BOTTOM') + ' OF THE OLD WORLD', gcity: 'A CITY OF THE ' + P + ', SEEN FROM ORBIT',
    volcano: 'A VOLCANO IN THE LAND OF THE ' + P, hurricane: 'A HURRICANE OVER THE LAND OF THE ' + P, satellite: 'IN ORBIT ROUND THE OLD WORLD', moon: 'THE OLD WORLD\'S MOON',
    stratum: x.moon ? 'THE INSIDES OF THE MOON' : 'THE INSIDES OF THE OLD WORLD',
    world: 'THE ' + (x.what || 'WORLD') + (x.moon ? ', A MOON OF THE SUN\'S WORLDS' : ' OF THE SUN'), sun: 'THE STAR AT THE HEART OF IT ALL', belt: 'THE ROCKS BETWEEN THE WORLDS',
    stars: 'OF THE GALAXY', galcore: 'THE BLACK HOLE AT THE GALAXY\'S HEART',
    web: 'OF THE COSMIC WEB', supercluster: 'WHERE THE FILAMENTS MEET', quasar: 'A QUASAR, BLAZING TWIN JETS', pulsar: 'A PULSAR, SWEEPING ITS BEAMS LIKE A LIGHTHOUSE',
  }[k] || 'OF ' + g.name;
  if (e.s !== from) out.push({ s: from });
  // what they knew of you
  if (k === 'stars' || k === 'web') { if (!g.aware) out.push({ s: AR_FAR }); else out.push({ s: AR_AWARE[1].replace('{P}', 'PEOPLE THERE') }); }
  else if (k === 'world') out.push({ s: x.dead ? 'LONG DEAD: ITS RUINS SPEAK THROUGH OLD RECORDS' : AR_AWARE[clamp(g.aware | 0, 0, 3)].replace('{P}', P) });
  else if (!['stratum', 'sun', 'belt', 'galcore', 'supercluster', 'quasar', 'pulsar', 'storms', 'clouds', 'satellite'].includes(k)) out.push({ s: AR_AWARE[clamp(g.aware | 0, 0, 3)].replace('{P}', P) });
  out.push({ s: 'TAKEN BY THE ' + youW + ', ' + fmtTime(g.t || 0) + ' INTO THE RUN' });
  // how much of it
  const n = g.n | 0;
  if (e.each && n > 1) out.push({ s: 'ONE OF ' + n + (k === 'fish' ? ' FISH YOU ATE THERE' : ' THINGS YOU TOOK') });
  else if (k === 'stratum' && x.share) out.push({ s: 'YOU CARVED OUT ' + Math.round(x.share * 100) + '% OF IT' });
  else if (k === 'world') out.push({ s: x.shattered ? 'YOU PUNCHED THROUGH IT, AND IT SHATTERED, AND FELL INTO YOU' : 'YOU PUNCHED THROUGH IT ' + (x.punches > 1 ? x.punches + ' TIMES' : 'ONCE') });
  else if (k === 'sun') out.push({ s: 'YOU COLLAPSED INSIDE IT, AND ATE IT FROM WITHIN' });
  else if (k === 'galcore') out.push({ s: 'YOU CIRCLED EACH OTHER, AND BECAME ONE' });
  else if (k === 'stars') out.push({ s: fmtN(n) + (n === 1 ? ' CLOUD' : ' CLOUDS') + ' OF STARS' });
  else if (k === 'web') out.push({ s: fmtN(n) + (n === 1 ? ' CLOUD' : ' CLOUDS') + ' OF GALAXIES' });
  else if (k === 'belt' && n > 1) out.push({ s: n + ' ROCKS' });
  else if (k === 'satellite' && n > 1) out.push({ s: n + ' SATELLITES' });
  else if (k === 'supercluster') out.push({ s: 'SWALLOWED WHOLE: SPACETIME RANG WITH IT' });
  else if ((k === 'town' || k === 'country') && n > 1) out.push({ s: n + ' STREETS AND FIELDS OF IT' });
  if (g.souls > 0) out.push({ s: arFmtBig(g.souls) + (g.souls === 1 ? ' SOUL' : ' SOULS') + ' WENT WITH ' + (g.n > 1 && e.each ? 'THEM' : 'IT') });
  // what they said
  const lines = (g.lines || []).slice(), notes = lines.filter(l => l[0] === 'A NOTE'), talk = lines.filter(l => l[0] !== 'A NOTE');
  if (!talk.length) { const L = arSpaceLine(g, C, e.i | 0); if (L) talk.push(L); }
  if (e.kind === 'bottle' && notes.length) { out.push({ gap: true }, { s: 'THE NOTE INSIDE:' }, { s: notes[0][1], quote: true }); }
  else if (talk.length) { const L = talk[(e.i | 0) % talk.length]; out.push({ gap: true }, { s: L[0] ? '"' + L[1] + '"' : L[1], quote: true }); if (L[0]) out.push({ s: '- ' + L[0], right: true }); }
  return out;
}

// ---- a hall's worth, made up ----------------------------------------------------------------------
// For a hall the record has nothing for: what the run would have named there, from the seed.
function arDemoGroups(h) {
  const groups = [], R = rng(ihash(3 + h, 5, 9960)), rnd = Math.random;
  Math.random = R; // (what they say, too, from the seed)
  try { arDemoFill(h, groups, R); } finally { Math.random = rnd; }
  return groups.sort((a, b) => a.t - b.t);
}
function arDemoFill(h, groups, R) {
  const T0 = [0, 60, 180, 360, 600, 1000, 1500, 2000, 2600, 3300][h], F = [0, 1, 3, 4, 5, 6, 7, 8, 9, 10][h];
  const put = (T, t, n = 1, form = F) => {
    let g = groups.find(q => q.key === T.group[0]);
    if (!g) { g = { key: T.group[0], kind: T.group[1], name: T.group[2], ck: T.C.key, form, t, n: 0, souls: 0, aware: Math.min(3, h >> 1), samples: [], lines: [], x: 0 }; groups.push(g); }
    g.n += n; g.souls += T.souls * n;
    if (T.name && !g.samples.includes(T.name) && (g.samples.length < 8 || T.name === 'MESSAGE BOTTLE')) g.samples.push(T.name);
    if (T.talk && g.lines.length < 3 && (T.talk[0] === 'bottle' || R() < 0.7)) {
      if (T.talk[0] === 'bottle') g.lines.push(['A NOTE', pick(R, NOTES)]);
      else { const L = witnessLine(T, g, g.aware, T.talk[0]); g.lines.push([L.user, L.text]); }
    }
    return g;
  };
  const add = (kind, x, y, o, t) => put(describe(kind, x, y, o), t);
  const sp = (T, t, n = 1) => { let g = groups.find(q => q.key === T.key); if (!g) { g = { key: T.key, kind: T.kind, name: T.name, ck: T.C.key, form: F, t, n: 0, souls: 0, aware: T.aware, samples: T.sample ? [T.sample] : [], lines: [], x: T.x || 0 }; groups.push(g); } g.n += n; g.souls += T.souls * n; return g; };
  const X0 = 30000 + h * 47000, Y0 = 21000;
  switch (h) {
    case 0: {
      const subs = ['barrel', 'plank', 'bottle', 'crate', 'ring', 'wheel', 'barrel', 'spar', 'crate', 'oar'];
      for (let w = 0; w < 2; w++) for (let k = 0; k < 5; k++) add('part', 40 + w * 30, 20, { id: 'w' + (w + 3) + ',' + (w + 1) + ',' + k, sub: subs[w * 5 + k] }, 8 + w * 40 + k * 4);
      for (let k = 0; k < 7; k++) add('fish', 60, 30, { seed: 100 + k }, 30 + k * 6);
      add('bigfish', 60, 30, { seed: 77, sub: 'shark' }, 70);
      break;
    }
    case 1: {
      ['sail', 'canoe', 'motor', 'raft'].forEach((k, i) => add(k, X0, Y0, { seed: 200 + i }, T0 + i * 9));
      for (let i = 0; i < 3; i++) add('kayak', X0 + 20000, Y0, { seed: 300 + i }, T0 + 40 + i * 3);
      add('pier', X0, Y0, { id: 'i7:p1' }, T0 + 60); add('buoy', X0, Y0, { id: 'i7:b2' }, T0 + 62); add('moored', X0, Y0, { id: 'i7:m1', sub: 'sail' }, T0 + 64); add('rock', X0, Y0, { id: 'i7:r1' }, T0 + 66);
      add('dock', X0 + 9000, Y0 + 9000, { id: 'i9:d1' }, T0 + 90); add('moored', X0 + 9000, Y0 + 9000, { id: 'i9:m2', sub: 'motor' }, T0 + 92);
      break;
    }
    case 2: {
      for (let i = 0; i < 6; i++) add('island', X0 + i * 6000, Y0 + (i % 2) * 7000, { id: 'i' + (40 + i), city: i % 3 !== 1, r: 60 + R() * 180 }, T0 + i * 25);
      for (let i = 0; i < 3; i++) add('bird', X0, Y0, { seed: 500 + i }, T0 + 30 + i);
      break;
    }
    case 3: {
      for (let i = 0; i < 5; i++) { const C = cultureAt(X0 + i * 9000, Y0); put({ C, group: ['town:d' + i, 'town', placeName(C, 'town' + i)], souls: 40 + (R() * 160 | 0), name: null, talk: ['town', 1, 1] }, T0 + i * 30, 20 + (R() * 60 | 0)); }
      for (let i = 0; i < 2; i++) { const C = cultureAt(X0 + i * 15000, Y0 + 9000); put({ C, group: ['country:' + C.key, 'country', 'COUNTRYSIDE OF ' + C.name], souls: 3, name: null, talk: ['country', 1, 1] }, T0 + 20 + i * 50, 30 + (R() * 40 | 0)); }
      add('plane', X0, Y0, { seed: 600 }, T0 + 40); add('balloon', X0 + 20000, Y0, { seed: 601 }, T0 + 70); add('airship', X0 + 40000, Y0, { seed: 602 }, T0 + 100);
      add('cloud', X0, Y0, { id: 'c1' }, T0 + 120);
      break;
    }
    case 4: {
      for (let i = 0; i < 4; i++) add('city', X0 + i * 9000, Y0, { id: 'c' + (70 + i), metro: i === 1 }, T0 + i * 40);
      for (let i = 0; i < 2; i++) add('massif', X0 + i * 9000, Y0 + 9000, { id: 'm' + i }, T0 + 30 + i * 60);
      add('storm', X0, Y0, { seed: 700 }, T0 + 80);
      break;
    }
    case 5: {
      for (let i = 0; i < 4; i++) { const g = sp(spaceThing('continent', i, { x: X0 + i * 20000, y: Y0, km2: 6000 + R() * 30000 }), T0 + i * 50); g.souls += Math.round((g.x.km2 || 10000) * 40); }
      sp(spaceThing('ice', 0, { x: X0, y: Y0, north: true }), T0 + 70); sp(spaceThing('ice', 1, { x: X0, y: Y0, north: false }), T0 + 160);
      for (let i = 0; i < 3; i++) sp(spaceThing('gcity', i, { x: X0 + i * 9000, y: Y0 + 9000 }), T0 + 20 + i * 45);
      sp(spaceThing('volcano', 0, { x: X0, y: Y0 }), T0 + 90); sp(spaceThing('hurricane', 0, { x: X0 + 9000, y: Y0, hand: 1 }), T0 + 110);
      const s = sp(spaceThing('satellite', 0, { x: X0, y: Y0 }), T0 + 40, 4); s.samples = [0, 1, 2].map(i => spaceThing('satellite', i, { x: X0, y: Y0 }).sample);
      sp(spaceThing('moon', 0), T0 + 220);
      break;
    }
    case 6: {
      STRATA.forEach((_, i) => { const g = sp(spaceThing('stratum', 'p' + i, { layer: i }), T0 + i * 40); g.x = Object.assign({}, g.x, { share: Math.round((0.4 + R() * 0.6) * 100) / 100 }); });
      MOON_STRATA.forEach((_, i) => { const g = sp(spaceThing('stratum', 'm' + i, { layer: i, moon: true }), T0 + 30 + i * 40); g.x = Object.assign({}, g.x, { share: Math.round((0.2 + R() * 0.7) * 100) / 100 }); });
      break;
    }
    case 7: {
      let t = T0;
      SOL_WORLDS.forEach((w, wi) => {
        const one = (b, idx, moon) => { const g = sp(spaceThing('world', b.name, { idx, wk: b.kind, what: b.name, moon }), t += 20); g.x = Object.assign({}, g.x, { punches: 1 + (R() * 3 | 0), shattered: R() < 0.6 ? 1 : 0 }); };
        one(w, wi * 4, false);
        (w.moons || []).forEach((m, mi) => one(m, wi * 4 + 1 + mi, true));
      });
      sp(spaceThing('belt', 0), T0 + 30, 40 + (R() * 80 | 0)); sp(spaceThing('sun', 0), t + 30);
      break;
    }
    case 8: {
      [1, 1, 0, 3, 4, 3, 2].forEach((k, i) => sp(spaceThing('stars', k + ':' + i, { k, sec: i }), T0 + i * 25, 2000 + (R() * 18000 | 0)));
      sp(spaceThing('galcore', 0), T0 + 220);
      break;
    }
    case 9: {
      [1, 0, 2, 1, 3, 4].forEach((k, i) => sp(spaceThing('web', k + ':' + (i * 9), { k, cell: i * 9 }), T0 + i * 25, 1000 + (R() * 20000 | 0)));
      sp(spaceThing('supercluster', 3, { idx: 3 }), T0 + 60); sp(spaceThing('quasar', 1, { idx: 1 }), T0 + 100); sp(spaceThing('pulsar', 2, { idx: 52 }), T0 + 130);
      break;
    }
  }
}
