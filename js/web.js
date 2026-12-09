'use strict';
// ---------------------------------------------------------------------------
// The end (form 11), realm 'web': the cosmic web, in 3D, in millions of light-
// years (Mly). The whole observable universe, a ball 93 billion light-years
// across: great dark voids, and round them a gossamer web of sheets and
// filaments of galaxies, knotted into superclusters where the filaments meet;
// quasars blazing twin jets out of the biggest, pulsars sweeping their beams
// round like lighthouses, and at the very edge the first light (the cosmic
// microwave background), glowing faintly warm. A hundred and fifty thousand
// clouds of galaxies in all, over the glow of the rest.
//
// You're on rails, as in the galaxy (ball.js): an orbit round the middle of it
// all, its pull about as strong all the way out. Down is toward the middle, so
// it's like flying over a world: speed up or slow down to swing out wider or
// dive in deeper; aim left and right and your orbit swings round under you, so
// you can reach any of it. You're a warp in spacetime, bending the web round
// you and dragging it round with you, and everything within your reach is torn
// in: into your accretion disk, which you swallow from only so fast (as in the
// galaxy). Your disk grows as you do, from a wisp to a terrifying wheel of
// violet fire with jets that blaze across the universe. Swallow a supercluster
// whole and spacetime rings with it; swallow a quasar or a pulsar and the
// crescendo comes sooner (a marker at the edge points to the nearest quasar).
// The camera pulls back as you grow until it takes in the whole universe,
// turning slowly, with you zipping round inside it.
// Full grown (or after WEB_T s, whatever you do: it all pours into you), the
// camera takes in the whole universe one last time; then it all implodes into
// you and leaves a single point of light. The camera falls into the point
// until all is white, and then: the Archive (archive.js).
// ---------------------------------------------------------------------------

const WEB = {
  on: false, t: 0, n: 0, pos: null, col: null, kind: null, alive: null, grid: null, nodes: null, fils: null, qs: null, ps: null,
  acc: null, glo: null, tmp: null, wtmp: null, grow: null, bt: null, tab: null, disk: 0, feed: 0, eaten: 0, sc: 0, world: null, end: null, last: null,
  wide: 0, up: null, camD: 1, expo: 0, meanS: 0, nrm: [0, 1, 0], waves: [], a0: 0, at: null,
};
const UNI_R = 46500;                              // the edge of the observable universe (Mly): 93 billion light-years across
const WEB_NC = 8, WEB_CS = 2 * UNI_R / WEB_NC;    // the voids: about one to each cell of a grid this many cells a side (Mly a cell)
const WEB_GC = 40, WEB_GS = 2 * UNI_R / WEB_GC;   // the grid that finds the clouds near you (cells a side, Mly a cell)
// clouds of galaxies of each kind: 0 in superclusters and clusters (where filaments meet),
// 1 along the filaments, 2 in the sheets between them, 3 out in the voids, 4 the first light at the edge
const WEB_COUNT = [26000, 88000, 30000, 3000, 7000];
const WEB_COLS = [[1, 0.84, 0.6], [0.5, 0.78, 1], [0.58, 0.46, 1], [0.72, 0.56, 1], [1, 0.5, 0.3]];
const WEB_SHINE = [1, 0.75, 0.42, 0.6, 0.3];
const WEB_WORTH = [1.6, 1, 0.7, 1, 0];
const WEB_BITS = WEB_COLS.map(c => pk(rgbHex(c[0] * 255 | 0, c[1] * 255 | 0, c[2] * 255 | 0)));
const WEB_R = 10000;                              // the well's measure (Mly)...
const WEB_V0 = 6500, WEB_RC = 5000;               // ...its pull: a circular orbit goes this fast (Mly/s) all the way out, softened within WEB_RC of the middle
const WEB_APO = [1.1, 4.0], WEB_APO0 = 3.0;       // how far out your orbit may swing, and where it starts (in WEB_R)
const WEB_CHASE = 12, WEB_VIEW = 5000;            // the camera hangs this many of your radii behind you, but never nearer than this (Mly)
const WEB_PITCH = 0.5;                            // looking down on your way at this angle (rad)
const WEB_WIDE = [0.55, 0.95];                    // grown this far, the camera swings out to take in the whole universe, turning slowly
const WEB_T = 150;                                // it all pours into you anyway: full grown by this long (s), whatever you do
const WEB_PER = 40000;                            // a cloud is worth this much length² (Mly²), times its kind's worth
const WEB_EAT = 0.09;                             // you swallow at most this share of your length² a second...
const WEB_DISK = 1.5;                             // ...and your disk holds at most this many of you
const WEB_HZ = 0.22;                              // your horizon, of your reach
const WEB_Q = 0.04, WEB_P = 0.012;                // a quasar, a pulsar: this much further through the stage at one go
const WEB_EXPO = 0.9;                             // the exposure...
const WEB_BRIGHT = 2;                             // ...turned down where the light (each lit pixel's on average) is brighter than this
const WEB_END = { look: 6, implode: 9.5, point: 12.5, zoom: 15.3, white: 16.3 };
// the light, posterised along three ramps (dark → bright): the clusters' gold, the filaments' sea, the violet of the sheets and of you
const WEB_RAMPS = [
  ['#120c0a', '#2e2018', '#5a4030', '#9a7450', '#d8b07a', '#f8e4b8', '#fffaf0'],
  ['#050c1c', '#0c1e40', '#143a70', '#1f62a4', '#3c98cc', '#8ad4ee', '#e8fbff'],
  ['#0e0618', '#260c40', '#44146e', '#7032c0', '#a868ec', '#dcb0ff', '#fbf2ff'],
].map(r => r.map(h => pk(h)));
const WEB_DARK = pk('#020208');
// (the tone curve, (1 - e^-(x/3)^0.55) of seven steps, tabulated by the square root of x)
const WEB_TONE = new Float32Array(1024).map((_, i) => (1 - Math.exp(-Math.pow((i / 128) ** 2 / 3, 0.55))) * 7);

// ---- the web ------------------------------------------------------------------------------------
// Voids round seeds on a jittered grid (with a ring of cells beyond the edge); the web is where
// they meet, as in a foam: sheets where two meet, filaments where three do, nodes where four do.
// The nodes are found by starting anywhere and hopping to the point the four nearest seeds are
// equally near until it stays put, then by walking out along each filament from a node to the
// next. Clouds of galaxies gather round the nodes (the biggest are superclusters), along the
// filaments (bowed a little, thickening toward their ends) and thinly over the sheets.
const WEB_NS = WEB_NC + 2, WEB_O = -UNI_R - WEB_CS;
const _wn = new Int32Array(5), _wd = new Float64Array(5);
// The five seeds nearest (x, y, z), nearest first: their ids in _wn, squared distances in _wd.
function webNearest(S, x, y, z) {
  const NS = WEB_NS, cs = WEB_CS, O = WEB_O;
  _wd.fill(Infinity); _wn.fill(-1);
  const ci = clamp(Math.floor((x - O) / cs), 0, NS - 1), cj = clamp(Math.floor((y - O) / cs), 0, NS - 1), ck = clamp(Math.floor((z - O) / cs), 0, NS - 1);
  for (let k = Math.max(0, ck - 1); k <= Math.min(NS - 1, ck + 1); k++) for (let j = Math.max(0, cj - 1); j <= Math.min(NS - 1, cj + 1); j++) for (let i = Math.max(0, ci - 1); i <= Math.min(NS - 1, ci + 1); i++) {
    const id = (k * NS + j) * NS + i, o = id * 3, dx = S[o] - x, dy = S[o + 1] - y, dz = S[o + 2] - z, d = dx * dx + dy * dy + dz * dz;
    if (d >= _wd[4]) continue;
    let q = 4;
    while (q > 0 && _wd[q - 1] > d) { _wd[q] = _wd[q - 1]; _wn[q] = _wn[q - 1]; q--; }
    _wd[q] = d; _wn[q] = id;
  }
}
// The point four seeds are equally near (their circumcentre), into out; false if they're flat.
function webCirc(S, i0, i1, i2, i3, out) {
  const ax = S[i0 * 3], ay = S[i0 * 3 + 1], az = S[i0 * 3 + 2];
  const ux = S[i1 * 3] - ax, uy = S[i1 * 3 + 1] - ay, uz = S[i1 * 3 + 2] - az, vx = S[i2 * 3] - ax, vy = S[i2 * 3 + 1] - ay, vz = S[i2 * 3 + 2] - az, wx = S[i3 * 3] - ax, wy = S[i3 * 3 + 1] - ay, wz = S[i3 * 3 + 2] - az;
  const u2 = ux * ux + uy * uy + uz * uz, v2 = vx * vx + vy * vy + vz * vz, w2 = wx * wx + wy * wy + wz * wz;
  const vwx = vy * wz - vz * wy, vwy = vz * wx - vx * wz, vwz = vx * wy - vy * wx, wux = wy * uz - wz * uy, wuy = wz * ux - wx * uz, wuz = wx * uy - wy * ux, uvx = uy * vz - uz * vy, uvy = uz * vx - ux * vz, uvz = ux * vy - uy * vx;
  const den = 2 * (ux * vwx + uy * vwy + uz * vwz);
  if (Math.abs(den) < 1e-3 * Math.sqrt(u2 * v2 * w2)) return false;
  out[0] = ax + (u2 * vwx + v2 * wux + w2 * uvx) / den; out[1] = ay + (u2 * vwy + v2 * wuy + w2 * uvy) / den; out[2] = az + (u2 * vwz + v2 * wuz + w2 * uvz) / den;
  return true;
}

