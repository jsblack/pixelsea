'use strict';
// ---------------------------------------------------------------------------
// The end of the Archive (docs/GAMEPLAN.md, The Witnesses and the Archive): out
// through the great doors at the far end of the hall, and the set piece, which
// plays as soon as you're through them. It runs inside the Archive's frame
// (archive.js calls in here while ARCH.end is set) and draws with its renderer.
//
//   out    a few steps out onto the plain, on your own; the camera stays back
//          in the doorway
//   come   straight away the pyramid comes to you: it broadens and leans over
//          the plain, the ground shakes, the singularity crackles, while you
//          walk on out under it, a small black figure, and stop; all goes white
//   climb  you're at the foot of its stair (W, or hold, to climb; stand still
//          a moment and you climb anyway). The higher you climb the louder it
//          crackles and the worse you tear, and the halls fall away behind you
//          into nothing, the far end first
//   apart  at the top you come apart into everything you ate, and it all pours
//          into the singularity, with the dust of the halls
//   white  white; the next seed spins like an odometer, a digit settling at a
//          time; then the new world, under a new name for the game (arNextName)
//
//   ?archive=1&climb=1   start at the great doors
//   ] (dev mode)         on to the next part (on the stair: a quarter of the way up)
// ---------------------------------------------------------------------------

// The pyramid (m): its height, base and top half widths, its terraces, its steps, the stair's half
// width; where you stop on the plain (past the doors), and the singularity's height above the top.
const CL = { PH: 75, PB: 60, PT: 7.5, NT: 10, NS: 120, SW: 4.2, stop: 22, sing: 7.5 };
const CL_RATE = 4, CL_AUTO = 3, CL_IDLE = 1.2; // the climb: steps a second, held and on your own; standing still this long (s) before you go on anyway
const CL_OUT = 1.1, CL_COME = 8.5, CL_APART = 6;    // how long you walk out before the pyramid comes, how long it takes to come, and you to come apart (s)
const CL_NAME_KEY = 'bob.name', CL_RUNS_KEY = 'bob.runs', CL_WHITE_KEY = 'bob.white';

function arEndStart() {
  const A = ARCH, H = A.hall, F = A.fig;
  if (A.end) return;
  const V = A.V, C = V ? V.C.slice() : [F.x, AR_CAM.up, F.z - AR_CAM.back];
  const T = V ? [C[0] + V.Fw[0] * 12, C[1] + V.Fw[1] * 12, C[2] + V.Fw[2] * 12] : [F.x, 1.5, F.z + 12];
  const zs = H.Z1 + CL.stop + 0.3, ret = (CL.PB - CL.PT) / CL.NT;
  A.end = {
    ph: 'out', t: 0, T: 0, ck: 1, white: 0, grow: 0, sGrow: 0, c: 0, rate: 0, idle: 0, parts: [], spawn: 0,
    cam: { C, T, k: 0.55 }, zs, zc: zs + CL.PB + ret, rise: CL.PH / CL.NS, run: (CL.PB - CL.PT) / CL.NS, meshes: null, seed: 0, name: '', gone: false,
  };
  A.reading = null; A.panelA = 0; A.near = null;
  F.v = Math.max(F.v, 0.6); F.vs = 0;
}
// Out onto the plain on your own: straight on, toward where you'll stop, CL.stop past the doors.
function arEndWalkOut(dt) {
  const A = ARCH, F = A.fig, d = A.hall.Z1 + CL.stop - F.z;
  F.a += angDiff(0, F.a) * (1 - Math.exp(-dt * 2));
  F.x += (0 - F.x) * (1 - Math.exp(-dt * 0.8));
  F.v += ((d > 0.05 ? Math.min(AR_WALK * 0.75, d * 0.8) : 0) - F.v) * (1 - Math.exp(-dt * 3)); F.vs = 0;
  const st0 = Math.floor(F.phase / Math.PI), oz = F.z;
  F.z = Math.min(A.hall.Z1 + CL.stop, F.z + F.v * dt);
  F.phase += (F.z - oz) / AR_STRIDE * Math.PI;
  if (Math.floor(F.phase / Math.PI) !== st0) arStep(F, Math.floor(F.phase / Math.PI) & 1 ? 1 : -1);
  F.still = F.v < 0.15 ? F.still + dt : 0;
}

