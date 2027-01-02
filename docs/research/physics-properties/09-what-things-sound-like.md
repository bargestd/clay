# What things really sound like, and what hits what (27 Dec 2026)

**Nobody has listened to anything here.** Every judgement of a clip is a measurement of the live bank (`bank.mp3`), and
every judgement of a candidate is its title and description. Someone has to hear them before they go in. Nothing was
downloaded, no code was changed, and the game was not run: what the code does is read from the source.

Marks: **[S]** a source is linked. **[R]** reasoning from physics, no source found (unverified). **[M]** measured here.
`name*` is a new cut of a recording we already have (section 4): no download. dB are against the lead sound of that hit.

## 1. What hits what

Rows are what is struck, columns what strikes it. The lead is named first. "Light" is a touch or a walking-pace bump;
"hard" is the striker at the playground's own speed. All of the leads are [R] unless marked.

| Struck | Car, trotro, tipper, okada | Person, goat | Stone, half block, sledgehammer, iron weight | Football |
|---|---|---|---|---|
| **Container** | Light: container boom, `door.0` 0 dB until recorded. Hard: container boom 0 and car crunch `crash.main*` -1, both at once (a big hollow box sheds as much sound as the car), then rattle and scrape -12. Today both sides can draw the *same* crash clip at two speeds | Container leads: dull boom. Body `body.thud*` -9 | Container leads, brighter. Stone adds a tick `wood.knock*` -15; hammer and iron weight add `clang.light.0` -12 | Container boom only, soft |
| **Booth, thin sheet** | Hard: sheet crumple and crunch together, `crash.main*` 0, `crash.light.0` -4; rattle after | Sheet leads, `body.thud*` -9 | Sheet leads: short, bright, rattles. Striker -15 | Sheet only |
| **Gate** | Hard: `crash.main*` 0, `clang.heavy.0` -6; leaf falling: `clang.light.0` -8 | Gate rattle leads, body -9 | Gate leads: `clang.light.0` (hammer: `clang.heavy.0`) | Rattle only |
| **Guard rail** (not in the playground; the game plays only the crash) | Light: scrape. Hard: `crash.main*` 0, rail `clang.heavy.0` -6, then a long scrape | Body leads: the rail hardly moves; rail -9 | Rail rings: `clang.light.0`, hammer `clang.heavy.0` | Dull tap |
| **Steel pole, sign** | `crash.main*` 0, pole `clang.heavy.0` -4 (it rings because it is thin and free at the top); plate rattles | Body leads 0, pole `clang.light.0` -6 | Pole leads: `clang.light.0`. This is a true pole recording | Pole, quiet |
| **Concrete, bollard** | Car leads alone: `crash.main*` 0, `punch.1` -10 for the thump. Concrete does not ring | Body leads: `body.thud*` 0, ground nothing | Striker leads. Stone and block: `block.hit*`. Hammer, iron: `clang.light.0` 0, `block.hit*` -6 | Ball leads: `punch.1` |
| **Block wall** | Light: car panel `car.panel*`, no wall. Hard and it breaks: `crash.main*` 0, `block.hit*` -4, then 2 to 4 `block.hit*` at -10 to -16 as blocks land over 0.3 to 1 s | Body leads, wall nothing | Block `block.hit*` leads; hammer adds `clang.light.0` -8; if it breaks, lumps after | Ball, wall nothing |
| **Window** | Glass 0 (`glass.0`), car -6, shards after 0.3 to 0.8 s at -8 | Holds: tap (none fits). Breaks: glass 0, body -8 | Holds: tap. Breaks: `glass.0` 0, striker nothing, shards -8 | As the stone; the ball adds nothing |
| **Toughened glass** | One burst: `glass.0` 0, car -4, then a hiss of small lumps `glass.bits*` -6 | Holds: low thud (big pane), body -3 | Holds: tap. Breaks: `glass.0`, then `glass.bits*` -6 | Low thud |
| **Windscreen** | Dull crack, no falling glass: `glass.0` cut to 0.2 s 0, car -2 | Body leads 0, crack -3 | Crack 0, striker -10 | Thud, no crack |
| **Wooden kiosk** | `wood.break*` 0, `crash.light.0` -4, then the roof sheet landing `clang.light.0` -10 | Panel leads (`wood.knock*`), body -4 | Panel leads; hammer through it: `wood.break*` | Panel, quiet |
| **Plastic tank** | Full: dull thump, car -3; bursts: water 0 for 2 to 4 s. Empty: hollow boom | Full: body leads. Empty: tank leads | Full: `punch.1`, short. Empty: hollow boom (none fits) | Empty: boom, quiet |
| **Oil drum** | Drum 0 (empty: boom and ring), car -3, then rolling | Drum leads, body -8 | Drum leads, striker -12 | Drum, quiet |
| **Tyre** | Car panel `car.panel*` 0, tyre -6 | Body and tyre level, `punch.1` | Tyre `punch.1` 0; striker adds nothing: rubber keeps it silent | `punch.1` |
| **Soft: mattress, rice, carton, cloth** | Car, muffled, -10 overall; carton adds a crush | `punch.1`, quiet | `punch.1`, quiet; no stone, no clang | Nearly silent |
| **Another vehicle** | Light: `car.panel*` once. Hard: `crash.main*` **once** for the pair, `car.panel*` -4, glass from 25 km/h or so -6 | Body 0, panel `car.panel*` -3; a second thud on landing | Panel leads: `car.panel*` 0, tick -12; hammer the same | Panel, quiet |
| **Ground** | Underside: `crash.light.0`, then scrape | `body.thud*` 0, ground nothing | Stone, block: `block.hit*` 0, once. Iron, hammer: `clang.light.0` 0, `punch.1` -10. On earth or sand: only a thud | Ball only |

