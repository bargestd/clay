# Stone pitching and grouted riprap: what they are, how games give them depth, and what we will build

Kobina, 10 Dec 2026: "let's search online for stone pitching (in differed shapes) and grouted rip rap surfaces and add
to our materials. they're used all over the city. They should be PBR textures and then we add parallax occlusion
mapping (POM) so that we get depth with geometry for almost free. use all the techniques and let's see how the hold up
in term of performance and how they affect the perf of the game. As usual do research and document the findings ...
and then use the finding to make the decisions. I want to be able to read the findings myself later."

This file is the summary and the decisions. The detail, with every source, is in four files:

| File | What it holds |
|---|---|
| [00-game-inventory.md](00-game-inventory.md) | What the game already has: four stone shaders made up in code, where they are used, the parallax it already does and what that cost, how many textures each shader may still take |
| [01-what-and-where.md](01-what-and-where.md) | What stone pitching, grouted riprap, rock armour, stone-lined drains and gabions are; their sizes, joints and mortar by the specifications; where they are in Accra and what Accra does to them, from Street View shots |
| [02-texture-sources.md](02-texture-sources.md) | 45 free scans compared (CC0 and CC BY), with download links, real sizes and height maps checked; a shortlist of eight; the licences that rule some out |
| [03-depth-techniques.md](03-depth-techniques.md) | Every way of faking depth on a flat surface, oldest to newest; what shipped games use; what each costs on this Mac through WebGL2; how it lives with our anti-tiling rule; real geometry instead; a table per preset |

The marks, as in the other research: **[Source]** a document or the people who made it, **[Press]** a journalist,
**[Forum]** a forum or a developer's post, **[Photo]** seen in a picture, **[Seen]** looked at by us, **[Ours]** our
own code or measurements, **[Mine]** a judgement or an estimate, not yet measured.

## 1. The short answer

1. **Two stone surfaces matter in Accra, and they look different.**
   - **Grouted stone pitching** is the common one: flat-faced, many-sided stones of 150 to 450 mm laid by hand, one
     stone thick, in a net of pale mortar about flush with them. It reads as "crazy paving" on the underpass
     cuttings, road banks, abutment slopes and culvert ends **[Photo]**.
   - **Grouted riprap** is rougher, rounder rock with the grout poured part way up, so the stones stand 50 to 100 mm
     out of it **[Source]**. It shows at bank feet and under bridges **[Photo]**.
   - Specifications ask for joints of 13 to 25 mm; Accra's are 30 to 60 mm **[Source; Photo, estimate]**. The stone is
     grey granite and gneiss; the mortar pale grey-beige; laterite dust drifts at the foot, weeds grow in the joints,
     dark streaks run down from the top **[Photo]**. The big drains (the Odaw) are concrete, not stone **[Press]**.
   - *Corrected while building (10 Dec):* measured in the shots, Accra's mortar is not paler than its stones. On the
     underpass's west face (`sv_21`) the stones' tops average sRGB 150 139 125, the mortar 110 100 85 and the joints'
     depths 86 76 61; the mortar sits a little below the stones. Alajo's bank (`sv_51`) averages 131 119 101 over
     all. The material follows the shots **[Seen]**.
2. **The game already draws both, four times over, all made up in code** (no photo in any of them), in the road
   shader (railway banks, bridge walls), the landmark shader (the cuttings and interchange banks), and the drains
   **[Ours]**. These four become one material.
3. **No free scan is Accra as it is.** The best are Poly Haven's `rock_wall_13`, `rock_wall_12`, `grey_stone_path` and
   ambientCG's `PavingStones055` and `Rocks023`, all CC0 with 16-bit height maps **[Source]**. Each needs recolouring
   towards grey granite and grey cement **[Mine]**. Megascans are free on Fab but their licence forbids shipping the
   files as they are; ShareTextures forbids redistribution: neither is used.
4. **The whole family of depth tricks costs pixels times steps.** Offset mapping is one or two reads of a height;
   parallax occlusion mapping (POM) is 8 to 16 reads; a self-shadow is a second march; writing depth makes Apple's GPU
   shade hidden pixels it would otherwise skip **[Source]**. On this Mac one read of height costs roughly 0.03 to 0.05
   ms per million pixels **[Mine, worked back from our own 25 Oct measurement]**. A bank driven past can fill the
   screen: 3.7 million pixels at 1440p **[Ours]**.