function arEndUpdate(dt) {
  const A = ARCH, E = A.end, F = A.fig, H = A.hall;
  E.t += dt; E.T += dt;
  if (E.ph === 'out') {
    // a few steps out onto the plain on your own, the camera staying back in the doorway; then it comes
    arEndWalkOut(dt);
    F.g += (0.3 - F.g) * (1 - Math.exp(-dt));
    arEndAim([0.4, 3.8, H.Z1 - 3], [0, 10.5, H.Z1 + 40], 0.45, dt);
    A.fogK += (3 - A.fogK) * (1 - Math.exp(-dt * 0.5));
    if (E.t > CL_OUT) arEndPhase('come');
  } else if (E.ph === 'come') {
    // the pyramid comes to you: it broadens and leans over the plain, the ground shakes; you walk on
    // out under it, and stop
    const g = smooth01(0.4, CL_COME - 0.8, E.t);
    E.grow = g;
    AR_PYR.el = 0.5 + 0.17 * g; AR_PYR.hw = 0.95 + 0.2 * g; AR_PYR.az = 0.1 * (1 - g); // (to where the real one will stand)
    E.ck = 1 + 5 * g;
    A.shake = 0.04 + 0.3 * smooth01(1, CL_COME, E.t);
    F.g += (0.3 + 0.5 * g - F.g) * (1 - Math.exp(-dt * 2));
    arEndWalkOut(dt);
    A.fogK += (3 - A.fogK) * (1 - Math.exp(-dt * 0.5));
    if (Math.random() < dt * 30 * g) arEndDust(H.Z1 + 4 + Math.random() * 30, (Math.random() - 0.5) * 60, 0.1, 1);
    arEndAim([0.4, 3.4, H.Z1 - 3], [0, 11 + 5 * g, H.Z1 + 40], 0.6, dt);
    E.white = smooth01(CL_COME - 1.3, CL_COME, E.t);
    if (E.t >= CL_COME) arEndPhase('climb');
  } else if (E.ph === 'climb') {
    arEndClimb(dt);
  } else if (E.ph === 'apart') {
    arEndApart(dt);
  } else if (E.ph === 'white') {
    E.white = 1;
    if (!E.gone && E.t > arEndOdoT()) arEndFinish();
  }
  arEndParts(dt);
  A.view = arLook(E.cam.C, E.cam.T);
}

// The camera eases toward a shot: a place, and a point to look at.
function arEndAim(C, T, k, dt) {
  const cam = ARCH.end.cam, q = 1 - Math.exp(-dt * k);
  for (let i = 0; i < 3; i++) { cam.C[i] += (C[i] - cam.C[i]) * q; cam.T[i] += (T[i] - cam.T[i]) * q; }
}
function arLook(C, T) {
  const dx = T[0] - C[0], dy = T[1] - C[1], dz = T[2] - C[2];
  return { C: C.slice(), yaw: Math.atan2(dx, dz), pitch: clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.35, 1.35) };
}

function arEndPhase(ph) {
  const A = ARCH, E = A.end, H = A.hall, F = A.fig;
  E.ph = ph; E.t = 0;
  if (ph === 'come') { E.ck = 1; return; }
  if (ph === 'climb') {
    // at the white's height: the pyramid is here, and you're at the foot of its stair
    arEndBuild();
    AR_PYR.on = false;
    H.roofGone = true;
    A.fogK = 1.6; A.shake = 0.02; A.frags = arFragTiles(-1);
    Object.assign(F, { x: 0, y: 0, z: E.zs - 0.25, a: 0, v: 0, va: 0, still: 0 });
    E.c = 0; E.rate = 0; E.idle = 0; E.white = 1;
    E.cam.C = [10, 2.4, E.zs - 17]; E.cam.T = [0, 34, E.zc]; // (low and wide: the stair going up and up)
    return;
  }
  if (ph === 'apart') { F.v = 0; return; }
  if (ph === 'white') {
    E.white = 1; E.parts.length = 0;
    E.seed = (Math.random() * 1e9) | 0;
    let runs = 0;
    try { runs = +(localStorage.getItem(CL_RUNS_KEY) || 0) || 0; } catch (e) { /* (no storage) */ }
    E.runs = runs + 1;
    E.name = arNextName(A.rec, E.runs, TITLE.text);
  }
}

