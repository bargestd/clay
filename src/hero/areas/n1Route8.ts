// The N1, George Walker Bush Highway, frontage batch 8 (Tetteh Quarshie to Mallam, Kobina 15 Nov 2026): Darkuman and
// Sakaman west to Kwashieman Junction. From the Rita Lane corner (the white shop house with its glass bay, the blue-grey
// MES block, the open car-park shed) past the red-roofed three-storey block under the footbridge and its unfinished
// neighbours, the Wintech block, the bright blue block by the footbridge; Masjid Nur with its two pink minarets; the
// grey loggia block and the tan galleried block at Sakaman; the Gag Blessed school's two white wings with ochre trim and
// the blue kiosks under the mast; then Kwashieman Junction: the green-grilled market block and the green and yellow
// block on the Ofankor road, the KFC box behind the Infin station, the cream block with brown balconies, the pale blue
// block, and the white block and the terracotta shop row north of the junction.
// Street View look-only, Aug and Sept 2024 from the eastbound carriageway and the side roads (the westbound carriageway
// here is May 2016). Two buildings north of the junction (ob@-5379.6,-1931.3 and its neighbours) have only Feb 2016
// fronts; Sept 2024 from the north confirms the same buildings stand. Written from the batch file. Brands, logos, signs,
// billboards and painted adverts are left out and the walls under them drawn; KFC's dark cladding is kept as the
// building's finish. Fuel canopies are drawn by the stations and none is in this batch.
import { bld, glass, kernel, skip } from '../kit';
import type { Glass, Hex, HeroSpec, PunchedSkin, ShopsSkin, Side, Skin, SkinRule } from '../types';

const F = (deg: number, spread?: number): Side => (spread ? { facing: deg, spread } : { facing: deg });
// openings with nothing in them yet (unfinished floors): dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };
const pw = (wall: Hex, module: number, w: number, h: number, g: Glass, o: Partial<PunchedSkin> = {}): PunchedSkin =>
  ({ kind: 'punched', wall, finish: 'render', module, win: [w, h], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: g, ...o });
const shopsRow = (pier: Hex, shutters: Hex[], o: Partial<ShopsSkin> = {}): ShopsSkin =>
  ({ kind: 'shops', module: 3.4, pier, shutters, openH: 3.0, ...o });
// an open floor of an unfinished building: columns and slab edges in front of a deep dark recess
const openFloor = (c: Hex): Skin => ({ kind: 'frame', frame: c, finish: 'concrete', module: 4.0, colW: 0.4, colD: 0.05, slabH: 0.3, slabD: 0.05,
  recess: 2.5, infill: { kind: 'solid', wall: '#6a655d', finish: 'concrete' } });
// rules put in front of a helper's own (first match wins), and the helper's windows turned into empty openings
const pre = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
const holes = (s: HeroSpec): HeroSpec => ({ ...s, skin: s.skin.map((r) => (r.skin.kind === 'punched' ? { ...r, skin: { ...r.skin, glass: HOLE } } : r)) });

const SHUT: Hex[] = ['#8a8780', '#3f5f8c', '#b9b3a7', '#6f4a3a'];
// the red-roofed block under the footbridge (two outlines, one building)
const DARK_RED: Hex = '#9a4b45';
const PLASTER: Hex = '#cfc6b6';
const BLOCK: Hex = '#a0927c';
// Sakaman's galleried block (two outlines)
const TAN: Hex = '#c2a68a';
// the Gag Blessed school's two wings
const SCHOOL: Hex = '#eeeeea';
const OCHRE: Hex = '#d9a640';
// Masjid Nur
const MOSQUE: Hex = '#c4908c';
const MOSQUE_TRIM: Hex = '#dcc7ad';

