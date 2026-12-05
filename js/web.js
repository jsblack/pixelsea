'use strict';
// ---------------------------------------------------------------------------
// The end (form 11): the black hole at the centre of the cosmic web.
//
// The galaxy you swallowed is your disk now, burning violet. Around you, the
// cosmic web: filaments of galaxies round dark voids, drawn in the sea's
// colours. The web bends round you and streams in along its filaments, faster
// and faster, turning as it comes; the disk widens and glows hotter. You can
// still move: push and the hole drifts across the web, dragging space round
// with it (frame dragging), and moving fast tears glowing rips in spacetime
// that slowly heal. Bright galaxies stream in along the filaments; catch them
// and the crescendo comes sooner. At the crescendo it all implodes and leaves
// a single point of light. The camera falls into the point until all is
// white, and then: a beach, and a new world (main.js, BEACH).
// ---------------------------------------------------------------------------

const WEB_T = 110;   // the build to the crescendo (s), sooner for each galaxy you catch
const WTEX = 512;    // the web's picture, tiling
const WEB_K = 2.6;   // the endless fall inward: the two copies' scales, this far apart
const WEB = { on: false, t: 0, tex: null, img: null, buf: null, end: null, flash: 0, stars: null, vx: 0, vy: 0, rips: [], gals: [], ripT: 0 };
const WEB_REACH = 0.32; // how far from the middle of the screen the hole can wander (fraction of the screen)
const WEB_END = { implode: 1.8, point: 4.8, zoom: 7.6, white: 8.6 };

// Filaments and nodes from cell noise, two scales, wrapping: a filament runs along the
// ridge between two cells (where the two nearest points are about as near), a cluster sits
// on each point, and galaxies speckle the filaments.
function webBuild() {
  if (WEB.tex) return;
  const fil = new Float32Array(WTEX * WTEX), node = new Float32Array(WTEX * WTEX);
  for (const [N, amp, seed] of [[7, 1, 9700], [17, 0.55, 9710]]) {
    const pts = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pts.push([(i + 0.15 + hash01(i, j, seed) * 0.7) / N, (j + 0.15 + hash01(i, j, seed + 1) * 0.7) / N]);
    for (let y = 0; y < WTEX; y++) for (let x = 0; x < WTEX; x++) {
      const u = (x + 0.5) / WTEX, v = (y + 0.5) / WTEX, ci = Math.floor(u * N), cj = Math.floor(v * N);
      let f1 = 9, f2 = 9;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const gi = ci + di, gj = cj + dj, p = pts[((gj % N + N) % N) * N + ((gi % N + N) % N)];
        const d = Math.hypot(p[0] + Math.floor(gi / N) - u, p[1] + Math.floor(gj / N) - v) * N; // (wrapping round)
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
      const o = y * WTEX + x;
      fil[o] += amp * Math.exp(-(f2 - f1) * 9) * (0.6 + 0.6 * hash01(x, y, seed + 2));
      node[o] += amp * Math.exp(-f1 * f1 * 40);
    }
  }
  WEB.tex = { fil, node };
}

function webEnter() {
  webBuild();
  Object.assign(WEB, { on: true, t: 0, end: null, flash: 1.2, vx: 0, vy: 0, rips: [], gals: [], ripT: 0 });
  boat.x = boat.y = boat.vx = boat.vy = 0; cam.x = cam.y = 0;
  lastView = null;
  zoomTo(zoomFor(boat.len), true);
}
function webLeave() { WEB.on = false; }

function webFrame(dt) {
  updateBoat(dt);
  webMove(dt);
  WEB.t += dt;
  WEB.flash = Math.max(0, WEB.flash - dt * 0.8);
  const S2 = STAGES[boat.stage], p = Math.min(1, WEB.t / WEB_T);
  boat.lenTarget = S2.len0 + (S2.maxLen - S2.len0) * p * p;
  if (!WEB.end && WEB.t >= WEB_T) WEB.end = { t: 0 };
  if (WEB.end) {
    WEB.end.t += dt;
    if (WEB.end.t >= WEB_END.white && !WEB.end.gone) { WEB.end.gone = true; newWorld(); }
  }
  renderWeb();
}

