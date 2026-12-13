# ADR-0044: Definition: a muscular body can be ripped

Status: accepted, 2 Dec 2026, after Kobina's note:

> our human is great but a missing feature is that when the muscle is cranked to max, we get a masucular person, which
> is nice, but not a ripped man. how can we achieve this

## Context

- hm08's mesh is about 19 mm between vertices over the belly. The groove between two abs is narrower than that, so no
  morph target can hold it.
- MakeHuman's muscle targets are all made at an average weight, with its layer of fat. Body fat moves the limbs and the
  face, and the belly not at all.
- The skin's program is at the GPU's 16 texture units. The wrinkles' atlas had a free quarter.

## Decision

1. **A field, `body.definition`** (0–1, optional, 0 where absent), in the Body tab's Macros. 0 changes no bit of a saved
   character, and it is left out of the DNA at 0. A ripped body is Muscle 1 and Definition 1. It is for any sex.
   It comes in over the ages 12 to 18: none on a child, in the bake and in the shader alike (`DEFINITION_AGE`).
2. **The lean** (`morph.rs`): a full definition takes the body half the weight axis down (`LEAN`), so the waist and the
   belly lean. The muscles' own controls put back what that takes off the arms, the shoulders, the chest, the back and
   the thighs (`LEAN_KEEPS`, least squares over the pack's macro targets). No new target: the joints, the measures, the
   affected sets and the solver follow as they are.

   | At Muscle 1 | Height | Chest | Waist | Hips |
   | --- | --- | --- | --- | --- |
   | man, 0 → 1 | 175.8 cm, same | 87.3 → 86.0 | 74.3 → 71.8 | 93.1 → 91.0 |
   | woman, 0 → 1 | 162.8 cm, same | 86.9 → 88.0 | 65.4 → 64.5 | 91.4 → 86.5 |

3. **The relief** (`tools/human/definition.py`): a sculpted man's muscles carried onto hm08. Our max-muscle man is posed
   as the sculpt is, then registered to it (1.1 mm median, 3.9 mm p95). What the sculpt has over itself smoothed is the
   relief: its slopes, its grooves' depth, and veins, which are drawn (the sculpt has none). It is the same on every
   body, over that body's own build, and the mesh, the rig and the clothes don't change. It is in the atlas's fourth
   tile, over the whole UV square: about 2 mm a texel on the trunk and the limbs.
4. **The shader** (`stage.ts` `chmDefine`, `chmDefTint`): the slopes bend the normal (Mikkelsen's surface gradient, as
   the wrinkles do), 1.8 times the sculpt's own (`DEF_SLOPE`), for the broad form our mesh doesn't have. The grooves
   darken the skin by up to 0.42 (`DEF_GROOVE`). Both were set by eye beside the sculpt.
   - The veins come in past 0.55, on a muscular body, less on a woman.
   - The relief is less on a slight body (0.4 of it at Muscle 0) and on a woman (0.8). A woman's breasts have none.
   - It costs one texture read more a pixel for the normal and one or two for the colour, and two more with the veins.
     At 0 it costs none.

## What it doesn't do

- The outline is the mesh's: the relief shows in the light, not in the silhouette.
- It is the editor's. The street's levels and the far look don't draw it; they come with the integration (Phase 12).
- The head, the hands and the feet have none: the sculpt has no head or hands.
- The sculpt's back and legs are softer than its front. The tool has gains for them.

## Files

| File | What |
| --- | --- |
| `tools/human/definition.py`, `definition/relief.png`, `relief.json` | The tool and its map (kept in git) |
| `tools/human/wrinkles.py` | The map into the atlas |
| `docs/adam/definition/` | The numbers; the man beside the sculpt; the woman |
| `wasm/accra-human/src/morph.rs`, `schema.rs`, `dna.rs`, `api.rs` | The field and the lean |
| `src/editor/human/stage.ts`, `src/human/skin.ts`, `model.ts`, `HumanWindow.tsx` | The relief drawn, the slider |

The sculpt is "Practice Muscular Man Anatomy Study" by AaronJOlson, CC BY 4.0 (ATTRIBUTION.md). It isn't shipped.
