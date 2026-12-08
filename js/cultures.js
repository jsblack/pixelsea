'use strict';
// ---------------------------------------------------------------------------
// Cultures, and the rumour of you (the Witnesses: see docs/GAMEPLAN.md).
//
// Everything you eat was really there. The world is deterministic, so a
// culture is too: the sea and the land are split into regions (a jittered
// Voronoi of sites, CULT_CELL apart), and each region's people come from a
// hash of its site: a language (a few syllables, so its names read as one
// tongue), a temperament, a running joke, and colours for its usernames. Names
// of places, ships, people and handles are all made from that language, the
// moment anything asks, and always the same for the same seed.
//
// The rumour is the one thing simulated as you go. Everything you eat sends
// out news (a pulse from where it happened, weighted by what it was), which
// spreads at RUMOUR_V. A place's awareness of you is what has reached it so
// far, falling off with distance, and how long ago it first heard: 0 unaware,
// 1 rumours, 2 preparing, 3 resigned or welcoming. What a place says when you
// eat it depends on it.
// ---------------------------------------------------------------------------

const CULT_CELL = 9000;            // world units between culture sites (about 12.6 km)
const RUMOUR_V = 40;               // how fast news of you travels (units a second)
const RUMOUR_FALL = 6500;          // news falls off with distance past this (units)
const AWARE_AT = [1, 5, 25];       // heard this much: rumours, preparing, resigned (see awarenessAt)

// a string's hash, for ids like 'w12,3'
function strHash(s, seed = 0) {
  let h = (0x811c9dc5 ^ seed ^ WORLD_SEED) >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

// ---- the regions -------------------------------------------------------------------
function cultSite(cx, cy) {
  return [(cx + 0.15 + hash01(cx, cy, 9101) * 0.7) * CULT_CELL, (cy + 0.15 + hash01(cx, cy, 9102) * 0.7) * CULT_CELL];
}
// The culture whose region (x, y) is in.
function cultureAt(x, y) {
  const gx = Math.floor(x / CULT_CELL), gy = Math.floor(y / CULT_CELL);
  let best = null, bd = Infinity;
  for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
    const [sx, sy] = cultSite(i, j), d = (sx - x) ** 2 + (sy - y) ** 2;
    if (d < bd) { bd = d; best = [i, j]; }
  }
  return culture(best[0], best[1]);
}

// ---- a culture ---------------------------------------------------------------------
const ONSETS = ['k', 't', 's', 'm', 'n', 'v', 'l', 'r', 'b', 'd', 'g', 'h', 'th', 'sh', 'br', 'kr', 'tr', 'st', 'z', 'f', 'p', 'w', 'j', 'gr', 'pl', 'sk'];
const VOWELS = ['a', 'e', 'i', 'o', 'u', 'a', 'e', 'o', 'ai', 'ou', 'ae', 'y', 'ei', 'oa'];
const CODAS = ['n', 'r', 's', 'l', 'k', 'th', 'm', 'sh', 'nd', 'st', 'x', 'rn', 'lt'];
const DEMONYM = ['AN', 'ISH', 'I', 'ESE', 'ER', 'IC', 'ITE'];
const TEMPERS = ['MERCANTILE', 'PIOUS', 'SCHOLARLY', 'SPORTING', 'MARTIAL', 'FESTIVE', 'GLOOMY', 'NOSY'];
// running jokes (# is a word in the culture's own language)
const OBSESSIONS = ['THE EEL FESTIVAL', 'THE HAT TAX', 'GRAN #\'S PIES', '# THE GOAT', 'THE BIG CHEESE', 'THE REGATTA', 'THE NEW BRIDGE',
  'THE LIGHTHOUSE', 'THE PUDDING RACE', 'THE ELECTION', 'THE CRAB DERBY', 'THE CLOCK TOWER', 'THE SEA SHANTY CUP', 'THE MAYOR\'S HAT',
  'THE BRASS BAND', 'THE SNAIL RACE', 'THE PIER DANCE', '#\'S WEDDING', 'THE TURNIP FAIR', 'THE OLD FERRY'];
