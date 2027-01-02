# 07. What hits what: street things and vehicles

Research only, 27 Dec 2026; no code changed. By impact pair: both sides of each blow at a low, a middle and a high speed. Code
read: `wasm/accra-phys/src/matter` (`kinds.rs`, `table.rs`, `mod.rs`, `shell.rs`) as it stood that day.

**How far to trust each line**

| Mark | Means |
|---|---|
| **[R]** | the report itself was read |
| **[S]** | seen only in a search summary; the paper was not opened (blocked or paid). Check before relying on it |
| **[=]** | worked out here from weights, speeds and section sizes. Not a source |
| **[U]** | unverified: judgement, no source found |

No crash test was found for a closed two-leaf gate, a chain-link fence on rigid posts, a container, a kiosk, a gas cylinder,
a manhole cover, a roofing sheet, a goat or a cow. No source was found for how any of these is made in West Africa: every such
line is [U].

"Now" for gates, fences, signs, bollards and covers comes from putting the code's own formulas through a small script for one
clean first blow. It was not run in the playground. A second blow, or a hit off the middle, will differ.

## The sums behind the table [=]

Energy brought to something fixed (kJ), and the share of its speed a striker keeps after shoving a loose thing and staying
with it (its weight over the two together):

| Striker | 15 km/h | 40 | 70 | keeps, into a 1.3 t car | a 2 t container | a 70 kg booth |
|---|---|---|---|---|---|---|
| Okada and rider, 210 kg | 1.8 | 13 | 40 | 14% | 10% | 75% |
| Saloon, 1300 kg | 11 | 80 | 246 | 50% | 39% | 95% |
| Trotro, 2600 kg | 23 | 160 | 492 | 67% | 57% | 97% |
| Loaded tipper, 22 t | 191 | 1358 | 4159 | 94% | 92% | 100% |
| Person, 75 kg | 0.1 at 6 km/h | 0.9 at 18 | 1.8 at 25 | | | |
| Goat, 30 kg | 0.04 at 6 | 0.5 at 20 | 1.4 at 35 | | | |
| Sledgehammer, 6 kg | 0.09 at 20 | 0.5 at 45 | 0.8 at 60 | | | |
| Half block, 18 kg | 0.04 at 8 | 0.2 at 18 | 0.6 at 30 | | | |
| Stone, 0.6 kg | 0.01 at 20 | 0.05 at 45 | 0.2 at 90 | | | |

**A steel post folds at its foot by an angle, not at a limit.** Angle (radians) = energy ÷ (plastic section × yield), at 250 MPa:

| Post, as the code has it | Plastic moment | Energy to lay it flat (90°) | Code's limit now |
|---|---|---|---|
| Sign post, 60 mm, 4 mm wall | 3.1 kN·m | 4.9 kJ | 1.5 kJ |
| Fence post, 50 mm, 4 mm | 2.1 kN·m | 3.3 kJ | 1.5 kJ, then it comes off |
| Gate post, 120 mm box, 1.5 mm | 8.1 kN·m, less once the thin wall buckles | up to 13 kJ | about 19 kJ, then it comes off |
| Lamp column, 140 mm, 4 mm (size assumed) | 18.5 kN·m | 29 kJ | not in the playground |

## Main table: strikers against targets

"Keeps" is the striker's speed just after. Sorted by how wrong the code is.