5. **Shipped games keep POM to the top settings and close range**: CryEngine on High and Very High only, GTA V at
   "Very High" shader quality only, RDR2's Ultra about 4 to 5% of the frame rate **[Source, Press]**. The game's own
   POM was cut back on High on 25 Oct for exactly this (8 steps cost +0.48 ms) **[Ours]**.
6. **Stones must not be blended by the anti-tiling sampler the way earth is.** Blending three shifted copies of a
   stone scan makes ghost half-stones at the seams. The fix the research found: **the stones themselves are the
   cells**, laid out by a pattern fixed to the world, each stone wearing its own scanned face, with the mortar between
   them read through the anti-tiling sampler as any scan is (Glanville's "texture bombing") **[Source, Mine]**. Then
   no stone repeats and none is cut, and the parallax marches one stone at a time cheaply.
7. **POM changes no outline and no shadow on the ground.** The top edge of a bank seen from below stays straight.
   Where that shows, a few real stones beat any parallax **[Source, Mine]**.

## 2. The decisions

Each in the form of the Adam decisions: what was known, what we do, why, and what was turned down.

### D1. One stone material for the whole game, replacing the four made-up ones

- **Context.** Four shaders each invent their own stones (`roadMaterial.ts` `rrStone` and the `pitch` and `riprap`
  layers; `heroMaterial.ts` `hFin > 11.5`; `lines.ts` `s == 1`). They differ in size, colour and relief for no reason
  in the real world.
- **Decision.** One GLSL chunk (`src/surface/stone.ts`, beside the concrete library) used by all four programs.
  Where `Quality.stone` is 0 the four keep their current code, unchanged, so Low pays nothing new.
- **Why.** One look to tune, one cost to measure, one place to fix. It is how the concrete library was done the same
  day.

### D2. The stones are the cells: a layout fixed to the world, each stone wearing a scanned face

- **Context.** Kobina asked for PBR textures. The scans show stones in mortar, but tiled they repeat, and the
  anti-tiling sampler's blend (made for earth and gravel) ghosts stones (03, 3.8). The rule in CLAUDE.md is that no
  repeat is ever seen.
- **Decision.**
  - **The layout** is the warped random-point pattern the game already uses (`rrStone`), fixed to the world: each
    point is one stone, the line between two is a joint. It never repeats.
  - **The faces are scanned.** The pipeline cuts the shortlisted scans into single stones (found from their height
    maps: stones stand above mortar) and packs them into texture layers, 16 stones to a layer (a 4 by 4 grid), each
    in its own square, its normal, height and lightness filling the square. A stone on screen picks one of the 16 by
    its own random number, turned, mirrored, shifted and tinted its own way. Every stone face is a real stone; no two
    neighbours match. (Planned as 64 to a layer; at 512 px a layer that left 64 px a stone, too few for a face seen
    from 2 m, and 16 well-cut stones turned and tinted gave no visible repeats on the test page.)
  - **The mortar** is a scanned cement layer read through the anti-tiling sampler, as every tiled scan is.
  - **The shape of a stone** is the distance to its edge put through a profile: flat-topped with a rounded rim for
    pitching (mortar a few mm below), a dome standing out of a lower grout for riprap. The scan's own height rides on
    top, so rims chip and faces undulate. Each stone also tilts a little its own way: a laid face is never one plane.
  - **The shapes Kobina asked for** are settings of the same layout: **polygonal** (crazy paving, the Accra default),
    **rounded** (river stones, riprap), **squared** (rough courses, rows with a random offset per row and per stone,
    which also costs fewer neighbour checks), and **flagstone** (larger flat plates).
- **Why.** Nothing repeats and nothing is cut (03, option D), the scans still give the faces their truth, and it fits
  the anti-tiling rule's purpose. Parallax can march it cheaply (D4).
- **Rejected.**
  - *The scans tiled through the anti-tiling sampler as they are*: ghost half-stones where the cells meet, and every
    stone of the 2 m scan seen again every few metres (03, options A and B).
  - *Height-blending the three cells* (the highest wins): a jumble of stones cut by other stones; might pass for
    dumped rock, not for laid pitching (03, option C). Kept in mind for loose rock if that is ever wanted.
  - *Wang tiles built from the scans*: no blending and one read, but with two edge colours a whole cluster of stones
    repeats at random every couple of metres, and more colours need hundreds of tiles **[Mine]**.
  - *A layout baked into a texture*: one read instead of the search, but it repeats at its size (16 to 32 m), shapes
    readable from 25 m, and it is 3 to 12 MB of data that cannot be compressed **[Mine]**.

### D3. Where the textures live: in the road arrays, so the road shader gains no texture unit

- **Context.** The road shader declares 8 textures and three.js adds its lighting's; the terrain is already at 16 of
  16. The road shader draws the railway banks and bridge walls, so it must take the stones (00, 4).
- **Decision (as built, 10 Dec 2026).** Two new layers, pitching faces and riprap faces, in the road **normal**
  array only, in a file of its own (`roads_normal_stones.ktx2`: the same eleven layers, byte for byte, then the two).
  Each texel carries the face's slope (x, y), its height (blue) and its lightness (alpha: the root of its linear
  luminance). The colour comes from the lightness and a tint per stone; the roughness and occlusion from the height.
  The mortar is the arrays' own old concrete layer (`concrete_old`), already there. A preset with the stones loads
  this file in place of `roads_normal.ktx2`; a preset without them loads nothing new. The landmark program binds
  the same arrays (one copy on the GPU).
