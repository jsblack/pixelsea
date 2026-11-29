'use strict';
// ---------------------------------------------------------------------------
// Moving things: the player's tugboat, wandering NPC boats, wake & smoke
// particles, seagulls.
// ---------------------------------------------------------------------------

const keys = {};
const touch = { active: false, x: 0, y: 0 };
let activePiers = [];

const boat = { x: 0, y: 0, vx: 0, vy: 0, a: -Math.PI / 2, wakeAcc: 0, smokeT: 0, bump: 0 };

const HULL_PTS = [[10.5, 0], [8, -3], [8, 3], [3, -4.8], [3, 4.8], [-5, -4.8], [-5, 4.8], [-9, -3], [-9, 3], [-9, 0]];

function solidAt(x, y) {
  if (fieldPoint(x, y) > -0.004) return true;
  for (const p of activePiers) {
    if (x >= p.x - 0.5 && x < p.x + p.w + 0.5 && y >= p.y - 0.5 && y < p.y + p.h + 1.5) return true;
  }
  return false;
}

function hullHits(x, y, a, pts = HULL_PTS) {
  const ca = Math.cos(a), sa = Math.sin(a);
  for (const [u, v] of pts) {
    if (solidAt(x + u * ca - v * sa, y + u * sa + v * ca)) return true;
  }
  return false;
}

function placeBoatAtStart() {
  const I = getCell(0, 0).islands[0];
  const sx = I.cx, sy = I.cy + I.Rmax + 28;
  for (let r = 0; r < 400; r += 4) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const x = sx + Math.cos(a) * r, y = sy + Math.sin(a) * r;
      if (fieldPoint(x, y) < -0.22 && !hullHits(x, y, boat.a)) { boat.x = x; boat.y = y; return; }
    }
  }
  boat.x = sx; boat.y = sy;
}

// W/S = throttle/brake, A/D = rudder. Holding the pointer steers toward it.
function controls() {
  let turn = 0, throttle = 0;
  if (keys.KeyA || keys.ArrowLeft) turn -= 1;
  if (keys.KeyD || keys.ArrowRight) turn += 1;
  if (keys.KeyW || keys.ArrowUp) throttle += 1;
  if (keys.KeyS || keys.ArrowDown) throttle -= 1;
  if (!turn && !throttle && touch.active) {
    const dx = touch.x - innerWidth / 2, dy = touch.y - innerHeight / 2;
    if (Math.hypot(dx, dy) > 12) {
      const da = angDiff(Math.atan2(dy, dx), boat.a);
      turn = clamp(da * 3, -1, 1);
      throttle = Math.cos(da) > 0 ? 1 : 0;
    }
  }
  return { turn, throttle };
}

// Rotate the hull, shuffling it slightly away from the coast if the swing
// would clip land, so the boat can always turn its way out.
function rotateBoat(na, stuck) {
  if (stuck || !hullHits(boat.x, boat.y, na)) { boat.a = na; return; }
  const bx = Math.cos(na), by = Math.sin(na), step = 0.6;
  for (const [ux, uy] of [[-bx, -by], [-by, bx], [by, -bx], [bx, by]]) {
    if (!hullHits(boat.x + ux * step, boat.y + uy * step, na)) {
      boat.x += ux * step; boat.y += uy * step; boat.a = na; return;
    }
  }
}

