# Standing feet: the standing clips re-baked with the feet held (25 Oct 2026)

Started from the game session: its `wasm/accra-phys/examples/idlecheck.rs` found that every standing clip slides the
feet 7 to 28 cm, so a person standing still seems to float with the legs swinging. The game's player is planted at run
time (leg IK in `character.rs`); the street crowd plays the baked clips as they are. Fixed at the source, for the rig
and both Sketchfab skeletons. Nothing committed.

## What was wrong

spiderbench's standing clips (idle, idleShift, idleHip, idlePockets, idleCrossed, talk, talk2, listen, phone, wave)
turn the legs rigidly with the hips: as the hips sway 1.4 to 7 cm and roll 2.5 to 5 degrees, both feet swing the same
way over the ground, 6.8 to 27 cm. Each foot also stands tipped toe down 2 to 7 degrees, its toe up to 15 mm under
the ground and its heel up to 10 mm above it. On High and Ultra everyone on the street is a Sketchfab person
(skeletons 1 and 2), so that is what the crowd showed.

## The fix

- **`tools/npc/stand_bake.mjs` (new).** It reads spiderbench's standing clips (`loadRig` from `gait_bake.mjs`) and
  writes `public/data/v1/npc/src/stand.bin` and `stand.json` in the gait layout. The torso, arms and head stay as his.
  - Each foot is held flat for the whole clip: the ankle at its mean place, at the rest's height (the sole on
    y = 0), turned the way the foot points on average.
  - The hips move as his do, lowered where a leg would not reach (0 to 4.3 mm). The lowering is eased over 5 frames
    either side and never falls short of what is needed.
  - Two-bone IK from the hips to the held ankles, the knee bending over the toes (the same IK and bone frames as
    `mixamo_bake.mjs`).
  - It fails, writing nothing, if a foot lifts (more than 20 mm), slides, sinks, a knee bends backwards, a leg
    over-reaches, or a loop's wrap is worse than his.
- **`tools/npc/pack_models.py`.**
  - A clip now comes from Mixamo's bake, then the gait's, then `stand.bin`, then spiderbench's. Clips from
    `stand.bin` keep `made: "spiderbench"` (the editor's Humans library labels by it) and carry `planted: true`.
  - `hold_feet()` corrects the other skeletons. They play the rig's turns with their own proportions (her thigh is
    0.37 m and shin 0.48 m, against the rig's 0.42 and 0.41), and with the rig's solution their feet still slid 3 to
    25 mm. So after `lowpoly.retarget`, for planted clips only:
    - the whole body moves by what the two feet share (up to 17 mm);
    - the rest of each foot's error (up to 5 mm) goes to the knee and the ankle, so a leg segment changes length by
      at most 1.9 mm.

## Measured

| | Before | After |
|---|---|---|
| Foot slide, each foot, every standing clip, skeletons 0, 1, 2 (packed half floats) | 2.8 to 30 cm | 0.0 mm |
| Sole: heel and toe height off the ground | −15 to +15 mm | 0.0 mm |
| Knee bend forward of the hip-ankle line | about 2 cm (nearly straight) | 3.2 to 10 cm (the rest pose: 2.7) |
| Hips sway (rig) | 1.4 to 7.0 cm | the same; 0 to 4.3 mm lower |

- **`idlecheck`, after:** idle, talk and listen 0.001 m; idleShift 0.017; idleHip, idlePockets and idleCrossed 0.027.
  - The non-zero ones are not slide. `idlecheck` takes one range over both feet, of the left ankle's x − 0.1 and the
    right's x + 0.1, so any stance other than the rest's ±0.1 m reads as slide even with still feet.
  - idleShift stands its feet at ±0.108 m (0.016); idleHip at +0.154 and −0.019 (0.027). Each foot's own range is
    0.0 mm in every clip.
  - Taking each foot's range on its own would make it a true slide check. That file is the game session's, so it is
    left as it is.
- **The pack, staged** (`pack_models.pack_people` with `OUT` pointed at a scratch folder):
  - First, with today's inputs, the repack reproduced all six live files byte for byte.
  - With the fix, only `people.bin` and `people.json` change.
  - `people.bin`: 2,349,588 → 2,349,588 bytes. The same 2,042 clip frames; only the 1,257 rows of the ten standing
    clips differ. Every walk, run, start, stop and turn row is byte-identical.
  - `people.json`: 14,356 → 14,506 bytes (the `planted` flags).
  - `people0.bin`, `people00.bin` and the face sheets: identical.
- **In the game** (dev server, High, someone playing `talk` at Makola on skeleton 1, from behind, 8 frames 0.5 s
  apart): before, both feet drift a shoe's width sideways and back; after, they stay put while the legs lean with the
  hips.
  - On Medium the harness camera stayed at its start view, so the rig's own people (skeleton 0) were not framed in the
    game. Their packed data is measured above.
- **Installed:** `people.bin`, `people.json`, `src/stand.bin` and `src/stand.json`, copied in beside the live files
  and renamed over. The old pack is in the session's scratchpad (`backup/`).

## Perf

```
Perf: standing clips re-baked with the feet held
Scales with: nothing at run time (data only: the same clip texture, 2,042 rows x 90 texels, the same shader and draws)
Frame, before -> after: not measured; no code that runs in the game changed and every size is the same
Draws / triangles / GPU MB / heap MB: unchanged (the clip texture is the same size)
Main thread: 0   Worker: 0   Download: people.bin +0 B, people.json +150 B
Per preset: the same data on all four
Bench flight: not run (nothing on the frame's path changed)
Not measured: the frame with the new pack; any device but this one
```

`src/stand.bin` (1.06 MB) sits beside `gait.bin` and `mixamo.bin` in `public/data/v1/npc/src`, which the game never
fetches.

## Rebuild

```
node tools/npc/stand_bake.mjs                              # writes npc/src/stand.* (--dry to only check)
cd pipeline && uv run python ../tools/npc/pack_models.py --people   # stage it (OUT pointed elsewhere) when others run
```