// ---- the pyramid -------------------------------------------------------------------------------------
// Ten terraces, a stair up the middle of the near face between two balustrades, and on top a pyramidion
// with no point: the singularity hangs where its point should be.
function arEndBuild() {
  const E = ARCH.end, { PH, PB, NT, NS, SW } = CL, th = PH / NT, ret = (PB - CL.PT) / NT, zs = E.zs, zc = E.zc, rise = E.rise, run = E.run, out = [];
  for (let k = 0; k < NT; k++) { // (each terrace with a chamfered cornice, catching the light)
    const M = arMesh(), hk = PB - k * ret;
    arBox(M, { x: 0, y: th * (k + 0.5) - 0.2, z: zc }, hk, th / 2 - 0.2, hk, AM.pyr);
    arLathe(M, { x: 0, y: th * (k + 1) - 0.4, z: zc, ry: Math.PI / 4 }, [[hk * Math.SQRT2, 0], [(hk - 0.4) * Math.SQRT2, 0.4]], 4, AM.iron, null, [0, 1]);
    out.push(arFinish(M));
  }
  for (let i0 = 0; i0 < NS; i0 += 20) { // (the stair in flights, so each can be skipped when it's off screen)
    const M = arMesh();
    for (let i = i0; i < i0 + 20 && i < NS; i++) {
      const z0 = zs + i * run, z1 = z0 + run, y0 = i * rise, y1 = y0 + rise;
      const n = 0.09; // (each step's nosing chamfered, so the steps show from below)
      arQuad(M, [-SW, y1, z0 + n], [SW, y1, z0 + n], [SW, y1, z1], [-SW, y1, z1], AM.pyr, [0, y1 - 0.1, (z0 + z1) / 2]);
      arQuad(M, [-SW, y1 - n, z0], [SW, y1 - n, z0], [SW, y1, z0 + n], [-SW, y1, z0 + n], AM.stone, [0, y1 - n, z0 + n]);
      arQuad(M, [-SW, y0, z0], [SW, y0, z0], [SW, y1 - n, z0], [-SW, y1 - n, z0], AM.pyr, [0, (y0 + y1) / 2, z0 + 0.1]);
    }
    out.push(arFinish(M));
  }
  const zt = zs + NS * run, B = arMesh();
  for (const sg of [-1, 1]) arPrism(B, { x: sg * (SW + 0.55), ry: -Math.PI / 2 }, [[zs - 0.7, 0], [zt, 0], [zt, PH + 1.5], [zs - 0.7, 0.53]], 1.1, AM.pyr);
  out.push(arFinish(B));
  const P = arMesh();
  arLathe(P, { x: 0, y: PH, z: zc, ry: Math.PI / 4 }, [[6.5 * Math.SQRT2, 0], [2.2 * Math.SQRT2, 4]], 4, AM.pyr, null, [0, 1]);
  out.push(arFinish(P));
  E.meshes = out;
  E.S = [0, PH + CL.sing, zc]; // (the singularity: above the pyramidion's broken top)
  // what falls away as you climb, the far end of the hall first
  const H = ARCH.hall, span = H.Z1 + 3 - H.Z0, R = rng(ihash(4, 5, 9961));
  for (const M of H.meshes) {
    if (M.bs[2] > H.Z1 + 18 && Math.abs(M.bs[0]) < PB + 4) { M.gone = true; continue; } // (where the pyramid came down)
    M.fall = 0.06 + 0.62 * clamp((M.bs[2] - H.Z0) / span, 0, 1.2) + R() * 0.12;
  }
  for (const e of H.ex) e.M.fall = 0.06 + 0.62 * clamp((e.z - H.Z0) / span, 0, 1) + R() * 0.1;
}
function arEndMeshes() {
  const E = ARCH.end;
  if (E && E.meshes) for (const M of E.meshes) arDrawMesh(M, 0);
}

// The halls falling away behind you: each piece sinks into the floor in a cloud of dust, and the
// floor under it goes, into nothing.
function arEndCrumble(s) {
  const H = ARCH.hall;
  H.fallS = s;
  const sink = M => {
    if (M.gone || M.fall === undefined) return;
    const u = clamp((s - M.fall) / 0.2, 0, 1);
    if (u > 0 && !M.dusted) { M.dusted = true; const r = M.bs[3]; for (let k = 0; k < 6 + Math.min(18, r * 2); k++) arEndDust(M.bs[2] + (Math.random() - 0.5) * r, M.bs[0] + (Math.random() - 0.5) * r, Math.random() * Math.min(8, M.bs[1] + r * 0.5), 1.4); }
    M.oy = 18 * u * u;
    if (u >= 1) M.gone = true;
  };
  H.meshes.forEach(sink);
  for (const e of H.ex) sink(e.M);
}
function arEndDust(z, x, y, k) {
  const A = ARCH, R = Math.random, sh = R();
  if (A.trail.length > 3000) return;
  A.trail.push({ x, y, z, vy: (0.5 + R() * 1.6) * k, vx: (R() - 0.5) * 0.8, vz: (R() - 0.5) * 0.8, t: 0, life: 1.6 + R() * 2.6, c: AR_RAMPS[sh < 0.5 ? AM.marble : AM.stone][2 + ((R() * 3) | 0)] });
}

