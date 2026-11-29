'use strict';
// ---------------------------------------------------------------------------
// Island art. Every painter draws in world units onto a Painter, so the same
// code produces the chunky 1x look and, when the camera is zoomed in on a
// small boat, a detailed version (window frames, roof tiles, cobbles, leaf
// clumps...) with the same crisp 1px outline.
// ---------------------------------------------------------------------------

const TREE_OUT = pk('#22382c'), PINE_OUT = pk('#1f3329');
const GLASS = SS('#3d5488'), GLASS_LIT = SS('#ffd97a'), SHOPGLASS = SS('#8fc3e8');
const DOOR = SS('#6b4636'), KNOB = pk('#f0c15a'), CREAM = SS('#fbf6ea');
const WOOD = SS('#b67a45'), TRUNK = SS('#8a5a3a'), STONE = SS('#b3a999');
const DARKM = pk('#4a4560'), ANT = pk('#5a5470'), RED = pk('#e0473f');

// ---- building parts ------------------------------------------------------------
function paintWindow(P, x, y, lit, WS, h = 1) {
  const G = lit ? GLASS_LIT : GLASS;
  if (P.R < 3) { P.rect(x, y, 1, h, G.base); return; }
  const R = P.R, fr = WS.l3;
  P.rect(x, y, 1, h, (i, j, iw, ih) => {
    if (i === 0 || j === 0 || i === iw - 1 || j === ih - 1) return fr;
    if (R >= 6 && (i === (iw >> 1) || j === (ih >> 1))) return fr;
    if (i + j <= 1 + (iw >> 2)) return G.l2;
    return j > ih * 0.6 ? G.d1 : G.base;
  });
  P.rect(x - P.px, y + h, 1 + 2 * P.px, P.px, WS.d2);
}

function paintDoor(P, x, y) {
  if (P.R < 3) { P.rect(x, y, 1, 2, DOOR.base); return; }
  const R = P.R;
  P.rect(x, y, 1, 2, (i, j, iw, ih) => {
    if (i === 0 || i === iw - 1 || j === 0) return DOOR.d2;
    if (i === iw - 3 && j === (ih >> 1) + 1) return KNOB;
    if (R >= 5 && i > 1 && i < iw - 2 && (j === Math.floor(ih * 0.33) || j === Math.floor(ih * 0.66))) return DOOR.d1;
    return i < iw / 2 ? DOOR.l1 : DOOR.base;
  });
}

function paintAwning(P, x, y, w, col) {
  const A = SS(col), R = P.R, sw = Math.max(1, Math.round(R * 0.5));
  P.rect(x, y, w, 1, (i, j, iw, ih) => {
    const st = Math.floor(i / sw) & 1;
    if (R >= 3 && j === ih - 1 && i % sw === 0) return 0;
    if (R >= 3 && j === 0) return st ? CREAM.l1 : A.l1;
    return st ? CREAM.base : A.base;
  });
}

function paintWallOpenings(P, b, yw, yb, WS, shop) {
  const rr = rng(b.seed || 1);
  const { x, w } = b;
  const doorX = x + ((w - 1) >> 1);
  for (let r = yw + 1; r <= yb - 2; r += 2) {
    for (let c = x + 1; c < x + w - 1; c += 2) {
      if (r >= yb - 2 && Math.abs(c - doorX) < 1) continue;
      if (shop && r >= yb - 3) continue;
      paintWindow(P, c, r, rr() < 0.12, WS);
    }
  }
  if (shop) {
    paintAwning(P, x, yb - 3, w, b.awning);
    const R = P.R;
    P.rect(x + 1, yb - 2, w - 2, 1, (i, j, iw, ih, ax) => {
      if (R < 3) return SHOPGLASS.base;
      if (j === 0 || i % Math.max(3, Math.round(R * 1.2)) === 0) return WS.l3;
      if (j > ih * 0.55) return hash01(ax, 3, 77) < 0.5 ? pk(PAL.roofs[(hash01(ax, 4, 78) * PAL.roofs.length) | 0]) : SHOPGLASS.d1;
      return i + j < 3 ? SHOPGLASS.l2 : SHOPGLASS.base;
    });
  }
  paintDoor(P, doorX, yb - 2);
}

function roofFn(RS, R) {
  if (R < 3) {
    return (i, j, iw, ih) => {
      if (j === 0) return RS.l2;
      if (j === 1 && ih >= 5) return RS.l1;
      if (j === ih - 1) return RS.d2;
      if (j > 1 && (j & 1) === 0 && ((i + ((j >> 1) & 1)) & 1) === 0) return RS.d1;
      return RS.base;
    };
  }
  const th = Math.max(2, Math.round(R * 0.42)), tw = Math.max(3, Math.round(R * 0.7));
  return (i, j, iw, ih) => {
    const back = Math.max(2, Math.round(ih * 0.28));
    if (j === ih - 1) return RS.d3;
    if (j < back) return j === back - 1 ? RS.l3 : (j === 0 ? RS.l1 : RS.l2);
    const jj = j - back, row = Math.floor(jj / th), jr = jj - row * th;
    if (jr === th - 1) return RS.d2;
    if ((i + (row & 1) * (tw >> 1)) % tw === 0) return RS.d1;
    return RS.base;
  };
}

