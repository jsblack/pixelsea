'use strict';
// ---------------------------------------------------------------------------
// The galaxy (form 10), realm 'galaxy': you're a black hole now, in light-
// years, loose in a spiral galaxy in 3D: its arms of young blue stars with
// pink knots where new ones are born, lanes of dust along their inner edges,
// the old yellow bulge at its heart round a supermassive black hole, globular
// clusters out in the halo. A hundred thousand clouds of stars, over the glow
// of the billions too faint to pick out.
//
// The camera hangs high above and behind you, way out, so you see the arms
// sweep by under you. You steer freely in the plane of the disk, as at sea:
// left and right turn you, up and down speed you up and slow you down
// (galSteer; it was an orbit you could only speed up or slow down until
// 2026-12-23). Fly out past the disk's edge and you're turned back in.
// Everything within your reach is torn in, and you leave a dark trail through
// the glow of the arms. What you catch goes into your accretion disk, and you
// swallow it from there only so fast (a share of yourself a second: the more
// you are, the faster you grow); the fuller the disk, the brighter it burns and
// the harder your jets blaze. Keep it fed: the gaps between the arms leave you
// hungry. The core's black hole throws you off until you're nearly full grown;
// then it takes hold and draws you in (or steer for it yourself): you circle
// each other, merge, and swallow what's left of the galaxy. On to the end
// (web.js).
// ---------------------------------------------------------------------------

const GAL3 = { on: false, t: 0, n: 0, pos: null, kind: null, alive: null, grid: null, glow: null, dustT: null, mask: null, acc: null, dust: null, disk: 0, feed: 0, eaten: 0, world: null, merge: null, open: false, reach: 0, core: [0, 0, 0], last: null };
const GAL_R = 50000;                              // the disk's edge (ly)
const GAL_N = 110000;                             // clouds of stars in all
const GTEX = 512, GSPAN = 112000, GTX = GSPAN / GTEX;   // the glow of the disk, seen from above (ly a texel)
const GMASK = 2048, GMX = GSPAN / GMASK;          // what's been eaten out of it, finer
const GCELL = 1000, GGRID = 120;                  // the grid that finds the clouds near you (ly a cell, cells a side)
const CORE_R = 2600;                              // the core's black hole: its reach (ly)
const CORE_OPEN = 0.86;                           // grown this far, it lets you in
const HOLE_REACH = 4.5;                           // ...then takes hold: it turns you toward it, up to this fast (rad/s), harder than you can turn away
const HOLE_CHASE = 14;                            // the camera hangs this many of your radii away...
const HOLE_VIEW = 12000;                          // ...but never closer than this (ly)
const GAL_SPD = { slow: 3500, cruise: 9500, fast: 17000, grown: 1.6, ease: 2.6 }; // how fast you fly (ly/s): slowing, left alone, speeding up; times this by full size; and how fast you change (a second)
const GAL_TURN = 2.3, GAL_TURN_EASE = 9;          // how fast you turn (rad/s), and how quickly the turn bites (a second)
const GAL_EDGE = [44000, 54000];                  // past here (ly) you're turned back in, harder and harder
const HOLE_PITCH = 0.78;                          // looking down on the disk at this angle (rad)
const GAL_PER = 6000;                             // a cloud is worth this much length² (ly²), times its kind's worth
const HOLE_EAT = 0.3;                             // you swallow at most this share of your length² a second...
const HOLE_T = 34;                                // it all pours into you anyway: grown enough for the core by this long (s), whatever you do
const HOLE_DISK = 1.5;                            // ...and your disk holds at most this many of you (the rest is flung away)
const GAL_EXPO = 1;                               // the exposure

// kinds: 0 disk, 1 arm (young, blue), 2 bulge, 3 knot (pink), 4 globular, 5 dust (darkens)
const GAL_COLS = [[1, 0.9, 0.75], [0.6, 0.75, 1], [1, 0.82, 0.55], [1, 0.45, 0.75], [1, 0.9, 0.65], [0, 0, 0]];
const GAL_GLOW = [0.35, 1, 1, 2.5, 0, 0];         // how much each kind adds to the glow
const GAL_WORTH = [1, 1, 0.35, 2, 2, 0];
const GAL_SHINE = [0.55, 1, 0.6, 1.6, 0.7, 0];     // how bright each kind's clouds are, picked out          // and is worth (the bulge's old stars are dim, the knots and globulars rich)
const GAL_BITS = GAL_COLS.map(c => pk(rgbHex(c[0] * 255 | 0, c[1] * 255 | 0, c[2] * 255 | 0)));
// the light, posterised along three ramps (dark → bright): warm, cool, pink
const GAL_RAMPS = [
  ['#120c0a', '#2e2018', '#5a4030', '#9a7450', '#d8b07a', '#f8e4b8', '#fffaf0'],
  ['#0a0e20', '#18224a', '#2c4480', '#4c74bc', '#86aee8', '#c4dcfc', '#f4f8ff'],
  ['#160a18', '#381436', '#6a2260', '#a8388a', '#e064b0', '#ffa8d4', '#fff0f8'],
].map(r => r.map(h => pk(h)));

