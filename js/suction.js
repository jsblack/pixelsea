'use strict';
// ---------------------------------------------------------------------------
// The sky ship's suction. Whatever it eats is ripped up and spirals up into
// it: earth, trees, roofs and walls from the land, spray from the sea. Dust
// bursts where the ground tears, and rings on the water are drawn in toward
// it. Debris is kept relative to the ship (it flies at hundreds of units a
// second), so the vortex stays centred on it.
// ---------------------------------------------------------------------------

const suck = [];   // debris on its way up: { dx, dy (start, relative to the ship), col, size, t, dur, sw }
const dusts = [];  // dust bursts on the ground: { x, y, r, t, dur, col }
const SUCK_MAX = 360;

const SUCK_COLS = {
  [Z_MEADOW]: ['#7cc15a', '#66b552', '#a07a52', '#8a5f3d'],
  [Z_FOREST]: ['#3f8743', '#2f6a3a', '#5fb24c', '#8a5a3a', '#a07a52'],
  [Z_FARM]: ['#d9c26a', '#a9cf6a', '#a07a52', '#8a5f3d'],
  [Z_SUB]: ['#e2574c', '#ee7d47', '#3f7fd1', '#f7f0e2', '#73c157', '#a07a52'],
  [Z_MID]: ['#b8b3c9', '#f1e3c6', '#e2574c', '#f0b043', '#8a8798', '#a07a52'],
  [Z_IND]: ['#9fb2c4', '#d9d4c7', '#e8e6ee', '#8a8798', '#a07a52'],
  [Z_PARK]: ['#5fb24c', '#3f8743', '#dccba4', '#a07a52'],
  [Z_PLAZA]: ['#e5d8bb', '#7fd8ee', '#b3a999'],
};
const ISLAND_COLS = ['#f1d79e', '#66b552', '#4c9a4a', '#d8b47a', '#e2574c', '#f7f0e2'];
const SPRAY_COLS = ['#f2fdff', '#b8eef4', '#72d3e3', '#d6f4fb'];
const DUST_COLS = ['#c9a77a', '#b89466', '#d8c49c'];
const rpick = a => a[(Math.random() * a.length) | 0];

function addSuck(x, y, col, size, dur) {
  if (suck.length >= SUCK_MAX || (suck.length > SUCK_MAX * 0.6 && Math.random() < 0.5)) return;
  suck.push({ dx: x - boat.x, dy: y - boat.y, col, size, t: -Math.random() * 0.1, dur: dur || 0.55 + Math.random() * 0.4, sw: 1.3 + Math.random() * 0.8 });
}

function addDust(x, y, r) {
  if (dusts.length < 60) dusts.push({ x, y, r, t: 0, dur: 0.45 + Math.random() * 0.4, col: rpick(DUST_COLS) });
}

// A continent cell has just been torn up.
function ripCell(z, cx, cy) {
  const cols = SUCK_COLS[z] || DUST_COLS;
  if (Math.random() < 0.45) addSuck(cx + (Math.random() - 0.5) * CITY.SX, cy + (Math.random() - 0.5) * CITY.SY, rpick(cols), Math.random() < 0.12 ? 2 : 1);
  if (Math.random() < 0.04) addDust(cx, cy, CITY.SX * (1 + Math.random()));
}

// A whole island goes up in pieces.
function ripIsland(I) {
  for (let i = 0; i < 24; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * I.Rmax;
    addSuck(I.cx + Math.cos(a) * r, I.cy + Math.sin(a) * r, rpick(ISLAND_COLS), Math.random() < 0.4 ? 2 : 1, 0.6 + Math.random() * 0.5);
  }
  for (let i = 0; i < 2; i++) addDust(I.cx + (Math.random() - 0.5) * I.Rmax, I.cy + (Math.random() - 0.5) * I.Rmax, I.Rmax * 0.5);
}

// Every frame in the air: spray off the sea under the hull, and a haze of
// dust streaming in from around it over land.
function suctionField(dt, ax, ay, bx, by, reach) {
  const n = Math.min(10, Math.round(dt * 300 * (0.5 + Math.random())));
  for (let i = 0; i < n; i++) {
    const t = Math.random(), a = Math.random() * Math.PI * 2, r = reach * (0.1 + Math.random() * 1.3);
    const x = ax + (bx - ax) * t + Math.cos(a) * r, y = ay + (by - ay) * t + Math.sin(a) * r;
    if (terrainAt(x, y) <= T_SURF) addSuck(x, y, rpick(SPRAY_COLS), Math.random() < 0.12 ? 2 : 1, 0.5 + Math.random() * 0.4);
  }
}

function updateSuction(dt) {
  for (let i = suck.length - 1; i >= 0; i--) {
    const p = suck[i];
    p.t += dt / p.dur;
    if (p.t >= 1) { suck[i] = suck[suck.length - 1]; suck.pop(); }
  }
  for (let i = dusts.length - 1; i >= 0; i--) {
    const d = dusts[i];
    d.t += dt / d.dur;
    if (d.t >= 1) { dusts[i] = dusts[dusts.length - 1]; dusts.pop(); }
  }
}

// On the ground: dust bursts, and rings on the water drawn in toward the hull.
function drawSuctionGround(ox, oy, R) {
  for (const d of dusts) {
    const r = Math.max(1, Math.round(d.r * (0.4 + d.t * 0.8) * R)), x = Math.round(d.x * R) - ox, y = Math.round(d.y * R) - oy;
    G.globalAlpha = 0.35 * (1 - d.t);
    G.fillStyle = d.col;
    G.fillRect(x - r, y - Math.round(r * 0.6), 2 * r, Math.round(r * 1.2));
    G.fillRect(x - Math.round(r * 0.6), y - r, Math.round(r * 1.2), 2 * r);
  }
  G.globalAlpha = 1;
  if (!boat.cls.fly || boat.alt < boat.len * 0.1) return;
  const [ax, ay, bx, by, rb] = hullCapsule(), reach = eatReach(rb), Rmax = reach * 1.9;
  for (let k = 0; k < 2; k++) {
    const f = 1 - ((T * 0.4 + k / 2) % 1), r = rb * 0.6 + (Rmax - rb * 0.6) * f;
    const n = Math.max(16, Math.round(r * R));
    G.fillStyle = `rgba(242,253,255,${(0.1 + 0.25 * (1 - f)).toFixed(2)})`; // fade in as they close in
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + T * 0.6, x = boat.x + Math.cos(a) * r, y = boat.y + Math.sin(a) * r * 0.9;
      if (terrainAt(x, y) > T_SURF) continue;
      G.fillRect(Math.round(x * R) - ox, Math.round(y * R) - oy, 1, 1);
    }
  }
}

// In the air: debris spiralling up into the hull (drawn just before the flyer
// covers it). Everything turns about the ship, converging on its deck.
function drawSuctionAir(ox, oy, R) {
  if (!suck.length) return;
  const alt = boat.alt + 4 * boat.cls.s; // deck height
  const cx = Math.round(boat.x * R) - ox, cy = Math.round(boat.y * R) - oy;
  for (const p of suck) {
    if (p.t < 0) continue;
    const t = p.t, e = Math.pow(t, 1.4), th = p.sw * t, c = Math.cos(th), s = Math.sin(th), k = 1 - e;
    const x = (p.dx * c - p.dy * s) * k, y = (p.dx * s + p.dy * c) * k - alt * Math.pow(t, 0.8);
    G.fillStyle = p.col;
    G.fillRect(cx + Math.round(x * R), cy + Math.round(y * R), p.size, p.size);
  }
}