// ---- the climb -------------------------------------------------------------------------------------
function arEndClimb(dt) {
  const A = ARCH, E = A.end, F = A.fig, N = CL.NS, top = N + 10;
  E.white = 1 - smooth01(0, 1.6, E.t);
  // W (or the pointer, held) climbs; stand still a moment and you climb anyway, slower
  const up = keys.KeyW || keys.ArrowUp || keys.Space || touch.active;
  E.idle = up ? 0 : E.idle + dt;
  const s = clamp(E.c / N, 0, 1), want = E.t < 1.4 ? 0 : (up ? CL_RATE : E.idle > CL_IDLE ? CL_AUTO : 0) * (1 - 0.25 * s);
  E.rate += (want - E.rate) * (1 - Math.exp(-dt * 4));
  E.c = Math.min(top, E.c + E.rate * dt);
  arEndPlace(E.c);
  F.v = clamp(E.rate / CL_RATE, 0, 1) * AR_WALK; F.phase = E.c * Math.PI; F.still = E.rate < 0.2 ? F.still + dt : 0;
  F.g += (Math.min(1, 0.45 + 0.75 * s) - F.g) * (1 - Math.exp(-dt * 2));
  E.ck = 1.5 + 8 * s;
  A.shake = 0.012 + 0.05 * s;
  arEndCrumble(s);
  // torn off you as you go, drawn up into it
  E.spawn += dt * (6 + 60 * s);
  while (E.spawn >= 1) { E.spawn--; arEndPart(true, 2.2 + Math.random() * 2); }
  // the shots: behind you, looking up the stair; then from above, looking back down past you at the
  // halls falling away; then behind you again, looking up at it
  const fy = F.y, fz = F.z, S = E.S;
  const shA = [[2.4, fy + 1.1, fz - 6.2], [0, fy + 6.5, fz + 5]];
  const shB = [[-6.2, fy + 7.5, fz + 2.2], [0.6, fy - 3.5, fz - 9]];
  const shC = [[-1.9, fy + 1.5, fz - 4.4], S];
  const shT = [[4.5, CL.PH + 3.4, E.zc - 17.5], [0, CL.PH + 4.2, E.zc - 3]];
  const wB = smooth01(0.3, 0.38, s) * (1 - smooth01(0.64, 0.72, s)), wC = smooth01(0.6, 0.75, s), wT = smooth01(N - 2, top, E.c);
  const mix = (a, b, w) => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
  let C = mix(shA[0], shC[0], wC), T = mix(shA[1], shC[1], wC);
  C = mix(mix(C, shB[0], wB), shT[0], wT); T = mix(mix(T, shB[1], wB), shT[1], wT);
  arEndAim(C, T, E.t < 1 ? 0.25 : 0.9, dt);
  if (E.c >= top) arEndPhase('apart');
}
// Where you stand, c steps up (past the last, walking on across the top).
function arEndPlace(c) {
  const E = ARCH.end, F = ARCH.fig, N = CL.NS;
  if (c <= N) { const i = Math.floor(c), f = c - i, e = f * f * (3 - 2 * f); F.y = E.rise * Math.min(N, i + e); F.z = E.zs - 0.25 + E.run * c; }
  else { F.y = CL.PH; F.z = E.zs - 0.25 + E.run * N + (c - N) * 0.45; }
  F.x = 0;
}

