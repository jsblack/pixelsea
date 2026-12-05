# Pixel Sea gameplan

Status: draft, updated 2026-12-05. Forms 1–4 (raft to aircraft carrier) are built and live. Milestone 1 (continents with sprawling port cities and mountain ranges) is built and live. Milestone 2 is under way: the sky ship (form 5) is built. Survivor-style level-ups and skills are built (see Level-ups and skills).

## Vision

One continuous zoom-out, from a 3 m raft of barrels and boards to something that hoovers up galaxies. You always play the same loop: eat what fits, grow, evolve, and watch the world get smaller beneath you. The pixels stay the same size the whole way and there is no UI.

Most of a run is spent at scales a person can still picture: islands, coastlines, sprawling cities, mountain ranges, the curve of the earth. After that the game speeds up, rushing through orbit, the star system and the galaxy to a short, wild finale. **Target: 60 minutes per run.**

## Core rules (already built)

- **Eating:** you can absorb what your current form is allowed to eat, up to about 1.15× your own length. Anything else bumps you away. Nothing damages you.
- **Growth:** you grow by the area of what you eat. Evolving into the next form is the big moment.
- **Zoom:** the camera zooms out in gentle ~12% steps as you grow, so each form keeps a similar size on screen.
- **Fade-out:** anything under about 8% of your size fades away, and below 4% it's gone and can't be collected. This is also what keeps every scale fast to draw.
- **Speed:** measured in body lengths per second, and it rises with every form, so the game keeps getting faster.
- **Teasers:** every form can see things it can't reach or eat yet: the next form's food, or a wall it can't cross.
- **Level-ups (survivor mash-up):** growth is XP. Each form levels up at 25%, 50% and 75% of its growth; time stops and you pick one of three skills. Skills stack to level 5 and carry through every evolution.

## Level-ups and skills (built 2026-12-05)

Katamari meets a survivor game: eating is the XP, and level-ups hand out skills that change how you eat. Every form gets three level-ups, so a full run is about 15 picks from 8 skills of 5 levels each: no run maxes everything, and builds differ.

- **Stat skills:** Appetite (growth), Suction (eat reach), Full Steam (speed and turning), Big Gulp (bigger things fit), Lucky Catch (chance of double growth), Feeding Frenzy (streak bonus for eating in quick succession).
- **Weapons that eat on their own:** Gull Escort (gulls orbit you and snatch food) and Foghorn (a periodic ring that swallows everything edible around you, carving a rippled crater on land).
- Every skill is measured in your own length, so it works the same from the raft to the sky ship. The escort and foghorn reuse the hull's eating rules exactly (they are extra "mouths"), so they never eat anything your form couldn't.
- **Pacing:** skills speed growth up, so stage times now depend on the build. For example, Suction at level 5 roughly doubles the swath of land the sky ship eats, and Appetite at level 5 adds 60% to everything. The stage targets above still describe a run with few growth picks; retune `STAGES` once we know how much skills should compress a run.
- **Next ideas:** form-themed variants of the weapons (drones instead of gulls aloft), rerolls or a skip, skills that evolve when two are maxed together, and saving the build with the rest of the run.

## Pacing: a 60-minute run

| Realm | Forms | Time | By the end of the realm |
|---|---|---|---|
| 1. The Archipelago | Raft, tug, small ship, aircraft carrier | 18 min | 18 min |
| 2. The Mainland | Sky ship, sky fortress, floating land mass, floating continent | 24 min | 42 min |
| 3. The Planet | Planetoid, ringed world | 9 min | 51 min |
| 4. The Star System | Gas giant, star | 5 min | 56 min |
| 5. The Galaxy | Black hole, quasar | 3 min | 59 min |
| 6. The Cosmic Web | Galaxy hoover | 1 min | 60 min |

