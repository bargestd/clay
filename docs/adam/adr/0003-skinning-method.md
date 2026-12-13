# ADR-0003: Skinning method

Status: accepted (reversible per level). 20 Nov 2026.

## Context

- The street skins on the GPU from Clay's clip texture: 3 texels per bone per frame (a 3×4 matrix, half float).
  - near: 4 bones, two frames blended;
  - middle: 2 bones;
  - far: 1 bone, nearest frame.
- The same texture is read by the hair cards, drivers, the dog, `game.worker.ts`, `game/draw.ts` and `accra-phys`.
- The clip matrices can carry scale: retargeting, children, Sketchfab skeletons. Dual quaternions handle only rigid
  transforms well.
- §5.3 asks for linear blend skinning (LBS) + twist bones + pose-space correctives by default, with dual quaternion
  (DQ) or blended LBS/DQ only if measured as affordable.

## Decision

| Level | Skinning | Influences | Correctives |
|---|---|---|---|
| Editor / main character | LBS on the full rig (its own skeleton texture, as `hero.ts` today) | ≤ 4; 8 round the face and shoulders only if shots show 4 fail | pose-space correctives driven by swing-twist readers (shoulder, elbow, wrist, hip, knee, glute, neck), evaluated in TS for one character (a handful of joints), measured |
| Close (`lifeClose`) | LBS, full rig reduced to ≤ 4 influences | 4 | the same correctives, sparse, if the gate allows |
| Near / middle / far | **Clay's program unchanged**: LBS on the 18 bones (+30 finger bones at near), from Clay's clip texture | 4 / 2 / 1 | none |

- Volume: **twist bones** (upper arm, forearm, thigh, calf) and helpers in the full rig carry the volume. At the
  street they fold into their deform bone (ADR-0004).
- **No DQ by default.** It would change Clay's clip texture format, which six other readers share, and it breaks on
  scaled bones. It is revisited only for the editor and close levels, and only if Phase 3's range-of-motion (ROM)
  shots still show candy-wrapping after twist bones and correctives.

## Consequences

- Street skinning costs nothing new. Adam's variants are packed in Clay's format and skinned by Clay's code.
- Deformation quality at the editor level rests on twist bones + correctives. Phase 3 shoots the 39 clips plus a ROM
  at ages 1, 8, 15, 30 and 80, at 3 builds.
- Correctives in TS for one editor character: measure the main-thread cost. If it is over 0.1 ms, they move to
  `wasm/accra-human`.

## Amendment: what Phase 3 built (20 Nov 2026)

Measured on the range-of-motion shots (`docs/adam/phase-3/rom.png`, `rom-compare.png`). The street levels are
unchanged.

- **The editor uses every influence.** LBS on the full rig reads all of a vertex's weights: up to 9, mean 3.0
  (ADR-0008). The cut to 4 belongs to the close level's packing.
- **Twist and swing are shared out** (`wasm/accra-human/src/pose.rs`). The full rig's 163 bones follow the street's
  18 turns:
  - spine04 and spine02 take half their bone's turn;
  - neck01 takes a third of the neck's turn and neck02 two thirds;
  - the clavicle takes 0.15 of the upper arm's swing and shoulder01 0.35;
  - upperarm01 and upperleg01 take their bone's whole swing and half its twist;
  - lowerarm02 and lowerleg02 take half the hand's and the foot's twist;
  - finger bones take their hand's turn;
  - every other bone is rigid to its street bone.
- **Correctives are in wasm, not TS.** A pose with correctives costs 0.82 ms natively and 1.05 ms in the worker
  (14,517 render vertices, normals included). That is over the 0.1 ms main-thread budget, so by this ADR's own rule
  they moved to `wasm/accra-human`. They run in the worker's `pose` request, off the main thread.
- **The corrective shapes are derived, not sculpted.**
  - 34 keys are read by swing readers: shoulder forward, side and back; elbow; wrist flex and extend; hip forward and
    side; glute; knee; neck forward, back, left and right.
  - A key's shape is the dual-quaternion pose less the linear one at that key, carried back to the rest by the inverse
    of the vertex's blended turn. Each body makes its own when it is first posed: 9.6 ms natively, 13 to 17 ms in the
    worker.
  - Each bone's key axes are square to its twist axis and to each other, so one key's pose turns no other key on.
  - Shoulder and hip keys keep half the difference. At full strength they balloon: the shoulder blade at 150° and
    the groin at a 120° knee raise.
  - Sculpted or scan-derived shapes replace these when there are posed scans to take them from.
- **Dual quaternions stay out of the skinning.** They appear only as the correctives' reference and as the sandbox's
  comparison mode.
- **What the shots show:**
  - On the street's 18 bones, the armpit collapses at arms up 150°. The full rig holds it, and its correctives add
    the volume back.
  - The knee and elbow keep their volume with the correctives.
  - The top of the shoulder creases at arms forward 90° under every method, dual quaternions included. The cause is
    the weights, not the blending; a sculpted corrective is the fix.
  - The 39 clips look the same on the full rig with correctives as on the street's 18 bones
    (`clips-*-corrected.jpg`). The everyday clips stay in the range where linear blending already holds.
