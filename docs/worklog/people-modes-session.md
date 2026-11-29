# People window: Clothes, Rig, Pose, Animations (18 Nov 2026)

Kobina, 18 Nov 2026: "let's build a character rigging and posing tools for the full character editing modal.
currently we can only edit their clothing. let's make that the clothes view/mode and add the modes for rigging,
posing, and animations preview".

The window is the People window (`src/editor/ui/HumansLibrary.tsx`, Assets > Full-body people). It had View and
Edit; it now has four modes for every person, Tab to the next. Nothing is committed.

## What each mode is

- **Clothes**: what Edit was. The main character's garments sized by their rings, unchanged. A street person: the
  Look section (the picture's only), which used to sit under View.
- **Rig**: the skeleton over the body (18 bones, the rig every person here plays on), a bone picked in the picture
  or in the Bones tree, its facts (what it hangs from, what it carries, its length, where its joint is, how many
  vertices it moves), and the body drawn in that bone's share of it (grey none, blue, green, yellow, red all). "Stand
  in the pose" stands the body as posed in Pose. On the main character a brush paints the picked bone's share:
  Add, Take away (Shift), Smooth, a size and a strength, Mirror, Through the layers (his skin, each shirt, his
  trousers under the brush, or only the layer hit). One undo step a stroke. "As packed" puts a bone's weights, or
  all of them, back.
- **Pose**: Turn (R) turns the picked bone about its joint with the gizmo or its three numbers. Move (M) drags a
  hand or a foot and its arm or leg is solved to reach; it drags the hips, and the feet stay where they stand (a
  switch in the bar: off, the whole body moves). Starts: At rest, T pose, A pose, From the clip's frame. Mirror,
  Left to right, Right to left. Poses kept by name (stand in one, keep again, rename, throw away). The whole-body
  controls are `src/npc/pose.ts` CONTROLS (the car editor's driver's are some of them), the fingers' only for hands
  that have finger bones (the Sketchfab people; the main character has none).
- **Animations**: what View was, plus a transport under the picture (first frame, a frame back and on, play, the
  frame's slider; `,` and `.` step, Space plays), a Bones switch, and "Pose from this frame".

## How it is built

- `src/editor/peoplePreview.ts` (the stage): the body either plays its clip or holds a pose. A pose is a one-row
  texture laid out as a frame of the clips; the stage's programs' `uAnim` is its own uniform, pointed at the pack's
  clips or at that row. The Rig's colours are GLSL added to the stage's own copy of each body program in its
  `mk()` wrapper. **`src/npc/materials.ts` is not touched: the game's programs are as they were.** A pose's fingers
  stand in the place of the skeleton's relaxed hand in the stage's own hand-shape texture, put back after. The bones'
  matrices are worked out on the CPU each frame as the shader does (two frames blended, the pose left blended out)
  for the skeleton and the brush.
- `src/editor/rig/skeleton.ts`: a pose as data (`{ v: controls, t: each bone's own turn in degrees, at: the hips }`),
  its matrices (through `posePerson`), a clip's frame read from the clips' texture, a frame as a pose, the two-bone
  reach, mirror and copy-side. `skeletonView.ts`: the bones, the pick, the gizmo. `paint.ts`: the brush.
  `poseRow.ts`: the row's reads and writes.
- `src/editor/modules/characterRig.tsx`: the row "Rig and poses" under Street life. Its data: `pose`, `poses` (text),
  `w0`, `w1` (his painted weights, base64). Save writes them to `settings.rig`.
- `src/npc/heroRig.ts`: his painted weights as a patch a level (changed vertices, four bones, four shares), applied
  in `loadHero` (`src/npc/hero.ts`) and set at the game's start (`src/main.ts`). A patch carries its level's vertex
  count and a sum over its first positions: a pack built again is left alone and the editor says so.
  The light level's patch (`w1`, Low and Medium draw it) is made by the editor at each stroke: each light vertex
  takes what the nearest full-level vertex of the same mesh has, where that one was painted.

## What was checked, in the window (my own Browser tab, :5186)

Sheets: `docs/screens/look/people-modes/modes.jpg` (the four modes, six windows) and `checks.jpg` (eleven views).

- Rig, main character, Chest: front, back, side, from above, from below. Left hand, Left forearm, Left upper arm,
  Left shin. Street woman: Head, Left hand close up (the hand's share takes its fingers').
- Pose: gizmo turn of the left upper arm (49° read back), hand dragged up (the elbow bent, the hand kept its
  facing), hips dragged down 28 cm with the feet staying (knees 85°). A set pose from front, back, and close up
  with the bones off. T pose on a built-here man (the rig's skeleton) and a Sketchfab woman (her own): bones
  inside the limbs on both. Fingers: fist and fan on the Sketchfab man.
- Brush: a stroke at rest, a stroke while squatting, Smooth, Mirror. Undo put the weights back exactly (bone sums
  equal, patch empty).
- Animations: walk held at a frame with bones on, jog frame 8 of 22, Turn round held mid-turn (the bones turn
  with the body). Stepping: 2, 3, 4, 5, 6 then back.
- Clothes: his rings, gizmo and panel as before. A street woman: the Look.

Found and fixed on the way: the brush's bar was wider than the room beside the toolbox (size and strength moved
to the panel); a frame put by the slider read back one short; the "none" grey was too dark to read the body; the
bones hid a hand close up (they thin as the eye comes close); Mirror by vertex partners was patchy (his two sides
are not the same vertices: 17% have a partner within 2 mm), now by place (27.2 against 24.5 vertex-shares on the
two arms for one stroke).

Not checked: a real Save and a reload of the game with painted weights (a scripted Save would write his live
`public/edits/world.json`); the game's path was tested alone instead (below). The window under about 1,150 px
wide: the mode tabs wrap, the bars clip.

## The game's side

`node` test of `src/npc/heroRig.ts` (scratchpad `rigtest/test.ts`, 51,377 vertices, 5,000 painted):
settings then model: applied; model then settings: applied when they came, attributes marked once; a model of
another pack: untouched and marked stale; level 1 with no patch: untouched; rubbish: not a patch.

```
Perf: the main character's painted weights
Scales with: vertices painted (0 until something is painted)
Frame: nothing runs a frame; no program changed (src/npc/materials.ts untouched)
Load: 5.1 ms once for a patch of 5,000 vertices (node, cold); 0 with nothing painted
Draws / triangles / GPU MB: unchanged
Download: about 13 characters of world.json a painted vertex (67 kB for 5,000), and the light level's
Per preset: the same on all four (High and Ultra draw his full level, Low and Medium his light one)
Bench flight: not run (no frame code changed)
Not measured: the load cost in the browser
```

## Choices made, for Kobina to overrule

- Joints are shown, not moved. Moving one means the clips' joint places baked again for that skeleton, and the
  physics, the drivers' poses and his clothes' rings all know where the joints are.
- Only the main character's weights are painted. A street person's mesh holds every garment it can wear in one
  place (shorts and trousers, three skirt lengths), most hidden: a brush would paint what cannot be seen.
- A kept pose is not played by anything in the game yet. Here it stands the body for Rig and for judging clothes.

## Seen with the new tools (his pack's, not this work's)

- The main character's chest carries a tenth to a quarter of the upper arm well onto the pectoral: with the arm
  raised 80° the skin under the armpit pulls into a sheet (`3-rig-in-pose.jpg`).
- The Sketchfab woman's sleeve cap stands up in a spike when her arm is raised.

## Files

New: `src/npc/heroRig.ts`, `src/editor/rig/{skeleton,skeletonView,paint,poseRow}.ts`,
`src/editor/ui/peopleModes.tsx`, `src/editor/modules/characterRig.tsx`.
Changed: `src/editor/ui/HumansLibrary.tsx`, `src/editor/ui/humansLibrary.css`, `src/editor/peoplePreview.ts`,
`src/editor/modules/index.ts`, `src/npc/hero.ts`, `src/main.ts`.

## Driving it from a script

```js
await __accra.editor.setOpen(true);
const m = await import('/src/editor/ui/HumansLibrary.tsx');
m.openPeople(-2, 'rig');            // -2 the main character; 0..7 built here, 8..11 Sketchfab; 'clothes' | 'rig' | 'pose' | 'anim'
const st = window.__peopleStage;    // st.turn, st.tilt, st.zoom, st.aim, st.pan; st.bonesNow; st.weights()
```

The pane's screenshots are files (the tool prints their path): copy them for a sheet. Do not Save from a script.

## 18 Nov, later: his trunk let go of his arms ("Yes, fix it")

The fault the Rig mode showed: with an arm raised, a sheet of his chest's skin pulled out under the armpit.

**Cause.** His weights are the street's Sketchfab man's nearest points' (`tools/npc/hero/rig.py weights`). On the
street man the upper arm's share of the trunk ends 16 to 20 cm from the shoulder joint. On him it runs past 30 cm and
across his middle: 1,144 trunk vertices carry a mean 19% of the upper arm, and an arm 80° out drags them 3.5 cm on
average, 14.5 cm at most.

**Fix.** `tools/npc/hero/arm_share.py` (new): each vertex of his trunk (`rig.part`: what is not joined to a hand once
a ball round the shoulder is cut out) keeps its arm's share within 12 cm of that shoulder's joint and loses it by
20 cm, eased between; what it loses goes to its other bones. 12 cm is past where his arms meet his trunk (10 to
12 cm), so nothing steps at that line. A shirt's body (told from its sleeves by the shirt's own surface, the same
ball cut: `sleeves()`) lets go as the nearest of his trunk's skin does. Written as the brush would keep it: a patch
for his full level (4,539 vertices) and one for his light level (1,944), 86 kB in all, in `public/edits/world.json`
`settings.rig`. Only that key was inserted (as text, the rest of the file byte for byte; a copy of the file before
is in this session's scratchpad). "As packed" in the Rig mode takes it off.

    cd pipeline && uv run python ../tools/npc/hero/arm_share.py OUT.json

After: his trunk's skin is dragged 1.0 cm on average, 6.0 at most (full level); the light level's changed vertices
1.8 cm on average before, 0.5 after.

**Looked at** (People window, the game's own program and model; `docs/screens/look/hero-armfix/before-after.jpg`):
arm 80° out from the front, behind, below, above and close on the armpit both sides; both arms forward 85° from the
side and behind, close on the flank; both arms up 150° front and back; a running swing; the Fast run clip at two
frames, before and after; each of his three shirts with an arm out and one forward, front and back.
**In the game** (look server, `run.html?game=1&ui=0`): the player's model's weights are the pack's plus the patch,
byte for byte, on High (full level) and with `playerModel:1` (light level); eleven views of him standing
(`sheet-game.jpg`). **Not seen in the game: an arm raised.** The road-rage key did not start a move from a script,
and the playground pages do not read the world's settings.

**Tried and dropped:** easing the weights across the arm-trunk line (nothing to see); giving a shirt's sleeves the
weights of the arm's own skin (spikes on the sleeves' tops, the tears not cured).

**Still there, in the pack too:** a crumple a few centimetres across in the armpit's crease when the arm is up (the
hollow's skin folding); with the arms right up the shoulders do not lift (the rig has no collarbone bone); his
shirts' sleeves show dark shards under a raised arm (see the next section: not their weights).

**For whoever saves next:** an editor page that was open before 22:40 on 18 Nov has no `rig` in its settings and
drops the key from the file when it saves. Reload the page first.

Perf: nothing a frame; at load the patch of 4,539 vertices is read and written once (about 5 ms measured in node for
5,000); world.json is 86 kB larger.

## 18 Nov, late: his shirts' sleeves ("Yes, fix sleeves"): not done here, and why

What I had said about the sleeves was wrong. Their weights are sound: `dress.weights` gives a sleeve's panel its
arm's skin's weights, and past the first quarter of a sleeve 86 to 99% of it follows the arm (measured, colour-block
tee). The dark shards are there with his arms down, with every clothes setting as made and without the weights
patch, in the People window and in the game (playground, the pack as built:
`docs/screens/look/hero-sleeves/pg_sleeves.jpg`).

What they are, measured on his pack's full level (scratch `rigtest/spikes.py`): each shirt has 102 to 134 triangles
folded against their own normals (81 to 93 of them on the sleeves) and sleeve points standing up to 13 cm off the
cloth round them (95th centile 2 cm); drawing the cloth two-sided or drawing all his hidden skin changes nothing.

**Another session is on this now.** `tools/npc/hero/build.py` and a new `tools/npc/hero/uncover.py` were being
edited at 23:06 to 23:10 on 18 Nov, from Kobina's report that day ("tears between their neck and shirt collar, upper
arm and sleeve, ankle and footwear"): the shirts' fold shading (black where the arms hung: `FOLD_FLOOR`,
`FOLD_SPREAD`), what the clothes really hide, and every triangle wound as its normals face. I stopped rather than
edit the same scripts and build the same pack twice. Not covered by what I read there: the sleeve points standing
centimetres off the cloth.

**For that session:** `public/edits/world.json` `settings.rig` holds a weights patch keyed to the pack's vertices
(their count and a sum over the first 4,096 bytes of positions; `src/npc/heroRig.ts`). A pack whose vertices keep
their order and places keeps it. One that does not leaves the patch unapplied (the Rig mode says so): run
`cd pipeline && uv run python ../tools/npc/hero/arm_share.py OUT.json` again and put its two strings in
`settings.rig`.

## 19 Nov: the main character re-added from his original, on his own skeleton

Kobina: "my hero character model is completely broken ... I have the original at models/Men package ... let's re-add
him from there". His answers: what is broken is his body when he moves, and his clothes; rebuild him with a new rig
on his own body (same 18 bones, so the clips, the physics and driving keep working); I take over his build and keep
the other session's changes to it (`build.py`, `uncover.py`). Later that night: "I can customise the clothing so
ignore that": the clothes' fit is his to adjust in the editor; I stopped there.

**Live since 02:20 on 19 Nov.** The pack before it: `models/hero-backup-2026-11-19/` (copy its `hero*` files back
into `public/data/v1/npc/` to undo; the game's code draws either). Nothing is committed.

### What was wrong

His joints were not his. `rig.skeleton()` took "skeleton 2's joints" from the clips' first frame, as the physics
does (`wasm/accra-phys/src/anim.rs`: "their joint is where the rig's is"). That gives the rig's own joints again to a
centimetre or two, not the Sketchfab man's: with the joints the pack itself bakes the clips on
(`vehicles.json driver.rest`) every bone keeps its length through all the clips to 0.08 cm; with the worked-out ones
bones change by up to 8.85 cm. The street man was fitted onto the hero bent about those wrong joints, and the hero
was built and drawn on them: his elbows bent 6 cm down his forearms, his wrists 4 to 6 cm inside his hands. His
weights were the street man's nearest points', which gave his upper arms a fifth of his chest. In the game that showed
as sheets of skin from chest and back to the elbow as his arms swung (`docs/screens/look/hero-before-after-in-game.jpg`).
The build had also stopped running on 12 Nov (the street man's finger bones).

### What he is now

- **His joints** (`tools/npc/hero/skin.py joints`): the street man fitted with his true joints gives the trunk's and
  the shoulders'; each hip, knee, ankle, elbow and wrist is at the height his own body has it (`HIS`: shares of his
  height, read off renders of him with rings round his limbs every 1.5 cm) in the middle of his limb there. The
  street man's proportions are not his (the fit's wrist stood 5 cm up his forearm, its knee 6 cm up his thigh), and
  his arms are shorter than a body's usual, so the tables do not do for them.
- **His own skeleton** (`skin.py heads`, `hero.json heads`, version 5): his trunk's joints as he stands, his limbs
  hanging the way the rig's do at rest, each bone his own length. His hips' joint is set so he stands as much taller
  than the rig as his legs are longer (1.028), which is what the physics moves his hips by.
- **The game poses him on it.** `Anim::set_heads` / `Game::set_skeleton` (Rust, wasm rebuilt) take a skeleton's joints
  outright; `game.ts` gives the hero's as the skeleton after the pack's (3) once he is drawn and puts the player on
  it; the live pose rows have that skeleton's columns (`GameDraw` is made with one skeleton more). A pack without
  `heads` is drawn on skeleton 2 as before. Street people are untouched.
- **His weights** (`skin.py weights`, `bind.py`): Blender's automatic weights on his own mesh (welded, cleaned), with
  collarbone and pelvis helper bones folded into the chest and hips, his halves made alike, each part kept to the
  bones it may hang from.
- **The People window** shows him on the same joints: his frames are worked out as the physics does
  (`src/editor/rig/skeleton.ts ownMatrices`) and drawn through the pose's row; Rig and Pose use his joints as rest.
- **His clothes**, as far as I took them before he said to leave them: each shirt's wad under the arms laid flat
  (`dress.unfold`), its knots of slivers tied to points (`dress.tied`), small holes closed (`dress.patched`), the
  cloth below the waist eased thirty rounds so the hem moves as one curve, and the pants' tuck under a shirt no
  longer pushed out through it where the shirt's normal faces in (`dress.tuck`: that was the black tooth at his
  right hip).

