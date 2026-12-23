# Labadi Beach (La Pleasure Beach)

The buildings along the back of the sand, built by hand on 22 Dec 2026 from Kobina's ten pictures and the satellite. From west to
east: the long hall, two deep bars, the great cone of thatch and the sail tent, the line of bars (the Beach Bar with its boardwalk, the
green hut, Mama's Place, the bar on stilts, The Canoe, High Tide), the octagonal pavilion, the green strip, the marquee, the hotel's beach
terrace with its pool, and the small buildings east of it. All names on signs are invented.

## How it is made

- Plan: `blender/lib/beach_plan.py` (read from the satellite, looked at only, moved where the game's roads and its slope ask for
  it). Parts: `blender/lib/beach.py`. Surfaces: zinc and bamboo are worked out in the shader
  from their real sizes (`src/surface/beach.ts`); the straw and the bars' woods, stone and rust are CC0 scans drawn through the
  anti-tiling sampler (`src/surface/{thatch,bar}.ts`, ATTRIBUTION.md "The beach bars and the thatch").
- The ground is the game's own, `blender/sites/<id>-heights.json` (the terrain every 2 m). **If the terrain is changed here, that
  file has to be sampled again and the model rebuilt.**
- Rebuild: both versions into a trial folder, then the packer puts them live, then the stands, lights and records. **Never the scripts
  alone into the game: a whole file live draws every fitting twice** (docs/worklog/beach-session.md, "What ships"):

      export ACCRA_LANDMARK_OUT=pipeline/cache/barkit/out
      Blender -b --factory-startup -t 3 --python blender/landmarks/labadi_beach.py
      BEACH_LOW=1 Blender -b --factory-startup -t 3 --python blender/landmarks/labadi_beach.py
      node tools/hero/nearpack.mjs labadi --live
      cd pipeline && uv run --with matplotlib python -m accra_pipeline.beach
      uv run --no-project --with numpy python tools/look/beachcheck.py --only=labadi

- Low and Medium draw `<id>-low.glb`. The footprints it replaces are left out there too, and from the collision
  (`replacedBy` in `src/workers/gen.worker.ts`), and so
  are the city's plot walls inside the site, which were solid and unseen there (`setForecourts`, same file). The colliders (`<id>-col.glb`) are the same on every preset.

## The bars can be used

`blender/sites/beach-bars.json` is written by the build: per bar its outline, counters and shelves, floors with the rectangles free
for tables, stairs, kitchen, ways in and bulbs, in local metres and the heights the game draws. `top`, `boards` and `height` are over
the floor's `z`; `check` holds the points the check walks to. The plan of a bar, from the sea in: the open floor, the counter with a
metre behind it, a gap of 0.95 m or more at one end where the kitchen's door is; the stair runs inland along the other side.

The goods, stools, tables, umbrellas and people are the trade stands' (`accra_pipeline.beach`): none are in the model.

    uv run --no-project --with numpy python tools/look/beachcheck.py --only=labadi- [--walks=w.json]     over the colliders
    node tools/look/beachwalk.mjs w.json --only=<bar ids> [--q=low]                                    the player, in the game

The check's output, 22 Dec 2026 (0.3 m radius, 2.0 m clear over the feet, 0.30 m step):

```
ok   labadi-sea-breeze: way in, way in 16 m, way in 10 m, counter 1 23 m, behind it 8 m, counter 2 12 m, behind it 8 m, counter 3 9 m, behind it 6 m, kitchen door 6 m, kitchen 7 m
ok   labadi-cream: way in, counter 1 3 m, behind it 6 m, kitchen door 4 m, kitchen 5 m, stair's foot 15 m, stair's top 6 m, balcony 7 m, upper room 8 m, [stair 3.02 m up, 35 deg, 1.05 m wide]
ok   labadi-white: way in, counter 1 0 m, behind it 8 m, kitchen door 6 m, kitchen 5 m
ok   labadi-deck-house: way in, counter 1 8 m, behind it 6 m, kitchen door 4 m, kitchen 9 m, stair's foot 24 m, stair's top 6 m, balcony 13 m, upper room 19 m, [stair 3.02 m up, 35 deg, 1.05 m wide]
ok   labadi-coconut-yard: way in, counter 1 15 m, behind it 7 m, kitchen door 6 m, kitchen 8 m
ok   labadi-blue-crab: way in, counter 1 5 m, behind it 10 m, kitchen door 5 m, kitchen 4 m
ok   labadi-yardkiosk: way in, counter 1 0 m, behind it 4 m, kitchen door 2 m, kitchen 2 m
ok   labadi-palm-line: way in, counter 1 3 m, behind it 6 m, kitchen door 4 m, kitchen 6 m, stair's foot 18 m, stair's top 6 m, balcony 8 m, upper room 10 m, [stair 2.92 m up, 36 deg, 1.05 m wide]
ok   labadi-round-bar: way in, way in 20 m, counter 1 7 m, behind it 11 m, counter 2 7 m, behind it 5 m, counter 3 6 m, behind it 6 m, counter 4 10 m, behind it 12 m, counter 5 16 m, behind it 17 m, counter 6 20 m, behind it 21 m, counter 7 17 m, behind it 16 m
ok   labadi-golden-hour: way in, counter 1 9 m, behind it 7 m, kitchen door 9 m, kitchen 8 m
ok   labadi-beach-bar: way in, counter 1 7 m, behind it 9 m, kitchen door 6 m, kitchen 8 m, stair's foot 24 m, stair's top 6 m, balcony 12 m, upper room 18 m, [stair 3.02 m up, 35 deg, 1.05 m wide]
ok   labadi-greenhut: way in, counter 1 1 m, behind it 6 m, kitchen door 5 m, kitchen 4 m
ok   labadi-mamas-place: way in, counter 1 7 m, behind it 5 m, kitchen door 4 m, kitchen 6 m
ok   labadi-zinc: way in, counter 1 5 m, behind it 5 m, kitchen door 5 m, kitchen 5 m
ok   labadi-the-canoe: way in, counter 1 4 m, behind it 7 m, kitchen door 4 m, kitchen 8 m, stair's foot 22 m, stair's top 6 m, balcony 9 m, upper room 13 m, [stair 3.02 m up, 35 deg, 1.05 m wide]
ok   labadi-high-tide: way in, counter 1 10 m, behind it 6 m, kitchen door 7 m, kitchen 7 m
ok   labadi-pavilion: way in, counter 1 8 m, behind it 7 m
ok   labadi-strip-top: way in, counter 1 5 m, behind it 5 m, kitchen door 3 m, kitchen 3 m
ok   labadi-last-stop: way in, counter 1 6 m, behind it 5 m, kitchen door 4 m, kitchen 4 m
ok   labadi-poolbar: way in, counter 1 2 m, behind it 8 m, kitchen door 13 m, kitchen 10 m
ok   labadi-the-lookout: way in, counter 1 5 m, behind it 8 m, kitchen door 9 m, kitchen 7 m
ok   labadi-pink: way in, counter 1 2 m, behind it 5 m, kitchen door 5 m, kitchen 5 m
ok   labadi-cream-corner: way in, counter 1 3 m, behind it 7 m, kitchen door 6 m, kitchen 6 m
ok   labadi-purple: way in, counter 1 1 m, behind it 7 m, kitchen door 5 m, kitchen 4 m
ok   labadi-blue-round: way in, counter 1 2 m, behind it 6 m
25 bars, 0 faults
```

## Walked in the game

`tools/look/beachwalk.mjs`, 22 Dec 2026, the stands, tables and people left out, on High and on Low. The player starts at the way in
(the page alone changes that: the game itself starts him on the nearest road, with a bicycle 1.6 m before him).

All the way round (counter, behind it, kitchen, stair, balcony, upper room) on both: Cream House, Deck House, Palm Line, the Beach Bar,
The Canoe; Sea Breeze (no stair) on both; the round bar on High only. The other bars were walked over the colliders only.

## Size

| | triangles | file |
|---|---|---|
| High, Ultra | 41,216 | 2,467 KB |
| of it, near only (instanced, within the detail range) | 75,902 | |
| Low, Medium | 22,058 | 1,237 KB |
| collision | 11,379 | 602 KB |

Draws: one merged mesh, one of glass, one of clear glass, and 8 instanced kinds near by. Frame time: not measured by this session.

## Still wrong, or not checked

- The game's coast has a bluff of about 4 m here where the real sand runs nearly flat to the bars, so the middle bars stand on plinths,
  decks and steps, and the hotel's terrace is a block 1.5 to 2.3 m over the sand.
- The Big Thatch, the pavilion and the Blue Round have no kitchen: their counters stand free under the roof.
- Signs are not lit at night.
- The marquee's ends have a wall in the collision; its two front bays are open.
