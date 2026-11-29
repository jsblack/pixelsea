# Pixel Sea

An endless, procedurally generated pixel-art ocean dotted with island towns.
You start on a barely-floating raft of barrels and boards. There is no UI: just the sea.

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

## Durability

The single-pixel line along the bottom of the screen is your boat's durability. It's green when new and fades through yellow to fully red at 10%. It drops when:

* **You sail.** Wear is proportional to speed. Five minutes at full speed wears out the raft; the tug lasts 15. Sitting still costs nothing.
* **You hit something:** islands and rocks, piers, moored boats, buoys and other ships. Damage scales with the speed lost in the crash. A full-speed crash costs the raft about 15%, and small bumps barely register. The bar flashes white on a hit.

At zero the boat sinks, and you wash up at the home pier with a fresh one. Per-boat tuning (`wearTime`, `hitDamage`) lives in `BOAT_CLASSES` in `js/entities.js`.

## Boats and zoom

The camera zoom follows the size of your boat, so a small boat sees a close-up of the world and a big one sees much more of the sea.

| Boat | Length | Zoom | Notes |
| --- | --- | --- | --- |
| `raft` | 2.3 units | 9x | The starting boat: two barrels, five boards, rope lashings, a crate and a patched rag of a sail. Slow. |
| `tug` | 19.5 units | 1x | The original tugboat, with funnel smoke and a spinning radar. |

For scale, a house is about 7 units wide. Zoom is `round(20 / length)` art pixels per world unit, so any boat appears about 20px long.

* Add `?boat=tug` to the URL to start in the tug.
* From code, `setBoat('tug')` or `setBoat('raft')` swaps boats mid-voyage with an animated zoom. This is the hook for a future upgrade system.
* New boats go in `BOAT_CLASSES` (physics and size, `js/entities.js`) and `defBoat` (layered 3D shape, `js/sprites.js`).

Everything is rasterised at the current zoom, never scaled up, so pixels stay the same size. Zoomed in, the art gains detail: roof tiles, framed windows, cobbled streets, plank piers, clumped foliage, palm leaflets, crane trusses, barrel hoops.

## What's in the water

* **Infinite sea.** The world is split into 320-unit cells, each holding up to one main island plus a few islets. Terrain is a deterministic noise field, so sailing back always shows the same place.
* **Nautical chart styling.** Depth bands have thin contour lines, and mountains get topographic contour lines and hillshading.
* **Towns.** Street grids, plazas with clock towers, fountains and market stalls, gabled houses, flat-roofed apartments with rooftop gear, harbours with piers, cranes, shipping containers, moored boats and channel buoys. Outside town there are lighthouses, windmills, crop fields, palms, pines and rocks.
* **Life.** Surf rolls into every beach, water glints, chimney and funnel smoke drifts, windmill sails turn, lighthouses blink, NPC sailboats and motorboats wander, seagulls circle and clouds drift over with their shadows.

## Code layout

| File | Role |
| --- | --- |
| `js/util.js` | Hashing, noise, RNG, colours, palette and the `Painter`, which rasterises world-unit shapes at any zoom |
| `js/world.js` | Island cells, the height/depth field, zoom-aware 128px terrain chunks with baked surf frames and ground decals |
| `js/art.js` | Painters for island objects: buildings, landmarks, harbour gear, trees, rocks |
| `js/sprites.js` | Boats (layered 3D hulls at 32 headings), buoys, smoke puffs, gulls, clouds, windmill sails |
| `js/islands.js` | Per-island layout: city grid, buildings, harbour, fields, trees, plus roads, piers and fields as decals |
| `js/entities.js` | Boat classes, physics, collision and durability, NPC boats, wake and smoke particles, gulls |
| `js/main.js` | Canvas scaling, input, camera, zoom transitions, depth-sorted rendering and background generation |

The game renders at low resolution (about 330 art pixels across the screen diagonal) and is scaled up by an integer factor, so pixels stay crisp on any display.
