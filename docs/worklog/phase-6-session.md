# Phase 6 session (20 Nov 2026)

Adam, Phase 6 of `docs/adam/PLAN.md` (expressions). It followed Phase 5 under the standing instruction to
chain phases.
- Clay was read only and never built, run or benchmarked.
- No dependency was added. ICT-FaceKit Light (MIT) was the source the PLAN named at Phase 0.
- The 16 faces' migration still waits for Kobina.
- Proof at the end. The decisions are in ADR-0010.

## Built

Committed earlier in the phase (2f8ee72, 445cce0, db364a8, 9b4cf57, 280ec2b):
- **The shapes** (`tools/human/expressions.py`): ICT's ARKit 52 wrapped onto hm08's head once, the parts' helpers,
  the looks authored, tongueOut, breathe and nostrilFlare; 24 correctives, 15 visemes, the presets and age caps.
- **The core** (`expr.rs`): the carry onto each character, the GPU's lists, the eyeballs fitted and turned.
- **Expression mode (E):** Presets · ARKit · Visemes in Clay's CompactTabbedView, idle life, Cycle and Talk.
- **Wrinkle maps**, and the street face's blink and talk channels, measured on the GPU timer.

This session (Kobina: the expressions "a bit biasly warped to the bottom", Happy like mild pain, Neutral's corners
dropped; add Smile; the age slider; the skin texture not yet seen):
- **The sag found and fixed** (`expressions.py`):
  - the mouth's lining rule: the lip line a parabola through the stomion and the corners, the lining facing into
    the mouth (the plane through the stomion pinned the corners to the jaw: a smile's corner reached 55 % of ICT's);
  - the untangle keeps as much of each shape's own move as stays unfolded, patch by patch (the harmonic fill alone
    flattened mouthClose's corner to 19 %);
  - `cornerReach` in expressions.json: every mouth and jaw shape's corner now moves as ICT's (ratio 1.00, 36 of 36).
- **Presets:** Neutral is a resting tone (hm08's lips rest 1.3 mm apart with the slit's ends 0.75 mm below its
  middle) and shows whenever nothing else is asked; **Smile** added (closed-lipped), Happy shows the teeth; an ARKit
  name in a preset stands for itself, an unknown unit stops the tool.
- **The age field** in Body: the label inset in Clay's ScrubbySlider, the slider the row's width, and a chevron
  button the slider's height opening 12 age presets (Newborn to Elderly), keyboard and undo included
  (`paramField.tsx`: `inset`, `presets`).
- **The seal** (PROMPT §9; ADR-0010): the eyeball's radius table, lid contact, the margin resting on the eyeball, the
  cornea's place kept clear, the blink scaled per column to shut any eye (the gain the upper lid's), the pairs'
  boosts; on the GPU too (`chmSeal`); and the check (`examples/seal_check.rs`, `tools/human/seal_check.mjs`).
- **The GPU's normals:** each shape's normal change measured sealed, a held vertex's in the frame that rolls round the
  eyeball; the base normals the sealed rest's; one shader function (`chmExpr`) for the normal's chunk and the
  position's (a depth material has no normal chunk). Fixed on the way: the live down slope's normal added the
  position's slope (`liveDown` for `liveNDown`).
- **Golden shots** through the stage's shader: each shape and corrective at 1 on a man and a woman of 30 and a child
  of 6, one contact sheet a face (`shots-<face>.png`; the 240 single shots stay out of git).

## Numbers

- **The lists against the CPU's exact bake** (`tests/expr.rs`, a woman of 35):
  - one shape at 1 (jawOpen, blink, pucker): positions within 0.0005 mm, normals within 0.03°, lids included (before
    this session's change the blink's lids were 41° off at p99, 89° worst);
  - smile + squint: p99 2.15°, worst 10.2°; smile at 0.5: worst 15.7° (9 crease vertices up to 36°);
  - half blink: 6 of 828 lid render vertices past 45°; half blink with a look up and in: 12, 3 past 90°.
- **The seal check:** below; it still fails on 29 of 50 faces.
- **Expression mode** (`expr_ui.mjs`): 10 of 10, no errors on the page.
- **The carry:** 127.6k list entries for a man of 30, 48 at most a vertex, 38–42 ms in the worker.