| # | Pair | Low (about 15 km/h) | Middle (about 40) | High (about 70) | Now | Smallest rule |
|---|---|---|---|---|---|---|
| 1 | **Any vehicle, its own front** | Bumper and lamps marked, little else [U] | About 20 cm of bumper crush, 28 cm at the bonnet: a 794 kg car at 37 km/h into a gate post that broke away [R1] | 30 cm at 95 km/h into the same gate [R1]; 38 cm left in a 2019 Versa after a rigid barrier at 56 km/h [S1] | **Never marked.** `RAMS` have `TOUGH` 1e9, so `heat()` sets their "gives" to infinity. The car's share of the work is taken off the shell's dent but shown nowhere | Give a vehicle its own hollow, at the front, side or rear struck, by the shell's rule: depth from its share of the energy |
| 2 | **Vehicle into vehicle** | Low-speed bounce, scuffed bumpers | Both crush, then move as one | Deep crush on both, almost no bounce. Bounce falls strongly as closing speed rises [S2] | Two rigid boxes, 0.15 bounce at every speed, stopped in one step, no dent on either | Both cave (row 1); bounce falls with closing speed to near 0. See the vehicle table |
| 3 | **Saloon into a person** | Knocked ahead or down, about 1 m [=] | Legs taken by the bumper, body onto the bonnet, thrown ahead: 7.5 to 8.6 m of slide [=], plus flight | Onto the windscreen or over the roof; 23 to 26 m of slide [=], plus flight. Car keeps about 95% [=] | One stiff upright drum pushed off a flat box: always shoved ahead, never on the bonnet | Low front (its top below the hip): turn the body about the front edge, onto the bonnet, then slide off. In the game: the ragdoll plus a sloped car front |
| 4 | **Vehicle into a reinforced bollard** | Car: bumper pushed in. Bollard: hairline crack, may tilt [U] | Car stopped or nearly; bollard cracked at its foot, leaning on its bars [U] | Snapped at the foot, still tied by its bars; tipper goes over it [U] | Goes to **loose lumps** from about 20 km/h (saloon) and about 14 (trotro); its own description says it seldom goes | Crack, then lean at the foot by energy; the bars keep it on. Pieces only from a tipper |
| 5 | **Vehicle into the fence** | Mesh bellies, posts lean [U] | Mesh wraps the nose, ties let go post by post, struck post lies over | In a test at 92 km/h the middle post bent over, the car ran over it, and the net left the other posts and held the car's nose [R2]. **The mesh was used again for the next test** [R2] | Mesh **tears into 3 shards**: saloon at 40, trotro at 15. Posts come off whole and fly | Mesh does not break: it comes off its ties and drapes on the striker. Posts fold at the foot (`HOLD_ROOT`). Tear only from a tipper or a cut |
| 6 | **Vehicle into the closed gate** | Leaf dents, latch strains or lets go [U] | Latch lets go, leaves swing in on their hinges, dented; struck post leans [U] | Hinges tear, leaf carried on the nose. In a test on a light gate, hinges held at 37 km/h; the 19 mm hinge bolts **tore out at 95** [R1] | Leaf comes off as a loose plate from about 25 km/h (saloon); no latch, no swing. Post comes out whole | A latch (weak) and a hinge (strong) per leaf: latch goes first, leaf swings; hinge last. Post folds at the foot |
| 7 | **Vehicle over the manhole cover** | Drives over; it rocks | Same | Same; may jump its seat if loose [U] | Loose disc standing 4 cm proud; **cast iron breaks at 40 km/h** if a vehicle strikes its edge | Flush in a frame. A wheel over it never breaks it: a clank, and it lifts only if marked loose |
| 8 | **Trotro or tipper into a person** | Pushed ahead, down | Thrown ahead at close to the vehicle's speed: a flat front pushes, it does not scoop [S3]. Same slide as row 3 | Same, further. Tipper keeps all its speed | About right in direction | Keep; make sure a person who goes down can pass under a tipper's front or be pushed by it |
| 9 | **Okada into a car or a wall** | Fork pushed back a little; topples | Front wheel and fork driven back, bike stops or drops; rider goes on over | Wheelbase shorter by up to 0.45 m in the tests one study covered [S4]; rider thrown over | One 210 kg box: no fork, rider cannot leave, turning damped so it does not fall over | Two bodies: rider 75 kg let go at about 20 km/h of speed lost [U]; the bike's front wheel moves back by energy; then it falls on its side |
| 10 | **Vehicle into an okada** | Bike knocked over, rider falls | Bike shoved or thrown ahead and down, sliding on its side; rider onto the bonnet of a car, ahead of a trotro [U] | Same, further; saloon keeps about 86% [=] | One rigid box pushed ahead, upright | As row 9: two bodies, bike falls |
| 11 | **Vehicle into the road sign** | Post bends partly, car stops or rides up [U] | Folds at the foot, car passes over; plate stays on | Post whips back: plate can strike windscreen or roof. In one US test at high speed the roof went in 180 mm [S5] | Folds at the foot (right), but on a **ball joint**: it can swivel. A person running at 25 km/h folds it. The plate flies off at 260 J | Lean by angle = energy ÷ plastic moment, one way, and stay there. Plate stays bolted |
| 12 | **Vehicle into a steel lamp pole** | Car crushed at the bumper, stopped; pole dented at bumper height | Car stopped with a deep narrow dent; pole leans or folds near its foot [U] | Folds over or shears at its plate; may fall on the car [U]. US slip-base poles, built to break away, took 18 to 34 kJ (04-real-materials.md) | Not in the playground | Lean by angle at the foot; column falls whole, never in pieces |
| 13 | **Vehicle into a concrete pole** | Car stopped, pole chipped | Car stopped, deep narrow dent; pole cracked at the foot, may hang on its bars and wires [U] | Three reinforced spun poles hit in Ontario, one at about 69 km/h: **all three broke and fell on the car** [S6] | Not in the playground. Game: leans from 30 kJ, falls from 170 kJ; a saloon at 69 km/h brings 239, so it falls: fits | Keep the energies. It cracks and drops at the break; it does not lean smoothly as steel does |
| 14 | **Vehicle into the container shop** | Shell in about 9 cm; box shoved 0.3 m [=] | In about 0.3 m by the code's sum; together at 16 km/h, box slides about 2 m [=] | About 0.7 m; box slides about 7 m [=]. Tipper keeps about 92% and carries it | Now a welded shell, caves and is shoved whole: **right in kind**. The car stays perfect (row 1). No measured dent was found to check the depth | Row 1, then tune by eye. Doors stay on their hinges and swing |
| 15 | **Vehicle into the metal booth** | Shoved, panel in, may tip | Folds round the nose, carried or thrown ahead; car keeps about 95% [=] | Same, 40 m or so of slide if it is thrown clear [=] | Whole and thrown: right in kind. By its own sum a saloon at 40 goes in only about 16 cm, though its description says it folds up | Let thin sheet (under 1 mm) fold two to three times deeper [U]; let it tip and roll |
| 16 | **Vehicle into the guard rail** (25° graze) | At 50 km/h a 2.27 t pickup pushes it out 0.42 m, turned back smoothly [R3] | At 70: 0.63 m [R3] | At 100: 1.0 m, posts pushed over, pickup turned back [R3]. What stays bent at 50 and 70 is small [R3] | Not in the playground. Game: bends from 6 kJ, 1 m per 100 kJ, at most 0.9 m, all of it kept | Push-out is about right. Keep less for good below about 80 kJ (a third to a half [U]) and lean the posts with it |
| 17 | **Vehicle into the median rail** | As 16 | As 16, less movement: rail on both sides of the post [U] | Same | Not in the playground | As 16 with half the movement [U] |
| 18 | **Vehicle into the oil drum** | Rolls or slides off, small dent | Thrown ahead, one side flattened, keeps rolling | Same, further. Crushed flat only if pinned: about 18 kJ for one drum in crash-cushion work [S7] | Thrown with a 5 cm dent at 40, 10 cm at 70: about right. Pinned against a wall, dent stops at 13 cm | Let a drum caught between two things go to 80% flat |
| 19 | **Vehicle into a cow** (about 300 kg [U]) | Knocked down, pushed | Legs taken, body falls on the bonnet | Moose stand-in, 65 to 78 km/h: legs go, body crosses the bonnet into the screen and roof edge, car loses 13 to 26 km/h [S8] | No cow. Only a goat, as a 30 kg box | Tall animal: body above the bonnet, thin legs that do not carry the push; same turning as row 3 |
| 20 | **Vehicle into a goat** | Pushed over, runs off or rolls | Thrown ahead, low; car keeps 98% [=]; bumper cracked [U] | Thrown further, or goes under [U] | Box shoved ahead: about right | Low animal: ahead or under, never on the bonnet |
| 21 | **Vehicle into the gas cylinder** | Skids, rolls | Shot ahead, rolling; bumper dented, shallow dent in the cylinder [U] | Same. A tipper's wheel may flatten the collar and bend the valve [U] | About right; car unmarked | Collar bends, never flies off. Dent the car |
| 22 | **Vehicle into a tyre** | Pushed, rolls away | Bounces ahead, rolls a long way | Same; low cars can ride up on it [U] | About right | Keep |
| 23 | **Vehicle into or over a roofing sheet** | Driven over, creased at the wheels | Edge-on: folds round the bumper, or flies [U] | Same | Rigid plate with one round dent | A sheet struck on its edge or driven over takes a straight crease, not a bowl |
| 24 | **Person on foot into fence, gate, sign, booth** | Bounces off, all ring | Mesh bellies and throws them back; gate rattles; booth rocks | Same; person falls | At 25 km/h a person **pulls a fence post out** and folds a sign post: the soft side's own share is counted against what holds the post | Test the hold with the energy that reaches the post, not the larger share |
| 25 | **Sledgehammer** on sheet, post, bollard, cover | Ring, small mark | Dent in sheet; chip off concrete; cover rings | Deep dent, sheet may split at an edge; chips [U] | Sheet right. Sign plate **knocked off** at 45 km/h. Bollard and cover show nothing | Plate dents. Concrete chips where struck |
| 26 | **Half block thrown** at sheet, plate, car | Thud, scuff | Dent 1 to 3 cm in sheet; block chips [U] | Block breaks; dent | Sheet right. Knocks the sign plate off at 30 km/h; car unmarked | Plate dents, car dents |
| 27 | **Stone thrown** at the same | Tick, paint chip | Dent of a few mm; bounces off | Dent under 1 cm; glass goes (another report) | Right on sheet; car unmarked | Dent the car |

