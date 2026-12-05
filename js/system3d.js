'use strict';
// ---------------------------------------------------------------------------
// The star system in 3D (the gas giant and the red giant: system.js keeps the
// simulation, this draws it and steers).
//
// A chase camera rides behind and above the gas giant, looking ahead along its
// heading, low over the plane of the orbits, so the system opens out in front
// of you in perspective: the Sun blazing ahead or off to the side, the planets
// (lit from the Sun as you see them, crescents when it's behind them) growing
// as you close, the belt a river of rocks across your path, the orbits drawn
// faintly on the plane, and the stars and the Milky Way turning round you.
// Everything still happens on the plane (eating, being knocked aside), so the
// view changes nothing about what you can reach.
// Steering is a ship's: A/D (or the pointer) turn, W thrusts, S brakes.
// ---------------------------------------------------------------------------

const S3 = {
  yaw: NaN, C: [0, 0, 0], F: [1, 0, 0], R: [0, 1, 0], U: [0, 0, 1], focal: 200, near: 1,
  img: null, buf: null, sky: null, dist: 1, ox: 0, oy: 0,
};
const S3_FOV = 1.15;       // vertical field of view (rad)
const S3_BACK = 8;         // the camera sits this many of your radii behind you...
const S3_UP = 0.5;         // ...and this far up (as a fraction of that)
const S3_AHEAD = 1.2;      // looking at a point this far (fraction of that) ahead of you

// ---- steering: turn, thrust, brake ------------------------------------------------------------
function systemSteer(dt) {
  const C = boat.cls;
  let turn = 0, thr = 0;
  if (keys.KeyA || keys.ArrowLeft) turn -= 1;
  if (keys.KeyD || keys.ArrowRight) turn += 1;
  if (keys.KeyW || keys.ArrowUp) thr += 1;
  if (keys.KeyS || keys.ArrowDown) thr -= 1;
  if (!turn && !thr && touch.active) { // the pointer: left or right of you turns, and you go
    const [dx, dy] = pointerFromPlayer();
    turn = clamp(dx / (innerWidth * 0.18), -1, 1);
    thr = dy < innerHeight * 0.12 ? 1 : 0;
  }
  boat.thrust = thr > 0 ? 1 : 0;
  boat.a += turn * (C.def === 'redgiant' ? 0.9 : 1.5) * dt;
  const fx = Math.cos(boat.a), fy = Math.sin(boat.a);
  let fwd = boat.vx * fx + boat.vy * fy, lat = -boat.vx * fy + boat.vy * fx;
  const want = thr > 0 ? C.maxSpd : thr < 0 ? -C.maxSpd * 0.25 : 0;
  fwd += (want - fwd) * (1 - Math.exp(-dt * (thr ? C.push : C.drag)));
  lat *= Math.exp(-dt * 2.5); // (a little drift when you turn hard, or get knocked aside)
  boat.vx = fwd * fx - lat * fy; boat.vy = fwd * fy + lat * fx;
  boat.x += boat.vx * dt; boat.y += boat.vy * dt;
  boat.bump = Math.max(0, boat.bump - dt);
}