function updateBoat(dt) {
  const { turn, throttle } = controls();
  let fx = Math.cos(boat.a), fy = Math.sin(boat.a);
  let fwd = boat.vx * fx + boat.vy * fy, lat = -boat.vx * fy + boat.vy * fx;
  const stuck = hullHits(boat.x, boat.y, boat.a);
  if (turn) {
    const rate = 1.4 + Math.min(1, Math.abs(fwd) / 40) * 0.9; // rad/s, snappier when under way
    rotateBoat(boat.a + turn * rate * dt, stuck);
  }
  if (throttle > 0) fwd += 80 * throttle * dt;
  else if (throttle < 0) {
    if (fwd > 1) fwd = Math.max(0, fwd - 95 * dt); // brake
    else fwd -= 30 * dt;                            // stopped: ease astern
  }
  fwd *= Math.exp(-(throttle > 0 ? 0.6 : 0.7) * dt);
  lat *= Math.exp(-5 * dt);
  fwd = clamp(fwd, -18, 68);
  fx = Math.cos(boat.a); fy = Math.sin(boat.a);
  boat.vx = fwd * fx - lat * fy;
  boat.vy = fwd * fy + lat * fx;
  const nx = boat.x + boat.vx * dt, ny = boat.y + boat.vy * dt;
  if (stuck || !hullHits(nx, ny, boat.a)) { boat.x = nx; boat.y = ny; }
  else if (!hullHits(nx, boat.y, boat.a)) { boat.x = nx; boat.vy *= 0.4; }
  else if (!hullHits(boat.x, ny, boat.a)) { boat.y = ny; boat.vx *= 0.4; }
  else {
    if (Math.hypot(boat.vx, boat.vy) > 14) { boat.bump = 0.25; splash(boat.x + fx * 10, boat.y + fy * 10, 6); }
    boat.vx *= -0.25; boat.vy *= -0.25;
  }
  boat.bump = Math.max(0, boat.bump - dt);

  const spd = Math.hypot(boat.vx, boat.vy);
  // wake
  boat.wakeAcc += spd * dt;
  while (boat.wakeAcc > 2.2) {
    boat.wakeAcc -= 2.2;
    emitWake(boat.x, boat.y, boat.a, spd, 9, 3.8);
  }
  if (spd > 40 && Math.random() < dt * 14) {
    const s = Math.random() < 0.5 ? -1 : 1;
    const px = boat.x + fx * 9 - fy * s * 3, py = boat.y + fy * 9 + fx * s * 3;
    addPart(px, py, -fy * s * 14 + boat.vx * 0.3, fx * s * 14 + boat.vy * 0.3, 0.5, 'spray', 2);
  }
  // funnel smoke
  boat.smokeT -= dt;
  if (boat.smokeT <= 0) {
    boat.smokeT = throttle ? 0.16 : 0.42;
    const px = boat.x - fx * 6.4, py = boat.y - fy * 6.4;
    addPart(px, py, boat.vx * 0.25, boat.vy * 0.25, 1.6 + Math.random() * 0.6, 'smoke', 11);
  }
}

// ---- particles -------------------------------------------------------------
const parts = [];
function addPart(x, y, vx, vy, life, kind, z) {
  if (parts.length > 900) return;
  parts.push({ x, y, vx, vy, life, max: life, kind, z: z || 0 });
}

function emitWake(x, y, a, spd, sternU, half) {
  const fx = Math.cos(a), fy = Math.sin(a);
  const sx = x - fx * sternU, sy = y - fy * sternU;
  const side = Math.min(22, spd * 0.36);
  for (const s of [-1, 1]) {
    const px = sx - fy * s * half, py = sy + fx * s * half;
    addPart(px, py, -fy * s * side - fx * 2, fx * s * side - fy * 2, 1.1 + Math.random() * 0.4, 'wake');
  }
  if (Math.random() < 0.8) addPart(sx + (Math.random() - 0.5), sy + (Math.random() - 0.5), -fx * 3, -fy * 3, 0.9 + Math.random() * 0.4, 'trail');
}

function splash(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 8 + Math.random() * 14;
    addPart(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.4 + Math.random() * 0.4, 'spray', 2);
  }
}

function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.kind === 'smoke') {
      p.z += dt * 9;
      p.vx += (WIND * 1.2 - p.vx) * dt * 0.8;
      p.vy *= Math.exp(-dt * 1.5);
    } else if (p.kind === 'spray') {
      p.z = Math.max(0, p.z + dt * (6 - (p.max - p.life) * 30));
      p.vx *= Math.exp(-dt * 3); p.vy *= Math.exp(-dt * 3);
    } else {
      p.vx *= Math.exp(-dt * 1.5); p.vy *= Math.exp(-dt * 1.5);
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0 || (p.kind !== 'smoke' && terrainAt(p.x, p.y) > T_SURF)) { parts[i] = parts[parts.length - 1]; parts.pop(); }
  }
}

function drawWater(ctx, ox, oy) {
  for (const p of parts) {
    if (p.kind !== 'wake' && p.kind !== 'trail') continue;
    const t = p.life / p.max;
    const x = Math.round(p.x) - ox, y = Math.round(p.y) - oy;
    if (p.kind === 'trail') {
      ctx.fillStyle = t > 0.6 ? 'rgba(242,253,255,0.85)' : t > 0.3 ? 'rgba(242,253,255,0.5)' : 'rgba(242,253,255,0.25)';
      ctx.fillRect(x, y, 1, 1);
    } else {
      ctx.fillStyle = t > 0.65 ? '#f2fdff' : t > 0.35 ? 'rgba(242,253,255,0.6)' : 'rgba(220,245,255,0.3)';
      ctx.fillRect(x, y, 1, 1);
      if (t > 0.75) ctx.fillRect(x + 1, y, 1, 1);
    }
  }
}

