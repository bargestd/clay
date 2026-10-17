# Work log: the route streets (buildings and road infrastructure, street by street)

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "Accra city buildings and roads" (Claude Desktop), started 15 Oct 2026 on Kobina's word:

> let's build other buildings and road infra in the city. let's do it by street. start with kantamanto, cocobod in
> accra central to adabraka, circle, to achimota mall. korlebu, graphic road, obetsebi lamptey interchange, to kaneshie
> to westhills mall. build them well

Shares the checkout with the other sessions (the world editor session was busy throughout): stage by path, never
stash / reset / `add -A`. Dev server: `accra-m5` on :5175 (already running, HMR on).

## The streets, in Kobina's order

| # | Street | Roads | Inventory | Area file |
|---|---|---|---|---|
| 1 | Kantamanto, COCOBOD, Adabraka to Circle | Kwame Nkrumah Avenue | `docs/hero/kn-avenue/` (1,391; 185 frontage) | `src/hero/areas/knAvenue*.ts` |
| 2 | Circle to Achimota Mall | Nsawam Road (N6) | `docs/hero/nsawam-road/` (2,626; 259) | |
| 3 | Korle Bu | Guggisberg Avenue, Ring Road West | `docs/hero/korle-bu-rrw/` (1,524; 147) | `src/hero/areas/korleBuRrw*.ts` |
| 4 | Graphic Road | Graphic Road | `docs/hero/graphic-road/` (432; 68) | `src/hero/areas/graphicRoad*.ts` |
| 5 | Obetsebi Lamptey to Kaneshie to Mallam | Dr. Busia High Street | `docs/hero/busia-hwy/` (2,108; 252) | |
| 6 | Mallam to West Hills Mall | Winneba Road (N1) | `docs/hero/winneba-road/` (2,119; 224) | |

"Frontage": buildings of 7 m and more, or named, within 45 m of the street's own carriageways
(`tools/hero/routes/refpoints.py`). About 10,000 buildings stand in the inventories' 70 m buffers; the low compounds
behind the frontage stay procedural.

Road infrastructure on the routes (from OSM): Kwame Nkrumah Interchange (Circle, 3 levels and a loop), Apenkwa
Interchange, the Achimota flyover (Nsawam Road at Achimota Mall, 484 m), Obetsebi Lamptey Interchange, Mallam
Interchange; road bridges over the Odaw and the Korle Lagoon (Graphic Road x2, Guggisberg Avenue, Nsawam Road x2),
Winneba Road bridges near Weija and West Hills; footbridges over Nsawam Road, Dr. Busia High Street (Kaneshie x2,
Mallam), J.A. Kuffour Avenue (Achimota x2), Shwuo Road. All are today the procedural kits and footbridge designs of
the roads session.

## How the buildings are made

1. Inventory per street: `tools/hero/inventory.py <street> --road=... --buffer=70 [--clip=] [--circle=]`.
2. Look-only Street View viewpoints for the frontage, a near view aimed at each building and an oblique one 30 m or
   more along the street: `tools/hero/routes/refpoints.py`, captured with `tools/hero/routes/svbatch.mjs` (6 pages at
   once, resumable, ~15 a minute) into the session scratchpad. Never into the repo.
3. Batches of 35 to 45 buildings in order along the street (scratchpad `mkbatches.py`), each written by a helper
   agent from both pictures of every building, to one `src/hero/areas/<street><k>.ts`, with check shots against the
   dev server. The brief the helpers follow is in the scratchpad (`brief.md`); its rules are the project's: storeys
   counted from the picture, brands and signs left out, real names only, `skip` for footprints that are not buildings
   now, `kernel()` for plain low buildings.
4. The vocabulary is `src/hero/kit.ts` (new): `bld`, `shophouse`, `office`, `ribbons`, `frame`, `kernel`, `shed`,
   `skip`: one line per building.

### New in the generator (src/gen/hero/build.ts, src/hero/types.ts)

- `shops` skin: a row of shops between piers under a lintel; each opening a roller shutter part or all the way down,
  an open shop with its dark inside, or a glazed front lit at night (by hash per opening).
- Punched windows: `louvres` (glass blades), `bars` (burglar bars), `pilaster` (at the bay edges).
- Canopies as awnings: `slope`, a valance, pieces in several colours (`colours`, `piece`), `finish` sheet or fabric.
- Balconies with rounded front corners (`round`).
- **Party walls drawn blank**: footprint edges the pack marks as shared with a neighbour (`b_party`) carry no openings
  on authored buildings (`HeroSpec.party: false` keeps them). Before this, terraced shophouses had rows of windows on
  their party walls.
- `procedural.overhang`: eaves depth for the kernel's roofs (old shophouses have 0.8 to 1.2 m).
- `chunk.ts`: Open Buildings specs (`ob@x,y`) are matched only against those within 320 m of the chunk's centre (a
  long street's area holds hundreds of them).
- `tools/hero/name_index.py` leaves empty names out (there was one empty entry in Fly-to).
- Roofs `vault` (a barrel vault, or `n` side by side) and `gables` (a row of gabled bays: folded-plate and sawtooth
  roofs) over the footprint's bounding rectangle: the warehouses of Graphic Road, Ring Road West, Dr. Busia Highway.
