'use strict';
// ---------------------------------------------------------------------------
// The end (form 11): the black hole at the centre of the cosmic web.
//
// The galaxy you swallowed is your disk now. Around you, the cosmic web:
// filaments of galaxies round dark voids, drawn in the sea's colours. You
// don't move, and nothing needs steering. The web bends round you and streams
// in along its filaments, faster and faster, turning as it comes; the disk
// widens and glows hotter. At the crescendo it all implodes and leaves a
// single point of light. The camera falls into the point until all is white,
// and then: a beach, and a new world (main.js, BEACH).
// ---------------------------------------------------------------------------

const WEB_T = 150;   // the build to the crescendo (s)
const WTEX = 512;    // the web's picture, tiling
const WEB_K = 2.6;   // the endless fall inward: the two copies' scales, this far apart
const WEB = { on: false, t: 0, tex: null, img: null, buf: null, end: null, flash: 0, stars: null };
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
  Object.assign(WEB, { on: true, t: 0, end: null, flash: 1.2 });
  boat.x = boat.y = boat.vx = boat.vy = 0; cam.x = cam.y = 0;
  lastView = null;
  zoomTo(zoomFor(boat.len), true);
}
function webLeave() { WEB.on = false; }

function webFrame(dt) {
  updateBoat(dt);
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

// The run is over: a new world, opening on a beach (the page loads again, white).
function newWorld() {
  const seed = (Math.random() * 1e9) | 0;
  location.href = location.pathname + '?seed=' + seed + '&beach=1';
}

// The palette: the sea's (voids deep water, filaments its blues and teals, clusters foam),
// heating to the disk's colours near the middle.
const WEB_SEA = ['#0a1830', '#123060', '#1d5a9a', '#3a8fc4', '#6fc8e0', '#bfe9f5', '#e8fbff'].map(h => hexRGB(h));
const WEB_HOT = ['#3a0a06', '#a02810', '#e86020', '#ffa040', '#ffd890', '#fff8e0', '#ffffff'].map(h => hexRGB(h));

function renderWeb() {
  const w = VW, h = VH, E = WEB.end, et = E ? E.t : 0;
  if (!WEB.img || WEB.img.width !== w || WEB.img.height !== h) { WEB.img = new ImageData(w, h); WEB.buf = new Uint32Array(WEB.img.data.buffer); }
  const buf = WEB.buf, cx = w / 2, cy = h / 2, p = Math.min(1, WEB.t / WEB_T);
  // after the crescendo: the implosion (everything falls into the middle), the point, the zoom into it
  if (E && et >= WEB_END.implode) {
    buf.fill(0xff000000);
    ctx.putImageData(WEB.img, 0, 0);
    if (et < WEB_END.point) { // a single point of light
      const tw = 0.6 + 0.4 * Math.sin(et * 7);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 2, 2);
      ctx.globalAlpha = tw * 0.5; ctx.fillRect(Math.round(cx) - 4, Math.round(cy), 8, 1); ctx.fillRect(Math.round(cx), Math.round(cy) - 4, 1, 8); ctx.globalAlpha = 1;
    } else { // falling into it: it opens until all is white
      const q = smooth01(WEB_END.point, WEB_END.zoom, et), r = 1 + Math.pow(q, 3) * Math.hypot(w, h);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      if (et >= WEB_END.zoom) ctx.fillRect(0, 0, w, h);
    }
    return;
  }
  const imp = E ? 1 - smooth01(0, WEB_END.implode, et) : 1;           // 1 → 0 as it implodes
  // How far the web has streamed in. It's drawn as an endless fall inward: two copies of the
  // web a factor WEB_K apart in scale, contracting, the smaller fading out as the larger
  // fades in, so it pours in for ever without shrinking to noise (each cycle shifted, so it
  // doesn't repeat).
  const flow = (WEB.t * 0.05 + Math.pow(p, 3) * 9 + (E ? et * 6 : 0)) / Math.log(WEB_K), cyc = Math.floor(flow), fr = flow - cyc;
  const sA = 0.55 * Math.pow(WEB_K, fr) / Math.max(0.05, imp), sB = sA / WEB_K;
  const oAx = hash01(cyc, 0, 9730) * WTEX, oAy = hash01(cyc, 1, 9730) * WTEX, oBx = hash01(cyc + 1, 0, 9730) * WTEX, oBy = hash01(cyc + 1, 1, 9730) * WTEX;
  const swirl = 26 + p * p * 260 + (E ? et * 400 : 0);
  // (it opens on your disk filling the view, the galaxy you swallowed, and pulls back to show the web)
  const Rp = Math.max(2, (8 + p * p * Math.min(w, h) * 0.34) * imp, (1 - smooth01(0, 4, WEB.t)) * Math.min(w, h) * 0.46), rE = Rp * 0.19, rE2 = rE * rE;
  const heat = p * 0.8 + (E ? 0.3 : 0), F = WEB.tex.fil, N = WEB.tex.node;
  // by distance from the middle (a pixel at a time): the swirl, the lens, how near
  const maxD = Math.ceil(Math.hypot(w, h)) + 2;
  if (!WEB.tab || WEB.tab.n !== maxD) WEB.tab = { n: maxD, c: new Float32Array(maxD), s: new Float32Array(maxD), f: new Float32Array(maxD), near: new Float32Array(maxD) };
  const TB = WEB.tab, nd = Rp * 2.4 + 20;
  for (let d = 0; d < maxD; d++) {
    const a = swirl / (d + 12), dd = d + 0.5, f = dd * dd < 4 * rE2 ? 0 : (dd + Math.sqrt(dd * dd - 4 * rE2)) / 2 / dd;
    TB.c[d] = Math.cos(a) * f; TB.s[d] = Math.sin(a) * f; TB.f[d] = f; TB.near[d] = Math.exp(-dd / nd);
  }
  const TCc = TB.c, TSs = TB.s, TF = TB.f, TN = TB.near, MASK = WTEX - 1;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = i + 0.5 - cx, dy = j + 0.5 - cy, di = Math.sqrt(dx * dx + dy * dy) | 0, o = j * w + i;
    if (!TF[di]) { buf[o] = 0xff000000; continue; }
    const c = TCc[di], s = TSs[di], rx = dx * c - dy * s, ry = dx * s + dy * c;
    const tA = ((Math.floor(ry * sA + oAy) & MASK) << 9) | (Math.floor(rx * sA + oAx) & MASK), tB = ((Math.floor(ry * sB + oBy) & MASK) << 9) | (Math.floor(rx * sB + oBx) & MASK);
    // brighter, and hotter, toward the middle as it pours in
    const near = TN[di], fil = F[tA] * (1 - fr) + F[tB] * fr, nod = N[tA] * (1 - fr) + N[tB] * fr, v = fil * (0.55 + 0.9 * near) + nod * 1.4 + near * heat * 0.4;
    const k = clamp(Math.floor(v * 4.2 + bayer(i, j) * 0.9), 0, 6), hot = clamp(near * heat * 1.6, 0, 1);
    const A = WEB_SEA[k], B = WEB_HOT[k];
    buf[o] = (255 << 24 | ((A[2] + (B[2] - A[2]) * hot) | 0) << 16 | ((A[1] + (B[1] - A[1]) * hot) | 0) << 8 | ((A[0] + (B[0] - A[0]) * hot) | 0)) >>> 0;
  }
  ctx.putImageData(WEB.img, 0, 0);
  // the hole and its disk, hotter and hotter; jets as it nears the crescendo
  const hl = clamp(Math.floor(1 + p * 3), 1, 3);
  if (p > 0.5) drawJets(cx, cy, Rp, (p - 0.5) * 3 * imp, false);
  const sp = bhSprite(Math.min(Math.round(Rp), 110), Math.floor(WEB.t * (6 + p * 30)) % 8, hl);
  drawScaled({ cv: sp.cv, k: Rp > 110 ? Rp / 110 : 1 }, cx, cy);
  // flashes as it builds, and white at the crescendo
  const fl = WEB.flash + (p > 0.85 && hash01(FRAME >> 1, 0, 9720) < (p - 0.85) * 2 ? 0.35 : 0) + (E ? smooth01(0, WEB_END.implode, et) * 0.6 : 0);
  if (fl > 0) { ctx.fillStyle = `rgba(255,250,240,${Math.min(1, fl).toFixed(3)})`; ctx.fillRect(0, 0, w, h); }
}