function paintChimney(P, x, y) {
  const R = P.R, B = SS('#b85c48'), course = Math.max(2, Math.round(R * 0.3));
  P.rect(x, y, 1, 2, (i, j, iw) => {
    if (R < 3) return B.base;
    if (j < Math.max(1, Math.round(R * 0.25))) return B.d2;
    if (j % course === 0 || (i + ((Math.floor(j / course) & 1) ? course : 0)) % (course * 2) === 0) return B.d1;
    return i >= iw - Math.max(1, R >> 2) ? B.d1 : B.base;
  });
}

function paintGable(P, b) {
  const R = P.R, hi = R >= 3;
  const { x, y, w, d, hgt } = b;
  const yw = y + d, yb = yw + hgt;
  const WS = SS(b.wall), RS = SS(b.roof);
  P.shadowRect(x + w, yw + 1, 2, hgt);
  P.shadowRect(x + 1, yb, w + 2, 1);
  const shadeW = Math.max(1, Math.round(R * 0.35)), eaveH = Math.max(1, Math.round(R * 0.4));
  const sid = Math.max(3, Math.round(R * 0.55));
  P.rect(x, yw, w, hgt, (i, j, iw) => {
    if (i >= iw - shadeW) return WS.d1;
    if (j < eaveH) return WS.d2;
    if (hi && b.siding && j % sid === 0) return WS.d1;
    return WS.base;
  });
  paintWallOpenings(P, b, yw, yb, WS, b.awning && hgt >= 5);
  const ov = hi ? 0.5 : 1;
  P.rect(x - ov, y, w + 2 * ov, d, roofFn(RS, R));
  if (b.chimney !== undefined) paintChimney(P, b.chimney, y - 1);
  P.outline(P_OUT);
}

function paintFlat(P, b) {
  const R = P.R, hi = R >= 3, px = P.px;
  const { x, y, w, d, hgt } = b;
  const rr = rng((b.seed || 1) + 5);
  const yw = y + d, yb = yw + hgt;
  P.shadowRect(x + w, y + 1, 2, d + hgt);
  P.shadowRect(x + 1, yb, w + 1, 1);
  const RC = SS(mix(b.roof, '#b8b3c9', 0.75)), WS = SS(b.wall);
  P.rect(x, y, w, d, (i, j, iw, ih, ax, ay) => {
    if (i === 0 || j === 0 || i === iw - 1) return RC.d1;
    if (j === ih - 1) return RC.d2;
    if (hi && (i === 1 || j === 1)) return RC.d2;
    if (hi && hash01(ax, ay, 33) < 0.14) return RC.base;
    return RC.l1;
  });
  // rooftop gear: AC unit, water tank
  const acx = x + 1 + ((rr() * Math.max(1, w - 4)) | 0);
  const AC = SS('#e6e3ee');
  P.rect(acx, y + 1, 2, 1, (i, j, iw, ih) => (hi && j === ih - 1) ? AC.d1 : AC.l1);
  P.rect(acx, y + 2, 2, 1, (i, j, iw) => hi ? ((i % 2 === 0 || i === iw - 1) ? AC.d2 : AC.d1) : RC.d3);
  if (hi) P.ellipse(acx + 1, y + 1.5, 0.35, 0.3, AC.d2);
  if (w > 7 && d > 4) {
    const tx = x + w - 3, TK = SS('#9c7a5e');
    P.rect(tx, y + d - 4, 2, 2, (i, j, iw, ih) => {
      if (j === ih - 1) return TK.d2;
      if (hi && j % Math.max(2, Math.round(R * 0.5)) === 0) return TK.d1;
      return i < iw / 2 ? TK.l1 : TK.base;
    });
  }
  const ant = rr() < 0.6 ? x + 1 + ((rr() * (w - 2)) | 0) : null;
  const shadeW = Math.max(1, Math.round(R * 0.35)), eaveH = Math.max(1, Math.round(R * 0.4));
  P.rect(x, yw, w, hgt, (i, j, iw) => {
    if (i >= iw - shadeW) return WS.d1;
    if (j < eaveH) return WS.d2;
    if (hi && j % Math.max(4, Math.round(R * 2)) === Math.max(4, Math.round(R * 2)) - 1) return WS.d1;
    return WS.base;
  });
  paintWallOpenings(P, b, yw, yb, WS, !!b.awning);
  P.outline(P_OUT);
  if (ant !== null) {
    const aw = hi ? Math.max(px, 0.15) : 1;
    P.rect(ant + (hi ? 0.4 : 0), y - 2, aw, 2 + px, ANT);
    if (hi) P.rect(ant + 0.1, y - 1.3, 0.8, px, ANT);
    P.rect(ant + (hi ? 0.35 : 0), y - 2 - (hi ? 0.3 : 1), hi ? 0.3 : 1, hi ? 0.3 : 1, RED);
  }
}

