# Pixel Sea

An endless, procedurally generated pixel-art ocean dotted with island towns, with whole continents and sprawling port cities further out.
You start on a barely-floating raft of barrels and boards and grow by absorbing things, Katamari-style: a tug, a ship, an aircraft carrier, a sky ship, a floating island tearing whole cities and mountain ranges out of the continents while the planet curves away beneath you, a planetoid in orbit that tears the continents off the planet, pulls in the moon and finally swallows the planet itself, and then a gas giant that eats its way through the star system and finally the Sun. There is no UI apart from a one-pixel progress line.

## Play

Open `index.html` in a browser. No build step or server is needed, but any static server works too:

```bash
python3 -m http.server 8000
```

| Input | Action |
| --- | --- |
| `W` / up arrow | Accelerate |
| `S` / down arrow | Slow down (keep holding once stopped to back up gently) |
| `A` `D` / left and right arrows | Turn left and right |
| Hold mouse / touch | Steer toward the pointer |

In space there's no rudder: push the way you want to go. `W` `A` `S` `D` or the arrows push up, left, down and right on screen (diagonals too), and holding the pointer pushes toward it. As the planetoid you stay put over the planet and roll the planet under you that way, over the poles and all; the gas giant flies free. Let go and you drift to a stop.

Every page load rolls a new world. Add `?seed=1234` to the URL to revisit a specific one.

**Dev tools.** `Shift`+`D` toggles dev mode (`D` alone steers). The other dev keys only work while dev mode is on, and turning it off also hides the hitboxes.

