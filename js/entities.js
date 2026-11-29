'use strict';
// ---------------------------------------------------------------------------
// Moving things, all simulated in world units: the player's boat (whose size
// sets the camera zoom), wandering NPC boats, wake & smoke particles, gulls.
// ---------------------------------------------------------------------------

const keys = {};
const touch = { active: false, x: 0, y: 0 };
let activePiers = [];
let activeObstacles = []; // [x, y, r] circles: moored boats, buoys

// Playable boats. Lengths are in world units (a house is ~7 wide); the camera
// zoom is picked so the boat always appears roughly BOAT_SCREEN_LEN px long.
const BOAT_SCREEN_LEN = 20;
const BOAT_CLASSES = {
  raft: {
    def: 'raft', len: 2.3, beam: 2.1, wearTime: 300, hitDamage: 0.15, maxSpd: 6, accel: 4.2, brake: 8, rev: 1.8, revMax: 1.5, turn0: 1.25, turn1: 0.75, turnRef: 3,
    sternU: 1.2, half: 0.6, smoke: null, radar: null, spray: false,
    probes: [[1.2, -0.6], [1.2, 0.6], [0.9, 0], [0, -1.0], [0, 1.0], [-1.2, -0.6], [-1.2, 0.6], [-0.9, 0]],
  },
  tug: {
    def: 'tug', len: 19.5, beam: 9.6, wearTime: 900, hitDamage: 0.08, maxSpd: 68, accel: 80, brake: 95, rev: 30, revMax: 18, turn0: 1.4, turn1: 0.9, turnRef: 40,
    sternU: 9, half: 3.8, smoke: { u: -6.4, z: 11 }, radar: { u: -0.2, z: 9 }, spray: true,
    probes: [[10.5, 0], [8, -3], [8, 3], [3, -4.8], [3, 4.8], [-5, -4.8], [-5, 4.8], [-9, -3], [-9, 3], [-9, 0]],
  },
};
function zoomFor(cls) { return Math.max(1, Math.round(BOAT_SCREEN_LEN / cls.len)); }

const boat = {
  x: 0, y: 0, vx: 0, vy: 0, a: -Math.PI / 2, wakeAcc: 0, smokeT: 0, bump: 0, cls: BOAT_CLASSES.raft,
  hp: 1,        // durability, 1 = new, 0 = sunk
  hitCd: 0,     // short cooldown so one crash only counts once
  flash: 0,     // health bar flash after a hit
  sinkT: 0,     // > 0 while sinking
};
const SINK_TIME = 2.6;

// The hull as a capsule: a segment along the keel plus a radius.
function hullCapsule(x = boat.x, y = boat.y, a = boat.a) {
  const C = boat.cls, hl = Math.max(0, C.len / 2 - C.beam / 2), ca = Math.cos(a), sa = Math.sin(a);
  return [x - ca * hl, y - sa * hl, x + ca * hl, y + sa * hl, C.beam * 0.48];
}

function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L > 1e-9 ? clamp(((px - ax) * dx + (py - ay) * dy) / L, 0, 1) : 0;
  const ex = ax + dx * t - px, ey = ay + dy * t - py;
  return ex * ex + ey * ey;
}

// Closest points between segments p1-q1 and p2-q2.
function closestSegSeg(p1x, p1y, q1x, q1y, p2x, p2y, q2x, q2y) {
  const d1x = q1x - p1x, d1y = q1y - p1y, d2x = q2x - p2x, d2y = q2y - p2y, rx = p1x - p2x, ry = p1y - p2y;
  const a = d1x * d1x + d1y * d1y, e = d2x * d2x + d2y * d2y, f = d2x * rx + d2y * ry;
  let s = 0, t = 0;
  if (a <= 1e-9 && e <= 1e-9) { s = t = 0; }
  else if (a <= 1e-9) { t = clamp(f / e, 0, 1); }
  else {
    const c = d1x * rx + d1y * ry;
    if (e <= 1e-9) { s = clamp(-c / a, 0, 1); }
    else {
      const b = d1x * d2x + d1y * d2y, den = a * e - b * b;
      s = den !== 0 ? clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); }
      else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  return [p1x + d1x * s, p1y + d1y * s, p2x + d2x * t, p2y + d2y * t];
}

