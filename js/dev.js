'use strict';
// ---------------------------------------------------------------------------
// Dev overlay. Always available for now (single player); gate it again by
// making DEV.enabled depend on something like ?dev before a public release.
//   Shift+D  toggles dev mode (so does `, which in the Archive is the only
//            way: Shift blinks there): the stats panel (the build, stage, progress
//            to the next evolution, run time, fps, nearest coast) and the
//            keys below.
//            The keys below do nothing while dev mode is off.
//   H        hitboxes: hull, eat reach, obstacles, piers, and everything that
//            can (cyan) or can't (red) be eaten right now
//   Shift+C  jump to the nearest port city on a continent
//   T        title card: show the next title layout (js/title.js)
//   J        a jackpot, now, even with jackpots off (js/jackpot.js)
//   V        the witnesses' flyaways on/off (js/witness.js)
//   L        level up now (opens the skill picker; js/levelup.js), switching
//            powerups on if they were off
//   K        powerups (level-ups and skills) on/off; off by default (js/skills.js)
//   ]        step up, for testing evolutions and set pieces: in the first
//            half of a form it grows it to 99% (eat a little to evolve, or
//            watch its set piece start); in the second half it evolves into
//            the next form at its starting size (0%). So presses alternate
//            99%, next form, 99%, ... On the last form, full size
//   [        down the ladder, to the previous form at its starting size
// (Plain D steers, hence Shift+D.)
// ---------------------------------------------------------------------------

const DEV = {
  enabled: true,
  panel: false, hit: false, el: null,
  last: 0, frames: 0, acc: 0, fps: 0, worst: 0, worstWin: 0,
  stage: -1, stageT0: 0, coast: null, coastT: -9,
};

addEventListener('keydown', e => {
  if (!DEV.enabled || e.repeat) return;
  // Shift+D, or ` (in the Archive only `: there Shift is the blink, and D steps aside)
  if (e.code === 'Backquote' || (e.code === 'KeyD' && e.shiftKey && !ARCH.on)) {
    DEV.panel = !DEV.panel;
    if (!DEV.panel) DEV.hit = false; // leaving dev mode hides the hitboxes too
    devPanel();
    e.stopImmediatePropagation(); // don't let it steer
    e.preventDefault();
    return;
  }
  if (!DEV.panel) return; // every other dev key needs dev mode (Shift+D or `)
  if (e.code === 'KeyH' && !e.shiftKey) {
    DEV.hit = !DEV.hit;
    devPanel();
  } else if (e.code === 'KeyT' && !e.shiftKey) {
    cycleTitle();
  } else if (e.code === 'KeyV' && !e.shiftKey) {
    WIT.on = !WIT.on; // the flyaways (the record keeps going either way)
    devPanel();
  } else if (e.code === 'KeyJ' && !e.shiftKey) {
    JACK.it = null; const k = jackKind(); if (k) jackSpawn(k); // a jackpot, now
    devPanel();
  } else if (e.code === 'KeyC' && e.shiftKey) {
    devJumpToCity();
    DEV.coastT = -9;
  } else if (e.code === 'BracketRight') {
    if (ARCH.on) archDevNext(); // the Archive: on to the next section, or out, or on up the pyramid
    else if (boat.cls.space === 'web' && growthProgress() >= 0.5) boat.lenTarget = STAGES[boat.stage].maxLen; // the last form: full grown, and the ending
    else if (growthProgress() < 0.5) devGrowTo(0.99); // early in a form (it may already be eating) → 99% of it
    else devShiftStage(1);                       // late in it → the next form at 0%
    devPanel();
  } else if (e.code === 'BracketLeft') {
    if (!ARCH.on) devShiftStage(-1);
    devPanel();
  } else if (e.code === 'KeyL' && !e.shiftKey) {
    setPowerups(true);
    LV.queue++;
  } else if (e.code === 'KeyK' && !e.shiftKey) {
    setPowerups(!POWERUPS.on);
    devPanel();
  }
}, true);

