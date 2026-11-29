'use strict';
// ---------------------------------------------------------------------------
// Boot, input, camera and the render loop.
// ---------------------------------------------------------------------------

const canvas = document.getElementById('sea');
const ctx = canvas.getContext('2d', { alpha: false });
let VW = 480, VH = 270, SCALE = 4;
let T = 0, FRAME = 0;
const WIND = 5;
const cam = { x: 0, y: 0 };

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
  keys[e.code] = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('pointerdown', e => { touch.active = true; touch.x = e.clientX; touch.y = e.clientY; });
addEventListener('pointermove', e => { if (touch.active) { touch.x = e.clientX; touch.y = e.clientY; } });
addEventListener('pointerup', () => { touch.active = false; });
addEventListener('pointercancel', () => { touch.active = false; });
addEventListener('contextmenu', e => e.preventDefault());

// ---- ambient water glints --------------------------------------------------
const GLINT_SHAPES = [
  [[0, 0]],
  [[-1, 0], [0, 0], [1, 0]],
  [[-2, 1], [-1, 0], [0, 0], [1, 0], [2, 1]],
];
function drawGlints(ox, oy) {
  const G = 17;
  const gx0 = Math.floor(ox / G) - 1, gx1 = Math.floor((ox + VW) / G) + 1;
  const gy0 = Math.floor(oy / G) - 1, gy1 = Math.floor((oy + VH) / G) + 1;
  ctx.fillStyle = 'rgba(214,240,255,0.34)';
  const troughs = [];
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
    const period = 2.2 + hash01(gx, gy, 51) * 2.8;
    const life = ((T / period + hash01(gx, gy, 52)) % 1) * 2.4;
    if (life > 1) continue;
    const px = gx * G + ((hash01(gx, gy, 53) * G) | 0) + Math.round(life * 3);
    const py = gy * G + ((hash01(gx, gy, 54) * G) | 0);
    if (terrainAt(px, py) > 3) continue;
    const f = life < 0.18 ? 0 : life < 0.38 ? 1 : life < 0.68 ? 2 : life < 0.86 ? 1 : 0;
    for (const [dx, dy] of GLINT_SHAPES[f]) ctx.fillRect(px + dx - ox, py + dy - oy, 1, 1);
    if (f === 2) troughs.push(px - ox, py - oy);
  }
  ctx.fillStyle = 'rgba(10,20,70,0.16)';
  for (let i = 0; i < troughs.length; i += 2) ctx.fillRect(troughs[i] - 1, troughs[i + 1] + 1, 3, 1);
}

// ---- clouds -------------------------------------------------------------------
function drawClouds(ox, oy, shadows) {
  const C = 380;
  const shift = T * WIND;
  const qx0 = ox - shift - 200, qx1 = ox + VW - shift + 100;
  const qy0 = oy - 100, qy1 = oy + VH + 160;
  for (let cy = Math.floor(qy0 / C); cy <= Math.floor(qy1 / C); cy++) {
    for (let cx = Math.floor(qx0 / C); cx <= Math.floor(qx1 / C); cx++) {
      if (hash01(cx, cy, 81) > 0.34) continue;
      const cl = SPR.clouds[(hash01(cx, cy, 82) * SPR.clouds.length) | 0];
      const x = Math.round(cx * C + hash01(cx, cy, 83) * (C - 100) + shift) - ox;
      const y = Math.round(cy * C + hash01(cx, cy, 84) * (C - 60)) - oy;
      if (shadows) {
        ctx.globalAlpha = 0.11;
        ctx.drawImage(cl.sh, x, y);
      } else {
        ctx.globalAlpha = 0.88;
        ctx.drawImage(cl.cv, x - 34, y - 86);
      }
    }
  }
  ctx.globalAlpha = 1;
}

// ---- island live bits -------------------------------------------------------------
function drawIslandWater(dyn, ox, oy) {
  for (const b of dyn.buoys) {
    const bob = Math.sin(T * 2 + b.seed) > 0 ? 0 : 1;
    const x = Math.round(b.x) - ox, y = Math.round(b.y) - oy + bob;
    const c = b.red ? '#e0473f' : '#3fbf6a';
    ctx.fillStyle = 'rgba(12,22,70,0.25)'; ctx.fillRect(x - 1, y + 1 - bob, 4, 1);
    ctx.fillStyle = PAL.outline; ctx.fillRect(x - 1, y - 5, 4, 7); ctx.fillRect(x, y - 7, 2, 2);
    ctx.fillStyle = c; ctx.fillRect(x, y - 4, 2, 2); ctx.fillRect(x, y - 1, 2, 2);
    ctx.fillStyle = '#f7f2e8'; ctx.fillRect(x, y - 2, 2, 1);
    ctx.fillStyle = dark(c, 0.3); ctx.fillRect(x + 1, y - 4, 1, 2);
    const on = ((T + b.seed) % 2) < 0.5;
    ctx.fillStyle = on ? (b.red ? '#ffb0a0' : '#c8ffb0') : '#5a5470';
    ctx.fillRect(x, y - 6, 1, 1);
    if (on) { ctx.fillStyle = b.red ? 'rgba(255,120,100,0.35)' : 'rgba(160,255,140,0.35)'; ctx.fillRect(x - 1, y - 7, 3, 3); }
  }
  for (const b of dyn.boats) {
    const bob = Math.sin(T * 1.7 + b.seed) > 0.3 ? -1 : 0;
    if (b.kind === 'sail') drawBoatSprite(ctx, SPR.sail[b.v], SPR.sailAnchor, b.x, b.y, b.a, ox, oy, bob);
    else drawBoatSprite(ctx, SPR.motor[b.v], SPR.motorAnchor, b.x, b.y, b.a, ox, oy, bob);
  }
}