// ---- coming apart -------------------------------------------------------------------------------------
function arEndApart(dt) {
  const A = ARCH, E = A.end, F = A.fig, H = A.hall;
  F.v = 0; F.still += dt; F.g = 1;
  F.cut = smooth01(1, 4.2, E.t);
  E.sGrow = smooth01(2.5, CL_APART, E.t);
  E.ck = 10 + 10 * E.sGrow;
  A.shake = 0.06 + 0.12 * E.sGrow;
  arEndCrumble(1);
  // you, into everything you ate, and the dust of the halls with you
  const body = E.t > 0.8 && E.t < 4.6 ? 420 : 40, world = E.t > 0.3 && E.t < 5.4 ? 600 : 0;
  E.spawn += dt * (body + world);
  while (E.spawn >= 1) { E.spawn--; if (Math.random() * (body + world) < body) arEndPart(true, 1.4 + Math.random() * 1.8); else arEndPart(false, 2 + Math.random() * 2.4); }
  arEndAim([4.5 - 2 * E.sGrow, CL.PH + 3.4 + 2 * E.sGrow, E.zc - 17.5 + 3 * E.sGrow], [0, CL.PH + 4.5 + 2 * E.sGrow, E.zc - 2], 0.7, dt);
  E.white = smooth01(CL_APART - 1.5, CL_APART, E.t);
  if (E.t >= CL_APART) arEndPhase('white');
}

// A mote drawn into the singularity: off you, or up off the plain and the ruins.
function arEndPart(you, d) {
  const A = ARCH, E = A.end, F = A.fig, H = A.hall, R = Math.random;
  if (E.parts.length > 4000 || !E.S) return;
  let x, y, z, c;
  if (you) { x = F.x + (R() - 0.5) * 0.45; y = (F.y || 0) + 0.1 + R() * 1.75; z = F.z + (R() - 0.5) * 0.3; }
  else { x = (R() - 0.5) * 80; z = H.Z0 + R() * (E.zc + 30 - H.Z0); y = R() * 4; if (Math.abs(x) < CL.PB && z > E.zc - CL.PB) y += CL.PH * clamp(1 - Math.max(Math.abs(x), Math.abs(z - E.zc)) / CL.PB, 0, 1); }
  if (!you || R() < 0.7) { const fr = A.frags; c = fr[(R() * fr.length) | 0][(R() * 256) | 0]; } else c = R() < 0.6 ? AR_FIGC.ghost : AR_FIGC.rim;
  E.parts.push({ x, y, z, t: 0, d, a: R() * AR_TAU, r: 0.5 + R() * (you ? 3 : 9), sp: (R() < 0.5 ? -1 : 1) * (3 + R() * 4), c, px: x, py: y, pz: z });
}
function arEndParts(dt) {
  const E = ARCH.end, S = E.S, P = E.parts;
  if (!S) return;
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i], u = (p.t += dt) / p.d;
    if (u >= 1) { P.splice(i, 1); continue; }
    const e = u * u, a = p.a + u * p.sp, r = p.r * (1 - e);
    p.px = p.x + (S[0] - p.x) * e + Math.cos(a) * r; p.py = p.y + (S[1] - p.y) * e + Math.sin(u * 7 + p.a) * r * 0.25; p.pz = p.z + (S[2] - p.z) * e + Math.sin(a) * r;
  }
}

