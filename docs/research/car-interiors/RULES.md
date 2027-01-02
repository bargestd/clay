# Rules for every vehicle's inside

Kobina, 31 Dec 2026: "I'm making these corrections so that when we start doing for all the vehicles we avoid these mistakes. so document them."

Everything he corrected on the first two (Loom in the Golf, Mate in the trotro), and what was found wrong on the way, as rules for the other eighteen. Read it before
a design is fitted, and go down the list at the end before one is shown to him. A new correction is added here the day he makes it, with its cause and its check.

## 1. What is made, and what is not

| Rule | Why |
|---|---|
| **The work goes into the dash, the steering wheel, the seats, the door cards and the roof.** | "let's focus on the important things" |
| **No loose things**: no bags, spare tyre, rope, bottles, hooks. If a picture shows some, they are painted out of it. | "those bags and tyres are not needed"; Trail: "too man unnecessary ornaments and they need to go" |
| **No knobs or handles modelled on the door cards.** What the picture shows of them stays flat. | "we can ignore the door inner knobs. you didn't draw them well and they look out of place" |
| **Under the bonnet, and the bonnet's back, are two flat sheets with relief**, drawn only while it is open. No blocks, no hoses. | "if they can be flat with PBR and POB that only shows when open that will save us a lot" |
| **Small relief is never triangles.** A badge, a plate's letters, a rib, a stitch, a groove: normal map and parallax first. Triangles are for what shows in the outline. | "pls don't be wasting tris. always opt for normal map and POM" |
| **The body's own faults are put right as the car is loaded** (`mend.rs`, `src/npc/bodies.json`), by the rules in section 9; the packed files stay as they are. | "can we work on the fixes for the faults we put off" |

## 2. The steering wheel

"the top of the steering wheel look awkward" was the Golf's hub: a flat cut-out of the picture with its top edge torn and open.

- **The hub is a closed cushion.** Its outline is traced from the picture as a smooth curve, its face swells to the middle, and its sides are turned down all round to a back.
  Never a flat piece of the picture, never an open edge.
- **The sides carry the picture folded over**, so no strip of another colour runs round the hub.
- **The cloth goes round the edge by its own length**: past the outline it is folded back over itself, never drawn out to a thread. The plate beside the cushion takes the picture
  beside it, not the cushion's.
- **The spokes are a plate of their own**, starting under the cushion. The hub and the spokes are never one sheet with a step in it.
- **Nothing printed crosses a join**: a button or a badge that the picture has on the rim or half on a spoke is healed out of the sheet.
- **The rim is round to the eye at 25 cm**, and carries the leather's worked-out grain, not dots of the picture (section 3).
- Look at it from over it, behind it, the side and the driver's eye, turned as well as straight: `insideclose.mjs --only=rim,hub,hubback,hubside,wheel`.

## 3. Sharp close up

"the textures are really low res and so look pixelated especially for the deshboards"; "at close ups the steerting wheel still looks pixelated".

- **A design has a sheet of 2,048 on High and Ultra, and the dash is as wide as the sheet.** A part gets room by how near the eye comes to it, not by its size: dash, wheel and
  door cards first, boot and floor last.
- **Screens, dials and their numbers are drawn, not cut out of the picture**: a picture of small type is never sharp.
- **The grain of leather, plastic, cloth, felt, rubber and carpet is worked out by the pixel** from the car's own metres (`cabinShader.ts GRAIN`), so it is as fine at 10 cm as at a metre and does not
  repeat. Its slope is calculated: taken from the neighbouring pixels it shows as squares.
- **Every grain fades before it is finer than a pixel**, ribs earliest: the floor's ribs made a moving pattern.

## 4. Nothing stretched

"some areas look stretched. is there a way uou can fix those places?"

- **The picture is laid by the surface's own length**, along it and across it, not by looking at it from the front. Where a surface turns away (the dash's top, a seat's side, a card's
  end) it gets a piece of picture of its own.
