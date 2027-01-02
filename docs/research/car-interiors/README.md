# Interiors for the street's vehicles

Research, 30 Dec 2026. Kobina: "our street vehicle interiors need up upgrades as well. there's a style we use to fill in the interior of
those that need some but it's crude and the design looks like crap, plust I on't think it's well optimised. i want us to do research, design 20 modern
interiors, dashboards, door inner panels, roof, seats, trunk, under bonnet with pictures, (at least 2 for each vehicle type, base of vehicle type
commonness) and use the designs. Design with the free nano banana 3 with higgsfield." His answers: the pictures free, run by him in Cowork; sources real
modern cars anywhere, large modern AAA games, papers and talks, open source and web demos.

**Fitting a design to a vehicle: read `RULES.md` first** (every correction Kobina made on the first two, and the checks). The page to look at and answer: `page/index.html`. The designs are written once, in `page/designs.js`; the page and the prompts read them.

| File | What |
|---|---|
| `RULES.md` | the rules for every vehicle's inside, from his corrections of 31 Dec 2026, and what to run before one is shown |
| `reports/today.md` | what is wrong today, counted and photographed; how far off an inside shows; the traffic's shares |
| `reports/real.md`, `reports/games.md` | real vehicles 2019 to 2026; games, techniques, models, pictures as textures |
| `prompts.mjs`, `pictures.json` | the 145 prompts. `node prompts.mjs` writes them out as `cowork-run.md`, `--fix=<ids>` one design's again as `cowork-fix.md`; both were taken out on 31 Dec 2026, with the pictures made |
| `shoot.mjs`, `count.py`, `far.mjs` | the pictures and numbers of `today.md`; `check.mjs` opens the page and works it |

## Pictures

