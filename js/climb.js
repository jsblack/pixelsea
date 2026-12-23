'use strict';
// ---------------------------------------------------------------------------
// The end of the Archive (docs/GAMEPLAN.md, The Witnesses and the Archive): out
// through the great doors at the far end of the hall, and the set piece, which
// plays as soon as you're through them. It runs inside the Archive's frame
// (archive.js calls in here while ARCH.end is set) and draws with its renderer.
//
//   out    you walk out onto the plain on your own, the camera following you out
//          through the doors
//   come   the pyramid rises out of the plain before you, the ground shaking,
//          in place of the one in the sky, while you walk on to its foot. Once
//          the camera's clear of the doors it starts to pull back and wheel
//          round, in one move that lasts to the top of the stair (arEndOrbit)
//   climb  you climb its stair, whatever you do:
//          on the beat (CL_BEAT), a heavy plod at first, a footfall to a beat,
//          then faster and freer as the camera pulls back and wheels round
//          to the side, the halls on one hand and the pyramid on the other, until the whole pyramid stands small on the plain. Click (or
//          tap, or hold) anywhere and a meteor comes down there: it blows holes
//          in the pyramid, the halls and the plain, and in you if you're under
//          it, but you go on climbing all the same, a flicker of yourself,
//          stepping on air where the stair's gone. Aim at the singularity and
//          it takes the meteor. (They come as soon as the pyramid's up.) The higher you climb the louder it crackles
//          and the worse you tear, and the halls fall away behind you into
//          nothing, the far end first
//   apart  at the top you come apart into everything you ate, and it all pours
//          into the singularity, with the dust of the halls
//   white  white; the next seed spins like an odometer, a digit settling at a
//          time; then the new world, under a new name for the game (arNextName)
//
//   ?archive=1&climb=1   start at the great doors
//   ] (dev mode)         on to the next part (on the stair: a quarter of the way up)
//
// For music to keep time with: the climb's start dispatches 'bob:climb' on the
// window (detail: bpm, first, times: every footfall's time, s into the climb),
// and each footfall 'bob:footfall' (detail: i, n, t, beat, heavy, wrecked).
// ---------------------------------------------------------------------------

// The pyramid (m): its height, base and top half widths, its terraces, its steps, the stair's half
// width; where you stop on the plain (past the doors), and the singularity's height above the top.
const CL = { PH: 75, PB: 60, PT: 7.5, NT: 10, NS: 120, SW: 4.2, stop: 22, sing: 7.5 };
const CL_OUT = 1.1, CL_RISE = 5, CL_APART = 6;       // how long you walk out before the pyramid comes, how long it takes to rise, and you to come apart (s)
const CL_WALK = 3.4;                                  // how fast you walk out to it (m/s)
// The climb's beat, for music to keep to: a tempo; the first footfall (s into the climb); and the plan, [footfalls, to a beat] in turn: 136 footfalls (the 120 stairs, then 16 across
// the top) in 56 beats, 14 bars of four. A footfall lands on its beat exactly.
const CL_BEAT = { bpm: 70, first: 1.2, plan: [[16, 1], [32, 2], [80, 4], [8, 2]] };
const CL_FLOW = [10, 52];                             // the plod gives way to a run between these footfalls
// The camera's move, from the great doors to the top: how far out it ends (m), and which way it looks
// from then (rad: π is from right behind you, 3π/2 from your left, side on to the halls and the
// pyramid both); by what share of the way it's out there, and has wheeled round; how fast it drifts
// round besides (rad/s); how high it looks down from at the end (rad); how long before the climb it
// starts, about (s); how near it comes in as you come apart.
const CL_CAM = { far: 200, az: 4.55, out: 0.64, round: 0.27, drift: 0.004, el: 0.44, lead: 5, top: 24 };
// The halls fall away behind you between these shares of the climb, the far end first (late, so there's
// time to bring meteors down on them).
const CL_FALL = [0.5, 0.85];
// Meteors: how long one falls (s); how often they come while you hold (s); how big a hole is (a share
// of how far off it is, m, and its least and most); how long a hole glows (s); how many holes are kept
// (the oldest heals); how near the singularity (in its radii, on screen) counts as aiming at it.
const CL_MET = { fall: 0.62, every: 0.2, k: 0.055, r: [2.8, 14], cool: 4, max: 120, sing: 0.7 };
const CL_NAME_KEY = 'bob.name', CL_RUNS_KEY = 'bob.runs', CL_WHITE_KEY = 'bob.white';

