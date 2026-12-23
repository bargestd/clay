# Laboma Beach

The row of deep narrow plots of bars and kiosks facing the sea, built by hand on 22 Dec 2026 from Kobina's pictures and the satellite: the
west pool, the plots with their fences, the pool terrace of picture 10 with its board fence and grey bar, the kiosks and two-storey bar
east of it, and the club on the car park. All names on signs are invented.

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
      Blender -b --factory-startup -t 3 --python blender/landmarks/laboma_beach.py
      BEACH_LOW=1 Blender -b --factory-startup -t 3 --python blender/landmarks/laboma_beach.py
      node tools/hero/nearpack.mjs laboma --live
      cd pipeline && uv run --with matplotlib python -m accra_pipeline.beach
      uv run --no-project --with numpy python tools/look/beachcheck.py --only=laboma

- Low and Medium draw `<id>-low.glb`. The footprints it replaces are left out there too, and from the collision
  (`replacedBy` in `src/workers/gen.worker.ts`), and so
  are the city's plot walls inside the site, which were solid and unseen there (`setForecourts`, same file). The colliders (`<id>-col.glb`) are the same on every preset.

## The car park and the yard behind it (picture 10)

Open dirt north of the club, 236 marked places in rows (`PARKS` in `pipeline/accra_pipeline/beach.py`), three light poles with two floods
each, an unfinished block of four floors with a wing of three and a stair one can climb, a planked shed and two containers ("the yard
behind the car park" in `blender/landmarks/laboma_beach.py`). The heights file holds the yard's ground too (131 rows). When a pole or a wall
near the cars moves: build, pack, then `python -m accra_pipeline.beach --people`. Missing from the picture: the second unfinished building at
the far right with its green roof, and the magenta tent.

## The bars can be used

`blender/sites/beach-bars.json` is written by the build: per bar its outline, counters and shelves, floors with the rectangles free
for tables, stairs, kitchen, ways in and bulbs, in local metres and the heights the game draws. `top`, `boards` and `height` are over
the floor's `z`; `check` holds the points the check walks to. The plan of a bar, from the sea in: the open floor, the counter with a
metre behind it, a gap of 0.95 m or more at one end where the kitchen's door is; the stair runs inland along the other side.

The goods, stools, tables, umbrellas and people are the trade stands' (`accra_pipeline.beach`): none are in the model.

    uv run --no-project --with numpy python tools/look/beachcheck.py --only=laboma- [--walks=w.json]     over the colliders
    node tools/look/beachwalk.mjs w.json --only=<bar ids> [--q=low]                                    the player, in the game

The check's output, 22 Dec 2026 (0.3 m radius, 2.0 m clear over the feet, 0.30 m step):

```
ok   laboma-salt-air: way in, counter 1 2 m, behind it 7 m, kitchen door 6 m, kitchen 5 m
ok   laboma-west2: way in, counter 1 3 m, behind it 6 m, kitchen door 6 m, kitchen 5 m
ok   laboma-net-loft: way in, counter 1 4 m, behind it 7 m, kitchen door 6 m, kitchen 6 m
ok   laboma-bamboo-hut: way in, counter 1 1 m, behind it 7 m, kitchen door 5 m, kitchen 5 m
ok   laboma-anchor-house: way in, counter 1 3 m, behind it 8 m, kitchen door 5 m, kitchen 7 m, stair's foot 24 m, stair's top 6 m, balcony 10 m, upper room 15 m, [stair 3.12 m up, 35 deg, 1.05 m wide]
ok   laboma-the-yard: way in, counter 1 2 m, behind it 8 m, kitchen door 7 m, kitchen 8 m
ok   laboma-moonrise: way in, counter 1 3 m, behind it 12 m, kitchen door 8 m, kitchen 11 m, stair's foot 31 m, stair's top 5 m, balcony 13 m, upper room 20 m, [stair 3.12 m up, 35 deg, 1.05 m wide]
ok   laboma-bigkiosk: way in, counter 1 3 m, behind it 5 m, kitchen door 4 m, kitchen 4 m
ok   laboma-tan7: way in, counter 1 2 m, behind it 6 m, kitchen door 5 m, kitchen 4 m
ok   laboma-night-heron: way in, counter 1 4 m, behind it 6 m, kitchen door 7 m, kitchen 6 m
ok   laboma-seagrape: way in, counter 1 2 m, behind it 9 m, kitchen door 10 m, kitchen 8 m
ok   laboma-hut8: way in, counter 1 2 m, behind it 6 m, kitchen door 4 m, kitchen 4 m
ok   laboma-green-turtle: way in, counter 1 3 m, behind it 7 m, kitchen door 5 m, kitchen 5 m
ok   laboma-red-roof: way in, counter 1 1 m, behind it 8 m, kitchen door 7 m, kitchen 7 m
ok   laboma-poolbar: way in, counter 1 16 m, behind it 7 m, counter 2 10 m, behind it 7 m, kitchen door 8 m, kitchen 14 m
ok   laboma-kiosk-1: way in, counter 1 0 m, behind it 4 m, kitchen door 2 m, kitchen 2 m
ok   laboma-kiosk-2: way in, counter 1 0 m, behind it 4 m, kitchen door 2 m, kitchen 2 m
ok   laboma-kiosk-3: way in, counter 1 0 m, behind it 4 m, kitchen door 2 m, kitchen 2 m
ok   laboma-kiosk-4: way in, counter 1 0 m, behind it 4 m, kitchen door 2 m, kitchen 2 m
ok   laboma-the-lattice: way in, counter 1 5 m, behind it 6 m, kitchen door 4 m, kitchen 6 m, stair's foot 18 m, stair's top 6 m, balcony 9 m, upper room 12 m, [stair 3.12 m up, 35 deg, 1.05 m wide]
ok   laboma-cold-water: way in, counter 1 4 m, behind it 6 m, kitchen door 8 m, kitchen 6 m
ok   laboma-tilt2: way in, counter 1 1 m, behind it 8 m, kitchen door 4 m, kitchen 4 m
ok   laboma-palm-court: way in, counter 1 2 m, behind it 7 m, kitchen door 4 m, kitchen 6 m, stair's foot 16 m, stair's top 6 m, balcony 8 m, upper room 9 m, [stair 3.02 m up, 35 deg, 1.05 m wide]
ok   laboma-tan13: way in, counter 1 2 m, behind it 7 m, kitchen door 6 m, kitchen 5 m
ok   laboma-clubnorth: way in, counter 1 0 m, behind it 11 m, kitchen door 11 m, kitchen 10 m
ok   laboma-clubeast: way in, counter 1 1 m, behind it 9 m, kitchen door 8 m, kitchen 7 m
ok   laboma-clubwest: way in, counter 1 10 m, behind it 6 m, kitchen door 14 m, kitchen 10 m
ok   laboma-clubhall: way in, counter 1 2 m, behind it 11 m, kitchen door 11 m, kitchen 11 m
28 bars, 0 faults
```

## Walked in the game

`tools/look/beachwalk.mjs`, 22 Dec 2026, the stands, tables and people left out, on High and on Low. The player starts at the way in
(the page alone changes that: the game itself starts him on the nearest road, with a bicycle 1.6 m before him).

All the way round on both: Moonrise, The Lattice, Palm Court; Night Heron and the pool bar (no stairs) on both. The other bars were walked
over the colliders only. **Anchor House**: three walks of six stopped at the head of its front steps, where the ramp meets the floor: ramps and
floors were painted as ground, and the game evens out a ground mesh's inner edges into a lip. They are solid since (docs/worklog/beach-session.md,
"The ramps that caught the player").

## Size

What ships, zipped and quantised: docs/worklog/beach-session.md, "What ships". Before packing (22 Dec, night): the whole file 24,007 KB,
the plain one 5,826 KB, the collision 891 KB. Frame time: not measured since the bars were remade.

## Still wrong, or not checked

- The pool terrace stands 1.5 to 2.3 m over the sand; in picture 10 it is a few steps.
- Picture 10's magenta tent, the glass food case and the green-roofed building at the far right are missing; the pools are lighter.
- The unfinished frame behind The Lattice has slabs with no stair: it is not a bar and its floors cannot be reached.
- The floors of the yard's block are bare: nothing and nobody is in it.