// Moving at the end: push and the hole drifts across the web (in screen pixels from the middle;
// let go and it eases back). Moving fast tears rips in spacetime behind it. Galaxies stream in
// from the edges along spirals; catch one and the crescendo comes sooner.
function webMove(dt) {
  const W = WEB, [px, py] = W.end ? [0, 0] : spaceControls(), top = Math.min(VW, VH) * 0.6;
  const k = 1 - Math.exp(-dt * (px || py ? 2.6 : 1.4));
  W.vx += ((px || py ? px * top : -boat.x * 1.2) - W.vx) * k; W.vy += ((px || py ? py * top : -boat.y * 1.2) - W.vy) * k;
  boat.x = clamp(boat.x + W.vx * dt, -VW * WEB_REACH, VW * WEB_REACH); boat.y = clamp(boat.y + W.vy * dt, -VH * WEB_REACH, VH * WEB_REACH);
  boat.thrust = px || py ? 1 : 0;
  const spd = Math.hypot(W.vx, W.vy);
  // rips: jagged tears left along your track when you go fast, healing over a few seconds
  W.ripT -= dt;
  if (spd > top * 0.5 && W.ripT <= 0 && !W.end) {
    W.ripT = 0.12;
    const last = W.rips[W.rips.length - 1];
    if (last && last.t < 0.4 && last.pts.length < 40) last.pts.push([boat.x + (Math.random() - 0.5) * 6, boat.y + (Math.random() - 0.5) * 6]);
    else W.rips.push({ pts: [[boat.x, boat.y]], t: 0 });
  }
  for (let i = W.rips.length - 1; i >= 0; i--) { const r = W.rips[i]; r.t += dt; if (r.t > 3.2) W.rips.splice(i, 1); }
  // galaxies streaming in, and catching them
  const p = Math.min(1, W.t / WEB_T);
  if (!W.end && W.gals.length < 7 && Math.random() < dt * (0.8 + p * 1.5)) {
    const a = Math.random() * Math.PI * 2;
    W.gals.push({ a, r: Math.hypot(VW, VH) * 0.55, w: (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.3), v: 18 + Math.random() * 22, seed: (Math.random() * 1e6) | 0, R: 3 + Math.random() * 3 });
  }
  const Rp = webHoleR();
  for (let i = W.gals.length - 1; i >= 0; i--) {
    const g = W.gals[i];
    g.r -= (g.v + p * 60) * dt * (1 + 40 / (g.r + 20)); g.a += g.w * dt * (1 + 60 / (g.r + 30));
    g.x = Math.cos(g.a) * g.r; g.y = Math.sin(g.a) * g.r;
    if (Math.hypot(g.x - boat.x, g.y - boat.y) < Rp * 0.7 + g.R) { // caught
      W.gals.splice(i, 1); W.t = Math.min(WEB_T, W.t + 2.5); W.flash = Math.max(W.flash, 0.18); comboHit(); boat.flash = 0.3;
      continue;
    }
    if (g.r < 4) W.gals.splice(i, 1); // (it fell into the middle of the web without you)
  }
}

// The run is over: a new world, opening on a beach (the page loads again, white).
function newWorld() {
  const seed = (Math.random() * 1e9) | 0;
  location.href = location.pathname + '?seed=' + seed + '&beach=1';
}

// The palette: the sea's (voids deep water, filaments its blues and teals, clusters foam),
// heating to the disk's colours near the middle.
const WEB_SEA = ['#0a1830', '#123060', '#1d5a9a', '#3a8fc4', '#6fc8e0', '#bfe9f5', '#e8fbff'].map(h => hexRGB(h));
const WEB_HOT = ['#1a0630', '#4a1478', '#7a38d0', '#b070f0', '#e0b0ff', '#f4e4ff', '#ffffff'].map(h => hexRGB(h)); // (violet, like the hole now)

// The hole's size on screen: it opens on your disk filling the view and pulls back, then grows
// toward the crescendo (and implodes at the end).
function webHoleR() {
  const w = VW, h = VH, E = WEB.end, p = Math.min(1, WEB.t / WEB_T), imp = E ? 1 - smooth01(0, WEB_END.implode, E.t) : 1;
  return Math.max(2, (16 + p * p * Math.min(w, h) * 0.32) * imp, (1 - smooth01(0, 2.4, WEB.t)) * Math.min(w, h) * 0.46);
}

