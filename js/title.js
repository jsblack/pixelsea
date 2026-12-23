'use strict';
// ---------------------------------------------------------------------------
// Title card: the game's name in big off-white letters over the opening sea,
// "WASD to move" beneath it, and an address to write to at the bottom of the
// screen. They fade out as the boat gets under way, the address last.
//
// Drawn straight into the low-res canvas, so its pixels are the world's
// pixels. The logo uses a rounded stroke font rasterised at whatever size
// fits the screen (letters are slabs, like the town's roofs and walls, and
// cast a shadow on the water); the hint uses a 1px bitmap font. While the
// card is up the camera frames the boat a little low, to make room for it.
// After the end, the card waits out the beach and shows as play begins.
//
// Titles split into lines on '/', and a line starting with '~' is set small:
// '~THE/BIGGEST/~OF BOATS' makes BIGGEST the biggest word.
//
// After the first run the game has a new name (climb.js, arNextName), kept in
// local storage ('bob.name'); the card and the tab show it.
//
//   ?title=~The/Biggest/~of%20Boats   try another name or layout (empty hides the card)
//   T (dev mode)                      cycle through TITLE_IDEAS and bring the card back
// ---------------------------------------------------------------------------

// the working title, set a few ways (the first is the default)
const TITLE_IDEAS = ['~THE/BIGGEST/~OF BOATS', 'THE BIGGEST/OF BOATS', 'THE BIGGEST OF BOATS'];
const TITLE_HINT = 'WASD to move';
// fade by distance sailed, in boat lengths: [starts fading, gone]
const TITLE_FADE = [1, 9];
const HINT_FADE = [0.3, 3.5];
const TITLE_MAIL = 'hi@pixelsea.com.au';
const MAIL_FADE = [4, 12];
const MAIL_CLEAR = 8;     // px kept clear between the address and the progress bar
const TITLE_COL = { top: '#fbf6e9', hi: '#ffffff', side: '#c9d3e6', sideDark: '#9eabc9', shadow: '#22184c' };
const TITLE_SMALL = 0.5;  // a '~' line's letter height, relative to the big lines
const TITLE_LIFT = 0.15;  // camera frames the boat this much of the screen below centre

const TITLE = {
  text: TITLE_IDEAS[0], on: true, idea: 0,
  travel: 0, lx: NaN, ly: NaN, t0: 0,
  cache: null,
};

(function titleFromURL() {
  const m = /[?&]title=([^&]*)/.exec(location.search);
  if (!m) { // (the name the last run left the game: climb.js)
    try { const n = localStorage.getItem('bob.name'); if (n && !/[?&]archive=1/.test(location.search)) { TITLE.text = n; document.title = titleWords(n); } } catch (e) { /* (no storage) */ }
    return;
  }
  const t = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim().toUpperCase();
  if (t) TITLE.text = t; else TITLE.on = false;
})();

