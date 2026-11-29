# Terrain: a finer level over sculpted ground

18 Nov 2026. Kobina: triangle size makes sculpting painful, a small sculpt affects large areas. He chose a new level
under today's finest, each 7.8 m triangle split into four (3.9 m), **over sculpted ground only**, with everything else
left as it is. Asked reach: 500 m on Low, Medium and High, 750 m on Ultra. Uncommitted.

## What it does

- `src/render/terrain.ts`: a new level of patches at half the finest spacing, drawn only where a block has sculpting.
  One more instanced draw, `MAX_FINE` 1024 patches at most. It fades into the 7.8 m level over the last quarter of its
  reach. `Quality.terrainFine` is the reach in 3.9 m spacings.
- Ground beside cuttings and river cuts keeps today's mesh (`fineOff`). Checked on High with a real stroke on a cutting:
  at 625 points the ground drawn equals the 7.8 m mesh exactly.
- `src/gen/sculpt.ts`, `sculptPack.ts`, `sculptAtlas.ts`: "chords". Sculpting is measured from smooth ground, but the
  new level's in-between corners are the mean of two 7.8 m corners. The difference is put into the sculpt metres at
  those corners, so flattened ground is flat as drawn (it rippled up to 9 cm before).
- `src/gen/terrainSampler.ts` (`MeshGround`, `roadAt`), `collide.ts`, `roads.ts`: roads, street life and collision
  follow the finer shape on **every** preset, so play does not depend on the preset. Roads lie 4 mm clear of sculpted
  ground, and exactly where they were on unsculpted ground.
- Sculpted ground is pushed back 0.5 m in depth only, at the far end of the level, so it does not cover roads there.
- `src/gen/place/strokes.ts`: Smoothness is limited by the brush size. `src/editor/modules/sculpt.tsx`: the level is
  held at its longest while sculpting (700 m on High).

## Reach, and why it differs from the request

| Preset | Asked | Built | `terrainFine` | Worst view at the asked reach |
|---|---|---|---|---|
| Low | 500 m | **187 m** | 48 | 0.218 ms against a 0.1 ms ceiling |
| Medium | 500 m | **375 m** | 96 | 0.434 ms against a 0.25 ms ceiling |
| High | 500 m | 500 m | 128 | 0.351 ms, ceiling 0.5 |
| Ultra | 750 m | 750 m | 192 | 0.531 ms, ceiling 1.0 |

`terrainFine: 0` is for measuring only: with no level the coarser ground covers stretches of road over sculpting.

## What a brush does now (High, real strokes through the place worker)

Width of the change at 9% of its peak, the same stroke read on the new level and on the old 7.8 m mesh:

| Brush radius | New: width, peak | Old mesh: width, peak |
|---|---|---|
| 2 m | 10.5 m, 1.81 m | 12.25 m, 0.81 m |
| 4 m | 17 m, 1.71 m | 20.5 m, 1.06 m |
| 8 m | 25.25 m, 1.71 m | 28 m, 1.26 m |

- A mound 3.59 m high, flattened: 185 points within 0.45 cm.
- GPU against CPU height on stroked ground: 90 picks, median 0.2 mm, p90 1.1 mm, worst 3.7 mm.
- Stamp round trip: 422 stamps, median 0.1 ms, p95 0.5 ms, worst 15.4 ms.
- The sculpt data is still 3.9 m. A brush narrower than about 4 m makes a scalloped ridge (`tfl_high_ridge`). 1 m data
  is the "step 2" described to Kobina, not built.

## Perf: terrain level over sculpted ground

Scales with: sculpted patches within the preset's reach, capped by that reach and by `MAX_FINE`. Nothing away from
sculpted ground.

Terrain alone, level on and off interleaved, K 8, 31 rounds, median of 3 runs, M3 Pro, Chromium in the pane, each
preset at its own pixels. Timed by synchronous renders and a one-pixel read. Added ms (patches, triangles; terrain's
own ms with the level off). Run spread is about 0.05 to 0.1 ms.

