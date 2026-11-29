# Pixel Sea

An endless, procedurally generated pixel-art ocean dotted with island towns.
You start on a barely-floating raft of barrels and boards and grow by absorbing things, Katamari-style. There is no UI apart from a one-pixel progress line.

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

## Grow

Sail into things to absorb them and grow. Grow enough and you evolve into a bigger boat that can take bigger things. You can absorb anything your current form is allowed to eat, as long as it's no more than about 1.15 times your length; anything else just bumps you away. Nothing damages you.

| Form | Starts at | Eats | Evolves at |
| --- | --- | --- | --- |
| Raft | 2.3 units | Derelict ship parts drifting at sea: planks, barrels, crates, life rings, broken spars, ship's wheels, oars, message bottles | 4.6 |
| Tug | 8 | Everything above, plus sea and beach rocks, short piers, rafts and canoes | 20 |
| Small ship | 24 | Everything above, plus sailboats, motorboats, moored boats, the red/green channel buoys, and docks (piers with a T-head) | Grows to 45 (next form not built yet) |

For scale, a house is about 7 units wide. The one-pixel gold line along the bottom of the screen shows how close you are to evolving, and flashes white when you eat something. Eaten things stay gone for the rest of the session.

The camera zooms out as you grow, so the boat always appears about 20px long. Speed is measured in boat lengths, so bigger boats are faster. Once you're zoomed far out, drifting parts are too small to draw, but you still scoop them up.

* Add `?boat=tug` or `?boat=ship` to the URL to start at a later form.
* Stage thresholds and what each form eats live in `js/growth.js` (`STAGES`, `EAT_STAGE`). Hull handling per form is in `HULLS` in `js/entities.js`.

## Zoom

Everything is rasterised at the current zoom, never scaled up, so pixels stay the same size. Zoomed in on the raft, the art gains detail: roof tiles, framed windows, cobbled streets, plank piers, clumped foliage, palm leaflets, crane trusses, barrel hoops.

## What's in the water

* **Infinite sea.** The world is split into 320-unit cells, each holding up to one main island plus a few islets. Terrain is a deterministic noise field, so sailing back always shows the same place.
* **Nautical chart styling.** Depth bands have thin contour lines, and mountains get topographic contour lines and hillshading.
* **Towns.** Street grids, plazas with clock towers, fountains and market stalls, gabled houses, flat-roofed apartments with rooftop gear, harbours with piers, cranes, shipping containers, moored boats and channel buoys. Outside town there are lighthouses, windmills, crop fields, palms, pines and rocks.
* **Life.** Surf rolls into every beach, water glints, chimney and funnel smoke drifts, windmill sails turn, lighthouses blink, sailboats, motorboats, canoes and rafts wander, seagulls circle and clouds drift over with their shadows.

## Code layout

| File | Role |
| --- | --- |
| `js/util.js` | Hashing, noise, RNG, colours, palette and the `Painter`, which rasterises world-unit shapes at any zoom |
| `js/world.js` | Island cells, the height/depth field, zoom-aware 128px terrain chunks with baked surf frames and ground decals |
| `js/art.js` | Painters for island objects: buildings, landmarks, harbour gear, trees, rocks, sea rocks |
| `js/sprites.js` | Boats (raft, tug, small ship, sailboats, motorboats and canoes as layered 3D hulls at 32 headings), buoys, smoke puffs, gulls, clouds, windmill sails |
| `js/islands.js` | Per-island layout: city grid, buildings, harbour, fields, trees, plus roads, piers and fields as decals |
| `js/entities.js` | Hull handling, physics and collision, NPC craft (sailboats, motorboats, canoes, rafts), wake and smoke particles, gulls |
| `js/growth.js` | Stages and eating rules, derelict ship parts, capturing, growth, evolution, the progress line |
| `js/main.js` | Canvas scaling, input, camera, zoom transitions, depth-sorted rendering and background generation |

The game renders at low resolution (about 330 art pixels across the screen diagonal) and is scaled up by an integer factor, so pixels stay crisp on any display.
