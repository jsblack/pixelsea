'use strict';
// ---------------------------------------------------------------------------
// The Witnesses: what you eat talks (docs/GAMEPLAN.md).
//
// record.js names each thing you eat and hands it here (witnessAte). Two
// things come of it:
//   labels   a little flyaway of what it was ("+BARREL OF SALT COD"), rising
//            off it and fading: for everything on the raft and the tug, then
//            only for the bigger things (boats, islands, cities)
//   lines    its people speaking, chat style: a handle in their culture's
//            colours and what they say, picked from LINES by who they are
//            (an owner, a crew, an island, a town, a plane) and by how much
//            they'd heard of you (cultures.js). On the raft and the tug a line
//            rises from the thing and fades; from the small ship it rises and
//            then flies into a column at the right edge of the screen; from
//            the sky ship it goes straight to the column, which becomes a
//            torrent. Never more than WIT_RATE lines a second: the rest of the
//            souls that went roll up ("+3,412 MORE FROM WESTBANK").
// ?witness=0 turns it off; in dev mode V toggles it.
// ---------------------------------------------------------------------------

const WIT = { on: !/[?&]witness=0/.test(location.search), floats: [], labels: [], col: [], queue: [], rolls: new Map(), tokens: 4, scroll: 0, t: 0, said: [], gone: 0 };
const WIT_RATE = 12;          // lines a second, at most
const WIT_FLOAT_LIFE = 3.2;   // s a line floats over the thing on the raft and the tug
const WIT_COL_LIFE = 11;      // s a line stays in the column
const WIT_GONE_T = 1.5;       // s the chat takes to fade away once you're in space
const WIT_TEXT = '#e8eeff', WIT_LABEL = '#fff4c0', WIT_NOTE = '#e8d8a8';