function paintTower(P, b) {
  const R = P.R, hi = R >= 3;
  const { x, y, w, d, hgt } = b;
  const yw = y + d, yb = yw + hgt;
  const WS = SS(b.wall), RS = SS(b.roof);
  P.shadowRect(x + w, yw, 3, hgt + 1);
  P.shadowRect(x + 1, yb, w + 2, 1);
  const shadeW = Math.max(1, Math.round(R * 0.35)), course = Math.max(2, Math.round(R * 0.5));
  P.rect(x, yw, w, hgt, (i, j, iw) => {
    if (i >= iw - shadeW) return WS.d1;
    if (j < Math.max(1, Math.round(R * 0.4))) return WS.d2;
    if (hi) {
      const row = Math.floor(j / course);
      if (j % course === 0 || (i + (row & 1) * course) % (course * 2) === 0) return WS.d1;
    }
    return WS.base;
  });
  const cx = x + w / 2, apex = yw - (w + 3) / 2 - 0.6;
  const th = Math.max(2, Math.round(R * 0.45));
  P.poly([[x - 1, yw], [x + w + 1, yw], [cx, apex]], (lx, ly, ax, ay) => {
    if (hi && (ay % th) === 0) return lx < cx ? RS.l1 : RS.d2;
    return lx < cx ? RS.l2 : RS.base;
  });
  if (b.clock) {
    const ccy = yw + 1.6;
    if (hi) {
      P.ellipse(cx, ccy, 1.3, 1.3, (nx, ny) => nx * nx + ny * ny > 0.72 ? DARKM : pk('#fdfaf0'));
      P.line(cx, ccy, cx, ccy - 0.85, 0.16, pk('#2a2340'));
      P.line(cx, ccy, cx + 0.6, ccy + 0.15, 0.16, pk('#2a2340'));
    } else {
      P.rect(cx - 1.5, yw + 1, 3, 3, pk('#fdfaf0'));
      P.rect(cx - 0.5, yw + 1, 1, 2, P_OUT);
      P.rect(cx + 0.5, yw + 2, 1, 1, P_OUT);
    }
    for (let r = yw + 5; r < yb - 2; r += 3) paintWindow(P, cx - 0.5, r, false, WS, 2);
    paintDoor(P, cx - 0.5, yb - 2);
  }
  P.outline(P_OUT);
  P.line(cx, apex + 0.3, cx, apex - 1.5, hi ? 0.22 : 0.5, P_OUT);
}

// ---- city buildings ----------------------------------------------------------------
const SKY_GLASS = ['#5f8fd0', '#4fa9c4', '#7f9fd8', '#62b0a8', '#8a9cc4', '#6a7fc0'];
const SKY_STONE = ['#e2d6bf', '#d6c3a1', '#cfd3dc', '#e8dfd2', '#d9b9a4'];

// One box of a tower: roof face, then a curtain wall (glass) or a stone face with windows.
function skyBox(P, b, x, y, w, d, hgt) {
  const R = P.R, hi = R >= 3, yw = y + d;
  const WS = SS(b.wall), RC = SS(mix(b.glass ? '#9aa3b8' : b.wall, '#b8b3c9', 0.5));
  P.rect(x, y, w, d, (i, j, iw, ih, ax, ay) => {
    if (i === 0 || j === 0 || i === iw - 1) return RC.l2;
    if (j === ih - 1) return RC.d2;
    if (hi && (i === 1 || j === 1)) return RC.d1;
    return hi && hash01(ax, ay, 35) < 0.1 ? RC.l1 : RC.base;
  });
  const shadeW = Math.max(1, Math.round(R * 0.5));
  const fl = Math.max(2, Math.round(R * 1.25)), col = Math.max(2, Math.round(R * (b.glass ? 1.6 : 1.1)));
  P.rect(x, yw, w, hgt, (i, j, iw, ih, ax, ay) => {
    const right = i >= iw - shadeW;
    if (j === 0) return WS.l2;
    if (b.glass) {
      if (j % fl === 0) return right ? WS.d3 : WS.d2;            // floor slabs
      if (hi && i % col === 0) return right ? WS.d2 : WS.d1;     // mullions
      const refl = ((ax - ay * 0.6 + (b.seed % 29)) % 19 + 19) % 19 < 3; // sky reflection streak
      if (right) return refl ? WS.base : WS.d1;
      return refl ? WS.l2 : (j % fl === 1 && hi ? WS.l1 : WS.base);
    }
    if (right) return (j % fl === 0) ? WS.d2 : WS.d1;
    if (j % fl === 0 || i % col === 0) return WS.base;
    const lit = hash01(Math.floor(i / col) + (b.seed % 1013), Math.floor(j / fl), 36) < 0.1;
    return lit ? GLASS_LIT.base : (hi && i % col === 1 && j % fl === 1 ? GLASS.l2 : GLASS.base);
  });
}

function paintSkyscraper(P, b) {
  const R = P.R, hi = R >= 3, px = P.px;
  const { x, y, w, d, hgt } = b, yb = y + d + hgt;
  P.shadowRect(x + w, y + d + 1, Math.min(7, 2 + hgt * 0.12), hgt);
  P.shadowRect(x + 1, yb, w + 2, 1);
  skyBox(P, b, x, y, w, d, hgt);
  let top = y, cx = x + w / 2;
  if (b.tier) {
    const m = b.tier.m, h2 = b.tier.h;
    skyBox(P, b, x + m, y + m - h2, w - 2 * m, d - 2 * m, h2);
    top = y + m - h2;
  }
  // rooftop plant room
  const AC = SS('#d9d6e2');
  P.rect(cx - 1.5, top + 1, 3, 1.5, (i, j, iw, ih) => j === ih - 1 ? AC.d2 : AC.l1);
  P.outline(P_OUT);
  if (b.antenna) {
    const aw = hi ? Math.max(px, 0.25) : 1;
    P.rect(cx, top - 6, aw, 6.5, ANT);
    P.rect(cx - (hi ? 0.1 : 0), top - 6 - (hi ? 0.4 : 1), hi ? 0.45 : 1, hi ? 0.45 : 1, RED);
  }
}

