'use strict';
// ---------------------------------------------------------------------------
// The record: everything you eat this run, for the Witnesses now and the
// Archive later (docs/GAMEPLAN.md).
//
// Every eating site calls ate(kind, x, y, o). That names the thing from its
// culture (a barrel of salt cod off the wrecked Marigold, the island of
// Kessavik and its 412 souls, flight KR204), files it under a group (a wreck,
// an island, a town, a culture's boats or skies), counts the souls that went
// with it, sends out news of you (cultures.js), and hands it to witness.js
// (its flyaway, and a few lines kept for the Archive's tablets). With the
// seed, a group's key is enough to rebuild it.
//
// The record is kept in local storage (REC_KEY) every REC_SAVE s and when the
// page is hidden; at load the last one moves to REC_PREV, for the chronicle.
// The sea, the air and the floating island's cities (raft to floating island)
// are recorded thing by thing (ate); from the planetoid on, whole continents,
// worlds and clouds of stars are tallied (ateSpace: their lines are made up for
// the tablets in exhibits.js, and the news goes at the speed of light).
// ---------------------------------------------------------------------------

const REC_KEY = 'bob.record', REC_PREV = 'bob.prev', REC_SAVE = 15;
const REC = { seed: 0, name: '', t: 0, groups: new Map(), souls: 0, things: 0, spoke: 0, saveT: 0, recent: [] };

function recordStart() {
  REC.seed = WORLD_SEED; REC.t = 0; REC.groups.clear(); REC.souls = 0; REC.things = 0; REC.spoke = 0; REC.recent = [];
  REC.name = runChant();
  try { const old = localStorage.getItem(REC_KEY); if (old) localStorage.setItem(REC_PREV, old); } catch (e) { /* (no storage: fine) */ }
}
function recordSave() {
  REC.saveT = 0;
  try {
    localStorage.setItem(REC_KEY, JSON.stringify({
      v: 1, seed: REC.seed, name: REC.name, t: Math.round(REC.t), souls: REC.souls, things: REC.things, spoke: REC.spoke,
      groups: [...REC.groups.values()].map(g => [g.key, g.kind, g.name, g.ck, g.form, Math.round(g.t), g.n, Math.round(g.souls), g.aware, g.samples, g.lines, g.x || 0]),
    }));
  } catch (e) { /* (full or blocked: the run goes unrecorded) */ }
}
addEventListener('pagehide', () => { if (REC.things) recordSave(); });