// ---- what they say --------------------------------------------------------------------------
// By who's speaking, then by awareness: [unaware, rumours, preparing, resigned]. Slots: {THING} what
// was eaten, {PLACE} where, {PEOPLE} its people, {OBS} their running joke, {YOU} what you are now,
// {CHANT} the run's name, {PREV} somewhere you ate before, {NB} the people next door, {N} a number.
const LINES = {
  owner: [
    ['THAT WAS MY {THING}', 'OI! MY {THING}!', 'LUNCH WAS IN THAT', 'I WAS GOING TO FIX THAT', 'WELL, THAT\'S GONE', 'HAS ANYONE SEEN MY {THING}?', 'IT JUST ATE IT??', 'WHAT IS THAT THING'],
    ['IT\'S THE {YOU} FROM THE STORIES', 'THEY SAID IT EATS EVERYTHING. IT DOES', 'MY COUSIN SAW THIS AT {PREV}', 'TOLD YOU IT WAS REAL', 'IS THAT THE ONE THAT ATE {PREV}?'],
    ['TOLD YOU TO TIE IT DOWN', 'WE PRACTISED FOR THIS', 'HIDE THE REST!', 'THE {NB} WARNED US', 'NOT THE {THING}!'],
    ['TAKE IT. TAKE IT ALL', 'AN HONOUR, {CHANT}', 'IT WAS ALWAYS YOURS', 'O7', 'GO ON THEN'],
  ],
  fish: [
    ['THAT WAS DINNER', 'MY BIG CATCH!!', 'I HAD HIM ON THE LINE', 'NOOO, {THING}'],
    ['IT EATS FISH NOW TOO', 'THE FISH KNEW BEFORE WE DID'],
    ['PULL THE NETS IN!', 'NOBODY FISH TODAY'],
    ['AN OFFERING, {YOU}', 'FISH FOR THE {YOU}'],
  ],
  gull: [['SKRAA', 'SKRAA SKRAA', 'SKRAAAAA!!', '(GULL NOISES)', 'SKR?', 'SKRAA :(']],
  craft: [
    ['IS THAT A {YOU}??', 'PADDLE!!', 'WHY IS IT LOOKING AT US', 'ROW ROW ROW ROW', 'WE JUST PAINTED HER', 'THIS IS FINE', 'HELLO??', 'TURN AROUND TURN AROUND', 'ANYWAY, ABOUT {OBS}...', 'MAN OVERBOARD. ALL OF US',
      'IT\'S GAINING', 'WE\'RE BEING TOWED. BY WHAT', 'FIRST DAY ON THE JOB', 'ROW HARDER, {N} MORE MILES', 'WAVE AT IT?'],
    ['IT\'S REAL. THE {YOU} IS REAL', 'MUM SAID THIS WOULD HAPPEN', 'SOMEBODY FILM THIS', '{CHANT}!!', 'IT ATE {PREV}. WE\'RE NEXT', 'THAT\'S THE THING FROM THE NEWS'],
    ['ALL HANDS, AS DRILLED', 'THE {NB} WARNED US', 'LIFE JACKETS ON!', 'WE CAME TO SEE IT AND IT SAW US', 'HARD TO PORT! NO, THE OTHER PORT'],
    ['O7', 'FAIR WINDS, {YOU}', 'WE CAME TO BE EATEN', 'TAKE US, {CHANT}', 'WORTH IT', '<3'],
  ],
  harbour: [
    ['BUOY {N} HAS GONE DARK', 'WHO TOOK THE PIER', 'PIER CLOSED UNTIL FURTHER NOTICE', 'HARBOR FEES DUE TUESDAY', 'THE {YOU} DID NOT PAY THE FEE', 'THAT PIER WAS LISTED'],
    ['THE {YOU} IS IN THE HARBOR', 'NOBODY TOLD THE HARBORMASTER', 'CHAIN THE BOATS!'],
    ['HARBOR CLOSED. GO HOME', 'WE MOVED THE GOOD BOATS INLAND'],
    ['THE HARBOR IS YOURS', 'WE LEFT THE LIGHTS ON FOR YOU'],
  ],
  island: [
    ['ANYWAY, ABOUT {OBS}...', 'WAIT, WHERE IS THE SEA GOING', 'MY TEA', 'GRAN, LOOK OUT THE WINDOW', '{PLACE} IS MOVING??', 'THE GOATS KNEW', 'WHO\'S ON THE BELL TODAY', 'IS IT A WHALE', 'I JUST MOVED HERE', 'WE\'RE TILTING', 'THE SCHOOL IS LEAVING', 'I LEFT THE OVEN ON',
      'THE LIGHTHOUSE IS FACING THE WRONG WAY', 'THE FERRY ISN\'T DUE TILL 4', 'ALL OF {PLACE}?', 'MY WASHING!', 'I FELT THAT IN MY TEETH'],
    ['IT\'S THE THING THAT ATE {PREV}', 'WE THOUGHT IT WAS A MYTH', '{CHANT} {CHANT} {CHANT}', 'IT\'S BIGGER THAN THE PAPERS SAID', 'MY AUNT IN {PREV}... OH NO', 'TOLD YOU. TOLD YOU ALL'],
    ['TO THE BOATS!', 'RING THE BELL!', 'WE BUILT A WALL. IT ATE THE WALL', 'WE HAVE TICKETS TO SEE YOU', 'EVACUATE {PLACE}!', 'THE MAYOR LEFT FIRST. TYPICAL'],
    ['WE PAINTED YOU ON THE CHAPEL', '{PLACE} WELCOMES YOU', 'TAKE US TOO', 'WE NAMED A CHEESE AFTER YOU', 'ALL HAIL THE {YOU}', 'WE WAITED SO LONG', 'O7 O7 O7'],
  ],
  country: [
    ['MY LAWN', 'THE COWS ARE GOING UP', 'OUR BARN JUST LEFT', 'NICE WEATHER FOR IT', 'HARVEST IS IN EARLY, THEN', 'THE SHEEP!!', 'FLOAT, CABBAGES, FLOAT', 'IS THAT A SKY SHIP?',
      'THE SCARECROW DID NOTHING', 'MY PRIZE MARROW!', 'TRACTOR\'S GONE UP', 'THE HENS!! THE HENS', 'FIRST RAIN, NOW THIS'],
    ['IT ATE {PREV}. NOW IT\'S EATING US', 'THE RADIO WAS RIGHT', '{CHANT} IN THE CHAT'],
    ['GET THE TRACTOR IN THE BARN', 'DIG A HOLE. DEEPER', 'WE SALTED THE FIELDS. NO REASON'],
    ['ACCEPT OUR HUMBLE TURNIPS', 'TAKE THE FARM, LEAVE THE DOG', 'O7'],
  ],
  town: [
    ['MY COMMUTE JUST GOT SHORTER', 'WIFI IS DOWN', 'THE ROOF IS GONE', 'I LIVE HERE??', 'WHO ATE THE HIGH STREET', 'TRAFFIC IS WORSE THAN USUAL', 'MY CAR!!', 'NOT THE BAKERY!!', 'ANYWAY, ABOUT {OBS}...', 'I WAS ON HOLD FOR 40 MINUTES',
      'WHO PARKED A SKY SHIP ON MY STREET', 'MY CAT IS IN THERE', 'WE JUST REDID THE KITCHEN', 'IS THIS ABOUT THE PARKING TICKETS', 'BUS {N} IS NOT COMING', 'GOODBYE, LITTLE SHOP', 'HONEY, THE HOUSE', 'HELLO FROM THE AIR!'],
    ['IT\'S THE THING THAT ATE {PREV}', 'IT\'S ON EVERY CHANNEL', 'LIVE FROM {PLACE}: WE ARE NOT FINE', '{CHANT}!!!', 'HYPE TRAIN', 'POG',
      'THE {PEOPLE} SAID IT WAS COMING', 'IT\'S REAL AND IT\'S HERE', 'DID IT EAT {PREV} TOO?', 'MY GROUP CHAT CALLED IT'],
    ['SHELTER IN PLACE. THE PLACE IS GOING', 'THE ARMY IS HERE. NOW IT ISN\'T', 'COUNCIL MEETING AT 6, IF', 'WE PUT UP POSTERS'],
    ['{PLACE} LOVES YOU', 'SEE YOU ON THE OTHER SIDE', 'F', 'WE MADE BANNERS', 'TAKE THE TOWN HALL FIRST PLS'],
  ],
  air: [
    ['CAPTAIN SAYS WE\'RE BEING EATEN', 'SEAT 14C, STILL BUCKLED', 'WE WENT UP FOR THE VIEW', 'SIGNAL LOST', 'TURBULENCE?', 'WHO ORDERED THE {YOU}', 'IS THIS A LAYOVER'],
    ['THAT\'S THE {YOU}! WINDOW SEAT!', 'NO REFUNDS?', 'IT ATE {PREV} THIS MORNING'],
    ['BRACE BRACE BRACE', 'MAYDAY. ALSO, HELLO'],
    ['WE FLEW OUT TO MEET YOU', 'PLEASE ENJOY BEING EATEN'],
  ],
  city: [
    ['{PLACE} IS LEAVING THE GROUND', 'MY RENT!', 'THE MAYOR IS ON A BOAT', 'THE STADIUM, MID GAME', 'WHY IS THE SKYLINE TILTING', 'MY PLANTS', 'ANYWAY, ABOUT {OBS}...', 'TRAIN DELAYED: CITY EATEN', 'I JUST GOT A PROMOTION',
      'THE METRO IS GOING UP. THE WHOLE METRO', 'MY LEASE SAID NOTHING ABOUT THIS', 'THE VIEW FROM FLOOR {N} IS WILD', 'THE ZOO!!', 'REPLY ALL: WE ARE BEING EATEN'],
    ['HYPE TRAIN', '{CHANT} {CHANT}', 'IT ATE {PREV}! IT\'S HERE!', 'POG', 'CLIP IT', 'THIS IS HISTORY', 'W'],
    ['THE SHIELDS! TURN ON THE SHIELDS', 'WE HAVE NO SHIELDS', 'EVACUATION IS OPTIONAL, APPARENTLY', 'THE BUNKER IS FULL'],
    ['F', 'O7', 'SO LONG, {PLACE}', '{PLACE} WAS NEVER THIS FAMOUS', 'WORTH IT', 'WE BUILT YOU A TEMPLE', '<3 <3 <3'],
  ],
  mountain: [['THE PEAK IS LEAVING', 'MY TENT!', 'WE JUST SUMMITED'], ['IT EATS MOUNTAINS NOW'], ['CLIMB DOWN, FAST'], ['THE MOUNTAIN GOES TO YOU']],
  storm: [['STORM CHASER HERE: IT CHASED BACK', 'IT ATE THE WEATHER'], ['IT EATS STORMS??'], ['WE CHASE IT NOW'], ['TAKE THE STORM, LEAVE THE RAIN']],
};
// a crowd's spam, once a town or a city goes
const SPAM = ['F', 'O7', '{CHANT}', 'POG', 'W', 'LOL', '!!!', ':O', 'F F F', '{CHANT}!!', '<3', 'BYE', 'RIP {PLACE}', 'CLIP IT'];
// in the message bottles: fragments of a note (the whole of it waits in the Archive)
const NOTES = ['...IF YOU FIND THIS, IT HAS HAPPENED AGAIN...', '...WE SAW YOU LAST TIME...', '...THE HALLS ARE COLD...', '...DON\'T LOOK UP AT THE...',
  '...YOU WERE SMALLER THEN...', '...KEEP THIS ONE. PLEASE...', '...WE GAVE YOU ANOTHER NAME...', '...IT ALWAYS STARTS WITH A RAFT...'];