function fmtTime(s) {
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0');
}

function devPanel() {
  if (!DEV.el) {
    DEV.el = document.createElement('div');
    Object.assign(DEV.el.style, {
      position: 'fixed', left: '8px', top: '8px', zIndex: 10, pointerEvents: 'none', whiteSpace: 'pre',
      font: '12px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', color: '#f2fdff',
      background: 'rgba(10,16,40,0.74)', padding: '6px 9px', borderRadius: '4px',
    });
    document.body.appendChild(DEV.el);
  }
  DEV.el.style.display = DEV.panel ? 'block' : 'none';
  if (!DEV.panel) return;
  const S = STAGES[boat.stage], next = STAGES[boat.stage + 1];
  const pct = Math.floor(growthProgress() * 100);
  const lines = [
    `build    ${BUILD.n} (${BUILD.date}): ${BUILD.label}`,
    `stage    ${boat.stage + 1}/${STAGES.length} ${S.def}   len ${boat.len.toFixed(1)}  zoom ${ZOOM < 0.1 ? ZOOM.toPrecision(2) : ZOOM.toFixed(2)}`,
    next ? `evolve   ${pct}% → ${next.def}` : `evolve   ${pct}% → max size (next form not built)`,
    `time     ${fmtTime(T)}   this stage ${fmtTime(T - DEV.stageT0)}`,
    `fps      ${Math.round(DEV.fps)}   worst frame ${Math.round(DEV.worst)} ms`,
    devRecordLine(),
    POWERUPS.on ? `level    ${LV.level}   level-ups this form ${LV.passed}/${LEVEL_AT.length}${LV.queue ? '   ' + LV.queue + ' waiting' : ''}   [L: level up now]   [K: powerups off]`
      : `level    powerups off (level-ups and skills)   [K: on]   [L: on, and level up now]`,
    `skills   ${skillOrder.length ? skillOrder.map(id => id + ' ' + (skillLv[id] || 0) + (!POWERUPS.on ? ' (powerups off)' : skillOn(id) ? '' : ' (off here)')).join(', ') : 'none'}`,
    `hitboxes ${DEV.hit ? 'on' : 'off'}   [H]     step ] 99% / next form   [ back`,
    `coast    ${DEV.coast ? (DEV.coast.r / 1000 * 1.4).toFixed(1) + ' km ' + compass(DEV.coast.a) : 'none within 170 km'}   [Shift+C: jump to a port city]`,
  ];
  lines.splice(5, 0, `combo    x${COMBO.mult.toFixed(1)} (${COMBO.n} in a row, best x${COMBO.best.toFixed(1)})   jackpot ${JACK.it ? JACK.it.kind + ' out there, ' + Math.max(0, JACK_LIFE - JACK.it.t).toFixed(0) + ' s left' : !JACKPOTS.on ? 'off' : jackKind() ? 'in ' + Math.max(0, JACK.next).toFixed(0) + ' s' : 'none here'} (${JACK.caught} caught)   [J: one now]`);
  if (ARCH.on) { DEV.el.textContent = [lines[0], lines[4], ...archDevLines()].join('\n'); return; } // (in the Archive: only that)
  if (boat.cls.space === 'orbit') { // in orbit: what is left of the planet
    lines.pop();
    const labs = GLOBE.labels.slice(1).filter(L => L.km2 > 400), left = k => labs.filter(L => L.kind === k && !L.eaten).length; // (not counting islets)
    const feats = k => SURF.feats.filter(f => f.kind === k && !featGone(f)).length;
    lines.push(`planet   ${left(G_LAND)} of ${labs.filter(L => L.kind === G_LAND).length} continents, ${left(G_ICE)} pieces of ice, ${feats('city')} cities, ${feats('volcano')} volcanoes, ${feats('storm')} hurricanes, ${SURF.sats.filter(s => !s.eaten).length} satellites left`);
    lines.push(`         moon ${['in orbit', 'falling', 'down'][SPACE.moon.state]} (pulled down at ${MOON_AT * 100}% grown, or when the planet is bare)   planet ${['whole', 'breaking up', 'gone'][SPACE.planet.state]} (from the moon's impact)`);
  }
  if (boat.cls.space === 'core' || boat.cls.space === 'sol' || boat.cls.space === 'galaxy') { // the 3D forms (ball.js)
    lines.pop();
    if (boat.cls.space === 'sol') { // the star system: the comet on its rails (sol.js)
      const S = SOL, L = S.leg, tg = S.tgt;
      lines.push(`comet    cruising ${(S.cruise * S.rate).toFixed(2)} Sun radii/s (${S.cruise.toFixed(2)}, up to ${SOL_VMAX}, x${S.rate.toFixed(2)})   ${S.punches} punches, ${S.assists} assists${S.intro ? '   zooming out ' + S.intro.t.toFixed(1) + ' s (x' + solZoom().toFixed(0) + ')' : ''}`);
      lines.push(`way      ${tg ? 'to ' + tg.name + (tg !== S.sun ? ' (worn ' + (tg.dmg * 100).toFixed(0) + '%, ' + tg.hits + ' hits, punched lately ' + tg.seen.toFixed(1) + ', its radius ' + (tg.R / boat.len * 2).toFixed(1) + ' of yours)' : '') : 'none'}${L && L.X ? '   round ' + L.X.name : ''}${L ? '   ' + ((L.len - L.l) / SUN_R).toFixed(1) + ' Sun radii to go' : ''}${S.want ? '   next ' + S.want.name : ''}`);
      lines.push(`system   ${S.bodies.filter(b => !b.gone).length} of ${S.bodies.length} worlds and moons left, ${S.rocks.filter(k => !k.gone).length} belt rocks, ${S.shards.length} shards falling in   the Sun ${S.open ? 'the target' : 'the target at ' + SUN_OPEN * 100 + '% grown, or with nothing else left'}${S.col ? '   collapsing ' + S.col.t.toFixed(1) + ' s' : ''}   debris ${VX.parts.length} sparks`);
    } else {
      const B = BALL, u = boat.cls.space === 'galaxy' ? 'ly' : 'km', Wd = WRECK.on ? WRECK.world : SOL.on ? SOL.world : GAL3.world, W = Wd && Wd.prim;
      const orbit = W ? `${(vlen(B.v) / W.vs).toFixed(2)}x a skimming orbit (${Math.round(vlen(B.v))} ${u}/s)   apogee ${(W.apoOf(B.E) / W.R).toFixed(2)} radii (${W.lo} to ${W.hi})   ${B.path && B.path.hit ? 'slam in ' + B.path.hit.t.toFixed(1) + ' s' : 'no slam ahead'}` : `in transit ${B.tr ? (B.tr.step ? 'dashing' : B.tr.t.toFixed(1) + ' of ' + B.tr.T.toFixed(1) + ' s') : ''}   ${B.path && B.path.hit ? 'slam in ' + B.path.hit.t.toFixed(1) + ' s' : ''}`;
      lines.push(`flight   ${orbit}   ${B.slams} slams   heat ${B.heat.toFixed(2)}${B.intro ? '   intro ' + B.intro.t.toFixed(1) + ' s' : ''}${B.fin ? '   finale' : ''}`);
      if (boat.cls.space !== 'galaxy') lines.push(`camera   ${B.pov > 0.5 ? 'in you' : B.dive > 0.5 ? 'behind you' : 'over you'} (in ${(B.pov * 100).toFixed(0)}%, behind ${(B.dive * 100).toFixed(0)}%)   debris ${CHUNKS.length} chunks, ${VX.parts.length} sparks`);
      if (boat.cls.space === 'core') lines.push(`planet   ${(WRECK.planet.vol / WRECK.planet.vol0 * 100).toFixed(0)}% left   moon ${WRECK.moon.gone ? 'eaten' : (WRECK.moon.vol / WRECK.moon.vol0 * 100).toFixed(0) + '% left'}   the core gives at ${WK_HARD_UNTIL * 100}% grown`);
      if (boat.cls.space === 'galaxy') lines.push(`galaxy   ${(vlen(BALL.p) / 1000).toFixed(1)}k ly from the core   eaten ${GAL3.eaten} of ${GAL3.n} clouds   disk ${(GAL3.disk / boat.lenTarget ** 2).toFixed(2)} of you   the core ${GAL3.merge ? 'merging ' + GAL3.merge.t.toFixed(1) + ' s' : GAL3.open ? 'open' : 'gives at ' + CORE_OPEN * 100 + '% grown'}`);
    }
  }
  if (boat.cls.space === 'web') { // the end (web.js)
    lines.pop();
    const B = BALL, W = WEB.world && WEB.world.prim;
    if (W) lines.push(`flight   ${(vlen(B.v) / W.vs).toFixed(2)}x a circular orbit (${Math.round(vlen(B.v))} Mly/s)   ${(vlen(B.p) / 1000).toFixed(1)}k Mly from the middle   apogee ${(W.apoOf(B.E) / 1000).toFixed(1)}k Mly (${W.lo * W.R / 1000}k to ${W.hi * W.R / 1000}k)${B.intro ? '   intro ' + B.intro.t.toFixed(1) + ' s' : ''}`);
    lines.push(`the web  eaten ${WEB.eaten} of ${WEB.n} clouds, ${WEB.sc} superclusters, ${WEB.qs.filter(q => q.gone).length} of ${WEB.qs.length} quasars, ${WEB.ps.filter(q => q.gone).length} of ${WEB.ps.length} pulsars   disk ${(WEB.disk / boat.lenTarget ** 2).toFixed(2)} of you   wide view ${(WEB.wide * 100).toFixed(0)}%   ${WEB.t.toFixed(0)} s (full grown by ${WEB_T} s anyway)${WEB.end ? '   ending: ' + WEB.end.t.toFixed(1) + ' s' : ''}`);
  }
  if (boat.cls.def === 'isle') { // where the floating island's growth comes from (mass eaten)
    const k = v => (v / 1e6).toFixed(1) + 'M', E = ISLE_STATS;
    lines.push(`eaten    trench ${k(E.trench)}  cities ${k(E.city)}  massifs ${k(E.mtn)}  storms ${k(E.storm)}   (${ISLE_FED.towns} towns, ${ISLE_FED.metros} metros, ${ISLE_FED.peaks} massifs)`);
  }
  DEV.el.textContent = lines.join('\n');
}

