// Dr. Busia High Street from the Mallam end of Odorkor (the market by the footbridge, the Goil and Shell stations)
// east past Unicom Chemist, Zenith Bank, Central Furniture Works and ECP Pharmacy to the Cummins yard and the
// grey-clad block at the Tawia Street end, batch 1 (the route streets). Street View look-only, Aug 2024. Written from
// the batch file.
import { bld, kernel, shed, frame, skip, glass } from '../kit';
import type { HeroSpec, Hex, SkinRule } from '../types';

/** A `bld` spec with extra skin rules put in front of its own (first match wins). */
const withRules = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });

/** A row of market lock-ups: one storey of timber and sheet stalls opening on every side under a pitched sheet roof. */
const stalls = (id: string, roof: Hex): HeroSpec =>
  bld(id, '', { floors: 1, groundH: 3.0, wall: '#7f7668', finish: 'ribbed', shops: 'all', shopModule: 3.0, shopsClosed: 0.35, shopsGlazed: 0,
    shutters: ['#6d655a', '#8c7c66', '#5f6b70'], roof: 'gable', roofColour: roof, pitch: 0.25, eaves: 0.8 });

/** The long grey-blue shop block by the yellow house: lock-ups behind a row of tall pale columns that rise through both
 *  storeys, a walkway with thin steel rails along the upper floor, large grilled windows, the roof slab running out
 *  over the walkway (column stubs with starter bars stand on the roof for a third storey: left out). */
const greyBlueShops = (id: string): HeroSpec =>
  bld(id, '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#5e6a78', trim: '#c7cacb', win: 'dark', winW: 2.6, winH: 1.7, module: 4.4, frame: '#d4d6d6',
    bars: '#d4d6d6', front: { facing: 154 }, shops: true, shopModule: 3.8, shopsClosed: 0.35, shopsGlazed: 0, shutters: ['#8b8f93', '#7a2e2a'],
    extra: {
      ground: { arcade: [{ sides: { facing: 154 }, floors: 2, module: 7.0, depth: 1.6, colW: 0.45, colour: '#c7cacb' }] },
      balconies: [{ sides: { facing: 154 }, floors: [1, 1], every: 1, w: 1, depth: 1.6, slab: '#6c7785', rail: 'bars', railColour: '#3f4650' }],
      roof: { parapet: 0.3, coping: '#6c7785', canopy: { overhang: 1.6, t: 0.3, h: 0, colour: '#5e6a78' } },
    } });