function renderWeb() {
  const w = VW, h = VH, E = WEB.end, et = E ? E.t : 0;
  if (!WEB.img || WEB.img.width !== w || WEB.img.height !== h) { WEB.img = new ImageData(w, h); WEB.buf = new Uint32Array(WEB.img.data.buffer); }
  const buf = WEB.buf, p = Math.min(1, WEB.t / WEB_T);
  // the hole, wherever you've pushed it (it's drawn back to the middle as it all implodes)
  const back = E ? smooth01(0, WEB_END.implode, et) : 0, cx = w / 2 + boat.x * (1 - back), cy = h / 2 + boat.y * (1 - back);
  setPlayerScreen(cx, cy);
  // after the crescendo: the implosion (everything falls into the middle), the point, the zoom into it
  if (E && et >= WEB_END.implode) {
    buf.fill(0xff000000);
    ctx.putImageData(WEB.img, 0, 0);
    const mx = w / 2, my = h / 2;
    if (et < WEB_END.point) { // a single point of light
      const tw = 0.6 + 0.4 * Math.sin(et * 7);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 2, 2);
      ctx.globalAlpha = tw * 0.5; ctx.fillRect(Math.round(mx) - 4, Math.round(my), 8, 1); ctx.fillRect(Math.round(mx), Math.round(my) - 4, 1, 8); ctx.globalAlpha = 1;
    } else { // falling into it: it opens until all is white
      const q = smooth01(WEB_END.point, WEB_END.zoom, et), r = 1 + Math.pow(q, 3) * Math.hypot(w, h);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.fill();
      if (et >= WEB_END.zoom) ctx.fillRect(0, 0, w, h);
    }
    return;
  }
  const imp = E ? 1 - smooth01(0, WEB_END.implode, et) : 1;           // 1 → 0 as it implodes
  // How far the web has streamed in. It's drawn as an endless fall inward: two copies of the
  // web a factor WEB_K apart in scale, contracting, the smaller fading out as the larger
  // fades in, so it pours in for ever without shrinking to noise (each cycle shifted, so it
  // doesn't repeat). (It gets going sooner now: it was slow to start.)
  const flow = (WEB.t * 0.12 + Math.pow(p, 2.5) * 9 + (E ? et * 6 : 0)) / Math.log(WEB_K), cyc = Math.floor(flow), fr = flow - cyc;
  const sA = 0.55 * Math.pow(WEB_K, fr) / Math.max(0.05, imp), sB = sA / WEB_K;
  const oAx = hash01(cyc, 0, 9730) * WTEX, oAy = hash01(cyc, 1, 9730) * WTEX, oBx = hash01(cyc + 1, 0, 9730) * WTEX, oBy = hash01(cyc + 1, 1, 9730) * WTEX;
  const swirl = 40 + p * p * 260 + (E ? et * 400 : 0);
  const Rp = webHoleR(), rE = Rp * 0.15, rE2 = rE * rE;
  const heat = p * 0.8 + (E ? 0.3 : 0), F = WEB.tex.fil, N = WEB.tex.node;
  // by distance from the hole (a pixel at a time): the swirl, the lens, how near
  const maxD = Math.ceil(Math.hypot(w, h) * 1.5) + 2;
  if (!WEB.tab || WEB.tab.n !== maxD) WEB.tab = { n: maxD, c: new Float32Array(maxD), s: new Float32Array(maxD), f: new Float32Array(maxD), near: new Float32Array(maxD) };
  const TB = WEB.tab, nd = Rp * 2.4 + 20;
  for (let d = 0; d < maxD; d++) {
    const a = swirl / (d + 12), dd = d + 0.5, f = dd * dd < 4 * rE2 ? 0 : (dd + Math.sqrt(dd * dd - 4 * rE2)) / 2 / dd;
    TB.c[d] = Math.cos(a) * f; TB.s[d] = Math.sin(a) * f; TB.f[d] = f; TB.near[d] = Math.exp(-dd / nd);
  }
  // frame dragging: space near the hole is pulled along with it (it smears behind as you go)
  const dgx = -WEB.vx * 0.35, dgy = -WEB.vy * 0.35, hx = cx - w / 2, hy = cy - h / 2;
  const TCc = TB.c, TSs = TB.s, TF = TB.f, TN = TB.near, MASK = WTEX - 1;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = i + 0.5 - cx, dy = j + 0.5 - cy, di = Math.sqrt(dx * dx + dy * dy) | 0, o = j * w + i;
    if (!TF[di]) { buf[o] = 0xff000000; continue; }
    const c = TCc[di], s = TSs[di], near = TN[di];
    // (the web stays put on the screen; the hole twists and bends it where it is)
    const rx = dx * c - dy * s + hx + dgx * near, ry = dx * s + dy * c + hy + dgy * near;
    const tA = ((Math.floor(ry * sA + oAy) & MASK) << 9) | (Math.floor(rx * sA + oAx) & MASK), tB = ((Math.floor(ry * sB + oBy) & MASK) << 9) | (Math.floor(rx * sB + oBx) & MASK);
    // brighter, and hotter, toward the hole as it pours in
    const fil = F[tA] * (1 - fr) + F[tB] * fr, nod = N[tA] * (1 - fr) + N[tB] * fr, v = fil * (0.55 + 0.9 * near) + nod * 1.4 + near * heat * 0.4;
    const k = clamp(Math.floor(v * 4.2 + bayer(i, j) * 0.9), 0, 6), hot = clamp(near * heat * 1.6, 0, 1);
    const A = WEB_SEA[k], B = WEB_HOT[k];
    buf[o] = (255 << 24 | ((A[2] + (B[2] - A[2]) * hot) | 0) << 16 | ((A[1] + (B[1] - A[1]) * hot) | 0) << 8 | ((A[0] + (B[0] - A[0]) * hot) | 0)) >>> 0;
  }
  ctx.putImageData(WEB.img, 0, 0);
  // rips in spacetime along your track: a jagged glowing seam, the void glittering through it,
  // closing up as they heal
  for (const r of WEB.rips) {
    const life = 1 - r.t / 3.2, n = r.pts.length;
    if (n < 2) continue;
    for (let k = 0; k < n - 1; k++) {
      const [x0, y0] = r.pts[k], [x1, y1] = r.pts[k + 1], L = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      for (let q = 0; q <= L; q++) {
        const t = q / L, jag = (hash01(k * 31 + q, r.pts.length, 9740) - 0.5) * 4 * life, nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
        const x = w / 2 + x0 + (x1 - x0) * t + nx * jag, y = h / 2 + y0 + (y1 - y0) * t + ny * jag, op = life > 0.5 ? 1 : 0; // (open, then sealing up)
        ctx.globalAlpha = 0.6 * life; ctx.fillStyle = '#e0b0ff'; ctx.fillRect(Math.round(x + nx * (1 + op)), Math.round(y + ny * (1 + op)), 1, 1); ctx.fillRect(Math.round(x - nx * (1 + op)), Math.round(y - ny * (1 + op)), 1, 1); // its glowing lips
        ctx.globalAlpha = life; ctx.fillStyle = hash01(q, FRAME >> 1, 9741) < 0.25 ? '#ffffff' : '#000000'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); // the void, glittering
      }
    }
  }
  ctx.globalAlpha = 1;
  // galaxies streaming in (catch them)
  for (const g of WEB.gals) {
    const x = w / 2 + g.x, y = h / 2 + g.y, R = Math.max(2, Math.round(g.R * (0.6 + 0.4 * Math.min(1, g.r / 80))));
    const sp = dwarfSprite(R, g.seed);
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#e0b0ff'; ctx.fillRect(Math.round(x) - R - 1, Math.round(y), 2 * R + 3, 1); ctx.fillRect(Math.round(x), Math.round(y) - R - 1, 1, 2 * R + 3);
    ctx.globalAlpha = 1;
    drawScaled(sp, x, y);
  }
  // the hole and its disk, violet now and hotter and hotter; jets as it nears the crescendo
  if (p > 0.4) drawJets(cx, cy, Rp, (p - 0.4) * 2.5 * imp, false, WEB_JET);
  if (Math.hypot(WEB.vx, WEB.vy) > 10) drawRainbowJets(cx, cy, Rp, Math.atan2(WEB.vy, WEB.vx), clamp(Math.hypot(WEB.vx, WEB.vy) / (Math.min(w, h) * 0.6), 0, 1));
  drawBH(cx, cy, Rp, Math.floor(WEB.t * (6 + p * 30)) % 8, DISK_VIOLET, 1);
  // flashes as it builds, and white at the crescendo
  const fl = WEB.flash + (p > 0.85 && hash01(FRAME >> 1, 0, 9720) < (p - 0.85) * 2 ? 0.35 : 0) + (E ? smooth01(0, WEB_END.implode, et) * 0.6 : 0);
  if (fl > 0) { ctx.fillStyle = `rgba(255,250,240,${Math.min(1, fl).toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
}
const WEB_JET = ['#ffffff', '#e0b0ff', '#b070f0'];