export const specs: HeroSpec[] = [
  // ---------------------------------------------------------------------------------------------- the Rita Lane corner
  // North side, on the corner of Rita Lane and the highway: two storeys of white render under a light grey hipped sheet
  // roof; shopfronts with glass doors along the ground floor (a salon's board and a phone ad over them, left out); the
  // upper windows in pairs under round fanlights (drawn square), and at the east end a projecting glass bay with dark
  // panes in white frames under its own little hipped roof. The blue-awning annex east of it is another outline.
  // ref: SV Aug 2024 (5.60177,-0.25993 h318); May 2016 from the westbound carriageway shows the same building
  bld('ob@-4449.6,-874.3', '', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#eeede8', trim: '#e2e1dc', win: 'dark', frame: '#d6d7d5', winW: 0.9, winH: 1.7,
    perModule: 2, module: 3.4, sill: 0.8, front: F(133, 90), shops: F(178, 50), shutters: ['#b9b3a7', '#8a8780'], shopsGlazed: 0.5, ledges: true,
    roof: 'hip', roofColour: '#a9adad', pitch: 0.3, eaves: 0.6,
    extra: { parts: [{ anchor: { side: F(178, 50), at: 0.9, w: 3.0, d: 2.5, out: 1.0 }, floors: [1, 1],
      skin: [{ skin: { kind: 'curtain', module: 1.0, mullion: '#e6e6e3', mullionW: 0.1, glass: glass('dark'), spandrel: { h: 0.6, colour: '#eeede8' } } }],
      roof: { hip: { pitch: 0.35, overhang: 0.4, colour: '#a9adad', finish: 'metal' } } }] } }),
  // Behind on Rita Lane, 40 m off the highway behind a gate and a razor-wire wall: a one-storey mint-green house with an
  // arched veranda and a steep gabled sheet roof, its gable to the lane (the 8.4 m of the height data is the roof).
  // ref: SV Sept 2024 (5.60239,-0.26003 h300)
  kernel('ob@-4451.5,-836.3', '', 1, '#9cc3b4', '#b3aa98', { roof: 'gable', pitch: 0.4, groundH: 3.8, eaves: 0.5 }),
  // West of the corner house, on Rita Lane: two storeys, the ground floor one long shopfront of grey glass panels in a
  // light frame over a red tiled base, a thin red-brown band over it, the upper floor painted blue-grey with a few dark
  // windows, a flat roof behind a plain parapet (the MES boards on its front left out).
  // ref: SV Sept 2024 (5.60193,-0.26035 h60); SV Aug 2024 (5.60177,-0.25993 h318)
  {
    id: 'ob@-4457.0,-873.1', name: '', floors: 2, groundH: 3.8, floorH: 3.2,
    skin: [
      { sides: F(178, 60), floors: [0, 0], skin: { kind: 'curtain', module: 1.4, mullion: '#c9cbc9', mullionW: 0.1, glass: glass('dark', { lit: 'always' }) } },
      { floors: [0, 0], skin: pw('#9aa3ad', 4.5, 1.0, 1.2, glass('dark')) },
      { sides: F(178, 60), skin: pw('#9aa3ad', 3.0, 1.4, 1.3, glass('dark')) },
      { skin: pw('#9aa3ad', 4.0, 1.1, 1.2, glass('dark')) },
    ],
    plinthWall: { colour: '#7a3b33', finish: 'tile' },
    ground: { canopies: [{ sides: F(178, 60), depth: 0.8, h: 3.4, t: 0.25, colour: '#7a3b33' }] },
    roof: { parapet: 0.8, coping: '#9aa3ad' },
  },
  // Beside it on Rita Lane, 22 m off the highway: white-rendered lock-ups (a roller shutter, an open electronics shop)
  // with an unfinished upper storey of bare sandcrete block over them, empty openings, rods standing out, no roof yet.
  // ref: SV Sept 2024 (5.60193,-0.26035 h20); SV Aug 2024 (5.60177,-0.25993 h318)
  {
    id: 'ob@-4473.1,-859.5', name: '', floors: 2, groundH: 3.6, floorH: 3.0,
    skin: [
      { sides: F(179, 50), floors: [0, 0], skin: shopsRow('#e9e7e1', ['#9a9a96', '#c9c7c0'], { closed: 0.5, openH: 2.8 }) },
      { floors: [0, 0], skin: pw('#e9e7e1', 4.5, 1.0, 1.1, glass('dark')) },
      { skin: pw(BLOCK, 3.6, 1.2, 1.2, HOLE, { finish: 'concrete', frame: BLOCK }) },
    ],
    roof: { parapet: 0, deck: '#8d887f' },
  },
  // ---------------------------------------------------------------------------------------------- between Rita Lane and the highway
  // On the highway's edge at the corner: an open shed over a car yard, a low hipped roof of dark sheet on thin steel
  // posts, open on every side (the data calls it a bungalow; the satellite shows the same dark hipped roof).
  // ref: SV Aug 2024 (5.60154,-0.26025 h318), (5.60154,-0.26025 h300)
  {
    id: 'ob@-4483.6,-899.9', name: '', floors: 1, groundH: 4.2,
    skin: [{ skin: { kind: 'open', module: 4.5, colW: 0.15, colour: '#5e5f60', fascia: 0.3, fasciaColour: '#3a332f' } }],
    roof: { parapet: 0, deck: '#3a332f', hip: { pitch: 0.15, overhang: 0.3, colour: '#3a332f', finish: 'metal' } },
  },
  // West of the shed: a container shop with cream walls under a blue sheet roof that runs out over its front as an
  // awning.
  // ref: SV Aug 2024 (5.60154,-0.26025 h318)
  kernel('ob@-4493.6,-910.7', '', 1, '#d8cfb8', '#3d5a9a', { roof: 'gable', pitch: 0.08, groundH: 3.0, eaves: 0.8, wallMat: 'metal' }),
  // An unfinished three-storey of bare sandcrete block, its narrow south end to the highway: open floors on the upper
  // two storeys at the front, empty window openings down the long sides, a stair up the west side, grey shutters on the
  // ground floor, a dark red hipped sheet roof already on.
  // ref: SV Sept 2024 (5.60142,-0.26081 h20); SV Aug 2024 (5.60154,-0.26025 h300)
  pre(holes(bld('ob@-4510.8,-915.1', '', { floors: 3, groundH: 3.4, floorH: 3.0, wall: '#a39684', finish: 'concrete', frame: '#a39684', win: 'dark', winW: 1.2, winH: 1.2,
    module: 3.0, front: F(178, 50), shops: F(178, 50), shutters: ['#8a8780', '#9c9a94'], shopsClosed: 0.6, roof: 'hip', roofColour: '#8a4a3e', pitch: 0.3, eaves: 0.6 })), [
    { sides: F(178, 50), floors: [1, 2], skin: openFloor('#a39684') },
  ]),
  // The red-roofed block under the footbridge, its front half: three storeys facing the highway, glazed shopfronts on
  // the ground floor (posters on the glass), a first floor of grey plaster with blue glass windows in white frames, a
  // top floor still bare sandcrete block with empty openings, a maroon hipped sheet roof over deep eaves; a steel stair
  // climbs the east end. The low grey-roofed shop with white grilles in front of its east end is left in this outline.
  // ref: SV Sept 2024 (5.60142,-0.26081 h330); SV Aug 2024 (5.60129,-0.26059 h320)
  pre(bld('ob@-4527.0,-928.8', '', { floors: 3, groundH: 4.0, floorH: 3.2, wall: PLASTER, win: 'blue', frame: '#eeeeea', winW: 1.2, winH: 1.4, module: 3.0,
    front: F(178, 50), shops: F(178, 50), shutters: ['#8a8780', '#b9b3a7'], shopsGlazed: 0.6, shopsClosed: 0.2,
    roof: 'hip', roofColour: DARK_RED, pitch: 0.3, eaves: 0.6 }), [
    { sides: F(178, 50), floors: [2, 2], skin: pw(BLOCK, 3.0, 1.2, 1.2, HOLE, { finish: 'concrete', frame: BLOCK }) },
    { floors: [2, 2], skin: pw(BLOCK, 4.5, 1.0, 1.0, HOLE, { finish: 'concrete', frame: BLOCK }) },
  ]),
  // Its back half (the satellite shows one deep maroon roof over both outlines): the same three storeys, plaster with
  // blue windows below and bare block with empty openings on top, seen down its west side from the footbridge road.
  // ref: SV Aug 2024 (5.60129,-0.26059 h320); SV Sept 2024 (5.60112,-0.26118 h20)
  pre(bld('ob@-4528.2,-914.1', '', { floors: 3, groundH: 4.0, floorH: 3.2, wall: PLASTER, win: 'blue', frame: '#eeeeea', winW: 1.2, winH: 1.4, module: 3.2,
    roof: 'hip', roofColour: DARK_RED, pitch: 0.3, eaves: 0.6 }), [
    { floors: [2, 2], skin: pw(BLOCK, 3.2, 1.2, 1.2, HOLE, { finish: 'concrete', frame: BLOCK }) },
  ]),
  // West of it: two storeys, a wide shop on the ground floor (its fascia all adverts, billboard frames on the shop's
  // roof, left out), an upper floor of bare brown-grey block with an open veranda at the east end and a satellite dish,
  // a maroon hipped sheet roof.
  // ref: SV Sept 2024 (5.60142,-0.26081 h330)
  holes(bld('ob@-4542.3,-928.6', '', { floors: 2, groundH: 4.0, floorH: 3.2, wall: '#9a8b78', finish: 'concrete', frame: '#9a8b78', base: '#c9c4ba', win: 'dark',
    winW: 1.4, winH: 1.3, module: 3.4, front: F(178, 50), shops: F(178, 50), shutters: SHUT, shopsGlazed: 0.3,
    roof: 'hip', roofColour: DARK_RED, pitch: 0.3, eaves: 0.6 })),
  // Behind it, its narrow end on Rita Lane: the Wintech Professional Institute (the name on its compound wall and on
  // Google Maps), four storeys of cream-white render down a long thin plan, recessed balconies with steel rails stacked
  // on the east side, windows in white frames, a roof terrace behind a low parapet and a steel rail.
  // ref: SV Sept 2024 (5.60198,-0.26094 h200)
  bld('ob@-4544.1,-909.7', 'Wintech Professional Institute', { floors: 4, groundH: 3.4, floorH: 3.1, wall: '#e6e1d8', win: 'dark', frame: '#f2f2ee', winW: 1.0,
    winH: 1.3, module: 3.0, balcony: { sides: F(88), floors: [1, 3], every: 2, depth: 0.6, rail: 'bars', colour: '#c9cbcc', slab: '#e6e1d8' }, parapet: 0.5 }),
  // West of the footbridge, 24 m back behind the stalls: three storeys painted bright blue all over, a regular grid of
  // windows in white frames on every floor, a flat roof under a thin projecting slab.
  // ref: SV Sept 2024 (5.60112,-0.26118 h318), (5.60112,-0.26118 h345)
  bld('ob@-4588.7,-948.0', '', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#4d74b8', win: 'dark', frame: '#f0f0ee', winW: 1.2, winH: 1.4, module: 3.0,
    front: F(135, 95), extra: { roof: { parapet: 0.3, coping: '#2f4f86', canopy: { overhang: 0.5, t: 0.3, colour: '#3c5f9e' } } } }),
  // ---------------------------------------------------------------------------------------------- east of Sakaman: Masjid Nur
  // South side, 44 m back beyond a yard: two storeys of white render; the upper floor a gallery right across the front
  // between columns under shallow segmental arches (drawn square), white balustrades, blue-framed windows and doors
  // behind; shops below (a red double door, a glass shop, a rusty lean-to awning along the west half, the boards left
  // out); a low gabled sheet roof, grey over most of it and rusty at the west end (drawn grey).
  // ref: SV Aug 2024 (5.60023,-0.26187 h139), (5.60023,-0.26187 h150)
  bld('ob@-4608.2,-1119.2', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#ecebe6', win: 'dark', frame: '#2f5fae', winW: 1.4, winH: 1.7, sill: 0.4, module: 3.4,
    front: F(309), shops: true, shutters: ['#9b3a2c', '#8a8780', '#b9b3a7'], shopsGlazed: 0.3, awnings: ['#8a6a55'], awningD: 1.8,
    balcony: { floors: [1, 1], depth: 1.4, rail: 'bars', colour: '#f2f1ec', slab: '#e3e1da' }, roof: 'gable', roofColour: '#9aa0a2', pitch: 0.12, eaves: 0.6 }),
  // North side below the highway's embankment: a long single storey whose roof is about level with the road, grey-brown
  // walls with dark doors, a dark grey low hipped sheet roof (the 2016 pano from the westbound side shows its front).
  // Low confidence on the storeys: the ground falls away behind it.
  // ref: SV Aug 2024 (5.59972,-0.26238 h312); SV May 2016 (5.59969,-0.26252 h320)
  kernel('ob@-4740.0,-1102.9', '', 1, '#b9b2a6', '#55575a', { roof: 'hip', pitch: 0.12, groundH: 3.6, eaves: 0.5 }),
  // Masjid Nur (Mosque of Light on Google Maps): two storeys of dusty pink render facing the highway. The ground floor
  // pairs of round-headed windows (drawn square) in brown frames; the upper floor a gallery behind cream square columns
  // with a brown balustrade, windows behind it; a low red hipped sheet roof with deep eaves. Two pink minarets with
  // cream rings and pointed cream caps: the taller one on the east corner of the front, the shorter one further back on
  // the north-east side; a small blue-green dome between them (not drawn: the kit has no dome). The outline's north-east
  // edge is nearest the road but the front is the south-east face (the street_face of the batch is the corner).
  // ref: SV Aug 2024 (5.59929,-0.26277 h312), (5.59929,-0.26277 h315)
  {
    id: 'ob@-4784.5,-1150.0', name: 'Masjid Nur', floors: 2, groundH: 4.2, floorH: 3.8,
    skin: [
      { sides: F(150, 40), floors: [0, 0], skin: pw(MOSQUE, 3.6, 0.9, 2.0, glass('dark'), { perModule: 2, frame: '#7a4e36', sill: 0.7 }) },
      { sides: F(150, 40), skin: { kind: 'frame', frame: MOSQUE_TRIM, finish: 'render', module: 3.8, colW: 0.55, colD: 0.1, slabH: 0.45, slabD: 0.2, recess: 1.6,
        infill: pw(MOSQUE, 3.8, 1.4, 1.9, glass('dark'), { frame: '#7a4e36', sill: 0.6 }) } },
      { skin: pw(MOSQUE, 3.6, 1.0, 1.8, glass('dark'), { frame: '#7a4e36', sill: 0.8, ledge: { d: 0.12, h: 0.3, colour: MOSQUE_TRIM } }) },
    ],
    balconies: [{ sides: F(150, 40), floors: [1, 1], every: 1, w: 1, depth: 0.3, slab: MOSQUE_TRIM, rail: 'solid', railColour: '#9a5f45' }],
    parts: [
      { anchor: { side: F(150, 40), at: 0.97, w: 2.6, d: 2.6, out: 0.4 }, floors: [0, 4], floorH: 3.4,
        skin: [{ skin: pw(MOSQUE, 2.6, 0.25, 1.3, glass('dark'), { frame: MOSQUE, ledge: { d: 0.3, h: 0.35, colour: MOSQUE_TRIM } }) }],
        roof: { hip: { pitch: 1.4, overhang: 0.25, colour: '#d6c3a0', finish: 'tile' } } },
      { anchor: { side: F(60, 30), at: 0.15, w: 2.2, d: 2.2, out: 0.3 }, floors: [0, 3], floorH: 3.6,
        skin: [{ skin: pw(MOSQUE, 2.2, 0.25, 1.3, glass('dark'), { frame: MOSQUE, ledge: { d: 0.3, h: 0.35, colour: MOSQUE_TRIM } }) }],
        roof: { hip: { pitch: 1.4, overhang: 0.2, colour: '#d6c3a0', finish: 'tile' } } },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#a04a3c', wall: MOSQUE, pitch: 0.18, overhang: 0.9, roofOnly: true },
  },
  // Behind the single-storey shop row west of the mosque, 39 m off the road: only its grey roof shows over the shops
  // (the satellite: a grey roof on a plain block). Two storeys from the height data. Low confidence.
  // ref: SV Aug 2024 (5.59888,-0.26314 h318)
  kernel('ob@-4823.5,-1184.3', '', 2, '#d8d0c0', '#8f9091', { roof: 'flat', groundH: 3.4, floorH: 3.1 }),
  // The back of the three-storey with the telecom mast on its roof behind the same shops: grey-beige render (red with
  // cream pilasters in 2016, plain grey now), dark window openings, a flat roof. Its front is the outline
  // ob@-4827.1,-1216.1, not in this batch. Medium-low confidence: it is the same building only as far as both pictures
  // show one deep block.
  // ref: SV Aug 2024 (5.59888,-0.26314 h303); SV May 2016 (5.59863,-0.26345 h345)
  bld('ob@-4830.9,-1200.0', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#b3a48e', win: 'dark', winW: 1.2, winH: 1.3, module: 3.4, parapet: 0.6 }),
  // ---------------------------------------------------------------------------------------------- Sakaman
  // North side, 31 m back behind a forecourt: three storeys of mid-grey render under a pale grey hipped sheet roof with a
  // second hip over its east wing; dark windows in white frames, recessed balconies with white steel rails and beige back
  // walls in pairs of bays on the upper floors, shops along the ground floor with a cream canopy at the west end (an
  // orange pylon sign in front, left out). The data puts a Bank of Africa in it; no sign of it shows, so no name.
  // ref: SV Aug 2024 (5.59709,-0.26450 h338), (5.59709,-0.26450 h330)
  bld('ob@-4949.8,-1367.9', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#8e8c87', win: 'dark', frame: '#f0f0ee', winW: 1.2, winH: 1.3, module: 3.2,
    front: F(131), shops: F(131), shutters: SHUT, shopsGlazed: 0.3,
    balcony: { sides: F(131), floors: [1, 2], every: 4, w: 2, depth: 0.5, rail: 'bars', colour: '#e8e8e6', slab: '#c9b49c' },
    roof: 'hip', roofColour: '#a09a92', pitch: 0.25, eaves: 0.7 }),
  // The east part of the tan galleried block: three storeys of tan render, paired round-headed windows in white frames on
  // the first floor and a balcony with iron rails at the top corner (the arches drawn square), shops below, a faded red
  // hipped sheet roof.
  // ref: SV Aug 2024 (5.59709,-0.26450 h300), (5.59709,-0.26450 h303)
  bld('ob@-4979.5,-1396.7', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: TAN, win: 'dark', frame: '#efede8', winW: 1.0, winH: 1.8, perModule: 2, module: 3.4,
    sill: 0.6, front: F(130), shops: true, shutters: SHUT, balcony: { floors: [2, 2], every: 3, depth: 1.0, rail: 'bars', colour: '#3a3a3a', slab: TAN },
    roof: 'hip', roofColour: '#b5644f', pitch: 0.28, eaves: 0.7 }),
  // Its west part: the same tan render between chunky square columns, galleries along the first and second floors with
  // iron railings (blue tarpaulins hung on the top one, left out), louvred and dark windows behind, shops below, a dark
  // grey-brown hipped sheet roof (a red patch over the middle).
  // ref: SV Aug 2024 (5.59709,-0.26450 h300), (5.59709,-0.26450 h303)
  bld('ob@-4988.5,-1404.3', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: TAN, trim: '#b89c80', pilasters: true, win: 'dark', frame: '#e8e4dc', winW: 1.4,
    winH: 1.5, module: 3.6, front: F(137), shops: true, shutters: SHUT, balcony: { floors: [1, 2], depth: 1.6, rail: 'bars', colour: '#3a3a3a', slab: TAN },
    roof: 'hip', roofColour: '#5e5249', pitch: 0.28, eaves: 0.8 }),
  // ---------------------------------------------------------------------------------------------- Gag Blessed school and the mast
  // South side: the north-east wing of the Gag Blessed school (named on its other wing): three storeys of white render,
  // its gable end to the highway trimmed in ochre, ochre bands at the floor lines, dark windows in white frames;
  // galleries with ochre rails and round arches (drawn square) along the side facing the courtyard; a light grey gabled
  // sheet roof.
  // ref: SV Aug 2024 (5.59410,-0.26662 h145), (5.59410,-0.26662 h140)
  bld('ob@-5130.4,-1792.5', '', { floors: 3, groundH: 3.4, floorH: 3.2, wall: SCHOOL, trim: OCHRE, ledges: true, win: 'dark', frame: '#f4f4f2', winW: 1.3,
    winH: 1.3, module: 3.2, balcony: { sides: F(243), floors: [1, 2], depth: 1.2, rail: 'bars', colour: OCHRE, slab: OCHRE },
    roof: 'gable', roofColour: '#a7a9a8', pitch: 0.3, eaves: 0.5 }),
  // North side at the service road, under the telecom mast: a row of kiosks of blue-painted corrugated sheet, open
  // fronts, a low rusty sheet roof.
  // ref: SV Aug 2024 (5.59463,-0.26627 h315)
  kernel('ob@-5144.4,-1676.4', '', 1, '#2f5cad', '#6e5f50', { roof: 'gable', pitch: 0.08, groundH: 2.9, eaves: 0.4, wallMat: 'metal' }),
  // The school's south-west wing: Gag Blessed Preperatory School on Google Maps (its spelling; the sign on the wall
  // reads Gag Blessed Home ...). The same three storeys of white render with ochre trim, its gable end to the highway,
  // the galleries along the courtyard side. The link block between the wings is another outline.
  // ref: SV Aug 2024 (5.59410,-0.26662 h145), (5.59410,-0.26662 h140)
  bld('ob@-5144.5,-1803.8', 'Gag Blessed Preperatory School', { floors: 3, groundH: 3.4, floorH: 3.2, wall: SCHOOL, trim: OCHRE, ledges: true, win: 'dark',
    frame: '#f4f4f2', winW: 1.3, winH: 1.3, module: 3.2, balcony: { sides: F(32), floors: [1, 2], depth: 1.2, rail: 'bars', colour: OCHRE, slab: OCHRE },
    roof: 'gable', roofColour: '#a7a9a8', pitch: 0.3, eaves: 0.5 }),
  // Behind the blue kiosks (seen from Ashikomli Street): the back of another blue sheet kiosk under a grey sheet roof.
  // ref: SV Sept 2024 (5.59506,-0.26636 h250); SV Aug 2024 (5.59463,-0.26627 h315)
  kernel('ob@-5150.1,-1675.4', '', 1, '#2f5cad', '#8a8c8a', { roof: 'gable', pitch: 0.08, groundH: 2.7, eaves: 0.3, wallMat: 'metal' }),
  skip('ob@-5161.9,-1709.0', 'a double billboard on steel posts at the service road edge, not a building'),
  // ---------------------------------------------------------------------------------------------- Phase 1 Pub
  // North side, 30 m back behind the highway fence: a single storey of white-painted walls with dark openings and a low
  // grey-brown sheet roof, the main building of the compound OSM calls Phase 1 Pub (the name sits on this compound's
  // three outlines). Low-medium confidence: only its top shows over the stalls and fence.
  // ref: SV Aug 2024 (5.59351,-0.26703 h313)
  kernel('ob@-5243.7,-1780.4', 'Phase 1 Pub', 1, '#dedad2', '#6d6258', { roof: 'hip', pitch: 0.15, groundH: 3.4, eaves: 0.6 }),
  // Beside it: a tall single storey of bare tan sandcrete block, its gable end of block to the highway, a brown sheet
  // roof; water tanks for sale stacked in front.
  // ref: SV Aug 2024 (5.59351,-0.26703 h313)
  kernel('ob@-5252.1,-1790.6', '', 1, '#a89478', '#6c5e49', { roof: 'gable', pitch: 0.45, groundH: 4.6, eaves: 0.3, wallMat: 'block' }),
  // Behind it, the same bare-block gabled building's back half (one ridge seen over both outlines). Low confidence.
  // ref: SV Aug 2024 (5.59351,-0.26703 h313), (5.59351,-0.26703 h318)
  kernel('ob@-5257.7,-1786.7', '', 1, '#a89478', '#6c5e49', { roof: 'gable', pitch: 0.45, groundH: 4.6, eaves: 0.3, wallMat: 'block' }),
  // ---------------------------------------------------------------------------------------------- Kwashieman Junction
  // East of the Ofankor road at the junction: two storeys, the upper floor painted green with a yellow band along the top
  // under a dark grey roof slab, windows behind green grilles, a green-railed balcony across the road front; shops under
  // posts below (the forex and phone boards left out).
  // ref: SV Aug 2024 (5.59162,-0.26806 h122), (5.59132,-0.26780 h60)
  bld('ob@-5288.5,-2048.0', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#e2c24c', base: '#3d8f4c', trim: '#3d8f4c', win: 'dark', bars: '#2f6e45',
    frame: '#2f6e45', winW: 1.8, winH: 1.4, module: 3.2, front: F(297, 60), shops: F(297, 60), shutters: SHUT,
    balcony: { sides: F(252, 30), floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#2f6e45', slab: '#3d8f4c' },
    extra: { roof: { parapet: 0.3, coping: '#4a4c4e', canopy: { overhang: 0.6, t: 0.3, colour: '#4a4c4e' } } } }),
  // North of it, on the Ofankor road: the long two-storey market block. Open shops on a raised plinth with steps along
  // the ground floor; the upper floor of cream render with big windows behind green iron grilles between green trim, a
  // brick-red stair up the middle of the front; a red-brown hipped sheet roof with deep eaves.
  // ref: SV Aug 2024 (5.59162,-0.26806 h85), (5.59162,-0.26806 h80)
  bld('ob@-5293.3,-2028.0', '', { floors: 2, groundH: 4.2, floorH: 3.3, wall: '#dccfb4', trim: '#3e6b4a', pilasters: true, win: 'dark', bars: '#2f6e45',
    frame: '#2f6e45', winW: 2.4, winH: 1.6, sill: 0.6, module: 3.6, front: F(252), shops: F(252), shutters: SHUT, shopsClosed: 0.1,
    roof: 'hip', roofColour: '#9a5a48', pitch: 0.2, eaves: 0.9, extra: { plinth: 0.6, plinthWall: { colour: '#9c968c', finish: 'concrete' } } }),
  // At the north end of the market block, behind the kiosks and a billboard: a single storey with pale walls and a flat
  // roof (a travel agent's office on Google Maps). Low confidence: only its top shows between the kiosks.
  // ref: SV Aug 2024 (5.59162,-0.26806 h40)
  kernel('ob@-5298.3,-1998.5', '', 1, '#dcd8cf', '#8d8a84', { roof: 'flat', groundH: 3.4 }),
  // South of the junction, behind the Infin station: two storeys painted a greyish blue, a large board across the upper
  // front (a betting company's, left out), a steel stair and railed landing at the east end, an awning over the shops, a
  // low hipped grey sheet roof.
  // ref: SV Aug 2024 (5.59140,-0.26804 h171), (5.59140,-0.26804 h172)
  bld('ob@-5313.1,-2112.2', '', { floors: 2, groundH: 3.8, floorH: 3.8, wall: '#8e9aae', win: 'dark', winW: 1.2, winH: 1.4, module: 3.4, front: F(340),
    shops: F(340), shutters: SHUT, awnings: ['#8f9294'], balcony: { sides: F(70), floors: [1, 1], every: 4, depth: 1.2, rail: 'bars', colour: '#3a3a3a', slab: '#8e9aae' },
    roof: 'hip', roofColour: '#8c949a', pitch: 0.15, eaves: 0.6 }),
  // KFC Kwashieman (Google Maps and OSM), beside the Infin station: a tall box of dark grey-green vertical ribbed
  // cladding (the restaurant chain's finish, kept) facing the junction, one small window high up; the side towards the
  // highway white render (posters on it, left out); a flat roof (the KFC letters and the menu boards left out).
  // ref: SV Aug 2024 (5.59140,-0.26804 h226), (5.59132,-0.26864 h133)
  {
    id: 'ob@-5336.8,-2091.5', name: 'KFC Kwashieman', floors: 2, groundH: 4.5, floorH: 3.5,
    skin: [
      { sides: F(60, 40), floors: [1, 1], skin: pw('#4f5755', 6.0, 1.4, 1.0, glass('dark'), { finish: 'ribbed', frame: '#e8e8e6', sill: 1.2 }) },
      { sides: F(60, 40), skin: { kind: 'solid', wall: '#4f5755', finish: 'ribbed' } },
      { sides: F(330, 40), floors: [0, 0], skin: { kind: 'curtain', module: 1.8, mullion: '#3e4246', glass: glass('dark', { lit: 'always' }) } },
      { skin: pw('#e8e4e0', 4.5, 1.2, 1.2, glass('dark'), { finish: 'acp', frame: '#3e4246' }) },
    ],
    roof: { parapet: 1.0, coping: '#4f5755' },
  },
  // South-west of KFC, facing the highway: three storeys of cream render, balconies with brown-painted solid fronts on the
  // two upper floors, dark windows, a deep roof with exposed rafter ends over the top floor, a grey-brown hipped sheet
  // roof; stalls and a herbal shop in front of the ground floor.
  // ref: SV Aug 2024 (5.59132,-0.26864 h133), (5.59132,-0.26864 h140)
  bld('ob@-5347.2,-2103.9', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#d8c6ad', win: 'dark', frame: '#e9e5dc', winW: 1.3, winH: 1.4, module: 3.2,
    front: F(329), shops: F(329), shutters: SHUT, balcony: { sides: F(329, 60), floors: [1, 2], every: 2, w: 1, depth: 1.2, rail: 'solid', colour: '#a8674a', slab: '#d1bea4' },
    roof: 'hip', roofColour: '#6e6a62', pitch: 0.25, eaves: 1.0 }),
  // West of it, facing the highway across a tile and timber yard: three storeys of pale blue-grey render with grey
  // pilasters between the bays, wide grey-glass windows on the first floor, blue-glass windows in white frames on the
  // top floor (a church's billboard across the front, left out), shops below, a flat roof under a dark green-grey slab.
  // ref: SV Aug 2024 (5.59132,-0.26864 h152), (5.59132,-0.26864 h140)
  pre(bld('ob@-5371.9,-2120.2', '', { floors: 3, groundH: 3.8, floorH: 3.4, wall: '#a9b2bd', trim: '#9aa3ad', pilasters: true, win: 'blue', frame: '#eeeeec',
    winW: 1.4, winH: 1.2, module: 3.6, front: F(329), shops: F(329), shutters: ['#8a8780', '#b9b3a7'],
    extra: { roof: { parapet: 0.4, coping: '#5d6b5f', canopy: { overhang: 0.5, t: 0.3, colour: '#5d6b5f' } } } }), [
    { sides: F(329), floors: [1, 1], skin: pw('#a9b2bd', 3.6, 2.6, 1.4, glass('clear'), { frame: '#8e959c', sill: 0.8, pilaster: { w: 0.4, d: 0.1, colour: '#9aa3ad' } }) },
  ]),
  // North-west of the junction by the highway: a single-storey kiosk with a cream front under a rusty sheet roof, behind
  // the bus stop's vans.
  // ref: SV Aug 2024 (5.59194,-0.26816 h282); SV Feb 2016 (5.59179,-0.26804 h295)
  kernel('ob@-5378.0,-1991.0', '', 1, '#d9d2c4', '#7a5a45', { roof: 'gable', pitch: 0.1, groundH: 3.0, eaves: 0.4 }),
  // North of it under the election billboard: a small shop with grey-white walls and a dark rusty sheet roof.
  // ref: SV Aug 2024 (5.59194,-0.26816 h282); SV Feb 2016 (5.59179,-0.26804 h295)
  kernel('ob@-5378.8,-1975.2', '', 1, '#c9c4bb', '#5f5048', { roof: 'gable', pitch: 0.1, groundH: 2.9, eaves: 0.4 }),
  // The east end of the white three-storey on the north-west corner of the junction (its west part is the outline
  // ob@-5384.2,-1937.5, not in this batch): shops with glass doors on the ground floor (a pharmacy), a band of wide green
  // glass windows in white frames on the first floor, a railed balcony and doors on the second floor, a flat roof with a
  // big billboard frame on it (left out). Its face is only in Feb 2016; Sept 2024 from the north shows the same white
  // block and the roof billboard.
  // ref: SV Feb 2016 (5.59249,-0.26840 h290); SV Sept 2024 (5.59297,-0.26859 h188)
  pre(bld('ob@-5379.6,-1931.3', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#efeee9', win: 'dark', frame: '#e8e8e4', winW: 1.2, winH: 1.5, module: 3.2,
    front: F(127, 60), shops: F(127, 60), shutters: ['#b9b3a7'], shopsGlazed: 0.6,
    balcony: { sides: F(127, 60), floors: [2, 2], depth: 1.0, rail: 'bars', colour: '#4a6a9a', slab: '#e2e1dc' }, parapet: 0.9 }), [
    { sides: F(127, 60), floors: [1, 1], skin: pw('#efeee9', 3.0, 2.4, 1.6, glass('green'), { frame: '#f2f2ee', sill: 0.7 }) },
  ]),
  // North of it along the Ofankor road: a two-storey shop row painted terracotta, a gallery along the upper floor with
  // dark iron railings and white-framed windows behind, shops below behind a cream breeze-block wall here and there, a
  // low brown hipped sheet roof with deep eaves.
  // ref: SV Sept 2024 (5.59297,-0.26859 h188); SV Feb 2016 (5.59249,-0.26840 h290)
  bld('ob@-5381.4,-1917.6', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#9a5a48', win: 'dark', frame: '#efede8', winW: 1.2, winH: 1.4, module: 3.2,
    front: F(43, 60), shops: F(43, 60), shutters: SHUT, balcony: { sides: F(43, 60), floors: [1, 1], depth: 1.5, rail: 'bars', colour: '#2e2e2e', slab: '#8a5242' },
    roof: 'hip', roofColour: '#6e5446', pitch: 0.2, eaves: 0.8 }),
];
