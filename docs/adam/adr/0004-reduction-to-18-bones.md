# ADR-0004: Reducing the full rig to the street's 18 bones

Status: accepted. 20 Nov 2026.

## Context

- **The street rig:** spiderbench's 18 bones in `tools/npc/people/rig.py` and `src/npc/pose.ts`:

  ```
  hips, spine, chest, neck, head,
  upperArmL, forearmL, handL, upperArmR, forearmR, handR,
  thighL, shinL, footL, thighR, shinR, footR,
  prop (child of handR)
  ```

  - No clavicles and no toes.
  - The Sketchfab people's near and close meshes also carry **30 finger bones** (18–47: per side, thumb and four
    fingers, three joints each), posed by `fingers.ts`' 5 hand shapes.
- All 39 clips play on this rig and must keep working with no re-authoring.
- Clay already folds a richer skeleton onto it: `lowpoly.py rig_bones()` sums each Mixamo joint's weight onto one rig
  bone.
  - Shoulder → chest; Spine1/2 → chest.
  - Toes → foot; jiggle "booty" 0.7 hips + 0.3 thigh.

## Decision

Each full-rig bone names the street bone its weight is summed onto. The map follows `rig_bones()` so that Adam's
variants deform like today's Sketchfab people.

| Full rig (VRM 1.0 humanoid name) | Street bone |
|---|---|
| hips (root, pelvis) | hips |
| spine | spine |
| chest, upperChest | chest |
| leftShoulder / rightShoulder (clavicles), shoulder helpers | chest |
| neck (×2) | neck |
| head, jaw, leftEye/rightEye, tongue chain, eyelid helpers | head |
| leftUpperArm + upper-arm twist | upperArmL (R alike) |
| leftLowerArm + forearm twist, elbow helper | forearmL |
| leftHand, metacarpals, wrist helper | handL |
| finger phalanges (3 per finger) | **near and close:** finger bones 18–47 in `FINGER_NAMES` order; **middle and far:** handL/R |
| leftUpperLeg + thigh twist, hip helper | thighL |
| leftLowerLeg + calf twist, knee helper | shinL |
| leftFoot, leftToes, individual toes | footL |
| glute helpers | 0.7 hips + 0.3 thigh (as `booty`) |
| hand prop socket | prop |

**Packing per vertex after the fold:**
1. Sum the folded weights.
2. Sort descending.
3. Keep the top 4 at near and close, the top 2 at middle and the top 1 at far.
4. Renormalise.

This is the order Clay's `skinGlsl` reads them in.

**Rest pose:** the variant is posed into the rig's rest (arms at the sides) and gets its own skeleton, retargeted the
way `pack_models.py` retargets the Sketchfab people (a skeleton row in the clip texture: 1 texel per bone per frame
extra). A variant's proportions therefore don't distort the clips.

## Consequences

- The fold lives in `wasm/accra-human` (pure data, deterministic) with `cargo test`s:
  - every full bone maps somewhere;
  - weights sum to 1 after the fold;
  - no vertex loses its dominant bone;
  - the result is identical across runs.
- Phase 3 acceptance: the 39 clips play on an Adam variant in the sandbox, shot from the front, side and back
  next to today's Sketchfab person on the same clip.
- Keeping finger bones at near and close keeps the phone grip, loads and steering-wheel hands working. The cost is
  what Sketchfab variants pay today.
