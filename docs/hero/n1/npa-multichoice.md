# The N1: the NPA office and MultiChoice Ghana

Two offices beside the George Walker Bush Highway that Kobina sent pictures of on 12 Oct 2026. Both are hand-built
models, drawn on High and Ultra; on Low and Medium the generated buildings stay. Fly-to: "National Petroleum
Authority", "MultiChoice Ghana". Shots: `docs/screens/n1-offices-v3/`.

Neither is named in OSM, so each was found on the map first (look-only): the NPA at 5.61699, -0.19389 (Plot 6, George
W. Bush Highway, Dzorwulu junction); MultiChoice at 5.61447, -0.21553, west of the Achimota Forest roundabout (the
map's own pin for it sits in the middle of the highway, 130 m west).

## References (looked at only, nothing traced or saved)

- Kobina's pictures: the NPA's west glass wall and curved front from the gate; an aerial rendering of its two blocks;
  MultiChoice from the slip road (Street View, Aug 2024) and in three photographs of 2018 to 2019.
- Street View, NPA: the N1, Jul 2024 (5.6175871,-0.1940557: the convex front); the west road, Aug 2024
  (5.6172572,-0.1947574: the west wall, the bay on its columns). The new block was then a bare frame under a crane.
- Street View, MultiChoice, Aug 2024, the slip road: 5.6147547,-0.2156157 (from the north-west) and
  5.6148266,-0.215007 (from the north-east: the grey tower, the glazing between piers).
- The satellite, for both plans, the roofs, MultiChoice's fence and dishes.

## The NPA office (`blender/landmarks/npa_office.py`)

- The first block: an arc of six storeys, convex to the N1. Blue-grey curtain wall between silver panel bands; a
  two-storey glazed bay standing forward on blue columns over the eastern two thirds; the top storey set back under a
  deep eave; a full-height bay of narrow panes at the west end; the flat west wall of square panes in a silver frame
  whose top rises to the south.
- The new block: five storeys, white, a convex front of dark glass with a sunshade at each floor, a glazed link to the
  first block.
- It replaces seven Open Buildings footprints: the first block's four pieces (which carried 44 to 51 m of height data
  and were drawn as a glass block and a tall unfinished frame with a crane) and three older buildings where the new
  block stands. The specs for them in `src/hero/areas/n1.ts` are gone.

Inferred, not seen: the first block's court side (ribbon windows, two lower wings with planted roofs: only the
satellite shows it); everything about the new block's faces (from the rendering, which is not a photograph: the
satellite confirms its plan and that it is finished); the link's height and length. The rendering's green roofs on the
first block are not there in the satellite and are left out.

Left out: the sign pylon by the gate, the lettering, the fence and the gate, the power line's pylon in front.

## MultiChoice Ghana (`blender/landmarks/multichoice.py`)

- A long two-storey building, its front folded back in a V round the entrance: the canopy with a maroon edge on maroon
  columns; the hall in beige stone tiles round a wide curtain wall; the white pylon; glazing between piers; the grey
  tower at the east end; to the west white walls with a ribbon window, a block with four tall fins.
- The roof with its plant room, solar panels and satellite dishes; the fence of white pillars with pyramid caps; three
  flagpoles.
- It replaces the one large Open Buildings footprint (drawn as a red-roofed shed) and three slivers of it.

Inferred: the back and the west end (windows), the roof's layout beyond what the satellite shows, the canopy's exact
size. The walls are drawn in the cream-white of the 2018 photographs; Street View of 2024 shows them weathered greyer.

Left out: the logo on the pylon and all lettering, the posters on the fence, the solar carports west of the building
(the drive OSM maps runs where they stand), the cloth draped for the opening.

## Placement

Both are placed against the roads as the game draws them. At the NPA the satellite's roofs lean about 7 m north of
their bases and Open Buildings' pieces lean the other way; the drive that loops round the first block (OSM) fixes it.
The new block is moved about 11 m east of where the satellite has it, to clear the road north-west of it as OSM
draws it. At MultiChoice the building sits between the drives OSM maps north and south of it, with about 3 m to each.

## Performance (12 Oct 2026)

Each model is two draw calls (walls, glass): the repeated parts (mullions, windows, dishes, fence pillars, trees) are
drawn into those meshes. A first version instanced them (EXT_mesh_gpu_instancing) and cost 5 and 9 draws for a few
hundred small parts; merged, MultiChoice adds 3 draws to the main pass and the NPA takes one away.

| | NPA | MultiChoice |
|---|---|---|
| Triangles | 4,943 | 2,808 |
| File, fetched when within the building radius | 306 KB | 204 KB |
| Draw calls, main pass, before to after | 156 to 155 | 145 to 148 |

Frame time, High, 1920 x 1080, uncapped, median of 3 rounds of 240 frames (`tools/poseprof.mjs`), before to after:
npa-n1 9.8 to 8.8 ms, npa-w 9.5 to 9.3, npa-air-nw 10.8 to 10.7, npa-air-se 9.0 to 8.7, mc-n1 9.5 to 9.3, mc-front 9.5
to 9.0, mc-air 10.9 to 10.4, mc-air-s 9.2 to 8.6. The "before" run's reference pose moved by up to 0.9 ms (other
sessions were drawing), so read this as no increase, not as a saving.