function webBuild() {
  const G = WEB;
  if (G.pos) { // (built already: everything back as it was)
    G.alive.fill(1);
    for (const nd of G.nodes) nd.gone = false;
    for (const q of G.qs.concat(G.ps)) q.gone = false;
    return;
  }
  const R = rng(9950), NS = WEB_NS, CS = WEB_CS, O = WEB_O, S = new Float64Array(NS ** 3 * 3), LIM = UNI_R * 1.04;
  const g = () => (R() + R() + R() + R() - 2) * 1.732; // (near enough a unit normal)
  for (let k = 0; k < NS; k++) for (let j = 0; j < NS; j++) for (let i = 0; i < NS; i++) {
    const s = ((k * NS + j) * NS + i) * 3;
    S[s] = O + (i + 0.15 + R() * 0.7) * CS; S[s + 1] = O + (j + 0.15 + R() * 0.7) * CS; S[s + 2] = O + (k + 0.15 + R() * 0.7) * CS;
  }
  const sv = i => [S[i * 3], S[i * 3 + 1], S[i * 3 + 2]];
  // the nodes
  const map = new Map(), y = [0, 0, 0];
  const addNode = x => {
    webNearest(S, x[0], x[1], x[2]);
    if (Math.sqrt(_wd[3]) - Math.sqrt(_wd[0]) > CS * 1e-3 || Math.sqrt(_wd[4]) - Math.sqrt(_wd[3]) < CS * 1e-3 || vlen(x) > LIM) return;
    const ids = [_wn[0], _wn[1], _wn[2], _wn[3]].sort((a, b) => a - b), key = ((ids[0] * 1000 + ids[1]) * 1000 + ids[2]) * 1000 + ids[3];
    if (!map.has(key)) map.set(key, { c: x.slice(), ids, key, fils: 0, w: 0, gone: false, sc: false });
  };
  for (let s = 0; s < 6000; s++) {
    let x = [(R() * 2 - 1) * LIM, (R() * 2 - 1) * LIM, (R() * 2 - 1) * LIM], ok = false;
    if (vlen(x) > LIM) continue;
    for (let it = 0; it < 8; it++) {
      webNearest(S, x[0], x[1], x[2]);
      if (!webCirc(S, _wn[0], _wn[1], _wn[2], _wn[3], y)) break;
      const mv = vlen(vsub(y, x));
      x = y.slice();
      if (mv < CS * 1e-4) { ok = true; break; }
    }
    if (ok) addNode(x);
  }
  // (walking each filament out from a node to the next: along the line the node's three seeds
  // are equally near, away from its fourth, to where another seed becomes as near)
  const walked = new Set();
  for (let round = 0, grew = 1; grew && round < 20; round++) {
    grew = 0;
    for (const nd of [...map.values()]) for (let o = 0; o < 4; o++) {
      const t3 = nd.ids.filter((_, q) => q !== o), wk = nd.key + ':' + o;
      if (walked.has(wk)) continue;
      walked.add(wk);
      const s1 = sv(t3[0]), s4 = sv(nd.ids[o]);
      let d = vnorm(vcross(vsub(sv(t3[1]), s1), vsub(sv(t3[2]), s1)));
      if (vdot(d, vsub(s4, s1)) > 0) d = vscale(d, -1);
      const A = nd.c, s1s = vdot(s1, s1), m = vadd(A, d, CS * 0.5);
      const ci = clamp(Math.floor((m[0] - O) / CS), 0, NS - 1), cj = clamp(Math.floor((m[1] - O) / CS), 0, NS - 1), ck = clamp(Math.floor((m[2] - O) / CS), 0, NS - 1);
      let best = Infinity;
      for (let k = Math.max(0, ck - 2); k <= Math.min(NS - 1, ck + 2); k++) for (let j = Math.max(0, cj - 2); j <= Math.min(NS - 1, cj + 2); j++) for (let i = Math.max(0, ci - 2); i <= Math.min(NS - 1, ci + 2); i++) {
        const id = (k * NS + j) * NS + i;
        if (nd.ids.includes(id)) continue;
        const s = sv(id), e = vsub(s, s1), de = vdot(d, e);
        if (de <= 1e-9) continue;
        const tt = (vdot(s, s) - s1s - 2 * vdot(A, e)) / (2 * de);
        if (tt > 1e-6 && tt < best) best = tt;
      }
      if (best > CS * 2) continue;
      const sz = map.size;
      addNode(vadd(A, d, best));
      if (map.size > sz) grew++;
    }
  }
  const nodes = [...map.values()];
  // the filaments: pairs of nodes that share three seeds
  const tri = new Map();
  for (const nd of nodes) for (let o = 0; o < 4; o++) {
    const t3 = nd.ids.filter((_, q) => q !== o), k = (t3[0] * 1000 + t3[1]) * 1000 + t3[2];
    if (!tri.has(k)) tri.set(k, []);
    tri.get(k).push(nd);
  }
  const fils = [];
  for (const v of tri.values()) {
    if (v.length !== 2) continue;
    const [a, b] = v, ab = vsub(b.c, a.c), len = vlen(ab);
    if (len < 1 || len > CS * 1.6) continue;
    a.fils++; b.fils++;
    fils.push({ a, b, len, dir: vscale(ab, 1 / len), bow: null });
  }
  // how big each node is: the more filaments meet there the bigger, and the biggest are superclusters
  for (const nd of nodes) nd.w = (0.3 + nd.fils / 4) * Math.exp(g() * 0.55);
  const byW = nodes.slice().sort((a, b) => b.w - a.w);
  for (let i = 0; i < byW.length * 0.12; i++) { byW[i].sc = true; byW[i].w *= 1.8; }
  for (const f of fils) { const p = vperp(f.dir), q = vcross(f.dir, p), a = R() * Math.PI * 2, k = f.len * 0.12 * g(); f.bow = vadd(vscale(p, Math.cos(a) * k), q, Math.sin(a) * k); }
  // the clouds of galaxies
  const n = WEB_COUNT.reduce((a, b) => a + b, 0), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), kind = new Uint8Array(n);
  let i = 0;
  const put = (p, kd, lit = 1) => {
    if (i >= n) return;
    pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; kind[i] = kd;
    const c = WEB_COLS[kd], b = WEB_SHINE[kd] * lit * (0.55 + 0.9 * R());
    col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
    i++;
  };
  const cum = (list, wf) => { const c = new Float64Array(list.length); let s = 0; list.forEach((x, k) => { s += wf(x); c[k] = s; }); return { c, s }; };
  const pickW = ({ c, s }) => { const v = R() * s; let lo = 0, hi = c.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (c[m] < v) lo = m + 1; else hi = m; } return lo; };
  const g3 = s => [g() * s, g() * s, g() * s];
  // round the nodes (a dense heart in a wider halo)
  const nc = cum(nodes, nd => nd.w * nd.w);
  for (let k = 0; k < WEB_COUNT[0]; k++) {
    const nd = nodes[pickW(nc)], s = (60 + 150 * Math.pow(nd.w, 0.6)) * (R() < 0.5 ? 0.4 : 1);
    put(vadd(nd.c, g3(s)), 0, nd.sc ? 1.15 : 1);
  }
  // along the filaments (more of them toward the ends, where they're thicker)
  const fc = cum(fils, f => f.len * (0.4 + f.a.w + f.b.w));
  for (let k = 0; k < WEB_COUNT[1]; k++) {
    const f = fils[pickW(fc)], u = R(), t = u < 0.5 ? 0.5 * Math.pow(2 * u, 1.5) : 1 - 0.5 * Math.pow(2 - 2 * u, 1.5), sn = Math.sin(Math.PI * t);
    const s = (45 + f.len * 0.008) * (1.5 - 0.8 * sn), off = g3(s), p = vadd(vadd(f.a.c, f.dir, f.len * t), f.bow, sn);
    put(vadd(p, vadd(off, f.dir, -vdot(off, f.dir))), 1);
  }
  // the sheets: anywhere, moved onto the wall between its two nearest voids (in wisps)
  for (let k = 0, tries = 0; k < WEB_COUNT[2] && tries < WEB_COUNT[2] * 6; tries++) {
    let x = [(R() * 2 - 1) * UNI_R, (R() * 2 - 1) * UNI_R, (R() * 2 - 1) * UNI_R];
    if (vlen(x) > UNI_R) continue;
    for (let it = 0; it < 3; it++) {
      webNearest(S, x[0], x[1], x[2]);
      const a = sv(_wn[0]), b = sv(_wn[1]), nn = vnorm(vsub(b, a)), mid = vlerp(a, b, 0.5);
      x = vadd(x, nn, -vdot(vsub(x, mid), nn));
    }
    webNearest(S, x[0], x[1], x[2]);
    if (Math.sqrt(_wd[1]) - Math.sqrt(_wd[0]) > CS * 0.01) continue;
    const wisp = vnoise(x[0] / 3000 + x[2] / 7000, x[1] / 3000 - x[2] / 5000, 9951);
    if (R() > wisp * wisp * 2.2) continue;
    put(vadd(x, vnorm(vsub(sv(_wn[1]), sv(_wn[0]))), g() * 60), 2);
    k++;
  }
  // out in the voids, a few strays
  for (let k = 0, tries = 0; k < WEB_COUNT[3] && tries < WEB_COUNT[3] * 20; tries++) {
    const x = [(R() * 2 - 1) * UNI_R, (R() * 2 - 1) * UNI_R, (R() * 2 - 1) * UNI_R];
    if (vlen(x) > UNI_R) continue;
    webNearest(S, x[0], x[1], x[2]);
    if (Math.sqrt(_wd[1]) - Math.sqrt(_wd[0]) < CS * 0.22) continue;
    put(x, 3); k++;
  }
  // the first light, at the edge (mottled)
  for (let k = 0, tries = 0; k < WEB_COUNT[4] && tries < WEB_COUNT[4] * 20; tries++) {
    const v = vrand(R), m = fbm(v[0] * 3 + v[2] * 1.3 + 9, v[1] * 3 - v[2] * 2.1 + 9, 9952, 3);
    if (R() > (m - 0.35) * 3) continue;
    put(vscale(v, UNI_R * (1 + g() * 0.004)), 4, 0.7 + m);
    k++;
  }
  // quasars at the hearts of the biggest superclusters; pulsars out along the filaments
  const qs = byW.slice(0, 28).map(nd => ({ c: nd.c.slice(), ax: vrand(R), ph: R() * 6.28, R: 700, gone: false, kind: 'q' }));
  const ps = [];
  for (let k = 0; k < 44; k++) {
    const f = fils[pickW(fc)], ax = vrand(R), e1 = vperp(ax);
    ps.push({ c: vadd(vadd(f.a.c, f.dir, f.len * (0.2 + R() * 0.6)), f.bow, 0.8), ax, e1, e2: vcross(ax, e1), beta: 0.45 + R() * 0.6, w: (3 + R() * 4) * (R() < 0.5 ? -1 : 1), ph: R() * 6.28, R: 450, gone: false, kind: 'p' });
  }
  // the grid: each cell's clouds, in a run (not the first light: it's out of reach)
  const GC = WEB_GC, cl = v => clamp(Math.floor((v + UNI_R) / WEB_GS), 0, GC - 1), cellOf = k => (cl(pos[k * 3 + 2]) * GC + cl(pos[k * 3 + 1])) * GC + cl(pos[k * 3]);
  const start = new Int32Array(GC ** 3 + 1), order = new Int32Array(n);
  for (let k = 0; k < i; k++) if (kind[k] !== 4) start[cellOf(k) + 1]++;
  for (let c = 0; c < GC ** 3; c++) start[c + 1] += start[c];
  const fill = start.slice(0, -1);
  for (let k = 0; k < i; k++) if (kind[k] !== 4) order[fill[cellOf(k)]++] = k;
  Object.assign(G, { n: i, pos, col, kind, alive: new Uint8Array(n).fill(1), grid: { start, order }, nodes, fils, qs, ps });
}