- **Why it changed from the plan (three layers in each of the three arrays).** The colour array most presets load,
  and the occlusion array, are ETC1S files, and ETC1S shares one codebook across a whole array: adding layers there
  re-encoded every ground and road layer (measured: 27 to 31 dB against the files in the game, a visible change).
  The normal array is UASTC, block by block, so its old layers come out identical (checked by unpacking both). The
  stones' colour is mostly grey, so lightness plus a tint per stone loses little, and one read a step instead of
  three makes the march cheaper.
- **Why.** Zero new texture units where they are scarce, nothing changed in the existing ground and roads, one copy
  in memory, one texture read a step.
- **Cost, measured.** +0.5 MB download (3.67 MB against 3.17 MB) where the stones are on, nothing elsewhere; the GPU
  memory for the normal array grows by the same two layers' share. The time: `04-measured.md`.
- **Rejected.** A library of its own: three more textures in the road shader, too close to its limit. A separate
  height texture: three's KTX2 loader only gives Basis files as RGBA, so a one-channel height would mean shipping
  per-platform files (03, 3.9).

### D4. Parallax: find the stone once, then march its height cheaply

- **Context.** Searching the random points at every step of a march would put 9 hashes into each step, and hashes
  cost more than texture reads on this GPU (03, 3.2; memory "Apple GPU shader costs").
- **Decision.** At the point where the view ray enters the surface, find the stone (its centre, its random number,
  its turn, its square in the layer) and the distance to its edge and how fast that distance changes across the
  surface. Over a march of a few centimetres that distance changes almost in a straight line, so each step works it
  out from the start and reads one height from the stone's face. Then:
  - the steps scale with the view: fewer looking straight at the bank, more at a grazing angle;
  - the march stops at the first step under the surface and finishes with one straight-line intersection (the
    "secant" step), which hides stair-steps without the noise FXAA cannot clean (03, 3.12);
  - derivatives are taken once before the loop; no array indexed by the loop counter; the fade is a branch, so far
    pixels pay nothing (03, 3.2 and 3.3);
  - on Ultra, a short second march toward the sun within 8 m gives the stones their own shadows on the mortar.
- **Not now.** Writing depth (Unreal's "pixel depth offset"). Whether Apple's GPU keeps skipping hidden pixels with
  ANGLE's `[[depth(less)]]` promise is not documented anywhere; it is measured in the technique study (D6) and only
  ever considered for Ultra.

### D5. What each preset gets

Every cost here is an estimate from the research until the measurement replaces it. The allowance is what one
always-on feature may take (budgets.md): Low 0.1 ms, Medium 0.25, High 0.5, Ultra 1.0, at the pose where it costs most.

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Stones | today's made-up ones, unchanged (`stone` 0) | scanned (`stone` 1) | scanned | scanned |
| Depth | none | offset mapping, one read, within 12 m | POM, 3 to 8 steps by the view, within 15 m | POM, 4 to 16 steps, within 25 m |
| Self-shadow | none | none | none | a 4 to 6 read march toward the sun within 8 m |
| Beyond the range | as today | the normal map; then the stones' tones; then the average colour (fade.ts) | offset mapping to 25 m, then as Medium | as High from 25 m |
| Estimated cost at a full screen of stones | 0 (nothing changes) | 0.2 to 0.65 ms | 0.5 to 1.2 ms | 1.9 to 4 ms |
| Estimated memory, download | 0 | +3 MB, +2.7 MB (shared by all presets that load the road arrays) | same | same |

- **Fields** (`src/core/quality.ts`), mirroring `dirtRelief`: `stone` (0 or 1), `stoneRelief` (0 none, 1 offset, 2 and
  up the most POM steps), `stoneReliefFar` (metres), `stoneShadow` (metres, 0 off). Off means the shader's code is not
  compiled in (a define), not skipped at run time.
- **High has no headroom** (it missed its gate on 8 Oct, budgets.md), so High's POM needs a saving or Kobina's word.
  The saving may come from the stones themselves: if the scanned stones cost less than today's made-up ones (one
  texture read can be cheaper than the hashes it replaces), the difference pays for the march. If not, High's range
  comes down to 10 m, then to offset mapping, and Kobina is told the numbers.
