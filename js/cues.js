'use strict';
// ---------------------------------------------------------------------------
// Progress you can see in the world (no UI): each form shows how far it has
// grown toward its next evolution.
//   tug       is dressed overall: signal flags hoisted one by one on a line from
//             its bow up to the masthead and down to its stern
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
  if (d === 'tug') updateDress(dt); else DRESS.n = -1;
}

// ---- the tug, dressed overall ---------------------------------------------------------------
// As a ship is for a launch or a festival: signal flags on a line from the jackstaff at the bow
// up to the masthead and down to the ensign staff at the stern (the mast and the staffs are in
// the tug's sprite: TUG_RIG in sprites.js), hoisted a flag at a time as it grows. Half of them
// go up to the masthead, so it's reached at 50%, and the 4th, 8th and 12th are flying at the
// level-ups. The bare line is rigged from the start, so the flags still to come show as rope.
// Drawn each frame over the sprite, like the radar, so the flags stream aft and flutter; the
// funnel hides the line where it passes behind it.
const FLAG_N = 16, FLAG_HALF = 0.55;
// the dressing order's first sixteen (A B U J K E G H I V F L D M P O), each reduced to the
// colour on the line (its hoist) and the colour that flies off it
const FLAG_INK = { r: '#e0473f', y: '#ffd86a', b: '#4a86e0', w: '#f7f2e8', k: '#2a2340' };
const FLAGS = ['wb', 'rr', 'rw', 'bw', 'yb', 'br', 'by', 'wr', 'yk', 'wr', 'rw', 'ky', 'yb', 'bw', 'wb', 'ry'];
const DRESS = { n: -1, pop: 0, path: null };
function updateDress(dt) {
  const n = Math.round(growthProgress() * FLAG_N);
  if (DRESS.n >= 0 && n > DRESS.n) DRESS.pop = 1.2; // (a new one goes up: it flaps hard for a moment)
  DRESS.n = n;
  DRESS.pop = Math.max(0, DRESS.pop - dt);
}
// The line in the tug's own units, sampled finely: [u, z, arc, inside the funnel] per point, each leg sagging a
// little, and where each flag hangs on it. A leg's flags are spaced along the part of it that
// isn't inside the funnel.
function dressPath() {
  if (DRESS.path) return DRESS.path;
  const { jack, mast, ensign, funnel } = TUG_RIG, pts = [], flags = [];
  const inside = (u, z) => (u - funnel.u) ** 2 < funnel.r2 && z - 1.2 < funnel.top;
  let arc = 0;
  for (const [u0, z0, u1, z1] of [[jack.u, jack.z1, mast.u, mast.z1], [mast.u, mast.z1, ensign.u, ensign.z1]]) {
    const L = Math.hypot(u1 - u0, z1 - z0), m = Math.ceil(L / 0.1), sag = L * 0.05, leg = [];
    for (let i = 0; i <= m; i++) {
      const t = i / m, u = u0 + (u1 - u0) * t, z = z0 + (z1 - z0) * t - sag * 4 * t * (1 - t);
      if (i) { const q = leg[leg.length - 1]; arc += Math.hypot(u - q[0], z - q[1]); }
      leg.push([u, z, arc, inside(u, z)]);
    }
    let vis = 0;
    for (let i = 1; i < leg.length; i++) if (!leg[i][3]) vis += leg[i][2] - leg[i - 1][2];
    for (let j = 0, i = 0, acc = 0; j < FLAG_N / 2; j++) {
      const want = (j + 0.5) / (FLAG_N / 2) * vis;
      while (i < leg.length - 1 && acc < want) { i++; if (!leg[i][3]) acc += leg[i][2] - leg[i - 1][2]; }
      flags.push(leg[i]);
    }
    pts.push(...leg);
  }
  return (DRESS.path = { pts, flags });
}
// Is a point of the rig (tug units, v = 0) behind the funnel from where we look? Follow the line
// of sight up toward the viewer, (sa, ca, 1) per unit of height, until it clears the funnel's top.
function behindFunnel(u, z, ca, sa) {
  const F = TUG_RIG.funnel, tmax = F.top - z;
  if (tmax <= 0) return false;
  const pu = u - F.u, b = pu * sa, D = b * b - (pu * pu - F.r2);
  if (D <= 0) return false;
  const sq = Math.sqrt(D);
  return -b + sq > 0 && -b - sq < tmax;
}
function drawDress(ox, oy, R, bob) {
  const P = dressPath(), Rs = playerSpriteScale(R), k = dirIndex(boat.a), s = boatSprite(BOAT_DEFS.tug, Rs, k, true);
  const a = (k / BOAT_DIRS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
  // (placed exactly as the sprite's own pixels are, so the line meets the masthead)
  const bx = Math.round(boat.x * R) - ox - Math.round(s.ax), by = Math.round(boat.y * R) - oy + bob - Math.round(s.ay);
  const px = u => bx + Math.floor(s.ax + u * ca * Rs), py = (u, z) => by + Math.floor(s.ay + (u * sa - z) * Rs);
  // the line: a flag's hoist where one is flying, rope where the rest will go
  let lx = NaN, ly = NaN, f = 0;
  for (const [u, z, arc] of P.pts) {
    const x = px(u), y = py(u, z);
    if (x === lx && y === ly) continue;
    lx = x; ly = y;
    while (f < FLAG_N - 1 && arc > P.flags[f][2] + FLAG_HALF) f++;
    if (behindFunnel(u, z, ca, sa)) continue;
    const on = f < DRESS.n && Math.abs(arc - P.flags[f][2]) <= FLAG_HALF;
    G.fillStyle = on ? FLAG_INK[FLAGS[f][0]] : (x + y) % 3 ? '#e6d6a4' : '#b7a06a';
    G.fillRect(x, y, 1, 1);
  }
  // the flies: streaming aft under way and flapping, hanging slack when you're still
  const C = boat.cls, way = clamp(Math.hypot(boat.vx, boat.vy) / C.maxSpd, 0, 1), n = Math.max(2, Math.round(Rs * 1.6));
  for (let i = 0; i < Math.min(DRESS.n, FLAG_N); i++) {
    const [u, z] = P.flags[i], hard = i === DRESS.n - 1 && DRESS.pop > 0;
    if (!behindFunnel(u, z, ca, sa)) { G.fillStyle = FLAG_INK[FLAGS[i][0]]; G.fillRect(px(u), py(u, z), 1, 1); } // (its hoist, for sure)
    const flap = Math.sin(T * (hard ? 22 : 5 + way * 9) + i * 2.3) > (hard ? 0 : 0.35);
    const du = -(0.25 + 0.75 * Math.max(way, hard ? 1 : 0)), dz = flap ? 0.1 : -(1.1 - 0.6 * way);
    const sx = du * ca, sy = du * sa - dz, m = Math.max(Math.abs(sx), Math.abs(sy)) || 1;
    const stx = Math.round(sx / m), sty = Math.round(sy / m);
    G.fillStyle = FLAG_INK[FLAGS[i][1]];
    for (let j = 1; j <= n; j++) {
      if (behindFunnel(u + du * j / Rs, z + dz * j / Rs, ca, sa)) break;
      G.fillRect(px(u) + stx * j, py(u, z) + sty * j, 1, 1);
    }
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