## The seal check

`node tools/human/seal_check.mjs 40`: the 10 golden faces and 40 made ones, 109 expressions each, both eyes, five views
(`docs/adam/phase-6/seal-check.json`, the worst of each measure in `seal-worst.png`). **It still fails:** 287 of
10,900 eye-expressions, on 29 of 50 faces and 32 of 109 expressions.

| Measure (limit) | Median a face | Worst | Faces over |
|---|---|---|---|
| socket seen (0.4 mm) | 0.18 | 0.74, made-010, wide + look out, seen across | 1 |
| caruncle (1.2 mm) | 0.11 | 0.53, baby-1, look up + in | 0 |
| a shut eye open (0.2 mm) | 0.12 | 0.78, made-035, blink + look down, own side | 18 |
| a lid in the eyeball (0.3 mm) | 0.04 | 0.09 | 0 |
| back faces (0.2 mm) | 0.18 | 0.46, made-014, blink + smile, below | 20 |

- **What fails:** the blink, alone and with a look, squint or smile (a sliver of the white at the outer corner seen
  from the eye's own side or from below, and the lids' back faces at the shut seam), and a wide eye with a look
  (the socket past the lids, one face).
- **On the way** (golden and 10 made faces): 205 failures at the start of the session, 183 after made-004's corner,
  88 at the end. made-004's open blink 1.19 → 0.40 mm; made-007's lid poking the eyeball at rest 0.33 → 0.05 mm.

## Decisions

- **Normals measured sealed, rolled round the eyeball.** Measured plain, the lids were 41–89° off at a blink; measured
  sealed but summed plainly, a part blink with a look was off at 13 % of the lid vertices. See ADR-0010.
- **The blink's gain is the upper lid's.** Scaled with the upper lid, the lower lid rolled over at a corner whose gain
  was 3.9 (normals 160° off at a full blink).
- **Tried and dropped, each measured:**
  - a fold rule counting any turned-over triangle by a mouth's corner (cut mouthClose's corner reach to 28 %);
  - the blink's overlap past the lower lid raised from 0.3 to 0.6 mm (the side-view gaps unchanged, more back faces);
  - the own gain at the outer end and the pair boost held past the columns' ends (112 failures against 88);
  - the inner end's median gain instead of its own (no change on the golden faces; made-004's corner stays open).
- **The golden shots** are kept as contact sheets; the single shots are regenerated by `expr_shots.mjs`.

## Open

- **The seal's residuals** (above): the blink's shut is judged from the front, above and below; from the side the
  rims' parallax at the outer corner shows a sliver of the white under a look out or down. The next step is to judge
  the shut from the side views too, and to reach the columns into the corners.
- **Normals from the moved positions on the GPU** (a position pass, each vertex's ring read back): cures the crease
  and the part blink's lids; with Phase 10.
- **A baby's cheek folds under its eye in a smile** (4–6 mm): the shapes' own.
- **The lashes are cards** until Phase 8's strand lashes; they tangle at the outer corner in a blink.
- **The skin's texture is Phase 7** (next): melanin and hemoglobin, detail, marks.

## Mistakes and fixes on the way

- **A test case read as a fold that was not:** a diagnostic summed every shape's normal change at a vertex, not the
  case's own, and showed the smile's corner turning 150°; with the case's own it turns 94–117°, a crease opening.
- **A Python edit of stage.ts wrote real tabs** into the shader strings (non-raw strings); redone with raw strings.
- **A one-face look at the seal overwrote the full report;** the full run was made again at the end.

## Clay untouched

Nothing of this session was written to Clay.
- **Clay's HEAD:** `e31b3adc0a3fba4cfa05a500ad883d6803b080c0`, unchanged.
- **`node tools/clay-state.mjs --against=docs/adam/clay-start-state.txt`:** differs only by the untracked files
  recorded at Phase 4 and 5 (Clay's CompactTabbedView work and its worklog).
- **`npm run check-clay`:** ok; it reports no change in Clay since 06:13:41; no overrides.