// A title as the tab shows it: '~THE/HUNGRIEST/~OF BOATS' → The Hungriest of Boats.
function titleWords(t) {
  return t.replace(/~/g, '').split(/[\s\/]+/).filter(Boolean).map((w, i) => (i && /^(OF|THE|AT|ALL)$/.test(w) ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase())).join(' ');
}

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
  ',': { w: 0.7, d: 'M0.7 9.6 L0 11.8' },
  0: { w: 5.5, d: 'A2.75 3 2.75 3 180 360 L5.5 7 A2.75 7 2.75 3 0 180 L0 3' },
  1: { w: 2.5, d: 'M0 2.2 L2.5 0 L2.5 10' },
  2: { w: 5.5, d: 'A2.75 2.9 2.75 2.9 195 400 L0 10 L5.5 10' },
  3: { w: 5.5, d: 'A2.75 2.5 2.6 2.5 205 450 A2.75 7.5 2.75 2.5 -90 155' },
  4: { w: 6, d: 'M4.5 10 L4.5 0 L0 7 L6 7' },
  5: { w: 5.5, d: 'M5.3 0 L0.6 0 L0.4 4.8 A2.75 6.9 2.75 3.1 220 515' },
  6: { w: 5.5, d: 'A2.75 3 2.75 3 -30 -180 L0 7 A2.75 7 2.75 3 180 540' },
  7: { w: 5.5, d: 'M0 0 L5.5 0 L1.8 10' },
  8: { w: 5.5, d: 'A2.75 2.5 2.5 2.5 90 450; A2.75 7.5 2.75 2.5 -90 270' },
  9: { w: 5.5, d: 'A2.75 3 2.75 3 0 360 L5.5 7 A2.75 7 2.75 3 0 150' },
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
    '"': '#.#/#.#/.../.../.../.../...', '_': '..../..../..../..../..../..../####', ';': './#/./././#/#', '=': '.../.../###/.../###/.../...',
    '%': '##..#/##.#./...#./..#../.#.../.#.##/#..##', '#': '.#.#./#####/.#.#./.#.#./#####/.#.#./.....', '@': '.###./#...#/#.###/#.#.#/#.###/#..../.###.', '&': '.#../#.#./#.#./.#../#.#./#..#/.##.', '*': '.../#.#/.#./#.#/.../.../...',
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

// px kept clear between the bottom of the card and the boat
const TITLE_CLEAR = 32;
const titleDepth = cap => Math.max(2, Math.round(cap * 0.09));
const titleGapY = cap => Math.max(6, Math.round(cap * 0.34));
const titleLineGap = cap => Math.max(1, Math.round(cap * 0.08));
const titleLineCap = (cap, small) => (small ? Math.max(10, Math.round(cap * TITLE_SMALL)) : cap);
const titleLineH = c => c + titleDepth(c) + 2;

function titleLines(text) {
  return text.split('/').map(l => ({ text: l.replace(/^~/, '').trim(), small: l.trim().startsWith('~') })).filter(l => l.text);
}

function titleBlockH(lines, cap) {
  let h = titleLineGap(cap) * (lines.length - 1) + titleGapY(cap) + 11; // + the hint
  for (const l of lines) h += titleLineH(titleLineCap(cap, l.small));
  return h;
}

function titleVis() {
  const dpr = window.devicePixelRatio || 1;
  return [Math.floor((innerWidth * dpr) / SCALE), Math.floor((innerHeight * dpr) / SCALE)];
}

// Where the boat sits on screen while the card is up (px below the top).
const titleBoatY = visH => visH / 2 + Math.round(visH * TITLE_LIFT);

function titleLayout(visW, visH) {
  const key = TITLE.text + '|' + visW + '|' + visH;
  if (TITLE.cache && TITLE.cache.key === key) return TITLE.cache;
  // as big as fits: by height, by width (82% of the screen), and between the
  // top margin and the boat
  const lines = titleLines(TITLE.text), room = titleBoatY(visH) - TITLE_CLEAR - visH * 0.06;
  const fits = c => titleBlockH(lines, c) <= room &&
    lines.every(l => logoMetrics(l.text, titleLineCap(c, l.small)).w <= visW * 0.82);
  let cap = Math.round(Math.min(52, Math.max(18, visH * 0.17)));
  while (cap > 12 && !fits(cap)) cap--;
  const rows = [];
  let y = 0;
  for (const l of lines) {
    const c = titleLineCap(cap, l.small), M = logoMetrics(l.text, c), D = titleDepth(c);
    const letters = [];
    let x = 0;
    for (const ch of l.text) {
      if (!LOGO_FONT[ch]) { x += M.space; continue; }
      const g = logoGlyph(ch, M.s, M.sw, D);
      letters.push({ x, g });
      x += g.w + M.gap;
    }
    rows.push({ y, w: M.w, letters });
    y += titleLineH(c) + titleLineGap(cap);
  }
  const hint = hintSprite(TITLE_HINT), mail = hintSprite(TITLE_MAIL);
  TITLE.cache = {
    key, cap, rows, hint, mail, logoH: y - titleLineGap(cap), blockH: titleBlockH(lines, cap),
    shx: Math.max(2, Math.round(cap * 0.1)), shy: Math.max(4, Math.round(cap * 0.28)),
  };
  return TITLE.cache;
}