Forms get shorter as the scales become cosmic, which is the "gradually speeds up" feel.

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
| 6 | Sky fortress | 1–4 km | Downtowns and skyscrapers, stadiums, airports, bridges, dams, lakes, hills, clouds and storms | Mountains still block it. Snow peaks tower overhead. | 6 min |
| 7 | Floating land mass | 4–25 km | Mountains, volcanoes, glaciers, whole cities, river systems | **The curve of the earth starts to show** at the edges of the screen | 6 min |
| 8 | Floating continent | 25–150 km | Mountain ranges, whole regions, inland seas, hurricanes, archipelagos | The curve is obvious and the atmosphere glows at the horizon. The moon rises, out of reach. | 6 min |

### Realm 3: The Planet

| # | Form | Size | Eats | Can't yet / wall | Time |
|---|---|---|---|---|---|
| 9 | Planetoid | 150–1,000 km | Lifts into orbit. Eats continents, polar ice caps, space stations, asteroids, then the moon | The whole planet | 5 min |
| 10 | Ringed world | 1,000–8,000 km | **Your home planet**, still missing every island you ate | A gas giant | 4 min |

### Realm 4: The Star System

| # | Form | Size | Eats | Can't yet / wall | Time |
|---|---|---|---|---|---|
| 11 | Gas giant | 8,000–150,000 km | Rocky planets, the asteroid belt, other gas giants | The sun | 2.5 min |
| 12 | Star (it ignites) | 0.15–2 million km | The sun, comets, a companion star | Other stars | 2.5 min |

### Realm 5: The Galaxy

| # | Form | Size | Eats | Can't yet / wall | Time |
|---|---|---|---|---|---|
| 13 | Black hole | Reach grows to light-years | Stars, nebulae, star clusters | The galactic core | 1.5 min |
| 14 | Quasar | 1–100 thousand light-years | The core, dwarf galaxies | The neighbouring galaxy | 1.5 min |

### Realm 6: The Cosmic Web

| # | Form | Size | Eats | Time |
|---|---|---|---|---|
| 15 | Galaxy hoover | 0.1–100 million light-years | Galaxies streaming along the filaments of the cosmic web, ending with the last one | 1 min |

Each realm ends on a crescendo where you eat its biggest thing: the largest continent, your home planet, the sun, the galactic core, and finally the last galaxy.

## Walls: why things seem impassable

The "can't yet" moments are as important as the eating:

- **The coast (carrier):** continents and their cities are solid land, so a ship can only follow the shoreline. The way past is to lift off.
- **Mountains (sky ship, sky fortress):** each sky form flies in a height band, and peaks taller than the band block it. Ranges split continents into basins, so you hunt for passes and valleys until the floating land mass can eat mountains outright.
- **The horizon (late Mainland):** the view curves and the edges fall away, showing there's a whole world below. That leads into orbit.
- **Overhead teasers:** planes and balloons for the carrier, the moon for the floating continent, the sun for the gas giant.

## Feedback without UI

The one-pixel bar stays for now, now with ticks for the level-ups. The skill picker and the little row of skill icons are the deliberate exception to "no UI": they are drawn in the same pixels as the world, with a 3×5 bitmap font. Each form should eventually show progress in the world itself:

| Form | Progress cue |
|---|---|
| Raft | Salvage is lashed on visibly and it sits lower; at full it creaks and splits into the tug |
| Tug | A tow-line drags a growing heap of junk |
| Small ship | A **load line** painted on the hull sinks under the water |
| Carrier | The deck fills with captured planes and palm trees |
| Sky forms | You fly higher as you grow; eaten city blocks pile into the hull |
| Floating land mass / continent | Eaten towns and mountains visibly rebuild on your own surface |
| Space forms | A debris ring thickens, then collapses into your next form |
| Black hole and beyond | The glowing disk of matter around you brightens and widens |

## The world

**A wrapped storybook planet** (decided 2026-11-29). The sea wraps around so that the planet you later see from orbit, and eat, is the same world you sailed on.

- **Shape:** the map is a rectangle wrapped onto a globe. East–west wraps around; north and south end at polar ice, which becomes something to eat later. The circumference is about 6,000 km, much smaller than Earth, so the curve shows sooner and the whole planet fits in the orbit stage.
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
- **Gravity as reach:** the pull-in radius grows with each form. By the black hole, everything nearby spirals into you.
- **Performance:** the fade-out rule caps how many things are ever on screen. On top of that, each realm gets its own simplified versions of distant objects, and generation runs in the background on a time budget. The target is 60 fps on phones.
- **Save and continue:** a 60-minute run needs it. Save your form, size, position and what's been eaten to the browser's local storage.
- **Audio** (later): creaks, gulps, a horn at each evolution, wind once you're airborne, and a cosmic hum in space.
- **Controls stay the same:** W/S throttle, A/D turn, with more drift in space.

