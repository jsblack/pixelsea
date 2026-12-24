'use strict';
// ---------------------------------------------------------------------------
// Boot, input, camera, zoom and the render loop.
//
// World units are fixed (a house is ~7 units wide). ZOOM is how many art
// pixels one world unit covers, chosen from the player's boat size: a tiny
// raft gets a close-up, a big boat sees much more of the sea. Everything is
// rasterised at the current zoom so pixels stay one consistent size.
// ---------------------------------------------------------------------------

const canvas = document.getElementById('sea');
const ctx = canvas.getContext('2d', { alpha: false });
let VW = 480, VH = 270, SCALE = 4;
let T = 0, FRAME = 0;
const WIND = 3;
const cam = { x: 0, y: 0 };
let ZOOM = 1;                       // current zoom (may be fractional mid-transition)
let RW = VW, RH = VH;               // size of the frame rendered (bigger than the screen while the planet curves)
let G = ctx, GW = VW, GH = VH;      // current render target
let zoomTr = null;
const off = makeCanvas(1, 1);
const offCtx = off.getContext('2d', { alpha: false });

(function seed() {
  const m = /[?&]seed=(\d+)/.exec(location.search);
  WORLD_SEED = m ? (+m[1] | 0) : ((Math.random() * 1e9) | 0);
})();

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const dw = Math.round(innerWidth * dpr), dh = Math.round(innerHeight * dpr);
  SCALE = Math.max(1, Math.round(Math.sqrt(dw * dh) / 330));
  VW = Math.ceil(dw / SCALE);
  VH = Math.ceil(dh / SCALE);
  canvas.width = VW;
  canvas.height = VH;
  canvas.style.width = (VW * SCALE / dpr) + 'px';
  canvas.style.height = (VH * SCALE / dpr) + 'px';
  ctx.imageSmoothingEnabled = false;
}
addEventListener('resize', resize);

addEventListener('keydown', e => {
  if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) { setPause(!PAUSE.on); e.preventDefault(); return; }
  keys[e.code] = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; setPause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });
// (a two-finger tap pauses on a phone; while paused, any tap resumes)
const fingers = new Set();
addEventListener('pointerdown', e => {
  fingers.add(e.pointerId);
  if (PAUSE.on) { setPause(false); return; }
  if (fingers.size >= 2) { setPause(true); return; }
  touch.active = true; touch.x = e.clientX; touch.y = e.clientY;
});
addEventListener('pointermove', e => { if (touch.active) { touch.x = e.clientX; touch.y = e.clientY; } });
addEventListener('pointerup', e => { fingers.delete(e.pointerId); if (!fingers.size) touch.active = false; });
addEventListener('pointercancel', e => { fingers.delete(e.pointerId); if (!fingers.size) touch.active = false; });
addEventListener('contextmenu', e => e.preventDefault());

// ---- pause ---------------------------------------------------------------------------
// P or Esc (or a two-finger tap) pauses, and so does leaving the tab or window. The last
// frame is kept and dimmed under a card in the logo's letters; nothing moves until you
// come back.
const PAUSE = { on: false, snap: null, card: null, leaving: false };
// On to another page of the game (the Archive, or the next world). Leaving hides this page, which
// would pause it, and the card would sit there until the next one came up: so it holds its last frame.
function goTo(url) {
  PAUSE.leaving = true;
  fullKeep(); // (full.js)
  location.href = url;
}
addEventListener('pageshow', e => { if (e.persisted) PAUSE.leaving = false; }); // (back again, with the back button)
function setPause(on) {
  if (PAUSE.on === on || (on && (!boat.cls || PAUSE.leaving))) return;
  PAUSE.on = on;
  for (const k in keys) keys[k] = false;
  touch.active = false;
  if (on) {
    if (!PAUSE.snap || PAUSE.snap.width !== canvas.width || PAUSE.snap.height !== canvas.height) PAUSE.snap = makeCanvas(canvas.width, canvas.height);
    PAUSE.snap.getContext('2d').drawImage(canvas, 0, 0);
  }
}
function drawPause() {
  const [visW, visH] = titleVis();
  // (the window may have changed shape since, by going full screen: the frame still fills it)
  const S = PAUSE.snap, k = Math.max(VW / S.width, VH / S.height), sw = S.width * k, sh = S.height * k;
  ctx.drawImage(S, Math.round((VW - sw) / 2), Math.round((VH - sh) / 2), Math.round(sw), Math.round(sh));
  ctx.fillStyle = 'rgba(8,14,40,0.55)';
  ctx.fillRect(0, 0, VW, VH);
  const cap = clamp(Math.round(visH * 0.12), 14, 40), key = cap + '|' + visW;
  if (!PAUSE.card || PAUSE.card.key !== key) {
    const M = logoMetrics('PAUSED', cap), D = titleDepth(cap), letters = [];
    let x = 0;
    for (const ch of 'PAUSED') { const g = logoGlyph(ch, M.s, M.sw, D); letters.push({ x, g }); x += g.w + M.gap; }
    PAUSE.card = { key, w: M.w, h: cap + D, letters, hint: hintSprite(matchMedia('(pointer: coarse)').matches ? 'tap to carry on' : 'P to carry on') };
  }
  const C = PAUSE.card, x0 = Math.round((visW - C.w) / 2), y0 = Math.round(visH * 0.38 - C.h / 2);
  for (const l of C.letters) ctx.drawImage(l.g.sh, x0 + l.x + 2, y0 + 4);
  C.letters.forEach((l, i) => ctx.drawImage(l.g.cv, x0 + l.x, y0 + (Math.sin(performance.now() / 480 - i * 0.75) > 0.25 ? 1 : 0)));
  const hx = Math.round((visW - C.hint.W) / 2), hy = y0 + C.h + Math.max(6, Math.round(cap * 0.4));
  ctx.drawImage(C.hint.sh, hx + 1, hy + 2);
  ctx.drawImage(C.hint.cv, hx, hy);
}

