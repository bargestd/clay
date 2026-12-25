# Clips that share their parts, people who sit in different ways, and what is held in the hands (moves, 25 Dec 2026)

Part of `docs/research/water-play/PLAN.md` (the session called **moves**). Nothing is committed. No frame timings were taken, as asked.

## What was asked

- Kobina: "the sitting pose at the beach is only one, please get some more"; "if you can extend animations/poses so that if there are
  ones with shared parts they are kind of reference/instanced/shared to reduce storage/download/memory footprint, let's explore it".
- Kobina, directly, later the same day: find the parkour, climbing and wall work of 2 Dec and bring it into the game; and a phone held in
  the left hand, the right or both, looked at or not; a phone at the ear; pressing it; crawling and crouching; fight moves with blocking
  and dodging; shooting with a rifle or a handgun; hitting with wood or a baton.

## Research, short

- **ACL** (the compressor Unreal ships since 5.3, https://nfrechette.github.io): the CMU library goes from 1,429 MB to 66.6 MB at a largest
  error of 0.01 cm, measured 3 cm out from each bone (https://github.com/nfrechette/acl/blob/develop/docs/cmu_performance.md). Most of that is
  finding what does not move: 34 to 42 % of tracks are at the bind pose and 44 to 52 % constant; only 8 to 19 % are animated
  (https://nfrechette.github.io/2020/08/09/animation_data_numbers/). Its order of aims: accuracy, then speed to read, then size
  (https://raw.githubusercontent.com/nfrechette/acl/develop/README.md).
- **Parts shared between clips**: Unity's layers with a mask a body part, and its Mirror switch on a state
  (https://docs.unity3d.com/Manual/AnimationLayers.html, https://docs.unity3d.com/Manual/class-State.html); Uncharted's partial and additive layers
  (https://www2.slideshare.net/naughty_dog/creating-a-character-in-uncharted-drakes-fortune); Battlefield 4's layered animation
  (https://gdcvault.com/play/1020584/).
- Unverified (the pages did not open): ACL's post on quantisation, Unreal's page on additive clips.

## What was found in our own files

Four fifths of every row of `people.bin` was the same motion written again for each of 12 more bodies. It can be worked out from the first
body's row and the body's own joints. Most seated clips move from the waist up only.

## The decisions

1. **One store of parts** (`wasm/accra-clips`, `tools/npc/clips.py`): a clip is six references (hips, each leg, trunk, each arm) into a table of
   parts, a mirrored arm or leg is the same part turned over, each track is coded as differences to a tolerance in mm at the hand or foot. Three
   files: `clips.bin` the street's 87, `clips.game.bin` the player's 63, `clips.kit.bin` the 35 of crouching, jumping and climbing. The old
   ones are gone from `public/` (`bar.*`, the clips in `people.bin`, `moves.bin`, `rage.bin`, `mocap.bin`); their sources are in `npc/src/`.
2. The street's rows are made once at load, in a worker that then ends. `Quality.barLife` says which clips; the texture is 4,096 rows on every preset.
3. The street's rules stay in frames at 30 a second; footfalls go by the clip's own index.
4. The physics reads the stores itself. The editor, the tools and Adam's playground ask the same Rust for a pose.
5. A seated clip keeps its legs apart: 18 leg poses (19 now), any of them under any seated top. They ride in a number the shader already had.
6. Seat height: the feet stand on the floor and the knees give; above the highest step the hips are on the seat and the feet hang.
7. **Who sits how** is one choice in Rust (`wasm/accra-sim/src/sit.rs`) from the seat, the table, age, sex and who sits beside them.
8. Where a seat is comes from `wasm/accra-trade/src/seats.rs`, at run time; chairs at bar tables were pushed in so that hands reach the table.
9. Phone clips for the other hand and for walking are made from parts already in the store, not downloaded.
10. The People window plays the player's own clips on the page, not through the street's texture, which is full (4,095 of 4,096 rows).
11. **Skirts on a lap** are a rule in Adam (`src/human/lap.ts`): no data, the two near levels, only for seated people in skirts.
12. One list of names and groups for clips on every page (`src/npc/clipNames.ts`).
13. **The moves kit of 2 Dec is in the game on all presets** (`Quality.gameMoves`); walls are climbed up to 3.5 m there (`foot.climbWall`).
14. What the player holds is placed by the physics, arms to it by reach, over a captured clip (`wasm/accra-phys/src/hands.rs`, `character/ready.rs`).
15. **Bat and baton strokes are captured ones**, cut from Mixamo's two club combos: three with both hands for the bat, three with one hand for the baton, each with its own
    step. (They were punches with the arm posed until Kobina had saved the combos, 25 Dec 09:28.)
16. **Children and teenagers cannot be struck or shot**: they run. The player can be hurt but not killed.
17. The hands have their own button words, because the others were full; the fishing rod keeps the left mouse while it is out.
18. A shot is told to the street: walkers within 45 m run for 9 s.
19. **Trouser legs follow their own leg** (`tools/npc/people/shins.py`): Adam's packs had cloth below the knee and the crotch tied to the thigh and the
    hips, and it tore into strips on a seat. 87,125 corners in 702 files changed; the same rule runs in `adam.py`, so the next pack has it.
20. The weapons come from one CC BY pack, through the remesher (below). The handgun's slide does not move: it is not a part of its own in the source.
21. The phone is made in code: a plain slab with a screen drawn on it, no brand. Marks of shots go on the still world only, not on cars or people.
    What is held casts no shadow yet (the fishing rod does not either), and a shot's flash lights nothing.

22. **Only the grip on a club is ours.** In the two-handed combo the line from one fist to the other is the bat, and it lies the same way in the capture's hand all
    through (within 10 degrees), so that way is used for the one-handed combo too. The arm is then set so our own hand closes on that handle, the elbow's place
    searched over the whole stroke (`hands_bake.mjs` `elbows`) so that the forearm rolls over and back and never flips.
23. **A leg all but straight bends the way it bends just before and after** (`mixamo_bake.mjs`): eleven of the kit's clips turned a whole leg about for a
    frame or two, because the capture's knee was a few millimetres behind the line. Three captures that lost a foot or an arm for a few frames are mended
    (`mocap/bake.mjs` `mend`: `jumpDown`, `vaultDive`, `flipFront`).
24. **Two of the street's standing motions twitched** (`idleHip`, `idleCrossed`: the left forearm turned 90 to 135 degrees on the spot from one frame to the
    next, since October). Steadied in `clips.py`; the elbow, the wrist and the hand's bend stay where they were. The only old clips changed on purpose.
25. Somebody beside a person who is drinking or on the phone holds nothing, so two neighbours are never alike.

## The keys (on foot)

| Key | Pad | Does |
|---|---|---|
| Tab, Shift Tab | cross, sides | next or last thing in the hands: nothing, phone, wood, baton, handgun, rifle |
| I | cross, foot | the phone: out and looked at, only held, away |
| O | | the hand it is in: right, left, both |
| left mouse | RB | press the phone; strike; swing; fire |
| right mouse | LB | guard; aim; the phone to the ear and back. Guarding, Space ducks, and with a direction dodges |
| R | right stick | kick; load the gun |

The crouching, jumping and climbing moves keep the keys of their page: Z crouches, Space jumps, vaults or climbs what is ahead.

## The weapons through the remesher

In triangles, each step from the source itself (`tools/models/stepdown.mjs`), sheets in `pipeline/cache/held/*_steps.jpg` (git-ignored). Only the
player holds them, always near the eye, so there is one level of each. Distances are off the source's surface.

| | Source | Steps tried | Ships | Mean, most (mm) | What gave at the next step |
|---|---|---|---|---|---|
| Handgun | 1,416 | 978, 680, 480, 332 | **978** | 0.35, 5.0 | at 680 the slide's catch and the controls on the right smear |
| Rifle | 2,020 | 1,488, 1,092, 793, 590 | **793** | 0.41, 5.2 | at 590 the sights and the stock's edge |
| Its magazine | 392 | 199, 120, 70 | **199** | 0.56, 5.8 | at 120 its ribs and curve |
| Bat | 428 | 300, 200, 140, 90 | **140** | 1.0, 3.8 | at 90 the round end goes to corners |
| Baton | 321 | 218, 149, 99, 70 | **149** | 0.43, 3.3 | at 99 the grip's rings |

## What it costs

No frame timings were taken (Kobina: no benchmarks until he says). Counted instead:

| | Before | After |
|---|---|---|
| Clips to download, street and bars | 6.5 to 6.6 MB | 158 kB (87 clips where there were 48) |
| `people.bin` | 5,641,016 B | 619,016 B |
| The player's clips (moves, rage) | half floats, every bone a frame | 166 kB, 66 clips, and 114 kB for the 35 of the kit |
| Street pose texture | 2,325 + the bars' rows | 4,080 of 4,096 rows, 8.85 MB, the same on every preset |
| Making the rows at load | none | 12 to 21 ms, once, in a worker |
| Weapons | none | 75 kB and a 565 kB picture, fetched the first time something is taken out |

- The shader reads a seated person's legs with the same number of texture reads as before. Nobody holding anything: nothing drawn, no code a frame past one compare.
- Something in the hands: one draw for it (two while a magazine or the phone's screen shows), at most 978 triangles; one draw for sparks and one for marks,
  only while there are any. Marks at most 12, 24, 48 and 96 on Low, Medium, High and Ultra (`Quality.heldMarks`).
- In the physics: one ray a step while aiming and one a shot, two arms placed by reach, for the player only. A step takes 1 us more with a
  phone in the hand and 4 to 5 us more with the bat, the handgun or the rifle, over 10 us for the player alone on a flat ground (`examples/hands.rs bench`,
  native, best of 40 half seconds, M3 Pro); there are 120 steps a second.

```
Perf: shared clips, ways of sitting, the moves kit, things in the hands
Scales with: people drawn (their caps, unchanged), clips in the store (fixed), what one player holds (one thing), marks (Quality.heldMarks)
Frame, before -> after: not run (Kobina: no benchmarks until he says)
Draws / triangles: 0 with nothing held; 1 to 2 draws and 1,177 triangles at most with a gun; +1 draw each for sparks and marks while there are any
GPU memory: the pose texture 8.85 MB on every preset; the weapons' picture only once something is taken out
Main thread: one compare a frame with nothing held; the matrices of one or two meshes otherwise   Worker: rows 12 to 21 ms once at load; heads at tables about +10 us a step for 127 people, 20 steps a second (native bench)
Physics worker: 0 extra with empty hands; +1 us a step with a phone, +4 to 5 us with a bat or a gun, 120 steps a second (native bench)
Download: people.bin 5.64 -> 0.62 MB, clips 6.5 -> 0.16 MB (street) + 0.17 (player) + 0.11 (kit)
Per preset: low, medium, high, ultra: gameMoves 1/1/1/1, heldMarks 12/24/48/96, barLife 1/2/2/2, playerModel 1/1/2/2
Bench flight: not run, and why: as above. The main session measures.
Not measured: any phone or slower laptop; the frame with somebody aiming in a full market.
```

## What is still open

- A shot has no sound (no recording of one here; nothing is synthesised), its flash lights nothing, and what is held casts no shadow.
- People standing at a stand or sitting do not react to shots; walkers do.
- In a fighter's stand a thigh comes through a short skirt.
- Nobody in the game sits on the ground yet; the five ways of it are made and in the People window.
- The shortest body's feet hang 1 to 5 cm from a 40 cm seat, and in `gndFold` its right foot is about 4 cm in the ground.
- The kit: no fingers round a rung, blank walls are climbed as if they had holds, nothing yet for slopes and kerbs, no sounds of its own.
- On Low and Medium the people seen close are the rough level by design.
- **Bullets stop at a building's outline.** Every building is solid as its footprint pulled straight up (`src/gen/collide.ts`, the same on every preset), so under one that stands
  on columns (the stands at Independence Square) a shot stops in the open and its mark hangs in the air there. For the world builder to mend: such buildings solid as drawn.
- One roughness is guessed for all the weapons, and they have no normal map.
- The bicycle in the check `bike-city` (28.6 km/h at most where the committed code gives 35.7, and a fall in a held turn) is the check, not the game and not a fault in anybody's
  work: run natively the sea is flat at 0 and the check's own ground is at exactly 0, so the new wet-wheels drag holds the bicycle (found by water-ride). An earlier
  version of this line blamed another session's physics.
- Only heads turn, not eyes: nobody's eyes move in the street's own packs.
- A vehicle's laid shadow follows a climb now, but across a slope it is still cut off on the uphill side (the beach's quads driving along the shore): the record says how
  steep the way ahead is and not the way across.
- That shadow is as dark as before (0.44). On High and Ultra it is lighter than the shadows round it; the canoes and skis use 0.70 there. It would change every car
  and walker in the city, so it is left for Kobina's eye.
- Street people have no finger bones, so a rider's fingers lie straight over the bar. The locks of hair in front of the ear on one of the women's styles lie flat on the cheek
  in every pose: the hairstyle, not the sitting.
- On Low and Medium the fingers stay open round a bottle or a glass: the rougher bodies' hands do not close.
- Looked through, the drink in a hand is a flatter and brighter yellow than the beers on the tables.

## Which clip is which

Mixamo clips were saved by Kobina's own Chrome, without skin, 30 a second, no keys taken out. The files are in `tools/npc/mixamo/fbx/` (git-ignored: Adobe's
terms let the motion ship inside a game, not the files be passed on). `clips*.json` names the file of each clip.

| File | Mixamo's title | Clips made from it |
|---|---|---|
| seatAsk, seatTalk, seatTalk2, seatLaugh | Asking Question, Talking (seated), Sitting Talking, Sitting Laughing | sitCall, sitArmBack, sitTalk and sitTell, sitLaugh |
| seatClap, seatCheer, seatWait, seatRub | Clapping (seated), Cheering While Sitting, Sitting, Sitting Rubbing Arm | sitClap, sitCheer, sitWait and sitOld and gndCross, sitRub |
| seatElbows, seatLeftOver, seatHandsHead | Male Sitting Pose, its variants 1 and 2 | sitElbows, sitAnkleOver, sitHandsHead |
| seatFCross, seatFKnee | Female Sitting Pose, its variant 1 | sitOverKnee, sitHugKnee |
| seatArms, seatCrossed | Female Sitting Pose 2, Sitting 1 | sitArmsBack, sitLap |
| groundIdle, groundRecline, groundKnees | Sitting Idle 1, Sitting Idle, Male Sitting Pose 3 | gndIdle, gndLean, gndKnees |
| phoneCall, phoneCallF | Talking On A Cell Phone, Talking On Phone | callStand and callStandL (mirrored), callStandF, the arm of walkCall, walkCallF, walkCallL |
| textStand, textStandF | Texting While Standing, Texting | textStand, textStandF |
| fightIdle | Bouncing Fight Idle | fightIdle, clubIdle (the right arm posed) |
| jab, hookL, hookR | Punching (three of its takes) | jab, hookL, hookR |
| cross, uppercut, elbow | Cross Punch, Uppercut, Elbow Punching | cross, uppercut, elbow |
| Two Hand Club Combo | the same | clubDown, clubSwing, clubBack |
| One Hand Club Combo | the same | batonUp, batonBack, batonDown |
| kickRear, kickLow, kickRound | Kicking, Mma Kick (two takes) | kickFront, kickLow, kickHigh |
| blockBody, blockLeft | Body Block, Left Block | guard, block, clubGuard, duck |
| dodgeR, dodgeBack | Dodging Right, Dodging Back | dodgeR and dodgeL (mirrored), dodgeBack |
| hitHeadA, hitHeadB, hitBody | Medium Hit To Head (two takes), Hit Reaction | hitHead, hitHead2, hitBody |
| pistolIdle, pistolWhip, rifleAim | Pistol Idle, Pistol Whip, Rifle Aiming Idle | aimPistol, pistolWhip, aimRifle |
| treadWater, swimUnder, swimToEdge, climbLedge | Treading Water, Swimming, Swimming To Edge, Climbing (Pulling Up To A Ledge) | tread, swimBreast and swimUnder, holdSide, climbOut |
| paddle, fishIdle, fishCast | Paddling, Fishing Idle, Fishing Cast | paddleL and paddleR, rodIdle and rodReel, rodCast |

Downloaded and not used: the rifle set saved last (Rifle Idle, Walk, Run, Kneel To Aim, Punch, Firing Rifle twice, Reloading, Grab Rifle From Back: the rifle is carried,
aimed and loaded by reach over the captured stand and walks, which was looked at before they came), Standing Melee Attack Downward, Horizontal and Backhand, Standing Block
Idle, Standing Idle, seatDrink, seatTable, groundArms, drive, hangIdle, crawlLow, kickLead, blockHigh, dodgeIn, hitHeadC, and the handgun's kneel, walk, run,
shoot and reload (loading is posed on the magazine itself). Posed by us where no capture fits: swimCrawl, standUnder, floatIdle, skiSit, tiller, helm. The
drinks, the dances and the seats at a table are Microsoft Rocketbox's (MIT); the kit's sources are in `tools/npc/mocap/SOURCES.md`.

## Checked by numbers

- Every clip the street had before against the store, on all 13 bodies, every other frame: 0.32 mm on average, 2.4 mm at worst at a joint, 2.3 mm at a
  fingertip or toe (`talk2`, `wave`).
- The bars' 719 stands at Labadi: 1,899 places, none without a seat, 146 people sit, no two alike side by side, hips within 2.0 cm of their seats. The market: 148 stands, 92 sit.
- The hands' own check (`wasm/accra-phys/examples/hands.rs`) passes: phone 8 ways, strikes, guards, dodges, both guns, loading, children never hit. No wrist
  bends past 75 degrees (it was 104 while tapping and 96 while loading: the hand now falls in with its forearm), but 86 with a phone at the ear.
- No joint of any clip turns more than 60 degrees between two frames any more, but in three (`walkStartF`, `getUpBack`, `flipBack`: a foot or thigh, as captured).
- A hand of the player's never moves more than 8 cm in a 60th of a second while a bat swings, 10 cm with the baton (the left one jumped 19 cm on to the bat before).

## Found by looking, and mended (25 Dec, morning)

1. **Nobody was drawn holding the phone or the gun.** The page told the physics which bodies there are from the old built people's list
   (`kit.ppl.names`), which has been empty since the street's people all come from Adam. The player had no body where he is not the main
   character, and everybody taken from the street (knocked down, struck) was worked out on the rig's own joints instead of theirs, wrong in
   size, and the rule that protects children had no list to go by. The bodies now come from the outfits that are really in
   (`src/npc/outfits.ts` `bodies`), told again whenever the outfits change (`src/game/game.ts` `tellSkels`, one compare a frame).
2. **Children and teenagers are never struck, shot, staged or used as partners** on the hands page (skeletons 3, 4, 8 and 9). Decided here.
3. **Backs came through chairs.** Every seat put the hip joints 13 cm before its back; Adam's bodies in their clothes take 15 to 16 cm there
   (measured on ten bodies, six outfits each), and those who lean back up to 26 cm at the shoulders. Now 16.5 cm, and each seated clip says
   how far its shoulders go back (two bits: `seat.rs` `BEHIND`, `clips.py` `leans`): who leans back sits that much further forward and
   ends up leaning on the chair. The plastic chair's back leans itself (22 cm behind the middle at the seat, 30 at the shoulders) and leaves
   more room (`tools/trade/seats.py`).
4. **A thigh came through a dress** where one leg lay over the other. A skirt's middle goes with both thighs, which holds for knees together
   and ankles crossed and not for that. The two poses with a thigh laid over (`overL`, `overF`) are no longer given to anybody in a skirt
   or a dress; ten other ways of sitting are left to them.
5. **On the ground** the same: a skirt was let into every way of sitting there, knees apart and all. A fifth way is made, legs straight out
   and together (`gndOut`), and somebody in a skirt or a dress is given only that one (hands on the thighs, or leaning back on the arms).
   Nobody in the game sits on a mat or a lounger yet; the rule is ready for when they do.
6. **The People window is Adam's window now** (`openPeople` opens it since 6 Dec 2026), not the older stage the seat controls were put on. Its
   Animations list has every new clip (it reads the three files through `src/human/rig/clips.ts`), now by its plain name with the short one in
   the hint. The older window's leg and seat controls still work where it is opened from code (`openOldPeople`).

7. **What the main character held lay wrong in his hands.** Three causes, all measured on his own mesh:
   - *His palm is built about 48 degrees round from the street people's*, so a phone laid by their palm stood edge on in his. He has his own three
     grips now (`hands.rs` `IN_ONE`, `AT_EAR`, `IN_BOTH`): in one hand with the thumb on the glass and the fingers round the far edge, at the ear with
     the fingers behind it and the top under a hat's brim, and in both hands. The hand goes round the phone and the phone rides the hand.
   - *The rifle's origin was on its trigger*, 8.2 cm ahead of the grip, so both hands closed in the wrong places. `tools/models/heldpack.mjs` moves
     it to the middle of the fist (the handgun's was right).
   - *Aimed guns were put further out than the arms reach.* They now come back along their own line until the hand has them. The rifle's stock goes to the
     shoulder, the sights to his right eye and his head tips 11 degrees on to the stock (it went through his jaw).
   Carried only, the elbows hang by the sides (the aiming clip kept the right one at the shoulder's height); with the bat in guard, the right hand brings
   the bat to the left one, which fell 9 cm short. `cargo run --release --example hands holds` measures every hand against what it holds on five
   bodies (0 cm off now), `his` poses the main character with each thing and writes his joints for a drawing of his own mesh.
8. **Adam's window still showed the clips' short code names in its timeline's menu.** Plain names there too (`src/editor/human/AnimBar.tsx`).
9. **A phone floated beside the hand of whoever the player fought.** Everybody on the street carries one, folded to nothing by their clips; the physics
   draws a person without a clip and so left it unfolded. It folds it away itself now for everybody it takes over (`anim.rs` `write_rows`).
10. **Loading the handgun put the left elbow out at the shoulder's height.** Down by the side now, as with the rifle.
11. **An arm hanging beside a plastic chair went through the chair's own arm** (seen on Low). Eight ways of sitting do it (`sitArmBack`, `sitLaugh`,
   `sitCheer`, `sitWait`, `sitRub`, `sitAnkleOver`, `sitOld`, and one of the two with a drink). `clips.py` `hangs` finds them by where the arm passes the
   height of a chair's arm on three bodies, one bit says so (`store.rs` `F_HANGS`), a seat with arms says so by its number (`seats.py`), and the two are never put
   together (`sit.rs`). `examples/sitcheck.rs` fails if they are: 33 sit on such chairs at Labadi and 9 at the market, none with an arm through one.
12. The hands page's test wall stood edge on to the player, so a missed shot left no mark to see. Turned to face him (`src/workers/playground.ts`).
13. **Crouching feet hovered** 3 to 8 cm over the ground (the kit's `crouchIdle`, `crouchWalk`, `crouchBack`): the capture's heel height was taken for the sole's. The bake
   now sets the lower sole on the ground every frame (`mocap/bake.mjs` `planted`): 0.0 cm on the mean, 0.5 cm at most.
14. **A man with his elbows on his knees leant into a small bar table** (seen on Medium). Bar tables stand 35 to 55 cm from the hip joints and ten ways of sitting come further
   than that at a table top's height. `clips.py` `reaches` measures it for each (up to 41, 48, 57 cm or more), two bits carry it (`store.rs` `F_REACH`), and `sit.rs`
   gives a seat only what its table leaves room for. `sitcheck` fails otherwise: 101 people at Labadi and 33 at the market sit close at a table, none leaning into it.
15. **The left elbow stuck out level with the shoulder for most of a second after loading the handgun** (seen in the full game). Only the rifle had the rule that brings it
   down while the gun is held low; both have it now (`hands.rs`), and `examples/hands.rs` follows it through the load and after, on five bodies: 12 cm or more below the shoulder.
16. **Held ready, the bat stood through the brim of his hat** (15 cm from the middle of the head; a brim reaches 19). The hand is 5 cm further out and the bat leans away
   (`hands_bake.mjs` `READY`): 24 cm clear all through the stance.
17. **A bat swung at a wall left a bullet hole**, and so did a fist. Only a bullet leaves a mark now, and only on what stays where it is: not on a car or a bicycle that is
   parked, nor on a pole or a sign that can be knocked away (`hands.rs` `hands_into`, INTO 4; `examples/hands.rs wall` checks all five).

## Company at a table (25 Dec, late morning; the lead's look at the seats)

18. **Everybody looked down at the table.** The captured clips have the head down 17 to 45 degrees. Now heads turn to whoever shares the table, for part of the time:
   - *Who looks at whom* is decided in Rust (`wasm/accra-sim/src/gaze.rs`) from the clock and the table's own number: a turn at talking lasts about 4.6 s, the others look at who
     talks 80 % of the time, who talks looks at one of them, and one spell in six nobody does. No list is searched: each stand keeps who is at each of its places (`Stand.who`).
   - *How far*: the store works out where each seated motion's head already looks, at sixteen places round the clip (`wasm/accra-clips/src/look.rs`), so the turn is only what is
     missing. At most 69 degrees; nobody turns to someone behind them; with a hand at the face or a glass at the mouth the head is left alone.
   - *On the GPU* it is one number a person that was there and unused (the old lean, which nobody seated has): no more bytes a record, no more texture reads; the hair turns with
     the head by the same code.
   - *Telling and laughing* (`sitTalk`, `sitTell`, `sitLaugh`) only at tables of two or more, and more often there. Who comes to a table is decided before anybody sits.
   Checked (`examples/sitcheck.rs`): at Labadi 127 people in company, looking at somebody 47 % of the time, 5 degrees off on average, never faster than 3.5 radians a second,
   never with a hand at the face; at the market 40, 54 %, 9 degrees. No place wrong about who is there after 240 changes of the list. Cost: about 10 us more a simulation step
   for the 127 (natively, on a quiet machine: 40.6 against 30.7; a busy one gave 20), 20 steps a second, in the worker.
19. **The free hand of who sits with a phone hung in the air.** It lies on the thigh now. The first try hovered beside a woman with her knees together (7 to 15 cm over the bone and up
   to 9 to the side, by body), so the hand is brought to the same place on every body as they are read (`rows.rs` `lay_on_thigh`, one bit says so, `RESTS`): 6 to 11 cm over the thigh's bone
   (a thigh is 6 to 9 thick there) and 3 in to 6 out. `cargo run --release --example hands` prints it for every low hand.
20. **The quads' riders** held the bars by an old place for the grips. The new one is in, and every wrist reaches.
21. **A vehicle's shadow went under the ground uphill** (found by craft-models): its laid shadow goes up a climb with it now (`materials.ts` `FLATTEN_CLIMB`), and so does the soft patch.

Looked at after these, in the game: Labadi's tables on Low, Medium, High and Ultra, three with a phone from six sides each, the market's sellers on Low and Ultra, the quads for hire and ridden on High.
`tools/npc/seatshots.mjs` has two more options for it: `--tables=N` (tables with company, from four sides and then every two seconds) and `--clip=` (only who sits in that motion).

## Committed on 25 Dec 2026, and what is not yet

In: the store of clips, the seats, company at a table, the climbing kit in the game (`gameMoves`), the shadows on a climb, the tools. The compiled
`clips`, `sim`, `trade` and `phys` in that commit were built from it alone, not from the shared folder.
Not in, because it is written against the riding, rod and swimming sessions' code, which was not committed yet (`grip.rs`, `rod.rs`, `craft_ride.rs`,
`character/swim.rs`): what the player holds and does with their hands. `hands.rs`, `character/ready.rs`, `examples/hands.rs`, `held.ts`,
`heldpack.mjs`, `playground/hands.html`, the hands' parts of `lib.rs`, `character.rs`, `camera.rs`, `gesture.rs`, `layout.rs`, `traffic.rs`, `game.ts`, `input.ts`,
`shared.ts`, `sound.ts`, `game.worker.ts`, `Panel.tsx`, `subjects.ts`, `heldMarks`, and their credits. It goes in after theirs.

## What nothing loads any more (nothing more was deleted; for Kobina's one yes)

| Where | Size | What |
|---|---|---|
| `models/old-npc-packs-25-dec/` | 7.2 MB | copies of `bar.*`, and of `people.bin` with its clips, from before the store. The originals were taken out of `public/data/v1/npc/` at 05:54, before the word came to delete nothing |
| `public/data/v1/npc/humans.bin`, `humans0.bin` | 13.8 MB | of 6 Dec; nothing in the code names them. Not this session's |
| `public/data/v1/npc/src/` | 13 MB | **still needed**, by the tools that make the clips, not by the game. It is inside `public/`, so a build carries it along: it would be better beside `models/` |

"6.5 MB" of clips before is 5,022,000 bytes that were inside `people.bin` and `bar.bin`'s 1,494,720, and 99,360 more for `bar.low.bin`.

Looked at last, after all of the above: the seats on Low, Medium, High and Ultra, the market on High and Medium, the hands, strokes and guns on their page, the kit on its page,
and the same moves in the full game at Independence Square on all four presets (37 pictures each). Not looked at: the market on Low and Ultra, night, and the kit's climbing
anywhere in the city but over one street wall. (The market on Low and Ultra has been looked at since.)

## The TypeScript left, and why

| Piece | Why |
|---|---|
| `src/npc/clips.ts`, `src/workers/clips.worker.ts` | fetch, start the worker, hand the texture to WebGL. The reading and the poses are `wasm/accra-clips` |
| `src/game/held.ts` | three.js meshes, materials and buffers for what is held, sparks and marks. Where things are comes from `accra-phys` |
| The few lines in `input.ts`, `sound.ts`, `game.ts` | keys, the pad, which sound for which event |
| `src/human/lap.ts` | shader text (GLSL) and the uniforms for a skirt on a lap |
| `src/npc/clipNames.ts` | plain names for the People window |
| `tools/npc/*.mjs`, `clips.py`, `shins.py` | run once on this machine when clips or people are remade; nothing of them ships |