- **Ultra's** estimate is over its allowance at a full screen. Its range and steps are cut until it fits; what fits is
  reported with the numbers.

### D6. "Use all the techniques": a study, then a choice

Kobina asked to see how every technique holds up. A debug-only switch, `?qset=stoneMethod:N` (not a preset value),
draws the same stones with each technique in turn, on one build, so they can be compared at the same poses:

| N | Technique | Reads of height a pixel |
|---|---|---|
| 0 | normal map only, occlusion baked | 0 |
| 1 | offset mapping with offset limiting (Welsh) | 1 |
| 2 | steep parallax mapping (McGuire), no final step | 4 to 16 |
| 3 | POM with the secant step (Tatarchuk) | 4 to 16 |
| 4 | relief mapping: POM then a short binary search (Policarpo) | 4 to 16 + 4 |
| 5 | POM + self-shadow march toward the sun | + 4 to 6 |
| 6 | POM + depth write (with and without the `depth_less` promise) | as 3 |

Each is measured as the perf-measure skill says: interleaved rounds, 240 frames each, uncapped, against
`stone:0`, at the poses in D7, at each preset's own resolution. Each is also shot at the same poses so the look can be
weighed against the cost. The table of results goes into this folder (`04-measured.md`) and the worklog, and the
preset values in D5 are set from it.

### D7. Where to look and where to measure

- **The worst poses**: the Tetteh Quarshie cutting at the driver's eye with the bank filling the side of the view;
  inside the stone V drain looking along it; a bridge abutment set to pitching for the test, from the road under it;
  a railway bank beside a rail bridge; the Achimota cutting.
- **Where it should cost nothing**: the standard `bench`, `street` and `air` poses with no stone in view.
- **The look check** (the look-check skill): the full ring at the Tetteh Quarshie cutting and at the drain, with
  straight down from 25, 60 and 150 m and an oblique from 30 m for repeats (the CLAUDE.md rule), close up at eye level
  all round, at grazing angles along the bank (where POM breaks first), and side by side with the Street View shots
  in `docs/screens/interchanges/refs/` (underpass `sv_02`, `sv_21`; Alajo `sv_51`, `k15_3`, `sv_03`).

### D8. Not now

- **Rock armour on the coast** (boulders of 0.5 to 1.6 m) is geometry, not a texture: instanced rocks along the sea
  defences, a task of its own.
- **Gabions**: no free scan with height exists; wire over stone fill is geometry. A task of its own.
- **Real stones along a bank's top edge and waterline** (the outline POM cannot give): only if the look check shows
  the straight edge, within 15 m, instanced.
- **Weeds in the joints as plants**: the shader tints the joints (green, dust); real plants are the vegetation
  system's.

## 3. What is open, and Kobina's to decide

- **The bridges' defaults.** All 709 bridges use the precast panel wall; Accra's embankments and abutment slopes are
  mostly stone pitching (01). Changing the default for slopes to pitching changes the look of the city's bridges:
  his call.
- **Age and weathering.** The stones take the universal Age tab built for the concrete (`src/editor/ui/look/AgeTab.tsx`):
  dust at the foot, dark streaks from the top, joint growth, and the pale mortar smear of new pitching that washes off
  in a few years (01). Per bridge, per landmark, per drain, as the concrete.
- **Where else.** Culvert ends, the N6 bank at Alajo and the Caprice embankment are stone in Street View (01) and are
  not yet modelled as stone. Each is a site to change in the editors once the material exists.
- **High's budget.** See D5.

## 4. How it was found

10 Dec 2026, by four researchers working in parallel (three agents and this session). The research itself downloaded
nothing but previews and specification PDFs; the five scans named in 1.3 were downloaded afterwards to build the
stones (Poly Haven and ambientCG, CC0; credited in `ATTRIBUTION.md`; how they were cut: the session's worklog,
`docs/worklog/stone-surfaces-session.md`). The Accra evidence is thin: no Accra
document names stone pitching, Ghana's road specification is not online, and the photos are six Street View shots
saved by earlier sessions, plus news reports and two coastal studies (01, "Not found").