function arEndStart() {
  const A = ARCH, H = A.hall, F = A.fig;
  if (A.end) return;
  const V = A.V, C = V ? V.C.slice() : [F.x, AR_CAM.up, F.z - AR_CAM.back];
  const T = V ? [C[0] + V.Fw[0] * 12, C[1] + V.Fw[1] * 12, C[2] + V.Fw[2] * 12] : [F.x, 1.5, F.z + 12];
  const zs = H.Z1 + CL.stop + 0.3, ret = (CL.PB - CL.PT) / CL.NT;
  A.end = {
    ph: 'out', t: 0, T: 0, ck: 1, white: 0, grow: 0, sGrow: 0, c: 0, rate: 0, idle: 0, parts: [], spawn: 0,
    cam: { C, T }, zs, zc: zs + CL.PB + ret, rise: CL.PH / CL.NS, run: (CL.PB - CL.PT) / CL.NS, meshes: null, seed: 0, name: '', gone: false,
    ff: null, Nf: 0, fi: 0, si: 1, topS: 0, flow: 0, zoom: 0, D: 0, orb: null, o0: null, oT: 0, up: false, kick: 0, boom: 0,
    mets: [], blasts: [], bv: null, craters: [], cr: null, fx: [], held: false, holdT: 0, eaten: 0,
  };
  A.reading = null; A.panelA = 0; A.near = null;
  F.vs = 0;
  if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); // (the mouse is yours again: out there it brings down meteors)
}
// Out onto the plain on your own: straight on, toward where you'll stop, CL.stop past the doors.
function arEndWalkOut(dt) {
  const A = ARCH, F = A.fig, d = A.hall.Z1 + CL.stop - F.z;
  F.a += angDiff(0, F.a) * (1 - Math.exp(-dt * 2));
  F.x += (0 - F.x) * (1 - Math.exp(-dt * 0.8));
  F.v += ((d > 0.05 ? Math.min(CL_WALK, d * 1.6 + 0.2) : 0) - F.v) * (1 - Math.exp(-dt * 3)); F.vs = 0;
  arJumpKey(F, dt, true); // (you can still jump)
  const st0 = Math.floor(F.phase / Math.PI), oz = F.z;
  F.z = Math.min(A.hall.Z1 + CL.stop, F.z + F.v * dt);
  if (!F.jy) F.phase += (F.z - oz) / arStride(F) * Math.PI;
  if (Math.floor(F.phase / Math.PI) !== st0) arStep(F, Math.floor(F.phase / Math.PI) & 1 ? 1 : -1);
  F.still = F.v < 0.15 ? F.still + dt : 0;
}

function arEndUpdate(dt) {
  const A = ARCH, E = A.end, F = A.fig, H = A.hall;
  E.t += dt; E.T += dt;
  if (E.ph === 'out') {
    arEndWalkOut(dt);
    F.g += (0.3 - F.g) * (1 - Math.exp(-dt));
    arEndFollow(dt);
    A.fogK += (2.4 - A.fogK) * (1 - Math.exp(-dt * 0.5));
    if (E.t > CL_OUT) arEndPhase('come');
  } else if (E.ph === 'come') {
    // the pyramid rises out of the plain, and the one in the sky (never more than a likeness of it)
    // draws in behind it and is gone; you walk on out to its foot, and stop
    const g = smooth01(0, CL_RISE, E.t), sink = (CL.PH + CL.sing + 4) * (1 - g);
    E.grow = g;
    for (const M of E.meshes) M.oy = sink;
    E.S[1] = CL.PH + CL.sing - sink;
    if (AR_PYR.on) {
      const C = E.cam.C, el = Math.atan2(E.S[1] - C[1], Math.hypot(E.S[0] - C[0], E.S[2] - C[2]));
      AR_PYR.az = 0.1 * (1 - smooth01(0, CL_RISE * 0.45, E.t)); AR_PYR.hw = 0.95 - 0.35 * smooth01(0, CL_RISE * 0.5, E.t);
      if (el >= AR_PYR.el) AR_PYR.on = false; // (its point has reached the other's: they change places)
    }
    if (g >= 1 && !E.up) { E.up = true; F.lit = 1; if (!matchMedia('(pointer: coarse)').matches) canvas.style.cursor = 'crosshair'; }
    E.ck = 1 + 5 * g;
    A.shake = 0.02 + 0.26 * smooth01(0, 1, E.t) * (1 - smooth01(CL_RISE - 1.2, CL_RISE, E.t));
    F.g += (0.3 + 0.3 * g - F.g) * (1 - Math.exp(-dt * 2));
    arEndWalkOut(dt);
    for (let k = 0; k < 10 && g < 1; k++) { const a = (Math.random() - 0.5) * 2 * CL.PB; arEndDust(E.zs + (Math.random() - 0.3) * 3, a, 0.2, 2.5); } // (along its foot)
    arEndClear(E.t);
    arEndOrbit(E, dt);
    arEndMeteors(dt);
    if (g >= 1 && F.z > E.zs - 0.35) arEndPhase('climb');
  } else if (E.ph === 'climb') {
    arEndClear(9);
    arEndClimb(dt);
    arEndMeteors(dt);
  } else if (E.ph === 'apart') {
    arEndApart(dt);
    arEndMeteors(dt);
  } else if (E.ph === 'white') {
    E.white = 1;
    if (!E.gone && E.t > arEndOdoT()) arEndFinish();
  }
  arEndParts(dt);
  A.view = arLook(E.cam.C, E.cam.T);
}

// Out through the doors: the camera follows a little way behind you, looking up at what's ahead.
function arEndFollow(dt) {
  const F = ARCH.fig, cam = ARCH.end.cam, C = [0.4, 2.7, F.z - 6], T = arEndUpStair(), q = 1 - Math.exp(-dt * 2.2);
  for (let i = 0; i < 3; i++) { cam.C[i] += (C[i] - cam.C[i]) * q; cam.T[i] += (T[i] - cam.T[i]) * q; }
}
const arEndUpStair = () => { const F = ARCH.fig; return [F.x, F.y + 4.2, F.z + 8]; };
function arLook(C, T) {
  const dx = T[0] - C[0], dy = T[1] - C[1], dz = T[2] - C[2];
  return { C: C.slice(), yaw: Math.atan2(dx, dz), pitch: clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.35, 1.35) };
}

