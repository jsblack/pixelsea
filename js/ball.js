'use strict';
// ---------------------------------------------------------------------------
// The wrecking ball in flight (forms 8 and 9), and the black hole's orbit
// (form 10): what the planet (wreck.js), the star system (sol.js) and the
// galaxy (hole.js) share. Each of those is a "world" handed to these:
//   bodies    the voxel bodies you can tunnel through (vox.js)
//   prim      the well you orbit (orbitWell), or null while you're in transit
//             to another one (ballTransit)
//   hards()   spheres you glance off (a core too hard for you yet): [{ c, R, b }]
//   targets(tau)  the spheres you'd slam into, tau s from now (for the line
//             ahead): [{ c, R, b }]
//   flat      (the galaxy) stay in its plane, y = 0
//   light     { L } a sun at infinity (unit vector), or { Lpos } a point light
//   intro(I, e, cam)  the camera's way in (e: 0..1), changing cam in place
//   drawBack / drawMid / drawPost / drawOver  hooks while drawing (see ballRender)
//
// You fly on rails: an orbit. Gravity holds you round the world you're eating,
// on an orbit that dips into it: you punch through it, are flung out the far
// side, wheel round at apogee and slam back in, over and over, the orbit
// turning a little each time (and the world turning under it), so each slam
// lands on fresh rock. The orbit's energy is held: rock is slow going while
// you're in it, but it doesn't wear your orbit down.
// W or up (or Space) speeds you up along your way, S or down slows you; left
// and right aim, swinging your way sideways, which moves where the next slam
// lands. Both push with a set force, so they do the most where you're slowest:
// at apogee. Slow right down there and you drop straight in, through the core;
// speed up there and you only graze the crust; speed up deep in a pass and you
// swing out higher (to hang longer at the top, and come down harder). A dotted
// line shows the way you'll go, and a ring where you'll hit.
// ---------------------------------------------------------------------------

const BALL = {
  p: [0, 0, 0], v: [0, 0, 0], F: [0, 0, -1], U: [0, 1, 0], spin: null, heat: 0, wasIn: false,
  clip: 0, intro: null, bs: null, fin: null, hole: 0, ate: 0, scale: 1,
  E: 0, tr: null, path: null, solid: 0, slams: 0, ateT: 9, bank: 0, // (wasIn: the body whose sphere you're in)
};
const BALL_THRUST = 0.5;           // speeding up or slowing down: this many of the well's surface speeds a second
const BALL_AIM = 0.55;             // aiming: a push sideways, this strong (so it turns you fastest where you're slow)...
const BALL_AIM_MAX = 2.4;          // ...but never faster than this (rad/s)
const BALL_PLOUGH = 0.4;           // ploughing through solid rock, time runs this much slower for you
const BALL_AHEAD = 9;              // the line ahead: up to this many seconds
const BALL_CHASE = 6.5;            // the camera rides this many radii behind you
const BALL_HORIZON = 0.4;          // collapsed into a black hole: its horizon, of your radius

function ballReset(p, v, up) {
  const B = BALL;
  B.p = p.slice(); B.v = v.slice();
  B.F = vnorm(v); B.U = vnorm(vsub(up, vscale(B.F, vdot(up, B.F))));
  B.spin = m3id(); B.heat = 1; B.wasIn = false; B.clip = 0; B.intro = null; B.bs = null; B.fin = null; B.hole = 0; B.ate = 0; B.scale = 1;
  B.E = 0; B.tr = null; B.path = null; B.solid = 0; B.slams = 0; B.ateT = 9; B.bank = 0;
  VX.parts.length = 0; VX.bits.length = 0;
  boat.x = boat.y = boat.vx = boat.vy = 0; boat.alt = 0;
}