// Static obstacles of an island: moored boats (three circles each) and buoys.
function obstaclesOf(C) {
  if (C.obst) return C.obst;
  const o = [];
  for (const b of C.dyn.boats) {
    const ca = Math.cos(b.a), sa = Math.sin(b.a);
    for (const u of [-3.8, 0, 3.8]) o.push([b.x + ca * u, b.y + sa * u, 2.7]);
  }
  for (const b of C.dyn.buoys) o.push([b.x, b.y - 0.3, 0.6]);
  C.obst = o;
  return o;
}

// ---- durability ---------------------------------------------------------------
function damage(amount) {
  if (boat.sinkT > 0 || amount <= 0) return;
  boat.hp = Math.max(0, boat.hp - amount);
  if (amount > 0.004) boat.flash = 0.16;
  if (boat.hp <= 0) startSinking();
}

// speed (world units/s) lost driving into something
function impact(speed) {
  const C = boat.cls, r = speed / C.maxSpd;
  if (r < 0.06 || boat.hitCd > 0) return;
  boat.hitCd = 0.35;
  damage(C.hitDamage * Math.min(1.5, r));
}

function startSinking() {
  boat.sinkT = 1e-4;
  splash(boat.x, boat.y, 10, boat.cls.len);
}

function respawn() {
  boat.hp = 1; boat.sinkT = 0; boat.flash = 0; boat.hitCd = 0;
  boat.vx = boat.vy = 0;
  parts.length = 0;
  placeBoatAtStart();
  cam.x = boat.x; cam.y = boat.y;
}

function solidAt(x, y) {
  if (fieldPoint(x, y) > -0.004) return true;
  for (const p of activePiers) {
    if (x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h + 0.8) return true;
  }
  return false;
}

function hullHits(x, y, a, pts = boat.cls.probes) {
  const ca = Math.cos(a), sa = Math.sin(a);
  for (const [u, v] of pts) {
    if (solidAt(x + u * ca - v * sa, y + u * sa + v * ca)) return true;
  }
  if (activeObstacles.length) {
    const [ax, ay, bx, by, rb] = hullCapsule(x, y, a);
    for (const [ox, oy, r] of activeObstacles) {
      if (segDist2(ox, oy, ax, ay, bx, by) < (r + rb) * (r + rb)) return true;
    }
  }
  return false;
}

// Nearest open water to (sx, sy) that fits the current hull.
function findWater(sx, sy, minDepth) {
  const step = Math.max(0.5, boat.cls.len * 0.2);
  for (let r = 0; r < 600; r += step) {
    const n = Math.max(8, Math.ceil(r / step) * 2);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const x = sx + Math.cos(a) * r, y = sy + Math.sin(a) * r;
      if (fieldPoint(x, y) < minDepth && !hullHits(x, y, boat.a)) return [x, y];
    }
  }
  return [sx, sy];
}

function placeBoatAtStart() {
  const I = getCell(0, 0).islands[0];
  const C = ensureContent(I);
  activePiers = C.piers.slice();
  activeObstacles = obstaclesOf(C).slice();
  const p = C.piers[0];
  if (p) {
    // moor beside the end of the home town's pier, pointing out to sea
    const px = p.x + p.w / 2, py = p.y + p.h / 2;
    const out = p.w > p.h ? [Math.sign(px - I.cx), 0] : [0, Math.sign(py - I.cy)];
    const ex = out[0] ? (out[0] > 0 ? p.x + p.w : p.x) : px, ey = out[1] ? (out[1] > 0 ? p.y + p.h : p.y) : py;
    boat.a = Math.atan2(out[1], out[0]);
    [boat.x, boat.y] = findWater(ex + out[0] * 2 + out[1] * 3.5, ey + out[1] * 2 + out[0] * 3.5, -0.05);
    return;
  }
  let y = I.cy;
  while (fieldPoint(I.cx, y) > -0.05 && y < I.cy + 400) y += 0.5;
  [boat.x, boat.y] = findWater(I.cx, y + 2, -0.05);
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
  const bx = Math.cos(na), by = Math.sin(na), step = boat.cls.len * 0.03;
  for (const [ux, uy] of [[-bx, -by], [-by, bx], [by, -bx], [bx, by]]) {
    if (!hullHits(boat.x + ux * step, boat.y + uy * step, na)) {
      boat.x += ux * step; boat.y += uy * step; boat.a = na; return;
    }
  }
}