function arEndPhase(ph) {
  const A = ARCH, E = A.end, H = A.hall, F = A.fig;
  E.ph = ph; E.t = 0;
  if (ph === 'come') { E.ck = 1; arEndBuild(); arEndBeats(E); return; }
  if (ph === 'climb') {
    // the pyramid's up, and you're at the foot of its stair
    A.frags = arFragTiles(-1);
    Object.assign(F, { x: 0, y: 0, z: E.zs - 0.25, a: 0, v: 0, va: 0, still: 0, jy: 0, jv: 0, land: 0, minH: 5 }); // (far off, you're never less than 5 pixels tall)
    E.c = 0; E.fi = 0; E.si = 1;
    dispatchEvent(new CustomEvent('bob:climb', { detail: { bpm: CL_BEAT.bpm, first: CL_BEAT.first, times: Array.from(E.ff) } }));
    return;
  }
  if (ph === 'apart') { F.v = 0; E.orb0 = E.orb; return; }
  if (ph === 'white') {
    E.white = 1; E.parts.length = 0; E.mets.length = 0;
    canvas.style.cursor = 'none';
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
  for (const M of out) M.solid = arEndSolid; // (a meteor's hole in it has a far side)
  E.meshes = out;
  E.S = [0, PH + CL.sing, zc]; // (the singularity: above the pyramidion's broken top)
  // what falls away as you climb, the far end of the hall first
  const H = ARCH.hall, R = rng(ihash(4, 5, 9961));
  for (const M of H.meshes) {
    // (what's on the plain where the pyramid comes up, or in the camera's way, goes down before it)
    if (M.bs[2] > H.Z1 + 4 && Math.abs(M.bs[0]) < (M.bs[2] > H.Z1 + 18 ? CL.PB + 4 : 14)) { M.clear = R() * 0.6; continue; }
    M.fall = arEndFallAt(M.bs[2]) + R() * 0.12;
  }
  for (const e of H.ex) e.M.fall = arEndFallAt(e.z) + R() * 0.1;
}
// How far up the stair you are (0 to 1) when what's at z falls away.
const arEndFallAt = z => { const H = ARCH.hall; return CL_FALL[0] + (CL_FALL[1] - CL_FALL[0]) * clamp((z - H.Z0) / (H.Z1 + 3 - H.Z0), 0, 1.2); };
// The ruins on the plain where the pyramid comes up sink out of its way (t: s since it started).
function arEndClear(t) {
  for (const M of ARCH.hall.meshes) {
    if (M.clear === undefined || M.gone) continue;
    const u = clamp((t - M.clear) / 0.8, 0, 1);
    if (u > 0 && !M.dusted) { M.dusted = true; for (let k = 0; k < 12; k++) arEndDust(M.bs[2], M.bs[0] + (Math.random() - 0.5) * M.bs[3], Math.random() * 3, 1.2); }
    M.oy = 14 * u * u;
    if (u >= 1) M.gone = true;
  }
}
function arEndMeshes() {
  const E = ARCH.end, C = ARCH.V.C;
  if (!E || !E.meshes) return;
  // nearest first (the stair before the terraces behind it), so what's hidden is passed over: with
  // the meteors' holes about, every pixel drawn costs
  const d = M => (M.bs[0] - C[0]) ** 2 + (M.bs[1] - C[1]) ** 2 + (M.bs[2] - C[2]) ** 2;
  E.meshes.sort((a, b) => d(a) - d(b));
  for (const M of E.meshes) arDrawMesh(M, 0);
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

// Whether a point is inside the pyramid: its terraces, its pyramidion, the stair and its balustrades;
// and the ground under it all. (For the far sides of the meteors' holes in it: arCavity.)
function arEndSolid(x, y, z) {
  const E = ARCH.end, { PH, PB, PT, NT, SW } = CL, ax = Math.abs(x), dz = Math.abs(z - E.zc);
  if (y < 0) return true;
  if (y > PH + 4) return false;
  if (y >= PH) { const hw = 6.5 - (y - PH) * 1.075; return ax < hw && dz < hw; }
  const hk = PB - Math.floor(y / (PH / NT)) * (PB - PT) / NT;
  if (ax < hk && dz < hk) return true;
  return ax < SW + 1.2 && z > E.zs - 0.8 && z < E.zc && y < (z - E.zs) / E.run * E.rise + 0.4;
}

// ---- the climb -------------------------------------------------------------------------------------
// It isn't yours: you climb on the beat whatever happens. Each footfall's time, from CL_BEAT's plan.
function arEndBeats(E) {
  const spb = 60 / CL_BEAT.bpm, P = CL_BEAT.plan, n = P.reduce((a, p) => a + p[0], 0), T = new Float64Array(n + 1);
  T[0] = CL_BEAT.first - spb / P[0][1]; // (the first step starts a step before its footfall)
  let t = CL_BEAT.first, i = 1;
  for (const [k, per] of P) for (let j = 0; j < k; j++) { T[i++] = t; t += spb / per; }
  E.ff = T; E.Nf = n;
  const zTop = E.zs - 0.25 + E.run * CL.NS;
  E.topS = n > CL.NS ? (E.zc - 6.5 - 0.7 - zTop) / (n - CL.NS) : 0; // (across the top, stopping short of the pyramidion)
}
// Where you are at t: how far along (steps), how far up (steps), and how fluid. A step: a plod at first
// (you stand, then lift, and come down hard on the beat), smoothing into a run.
function arEndStepAt(E, t) {
  const T = E.ff, n = E.Nf;
  if (t <= T[0]) return [0, 0, 0];
  if (t >= T[n]) return [n, n, 1];
  let i = E.si;
  while (i > 1 && T[i - 1] > t) i--;
  while (i < n && T[i] <= t) i++;
  E.si = i;
  const u = (t - T[i - 1]) / (T[i] - T[i - 1]), phi = smooth01(CL_FLOW[0], CL_FLOW[1], i - 1 + u);
  const q = clamp((u - 0.32) / 0.68, 0, 1), pz = q * q * (1.5 - 0.5 * q), py = smooth01(0.3, 1, u);
  return [i - 1 + pz + (u - pz) * phi, i - 1 + py + (u * u * (3 - 2 * u) - py) * phi, phi];
}
function arEndClimb(dt) {
  const A = ARCH, E = A.end, F = A.fig, N = CL.NS;
  const oc = E.c, [cz, cy, phi] = arEndStepAt(E, E.t);
  E.c = cz; E.flow = phi;
  arEndPlace(cz, cy);
  while (E.fi < E.Nf && E.t >= E.ff[E.fi + 1]) arEndFootfall(++E.fi);
  F.v = clamp((cz - oc) / Math.max(dt, 1e-3) * 0.76, 0, AR_WALK * 1.3); F.vs = 0; F.phase = cz * Math.PI; F.still = 0;
  F.land = Math.max(0, F.land - dt * 5);
  const s = clamp(cz / N, 0, 1);
  F.g += ((F.wreck ? 1 : Math.min(1, 0.45 + 0.75 * s)) - F.g) * (1 - Math.exp(-dt * 2));
  E.ck = 1.5 + 8 * s;
  E.kick *= Math.exp(-dt * 7); E.boom *= Math.exp(-dt * 5);
  arEndCrumble(s);
  // torn off you as you go, drawn up into it
  E.spawn += dt * (6 + 60 * s);
  while (E.spawn >= 1) { E.spawn--; arEndPart(true, 2.2 + Math.random() * 2); }
  arEndOrbit(E, dt);
  if (E.t >= E.ff[E.Nf] + 0.8) arEndPhase('apart');
}
// Where you stand, cz steps along and cy up (past the last stair, walking on across the top).
function arEndPlace(cz, cy) {
  const E = ARCH.end, F = ARCH.fig, N = CL.NS;
  F.y = E.rise * Math.min(N, cy);
  F.z = E.zs - 0.25 + E.run * Math.min(N, cz) + Math.max(0, cz - N) * E.topS;
  F.x = 0;
}
// A footfall, on its beat: a footstep, and while you still plod, dust off the stair, the camera jolted
// and the singularity flaring with it; for music, an event.
function arEndFootfall(i) {
  const A = ARCH, E = A.end, F = A.fig, k = 1 - E.flow, heavy = k > 0.5, R = Math.random;
  arStep(F, i & 1 ? 1 : -1);
  if (heavy) {
    for (let j = 0; j < 4 + 8 * k; j++) arEndDust(F.z + (R() - 0.5) * 0.6, F.x + (R() - 0.5) * 0.8, F.y + 0.05, 0.25 * k);
    E.kick = Math.max(E.kick, k); F.land = Math.max(F.land, k);
    A.arcT = 0; A.flash = Math.max(A.flash, 0.35 * k);
  } else if (i % 4 === 0) A.arcT = 0;
  dispatchEvent(new CustomEvent('bob:footfall', { detail: { i, n: E.Nf, t: E.ff[i], beat: (E.ff[i] - CL_BEAT.first) * CL_BEAT.bpm / 60, heavy, wrecked: !!F.wreck } }));
}
// The camera: it follows you out of the doors, and once it's clear of them pulls back and wheels round
// you to the side, in one move, until the whole pyramid stands on the plain, what's left of the halls
// beside it. It turns to look at them both as it goes, and at the pyramid alone once the halls are gone,
// but never so far you'd leave the frame. Coming apart, it comes in on the top.
function arEndOrbit(E, dt) {
  const A = ARCH, F = A.fig, H = A.hall, Cc = CL_CAM, mix = (a, b, w) => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
  let D, th, el, P, T, z;
  if (E.ph !== 'apart') {
    P = [F.x, F.y + 1.1, F.z];
    if (!E.o0) {
      if (E.cam.C[2] < H.Z1 + 2.5) { arEndFollow(dt); return; }
      const d = E.cam.C.map((v, i) => v - P[i]), D0 = Math.hypot(d[0], d[1], d[2]);
      E.o0 = { D: D0, th: (Math.atan2(d[0], d[2]) + AR_TAU) % AR_TAU, el: Math.asin(d[1] / D0), T: E.cam.T.map((v, i) => v - arEndUpStair()[i]) };
      H.roofGone = true; // (seen from outside, there's none)
    }
    const o = E.o0, u = clamp((E.oT += dt) / (Cc.lead + E.ff[E.Nf] + 1.5), 0, 1);
    z = smooth01(0, Cc.out, u);
    D = o.D * (Cc.far / o.D) ** z;
    th = o.th + (Cc.az - o.th) * smooth01(0, Cc.round, u) + Cc.drift * E.oT;
    el = o.el + (Cc.el - o.el) * z;
    const up = arEndUpStair().map((v, i) => v + o.T[i] * Math.exp(-E.oT * 1.5)), both = [0, 12, H.Z1 + 24], pc = mix(both, [0, CL.PH * 0.42, E.zc - 10], smooth01(0.45, 0.85, u)), gap = Math.hypot(pc[0] - P[0], pc[1] - P[1], pc[2] - P[2]) || 1;
    T = mix(up, pc, Math.min(smooth01(0.02, 0.3, z), 0.45 * D / gap)); // (up the stair, then out over it all: never more than ~25° off you)
    E.orb = { D, th, el, P, T, z };
  } else {
    const o = E.orb0, k = smooth01(0, 4.5, E.t);
    z = o.z;
    D = o.D * (Cc.top / o.D) ** k; th = o.th + Cc.drift * E.t + 0.25 * k; el = o.el + (0.22 - o.el) * k;
    P = mix(o.P, [0, CL.PH + 3, E.zc - 6], k); T = mix(o.T, [0, CL.PH + 5.5, E.zc - 2], k);
  }
  const ce = Math.cos(el);
  E.cam.C = [P[0] + D * Math.sin(th) * ce, P[1] + D * Math.sin(el) - E.kick * 0.12, P[2] + D * Math.cos(th) * ce];
  E.cam.T = T;
  E.D = D; E.zoom = z;
  A.fogK += (clamp(1.6 * 40 / D, 0.3, 1.6) - A.fogK) * (1 - Math.exp(-dt * 1.5)); // (far out, less haze: the plain, the pyramid and the ruins stay clear)
  if (E.ph !== 'come') A.shake = 0.01 + 0.04 * clamp(E.c / CL.NS, 0, 1) + E.kick * 0.06 + E.boom * 0.012 * D;
}

// ---- meteors ------------------------------------------------------------------------------------------
// Click anywhere (or tap; hold, and they keep coming) and a meteor comes down where you clicked, out of
// the sky beyond it, so you see it fall: on whatever's there (the pyramid, the halls, the plain, him), or, in the sky, far
// off on the plain. It blows a hole in what it hits, bigger the further off it is; a crater in the
// ground; debris, embers, a ring of dust; and if he's in it, him. Aimed at the singularity, it's taken.
function arEndClick(clientX, clientY) {
  const E = ARCH.end;
  if (!E || !E.up || E.ph === 'white') return;
  E.held = true; E.holdT = 0;
  arEndMeteor(clientX, clientY);
}
function arEndMeteor(clientX, clientY) {
  const A = ARCH, E = A.end, V = A.V, dpr = window.devicePixelRatio || 1, x = clientX * dpr / SCALE, y = clientY * dpr / SCALE, R = Math.random;
  if (!V || !E.S || x < 0 || y < 0 || x >= A.w || y >= A.h) return;
  const C = V.C, ux = (x - V.cx) / V.f, uy = (V.cy - y) / V.f;
  const d = [V.Fw[0] + V.Rt[0] * ux + V.Up[0] * uy, V.Fw[1] + V.Up[1] * uy, V.Fw[2] + V.Rt[2] * ux + V.Up[2] * uy]; // (its view z 1)
  const S = arProj(V, E.S[0], E.S[1], E.S[2]);
  let e, sing = false;
  if (S && Math.hypot(S[0] - x, S[1] - y) < Math.max(6, V.f * CL.sing * CL_MET.sing * (0.4 + E.sGrow) / S[2])) { e = E.S.slice(); sing = true; }
  else {
    const wv = A.zb[(y | 0) * A.w + (x | 0)];
    if (wv > 0) e = [C[0] + d[0] / wv, C[1] + d[1] / wv, C[2] + d[2] / wv]; // (what's there: last frame's depth)
    else { const L = Math.max(300, E.D * 2.5), hl = Math.hypot(d[0], d[2]) || 1; e = [C[0] + d[0] / hl * L, 0, C[2] + d[2] / hl * L]; } // (the sky)
  }
  // it comes in from the top of the screen, beyond what it's bound for, but in front of whatever's
  // between (from down on the stair the pyramid fills the screen)
  const sx = clamp(x + (R() - 0.5) * A.w * 0.4, 0, A.w - 1), qx = (sx - V.cx) / V.f, qy = (V.cy + A.h * 0.03) / V.f, dist = Math.hypot(e[0] - C[0], e[1] - C[1], e[2] - C[2]);
  let Ls = dist * 1.6 + 50;
  for (let yy = 0; yy < Math.min(A.h, y); yy += 4) { const z = A.zb[yy * A.w + (sx | 0)]; if (z > 0) Ls = Math.min(Ls, 0.8 / z); }
  Ls = Math.max(Ls, 1);
  const st = [C[0] + (V.Fw[0] + V.Rt[0] * qx + V.Up[0] * qy) * Ls, C[1] + (V.Fw[1] + V.Up[1] * qy) * Ls, C[2] + (V.Fw[2] + V.Rt[2] * qx + V.Up[2] * qy) * Ls];
  st[1] = Math.max(st[1], e[1] + 6); // (always down)
  E.mets.push({ s: st, e, p: null, t: 0, d: CL_MET.fall * (0.9 + R() * 0.25), r: sing ? 0 : clamp(dist * CL_MET.k, CL_MET.r[0], CL_MET.r[1]), sing, sw: R() * AR_TAU });
  if (E.mets.length > 40) E.mets.shift();
}
// Where a meteor is, u of the way down (gathering speed; one bound for the singularity is drawn round into it).
function arEndMetAt(m, u) {
  const k = u * (0.7 + 0.3 * u), p = [m.s[0] + (m.e[0] - m.s[0]) * k, m.s[1] + (m.e[1] - m.s[1]) * k, m.s[2] + (m.e[2] - m.s[2]) * k];
  if (m.sing) { const w = 7 * Math.sin(u * Math.PI); p[0] += Math.cos(m.sw + u * 9) * w; p[2] += Math.sin(m.sw + u * 9) * w; }
  return p;
}
function arEndMeteors(dt) {
  const A = ARCH, E = A.end, M = E.mets;
  if (E.held) {
    if (!touch.active) E.held = false;
    else for (E.holdT += dt; E.holdT >= CL_MET.every; E.holdT -= CL_MET.every) arEndMeteor(touch.x, touch.y);
  }
  for (let i = M.length - 1; i >= 0; i--) {
    const m = M[i], u = Math.min(1, (m.t += dt) / m.d);
    m.p = arEndMetAt(m, u);
    if (u >= 1) { M.splice(i, 1); if (m.sing) arEndEat(m); else arEndImpact(m); continue; }
    if (A.trail.length < 5000 && Math.random() < 0.7) A.trail.push({ x: m.p[0], y: m.p[1], z: m.p[2], vx: 0, vy: 0.4, vz: 0, t: 0, life: 0.3 + Math.random() * 0.4, c: AR_RAMPS[AM.stone][2 + ((Math.random() * 3) | 0)] }); // (smoke)
  }
  for (let i = E.fx.length - 1; i >= 0; i--) if ((E.fx[i].t += dt) > 0.5) E.fx.splice(i, 1);
  for (const c of E.craters) c.heat = clamp(1 - (E.T - c.t0) / CL_MET.cool, 0, 1);
}
function arEndImpact(m) {
  const A = ARCH, E = A.end, F = A.fig, [x, y, z] = m.e, R = Math.random;
  let r = m.r;
  // a hole; another on the same spot makes it bigger
  const old = E.blasts.find(b => (b.x - x) ** 2 + (b.y - y) ** 2 + (b.z - z) ** 2 < (0.55 * Math.max(r, b.r)) ** 2);
  if (old) { old.r = r = Math.min(CL_MET.r[1] * 1.6, Math.max(old.r, r) * 1.1); old.t0 = E.T; }
  else { E.blasts.push({ x, y, z, r, t0: E.T, heat: 1 }); if (E.blasts.length > CL_MET.max) E.blasts.shift(); }
  if (y < r * 0.9) arEndCrater(x, z, Math.sqrt(r * r - Math.max(0, y) ** 2) * 1.1);
  if ((F.x - x) ** 2 + (F.y + 0.9 - y) ** 2 + (F.z - z) ** 2 < (r + 0.9) ** 2) arEndWreck();
  // what it threw: chunks of what it hit, embers, and along the ground a ring of dust
  const ramp = AR_RAMPS[y > 1 ? AM.pyr : Math.abs(x) < AR_FLX && z < A.hall.Z1 + 1 ? AM.marble : AM.stone], LAVA = AR_RAMPS[AM.lava], g = 9.8 * Math.max(1, r / 3);
  for (let k = 0, n = A.trail.length > 4500 ? 0 : (50 + r * 8) | 0; k < n; k++) {
    const a = R() * AR_TAU, up = 0.3 + R() * 0.9, sp = r * (1.2 + R() * 2.2), ember = R() < 0.35;
    A.trail.push({ x: x + (R() - 0.5) * r * 0.5, y: y + R() * r * 0.3, z: z + (R() - 0.5) * r * 0.5, vx: Math.cos(a) * sp * (1 - up * 0.5), vy: sp * up * 1.3, vz: Math.sin(a) * sp * (1 - up * 0.5), gy: g, t: 0, life: 0.9 + R() * 1.4, c: ember ? LAVA[6 + ((R() * 4) | 0)] : ramp[3 + ((R() * 4) | 0)] });
  }
  if (y < r) for (let k = 0; k < 28; k++) {
    const a = (k / 28) * AR_TAU + R() * 0.2, sp = r * (3 + R());
    A.trail.push({ x: x + Math.cos(a) * r * 0.8, y: 0.2 + R() * r * 0.15, z: z + Math.sin(a) * r * 0.8, vx: Math.cos(a) * sp, vy: 0.3, vz: Math.sin(a) * sp, t: 0, life: 0.35 + R() * 0.25, c: AR_RAMPS[AM.stone][4 + ((R() * 3) | 0)] });
  }
  E.fx.push({ x, y, z, r, t: 0 });
  E.boom = Math.max(E.boom, Math.min(1, r / 6));
  A.arcT = 0;
}
// A crater in the ground (the floor draws it: arBackdrop), found through a coarse grid of the plain.
function arEndCrater(x, z, R) {
  const E = ARCH.end, H = ARCH.hall;
  if (!E.cr) { const cs = 4, x0 = -320, z0 = H.Z0 - 80, nx = Math.ceil(640 / cs), nz = Math.ceil((E.zc + 320 - z0) / cs); E.cr = { x0, z0, ics: 1 / cs, nx, nz, cells: new Array(nx * nz).fill(null) }; }
  const G = E.cr, old = E.craters.find(c => (c.x - x) ** 2 + (c.z - z) ** 2 < (0.35 * Math.max(R, c.R)) ** 2);
  if (old && old.R >= R) { old.t0 = E.T; return; }
  const c = { x, z, R, iR2: 1 / (R * R), t0: E.T, heat: 1 }, q = R * 1.62;
  E.craters.push(c);
  for (let gz = Math.max(0, Math.floor((z - q - G.z0) * G.ics)); gz <= Math.min(G.nz - 1, Math.floor((z + q - G.z0) * G.ics)); gz++)
    for (let gx = Math.max(0, Math.floor((x - q - G.x0) * G.ics)); gx <= Math.min(G.nx - 1, Math.floor((x + q - G.x0) * G.ics)); gx++) { const k = gz * G.nx + gx; (G.cells[k] || (G.cells[k] = [])).push(c); }
}
// Him, blown apart: everything he's made of flung out. What's left goes on climbing.
function arEndWreck() {
  const A = ARCH, F = A.fig, E = A.end, R = Math.random, fr = A.frags;
  for (let k = 0, n = F.wreck ? 40 : 180; k < n; k++) {
    const c = R() < 0.6 ? fr[(R() * fr.length) | 0][(R() * 256) | 0] : R() < 0.5 ? AR_FIGC.body : AR_FIGC.ghost;
    A.trail.push({ x: F.x + (R() - 0.5) * 0.4, y: F.y + R() * AR_FIG, z: F.z + (R() - 0.5) * 0.3, vx: (R() - 0.5) * 9, vy: 2 + R() * 8, vz: (R() - 0.5) * 9, gy: 12, t: 0, life: 0.8 + R() * 1.8, c });
  }
  F.wreck++; E.kick = 1;
}
// The singularity takes it: a flare, its arcs, a ring.
function arEndEat(m) {
  const A = ARCH, E = A.end;
  A.flash = 1; A.arcT = 0; E.eaten++;
  E.fx.push({ x: E.S[0], y: E.S[1], z: E.S[2], r: 3, t: 0, sing: true });
}
// Each frame, the holes that might show: their bounds on screen (so a triangle's row only looks at
// those it might cross) and how hot they still are.
function arEndBlastPrep(V) {
  const A = ARCH, E = A.end;
  if (!E.blasts.length) { E.bv = null; return; }
  const out = E.bv || (E.bv = []), C = V.C, f = V.f, w = A.w, h = A.h;
  out.length = 0;
  for (const b of E.blasts) {
    b.heat = clamp(1 - (E.T - b.t0) / CL_MET.cool, 0, 1);
    const R = b.r * 1.2, px = b.x - C[0], py = b.y - C[1], pz = b.z - C[2];
    const vz = px * V.Fw[0] + py * V.Fw[1] + pz * V.Fw[2], vx = px * V.Rt[0] + pz * V.Rt[2], vy = px * V.Up[0] + py * V.Up[1] + pz * V.Up[2];
    if (vz + R < AR_NEARZ || vz - R > A.cullZ) continue;
    b.r2 = b.r * b.r; b.R = R; b.R2 = R * R; b.full = false;
    b.vz = vz; b.mx = px; b.my = py; b.mz = pz; b.a1 = vx; b.K = px * px + py * py + pz * pz - R * R; // (for each row's chord through it: arRasterV)
    const hx = Math.hypot(vx, vz), hy = Math.hypot(vy, vz);
    if (hx <= R * 1.01 || hy <= R * 1.01 || vz - R < 0.5) { b.x0 = 0; b.x1 = w; b.y0 = 0; b.y1 = h; b.full = true; out.push(b); continue; } // (round the camera)
    const ax = Math.atan2(vx, vz), bx = Math.asin(R / hx), ay = Math.atan2(vy, vz), by = Math.asin(R / hy); // (the sphere's edges, exactly)
    const x0 = ax - bx <= -1.5 ? -1 : V.cx + f * Math.tan(ax - bx), x1 = ax + bx >= 1.5 ? w : V.cx + f * Math.tan(ax + bx);
    const y0 = ay + by >= 1.5 ? -1 : V.cy - f * Math.tan(ay + by), y1 = ay - by <= -1.5 ? h : V.cy - f * Math.tan(ay - by);
    if (x1 < 0 || x0 >= w || y1 < 0 || y0 >= h) continue;
    b.x0 = Math.floor(x0) - 1; b.x1 = Math.ceil(x1) + 1; b.y0 = Math.floor(y0) - 1; b.y1 = Math.ceil(y1) + 1;
    out.push(b);
  }
}

// ---- coming apart -------------------------------------------------------------------------------------
function arEndApart(dt) {
  const A = ARCH, E = A.end, F = A.fig, H = A.hall;
  F.v = 0; F.still += dt; F.g = 1;
  F.cut = smooth01(1, 4.2, E.t);
  E.sGrow = smooth01(2.5, CL_APART, E.t);
  E.ck = 10 + 10 * E.sGrow;
  E.kick *= Math.exp(-dt * 7); E.boom *= Math.exp(-dt * 5);
  arEndOrbit(E, dt);
  A.shake = Math.max(A.shake, 0.06 + 0.12 * E.sGrow);
  arEndCrumble(1);
  // you, into everything you ate, and the dust of the halls with you
  const body = E.t > 0.8 && E.t < 4.6 ? 420 : 40, world = E.t > 0.3 && E.t < 5.4 ? 600 : 0;
  E.spawn += dt * (body + world);
  while (E.spawn >= 1) { E.spawn--; if (Math.random() * (body + world) < body) arEndPart(true, 1.4 + Math.random() * 1.8); else arEndPart(false, 2 + Math.random() * 2.4); }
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

// ---- drawing: the meteors, the singularity at the top, and what pours into it -----------------------------
function arEndDraw(V) {
  const A = ARCH, E = A.end, w = A.w, h = A.h, buf = A.buf, zb = A.zb;
  if (!E.S || AR_PYR.on) return;
  arEndDrawMeteors(V);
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

// The meteors: a white-hot head and a tail back the way it came, white to gold to red; and where they hit,
// a fireball (where one was taken, a violet flare), over whatever's behind it.
function arEndDrawMeteors(V) {
  const A = ARCH, E = A.end, w = A.w, h = A.h, buf = A.buf, zb = A.zb, LAVA = AR_RAMPS[AM.lava], WH = pk('#fffaf0');
  const put = (x, y, c, wz) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h && zb[y * w + x] <= wz) buf[y * w + x] = c; };
  for (const m of E.mets) {
    if (!m.p) continue;
    const u = Math.min(1, m.t / m.d), N = 16;
    let pv = null;
    for (let j = 0; j <= N; j++) {
      const p = arEndMetAt(m, Math.max(0, u - 0.16 * j / N)), s = arProj(V, p[0], p[1], p[2]);
      if (s && pv) {
        const c = j < 2 ? WH : j < 5 ? LAVA[9] : j < 9 ? LAVA[8] : j < 13 ? LAVA[6] : LAVA[4], wz = 1 / Math.max(AR_NEARZ, s[2] - 1), n = Math.max(1, Math.ceil(Math.max(Math.abs(s[0] - pv[0]), Math.abs(s[1] - pv[1]))));
        for (let i = 0; i < n; i++) if (j < 9 || Math.random() < 0.6) put(pv[0] + (s[0] - pv[0]) * i / n, pv[1] + (s[1] - pv[1]) * i / n, c, wz);
      }
      pv = s;
    }
    const s = arProj(V, m.p[0], m.p[1], m.p[2]);
    if (!s) continue;
    const hr = clamp(V.f * Math.max(0.6, m.r * 0.18) / s[2], 1, 5), wz = 1 / Math.max(AR_NEARZ, s[2] - 1);
    for (let y = -hr; y <= hr; y++) for (let x = -hr; x <= hr; x++) if (x * x + y * y <= hr * hr + 0.5) put(s[0] + x, s[1] + y, x * x + y * y < hr * hr * 0.4 ? WH : LAVA[9], wz);
  }
  for (const b of E.fx) {
    const s = arProj(V, b.x, b.y, b.z);
    if (!s) continue;
    const k = b.t / 0.5, Rr = Math.min(110, V.f * b.r * (0.4 + 1.1 * Math.sqrt(k)) / s[2]), str = (1 - k) * (1 - k) * (b.sing ? 1.2 : 1.7), wz = 1 / Math.max(AR_NEARZ, s[2] - b.r * 1.5);
    const cr = b.sing ? [150, 90, 255] : [255, 190, 110];
    const x0 = Math.max(0, Math.floor(s[0] - Rr)), x1 = Math.min(w - 1, Math.ceil(s[0] + Rr)), y0 = Math.max(0, Math.floor(s[1] - Rr)), y1 = Math.min(h - 1, Math.ceil(s[1] + Rr));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - s[0], y - s[1]) / Rr, o = y * w + x;
      if (d >= 1 || zb[o] > wz) continue;
      const q = (1 - d) * (1 - d) * str, c = buf[o];
      buf[o] = 0xff000000 | (Math.min(255, ((c >> 16) & 255) + q * cr[2]) << 16) | (Math.min(255, ((c >> 8) & 255) + q * cr[1]) << 8) | Math.min(255, (c & 255) + q * cr[0]);
    }
  }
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
  goTo(location.pathname + '?seed=' + E.seed);
}