// ---- the rails: wells and orbits ----------------------------------------------------------------
// A well: a uniform ball of radius R at c, its pull as a point outside, falling off linearly
// inside (so an orbit through it is a smooth ellipse in there). skim: how long an orbit
// skimming its surface would take (s), so every world, whatever its size, swings you round at
// the same pace. lo, hi: how far out (in its radii) your apogee may go.
//   phi(r): the energy of being r out; g(r): the pull there; vs: the speed of a skimming orbit
function orbitWell(c, R, skim, lo = 1.3, hi = 3.2) {
  const GM = (2 * Math.PI / skim) ** 2 * R * R * R, R3 = R * R * R;
  return {
    c, R, GM, lo, hi, vs: Math.sqrt(GM / R),
    phi: r => r >= R ? -GM / r : -GM * (3 * R * R - r * r) / (2 * R3),
    g: r => r >= R ? GM / (r * r) : GM * r / R3,
    apoOf: E => E < -GM / R ? R : -GM / E, // (how far out an orbit of energy E falls from, at most)
  };
}
// The energy of an orbit falling from k radii out; and an orbit's energy, kept within the well's bounds.
function wellE(W, k) { return W.phi(k * W.R); }
function wellClamp(W, E) { return clamp(E, wellE(W, W.lo), wellE(W, W.hi)); }
// Set your orbit's energy from where you are and how fast you're going (within the bounds).
function ballHold(W) {
  const B = BALL;
  B.E = wellClamp(W, 0.5 * vdot(B.v, B.v) + W.phi(vlen(vsub(B.p, W.c))));
  const want = Math.sqrt(Math.max(0, 2 * (B.E - W.phi(vlen(vsub(B.p, W.c)))))), sp = vlen(B.v);
  if (sp > 1e-9) B.v = vscale(B.v, want / sp);
}

// One step along an orbit (leapfrog), glancing off hard spheres, its energy held at st.E.
// st: { p, v, E, r } (r: your radius). Returns the sphere glanced off, with how hard, or null.
const _oa = [0, 0, 0];
function wellPull(W, p, out) {
  const dx = p[0] - W.c[0], dy = p[1] - W.c[1], dz = p[2] - W.c[2], r = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, k = -W.g(r) / r;
  out[0] = dx * k; out[1] = dy * k; out[2] = dz * k;
}
function orbitStep(st, W, hards, h, flat) {
  wellPull(W, st.p, _oa); st.v = vadd(st.v, _oa, h / 2);
  st.p = vadd(st.p, st.v, h);
  wellPull(W, st.p, _oa); st.v = vadd(st.v, _oa, h / 2);
  if (flat) { st.p[1] = 0; st.v[1] = 0; }
  let hit = null;
  for (const s of hards) {
    const d = vsub(st.p, s.c), dl = vlen(d), lim = s.R + st.r;
    if (dl >= lim) continue;
    const n = vscale(d, 1 / (dl || 1)), vn = vdot(st.v, n);
    st.p = vadd(s.c, n, lim);
    if (vn < 0) { st.v = vadd(st.v, n, -2 * vn); hit = { s, n, vn }; } // (bounced: speed kept, so the orbit is too)
  }
  // hold the energy, so the orbit stays on its rails whatever rounding does
  const want = Math.sqrt(Math.max(0, 2 * (st.E - W.phi(vlen(vsub(st.p, W.c)))))), sp = vlen(st.v);
  if (sp > 1e-9) st.v = vscale(st.v, want / sp);
  return hit;
}

// The controls: thr (+1 speed up, -1 slow down) and aim (-1 left .. +1 right). None while locked
// (set pieces).
function ballInput(lock) {
  let thr = 0, aim = 0;
  if (!lock) {
    if (keys.KeyW || keys.ArrowUp || keys.Space || keys.ShiftLeft || keys.ShiftRight) thr += 1;
    if (keys.KeyS || keys.ArrowDown) thr -= 1;
    if (keys.KeyA || keys.ArrowLeft) aim -= 1;
    if (keys.KeyD || keys.ArrowRight) aim += 1;
    thr = clamp(thr, -1, 1);
    if (!thr && !aim && touch.active) { // (the pointer: above you speeds you up, below slows you, to the side aims)
      const [dx, dy] = pointerFromPlayer(), l = Math.hypot(dx, dy);
      if (l > 12) { const k = clamp(l / (innerHeight * 0.25), 0, 1) / l; aim = dx * k; thr = -dy * k; }
    }
  }
  boat.thrust = thr || aim ? 1 : 0;
  return { thr, aim };
}