Higgsfield's free Nano Banana 3 is refused from Claude Code and allowed in Claude Cowork and Claude chat. At Kobina's word the run of those prompts was started in his Claude chat on 30 Dec 2026, 17:25. Its 7 days end about
2 Jan 2027, 08:20 in Accra (worked out from the plan's start, 26 Dec 2026 08:20 UTC, not read from his account page). The chat lists the job ids;
`collect.py` keeps them in `jobs.json` and fetches the pictures into `page/img/designs/<design>-<view>.jpg`, where the page picks them up. The run ended at about 22:05 the
same day: all 145 made, none failed, 0 credits spent on them. **Nine front views sent
back on 30 Dec 2026, 18:06** (`prompts.mjs --fix=…`): H2, H4, M1, M2, C1, P1 and P2 had come out as copies of vehicles on sale, so their
dashboards have shapes of their own now (P2 loses its tall screen for one long low one); S2 and S3, like H2, M2 and P2, had front seats without headrests. Seven came back right; H2 (now a Golf GTI)
and S2 (now a Porsche 911) were sent back once more at 18:29 with new dashboards, and that second try is right: neither is a copy of a real car any more.

**All 145 looked at, 30 Dec 2026.** The views of each design agree with each other, and none is bad enough to make again. Known faults, all put right by the model and not
by another picture:

- S3's engine picture had part of Honda's badge at its bottom edge, S1's the tip of a winged badge and M1's the tips of some lettering: `collect.py` trims those edges off. H3, H4, C1, P1 and P2 show the
  top of an empty badge shape there. Nothing of the grille is used.
- H2 and H5 show no rear seat behind the boot; H4's boot belongs to a taller car; H3's seat back has one hook, its front view one a side.
- H5's, S3's, P1's and P2's consoles are cut off at the edge of the dash sheet; U1's door is cut at the bottom; B1's dash, console, door and roof and B2's door are cut-outs with some of the bus round them.
- B1, M1 and M2 have a street or fields outside the windows in some views: never taken into a texture.
- Some steering wheels have an empty ring or oval in the middle (H3, S2, B1, M1, M2): ours to fill or leave plain.
- The 14 made again (31 Dec 2026): H3's seat back has an oat pocket its front view does not show, its boot belongs to a taller, dark grey car and its engine picture to an oat one; U2's roof has four small
  lamps where one was asked for; both dash sheets still show the steering column's cover, U2's over a little of the dash. U2 has open country outside in its cabin, boot and engine pictures: never taken into a texture.

The pictures (about 92 MB) are kept out of git, as the other pages' are; `jobs.json` has every job's id.

One front view a design first, and every other view made from it as reference. The dash and the seats are sheets of three and four parts in one picture (`games.md`
advises one part a picture): at 2K each part still has more pixels than its place in the texture, and parts drawn together match each other.

## Decided (his to change; a change is dated here)

| # | Decision | Why | Turned down |
|---|---|---|---|
| 1 | Twenty: hatchbacks and taxis 5, saloons 3, SUVs 3, trotros 3, pickups 2, vans and trucks 2, buses 2 | the simulation's own shares (37, 18, 20, 14, 9, 2, 1%), two at least each | an equal share; `real.md`'s split, which counts vans and trucks as two types |
| 2 | Real shapes from one kit of parts, fitted to each cabin by the packer | doors open; views of a generated picture disagree | interior mapping; parallax on cards; a photo on a box |
| 3 | Pictures give colour only: one array layer a design, one material | no draw added for the street's cars | a sheet a model |
| 4 | Grain and stitching from small tiled textures through `src/render/antiTile.ts` | sharp close up at little memory | larger sheets |
| 5 | Dials drawn in the dash's shader, live in the player's own car | sharp, no pass | painted dials; canvas |
| 6 | Two levels: full for the player's car and any opened one (three at most), a lighter one for the rest | games keep two | one level, as today |
| 7 | Boot and engine drawn only while open | unseen when shut | always |
| 8 | Far glass takes its design's tone | past 25 m the tone is what is left (`today.md`) | one dark glass |
| 9 | Occlusion baked with the doors open and the glass out | door cards go black otherwise | baked shut |
| 10 | Starts in `playground/interiors.html` | his rule | straight into the city |

Keep: the wheel and the hip point where the driver's pose has them (`tools/npc/cabin.py`, `WHEEL_C`, `WHEEL_R`).

## Depth without triangles (30 Dec 2026, his question)

A triangle goes only where an edge is seen against something else or where a part sticks out or sinks by more than about 1 cm. The rest is shading. In order of what it gives for its cost:

1. **Shadow baked in** (occlusion, a value a corner and finer in the sheet): under the armrest, in the pocket, between cushion and back, round the visors. Nothing a frame.
2. **Relief from a detailed original**: each part is made once in full detail, brought down by his remesher step by step, and its lost shape written into a normal map by the remesher's own bake (`wasm/remesh-core/src/bake.rs`),
   as the train's seats were. Seams, quilting, vents, speaker holes, panel gaps.
3. **Rounded shading on few triangles**: the original's own directions at the corners, so a bolster of a few faces reads as round.
4. **Each material its own shine and grain** (cloth, leather, plastic, metal), through `src/render/antiTile.ts`.
5. **Real sinking, only in small patches**: door pocket, vents, cup holders, speaker; the masts' cabinet relief (`src/render/masts.ts`, twelve steps), High and Ultra, the player's own or an opened car. Never across a whole door:
   its open edge would show flat.
6. **Under the bonnet it is all relief** (changed 31 Dec 2026, his call: "the engine side of the bonnet doesn't matter so much so if they can be flat with PBR and POB that only shows when open that will save us a lot"; POB read as parallax,
   POM). One flat sheet across the opening and one behind the bonnet's skin; the engine and the pressed ribs are height maps marched through by the pixel, by a program of its own that is used only while a bonnet is open. An opening has
   its own rim round it, so the flat edge of point 5 never shows. High and Ultra up to 16 steps and the sun's shadow, Medium 10 steps, Low the flat picture. Turned down: blocks and hoses as triangles (as first built, 1,184 and 1,674).

| Triangles, High | Player's car or an opened one | Other cars near |
|---|---|---|
| Front seat, each | 900 | 250 |
| Rear bench | 900 | 250 |
| Door card, each of four | 450 | 130 |
| Roof lining | 350 | 60 |
| Dashboard | 2,000 | 500 |
| Steering wheel | 900 | 200 |
| Console | 600 | 150 |
| Boot, only when open | 900 | 0 |
| Engine bay and the bonnet's back, only when open | 100 (counted: Golf 78, trotro 38) | 0 |
| All | 9,350 (limit 12,000) | 2,180 (limit 2,500) |

Limits to build to, not measurements.

## The sheets' size and what it means for twenty (31 Dec 2026)

After his "the textures are really low res": High and Ultra have 2,048 a design (they had 1,024) with the dash as wide as the sheet, Low and Medium 1,024 (they had 512).

| A design's sheet | On the card, colour and relief | To fetch |
|---|---|---|
| 2,048 (High, Ultra) | 11.2 MB | about 5.3 MB |
| 1,024 (Medium; Low has the colour alone) | 2.8 MB; 1.4 | about 1.4 MB; 0.9 |

Twenty at 2,048 would be 224 MB on the card and 105 MB to fetch, so in the game a sheet comes with the car that needs it: the large one only for the car you are in or have opened, the small one for the
light form of the others, and a fixed number of each held. This is built with the wiring, not before. The playground loads its two whole.

## Limits set, not measured

The table is on the page ("What it costs"). Checked 30 Dec 2026 in the running game, High and Ultra: the near vehicles' program reads 7 textures in its fragment shader of the 16 allowed (11 with the vertex shader's), so the colour and the relief arrays both fit.