// Where the player is on screen (client px), set by whichever realm drew the frame, so the
// pointer steers from the player itself, not the middle of the screen (the camera leads
// the player, and frames a flyer above its shadow).
const PLAYER_SCREEN = { x: NaN, y: NaN };
function setPlayerScreen(ax, ay) {
  const dpr = window.devicePixelRatio || 1;
  PLAYER_SCREEN.x = ax * SCALE / dpr; PLAYER_SCREEN.y = ay * SCALE / dpr;
}
function pointerFromPlayer() {
  const px = Number.isFinite(PLAYER_SCREEN.x) ? PLAYER_SCREEN.x : innerWidth / 2, py = Number.isFinite(PLAYER_SCREEN.y) ? PLAYER_SCREEN.y : innerHeight / 2;
  return [touch.x - px, touch.y - py];
}

// Animate the camera to a new zoom (or jump there).
function zoomTo(to, instant, dur = 1.2) {
  if (instant) { ZOOM = to; zoomTr = null; dropZoomCaches(to); return; }
  if (Math.abs(ZOOM - to) < 1e-6) return;
  zoomTr = { from: ZOOM, to, t: 0, dur };
}

function dropZoomCaches(R) {
  dropBoatCaches();
  for (const k of [..._buoys.keys()]) if (k !== R + 'r' && k !== R + 'g') _buoys.delete(k);
  for (const k of [..._mills.keys()]) if (!k.startsWith(R + ':')) _mills.delete(k);
  for (const cl of CLOUD_SHAPES) cl.cache.clear();
}

// ---- ambient water glints --------------------------------------------------
const GLINT_SHAPES = [
  [[0, 0]],
  [[-1, 0], [0, 0], [1, 0]],
  [[-2, 1], [-1, 0], [0, 0], [1, 0], [2, 1]],
];
function drawGlints(ox, oy, R) {
  const Gw = 17 / R;
  const gx0 = Math.floor(ox / R / Gw) - 1, gx1 = Math.floor((ox + GW) / R / Gw) + 1;
  const gy0 = Math.floor(oy / R / Gw) - 1, gy1 = Math.floor((oy + GH) / R / Gw) + 1;
  G.fillStyle = 'rgba(214,240,255,0.34)';
  const troughs = [];
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
    const period = 2.2 + hash01(gx, gy, 51) * 2.8;
    const life = ((T / period + hash01(gx, gy, 52)) % 1) * 2.4;
    if (life > 1) continue;
    const wx = (gx + hash01(gx, gy, 53)) * Gw, wy = (gy + hash01(gx, gy, 54)) * Gw;
    if (terrainAt(wx, wy) > 3) continue;
    const px = Math.round(wx * R) - ox + Math.round(life * 3), py = Math.round(wy * R) - oy;
    const f = life < 0.18 ? 0 : life < 0.38 ? 1 : life < 0.68 ? 2 : life < 0.86 ? 1 : 0;
    for (const [dx, dy] of GLINT_SHAPES[f]) G.fillRect(px + dx, py + dy, 1, 1);
    if (f === 2) troughs.push(px, py);
  }
  G.fillStyle = 'rgba(10,20,70,0.16)';
  for (let i = 0; i < troughs.length; i += 2) G.fillRect(troughs[i] - 1, troughs[i + 1] + 1, 3, 1);
}

