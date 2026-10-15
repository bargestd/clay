// Dr. Busia High Street around Kaneshie Market and west of it towards Kaneshie First Light, batch 5 (the route streets):
// two- and three-storey shop blocks on both sides of the highway, the pink five-storey block, the arcaded green block, the
// red billboard block at the market's west end, the Kaneshie Second footbridge block and the Fidelity Bank branch.
// Street View look-only, Aug 2024. Written from the batch file. Brands, logos, billboards, painted signs and adverts are
// left out; the wall under them is drawn. The Kaneshie Market Complex itself is hand-built (landmarks) and not here.
import { bld, glass, kernel, skip } from '../kit';
import type { Glass, Hex, HeroSpec, PunchedSkin, ShopsSkin, Side, Skin, SkinRule } from '../types';

const F = (deg: number, spread?: number): Side => (spread ? { facing: deg, spread } : { facing: deg });
// openings with nothing in them yet (unfinished floors): dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };
// solid doors and timber screens read as panes of their own colour with nothing behind
const PANEL = (tint: Hex): Glass => ({ tint, refl: 0.08, rooms: false, lit: 'never' });
const pw = (wall: Hex, module: number, w: number, h: number, g: Glass, o: Partial<PunchedSkin> = {}): PunchedSkin =>
  ({ kind: 'punched', wall, finish: 'render', module, win: [w, h], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: g, ...o });
const shopsRow = (pier: Hex, shutters: Hex[], o: Partial<ShopsSkin> = {}): ShopsSkin =>
  ({ kind: 'shops', module: 3.4, pier, shutters, openH: 3.0, ...o });
// an open floor of an unfinished building: columns and slab edges in front of a deep dark recess
const openFloor = (c: Hex): Skin => ({ kind: 'frame', frame: c, finish: 'concrete', module: 4.5, colW: 0.45, colD: 0.05, slabH: 0.35, slabD: 0.05,
  recess: 3.0, infill: { kind: 'solid', wall: '#6a655d', finish: 'concrete' } });
// rules put in front of a helper's own (first match wins), and the helper's windows turned into empty openings
const pre = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
const holes = (s: HeroSpec): HeroSpec => ({ ...s, skin: s.skin.map((r) => (r.skin.kind === 'punched' ? { ...r, skin: { ...r.skin, glass: HOLE } } : r)) });

const SHUT: Hex[] = ['#8a8780', '#3f5f8c', '#b9b3a7', '#6f4a3a'];

