# Street bits: cables, gullies, drains, kerb inlets, jersey mesh, mesh fences (10 Dec 2026)

Kobina's list of 10 Dec 2026, then two more asks the same day. Everything here is on High and Ultra unless it says
otherwise; Low and Medium keep their own cheap forms.

| Ask | What was done | Quality field |
|---|---|---|
| City cables still the old Low/Medium lines on the upgraded poles | city cables drawn as the editor lines' lit stranded ribbons within 45 m, the 1 px line beyond | `powerNear` (High 110, Ultra 160; the ribbons reach min(powerNear, 45) m) |
| Gullies flat and shiny unless seen from above | the grate's slots traced into the bars' sides and the pit by the view's angle, no sky in a slot, the grate's average far off | `gullyDepth` (1 on all four) |
| Drains: rotten concrete, ground through the tops, ground through covered drains, cast and slab sections | drains' faces from the concrete library; lips and fascia joined to the walls; covered drains as one sheet traced in depth (slabs, cast) | `concrete` (0/0/1/1), `drainCover` (0/0/1/1) |
| Kerb drain inlets at chosen path points | an inlet box in the kerb at each picked node, kerb stones laid round it | none of its own (a few boxes in the kerb's own draw) |
| Jersey barrier mesh only seen at special angles | the wire mesh drawn as coverage: each pixel as covered as the wires cover it, box-filtered, wires as wide as they show | `wireMesh` (0/0/300/450 m) |
| Name "jersey barriers" | renamed in the editor | |
| Wire mesh fences in the wall tool, renamed Wall/Fence | chain-link and welded twin-wire fences as wall types, the welded one optionally on a low brick wall | `wireMesh` for the mesh; the posts, rails and plinth are walls |
| Covered drain slabs as in his Warren Concrete picture, as a new default | "slabs between the walls": slabs set between the walls' tops, a slot of two half slots at every joint | `drainCover` |

## Files

Mine, new: `src/render/drainCover.ts`, `src/render/wireMesh.ts`.

Shared files, my edits only (exact replacements; other sessions have their own changes in the same files):

- `src/gen/roads.ts`: drains' concrete (`ConcSolid`), covered drains (`CoverSolid`, `coveredDrain`, `COVER`, the mix,
  `paint()` for Low/Medium), kerb inlets (`INLET`, `inletsAlong`, `kerbInlets`), city cables bucketed per 125 m cell
  (`cableCellsOut`).
- `src/gen/walls.ts`, `src/gen/wallStyles.ts`: the two fences (`chainLine`, `weldedLine`, `CHAIN`, `WELDED`,
  `PLINTH_*`, `FENCE_REC`), the brick and precast finishes; the barrier's wire panels.
- `src/gen/collide.ts`: fence panels as two triangles each (`fenceCol`), every preset.
- `src/gen/buildings.ts`, `src/workers/gen.worker.ts`: `fenceCol`, `cableCells`, `setDrainCover`.
- `src/render/materials.ts`: the brick (stretcher bond, per-brick tone, mortar) and precast finishes.
- `src/render/roadMaterial.ts`: `gullyGrate()` under `GULLY_DEPTH`.
- `src/render/powerLines.ts`, `src/stream/layers.ts`, `src/main.ts`: the city cable ribbons (`cables_near_city_*`),
  the cover and concrete meshes of the detail layer (`detail_cover_*`, `detail_conc_*`).
- `src/core/quality.ts`: `wireMesh`, `gullyDepth`, `drainCover` (and the comments).
- `src/data/worldEdits.ts`: wall types 12/13, heights, `cover?: number[]` on drains, `inlets?: number[]` on kerbs.
- Editor: `src/editor/panels/drain.tsx` (Cover per stretch), `panels/kerb.tsx` and `modules/kerbs.tsx` (Drain
  inlets), `panels/wall.tsx` and `modules/walls.tsx` (fence types, Low wall), `vendor/sculptor/ui/Toolbar.tsx`
  (Wall/Fence), `toolAvailability.ts`.