How the four vehicles differ: a trotro and a tipper are the car with `punch.1` at -6 under it and the pitch down 2
(trotro) or 4 (tipper) semitones, not 8. An okada is lighter and has no big panels: `crash.light.0` 0 and its rider's
`body.thud*` -4.

### Pairs that are wrong today, worst first

Worked out from `blow()` (`mod.rs:650`) for the playground's own strikers.

1. **Any glass touched, or any shard landing**: the softer glass clip is itself a whole smash of 1.4 s, with its main
   hit 0.28 s in. A tap that breaks nothing sounds like a breakage, and each falling shard over about 0.05 J plays it again.
2. **Car into a block wall**: 80 kJ, so loudness is full. The wall plays at 1.0 and the car at 0.70: the wall leads. The
   wall's clip is a *body falling*, slowed to 0.69. The crash is slowed to 0.62, so 2.6 s becomes 4.2 s.
3. **Anything dragged**: a scrape replays the softer clip every 0.2 m or so. A dragged container is the 3.2 s pipe clang
   about five times a second; a dragged pane is five smashes a second.
4. **Car into the container**: `crash.heavy.0` is in both the container's and the car's lists, so both can play it at
   once, at 0.77 and 0.62.
5. **A bottle, tile or stone dropped on concrete**: the concrete answers nearly as loud as the thing, with the body fall,
   whose loudest hit comes 0.32 s after the contact.
6. **Footsteps on concrete and asphalt**: the same body fall, a step.
7. **A touch on the container**: the 3.2 s clang of a basketball hoop's pipe, 69% of it in five narrow tones.
8. **A yam, a tyre or a person hit hard**: the "man hit by car" recording: main hit 0.41 s in and a second at about 1.2 s.

## 2. The 21 sets

Ring is the time to fall 20 dB / 40 dB. Few real ring times were found; those left as words are [R].