export const specs: HeroSpec[] = [
  // North side, at the turn into the side street: behind the cream house, mostly hidden by it and the blue-tiled shop
  // block in front. Brick-red walls with white-framed windows under a dark brown hipped roof; three storeys going by
  // how far its eaves stand above the shop roofs (the height data says 10.7 m). Low confidence.
  // ref: SV Aug 2024 (5.56822,-0.24067 h64), (5.56818,-0.24059 h72), (5.56808,-0.24043 h30)
  bld('ob@-2242.4,-4596.5', '', { floors: 3, groundH: 3.2, floorH: 3.0, wall: '#a95a43', finish: 'brick', win: 'dark', frame: '#ece9e2', winW: 1.2, winH: 1.3,
    module: 3.2, front: F(209, 50), roof: 'hip', roofColour: '#5a3f33', pitch: 0.3, eaves: 0.6 }),
  // A two-storey cream house on the corner of the side street: dark-framed windows, a bay window and a spiral stair on
  // the west, a brown tiled hipped roof with a gablet at the west end. Plain enough for the kernel.
  // ref: SV Aug 2024 (5.56805,-0.24036 h31), (5.56808,-0.24043 h30)
  kernel('ob@-2238.0,-4612.3', '', 2, '#e4dccb', '#7a4c3a', { roof: 'hip', roofMat: 'tile', pitch: 0.4, groundH: 3.2, floorH: 3.0, eaves: 0.6 }),
  // South side: the Mina Chemicals block, two storeys with a light grey upper floor all windows in blue frames under an
  // overhanging roof slab (its name boards on the roof are adverts, left out), a narrow pink two-storey bay at its west
  // end, then single-storey lock-ups set back 3 m.
  // ref: SV Aug 2024 (5.56789,-0.24034 h196), (5.56773,-0.24008 h263)
  {
    id: 'w1148945665', name: '', floors: 1, groundH: 3.8, floorH: 3.2,
    skin: [
      { sides: F(32), skin: shopsRow('#d8d2c6', SHUT, { openH: 3.0 }) },
      { skin: pw('#d8d2c6', 4.5, 0.9, 1.1, glass('dark')) },
    ],
    ground: { canopies: [{ sides: F(32), depth: 1.4, h: 3.1, colour: '#2f63b3', colours: ['#2f63b3', '#8f9294', '#c9473d'], slope: 0.5, finish: 'fabric' }] },
    roof: { parapet: 0.3, coping: '#cfc9bc' },
    parts: [
      { anchor: { side: F(32), at: 0.35, w: 12, d: 13 }, floors: [1, 1],
        skin: [{ sides: F(32), skin: pw('#dfe3e6', 2.6, 2.0, 1.4, glass('clear'), { frame: '#2f5fae', sill: 0.8 }) },
          { skin: pw('#dfe3e6', 4.5, 1.0, 1.1, glass('dark'), { frame: '#2f5fae' }) }],
        roof: { parapet: 0.2, coping: '#cfd2d2', canopy: { overhang: 0.6, t: 0.3, colour: '#d5d7d6' } } },
      { anchor: { side: F(32), at: 0.85, w: 5.4, d: 13 }, floors: [1, 1],
        skin: [{ skin: pw('#d9a596', 2.4, 1.2, 1.3, glass('dark'), { frame: '#efede8' }) }],
        roof: { hip: { pitch: 0.2, overhang: 0.6, colour: '#7d6e66', finish: 'metal' } } },
    ],
  },
  // Three storeys on the side street's corner: cream render with air conditioners on the west, the south front clad in
  // red brick with tall blue glass windows, a dark brown hipped roof with deep eaves.
  // ref: SV Aug 2024 (5.56805,-0.24036 h31), (5.56808,-0.24043 h84)
  pre(bld('ob@-2222.2,-4607.0', '', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#e4dac8', win: 'dark', winW: 1.2, winH: 1.4, module: 3.0, front: F(254),
    roof: 'hip', roofColour: '#5b4033', pitch: 0.3, eaves: 0.8 }), [
    { sides: F(164), skin: pw('#a9553c', 3.2, 1.6, 2.0, glass('blue'), { finish: 'brick', frame: '#c9cdd0', sill: 0.5 }) },
  ]),
  // Two storeys of white render facing the highway with its narrow end: a first-floor balcony right across with white
  // balustrade rails, red-brown double doors behind it, shops below under a red sheet awning, a flat roof slab with a
  // brown fascia.
  // ref: SV Aug 2024 (5.56794,-0.24020 h41), (5.56799,-0.24028 h33)
  bld('ob@-2219.2,-4633.4', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#ebe8e1', trim: '#dedad0', win: 'dark', winW: 1.5, winH: 2.2, sill: 0.1, module: 3.0,
    frame: '#9b3a2c', front: F(210), shops: true, shutters: ['#b8b2a6', '#7c3a2e'], awnings: ['#b0473a'],
    balcony: { floors: [1, 1], depth: 1.3, rail: 'bars', colour: '#f2f0ea', slab: '#dedad0' },
    extra: { roof: { parapet: 0.2, coping: '#8a6b4e', canopy: { overhang: 0.7, t: 0.3, colour: '#8a6b4e' } } } }),
  // South side: an unfinished two-storey block. Cream-yellow lock-ups with blue steel doors under a concrete canopy;
  // the upper floor is bare sandcrete block with empty window openings and no roof, rods standing out of the walls.
  // ref: SV Aug 2024 (5.56749,-0.23968 h183), (5.56735,-0.23944 h267)
  holes(bld('w1148945657', '', { floors: 2, groundH: 3.8, floorH: 3.0, wall: '#9a9284', finish: 'concrete', base: '#dccb93', win: 'dark', winW: 2.0, winH: 1.4,
    module: 3.2, front: F(31), shops: true, shutters: ['#2b4fa5', '#3058b0'], shopsClosed: 0.5, canopy: { depth: 1.0, colour: '#d6c48e' },
    extra: { roof: { parapet: 0.5, coping: '#9a9284', deck: '#8d887f' } } })),
  // The OSM outline of the pink five-storey block next door, about 10 m off where the block stands (every view fits the
  // Open Buildings outline better); the block is drawn there.
  skip('w1148945658', 'duplicate of the pink five-storey block beside it (offset outline)'),
  // Single-storey shops in front of the pink block, between the unfinished block and the pink two-storey: flat
  // concrete roofs, corrugated sheet awnings, a mix of open shops and shutters.
  // ref: SV Aug 2024 (5.56740,-0.23952 h183), (5.56749,-0.23968 h183)
  bld('ob@-2168.3,-4727.2', '', { floors: 1, groundH: 3.6, wall: '#d5cbb5', front: F(32), shops: true, shutters: SHUT, awnings: ['#8f9294'], awningD: 1.6,
    parapet: 0.4 }),
  // The pink five-storey block, set back behind the shops: salmon render, white-framed windows in brown surrounds and
  // string courses, small balconies with white balusters stacked on the east side, the top floor set back behind a
  // terrace with a white balustrade, under a projecting roof slab.
  // ref: SV Aug 2024 (5.56745,-0.23960 h198), (5.56749,-0.23968 h183), (5.56740,-0.23952 h183), (5.56730,-0.23936 h224)
  bld('ob@-2173.4,-4748.1', '', { floors: 5, groundH: 3.8, floorH: 3.0, wall: '#d6ae98', trim: '#8f5f45', win: 'dark', frame: '#f1efe9', winW: 1.5, winH: 1.2,
    module: 3.2, surrounds: true, ledges: true, front: F(29), shops: true, shutters: SHUT,
    balcony: { sides: F(119), floors: [1, 3], every: 3, depth: 1.2, rail: 'bars', colour: '#f1efe9', slab: '#cfa78f' },
    extra: {
      tiers: [{ floors: [0, 3] }, { floors: [4, 4], cut: { side: F(29), d: 2.2, deck: '#9a948a', rail: '#f1efe9' } }],
      roof: { parapet: 0.3, coping: '#8f5f45', canopy: { overhang: 0.8, t: 0.3, colour: '#d3ab95' } },
    } }),
  // North side, behind a compound wall and banana plants: an unfinished four-storey block of grey plaster, dark windows
  // (a few in blue frames, some still empty), the first floor open between its columns, part of the ground floor glazed.
  // ref: SV Aug 2024 (5.56746,-0.23940 h24), (5.56760,-0.23963 h53)
  {
    id: 'ob@-2131.8,-4654.8', name: '', floors: 4, groundH: 3.6, floorH: 3.2,
    skin: [
      { floors: [1, 1], skin: openFloor('#b1ab9f') },
      { sides: F(210, 50), floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#9c978d', glass: glass('clear') } },
      { floors: [0, 0], skin: openFloor('#b1ab9f') },
      { sides: F(210, 50), skin: pw('#b1ab9f', 3.2, 1.6, 1.3, glass('dark'), { finish: 'concrete', frame: '#3c5f8a' }) },
      { skin: pw('#b1ab9f', 4.0, 1.2, 1.2, HOLE, { finish: 'concrete' }) },
    ],
    roof: { parapet: 0.8, coping: '#b1ab9f' },
  },
  // The pink two-storey: a long first-floor balcony with a breeze-block balustrade, wide louvred windows in brown
  // frames, a red-painted roof edge over a low sheet roof, shops under a cream band, a covered terrace at the west end.
  // ref: SV Aug 2024 (5.56730,-0.23936 h191), (5.56716,-0.23911 h260)
  bld('w1148945656', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#d9a895', base: '#e3ddd0', win: 'louvre', frame: '#6b4a35', winW: 2.2, winH: 1.4,
    module: 3.6, front: F(33), shops: true, shutters: ['#d9b44a', '#7a6a55', '#b8b2a6'],
    balcony: { floors: [1, 1], depth: 1.5, rail: 'lattice', colour: '#d6a592', slab: '#e3ddd0' },
    roof: 'hip', roofColour: '#a8463a', pitch: 0.15, eaves: 0.8 }),
  // Two storeys: the upper floor a deep loggia painted grey-blue behind square columns and black iron railings, under a
  // white roof slab; ochre band and shops with blue awnings below; a cream side wall on the west.
  // ref: SV Aug 2024 (5.56716,-0.23911 h234), (5.56702,-0.23887 h276)
  bld('w1148945654', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#7d93a6', trim: '#e8e6df', base: '#d9a75c', win: 'dark', winW: 2.0, winH: 2.0, sill: 0.3,
    module: 3.6, front: F(30), shops: true, shutters: SHUT,
    balcony: { floors: [1, 1], depth: 1.5, rail: 'bars', colour: '#2b2b2b', slab: '#d9a75c' },
    extra: {
      ground: { canopies: [
        { sides: F(30), depth: 1.4, h: 3.4, colour: '#2f4f8f', colours: ['#2f4f8f', '#3b5ea3'], slope: 0.55, finish: 'fabric' },
        { sides: F(30), depth: 1.6, h: 7.0, t: 0.4, colour: '#e8e6df' },
      ] },
      roof: { parapet: 0.5, coping: '#e8e6df' },
    } }),
  // North side: a long two-storey block of salmon render behind a compound wall (a school or offices): pilasters between
  // the bays, louvred windows in groups, a low gabled sheet roof with deep eaves at the ends.
  // ref: SV Aug 2024 (5.56718,-0.23896 h350), (5.56741,-0.23933 h67)
  bld('w746935050', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#d6a08b', trim: '#cf9883', pilasters: true, win: 'louvre', frame: '#5a4a40', winW: 1.8, winH: 1.3,
    module: 4.2, front: F(215), roof: 'gable', roofColour: '#8e9594', pitch: 0.12, eaves: 0.9 }),
  // Two storeys of cream render: upper windows behind dark iron grilles, a steel stair up the front to a brown first-floor
  // door, shops under a grey sheet awning, a thin brown roof edge.
  // ref: SV Aug 2024 (5.56706,-0.23895 h227), (5.56716,-0.23911 h234)
  bld('w1148945653', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#e2d3b0', trim: '#6e4c37', win: 'dark', bars: '#2c2c2c', winW: 1.5, winH: 1.3, module: 3.6,
    front: F(28), shops: true, shutters: SHUT, awnings: ['#9b9c97'], parapet: 0.4 }),
  // Three storeys on the corner of a lane: shops under a rusty sheet awning; a first floor of off-white render with wide
  // louvred windows behind a balcony with white rails; a top floor painted charcoal with dark glass behind a balcony of
  // dark grey panels; a deep roof slab overhanging all round.
  // ref: SV Aug 2024 (5.56696,-0.23878 h202), (5.56682,-0.23853 h270)
  {
    id: 'w1150255045', name: '', floors: 3, groundH: 3.8, floorH: 3.2,
    skin: [
      { sides: F(79, 50), floors: [0, 0], skin: shopsRow('#d9d6cf', SHUT) },
      { sides: F(79, 50), floors: [2, 2], skin: pw('#43464b', 3.4, 2.4, 1.6, glass('dark'), { frame: '#2c2e31' }) },
      { floors: [2, 2], skin: pw('#43464b', 4.5, 1.0, 1.2, glass('dark'), { frame: '#2c2e31' }) },
      { sides: F(79, 50), skin: pw('#dedbd3', 3.4, 2.2, 1.3, glass('louvre'), { louvres: 6, frame: '#cfccc4' }) },
      { skin: pw('#dedbd3', 4.5, 0.9, 1.1, glass('dark')) },
    ],
    balconies: [
      { sides: F(79, 50), floors: [1, 1], every: 1, w: 1, depth: 1.2, slab: '#cbc8c0', rail: 'bars', railColour: '#e4e3de' },
      { sides: F(79, 50), floors: [2, 2], every: 1, w: 1, depth: 1.4, slab: '#bdbab3', rail: 'solid', railColour: '#4a4d52' },
    ],
    ground: { canopies: [{ sides: F(79, 50), depth: 1.8, h: 3.3, colour: '#8f6d55', slope: 0.4, finish: 'sheet' }] },
    roof: { parapet: 0.2, coping: '#55585d', canopy: { overhang: 1.2, t: 0.35, colour: '#5d6065' } },
  },
  // Two storeys of salmon render on the other corner of the lane: big dark windows in brown frames, a breeze-block
  // balcony balustrade round the front and the lane side, a low hipped sheet roof, shops below.
  // ref: SV Aug 2024 (5.56691,-0.23870 h185), (5.56682,-0.23853 h270)
  bld('w1150255042', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#d9a68e', win: 'dark', frame: '#6b4a35', winW: 1.8, winH: 1.5, module: 3.4,
    front: F(347, 50), shops: F(347, 50), shutters: ['#2f7a4a', '#8a8780', '#b9b3a7'],
    balcony: { floors: [1, 1], depth: 1.4, rail: 'lattice', colour: '#d6a28a', slab: '#d6a28a' },
    roof: 'hip', roofColour: '#5f5752', pitch: 0.2, eaves: 0.7 }),
  // Two storeys of pink render: a balcony along the front between columns with a white breeze-block balustrade, louvred
  // and barred windows, a flat roof slab over the balcony, shops below.
  // ref: SV Aug 2024 (5.56679,-0.23844 h226), (5.56679,-0.23844 h268)
  bld('w1150255041', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#d4a797', win: 'louvre', frame: '#5a4032', winW: 1.6, winH: 1.4, module: 3.4,
    front: F(31), shops: true, shutters: SHUT,
    balcony: { floors: [1, 1], depth: 1.6, rail: 'lattice', colour: '#efece6', slab: '#d4a797' },
    extra: {
      ground: { canopies: [{ sides: F(31), depth: 1.6, h: 7.0, t: 0.35, colour: '#d4a797' }] },
      roof: { parapet: 0.3, coping: '#d4a797' },
    } }),
  // w1150255039, a small outline 40 m back from the road behind the arcaded block: nothing shows above the shops and
  // kiosks in either picture. Left to the procedural shell.
  // The arcaded block: three storeys of pale green, the two upper floors open galleries behind round arches with iron
  // railings, an outside stair at the east end, shops below, a low sheet roof behind a red-brown fascia. The arches
  // themselves cannot be drawn: square bays between piers stand for them.
  // ref: SV Aug 2024 (5.56660,-0.23812 h254), (5.56646,-0.23788 h282), (5.56670,-0.23828 h208)
  {
    id: 'w746935068', name: '', floors: 3, groundH: 3.8, floorH: 3.2,
    skin: [
      { sides: F(31), floors: [0, 0], skin: shopsRow('#dfe3cf', SHUT) },
      { sides: F(31), skin: { kind: 'frame', frame: '#cfe0b8', finish: 'render', module: 4.6, colW: 0.7, colD: 0.1, slabH: 0.45, slabD: 0.1, recess: 2.2,
        infill: pw('#a9cf8f', 4.6, 1.4, 2.1, glass('dark'), { sill: 0.2 }) } },
      { skin: pw('#a9cf8f', 4.5, 1.0, 1.1, glass('dark')) },
    ],
    balconies: [{ sides: F(31), floors: [1, 2], every: 1, w: 1, depth: 0.3, slab: '#cfe0b8', rail: 'bars', railColour: '#3a3d3a' }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#8a4a3a', wall: '#a9cf8f', pitch: 0.15, overhang: 0.6, roofOnly: true },
  },
  // Two tall storeys of white render with big yellow-framed windows (posters inside, left out), shops below, a maroon
  // hipped sheet roof with a small yellow pediment over the front.
  // ref: SV Aug 2024 (5.56660,-0.23812 h186), (5.56646,-0.23788 h266)
  bld('w1150255035', '', { floors: 2, groundH: 3.8, floorH: 3.6, wall: '#ecebe6', win: 'dark', frame: '#d6a21f', winW: 1.8, winH: 1.7, module: 3.2,
    front: F(32), shops: true, shutters: SHUT, roof: 'hip', roofColour: '#7b3a32', pitch: 0.3, eaves: 0.6 }),
  // North side: two storeys, the upper floor painted white with barred windows (the boards painted "space for rent" left
  // out), shops under blue and red awnings, and over the north-west half a third storey of bare weathered block with
  // empty openings.
  // ref: SV Aug 2024 (5.56665,-0.23810 h38), (5.56680,-0.23834 h71)
  bld('ob@-1983.4,-4762.1', '', { floors: 2, groundH: 4.0, floorH: 3.2, wall: '#e7e5df', base: '#cfc9bd', win: 'dark', bars: '#3a3a3a', winW: 1.6, winH: 1.2,
    module: 3.6, front: F(228, 50), shops: true, shutters: SHUT, awnings: ['#2f62b0', '#c9443a'], parapet: 0.9,
    extra: { parts: [{ anchor: { side: F(273), at: 0.35, w: 12, d: 14 }, floors: [2, 2],
      skin: [{ skin: pw('#8c8579', 3.6, 1.4, 1.1, HOLE, { finish: 'concrete', frame: '#8c8579' }) }],
      roof: { parapet: 0.8, coping: '#8c8579', deck: '#7f796f' } }] } }),
  // South side by the Kaneshie First footbridge: two storeys of ochre yellow, barred windows upstairs, shops under one
  // long brown sheet canopy, a low hipped sheet roof.
  // ref: SV Aug 2024 (5.56637,-0.23772 h188), (5.56622,-0.23748 h258)
  bld('w746935069', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#e3bd52', win: 'dark', bars: '#2e2e2e', frame: '#3b3b3b', winW: 1.6, winH: 1.3, module: 3.8,
    front: F(32), shops: true, shutters: SHUT, awnings: ['#8a6c55'], awningD: 2.0, roof: 'hip', roofColour: '#8a8c88', pitch: 0.12, eaves: 0.5 }),
  // Three storeys: shops; a cream first floor with big breeze-block screens; a pink top floor (its front hidden by a
  // college's billboard, drawn as the wall with windows); a low hipped sheet roof.
  // ref: SV Aug 2024 (5.56627,-0.23756 h189), (5.56613,-0.23732 h262)
  pre(bld('w746935070', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#d99aa3', win: 'dark', frame: '#f2efe8', winW: 1.3, winH: 1.3, module: 3.4,
    front: F(34), shops: true, shutters: SHUT, roof: 'hip', roofColour: '#6c6863', pitch: 0.15, eaves: 0.7 }), [
    { sides: F(34), floors: [1, 1], skin: pw('#e4d7a8', 3.4, 2.6, 1.7, glass('dark'), { frame: '#d8cc9f', bars: '#d8cc9f', sill: 0.6 }) },
    { floors: [1, 1], skin: pw('#e4d7a8', 4.5, 0.9, 1.1, glass('dark')) },
  ]),
  // North side, against the market's west end: a tall windowless block painted red, all its faces under billboards (left
  // out), a billboard frame and a water tank on the roof.
  // ref: SV Aug 2024 (5.56631,-0.23752 h44), (5.56647,-0.23780 h85)
  {
    id: 'ob@-1926.5,-4813.5', name: '', floors: 3, groundH: 4.0, floorH: 4.0,
    skin: [{ skin: { kind: 'solid', wall: '#c4473e', finish: 'render' } }],
    roof: { parapet: 0.6, coping: '#b8413a' },
  },
  // These two outlines are the yellow screen-block front of the Kaneshie Market Complex (the same height as the market),
  // which is hand-built with the market.
  skip('ob@-1920.1,-4827.1', 'part of the kaneshie market complex front (hand-built with the market)'),
  // w1150255028, 12 m behind the white block on the highway: hidden by it in both pictures. Left to the procedural shell.
  // Two storeys of dirty white render with brown-framed windows (boards for "office for rent" left out), shops behind
  // the stalls.
  // ref: SV Aug 2024 (5.56608,-0.23724 h244), (5.56627,-0.23756 h189)
  bld('w1150255031', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#e9e8e4', trim: '#dcdad4', win: 'dark', frame: '#3a3330', winW: 1.6, winH: 1.3, module: 3.8,
    front: F(31), shops: true, shutters: SHUT, parapet: 0.8 }),
  skip('ob@-1912.2,-4831.7', 'part of the kaneshie market complex front (hand-built with the market)'),
  // w1150255029, behind the salmon block: not told apart from it in any picture. Left to the procedural shell.
  // Three storeys of salmon render with deep projecting slabs: shops, a first floor of brown timber screens behind
  // railings, a second floor of windows behind a railed balcony, under a deep roof slab with a thick fascia.
  // ref: SV Aug 2024 (5.56608,-0.23724 h192), (5.56593,-0.23700 h274), (5.56608,-0.23724 h199)
  pre(bld('w1150255030', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#e2a487', trim: '#e8b398', win: 'dark', frame: '#5a3f30', winW: 1.8, winH: 1.3, module: 3.4,
    front: F(37), shops: true, shutters: SHUT, balcony: { floors: [1, 2], depth: 1.2, rail: 'bars', colour: '#c9c9c4', slab: '#e8b398' },
    extra: { roof: { parapet: 0.3, coping: '#e8b398', canopy: { overhang: 1.2, t: 0.5, colour: '#e8b398' } } } }), [
    { sides: F(37), floors: [1, 1], skin: pw('#e2a487', 3.4, 2.8, 2.0, PANEL('#6b4a30'), { sill: 0.4, frame: '#6b4a30', bars: '#5a3d27' }) },
  ]),
  // Two storeys painted all over in a betting company's green (kept, without its name): a big window behind a green
  // grille upstairs, a raised parapet in the middle, shops below.
  // ref: SV Aug 2024 (5.56593,-0.23700 h238), (5.56579,-0.23676 h282)
  bld('ob@-1899.5,-4888.5', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#2a9a76', trim: '#22a35c', win: 'dark', bars: '#1d6b4c', winW: 2.6, winH: 1.5,
    module: 4.5, front: F(31), shops: true, shutters: SHUT, parapet: 1.2 }),
  // Behind the green block and the low peach one: the top of a cream two-storey house with a brown hipped roof shows
  // over them. Low confidence.
  // ref: SV Aug 2024 (5.56589,-0.23692 h231), (5.56589,-0.23692 h224)
  kernel('w746935047', '', 2, '#e3d3b5', '#7a5a45', { roof: 'hip', pitch: 0.25, groundH: 3.2, floorH: 3.0 }),
  // A low peach two-storey between the green block and the mauve one, a small room and a terrace on its roof.
  // ref: SV Aug 2024 (5.56589,-0.23692 h224), (5.56584,-0.23684 h242)
  bld('ob@-1891.1,-4893.5', '', { floors: 2, groundH: 3.8, floorH: 3.0, wall: '#d7aa92', win: 'dark', winW: 1.4, winH: 1.2, module: 3.0, front: F(31), shops: true,
    shutters: SHUT, plant: 1, parapet: 1.0 }),
  // Three storeys: dusty mauve render with white-framed windows over shops (a pharmacy, yellow shutters at one end), a
  // steel stair up the front, the top floor darker and set back behind a terrace with red-brown railings, black water
  // tanks on the roof.
  // ref: SV Aug 2024 (5.56584,-0.23684 h242), (5.56569,-0.23659 h282)
  pre(bld('ob@-1881.6,-4899.6', '', { floors: 3, groundH: 3.8, floorH: 3.1, wall: '#b48a8b', win: 'dark', frame: '#efede8', winW: 1.3, winH: 1.3, module: 3.4,
    front: F(31), shops: true, shutters: ['#d8b13a', '#8a8580', '#3f5f8c'], plant: 2,
    extra: { tiers: [{ floors: [0, 1] }, { floors: [2, 2], cut: { side: F(31), d: 1.8, deck: '#8e877d', rail: '#7a3b30' } }] } }), [
    { floors: [2, 2], skin: pw('#7d5b57', 3.4, 1.2, 1.2, glass('dark'), { frame: '#efede8' }) },
  ]),
  // w276981508, the Kaneshie Market Complex: hand-built elsewhere, not in this batch.
  // South of the highway opposite the market: an open market of stalls, umbrellas and small kiosks, taken by the height
  // data for one 60 m building.
  skip('ob@-1850.4,-4926.1', 'open market stalls and umbrellas, not one building'),
  // At the foot of the Kaneshie Second footbridge: five storeys of ochre render. Shops on the ground floor and behind
  // railed galleries on the first and second floors (roller shutters, glazed fronts), ochre columns, windows in brown
  // bays above with a few small balconies, a billboard across the top (left out). A guest house's board hangs on it.
  // ref: SV Aug 2024 (5.56540,-0.23612 h185), (5.56526,-0.23588 h240)
  {
    id: 'ob@-1796.2,-4967.8', name: '', floors: 5, groundH: 4.2, floorH: 3.3,
    skin: [
      { sides: F(31), floors: [0, 0], skin: shopsRow('#dcc07f', ['#c9cbcc', '#a9acad', '#7a7d80'], { openH: 3.2, glazed: 0.3 }) },
      { sides: F(31), floors: [1, 2], skin: shopsRow('#dcc07f', ['#c9cbcc', '#a9acad', '#7a7d80'], { openH: 2.5, closed: 0.4, glazed: 0.35 }) },
      { sides: F(31), skin: pw('#e3c785', 3.0, 1.4, 1.5, glass('dark'), { frame: '#5e3e33', surround: { w: 0.15, d: 0.08, colour: '#7a5446' } }) },
      { skin: pw('#e3c785', 4.5, 1.2, 1.2, glass('dark'), { frame: '#5e3e33' }) },
    ],
    balconies: [
      { sides: F(31), floors: [1, 2], every: 1, w: 1, depth: 1.5, slab: '#d9be86', rail: 'bars', railColour: '#d0d2d0' },
      { sides: F(31), floors: [3, 3], every: 3, w: 1, depth: 1.0, slab: '#d9be86', rail: 'bars', railColour: '#d0d2d0' },
    ],
    roof: { parapet: 1.2, coping: '#d9be86' },
  },
  // An unfinished four-storey block: the west half an open concrete frame with some block infill, the east half
  // plastered grey with small openings and a balcony with a lattice rail, shops on the ground floor, a dark hipped sheet
  // roof already on.
  // ref: SV Aug 2024 (5.56507,-0.23556 h196), (5.56521,-0.23580 h163)
  {
    id: 'ob@-1742.5,-5007.8', name: '', floors: 4, groundH: 3.8, floorH: 3.1,
    skin: [
      { sides: F(31), floors: [0, 0], skin: shopsRow('#b3ab9e', SHUT) },
      { sides: F(31), skin: { kind: 'frame', frame: '#a8a196', finish: 'concrete', module: 4.0, colW: 0.4, colD: 0.1, slabH: 0.35, slabD: 0.1, recess: 2.0,
        infill: pw('#8f897f', 4.0, 2.6, 1.8, HOLE, { finish: 'concrete', frame: '#8f897f', sill: 0.6 }) } },
      { skin: pw('#b3ab9e', 4.0, 1.0, 1.0, HOLE, { finish: 'concrete', frame: '#5d5a55', sill: 1.0 }) },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#5f615f', wall: '#b3ab9e', pitch: 0.3, overhang: 0.6, roofOnly: true },
  },
  // Set back behind the stalls, its narrow end to the road: three storeys of pale blue render, dark windows in white
  // frames, a terracotta hipped sheet roof, a dark canopy over the ground floor.
  // ref: SV Aug 2024 (5.56502,-0.23548 h205)
  bld('w746935045', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#a8cfe1', win: 'dark', frame: '#f0f0ee', winW: 1.2, winH: 1.4, module: 3.0, front: F(33),
    canopy: { depth: 2.0, colour: '#5a4a40' }, roof: 'hip', roofColour: '#b4574a', pitch: 0.25, eaves: 0.6 }),
  // The Fidelity Bank branch (its name is on the fascia; the bank's logo is left out): two tall storeys, a glazed banking
  // hall under a front of dark grey cladding, a white block with windows on the west, an orange portal frame over the
  // entrance end (the bank's colour, kept).
  // ref: SV Aug 2024 (5.56481,-0.23515 h211), (5.56470,-0.23498 h251)
  {
    id: 'ob@-1703.1,-5029.9', name: 'Fidelity Bank, Kaneshie', floors: 2, groundH: 4.5, floorH: 4.0,
    skin: [
      { sides: F(31), floors: [0, 0], skin: { kind: 'curtain', module: 2.0, mullion: '#3d3f42', glass: glass('clear', { lit: 'always' }) } },
      { sides: F(31), skin: { kind: 'solid', wall: '#3f4247', finish: 'acp', panel: [1.2, 4.0], joint: '#2e3033' } },
      { skin: pw('#eeeeec', 3.0, 1.6, 1.2, glass('dark'), { finish: 'acp', frame: '#3d3f42' }) },
    ],
    ground: { canopies: [{ sides: F(31), at: 0.75, w: 8, depth: 1.5, h: 4.2, t: 0.5, colour: '#e8641e' }] },
    roof: { parapet: 1.0, coping: '#3f4247' },
  },
  // Behind the lock-ups at the corner: the upper floor and roof of a cream two-storey house with a terracotta hipped
  // sheet roof.
  // ref: SV Aug 2024 (5.56458,-0.23479 h220)
  kernel('ob@-1667.1,-5050.8', '', 2, '#e1cfa8', '#b9573f', { roof: 'hip', pitch: 0.3, groundH: 3.2, floorH: 3.0 }),
];