## Covered drains

`CoverSolid` in roads.ts lays one flat sheet per covered stretch (uv: slabs along from the start, metres across; params
u8: kind, slab length cm, seed, channel half-width cm). `src/render/drainCover.ts` draws it with the concrete library
and traces the holes in it as boxes (exact, not stepped: `dcTrace`), so a joint or slot has sides and a dark under it
from every angle. Kinds (`COVER` in roads.ts; the editor's values are these + 1, 0 being the drain's own):

- `inset` (default, editor 3 "Slabs between the walls"): the walls' tops stay showing either side (own tone, outer
  edge tooled round), a gap of 5-13 mm each side, hairline joints, and at every joint a rounded slot 34-48 mm wide
  straddling it, about 0.55-0.65 of the channel's width long: each slab ends in half a slot, as in his picture.
- `slabs` (editor 1 "Slabs over the walls"): the first version, kept as he asked: slabs over the walls' tops, own
  joint width, two lifting slots each.
- `cast` (editor 2): brushed broom finish, saw cuts about every 3 m.
- The own mix: mostly inset slabs, some cast, about 4% slabs missing.

Seen from a slant the slots first read as light raised bars: the trace hit the slot's far inner wall and lit it like a
face in the open. Its walls now fall dark with depth (`hAo = 0.06 + 0.5 exp(-d / 11 mm)`, the sun's normal tipped up),
so a slot reads dark from every angle, out to 40 m along the drain. The far coverage of joints, slots and gaps is
blended in by their size under a pixel, so they fade by being small, not by a distance.

Low and Medium: the road shader's concrete on the same sheet, joints, slots and saw cuts painted (inset: the wall-top
lines, joints, slots).

## Fences

Wall types `chain` (12) and `welded` (13), "Fence" in the editor. From his two pictures:

- Chain-link: round posts every 3 m (heavier at ends and corners, domed caps), top and mid rails, a 50 mm diamond
  mesh of 4.2 mm wire, black.
- Welded: 2.5 m panels of 6 mm uprights every 50 mm and doubled 9 mm horizontals every 200 mm (height in whole
  200 mm rows), 30 mm tips, square posts with black clamps every 0.45 m, green; "On a low brick wall" (default on,
  0.6 m, 0.25-1.2): a brick plinth (stretcher bond) with a precast coping and base plates.

The mesh is the wire renderer's (srgb colours: `srgbOf`). Gate cuts are taken out bay by bay. Collision: each panel
two triangles (`fenceCol`) on every preset; the posts, rails and plinth are wall triangles. The physics treats both as
unbreakable for now (`strength` in wasm/accra-phys has no entry for 12/13).

## Looking at things in the page (the look server)

- Page: `http://localhost:5311/tools/look/run.html?ui=0&q=high&qset=sounds:0,engineVoices:0,sfxVoices:0` (`q=` is the
  preset), resize the pane to 1280x800.
- An edit without the editor: set `__accra.host.worldEdits.data.blocks[key]...`, then
  `h.pool.setEdits({ type: 'edits', blocks: B, only: null, fuel: h.worldEdits.data.fuel ?? {} })` and
  `h.streaming.refresh([layer], x0, y0, x1, y1)` (`'walls'` for walls and fences, `'detail'` for drains and kerbs).
  The block key is `${floor((x - f.detail[0]) / f.chunk)},${floor((y - f.detail[1]) / f.chunk)}` with
  `f = __accra.host.frame`.
- Test sites: covered drain block `37,8` drain edit 72 (`{ cover: [3,3,3,1,1,1,1] }`), along
  (-1430.6,-5641.65)..(-1500,-5757.3); fences in block `40,11` round (70, -4320); gully at (115.26, -4336.77); jersey
  barrier at (439.99, -4238.1).