| Key | Does |
| --- | --- |
| `Shift`+`D` | Dev mode on/off. Shows the stats panel: the build (its number, date and what it added, so you can tell whether a refresh picked up the latest), current stage, % to the next evolution, run time and time in this stage, frame rate, and the distance and direction to the nearest continent coast (in orbit: the continents and ice caps left, and the moon and planet; in the star system: the planets, moons, belt rocks and comets left, and the Sun) |
| `H` | Hitboxes: your hull (green), eat reach (faint green), collision probes (yellow); things you can eat now in cyan, things you can't (or that block you) in red, piers in orange. For the floating island, whole cities and massifs are circled at their size |
| `Shift`+`C` | Jump to the water off the nearest port city on a continent |
| `]` | Step up, for testing evolutions and set pieces. Presses alternate: in the first half of a form, grow it to 99% (eat a little to evolve, or watch its set piece begin: the moon at the floating island's full size, the moon and planet for the planetoid, the Sun for the gas giant); in the second half, evolve into the next form at 0%. On the last form, the second press grows it to full size |
| `[` | Back down to the previous form at its starting size |

## Grow

Sail into things to absorb them and grow. Grow enough and you evolve into a bigger boat that can take bigger things. You can absorb anything your current form is allowed to eat, as long as it's no more than about 1.15 times your length; anything else just bumps you away. Nothing damages you.

| Form | Starts at | Eats | Evolves at |
| --- | --- | --- | --- |
| Raft | 2.3 units | Derelict ship parts drifting at sea (planks, barrels, crates, life rings, broken spars, ship's wheels, oars, message bottles) and small fish in schools. Tuna and sharks are too big and bump you away. | 4.6 |
| Tug | 8 | Everything above, plus tuna, sharks, sea and beach rocks, short piers, rafts and canoes | 20 |
| Small ship | 24 | Everything above, plus sailboats, motorboats, moored boats, the red/green channel buoys, and docks (piers with a T-head) | 45 |
| Aircraft carrier | 55 | Everything above, plus whole small islands (bigger ones as you grow) and gulls, which it's now tall enough to hit. Airliners and hot-air balloons fly overhead, out of reach. Continents are solid: it can only sail along their coasts, though their piers, moored boats and buoys are fair game. | 160 |
| Sky ship | 200 | The carrier lifts off on four ducted rotors and flies over land and sea, its shadow on the ground below. Its suction rips up everything on continent land beneath and around it (suburbs, midtown, industry, parks, farms, forests and meadows): roofs, trees and earth spiral up into it amid bursts of dust, leaving a carved trench of bare earth behind, cut with big V-shaped gouges pointing the way it flew. Over the sea it drinks the water in a swirl of spray, and any island under it goes up whole. It also eats the airliners, balloons, huge cargo drones and cargo airships that fly at its height, and from 30% grown, small clouds. Thunderstorms and rotating supercells (with tornadoes) tower over it, too big to eat yet. Mountain ranges and downtowns stop it: downtowns are still too big to eat. | 700 |
| Floating island | 1,200 | The sky ship tears a hillside out of the ground and flies off on it: a floating island with a lake, waterfalls pouring off its rim and a tall crag of layered rock hanging beneath, its shadow far below. It flies over everything. Lowland under it (countryside, suburbs, midtown, industry, beaches) is gouged into a wide trench of bare earth. Touch a town or metro and the whole city goes at once, skyline and all, leaving a city-shaped crater. Mountain ranges are split into massifs about 3.6 km across, and touching one tears it out whole, crags and snow included. It can swallow cities and massifs up to about three times its own length, so the ones too big (their downtowns and crags are walls) only get in the way for its first minute or so. Anything it cuts that joins the sea floods: the water runs in along the trench, turning trenches into channels and craters into bays, so it can knife whole pieces off a continent. Thunderstorms and supercells now come sized to it, and the smaller ones are food. Hurricanes wheel past overhead, far too big. What it eats rebuilds on its top: little towns, glass towers and snowy peaks. From about halfway grown the planet starts to curve away at the edges of the screen, and near full size the continents' shapes are plain and the corners of the screen dip below the horizon into space, where the moon peeks out from behind the planet. At full size the moon comes around: it swings in and sweeps across the whole view, blotting it out for a moment. | 18,000, as the moon passes |
| Planetoid | 25 km | Hidden behind the passing moon, the island collapses into a little rocky world in orbit, hanging over the very spot it was flying above. You don't fly about: you roll the planet. Push a direction and the planet turns that way beneath you (it turns slowly on its own too), so you can roam the whole world, up over the poles and down, rolling along over it. The planet is the world you flew over: its continents, cities, ice caps, and every trench, crater and flooded channel you cut. Whatever fits (up to about 1.15 times your size) is sucked up as it passes under you: every city whole, its lights going out; volcanoes in the mountains, painted into the planet itself (ridged cones, lava glowing in their craters and down a flank, ash plumes drifting off), leaving glowing craters; hurricanes wheeling over the seas in the planet's own cloud layer (lit like the ground, grey on the night side, with lightning flickering in them); satellites on their own orbits, passing over the planet and behind it; whole islands and continents, which tear off and fly in, islets first and the great continents last. The ice caps are ripped up wherever you roll over them, whatever your size, leaving dark polar sea behind (and pieces that fit come away whole). Asteroids fall in toward you as snacks (more when nothing on the planet fits yet); the big ones glance off. The moon carries on from its pass, orbiting on a tilt: about every 75 seconds it swings across in front of the planet (and over you, hiding you for a moment) and round behind it. At 90 km your gravity takes hold: it whips round faster, its orbit tightening, swings round behind the planet and comes out at you, spiralling in. At 90% grown the planet starts to break up: it swings out from under you, cracks open across its face with magma glowing through, its land scorched and turning faster, and its magma streams up into you. Then it bursts, in a flash and a shockwave, and its pieces fly apart and are drawn back into you, worn away as they come. A ring of debris round you thickens as you grow. | 240 km, as the planet's pieces come in |
| Gas giant | 300 km | The planetoid's debris ring collapses into it and it flares into a small gas giant, out on the home planet's old orbit: no calm banded world but a churning, menacing one, its dark rust, wine and bruise-purple bands shearing past each other, storms wheeling in them (the biggest a baleful glowing eye), lightning forking across its night side. The Sun fills the sky up-sun of it, a churning disc of granules and sunspots with a corona glowing across space; its heat throws you back. Around it, on their orbits: small rocky planets (some with moons), a dwarf planet, an asteroid belt of a thousand-odd rocks, comets diving in toward the Sun with their tails streaming away from it, and four giants, banded and ringed, with big moons of their own. Everything is lit from the Sun. Eat rocks drifting past (sized to you: small ones are drawn in by your gravity, big ones knock you aside), belt rocks, comets, and planets and moons once they fit; a world goes with its moons. Anything too big (the giants for most of the stage) knocks you aside until you fit it. A ring round you thickens as you grow. At 8,500 km it takes the Sun: the camera pulls back, the Sun is drawn in, stretched toward you and drains into you in a storm of plasma, a white flash, and the gas giant ignites: the same churn, now in fire, its storms dark as sunspots and plasma arcing where the lightning was, in a breathing halo, the light of the system now coming from you. | 9,000 km, as the Sun goes (next form not built yet) |

For scale, a house is about 7 units wide (a unit is about 1.4 m), so the floating island grows from about 1.7 km to 25 km. In orbit sizes are in km: the planet is 134 km in radius (a storybook world about 840 km round), the moon 36 km. The star system is storybook-scale too: the Sun is 6,000 km in radius, the home planet's orbit 9,000 km out, and the biggest giant 1,500 km in radius. The one-pixel gold line along the bottom of the screen shows how far you are toward evolving, measured by length, and flashes white when you eat something. Eaten things stay gone for the rest of the session, islands included.

* **Tiny things fade away.** Anything smaller than about 8% of your length starts to fade, and below 4% it's gone and no longer collectable. Parts and minnows vanish during the tug stage, buoys during the ship stage, canoes and rocks once the carrier gets big, and clouds, drones and airliners during the floating island's stage, then the skyline towers and the smallest towns and massifs. The islands of the archipelago go sooner: they thin out, smallest first, as soon as the floating island arrives, and are gone a few kilometres into its growth.
* **The camera zooms out as you grow,** in gentle ~12% steps, so each form stays about the same size on screen. Evolving is the big moment. In the small-ship stage the camera holds still while the ship grows on screen.
* **Speed is measured in boat lengths,** so every form gets faster than the last.
* **Starting later:** add `?boat=tug`, `?boat=ship`, `?boat=carrier`, `?boat=sky`, `?boat=isle` (the floating island), `?boat=planetoid` or `?boat=giant` (the gas giant) to the URL to begin at that form. Starting as the planetoid builds the planet from the world around the start (it takes about a second).
* **Tuning:** stage sizes and what each form eats live in `js/growth.js` (`STAGES`, `EAT_STAGE`). Hull handling per form is in `HULLS` in `js/entities.js`. What the floating island's food is worth is `RHO` in `js/isle.js` (tuned so an island that keeps finding land fills up in about 6 minutes). What the planet is worth to the planetoid is `G_WORTH` in `js/globe.js` (all its land, and all its ice, whatever the world) and `FEAT_K` in `js/surface.js`. What the gas giant's food is worth is `SYS_K` in `js/system.js` (tuned for about 7 minutes).

The roadmap, from the raft to hoovering up galaxies, is in [`docs/GAMEPLAN.md`](docs/GAMEPLAN.md).

## Zoom

Everything is rasterised at the current zoom, never scaled up, so pixels stay the same size. Zoomed in on the raft, the art gains detail: roof tiles, framed windows, cobbled streets, plank piers, clumped foliage, palm leaflets, crane trusses, barrel hoops.

Zoomed far out, detail gives way to texture. Below zoom 0.3, cities are drawn straight from their zoning (little roofs, lawns, glass towers, quiet field patchwork, forest canopy), and below 0.25 islands are bare terrain. This keeps the sky ship's view, several kilometres across, fast to draw. Below 0.02 the open ocean is drawn from a broad, smooth depth field (its basins would be smaller than a pixel). From the floating island's zooms (below 0.065), islands under 4.5 pixels are left out of the terrain, so the archipelago thins out and is gone below about 0.028. Together these keep the floating island's view, a couple of hundred kilometres across, fast to draw.

**The curve of the planet.** Once the floating island is big enough, the frame is drawn flat into a larger canvas and warped onto a sphere, pixel for pixel: the edges are squeezed toward the horizon and fade into a blue haze, and past the limb there's a thin glow and black space.

## What's in the water

* **Infinite sea.** The world is split into 320-unit cells, each holding up to one main island plus a few islets. Terrain is a deterministic noise field, so sailing back always shows the same place.
* **Continents.** About a third of the map is continent, in landmasses roughly 50–150 km across. You start in an ocean basin; the nearest coasts are usually 20–35 km away, so a carrier reaches one within a minute or two of sailing straight. Coasts have beaches, a shallow continental shelf and bays and headlands at every scale. Inland there are rolling hills and long mountain ranges (about a sixth of the land) with snowy peaks.
* **Skylines.** Every metro's downtown is crowned by a colossal arcology, 1–2 km tall, ringed by a dozen absurdly tall towers. The arcologies come from a small grammar, so each metro's differs: a terraced podium with glass domes; then a monolith, twin shafts threaded by a giant hoop with sky bridges, or a triad wrapped in a halo. Shafts are glass boxes or cylinders with hanging gardens, garden terraces or a helix of gardens winding up them, bold rings, and a crown (spire, garden glass spire, dome, halo, needles or hoop). They hide the sky ship when it flies behind them (a ghost of it shows through), and blink their aircraft lights.
* **Sprawling cities.** Metros 4–10 km across and smaller towns sit on one continuous street grid with avenues every eighth street. Density decides each block: glass and stone skyscrapers downtown, apartments, terraces and shops in midtown, houses with lawns in the suburbs, warehouses, storage tanks, smokestacks and container yards in industrial districts, plus parks and fountain plazas. Outside town come patchwork farms with hedgerows and barns, forests (pines in the hills) and meadows, linked by country roads. Port cities line their shores with piers, moored boats and channel buoys.
* **Nautical chart styling.** Depth bands have thin contour lines, and mountains get topographic contour lines and hillshading.
* **Towns.** Street grids, plazas with clock towers, fountains and market stalls, gabled houses, flat-roofed apartments with rooftop gear, harbours with piers, cranes, shipping containers, moored boats and channel buoys. Outside town there are lighthouses, windmills, crop fields, palms, pines and rocks.
* **Life.** Surf rolls into every beach, water glints, chimney and funnel smoke drifts, windmill sails turn, lighthouses blink, sailboats, motorboats, canoes and rafts wander, seagulls circle and clouds drift over with their shadows.

## Code layout

| File | Role |
| --- | --- |
| `js/version.js` | This build's number, date and label, shown in the dev panel and logged to the browser console. Stamped by `tools/stamp-build.sh "what it adds"` just before each commit (the number is the commit count) |
| `js/util.js` | Hashing, noise, RNG, colours, palette and the `Painter`, which rasterises world-unit shapes at any zoom |
| `js/continents.js` | The continent layer: base shape, coastline detail, continental shelf, hills and mountain ranges |
| `js/world.js` | Island cells, the height/depth field (islands plus continents), zoom-aware 128px terrain chunks with baked surf frames, ground decals and stamped city buildings |
| `js/art.js` | Painters for buildings (including skyscrapers, warehouses, tanks and smokestacks), landmarks, harbour gear, trees, rocks, sea rocks |
| `js/sprites.js` | Boats (raft, tug, small ship, aircraft carrier, sailboats, motorboats and canoes as layered 3D hulls at 32 headings), buoys, smoke puffs, gulls, clouds, windmill sails |
| `js/islands.js` | Per-island layout: city grid, buildings, harbour, fields, trees, plus roads, piers and fields as decals |
| `js/cities.js` | Continent cities: metros and towns, block zoning, buildings, parks, farms, forests and ports, generated per 256-unit tile. Terrain chunks paint their ground per pixel and stamp the buildings and trees straight into the pixels |
| `js/entities.js` | Hull handling, physics and collision, NPC craft (sailboats, motorboats, canoes, rafts), wake and smoke particles, gulls |
| `js/skyline.js` | Downtown megastructures and supertall towers, one skyline per metro, drawn as live sprites |
| `js/growth.js` | Stages and eating rules, the fade-away rule, derelict ship parts, capturing (including whole islands and the sky ship hoovering continent land), growth, evolution, the progress line |
| `js/weather.js` | At the sky ship's height: cargo drones and airships, thunderstorms with rain and lightning, supercells with tornadoes, and edible clouds; for the floating island, storms sized to it and hurricanes |
| `js/suction.js` | The sky ship's suction: debris and spray spiralling up into it (kept relative to the ship so the vortex stays centred), dust bursts, rings on the water |
| `js/isle.js` | The floating island: its sprite (rock slabs, lake, waterfalls, and what it has eaten rebuilt on top), the trench, whole cities and massifs, the walls they make, and "cuts": everything torn out of the land, indexed on a grid, painted into terrain chunks and patched into cached ones, and flooded (cut by cut) once joined to the sea |
| `js/globe.js` | The planet seen from orbit: its map, sampled from the world around where the floating island flew (terrain, cities, the island's cuts and floods) and filled in a little each frame while it grows, polar ice caps (in pieces), continents found as connected landmasses, and the globe drawn at any orientation (it rolls), with night-side city lights, atmosphere, and magma in its cracks at the end |
| `js/space.js` | The orbit realm (in km): the planetoid hanging over the planet and rolling it, its debris ring, tearing landmasses off the planet, asteroids, the moon's tilted orbit and its pull, the planet breaking up and bursting, and the realm's own update and drawing |
| `js/surface.js` | Things on the planet for the planetoid to suck up: cities, volcanoes (painted into the planet's map, with ash in its cloud layer), hurricanes (painted into the cloud layer as they turn and drift) and satellites; eating them |
| `js/system.js` | The star system (in km, centred on the Sun): the gas giant, the Sun (granulation, sunspots and a dithered corona, drawn per pixel), the planets, moons, giants and their rings drawn as lit sprites, the asteroid belt, comets, drifting rocks, eating, and the Sun swallowed |
| `js/planet.js` | The curve of the planet: the flat frame warped onto a sphere, with the atmosphere at the limb and space beyond; and the moon, peeking out from behind the planet and then sweeping across the view at full size |
| `js/fish.js` | Fish schools, tuna and sharks: sprites, swimming, scattering, bumping |
| `js/sky.js` | Airliners and hot-air balloons: high overhead with parallax for the carrier, at the sky ship's own height (and edible) once it flies, plus their shadows |
| `js/main.js` | Canvas scaling, input, camera, zoom transitions, depth-sorted rendering and background generation |

The game renders at low resolution (about 330 art pixels across the screen diagonal) and is scaled up by an integer factor, so pixels stay crisp on any display.