function drawIslandAir(dyn, ox, oy) {
  for (const s of dyn.smoke) {
    for (let i = 0; i < 3; i++) {
      const p = ((T * 0.45 + s.seed) % 1 + i / 3) % 1;
      const x = Math.round(s.x + p * 6 + Math.sin(p * 6 + s.seed) * 0.8) - ox;
      const y = Math.round(s.y - p * 10) - oy;
      if (p < 0.35) { ctx.fillStyle = 'rgba(244,241,238,0.9)'; ctx.fillRect(x, y, 1, 1); }
      else if (p < 0.7) { ctx.fillStyle = 'rgba(236,233,240,0.7)'; ctx.fillRect(x, y, 2, 2); }
      else { ctx.fillStyle = 'rgba(236,233,240,0.35)'; ctx.fillRect(x, y, 2, 1); }
    }
  }
  for (const m of dyn.mills) {
    const a0 = T * 1.3 + m.seed;
    const hx = Math.round(m.x) - ox, hy = Math.round(m.y) - oy;
    for (let k = 0; k < 4; k++) {
      const a = a0 + k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
      for (let t = 1; t <= 7; t++) {
        const x = hx + Math.round(ca * t), y = hy + Math.round(sa * t);
        ctx.fillStyle = PAL.outline; ctx.fillRect(x, y, 1, 1);
        if (t >= 3) {
          ctx.fillStyle = '#f7f2e8';
          ctx.fillRect(x + Math.round(-sa * 1.2), y + Math.round(ca * 1.2), 1, 1);
        }
      }
    }
    ctx.fillStyle = '#9a5639'; ctx.fillRect(hx, hy, 1, 1);
  }
  for (const f of dyn.flags) {
    const x = Math.round(f.x) - ox, y = Math.round(f.y) - oy;
    ctx.fillStyle = PAL.outline; ctx.fillRect(x, y - 5, 1, 5);
    ctx.fillStyle = f.c;
    if (Math.floor(T * 3 + f.x) % 2) { ctx.fillRect(x + 1, y - 5, 3, 2); }
    else { ctx.fillRect(x + 1, y - 5, 2, 2); ctx.fillRect(x + 3, y - 4, 1, 2); }
  }
  for (const f of dyn.fountains) {
    const x = Math.round(f.x) - ox, y = Math.round(f.y) - oy;
    const k = Math.floor(T * 6) % 3;
    ctx.fillStyle = '#e8fbff';
    ctx.fillRect(x, y - 1 - k, 1, 1 + k);
    ctx.fillStyle = '#a6ecf6';
    ctx.fillRect(x - 1 + (k & 1) * 2, y, 1, 1);
  }
  for (const l of dyn.lamps) {
    const x = Math.round(l.x) - ox, y = Math.round(l.y) - oy;
    if (l.small) {
      ctx.fillStyle = PAL.outline; ctx.fillRect(x - 1, y - 1, 3, 4);
      ctx.fillStyle = '#5a5470'; ctx.fillRect(x, y + 1, 1, 2);
      const on = ((T * 0.8 + l.seed) % 2) < 1;
      ctx.fillStyle = on ? '#fff2a0' : '#c9a84a'; ctx.fillRect(x, y, 1, 1);
      continue;
    }
    const ph = (T + l.seed) % 4;
    if (ph < 1.4) {
      const s = ph < 0.2 || ph > 1.2 ? 1 : 2;
      ctx.fillStyle = 'rgba(255,240,150,0.45)';
      ctx.fillRect(x - 2 - s, y, 5 + 2 * s, 1);
      ctx.fillRect(x, y - 2 - s, 1, 5 + 2 * s);
      ctx.fillStyle = 'rgba(255,240,150,0.3)';
      ctx.fillRect(x - 2, y - 2, 5, 5);
      ctx.fillStyle = '#fffbe0';
      ctx.fillRect(x - 1, y - 1, 3, 2);
    }
  }
}

