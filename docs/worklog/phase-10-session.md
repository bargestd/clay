# Phase 10 session (20 Nov 2026)

Adam, Phase 10 of `docs/adam/PLAN.md` (levels and performance: level topologies, archetypes, the identity
row, `Quality` fields, profiler lines). It followed Phase 9 under the standing instruction to chain phases.
- Clay was read only and never built, run or benchmarked. The crowd bench is Adam's own page; the only thing of
  Clay's in it is the `bodyShape` chunk, imported.
- No dependency was added.
- The acceptance's before/after in Clay's own street is not done: it needs Clay's people files overridden in the
  sandbox, which PROMPT §18 says to ask about first. Everything up to it is.
- Proof at the end. The decisions are in ADR-0014 and ADR-0002's measured section.

## Built

- **The levels** (`tools/human/levels.py`; `wasm/accra-human/src/levels.rs`, `api.rs`, `bake.rs`; `src/human/levels.ts`;
  pack `levels.json` + `levels.bin`, HLVL v1): close, near, middle and far cut once from the editor mesh by quadric
  error collapse over the rest and poses, every level vertex an editor render vertex, gathered at every bake. 23,675,
  6,720, 1,560 and 430 triangles; 4, 4, 2 and 1 influences on Clay's 18 street bones below the close level; the far
  level without UVs, its own normals and colour per vertex. The worker's bake with every level, p50 2.72 ms.
- **The editor's Level picker** (Editor, Close, Near, Middle, Far) in the People window, the shots
  (`tools/human/level_shots.mjs`: `phase-10/levels.png`, `level-look.png`) and the bench (`levels_bench.mjs`).
- **Hair at the levels:** the stand-in cards without the face's strands unless the face is painted
  (`hair/grow.ts` `faceStrandsOf`, `faceCards`).
- **The base layer at the levels:** in the editor, the hem field (`baseLayer.ts` `hemField`) and the layer's shape kept
  outside the skin; on the street, made into the child and teen variants' meshes with no triangle more
  (`src/human/street.ts`: the hem laid on the level's edges by sliding the nearer end of each crossed edge onto it, the
  skin under the knit replaced by the knit, the hem's vertices doubled; the far level's knit by vertex colour).
- **The archetype variants** (`tools/human/archetypes.mjs`, `archetypes.py`; `src/human/archetypes.ts`): 1,200 seeded
  DNAs from a provisional street distribution, baked in a Node worker, `scale` and `build` fitted out, k-means per sex
  and age band into ten variants (girl, teen-girl, woman, two older women, boy, teen-boy, two men, older man).
  `pickVariants` keeps an adult's and a child's or teen's of each sex first; `variantOf` never puts a person under 18 on
  an adult's variant (it throws instead).
- **The identity row's basis** (`identity.bin`, HIDR v1): per variant, body and face components made jointly
  orthonormal in the row's order; measured for k = 0..8 on held-out members (`phase-10/identity-k.json`,
  `identity-k.png`, `identity-faces.png`).