- **What no picture shows is drawn for it**: plain cloth or plastic is one colour with its grain. A smear is never left.
- **It is measured, not judged**: `tools/npc/cabinstretch.py` lists every place pulled out of shape, by region. The two that he has seen: at most 0.34 m² in any region, and that on the door
  cards; dash 0.25 or less; seats 0.12 or less. A new one is no worse, and its worst five places are looked at.
- **A step gets a piece of its own.** Where a side goes in over a wheel arch, the shelf it makes is a sheet by itself with the picture folded back on it: drawn as one with the side, it smeared.

## 5. The seats

"the seats need an improvement as well. in terms of shape. they look too low poly even before remeshing"

- **Made in full first, then taken down.** A piece is built closed and at full detail (`examples/seat/form.rs`), goes through his remesher (`tools/npc/seats.mjs`, 2 s), and the low form reads its
  directions and its picture off the full one. "I want our seats to look goo up-close at before we remesh to save on tris further, while keeping shape."
- **Where two pictures meet stays a line**: the border is drawn up into a ridge before the remesher, or the low faces leave it ragged.
- **Rounded where they are seen against something else**: the shoulders, the headrest, the bolsters, the cushion's front edge. Triangles go there and not into the middle of a panel.
- **The picture is drawn in to the seat's real edge.** Past the outline a front view shows the room behind the seat, and that came out as a smear over the shoulders (`design.rs`, `seen`).
- **A rounding is never deeper than the thing is there.** The top corners of a back are thin: rounded as much as its middle they stood up like ears (`kit.rs`, `bow`).
- **Pieces that meet share their points.** Front, top and back of a seat are cut at the same places along their common edge, or specks of light show through it.
- **One cloth, one tone.** Front, side and back come from different pictures, lit differently: the side and the back are brought to the front's (`cabinsheet.py`, `like`).
- **Nothing of a neighbour in a seat's piece**: the next seat's colour, levers, buckles and belts are cleaned out (`only`, `clean`), and no strip of trim shows twice on a back.
- **Seats in a row share the width.** The trotro's last row overlapped: the gap is what the wall leaves, divided by the seats.
- **A bench is closed at its ends** to the car's sides, or the body's black ribs show beside it.

## 6. No holes, and nothing of the body poking in