- **`ground.colonnade` was never implemented**: specs in circle.ts (Heritage Tower), osuLabone.ts, korleBu.ts and
  graphicRoad2.ts asked for a recessed ground floor behind columns and got nothing. It works now (ground floor on the
  outline set in by `inset`, columns on the outline at `module`, the floor above's underside between).
- Balcony rails `'bars'` (see-through balusters every 0.25 m under a handrail) and `'lattice'` (crossed flats), both
  fading to the handrail beyond the detail range; they were a striped solid panel. Balconies, canopies and arcades
  are left off party walls.
- `Look.shopsClosed` / `shopsGlazed` (shares of shutters down and glazed fronts).
- **`Quality.heroRoutes`** (High and Ultra on; Low and Medium off since `hero` is): the route streets' areas
  (`route: true` in `src/hero/index.ts`) on or off, through the gen workers' init (`setHeroRoutes`). `?qset=
  heroRoutes:0` is the A/B for this work's cost.

### Road infrastructure so far

- Parity sheets (scratchpad only: they hold Google imagery) at Circle (7 Street View positions) and Obetsebi Lamptey
  (7): the kits' plans follow the real decks closely enough; the edges did not: both interchanges have a low concrete
  parapet with a steel railing of posts and three rails, not the F-shape barrier the kits drew.
- `src/gen/deck.ts`: `DeckEnv.edge` 'rail' (parapet 0.55 m, posts and three rails), and `DeckEnv.overhead` so lamp
  posts are left out where another deck passes over (Obetsebi Lamptey's middle tier had posts through the top deck).
  `src/roads/interchange.ts`: `EDGE` per site (Street View Oct 2024: `ic-circle`, `ic-obetsebi`), and the overhead
  test from a 16 m grid of every deck's samples. Shots `docs/screens/routes-ic-before/`, `routes-ic-after/`.
- GCB Towers (circle.ts): its windows read brown-grey from the street, not black.

### Dev servers

- `accra-routes` on :5191 (`tools/vite.routes.config.ts`): HMR off, so the helpers' screenshot runs are not reset by
  each other's file saves ("Execution context was destroyed" on :5175).

## Log

- 15 Oct, 04:25: read the M5, roads and graphics worklogs and the memories; inventories for the six streets; before
  shots `docs/screens/routes-before/` (25 poses, `tools/hero/routes/poses.json`, `make_poses.py`).
- Street View capture of 2,237 viewpoints started (Kwame Nkrumah Avenue first).
- Generator additions above; pilot on 39 Kwame Nkrumah Avenue (yellow block, rounded balconies), shots
  `docs/screens/routes-pilot/`.
- 04:45: helpers on Kwame Nkrumah Avenue (4 batches) and Graphic Road (2 batches).
- 05:00 to 06:00: Kwame Nkrumah Avenue batches 2, 3, 4; Graphic Road 1, 2; Ring Road West 1, 2, 3; Nsawam Road 5, 6
  done (about 330 buildings). West Hills Mall authored by hand (winnebaRoad.ts). Low frontage captured (586
  buildings under 7 m within 12 m of the road: kiosks, sheds, one- and two-storey shops) and batched (12 batches).
  `street_side_faces` now from the footprint edge nearest the street (the near view's heading was 20 to 45 degrees off
  on plots at an angle).
- 06:00 to 07:30: Kwame Nkrumah Avenue's low frontage (knAvenue5), Ring Road West 4, Nsawam Road 3 and 4, Dr. Busia
  High Street 5 and 6 done; Mallam footbridge drawn as the arch it is (`fb-752897219` in `public/edits/city-edits.json`).
  Then the account's weekly limit stopped all eleven running helpers. Dr. Busia 4 and Nsawam Road 1 and 2 had written
  nearly all their specs (no check shots); Dr. Busia 1 to 3, Winneba Road 1 to 4 and Graphic Road's low frontage had
  written nothing. Re-queued at 10:40 when the limit reset.
- The "tilted sheet planes beside Roxy" a helper saw (`routes-check/kn-avenue-low1/k5-roxy.jpg`) are the procedural
  kernel's carports (`p776795994`, `p776795995`: OSM `building:part=roof`), drawn as a roof with a 0.5 m apron and no
  posts, so from the street they float. Here they are not roofs at all (Street View and satellite): an old hall under a
  brown gabled roof and its two-storey front block in white and green. Both authored in knAvenue5, with the long cream
  block behind the bus stop (`w776795996`, OSM "hut", drawn as a pale blue metal shed). Shots `routes-check/roxy/`.
- `src/gen/buildingsM5.ts` `applyOverride`: an authored `kernel()` on a carport-typed footprint now has walls to the
  ground (it kept the carport's 0.5 m apron under the eaves, so two Nsawam Road kernel specs floated). Roofs that
  really stand on posts are authored with the `open` skin (note added to the helpers' brief).
- Apenkwa Interchange (shots `routes-check/apenkwa/`, Street View Oct 2024 in the scratchpad): the "spike" in its kit's
  heights noted earlier is the ground, not the deck (heights are above the terrain and the span crosses the Odaw
  channel); the deck runs level on piers. Its edges are the parapet and railing too (`EDGE['ic-apenkwa'] = 'rail'`:
  structures there 58,406 -> 86,544 triangles, draws unchanged). Achimota Forest Road eastbound on the deck
  (`w513959428`) was pavers (material 5) and is asphalt: patched in `interchanges.gen.ts` and recorded as a surface
  override in `public/edits/city-edits.json` so a pipeline run agrees. Still different from reality: the twin
  carriageways are two decks, each with both edges and its own lamp posts, a little apart in height with a panel wall
  between; the real deck is one, with a low concrete median barrier. That is the kit generator's treatment of every
  one-way pair (tools/roads/interchanges.py and src/gen/deck.ts would need to pair them).
- Achimota flyover (shots `routes-check/achimota/`, Street View Oct 2024): the kit held its 484 m span 1.0 to 2.5 m
  above the ground except over Mile 7 junction, so the girder reached the ground and read as a wall; the real deck is
  about 6 m up its whole length on V piers, cars parked under it. `HOLD` in `src/roads/interchange.ts` (per site, as
  `EDGE`): a span deck longer than 200 m rises from its ends at 5 % to 6.5 m and holds it. Edges 'rail' (parapet and
  railing, a tall concrete median barrier between the carriageways). Structures there 96,568 -> 98,504 triangles,
  draws unchanged. Still different: its piers are the kit's portal frames, not V struts; the median is two railed
  edges, not one barrier (the twin-deck point above).
- 11:00 to 11:30: Nsawam Road 1 and Dr. Busia 4 finished by their second helpers. Two stale footprints on the open
  forecourt by the rose shop row on Dr. Busia High Street (`w731062468`, `ob@-3014.2,-4147.0`, in no batch) skipped in
  busiaHwy4 (Street View: stalls, a kiosk, a billboard); shot `routes-check/busia-hwy-4/bh-forecourt.jpg`. The
  five-storey glass tower behind the purple office at Mile 7 (`w614973196`, outside the 45 m frontage buffer, drawn as
  a white block) added to nsawamRoad1 from the helper's picture; shot `routes-check/nsawam-road-1/nr1-purple.jpg`.
- Nsawam Road 2 finished: the glass block by the footbridge moved from its Open Buildings outline (8 m off) to the OSM
  outline `w615395138` (`party: false`; the duplicate skipped), two buildings added, four left out as hidden.
- Dr. Busia 3 (34 specs) and Winneba Road 4 (40 drawn, 4 filling-station canopies on posts, Masjid Al-Noor's
  minarets as parts; the west end only has 2016 imagery, drawn as it stood then) finished.
- `applyOverride` (src/gen/buildingsM5.ts): the kernel's roof over an authored building now adds the spec's `plinth`
  (the authored walls stand on it, so pitched roofs sank 0.8 to 1.4 m into the top floor: nsawamRoad2 Amadak,
  nsawamRoad4 w646474579/80, nsawamRoad5 ob@392.1,-3422.5). Shot `routes-check/dbg/plinth-roof.jpg`.
- Dr. Busia 2 (33 specs: the Hindu Monastery of Africa's temple with its dome as stacked rounded parts, Odorkor Post
  Office, Kpogas Furniture, Perez Chapel Odorkor) finished. No spec id is written twice across the area files (1,102 ids).
- Winneba Road 3 (36 drawn: six filling-station canopies, Palace, West African Decor Tiles, EU Chinatown; a church
  being demolished in Oct 2024 skipped; the north side west of Weija only has 2016 imagery) and Dr. Busia 1 (38: the
  Mallam market lock-up rows by the footbridge, Unicom Chemist, Zenith Bank, Central Furniture Works) finished.
- `vault.across` now also applies with `n` > 1 (the bays split the shorter side, the vaults run the long way): two
  arches facing the road on a deep plot needed one part per vault before. No existing spec used the two together.
- Graphic Road's low frontage (graphicRoad3: 36 drawn, the market blocks by Brewery Road with walkways and shutters on
  every floor, the brewery front and its gabled warehouses, the Graphic works' arcade) finished. `gables.ends`: sheet
  cladding of its own colour on the gable end triangles (the helper had coloured them through an unmatched skin rule);
  shot `routes-check/dbg/grl1-sheds.jpg`.
- Winneba Road 2 (Weija junction: 44 specs, the blue warehouse's five barrel vaults, the three-gabled shop block,
  Hotel VI Channel, Prudential Bank Weija, Star Oil and Goil canopies) finished.
- Nsawam Road's low frontage Kotobabi to Apenkwa (nsawamRoad8: 56 one-storey specs, 36 of them kernels; Tesano bus stop
  and seven other roofs on posts) finished. At Kotobabi the road is on an embankment about 2.5 m above the shacks, but
  the game's ground there is level, so they stand at road height (terrain, not specs).
- Winneba Road 1 (Weija to West Hills: 39 drawn; KFC, Melcom building, Akua-Akomah Plaza, ADB Weija, Amalena Plaza,
  Shell and Petrosol canopies in their paint without logos) finished; a stale outline in no batch in front of the green
  galleried block (`ob@-13899.2,-6982.9`) skipped; shot `routes-check/dbg/wr1-west.jpg`. Still: dark sheet roofs read
  pale at grazing angles from the street (the roof shader, not the specs).
- Korle Bu low frontage 2 (korleBuRrw6: 28 drawn, 3 skipped, 12 left procedural) finished. **Google answered 82 of the
  253 Korle Bu low-frontage captures with a CAPTCHA page instead of imagery** (other streets: 0 to 12 captures each
  without a date, mostly places with no coverage). Not retried: getting past a bot check is not ours to do. The
  buildings those pictures were for keep the procedural shell (korleBuRrw5 to 7 say which in their comments).
  Helpers also note: the pipeline's compound walls stand along the pavement in front of shops that open straight onto
  it on Guggisberg Avenue (walls layer); a blue container-like box under the open shed `w1290465410` (not traced).
- Korle Bu low frontage 3 (korleBuRrw7: 32 specs at Abossey Okai; 21 of its 41 captures CAPTCHA pages, 15 of those
  buildings written from neighbours' pictures) finished. Its pictures put Ring Road West's lean-to lock-up row on
  `w1286343685/83/82`; korleBuRrw2 had drawn that row on `w1286343684` behind them, now a low pink single storey
  (shot `routes-check/dbg/kbrl3-lockups-behind.jpg`).
- Dr. Busia low frontage 3 (busiaHwy9: 38 drawn, 3 skipped; five roofs on posts, the Blue Band walls in the brand's
  paint without the adverts) finished. It found busiaHwy4 had put the grey two-storey with the curled-iron gallery on
  `w1148945669`, 14 m behind the building at the road (`w1148945668`, now drawn in busiaHwy9); 669 is now a plain grey
  two-storey kernel. Side by side with Street View: `routes-check/dbg/bh-grey.jpg`.
- Nsawam Road low frontage Apenkwa to Achimota (nsawamRoad7: 50 drawn, 5 skipped; Fashion World; the open market shed
  at Golf Hills on posts) finished. The four-storey bare-blockwork block at Achimota is two outlines, one in no batch
  (`w745434957`): both drawn alike so it is not half four storeys and half two.
- Dr. Busia low frontage Odorkor to Darkuman (busiaHwy8: 40 specs, 1 skip, 2 hidden; lock-up rows with lean-tos on
  posts, plinths coloured as the steps) finished. Kit gaps it lists: a canopy on posts draws flat (only awnings without
  posts slope); single shutter colours are picked by hash. The first is fixed: a canopy with `slope` and `posts` (one colour) is now a lean-to,
  one sloped sheet on posts every 3.5 m (five specs already asked for it and got no posts); shot
  `routes-check/dbg/kb-leanto.jpg`.
- Dr. Busia low frontage Odorkor to Mallam (busiaHwy7: 39 drawn, 4 skipped, among them the Mallam footbridge ramp an
  Open Buildings outline had read as a roof) finished. `w1363552352` (the red-brown lock-up row at the Page Centre
  corner) is not in the game: the pack has no building there (its centroid falls on the road's pavement); its spec
  waits for the outline.
- Winneba Road low frontage (winnebaRoad5: 22 drawn, 19 skipped as tents, stalls, car parks and slabs that Open
  Buildings read as buildings, 4 left out) finished. The pipeline's road clearance (`clearance.py`) drops three outlines
  that stand on the outer edge of the pavement (`ob@-13105.5,-6880.4`, `ob@-11602.9,-6298.9`, `ob@-11583.7,-6295.3`):
  their specs wait for the clearance (roads stage).
- Nsawam Road low frontage Circle to Kotobabi (nsawamRoad9: 43 specs, 8 skipped, 3 hidden; the colonial bungalow, the
  green block at Caprice, three blue barrel-vault car shades, the footbridge stairs left to the footbridge kit)
  finished.
- Korle Bu low frontage Guggisberg Avenue (korleBuRrw5: 36 drawn, 5 skipped, 2 left out; four buildings from
  neighbours' pictures where Google returned a robot check) finished: **all 30 batches written** (13:15). The OSM
  series w1010503608 to 617 is traced up to 8 m north of the real frontage. The pale green block at Okomfo Akuyea
  Street had its street front drawn on both 608 (korleBuRrw5) and 609 (korleBuRrw4); 609 is now its plain two-storey
  back wing (shot `routes-check/dbg/kbl1-green.jpg`).
- `tools/hero/name_index.py`: names ending in " duplicate" (a skip's reason in ministries.ts) are left out; 515 names.
- Mallam Interchange: Street View there is too far off (Aug 2024) or too old (Feb 2016) to read the edges; left as
  built.
- Perf, 10:40 (Kobina's Brave renderer at 90% CPU throughout, so frames are bimodal, 7 to 9 ms quiet and 13 to 22 ms
  loaded; the reference pose moved up to 6.7 ms in the A, B, A, B run, which is therefore unusable). Read instead as
  the minimum of four alternating page loads (on, off, on, off ...), `?q=high&life=0`, 1920x1080, :5191, 240 frames:
  kn-kanta-st 7.0 on vs 6.9 off, kn-adabraka-st 8.7 vs 8.3, kb-rrw-st 7.8 vs 7.7 ms. Layers at the same poses
  (`statprobe.mjs`): buildings layer +0.20 M tris and +7 MB (Ring Road West), +0.23 M and +8 MB (Kantamanto); hdetail
  +0.05 M and +0.17 M; drawn triangles (all passes) +0.7 M at Kantamanto; draws +40 to +75.

## Perf report (15 Oct, 14:30)

```
Perf: route streets' authored buildings (Quality.heroRoutes; ~1,380 drawn over six streets) and the interchange edits
Scales with: authored buildings within the loaded radius along the six streets (High/Ultra only; off on Low/Medium,
  where `hero` is off); the detail layer only within heroDetailR (450 m High, 800 m Ultra)
Frame, off -> on (uncapped interval, median of 4 alternating page loads x 240 frames, M3 Pro, Chromium, 1920x1080,
  High, life=0, :5191 dev server, tools/hero/routes/bench-poses.json = the bench flight's own camera, 150 m up):
  over Kwame Nkrumah Avenue (fl-avenue): 6.7 -> 7.0 ms (+0.3); p99 8.0 -> 9.4
  past Circle on Ring Road (fl-circle):  7.9 -> 8.1 ms (+0.2); p99 10.8 -> 11.5
  Airport City, no route streets (control): 6.8 -> 6.9 ms (+0.1)
  with heroDetailR:0 as well: avenue 6.7 -> 6.9, Circle 8.1 -> 8.0, control 6.7 -> 6.7 (the shells are most of it)
  street level, min of 4 (Brave loading the machine): Kantamanto 6.9 -> 7.0, Adabraka 8.3 -> 8.7, Ring Road W 7.7 -> 7.8
Draws / triangles (layers, statprobe): buildings layer +0.20 to +0.23 M tris, +7 to 8 MB; hdetail +0.05 to +0.17 M;
  draws +15 to +75 depending on the pose; GPU memory +13 MB at Kantamanto
Interchanges: Apenkwa rail edge 58,406 -> 86,544 structure tris; Achimota HOLD 96,568 -> 98,504; draws unchanged
Main thread: no per-frame code added (specs are built in the gen workers); worker: hero chunk genMs 8.8 -> 11.3 ms avg
  on the Ring Road pose (statprobe 'buildings' genMsAvg)
Download: 0 (the specs ship in the JS bundle; no pack change)
Per preset: low off, medium off, high on (+0.2 to 0.3 ms where the streets are in view), ultra on (not measured)
Bench flight (High, 131 s): two of four flights were loaded by other work and are unusable (p50 14 to 16 ms). The
  quiet pair: on (a1) p50 8.2, p99 21.7, worst 42.3, 9 frames > 33 ms; off (b2) p50 7.8, p99 13.9, worst 19.8, 0 > 33.
  a1's long frames cluster past Circle at 51 to 55 s with no upload, no compile and doubled GPU time, but one is over
  Airport City where no route street is; the same Circle spot measured quietly above is 8.1 vs 7.9 ms, so those were
  load, not the routes. Gate: High FAILS on this flight with or without the routes (p50 7.8 > 7.0, triangles max
  7.21 M > 6 M in both): not this work's, told to Kobina.
Not measured: Ultra, other hardware, other browsers; the flight's p99 cleanly (needs a quiet machine).
```

- Tool note: `PREVIEW_PORT=4190` (the perf-measure skill's example) cannot work on Node 26: 4190 is on the fetch
  standard's bad-ports list (ManageSieve), so `startPreview`'s fetch fails with "bad port" and the bench says "vite
  preview did not start". 4191 works.

## Fuel stations (15 Oct, from 14:00)

Kobina: "there are so many fuel stations dotted around the city, mostly GOIL, TOTAL and Star Oil and others. look for
pictures of these 3 and model them exactly and add one generic one, the modelling should be in an almost procedural way
that allows customisation based on situation. then put them where they belong in the city." Then: "Add Shell to the
faithfully modeled ones to make them 4". Asked whether logos go on (his standing rule kept them off): **logos on**.

- **Where they stand**: `tools/fuel/stations.py` (run from pipeline/, ~6 min: it loads the building and OSM stages)
  -> `src/fuel/stations.gen.ts`, one row per OSM `amenity=fuel` in the packed region: 628 (736 in the extract's box,
  108 outside the packs). Brands normalised (GOIL 90, TotalEnergies 76, Shell 76, Star Oil 21, Allied 20, Puma 19, 18
  smaller brands with liveries, 210 others or unbranded). The canopy is an OSM roof or a canopy-typed footprint near
  the point, else the best-shaped small footprint (587); else a default 16 x 9 m canopy turned to the nearest road and
  moved off buildings (35); 6 have no room for one. Islands from the canopy's size; the totem on the verge 3 m in from
  the carriageway beside the canopy's end. Footprints under the canopy, and small ones (< 90 m2) in the drive-through
  on the road side, are left to the kit (`fx`). Per-station changes: `src/fuel/overrides.ts` (any field, `hidden`).
- **What they look like**: `src/fuel/brands.ts`, a livery per brand (fascia bands top to bottom, corner radius, logo
  placement, columns, island kerb, hoops, dispensers, totem kind and panels), from Street View look-only captures
  (scratchpad): GOIL (orange-to-red fascia rounded at the corners, orange columns, charcoal slab totem with an orange
  edge carrying the G and G O I L, red LED prices), TotalEnergies (white flat canopy, red line along the fascia's top,
  the mark at its ends; silver totem on one post: the mark, dark price rows with pale figures, Excellium), Star Oil
  (fascia white / yellow / blue, white columns, blue hoops; blue totem on two posts: star and STAR OIL, yellow price
  panel, MART LUBE), Shell (yellow fascia with a red band, pecten panels standing proud at the corners; white totem on a
  grey post: pecten and red LED prices). The generic kit: a brand's two colours and its name; Puma from Street View
  (red over green, red hoops), the others' colours unverified.
- **The kit**: `src/gen/fuel/kit.ts`, built into the authored buildings' chunk streams (`src/gen/hero/chunk.ts`
  `stations`): canopy, columns, islands, forecourt (follows the ground in 3 m cells; taken out in the evening, see the
  GOIL upgrade) and totem in the shell stream,
  dispensers and hoops in the detail stream. No draws of its own; a chunk with a station and no authored building
  gets the authored-buildings job (`chunkSpecs` in the gen worker).
- **Logos**: `tools/fuel/logos.mjs` draws the atlas (my own vector drawings after the signs, rendered by Chromium) ->
  `public/textures/fuel-logos.png`, 1024 x 2048, 32 square tiles; a face's finish 16 + tile shows it
  (`src/render/heroMaterial.ts`, alpha-tested); loaded only when `Quality.fuel` is on (`loadFuelLogos`).
- **Compound walls** are cut at the forecourts (`fuelWallCut`, the walls' `cut` hook): the plots' generated walls
  closed every forecourt off from the road.
- `Quality.fuel`: High and Ultra on (with `hero`), Low and Medium off. `?qset=fuel:0` for A/B.
- Fly-to: named stations whose name says more than the brand (134) go into `tools/hero/name_index.py`'s index.
- Checks: `tools/fuel/check-fuel*.json`, shots `docs/screens/fuel-check/`; parity sheets (with Street View) in the
  scratchpad only.
- Footprints under a canopy are left out by position too (`underCanopy` in `src/gen/hero/chunk.ts`: any pack building
  whose centre is within the canopy's rectangle and a metre): the Puma at Dome Road kept a house under its canopy
  because the road clearance had trimmed that outline, moving its centre off the `ob@` id.
- Wall cuts are decided per chunk (`fuelWallCutIn`): no test where no station is near.

```
Perf: fuel stations (Quality.fuel; High and Ultra)
Scales with: stations within the buildings radius (628 in the city; ~10 to 30 in view from the street, more from the air)
Geometry (statprobe, ?q=high&life=0, fuel on vs off, same build):
  close-total (street, Latebiokorshie TotalEnergies): buildings layer 2.066 -> 2.072 M tris (+5.6 k), hdetail +1.2 k,
    draws 270 -> 289; fl-circle (bench flight, 150 m): buildings +9.4 k tris, hdetail +2.0 k, draws 324 -> 337
  GPU memory: +11.2 MB (the logo atlas, registered 'fuelLogos'); geometry +0.2 to 0.3 MB
  Draws: chunks whose only authored content is a station now carry the authored meshes (opaque, detail): +13 to 19
Worker: buildings job 8.5 to 9.1 -> 8.9 to 9.3 ms (within noise); walls job within noise after the per-chunk cut
  (it was +10 % with a per-piece lookup)
Frame time: not measurable this afternoon (another session's Browser pane drawing the game, load 7 to 8; 13 to 24 ms
  both ways). Owed on a quiet machine: tools/poseprof.mjs --posefile=tools/fuel/perf-poses.json, fuel:0 vs default.
Per preset: low off, medium off, high on, ultra on
Download: +175 KB (the atlas PNG), +103 KB of rows in the workers' bundle
```

## GOIL upgrade, forecourts taken out (15 Oct, evening)

Kobina committed the route streets and the stations (`0baf2e6`, `f40a230`), then sent two photographs of GOIL stations
(a street view of a four-island station with its totem and EXIT sign; a drone view of a two-canopy station): "look at
the design of the goil stations carefully ... (note roof, pump machine base, structure around pump machine, main
signage and smaller signage shapes) note angles and curvature. also remove the grounds you added to the fuel station
models, they don't fit where they are placed." Photographs kept in the scratchpad only.

- **Measured on photograph 1** against its horizon (where the island bases and the soffit converge) and the dispensers:
  soffit 4.2 m above the ground, tube 0.76 m through, the end arch's crown 1.2 m above the soffit, island base 0.25 m,
  frame top 2.25 m above it, dispensers 2.0 m, totem 7.0 m overall.
- **Canopy** (`arch` in the livery, `archCanopy` in the kit). First built as a round tube along the long sides arched
  over the ends; Kobina sent a close-up of the end: "the canopy cover also curves upwards but side of the cover are
  flat". Now: the cover curves up across the canopy (a parabola, 0.65 m at the middle: the lens under the band is
  nearly as tall as the band is deep), the long sides a flat fascia 0.75 m deep, each end a band of that depth
  following the curve, 0.3 m through, with round tips standing out past the fascia at the corners; a faded maroon
  barrel roof on the bands' top, white soffit, a slate lens set back under each band; the swirl and GOIL on the long
  fascia near each end.
- **Islands** stand across the canopy (`across`; the tool now gives GOIL one row of them about 8.5 m apart): the base an
  octagon from above (`chamfer` 0.18 m: its corners cut small at 45 degrees; Kobina: "the island is not a cuboid", then
  "actually the island is an octagon. the chamfered parts are very small"), 5.1 m long, 1.25 m wide, 0.25 m high, orange-brown sides, a dark red-brown top, a dark rim round the
  top's edge (`rim`, near the camera only), the frame's feet on its straight part; the portal frame (`portal`): a flat top 0.16 m deep, two plate legs curving out and
  down to the island's ends, 0.7 m wide, the top in brown; the round column through it; one white dispenser beside the
  column (swirl and name low on both faces), an orange oil cabinet on the other side; a steel guard round each end
  (`pipe`): one round pipe bent into a U, its feet on the ground beside the base's long sides by the frame's feet,
  its legs slanting out at about 45 degrees past the point, the bend across the island 0.95 m up (Kobina: "one piece
  around the island and slanted", "the guards are seated on the ground not the island"; my first guards were four
  separate square-section frames, then a U standing on the base).
- **Signs**: blades (`Blade` in `src/fuel/types.ts`, `blade` in the kit). The first outline (an upright tall edge with
  a rounded top) was wrong; Kobina sent the totem close: "this is the signage shape". Now the outline and the swoosh
  are lines of points traced from his photograph (`GOIL_TOTEM`, `GOIL_SIGN` in `src/fuel/brands.ts`, fractions of
  the panel): the tall edge upright to half the height, then leaning in to the apex a third of the way across; the
  top falling away to the far edge, widest at its top, in at the waist low down, out again at the foot; orange by the
  tall edge, a yellow line along the swoosh from the far edge's top to the foot, black beyond; bowed in plan, the
  drawings laid on in strips that follow the bow. The totem: 2.4 x 6.6 m on a 0.4 m foot (swirl, GOIL, Good energy;
  LED prices; GO cafe, Service Centre, Goil Advantage Card, placed where the photograph has them). Entry and exit
  signs: 0.74 x 2.2 m (traced from the EXIT sign in photograph 1), the word standing up.
  Both faces carry the design on the same edges (seen from behind it is the mirror, as the real sign's back is).
- **Placement** (`tools/fuel/stations.py`): GOIL soffit 4.2 m (`SOFFIT`), islands across (`ACROSS`), entry and exit
  signs (`SIGNS`, row field `e`: [x, y, facing, 0 entry | 1 exit]) at the forecourt's edge beside the canopy's ends,
  the entry the one the near lane reaches first (traffic keeps right); totems and signs now tested as rectangles against
  the footprints (the blade is 2.5 m wide; the point test let them stand on buildings' edges).
- **Roadside kiosks**: the roads stage scatters container kiosks, small kiosks, stalls and billboards on the verges of
  major roads by rule; two of two GOIL totems had one standing on them. `buildRoadDetail` takes a `clear` test now and
  drops those (types 12 to 16, not poles, lamps or signs) where the forecourt test (`fuelWallCutIn`, which now covers the
  entry and exit signs too) says; null where no station is near.
- **Forecourt slab removed** (all brands): the station stands on the terrain; island bases reach 0.3 m into it.
- **Atlas** regrouped (`src/fuel/atlas.ts`, imported by `tools/fuel/logos.mjs` as TypeScript under Node 26): a drawing is
  a rectangle of a cell, so the generic names go four to a cell and GOIL's eight drawings fit in five cells; 20 of 32
  cells used. Same 1024 x 2048 texture (11.2 MB on the GPU); the PNG 175 -> 227 KB. GOIL's mark is now the nautilus
  swirl (a spiral band of fanned ribs), not a G.
- Checks: `tools/fuel/check-goil.json` (street, totem, air, island, and `-par1/-par2/-par-totem` laid out as the
  photographs), shots in `docs/screens/fuel-check/goil-v*/` (not committed); the side-by-side sheet in the scratchpad.
- Still different from the photographs: the roof sheet is plain (no corrugation: the ribbed finish runs along world X on
  level faces), the frame's shoulders are rounder than the real ones, the totem's far edge shows no grey side strip,
  no shop (GO cafe, service bay) or orange lamp posts, no night lighting.

```
Perf: GOIL kit (Quality.fuel; High and Ultra)
Scales with: GOIL stations within the buildings radius (90 in the city)
Geometry (statprobe, ?q=high, same build and data; the fuel share = layer with fuel minus layer with fuel:0):
  close-goil (street, Dansoman Goil): buildings layer +2.5 k tris (first GOIL kit) -> +3.4 k (now; the tube version
    was +4.3 k), hdetail +0.8 k -> +1.8 k; draws 306 / 299 / 303 (old, now, off: no draw of its own)
  fl-circle (bench flight, 150 m): buildings +9.4 k -> +12.4 k tris (0.5 % of the layer's 2.71 M; tube +15.5 k),
    hdetail +2.0 k -> +5.2 k (dispensers, guards, entry and exit signs)
  GPU memory: unchanged (the same atlas size); download +52 KB (the atlas PNG), rows +~10 KB
Worker: buildings job 7.8 to 9.0 ms either way (noise); road detail job: one test per trade prop near a station
Frame time (tools/poseprof.mjs, uncapped, 2 rounds x 240 frames, 1920 x 1080 window, three page loads each way,
  alternating, default vs ?qset=fuel:0; best / median of the three):
  close-goil 16.4 / 16.5 vs 16.2 / 16.3 ms; fl-circle 18.7 / 19.0 vs 18.6 / 18.6; fl-avenue 16.8 / 17.0 vs 16.7 / 16.8
  The difference (0.1 to 0.4 ms) is within the noise; the machine was loaded (load 4.8, frames 16 to 19 ms both ways,
  against 7 to 9 ms on a quiet machine), so this says the stations cost nothing measurable, not that High passes.
Draws: +2 at the street pose, +13 to 14 on the flight poses (chunks whose only authored content is a station)
Per preset: low off, medium off, high on, ultra on
Not measured: a quiet machine; other GPUs; the bench flight and gate (not run for this change)
```

## Fuel stations in the editor (15 Oct, night)

Kobina: "most of these fuel stations are not positioned right. i want to be able to fix that by hand when I notice but
can't select them. also for some of them the signage position is ridiculous. I should be able to select and modify a
fuel station. also they do not need to be in the layers panel (too many) but should be in the search list."

- **Module** `src/editor/modules/fuel.tsx` (kind `fuel`, added to Clay's kinds with an Accra seam). No rows in Layers:
  entities with `data.offLayers` are skipped by the Layers tree (an Accra seam in `vendor/sculptor/ui/hierarchyTree.ts`).
  A station becomes entities when clicked (canopy and islands, totem, entry or exit sign: oriented boxes tested along
  the click's ray over every station, nearest hit; only on a click) or chosen in Fly-to: the station at its canopy
  centre turned to its bearing, and filed under it its totem and signs (placed in its frame with Clay's
  `decomposeFrames`), so moving or turning the station takes them along and each can be moved or turned alone.
- **Properties**: brand, canopy length, depth, soffit height, islands along it and rows, "Show the building it stood
  on" (`keep`: the footprints the station hid come back, for one put on the wrong building), Add totem, Add entry sign,
  Add exit sign, Hide/Show, Reset to the data; a totem or sign: Select the station, Remove, and Entry or Exit. Delete on
  a station hides it.
- **Saving**: each change writes the station's edit (`world.json` `fuel`, by id: only what differs from
  `stations.gen.ts`, `t: null` for no totem), sent to the workers with the block edits (`GenEdits.fuel`, also at start
  in `main.ts`; `setFuelEdits` in `src/fuel/index.ts` makes the grid again), and the chunks within 100 m of where it
  was and where it is now are made again (`regenRect` in `src/editor/regen.ts`: buildings, hdetail, bdetail, walls and
  road detail). The outline (FatLine) follows the gizmo while it drags.
- **Fly-to**: every station, one entry each in a new group "Fuel station" (the index keys them by id, so twenty of a
  name stay twenty), named by `src/fuel/names.ts` (Kobina: "use the brand name and add the area, like `Goil filling
  station Tabora`"): the brand as Accra says it (Goil, Total), "filling station", and the area: the place its own name
  is ("Dansoman Goil" -> Goil filling station Dansoman), else the nearest suburb of places.json (type 0: Tabora, Abeka,
  Lapaz) within 1.5 km, else a smaller place within 1.5 km, else a suburb within 3 km, else anything within 10 km; an
  own name that is not a place stays in brackets ("Puma filling station Ayigbe Town (Radiance)"); a station of no
  brand of ours takes its name as the brand ("Papa Lezo filling station Amanfrom"). 530 distinct names of 628. The
  authored-building entry of the same name is dropped. Choosing one flies there and selects it.
- **Search ranking** (`src/editor/search/engine.ts`; Kobina: "typing gr should return Green Tube as well as Gate Rate
  with the list sorted by closeness in match"): a name whose initials are exactly what was typed ("gr" -> Glover Road,
  "kia" -> Kotoka International Airport) ranks with the names that start with it (tier 1; the initials without the
  small words with the word starts, tier 2); within a tier the closest match first: how much of the name is typed (the
  share of its letters, in tenths), then the kind, the distance, the length. "gr" now: Grid, Grade 4, Green Fm, Green
  Hill, Greenfield, Glover Road, Green Hand, Gemi Road, Gowa Road... (before: only names starting "Gr", landmarks
  first). 12,848 names, a query 4 to 14 ms in the search worker.
- Check: `node tools/fuel/editcheck.mjs` (Fly-to lists and selects; clicks pick the station and the totem; no Layers
  rows; a move writes station and totem, the totem moves alone, the chunks rebuilt; undo clears the edit; nothing saved
  to world.json). The editor session's `tools/editor/check.mjs --steps=play,search,editor,landmark,layers` passes.
- Cost: nothing in play (the module and the station list arrive with the editor, after the city is ready; the search
  worker indexes 628 more names once, ~106 KB more in its bundle). A click tests 628 stations' boxes after a cheap
  distance cut; a change re-sends the edits and rebuilds a few chunks.
- The automatic totem placement: 153 of 624 totems stand more than 20 m from their canopy, 42 more than 30 m (the
  tool takes the best-class road within 60 m, which can be a farther main road): offered to Kobina as a pass, not done.

## 16 Oct 2026: road nodes and walls edited by hand, roads edited like Clay's

Kobina: "I can now select roads but can't edit them. I see a faint orange path but no nodes to use to edit. also I
expect full roads edit support like in flight sim (lane count, width, furniture and their customisations)"; "walls
segments but can't move them, or edit their paths. I want to be able to see the wall path and edit the nodes."

**Walls** (`src/editor/modules/walls.tsx`, `src/gen/walls.ts`, `WallEdit.pts` in `src/data/worldEdits.ts`). Any wall
selected (the city's, in an isolated block, or drawn) shows its line (the outline along its top) and a handle on each
corner (`src/editor/draw.ts` outline handles): a handle dragged along the ground moves the corner; a double-click on the
wall adds a corner where the pointer lands on it; a double-click on a corner takes it out; the gizmo moves and turns
the whole wall (the city's walls too now). A city wall's changed line is kept in its edit (`pts`, every point, local
metres) and the generation worker builds the wall along it; "Back to where it was" in Properties. No box round a
selected wall or road any more (`ownOutline`, a hook in `src/editor/accra.ts` read by `interaction.ts` fitBox).

**Roads, in the editor** (`src/editor/roadEdit.ts` the state, `src/editor/modules/cityRoads.tsx` picking and handles,
`src/editor/modules/roadPanel.tsx` Properties). A road picked is drawn bright with a handle on every node (colours as
changed the same day, below); the pointer over one shows the node cursor (`src/editor/handleHover.ts`).
A node dragged moves (city-edits `nodes`: by OSM node id, so a junction's node moves every road through it); a
double-click on the road adds a node (an id from `NEW_NODE`, 8e15, on that way after the node before it); a double-click
on a node takes it out (not a junction's, not a road's end); a click picks a node, Shift-click the nodes from it to
another (a stretch), Ctrl/⌘-click one more. Properties, laid out as Clay's road panel: the whole road or the picked
stretch (an edit from node `n0` to `n1`, which holds when nodes move): lanes, width, direction (one or two way),
surface, taken out; sides (left, right or both): kerb (none, kerb, painted), footway width and paving, drain (covered,
open, ditch) and its width, shoulder, guardrail; markings (centre line none/dashed/solid, lane lines, edge lines);
street lights (single arm, solar, double arm, utility poles; side, spacing); palms (side, spacing, size); roadside
stalls and billboards off; bus stops (side, shelter) and speed bumps at the node picked; a picked junction's traffic
signals on or off (city-edits `signals`, `off` new). Everything left "As built" stays as the roads stage lays it out.
The rows: `redit:` (Layers "Road edits"), `rnode:` and `rsig:` (off Layers), so undo and redo hold all of it.
Until the bake the ghost (`src/gen/place/ghost.ts`, place worker) shows every road a node edit changes along its new
line, the edited sides as bands (footway, kerb, drain, shoulder) and a mark where each light, palm, bus stop and bump
will stand. The bake keys (`src/editor/bake.ts`, `tools/vite.world.ts` edKey) now cover every field of an edit, and node
edits count as a change of the carriageways (the plots run).

**The editor's road index, version 2** (`public/data/v1/ways-edit.json`, `src/editor/roadIndex.ts` packRoads reads
both): every node of each way in decimetres, its OSM node id (delta-coded), and the sides as the stage laid them out;
the page and the place worker look up the ways through a node (CSR by node id).

Checks: `node tools/editor/nodecheck.mjs --steps=walls,roads [--index=<a v2 index>]` (the pointer: picks, handles,
drags, double-clicks, Shift-click stretch, panel controls, bus stop, the grab cursor, undo to nothing; nothing saved).
The editor session's `tools/editor/check.mjs --steps=editor,walls,streets,roadedit` passes (its roadedit step moved to
the new panel).

**Roads, in the pipeline** (`pipeline/accra_pipeline/roads.py`, done with a helper agent, then checked here). The roads
stage reads it all: node edits applied to the OSM roads before any way is built (`apply_node_edits`: new nodes, then
moves, then removals; points on a moved node move with it), stretches picked by their nodes (`edits_on`), and per piece
the edit's oneway, sides (`side_edits`, after the cuttings' and earthworks' profiles), footway paving, painted kerbs
(kind 2, written as `kerb_painted` by `pack.py`), guardrails, markings, lights (`lights_along`), palms (`palms_along`),
stalls and billboards off, bus stops and bumps snapped to the stretch they were put on, and a junction's signals off.
Edits that overlap (the whole road's and a stretch's) are merged per piece, the narrower over the broader
(`merge_edits`; found by running the editor's own export through the stage: before it, the whole road's edit hid the
stretch's). `ways-baked.json` records `nodes` and `signals` too. `tools/roads/sandbox.py` runs the stage with every
output in a scratch directory (`--inputs` reads frozen copies of the stage's inputs, which other sessions rewrite) and
compares two runs.

- With no new keys the stage's outputs are byte-identical to before (roads.pkl, clear.pkl, the json files, grade.bin,
  the site files), apart from `ways-edit.json` (now v2). Stage time unchanged within the noise (186 to 280 s with other
  sessions' benches on the machine, before and after alike).
- The editor's own export (`nodecheck.mjs --dump=`) through the sandbox, on Finance Drive: the stretch between the two
  picked nodes cut at those nodes, 13 m, 4 lanes, one way; left a painted kerb (0 -> 44 m), a 2.4 m concrete footway
  (0 -> 111 m2) and covered drain; no centre line, lane lines 0 -> 78 m, edge lines 0 -> 37 m; palms 0 -> 4; the utility
  pole replaced; the bus stop laid once; the moved nodes where they were dragged on both roads of the junction; that
  junction's signals entry taken. The solar lights asked for were all refused on that 50 m city-centre stretch by the
  stage's own rule (none in a building or on another road), as was the right guardrail (pieces under 12 m between side
  streets): the panel says so. The agent's own test file covered every field on five roads.
- The editor road index v2 was installed from the sandbox's no-edit run (row for row the live index, plus the lit flag,
  every node, node ids and the sides as built; the old one is in the session's scratchpad): 13.0 MB on disk (gzip 4.1;
  v1 5.6 and 1.6), 30.4 MB of arrays on the page against 18.0, loaded in 1.18 s against 0.54 s, in the place worker
  when the editor first wants roads. Nothing of it in play.

Left as they are (told to Kobina): any bake that adds a piece reorders items across the city's chunks (spatial-index
query order), so it rewrites many road packs whose content did not change (the 15 Oct surface bake's 49 of 153); street
labels (`names.py`) and the far ring (`overview.py`) read OSM directly and do not follow moved nodes; kerbs and
markings stay on paved surfaces only.

Perf: editor only. In play nothing changes: the wall builder checks a wall's edit for a line (only in blocks with
edits); the ghost, the road line and handles exist only while editing. Not run: the bench (no frame-loop change).

**The same day, Kobina on the look**: "the water path nodes are below the path ... move them above the path";
"road/wall/water path should all be yellow and the nodes blue"; "selected road/wall/water path nodes should be green";
"the mouse cursor for a road/wall/water path nodes (on hover drag etc) should be changed to a custom cursor with the svg
below". Done:
- The outline's nodes were under its path because `draw.ts` gave the path's FatLine group `renderOrder` 1000: three
  (r186) sorts by a group's order before an object's own, so the nodes (order 1001, in no group) drew first. The group
  order is gone; the path's lines draw at 999/1000 and the nodes at 1001 over them.
- Paths yellow (`EDITOR_LINE.select`): the outline path in `draw.ts` (water, the sea, settlements, planted areas,
  fishing beaches, walls) and the road's. Nodes blue; picked nodes green (outline nodes picked by a click, Ctrl/⌘ or a
  box; the road's picked nodes and its picked stretch). A road's junction node is larger but blue; its first and last
  nodes are no longer green and red: yellow chevrons along the road's path, one every 25 m or so (at most 60, sized to
  the view's distance), show which way it runs (left and right in its Properties are as you go that way).
- Walls are an outline owner of `draw.ts` now (path, nodes, multi-pick, box, Delete, the context menu), in place of
  their own outline along the top.
- The node cursor: his SVG (then his second, a narrower arrow; drawn at 13.5 px, 25% smaller twice, which Chrome makes
  14 px; stroke dark over a white halo so it reads on any ground; hot spot at the arrow's tip, 2, 2)
  over any road, wall or outline node and while one is pressed and dragged (`src/editor/handleHover.ts`; put back after
  the editor clears the canvas cursor on a state change). `nodecheck.mjs --steps=water,walls,roads` checks the order,
  the cursor and a picked node.

**Editor keys (16 Oct, Kobina)**: "set F as flatten shortcut and E as smooth tool shortcut; swap the shortcut of the
scale tool so that S becomes scale tool shortcut and x is for what it's assigned to". In Clay's key handler
(`vendor/sculptor/state/bootstrap.ts`): F Flatten, E Smooth, S Scale (Stretch), X no longer Scale. S and E were the free
camera's back and up keys, which work while editing: with the editor open the camera flies back on X and up on Space
only (`FreeCamera.editorKeys`, set by `interaction.ts`); in play W A S D Q E are as they were. The fly camera mode lost
F (its toolbar button stays). Labels and help updated (toolbar tooltips, the fly camera's hint, the status bar, which
said "F flies to the selection" though it was Ctrl/⌘+Shift+0, the Debug panel's shortcuts, the modules' "Stretch (S)"
notes); `tools/editor/check.mjs`'s landmark step frames with Ctrl+Shift+0. Checked in the GPU browser: in play S flies
back and E up; editing, F, E, S, V arm Flatten, Smooth, Scale, Select, holding S or E leaves the camera, X flies it
back, Space up.

## 16 Oct 2026: a selection on the ground for the brushes (marquees, masking)

Kobina: "the sculpting usually affects unwanted places. let's implement selection and masking so that use a sculpt
tool it only applies within the selection. selection tool group should have constrainable with modifier rectangular
and elliptical select, and polygonal select (which closes path on double click). tool options should have add,
subtract, replace. like in photoshop"; then "tool options should have a deselect tool (ctrl/cmd+D) always if a
selection is active".

- **Tools** (`src/editor/selection.tsx`, a toolbar group "Selection" before the brushes; tool ids `mask.rect`,
  `mask.ellipse`, `mask.poly`; their cursor a thin cross): Rectangular and Elliptical Select drag a shape on the
  ground, its sides along the view's heading; as in Photoshop, Shift held from the start adds, Alt takes away, and
  Shift pressed during the drag makes a square or a circle, Alt draws it out from its middle (a key held from the press
  constrains only once let go and pressed again); a click with no drag lets go. Polygonal Select is draw.ts's outline
  drawing (a click a corner, a double-click or Enter closes it, Backspace, Esc), Shift or Alt at its first click adds or
  takes away. Tool options: Replace, Add, Subtract, Feather (m), Invert (Ctrl/⌘+Shift+I). While anything is selected
  every tool's options end with Deselect (a seam at the end of `ToolOptions.tsx`), and Ctrl/⌘+D deselects (a capture
  listener, before Clay's Duplicate).
- **Masking** (`src/gen/place/selection.ts`, the place worker): the shapes drawn in order into a mask over their box
  (1 m cells, coarser past 1 km: at most 1024 a side), inverted if asked, feathered by a blur (three box passes each
  way; the fade's 10 to 90% is the feather's metres, across the edge); a sculpt stamp's change and a Paint Ground
  stamp's weight are scaled by the mask at each point (`strokes.ts`), so nothing outside changes. No selection, no mask:
  the stamps as before. Not masked: the plant brush, the water/settlement/area tools (they make their own shapes).
- **Marching ants**: the mask's edge (marching squares at a half) chained into lines in the worker and draped on the
  ground on the page, dark under white dashes that crawl (their length kept on screen from the view's distance), over
  everything, while editing; draped again when the sculpted ground changes under them.
- The selection is working state, not an edit: not saved, not in undo.

Checked (`node tools/editor/selectcheck.mjs`, the pointer, the GPU browser): the group in the toolbar; a drag makes a
rectangle with ants (246 segments); Raise across its edge, 60 m brush: inside 8.25 -> 15.61 m, outside 7.47 -> 7.47 m;
Deselect at the end of the brush's options; an ellipse added with Shift, one taken out with Alt, a polygon closed by a
double-click; Invert; Shift during a drag a square (33.7 x 33.7 m), Alt from the middle (0.09 m from the press); a 12 m
feather: 10 m inside +8.71 m, 3 m outside +2.61 m, 25 m outside 0; Deselect and Ctrl+D (no row duplicated); undo
restores the ground. No page errors.

Perf: editor only; nothing in play. The worker's selection job (once a frame at most while a slider drags; machine
loaded, load average 13): a 120 m rectangle 1.9 ms (3.0 with a 12 m feather), a 2.3 km polygon of 200 corners with a
hole 9.2 ms, with a 40 m feather 38.3 ms (55.7 before the blur was made plain loops). A stamp with a selection: one
bilinear sample per lattice point it changes. The ants: two draws of a few thousand segments while editing, a uniform
or two a frame.

**The same evening, Kobina's next list** (checked: `node tools/editor/reloadcheck.mjs`, all passed, no page errors):
1. "the tool group dropdown doesn't show the icon-tool name, it shows what is like the tooltip": a group's tools have a
   name and an optional `hint` (`ToolGroupButton.tsx` GroupTool.hint, used in the tooltips only); the flyout lists
   "Rectangular Select", "Elliptical Select", "Polygonal Select", one line each.
2. "make add, subtract, replace a segmented (animated) control with icon like the attached": three glyphs after his
   picture (one square; two squares overlapping as one; a square with the second's corner cut out, that square
   outlined) in a sunken pill, a raised thumb sliding under the one picked (180 ms; none with reduced motion).
3. "if the app/page is reloaded in edit mode, activate edit mode and take user to location they were before reloading":
   `src/editor/resume.ts` keeps the view (the free camera's place and turn) and the tool in this tab's session storage
   as the page goes (`pagehide`, `beforeunload`), or clears it in play; `main.ts` starts the camera there before the
   city streams in (over a bookmark or the URL's place), and the editor opens with the tool once loaded. Checked: back
   editing with Flatten, the view 0.00 m from where it was; reloaded in play, play.
4. "a button to the save, file, play group for reloading the canvas without having to reload the entire page (the
   tools/clay should be unavailable while reloading)": `src/editor/reloadCanvas.tsx`, a Reload button between Files and
   Play: the gen workers forget their packs (`GenFlush`, `GenPool.flush`) and fetch them again with `?reload=n` (past the
   browser's cache), `Streaming.refreshAll` makes every loaded chunk of every layer again (the old shown until the new
   is in), the editor's road index and its list of baked edits are read again; a veil over Clay and the view (pointer
   and keys go nowhere) until the streaming is idle. Checked: 212 chunks made again in 8.0 s from 23 files fetched
   fresh (the packs round the view and ways-edit.json); T during it did nothing; the view and the editor as they were.
   Not reloaded: the terrain, the sky, the water, the labels.
   Then (the stream session's word, which owns streaming.ts, pool.ts, the gen worker: keep `refreshAll`): the
   landmarks' models are fetched with `?reload=n` too; a Reload with Black Star Square in view (`--steps=landmark`):
   the landmark layer {ready 18, tris 376,483} and the plants {ready 79, items 27,388} as they were, the models drawn.
   The authored buildings' specs are code (dynamic imports): a change to one still needs the page reloaded.
   Perf: nothing added runs a frame in play (listeners return at once when not editing; Reload and the selection's
   ants only on use). The A/B of play with the editor's chunk loaded against `ui=0` could not be read: the machine was
   at load 21 to 38 with other sessions' benches (frames ~30 ms where 6 is usual; street 32.3 against 28.7 ms, bench
   rounds 19 to 37 ms). To take again on a quiet machine: it bounds the whole editor's cost in play, not these changes.

## Clay: the side groups' headers as a row of their own (16 Oct 2026)

Kobina: the top-left and top-right tab groups as "2 rows (contextual header row, and a row containing the 2 columns like
exists now, tab bar and tab pane)"; minimised, "hide the header text but keep the header container to prevent unneeded
movement". The workspace (vendored `App.tsx`, `styles.css`) is now one CSS grid with named lines, every piece its own
child (`.dock-body` and `.dock-upper` are gone), because no nesting of rows and columns lets a header span a rail that runs
past the floor strip and a column the strip runs under. `DockGroupHeader` (`ui/DockGroup.tsx`) is that row: it spans the
rail and the column, its glyph over the rail and its title at the pane's padding; minimised it stays, empty, 34 x 35 px,
so the rail does not move. The minimise button shows while the header or the pane is pointed at (`:has()`). The bottom
strip's groups keep their header in the pane. `StripResizer` measures `.viewport-host` now.
Check: `node tools/editor/dockcheck.mjs` (spans, no header left in the panes, collapse on both sides with the rail's icons
unmoved, back from the rail, hover reveal, the column dragged 60 px and the strip 40 px, play fills the workspace): all 21
pass. No per-frame work: in play the grid holds the viewport alone, and layout runs only on a resize or a dock drag.
Editor session told (it owns the vendored shell).

## Clay: blocks picked and isolated from the view's right-click (16 Oct 2026)

Kobina: "let's make it possible to select a block with the canvas context menu. selecting isolate block isolates the
block for where you right clicked without having to open the grid modal first". The Blocks module
(`src/editor/modules/blocks.tsx`) brings a context-menu contribution (order 150: under the thing clicked and the
selection's rows, over the View rows): the block under the pointer (what is drawn there, by the host's one-pixel pick,
or the ground) named as the section's heading, with Select block (or Add to the selected blocks, Deselect / Take out),
Isolate block (or, with others isolated, Isolate this block instead / Isolate it too; Stop isolating this block), Isolate
the N selected blocks, and Show the whole city. A locked block's Isolate is greyed with the reason; nothing outside the
city's blocks. Isolated from the menu, the camera stays where it is (the Blocks window and the I key still frame the
blocks). Check: `node tools/editor/blockmenucheck.mjs` (all pass). Cost: one pick on a right-click; nothing per frame.
