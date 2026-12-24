# Stone pitching and grouted riprap from scans (10 Dec 2026)

Kobina, 10 Dec 2026: "let's search online for stone pitching (in differed shapes) and grouted rip rap surfaces and add
to our materials. they're used all over the city. They should be PBR textures and then we add parallax occlusion
mapping (POM) so that we get depth with geometry for almost free. use all the techniques and let's see how the hold up
in term of performance and how they affect the perf of the game. As usual do research and document the findings ...
and then use the finding to make the decisions."

The research and the decisions: `docs/research/stone-surfaces/` (README first). This log is what was built, how to run
it, and what was measured.

## What was built

**The stone faces** (`pipeline/accra_pipeline/stones.py`; run in `pipeline/`:
`uv run --no-project --with pillow --with scipy --with numpy python -m accra_pipeline.stones`, review sheet in the
scratchpad it prints):

- Real stones cut out of CC0 scans, sixteen to a kind, each in its own square of a 4 x 4 grid:
  - pitching: Poly Haven `rock_wall_13` (9), `rock_wall_12` (6), `grey_stone_path` (1);
  - riprap: ambientCG `PavingStones055` (12), `Rocks023` (4).
- How a stone is cut: the scan's height split into stones (watershed on the joints), each stone's mask eroded, the
  pale mortar inside a mask cut by Otsu on its lightness (only for scans flagged `pale`), stones smeared with warm
  pale mortar rejected; the face's height with its dome fitted (least squares, quadratic) and taken out, so the shader
  sets each stone's shape; the rim faded over 0.3 of the stone's radius; the square round the stone filled by a
  mirrored copy of its eroded core (a nearest-pixel fill drew bright streaks).
- Colour graded to 85% grey and 15% its own, highlights capped at 1.45 times the mean.

**In the road arrays** (`pipeline/accra_pipeline/textures.py`, layers `stones_pitch`, `stones_riprap`, asset
`stones:<kind>`): in a normal array of their own, `public/textures/roads_normal_stones.ktx2`, the set's eleven
normal layers byte for byte and the two stone layers after them. A stone texel: slope x, y; height (blue); lightness
(alpha, the root of its linear luminance). The colour, occlusion and ORM arrays are untouched.

- Why not in all three arrays (the plan): the ETC1S arrays (`roads_albedo_etc1s`, used on Low to High, and
  `roads_orm`) share one codebook per file, so two more layers re-encoded every ground layer: 27.3 dB (albedo) and
  31.0 dB (ORM) worst PSNR against the live files. The UASTC files are block by block: rebuilt with the stones, their
  eleven layers unpacked identical (99 dB, i.e. equal) in BC7, BC1 and ASTC.
- Checked: a rebuild of the eleven layers alone gives the live files byte for byte (`cmp`), so the build is
  deterministic and its inputs are the ones in the game.
- 3.67 MB against 3.17 MB: +0.5 MB to download where the stones are on; nothing where they are off.

**The shader** (`src/surface/stone.ts`, `STONE_GLSL`, one chunk):

- The stones are cells fixed to the world: a jittered grid (3 x 3 search, nine hashes) warped by two octaves of sines
  so no edge runs straight; polygonal (jitter 0.86), rounded (0.62, corners rounded over 0.22 of a stone), squared
  (rows, each its own shift, a stone one or two to a unit), flagstone (less warp).
- A stone's height: its distance into the stone from its edge (the two nearest joints, a smooth minimum so the corners
  are round), less how much smaller than its cell it was laid (up to 0.16 of a stone, squared: varied joints), through
  a rim (an ease over `round`), times its crown (0.76 to 0.94) plus a tilt across it, plus its face's own height.
- The mortar fills the joints to its level (`mortar`, 0.62 pitching, 0.36 riprap). Its grain is the caller's read of
  the arrays' `concrete_old` through the anti-tiling sampler (the road shader has it already: no extra read there).
- The depth (ST_RELIEF, ST_METHOD): the stone found once at the ray's entry; the march reads one height a step from
  that stone's face (its outline is two straight joints near there; past them, the neighbour's rim mirrored); the
  offset is limited to under half a stone (a longer ray meets stones the entry does not know: slivers of them showed);
  a secant step at the end; then the stone found again where the ray stopped, to shade it.
- The normal: the rim's slope (along the smooth minimum's own blend, so a corner shows no crease), the face's slope
  turned back from its square, the stone's tilt. Band-limited: a rim under two pixels goes flat.
- Colour: the face's lightness times 1.35, a tint per stone (most grey, some blue-grey, the odd buff or dark one), its
  own lightness; red-earth dust over it, more in the hollows; the mortar pale grey-brown, darker against the stones.
  From the references: the underpass's west face (`docs/screens/interchanges/refs/underpass/sv_21_...`, Aug 2024):
  stones sRGB 150 139 125, mortar 110 100 85, the joints' depths 86 76 61; Alajo's bank (`alajo/sv_51_...`): mean
  131 119 101. Riprap's grout greyer (cement).
- Far: by two pixels a stone (and by the `stone` fade kind, 60 to 150 m), their average with the mortar's.

**Where it draws** (all behind `Quality.stone`, compiled out when 0):

- the road shader (`src/render/roadMaterial.ts`, STONE): the railway banks' pitching (layer 12) and the bridges' walls
  set to grouted riprap (layer 16; vertex colour r: depth, g: stone size). The old procedural blocks stay as the
  `#else`;
- the landmarks (`src/render/heroMaterial.ts`, the "Stone pitching" finish, 12): the cuttings (`cut-tq`,
  `cut-achimota`, `cut-underpass`, ...), Flowerpot, the forts. Drawn in the normal step (it has the face's frame); the
  finish's weathering kept as a factor. Binds the road albedo and the stones' normal array (one copy on the GPU);
- not yet: the stone V drain (`src/render/lines.ts`, `s == 1`: one drain in the city).

**Quality** (`src/core/quality.ts`): `stone`, `stoneRelief`, `stoneReliefFar`; all presets 0 until measured. Fade
kinds `stone` and `stoneRelief` (`src/render/fade.ts`, the latter's reach from `stoneReliefFar` via `setFadeReach`).
`?stoneMethod=0..5` picks the technique for the study (main.ts; 3 otherwise).

**The test page** (`tools/stone/stone.html`, on the look server: `http://127.0.0.1:5271/tools/stone/stone.html?kind=
pitch&relief=8&method=3&pose=close`): a bank at 1 in 1.5 and an apron, nothing else. `tools/stone/shoot.mjs shots|bench`
shoots it or times it (headless, real GPU, one page at a time). `tools/stone/game.mjs shots|bench` does the same in the
game at the sites.

## Fixes found on the test page

- Mortar pale and stones dark: the reverse of Accra's (the references: pale stone tops, dark recessed joints).
- A flat band where the stones faded out at 0.03 m a pixel (a stone 10 px across): now at two pixels a stone.
- Stretched streaks on stones whose corners ran past their scanned outline: the face's coordinate now folds back
  (mirrored) per axis, not both together (a fold of both drew diagonal seams).
- Pale slivers along stones' near edges at a slant: the march ran past the two joints it knew; offset limited.
- A pale ridge down the middle of every joint once stones were laid smaller than their cells: the mirrored neighbour
  rim was taken from the shrunk distance.
- Creases across the riprap's boulders ("crumpled paper"): the rim's slope switched joints abruptly where the two
  distances were equal; and the riprap scans' own creases were at full strength.

## Measured

See `docs/research/stone-surfaces/04-measured.md`.