| View | Low 1920x1200, 187 m | Medium 1920x1200, 375 m | High 2240x1400, 500 m | Ultra 2560x1600, 750 m |
|---|---|---|---|---|
| No sculpting in view | -0.001 | -0.014 | 0 (off 2.85) | -0.001 (off 5.62) |
| Street on sculpting | +0.036 (7, 3,800) | +0.049 (18, 10,000; 2.31) | +0.105 (25, 14,200; 2.82) | +0.09 (38, 21,800; 3.82) |
| 150 m up, sculpts filling it | +0.067 (4, 2,200) | +0.206 (19, 11,000; 3.80) | +0.351 (25, 14,600; 5.68) | +0.531 (40, 23,400; 7.94) |
| Drain corridor, 150 m up | +0.061 (3, 1,800) | +0.17 (12, 7,200; 3.62) | +0.269 (12, 7,200; 6.33) | +0.261 (12, 7,200; 8.62) |
| West, 250 m up | +0.024 (0) | +0.066 (10, 5,800; 3.07) | +0.158 (18, 10,600; 5.34) | +0.346 (30, 17,800; 7.72) |

- Draws: +1 where the level shows. No terrain mesh casts shadows, so no shadow cost.
- GPU memory: one 16 KB instance buffer, not registered, like the terrain's other instance buffers. No new texture.
- Main thread at load: chords 2.4 to 4 ms a sculpted tile, in TypeScript, 8 tiles today (about 19 to 32 ms in all,
  tile by tile). Heap about 66 KB a tile. This grows with how much is sculpted and is the first thing to move to Rust
  if sculpting spreads widely.
- Frame loop: nothing allocated, no shader compiled in flight, no read-back.
- Bench flight and `gate.mjs`: **not run**. The bench drives Chromium through Playwright, which Kobina has ruled out
  (6 Nov). Presets are unproven against the flight's gates.
- Not measured: phones, Iris Xe class laptops, discrete GPUs, other browsers.

## How much road the ground hides from far off

Percent of road pixels with ground over them, terrain and roads alone.

- High: top-down 0. 300 m at site a 0.01 (13.6 on Ultra with the level off). Low angles at site a: 500 m 0.03,
  625 m 1.98, 800 m 2.82, 1000 m 2.32. Site c, low angles: 300 m 3.12, 375 m 4.14, 500 m 3.67, 625 m 3.74, 800 m 4.97.
- Ultra, same views: identical on and off at 750 m and beyond (for example 4.76 and 4.76), so what remains is relief
  and buildings, not this level.

## What was looked at

