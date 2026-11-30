'use strict';
// ---------------------------------------------------------------------------
// The sky ship's suction. Whatever it eats is ripped up and spirals up into
// it: earth, trees, roofs and walls from the land, spray from the sea. Dust
// bursts where the ground tears, rings on the water are drawn in toward it,
// a haze of dust streams in from around the hull, and the view shakes a
// little while it feeds.
// ---------------------------------------------------------------------------

const suck = [];   // debris on its way up: { x, y (ground start), col, size, t, dur, sw }
const dusts = [];  // dust bursts on the ground: { x, y, r, t, dur, col }
let hoovered = 0;  // cells ripped up this frame
let shake = 0;     // view shake in art pixels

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
  if (suck.length >= 900 || (suck.length > 600 && Math.random() < 0.5)) return;
  suck.push({ x, y, col, size, t: -Math.random() * 0.12, dur: dur || 0.5 + Math.random() * 0.45, sw: 1.6 + Math.random() * 1.4 });
}

function addDust(x, y, r) {
  if (dusts.length < 160) dusts.push({ x, y, r, t: 0, dur: 0.45 + Math.random() * 0.4, col: rpick(DUST_COLS) });
}

// A continent cell has just been torn up.
function ripCell(z, cx, cy) {
  hoovered++;
  const cols = SUCK_COLS[z] || DUST_COLS, { SX, SY } = CITY;
  const n = Math.random() < 0.7 ? 2 : 1;
  for (let i = 0; i < n; i++) addSuck(cx + (Math.random() - 0.5) * SX, cy + (Math.random() - 0.5) * SY, rpick(cols), Math.random() < 0.3 ? 2 : 1);
  if (Math.random() < 0.12) addDust(cx, cy, SX * (1 + Math.random()));
}

// A whole island goes up in pieces.
function ripIsland(I) {
  hoovered += 20;
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * I.Rmax;
    addSuck(I.cx + Math.cos(a) * r, I.cy + Math.sin(a) * r, rpick(ISLAND_COLS), Math.random() < 0.4 ? 2 : 1, 0.6 + Math.random() * 0.5);
  }
  for (let i = 0; i < 4; i++) addDust(I.cx + (Math.random() - 0.5) * I.Rmax, I.cy + (Math.random() - 0.5) * I.Rmax, I.Rmax * 0.5);
}

// Every frame in the air: spray off the sea under the hull, and a haze of
// dust streaming in from around it over land.
function suctionField(dt, ax, ay, bx, by, reach) {
  const n = Math.min(24, Math.round(dt * 700 * (0.5 + Math.random())));
  for (let i = 0; i < n; i++) {
    const t = Math.random(), a = Math.random() * Math.PI * 2, r = reach * (0.1 + Math.random() * 1.6);
    const x = ax + (bx - ax) * t + Math.cos(a) * r, y = ay + (by - ay) * t + Math.sin(a) * r;
    const c = terrainAt(x, y);
    if (c <= T_SURF) addSuck(x, y, rpick(SPRAY_COLS), Math.random() < 0.3 ? 2 : 1, 0.4 + Math.random() * 0.45);
    else if (r > reach && c < 9 && Math.random() < 0.3) addSuck(x, y, rpick(DUST_COLS), 1, 0.6 + Math.random() * 0.4);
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
  shake = Math.max(shake * Math.exp(-dt * 8), Math.min(2, hoovered / 10));
  hoovered = 0;
}

// On the ground: dust bursts, and rings on the water drawn in toward the hull.
function drawSuctionGround(ox, oy, R) {
  for (const d of dusts) {
    const r = Math.max(1, Math.round(d.r * (0.4 + d.t * 0.8) * R)), x = Math.round(d.x * R) - ox, y = Math.round(d.y * R) - oy;
    G.globalAlpha = 0.55 * (1 - d.t);
    G.fillStyle = d.col;
    G.fillRect(x - r, y - Math.round(r * 0.6), 2 * r, Math.round(r * 1.2));
    G.fillRect(x - Math.round(r * 0.6), y - r, Math.round(r * 1.2), 2 * r);
  }
  G.globalAlpha = 1;
  if (!boat.cls.fly || boat.alt < boat.len * 0.1) return;
  const [ax, ay, bx, by, rb] = hullCapsule(), reach = eatReach(rb), Rmax = reach * 1.9;
  G.fillStyle = 'rgba(242,253,255,0.4)';
  for (let k = 0; k < 3; k++) {
    const f = 1 - ((T * 0.45 + k / 3) % 1), r = rb * 0.6 + (Rmax - rb * 0.6) * f;
    const n = Math.max(24, Math.round(r * R * 2));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + T * 0.6, x = boat.x + Math.cos(a) * r, y = boat.y + Math.sin(a) * r * 0.9;
      if (terrainAt(x, y) > T_SURF) continue;
      G.fillRect(Math.round(x * R) - ox, Math.round(y * R) - oy, 1, 1);
    }
  }
}

// In the air: debris spiralling up into the hull (drawn just before the flyer covers it).
function drawSuctionAir(ox, oy, R) {
  if (!suck.length) return;
  const alt = boat.alt;
  for (const p of suck) {
    if (p.t < 0) continue;
    const t = p.t, e = Math.pow(t, 1.6), th = p.sw * t, c = Math.cos(th), s = Math.sin(th), k = 1 - e;
    const dx = p.x - boat.x, dy = p.y - boat.y;
    const x = boat.x + (dx * c - dy * s) * k, y = boat.y + (dx * s + dy * c) * k - alt * Math.pow(t, 0.7);
    G.fillStyle = p.col;
    G.fillRect(Math.round(x * R) - ox, Math.round(y * R) - oy, p.size, p.size);
  }
}