function updateBoat(dt) {
  const C = boat.cls;
  boat.hitCd = Math.max(0, boat.hitCd - dt);
  boat.flash = Math.max(0, boat.flash - dt);
  if (boat.sinkT > 0) {
    // going down: drift to a stop, bubble, then wash up at the home pier
    boat.sinkT += dt;
    boat.vx *= Math.exp(-2 * dt); boat.vy *= Math.exp(-2 * dt);
    boat.x += boat.vx * dt; boat.y += boat.vy * dt;
    if (Math.random() < dt * 14) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * C.len * 0.6;
      addPart(boat.x + Math.cos(a) * r, boat.y + Math.sin(a) * r, 0, 0, 0.5 + Math.random() * 0.6, 'trail');
    }
    if (boat.sinkT > SINK_TIME) respawn();
    return;
  }
  const { turn, throttle } = controls();
  let fx = Math.cos(boat.a), fy = Math.sin(boat.a);
  let fwd = boat.vx * fx + boat.vy * fy, lat = -boat.vx * fy + boat.vy * fx;
  const stuck = hullHits(boat.x, boat.y, boat.a);
  if (turn) {
    const rate = C.turn0 + Math.min(1, Math.abs(fwd) / C.turnRef) * C.turn1; // rad/s, snappier when under way
    rotateBoat(boat.a + turn * rate * dt, stuck);
  }
  if (throttle > 0) fwd += C.accel * throttle * dt;
  else if (throttle < 0) {
    if (fwd > C.maxSpd * 0.015) fwd = Math.max(0, fwd - C.brake * dt); // brake
    else fwd -= C.rev * dt;                                            // stopped: ease astern
  }
  fwd *= Math.exp(-(throttle > 0 ? 0.6 : 0.7) * dt);
  lat *= Math.exp(-5 * dt);
  fwd = clamp(fwd, -C.revMax, C.maxSpd);
  fx = Math.cos(boat.a); fy = Math.sin(boat.a);
  boat.vx = fwd * fx - lat * fy;
  boat.vy = fwd * fy + lat * fx;
  const nx = boat.x + boat.vx * dt, ny = boat.y + boat.vy * dt;
  if (stuck || !hullHits(nx, ny, boat.a)) { boat.x = nx; boat.y = ny; }
  else if (!hullHits(nx, boat.y, boat.a)) { impact(Math.abs(boat.vy)); boat.x = nx; boat.vy *= 0.4; }
  else if (!hullHits(boat.x, ny, boat.a)) { impact(Math.abs(boat.vx)); boat.y = ny; boat.vx *= 0.4; }
  else {
    const hit = Math.hypot(boat.vx, boat.vy);
    impact(hit);
    if (hit > C.maxSpd * 0.2) { boat.bump = 0.25; splash(boat.x + fx * C.len * 0.5, boat.y + fy * C.len * 0.5, 6, C.len); }
    boat.vx *= -0.25; boat.vy *= -0.25;
  }
  boat.bump = Math.max(0, boat.bump - dt);

  const spd = Math.hypot(boat.vx, boat.vy);
  // sailing wears the hull: wearTime seconds at full speed uses it all up
  damage((spd / C.maxSpd) * dt / C.wearTime);
  // wake
  const spacing = C.len * 0.113;
  boat.wakeAcc += spd * dt;
  while (boat.wakeAcc > spacing) {
    boat.wakeAcc -= spacing;
    emitWake(boat.x, boat.y, boat.a, spd, C.sternU, C.half, C.len);
  }
  if (C.spray && spd > C.maxSpd * 0.6 && Math.random() < dt * 14) {
    const s = Math.random() < 0.5 ? -1 : 1, bu = C.len * 0.46, bv = C.len * 0.15;
    const px = boat.x + fx * bu - fy * s * bv, py = boat.y + fy * bu + fx * s * bv;
    const k = C.len * 0.7;
    addPart(px, py, -fy * s * k + boat.vx * 0.3, fx * s * k + boat.vy * 0.3, 0.5, 'spray', C.len * 0.1);
  }
  // funnel smoke
  if (C.smoke) {
    boat.smokeT -= dt;
    if (boat.smokeT <= 0) {
      boat.smokeT = throttle ? 0.16 : 0.42;
      addPart(boat.x + fx * C.smoke.u, boat.y + fy * C.smoke.u, boat.vx * 0.25, boat.vy * 0.25, 1.6 + Math.random() * 0.6, 'smoke', C.smoke.z);
    }
  }
}

