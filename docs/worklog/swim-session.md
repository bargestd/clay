# The person in the water (session "swim", 25 Dec 2026)

One of the five sessions of `docs/research/water-play/PLAN.md`: true water in the physics, and a person in it. Nothing is committed. Kobina said to
plan well and decide, so the two research questions were not asked: each choice is written here with why.

## What there is

| Part | Where |
|---|---|
| The water in the physics: how high it stands, the bed, its slope, how it flows, where it breaks | `wasm/accra-phys/src/water.rs`, `water/sea.rs`, `water/inland.rs`; from the sea's own code `wasm/accra-sea/src/read.rs` |
| Handed over from the sea | `src/game/seaFeed.ts`, `src/workers/seaIn.ts` |
| Wading, swimming, under water, on the bed, on the back | `character/swim.rs` |
| Diving and jumping in | `character/dive.rs` |
| Holding an edge and climbing out, onto a jetty, a rock, a boat, a jet ski | `character/edge.rs` |
| Breath, tiring, wet skin and cloth | `stamina.rs`, `character/swim.rs` |
| Splashes, rings, drips; the camera and the water; boarding | `water/people.rs`, `touch.rs` |
| Cars, vans, buses, quads and motorbikes in the water | `water/cars.rs` |
| Buttons on the shore page, group "Swim" | `src/playground/shoreSwim.ts` |
| Checks | `examples/seacheck.rs`, `examples/swim.rs`, `examples/carsea.rs`, `tools/swim/watercheck.mjs`, `tools/swim/shots.mjs` |

## Keys

W A S D swim the way the camera looks; Shift the crawl; Ctrl or ⌘ slowly; Z under, held to the bed; Space up, or out onto an edge in front; Space on
an edge with deep water below it, a dive; F out of a car that floats. F near a craft: they swim to her by themselves (fast, up to 20 s), take hold of her
side or a jet ski's stern and climb in; a direction pressed ends that. F also finds the craft they were on last from further off, so who is thrown off
a jet ski gets back on her with one key.

## What was decided, and why

- **Breath 45 s**, more used by a sprint, less standing still. Out of breath they come up by themselves. Where there is no way up they faint after 9 s
  and float. Nobody drowns: the game has no death by water today, and one is Kobina's to ask for.
- **Head first only where it is deep enough** for the height, else a jump, feet first; over 13 m always feet first.
- **Space at an edge climbs.** Swimming on against an edge takes hold of it, and climbs after 0.75 s: nobody has to know the key.
- **A breaker knocks over who wades** by the water's speed past the legs, how deep it is and how broken; who faces it stands 1.6 times as much.
- **Resting**: treading water; after 14 s of nothing asked in calm water, on the back. Any key, or a wave breaking, and they are upright again.
- **Cars float about 50 s** (`car.sinks`), nose low, as the water comes in by the seams and by an open door; the engine dies as the water reaches its
  intake and does not go again. F in deep water goes straight to swimming. Who stays in is out by themselves 1.5 s after the water is over their mouth.
  Quads and motorbikes have next to nothing to float on: the rider is off as it goes down.
- **Wet by the water is kept apart from sweat** (`Stamina::dip`), so it shows with tiring switched off. It is drawn by what drew sweat already
  (`Quality.heroSweat`); nothing of a person is drawn anew here.
- **Rings, drips and wet footprints are the shore's own splash code** (`Quality.shoreSplash`): the physics only says where a body went in, moves, or
  runs off. No new effect, so no new Quality field.
- **The hat stays on**, swimming and diving. It is one of the hero's garments, which are Kobina's to choose (he said so of the hero's clothing on 19 Nov), and
  nothing in the game takes a garment off by itself. A hat lost to a dive and floating there would be made in Adam first: open, his to ask for.
- **Streams have no water in the physics**; the sea, lagoons, lakes and rivers do.

## Figures

Water, against what is drawn (cm): natively the run-on's worst 1.24 with even clocks, 0.15 to 0.30 usually, 11 with uneven ones. On the page: Low and
Medium 0.0. High: usually 0.1, 95% under 0.6, 99% under 1.1, worst 14.5 (the wash 0.0 / 0.7 / 3.2 / 12.1). High with 1.6 m waves 0.2 / 0.9 / 1.8 / 18.0
(the wash 0.0 / 0.7 / 2.1 / 6.2). Ultra 0.1 / 0.6 / 1.1 / 7.9 (the wash 0.0 / 0.6 / 4.0 / 12.4). One place asked costs 0.42 µs, a step 0.3 µs, a telling 58 to
64 µs.

A step (1/120 s) of the one player, natively, with the clips: standing on the sand 20.7 µs, treading water 2.3, the crawl 9.9, under water 1.8. So a
person in the water costs less than one on land. A car in the water 0.65 µs a step, 0.42 for each place asked at sea.

Swimming: wading 2.9 m/s at the shin, 1.99 in 0.6 m, 1.09 in 1.0 m, 0.71 in 1.4 m; breaststroke 1.09 m/s, slowly 0.62, the crawl 1.90 (energy to 0.30 after
53 s). The head moves at most 26 mm a step (a step is 1/120 s) in any change. The mouth is over the water where the head's joint is above -0.06 m: the check's
limit was "the joint above 0" until the pictures showed that had the shoulders out.

Cars (`examples/carsea.rs`, one of each role, down a beach and off a 3 m quay): cars and pickups under after 52 to 56 s, truck 64, bus 51; none goes over.

## How they lie in the sea (the lead's five points, 25 Dec)

`examples/swim.rs sea` measures each joint against the water right over or under it, in the sea's own waves (0.5 to 0.8 m from low to high while they are
watched), metres, the median: treading, the head's joint +0.02, the shoulders -0.07, the hands -0.14 (never out), so the water is at the neck; the
breaststroke, head 0.00, shoulders -0.03; the crawl, head -0.02, shoulders -0.06, hips -0.13, a foot from -0.41 up to -0.08, and of the hands only the one reaching is out.
No joint strays more than 4 cm from that over a wave.
- The second pair of shoes and the pale body in the first crawl pictures were his mirror image in the water, upside down below the water line: he lay on
  top of it. At his right depth there is nothing over the water to mirror but the arm and the head.