function paintWarehouse(P, b) {
  const R = P.R, hi = R >= 3;
  const { x, y, w, d, hgt } = b, yw = y + d, yb = yw + hgt;
  P.shadowRect(x + w, yw + 1, 2, hgt);
  P.shadowRect(x + 1, yb, w + 2, 1);
  const RS = SS(b.roof), WS = SS(b.wall), DR = SS('#8a8798');
  const rib = Math.max(2, Math.round(R * 1.1));
  P.rect(x, y, w, d, (i, j, iw, ih) => {
    if (j === ih - 1) return RS.d2;
    if (i % rib === 0) return RS.d1;
    if (hi && i % rib === 1) return RS.l2;
    return j < Math.max(1, ih * 0.25) ? RS.l1 : RS.base;
  });
  const shadeW = Math.max(1, Math.round(R * 0.35)), cor = Math.max(2, Math.round(R * 0.4));
  P.rect(x, yw, w, hgt, (i, j, iw) => {
    if (i >= iw - shadeW) return WS.d1;
    if (j === 0) return WS.d2;
    return hi && i % cor === 0 ? WS.d1 : WS.base;
  });
  for (let k = x + 1.5; k + 2.2 < x + w - 0.5; k += 4) {
    P.rect(k, yb - Math.min(2.4, hgt - 0.6), 2.2, Math.min(2.4, hgt - 0.6), (i, j) => hi && j % Math.max(2, Math.round(R * 0.35)) === 0 ? DR.d1 : DR.base);
  }
  P.outline(P_OUT);
}

// a cylindrical storage tank standing at (cx, by)
function paintTank(P, cx, by, r, h, col) {
  const TS = SS(col), ry = r * 0.5;
  P.shadowEllipse(cx + r * 0.6, by - ry * 0.6, r * 1.05, ry * 0.9);
  P.rect(cx - r, by - ry - h, 2 * r, h, (i, j, iw) => {
    const t = i / iw;
    return t > 0.8 ? TS.d2 : t > 0.55 ? TS.d1 : t < 0.2 ? TS.l1 : TS.base;
  });
  P.ellipse(cx, by - ry, r, ry, (nx, ny) => ny < 0 ? 0 : nx > 0.6 ? TS.d2 : nx > 0.1 ? TS.d1 : TS.base);
  P.ellipse(cx, by - ry - h, r, ry, (nx, ny) => nx * nx + ny * ny > 0.55 ? TS.l1 : TS.l2);
  P.outline(P_OUT);
}

// a striped factory smokestack, base at (x, y)
function paintStack(P, x, y, h) {
  const R = P.R, band = Math.max(1, Math.round(R * 1.2)), Rd = SS('#d8574a'), Wt = SS('#f2efe8');
  P.shadowRect(x + 1.4, y - 0.4, 1.5, 0.8);
  P.rect(x, y - h, 1.4, h, (i, j, iw, ih) => {
    const red = Math.floor(j / band) % 3 === 0 && j < ih * 0.45;
    const C = red ? Rd : Wt;
    return i >= iw - Math.max(1, Math.round(R * 0.35)) ? C.d1 : C.base;
  });
  P.outline(P_OUT);
}

function paintStall(P, sx, sy, col) {
  const A = SS(col), R = P.R, hi = R >= 3, sw = Math.max(1, Math.round(R * 0.5));
  if (hi) { P.rect(sx + 0.1, sy + 1, 0.25, 1.5, WOOD.d2); P.rect(sx + 3.65, sy + 1, 0.25, 1.5, WOOD.d2); }
  P.rect(sx, sy, 4, hi ? 1.4 : 2, (i, j, iw, ih) => {
    const st = Math.floor(i / sw) & 1;
    if (hi && j === ih - 1 && i % sw === 0) return 0;
    return st ? CREAM.base : (hi && j === 0 ? A.l1 : A.base);
  });
  const fruit = [pk('#f0b043'), pk('#e0473f'), pk('#8fd05a'), pk('#f39ac0')];
  P.rect(sx, sy + 2, 4, 1, (i, j, iw, ih, ax, ay) => {
    if (!hi) return i === 1 ? fruit[0] : WOOD.d1;
    if (j < ih * 0.45) return fruit[(hash01(Math.floor(ax / 2), Math.floor(ay / 2), 5) * 4) | 0];
    return j === ih - 1 ? WOOD.d2 : WOOD.base;
  });
  P.outline(P_OUT);
}