// ---- the galaxy ---------------------------------------------------------------------------------
const galArm = (r, k) => k * Math.PI + Math.log(r / 3000) / Math.tan(0.26); // a logarithmic spiral

function galBuild() {
  const G = GAL3, R = rng(9901), n = GAL_N, pos = new Float32Array(n * 3), kind = new Uint8Array(n);
  const g = () => (R() + R() + R() + R() - 2) * 0.866; // (near enough a unit normal)
  let i = 0;
  const put = (x, y, z, kd) => { if (i < n) { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; kind[i] = kd; i++; } };
  // the bulge: a squashed ball of old stars
  for (let k = 0; k < 14000; k++) { const s = 3400 * Math.pow(R(), 0.7); put(g() * s, g() * s * 0.5, g() * s, 2); }
  // the arms: two main ones and two fainter between them, thickening outward
  for (let k = 0; k < 56000; k++) {
    const r = 3000 + Math.pow(R(), 0.85) * (GAL_R - 3000), main = R() < 0.75;
    const a = galArm(r, main ? (R() < 0.5 ? 0 : 1) : (R() < 0.5 ? 0.5 : 1.5)) + g() * (main ? 0.09 : 0.13) * (1 + 6000 / r);
    put(Math.cos(a) * r, g() * (150 + r * 0.006), Math.sin(a) * r, R() < 0.7 ? 1 : 0);
  }
  // the smooth disk between them
  for (let k = 0; k < 17000; k++) { const r = 1500 + -Math.log(1 - R() * 0.97) * 11000, a = R() * Math.PI * 2; if (r > GAL_R) continue; put(Math.cos(a) * r, g() * (250 + r * 0.008), Math.sin(a) * r, 0); }
  // pink knots of new stars along the arms
  for (let k = 0; k < 240; k++) {
    const r = 6000 + R() * (GAL_R - 10000), a = galArm(r, R() < 0.5 ? 0 : 1) + g() * 0.06, cx = Math.cos(a) * r, cz = Math.sin(a) * r, s = 200 + R() * 400;
    for (let q = 0; q < 12; q++) put(cx + g() * s, g() * s * 0.4, cz + g() * s, 3);
  }
  // globular clusters, out in the halo
  for (let k = 0; k < 80; k++) {
    const c = vscale(vrand(R), 9000 + R() * 38000), s = 250 + R() * 250;
    for (let q = 0; q < 25; q++) put(c[0] + g() * s, c[1] + g() * s, c[2] + g() * s, 4);
  }
  // dust along the arms' inner edges (the rest)
  while (i < n) {
    const r = 3500 + Math.pow(R(), 0.8) * (GAL_R - 7000), a = galArm(r, R() < 0.5 ? 0 : 1) - 0.1 * (1 + 6000 / r) + g() * 0.035;
    put(Math.cos(a) * r, g() * 100, Math.sin(a) * r, 5);
  }
  // the grid: each cell's clouds, in a run
  const cellOf = k => { const cx = clamp(Math.floor(pos[k * 3] / GCELL) + GGRID / 2, 0, GGRID - 1), cz = clamp(Math.floor(pos[k * 3 + 2] / GCELL) + GGRID / 2, 0, GGRID - 1); return cz * GGRID + cx; };
  const start = new Int32Array(GGRID * GGRID + 1), order = new Int32Array(n);
  for (let k = 0; k < n; k++) start[cellOf(k) + 1]++;
  for (let c = 0; c < GGRID * GGRID; c++) start[c + 1] += start[c];
  const fill = start.slice(0, -1);
  for (let k = 0; k < n; k++) order[fill[cellOf(k)]++] = k;
  // the glow: every cloud's light (and the dust's shadow) gathered from above, and blurred
  const T = GTEX, glow = new Float32Array(T * T * 3), dustT = new Float32Array(T * T);
  for (let k = 0; k < n; k++) {
    const tx = Math.floor(pos[k * 3] / GTX + T / 2), tz = Math.floor(pos[k * 3 + 2] / GTX + T / 2);
    if (tx < 0 || tz < 0 || tx >= T || tz >= T) continue;
    const o = tz * T + tx, kd = kind[k];
    if (kd === 5) { dustT[o] += 1; continue; }
    const c = GAL_COLS[kd], b = GAL_GLOW[kd];
    glow[o * 3] += c[0] * b; glow[o * 3 + 1] += c[1] * b; glow[o * 3 + 2] += c[2] * b;
  }
  for (let p = 0; p < 3; p++) { blurT(glow, T, 3); blurT(dustT, T, 1); }
  // (and broken up into clumps and wisps)
  for (let z = 0, o = 0; z < T; z++) for (let x = 0; x < T; x++, o++) {
    const m = clamp(0.15 + (fbm(x / 6, z / 6, 9902, 3) - 0.3) * 2.6, 0.12, 1.9);
    glow[o * 3] *= m; glow[o * 3 + 1] *= m; glow[o * 3 + 2] *= m;
  }
  Object.assign(G, { n, pos, kind, alive: new Uint8Array(n).fill(1), grid: { start, order }, glow, dustT, mask: new Uint8Array(GMASK * GMASK).fill(255) });
}
// A box blur of radius 1 over a T x T texture of ch channels, in place.
function blurT(a, T, ch) {
  const tmp = new Float32Array(a.length);
  for (let z = 0; z < T; z++) for (let x = 0; x < T; x++) for (let c = 0; c < ch; c++) {
    const o = (z * T + x) * ch + c;
    tmp[o] = (a[o] * 2 + (x > 0 ? a[o - ch] : 0) + (x < T - 1 ? a[o + ch] : 0)) / 4;
  }
  for (let z = 0; z < T; z++) for (let x = 0; x < T; x++) for (let c = 0; c < ch; c++) {
    const o = (z * T + x) * ch + c;
    a[o] = (tmp[o] * 2 + (z > 0 ? tmp[o - T * ch] : 0) + (z < T - 1 ? tmp[o + T * ch] : 0)) / 4;
  }
}