// ---- particles (world units) --------------------------------------------------
const parts = [];
function addPart(x, y, vx, vy, life, kind, z) {
  if (parts.length > 900) return;
  parts.push({ x, y, vx, vy, life, max: life, kind, z: z || 0 });
}

function emitWake(x, y, a, spd, sternU, half, len) {
  const fx = Math.cos(a), fy = Math.sin(a);
  const sx = x - fx * sternU, sy = y - fy * sternU;
  const side = Math.min(len * 1.13, spd * 0.36), back = len * 0.1;
  for (const s of [-1, 1]) {
    const px = sx - fy * s * half, py = sy + fx * s * half;
    addPart(px, py, -fy * s * side - fx * back, fx * s * side - fy * back, 1.1 + Math.random() * 0.4, 'wake');
  }
  if (Math.random() < 0.8) {
    const j = len * 0.05;
    addPart(sx + (Math.random() - 0.5) * j, sy + (Math.random() - 0.5) * j, -fx * len * 0.15, -fy * len * 0.15, 0.9 + Math.random() * 0.4, 'trail');
  }
}

function splash(x, y, n, len) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = len * (0.4 + Math.random() * 0.7);
    addPart(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.4 + Math.random() * 0.4, 'spray', len * 0.1);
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
      p.vx *= Math.exp(-dt * 3); p.vy *= Math.exp(-dt * 3);
    } else {
      p.vx *= Math.exp(-dt * 1.5); p.vy *= Math.exp(-dt * 1.5);
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0 || (p.kind !== 'smoke' && terrainAt(p.x, p.y) > T_SURF)) { parts[i] = parts[parts.length - 1]; parts.pop(); }
  }
}

function drawWater(ox, oy, R) {
  for (const p of parts) {
    if (p.kind !== 'wake' && p.kind !== 'trail') continue;
    const t = p.life / p.max;
    const x = Math.round(p.x * R) - ox, y = Math.round(p.y * R) - oy;
    if (p.kind === 'trail') {
      G.fillStyle = t > 0.6 ? 'rgba(242,253,255,0.85)' : t > 0.3 ? 'rgba(242,253,255,0.5)' : 'rgba(242,253,255,0.25)';
      G.fillRect(x, y, 1, 1);
    } else {
      G.fillStyle = t > 0.65 ? '#f2fdff' : t > 0.35 ? 'rgba(242,253,255,0.6)' : 'rgba(220,245,255,0.3)';
      G.fillRect(x, y, 1, 1);
      if (t > 0.75) G.fillRect(x + 1, y, 1, 1);
    }
  }
}

function drawAir(ox, oy, R) {
  for (const p of parts) {
    if (p.kind === 'smoke') {
      const t = p.life / p.max;
      const r = Math.max(0, Math.round((t > 0.55 ? 0.9 : t > 0.25 ? 0.7 : 0.45) * R));
      G.globalAlpha = t > 0.55 ? 1 : t > 0.25 ? 0.75 : 0.4;
      G.drawImage(puffSprite(r), Math.round(p.x * R) - ox - r, Math.round((p.y - p.z) * R) - oy - r);
      G.globalAlpha = 1;
    } else if (p.kind === 'spray') {
      G.fillStyle = '#f2fdff';
      G.fillRect(Math.round(p.x * R) - ox, Math.round((p.y - p.z) * R) - oy, 1, 1);
    }
  }
}

// ---- boats rendering -------------------------------------------------------
function drawBoatDef(def, x, y, a, ox, oy, R, bob) {
  const s = boatSprite(def, R, dirIndex(a));
  G.drawImage(s.cv, Math.round(x * R - s.ax) - ox, Math.round(y * R - s.ay) - oy + bob);
}

