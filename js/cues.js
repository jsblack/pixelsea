'use strict';
// ---------------------------------------------------------------------------
// Progress you can see in the world (no UI): each form shows how far it has
// grown toward its next evolution.
//   tug       tows a raft of salvage on a line behind it, heaped higher with
//             junk the more it has eaten
//   small ship  containers come aboard, a bay at a time, three tiers high
//   carrier   its deck fills with parked jets
//   sky ship  what it hoovers up piles on its deck, and it flies higher
// (the floating island rebuilds what it eats on its top: isle.js; the planetoid
// grows its ring; the wrecking ball glows hotter as it ploughs through rock; the
// black hole's disk burns brighter the fuller it is)
//
// Also here: kayak flotillas, food for the tug. A loose pack of a few to a
// dozen kayaks paddles about together; close in and they scatter.
// ---------------------------------------------------------------------------

// ---- levels for the sprites (sprites.js reads CUE) ------------------------------------------
function updateCues(dt) {
  const d = boat.cls.def, p = growthProgress();
  const set = (k, v) => { if (CUE[k] !== v) { CUE[k] = v; BOAT_DEFS[k].cache.clear(); } };
  if (d === 'ship') set('ship', 3 + Math.round(p * 40));
  else if (d === 'carrier') set('carrier', 2 + Math.round(p * 24));
  else if (d === 'sky') set('sky', Math.round(p * 16) / 16);
  if (d === 'tug') updateTow(dt); else TOW.on = false;
}