// ---- entering and leaving ----------------------------------------------------------------------
function webEnter() {
  const G = WEB;
  webBuild();
  Object.assign(G, { t: 0, disk: 0, feed: 0, eaten: 0, sc: 0, end: null, wide: 0, waves: [], up: null, a0: 0, at: null });
  G.world = { bodies: [], prim: webWell(), flat: false, light: { L: null }, hards: () => [], targets: () => [] };
  // you: half way out, in the longest filament there, heading along it (round, and a little in)
  let f = null;
  for (const q of G.fils) { const d = vlen(vlerp(q.a.c, q.b.c, 0.5)); if (d > UNI_R * 0.4 && d < UNI_R * 0.5 && (!f || q.len > f.len)) f = q; }
  const W = G.world.prim, p = f ? vlerp(f.a.c, f.b.c, 0.5) : [UNI_R * 0.45, 0, 0], r0 = vlen(p), rad = vscale(p, 1 / r0);
  let tan = f ? vsub(f.dir, vscale(rad, vdot(f.dir, rad))) : vperp(rad);
  if (vlen(tan) < 0.2) tan = vperp(rad);
  ballReset(p, vnorm(vadd(vnorm(tan), rad, -0.25)), rad);
  BALL.E = wellE(W, Math.max(WEB_APO0, r0 / WEB_R + 0.4));
  BALL.v = vscale(BALL.v, Math.sqrt(2 * (BALL.E - W.phi(r0))));
  G.last = BALL.p.slice(); G.up = rad;
  G.a0 = Math.atan2(p[2], p[0]) + Math.PI * 0.75; // (where the wide view starts turning from)
  // the camera falls back from right by you (as the galaxy swirled in) out behind you
  BALL.intro = { t: 0, dur: 4.5, u: vnorm(vadd(vscale(BALL.F, -1), rad, 0.5)), D: boat.len * 0.9, U: rad, f: (VH / 2) / Math.tan(0.55) };
  VX.flash = Math.max(VX.flash, 1); VX.flashCol = [244, 228, 255];
  G.on = true;
  lastView = null;
}
function webLeave() { WEB.on = false; }