// (dev: on to the next part)
function arEndSkip() {
  const A = ARCH, E = A.end, H = A.hall;
  if (E.ph === 'out') arEndPhase('come');
  else if (E.ph === 'come') { E.t = CL_RISE; A.fig.z = E.zs - 0.3; }
  else if (E.ph === 'climb') { // (on to the next quarter's footfall; the ones between are skipped)
    if (E.c >= E.Nf - 1e-6) E.t = E.ff[E.Nf] + 0.8;
    else { const q = E.Nf / 4, ni = Math.min(E.Nf, Math.round((Math.floor(E.c / q + 1e-6) + 1) * q)); E.t = E.ff[ni] - 1e-3; E.fi = ni - 1; }
  }
  else if (E.ph === 'apart') arEndPhase('white');
  else if (!E.gone) arEndFinish();
}

function arEndDevLine() {
  const E = ARCH.end, F = ARCH.fig;
  const on = E.ph === 'climb' || E.ph === 'apart', beat = on && E.fi ? ((E.ff[E.fi] - CL_BEAT.first) * CL_BEAT.bpm / 60).toFixed(2) : '-';
  return `end      ${E.ph} ${E.t.toFixed(1)} s (${E.T.toFixed(0)} s in all)   ${on ? `step ${E.c.toFixed(1)} of ${E.Nf} (footfall ${E.fi} on beat ${beat} at ${CL_BEAT.bpm} bpm), flow ${E.flow.toFixed(2)}, camera ${E.D.toFixed(0)} m out (zoom ${E.zoom.toFixed(2)})   meteors ${E.mets.length} falling, ${E.blasts.length} holes, ${E.craters.length} craters, ${E.eaten} taken${F.wreck ? ', him wrecked ×' + F.wreck : ''}   ` : ''}you at ${F.z.toFixed(1)} m, ${(F.y || 0).toFixed(1)} up, glitch ${F.g.toFixed(2)}${F.cut ? ', cut ' + F.cut.toFixed(2) : ''}   motes ${E.parts.length}, dust ${ARCH.trail.length}   crackle ×${E.ck.toFixed(1)}${E.name ? '   next: ' + E.seed + ' as ' + E.name : ''}`;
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