const SPEAKER = { owner: 'sea', fish: 'sea', craft: 'sea', harbour: 'sea', island: 'sea', country: 'land', town: 'land', air: 'air', city: 'city', mountain: 'city', storm: 'city' };

function witnessLine(T, g, aware, ctx) {
  const C = T.C, R = Math.random, sets = LINES[ctx], from = ctx === 'spam' ? SPAM : sets[Math.min(aware, sets.length - 1)];
  let tmpl = pick(R, from);
  for (let k = 0; k < 4 && WIT.said.includes(tmpl) && ctx !== 'spam'; k++) tmpl = pick(R, from); // (not what was just said)
  WIT.said.push(tmpl); if (WIT.said.length > 14) WIT.said.shift();
  const other = REC.recent.find(n => n !== g.name) || 'THE SEA';
  const nb = culture(C.cx + (R() < 0.5 ? -1 : 1), C.cy + ((R() * 3) | 0) - 1).people;
  const text = tmpl.replace(/\{(\w+)\}/g, (m, k) => ({
    THING: T.name || 'HOUSE', PLACE: g.name, PEOPLE: C.people, OBS: C.obs, YOU: youWord(), CHANT: REC.name, PREV: other, NB: nb, N: String(2 + ((R() * 60) | 0)),
  })[k] ?? m);
  // speakers: a pool sized to the group, so the regulars of a small place come back
  const pool = 4 + Math.ceil(Math.sqrt(Math.max(1, g.souls))), who = g.key + '#' + ((R() * pool) | 0);
  const user = ctx === 'gull' ? 'GULL_' + (strHash(who) % 900 + 100) : handle(C, who, SPEAKER[ctx] || 'land');
  return { user, col: ctx === 'gull' ? '#dfe6ee' : nameCol(C, who), text, gk: g.key };
}