// The pull of it all, as a well (ball.js): toward the middle, about as strong all the way out, soft
// at the very middle (as the galaxy's was).
function webWell() {
  const v2 = WEB_V0 * WEB_V0, rc2 = WEB_RC * WEB_RC;
  return {
    c: [0, 0, 0], R: WEB_R, lo: WEB_APO[0], hi: WEB_APO[1], vs: WEB_V0,
    phi: r => 0.5 * v2 * Math.log(r * r + rc2), g: r => v2 * r / (r * r + rc2),
    apoOf: E => Math.sqrt(Math.max(0, Math.exp(2 * E / v2) - rc2)),
  };
}

// ---- a frame ------------------------------------------------------------------------------------
function webFrame(dt) {
  updateBoat(dt);
  webUpdate(dt);
  webCamera(dt);
  webRender();
}

function webUpdate(dt) {
  const G = WEB, B = BALL, St = STAGES[boat.stage];
  G.t += dt;
  VX.flash = Math.max(0, VX.flash - dt * 0.9);
  for (let k = G.waves.length - 1; k >= 0; k--) if ((G.waves[k].t += dt) > 2.4) G.waves.splice(k, 1);
  const E = G.end;
  if (E) {
    E.t += dt;
    if (E.t > WEB_END.look) { VX.flash = Math.max(VX.flash, smooth01(WEB_END.implode - 1.4, WEB_END.implode, E.t)); VX.flashCol = [244, 228, 255]; }
    if (E.t >= WEB_END.white && !E.gone) { E.gone = true; newWorld(); }
  }
  const lock = !!(B.intro && B.intro.t < B.intro.dur * 0.4) || !!(E && E.t > WEB_END.look - 1);
  G.last = B.p.slice();
  ballFly(dt, G.world, ballInput(lock));
  if (E && E.t > WEB_END.look - 1) B.path = null;
  if (!E) webEat(G.last, B.p);
  // swallowing what's in your disk, as fast as you can; and it all pours in anyway, by WEB_T
  const L2 = boat.lenTarget ** 2, take = Math.min(G.disk, WEB_EAT * L2 * dt);
  if (take > 0) { G.disk -= take; grow(take / GROW_K, 'flow'); }
  const floor = lenAtProgress(Math.min(1, G.t / WEB_T));
  if (boat.lenTarget < floor) boat.lenTarget = floor;
  G.feed += (clamp(G.disk / L2 / 0.6, 0, 1.5) - G.feed) * (1 - Math.exp(-dt * 3));
  if (!E && boat.lenTarget >= St.maxLen * 0.999) G.end = { t: 0 };
  if (E) G.feed = Math.max(G.feed, 1.5 * smooth01(0, 3, E.t));
}

// Everything within reach of the way you came this frame (a capsule) is torn in: gone from the
// web, into your disk (a few of them seen spiralling down into you). A supercluster's heart
// swallowed rings spacetime; a quasar or a pulsar brings the crescendo nearer.
function webEat(a, b) {
  const G = WEB, r = boat.len / 2, rr = r * r, pos = G.pos, al = G.alive, kd = G.kind;
  const ab = vsub(b, a), L2 = vdot(ab, ab) || 1e-9;
  const segD2 = (x, y, z) => { const t = clamp(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / L2, 0, 1), dx = x - a[0] - ab[0] * t, dy = y - a[1] - ab[1] * t, dz = z - a[2] - ab[2] * t; return dx * dx + dy * dy + dz * dz; };
  const GC = WEB_GC, cl = v => clamp(Math.floor((v + UNI_R) / WEB_GS), 0, GC - 1);
  const { start, order } = G.grid;
  const x0 = cl(Math.min(a[0], b[0]) - r), x1 = cl(Math.max(a[0], b[0]) + r), y0 = cl(Math.min(a[1], b[1]) - r), y1 = cl(Math.max(a[1], b[1]) + r), z0 = cl(Math.min(a[2], b[2]) - r), z1 = cl(Math.max(a[2], b[2]) + r);
  let n = 0, wsum = 0, shown = 0, rec = null;
  const c4 = v => clamp(Math.floor((v + UNI_R) / (UNI_R / 2)), 0, 3);
  for (let cz = z0; cz <= z1; cz++) for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const c = (cz * GC + cy) * GC + cx;
    for (let q = start[c]; q < start[c + 1]; q++) {
      const k = order[q];
      if (!al[k] || segD2(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]) > rr) continue;
      al[k] = 0; n++; wsum += WEB_WORTH[kd[k]];
      { // (the record, by kind and where: record.js)
        const cell = kd[k] === 4 ? 0 : (c4(pos[k * 3 + 2]) * 4 + c4(pos[k * 3 + 1])) * 4 + c4(pos[k * 3]), T = spaceT('web', kd[k] + ':' + cell, { k: kd[k], cell });
        const e = (rec ||= new Map()).get(T.key); if (e) e[1]++; else rec.set(T.key, [T, 1]);
      }
      if (shown < 24 && Math.random() < 0.5) { shown++; vxBit([pos[k * 3] - b[0], pos[k * 3 + 1] - b[1], pos[k * 3 + 2] - b[2]], WEB_BITS[kd[k]], 0.5 + Math.random() * 0.6, Math.random() < 0.3); }
    }
  }
  if (rec) recordClouds(rec);
  if (n) { G.eaten += n; G.disk = Math.min(WEB_DISK * boat.lenTarget ** 2, G.disk + wsum * WEB_PER); }
  for (const nd of G.nodes) {
    if (nd.gone || segD2(nd.c[0], nd.c[1], nd.c[2]) > rr) continue;
    nd.gone = true;
    if (nd.sc) ateSpace(spaceThing('supercluster', G.nodes.indexOf(nd), { idx: G.nodes.indexOf(nd) }));
    if (nd.sc) { G.sc++; G.waves.push({ t: 0, A: 1 }); VX.flash = Math.max(VX.flash, 0.12); VX.flashCol = [236, 214, 255]; boat.flash = 0.3; }
  }
  for (const q of G.qs.concat(G.ps)) {
    if (q.gone || segD2(q.c[0], q.c[1], q.c[2]) > (r + q.R) ** 2) continue;
    q.gone = true;
    const big = q.kind === 'q', qi = (big ? G.qs : G.ps).indexOf(q);
    ateSpace(spaceThing(big ? 'quasar' : 'pulsar', qi, { idx: qi + (big ? 0 : 50) }));
    boat.lenTarget = Math.max(boat.lenTarget, lenAtProgress(Math.min(1, growthProgress() + (big ? WEB_Q : WEB_P))));
    comboHit(); boat.flash = 0.4;
    G.waves.push({ t: 0, A: big ? 1.8 : 0.7 });
    VX.flash = Math.max(VX.flash, big ? 0.45 : 0.2); VX.flashCol = big ? [232, 244, 255] : [214, 250, 255];
    const cols = big ? ['#ffffff', '#c8e4ff', '#7fb0ff'] : ['#ffffff', '#9af0ff', '#5ad8ff'];
    for (let k = 0; k < (big ? 60 : 24); k++) vxBit(vadd(vsub(q.c, b), vrand(), q.R * Math.random()), rpick(cols), 0.5 + Math.random() * 0.7, Math.random() < 0.5);
  }
}

// The run is over: into the Archive (archive.js), out of the white, with this run's record and seed.
function newWorld() {
  recordSave();
  location.href = location.pathname + '?seed=' + WORLD_SEED + '&archive=1';
}