function compass(a) {
  return ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'][Math.round(((a % (2 * Math.PI)) + 2 * Math.PI) / (Math.PI / 4)) % 8];
}

// Nearest continent land along 24 rays (coarse; refreshed every couple of seconds).
function nearestCoast(x, y) {
  let best = null;
  const keep = CONT_FINEST;
  CONT_FINEST = 64;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    for (let r = 0; r < 120000 && (!best || r < best.r); r += Math.max(60, r * 0.03)) {
      if (contDist(x + ca * r, y + sa * r) > 0) { best = { r, a }; break; }
    }
  }
  CONT_FINEST = keep;
  return best;
}

// Jump straight to the previous / next form at its starting size. Past the
// last form, grow it to full size instead. The camera snaps to the new zoom.
function devShiftStage(dir) {
  const i = boat.stage + dir, S = STAGES[boat.stage];
  if (i >= STAGES.length) {
    if (!S.maxLen) return;
    boat.len = boat.lenTarget = S.maxLen;
    boat.cls = makeClass();
    syncLevelUps();
  } else if (dir > 0 && !S.finale) {
    evolve(); // the real thing (the sky ship tears its hillside out, and so on)
  } else {
    setStage(Math.max(0, i));
  }
  boat.vx = boat.vy = 0;
  if (!boat.cls.fly) boat.alt = 0; // boats sit straight back on the water
  if (hullHits(boat.x, boat.y, boat.a)) [boat.x, boat.y] = findWater(boat.x, boat.y, -0.05);
  zoomTo(zoomFor(boat.len), true);
  const L = boat.cls.len;
  sparkle(boat.x, boat.y, 24, L * 0.9, L * 1.6);
  boat.flash = 0.4;
}