// ---- clouds (world-scale; bodies only show when zoomed out) -------------------
// Clouds sit on a 380-unit grid and drift with the wind. (wx, wy) is the
// top-left of a cloud's shadow; its body floats up and to the left of it.
// The sky ship can eat them (growth/weather.js), so each has an id.
function forEachCloud(x0, y0, x1, y1, fn) {
  const C = 380, shift = T * WIND;
  for (let cy = Math.floor((y0 - 140) / C); cy <= Math.floor((y1 + 100) / C); cy++) {
    for (let cx = Math.floor((x0 - shift - 160) / C); cx <= Math.floor((x1 - shift + 60) / C); cx++) {
      if (hash01(cx, cy, 81) > 0.34) continue;
      const id = 'cl' + cx + ',' + cy;
      if (GONE.has(id)) continue;
      const cl = CLOUD_SHAPES[(hash01(cx, cy, 82) * CLOUD_SHAPES.length) | 0];
      fn(id, cl, cx * C + hash01(cx, cy, 83) * (C - 100) + shift, cy * C + hash01(cx, cy, 84) * (C - 60));
    }
  }
}

const CLOUD_FIT = 106; // the widest cloud, for the fade-out rule
function drawClouds(ox, oy, R, shadows) {
  if (!shadows && R > 2) return;
  if (smallFade(CLOUD_FIT) <= 0) return; // far below and long gone
  const k = shadows ? Math.ceil(R / 3) : 1, Rs = R / k;
  forEachCloud(ox / R, oy / R, (ox + GW) / R, (oy + GH) / R, (id, cl, wx, wy) => {
    const s = cloudSprite(cl, Rs);
    if (shadows) {
      G.globalAlpha = 0.11;
      G.drawImage(s.sh, Math.round(wx * R) - ox, Math.round(wy * R) - oy, s.sh.width * k, s.sh.height * k);
    } else {
      G.globalAlpha = 0.88;
      G.drawImage(s.cv, Math.round((wx - 34) * R) - ox, Math.round((wy - 86) * R) - oy);
    }
  });
  G.globalAlpha = 1;
}

// ---- island live bits -------------------------------------------------------
function drawBuoy(b, ox, oy, R) {
  const bob = Math.sin(T * 2 + b.seed) > 0 ? 0 : 1;
  const s = buoySprite(R, b.red);
  const x = Math.round(b.x * R) - ox, y = Math.round(b.y * R) - oy + bob;
  G.fillStyle = 'rgba(12,22,70,0.25)';
  G.fillRect(x - Math.round(R * 0.8), y + 1 - bob, Math.max(4, Math.round(R * 2)), Math.max(1, Math.round(R * 0.4)));
  G.drawImage(s.cv, x + s.x, y + s.y);
  const on = ((T + b.seed) % 2) < 0.5, bk = BUOY_K(R);
  const lx = Math.round((b.x - 0.15 * bk) * R) - ox, ly = Math.round((b.y - 3.9 * bk) * R) - oy + bob, ls = Math.max(1, Math.round(R * 0.35));
  G.fillStyle = on ? (b.red ? '#ffb0a0' : '#c8ffb0') : '#5a5470';
  G.fillRect(lx, ly, ls, ls);
  if (on) {
    const gr = Math.max(1, Math.round(R * 0.6));
    G.fillStyle = b.red ? 'rgba(255,120,100,0.35)' : 'rgba(160,255,140,0.35)';
    G.fillRect(lx - gr, ly - gr, ls + gr * 2, ls + gr * 2);
  }
}