// Speeding up and slowing down (the orbit's energy follows, within the well's bounds), and aiming:
// your way swung toward the side you push on screen.
function ballSteer(st, W, ctl, h, flat) {
  const sp = vlen(st.v), u = sp > 1e-9 ? vscale(st.v, 1 / sp) : BALL.F, push = W.vs * speedMult(); // (Full Steam)
  if (ctl.thr) {
    const s2 = Math.max(0, sp + ctl.thr * BALL_THRUST * push * h);
    st.E = wellClamp(W, 0.5 * s2 * s2 + W.phi(vlen(vsub(st.p, W.c))));
    st.v = vscale(u, s2);
  }
  if (ctl.aim && sp > 1e-9) {
    let s = vsub(VCAM.R, vscale(u, vdot(VCAM.R, u)));
    if (flat) s[1] = 0;
    const sl = vlen(s);
    if (sl > 1e-3) {
      s = vscale(s, 1 / sl);
      const ang = Math.min(BALL_AIM_MAX, BALL_AIM * push * Math.abs(ctl.aim) / sp) * h * Math.sign(ctl.aim);
      st.v = vrot(st.v, vnorm(vcross(u, s)), ang);
    }
  }
}

// In transit to another well (sol.js): along a curve from where you are to where (P1) and how
// (V1) its orbit takes over, in T s (Hermite, so your speed carries into it and out of it).
// arrive() is called as you get there. The controls are dead meanwhile.
function ballTransit(P1, V1, T, arrive) {
  const B = BALL, chord = vlen(vsub(P1, B.p)), cap = m => { const l = vlen(m); return l > chord * 1.2 ? vscale(m, chord * 1.2 / l) : m; };
  B.tr = { t: 0, T, P0: B.p.slice(), M0: cap(vscale(B.v, T)), P1: P1.slice(), M1: cap(vscale(V1, T)), arrive };
  B.path = null;
}
function transitAt(tr, t) {
  const s = clamp(t / tr.T, 0, 1), s2 = s * s, s3 = s2 * s;
  const a = 2 * s3 - 3 * s2 + 1, b = s3 - 2 * s2 + s, c = -2 * s3 + 3 * s2, d = s3 - s2;
  const da = 6 * s2 - 6 * s, db = 3 * s2 - 4 * s + 1, dc = -6 * s2 + 6 * s, dd = 3 * s2 - 2 * s;
  const p = [0, 0, 0], v = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    p[k] = tr.P0[k] * a + tr.M0[k] * b + tr.P1[k] * c + tr.M1[k] * d;
    v[k] = (tr.P0[k] * da + tr.M0[k] * db + tr.P1[k] * dc + tr.M1[k] * dd) / tr.T;
  }
  return [p, v];
}

