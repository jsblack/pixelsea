'use strict';
// ---------------------------------------------------------------------------
// Pixel UI pieces: a 3x5 bitmap font and small skill icons. The UI is drawn on
// the main canvas at art-pixel scale, so its pixels are the same size as the
// world's.
// ---------------------------------------------------------------------------

// Glyphs are 5 rows; width is the row length (M, N and W are wider).
const FONT = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'],
  '"': ['#.#', '#.#', '...', '...', '...'],
  C: ['.##', '#..', '#..', '#..', '.##'], D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'], H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'], J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'], N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'], P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'], R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'], T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'], V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'], X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'], Z: ['###', '..#', '.#.', '#..', '###'],
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['##.', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.#.', '..#', '##.'],
  4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '##.', '..#', '##.'],
  6: ['.##', '#..', '###', '#.#', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'], 9: ['###', '#.#', '###', '..#', '##.'],
  ' ': ['..', '..', '..', '..', '..'], '.': ['.', '.', '.', '.', '#'], ',': ['..', '..', '..', '.#', '#.'],
  '!': ['#', '#', '#', '.', '#'], '?': ['##.', '..#', '.#.', '...', '.#.'], ':': ['.', '#', '.', '#', '.'],
  '%': ['#..', '..#', '.#.', '#..', '..#'], '+': ['...', '.#.', '###', '.#.', '...'],
  '-': ['...', '...', '###', '...', '...'], "'": ['#', '#', '.', '.', '.'], '/': ['..#', '..#', '.#.', '#..', '#..'],
  '(': ['.#', '#.', '#.', '#.', '.#'], ')': ['#.', '.#', '.#', '.#', '#.'], '>': ['#..', '.#.', '..#', '.#.', '#..'],
  '<': ['..#', '.#.', '#..', '.#.', '..#'], '=': ['...', '###', '...', '###', '...'], '*': ['...', '#.#', '.#.', '#.#', '...'],
  '_': ['...', '...', '...', '...', '###'], '#': ['#.#', '###', '#.#', '###', '#.#'],
};
const FONT_H = 5;
const UI_SHADOW = '#0c1646';
const glyph = ch => FONT[ch] || FONT['?'];

function textWidth(s, sc = 1) {
  let w = 0;
  for (const ch of String(s).toUpperCase()) w += glyph(ch)[0].length + 1;
  return Math.max(0, w - 1) * sc;
}

// A line of text as a sprite, with an optional drop shadow one pixel below.
const _txt = new Map();
function textSprite(s, col, sc = 1, shadow = UI_SHADOW) {
  s = String(s).toUpperCase();
  const key = s + '|' + col + '|' + sc + '|' + shadow;
  let cv = _txt.get(key);
  if (cv) return cv;
  const sh = shadow ? sc : 0;
  cv = makeCanvas(textWidth(s, sc) + sh, FONT_H * sc + sh);
  const g = cv.getContext('2d');
  const paint = (c, dy) => {
    g.fillStyle = c;
    let x = 0;
    for (const ch of s) {
      const gl = glyph(ch);
      for (let r = 0; r < FONT_H; r++) for (let i = 0; i < gl[r].length; i++) if (gl[r][i] === '#') g.fillRect((x + i) * sc, r * sc + dy, sc, sc);
      x += gl[0].length + 1;
    }
  };
  if (shadow) paint(shadow, sh);
  paint(col, 0);
  if (_txt.size > 400) _txt.clear();
  _txt.set(key, cv);
  return cv;
}

// Draw text at (x, y) (top-left; align 'c' centres it, 'r' right-aligns it).
function drawText(g, s, x, y, col, sc = 1, align = 'l', shadow = UI_SHADOW) {
  const t = textSprite(s, col, sc, shadow);
  const w = textWidth(s, sc);
  g.drawImage(t, Math.round(align === 'c' ? x - w / 2 : align === 'r' ? x - w : x), Math.round(y));
  return w;
}

// Split text into lines no wider than maxW pixels.
function wrapText(s, maxW, sc = 1) {
  const lines = [];
  let cur = '';
  for (const word of String(s).split(/\s+/)) {
    const next = cur ? cur + ' ' + word : word;
    if (cur && textWidth(next, sc) > maxW) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---- icons --------------------------------------------------------------------------
// 9x9 fills; a dark outline is added around them, so each icon is 11x11.
const ICON_PAL = {
  w: '#f7f2e8', o: '#f0b043', O: '#c97a2a', r: '#e0473f', R: '#a8302e', g: '#c9cdd8', G: '#8a8798',
  c: '#72d3e3', y: '#ffd86a', Y: '#e0a33a', l: '#73c157', L: '#a9e06a', d: '#3f8743', e: '#2a2340',
};
const ICONS = {
  appetite: ['.........', '.........', '..ooo...o', '.ooooo.oo', 'oeoooooo.', 'OOOOOO.OO', '..OOO...O', '.........', '.........'],
  suction: ['ggg...ggg', 'rrr...rrr', 'rrr...rrr', 'rr.....rr', 'rr.....rr', 'Rr.....rR', 'RRr...rRR', '.RRRRRRR.', '..RRRRR..'],
  steam: ['cc...cc..', '.cc...cc.', '..cc...cc', '...cc...c', '...wc...w', '...cc...c', '..cc...cc', '.cc...cc.', 'cc...cc..'],
  gulp: ['www...www', 'ww.....ww', 'w.w...w.w', '...ooo...', '...oOo...', '...ooo...', 'w.w...w.w', 'ww.....ww', 'www...www'],
  lucky: ['.ll...ll.', 'lLll.llLl', 'llll.llll', '.lll.lll.', '....d....', '.ddd.ddd.', 'dddd.dddd', 'dLdd.dddd', '.dd...dd.'],
  frenzy: ['....yyyy.', '...yyyy..', '..yyyy...', '.yyyyyyy.', '....yyyY.', '...yyyY..', '..yyY....', '.yY......', 'yY.......'],
  escort: ['.........', '.........', 'G.......G', 'gw.....wg', '.ww.w.ww.', '..wwwww..', '....w....', '.........', '.........'],
  foghorn: ['.....y...', '....yy..w', 'y..yyy.w.', 'yyyyyy.w.', 'YYYYYY.w.', 'Y..YYY.w.', '....YY..w', '.....Y...', '.........'],
};

const _icons = new Map();
function iconSprite(name, sc = 1) {
  const key = name + ':' + sc;
  let cv = _icons.get(key);
  if (cv) return cv;
  const f = ICONS[name], h = f.length, w = f[0].length;
  cv = makeCanvas((w + 2) * sc, (h + 2) * sc);
  const g = cv.getContext('2d');
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && f[y][x] !== '.';
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    if (on(x, y)) g.fillStyle = ICON_PAL[f[y][x]];
    else if (on(x + 1, y) || on(x - 1, y) || on(x, y + 1) || on(x, y - 1)) g.fillStyle = PAL.outline;
    else continue;
    g.fillRect((x + 1) * sc, (y + 1) * sc, sc, sc);
  }
  _icons.set(key, cv);
  return cv;
}