| Set | What it really sounds like | Plays now, as measured [M] | Agrees? | Best already here | Else (section 5) |
|---|---|---|---|---|---|
| glass | Tap: short, clear, one event. Break: a low thump, then bright tinkling; patents give about 350 Hz then 6.5 kHz, and 3 to 7 kHz [S1] | Soft `glass.1`: main hit at 0.28 s, 1.0 s long, 69% over 4 kHz. Hard `glass.0`: 9 ms attack, 0.39 / 0.84 s, 89% over 4 kHz | Soft no; hard yes, without the low thump | `glass.0`; pieces `glass.bits*` | Tap: G1 to G3 |
| container | Big ribbed panel: low boom, some rattle, a few tenths of a second. Light: a dull knock. Hard: boom and crumple | Soft `clang.heavy.0`: 0.63 / 2.29 s, tones at 1451, 1537, 2822 Hz, 0% under 200 Hz. Hard: `crash.heavy.0` too | No: no low end at all | None fits. Stopgap `door.0` (91% under 200 Hz) | C1 to C3 |
| masonry | A block has high loss: a dull knock, gone in a tenth of a second. Breaking: crack, then lumps landing | `fall.0`: 91% under 200 Hz, seven events, peak at 0.32 s | No: it is a body falling | `block.hit*` (76% in 200 to 1000 Hz, gone in 0.2 s) | B1 to B3 |
| rubber | Tyre: a deep thud, then its bounces. A light touch is almost silent | Soft `punch.1`: 98% under 200 Hz, -20 dB at 0.08 s. Hard `body.0`: hits at 0.41 and about 1.2 s | Soft yes; hard no | `punch.1` for both | None found |
| ceramic | Tile: brighter than block, a short clink; breaks into several clinks. Pot: lower, hollow | `glass.1`, `glass.0` | No: far too bright (centroid 4.7 to 9.3 kHz) | `glass.0` pitched 0.6, stopgap | T1 to T3 |
| stone | A small stone: a hard, bright click, very short. Boulder and kerb: a dull knock | `fall.0` both ways | No | `block.hit*` raised 1.3 for a stone | B1; stone on stone not searched |
| car body | Light: a panel's thump, 0.1 to 0.2 s. Hard: crunch, many events, half a second to 1.5 s | Soft `crash.light.1` 60 ms attack, 34% over 4 kHz; `crash.light.0`. Hard `crash.heavy.0`: main hit at 0.44 s, 1.9 s | Hard yes once cut later. Its page says one layer is a filing cabinet [S2] | `crash.main*`, `car.panel*` | None usable found |
| produce | Yam: dull thud. Tomato: a wet slap. No ring | Soft `punch.1`; hard `body.0` | Soft yes; hard no | Yam `punch.1`; tomato `flop.0` (1 event, 20 ms) | not needed |
| flesh | A thud, mostly under 200 Hz, one event | `punch.0` peaks at 0.14 s; `body.0` late | Late | `body.thud*`, `punch.1` | not needed |
| plastic | Hollow: a mid "tok", short. Chair: clatter, several light events | `door.0`, a car door: 91% under 200 Hz | No: too deep, except for a full tank | Full: `punch.1`. Else none fits | P1 to P3 |
| sheet | Thin roofing: bright, rattling, buzzes on after a hard blow | `clang.light.0`: a pole, 85% in five tones (413, 2690 Hz). Hard: `crash.light.0`, 61% under 200 Hz | No: a sheet is noisy, not two tones; the hard clip is duller than the soft | None fits | H1 to H3 |
| ground | Earth: a dull thud with grit | Soft `scuffle.*`: several foot sounds, 0.8 to 1.3 s. Hard `fall.0` | Colour yes, length no | `punch.1`; steps `step*` | not searched |
| card | Dull, papery, soft crunch | `scuffle.2`, `scuffle.1`: 10 to 12 events | No: feet | `step*`, stopgap | K1, K2 |
| sand | A soft "pff", almost nothing | `scuffle.0`; `fall.0` | No | `punch.1` at half level | not searched |
| wood | One knock, 200 Hz to 2 kHz, under 0.2 s; a plank flat adds a slap. Breaking: cracks for half a second | `wood.1`: a box smash, 3 events. `wood.0`: "Smash", peak at 0.19 s | Hard fair; soft is a break, not a knock | `wood.knock*`, `wood.break*` | W1 to W3 |
| board | As wood, lower and hollower, short | the same two | As wood | the same | W2 |
| cloth | Almost nothing; a tear when it goes | `scuffle.0`, `scuffle.1` | Only for a rustle | `leaves.0` very low, stopgap | not searched |
| steel | Solid: a clear ring, long. Hollow: lower, shorter | Soft `clang.light.0`; hard `clang.heavy.0` | Yes for a pole, pipe, rail; too thin for a big plate | as now | M1 for a cylinder |
| leaves | Bright rustle | `leaves.0` 48% over 4 kHz; `leaves.1` peak at 0.2 s, 63% under 200 Hz | Soft yes; hard has a thump under it | `leaves.0` for both | not needed |
| water | Bubbles 0.3 to 3 kHz; big: a deep plunge | `splash.*`, `plunge.*`: real water | Yes | as now | not needed |
| none | Silent | nothing | Yes | | |

