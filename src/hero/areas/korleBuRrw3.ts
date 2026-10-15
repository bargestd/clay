// Ring Road West south of Mataheko down to Korle Bu, and Guggisberg Avenue past the Korle Bu Teaching Hospital, batch 3
// (the route streets). Street View look-only, Aug and Sept 2024. Written from the batch file. Brands, logos,
// billboards and shop signs are left out; the wall or panel under them is drawn. Along Ring Road West the OSM
// footprints sit about 12 m north-west of where Street View puts the buildings, and in two places Open Buildings
// traced the same building again in the right place: those copies are skipped and the OSM ones drawn.
import { bld, glass, kernel, skip } from '../kit';
import type { Glass, HeroSpec } from '../types';

// vents and breeze-block bands: dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };

/** Shops whose shutters are mostly down (stores to let, a wholesale shop between deliveries). */
const shut = (s: HeroSpec, closed: number): HeroSpec => ({
  ...s, skin: s.skin.map((r) => (r.skin.kind === 'shops' ? { ...r, skin: { ...r.skin, closed, glazed: 0.05 } } : r)),
});

export const specs: HeroSpec[] = [
  // ---- Ring Road West, east side, from Mataheko south

  // G&J Technical Services' generator showroom: three storeys, white piers and green-glazed shopfronts on the ground
  // floor, then two floors of green-tinted glass in bands between grey concrete bands round the front and the long
  // sides, under a dark grey hipped roof (the big sign standing on its front left out).
  // ref: SV Aug 2024 (5.55373,-0.23138 h254), (5.55355,-0.23129 h283)
  {
    // its south wall overlaps the skipped copy, which would otherwise mark it as a party wall and blank it
    id: 'w1290638402', party: false, floors: 3, groundH: 4.2, floorH: 3.4,
    skin: [
      { sides: { facing: 65 }, floors: [0, 0], skin: { kind: 'curtain', module: 3.2, mullion: '#e9e8e3', mullionW: 0.5, mullionD: 0.25, glass: glass('green', { lit: 'always' }) } },
      { skin: { kind: 'ribbon', band: '#a2a5a2', finish: 'concrete', glassH: 2.0, sill: 0.8, module: 1.6, mullion: '#e2e3df', glass: glass('green'), bandD: 0.3 } },
    ],
    roof: { parapet: 0, hip: { pitch: 0.35, overhang: 0.6, colour: '#5e6365', finish: 'metal' } },
  },
  // The same 24 x 13 m block traced again by Open Buildings 14 m to the south-east, over its car-park shades.
  // ref: SV Aug 2024 (5.55373,-0.23138 h239), (5.55355,-0.23129 h275)
  skip('ob@-1300.0,-6242.1', 'the g&j technical services block traced a second time; only its green car-park shades stand here'),
  // Royal Standard Lighting: three storeys, a narrow front of tan tiles on the road (glazed shopfronts, a sign band, a
  // fully glazed first floor, three blue-glazed windows above) and long off-white side walls with small windows. It
  // stands about 11 m, not the height data's 7 m.
  // ref: SV Aug 2024 (5.55337,-0.23121 h251), (5.55308,-0.23108 h284)
  {
    id: 'w1290464366', floors: 3, groundH: 4.0, floorH: 3.3,
    skin: [
      { sides: { facing: 65 }, floors: [0, 0], skin: { kind: 'shops', module: 3.3, pier: '#d9b88f', finish: 'tile', glazed: 0.6, closed: 0.1 } },
      { sides: { facing: 65 }, floors: [1, 1], skin: { kind: 'curtain', module: 1.6, mullion: '#dcdcd8', mullionW: 0.1, glass: glass('clear', { lit: 'busy' }), spandrel: { h: 0.9, colour: '#d9b88f' } } },
      { sides: { facing: 65 }, skin: { kind: 'punched', wall: '#d9b88f', finish: 'tile', module: 3.3, win: [1.4, 1.5], sill: 0.9, reveal: 0.15, frame: '#ececea', glass: glass('blue') } },
      { skin: { kind: 'punched', wall: '#eae7df', finish: 'render', module: 4.0, win: [1.0, 1.2], sill: 1.0, reveal: 0.12, frame: '#cfd0cc', glass: glass('clear') } },
    ],
    roof: { parapet: 0.9, coping: '#d9b88f' },
  },
  // The coffin sellers' shed in front of it: one storey of blue sheet walls, open to the south under a blue awning,
  // a rusty lean-to roof (the height data's 7 m is the lighting shop's).
  // ref: SV Aug 2024 (5.55298,-0.23103 h297), (5.55308,-0.23108 h284)
  bld('w1291988580', '', { floors: 1, groundH: 3.3, wall: '#41558c', finish: 'ribbed', front: { facing: 156 }, blank: { facing: 336, spread: 120 }, shops: true, shopModule: 3.3,
    awnings: ['#2e4c94'], roof: 'skillion', roofColour: '#7f6b59', pitch: 0.12, eaves: 0.5 }),
  // A small stall behind the coffins, its lilac fascia hung with wreaths, under a rusty sheet roof.
  // ref: SV Aug 2024 (5.55328,-0.23117 h249), (5.55308,-0.23108 h287)
  kernel('w1291988579', '', 1, '#a99bbd', '#82705f', { roof: 'skillion', pitch: 0.12, groundH: 2.9, wallMat: 'metal' }),
  // Two storeys of pale yellow render behind a green steel fence, white-framed windows, a small balcony with a black
  // rail, a lower wing to one side; hipped roofs of charcoal tiles.
  // ref: SV Aug 2024 (5.55244,-0.23079 h256), (5.55217,-0.23066 h288)
  kernel('w884958249', '', 2, '#ead9a6', '#4a4d53', { roof: 'hip', roofMat: 'tile', pitch: 0.5, eaves: 0.6, groundH: 3.4, floorH: 3.2 }),
  // Two storeys of bare grey cement render with three grey shutters below (stores to let) and two white-framed windows
  // above, under a blue-grey hipped standing-seam roof; it stands behind G&J's billboard.
  // ref: SV Aug 2024 (5.55196,-0.23057 h234), (5.55175,-0.23047 h280)
  shut(bld('ob@-1196.9,-6432.0', '', { floors: 2, groundH: 3.6, floorH: 3.1, wall: '#bab3a5', win: 'clear', winW: 1.0, winH: 1.0, module: 4.5, frame: '#f1f1ee',
    front: { facing: 66 }, shops: true, shopModule: 3.2, shutters: ['#9da1a4', '#8f9396'], roof: 'hip', roofColour: '#5d6976', pitch: 0.25, eaves: 0.4 }), 0.9),
  // G&J's service hall: two tall storeys clad in pale grey ribbed sheet, a tall white roller door and an office's
  // windows on the front, a deep white band at the top (its sign left out).
  // ref: SV Aug 2024 (5.55185,-0.23052 h238), (5.55175,-0.23047 h265)
  {
    id: 'w1295121939', floors: 2, groundH: 4.6, floorH: 3.6,
    skin: [
      { sides: { facing: 64 }, floors: [0, 0], skin: { kind: 'shops', module: 5.5, pier: '#e3e4e2', finish: 'render', shutters: ['#ecece9', '#dfe0de'], closed: 0.5, glazed: 0.3, openH: 3.9 } },
      { sides: { facing: 64 }, skin: { kind: 'punched', wall: '#d8dad9', finish: 'ribbed', module: 4.0, win: [1.1, 1.4], sill: 1.0, reveal: 0.12, frame: '#f0f0ee', glass: glass('dark') } },
      { skin: { kind: 'punched', wall: '#d8dad9', finish: 'ribbed', module: 6.0, win: [1.0, 1.0], sill: 1.2, reveal: 0.12, frame: '#e6e6e4', glass: glass('dark') } },
    ],
    roof: { parapet: 1.8, coping: '#efefed' },
  },
  // An old single-storey building with cream walls and a row of windows under a high hipped roof of rusty sheet,
  // behind the coffin sellers' stalls.
  // ref: SV Aug 2024 (5.55155,-0.23038 h268)
  kernel('w1295121937', '', 1, '#e3d7bf', '#7a5f4b', { roof: 'hip', pitch: 0.35, eaves: 0.6, groundH: 3.8 }),
  // Two storeys of cream render with a row of dark windows above and a green sheet lean-to below, under a red hipped
  // sheet roof, half hidden by a mango tree.
  // ref: SV Aug 2024 (5.54844,-0.22895 h256)
  kernel('ob@-1036.5,-6816.0', '', 2, '#e7d6b6', '#b04b3d', { roof: 'hip', pitch: 0.3, eaves: 0.6, groundH: 3.4, floorH: 3.2 }),
  // Three storeys of mustard yellow with white bands at the floors, white-framed windows, a stepped front with a
  // middle bay under a small gable and balconies with balustrades, a red hipped sheet roof with deep eaves (the
  // single-storey spare-parts sheds in front are not this footprint).
  // ref: SV Aug 2024 (5.54731,-0.22843 h248), (5.54706,-0.22831 h282)
  bld('w888504715', '', { floors: 3, groundH: 3.6, floorH: 3.3, wall: '#d8b34c', trim: '#efe6cf', ledges: true, win: 'dark', winW: 1.3, winH: 1.4, module: 3.2,
    frame: '#efe9dc', front: { facing: 64 }, balcony: { floors: [1, 2], every: 4, w: 1, depth: 0.9, rail: 'solid' }, roof: 'hip', roofColour: '#a9493b', pitch: 0.35, eaves: 0.8 }),
  // Two storeys of salmon pink render behind a white wall, blue-glazed windows and a vent block above, a flat roof
  // with a stair head and bare starter bars for a storey still to come.
  // ref: SV Aug 2024 (5.54679,-0.22817 h257)
  bld('w1286860697', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#e8b5a0', trim: '#d9a08a', win: 'blue', winW: 1.3, winH: 1.2, module: 3.4, frame: '#f0ede6',
    front: { facing: 62 }, parapet: 0.4, plant: 1 }),
  // w1443100806 (81 x 39 m, behind a block wall and trees at Zoti Road) is not seen from the road: left to the shell.

  // ---- Ring Road West towards Korle Bu, by the lagoon

  // A long warehouse along the road: a concrete frame filled with rendered panels, small windows high up (some of
  // glass louvres), a band of breeze-block vents under the eaves, a low roof of red-brown sheet.
  // ref: SV Aug 2024 (5.54181,-0.22568 h110)
  {
    id: 'ob@-555.0,-7568.4', floors: 2, groundH: 4.8, floorH: 2.4,
    skin: [
      { floors: [1, 1], skin: { kind: 'punched', wall: '#bfb7a5', finish: 'concrete', module: 6.0, win: [5.0, 0.8], sill: 0.7, reveal: 0.1, frame: '#a39b89', glass: HOLE, pilaster: { w: 0.5, d: 0.15, colour: '#b3ab98' } } },
      { sides: { facing: 209 }, skin: { kind: 'punched', wall: '#bfb7a5', finish: 'concrete', module: 6.0, win: [1.4, 1.0], sill: 2.0, reveal: 0.15, frame: '#5a5650', glass: glass('clear'),
        pilaster: { w: 0.5, d: 0.15, colour: '#b3ab98' }, ledge: { d: 0.3, h: 0.3, colour: '#b3ab98' } } },
      { skin: { kind: 'punched', wall: '#bfb7a5', finish: 'concrete', module: 12.0, win: [1.4, 1.0], sill: 2.0, reveal: 0.15, frame: '#5a5650', glass: glass('clear'),
        pilaster: { w: 0.5, d: 0.15, colour: '#b3ab98' }, ledge: { d: 0.3, h: 0.3, colour: '#b3ab98' } } },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#8a4436', wall: '#bfb7a5', pitch: 0.12, overhang: 0.6, roofOnly: true },
  },
  // Three storeys of pale grey pebbledash behind a white wall, glass-louvre windows, a flat roof edged in blue.
  // ref: SV Aug 2024 (5.53871,-0.22199 h81), (5.53897,-0.22207 h117)
  bld('w1290402084', '', { floors: 3, groundH: 3.4, floorH: 3.2, wall: '#dcd8cf', trim: '#3b5f8a', win: 'louvre', winW: 1.2, winH: 1.2, module: 3.6,
    frame: '#7d8287', front: 'longest', parapet: 0.35, extra: { party: false } }),
  // The same block traced again by Open Buildings 12 m to the south-east.
  // ref: SV Aug 2024 (5.53862,-0.22196 h84), (5.53888,-0.22204 h115)
  skip('ob@-176.0,-7884.6', 'the pebbledash block (w1290402084) traced a second time'),
  // A wholesale shop: one tall storey with three grey roller shutters behind a tiled wall and railings, a deep band
  // over them where its sign hangs (OSM tags this and the next as livestock buildings; they are shops now).
  // ref: SV Aug 2024 (5.53840,-0.22192 h77), (5.53871,-0.22199 h116)
  shut(bld('w1290413923', '', { floors: 1, groundH: 5.0, wall: '#d6cbbb', front: { facing: 252 }, shops: true, shopModule: 3.6,
    shutters: ['#a3a6a8', '#94989a'], parapet: 1.4 }), 0.6),
  // A single-storey shed beside it, a yellow fascia over a grey sheet awning and a row of small shops and a salon.
  // ref: SV Aug 2024 (5.53832,-0.22190 h77), (5.53862,-0.22196 h113)
  bld('w1290413929', '', { floors: 1, groundH: 3.6, wall: '#dcae47', front: { facing: 251 }, shops: true, shopModule: 3.0, awnings: ['#9a9b97'], parapet: 0.8 }),

  // ---- Guggisberg Avenue, from the lagoon west to the hospital

  // Gamashie Hall, the sports hall by the lagoon: a barrel vault of dark grey sheet whose arched end on the road is
  // filled with diamonds of orange, salmon, khaki and black tiles (drawn as their mix), over a band of dark glass and
  // a peach entrance canopy ("GAMASHIE HALL" is lettered over it).
  // ref: SV Aug 2024 (5.53568,-0.22129 h98), (5.53604,-0.22138 h131)
  {
    id: 'w1012476068', name: 'Gamashie Hall', floors: 2, groundH: 4.0, floorH: 3.5,
    skin: [
      { sides: { facing: 262 }, floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#dcb995', mullionW: 0.6, mullionD: 0.3, glass: glass('dark', { lit: 'busy' }) } },
      { sides: { facing: 262 }, floors: [1, 1], skin: { kind: 'curtain', module: 1.5, mullion: '#2a2e33', glass: glass('dark') } },
      { skin: { kind: 'solid', wall: '#c38f78', finish: 'tile' } },
    ],
    ground: { canopies: [{ sides: { facing: 262 }, w: 24, depth: 2.4, h: 3.5, t: 0.6, colour: '#e0bd98' }] },
    roof: { vault: { rise: 6.5, colour: '#4d5359', finish: 'ribbed', overhang: 0.8, across: true } },
  },
  // The two-storey block beside the hall (a gym): peach render, the ground floor set back behind columns, dark
  // windows above, a flat roof slab overhanging all round.
  // ref: SV Aug 2024 (5.53586,-0.22133 h74), (5.53613,-0.22141 h110)
  bld('w1012476069', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#e8c7a0', trim: '#dba87b', win: 'dark', winW: 1.6, winH: 1.5, module: 3.4, front: 'longest', parapet: 0.3,
    extra: { ground: { colonnade: { inset: 1.8, module: 3.4, colW: 0.4, colour: '#e8c7a0' } }, tiers: [{ floors: [0, 1], cap: { d: 0.9, h: 0.45, colour: '#dba87b' } }] } }),
  // A hall behind the pink boundary wall of the sports ground: white walls under a big hipped roof of light blue sheet.
  // ref: SV Sept 2024 (5.53736,-0.22069 h162), (5.53742,-0.22044 h196)
  kernel('w1012480932', '', 1, '#ebe9e3', '#8cb3da', { roof: 'hip', pitch: 0.3, groundH: 4.4, eaves: 0.6 }),
  // A long block of red-brown face brick rising behind the grey boundary wall, no windows above it, a guard rail and
  // air-conditioning plant on the flat roof.
  // ref: SV Sept 2024 (5.53786,-0.21842 h215), (5.53796,-0.21782 h240)
  {
    id: 'w882497855', floors: 2, groundH: 4.5, floorH: 4.0,
    skin: [
      { floors: [1, 1], skin: { kind: 'solid', wall: '#9b4a37', finish: 'brick' } },
      { skin: { kind: 'punched', wall: '#9b4a37', finish: 'brick', module: 6.0, win: [1.2, 1.0], sill: 1.6, reveal: 0.15, frame: '#4a4440', glass: glass('dark') } },
    ],
    roof: { parapet: 0.4, coping: '#8a8580', plant: [
      { w: 3.5, d: 2.5, h: 1.8, at: [-22, 6], colour: '#3e4042' }, { w: 3.5, d: 2.5, h: 1.8, at: [-12, 6], colour: '#3e4042' },
      { w: 5, d: 3, h: 2.2, at: [4, 5], colour: '#55585a' }, { w: 3, d: 2, h: 1.6, at: [18, 6], colour: '#3e4042' },
    ] },
  },
  // A pink two-storey on the south side with a gable of grey sheet to the street, big green-framed windows upstairs,
  // shops and lean-tos in front.
  // ref: SV Aug 2024 (5.53612,-0.22681 h154), (5.53609,-0.22700 h112)
  kernel('w1297342345', '', 2, '#efcdd4', '#8c8f8f', { roof: 'gable', pitch: 0.4, eaves: 0.5, groundH: 3.3, floorH: 3.1 }),
  // Five storeys clad in bright green panels on the street, white render on the sides, a chemist's glazed shopfront
  // below (the green is the occupant's paint; its signs left out). Built since the height data (7.6 m).
  // ref: SV Aug 2024 (5.53637,-0.22573 h191)
  {
    id: 'w1297347250', floors: 5, groundH: 4.2, floorH: 3.3,
    skin: [
      { sides: { facing: 347 }, floors: [0, 0], skin: { kind: 'shops', module: 3.4, pier: '#1f9a5e', finish: 'acp', glazed: 0.7, closed: 0.1 } },
      { sides: { facing: 347 }, skin: { kind: 'punched', wall: '#1f9a5e', finish: 'acp', module: 3.6, win: [1.4, 1.6], sill: 0.9, reveal: 0.12, frame: '#2b2f33', glass: glass('dark') } },
      { skin: { kind: 'punched', wall: '#ecebe6', finish: 'render', module: 4.5, win: [1.0, 1.2], sill: 1.0, reveal: 0.12, frame: '#9aa0a3', glass: glass('dark') } },
    ],
    roof: { parapet: 0.9, coping: '#1f9a5e' },
  },
  // White, two storeys, round-arched windows in white frames on the street behind a railing, kiosks in front; the
  // upper floor is under the trees. Moderate confidence.
  // ref: SV Aug 2024 (5.53635,-0.22582 h217), (5.53629,-0.22610 h177)
  bld('w1297347244', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#ebe8e0', win: 'clear', winW: 1.3, winH: 1.7, module: 3.0, frame: '#f4f2ec', front: { facing: 349 }, parapet: 0.6 }),
  // Three storeys of shops and offices: shops under a green canopy, a first floor painted green with barred windows,
  // a white top floor of wide windows behind a balustraded walkway, an external stair at the west end, a low grey
  // sheet roof with eaves.
  // ref: SV Aug 2024 (5.53627,-0.22619 h204), (5.53629,-0.22610 h177)
  {
    id: 'w906834419', floors: 3, groundH: 4.0, floorH: 3.2,
    skin: [
      { sides: { facing: 346 }, floors: [0, 0], skin: { kind: 'shops', module: 3.2, pier: '#e6e3d8', shutters: ['#5f8f6a', '#c9c9c4'] } },
      { sides: { facing: 346 }, floors: [1, 1], skin: { kind: 'punched', wall: '#3cb55a', finish: 'render', module: 3.2, win: [1.4, 1.3], sill: 0.9, reveal: 0.12, frame: '#2e4a35', glass: glass('dark'), bars: '#2b3a2e' } },
      { sides: { facing: 346 }, skin: { kind: 'punched', wall: '#e9e6dc', finish: 'render', module: 2.4, win: [1.9, 1.6], sill: 0.8, reveal: 0.1, frame: '#d8d8d4', glass: glass('clear', { lit: 'busy' }) } },
      { skin: { kind: 'punched', wall: '#e9e6dc', finish: 'render', module: 4.5, win: [1.0, 1.2], sill: 1.0, reveal: 0.12, frame: '#9a9e9f', glass: glass('dark') } },
    ],
    ground: { canopies: [{ sides: { facing: 346 }, depth: 1.6, h: 3.4, t: 0.3, colour: '#2f8a4c' }] },
    balconies: [{ sides: { facing: 346 }, floors: [2, 2], every: 1, w: 1, depth: 1.3, slab: '#e1ded3', rail: 'solid', railColour: '#e6e3d9' }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#8c8e8c', wall: '#e9e6dc', pitch: 0.12, overhang: 0.6, roofOnly: true },
  },
  // Korle Bu Police Station: one storey of cream walls on a dark blue dado, blue-framed windows and brown doors, a
  // verandah on square columns up a flight of steps at the east end of the front, a grey hipped sheet roof.
  // ref: SV Aug 2024 (5.53669,-0.22422 h9), (5.53674,-0.22401 h314)
  {
    id: 'w298258034', name: 'Korle Bu Police Station', floors: 2, groundH: 1.1, floorH: 2.9,
    skin: [
      { floors: [0, 0], skin: { kind: 'solid', wall: '#25467f', finish: 'render' } },
      { sides: { facing: 167 }, skin: { kind: 'punched', wall: '#efe2b4', finish: 'render', module: 3.0, win: [1.2, 1.7], sill: 0.1, reveal: 0.15, frame: '#22406f', glass: glass('dark') } },
      { skin: { kind: 'punched', wall: '#efe2b4', finish: 'render', module: 4.0, win: [1.1, 1.6], sill: 0.2, reveal: 0.15, frame: '#22406f', glass: glass('dark') } },
    ],
    ground: { arcade: [{ sides: { facing: 167 }, at: 0.62, w: 12, floors: 2, module: 3.0, depth: 0.9, colW: 0.45, colour: '#ece0b2' }] },
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#77756f', wall: '#efe2b4', pitch: 0.3, overhang: 1.1, roofOnly: true },
  },
  // An old hospital building on the north side: one storey, white above and slate grey below round arched bays, a
  // sheet-roofed shed against its front, a low grey sheet roof behind a fascia.
  // ref: SV Aug 2024 (5.53651,-0.22508 h8), (5.53658,-0.22475 h313)
  {
    id: 'w835540611', floors: 2, groundH: 2.5, floorH: 2.2,
    skin: [
      { floors: [0, 0], skin: { kind: 'punched', wall: '#5d6466', finish: 'render', module: 3.4, win: [1.1, 1.4], sill: 0.8, reveal: 0.15, frame: '#3a3f42', glass: glass('dark') } },
      { skin: { kind: 'solid', wall: '#ebeae5', finish: 'render' } },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#7c7f80', wall: '#ebeae5', pitch: 0.2, overhang: 0.5, roofOnly: true },
  },
  // Its neighbour of the same age: a long single storey, white above and slate grey below, tall round arches on the
  // street, dark doors and windows, a rusty lean-to verandah on posts along the middle of the front.
  // ref: SV Aug 2024 (5.53644,-0.22545 h16), (5.53650,-0.22517 h319)
  {
    id: 'w835540612', floors: 2, groundH: 2.5, floorH: 2.2,
    skin: [
      { floors: [0, 0], skin: { kind: 'punched', wall: '#5d6466', finish: 'render', module: 3.0, win: [1.1, 1.6], sill: 0.6, reveal: 0.15, frame: '#3a3f42', glass: glass('dark') } },
      { skin: { kind: 'solid', wall: '#ebeae5', finish: 'render' } },
    ],
    ground: { canopies: [{ sides: { facing: 168 }, at: 0.45, w: 14, depth: 2.2, h: 2.4, t: 0.12, colour: '#8b6a52', posts: true, finish: 'sheet' }] },
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#7c7f80', wall: '#ebeae5', pitch: 0.2, overhang: 0.6, roofOnly: true },
  },
  // Korle Bu Teaching Hospital's administration block (OSM: "Korl-Bu Administration"): three storeys of cream render
  // with deep beige sunshade ledges at every floor and paired white-framed windows, and in the middle a projecting
  // pavilion with a tall arched window and a clock in its gable over the entrance.
  // ref: SV Aug 2024 (5.53625,-0.22628 h356)
  {
    id: 'w298258038', name: 'Korle Bu Administration', floors: 3, groundH: 3.8, floorH: 3.6,
    skin: [{ skin: { kind: 'punched', wall: '#dccfb0', finish: 'render', module: 3.6, win: [1.9, 1.4], sill: 0.9, reveal: 0.15, frame: '#f1efe9', glass: glass('dark'),
      ledge: { d: 0.55, h: 0.25, colour: '#c4b594' } } }],
    roof: { parapet: 0.9, coping: '#c4b594' },
    parts: [{ rect: [-0.7, -6.5, 9.2, 13.2], floors: [3, 3], floorH: 0.8, skin: [{ skin: { kind: 'solid', wall: '#e2d6ba', finish: 'render' } }],
      roof: { gables: { n: 1, pitch: 0.55, colour: '#9c9e9d', finish: 'metal', along: true, overhang: 0.4 } } }],
  },
  // w1297342372 (25 x 16 m, behind the market stalls and trees at 37 Guggisberg Avenue) is not seen: left to the shell.
  // Three storeys of bright pink, its gable of brown sheet to the street, brown-framed windows (barred below), a
  // glazed door at first floor reached by a maroon steel stair, a water tank on the roof.
  // ref: SV Aug 2024 (5.53607,-0.22710 h182), (5.53612,-0.22681 h231)
  bld('w1297342364', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#e98bab', trim: '#6e4434', win: 'clear', winW: 1.5, winH: 1.3, module: 3.4, frame: '#7a4a36',
    bars: '#7b2e3a', front: { facing: 344 }, roof: 'gable', roofColour: '#6b4a3e', pitch: 0.15, eaves: 0.6 }),
  // A white block of the 1970s: three storeys, the corner rounded with curved balconies and white balustrades round a
  // band of dark glass, two dark blue fins up the front, a low hipped sheet roof with deep eaves (the lab's signs
  // left out).
  // ref: SV Aug 2024 (5.53592,-0.22778 h150), (5.53597,-0.22757 h212)
  bld('w1297342353', '', { floors: 3, groundH: 3.6, floorH: 3.3, wall: '#f0efeb', trim: '#f7f6f2', win: 'dark', winW: 1.6, winH: 1.4, module: 3.2, frame: '#2b3036',
    front: { facing: 348 }, balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.2, rail: 'solid', round: 1.0 }, roof: 'hip', roofColour: '#7f8486', pitch: 0.2, eaves: 0.8,
    extra: { blades: [{ side: { facing: 348 }, at: 0.15, floors: [0, 2], w: 0.35, d: 0.35, colour: '#202c52' }, { side: { facing: 348 }, at: 0.45, floors: [0, 2], w: 0.35, d: 0.35, colour: '#202c52' }] } }),
  // Three storeys in yellow: glazed pharmacy and medical-supply shops under big sign panels (left out), a balustraded
  // balcony across the first floor, an open loggia of round arches on yellow columns at the top, terracotta-red side
  // walls, an outside stair, a low dark brown hipped roof.
  // ref: SV Aug 2024 (5.53584,-0.22816 h137), (5.53590,-0.22788 h217)
  {
    id: 'w882028283', floors: 3, groundH: 4.2, floorH: 3.2,
    skin: [
      { sides: { facing: 348 }, floors: [0, 0], skin: { kind: 'shops', module: 3.4, pier: '#e9e2cf', glazed: 0.7, closed: 0.1 } },
      { sides: { facing: 348 }, skin: { kind: 'punched', wall: '#e6bf57', finish: 'render', module: 3.0, win: [1.3, 1.6], sill: 0.6, reveal: 0.2, frame: '#3f6a4a', glass: glass('green'),
        pilaster: { w: 0.45, d: 0.15, colour: '#efd27e' } } },
      { skin: { kind: 'punched', wall: '#b4553f', finish: 'render', module: 4.0, win: [1.1, 1.3], sill: 0.9, reveal: 0.15, frame: '#d8c27a', glass: glass('dark') } },
    ],
    balconies: [{ sides: { facing: 348 }, floors: [1, 2], every: 1, w: 1, depth: 1.4, slab: '#efe6cc', rail: 'solid', railColour: '#efe6cc' }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#5f4b3f', wall: '#e6bf57', pitch: 0.15, overhang: 0.8, roofOnly: true },
  },
  // A cream block of three storeys with glass-louvre windows and balconies, seen through the trees over the market
  // stalls on the hospital side. Low confidence.
  // ref: SV Aug 2024 (5.53577,-0.22846 h335), (5.53588,-0.22798 h299)
  bld('w303162803', '', { floors: 3, groundH: 3.6, floorH: 3.3, wall: '#e8dfca', trim: '#d5c8ab', ledges: true, win: 'louvre', winW: 1.2, winH: 1.4, module: 3.2,
    front: { facing: 182 }, parapet: 0.8 }),
  // The burns centre: low cream buildings round courtyards behind the market stalls and the wall, under brown sheet
  // roofs (OSM: one storey). Mostly hidden.
  // ref: SV Aug 2024 (5.53577,-0.22846 h335), (5.53588,-0.22798 h299)
  kernel('w298258035', 'Burns and Plastic Surgery Center', 1, '#e6dcc6', '#8b6d58', { roof: 'hip', pitch: 0.25, groundH: 3.8, eaves: 0.7 }),
  // Single-storey hospital wards of the old campus behind a breeze-block wall: white walls, dark windows, a colonnade
  // at the west end, green hipped sheet roofs.
  // ref: SV Aug 2024 (5.53547,-0.22988 h29), (5.53554,-0.22948 h306)
  kernel('w533815269', '', 1, '#ebe6d8', '#4e8862', { roof: 'hip', pitch: 0.25, eaves: 0.7, groundH: 3.6 }),
];
