# ADR-0014: The street: levels, archetype variants, the identity row, Quality fields and the profiler's lines

Status: accepted (Phase 10, under the "make the best choices" approval and the standing instruction to chain phases),
with one part open: the before/after in Clay's own street (PLAN row 10's acceptance) needs an override of Clay's
people files, which PROMPT §18 says to ask about first. 20 Nov 2026. Reversible: the levels are a pack file
(`levels.json` + `levels.bin`, made by `tools/human/levels.py`), the variants and the basis are pack files
(`archetypes.json`, `identity.bin`, made by `tools/human/archetypes.mjs`), and the runtime side is TypeScript in
`src/human/` (`levels.ts`, `street.ts`, `archetypes.ts`, `quality.ts`, `stats.ts`). No DNA field changes. Clay is read,
never written.

## Context

- PROMPT §11.1: five levels, precomputed, "No runtime decimation":

  | Level | Triangles | Rig |
  |---|---|---|
  | Editor | 35–50k | ≤ 8 influences |
  | Close | 15–25k | ≤ 4 influences |
  | Near | ≤ 7k | Clay's 18 bones |
  | Middle | ≤ 1.6k | 18 bones |
  | Far | ≤ 450 | one bone, colour per vertex |

  One DNA baked to every level in ≤ 50 ms median. Profiler lines in Clay's existing profilers: people by level, the
  bake queue, triangles by level, the skinning's share, texture bytes.
- PROMPT §11.2: archetype variants per sex and age band replace today's 8 built and 2 Sketchfab bodies, one draw each
  a level; the identity row (ADR-0002) varies them per person, k chosen by measurement.
- PROMPT §11: "An Adam feature may not raise the people's draw count, triangle count or per-vertex texel fetches
  at a preset without the gate's numbers showing room for it." Each feature has a `Quality` field; off means zero.
- PROMPT §2: a person under 18 always wears the base layer, "in the editor and at runtime".
- Clay's street (read, 20 Nov 2026): people caps and radii 60/140 m, 150/200, 320/280, 500/340 (low to ultra); the
  level bands its `lifeDetail` gives a person (low: middle within 12 m; medium: middle within 30; high: near within 13,
  middle within 30; ultra: near within 20, middle within 70); today's draws a level: `peopleBuilt` + 2 × `peopleOwn` =
  6, 10, 8, 8. Its people program skins on the GPU from a clip texture (3 texels a bone and frame), applies `bodyShape`
  (`build`) before skinning and `scale` after.

## Decision

### Levels: cut once from the editor mesh, gathered at every bake

