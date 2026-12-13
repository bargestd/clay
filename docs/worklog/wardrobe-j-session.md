# Wardrobe Phase J session (22 Nov 2026)

Phase J (J1–J7) is the Wardrobe's runtime:

- the fit kept and re-fitted by layer;
- garments as skinned meshes with the body's correctives;
- the hide's records;
- the outfit's API and rules;
- the shoes' stance in the rig;
- the street's people dressed at pack time;
- the main character's clothes through the wardrobe.

It also wires G5's hat volume into the hair. ADR-0026 records the decisions. No dependency was added. Clay was only
read. The Clay overrides the PROMPT names for this phase replace Clay's people and hero. That replacement is
integration's (Adam Phase 12, on Kobina's go-ahead), so they are listed in ADR-0026 and not written here. The
phases run on without a stop.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `human/wardrobe/runtime/fitter.ts` | J1–J3, J5, G5 | The layer cache (the key, `put_on`), `skinned(level)`, `hide(level, street)` with the records and `footInShoe`, `stance()` with the shoes bent at the balls, `hatVolume()` |
| `human/wardrobe/runtime/outfit.ts` | J4 | `wear`, `remove`, `list` under W11, W12 and the slots' rules; `fit()` through the cache |
| `human/wardrobe/runtime/heel.ts` | J5 | `withHeel`: the feet pitched after the pose's own turn, the hips lifted |
| `human/wardrobe/runtime/dressed.ts` | J6 | The packed dressed variants' format (HDRS) and reader |
| `human/wardrobe/runtime/streetPalette.ts` | J6 | A person's colours from Clay's palettes by outfit kind: prints 1 in 40 of each sex, the hat 1 in 3 |
| `human/wardrobe/runtime/hero.ts` | J7 | His outfit from `settings.hero`, his ring edits carried, the rest listed |
| `human/wardrobe/runtime/worker.ts`, `protocol.ts` | J1, G5 | The fit's reply carries the hat's volume and the stance |
| `human/rig/controller.ts` | J5 | `setHeel`: the stance under the IK |
| `editor/human/pose.ts`, `model.ts`, `wardrobe/driver.ts` | J5, G5 | The editor's poses stand in the shoes worn; the hair takes the hat |
| `human/hair/hat.ts`, `runtime.ts` | G5 | `hatOverHair`: strands rooted in the crown hidden, cards pressed under the brim or pulled in to the crown; `HairRuntime.setHat` |
| `human/quality.ts` | J6 | `humanWardrobe`, on at every preset |
| `wardrobe/mod.rs`, `hide/` | J1–J3, J6 | `put_on`, `street_rest`, the correctives' accessors, `hide_tuned` |
| `import/pipeline.ts`, `format/registry.json` | J5, J7, review | A bottom's seat; the girth before or after the ICP, the nearer kept; a hat's rim its largest loop; hats sized by their opening where their wall can't be; the depth apart from the width; a shell shoe anchored whole |
| `tools/human/wardrobe/street_pack.mjs`, `street_sheet.mjs` | J6 | The street's dressed variants, in the vertex cache's order; their pictures |
| `apps/sandbox/crowd-bench.ts`, `tools/human/crowd_bench.mjs` | J6 | The dressed crowd by the switch; `--dressed` and `--query` |
| `tools/human/wardrobe/runtime_node.mjs`, `checks/j.mjs` | J1–J7 | The runtime in Node, and the check |

## The check (`docs/adam/wardrobe/phase-j/check.json`)

| Task | Check | Result |
| --- | --- | --- |
| J1 | the same outfit on the same body again fits nothing and gives the same arrays | pass |
| J1 | a ring edited fits nothing (the rings come after the fit, out of the key) | pass |
| J1 | a layer changed fits it and those above it only, the same as a fresh fit of the whole | pass |
| J1 | another body fits every layer (the DNA is in the key) | pass |
| J1 §13.1 | one garment at the editor level ≤ 8 ms, an outfit of six ≤ 40 ms, the near level ≤ 1.5 ms a garment (medians in Node, one thread) | pass |
| J2 | the skinned garments posed by the body's bones and its keys' weights are the worker's pose (the GPU's skin is the editor's) | pass |
| J2 | at most 8 influences a vertex at the editor level, the weights summing to 1 ± 1e-5 | pass |
| J2 | the close level's skin has 4 influences | pass |
| J3 | the outfit's hide made on the body worn (F1's rays) and the records agree; the shoes off shows what only they covered | pass |
| J4 | wear and list; a tee worn where one is takes the first off | pass |
| J4 | remove takes a garment off | pass |
| J4 | under 18 the base layer is worn first and can't be taken off; an adult's jacket is refused | pass |
| J4 | wearing a hat re-fits only the hat | pass |
| J5 | the stance by the heel: the high heels pitch the feet over 20° and lift the hips over 5 cm, the trainers under 5° | pass |
| J5 | the rig's pose in the shoes (withHeel) turns the feet as G3's heel pose does | pass |
| J5 | in the stance every adult shoe stands on the floor (its lowest within 3 mm of it, both sides) | pass |
| J6 | every dressed variant within the street budgets at every level (near 7k, middle 1.6k, far 450) | pass |
| J6 | each file reads back as recorded (counts, the 18 street bones, weights summing to 255, indices and classes in range) | pass |
| J6 | the minors are dressed over the base layer (W12) | pass |
| J6 | each dressed variant carries its shoes' stance for the clip (J5) | pass |
| J6 | prints on 1 in 40 of each sex (W15: the street only, never the default), the hat on 1 in 3 where the kind has one, a suit's jacket in its trousers' cloth | pass |
| J6 | the dressed crowd draws no more than the undressed (no extra draws on the street) and no more triangles | pass |
| J7 | his garments are in the library (the cargo pants, the Air Max, the bucket hat, his three shirts) | pass |
| J7 | his ring edits carried onto the wardrobe's rings by what each ring is; the others listed, a colour-block tee's edit kept for it | pass |
| J7 | what he has off is left out, and its edits listed | pass |
| J7 | fitted on his body, the carried edits move his garments (the pants, the shirt, the hat, the shoes) and the fit takes them without a refit | pass |
| G5 wired | the runtime's fit gives the worn hat's inside (none without a hat); the hair's strands rooted in the crown hidden, the cards inside it or pressed under the rim, the rest as grown (§15 Q3: hide inside, keep below) | pass |