// ---- entering and leaving ----------------------------------------------------------------------
function holeEnter() {
  const G = GAL3;
  galBuild();
  Object.assign(G, { t: 0, disk: 0, feed: 0, eaten: 0, merge: null, open: false, reach: 0, core: [0, 0, 0] });
  G.world = {
    bodies: [], prim: null, light: { L: null }, intro: holeIntro,
    targets: () => [],
  };
  // you: where the Sun would be, half way out, in an arm, heading along it (round, and a little in)
  const r0 = 26000, a0 = galArm(r0, 0), p = [Math.cos(a0) * r0, 0, Math.sin(a0) * r0];
  const tan = vnorm([-Math.sin(a0), 0, Math.cos(a0)]);
  ballReset(p, vnorm(vadd(tan, vscale(p, 1 / r0), -0.35)), [0, 1, 0]);
  BALL.v = vscale(vnorm(BALL.v), GAL_SPD.cruise);
  G.turn = 0;
  BALL.hole = 1;
  G.last = BALL.p.slice();
  // the camera falls back from right by you (as the star collapsed) out to high above the disk
  BALL.intro = { t: 0, dur: 3, u: vnorm(vadd(vscale(BALL.F, -1), [0, 1, 0], 0.4)), D: boat.len * 0.8, U: [0, 1, 0], f: (VH / 2) / Math.tan(0.55) };
  VX.flash = Math.max(VX.flash, 1); VX.flashCol = [255, 246, 224];
  G.on = true;
  lastView = null;
}
function holeLeave() { GAL3.on = false; }
function holeIntro(I, e, cam) { camSwing(BALL.p, I, e, cam); }