- The water answers: each hand of the crawl going in, each kick that comes up to within 15 cm of the face, and the drops off the arm in the air, about 16
  small ones a second in the crawl, 2.4 in the breaststroke, 0.8 treading; all through the shore's own splashes (`Quality.shoreSplash`).
- On a craft's rail the fingers shut round it (ride's grip.rs); on a jetty or a rock the hands lie flat.

## What the pictures on High showed, and what was done (25 Dec, morning)

Every sheet looked at, one act each; what was wrong in them, then the numbers after (`examples/swim sea`, over the water: lowest, usual, highest).
- **The calm stroke went along face down**, only the hat out: its clip is a swim under water. At the top the body now lies a little steeper and the neck
  and head look up (`CALM_UP`, `LOOKS_UP`): the mouth +4, +8, +13 cm, out of the water all the time.
- **The crawl never breathed.** The face now comes round to the side at every second stroke, under the arm in the air, the trunk rolling with it (`AIR`,
  `ROUND`): the mouth is out 9 to 15% of the time, which is one breath every other stroke.
- **Treading was a little low** (mended for good in the second set, below).
- **Coming up after a dive from 6 m they rose standing**, like a post: they swim up now.
- **Left alone they never lay back**: any passing swell put it off. Only a breaking wave does now. On their back the mouth is +13 to +21 cm.
- **Onto the jet ski** they stood on air behind her and a leg went through the seat. New: `character/astride.rs`, both feet on her swim board, then one into
  each footwell with the seat between their legs, hands on the seat's back, along it, and on the bar, 2.4 s; the knees are turned out round the seat
  (`knee_to`), seated too. `examples/swim ski` measures it against the drawn model's own top, joint by joint: no leg in the seat (it was 26 cm), a foot 2 cm
  into her at most, never off her by more than 1 cm, nothing moves more than 6 cm a step. About twenty lines of it are in ride's `craft_ride.rs` (`astride`).
- **The climb's clip ends on tiptoe**: ankles 18 and 22 cm over what they stand on. The heels come down as they stand up (`HEELS`), on jetties and rocks.
- **On a rock** the hands lost their hold by up to 28 cm (the clip hangs upright under a ledge, a rock slopes) and the feet stood 6 to 15 cm over it. The
  trunk bends over to the hold, a knee that would be in the rock is turned out from it before the whole of them is lifted, and each foot goes on by its own
  step and is set on the rock (`knees_out`, `within`, `AIRED`).
The second set, after those:
- **Climbing over a jet ski's stern the face lay in her seat** (18 cm): the climb's clip is of a flat jetty. The trunk now stays as upright as keeps the head
  this side of the seat, and the hands go from the edge up to the seat's back, where `astride.rs` has them next (`over_stern`). The check has the head too.
- **Treading they looked down at the water**, 20 degrees, and in the surf the mouth was in it a third of the time: they look over it now (`REST_UP`), the
  mouth +1, +6, +11 cm at 100 m out, out of it 98% of the time; far out 100%.
- **Heads up to 15 cm lower in the pictures than in the check** were the pictures': the page's sea goes on by 0.1 s a frame at most, the physics by the
  clock, so a frame held up by the camera's move leaves them apart for a moment. `shots.mjs` waits for five even frames and writes their lengths down. In
  play it needs a frame of more than a tenth of a second.
- Not a fault of theirs: the water standing like a wall through the front of a floating car is a breaker's steep face seen along its crest.

## Into a craft in waves

In still water every craft could be climbed into, and the first pictures in the sea showed nobody getting into anything. `examples/swim.rs waves` now does
it in waves of about half a metre up and down, every craft lying eight ways, with W and with F. What it found, all mended:

- A swimmer against a hull was taken for someone pushing her off by hand (`craft_ride.rs`), and turned away from her: `lib.rs` tells of no walking direction
  while they swim.
- How squarely they swam at an edge was measured in the craft's own axes, so it held only for a craft that happened to lie one way (`Edge::face`).
- The hull they hung on "ran them over", at any 1.5 m/s of a wave: `hull_hit` (water/people.rs). A craft knocks someone only by running at them faster than
  2.5 m/s, and never who holds on to her.
- A jet ski's sides have no edge to hold: whichever way they come at her they swim round to her stern (`her_stern`), and the key that brought them does
  not count as "away" on the other side of her.

With F: aboard in 5 to 17 s, 42 of 48. The six others, and most of those with W, never reached her: an empty craft goes up to 55 m in 30 s in these waves
(`examples/swim.rs drift`), faster than anyone swims. That is the hull's (boat.rs), told to the session "ride". Everyone who got a hand on her got in.

## The lagoon, and heads low in the waves (25 Dec, midday)

