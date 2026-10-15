// Guggisberg Avenue at Korle Bu and Mamprobi, the low frontage 1 (kiosks, sheds, one- and two-storey shops within 12 m
// of the road), from the EP church school at Eduardo Road east to the Total station by the hospital (the route streets).
// Street View look-only, Aug 2024. Written from the batch file. Brands, banners, shop signs and painted adverts are left
// out; the wall under them is drawn. Cheap kernel shells for the kiosks, sheds and plain houses; the shop rows, the
// balconies and the roofs on posts are authored.
// Not drawn from a spec (the procedural shell stays): w1010261892, behind the frontage west of the uniCredit office, with
// no Street View of its own and not made out from its neighbours' views. Left out: w1010503617, an outline traced across
// the road's centre line in front of the stone-clad shops, which the pack does not draw.
import { bld, kernel, skip } from '../kit';
import type { HeroSpec } from '../types';

export const specs: HeroSpec[] = [
  // ---- Mamprobi, north side, west of Eduardo Road

  // A row of one-storey shops with open fronts under salmon-red awnings, low sheet roofs behind (no Street View of its
  // own; seen 45 m off in its neighbour's view, so low confidence). ref: SV Aug 2024 (5.53393,-0.23969 h322)
  bld('ob@-2214.9,-8392.0', '', { floors: 1, groundH: 3.2, wall: '#d6cfc2', front: { facing: 189 }, shops: true, shopModule: 3.2,
    shopsClosed: 0.3, shopsGlazed: 0, awnings: ['#c8584a'], roof: 'skillion', roofColour: '#8a6b55', pitch: 0.08, eaves: 0.5 }),
  // One storey: a flat-roofed front of raw grey render with a steel gate (a mural on it left out), rusty sheet roofs
  // behind; a hair salon under a pink tarpaulin on its pavement. ref: SV Aug 2024 (5.53402,-0.23996 h38), (5.53393,-0.23969 h322)
  kernel('ob@-2201.7,-8391.5', '', 1, '#a7a399', '#8a5f45', { roof: 'skillion', pitch: 0.08, groundH: 3.2, eaves: 0.4 }),
  // A one-storey house of pink render behind a pink wall: wide openings with dark green grilles, a thin slab projecting
  // over the front, and a tall parapet of pink piers and white breeze-block panels round its flat roof.
  // ref: SV Aug 2024 (5.53396,-0.23977 h38), (5.53389,-0.23953 h323)
  bld('ob@-2181.6,-8396.6', '', { floors: 1, groundH: 3.4, wall: '#dda6a8', trim: '#ece2dc', win: 'dark', frame: '#2f5a48', winW: 1.8, winH: 1.4,
    module: 3.4, front: { facing: 194 }, canopy: { depth: 0.5, colour: '#dda6a8' }, parapet: 1.1 }),
  // Two storeys of beige-tan render under a gabled roof of green-edged sheet, its gable ends east and west; green-framed
  // windows upstairs, a church hall upstairs reached by an outside stair with white rails on the east end; a pharmacy
  // and shops of white render below under blue awnings. ref: SV Aug 2024 (5.53391,-0.23961 h48), (5.53384,-0.23936 h306)
  bld('ob@-2167.4,-8409.8', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#cdb89a', base: '#e9e7e2', win: 'clear', frame: '#3f7d5a',
    winW: 1.3, winH: 1.3, module: 3.0, front: { facing: 191 }, shops: true, shopsClosed: 0.2, shopsGlazed: 0.5, awnings: ['#2f62b0'],
    roof: 'gable', roofColour: '#6f8f74', pitch: 0.25, eaves: 0.5 }),
  // A one-storey house of cream-yellow render behind a breeze-block wall, under a hipped roof of grey, rust-streaked
  // sheet. ref: SV Aug 2024 (5.53376,-0.23908 h357), (5.53384,-0.23936 h306)
  kernel('ob@-2118.9,-8421.4', '', 1, '#e2cf8f', '#8c7a68', { roof: 'hip', pitch: 0.25, groundH: 3.2, eaves: 0.5 }),

  // ---- Mamprobi, south side, at Eduardo Road

  // The EP church school's security post at its gate: one storey of cream render, its gable end to the street with
  // white bargeboards, a blue steel door and a grilled window. ref: SV Aug 2024 (5.53367,-0.23877 h201), (5.53364,-0.23852 h262)
  kernel('ob@-2088.0,-8453.7', '', 1, '#ecd49a', '#cfc9b8', { roof: 'gable', pitch: 0.35, groundH: 2.8, eaves: 0.5 }),

  // ---- Mamprobi, north side, east of Eduardo Road

  // A salon in a shed of weathered planks under a low rusty gabled sheet roof (its posters left out).
  // ref: SV Aug 2024 (5.53370,-0.23887 h26), (5.53364,-0.23860 h304)
  kernel('ob@-2085.3,-8431.5', '', 1, '#8b7d6b', '#9b6347', { roof: 'gable', pitch: 0.15, groundH: 2.8, eaves: 0.5 }),
  // A one-storey shop painted red with a white fascia band and white grilles, under a low lean-to of pale grey-green
  // sheet. ref: SV Aug 2024 (5.53367,-0.23877 h30), (5.53364,-0.23852 h304)
  kernel('ob@-2080.4,-8432.5', '', 1, '#b8382f', '#a7b2aa', { roof: 'skillion', pitch: 0.08, groundH: 3.0, eaves: 0.5 }),
  // A kiosk walled in green-painted corrugated sheet, a dark rusty lean-to roof reaching out over its front.
  // ref: SV Aug 2024 (5.53364,-0.23860 h357), (5.53364,-0.23834 h286)
  kernel('ob@-2062.2,-8438.2', '', 1, '#4f9a80', '#6b5546', { roof: 'skillion', pitch: 0.08, groundH: 2.6, eaves: 0.6, wallMat: 'metal' }),
  // One storey of cream-pink render with a big maroon steel door, a low brown sheet roof with a dark fascia.
  // ref: SV Aug 2024 (5.53364,-0.23852 h357), (5.53365,-0.23825 h287)
  kernel('ob@-2057.1,-8436.9', '', 1, '#e9d2c3', '#6e5446', { roof: 'hip', pitch: 0.15, groundH: 3.0, eaves: 0.5 }),
  // A provisions shop with an open front at the street end of a long one-storey white building, under a lean-to of
  // grey corrugated sheet. ref: SV Aug 2024 (5.53364,-0.23852 h7), (5.53365,-0.23825 h294)
  kernel('ob@-2047.8,-8432.4', '', 1, '#e6e4de', '#9c9e9b', { roof: 'skillion', pitch: 0.1, groundH: 3.0, eaves: 0.6 }),
  // Behind a white wall with breeze-block vents: one-storey white buildings under hipped grey sheet roofs, stalls with
  // rusty roofs along the street. ref: SV Aug 2024 (5.53364,-0.23834 h12), (5.53368,-0.23807 h296)
  kernel('ob@-2024.9,-8428.3', '', 1, '#e8e6e0', '#8d8a84', { roof: 'hip', pitch: 0.25, groundH: 3.2, eaves: 0.5 }),
  // Two storeys of tan render under a low hipped roof of pale grey sheet with deep eaves: green-framed windows upstairs,
  // each with a shallow balcony walled in white breeze-block; a brown steel gate and stalls under umbrellas below.
  // ref: SV Aug 2024 (5.53370,-0.23799 h313), (5.53374,-0.23776 h275)
  bld('ob@-2005.4,-8431.7', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#c3a685', trim: '#e6e1d6', win: 'dark', frame: '#3f7d5a',
    winW: 1.3, winH: 1.3, module: 3.2, front: { facing: 172 },
    balcony: { floors: [1, 1], every: 2, w: 1, depth: 0.6, rail: 'lattice', colour: '#e6e1d6', slab: '#d8d2c6' },
    roof: 'hip', roofColour: '#a9aaa6', pitch: 0.18, eaves: 0.7 }),

  // ---- Mamprobi, south side, the post office car park

  // A red fabric party tent on poles in the car park east of the post office. ref: SV Aug 2024 (5.53380,-0.23747 h161)
  skip('ob@-1931.5,-8442.3', 'a party tent in the post office car park, not a building'),
  // Parked cars on the open car park beside the post office, no building. ref: SV Aug 2024 (5.53382,-0.23737 h155)
  skip('ob@-1917.0,-8437.9', 'the open car park beside the post office, no building'),

  // ---- Mamprobi, north side, Eduardo Road to the uniCredit office

  // Two storeys of white render with a flat roof behind a parapet: maroon-framed windows with grilles (big church
  // banners left out); an electronics shop under a lean-to of grey sheet on timber posts below, and a phone shop with a
  // blue sheet canopy. ref: SV Aug 2024 (5.53392,-0.23699 h327), (5.53397,-0.23672 h281)
  bld('ob@-1894.1,-8406.2', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#e8e6e0', win: 'dark', frame: '#9a4a55', winW: 1.4, winH: 1.3,
    module: 3.2, front: { facing: 171 }, shops: true, shopsClosed: 0.2, shopsGlazed: 0.1, parapet: 0.8,
    extra: { ground: { canopies: [{ sides: { facing: 171 }, depth: 2.0, h: 2.9, colour: '#8f8a80', slope: 0.3, finish: 'sheet', posts: true }] } } }),
  // One storey clad in maroon-brown tiles, big maroon steel doors over tiled steps, a band of grey render above as the
  // parapet (no Street View of its own; seen 13 m off in its neighbour's). ref: SV Aug 2024 (5.53397,-0.23672 h281)
  bld('ob@-1864.8,-8401.1', '', { floors: 1, groundH: 3.6, wall: '#6b3a36', finish: 'tile', trim: '#aaa59b', front: { facing: 169 },
    shops: true, shopModule: 3.4, shutters: ['#6a2f2c'], shopsClosed: 0.9, shopsGlazed: 0, parapet: 1.0 }),
  // A kiosk of blue-painted corrugated sheet in front of the uniCredit office's white wall: white-framed display windows,
  // a flat sheet roof with a white fascia. ref: SV Aug 2024 (5.53412,-0.23593 h157), (5.53416,-0.23573 h238)
  kernel('ob@-1764.7,-8403.8', '', 1, '#2d4f9a', '#c9c9c4', { roof: 'flat', groundH: 2.6, wallMat: 'metal' }),

  // ---- Korle Bu, south side, Wetse Kojo Road to the fire station

  // A laundry kiosk: yellow-painted walls and folding doors, a green fascia band over its glazed front, a lean-to of red
  // sheet. ref: SV Aug 2024 (5.53431,-0.23498 h156), (5.53436,-0.23475 h239)
  kernel('ob@-1658.3,-8380.5', '', 1, '#e1b52f', '#a8574a', { roof: 'skillion', pitch: 0.08, groundH: 2.8, eaves: 0.6 }),
  // Not a low building: four storeys of bare grey concrete block, white-framed windows down its long east side, a
  // balcony with black railings on the upper floors of its narrow street end; a ground floor clad in brown-orange tiles
  // with a brown steel garage door and a shop under red-brown shutters. ref: SV Aug 2024 (5.53441,-0.23455 h159),
  // (5.53448,-0.23429 h226)
  bld('w1297368408', '', { floors: 4, groundH: 3.6, floorH: 3.1, wall: '#aaa69c', finish: 'concrete', base: '#a8673f', win: 'clear', frame: '#e8e8e4',
    winW: 1.2, winH: 1.2, module: 2.8, front: { facing: 351 }, shops: true, shopModule: 2.8, shutters: ['#6e3b2c'], shopsClosed: 0.7, shopsGlazed: 0,
    balcony: { floors: [1, 2], every: 2, w: 2, depth: 1.0, rail: 'bars', colour: '#222222', slab: '#9a968d' }, parapet: 0.6 }),
  // Sun shades of blue fabric on red steel posts over the forecourt in front of the yellow block next door (no Street
  // View of its own; seen in its neighbour's). ref: SV Aug 2024 (5.53448,-0.23429 h226)
  { id: 'ob@-1596.5,-8368.7', floors: 1, groundH: 2.8,
    skin: [{ skin: { kind: 'open', module: 4.2, colW: 0.1, colour: '#b33a2c', fascia: 0.35, fasciaColour: '#2f62b0' } }],
    roof: { parapet: 0, deck: '#2f62b0' } },
  // Two storeys: the upper floor of pale render behind a balcony along the whole front with white concrete balusters and
  // a dark handrail, white-grilled windows, a low hipped roof of grey sheet; a row of glazed shopfronts in gold aluminium
  // frames and grille gates below, under a lean-to of grey-brown sheet. ref: SV Aug 2024 (5.53454,-0.23400 h134),
  // (5.53460,-0.23375 h227)
  bld('ob@-1543.0,-8355.8', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#e2e2da', win: 'dark', frame: '#e8e8e4', winW: 1.6, winH: 1.3,
    module: 3.2, front: { facing: 348 }, shops: true, shopModule: 3.0, shopsClosed: 0.1, shopsGlazed: 0.7,
    balcony: { floors: [1, 1], every: 4, w: 4, depth: 1.4, rail: 'bars', colour: '#ecebe6', slab: '#d9d6cc' },
    roof: 'hip', roofColour: '#8f8e88', pitch: 0.18, eaves: 0.7,
    extra: { ground: { canopies: [{ sides: { facing: 348 }, depth: 1.8, h: 3.1, colour: '#857b6e', slope: 0.35, finish: 'sheet' }] } } }),
  // A row of one-storey shops of cream render: white steel grilles over glazed fronts, concertina gates, an open
  // provisions shop, sign boards along the fascia (left out), low lean-to roofs of dark sheet.
  // ref: SV Aug 2024 (5.53462,-0.23366 h139), (5.53466,-0.23345 h222)
  bld('w1297368401', '', { floors: 1, groundH: 3.4, wall: '#e3ded2', front: { facing: 348 }, shops: true, shopModule: 3.2, shopsClosed: 0.2,
    shopsGlazed: 0.5, shutters: ['#ecebe6', '#8d9094'], roof: 'skillion', roofColour: '#6f6a62', pitch: 0.08, eaves: 0.6 }),
  // The west end of a timber chop bar: dark timber walls (painted menu panels left out), a roof deck above behind a
  // timber balustrade, under a red sheet roof on posts. ref: SV Aug 2024 (5.53474,-0.23308 h160), (5.53468,-0.23335 h98)
  { id: 'ob@-1443.7,-8332.4', floors: 1, groundH: 3.0,
    skin: [{ skin: { kind: 'solid', wall: '#4b3b2f', finish: 'render' } }],
    roof: { parapet: 1.0, coping: '#5a4636', deck: '#7a6a58', canopy: { overhang: 1.0, t: 0.15, colour: '#c25a45', h: 2.8 } } },
  // A block of one-storey shops at the corner of Wetse Kojo Road, yellow and cream walls under low rusty and grey sheet
  // roofs, a stationery kiosk with a blue sheet canopy at its front. ref: SV Aug 2024 (5.53475,-0.23292 h147),
  // (5.53482,-0.23269 h219)
  kernel('ob@-1420.4,-8333.6', '', 1, '#d2bd7e', '#86705e', { roof: 'hip', pitch: 0.15, groundH: 3.0, eaves: 0.6 }),
  // A one-storey shop of white render, its glazed front behind white steel grilles, a low roof of rusty and grey
  // corrugated sheet (the big sign board on it left out). ref: SV Aug 2024 (5.53482,-0.23269 h181), (5.53488,-0.23240 h229)
  bld('ob@-1408.3,-8331.5', '', { floors: 1, groundH: 3.4, wall: '#e9e8e4', front: { facing: 345 }, shops: true, shopModule: 2.8,
    shopsClosed: 0, shopsGlazed: 0.8, roof: 'skillion', roofColour: '#9a6a52', pitch: 0.1, eaves: 0.6 }),
  // A furniture workshop: open sheds under rusty corrugated lean-to roofs on timber posts.
  // ref: SV Aug 2024 (5.53482,-0.23269 h160), (5.53488,-0.23240 h224)
  { id: 'ob@-1399.8,-8329.1', floors: 1, groundH: 3.0,
    skin: [{ skin: { kind: 'open', module: 3.4, colW: 0.15, colour: '#6e5a45', fascia: 0.4, fasciaColour: '#7d5a45' } }],
    roof: { parapet: 0, deck: '#8c5f45' } },

  // ---- Korle Bu, north side, the fire station

  // The fire station's gatehouse: one storey of white render, a grilled door and a small window, under a hipped roof of
  // copper-red sheet. ref: SV Aug 2024 (5.53488,-0.23240 h334), (5.53493,-0.23219 h282)
  kernel('ob@-1385.8,-8292.6', '', 1, '#ecebe6', '#b0614a', { roof: 'hip', pitch: 0.3, groundH: 2.8, eaves: 0.6 }),
  // A strip along the fire station's front wall: only the white wall with its red piers and the trees behind it.
  // ref: SV Aug 2024 (5.53488,-0.23240 h45), (5.53495,-0.23210 h298)
  skip('ob@-1355.5,-8288.6', 'the fire station front wall and the trees behind it, not a building'),

  // ---- Korle Bu, south side, Okomfo Akuyea Street to the Total station

  // The front of the pale green block at the corner of Okomfo Akuyea Street (its back is w1010503609, korleBuRrw4.ts):
  // three storeys, a balcony with green steel railings along each upper floor, a deep-eaved hipped roof of green sheet,
  // a stair tower behind breeze-block screens on the side street; shops and a cafe under a red awning below.
  // ref: SV Aug 2024 (5.53507,-0.23170 h138), (5.53513,-0.23140 h235)
  bld('w1010503608', '', { floors: 3, groundH: 4.0, floorH: 3.2, wall: '#a9c3a3', trim: '#99b694', win: 'clear', frame: '#6b5a45', winW: 1.6, winH: 1.5,
    module: 3.2, front: { facing: 351 }, shops: true, shopsGlazed: 0.4, awnings: ['#c8362f'],
    balcony: { floors: [1, 2], every: 2, w: 2, depth: 1.5, rail: 'bars', colour: '#3f7a62', slab: '#a2bd9c' },
    roof: 'hip', roofColour: '#62806c', pitch: 0.2, eaves: 1.1 }),
  // The green block's two-storey east wing: pale green render, dark windows, a balcony with a green concrete balustrade
  // along the upper floor, a low hipped roof of green sheet; medical-equipment shops below under a rusty sheet awning.
  // ref: SV Aug 2024 (5.53513,-0.23140 h185), (5.53520,-0.23110 h233)
  bld('w1010503611', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#a9c3a3', trim: '#99b694', win: 'dark', frame: '#6b5a45', winW: 1.6, winH: 1.4,
    module: 3.2, front: { facing: 346 }, shops: true, shopsGlazed: 0.3, awnings: ['#8a5a40'],
    balcony: { floors: [1, 1], every: 3, w: 3, depth: 1.2, rail: 'solid', colour: '#99b694', slab: '#a2bd9c' },
    roof: 'hip', roofColour: '#62806c', pitch: 0.18, eaves: 0.8 }),
  // An outline traced over the pavement and kerb in front of the driving school and its white neighbour: nothing stands
  // on it. ref: SV Aug 2024 (5.53520,-0.23110 h152), (5.53516,-0.23129 h93)
  skip('w1010503616', 'an outline over the pavement and kerb in front of the shops, nothing stands on it'),
  // An outline traced over the pavement in front of the white house with the purple stair (w1297382958,
  // korleBuRrw4.ts): mattresses for sale stand on it. ref: SV Aug 2024 (5.53524,-0.23091 h127), (5.53530,-0.23062 h246)
  skip('w1010503615', 'an outline over the pavement in front of the house with the purple stair, nothing stands on it'),
  // Two storeys under a gabled roof of green sheet, its gable to the street boarded in pale timber, deep eaves: the
  // upper floor pink with blue doors and shutters behind a steel balcony railing; a computer shop, mattresses and a
  // barred window below. ref: SV Aug 2024 (5.53526,-0.23081 h151), (5.53532,-0.23052 h228)
  bld('w1297354969', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#d9a3a3', trim: '#e6dcd0', win: 'dark', frame: '#2f5a8a', winW: 1.3, winH: 1.8,
    sill: 0.4, module: 3.2, front: { facing: 352 }, shops: true, shopsClosed: 0.2, shopsGlazed: 0.3,
    balcony: { floors: [1, 1], every: 3, w: 3, depth: 1.2, rail: 'bars', colour: '#8d9094', slab: '#cfc6bc' },
    gables: { n: 1, pitch: 0.45, colour: '#5f8a6a', overhang: 0.8, ends: '#d9cdb0' } }),

  // ---- Korle Bu, north side, Okomfo Akuyea Street to the Total station

  // A two-storey row of lock-ups: the upper floor of weathered beige-pink render with maroon steel shutters, white
  // concrete balusters along a balcony, an optician's in pink and white at the east end; open shops below, a flat roof.
  // ref: SV Aug 2024 (5.53511,-0.23150 h314), (5.53518,-0.23119 h281)
  bld('ob@-1283.4,-8268.1', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#b8a691', trim: '#e6e1d6', win: 'dark', frame: '#7a3b30', winW: 1.8,
    winH: 1.4, module: 3.4, front: { facing: 169 }, shops: true, shopModule: 3.4, shopsClosed: 0.3, shopsGlazed: 0.2, shutters: ['#8a3b32', '#9aa0a3'],
    balcony: { floors: [1, 1], every: 2, w: 2, depth: 1.0, rail: 'bars', colour: '#ecebe6', slab: '#d8d2c8' }, parapet: 0.8 }),
  // A long two-storey row of shops at the corner of the lane: the upper floor of grey-lilac render with white-framed,
  // grilled windows and a white parapet (a big sign panel on it left out); shops below under rusty and green sheet
  // awnings, the corner shop white and blue. ref: SV Aug 2024 (5.53522,-0.23100 h304), (5.53516,-0.23129 h34)
  bld('w1297382951', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#8e90a6', trim: '#e6e4de', win: 'dark', frame: '#e6e4de', winW: 1.6,
    winH: 1.3, module: 3.4, front: { facing: 170 }, shops: true, shopsClosed: 0.3, shopsGlazed: 0.2, awnings: ['#8a6a50', '#4f8a5a'], parapet: 0.9 }),
  // A yellow-painted timber kiosk under a rusty sheet roof with a blue-grey fascia, clothes stalls along the block wall
  // beside it. ref: SV Aug 2024 (5.53541,-0.23014 h340), (5.53547,-0.22988 h281)
  kernel('w1297340207', '', 1, '#d7b13a', '#8a5f45', { roof: 'skillion', pitch: 0.08, groundH: 2.7, eaves: 0.5 }),

  // ---- Korle Bu, south side, approaching the hospital

  // A medical-supplies kiosk in front of an old yellow house: pale walls, a glazed and grilled front under a blue canopy
  // roof with a blue fascia. ref: SV Aug 2024 (5.53543,-0.23006 h177), (5.53549,-0.22977 h239)
  bld('ob@-1115.2,-8263.6', '', { floors: 1, groundH: 3.0, wall: '#d8d2c2', front: { facing: 345 }, shops: true, shopModule: 2.4, shopsClosed: 0,
    shopsGlazed: 0.6, awnings: ['#33508c'], awningD: 1.2, roof: 'skillion', roofColour: '#33508c', pitch: 0.08, eaves: 0.5 }),
  // The gatehouse of a compound: one storey of cream render on square cream piers, black steel gates each side, a
  // hipped roof of blue-painted sheet (no Street View of its own; seen beside its neighbour).
  // ref: SV Aug 2024 (5.53543,-0.23006 h177)
  kernel('w1297354956', '', 1, '#ecd6a0', '#5a8fc0', { roof: 'hip', pitch: 0.3, groundH: 3.0, eaves: 0.6 }),
  // A small white gatehouse set in a white compound wall with grey steel gates each side, a low lean-to of charcoal
  // sheet. ref: SV Aug 2024 (5.53557,-0.22937 h162), (5.53557,-0.22905 h237)
  kernel('ob@-1037.9,-8247.7', '', 1, '#ecebe6', '#4f5355', { roof: 'skillion', pitch: 0.08, groundH: 2.6, eaves: 0.4 }),
  // One-storey shops and food bars between 56 Guggisberg Avenue and the Total station: pale grey-white walls, glazed
  // fronts with green fascias (sign boards left out), low roofs of green-grey sheet.
  // ref: SV Aug 2024 (5.53573,-0.22864 h170), (5.53579,-0.22836 h231)
  bld('w882028278', '', { floors: 1, groundH: 3.6, wall: '#d9d8d2', front: { facing: 353 }, shops: true, shopModule: 3.6, shopsClosed: 0.1,
    shopsGlazed: 0.6, roof: 'hip', roofColour: '#7f8a80', pitch: 0.12, eaves: 0.6 }),
];