function drawAir(ctx, ox, oy) {
  for (const p of parts) {
    if (p.kind === 'smoke') {
      const t = p.life / p.max;
      const x = Math.round(p.x) - ox, y = Math.round(p.y - p.z) - oy;
      if (t > 0.55) { ctx.fillStyle = '#f4f1ee'; ctx.fillRect(x, y, 2, 2); ctx.fillStyle = '#c9c4d2'; ctx.fillRect(x + 1, y + 1, 1, 1); }
      else if (t > 0.25) { ctx.fillStyle = 'rgba(236,233,240,0.75)'; ctx.fillRect(x, y, 2, 1); }
      else { ctx.fillStyle = 'rgba(236,233,240,0.4)'; ctx.fillRect(x, y, 1, 1); }
    } else if (p.kind === 'spray') {
      ctx.fillStyle = '#f2fdff';
      ctx.fillRect(Math.round(p.x) - ox, Math.round(p.y - p.z) - oy, 1, 1);
    }
  }
}

// ---- boats rendering -------------------------------------------------------
function drawBoatSprite(ctx, sprites, anchor, x, y, a, ox, oy, bob) {
  const spr = sprites[dirIndex(a)];
  const bx = Math.round(x) - anchor[0] - ox, by = Math.round(y) - anchor[1] - oy + bob;
  // soft water shadow
  ctx.fillStyle = 'rgba(12,22,70,0.22)';
  const ca = Math.cos(a), sa = Math.sin(a);
  const L = spr.width > 30 ? 5 : 3;
  for (let t = -L; t <= L; t += 2) ctx.fillRect(Math.round(x + ca * t) - ox - 2, Math.round(y + sa * t) - oy + 2, 5, 2);
  ctx.drawImage(spr, bx, by);
  return [bx, by, spr.width, spr.height];
}

function drawPlayer(ctx, ox, oy) {
  const bob = (Math.sin(T * 2.6) > 0.55 ? -1 : 0) + (boat.bump > 0 ? 1 : 0);
  const r = drawBoatSprite(ctx, SPR.tug, SPR.tugAnchor, boat.x, boat.y, boat.a, ox, oy, bob);
  // spinning radar bar on the cabin roof
  const ca = Math.cos(boat.a), sa = Math.sin(boat.a);
  const rx = Math.round(boat.x - ca * 0.2) - ox, ry = Math.round(boat.y - sa * 0.2 - 9) - oy + bob;
  const ra = T * 5;
  const dx = Math.round(Math.cos(ra) * 1.6), dy = Math.round(Math.sin(ra) * 0.8);
  ctx.fillStyle = PAL.outline;
  ctx.fillRect(rx, ry, 1, 2);
  ctx.fillStyle = '#f7f2e8';
  ctx.fillRect(rx - dx, ry - dy - 1, 1, 1);
  ctx.fillRect(rx + dx, ry + dy - 1, 1, 1);
  ctx.fillStyle = '#e0473f';
  ctx.fillRect(rx, ry - 1, 1, 1);
  return r;
}

// ---- NPC boats --------------------------------------------------------------
const npcs = [];

function spawnNPC(ox, oy) {
  for (let tries = 0; tries < 6; tries++) {
    const a = Math.random() * Math.PI * 2, d = 300 + Math.random() * 220;
    const x = boat.x + Math.cos(a) * d, y = boat.y + Math.sin(a) * d;
    if (x > ox - 30 && x < ox + VW + 30 && y > oy - 40 && y < oy + VH + 30) continue;
    if (fieldPoint(x, y) > -0.25) continue;
    const sail = Math.random() < 0.6;
    npcs.push({
      x, y, a: Math.random() * Math.PI * 2, ta: 0, spd: sail ? 14 + Math.random() * 10 : 18 + Math.random() * 12,
      sail, v: (Math.random() * 3) | 0, wander: 0, wakeAcc: 0,
    });
    const n = npcs[npcs.length - 1];
    n.ta = n.a;
    return;
  }
}

