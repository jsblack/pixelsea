# Pixel Sea

An endless, procedurally generated pixel-art ocean dotted with island towns.
You captain a little tugboat. There is no UI: just the sea.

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

## What's in the water

* **Infinite sea.** The world is split into 320px cells, each holding up to one main island plus a few islets. Terrain is a deterministic noise field, so sailing back always shows the same place.
* **Nautical chart styling.** Depth bands have contour lines, deep water carries grid crosses and depth soundings, and mountains get topographic contour lines and hillshading.
* **Towns.** Street grids, plazas with clock towers, fountains and market stalls, gabled houses, flat-roofed apartments with rooftop gear, harbours with piers, cranes, shipping containers, moored boats and channel buoys. Outside town there are lighthouses, windmills, crop fields, palms, pines and rocks.
* **Life.** Surf rolls into every beach, water glints, chimneys and the tug's funnel smoke, the radar spins, windmill sails turn, lighthouses blink, NPC sailboats and motorboats wander, seagulls circle and clouds drift over with their shadows.

## Code layout

| File | Role |
| --- | --- |
| `js/util.js` | Hashing, value noise / fbm, RNG, colour helpers, palette |
| `js/world.js` | Island cells, the height/depth field, 128px terrain chunks with baked surf animation frames |
| `js/sprites.js` | Procedural sprites (trees, lighthouse, windmill, crane, clouds, gulls); boats rasterised from layered 3D shapes at 32 headings |
| `js/islands.js` | Per-island content generation and painting (city grid, buildings, harbour, fields, trees) |
| `js/entities.js` | Player boat physics and collision, NPC boats, wake and smoke particles, gulls |
| `js/main.js` | Canvas scaling, input, camera, render order and background generation |

The game renders at low resolution (about 330 art pixels across the screen diagonal) and is scaled up by an integer factor, so pixels stay crisp on any display.