function paintFountain(P, fx, fy) {
  const R = P.R, hi = R >= 3, cx = fx + 0.5, cy = fy;
  P.shadowEllipse(cx + 0.6, cy + 0.9, 2.6, 1.2);
  P.ellipse(cx, cy, 2.5, 1.6, (nx, ny) => ny > 0.5 ? STONE.d2 : (ny < -0.6 ? STONE.l1 : STONE.base));
  P.ellipse(cx, cy - 0.15, 1.6, 0.95, (nx, ny, ax, ay) => {
    if (!hi) return pk('#6fd0e8');
    const ring = Math.floor(Math.hypot(nx, ny) * 4);
    if (nx < -0.2 && ny < -0.2 && (ax + ay) % 3 === 0) return pk('#c8f4fb');
    return ring & 1 ? pk('#62c4e0') : pk('#7fd8ee');
  });
  if (hi) P.rect(cx - 0.25, cy - 0.9, 0.5, 0.7, STONE.l1);
  P.outline(P_OUT);
}

function paintContainer(P, x, y, col) {
  const C = SS(col), R = P.R, hi = R >= 3;
  P.shadowRect(x + 6, y, 1, 4);
  P.rect(x, y, 6, 2, (i, j, iw, ih) => (hi && j > 0 && j % Math.max(2, Math.round(R * 0.5)) === 0) ? C.l1 : C.l2);
  const door = Math.round(R * 0.9), step = Math.max(2, Math.round(R * 0.3));
  P.rect(x, y + 2, 6, 2, (i, j, iw, ih) => {
    if (!hi) return i % 2 === 1 ? C.d2 : C.base;
    if (j === 0) return C.d2;
    if (i >= iw - door) {
      if ((i - (iw - door)) % step === 0) return C.d2;
      if (j === (ih >> 1) && (i - (iw - door)) % step === 1) return pk('#d8d4e0');
      return C.d1;
    }
    return (i % 2 === 0) ? C.d1 : C.base;
  });
}

function paintCrane(P, ox, oy, left) {
  const R = P.R, hi = R >= 3;
  const X = u => left ? ox + u : ox + 17 - u;
  const Y = v => oy + v;
  const Yl = pk('#f3b833'), Yd = pk('#c88a22'), K = pk('#3a3346');
  const wC = 0.5, wB = hi ? 0.22 : 0.5;
  const L = (u0, v0, u1, v1, w, c) => P.line(X(u0), Y(v0), X(u1), Y(v1), w, c);
  L(0.5, 0.5, 15.5, 0.5, wC, Yl);
  L(0.5, 2.5, 15.5, 2.5, wC, Yd);
  for (let u = 0.5; u < 14.9; u += 1.5) L(u, 0.5, u + 1.5, 2.5, wB, Yl);
  L(12.5, 2.5, 12.5, 12.8, wC, Yl);
  L(15.5, 0.5, 15.5, 12.8, wC, Yd);
  for (let v = 2.5; v < 12.4; v += 1.6) L(12.5, v, 15.5, v + 1.6, wB, Yl);
  if (hi) {
    P.rect(left ? ox + 13.2 : ox + 17 - 15.2, oy + 3, 2, 1.6, pk('#3f7fd1'));
    P.rect(left ? ox + 13.5 : ox + 17 - 14.9, oy + 3.3, 0.8, 0.6, pk('#9fd3f0'));
  }
  L(2.5, 2.8, 2.5, 6, hi ? 0.14 : 0.5, K);
  L(1.5, 6.3, 3.5, 6.3, wB, K);
  L(1.5, 6.3, 1.5, 7.6, wB, K);
  L(3.5, 6.3, 3.5, 7.6, wB, K);
  P.rect(left ? ox + 11 : ox + 17 - 17, oy + 13, 6, 1, (i, j, iw, ih) => j === ih - 1 ? pk('#6c697b') : pk('#8d8a9c'));
  P.outline(P_OUT);
}

// ---- landmarks ---------------------------------------------------------------------
function paintLighthouse(P, x, y) {
  const R = P.R, hi = R >= 3, cx = x + 0.5, by = y + 2;
  const Rd = SS('#e0473f'), Wh = SS('#f8f4ea'), Ly = SS('#ffe476');
  P.shadowRect(cx + 4.5, by - 4, 5, 3);
  const course = Math.max(2, Math.round(R * 0.4));
  P.rect(cx - 4.5, by - 3, 9, 2, (i, j, iw, ih) => {
    if (j === 0) return STONE.l2;
    if (i >= iw - Math.max(1, Math.round(R * 1.5))) return STONE.d1;
    if (hi && (j % course === 0 || (i + (Math.floor(j / course) & 1) * course) % (course * 3) === 0)) return STONE.d1;
    return STONE.base;
  });
  P.rect(cx - 3.5, by - 1, 7, 1, STONE.d2);
  const ty0 = by - 15, ty1 = by - 3;
  P.each(cx - 3.6, ty0, cx + 3.6, ty1, (lx, ly) => {
    const hw = 2.5 + Math.max(0, ly - (by - 6)) / 3;
    const t = (lx - cx) / hw;
    if (Math.abs(t) > 1) return 0;
    const S = (Math.floor((ly - ty0) / 2) & 1) ? Rd : Wh;
    if (t > 0.5) return S.d1;
    if (hi && t < -0.55) return S.l2;
    return S.base;
  });
  P.rect(cx - 0.5, by - 10, 1, 1, P_OUT);
  P.rect(cx - 0.5, by - 5, 1, 2, DOOR.d2);
  P.rect(cx - 3.5, by - 16, 7, 1, DARKM);
  if (hi) P.rect(cx - 3.5, by - 16.6, 7, 0.6, (i) => i % 2 === 0 ? DARKM : 0);
  P.rect(cx - 2.5, by - 18, 5, 2, (i, j, iw, ih) => {
    if (i === 0 || i === iw - 1) return DARKM;
    if (hi && (i === (iw >> 1) - Math.round(R * 0.7) || i === (iw >> 1) + Math.round(R * 0.7))) return DARKM;
    if (i >= iw - Math.max(2, Math.round(R * 1.2))) return Ly.d1;
    return hi && j < ih * 0.4 ? Ly.l2 : Ly.base;
  });
  P.poly([[cx - 2.5, by - 18], [cx + 2.5, by - 18], [cx, by - 21]], (lx) => lx > cx + 0.25 ? Rd.d1 : Rd.base);
  if (hi) P.ellipse(cx, by - 21.1, 0.3, 0.3, Rd.d2);
  P.outline(P_OUT);
}