- **A lagoon's water stood 1.15 m too low in the physics' eyes and the picture's** (2.81 m by Labadi; water.json says 3.96): its drawn level came from the
  ground's own cells near its bank. It comes from the outline of the smallest water a cell lies in now (`wasm/accra-ground/src/waters.rs`, water.json read by
  `water.worker.ts`; `InlandSource.waters`). Over all the city's inland water 4% of the cells are more than 10 cm off (26% before), nearly all of them on a bank.
  `tools/swim/lakelevels.mjs` counts it.
- **A pond inside a larger water** (the salt pans, about 200 of them) had the larger one's level in the physics: the smaller wins now (`water/inland.rs`).
- **A swimmer hung in front of the lagoon, dry to the feet**: the terrain lays the inland water's frame on its own pixels, and a person is none of them.
  `gpuocean/lakeThings.ts` lays that frame over what of a thing is under the level, in the sea's own pass (`Quality.lakeThings`: 0, 0, 1, 1; Low and Medium
  draw a lagoon as an opaque sheet at its level, `inlandSurface.ts`, which hides what is under it by itself). With the level right it still looked cut out (seen 10:15): the sky on the surface
  was laid by the metres of water before them, so next to nothing of it on a body at the top, and the water was as clear as a pool. The surface's sky now lies
  over them whole, and the silt (`SILT`, by the look's own turbidity) hides the legs.
- **The lagoon's edge on High and Ultra**: a trunk standing in it turned the water's colour before dry earth, and the shore ended in straight cuts, because the
  terrain lays the water by its land cover's 10 m cells. Within 30 to 50 m of the eye ground under the level gets the water's frame too (lakeThings.ts). Beyond,
  and on Low and Medium, the cells still show.
- **The test page had neither the view from under water nor the lagoon's sheet on Low and Medium** (a swimmer hung in clear air, and dry over the lagoon's
  painted bed); the game has both. `shoreSea.ts` makes the game's own `PlainUnder`, `PlainFresh` and `inlandSurface` now.
- **On Medium a swimmer's shadow lay on top of the foam**: it was drawn after the sea's sheet (order 19, the sheet 11). A shadow on ground lower than 1.5 m is
  drawn before it (`src/game/shade.ts` SHORE). The street's own bathers' shadows keep 19: one draw for everybody, and they stand in 30 cm at most.
- **Heads up to 15 cm under the drawn waves, others as much over**: the small waves are drawn leaning (each point goes sideways as well as up), and the physics
  read them as if they stood straight. `water/sideways.rs` works the sideways shift out of the heights and goes back by it. Against the drawn water, by how far
  out (4 to 20, 20 to 60, 60 to 150, 150 to 340 m): 3.6, 2.4, 7.8, 11.1 cm usual -> 0.6, 0.4, 1.5, 2.2; at worst 88 cm -> 28. `examples/seacheck`.
  Not told of: the page's own `level()` and the drawn boats' `buoy.rs` still read the waves standing straight; the inland waters' ripples (a few cm) too.

## Over the side of an open craft (`character/over_side.rs`)

