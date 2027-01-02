# How things fail when struck: built things and household things

Research, 27 Dec 2026. By impact pair: what hits what, and what happens to both. Metal and street furniture, vehicles, people
and sounds are in other reports. No code was changed.

## How far to trust this

Every claim carries a mark.

- **[R]** the page or its abstract was opened and read.
- **[S]** seen only in a search engine's summary of the linked page. Check before leaning on it.
- **[D]** worked out here from weights and speeds. Not a source.
- **[C]** read in, or worked out from, the code of 27 Dec 2026.
- **unverified** no source found. It is what I expect, to be tuned by eye.

**What was not found:** any test of a car driven into a sandcrete wall, a plywood kiosk or a polytank; any energy for knocking down
a sandcrete wall; any test of these objects from Accra. The two fullest texts on car-like blows to masonry were too large to open.
So most "what is left standing" cells are unverified. The breaking energies for the bottle and the masonry test programme are the
firmest things here.

The code was being edited by another session while this was read. Its own tests were run once: 13 passed, 2 failed
(`weights_are_real`, on the container shop at 1733 kg, and `welded_things_cave_in_whole`).

## Energies

½mv², in kJ, against something fixed [D].

| Striker | about 15 km/h | 40 km/h | 70 km/h |
|---|---|---|---|
| Okada and rider, 210 kg | 1.8 | 13 | 40 |
| Saloon, 1300 kg | 11 | 80 | 246 |
| Trotro, 2600 kg | 23 | 160 | 491 |
| Loaded tipper, 22 t | 191 | 1358 | 4159 |

By hand or on foot: person 75 kg at 18 km/h, 940 J; goat 30 kg at 20 km/h, 460 J; stone 0.6 kg at 45 km/h, 47 J; half block 18 kg at
18 km/h, 225 J; sledgehammer 6 kg at 45 km/h, 470 J; football 0.43 kg at 70 km/h, 81 J; 200 kg let fall 2 m, 3900 J.

## The faults behind most of the wrong pairs

