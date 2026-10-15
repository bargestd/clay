// Guggisberg Avenue from Korle Bu east to the Korle Lagoon bridge, and Ring Road West north of it, the low frontage
// (kiosks, stalls, lock-ups, one- and two-storey shops within 12 m of the road), batch low2 (the route streets). Street
// View look-only, Aug and Sept 2024. Written from the batch file. Brands, signs, billboards and painted adverts are left
// out; the walls under them are drawn. Nearly all of these are drawn by the kernel; `bld` only where a row of shops,
// an awning or a balcony is what the front shows.
import { bld, kernel, skip } from '../kit';
import type { HeroSpec } from '../types';

export const specs: HeroSpec[] = [
  // ---- Guggisberg Avenue, south side, from 56 Guggisberg Avenue east

  // In front of 56 Guggisberg Avenue (the three-storey block, authored in korleBuRrw4): the paved forecourt where cars
  // park, nothing built on it. ref: SV Aug 2024 (5.53579,-0.22836 h206), (5.53584,-0.22816 h243)
  skip('w882028281', 'the paved forecourt in front of 56 Guggisberg Avenue, cars parked, no building'),
  // East of it, against the block's side: a cluster of one-storey stalls and shops (a timber shop under a pink signboard,
  // a white-walled shop behind goods on display) under low rusty sheet lean-to roofs.
  // ref: SV Aug 2024 (5.53582,-0.22826 h186), (5.53588,-0.22798 h237)
  kernel('w882028280', '', 1, '#d4cbbd', '#7b5c46', { roof: 'skillion', groundH: 3.0, pitch: 0.1, eaves: 0.8 }),
  // A pale green kiosk under a low grey sheet gable, a stall under a navy awning beside it.
  // ref: SV Aug 2024 (5.53584,-0.22816 h192), (5.53588,-0.22798 h242)
  kernel('w882028279', '', 1, '#a8c8a2', '#8f8d86', { roof: 'gable', groundH: 2.8, pitch: 0.2, eaves: 0.5 }),
  // Opposite the SYNLAB block: a kiosk shop of light blue boards, open front, beside a rust-red timber shop with its
  // shutters closed, both under one grey sheet lean-to roof. ref: SV Aug 2024 (5.53597,-0.22756 h167), (5.53601,-0.22737 h242)
  kernel('w1297342369', '', 1, '#6187ad', '#8c8a84', { roof: 'skillion', groundH: 3.0, pitch: 0.1, eaves: 0.7 }),
  // A pinkish timber shack under a rusty sheet gable, a provisions stall under a brown awning at its east end.
  // ref: SV Aug 2024 (5.53603,-0.22727 h179), (5.53609,-0.22700 h234)
  kernel('w1297342363', '', 1, '#c6a796', '#7a5a45', { roof: 'gable', groundH: 2.9, pitch: 0.25, eaves: 0.5 }),
  // A narrow shop painted dark green, its green sheet canopy out to the pavement on posts.
  // ref: SV Aug 2024 (5.53599,-0.22746 h157), (5.53605,-0.22719 h240)
  kernel('w1297342368', '', 1, '#3e8a63', '#3d7d6c', { roof: 'skillion', groundH: 3.0, pitch: 0.08, eaves: 0.8 }),
  // A narrow kiosk painted purple, its flat grey sheet roof out over the front on purple posts (white fascia).
  // ref: SV Aug 2024 (5.53601,-0.22737 h157), (5.53607,-0.22710 h240)
  kernel('w1297342367', '', 1, '#6c4f9e', '#9c9b96', { roof: 'skillion', groundH: 3.0, pitch: 0.06, eaves: 0.8 }),
  // West of the pink three-storey block (Chris Obimaco): a row of stalls, a shop roofed in white sheet, a shop behind
  // fabrics hung under a sheet awning, under low grey sheet roofs. ref: SV Aug 2024 (5.53609,-0.22700 h183),
  // (5.53614,-0.22673 h234)
  kernel('w1297342339', '', 1, '#d8d3c8', '#8d8a83', { roof: 'skillion', groundH: 3.2, pitch: 0.1, eaves: 0.7 }),
  // A pharmacy in a timber-framed glass pavilion, its blue sheet gable end to the avenue over a white fascia board, the
  // roof carried on over a stall of buckets beside it. The kernel drew it as a blind brown box, so the front is glazed.
  // ref: SV Aug 2024 (5.53611,-0.22691 h144), (5.53612,-0.22681 h147)
  bld('w1297342342', '', {
    floors: 1, groundH: 3.0, wall: '#6f5c48', win: 'clear', winW: 1.4, winH: 1.6, module: 2.0, frame: '#5a4a3a', front: { facing: 348 },
    shops: true, shopModule: 2.2, shopsClosed: 0, shopsGlazed: 1, roof: 'gable', roofColour: '#4c77b0', pitch: 0.3, eaves: 0.6,
  }),
  // In front of the pink two-storey house: low stalls and a shop with a yellow signboard under flat sheet roofs, umbrellas
  // and a green sheet canopy at the side. ref: SV Aug 2024 (5.53612,-0.22681 h147), (5.53609,-0.22700 h96)
  kernel('ob@-743.8,-8183.9', '', 1, '#c8c2b4', '#857a6c', { roof: 'skillion', groundH: 2.9, pitch: 0.08, eaves: 0.6 }),

  // ---- Guggisberg Avenue, south side, 1 Guggisberg Avenue to the lagoon

  // A long old single-storey row of shops under a deep-eaved hipped roof of dark grey-brown sheet: a pharmacy, glazed
  // and shuttered shops behind a green sheet awning in the middle, blue-painted shops at the east end.
  // ref: SV Aug 2024 (5.53642,-0.22554 h127), (5.53647,-0.22527 h202)
  bld('w1297342457', '', {
    floors: 1, groundH: 3.6, wall: '#e3ded2', win: 'clear', front: { facing: 348 }, shops: true, shopModule: 3.4,
    shutters: ['#3f77b4', '#cfccc4'], shopsGlazed: 0.3, awnings: ['#3d8a5a'], awningD: 1.6,
    roof: 'hip', roofColour: '#625a52', pitch: 0.3, eaves: 0.8,
  }),
  // Under the avenue's big trees: an old single-storey building under a grey sheet pyramid roof, shops along its front
  // (a medical laboratory, a glazed shop, a stall) under a flat sheet canopy, the walls salmon-painted with a stone dado.
  // ref: SV Aug 2024 (5.53655,-0.22487 h188), (5.53662,-0.22455 h229)
  bld('w769807520', '', {
    floors: 1, groundH: 3.4, wall: '#d9a383', win: 'clear', front: { facing: 348 }, shops: true, shopModule: 3.4,
    shutters: ['#5a6f7e'], shopsGlazed: 0.35, canopy: { depth: 1.8, colour: '#dcd8cf' },
    roof: 'hip', roofColour: '#8f8c86', pitch: 0.3, eaves: 0.6,
  }),
  // A narrow two-storey block of white render, end-on to the avenue (22 m deep, 7 m wide): a raised entrance up a
  // flight of steps under a small pediment, grilled windows down the long side, a low grey sheet gable roof.
  // ref: SV Aug 2024 (5.53658,-0.22475 h178), (5.53660,-0.22447 h227)
  kernel('w769807519', '', 2, '#e7e5df', '#8f8e89', { roof: 'gable', groundH: 3.2, floorH: 3.0, pitch: 0.15 }),
  // A kiosk with a glazed top half (shelves of goods behind it), green-painted below with a yellow band, a red-brown
  // fascia, a flat sheet roof. ref: SV Aug 2024 (5.53660,-0.22465 h154), (5.53665,-0.22439 h232)
  kernel('w1297342022', '', 1, '#4b8a4c', '#8e8b85', { roof: 'flat', groundH: 2.8 }),
  // Muriel Hairline (its name on its signboard): a small salon of blue-painted walls, a glazed front, a flat sheet roof.
  // ref: SV Aug 2024 (5.53662,-0.22455 h158), (5.53667,-0.22430 h236)
  kernel('w769807518', 'Muriel Hairline', 1, '#4a74a8', '#8d8b86', { roof: 'flat', groundH: 3.0 }),
  // Two storeys: the ground floor painted turquoise (green doors, a glazed door), the upper floor peach with a balcony
  // of black steel railings and an outside steel stair at the east end, a low blue-grey sheet gable with a blue fascia.
  // ref: SV Aug 2024 (5.53665,-0.22439 h182), (5.53672,-0.22411 h233)
  bld('w769807516', '', {
    floors: 2, groundH: 3.2, floorH: 3.0, wall: '#e8cfae', base: '#72c0b0', win: 'clear', winW: 1.3, winH: 1.3, module: 3.0,
    frame: '#3e4a6a', front: { facing: 345 }, shops: true, shopModule: 3.0, shutters: ['#2f6b4f'], shopsClosed: 0.6, shopsGlazed: 0.2,
    balcony: { floors: [1, 1], every: 4, w: 2, depth: 1.2, rail: 'bars', colour: '#2b2c2e', slab: '#d8c2a2' },
    roof: 'gable', roofColour: '#55708f', pitch: 0.15, eaves: 0.5,
  }),
  // A red two-storey restaurant with its gable end to the avenue: two wide white-framed louvred windows upstairs, a red
  // awning over the glazed ground floor (pale grey walls), red barge boards. OSM's one storey and lean-to roof are stale.
  // ref: SV Aug 2024 (5.53665,-0.22439 h152), (5.53672,-0.22411 h232)
  bld('w769807515', '', {
    floors: 2, groundH: 3.3, floorH: 3.0, wall: '#c8292f', base: '#d2cfc9', trim: '#ebe9e4', win: 'louvre', winW: 2.4, winH: 1.5,
    module: 3.6, frame: '#ecebe7', front: { facing: 348 }, shops: true, shopModule: 3.6, shopsClosed: 0, shopsGlazed: 0.7,
    awnings: ['#d33a30'], awningD: 1.2, roof: 'gable', roofColour: '#8c3f36', pitch: 0.35, eaves: 0.7,
  }),
  // A white box kiosk with windows all round under a yellow fascia, beside a provisions stall under a blue tarp; a flat
  // grey sheet roof. ref: SV Aug 2024 (5.53669,-0.22422 h182), (5.53674,-0.22401 h239)
  kernel('ob@-469.0,-8125.3', '', 1, '#e2e0d8', '#8f8d88', { roof: 'skillion', groundH: 2.8, pitch: 0.06, eaves: 0.5 }),
  // Two lock-ups under one grey sheet roof: a boutique with a glazed front, and a shop painted green behind green steel
  // grille doors. ref: SV Aug 2024 (5.53672,-0.22411 h181), (5.53678,-0.22382 h237)
  kernel('w769807513', '', 1, '#3a8c56', '#8e8c87', { roof: 'skillion', groundH: 3.0, pitch: 0.1, eaves: 0.5 }),
  // West Point Chemists (its name on its signboards): a small white pharmacy behind steel grille doors, its grey sheet
  // gable end to the avenue over a porch. ref: SV Aug 2024 (5.53672,-0.22411 h159), (5.53678,-0.22382 h235)
  kernel('w769807512', 'West Point Chemists', 1, '#e6e4dc', '#8e8f8c', { roof: 'gable', groundH: 3.0, pitch: 0.3, eaves: 0.6 }),
  // A white shop with blue frames and a glazed display front, a low grey sheet roof with a blue fascia.
  // ref: SV Aug 2024 (5.53674,-0.22401 h178), (5.53680,-0.22373 h237)
  kernel('w769807511', '', 1, '#e4e3de', '#8d8f92', { roof: 'gable', groundH: 3.0, pitch: 0.15, eaves: 0.5 }),
  // Health Light Pharmacy (its name on the fascia): two storeys of cream render, a glazed pharmacy front below, two
  // wide windows behind white grilles above, a low grey sheet roof with a dark fascia.
  // ref: SV Aug 2024 (5.53678,-0.22382 h182), (5.53683,-0.22355 h238)
  bld('w769807508', 'Health Light Pharmacy', {
    floors: 2, groundH: 3.6, floorH: 3.1, wall: '#e5dcc3', win: 'clear', winW: 2.2, winH: 1.7, module: 3.1, frame: '#e8e8e4',
    bars: '#ecece8', front: { facing: 346 }, shops: true, shopModule: 3.1, shopsClosed: 0, shopsGlazed: 0.9,
    roof: 'hip', roofColour: '#8b8a86', pitch: 0.18, eaves: 0.5,
  }),
  // Direct Pharmacy (its name in big letters across the front): two storeys, salmon render above a ground floor of white
  // aluminium-framed glazed doors, a band of white-grilled windows upstairs, a flat roof behind a parapet.
  // ref: SV Aug 2024 (5.53678,-0.22382 h143), (5.53683,-0.22355 h230)
  bld('w769807507', 'Direct Pharmacy', {
    floors: 2, groundH: 3.6, floorH: 3.1, wall: '#e09f86', base: '#ece9e3', win: 'clear', winW: 1.8, winH: 1.1, module: 2.6,
    frame: '#eeeeea', bars: '#efefec', front: { facing: 348 }, shops: true, shopModule: 2.6, shopsClosed: 0, shopsGlazed: 0.9,
  }),

  // ---- Ring Road West at the lagoon bridge and Guggisberg Avenue east of the lagoon

  // On the grass verge by the bridge: billboards on steel frames and a concrete slab, nothing built.
  // ref: SV Aug 2024 (5.53696,-0.22174 h253)
  skip('ob@-206.4,-8083.2', 'billboards on steel frames on the grass verge, no building'),
  // One of a row of small timber kiosks against a compound wall: white-painted boards (the painted lottery adverts left
  // out), a rusty sheet lean-to roof. ref: SV Sept 2024 (5.53795,-0.21792 h172), (5.53789,-0.21824 h98)
  kernel('w1290450627', '', 1, '#e2ddd2', '#8a6f58', { roof: 'skillion', groundH: 2.6, pitch: 0.12, eaves: 0.4 }),
  // Beside the yellow steel gate: a small shed of bare grey plaster (the painted advert on it left out), a grey sheet
  // lean-to roof. ref: SV Sept 2024 (5.53806,-0.21794 h360), (5.53801,-0.21814 h62)
  kernel('w1290395832', '', 1, '#c2b9a6', '#7d7a72', { roof: 'skillion', groundH: 2.8, pitch: 0.1, eaves: 0.4 }),

  // ---- Ring Road West, west side, north of the lagoon

  // A timber box kiosk of grey-white boards, painted black below, a flat sheet roof, at the coffin-makers' sheds.
  // ref: SV Aug 2024 (5.55165,-0.23042 h238), (5.55148,-0.23023 h310)
  kernel('w1286921685', '', 1, '#d5d2ca', '#8b8984', { roof: 'flat', groundH: 2.6 }),
  // w1286923721 and w1286927632, two kiosks further north: their Street View captures did not load and no neighbour's
  // picture shows them. Left to the shell.

  // OSM's "livestock" building: an open cattle kraal of timber-fenced pens and tarp shelters on bare ground, cattle,
  // donkeys and horses among dead trees. Nothing with walls or a roof. ref: SV Aug 2024 (5.55265,-0.23076 h64),
  // (5.55284,-0.23085 h125)
  skip('w1286927627', 'an open cattle kraal of timber-fenced pens and tarp shelters, no building'),
  // At the coffin-makers: an open timber shed on posts under a rusty sheet roof, coffins and a work table under it.
  // Seen only at the edge of two neighbours' pictures, so low confidence. ref: SV Aug 2024 (5.55308,-0.23108 h287),
  // (5.55308,-0.23108 h284)
  { id: 'w1290465410', floors: 1, groundH: 2.6,
    skin: [{ skin: { kind: 'open', module: 3.0, colW: 0.15, colour: '#6e5a46', fascia: 0.25, fasciaColour: '#7c5f47' } }],
    roof: { parapet: 0, deck: '#7a5944' } },
  // In front of G&J Technical Services: a white timber box kiosk with a pale sheet roof overhanging its front.
  // Seen from the neighbours' pictures only. ref: SV Aug 2024 (5.55355,-0.23129 h283), (5.55355,-0.23129 h275)
  kernel('w1291988569', '', 1, '#ddd8cc', '#a39c8e', { roof: 'skillion', groundH: 2.8, pitch: 0.06, eaves: 0.6 }),
  // Behind it: a timber stall hung with clothes under a grey sheet roof (only its front made out).
  // ref: SV Aug 2024 (5.55355,-0.23129 h283)
  kernel('w1291988570', '', 1, '#9a8c7a', '#8a8782', { roof: 'skillion', groundH: 2.6, pitch: 0.08, eaves: 0.4 }),
  // w1291988568, the kiosk beside it: hidden by a lorry in both neighbours' pictures, its own captures did not load.
  // Left to the shell.

  // w1293698157, w1293698160 to w1293698164, w1293698167, w1299595614 and w1299595615: a cluster of nine small kiosks on
  // Ring Road West further north. Their Street View captures did not load and no other picture looks at them. Left to
  // the shell.
];