- `tools/human/levels.py` cuts the close, near, middle and far levels from the editor's render mesh by quadric error
  collapse, the error summed over the rest and a set of poses (so the knees and elbows keep the vertices they bend
  on). Every level vertex is an editor render vertex, so any per-vertex attribute (UVs, the face regions, the base
  layer's field, skin weights) carries over by index, and a level's bake is a gather of the editor's bake. The levels
  nest (middle ⊂ near). The pack's `levels.json` + `levels.bin` (HLVL v1) hold each level's vertices (as render
  vertices), triangles by group (the body, then each face part), UVs (none at the far level) and skin (4 street bones
  and weights a vertex; the fingers folded into the hands below the close level).
- As measured (`phase-10/levels-bench.json`, `level-shots.json`, against the editor bake over 400 DNAs):

  | Level | Vertices | Triangles (one lash set) | Influences | Error mean / p95 / max (mm) |
  |---|---|---|---|---|
  | close | 14,477 | 23,675 | 4 | 0.03 / 0.21 / 0.89 |
  | near | 4,365 | 6,720 | 4 (18 bones) | 0.61 / 1.97 / 5.18 (6.75 posed) |
  | middle | 1,057 | 1,560 | 2 (18 bones) | 2.49 / 7.56 / 21.37 |
  | far | 217 | 430 | 1 (18 bones) | 6.66 / 17.72 / 30.23 |

- The far level has no UVs and its own normals (from its own triangles); its colour is per vertex from the person's
  tones (`levels.ts` `farColours`: the skin, the face's tone, the scalp's hair).
- **The render order** (8 Dec 2026, Kobina: "Yes, reorder it"): `tools/human/render_order.mjs`, run after
  `levels.py`, writes into `base.bin` (HBAS flag 1) the order the render vertices are numbered in: the far level's
  first, then the middle's, the near's, the close's and the editor's own, the body's among themselves and the face's
  parts' among themselves. The wasm (`bake.rs` `Topology::new`) and the page (`contract.ts` `renderTopology`) lay it on
  the numbering by first use, so every level is one run of the body's vertices (0 to 217, 1,016, 3,750, 11,067) and
  one of the parts' (from 14,517: 0, 41, 615, 3,410), and a pose can send the GPU only those (`figure.ts` `sendBody`,
  `levelRuns`: off by default, because on ANGLE Metal a part of a buffer the GPU is still drawing from is sent by a new
  buffer and a GPU copy of the rest, and the street bench's p99 was worse with it in six runs of six; worklog §8). The
  tool proves the order changes nothing but the numbers (the default DNA baked both ways, every position, normal,
  tangent, UV, skin weight, triangle and level vertex the same bits at its new number); `--check` says whether
  `base.bin`'s order is still the pack's. Nothing in the pack is kept per render vertex, so nothing else changed;
  `import_makehuman.py`, `face.py` or `levels.py` run again means `render_order.mjs` again (without it, the numbering
  by first use, and with the runs on each pose sends the whole arrays). The order is also what lets the body worker pose
  only a level's vertices, and what a compact buffer per level would be built on.
- The bake: the worker's whole bake with every level gathered, p50 **2.72 ms** (p95 8.44, max 33.7) on an Apple M3
  Pro; the gather alone 0.154 ms. Budget 50 ms.

### Hair at the levels

- Clay's `HairSystem` stand-in cards include the face's strands; at the near level that drew the brows and lashes as
  flakes. `src/human/hair/grow.ts` hands `standIn` only the face strands asked for (`faceCards`, on when the face is
  painted: `lod.ts` `hairOrderAt`).

### The base layer at the levels (PROMPT §2)

- In the editor (`stage.ts` `levelGeometry`): the layer's triangles are the level's, cut by the material at the hem
  field (`baseLayer.ts` `hemField`: each vertex's signed distance to the editor mesh's own iso line), so a coarse
  level's long triangles cut the hem where the editor's does instead of in saw teeth; the layer's shape kept outside
  the skin (`BaseLayerShape.apply`'s `outside`) where the level's skin is still drawn beneath it.
- On the street (`src/human/street.ts`): Clay's people program has no cut by a field and draws a variant's level in
  one draw, so the layer is made into the child and teen variants' meshes, **with not one triangle more**:
  - of each level edge the hem crosses, the nearer end slides along the edge onto the crossing, so every triangle is
    wholly the layer's or the skin's and the hem runs on the level's own edges, within half an edge of the editor's;
  - the layer's triangles are the skin's that were under it (no skin is left there), their inner vertices on the
    editor's knit shape (it may bridge the skin's bumps: nothing is under it), the knit's colour; the hem's vertices
    are doubled (knit and skin), skinned and moved by the identity row alike, so the hem is closed;
  - at the far level the knit is the colour of the vertices the hem field covers (`farLayer`).

  A child's or teen's mesh costs what an adult's does (near 6,720, middle 1,560, far 430 triangles; a few hundred
  vertices more at the hem). `tools/human/crowd_bench.mjs` fails if any variant's level is over its budget.