## Vehicle into vehicle

Speeds just after, taken from the weights with no bounce [=]. Shapes of the damage are [U] unless marked.

| Pair | 15 km/h | 40 km/h | 70 km/h | Who comes off worse |
|---|---|---|---|---|
| Saloon into the back of a standing saloon | both 7.5 | both 20 | both 35 | Boot and front fold about alike |
| Trotro into a standing saloon | 10 | 27 | 47 | The saloon |
| Tipper into a standing saloon | 14 | 38 | 66 | The saloon, pushed along; the tipper hardly marked |
| Saloon into a standing tipper | 0.8 | 2.2 | 3.9 | The saloon stops dead, may go under the tail |
| Okada into a standing saloon | 2 | 6 | 10 | The okada; the car takes a door or wing dent |
| Head-on, saloon and saloon, each at the speed | both stop | both stop | both stop | Alike |
| Head-on, saloon and trotro | saloon thrown back at 5 | 13 | 23 | The saloon: change of 53 km/h at 40 |
| Head-on, saloon and tipper | thrown back at 13 | 36 | 62 | The saloon: change of 76 km/h at 40 |

**From the side**: the struck car's doors are softer than the striker's front, so the hollow is in the door, and the struck car is
pushed sideways on its tyres and turned if hit off its middle [U]. One study measured what car sides take from 31 motorcycles run
into standing cars at a right angle [S4]; the numbers are in the paper.

