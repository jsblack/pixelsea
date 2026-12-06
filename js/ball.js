'use strict';
// ---------------------------------------------------------------------------
// The wrecking ball in flight (forms 8 and 9): what the planet (wreck.js) and
// the star system (sol.js) share. Each of those is a "world" handed to these:
//   bodies    the voxel bodies you can tunnel through (vox.js)
//   pull(p, a, gk)  adds the world's gravity at p to a (gk: how hard it pulls,
//             by your size: see ballFly)
//   home, tether    past this distance from home, you're drawn back
//   up(p)     which way is "up" for the camera at p (away from what you're
//             orbiting), or null
//   light     { L } a sun at infinity (unit vector), or { Lpos } a point light
//   intro(I, e, cam)  the camera's way in (e: 0..1), changing cam in place
//   drawBack / drawMid / drawPost / drawOver  hooks while drawing (see ballRender)
//
// You fly free, in any direction (6DOF): W/A/S/D or the arrows (or the
// pointer) turn you the way you push on screen, Q/E roll, Space boosts. There's
// no top speed to speak of: gravity is your engine. Fall toward something big
// and you pick up speed, whip round it or through it, and are flung out the far
// side. You never drop below a cruising speed (your form's speed, in your own
// lengths a second); tunnelling slows you as you plough through rock, and
// everything you carve out is eaten.
// ---------------------------------------------------------------------------

const BALL = {
  p: [0, 0, 0], v: [0, 0, 0], F: [0, 0, -1], U: [0, 1, 0], spin: null, heat: 0, wasIn: false,
  clip: 0, roll: 0, intro: null, bs: null, fin: null, hole: 0, ate: 0,
};
const BALL_TURN = 1.7;             // how fast you turn (rad/s)
const BALL_BOOST = 2.6;            // Space: thrust, in cruising speeds per second
const BALL_TOP = 6;                // ...up to this many cruising speeds (gravity can take you past it)
const BALL_DRAG = 1.3;             // ploughing through solid rock slows you this much a second
const BALL_CHASE = 6.5;            // the camera rides this many radii behind you
const BALL_HORIZON = 0.4;          // collapsed into a black hole: its horizon, of your radius

function ballReset(p, v, up) {
  const B = BALL;
  B.p = p.slice(); B.v = v.slice();
  B.F = vnorm(v); B.U = vnorm(vsub(up, vscale(B.F, vdot(up, B.F))));
  B.spin = m3id(); B.heat = 1; B.wasIn = false; B.clip = 0; B.roll = 0; B.intro = null; B.bs = null; B.fin = null; B.hole = 0; B.ate = 0; B.scale = 1;
  VX.parts.length = 0; VX.bits.length = 0;
  boat.x = boat.y = boat.vx = boat.vy = 0; boat.alt = 0;
}

// The pull of a body on the ball at p: as a point outside it, falling off linearly inside it.
function gravityOf(p, c, GM, R, a) {
  const dx = c[0] - p[0], dy = c[1] - p[1], dz = c[2] - p[2], r = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const k = r > R ? GM / (r * r * r) : GM / (R * R * R);
  a[0] += dx * k; a[1] += dy * k; a[2] += dz * k;
}
function bodyAt(B) { return [B.x, B.y, B.z]; }

// The controls: turn (sx, sy: on screen, -1..1), roll, boost. None while locked (set pieces).
function ballInput(lock) {
  let sx = 0, sy = 0, roll = 0;
  if (!lock) {
    if (keys.KeyA || keys.ArrowLeft) sx -= 1;
    if (keys.KeyD || keys.ArrowRight) sx += 1;
    if (keys.KeyW || keys.ArrowUp) sy -= 1;
    if (keys.KeyS || keys.ArrowDown) sy += 1;
    if (keys.KeyQ) roll -= 1;
    if (keys.KeyE) roll += 1;
    if (!sx && !sy && touch.active) {
      const [dx, dy] = pointerFromPlayer(), l = Math.hypot(dx, dy);
      if (l > 12) { const k = clamp(l / (innerHeight * 0.25), 0, 1) / l; sx = dx * k; sy = dy * k; }
    }
  }
  const boost = !lock && !!(keys.Space || keys.ShiftLeft || keys.ShiftRight);
  boat.thrust = sx || sy || boost ? 1 : 0;
  return { sx, sy, roll, boost };
}

