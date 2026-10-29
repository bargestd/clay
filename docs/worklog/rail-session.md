# Railway bridges session

## 22 Oct 2026: the railway over Liberation Road, behind the African Regent Hotel

Kobina: "there is a rail way that passes over a bridge behind the African regent hotel, you drew the rail way on the
lower road (probably b'cos of satelite image apperance), let's fix it."

### What was wrong

OSM has it right: way/187792808 (Eastern Railway Line, `bridge=yes`, `layer=1`, 46 m) crosses both carriageways of
Liberation Road 60 m south of the hotel. The roads stage never read a railway's bridge tag: every railway was draped on
the terrain and cut where it met a road (`railways, minus level crossings` in the per-chunk overlay), so in the game
the line came down to the road and crossed it on the level. 21 railway ways in the city are tagged bridges: over
Liberation Road, the Airport Bypass, Kings Avenue (Tema) and three small roads near Tema, the rest over streams. All
of them were drawn on the ground.

### The real one (Street View, Sept 2024; scratchpad only)

From both carriageways 45 m out, from under the deck and from the Kofi Annan St junction: a concrete beam bridge over
the whole road with a steel railing on its edges; a pier of two round columns on a cap in the median; a concrete
abutment down to the ground at each end; stone-pitched slopes beside the abutments, the track on an embankment either
side. The columns and the east abutment are painted at the foot: green to about 1.2 m, gold to 2 m, red to 2.8 m (a
mural on the west abutment). A minibus under it gives about 5.1 m to the girders and 1.3 m of girder: the formation
(what the ballast stands on) 6.5 m over the road. Liberation Road dips 2 or 3 m towards it from the south; the
terrain model is too coarse to show that, and the road stays as it was.

The Airport Bypass bridge, 450 m east, is the other way round: the Bypass is dug down between vertical concrete walls
and the railway stays near the ground (a level crossing 27 m east of it). Not built: it needs a cutting (cuts.py),
not a lifted track.

### Built

- `pipeline/accra_pipeline/railbridges.py` (new): railway bridges laid by hand, one checked site so far (`liberation`).
  The railway through the bridge way is chained end to end with its neighbours; the formation is level across the
  span at the clearance over the highest road it crosses; the banks fall away at 2% after a 60 m rounded top until
  they meet the ground (318 m east, 321 m west; the east one is down before the Bypass). Output: bridge records of
  their own, pack kind 3 (the span) and 4 (the bank, in pieces under 96 m), gauge in `br_lanes`, flags: bit 2 the
  abutment vertex with bits 4-7 the room in front of it (half metres, from the span's end to the nearest carriageway
  less 2 m), bit 3 a join. The railway on the ground leaves out the stretch that is up.
- `roads.py` hooks: `railbridges.build` after the viaducts; the span counts as a deck for `clearance.clear`
  (Open Buildings shapes under it go) and the banks' footprints go to it as `banks` (a footprint with its middle on a
  bank goes, an authored one stays: 4 sheds of 32-50 m², 60-100 m west of the road on the south side); railways for
  the overlay through `railbridges.off_ground`; poles and boards under the deck go (`decks_up`); the records go to the
  chunks with the bridges.
- `src/gen/deck.ts`: a `track` deck (no lamps, no markings, ends left to the abutments, the portal pier with slimmer
  columns on a 1 m cap, the columns painted in the three bands).
- `src/gen/roads.ts`: `railSpan` (the deck builder's track deck, `edge: 'rail'`, its ballast), `railBank` (laterite
  formation 6 m wide, 1:1.5 slopes to the ground, grass, stone-pitched within 14 m of the abutment; at the abutment a
  concrete wall 7.8 m wide with the bands at its foot and, beyond its sides, the slopes turning into stone-pitched
  cones that spill towards the road as far as the room allows, a concrete wing on each cone's inner side); sleepers and
  rails on both in the detail mesh (`sleepersAndRails` takes the formation's heights).
- `src/render/roadMaterial.ts`: road layer 12 `pitch`, procedural: stones about 0.3 m in mortar on the old concrete
  scan, a tone per stone, domed, the average beyond a few pixels a stone. A branch in the existing program, no new
  program, no new fetch.
- `src/data/pack.ts`, `src/gen/roadKinds.ts`: the kinds and the layer written down.

### Runs

- roads (`GRADE_OUT` to the scratchpad; grade.bin is not this change's: the live one is from 17 Oct and another
  session's landmark grounds have changed it since), 208 s: `railway bridge liberation: formation 43.07 m (6.5 m over
  the road), span 46 m, banks 318 m and 321 m at 2.0%`, `buildings_on_rail_banks 4`, earthworks `0 under it`.
- pack into the scratchpad (`p.OUT = ...; p.run()`), 126 s. Differing from live: `r_12_5`, `p_12_5` (this change) and
  `r_10_1`, `r_22_5`, `r_22_6`, `p_12_4` (not this change: another session's unpublished state or run-to-run noise;
  left alone). Published `r_12_5`, `p_12_5` and their manifest entry only, totals patched by their own difference
  (old files in the scratchpad's `live-backup`).
- Traffic not rerun: no road changed.

### Not like the real one yet

- The billboard gantry over the road at the bridge and the blue direction sign on the deck's north face.
- The deck is the kit's clean box girder, deeper and paler than the real slab on beams; the mural on the west abutment.
- Liberation Road's dip towards the bridge.
- How far the banks run is not seen from the road: 2% is an assumption.
- Trees: the tree stage keeps trees off road surfaces but not off railways, so some stand on the line east of the
  road (they did on the ground track too). A vegetation rule and rebuild, for the vegetation session.
- The other 20 railway bridges are still on the ground; each needs a look at Street View first (the Bypass a cutting).

### Perf

```
Perf: railway bridge laid by hand (Liberation Road): span, two banks, ballast, sleepers and rails up on them
Scales with: railway bridge sites (one); geometry in the road chunks they cross, within roadRadius (base) and
  lod0Radius (detail) on every preset, like the road decks. Nothing per frame.
Frame, before -> after: not measured. The machine was under load from other sessions (load average 14): at the
  unchanged reference pose ("street") the same build read 8.6, 10.2, 14.7 ms live and 11.9, 15.8, 8.6 ms staged, so
  the run fails the 0.3 ms bracket and no number from it is kept.
Draws / triangles / GPU MB (exact: same code, live packs on :5173 vs staged on a scratch server, at the bridge
  pose 4873.3,890.0 h356, High, 1920x1080, two rounds each, identical both times):
  roads (base) layer: 620,022 -> 623,524 triangles (+3,502), 34.873 -> 35.063 MB (+0.19)
  detail layer:       209,856 -> 213,034 triangles (+3,178), 8.224 -> 8.297 MB (+0.07)
  draws: none added (the records are in the chunks' existing meshes)
Worker: the road layers' generation averages over 94 chunks (14-22 ms base) moved with the load in both; the added
  work is a few hundred quads in two chunks, not separable from that noise.
Shader: road layer 12 is a branch in the existing road program (no new program, no new texture fetch); only the
  stone-pitched slopes by the abutments take it.
Download: r_12_5 94,966 -> 95,380 B (+414), p_12_5 57,870 -> 57,815 B (-55: four sheds).
Per preset: the same geometry on Low, Medium, High and Ultra (shots on live data, all four presets look right).
Bench flight: not run (the flight does not pass this bridge and the machine was loaded).
Not measured: frame time (above); other hardware.
```