The numbers behind them:

- **J1**: one garment 4.36 ms, an outfit of six 24.01 ms, the near level 1.04 ms a garment.
- **J3**: the outfit's hide is 3268 body triangles on the heavy body, in 143 ms.
- **J5**: the stances are high heels 27.9° and 66 mm, sneakers 3.3° and 33 mm, the fixture shoes 11.9° and 43 mm.
  Every shoe's lowest point is within 0.5 mm of the floor.
- **J6**: 34 variants. Near 5216–6980 triangles, middle 1560, far 430. Prints on 2.49 % of men and 2.58 % of women.
- **G5**: 93 of 1058 scalp roots hidden, 236 card points pulled inside the crown, 221 pressed under the rim.

27 of 27. Re-run with this phase's code: Phase H 29 of 31 and Phase I 16 of 16. Phase H's two fails, H6 (5 of 9 adult
fixtures pass or warn) and H8 (6 of 25 artist garments pass), are its QA on the extreme bodies, unchanged since Phase
H's commit, and are Phase K's matrix.

## Found on the way

1. **The cargo pants rode up 137 mm**, with the waistband over the ribs and the hems on the shins. Their legs are
   near-cylinders round the body's, so the ICP's nearest points slide along them and can't read the height. A bottom
   now has a seat before the ICP:
   - trousers by their hems, a centimetre under the ankles;
   - any bottom's top no higher than the waist.
   The ICP then moves it only across. Clay's hero pack fits the same pants by their waistband and hems.
2. **The dressed crowd cost GPU time at first.** A palette texture fetched a texel per vertex, and the shader carried
   7 extra floats. Now there are four instance colours, 5 floats, and the vertex-cache order (ACMR 0.56–0.79 from
   1.2–1.5). The time added is within noise except ultra at 160×90.
3. **The Bucket Hat's rim was its aglets.** Its 8-vertex drawstring ends were named the rim, so the hair's rule read
   the hat line off them. A hat's rim is now its largest loop.
4. **The Bucket Hat then sat on the top of the head**, with its rim over the scalp. Its crown is 6 cm deep, and its
   wall never wraps the head at the hat line, so the size search found nothing. Searching width and depth jointly found
   a false fit at ×1.44, fooled by the cord and the brim. It is now sized by its opening, as Clay's `dress.py` does:
   - as wide and deep as the head's largest section just over the hat line, with 1 cm of ease;
   - centred on the head (it was 4 cm behind);
   - its crown deepened to bring the opening to the hat line.
   Looked at front, side and back on the average adult and the elderly woman, it sits to the brow.
5. **Re-running Phase H's check found a regression from Phase I.** Phase I's girth step, measured before the ICP,
   widened Phase H's displaced tee by 24 %, leaving it 33 mm off (2.18 mm when Phase H was committed). Phase I's
   commit never re-ran Phase H's check.
   - Measuring after the ICP fixed the tee but turned the slim cargo pants a leg across the other. Seen in their
     pictures, not in any number.
   - Now, where the girth before widens, both orders run and the nearer is kept.
   The tee is back to 2.18 mm, and the cargo pants sit as they did.
6. **Phase I's repose check failed by 13 mm.** That is J5's bend: the shoes' street rest is now bent at the balls for
   their stance, on purpose. The check now compares the shoes with the rest the worker holds, and reports the bend
   apart.
7. **Then the fixture shoes were 2.3 % into the toes in every pose.** The bend raised the shoes' toe box by up to
   13.5 mm for a pitch of 11.9°, but the body's toes stayed flat. Pitching the feet changed nothing: the body and the
   shoe both ride the foot. The street rig has no toes, but the full rig has. `heelToes` turns each `toeN-1` up by the
   pitch, and the editor's pose and the checks send it. The shoes went to 0.00 % at rest, and Phase I's range of
   motion is back to its numbers before the bend.

## Open

- **Integration (Adam Phase 12, on Kobina's go-ahead)**:
  - the overrides of `src/npc/assets.ts`, `materials.ts` and `hero.ts`, `tools/npc/pack_models.py`, and
    `wasm/accra-sim/src/ped.rs` (the stance in the clip);
  - G4's `O_GLASSES`;
  - Clay's own bench and gate.
- **The QA on the extreme bodies.** The hero's garments, and most of the library's bottoms and shoes, fail on strain
  and penetration on the heavy man, the thin woman and the elderly woman (Phase K).
- **Cap 5's visor** isn't seen from the side (Phase K's look-check).
- **Ultra at 160×90** adds 0.35 ms against noise of 0.22 ms: the one bench row over its noise.