// ---- drawing: the singularity at the top, and what pours into it ------------------------------------------
function arEndDraw(V) {
  const A = ARCH, E = A.end, w = A.w, h = A.h, buf = A.buf, zb = A.zb;
  if (!E.S || AR_PYR.on) return;
  // the motes
  for (const p of E.parts) {
    const s = arProj(V, p.px, p.py, p.pz);
    if (!s) continue;
    const x = s[0] | 0, y = s[1] | 0;
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const o = y * w + x;
    if (zb[o] > 1 / (s[2] - 0.05)) continue;
    buf[o] = p.c;
    if (s[2] < 5 && x + 1 < w) buf[o + 1] = p.c;
  }
  const S = arProj(V, E.S[0], E.S[1], E.S[2]);
  if (!S) return;
  const sx = S[0], sy = S[1], k = V.f / S[2], wS = 1 / S[2], g = E.sGrow;
  // its glow, over everything
  const R = Math.min(220, k * (10 + 16 * g)), str = 0.5 + A.flash * 0.5 + g * 0.9 + (Math.random() < 0.1 ? 0.15 : 0);
  const x0 = Math.max(0, Math.floor(sx - R)), x1 = Math.min(w - 1, Math.ceil(sx + R)), y0 = Math.max(0, Math.floor(sy - R)), y1 = Math.min(h - 1, Math.ceil(sy + R));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = Math.hypot(x - sx, y - sy) / R;
    if (d >= 1) continue;
    const q = (1 - d) * (1 - d) * str, o = y * w + x, c = buf[o];
    const r = Math.min(255, (c & 255) + q * 120), gg = Math.min(255, ((c >> 8) & 255) + q * 78), b = Math.min(255, ((c >> 16) & 255) + q * 205);
    buf[o] = 0xff000000 | (b << 16) | (gg << 8) | r;
  }
  // its arcs, its ring and its white point, where nothing nearer is
  const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h && zb[y * w + x] <= wS) buf[y * w + x] = c; };
  const line = (xa, ya, xb, yb, c) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(xb - xa), Math.abs(yb - ya)))); for (let i = 0; i <= n; i++) put(xa + (xb - xa) * i / n, ya + (yb - ya) * i / n, c); };
  const WH = AR_SKY[11], VI = AR_SKY[7], DV = AR_SKY[6], GO = pk('#ffe2a0'), ka = k * 0.3 * (1 + 1.5 * g);
  for (const arc of A.arcs) {
    const p = arc.pts;
    for (let i = 0; i < p.length - 1; i++) line(sx + p[i][0] * ka, sy + p[i][1] * ka, sx + p[i + 1][0] * ka, sy + p[i + 1][1] * ka, arc.d ? DV : i < 2 ? WH : i < 4 ? VI : DV);
  }
  const rr = k * (2.4 + 2 * g), n = Math.max(16, Math.round(rr * 7));
  for (let i = 0; i < n; i++) { const a = (i / n) * AR_TAU, s = Math.sin(a * 3 + A.t * 5) + Math.random() * 0.6; if (s > 0.2) put(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr * 0.55, s > 1 ? GO : VI); }
  const cr = Math.max(1.2, k * (0.45 + 1.6 * g));
  for (let y = Math.floor(sy - cr); y <= Math.ceil(sy + cr); y++) for (let x = Math.floor(sx - cr); x <= Math.ceil(sx + cr); x++) if (Math.hypot(x - sx, y - sy) <= cr) put(x, y, Math.random() < 0.85 ? WH : VI);
}

// Over the frame: the white, and in it the next seed, spinning.
function arEndOverlay() {
  const E = ARCH.end;
  if (!E || E.white <= 0) return;
  ctx.fillStyle = `rgba(255,255,255,${Math.min(1, E.white).toFixed(3)})`; ctx.fillRect(0, 0, VW, VH);
  if (E.ph !== 'white') return;
  // an odometer: each digit rolls, and settles, left to right
  const [vw, vh] = visSize(), ds = String(E.seed), sc = clamp(Math.round(vh / 42), 3, 9);
  const cw = Math.max(...'0123456789'.split('').map(d => textWidth(d, sc))) + sc * 2, ch = FONT_H * sc, x0 = Math.round((vw - cw * ds.length) / 2), y0 = Math.round(vh * 0.46 - ch / 2);
  const t = E.t, a = smooth01(0.1, 0.6, t);
  ctx.save();
  ctx.globalAlpha = a;
  for (let j = 0; j < ds.length; j++) {
    const tj = 0.8 + j * 0.32, u = clamp(t / tj, 0, 1), D = 10 * (3 + j) + +ds[j], p = D * (1 - (1 - u) ** 3), d = Math.floor(p) % 10, fr = p - Math.floor(p);
    const x = x0 + j * cw + cw / 2;
    ctx.save();
    ctx.beginPath(); ctx.rect(x0 + j * cw, y0 - sc, cw, ch + sc * 2); ctx.clip();
    const col = u >= 1 ? '#140e1e' : '#4a4058';
    drawText(ctx, String(d), x, y0 - fr * (ch + sc * 2), col, sc, 'c', null);
    drawText(ctx, String((d + 1) % 10), x, y0 + (1 - fr) * (ch + sc * 2), col, sc, 'c', null);
    ctx.restore();
  }
  ctx.restore();
}
const arEndOdoT = () => 0.8 + (String(ARCH.end.seed).length - 1) * 0.32 + 1.9;

// Out of the white, into the new world: under its new name.
function arEndFinish() {
  const E = ARCH.end;
  E.gone = true;
  try {
    localStorage.setItem(CL_RUNS_KEY, String(E.runs));
    localStorage.setItem(CL_NAME_KEY, E.name);
    sessionStorage.setItem(CL_WHITE_KEY, '1');
  } catch (e) { /* (no storage: the old name, then) */ }
  if (/[?&]stay=1/.test(location.search)) return; // (testing: stay in the white)
  location.href = location.pathname + '?seed=' + E.seed;
}