// Steering: left and right turn you, up and down set your speed. The pointer, held, leads you: you
// turn toward it, faster the further ahead of you it is.
function galControls(lock) {
  let turn = 0, thr = 0;
  if (!lock) {
    if (keys.KeyA || keys.ArrowLeft) turn -= 1;
    if (keys.KeyD || keys.ArrowRight) turn += 1;
    if (keys.KeyW || keys.ArrowUp || keys.Space || keys.ShiftLeft || keys.ShiftRight) thr += 1;
    if (keys.KeyS || keys.ArrowDown) thr -= 1;
    thr = clamp(thr, -1, 1);
    if (!turn && !thr && touch.active) {
      const [dx, dy] = pointerFromPlayer(), l = Math.hypot(dx, dy);
      if (l > 12) { const a = Math.atan2(dx, -dy); turn = clamp(a * 1.6, -1, 1); thr = Math.cos(a) * clamp(l / (innerHeight * 0.3), 0, 1); }
    }
  }
  boat.thrust = turn || thr ? 1 : 0;
  return { turn, thr };
}
function galSteer(dt, lock) {
  const G = GAL3, B = BALL, { turn, thr } = galControls(lock), S = GAL_SPD, r = boat.len / 2;
  const grown = 1 + (S.grown - 1) * growthProgress(), want = (thr >= 0 ? S.cruise + (S.fast - S.cruise) * thr : S.cruise + (S.cruise - S.slow) * thr) * grown * speedMult(); // (Full Steam)
  let sp = vlen(B.v), a = sp > 1e-6 ? Math.atan2(B.v[2], B.v[0]) : Math.atan2(B.F[2], B.F[0]);
  sp += (want - sp) * (1 - Math.exp(-dt * S.ease));
  G.turn += (turn * GAL_TURN - G.turn) * (1 - Math.exp(-dt * GAL_TURN_EASE));
  a += G.turn * dt; // (seen from above with x to the right, z comes toward you: clockwise is right)
  const d = Math.hypot(B.p[0], B.p[2]), home = Math.atan2(-B.p[2], -B.p[0]);
  // past the disk's edge you're turned back in; and once it'll have you, the core draws you in
  const edge = smooth01(GAL_EDGE[0], GAL_EDGE[1], d) * 4;
  if (G.open && !B.intro) G.reach = Math.min(1, G.reach + dt / 3);
  const pull = Math.max(edge, G.open ? HOLE_REACH * G.reach : 0) * dt;
  if (pull > 0) a += clamp(angDiff(home, a), -pull, pull);
  // not yet: it throws you off
  const lim = CORE_R + r;
  if (!G.open && d < lim && d > 1e-6) {
    const n = [B.p[0] / d, 0, B.p[2] / d], vn = Math.cos(a) * n[0] + Math.sin(a) * n[2];
    B.p = [n[0] * lim, 0, n[2] * lim];
    if (vn < 0) { a = Math.atan2(Math.sin(a) - 2 * vn * n[2], Math.cos(a) - 2 * vn * n[0]); ballSparks(vadd(B.p, n, -r), 30, ['#ffffff', '#fff2d0', '#ffd88a']); boat.bump = 0.25; }
  }
  B.v = [Math.cos(a) * sp, 0, Math.sin(a) * sp];
}

// ---- a frame ------------------------------------------------------------------------------------
function holeFrame(dt) {
  updateBoat(dt);
  holeUpdate(dt);
  if (boat.cls.space !== 'galaxy') return; // just left for the end
  holeCamera(dt);
  holeRender();
}

function holeUpdate(dt) {
  const G = GAL3, B = BALL, r = boat.len / 2;
  G.t += dt;
  VX.flash = Math.max(0, VX.flash - dt * 0.9);
  if (!G.open && growthProgress() >= CORE_OPEN) G.open = true;
  if (G.merge) { holeMerge(dt); return; }
  const lock = !!(B.intro && B.intro.t < B.intro.dur * 0.4);
  G.last = B.p.slice();
  galSteer(dt, lock);
  ballFly(dt, G.world, { thr: 0, aim: 0 }); // (straight on, the way you're steered)
  // the core: once it'll have you, reach it and merge
  if (G.open && Math.hypot(B.p[0], B.p[2]) < CORE_R + r * 0.5) { G.merge = { t: 0, L0: boat.lenTarget, a: Math.atan2(B.p[2], B.p[0]), v: B.v.slice() }; VX.flash = 0.5; B.path = null; ateSpace(spaceThing('galcore', 0)); return; }
  holeEat(G.last, B.p);
  // swallowing what's in your disk, as fast as you can
  const L2 = boat.lenTarget ** 2, take = Math.min(G.disk, HOLE_EAT * L2 * dt);
  if (take > 0) { G.disk -= take; grow(take / GROW_K, 'flow'); }
  boat.lenTarget = Math.max(boat.lenTarget, lenAtProgress(CORE_OPEN * Math.min(1, G.t / HOLE_T)));
  G.feed += (clamp(G.disk / L2 / 0.6, 0, 1.5) - G.feed) * (1 - Math.exp(-dt * 3));
}