function drawIslandAir(dyn, ox, oy, R) {
  for (const s of dyn.smoke) {
    for (let i = 0; i < 3; i++) {
      const p = ((T * 0.45 + s.seed) % 1 + i / 3) % 1;
      const r = Math.round((p < 0.35 ? 0.3 : p < 0.7 ? 0.55 : 0.7) * R);
      G.globalAlpha = p < 0.35 ? 0.9 : p < 0.7 ? 0.7 : 0.35;
      G.drawImage(puffSprite(r), Math.round((s.x + p * 4 + Math.sin(p * 6 + s.seed) * 0.5) * R) - ox - r, Math.round((s.y - p * 6) * R) - oy - r);
    }
  }
  G.globalAlpha = 1;
  for (const m of dyn.mills) {
    const a = (T * 1.3 + m.seed) % (Math.PI / 2);
    const s = millSprite(R, Math.floor(a / (Math.PI / 2) * MILL_STEPS) % MILL_STEPS);
    G.drawImage(s.cv, Math.round(m.x * R) - ox + s.x, Math.round(m.y * R) - oy + s.y);
  }
  for (const f of dyn.flags) {
    const x = Math.round(f.x * R) - ox, y = Math.round(f.y * R) - oy;
    const ph = Math.max(1, Math.round(4 * R)), pw = Math.max(1, Math.round(R * 0.2));
    G.fillStyle = PAL.outline;
    G.fillRect(x, y - ph, pw, ph);
    G.fillStyle = f.c;
    if (R < 3) {
      if (Math.floor(T * 3 + f.x) % 2) G.fillRect(x + 1, y - 5, 3, 2);
      else { G.fillRect(x + 1, y - 5, 2, 2); G.fillRect(x + 3, y - 4, 1, 2); }
    } else {
      const fw = Math.round(2.6 * R), fh = Math.round(1.7 * R), amp = R * 0.22;
      for (let i = 0; i < fw; i++) {
        const dy = Math.round(Math.sin(T * 7 - i * 0.5 / R * 3) * amp * (i / fw));
        G.fillStyle = i === fw - 1 || (i & 3) === 0 ? dark(f.c, 0.15) : f.c;
        G.fillRect(x + pw + i, y - ph + dy, 1, fh);
      }
    }
  }
  for (const f of dyn.fountains) {
    const x = Math.round(f.x * R) - ox, y = Math.round(f.y * R) - oy;
    const k = Math.floor(T * 6) % 3, u = Math.max(1, Math.round(R * 0.6)), w = Math.max(1, Math.round(R * 0.3));
    G.fillStyle = '#e8fbff';
    G.fillRect(x - (w >> 1), y - u * (1 + k), w, u * (1 + k));
    G.fillStyle = '#a6ecf6';
    G.fillRect(x - u + (k & 1) * 2 * u, y - (k === 2 ? u : 0), w, w);
  }
  for (const l of dyn.lamps) {
    if (l.id && GONE.has(l.id)) continue;
    const x = Math.round(l.x * R) - ox, y = Math.round(l.y * R) - oy;
    if (l.small) {
      const on = ((T * 0.8 + l.seed) % 2) < 1;
      if (R < 3) {
        G.fillStyle = PAL.outline; G.fillRect(x - 1, y - 1, 3, 4);
        G.fillStyle = '#5a5470'; G.fillRect(x, y + 1, 1, 2);
        G.fillStyle = on ? '#fff2a0' : '#c9a84a'; G.fillRect(x, y, 1, 1);
        continue;
      }
      // lamp post: thin post, glass lantern with a cap, glow when lit
      const pw = Math.max(1, Math.round(R * 0.2)), ph = Math.round(R * 2.6), lw = Math.round(R * 0.7), lh = Math.round(R * 0.8);
      const bx = x - (pw >> 1), top = y - ph;
      G.fillStyle = PAL.outline; G.fillRect(bx - 1, top, pw + 2, ph + 1);
      G.fillStyle = '#5a5470'; G.fillRect(bx, top, pw, ph);
      G.fillStyle = PAL.outline; G.fillRect(x - (lw >> 1) - 1, top - lh - 1, lw + 2, lh + 2);
      G.fillStyle = on ? '#fff2a0' : '#c9a84a'; G.fillRect(x - (lw >> 1), top - lh, lw, lh);
      G.fillStyle = PAL.outline; G.fillRect(x - (lw >> 1) - 1, top - lh - 2, lw + 2, 2);
      if (on) { G.fillStyle = 'rgba(255,240,150,0.25)'; G.fillRect(x - lw, top - lh - (lw >> 1), lw * 2, lh + lw); }
      continue;
    }
    const ph = (T + l.seed) % 4;
    if (ph < 1.4) {
      const s = ph < 0.2 || ph > 1.2 ? 1 : 2, u = Math.max(1, R);
      G.fillStyle = 'rgba(255,240,150,0.45)';
      G.fillRect(x - (2 + s) * u, y, (5 + 2 * s) * u, u);
      G.fillRect(x, y - (2 + s) * u, u, (5 + 2 * s) * u);
      G.fillStyle = 'rgba(255,240,150,0.3)';
      G.fillRect(x - 2 * u, y - 2 * u, 5 * u, 5 * u);
      G.fillStyle = '#fffbe0';
      G.fillRect(x - u, y - u, 3 * u, 2 * u);
    }
  }
}

// ---- render ------------------------------------------------------------------------
let visIslands = [];
let viewOx = 0, viewOy = 0; // pixel origin of the frame being drawn
function lastViewOx() { return viewOx; }
function lastViewOy() { return viewOy; }
let visContents = []; // island contents plus continent city tiles in view