function updateNPCs(dt, ox, oy) {
  for (let i = npcs.length - 1; i >= 0; i--) {
    const n = npcs[i];
    if (Math.hypot(n.x - boat.x, n.y - boat.y) > 760) { npcs.splice(i, 1); }
  }
  if (npcs.length < 6 && Math.random() < dt * 1.5) spawnNPC(ox, oy);
  for (const n of npcs) {
    n.wander -= dt;
    if (n.wander <= 0) { n.wander = 3 + Math.random() * 6; n.ta = n.a + (Math.random() - 0.5) * 1.8; }
    const look = (ang, d) => fieldPoint(n.x + Math.cos(ang) * d, n.y + Math.sin(ang) * d);
    if (look(n.a, 24) > -0.08 || look(n.a, 12) > -0.05) {
      const l = look(n.a - 0.7, 22), r = look(n.a + 0.7, 22);
      n.ta = n.a + (l < r ? -1.2 : 1.2);
    }
    n.a += clamp(angDiff(n.ta, n.a), -1.1 * dt, 1.1 * dt);
    const fx = Math.cos(n.a), fy = Math.sin(n.a);
    const nx = n.x + fx * n.spd * dt, ny = n.y + fy * n.spd * dt;
    if (fieldPoint(nx + fx * 6, ny + fy * 6) < -0.02) { n.x = nx; n.y = ny; }
    else n.ta = n.a + Math.PI * 0.6;
    // gentle push from the player
    const dx = n.x - boat.x, dy = n.y - boat.y, d = Math.hypot(dx, dy);
    if (d < 11 && d > 0.01) {
      const p = (11 - d) * 0.5;
      if (fieldPoint(n.x + dx / d * p, n.y + dy / d * p) < -0.02) { n.x += dx / d * p; n.y += dy / d * p; }
      boat.vx -= dx / d * p * 2; boat.vy -= dy / d * p * 2;
    }
    n.wakeAcc += n.spd * dt;
    while (n.wakeAcc > 3) { n.wakeAcc -= 3; emitWake(n.x, n.y, n.a, n.spd, n.sail ? 5 : 5.5, 2.2); }
  }
}

function drawNPC(ctx, n, ox, oy) {
  const bob = Math.sin(T * 2.3 + n.x * 0.1) > 0.6 ? -1 : 0;
  if (n.sail) return drawBoatSprite(ctx, SPR.sail[n.v], SPR.sailAnchor, n.x, n.y, n.a, ox, oy, bob);
  return drawBoatSprite(ctx, SPR.motor[n.v], SPR.motorAnchor, n.x, n.y, n.a, ox, oy, bob);
}

// ---- gulls --------------------------------------------------------------------
const gulls = [];
function updateGulls(dt) {
  while (gulls.length < 5) {
    const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 200;
    gulls.push({ x: cam.x + Math.cos(a) * d, y: cam.y + Math.sin(a) * d, z: 20 + Math.random() * 16,
      a: Math.random() * 7, w: (Math.random() - 0.5) * 1.6, spd: 20 + Math.random() * 12, ph: Math.random() * 10, glide: 0 });
  }
  for (const g of gulls) {
    g.ph += dt;
    const dx = cam.x - g.x, dy = cam.y - g.y, d = Math.hypot(dx, dy);
    let w = g.w + Math.sin(g.ph * 0.6) * 0.6;
    if (d > 240) w += angDiff(Math.atan2(dy, dx), g.a) * 1.5;
    g.a += w * dt;
    g.x += Math.cos(g.a) * g.spd * dt;
    g.y += Math.sin(g.a) * g.spd * dt;
    g.glide -= dt;
    if (g.glide < -2.5 - Math.random() * 3) g.glide = 1 + Math.random() * 2;
  }
}
function drawGullShadows(ctx, ox, oy) {
  ctx.fillStyle = 'rgba(12,22,70,0.2)';
  for (const g of gulls) ctx.fillRect(Math.round(g.x) - ox - 1, Math.round(g.y) - oy, 3, 1);
}
function drawGulls(ctx, ox, oy) {
  for (const g of gulls) {
    const f = g.glide > 0 ? 1 : [0, 1, 2, 1][Math.floor(g.ph * 9) % 4];
    ctx.drawImage(SPR.gull[f], Math.round(g.x) - ox - 3, Math.round(g.y - g.z) - oy - 1);
  }
}