// Everything within reach of the way you came this frame (a capsule) is torn in: gone from the
// galaxy and its glow, and you grow (a few of them seen spiralling down into you).
function holeEat(a, b) {
  const G = GAL3, r = boat.len / 2, rr = r * r, pos = G.pos, al = G.alive, kd = G.kind;
  const ab = vsub(b, a), L2 = vdot(ab, ab) || 1e-9;
  const segD2 = (x, y, z) => { const t = clamp(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / L2, 0, 1), dx = x - a[0] - ab[0] * t, dy = y - a[1] - ab[1] * t, dz = z - a[2] - ab[2] * t; return dx * dx + dy * dy + dz * dz; };
  const x0 = Math.min(a[0], b[0]) - r, x1 = Math.max(a[0], b[0]) + r, z0 = Math.min(a[2], b[2]) - r, z1 = Math.max(a[2], b[2]) + r;
  const { start, order } = G.grid, cl = v => clamp(Math.floor(v / GCELL) + GGRID / 2, 0, GGRID - 1);
  let n = 0, wsum = 0, shown = 0, rec = null;
  for (let cz = cl(z0); cz <= cl(z1); cz++) for (let cx = cl(x0); cx <= cl(x1); cx++) {
    const c = cz * GGRID + cx;
    for (let q = start[c]; q < start[c + 1]; q++) {
      const k = order[q];
      if (!al[k] || segD2(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]) > rr) continue;
      al[k] = 0;
      if (kd[k] === 5) continue;
      n++; wsum += GAL_WORTH[kd[k]];
      { // (the record, by kind and where: record.js)
        const sec = ((Math.atan2(pos[k * 3 + 2], pos[k * 3]) + Math.PI) / (Math.PI * 2) * 8) & 7, T = spaceT('stars', kd[k] + ':' + sec, { k: kd[k], sec });
        const e = (rec ||= new Map()).get(T.key); if (e) e[1]++; else rec.set(T.key, [T, 1]);
      }
      if (shown < 24) { shown++; vxBit([pos[k * 3] - b[0], pos[k * 3 + 1] - b[1], pos[k * 3 + 2] - b[2]], GAL_BITS[kd[k]], 0.4 + Math.random() * 0.5, Math.random() < 0.3); }
    }
  }
  // the trail through the glow (as far down into the disk as you reach)
  const yy = Math.max(0, Math.abs((a[1] + b[1]) / 2) - 400);
  if (yy < r) {
    const rr2 = rr - yy * yy, re = Math.sqrt(rr2), M = G.mask, cm = v => clamp(Math.floor(v / GMX + GMASK / 2), 0, GMASK - 1);
    const mx0 = cm(Math.min(a[0], b[0]) - re), mx1 = cm(Math.max(a[0], b[0]) + re), mz0 = cm(Math.min(a[2], b[2]) - re), mz1 = cm(Math.max(a[2], b[2]) + re);
    const ab2 = ab[0] * ab[0] + ab[2] * ab[2] || 1e-9, soft = Math.min(re * 0.6, Math.max(re * 0.25, GMX * 1.5)); // (a soft edge, a texel or two wide)
    for (let mz = mz0; mz <= mz1; mz++) for (let mx = mx0; mx <= mx1; mx++) {
      const o = mz * GMASK + mx;
      if (!M[o]) continue;
      const x = (mx + 0.5 - GMASK / 2) * GMX, z = (mz + 0.5 - GMASK / 2) * GMX;
      const t = clamp(((x - a[0]) * ab[0] + (z - a[2]) * ab[2]) / ab2, 0, 1), dx = x - a[0] - ab[0] * t, dz = z - a[2] - ab[2] * t, d2 = dx * dx + dz * dz;
      if (d2 < rr2) M[o] = Math.min(M[o], clamp((Math.sqrt(d2) - re + soft) / soft, 0, 1) * 255 | 0);
    }
  }
  if (rec) recordClouds(rec);
  if (n) {
    G.eaten += n;
    G.disk = Math.min(HOLE_DISK * boat.lenTarget ** 2, G.disk + wsum * GAL_PER);
  }
}

// ---- the merger -----------------------------------------------------------------------------------
// You and the core's hole circle each other, closer and faster, and become one: a flash, and
// what's left of the galaxy swirls down into your disk (drawn so: see galSwirl), which burns
// violet now, as the camera closes in on you; then the end.
const MERGE_ONE = 2.6, MERGE_IN = [2.4, 4.8], MERGE_END = 5.4;
function holeMerge(dt) {
  const G = GAL3, m = G.merge, B = BALL, St = STAGES[boat.stage];
  m.t += dt;
  const e = smooth01(0, MERGE_ONE, m.t), d = (CORE_R + boat.len * 0.5) * (1 - e) + 1, w = 0.8 + e * 9;
  m.a += w * dt;
  B.p = [Math.cos(m.a) * d, 0, Math.sin(m.a) * d];
  B.v = m.v; // (the camera keeps its heading: you're seen circling the core, not spun round it)
  boat.lenTarget = Math.max(boat.lenTarget, m.L0 + (St.maxLen - m.L0) * smooth01(0.5, 3.5, m.t));
  if (m.t > MERGE_ONE && !m.flashed) { m.flashed = true; VX.flash = 1; VX.flashCol = [244, 228, 255]; G.disk = 0; }
  m.sw = smooth01(MERGE_IN[0], MERGE_IN[1], m.t);
  if (m.t > MERGE_ONE) G.feed = 1.5;
  vxParticles(dt);
  if (m.t > MERGE_END && boat.stage < STAGES.length - 1) evolve();
}