// Grow the current form to a fraction of the way to its evolution (or full size).
function devGrowTo(f) {
  const S = STAGES[boat.stage], top = isFinite(S.evolveAt) ? S.evolveAt : S.maxLen;
  if (!top) return;
  boat.len = boat.lenTarget = lenAtProgress(f, S);
  boat.cls = makeClass();
  syncLevelUps(); // (a dev jump hands out no level-ups: L does)
  if (!boat.cls.space && hullHits(boat.x, boat.y, boat.a)) [boat.x, boat.y] = findWater(boat.x, boat.y, -0.05);
  zoomTo(zoomFor(boat.len), true);
  boat.flash = 0.4;
}

// Park the boat in the water off the nearest metro, parallel to the shore.
function devJumpToCity() {
  const cx0 = Math.floor(boat.x / CITY.METRO), cy0 = Math.floor(boat.y / CITY.METRO), ms = [];
  for (let cy = cy0 - 8; cy <= cy0 + 8; cy++) for (let cx = cx0 - 8; cx <= cx0 + 8; cx++) {
    const m = centreOf(cx, cy, true);
    if (m) ms.push(m);
  }
  ms.sort((a, b) => Math.hypot(a.x - boat.x, a.y - boat.y) - Math.hypot(b.x - boat.x, b.y - boat.y));
  const keep = CONT_FINEST;
  CONT_FINEST = 4;
  for (const m of ms) {
    let best = null;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      for (let r = 0; r < 3000 && (!best || r < best.r); r += 25) {
        if (contDist(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r) < -1) { best = { r, a }; break; }
      }
    }
    if (!best) continue;
    const ha = best.a + Math.PI / 2, fly = boat.cls.fly, step = Math.max(4, boat.cls.len * 0.05);
    for (let r = best.r; r < best.r + Math.max(1200, boat.cls.len * 3); r += step) {
      const x = m.x + Math.cos(best.a) * r, y = m.y + Math.sin(best.a) * r;
      // boats need open water; flyers just need to be clear of walls, a little way off the coast
      const wet = fieldPoint(x, y) < 0, clear = fly ? contDist(x, y) < -boat.cls.len * 0.6 : F_cd < -boat.cls.len * 2;
      if (wet && clear && !hullHits(x, y, ha)) {
        CONT_FINEST = keep;
        boat.x = x; boat.y = y; boat.a = ha; boat.vx = boat.vy = 0;
        cam.x = x; cam.y = y;
        return;
      }
    }
  }
  CONT_FINEST = keep;
}

