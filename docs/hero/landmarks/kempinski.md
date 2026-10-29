# Kempinski Hotel Gold Coast City and The Galleria

The hotel was designed by Page with Looney & Associates and MESA and opened on 1 Nov 2015. It stands on Gamel Abdul
Nasser Avenue in Ridge. The Galleria is the shopping block across the hotel's south road. Both are in one model:
`blender/landmarks/kempinski.py`, site `kempinski` (anchor local (2480, -6160), lat 5.554296, lon -0.197617). The model
replaces the specs in `src/hero/areas/ministries.ts`: `w601291993` (the room wings), `w601291983` (the wing) and
`w601291991` (the Galleria).

## What is where

- **The room wings** (OSM way 601291993, an L about 124 x 98 m): the west wing runs along the avenue and the north wing
  runs along the Ridge Church School. Each wing is about 22 m deep, and they meet at 102 degrees, not at a right angle.
- **OSM way 601291983**: not one wing, but three parts of the hotel:
  - the porte-cochere, the strip at its south-west;
  - the south-east block, a stone box with a glazed restaurant storey on top;
  - the east block, with the conference entrance and its canopy.
- **The courtyard**, between the wings and those blocks:
  - the garden, at ground level;
  - the lobby, under a green roof south of the garden;
  - the pool deck, east of the garden, at the first room floor (the pool is OSM way 909666780).
- **OSM way 601291991** (98 x 50 m, 4,934 m2): **The Galleria**, a shopping mall. Its sign, "The Galleria", is on the
  box at its north-west corner, and its gallery ("Gallery 1957") is inside. It is not a conference block.

## References

All are looked at only. The pictures and notes are in the scratchpad's `ref_iconic2/kempinski/` (`notes.md`).

- **Commons, by daSupremo, 22 Aug 2023, CC BY-SA 4.0:**
  - "Kempinski Hotel in Accra.jpg": the cream stone tiles, the thin white roof slab, a timber louvre and the curtain
    glass;
  - "Kempinski Hotel in Accra 2.jpg": the Galleria's sign tower seen from the north-west gate;
  - "Kempinsky Hotel in Accra 4.jpg": the gatehouse and the flags.
- **Street View on Gamel Abdul Nasser Avenue**, Google, Aug 2024: five viewpoints along the west face and at both ends.
- **Visitors' photospheres**:
  - on the forecourt and the south road, Oct 2019: the porte-cochere, the fountain and the Galleria's north-west corner;
  - on the south road, Oct 2016: the Galleria's north face and the porte-cochere;
  - at the east entrance, Jun 2018: the canopy, the flagpoles and the north wing's east end.
- **The hotel's own photographs**, as listed on booking sites:
  - the south-east corner at dusk, and at night from the road;
  - the forecourt at night from the south;
  - the courtyard;
  - the pool deck.
- **The satellite**: Esri, and Google 2026. Google's view is oblique from the south-south-east, so the wings' roofs
  stand about 12 m north-west of their feet. Positions come from OSM, and the shapes from the imagery.

## Sizes, and how they were read

- **The plan** is OSM's. It matches Google's imagery once the imagery's lean is taken out, and the pool lands within
  1 m. Two things come from the imagery instead:
  - the east canopy, 9.5 x 28 m beyond OSM's east face;
  - the porte-cochere's place.
- **Heights** come from the Street View on the avenue. I fitted the camera's focal length so that the west face's roof
  line comes out level across the picture. At f = 400 px, Google's `fov` parameter turns out to act on the 800 px
  height. With that fit:
  - the roof is 28.6 to 29.8 m over the road, measured in four columns of the picture;
  - the bays' foot is at 10.5 m.

  So the model has six room floors of 3.15 m over a 9.6 m podium storey, with the roof slab's top at 29.1 m. The model
  laid back over that Street View matches the bays, the logo's stone bay and the roof line.
- **The pool deck** is at the first room floor; the gym opens onto it.
- **The porte-cochere** is 5.9 m to its top, and the lobby's parapet is 10.3 m. Both were scaled from the hotel's
  forecourt photograph against the deck.
- **The south-east block** is stone to 10 m, with the glazed restaurant storey from 10 to 16.2 m and the roof slab to
  16.8 m.
- **The Galleria** was measured against a pedestrian beside its north-west corner: its bands are at 4.2 and 8.2 m, its
  main roof at 12.6 m and its sign box at 18 m. Its lean in the satellite agrees with that height.

## What the model has

**The room wings**

- **The outer faces** (the avenue side, and the north face) are bays on a 9.6 m module:
  - glass curtain bays standing 0.35 m out, with mullions every 1.2 m and a transom at every floor;
  - recessed balcony bays, each two rooms wide, with brown timber louvre panels at the bay's ends and middle, white slab
    edges and glass balustrades;
  - near the south end, the stone bay that carries the logo (the logo is left out);
  - stone bookends with punched windows.
  - The west face's order, from the south, follows Street View: glass, stone, then balcony and glass bays in turn, a
    stone pier, a wide glass bay and the bookend.
- **The podium storey** is cream stone with tall windows.
- **The courtyard faces** have rooms behind stone slab edges that stand 0.9 m out, with glass balustrades and two
  sliding timber shutters per room, each slid to one side or drawn in. There are three glass curtains:
  - over the forecourt, at the west wing's south end;
  - at the north wing's east end;
  - and the courtyard's ground storey is a colonnade of stone columns with timber slat bands over the openings.