const NAME_COLS = ['#ff7a7a', '#ffb86a', '#ffe27a', '#a8f07a', '#6ae0c8', '#7ac8ff', '#a89aff', '#ff9ae0', '#f0f0f0', '#ffcfa0', '#9af0ff', '#d4ff8a'];

const _cults = new Map();
function culture(cx, cy) {
  const key = cx + ',' + cy;
  let C = _cults.get(key);
  if (C) return C;
  const R = rng(ihash(cx, cy, 9100));
  const pickN = (arr, n) => { const a = arr.slice(), out = []; while (out.length < n && a.length) out.push(a.splice((R() * a.length) | 0, 1)[0]); return out; };
  const site = cultSite(cx, cy);
  C = {
    key, cx, cy, x: site[0], y: site[1], seed: ihash(cx, cy, 9103),
    on: pickN(ONSETS, 6 + ((R() * 4) | 0)), vo: pickN(VOWELS, 3 + ((R() * 3) | 0)), co: pickN(CODAS, 3 + ((R() * 3) | 0)),
    coda: 0.2 + R() * 0.4, syl: 1 + (R() < 0.6 ? 1 : 0),
    temper: pick(R, TEMPERS), cols: pickN(NAME_COLS, 3),
  };
  C.suffix = cWord(C, R, 1).toLowerCase(); // places end in it
  C.name = cWord(C, R, 2).slice(0, 7).toUpperCase(); // the people's own name for their land
  C.people = demonym(C.name, pick(R, DEMONYM));
  C.obs = pick(R, OBSESSIONS).replace('#', cWord(C, R, 1).toUpperCase());
  _cults.set(key, C);
  if (_cults.size > 400) _cults.delete(_cults.keys().next().value);
  return C;
}
function demonym(name, suf) {
  const base = /[AEIOUY]$/.test(name) && /^[AEIOU]/.test(suf) ? name.slice(0, -1) : name;
  return (base + suf).slice(0, 11);
}

// A word in the culture's language, n syllables (or its usual count). Codas mostly close the word;
// a syllable after one starts on a single consonant or none, so the clusters stay sayable.
function cWord(C, R, n = 0) {
  n = n || C.syl + (R() < 0.3 ? 1 : 0);
  let w = '', closed = false;
  for (let i = 0; i < n; i++) {
    const on = pick(R, C.on);
    if (i === 0 || !closed || on.length === 1 && R() < 0.5) w += closed && on.length > 1 ? on[0] : on;
    w += pick(R, C.vo);
    closed = i === n - 1 ? R() < C.coda + 0.15 : R() < C.coda * 0.4;
    if (closed) w += pick(R, C.co);
  }
  return w.slice(0, 8);
}

// ---- names, all from a seed ----------------------------------------------------------
function cRng(C, seed, salt) { return rng((strHash(String(seed), salt) ^ C.seed) >>> 0); }
const up = s => s.toUpperCase();

function personName(C, seed) { const R = cRng(C, seed, 1); return up(cWord(C, R)); }
function placeName(C, seed) {
  const R = cRng(C, seed, 2), w = cWord(C, R, 1 + (R() < 0.5 ? 1 : 0));
  return up(R() < 0.7 || w.length < 4 ? w + C.suffix : w).slice(0, 11);
}
const SHIP_WORDS = ['MARIGOLD', 'KITTIWAKE', 'PERSEVERANCE', 'GOOD HOPE', 'SEA SPRAT', 'TERN', 'BRAVE GULL', 'SALT ROSE', 'DAYBREAK', 'JOLLY',
  'CORMORANT', 'MERRY', 'PUFFIN', 'LUCKY STAR', 'BLUE MOON', 'PATIENCE', 'OLD FAITHFUL', 'WAVERIDER', 'LARK', 'BOUNTY'];
