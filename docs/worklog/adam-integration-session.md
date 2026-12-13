# Adam in Clay: the street's people from Adam (6 Dec 2026)

Kobina, 6 Dec 2026: "bring [Adam] into clay ... all NPCs and characters should now come from [Adam].
women can wear any women hairstyle, but for the males limit it to the buzz cut & waves (+/- fade) as well as the dreads
and braids ... police should wear any police attire (police only)." Then: "clothing MUST be [Adam] clothing", "We're
making a AAA game", "don't worry about the download size now. we need to implement streaming and optimistic windowing
for now ... cutting body hair reduces triangle count by a lot. let's turn it off until camera is very close to it."

## What is where

- `adam/` is Adam's own repo, moved in (`mv`) with a symlink at `~/WebstormProjects/clay-human`; its Claude
  project was told. Vite serves its packs and saves through `tools/vite.adam.ts`; its watcher keeps to its sources.
- The toolbox's Human tool opens Adam's window, which replaced the People window.
- Body hair in Adam's stage (`adam/src/editor/human/stage.ts`): drawn only with the camera within 1.2 m of the
  body's box (off again past 1.4 m). Measured in the Human window: Body framing 83,194 triangles (hair off), Face 367,856
  and Hands 349,162 (hair on: 23,722 strands, about 266,000 triangles).

## The street's outfits

- `adam/tools/human/wardrobe/street_pack.mjs --wardrobe` dresses every street body from the whole Wardrobe:
  every top with a bottom of its style, every bottom with a top, every dress, every jacket over a plain tee, the beach
  shirts with shorts; shoes by the outfit's style; caps optional on men's casual tees. Never: undershirts, bikinis,
  bras, briefs. Long skirts and tight long dresses are left out of the walkers (the legs go through them in a walk);
  sports tops only with sports bottoms; crop tops, booty shorts and the like kept off the older bodies. 291 Wardrobe
  outfits plus the police uniforms: 361 dressed variants in 340 s, none over budget.
- `tools/npc/people/adam.py` + `tools/npc/pack_models.py --people` write each outfit to
  `public/data/v1/npc/humans/<body>.<kind>.0.bin` (near level) and `.bin` (middle and far), planar (the attributes one
  after another as the game holds them), and `humans/index.json` (bodies with skeleton, stride, walk, rest joints;
  outfits with their flags, palettes, the police's own colours, the largest level's size).
- Colours: Adam's street palette keys mapped to Clay's palettes (the clothing library's), dyed per person; the
  uniforms keep their own colours. Fabric textures and prints at the near level are not in yet.

## Streaming: the window of slots

- `Quality.humanPeople` slots (Low 8, Medium 12, High 16, Ultra 16; MAX_VARIANT 16). Each slot is one outfit, its
  levels in geometries sized for the largest outfit (`assets.ts loadHumans`); one draw a level in view, one cast shadow.
- `src/npc/outfits.ts` OutfitWindow: fills the slots by ORDER (grown man, grown woman, police, ... older, children,
  teens) before the simulation starts; every 8 s turns one slot over (fetch the next outfit of the same group, then
  stop dressing new people in the slot; once the snapshot says nobody wears it, under a table version at least the
  stopping one, copy the next outfit in and make it live). Gives up after 120 s if someone keeps wearing it.
- Simulation: `ped.rs Slot`, `dress_human` (age and sex from the slot picked; police on foot about one in eighty grown
  people where a police slot is live); `lib.rs set_slots`; `out.rs` H_WEAR (wearers a slot) and H_SLOT_VER.
- Drivers: the most common grown man's and woman's everyday outfit, their own geometry, posed on their bodies' rest
  joints (`driverData` with the index's joints).

## Hair on Adam's heads

- The men's hair slots (`src/hair/slots.ts` SLOT_DEFAULTS): buzz cut, buzz cut with a fade, 360 waves with and without
  a fade, short locs with a fade, a braided fade, freeform locs, two braids with a fade. The women's eight as they were.
  `bun tools/hair/bake.ts` rebakes hair.bin after a change there.
- The first look in the game (r2) had every style floating off Adam's heads (on a child half a metre over the
  head) and no hair painted on the scalp: the cards and the scalp map are grown on the Sketchfab heads, and only the
  built (rig) heads were fitted onto them. Now each Adam body's head is measured in the pack (`pack_models.py`, the
  skin wholly on the head bone at the middle level, as the other heads were: crown, width, depth) and put on its
  sex's style head (humans/index.json `fit`, read by `src/hair/scalp.ts` `setSkelFits`), each axis its own scale (an Adam
  head is deeper for its width: 1.18–1.25 against the Sketchfab heads' 1.08 and 1.14). The cards (`street.ts`
  skelUnfit) and the scalp paint (`materials.ts` skelFit) use it by skeleton; the Sketchfab head morph is skipped for
  them; a woman is told by her style (the upper eight), as Adam's people have no face number.
- The shoes' lift: Adam bakes each outfit's shoe stance into it, the hips raised 13 to 44 mm on one body (flat
  trainers against heeled shoes). Fitted to one skeleton, the hair would sit 3 cm off on some outfits, so the lift is
  no longer put into the vertices (`adam.py _stance`): each outfit has its `lift`, the slot table carries it
  (SLOT_F 18), and the simulation draws the wearer that much higher (`out.rs`), body and hair together.