// (dev: on to the next part)
function arEndSkip() {
  const A = ARCH, E = A.end, H = A.hall;
  if (E.ph === 'out') arEndPhase('come');
  else if (E.ph === 'come') { E.white = 1; arEndPhase('climb'); E.t = 1.6; }
  else if (E.ph === 'climb') { if (E.c >= CL.NS) E.c = CL.NS + 10; else E.c = Math.min(CL.NS, Math.floor(E.c / (CL.NS / 4) + 1) * CL.NS / 4); }
  else if (E.ph === 'apart') arEndPhase('white');
  else if (!E.gone) arEndFinish();
}

function arEndDevLine() {
  const E = ARCH.end, F = ARCH.fig;
  return `end      ${E.ph} ${E.t.toFixed(1)} s (${E.T.toFixed(0)} s in all)   ${E.ph === 'climb' ? `step ${E.c.toFixed(1)} of ${CL.NS}, ${E.rate.toFixed(1)}/s, ` : ''}you at ${F.z.toFixed(1)} m, ${(F.y || 0).toFixed(1)} up, glitch ${F.g.toFixed(2)}${F.cut ? ', cut ' + F.cut.toFixed(2) : ''}   motes ${E.parts.length}, dust ${ARCH.trail.length}   crackle ×${E.ck.toFixed(1)}${E.name ? '   next: ' + E.seed + ' as ' + E.name : ''}`;
}

// ---- the game's new name ----------------------------------------------------------------------------------
// After each run the game is renamed for what you did in it, from the run's record; the names darken
// the more runs you finish. Kept in local storage (CL_NAME_KEY); title.js sets the title card with it.
function arNextName(rec, runs, cur) {
  const R = rng(ihash(runs, ((rec && rec.seed) | 0) & 0xffff, 9962)), G = rec ? rec.groups : [];
  const clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9' .,!-]/g, ' ').replace(/\s+/g, ' ').trim();
  // the biggest city you ate; the people you ate most of; and how many worlds went
  let city = null, cs = 0;
  for (const g of G) if (g.kind === 'city' && g.souls > cs && clean(g.name).length <= 13) { cs = g.souls; city = clean(g.name); }
  const by = new Map();
  for (const g of G) if (g.ck && g.souls) by.set(g.ck, (by.get(g.ck) || 0) + g.souls);
  let people = null, ps = 0;
  for (const [ck, n] of by) if (n > ps) { const [cx, cy] = String(ck).split(',').map(Number); if (Number.isFinite(cx) && Number.isFinite(cy)) { ps = n; people = clean(culture(cx, cy).people); } }
  let worlds = 1;
  for (const g of G) worlds += g.kind === 'world' ? 1 : g.kind === 'stars' ? g.n * 3 : g.kind === 'web' ? g.n * 400 : g.kind === 'galcore' ? 40 : 0;
  worlds = Math.min(999999999, Math.round(worlds));
  const tiers = [
    ['~THE/HUNGRIEST/~OF BOATS', '~THE/GREEDIEST/~OF BOATS'],
    ['~THE/EMPTIEST/~OF BOATS', '~THE/WAKE/~OF RUIN', '~THE/HUNGRIEST/~OF THINGS', city && '~THE/EATER/~OF ' + city],
    [people && '~THE/LAST/~OF THE ' + people, worlds > 2 && '~THE/RUIN/~OF ' + worlds.toLocaleString('en-US') + ' WORLDS', '~THE/MOUTH/~OF THE SEA', '~THE/HUNGER/~OF BOATS', city && '~THE/EATER/~OF ' + city],
    ['~THE/UNMAKING/~OF EVERYTHING', '~THE/END/~OF ALL THINGS', '~THE/HUNGER/~AT THE END', '~THE/LAST/~OF ALL BOATS', worlds > 2 && '~THE/RUIN/~OF ' + worlds.toLocaleString('en-US') + ' WORLDS'],
  ];
  const tier = runs <= 1 ? 0 : runs <= 3 ? 1 : runs <= 7 ? 2 : 3;
  const pool = tiers[tier].filter(n => n && n !== cur);
  return pool.length ? pool[(R() * pool.length) | 0] : tiers[0][0];
}
