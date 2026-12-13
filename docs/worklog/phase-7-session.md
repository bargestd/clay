# Phase 7 session (20 Nov 2026)

Adam, Phase 7 of `docs/adam/PLAN.md` (materials). It followed Phase 6 under the standing instruction to
chain phases, and answered Kobina's "I'm yet to see the skin texture".
- Clay was read only and never built, run or benchmarked.
- No dependency was added. MakeHuman's skins (CC0) were the template's source, as the PLAN named at Phase 0.
- The 16 faces' migration still waits for Kobina.
- Proof at the end. The decisions are in ADR-0011, with the cost note.

## Built

Committed earlier in the phase (590a029, f2b379f):
- **The skin's tables** (`tools/human/skin.py`, ~70 s): the spectral two-layer model fitted to MakeHuman's 19 skins
  and two anchors (median ΔE 0.44), baked to the 64 × 64 × 8 LUT; the template (melanin and hemoglobin offsets, pores,
  roughness) inverted from the skins; the zones; two detail tiles (young and old); Penner's subsurface table.
- **The skin's shader** (`src/human/skin.ts`) on the stage: the LUT, the template, detail by age, subsurface per light.
- **The face's masks** (`skin-face.png`): the vermilion to hm08's own border loop, the lids' margins measured, the
  liner and its wing, the eyeshadow, the blush; marks (moles, blemishes, age spots, freckles) from one seeded field.
- **Skin mode (K):** Tone (the 2D picker, the sampler) · Detail · Marks · Makeup.

This session:
- **The eyes** (`src/human/eyes.ts`): the iris drawn from the DNA over MakeHuman's eyeball (colour, five patterns,
  the pupil, the limbal ring), the sclera's tint and a baby's blue, the arcus from 55; the tear film on a cornea's
  normal (the catchlight where a cornea's would be, moving with the gaze); the cornea's refraction in the iris's
  lookup; the occlusion toward the corners and under the upper lid; the iris without a shine of its own.
- **The tear meniscus:** the skin's waterline (the liner mask's G in the lining's box) wet: roughness 0.1, clearcoat
  0.9.
- **The teeth:** teeth and gums apart by the texture's redness; the shade with the years (whiter for a child); the
  gums browned by the melanin; the mouth's occlusion by depth and by the cheeks' side, on the shine too.
- **Eyes mode (Y):** the iris's colour (Clay's Color field, seven swatches), its pattern, the pupil, the limbal ring,
  the sclera's tint, what the age does; coming in frames the eyes (a framing of the stage's own, kept through the
  panels' changes). The teeth's shade in Head is live now, with no bake.
- **The look-check** (`tools/human/skin_shots.mjs`): two new sets, eyes (12 shots) and teeth (6), and all nine sets
  run again (47 s): `docs/adam/phase-7/look-*.png`.

## The look-check

| Set | What it shows | Seen |
|---|---|---|
| tones | melanin 0.05 to 1 at 30 | even steps of lightness, no named tones |
| ages | a baby to 80 | a baby's smooth pink skin, an old face's furrows |
| close | cheek and nose at 100 mm, young and old | pores and furrows at life size |
| light | the game's sun at 7, 10 and 17:30 | the subsurface's red at the terminator |
| hands | palms at three tones | the template's lighter palms |
| makeup | a full look at three tones, the eyes and lips close, the side | the vermilion's bow, the liner's wing |
| marks | moles, blemishes, freckles, age spots | each a shift in the LUT |
| eyes | colours, patterns, pupil, sclera, 80, a baby, the side, close, a look | black pupils, the catchlight, the arcus |
| teeth | two tones, shades 0 and 1, 70 and 10 | the years' yellow, the back teeth in shadow |

## Decisions

- **The eyes' frame from the UV, not a centre.** The fitted eyeball is no sphere (11 to 16 mm about any centre), and
  the expressions' eyeball centres exist only once a carry is made; the iris's UV (18.3 UV a metre) and the gaze's
  turn (uEyeR, identity without a carry) give the cornea's normal and the refraction anywhere.
- **The meniscus is the skin's**, from the fetch the skin makes anyway: the waterline is already the liner mask's G
  inside the lining's box.
- **Eyes framed by the stage** (`frame('eyes')`), so a panel's change re-frames to the eyes, not the body.
- **The teeth's shade moved into the shader** (from the material's colour, which tinted the gums too).

## Mistakes and fixes on the way

- **The iris looked missing in the headless shots:** the framing was relative to the face's and far too close
  (the eyeball's edge filled the frame); the eye shots now aim at the eyes' part itself and stop any ease first.
- **The pupil read grey:** the iris had a rough shine of its own reflecting the room; the iris now shines only
  through the tear film.
- **The mouth's occlusion left the back teeth silvery:** three r186 lights the direct specular from
  `specularColorBlended`, which the patch did not scale; it does now (an extreme setting proved the patch wired).
- **A stale carry (Phase 6's, found by the look-check):** a bake that came without the expressions' carry left the
  last character's per-vertex lists on the stage, so idle life's blink drew a 12-year-old's lids and lashes with a
  4-year-old's offsets (dark streaks down the face, one run in two). A carry-less bake now clears the lists, eye flags
  and seal (`clearExprCarry`); the next expression asks for a fresh carry as before. Three full runs clean after.
- **The look-check's yaws added up** from shot to shot (a framing keeps the view's yaw): the makeup set showed the
  back of the head. Each shot starts from the front now.
- **A Python edit failed on a `\t` in a non-raw string** before it wrote anything; done with the Edit tool and raw
  strings.

## Open

- **Scars and vitiligo** need DNA fields. **Milk and mixed teeth** need a second set; alignment waits for it.
- **The occlusion's up is the model's:** right for an upright head; Phase 9's poses want the head bone's frame.
- **The street's levels** (ADR-0011's cost note): per-vertex colour far, 4 fetches mid; measured in Phase 10.
- Known looks: pink blush chalky on deep skin (the colour chosen); blemishes round and alike.
- Carried from Phase 6: the seal's residuals, GPU normals (Phase 10), a baby's cheek fold, lash cards (Phase 8,
  next).

## Clay untouched

Nothing of this session was written to Clay.
- **Clay's HEAD:** `e31b3adc0a3fba4cfa05a500ad883d6803b080c0`, unchanged.
- **`node tools/clay-state.mjs --against=docs/adam/clay-start-state.txt`:** differs only by the untracked files
  recorded at Phase 4 and 5 (Clay's CompactTabbedView work and its worklog); the diff's SHA-256 (`9e54c758…`) and the
  untracked contents' (`b76ef5fb…`) are clay-pin.json's.
- **`npm run check-clay`:** ok; no change in Clay since 06:13:41; no overrides.