- The head's shape: the fit puts the crown on the crown and matches the width and depth, but an Adam head is its own
  shape. Measured (ray from the scalp maps' centre to each head, every card vertex), on man-1 four in five of the buzz
  cut's short hairs over the top of the head were under his skin, 2.6 mm at the middle and 8 mm at the most: the "bald
  crown" the r4 shots showed (the scalp paint was there: a debug colour showed the whole crown covered). So
  `tools/npc/people/scalpfit.py` measures, per body, how far out its fitted scalp lies from the style head's in each
  direction (the style head walked out along its distance field as `tools/hair/bake.ts scalpCover` does; the body's
  near-level head skin by rays), a 64 x 64 octahedral map a byte a direction (0.2 mm steps), in humans/index.json `dr`
  with `fit`; `src/hair/scalp.ts skelOnto` moves each card out or in along its direction by it (full within 17 cm of
  the centre, none past 25 cm, so long hair hanging clear keeps its fall). Under the jaw, the mouth and the neck the two
  heads meet different things (5 to 11 cm apart), so there the scalp's values are grown in. After it, every body's cards
  sit on its scalp as they sit on their own style head:

| body | crown y | width | depth | scalp from style head, mm (p5 / p50 / p95) |
|---|---|---|---|---|
| man-1 | 1.809 | 0.179 | 0.220 | -10.4 / 1.9 / 9.0 |
| man-2 | 1.687 | 0.171 | 0.211 | -9.7 / 1.9 / 8.9 |
| older-man | 1.727 | 0.171 | 0.212 | -8.9 / 2.4 / 8.8 |
| teen-boy | 1.692 | 0.183 | 0.221 | -10.9 / 2.2 / 9.9 |
| boy | 1.331 | 0.171 | 0.199 | -15.4 / 1.8 / 11.0 |
| woman | 1.651 | 0.168 | 0.202 | -9.9 / 4.7 / 10.5 |
| older-woman-1 | 1.592 | 0.162 | 0.195 | -11.7 / 4.9 / 11.0 |
| older-woman-2 | 1.639 | 0.165 | 0.200 | -11.6 / 5.0 / 10.9 |
| teen-girl | 1.645 | 0.177 | 0.213 | -5.7 / 5.1 / 11.3 |
| girl | 1.348 | 0.169 | 0.199 | -7.2 / 5.5 / 12.3 |

| style (top of the head) | under the skin, own style head | Adam before | Adam after |
|---|---|---|---|
| buzz cut (man-1) | 20% | 80% | 19% |
| 360 waves (man-1) | 19% | 78% | 19% |
| short locs (man-1) | 15% | 41% | 15% |
| feed-in cornrows (woman) | 17% | 84% | 17% |
| afro puff (woman) | 3% | 48% | 3% |

  (A fifth of a short style's points are under the skin on its own head too: the roots are planted.)
- The live hair pack is level of detail 0 (Kobina's trial): rebake with `bun tools/hair/bake.ts --lod=0`; the default
  writes level 3.

## What the r5 look found on the heads, and what was done

- The men's hairline: a plain buzz cut's front sat 9.2 cm over the eyes (7 cm over the brows), the temples bare: it read
  as receding on every man. The cards are grown on the Sketchfab man's head with his hairline raised 16 mm for that
  head's short face (`src/hair/slots.ts` HEAD_FIT); Adam's faces are not short. Half the raise (8 mm: the buzz cut's
  front 8.1 cm over the eyes) still read as receding in the game (r6), so the man's hairline is his reference head's as
  drawn, as the woman's is: the buzz cut's front 7.2 cm over the eyes, the waves' 7.1, about 5 cm over the brows
  (`cardfront.py`, the lowest front card point on the middle line). hair.bin rebaked (`bun tools/hair/bake.ts --lod=0`):
  516,576 triangles (502,674 before: more scalp to cover), 19.8 MB.
- Thin short hair: the scalp map is the share of the skin the cards' footprints cover, 0.5 to 0.6 on top of a buzz cut,
  so dark skin showed between the hairs. The paint is now 1 - (1 - share)^2.5 (`src/hair/scalp.ts hairScalp`): 0.55
  paints 0.86, 0.3 paints 0.59, 0.1 paints 0.23.
- Grey hair as salt: a strand was wholly white (0.72) or wholly its colour, 55% of them white, and a grey bun at a metre
  was black and white noise. Each strand is now its own share of grey (none to all, the mean the colour's grey share),
  the white a softer 0.6, and where a pixel covers several strands their mean (`src/hair/street.ts`, by the atlas's mip).
- The eyes: the pack gives an eye two classes per vertex (its front within 32 degrees dark, the rest white) on an
  eyeball of 81 vertices: a glassy blue-grey disc in a bright ring, no iris, no pupil. `src/npc/eyes.ts` draws the iris
  per pixel as Adam's own eyes do (`adam/src/human/eyes.ts`: 5.85 mm across, dark brown with fibres, the
  collarette, the limbal ring, the pupil, the sclera's occlusion under the lid and in the corners), round each body's
  eyeball centre (humans/index.json `eyes`: `scalpfit.eyes`, a sphere fitted to each eye's whites, within 0.65 mm on
  every body), the gaze straight ahead. The ball wet (roughness 0.3, the iris 0.12), its top, bottom and corners darker
  and shining less (the lids cast no shadow this small: at a grazing angle the ball's lower edge was a white line).
- The lashes: Adam's are strips cut out by a texture; drawn whole and black they were a band over each eye and a bag
  under it. They are a darker line of the lid now (the upper 0.42 of the skin, the lower 0.8), matt.
- The mouth: a pale line between the lips on most faces at a metre. Not a hole (no open edge round any mouth): the
  inside of the mouth is skin no light reaches (its occlusion 0), and skin is never shaded under half. The inside (skin,
  occlusion under 24, 4 to 10 cm under the eyes, behind the lips' front) is a dark red now, shaded 0.25.

## Other faults the first look found, and what was done

- Eyes: Adam's eye whites were the knit's white (0.72), lit dots at a few metres. Its WHITE class is the eyes'
  alone (street_pack.mjs), so `adam.py` maps it to SCLERA, the softer white the Sketchfab people's eyes have.
- Shoes: the grown people's trainers (MakeHuman sneakers) tore open where the foot bent: their levels are loose
  panels, 945 open edges at the near level (1,217 at the close). `street_pack.mjs` ADULT trainers are now the Airmax
  model (bought, Clay's models/: closed, 300 triangles at the near level). The children's fixture shoes were closed.
- Caps: Adam's civilian cap (artist/cap-5) was fitted over its own hair: 6 cm over the bare crown, and drawn at the
  near level alone, so it came off at the middle level's edge. Civilians wear no cap on the street for now
  (`outfits.ts`: the hat flag only on the police). The police caps sit 1.7 cm over the crown; `adam.py` carries
  them to the middle level.
- The older man's stoop is the game's walkOld clip (Mixamo, as the Sketchfab old men had it), retargeted as theirs.

## Perf (6 Dec 2026)

`node tools/npc/lifeprof.mjs --base=http://127.0.0.1:5271/ --poses=kerb-up,people-zoom,junction-eye --q=<preset> --rounds=3
--extra="qset=sounds:0,engineVoices:0,sfxVoices:0[,humanPeople:0]"`: street life on minus off, uncapped, median of 3 x 240
frames, M3 Pro, Chromium, one page a value run A (Adam, the preset's slots), B (`humanPeople:0`, the old people), A
again, the same build (eyes, hair and paint changes in). The Adam people cost what the old people did:

| preset (viewport) | pose | Adam A1 / A2 | old people B | frame, life on |
|---|---|---|---|---|
| High (1920 x 1080) | kerb-up | +1.31 / +1.19 ms | +1.20 | 12.3 to 12.4 ms |
| | people-zoom | +1.50 / +1.55 | +1.57 | 12.1 |
| | junction-eye | +0.52 / +0.54 | +0.60 | 9.1 |
| Medium (1600 x 900) | kerb-up | +0.13 / +0.17 | +0.17 | 3.0 |
| | people-zoom | +0.16 / +0.14 | +0.14 | 3.0 to 3.2 |
| | junction-eye | +0.16 / +0.15 | +0.18 | 3.0 |
| Low (412 x 915, 2.6x) | all three | -0.08 to +0.15 | -0.15 to -0.01 | 1.6 to 2.4 (noise) |

On High the Adam people add about 85 draws (551 against 465 at kerb-up) and 0.4 to 0.6 M triangles at the same frame
time; Medium and Low the same draws within 5. hair.bin 516,576 triangles (+3% with the lower hairline). The eyes: a
compare a vertex, about forty operations an eye pixel. Not measured: the bench flight (the people are not in its aerial
frames), other hardware.

## Still wrong after r8 (the full ring shot again after every fix: r6, r7, r8)

- The faces crease: thin light lines on foreheads and cheeks, hard folds from the nose to the mouth. Not the shadows
  and not the AO (both switched off: still there). Adam's near level has about 630 triangles in the face and the full
  mesh's normals, which stray from the triangles by 23 degrees at the median and up to 108: the shading folds at the
  triangle edges. The fix is a denser near level from Adam's pack (its decimation budget), Kobina's to trade.
- The clothes are as facetted (a whole outfit about 6,000 triangles at the near level); a yoke tee's shoulder seams show
  as dark triangles.
- Two people near each other often wear the same outfit (16 slots on High).
- Skin seen at a grazing angle (jaw, cheek's edge) has a cold grey-blue sheen of the sky.
- The upper lash line reads as eyeliner on the men (0.42 of the skin).
- A plain buzz cut in shade reads as a smooth black cap from the side.
- The shot tool misses a head when a wall, pole or car stands in front of it (s09 r6, s00/s13/s15 r7).

## Open

- Adam's HairPanel filtered by sex.

## 6 Dec, the Adam crowd sandbox (adam/apps/sandbox/crowd.html, :5290)

Kobina: "make a sandbox/playground of crowd of [Adam] first let me see." Ten people at the street pack's close
level, drawn by Adam's own modules (look.ts, skin.ts, eyes.ts, hair runtime, the Wardrobe's view.ts), nothing of
theirs re-made. Open at http://127.0.0.1:5290/crowd.html (the server answers on 127.0.0.1 only); `?still=1` a line-up.

Look check (scratch shooter crowdshoot.mjs: each person alone, front/back/side/face/three-quarter/waist back/feet/
from below, and the crowd from five sides) found and fixed:
- The close level's garments torn (a teen's shorts in flaps over her tee at the back, ragged hems): the street pack ran
  the near level's inner removal and 2 cm sink on it. Now the close level is Adam's close level as fitted, every
  garment triangle, and the body hidden by the editor's own hide (`f.hide(0)`, not STREET_HIDE). street_pack.mjs,
  `coverClose` and `lname === 'close'` in the removal loop. Adam's own fit of the outfit (scratch fitref.mjs, the
  Wardrobe's node renderer) was the reference.
- One shoe of each pair brown: Adam's importer gave the main tint slot to the larger upper only. Fixed in
  src/human/wardrobe/import/pipeline.ts (a material of the main's name takes the main slot) and the one field added
  to fixture/{adult,teen,child,infant}/shoes/garment.json (public/data, not in git).
- The optional cap left off in the crowd: Adam tucks the hair under a hat by the fit's hatVolume
  (HumanHair.setHat), which the pack does not carry yet.

Still open (seen, not fixed): a tucked shirt pokes through the trousers at the waistband and the seat (in Adam's own fit too); a shorts hem notch at the inner leg; the minors' grey knit seen at the crotch from behind;
thumbnails bright white; girls' braid slots read as a high, thin hairline (not yet compared with Adam's stage);
fabric maps sampled plainly by repeat (the no-tiling rule); garment fold rings and wrinkles off; skin and iris DNA picks
are the sandbox's own within Adam's DNA; only these ten outfits repacked to HDRS v2.

Kobina, same evening: "why are you making new clothing. the clay one works with no issues." The crowd page took Adam's garments through the street pack, a close level of mine, and its own mesh assembly, instead of dressing people
the way Adam's editor does (the Wardrobe's fit worker, GarmentView). The importer change and the four shoe files
were put back as they were (pipeline.ts is the committed file again). The crowd page and the street pack's close level
are mine and wait on his word.

## 6 Dec, 23:40: tonight's cloth code reverted (Kobina: "i don't need those stupid cloth code changes; it doesn't even work. remove them. if the change was made tonight, revert it. the only working clothes code is from [Adam].")

In Adam (its own git; nothing committed):
- `src/editor/human/stage.ts` back to its committed state, except the body hair shown only up close (BODY_HAIR_ON/OFF,
  Kobina's ask, not cloth), which was kept. `src/human/look.ts` (the skin and wrinkle materials moved out of the stage
  for the crowd) deleted.
- `src/editor/human/wardrobe/view.ts` back to its committed state (garmentMaterials, fabricTexture and styleGarment were
  taken out of GarmentView for the crowd).
- The crowd sandbox removed: `apps/sandbox/crowd.ts`, `crowd.html`, `walk.ts`; `apps/sandbox/crowd-bench.ts` back to its
  committed state. A stray `adam/private/tmp/...` folder of screenshots deleted.
- Checked: `npm run typecheck` clean in Adam; the Adam window (:5290/human.html) loads with no console errors and
  its Wardrobe fits and draws a sweatshirt (1 garment fitted in 281 ms). Nothing was saved.
- Copies of everything removed: the session scratchpad, revert-cloth-6dec/ (temporary).

Still in place from tonight, waiting on Kobina's word: the street pack's close level (`tools/human/wardrobe/street_pack.mjs`,
`src/human/wardrobe/runtime/dressed.ts`, every packed outfit since ~19:20, `docs/adam/wardrobe/phase-j/street-partial.json`)
and the game's own fabric shading built on it (`src/npc/materials.ts` DM_CLOTH_FABRIC/DM_CLOTH_NORMAL, `tools/npc/people/adam.py`
fabric_table, the people pack built at 22:04).

Asked the same evening whether Adam can spawn a dressed, groomed person from a DNA with one call: no. The person is put
together only inside the editor's viewport (`HumanStage`), the DNA's wiring is the editor's store (`model.ts`), and the
clothes are drawn by `src/editor/human/wardrobe/` (driver.ts reads the editor's panels). Plan proposed: move (not rewrite)
the person out of HumanStage into the library, and a `spawnHuman(dna, { renderer })`; waiting on his go-ahead.

## 7 Dec: Adam as a library, and the street-life playground

Kobina: "calling a function and passing it all the appropriate data should spawn a human with clothing and everything a
human has that clay provides ... decouple those things", and "revert the nonsense done in [Adam] and let's focus on making
it the library it's supposed to be and build the play ground for street life and crowds for me to see."

Moved, not rewritten (in Adam, its own git; nothing committed). The window draws the same person from the same code:
- `src/human/figure.ts` HumanFigure: the person half of the window's HumanStage (body, look, face parts, hair, base
  layer, expressions, levels, poses). The window's stage is now this figure plus its viewport.
- `src/human/person.ts`: the look from the DNA, which was the window's store, `model.ts`. `src/human/rig/posed.ts`: the
  posed head's frame, which was the poser's.
- `src/human/wardrobe/dress.ts`: the outfit as worn, which was the Wardrobe driver's. Also `runtime/liveCloth.ts` and
  `runtime/pins.ts`.
- `src/human/wardrobe/shoes/placed.ts` and `jewellery/placed.ts` (plus `jewellery/rest.ts`, which was
  `editor/human/wardrobe/jewelleryRest.ts`): each one's library class holds the state, and the editor's subclass syncs
  it to the window's store.
- The face's clips (cycle, talk) moved from `editor/human/expr.ts` into `src/human/expressions.ts`, beside idle life and
  the asked weights. The window's ExprDriver imports them.
- `src/human/spawn.ts`: `HumanKit.load()`, then `kit.spawn(dna, { level, id })` gives a `Human`. It has `object`,
  `play(clip)`, `update(dt)`, `setFace({ preset, viseme, arkit, clip, idle })`, `setLevel` and `dispose`. It bakes
  with the face carry, dresses (garments, shoes, jewellery), and grooms (hair).

Checked: the window is pixel-identical before and after the moves (body and face: 0 px differ; feet: 5 of 609,000 px).
The window and a spawned person give the same face (parity pb/) and the same jewellery (pc/, the chain identical).

The playground: `adam/apps/sandbox/street-life.html`, `?people=N&seed=S&level=editor|close|...`.
- It runs on the no-reload server `Adam-street` (.claude/launch.json, :5292, HMR=0). Other sessions' edits had
  been reloading the page mid-run on :5290, which Kobina saw as "an infinite loop".
- Pairs stand facing each other and take turns:
  - The talker plays talk or talk2 for 1 to 2 clips, and the listener plays listen or one of the idles. No clip plays
    twice in a row.
  - At the handover, the listener's mouth starts at once, and its body finishes the clip it is in. This fixed a
    twitch where a clip was cut 0.5 s in.
  - People standing alone go round the five idles.
- Walkers go round a ring and steer round anyone within 2.4 m ahead, keeping 0.85 m to the side.
  - Over 40 s, the closest a walker came to anyone was 0.85 m, and no frame was under 0.55 m.
- Everyone has idle face life (blinks, saccades, breathing) and seeded jewellery:
  - Earrings for 75% of women, a bracelet for 20%.
  - A chain for 30% of men and 45% of women, a ring for 35% and 50%.
  - Yellow gold 70% of the time.
- There is no control panel yet: only the URL parameters and orbit and zoom.
- The standing clips' hands, shot front and side at four moments each (scratch `cl2/`):
  - Fine: idle, idleShift, talk and talk2.
  - Wrong, so taken out of the playground's sets:
    - idleHip: the hand floats beside the hip with the fingers spread; from the side it is in front of the belly.
    - listen: wrists crossed in front, fingers spread flat.
    - idleCrossed: hands stick out flat beside the crossed arms instead of tucking under them.
    - idlePockets: hands flat on the front of the thighs.
  - The cause is that Clay's clips are on the people skeleton (`src/npc/pose.ts` BONES, 18 bones, no fingers). The
    fingers stay at the body's rest whatever the clip means. Adam's rig has curl and spread controls for the fingers
    (controller.ts blendPose), but no clip sets them.

Perf, vsync-capped, 6 people at 'close' (not the gate's uncapped measure; that is still to take):
- Main thread 2.6 to 5 ms; the rigs 1.1 to 1.7 ms of it.
- Workers, per person: body pose 3 to 8.8 ms, clothes 2.5 to 8 ms.
- 152 to 174 draws; 2.0 to 2.3 M triangles with the jewellery (0.67 to 1.49 M without it).
- A spawn takes about 3.2 s a person (1.6 s before the jewellery).

Seen, not fixed:
- Holes in a skirt when walking, on a spawned person at 'close' only. The window at 'close' is clean, and so is a
  spawned person at 'editor'. One suspect: spawn sets the level before the first bake, the window after it. Untested;
  waiting on Kobina.
- Braids pass through a jacket: Adam has no hair-cloth collision, so the window does the same.
- Solid black triangles on the trousers at the hip, in the clips that move the arms (talk, talk2, listen). They show
  on a spawned person at 'close' (the clip shots) and stay once they appear. Not a hole through to the body. Most
  likely the same fault as the skirt holes.

## 7 Dec: Adam moved into Clay (Phase 12), and the playground's panel

Kobina: "yes bring [Adam] fully into clay". This is PROMPT.md's Phase 12. Adam's folders now sit in Clay at the
same paths, so it is no longer a separate repo that reads Clay:
- Code: `src/human/*`, `apps/sandbox/*`, `tools/human/*`, `tools/hair/*`, `wasm/accra-human`, `docs/adam/`.
- `tools/clay.mjs`: `clay()` and `here()` now both mean Clay's root, so Adam's tools run as they did.
- Its TS imports are relative now; the `@clay/*` alias is gone from the code. Node tools still take `@clay/` through
  `tools/human/ts_hooks.mjs`.
- Its dev pages run on Clay's own config: `tools/vite.human.config.ts` (Clay's vite config, root `apps/sandbox`), so a
  page is still `/street-life.html`. `tools/sandbox-server.mjs` serves its packs and the Wardrobe's saves, in Clay's
  dev server through `tools/vite.adam.ts`.
- Fix after the move: `src/human/hair/runtime.ts` had a hard-coded `../../../clay/` link to the hair textures
  ("hair: [object Event]"). It now points at `tools/hair/vendor/public/textures/`.
- `adam/` is still there, with its own `.git` history, its `.claude` worktrees and the retired tools. It is not
  deleted: that is Kobina's call, as is whether its history is folded into Clay's.
- Checked after the move: Clay's `tsc` passes over all 160 Adam source files; the playground runs from the new
  place (hair, walkers' clearance 0.86 m); the window opens clean with a whole person; the accra-human crate builds.
- Not yet checked after the move: the game's own street people (`src/npc/assets.ts`), the editor's Human window on
  :5173, the `tools/human` scripts, the Python tools on the new paths.
- Still open from Phase 12: `src/human/quality.ts` into `src/core/quality.ts`; game credits for the CC BY sources;
  the main character as DNA; the bench at every preset; CLAUDE.md's Adam rule paths.

The playground's panel (Kobina: "I want to see the playground with controls"). `apps/sandbox/street-panel.tsx`, in the
physics playgrounds' style (the car editor's glass, Clay's panel items). `?panel=0` hides it for the shot tools.
- Crowd: walking 0 to 30, talking pairs 0 to 6, level, jewellery, seed and New people. A change adds or takes away
  people one at a time. A new seed, level or jewellery setting makes everyone again, and anyone still being made for
  the old crowd is thrown away. A person that fails to spawn stops the filling, so it never spawns in a loop.
- Life: held, a step of a 60th of a second, speed 0.1 to 2×, steering on or off, the room kept (0.4 to 1.6 m), sun
  shadows, the faces' idle life.
- Camera: free, or carried with the picked person from behind, in front, either side or at the face.
- Person: a click picks them (an orange ring at their feet). The panel shows who they are, what they wear, what they
  are doing and the clip. They can be held to any clip, then sent back to the street. Their face can be set: an
  expression at an intensity, and the mouth still, talking or going through the expressions.
- Read-out: the frame, the main thread, the workers, draws, triangles, and the time to make a person.
- Settings are kept in the browser; the URL's `?people`, `?level` and `?seed` override them.

## 7 Dec: `adam/` removed (Kobina: "delete when you find nothing's lost / broken")

Checked before it went:
- Code: every one of Adam's 582 committed files (src, apps, tools/human, wasm/accra-human) was compared with
  Clay's copy. 480 are byte-identical, 44 differ only in import paths, and 8 moved into `src/human/wardrobe/look/`. The
  other 50 differ in code. They are of three kinds: the library work of 7 Dec (the window's code moved into
  `src/human`; 98 to 100% of each file's lines found in Clay), other sessions' uncommitted work from before the move, and
  the tools' one-line `clay.mjs` path.
- Saved characters: the sandbox's `data/edits/world.overlay.json` held none.
- The lips pack (`lips_lite.zip`, 98 MB with its unpacked folder) is already in Clay's
  `.cache/sources/lips-lite-todor-nikolov/download/` with the same SHA-256, and the folder is that zip unpacked.
- Credits: all of its ATTRIBUTION.md is in Clay's, except the header about merging it.
- Launch entries: its sandbox ports (5290, and 5292 without hot reload) are in Clay's `.claude/launch.json`.
- Two stray check sheets, `-` and `fit-some.png`: tool output, not work.
- Its six worktrees had nothing uncommitted. Three branches hold commits that never reached its main, so they are not
  in Clay either: the minors' base layer edge and neckline (c478a56, 99340a4, 27 Nov) and own correctives for a bare
  armhole (d3fa5ce, 28 Nov). They are kept in the bundle.

Kept: its whole git history (every branch, verified) in `~/WebstormProjects/clay-human-history/clay-human.bundle`, with
`uncommitted-leftovers.patch` for the repo files left behind (its own config). The folder went to the Trash as
`Adam-7dec2026`, and the old link `~/WebstormProjects/clay-human` as `clay-human-link-7dec2026`.

Found broken while checking, and caused by the folder: its links back to Clay's root (`adam/clay` and
`.claude/worktrees/accra-above-1-files`) let Vite's dependency scan walk the whole project a second time. A Clay dev
server started on it bundled React twice ("Invalid hook call"), and the editor crashed on load. Clay's dependency cache
(`node_modules/.vite/deps`) was rebuilt clean after the folder went: 27 dependencies, none through the old path. The
:5173 server Kobina started on 6 Dec keeps its old dependency files in memory until it is restarted.

Adam in Clay's own editor after the removal (a fresh Clay dev server, writes blocked by the test so nothing was
written):
- The Assets panel's Open Adam button opens the window, and a new character bakes in 95 ms.
- Presets, Body, Head, Skin, Eyes, Hair, Body hair, Wardrobe, Rig, Pose and Anim open from their buttons. Expr, Levels
  and Export were set directly. No errors and no failed requests in any of them.
- Weight was changed from the keyboard (0.50 to 0.55) and undone a step.
- Save's world-edits write carried `human-1 "Character 1"` with the edited weight.
- `tsc` is clean, and the playground server still serves its pages and the human pack.
- Not covered: Clay's `editor.snapshot()` does not run the modules' save hooks, so it shows no characters; the real
  Save does. The :5173 server Kobina started on 6 Dec still crashes on opening the editor until it is restarted.

## 7 Dec: the three commits that never reached Adam's main (Kobina: "Yes, bring them in")

- c478a56 (27 Nov, `tools/human/contract.mjs`) and 99340a4 (27 Nov, `src/human/baseLayer.ts` and ADR-0012's base-layer
  paragraph) were applied from the bundle with `git apply`. The three files are byte-identical to Adam's own
  versions after those commits. `node tools/human/contract.mjs` was run afterwards. Only the base layer's field bytes
  changed in `contract.bin`, plus its hash in `contract.json`; labels, landmarks and sockets are the same. Its check
  holds the drawn edge to its curves: 1.5 mm (it fails over 2.5). The old pair is kept in the scratchpad.
- d3fa5ce (28 Nov, own correctives for a bare armhole) was already in Clay. Its content landed in Adam's main as
  part of 7385a21 (29 Nov), so its cherry-pick is empty: `ARM_FIGURES` (import_ctx.mjs) and `bareArmholes`
  (pipeline.ts) are there.
- Found while checking and fixed: five tools still imported the Wardrobe's library from `src/editor/human/wardrobe/`,
  where it was before the library work of 7 Dec moved it to `src/human/wardrobe/look/`. They are wardrobe/checks/i.mjs,
  wardrobe/runtime_node.mjs and bespoke/checks/0.mjs, plus comments in library.mjs, library_files.mjs, checks/3.mjs and
  format/versions.ts. Every relative import in tools/human and apps/sandbox now resolves.
- Checks: `tsc` is clean, and the wardrobe's I check passes 15 of 15. In it, I3 is 5 of 5: the children's garments go
  over the new layer 0.00 % inside it. The check's own output in docs/adam/wardrobe/phase-i was put back as it was.
- Look, in the Adam window (sandbox `human.html`), before and after: eight children in the base layer alone, from
  front, three-quarter, side and back. They were 3 (boy), 8 (girl, boy), 14 (girl, heavy boy) and 17 (girl, muscular
  boy, thin girl). Fixed: the ragged V neckline with notches is a smooth scoop, front and back. The armholes and straps
  are clean curves. The strap from the side no longer breaks, and the dark sliver under it is gone. Left: the hem has
  steps of 2–4 mm and a small hook where it meets the inner thigh. These commits left the hem as it was, and it was
  more ragged before. A dark patch on the 3-year-old's shorts from the three-quarter and side views is the same before
  and after; it looks like his hand's shadow (not checked further).
- Perf. In the game, nothing changes until the street pack (`tools/human/wardrobe/street_pack.mjs`) is run again; the
  street's children carry the old layer until then. Its triangle count a level does not change: the layer is made from
  the level's own triangles. In the window and in the library (`HumanKit.spawn`), `BaseLayerShape` runs on the main
  thread at each bake, and for a child at each posed frame. On the base mesh in Node, new against old (25 runs, M3
  Pro), its apply takes 4.8 ms against 4.4 ms (+0.4 ms), and its make takes 3.3–3.8 ms against 2.6–3.0 ms, once. In
  the page, on the editor level's 21,049 vertices, the reshape takes 4.6–4.9 ms (median). A child is posed through it
  only in the window's Anim mode and by a child spawned through HumanKit; the playground spawns adults only. A child at
  4.8 ms on the main thread every posed frame would not fit the game's frame. It belongs in the body worker (or Rust)
  before children are spawned that way.

## 7 Dec: the crowd's perf, step by step (Kobina: "at 19 people the machine was struggling")

The research and the plan are in `docs/adam/research/crowds/` (README: the eight levels, what degrades part by
part, the order of work). The playground is measured by `tools/human/street_bench.mjs` (headless Chromium, ANGLE Metal,
uncapped, each case a page of its own, loaded in order and again in reverse, 3 rounds of 240 frames;
`--variants='a;b'` runs the same build switched both ways, interleaved; `--camera=` puts the free camera somewhere;
`--profile` writes a main-thread profile). Results in `docs/perf/2026-12-07-street19-*.json`.

### Before (docs/perf/2026-12-07-street19-before.json, -diag.json)

19 people at near, 1280x720: 25 ms a frame median (40 fps), 31.5 ms p99. At close: 21 ms, 52 ms p99, 95 workers,
1.1 GB of heap, 84 s to make. The main thread was busy all the time: 25.7 ms of work a frame, of which only 7 ms in the
frame's own callback; the rest in the replies from the body workers: the base layer's shape (37 %), the placed shoes'
press and hide (22 %), the skin's bounds (8 %). Not pixels: 640x360 was no faster.

### 1. Each pose finished in its person's body worker (src/human/finish.ts)

- `PoseFinisher` in the body worker (worker.ts 'finish', then each 'pose') runs the page's own functions on the posed
  skin: `shoeMaps` and `pressFeet` (shoes/shoe.ts, split out of PlacedShoes' `place`), `shapeOver` (baseLayer.ts, out of
  the figure's `shapeBaseLayer`), and three's bounds' rule (`bounds`). Its setups (`ShoePress`, `LayerShapeSetup`) are
  sent by the Human when their versions change (`pressVersion`, `layerVersion`), ahead of the pose, as the worker
  answers in order. Each pose says which versions it was finished with; one finished with an old one (the outfit
  changed while it was in flight) is shaped again on the page, or for the shoes drawn as it came (the press is
  additive and cannot be undone). The layer's arrays are swapped into the attributes, not copied.
- `SpawnOptions.finish` (default on); `?finish=0` on the playground for the A/B. The Adam window never asks for
  it: the window's poses are finished on its page as before.
- Same picture: `tools/human/finish_check.mjs` makes three adults in placed shoes and a child in the base layer, held,
  stepped 24 frames through a walk, at near and close, finishing in the worker and on the page, shot from the front,
  the side and the feet: 0 pixels differ in every pair (the read-out hidden).
- Measured (docs/perf/2026-12-07-street19-finish-ab.json, same build, interleaved):

  | 19 people, 1280x720 | on the page | in the workers |
  |---|---|---|
  | near: frame median / p99 | 26.8 / 34.3 ms | 8.7 / 15.9 ms |
  | near: main thread's work a frame (all its tasks) | 25.5 ms | 9.0 ms |
  | near: body worker a pose | 1.7-3.1 ms | 4.9-5.2 ms |
  | close: frame median / p99 | 19.4 / 47.3 ms | 12.0 / 47.0 ms |
  | close: main thread's work a frame | 20.5 ms | 14.4 ms |
  | close: body worker a pose | 3.2-3.3 ms | 11-25 ms |

  The heap reads higher (near 690 to 850 MB): three times the poses a second, each with new arrays. Close's p99 is the
  live cloth's (19 people in live cloth on 95 workers), the same both ways.

### 2. Children grey from head to foot at the street levels (figure.ts levelGeometry)

Found in the finish check's shots: every child made at a street level (near, middle, far, close) after the first
person of a page was grey all over, face, hands and legs: the minors' knit covered the whole body (6,300 of 7,080
triangles at near). The levels' layer picks its triangles by `hemField`, each vertex's distance to the hem, measured on
the positions on show. The contract (`loadBase`) is fetched once a page; from the second person on it is cached and
came before the body's first bake, so the hem was measured on a body still all 0: every vertex on the hem, every
triangle in the layer. Adults recover (their pants' cover rebuilds the layer after the fit); children did not.
Fixed in Adam: the hem is measured on the rest bake (`restBase`), and `setBase` makes the levels' layer again
when the bake it was measured on is not this one (`hemRest`). After: 1,540-1,580 triangles at near, 220-230 at middle,
120 at far, 3,390-3,470 at close; ages 5, 9, 12, 17 and 43 shot at the four levels, front and back
(scratchpad ages-after-*.png): the skin is right at every age and level.

### 3. Nothing for people out of view (spawn.ts Human.see, crowdView)

- `crowdView(camera, sun)` once a frame (the frustum, the sun's way); `h.see(view)` before each `h.update`. A person is
  in view if a sphere of 1.3 m round its middle is (room for a frame's turn), or the sphere round its shadow's way to
  the ground (along the sun, at most 12 m) is. Out of view: not posed, its clothes not posed, its root's `visible` off
  (no draw, no shadow), its face not weighed, its rig stepped one frame in four by the time owed (where a walker goes
  is its clip's). Back in view it shows once a pose asked since has landed (never in the pose it left in). A person in
  live cloth is posed and its cloth stepped out of view too, only not drawn: its cloth carried from a pose long gone
  would tangle.
- The playground calls it (`?cull=0` for the A/B) and its read-out says how many are in view.
- Checked (scratchpad cullcheck.mjs, cull-*.png): the plaza view 18 of 19 in view (the 19th behind the camera), a
  shadow from a person off the right edge still drawn; turned right 1, behind 0, along the edge 1; turned back, all
  shown within a few frames (the last about 100 ms, its pose).
- Measured (same build, `?cull=1` and `?cull=0` interleaved, near, 1280x720):

  | 19 people at near | culling off | culling on |
  |---|---|---|
  | the plaza view (18 or 19 in view): frame median / p99 | 8.49 / 15.8 ms | 8.22 / 14.4 ms |
  | turned right (1 in view): frame median / p99 | 8.28 / 15.2 ms | 0.82 / 4.8 ms |
  | turned right: main thread's work a frame | 8.65 ms | 1.49 ms |

  (docs/perf/2026-12-07-street19-cull-ab-plaza.json, -turned.json). One frame of 72 ms in the turned run with culling
  on (its p99 4.8 ms): not looked into.

### 4. One set of textures for everyone (skin.ts skinPack, figure.ts wrinklePack and partMap)

Each person made its own copies of the pack's skin textures (template, even, face, zones, the two details, the lips'
detail and field, the LUT, the SSS table), the wrinkles' 2048 atlas and the face parts' maps (eyes, teeth, tongue,
lashes), the same for everyone: 45 MB of GPU memory a person with mips (template, face and even 5.3 MB each, the
wrinkles 21.3 MB). They are now loaded once a page per pack and shared, marked (`shared`) so that a person's dispose
never frees them (`disposeOwn`). The lips are measured on the face's pixels once a page, not once a person.
- Same picture: `holdshots.mjs` (scratchpad) made four people one after the other (each disposed before the next, so
  the shared textures outlive a dispose), held, at near and close, front, face and side: 0 pixels differ in all 24.
- 19 people at near (docs/perf/2026-12-07-street19-shared-tex.json): textures in use 568-581 before, 352-367 after;
  about 820 MB of GPU memory down to one 45 MB set; the frame the same (8.5 ms median).
- Seen while checking: three's geometry and texture counts rise by 2-4 and 3-6 with each person disposed and made
  (a leak in dispose, from before; not looked into).

### 5. The eight levels (src/human/ladder.ts; Kobina: "go ahead with the 8 levels")

The ladder of docs/adam/research/crowds/README.md §3, on the playground (`?level=ladder`, now its default).

- `LADDER` (ladder.ts): a rung a level, what each part is at it: the body's level (editor, close, near, middle, middle,
  far, far), the clothes live or skinned, poses a second (each frame, each frame, 30, 20, 12, 8, 5), the face weighed
  or held, the skinning (corrected, corrected, full, full, street, street, street), the shadow, the jewellery, drawn,
  and the least height on the screen (400, 200, 110, 60, 35, 18, 8 px; under 8 not drawn, L7).
- `Ladder.pick` once a frame: each person's height on the screen (stature x k / distance to its middle), the people
  in view sorted tallest first (one holding a capped level keeps it against one up to 12 % taller), each into the
  finest level its height and the caps allow; 12 % room above each line and 10 % below (no flicker on a line), a
  coarser step held 0.4 s after a change; one switch of the body's level a frame (the tallest first), the rest kept
  where they are unless that level is full. Out of view: no change.
- `Quality.humanLadder`: the caps L0..L6 a preset (low 0/0/4/12/40/120/400, medium 0/2/8/24/80/200/600, high
  1/6/16/40/120/300/1000, ultra 2/8/24/60/160/400/1500); all 0 = off. `?qset=humanLadder:a/b/c/...` (getQuality now
  reads arrays split by '/').
- `Human` (spawn.ts) `{ ladder: n }`, `setLevel(n)`: a change within one body level is at once (pose rate, face,
  skinning, shadow, jewellery); a change of the body's level fits the clothes again at it in the wardrobe worker
  (`refitAt`, after any pose in flight), then at the next pose the body's level, the hair at it (only where the head's
  hair is drawn) and the new garments are put on together with that pose (`applyForm` inside `poseClothes`, before
  `view.setPosed`): nothing shows half switched. L7 hides it; back from L7 it shows once a pose at its level landed.
  Between its poses at 30 Hz and below, a walker's root carries on at its last speed (`rootRate`).
- The playground: a Preset select and Show levels (a tag over each person, L0..L7, '...' while a switch is under way),
  the levels' counts in the read-out, `street.dna()`, `?pick=0` holds each person at the level it was made at (shots).

Switch stutter (scratchpad switchprof.mjs: 19 people on High, the camera from the plaza's edge to 45 m and back twice
under the main thread's profile, frames over 50 ms counted). Each fix gives the same output; only the work is less:
- before: 82 frames over 50 ms; hemField 6.0 s, HeadWarp 3.4 s, levelGeometry 3.4 s of ~20 s.
- hemField's grid keyed by numbers, not strings (baseLayer.ts): 127 -> 20 ms a call, the same field to the last bit.
- the hair not grown again for a level whose head hair is not drawn (the scalp map's levels); one body switch a frame.
- the warp of the hair cards kept for the same anchors (hair/runtime.ts `warpMade`): a level switch places the hair
  two or three times in one frame (the level, its clothes, the hat).
- the hair not placed on the clothes at a level that does not draw it.
- the hem field kept for the same layer field (figure.ts `hemMade`, four kept): going back to a level gives back its cut.
- after, run by run (the same scene each time; the machine shared with another session's NeDO run, so a run's count
  moves with the load and with how many switches its timing made): 82, 63, 63, 46, 69 frames over 50 ms; the switches'
  page work (applyForm, inclusive) 6.2 s, then 4.0 and 5.2 s of each ~20 s profile; hemField 6.0 s to 0.4 s; HeadWarp
  3.4 s to 1.3-1.7 s.
- Still: **a switch of the body's level costs about 100 ms on the page**, a long frame each. Where it goes (profile 5):
  the outfit at the new level shown (`showFit` 2.6 s: the pants' cover against it, `coverPants` 1.8 s, which builds
  the base layer again, `buildBaseLayer` 1.6 s, and its level's geometry, 0.6 s), the hair grown at the level and
  fitted to the head (`showHair` 1.5 s, the warp 1.7 s, the cards' anchors 0.4 s, the body's hair 0.4 s). The fix is
  the finish.ts pattern again: the switch's own work (the layer's field and cut, the hem, the level's indices, the
  hair's warp and rest) made in the person's body worker and swapped in, the page only uploading. Not done here.

The black on every person after the first (found in the level shots: a 9-year-old's base layer black from L1 down,
black shards through skirts and shorts at the street levels): the people of a page share the kit's topology, and
`setTopology` draws the body with the index array it is given and writes into it (applyBaseLayer: the skin under the
base layer, the outfit's hides). The next person's `fullIndex` was a copy of the last one's written index: its base
layer made of collapsed triangles, 1,171 of 1,829 vertices with no normal at L1 (521 at near), drawn black. Fixed in
spawn.ts: each person gets its own copy of the index (the figure is unchanged; the window gives each figure its own
topology). Checked (scratchpad blackprobe2.mjs): two of the same child side by side at L1 and at near, the same index,
layer and shape, no zero normals, the same picture. The level shots taken again (levels2): the child's knit grey at every
level; the black shards on the man's shorts and the woman's skirt gone; and two faults at L0 that came from it too,
gone: white shards of the woman's blouse over her skirt, a bunched flap at the front of the man's jacket. The "black
shards on the back of the jacket" listed below as a clothes fault were the same (every person in those shots but the
first).

Look check (scratchpad levelshots.mjs: a child of 9, a man and a woman, each made alone at L0..L6, held in a walk, shot
front, back, left, above and at the level's own distance; switchshots.mjs: the woman walked up to from 80 m to 1.6 m
in 64 stops, cropped round her, each switch's pop seen from one stop to the next; sheets levels2/sheet-p*.jpg,
switch1/switch-pairs.jpg, switch1/l0-settle.jpg). The switches land where the lines say: L5 > L4 at 41 px, L4 > L3 at
68, L3 > L2 at 126, L2 > L1 at 234, L1 > L0 at 463 (each line 12 % up), within one stop. What is still wrong, none
of it the ladder's own (Adam's levels as they are; the clothes are not mine to change without his word):
- the hair from L3 out is the scalp map's paint (Clay's HAIR_AT for the middle and far levels): long hair goes at
  the L3 > L2 line, about 13 m, the biggest pop of all (the grey locs to a bald head). The hair shell (the plan's step
  7) is what goes there.
- the near level's blouse through the skirt in white patches (L2); the middle and far levels' hems in saw's teeth;
  the base layer's pants through the skirt at the back (now grey, black before the fix) at L3..L6; the close level's
  skinned skirt with a hard crease at the front (L1).
- L1 > L0: the live cloth starts from the skinned shape and shows the blouse through the skirt for about half a
  second before it settles.
- L5 > L4: the shadow comes on at about 40 px.
- the placed shoes are the full models at every level (striped-shoe 155,667 triangles a shoe, canvas high tops
  109,500, cebo 96,000): with everyone at L4, 2.0 M triangles on the page, most of them shoes. Their levels would be
  made in Adam (tools/human/wardrobe/shoes), the models themselves kept for L0..L1.
- no crossfade between levels: a switch is a swap held until its first pose.

Measured (tools/human/street_bench.mjs, 19 people, 1280x720, High, headless Chromium uncapped, ANGLE Metal, M3 Pro;
each case two pages, in order then reversed, 3 rounds of 240 frames; the machine shared with another session's NeDO
run, three Python processes at 100 %, on both sides alike; docs/perf/2026-12-07-street19-ladder-edge.json, -45.json):

| 19 people, 1280x720 | ladder | everyone at near | everyone at close |
|---|---|---|---|
| plaza's edge: frame median / p99 / worst | 7.08 / 83.4 / 230 ms | 8.02 / 19.9 / 26.4 ms | 12.1 / 32.3 / 35.4 ms |
| plaza's edge: main thread, all its tasks, a frame | 9.8 ms | 9.0 ms | 17.3 ms |
| plaza's edge: draws / triangles | 369-387 / 4.0-4.45 M | 415-436 / 1.9-2.8 M | 425-432 / 4.8-5.0 M |
| plaza's edge: levels | L0 0-1, L1 3-6, L2 9-12, L3 3 | | |
| from 45 m: frame median / p99 / worst | 2.95 / 9.75 / 12.5 ms | 8.64 / 19.8 / 32.2 ms | |
| from 45 m: main thread, all its tasks | 3.3 ms | 9.3 ms | |
| from 45 m: draws / triangles | 287-330 / 1.5-2.1 M | 418-460 / 2.7-3.4 M | |
| from 45 m: levels | L4 18, L5 1 | | |

The empty plaza 1.9-2.1 ms. Workers 76-85 on the ladder (L0's live cloth), 59 at near, 95 at close; heap 0.7-1.0 GB
either way. The edge's p99 is the switches: walkers cross the lines while the rounds run (the counts move between
rounds), and each switch of the body's level is a long frame (above). Until that work leaves the page, the ladder is
a regression at p99 wherever people walk near the lines.

Perf: Adam's eight levels (Quality.humanLadder)
Scales with: the people in view, capped a level a preset (High 1/6/16/40/120/300/1000); one body switch a frame
Frame, before (everyone at near) -> after (ladder), uncapped, median of 2 pages x 3 x 240 frames, M3 Pro, 1280x720, High:
  from 45 m: 8.64 -> 2.95 ms (-5.7); p99 19.8 -> 9.75
  plaza's edge: 8.02 -> 7.08 ms (-0.9); p99 19.9 -> 83.4 (+63.5, the switches)
Draws / triangles: 45 m 418-460 -> 287-330 / 2.7-3.4 M -> 1.5-2.1 M; edge 415-436 -> 369-387 / 1.9-2.8 M -> 4.0-4.45 M
Main thread: 45 m 9.3 -> 3.3 ms a frame; edge 9.0 -> 9.8 ms; each body switch ~100 ms
Per preset: the caps only (low 0/0/4/12/40/120/400 ... ultra 2/8/24/60/160/400/1500); only High measured
Bench flight: not run (the playground, not the game: no people in the game from Adam yet)
Not measured: Low, Medium, Ultra; other machines; 100 or 1,000 people (needs the instanced levels)

### 6. A switch of the body's level made off the page (Kobina: "Yes, move it")

Each switch of a person's body level (§5) was a long frame on the page: about 100 ms in the first measure, the hair
re-placed and the base layer rebuilt. Now, with `{ switchThere: true }` (spawn.ts, the default; `?switch=page` on the
playground puts the old path back for an A/B), both are made in the person's workers ahead of the switch and the page
only takes the arrays in.

- **The hair** (src/human/hair/place.ts, new: runtime.ts `fit` moved out unchanged, so the page and the worker run the
  same code). A crowd's person places its hair in its hair worker (grow.ts 'place'): once a switch (the level, its
  clothes and the hat each mark a change; one placing a microtask later), at rest. The cards' anchors (`nearAnchors`)
  are made there with each grow, and a crowd's person never grows body hair (`bodyNever`: it is hidden at every
  follow pose anyway). Checked (placeprobe.mjs): the worker's placing against the page's on the same inputs, every root,
  turn, card position, normal, tangent and sphere the same to the last bit, at L0 and L1.
- **A fault found on the way, mine (§5's ladder):** after a switch the hair was fitted on the posed body, and the head's
  matrix carried it a second time: 3.5 to 4.5 cm off the head after a switch, measured (carryprobe.mjs). A crowd's
  person only ever follows its poses, so its hair is now fitted on the body at rest (figure.ts `followsOnly`): 0.0000 m.
- **The base layer** (src/human/layerForm.ts, new). What a switch does to the layer is a function of the body, the
  outfit fitted at the level and the level: the pants' cover (rays from the pants to the garments) and their cut, the
  layer's field and triangles, the hem's field, the level's skin and layer triangles, the outfit's hide on them and its
  cover over the editor's mesh. Those functions were taken out of figure.ts unchanged (the figure's own page path calls
  them, as before) and `makeForm` does in one go what `setLevel`, `setPantsCover` and `setGarmentHide` leave. The
  person's body worker makes it ('form') after the clothes are fitted at the level, before the switch; the switch's
  pose is finished there with that layer (its shape, finish.ts); the page takes the arrays in (`takeForm`), builds
  nothing and shapes nothing. The body's pose of a switch with clothes is now drawn with the switch, in the same task
  (it waited for the clothes' pose before, drawn ahead at the old level). If anything the form was made against has
  changed by then (`formStamp`), the page makes the switch as before.
- Checked (formprobe.mjs): six people switched L0 > L2 > L3 > L5 > L1 > L0; after each switch the figure as the form
  left it against the same switch made again on the page on the same figure from the same inputs: the cut, the pants'
  triangles, the field, the editor's index and skin, the layer's index, the level's index, hem, layer index, the outer
  corners, the cover, the body's drawn index, and the layer's shape (inside and outside) on every drawn corner, all the
  same to the last bit. The one difference: pants hidden all round under trousers are not shaped in the worker (not
  drawn; the page shaped them anyway).
- The form's time in the worker: the hem field was 25 to 33 of its 50 ms (each body vertex looked in 125 grid cells);
  now a vertex looks only where a hem point is within reach (the same field, the others' answer is the same), and the
  outfit's hide marks its triangles in a typed array, not a set: a form 26 ms median, 40 at most.
- **One switch landed a frame** (spawn.ts `formSlot`). The ladder starts one switch a frame, but they land when their
  poses come back, and after a camera jump up to seven landed in one frame: each brings its geometry to the GPU (6 to
  19 MB of buffers in that frame) and now and then a shader made in that frame's draw, 45 to 80 ms. A switch that finds
  its frame taken waits for the next frame's turn, in order.
- **The live cloth stopped before the layer is taken** (applyForm). Leaving L0, the switch's layer was shaped again on
  the page (8 ms) because the live cloth was still holding the body's poses when the form came in; it is stopped first
  now, as the switch with clothes did a few lines later anyway, and the worker's shape is drawn.
- Checked again after both (formprobe.mjs, the same six people and switches, L2 > L3 > L5 > L1 > L0 > L2): every row the
  same to the last bit but the pants hidden under trousers (three men at L1 and L0, not drawn). The form 15 ms median in
  the worker now, 36 at most (the machine quiet).

Measured, the switch A/B (scratchpad switchab.mjs: 19 people on the ladder, 1280x720, High, headless Chromium
uncapped, ANGLE Metal, M3 Pro, the machine quiet; the camera from the plaza's edge to 45 m and back twice in 20 s, so
people switch in bunches; each variant a fresh page, page, there, there, page; the main thread's CPU profile over it):

| 20 s, two camera jumps | switch=page (as before) | switch=there (now) |
|---|---|---|
| body switches | 72, 70 | 70, 84 |
| the switch's page work (applyForm, inclusive) | 57, 51 ms a switch | 4.8, 2.0 ms a switch |
| frame median | 3.35, 3.15 ms | 3.51, 3.63 ms |
| p99 | 97.0, 75.4 ms | 26.2, 26.6 ms |
| worst | 263, 215 ms | 152, 190 ms |
| frames over 16.7 / 33 / 50 ms | 99 / 64 / 56, 93 / 59 / 47 | 78 / 15 / 2, 88 / 20 / 9 |

What is left in the long frames (scratchpad longframes.mjs, each frame's GL calls and page functions timed): they are
all in the second or two after a camera jump, and the page's own work in them is small (the switch 1 to 7 ms, the
people's update 2 to 5 ms). The time is in the draw: the GPU waited on in uploads, bufferSubData of 7 to 14 MB in one
frame (the people's poses: every body and garment posed is uploaded whole, 5.7 GB over the 20 s) taking 20 to 41 ms,
texSubImage2D of 0.7 to 2.2 MB (the hair's scalp map, a cube texture made new at each grow the page takes in:
Adam's hair/runtime.ts `take`) taking 27 to 56 ms, and the new levels'
buffers (bufferData 1 to 12 MB). A shader is still made in flight now and then (one in the run). Those are the next
things for the switch: the scalp map and the level's buffers made ahead (or a few a frame), and the poses' uploads.

Measured, the street bench (tools/human/street_bench.mjs, 19 people on the ladder walking, 1280x720, High, headless
Chromium uncapped, ANGLE Metal, M3 Pro, the machine quiet; `--variants=switch=page;switch=there`, each a page loaded in
order and in reverse, 3 rounds of 240 frames a page; at the edge run twice, the second with the variants the other way
round: docs/perf/2026-12-08-street19-switch-ab-edge.json, -switch-ba-edge.json, -switch-ab-45.json, and the control
-switch-ab-near-fixed.json):

| 19 people | switch=page (as before) | switch=there (now) |
|---|---|---|
| plaza's edge, 12 rounds each: frame median of the rounds' medians | 7.73 ms (rounds 6.6 to 9.4) | 8.50 ms (rounds 7.4 to 10.2) |
| plaza's edge: p99, median of the rounds | 72 ms (rounds 22 to 150) | 32 ms (rounds 19 to 80) |
| plaza's edge: worst | 220 ms | 119 ms |
| plaza's edge: main thread in the frame | 5.66 ms | 6.26 ms |
| from 45 m, 6 rounds each: median / p99 / worst | 2.65 / 6.8 / 9.3 ms | 2.88 / 4.99 / 9.5 ms |
| control, everyone held at near (no switches): median / p99 | 8.55 / 19.5 ms | 8.30 / 16.4 ms |

So the switch's own long frames are gone from the plaza's edge (p99 72 > 32 ms) and from 45 m (6.8 > 5.0 ms). With no
switches the two paths cost the same (the control). At the edge the median frame came out 0.8 ms longer on the worker
path in both orders, inside the rounds' own spread (about 3 ms between the fastest and the slowest round of either);
what a switch now does off the page (the fit, the form, the hair's placing, in the person's workers) runs on the same
cores as the 19 people's poses, about 4 cores' worth of work already, and that is the likeliest cause; not proven.

The wait (scratchpad freezeprobe.mjs: six people at L0 switched through L2, L3, L5, L1, L0, two pages a path): a person
holds its last pose while its switch is made (its clothes' worker has the new fit, so no pose of the old one is asked),
and the form is made after the fit, so it adds to that wait. Median of the six, the two pages:

| to | page: the fit | there: the fit + the form |
|---|---|---|
| near (L2) | 47, 251 ms | 109, 100 ms (form 32, 40) |
| middle (L3) | 24, 20 ms | 53, 49 ms (form 27, 25) |
| far (L5) | 23, 22 ms | 40, 50 ms (form 13, 15) |
| close (L1) | 287, 291 ms | 293, 303 ms (form 16, 19) |
| editor (L0) | 8, 9 ms | 26, 19 ms (form 13, 11) |

So a switch's pose is held 13 to 40 ms longer than before, at most one pose of the level's rate (30 a second at
near). The close level's 290 ms is its fit, as before.

Look check (scratchpad switchlook.mjs: a child of 9, a man and a woman, each made at L0 and switched L2 > L3 > L5 > L1 >
L0 > L2, shot from the front, back, left and above after each switch, on both paths, sheets switchlook/sheets/; and
switchshots.mjs again, the woman walked up to from 80 m to 1.6 m, switch2/now.jpg against 7 Dec's switch1):
- the body, the clothes and the base layer after each switch are the same on both paths in every view;
- the hair sits on the head after every switch on the worker path; on the page path (`?switch=page`, kept only for the
  A/B) it is still carried off the head after a switch, as on 7 Dec (`followsOnly` is set with switchThere only);
- the walk-up: every stop as on 7 Dec but the hair (on the head now at L2..L0, off it then) and the switch to the close
  level landing one stop later (7.1 m, 249 px, against 7.6 m): its fit's 290 ms and now the form's 20 cross a stop;
- back at L0 the blouse shows through the skirt for the first few poses on both paths alike (scratchpad l0probe.mjs:
  two steps after the switch on both, clean on both by eight): the live cloth's settle (§5), not the switch;
- still wrong, none of it the switch's (§5's list, the clothes): the blouse through the skirt at near; the hems' saw's
  teeth at middle and far; the pants grey through the skirt at the back at L3..L6; the close skirt's crease; the hair
  from L3 out is the scalp map's paint.

Perf: a switch of a person's body level made off the page (spawn.ts switchThere, layerForm.ts; Quality.humanLadder)
Scales with: the switches (one lands a frame); the form ~15 ms a switch in the person's body worker
Frame, page -> there (uncapped, M3 Pro, 1280x720, High, 19 people on the ladder; street bench 12 rounds x 240 frames a
case at the edge, 6 at 45 m; switch A/B 2 x 20 s with two camera jumps):
  plaza's edge, walking: median 7.73 -> 8.50 ms (+0.8, inside the rounds' spread); p99 72 -> 32; worst 220 -> 119
  from 45 m: median 2.65 -> 2.88 (+0.2); p99 6.8 -> 5.0
  camera jumps: p99 75-97 -> 26-27; frames over 50 ms 47-56 -> 2-9 a run
  everyone held at near (no switches): 8.55 -> 8.30, p99 19.5 -> 16.4
Main thread: a switch 51-57 -> 2-5 ms; Worker: the form 15 ms median, 36 at most, after the fit
Draws / triangles / heap: as before (the same levels; heap 0.55-1.0 GB either way)
Per preset: the ladder's caps only; the switch path is the same on every preset
Bench flight: not run (the playground, not the game: no people in the game from Adam yet)
Not measured: Low, Medium, Ultra; other machines; the long frames left after a camera jump are the GPU's uploads (above)

### 7. The uploads after a camera jump (Kobina: "Yes, do the uploads next")

What §6 left: after a camera jump the frames were long because the page waited on the GPU while it took in data: the
poses (every body, base layer and garment posed sent whole, 7 to 14 MB a frame), the hair's scalp map (a new cube
texture at every grow, 0.7 to 2.2 MB) and each new grow's buffers (scratchpad newbufs.mjs: one grow is 10 to 23 MB of
new buffers, the strands' roots, turns and lists and the cards' places and slopes, all made in the frame it is shown).
Three changes, all in Adam's code, none to its maths or his values:

- **The base layer sent in ranges** (figure.ts `sendLayer`, `layerRunsNow`). The layer under the clothes draws about
  650 of the body's 21,049 render vertices (the ones round the clothes' edges), and only those are ever written
  (`shapeOver`, on the page and in the body worker); the rest stay zero. Its position and normal (and the outer's) were
  sent whole each pose, 1.38 MB a frame at the plaza's edge. Now only the runs of the layer's vertices go up (a gap of
  up to nine vertices bridged, so a run is one call), worked out once a layer and kept while the layer is the same.
- **The scalp map sent only when it changes** (hair/grow.ts, runtime.ts `scalpMap`). The hair worker keeps a hash of
  the map it sent last and sends the faces again only when they differ (a level's grow of the same style has the same
  map); the page writes a new map into the cube it already has (into its storage, not a new texture). A grow dropped
  before it was shown passes its faces on to the next.
- **A grow's buffers sent ahead** (runtime.ts `stage`, `pumpStage`, `finishStage`; spawn.ts sets `stageTake` with
  switchThere). When a grow comes, its meshes are made, carried and placed at once but not shown; their buffers are
  given to a mesh of none drawn in the hair's group (its material not visible: three sends a mesh's buffers before it
  looks at the material, and draws nothing), 4 MB a frame for the whole page; when three has reported every one sent
  (an interleaved attribute reports on its shared buffer), the grow is swapped in. The hair on show stays till then. A
  batch not sent within three frames (its person not drawn) is shown as before. Index buffers cannot be sent ahead
  (three sends them at the draw). The skin's paint is made again only when it would come out different (`repaintFor`).

Checked (scratchpad upcheck.mjs to upcheck4.mjs, the edge scene with two camera jumps, the GPU's own copies read back):
- the base layer's position and normal on the GPU equal the page's arrays, every float, for every person drawn;
- the hair's buffers on the GPU equal the page's, byte for byte, with the sending ahead on (13 to 39 buffers a
  person, none different); the scalp cubes equal; a grow of the same map sends no faces; a map written into the cube
  in place reads back exact;
- the sending ahead in that run: 20 grows, 6 shown at once (first grows, hair hidden), 14 sent ahead: one frame for
  0.6 to 3.5 MB, two for 4.3 to 5.5 MB, eight for 22.8 MB; two ran out their wait (the person out of view) and were
  shown as before;
- a person's hair sent ahead and the same grow taken again the old way, in the crowd, held: the two pictures the same
  to the pixel (scratchpad retake.mjs).

Measured (scratchpad longframes.mjs, §6's scene: 19 people on the ladder, 1280x720, High, headless Chromium, ANGLE
Metal, M3 Pro; the camera from the plaza's edge to 45 m and back twice in 20 s; before = the four files as they were,
now = as they are; interleaved now, before, now, now without sending ahead, before, now at 60 Hz, then now, before
uncapped; in brackets the first before run, taken earlier the same night):

| 20 s, two camera jumps | before | now |
|---|---|---|
| 60 Hz: frames over 33 ms | 39, 46 (14) | 15, 11, 17 |
| 60 Hz: frames over 50 ms | 14, 15 (5) | 4, 2, 3 |
| 60 Hz: p99 | 66.7, 66.7 (33.3) | 33.3, 16.7, 33.3 |
| uncapped: median / p99 | 3.59 / 27.0 (3.94 / 25.8) | 3.95 / 19.2 |
| uncapped: frames over 33 / 50 ms | 15 / 7 (21 / 8) | 4 / 1 |
| bufferSubData over the run, 60 Hz | 5.3, 5.6 GB; 1.2, 1.3 s in the call | 3.6 to 3.7 GB; 0.23 to 0.32 s |
| texSubImage2D over the run, 60 Hz | 42, 49 MB | 11, 12 MB |
| new buffers over the run, 60 Hz | 197, 217 MB | 81 to 139 MB |

Now without the sending ahead (the other two changes on): 32 frames over 33 ms, 15 over 50, p99 66.7: the ranges and
the scalp's reuse cut what is sent by a third but leave the long frames; the sending ahead is what removes them. The
calls to bufferSubData went from about 46,000 to about 200,000 over a run (a run of the layer is a call) and take a
quarter of the time.

What is left in the long frames (now, 60 Hz): per jump a few frames of 33 to 50 ms. In them the page's own work is 4
to 10 ms and the GL calls are short, but for a texSubImage2D of a few kilobytes (the skeletons' bone textures) that
waits 12 to 96 ms in three of seventeen: the GPU still busy with the frame before. Those frames also make the new
level's geometries and textures (index buffers and textures go up at the draw). Next for this: the body's pose sent
whole every pose (2 MB a frame at the edge, while a near level draws a fifth of its vertices, a middle level a
twentieth, a far one a hundredth): a change in the pack (the body's vertices ordered by level, each level's in one
run), Adam's and his call; or a compacted copy per level.

Look check:
- scratchpad jumpshots.mjs: every frame for 48 and 90 frames after a jump to the edge and to 3.5 m captured as drawn,
  the heads of the people whose hair was being sent ahead cropped a frame at a time (up/jump-*-sheet.jpg): the hair on
  show stays on the head while the new one goes up, and the new one shows whole the next frame; no frame without hair,
  none with two, none off the head;
- switchlook.mjs (a child of 9, a man, a woman, each switched L2 > L3 > L5 > L1 > L0 > L2, front, back, left and
  above), shot twice now and set against §6's: every shot before the first switch to close (L2, L3, L5) is the same to
  the pixel as §6's in one of the two runs (the man's in the first, the woman's in the second); the shots at and after
  close (L1, L0, L2 again) differ between the two runs now as much as from §6's: the live cloth's timing, the blouse
  through the skirt in other places (§5's fault);
- in the first run the woman's front shot at close has a dark, crumpled mass on one side of her head (scratchpad
  up/ring3-heads.jpg). Traced (l1trace.mjs, her head shot every step after the switch to close, both ways): the body
  switches to close and the hair of the level before stays on it until the close level's grow comes, ten steps (about
  0.6 s) in both paths, and that hair seen so close is that crumpled mass; the front shot is the first after the
  switch and caught it. Not this change's (the same in the old path), but it now lasts one step longer (the grow's 9 MB
  go up over 3 frames). Six more rounds (l1hair.mjs, three each way): the hair at close right every time, and the same
  grow taken again the old way the same to the pixel;
- switchshots.mjs (the woman walked up to from 80 m to 1.6 m in 64 stops, up/switch3-sheet.jpg): every stop at the
  same level as §6's walk-up, the hair on the head from near in;
- seen on the way, not this change's (the same picture by the old way, retake.mjs): at near (L2) some styles show a
  light brown patch on the crown (box braids, a grey style), the near level's own look.

The street bench (tools/human/street_bench.mjs, 19 on the ladder walking, the camera still, no jumps; 3 rounds x 240
frames a page, two pages a run; now and before interleaved by swapping the four files: docs/perf/2026-12-08-street19-
uploads-B1/A1/B2/A2-edge.json, -prof-B/A-edge.json, -uploads-B1/A1-45.json):

| 19 people, walking | before | now |
|---|---|---|
| plaza's edge, three runs each: median | 7.98, 7.79, 8.38 ms | 8.18, 8.65, 7.77 ms |
| plaza's edge: p99 | 24.1, 27.5, 28.7 ms | 30.4, 29.4, 26.1 ms |
| plaza's edge: worst | 105, 97, 70 ms | 60, 83, 85 ms |
| plaza's edge: main thread in the frame | 5.71, 5.82, 6.07 ms | 6.09, 6.31, 5.74 ms |
| from 45 m: median / p99 / worst | 2.95 / 5.32 / 33.9 ms | 2.97 / 5.23 / 10.1 ms |

With the camera still nothing measurable changed: the medians of the three runs 7.98 and 8.18 ms, each run's two
pages up to 2.2 ms apart.

Perf: the uploads after a camera jump (figure.ts layer ranges; hair/grow.ts, runtime.ts scalp map and grows sent
ahead; Quality.humanLadder)
Scales with: the grows (4 MB of their buffers a frame for the page, a constant in Adam, the same on every preset);
the layer's vertices (about 650 a person)
Frame, before -> now (longframes, 2 x 20 s with two camera jumps a run, interleaved, M3 Pro, 1280x720, High):
  60 Hz: frames over 33 ms 39-46 -> 11-17; over 50 ms 14-15 -> 2-4; p99 66.7 -> 16.7-33.3
  uncapped: p99 27.0 -> 19.2; frames over 33 ms 15 -> 4; median 3.59 -> 3.95 (the first before run 3.94: noise)
Uploads over a run: bufferSubData 5.3-5.6 -> 3.6-3.7 GB; textures 42-49 -> 11-12 MB; new buffers 197-217 -> 81-139 MB
Main thread: no new per-frame work but the pump (a few attributes looked at); Worker: a hash of the scalp map a grow
Per preset: the same on every preset (the ladder's caps decide how many grow)
Bench flight: not run (the playground, not the game: no people in the game from Adam yet)
Camera still (street bench, 3 runs each): edge median 7.98 -> 8.18 ms, inside the pages' drift; 45 m 2.95 -> 2.97
Not measured: Low, Medium, Ultra; other machines

### 8. The body sent only where its level draws (Kobina: "Yes, reorder it")

What §7 left: every pose sent the body's position and normal whole, 21,049 vertices, while a near level draws a fifth
of them, a middle level a twentieth, a far one a hundredth; their vertices were scattered through the arrays, so a
range could not cut them out. The change is in Adam's pack and code, none in its maths or his values:

- **The render order, in the pack.** `tools/human/render_order.mjs` (run after levels.py) numbers the render vertices
  by the coarsest level that uses each (far first, then middle, near, close, the editor's last), the body's apart from
  the parts' (eyes, teeth, lashes...) as before, and writes that order into base.bin as a trailer (HBAS flag 1:
  `u32 r, u32 body, u16[r] was`, after the groups, padded to 4). The base's own vertices, faces and maps are
  untouched; base.bin 558,684 -> 600,792 bytes. A base.bin without the flag reads as before.
- **Laid on in both places that number render vertices**: the wasm (`bake.rs Topology::put_in_order`, after the walk
  by first use: src, uv, uv_of permuted, triangles renumbered; `pack.rs` reads and checks the trailer: a permutation,
  the body's kept the body's) and the page (`contract.ts renderTopology`, which baseLayer.ts, hair/place.ts,
  wardrobe placed.ts and the tools street_pack, shoes/fit, bespoke/look use).
- **Each level is two runs**: far 0..217 (1.0 % of the vertices), middle 0..1,016 + 14,517..14,558 (5.0 %), near
  0..3,750 + 14,517..15,132 (20.7 %), close 0..11,067 + 14,517..17,927 (68.8 %).
- **Sent as those runs** (figure.ts `sendBody`, `sendRuns`, called from `beforeRender`): the position, the normal and
  a level's own normal get three's `updateRanges` set to the level drawn; a level that needs more than was sent at
  the last pose (a switch to a finer level with no pose between) sends the runs again. The arrays on the page are still
  written whole (the shoes, the base layer, the hair and the cloth read every vertex). `levelRuns` on the figure,
  `levelRuns` in spawn's options (default on), `?send=all` in the playground for the A/B.

Proof that only the numbering changed (`render_order.mjs`, run when it writes; `--check` says whether base.bin's order
is the one it would write): the default person baked with the old base.bin and the new, and every value compared at
the new numbers: positions, normals, tangents, UVs, skin weights and joints, the triangles' corners, each level's
bake, index and render lists: the same to the bit. Every level's vertex lies inside its runs.

Checked on the GPU (scratchpad ro/bodycheck.mjs: the edge scene walking, the GPU's own position and normal buffers
read back every fifth frame and set against the page's arrays at the vertices each person's level draws): 6,763
person-frames at editor, close, near, middle and far, none off by a bit. A switch with no pose between (the person
nudged at far, then switched to middle, near and close with the pose held): none off; the control, the same switch
with the re-send switched off, leaves 4,148 of the near level's 4,365 vertices stale, as it should.

Measured: the camera-jump scene of §7 (scratchpad longframes.mjs, 19 on the ladder, 1280x720, High, headless Chromium,
ANGLE Metal, M3 Pro, 20 s with two jumps; B = the runs, A = `send=all`; B, A, B, A at 60 Hz, then B, A uncapped):

| 20 s, two camera jumps | A: whole | B: runs |
|---|---|---|
| bufferSubData over the run, 60 Hz | 3.51, 3.57 GB | 1.51, 1.51 GB |
| bufferSubData over the run, uncapped | 3.07 GB | 1.14 GB |
| time in bufferSubData, 60 Hz | 0.52, 0.29 s | 0.22, 0.48 s |
| the render call, median, 60 Hz | 3.63, 3.58 ms | 3.38, 3.50 ms |
| 60 Hz: frames over 33 ms / over 50 ms | 21 / 4, 21 / 3 | 14 / 2, 33 / 14 |
| 60 Hz: p99 | 33.3, 33.3 | 33.3, 83.3 |
| uncapped: median / p99 | 4.41 / 30.3 | 3.79 / 31.4 |
| uncapped: frames over 33 / 50 ms | 24 / 8 | 31 / 13 |

The bytes went down by 57 to 63 %; the time did not follow. The long frames swing from run to run as much as between
A and B (B's second 60 Hz run had 33 over 33 ms, its first 14): in that run the bone textures' texSubImage2D waited
0.69 s in all against 0.27 to 0.32 s in the others, the GPU-busy wait §7 named, not the body's buffers.

Why the bytes did not show (scratchpad ro/subdata.mjs, WebGL alone, no three.js: 19 bodies of 21,049 vertices,
position and normal, DYNAMIC_DRAW, all drawn every frame, P of them sent a frame; whole = bufferSubData of
everything, two = the close level's two runs, one = one range to the parts' end, own = a buffer of only the level's
vertices sent whole (with and without the copy into it), ownData and wholeData = bufferData instead; uncapped, the
variants interleaved, 3 to 4 rounds x 600 frames):

| close level | 1 a frame | 4 a frame (2 MB whole) | 19 a frame (10 MB whole) |
|---|---|---|---|
| whole | 2.0 ms | 1.3 | 0.8 |
| two runs | 1.4 | 1.4 to 1.6 | 0.6 |
| own buffer, no copy | 1.3 | 1.3 | 0.6 |

Every variant's medians fall in two modes, about 1.3 and about 2.1 ms, and the same variant lands in either from
round to round (own: 2.1, 2.1, 1.2; own without the copy: 1.3, 1.3, 2.1); the most bytes, 10 MB a frame, gives the
shortest frames (the GPU clocks up under load). On this Mac (one memory for the CPU and the GPU) sending 2 MB a frame
or 0.4 MB costs the same: the body's whole sends were never a measurable part of the frame here. With so little else
for the GPU process to do, the test shows no cost for sending a part either.

The street bench (tools/human/street_bench.mjs, 19 on the ladder walking, the camera still, 1280x720, uncapped; each
run two pages a variant, A and B interleaved in the order and its reverse; 3 or 5 rounds x 240 frames;
docs/perf/2026-12-08-street19-runs-1-edge, -2-edge, -3-edge (5 rounds), -prof-edge, -1-45, -2-45 (5 rounds)):

| 19 people, walking | A: whole | B: runs |
|---|---|---|
| plaza's edge, four runs: median | 9.15, 7.74, 8.59, 8.79 ms | 9.06, 8.86, 9.47, 8.11 ms |
| plaza's edge: p99 | 26.4, 30.8, 27.7, 29.7 ms | 51.5, 32.1, 40.5, 57.0 ms |
| plaza's edge: worst | 61, 158, 282, 114 ms | 175, 101, 247, 232 ms |
| plaza's edge: main thread, all its tasks, a frame | 11.6, 10.6, 10.1, 10.4 ms | 13.4, 12.3, 11.8, 10.2 ms |
| from 45 m, two runs: median / p99 | 2.84 / 6.16, 2.88 / 4.95 | 2.99 / 6.72, 2.98 / 5.48 |

The p99 was worse with the runs in all six runs (by 0.5 to 27 ms), the median no better, and the main thread busier in
three of the four runs at the edge. The cause, from ANGLE's Metal code (BufferMtl.mm `setSubDataImpl`, read on
chromium.googlesource.com): a bufferSubData into a buffer the GPU is still drawing from takes a new buffer from the
pool and, when the send covers only part of it, has the GPU copy the rest of the old buffer across
(`putDataInNewBufferAndStartUsingNewBuffer`); a send of the whole buffer copies nothing. Two runs an attribute are two
such new buffers and the copies of nearly all of it, three attributes a pose: more work in the browser's GPU process
than the bytes saved, and on this machine the bytes cost nothing to begin with. The usage hint (DYNAMIC, STATIC,
STREAM) does not change the path.

So **the runs are off by default** (figure.ts `levelRuns = false`, spawn.ts `levelRuns ?? false`; the playground's
`?send=runs` turns them on). The body is sent whole every pose, as before the change: the default path checked again on
the GPU (bodycheck.mjs, 6,308 person-frames, none off; 2,858 KB a frame). The order stays in the pack: the bake and the
pictures are the same with it (below), and it is what lets the body worker pose only a level's vertices, the next
saving it makes possible (a near person 4,365 of 21,049, a far one 217), and what a compact buffer per level (sent
whole: no copies on the GPU) would be built on, for machines where the bytes do cost (a discrete GPU, a phone: not
measured here). Its cost: base.bin 42 KB bigger (558,684 -> 600,792 bytes, 7.5 %), read once a session.

Look check (scratchpad ro/lookab.sh: Adam's own shot tools and switchlook, run with the old base.bin (A) and the
new (B), the same build, the docs folders and base.bin put back after; pixel diff ro/diffdirs2.py, a png pixel counted
different when off by more than 2):
- level_shots (girl 8, man 30, woman 55, body and face, every level: editor, close, near, middle, far, and the wire
  face): 35 of 35 the same to the pixel;
- expr_shots (woman 30 and child 6, eight expressions each with the neutral): 27 of 27 the same;
- hair_shots (the slots and the children's styles): 24 of 24 the same;
- switchlook, three people switched L2 > L3 > L5 > L1 > L0 > L2, four views each, twice: 64 and 50 of 72 the same.
  What differs is the close level and the step after it for one person a run, and a few pixels (1 to 13) for another:
  the same steps differ as much between two runs of the same pack (old pack against itself: 24 of 72 the same; new
  against itself: 48 of 72), the live cloth's timing and the person each run picks, as in §7;
- the sheet: scratchpad ro/look-ab-sheet.jpg (old pack above, new below: woman 55 at near, man 30's face at close,
  girl 8 at middle, the wire face at near; child 6's open jaw, child 9's hair). Seen in it, the same in both packs and
  not this change's: the girl's base layer at middle has saw-toothed edges at the armholes and the hem (§5's fault);
  the man's short hair at close reads as specks on the forehead.

Perf: the body sent only where its level draws (base.bin render order; figure.ts sendBody/sendRuns, off by default)
Scales with: the body's vertices a pose (21,049 whole; with the runs, the level's: 217 to 14,477)
Frame, A whole -> B runs (street bench, 19 walking, M3 Pro, 1280x720, High, uncapped, interleaved):
  edge: median 8.69 -> 8.96 ms (medians of four runs), p99 28.7 -> 46.0 ms; 45 m: 2.86 -> 2.99 ms, p99 5.6 -> 6.1 ms
  camera jumps (longframes): bufferSubData 3.5 -> 1.5 GB a run, frames over 33 ms at 60 Hz 21, 21 -> 14, 33
Shipped: runs off, so the frame is as before (A); the pack's order costs 42 KB of download and nothing a frame
Main thread: with the runs up to 1.8 ms a frame busier in three of four runs at the edge; the runs' own code is a few
lookups a person, so that is most likely the page waiting on the GPU process (not proven)
Per preset: the same on every preset (Adam's, not a Quality field)
Bench flight: not run (the playground, not the game: no people in the game from Adam yet)
Not measured: other GPUs and browsers (on a discrete GPU or a phone the bytes may matter, and a compact buffer per level
would send them without ANGLE's copies); Low, Medium, Ultra

### 9. Six faults Kobina saw in the playground (8 Dec: "are we done with the perf work? ... a few problems I've seen")

Each one filmed in the playground first (scratch tools: fc/faultcap.mjs, fc/blackprobe.mjs, sw/switchprobe.mjs), its
cause found, fixed in Adam, filmed again.

1. **Shoes not on their feet before they move.** A person was drawn as soon as it was made, at rest, the shoes placed in
   their stance (off the unposed feet), until its first pose landed; on a held page that is for ever. Now a person is
   not drawn until its first pose (body, clothes, shoes together) is in, through the path one back in view takes
   (spawn.ts make: hidden, `waking`), and one waiting to be shown is posed at once, not at its level's next pose. The
   playground's Held poses once the people not yet shown (`Human.waitingToShow`, `update(0)`).
2. **Cloth tears when they move their arms.** Every pose asked the body's worker, drew the body when it came, and only
   then asked the clothes' worker: the body a frame or more ahead of its clothes on every pose, the skin through them
   where it moves fastest. At the finest level the clothes posed every other frame. Now both are asked together and drawn
   in the same frame (spawn.ts update, poseClothes `asked`); the clothes then pose every frame there.
3. **Clothes black, then their colour.** On a switch to the three finest levels the garments' detail atlas (seams and
   folds, 1–2 k px) was made anew for each remade mesh, fetched and decoded, and the shader drew it before its image
   was in: an empty texture reads as a seam and a fold everywhere, black, for about 5 frames. Now (look/detail.ts
   takeAtlas, look/view.ts atlasOf) one texture a file for everyone who wears the garment, taken only at the levels that
   draw it, let go 8 s after the last wearer, and until its image is in each of the garment's islands is drawn plain
   (look/detail.ts `detailIslandsOn`: the shader's own per-island switch, `detailIsland.w`, which already gives the
   neutral seam-and-fold value where it is 0). The first form of this fix switched the whole detail off with the shader's
   `DETAIL` define until the image came; that is a program of its own, compiled in the frame on a switch, so it was
   replaced by the island switch, which changes a uniform and nothing else.
4. **Shadows a mess when they move.** Not found as a fault of its own in the films. The likeliest cause was fault 2:
   the body drawn a frame ahead of its clothes, so the shadow map held both, a limb and its sleeve apart, and the clothes
   posed every other frame at the finest level. After the fix, filmed from above with the sun low (fc/f3shad, 120
   frames, 19 people) and following a walker close (fc/f3sh): every shadow joined at the feet, its shape the body's and
   its clothes', no second outline, nothing left behind. The playground's sun is a fixed 28 m square of 2048 px (1.4 cm a
   texel), not moved with the camera, so it does not crawl. If he still sees it, a short clip of where and when would
   tell what it is.
5. **Some people shake violently.** The playground's walkers (not Adam: its sandbox's steering) chose which side
   to pass someone on afresh every frame; with two people in the way, or one straight ahead, they chose the other side
   every other frame and zig-zagged 60° to 77° a frame for runs of 20 frames and more (fc/trk: 561 frames of a walker
   turning over 20° in one frame, the worst 77°). Once that was fixed the films showed a second fault under it: walkers
   walking through each other (two roots 0.01–0.15 m apart). A walker measured "ahead" and "beside" along a straight
   line from where it stood, but they walk on circles: on a 10 m circle one 4 m ahead on the same circle reads as 0.8 m
   inward, so two meeting each saw the other inward and both stepped outward, together. Looking further ahead made it
   worse. Now (street-life.ts walk) both are measured round the circle, everyone within 3 m ahead (4 m for one coming the
   other way) blocks a lane CLEAR either side of them, and the walker keeps to its circle when that lane is free and the
   way back crosses no one, else to its lane now if free, else to the nearest free edge (on its way's own side when level,
   so two meeting head on take opposite sides). Its rate aside changes by 4 m/s² at most. Tried offline first on the
   film's own layout (fc/sim.mjs, 10 simulated minutes): close passes under 0.45 m 80 a thousand pair-frames before, 11
   after. Then filmed in the playground (faultcap track, 19 people, 13 walking 0.9–1.4 m/s):

   | film | frames | a walker turning over 20° in a frame | worst turn a frame | frames with two closer than 0.45 m | closest two |
   |---|---|---|---|---|---|
   | before (fc/trk) | 896 | 561 | 77° | 58 | 0.01 m |
   | side kept (fc/f4trk) | 1194 | 0 | 8.8° | 189 | 0.15 m |
   | + looking further for one coming (fc/f5trk) | 1193 | 0 | 10.6° | 211 | 0.04 m |
   | round the circle, free lanes (fc/f6trk, 30 s) | 1796 | 0 | 10.3° | 0 | 0.49 m |
6. **The switch between levels not fast enough.** Most switches showed in 40–200 ms; the slow ones (0.4 to 3.2 s) were
   the clothes' first fit at a finer level in the person's own worker, and a switch asked while one ran waiting behind
   it. The street asked each fit for the editor's measures (strain, distance, reports: its overlays), which it never
   draws; without them (spawn.ts, `measure: false`) the fits at the two finest levels took about half as long
   (close: median 508 to 291 ms; finest 1415 to 748 ms; small samples, two dollies). The rest of a first fit is making
   the garments ready for that level (binding them to the body's mesh there and carrying its skinning over, 130–220 ms a
   level, sw/fitsplit.mjs); a fit at a level already made ready takes 13–18 ms. So now a person on the ladder has its
   other levels made ready in its clothes' worker before it is first shown (protocol.ts and worker.ts `warm`, spawn.ts
   dress): its switches find them ready. Measured with sw/switchprobe.mjs (19 people, the camera dollied from 30 m to
   1.8 m and back, every switch's ask to shown), alternating warm off and on in the same build (a vite plugin leaves the
   ask out as served):

   | | warm off (2 runs) | warm on (3 runs) |
   |---|---|---|
   | switches, median | 83–107 ms | 100–122 ms |
   | switches, slowest (not counting ones out of view) | 941, 1124 ms | 405, 312, 411 ms |
   | switches over 300 ms | 5, 3 | 3, 2, 2 |
   | switches never shown in the run | 10, 12 | 0, 0, 1 |
   | the 19 made and shown, summed | 58.9, 58.4 s | 59.3, 56.6, 56.3 s |

   The warm-up costs no measurable time to be seen; what is left of a slow switch
   is the body's form in its own worker (up to 230 ms on a loaded machine) and the clothes' first fit of a person who
   reaches a level before its warm-up has done.

**What the fixes cost, and the wrinkles moved to the clothes' worker.** The first bench of the six fixes against the
code before them (street_bench, 19 people, 1280x720, High, uncapped, ABBA; docs/perf/2026-12-09-street19-faults-B1,
A1, A2, B2) put the ladder's median frame level (8.55 → 8.61 ms) but its worst frames worse in some rounds, and the
close level's people slower to be ready (about 200 → 295 s for the 19). Profiles of the ladder's main thread
(faults-PB, faults-PA) said why: the clothes' wrinkle field (`wrinkleField`, worked out on the page for every pose of
every garment that draws wrinkles) went from 7.3 and 3.3 % of the page's time to 15.7 and 13.5 %, and posing the rigs
from 1.7 to 5.1 %. Fault 2's fix is the cause, by design: with body and clothes asked together a pose's round trip is
the longer of the two, not their sum, so a person at the finest levels is posed more often (poses shown a second,
counted in the page, sw/poserate.mjs: close 28 → 37, editor 33 → 48; near unchanged at 22–26). More poses, more
wrinkle fields on the page.

Rather than pose them less, the wrinkle field moved to where the clothes are posed: each person's clothes' worker
(look/wrinkleField.ts, moved out of look/wrinkles.ts as it was, byte for byte, which re-exports it; protocol.ts pose
`wrinkles`, the garments to work it for, and `PosedGarment.wrinkle`; worker.ts keeps the garments' rest shapes from the
fit and works the field after each pose; view.ts `wrinkleMask` asks for it only at the levels that draw wrinkles, and
`wrinkleOf` takes it as it comes). Live cloth and the editor still work it on the page, as before. Checked against the
page's own working of the same poses (ab/wrcheck.mjs, 6 people at close, 12 garments, 3 times): identical to the last
bit, values up to 0.83, uv scale the same. In the ladder's profile after the move (faults-PA2) `wrinkleField` is
0.03–0.06 % of the page's time (live cloth's), against 13.5–15.7 % before it; what is left on top is `posePerson`
(the rig's matrices for each pose, about 7 %) and three's `getProgram` (2 %, the shadow pass re-picking a program:
the next step).

The bench again, the six fixes with the wrinkles moved against the code before the six (street_bench, 19 people,
1280x720, High, uncapped; the old code 3 rounds, B3 B4 B5, the new 2, A5 A6, interleaved in time; 2 pages a level a
round; medians of the pages). Round A3 is missing: its dev server died (Node 26.3.1 aborted in `Buffer.byteLength`
sending a 6 MB module, "Lazy deopt after a fast API call", a V8 fault), its page waiting 15 min for files; the rerun's
servers ran with `--no-turbo-fast-api-calls`. Round B6 timed out with no cause shown (the old code's close page not made
in 15 min, both servers answering); street_bench now prints the playground's state when a page is not ready.

| 19 people | old | new |
|---|---|---|
| ladder, frame p50 | 8.6 ms | 7.9 ms |
| ladder, frame p99 | 33.7 ms | 27.3 ms |
| ladder, main thread in all its tasks a frame | 10.5 ms | 9.3 ms |
| ladder, all 19 made | 63 s | 70 s |
| close, frame p50 | 14.1 ms | 14.0 ms |
| close, frame p99 | 34.4 ms | 34.4 ms |
| close, main thread in all its tasks a frame | 16.7 ms | 16.8 ms |
| close, all 19 made | 189 s | 238 s |

The frame is as good or better; making the 19 is slower, a quarter at close. Each person's making time in order
(ab/spawnprobe.mjs, `state.spawnMs`, 19 at close, uncapped, B A A B): alone the first takes the same (1.8, 1.6 s old;
1.6, 2.3 s new; the first 4 summed 12.2, 11.9 against 12.5, 14.2 s), and the gap grows with the number already walking
(people 5–8: 3.3–4.8 s old, 4.6–8.2 s new; all 19: 165, 214 s old, 319, 223 s new). So it is the people already made
posing more often (the tears fix) and their workers taking the cores the new one's need. Under it, on both codes, a
person's making grows from 2 s to 20 s and more as the crowd grows: one worker or more a person (84 for 19) on 11
cores. Reported to Kobina with the choice: hold the close level to the old pose rate, or keep the smoother poses until
the pooled workers.

Filmed again on the final code (fc/run7.sh): held (fc/held7, 19 people: shoes on the feet in 18, the 19th's feet
behind another's leg in that view), first (fc/first7: two empty frames, then posed with its sandals on, from the
third), black (fc/bpf7, a near-to-editor switch: no dark frame; the trousers' seams, weave and folds at the knee, the
wrinkles now the worker's), a walker followed (fc/f7p0: the tank top whole at the arm hole and side), a talker's arms
(fc/f7p3: the shirt whole with the arms up), shadows from above (fc/f7shad, 180 frames: every shadow joined at the
feet, the body's shape), the walkers' track (fc/f7trk, 30 s: no turn over 20° in a frame, worst 9.3°; but walkers 8
and 17 overlapping for 64 frames, closest 0.14 m, 17 coming back out from the inner limit to its own circle and
overtaking 8 from just behind across its line; walker 1 passing two standing people at 0.36 m). The 8 Dec film's 0
close frames was luck: the offline replay had shown a few (11 a thousand pair-frames). Open.

**What live cloth costs to make people** (Kobina, 9 Dec: "without cloth physics, what is the cost of making
people?"). The playground's `?cloth=skinned|live` (street-life.ts, passed to spawn.ts `cloth`; left out, the window's
rule) on the same build, ab/spawnprobe.mjs (19, uncapped, live/skinned interleaved L S S L, then the ladder D S S D):

| 19 people | live cloth (the window's rule) | skinned (no cloth physics) |
|---|---|---|
| close, all 19 made | 225, 246 s | 63, 64 s |
| close, one person as the crowd grows | 1.7 s rising to 20–33 s | 1.5–5 s, flat |
| close, workers made | 96 | 59 |
| close, frame p50 / p99 (6 s) | 12.8–13.3 / 22–24 ms | 15.8–16.3 / 31–33 ms |
| close, poses shown a second each (ab/poserate.mjs) | 19–34 (about 31) | 33–58 (about 41) |
| ladder, all 19 made (1 with live cloth at the end) | 88, 73 s | 59, 57 s |
| ladder, workers made | 90, 86 | 59 |
| ladder, frame p50 / p99 (6 s) | 6.8–8.7 / 62–66 ms | 7.9–8.8 / 19–39 ms |

So the making that grows with the crowd is live cloth's (four workers a person and its stepping, all the time), not one
worker or more a person in itself, as written above: without it a person is made in about 3 s however many are
walking. The frame up close is heavier without it only because the people are posed more often: live cloth holds a
person's poses to its own step; skinned, they are posed as fast as the round trip allows. On the ladder live cloth
starts and stops as people cross the finest level, and its long frames show (p99 62–66 against 19–39 ms).

### Faults found on the way (not mine to change without his word: the clothes)

- ~~Near level, from behind: black shards on the back of the jacket (every age, adults too); clean at close.~~
  Not the clothes: the base layer of every person after the first on a page (§5, the shared index), fixed.
- A child in an adult maxi skirt (no child version, fitted to her): the hem lopsided at middle and far, a pointed flap
  at near, a pale shard at the hip.
- Far level: the top's hem a saw's teeth over the skirt.
- The body's shadow-depth material re-picks its program twice a person a frame: the lashes' alphaTest crossing 0 bumps
  its version (three's alphaTest setter), about 0.45 ms a frame at 19.
