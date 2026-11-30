'use strict';
// ---------------------------------------------------------------------------
// Metro skylines. Every metro's downtown is crowned by one colossal
// megastructure (a tiered arcology 1-2 km tall, with sky gardens and a
// spire) and a ring of absurdly tall towers. They are live sprites rather
// than terrain, so they rise high above the city at any zoom and sort
// properly with boats and the sky ship (which can't fly through downtown).
// ---------------------------------------------------------------------------

const SKYLINE_MAX_R = 0.8; // zoomed in further they are many screens tall: not drawn
const SKY_GARDEN = SS('#5fb24c'), SPIRE = SS('#c9cdd8');

function makeTower(kind, cx, cy, w, d, h, R) {
  const glass = kind === 'mega' || R() < 0.75;
  const t = {
    kind, cx, cy, w, d, h, x0: cx - w / 2, x1: cx + w / 2, yb: cy + d / 2,
    glass, wall: glass ? pick(R, SKY_GLASS) : pick(R, SKY_STONE), seed: (R() * 1e9) | 0,
    tiers: [], spire: 0, spr: null, sprR: 0,
  };
  if (kind === 'mega') {
    // four tiers stepping in, each roof a garden; a needle spire on top
    const fr = [0.34, 0.27, 0.22, 0.17];
    for (const f of fr) t.tiers.push({ h: h * f, inset: w * 0.1 });
    t.spire = h * 0.14;
  } else {
    const two = R() < 0.45;
    t.tiers.push({ h: h * (two ? 0.72 : 1), inset: 0 });
    if (two) t.tiers.push({ h: h * 0.28, inset: w * 0.16 });
    t.spire = R() < 0.55 ? h * (0.08 + R() * 0.1) : 0;
  }
  const total = t.tiers.reduce((a, q) => a + q.h, 0);
  t.top = t.yb - d - total - t.spire - 4; // highest screen point (world units)
  t.shadow = Math.min(h * 0.22, 260);
  return t;
}

// Generated once per metro: find its downtown cells, put the megastructure on
// the densest spot that has room, then scatter supertall towers around it.
function metroSkyline(m) {
  if (m.sky) return m.sky;
  const out = [], one = [m], { SX, SY } = CITY;
  const R0 = m.r * 0.3 + 1100, step = 64, samples = [];
  for (let y = m.y - R0; y <= m.y + R0; y += step) for (let x = m.x - R0; x <= m.x + R0; x += step) {
    const d = cityDensity(x, y, one);
    if (d < 0.66) continue;
    const bi = Math.floor(x / SX), bj = Math.floor(y / SY);
    if (cellZone(bi, bj) === Z_DOWN) samples.push({ x: (bi + 0.5) * SX, y: (bj + 0.5) * SY, d });
  }
  m.sky = out;
  if (!samples.length) return out;
  samples.sort((a, b) => b.d - a.d);
  const R = rng(ihash(Math.round(m.x), Math.round(m.y), 7950));
  const isDown = (x, y) => cellZone(Math.floor(x / SX), Math.floor(y / SY)) === Z_DOWN;
  const fits = (cx, cy, w, d) => isDown(cx, cy) && isDown(cx - w / 2, cy - d / 2) && isDown(cx + w / 2, cy - d / 2) &&
    isDown(cx - w / 2, cy + d / 2) && isDown(cx + w / 2, cy + d / 2);
  for (const c of samples.slice(0, 6)) {
    let w = 170 + R() * 110;
    while (w > 70 && !fits(c.x, c.y, w, w * 0.75)) w *= 0.82;
    if (w > 70) { out.push(makeTower('mega', c.x, c.y, w, w * 0.75, 900 + R() * 700, R)); break; }
  }
  for (const s of samples) {
    if (out.length >= 14) break;
    if (R() < 0.5) continue;
    const tw = 26 + R() * 26, td = tw * (0.7 + R() * 0.3);
    if (out.some(t => Math.abs(t.cx - s.x) < (t.w + tw) / 2 + 24 && Math.abs(t.cy - s.y) < (t.d + td) / 2 + 24)) continue;
    if (!fits(s.x, s.y, tw, td)) continue;
    const k = clamp((s.d - 0.66) / 0.34, 0, 1);
    out.push(makeTower('tall', s.x, s.y, tw, td, 220 + (160 + R() * 280) * (0.5 + k), R));
  }
  out.sort((a, b) => a.yb - b.yb);
  return out;
}