- **Every side piece stands in front of what the body has there**: wheel arch, ribs, toe board (`kit.rs`, `clear` and `past`: rays from the middle outwards). It is found for each body, never given as a number.
- **The foot well closes to the floor, the front wall and the door sill**, and turns in round the wheel arch.
- **The front wall does not move to hide something**: it buries the pedals. Turn the side piece instead.
- **Rays that measure a body start 2 mm off its middle line**: on the line they slip between its two halves, and the trotro's roof lining came out 27 cm too high.
- **The roof's lining dips under what hangs from the body's skin** (the aerial's foot): most in the middle, little along a car's rails, not at all at its two ends, or it swallows the lamp and the
  visors.
- **A panel measured by rays keeps its lines in the light form.** With two lines instead of five, each took the wheel arch's worst for half the panel's height, and a black slab stood before the
  trotro's dash on Low, on Medium and in other cars on High. Fewer triangles come off what is only shape, never off what is measured.
- Test: `node tools/npc/insideclose.mjs --holes`. The ground is painted red, then green, and the dots that change are counted with the doors shut: none may, from any of the views low in the cabin. (Looking for
  red alone missed it: the picture's tones turn red to orange, and the trotro's seats are red.)

## 7. Light in the cabin

- **The contact shading's reach shrinks close to the camera** (`src/render/lighting/closeReach.ts`). The game's reaches three metres, which is a whole cabin: it went to soot, with smoke on
  smooth dashes. It is on in the playground only, and goes on in the game together with the cabins.
- **Shadow is baked with the doors open and the glass out**, or the door cards go black.
- **Screens and dials light at night, and only those.**
- **Seen at noon, in low sun and at night** before it is called right.

## 8. What it may cost

| | Limit | Golf, Loom | Trotro, Mate |
|---|---|---|---|
| Your own or an opened car, triangles | 12,000 | 7,920, and 70 with the bonnet open, 130 with the boot | 11,575, and 70 with the bonnet open |
| Any other car near, triangles | 2,500 | 1,759, and 56 and 130 | 2,493, and 56 |
| The bus near, triangles | 3,300 | 3,243 (31 Dec 2026, from 4,211: 40 seats and its rails) | |
| Draw calls | 1 more, 1 for an open boot, 1 for an open bonnet | the same | the same |

What the two take, in ms a picture more than the insides packed today (1920 x 1080, M3 Pro, no screen limit, medians, 31 Dec 2026 with the new seats, badges and plates; under about 0.3 is noise). A picture has 16.7 ms at
60 a second, 8.3 at 120:

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Golf, driver's eye | +0.06 | +0.11 | +0.15 | +0.20 |
| Trotro, driver's eye | +0.10 | +0.19 | +1.04 | +1.19 |
| Golf, from outside | +0.11 | +0.09 | +0.09 | +0.08 |
| Trotro, from outside | about +0.1 | +0.13 | +0.31 | +0.35 |

**The trotro from the driver's seat is the dear one**: up to about 1.1 ms on High and Ultra. A new design is no dearer.

- **An inside is drawn by its own program** (`cabinShader.ts`, `cabinOf`). By the vehicles' paint program every pixel of a dash paid for a second reflection, flakes, lamps and tread it does
  not have.
- **The sun's shadow is looked up only where the sun can come in** and on faces turned to it (`insideLights`).
- **One design's sheet at 2,048 is 11.2 MB on the card and about 5.3 MB to fetch.** So twenty are never loaded together: a sheet comes with the car that needs it, and only the car you are in or
  have opened has the large one.
- **A time counts only from a page whose programs build.** What does not build is not drawn and reads as cheap; `insidecost.mjs` refuses to give a number then. `qset` lists are
  written with slashes (`carInside:2048/1/42/1`): with commas the whole inside goes missing and the page looks fast.

## 9. Doors, lids, plates and badges

- **What belongs to a door, a lid or a bumper comes from its triangles alone** (`paneltris.json`, over it his own marks in the editor), whole triangles. Nothing is cut along a drawn outline: that is retired.
  "the cuts with the straight line aren't great"; "maybe decommision the outline since it's bad".
- **A long strip that runs past a door stays the body's; a door's lining is the door's; an inside piece is never a lid's.** Nothing lies across the middle of what opens in two.
- **The door's inner panel follows the foot of the window and the skin's own inner lip**, and laps over it: no gap at the top. Where a body needs it otherwise its path is edited on the page
  ("Door's inner panel") and kept in `src/npc/cabins.json` (`inner`, `inner2`).
- **The dash's ends are closed**, flat, out to the door. No post is made where there is only glass. A trim's picture never runs over its edge.
- **A door's inner panel is measured and held in by its own door, seen from outside** (`fit.rs` `door_side`, `lib.rs` `tuck`). Rays from the middle of the cabin stop at old linings and seats: the Range Rover's
  panels stood 25 to 36 cm in from their doors, with a black flap under them, and the Escalade's and Urus's rear ones 7 to 14 cm. Check: half its corners lie 6 to 8 cm in from the door, and 95 of 100 within 13.
- **Lids have a back and an edge, and their gaps have depth.**
- **The rubber round a door, a lid or a window is one flat strip with its form in the picture** (31 Dec 2026: "they appear line double lines or mesh. make them flat meshes we add depth to with our tricks"): a single band,
  its round back, its lip and its groove drawn by `src/npc/rubber.ts` as a normal and a relief from how far across the strip a pixel is. Never two bands side by side, never a mesh of ridges. Where one pane lies
  behind another only the inner one has it.
- **A side mirror is a kind of part** (31 Dec 2026: "designate parts as side mirrors since I want us to implement them breaking off like in real life later"): its shell, foot, glass and lamp are marked "Side mirror", on every vehicle
  that has any. It swings with its door until the breaking is built.
- **What can be marked can be marked from the page too** (31 Dec 2026: "add the parts and cutting out tools to the playground"): "Parts, doors and cuts" opens the editor's own window, not a second one.
- **A plate is rounded with its frame, lies on one panel, sends light back** (`Quality.retro`), and stands on the middle of the front it is on.
- **A badge is centred by the logo's visual middle on the measured middle of its part**: the grille's or the wheel hub's own middle, not the car's zero (the rubbish truck, fire engine and flatbed are built off
  their zero line). In a slot the gaps over and under it are equal. "make sure the emblem is well centred where ever you put it".
- **Moved by hand, his place wins** (`badgeAt` in `src/npc/bodies.json`, `badge` in `cabins.json`): "Emblem" on the page. A save is tested on the running server, never only on a stand-in for it.

## 10. Fitting a design to another body (31 Dec 2026, from the other twenty-six)

A design is fitted to a body by rays felt out from inside it (`fit.rs`, `kit.rs`), and then pushed in wherever it would stand out of the skin (`lib.rs` `tuck`). What went wrong, each with what stops it now:

- **A window has no hole beside it.** The models have cracks between glass and roof, and nothing at all between a windscreen and the bonnet (17 cm on the Cayenne). A black band is laid behind every window's edge
  where a ray from inside gets out (`mend.rs` `seals`): always along a windscreen's foot and head, never round a lamp or a mirror. It is seen, and holds nothing in.
- **A mend is measured against what stays, not against what is about to go.** The band under the Cayenne's windscreen ended at the old dash, which was then taken out for the new one: a hand's breadth stood open in
  the game while the picture on the page looked right. `seals` leaves the old cabin (parts 10 to 12) out of what it feels for.
- **A band goes on past black trim only where nothing lies under the way on**: at the corners the wing is there, and it stood out over it as a black spike (Urus, Range Rover, Mini).
- **A truck, a van and a police car have no paint part.** Their skin is part 0 or 25, which on a car is trim. Whatever asks "is this skin?" asks for that too (`livery` in `mend.rs`): without it their bands ran out over the
  front of the cab in black, and the pieces of skin the models had marked as cabin were never given back, so the fire engine had teeth of sky along its roof once the old cabin was gone.
- **The windows' own strips are not tucked** (`lib.rs` `make`): corners of one strip went different ways and the Golf's pillar came to pieces.
- **The wall at the foot of the dash stays under the dash** (`kit.rs`, 4 cm below its top and 8 below the belt): it came up through the trotro's tray as a black line.
- **A cab that sits on its engine has the engine's cover** (`kit.rs` `floor`): what stands up through the floor is felt for, and covered high behind and between the seats, low under the cushions.
- **A cab's back wall leans and has ribs**: the inner wall goes in front of the furthest rib (tow truck: `boot` 1.935, set in `insideplan.py`), or it comes out behind as black windows. `insideleaks.py` had it at the top of its list.
- **The skin is looked for from near the skin.** A ray sent out from the middle of the car met an old seat first, and the door post's lining hung across the G63's new seats: it starts beside the door's own skin.
- **What is only just outside is not pushed a long way.** A windscreen's corner lies along the ray to the side, so millimetres of depth became 31 cm and two white boards hung in the police van's windscreen: a pane met
  at a slant does not decide a push to the side.
- **The roof's lining is furthest ahead in the middle.** A lane that finds the post and runs down it is cut back.
- **A box with a picture on one face has that face as a plate of its own.** On the box's bevels the picture runs across the sheet to the plain cell: a stripe along each edge (the roof lamp, on every design; a screen: `round: 0`).
- **A door that shuts along a diagonal is missing triangles, not a line**: `tools/npc/paneltris.py` `WHOLE` gives it everything that lies wholly in its box (the fire engine), `TOOTH` gives back a lone tooth (the Urus).
  His own marks stay over both.
- **The walls of a gap have no gloss** (their own shade number, `mend.rs` `WALL`): a shut line that catches the sky reads as a white thread.
- **An old lining in the body's paint goes with the old inside**: a tunnel down the middle of the floor (Range Rover), a door's own lining a hand's breadth inside its skin (G63), whatever of the body's paint stands inside a doorway behind
  its door.
- **A dash's edge keeps level with its neighbours** (`kit.rs` `dash`): each point along the windscreen's foot is found to the millimetre and may stand no higher than the one beside it by a slope. One ray that slipped through gave the
  Escalade a grey fin and the Ural two spikes.
- **A post between two doors is baked as if one of them were open**: shade no darker than 0.45, or it is a black bar when it is seen.
- **Clear glass takes a soft reflection** (`vehicleLook.ts` `PANE_MAPS_FRAG`): the street's low picture of itself, sharpened and made brighter for dark glass, lay over a bus's seats as smears.
- **A pane is one panel's** (31 Dec 2026): glass that hangs together goes whole to the panel with most of it. The Urus's back window was half the boot lid's and half the body's, with a shut line across it. `paneltris.py --fix`.
- **A big triangle is judged at several points**, not at its middle: a light bar over the middle of a truck's roof made the whole roof "covered", and it stayed unpainted (`mend.rs` `repaint`).
- **A big flat sheet is one colour**: a pickup's bed was a star of wedges in two greys from the source's picture (`mend.rs` `sheets`; never on lettering or a livery: it asks for one colour over most of the sheet).
- **What lies within 3 cm under a pane is inside** (`mend.rs` `repaint`): a visor's hinge, an old mirror's foot. **Along the windscreen's foot, and round the mirror's old housing at its head, everything is black** (`bulkhead`,
  `kit.rs` `reveals`): the BMW 4's pale gasket was a broken white line from the driver's seat, and the housing's outline hung in the ceiling's colour as pale scraps (Urus, Cayenne).
- **The backs of outer panels are never lining when seen from outside**, nor is what lies ahead of the windscreen. The walls of a shut line are dark from inside too (`cabinShader.ts`).
- **No door triangle lies deeper than 0.42 m in from its skin**, and a lid's edge never stands in the cabin (`mend.rs` `hem`).
- **A cab's back wall goes up to the roof, upright.** The windscreen's lip is black. A screen is judged from the driver's eye, over the wheel (`drop` in the design's JSON).
- **A post stops where it would lean in faster than a car's side** (`kit.rs` `posts`), or its top hangs over the window like a flap: Cayenne, M3, GT86, C63.
- **Beside a back seat only what can be seen decides how far in the side panel stands**: the wheel arch behind the seat's own back pushed the DB11's out over the cushion as two flaps (`kit.rs` `quarters`).
- **The driver's eye is shot at 900 px or more**: the two faults in the line above were on every small sheet and nobody saw them.
- **Look from above too.** Two trucks had holes in their roofs, one of them open to our lining; no view from the street, the driver's seat or the side showed them.
- **Checks**: `tools/npc/insideleaks.py` (what an eye outside sees right through, cm2 a body, about 15 s); every vehicle at once with `insidefits.mjs`; then the game itself, `vehshots.mjs --each --freeze` at three places, trucks from both sides (`--kind=truck --dist=6 --fwd=2.4 --sides=-42,42`). The page alone is not enough: it showed the Cayenne shut
  while the game had it open.