**From behind at low speed**: bounce is highest here and drops fast as closing speed rises [S2].

**Now**: momentum is right; the crushing, the time it takes and the damage are missing. A caved nose is also what makes the stop
last a tenth of a second instead of one step.

**Rule**: use `shell.rs`'s crush for both sides at once, each with its own strength (front strong, side weak, back between), and
stop when the two move alike.

## Short notes by target

**Steel gate.** Made [U]: 1.2 to 1.5 mm sheet on a square-tube frame, two or three welded pin hinges a leaf, a drop bolt and a
padlocked latch, posts in concrete or in the wall's pillars. Measured [R1]: a 68 kg road-closure gate struck end-on at its hinge
post by a 794 kg car. At 37 km/h the car lost 3.6 m/s (kept 65%), gate and post stayed joined and ended 15 m on. At 95.5 km/h it
lost 3.7 m/s (kept 86%), hinge bolts tore, gate ended 40 m on. That gate stood on couplings made to break, so a post in concrete
will cost the car much more. In both, what broke off was pushed along on the nose until its free end dug in. *Code detail:* the
post's 38 kJ is cut to about 19 by `HOLD_J.min(b)` in `heat()`.

**Chain-link fence.** Measured [R2]: a 1996 kg saloon into a net hung across a ditch, its ends on brakes that pay out steel tape.
At 92 km/h it stopped in 18 m, at 97 km/h and 30° in 21 m, and the report calls the car undamaged. In the first test a tape jammed, the
net broke free, and the car went on, 101 down to 89 km/h. The brakes kept the pull on the mesh low, so a fence on rigid posts will
load the mesh harder; even so, ties and posts are the weak part.

**Road sign.** Posts that yield at the foot are an accepted US type, but the same family failed tests on windscreen and roof
damage [S5]. So the return whip of the post is the thing to show.

**Bollard.** The US low-speed test runs a 2.27 t test vehicle at 16 to 48 km/h [S9]; no result for a plain concrete post was found.

**Guard rail.** The figures are computer runs matched to one full-scale test, on 787 mm high American rail with steel posts in strong
soil [R3]. The rail moves more midway between posts than at one. Accra's rails, posts and soil were not found.