function paintWindmillBody(P, x, y) {
  const R = P.R, hi = R >= 3, cx = x + 0.5, by = y + 1;
  const Cr = SS('#f4e9cf'), Br = SS('#9a5639');
  P.shadowRect(cx + 4.5, by - 4, 4, 4);
  const top = by - 9, plank = Math.max(2, Math.round(R * 0.45));
  P.each(cx - 4.6, top, cx + 4.6, by, (lx, ly, ax, ay) => {
    const hw = 2.2 + (ly - top) / 9 * 2.3;
    const t = (lx - cx) / hw;
    if (Math.abs(t) > 1) return 0;
    if (t > 0.45) return Cr.d1;
    if (hi && ay % plank === 0) return Cr.d1;
    return Cr.base;
  });
  P.rect(cx - 1, by - 2, 2, 2, (i, j, iw) => (P.R >= 3 && (i === 0 || i === iw - 1 || j === 0)) ? DOOR.d2 : DOOR.base);
  paintWindow(P, cx - 0.5, by - 8, false, Cr);
  paintWindow(P, cx - 0.5, by - 5, false, Cr);
  const sh = Math.max(2, Math.round(R * 0.5));
  P.poly([[cx - 3.5, top], [cx + 3.5, top], [cx, by - 12.2]], (lx, ly, ax, ay) => {
    if (hi && ay % sh === 0) return lx < cx ? Br.d1 : Br.d3;
    return lx > cx + 0.3 ? Br.d2 : Br.base;
  });
  P.outline(P_OUT);
}

// ---- nature -------------------------------------------------------------------------
// Tree specs are small plain objects; treeBox gives the local bounding box.
function treeBox(t, x, y) {
  switch (t.kind) {
    case 'round': return [x - t.r - 1, y - 2 * t.r - 3, 2 * t.r + 3, 2 * t.r + 5];
    case 'pine': return [x - 4.5, y - t.tiers * 3 - 4, 10, t.tiers * 3 + 6];
    case 'palm': return [x - 7, y - 12, 15, 14];
    case 'bush': return [x - 3, y - 4, 7, 6];
    default: return [x - 3, y - 4, 7, 6];
  }
}

function leafTone(l, T) {
  return l > 0.55 ? T[4] : l > 0.2 ? T[3] : l > -0.2 ? T[2] : l > -0.5 ? T[1] : T[0];
}
function leafTones(cols) {
  return [pk(dark(cols[0], 0.22)), pk(cols[0]), pk(cols[1]), pk(cols[2]), pk(light(cols[2], 0.3))];
}

function paintClumps(P, cx, cy, r, clumps, T, seed) {
  P.each(cx - r * 1.1, cy - r * 1.1, cx + r * 1.1, cy + r * 1.1, (lx, ly, ax, ay) => {
    const dx = lx - cx, dy = ly - cy;
    let best = -1, bq = null;
    for (const q of clumps) {
      const k = q[2] - Math.hypot(dx - q[0], dy - q[1]);
      if (k > best) { best = k; bq = q; }
    }
    if (best < 0) return 0;
    const nx = (dx - bq[0]) / bq[2], ny = (dy - bq[1]) / bq[2];
    let l = -(nx * 0.55 + ny * 0.85) * 0.55 - (dx + dy * 1.2) / r * 0.45 + (bayer(ax, ay) - 0.5) * 0.3;
    if (hash01(ax, ay, seed) < 0.05 && l > -0.1) l += 0.35;
    return leafTone(l, T);
  });
}

function paintRoundTree(P, t, x, y) {
  const R = P.R, hi = R >= 3, r = t.r, cx = x + 0.5, by = y + 1, ccy = by - 2.2 - r;
  P.shadowEllipse(cx + 1, by - 0.2, r * 0.85, 0.75);
  const tw = hi ? 0.9 : 1;
  P.rect(cx - tw / 2, ccy + r * 0.6, tw, by - (ccy + r * 0.6), (i, j, iw) => (hi && i >= iw * 0.6) ? TRUNK.d2 : TRUNK.base);
  const T = leafTones(t.cols);
  if (!hi) {
    P.ellipse(cx, ccy, r, r / 1.05, (nx, ny, ax, ay) => {
      const l = (-nx - ny * 1.2) * 0.75 + (hash01(ax, ay, t.seed) - 0.5) * 0.5;
      return l > 0.42 ? T[3] : l < -0.32 ? T[1] : T[2];
    });
  } else {
    const rr = rng(t.seed * 31 + 7);
    const clumps = [[0, 0.1 * r, r * 0.62]];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + rr() * 0.5, dd = r * (0.42 + rr() * 0.12);
      clumps.push([Math.cos(a) * dd, Math.sin(a) * dd * 0.95, r * (0.42 + rr() * 0.14)]);
    }
    paintClumps(P, cx, ccy, r, clumps, T, t.seed);
  }
  P.outline(TREE_OUT);
}

