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
function pack(h) {  // (kept for terrain tables)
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

// Packed little-endian ABGR colours (memoised) for Uint32 pixel buffers.
const _pk = new Map();
function pk(hex, a) {
  const key = a === undefined ? hex : hex + '/' + a;
  let v = _pk.get(key);
  if (v === undefined) {
    const c = hexRGB(hex);
    v = ((((a === undefined ? 255 : a) & 255) << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
    _pk.set(key, v);
  }
  return v;
}

// A small set of related shades for one base colour.
const _ss = new Map();
function SS(hex) {
  let s = _ss.get(hex);
  if (!s) {
    s = {
      base: pk(hex), l1: pk(light(hex, 0.16)), l2: pk(light(hex, 0.38)), l3: pk(light(hex, 0.6)),
      d1: pk(dark(hex, 0.13)), d2: pk(dark(hex, 0.28)), d3: pk(dark(hex, 0.45)),
    };
    _ss.set(hex, s);
  }
  return s;
}

function bufToCanvas(buf, W, H) {
  const cv = makeCanvas(W, H);
  cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf.buffer, buf.byteOffset, W * H * 4), W, H), 0, 0);
  return cv;
}

// Wrap every opaque pixel of a Uint32 buffer in a 1px outline.
function outlineBuf(c, W, H, col) {
  const src = c.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (src[i]) continue;
    if ((x > 0 && src[i - 1]) || (x < W - 1 && src[i + 1]) || (y > 0 && src[i - W]) || (y < H - 1 && src[i + W])) c[i] = col;
  }
}

// ---------------------------------------------------------------------------
// Painter: rasterises shapes given in world units at zoom R (art pixels per
// world unit). A pixel is covered when its centre falls inside a shape, so the
// same drawing code yields a chunky 1x sprite or a detailed 9x one, always on
// a crisp pixel grid. Local coordinates are offset by (offX, offY) to world.
// ---------------------------------------------------------------------------
class Painter {
  constructor(R, x0, y0, x1, y1, offX = 0, offY = 0) {
    this.R = R; this.offX = offX; this.offY = offY;
    this.ax0 = Math.floor((x0 + offX) * R) - 2;
    this.ay0 = Math.floor((y0 + offY) * R) - 2;
    this.W = Math.max(1, Math.ceil((x1 + offX) * R) + 3 - this.ax0);
    this.H = Math.max(1, Math.ceil((y1 + offY) * R) + 3 - this.ay0);
    this.c = new Uint32Array(this.W * this.H);
    this.s = new Uint32Array(this.W * this.H);
    this.px = 1 / R;
  }
  _span(lo, hi, off, base, n, min1) {
    const R = this.R;
    let a = Math.ceil((lo + off) * R - 0.5), b = Math.ceil((hi + off) * R - 0.5);
    if (min1 && b <= a) b = a + 1;
    return [a, b, Math.max(0, a - base), Math.min(n, b - base)];
  }
  // Calls fn(lx, ly, ax, ay) for each pixel centred in the local rect; fn returns a packed colour or 0.
  each(x0, y0, x1, y1, fn, layer) {
    const R = this.R, buf = layer || this.c, W = this.W;
    const [, , i0, i1] = this._span(x0, x1, this.offX, this.ax0, W, false);
    const [, , j0, j1] = this._span(y0, y1, this.offY, this.ay0, this.H, false);
    for (let j = j0; j < j1; j++) {
      const ay = j + this.ay0, ly = (ay + 0.5) / R - this.offY;
      for (let i = i0; i < i1; i++) {
        const ax = i + this.ax0;
        const col = fn((ax + 0.5) / R - this.offX, ly, ax, ay);
        if (col) buf[j * W + i] = col;
      }
    }
  }
  // Pixel-snapped rect (at least 1px each way). col is packed or fn(i, j, iw, ih, ax, ay).
  rect(x, y, w, h, col, layer) {
    const buf = layer || this.c, W = this.W;
    const [a0, a1, i0, i1] = this._span(x, x + w, this.offX, this.ax0, W, true);
    const [b0, b1, j0, j1] = this._span(y, y + h, this.offY, this.ay0, this.H, true);
    const iw = a1 - a0, ih = b1 - b0, fn = typeof col === 'function';
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const ax = i + this.ax0, ay = j + this.ay0;
      const c = fn ? col(ax - a0, ay - b0, iw, ih, ax, ay) : col;
      if (c) buf[j * W + i] = c;
    }
  }
  // Ellipse; col is packed or fn(nx, ny, ax, ay) with nx, ny in [-1, 1].
  ellipse(cx, cy, rx, ry, col, layer) {
    const fn = typeof col === 'function';
    let hit = false;
    this.each(cx - rx, cy - ry, cx + rx, cy + ry, (lx, ly, ax, ay) => {
      const nx = (lx - cx) / rx, ny = (ly - cy) / ry;
      if (nx * nx + ny * ny > 1) return 0;
      hit = true;
      return fn ? col(nx, ny, ax, ay) : col;
    }, layer);
    if (!hit) this.rect(cx - this.px / 2, cy - this.px / 2, this.px, this.px, fn ? col(0, 0, 0, 0) : col, layer);
  }
  // Polygon (even-odd); col is packed or fn(lx, ly, ax, ay).
  poly(pts, col, layer) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const fn = typeof col === 'function', n = pts.length;
    this.each(x0, y0, x1, y1, (lx, ly, ax, ay) => {
      let inside = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
        if ((yi > ly) !== (yj > ly) && lx < (xj - xi) * (ly - yi) / (yj - yi) + xi) inside = !inside;
      }
      return inside ? (fn ? col(lx, ly, ax, ay) : col) : 0;
    }, layer);
  }
  // Thick segment (width in world units, never thinner than 1px).
  line(x0, y0, x1, y1, wd, col, layer) {
    const hw = Math.max(wd / 2, 0.5 / this.R + 1e-6);
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9;
    const fn = typeof col === 'function';
    this.each(Math.min(x0, x1) - hw, Math.min(y0, y1) - hw, Math.max(x0, x1) + hw, Math.max(y0, y1) + hw, (lx, ly, ax, ay) => {
      const t = clamp(((lx - x0) * dx + (ly - y0) * dy) / L2, 0, 1);
      const ex = x0 + dx * t - lx, ey = y0 + dy * t - ly;
      return ex * ex + ey * ey <= hw * hw ? (fn ? col(t, ax, ay) : col) : 0;
    }, layer);
  }
  shadowRect(x, y, w, h) { this.rect(x, y, w, h, P_SHADOW, this.s); }
  shadowEllipse(cx, cy, rx, ry) { this.ellipse(cx, cy, rx, ry, P_SHADOW, this.s); }
  outline(col) { outlineBuf(this.c, this.W, this.H, col); }
  sprite() {
    const out = new Uint32Array(this.W * this.H);
    for (let i = 0; i < out.length; i++) out[i] = this.c[i] || this.s[i];
    return { cv: bufToCanvas(out, this.W, this.H), x: this.ax0, y: this.ay0 };
  }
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

const P_SHADOW = pk('#22184c', 62);
const P_OUT = pk(PAL.outline);