// ---- the tug's tow ---------------------------------------------------------------------------
// A little raft on a line off the stern, dragged along (the line goes taut and pulls it after
// you), with the junk the tug has eaten piled on it: more pieces, and a bigger raft, as it grows.
const TOW = { on: false, x: 0, y: 0, a: 0, vx: 0, vy: 0 };
function towGeom() {
  const C = boat.cls, p = growthProgress(), len = C.len;
  return { rope: len * 0.55, raft: len * (0.3 + 0.24 * p), n: 2 + Math.round(p * 22), stern: C.sternU * 0.95 };
}
function updateTow(dt) {
  const g = towGeom(), ca = Math.cos(boat.a), sa = Math.sin(boat.a), sx = boat.x - ca * g.stern, sy = boat.y - sa * g.stern;
  if (!TOW.on) { TOW.on = true; TOW.x = sx - ca * g.rope; TOW.y = sy - sa * g.rope; TOW.a = boat.a; TOW.vx = TOW.vy = 0; }
  TOW.vx *= Math.exp(-dt * 1.4); TOW.vy *= Math.exp(-dt * 1.4);
  TOW.x += TOW.vx * dt; TOW.y += TOW.vy * dt;
  const dx = TOW.x - sx, dy = TOW.y - sy, d = Math.hypot(dx, dy) || 1, L = g.rope + g.raft * 0.5;
  if (d > L) { // taut: dragged after the tug
    const nx = dx / d, ny = dy / d;
    TOW.x = sx + nx * L; TOW.y = sy + ny * L;
    const vn = TOW.vx * nx + TOW.vy * ny;
    if (vn > 0) { TOW.vx -= vn * nx; TOW.vy -= vn * ny; }
    const bv = boat.vx * nx + boat.vy * ny;
    if (bv < 0) { TOW.vx += bv * nx * 0.9; TOW.vy += bv * ny * 0.9; }
  }
  TOW.a += angDiff(Math.atan2(sy - TOW.y, sx - TOW.x), TOW.a) * (1 - Math.exp(-dt * 3));
  if (Math.hypot(TOW.vx, TOW.vy) > g.raft && Math.random() < dt * 6) emitWake(TOW.x, TOW.y, TOW.a, Math.hypot(TOW.vx, TOW.vy), g.raft * 0.4, g.raft * 0.3, g.raft);
}
function towList(list, ox, oy, R) {
  if (!TOW.on || boat.cls.def !== 'tug') return;
  list.push({ y: TOW.y, d: () => drawTow(ox, oy, R) });
}
const TOW_JUNK = ['crate', 'barrel', 'plank', 'ring', 'crate', 'spar', 'barrel', 'wheel', 'crate', 'oar', 'plank', 'barrel'];
function drawTow(ox, oy, R) {
  const g = towGeom(), ca = Math.cos(boat.a), sa = Math.sin(boat.a);
  // the line, sagging a little, from the stern bitt to the raft's bow
  const sx = (boat.x - ca * g.stern) * R - ox, sy = (boat.y - sa * g.stern) * R - oy - boat.cls.deck * R * 0.5;
  const ta = TOW.a, ex = (TOW.x + Math.cos(ta) * g.raft * 0.45) * R - ox, ey = (TOW.y + Math.sin(ta) * g.raft * 0.45) * R - oy;
  const n = Math.max(2, Math.ceil(Math.hypot(ex - sx, ey - sy)));
  for (let k = 0; k <= n; k++) {
    const t = k / n, x = sx + (ex - sx) * t, y = sy + (ey - sy) * t + Math.sin(t * Math.PI) * Math.min(3, R * 0.3);
    G.fillStyle = k % 3 ? '#e6d6a4' : '#b7a06a';
    G.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  // the raft
  const Rs = R * g.raft / 2.3, s = boatSprite(BOAT_DEFS.raft, Rs, dirIndex(ta), true);
  const bx = Math.round(TOW.x * R) - ox, by = Math.round(TOW.y * R) - oy + (Math.sin(T * 2.4) > 0.5 ? -1 : 0);
  G.drawImage(s.cv, bx - Math.round(s.ax), by - Math.round(s.ay));
  // the heap: salvage piled on, the newest on top
  const ct = Math.cos(ta), st = Math.sin(ta), pR = R * g.raft * 0.5, lift = R * g.raft * 0.2;
  for (let k = 0; k < g.n; k++) {
    const ring = Math.sqrt((k + 0.5) / g.n), ang = k * 2.39996, u = Math.cos(ang) * ring * 0.36, v = Math.sin(ang) * ring * 0.3;
    const px = bx + Math.round((u * ct - v * st) * g.raft * R), py = by + Math.round((u * st + v * ct) * g.raft * R - lift - (1 - ring) * pR * 0.5);
    const ps = partSprite(TOW_JUNK[k % TOW_JUNK.length], (k * 3 + (TOW.a * 2.5 | 0)) & 7, Math.max(1, pR / 1.6));
    G.drawImage(ps.cv, px + ps.x, py + ps.y);
  }
}

// ---- kayak flotillas -------------------------------------------------------------------------
// Each flotilla is a leader point wandering the sea; its kayaks (ordinary NPCs, kind 'kayak')
// hold loose station around it, and scatter when the tug closes in.
const flotillas = [];
function updateFlotillas(dt) {
  const [vw, vh] = viewUnits(), diag = Math.hypot(vw, vh);
  for (let i = flotillas.length - 1; i >= 0; i--) {
    const F = flotillas[i];
    if (!npcs.some(n => n.flock === F) || Math.hypot(F.x - boat.x, F.y - boat.y) > diag * 2.4 + 80) { flotillas.splice(i, 1); for (const n of npcs) if (n.flock === F) n.flock = null; continue; }
    F.wander -= dt;
    if (F.wander <= 0) { F.wander = 4 + Math.random() * 6; F.ta = F.a + (Math.random() - 0.5) * 1.4; }
    const probe = 14, look = (ang, d) => fieldPoint(F.x + Math.cos(ang) * d, F.y + Math.sin(ang) * d);
    if (look(F.a, probe) > -0.08 || look(F.a, probe * 0.5) > -0.05) F.ta = F.a + (look(F.a - 0.7, probe) < look(F.a + 0.7, probe) ? -1.2 : 1.2);
    F.a += clamp(angDiff(F.ta, F.a), -0.5 * dt, 0.5 * dt);
    F.x += Math.cos(F.a) * F.spd * dt; F.y += Math.sin(F.a) * F.spd * dt;
    F.scatter = Math.max(0, F.scatter - dt * 0.3);
    if (Math.hypot(F.x - boat.x, F.y - boat.y) < boat.cls.len * 2.5 + 10) F.scatter = 1;
  }
  // now and then a new one turns up, out of sight (mostly for the tug)
  if (boat.stage >= 1 && boat.stage <= 2 && flotillas.length < (boat.stage === 1 ? 2 : 1) && Math.random() < dt * (boat.stage === 1 ? 0.06 : 0.02)) spawnFlotilla(diag);
}
function spawnFlotilla(diag) {
  for (let tries = 0; tries < 8; tries++) {
    const a = Math.random() * Math.PI * 2, d = diag * (0.7 + Math.random() * 0.3) + 20, x = boat.x + Math.cos(a) * d, y = boat.y + Math.sin(a) * d;
    if (fieldPoint(x, y) > -0.25) continue;
    const F = { x, y, a: a + Math.PI + (Math.random() - 0.5) * 1.6, ta: 0, spd: 2 + Math.random() * 0.8, wander: 3, scatter: 0 };
    F.ta = F.a;
    const n = 5 + ((Math.random() * 8) | 0), col = (Math.random() * 4) | 0;
    for (let k = 0; k < n; k++) {
      // a loose arrowhead: rows of one, two, three... behind the leader
      const row = Math.floor((Math.sqrt(8 * k + 1) - 1) / 2), pos = k - row * (row + 1) / 2, du = -row * 4.2, dv = (pos - row / 2) * 3.4;
      const K = NPC_KINDS.kayak, n2 = {
        kind: 'kayak', x: x + Math.cos(F.a) * du - Math.sin(F.a) * dv, y: y + Math.sin(F.a) * du + Math.cos(F.a) * dv, a: F.a, ta: F.a,
        len: K.len, beam: K.beam, mass: K.mass, spd: F.spd, def: BOAT_DEFS['kayak' + ((col + (Math.random() < 0.3 ? 1 : 0)) % 4)], wander: 0, wakeAcc: 0,
        flock: F, du: du + (Math.random() - 0.5) * 1.2, dv: dv + (Math.random() - 0.5) * 1.2, ph: Math.random() * 6,
      };
      if (fieldPoint(n2.x, n2.y) < -0.1) npcs.push(n2);
    }
    flotillas.push(F);
    return;
  }
}
// A kayak keeping station in its flotilla (called from updateNPCs instead of wandering).
function flockSteer(n, dt) {
  const F = n.flock, ca = Math.cos(F.a), sa = Math.sin(F.a), k = 1 + F.scatter * 1.8;
  const tx = F.x + (ca * n.du - sa * n.dv) * k, ty = F.y + (sa * n.du + ca * n.dv) * k;
  const dx = tx - n.x, dy = ty - n.y, d = Math.hypot(dx, dy);
  let want = d > 0.8 ? Math.atan2(dy, dx) : F.a, spd = F.spd * clamp(0.7 + d * 0.15, 0.6, 1.6);
  const bx = n.x - boat.x, by = n.y - boat.y, bd = Math.hypot(bx, by);
  if (F.scatter > 0.5 && bd < boat.cls.len * 2.2 + 6) { want = Math.atan2(by, bx) + Math.sin(n.ph + T) * 0.5; spd = F.spd * 1.7; } // paddle for it
  n.ta = want; n.spd = spd;
}