// ---- the camera -------------------------------------------------------------------------------
function s3Camera(dt) {
  const rP = boat.len / 2, D = S3_BACK * rP * (SYS.zoomK > 0 ? 1 / SYS.zoomK : 1), H = D * S3_UP;
  if (!Number.isFinite(S3.yaw)) S3.yaw = boat.a;
  S3.yaw += angDiff(boat.a, S3.yaw) * (1 - Math.exp(-dt * 3.2)); // (it swings round after you)
  const fx = Math.cos(S3.yaw), fy = Math.sin(S3.yaw);
  const C = [boat.x - fx * D, boat.y - fy * D, H], tx = boat.x + fx * D * S3_AHEAD, ty = boat.y + fy * D * S3_AHEAD;
  let F = [tx - C[0], ty - C[1], -C[2]];
  const fl = Math.hypot(F[0], F[1], F[2]); F = F.map(v => v / fl);
  const rl = Math.hypot(F[0], F[1]), R = [-F[1] / rl, F[0] / rl, 0];
  const U = [F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0]];
  Object.assign(S3, { C, F, R, U, focal: (VH / 2) / Math.tan(S3_FOV / 2), near: rP * 0.3 });
  S3.dist = Math.hypot(boat.x - C[0], boat.y - C[1], C[2]);
  // (the rest of the game thinks in px per km at your distance)
  ZOOM = S3.focal / S3.dist;
  cam.x = boat.x; cam.y = boat.y;
}
// World (km, z up off the plane) to screen: [x, y, depth, px per km there], or null behind you.
function s3P(x, y, z = 0) {
  const C = S3.C, vx = x - C[0], vy = y - C[1], vz = z - C[2], F = S3.F;
  const d = vx * F[0] + vy * F[1] + vz * F[2];
  if (d < S3.near) return null;
  const k = S3.focal / d, R = S3.R, U = S3.U;
  return [VW / 2 + (vx * R[0] + vy * R[1] + vz * R[2]) * k, VH / 2 - (vx * U[0] + vy * U[1] + vz * U[2]) * k, d, k];
}
// Where a direction points on screen (for edge markers): the angle, even behind you.
function s3Dir(x, y) {
  const C = S3.C, vx = x - C[0], vy = y - C[1], vz = -C[2];
  return Math.atan2(-(vx * S3.U[0] + vy * S3.U[1] + vz * S3.U[2]), vx * S3.R[0] + vy * S3.R[1]);
}

// How a body is lit as you see it: the light's direction on screen (a bucket of 32) and how
// much it comes from your side (BODY_LZ: front-lit to a crescent).
function s3Light(x, y) {
  const [lx, ly] = lightFrom();
  let Lx = lx - x, Ly = ly - y;
  const l = Math.hypot(Lx, Ly) || 1; Lx /= l; Ly /= l;
  const sx = Lx * S3.R[0] + Ly * S3.R[1], sy = -(Lx * S3.U[0] + Ly * S3.U[1]);
  const vx = S3.C[0] - x, vy = S3.C[1] - y, vz = S3.C[2], vl = Math.hypot(vx, vy, vz) || 1, toward = (Lx * vx + Ly * vy) / vl;
  const k = ((Math.round(Math.atan2(sy, sx) / (Math.PI * 2) * 32) % 32) + 32) % 32;
  return [k, toward > 0.55 ? 0 : toward > 0.1 ? 1 : toward > -0.35 ? 2 : 3];
}

// ---- the sky: stars and the Milky Way, fixed directions turning round you ----------------------
function s3Sky() {
  if (S3.sky) return S3.sky;
  const R = rng(9333), n = 1400, d = new Float32Array(n * 3), c = new Uint32Array(n);
  const cols = ['#ffffff', '#9aa6d6', '#c8d4ff', '#ffe6c0', '#6f7fb0'].map(h => pk(h));
  for (let i = 0; i < n; i++) {
    let x, y, z;
    if (i < 900) { const u = R() * 2 - 1, a = R() * Math.PI * 2; x = Math.sqrt(1 - u * u) * Math.cos(a); y = Math.sqrt(1 - u * u) * Math.sin(a); z = u; }
    else { // the Milky Way: a band tilted across the sky, thick with faint stars
      const a = R() * Math.PI * 2, w = (R() + R() + R() - 1.5) * 0.16;
      x = Math.cos(a); y = Math.sin(a) * 0.8; z = Math.sin(a) * 0.6 + w;
      const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
    }
    d[i * 3] = x; d[i * 3 + 1] = y; d[i * 3 + 2] = z;
    c[i] = i < 900 ? (R() < 0.15 ? cols[0] : cols[1 + ((R() * 3) | 0)]) : cols[R() < 0.25 ? 1 : 4];
  }
  return (S3.sky = { n, d, c });
}