// The run's name for the game, as its people would chant it ('~THE/BIGGEST/~OF BOATS' → BIGGEST OF BOATS).
function runChant() {
  const t = (typeof TITLE !== 'undefined' && TITLE.text) || 'THE BIGGEST OF BOATS';
  return t.replace(/~/g, '').replace(/\//g, ' ').replace(/\s+/g, ' ').trim().replace(/^THE /, '');
}

// What you are now, in their words.
const YOU_WORDS = { raft: 'RAFT', tug: 'TUG', ship: 'SHIP', carrier: 'CARRIER', sky: 'SKY SHIP', isle: 'FLYING ISLAND', planetoid: 'PLANETOID', wreck: 'WRECKING BALL', sol: 'COMET', hole: 'BLACK HOLE', end: 'END' };
function youWord() { return YOU_WORDS[boat.cls.def] || 'THING'; }

// ---- naming what you ate ---------------------------------------------------------------------
const PART_GOODS = {
  barrel: ['SALT COD', 'RUM', 'PICKLES', 'NAILS', 'OLIVES', 'LAMP OIL', 'CIDER', 'HERRING', 'TAR', 'MOLASSES'],
  crate: ['LEMONS', 'TEACUPS', 'BANANAS', 'MAPS', 'SOCKS', 'BOOKS', 'PEACHES', 'LETTERS', 'CANDLES', 'SPOONS'],
};
const WOODS = ['OAK', 'PINE', 'TEAK', 'CEDAR', 'ELM', 'ASH'];
const MINNOWS = ['SPRAT', 'SARDINE', 'ANCHOVY', 'HERRING', 'SMELT'];
const CELL_SOULS = { meadow: 0, forest: 1, farm: 6, park: 12, suburb: 60, midtown: 300, industry: 40, downtown: 2000 };
const CELL_TALK = { meadow: 0.004, forest: 0.01, farm: 0.05, park: 0.05, suburb: 0.08, midtown: 0.12, industry: 0.05, downtown: 0.3 };
const fmtN = n => Math.round(n).toLocaleString('en-US');

// Who owns a thing with an id like 'island:p3' (an island's pier): the part before the colon.
function ownerOf(id) { const i = id ? String(id).indexOf(':') : -1; return i > 0 ? String(id).slice(0, i) : null; }

// The town (or metro) a continent point belongs to, if any; cached by blocks of cells.
const _townOf = new Map();
function townAt(x, y) {
  const k = Math.floor(x / 128) + ',' + Math.floor(y / 104);
  if (_townOf.has(k)) return _townOf.get(k);
  let best = null, bs = 1.6;
  for (const c of centresNear(x, y, x, y)) { const s = Math.hypot(c.x - x, c.y - y) / c.r; if (s < bs) { bs = s; best = c; } }
  if (_townOf.size > 6000) _townOf.clear();
  _townOf.set(k, best);
  return best;
}

// The thing: { C, name (its label, or null), group: [key, kind, name], souls, w (news), talk: [ctx, chance, lines], seed }
function describe(kind, x, y, o) {
  const C = cultureAt(x, y), id = o.id || null, seed = id || (o.seed ??= (Math.random() * 1e9) | 0);
  const R = rng(strHash(String(seed), 7)), T = { C, seed, name: null, souls: 0, w: 0.01, talk: null, group: null };
  const own = ownerOf(id), place = own ? placeName(C, own) : null;
  switch (kind) {
    case 'part': {
      const t = o.sub, wreck = id && id[0] === 'w' ? id.slice(0, id.lastIndexOf(',')) : null, ship = wreck ? shipName(C, wreck) : null;
      T.group = wreck ? ['wreck:' + wreck, 'wreck', 'WRECK OF THE ' + ship] : ['flotsam:' + C.key, 'flotsam', 'FLOTSAM OF ' + C.name];
      T.name = t === 'barrel' || t === 'crate' ? up(t) + ' OF ' + pick(R, PART_GOODS[t])
        : t === 'plank' ? pick(R, WOODS) + ' PLANK' : t === 'ring' ? (ship ? 'LIFE RING, ' + ship : 'LIFE RING')
        : t === 'wheel' ? (ship ? 'WHEEL OF THE ' + ship : 'SHIP\'S WHEEL') : t === 'spar' ? 'BROKEN SPAR'
        : t === 'oar' ? personName(C, seed) + '\'S OAR' : t === 'bottle' ? 'MESSAGE BOTTLE' : up(t);
      T.talk = t === 'bottle' ? ['bottle', 1, 1] : ['owner', 0.12, 1];
      break;
    }
    case 'fish':
      T.group = ['fish:' + C.key, 'fish', 'FISH OF ' + C.name];
      T.name = MINNOWS[C.seed % MINNOWS.length]; T.w = 0.005; T.talk = ['owner', 0.02, 1];
      break;
    case 'bigfish':
      T.group = ['fish:' + C.key, 'fish', 'FISH OF ' + C.name];
      T.name = o.sub === 'shark' ? personName(C, seed) + ' THE SHARK' : 'TUNA, ' + (20 + ((R() * 60) | 0)) + ' KG';
      T.w = 0.1; T.talk = ['fish', 0.5, 1];
      break;
    case 'rock':
      T.group = ['isle:' + own, 'harbour', place || C.name];
      T.name = o.sea ? 'SEA STACK' : (place ? place + ' ROCK' : 'ROCK'); T.talk = ['owner', 0.1, 1];
      break;
    case 'pier': case 'dock':
      T.group = ['isle:' + own, 'harbour', place || C.name];
      T.name = (place || C.name) + ' ' + up(kind); T.w = 0.3; T.souls = R() < 0.5 ? 1 : 0; T.talk = ['harbour', 1, 1];
      break;
    case 'buoy':
      T.group = ['isle:' + own, 'harbour', place || C.name];
      T.name = 'BUOY ' + (1 + ((R() * 40) | 0)); T.w = 0.05; T.talk = ['harbour', 0.3, 1];
      break;
    case 'moored': case 'sail': case 'motor': case 'canoe': case 'raft': case 'kayak': {
      const sub = kind === 'moored' ? o.sub : kind;
      T.group = kind === 'moored' ? ['isle:' + own, 'harbour', place || C.name] : kind === 'kayak' ? ['kayaks:' + C.key, 'craft', C.name + ' PADDLE CLUB'] : ['craft:' + C.key, 'craft', 'BOATS OF ' + C.name];
      T.name = sub === 'sail' ? 'SLOOP ' + shipName(C, seed) : sub === 'motor' ? 'LAUNCH ' + shipName(C, seed)
        : sub === 'canoe' ? personName(C, seed) + '\'S CANOE' : sub === 'raft' ? personName(C, seed) + '\'S RAFT' : 'KAYAK ' + (1 + ((R() * 30) | 0));
      T.souls = kind === 'moored' ? 0 : { sail: 3, motor: 2, canoe: 2, raft: 1, kayak: 1 }[sub];
      T.w = 0.4; T.talk = ['craft', kind === 'moored' ? 0.4 : kind === 'kayak' ? 0.5 : 0.85, 1];
      break;
    }
    case 'bird':
      T.group = ['gulls:' + C.key, 'gulls', 'GULLS OF ' + C.name];
      T.name = R() < 0.3 ? personName(C, seed) + ' THE GULL' : 'GULL'; T.w = 0.05; T.talk = ['gull', 0.35, 1];
      break;
    case 'island': {
      const nm = placeName(C, id);
      T.souls = o.city ? Math.round(80 + o.r * o.r * 0.45 + R() * 120) : R() < 0.3 ? 1 + ((R() * 6) | 0) : 0;
      T.group = ['island:' + id, 'island', nm];
      T.name = T.souls ? nm + ': ' + fmtN(T.souls) + ' SOULS' : 'ISLET OF ' + nm;
      T.w = 1.5 + Math.log1p(T.souls) * 0.3; T.talk = T.souls > 10 ? ['island', 1, 2 + ((R() * 3) | 0)] : T.souls ? ['owner', 1, 1] : null;
      break;
    }
    case 'cell': {
      const c = townAt(x, y), z = o.zone;
      T.group = c ? ['town:' + c.id, 'town', placeName(C, c.id)] : ['country:' + C.key, 'country', 'COUNTRYSIDE OF ' + C.name];
      T.souls = CELL_SOULS[z] || 0; T.w = 0.02 + Math.log1p(T.souls) * 0.06;
      T.talk = [z === 'farm' || z === 'forest' || z === 'meadow' || z === 'park' ? 'country' : 'town', CELL_TALK[z] || 0, 1];
      break;
    }
    case 'plane': case 'balloon': case 'drone': case 'airship':
      T.group = ['air:' + C.key, 'air', 'SKIES OF ' + C.name];
      T.name = kind === 'plane' ? 'FLIGHT ' + C.name.slice(0, 2) + (100 + ((R() * 900) | 0)) : kind === 'drone' ? 'DRONE ' + (1000 + ((R() * 9000) | 0))
        : up(kind) + ' ' + shipName(C, seed);
      T.souls = { plane: 180, balloon: 3, drone: 0, airship: 40 }[kind]; T.w = 0.3 + Math.log1p(T.souls) * 0.2;
      T.talk = ['air', kind === 'drone' ? 0.4 : 1, kind === 'plane' || kind === 'airship' ? 2 : 1];
      break;
    case 'cloud':
      T.group = ['clouds', 'clouds', 'CLOUDS']; T.w = 0;
      break;
    case 'city': {
      const nm = placeName(C, id);
      T.souls = o.metro ? Math.round(800000 + R() * 3200000) : Math.round(8000 + R() * 40000);
      T.group = ['city:' + id, 'city', nm]; T.name = nm + ': ' + fmtN(T.souls) + ' SOULS';
      T.w = 6 + Math.log1p(T.souls) * 0.4; T.talk = ['city', 1, o.metro ? 18 : 7];
      break;
    }
    case 'massif':
      T.group = ['massif:' + id, 'massif', 'MOUNT ' + personName(C, id)]; T.name = T.group[2];
      T.souls = 20 + ((R() * 80) | 0); T.w = 1; T.talk = ['mountain', 0.8, 1];
      break;
    case 'storm':
      T.group = ['storms', 'storms', 'STORMS']; T.name = 'STORM ' + personName(C, seed); T.talk = ['storm', 0.4, 1];
      break;
    default:
      T.group = [kind + ':' + C.key, kind, up(kind) + 'S OF ' + C.name];
  }
  return T;
}

// ---- the hook --------------------------------------------------------------------------------
// Something was eaten (kind, at x, y). o: { id, sub, seed, zone, city, r, metro, sea }.
function ate(kind, x, y, o = {}) {
  const T = describe(kind, x, y, o), C = T.C, [key, gk, gname] = T.group;
  let g = REC.groups.get(key);
  const aware = awarenessAt(x, y); // (what it had heard before this news)
  if (!g) {
    g = { key, kind: gk, name: gname, ck: C.key, form: boat.stage, t: REC.t, n: 0, souls: 0, aware, samples: [], lines: [] };
    REC.groups.set(key, g);
  }
  g.n++; g.souls += T.souls;
  if (T.name && !g.samples.includes(T.name) && (g.samples.length < 8 || T.name === 'MESSAGE BOTTLE')) g.samples.push(T.name); // (a few named; a bottle always)
  REC.things++; REC.souls += T.souls;
  spreadNews(x, y, T.w);
  witnessAte(T, g, aware, x, y);
  // the places people have heard of (for "it ate {PREV}"), most recent first
  if ((gk === 'island' || gk === 'town' || gk === 'city' || gk === 'wreck') && REC.recent[0] !== g.name) {
    REC.recent = [g.name, ...REC.recent.filter(n => n !== g.name)].slice(0, 8);
  }
}

function recordTick(dt) {
  REC.t += dt;
  if ((REC.saveT += dt) > REC_SAVE && REC.things) recordSave();
}

// ---- space: the planetoid on ------------------------------------------------------------------
// Whole things, tallied: a continent as you roll it up (texel by texel), a world each time you
// punch through it, clouds of stars by the thousand. T (from spaceThing): { key, kind, name, C,
// souls (each), aware, x (kept with the group: what its exhibit needs) }. n: how many more of it.
function ateSpace(T, n = 1, souls = T.souls || 0) {
  let g = REC.groups.get(T.key);
  if (!g) {
    g = { key: T.key, kind: T.kind, name: T.name, ck: T.C ? T.C.key : '0,0', form: boat.stage, t: REC.t, n: 0, souls: 0, aware: T.aware || 0, samples: [], lines: [], x: T.x || 0 };
    REC.groups.set(T.key, g);
    if (T.sample) g.samples.push(T.sample);
  }
  g.n += n; g.souls += souls * n;
  REC.things += n; REC.souls += souls * n;
  return g;
}

// Their names and people, from the seed: the same in the run and in the Archive's made-up halls.
const STRATA = ['THE CRUST', 'THE MANTLE', 'THE DEEP MANTLE', 'THE OUTER CORE', 'THE INNER CORE'];
const MOON_STRATA = ['THE MOON\'S CRUST', 'THE MOON\'S MANTLE', 'THE MOON\'S CORE'];
const STAR_KINDS = ['reach', 'arm', 'bulge', 'nebula', 'globular'];          // (hole.js's kinds 0-4)
const WEB_KINDS = ['cluster', 'filament', 'wall', 'void', 'firstlight'];    // (web.js's kinds 0-4)
function spaceThing(kind, id, o = {}) {
  const sid = String(id), R = rng(strHash(kind + ':' + sid, 8));
  const at = (x, y) => cultureAt(x, y);
  let C = null, name = '', souls = 0, aware = 0, x = 0, key = kind + ':' + sid, sample = null;
  switch (kind) {
    case 'continent': C = at(o.x, o.y); name = placeName(C, 'cont' + sid); souls = 0; aware = 3; x = { km2: Math.round(o.km2 || 0), seed: R() * 1e6 | 0 }; break;
    case 'ice': C = at(o.x, o.y); key = 'ice:' + (o.north ? 'n' : 's'); name = o.north ? 'THE NORTH ICE' : 'THE SOUTH ICE'; souls = 0; aware = 3; break;
    case 'gcity': C = at(o.x, o.y); name = placeName(C, 'gc' + sid); souls = Math.round(300000 + R() * R() * 9000000); aware = 3; x = { seed: R() * 1e6 | 0 }; break;
    case 'volcano': C = at(o.x, o.y); name = 'MOUNT ' + personName(C, 'v' + sid); souls = Math.round(R() * 3000); aware = 3; x = { seed: R() * 1e6 | 0 }; break;
    case 'hurricane': C = at(o.x, o.y); name = 'HURRICANE ' + personName(C, 'h' + sid); souls = 0; aware = 3; x = { seed: R() * 1e6 | 0, hand: o.hand || 1 }; break;
    case 'satellite': C = at(o.x || 0, o.y || 0); key = 'sats'; name = 'THE SATELLITES'; souls = R() < 0.25 ? 3 + (R() * 5 | 0) : 0; aware = 3; sample = C.name.slice(0, 3) + '-SAT ' + (1 + (R() * 90 | 0)); break;
    case 'moon': C = culture(-77, -77); key = 'moon'; name = 'THE MOON'; souls = 14; aware = 3; break;
    case 'stratum': C = at(o.x || 0, o.y || 0); name = (o.moon ? MOON_STRATA : STRATA)[o.layer] || 'THE DEPTHS'; aware = 3; x = { layer: o.layer, moon: o.moon ? 1 : 0, share: 0 }; break;
    case 'world': {
      C = culture(7001 + (o.idx || 0), 7001);
      name = placeName(C, 'world' + sid);
      const dead = R() < 0.45;
      souls = dead ? 0 : Math.round(10 ** (5 + R() * 4.8)); aware = dead ? 0 : 1 + (R() < 0.5 ? 1 : 0);
      x = { wk: o.wk || 'moon', what: o.what || 'WORLD', moon: o.moon ? 1 : 0, dead: dead ? 1 : 0, shattered: 0, punches: 0, seed: R() * 1e6 | 0 };
      break;
    }
    case 'sun': C = culture(7000, 7000); key = 'sun'; name = 'THE SUN'; souls = 0; aware = 0; break;
    case 'belt': C = culture(7000, 7002); key = 'belt'; name = 'THE BELT'; souls = 0; break;
    case 'stars': {
      const k = STAR_KINDS[o.k] || 'reach', sec = o.k === 2 ? 0 : o.sec | 0;
      C = culture(8001 + sec, 8001 + (o.k | 0)); key = 'stars:' + o.k + ':' + sec;
      const w = placeName(C, 'stars' + o.k + ':' + sec);
      name = k === 'arm' ? 'THE ' + w + ' ARM' : k === 'bulge' ? 'THE BULGE' : k === 'nebula' ? 'THE ' + w + ' NEBULA' : k === 'globular' ? w + ' CLUSTERS' : 'THE ' + w + ' REACH';
      souls = Math.round((k === 'bulge' ? 0.4 : k === 'nebula' ? 0.2 : 1) * 2e9 * (0.5 + R()));
      aware = R() < 0.12 ? 1 : 0;
      x = { sk: k, seed: R() * 1e6 | 0 };
      break;
    }
    case 'galcore': C = culture(8000, 8000); key = 'galcore'; name = 'THE HEART OF THE GALAXY'; souls = 0; aware = 2; break;
    case 'web': {
      const k = WEB_KINDS[o.k] || 'filament';
      C = culture(9001 + (o.cell | 0), 9001 + (o.k | 0)); key = 'web:' + o.k + ':' + (k === 'firstlight' ? 0 : o.cell | 0);
      const w = placeName(C, 'web' + o.k + ':' + o.cell);
      name = k === 'cluster' ? 'THE ' + w + ' CLUSTERS' : k === 'filament' ? 'THE ' + w + ' FILAMENT' : k === 'wall' ? 'THE ' + w + ' WALL' : k === 'void' ? 'THE ' + w + ' VOID' : 'THE FIRST LIGHT';
      souls = Math.round((k === 'void' ? 0.05 : k === 'firstlight' ? 0 : 1) * 3e12 * (0.5 + R()));
      x = { wk: k, seed: R() * 1e6 | 0 };
      break;
    }
    case 'supercluster': C = culture(9000, 9100 + (o.idx | 0)); name = 'THE ' + placeName(C, 'sc' + sid) + ' SUPERCLUSTER'; souls = Math.round(4e14 * (0.5 + R())); x = { seed: R() * 1e6 | 0 }; break;
    case 'quasar': case 'pulsar': C = culture(9000, 9300 + (o.idx | 0)); name = (kind === 'quasar' ? 'QUASAR ' : 'PULSAR ') + placeName(C, kind + sid).slice(0, 6) + '-' + (1 + (R() * 99 | 0)); souls = kind === 'quasar' ? 0 : Math.round(R() * 1e9); x = { seed: R() * 1e6 | 0 }; break;
    default: C = culture(0, 0); name = up(kind);
  }
  return { key, kind, name, C, souls, aware, x, sample };
}

// The planetoid: a texel of a continent (or the ice) rolled up; a whole thing off its face.
function recordLand(L) {
  if (!L.rec) {
    const ice = L.kind === G_ICE, x = GLOBE.x0 + L.lon * GLOBE.RU, y = GLOBE.y0 - L.lat * GLOBE.RU;
    L.rec = spaceThing(ice ? 'ice' : 'continent', L.id, { x, y, km2: L.km2, north: L.lat > 0 });
  }
  const first = !REC.groups.has(L.rec.key);
  ateSpace(L.rec, first ? 1 : 0, 0);
}
function recordLandSouls(L, km2, city) { if (L && L.rec) { const g = REC.groups.get(L.rec.key); if (g && L.kind !== G_ICE) { const s = km2 * (city ? 900 : 22); g.souls += s; REC.souls += s; } } }
function recordFeature(f, i) {
  const k = f.kind === 'storm' ? 'hurricane' : f.kind === 'city' ? 'gcity' : f.kind;
  let x = 0, y = 0;
  if (f.t0 !== undefined) [x, y] = globeTexWorld(f.t0);
  else if (f.lon !== undefined) { x = GLOBE.x0 + f.lon * GLOBE.RU; y = GLOBE.y0 - f.lat * GLOBE.RU; }
  ateSpace(spaceThing(k, i, { x, y, hand: f.hand }));
}
function recordSat(s, i) { const g = ateSpace(spaceThing('satellite', i, { x: GLOBE.x0, y: GLOBE.y0 })); const nm = spaceThing('satellite', i).sample; if (!g.samples.includes(nm) && g.samples.length < 8) g.samples.push(nm); }

// The wrecking ball: what it's carved out of each layer of the planet and the moon so far.
function recordDeep(bodies, planet) {
  for (const b of bodies) {
    if (!b.lAte) continue;
    const moon = b !== planet;
    b.lRec = b.lRec || new Float64Array(b.lAte.length);
    for (let i = 0; i < b.lAte.length; i++) {
      if (b.lAte[i] <= b.lRec[i]) continue;
      const first = !b.lRec[i];
      b.lRec[i] = b.lAte[i];
      const T = spaceThing('stratum', (moon ? 'm' : 'p') + i, { layer: i, moon, x: GLOBE.x0, y: GLOBE.y0 }), g = ateSpace(T, first ? 1 : 0, 0);
      const r0 = b.layers[i].r, r1 = i + 1 < b.layers.length ? b.layers[i + 1].r : 0, shell = (4 / 3) * Math.PI * (r0 ** 3 - r1 ** 3) * b.R ** 3;
      g.x = Object.assign({}, g.x, { share: Math.min(1, Math.round(b.lAte[i] / shell * 100) / 100) });
    }
  }
}

// The star system: a world punched through (or shattered), the belt, the Sun.
function recordWorld(b, shattered) {
  const w = SOL_WORLDS.findIndex(q => q.name === b.name || (q.moons || []).some(m => m.name === b.name));
  const T = spaceThing('world', b.name, { idx: w * 4 + (b.moon ? 1 + (b.name.length % 3) : 0), wk: b.kind, what: b.name, moon: b.moon }), first = !REC.groups.has(T.key);
  const g = ateSpace(T, first ? 1 : 0);
  g.x = Object.assign({}, g.x, { punches: (g.x.punches || 0) + (shattered ? 0 : 1), shattered: shattered ? 1 : g.x.shattered || 0 });
}

// (the same thing asked for again and again: kept)
const _spaceT = new Map();
function spaceT(kind, id, o) { const k = kind + '|' + id; let T = _spaceT.get(k); if (!T) { T = spaceThing(kind, id, o); _spaceT.set(k, T); } return T; }
// The galaxy and the web: clouds eaten this frame, by kind and where (counts in a Map of key → [T, n]).
function recordClouds(m) { for (const [T, n] of m.values()) ateSpace(T, n); }
