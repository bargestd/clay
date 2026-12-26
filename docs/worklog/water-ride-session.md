# Riding on the water: jet ski, canoes, fishing boat, and the quad's hands (25 Dec 2026)

Session **ride** of the water play (`docs/research/water-play/PLAN.md`). Kobina asked for it planned well and decided, so the two research
questions were not asked: every choice and why is here. Nothing is committed; nothing was timed in a frame (his word on the beach holds).

## What there is

| Craft | Key | How it goes | Top speed, half of it after | Turns |
|---|---|---|---|---|
| Quad | 4 | as before, the hands now closed on its grips | | |
| Jet ski | 5 | jet from the stern, steers only under power, planes, leans into turns, jumps, throws its rider | 106 km/h, 2 s | 45 deg/s at 36 km/h, 24 flat out, 0 with the power off |
| Canoe with paddles | 6 | stroke by stroke, side after side; W with A or D strokes on the side that turns her | 5 to 6 km/h | by the strokes |
| Canoe with an outboard, 14 m | 7 | tiller at the stern, bow lifts, slow to answer | 25 km/h, 6.8 s | |
| Large canoe, 17 m, and purse-seiner, 21 m | playground | the same, heavier | 23 km/h, 7.6 s; 20 km/h, 10.9 s | |
| Fishing boat | 8 | standing at the wheel in the wheelhouse; F leaves the wheel and the deck can be walked while she goes on | 17 km/h | |

Each call of a key brings the next painting of the kind. F gets in and out, as at a car. The playground (`playground/shore.html`, the group **Ride**)
has a button for each, for two on the sand to be pushed off by hand, and for the quad.

## How a craft works

**She is one more vehicle** (`vehicle.rs` role 10, `ROLE_BOAT`, no wheels) with a hull in place of the wheels (`boat.rs`): twelve strips across her,
cut each step by the water as `swimming`'s `Water::at` has it there. Nothing is scripted: she floats, trims, rolls with whoever is in her, slides
down a wave, broaches, fills and goes over because of what the strips add up to.

- *Up*: what each strip pushes aside, square to the water's own surface.
- *Coming down and running over water*: the water a strip has to set moving (added mass, a half round of its width), as Zarnick's strips do it.
  One sum is the slam after a jump, the lift that puts a jet ski on the water, and the damping of pitching.
- *Across*: a flat plate's drag, a keel's or motor leg's lift. *Along*: skin friction by what is wet, and the wave she makes.
- *Added mass is solved in*, not pushed on as a force: a canoe's is four times her own, and forces alone blow up at any step.
- *Drive*: at the place it acts. An outboard pulls about twice from standstill what it pushes at speed (`Way.grips`: a rule of thumb, unverified).
- *Course*: hands off the keys under power, whoever steers holds the course she had (`kept`). Before that every wave turned her a little and a
  straight run ended in a circle.

**Aboard** (`craft_ride.rs`): walking to her side, over it, in the seat, on deck, off; thrown; pushed off by hand; and the placed craft that become the
game's and go back.

**Hands** (`grip.rs`, `src/npc/heroGrip.ts`): the main character's model has no finger bones and hangs its hands half open. Physics turns each hand
onto the bar it holds and puts the wrist where a closed fist has the bar through it; his own vertex shader closes the fingers (three joints a finger, the
thumb over them) by the same numbers. The same for the quad, bicycles, ski, paddle, tiller, wheel. A wrist bends 60 degrees at the most.

**Drawn** (`src/render/water/driven.ts`, `accra-sea/src/driven.rs`): six slots; level of detail picked in Rust; her inside dry; the ski's bars, the
motor, the wheel turn; the paddle goes through both drawn hands.
What floats marks its pixels as over or under its own waterline and the sea is drawn over the one kind; the paddle has a line of its own, worked out from the
water she lies in (`driven.rs`, test `paddle_dips`): by the hull's its whole blade counted as under and the sea was drawn on the rider's knee. A canoe keeps
the flags she flew where she lay (`PlacedAssets.flies`), and they ride her.

**Her wake** comes from where she has been, not from a track laid out before (`accra-sea/src/run.rs`): the beach's boats and hers go through one ribbon.

**The placed ones** (`src/game/craftLink.ts`): the page tells physics of the drawn craft near the player (id, kind, design, where, how much water in her).
One taken is hidden where she stood and drawn as the game has her; left alone 170 m behind she goes back to the page where she lies. That lasts while the
page is open; nothing is written into Kobina's edits. Holed, scaled or half canoes are not ridden.

## Choices made for him

1. Boats by strips, not by floating points or triangles. Points give no planing or slam; Avalanche cut the hull's triangles, which needs a mesh in physics
   and its true centres of pressure; strips give the same forces from craft's one `section()` at 0.2 us a step a craft (under 4 with the rider's pose).
2. The jet ski's carve is helped: a real hull's edge holds it, so it does (`STRAKE`, `CARVES`), only under power. With the power off it goes straight on, as real ones do.
3. The ski throws only when it has gone over, on a landing nose first or crooked, or on one nobody could hold. Full throttle in 0.8 m waves with the hands
   off the keys: 61 throws in 8 minutes at first, 2 now. The paddle canoe: 16, now 1.
4. The deck can be walked while the fishing boat moves: the player is moved in her frame, so nothing slides under them. Her fore deck, 35 cm up, cannot be walked.
   With nobody at the wheel she goes on at 70% of the engine she had.
5. Pushing off by hand works as over rollers: slower the heavier she is, not in water over the chest.
6. Getting in rights a craft that lies upside down and lets 60% of her water out.
7. Six at once; the farthest empty one makes room.
8. Dents and crash settling are off for craft; a hull does not "run over" what it touches as a car does.
9. The camera follows the slow of the waves, not each of them.
10. His hands close on all four presets (`Quality.heroHands`): it is one test a vertex while they are open.

11. Pushed by hand: a low end is taken bent down, both hands on its edge; one over the chest with both palms flat on her stem at 1.36 m and the trunk leant in.
12. On her deck one held key goes round what is in the way (the door ajar, the tub, her rail). The camera turns with the boat, swings behind the walker by
    their own pace and not hers, and stays still while they walk towards it.
13. Free hands: on the thigh in the 14 m canoe; on the plank beside them in the two larger ones, where they lean far out to the tiller.

14. Pushing her off goes on until they plainly want another way (0.2 of the way they push), their face stays to her, and the camera settles behind the way she is
    pushed. It had settled behind the feet, which feel for their place at a stem a hand wide, swung round with them, and they walked off past her.
15. The splash of a landing is no higher than about 2 m (`driven.rs` `comes`), the thud's loudness goes by how hard it was (`sound.ts` `slam`): a slam is 2 to 17 g,
    and each had been taken as a number from 0 to 1, so a ski threw water 6 m up and every slap was at full loudness.
16. A tight turn's own waves are laid lower (`wake.wgsl` `turning`, and the same sum in `run.rs` `passing`, which rocks the moored boats): where the inside of a bend
    ran over itself they had stood up in spikes a metre high.
17. A ridden craft that strikes a rock is stopped, knocked about and may throw her rider; she is not holed. Holes are cut into the placed canoe's own boards
    (`src/render/shore/boats.ts`), which a craft under way is not drawn by. Open, if he wants it.
18. **A craft called where another lies comes in beside it.** Keys 5 to 8 twice in one place put one hull inside the other, and both were thrown about. The
    place is now looked for first, box against box: to the right, to the left, then ahead, 1.5 m at a time, up to 18 m (`craft_ride.rs craft_clear`). Native
    check: five called at one place, 0.46 m between the nearest two.
19. **An engine is as loud as its throttle.** The recordings were all evened out to one loudness (tools/sound/bank.py), so a ski at rest was as loud as one at
    full. A craft's engine is 8 dB under itself where it idles and all of it at full. Cars and okadas are left as he set them.
20. **A hull that is paddled slaps too.** The slap was only asked for where there is an engine to hear.
21. **A craft that strikes something sounds of what it is made of**: timber (the wood recordings) for the canoes and the boat, a dull thud for the ski's
    plastic. It was the cars' crash of steel.
22. **"At her" is at her wheel.** Key 8 put him on the fishing boat's deck by her rail, outside the wheelhouse, where one who climbs aboard stands first:
    whoever is put in at once now stands at the wheel. (By F from the sand they still climb aboard and walk to it.)