function drawPlayer(ox, oy, R) {
  const C = boat.cls;
  if (boat.sinkT > 0) {
    // settle lower and fade out as the water closes over
    const k = Math.min(1, boat.sinkT / (SINK_TIME * 0.8));
    G.globalAlpha = 1 - k;
    drawBoatDef(BOAT_DEFS[C.def], boat.x, boat.y, boat.a + Math.sin(boat.sinkT * 3) * 0.15 * k, ox, oy, R, Math.round(k * C.len * 0.25 * R));
    G.globalAlpha = 1;
    return;
  }
  const bob = (Math.sin(T * 2.6) > 0.55 ? -1 : 0) + (boat.bump > 0 ? 1 : 0);
  drawBoatDef(BOAT_DEFS[C.def], boat.x, boat.y, boat.a, ox, oy, R, bob);
  if (C.radar) {
    // spinning radar bar on the wheelhouse roof
    const ca = Math.cos(boat.a), sa = Math.sin(boat.a);
    const rx = Math.round((boat.x + ca * C.radar.u) * R) - ox, ry = Math.round((boat.y + sa * C.radar.u - C.radar.z) * R) - oy + bob;
    const ra = T * 5, L = 1.6 * R;
    const dx = Math.round(Math.cos(ra) * L), dy = Math.round(Math.sin(ra) * L * 0.5);
    G.fillStyle = PAL.outline;
    G.fillRect(rx, ry, 1, 2);
    G.fillStyle = '#f7f2e8';
    G.fillRect(rx - dx, ry - dy - 1, 1, 1);
    G.fillRect(rx + dx, ry + dy - 1, 1, 1);
    G.fillStyle = '#e0473f';
    G.fillRect(rx, ry - 1, 1, 1);
  }
}

// ---- NPC boats --------------------------------------------------------------
const npcs = [];
const NPC_LEN = 12, NPC_BEAM = 2.7;

function viewUnits() { return [VW / ZOOM, VH / ZOOM]; }

function spawnNPC() {
  const [vw, vh] = viewUnits(), diag = Math.hypot(vw, vh);
  for (let tries = 0; tries < 6; tries++) {
    const a = Math.random() * Math.PI * 2, d = diag * (0.65 + Math.random() * 0.45) + NPC_LEN;
    const x = boat.x + Math.cos(a) * d, y = boat.y + Math.sin(a) * d;
    if (Math.abs(x - cam.x) < vw / 2 + NPC_LEN && Math.abs(y - cam.y) < vh / 2 + NPC_LEN) continue;
    if (fieldPoint(x, y) > -0.25) continue;
    const sail = Math.random() < 0.6;
    const n = {
      x, y, a: Math.random() * Math.PI * 2, ta: 0, spd: sail ? 5 + Math.random() * 3 : 8 + Math.random() * 4,
      def: BOAT_DEFS[(sail ? 'sail' : 'motor') + ((Math.random() * 3) | 0)], sail, wander: 0, wakeAcc: 0,
    };
    n.ta = n.a;
    npcs.push(n);
    return;
  }
}

function updateNPCs(dt) {
  const [vw, vh] = viewUnits(), diag = Math.hypot(vw, vh);
  for (let i = npcs.length - 1; i >= 0; i--) {
    const n = npcs[i];
    if (Math.hypot(n.x - boat.x, n.y - boat.y) > diag * 2.2 + 60) npcs.splice(i, 1);
  }
  if (npcs.length < (ZOOM > 2 ? 4 : 6) && Math.random() < dt * 1.2) spawnNPC();
  for (const n of npcs) {
    n.wander -= dt;
    if (n.wander <= 0) { n.wander = 3 + Math.random() * 6; n.ta = n.a + (Math.random() - 0.5) * 1.8; }
    const look = (ang, d) => fieldPoint(n.x + Math.cos(ang) * d, n.y + Math.sin(ang) * d);
    if (look(n.a, 24) > -0.08 || look(n.a, 12) > -0.05) {
      const l = look(n.a - 0.7, 22), r = look(n.a + 0.7, 22);
      n.ta = n.a + (l < r ? -1.2 : 1.2);
    }
    n.a += clamp(angDiff(n.ta, n.a), -0.7 * dt, 0.7 * dt);
    const fx = Math.cos(n.a), fy = Math.sin(n.a);
    const nx = n.x + fx * n.spd * dt, ny = n.y + fy * n.spd * dt;
    if (fieldPoint(nx + fx * 6, ny + fy * 6) < -0.02) { n.x = nx; n.y = ny; }
    else n.ta = n.a + Math.PI * 0.6;
    if (boat.sinkT <= 0) collideNPC(n);
    n.wakeAcc += n.spd * dt;
    while (n.wakeAcc > 1.4) { n.wakeAcc -= 1.4; emitWake(n.x, n.y, n.a, n.spd * 1.6, n.sail ? 5 : 5.5, 2.2, NPC_LEN); }
  }
}