export const specs: HeroSpec[] = [
  // The market by the Mallam footbridge, south side: a row of timber and sheet lock-ups under green and rusty pitched
  // sheet roofs, clothes and wares hung out along the front (the footprint's height is far too high: one storey).
  // ref: SV Aug 2024 (5.57253,-0.28079 h146) and (5.57268,-0.28054 h174)
  stalls('w1364471740', '#71806a'),
  // Stalls under rusty sheet roofs behind the market umbrellas, just west of the footbridge.
  // ref: SV Aug 2024 (5.57289,-0.28019 h158) and (5.57303,-0.27995 h196)
  stalls('ob@-6659.6,-4136.1', '#8a5a40'),
  // The Goil station's canopy: orange fascia on orange-red columns over the pumps (the brand's sign tower and logo left
  // out; the station's shop building behind it is not in this batch). ref: SV Aug 2024 (5.57348,-0.27944 h336) and
  // (5.57331,-0.27971 h6)
  { id: 'w810476418', name: 'BoilMax', floors: 1, groundH: 5.6,
    skin: [{ skin: { kind: 'open', module: 7.5, colW: 0.6, colour: '#d9562b', fascia: 1.0, fasciaColour: '#e8652f' } }],
    roof: { parapet: 0, deck: '#dd6a3a' } },
  // Three parallel rows of market stalls under the footbridge, each a line of timber and sheet lock-ups under a rusty
  // gabled sheet roof, umbrellas and produce spread in front (one storey; the footprints' heights are too high).
  // ref: SV Aug 2024 (5.57298,-0.28003 h154) and (5.57315,-0.27974 h182)
  stalls('w1364471756', '#86563f'),
  // A small white ATM booth under a blue sign band, behind the fruit stalls at the corner of the Goil forecourt (the
  // sign reads as a different bank from the OSM point's, so no name). ref: SV Aug 2024 (5.57366,-0.27917 h328) and
  // (5.57348,-0.27944 h16)
  kernel('ob@-6569.6,-4000.5', '', 1, '#e6e8ea', '#c9cccf', { roof: 'flat', groundH: 3.0 }),
  // ref: SV Aug 2024 (5.57303,-0.27995 h153) and (5.57315,-0.27974 h182)
  stalls('w1364471755', '#7d5340'),
  // ref: SV Aug 2024 (5.57307,-0.27988 h154) and (5.57320,-0.27966 h182)
  stalls('w1364471754', '#86563f'),
  // Unicom Chemist (the name on its parapet and its signboard; OSM spells the shop "Unicon"): four storeys, beige render
  // above the pharmacy's glazed front under a pale blue-grey fascia band; a panel of green glass with a light grid
  // across the middle of the 21 m front between salmon-red strips, green-glazed windows in pale grey surrounds, a
  // grey-panelled strip at the east end, a rounded bay of green windows with red slab edges on the west corner (the
  // lettering and the pharmacy's sign left out). ref: SV Aug 2024 (5.57386,-0.27883 h319) and (5.57371,-0.27909 h358)
  bld('w1364017428', 'Unicom Chemist Limited', { floors: 4, groundH: 4.2, floorH: 3.3, wall: '#cdb994', trim: '#cfd3d2', win: 'green', winW: 1.4, winH: 1.5,
    module: 3.2, frame: '#c9cdcc', surrounds: true, front: { facing: 151 }, shops: true, shopModule: 3.6, shopsClosed: 0, shopsGlazed: 0.8,
    base: '#a9bec3', canopy: { depth: 0.6, colour: '#b6c9cc' }, parapet: 0.8,
    extra: {
      parts: [
        { anchor: { side: { facing: 151 }, at: 0.5, w: 7.8, d: 1.0, out: 0.25 }, floors: [1, 3],
          skin: [{ skin: { kind: 'curtain', module: 1.6, mullion: '#c4d6cb', glass: glass('green'), transom: 1.6 } }], roof: { parapet: 0.8, coping: '#d46b6b' } },
        { anchor: { side: { facing: 151 }, at: 0.92, w: 2.2, d: 0.6, out: 0.15 }, floors: [1, 3],
          skin: [{ skin: { kind: 'punched', wall: '#c3c7c8', finish: 'acp', module: 2.2, win: [1.2, 1.5], sill: 0.9, reveal: 0.1, frame: '#c9cdcc', glass: glass('green') } }],
          roof: { parapet: 0.8, coping: '#c3c7c8' } },
        { anchor: { side: { facing: 151 }, at: 0.09, w: 4.2, d: 3.0, out: 0.8 }, round: 1.6, floors: [1, 3],
          skin: [{ skin: { kind: 'ribbon', band: '#d46b6b', glassH: 1.7, sill: 0.8, module: 1.4, mullion: '#c9cdcc', glass: glass('green'), bandD: 0.2 } }],
          roof: { parapet: 0.8, coping: '#d46b6b' } },
      ],
      blades: [
        { side: { facing: 151 }, at: 0.3, floors: [1, 3], w: 0.6, d: 0.3, colour: '#d46b6b' },
        { side: { facing: 151 }, at: 0.7, floors: [1, 3], w: 0.6, d: 0.3, colour: '#d46b6b' },
        { side: { facing: 151 }, at: 0.85, floors: [1, 3], w: 0.5, d: 0.2, colour: '#d46b6b' },
        { side: { facing: 151 }, at: 0.99, floors: [1, 3], w: 0.5, d: 0.2, colour: '#d46b6b' },
      ],
    } }),
  // Three storeys in pale pink at the corner of a side street: brown-framed windows, some barred, recessed loggias with
  // white breeze-block balustrades on the two upper floors, shops along the ground floor under a rusty sheet canopy, the
  // flat roof finished with a deep mauve overhang (the shop signs and the black painted figures left out).
  // ref: SV Aug 2024 (5.57444,-0.27781 h320) and (5.57426,-0.27812 h358)
  bld('w1361654558', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#ecd3c6', trim: '#7a5a6a', win: 'clear', winW: 1.4, winH: 1.3, module: 3.2,
    frame: '#6b4a35', front: { facing: 150 }, shops: true, shutters: ['#7d7f80', '#8a5a3a'],
    balcony: { floors: [1, 2], every: 3, w: 2, rail: 'lattice', colour: '#f1eee8', slab: '#ecd3c6', depth: 0.5 },
    extra: {
      ground: { canopies: [{ sides: { facing: 150 }, depth: 1.8, h: 3.3, colour: '#8a6a55', slope: 0.3, finish: 'sheet' }] },
      roof: { parapet: 0.3, coping: '#7a5a6a', canopy: { overhang: 0.6, t: 0.35, h: 0, colour: '#7a5a6a' } },
    } }),
  // Four storeys in salmon pink with mauve bands at the floors, across the side street: small brown-framed windows,
  // recessed bays with blue glass behind steel grilles, breeze-block balcony fronts on the first floor, grey roller
  // shutters along the ground floor under a pink canopy slab; shops on the side street too.
  // ref: SV Aug 2024 (5.57447,-0.27775 h350) and (5.57434,-0.27798 h25)
  bld('w1361654553', '', { floors: 4, groundH: 3.8, floorH: 3.2, wall: '#e2a89c', trim: '#9b7b8c', win: 'dark', winW: 1.3, winH: 1.3, module: 3.4,
    frame: '#6b4a35', ledges: true, front: { facing: 194, spread: 95 }, shops: true, shopModule: 3.6, shopsClosed: 0.7, shopsGlazed: 0,
    shutters: ['#8a8c8d', '#7e8081'], canopy: { depth: 0.8, colour: '#e2a89c' },
    balcony: { floors: [1, 3], every: 4, w: 1, rail: 'lattice', colour: '#d9a094', depth: 0.6 }, parapet: 0.6 }),
  // Zenith Bank: two tall storeys in white render with hardly a window on the front, the projecting middle of the front
  // clad in red and rising above the parapet, a tall strip of blue glass up its centre (the bank's name and the logo
  // box on the roof left out). ref: SV Aug 2024 (5.57481,-0.27714 h335) and (5.57466,-0.27741 h5)
  bld('w1363864729', 'Zenith Bank', { floors: 2, groundH: 4.6, floorH: 4.2, wall: '#efefed', win: 'dark', winW: 1.0, winH: 1.2, module: 5.0,
    blank: { facing: 149 }, parapet: 1.0,
    extra: {
      parts: [
        { anchor: { side: { facing: 149 }, at: 0.5, w: 7.7, d: 1.2, out: 0.25 }, floors: [0, 1],
          skin: [{ skin: { kind: 'solid', wall: '#d42a2f', finish: 'acp' } }], roof: { parapet: 1.6, coping: '#d42a2f' } },
        { anchor: { side: { facing: 149 }, at: 0.5, w: 2.6, d: 1.2, out: 0.33 }, floors: [0, 1],
          skin: [{ skin: { kind: 'curtain', module: 1.3, mullion: '#9fa6ab', glass: glass('blue') } }], roof: { parapet: 1.6, coping: '#d42a2f' } },
      ],
    } }),
  // The Shell station's canopy: white columns and underside, the fascia yellow with a red stripe along its foot (the
  // logos and the price board left out). ref: SV Aug 2024 (5.57523,-0.27642 h325) and (5.57510,-0.27663 h359)
  { id: 'w1363868647', name: 'Snail', floors: 1, groundH: 5.8,
    skin: [{ skin: { kind: 'open', module: 7.5, colW: 0.6, colour: '#eeeeeb', fascia: 1.1, fasciaColour: '#f2c21b', stripe: '#d3262c' } }],
    roof: { parapet: 0, deck: '#dcdcd8' } },
  // South side, behind a big tree and the roadside kiosks: a white two-storey building with brown-framed windows under
  // a flat roof. ref: SV Aug 2024 (5.57480,-0.27689 h128) and (5.57494,-0.27665 h176)
  kernel('w642139826', '', 2, '#e9e8e2', '#c9c6be', { roof: 'flat' }),
  // South side: a cream two-storey house with a pale green middle bay and a first-floor balcony, under a low hipped
  // grey-brown sheet roof. ref: SV Aug 2024 (5.57504,-0.27649 h136) and (5.57519,-0.27623 h182)
  kernel('w1363866640', '', 2, '#e7d8a6', '#6f665d', { roof: 'hip', pitch: 0.22, eaves: 0.6 }),
  // An unfinished three-storey frame: grey columns and slabs with bare blockwork set back behind them on the first
  // floor, the top floor still open, dark lock-ups below; the west block's roof slab is folded into a broad pediment
  // and a taller pediment (with an arched opening, not drawn) stands over the middle block's portico.
  // ref: SV Aug 2024 (5.57566,-0.27563 h308) and (5.57550,-0.27591 h6)
  withRules(frame('w1363551208', 3, { infill: '#7c786f', frame: '#9d998f', floorH: 3.4,
    extra: {
      parts: [
        { anchor: { side: { facing: 154 }, at: 0.5, w: 13.0, d: 6.0, out: 0.3 }, floors: [3, 3], floorH: 0.5,
          skin: [{ skin: { kind: 'solid', wall: '#a6a299', finish: 'concrete' } }], roof: { gables: { n: 1, pitch: 0.35, colour: '#9d998f', overhang: 0.4 } } },
        // over the middle block, in the footprint's main-axis frame (x along the long back wall, y towards the road)
        { rect: [-6.5, 8.0, 8.0, 5.0], floors: [3, 3], floorH: 1.6,
          skin: [{ skin: { kind: 'solid', wall: '#a6a299', finish: 'concrete' } }], roof: { gables: { n: 1, pitch: 0.5, colour: '#9d998f', overhang: 0.4 } } },
      ],
    } }),
  [{ sides: { facing: 154 }, floors: [0, 0], skin: { kind: 'shops', module: 3.6, pier: '#aaa69d', finish: 'concrete', closed: 0.6, glazed: 0, shutters: ['#6f7275', '#8a8c8c'] } }]),
  // Central Furniture Works: three storeys of white render gone grey with an unfinished fourth of bare blockwork on top
  // (a steel billboard frame on it left out): grilled lock-ups behind a heavy fascia band, a row of wide dark windows on
  // the first floor, large unglazed openings on the second; an open stair up the east end.
  // ref: SV Aug 2024 (5.57571,-0.27555 h319) and (5.57559,-0.27574 h3)
  withRules(bld('w1363551207', 'Central Furniture Works', { floors: 4, groundH: 3.8, floorH: 3.2, wall: '#d8dad8', trim: '#c4c6c4', win: 'dark', winW: 2.4, winH: 1.3,
    module: 3.8, frame: '#3a3c3e', ledges: true, front: { facing: 153 }, shops: true, shopModule: 3.6, shopsClosed: 0.5, shopsGlazed: 0,
    shutters: ['#6a3a32', '#8a8c8c'], canopy: { depth: 0.8, colour: '#d0d2d0' }, parapet: 0.3 }),
  [{ floors: [3, 3], skin: { kind: 'solid', wall: '#a7a296', finish: 'concrete' } }]),
  // Behind the grey block: a two-storey grey building under a grey gabled sheet roof, a gable end with white trim and a
  // white-railed balcony towards the road. ref: SV Aug 2024 (5.57588,-0.27525 h319) and (5.57571,-0.27555 h353)
  kernel('w1363551231', '', 2, '#cfd2d2', '#6f757a', { roof: 'gable', pitch: 0.3 }),
  // Two storeys in mid-grey render under a deep dark grey fascia: wide dark-framed windows upstairs, a two-storey glass
  // corner at the east end of the upper floor, big grey roller shutters along the ground floor.
  // ref: SV Aug 2024 (5.57580,-0.27540 h319) and (5.57566,-0.27563 h13)
  bld('w1363551206', '', { floors: 2, groundH: 4.2, floorH: 3.6, wall: '#8d9296', trim: '#64696d', win: 'clear', winW: 3.2, winH: 1.5, module: 5.0,
    frame: '#2f3134', front: { facing: 153 }, shops: true, shopModule: 4.0, shopsClosed: 0.9, shopsGlazed: 0, shutters: ['#8f9295'], parapet: 0.2,
    extra: {
      tiers: [{ floors: [0, 1], cap: { d: 0.4, h: 1.2, colour: '#64696d' } }],
      parts: [{ anchor: { side: { facing: 153 }, at: 0.93, w: 2.8, d: 2.8, out: 0.2 }, floors: [1, 1],
        skin: [{ skin: { kind: 'curtain', module: 1.2, mullion: '#3c3f42', glass: glass('clear') } }], roof: { parapet: 0 } }],
    } }),
  // Three storeys in mustard yellow behind a yellow compound wall: white balustraded galleries along the first and
  // second floors, dark windows, a deep grey band set with white diamonds round the roof edge, a yellow stair head on
  // the roof. ref: SV Aug 2024 (5.57599,-0.27508 h320) and (5.57584,-0.27533 h1)
  bld('w1363551227', '', { floors: 3, groundH: 3.6, floorH: 3.3, wall: '#e2b850', trim: '#7e8489', win: 'dark', winW: 1.3, winH: 1.4, module: 2.4,
    frame: '#4a4d50', front: { facing: 154 }, balcony: { floors: [1, 2], rail: 'bars', colour: '#f1f0ea', slab: '#efe9d8', depth: 1.4 }, plant: 1, parapet: 0.6,
    extra: { tiers: [{ floors: [0, 2], cap: { d: 0.5, h: 0.9, colour: '#7e8489' } }] } }),
  // The west end of the grey-blue shop block (the printing shop and the salon).
  // ref: SV Aug 2024 (5.57603,-0.27501 h326) and (5.57588,-0.27525 h2)
  greyBlueShops('w1363551228'),
  // The grey-blue shop block's long front east of it. ref: SV Aug 2024 (5.57611,-0.27488 h306) and (5.57599,-0.27508 h12)
  greyBlueShops('w1363551225'),
  // w1363551223 (behind ECP Pharmacy) is hidden by it and by a billboard in both views: left to the shell.
  // ECP Pharmacy: five storeys of beige mosaic tile with broad terracotta-tiled strips at the corners and between the
  // bays, wide maroon-framed windows, the pharmacy's red-framed glass front set in maroon granite on the ground floor
  // (the sign box and the academy's window posters left out). ref: SV Aug 2024 (5.57636,-0.27445 h315) and
  // (5.57622,-0.27468 h16)
  bld('w1363551219', 'ECP Pharmacy', { floors: 5, groundH: 4.2, floorH: 3.3, wall: '#cdb99c', finish: 'tile', trim: '#c27a52', win: 'clear', winW: 2.2,
    winH: 1.5, module: 4.6, frame: '#6e2b3b', front: { facing: 154 }, shops: true, shopModule: 3.6, shopsClosed: 0, shopsGlazed: 0.85, base: '#6f3b37',
    parapet: 0.8,
    extra: {
      blades: [
        { side: { facing: 154 }, at: 0.04, floors: [1, 4], w: 1.2, d: 0.15, colour: '#c27a52' },
        { side: { facing: 154 }, at: 0.37, floors: [1, 4], w: 0.8, d: 0.15, colour: '#c27a52' },
        { side: { facing: 154 }, at: 0.66, floors: [1, 4], w: 0.8, d: 0.15, colour: '#c27a52' },
        { side: { facing: 154 }, at: 0.96, floors: [0, 4], w: 1.2, d: 0.15, colour: '#c27a52' },
      ],
    } }),
  // w1363551214 stands behind the brown tiled block and is hidden by it in both views: left to the shell.
  // Five storeys in brown tile: a showroom on the ground and first floors set back behind square brown columns, the
  // three floors above each stepping out a little further over wide bands of bronze glass, a beige-tiled middle bay
  // under its own small gable, a low hipped brown roof with deep eaves (the brand signs left out).
  // ref: SV Aug 2024 (5.57662,-0.27400 h302) and (5.57651,-0.27419 h10)
  {
    id: 'w1364606916', floors: 5, groundH: 4.0, floorH: 3.3,
    skin: [
      { floors: [0, 1], skin: { kind: 'punched', wall: '#8b4b2f', finish: 'tile', module: 3.0, win: [2.4, 2.4], sill: 0.4, reveal: 0.15, frame: '#5a3322', glass: glass('dark') } },
      { skin: { kind: 'ribbon', band: '#8b4b2f', finish: 'tile', glassH: 2.0, sill: 0.8, module: 1.4, mullion: '#5a3322', glass: glass('bronze'), bandD: 0.15 } },
    ],
    tiers: [
      { floors: [0, 1], inset: 1.6 },
      { floors: [2, 2], inset: 0.6 },
      { floors: [3, 3], inset: 0.3 },
      { floors: [4, 4] },
    ],
    parts: [{ anchor: { side: { facing: 150 }, at: 0.45, w: 5.0, d: 3.0, out: 0.3 }, floors: [2, 4],
      skin: [{ skin: { kind: 'punched', wall: '#d8c8a8', finish: 'tile', module: 2.5, win: [1.2, 1.4], sill: 0.9, reveal: 0.12, frame: '#5a3322', glass: glass('dark') } }],
      roof: { gables: { n: 1, pitch: 0.5, colour: '#6e3a26', finish: 'metal' } } }],
    ground: { arcade: [
      { sides: { facing: 150 }, floors: 2, module: 4.5, depth: 1.5, colW: 0.6, colour: '#7e4128' },
      { sides: { facing: 240 }, floors: 2, module: 4.5, depth: 1.5, colW: 0.6, colour: '#7e4128' },
    ] },
    roof: { hip: { pitch: 0.3, overhang: 0.9, colour: '#6e3a26', finish: 'metal' } },
  },
  // Behind a long block wall: an old white industrial building, two storeys of small dark windows under a low gabled
  // roof with a dark fascia, a lean-to along its foot. ref: SV Aug 2024 (5.57699,-0.27336 h333) and
  // (5.57679,-0.27370 h9)
  kernel('w766571478', '', 2, '#dddbd4', '#6a6058', { roof: 'gable', pitch: 0.15 }),
  // A warehouse of bare grey concrete block between block piers, under a low gabled ochre sheet roof, behind a red steel
  // gate. ref: SV Aug 2024 (5.57712,-0.27310 h347) and (5.57699,-0.27336 h15)
  shed('w1364637896', '', 6.5, '#a8a59d', '#a9875c', { roof: 'gable', wallMat: 'block', pitch: 0.15 }),
  // Two storeys in white render, the gable end of an ochre sheet roof to the road (a steel frame on the ridge left out),
  // brown-framed windows, balconies with dark steel rails along the long side.
  // ref: SV Aug 2024 (5.57734,-0.27271 h320) and (5.57719,-0.27297 h355)
  bld('w1364637892', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#e9e9e5', win: 'dark', winW: 1.2, winH: 1.3, module: 3.4, frame: '#5a4636',
    balcony: { sides: 'longest', floors: [1, 1], every: 3, w: 1, rail: 'bars', colour: '#3a3a3a', depth: 1.4 },
    roof: 'gable', roofColour: '#b08d5e', pitch: 0.35, eaves: 0.7 }),
  // The footprint is The Page Centre's white boundary wall and the event tents behind it: no building.
  // ref: SV Aug 2024 (5.57691,-0.27326 h126) and (5.57705,-0.27300 h203)
  skip('ob@-5884.3,-3676.9', 'an events ground: the boundary wall and marquee tents, no building'),
  // The Cummins depot's office and stores: two tall storeys in white render with a red stripe round the walls under the
  // first-floor windows, a few scattered windows, a low-pitched white sheet roof edged in red (the brand's logo left
  // out). ref: SV Aug 2024 (5.57745,-0.27227 h125) and (5.57760,-0.27198 h186)
  bld('w1364508144', '', { floors: 2, groundH: 4.2, floorH: 3.8, wall: '#eeeeec', trim: '#c8282e', win: 'dark', winW: 1.1, winH: 1.3, module: 4.5,
    frame: '#6f7275', ledges: true, roof: 'gable', roofColour: '#d7d8d5', pitch: 0.12, eaves: 0.3 }),
  // Behind the roadside kiosks east of the depot: a broad low building seen only as its ochre sheet roof.
  // ref: SV Aug 2024 (5.57745,-0.27227 h145) and (5.57764,-0.27188 h184)
  shed('w1364508145', '', 5.0, '#d9d8d2', '#b9935e', { roof: 'gable', wallMat: 'render', pitch: 0.12 }),
  // A two-storey store with its gable end to the road under a steep blue sheet roof: the upper floor clad in blue
  // corrugated sheet with white-framed windows along the sides and white sheet panels on the gable end, brown and
  // cream steel doors of lock-ups all round the rendered ground floor under a sheet canopy (the paint banners left out).
  // ref: SV Aug 2024 (5.57802,-0.27128 h326) and (5.57792,-0.27154 h20)
  withRules(bld('w1364792526', '', { floors: 2, groundH: 3.8, floorH: 3.8, wall: '#e8e8e3', win: 'clear', winW: 1.2, winH: 1.4, module: 3.0, frame: '#f2f2ef',
    shops: 'all', shopModule: 3.6, shopsClosed: 0.9, shopsGlazed: 0, shutters: ['#a45c3e', '#d9d4c6'], roof: 'gable', roofColour: '#3d6aa8', pitch: 0.4,
    eaves: 0.6, extra: { ground: { canopies: [{ sides: 'all', depth: 1.2, h: 3.4, colour: '#a9b1b8', slope: 0.2, finish: 'sheet' }] } } }), [
    { sides: { facing: 171 }, floors: [1, 1], skin: { kind: 'solid', wall: '#eceeeb', finish: 'metal', panel: [3.0, 1.2], joint: '#b8bcbd' } },
    { floors: [1, 1], skin: { kind: 'punched', wall: '#3d6aa8', finish: 'ribbed', module: 3.0, win: [1.2, 1.4], sill: 0.9, reveal: 0.08, frame: '#f2f2ef', glass: glass('clear') } },
  ]),
  // Behind the glass dealers' open sheds and a steel truss frame: two storeys in white render, the upper floor's front
  // clad in grey ribbed sheet, blue-framed windows, a low grey gabled sheet roof.
  // ref: SV Aug 2024 (5.57822,-0.27076 h336) and (5.57808,-0.27114 h11)
  withRules(bld('w1364304209', '', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#e5e5e0', win: 'blue', winW: 1.4, winH: 1.2, module: 4.0, frame: '#2f5ea8',
    front: { facing: 166 }, roof: 'gable', roofColour: '#9aa1a5', pitch: 0.15, eaves: 0.6 }), [
    { sides: { facing: 166 }, floors: [1, 1], skin: { kind: 'punched', wall: '#c4c7c6', finish: 'ribbed', module: 4.0, win: [1.4, 1.2], sill: 0.9, reveal: 0.1, frame: '#2f5ea8', glass: glass('blue') } },
  ]),
  // South side: three storeys in sand render, white crossed-flat railings along the first-floor balcony and at the ends
  // of the second (the slab ends are rounded: drawn square, as rounded modules read as scallops), a band of buff brick
  // slips across the second floor, wide dark windows, a deep roof slab with a railed roof terrace and a stair head,
  // shops below (the signs left out).
  // ref: SV Aug 2024 (5.57838,-0.26978 h176) and (5.57847,-0.26949 h217)
  bld('w1365936540', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#cdbb9e', trim: '#d8ccb5', win: 'dark', winW: 2.4, winH: 1.6, module: 3.0,
    frame: '#4a3f36', front: { facing: 343 }, shops: true, shopModule: 3.4, shopsClosed: 0.2, shopsGlazed: 0.4,
    balcony: { floors: [1, 2], rail: 'lattice', colour: '#efede6', slab: '#cdbb9e', depth: 1.4 }, plant: 1, parapet: 1.0,
    extra: { tiers: [{ floors: [0, 2], cap: { d: 1.2, h: 0.6, colour: '#cdbb9e' } }] } }),
  // Behind it (hidden by it in the near view, seen through a tree in the far views): a white four-storey block with rows
  // of small dark windows, its east end clad in multicoloured crazy-paving stone.
  // ref: SV Aug 2024 (5.57838,-0.26978 h170) and (5.57847,-0.26949 h205)
  bld('w1365936538', '', { floors: 4, groundH: 3.4, floorH: 3.0, wall: '#e8e6e0', trim: '#d6d2c8', win: 'dark', winW: 1.3, winH: 1.3, module: 3.0,
    frame: '#3f3a35', front: { facing: 342 }, parapet: 0.8,
    extra: {
      parts: [{ anchor: { side: { facing: 72 }, at: 0.5, w: 9.0, d: 4.0, out: 0.1 }, floors: [0, 3],
        skin: [{ skin: { kind: 'punched', wall: '#a89a86', finish: 'stone', module: 4.0, win: [1.0, 1.2], sill: 0.9, reveal: 0.12, frame: '#3f3a35', glass: glass('dark') } }],
        roof: { parapet: 0.8, coping: '#d6d2c8' } }],
    } }),
  // Behind the kiosks and a billboard on the north side: a long white one-storey building with blue doors under a low
  // hipped grey sheet roof. ref: SV Aug 2024 (5.57879,-0.26886 h352) and (5.57866,-0.26928 h28)
  kernel('w1362575960', '', 1, '#e8e6df', '#7d8890', { roof: 'hip', groundH: 4.0, pitch: 0.2 }),
  // South side: three storeys in white, a row of tall arched windows across the first floor with a company name on the
  // band above (only partly legible), a ribbon of blue glass on the second, a full-height strip of breeze-block screen
  // towards the east end of the front, shops on the ground floor behind the kiosks.
  // ref: SV Aug 2024 (5.57849,-0.26940 h150) and (5.57858,-0.26909 h195)
  withRules(bld('w1365636652', '', { floors: 3, groundH: 3.6, floorH: 3.4, wall: '#e9e8e3', trim: '#dcdbd6', win: 'clear', winW: 2.4, winH: 2.3, sill: 0.6,
    module: 3.2, frame: '#f0f0ee', ledges: true, front: { facing: 345 }, shops: true, shopModule: 3.6, shopsClosed: 0.5, shopsGlazed: 0.3, parapet: 1.2,
    extra: {
      parts: [{ anchor: { side: { facing: 345 }, at: 0.27, w: 3.6, d: 3.0, out: 0.4 }, floors: [0, 3],
        skin: [{ skin: { kind: 'solid', wall: '#e4e3de', finish: 'precast', panel: [0.6, 0.6], joint: '#7f7e7a' } }], roof: { parapet: 0.3, coping: '#dcdbd6' } }],
    } }), [
    { sides: { facing: 345 }, floors: [2, 2], skin: { kind: 'ribbon', band: '#e9e8e3', glassH: 1.6, sill: 0.9, module: 1.6, mullion: '#d8d8d4', glass: glass('blue'), bandD: 0.1 } },
  ]),
  // South side behind a tree: three storeys in cream render and a stair head on the roof, balconies with solid fronts
  // along the upper floors, dark windows, cream steel garage doors on the ground floor beside the compound gate.
  // ref: SV Aug 2024 (5.57868,-0.26877 h148) and (5.57876,-0.26849 h195)
  bld('w1363877789', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#e8ddbd', trim: '#d6c9a2', win: 'dark', winW: 1.6, winH: 1.4, module: 3.2,
    frame: '#5a4a38', front: { facing: 346 }, shops: true, shopModule: 4.0, shopsClosed: 0.9, shopsGlazed: 0, shutters: ['#d4be86'],
    balcony: { floors: [1, 2], rail: 'solid', colour: '#e8ddbd', depth: 1.2 }, plant: 1, parapet: 0.8 }),
  // w1363869969 (the large yard behind the container trucks) is hidden by parked containers in the near view and by a
  // lorry in the far one: left to the shell.
  // A long two-storey building behind the kiosks: grey render, the upper wall pierced by panels of breeze-block vents,
  // a blue sheet canopy over the ground floor's lock-ups, a low gabled rusty sheet roof (a water tank on a stand at the
  // west end left out). ref: SV Aug 2024 (5.57919,-0.26757 h322) and (5.57908,-0.26791 h1)
  bld('w1363869971', '', { floors: 2, groundH: 3.6, floorH: 3.0, wall: '#cdc8bd', win: 'dark', winW: 2.0, winH: 0.9, sill: 1.3, module: 3.4, bars: '#c9c4b8',
    front: { facing: 167 }, shops: true, shopModule: 3.6, shopsClosed: 0.8, shopsGlazed: 0, shutters: ['#7d8285', '#3f63a2'],
    roof: 'gable', roofColour: '#8c5a3c', pitch: 0.18, eaves: 0.7,
    extra: { ground: { canopies: [{ sides: { facing: 167 }, depth: 1.8, h: 3.3, colour: '#3c63a6', slope: 0.3, finish: 'sheet' }] } } }),
  // Four storeys clad in pale grey-blue aluminium panels with cream bands: a rounded bay of ribbon windows on the west
  // corner, another of dark glass at the east end, a projecting box of open loggias in the middle of the front (still
  // unglazed), a red-brown hipped roof with deep eaves over it all (a small gablet over the box left out).
  // ref: SV Aug 2024 (5.57939,-0.26691 h357) and (5.57933,-0.26715 h29)
  bld('w1363873880', '', { floors: 4, groundH: 3.8, floorH: 3.3, wall: '#a3adb8', finish: 'acp', trim: '#d8cfba', win: 'dark', winW: 1.8, winH: 1.5,
    module: 3.0, frame: '#3a3f44', ledges: true, front: { facing: 163 }, roof: 'hip', roofColour: '#7a3a2e', pitch: 0.35, eaves: 1.0,
    extra: {
      parts: [
        { anchor: { side: { facing: 163 }, at: 0.06, w: 6.0, d: 4.0, out: 0.8 }, round: 2.5, floors: [1, 3],
          skin: [{ skin: { kind: 'ribbon', band: '#a3adb8', finish: 'acp', glassH: 1.4, sill: 0.9, module: 1.4, mullion: '#3a3f44', glass: glass('dark'), bandD: 0.1 } }],
          roof: { parapet: 0.3, coping: '#d8cfba' } },
        { anchor: { side: { facing: 163 }, at: 0.9, w: 6.0, d: 4.0, out: 1.2 }, round: 2.5, floors: [0, 3],
          skin: [{ skin: { kind: 'ribbon', band: '#d8cfba', finish: 'acp', glassH: 1.7, sill: 0.8, module: 1.4, mullion: '#2c3034', glass: glass('dark'), bandD: 0.1 } }],
          roof: { parapet: 0.3, coping: '#d8cfba' } },
        { anchor: { side: { facing: 163 }, at: 0.55, w: 8.0, d: 2.0, out: 1.0 }, floors: [1, 2],
          skin: [{ skin: { kind: 'punched', wall: '#a3adb8', finish: 'acp', module: 8.0, win: [6.0, 2.2], sill: 0.9, reveal: 0.6, frame: '#a3adb8', glass: glass('dark', { rooms: false, refl: 0.05 }) } }],
          roof: { parapet: 0.3, coping: '#d8cfba' } },
      ],
    } }),
];