- **The dash's ends move as one** (2 Jan 2027: "where from this weird shape in the Densu"): what keeps an inside within its body measured each corner of the dash by itself, met the front door's window frame at the
  outermost ones and pulled those alone back 23 to 30 cm: a flap stood up over the door's top. A corner that has to move takes its neighbours along (`within.rs` `eased`), and the lines of its top keep their order, or
  it folds on itself (`kit.rs` `dash`). Seen only with the door open and the eye outside by the mirror: shoot both ends so, on every vehicle.
- **The black strip at the windscreen's foot stays where it was laid**, unless it is out by 5 cm or less (`lib.rs` `make`): pushed further it is a spike (police van).
### From "deal with the wrong things" (31 Dec 2026, evening)

- **A rule that only colours a surface comes after everything that reads the shape.** The black edges of the doors' window frames (`mend.rs frames`) were painted before the pieces were voted on, and a slit opened up the Range Rover's
  middle post. They are marked as kept rubber (`HOLD`), and rubber has no vote (`fit.rs shell`).
- **A scrap marked as a door's that touches no door is not the door's** (`mend.rs strays`: small, over 5 cm in from its skin, more than 4.5 cm from the rest of it), and a strip of rubber goes out with the trim it edged (`fit.rs shell`): the
  Golf's and the G63's hung in the air with the door open.
