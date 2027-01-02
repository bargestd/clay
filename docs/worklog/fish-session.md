# The fish (session "fish", 25 Dec 2026)

One of the five sessions of `docs/research/water-play/PLAN.md`: Kobina's Fish Kit in place of our fish, fish seen over the water too, and fishing with the rod.
**Nothing is committed.** He said to plan well and decide, so the two research questions were not asked: each choice is written here with why.

## What there is

| Part | Where |
|---|---|
| The kinds: names, sizes, where they swim, how many, which leap | `src/render/seaLife/species.ts` FISH (31: the 13 there were, in their order, and 18 after them) |
| The kit's fish brought down, packed, their pictures | `tools/fish/{levels,pack,draw}.mjs`, `kinds.json`, `levels.json` → `public/fish/fish.bin`, `fish_{1024,512,256}.ktx2` |
| The kit's swimming, copied as it is | `src/render/seaLife/vendor/fishKitSwim.ts` (byte for byte), put into our material by `fishGlsl.ts`, `kitFish.ts` |
| Who swims where, how near each is drawn, who leaps | `wasm/accra-sea/src/life.rs` (place worker), the rivers' `river_life.rs` (their worker) |
| Our own five (silver catfish, mudfish, great white, hammerhead, marlin), made the kit maker's way | `tools/fish/own/{make.py,species.json,pics.py,view.py,make.sh}`; made into `models/fish-own/` (not in git) |
| The plants' models | `wasm/accra-sea/src/seamodels.rs` |
| Sounds: the reel, the line, the bite, splashes | `src/game/sound.ts`, `src/sound/{page,bus,mixer}.ts`, `wasm/accra-audio/src/{run,shot}.rs`, `wasm/accra-sea/src/heard.rs`, `wasm/accra-phys/src/{rod,touch}.rs`; clips `tools/sound/bank.py` |
| Splashes of what leaps | `src/render/seaLife/splash.ts` |
| Under water on Low and Medium | `src/render/water/plainUnder.ts` (Quality.plainUnder); how high a lake or lagoon stands there, `plainFresh.ts` |
| The catch: pans, a heap, one in a canoe, big fish on a sheet | `wasm/accra-sea/src/catch.rs`, `src/render/catch.ts`; library models "Accra coast" |
| The catch on a Fishing Beach drawn in the editor | `landed` in `wasm/accra-sea/src/fleet.rs` (craft-models' file), `src/gen/place/aquatic.ts` |
| The rod: cast, line, float, bite, playing, landing | `wasm/accra-phys/src/rod.rs` (game worker); the page's part `src/game/angling.ts`, `src/render/seaLife/heroFish.ts` |
| Buttons | `playground/surf.html`, group "Fish" (`surfFish.ts`); `playground/shore.html`, group "Fish with the rod" (`shoreFish.ts`) |
| Pictures and checks | `tools/fish/{look,rodlook,kit,game,rodhear}.mjs`; `tools/sound/{hear,mix}.mjs`; `tools/sea/{lifecheck,rivercheck,modelcheck}.mjs`; `cargo run --release --example rod` in `wasm/accra-phys` |

## Which of the kit's each is

Triangles near / middle / far / furthest, and how far the body is off the kit's at each, bent in its stroke, on a fish of its usual length (mm). The levels change at 90, 28 and
9 pixels of length on the screen, so the last two are off by less than a pixel. "Seen in": the links below; "not found" means the searches did not
settle it, not that the fish is not there.

| Ours | The kit's | How near | Seen in | Triangles in the kit | Ours, four levels | Off (mm) |
|---|---|---|---|---|---|---|
| Round sardinella | `nishin` | same family (a herring); slender, blue-green back, silver flanks. Without the round sardinella's faint gold line | 1, 2 | 5,664 | 830 / 328 / 104 / 64 | 0.4 / 1.0 / 3.3 / 5.9 |
| Red pandora | `madai` | same family (the red seabream): pink-red with blue flecks, as the red pandora is | 3 | 6,936 | 1094 / 468 / 154 / 32 | 0.6 / 1.0 / 4.3 / 10.4 |
| Grey triggerfish | `umazurahagi` | same order (a filefish): grey, one spine on its back; a longer face than the grey triggerfish | 3 | 5,680 | 673 / 341 / 107 / 38 | 0.7 / 1.6 / 5.6 / 18.0 |
| Blackchin tilapia | `electricyellow` | another cichlid (the electric yellow of Lake Malawi): the long unbroken back fin and the straight-cut tail are a tilapia's; made a fifth deeper behind the head, its yellow brought to pale olive silver with faint bars and a dark chin. It was the kit's `bluegill` at first, a sunfish: the lead saw it was wrong (25 Dec) | 4 | 10,178 | 1091 / 372 / 128 / 40 | 0.4 / 1.0 / 2.3 / 9.1 |
| Madeiran sardinella | `maiwashi` | same family (the Japanese sardine). A row of dark spots where the Madeiran sardinella has one | 1, 2 | 5,646 | 880 / 280 / 88 / 36 | 0.4 / 1.0 / 2.8 / 9.7 |
| Chub mackerel ("tiger mackerel") | `saba` | the chub mackerel's twin (Scomber japonicus; the Atlantic one was counted as the same species) | 3 | 5,536 | 838 / 354 / 96 / 32 | 0.7 / 1.4 / 4.9 / 12.1 |
| Yellowfin tuna | `kihada` | the same species (Thunnus albacares) | 3 | 7,058 | 946 / 469 / 137 / 40 | 2.8 / 5.7 / 13.5 / 55.8 |
| African red snapper | `shibudai` | same genus (Lutjanus); a small white spot the African red snapper has not | 3 | 7,256 | 1086 / 363 / 111 / 40 | 1.3 / 3.0 / 9.2 / 23.9 |
| Anchovy (Keta schoolboys) | `katakuchi` | same genus (Engraulis japonicus for E. encrasicolus) | 1 | 5,428 | 696 / 288 / 104 / 40 | 0.2 / 0.6 / 1.6 / 4.9 |
| Bonga shad | `konoshiro` | same family (a gizzard shad): deep silver body, spot behind the gill, yellow tail; a long last dorsal ray the bonga shad has not | 4 | 5,884 | 690 / 353 / 139 / 64 | 0.5 / 1.4 / 4.6 / 13.5 |
| Horse mackerel | `aji` | same genus (Trachurus japonicus for T. trecae) | 3 | 6,448 | 967 / 447 / 128 / 58 | 0.5 / 1.0 / 4.0 / 11.0 |
| Crevalle jack | `shimaaji` | same family (the white trevally, for the crevalle jack) | 6 | 6,796 | 916 / 396 / 163 / 52 | 1.4 / 3.5 / 9.0 / 34.6 |
| Skipjack tuna | `katsuo` | the same species (Katsuwonus pelamis) | not found | 5,626 | 837 / 288 / 128 / 50 | 1.2 / 2.7 / 8.0 / 23.9 |
| Barracuda | `kamasu` | same genus (Sphyraena) | not found | 5,596 | 563 / 245 / 82 / 26 | 1.1 / 3.1 / 10.0 / 31.3 |
| Cutlassfish (ribbonfish) | `tachiuo` | the same species or its nearest (Trichiurus lepturus) | not found | 7,320 | 415 / 185 / 56 / 44 | 1.7 / 4.1 / 10.3 / 18.0 |
| Cassava fish (croaker) | `shiroguchi` | same family (the silver croaker, for the cassava fish) | not found | 6,652 | 917 / 419 / 112 / 64 | 0.8 / 1.8 / 5.9 / 10.9 |
| West African Spanish mackerel | `sawara` | same genus (Scomberomorus niphonius for S. tritor) | not found | 5,570 | 642 / 278 / 96 / 32 | 1.1 / 2.8 / 8.2 / 19.8 |
| Dolphinfish (dorado) | `shiira` | the same species (Coryphaena hippurus) | not found | 6,390 | 775 / 375 / 166 / 72 | 2.0 / 5.0 / 14.7 / 28.6 |
| Grey mullet | `bora` | the same species (Mugil cephalus); its back made a dark olive, as a mullet's is from above | 4 | 5,952 | 708 / 354 / 114 / 50 | 0.9 / 1.8 / 6.0 / 19.0 |
| Dusky grouper | `kue` | same genus (Epinephelus bruneus for the dusky grouper, E. marginatus) | 5 | 7,722 | 877 / 404 / 128 / 58 | 1.7 / 4.1 / 10.3 / 35.2 |
| Burrito (bigeye grunt) | `isaki` | same family (a grunt, for the bigeye grunt, the burrito) | not found | 6,826 | 1085 / 450 / 130 / 33 | 0.5 / 1.0 / 2.7 / 7.9 |
| Greater amberjack | `kanpachi` | the same species (Seriola dumerili) | not found | 5,616 | 858 / 372 / 143 / 64 | 2.0 / 4.9 / 12.9 / 32.6 |
| Halfbeak | `sayori` | same family (a halfbeak) | not found | 5,206 | 530 / 220 / 152 / 26 | 0.6 / 1.1 / 2.2 / 12.2 |
| Porcupinefish | `harisenbon` | same genus (Diodon) | not found | 7,128 | 1120 / 419 / 118 / 50 | 0.6 / 1.5 / 5.1 / 13.0 |
| Guinean parrotfish | `budai` | same family (a parrotfish) | 7 | 7,678 | 1057 / 421 / 131 / 40 | 1.0 / 2.2 / 5.3 / 15.7 |
| Chromis | `suzumedai` | same genus (Chromis) | not found | 9,192 | 1176 / 404 / 153 / 50 | 0.2 / 0.5 / 1.3 / 3.8 |

**Our own five**: silver catfish, mudfish, great white, scalloped hammerhead, blue marlin. The kit has nothing near them (nor has its maker's gallery: sharks, marlin and these two
catfish are in none of its lists). Made since the way he makes his: next section.

The kit has **no flying fish**, so none was made up; what leaps is the mullet, the halfbeak and the dolphinfish.

Links (searched 25 Dec 2026):
1. FAO, artisanal catch in Ghana (sardinellas, anchovy): https://www.fao.org/4/U9020E/U9020E03.htm , https://www.fao.org/4/u9020e/U9020E05.htm
2. Sardinellas, 2022: https://static1.squarespace.com/static/55f84c71e4b07db6b54add25/t/627935492f793779818fd74d/1652110670768/Arizi_et_al_RegStudMarSci_2022.pdf
3. Irvine, marine fishes of Ghana: https://www.ncl.ac.uk/tcmweb/tmr/Irvines_Marine_Fishes.PDF ; FAO Gulf of Guinea guide: https://www.fao.org/4/t0438e/T0438E25.pdf , https://fao.org/4/t0438e/T0438E24.pdf ; FishBase: https://fishbase.se/country/CountryInfo_AvailableInfo.php?c_code=288
4. Lagoons (blackchin tilapia most of the catch, grey mullet, bonga shad): https://ugspace.ug.edu.gh/items/32492c94-82b1-44a7-8a6d-0f8fff30f606 , https://ajol.info/index.php/gjs/article/view/115822
5. Dusky grouper: https://treatment.plazi.org/GgServer/html/03FC590B097EC1163E3AFA40FD10287F
6. Crevalle jack: https://treatment.plazi.org/GgServer/html/03FC590B0973C1143E24FB9FFC112C39
7. Guinean parrotfish: https://fishbase.se/summary/5018 (its page says the Gulf of Guinea is "to be confirmed")
8. Why mullet leap: https://australian.museum/learn/animals/fishes/why-do-mullet-leap/ , https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/mugil-cephalus

## Our own five, made the way he makes his (Kobina, 25 Dec 2026)

His way, read out of his own making scripts (CC0, in the kit): one side-on picture of the fish, and the same with its fins taken off, become a body (its outline stretched
round, an oval at each place along it), flat fins cut out of the picture, and eyes set in as pieces of their own. Its swimming is not an animation but numbers a fish: how long the wave
along it is, how fast, how wide, where. So our five are rows in the same table (`tools/fish/own/species.json`), run through his `fishgen.py` as it is, by `make.py` in Blender; what his fish
have not is added there, his files not edited:

- fins with thickness that do not fold, and breast fins held out as wings (the two sharks);
- the hammer: two lobes across the snout, an eye at each end, brown above and white below;
- broad blunt heads (the two catfish), barbels, a shark's small second back fin.

The five side-on pictures were made with Gemini, from descriptions of each species; no one photograph was copied. The rest is the kit's own path: remesher, pack, shader, so
the sharks and the marlin now swim as the kit's fish do, and there is one kind of fish in the game's code instead of two (the old shader branches, the Rust models and their numbers are gone).

| Ours | From | Ours, four levels | The body off (mm), bent in its stroke |
|---|---|---|---|
| Great white | 5,148 | 1252 / 350 / 186 / 66 | 7.1 / 21.7 / 49.0 / 179.8 |
| Scalloped hammerhead | 6,492 | 1646 / 464 / 222 / 114 | 4.0 / 11.6 / 39.8 / 79.0 |
| Blue marlin | 4,944 | 1080 / 294 / 214 / 164 | 4.0 / 16.0 / 17.1 / 17.1 |
| Silver catfish | 7,036 | 1030 / 492 / 96 / 32 | 0.7 / 1.9 / 5.4 / 14.8 |
| Mudfish | 7,356 | 1384 / 778 / 88 / 26 | 1.1 / 2.2 / 10.0 / 28.5 |

Found by looking at them from every side, and put right: the hammer was one flat grey, white nowhere (the kit's page moved its place on the picture); one face of every shark's fin was lit
from the wrong side once brought down to its outline (`mesh.mjs`: a corner of its own for each face); stripes and patches along the backs where the photo ends (`pack.mjs` evened); a step
round the catfish's shoulders from its fin's root (`make.py` even_back); barbels a tenth of a pixel wide still drawn far off (`kinds.json` thin).

## The sounds (Kobina, 25 Dec 2026)

Real recordings, all CC0, from Freesound; how each was chosen and cut is in `tools/sound/{sources.json,bank.py}`.

| Heard | When | Recording |
|---|---|---|
| The rod swung | the cast | 507092, 447910, 792932, 507093 |
| Line off the spool | while the float flies | 507087 |
| The float lands, a nibble, the bite | small plops, the bite's bigger, at the float | 371313, 468861, 519006 |
| The reel wound | as fast as it is wound; it bogs down under a heavy fish | 464701 |
| The drag giving line | while the fish takes it, faster as it runs faster | 507095 |
| The line breaking | snap | 537084, 337668 |
| The fish thrashing, and flapping once landed | with each thrash | 450830 and the splashes |
| Splashes | a leaping fish, somebody in or off a jetty, a car, a boat's slap: by how fast and how heavy | 524524, 507093, 519006, 376198, 545823 |

The end of the player's own line is heard from nearer than it is (a float 30 m off is not heard at all over the sea). `Quality.splashSounds`: 6, 10, 16, 24 a second at most, Low to Ultra; 0 writes nothing.

**Where good sounds are found** (asked with links):

| Source | What it is | Used |
|---|---|---|
| Freesound (freesound.org) | recordings by their makers, each with its licence; the CC0 filter | yes |
| superwheat/sfx-mcp (the first X post) | a searchable list of CC0 recordings, most of them Freesound's | its list only; the package is somebody's code from the web and was not installed |
| sfxmint.com | generated sounds, CC0, behind an account | no: no account made, and synthesised sound was turned down on 27 Oct |
| OpenSFX (selimagirel; the second X post) | 72 small chip-like sounds, MIT | no: made for menus, wrong for a real place |
| OpenGameArt's fishing pack, ZapSplat | a few reels and splashes; ZapSplat asks for an account | no need |

## What was decided, and why

- **Kinds are added at the end, never put in between.** An area's shoals are saved in the order of FISH. An old area with 13 numbers is read with none of the new kinds, so it
  keeps what was drawn; the old kinds take their new look. An area drawn from now on has all 31. The masks hold 32 kinds.
- **A fish's kind, role and hunters** are packed as `species + 64 x role + 256 x hunters` (was 16 x role): room for 64.
- **Four levels, changed by size on the screen**, chosen in Rust with slack and crossed over by a dither. One buffer a kind a level, one array of pictures, so one draw each.
- **Pictures** 1024 on Ultra, 512 on High and Medium, 256 on Low: fetched when the eye first comes to the water, or with the first catch or the rod.
- **Low and Medium** have fish now, without plants, fewer and leaner, and a look of their own under water, since the player swims there.
- **A leap is worked out from the clock**, in Rust and in the shader alike, so nothing is sent for it. It goes out of the water as drawn there, wave and all.
- **The catch is a library model**, not part of the sea: it is placed, moved and taken away as the canoes are. The one in a canoe is placed where the 14 m canoe is, turned and
  stretched as she is, and lies on the sand as she lies.
- **A fish's far levels have no eye of their own** (a twentieth of the triangles for a pixel). The kit's pictures have a coloured pinwheel where the eye sits, which then showed:
  each kind's own eye is painted onto its head's picture instead (`pack.mjs` eyed).
- **On the fishing boat one fishes from her after deck**: from her wheel the rod went through the wheelhouse's wall and roof. The rod's key at the wheel stops her engine and walks
  the player out through her door and round it (2.2 s); their own keys, or the rod's again, take them off that way.
- **Whoever is put somewhere else with the rod out** starts with it put away: the old cast was carried along to the new place.
- **Fishing**: what bites is what swims there, of the kit's kinds only. A fish that is landed is not taken out of its shoal.
- **No fish swims higher than its water.** Some swam up to 0.9 m over calm water before; that was in the old code too. It is the one place the new layout differs from it on
  purpose, and the checks hold the old code with that line put right.
- **Which species are in the final build** is for later: `docs/assets-browser.md`, as Kobina asked.

## What it costs

- **Download** (once, when first near water): `fish.bin` 1,341 kB, and pictures 14.34 MB on Ultra, 4.26 MB on High and Medium, 1.20 MB on Low (with 26 kinds: 1,030 kB; 12.53, 3.71, 1.03). The sea's wasm is 920 kB
  (843 before the models were ported).
- **Triangles a fish**, on average: 924 / 376 / 128 / 52 from near to far (31 kinds).
- **Bytes a level** (all 31 kinds; `fish.bin` is these and 30 kB of names and numbers):

| Level | Triangles, all kinds | A kind | Corners | Bytes, all kinds | A kind |
|---|---|---|---|---|---|
| 1, near | 28,659 | 924 | 16,449 | 829,914 | 26.8 kB |
| 2 | 11,671 | 376 | 7,713 | 378,546 | 12.2 kB |
| 3 | 3,974 | 128 | 3,164 | 74,468 | 2.4 kB |
| 4, furthest | 1,597 | 52 | 1,199 | 28,766 | 0.9 kB |

- **In the water on High** (`lifecheck.mjs 10 --bench`, a swim over the shelf): 27 thousand triangles and 9.1 draws on average, 113 thousand at most; it was 261 thousand and 20.
  From over the water 1 thousand and 1.9 draws; it was 308 thousand. A full meadow 113 thousand; it was 507.
- **The catch**: pans 3.2 to 5.7 thousand triangles near and about 0.5 to 1.3 far, the heap 18.3 and 3.6, the canoe's 10.8 and 1.8, the sheet 3.6 and 1.1. 146 to 877 kB each, once.
- **Rust against TypeScript** (Node, this Mac, other sessions at work): a cell of the sea 0.74 ms against 2.22; the models 2.30 against 5.67; a river's world 0.37 against 2.04.
- **No frame times**: not taken, on Kobina's word.

| Quality | Low | Medium | High | Ultra |
|---|---|---|---|---|
| `fish` (at most) | 90 | 220 | 700 | 1,400 |
| `seaLife` (m) | 26 | 40 | 60 | 70 |
| `fishPictures` | 256 | 512 | 512 | 1,024 |
| `fishLod` | 0.35 | 0.55 | 1 | 1 |
| `angling` | 1 | 1 | 1 | 1 |
| `splashSounds` (a second, at most) | 6 | 10 | 16 | 24 |

```
Perf: the fish kit's fish, the catch, the rod
Scales with: how near and in view the shoals are, at most `fish` of them; the catch by what is placed; the rod is one fish, one line, one float
Frame, before -> after: NOT MEASURED (no frame timings, on Kobina's word)
Draws / triangles: in the water on High 20 -> 9.1 draws and 261 -> 27 thousand triangles on average; over it 308 -> 1 thousand
Main thread: a fish costs it nothing; the leaps, at most six at once, are followed in Rust a frame
Worker: a new cell of the sea 2.22 -> 0.74 ms, one that is there 0.11 -> 0.04   Download: fish.bin 1.34 MB and one of three picture files (1.20, 4.26, 14.34 MB)
Per preset: the table above
Bench flight: not run
Not measured: any frame time; any other machine
```

```
Perf: the reel's, the line's and the splashes' sounds
Scales with: splashes near enough to be heard, at most `splashSounds` a second; the rod is one player's
Frame, before -> after: NOT MEASURED
Main thread: a record a splash into the sound's ring, nothing when nothing splashes; no draws, no triangles
Audio thread (Rust): 28.6 / 29.3 / 35.8 / 50.0 us a block of 2,667 us, Low to Ultra (`tools/audioprof.mjs`), all sounds of the street with them
Download: bank.mp3 2.05 MB with all the game's recordings   Wasm: audio 42 kB
Per preset: splashSounds 6, 10, 16, 24; 0 writes nothing
```

On the graphics chip the pictures (1,024 x 640 a kind on Ultra; counted as square here before, so too high) take 27.1 MB on Ultra, 6.8 MB on High and Medium and 1.7 MB on Low (a byte a texel, a third more for the smaller ones);
the meshes about as much as their file. Only the preset's one picture file is fetched, and only when the eye first comes near the water, a catch or the rod: never
before the game can be played.

## Looked at, and what it showed

First round (25 Dec, 07:19, High, the playground; 18 pictures):

- **Leaping fish were bent like bananas**: a fish that goes all out swept its tail 0.37 of its length to each side. Now at most 0.15 (`kitFish.ts`).
- **The float hung on its side** under the rod's tip: it was turned towards the hand, not the tip. It is also drawn a little larger from afar (at least 14 pixels, was 9): from
  the game's own eye it could not be found at 26 m.
- **The left hand came off the rod in the cast**: it lay open beside it, as in the clip. It now goes from the crank to the butt and back.
- **The sheet of big fish lay half under the sand**: put down level on a beach that slopes. The catch now lies along the ground (`assetGeo.ts` placementMatrix).
- **The catch in the canoe lay under her net**. It is now ahead of it, under her foremost thwart.
- Sand shows inside a canoe drawn up on the beach: hers, not the catch's; told to craft-models.
- Right as they were: the float on the water, the fish on the hook and held up, the bent rod, the line, the heap of sardinella, the pans.

Second and third round (25 Dec, 07:58 to 08:03, High, the playground; 43 pictures):

- **The swim's bend is sideways**, seen from straight above and from the side (mackerel, sardinella, tilapia). It was still wide for a fish that cruises: its tail now sweeps
  at most a tenth of its length to each side, a seventh when it goes all out.
- **The tilapia was a pale clay fish**: glassy grey fins, a grey eye, its back in facets. Painted again: its scales and rays brought out, a dark back, a gold eye, dark smoky fins,
  the kit's black stripe along them gone.
- **The sheet shone like a balloon**, one corner white: it is cloth now (`catch.rs` CLOTH), and the soft blots of sand on it are faint.
- Right: the leapers (mullet, dolphinfish) are straight in the air; both hands stay on the rod through the cast; the sheet lies along the sand; the rod from a rock, a jetty and a
  canoe, its bend and its line; the fish on the hook under water; the float that hangs, pointing at the tip.
- Not seen in their pictures, so taken again: the halfbeak (behind a wave), the catch in the canoe's bows (the picture looked at her stern).
- **By the lagoon the player stood in the water's edge**: the place was inside the lagoon's drawn outline, where the ground is a metre higher than the water (the two do not agree
  everywhere). The button now stands them on dry ground with 44 m of water before them, found from the game's own terrain.
- **In the canoe the rod went away by itself**: found without the page (`examples/rod.rs waves`, new: five minutes with it in each craft in the sea's own waves, from four ways she may
  lie). Left alone a canoe drifts 20 to 60 m in two minutes, and the small one is turned over by a steep wave from the side after 79 s. While the rod is out she now lies to an anchor by
  her bow, carried out towards the deeper water, her bow kept to the waves, and is baled (`rod.rs` rod_moors). 15 of 16 last the five minutes; the small canoe was had over once, after 3.
- **The hands closed on nothing** for the first half second, until the rod's model had come: its button now waits for the model the first time (`angling.ts` presses).

Fourth to eighth round (25 Dec, 08:05 to 08:46; Low, Medium, High and Ultra in the playground, the full game on High, the editor's panes):

- **On the fish's far levels the eye was a pinwheel**, and a startled sardinella on Medium was bent nearly double: both mended (the eye painted on; the bend at most 0.135 of its length, a turn 0.7 of the kit's).
- **The mullet was pale from above**: its back is dark now.
- **The ceiling of Low's and Medium's water** ended in a hard line at the bed far off: it takes the water's own colour with distance now. Seen again: smooth.
- **The fish on the hook had no light under water on two presets**: a shader of its own that did not compile. Mended.
- **The rod's upper half and its line were lost against the sea** on High and Ultra (the sea is laid over what stands behind it): they carry the mark of what stands over the water now, and the rod is never thinner than most of a
  pixel (`src/render/rod.ts`, craft-models' file). The same mark for what leaps and for its drops.
- All 30 "swim beside" buttons, the shoal, both leapers, the catch, and the rod's six places pressed. The boat's and the lagoon's were wrong (above, "What was decided").
- The editor: the sea's animals, three kinds, the drawn areas and one of them: right. The tilapia's `Model` line was too long for its row: shortened.

- The full game on High (turn 9): the sardinella shoal, the open water, mullet seen from over the water, the pans and the sheet of fish on Labadi's sand, the
  croaker landed and the jack on the line: right. The white tips under a sardinella are its belly fins, as the kit paints them.
- **An empty lake on High, and why it is right**: at one spot of Weija's shore Low drew 16 fish, Medium 19 and High none. The shoals of a cell are dealt by the
  preset's own number of fish, so each preset has others; and in a lake's water one sees 20 to 25 m on High. Asked of the kernel at three spots of the lake: that one has
  none within 25 m on High, the other two one to four shoals.
- **The bed on Low and Medium**: under the plain sheet the sea's bed was the photograph from above, a dark smear. While the eye is under, the terrain now draws the bed it
  draws on High: sand, ripples, silt with depth (`terrain.ts` BED_SAND, `PlainUnder.bed`), and a faint net of light on it and on the fish. Over the water nothing changed.
- **The tide in a leap**: the shader took the sea with its tide (0.5 m either way), the kernel's `leap_at` took it at 0 m. A small jumper's time to the surface was out by up to
  half a second, and it was told the height of a wave gone by. Both have the tide now (`life.rs` `over`, `seaUp` in `seaLife/index.ts`); with the sea at 0 m every number is as it was.
- **Rain under water**: with the eye under, Low and Medium drew the falling drops in the water, and High a grey band over it with a hard edge (the rain's far tubes above the
  sea's level). `Weather.under(on)`: not drawn while the eye is under, on every preset.
- **The waterline on Low and Medium**: with the eye within some 25 cm of the sheet the near plane (20 cm) cut it open, a dark band above or below. It comes in to 3 cm while the eye
  is within 40 cm of the water (`PlainUnder.near`).
- **A boat from below on Low and Medium**: her hull and the drops she throws show (turn 14). Her trail of foam does not: `wakeRibbon.ts` (sea-surf's) folds it away whenever the eye is
  under it. The surface from below hangs 8 cm over the sheet and marks the stencil as the sheet does, so it would show if that rule were lifted. On High she has her trail from below.
- **A sardinella at a shoal's edge stood folded in the middle**: a cruising fish now bends a quarter as far as the kit lets it (was not quite half), its tail at most a tenth of its
  length to each side, and that goes for a quick one too: only one that is startled, hunts or drives up to a leap bends further. Turn 13 still had some hanging their heads aside: a sardine cruises at five lengths a second, which counted as all out, and the kit then
  swings the whole body from the head. Now a third as much for one that is only quick, and its tail sweeps 0.08 of its length each way (was 0.1).
- The full game on Low and Medium (turn 12): the open water with the bed of sand, sardinella, mackerel, the sea from half a metre and from 12 m: right. The fish at night on
  Medium: dark shapes in dark water, nothing that glows. The landed mullet on Ultra hangs from the line, but only its tail was in the picture.
- **A pale pointed patch behind the breast fin of a near barracuda and mullet, their tails gone** (told by sea-surf): not the sea's pass, nor the skin or the mesh. The near plane, 20 cm
  from the eye, cut the fish open, and the patch was the inside of its far side. Under water it is now 5 cm (`submerged` in `main.ts` and `surf.ts`), on all presets: nothing is seen far off
  there, so the depth is still fine to a few millimetres at the end of what is seen (worked out, not measured).
- The snapper's white spot under its back fin is in the kit's own painting (`shibudai`): left.
- Turn 13 on High: rain over the water and none under it, the fish at night (faint dark blue on black), the halfbeak 0.1 and 0.15 s out of the water with its ring of drops: right.
  The boat's wake from below was looked for 16 m beside her line (she keeps to her own); the picture tool now goes where she is.
- Turn 14: a barracuda and a mullet a hand's breadth from the eye are whole on Low, Medium, High, Ultra and in the full game on High; no sardinella or anchovy folded on any of them.
- Turn 15, High at the waterline with the near plane at 20 cm and at 5: at 20 it cut the sea's surface open with straight edges, at 5 the surface is whole. Seen there as well: a faint upright step where the
  water's edge leaves the top of the picture. It is in the sea's own pass (the band is there at 20 cm too): told to sea-surf, with a picture. The waves were not the same in the two sets.
- The rod's six places on `playground/shore.html` (beach, rock, jetty, canoe, fishing boat, lagoon): pressed and looked at, right.
- A swell higher than the seat was drawn over the hips of whoever sits in a canoe (High). That is in the sea's own pass: told to sea-surf, with a picture.

- **Every fish was lit flat, a brightness a triangle** (seen as hard-edged patches on the mudfish's back): three.js lights a model without an attribute called `normal` flat, by itself
  (`WebGLPrograms.js` `flatShading`), and the pack's normals are `a1`. I had first put the patches down to the sea's net of light (`composite.ts`), wrongly: taken back with sea-surf. They go under both names now, the same array (`kitFish.ts`): nothing more is stored or sent.
- **The parrotfish's head on Ultra** (sea-surf saw pale hard-edged triangles from the forehead over the eye): the same flat light, and gone with it. Seen a hand's breadth away from the side, the
  front and above. The pale streaks before its eye are the kit's own painting (`budai`). From above, a few soft lighter bars cross its crown, where the kit's picture is drawn out over the back: left.
- **A big mudfish lay half in Weija's mud**: a fish's height over the bed was reckoned for its middle, not for its belly at the bottom of its rise and fall. Now its belly stays clear, for
  every kind on every preset (`life.rs` `group`; the same line in `lifecheck.mjs` and `rivercheck.mjs`).
- **A hard line across deep water on Low and Medium** was the web page: the ground writes 0.9 in alpha (`terrain.ts` GROUND_MARK, since db7fcaef), those two presets have no last pass to
  fill it, and a tenth of the page's own light blue came through all ground, on land too. The canvas has black behind it now (`style.css` `#c`). Looked at on both at La: the sand is a
  little darker, as its shader makes it. High and Ultra never showed it.

- **A mullet held up on the rod in the full game on High**, from the game's own eye: whole, on the line by its mouth, its name, length and weight shown. The picture before it was taken 6 s late, when it had gone.

Not looked at: the landed fish on Ultra from the side; the near plane of 5 cm in the full game on Low, Medium and Ultra (seen there on the test page only).
Sheets: `docs/screens/look/fish/our-five.jpg` (our five from three sides), `rod-and-parrotfish.jpg`, `old-new.jpg` (the old fish and the new), `final.jpg` (the presets, the game, the catch, the rod).

## What the lead asked on 25 Dec

1. **The tilapia read as a bluegill**: it was one. Now the kit's cichlid (table above). In the editor a fish's row says whose model it is and how near
   (`Model`: "the Fish Kit's: same genus"). Names, in the editor and on the line, are those of Ghana's fish; the table says where a model is a stand-in.
2. **Fish that looked arched up and down**: the swim moves a fish only to its sides (the kit's `fishH` and the bend are added to the side axis alone: `kitFish.ts`
   SWIM_FAR, the kit's own code for the near levels), so what the picture showed was the sideways bend seen from above. Looked at since
   from straight above and from the side: it is sideways. It was also stronger than a cruising fish's: its tail now goes at most a tenth of its length to each side, and a turn bends it
   less than half of what the kit allows, and at most 0.7 of it when it hurries.
3. **The pictures' size**: above. One set a preset, after the game can be played.

sea-surf (25 Dec): the light under Low's and Medium's water now goes down with the clouds and the rain as High's does (`plainUnder.ts`, `Weather.sunShare`); what it
borrows of the haze goes back the same frame. A boat's wake from below: above.

## Proved

- `node tools/sea/lifecheck.mjs 10`, `5`, `14`; `node tools/sea/rivercheck.mjs 60`; `node tools/sea/modelcheck.mjs`: the Rust against the TypeScript as it was at b5d1f4cc, the same
  to the bit. What was changed on purpose is listed in `lifecheck.mjs` SINCE.
- The leaps: 92 fish, at most 8.1 m/s and 17.4 rad/s between two frames, none missed in 795 moments in the air.
- After our own five and the sounds: `swim.mjs --check` (the kit's shader to the byte), `modelcheck`, `lifecheck 4` and `rivercheck 30` the same to the bit, `examples/rod.rs` all right, `tsc` clean;
  the crates' own tests: accra-sea 83, accra-phys 14 (`--lib`), accra-audio 2.
- The sounds in the game (`tools/fish/rodhear.mjs`, High and Low, 45 s each): each of cast, line, plop, nibble, bite, reel, drag and thrash is played when it happens; the recording's peak is
  -19 dBFS. A mullet's leaps are heard in the full game (`game.mjs heard:mullet`). Whether they sound right is Kobina's to say: nobody has listened yet.
- The rod without a page (`examples/rod.rs`, five parts, all right again after the last change; 16 of 16 last five minutes in the waves but the small canoe once): casts of 6.9, 17.2 and 32.0 m for 0.05, 0.6 and 1.4 s held; a sardinella landed in 17.5 s, a mullet of 0.9 kg in 20.8, a jack of 5 kg
  in 33.5, a barracuda of 9 kg in 47; a jack wound in hard broke the line at 22.1 s; left alone it got off at 9.5 s; not struck, it goes. The rod's tip never touched the ground.

## Touched in others' files, a few lines each

`src/render/terrain.ts` (BED_SAND and its net of light: the bed under the plain sheet), `src/render/weather.ts` (`under`), `src/render/materials.ts` (HAZE_FOG goes to all haze when the haze is near, for a plain sea seen from inside), `wasm/accra-phys/src/craft_ride.rs` (a paddler's arms are the rod's while it is out),
`wasm/accra-sea/src/fleet.rs` and `src/gen/place/aquatic.ts` (the catch, laid last from numbers of its own: what else a beach has lies where it lay),
`src/render/assetGeo.ts` (HOLD), `src/render/rod.ts` (as above), `src/core/quality.ts`, `src/main.ts`, `src/game/{game,shared,input}.ts`, `wasm/accra-phys/src/{lib,layout}.rs` (in `lib.rs` also: no paddling while the rod is out), `src/playground/{shore.tsx,shoreLife.ts,shoreSea.ts,surf.ts}`.

## Fish on the market stalls (25 Dec 2026)

Kobina: "they are wayyy better fish models ... replace our lower quality fishes with them". Every fried and smoked fish on the stalls came from `smoked-fish.zip`, a scan of two smoked
mackerel with no licence, or was a painted blob. They are the kit's now (CC0); nothing uses the scan, and its credit is out.

| Piece | Before | Now | Triangles near / middle |
|---|---|---|---|
| `fried-fish-tray` (kenkey, waakye, the beach bars, grill, food case) | the scan | mackerel, head off, fried; his remesher from the kit's source mesh to 132 and 28 a fish (1.3 and 6.1 mm off) | 1,245 / 162 -> 1,197 / 152 |
| `fish-bouquet`, `-b` (the smoked fish seller's basin) | the scan, seen flat | mackerel, head off, smoked, some of its silver left; a forked tail for the same triangles, near and middle | 824 / 161 and 984 / 197, as they were |
| `fish-tray`, `fish-heap` | the scan, headless | whole sardinella, smoked; graded along the fish (dark back, head and gill, gold flank: `market/fish.py` `graded`); on the tray heads in, tails to the rim | 620 / 90 and 500 / 87, as they were |
| the `fish` bed in the kiosks' food trays, the plate on the kenkey sign (`dish4`) | painted blobs | whole sardinella, fried, pictured in Blender | the same pictures' places |
| `plantain-roast`'s flesh | cut from the scan's belly | the grain of Poly Haven teak_veneer (CC0), recoloured | 292 / 60, as they were |
| `accra/catch#6`, Fresh fish stand (new, in the editor's library, Accra coast) | none | a trestle table under a plastic cover, the pans of sardinella, mixed fish and mackerel on it (`catch.rs` `table`) | 12,542, 5,017 past 7 m, 2,530 past 22 m |

- `tools/trade/kitfish.py` makes them: the kit's mesh and finished picture, head off or on, no breast fins, tail and fins cut out along their painted edge, the skin browned or smoked from its own
  scales and stripes. `stands/fish.py`, `market/fish.py` and `booths/food.py` take them from `pipeline/cache/trade/kitfish/`.
- Order to make it again: `kitfish.py`, `stands/fish.py`, `stands/pictures.py`, `stands/pieces.py`; `market/make.py` (whole: it bakes the middle forms); `booths/food.py -- fish,dish4` (Blender), `booths/tex.py`,
  `booths/booths.py`; `pack.py`.
- **Only the fish changed.** Before anything was touched `pack.py` was run as it stood into a folder of its own and gave today's `trade.bin`, pictures and tables byte for byte. After: of 497 meshes 14 differ, the five fish
  pieces and the nine middle forms of stands that hold them; the drinks' tables are the same; of the pictures only the cells of the fish and the plantain (outside them the encoded file is as near its source as before).
  The one stand whose box moved is `smoked-fish-bare`, by up to 5 mm.
- `trade_close.*` was left as it is: run today, `pack.py` makes it smaller (678 KB for 987) with the drinks session's unpublished `lean.mjs`. That is theirs to publish.
- **What the first look in the game (32 shots, High and Low) found, and was changed**: the smoked sardinella, pale and with their tails hidden in the middle, passed for sweet potatoes (darker, tails out); the fried
  mackerel, blotched evenly brown with round ends, for firewood (its own stripes kept, a gold belly, a pale cut with the hollow it was gutted from, 0.82 as thick); square tails on Low (forked); a white glare in the
  fresh pans, off the dark skins under the fish (`catch.ts`: what lies in the dark does not shine).
- Bytes of the stands' pack: 17,654,454 before, 17,609,912 now.
- **The second look in the game** (25 Dec, 17:22: 35 shots, 19 on High and 16 on Low, every one opened at full size; `docs/screens/look/fish/stalls-in-game.jpg`, not in git): kenkey, waakye, the bar's table and counter, the smoked fish
  seller, the food kiosk, the timber kiosk's trays, the fresh fish stand. Fried mackerel, basin, tray, kiosk beds and fresh pans are right on both; the glare is gone. Left as they are, all small: from the side in an umbrella's
  shade, 2 m off and more, the dark fried fish still look a little like firewood; on Low the smoked tray is one baked picture, blurred from under a metre, and the basin shows its dark middle from above; the front of the fresh
  pans is thin of fish and what lies under them is a smeared picture of skins, seen from under a metre and a half.
- Not looked at in the game: Medium and Ultra, night, the heap in its basket but for a corner of it, the plate on the kenkey sign (`dish4`).

```
Perf: the fish on the market stalls
Scales with: the stands placed near, as before (their own caps); the fresh fish stand with how many are put down
Frame, before -> after: not measured (no timings, by order of 25 Dec)
Triangles, near / middle: fried tray 1,245 / 162 -> 1,197 / 152; every other piece the same; fresh fish stand (new) 12,542, 5,017 past 7 m, 2,530 past 22 m
Draws: the stands' as before; the fresh stand draws as the catch on the beach does. Programs: none new. Pictures: none new
Download: the stands' pack 17,654,454 -> 17,609,912 bytes. Main thread, worker: nothing new a frame
Per preset (`tradeNear`, unchanged): High and Ultra the near form within 28 and 45 m, then the middle one; Low and Medium the middle form alone. No new Quality field
Not measured: every frame time, on every preset
```
- No new picture: the stalls' fish lie in the same cells of the stands' own pictures; the fresh stand uses the sea's (`public/fish`), loaded only where a catch stands.
- The packs, caches and scripts as they were: `pipeline/cache/trade-before-fish-25-dec/` (110 MB, not in git).
- To shoot a stand alone on Labadi's sand: `tools/fish/game.mjs --shots=stall:<asset>:<eye x/height/z>:<looks at>`.

## 2 Jan 2027: the rod from the fishing boat and from a seat

- **Y at the wheel** takes her rod: he walks out of the wheelhouse to the after deck by its door (from beside the wall too: he went through it, `housed`), and a press while he is still climbing aboard is kept
  till he can (`rod.soon`). Y again puts it back in its holder.
- **Sitting**: he throws, strikes and lands a fish on the hero's dock with his legs over the edge (`errand.rs`).
- With nothing pulling, the handle winds about twice as fast, so a fish that swims at him is kept up with. From a deck high over the water a fish is lifted from as near as it can come (it was never near enough).
- Checked with `rodlook.mjs`, `buttons.mjs --page=shore` (all six places) and `game.mjs` (idle, wait, play, show) on High.

## TypeScript left, and why

`src/render/seaLife/{index,kitFish,splash,heroFish}.ts`, `src/render/catch.ts`, `riverLifeDraw.ts`, `src/render/water/{plainUnder,plainFresh}.ts`: three.js objects, buffers, shaders and pictures. `src/gen/place/seaLife.ts`, `handlers.ts`,
`riverWorker.ts`: messages and the call into Rust. `src/game/angling.ts`: the page's side of the rod, from numbers the kernel sends. `species.ts`: a table. `surfFish.ts`, `shoreFish.ts`:
buttons of the test pages.

## To make the pack again

`models/fish-kit/` (not in git) holds the 26 kinds used, both sizes, with the kit's code and licence; the whole kit is in `fish-kit.zip` on the external drive. What was made on the way (300 MB) is
deleted. `node tools/fish/kit.mjs prep <the kit's names>` (it opens a page: in a turn), then `node tools/fish/levels.mjs` for the steps and `node tools/fish/pack.mjs`.

## Not done, and for others

- `wasm/accra-phys/examples/draincut.rs` does not build (an argument missing since `mesh` got one), so `cargo test` there needs `--lib`. Not this session's.
- No Fishing Beach is saved in `world.json` yet, so in the city the catch shows only where one is drawn or a catch is placed.
- Nobody has listened to the fishing sounds yet: Kobina has the files (25 Dec, `docs/screens/look/fish/sound/fishing-sounds.m4a`, not in git).
- At La the lagoon's ground stands higher than its water in places (the terrain's).
- The full game says once as it loads "Mismatch between texture format and sampler type" (High) or "glGetProgramiv: Program object expected" (Medium). Both come with all of this switched off too.
- Told to others: sand inside a canoe on the beach (craft-models), idle canoes that drift (water-ride), a swell over the hips of who sits in a canoe (sea-surf: `aboard` in `composite.ts`).

## Files

Uncommitted on 25 Dec 2026 and this session's (each file's new lines compared with what this session wrote). Where others changed a file too, the note says which parts are these.

Added:

- docs/assets-browser.md
- docs/worklog/fish-session.md
- public/fish/fish.bin
- public/fish/fish_1024.ktx2
- public/fish/fish_256.ktx2
- public/fish/fish_512.ktx2
- src/credits/models.json (the rows of the Fish Kit and the Freesound recordings of the reel, the line and the splashes, and the row of the smoked-fish scan taken out; the list is the lead's, other rows others')
- public/credits.html (written by `node tools/credits.mjs` from that list; run it once more after the last change to the list)
- src/game/angling.ts
- src/playground/shoreFish.ts (but the canoe, boat and lagoon spots: the riding and swimming sessions')
- src/playground/surfFish.ts
- src/render/catch.ts
- src/render/rod.ts (made by the craft-models session; from here the line's material, and the rod no thinner than half a pixel)
- src/render/seaLife/fishAt.ts
- src/render/seaLife/fishGlsl.ts
- src/render/seaLife/heroFish.ts
- src/render/seaLife/kitFish.ts
- src/render/seaLife/light.ts (but the net of light, `SEA_NET_GLSL`: another session's)
- src/render/seaLife/splash.ts
- src/render/seaLife/vendor/fishKitSwim.ts
- src/render/water/plainFresh.ts (but `freshRings` and the rings sent along: another session's)
- src/render/water/plainUnder.ts
- src/sound/page.ts
- tools/fish/buttons.mjs
- tools/fish/draw.mjs
- tools/fish/game.mjs
- tools/fish/kinds.json
- tools/fish/kit.html
- tools/fish/kit.js
- tools/fish/kit.mjs
- tools/fish/levels.json
- tools/fish/levels.mjs
- tools/fish/look.mjs
- tools/fish/mesh.mjs
- tools/fish/own/make.py
- tools/fish/own/make.sh
- tools/fish/own/pics.py
- tools/fish/own/species.json
- tools/fish/own/view.py
- tools/fish/pack.mjs
- tools/fish/rodhear.mjs
- tools/fish/rodlook.mjs
- tools/fish/swim.mjs
- tools/fish/withlock.sh
- tools/sea/modelcheck.mjs
- tools/sea/rivercheck.mjs
- tools/sound/hear.mjs
- tools/sound/mix.mjs
- tools/trade/kitfish.py
- wasm/accra-audio/src/run.rs
- wasm/accra-phys/examples/rod.rs
- wasm/accra-phys/src/rod.rs
- wasm/accra-sea/src/catch.rs
- wasm/accra-sea/src/fleet.rs (only the catch: `CATCH`, `Rnd`, `landed` and its call; the rest is the craft-models session's)
- wasm/accra-sea/src/heard.rs
- wasm/accra-sea/src/river_life.rs
- wasm/accra-sea/src/seamodels.rs

Changed, all of it here:

- docs/worklog/markets-market.md
- docs/worklog/markets-stands.md
- src/editor/modules/seaLife.tsx
- src/editor/modules/seaParts.tsx
- src/editor/panels/seaLife.tsx
- src/editor/panels/seaPart.tsx
- src/editor/toolAvailability.ts
- src/gen/place/seaAmbient.ts
- src/gen/place/seaLife.ts
- src/render/fountain/index.ts
- src/render/fountain/riverLife.ts
- src/render/fountain/riverLifeDraw.ts
- src/render/fountain/riverWorker.ts
- src/render/fountain/rivers.ts
- src/render/materials.ts
- src/render/seaLife/index.ts
- src/render/seaLife/models.ts
- src/render/seaLife/species.ts
- src/render/tradeKinds.json (one row, `smoked-fish-bare`: its box)
- src/render/water/seaParts.ts
- src/render/weather.ts
- src/sound/bus.ts
- src/sound/mixer.ts
- src/sound/mixer.worklet.ts
- src/wasm/audio/accra_audio.wasm
- tools/audioprof.mjs
- tools/sea/lifecheck.mjs
- tools/sound/bank.py
- tools/sound/sources.json
- tools/trade/booths/food.py
- tools/trade/market/fish.py
- tools/trade/market/source.py
- tools/trade/stands/fish.py
- tools/trade/stands/pictures.py
- tools/trade/stands/pieces.py
- tools/trade/stands/source.py
- wasm/accra-audio/src/bank.rs
- wasm/accra-audio/src/engine.rs
- wasm/accra-audio/src/layout.rs
- wasm/accra-audio/src/lib.rs
- wasm/accra-audio/src/shot.rs
- wasm/accra-sea/src/life.rs

Changed, with others in the same file:

- ATTRIBUTION.md (the section on `public/fish`, the two rows of the stalls' fish and the plantain's flesh, the sound rows of the reel, the line and the splashes)
- src/core/quality.ts (`fishPictures`, `fishLod`, `plainUnder`, `splashSounds`, `angling`, each with its four values; the values and comments of `seaLife`, `seaLifeCap`, `fish`, `seaAmbient`)
- src/data/worldEdits.ts (one comment, where `chase` is laid out)
- src/game/game.ts (`angling`, the messages `rod` and `rodFish`)
- src/game/input.ts (the buttons `cast` and `rod`, on the keys, the mouse and the pad)
- src/game/shared.ts (`BTN.cast`, `BTN.rod`, `ROD_OFF`, `ROD_REC`, `R`, `ROD`, the messages `rod` and `rodFish`)
- src/game/sound.ts (the rod and the splashes; the craft's engines are the riding session's)
- src/gen/place/aquatic.ts (`CATCH` in `nameOf`; the rest is the craft-models session's)
- src/gen/place/handlers.ts (`freshLevel`, `riverModels`, the plants alone in `sealifeModels`)
- src/main.ts (`plainUnder`, `plainFresh`, `submerged`, `angling`, sea life under the plain sheet and in a lake, `placedAssets.pictures`)
- src/playground/shore.tsx (the Fishing group: `shoreFish`, `angling`)
- src/playground/shoreLife.ts (`Angling`, `SoundMixer`)
- src/playground/shoreSea.ts (`assets.pictures`, `PlainUnder` with the sea; the lagoon's is another session's)
- src/playground/surf.ts (sea life, the catch by the canoes, `plainUnder`, `submerged`)
- src/playground/surfBar.ts (the Fish word, its list and its buttons)
- src/render/assetGeo.ts (the catch: `isCatch`, `HOLD`, lying along the sand)
- src/render/kit/models.ts (`CATCHES`)
- src/render/placedAssets.ts (the catch's material and pictures)
- src/render/terrain.ts (`BED_SAND`, `uCaust`; the net's own pattern and the wet sand's edge are others')
- src/style.css (`#c`: black behind the picture)
- src/workers/game.worker.ts (`set_rod_clips`, `rod`, `rodFish`)
- wasm/accra-phys/src/craft_ride.rs (a paddler's arms are the rod's while it is out)
- wasm/accra-phys/src/layout.rs (`B_CAST`, `B_ROD`, `ROD_OFF`, `ROD_REC`)
- wasm/accra-phys/src/lib.rs (`rod` and its calls, no paddling while it is out)
- wasm/accra-phys/src/touch.rs (`EV_SPLASH`, `hear`; the water's own level is the swimming session's)
- wasm/accra-sea/src/lib.rs (`catch`, `heard`, `river_life`, `seamodels` and what of `life` is called from the page)
- src/wasm/sea/accra_sea.js, accra_sea.d.ts, accra_sea_bg.wasm, accra_sea_bg.wasm.d.ts (built from every session's Rust)
- src/wasm/phys/accra_phys.js, accra_phys.d.ts, accra_phys_bg.wasm, accra_phys_bg.wasm.d.ts (built from every session's Rust)

Deleted:

- src/gen/place/seaLayout.ts (in Rust now: `life.rs`)
- src/render/fountain/riverModels.ts (in Rust now: `seamodels.rs`)
- tools/trade/market/fishview.py (it pictured the scan)

Not this session's, though they are about the stalls: `tools/trade/pack.py`, `tools/trade/bottles/{drinks,pack,rings}.py`, `tools/trade/lean.mjs`, `src/render/tradeBottles.ts`, `tools/vite.drinks.config.ts` (the drinks session's). The stalls'
packed files (`public/textures/trade*`) are not in git, so there is nothing in them to divide: this machine's hold the fish and the drinks as they were published. The sound bank (`public/data/v1/sound`), the kit and what our own
five are made from (`models/fish-kit`, `models/fish-own`) are not in git either.