// ---- the camera -----------------------------------------------------------------------------------
// High above and behind you, looking down on the disk, turning to follow your heading. It drops
// lower and widens as you speed up, and pulls right back for the merger.
function holeCamera(dt) {
  const B = BALL, r = boat.len / 2, sp = vlen(B.v), fast = clamp((sp / boat.cls.maxSpd - 1) / 3, 0, 1), m = GAL3.merge;
  const vh = [B.v[0], 0, B.v[2]], hl = vlen(vh);
  if (hl > 1e-9) B.F = vnorm(vlerp(B.F, vscale(vh, 1 / hl), 1 - Math.exp(-dt * 3.2)));
  const Fs = vnorm([B.F[0], 0, B.F[2]]);
  const D = Math.max(r * HOLE_CHASE, HOLE_VIEW) * (1 + fast * 0.1) * (m ? (1 + 0.7 * smooth01(0, MERGE_ONE, m.t)) * (1 - 0.72 * (m.sw || 0)) : 1);
  const pitch = HOLE_PITCH - fast * 0.22 + (m ? 0.45 * smooth01(0, MERGE_ONE, m.t) - 0.25 * (m.sw || 0) : 0);
  const C = vadd(vadd(B.p, Fs, -D * Math.cos(pitch)), [0, 1, 0], D * Math.sin(pitch));
  const tgt = m ? B.p.slice() : vadd(B.p, Fs, D * 0.3), F = vnorm(vsub(tgt, C)), U = vcross(vnorm(vcross(F, [0, 1, 0])), F);
  const fov = 1.15 + fast * 0.3, cam = { C, F, U, f: (VH / 2) / Math.tan(fov / 2), D, tgt };
  B.U = U;
  const I = B.intro;
  if (I) {
    I.t += dt;
    if (I.t >= I.dur) B.intro = null;
    else holeIntro(I, smooth01(0, I.dur, I.t), cam);
  }
  vcamSet(cam.C, cam.F, cam.U, cam.f, 1);
  VCAM.clip = 0; B.clip = 0;
  ZOOM = VCAM.f / Math.max(1e-9, vlen(vsub(B.p, cam.C)));
}