function render(target, w, h, R) {
  G = target; GW = w; GH = h; RZ = R;
  // The view is anchored on the player's own pixel, so the player and the world
  // always move together in whole pixels (rounding them separately makes the
  // player flicker a pixel against the ground every frame).
  const px = boat.x, py = boat.y - boat.alt;
  const ox = Math.round(px * R) - Math.round((px - cam.x) * R + w / 2);
  const oy = Math.round(py * R) - Math.round((py - cam.y) * R + h / 2);
  viewOx = ox; viewOy = oy;
  const f = Math.floor((T / ANIM_PERIOD) * NF) % NF;
  const kx0 = Math.floor(ox / CS), kx1 = Math.floor((ox + w - 1) / CS);
  const ky0 = Math.floor(oy / CS), ky1 = Math.floor((oy + h - 1) / CS);
  for (let ky = ky0; ky <= ky1; ky++) for (let kx = kx0; kx <= kx1; kx++) {
    const c = getChunk(R, kx, ky);
    G.drawImage(c.animated ? c.frames[f] : c.frames[0], kx * CS - ox, ky * CS - oy);
  }
  drawGlints(ox, oy, R);
  drawFish(ox, oy, R);

  const vx0 = ox / R, vy0 = oy / R, vx1 = (ox + w) / R, vy1 = (oy + h) / R;
  visIslands = R < ISLAND_TERRAIN_R ? [] : islandsInRect(vx0 - 4, vy0 - 4, vx1 + 4, vy1 + 4).filter(I => islandShown(I, R));
  // zoomed far out, islands and cities are terrain only (their buildings and harbour life are too small to matter)
  visContents = R < ISLAND_LOD ? [] : visIslands.map(ensureContent);
  if (R >= CITY_LOD && continentNear(vx0, vy0, vx1, vy1)) for (const t of tilesInRect(vx0 - 4, vy0 - 4, vx1 + 4, vy1 + 4)) visContents.push(t);
  activePiers = [];
  activeObstacles = [];
  const list = [];
  for (const C of visContents) {
    if (!boat.cls.fly) {
      for (const p of livePiers(C)) activePiers.push(p);
      for (const o of obstaclesOf(C)) activeObstacles.push(o);
    }
    for (const o of C.objs) {
      if (o.wx1 + 2 < vx0 || o.wx0 - 2 > vx1 || o.wy1 + 2 < vy0 || o.wy0 - 2 > vy1) continue;
      if (o.capt && GONE.has(o.capt.id)) continue;
      const a = o.capt ? smallFade(o.capt.fit) : 1;
      if (a <= 0) continue;
      list.push({ y: o.by, d: () => { const s = objSprite(C, o, R); G.globalAlpha = a; G.drawImage(s.cv, s.x - ox, s.y - oy); G.globalAlpha = 1; } });
    }
    const ab = smallFade(3);
    if (ab > 0) for (const b of C.dyn.buoys) if (!GONE.has(b.id)) list.push({ y: b.y, d: () => { G.globalAlpha = ab; drawBuoy(b, ox, oy, R); G.globalAlpha = 1; } });
    for (const b of C.dyn.boats) {
      if (GONE.has(b.id)) continue;
      const def = BOAT_DEFS[(b.kind === 'sail' ? 'sail' : 'motor') + b.v];
      const bob = Math.sin(T * 1.7 + b.seed) > 0.3 ? -1 : 0;
      list.push({ y: b.y, d: () => drawBoatDef(def, b.x, b.y, b.a, ox, oy, R, bob) });
    }
  }
  if (smallFade(1.7) > 0) for (const p of partsInRect(vx0 - 2, vy0 - 2, vx1 + 2, vy1 + 2)) list.push({ y: p.y, d: () => drawPart(p, ox, oy, R) });
  for (const n of npcs) list.push({ y: n.y, d: () => drawNPC(n, ox, oy, R) });
  fishFins(list, ox, oy, R);
  jackWorldList(list, ox, oy, R);
  const flying = boat.cls.fly || boat.alt > 0.5;
  if (!flying) list.push({ y: boat.y, d: () => drawPlayer(ox, oy, R) });
  // downtown megastructures and supertall towers: sorted with everything on the
  // ground, except that the ones in front of a flyer are drawn over it
  const front = [];
  if (R <= SKYLINE_MAX_R && continentNear(vx0, vy0, vx1, vy1)) {
    for (const t of skylineInRect(vx0, vy0, vx1, vy1)) {
      if (flying && t.yb > boat.y) front.push(t);
      else list.push({ y: t.yb, d: () => drawTower(t, ox, oy, R) });
    }
  }
  list.sort((a, b) => a.y - b.y);

  drawWater(ox, oy, R);
  drawClouds(ox, oy, R, true);
  drawGullShadows(ox, oy, R);
  drawSkyShadows(ox, oy, R);
  drawWeatherGround(ox, oy, R);
  drawSkillsGround(ox, oy, R);
  for (const it of list) it.d();
  drawSuctionGround(ox, oy, R);
  if (flying) drawPlayerShadow(ox, oy, R);
  drawAbsorbing(ox, oy, R);
  for (const C of visContents) drawIslandAir(C.dyn, ox, oy, R);
  drawAir(ox, oy, R);
  drawGulls(ox, oy, R);
  drawBalloons();
  drawPlanes(true);
  drawAirTraffic(ox, oy, R);
  drawJackAir(ox, oy, R);
  // once the sky ship flies above cloud height, the clouds pass beneath it
  const overClouds = flying && boat.alt > 90;
  if (overClouds) drawClouds(ox, oy, R, false);
  drawSuctionAir(ox, oy, R);
  if (flying) drawFlyer(ox, oy, R);
  drawSkillsAir(ox, oy, R);
  for (const t of front) drawTower(t, ox, oy, R);
  const stormy = drawStorms(ox, oy, R);
  // hidden behind a tower or a storm: show a ghost of the ship so it's never lost
  if (flying && (stormy || front.some(t => t.x0 < boat.x + boat.len / 2 && t.x1 > boat.x - boat.len / 2 && t.top < boat.y - boat.alt + boat.len / 2))) {
    G.globalAlpha = 0.35;
    drawFlyer(ox, oy, R);
    G.globalAlpha = 1;
  }
  if (!overClouds) drawClouds(ox, oy, R, false);
  drawPlanes(false);
  lastView = { ox, oy, R, g: target, w, h };
}