// ---- the camera -----------------------------------------------------------------------------------
// Behind and above you (away from the middle), looking down your way, as if over a world; it pulls
// back as you grow. Grown far enough it swings out to take in the whole universe, turning slowly
// round it (and for the end, all the way).
function webCamera(dt) {
  const G = WEB, B = BALL, r = boat.len / 2, W = G.world.prim, sp = vlen(B.v), fast = clamp((sp / W.vs - 1.1) / 1.5, 0, 1), E = G.end;
  if (sp > 1e-9) B.F = vnorm(vlerp(B.F, vscale(B.v, 1 / sp), 1 - Math.exp(-dt * 2)));
  const pl = vlen(B.p), rad = pl > 1 ? vscale(B.p, 1 / pl) : G.up;
  G.up = vnorm(vlerp(G.up || rad, rad, 1 - Math.exp(-dt * 1.6)));
  let Fh = vsub(B.F, vscale(G.up, vdot(B.F, G.up)));
  Fh = vlen(Fh) > 1e-3 ? vnorm(Fh) : vperp(G.up);
  const D1 = Math.max(r * WEB_CHASE, WEB_VIEW) * (1 + fast * 0.15), pitch = WEB_PITCH - fast * 0.15;
  const T1 = vadd(B.p, Fh, D1 * 0.35), C1 = vadd(vadd(B.p, Fh, -D1 * Math.cos(pitch)), G.up, D1 * Math.sin(pitch));
  // the whole universe
  const want = E ? 1 : smooth01(WEB_WIDE[0], WEB_WIDE[1], growthProgress());
  G.wide += (want - G.wide) * (1 - Math.exp(-dt * (E ? 1.2 : 0.6)));
  const z = smooth01(0, 1, G.wide), a = G.a0 + G.t * 0.05, el = 0.36, dir = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
  const T2 = vscale(B.p, 0.3), D2 = UNI_R * 2.4 * (E ? 1 - 0.1 * smooth01(0, WEB_END.look, E.t) : 1);
  // (between the two: the direction from the target turns, the distance eases in log)
  const d1 = vsub(C1, T1), D1l = vlen(d1), u1 = vscale(d1, 1 / D1l), ax = vcross(u1, dir), al = vlen(ax);
  const u = al > 1e-6 ? vrot(u1, vscale(ax, 1 / al), Math.atan2(al, vdot(u1, dir)) * z) : z > 0.5 ? dir : u1;
  const T = vlerp(T1, T2, z), D = Math.exp(Math.log(D1l) * (1 - z) + Math.log(D2) * z), C = vadd(T, u, D);
  const Up = vnorm(vlerp(G.up, [0, 1, 0], z)), F = vnorm(vsub(T, C)), U = vcross(vnorm(vcross(F, Up)), F);
  const fov = 1.12 + fast * 0.25 * (1 - z), cam = { C, F, U, f: (VH / 2) / Math.tan(fov / 2), tgt: T };
  B.U = U;
  const I = B.intro;
  if (I) {
    I.t += dt;
    if (I.t >= I.dur) B.intro = null;
    else camSwing(B.p, I, smooth01(0, I.dur, I.t), cam);
  }
  vcamSet(cam.C, cam.F, cam.U, cam.f, 1);
  VCAM.clip = 0; B.clip = 0;
  G.camD = Math.max(1, vlen(vsub(cam.tgt, cam.C)));
  ZOOM = VCAM.f / Math.max(1e-9, vlen(vsub(B.p, cam.C)));
}