The old weights patch is gone: `settings.rig` removed from `public/edits/world.json` by exact text (nothing else in
the file changed; a copy from before is in the session's scratchpad), `tools/npc/hero/arm_share.py` deleted.

### Rebuild

    cd pipeline && uv run python ../tools/npc/hero/build.py --out=../models/hero-stage/new    # about 100 s
    # look at it: a data folder that is v1 with the staged hero in place of the live one
    #   public/data/<name>/ = links to ../v1/*, npc/ = links to ../../v1/npc/* but hero* to the staged files
    #   (a new <name> each rebuild: the browser keeps the old files of a name it has seen)
    cp -p models/hero-stage/new/hero* public/data/v1/npc/                                       # live

The Rust change needs `npm run wasm -- phys` only if `anim.rs` or `lib.rs` change again.

### Checked, in the game (physics test page, the pack as the game loads it)

`/playground/stamina.html` on the look server, driven from the hidden pane (`tools/look/hero.ts` for the views; keys
sent as events with the page's view following him; the physics paused to shoot a pose from every side). Shots:
`docs/screens/look/hero-rerig-game/`.

- standing, jogging, sprinting: 16 to 23 views each (front, back, both sides, four corners, close on chest, back,
  each arm, legs, feet, hems, neck, from above and below, from across the road), in the colour-block tee and as
  Kobina has him saved (hat, tee and shoes off);
- the old pack the same way, for the pairs (`hero-before-after-in-game.jpg`);
- seated at a car's wheel (both hands on it): 8 views;
- his light level (`playerModel:1`), sprinting, in a shirt and bare;
- all three shirts mid-sprint;
- the People window, Pose mode: rest and arms raised from six views (`docs/screens/look/hero-rerig-window/`);
- the live page after the copy: the player's record names skeleton 3, the pack is version 5 with 18 joints, the
  page's vertices are the pack's (51,377).

### Not checked, and what is still wrong

- **A fall, a knock-down, getting up** on his own skeleton: the test page's shove and drop did not act on the
  player from a script. The ragdoll is made from the same joints as his pose; not seen.
- **An arm raised in the game** (the road-rage move does not start from a script): seen in the People window only.
- **The city game's own page** and night: not opened (the hidden pane does not run it); the playground is the same
  game code and pack.
- **The People window's Animations and Rig modes** on his own joints: the look server stopped during that run; Pose
  mode was seen, the others only type-check.
- **Clothes** (left to Kobina): a skin-coloured patch on the trousers at his left hip with the shirt off (the tuck
  under a shirt takes the pants in under his skin there); the tie-dye and V-neck shirts' hem fronts ragged and a
  small tear at the back of one armhole mid-sprint; thin dark slivers at the back of each armpit; on his light level
  the colour-block tee's colour edge is jagged (it was before) .
- **His elbow's height** is read by eye to about a centimetre (`HIS` in `skin.py`): move it there if a bend looks high
  or low.
- **Street people in the physics are still posed on the rig's joints, not their own** (the fault found above): anyone
  of skeleton 1 or 2 the game takes into physics bends at the wrong places. The fix is now small
  (`game.set_skeleton(1, rest.f)`, `(2, rest.m)` from `vehicles.json`), but it changes the proportions every tuned
  gait and ragdoll has run on, so it is Kobina's call and wants the physics session's eye.

Perf: the main character on his own skeleton
Scales with: the one player; nothing with the city or the session
Frame, before -> after: not measured (the Browser pane was hidden all session: frame times from it mean nothing). By
  construction the same work a frame: the physics reads one more row of joints, the page writes the same 18 texels
Draws / triangles / GPU MB / heap MB: 1 draw as before; full level 62,942 -> 62,294 triangles drawn as built (51,377
  vertices both); light level 18,634 -> 17,749 (17,094 -> 16,696 vertices); the live pose texture is 18 texels a row
  wider
Main thread: unchanged   Worker: unchanged   Download: hero0.bin 2.78 -> 2.79 MB, hero1.bin 0.96 -> 0.94 MB,
  hero.json +0.6 kB, the physics wasm +792 bytes, world.json 86 kB smaller
Per preset: the same on all four (Quality.playerModel picks his level as before)
Bench flight: not run (it does not draw the player)
Not measured: frame time on any preset


## 19 Nov (later): the shirts' hems, and his clothes in the wind

Kobina: "why causes the clothing ragged hem", then "let's fix it / also, can we add cloth reaction to wind?"

### The hem

My first answer (the hem's weights jump between neighbours) was wrong; measured with `tools/npc/hero/hemcheck.py`
(his meshes from `build.py --dump=FILE`, posed with one thigh forward and one back, each hem measured and drawn), the
hem's own weights were already smooth. What showed as a torn hem was three things:

1. **The pants came through the shirt** just above the hem. The shirt's weights came from his skin, eased over its own
   uneven triangles; the pants 8 mm under it moved a little differently by his hips, and came through in teeth.
   `dress.over_pants`: below the pants' top a shirt takes the pants' weights at the nearest point of them and stands
   15 mm off them (`GAP_HEM`).
2. **The hem's edge was notched at rest** (its points up to 16 to 31 mm off their own line: the source meshes' edge).
   `dress.even_hem` eases the edge's points, and their weights, along the edge. After: under 1.3 mm at rest, under
   2 mm in the sprint pose.
3. (With the wind) each hem point moved along its own uneven direction: a shirt's directions are eased over the cloth
   where it hangs loose (`build.py model`).

Seen in the game (playground, the pack through a data view, then live): sprinting in the three shirts and bare, 16
views each on his full level, 8 on his light one (`docs/screens/look/hero-wind4/`, `hero-hem-before-after.jpg`). The
hems are clean lines; no pants through them.

### The wind (Quality.heroCloth, 1 on every preset)

- The pack (version 6) carries how loose each cloth vertex hangs in its normal's spare byte (`dress.loose`: a shirt
  from nothing at the armpits to all at the hem, sleeves to four tenths, trouser legs a quarter; shoes and hat none).
- `heroMaterial` (`cloth`): in the vertex shader a loose vertex moves outwards along its direction, billowing where
  it faces down the wind and pressed where it faces into it, with ripples running down the wind, and its lighting
  leans with the ripples. Outwards only, so it never goes into him.
- The wind he feels is the weather's (`heroWorldWind`, set by `main.ts`) less his own speed (`GameDraw.heroWind`), so
  a sprint presses his front and flaps his back. Nothing moves in still air at a stand.
- Not in the People window (its material is made without `cloth`).

Not checked: the city game's own page (weather's wind there; the playground has the default breeze), night, a
vehicle (his speed in a car is the car's: his shirt would flap hard in a closed car; not looked at), the motion
itself (stills only: the pane is hidden, so I could not watch it move).
Still wrong, left: the armhole slivers and the skin patch on the trousers at his left thigh (as before).

Perf: the main character's clothes in the wind
Scales with: the one player; nothing with the city or the session
Frame, before -> after (synchronous renders with a 1-pixel read, median of 9 x 80 frames, M3 Pro, 1280 x 800,
  playground stamina page, his full level, the pane hidden): heroCloth 0: 1.797 and 1.798 ms; heroCloth 1: 1.799 ms
  (no difference outside the noise)
Draws / triangles / GPU MB / heap MB: unchanged; a byte a vertex more (51 kB full, 17 kB light)
Main thread: a dozen operations a frame (GameDraw.heroWind), nothing made   Worker: none   Download: hero0.bin
  +54 bytes, hero1.bin -1.6 kB
Per preset: 1 on all four; 0 = no attribute, nothing in his program (checked: no aLoose with heroCloth:0)
Bench flight: not run (it does not draw the player)
Not measured: uncapped frame intervals on any preset (the pane was hidden); phones

### The cloth playground (19 Nov, Kobina: "cloth wind reaction should get a playground")

`/playground/cloth.html` ("Clothes in the wind", on the hub with the others; `src/playground/subjects.ts` `cloth`,
`Panel.tsx`): the main character on the straight with
- the wind over the ground: strength (0 to 25 m/s; Still, Breeze, Strong, Squall) and the side it comes from (the
  compass, or his front, back, left, right as he stands);
- how the cloth moves, as shares of the game's own (`heroClothTune`, a uniform his material reads: out, ripple depth,
  trail, ripple speed): tried on the page only, the game leaves them at 1; the values he likes get written into the
  shader;
- what he wears (shirt, and shirt, hat, shoes on or off), views of him and his hems;
- a read-out: his speed, the wind over the ground, the wind he feels and from which side, how far the hem moves.
The wind now runs on the game's clock (`GameDraw.heroWind(now)`): slow motion slows the cloth, and Held freezes it
with the wind he felt kept, so it can be looked at from every side.
Checked in the pane (hidden, frames driven by hand): the page and panel load with no errors; Squall from his front
gives 18 m/s on his face and his shirt's back billows, from his left pushes it to his right; held, the clock stops and
the felt wind stays; at a quarter speed the clock runs at 0.3 of real time. Not checked: the sliders by hand (set
through the page's buttons only), the motion to the eye.