// ---- in from record.js ------------------------------------------------------------------------
function witnessAte(T, g, aware, x, y) {
  if (!WIT.on) return;
  const st = boat.stage, fly = boat.cls.fly ? (boat.cls.def === 'isle' ? 0 : boat.alt * 0.9) : 0, at = [x, y - fly];
  // the label: everything at first, then only bigger things
  const big = g.kind === 'island' || g.kind === 'city' || g.kind === 'massif';
  if (T.name && (st <= 1 || (st <= 3 && (g.kind === 'craft' || g.kind === 'harbour' || g.kind === 'wreck' && T.name === 'MESSAGE BOTTLE')) || big)) witnessLabel(T.name, at);
  // the voices
  const talk = T.talk;
  let said = 0;
  if (talk) {
    const [ctx, p, n] = talk;
    const keep = L => { if (g.lines && g.lines.length < 4) g.lines.push([L.user, L.text]); return L; }; // (a few kept for the Archive's tablets)
    if (ctx === 'bottle') { witnessSay(keep({ user: 'A NOTE', col: WIT_NOTE, text: pick(Math.random, NOTES), gk: g.key, note: true }), at); said = 1; }
    else if (Math.random() < p) for (let i = 0; i < n; i++, said++) witnessSay(i < 2 ? keep(witnessLine(T, g, aware, ctx)) : witnessLine(T, g, aware, ctx), at);
    if (n >= 6) for (let i = 0; i < n; i++) witnessSay(witnessLine(T, g, aware, 'spam'), at); // (a crowd)
  }
  // the rest of the souls that went, unsaid, roll up
  const rest = T.souls - said;
  if (rest > 0) {
    const r = WIT.rolls.get(g.key) || { n: 0, name: g.name, t: 0, at };
    r.n += rest; r.at = at;
    WIT.rolls.set(g.key, r);
  }
}
function witnessLabel(text, at) {
  const L = WIT.labels.find(l => l.text === text && l.t < 0.6); // (a school of sprats: one label, counting)
  if (L) { L.n++; L.t = Math.min(L.t, 0.2); return; }
  if (WIT.labels.length > 24) WIT.labels.shift();
  WIT.labels.push({ text, n: 1, x: at[0], y: at[1], t: 0, dy: witPlace(at, textWidth('+' + text)) });
}
// What floats over the world goes up from where it came from until it clears everything already
// there (dy, px), so nothing lands on top of anything else.
const labelText = l => '+' + l.text + (l.n > 1 ? ' X' + l.n : '');
const floatW = f => (f.roll ? 0 : textWidth(f.user + ':') + 3) + textWidth(f.text);
function witPlace(at, w) {
  const [sx, sy] = worldToScreen(at), rects = [];
  for (const l of WIT.labels) { const [x, y] = worldToScreen([l.x, l.y]), lw = textWidth(labelText(l)); rects.push([x - lw / 2, y - 12 - l.t * 6 - l.dy, lw]); }
  for (const f of WIT.floats) { const [x, y] = worldToScreen(f.at), fw = floatW(f); rects.push([x - fw / 2, y - 12 - f.t * 4 - f.dy, fw]); }
  for (let dy = 0; dy < 120; dy += 8) {
    const x = sx - w / 2, y = sy - 12 - dy;
    if (!rects.some(([rx, ry, rw]) => Math.abs(ry - y) < 8 && rx < x + w + 4 && rx + rw + 4 > x)) return dy;
  }
  return 120;
}
function witnessSay(line, at) {
  REC.spoke++;
  line.at = at;
  WIT.queue.push(line);
  if (WIT.queue.length > 40) { const d = WIT.queue.shift(), r = WIT.rolls.get(d.gk); if (r) r.n++; } // (too many at once: it rolls up)
}