- **The ends**: the west wing's south end is stone with three columns of slot windows. The north wing's east end is
  stone with two columns of punched windows.
- **The roof**: a thin white slab overhanging 1.2 m, with five plant rooms.

**The courtyard**

- **The garden** has lawns, a walk along the lobby, and a paved court under the trees.
- **The lobby's green roof** is a lawn with a row of planters. It rises in three terraces to a walk at the deck level,
  with a glass balustrade over the garden.
- **The pool deck** has:
  - the pool, with its coping;
  - two rows of loungers;
  - five umbrellas;
  - the timber pergola over the pool bar;
  - planters along the north wing;
  - a colonnade under its edge and a glass balustrade on it.

**The entrances**

- **The porte-cochere**: a flat slab of 38.5 x 12.3 m with a cream fascia and a dark soffit, on eight square stone
  columns. Behind it is the lobby's glass between stone piers, with timber slats over the doors.
- **The forecourt** is grey setts, draped on the terrain. On it is the round fountain, 9.2 m across, with a granite rim
  and a lawn ring.
- **The south-east block**:
  - tall windows at the west end of its south face, and slot windows high up beyond them;
  - on the east face, three slot windows and a tall window;
  - the restaurant's glazing in two tiers on the west, south and north faces and the south half of the east face;
  - a roof slab overhanging 2 m;
  - a terrace with a glass balustrade along the south and east faces, and steps at the corner.
- **The east block**: its glass doors are under a 9.5 x 28 m canopy on six stone columns. It has a roof terrace with
  planters and a glass balustrade.

**The Galleria**

- grey travertine-like stone, with charcoal bands at 4.2 and 8.2 m and a coping band at its top;
- shopfronts behind stone piers along the road;
- at the north-west corner, a cream tiled box with two louvred vents, the entrance cut into it, and the sign box above;
- at the south-west corner, a dark box;
- two cream bays on the west face;
- at the north-east, cream upper walls over a dark recessed base;
- a membrane roof with four skylight strips and four plant enclosures.

**Planting, hedges and flags** use the game's own systems and are not modelled:

- **50 plants** in `blender/sites/kempinski-plants.json`:
  - palms along the west face;
  - two rows of palms on the south road;
  - in the garden, four palms, five trees, one small tree and two shrubs;
  - shrubs in the bed before the east canopy;
  - a tree on the avenue's corner.
- **A clipped golden-duranta hedge** along the Galleria's north face (`kempinski-hedges.json`).
- **Three flagpoles** before the east canopy (`kempinski.flags.json`), all flying the national flag. On Jun 2018 two of
  the three flags are other flags, but the game's catalogue has only Ghana's.

## Ground

The game's terrain here (30 m cells) dipped to 12.4 m under the west wing and rose to 22 m at the north-east. The site's
ground is now designed in `blender/sites/kempinski-ground.json`, which the roads stage lays into the terrain
(`pipeline/accra_pipeline/grounds.py`). Its datum is 16.66 m, the natural ground at the anchor.

- **The hotel's pad, 17.0 m** (+0.34 over the datum): the wings 2 m out, the courtyard, the porte-cochere to its front
  edge, the south-east block to its terrace, the east block, its canopy and the flags.
- **The Galleria's pad, 16.4 m** (-0.26), with its frontage.
- **The forecourt** slopes from 17.0 m at the porte-cochere to 16.75 m at the south road.
- **The south road** falls from 16.85 m at the forecourt's west to 16.05 m at the Galleria's east end. Before the
  south-east block's terrace it is 0.4 to 0.7 m below the terrace, at the foot of its five steps.
- **The east drive** rises from the road to the canopy (16.15 to 17.0 m).
- **The edges**: the lawn falls to the avenue, the ground rises to the school on the north-east and to the open ground
  in the east. The boundary keeps 7 m inside the avenue's centreline, south of the school's lane, and clear of the
  neighbours' buildings, so the avenue stays as it is.
- **Feather**: 3 m, with spot heights round the boundary at the natural ground. The ground is raised up to 4.6 m and cut
  up to 5.0 m.

The model stands on it:

- the hotel's objects (`kemp-*`) at the anchor's graded ground, 17.0 m;
- the Galleria (`gall-*`) set 0.6 m lower, to 16.4 m;
- the walls run 2 m under the floors;
- the forecourt, its fountain and lawn ring and the courtyard garden are draped, and the garden's trees stand on it.

**What remains**: the north wing's north-east corner is still about 1.9 m in the bank. The terrain mesh is 7.8 m and the
school's building stands 6 m beyond the corner.

## Guessed

- The north face's bays east of its first stone bay; no street sees them, so they follow the west face's rhythm.
- The Galleria's south and east faces, drawn plain.
- The south-east block's north face.
- The porte-cochere's column spacing.
- The lobby's plan behind its glass.
- The green roof's terraces.

Page's material speaks of a "Butterfly Building" with a butterfly-shaped roof. None of the references shows a
butterfly roof, so every roof here is flat.

## Numbers

| | |
|---|---|
| Triangles | 4,243 |
| GLB | `public/data/v1/landmarks/kempinski.glb`, 253 KB |
| Draw calls | the runtime merges each model into its opaque, glass and clear meshes |

There are no textures; every look comes from the material names.
