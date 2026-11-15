# Gates session

## 6-7 Nov 2026: Accra's gates as they are (looks, widths, colourways, sliding or hinged, doors in or beside)

Kobina, with fifteen Street View pictures (thirteen gates, two walls): "the house gates we have are limited and miss
the flavours of gates that are actually popular in ghana. the container style corrugation, the bevel plates, the
double and single gable tops, arch tops, the single gate option (stand alone or inset), also gate width settings, and
color ways. sliding or hinge options etc. let's update our gates with the design options I have attached as guide. as
faithfully as possible. high quality with LODs".

Before this: eight styles (src/render/kit/gates.ts, 24 Oct, docs/worklog/poles-session.md), a model per style and
three width classes stretched to the gate, a draw per archetype in use, one colour.

### Built

- **A look as one number** (src/render/kit/gateLook.ts, 15 bits in the gate record's style slot): body (14), top (6),
  crest (6), one leaf or two, door (none / in the left or right leaf / beside on the left or right), hinged or sliding.
  Bodies from the pictures: bevel plates with ribbed strips between groups (1, 2, 6), container corrugation between X
  plates (3, 5) or hipped plates (13), corrugation between bands of diamonds in the trim (15), fine ribs with a rolled
  bolster and sloped plates (14), straps and a ring band with plates below and scrolls (10, 11), louvres with a
  diamond-mesh middle and stainless rings, bars and plaques (4), timber boards with scroll windows (9), curved sheet
  under a wave with curved bars and long pull handles (12); and the five old bodies (sheet panels, bars over sheet,
  spear bars, ribbed sheet, grille). Tops: flat, gable, double gable, arch, double arch, wave. Crests: rods, barbed
  spears, crosses, spikes, curls. "Left" and "right" are as seen from the street (the model's +x shows on the left).
- **Colourways**: paint and trim (a second colour per instance: the container gates' white frames, diamonds, rings,
  scrolls, handles). Sixteen named pairs taken from the pictures, plus any colour.
- **Models at the gate's own width and height** (src/render/kit/gates.ts `gateModel`, 5 cm steps): plates, ribs,
  bars and points counted to fit, no stretching. Three levels: near (relief on the street face, corrugation both
  sides, crest, hinges, locks, handles, wheels and track), mid (street-face relief only, simpler crest, no small
  hardware), far (each leaf's outline, the bands' rails in the trim). Triangles: near 370 to 6,800, mid 370 to 3,550,
  far 24 to 160 (tools: the scratchpad `gt/models.mjs` built every body at each level in Node through Vite's SSR
  loader).
- **Made in the place worker** (src/gen/place/gateModels.ts, handler `gateModel`): built, vertices merged, plain
  arrays transferred. 1 to 20 ms a model there, never on the page. The place worker already carries three.js, so no new
  download on the way to flyable.
- **One BatchedMesh draw per level band** (src/render/gates.ts): every gate within Quality.gates in one batch (near
  model within the new Quality.gateDetail, mid beyond; a shadow caster with the props), out to Quality.gateFar in
  another (far model, no shadow). Paint and trim from a small float texture read in the vertex shader by the batch's
  instance index. No per-instance culling or sorting (three then skips its own per-frame pass); instances rewritten
  when the chunks change, a model arrives, or the camera has moved 15 m. Model slots reused when their model goes out of
  use; the buffer grows by half when full of models in use. A level not made yet is stood in for by the nearest one
  made.
- **Walls job** (src/gen/walls.ts): GATE_REC 13 (look, trim added); city gates' looks from the photo designs by hash
  (`cityLook`: weighted designs, their own tops, crests, doors and colourways; sliding only 3 m wide or more; a door
  beside only where the wall goes on past it); a door beside lengthens the cut by 1.4 m on its side and gets a third
  pier; Low/Medium's flat leaf gets the door's leaf too. Edits saved before today with `style` draw the old style's look.
- **Editor**: Properties (src/editor/panels/gate.tsx) Look (body, top, crest, leaves, opening, door), Size (width 0.9
  to 8 m, height), Colours (colourway, paint, trim); saved as `look` and `trim` in world.json (GateEdit, GatePlace).
  Picking and the selection box include a door beside and a shaped top.
- Quality.gateDetail: High 40 m, Ultra 70 m (Low and Medium draw no gate models, as before).

### Checked

- Look-dev in the Browser pane (Playwright not used: Kobina, 6 Nov, a high-severity Playwright CVE; the Chromium it
  needed was downloaded and removed again unused): a test wall on Black Star Square with one gate per picture, placed
  through the editor's world edits in memory; then the city's own gates in Osu (4196, -5392). Picture 2's layout
  (double bevel gate, a door beside past a third pier, rods over the strips) came out of the city's hash on its own.
- Fixed on the way: left/right mirrored (doors, the wave), two locks on one stile with a door at the meeting, ribbed
  strips too faint (now 0.3 m, 5 channels, their bars going up as rods under a crest), X/hip plates too shallow (3 cm),
  the louvre gate's diamond mesh z-fighting, one motif on a wide louvre gate (now one a 1.3 m section).
- `npx tsc --noEmit`: clean.
- Not checked by real clicks: the editor's Gate tool and Properties in use (tools/streetedit/editcheck.mjs needs
  Playwright); the panel's items were built in the page for a city and a placed gate without errors.

### Cost (perf-gate)

Measured 6-7 Nov 2026 in the Browser pane (its frame rate follows the screen and the machine: these are not the
uncapped intervals the profilers read), one page each, the gates' group hidden and shown in turn (5 pairs of 120
frames on High, 4 on Ultra), median of each; load average 5 during "before", 8 to 10 during "after" (the user's Chrome
GPU process busy), so only the on/off differences compare. Pane 1118x855 at DPR 2.