- **The cover over a frameless window's head is the roof's** (`mend.rs STAYS`, `bodies.ts coversToRoof`), but only once the inside is fitted. Every inside is fitted with the rubber counted as the door's: counted out, 89,000 cm² of
  leaks became 99,700. Both the packing and the page go through the one function.
- **What is under the windscreen's foot is black**, whatever the car's colour.
- **`insideleaks.py` after every build, held against the last run vehicle by vehicle**: the total hides one car getting worse. A cause is proved by switching the change off, before it is explained: three were guessed wrong first.
- **Looked at with a driver in it, in the game**: the GT86's sat through the roof, from a place saved before it had its seat. Under a roof less than 0.89 m over the hip nobody wears a cap (`vehicleLook.ts`, `driver.ts`).
- **A lone picture page is not the pack**: `insidefits` and `bodyshots` draw what the page mends itself, `insideleaks.py` and the game what was packed.

## Before a vehicle is shown to him

Server: `accra-interiors` (:5421). `<car>` is the model's name, as `lp-vw-golf-gti`. Shoot only when the build has succeeded: twice an old build was looked at after a failed one.

0. After any change of a design, the kit, the mending or the marks: `node tools/npc/insidepack.mjs` (about 14 s for all; `--parts` prints what each part takes), or the game goes on drawing the old ones.
1. `node tools/build-wasm.mjs cabin` (the name is `cabin`, not `accra-cabin`: a name it does not know builds every crate again, over other sessions' files); after a change to the sheets, the whole `tools/npc/cabinsheet.py` (`--quick` is for looking only).
2. Every view, by day on High: `node tools/npc/insideshots.mjs --out=<folder> --base=http://127.0.0.1:5421 --car=<car> --q=high`. Each picture opened at full size, not on the sheet alone.
   The body alone, from named sides or at spots from `insideleaks.py`: `node tools/npc/bodyshots.mjs --out=<folder> --cars=<car> [--views=] [--spots=<json>]`.
3. Close up: `node tools/npc/insideclose.mjs --out=<folder> --cars=<car>`, with special care for `hub`, `shoulder`, `benchend`, `well`, `well2`, `ceiling2` and `ceiling3`.
4. Holes: `node tools/npc/insideclose.mjs --holes --cars=<car>`: 0 dots through in every view.
5. Stretch: `cabinstretch.py`, as its head says.
6. A man and a woman at the wheel: `insideclose.mjs --who=m` and `--who=f`: hands on the rim, hips on the cushion, feet at the pedals.
7. Night, and every view on Low, Medium and Ultra: `insideshots.mjs --night`, `--q=…`. And the lighter form other cars have: `--light`. It has fewer lines, so it goes wrong by itself: after
   every change of shape it is shot again, not only the full form.
8. The clock, one preset at a time with nothing else drawing: `node tools/npc/insidecost.mjs --q=<preset> --cars=<car>`.
9. Laid beside the design's own pictures (`page/img/designs`), every difference listed; then sent to him with what is still wrong.

## Names (2 Jan 2027)

- **A vehicle's name does not sound Ghanaian** ("I don't like the Ghana sounding name"): cars are jokes, SUVs and pickups plain words, vans and trucks numbers. The maker stays Ahenfie. `src/npc/names.json`.
- **No name is written on a vehicle's back** ("i don't like how the names appear. remove them for now"): tried on the same day and taken out.

## 11. Screens and instruments (1 Jan 2027)

- **Large, modern screens in every design**: "I want modern dashboards with large screens". No round dials, no radio with buttons, no phone on a stand. The driver's part and the map's are both there.
- **What can be true is live**: speed, revs, gear, heading, trip, clock and map come from the game over the painting (`live` in the design's JSON). A number moved in the painter is moved in `live` too. Check: the design's screens with live parts beside the
  painting alone, no painted figure showing round a live one.
- **Read through the wheel**: from the driver's eyes the speed stands clear of the rim. Check: the driver's eye in the game, looking straight ahead, for every wearer.
- **The head of the windscreen is shut**: lining, strip and glass meet, with nothing black between them. Check: the same view turned up 25 degrees, to both sides.