// ---- drawing -----------------------------------------------------------------------------------
function renderSystem3D() {
  const w = VW, h = VH;
  if (!S3.img || S3.img.width !== w || S3.img.height !== h) { S3.img = new ImageData(w, h); S3.buf = new Uint32Array(S3.img.data.buffer); }
  const buf = S3.buf, bg = pk('#070b1f');
  buf.fill(bg);
  // stars (directions only: they never come closer)
  const sky = s3Sky(), F = S3.F, Rr = S3.R, U = S3.U, f = S3.focal;
  for (let i = 0; i < sky.n; i++) {
    const x = sky.d[i * 3], y = sky.d[i * 3 + 1], z = sky.d[i * 3 + 2], dd = x * F[0] + y * F[1] + z * F[2];
    if (dd < 0.05) continue;
    const sx = Math.round(w / 2 + (x * Rr[0] + y * Rr[1] + z * Rr[2]) / dd * f), sy = Math.round(h / 2 - (x * U[0] + y * U[1] + z * U[2]) / dd * f);
    if (sx >= 0 && sy >= 0 && sx < w && sy < h) buf[sy * w + sx] = sky.c[i];
  }
  // the Sun, into the frame (behind everything nearer than it)
  const s = SYS.sun, sp = s.state !== 2 ? s3P(s.x, s.y, 0) : null;
  let sunD = Infinity, sunScr = null;
  if (sp) {
    const P = SUN_R * s.shrink * sp[3], me = s3P(boat.x, boat.y, 0);
    const ang = me ? Math.atan2(me[1] - sp[1], me[0] - sp[0]) : 0;
    drawSun(buf, w, h, sp[0], sp[1], P, ang, s.state === 1 ? s.stretch : 1, 1.3);
    sunD = sp[2]; sunScr = [sp[0], sp[1], P];
  }
  ctx.putImageData(S3.img, 0, 0);
  const hidden = (x, y, d) => sunScr && d > sunD && (x - sunScr[0]) ** 2 + (y - sunScr[1]) ** 2 < sunScr[2] * sunScr[2];
  // the orbits, faint on the plane (the worlds still going round)
  ctx.fillStyle = '#5a6aa8';
  for (const b of SYS.bodies) {
    if (b.parent || b.eaten) continue;
    ctx.globalAlpha = b.kind === 'giant' ? 0.32 : 0.22;
    const n = 220;
    for (let k = 0; k < n; k += 1) {
      const a = k / n * Math.PI * 2, p = s3P(Math.cos(a) * b.orbit, Math.sin(a) * b.orbit, 0);
      if (!p || (k & 1 && p[2] > S3.dist * 6) || hidden(p[0], p[1], p[2])) continue;
      ctx.fillRect(Math.round(p[0]), Math.round(p[1]), 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  // everything else, far to near
  const list = [];
  const B = SYS.belt;
  for (let i = 0; i < B.n; i++) {
    if (B.gone[i]) continue;
    const fit = B.fit[i], a = smallFade(fit);
    if (a <= 0) continue;
    const p = s3P(B.x[i], B.y[i], (hash01(i, 0, 9340) - 0.5) * 500);
    if (!p || p[0] < -20 || p[1] < -20 || p[0] > w + 20 || p[1] > h + 20 || hidden(p[0], p[1], p[2])) continue;
    list.push({ d: p[2], f: () => {
      const R = Math.round(fit * p[3] / 2);
      if (R < 1) { ctx.globalAlpha = a * clamp(fit * p[3] * 2, 0.3, 1); ctx.fillStyle = '#8a7f74'; ctx.fillRect(Math.round(p[0]), Math.round(p[1]), 1, 1); ctx.globalAlpha = 1; return; }
      const r = rockSprite(B.seed[i], Math.min(R, 80));
      ctx.globalAlpha = a; ctx.drawImage(r.cv, Math.round(p[0] - r.R), Math.round(p[1] - r.R)); ctx.globalAlpha = 1;
    } });
  }
  for (const b of SYS.bodies) {
    if (b.eaten) continue;
    const fit = 2 * b.R, a = smallFade(fit), p = s3P(b.x, b.y, 0);
    if (a <= 0 || !p || hidden(p[0], p[1], p[2])) continue;
    const R = Math.max(1, Math.round(b.R * p[3]));
    if (R > 900 || p[0] < -R * 2.4 || p[1] < -R * 2.4 || p[0] > w + R * 2.4 || p[1] > h + R * 2.4) continue;
    list.push({ d: p[2], f: () => {
      if (R < 2) { ctx.fillStyle = LOOKS[b.look].base || LOOKS[b.look].bands[0]; ctx.fillRect(Math.round(p[0]), Math.round(p[1]), 1, 1); return; }
      const [k, zq] = s3Light(b.x, b.y), spr = bodySprite(b, Math.min(R, 260), k, zq), sc = R > 260 ? R / 260 : 1;
      ctx.globalAlpha = a;
      ctx.drawImage(spr.cv, Math.round(p[0] - spr.W * sc / 2), Math.round(p[1] - spr.H * sc / 2), Math.round(spr.W * sc), Math.round(spr.H * sc));
      ctx.globalAlpha = 1;
    } });
  }
  // comets: their tails stream away from the light
  const [lx, ly] = lightFrom();
  for (const c of SYS.comets) {
    if (c.gone || smallFade(c.fit) <= 0) continue;
    const p = s3P(c.x, c.y, 0);
    if (!p) continue;
    list.push({ d: p[2], f: () => s3Comet(c.x, c.y, c.fit, lx, ly, false) });
  }
  for (const r of SYS.drift) {
    const p = s3P(r.x, r.y, 0);
    if (!p) continue;
    list.push({ d: p[2], f: () => { const sp2 = rockSprite(r.seed, Math.max(1, Math.min(90, Math.round(r.r * p[3])))); ctx.drawImage(sp2.cv, Math.round(p[0] - sp2.R), Math.round(p[1] - sp2.R)); } });
  }
  const J = JACK.it;
  if (J && J.kind === 'comet') { const p = s3P(J.x, J.y, 0); if (p) list.push({ d: p[2], f: () => s3Comet(J.x, J.y, J.fit, lx, ly, true) }); }
  // you
  const me = s3P(boat.x, boat.y, 0);
  if (me) list.push({ d: me[2], f: () => s3Me(me) });
  list.sort((a, b) => b.d - a.d);
  for (const it of list) it.f();
  if (J && J.kind === 'comet') { const p = s3P(J.x, J.y, 0); J.drawn = FRAME; if (p) { J.sx = p[0]; J.sy = p[1]; const [vw, vh] = titleVis(); J.vis = p[0] > 4 && p[1] > 4 && p[0] < vw - 4 && p[1] < vh - 4; } else { J.vis = false; J.sx = VW / 2 + Math.cos(s3Dir(J.x, J.y)) * VW; J.sy = VH / 2 + Math.sin(s3Dir(J.x, J.y)) * VW; } }
  // things flying in whole, and debris and plasma spiralling in
  for (const fl of SYS.flies) {
    const e = fl.t * fl.t, th = 1.8 * fl.t, c = Math.cos(th), sn = Math.sin(th), dx = fl.x - boat.x, dy = fl.y - boat.y, kk = 1 - e;
    const p = s3P(boat.x + (dx * c - dy * sn) * kk, boat.y + (dx * sn + dy * c) * kk, 0);
    if (!p) continue;
    const sc = (p[3] / (fl.pk || p[3])) * (1 - fl.t * 0.85), W2 = Math.max(1, Math.round(fl.cv.width * sc)), H2 = Math.max(1, Math.round(fl.cv.height * sc));
    ctx.globalAlpha = 1 - fl.t * 0.5;
    ctx.drawImage(fl.cv, Math.round(p[0] - W2 / 2), Math.round(p[1] - H2 / 2), W2, H2);
  }
  ctx.globalAlpha = 1;
  for (const b of SYS.bits) {
    if (b.t < 0) continue;
    const e = Math.pow(b.t, 1.4), th = b.sw * b.t, c = Math.cos(th), sn = Math.sin(th), kk = 1 - e;
    const p = s3P(boat.x + (b.dx * c - b.dy * sn) * kk, boat.y + (b.dx * sn + b.dy * c) * kk, boat.len * 0.3 * Math.sin(b.t * Math.PI));
    if (!p) continue;
    ctx.fillStyle = b.col;
    ctx.fillRect(Math.round(p[0]), Math.round(p[1]), 1, 1);
  }
  if (SYS.flash > 0) { ctx.fillStyle = `rgba(255,250,230,${Math.min(1, SYS.flash).toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
}

// A comet: a bright head, a tail streaming away from the light (golden for a jackpot), sampled
// along its length on screen so it's a fine streak however near or far.
function s3Comet(x, y, fit, lx, ly, gold) {
  const d = Math.hypot(x - lx, y - ly) || 1, ux = (x - lx) / d, uy = (y - ly) / d, tl = Math.min(9000, 1.6e8 / d) * (gold ? 0.6 : 1);
  const h = s3P(x, y, 0), e = s3P(x + ux * tl, y + uy * tl, fit * 2);
  if (!h) return;
  const span = e ? Math.hypot(e[0] - h[0], e[1] - h[1]) : 60, n = clamp(Math.ceil(span * 1.5), 8, 400);
  const c1 = gold ? '#ffe27a' : '#a6ecf6', c2 = gold ? '#fff4c0' : '#ffffff';
  for (let k = n; k >= 0; k--) {
    const q = k / n, p = s3P(x + ux * tl * q, y + uy * tl * q, fit * 2 * q);
    if (!p) continue;
    const wv = clamp(fit * p[3] * 0.35 * (1 - q), 1, 3), wob = Math.sin(q * 9 + T * 2) * q * 1.5;
    if (hash01(k, (T * 12) | 0, 9350) > (1 - q) * 0.9 + 0.15) continue; // (thinning, flickering toward its end)
    ctx.globalAlpha = (1 - q) * 0.8;
    ctx.fillStyle = k % 4 ? c1 : c2;
    ctx.fillRect(Math.round(p[0] - wv / 2 + wob), Math.round(p[1] - wv / 2), Math.round(wv), Math.round(wv));
  }
  ctx.globalAlpha = 1;
  const R = clamp(Math.round(fit * h[3] / 2), 1, 6);
  if (gold) { G = ctx; jackHalo(h[0], h[1], Math.max(5, R * 2.5)); jackTwinkle(h[0], h[1], R * 3, R * 3, 77); }
  ctx.fillStyle = c2;
  ctx.fillRect(Math.round(h[0]) - (R >> 1), Math.round(h[1]) - (R >> 1), R, R);
  ctx.globalAlpha = 0.5; ctx.fillRect(Math.round(h[0]) - R, Math.round(h[1]), 2 * R + 1, 1); ctx.fillRect(Math.round(h[0]), Math.round(h[1]) - R, 1, 2 * R + 1); ctx.globalAlpha = 1;
}

// You: the gas giant in its ring (or the red giant, swelling and collapsing).
function s3Me(p) {
  const R = Math.max(2, Math.round(boat.len / 2 * p[3])), cx = Math.round(p[0]), cy = Math.round(p[1]) + (boat.bump > 0 ? 1 : 0);
  setPlayerScreen(cx, cy);
  const nova = SYS.rg && SYS.rg.nova;
  if (boat.cls.def === 'redgiant') {
    if (nova && nova.t > NOVA.fall) { ctx.fillStyle = 'rgba(3,4,12,0.9)'; ctx.fillRect(0, 0, VW, VH); }
    if (!nova) drawRedGiant(cx, cy, R, 1, 1);
    else if (nova.t < NOVA.flicker) drawRedGiant(cx, cy, R, 1 - 0.08 * nova.t / NOVA.flicker, 0.5 + 0.5 * hash01(FRAME >> 1, 0, 9410));
    else if (nova.t < NOVA.fall) drawRedGiant(cx, cy, R, Math.max(0.02, (1 - smooth01(NOVA.flicker, NOVA.fall, nova.t)) ** 2), 1.2);
    else {
      ctx.fillStyle = '#fff6e0'; ctx.fillRect(cx - 1, cy - 1, 2, 2);
      if ((FRAME >> 3) & 1) { ctx.fillStyle = 'rgba(255,240,210,0.5)'; ctx.fillRect(cx - 3, cy, 6, 1); ctx.fillRect(cx, cy - 3, 1, 6); }
    }
    return;
  }
  drawGiantRing(cx, cy, R, false);
  drawGiant(cx, cy, R);
  drawGiantRing(cx, cy, R, true);
}
