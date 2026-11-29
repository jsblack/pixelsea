'use strict';
// ---------------------------------------------------------------------------
// Hashing, noise, rng, colour helpers. Everything in the world is derived
// deterministically from WORLD_SEED so any spot of the sea always looks the
// same when you sail back to it.
// ---------------------------------------------------------------------------

let WORLD_SEED = 1;

function ihash(x, y, s) {
  let h = Math.imul(x | 0, 0x27d4eb2d);
  h ^= Math.imul(y | 0, 0x165667b1);
  h ^= Math.imul(((s | 0) + WORLD_SEED) | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function hash01(x, y, s) {
  return ihash(x, y, s) / 4294967296;
}

// Smooth value noise in [0,1].
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let u = x - xi, v = y - yi;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = hash01(xi, yi, s), b = hash01(xi + 1, yi, s);
  const c = hash01(xi, yi + 1, s), d = hash01(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Fractal value noise in [0,1] (rotated octaves to hide the lattice).
function fbm(x, y, s, oct) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x, y, s + i * 131);
    norm += amp;
    const nx = x * 1.6 - y * 1.2, ny = x * 1.2 + y * 1.6;
    x = nx + 5.3; y = ny - 2.7;
    amp *= 0.5;
  }
  return sum / norm;
}

// mulberry32
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(R, arr) { return arr[Math.floor(R() * arr.length) % arr.length]; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// 4x4 ordered dither matrix, values in (0,1).
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
function bayer(x, y) { return BAYER4[((y & 3) << 2) | (x & 3)]; }

// ---- colour ---------------------------------------------------------------
function hexRGB(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbHex(r, g, b) {
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
function mix(a, b, t) {
  const A = hexRGB(a), B = hexRGB(b);
  return rgbHex(
    Math.round(A[0] + (B[0] - A[0]) * t),
    Math.round(A[1] + (B[1] - A[1]) * t),
    Math.round(A[2] + (B[2] - A[2]) * t));
}
// pack to little-endian ABGR for Uint32 ImageData views
function pack(h) {
  const c = hexRGB(h);
  return ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
}
const SHADOW_TINT = '#2a2350';
const LIGHT_TINT = '#fff6dc';
function dark(c, t) { return mix(c, SHADOW_TINT, t); }
function light(c, t) { return mix(c, LIGHT_TINT, t); }

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w | 0);
  c.height = Math.max(1, h | 0);
  return c;
}

// Paint a grid of hex colours (null = transparent) into a canvas, optionally
// wrapping every opaque shape in a 1px outline.
function gridToCanvas(grid, W, H, outline) {
  let g = grid;
  if (outline) {
    g = grid.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (grid[i]) continue;
      if ((x > 0 && grid[i - 1]) || (x < W - 1 && grid[i + 1]) ||
          (y > 0 && grid[i - W]) || (y < H - 1 && grid[i + W])) g[i] = outline;
    }
  }
  const cv = makeCanvas(W, H);
  const cx = cv.getContext('2d');
  const id = cx.createImageData(W, H);
  const u32 = new Uint32Array(id.data.buffer);
  const cache = {};
  for (let i = 0; i < W * H; i++) {
    const c = g[i];
    if (!c) continue;
    u32[i] = cache[c] || (cache[c] = pack(c));
  }
  cx.putImageData(id, 0, 0);
  return cv;
}

// Sprite from ascii art + legend.
function spriteFromRows(rows, legend, outline) {
  const H = rows.length, W = rows[0].length;
  const grid = new Array(W * H).fill(null);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = rows[y][x];
    if (ch !== '.' && legend[ch]) grid[y * W + x] = legend[ch];
  }
  return gridToCanvas(grid, W, H, outline);
}

// ---- palette --------------------------------------------------------------
const PAL = {
  outline: '#2a2340',
  // abyss, deep, mid, shallow, lagoon, surf
  water: ['#1d2c66', '#22408a', '#2959aa', '#327fc6', '#3ea7d8', '#72d3e3'],
  foam: '#f2fdff',
  foam2: '#b8eef4',
  sparkle: '#a8ecf6',
  sandWet: '#d8b47a',
  sand: '#f1d79e',
  sandLight: '#f9e9c0',
  grass: ['#4c9a4a', '#66b552', '#88cd60'],
  hill: ['#3a7546', '#4b8c4a', '#68a854'],
  rock: ['#77706f', '#9b938c', '#c0b7aa'],
  snow: ['#c5d3ea', '#e6edf8', '#ffffff'],
  road: '#dccba4',
  roadDark: '#c7b48b',
  plaza: '#e5d8bb',
  plazaDark: '#d3c3a2',
  wood: '#b67a45',
  woodDark: '#8a5634',
  window: '#3d5488',
  windowLit: '#ffd97a',
  door: '#6b4636',
  roofs: ['#e2574c', '#ee7d47', '#f0b043', '#39a68e', '#3f7fd1', '#8b62d1', '#d8577f', '#4fb0c6'],
  walls: ['#f7f0e2', '#f1e3c6', '#f6dccb', '#e3ecf1', '#f8f2cf', '#eadff2'],
};