// ---- drawing ------------------------------------------------------------------------------------
// Every cloud's light adds up pixel by pixel (brighter near, streaking as you rush past), and a
// soft glow of it all, gathered at a quarter of the size and blurred, haloes the filaments; it's
// posterised along a gold, a sea-blue or a violet ramp, by its colour, and dithered. Then the
// quasars' jets and the pulsars' beams, your disk and jets, and the warp of you over it all.
function webRender() {
  const G = WEB, B = BALL, w = VW, h = VH, N = w * h, r = boat.len / 2, E = G.end, et = E ? E.t : 0;
  if (E && et >= WEB_END.implode) { webEnding(et); return; }
  vxFrame();
  const buf = VX.buf;
  buf.fill(WEB_DARK);
  const gw = Math.ceil(w / 4) + 1, gh = Math.ceil(h / 4) + 1;
  if (!G.acc || G.acc.length !== N * 3 || G.glo.length !== gw * gh * 3) { G.acc = new Float32Array(N * 3); G.glo = new Float32Array(gw * gh * 3); G.tmp = new Float32Array(gw * gh * 3); }
  const acc = G.acc, glo = G.glo;
  acc.fill(0); glo.fill(0);
  const C = VCAM.C, F = VCAM.F, R = VCAM.R, U = VCAM.U, f = VCAM.f, cx = VCAM.cx, cy = VCAM.cy, Dc = G.camD;
  const Cx = C[0], Cy = C[1], Cz = C[2], Fx = F[0], Fy = F[1], Fz = F[2], Rx = R[0], Ry = R[1], Rz = R[2], Ux = U[0], Uy = U[1], Uz = U[2];
  const p = growthProgress(), H = B.p, nrm = G.nrm;
  // the implosion: everything falling into you, wound round
  const imp = E ? smooth01(WEB_END.look, WEB_END.implode, et) : 0, impS = Math.pow(1 - imp, 1.6), impT = imp * imp * 7;
  // rushing past: each cloud streaks away from the point you're heading for
  const sp = vlen(B.v), foe = sp > 1e-9 ? vproj(vadd(C, B.v, Dc * 50 / sp)) : null, blur = sp * 0.05 * (1 - G.wide);
  const pos = G.pos, col = G.col, al = G.alive, n = G.n, near = Dc * 0.02, fall = 1.6 - 0.9 * G.wide;
  // (how bright a cloud is by how far it is, in camera distances (Dc/d)^fall, within 0.03..2.4: tabulated by d/Dc)
  if (!G.bt) G.bt = new Float32Array(513);
  const BT = G.bt, bk = 64 / Dc;
  for (let q = 0; q <= 512; q++) BT[q] = clamp(Math.pow(64 / Math.max(0.5, q), fall), 0.03, 2.4);
  const gsz = 70, gl = 0.14 * (1 - 0.5 * G.wide); // (a cloud's own size (Mly), up close; how much of each goes into the glow)
  const ip = [0, 0, 0];
  for (let k = 0; k < n; k++) {
    if (!al[k]) continue;
    let x = pos[k * 3] - Cx, y = pos[k * 3 + 1] - Cy, z = pos[k * 3 + 2] - Cz;
    if (imp > 0) { webImp(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], H, nrm, impS, impT, ip); x = ip[0] - Cx; y = ip[1] - Cy; z = ip[2] - Cz; }
    const d = x * Fx + y * Fy + z * Fz;
    if (d < near) continue;
    const iz = f / d, sx = cx + (x * Rx + y * Ry + z * Rz) * iz, sy = cy - (x * Ux + y * Uy + z * Uz) * iz;
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
    const bq = (d * bk) | 0, b = BT[bq < 512 ? bq : 512], cr = col[k * 3] * b, cg = col[k * 3 + 1] * b, cb = col[k * 3 + 2] * b;
    const o = ((sy | 0) * w + (sx | 0)) * 3;
    acc[o] += cr; acc[o + 1] += cg; acc[o + 2] += cb;
    const go = (((sy * 0.25) | 0) * gw + ((sx * 0.25) | 0)) * 3;
    glo[go] += cr * gl; glo[go + 1] += cg * gl; glo[go + 2] += cb * gl;
    const s = gsz * iz;
    if (s > 1.3) webSplat(acc, w, h, sx, sy, Math.min(4.5, s), cr, cg, cb, k);
    if (foe && blur > 0) { // (streaking)
      const tx = (foe[0] - sx) * blur / d, ty = (foe[1] - sy) * blur / d, L = Math.min(18, Math.hypot(tx, ty));
      if (L > 1.5) {
        const ux = tx / L, uy = ty / L;
        for (let q = 1; q < L; q++) {
          const qx = (sx + ux * q) | 0, qy = (sy + uy * q) | 0;
          if (qx < 0 || qy < 0 || qx >= w || qy >= h) break;
          const qo = (qy * w + qx) * 3, fa = (1 - q / L) * 0.6;
          acc[qo] += cr * fa; acc[qo + 1] += cg * fa; acc[qo + 2] += cb * fa;
        }
      }
    }
  }
  // the quasars and pulsars glow too
  for (const q of G.qs.concat(G.ps)) {
    if (q.gone) continue;
    const c = imp > 0 ? webImpV(q.c, H, nrm, impS, impT) : q.c, pp = vproj(c);
    if (!pp || pp[0] < 0 || pp[1] < 0 || pp[0] >= w || pp[1] >= h) continue;
    const go = (((pp[1] * 0.25) | 0) * gw + ((pp[0] * 0.25) | 0)) * 3, k = q.kind === 'q' ? 3 * (0.8 + 0.2 * Math.sin(T * 2 + q.ph)) : 1.2;
    glo[go] += 0.7 * k; glo[go + 1] += 0.9 * k; glo[go + 2] += 1.1 * k;
  }
  // (your size: the horizon, how far your disk reaches)
  const bp0 = vproj(H), kpx = bp0 ? bp0[3] : 1, feed = Math.min(1.5, G.feed), heat = Math.min(1, p * 0.85 + feed * 0.15 + imp);
  const rh = Math.max(r * WEB_HZ, 1.4 / kpx), rOut = Math.max(rh * 1.8, rh * (1.6 + 4.5 * Math.pow(p, 1.2)) * (1 + 0.2 * Math.min(1, feed)) * (1 + 2 * imp));
  // the glow, blurred and laid over (bilinear)
  for (let pass = 0; pass < 2; pass++) blurRect(glo, G.tmp, gw, gh, 3);
  // (a row of it at a time, between its two nearest rows of the glow; then across)
  if (!G.grow || G.grow.length !== gw * 3) G.grow = new Float32Array(gw * 3);
  const gr0 = G.grow;
  for (let j = 0, o = 0; j < h; j++) {
    const v = (j + 0.5) * 0.25 - 0.5, v0 = Math.max(0, v | 0), v1 = Math.min(gh - 1, v0 + 1), fv = Math.max(0, v - v0), r0 = v0 * gw * 3, r1 = v1 * gw * 3;
    for (let q = 0; q < gw * 3; q++) gr0[q] = glo[r0 + q] + (glo[r1 + q] - glo[r0 + q]) * fv;
    for (let i = 0; i < w; i++, o++) {
      const u = (i + 0.5) * 0.25 - 0.5, u0 = Math.max(0, u | 0), fu = Math.max(0, u - u0), a0 = u0 * 3, a1 = Math.min(gw - 1, u0 + 1) * 3;
      acc[o * 3] += gr0[a0] + (gr0[a1] - gr0[a0]) * fu;
      acc[o * 3 + 1] += gr0[a0 + 1] + (gr0[a1 + 1] - gr0[a0 + 1]) * fu;
      acc[o * 3 + 2] += gr0[a0 + 2] + (gr0[a1 + 2] - gr0[a0 + 2]) * fu;
    }
  }
  // the warp of you, bending (and ringing) all that light; then your own light round you, violet,
  // more and more as your disk grows (in front of the warp: it's yours)
  const tE = r * kpx * 0.75 + rh * kpx;
  const bp = webWarp(acc, H, rh, tE, 0.5 + 1.6 * p + imp * 3, G.waves);
  if (bp) {
    const gr = Math.max(4, rOut * kpx * 1.5), k = (0.12 + heat * 0.9) * (1 + imp * 2);
    for (let j = Math.max(0, Math.floor(bp[1] - gr)); j < Math.min(h, Math.ceil(bp[1] + gr)); j++) for (let i = Math.max(0, Math.floor(bp[0] - gr)); i < Math.min(w, Math.ceil(bp[0] + gr)); i++) {
      const q = 1 - Math.hypot(i + 0.5 - bp[0], j + 0.5 - bp[1]) / gr;
      if (q <= 0) continue;
      const o = (j * w + i) * 3, v = q * q * q * k;
      acc[o] += v * 0.8; acc[o + 1] += v * 0.35; acc[o + 2] += v;
    }
  }
  // the light, posterised (exposed for how bright it is on the whole: the whole universe at once
  // is far denser than the web round you)
  let sum = 0, cnt = 0;
  for (let o = 0; o < N; o += 3) { const s = acc[o * 3] + acc[o * 3 + 1] + acc[o * 3 + 2]; if (s > 0.05) { sum += s; cnt++; } }
  const meanS = cnt ? sum / cnt : 0, want = WEB_EXPO * Math.min(1, WEB_BRIGHT / Math.max(1e-6, meanS));
  G.expo = G.expo ? G.expo + (want - G.expo) * 0.08 : want; G.meanS = meanS;
  const Ex = G.expo * (1 + imp * 2), nL = 7, TM = WEB_TONE, tk = Math.sqrt(Ex) * 128;
  for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o++) {
    const a = acc[o * 3], g2 = acc[o * 3 + 1], b2 = acc[o * 3 + 2], s = a + g2 + b2;
    if (s <= 0.004) continue;
    const ti = (Math.sqrt(s) * tk) | 0, l = (ti < 1024 ? TM[ti] : nL) + bayer(i, j) - 0.5;
    if (l < 1) continue;
    const ramp = a > b2 * 0.9 ? 0 : g2 > a ? 1 : 2;
    buf[o] = WEB_RAMPS[ramp][Math.min(nL - 1, l | 0)];
  }
  // the beacons: quasars' jets, pulsars' beams
  webBeacons(imp, impS, impT);
  if (!E) ballDrawPath(WEB_PATH, true);
  // you: your disk (growing as you do, hotter while you feed), your jets, what's falling in, and the warp
  const wob = E ? 0.25 * smooth01(0, WEB_END.look, et) : 0.06 * p;
  G.nrm = vnorm(vadd(vadd(G.up || [0, 1, 0], B.F, -0.3), [Math.sin(G.t * 0.7), Math.cos(G.t * 0.9), Math.sin(G.t * 0.5)], wob));
  if (bp) webHorizon(bp, Math.max(1.2, rh * kpx), rh);
  if (bp0) {
    webDisk(H, rh, G.nrm, rOut, 120 + (Math.pow(p, 1.1) * 3600 | 0) + (Math.min(1, feed) * 500 | 0) + (imp * 2000 | 0), G.t, heat);
    if (p > 0.15 || feed > 0.15) webJets(H, rh, G.nrm, rOut * (1.3 + 3.2 * p) * (0.6 + 0.4 * Math.min(1, feed)), Math.min(1, (p - 0.1) * 1.5 + feed * 0.4));
  }
  vxDrawParticles(H, false);
  vxDust(B.v, Math.max(r, WEB_VIEW / WEB_CHASE), B.intro || E ? 0 : 1 - G.wide);
  vxPresent();
  B.bs = bp;
  if (bp) { setPlayerScreen(bp[0], bp[1]); G.at = [bp[0], bp[1]]; }
  // (the nearest quasar, while it's out of view)
  if (!B.intro && !E) {
    let best = null, bd = Infinity;
    for (const q of G.qs) { if (q.gone) continue; const d = vlen(vsub(q.c, H)); if (d < bd) { bd = d; best = q; } }
    if (best) ballPointTo(best.c, best.R, '#c8e4ff', '#ffffff', 'QUASAR');
  }
}
const WEB_PATH = ['#ffffff', '#f4e4ff', '#e0b0ff', '#b070f0'].map(c => pk(c)); // (the line ahead)