## Ending (undecided)

1. **Big Crunch to Big Bang** (recommended): everything you ate collapses to a point and explodes into a new universe. The camera zooms all the way back in, Powers-of-Ten style, to a single plank on a new sea, and the next run begins.
2. **Straight loop:** fade to white, then a fresh raft on a new seed.
3. **Credits** drifting over the cosmic web.

## Milestones

Each milestone is playable and deployed before the next begins.

1. **Continents** ✅ continent layer, sprawling port cities and mountain ranges. The carrier reaches the coast and can't go further.
   - Continents cover about a third of the map in landmasses roughly 50–150 km across, with beaches, a continental shelf, hills, and mountain ranges on about a sixth of the land.
   - Metros (4–10 km across) and towns share one street grid. Zoning by density: downtown towers, midtown, suburbs, industry, parks and plazas, then farms, forests and meadows with country roads. Port cities have piers, moored boats and buoys.
   - Buildings and trees are painted straight into the terrain. Nothing overhangs the water, so boats still sort correctly. Eating city blocks arrives with the sky ship.
   - Dev: in dev mode (`Shift`+`D`), the panel shows the distance to the nearest coast and `Shift`+`C` jumps to the nearest port city.
2. **Sky ship and sky fortress:** flight, altitude bands, hoovering cities, mountain walls, first in-world progress cues.
   - Sky ship ✅ (2026-11-30): a full-size carrier lifts off on four ducted rotors. It flies at about a third of its length up, with its shadow on the ground.
   - It hoovers every continent cell (one block and its streets) that passes under its hull, leaving bare earth. Mass per cell depends on what was there: midtown is worth most and meadow least, and islands, airliners and balloons are also food.
   - Rock and snow above the flight band are walls. So are downtown blocks, until the sky fortress can eat them.
   - Zoomed far out, cities are drawn per pixel from their zoning and islands lose their buildings, so views several km across stay fast.
   - Suction (2026-11-30, after playtesting): wider reach. Ripped-up ground throws earth, trees, roofs and walls spiralling up into the ship, with dust bursts. A second pass removed the feeding shake, centred the vortex on the ship and thinned it out. Over the sea it drinks the water (a swirl of spray and rings drawn in on the surface, plus a little growth), and every island under or near the hull is eaten.
   - Skylines (2026-11-30, after playtesting): downtowns looked flat zoomed out, so each metro now has a colossal tiered megastructure (1–2 km) and a ring of supertall towers. They're live sprites that hide the ship when it's behind them, and they're the sky fortress's eventual main course.
   - Second playtest round (2026-11-30): torn-up ground is carved into a V-shaped trench with chevron gouges along the ship's track; the arcologies come from a grammar (podium; monolith, twins threaded by a hoop, or a triad in a halo; box or cylinder shafts with hanging gardens, garden terraces or helix gardens; rings; crowns); the sky fills with cargo drones and airships (food), thunderstorms and supercells with tornadoes (too big: the sky fortress's), and from 30% grown the sky ship eats small clouds.
   - Still to do: cars and trains, then the sky fortress, then the in-world progress cues.
3. **Floating land mass and floating continent:** eating mountains, the curve of the earth, hurricanes.
4. **Orbit:** realm handoff, the globe drawn from the real world, the moon, eating the home planet.
5. **Star system:** gas giant, ignition, eating the sun.
6. **Galaxy:** black hole pull, stars, nebulae, the core.
7. **Cosmic web and the ending.**
8. **Polish:** save and continue, audio, phone performance, tuning each form to its time budget.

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
| 2026-12-05 | Survivor-like mash-up: growth is XP, three level-ups per form, pick one of three skills, time stops while choosing; skills last the whole run |
| Open | Ending |
