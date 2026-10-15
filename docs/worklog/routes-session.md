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