// Where a point is drawn as it all implodes: pulled in toward you (by scale s) and wound round your
// disk's axis (by up to tw radians, the nearer the more), into out.
function webImp(x, y, z, H, n, s, tw, out) {
  x -= H[0]; y -= H[1]; z -= H[2];
  const L = Math.sqrt(x * x + y * y + z * z), th = tw * (1 - Math.min(1, L / (UNI_R * 2)) * 0.6), c = Math.cos(th), sn = Math.sin(th), dn = (x * n[0] + y * n[1] + z * n[2]) * (1 - c);
  out[0] = H[0] + (x * c + (n[1] * z - n[2] * y) * sn + n[0] * dn) * s;
  out[1] = H[1] + (y * c + (n[2] * x - n[0] * z) * sn + n[1] * dn) * s;
  out[2] = H[2] + (z * c + (n[0] * y - n[1] * x) * sn + n[2] * dn) * s;
}
function webImpV(p, H, n, s, tw) { const o = [0, 0, 0]; webImp(p[0], p[1], p[2], H, n, s, tw, o); return o; }

// A cloud of galaxies up close: a little smudge s px across, turned and squashed its own way.
function webSplat(acc, w, h, sx, sy, s, cr, cg, cb, k) {
  const a = hash01(k, 0, 9953) * Math.PI, e = 0.35 + 0.65 * hash01(k, 1, 9953), ca = Math.cos(a), sa = Math.sin(a), ri = Math.ceil(s);
  for (let j = -ri; j <= ri; j++) for (let i = -ri; i <= ri; i++) {
    const x = (sx | 0) + i, y = (sy | 0) + j;
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const u = (i * ca + j * sa) / s, v = (-i * sa + j * ca) / (s * e), q = 1 - (u * u + v * v);
    if (q <= 0) continue;
    const o = (y * w + x) * 3, fa = q * q * 0.9;
    acc[o] += cr * fa; acc[o + 1] += cg * fa; acc[o + 2] += cb * fa;
  }
}
// A box blur of radius 1 over a W x H buffer of ch channels, in place (tmp: the same size).
function blurRect(a, tmp, W, H, ch) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < ch; c++) {
    const o = (y * W + x) * ch + c;
    tmp[o] = (a[o] * 2 + (x > 0 ? a[o - ch] : a[o]) + (x < W - 1 ? a[o + ch] : a[o])) / 4;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < ch; c++) {
    const o = (y * W + x) * ch + c;
    a[o] = (tmp[o] * 2 + (y > 0 ? tmp[o - W * ch] : tmp[o]) + (y < H - 1 ? tmp[o + W * ch] : tmp[o])) / 4;
  }
}

// Quasars: a blazing heart, pulsing slowly, and twin jets straight out of it, flickering, with knots
// of brightness running out along them. Pulsars: two beams sweeping round their spin axis like a
// lighthouse's, and a flash each time one sweeps past you. (Both longer in the wide view, so they
// still beacon across the whole universe.)
const QSO_COLS = ['#ffffff', '#c8e4ff', '#7fb0ff', '#4a6ad8'].map(c => pk(c)), PSR_COLS = ['#ffffff', '#c8fbff', '#5ad8ff', '#2a8ab0'].map(c => pk(c));
function webBeacons(imp, impS, impT) {
  const G = WEB, H = BALL.p, nrm = G.nrm, scale = 1 + 2.2 * G.wide, C = VCAM.C;
  const at = c => imp > 0 ? webImpV(c, H, nrm, impS, impT) : c;
  for (const q of G.qs) {
    if (q.gone) continue;
    const c = at(q.c), p0 = vproj(c);
    if (!p0) continue;
    const L = 3200 * scale * (imp > 0 ? impS : 1);
    for (const s of [-1, 1]) {
      const p1 = vproj(vadd(c, q.ax, s * L));
      if (!p1) continue;
      const m = clamp(Math.ceil(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])), 4, 260);
      for (let k = 1; k <= m; k++) {
        const fq = k / m, knot = ((fq * 5 - T * 0.9 + q.ph) % 1 + 1) % 1 < 0.12;
        if (!knot && hash01(k, (T * 20) | 0, 9960 + s) > (1 - fq) * 0.85 + 0.12) continue;
        vxPx(p0[0] + (p1[0] - p0[0]) * fq, p0[1] + (p1[1] - p0[1]) * fq, p0[2], QSO_COLS[knot ? 0 : Math.min(3, (fq * 4) | 0)], knot && fq < 0.6);
      }
    }
    const pulse = 0.5 + 0.5 * Math.sin(T * 2 + q.ph);
    vxPx(p0[0] - 0.5, p0[1] - 0.5, p0[2], QSO_COLS[0], true);
    if (pulse > 0.6) for (let k = 2; k < 2 + pulse * 4; k++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) vxPx(p0[0] + dx * k, p0[1] + dy * k, p0[2], QSO_COLS[1], false);
  }
  for (const q of G.ps) {
    if (q.gone) continue;
    const c = at(q.c), p0 = vproj(c);
    if (!p0) continue;
    const a = q.ph + T * q.w, sb = Math.sin(q.beta), cb = Math.cos(q.beta);
    const bd = vadd(vscale(q.ax, cb), vadd(vscale(q.e1, Math.cos(a) * sb), q.e2, Math.sin(a) * sb));
    const toC = vnorm(vsub(C, c)), L = 2200 * scale * (imp > 0 ? impS : 1);
    let flash = 0;
    for (const s of [-1, 1]) {
      flash = Math.max(flash, Math.pow(Math.max(0, s * vdot(bd, toC)), 60));
      const p1 = vproj(vadd(c, bd, s * L));
      if (!p1) continue;
      const m = clamp(Math.ceil(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])), 3, 160);
      for (let k = 1; k <= m; k++) {
        const fq = k / m;
        if (hash01(k, (T * 30) | 0, 9970 + s) > (1 - fq) * 0.9) continue;
        vxPx(p0[0] + (p1[0] - p0[0]) * fq, p0[1] + (p1[1] - p0[1]) * fq, p0[2], PSR_COLS[Math.min(3, (fq * 4) | 0)], false);
      }
    }
    vxPx(p0[0], p0[1], p0[2], PSR_COLS[0], flash > 0.3);
    if (flash > 0.15) for (let k = 1; k < 1 + flash * 4; k++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) vxPx(p0[0] + dx * k, p0[1] + dy * k, p0[2], PSR_COLS[k < 3 ? 0 : 1], false);
  }
}