In the game on the final code, on all four presets: 8 far views at each of 2 sculpted sites (top-down, oblique, low
angles at and past the level's reach), 7 sites with 4 air views, a top-down and 4 views from the ground, 6 road edges
close up from 4 sides and above, the drain wall with the level on and off. On High also: the full 36-view ring round
real test strokes, each stroke close up from 4 sides and above, and a stroke on and beside a cutting. No hole, floating
ground or broken road was found in the final set. Cars seen on sculpted roads sit on them.

Not looked at: night, and a person sculpting by hand in the editor (strokes went through the same worker the editor
uses, driven by a script).

## Faults the look check found, all fixed

Ground over a road; a slit under a road's side; roads dashed from far away; flattened ground rippling up to 9 cm;
collision testing the raw sculpt instead of the drawn shape.

## Seen, and not from this work

Each was shot with the level on and off, on a page with no test strokes where that matters.

- Bright and dark north-south stripes on roads, Low and Medium, within about 30 m: also on a road in an unsculpted
  tile. Fixed, below.
- Black dashes along the top of drain walls, Low and Medium: same with the level off. Fixed, below.
- Dirt showing through dark paving at Ako Adjei (3438, -4187): same with the level off and with no strokes. Fixed, below.
- Dark or orange wedge in the drain water at site c: same with the level off. Fixed, below.
- Black wavy line at the road crest south-west of p2: a tar repair line painted on the road, seen at a grazing angle.
- Black void under the rail bridge near (0, -5757), dirt line on the drain wall: exist with the level off. Void fixed, below.

## Fixed, 18 Nov (Kobina's list, in this order)

1. **Road stripes** (`src/render/roadMaterial.ts`). The crack and noise cells hashed world coordinates, which run out of
   float precision this far from the origin. They now use wrapped cells from the camera-relative position
   (`rnoiseT`, `cellEdge`). The `ROAD_WEAR == 0` glints were the same fault and showed as white squares once the stripes
   went, so they are removed: Low and Medium roads no longer sparkle.
2. **Drain-wall dashes** (`src/render/lines.ts`). `sqrt` of a depth MSAA had pushed below 0 gave NaN. The depth is clamped.
3. **Ground through roads and paving** (`src/render/terrain.ts`, `GROUND_BACK`). All ground goes 12 mm back in depth, for
   the camera only. A first fix, the road 2 mm nearer, was not enough: straight above (2549, -6115) needs 4 mm, (3020, -6119)
   needs 12 mm. 100 road spots over the city were scanned at offsets 2 to 24 mm against 200 mm. The offset is on the ground
   and not the road because markings stand 12 mm over the road (`DECAL_Y`), dust 6 mm and some surfaces 8 mm.
4. **Rail-bridge void** (`public/edits/world.json`). Drain `drain_mvym6qdi_1` ended `open` at (-2.45, -5767.5) with nothing
   after it, the only one of 55 open ends without a partner within 3 m. It now ends `culvert`, like the drain across the
   bridge. The two are not joined under the bridge.
5. **Drain-water wedge** (`river/water.ts`, marked seam, listed in the vendor README). The back polygon offset is about a
   pixel's footprint, so that drain's 3 cm of water fell behind its floor from about 37 m. Opaque storm-drain water has none.

Seen and not fixed:

- Low and Medium: lagoon body `w31115522` is a flat slab over a darker painted bed near (-368, -6232).
- Ultra: the clouds end in a hard curved edge. It stays with the terrain hidden, so it is not this work.
- A road stub at (219, -2953) runs under a dirt bank by more than 2.4 cm.
- Pitched stones and riprap use the same world-coordinate hash when on `wxz`: not changed, not checked.

Checked: 59 views on each of Low, Medium, High and Ultra after the last change (`final-views.js`, sheets in the git-ignored
`docs/screens/look/final-sheets/`), by day. All shader programs linked on each preset.

```
Perf: road cells, drain-wall clamp, ground depth, drain water's offset
Scales with: none adds a pass, draw, texture or memory. Road: one fetch-free change per road pixel, less work on Low and
  Medium with the glints gone. Ground: one vertex operation per terrain vertex.
Cost, interleaved, median of 24 to 30 samples of 6 to 8 draws, that system drawn alone, M3 Pro, Browser pane,
  1920x1200 on Low and Medium, 2240x1400 on High and Ultra. ms, original -> now:
  Road, four poses:  Low -0.011, -0.011, +0.002, -0.002   Medium -0.016, -0.003, -0.002, -0.003
                     High -0.069, +0.115, +0.174, +0.113 (machine busy; an earlier run: -0.021 to +0.047)
  Ground, four poses: Low -0.001, -0.003, -0.058, -0.005  (same against same: -0.015 to +0.004)
                      Medium +0.014, +0.005 / -0.011 / +0.016 (one pose, three runs), -0.012, -0.006
                      (same against same -0.012, -0.011; one reading of +19 under load did not repeat)
                      High -0.170 to +0.085 (same against same -0.163 to +0.220: noise)
  Drain water, four poses: High +0.003 to +0.045   Ultra -0.270 to +0.095 (noise)
Draws / triangles / GPU MB / heap MB: unchanged by construction, not counted separately
Main thread: none added   Worker: none   Download: none (world.json +3 bytes)
Per preset: no Quality field: these are corrections with no off state to choose
Bench flight: not run (its tools need Playwright, ruled out 6 Nov)
Not measured: other hardware, other browsers, Ultra's road and ground, the wall clamp's own cost; night not looked at
```

## How to repeat

Helpers are git-ignored in `docs/screens/look/`, on the look server (:5271, `tools/look/run.html`), one preset a page:
`tfine-perf.js` (`repeated(on, 3, 8, 31)`), `tfine-sweep.js` (`sweep(tag, reach)`), `tfine-live.js` (`run(tag)`, real
strokes, this page only), `tfine-chk.js` (`chk(tag)`, same views level on and off), `tfine-dbg.js` (what lies under a
point), `tfine-crest.js`.