// Are all terrain chunks covering the view at zoom R already built?
function zoomReady(R) {
  const ox = cam.x * R - RW / 2, oy = cam.y * R - RH / 2;
  for (let ky = Math.floor(oy / CS); ky <= Math.floor((oy + RH) / CS); ky++)
    for (let kx = Math.floor(ox / CS); kx <= Math.floor((ox + RW) / CS); kx++)
      if (!chunks.has(chunkKey(R, kx, ky))) return false;
  return true;
}

// Background generation: chunks, island layouts and object sprites just outside the view.
function prefetch(R, budget = 5) {
  const t0 = performance.now();
  const ox = cam.x * R - RW / 2, oy = cam.y * R - RH / 2, m = 96;
  const kx0 = Math.floor((ox - m) / CS), kx1 = Math.floor((ox + RW + m) / CS);
  const ky0 = Math.floor((oy - m) / CS), ky1 = Math.floor((oy + RH + m) / CS);
  for (let ky = ky0; ky <= ky1; ky++) for (let kx = kx0; kx <= kx1; kx++) {
    if (!chunks.has(chunkKey(R, kx, ky))) { getChunk(R, kx, ky); if (performance.now() - t0 > budget) return; }
  }
  const mw = 160 / R + 40;
  const vx0 = ox / R - mw, vy0 = oy / R - mw, vx1 = (ox + VW) / R + mw, vy1 = (oy + VH) / R + mw;
  if (R < ISLAND_LOD) return;
  for (const I of islandsInRect(vx0, vy0, vx1, vy1)) {
    if (!I.content) { ensureContent(I); if (performance.now() - t0 > 3) return; }
    const C = I.content, near = 60 / R + 6;
    for (const o of C.objs) {
      if (o.sprR === R) continue;
      if (o.wx1 < vx0 + mw - near || o.wx0 > vx1 - mw + near || o.wy1 < vy0 + mw - near || o.wy0 > vy1 - mw + near) continue;
      objSprite(C, o, R);
      if (performance.now() - t0 > 4) return;
    }
  }
}

function dropFarContent() {
  const far = Math.max(1400, 1400 / ZOOM * 3);
  for (const c of cellCache.values()) for (const I of c.islands) {
    if (I.content && Math.hypot(I.cx - cam.x, I.cy - cam.y) > far) I.content = null;
  }
}