function paintPine(P, t, x, y) {
  const R = P.R, hi = R >= 3, cx = x + 0.5, by = y + 1, n = t.tiers;
  P.shadowEllipse(cx + 1, by - 0.2, 2.2, 0.7);
  P.rect(cx - (hi ? 0.4 : 0.5), by - 2, hi ? 0.8 : 1, 2, (i, j, iw) => (hi && i >= iw / 2) ? TRUNK.d2 : TRUNK.base);
  const D = pk(t.cols[0]), B = pk(t.cols[1]), L = pk(t.cols[2]);
  const top = by - 3 * n - 3, hem = Math.max(2, Math.round(R * 0.5));
  for (let k = 0; k < n; k++) {
    const ty = top + k * 3;
    P.each(cx - 4.6, ty, cx + 4.6, ty + 4, (lx, ly, ax, ay) => {
      let half = (ly - ty) * 0.85 + 0.35 + k * 0.35;
      if (hi && ly > ty + 3.2 && (Math.floor(ax / hem) & 1)) half -= 0.5;
      const dx = lx - cx;
      if (Math.abs(dx) > half) return 0;
      let c = dx < -0.6 ? L : dx > 1.2 ? D : B;
      if (hi && hash01(ax, ay, 44) < 0.09) c = c === D ? B : D;
      return c;
    });
  }
  P.outline(PINE_OUT);
}

function paintPalm(P, t, x, y) {
  const R = P.R, hi = R >= 3, f = t.flip ? -1 : 1;
  const bx = x + 0.5, by = y + 0.5, crx = bx + 1.5 * f, cry = by - 8;
  P.shadowEllipse(bx + 2, y + 1, 3, 0.8);
  const ringL = pk('#b98a55'), ringD = pk('#9a6c40');
  let px0 = bx, py0 = by;
  for (let s = 1; s <= 24; s++) {
    const tt = s / 24, xx = bx + (crx - bx) * tt * tt, yy = by + (cry - by) * tt;
    P.line(px0, py0, xx, yy, hi ? 0.85 : 0.5, (Math.floor((by - yy) / (hi ? 0.7 : 1)) & 1) ? ringL : ringD);
    px0 = xx; py0 = yy;
  }
  const fronds = [[-2.6, 0.9, 5.5], [-1.7, 0.3, 5], [-0.9, 0.2, 4.5], [-0.25, 0.5, 5.5], [0.5, 1.1, 5], [2.7, 1.2, 4.5]];
  const Ld = pk('#3f9a45'), Lb = pk('#5cb54e'), Ll = pk('#86d060');
  for (const [a0, droop, L] of fronds) {
    const a = f > 0 ? a0 : Math.PI - a0;
    const up = a0 < -0.6 && a0 > -2;
    const pt = tt => [crx + Math.cos(a) * tt * L, cry + Math.sin(a) * tt * L + droop * tt * tt * 3];
    if (!hi) {
      let [qx, qy] = pt(0);
      for (let s = 1; s <= 12; s++) {
        const [nx, ny] = pt(s / 12);
        P.line(qx, qy, nx, ny, 0.5, s < 5 ? Ld : up ? Ll : Lb);
        if (s > 2 && s < 10) P.line(qx, qy + 1, nx, ny + 1, 0.5, Ld);
        qx = nx; qy = ny;
      }
      continue;
    }
    // leaflets along the frond, then the midrib on top
    const steps = Math.ceil(L / 0.4);
    for (let s = 1; s <= steps; s++) {
      const tt = s / steps;
      const [px1, py1] = pt(tt), [px2, py2] = pt(Math.max(0, tt - 0.02));
      let tx = px1 - px2, ty = py1 - py2; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const len = 1.4 * (1 - tt * 0.55);
      for (const sd of [-1, 1]) {
        const ang = sd * 1.05;
        const dx = tx * Math.cos(ang) - ty * Math.sin(ang), dy = tx * Math.sin(ang) + ty * Math.cos(ang) + 0.55;
        const dl = Math.hypot(dx, dy);
        P.line(px1, py1, px1 + dx / dl * len, py1 + dy / dl * len, 0.3, (sd < 0) === (f > 0) ? (up ? Ll : Lb) : Ld);
      }
    }
    let [qx, qy] = pt(0);
    for (let s = 1; s <= 14; s++) {
      const [nx, ny] = pt(s / 14);
      P.line(qx, qy, nx, ny, 0.28, up ? Ll : Lb);
      qx = nx; qy = ny;
    }
  }
  P.ellipse(crx - 0.45, cry + 0.9, hi ? 0.45 : 0.4, hi ? 0.45 : 0.4, pk('#6b4a2a'));
  P.ellipse(crx + 0.5, cry + 0.9, hi ? 0.45 : 0.4, hi ? 0.45 : 0.4, pk('#5a3d22'));
  P.outline(PINE_OUT);
}