// A frame of flight: along the orbit (or the transit), carving. Returns the mass eaten (each
// body's share is left in its .ate). Rock slows you only while you're in it (time runs slower
// for you there), so the orbit carries on as it was once you're out.
function ballFly(dt, Wd, ctl) {
  const B = BALL, r = boat.len / 2, bodies = Wd.bodies;
  const tdt = dt * (1 - BALL_PLOUGH * B.solid), sub = 4, h = tdt / sub;
  let eaten = 0, cut = 0, swept = 0;
  for (const b of bodies) b.ate = 0;
  const hards = Wd.hards ? Wd.hards() : [], st = { p: B.p, v: B.v, E: B.E, r };
  for (let k = 0; k < sub; k++) {
    const q0 = st.p;
    if (B.tr) {
      B.tr.t += h;
      [st.p, st.v] = transitAt(B.tr, B.tr.t);
      if (B.tr.t >= B.tr.T) { const a = B.tr.arrive; B.tr = null; B.p = st.p; B.v = st.v; if (a) a(); st.E = B.E; st.v = B.v; }
    } else if (Wd.prim) {
      ballSteer(st, Wd.prim, ctl, h, Wd.flat);
      const hit = orbitStep(st, Wd.prim, hards, h, Wd.flat);
      if (hit && hit.vn < -Wd.prim.vs * 0.05) { ballSparks(vadd(st.p, hit.n, -r), 30, (hit.s.b && hit.s.b.hardCols) || ['#ffffff', '#fff2d0', '#ffd88a']); boat.bump = 0.25; if (hit.s.b && hit.s.b.onBounce) hit.s.b.onBounce(); }
    } else st.p = vadd(st.p, st.v, h);
    // carving out everything in the way
    if (!B.fin) {
      for (const b of bodies) { if (b.gone) continue; const mb = voxCarve(b, q0, st.p, r * 1.06); b.ate += mb; eaten += mb; cut += b.cut; }
      swept += Math.PI * r * r * vlen(vsub(st.p, q0)) * 1.4;
    }
  }
  B.p = st.p; B.v = st.v; B.E = st.E;
  // how much of the way was solid rock (for next frame's going)
  B.solid += ((swept > 0 ? clamp(cut / swept, 0, 1) : 0) - B.solid) * (1 - Math.exp(-dt * 8));
  // the ball's own roll, and its heat (up when you're in rock)
  const sp = vlen(B.v), u = sp > 1e-9 ? vscale(B.v, 1 / sp) : B.F, ax = vnorm(vcross(B.U, u));
  if (sp > 1e-9) m3turn(B.spin, ax[0], ax[1], ax[2], sp * tdt / Math.max(r, 1e-9));
  B.heat += ((eaten > 0 ? 1 : 0.18) - B.heat) * (1 - Math.exp(-dt * (eaten > 0 ? 4 : 0.6)));
  // punching in: a burst of rock where you hit (and a crater, the harder the bigger); inside, rock
  // spraying back out of the hole and bits drawn into you, in the colours of the layer you're in;
  // bursting out: rock flung out after you
  let inB = null, inS = null;
  for (const b of bodies) {
    if (b.ate > 0 && (!inB || b.ate > inB.ate)) inB = b;
    if (!b.gone && !inS && vlen(vsub(B.p, bodyAt(b))) < b.R) inS = b;
  }
  B.ateT = inB ? 0 : (B.ateT || 0) + dt;
  if (inS && !B.wasIn && !B.fin) ballSlam(inS, Wd, u, sp, voxLayer(inS, 0.95).pal.slice(2));
  else if (!inS && B.wasIn && !B.fin && !B.wasIn.gone && B.ateT < 0.4) {
    const b = B.wasIn, cols = b.layers[0].pal.slice(1).concat(voxLayer(b, 0.7).pal.slice(3));
    for (let k = 0; k < 36; k++) vxPart(vadd(B.p, u, -r * 0.5), vadd(vscale(B.v, 0.5 + Math.random() * 0.4), vrand(), sp * 0.3), rpick(cols), 0.8 + Math.random() * 0.8, Math.random() < 0.4);
    boat.bump = 0.2;
  }
  B.wasIn = inS;
  // what you ate on the way through, swallowed as you come out
  if (B.bank > 0 && (!inS || B.fin)) { const take = B.bank * (1 - Math.exp(-dt * 7)) + 1e-9; B.bank = Math.max(0, B.bank - take); ballGrow(take, 1); }
  if (inB) {
    const L = voxLayer(inB, vlen(vsub(B.p, bodyAt(inB))) / inB.R), cols = L.pal.slice(2);
    for (let k = 0; k < 3; k++) vxBit(vadd(vscale(vrand(), r * (0.9 + Math.random() * 0.6)), u, r * 0.6), rpick(cols), 0.35 + Math.random() * 0.3, Math.random() < 0.3);
    if (Math.random() < 0.6) vxPart(vadd(B.p, u, -r), vadd(vscale(B.v, -0.25), vrand(), sp * 0.25), rpick(cols), 0.6 + Math.random() * 0.6, Math.random() < 0.3);
  }
  ballSuck(Wd);
  ballAhead(Wd);
  vxParticles(dt);
  boat.bump = Math.max(0, boat.bump - dt);
  return eaten;
}

// A slam: you hit a body from outside. A burst, a flash, and a crater blown out round where you
// hit, wider the faster you came in (so a long fall from a high apogee pays), up to a share of it.
function ballSlam(b, Wd, u, sp, cols) {
  const B = BALL, r = boat.len / 2, W = Wd.prim, k = W ? clamp((sp / W.vs - 0.6) / 0.8, 0, 1) : 0.5;
  B.slams++;
  ballSparks(vadd(B.p, u, r), 40 + (k * 40 | 0), cols.concat([pk('#ffb040'), pk('#ffffff')]));
  if (sp > (W ? W.vs * 0.4 : 0)) {
    const mb = voxCarve(b, B.p, B.p, Math.min(r * (1.15 + 0.85 * k), b.R * 0.3));
    b.ate += mb;
    if (mb > 0 && Wd.onSlam) Wd.onSlam(b, mb);
  }
  boat.flash = 0.3 + 0.3 * k; boat.bump = 0.3;
  VX.flash = Math.max(VX.flash, 0.12 + 0.2 * k);
}