- **Quality fields** (`src/human/quality.ts`): `humanVariants` 6, 10, 8, 8 and `identityRowK` 0, 4, 4, 4; `rowDefines`;
  `CLAY_PEOPLE` (Clay's caps, radii and level bands, as read).
- **Profiler lines** (`src/human/stats.ts`): `CrowdStats` and `crowdLines`, five lines in lifeprof's style.
- **The crowd bench** (`apps/sandbox/crowd-bench.html`, `crowd-bench.ts`; `tools/human/crowd_bench.mjs`): Adam's
  crowd drawn as Clay's people program draws, at every preset's cap and the densest pose, k = 0, 4, 8 and unskinned
  interleaved, at 1280 × 720 and 160 × 90; it fails if a variant's level is over budget. `?show=<variant>` puts one
  person of a variant at each level side by side.
- The licence gate knows the first-party files (`Adam`, `clay-hair`) and the derived ones; `ATTRIBUTION.md`.

## The acceptance

- `phase-10/levels.png`, `level-look.png`: the editor and the four levels of a man of 30, a woman of 55 and a girl of
  8, the body and the face; the girl in the base layer at every level.
- `phase-10/identity-k.png`, `identity-faces.png`: what k buys, and the held-out faces' error at k = 0, 4, 8.
- `phase-10/crowd.png` and `docs/perf/2026-11-20-crowd.json`: the crowd at each preset (60, 150, 320 and 500 people;
  12, 19, 24 and 23 draws; 60k to 626k triangles). The identity row at k = 4 adds at most +0.07 ms of GPU time a frame
  over three runs, under the bench's own spread; k = 8 up to +0.16 ms.
- **Not done: the sandbox before/after in Clay's street at every preset and `npm run gate`.** Clay's sandbox draws
  Clay's own people; putting these in its place means overriding `src/npc/materials.ts` and the people pack in the
  sandbox, a new override of Clay files (PROMPT §18: ask first). And running it runs Clay's game code, which I say
  before doing.

## Decisions

- k = 4 (ADR-0002): k = 8 buys under a fifth of a pixel at the near level's far edge for twice the bytes and fetches.
- As many variants as Clay draws a level today, so the draw count does not rise.
- The base layer made into the minors' meshes rather than drawn as a layer: Clay's people program has no cut by a
  field, and a second draw would raise the draw count. Laid on the level's own edges, it costs no triangle.
- The population is provisional, a pack input: when a measured one comes, one tool reruns.

## Mistakes and fixes on the way

- **Brows and lashes as flakes at the near level**: Clay's stand-in cards carried the face's strands. Filtered.
- **The base layer's holes and saw-toothed hem at the coarse levels** (the editor): fixed in three steps, the outer
  corners set on the skin, the shape kept outside it, the hem field.
- **Flattened heads in the archetype data**: int16 at 0.05 mm clamped heights above 1.638 m. Now 0.1 mm.
- **k = 4's crown error rose for one member** with separate body and face bases: made jointly orthonormal (RMS 4.08 →
  2.56 mm).
- **The first crowd put nobody at near or middle** (people spread evenly over the area): now the densest pose.
- **The minors' meshes went over the budgets** with the layer laid over the skin (near 7,261, middle 1,710), and still
  with the triangles cut at the hem (7,120, 1,720): now the hem is laid on the level's edges (6,720 and 1,560, as an
  adult's).
- **The knit showed a teen's chest at the near level**: it took the shape kept outside the skin, needed only where skin
  is drawn under it. On the street none is, so it takes the editor's.
- **A girl could be drawn on the woman's variant** when a preset dropped the girls' (no base layer): `variantOf` keeps
  each kind to its own now, and every preset keeps a child's or teen's of each sex.
- **The texture bytes counted the near level's basis at medium**, which has no near level: now only the levels a preset
  draws.
- An accidental `cd` into Clay for a read-only search, left at once.
- The disk is nearly full (about 300 MB free): nothing of the user's was cleared.

## Open

- The before/after in Clay's street and `npm run gate` (above).
- The middle and far levels are more triangles than today's built bodies (1,560 against 1.23–1.36k; 430 against
  244–285), within §11.1's budgets and the Sketchfab bodies' range: the before/after settles whether there is room;
  else `levels.py` cuts them lower.
- What street people wear before the Wardrobe.
- The far level's colours have no brows or lips; the middle's hem has a small notch where it runs along a long edge.
- Carried: the body hair's draw cost and the cards' street path; an underarm region; scars, vitiligo, milk teeth; the
  seal's residuals and GPU normals; a baby's cheek fold; a spine goal in the Pose mode; body hair posed with the body;
  the 16 faces' migration.

## Clay untouched

Nothing of this phase was written to Clay; its people program, quality presets, `bodyShape` and recon numbers were
read.
- **Clay's HEAD:** `e31b3adc0a3fba4cfa05a500ad883d6803b080c0`, unchanged.
- **`node tools/clay-state.mjs --against=docs/adam/clay-start-state.txt`:** differs only by the untracked files
  recorded at Phase 4 and 5 (Clay's CompactTabbedView work and its worklog). The diff's SHA-256 (`9e54c758…`) and the
  untracked contents' (`b76ef5fb…`) are clay-pin.json's.
- **`npm run check-clay`:** ok; no change in Clay since 06:13:41; no overrides; the typecheck clean.