// Hull-to-hull contact with an NPC boat: separate, bounce, and count the hit.
function collideNPC(n) {
  const [ax, ay, bx, by, rb] = hullCapsule();
  const ca = Math.cos(n.a), sa = Math.sin(n.a);
  const [px, py, qx, qy] = closestSegSeg(ax, ay, bx, by, n.x - ca * 3, n.y - sa * 3, n.x + ca * 4, n.y + sa * 4);
  let dx = px - qx, dy = py - qy, d = Math.hypot(dx, dy);
  const minD = rb + NPC_BEAM;
  if (d >= minD) return;
  if (d < 1e-6) { dx = boat.x - n.x; dy = boat.y - n.y; d = Math.hypot(dx, dy) || 1; }
  const nx = dx / d, ny = dy / d, pen = minD - d;
  const closing = (boat.vx - ca * n.spd) * nx + (boat.vy - sa * n.spd) * ny;
  if (closing < 0) {
    impact(-closing);
    boat.vx -= 1.3 * closing * nx; boat.vy -= 1.3 * closing * ny;
  }
  const sx = boat.x + nx * pen, sy = boat.y + ny * pen;
  if (!hullHits(sx, sy, boat.a)) { boat.x = sx; boat.y = sy; }
  else { n.x -= nx * pen; n.y -= ny * pen; }
  n.ta = Math.atan2(-ny, -nx);
  n.wander = 3;
}

function drawNPC(n, ox, oy, R) {
  const bob = Math.sin(T * 2.3 + n.x * 0.1) > 0.6 ? -1 : 0;
  drawBoatDef(n.def, n.x, n.y, n.a, ox, oy, R, bob);
}

// ---- gulls (positions in world units, behaviour scaled to the view) -----------
const gulls = [];
function updateGulls(dt) {
  const [vw, vh] = viewUnits(), s = Math.hypot(vw, vh);
  while (gulls.length < 5) {
    const a = Math.random() * Math.PI * 2, d = s * (0.25 + Math.random() * 0.4);
    gulls.push({ x: cam.x + Math.cos(a) * d, y: cam.y + Math.sin(a) * d, z: 0.08 + Math.random() * 0.07,
      a: Math.random() * 7, w: (Math.random() - 0.5) * 1.6, spd: 0.04 + Math.random() * 0.025, ph: Math.random() * 10, glide: 0 });
  }
  for (const g of gulls) {
    g.ph += dt;
    const dx = cam.x - g.x, dy = cam.y - g.y, d = Math.hypot(dx, dy);
    let w = g.w + Math.sin(g.ph * 0.6) * 0.6;
    if (d > s * 0.5) w += angDiff(Math.atan2(dy, dx), g.a) * 1.5;
    if (d > s * 3) { g.x = cam.x - dx * 0.1; g.y = cam.y - dy * 0.1; }
    g.a += w * dt;
    g.x += Math.cos(g.a) * g.spd * s * dt;
    g.y += Math.sin(g.a) * g.spd * s * dt;
    g.glide -= dt;
    if (g.glide < -2.5 - Math.random() * 3) g.glide = 1 + Math.random() * 2;
  }
}
function drawGullShadows(ox, oy, R) {
  G.fillStyle = 'rgba(12,22,70,0.2)';
  const w = Math.max(3, Math.round(R * 0.6));
  for (const g of gulls) G.fillRect(Math.round(g.x * R) - ox - (w >> 1), Math.round(g.y * R) - oy, w, Math.max(1, w >> 2));
}
function drawGulls(ox, oy, R) {
  const span = clamp(Math.round(R * 1.4), 7, 15);
  const fr = gullSprites(span);
  for (const g of gulls) {
    const f = g.glide > 0 ? 1 : [0, 1, 2, 1][Math.floor(g.ph * 9) % 4];
    const s = fr[f];
    G.drawImage(s.cv, Math.round(g.x * R) - ox + s.x - (span >> 1), Math.round(g.y * R - g.z * GH) - oy + s.y);
  }
}