// Low over a world, you draw its crust up after you: bits torn off the ground below, spiralling in.
function ballSuck(Wd) {
  const B = BALL, W = Wd.prim, r = boat.len / 2;
  if (!W || B.fin || B.tr || !Wd.bodies.length) return;
  const b = Wd.bodies.find(x => !x.gone && x.R === W.R && vlen(vsub(bodyAt(x), W.c)) < 1e-6);
  if (!b) return;
  const d = vsub(B.p, W.c), dl = vlen(d), alt = dl - W.R;
  if (alt < 0 || alt > r * 4 || Math.random() > 0.8 * (1 - alt / (r * 4))) return;
  const n = vscale(d, 1 / dl), s = vadd(vadd(W.c, n, W.R * 0.995), vrand(), r * 1.5);
  if (!voxSolid(b, vadd(W.c, vnorm(vsub(s, W.c)), W.R * 0.98))) return;
  vxBit(vsub(s, B.p), rpick(b.layers[0].pal.slice(2)), 0.6 + Math.random() * 0.4, Math.random() < 0.3);
}

// The line ahead: your orbit run on for up to BALL_AHEAD s (no steering), to where you'll next
// slam into something from outside it (B.path: { pts, hit: { p, n } or null }).
function ballAhead(Wd) {
  const B = BALL, W = Wd.prim;
  if (!W || B.tr || B.fin) { B.path = null; return; }
  const r = boat.len / 2, hards = Wd.hards ? Wd.hards() : [], st = { p: B.p.slice(), v: B.v.slice(), E: B.E, r }, h = 1 / 30;
  const pts = [B.p.slice()], inside = new Map();
  for (const s of Wd.targets(0)) inside.set(s.b, vlen(vsub(st.p, s.c)) < s.R);
  let hit = null;
  for (let k = 1; k <= BALL_AHEAD / h && !hit; k++) {
    const q0 = st.p;
    orbitStep(st, W, hards, h, Wd.flat);
    pts.push(st.p);
    for (const s of Wd.targets(k * h)) {
      const was = inside.get(s.b), d1 = vlen(vsub(st.p, s.c)), now = d1 < s.R;
      inside.set(s.b, now);
      if (!now || was !== false) continue;
      // (where the way crossed its surface)
      const d0 = vlen(vsub(q0, s.c)), f = clamp((d0 - s.R) / Math.max(1e-9, d0 - d1), 0, 1), q = vlerp(q0, st.p, f), n = vnorm(vsub(q, s.c));
      hit = { p: vadd(s.c, n, s.R), n, b: s.b, t: k * h };
      pts[pts.length - 1] = q;
      break;
    }
  }
  B.path = { pts, hit };
}

// What you eat in a pass is banked (times K) and swallowed as you come out the far side, so you
// plough through at the size you went in, and burst out bigger.
function ballBank(vol, K) { BALL.bank += vol * K; }

// Grow by volume: yours grows by vol (times K).
// (how: as grow takes it; null for a pickup, which counts toward a combo)
function ballGrow(vol, K, how = 'flow') {
  const L = boat.lenTarget, Ln = 2 * Math.cbrt((L / 2) ** 3 + K * vol * 0.2387);
  grow((Ln * Ln - L * L) / GROW_K, how);
}

function ballSparks(p, n, cols) {
  const r = boat.len / 2;
  for (let i = 0; i < n; i++) vxPart(p, vscale(vrand(), r * (1 + Math.random() * 3)), rpick(cols), 0.4 + Math.random() * 0.6, Math.random() < 0.25);
}
function bodyAt(B) { return [B.x, B.y, B.z]; }

// What a body's rock weighs in all (by its layers).
function voxMass(B) {
  const N = B.N, h = B.h, h3 = h * h * h;
  let m = 0;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (B.sdf[(z * N + y) * N + x] <= 0) continue;
    const cx = x + 0.5 - N / 2, cy = y + 0.5 - N / 2, cz = z + 0.5 - N / 2;
    m += voxLayer(B, Math.sqrt(cx * cx + cy * cy + cz * cz) * h / B.R).dens * h3;
  }
  return m;
}

