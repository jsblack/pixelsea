# The Biggest of Boats gameplan

Status: draft, updated 2026-12-08. Next up (decided 2026-12-08): the Witnesses, the things you eat chatting about you as you go (built from the raft to the floating island, 2026-12-08), and the Archive (not built yet), ten broken halls you walk through as a glitching black figure before the next run begins, with no beach, under a new name (see The Witnesses and the Archive). From the planet on the game is 3D, on rails, all the way to the end, which since 2026-12-07 is the whole cosmic web in 3D (see Realm 6). Survivor-style level-ups and skills are built (2026-12-05, see Level-ups and skills). A full playtest round (2026-12-01, see the decisions log) added a pause, combos and jackpots, progress cues on every form, island chains, reworked storms, a rolled-up planet with the moon falling onto it, the star system in 3D, and black holes that drive themselves on jets. The whole loop is built (2026-12-01), from the raft to the end and back to a new world's beach: the gas giant swells and collapses into a black hole, which eats its way out through the galaxy, and the run ends with the black hole drawing in the whole cosmic web, imploding to a point of light, and the game beginning again on a beach. Milestone 1 (continents with sprawling port cities and mountain ranges) is built and live. The sky ship (form 5) is built, and so is the floating island (form 6, built as "milestone 6"), which eats whole cities and mountain ranges and first shows the curve of the planet. The sky fortress was dropped: the sky ship grows straight into the floating island. The floating continent was dropped too: the island hands over to the planetoid (form 7) in orbit, which eats the continents, ice caps and moon and finally the whole planet (taking over the ringed world's role). The gas giant (form 8) is built: it eats its way through the star system with the Sun as its teaser, and ends by swallowing the Sun, which is what ignites the star (form 9). The run's target is now 70 minutes.

## Vision

One continuous zoom-out, from a 3 m raft of barrels and boards to something that hoovers up galaxies. You always play the same loop: eat what fits, grow, evolve, and watch the world get smaller beneath you. The pixels stay the same size the whole way and there is no UI.

About half of a run is spent at scales a person can still picture: islands, coastlines, sprawling cities, mountain ranges, the curve of the earth. After that the scales race away, through orbit, the star system and the galaxy to a short, wild finale. **Target: 70 minutes per run.**

## Core rules (already built)

- **Eating:** you can absorb what your current form is allowed to eat, up to about 1.15× your own length. Anything else bumps you away. Nothing damages you.
- **Growth:** you grow by the area of what you eat. Evolving into the next form is the big moment.
- **Zoom:** the camera zooms out in gentle ~12% steps as you grow, so each form keeps a similar size on screen.
- **Fade-out:** anything under about 8% of your size fades away, and below 4% it's gone and can't be collected. This is also what keeps every scale fast to draw.
- **Speed:** measured in body lengths per second, and it rises with every form, so the game keeps getting faster.
- **Teasers:** every form can see things it can't reach or eat yet: the next form's food, or a wall it can't cross.
- **Level-ups (survivor mash-up):** growth is XP. Each form levels up at 25%, 50% and 75% of its growth; time stops and you pick one of three skills. Skills stack to level 5 and carry through every evolution.

## Level-ups and skills (built 2026-12-05)

Katamari meets a survivor game: eating is the XP, and level-ups hand out skills that change how you eat. Every form but the end gets three level-ups, so a full run is 33 picks (11 forms) from 8 skills of 5 levels each. Space offers only a few of them, so by the black holes the pool can run dry: a picker then offers fewer cards, or none.