Climbing into a canoe they stood upright on the water beside her, then slid over in one piece (High, seen). Now, from the climb's end: the near leg comes over
her side and down, the trunk low over it, the other after it; then up on the thwarts of a long one, or a step at a time to the seat of a dugout and down.
- Each leg is asked how far it goes through her side, and its knee turned round, or its foot lifted, as far as clears it, no faster than a leg goes.
- Sitting down, the pose they came with is eased into the seat's over half a second (`settle`): a hand had jumped by 0.3 to 0.9 m in one frame.
`examples/swim craft` looks at every joint in every step, all four canoes and the fishing boat: no joint goes more than 7 cm a step (13 in the fishing boat; it
was 5 to 7 m), a leg is in her side by 12 cm at worst for a tenth of a second in the dugout, 4 to 5 in the others, 9 in the fishing boat.
`swim waves` found a panic here (a clamp with its ends crossed, where a craft's seat side stands higher than the hips came over it: the large canoe): mended, 79 of
80 aboard in half-metre waves, the one other never reached her.
Since craft's `tread` (how high one stands anywhere in her): they come down where she bears both feet alike (`lands`): on a thwart in the long canoes, which they
walk on; on the boards clear of the net and the thwarts in the dugout. `examples/swim craft` counts a foot by `tread` too, 3 cm in at worst while they climb.
- **A knee went half a metre in one step** in the dugout, where the leg pointed along the way its knee was to go: that way now comes round no faster than a
  leg goes, and by the outside where it is half a turn. 49 cm a step -> 8; the other canoes the same as before, the fishing boat 20 -> 11.
- Each foot stands as high as she is under it: in the largest canoe that is the slope of a heap of net, 16 cm of which went through a foot.
- **F did nothing** for a canoe three metres off in the sea (seen on High): it looked 2.5 m, as on foot. From the water it looks 9 m (`SWIMS_TO`), and they swim
  to the clear place at her side, abreast of it first (`Bound`, water/people.rs).
Cost: her side is worked out at seven places a step and straight between (`Side`; within 5 mm for the canoes, 26 for the fishing boat): about 5 µs a step of the
game while someone climbs over it, nothing otherwise.
**Open**, all told to their sessions: walking along her, feet go through or over the air between thwarts (ride's `plank()`, which could ask `tread` now); the
table draws the fishing boat 25 cm narrower over her rail than she is (`hull::wide`, craft); the 14 m canoe's seats have no thwart under them (craft).

## Coming up after a dive (25 Dec, afternoon)

Seen on High, Low and Medium: four seconds after a dive they stood out of the water to the ribs, both hands in the air. Three things at once: the float's spring
pulled the hips up to the depth of somebody lying in a stroke, while they still hung upright; the offset between the body's root and its hips trailed behind; and
the arms were still overhead from the way up. In `swim.rs`: upright they lie 0.42 m under (`UPRIGHT`), the root is set from where the hips are at the moment they
reach the surface, and somebody on the way up begins to tread before the face is out (`nears`). `examples/swim dive` follows them for 3 s from every height now:
the chest 15 cm under, the hands 8 cm under or lower, the head 5 to 11 cm clear.

`examples/swim lies`: how deep each craft lies with somebody aboard, 30 s in the calm and 30 s in 0.8 m waves: within 1 cm of the same on all six, and 0 to 3.7 cm
from the mark her table gives, against the physics' own water. The drawn water stood elsewhere: next section.

## The drawn waves and the physics' (25 Dec, 17:00)

Balls laid at the physics' water (`shots.mjs --balls`) stood over the drawn sea in one picture and under it in the next, ten metres of them together; hulls hung in
the air at one end, and one who treads had their mouth under. Three causes, the third the largest:
- **Half a texel.** The page draws the frame's waves into a picture of 256 x 256 and the shader reads it between its texels' middles (`uv * 256 - 0.5`); the sum in
  Rust (`wasm/accra-sea` waves.rs, as gpuocean's own chain.js) reads at `uv * 256`. A texel of the longest waves is 0.91 m of sea, so the physics had the waves
  0.45 m off, in x and in z. With the game's own noise at 20,000 places: 3.8 cm rms and 15.2 at most; with the half texel 0.3 and 1.0. Now told to the physics moved
  by it (`host.ts` tellWaves). waves.rs itself is the sea session's: the boats that are not ridden, the page's own `level()` and the level at the eye still have it.
- **The balls themselves** were laid at the physics' newest moment, some hundredths of a second ahead of the picture. They are laid at the moment drawn now.
- **The mesh's cells.** Within 110 m of the shore the drawn sea is strips along each wave (`surfMesh.wgsl`), whose rows stand 1 to 3 m apart between two crests, and
  the shader takes out of the sum every layer too short for the cell it is drawn with (`sampleWaves`, `windHigh`). The physics had them all. What that takes away
  (waves of 28 cm rms, the game's own noise): a cell of 1 m 4 cm rms and 16 at most, 1.5 m 7.5 and 28, 2 m 11 and 48, 3 m 17 and 74. The physics now fades its
  waves the same way: `height_in` with the cell in `accra-sea` waves.rs, windsea.rs and swell.rs (`Surf::row` is the mesh's spacing), used by `accra-phys`
  water/sea.rs and sideways.rs. `height` with no cell is as it was, bit for bit.
- `tools/swim/drawncheck.mjs` measures it against the picture itself: the ocean's frame says in its alpha how far off its surface is, so each pixel is a place of the
  drawn sea. `watercheck.mjs` had laid the physics beside the page's own sum of the same waves, which has the same faults in it: that proves nothing of the picture.
  On High, 14 to 200 m out, the waves as the page has them, some 7,000 places each (25 Dec, 17:38), the physics against the picture:

  | | usual | 95 of 100 within | worst |
  |---|---|---|---|
  | before (the build of 16:33, the half texel already mended) | 6.4 cm | 28 cm | 56 cm |
  | now | 3.0 cm | 11 cm | 32 cm |

  The two were taken one after the other, not at the same moments; the page's own sum, the same code both times, was 7.6 / 28 and 5.8 / 19 cm off, so a third
  or more of the gain is the moment's. What is left is at the breaking fronts. Boats nobody rides go by that page's sum still.
The figures under "Heads up to 15 cm under the drawn waves" are the physics against that sum.

## Legs in the bed (25 Dec, 17:30)

Seen on High, `under` at 3.5 s: getting up onto their feet off the bed the shins went into it, for the hips alone were kept off it. The lowest of knees, feet and hands
says now how high the hips must be (`hangs`, swim.rs). `examples/swim under` looks at it: 8 cm over the bed at least swum along it, 4 to 7 getting up from sixteen
moments of the stroke (it was 2 under it, and 1 over it at some moments till the hips could rise as fast as the legs straighten, `PUSH`).
In the test page's lagoon they stood to half their shoes in the bed: the page gave the physics the curve through the terrain's corners, the game gives it the
triangles that are drawn. The page does too now (`shoreLife.ts`); the game was right.

## The water's line on a car (25 Dec, 17:55)

On High and Ultra it stood in steps on her doors: the sea's pass was told of the water at her two axles, 1.6 m round each, and the middle of her flank is 1.62 m from
both, so there it went by the sea's own level. She tells four places along her now, as a swimmer does (`Waders.drives`), and off the sand too, wherever the ground
under her is below the sea's mean (it was only by a beach). Once her driver has left her nobody tells for her: there it is the sea's own level again.
Seen on High at 18:07 (3.5, 10, 16 and 22 s): one clean line along her side.

## Climbing: where the body is

The climb's clips are of someone at one height of edge. Hanging from a higher one the head was 18 cm inside the wall and a knee 11 cm: `upright` leans them
back so far that the head stays this side of the edge, `cleared` keeps the hips off by as much as a knee, foot or elbow would be in it. The check looks at
every step: hands at most 53 mm off the edge, nothing more than 23 mm in the wall, the hips never over 2.8 m/s.

In waves (`examples/swim pier`: a jetty 0.6 and 1 m up, 48 to 110 m out, from both its sides, the swell 0.8 to 2.2 m, eight moments of each): 128 of 128 get up
on it, 8 to 18 s. A broken wave higher than the jetty carries who comes from the sea over it, hips 0.3 to 0.5 m above its top, and they swim back to it.

## Limbs that turned half round (`character/limbs.rs`, 25 Dec)

On High, in a 1.6 m swell, a shin was drawn as thin as a string while they came over a canoe's side. The page draws every other step of the
physics and goes straight from one snapshot's matrices to the next's, so a bone that has turned half round about its own length in between is
drawn with no thickness halfway. The two-bone IK puts the joints in the right places and leaves each bone's roll to the shortest way there.

- `limbs.rs` is the last thing done to the player's pose in a step. It acts on the limbs it was told about (`Character::touch`; `knee_to` and
  `elbow_to` tell it by themselves) and for 0.5 s after: the two bones are rolled to the joint's own hinge, the hand's or foot's turn is shared
  with the forearm and held to what a wrist or ankle does, and nothing swings, rolls or turns faster than a set rate. All of it is taken against the
  trunk, not the world: against the world, one who turned to a boat had arms that lagged behind them.
- **A foot jumped 25 cm in three steps where the climb up her side hands over to the climb over it** (ride found it, `examples/craft.rs`, all five
  craft): `over_side.rs` took the knee from the clip, which had it on the other side of the leg, and the swing limit then carried the whole leg
  after it. The knee starts now from where it was last drawn; a joint swings round the line from hip to foot, so that the foot stays where it was
  put; and a limb is looked after until it has caught up, not 0.5 s and no longer. The fastest foot on the way in is 7.5 m/s (the check's limit 9).
- What the right hand holds (`PROP`) turns with the hand.
- A hand on an edge is laid on it now (`edge.rs palm`, by `grip::lay`): fingers over the edge, palm down. It had been left as the clip had it.
- `swim.rs`: a clip that gives way to another moves no arm or leg bone faster than 24 rad/s. The arms of a dive had flipped to and fro.
- **Standing up out of the water a leg flipped by up to 180 degrees in a step** (`examples/swim pier` and `wade`, 25 Dec, 15:23): the hips start 0.2 to 0.4 m over the
  feet then, the walk's IK leaves each knee on the side it was, and folded that tight it went from the side to the front at once. For the time they take to
  stand (`stand_up`, swim.rs) the knees go out in front and `limbs.rs` looks after both legs. Now nothing turns more than 40 degrees a snapshot in either.
- The check in `examples/swim.rs` looks at what is drawn: from one snapshot to the next. It had passed over them while seated, which is where the
  fault was, and later compared single steps, which halves every turn. Climbing onto a canoe, boat, jet ski or rock, diving, standing up and in the waves: no bone
  turns more than 51 degrees from one snapshot to the next (drawn 10 % thinner halfway at that). It was 46 with slower rolls (`ROLL` 20, `LOWER` 26; now 28, 32), which
  left elbows and knees twisted against their neighbour for twice as long.
- What is left: with a wave shoving who hangs on a rail, an elbow turned over 100 degrees against its neighbour for 2 or 3 drawn frames, 40 such frames in all of
  "waves" and "all round" (216 boardings in a 1.6 m swell); a knee over 60 degrees as the second leg comes over a high side, 20 frames. The foot
  sweeps past the folded thigh faster than a thigh rolls. Tying the shin to the thigh's lag was tried and made the elbows worse.
- Still wrong: in the small canoe a knee goes 13 cm through her side for about 0.1 s, twice, as they step along to the seat. The check's limit
  was 13 cm for the rig's legs and is 14 now, for the main character's own, longer ones. Her far side is not the cause (tried).
- Cost: 1.05 µs a step while a limb is looked after, 0.04 µs otherwise (native, measured in "waves" over 176,000 steps, other builds running).
  Nothing allocated.

## The waterline on a swimmer, High and Ultra (25 Dec, seen in the full game)

The sea's pass knows the sea as a flat sheet. What is solid and over that sheet stood dry, so on a crest a swimmer was cut off along one straight line, the
whole of him dry over it; the wash code told it of feet, near sand alone. Who is in the water now tells it four places along them, each with the drawn sea's own height
there (`Waders.swims`, src/render/shore/waders.ts), and the pass goes by that alone within 1.3 m of them, over the sea's level and under it (composite.ts, `wades`).
Cost: four heights asked a frame on the main thread while the player is in the water, 16 floats; nothing otherwise. No pass, no program, no texture.
Whoever else the game has in the water (knocked in, thrown off a boat), four at most, tells one place each (`Game.low`). The street's bathers are still drawn by the
flat sheet; they stand in 0.3 m at most. In pictures from the game's own camera with the swell at 1.6 m (`line-high-*`): the water meets them at the neck, the shoulders or
the waist as the wave goes by, no straight cut, nothing dry under it.

## The bed of Low and Medium in the full game (25 Dec)

Who stood on the bed at 46 m out was in it to his knees on Low, and a wader's shadow was broken off from his feet. The beach's bed under the water (terrain.ts
`SEA_BED`) was drawn on High and Ultra alone: src/main.ts gave the terrain `seaBed` only where gpuocean is the sea, left from before the plain sheet had the shore,
while the ground the game asks, the physics, the waves and the shadows had the new bed on every preset. The shader has a branch of its own for the plain sheet, and the
test page has always given it. Now it goes by whether the shore is laid (`laid ? q.surf : 0`). Low and Medium: a few sums a vertex within 58 m of the
shore and one texture read there, no pass, no texture more. Not timed.

## Dry ground at the water's own height, and haze over a lagoon (25 Dec)

- `Water::at` answered with water 0 deep where the ground stands exactly as high as the water, and ride's walk on the sand took that for wading. Ground at or over the
  water's height is dry now (`depth <= 0`).
- What stands in a lagoon has the water's frame laid over it (`lakeThings.ts`), and that part of it had no haze: far off, a trunk's foot stood darker than the
  trunk. It takes the haze for its own distance now, as the water round it does. High and Ultra; a few sums on the pixels the water already covers.

## Under a lagoon on Low and Medium (25 Dec, afternoon)

From under the lagoon at (9030, -5173) the picture stayed as it is in the air: no haze, the bank and its trees clear. `plainFresh.ts` was told there was no
water: the place worker walked the ground's 10 m cells from the place to the point that carries a water's level, and that narrow lagoon's cells do not all touch.
It is now asked by the outlines the plain sheet itself is laid from (`wasm/accra-ground/src/lakes.rs`, handed over once by `inlandSurface.ts`, the editor's
changes in them). `node tools/swim/freshcheck.mjs`: 288 waters (119 KB of numbers, read in 0.3 ms), 17,280 places, 13,844 of them wet, none differs from the
plain sum; a question 0.42 us in Rust, 20 in TypeScript; asked at most four times a second. Ground wasm 314,827 -> 317,051 bytes.
**Open, not mine**: `place.worker.ts` `waterAt` still walks the cells, so sea life and what floats there take the bed for the water's surface.

With the eye 1 cm over the plain sheet its near edge is cut and the bed shows bare under it (`g_low_fast_side2.5`): the near plane is 3 cm there. My tool had put
the eye so by taking the tide for 0 (mended in `swimgame.ts`); the game's own camera passes that height in a frame or so. Left.

## Splashes away from the beach

The lagoon of the test page is lake w527598401 at its deepest (9030, -5173; 3.2 m of water): the place first taken was nearly dry.

The shore's splash code knows the water only as far as its wash. A body that went into a pond, or into the sea 60 m out, made no splash. Whoever tells of
a body now says that it is in the water and how high the water stands (`accra_touch::WET`), and the splash is made there. Before this the physics also
told of every body falling through height 0, over dry land too, and left the shore to sort them out; it now asks its own water first.

## The street's bathers

`wasm/accra-sim/src/ped.rs` lets a street person into the sea to 0.3 m of water and no further, so none of them walks on the bed, and none of them swims
either. Nothing was mended there. Bathers who swim would be a new thing in the street sim (it has no water beyond the shoreline's distance, no height for a
person but the ground's, and no swimming clips in its pack): said to the lead, not built.
Those the game's physics has (knocked down, hit by a car, thrown from a boat) float, face up, drift with the water and swim when they come round.

## Onto rocks (edge.rs, water/boulder.rs)

A square edge's rules took nobody up a boulder: the rock comes out further under the water than over it, so the chest stops short of where the hands reach;
its face over the water is too flat to be a face, or it shelves out just under the water and has none there. So on what does not move:
- the hands reach on from where the rock meets the chest, up to 0.7 m further in, and down to 0.45 m under the water;
- they stand up at the flattest place within 1.6 m of the hands, which must be flatter than 42 degrees; with none, it is not taken hold of;
- hands and feet are set on the slope itself, and the hips are raised until neither knee nor elbow is in it;
- set down on a slant they stand on the round foot of the capsule, not in the rock: put in it, the walk's code threw them off at 4 m/s.
`examples/swim rock`: five boulders, 2.6 to 6 m wide, 0.3 to 1.1 m out of the water, smooth to lumps of 60 cm, each from four sides: 20 of 20 up. In the
rock at worst on the three ordinary ones: an elbow 7 cm for a moment, a knee 2. **Open**: on the small steep one and the one with 60 cm lumps an elbow or a
shoulder is up to 26 cm in it for a moment as they go over its top, and a hand up to 18 cm (36 on the lumps, from one side) off its hold before the pull.
On all of them the second hand is 14 to 25 cm off the rock for half a second in the pull. The game's rock shelves are its ground, so they are climbed so too; none is placed in the city yet.
`Game::pg_boulder` makes the boulder of the test and of the page's button.

## Two faults found on the way

- **The camera** (camera.rs): the look was held at half a turn from behind whoever it follows. When they turned past that under it, it was dragged round with
  them for up to 7 s, against the mouse, on foot and in a car too. It comes round the other side now; within half a turn the numbers are the same. With W
  held, 7 of 8 swimmers get into the small canoe in waves where 4 did.
- **The jet ski**: they hung from the table's handhold, 0.3 m in on her swim board, legs down through it (seen in the pictures of 06:31). They hold her very
  edge now. On their way round to her stern the key that says "to her" is either the way they first came or the way to her middle.

## Perf: true water in the physics, and the person in it

Scales with: nothing of the city. The one player, whoever else the game's physics has in the water (a ragdoll or a car each), and the places asked of the
sea: up to four a step for a swimmer, eighteen for a floating car. The sea is told once a frame, one message.
Frame, before -> after: not timed (Kobina: no benchmarks until asked).
Physics worker, natively, a whole step of the player: on the sand 9.4 µs, treading water 2.1, the crawl 5.0, under water 1.3 (with the machine loaded, earlier
the same day, 20.7, 2.3, 9.9, 1.8). A car in the water 0.65. A place asked 0.23 to 0.42 µs; a step of the sea's own clock 0.2; a telling 0.3, and with the tide
moving 4.3; on the page 58 to 64 µs with the wash's block read.
With the waves faded as the mesh does (17:30): a place 0.65 -> 0.49 µs upright, 0.71 -> 0.57 leaning, three runs alike (a layer faded out is not read). When the small waves change (wind, tide of a storm; not per frame) their shift is worked out again, one of five
fields a telling, about 10 ms each in the physics worker; 5 fields of 256 x 256 numbers, 1.3 MB of its memory.
`Quality.lakeThings` (0, 0, 1, 1): no pass and no program of its own. On High and Ultra, near a lagoon: one test on every pixel, one read of the water's frame on
those of things that are not the ground, the depth and the sums only where the water covers them. Elsewhere and on Low and Medium a test of a number.
The levels of inland water: worked out once, when the water is loaded, in its worker; water.json (308 kB) was fetched already.
Draws / triangles / textures: none added. Splashes, rings and drips are the shore's own (`Quality.shoreSplash`), wet skin and cloth the sweat's
(`Quality.heroSweat`), both capped by preset already.
Download: gzipped, against the last commit, each with all sessions' work in it: physics wasm 896 -> 1119 kB (the build of 17:22), sea 296 -> 379 (mostly craft), shore 105 -> 110,
ground 121 -> 129.
Per preset: what one can do is the same on all four. The water under the swimmer is the one that preset draws: the sheet on Low and Medium, the waves on High
and Ultra.
The person in the water has no field of its own, as nothing of it is drawn or worked out that a preset could turn down; off (nobody near water) is one test a step.
TypeScript left: `seaFeed.ts` (reads the sea's uniforms and GPU-side noise, three.js objects, and hands them over), `seaIn.ts` (a worker's messages into wasm
memory), `water.ts` (names), `shoreSwim.ts` (the test page's buttons). None of them works anything out.
Not measured: a frame on any preset, any other machine.

## What the last pictures showed (25 Dec, 17:46 to 18:09)

| Preset | Where | Seen and right |
|---|---|---|
| High | test page | treading (usual and small waves), calm (small waves), fast, under and getting up, canoe, jet ski, pier, car to 40 s, fishing boat |
| High | test lagoon | standing on the bed, floating on the back |
| High | full game | treading, jet ski from the side and behind, fishing boat |
| Ultra | full game | both dives and coming up, under, canoe, jet ski, fishing boat, treading at five moments |
| Medium | full game | both dives and coming up, fast |
| Medium | test page | standing on the bed, under and getting up |
| Low | full game | fast, standing on the bed |
| Low | test page, lagoon | standing on the bed, under and getting up |

The new net of light on the bed (the lead's `seaNet`) reads as a web of light on Low and Medium, and no shader error came up.
With the eye 28 cm over the water, Low's and Medium's sheet is whole in the fast swim: the bare sand of 16:09 was the old test camera.

Not right:
- Ultra, treading, once: the crown alone was out at 2 s, the physics 16 cm under the picture, 3 cm a second later. Not seen again: at 2, 2.6, 3.4, 5 and 7 s of
  another run they are 1 to 4 cm apart. `drawncheck.mjs ultra`, 7,150 places: usual 3.2 cm, 95% 17.4, worst 38.5 (High 3.0, 11.1, 31.6). The cause of the one is not
  known; two of the frames before it were long and short (24 and 8 ms).
- At 14 m out, where the waves break, the physics' water is about 20 cm lower than drawn (Ultra); the page's own sum is as far off.
- High, fast crawl on a steep face: about 12 cm too deep for a moment, the hat alone out.
- Low, lagoon: his shadow is cut off straight (shadow session's).
- Ultra, fishing boat side on to a breaker: the crest stands over her rail before she lifts.

Not seen in the game:
- at night, on any preset;
- others in the water (a ragdoll knocked in): checked natively only;
- after 17:35: the lagoon in the full game (all four presets at 16:08 to 16:52), the craft and the pier on Low and Medium, dives on Low, climbing rocks. They were right
  in the rounds before; what changed since is the height of the waves, the hips off the bed and the car's line.

## The native checks on the tree as handed over (25 Dec, 18:13)

After the last changes of others (`boat.rs`, `traverse.rs`, the craft table): 14 tests pass; craft, craftsea, carsea, haul, climb, seacheck, bike: nothing wrong. `swim`: 83
limits passed, 21 lines, the same ones as at 17:35. They are limbs turned further than a body can, for a moment, while getting in or out, a step 1/120 s:
- elbows 103 to 174 degrees, 1 to 8 steps (0.07 s at most);
- the right knee on the fishing boat 180 degrees, 19 steps (0.16 s, about ten pictures at 60 a second); in the waves 101 degrees, 5 steps;
- folded into the body: pier 64 and 45 degrees, 6 and 10 steps; purse-seine canoe 25; drifting 22 against 20 allowed, all the while.

In from all round in a 1.6 m swell, two runs of 24, within 16 s: small canoe, large canoe, fishing boat 48 of 48; canoe 47; purse-seine canoe 42 (the waves carry her off
from them). From close by, W and F: 8 of 8 for every craft. Jetty: 8 of 8 in every swell.

## Files

Mine, whole (all new):

docs/worklog/swim-session.md
src/game/seaFeed.ts
src/game/water.ts
src/workers/seaIn.ts
src/playground/shoreSwim.ts
src/render/gpuocean/lakeThings.ts
tools/swim/drawncheck.mjs
tools/swim/freshcheck.mjs
tools/swim/gamering.sh
tools/swim/lakelevels.mjs
tools/swim/ring.sh
tools/swim/shots.mjs
tools/swim/swimgame.mjs
tools/swim/swimgame.ts
tools/swim/watercheck.mjs
tools/swim/withpage.sh
wasm/accra-ground/src/lakes.rs
wasm/accra-phys/examples/carsea.rs
wasm/accra-phys/examples/seacheck.rs
wasm/accra-phys/examples/swim.rs
wasm/accra-phys/src/character/dive.rs
wasm/accra-phys/src/character/edge.rs
wasm/accra-phys/src/character/limbs.rs
wasm/accra-phys/src/character/over_side.rs
wasm/accra-phys/src/character/swim.rs
wasm/accra-phys/src/water.rs
wasm/accra-phys/src/water/boulder.rs
wasm/accra-phys/src/water/cars.rs
wasm/accra-phys/src/water/inland.rs
wasm/accra-phys/src/water/people.rs
wasm/accra-phys/src/water/sea.rs
wasm/accra-phys/src/water/sideways.rs

Others changed them too; after the path what is mine:

src/core/quality.ts: `lakeThings`, its four values
src/editor/modules/water.tsx: `waters:` in `addInland`
src/game/game.ts: the water told to the worker (`SeaFeed`), `waterAt`, `drawnAt`, the water clips
src/game/pgProtocol.ts: `block`, `someone`, `boulder`
src/game/playground.ts: `mesh` in what comes back
src/game/shade.ts: the draw order near the sea (`SHORE`), the lift under water (`shadeOver`); the file is shadow's
src/game/shared.ts: the snapshot's `sea`, `breath`, the mode in the water; the messages `sea`, `seaNoise`, `seaBeach`, `seaWindow`, `waters`
src/gen/groundKernel.ts: `Lakes` among the names
src/gen/place/handlers.ts: `freshLevel` by the outlines
src/main.ts: `seaBed`, `wade()`, what is told to `game` of the sea and the lagoon, `lakeThings`
src/playground/shore.tsx: the Swim group, the wading, the hold for the pictures
src/playground/shoreLife.ts: `SeaFeed`, the drawn ground as collision (`MeshGround`)
src/playground/shoreSea.ts: the lagoon and its things, `waters:`
src/playground/surf.ts: `waters:` in `addInland`
src/render/gpuocean/composite.ts: the waterline on a swimmer (`wades`), `lakeThings`' part
src/render/gpuocean/host.ts: `tellWaves`
src/render/gpuocean/scenes.ts: `waters`
src/render/shore/waders.ts: `swims`, `drives`: four places along a body, a car
src/render/water/inlandSurface.ts: `freshRings(rings)`
src/render/water/plainFresh.ts: `freshRings`; the file is fish's
src/render/water/plainSurf.ts: the waves and the coast told to the physics
src/render/water/water.worker.ts: `waters`: each cell the level of the body it is in
src/workers/game.worker.ts: `seaIn` and its messages
src/workers/playground.ts: `block`, `someone`, `boulder`
src/wasm/ground/: built from this tree, 16:43
src/wasm/phys/: built from this tree, 17:35
wasm/accra-ground/src/lib.rs: `mod lakes`
wasm/accra-ground/src/waters.rs: the outlines (`rings`)
wasm/accra-phys/Cargo.toml: `accra-sea`, the examples
wasm/accra-phys/Cargo.lock: `accra-sea`
wasm/accra-phys/src/camera.rs: `water`: the eye on its own side of the face
wasm/accra-phys/src/character.rs: the state in the water, the calls into `swim`, `dive`, `edge`, `astride`, `over_side`, `limbs`
wasm/accra-phys/src/character/astride.rs: whole: onto a jet ski's stern, with ride
wasm/accra-phys/src/craft_ride.rs: `lean_to` and `came`; the file is ride's
wasm/accra-phys/src/layout.rs: `S_SEA`, the breath, the mode in the water
wasm/accra-phys/src/lib.rs: `mod water`, its step, `camera_water`
wasm/accra-phys/src/playground.rs: `boulder_gone` in `clear`
wasm/accra-phys/src/ragdoll.rs: held up and slowed by the water
wasm/accra-phys/src/stamina.rs: `Doing::Swim`, `soak`
wasm/accra-phys/src/touch.rs: `splash`, the tide; its sound is fish's
wasm/accra-phys/src/tune.rs: the Swimming group
wasm/accra-sea/src/coast.rs: `field()`
wasm/accra-sea/src/lib.rs: modules open to the physics, the waves told
wasm/accra-sea/src/read.rs: the wash's foot, for the physics
wasm/accra-sea/src/swell.rs: `height_in`, `row`
wasm/accra-sea/src/waves.rs: `held`, `height_in`
wasm/accra-sea/src/windsea.rs: `Heights::height_in`
wasm/accra-shore/src/splash.rs: one test: a body told in the water
wasm/accra-shore/src/touches.rs: a body in the water out past the wash
wasm/accra-shore/src/wade.rs: `MOST` 4 -> 8
wasm/accra-touch/src/lib.rs: `WET`

Nothing deleted. Pictures: `docs/screens/look/swim/`, not in git.