// ---- the camera ---------------------------------------------------------------------------------
// It rides behind and above you, its up away from the world you orbit (so the horizon stays level
// as you go round), facing your way across it. Low over the world (and in it) it chases you; as
// you climb it rises higher over you and looks down past you at the world, so at apogee you see
// where you'll come down. Its up hardly turns while you're inside a world, and swings over once
// you're out the far side. In transit it follows your way. If rock comes between it and you, the
// world is cut away just in front of you.
function ballCamera(dt, Wd, chase = BALL_CHASE) {
  const B = BALL, r = boat.len / 2, sp = vlen(B.v), W = Wd.prim;
  const u = sp > 1e-9 ? vscale(B.v, 1 / sp) : B.F;
  let alt = 0;
  if (W && !B.tr) {
    const d = vsub(B.p, W.c), dl = vlen(d);
    alt = (dl - W.R) / W.R;
    if (dl > 1e-9) camTurnUp(B, vscale(d, 1 / dl), 1 - Math.exp(-dt * (alt < 0 ? 0.4 : 2)));
    // heading: your way across the up (kept while you're dropping straight down or flung straight out)
    const vh = vsub(u, vscale(B.U, vdot(u, B.U))), hl = vlen(vh);
    if (hl > 0.12) B.F = vnorm(vlerp(B.F, vscale(vh, 1 / hl), 1 - Math.exp(-dt * 3 * Math.min(1, hl * 1.6))));
    B.F = vsub(B.F, vscale(B.U, vdot(B.F, B.U)));
    if (vlen(B.F) < 1e-3) B.F = vperp(B.U);
    B.F = vnorm(B.F);
  } else {
    B.F = vnorm(vlerp(B.F, u, 1 - Math.exp(-dt * 3.2)));
    let Up = vsub(B.U, vscale(B.F, vdot(B.U, B.F)));
    if (vlen(Up) < 1e-3) Up = vperp(B.F);
    B.U = vnorm(Up);
  }
  const vs = W ? W.vs : boat.cls.maxSpd, fast = clamp((sp / vs - 1.1) / 1.5, 0, 1);
  const e = smooth01(0.05, 0.9, alt);                       // how high over the world you are (0: low, or in it)
  const el = 0.24 + 0.86 * e;                               // the camera's height over you, from behind (rad)
  const D = r * chase * (1 + 0.45 * e + 0.2 * fast);
  const C = vadd(B.p, vadd(vscale(B.F, -Math.cos(el)), B.U, Math.sin(el)), D);
  // looking a little over you, ahead (low), or down past you at the world (high)
  const d0 = vnorm(vsub(B.p, C)), F = vrot(d0, vnorm(vcross(d0, B.U)), 0.2 - 0.5 * e);
  const fov = 1.12 + fast * 0.25, f = (VH / 2) / Math.tan(fov / 2);
  const cam = { C, F, U: B.U, f, D, tgt: vadd(C, F, D) };
  const I = B.intro;
  if (I) {
    I.t += dt;
    if (I.t >= I.dur) B.intro = null;
    else if (Wd.intro) Wd.intro(I, smooth01(0, I.dur, I.t), cam);
  }
  vcamSet(cam.C, cam.F, cam.U, cam.f, r * 0.05);
  // rock in the way: cut it away, just in front of you
  const behind = vadd(B.p, VCAM.F, -r * 1.3);
  let blocked = false;
  for (const b of Wd.bodies) if (!b.gone && (voxSolid(b, cam.C) || voxBlocked(b, cam.C, behind))) { blocked = true; break; }
  B.clip = blocked ? vdot(vsub(B.p, cam.C), VCAM.F) - r * 1.3 : 0;
  VCAM.clip = B.clip;
  // (the rest of the game thinks in px per unit at your distance)
  ZOOM = VCAM.f / Math.max(1e-9, vlen(vsub(B.p, cam.C)));
}
// Turn the camera's up toward Ut by a share k of the way, its heading with it (straight over, it
// pitches over, as through a loop).
function camTurnUp(B, Ut, k) {
  const ang = Math.acos(clamp(vdot(B.U, Ut), -1, 1));
  if (ang < 1e-5) return;
  let ax = vcross(B.U, Ut);
  if (vlen(ax) < 1e-4) ax = vcross(B.F, B.U);
  ax = vnorm(ax);
  B.U = vnorm(vrot(B.U, ax, ang * k)); B.F = vnorm(vrot(B.F, ax, ang * k));
}
// The camera's swing from one place to another round a centre P: the direction from P turns
// (slerp), the distance and focal length ease in log, the target slides; so whatever is at P
// stays framed all the way. from: { D, u, U, f }.
function camSwing(P, from, e, cam) {
  const d1 = vsub(cam.C, P), D1 = vlen(d1), u1 = vscale(d1, 1 / D1), u0 = from.u;
  const ax = vcross(u0, u1), al = vlen(ax), u = al > 1e-6 ? vrot(u0, vscale(ax, 1 / al), Math.atan2(al, vdot(u0, u1)) * e) : u1;
  const C = vadd(P, u, Math.exp(Math.log(from.D) + (Math.log(D1) - Math.log(from.D)) * e)), tgt = vlerp(P, cam.tgt, e);
  cam.C = C; cam.F = vnorm(vsub(tgt, C)); cam.U = vnorm(vlerp(from.U, cam.U, e));
  cam.f = Math.exp(Math.log(from.f) + (Math.log(cam.f) - Math.log(from.f)) * e);
}