// Your accretion disk: gas on rings from 1.5 horizons out to rOut, each going round at its own
// (Keplerian) pace, in two hot spiral arms; as it heats (heat 0..1) it goes from a faint violet
// wisp to white-hot within, thickens and flares, and streaks round.
const WEB_GAS = ['#ffffff', '#fbf2ff', '#f4e4ff', '#e0b0ff', '#b070f0', '#7a38d0', '#4a1478', '#2a0c44'].map(c => pk(c));
function webDisk(c, rh, nrm, rOut, n, t, heat) {
  const e1 = vperp(nrm), e2 = vcross(nrm, e1), lr = Math.log(rOut / rh);
  for (let i = 0; i < n; i++) {
    const u = hash01(i, 1, 7810), rr = rh * (1.5 + Math.pow(u, 1.5) * (rOut / rh - 1.5)), wv = 1.6 / Math.pow(rr / rh, 1.5);
    const a = hash01(i, 2, 7811) * Math.PI * 2 + t * wv, arm = Math.cos(2 * a - Math.log(rr / rh) * 4 - t * 0.6);
    const z = (hash01(i, 3, 7812) - 0.5) * rr * (0.03 + 0.14 * heat * u);
    const ca = Math.cos(a), sa = Math.sin(a);
    const P = [c[0] + (e1[0] * ca + e2[0] * sa) * rr + nrm[0] * z, c[1] + (e1[1] * ca + e2[1] * sa) * rr + nrm[1] * z, c[2] + (e1[2] * ca + e2[2] * sa) * rr + nrm[2] * z];
    const p = vproj(P);
    if (!p) continue;
    const k = clamp(Math.floor(Math.log(rr / rh) / lr * 4 + 5 - heat * 5 - arm * (0.6 + heat) + hash01(i, 4, 7813) * 1.2), 0, 7);
    if (k >= 5 && hash01(i, 5, 7814) > 0.25 + heat * 0.75) continue; // (faint at first: only wisps of it)
    vxPx(p[0], p[1], p[2], WEB_GAS[k], u < 0.2 && heat > 0.4);
    if (heat > 0.5 && u < 0.5) { // (streaking round)
      const a2 = a - 0.04 * wv * (1 + heat), c2 = Math.cos(a2), s2 = Math.sin(a2);
      const q = vproj([c[0] + (e1[0] * c2 + e2[0] * s2) * rr, c[1] + (e1[1] * c2 + e2[1] * s2) * rr, c[2] + (e1[2] * c2 + e2[2] * s2) * rr]);
      if (q) vxPx(q[0], q[1], q[2], WEB_GAS[Math.min(7, k + 1)], false);
    }
  }
}
// Your jets: two beams out of your disk's poles, flickering, wider and longer as you grow.
const WEB_JET = ['#ffffff', '#f4e4ff', '#e0b0ff', '#b070f0', '#7a38d0'].map(c => pk(c));
function webJets(c, rh, nrm, len, power) {
  if (power <= 0) return;
  const p0 = vproj(c);
  if (!p0) return;
  for (const s of [-1, 1]) {
    const p1 = vproj(vadd(c, nrm, s * len));
    if (!p1) continue;
    const m = clamp(Math.ceil(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])), 6, 320), wid = Math.max(1, Math.round(power * 3 * Math.min(1, rh * p0[3] / 4)));
    const nx = -(p1[1] - p0[1]), ny = p1[0] - p0[0], nl = Math.hypot(nx, ny) || 1;
    for (let k = 2; k <= m; k++) {
      const fq = k / m;
      if (hash01(k, (T * 24) | 0, 9980 + s) > (1 - fq) * 0.9 * power + 0.1) continue;
      const wig = Math.sin(fq * 9 - T * 7) * (1 - fq) * 1.5;
      const x = p0[0] + (p1[0] - p0[0]) * fq + nx / nl * wig, y = p0[1] + (p1[1] - p0[1]) * fq + ny / nl * wig, colr = WEB_JET[Math.min(4, (fq * 5) | 0)];
      for (let q = -((wid - 1) >> 1); q <= wid >> 1; q++) vxPx(x + nx / nl * q, y + ny / nl * q, p0[2], colr, false);
    }
  }
}

// The warp of you: gravity bends the light of whatever is behind you round you (each pixel at
// distance d from you shows what lies further in, by tE²/d, into an Einstein ring) and drags it
// round with you (by up to swirl radians at the horizon), and spacetime rings out in ripples
// (waves: each a ring running outward) when you swallow something big. It bends the light
// (acc, before it's posterised); everything is per distance in pixels, so it's tabulated.
// Returns your projection.
function webWarp(acc, c, rh, tE, swirl, waves) {
  const p = vproj(c);
  if (!p) return null;
  const G = WEB, w = VX.w, h = VX.h, th = Math.max(1.2, rh * p[3]), diag = Math.hypot(w, h);
  const wv = waves.map(q => ({ R: q.t * diag * 0.45, A: q.A * 5 * (1 - q.t / 2.4), W: 10 + q.t * 8 }));
  const ext = wv.length ? diag : Math.min(diag, Math.max(tE * 3, th * 4));
  const x0 = Math.max(0, Math.floor(p[0] - ext)), x1 = Math.min(w, Math.ceil(p[0] + ext)), y0 = Math.max(0, Math.floor(p[1] - ext)), y1 = Math.min(h, Math.ceil(p[1] + ext));
  if (x0 >= x1 || y0 >= y1) return p;
  const rw = x1 - x0, rhh = y1 - y0;
  if (!G.wtmp || G.wtmp.length < w * h * 3) G.wtmp = new Float32Array(w * h * 3);
  const tmp = G.wtmp;
  for (let j = 0; j < rhh; j++) tmp.set(acc.subarray(((y0 + j) * w + x0) * 3, ((y0 + j) * w + x1) * 3), j * rw * 3);
  // the tables, by distance
  const nD = Math.ceil(ext) + 2;
  if (!G.tab || G.tab.n < nD) G.tab = { n: nD, c: new Float32Array(nD), s: new Float32Array(nD) };
  const TC = G.tab.c, TS = G.tab.s, tE2 = tE * tE;
  for (let d = 0; d < nD; d++) {
    const dd = Math.max(d + 0.5, th), fade = 1 - smooth01(ext * 0.55, ext, dd);
    let sc = 1 - tE2 / (dd * dd) * fade;
    for (const q of wv) { const x = (dd - q.R) / q.W; if (x > -3 && x < 3) sc += q.A * Math.sin(x * 3) * Math.exp(-x * x) / dd; }
    const ang = swirl * fade * th / dd;
    TC[d] = Math.cos(ang) * sc; TS[d] = Math.sin(ang) * sc;
  }
  const cx = p[0], cy = p[1];
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
    const dx = i + 0.5 - cx, dy = j + 0.5 - cy, d = Math.sqrt(dx * dx + dy * dy), o = (j * w + i) * 3;
    if (d > ext) continue;
    if (d < th) { acc[o] = acc[o + 1] = acc[o + 2] = 0; continue; }
    const di = d | 0, kc = TC[di], ks = TS[di];
    const si = Math.floor(cx + dx * kc - dy * ks - x0), sj = Math.floor(cy + dx * ks + dy * kc - y0);
    if (si >= 0 && sj >= 0 && si < rw && sj < rhh) { const q = (sj * rw + si) * 3; acc[o] = tmp[q]; acc[o + 1] = tmp[q + 1]; acc[o + 2] = tmp[q + 2]; }
    else acc[o] = acc[o + 1] = acc[o + 2] = 0;
  }
  return p;
}
// The horizon: black, rimmed by a thin photon ring (and nothing behind it shows: it's in the depth).
function webHorizon(p, th, rh) {
  const w = VX.w, h = VX.h, buf = VX.buf, zb = VX.zb, ring = HOLE_RING_V, zh = p[2] - rh, ext = th * 1.3 + 1;
  for (let j = Math.max(0, Math.floor(p[1] - ext)); j < Math.min(h, Math.ceil(p[1] + ext)); j++) for (let i = Math.max(0, Math.floor(p[0] - ext)); i < Math.min(w, Math.ceil(p[0] + ext)); i++) {
    const d = Math.hypot(i + 0.5 - p[0], j + 0.5 - p[1]), o = j * w + i;
    if (d < th) { buf[o] = WEB_DARK; zb[o] = zh; continue; }
    const q = (d - th) / (th * 0.22);
    if (q < 1) { const k = (1 - q) * 3.2 + (bayer(i, j) - 0.5) * 0.8; if (k > 0.4) buf[o] = ring[Math.min(3, k | 0)]; }
  }
}

// After the implosion: a single point of light where you were; the camera falls into it, and it
// opens until all is white.
function webEnding(et) {
  const w = VW, h = VH, at = WEB.at || [w / 2, h / 2], mx = Math.round(at[0]), my = Math.round(at[1]);
  ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, w, h);
  if (et < WEB_END.point) {
    const tw = 0.6 + 0.4 * Math.sin(et * 7);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(mx - 1, my - 1, 2, 2);
    ctx.globalAlpha = tw * 0.5; ctx.fillRect(mx - 4, my, 8, 1); ctx.fillRect(mx, my - 4, 1, 8); ctx.globalAlpha = 1;
    const fl = 1 - smooth01(WEB_END.implode, WEB_END.implode + 0.8, et); // (the last of the flash)
    if (fl > 0) { ctx.fillStyle = `rgba(244,228,255,${fl.toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
  } else {
    const q = smooth01(WEB_END.point, WEB_END.zoom, et), r = 1 + Math.pow(q, 3) * Math.hypot(w, h) * 1.2;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.fill();
    if (et >= WEB_END.zoom) ctx.fillRect(0, 0, w, h);
  }
  setPlayerScreen(mx, my);
}