## His calls (open)

**His verdicts, 30 Dec 2026.** Keep: Loom, Redline, Daily, Shift, Avenue, Apex, Commuter, Summit, Family, Shuttle, Volt, Site, Ranch, Rounds, Haul, Citylink, Longroad and Mate (18).
Change: **Pebble** ("make the moss black") and **Trail** ("there are too man unnecessary ornaments and they need to go. make the olive green black as well"): both rewritten in `page/designs.js`, their
14 pictures made again in the same free chat (0 credits), fetched and looked at on 31 Dec 2026: Pebble's green is black, Trail is black and plain with no bolts, straps, orange or hatches. He has not judged
the new ones yet. **Mate**: "keep and start building", the same night. The seven questions: not answered; the first choice of each on the page is what is built until he says otherwise.

**Open on 31 Dec 2026, once all were built**: Pebble and Trail in black, as they now stand in the Mini and the G-class; which vehicles should wear Daily, Shift and Volt; the vehicles' Ahenfie names
(`src/npc/names.json`, mine); how deep the picture may sink close up in the game (`closeReach`, on the page only until he has seen it); a driver's-eye camera, and bonnets and boots that open in the game (neither exists). Side mirrors that break off are asked for
and not built (they are marked, and swing with the door). Longroad waits for a coach to put it in.

## Checked: the cover between a door's skin and its inner panel (Kobina, 31 Dec 2026)

"the cover between the door panels and the inner panels have issues as well. pls check it". Looked at close up on both cars, whole, the panel alone and the
body alone (`tools/npc/insideshots.mjs --edges [--hide=cabin|body]`), and measured on slices. Nothing changed yet: waiting for his word.

| | What is seen | Why | Whose |
|---|---|---|---|
| 1 | Golf, passenger: the door's edge changes from blue to grey and black in blocks | about two thirds of that edge (0.061 of 0.096 m2) faces inwards, so its back is drawn | the car's file |
| 2 | Golf: the inner panel hangs out below the door | it goes 51 to 67 mm below the skin's foot: the lowest thing that swings with the door is a piece of the underside (3), and the panel is fitted to that | the kit |
| 3 | Golf: a loose dark piece under the open door | 14 triangles of the underside (x -0.38 to -0.04, y 0.22) are marked as the door's and swing with it | the car's file |
| 4 | Golf: the cover cuts through the panel along its foot | as 2, and the panel lies behind the cover's inner lip | the kit |
| 5 | Trotro: a dark hollow under the panel | the panel stops 23 mm above the skin's foot, 43 mm behind the lip | the kit |
| 6 | Trotro: the hinge edge reads as a black band | the panel lies 2 to 4 cm down inside the lip, so the back of the cover shows | the kit |
| 7 | Trotro: a black strip on the back edge, flickering on the passenger's | the side strip's end and the paint lie in one place | the car's file |
| 8 | Both: the window sill goes from pale to black halfway | its colour is picked at each corner by height, and the sill slopes past that height | the kit |

One fix for 2, 4, 5 and 6: the panel is fitted to the cover's own inner lip (paint only, not trim), laid on it and lapped over it all round. 8: one colour a
window side. 1, 3 and 7: put right as the car is loaded (`Body::shell`): the faces turned, the underside given back to the body, the paint under the strip
left out; the files stay as they are. It comes before the timing, as it changes what is drawn.

## For later: the bodies themselves (Kobina, 31 Dec 2026)

**Built 31 Dec 2026** on his word ("can we work on the fixes for the faults we put off"), on all 28 vehicles with panels: `wasm/accra-cabin/src/mend.rs`, `src/npc/bodies.ts` and `bodies.json`, `tools/npc/paneltris.py`. The eight
faults of the door cover above are done with them. What is still wrong is listed in `docs/worklog/car-interiors-session.md`. The plan as it was written:

