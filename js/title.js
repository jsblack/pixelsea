'use strict';
// ---------------------------------------------------------------------------
// Title card: the game's name in big off-white letters over the opening sea,
// "WASD to move" beneath it. Both fade out as the boat gets under way.
//
// Drawn straight into the low-res canvas, so its pixels are the world's
// pixels. The logo uses a rounded stroke font rasterised at whatever size
// fits the screen (letters are slabs, like the town's roofs and walls, and
// cast a shadow on the water); the hint uses a 1px bitmap font.
//
//   ?title=Sea%20Change   try another name (empty hides the card)
//   T (dev mode)          cycle through TITLE_IDEAS and bring the card back
// ---------------------------------------------------------------------------

const TITLE_IDEAS = ['PIXEL SEA', 'SEA CHANGE', 'SWELL', 'SMALL FRY', 'BIGGER BOAT', 'SWALLOW THE SEA', 'LEVIATHAN', 'FLOTSAM'];
const TITLE_HINT = 'WASD to move';
// fade by distance sailed, in boat lengths: [starts fading, gone]
const TITLE_FADE = [1, 9];
const HINT_FADE = [0.3, 3.5];
const TITLE_COL = { top: '#fbf6e9', hi: '#ffffff', side: '#c9d3e6', sideDark: '#9eabc9', shadow: '#22184c' };

const TITLE = {
  text: 'PIXEL SEA', on: true, idea: 0,
  travel: 0, lx: NaN, ly: NaN, t0: 0,
  cache: null,
};

(function titleFromURL() {
  const m = /[?&]title=([^&]*)/.exec(location.search);
  if (!m) return;
  const t = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim().toUpperCase();
  if (t) TITLE.text = t; else TITLE.on = false;
})();

// ---- logo font -------------------------------------------------------------
// Centre lines on a grid 10 units tall (y = 0 cap line, 10 baseline), drawn
// with a round brush. M/L move and line to x y; A is an arc: cx cy rx ry from
// to (degrees, 0 = east, 90 = south). ';' starts a new stroke. w = width.
const LOGO_FONT = {
  A: { w: 6, d: 'M0 10 L0 3 A3 3 3 3 180 360 L6 10; M0 6 L6 6' },
  B: { w: 6, d: 'M0 5 L0 0 L3 0 A3 2.5 2.6 2.5 -90 90 L0 5 L0 10 L3.2 10 A3.2 7.5 2.8 2.5 90 -90 L0 5' },
  C: { w: 6, d: 'A3 3 3 3 -35 -180 L0 7 A3 7 3 3 180 35' },
  D: { w: 6, d: 'M0 0 L0 10 L2.5 10 A2.5 6.5 3.5 3.5 90 0 L6 3.5 A2.5 3.5 3.5 3.5 0 -90 L0 0' },
  E: { w: 5.5, d: 'M5.5 0 L0 0 L0 10 L5.5 10; M0 5 L4.5 5' },
  F: { w: 5.5, d: 'M5.5 0 L0 0 L0 10; M0 5 L4.5 5' },
  G: { w: 6, d: 'A3 3 3 3 -35 -180 L0 7 A3 7 3 3 180 0 L6 5 L3.5 5' },
  H: { w: 6, d: 'M0 0 L0 10; M6 0 L6 10; M0 5 L6 5' },
  I: { w: 0, d: 'M0 0 L0 10' },
  J: { w: 5, d: 'M5 0 L5 7 A2.5 7 2.5 3 0 180' },
  K: { w: 6, d: 'M0 0 L0 10; M5.5 0 L0 6; M2.2 3.6 L6 10' },
  L: { w: 5.5, d: 'M0 0 L0 10 L5.5 10' },
  M: { w: 7.5, d: 'M0 10 L0 0 L3.75 5.5 L7.5 0 L7.5 10' },
  N: { w: 6, d: 'M0 10 L0 0 L6 10 L6 0' },
  O: { w: 6, d: 'A3 3 3 3 180 360 L6 7 A3 7 3 3 0 180 L0 3' },
  P: { w: 6, d: 'M0 10 L0 0 L3.2 0 A3.2 2.75 2.8 2.75 -90 90 L0 5.5' },
  Q: { w: 6, d: 'A3 3 3 3 180 360 L6 7 A3 7 3 3 0 180 L0 3; M3.8 7 L6.4 10.4' },
  R: { w: 6, d: 'M0 10 L0 0 L3.2 0 A3.2 2.75 2.8 2.75 -90 90 L0 5.5; M3 5.5 L6 10' },
  S: { w: 6, d: 'A3 2.5 3 2.5 -25 -270 A3 7.5 3 2.5 -90 155' },
  T: { w: 6, d: 'M0 0 L6 0; M3 0 L3 10' },
  U: { w: 6, d: 'M0 0 L0 7 A3 7 3 3 180 0 L6 0' },
  V: { w: 6, d: 'M0 0 L3 10 L6 0' },
  W: { w: 8, d: 'M0 0 L2 10 L4 3.5 L6 10 L8 0' },
  X: { w: 6, d: 'M0 0 L6 10; M6 0 L0 10' },
  Y: { w: 6, d: 'M0 0 L3 5 L6 0; M3 5 L3 10' },
  Z: { w: 6, d: 'M0 0 L6 0 L0 10 L6 10' },
  "'": { w: 0, d: 'M0 0 L0 2.5' },
  '-': { w: 3.5, d: 'M0 5.5 L3.5 5.5' },
  '.': { w: 0, d: 'M0 10 L0 10' },
  '!': { w: 0, d: 'M0 0 L0 6.5; M0 10 L0 10' },
};