function shipName(C, seed) {
  const R = cRng(C, seed, 3), r = R(), nm = up(cWord(C, R));
  if (r < 0.45) return pick(R, SHIP_WORDS);
  if (r < 0.65) return nm + '\'S PRIDE';
  if (r < 0.8) return 'LITTLE ' + nm;
  if (r < 0.9) return 'LADY ' + nm;
  return nm;
}
const HANDLE_ROLES = {
  sea: ['FISHER', 'NETS', 'SALT', 'EEL', 'GULL', 'TIDE', 'DECKHAND', 'SKIPPER', 'ROWER', 'BOSUN', 'HARBOR', 'DOCK'],
  land: ['FARMER', 'LAWN', 'COWS', 'BAKER', 'GRAN', 'KID', 'MAYOR', 'TEACHER', 'NEIGHBOR', 'COMMUTER', 'CABBIE', 'BARISTA'],
  air: ['PILOT', 'SEAT14C', 'FLYER', 'CREW', 'NAVIGATOR', 'CABIN', 'WINGS', 'JETLAG'],
  city: ['DOWNTOWN', 'RENTER', 'INTERN', 'MAYOR', 'BUSKER', 'TRAMDRIVER', 'NIGHTSHIFT', 'INFLUENCER', 'POET'],
};
// A chat handle: a name and a role, a number, now and then the town.
function handle(C, seed, kind = 'sea') {
  const R = cRng(C, seed, 4), nm = up(cWord(C, R, 1 + (R() < 0.4 ? 1 : 0))).slice(0, 6), role = pick(R, HANDLE_ROLES[kind] || HANDLE_ROLES.sea), r = R();
  if (r < 0.3) return nm + '_' + role;
  if (r < 0.5) return role + '_' + nm;
  if (r < 0.7) return nm + ((R() * 99) | 0);
  if (r < 0.82) return 'X' + nm + 'X';
  return nm + '_' + ((R() * 9000 + 1000) | 0);
}
function nameCol(C, seed) { return C.cols[strHash(String(seed), 5) % C.cols.length]; }

// ---- the rumour ------------------------------------------------------------------------
// News goes out from wherever you eat, a pulse a culture every few seconds, merged.
const RUMOUR = { pulses: [], t: 0 };
function rumourTick(dt) { RUMOUR.t += dt; }
function spreadNews(x, y, w) {
  if (!(w > 0)) return;
  const C = cultureAt(x, y), P = RUMOUR.pulses, last = P[P.length - 1];
  if (last && last.key === C.key && RUMOUR.t - last.t0 < 4) { last.w += w; return; }
  P.push({ key: C.key, x, y, t0: RUMOUR.t, w });
  if (P.length > 600) { const a = P.shift(); P[0].w += a.w * 0.5; } // (the oldest merge forward, a little lost)
}
// What a place (x, y) has heard of you by now: h in all, h1 of it at least PREP_T s ago and h2 at
// least GIVE_T s ago, and since: how long ago the first of it came. Awareness needs news that's had
// time to sink in: a rumour is heard at once, but a place only prepares on news it has had PREP_T s
// to act on, and gives up on news it has lived with for GIVE_T s. (So eating a town makes it
// realise at once, but not give up at once.)
const PREP_T = 45, GIVE_T = 150;
function heardAt(x, y) {
  let h = 0, h1 = 0, h2 = 0, first = Infinity;
  for (const p of RUMOUR.pulses) {
    const d = Math.hypot(p.x - x, p.y - y), arr = p.t0 + d / RUMOUR_V, ago = RUMOUR.t - arr;
    if (ago < 0) continue; // (not here yet)
    const v = p.w / (1 + (d / RUMOUR_FALL) ** 2);
    h += v;
    if (ago >= PREP_T) h1 += v;
    if (ago >= GIVE_T) h2 += v;
    if (v > 0.01 && arr < first) first = arr;
  }
  return { h, h1, h2, since: isFinite(first) ? RUMOUR.t - first : 0 };
}
function awarenessAt(x, y) {
  const H = heardAt(x, y);
  return H.h2 >= AWARE_AT[2] ? 3 : H.h1 >= AWARE_AT[1] ? 2 : H.h >= AWARE_AT[0] ? 1 : 0;
}
const AWARE_WORDS = ['unaware', 'rumours', 'preparing', 'resigned'];
