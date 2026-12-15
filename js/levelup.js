'use strict';
// ---------------------------------------------------------------------------
// Level-ups. Growth is XP: every form has a level-up at each LEVEL_AT share of
// the way to its next evolution (ticks on the progress bar). Reaching one
// slows time to a stop and offers three skills (skills.js) to pick from. One
// big meal can pass several: they queue up, one picker after another. They wait
// out set pieces (and the end has none). While a picker is up, the world is
// held still as a snapshot, like the pause (main.js), and only the UI redraws.
//
//   1 / 2 / 3                       take that card
//   up / down (or W / S), Enter     move between cards and take one
//   mouse or touch                  click or tap a card
// ---------------------------------------------------------------------------

const LEVEL_AT = [0.25, 0.5, 0.75];
const PICK_ARM = 0.35;  // seconds before a picker takes input (so a held key or a stray tap can't pick)
const LV = {
  passed: 0,     // level-ups of this form already reached
  queue: 0,      // reached but not chosen yet
  level: 1,      // the player's level: 1 + skills taken
  pick: null,    // the open picker { offers, sel, t, chosen, ct, rows }
  scale: 1,      // how fast the world runs (eases to 0 while choosing)
  mouse: null,   // pointer in art pixels { x, y, moved }
  snap: null,    // the world as it stood when it stopped (a canvas)
  snapped: false,
};
const UI = {
  gold: '#ffd86a', white: '#f2fdff', pale: '#b8eef4', dim: '#7f9ad8',
  plate: '#142a6e', plateHi: '#1f3d8f', edge: '#0c1646', bevel: '#2f4f9f', pip: '#0c1646',
};

function checkLevelUps() {
  if (!POWERUPS.on || boat.cls.def === 'end') return;
  const p = growthProgress();
  while (LV.passed < LEVEL_AT.length && p >= LEVEL_AT[LV.passed]) {
    LV.passed++;
    LV.queue++;
    const L = boat.cls.len;
    if (!boat.cls.space) sparkle(boat.x, boat.y - boat.alt, 26, L * 0.5, L * 1.4); // (space draws its own)
  }
}

// A new form (or a dev jump): level-ups already behind you aren't handed out.
function syncLevelUps() {
  const p = growthProgress();
  LV.passed = LEVEL_AT.filter(f => p >= f).length;
}

// Three different skills that can still level up and work in this form.
function offerSkills(n = 3) {
  const pool = SKILLS.filter(s => lv(s.id) < SKILL_MAX && skillOn(s.id)).map(s => s.id);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}

// Not now: a set piece is playing (or the title's up), or this is the end.
function levelBusy() { return boat.cls.def === 'end' || setPieceOn(); }

function openPicker() {
  const offers = offerSkills();
  if (!offers.length) { LV.queue = 0; return; } // everything here maxed
  LV.pick = { offers, sel: 0, t: 0, chosen: -1, ct: 0, rows: [] };
}

function choose(i) {
  const P = LV.pick;
  if (!P || P.chosen >= 0 || P.t < PICK_ARM || i < 0 || i >= P.offers.length) return;
  P.sel = P.chosen = i;
  P.ct = 0;
  skillUp(P.offers[i]);
  LV.level++;
  boat.flash = 0.5;
}

// Once a frame, with real seconds. Returns how fast the world should run.
function levelUpTick(rdt) {
  if (boat.cls) checkLevelUps(); // (as well as on every meal: some forms also grow on their own, like the red giant's swell)
  if (!LV.pick && LV.queue > 0 && POWERUPS.on && !levelBusy()) openPicker();
  const P = LV.pick;
  if (P) {
    P.t += rdt;
    if (P.chosen >= 0 && (P.ct += rdt) > 0.22) {
      LV.pick = null;
      LV.queue--;
      if (LV.queue > 0) openPicker(); // (the next one straight away, on the same still world)
      if (!LV.pick) LV.snapped = false;
    }
  }
  if (LV.pick) LV.scale = Math.max(0, LV.scale - rdt / 0.22);
  else LV.scale = Math.min(1, LV.scale + rdt / 0.35);
  return LV.scale * LV.scale;
}