// A glyph's strokes as pixel-space polylines. Coordinates snap to the pixel
// grid (an arc's reach in each direction snaps too) so stems keep one width
// and arcs meet their lines exactly.
function logoPolys(d, s, ox, oy) {
  const SX = x => Math.round(x * s), SY = y => Math.round(y * s);
  const polys = [];
  for (const stroke of d.split(';')) {
    const tok = stroke.match(/[MLA]|-?[\d.]+/g);
    let cur = [], i = 0;
    const n = () => +tok[i++];
    while (i < tok.length) {
      const c = tok[i++];
      if (c === 'A') {
        const cx = n(), cy = n(), rx = n(), ry = n(), a0 = n(), a1 = n();
        const X = SX(cx), Y = SY(cy);
        const rxp = SX(cx + rx) - X, rxm = X - SX(cx - rx), ryp = SY(cy + ry) - Y, rym = Y - SY(cy - ry);
        const steps = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 5));
        for (let k = 0; k <= steps; k++) {
          const a = (a0 + (a1 - a0) * k / steps) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
          cur.push([ox + X + dx * (dx >= 0 ? rxp : rxm), oy + Y + dy * (dy >= 0 ? ryp : rym)]);
        }
      } else {
        const x = n(), y = n();
        if (c === 'M' && cur.length) { polys.push(cur); cur = []; }
        cur.push([ox + SX(x), oy + SY(y)]);
      }
    }
    if (cur.length) polys.push(cur);
  }
  return polys;
}