- GLSL reserved words that bit here: `cast`, `patch`.

## Perf

How: the look server's game page (`http://localhost:5311/?harness=1&q=high`), Playwright Chromium uncapped (no vsync),
1920x1080, one page load per variant per round, variants interleaved; at each pose the camera is put there, the
page left to go idle, the test edits' chunks made again, then the median frame interval over 240 frames; the first
pose again at the end of each load as the reference. Script: the session scratchpad's `abprof.mjs` (sets `street`,
`drain`, `gullylow`), kept in this worklog's words here since it is a one-off. M3 Pro, other sessions working (load
average 4 to 9). The concrete session's benches were waited out, not run alongside.

Drains (3 rounds, reference drift 0.02 to 0.26 ms, one 0.69):

| pose | inset slabs (default) | slabs over the walls | drainCover 0 | concrete 0 |
|---|---|---|---|---|
| eye 1.7 m along the drain | 10.99 | 10.92 | 11.40 | 11.44 |
| 1 m beside it | 10.69 | 10.77 | 11.14 | 11.22 |
| 2.4 m over it, 70 degrees down | 11.29 | 11.20 | 11.70 | 11.66 |

The two slab looks cost the same (within 0.1 ms). With the cover shader off the sheet goes to the road shader, and the
frame was 0.4 ms longer, but the off runs also drew a different set (fewer draws): read as no measurable cost, not a
saving.

Street bits (5 rounds, the first left out as a warm-up; medians of rounds 2 to 5, change against all on):

| pose | all on | gullyDepth 0 | wireMesh 0 | no test fences |
|---|---|---|---|---|
| gully 1.8 m off, 1.2 m up | 11.36 | 11.36 (0.00) | 11.28 (-0.07) | 11.48 |
| driver's eye 8 m before the gully | 11.21 | 11.37 (+0.15) | 11.32 | 11.20 |
| jersey barrier side-on from 8 m | 10.90 | 11.05 | 10.53 (-0.38) | 10.66 |
| along the barrier from 30 m | 10.52 | 10.54 | 10.47 (-0.05) | 10.39 |
| welded fence from 10 m | 10.28 | 10.50 | 10.12 (-0.16) | 10.04 (-0.24) |
| chain-link enclosure from 13 m | 11.59 | 11.95 | 11.54 (-0.05) | 11.66 (+0.06) |

- Gully depth: no measurable cost on High (the off runs were no faster).
- Wire mesh: 0.2 to 0.4 ms where a barrier fills the view side-on at 8 m (paired per round: +0.68, +0.14, +0.27,
  +0.21), 0.05 to 0.16 elsewhere. Inside the 0.5 ms a feature may take on High, but High is already over its p50 gate
  at these poses (10 to 12 ms against 7.0), where the rule says the allowance is zero: told to Kobina.
- The test fences whole (posts, rails, plinth and their wire): 0.24 ms at the welded fence's pose, of which the wire
  0.16; nothing measurable at the chain-link's (the "no test fences" column drops the fences and their wire together).
- Gully depth on Low (the phone viewport, 412x915 at 2.625, 5 rounds): at 1.8 m 5.66 against 5.39 with it off
  (+0.27), at the driver's 8 m 4.94 against 5.33 (-0.39); the reference drifted up to 0.9 ms and the frame there is
  the main thread's (its time equals the interval), so the shader's cost is under what this can resolve (about
  0.4 ms), not shown to be under Low's 0.1 ms allowance. Kobina's call whether Low keeps it (`gullyDepth` 1 on all four).
- City cable ribbons (measured earlier the same day): +0.12 ms at a street pose by a pole; the other pose was noise.

Not measured: Ultra (the same code with longer ranges) and Medium (no drawn walls, wire or cover there, but its gullies
have the depth),
the bench flight, the kerb inlets (a few boxes each, only where set), the fences' collision build time in the worker.