1. **The striker is never hurt.** Every striker but the stone and the half block has `TOUGH` 1e9 (`mod.rs`, `def`), so a car
   leaves a wall at 70 km/h without a mark [C]. Real car fronts start to stay bent at about 5 to 11 km/h into a rigid barrier, and
   crush then grows in a straight line with speed [S] ([J.S. Held](https://jsheld.com/uploads/Vehicle-Frontal-Crush-Stiffness-Coefficients-Trends.pdf)).
   A straight line between speed and crush is also what crash reconstruction uses [R]
   ([WinSmash study](https://pmc.ncbi.nlm.nih.gov/articles/PMC3217484)).
2. **What a part stands grows with its whole volume** (`Matter::limits`). That suits a car's broad push. It is wrong for a stone, a
   hammer or a block's corner, which load one spot: a big pane or panel becomes almost proof against them [C].
3. **Whatever breaks is replaced whole by 3 to 20 loose pieces** (`smash`). Nothing stays in the frame, on the nails or in one
   sheet, and there is no hole with a wall round it [C].
4. **A burst hollow thing is cut into at least eight staves and a foot** (`cut_shell`), or into the walls of a box (`cut_box`).
   Tough plastic does not do that [C].
5. **Joined parts let go one by one as whole panels** (`hold`, `detach`). Nothing leans, hinges, racks or drags its neighbour [C].
6. **Water leaves only by `smash`.** A full tank knocked off its stand keeps its 480 litres [C].

## Main table

"Keeps" is the striker's speed after. For walls it is [D]: momentum shared with the masonry it moves, from a car-shaped piece
(610 to 1300 kg) up to 3 m of wall (1620 kg), with nothing taken off for the breaking, so it is the most it could keep.

### Vehicles

| Pair | Low, about 15 km/h | Middle, 40 | High, 70 | The striker after | Now [C] | Smallest rule |
|---|---|---|---|---|---|---|
| **Saloon, block wall** (1.8 m high, 150 mm, not reinforced) | cracks along the joints in steps and along the foot; leans or falls over away from the car as one to three slabs (unverified) | the middle is punched out; what is over it drops; stepped cracks run out both sides | a hole a little wider than the car, the top down on the bonnet, ends standing | low: bumper and lamps. Middle: front crushed, blocks on the bonnet. High: front crushed, screen cracked (unverified). Keeps 45 to 68 % | low: round crack marks. From 30 up: two whole 1.2 × 0.9 m panels turn to lumps and the ones over them drop whole; 2 of 6 left. Car clean | break by blocks in a radius of the bumper; the rest cracks on the joint grid; the row over the hole falls; cracked at the foot, the wall tips as a slab |
| **Trotro, block wall** | as the saloon at 25 (unverified) | hole the full height, as the van is taller than the wall | the same, blocks thrown on | flat front pushed in, screen cracked (unverified). Keeps 62 to 70 % | as the saloon; no mark | the same, the hole as tall as the striker |
| **Tipper, block wall** | walks through; the whole panel goes down | the same, faster | the same | bumper scraped. Keeps 93 % or more | goes through; right in kind | the same; hardly slowed |
| **Okada, block wall** | bike stops, fork bent, wall marked | wall cracked, maybe a few blocks out; the bike folds and the rider goes over the bars into or over it | small hole at wheel and engine height; bike wrecked | all unverified. Keeps 11 to 25 % at most [D] | 40: cracks. 70: breaks a whole panel and rides on through with the rider as one lump | past about 25 km/h into something fixed, rider and bike part; the bike takes the damage |
| **Saloon, wooden kiosk** | posts lean, nails draw at the foot, the box racks and is pushed, still one thing | struck posts snap at bumper height; walls stay nailed to the pieces of post; roof comes down on the car as one | driven through; splintered posts and big torn sheets carried on the front | lamps, bonnet, screen from the roof (unverified). Keeps nearly all: the kiosk is light | at 50, 0 of 11 parts stand and only 2 broke: a shower of clean whole panels | nailed groups: a panel stays on any post it has left; the frame racks first; posts snap where struck |
| **Trotro or tipper, wooden kiosk** | pushed over and along | flattened and carried | flattened under it | scratches to the trotro, nothing to the tipper (unverified) | as the saloon | the same |
| **Any car, window in its wall** | glass falls, frame bent in, wall under cracked | frame torn out with pieces of glass in it, wall under gone | the same, thrown into the room | as for the block wall | the sill, jambs and head are fixed for good and never break: a car can break the wall under and then stop dead on an aluminium sill left hanging | the frame is held by the wall: gone when half its wall is gone, bent past a car's blow |
| **Any car, toughened shop front** | the pane struck goes all at once to small dice | both panes and the rail | the same, posts bent | scratches; dice all over the bonnet. Keeps nearly all [D] | breaks, but into at most 20 long shards of a 2.8 m² pane | dice and clumps, never shards |
| **Saloon, full polytank on its stand** | legs bend, the tank slides or tips off; lid off, water out of the top | dents deep where struck, springs most of the way back or splits down one line; hundreds of litres go over the car | splits and is thrown off; the shell stays one piece | a full tank is over 500 kg, so a real blow to the front, and it lands on the bonnet (unverified). Keeps about 72 % at most [D] | at 40 tank and lid come off whole, nothing breaks, no water is lost | tipped past 45°: lid off and it empties. Past the split energy: one tear, one shell, it empties |
| **Saloon or trotro, kerbstone** | tyre climbs it; tyre scuffed | tyre burst or rim bent; kerb chipped at the edge or pushed back | the same, the car thrown up | unverified | lies loose with no bed, so it is shoved; may break in lumps at 70; the wheel is unhurt | bed it (hold until), chip the top edge, puncture the tyre |
| **Saloon, boulder, 170 kg** | shoved a little, bumper broken | rolls off; a deep local dent in the front | the same, may go under the car | the car takes all the harm (unverified). Keeps about 88 % [D] | boulder shoved, right; car clean | mark the car |
| **Car, plastic chair** | tips and slides | flies off, one leg creased or cracked | broken at a leg or the back, two or three pieces | nothing | seat goes to pieces at 40, each leg and arm a loose stick | one moulding: at most one or two breaks, at a leg's root |
| **Car, odum table** | pushed, falls over | legs snap or pull out on the side struck, top whole | top splits along a board | scratch, lamp (unverified) | legs come off clean and whole; right in kind | the leg breaks near the top or hangs over; top stays whole up to about 40 |
| **Car, jerrycan of oil, 23 kg** | shoved; run over by a wheel it squashes, the cap goes, oil out | side or corner splits, oil sprayed, can still one piece | the same | oil on the tyres: slides | goes into flat shards of its six walls | one tear, one can, spill from the split |
| **Wheel over sack of rice** | flattens, a seam goes, rice in a fan | the same | the same | nothing | never tears: soft things cannot break in `goes` | past `BREAKS`: seam opens, spill rice, the sack stays, flatter |
| **Wheel over carton, PET bottle, yam, tomatoes** | flat; flat with the cap off; mashed; splat | the same | the same | nothing | carton dents to at most 45 %; the PET bottle is cut in staves; a tomato in up to five solid lumps | flattened under a wheel to a tenth of its height; tomatoes a stain and skin |
| **Car, tarpaulin pole** | pole leans, that corner drops | snaps or pulls out, the sheet drags over the car | the same | the sheet over the screen | right in kind: pole loose, corner let go | none needed first |
| **Car, plank, bamboo, mattress** | run over; mattress shoved and springs back | plank snaps if propped, else jumps up; bamboo splits lengthwise and stays joined | the same | nothing | plank and bamboo break apart when they break; mattress right | splits stay joined at one end |

### By hand, on foot, thrown

| Pair | Gentle | Hard | Harder or again | The striker after | Now [C] | Smallest rule |
|---|---|---|---|---|---|---|
| **Sledgehammer, block wall** | render bruised, a flake off | a pit in the block, render off a hand's width round it, a crack to the joints | after some blows that block goes in and leaves a block-shaped hole; the next go easier | bounces a little | **nothing at all**, ever: 350 J against the 6500 J that first marks a panel, and it does not add up | hard, small strikers are judged on the one block (300 J to break, as the loose block has), and blows add up there |
| **Half block, block wall** | scuff | chips the render; the half block loses corners or cracks | as before | breaks before the wall does | block cracks, right; no mark on the wall | same rule, a chip mark |
| **Stone, block wall** | tick, a pale mark | small chip in the render | as before | bounces | no mark; the kind's own text promises one | a chip mark from any hard striker over about 10 J |
| **Person or goat, block wall** | nothing | nothing | nothing | stops, hurt | right | none |
| **Football, block wall** | bounces | bounces | bounces, a ball print | keeps about two thirds (unverified) | right | none |
| **Stone, window, 4 mm** | bounces, or a cracked star | hole near the size of the stone with straight cracks out to the frame, some long blades fall | much of the pane drops, points stay in the frame | goes through, slower | the whole pane becomes free pieces, the frame left clean | keep the pieces that touch the frame, drop those near the hole |
| **Half block, hammer or person, window** | cracks across | most of the glass out, points left all round | as before | a person is cut badly; block and hammer go through | breaks clean | the same |
| **Football, window** | bounces | cracks or goes; a coin toss | goes | drops or carries on, slow | cracks at 70, never goes | allow a break from about 60 to 80 km/h (unverified) |
| **Sledgehammer, toughened shop front** | may bounce, flat of the hammer | whole pane to dice at once | | goes through | **stands without a mark**: 270 J against 835 | hard, small strikers break it at a set energy, whatever the pane's size |
| **Half block, toughened shop front** | bounces if it lands flat | corner first: whole pane to dice | | falls just inside | stands, 71 J against 835 | the same |
| **Stone, toughened shop front** | bounces | mostly bounces; a sharp one can set it off | dice | bounces | stands; fair | the same, set above a stone |
| **Person, toughened shop front** | bounces off, pane rings | holds | may go: dice, light cuts | bounces | stands; fair | none |
| **Goat, shop front or window** | as a person, lower down | window breaks, shop front holds | | cut, runs off (unverified) | the same; fair | none |
| **Stone or half block, windscreen** | a chip or a star | long cracks, white crushed spot | dished in, still one sheet | bounces | cracks, holds; right | none |
| **Person or 200 kg weight, windscreen** | star | web of cracks in rings and rays, dished in | the weight tears through or pulls the sheet out in one | person stops in the hollow; weight stops or goes in | person: right but flat. Weight: broken into loose lumps | never cut to pieces: dish in, then a hole or out whole |
| **Sledgehammer, plywood wall** | dent | hole the size of the head, torn edges | again beside it | goes through and sticks | one blow knocks the whole panel off its posts | hard, small strikers make a hole and never use `HOLD_J` |
| **Person, wooden kiosk** | thump | panel bows and comes back, a nail or two draws | shoulder charges in time | bounces | at 18 km/h two parts come off whole | raise the hold for soft strikers about four times, let blows add up |
| **Goat, half block, football, kiosk** | thump | thump, a dent from the block | | bounces | stand; right | none |
| **Football, beer bottle** | knocked over | sent flying whole | | goes on | breaks (6.5 J against 1 J) | bottle's wall 30 to 40 J against blunt things |
| **Stone, beer bottle** | knocked over | breaks: neck whole, base whole, the wall in curved bits | | goes on | breaks into staves and three parts; fair in kind | keep neck and base as single pieces |
| **Hammer, bottle, pot, tile** | | shatters; tile to wedges out from the blow | | goes through | right in kind | none first |
| **Football or person, plastic chair** | tips | skids off whole, legs bow and return | a person falling on it: legs splay, one cracks at the root | nothing | a hard football cracks the seat | bend first; crack only at roots |
| **Person or goat, table** | pushed | tips, a joint loosens | | bruised | holds; right | none |
| **Hammer, table** | dent | dent, a split along the grain | leg off | bounces | leg comes off whole | the same as plywood, for the top |
| **Hammer, loose block, brick** | chip | two to four lumps and grit | again | bounces | block cracks, second blow breaks; right | none |
| **Hammer, kerb, stone, boulder** | spark, white mark | a flake off an edge; a small stone splits | boulder never | bounces hard | kerb and boulder nothing; fair | a chip mark |
| **Hammer, polytank or jerrycan** | booms, springs back | dents, springs back; the can may split at a corner | a split once nicked | bounces far | near right until it breaks | one tear, as above |
| **Hammer, coconut** | thud | husk dented; without the husk, two or three pieces and water | | goes on | up to five solid lumps, no water | a hollow shell in two or three, spill a cup |
| **Hammer, yam; person on tomatoes or carton** | bruise | yam snaps across; tomatoes splat; carton caves | | nothing | lumps | yam in two or three across; stain for tomatoes |
| **Person on a plank or bamboo laid across a gap** | bows | plank cracks underneath at the middle, stays joined by splinters | snaps in two | falls | breaks only by its volume, 1350 J, propped or not | if held at both ends and struck between, a fifth of that, broken at the middle |
| **200 kg weight on table, chair, polytank, kiosk roof** | | table top splits, legs splay; chair flat with legs out; tank dishes in, may split; roof sheet folds round it | | stops or bounces little | parts come away whole | by the rules above |
| **Anything on mattress, rice** | sinks in | mattress returns, rice keeps the hollow | | stops dead on rice | right on High and Ultra | none |

## The built things: evidence

### Block wall, single block, brick

- **Made:** Blocks of 125 or 150 mm, close to solid, weak and uneven: 0.43 MPa on average from factories in Kano
  (sources in [04-real-materials.md](04-real-materials.md)). Laid in mortar without steel and rendered.
- **Tests that match a car.** 21 full-size free-standing walls of brick and block, not reinforced, were struck in a laboratory with a
  peak force and length of blow like a car's; walls struck near an end stood much less [S]
  ([Gilbert, Hobbs and Molyneaux 2002, abstract](https://manuscript.isc.ac/Inventory/10/1250190.htm)).
- **Punching is real.** Computer models checked against full-size walls under car-like blows show the wall punched through behind the
  blow where the mortar is weak. How far a wall goes depends sharply on the push, the grip at its foot and the strength of its joints
  [R] ([Burnett 2004, abstract](https://etheses.whiterose.ac.uk/id/eprint/21783/)). Weak mortar is Accra's case, so punching should be
  the common end at speed.
- **It takes several blows, and weight on top helps.** Full-size double brick walls held between slabs were struck again and again by
  a pendulum until a hole opened in the middle, the count being compared for different loads on top [R]
  ([test data](https://zenodo.org/records/6838483)). This is the case for blows that add up in one place.
- **Fast is cleaner than slow.** A computer study found damage away from the blow worse at low speed, and at 100 km/h the vehicle going
  through [S] ([Asad and others 2021](https://vufind-test.katalog.k.utb.cz/SummonRecord/FETCH-LOGICAL-c343t-ab7e9dfb6a6d64070f754fc6bce53b46c7718180f7c85aad2bbe285efb5a0b8d3)).
  In the game: slow means many cracks and a fallen slab, fast means a hole and ends standing.
- **A free wall hardly resists tipping.** Once cracked at its foot, a 1.8 m by 150 mm wall needs its middle lifted 3 mm to go over, about
  17 J for each metre of length [D]. What saves it is its weight and how short the push is. "40 kJ to come loose" has no basis in
  this; the slow case should tip it.
- **Now:** `left/middle/right, low` mark at 6.5 kJ, break at 17 kJ, come loose at 40 kJ; `high` 5.2, 13.6 and 30 [C]. The panel
  edges, not the blow, decide the hole.
- **Brick and single block:** no impact source found. The block breaks at about 320 J now, near one good hammer blow, which seems fair.

### Kerb, tile, stone, boulder

No impact source found for these as objects. Kerbs are set in a bed, which the playground's is not (unverified for Accra). A tile laid
in mortar and struck cracks in place rather than flying up (unverified).

### Framed window

- **Slow blows give straight cracks out from the point; rings appear as well when the pane is held on all sides** [S], from a search
  summary of a glass-examination standard; the page it came from was not pinned down. Related text:
  [NIST](https://www.nist.gov/document/glassfracturespdf), [NIJ](https://www.ojp.gov/pdffiles1/nij/grants/241445.pdf).
- **More speed, more rays:** the number goes as the square root of speed, from 100 panes; 22 m/s made four in 1 mm acrylic [R]
  ([report of the study](https://phys.org/news/2013-05-struck-glass-projectile.html)). Twice the speed is 1.4 times the rays.
- **Untreated glass leaves long sword-like pieces; toughened glass dices** [S]
  ([Bradt](https://link.springer.com/content/pdf/10.1007/s11668-011-9432-5.pdf)).
- **Energy alone does not say whether it breaks**; size and hardness count too [S]
  ([windborne debris thesis](https://apps.dtic.mil/sti/pdfs/ADA374152.pdf)). This is fault 2 above.
- Not found: hole size against stone size, how much stays in the frame, or a speed for a football.

### Toughened shop front

- A type test for car glass drops a 227 g ball 3.05 m, about 7 J [D], and at most 2 panes of 12 may break [S]
  ([NHTSA](https://www.nhtsa.gov/document/nhtsas-evaluation-glazing-performance-tests)). So 7 J from a small hard ball is a pass mark,
  not a limit. The breaking energy of a 5 mm pane was not found; 835 J is a guess from its volume.
- A 50 kg bag is the usual stand-in for a body, swung at up to 900 J on building panels in general [S]
  ([EOTA TR 001](https://pdfcoffee.com/soft-impact-test-pdf-free.html)). A toughened pane holding a running person is plausible.
- `tempered` takes `SHATTERS` from `glass`, so it is cut with `Cut::Shards` like a window, against the kind's own text [C].

### Windscreen

- Two 3 mm sheets on a 0.76 mm plastic layer is a published build, for a tram [S] ([paper list](https://mdpi.com/1424-8220/23/21/8974)
  was among the results; the exact page was not pinned down).
- In head-shaped striker tests the blow peaks early and drops as the glass cracks [S]
  ([LS-DYNA paper](https://lsdyna.ansys.com/wp-content/uploads/2025/02/B-I-01.pdf)); the cracked area depends on the glass's strength [S]
  ([Chalmers](https://research.chalmers.se/en/publication/177358)). Depth of the hollow and tearing speed: not found.

### Wooden kiosk, planks, bamboo

- **A car does snap wooden posts.** American roadside rules have accepted 89 × 89 mm and 102 × 152 mm posts as safe to drive through [S]
  ([SS-46](https://highways.dot.gov/safety/rwd/reduce-crash-severity/hardware-eligibility-letters/safety-eligibility-letter-ss-46),
  [SS-86](https://highways.dot.gov/safety/rwd/reduce-crash-severity/hardware-eligibility-letters/safety-eligibility-letter-ss-86);
  which letter holds which size was not checked). The kiosk's 80 mm wawa posts are smaller.
- **One pine guard-rail post** took about 4.5 kJ to its peak force and 8.8 kJ to come apart [S]
  ([MwRSF](https://mwrsf.unl.edu/q&a/attachments/f33501f76016b0a8099061918191480f.pdf)). The game's 80 mm wawa post at 2.1 kJ [C] is in
  the right range for its size.
- How nailed plywood lets go under a car: not found. That it stays on pieces of post is unverified.
- **Plank across a gap:** bent at the middle, the whole plank stores about a fifth of what the code asks, some 270 J for this wawa plank
  [D], taking its stiffness as 6.7 GPa (unverified).

## Household things: evidence

### Beer bottle

Struck on the lower side by a falling steel ball, half-litre beer bottles broke at **30 J full and 40 J empty** [S]
([Bolliger and others, Bern](https://boris.unibe.ch/27931)). A later study found no real difference between beer and 0.33 l Coke bottles
[S] ([2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8354923)), and three 1 litre bottles swung at 9.5 m/s onto heads stayed whole [S]
([2023](https://link.springer.com/10.1007/s00414-023-03133-8)). The code breaks the body at about **1 J** [C]: 30 to 40 times too weak
against anything blunt. A corner of stone or concrete needs less, by an amount not found.

### Polytank and jerrycan

- Ordinary (not cross-linked) polyethylene does not stop a crack once it starts; a tank of it failed along several lines with smooth
  faces under pressure [S] ([Poly Processing](https://blog.polyprocessing.com/blog/ese-magazine-rotomolded-polyethylene-tank-tests), a
  maker selling the other kind). So a run-away split is real, and the shell opening out in one piece is unverified.
- Test pieces are struck at 135 and 203 J at −40 °C, passing or failing by how well they were baked [S]
  ([Qenos](https://alkatuff.com.au/wp-content/uploads/rotomould-2022-cracking-failures-qenos.pdf)). At Accra's heat it should be tougher
  (unverified).
- Ontario advises guarding such tanks from vehicles: they stand moderate blows, not heavy ones [S]
  ([Ontario](https://www.ontario.ca/page/poly-tanks-farms-tank-inspection)).
- The code breaks the tank at 9.6 kJ but lets it off its stand at 0.9 [C]. When both are passed, coming loose wins until the blow is
  three times the breaking one. Hence no burst at 40 km/h.

### Plastic chair

Recalls name the way it fails: rear legs that spread or break, some 900,000 chairs [S]
([CPSC 1996](https://www.cpsc.gov/Recalls/1996/cpsc-and-southern-sales-and-marketing-group-announce-recall-of-plastic-lawn-chairs)), and
collapse under rough use or over about 90 kg [S] ([CPSC 1994](https://www.cpsc.gov/Recalls/1994/molded-plastic-maui-chairs-may-collapse)).
No striking energy was found. The code's leg roots at 160 J are a guess; the shape of the failure is what needs changing.

### Coconut

The bare shell fails suddenly, with no bending first [S] ([CORD 1994](https://doaj.org/article/78ee548ec7b74f21bf15f5416d99295d)), and its
structure turns cracks aside so they do not run straight [S] (a Freiburg pendulum study; page not pinned down). Energy to open a whole
mature nut: not found. The playground's, 180 mm across, is the size of one in its husk (unverified), which should dent, not split.

### Table, pot, PET bottle, carton, yam, tomatoes, tarpaulin, mattress, rice

No impact source was found in this round; [04](04-real-materials.md) has the few numbers there are (full PET bottles dropped to failure
at about 4.5 m, tomatoes tested at 0.125 to 0.5 J). Their cells are unverified.

## Footnote: drops

The code's drop tests pass as written. One sits badly with the evidence: a bottle let fall 1.2 m onto concrete carries about 5 J [D],
against 30 to 40 J from the steel ball. Bottles do break on concrete from that height at times, on an edge or a scratch, so make it a
chance, not a certainty (unverified).

## If only five rules are built

1. **Hard and small is judged at the spot.** A striker of high hardness and small face uses a fixed local volume (one block, one hand's
   width of board, a set energy for glass), never the part's whole volume, never `HOLD_J`. Blows add up there.
2. **Holes, not whole panels.** Only the cells within reach of the striker come out. The rest stays where it is held, by its frame,
   its nails or the wall beside it.
3. **Two new ways to go:** `DICES` (toughened: crumbs and clumps) and `SPLITS` (tank, can, PET, sack: one tear, one skin, the fill
   comes out). Laminated never goes to pieces.
4. **Joints lean before they let go:** racking and hinging for kiosk, table and chair; tipping as a slab for a cracked wall.
5. **The striker takes its share:** marks on the car's front from about 10 km/h, growing with speed; rider off the okada.