| | before (8 styles) | after |
|---|---|---|
| High gate-street: draws / triangles (all passes) | +8 / +35k | +3 / +126k |
| High gate-air | +13 / +43k | +5 / +95k |
| High frame p50, gates hidden -> shown | 13.40 -> 13.31 | 23.06 -> 23.35 (noise: +-0.5) |
| High main thread (cpuMs.frame) | 3.49 -> 3.41 | 4.60 -> 4.49 |
| Ultra gate-street: draws / triangles | not measured | +2 / +268k (7 near, 79 mid, 432 far) |
| GPU memory (registered) | 0.56 MB | 7.6 MB High, 10.5 MB Ultra |

Main thread: nothing a frame; a pass over the loaded gates' records on a refresh (15 m of camera movement or a chunk or
model change), not timed alone. Place worker: 1 to 20 ms a model, ~150 to 230 models in a session's first minutes
round a street. Triangles are inside the +5 % (High) and +10 % (Ultra) allowance of the frame's 4.4 M and 5.5 M.
WEBGL_multi_draw present in the pane's Chromium (without it three draws each gate alone). Bench flight not run (no
Playwright).

## 7 Nov 2026: the two walls from his pictures, then piers, spikes and stagger as options

Kobina: "Yes, add the walls" (pictures 7 and 8 of the fifteen), then, seeing them: "1. the spikes should be an option,
that can be applied on top of any wall 2. the staggered design lacks a depth settings. 3. the like the old render,
almost all walls have the interleaved piers. make it a togglable option and add width an depth settings to it as
well", and "stop the measurements".

### Built (src/gen/wallStyles.ts, src/gen/walls.ts, src/render/wallSpikes.ts, the facade shader)

- **Two wall types** (WALL_MATS 7 and 8): *Staggered rough render* (picture 7): panels ~1.9 m, each stood out of the
  line or back from it by its stagger depth in turn, level on top (stepping down a slope), sand-coloured, a sprayed
  (tyrolean) stipple in the facade shader (aWall's fourth byte = finish 1; the grain only where a pixel is smaller
  than it). *Old render* (picture 8): pale yellow paint peeling to grey cement in patches, rising damp, drips, a
  painted coping band (finish 2, the wall's height in aWall's first byte). Wall colours are linear bytes (the photos'
  sand (205, 180, 140) is (158, 118, 70)).
- **Options on every wall** (WallOpts; WallEdit and WallLine carry what differs): piers (on/off, width 0.2 to 0.8 m,
  depth = how far proud of each face 0.02 to 0.25 m, spacing 1.5 to 8 m; at both ends, at corners sharper than 35
  degrees and evenly between; on panel, render, block and old walls), spikes on top (any type but the balustrade and
  railing: runs to src/render/wallSpikes.ts, a metre strip of iron spikes and broken glass instanced within
  Quality.wallSpikes, one draw, no shadow), stagger depth (0.02 to 0.3 m) on staggered walls.
- **The city's walls** (cityWallMat, cityWallOpts by hash, the same in the walls job and the editor's worker): 16 %
  of villa and bungalow walls in planned, estate and sparse districts staggered; 20 % of compound houses' render walls
  and 9 % of others' in informal, commercial and planned districts old; piers on 86 % of render and block walls (2.8 to
  3.6 m apart, 0.3 to 0.4 m wide, 4 to 9 cm proud) and every old wall; panel walls' pilasters as before; spikes on
  every old wall and 7 % of render and block walls in those districts.