On ring and material: listeners tell materials apart mainly by damping, and only into two rough groups, wood with
plastic and glass with steel [S3][S4]. So **length is what to get right first**. A 2026 paper gives a median Q of about 55
for wood, 89 for plastic and 134 for metal [S5] (read from a search summary, not opened). By 60 dB time = 2.2 Q / f, at
1 kHz that is about 0.12, 0.20 and 0.29 s; freely hung metal rings far longer.

## 3. Things that should not sound like their material

| Thing | Really | Now | Should be |
|---|---|---|---|
| Oil drum, empty / full | Empty: boom and a ring. Full: a dull thud, much shorter [R] | container set, pitch 1.3: the pipe clang | Recording D1 / `punch.1`. Needs a "full" setting |
| Polytank, full / empty | Full: a slap and thump, no ring. Empty: a deep hollow boom | car door at about 0.37, held at 0.4 | `punch.1` / P1. The low clamp is hit: do not pitch it so far |
| Manhole cover | Cast iron, heavy: a deep clank, shorter than steel; rocks and rattles on its frame | steel set, pitch 0.61 | `clang.heavy.0` at 0.75, cut to 0.8 s |
| Gas cylinder | Empty: rings like a bell | steel set | M1; stopgap `clang.heavy.0` |
| Bamboo | A hollow, pitched "tok", 0.1 to 0.2 s | wood, pitch 1.3 | `wood.knock*` at 1.4 |
| Roofing sheet against container wall | 0.4 mm: bright, rattly. 1.6 mm ribbed: low boom | a pole against a pipe | H1 against C1: two different recordings |
| Tyre | Thud, bounces, no scrape when rolling | body hit by a car | `punch.1` |
| Block wall against a loose block | Wall: a thump, no ring; loose block: a higher knock as it can move | the same clip | `block.hit*` at 0.8, -6 dB / at 1.0 |
| Broken glass falling | 4 to 10 kHz tinkles, 0.3 to 1 s after | a new smash a shard | `glass.bits*`, at most three a break |
| Water let out | 480 litres: a slosh, then seconds of pouring | one plunge, 1 to 1.4 s | `plunge.0`, then a pouring loop; D2 has water running out |

## 4. New cuts of what we already have (no download)

In `bank.py`, start is in the source recording. Measured on the decoded bank, so check by ear.

| Name | Source and cut | Why [M] |
|---|---|---|
| `glass.1` | 244238 from 0.30 | 0.28 s of lead removed |
| `glass.bits` | 244238 from 0.93, 0.48 s; 440773 from 0.87, 0.70 s | 98% over 4 kHz, no main hit |
| `crash.main` | 237375 from 0.40, 1.4 s | starts on its main hit |
| `car.panel` | 151624 from 0.0, 0.18 s | one thump, centroid 1.0 kHz |
| `block.hit` | 504626 from 0.415, 0.24 s | the only mid, short, dull knock in the bank |
| `body.thud` | 144113 from 0.595, 0.35 s | 85% under 200 Hz, -10 dB in 0.02 s |
| `fall.0`, `fall.1` | 417994 from 0.40; 504626 from 0.41 | 0.32 and 0.38 s late as they are |
| `wood.knock`, `wood.break` | 562189 from 0.0, 0.25 s; 536777 from 0.17, 0.4 s | the first hit alone; the break without its lead |
| `step` | 437946 from 31.36, 0.20 s | feet, one step |

