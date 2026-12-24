'use strict';
// ---------------------------------------------------------------------------
// Full screen: a button in the top right corner, and the F key.
//
// The button shows with the title card (fading out with the last of it) and
// whenever the game is paused, so it's never over the game while you play; F
// works at any time. It's a real button over the canvas, not part of the
// drawing, but its corner brackets are in the hint font's pixels and colours.
//
// Going on to another page (the Archive, or the next world: goTo, main.js)
// makes the browser leave full screen. The next page may only go back into it
// from a key or a tap, so it does so at the first one.
//
// Where the browser can't show a page full screen there's no button.
// ---------------------------------------------------------------------------

const FULL_FADE = MAIL_FADE; // (gone with the last of the title card)
const FULL_ICONS = {         // brackets pointing out: go full screen; pointing in: come back
  out: ['####...####', '#.........#', '#.........#', '#.........#', '...........', '...........', '...........', '#.........#', '#.........#', '#.........#', '####...####'],
  in: ['...#...#...', '...#...#...', '...#...#...', '####...####', '...........', '...........', '...........', '####...####', '...#...#...', '...#...#...', '...#...#...'],
};
const FULL = { el: null, icon: null, key: '', alpha: -1, back: false };

const fullCan = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const fullOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

function fullSet(on) {
  if (!fullCan() || on === fullOn()) return;
  const d = document, r = d.documentElement;
  const f = on ? r.requestFullscreen || r.webkitRequestFullscreen : d.exitFullscreen || d.webkitExitFullscreen;
  try { const p = f.call(on ? r : d); if (p && p.catch) p.catch(() => {}); } catch (e) { /* (refused: stay as we are) */ }
}

// ---- over to another page and back into full screen --------------------------
function fullKeep() { // (called by goTo as this page is left)
  try { if (fullOn()) sessionStorage.setItem('bob.full', '1'); } catch (e) { /* (no storage) */ }
}
try { if (sessionStorage.getItem('bob.full')) { sessionStorage.removeItem('bob.full'); FULL.back = true; } } catch (e) { /* (no storage) */ }
function fullBack() {
  if (FULL.back) fullSet(true); // (until it takes: see fullscreenchange)
}
addEventListener('pointerup', fullBack, true);

addEventListener('keydown', e => {
  if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { FULL.back = false; fullSet(!fullOn()); }
  else if (e.code !== 'Escape') fullBack();
}, true);
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { FULL.back = false; });

// ---- the button ----------------------------------------------------------------
function fullSprite(rows) {
  const n = rows.length, W = n + 3, H = n + 4, buf = new Uint32Array(W * H), c = pk(TITLE_COL.top);
  rows.forEach((row, y) => { for (let x = 0; x < n; x++) if (row[x] === '#') buf[(y + 1) * W + x + 1] = c; });
  outlineBuf(buf, W, H, P_OUT);
  const cSh = pk(TITLE_COL.shadow, 60), out = buf.slice(); // its shadow, down and to the right like the hint's
  for (let y = 2; y < H; y++) for (let x = 1; x < W; x++) if (buf[(y - 2) * W + x - 1] && !buf[y * W + x]) out[y * W + x] = cSh;
  return bufToCanvas(out, W, H);
}

function fullMake() {
  const el = document.createElement('button');
  el.type = 'button';
  el.tabIndex = -1; // (Space and Enter are the game's)
  el.style.cssText = 'position:fixed;top:0;right:0;margin:0;border:0;background:none;cursor:pointer;touch-action:none;line-height:0;-webkit-tap-highlight-color:transparent';
  // a press on it neither steers nor ends a pause, and it never takes the keyboard
  el.addEventListener('pointerdown', e => e.stopPropagation());
  el.addEventListener('mousedown', e => e.preventDefault());
  el.addEventListener('click', () => { FULL.back = false; fullSet(!fullOn()); });
  document.body.appendChild(el);
  FULL.el = el;
}

// Each frame: how much of it shows, and which way the brackets point.
function fullTick() {
  if (!fullCan()) return;
  let a = 0;
  if (PAUSE.on) a = 1;
  else if (TITLE.on && !BEACH.on && !ARCH.on && !boat.cls.space) a = fadeBy(FULL_FADE, TITLE.travel) * clamp((T - TITLE.t0) / 0.8, 0, 1);
  if (a < 0.05) a = 0;
  if (!FULL.el) { if (!a) return; fullMake(); }
  const el = FULL.el;
  if (a !== FULL.alpha) { FULL.alpha = a; el.style.opacity = a; el.style.display = a ? 'block' : 'none'; }
  if (!a) return;
  const on = fullOn(), px = SCALE / (window.devicePixelRatio || 1), key = on + '|' + px;
  if (key === FULL.key) return;
  FULL.key = key;
  const cv = fullSprite(on ? FULL_ICONS.in : FULL_ICONS.out), w = cv.width * px, h = cv.height * px;
  cv.style.cssText = `width:${w}px;height:${h}px;image-rendering:pixelated`;
  el.replaceChildren(cv);
  const edge = 5 * px; // from the corner; on a small screen the rest of a fingertip's 44px is added below and to the left
  el.style.padding = `${edge}px ${edge}px ${Math.max(edge, 44 - h - edge)}px ${Math.max(edge, 44 - w - edge)}px`;
  el.title = on ? 'Leave full screen (F)' : 'Full screen (F)';
  el.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen');
}