// ---- each frame -------------------------------------------------------------------------------
function witnessMode() { return boat.stage <= 1 ? 'float' : boat.stage <= 3 ? 'fly' : 'col'; }

function witnessUpdate(dt) {
  rumourTick(dt);
  recordTick(dt);
  WIT.t += dt;
  // out in space nobody's left to talk: what was still to be said goes unsaid, and the chat fades away
  if (boat.cls.space) {
    WIT.queue.length = 0; WIT.rolls.clear(); WIT.floats.length = 0; WIT.labels.length = 0;
    if ((WIT.gone = Math.min(1, WIT.gone + dt / WIT_GONE_T)) >= 1) WIT.col.length = 0;
    return;
  }
  WIT.gone = 0;
  for (let i = WIT.labels.length - 1; i >= 0; i--) if ((WIT.labels[i].t += dt) > 1.6) WIT.labels.splice(i, 1);
  for (let i = WIT.floats.length - 1; i >= 0; i--) if ((WIT.floats[i].t += dt) > WIT_FLOAT_LIFE) WIT.floats.splice(i, 1);
  for (const e of WIT.col) e.t += dt;
  while (WIT.col.length && WIT.col[0].t > WIT_COL_LIFE) WIT.col.shift();
  WIT.scroll *= Math.exp(-dt * 12);
  if (WIT.scroll < 0.3) WIT.scroll = 0;
  // let lines out, WIT_RATE a second at most
  WIT.tokens = Math.min(4, WIT.tokens + dt * WIT_RATE);
  const mode = witnessMode();
  while (WIT.queue.length && WIT.tokens >= 1) {
    WIT.tokens--;
    const L = WIT.queue.shift();
    if (mode === 'float' && !L.roll) { WIT.floats.push({ ...L, t: 0, dy: witPlace(L.at, floatW(L)) }); continue; }
    witnessColumn(L, mode === 'fly' && L.at ? worldToScreen(L.at) : null);
  }
  // the roll-ups: what wasn't said, now and then
  for (const [k, r] of WIT.rolls) {
    r.t += dt;
    if (r.n >= 1 && r.t > 1.6 && WIT.queue.length < 6) {
      const line = { user: '', col: '#8fa0c8', text: '+' + fmtN(r.n) + ' MORE FROM ' + r.name, gk: k, roll: true };
      if (mode === 'float') WIT.floats.push({ ...line, at: r.at, t: 0, dy: witPlace(r.at, floatW(line)) });
      else witnessColumn(line, null);
      r.n = 0; r.t = 0;
    }
    if (r.t > 20) WIT.rolls.delete(k);
  }
}