// ---- drawing ------------------------------------------------------------------------------------
// The glow of the disk (each pixel's ray through the plane of the galaxy, brighter looked at
// slantwise, darkened by its dust, eaten away by your trail) and the clouds of stars over it add
// up their light pixel by pixel; it's posterised along a warm, a cool or a pink ramp, by its
// colour, and dithered. Clouds rushing past streak.
function holeRender() {
  const G = GAL3, B = BALL, w = VW, h = VH, N = w * h, r = boat.len / 2;
  vxFrame();
  galSky();
  if (!G.acc || G.acc.length !== N * 3) { G.acc = new Float32Array(N * 3); G.dust = new Float32Array(N); }
  const acc = G.acc, dust = G.dust, C = VCAM.C, F = VCAM.F, R = VCAM.R, U = VCAM.U, f = VCAM.f, cx = VCAM.cx, cy = VCAM.cy;
  acc.fill(0); dust.fill(0);
  const sw = G.merge ? G.merge.sw || 0 : 0, swS = 1 - 0.99 * sw, swT = sw * 6, swB = Math.min(5, 1 / swS); // (the swirl: scale, twist, brightening)
  // the glow
  const glow = G.glow, dT = G.dustT, M = G.mask, T = GTEX, half = GSPAN / 2;
  for (let j = 0, o = 0; j < h; j++) {
    const vy = (cy - j - 0.5) / f;
    for (let i = 0; i < w; i++, o++) {
      const vx = (i + 0.5 - cx) / f, dx = F[0] + R[0] * vx + U[0] * vy, dy = F[1] + R[1] * vx + U[1] * vy, dz = F[2] + R[2] * vx + U[2] * vy;
      if (dy * C[1] >= 0) continue; // (not toward the disk)
      const t = -C[1] / dy;
      let X = C[0] + dx * t, Z = C[2] + dz * t;
      if (sw) { const q = galSwirlBack(X, Z, swS, swT); X = q[0]; Z = q[1]; }
      if (X <= -half || Z <= -half || X >= half || Z >= half) continue;
      const mu = (X + half) / GMX - 0.5, mv = (Z + half) / GMX - 0.5, mu0 = Math.max(0, mu | 0), mv0 = Math.max(0, mv | 0), mu1 = Math.min(GMASK - 1, mu0 + 1), mv1 = Math.min(GMASK - 1, mv0 + 1), mfu = mu - mu0, mfv = mv - mv0;
      const m = (M[mv0 * GMASK + mu0] * (1 - mfu) + M[mv0 * GMASK + mu1] * mfu) * (1 - mfv) + (M[mv1 * GMASK + mu0] * (1 - mfu) + M[mv1 * GMASK + mu1] * mfu) * mfv;
      if (m < 1) continue;
      // (bilinear)
      const u = (X + half) / GTX - 0.5, v = (Z + half) / GTX - 0.5, u0 = Math.max(0, Math.floor(u)), v0 = Math.max(0, Math.floor(v)), u1 = Math.min(T - 1, u0 + 1), v1 = Math.min(T - 1, v0 + 1), fu = u - u0, fv = v - v0;
      const a00 = v0 * T + u0, a10 = v0 * T + u1, a01 = v1 * T + u0, a11 = v1 * T + u1;
      const slab = Math.min(2.4, Math.sqrt(dx * dx + dy * dy + dz * dz) / Math.abs(dy)) * (m / 255) * (sw ? swB : 1);
      const k00 = (1 - fu) * (1 - fv) * slab, k10 = fu * (1 - fv) * slab, k01 = (1 - fu) * fv * slab, k11 = fu * fv * slab;
      acc[o * 3] = glow[a00 * 3] * k00 + glow[a10 * 3] * k10 + glow[a01 * 3] * k01 + glow[a11 * 3] * k11;
      acc[o * 3 + 1] = glow[a00 * 3 + 1] * k00 + glow[a10 * 3 + 1] * k10 + glow[a01 * 3 + 1] * k01 + glow[a11 * 3 + 1] * k11;
      acc[o * 3 + 2] = glow[a00 * 3 + 2] * k00 + glow[a10 * 3 + 2] * k10 + glow[a01 * 3 + 2] * k01 + glow[a11 * 3 + 2] * k11;
      dust[o] = dT[a00] * k00 + dT[a10] * k10 + dT[a01] * k01 + dT[a11] * k11;
    }
  }
  // the clouds of stars
  const pos = G.pos, kd = G.kind, al = G.alive, vel = B.v, sp = vlen(vel), su = 1 / (sp || 1);
  const ux = (vel[0] * R[0] + vel[1] * R[1] + vel[2] * R[2]) * su, uy = -(vel[0] * U[0] + vel[1] * U[1] + vel[2] * U[2]) * su; // (your way, on screen)
  const streak = Math.max(0, sp - boat.cls.maxSpd * 1.2) * 0.08;
  for (let k = 0; k < G.n; k++) {
    if (!al[k]) continue;
    const t = kd[k];
    if (t === 5) continue;
    let x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2];
    if (sw) { const q = galSwirl(x, z, swS, swT); x = q[0]; z = q[1]; y *= swS; }
    x -= C[0]; y -= C[1]; z -= C[2];
    const d = x * F[0] + y * F[1] + z * F[2];
    if (d < 1) continue;
    const iz = f / d, sx = cx + (x * R[0] + y * R[1] + z * R[2]) * iz, sy = cy - (x * U[0] + y * U[1] + z * U[2]) * iz;
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
    const o = (sy | 0) * w + (sx | 0), c = GAL_COLS[t], b = GAL_SHINE[t] * clamp(iz * 120, 0.3, 1.2) * (sw ? swB : 1);
    acc[o * 3] += c[0] * b; acc[o * 3 + 1] += c[1] * b; acc[o * 3 + 2] += c[2] * b;
    const L = Math.min(14, streak * iz);
    for (let s = 1; s < L; s++) { // rushing past: streaking back along your way
      const qx = (sx - ux * s) | 0, qy = (sy - uy * s) | 0;
      if (qx < 0 || qy < 0 || qx >= w || qy >= h) break;
      const q = (qy * w + qx) * 3, fa = b * (1 - s / L) * 0.7;
      acc[q] += c[0] * fa; acc[q + 1] += c[1] * fa; acc[q + 2] += c[2] * fa;
    }
  }
  // the light, posterised
  const buf = VX.buf, E = GAL_EXPO, nL = 7;
  for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o++) {
    const a = acc[o * 3], g2 = acc[o * 3 + 1], b2 = acc[o * 3 + 2], s = a + g2 + b2;
    if (s <= 0.004) continue;
    const l = (1 - Math.exp(-Math.pow(s * E * Math.exp(-dust[o] * 0.7) / 3, 0.55))) * nL + bayer(i, j) - 0.5;
    if (l < 1) continue;
    const ramp = b2 > a * 0.95 ? 1 : a > g2 * 1.4 ? 2 : 0;
    buf[o] = GAL_RAMPS[ramp][Math.min(nL - 1, l | 0)];
  }
  // the core's black hole: its disk, then it bends everything round it
  const cr = CORE_R * 0.3;
  if (!G.merge || G.merge.t < MERGE_ONE) {
    holeDisk(G.core, cr, [0, 1, 0], CORE_R * 1.3, 1600, G.t * 0.4, 1.2);
    vxHole(G.core, cr, 1, false);
  }
  // you: your disk (bigger and hotter while you feed), your jets, what's falling in, and the bend
  const bp0 = vproj(B.p), kpx = bp0 ? bp0[3] : 1, feed = Math.min(1, G.feed);
  const one = G.merge && G.merge.t > MERGE_ONE, rh = Math.max(r * 0.22 * (1 + 1.4 * sw), 1.6 / kpx), nrm = vnorm(vadd([0, 1, 0], B.F, -0.3));
  holeDisk(B.p, rh, nrm, Math.max(r * (0.6 + 0.4 * feed) * (1 + 0.8 * sw), 7 / kpx), 400 + (feed * 600 | 0) + (sw * 800 | 0), G.t * 3, 0.6 + feed, one ? HOLE_GAS_V : HOLE_GAS);
  if (feed > 0.1) holeJets(B.p, rh, Math.max(r, 10 / kpx) * (1.2 + 2.5 * feed), feed, nrm);
  vxDrawParticles(B.p, false);
  const bp = vxHole(B.p, rh, 1, false, one ? HOLE_RING_V : HOLE_RING);
  vxDust(B.v, Math.max(r, HOLE_VIEW / HOLE_CHASE), B.intro ? 0 : 1);
  vxPresent();
  B.bs = bp;
  if (bp) setPlayerScreen(bp[0], bp[1]);
  if (G.open && !G.merge && !B.intro) ballPointTo(G.core, CORE_R, '#e0b0ff', '#f4e4ff', 'THE CORE');
}