The game uses `glass`, `body`, `fall` and `wood` too (kinds 2, 3, 4, 12), so a new cut changes those as well.

## 5. Freesound candidates, for Kobina to approve

"CC0 (filter)": listed under Freesound's own CC0 filter. "Check": the licence was not seen. Freesound began refusing
page reads part-way (too many requests), so licences and lengths must be read on each page before any download.

| No. | For | Recording | Licence | Length | Why |
|---|---|---|---|---|---|
| C1 | container | [Metal Sheet Cabinet Hit, Part 2](https://freesound.org/people/breiti/sounds/342977/), breiti ([Part 1](https://freesound.org/people/breiti/sounds/342976/), 8 s) | CC0 (filter) | 6 s | a big hollow sheet-metal box, 0.5 x 0.5 x 2 m |
| C2 | container | [Metal container hit soft](https://freesound.org/people/jorickhoofd/sounds/160058/), jorickhoofd | CC BY 4.0 | not seen | the light touch |
| C3 | container | [Metal Impact Container 1 7](https://freesound.org/people/Sheyvan/sounds/569411/), Sheyvan | check | 1 s | one clean hit |
| H1 | sheet | [Metal Sheet Hit](https://freesound.org/people/dmitryleeo/sounds/492177/), dmitryleeo | CC0 (filter) | 25 s | a sheet outdoors, several hits |
| H2 | sheet, hard | [abandoned-ballroom-big-metal](https://freesound.org/people/willungawillunga/sounds/121998/), willungawillunga | CC0 (filter) | not seen | a large bent sheet; the room may echo |
| H3 | aluminium | [Aluminium Plate](https://freesound.org/people/unfa/sounds/269340/), unfa | CC0 (filter) | 7 s | large and thin |
| B1 | block, stone | [PieceofConcrete02](https://freesound.org/people/kingsrow/sounds/194687/), kingsrow | CC0 | 1.6 s | concrete dropped on concrete |
| B2 | block, brick | [Brick-Drop-Concrete-01](https://freesound.org/people/DWOBoyle/sounds/145694/), DWOBoyle ([03](https://freesound.org/people/DWOBoyle/sounds/145698/), [05](https://freesound.org/people/DWOBoyle/sounds/145696/)) | CC BY 4.0 | not seen | three takes of one thing |
| B3 | big block | [Concrete block hitting the ground](https://freesound.org/people/CGEffex/sounds/93959/), CGEffex | CC BY 4.0 | not seen | a large one |
| R1 | block scrape | [Dragging a Cinderblock Across Concrete](https://freesound.org/people/PostProdDog/sounds/578488/), PostProdDog | CC0 | not seen | the scrape the game lacks |
| G1 | glass tap | [Tapping on window - 3 types](https://freesound.org/people/bpwebster/sounds/658607/), bpwebster | check | not seen | real panes, thick and double |
| G2 | bottle tap | [Glass Tap](https://freesound.org/people/zembacraftworks/sounds/427389/), zembacraftworks | CC0 | not seen | one tap |
| G3 | bottle tap | [Glass Tap No Liquid](https://freesound.org/people/PrimeJunt/sounds/135629/), PrimeJunt | CC BY 4.0 | not seen | an empty glass |
| T1 | clay pot | [Clay Pottery Drop 'n' Break](https://freesound.org/people/Kinoton/sounds/399080/), Kinoton | CC0 | 10.8 s | pottery on concrete |
| T2 | tile, cup | [ceramic cup shatters on tile floor](https://freesound.org/people/geraldfiebig/sounds/524999/), geraldfiebig | CC0 | 6 s | from one metre |
| T3 | tile | [Tile Breaking](https://freesound.org/people/Fission9/sounds/583310/), Fission9 | check | not seen | made from several tile sounds |
| P1 | polytank, jerrycan | [knock_1](https://freesound.org/people/farbin/sounds/36789/), farbin | check | not seen | a large empty plastic water container |
| P2 | tank with water | [140718-drums](https://freesound.org/people/temawas/sounds/243689/), temawas | CC0 (filter) | 7 s | a plastic barrel half full of water |
| P3 | plastic bottle | [Empty Plastic Bottle Falling](https://freesound.org/people/qubodup/sounds/194880/), qubodup | check | not seen | exactly that |
| D1 | drum | [Loud metallic TING, metal barrel](https://freesound.org/people/DrDufus/sounds/558234/), DrDufus; rolling: [Metal barrel rolling](https://freesound.org/people/caquet/sounds/432217/), caquet | CC0 (filter) | 3 s; 11 s | a real barrel; the roll is missing today |
| D2 | drum with water | [Metal barrel hit with wooden hammer; water runs out](https://freesound.org/people/craigsmith/sounds/675474/), craigsmith | CC0 (filter) | 3 s | both sounds in one |
| M1 | gas cylinder | [gongsound](https://freesound.org/people/CoolDudefromthe90s/sounds/709039/), CoolDudefromthe90s | CC0 (filter) | 4 s | a struck propane tank |
| W1 | plank | [Wood Falling - 4 Drops 2](https://freesound.org/people/Manim8/sounds/577453/), Manim8 | CC0 | not seen | a batten on a driveway |
| W2 | board | [piece_of_wood_thrown_or_dropped](https://freesound.org/people/vibe_crc/sounds/59319/), vibe_crc | CC0 | not seen | several drops |
| W3 | plank | [Wood falling](https://freesound.org/people/DelonOW/sounds/491073/), DelonOW | check | not seen | a small plank on brick, close |
| K1 | carton landing | [box falls (2)](https://freesound.org/people/FreqMan/sounds/43595/), FreqMan | check | not seen | a large empty box on concrete |
| K2 | carton crushed | [49-2 boxes](https://freesound.org/people/FreqMan/sounds/19902/), FreqMan | check | not seen | boxes crushed |

**Not found**: a tyre dropped; a hand or stone on a car's panel. The one clip of a car's bonnet says its sound came from a
YouTube video, so it should not be used. **Not searched**: stone on stone, gravel, sand, cloth tearing.
Several of these are easy to record here with a phone: a container's side, a block, a car door, a polytank.

## 6. The mixing

**Too many sounds at once: yes.** Each contact plays both sides, each set may sound again after 0.05 s, and pieces play
too. The only cap is 4, 6, 10 or 16 in 0.2 s by preset, so up to 20 to 80 a second. The mixer has as many voices, and cuts
the one nearest its end: long slowed crashes hold on and short hits are lost.

**Should the struck thing lead over the ground: yes.** How much of a blow becomes sound varies by about a thousand times,
from about 10^-5 to 10^-2 of its energy, by how well the thing can shed it [S6] (garbled scan; check the exponents). Thin
and hollow sheds it well; a slab or the earth hardly at all [R]. Today the ground plays at the thing's own level.

**Loudness.** `loudness()` gives -23.7 dB at 0.1 J, -13.8 at 1 J, -4.7 at 100 J and 0 from about 6.3 kJ. A saloon passes
that at 11 km/h, so every car crash is equally loud. If a fixed share became sound it would be 10 dB for every tenfold
energy [R]; that is too wide for speakers. Use **4 dB for every tenfold, 0 dB at 100 kJ**:
`gain = 10^((log10(E) - 5) * 4 / 20)`: -28 dB at 0.01 J, -20 at 1 J, -12 at 100 J, -4 at 10 kJ. The test for the harder
clips uses the loudness (`l > 0.4`), so it must move to the energy at the same time: `e > 12 J`.

**Pitch.** `(3 / kg)^0.08`, held to 0.62 to 1.4. The curve's slope is modest, but it is measured from 3 kg whatever was
recorded: a recording of a car is played as if it were of a 3 kg thing, and slowed by 8 semitones. Give each set the
weight of what was recorded: `(set_kg / kg)^(1/6)`, held to **0.75 to 1.35**. (Same shape and stuff, size alone: the
power is 1/3 [R]; half of that is safer on a recording.) Vehicles 1300 kg, block 15, glass 3, pole 20, body 75.
Use the whole welded thing's weight, not the panel's. 5 g and 20 t both fall on the limits: choose another clip there.

### How `blow()` should change

1. **Give each side a voice, 0 to 1**: how well it sheds sound. From what is known already: hollow or thin (`THICK` over
   0, not full) 1.0; thin plate 0.9; glass 0.9; small solid 0.6; vehicle 1.0; body 0.5; big solid slab 0.25; tyre, sack,
   foam 0.25; ground 0.15.
2. **Break first**: a side that broke has its voice doubled (to 1 at most), and the other's is halved unless it is a vehicle. This replaces the 1.35.
3. **The larger leads.** `level = loudness(e) * LOUD * (0.35 + 0.65 * other's hardness) * voice / larger voice`. The
   second plays only if it is within 12 dB of the lead. The ground never plays under a striker of less than 5 kg.
4. **One blow a pair.** Remember the two things (not the parts or the sets) for 0.25 s; a new contact between them is
   heard only if it has four times the energy. Never the same clip for both sides: the second takes another or is silent.
5. **What follows is its own, limited.** After a break: at most 3 landings, 0.1 to 1 s later, at -8 to -16 dB, from
   "pieces" clips. Pieces never play their set's own hard or soft clips.
6. **Three steps, not two**: touch (under 5 J), blow, crash (a vehicle, or over 2 kJ).
7. **Scrapes** need their own loops by hardness (metal, stone, soft), with level and pitch from speed. Until there are
   any, play nothing for glass, container, steel and vehicle: silence is better than a clang every 0.2 m.
8. **Vehicle against vehicle**: one crash for the pair, by the total energy.

### A fault found while reading

`spill()` (`mod.rs:907`) calls `sound()` with the time set to 1e12, and that time is stored, in `played` and in `heard[19]`.
Both then compare against a time that never comes. After the first burst tank or jerrycan: **every later spill is silent**
(0.8 is not over 0.8 x 1.15), so is **every splash up to 0.92 loud**, and one place in the cap (one of only four on Low)
is lost for good. A splash over 0.92 clears it until the next spill. Read, not run. `spill` should be passed `ph.time`.

## 7. Sources, and what was not done

- [S1] Glass-break detector patents: [US 5,192,931](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5192931)
  and others in the same search ([US 5,552,770](https://patents.google.com/patent/US5552770)). Read as search summaries;
  which patent gives which figure was not checked.
- [S2] [Car Crash, squareal](https://freesound.org/people/squareal/sounds/237375/), as summarised by the search.
- [S3] [Giordano and McAdams 2006](https://brungio.github.io/BLG_SMC_2006_JASA.pdf), struck plates (search summary).
- [S4] [McAdams and others 2010](https://mcgill.ca/mpcl/files/mpcl/smc_2010_jasa.pdf), damping and glass or aluminium
  plates (text searched; no ring times taken from it).
- [S5] [Damping structure, arXiv 2610.22221](https://arxiv.org/pdf/2610.22221) (search summary, not opened).
- [S6] [Richards, sound power of industrial machines](https://www.ioa.org.uk/system/files/publications/EJ%20RICHARDS%20THE%20SOUND%20POWER%20OUTPUT%20FROM%20INDUSTRIAL%20MACHINES.pdf)
  (search summary).

No measured recording of a car against a container, wall or rail was found, so the pair table's leads are reasoned.
No measured ring time was found for a container wall, polytank, drum or block. The dB between layers are starting points
to be set by ear. How it was measured: attack from 10% to the loudest 5 ms; ring as the last time over the level, so
later events lengthen it; tonal as the share of energy in the five strongest peaks from 80 ms after the hit.