function paintBush(P, t, x, y) {
  const R = P.R, hi = R >= 3, cx = x + 0.5, by = y + 1;
  P.shadowEllipse(cx + 0.8, by - 0.1, 2, 0.6);
  const T = leafTones(t.cols);
  if (!hi) {
    P.ellipse(cx, by - 1.7, 2, 1.4, (nx, ny) => ny < -0.3 ? T[3] : (nx > 0.3 && ny > 0.3) ? T[1] : T[2]);
  } else {
    paintClumps(P, cx, by - 1.8, 2.2, [[-0.9, 0.2, 1.2], [0.9, 0.3, 1.2], [0, -0.5, 1.3]], T, 90);
  }
  P.outline(TREE_OUT);
}

function paintRock(P, t, x, y) {
  const R = P.R, hi = R >= 3, cx = x + 0.5, cy = y - 0.6;
  const L = pk('#cfc6b8'), B = pk('#a59d93'), D = pk('#7e7671'), DD = pk('#665f5c');
  P.ellipse(cx, cy, 2.2, 1.6 + (t.seed % 3) * 0.1, (nx, ny, ax, ay) => {
    if (!hi) return (nx + ny < -0.4) ? L : (nx > 0.1 && ny > 0.1) ? D : B;
    const sector = Math.floor((Math.atan2(ny, nx) + Math.PI) / (Math.PI * 2) * 5 + t.seed) % 5;
    let l = -(nx + ny * 1.2) * 0.6 + [0.2, -0.1, 0.1, -0.2, 0][sector] + (hash01(ax, ay, 8) - 0.5) * 0.25;
    if (Math.hypot(nx, ny) < 0.4) l += 0.2;
    return l > 0.45 ? L : l > -0.05 ? B : l > -0.5 ? D : DD;
  });
  P.outline(P_OUT);
}

// A rock out in the water, wet at the base, with a collar of foam.
function paintSeaRock(P, x, y, r, seed) {
  const R = P.R, hi = R >= 3;
  const F1 = pk('#e8fbff'), F2 = pk('#a6e6ef');
  P.ellipse(x, y, r * 1.35, r * 0.7, (nx, ny, ax, ay) => (nx * nx + ny * ny > 0.6 || hash01(ax, ay, seed) < 0.3) ? F1 : F2, P.s);
  const L = pk('#c3baad'), B = pk('#968e84'), D = pk('#6f6862'), DD = pk('#4f4946'), WET = pk('#3f3b44');
  const cy = y - r * 0.55;
  P.ellipse(x, cy, r, r * 1.05, (nx, ny, ax, ay) => {
    if (ny > 0.62) return WET;
    if (!hi) return (nx + ny < -0.4) ? L : (nx > 0.1 && ny > 0.1) ? D : B;
    const sector = Math.floor((Math.atan2(ny, nx) + Math.PI) / (Math.PI * 2) * 6 + (seed % 6)) % 6;
    let l = -(nx + ny * 1.2) * 0.6 + [0.2, -0.1, 0.1, -0.25, 0, 0.15][sector] + (hash01(ax, ay, seed) - 0.5) * 0.25;
    if (Math.hypot(nx, ny) < 0.35) l += 0.2;
    return l > 0.45 ? L : l > -0.05 ? B : l > -0.5 ? D : DD;
  });
  P.outline(P_OUT);
}

function paintTree(P, t, x, y) {
  switch (t.kind) {
    case 'round': return paintRoundTree(P, t, x, y);
    case 'pine': return paintPine(P, t, x, y);
    case 'palm': return paintPalm(P, t, x, y);
    case 'bush': return paintBush(P, t, x, y);
    default: return paintRock(P, t, x, y);
  }
}

const GREENS = [
  ['#3e8a3f', '#5fb34a', '#8fd462'],
  ['#3a7f45', '#52a54f', '#7cc95d'],
  ['#46913d', '#6cba45', '#a2d968'],
];
const TREES = [];
let _ts = 1;
for (const r of [2.6, 3.2, 3.6, 4.2]) for (const g of GREENS) TREES.push({ kind: 'round', r, cols: g, seed: _ts++ });
const BLOSSOM = [
  { kind: 'round', r: 3.2, cols: ['#c9638f', '#ec8fb5', '#ffc6dc'], seed: 77 },
  { kind: 'round', r: 3.6, cols: ['#d07a3f', '#f0a04a', '#ffcf6e'], seed: 78 },
];
const PINES = [
  { kind: 'pine', tiers: 2, cols: ['#2f6a43', '#3f8550', '#5aa45c'] },
  { kind: 'pine', tiers: 3, cols: ['#2f6a43', '#3f8550', '#5aa45c'] },
  { kind: 'pine', tiers: 2, cols: ['#2c6040', '#3a7a4b', '#539a57'] },
];
const PALMS = [{ kind: 'palm', flip: false }, { kind: 'palm', flip: true }];
const BUSHES = GREENS.map(g => ({ kind: 'bush', cols: g }));
const ROCKS = [{ kind: 'rock', seed: 1 }, { kind: 'rock', seed: 2 }, { kind: 'rock', seed: 3 }];