- **Quality**: wallStyles (the two types and finishes), wallPiers (the city's piers), wallSpikes (m): High 1 / 1 / 60,
  Ultra 1 / 1 / 90, Low and Medium 0 (no walls drawn there). Collision builds walls with styles and piers on whatever
  the preset (gameplay the same).
- **Editor** (src/editor/panels/wall.tsx, modules/walls.tsx): Stagger depth on staggered walls; a Piers section
  (toggle, width, depth, every); Spikes on top; a new type brings its own options (the old wall its piers and spikes).
  City walls show the city's values and save only what differs (BlockWalls.first gives the editor the pack index).

### Checked

- Pane look-dev (before piers/spikes became options): a staggered wall and an old wall drawn on Black Star Square
  against pictures 7 and 8; a city staggered wall closing an alley in Osu.
- Node smoke test (scratchpad gt/wallopts.mjs): a 29 m wall with a corner: plain render 12 triangles; with piers 122
  (11 piers); wide piers every 2 m 172; spikes on render, block, sheet, staggered and old walls give runs; old without
  spikes none; stagger depth applied.
- `npx tsc --noEmit` clean.
- Not checked: the options in the pane after they became options (stopped on his word), the editor's controls by
  clicking.

### Cost (as far as measured before he stopped the measurements)

- Walls job on 644 real chunks (Node, scratchpad gt/walls.mjs), the two types alone, before piers were city-wide:
  wall triangles 11.80 M -> 14.92 M (+26.5 %), build 6.2 -> 8.1 s over all chunks (worst chunk 26 ms).
- Pane A/B (High, harness, one page per value, load 6 to 10, `wallStyles:0,wallSpikes:0` against on), same stage:
  aerial pose +124k triangles (4.10 -> 4.23 M, all passes), draws equal; walls' GPU memory 17.5 -> 23.8 MB; 176 to
  206 spike strips drawn. The street pose streamed differently between the pages (369 against 449 draws): not usable.
- **Not measured: piers on most of the city's walls** (each pier is a 10-triangle box; a plain wall piece is 6
  triangles for up to 8 m, so a pierced render wall has several times its triangles). Quality.wallPiers turns the
  city's piers off in one switch; measure it (page A/B `wallPiers:0` against 1, and the Node chunk count) before
  committing.

## 7 Nov 2026: the city's gates turned to their streets

Kobina: "almost all the gates placed in the city have their backside facing the road, why". The walls job chose a city
gate's street side by its seed's lowest bit (src/gen/walls.ts, since the 24 Oct gates: the old models looked much the
same from both sides), so half faced their compound. Checked over every wall pack (the walls job in Node, scratchpad
`gt/facing.mjs`; each gate's street face against the nearest street polygon of roads.pkl, `gt/facing.py`):

| generated gates (409,409; 5,768 standing in a street left out) | before | after |
|---|---|---|
| street face towards the street | 204,549 (50.0 %) | 404,668 (98.8 %) |
| towards the compound | 204,860 | 4,741 |

- **Fix (runtime)**: the pack's head already runs along the wall with the street on its left for 98.8 % of generated
  gates (the plot rings' direction), so the street face goes to the head's left. A mapped gate (72) takes the line of
  the wall it stands in and the side its head gives (`side = cos(a - head) >= 0`).
- **Pipeline (plots.py), run the same night on his "Yes, rerun it"**: a mapped gate's head now has its nearest street on
  its left (it had none: 0). For generated gates two explicit rules were tried in full plots runs and both came out
  worse than the plot outline's own direction, so neither was kept (the comment in plots.py says why): turning heads so
  the main building is on the right (1,586 turned, 403,684 then faced the street: a house fronting its street has its
  middle out past the gate wall's line), and so the plot is on the right (235 turned, 404,481). The 4,741 left facing
  away from the nearest street are mostly in walls between two compounds (plans in the scratchpad `gt/maps`), where
  either way is arguable.
- **Published**: the rerun also laid one block's walls differently (block 45,8 at (2575, -5715), his hand-edited one:
  its inputs changed after 4 Nov), which would have moved his edits there. So nothing of the rerun went live but the
  mapped gates' heads: walls.pkl (4 Nov, the live packs' source) with those heads (`gt/heads.py`), packed by
  tools/walls/packwalls.py and published: 17 wall packs replaced, each differing from before in gt_head alone
  (`gt/packdiff.py`), the other 306 byte-identical, no edit carried. walls.pkl replaced by it; the old one kept as
  cache/stage/walls_pre_gates.pkl, the live packs and manifest in the scratchpad `gt/live-backup`. Mapped gates facing
  their street: 33 -> 69 of 72.
- Every body's near model carries its relief on -Z, the side turned to the street (scratchpad `gt/side.mjs`: bevel 160
  detail vertices on -Z against 36 on +Z, louvres 424 against 36).
- Pane: Osu (4192, -5378), street level: a city X-plate gate with its door beside shows its street face; after the
  publish, the mapped gate at MMT Station (1865, -6508) shows the street its front.
- Perf: no change in work (the same records and models, a cosine in place of a hash bit, per gate per chunk build in the
  gen worker); not measured. Doors beside are re-decided for the gates that turned (which side the wall goes on past),
  so some looks change; the model count stays within the same keys' range.
- `npx tsc --noEmit` clean; plots.py compiles.