// Called once per frame from main.js with the rAF timestamp.
function devTick(now) {
  if (DEV.stage !== boat.stage) { DEV.stage = boat.stage; DEV.stageT0 = T; }
  if (!DEV.enabled) return;
  const d = DEV.last ? now - DEV.last : 16.7;
  DEV.last = now;
  DEV.frames++; DEV.acc += d; DEV.worstWin = Math.max(DEV.worstWin, d);
  if (DEV.acc >= 500) {
    DEV.fps = (DEV.frames * 1000) / DEV.acc; DEV.worst = DEV.worstWin;
    DEV.frames = 0; DEV.acc = 0; DEV.worstWin = 0;
    if (DEV.panel && T - DEV.coastT > 2 && !boat.cls.space) { DEV.coast = nearestCoast(boat.x, boat.y); DEV.coastT = T; }
    if (DEV.panel) devPanel();
  }
  if (DEV.hit && !zoomTr && lastView) {
    // (while the planet curves, the frame was drawn bigger than the screen and warped: line up the middle)
    ctx.save();
    ctx.translate(-Math.round((lastView.w - VW) / 2), -Math.round((lastView.h - VH) / 2));
    drawHitboxes();
    ctx.restore();
  }
}

// ---- hitboxes (1px art-pixel outlines on the main canvas) ------------------------------
const HB = { eat: '#3ff0ff', block: '#ff4d4d', pier: '#ffa53f', hull: '#5dff6a', probe: '#ffe14d', reach: 'rgba(93,255,106,0.45)' };