// ---- drawing ------------------------------------------------------------------------------------
// The sky, the world's bodies (far to near), the ball, debris, the dust of your speed; then the
// world's own overlays, and markers at the edge for what's out of view.
function ballRender(Wd) {
  const B = BALL, r = boat.len / 2, Lt = Wd.light;
  vxFrame();
  vxSky();
  if (Lt.L) vxSunAt(Lt.L);
  if (Wd.drawBack) Wd.drawBack();
  const sc = { L: Lt.L, Lpos: Lt.Lpos, ball: B.p, ballR: r, heat: B.heat }, C = VCAM.C;
  const bodies = Wd.bodies.filter(b => !b.gone && !b.hidden).sort((a, b) => vlen(vsub(bodyAt(b), C)) - vlen(vsub(bodyAt(a), C)));
  for (const b of bodies) voxDraw(b, sc);
  if (Wd.drawMid) Wd.drawMid();
  ballDrawPath();
  const over = B.clip > 0;
  let bp = null;
  if (B.hole > 0) bp = vxHole(B.p, r * BALL_HORIZON, B.hole, over);
  else if (!(B.fin && B.fin.gone)) bp = vxBall(B.p, r * (B.scale ?? 1), Lt.L, Math.max(B.heat, B.fin ? 1 : 0), B.spin, Lt.Lpos, over);
  vxDrawParticles(B.p, over);
  vxDust(B.v, r, B.intro ? 0 : 1);
  if (Wd.drawPost) Wd.drawPost();
  vxPresent();
  B.bs = bp;
  if (bp) setPlayerScreen(bp[0], bp[1]);
  if (B.fin) ballShards();
  if (Wd.drawOver) Wd.drawOver();
}

// The line ahead, dotted (the dots running along it), fading as it goes, hidden behind rock; and
// where you'll hit, a ring your size on the ground, turning.
const PATH_COLS = ['#fff2c0', '#ffc060', '#f47a22', '#a4300e'].map(c => pk(c));
function ballDrawPath(cols = PATH_COLS, big = false) {
  const B = BALL, P = B.path;
  if (!P || B.intro || B.fin) return;
  const pts = P.pts, n = pts.length, gap = 5, r = boat.len / 2;
  let prev = null, run = (T * 14) % gap;
  for (let i = 0; i < n; i++) {
    const q = vproj(pts[i]);
    if (!q) { prev = null; continue; }
    if (prev) {
      const dx = q[0] - prev[0], dy = q[1] - prev[1], L = Math.hypot(dx, dy);
      if (L > Math.hypot(VW, VH)) { prev = q; continue; }
      const col = cols[Math.min(cols.length - 1, ((i / n) * cols.length * 0.999) | 0)];
      for (let s = gap - run; s <= L; s += gap) { const f = s / L; vxPx(prev[0] + dx * f, prev[1] + dy * f, prev[2] + (q[2] - prev[2]) * f, col, big && i < n * 0.6); }
      run = (run + L) % gap;
    }
    prev = q;
  }
  const H = P.hit;
  if (!H) return;
  const e1 = vperp(H.n), e2 = vcross(H.n, e1), c = vadd(H.p, H.n, r * 0.04), q0 = vproj(c);
  if (!q0) return;
  const m = clamp(Math.round(2 * Math.PI * r * q0[3] / 2.5), 12, 160), hot = Math.sin(T * 8) > 0 ? cols[0] : cols[1];
  for (let k = 0; k < m; k++) {
    if (((k * 8 / m) | 0) % 2 && k % 2) continue; // (dashed)
    const a = k / m * Math.PI * 2 + T * 1.4, q = vproj(vadd(vadd(c, e1, Math.cos(a) * r), e2, Math.sin(a) * r));
    if (q) vxPx(q[0], q[1], q[2] - r * 0.3, hot, false);
  }
  vxPx(q0[0], q0[1], q0[2] - r * 0.3, cols[0], true);
}