// Towers whose sprite could show in a world rect (they rise far above their base).
function skylineInRect(x0, y0, x1, y1) {
  const out = [];
  for (const m of centresNear(x0 - 3000, y0 - 3000, x1 + 3000, y1 + 4500)) {
    if (m.peak !== 1) continue; // towns have no downtown
    if (m.x + m.r * 0.3 + 1500 < x0 || m.x - m.r * 0.3 - 1500 > x1 || m.y - m.r * 0.3 - 1500 > y1 + 2600 || m.y + m.r * 0.3 + 1500 < y0) continue;
    for (const t of metroSkyline(m)) {
      if (t.x1 + t.shadow < x0 || t.x0 > x1 || t.yb < y0 || t.top > y1) continue;
      out.push(t);
    }
  }
  return out;
}

function paintTowerSprite(P, t) {
  const px = P.px;
  P.shadowRect(t.x1, t.yb - t.d + 1, t.shadow, t.d);
  let cur = { x: t.x0, y: t.yb - t.d - t.tiers[0].h, w: t.w, d: t.d };
  t.tiers.forEach((q, i) => {
    if (i > 0) {
      const m = q.inset;
      // the roof of the tier below becomes a sky garden around this one
      if (t.kind === 'mega') {
        P.rect(cur.x, cur.y, cur.w, cur.d, (a, b, iw, ih, ax, ay) => {
          if (b === ih - 1) return SKY_GARDEN.d2;
          const hv = hash01(ax, ay, 7960);
          return hv < 0.25 ? SKY_GARDEN.d1 : hv > 0.85 ? SKY_GARDEN.l1 : SKY_GARDEN.base;
        });
      }
      cur = { x: cur.x + m, y: cur.y + m - q.h, w: cur.w - 2 * m, d: cur.d - 2 * m };
    }
    skyBox(P, t, cur.x, cur.y, cur.w, cur.d, q.h);
  });
  P.outline(P_OUT);
  if (t.spire) {
    const sw = Math.max(px, cur.w * (t.kind === 'mega' ? 0.06 : 0.1)), sx = cur.x + cur.w / 2 - sw / 2, sy = cur.y + cur.d / 2;
    P.rect(sx, sy - t.spire, sw, t.spire, (i, j, iw) => i >= iw - Math.max(1, iw >> 1) ? SPIRE.d1 : SPIRE.l1);
    P.rect(sx - px, sy - t.spire - px, sw + 2 * px, Math.max(px, sw), pk('#e0473f'));
  }
}

function towerSprite(t, R) {
  if (t.sprR === R) return t.spr;
  const P = new Painter(R, t.x0 - 4, t.top, t.x1 + t.shadow + 2, t.yb + 2);
  paintTowerSprite(P, t);
  t.spr = P.sprite();
  t.sprR = R;
  return t.spr;
}

function drawTower(t, ox, oy, R) {
  const s = towerSprite(t, R);
  G.drawImage(s.cv, s.x - ox, s.y - oy);
  // aircraft warning light on the very top
  if (t.spire && ((T + (t.seed % 7)) % 1.6) < 0.5) {
    const x = Math.round((t.cx) * R) - ox, y = Math.round((t.yb - t.d / 2 - t.tiers.reduce((a, q) => a + q.h, 0) - t.spire) * R) - oy;
    G.fillStyle = 'rgba(255,90,70,0.85)';
    G.fillRect(x - 1, y - 1, 3, 3);
  }
}
