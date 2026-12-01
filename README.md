# The Biggest of Boats

*Working title; formerly Pixel Sea.*

An endless, procedurally generated pixel-art ocean dotted with island towns, with whole continents and sprawling port cities further out.
You start on a barely-floating raft of barrels and boards and grow by absorbing things, Katamari-style. There is no UI apart from a one-pixel progress line, and a title card over the opening sea (the name, with "WASD to move" beneath it) that fades away once you get under way.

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

Every page load rolls a new world. Add `?seed=1234` to the URL to revisit a specific one.

**Title card.** The logo is drawn in the game's own pixels: a rounded stroke font, rasterised at whatever size fits the screen, with slab letters that bob on the swell and cast a shadow on the water. The hint fades over your first ~3 boat lengths and the logo by ~9, then the card is gone for the session. Titles can run over several lines (split on `/`), and a line starting with `~` is set at half size; the default, `~THE/BIGGEST/~OF BOATS`, makes BIGGEST the biggest word. While the card is up, the camera frames the boat a little below centre to make room for it, easing back as the logo fades. Add `?title=The%20Biggest/of%20Boats` to the URL to try another layout or name (`?title=` with nothing after it hides the card), or press `T` in dev mode to cycle through the layouts in `TITLE_IDEAS` (`js/title.js`).

**Dev tools.** `Shift`+`D` toggles dev mode (`D` alone steers). The other dev keys only work while dev mode is on, and turning it off also hides the hitboxes.

| Key | Does |
| --- | --- |
| `Shift`+`D` | Dev mode on/off. Shows the stats panel: current stage, % to the next evolution, run time and time in this stage, frame rate, and the distance and direction to the nearest continent coast |
| `H` | Hitboxes: your hull (green), eat reach (faint green), collision probes (yellow); things you can eat now in cyan, things you can't (or that block you) in red, piers in orange |
| `Shift`+`C` | Jump to the water off the nearest port city on a continent |
| `T` | Title card: show the next title idea and bring the card back |
| `]` / `[` | Jump up / down the evolution ladder: each form starts at its starting size, and `]` on the last form grows it to full size |

## Grow

Sail into things to absorb them and grow. Grow enough and you evolve into a bigger boat that can take bigger things. You can absorb anything your current form is allowed to eat, as long as it's no more than about 1.15 times your length; anything else just bumps you away. Nothing damages you.

| Form | Starts at | Eats | Evolves at |
| --- | --- | --- | --- |
| Raft | 2.3 units | Derelict ship parts drifting at sea (planks, barrels, crates, life rings, broken spars, ship's wheels, oars, message bottles) and small fish in schools. Tuna and sharks are too big and bump you away. | 4.6 |
| Tug | 8 | Everything above, plus tuna, sharks, sea and beach rocks, short piers, rafts and canoes | 20 |
| Small ship | 24 | Everything above, plus sailboats, motorboats, moored boats, the red/green channel buoys, and docks (piers with a T-head) | 45 |
| Aircraft carrier | 55 | Everything above, plus whole small islands (bigger ones as you grow) and gulls, which it's now tall enough to hit. Airliners and hot-air balloons fly overhead, out of reach. Continents are solid: it can only sail along their coasts, though their piers, moored boats and buoys are fair game. | 160 |
| Sky ship | 200 | The carrier lifts off on four ducted rotors and flies over land and sea, its shadow on the ground below. Its suction rips up everything on continent land beneath and around it (suburbs, midtown, industry, parks, farms, forests and meadows): roofs, trees and earth spiral up into it amid bursts of dust, leaving a carved trench of bare earth behind, cut with big V-shaped gouges pointing the way it flew. Over the sea it drinks the water in a swirl of spray, and any island under it goes up whole. It also eats the airliners, balloons, huge cargo drones and cargo airships that fly at its height, and from 30% grown, small clouds. Thunderstorms and rotating supercells (with tornadoes) tower over it, too big to eat yet. Mountain ranges and downtowns stop it: downtowns are still too big to eat. | Grows to 700 (next form not built yet) |

For scale, a house is about 7 units wide. The one-pixel gold line along the bottom of the screen shows how far you are toward evolving, measured by length, and flashes white when you eat something. Eaten things stay gone for the rest of the session, islands included.

* **Tiny things fade away.** Anything smaller than about 8% of your length starts to fade, and below 4% it's gone and no longer collectable. Parts and minnows vanish during the tug stage, buoys during the ship stage, and canoes and rocks once the carrier gets big.
* **The camera zooms out as you grow,** in gentle ~12% steps, so each form stays about the same size on screen. Evolving is the big moment. In the small-ship stage the camera holds still while the ship grows on screen.
* **Speed is measured in boat lengths,** so every form gets faster than the last.
* **Starting later:** add `?boat=tug`, `?boat=ship`, `?boat=carrier` or `?boat=sky` to the URL to begin at that form.
* **Tuning:** stage sizes and what each form eats live in `js/growth.js` (`STAGES`, `EAT_STAGE`). Hull handling per form is in `HULLS` in `js/entities.js`.

The roadmap, from the raft to hoovering up galaxies, is in [`docs/GAMEPLAN.md`](docs/GAMEPLAN.md).

## Zoom

Everything is rasterised at the current zoom, never scaled up, so pixels stay the same size. Zoomed in on the raft, the art gains detail: roof tiles, framed windows, cobbled streets, plank piers, clumped foliage, palm leaflets, crane trusses, barrel hoops.

Zoomed far out, detail gives way to texture. Below zoom 0.3, cities are drawn straight from their zoning (little roofs, lawns, glass towers, quiet field patchwork, forest canopy), and below 0.25 islands are bare terrain. This keeps the sky ship's view, several kilometres across, fast to draw.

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
| `js/weather.js` | At the sky ship's height: cargo drones and airships, thunderstorms with rain and lightning, supercells with tornadoes, and edible clouds |
| `js/suction.js` | The sky ship's suction: debris and spray spiralling up into it (kept relative to the ship so the vortex stays centred), dust bursts, rings on the water |
| `js/fish.js` | Fish schools, tuna and sharks: sprites, swimming, scattering, bumping |
| `js/sky.js` | Airliners and hot-air balloons: high overhead with parallax for the carrier, at the sky ship's own height (and edible) once it flies, plus their shadows |
| `js/title.js` | The title card: logo stroke font, the hint's 1px bitmap font, layout, and the fade as you sail off |
| `js/main.js` | Canvas scaling, input, camera, zoom transitions, depth-sorted rendering and background generation |

The game renders at low resolution (about 330 art pixels across the screen diagonal) and is scaled up by an integer factor, so pixels stay crisp on any display.