- **Stat skills:** Appetite (growth), Suction (a magnet: pickups fly in from much further away; the land swath widens a little), Full Steam (speed and turning), Big Gulp (bigger things fit), Lucky Catch (chance of double growth), Feeding Frenzy (the combo lasts longer between catches and climbs higher).
- **Weapons that eat on their own:** Gull Escort (gulls orbit you and snatch food) and Foghorn (a periodic ring that swallows everything edible around you, carving a rippled crater on land).
- Every skill is measured in your own length, so it works the same from the raft to the black holes, wherever it works at all. A skill is only offered in forms where it does something: the weapons and Big Gulp need the sea's eating rules (raft to sky ship), Suction the hull's reach (raft to floating island), Full Steam a top speed (not the planetoid's roll); Appetite, Lucky Catch and Feeding Frenzy work everywhere. A skill you have that doesn't work in a form is dimmed on the HUD. The escort and foghorn reuse the hull's eating rules exactly (they are extra "mouths"), so they never eat anything your form couldn't.
- **Pacing:** skills speed growth up, so stage times now depend on the build. For example, Suction at level 5 roughly doubles the swath of land the sky ship eats, and Appetite at level 5 adds 60% to everything. The stage targets above still describe a run with few growth picks; retune `STAGES` once we know how much skills should compress a run.
- **Next ideas:** form-themed variants of the weapons (drones instead of gulls aloft), rerolls or a skip, skills that evolve when two are maxed together, and saving the build with the rest of the run.

## Pacing: a 70-minute run

| Realm | Forms | Time | By the end of the realm |
|---|---|---|---|
| 1. The Archipelago | Raft, tug, small ship, aircraft carrier | 18 min | 18 min |
| 2. The Mainland | Sky ship, floating island | 14 min | 32 min |
| 3. The Planet | Planetoid | 8 min | 40 min |
| 4. The Planet, in 3D | The wrecking ball, tunnelling through it | 3 min | 43 min |
| 5. The Star System, in 3D | The wrecking ball, to the Sun and the collapse | 6 min | 49 min |
| 6. The Galaxy, in 3D | The black hole, to the merger at the core | 5 min | 54 min |
| 7. The Cosmic Web | The black hole at the centre: no steering, a crescendo | 3 min | 57 min |
| The Archive | The point of light, then the ten halls, for as long as you like; the climb into the singularity, a new seed, and a new name for the game (it replaces the beach, see The Witnesses and the Archive) | open-ended | about 60 min to reach it |

The 3D forms (2026-12-06) replaced the gas giant, the red giant and the two flat black holes, so the run is back to about an hour; their times above are guesses for a person (the bots take about 1, 3 and 2 minutes).

Per form, stages run from 3 minutes (the raft) up to 8 (the floating island and the planetoid), then (since 2026-12-06) the three 3D forms, shorter and faster (about 3, 6 and 5 minutes), and a 3-minute crescendo with no steering at all. Each later form also spans far more orders of magnitude, so the scales race even as the stages stay long enough to play. Over half the run (32 of about 60 minutes) is at human scales.

Raising the target from 60 to 70 minutes (2026-11-30) mostly turns the space realms from a sprint into proper stages, after dropping the sky fortress, the floating continent and the ringed world took sixteen minutes out. The built forms keep their times except the floating island and the planetoid, which stretch to about 8 minutes each:

- **Floating island (6 → 8 min):** retune its growth, and give the stretch something to look at (hurricanes to chase across, the moon peeking out for longer).
- **Planetoid (about 5 → 8 min):** its pace is capped by how much land the planet has, so: a larger planet map, more clutter in orbit (satellites, space junk, comets, a debris field from what you tore off), and the moon pulled in a little later.
- **The space forms (1.5–2.5 → 4–7 min):** each gets a few things to eat on its own scale before its crescendo (see the tables below).

## The forms

### Realm 1: The Archipelago (built)

| # | Form | Size | Eats | Can't yet / wall | Time |
|---|---|---|---|---|---|
| 1 | Raft ✅ | 3–6 m | Derelict parts, small fish | Tuna, sharks | 3 min |
| 2 | Tug ✅ | 11–28 m | Rocks, short piers, canoes, rafts, big fish | Sailboats | 4 min |
| 3 | Small ship ✅ | 34–63 m | Boats, buoys, docks | Islets | 5 min |
| 4 | Aircraft carrier ✅ | 77–220 m | Islets, small islands, gulls | Planes and balloons overhead. At full size it reaches the first **continents**: endless coastlines with sprawling port cities it can only skirt. | 6 min |

### Realm 2: The Mainland (the long middle of the game)

| # | Form | Size | Eats | Can't yet / wall | Time |
|---|---|---|---|---|---|
| 5 | Sky ship ✅ | 0.3–1 km | The carrier lifts off and can now fly over land. Eats suburbs, villages, farms, forests, cars, trains, harbours, planes and balloons. | **Mountain ranges block it.** Downtown skyscrapers are still too big. | 6 min |
| 6 | Floating island ✅ | 1.7–25 km | Tears a hillside out of the ground and flies off on it. Gouges a trench through lowland, and swallows whole towns and cities (downtowns and skyscrapers included) and whole mountain massifs, plus thunderstorms and supercells sized to it. Its cuts flood where they join the sea, so it knifes channels through the land | Only the biggest metros and massifs are walls, for its first minute or so. Hurricanes wheel overhead. **The curve of the earth starts to show** at the edges of the screen, continents become recognisable shapes, and the moon peeks out from behind the planet. At full size the moon comes around and sweeps across the view (the set piece that leads into the next form) | 8 min (about 6 today) |

### Realm 3: The Planet

| # | Form | Size | Eats | Can't yet / wall | Time |
|---|---|---|---|---|---|
| 7 | Planetoid ✅ | 25–240 km | Hands over from the island behind the passing moon, hanging over the spot it was flying above. It rolls the planet under itself, anywhere, over the poles too, and sucks up what fits as it passes: cities, volcanoes, hurricanes, satellites, whole islands and continents (islets first, the great ones last), the ice caps in pieces; asteroids fall in. Pulls in the moon at 90 km. From 90% grown **your home planet** breaks up, still scarred with every trench and flooded channel you cut: it cracks, glows, pours its magma into you and bursts, and its pieces are drawn in. Its debris ring makes it a ringed world by the end | Things too big to lift yet stay put; big asteroids glance off | 8 min (about 2–2.5 by bot today) |

### Realm 4: The Star System (retired 2026-12-06, see the 3D realms below)

| # | Form | Size | Eats | Can't yet / wall | Time |
|---|---|---|---|---|---|
| 8 | Gas giant ✅ | 300–9,000 km (storybook scale) | The planetoid's debris ring collapses into it, out on the home planet's old orbit. Drifting rocks sized to it, the asteroid belt, comets, the small rocky planets and their moons, a dwarf planet, then the four giants with their moons (a world goes with its moons). At 8,500 km it swallows **the Sun** | **The Sun** fills the sky from the first frame, too big, its heat throwing you back. The giants are walls until they fit | 7 min (about 6–8 by bot) |
| – | Swell and collapse ✅ (built as its own stage, the red giant) | 9,000 km, swelling across the orbits | Having eaten the Sun, you burn, and swell into a red giant: your surface rolls out across the orbits and engulfs whatever's left of the system (the outer giants that were walls, the belt, the comets). Then the fuel runs out: you flicker, and everything falls inward to a single bright point in near silence. The supernova: a shell blasts outward and lights a far wider view, a stellar nursery, and you're a black hole | – | 3 min |

The star (form 9 in earlier drafts) is dropped (2026-12-01): its ignition and its end fold into this set piece.

### Realm 5: The Galaxy (retired 2026-12-06, see the 3D realms below)

| # | Form | Size | Eats | Can't yet / wall | Time |
|---|---|---|---|---|---|
| 9 | Stellar black hole ✅ | 5–40 ly, storybook scale; its pull reaches light-days, then light-years | Its own supernova remnant first, then gas from nebulae (drunk as swirling streams; new stars light up inside them, so the food grows back), stars (stretched into streams as they fall in), the planets and comets round them, star clusters whole once they fit. Smaller black holes merge with it: they spiral together, gravitational waves ripple across the whole screen, and it jumps in size | **Pulsars** are lighthouses: their sweeping beams knock you back (an echo of the lighthouses in the archipelago). A **bigger black hole** catches you in a binary dance until you break free. Dense star clusters are walls until they fit. **The galactic core** glows from across the galaxy, its jets visible from the start | 7 min (about 4–5.5 by bot) |
| 10 | Galactic black hole, to a quasar ✅ | 40–60,000 ly | The spiral arms, star clouds, globular clusters, dwarf galaxies close by. Stars you eat leave dark lanes in the galaxy, visible from the next scale up (as the island's trenches were from orbit). The finale: you spiral in to the galactic core and take it over; jets fire out across the galaxy, you're a quasar, and the galaxy collapses into your disk | Neighbouring galaxies, teasers for the end | 7 min (about 2.5–4 by bot) |

### From stage 7 on: the mood shift into 3D (2026-12-06)

Stages 1 to 6 are flat. From 7 the game shifts: the planetoid's end drops you into the planet, and from there it's all 3D, the camera keeping time with your orbit (over you at apogee, behind you as you fall, in your own view through each slam). Since 2026-12-07 you ride on rails: an orbit that punches through the world, wheels out to apogee and slams back in, over and over, shredding it and sucking it up. The only controls are speeding up and slowing down along it (a competent player uses apogee: slow there to drop straight down, speed through a pass to swing out and hit harder) and aiming the next slam to either side; a dotted line shows the way ahead and a ring where you'll hit.

| # | Form | Size | Eats | Can't yet / wall | Time |
|---|---|---|---|---|---|
| 7 | Planetoid ✅ | 25–120 km | As before, but its end is the drop: at 90% the debris ring crashes in and it crushes into a white-hot ball of iron, and falls | – | 2–2.5 min by bot |
| 8 | Wrecking ball ✅ | 12–140 km | The planet, volumetrically: voxels, layer by layer (crust, a glowing mantle, a molten outer core, a white-hot inner core), and the moon on its tilted orbit. You orbit through it, slamming in again and again; each slam blasts a crater, and skimming low sucks up the crust | The inner core, until you're halfway grown | about 1 min with no input (about 11 slams) |
| 9 | Wrecking ball, in the star system ✅ | 140–10,500 km, by doublings | Now a tiny comet with two tails. The view zooms out from the dead planet to the whole star system, seen from its edge, and stays put, with the galaxy's arms faint and vast behind it. Nine worlds and moons on their own orbits round a storybook Sun (lava, rock, red, a ringed gas giant with an ice moon and a fire moon, an ice giant with a grey moon, an ice dwarf at the edge), all solid voxels. You zip round on rails, swung round the Sun, the giants and the worlds for gravity assists that speed you up for good, punching holes clean through world after world; the way is picked for what it's worth against how long it takes, and passes over worlds you've just punched, so you tour the whole system (`A`/`D` pick another, `W` hurries). Each punch swells you and wears the world, by more the bigger you are against it, until it shatters into you. Belt rocks and the gas giant's ring | The Sun: the target once you're 95% grown or the rest are gone; you punch in and collapse into a black hole in the same fixed view, which hollows it out | about 1.5 min with no input (about 40 punches), about a minute holding `W` |
| 10 | Black hole ✅ | 300–9,000 ly, by doublings | The spiral arms of a 3D galaxy, seen way out from high above: clouds of stars, pink knots, globulars, the bulge's old stars. You orbit the core in the disk's plane on a looping rosette, leaving a dark trail through the arms' glow. What you catch fills your accretion disk, swallowed at a share of yourself a second, so you must keep it fed | The core's black hole, until 86%; then it drags your orbit down into a plunge, you merge with it and the galaxy swirls into your disk | about 3.5 min with no input |

Then the end, in 3D too since 2026-12-07 (below), and the beach.

### Realm 6: The Cosmic Web

| # | Form | Size | What happens | Time |
|---|---|---|---|---|
| 11 | The black hole loose in the cosmic web ✅ | 800–36,000 million ly | The galaxy you swallowed is now your disk. The whole observable universe in 3D, a ball 93 billion light-years across: dark voids, and round them a gossamer web of sheets and filaments of galaxies, knotted into superclusters where they meet; quasars blazing twin jets, pulsars sweeping their beams round, and the first light glowing faintly at the edge. You ride on rails again, an orbit round the middle of it all (down is toward the middle, so it's like flying over a world), skimming the walls of voids and sucking up whole filaments and superclusters. You're a warp in spacetime, bending the web's light and dragging it round, and you start as no more than that; what you sweep up fills an accretion disk that grows into a terrifying wheel of violet fire with jets. The camera pulls back as you grow, to a slowly turning view of the whole universe with you zipping round inside it. Swallowing a supercluster rings spacetime; a quasar or a pulsar brings the crescendo sooner. Full grown (or after 150 s, whatever you do), it all implodes into you and leaves a single point of light | about 1 min 45 with no input, then the implosion |

Each realm ends on a crescendo: the carrier reaching the first continent, the moon sweeping past the floating island, the drop into the planet, the planet shattering into you, punching into the Sun and collapsing, the merger at the galactic core, and finally the whole cosmic web imploding to a point of light. Then the ending (below).

## Walls: why things seem impassable

The "can't yet" moments are as important as the eating:

- **The coast (carrier):** continents and their cities are solid land, so a ship can only follow the shoreline. The way past is to lift off.
- **Mountains (sky ship, floating island):** the sky ship flies in a height band, and peaks taller than it block it. Ranges split continents into basins, so you hunt for passes and valleys. The floating island tears out whole massifs once they fit, so the big ones stay walls a little longer.
- **Big cities (sky ship, floating island):** downtowns are walls until a form can swallow the whole metro.
- **The horizon (late Mainland):** the view curves and the edges fall away, showing there's a whole world below. That leads into orbit.
- **Overhead teasers:** planes and balloons for the carrier, hurricanes and the moon (peeking out from behind the planet) for the floating island, the moon on its tilt for the planetoid and the wrecking ball, the Sun for the star system (in the middle of the fixed view from the start, and the last thing you punch into), the core's black hole for the galaxy (its disk burning at the heart of the bulge).
- **Hard cores (the 3D forms):** the planet's inner core, the Sun and the galaxy's core are walls you glance off (in sparks, flame or a flash) until you're big enough; then they're the finale.
- **No walls at the very end:** the last stage has nothing to steer round, and nothing to steer.

## Feedback without UI

The progress bar stays for now, with ticks for the level-ups (thickened from one pixel to three and animated on 2026-12-08). The skill picker and the little row of skill icons are the deliberate exception to "no UI": they are drawn in the same pixels as the world, with a 3×5 bitmap font. Each form should eventually show progress in the world itself:

| Form | Progress cue |
|---|---|
| Raft | Salvage is lashed on visibly and it sits lower; at full it creaks and splits into the tug |
| Tug ✅ | A tow-line drags your old raft, heaped higher with salvage |
| Small ship ✅ | Containers come aboard, a bay at a time, three tiers high |
| Carrier ✅ | The deck fills with parked jets |
| Sky ship ✅ | You fly higher as you grow; what you eat piles up on the deck |
| Floating island ✅ | Eaten towns, cities (as glass towers) and mountains visibly rebuild on its top |
| Planetoid ✅ | A debris ring thickens round it, and crashes in at the drop |
| Wrecking ball ✅ | It glows hotter as it ploughs through rock |
| Black hole ✅ | Its accretion disk is what it has caught and not yet swallowed: the fuller, the bigger and brighter, and jets blaze when it's full |
| The end ✅ | You start as a bare warp in spacetime; what you sweep up fills an accretion disk that grows from a wisp to a blazing wheel with jets, and the camera pulls back with you until it takes in the whole universe |

Beside the line, the combo's multiplier rides its tip, and the line runs hotter (gold to pink) with the streak.

## The world

**A wrapped storybook planet** (decided 2026-11-29). The sea wraps around so that the planet you later see from orbit, and eat, is the same world you sailed on.

- **Shape:** the map is a rectangle wrapped onto a globe. East–west wraps around; north and south end at polar ice, which becomes something to eat later. As built, the planet seen from orbit is 134 km in radius (about 840 km round), its map the stretch of the world around where the floating island flew; the world below orbit is still endless. (First drafted at about 6,000 km round; the planetoid's eight minutes may want a larger one.)
- **Layout:** the run starts in an equatorial archipelago, like today, inside an ocean basin. The nearest continent coasts are usually 20–35 km away, within reach of a carrier.
- **Continents:** a continent-scale noise layer decides where ocean, archipelago and mainland go. On the mainland, further layers control:
  - city sprawl (suburbs, downtowns, industry, airports, stadiums)
  - farmland and forests
  - rivers, lakes and dams
  - mountain ranges, snow and volcanoes
  - highways, railways and bridges linking cities
- **Cities** reuse the current art system: houses, roads, plazas, harbours. New pieces are needed: skyscrapers, stadiums, runways with parked planes, bridges, moving cars and trains.

## How to build it

- **Altitude bands:** everything gets a height. Sky forms fly in a band, eat what's inside it, and are blocked by things taller than it (mountains). This also makes today's planes and balloons edible later.
- **Curve of the earth:** in the late Mainland, warp the low-resolution frame into a slight sphere, darken the horizon and add an atmosphere glow at the edges. It turns into the full globe at the orbit handoff.
- **Realms with their own units:** each realm has its own coordinates and units (world units, km, astronomical units, light-years, megaparsecs), its own generator and its own physics (water, air, space drift). Keeping numbers small within each realm avoids precision problems.
- **Handoffs between realms:** this generalises the trick the carrier already uses when it eats an island. The current view is frozen into an image, and it becomes an object in the next realm: the world becomes the planet's surface, the planet a dot in the star system, and so on. The globe is drawn by sampling the real terrain, so the holes you made are visible from orbit.
- **Gravity as reach:** the pull-in radius grows with each form. By the black hole, everything nearby spirals into you: things inside its reach are caught in orbit, stretched into streams and fed into the accretion disk before they're swallowed.
- **Bending light:** a black hole bends the starfield (and the web) round it, reusing the per-pixel warp the planet's curve uses: a displacement by radius, giving a ring of bent light round the dark centre. The stretching of things falling in reuses the transform that stretches the Sun as it's swallowed, and the streams reuse the debris spirals.
- **Galaxies and the web:** a galaxy is a density field (logarithmic spiral arms, dust lanes, a bright core), drawn per pixel far away and as stars, nebulae and clusters near you, the way cities are drawn from their zoning far away and as buildings near. The cosmic web (in 3D since 2026-12-07) is a Voronoi foam: seeds on a jittered grid are the voids, the corners where four of them meet are the superclusters, the edges between those corners the filaments and the faces the sheets. It's drawn as about 150,000 clouds of galaxies splatted as additive light, with a blurred glow, auto-exposure and a tone curve posterised along three ramps (the clusters' gold, the filaments' sea blue, the sheets' violet), lensed round you before your own disk and horizon are drawn.
- **Performance:** the fade-out rule caps how many things are ever on screen. On top of that, each realm gets its own simplified versions of distant objects, and generation runs in the background on a time budget. The target is 60 fps on phones.
- **Save and continue:** a 70-minute run needs it. Save your form, size, position and what's been eaten to the browser's local storage.
- **Audio** (later): creaks, gulps, a horn at each evolution, wind once you're airborne, and a cosmic hum in space.
- **Controls:** W/S throttle, A/D turn on the water and in the air. In space the boat metaphor is dropped (2026-11-30, after playtesting): you push the way you want to go (W/A/S/D as screen directions, or the pointer), velocity swings toward it, and you drift to a stop when you let go. The planetoid stays put and rolls the planet under itself the way you push (2026-12-01); free flight starts with the gas giant and carries on through both black holes. The end rides the same rails as the galaxy (2026-12-07): an orbit round the middle of the universe.

## Ending (decided 2026-12-01)

Built, and to be replaced by the Archive (2026-12-08, below): the beach goes, and the next run starts straight after the Archive, under a new name.

The crescendo of the last stage implodes and leaves a single point of light in the dark. Then:

1. The camera zooms into the point until the whole screen is white.
2. The white fades to a beach: sand, and soft waves lapping the shore. No UI, nothing to do. It stays like that for about a minute.
3. A boat drifts up to the shore: the raft of a new run, on a new world (a new seed), and the game starts again.

The cosmic web is drawn in the sea's colours so the loop lands: the last thing you see before the implosion already looks like the water you're about to wake up beside. (Since it went 3D the filaments keep the sea's blues, with gold superclusters and violet sheets.)

## The Witnesses and the Archive (decided 2026-12-08)

This replaces the ending above: there is no beach any more. It has two halves. During the run, the things you eat talk: the Witnesses. After it, you walk through everything you ate, in silence: the Archive. The noise of the run against the silence at the end is the point.

### Everything is real

Every civilisation you eat was really there: it had a name, a language and a history, and it saw you coming. That's affordable because the world is already deterministic: every barrel, house, city, world and cloud of stars is built from the run's seed and a hash of where it is. A culture's names, people and history come from that same hash the moment anything asks for them, so they're consistent without being simulated in advance. Only two things are simulated as the run goes: what you've eaten (the record, below) and how far news of you has spread (the rumour).

- **Cultures** are seeded per archipelago chain, per continent (one per metro region on the big ones), per world in the star system, per cloud of stars and per cloud of galaxies. Each has a sound (a small set of syllables, so its usernames and place names read as one language), a temperament (mercantile, pious, scholarly, sporting, martial, festive), a few running jokes, and a history: a founding, a golden age, a grudge with a neighbour.
- **The rumour:** news of you spreads outward from everything you've eaten, along coasts and shipping lanes in the archipelago, along roads and rail on the continents, and at the speed of light in space. So in the galaxy and the web most of what you eat never saw you coming: the light of your earlier feasts is still on its way to them. Each culture's awareness steps up as the news arrives: unaware (daily life, interrupted), rumours (jokes, denial, the first memes), preparing (cults, temples, evacuations, defences, tickets to watch), then resigned or welcoming. What a place says when you eat it depends on how far its awareness had got.
- **Memes travel with the rumour:** a chant that starts in the first town you eat (the run's name for the game: "BIGGEST OF BOATS") turns up in cities you reach an hour later, changed by each culture's language on the way.

### The Witnesses (during the run)

As you eat, the eaten speak: lines in the 1px pixel font, with usernames in their culture's colours and little pixel emotes. It starts as a whisper and ends as a hyperactive Twitch chat.

| Forms | Who speaks | How it looks |
|---|---|---|
| Raft, tug | Hardly anyone: a gull, the fisherman whose crate it was, a kayaker. The message bottles are the exception: each holds a fragment of a note (the whole note is in the Archive, and it's addressed to you) | A line rises from the thing you ate and fades, like the Lucky Catch "x2" |
| Small ship, carrier | Crews and passengers, harbours, island towns | Lines rise and drift into a column at the right edge of the screen |
| Sky ship | Neighbourhoods, farms, drone pilots, airliner passengers | The column fills, a few lines a second |
| Floating island | Whole towns and metros at once: spam, emotes, a hype train as a metro goes, downtowns arguing, a city's last broadcast | A torrent, faster than you can read; the overflow rolls up ("+3,412 more from Westbank") |
| Planetoid, wrecking ball | Nations and continents, satellites, the planet's last broadcasts | Each line is a whole country; the planet's chat falls quiet as it breaks |
| Star system | The worlds, each inhabited, or long dead with its ruins speaking through old records | One line a world, in its own language; the Sun says nothing |
| Galaxy, the end | Civilisations by the cloud: "KESSA (4.1 bn): we built a temple to the boat" | A waterfall of whole civilisations, then thinner and thinner, then silence and one last line before the implosion |

- The chat is a deliberate exception to "no UI", like the skill picker: drawn in the world's pixels, at the right edge of the screen (the progress bar and the skills keep the bottom and bottom left).
- It never runs faster than about 12 lines a second. The rest roll up by group, and the group climbs with scale: a person, a crew, a street, a town, a nation, a world, a system, a galaxy, a supercluster.
- Tone: storybook, like Katamari: funny, frantic, oddly cheerful, turning melancholy in space. Nobody suffers on screen: things are carried off, not killed.

As built (2026-12-08), raft to floating island:

- **Cultures** are a jittered Voronoi of regions about 12.6 km apart (`CULT_CELL`), each with a syllable language (its names read as one tongue), a temper, a running joke ("ANYWAY, ABOUT THE EEL FESTIVAL..."), a demonym and colours for its handles. Places, ships, people and handles come from it the moment anything asks.
- **The rumour** is the one thing simulated: everything you eat sends out a pulse of news weighted by what it was (a city cell by its souls, a plane or an island by more), at `RUMOUR_V` (about 56 m/s), falling off past `RUMOUR_FALL`. Awareness needs both enough news and time since it arrived (`PREP_T` 45 s for preparing, `GIVE_T` 150 s for resigned), so the place you're eating doesn't jump straight to resigned from its own news. By bot: home waters rumour by the end of the raft, prepare on the tug and are resigned on the ship; a coast 25 km off is only rumouring when the carrier gets there, and preparing two minutes into the sky ship.
- **Flyaways:** "+CRATE OF BANANAS" rises off what you eat (counting up for a school: "+SARDINE X6"); everything on the raft and the tug, then boats, harbours and bottles on the ship and carrier, then only islands, cities and massifs. Lines on the raft and the tug rise from the thing too, each placed on the first row clear of what's already floating.
- **Speakers** by kind: owners, crews, gulls, harbours, islands, country, towns, air, cities, mountains, storms, each with lines for each level of awareness, slots for the thing, the place, its people, its running joke, what you are now, a place you ate before, the people next door and the run's name (chanted: "BIGGEST OF BOATS"). Spam for a crowd (a town cell, a city). A speaker pool sized to the group, so a small island's regulars come back.
- **Bottle notes** hint that older runs persist ("...IT ALWAYS STARTS WITH A RAFT...").
- **The feed:** rising lines on the raft and the tug, lines that rise and then fly into the right-edge column on the ship and carrier, straight into the column from the sky ship on, at most `WIT_RATE` (12) a second, the rest rolling up by group ("+800 MORE FROM FOPLOU"). `?witness=0` turns it off; `V` in dev mode toggles it.

### The record

Everything you eat is written into the run's record as you eat it: one entry per group (a city, an island, a fleet, a world, a cloud of stars) with when you ate it, in which form, and the culture's awareness at the time. Single items are kept as counts plus a few named samples. The hooks: `absorb()` in `js/growth.js` for pickups, the city cells (`EATEN`), the floating island's cities and massifs, the globe's continents and ice, the planet's surface features, the star system's worlds, and the galaxy's and the web's eaten clouds. With the seed, that's enough to rebuild every exhibit and every line exactly, and it's small enough (tens of KB) to keep in local storage, so the Archive survives a reload.

### The Archive (after the run)

The implosion leaves its point of light. You fall into it until all is white; then silence, and you're standing in a hall.

- **The hall:** vast, Greco-Roman and broken. Colonnades run off into haze, column drums lie where they fell, the marble floor is cracked, the coffered ceilings have fallen in and the pediments are split. No music, only wind and, far off, a crackle. It's 3D, ray-marched (signed distance fields for the columns, arches and rubble, as the voxel worlds are) in the game's posterised pixels.
- **The pyramid:** through every gap in the roof and between the columns, a dark pyramid stands on the horizon, smooth and black, its edges catching a faint violet light. At its apex a singularity crackles with arcs and flickers in the colours of your old accretion disk: it's the point of light you fell into. It's in the skybox, at infinity, so it never gets closer, from any hall.
- **Ten halls at ten scales:** each of your ten evolutions folded you up a dimension, and the Archive has a hall for each, in order of scale. Each is built at the scale of what it holds, and crossing a threshold zooms you to it, as the run's evolutions did. So every hall feels the same size to you, while what stands on the plinths grows by orders of magnitude:

| Hall | Holds | From |
|---|---|---|
| I. Flotsam | Planks, barrels, crates, bottles, fish | Raft |
| II. Craft | Canoes, kayaks, rafts, sailboats, motorboats, buoys, piers | Tug, small ship |
| III. Islands | Island towns, harbours, lighthouses, gulls | Carrier |
| IV. The country | Suburbs, farms, forests, drones, airliners, balloons, clouds | Sky ship |
| V. Cities | Towns and metros (arcologies and all), mountain massifs, storms | Floating island |
| VI. The world | Continents, ice caps, volcanoes, hurricanes, satellites, the moon | Planetoid |
| VII. The deep | The home planet's insides: its strata and its cores | Wrecking ball |
| VIII. Worlds | The nine worlds and the Sun | Star system |
| IX. Stars | Clouds of stars, nebulae, globular clusters, the galaxy's core | Black hole |
| X. Galaxies | Superclusters, quasars, pulsars, the web | The end |

- **Exhibits:** each group in the record stands on a plinth, rebuilt from its seed: the barrel at the size of a person, a sailboat, a whole town as a model under glass, a metro's arcology, the planet's map as a globe, worlds as voxel spheres, a galaxy in an orb. Beside each is a tablet with its name, its people, its history, the moment you took it, and the lines it said, carved in stone. The chat that was too fast to read during the run can be read at last, slowly and in silence.
- **Ephemera:** vitrines of what each culture left behind about you, made by the rumour: a newspaper's front page, a ticket to watch you arrive, a hymn, a warning poster, a child's drawing of a raft. The message bottles are here too.
- **You:** a vague, androgynous figure in black, seen from behind and a little above: tall, thin, faceless, its edges soft, as if only half there. You glitch, torn by your deeds. Slices of you shear sideways, rows of your pixels slip, and through the tears flash fragments of what you ate, as if that's what you're made of now: planks and barrels in Hall I, city lights in Hall V, a planet's strata in Hall VII, the swirl of a galaxy in Hall X. You tear worse before the things you destroyed, the bigger they were the worse, and worse still while a tablet reads. Alone in an empty stretch of hall you settle, almost still. Your footsteps leave a moment's trail of broken pixels on the marble.
- **Moving:** you walk slowly and can't run (`W` `A` `S` `D` or the pointer). Walk up to a plinth and it lights; stay, and its tablet reads out. There's nothing to collect, no score and no chat.

### Leaving

A doorway at the end of each hall leads to the next, and the great doors at the end of Hall X lead out. Step through and the set piece plays. The camera draws far back, and you're a small black figure on the plain. This time the pyramid comes to you. You climb its steps, the singularity crackling louder overhead and the halls crumbling behind you, and the higher you climb the worse you tear, until at the top you come apart into everything you ate, and it all pours into the singularity with you. White.

In the white the next seed spins, its digits rolling like an odometer in the pixel font and settling one by one. Then the white falls away onto the new world's sea, and the run starts as the very first one did: the raft moored by the home island's pier, and the title card over the water. But the game has a new name.

### The new name

Every run after the first gives the game a new name, set like the first in the logo's stroke font (small, big, small: `~THE/HUNGRIEST/~OF BOATS`), and each one speaks to what you did. Names are built from a grammar and from the last run's record: what you ate most, the biggest thing you ate, a civilisation that loved you, how many worlds went. They darken as the runs go by.

- The first run: THE BIGGEST OF BOATS.
- Soon after: THE HUNGRIEST OF BOATS, THE GREEDIEST OF BOATS. Still a boat, but something's wrong.
- Then: THE WAKE OF RUIN, THE EATER OF WESTBANK, THE LAST OF KESSA, THE RUIN OF 4,112 WORLDS.
- Much later: THE UNMAKING OF EVERYTHING, THE END OF ALL THINGS.

The name is the run's: the witnesses' chants use it, the browser tab takes it, and it's still there the next time the game is opened, days later. That's the first hint of the next part.

### What persists

The Archive seems to be gone when you leave it. It isn't quite, and the game never says so. It only hints, and never explains: there's no counter and no "run 3".

- **The chronicle:** local storage keeps a few hundred bytes for each run you finish: its seed, its name, a handful of named things from its record (a city, a culture, a world, a galaxy) and its last witness line. It holds the last 30 runs. On a first run, it's already filled with runs that never happened, seeded, so the hints are there from the start: it was never your first run.
- **Scratched-out names:** over each hall's doorway, the game's earlier names are carved into the lintel and scratched out, oldest first.
- **Palimpsests:** under this run's inscriptions, older ones half erased: the names of cities and worlds that aren't in this run's record.
- **Empty plinths:** here and there a plinth stands empty, with a clean outline in the dust of something that stood on it, and a tablet worn smooth.
- **Someone else:** now and then, at the far end of a colonnade, another figure in black, glitching like you, stands before a plinth. It's gone when you get near, or when you look away. Never more than one at a time.
- **The steps:** the pyramid's steps are worn hollow by feet. On the climb, faint black figures climb ahead of you, glitching out one by one before they reach the top.
- **The witnesses remember:** in later runs a few of them know you. "Not again." "It's the one from the old songs." A chant from an earlier run's name turns up, worn down.
- **The bottle:** the note in Hall I, the one whose fragments you found in the first minute, is addressed to you, and signed with one of the game's earlier names.

### Building it

1. **The record:** log every group you eat (the hooks above), keep it in local storage with the seed, and show it in the dev panel. *Built 2026-12-08 for the raft to the floating island (`js/record.js`: `ate()` at every eating site); the planetoid on still to hook.*
2. **The Witnesses:** cultures from the seed, the rumour, a grammar for the lines, and the feed (rising lines, the right-edge column, roll-ups), form by form from the raft up. *Built 2026-12-08 for the raft to the floating island (`js/cultures.js`, `js/witness.js`): see the notes below. Space (nations, worlds, civilisations) comes next, with the Archive.*
3. **One hall:** the hall in 3D (columns, rubble, the broken roof), you (the figure and its glitch), walking, and the pyramid and its singularity in the sky; Hall I's exhibits and tablets.
4. **All ten halls:** the thresholds between scales, and exhibits for each realm (sprites, models of towns and cities, voxel worlds, splatted galaxies), plus ephemera.
5. **Leaving:** the climb, the singularity and the seed spinning; the new name and its grammar; the beach retired.
6. **What persists:** the chronicle, and the hints.

## Milestones

Each milestone is playable and deployed before the next begins.

1. **Continents** ✅ continent layer, sprawling port cities and mountain ranges. The carrier reaches the coast and can't go further.
   - Continents cover about a third of the map in landmasses roughly 50–150 km across, with beaches, a continental shelf, hills, and mountain ranges on about a sixth of the land.
   - Metros (4–10 km across) and towns share one street grid. Zoning by density: downtown towers, midtown, suburbs, industry, parks and plazas, then farms, forests and meadows with country roads. Port cities have piers, moored boats and buoys.
   - Buildings and trees are painted straight into the terrain. Nothing overhangs the water, so boats still sort correctly. Eating city blocks arrives with the sky ship.
   - Dev: in dev mode (`Shift`+`D`), the panel shows the distance to the nearest coast and `Shift`+`C` jumps to the nearest port city.
2. **Sky ship:** flight, altitude bands, hoovering cities, mountain walls.
   - Sky ship ✅ (2026-11-30): a full-size carrier lifts off on four ducted rotors. It flies at about a third of its length up, with its shadow on the ground.
   - It hoovers every continent cell (one block and its streets) that passes under its hull, leaving bare earth. Mass per cell depends on what was there: midtown is worth most and meadow least, and islands, airliners and balloons are also food.
   - Rock and snow above the flight band are walls. So are downtown blocks, until the floating island can eat them.
   - Zoomed far out, cities are drawn per pixel from their zoning and islands lose their buildings, so views several km across stay fast.
   - Suction (2026-11-30, after playtesting): wider reach. Ripped-up ground throws earth, trees, roofs and walls spiralling up into the ship, with dust bursts. A second pass removed the feeding shake, centred the vortex on the ship and thinned it out. Over the sea it drinks the water (a swirl of spray and rings drawn in on the surface, plus a little growth), and every island under or near the hull is eaten.
   - Skylines (2026-11-30, after playtesting): downtowns looked flat zoomed out, so each metro now has a colossal tiered megastructure (1–2 km) and a ring of supertall towers. They're live sprites that hide the ship when it's behind them, and they go with their metros when the floating island eats them whole.
   - Second playtest round (2026-11-30): torn-up ground is carved into a V-shaped trench with chevron gouges along the ship's track; the arcologies come from a grammar (podium; monolith, twins threaded by a hoop, or a triad in a halo; box or cylinder shafts with hanging gardens, garden terraces or helix gardens; rings; crowns); the sky fills with cargo drones and airships (food), thunderstorms and supercells with tornadoes (too big: the floating island's), and from 30% grown the sky ship eats small clouds.
   - Still to do: cars and trains, and the sky ship's in-world progress cue.
3. **Floating island ✅** (2026-11-30, built as "milestone 6"): the sky ship grows straight into a floating island, which eats whole cities and mountain ranges, and the curve of the planet starts to show.
   - At 700 units the sky ship evolves: it tears a crater out of the ground and flies off on it, a 1.7 km island (lake, waterfalls, a tall crag of layered rock beneath) that grows to 25 km.
   - It flies above everything. Lowland under it is gouged into a trench. A town or metro that fits goes whole when touched, skyline and all, leaving a city-shaped crater; a town inside a metro goes with the metro. Mountain land (hills, crags and snow) is split into massifs (warped cells about 3.6 km across), each torn out whole once it fits. Downtowns of metros and crags of massifs too big to swallow are walls; a flyer that grows into a wall is eased back out.
   - Everything eaten is a "cut" on a grid index, painted into terrain chunks and patched into cached ones, so the scars stay visible from far away (and later from orbit).
   - Progress cue: what it eats rebuilds on its top (little towns, glass towers, snowy peaks).
   - Storms and supercells come sized to it (the smaller ones are food); hurricanes, far too big, are a teaser only (the next form leaves for orbit).
   - From about halfway grown, the frame is warped onto a sphere: edges squeezed toward the horizon, a blue haze at the limb, and by full size the screen's corners dip into space. Zoomed out to 200 km across, continents are recognisable shapes.
   - Far-zoom speed-ups: the open ocean is drawn from a broad smooth field below zoom 0.02, the archipelago thins out (see below), and skylines, clouds, drones and air traffic fade out with size.
   - Tuned with a food-seeking bot: an island that keeps finding land fills up in about 5–7 minutes.
   - First playtest round (2026-11-30): the archipelago now thins out (smallest first) as soon as the island arrives, instead of lingering as specks. Cities and massifs can be swallowed at up to about three times its length, so walls only matter for its first minute or so (they made it a chore to navigate). Cuts flood once joined to the sea: the water runs in along the trench cut by cut, trenches become channels and craters bays, and continents get knifed into pieces. Massif cells are warped harder, so torn ranges have ragged edges rather than boxy ones. Retuned: about 6 minutes, rising steadily (about a sixth of the way each minute).
   - The moon finale: once space shows past the limb, the moon peeks out from behind the planet in a corner. At full size it comes around, swings in and sweeps across the whole view, blotting it out for under a second while the world darkens, then is gone. A stage with a `finale` evolves when it ends, so form 7 will begin as the moon clears the view.
4. **Orbit: the planetoid ✅** (2026-11-30): realm handoff, the globe drawn from the real world, the moon, eating the home planet.
   - Handoff: while the moon blots out the view, the island becomes a 25 km planetoid in a new realm with its own units (km) and its own update and drawing, hanging over the island's last spot, north up.
   - The globe: an equirectangular map 1024 × 512 of a planet 134 km in radius, sampled from the world around where the floating island began (coasts, shelves, hills, snow, farms, forests, cities) and filled in about a millisecond per frame while the island grows; the island's cuts are painted on as they happen (dug earth, or water where they flooded). East and west are blended where the map wraps; polar ice above 60°. Drawn each frame at any orientation (a rotation matrix; each pixel's view ray is turned into latitude and longitude with a fast atan2), the sun fixed in the view: day side hazy toward the limb, night side dark with city lights, a glow over the limb. About 4.5 ms a frame with the planet filling the view.
   - Rolling the planet (2026-12-01, after playtesting): the planetoid hangs over the middle of the planet's face and the planet rolls under it the way you push, over the poles and all, turning slowly on its own as well; the planetoid rolls along over it. The sun turns with the roll (2026-12-06), so day and night stay put on the planet and you can roll round into the night side and out into dawn. Eating is a Katamari ladder on the planet itself: whatever fits (1.15× your size) is sucked up as it passes under you. Connected landmasses come away whole, as a cut-out of the frame that flies in, leaving a dark hole; the ice caps come away in pieces (eight round each rim, three over each pole). On the planet too (`surface.js`): every city (each built-up patch, whole), 40 volcanoes in the mountains, 7 hurricanes drifting over warm seas, and 14 satellites on their own orbits, passing over and behind. After playtesting the volcanoes and hurricanes are part of the planet's picture, not sprites on it: a volcano is painted into the map (a ridged cone lit from the north-west, a dark crater rim, lava that glows by its own light in the crater and down a flank) with an ash plume in a cloud layer, and each hurricane is painted into the cloud layer as it turns and drifts (one a frame). The globe shades the clouds with the sunlight (grey at night, lightning flickering in the thick of them). The ice caps are ripped up wherever the planetoid rolls over them, at any size: chunks fly in and dark polar sea opens behind. Land and ice are worth the same total on every world (`G_WORTH`), enough with the rest to carry you to about 90%; city land counts for a little less. Asteroids sized to you fall in toward you (small ones drawn in by gravity, big ones glance off), more often when nothing on the planet fits yet.
   - Set pieces: the moon carries on from its pass across the island's view on a tilted orbit (250 km out, once every 75 s), crossing in front of the planet's lower face (and over the planetoid) and passing behind it. At 90 km its orbit tightens and it whips round faster, swings round behind the planet, comes out in front and spirals in, shedding chunks (the camera pulls back a little to watch). At 90% grown the planet breaks up (2026-12-01): it swings out from under the planetoid (the camera framing both), cracks spread across its map with magma glowing through, its land scorches and it turns faster, shaking, while magma streams up into the planetoid and carries it to 99% (about 12 s). Then it bursts: a flash, a shockwave, a spray of magma, and the planet broken into 26 pieces with molten edges that fly apart and are drawn back in, worn away as they come; the planetoid is full grown, and its ring collapses into the gas giant.
   - Tuned with a bot: about 2–2.5 minutes (it always knows where the nearest food is, so a person exploring will take longer). That's well short of the 8-minute budget: the planet is small next to the planetoid's later sizes, so once you're about 100 km across, a few passes sweep it clean. Ways to stretch it if it plays short: a larger planet map, more things on it, or new ones appearing over time.
5. **Star system:** gas giant, ignition, eating the sun.
   - Gas giant ✅ (2026-11-30): the planetoid's ring collapses into it in a white flash, and it starts as a 300 km banded giant on the home planet's old orbit (a new realm in km, centred on the Sun), with the Sun up-sun of it, 6,000 km in radius, and the nearest rocky planets close by. The system: three small rocky planets (one with two moonlets), a dwarf planet, a belt of 1,300 rocks between them and the giants, six comets on long ellipses, and four giants (banded, two with storm spots, two ringed) with eight moons between them. Everything orbits (the home planet's year is 4 minutes) and is lit from the Sun, drawn as sprites cached by size and light direction.
   - The gas giant you are (2026-12-01, after playtesting: it looked too calm for something that eats suns): drawn per pixel each frame, its bands dark (rust, wine, blood, bruise purple) and shearing past each other, each latitude turning at its own speed, torn by turbulence; four storms wind the bands round them, the biggest a baleful eye (a glowing ring round a dark core); lit from the side so half of it is in shadow, where lightning forks and lights up the cloud. After the Sun: the same churn in fire, storms dark as sunspots, plasma arcs.
   - The Sun is drawn per pixel: granules, limb darkening, slowly turning sunspots, and a corona dithered thinner outward over a faint wash. It's a wall until the end.
   - Eating: worlds go whole once they fit, with their moons; belt rocks and comets; and rocks drifting past sized to it (small ones drawn in by gravity, big ones knock it aside), so there's always something to eat between orbits. Too-big worlds knock it aside.
   - The finale: at 8,500 km the camera pulls back and the Sun is drawn in, stretched toward the giant and drained into it in a storm of plasma; a white flash, and the giant ignites, glowing in a dithered halo, now the light of the system. This is the hook for the swell and collapse (below).
   - Tuned with a bot: about 6–8 minutes.
   - Swell and collapse ✅ (2026-12-01), built as a stage of its own (the red giant) in the star system: a couple of seconds after the Sun is swallowed the giant evolves into a red giant (huge churning convection cells, limb darkening, a slow breath, a dim red corona). It swells steadily from 9,000 to 90,000 km over about 100 s (sooner as it feeds), engulfing whatever its surface reaches (every planet, moon, giant, belt rock and comet). At full size it flickers (2.6 s), falls in on itself with everything streaming inward (1.2 s), holds as a single bright point in near darkness (1.8 s), and the supernova's flash hands over to the galaxy.
6. **Galaxy ✅** (2026-12-01): the two black holes, in one realm in light-years (`galaxy.js`).
   - Built: the black hole is a shadow ringed with bent light in a tilted, turning accretion disk, its far side lensed up over the top as an arch, the side turning toward you brighter; the disk heats up (four palettes) as you grow and feed, and jets fire when you feed hard. The starfield and the galaxy behind are drawn per pixel through the lens (each pixel looks out along a bent ray), so they arc round the hole; gravitational waves ripple the same way. The galaxy is a 512² picture (two logarithmic arms, a bulge, dust lanes, pink star-forming knots) with a 2048² mask of what's been swept, drawn faint at a star's scale and as the whole spiral further out. Stars (12-ly cells, as dense as the galaxy is there) and, in 160-ly cells, nebulae, clusters, pulsars and other black holes are generated near you; star-forming complexes, globular clusters and dwarf galaxies are placed once. Things your pull catches fall in on a spiral, stretched into streaks. About 5 ms a frame.
   - Tuned with a bot: the stellar black hole about 4–5.5 minutes, the galactic one about 2.5–4 (it sweeps the galaxy at 0.4 of its size a second, the inner part of its disk clearing a dark lane; the whole galaxy is worth enough to carry it to about 85%, and the core gives at about 19,000 ly). A person exploring will take longer.
   - The plan, as built:
   - Stellar black hole: a new realm (light-days to light-years), opening in a stellar nursery lit by your own supernova. Its pull catches things into orbit, stretches them into streams and feeds the accretion disk (the progress cue) with the starfield bent round it. Food: your supernova remnant, nebulae (drunk as streams, regrowing as new stars light up in them), stars and their planets, star clusters whole once they fit, smaller black holes (a merger set piece: they spiral together, gravitational waves ripple across the screen, you jump in size). Walls: pulsars (lighthouse beams that knock you back), bigger black holes (a binary dance until you break free), dense clusters. Teaser: the galactic core, its jets visible from the start.
   - Galactic black hole, to a quasar: the spiral arms, star clouds, globular clusters and nearby dwarf galaxies; the stars you eat leave dark lanes visible from further out. Finale: you spiral in to the core and take it over, jets fire across the galaxy, and the galaxy collapses into your disk.
7. **Cosmic web and the ending ✅** (2026-12-01, `web.js` and the beach in `main.js`).
   - Built: the web is cell noise at two scales (filaments along the ridges between cells, clusters on the points), tiling, coloured in the sea's palette and heating to the disk's colours near the middle. It's drawn as an endless fall inward: two copies a factor of 2.6 apart in scale, contracting and cross-fading, each cycle shifted, with a swirl that winds tighter toward the middle and faster with time, through the black hole's lens. It opens on your disk filling the view (the galaxy you swallowed) and pulls back. The crescendo is 150 s; then 1.8 s of implosion, 3 s of a single point of light, 2.8 s falling into it until all is white, and the page loads a new world (`?seed=…&beach=1`, the page itself white while it loads). The beach: a stretch of the home island's shore away from its harbour, white fading to sand and soft waves, the camera still and nothing to do; after 40 s a raft drifts in from out at sea, slowing as it reaches the shore, and at a minute control is yours (and the URL drops `beach=1`, so a refresh doesn't replay it).
   - The last stage: you don't move. The black hole sits in the middle of the screen bending spacetime, the cosmic web (filaments of galaxies round voids, in the sea's colours) lensed round it. The web streams in along its filaments, faster and faster; galaxies are torn into tails and spiral in; the accretion disk forms, widens and glows hotter. It builds to an epic crescendo, implodes, and leaves a single point of light (about 3 minutes).
   - The ending: zoom into the point until the screen is white, fade to a beach with soft waves lapping the shore for about a minute, then a boat (the new run's raft, on a new seed) drifts up to the shore and the game starts again.
   - Rebuilt in 3D (2026-12-07): going back to a flat picture after the 3D galaxy didn't work. See Realm 6 and the decisions log.
8. **The 3D forms ✅** (2026-12-06): after stage 6 the game turns 3D. A voxel engine (`vox.js`: signed distance fields in 8³ blocks, ray-marched per pixel, layered glowing interiors, a cut-away plane when rock is in the way, black hole lensing and accretion disks), the wrecking ball's flight shared by two realms (`ball.js`), the planet (`wreck.js`), the star system (`sol.js`) and the galaxy (`hole.js`). The gas giant, the red giant and the two flat black holes, and `system.js`, `system3d.js` and `galaxy.js`, are retired; the end keeps the flat black hole sprites it uses (now in `web.js`), until 2026-12-07, when it goes 3D too.
   - Wrecking ball: started at 24 km, but it ate the planet in under half a minute by bot (it carves several of its own volumes a second); at 12 km, and eating 75% of the planet to be 90% grown, it takes about a minute by bot, front-loaded (the first half in 15 s, then hunting the last of it).
   - Star system: progress counts in doublings (`log`), since you grow from 140 km to 300,000. A world you've outgrown and mostly hollowed out crumbles into you whole, and the marker skips hollowed shells (the bot circled one for minutes). The collapse starts as soon as you're in the Sun (it took 22% deep, and full grown your turning circle is wider than the Sun, so the bot whipped round it for three and a half minutes) and carries you down to its heart. About 3 minutes by bot.
   - Galaxy: growing straight from what you swept up finished it in 25 s by bot (the bulge is dense); so what you catch goes into your disk and you swallow at most 4.5% of your length² a second. About 2 minutes 10 by a bot that boosts most of the time and keeps its disk full.
   - On rails (2026-12-07): free flight became an orbit. Each world is a gravity well (a uniform sphere; the galaxy a logarithmic well, so a long orbit is a rosette) whose strength is set by how long a skimming orbit takes, and your orbit's energy is held exactly (so it doesn't drift as you plough rock) and only changed by speeding up and slowing down, within bounds on apogee (1.3 to 3.2 of a world's radii; 4.5 to 18.5 of the core's in the galaxy). Aiming turns your way to the side, by more the slower you go, so it's strongest at apogee. The dotted line runs the same orbit ahead (9 s) and rings the first place it enters a world, where that world will be by then. What you eat inside a world is banked and paid out as you come out, so one pass can't run away with the stage. In the star system the worlds were redone as a ladder, each about twice the last, so you come to each a fraction of its size and take it in a few slams; a world crumbles into you at a fifth of itself, and you're flung across to the next (a curve from your orbit into the next one's, controls dead meanwhile). (Reworked again the same day: the worlds orbit the Sun, and you're slung round the Sun to each; see the decisions log.) Once the galaxy's core opens it drags your orbit down (its sideways speed bled away), so with no input you plunge in within about 20 s. Timings with no input: the planet about a minute (11 slams), the star system about 2 minutes, the galaxy about 3 minutes 20 to the core opening and 20 s more to the merger. Steering well is faster.
9. **Polish:** save and continue, audio, phone performance, tuning each form to its time budget (the floating island and the planetoid run short today, and the 3D forms want playtesting), and New Game+ (an idea for later).

## Decisions log

| Date | Decision |
|---|---|
| 2026-11-29 | Durability and damage removed; growth-by-eating is the core loop |
| 2026-11-29 | Piers vs docks split by size: short piers for the tug, T-headed docks for the ship |
| 2026-11-29 | The one-pixel progress bar stays for now; replace it with in-world cues over time |
| 2026-11-29 | The world wraps into a finite planet |
| 2026-11-29 | Target run length: 60 minutes, mostly at human-comprehensible scales |
| 2026-11-29 | First continent coasts 20–35 km from the start, closer than the 50–100 km first drafted, so a carrier finds one during its stage |
| 2026-11-29 | City buildings are part of the terrain, not separate objects, so cities several km across stay fast to draw at every zoom |
| 2026-11-30 | The sky ship eats land cell by cell and leaves bare earth; downtowns are walls for it as well as mountains |
| 2026-11-30 | Sky ship timing (about 5–6 minutes) confirmed by playtest; downtowns get megastructures and supertall towers; suction made more violent and extended to the sea |
| 2026-11-30 | The view is anchored on the player's pixel (no more 1px flicker against the world, in any form); no screen shake |
| 2026-11-30 | The sky ship eats small clouds from 30% grown; storms and supercells wait for the sky fortress |
| 2026-11-30 | The sky fortress is dropped: the sky ship grows straight into the floating island (form 6), which takes over its food (downtowns, skyscrapers, storms) as well as the floating land mass's (whole cities, mountains). The later forms are renumbered |
| 2026-11-30 | The floating island eats on three scales: a trench through lowland, whole cities and whole mountain massifs as they fit; too-big ones are walls |
| 2026-11-30 | Floating island, after playtesting: the archipelago thins out early; cities and massifs up to ~3× its length can be swallowed; cuts joined to the sea flood; the stage ends with the moon sweeping across the view |
| 2026-11-30 | Form 7 is the planetoid, in orbit: the floating continent is dropped (the island already covers its ground) and the ringed world is folded in (the planetoid ends by eating the planet, its debris ring thick). The moon's pass is the realm handoff |
| 2026-11-30 | The planet is a 134 km storybook world whose map is the stretch of the world round where the floating island flew; landmasses are eaten whole once they fit, so the planet is a Katamari ladder of its own |
| 2026-11-30 | Target run length raised to 70 minutes (was 60): the space realms become proper stages (4–7 minutes per form instead of 1–2.5), the floating island and planetoid stretch to about 8 minutes each, and the ending gets 2 minutes; about half the run stays at human scales |
| 2026-11-30 | The star system is storybook-scale like the planet (the Sun 6,000 km in radius, the gas giant 300–9,000 km), so its bodies stay big on screen. The Sun is the gas giant's teaser and its finale: it swallows the Sun, and that is how the star (form 9) ignites |
| 2026-11-30 | Space controls are "push the direction you want to go" (screen directions), not throttle and rudder, which was hard to steer a planet with. Dev `]` alternates 99% of the current form and 0% of the next, to test evolutions and set pieces |
| 2026-11-30 | The planetoid stays in orbit over the planet's face, eating the planet below; free flight through space starts with the gas giant |
| 2026-11-30 | The moon keeps orbiting through the planetoid stage, swinging round behind the planet, so eating it is the payoff of watching it go round |
| 2026-12-01 | The planetoid rolls the planet under itself instead of flying over it, sucking up cities, volcanoes, hurricanes, satellites, landmasses and pieces of ice; the planet's end is a break-up (cracks, magma pouring into you, a burst, the pieces drawn in), not a swallow |
| 2026-12-01 | Volcanoes and hurricanes are painted into the planet (its map, and a cloud layer it shades) rather than drawn over it; the ice caps are ripped up wherever the planetoid rolls; the gas giant you become is chaotic and menacing (shearing dark bands, storms, a baleful eye, lightning), and burns after the Sun |
| 2026-12-01 | The rest of the run, decided: the star is dropped as a form; after the Sun the gas giant swells into a red giant across the orbits (engulfing what's left) and collapses in a supernova into a stellar black hole. Two black hole stages follow (stellar, then galactic to a quasar), with pulsars as lighthouse walls and rival black holes (a binary dance, or a merger with gravitational waves). The last stage has no steering: the black hole at the centre of the screen draws in the cosmic web faster and faster to a crescendo that implodes to a point of light |
| 2026-12-01 | The whole loop is built: the red giant and its supernova, the two black holes in a galaxy realm, the end in a web realm, and the beach a new world opens on. The game still opens moored by the pier the first time; New Game+ comes later |
| 2026-12-01 | The ending: zoom into the point of light, white, fade to a beach with soft waves for about a minute, then a boat drifts up and a new run begins. The cosmic web is drawn in the sea's colours so the loop lands |
| 2026-12-01 | Working title: The Biggest of Boats (was Pixel Sea). Each run opens on a title card that fades as you sail off (after the end, once the beach is done) |
| 2026-12-01 | Playtest round, the whole run. **Everywhere:** a pause (P, Esc, a two-finger tap, or leaving the tab); a combo (pickups in quick succession worth up to twice as much, continuous eating excluded); rare jackpots, something golden in every realm worth an eighth of a stage, pointed to from the screen's edge; pointer steering aimed from the player, not the screen's middle (it made the fast sky ship lurch start-stop). **Tug:** kayak flotillas; tows a raft of salvage. **Small ship, carrier, sky ship:** containers, parked jets, a heap on deck (and it climbs). **Sky ship:** spiral storms redrawn (feathery bands, soft edges, a clear eye for hurricanes); a tornado throws up spray over the sea (it was a brown bar); islands are eaten under the ship you see as well as its shadow; a green chevron points to land when you're out at sea; the archipelago runs in chains on shallow banks (lone round islands on a grid looked like polka dots from up there). **Floating island:** a little richer, and its pull reaches further once the planet curves (3 to 5 minutes by bot, was 6). **Planetoid:** no asteroids and only three satellites; the camera keeps the planet filling the view; whatever rolls under you is eaten, leaving a dark track; at 85% the moon is dragged down onto the planet and its impact starts the break-up, which you can roll through (4 to 5.5 minutes by bot, was 2 to 2.5; from about 70% it used to leave you stuck over a small planet). **Gas giant:** seen in 3D from a chase camera, steered like a ship, worth more and quicker (2.5 to 3 minutes by bot, was 5.5 to 9). **Red giant:** a slower swell that engulfing things speeds up, and a longer collapse (about 3 minutes, was under 2). **Black holes:** the stellar one starts as only bent light and a shadow and grows an Interstellar-style disk; both drive themselves on rainbow jets, twice as quick, the view scaling out with speed; stars with spikes, eaten stars torn into streams; the quasar's slowness fixed (a sprite per nebula overran the cache every frame, and the lensing is now worked out per 2x2 block away from the hole). **The end:** quicker to start, violet, and you can move: frame dragging, rips in spacetime, galaxies to catch that bring the crescendo sooner |
| 2026-12-05 | Survivor-like mash-up: growth is XP, three level-ups per form, pick one of three skills, time stops while choosing; skills last the whole run |
| 2026-12-05 | Level-ups meet the playtest round: Feeding Frenzy becomes an upgrade to the combo (a longer window and a higher cap) instead of a second streak; a skill is only offered in forms where it works (space keeps only a few); level-ups wait out set pieces and the end has none; the picker holds the world as a still frame, like the pause |
| 2026-12-06 | Suction is a real magnet: playtesting found it did nothing you could see (level 1 added 0.07 lengths of reach). Pickups now come from 0.1 × (1 + level) lengths further off and fly in with a trail; the land swath keeps the old, smaller boost so the sky ship isn't thrown off |
| 2026-12-06 | Arriving as the planetoid felt like hitting a wall: it rolled the planet at 0.085 to 0.14 rad/s (a turn in 45 to 75 s), about a sixth of the floating island's speed on screen, from a dead stop. Now it rolls at 0.25 to 0.31 rad/s, and arrives still going the way and as fast as the island was, easing to its own pace over 4 s. Rolling faster strips the planet faster: the stage to the moon is now about 2 to 2.5 minutes by bot (was 4 to 5.5). Decided: keep it short rather than win the time back with a narrower eaten track |
| 2026-12-06 | You can roll into the night side: the sun used to sit still in the view while the planet rolled under it, so you were always in daylight. Now the sun turns with the roll (only the planet's own slow spin moves day and night across it), and the moon and the planetoid are lit from the same sun, the planetoid with a rim of light when the sun is behind the planet |
| 2026-12-06 | Powerups (level-ups and skills) are behind a toggle, off by default (`?powerups=1`, or `K` in dev mode): they came too early, before the core of the game is done |
| 2026-12-06 | Stages 1 to 6 stay as they are; there's a mood shift into 3D after them. The planetoid (7) ends by crushing into an iron ball that drops into the planet; 8 is that wrecking ball tunnelling through the planet volumetrically, speed a slingshot in 6DOF; 9 is the same in the star system, growing faster and faster until it punches into an impossibly huge Sun and collapses into a black hole; 10 is the black hole eating the spiral arms of a 3D galaxy, seen way zoomed out with the sense of speed kept (streaks, the arms sweeping by). The gas giant, red giant and the two flat black holes are retired; the cosmic web ending stays after 10 |
| 2026-12-07 | The 3D forms ride on rails: the wrecking ball punches through the world, wheels round in orbit, hits apogee and slams back in, over and over, sucking up and shredding the world. Free flight (turn, roll, boost) gave way to speeding up and slowing down along the orbit (`W`/`S`, or the pointer above or below you), with apogee the place to use it, and aiming the next slam to either side (`A`/`D`); a dotted line and a ring show where you'll hit. The star system became a ladder of worlds, each orbited and taken in turn; the galaxy an orbit round the core that drags you in once it opens |
| 2026-12-07 | The end in 3D: going back to a flat picture after the 3D galaxy made no sense. It's now the whole observable universe as a 3D cosmic web (voids, sheets, filaments, superclusters, quasars, pulsars, the first light at the edge), and you ride an orbit round its middle on the same rails as the galaxy, vacuuming up filaments and superclusters and skimming the walls of voids. You're a warp in spacetime that grows a terrifying accretion disk; the camera pulls back to a slowly turning view of the whole universe. It still ends after 150 s at most, imploding to the point of light. The stage now runs from 800 million light-years to 36 billion, counted in doublings like the galaxy |
| 2026-12-07 | The camera keeps time with the orbit: high over you at apogee, behind you as you fall, sliding into your own view just before each slam (down the tunnel you dig, out the far side), and pulling back out as you climb and slow. Debris everywhere: craters throw up cones of rock and ground that rain back down, rock breaks loose and streams past you in the tunnel, chunks burst out after you, and each slam flings debris into orbit, a cloud that thickens round the world as you shred it. From in the ball, every pixel is rock, so the world is ray-marched at half resolution there, leaping down carved-out space |
| 2026-12-07 | The star system felt weird: you were flung from world to world in empty space with the Sun as a backdrop. Reworked, combining three ideas. The worlds go round the Sun on their own orbits, close in, and you're a comet (two tails, a broad dusty one and a straight blue ion one, longer and brighter near the Sun). To get to the next world you're slung round the Sun along a way laid out ahead: down at it, skimming its surface fast, swung round and out, then hooking onto the world from outside so it's often a black disc against the Sun, growing from a dot to a wall as the gap closes by the same share each second. Speeding up runs the dash faster and the slam harder; aiming moves where you hit. Each world is a little stage 8 that takes slams its own way: the ice moon cracks, spouts geysers and freezes a ring round itself; the lava world fountains magma; the ocean world throws up a crown splash, steam and a tidal wave; the giants flash lightning and scar dark. A world breaks up after three slams from the usual height, and slams from higher up count for more (up to two), so speeding up, which flings you higher and brings you round less often, doesn't slow the stage down: about 19 s a world either way, 2 minutes to the black hole with no input. The Sun opens once the worlds are gone (or at 97% grown), not at 86%, so you meet all six |
| 2026-12-07 | Stage 9 redone again, on a new idea: when the earth dies, the view zooms out to the edge of the star system and stays there, with the galaxy's arms faint and vast behind it, and you're a tiny comet zipping round on rails, using gravity assists to punch holes through big and small worlds, gaining speed and size until the Sun is the target. The rails are laid out ahead and tied to the moving worlds, so you always meet a world where you meant to; the next world is picked for its worth against the time to get there, and worlds just punched are passed over for a while (the first try circled the ice dwarf for 30 s). Headed out past everything, the comet turns back like a comet at the far end of its orbit. The zoom out is a lens zoom from the fixed place (a dolly back swept past the Sun). The small worlds were made about 1.4 times bigger so the punches read. About 1.5 minutes with no input, about a minute holding `W` |
| 2026-12-08 | The progress bar is three pixels tall (four on a hot streak) and alive: food pours in at its front, sparks fly off its pulsing tip, light flows and glints along it, and evolving bursts it white. Jackpots and the 2D forms' guide arrows (the jackpot chevron, the sky ship's landfall chevron) are deprecated, off by default (`?jackpots=1`, `?guides=1`); the cargo drones still head for the nearest coast. The galaxy has no aiming any more (it didn't make sense while sweeping up the disk): only speeding up and slowing down |
| 2026-12-08 | The Witnesses and the Archive: everything you eat was a real civilisation (seeded cultures, and a rumour of you that spreads as you go) and talks as you eat it, from a few lines on the water to a Twitch-like torrent of whole cities and civilisations. The run no longer loops straight to the beach: it ends in the Archive, ten broken Greco-Roman halls at ten scales where you walk among everything you ate, in silence, under a dark pyramid with a crackling singularity at its top that you can never reach. Leaving, you climb it, enter the singularity, a new seed spins, and the next run begins |
| 2026-12-08 | The Archive, settled. You're a vague, androgynous figure in black, seen from behind, glitching, torn by your deeds (worse before what you destroyed). Older runs persist, but only as hints, never explained: earlier names scratched out over the doorways, older inscriptions under this run's, empty plinths, another figure glimpsed and gone, worn steps and figures climbing ahead, witnesses who remember, and a chronicle in local storage (pre-filled on a first run, so it was never your first). The beach is gone: after the climb the next run starts as the first did, under a new name for the game that speaks to what you did (THE HUNGRIEST OF BOATS, THE LAST OF KESSA, THE UNMAKING OF EVERYTHING), built from the last run's record and darker as the runs go by |
| 2026-12-08 | The Witnesses built, raft to floating island: the record of what you eat (`ate()` at every eating site, kept in local storage), seeded cultures and the rumour, and the chat (flyaways, rising lines, the column, roll-ups, bottle notes). Space waits for the Archive |