23. **A placed craft is never lost.** One the player had taken and that the game then took away (a cleared scene, a wreck let go, its slot wanted) stayed
    hidden for as long as the page was open. `vehicle_remove` now hands her back to the page where she lies, whoever calls it. Whoever
    is in her then is put on their own feet: they stayed seated on nothing and could not move.
24. **One number that is none silenced the game's sound until it was loaded again.** Heard once, in the first recording of the paddled canoe: the mixer's
    filters had taken in a NaN and gave nothing else from then on. The riding itself makes none (`craftsea`), nor did it come back in the second
    recording, so **its source was not caught**; what lets one in was: a camera with no place for one step passed the "too far to hear" test, and its smoothed
    speed stayed NaN. Closed on the page (`src/game/sound.ts`, one line of `src/workers/sim.worker.ts`) and in the mixer (`wasm/accra-audio`: a record
    with such a number in it is nobody's), with a test.
25. **Into a long canoe they walk along the thwarts.** They climb in where they stand (the bow, the side, the stern), then go plank by plank to the motor, the
    soles on the planks, each length timed by how far it is (hips never over 2.3 m/s; a purse-seiner entered by the bow takes 9.1 s to the tiller, the
    14 m canoe 6.8 s). They had been carried down her whole length at up to 10.4 m/s.
26. **With nothing driving her the water holds her.** An empty craft was carried up to 55 m along by a passing sea in half a minute: the slices take the whole of
    a wave's push along her and nothing took it back. Now 8 to 13 m, shoreward, and 9 m along at the most; on engines nothing is changed but the glide
    (ski 181 m, was 202; canoe 83, was 102; fishing boat 34, was 50). Tried and left out, as neither was better: the swell's own sway as a current, and the
    turning force of the water a hull carries with her.
27. **Whoever sits idle in the paddled canoe steadies her** with the paddle flat on the water, and bales (2 litres a second). Left alone among breakers for three
    minutes from eight sides at three heights she had gone over 15 times in 24; now 4, all in the thick of the break.
28. **Low has the white of the spray alone.** With 256 drops for all of it they were a few round white dots in the air. Where there is room for less than a third
    of what a craft throws, only the torn white water is thrown, thinned evenly; the drops went from 256 to 768 on Low and 1,024 to 1,536 on Medium.
29. **The player's own ski is the finer one** (craft's `underPlayer`): 10,000 to 10,300 triangles near, against 5,500 to 5,800 for all others.
30. **His own poses are kept over the clips** (`skiSit`, `tiller`, `helm`, `paddleL`, `paddleR`, which moves made and says may be left): the hands and feet are
    set from the craft's own numbers and follow her bars, tiller, wheel and the stroke of the moment; a clip holds them where its own craft had them.
31. **The paddle's blade ends in three points on purpose**: craft made it from the pictures of Ga and Fante canoes (`craft-models-session.md`, its references).
32. **What the player drives has wheels that turn on Low too** (`src/npc/life.ts` `gameWheels`). Low leaves turning wheels out of the street (`lifeWheels`), and
    his own vehicles took the same program: no wheel of his spun or steered there, and the quad's bars stood still while its rider's hands went round with them.
    It is the program Low's quads on the beach have already: no new one.
33. **Splashes on Low and Medium are laid on the screen by their true share** (`src/render/shore/splash.ts` `seen`, the shore's). Those two have no lighting pass, so
    the splash's colour is put through the screen's curve in the shader; it was done after the colour had been multiplied by its share, so a third of
    white came out as six tenths. All that was thin glowed: a ski's spray in bright puffs with a cyan rim, a pane of pure white over a ring toward the
    sun. A ring now also adds only its own glint, broken by the foam's grain, and not the whole sun of the water it lies on.
34. **The shade in a wake's arms on Low and Medium is a twelfth at the most, not a fifth** (`wakeRibbon.ts`): in a turn the arms were two dark dashes.
35. **A high side is climbed** (`character/haul.rs`, mine, one line in swimming's `character.rs`). Beside a 21 m canoe, whose rail is at a head's height, the
    player rose through the air with their back to her. Now: face to her, both hands on the rail, a foot against her planks, one leg over; from there it is
    swimming's climb out of the water (`over_side.rs`), and on along the thwarts. Used where the rail is more than 30 cm over what the hips can step
    across: every canoe but the dugout, and the fishing boat. Three to four seconds with the way over. Hips at most 2.3 m/s, a foot 7.5, no turn over 14 rad/s (`examples/craft`).
    The last foot goes down more slowly where the deck lies deep in her (the fishing boat).
36. **On the fishing boat they come over her rail where there is room to stand** (`rail_place`), not beside the wheelhouse: they came down there and were
    set 90 cm further aft in one step.
37. **Whoever sits down at the motor turns round as fast as a person does**: half a turn took 0.2 s.
38. **A craft put where the water is not known yet is held still until it is** (`boat.rs` `waits`, two seconds at most). The page tells the physics of the sea some
    frames after the player has come to it; a ski put 600 m out lay 6 m under the waves by then, shot up and threw its rider. With the water known it
    sits through the swell there and is ridden flat out without a throw. `examples/craftsea far` has it: wrong for all kinds before, right now.
39. **A craft called by a key keeps clear of the placed ones too**, not only of the game's.
40. **What draws a ridden craft, and the ski's finer model, are made once craft lie near the player**: whoever called or took the first one sat on nothing until she
    came. She is there after 0.05 to 0.4 s now, the very first of a session 0.7 s on High and 0.3 s on Low (both a call right after loading).
41. **Along a canoe the feet go where feet can stand** (`character/along.rs`, new; swim found that they walked on air between the thwarts, 1.35 to 2.1 m
    apart). The inner foot goes from thwart to thwart, the outer one on the board along her side's top half way between: a stride is one gap long. Where
    the feet are follows from where the hips are, so a foot that is down does not slide. They go beside the heaped net now, not through it. 1.6 m/s at most
    (was 1.9): 9 to 13 s from the sand by her bow to the motor. Trunk and arms ease out of the climb's last pose over 0.45 s (they went to the walk's
    clip in one step, by up to 57 degrees), and the legs' bones are turned by swimming's `limbs.rs` (`touch`). `craft_doing()` says 6 for it, for the checks.
42. **An open canoe lies still on the sand.** The 17 and 21 m ones rocked by up to 19 degrees for ever there: the outline's flat faces lost one side of the ground
    now and then, sank 3 cm and were thrown up. Two thin rails under the edges of her keel, for the ground alone, and sand that takes a roll from
    her (`boat.rs` RAIL, SAND). Pushing off by hand gives the same numbers as before.
43. **Whoever sits in an open canoe has their soles no lower than the seat's table puts them** (`tread`, asked for by craft: the feet sank through the net in
    the 14 m canoe, the legs through the broad thwart in the 17 m one). Her planks still win where they are higher.