// The swirl, at the very end: everything drawn pulled in toward the middle (by scale s) and
// wound round (by up to tw radians, the inner parts most); galSwirlBack undoes it, for the glow.
function galSwirl(x, z, s, tw) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x) + tw * (1 - Math.min(1, r / GAL_R) * 0.6), rs = r * s;
  return [Math.cos(a) * rs, Math.sin(a) * rs];
}
function galSwirlBack(X, Z, s, tw) {
  const r = Math.hypot(X, Z) / s, a = Math.atan2(Z, X) - tw * (1 - Math.min(1, r / GAL_R) * 0.6);
  return [Math.cos(a) * r, Math.sin(a) * r];
}

// Far off: the dark between the galaxies, and other galaxies, faint smudges at infinity.
let _galSky = null;
function galSky() {
  const buf = VX.buf, w = VX.w, h = VX.h, F = VCAM.F, R = VCAM.R, U = VCAM.U, f = VCAM.f, cx = VCAM.cx, cy = VCAM.cy;
  if (!_galSky) {
    const Rr = rng(9911), cols = ['#2a2e4a', '#3a3450', '#30405a'].map(x => pk(x)), hi = pk('#7a80a8');
    _galSky = [];
    for (let i = 0; i < 90; i++) _galSky.push({ v: vrand(Rr), s: 0.8 + Rr() * 2.4, e: 0.3 + Rr() * 0.7, a: Rr() * Math.PI, c: cols[(Rr() * 3) | 0], hi });
  }
  buf.fill(pk('#03040a'));
  for (const g of _galSky) {
    const v = g.v, dd = vdot(v, F);
    if (dd < 0.05) continue;
    const sx = cx + vdot(v, R) / dd * f, sy = cy - vdot(v, U) / dd * f, s = g.s, ca = Math.cos(g.a), sa = Math.sin(g.a);
    if (sx < -6 || sy < -6 || sx > w + 6 || sy > h + 6) continue;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const x = Math.round(sx) + i, y = Math.round(sy) + j, u = (i * ca + j * sa) / s, q = (-i * sa + j * ca) / (s * g.e), rq = u * u + q * q;
      if (rq > 1 || x < 0 || y < 0 || x >= w || y >= h) continue;
      if (1 - rq > bayer(x, y) * 0.9) buf[y * w + x] = rq < 0.15 ? g.hi : g.c;
    }
  }
}

// Jets: two beams out of your disk's poles, flickering, longer while you feed hardest.
const HOLE_JET = ['#ffffff', '#c8e4ff', '#7fb0ff'].map(x => pk(x));
function holeJets(c, rh, len, feed, n) {
  for (const s of [-1, 1]) for (let q = 0; q < 70; q++) {
    const f = q / 70, d = rh * 1.2 + f * len;
    if (hash01(q, (T * 24) | 0, 9660 + s) > (1 - f) * 0.9 + 0.1) continue;
    const p = vproj(vadd(c, n, s * d));
    if (p) vxPx(p[0], p[1], p[2], HOLE_JET[f < 0.35 ? 0 : f < 0.7 ? 1 : 2], f < 0.25 && feed > 0.6);
  }
}