// After a run ends (web.js) the new world opens on a beach: white fading to sand and soft
// waves, a minute of nothing but the shore, then a raft drifts in and the game begins.
const BEACH = { on: /[?&]beach=1/.test(location.search), t: 0, cx: 0, cy: 0, fx: 0, fy: 0, tx: 0, ty: 0 };
const BEACH_T = 60;
function beachStart() {
  // a stretch of the home island's shore away from its harbour: walk out from the middle to the water
  const I = getCell(0, 0).islands[0], a = Math.atan2(I.cy - boat.y, I.cx - boat.x) + (hash01(1, 2, 9800) - 0.5);
  let best = null;
  for (let k = 0; k < 16 && !best; k++) {
    const b = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.25, dx = Math.cos(b), dy = Math.sin(b);
    let r = 0;
    while (r < 800 && fieldPoint(I.cx + dx * r, I.cy + dy * r) > -0.05) r += 0.5;
    if (r < 800 && r > 6) best = { x: I.cx + dx * r, y: I.cy + dy * r, dx, dy };
  }
  if (!best) { BEACH.on = false; return; }
  BEACH.cx = best.x + best.dx * 3; BEACH.cy = best.y + best.dy * 3;           // the camera: the shore, a little out to sea
  BEACH.fx = best.x + best.dx * 34; BEACH.fy = best.y + best.dy * 34;         // the raft, far out
  BEACH.tx = best.x + best.dx * 2.2; BEACH.ty = best.y + best.dy * 2.2;       // ...drifting up to the shore
  boat.x = BEACH.fx; boat.y = BEACH.fy; boat.a = Math.atan2(-best.dy, -best.dx); boat.vx = boat.vy = 0;
  cam.x = BEACH.cx; cam.y = BEACH.cy;
}
function beachStep(dt) {
  BEACH.t += dt;
  const e = smooth01(40, BEACH_T, BEACH.t), q = 1 - (1 - e) * (1 - e); // it drifts in over the last twenty seconds, slowing
  boat.x = BEACH.fx + (BEACH.tx - BEACH.fx) * q + Math.sin(BEACH.t * 0.9) * 0.15; boat.y = BEACH.fy + (BEACH.ty - BEACH.fy) * q; boat.vx = boat.vy = 0;
  cam.x = BEACH.cx; cam.y = BEACH.cy;
  if (BEACH.t >= BEACH_T) { BEACH.on = false; history.replaceState(null, '', location.pathname + location.search.replace(/[?&]beach=1/, '')); }
}

// A new run, straight out of the singularity (climb.js): it opens out of white.
const WHITE = { t: -1 };
try { if (!ARCH.on && sessionStorage.getItem('bob.white')) { sessionStorage.removeItem('bob.white'); WHITE.t = 0; } } catch (e) { /* (no storage) */ }