44. **Down onto the seat from there is a step of its own** (`Doing::Sit`, `along::down`; 1.3 s, was 0.85). Nothing had laid the feet there: the outer one
    swung 19 to 24 cm out through her painted side (seen in the game, 14 m canoe on High; the checks had stopped at the walk's end). Now they turn about over
    her side, not in over her with their legs crossed, as the foot on her side is the one behind; that foot comes in over it and down, then the one on the
    thwart. `examples/craft` fails if a foot comes through her planks meanwhile: 4 cm inside them at the least, 2.2 m/s at the most (was 8.7).

The afternoon of 25 Dec, on the lead's list of what was still open (choices 45 to 53):

45. **What a boat throws up is a stream, not puffs.** Each handful stood in the air where it was thrown while she went on, so the plume broke into lumps that
    hung behind her. A handful's sixteen drops now leave one after the other over the time till the next (0.2 s at most), each from where she is by then, along
    the slope of the water: `round` below 0 in the record tells the shader (`splash.ts` DROP_VS), `floor` carries her way in three bytes (`spray.rs` `stretch`).
46. **A plume's height and width stop growing with speed** (`throws`: v / (1 + (v/17)^4)^(1/4)); how far it is left behind does not. 1.6 m at the highest, was 2.4.
    A slam below 1.4 g throws nothing extra, and one above it at most 2.4 times as much (`driven.rs` `comes`; was 3 times from nothing at all).
47. **What is under a boat is not in her** (`composite.ts` `hullOf(p, true)`, the sea's file): whatever solid lay behind the water inside her outline was drawn dry,
    which is meant for who sits in her; rocks on the bed under a canoe showed as bare scraps beside her. It must now be over her floor and between her sides.
48. **The arm at the tiller goes round the beams the motor hangs from**: `grip.rs` `swing`, `round` turn the elbow about the line from shoulder to wrist to where it
    has most room, eased; hips no further aft than the fore beam allows; the trunk turned further. Before: 4 to 10 cm into the beams on all three.
49. **A tiller stops at her side** (`boat.rs` `turned`): hard over it went through the planks. The push turns as far as before; only what is drawn and held stops.
50. **The tillers of the 14 and 21 m canoes stand higher** (craft's `craft.rs`, `craft_table.rs`; craft was told): no pose cleared the beams with them where they were.
    The 21 m one's leg is 10 cm longer for it, so her screw runs as deep as it did.
    At 15:47 craft moved the drawn tillers under the hand (the fist had closed on air 17 to 19 cm outboard of them), the grip 4 cm further out along them, and
    the fishing boat's hands onto her wheel's rim. `craft arm` on that: nothing into a beam by more than 1 cm.
51. **A paddler strokes four times on one side, then over to the other**, or at once to the side that brings her back on her way, and the paddle takes a third of a
    stroke to go over her. It changed sides each stroke with no time for it: the hands flew over at 24 to 54 m/s. Now 4.5 m/s at the most. A canoe goes as straight.
52. **The paddler's upper hand stays before the face, never at it**: 19 cm and more from the head's middle to fist and forearm over whole strokes ahead,
    astern and to either side (it was 5 to 11: through the brow and the mouth). The hands are 58 cm apart on the shaft (72 before), closer while it goes over her.
53. **A ski's rider holds her level in the air with more than a body has** (`boat.rs`, 1,500 Nm at most about her pitch, was 520). Flat out at the beach she runs up
    the back of a small wave and leaves the water, as they do; she then turned nose down until she stood at 75 degrees. Of 36 runs through waves of 0.4 to 1 m
    none ends on her nose now; four end with the rider off, each a flat landing on the sand from metres up at 55 km/h or more.
54. **What a bow throws in a turn leaves with the bow** (`spray.rs` `swing`): the water was thrown out by how fast she goes ahead, and nothing was said of her bow going
    sideways as she turns, so her planks went 56 cm over it and it hung white inside her (High, `high_hands_canoe_Drb.jpg`). It now leaves no slower than the planks
    come after it, and the stream follows the bow, not her middle: 1 cm at the most in 3,000 throws (`cargo test out_of_her`).
55. **Sand the wash has left bare is not water to a hull** (`water.rs` `wets`, `vehicle.rs`): there the sea gives the sand's own height, so a ski that ran up the beach was wet by it and
    threw spray among the tables 18 m from the water (High, `high_sand_ski_02.jpg`), and the canoe at her bow.
56. **The sea is left out over a boat straight up from her opening** (`src/render/gpuocean/hull.wgsl` `hullSide`), not square to her rail: over a canoe on her side in the breakers
    that was open water beside her, and the bare sand showed in a hole the shape of her (High, `high_sand_paddle_zover.jpg`); past a jet ski's bow and stern too as she pitched
    (`high_onoff_ski_b16.jpg`, `_b18`; first only sideways, 16:32, then along her as well, 16:52). High and Ultra; Low and Medium never had it.
    Over on her side by more than 50 degrees she is full: `wasm/accra-sea/src/hull.rs` `OVER` leaves the player's craft out of the block then, and the sea is drawn in her as in the
    wrecks. Aground on her side, the bare bed still lay in her opening (`high_sand_paddle_zover.jpg`, 16:55).
57. **The hand on a tiller comes from above** (`grip.rs` `hold`, `held`, `rolls`; `round` counts the wrist). Craft saw it on the 14 m canoe (`docs/screens/look/craft/helms-low.jpg`): the
    hand under the tiller, the wrist bent hard. It was 59 degrees there and 53 to 57 on the larger two. `close` turns the whole hand the shortest way; now the forearm rolls back by what the
    elbow is swung over the beam and the wrist bends for the rest, 40 degrees at most, past which the tiller lies across the palm. 37 to 40 degrees on all three, straight ahead and hard over
    both ways, the palm down, the elbow never through the beams to the other side. `craft arm` now says WRONG over 45 degrees, palm up, or a hand that turns over with the helm.
    Handlebars, paddle, wheel and rod keep `close`.
58. **Whoever is knocked off something open is thrown clear of it** (new `wasm/accra-phys/src/tossed.rs`; `ragdoll.rs`, `lib.rs` `char_knock`, `exit_vehicle`; `craft_ride.rs` `craft_throws`,
    `craft_off`). The lead saw it on the sand: the rider slumped beside the ski's seat, a leg through her hull, and F did nothing. A craft's solid form is closed over her top and a rider's
    legs are inside it, so a body let go where they sat was caught in her, never lay still, and never got up. Now: up first by what their feet need to clear her top (2.2 to 4.4 m/s), then
    aside the nearest way that has room (a side; bow or stern only where that is really nearer; the open side when she lies over), at 4.5 m/s at most; they pass through her until no part of
    them is in her, and are solid to her again after. A body that is caught all the same and never lies still gets up after some seconds. A light knock leaves the rider in the seat, as before
    (under 5 m/s in a step on the ski, 7 on the others). **F always puts them on their feet**: the free side, further along her where somebody or something is in the way, the stern when both
    sides are taken. The same for the quad and the motorbikes. `examples/craftoff`: every craft and the quad on dry sand; F with nobody by, bodies lying on the left, on the right, on both;
    knocked straight down and all four ways; the ski into a low wall at 58, 81 and 99 km/h. 26 WRONG before (0.49 m inside the ski three seconds on), none now: out of her within 0.65 s (0.95 s
    from the wide ones), on their feet after 2.7 to 5.6 s, 0.5 m to 2.9 m clear of her.
59. **A ridden craft beds into the sand as the placed ones do** (`boat.rs`: a second outline, for the ground alone, its keel higher by craft's `craft_table.rs` `bed`): ski 12 cm, 14 m canoe 6,
    paddled canoe 4, 17 and 21 m canoes 11, fishing boat 20. She stood on the edge of her keel and seemed to hang over the sand (`high_sand_ski_zright.jpg` of 17:43), and one taken where she
    lay was pushed up by as much. A ski flat out runs 52, 47 and 21 m up the beach now (48, 43 and 18 before), square and at 34 and 69 degrees.
60. **The page no longer stops on the first fast ride** (High; the ski went from 45 m out to 11 m up the sand between two looks). The spray's programs were compiled ahead for the
    screen, but on Medium, High and Ultra the scene goes into the post chain's buffer, for which three makes another program: made again on the frame the first spray
    flew. `compileAheadFor` (`src/render/warm.ts`, one line in `main.ts`) has whatever anyone compiles ahead compiled for that buffer; on Low the spray is compiled ahead too (`splash.ts`).
    `ridegame.mjs --stuck` says where a page stands whenever it stands, and which programs were made. After it: Low has no stop; High has none from the spray, one left from a fountain (mended since: 61).
61. **The two fountains no longer stop the page at their first sight** (High and Ultra, the only presets that draw them; asked for on 25 Dec, evening). Three causes, seen with
    `tools/look/featuregame.mjs --cold`, which marks their shaders so that no cache knows them: the water, jets and mist were compiled ahead as part of the city's scene but are drawn in scenes of
    their own, which makes them other programs, so all five were made again; the stone, the ripples and the pass's own steps were not asked for at all; and a program that is made still has its
    pipeline to come, at its first draw. Now each is compiled as it is drawn (`vendor/fountain/system.ts` `compile`, `FountainPass.compile`), and the features stay out of the picture until each
    program has been drawn once by the passes that will draw it: one triangle of the real mesh, another program every other frame, the stone first (`index.ts` `made`, `warm`). Before: ten programs
    made and first drawn in one stop of 1.2 s (everything cold) or 0.8 s (theirs cold). After: none made and none first drawn into the picture at first sight; the draws fall in the seconds
    round the end of the loading screen. A step of a slider in the editor: there again in the next frame, no program made (before, the ripples' was made again at each step).
62. **What arrives after the loading screen no longer stops the picture** (every preset; asked for on 25 Dec, evening: "Yes, fix them"). About a hundred programs on High, forty on Low, belong to what
    loads once the city is flyable: people, cars, trees, grass, stalls, masts, sea life. three made each on the very frame that first drew it and waited there. `tools/look/loadgame.mjs` lists
    them, each with the thing it draws, and every stop with what was in it.
    - **A draw whose program is not linked is left out of that frame and asked again in the next** (`src/render/firstDraws.ts`; the main view and the sun's shadows only), then one first draw every
      other frame. An object that has been in the picture before waits as three does, so that it does not blink. Bakes, the reflection picture, the picker and full-screen passes wait as before.
    - **A first visit keeps its loading screen until all that has been drawn** (`main.ts` `opening`; "first time on this computer"). There macOS has each program's pipeline still to make at its first
      draw, 0.05 to 2 s each, and nothing on the page can put that off its one thread: before, the picture stood still for those seconds after the screen had gone. A first visit is told by how long
      first uses took while the city loaded (`slow`: over 20 ms each and 1.2 s in all). So is the first visit after an update (`known`: the shipped file's name, which changes with every
      update, kept in the browser for each preset once all was drawn): an update that changes some shaders leaves the loading quick and what follows new, 16 stops and 8 s in one run on High. At most a minute; `ready` comes when it did, so nothing starts later. Not on pages with `harness` or `ui=0`
      (the tools'), unless they ask with `loading=whole`; `idle()` waits until no draw is left out.
    - **The sea's and the lagoons' own pipelines are made off the thread that draws** (`gpuocean/pipesAhead.ts`): 0.7 s and 0.2 s at once before.
    - **Where the sea can be seen is found over 64 frames** (`accra-ground` `sea_boxes`): 80 ms at once before, 2.5 ms the longest part now; the same boxes (`tools/terrain/seencheck.mjs`).
    - First tried: a material that has been drawn before waits, a new one is left out. The plain sea of Low and Medium gets a new material as its surf comes in and would have gone out for some frames:
      it goes by the object now. And what an object does after its draw was first never done where the draw was left out: a query to the card would have stayed open (`seaSeen.ts`), a count not put
      back (the stalls', the trees' shadows). It is done where the object has a step before its draw too.

    At Labadi with the game on, stops of 0.1 s and more after the loading screen (`loadgame.mjs`, one to three runs each, the page's WebGL calls wrapped, other sessions at work on the machine):

    | | Loading before | Stops before | Loading now | Stops now |
    |---|---|---|---|---|
    | High, ordinary visit | 4.8 s | 13, 3.5 s in all | 3.6 to 3.9 s | 1 to 5, 0.1 to 1.8 s in all |
    | Medium, ordinary | 2.5 s | 6, 4.0 s | 2.7 s | 1, 0.2 s |
    | Low, ordinary | 2.4 s | 4, 1.5 s | 2.5 s | none |
    | Ultra, ordinary | 17.2 s (its shaders new that time) | 9, 19.6 s | 5.1 s | 4, 0.6 s |
    | High, first visit | 20.9 s | 20, 21.5 s (longest 5.9) | 58.8 s | none |
    | Medium, first visit | 13.0 s | 14, 13.2 s (3.0) | 31.5 s | none |
    | Low, first visit | 9.4 s | 10, 9.3 s (2.1) | 18.3 s | none |
    | Ultra, first visit | 21.3 s | 18, 23.5 s (8.6) | 66.0 s | none |
    | High, first visit after an update | | 16, 8.0 s, before `known` was in | 34.2 s, of it 29.6 s after the city was there | none |
    | Low, first visit after an update | | | 6.5 s, of it 2.5 s | none |

    A first visit's loading is the whole of it now: what used to stop the picture for ten to thirty seconds after it is behind the screen. (Low's and Medium's first visits were measured while the street's
    simulation was being rebuilt by its session, with an error in it; the later runs of both, without, had no stops either.)

    Looked at in the game, on all four presets, High with the gate on beside off: Kojo Thompson Avenue with the player (stalls, people, their shadows, night), Osu, Labadi from the air, the Korle lagoon,
    Achimota's trees, a fountain at Circle by day and night, Legon from 600 m: nothing missing, nothing different but who walks by. The first nine seconds after the loading screen, every frame kept small:
    nothing went and came back but foam (off Labadi, all four presets). Pictures in `docs/screens/look/firstdraws/` (git-ignored). Not looked at: the editor open while a material changes; Windows or another graphics card.
    Seen there and not of this: a walker knee-deep in the road's slope at Ussher Town, and the player's trousers glowing white at night. Both mended since: 63 and 64.
63. **Nobody in front of a car turns white at night** (Medium, High and Ultra, the presets with real lamps; asked for on 26 Dec: "Fix the glowing trousers"). It was not the light he carries, as 62 first said: held still at
    Makola with one kind of light off after another, his trousers went dark with the moving lights off and with nothing else. They were the head lamps of the car waiting behind him: 20,000 candela a lamp,
    as real ones, on somebody five metres off is some twenty times a street lamp's pool, which the night's exposure is set for; an eye or a camera draws back from that, the picture did not. White up to
    the waist, where a low beam stops, and the bicycle beside him with it. So for everybody and everything a car stops behind, not only him.
    - What a surface gets from one head lamp now bends over at `LocalLights.glare`, 5 (a street lamp's pool on the road is about 4): `src/render/lights/glsl.ts`, sent in a spare word of the lights' block,
      so nothing is compiled and `__accra.lightsDebug({ glare: 0 })` shows it without. It goes by what the surface gets, not by the beam: the road, which a beam only grazes, stays as Kobina had it.
    - Tried first and dropped: a limit on the beam itself. It took as much off the road ahead of every car as off the man in front of it.
    - Seen at Makola at night with the street held still, without the limit and with it, from six sides (behind him, beside, in front, from over the car, from 22 m up): on High (a van 11 m
      behind him), Ultra (a taxi 7.5 m) and Medium (a car 12 m, a van 11 m). His trousers go from white to dark grey cloth; the road by the car and near him keeps its brightness to 1 % (197 against 197,
      177 against 176 of 255 on Ultra). Low has no real lamps and nothing changes. A bicycle painted white, full in the beam, still reads white: less glare round it, no more than that. Not seen: a car
      closer than 6 m with this last form of it, a police car's or a lorry's lamps, a place by the sea.
64. **Whoever goes along a road walks on the ground under their own feet** (every preset; asked for on 26 Dec). The street's people had their height from the road's own: its two edges and its middle every four
    metres, an edge more than 12 % off the middle taken for a wall and left out (`graph.rs` `CROSS_MAX`; it is there for cuttings, where it is needed). On a street across a hillside, whose surface is
    drawn as steep as the ground, that put them in it on one side and over it on the other: at the hump at Ussher Town 1.24 m in, 1.44 m over. It was never one place: of the people looked at in 500 places
    0.72 % were over 10 cm in the ground, one in 700 over 25 cm, the worst 79 cm.
    - `wasm/accra-sim/src/foot.rs`: the worker gives the ground as drawn under each of them and half a metre east and north of it, every step within 60 m of the eye, every fourth beyond; between two answers
      they walk that plane. Ground both steeper than anyone walks and more than a big step off is a wall and not theirs; decks keep the road's height. Whoever stands at a stop or a stall is put on their
      own ground once (they stood up to 14 cm in it on slopes, having the height of the stall's middle), whoever wanders over a beach or a field is kept on it as they go, a dog on a lead has the ground
      it is on, not its owner's, and a shadow lies along the same slope.
    - Vehicles are as they were: with four wheels on a road's height they were already within a few centimetres.
    - `node tools/npc/feetcheck.mjs [places] [seconds] [x,y]` runs the built simulation off the page and lays everybody's height on the ground as drawn (`FEET_SIM=<folder>` for another build). 300 places,
      the same people before and after:

      | | before | after |
      |---|---|---|
      | over 10 cm in the ground | 0.78 % | 1 look of 24,375 |
      | over 25 cm in it | 0.28 % | none |
      | the deepest | 56 cm | 13 cm |
      | over 25 cm above it | 0.34 % | 0.01 % (beside a deck) |
      | up or down faster than 0.8 m/s against the ground (a hop) | none | 1 look |
      | a step of the simulation | 0.217 ms | 0.218 ms |
      | the heights the worker gives | 0.009 ms, 130 a step | 0.018 ms, 297 a step |

      The check has no road beds (where the ground is let down under a road, 10 cm at most) and no level crossings; the game's worker has both.
    - **On a bridge** the same thing came from somewhere else, and was found by looking at more places (a man over his shoes in a ramp by Circle, 770,-4323). A road's height is taken at its middle and at
      both edges, 1.2 m or a footway outside it. The middle asked the bridge as it is now; the edges lie beside the deck, found no bridge there and had the height from the lanes' record, from before the
      bridge was changed: half a metre lower beside him, so whoever walked at the edge sank, and cars leaned. A bridge is level across, so its edges now take its middle's height (`profiles()` in
      `sim.worker.ts`, one line). By him: 33 cm in before, 5 cm after. At all 709 bridges (`AT_BRIDGES=1 node tools/npc/feetcheck.mjs 709 8`): people over 10 cm in a deck 27 looks of 173 before,
      12 of 146 after; vehicles 207 of 4,017 before, 99 of 3,934 after. Tried first and dropped: looking for the deck 3.5 m further out; it found the ramp next to it at some places.
    - Seen, on foot and from beside, behind and above: the hump at Ussher Town on Low, Medium, High and Ultra; a kerb by a drain and a bus stop on the Accra-Tema road; on High also a lane by a level crossing at
      Agbogbloshie, Old Fadama Road, and after the bridges' line the ramp by Circle and Ring Road West's ramp. Feet on the ground, shadows from the feet. The bridges' line was not looked at on the
      other three presets (the same numbers go to all four). Not seen: a beach, a dog on its lead close up, somebody on the crossing's rails, a footbridge; Windows.
    - Found on the way: (a) at 28 of the 709 bridges people walked in the air up to 2 m outside the railing, where the bridge has no footway (516 looks; seen at Graphic Road, 38,-5995): since put right,
      see 65. There before and left: (b) cars up to a metre in a deck at a few bridges' ends (9379,-4938; -5608,6153; -85,-5977), where the lanes' record says ground and
      the deck is over it: numbers only, not looked at; (c) a grill seller standing in the bridge's wall at Graphic Road (43,-6011); (d) on Medium at night dark round patches with a hard edge on the
      pavement at Makola, with the limit and without.
    - Pictures: `docs/screens/look/nightwalk/` (git-ignored), `sheet-lamps-{medium,high,ultra}.jpg` (each pair: without, with) and `sheet-bridges-high.jpg`.
65. **Nobody walks in the air beside a bridge** (every preset; asked for on 26 Dec: "if you won't build the entire city or all the roads stage again and will just remove what needs to be removed, then fix
    it. else leave it"). Nothing was built but the simulation; no road, bridge, city data or world.json was touched.
    - Cause: the lane data gives a road its sidewalks from its class; the bridges as built (`public/edits/world.json`) have the sides they were given, and none of the raised ones has a footway where the
      lane data says there is one. So the walking line ran up to 2 m past the deck's edge.
    - `wasm/accra-sim/src/nofoot.rs` (new): the worker hands each bridge's stations and edges over once, as it makes them for the heights (`StreetGround`'s fourth argument). Every metre of a deck section
      is laid on the bridge that carries it (same place, height within 1.2 m); where the far line of a side's walking band is past that bridge's edge and the ground there is over 25 cm below the deck,
      nobody walks. At a bridge's ends and over a culvert level with the road the ground is beside the deck, and stays walked. A walker turns back where such a stretch starts, nobody is put there, nobody
      crosses to it, no seller waits there, and a side closed in part gets fewer people, not the same number in less room.
    - **The hand-built Circle and Flowerpot** are models, not bridges of world.json, so the first form missed them, and so did the count: the pictures showed three people in the air at the Circle. Their
      models were looked through under every walking line: a wall 0.3 m past the road's edge and nothing outside it, on all of their raised decks. The two are named in `nofoot.rs` (`BARE`, by their
      models' reach); 16 more stretches closed. Alajo is left alone: its bank has a crest, and people walk on it.
    - **Stepping aside for a car** went through the wall too: the room beside a road (walkroom.bin) does not know where a bridge ends. On a bridge it now ends at the bridge's edge (`step_room`).
    - 121 stretches in all. A walking band set in the editor stays as it was set. A bridge given a footway in the editor has its people back at the next load. The editor's drawing of "Where people walk"
      leaves out a side closed from end to end; one closed in part is still drawn whole.
    - Tried first and dropped: closing a stretch without asking for the ground (22 more, all level with it), closing whatever is left up to 10 m on either side, and going by the middle of the band, not its
      far line (it left whoever walked on the outer half outside).
    - All 709 bridges, 8 s at each: people in the air beside a bridge 516 looks at 28 bridges before, none after. The Circle, Flowerpot and Alajo, 19 places, 14 s: 635 before, 67 after, all of them on
      a deck's own edge or on Alajo's crest. Seen once in another run: one person cutting the corner by 0.7 m at 16510,1102, where a narrower bridge follows. The rest of the city, 60 places: the same.
      (`tools/npc/feetcheck.mjs` hands the bridges over as the worker does; `NO_GAPS=1` leaves the rule out.)
    - Seen in the game, from both sides, along and from above, and close up on whoever was high off the ground: on High Graphic Road, Guggisberg Avenue, Kanda, Ridge, Achimota (these five with the first form,
      which the last one only adds to), the Circle's main deck and north ramp, Faanofaa Street's ramp, Flowerpot, Alajo and Ashaiman; the Circle's ramp and Faanofaa Street also on Low, Medium and Ultra.
      Everybody on a deck, a bank or the ground. Not seen: a walker turning back at a stretch's start; the other 690 bridges (numbers only); night; Windows.
    - Pictures: `docs/screens/look/nightwalk/sheet-bridges-air.jpg` (git-ignored; the top row before).

## Changed in files that belong to other sessions

- `src/render/lights/{glsl,index}.ts` (the lights session's, committed): `glare`, see 63.
- `wasm/accra-sim/src/{lib,ped,out,tilt}.rs`, `src/workers/sim.worker.ts` (the street's, committed): the calls to `foot.rs` and a bridge's edges, see 64. Each walker's height split into the road's and the sidewalk's over it.
- `wasm/accra-sea/src/{craft,craft_table}.rs` (craft): see 50, and `motor_beams`, which tells where the beams are. Craft knows (15:45).
- `src/render/gpuocean/hull.wgsl` (the sea's): see 56; told at 16:33.
- `wasm/accra-sea/src/hull.rs` (the sea's): `OVER` and its line in `frame`, a test: see 56.
- `wasm/accra-phys/src/ragdoll.rs` (the physics engine's): `shift`, `meets_vehicles`, and a body that is caught and never still gets up; `lib.rs`: `tossed`, the vehicle remembered in
  `char_knock`, the side picked in `exit_vehicle`: see 58.
- `src/render/gpuocean/composite.ts` (the sea's): see 47. `src/render/shore/splash.ts` (the shore's): see 45; the shore's own splashes are told as before.

- `wasm/accra-phys/src/shade.rs`, `src/game/shade.ts` (the shadow session's, uncommitted): a craft on the sand and whoever rides her cast their shadow, which
  goes as the water under her deepens (gone at 45 cm); on a deck the player has only the soft patch, on the planks.
- `src/npc/materials.ts` (moves): one factor on the shape's darkness (`vCast`), only where the game's shadow asks for it.
- `src/render/shore/splash.ts` (the shore's, committed): `seen`, the ring's glint, and half as much light again on Low and Medium, see 33. Seen on the
  skis and the quad in the wash; the shore's own breakers and footsteps on those two presets use the same code: worth a look by whoever has the shore next.
- `wasm/accra-phys/src/water.rs` (swimming's): `wets`, four lines, see 55; `level` is as it was.
- `src/npc/life.ts`, `src/core/quality.ts`: `gameWheels` (32), `heroHands`, `wakeSpray`.
- `wasm/accra-phys/src/character.rs` (swimming): `pub mod haul;`.
- `tools/npc/quad.py` (moves): the quad's grips set to the middle of its rubber, 5 cm further in. In the pack since moves made it again (25 Dec, 10:51).
- `wasm/accra-audio/src/{engine,shot,lib}.rs` (nobody's in the plan) and one line of `src/workers/sim.worker.ts`: see 24.
- `wasm/accra-phys/src/camera.rs` (swimming): two small functions, `turn` and `behind`, for the deck.
- `src/render/gpuocean/wake.wgsl` (the sea session's, committed): `turning`, see 16.
- `src/render/water/wakeRibbon.ts` (the same): on Low and Medium the foam along a ski's side began at its stem and the water under it was left out, though
  on the plane its bow is in the air: a wedge of bare water with a ruled edge under the bow. The line now begins where the water meets it.

## Research (paraphrased; what was not read at its source says so)

- **Avalanche, Just Cause 3** (Jacques Kerner): [part 1](https://gamedeveloper.com/programming/water-interaction-model-for-boats-in-video-games),
  [part 2](https://www.gamedeveloper.com/programming/water-interaction-model-for-boats-in-video-games-part-2). Hull triangles cut at the water line; pressure
  by depth, only its vertical part kept; skin friction by the ITTC 1957 line; pressure drag and suction for planing; slamming as what would stop the
  body in one frame, scaled; damping by how much is under. Water read as a patch of heights. Added mass discussed, not in the model. (Coefficients unverified.)
- **Atlas, GDC 2019**: [slides](https://gpuopen.com/gdc-presentations/2019/gdc-2019-agtd6-interactive-water-simulation-in-atlas.pdf). Buoyancy at sample
  points, the height found by a few steps because waves also move sideways. (Search summary only; not read.)
- **Zarnick 1978**: [report](https://apps.dtic.mil/sti/pdfs/ADA052039.pdf). A planing boat in waves by strips, each a wedge entering the water. (The idea is
  used; the equations were not checked at the source.)
- **Personal watercraft steering**: [paper](https://people.well.com/user/pk/spa/PWC-steering.pdf). No steering without thrust; stopping 38 to 49 m from
  30 mph and 55 to 68 m from 40.
- **FAO on Ghana's canoes**: [catalogue](https://www.fao.org/4/r0395e/R0395E02.htm). One-man 4 to 5 m with a paddle, large 12 to 18 m, outboards of 25 to 40 hp.
- Nothing usable was found on Black Flag, Far Cry or Sea of Thieves boats, nor on how hard a leisure paddler pulls.

## Every place that tests a vehicle's role, and what a boat is there

- `accra-phys`: `vehicle.rs` (roles, two_wheeled, astride, new, step: a boat has its own); `lib.rs` (driver, soft tyres, thrown in hits, enter, exit side,
  take_wheel, vehicle_is_bike, write, S_MODE 5, nearest, follow); `rage.rs` (seat_people, near misses); `ride.rs`, `board.rs` (not a door); `touch.rs`;
  `injury.rs:117` (what a hull touches is not run over); `traffic.rs` (an obstacle like any); `playground.rs`; `shade.rs`; `water/cars.rs` (left out: her
  hull floats her).
- Page: `src/game/draw.ts`, `sound.ts`, `game.ts` (its HUD line, `where()`), `graph/runtime.ts` and `nodes.ts` (keys 4 to 8), `game.worker.ts` (tables of
  models, bikes, doors), `accra-ground` tyre marks (no wheels, none).

## Checks without the page

- `cargo run --release --example boat [kind]`: floats at her table's draught, trims with her crew, top speed, half of it, stopping, turning, waves from
  each side, stays afloat, comes back up, 60 s of storm without a number going wrong. `boat wild <kind> <height> <throttle>`: eight directions, a minute each,
  counts throws. `KEELS=1` prints the keels.
- `cargo run --release --example craft [kind]`: walked to, got in, driven off and round with hands and feet watched, wrists' bend, off again; a placed one
  taken and given back; the wheel left, the deck walked, the wheel taken; pushed off the sand; turned over; got on again after a throw four ways.
- `craft beach [kinds]`: flat out at the sand from three slants: how far up she slides, whether she stays the right way up and comes to rest, whether the rider
  stays. A ski at 100 km/h slides 52 m up the sand (47 m at 34 degrees, 21 m at 69); canoes and boat stop between 3.5 m short of the water's edge and 2.2 m past it.
- `craft arm`: arm, trunk and loins at the tiller against the two beams, helm amidships and hard over either way. `craft stroke`: the paddler's fists and forearms
  against their own head over ten seconds ahead, astern and turning, and no joint faster than 8 m/s.
- `craftoff [off] [knock] [ram] [kinds]` (99 the quad): on dry sand, F with nobody by and with bodies on the left, on the right, on both; knocked off five ways; the ski into a
  low wall. See 58. `SAY=1` prints where they are as it goes.
- `craftsea ashore [kind]`: straight at the beach through the breakers, twelve goes at each of three heights: who comes off, where, and what she was doing.
- `craftsea offon [kind]`: off her with F at sea, six seconds in the water, F again; twelve goes at each of three heights: back on her in all 108, after 9.5 s at the most.
- `cargo run --release --example quad`: brought to the clips' new files today; hands 0 mm off its grips.
- `cargo run --release --example craftsea [kind]`: each craft driven through a rolling sea and its surf, 0.8 and 2 m, twelve headings, 14 s each, then turned over
  by hand and its rider 8 s in the water; every number of the snapshot, of the events and of the rider's place looked at each step. 79 minutes, none wrong.
- `cargo run --release --example craftsea far [kind]`: put where the water is not known yet. `craftsea sit [kind]`: nothing done for three minutes, five seas.
- `accra-sea`, `accra-audio`: `cargo test --release` (the second: one record with a number in it that is none is not heard, and what comes after it is).
- In the full game without a window, a turn at a time (`tools/look/turn.sh run <name> ...`): `node tools/shore/ridegame.mjs` (pictures of each craft from all round,
  the keys, a gamepad, a placed craft taken and left, the sounds measured); on the shore page `node tools/shore/ridepage.mjs`. The first line of each says how.

## Looked at in the full game (Labadi, city and beach on; `docs/screens/look/ride/`, git-ignored)

Each craft still, under way (by the game's camera, from the side, astern, over it, far off, straight down) and in a turn; the hands close to in the turn.

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Jet ski | day, night | day | day, night; 600 m out | day; 600 m out |
| Paddled canoe | day | day | day, night | day |
| Canoe with a motor | day | day | day, night | day |
| Fishing boat | day, night | day | day, night | day |
| Quad | day | day | day | day |
| Climbed into from the sand | 14 m | 17 m | 21 m, dugout | |

Found and mended on the way: 28, 32 to 44 above. The walk along her: 14 and 17 m on High, 14 and 21 m on Medium, from her side and from over her. At night on Low there is next to no light on the water: she and her wake are dark shapes, as everything out there is.

Looked at again after 45 to 53 (25 Dec, 15:50 to 16:31), 16 pictures each under way and in turns unless said:

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Ski's spray and wake | right | right, a few single clumps beside the wake | right | right |
| Canoe's | | right | foam in the bow in a turn: 54 | right |
| Hands at the tiller, 14, 17, 21 m (18 each, from all round, helm over both ways), after 57 | | | right (17:30, 17:42) | |
| Paddler, a whole stroke each side from ahead and the side (18) | | | right | |
| Paddled canoe under way | | | right | |
| Off the ski by F and on again by F (32 pictures: beside her, treading water, round to her stern, up over it, astride, hands on the bars) | | | right, and the hole at her bow and stern gone (17:29) | |
| Up the sand: ski, canoe, paddled canoe | ski: rider thrown 5 m out | | right after 55, 56 and 58 (17:40 to 17:44): the ski struck a bench at 52 km/h, her rider flew over it, clear of her, and got up; bedded in the sand after 59 (18:11) | |
| The fishing boat up the sand from 90 m out through the surf (17 pictures), F, on again, knocked off (12) | | | right (18:11 to 18:12): she grounds at the water's edge, F puts the player on the sand at her side | |
| The ski's spray after 60 (16 pictures each, 18:29 to 18:32), and does the page stop | no stop (up the sand) | right, no stop | right, no stop | right, no stop |
| On the sand and at its edge: F, on again, knocked off (12 pictures each) | | | quad, 14 m canoe, paddled canoe: right, never in her | |

On Ultra the reflection of the clouds has a straight-edged patch beside the ski (`ultra_wash_ski_05.jpg`): the sea's.

Sounds, measured in the page on High (dB, idle to flat out): ski -46 to -39, outboard -51 to -44, fishing boat -49 to -40.5.

### The two water features after 61 (`docs/screens/look/features/`, git-ignored; 16 pictures each: from above, all round at three distances, over the rim, from low down)

| | Low, Medium | High | Ultra |
|---|---|---|---|
| The one at (688, -4479) | not drawn there, nothing made | day: right, the same as the committed code from the same places; night: right | day: right |
| The one at (-1155, -6192) | the same | day: right, the same as the committed code; night: right | day: right |

## Open

- Flat out at a slant through the breakers with nobody steering, the ski threw its rider twice in five goes of some twelve seconds, on landings on her
  side, before 53 (`throws` in `boat.rs` has the limits, if that is too often for him). Straight at the beach: 4 of 36. In the open swell it threw nobody.
- A few black specks show on the player's white shirt as they lean to the fishing boat's wheel, and at the canoe's motor: the shirt's own, not from here.
- **No recording of water is in the project**, and none was to be downloaded: the paddle's strokes, the wakes and the spray are silent.
- Where the number that is none came from (24) was not caught, only shut out.
- A ridden craft is not holed by rocks: she strikes and stops. On a deck the player has only the soft patch for a shadow.
- **Beach walkers and the horses with riders go through a canoe that was run up the sand** (High, `high_sand_canoe_zover.jpg`). The street is told of her (`traffic.rs`
  `traffic_obstacles`); those on the beach's drawn paths do not turn aside for her. Theirs (beaches, animals), not touched here.
- A ski run flat out up the beach comes to rest among the bars' tables and people, 18 m up; nobody there moves or is knocked.
- A breaking crest once drawn as a row of teeth, High: the sea's mesh (note `ride-sawtooth-crest.md`).
- Fragments of teal and white in 2.2 m surf on Ultra: the sea's, not the craft's.
- The form the sea is kept out of is too narrow over the fishing boat's rail (craft's note `craft-fishing-boat-over-rail.md`; the sea's files). If it is
  mended, run `examples/boat 8` again: the physics reads the same form.
- Medium writes `glGetProgramiv: Program object expected` a few times in some loads, before any craft is there; a run made to catch who asks (`--who`) had none.
  Nothing was seen of it.
- High and Ultra write `glDrawArrays: Mismatch between texture format and sampler type` once while loading, before any craft is there; not from here, nothing seen of it.
- A canoe rolled on her side by the breakers, with the sea drawn in her (56, `OVER`), is proved by the sea's test only: in the last run on High she came ashore upright.
- A program first drawn into something other than the main view or the sun's shadows still waits: the grass's own bake, the sky's last step, the glass's reflection picture. Single stops of 0.1 to 0.3 s on
  High are left on an ordinary visit (62).
- On the development server the file's name never changes, so after an edit to a shader the screen goes as usual and each new program's pipeline can still hold a frame (0.2 to 2 s). The shipped game does not
  have this.
- On High 48 programs are made and never drawn (compiled ahead under a key nothing asks for): work for nothing while loading. Listed by `loadgame.mjs --all`; not looked into.
- The small pool's ripples at (-1155, -6192) read as a fine maze close up on High, less so on Ultra. The committed code draws them the same; not touched.
- A water feature in the view's cone counts as in view at any distance (`FountainSystem.update` has no far limit), so its passes run from kilometres away. Older than 61; not touched.
- Low and Medium print `glGetProgramiv: Program object expected` a few times while loading, in `featuregame.mjs`. No fountain exists there; who asks was not looked into.
- From cold the fountain's stone alone, one program, can hold the page for 0.2 to 1.2 s, once, in the seconds after loading. The stone is also still drawn into the glass's reflection picture, a pipeline more there.
- F reaches her from 2.5 m, as every vehicle: a rider thrown further walks back first.
- `examples/swim` (swimming's, being worked on as this was written) finds faults in its own climb from the water and its limbs' bends; `examples/draincut.rs`
  does not compile. Neither is from here.

## What it costs

```
Perf: riding craft (jet ski, four canoes, fishing boat), hands that close, a craft's shadow on the sand
Scales with: craft of the game at once, six at most on every preset (never with how many are placed: a placed one is eight numbers once)
Draws: 2 a craft (her body; what is steered), 3 with a paddle in hand, 1 more a flag batch she had anyway; her shadow on the sand 1, only over
  water shallower than 45 cm. Her wake and spray are the boats' own ribbons and particles (Quality.wakes 2 / 3 / 4 / 4, wakeSpray 768 / 1,536 / 4,096 / 8,192 drops)
Triangles near / middle / far (craft-models-session.md): the player's ski 10,350, others 5,849 / 2,576 / 362; dugout 1,766 / 740 / 282; canoe
  4,473 / 1,806 / 595; large 5,945 / 2,400 / 677; purse-seiner 7,251 / 2,812 / 737; fishing boat 12,374 / 4,485 / 696
Main thread: one call into wasm a craft a frame; two records copied; nothing allocated
Worker (game physics, 120 a second), native build: 4.7 us a step riding, 10.5 us on foot beside a craft (the walk's own cost), hull alone 0.2 to 2 us
Hands: one test a vertex of the hero while open; closing them is a few numbers a frame
Memory: at a beach with skis, their finer model (10,350 triangles, about half a megabyte a design, three at most) before one is taken
Download (gzip, 25 Dec 17:56): physics 1,127,421 bytes (894,426 before the day's work), sea 379,298 (295,961), sound 18,142 (17,981): the first two
  hold several sessions' work, not only this
Per preset: the ride itself is the same on all four (physics does not depend on the preset); wake, spray, levels of detail, shadow by their own fields
Not measured: frame time (Kobina's word: no timings until he says), other hardware
TypeScript left: driven.ts, craftLink.ts, draw.ts, sound.ts (three.js objects, messages, the hand-over); shoreRide.ts (buttons); heroGrip.ts (GLSL text)
```

```
Perf: the fountains' programs made and drawn once before they are shown (Quality.fountains: 0 / 0 / on / on, unchanged)
Scales with: the programs they have (ten for the two of today), never with the city; once a session
Draws / triangles / pixels: one triangle for each program, once, in the first seconds; nothing after. In the frame: one comparison
Memory: one material more, which holds the ripples' program. Download: nothing to speak of
Not measured: frame time (Kobina's word). How long the page stood is from a page with its WebGL calls wrapped, one to four runs
TypeScript: all of it orders three.js's own compiles and draws; nothing to compute
```

```
Perf: what arrives after loading, without stopping the picture (62). No Quality field: it is how things arrive, the same on every preset
Scales with: draw calls (High's budget is 1,200): a few comparisons and assignments each, by reading; a program not drawn yet, one question to the driver that does not wait
Draws / triangles / pixels: none added. While something is not ready its draws are left out
Memory: 256 KB (which objects have been drawn). Download: about 2 KB of script; accra-ground's wasm 310 KB as before
Main thread: `sea_boxes` 80 ms once -> 64 parts, 2.5 ms the longest (Node, seencheck.mjs)
Not measured: frame time (Kobina's word). Seen in passing on High at six places, off, on, off, on: 120 frames in 2.0 s at 60 Hz either way, none late. The stops are from a page with its WebGL calls wrapped, one to three runs each, with other sessions at work on the machine
TypeScript: all of it orders three.js's and WebGPU's own calls; what computes (`sea_boxes`) is Rust
```

```
Perf: head lamps that do not blow out (63), walkers on the ground under them (64). No Quality fields: both are how a thing already there comes out right, the same on every preset that has it
Scales with: 63, the pixels a head lamp's beam already lights (one dot product, two roots each; no texture, light, draw or program more); 64, the people within 60 m of the eye, a quarter of the rest, capped by the
preset's own count of people
Draws / triangles / pixels / download: none added; the simulation's wasm 751 -> 753 KB. Memory: some 90 bytes a person in the worker, made once
Worker: a step of the simulation 0.217 -> 0.218 ms, the heights given to it 0.009 -> 0.018 ms (300 places, Node, feetcheck.mjs). Main thread: nothing
Not measured: frame time (Kobina's word); the lamps' lines are counted, not timed
TypeScript: `feet()` in sim.worker.ts hands the ground's heights over as `profiles()` and `tilts()` do, and `profiles()` has one line more for a bridge's edges. What computes is Rust and GLSL, but for
the bridges' own look-up (`src/bridges/path.ts` BridgeIndex), TypeScript from before, which the generation workers and the editor share: not touched, not ported here
```

```
Perf: nobody walks past the edge of a bridge without a footway (65). No Quality field: it takes people out of the air, the same on every preset; where the bridges are off (Quality.bridgePaths) none are handed over
Scales with: once at load and after an edit of the street paths, the metres of deck (17 ms in the worker, never the page). A step: one bit's test a walker, a short search on a section that has a gap
Draws / triangles / pixels / download: none; the simulation's wasm some 10 KB more (built together with the cars session's, so not told apart exactly). Memory: the bridges' stations, 24 bytes each, in the worker
Worker: a step 0.494 -> 0.492 ms (60 places, Node, feetcheck.mjs, the two side by side with others on the machine; alone it is 0.218 either way). Main thread: nothing
Not measured: frame time (Kobina's word)
TypeScript: `sides()` in sim.worker.ts asks for the ground's heights as `tilts()` does. What computes is Rust
```

## Files
wasm/accra-sim/src/nofoot.rs (new; 65), wasm/accra-sim/src/{graph,hawk,pathgeom}.rs (65: a line or two each), src/npc/streetGround.ts (65: the constructor's fourth argument; the file is the cars session's, new)
wasm/accra-sim/src/foot.rs (new), wasm/accra-sim/src/{lib,ped,out,tilt}.rs, src/wasm/sim/ (built, all four files), src/workers/sim.worker.ts (`feet`, a line in `profiles`; 65: `sides` and its two calls), tools/npc/feetcheck.mjs (new; its proof)
src/render/lights/glsl.ts, src/render/lights/index.ts (`glare`); src/main.ts (one word in `lightsDebug`'s type)

Added (all of it from here):

wasm/accra-phys/src/boat.rs
wasm/accra-phys/src/craft_ride.rs (two or three lines of swimming's, and the rod's, fish's)
wasm/accra-phys/src/grip.rs (the rod's hands: fish's)
wasm/accra-phys/src/tossed.rs
wasm/accra-phys/src/character/haul.rs
wasm/accra-phys/src/character/along.rs
wasm/accra-phys/examples/boat.rs
wasm/accra-phys/examples/craft.rs
wasm/accra-phys/examples/craftoff.rs
wasm/accra-phys/examples/craftsea.rs
wasm/accra-phys/examples/haul.rs
wasm/accra-sea/src/driven.rs
src/render/water/driven.ts
src/game/craftLink.ts
src/npc/heroGrip.ts
src/playground/shoreRide.ts
tools/shore/haul.py
tools/shore/ridegame.mjs
tools/shore/ridegame.ts
tools/shore/ridepage.mjs
tools/shore/rideshots.ts
tools/look/featuregame.mjs
tools/look/loadgame.mjs
src/render/firstDraws.ts
src/render/gpuocean/pipesAhead.ts
docs/worklog/water-ride-session.md

Changed or added by others too (what is from here):

wasm/accra-phys/Cargo.toml (accra-sea as a dependency, with swimming)
wasm/accra-phys/Cargo.lock
wasm/accra-phys/src/lib.rs (a boat's role and step, getting in and off, the craft's calls, `tossed`, the side in `exit_vehicle`, the vehicle remembered in `char_knock`)
wasm/accra-phys/src/vehicle.rs (role 10, `boat`, its step)
wasm/accra-phys/src/ride.rs (the grips turned with the bars, `WRIST`)
wasm/accra-phys/src/ragdoll.rs (`MEETS`, `shift`, `meets_vehicles`, never still)
wasm/accra-phys/src/injury.rs (one condition: a craft runs nobody over)
wasm/accra-phys/src/layout.rs (mode 5, the craft's records, hands)
wasm/accra-phys/src/camera.rs (`turn`, `behind`)
wasm/accra-phys/src/character.rs (`pub mod haul`, `pub mod along`)
wasm/accra-phys/src/shade.rs (a craft and her rider on sand; the shadow session's file)
wasm/accra-phys/src/water.rs (`wets`; swimming's file)
wasm/accra-phys/examples/quad.rs (the clips' files, the wrists' line)
wasm/accra-sea/src/lib.rs (`driven`)
wasm/accra-sea/src/run.rs (the wake from where she has been, the player's craft among the boats)
wasm/accra-sea/src/spray.rs (`throws`, `swing`, `stretch`, `tell`)
wasm/accra-sea/src/splashes.rs (`stretch`'s end and its test)
wasm/accra-sea/src/hull.rs (`OVER`, its line in `frame`, a test; the sea's file)
wasm/accra-sea/src/craft.rs, wasm/accra-sea/src/craft_table.rs (`motor_beams`, the tillers of the 14 and 21 m canoes, `bed` made public; craft's files)
wasm/accra-audio/src/engine.rs, wasm/accra-audio/src/shot.rs, wasm/accra-audio/src/lib.rs (a number that is none is shut out; the rest is fish's)
src/core/quality.ts (`heroHands`, `gameWheels`, `wakeSpray`)
src/main.ts (`CraftLink`: made, handed to the game, joined with the placed assets and the boats' runs; `compileAheadFor`: its import and one line after the lighting; 62: `firstDraws`, `later`, `opening`, `openMs`)
src/render/warm.ts (`compileAheadFor`)
src/render/vegetation.ts (`missed`: an import and one test; 62)
src/render/gpuocean/host.ts, src/render/gpuocean/programs.ts, src/render/gpuocean/scenes.ts (62: all that is changed in them since the last commit)
wasm/accra-ground/src/seen.rs, src/wasm/ground/ (`sea_boxes` in parts; all four built files), tools/terrain/seencheck.mjs (its proof)
  **When this is committed, build accra-gen again in the same commit** (`node tools/build-wasm.mjs gen`, `src/wasm/pkg/`): it is built on accra-ground, and the build in 44f9232c was made with this `seen.rs` still
  uncommitted. Nothing in it calls the function, so nothing is wrong meanwhile. (`src/wasm/sim/` is up to date: built 26 Dec 00:18:21, after its last source.)
src/render/fountain/index.ts, src/render/fountain/vendor/fountain/system.ts, src/render/fountain/vendor/README.md (choice 61: all that is changed in them since the last commit)
src/game/game.ts (`craft`, the messages `craft`, `crafts`, `craftTaken`, `craftLeft`, `putCraft`)
src/game/shared.ts (mode 5, the craft's records and requests)
src/game/draw.ts (the ridden craft, the hands)
src/game/input.ts (the helm's keys and stick)
src/game/sound.ts (the engines of ski, outboard and fishing boat; the splashes are fish's and swimming's)
src/game/graph/nodes.ts, src/game/graphs/dev.keys.graph.json, src/game/graphs/generated/dev_keys.ts, src/game/graphs/generated/dev_keys.map.json (keys 4 to 8)
src/game/shade.ts (a craft's shadow on sand; the shadow session's file)
src/workers/game.worker.ts (the craft's messages)
src/npc/life.ts (`gameWheels`)
src/npc/materials.ts (the hero's hands, `vCast`; the rest is the shadow session's)
src/ui/minimap.ts (the way the player's craft points)
src/render/placedAssets.ts (`onPlaced`, `flies`, hiding one that is taken; the rest is craft's and fish's)
src/render/water/boatRuns.ts (`mine`), src/render/water/boatSpray.ts, src/render/water/floats.ts (`mine`, `stand`), src/render/water/wakeRibbon.ts (`lead`, from her place)
src/render/shore/splash.ts (`stretch`, `seen`, light on Low and Medium, its programs compiled ahead there too; the shore's file)
src/render/gpuocean/composite.ts (`hullOf(p, true)`), src/render/gpuocean/hull.wgsl (`hullSide`), src/render/gpuocean/wake.wgsl (`turning`): the sea's files
src/playground/shore.tsx, src/playground/shoreFive.ts, src/playground/shoreLife.ts (the riding buttons and their eye)
tools/npc/quad.py (the grips; moves' file)
src/wasm/phys/ and src/wasm/sea/ (built, all four files of each), src/wasm/audio/accra_audio.wasm (built)

Deleted: none. `src/workers/sim.worker.ts` (one line) went in with 43124489.
