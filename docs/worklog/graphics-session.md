# Work log: graphics pass (roads first), lanes, lights and signals

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "graphics" (Claude Desktop), started 11 Oct 2026 on Kobina's word: "bump up the quality of the graphics, start
with the roads, AAA is the target for Ultra". Shares the checkout with the other sessions (Water was live the whole
time): stage by path or hunk only, never stash / reset / `add -A`. Dev server: preview `accra-roads` on :5177 (HMR off).

## The requests (Kobina, 11 Oct)

1. Asphalt looks new everywhere, "just voronoi-looking cracks in some places"; roads bland; kerbs boxy. Reference: a GTA V
   street (patched, cracked asphalt, a chunky worn painted kerb).
2. Many roads are wider in real life; some are 3 lanes but drawn as 2: check again and fix.
3. Traffic lights and street lights wrongly placed, sometimes in the middle of the road.
4. A traffic system that runs the traffic lights, to be used by the vehicle traffic system that comes next.

## What exists now

| # | Item | Where |
|---|---|---|
| 1a | Road wear in road coordinates (Quality.roadWear: High 1, Ultra 2, `?wear=0|1|2`) | `src/render/roadMaterial.ts` WEAR_*, `src/gen/roads.ts` Axis |
| 1b | Kerbstones: half-battered profile, 915 mm units, joints, chipped paint block by block, grime | `src/gen/roads.ts` kerbStones, shader KERB_MAIN (layer 10) |
| 1c | Lane paint: chips, crazing, dirt | decal shader, `#if ROAD_WEAR` |
| 2 | Lanes: checked corridors, gap fill, even counts for two-way roads, paved shoulders, hand overrides | `pipeline/accra_pipeline/roads.py` fix_lanes |
| 3 | Lights off the carriageways (street lights, mapped lamps, signs); traffic lights from signal sites | roads.py furniture, signal_sites |
| 4 | Signal controllers and heads | `src/traffic/signals.ts`, `src/traffic/signalHeads.ts`, `public/data/v1/signals.json` |

### Road wear: how it works