**Drum.** Peak push to crush a 55-gallon drum with its ends whole: about 89 kN; with holes cut in the ends, about 36 kN [S7]. The
ends (chimes) are the stiff part, so a drum dents in its middle first.

**Person.** Slide after landing: dummies slowed at 7.2 to 8.2 m/s² [R4]. The distances in row 3 are v² ÷ (2 × that), taking the
body to leave at the car's speed; a body taken onto the bonnet leaves slower, so treat them as an upper guide for the slide alone.
The code's own grip pair (flesh on asphalt) gives about 6.7 m/s²: close.

**Drops (footnote).** Nothing usable was found for a cylinder, drum or container. A 200 kg weight dropped 2 m brings 3.9 kJ [=]:
less than an okada at 25 km/h.

## Sources

| Mark | Source |
|---|---|
| R1 | MwRSF, road closure gate tests SDG-1 and SDG-2, 1994: [TRP-03-44-94](https://mwrsf.unl.edu/researchhub/files/Report128/TRP-03-44-94.pdf) |
| R2 | Texas Transportation Institute, chain-link vehicle arresting system, tests 2146-D1 to D3: [146-10](https://library.ctr.utexas.edu/hostedPDFs/tti/146-10.pdf) |
| R3 | MwRSF, guardrail movement at lower speeds, 2015 (simulation): [TRP-03-314-15](https://mwrsf.unl.edu/researchhub/files/Report307/TRP-03-314-15.pdf) |
| R4 | Saulić, Papić, Ovcin, 2020, quoting earlier dummy tests: [Promet 32(3)](https://hrcak.srce.hr/file/349227) |
| S1 | One 2019 Nissan Versa barrier report in NHTSA's crash database, 379 mm; which file was not pinned down: [NHTSA](https://www.nhtsa.gov/ratings/resources-related-nhtsas-new-car-assessment-program) |
| S2 | Front-to-rear bounce against closing speed: [SAE 2001-01-0891](https://saemobilus.sae.org/content/2001-01-0891), [SAE 2023-01-0624](https://saemobilus.sae.org/papers/coefficient-restitution-collision-pulse-duration-low-speed-vehicle-barrier-impacts-2023-01-0624); the summary did not say which of its results holds the statement |
| S3 | Throw model covering forward projection: [Han and Brach, SAE 2001-01-0898](https://doi.org/10.4271/2001-01-0898). That a flat front pushes ahead is the usual account; not read there |
| S4 | 43 barrier tests and 31 into car sides, motorcycles and scooters, 2009: [Sage](https://journals.sagepub.com/doi/abs/10.1243/09544070JAUTO1069) |
| S5 | FHWA letters on small sign supports: [SS-36](https://highways.dot.gov/safety/rwd/reduce-crash-severity/hardware-eligibility-letters/safety-eligibility-letter-ss-36), [SS-76](https://highways.dot.gov/safety/rwd/reduce-crash-severity/hardware-eligibility-letters/safety-eligibility-letter-ss-76), [SS-170](https://highways.dot.gov/safety/rwd/reduce-crash-severity/hardware-eligibility-letters/safety-eligibility-letter-ss-170); which one holds the 180 mm was not pinned down |
| S6 | Ontario tests of 1967 and 1968, from a search summary that did not name its page; likely one of [TRP-03-05-79](https://mwrsf.unl.edu/researchhub/files/Report210/TRP-03-05-79.pdf) or [NJ State Library](https://dspace.njstatelib.org/bitstreams/f47c357b-a2a2-46fe-a955-eed9b1a612a5/download) |
| S7 | Steel-drum crash cushions: [TTI 146-6](https://library.ctr.utexas.edu/hostedPDFs/tti/146-6.pdf), [TTI 262-2](https://library.ctr.utexas.edu/hostedPDFs/tti/262-2.pdf), [TTI 296-1F](https://library.ctr.utexas.edu/hostedPDFs/tti/296-1F.pdf); which holds which figure was not pinned down |
| S8 | Moose dummy tests: [TRID 211029](https://trid.trb.org/View/211029), [Volvo, 2015](https://developer.volvocars.com/assets/eva/2010-2019/LargeAnimalCrashestheSignificanceandChallengesJakobssonLLindmanMCarlssonHAxelsonAKlingA2015Lyon.pdf), [film described](https://www.popsci.com/technology/moose-crash-test-dummy-volvo/) |
| S9 | [ASTM F3016](https://store.astm.org/f3016_f3016m-19.html) |