let last = performance.now();
function frame(now) {
  const rdt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  fullTick(); // (the full screen button: full.js)
  if (PAUSE.on) { drawPause(); requestAnimationFrame(frame); return; } // (nothing moves; T stands still)
  if (ARCH.on) { archFrame(rdt, now); requestAnimationFrame(frame); return; } // after the end: the Archive (archive.js)
  // choosing a level-up: the world slows to a stop, then holds still under the cards (levelup.js)
  const dt = rdt * levelUpTick(rdt);
  if (drawFrozen(now)) { requestAnimationFrame(frame); return; }
  T += dt;
  FRAME++;
  SPRITE_BUDGET = ZOOM > 3 ? 1 : 2;
  updateCombo(dt);
  witnessUpdate(dt); // (the record, the rumour and the flyaways: record.js, witness.js)
  if (!boat.cls.space || boat.cls.space === 'orbit') setPlayerScreen(VW / 2 + (boat.x - cam.x) * ZOOM, VH / 2 + (boat.y - boat.alt - cam.y) * ZOOM); // (the other realms set it as they draw you)
  if (boat.cls.space) { // in space: its own update and drawing (orbit: space.js, the planet in 3D: wreck.js, the star system: sol.js, the galaxy: hole.js, the end: web.js)
    ({ orbit: spaceFrame, core: wreckFrame, sol: solFrame, galaxy: holeFrame, web: webFrame })[boat.cls.space](dt);
    jackUpdate(dt);
    drawJackEdge();
    drawOverlay(now);
    requestAnimationFrame(frame);
    return;
  }
  updateBoat(dt);
  if (BEACH.on) beachStep(dt);
  // look ahead, keep a flyer and its shadow in view (the floating island's body towers far
  // above its shadow), and leave room for the title card
  const lift = boat.cls.def === 'isle' ? boat.alt + boat.cls.deck * 0.4 : boat.alt * 0.6;
  const leadY = boat.vy * 0.55;
  const tx = boat.x + boat.vx * 0.55, ty = boat.y + leadY - lift + titleCamShift(leadY);
  const k = BEACH.on ? 0 : 1 - Math.exp(-dt * 3.2);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;

  updateAbsorbing(dt);
  stepZoom(dt, false);
  if (boat.cls.def === 'isle') globeTick(); // the planet's map, filled in a little each frame for the orbit realm
  updateNPCs(dt);
  shoveParts(dt); // (the boats shove the floating wreckage aside: growth.js)
  updateFish(dt);
  updateSky(dt);
  updateWeather(dt);
  updateGulls(dt);
  updateParts(dt);
  updateSuction(dt);
  updateFloods(dt);
  updateMoon(dt);
  updateTitle(dt);
  jackUpdate(dt);
  updateLandfall(dt);
  if (boat.cls.space) { requestAnimationFrame(frame); return; } // just handed over to orbit: draw it next frame
  // high enough up, the world is drawn flat into a bigger frame and warped onto the planet's curve
  const curved = planetFrame(VW, VH), tg = curved ? curved.g : ctx;
  RW = curved ? curved.fw : VW; RH = curved ? curved.fh : VH;
  if (!zoomTr) {
    render(tg, RW, RH, ZOOM);
    prefetch(ZOOM);
  } else {
    // mid-zoom: render at the coarser of the two zooms and scale it up
    const Rl = Math.min(zoomTr.from, zoomTr.to), s = ZOOM / Rl;
    const w = Math.ceil(RW / s) + 2, h = Math.ceil(RH / s) + 2;
    if (off.width !== w || off.height !== h) { off.width = w; off.height = h; offCtx.imageSmoothingEnabled = false; }
    render(offCtx, w, h, Rl);
    tg.drawImage(off, 0, 0, w, h, RW / 2 - (w * s) / 2, RH / 2 - (h * s) / 2, w * s, h * s);
    prefetch(zoomTr.to);
  }
  if (curved) { planetWarp(); drawMoonPass(); }
  if (BEACH.on && BEACH.t < 6) { ctx.fillStyle = `rgba(255,255,255,${(1 - smooth01(0.3, 6, BEACH.t)).toFixed(3)})`; ctx.fillRect(0, 0, VW, VH); } // out of the white
  drawJackEdge();
  drawLandfall();
  drawTitle();
  if (WHITE.t >= 0) { const a = 1 - smooth01(0.2, 4, (WHITE.t += rdt)); if (a > 0) { ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; ctx.fillRect(0, 0, VW, VH); } else WHITE.t = -1; } // (out of the white you climbed into: climb.js)
  drawOverlay(now);
  if (FRAME % 120 === 0) { evictCaches(cam.x, cam.y); evictTiles(cam.x, cam.y, Math.max(1200, 600 / ZOOM + 600)); dropFarContent(); pruneBoatCaches(); }
  requestAnimationFrame(frame);
}

// Outgrew the view: warm up the next zoom in the background (not needed in
// orbit), then animate to it.
function stepZoom(dt, space, k = 1) {
  const want = zoomFor(boat.len) * k;
  if (!zoomTr && want !== ZOOM) {
    if (space || zoomReady(want)) zoomTo(want, false, 1.2);
    else prefetch(want, 8);
  }
  if (zoomTr) {
    zoomTr.t += dt;
    const p = Math.min(1, zoomTr.t / zoomTr.dur), e = p < 0.5 ? 2 * p * p : 1 - ((-2 * p + 2) ** 2) / 2;
    ZOOM = Math.exp(Math.log(zoomTr.from) + (Math.log(zoomTr.to) - Math.log(zoomTr.from)) * e);
    if (p >= 1) { ZOOM = zoomTr.to; zoomTr = null; dropZoomCaches(ZOOM); }
  }
}

function boot() {
  resize();
  // ?boat=raft|tug|ship starts at that stage (handy for trying later forms)
  const m = /[?&]boat=(\w+)/.exec(location.search);
  const st = m ? STAGES.findIndex(S => S.def === m[1]) : -1;
  setStage(Math.max(0, st));
  if (ARCH.on) { archInit(); requestAnimationFrame(t => { last = t; frame(t); }); return; } // (the record stays as the run left it)
  recordStart();
  zoomTo(zoomFor(boat.len), true);
  if (!boat.cls.space) { placeBoatAtStart(); cam.x = boat.x; cam.y = boat.y + Math.min(-20 / ZOOM, titleCamShift(0)); }
  if (BEACH.on) { if (boat.cls.def === 'raft') beachStart(); else BEACH.on = false; }
  requestAnimationFrame(t => { last = t; frame(t); });
}
boot();