function worldToScreen([x, y]) {
  return [VW / 2 + (x - cam.x) * ZOOM, VH / 2 + (y - cam.y) * ZOOM];
}

// Into the column: wrapped to its width, the handle in its colour.
function witnessColumn(L, from) {
  const [vw] = visSize(), W = witColW(vw), uw = L.roll ? 0 : textWidth(L.user + ':') + 3;
  let rows = wrapText(L.text, Math.max(20, W - uw));
  if (rows.length > 1 && W - uw < W * 0.6) rows = [rows[0], ...wrapText(rows.slice(1).join(' '), W - 4)]; // (follow-on rows use the full width)
  const h = rows.length * 7;
  WIT.col.push({ ...L, rows, h, uw, t: 0, from });
  WIT.scroll += h;
  while (WIT.col.length > 60) WIT.col.shift();
}
function witColW(vw) { return clamp(Math.round(vw * 0.34), 96, 168); }

// ---- drawing (over the world, under the HUD) --------------------------------------------------
function drawWitness() {
  if (!WIT.on || !WIT.col.length && !WIT.floats.length && !WIT.labels.length) return;
  const [vw, vh] = visSize(), space = !!boat.cls.space, fade = 1 - WIT.gone;
  // labels and floating lines, over the things they came from
  if (!space) {
    for (const l of WIT.labels) {
      const [sx, sy] = worldToScreen([l.x, l.y]), a = clamp(1.6 - l.t, 0, 1) * clamp(l.t * 8, 0, 1);
      const s = labelText(l);
      ctx.globalAlpha = a;
      drawText(ctx, s, sx, sy - 12 - l.t * 6 - l.dy, WIT_LABEL, 1, 'c');
    }
    for (const f of WIT.floats) {
      const [sx, sy] = worldToScreen(f.at), u = f.t / WIT_FLOAT_LIFE, a = clamp((1 - u) * 4, 0, 1) * clamp(f.t * 6, 0, 1);
      const uw = f.roll ? 0 : textWidth(f.user + ':') + 3, w = floatW(f), x = Math.round(clamp(sx - w / 2, 2, vw - w - 2)), y = Math.round(sy - 12 - f.t * 4 - f.dy);
      ctx.globalAlpha = a;
      if (!f.roll) drawText(ctx, f.user + ':', x, y, f.col);
      drawText(ctx, f.text, x + uw, y, f.note ? WIT_NOTE : f.roll ? '#8fa0c8' : WIT_TEXT);
    }
  }
  // the column, bottom up from just above the progress bar
  const W = witColW(vw), x0 = vw - W - 4, bottom = vh - 14, top = Math.round(vh * 0.38);
  let y = bottom + WIT.scroll;
  for (let i = WIT.col.length - 1; i >= 0; i--) {
    const e = WIT.col[i];
    y -= e.h;
    if (y + e.h < top - 6) break;
    const fadeTop = clamp((y - top + 6) / 24, 0, 1), age = clamp((WIT_COL_LIFE - e.t) / 1.5, 0, 1);
    let ex = x0, ey = y;
    if (e.from && e.t < 0.85) { // risen off the thing, then flown in
      const k = clamp((e.t - 0.4) / 0.45, 0, 1), q = k * k * (3 - 2 * k);
      ex = e.from[0] + (x0 - e.from[0]) * q; ey = e.from[1] - 14 - Math.min(e.t, 0.4) * 10 + (y - (e.from[1] - 18)) * q;
    } else if (e.t < 0.15) ex += (1 - e.t / 0.15) * 12; // (slid in from the edge)
    const a = fadeTop * age * fade;
    if (a <= 0.01) continue;
    ctx.globalAlpha = a * 0.45;
    ctx.fillStyle = '#0a1238';
    ctx.fillRect(Math.round(ex) - 2, Math.round(ey) - 1, W + 4, e.h);
    ctx.globalAlpha = a;
    if (!e.roll) drawText(ctx, e.user + ':', Math.round(ex), Math.round(ey), e.col);
    e.rows.forEach((r, j) => drawText(ctx, r, Math.round(ex + (j ? 4 : e.uw)), Math.round(ey + j * 7), e.note ? WIT_NOTE : e.roll ? '#8fa0c8' : WIT_TEXT));
  }
  ctx.globalAlpha = 1;
}