// ---- update and draw ----------------------------------------------------------
function updateTitle(dt) {
  if (!TITLE.on) return;
  if (BEACH.on) { TITLE.t0 = T; TITLE.lx = NaN; return; } // the raft drifting ashore isn't the player sailing
  if (Number.isFinite(TITLE.lx)) TITLE.travel += Math.hypot(boat.x - TITLE.lx, boat.y - TITLE.ly) / Math.max(0.1, boat.len);
  TITLE.lx = boat.x; TITLE.ly = boat.y;
  if (TITLE.travel > Math.max(TITLE_FADE[1], HINT_FADE[1], MAIL_FADE[1]) + 1) TITLE.on = false; // gone for good
}

function fadeBy(range, d) {
  const t = clamp((d - range[0]) / (range[1] - range[0]), 0, 1);
  return 1 - t * t * (3 - 2 * t);
}

// Camera framing while the card is up, in world units added to the camera's
// target y: sit above the boat to make room for the card, and don't let the
// look-ahead (leadY) carry a southbound boat up into it. Both ease off as the
// logo fades.
function titleCamShift(leadY) {
  if (!TITLE.on || BEACH.on) return 0;
  const a = fadeBy(TITLE_FADE, TITLE.travel), [, visH] = titleVis();
  return -(Math.round(visH * TITLE_LIFT) / ZOOM + Math.max(0, leadY)) * a;
}

function drawTitle() {
  if (!TITLE.on || BEACH.on) return;
  const appear = clamp((T - TITLE.t0) / 0.8, 0, 1);
  const aLogo = fadeBy(TITLE_FADE, TITLE.travel) * appear, aHint = fadeBy(HINT_FADE, TITLE.travel) * appear, aMail = fadeBy(MAIL_FADE, TITLE.travel) * appear;
  if (aLogo <= 0 && aHint <= 0 && aMail <= 0) return;
  const [visW, visH] = titleVis();
  const L = titleLayout(visW, visH);
  // centred in the space between the top margin and the boat (on a wide
  // screen the card fills it, so it ends just above the boat)
  const top = Math.round(visH * 0.06), room = titleBoatY(visH) - TITLE_CLEAR - top;
  const y0 = top + Math.max(0, Math.round((room - L.blockH) / 2));
  // letters bob on the swell one pixel at a time, like the buoys, a wave rolling through the words
  const bob = i => (Math.sin(T * 2.1 - i * 0.75) > 0.25 ? 1 : 0);
  if (aLogo > 0) {
    ctx.globalAlpha = aLogo;
    for (const r of L.rows) {
      const x0 = Math.round((visW - r.w) / 2) - 1;
      for (const l of r.letters) ctx.drawImage(l.g.sh, x0 + l.x + L.shx, y0 + r.y + L.shy);
    }
    let i = 0;
    for (const r of L.rows) {
      const x0 = Math.round((visW - r.w) / 2) - 1;
      for (const l of r.letters) ctx.drawImage(l.g.cv, x0 + l.x, y0 + r.y + bob(i++));
    }
  }
  if (aHint > 0) {
    const hx = Math.round((visW - L.hint.W) / 2), hy = y0 + L.logoH + titleGapY(L.cap);
    ctx.globalAlpha = aHint;
    ctx.drawImage(L.hint.sh, hx + 1, hy + 2);
    ctx.drawImage(L.hint.cv, hx, hy);
  }
  if (aMail > 0) {
    const mx = Math.round((visW - L.mail.W) / 2), my = visH - BAR_H - MAIL_CLEAR - L.mail.H;
    ctx.globalAlpha = aMail;
    ctx.drawImage(L.mail.sh, mx + 1, my + 2);
    ctx.drawImage(L.mail.cv, mx, my);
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