// A marker at the screen's edge pointing to a body, while it's out of view (and not all round you).
function ballPointTo(c, R, col, hi, label) {
  const pp = vproj(c);
  if (pp && pp[0] >= 0 && pp[1] >= 0 && pp[0] <= VW && pp[1] <= VH) return;
  if (pp && Math.abs(pp[0] - VW / 2) < R * pp[3] + VW / 2 && Math.abs(pp[1] - VH / 2) < R * pp[3] + VH / 2) return;
  if (vlen(vsub(c, VCAM.C)) < R * 1.2) return;
  edgeChevron(vdirOnScreen(c), col, hi, label);
}

// ---- the end of a world -------------------------------------------------------------------------
// What's left of the world's bodies is snapshot from the frame and broken into pieces with molten
// edges, which fly apart and are drawn into you, worn away as they come; and you're full grown.
// ballFinale returns true once it's all over.
function ballFinale(dt, bodies) {
  const F = BALL.fin, St = STAGES[boat.stage];
  F.t += dt;
  if (!F.shards && F.t > 0.05 && VX.idb) ballShatter(bodies);
  if (!F.shards) return false;
  F.bt = (F.bt || 0) + dt;
  const n = F.shards.length || 1, L0 = F.L0, per = (St.maxLen * St.maxLen - L0 * L0) / n;
  let left = 0;
  const tx = BALL.bs ? BALL.bs[0] : VW / 2, ty = BALL.bs ? BALL.bs[1] : VH / 2;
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
  return !!(F.after && (F.after += dt) > 1.6);
}

function ballShatter(bodies) {
  const F = BALL.fin, w = VX.w, h = VX.h, ids = VX.idb, buf = VX.buf;
  F.L0 = boat.lenTarget;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let o = 0; o < w * h; o++) if (ids[o]) { const i = o % w, j = (o / w) | 0; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  F.shards = [];
  for (const b of bodies) b.gone = true;
  VX.flash = 0.8;
  if (x1 < 0) return;
  const K = 28, seeds = [], own = new Int16Array(w * h).fill(-1), box = [];
  for (let k = 0; k < K; k++) {
    for (let tries = 0; tries < 40; tries++) {
      const i = x0 + ((Math.random() * (x1 - x0 + 1)) | 0), j = y0 + ((Math.random() * (y1 - y0 + 1)) | 0);
      if (ids[j * w + i]) { seeds.push([i, j]); box.push([w, h, -1, -1]); break; }
    }
  }
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    const o = j * w + i;
    if (!ids[o]) continue;
    let best = 0, bd = 1e9;
    for (let k = 0; k < seeds.length; k++) { const d = Math.hypot(i - seeds[k][0], j - seeds[k][1]) + vnoise(i * 0.3, j * 0.3, 9210 + k) * 14; if (d < bd) { bd = d; best = k; } }
    own[o] = best;
    const b = box[best];
    if (i < b[0]) b[0] = i; if (j < b[1]) b[1] = j; if (i > b[2]) b[2] = i; if (j > b[3]) b[3] = j;
  }
  const tx = BALL.bs ? BALL.bs[0] : w / 2, ty = BALL.bs ? BALL.bs[1] : h / 2;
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

function ballShards() {
  const F = BALL.fin;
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