"the original door and body parts cuts has some issues that need fixing. also the back side of the bonnet (looks raw, we should be able to do soemthing about it) and the bonnet and truck gaps lack dept perception.
let's plan to fix 'em later". Planned here, nothing of it built; the bodies are drawn as they are packed until then. Every car gets these, not only the two with a new inside.

1. **The cuts.** Seen or counted so far (`vehicles0g.bin`, 31 Dec 2026); the rest of the vehicles are still to be gone through one by one:
   - back doors that tear as they open: triangles that belong to both leaves, since the pack cuts bumpers down the middle but not doors hinged at the sides. Minibus 11, panel van 11, police van 11, police minibus 11,
     ambulance 17, G63 21;
   - the Sprinters' bonnet opens a thin strip: its outline in `tools/npc/panels.json` runs just above the skin (at x 2.8 m the line is at 1.26 m, the skin at 1.25);
   - a sliver of the window's sill stays across the minibus's front doorway when the door opens;
   - black seal and white paint in exactly the same place round the minibus's front doors, so they flicker: 75 triangles.
   Where: `tools/npc/carpack.py` (`cut_panels`) and `panels.json`. A full repack from the sources is not safe as it stands: the live files are newer than the packer's own output (made lighter afterwards), so either that
   step is run again after it, or the cuts are made on the packed file.
2. **The back of the bonnet: built 31 Dec 2026** on his word (point 6 of "Depth without triangles"). Still for later, the back of the boot lid and the back doors: today the skin seen from behind, one flat colour. A pressed inner panel: a frame round the edge, stiffening ribs, a sound mat, latch and stay, as a surface of the
   kit (`wasm/accra-cabin`) laid 2 to 3 cm behind the skin and going with the lid, its ribs in the normal map. Its picture can be cut from the engine pictures already made where they show it.
3. **The gaps round the bonnet and the boot**: they read as a line drawn on. A real gutter: the edge of the lid turned down, a channel in the body with its rubber seal, and the shade baked in; closed, a dark gap of 4 to 5 mm that takes
   the light at its edges.

## Built (31 Dec 2026): which vehicle has which, and how it comes into the game

| Design | Vehicles |
|---|---|
| H1 Loom | Golf |
| H2 Redline | Focus |
| H3 Pebble | Mini |
| S1 Avenue | BMW 4, DB11 |
| S2 Apex | GT86, M3, C63 |
| S3 Commuter | police saloon |
| U1 Summit | Range Rover, Cayenne, Urus |
| U2 Trail | both G-class, police armoured |
| U3 Family | Escalade |
| P1 Site, P2 Ranch | both pickups; Cybertruck |
| M1 Mate, M2 Shuttle | minibus (trotro); police minibus |
| C1 Rounds, C2 Haul | panel van, ambulance, police van; rubbish truck, fire engine, tow truck, Ural |
| B1 Citylink | the city bus (its body is a built one, `public/data/v1/npc/vehicles0.bin`) |

(The names are the models'; in the game they are Ahenfie Motors'.) **H4 Daily, H5 Shift and M3 Volt are made and have no vehicle of their own yet**: any body can wear them on the page. **B2 Longroad is made
and has no body**: the game has the one bus. (This page said earlier that day that there was no bus body at all. There is: it is one of the eight built vehicles, not a converted one.)

One line a vehicle in `src/npc/cabins.json` (its design, where its driver sits, its floor, its rows, its inner door paths; `tools/npc/insideplan.py` felt them out), then `tools/npc/insidepack.mjs`: the body mended, the design
fitted, three meshes packed (`public/data/v1/npc/cars/`): the body, the light inside other cars have, the full one the car you are in has. The run-time part is `src/npc/cabin.ts`, `cabinShader.ts`, `life.ts`, `src/game/draw.ts`;
the cost is `Quality.carInside`. **On Low and Medium cars keep the closed dark glass they had**: nothing is fetched, drawn or paid.

## Order to build

1. The pictures in, looked at one by one, shown on the page (done 30 Dec 2026); his verdicts.
2. `playground/interiors.html`: one hatchback and the trotro first, with the driver in, doors and lids opening; timed on each preset.
3. The other eighteen; every body fitted; the look check.
4. Game and car editor, once he has seen it.
5. The bodies: "For later" above, on his word.
