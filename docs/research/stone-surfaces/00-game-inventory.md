# Stone surfaces research 00: what the game already has

10 Dec 2026. Read from the code; nothing was changed. The question: where does the game already draw stones set in
mortar or rock on a slope, how, at what cost, and what can a new stone material build on?

## 0. The short version

1. **The game draws stones in mortar four times over, in four shaders, all made up in the shader (procedural), none
   from a photo scan.** Each one works out a grid of random points round the pixel (a "Voronoi" pattern: the nearest
   point is the stone, the line where two are equally near is the mortar) and colours them with a few typed-in greys
   and browns. They differ in stone size, colour and relief. This is the "isolated versions of the same thing" Kobina
   does not want.
2. **The places they are used today:**
   - 9 landmark models with the "Stone pitching" finish (`pitch` in the model editor): the cuttings `cut-achimota`,
     `cut-tq` (Tetteh Quarshie), `cut-underpass`, their low models, the `flowerpot` interchange, `james-fort`,
     `jw-okaiman`. These are the big interchange banks the earthworks stage builds (`pipeline/accra_pipeline/
     earthworks.py`: "stone pitching where a metre high or more").
   - Railway banks beside the rail bridges' abutments (road layer `pitch`, 12; `pipeline/accra_pipeline/
     railbridges.py`).
   - Bridge retaining walls set to "Wall: grouted riprap" or slopes set to "Slope: stone pitching" in the editor
     (road layer `riprap`, 16; `src/bridges/types.ts`). None of the 709 bridges in `world.json` uses either today:
     every wall is the default precast panel. So these exist as choices but are not yet on the map.
   - Stone-lined V drains (`src/gen/drains.ts`, surface `DS.stone`): 1 of the 32 drawn drains (30 are storm drains in
     concrete panels, 1 is covered).
   - Related: "Crushed rock" (`gravel` finish, loose stones on a bank, no mortar) on landmark banks, Alajo's.
3. **Parallax already exists twice**, and was measured:
   - `Quality.dirtRelief` (road shader, earth and gravel layers): High 2 = offset mapping (two reads of the height, no
     hiding), Ultra 12 = parallax occlusion with up to 12 steps, fewer when looking down; gone by `dirtReliefFar` (25 m
     High, 40 m Ultra). It marches in the coordinates of the strongest anti-tiling cell and uses that offset for every
     read. Height rides in the normal map's blue: no extra texture.
   - The grouted riprap layer takes one parallax step (offset mapping) on High and Ultra.
   - Measured 25 Oct 2026 (`docs/worklog/poles-session.md`, "Cost"): **8-step parallax occlusion on High cost +0.48 ms
     at a pose where dirt fills the screen**, so High was cut back to offset mapping (within noise, +0.02 to +0.07 ms).
     **Ultra's 12 steps: +0.32 ms looking down at dirt, +0.20 at eye level**, +0.04 from 20 m up.
4. **Texture units are the tight resource.** WebGL2 gives a fragment shader 16. The road shader declares 8 of its own
   (and three.js adds its lighting's), the terrain uses all 16. The landmark material declares 5, the drains' none, the
   new concrete material 4. A stone library that needs three more textures fits the landmark, drain and concrete
   programs; in the road shader it must ride in arrays it already has, or its stone faces must move to another program.
5. **The concrete library** built the same day (`src/surface`, `public/textures/conc_*.ktx2`) is three texture arrays
   (colour, normal + height, roughness/occlusion/mask) of 512 px layers, loaded once, with height already in the normal's
   blue: the shape a stone library needs. It is drawn on bridges on High and Ultra (`Quality.concrete`).

## 1. The four stone shaders, side by side

| Where | Code | Stones | Colour | Relief | Fades to |
|---|---|---|---|---|---|
| Landmark banks (finish `pitch`, 12) | `src/render/heroMaterial.ts`, `hFin > 11.5` | Voronoi cells 0.42 m, 3 x 3 search | one grey scaled per stone, mortar paler | none beyond a brightness change (`hK`) | its mean, by the pixel's size (`hNear`) |
| Railway banks (road layer `pitch`) | `src/render/roadMaterial.ts`, `if (pitch)` | Voronoi 0.3 m, 3 x 3 search, on the old concrete scan | dark brown-grey stones, grey mortar, dust | each stone domed a little in the normal | an average colour by the pixel's size |
| Bridge walls (road layer `riprap`) | `roadMaterial.ts`, `if (riprap)` + `RIPRAP_GLSL` (`rrStone`) | stones of a set size (0.45 m default) and depth (0.08 m) from the vertex colour | granite greys, an odd rust-brown and dark stone, speckle | a pillow normal per stone and one offset-mapping step (`DIRT_RELIEF`) | an average by the pixel's size |
| V drains (`DS.stone`) | `src/render/lines.ts`, `s == 1` | Voronoi 0.26 m | white, pink, grey, buff stones, dark mortar | a small height for the drain's bump | an average by the pixel's size |

What they share: no scanned colour, no scanned normal, stones that are all convex blobs of the same character, and a
look that reads as "pattern" from a few metres. Kobina on 12 Nov 2026, of the first riprap: "the stone pitching
retaining wall material is shit, it should be a grouted riprap with depth and a normal map".

## 2. The rules a new stone material must keep

- **No visible tiling** (CLAUDE.md, 5 Dec 2026): a tiled texture is only ever read through the anti-tiling sampler
  (`src/render/antiTile.ts`: three reads in hexagonal cells fixed to the world, blended by contrast), and its detail
  fades by `src/render/fade.ts`. A stone texture is the worst case for tiling: every stone is a recognisable shape.
  Checked straight down from 25, 60 and 150 m and at a 30 m oblique.
- **One of each**: one stone library, one piece of shader code, used by every program that draws stones.
- **A `Quality` field for every feature**, off costing nothing.
- **Look check in the game** from every side before calling it done.
- **The frame**: High on this machine is about 4.2 ms plus 3.4 ms for each million pixels shaded (frame bisect,
  4 Dec 2026). At 1080p that leaves little: 8.3 ms is the whole frame at 120 fps.

## 3. What each program has room for

| Program | Its own samplers | What a stone library would add | Fits? |
|---|---|---|---|
| Road (`roadMaterial.ts`) | 8 (`uAlbedo`, `uNormal`, `uOrm`, `uGrAlb`, `uGrNrm`, `uGrainTex`, `uLook`, `uWearNoise`) plus three.js's lights and shadows | 3 arrays | To be counted on the linked program. The road arrays themselves can carry stone layers instead (they are already a library: asphalt, concrete, pavers, laterite, gravel, ballast) |
| Landmarks (`heroMaterial.ts`) | 5 (`uKitA`, `uKitN`, `uLogos`, `uMurals`, `uNoise`) | 3 | Likely |
| Drains (`lines.ts`) | 0 | 3 | Yes |
| Concrete (`src/surface/material.ts`) | 4 (`uCA`, `uCN`, `uCO`, `uWearNoise`) | 0 if the stones join the same arrays | Yes |

## 4. What the earlier parallax work teaches

- Marching the height in the strongest anti-tiling cell's coordinates and using the result for all three reads works,
  and costs one fetch a step, not three. The hex cells are much bigger than a pebble, so the seam where cells meet is
  where it can go wrong.
- Reading the height a mip coarser than the colour gave the relief's shape without its grain, and half the bandwidth.
- Fewer steps looking straight down (a third) and at the end of the range kept Ultra's cost down.
- On High, 8 steps did not fit at +0.48 ms; offset mapping did. The same is likely for stones on High unless the
  surfaces cover few pixels. Drain banks and cuttings fill the screen when driven past, so the worst pose is the
  driver's eye beside a cutting (Tetteh Quarshie, Achimota) and the walker's eye in a drain.