- A person under 18 is only ever drawn on a child's or teen's variant (`archetypes.ts` `variantOf` throws rather than
  fall back to an adult's), and every preset keeps one of each sex (`pickVariants`).

### Archetype variants

- A provisional population: 1,200 seeded DNAs from `PROVISIONAL` in `tools/human/archetypes.mjs` (half male; ages 5–12
  12%, 13–17 10%, 18–29 28%, 30–44 25%, 45–64 18%, 65–85 7%; height, weight, muscle and fat about 0.5 ± 0.15; one to
  three of the pack's face presets, a region drag in 35%). It stands for an Accra street until a measured one exists:
  it is a pack input, and changing it reruns one tool.
- Each person baked to the street rest (positions int16 at 0.1 mm), their `scale` and Clay's `build` (piecewise linear
  in d, quantised to 0.01 in [−0.2, 0.3], as Clay's people program reads it) fitted out, then k-means per sex and age
  band (child 5–12, teen 13–17, adult 18–44, older 45+), the extra variants given where they cut the error most.
  Each variant's DNA is its members' mean. Ten variants, as many as Clay draws a level at its most (medium):

  | Variant | Members | Share | Scale sd | Build sd |
  |---|---|---|---|---|
  | girl | 66 | 5.5% | 0.114 | 0.030 |
  | teen-girl | 67 | 5.6% | 0.048 | 0.025 |
  | woman | 350 | 29.2% | 0.045 | 0.023 |
  | older-woman-1 | 37 | 3.1% | 0.044 | 0.028 |
  | older-woman-2 | 104 | 8.7% | 0.051 | 0.026 |
  | boy | 67 | 5.6% | 0.128 | 0.026 |
  | teen-boy | 56 | 4.7% | 0.055 | 0.031 |
  | man-1 | 176 | 14.7% | 0.029 | 0.016 |
  | man-2 | 121 | 10.1% | 0.031 | 0.023 |
  | older-man | 156 | 13.0% | 0.048 | 0.027 |

- A preset that draws fewer keeps first the largest adult's and the largest child's or teen's of each sex, then the
  rest by share; a dropped variant's people go to the nearest kept one of their kind (`variantOf`).

### The identity row (ADR-0002): k = 4 at the near level, the body's 2 at the middle, none at the far

- The basis per variant: the members' residuals (after the variant, `scale` and `build`) split by the head bone's
  weight into body and face, an uncentred PCA of each, then made jointly orthonormal by QR in the order
  `body1, body2, face1, face2, body3, body4, face3, face4`, so every prefix of the row is a least-squares fit and
  k = 2 is the body's two. `identity.bin` (HIDR v1): each variant's 8 components at the near and middle levels'
  vertices, half floats; 2.6 MB for ten variants.
- Measured on held-out members (20% of each variant's; `phase-10/identity-k.json`, `identity-k.png`,
  `identity-faces.png`), near level, p95 (mm):

  | k | Body | Head |
  |---|---|---|
  | 0 (variant + scale + build) | 13.56 | 10.46 |
  | 4 (2 + 2) | 7.78 | 4.23 |
  | 8 (4 + 4) | 5.31 | 3.20 |

  The variant alone, without the fitted `scale` and `build`, is 110 / 158 mm.
- In pixels: at the near level's far edge (13 m at high, 62° vertical field of view, 1080 lines) 1 mm is 0.069 px. At
  k = 4 the p95 is 0.54 px on the body and 0.29 px on the head; k = 8 would buy 0.17 and 0.07 px more. The cost (the
  crowd bench below) is under its noise at every preset for both. k = 4 it is: half the basis bytes and texel fetches
  of k = 8 for a difference under a fifth of a pixel. The middle level applies the body's two (its people are 13–70 m
  out: the face does not read); the far level none.

### Quality fields (`src/human/quality.ts`)

- `humanVariants`: 6, 10, 8, 8 (low to ultra), today's draws a level, so the draw count does not rise. 0 = none:
  Clay's own people, nothing of Adam's loaded.
- `identityRowK`: 0, 4, 4, 4. 0 compiles no chunk, makes no texture and fetches nothing (`rowDefines`); low has no near
  level, and low is where a fetch costs most.
- `CLAY_PEOPLE` keeps Clay's people caps, radii and level bands as read, for the bench.

### Profiler lines (`src/human/stats.ts`)

- `crowdLines(stats)` prints five lines in lifeprof's style: people by level, the bake queue (queued, done, the worker's
  p50, the variants' load), triangles by level and draws, the skinning's share of the people's GPU time, texture
  bytes (the basis at the preset's k over the levels it draws, the rows, the clip). The runtime fills a `CrowdStats`;
  wiring it into Clay's lifeprof is Clay's file, so it waits for the integration (Phase 12). The crowd bench prints
  them meanwhile.

### The crowd bench (`apps/sandbox/crowd-bench.html`, `tools/human/crowd_bench.mjs`)

- Adam's own crowd, drawn as Clay's people program draws (read for the model, not run): the preset's variants
  baked to the levels, one instanced draw a variant a level, skinned on the GPU from a clip texture (near 4 bones × 2
  frames, middle 2 × 2, far 1 × 1), Clay's `bodyShape` chunk (imported, the only thing of Clay's in it), `scale`, the
  identity row. Clay's people cap and radius at each preset, at the densest pose (half within the middle level's
  reach). GPU time by timer queries, k = 0, 4, 8 and unskinned interleaved over 3 rounds of 180 frames, at 1280 × 720
  and at 160 × 90 (where the vertex stage is most of the frame). Out: `docs/perf/2026-11-20-crowd.json`,
  `phase-10/crowd.png`.