// One logo letter: a slab with an off-white face, a front edge D px deep and
// a 1px outline; plus its shadow on the water. sw is the (odd) stroke width.
function logoGlyph(ch, s, sw, D) {
  const g = LOGO_FONT[ch];
  const gw = Math.round(g.w * s) + sw, gh = Math.round(10 * s) + sw;
  const W = gw + 2, H = gh + D + 2, half = (sw - 1) / 2;
  const top = new Uint8Array(W * H), r2 = (sw / 2 - 0.02) ** 2, rr = sw / 2;
  for (const P of logoPolys(g.d, s, 1 + half + 0.5, 1 + half + 0.5)) {
    for (let k = 0; k < Math.max(1, P.length - 1); k++) {
      const [ax, ay] = P[k], [bx, by] = P[Math.min(k + 1, P.length - 1)];
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - rr)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + rr));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - rr)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + rr));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (segDist2(x + 0.5, y + 0.5, ax, ay, bx, by) <= r2) top[y * W + x] = 1;
      }
    }
  }
  // front edge: the D rows under the face
  const side = new Uint8Array(W * H);
  for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (top[i]) continue;
    for (let d = 1; d <= D && d <= y; d++) if (top[i - d * W]) { side[i] = 1; break; }
  }
  const buf = new Uint32Array(W * H);
  const cTop = pk(TITLE_COL.top), cHi = pk(TITLE_COL.hi), cSide = pk(TITLE_COL.side), cSideD = pk(TITLE_COL.sideDark);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, below = y + 1 < H && (top[i + W] || side[i + W]);
    if (top[i]) buf[i] = y > 0 && top[i - W] ? cTop : cHi; // lit top edge
    else if (side[i]) buf[i] = below ? cSide : cSideD;     // darker where it meets the water
  }
  outlineBuf(buf, W, H, P_OUT);
  const sh = new Uint32Array(W * H), cSh = pk(TITLE_COL.shadow, 60);
  for (let i = 0; i < buf.length; i++) if (buf[i]) sh[i] = cSh;
  return { cv: bufToCanvas(buf, W, H), sh: bufToCanvas(sh, W, H), w: gw, W, H };
}

// ---- hint font (1px bitmap; 7 rows to the baseline, 2 below) ----------------
const HINT_FONT = (() => {
  const src = {
    A: '.##./#..#/#..#/####/#..#/#..#/#..#', B: '###./#..#/#..#/###./#..#/#..#/###.', C: '.###/#.../#.../#.../#.../#.../.###',
    D: '###./#..#/#..#/#..#/#..#/#..#/###.', E: '####/#.../#.../###./#.../#.../####', F: '####/#.../#.../###./#.../#.../#...',
    G: '.###/#.../#.../#.##/#..#/#..#/.###', H: '#..#/#..#/#..#/####/#..#/#..#/#..#', I: '###/.#./.#./.#./.#./.#./###',
    J: '..##/...#/...#/...#/...#/#..#/.##.', K: '#..#/#..#/#.#./##../#.#./#..#/#..#', L: '#.../#.../#.../#.../#.../#.../####',
    M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#', N: '#..#/##.#/##.#/#.##/#.##/#..#/#..#', O: '.##./#..#/#..#/#..#/#..#/#..#/.##.',
    P: '###./#..#/#..#/###./#.../#.../#...', Q: '.##./#..#/#..#/#..#/#..#/#.#./.#.#', R: '###./#..#/#..#/###./#.#./#..#/#..#',
    S: '.###/#.../#.../.##./...#/...#/###.', T: '#####/..#../..#../..#../..#../..#../..#..', U: '#..#/#..#/#..#/#..#/#..#/#..#/.##.',
    V: '#...#/#...#/#...#/#...#/.#.#./.#.#./..#..', W: '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#', X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
    Y: '#...#/#...#/.#.#./..#../..#../..#../..#..', Z: '####/...#/..#./..#./.#../#.../####',
    a: '..../..../.##./...#/.###/#..#/.###', b: '#.../#.../###./#..#/#..#/#..#/###.', c: '.../.../.##/#../#../#../.##',
    d: '...#/...#/.###/#..#/#..#/#..#/.###', e: '..../..../.##./#..#/####/#.../.###', f: '.##/#../###/#../#../#../#..',
    g: '..../..../.###/#..#/#..#/#..#/.###/...#/.##.', h: '#.../#.../###./#..#/#..#/#..#/#..#', i: '#/./#/#/#/#/#',
    j: '.#/../.#/.#/.#/.#/.#/.#/#.', k: '#.../#.../#..#/#.#./##../#.#./#..#', l: '#./#./#./#./#./#./.#',
    m: '...../...../####./#.#.#/#.#.#/#.#.#/#.#.#', n: '..../..../###./#..#/#..#/#..#/#..#', o: '..../..../.##./#..#/#..#/#..#/.##.',
    p: '..../..../###./#..#/#..#/#..#/###./#.../#...', q: '..../..../.###/#..#/#..#/#..#/.###/...#/...#', r: '.../.../#.#/##./#../#../#..',
    s: '..../..../.###/#.../.##./...#/###.', t: '.#./.#./###/.#./.#./.#./..#', u: '..../..../#..#/#..#/#..#/#..#/.###',
    v: '...../...../#...#/#...#/.#.#./.#.#./..#..', w: '...../...../#...#/#...#/#.#.#/#.#.#/.#.#.', x: '...../...../#...#/.#.#./..#../.#.#./#...#',
    y: '..../..../#..#/#..#/#..#/#..#/.###/...#/.##.', z: '..../..../####/...#/.##./#.../####',
    0: '.##./#..#/#.##/##.#/#..#/#..#/.##.', 1: '.#./##./.#./.#./.#./.#./###', 2: '.##./#..#/...#/..#./.#../#.../####',
    3: '###./...#/...#/.##./...#/...#/###.', 4: '#..#/#..#/#..#/####/...#/...#/...#', 5: '####/#.../#.../###./...#/...#/###.',
    6: '.##./#.../#.../###./#..#/#..#/.##.', 7: '####/...#/...#/..#./..#./.#../.#..', 8: '.##./#..#/#..#/.##./#..#/#..#/.##.',
    9: '.##./#..#/#..#/.###/...#/...#/.##.',
    ' ': '../../../../../../..', '.': '././././././#', ',': '././././././#/#', '!': '#/#/#/#/#/./#',
    '?': '.##./#..#/...#/..#./.#../..../.#..', "'": '#/#/././././.', '-': '.../.../.../###/.../.../...', ':': './#/./././#/.',
    '/': '..#/..#/.#./.#./.#./#../#..', '(': '.#/#./#./#./#./#./.#', ')': '#./.#/.#/.#/.#/.#/#.', '+': '.../.../.#./###/.#./.../...',
  };
  const out = {};
  for (const k in src) {
    const rows = src[k].split('/');
    out[k] = { w: Math.max(...rows.map(r => r.length)), rows };
  }
  return out;
})();