// A frame of flight: turning, gravity, speed, carving. Returns the mass eaten (each body's share
// is left in its .ate). Gravity pulls harder as you grow (gk, by your size squared over your
// form's starting size), so a slingshot feels the same at any size: an orbit takes about as
// many of your own lengths.
function ballFly(dt, Wd, ctl) {
  const B = BALL, r = boat.len / 2, cruise = boat.cls.maxSpd, sub = dt > 1 / 50 ? 3 : 2, h = dt / sub;
  const gk = (boat.len / STAGES[boat.stage].len0) ** 2, bodies = Wd.bodies;
  B.roll = ctl.roll;
  let eaten = 0;
  for (const b of bodies) b.ate = 0;
  for (let k = 0; k < sub; k++) {
    let sp = vlen(B.v);
    const u = sp > 1e-9 ? vscale(B.v, 1 / sp) : B.F;
    // turn: the velocity swings toward the push, keeping its speed
    const push = vadd(vscale(VCAM.R, ctl.sx), VCAM.U, -ctl.sy), pl = vlen(push);
    if (pl > 1e-3) {
      const ax = vcross(u, push), al = vlen(ax);
      if (al > 1e-6) B.v = vrot(B.v, vscale(ax, 1 / al), Math.min(pl, 1) * BALL_TURN * h * Math.min(1, al / pl + 0.3));
    }
    const a = [0, 0, 0];
    Wd.pull(B.p, a, gk);
    // far out, drawn back (so you can't get lost in the dark)
    const dh = vsub(B.p, Wd.home), dc = vlen(dh);
    if (dc > Wd.tether) { const k2 = (dc - Wd.tether) / Wd.tether * 8 * cruise; a[0] -= dh[0] / dc * k2; a[1] -= dh[1] / dc * k2; a[2] -= dh[2] / dc * k2; }
    B.v = vadd(B.v, a, h);
    sp = vlen(B.v);
    // cruise (never slower than this), boost, and a cap well past it
    let want = sp;
    if (sp < cruise) want = sp + (cruise - sp) * (1 - Math.exp(-h * 1.6));
    if (ctl.boost && want < cruise * BALL_TOP) want = Math.min(cruise * BALL_TOP, want + cruise * BALL_BOOST * h);
    if (want > cruise * BALL_TOP * 1.6) want = cruise * BALL_TOP * 1.6;
    if (sp > 1e-9) B.v = vscale(B.v, want / sp);
    // move, carving out everything in the way
    const q0 = B.p;
    B.p = vadd(B.p, B.v, h);
    if (!B.fin) {
      let cut = 0;
      for (const b of bodies) { if (b.gone) continue; const mb = voxCarve(b, q0, B.p, r * 1.06); b.ate += mb; eaten += mb; cut += b.cut; }
      // ploughing through rock slows you, by how much of the way was solid
      const swept = Math.PI * r * r * vlen(vsub(B.p, q0)) * 1.4;
      const solid = swept > 0 ? clamp(cut / swept, 0, 1) : 0;
      if (solid > 0) B.v = vscale(B.v, Math.exp(-h * BALL_DRAG * solid));
    }
    // a hard core (or a body too much for you yet): a wall
    for (const b of bodies) {
      if (b.gone || !(b.hard > 0)) continue;
      const c = bodyAt(b), cp = vsub(B.p, c), d = vlen(cp), lim = b.hard * b.R + r;
      if (d >= lim) continue;
      const n = vscale(cp, 1 / (d || 1)), vn = vdot(B.v, n);
      B.p = vadd(c, n, lim);
      if (vn < 0) { B.v = vadd(B.v, n, -1.7 * vn); ballSparks(vadd(B.p, n, -r), 30, b.hardCols || ['#ffffff', '#fff2d0', '#ffd88a']); boat.bump = 0.25; if (b.onBounce) b.onBounce(); }
    }
  }
  // the ball's own roll, and its heat (up when you're in rock)
  const sp = vlen(B.v), u = sp > 1e-9 ? vscale(B.v, 1 / sp) : B.F, ax = vnorm(vcross(B.U, u));
  if (sp > 1e-9) m3turn(B.spin, ax[0], ax[1], ax[2], sp * dt / Math.max(r, 1e-9));
  B.heat += ((eaten > 0 ? 1 : 0.18) - B.heat) * (1 - Math.exp(-dt * (eaten > 0 ? 4 : 0.6)));
  // punching in: a burst of rock where you hit; inside, rock spraying back out of the hole and
  // bits drawn into you, in the colours of the layer you're in
  let inB = null;
  for (const b of bodies) if (b.ate > 0 && (!inB || b.ate > inB.ate)) inB = b;
  if (inB) {
    const L = voxLayer(inB, vlen(vsub(B.p, bodyAt(inB))) / inB.R), cols = L.pal.slice(2);
    if (!B.wasIn && sp > cruise * 0.8) { ballSparks(vadd(B.p, u, r), 40, cols.concat([pk('#ffb040'), pk('#ffffff')])); boat.flash = 0.3; }
    for (let k = 0; k < 3; k++) vxBit(vadd(vscale(vrand(), r * (0.9 + Math.random() * 0.6)), u, r * 0.6), rpick(cols), 0.35 + Math.random() * 0.3, Math.random() < 0.3);
    if (Math.random() < 0.6) vxPart(vadd(B.p, u, -r), vadd(vscale(B.v, -0.25), vrand(), sp * 0.25), rpick(cols), 0.6 + Math.random() * 0.6, Math.random() < 0.3);
  }
  B.wasIn = !!inB;
  vxParticles(dt);
  boat.bump = Math.max(0, boat.bump - dt);
  return eaten;
}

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
// It rides behind you along your velocity, its up easing toward the world's (so the horizon stays
// level as you orbit) unless you roll it. If rock comes between it and you, the world is cut
// away just in front of you.
function ballCamera(dt, Wd, chase = BALL_CHASE) {
  const B = BALL, r = boat.len / 2, sp = vlen(B.v);
  const u = sp > 1e-9 ? vscale(B.v, 1 / sp) : B.F;
  B.F = vnorm(vlerp(B.F, u, 1 - Math.exp(-dt * 3.2)));
  let Up = vsub(B.U, vscale(B.F, vdot(B.U, B.F)));
  if (vlen(Up) < 1e-3) Up = vperp(B.F);
  Up = vnorm(Up);
  const ref = Wd.up && Wd.up(B.p);
  if (ref && !B.roll) {
    const lev = vsub(ref, vscale(B.F, vdot(ref, B.F)));
    if (vlen(lev) > 0.15) Up = vnorm(vlerp(Up, vnorm(lev), 1 - Math.exp(-dt * 1.1)));
  }
  if (B.roll) Up = vrot(Up, B.F, B.roll * 2.2 * dt);
  B.U = Up;
  const cruise = boat.cls.maxSpd, fast = clamp((sp / cruise - 1) / 3, 0, 1);
  const D = r * chase * (1 + fast * 0.25), C = vadd(vadd(B.p, B.F, -D), B.U, D * 0.26);
  const tgt = vadd(B.p, B.F, D * 0.55), fov = 1.12 + fast * 0.3, f = (VH / 2) / Math.tan(fov / 2);
  const cam = { C, F: vnorm(vsub(tgt, C)), U: B.U, f, D, tgt };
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