// ---- render --------------------------------------------------------------------
let visIslands = [];

function render() {
  const ox = Math.round(cam.x - VW / 2), oy = Math.round(cam.y - VH / 2);
  const f = Math.floor((T / ANIM_PERIOD) * NF) % NF;
  const kx0 = Math.floor(ox / CS), kx1 = Math.floor((ox + VW - 1) / CS);
  const ky0 = Math.floor(oy / CS), ky1 = Math.floor((oy + VH - 1) / CS);
  for (let ky = ky0; ky <= ky1; ky++) for (let kx = kx0; kx <= kx1; kx++) {
    const c = getChunk(kx, ky);
    ctx.drawImage(c.animated ? c.frames[f] : c.frames[0], kx * CS - ox, ky * CS - oy);
  }
  drawGlints(ox, oy);

  visIslands = islandsInRect(ox - 8, oy - 8, ox + VW + 8, oy + VH + 8);
  activePiers = [];
  for (const I of visIslands) {
    const C = ensureContent(I);
    ctx.drawImage(C.canvas, C.x0 - ox, C.y0 - oy);
    for (const p of C.piers) activePiers.push(p);
  }
  for (const I of visIslands) drawIslandWater(I.content.dyn, ox, oy);
  drawWater(ctx, ox, oy);
  drawClouds(ox, oy, true);
  drawGullShadows(ctx, ox, oy);

  // boats, back to front, with island occluders re-drawn on top where needed
  const movers = npcs.map(n => ({ y: n.y, n })).concat([{ y: boat.y, n: null }]);
  movers.sort((a, b) => a.y - b.y);
  for (const m of movers) {
    const r = m.n ? drawNPC(ctx, m.n, ox, oy) : drawPlayer(ctx, ox, oy);
    reocclude(r, m.y, ox, oy);
  }

  for (const I of visIslands) drawIslandAir(I.content.dyn, ox, oy);
  drawAir(ctx, ox, oy);
  drawGulls(ctx, ox, oy);
  drawClouds(ox, oy, false);
}

function reocclude(r, by, ox, oy) {
  const [sx, sy, sw, sh] = r;
  for (const I of visIslands) {
    const C = I.content;
    for (const o of C.occl) {
      if (o.by <= by + 1) continue;
      const x = C.x0 + o.x - ox, y = C.y0 + o.y - oy;
      const ix0 = Math.max(x, sx), iy0 = Math.max(y, sy);
      const ix1 = Math.min(x + o.w, sx + sw), iy1 = Math.min(y + o.h, sy + sh);
      if (ix1 <= ix0 || iy1 <= iy0) continue;
      ctx.drawImage(C.canvas, ix0 - C.x0 + ox, iy0 - C.y0 + oy, ix1 - ix0, iy1 - iy0, ix0, iy0, ix1 - ix0, iy1 - iy0);
    }
  }
}

// Background generation: chunks and island content just outside the view.
function prefetch() {
  const t0 = performance.now();
  const ox = cam.x - VW / 2, oy = cam.y - VH / 2;
  const kx0 = Math.floor((ox - 96) / CS), kx1 = Math.floor((ox + VW + 96) / CS);
  const ky0 = Math.floor((oy - 96) / CS), ky1 = Math.floor((oy + VH + 96) / CS);
  for (let ky = ky0; ky <= ky1; ky++) for (let kx = kx0; kx <= kx1; kx++) {
    if (!chunks.has(chunkKey(kx, ky))) { getChunk(kx, ky); if (performance.now() - t0 > 5) return; }
  }
  for (const I of islandsInRect(ox - 220, oy - 220, ox + VW + 220, oy + VH + 220)) {
    if (!I.content) { ensureContent(I); if (performance.now() - t0 > 3) return; }
  }
}

function dropFarContent() {
  for (const c of cellCache.values()) for (const I of c.islands) {
    if (I.content && Math.hypot(I.cx - cam.x, I.cy - cam.y) > 1400) I.content = null;
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  T += dt;
  FRAME++;
  updateBoat(dt);
  const tx = boat.x + boat.vx * 0.55, ty = boat.y + boat.vy * 0.55;
  const k = 1 - Math.exp(-dt * 3.2);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  const ox = Math.round(cam.x - VW / 2), oy = Math.round(cam.y - VH / 2);
  updateNPCs(dt, ox, oy);
  updateGulls(dt);
  updateParts(dt);
  render();
  prefetch();
  if (FRAME % 120 === 0) { evictCaches(cam.x, cam.y); dropFarContent(); }
  requestAnimationFrame(frame);
}

function boot() {
  resize();
  buildStaticSprites();
  placeBoatAtStart();
  cam.x = boat.x; cam.y = boat.y - 20;
  requestAnimationFrame(t => { last = t; frame(t); });
}
boot();