function hintSprite(text) {
  const gl = [...text].map(c => HINT_FONT[c] || HINT_FONT[c.toUpperCase()] || HINT_FONT['?']);
  const tw = gl.reduce((a, g) => a + g.w + 1, -1);
  const W = tw + 2, H = 9 + 2, buf = new Uint32Array(W * H), c = pk(TITLE_COL.top);
  let x = 1;
  for (const g of gl) {
    g.rows.forEach((row, y) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') buf[(y + 1) * W + x + i] = c; });
    x += g.w + 1;
  }
  outlineBuf(buf, W, H, P_OUT);
  const sh = new Uint32Array(W * H), cSh = pk(TITLE_COL.shadow, 60);
  for (let i = 0; i < buf.length; i++) if (buf[i]) sh[i] = cSh;
  return { cv: bufToCanvas(buf, W, H), sh: bufToCanvas(sh, W, H), W, H };
}

// ---- layout ------------------------------------------------------------------
function logoMetrics(text, cap) {
  const sw = Math.max(3, 2 * Math.floor(cap * 0.2 / 2) + 1); // odd, so stems sit on pixel centres
  const s = (cap - sw) / 10, gap = Math.max(2, Math.round(sw * 0.5)), space = Math.round(3.6 * s) + gap;
  let w = -gap;
  for (const ch of text) {
    const g = LOGO_FONT[ch];
    w += g ? Math.round(g.w * s) + sw + gap : space;
  }
  return { sw, s, gap, space, w };
}

// px kept clear between the bottom of the card and the middle of the screen (the boat)
const TITLE_CLEAR = 38;
const titleDepth = cap => Math.max(2, Math.round(cap * 0.09));
const titleGapY = cap => Math.max(6, Math.round(cap * 0.34));
const titleBlockH = cap => cap + titleDepth(cap) + 2 + titleGapY(cap) + 11;

function titleLayout(visW, visH) {
  const key = TITLE.text + '|' + visW + '|' + visH;
  if (TITLE.cache && TITLE.cache.key === key) return TITLE.cache;
  // as big as fits: by height, by width (82% of the screen), and between the
  // top margin and the boat
  const fits = c => logoMetrics(TITLE.text, c).w <= visW * 0.82 && titleBlockH(c) <= visH / 2 - TITLE_CLEAR - visH * 0.06;
  let cap = Math.round(Math.min(52, Math.max(18, visH * 0.17)));
  while (cap > 12 && !fits(cap)) cap--;
  const M = logoMetrics(TITLE.text, cap), D = titleDepth(cap);
  const letters = [];
  let x = 0;
  for (const ch of TITLE.text) {
    if (!LOGO_FONT[ch]) { x += M.space; continue; }
    const g = logoGlyph(ch, M.s, M.sw, D);
    letters.push({ x, g });
    x += g.w + M.gap;
  }
  const hint = hintSprite(TITLE_HINT);
  TITLE.cache = { key, cap, D, w: M.w, letters, hint, shx: Math.max(2, Math.round(cap * 0.1)), shy: Math.max(4, Math.round(cap * 0.28)) };
  return TITLE.cache;
}

// ---- update and draw ----------------------------------------------------------
function updateTitle(dt) {
  if (!TITLE.on) return;
  if (Number.isFinite(TITLE.lx)) TITLE.travel += Math.hypot(boat.x - TITLE.lx, boat.y - TITLE.ly) / Math.max(0.1, boat.len);
  TITLE.lx = boat.x; TITLE.ly = boat.y;
  if (TITLE.travel > Math.max(TITLE_FADE[1], HINT_FADE[1]) + 1) TITLE.on = false; // gone for good
}

function fadeBy(range, d) {
  const t = clamp((d - range[0]) / (range[1] - range[0]), 0, 1);
  return 1 - t * t * (3 - 2 * t);
}

function drawTitle() {
  if (!TITLE.on) return;
  const appear = clamp((T - TITLE.t0) / 0.8, 0, 1);
  const aLogo = fadeBy(TITLE_FADE, TITLE.travel) * appear, aHint = fadeBy(HINT_FADE, TITLE.travel) * appear;
  if (aLogo <= 0 && aHint <= 0) return;
  const dpr = window.devicePixelRatio || 1;
  const visW = Math.floor((innerWidth * dpr) / SCALE), visH = Math.floor((innerHeight * dpr) / SCALE);
  const L = titleLayout(visW, visH);
  const gapY = titleGapY(L.cap), blockH = titleBlockH(L.cap);
  const x0 = Math.round((visW - L.w) / 2) - 1;
  // the card ends a little above the boat, which the camera keeps mid-screen
  const y0 = Math.max(Math.round(visH * 0.06), Math.round(visH / 2 - TITLE_CLEAR - blockH));
  // letters bob on the swell one pixel at a time, like the buoys, a wave rolling through the word
  const bob = i => (Math.sin(T * 2.1 - i * 0.75) > 0.25 ? 1 : 0);
  if (aLogo > 0) {
    ctx.globalAlpha = aLogo;
    for (const l of L.letters) ctx.drawImage(l.g.sh, x0 + l.x + L.shx, y0 + L.shy);
    L.letters.forEach((l, i) => ctx.drawImage(l.g.cv, x0 + l.x, y0 + bob(i)));
  }
  if (aHint > 0) {
    const hx = Math.round((visW - L.hint.W) / 2), hy = y0 + L.cap + L.D + 2 + gapY;
    ctx.globalAlpha = aHint;
    ctx.drawImage(L.hint.sh, hx + 1, hy + 2);
    ctx.drawImage(L.hint.cv, hx, hy);
  }
  ctx.globalAlpha = 1;
}

// Dev: show the next title idea and bring the card back.
function cycleTitle() {
  TITLE.idea = (TITLE.idea + 1) % TITLE_IDEAS.length;
  if (TITLE_IDEAS[TITLE.idea] === TITLE.text) TITLE.idea = (TITLE.idea + 1) % TITLE_IDEAS.length;
  TITLE.text = TITLE_IDEAS[TITLE.idea];
  TITLE.on = true; TITLE.travel = 0; TITLE.lx = NaN; TITLE.t0 = T;
}