- As measured (Apple M3 Pro through ANGLE Metal; the final run in `2026-11-20-crowd.json`; "added" is the range over
  three full runs that day and both views):

  | Preset | People (near · middle · far) | Variants, draws | Triangles drawn | People's GPU ms at k = 0 (1280 × 720 / 160 × 90) | k = 4 added (ms) | k = 8 added (ms) | Basis bytes at the preset's k |
  |---|---|---|---|---|---|---|---|
  | low | 60 (0 · 30 · 30) | 6, 12 | 60k | 0.44 / 0.20 | −0.04 to +0.02 | −0.06 to +0.06 | 0 (k = 0) |
  | medium | 150 (0 · 77 · 73) | 10, 19 | 151k | 0.62 / 0.33 | −0.03 to +0.04 | −0.03 to +0.06 | 0.17 MB (the middle's 2) |
  | high | 320 (33 · 129 · 158) | 8, 24 | 491k | 1.10 / 0.63 | −0.38 to +0.07 | −0.37 to +0.08 | 1.27 MB (2.39 at k = 8) |
  | ultra | 500 (22 · 241 · 237) | 8, 23 | 626k | 0.73 / 0.57 | −0.06 to +0.07 | −0.04 to +0.16 | 1.27 MB (2.39 at k = 8) |

  - The row costs less than the bench can resolve: the spread of k = 0 alone over its rounds is 0.02–0.44 ms, and
    k = 4's largest added cost, +0.07 ms, is inside the gate's absolute rule (+0.2 ms). k = 8's largest, +0.16 ms at
    ultra and 160 × 90 (vertex-bound), is the only figure that looks like a cost.
  - The skinning's share (the profiler's line) is as noisy: 1–39% over the runs, median about 10%.
  - The bake queue: the preset's variants baked with their levels at load, 24–43 ms in all, a variant's p50 3.1–4.5 ms
    in the worker.
  - Every variant's level is within its budget, the child's and teen's with the base layer included (the bench
    checks).
- Against today's people (00-recon §2.1, `people.json`): a near person is 6,720 triangles against a built body's
  7.04–7.62k, fewer; a middle one 1,560 against 1.23–1.36k (built) and 0.97–1.62k (Sketchfab), and a far one 430
  against 244–285 and 228–450, more than a built body, within §11.1's budgets and the Sketchfab bodies' range. Whether
  that has room at each preset is what the before/after in Clay's street settles (below); if not, `levels.py` cuts the
  middle and far lower (its targets are parameters: one rerun, then `archetypes.mjs`).

## Consequences

- The street's people are ten meshes a level, not 1,200 bakes; a person's look on the street is the variant, the row,
  `scale`, `build`, the face row and the hair. Unique bakes are for the close level only.
- The population is provisional. When the face library and a measured distribution come, `archetypes.mjs` reruns and
  the pack's two files change; no code does.
- Open:
  - **the before/after in Clay's street** (PLAN row 10's acceptance: the sandbox at every preset and `npm run gate`):
    it needs Clay's people program and assets overridden in the sandbox (`src/npc/materials.ts`, the people pack), a
    new override of Clay files, so it waits for Kobina's yes (PROMPT §18);
  - the middle and far levels' triangles against today's built bodies (above), settled by the same before/after;
  - what street people wear before the Wardrobe (the adults' variants are drawn as the editor's body);
  - the far level's colours have no brows or lips;
  - the middle level's hem shows a notch of a centimetre or two where it runs along a long edge (under a pixel at the
    middle level's distances);
  - the hair's cards at the levels are measured with the hair's own bench (Phase 8), not yet in the crowd.