- **Wear axes** (pipeline): every paved carriageway's centre line goes into the road packs as line kind 40 (`axis`), cut
  per chunk with a 20 m margin, width in `ln_w`, and per axis line `ln_ax_a` (lanes | one-way << 4 | traffic level << 5),
  `ln_ax_b` (seed), `ln_ax_c` (wear 0..255: class, surface, a 700 m district noise, the street) and `ln_ax_s` (metres
  along the way at the line's start, so wear runs on across chunk borders). Old code ignores kind 40; old packs have no
  `ln_ax_*` and the wear falls back to map axes.
- **Generator**: each draped piece of asphalt takes the axis its centroid belongs to (inside a road's width the busier,
  then wider road wins, so its wear runs through junctions) and every vertex gets (metres along, offset, half width) in
  `aRd`; the piece's colour carries (attr, wear, seed). Pieces with no axis (parking, aprons, bridge decks) stay plain.
- **Shader** (asphalt layers, top faces): stretch tone and construction joints, half-width relays, wheel tracks and
  lane-centre oil, patches / a trench along / a trench across (saw-cut or ragged, some tar-sealed), paving-joint,
  wheel-track, edge and transverse cracks (meandering lines, not cells), alligator cracking in the wheel tracks,
  potholes showing laterite, oil drips, dust thick towards the edges. Hairlines fade by pixel coverage (`lineCov`).
  Relief comes from analytic slopes in road coordinates turned by the road's axes: derivative bump mapping sparkled.
- `ih` / `in1` / `in2` / `wn` are integer-lattice noises: the old float hash loses its bits a few km from the origin
  (that was the blocky lane-paint wear). `wn(rel, f, salt)` needs 512 f whole.
- A paved shoulder lies outside the axis' width (the axis is the middle of the lanes), so it gets dust and age but no
  wheel tracks.
- **Pieces are cut along road edges** (`AxisIndex.split`): where a draped piece reaches more than 0.4 m past the edge of
  the road its middle lies on (junctions, neighbouring carriageways), it is clipped there and the far part finds its own
  road. Before that, the seams between roads' wear followed the triangulation's diagonals (brown wedges at junctions).
- **Exposed aggregate** (Kobina's second reference, a close-up of stony asphalt): stones of about 14 mm as a cellular
  dome field on the map's axes, paler and a little polished on top with dark binder between; amount from the road's wear
  and the stretch's age, most in the wheel tracks, none on fresh patches or under oil, tar and dust. Resolves within a
  few metres (it fades by the pixel's footprint), then blurs into a paler, rougher grey.
- The scattered patch / pothole / oil decals and the edge-dust ribbons are not made for asphalt when wear is on.

### Lanes (2)

- OSM tags were being followed; the errors are in the tags (and in untagged stretches defaulting to 2). Checked 85
  points on the 60 longest named main roads against satellite imagery (look only: `node tools/roads/satlook.mjs`).
  Raised to 3 each way: Independence Avenue, Liberation Road, Ring Road Central, Nsawam Road, J.J. Rawlings Avenue,
  La Road, George Walker Bush Highway, Graphic Road, Teshie Road, Accra-Tema Beach Road (`LANES_CHECKED`, raise only).
- Confirmed at 2: Ring Road East and West, Giffard Road, Spintex Road, the motorway, Achimota Forest Road,
  Agblezaa-Manet Road, Dansoman High Street.
- Paved shoulders on one-way motorway / trunk / primary carriageways outside the built-up streets (`SHOULDER`); two-way
  roads with no tag get an even count (a 9.8 m secondary was "3 lanes"); tertiary default 6.4 -> 7.0 m.
- **Where a widened carriageway grows**: OSM drew its line for a narrower road between a median and, often, a frontage
  road. It may take the median down to 1.2 m between the pair, the rest goes outwards while a metre of any separator is
  left, and what still does not fit comes off the lane width (down to 2.9 m). The line moves by half the difference
  (`shift_line`, vertex for vertex so node ids stay aligned). 760 carriageways grew, 78 were tight. Growing only about
  the line closed medians (Independence Avenue); growing only outwards swallowed Ring Road Central's paved separator.
- **By hand**: `public/edits/city-edits.json` `"lanes": [{"way": <osm id>, "lanes": n}]` wins over everything. There is
  no toolbox UI for it yet (the surface tool's `ways.json` only lists minor roads).

### Signals (3, 4)

- `signal_sites`: OSM `highway=traffic_signals` nodes within 45 m are one junction; its box is a circle; every
  carriageway entering the box towards its middle is an approach with its stop line where it enters (links inside the
  box are not approaches: that put the old lights in the middle of junctions). Approaches along one axis share a
  stage; a single-axis site (a pelican crossing) gets an all-stop stage. Heads: kerb side (a mast with an arm for wide
  approaches), plus the median side of wide one-way carriageways, each tested against every carriageway.
- `Signals` (runtime): fixed time, green / 3 s amber / 2 s all-red, per-site offset. `state(site, approach)`,
  `ahead(x, y, headingDeg, reach)` for vehicles, `near`, `stage`, `tick(dt)`. Harness: `__accra.traffic.signals`.
- `SignalHeads`: two instanced meshes; each instance carries (cycle, green start, green length) and the shader picks the
  lit lens from the clock, so the heads cannot disagree with `Signals.state`.
- The furniture stream no longer carries traffic lights (type 5).

## Running the data

- `npm run data -- roads` then `cd pipeline && uv run python ../tools/roads/interchanges.py && uv run python
  ../tools/roads/footbridges.py`, then `plots` if road widths changed (walls follow the roads), then pack.
- **Pack without a hole**: other sessions' pages fetch packs while `pack` deletes and rewrites them for ~100 s. Pack into
  a staging folder and copy only what changed (rsync by checksum, each file replaced atomically): see the Log for the
  commands. The first run changed only `packs/r_*.bin` and `manifest.json`.

## Tools

- Poses: `tools/roads/wearposes.json` (eye / kerb / 7 m / 120 m on eight streets), `tools/roads/sigposes.json`.
  `node tools/m5shots.mjs --base=http://127.0.0.1:5177/ --posefile=tools/roads/wearposes.json --out=NAME --q=ultra`
- Before: `docs/screens/roads-wear-before/`.
- `node tools/roads/satlook.mjs OUT_DIR --points=points.json --m=60` (declines Google's optional cookies; writes outside
  the repo; look only).

## Gotchas

- zsh does not split `$VAR` into arguments: pass lists through a file.
- `rhash` on whole numbers is periodic (dot lattices): use `ih`.
- A hairline's coverage must fade with its share of the pixel, or grazing views turn cracks into thick soft bands.

## Log

- 11 Oct: baseline shots; wear axes in roads.py / pack.py (kind 40, `ln_ax_*`), decoder, generator (road coordinates,
  kerbstones), shader (wear, kerbs, paint). Derivative relief sparkled on hairlines: analytic slopes instead. The M4
  "glints" turned into square confetti once the hash was exact: off with wear.
- 11 Oct: Kobina added lanes, lights and signals. Satellite check of 85 points; `fix_lanes`; signal sites, stop lines and
  arrows from approaches; street lights and mapped lamps tested against every carriageway (double median lights
  4,404 -> 3,198, kerb lights 7,058 -> 6,177: the difference stood on side-road mouths and turn lanes); `Signals`,
  `SignalHeads`. 57 signalised junctions, 202 approaches, 300 heads.
- 11 Oct: junction pieces cut along road edges; dust in streaks along the traffic (it was blotchy from the air); medians
  and separators kept when carriageways grow; exposed aggregate.
- Data runs: roads (80-150 s), interchanges.py + footbridges.py (interchanges.gen.ts changed: lanes), plots (150 s, walls
  follow the widths), pack into the scratchpad then
  `rsync -rc --include='packs/' --include='packs/r_*.bin' --include='packs/w_*.bin' --include='manifest.json' --exclude='*' STAGE/v1/ public/data/v1/`
  (staging by `import accra_pipeline.pack as p; p.OUT = Path(STAGE)/'v1'; p.run()`). Buildings, terrain (eight `co_*`
  sections) and overview came out byte-identical every time.

## Open

- Where two ways of one road differ in width, the narrower one's pieces see the wider surface as "past the edge": a
  dusty band that ends on a hard line at the joint (Ring Road Central by the separator).
- 71 dual carriageways still have no median (mapped too close together, most were closed before this pass too).
- Bridge decks and interchange kits have no road coordinates yet (plain wear on map axes): `src/gen/deck.ts` knows its
  centre line and could pass them.
- Concrete roads could take slab joints from the same axes.
- A lanes tool in the toolbox.
- Vehicles: `Signals.ahead` is ready; lanes come from the wear axes (centre line, width, lanes, one-way per chunk).
