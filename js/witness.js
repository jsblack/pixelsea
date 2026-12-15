'use strict';
// ---------------------------------------------------------------------------
// The Witnesses: what you eat talks (docs/GAMEPLAN.md), but only to the
// Archive now.
//
// record.js names each thing you eat and hands it here (witnessAte). Two
// things come of it:
//   labels   a little flyaway of what it was ("+BARREL OF SALT COD"), rising
//            off it and fading: for everything on the raft and the tug, then
//            only for boats, piers and message bottles. Never for the places
//            and their souls (islands, cities, massifs): no "+412 SOULS"
//   lines    what its people said, picked from LINES by who they are (an
//            owner, a crew, an island, a town, a plane) and by how much they'd
//            heard of you (cultures.js). Nobody hears them during the run (the
//            chat is gone: it ruined the quiet); a few are kept with each group
//            in the record for the Archive's tablets, and a bottle keeps its note
// ?witness=0 turns the flyaways off (the lines are kept either way); in dev mode
// V toggles them.
// ---------------------------------------------------------------------------

const WIT = { on: !/[?&]witness=0/.test(location.search), labels: [], t: 0, said: [] };
const WIT_LABEL = '#fff4c0';
const WIT_KEEP = 4;           // lines kept with a group, for its tablets

// ---- what they say (kept for the tablets) ---------------------------------------------------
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
// in the message bottles: fragments of a note (the whole of it waits in the Archive)
const NOTES = ['...IF YOU FIND THIS, IT HAS HAPPENED AGAIN...', '...WE SAW YOU LAST TIME...', '...THE HALLS ARE COLD...', '...DON\'T LOOK UP AT THE...',
  '...YOU WERE SMALLER THEN...', '...KEEP THIS ONE. PLEASE...', '...WE GAVE YOU ANOTHER NAME...', '...IT ALWAYS STARTS WITH A RAFT...'];
const SPEAKER = { owner: 'sea', fish: 'sea', craft: 'sea', harbour: 'sea', island: 'sea', country: 'land', town: 'land', air: 'air', city: 'city', mountain: 'city', storm: 'city' };

function witnessLine(T, g, aware, ctx) {
  const C = T.C, R = Math.random, sets = LINES[ctx], from = sets[Math.min(aware, sets.length - 1)];
  let tmpl = pick(R, from);
  for (let k = 0; k < 4 && WIT.said.includes(tmpl); k++) tmpl = pick(R, from); // (not what was just said)
  WIT.said.push(tmpl); if (WIT.said.length > 14) WIT.said.shift();
  const other = REC.recent.find(n => n !== g.name) || 'THE SEA';
  const nb = culture(C.cx + (R() < 0.5 ? -1 : 1), C.cy + ((R() * 3) | 0) - 1).people;
  const text = tmpl.replace(/\{(\w+)\}/g, (m, k) => ({
    THING: T.name || 'HOUSE', PLACE: g.name, PEOPLE: C.people, OBS: C.obs, YOU: youWord(), CHANT: REC.name, PREV: other, NB: nb, N: String(2 + ((R() * 60) | 0)),
  })[k] ?? m);
  // speakers: a pool sized to the group, so the regulars of a small place come back
  const pool = 4 + Math.ceil(Math.sqrt(Math.max(1, g.souls))), who = g.key + '#' + ((R() * pool) | 0);
  const user = ctx === 'gull' ? 'GULL_' + (strHash(who) % 900 + 100) : handle(C, who, SPEAKER[ctx] || 'land');
  return { user, text };
}

// ---- in from record.js ------------------------------------------------------------------------
function witnessAte(T, g, aware, x, y) {
  // what they said, kept for the Archive's tablets (a bottle always keeps its note)
  const talk = T.talk;
  if (talk) {
    const [ctx, p, n] = talk;
    if (ctx === 'bottle') { if (!g.lines.some(l => l[0] === 'A NOTE')) { g.lines.push(['A NOTE', pick(Math.random, NOTES)]); REC.spoke++; } }
    else if (g.lines.length < WIT_KEEP && Math.random() < p) {
      for (let i = 0; i < Math.min(2, n) && g.lines.length < WIT_KEEP; i++) { const L = witnessLine(T, g, aware, ctx); g.lines.push([L.user, L.text]); REC.spoke++; }
    }
  }
  if (!WIT.on || !T.name) return;
  // the flyaway: everything at first, then only boats, piers and bottles; never a place and its souls
  const st = boat.stage, k = g.kind;
  if (k === 'island' || k === 'city' || k === 'massif') return;
  if (st <= 1 || (st <= 3 && (k === 'craft' || k === 'harbour' || (k === 'wreck' && T.name === 'MESSAGE BOTTLE')))) {
    const fly = boat.cls.fly ? (boat.cls.def === 'isle' ? 0 : boat.alt * 0.9) : 0;
    witnessLabel(T.name, [x, y - fly]);
  }
}
function witnessLabel(text, at) {
  const L = WIT.labels.find(l => l.text === text && l.t < 0.6); // (a school of sprats: one label, counting)
  if (L) { L.n++; L.t = Math.min(L.t, 0.2); return; }
  if (WIT.labels.length > 24) WIT.labels.shift();
  WIT.labels.push({ text, n: 1, x: at[0], y: at[1], t: 0, dy: witPlace(at, textWidth('+' + text)) });
}
// A label goes up from where it came from until it clears the others already there (dy, px), so
// none lands on top of another.
const labelText = l => '+' + l.text + (l.n > 1 ? ' X' + l.n : '');
function witPlace(at, w) {
  const [sx, sy] = worldToScreen(at), rects = [];
  for (const l of WIT.labels) { const [x, y] = worldToScreen([l.x, l.y]), lw = textWidth(labelText(l)); rects.push([x - lw / 2, y - 12 - l.t * 6 - l.dy, lw]); }
  for (let dy = 0; dy < 120; dy += 8) {
    const x = sx - w / 2, y = sy - 12 - dy;
    if (!rects.some(([rx, ry, rw]) => Math.abs(ry - y) < 8 && rx < x + w + 4 && rx + rw + 4 > x)) return dy;
  }
  return 120;
}

// ---- each frame -------------------------------------------------------------------------------
function witnessUpdate(dt) {
  rumourTick(dt);
  recordTick(dt);
  WIT.t += dt;
  if (boat.cls.space) { WIT.labels.length = 0; return; } // (out in space there's nothing small left to name)
  for (let i = WIT.labels.length - 1; i >= 0; i--) if ((WIT.labels[i].t += dt) > 1.6) WIT.labels.splice(i, 1);
}

function worldToScreen([x, y]) {
  return [VW / 2 + (x - cam.x) * ZOOM, VH / 2 + (y - cam.y) * ZOOM];
}

// ---- drawing (over the world, under the HUD) --------------------------------------------------
function drawWitness() {
  if (!WIT.on || !WIT.labels.length || boat.cls.space) return;
  for (const l of WIT.labels) {
    const [sx, sy] = worldToScreen([l.x, l.y]);
    ctx.globalAlpha = clamp(1.6 - l.t, 0, 1) * clamp(l.t * 8, 0, 1);
    drawText(ctx, labelText(l), sx, sy - 12 - l.t * 6 - l.dy, WIT_LABEL, 1, 'c');
  }
  ctx.globalAlpha = 1;
}