function hbLine(x0, y0, x1, y1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, n = 0;
  for (;;) {
    ctx.fillRect(x0, y0, 1, 1);
    if ((x0 === x1 && y0 === y1) || ++n > 4000) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function hbCircle(cx, cy, r) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
  if (r < 1) { ctx.fillRect(cx, cy, 1, 1); return; }
  let x = r, y = 0, err = 1 - r;
  while (x >= y) {
    for (const [a, b] of [[x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y]]) ctx.fillRect(cx + a, cy + b, 1, 1);
    y++;
    if (err < 0) err += 2 * y + 1; else { x--; err += 2 * (y - x) + 1; }
  }
}

// world -> screen, using the view of the frame just drawn
function hbS(x, y) { return [x * lastView.R - lastView.ox, y * lastView.R - lastView.oy]; }

function hbWorldCircle(x, y, r, col) {
  ctx.fillStyle = col;
  const [sx, sy] = hbS(x, y);
  hbCircle(sx, sy, r * lastView.R);
}

function hbCapsule(ax, ay, bx, by, r, col) {
  ctx.fillStyle = col;
  const R = lastView.R, [sax, say] = hbS(ax, ay), [sbx, sby] = hbS(bx, by), rp = r * R;
  hbCircle(sax, say, rp);
  hbCircle(sbx, sby, rp);
  const L = Math.hypot(sbx - sax, sby - say);
  if (L > 0.5) {
    const nx = -(sby - say) / L * rp, ny = (sbx - sax) / L * rp;
    hbLine(sax + nx, say + ny, sbx + nx, sby + ny);
    hbLine(sax - nx, say - ny, sbx - nx, sby - ny);
  }
}

function drawHitboxes() {
  const { ox, oy, R } = lastView;
  const x0 = ox / R, y0 = oy / R, x1 = (ox + lastView.w) / R, y1 = (oy + lastView.h) / R;
  const col = ok => ok ? HB.eat : HB.block;
  // islands the carrier could swallow
  if (boat.stage >= EAT_STAGE.island) {
    for (const I of visIslands) if (smallFade(2 * I.Rmax * 0.85) > 0) for (const lb of I.lobes) hbWorldCircle(I.cx + lb.x, I.cy + lb.y, I.r * I.sx * lb.s, col(canEat('island', 2 * I.Rmax * 0.85)));
  }
  // piers / docks (solid unless edible)
  for (const C of visContents) {
    for (const pi of C.pierInfo) {
      if (GONE.has(pi.id)) continue;
      ctx.fillStyle = canEat(pi.kind, pi.fit) ? HB.eat : HB.pier;
      for (const r of pi.rects) {
        const [a, b] = hbS(r.x, r.y), [c, d] = hbS(r.x + r.w, r.y + r.h + 0.8);
        hbLine(a, b, c, b); hbLine(c, b, c, d); hbLine(c, d, a, d); hbLine(a, d, a, b);
      }
    }
    for (const o of C.objs) {
      const c = o.capt;
      if (c && !GONE.has(c.id)) hbWorldCircle(c.x, c.y, c.r, col(canEat(c.kind, c.fit)));
    }
    for (const b of C.dyn.buoys) if (!GONE.has(b.id)) hbWorldCircle(b.x, b.y - 0.3, 0.6, col(canEat('buoy', 3)));
    for (const b of C.dyn.boats) {
      if (GONE.has(b.id)) continue;
      const ca = Math.cos(b.a), sa = Math.sin(b.a);
      hbCapsule(b.x - ca * 3.8, b.y - sa * 3.8, b.x + ca * 3.8, b.y + sa * 3.8, 2.7, col(canEat('moored', 12)));
    }
  }
  // drifting parts and fish
  if (smallFade(1.7) > 0) for (const p of partsInRect(x0, y0, x1, y1)) if (smallFade(p.fit) > 0) hbWorldCircle(p.x, p.y, p.fit * 0.45, col(canEat('part', p.fit)));
  for (const s of schools) for (const m of s.members) { const [x, y] = memberPos(s, m); hbWorldCircle(x, y, 0.2, col(canEat('fish', 0.5))); }
  for (const f of bigFish) {
    const ca = Math.cos(f.a), sa = Math.sin(f.a), hl = Math.max(0, f.len / 2 - f.wid / 2);
    hbCapsule(f.x - ca * hl, f.y - sa * hl, f.x + ca * hl, f.y + sa * hl, f.wid * 0.45, col(canEat(f.kind, f.len)));
  }
  // whole cities and massifs the floating island could swallow
  drawIsleHitboxes(x0, y0, x1, y1);
  // NPC craft and birds
  for (const n of npcs) { const [a, b, c, d] = npcSegment(n); hbCapsule(a, b, c, d, n.beam * 0.48, col(canEat(n.kind, n.len))); }
  if (boat.stage >= EAT_STAGE.bird) for (const g of gulls) hbWorldCircle(g.x, g.y, 1, HB.eat);
  // the player: eat reach, hull capsule, collision probes
  const [ax, ay, bx, by, rb] = hullCapsule();
  hbCapsule(ax, ay, bx, by, eatReach(rb), HB.reach);
  if (magnetExtra()) hbCapsule(ax, ay, bx, by, eatReach(rb) + magnetExtra(), HB.reach); // the Suction skill's magnet (pickups only)
  for (let i = 1; i < lastMouths.length; i++) { const m = lastMouths[i]; hbWorldCircle(m.ax, m.ay, m.r, HB.reach); } // skills' mouths
  hbCapsule(ax, ay, bx, by, rb, HB.hull);
  ctx.fillStyle = HB.probe;
  const ca = Math.cos(boat.a), sa = Math.sin(boat.a);
  for (const [u, v] of boat.cls.probes) {
    const [sx, sy] = hbS(boat.x + u * ca - v * sa, boat.y + u * sa + v * ca);
    ctx.fillRect(Math.round(sx) - 1, Math.round(sy), 3, 1);
    ctx.fillRect(Math.round(sx), Math.round(sy) - 1, 1, 3);
  }
}

// The record and the witnesses (record.js, witness.js): what's been eaten, who's spoken, and
// what the people here have heard of you.
function devRecordLine() {
  const C = boat.cls.space ? null : cultureAt(boat.x, boat.y), H = C && heardAt(boat.x, boat.y);
  const here = C ? `   here: ${C.people} (${C.temper.toLowerCase()}, ${C.obs.toLowerCase()}), ${AWARE_WORDS[awarenessAt(boat.x, boat.y)]}, heard ${H.h.toFixed(1)} for ${Math.round(H.since)} s` : '';
  return `record   ${REC.groups.size} groups, ${fmtN(REC.things)} things, ${fmtN(REC.souls)} souls, ${fmtN(REC.spoke)} lines kept   flyaways ${WIT.on ? 'on' : 'off'} [V]${here}`;
}