// ---- input (capture phase: while choosing, these keys and taps don't steer) ----------
addEventListener('keydown', e => {
  const P = LV.pick;
  if (!P || PAUSE.on) return;
  const c = e.code, n = P.offers.length;
  if (/^(Digit|Numpad)[1-9]$/.test(c)) choose(+c.slice(-1) - 1);
  else if (c === 'ArrowUp' || c === 'KeyW') { if (!e.repeat) P.sel = (P.sel + n - 1) % n; }
  else if (c === 'ArrowDown' || c === 'KeyS') { if (!e.repeat) P.sel = (P.sel + 1) % n; }
  else if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') { if (!e.repeat) choose(P.sel); }
  else return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);

function artPoint(e) {
  const k = (window.devicePixelRatio || 1) / SCALE;
  return { x: e.clientX * k, y: e.clientY * k, moved: true };
}
addEventListener('pointermove', e => { LV.mouse = artPoint(e); }, true);
// (a tap on a card doesn't steer once you're under way again; any other tap goes
// through, so a two-finger tap still pauses)
addEventListener('pointerdown', e => {
  if (!LV.pick || PAUSE.on) return;
  LV.mouse = artPoint(e);
  const i = cardAt(LV.mouse.x, LV.mouse.y);
  if (i < 0) return;
  choose(i);
  e.stopImmediatePropagation();
}, true);

function cardAt(x, y) {
  const P = LV.pick;
  if (!P) return -1;
  return P.rows.findIndex(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

// ---- drawing (main canvas, art pixels) ---------------------------------------------
function visSize() {
  const k = (window.devicePixelRatio || 1) / SCALE;
  return [Math.floor(innerWidth * k), Math.floor(innerHeight * k)];
}

function frameRect(x, y, w, h) {
  ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
}

// ---- each frame, over the world -------------------------------------------------------
// With the world stopped under a picker, draw the snapshot of it instead of the world.
function drawFrozen(now) {
  if (!LV.pick || LV.scale > 0 || !LV.snapped) return false;
  if (LV.snap.width !== canvas.width || LV.snap.height !== canvas.height) { LV.snapped = false; return false; } // (resized: draw the world once more)
  ctx.drawImage(LV.snap, 0, 0);
  drawHud();
  devTick(now);
  drawPicker();
  return true;
}

// The HUD, the dev overlay and the picker, once the world is drawn.
function drawOverlay(now) {
  if (LV.pick && LV.scale === 0 && !LV.snapped) {
    if (!LV.snap || LV.snap.width !== canvas.width || LV.snap.height !== canvas.height) LV.snap = makeCanvas(canvas.width, canvas.height);
    LV.snap.getContext('2d').drawImage(canvas, 0, 0);
    LV.snapped = true;
  }
  drawHud();
  devTick(now);
  drawPicker();
}

// The progress bar's level-up ticks, the skills you have, and the picker.
function drawHud() {
  drawWitness(); // (the flyaways, under the bar and the picker)
  drawGrowthBar();
  if (!POWERUPS.on) return; // (just the progress bar)
  const [vw, vh] = visSize();
  const t0 = growthBarTop() - 2; // (the ticks stand a couple of px proud of the bar)
  LEVEL_AT.forEach((f, i) => {
    ctx.fillStyle = i < LV.passed ? '#b8862e' : 'rgba(242,253,255,0.8)';
    ctx.fillRect(Math.round(vw * f), t0, 1, vh - t0);
  });
  drawBuild(vh);
}

// Bottom left (above the combo): an icon per skill taken, with level pips; the
// foghorn's plate fills as it recharges. Skills that don't work in this form are dimmed.
function drawBuild(vh) {
  const y = vh - 30;
  let x = 2;
  for (const id of skillOrder) {
    ctx.globalAlpha = skillOn(id) ? 1 : 0.35;
    ctx.fillStyle = 'rgba(12,22,70,0.55)';
    ctx.fillRect(x, y, 13, 13);
    if (id === 'foghorn') {
      const h = Math.round(13 * (1 - clamp(horn.t / hornPeriod(), 0, 1)));
      ctx.fillStyle = 'rgba(255,216,106,0.4)';
      ctx.fillRect(x, y + 13 - h, 13, h);
    }
    ctx.drawImage(iconSprite(id), x + 1, y + 1);
    for (let k = 0; k < SKILL_MAX; k++) {
      ctx.fillStyle = k < lv(id) ? UI.gold : 'rgba(12,22,70,0.55)';
      ctx.fillRect(x + 2 + k * 2, y + 14, 1, 1);
    }
    x += 15;
  }
  ctx.globalAlpha = 1;
}

function drawPicker() {
  const P = LV.pick, dim = 1 - LV.scale;
  if (dim > 0) {
    ctx.fillStyle = 'rgba(8,14,46,' + (0.55 * dim).toFixed(3) + ')';
    ctx.fillRect(0, 0, VW, VH);
  }
  canvas.style.cursor = '';
  if (!P) return;
  const [vw, vh] = visSize();
  const W = Math.min(vw - 16, 236), x = Math.round((vw - W) / 2), descW = W - 38;
  const rows = P.offers.map(id => {
    const L = lv(id) + 1, lines = wrapText(SKILL[id].desc(L), descW);
    return { id, L, lines, h: Math.max(32, 16 + lines.length * 7) };
  });
  const head = 26, gap = 4;
  const total = head + rows.reduce((a, r) => a + r.h, 0) + gap * (rows.length - 1);
  const y0 = Math.max(2, Math.round((vh - total) / 2));
  // hover follows the pointer
  P.rows = [];
  let y = y0 + head;
  for (const r of rows) { P.rows.push({ x: x - 8, y, w: W + 8, h: r.h }); y += r.h + gap; }
  const hover = LV.mouse ? cardAt(LV.mouse.x, LV.mouse.y) : -1;
  if (hover >= 0 && LV.mouse.moved && P.chosen < 0) P.sel = hover;
  if (LV.mouse) LV.mouse.moved = false;
  if (hover >= 0 && P.chosen < 0) canvas.style.cursor = 'pointer';

  const out = P.chosen >= 0 ? clamp(1 - P.ct / 0.22, 0, 1) : 1;
  // header
  ctx.globalAlpha = clamp(P.t / 0.15, 0, 1);
  drawText(ctx, 'LEVEL UP!', vw / 2, y0 - Math.round((1 - ctx.globalAlpha) * 6), UI.gold, 2, 'c');
  const more = LV.queue > 1 ? `  (+${LV.queue - 1} more)` : '';
  drawText(ctx, `Level ${LV.level + (P.chosen >= 0 ? 0 : 1)} - choose a skill${more}`, vw / 2, y0 + 15, UI.pale, 1, 'c');
  // the cards slide up one after another
  rows.forEach((r, i) => {
    const e = clamp((P.t - 0.05 - i * 0.07) / 0.2, 0, 1), ease = 1 - (1 - e) ** 3;
    const rx = x, ry = P.rows[i].y + Math.round((1 - ease) * 10), h = r.h;
    const sel = i === P.sel, picked = i === P.chosen;
    ctx.globalAlpha = ease * (picked ? 1 : out);
    ctx.fillStyle = UI.edge;
    ctx.fillRect(rx - 1, ry - 1, W + 2, h + 2);
    ctx.fillStyle = picked && Math.floor(P.ct * 30) % 2 === 0 ? '#3a64c0' : sel ? UI.plateHi : UI.plate;
    ctx.fillRect(rx, ry, W, h);
    ctx.fillStyle = picked ? UI.white : sel ? UI.gold : UI.bevel;
    frameRect(rx, ry, W, h);
    drawText(ctx, String(i + 1), rx - 5, ry + Math.round(h / 2) - 3, sel ? UI.gold : UI.dim, 1, 'c');
    // icon
    ctx.fillStyle = UI.edge;
    ctx.fillRect(rx + 3, ry + 3, 26, 26);
    ctx.drawImage(iconSprite(r.id, 2), rx + 5, ry + 5);
    // name, NEW!, level pips
    const nw = drawText(ctx, SKILL[r.id].name, rx + 34, ry + 5, UI.white);
    if (r.L === 1) drawText(ctx, 'new!', rx + 34 + nw + 5, ry + 5, UI.gold);
    for (let k = 0; k < SKILL_MAX; k++) {
      const px = rx + W - 5 - (SKILL_MAX - k) * 4 + 1;
      ctx.fillStyle = k < r.L - 1 ? UI.gold : k === r.L - 1 ? (Math.floor(P.t * 4) % 2 ? UI.white : UI.gold) : UI.pip;
      ctx.fillRect(px, ry + 6, 3, 3);
    }
    r.lines.forEach((ln, j) => drawText(ctx, ln, rx + 34, ry + 14 + j * 7, UI.pale));
  });
  ctx.globalAlpha = 1;
}
