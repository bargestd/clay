// Dr. Busia High Street west of Kaneshie, from the car showrooms past Mpamprom, Obrapa House and the Goil station to
// Grace Chapel and the Kaneshie First Light junction, batch 4 (the route streets). Street View look-only, Aug and
// Sept 2024. Written from the batch file.
import { bld, office, kernel, skip, glass } from '../kit';
import type { HeroSpec, SkinRule } from '../types';

/** A `bld` spec with extra skin rules put in front of its own (first match wins). */
const withRules = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });

export const specs: HeroSpec[] = [
  // A car showroom: two levels of silver-grey cladding panels over a glazed ground floor, a band of windows along the
  // top of the showroom glass, red stripes up the west corner and up the middle of the front (the brand names and the
  // billboard across the east half left out). ref: SV Aug 2024 (5.57563,-0.25310 h345) and (5.57588,-0.25352 h69)
  {
    id: 'w1364490846', floors: 3, groundH: 4.6, floorH: 3.2,
    skin: [
      { sides: { facing: 214 }, floors: [0, 0], skin: { kind: 'shops', module: 5.0, pier: '#a9acae', finish: 'acp', glazed: 0.85, closed: 0.05, openH: 3.9 } },
      { sides: { facing: 214 }, floors: [1, 1], skin: { kind: 'ribbon', band: '#c9cbcc', finish: 'acp', glassH: 1.2, sill: 1.0, module: 1.6, mullion: '#55595c', glass: glass('dark') } },
      { skin: { kind: 'solid', wall: '#c9cbcc', finish: 'acp', panel: [1.5, 1.0], joint: '#9c9fa1' } },
    ],
    blades: [
      { side: { facing: 214 }, at: 0.01, floors: [0, 2], w: 0.8, d: 0.12, colour: '#c8272d' },
      { side: { facing: 214 }, at: 0.52, floors: [1, 2], w: 0.5, d: 0.12, colour: '#c8272d' },
    ],
    roof: { parapet: 0.8, coping: '#c9cbcc' },
  },
  // Three storeys of shops in buff render: lock-ups along the ground floor, the two floors above set back behind
  // galleries with steel rails along the whole front, shop doors along them, a steel frame for billboards along the
  // roof (the boards left out). ref: SV Aug 2024 (5.57536,-0.25265 h353) and (5.57552,-0.25292 h66)
  bld('w1361476996', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#cdbf9f', trim: '#bfb196', win: 'dark', winW: 2.0, winH: 2.1, sill: 0.1, module: 3.4,
    frame: '#5e4b3a', front: { facing: 212 }, shops: true, shopsClosed: 0.4, shutters: ['#8d8f8c', '#7d4b3c'],
    balcony: { floors: [1, 2], rail: 'bars', colour: '#55575a', depth: 1.6 }, parapet: 0.4 }),
  // Six storeys in beige mosaic tile with grey rendered bays round the paired blue-framed windows, solid grey balconies
  // on the west end's first three floors, a stair tower at the west end of the front one storey higher, the bank's
  // glazed hall on the ground floor under a dark fascia (the bank's name and the signs left out).
  // ref: SV Aug 2024 (5.57534,-0.25262 h54) and (5.57547,-0.25283 h89)
  bld('w1361439749', '', { floors: 6, groundH: 4.2, floorH: 3.2, wall: '#d7ccb3', finish: 'tile', trim: '#8f908e', win: 'dark', winW: 1.0, winH: 1.3, perModule: 2,
    module: 3.6, frame: '#2f4f86', surrounds: true, front: { facing: 210 }, shops: true, shopModule: 4.0, shopsClosed: 0.1, shopsGlazed: 0.8,
    canopy: { depth: 1.0, colour: '#2f3236' }, balcony: { sides: { facing: 300 }, floors: [1, 3], rail: 'solid', colour: '#8f908e', depth: 1.2 }, plant: 1,
    extra: {
      parts: [{ anchor: { side: { facing: 210 }, at: 0.04, w: 3.6, d: 3.6, out: 0.3 }, floors: [0, 6],
        skin: [{ skin: { kind: 'punched', wall: '#d7ccb3', finish: 'tile', module: 3.0, win: [0.8, 0.9], sill: 1.2, reveal: 0.12, frame: '#2f4f86', glass: glass('dark') } }],
        roof: { parapet: 0.6, coping: '#8f908e' } }],
    } }),
  // Two storeys in pale green round a forecourt open to the road (two wings and a recessed middle): shops along the
  // ground floor, a gallery along the upper floor behind dark steel rails and grilles, white-framed windows, a hipped
  // grey-green sheet roof with deep eaves over the whole U. ref: SV Aug 2024 (5.57514,-0.25227 h43) and
  // (5.57502,-0.25207 h350)
  bld('w1184337980', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#cfdcb4', trim: '#e6e6dc', win: 'clear', winW: 1.2, winH: 1.4, module: 3.2, frame: '#ecece6',
    front: { facing: 212 }, shops: true, shutters: ['#8c8f8d', '#6f7a6a'], balcony: { floors: [1, 1], rail: 'bars', colour: '#2f302e', depth: 1.4 },
    roof: 'hip', roofColour: '#7e8b7b', pitch: 0.3, eaves: 1.0 }),
  // FirstBank Ghana: five storeys of blue glass curtain wall with a quarter-round glass corner at the north-west, a grey
  // panelled strip with stacked windows in the front, a deep blue fascia over the glazed ground floor and a blue glass
  // band along the top; the east and back walls white render with small windows (the bank's sign left out).
  // ref: SV Sept 2024 (5.57483,-0.25219 h206) and (5.57468,-0.25194 h243)
  office('w1143668715', 'FirstBank Ghana', { floors: 5, glass: 'blue', mullion: '#9aa2a9', module: 1.5, floorH: 3.3, groundH: 4.4,
    extra: {
      skin: [
        { sides: { facing: 125 }, skin: { kind: 'punched', wall: '#e9e9e6', finish: 'render', module: 3.0, win: [0.9, 1.1], sill: 1.0, reveal: 0.12, frame: '#9aa2a9', glass: glass('blue') } },
        { sides: { facing: 215 }, skin: { kind: 'punched', wall: '#e9e9e6', finish: 'render', module: 4.0, win: [0.9, 1.1], sill: 1.0, reveal: 0.12, frame: '#9aa2a9', glass: glass('blue') } },
        { skin: { kind: 'curtain', module: 1.5, mullion: '#9aa2a9', glass: glass('blue'), transom: 1.6 } },
      ],
      parts: [{ anchor: { side: { facing: 35 }, at: 0.22, w: 4.0, d: 2.5, out: 0.3 }, floors: [1, 4],
        skin: [{ skin: { kind: 'punched', wall: '#b9bdc0', finish: 'acp', module: 4.0, win: [2.0, 1.5], sill: 0.8, reveal: 0.1, frame: '#8d9297', glass: glass('blue') } }],
        roof: { parapet: 1.5, coping: '#2e5ea9' } }],
      ground: { canopies: [{ sides: { facing: 35 }, depth: 0.8, h: 3.9, t: 0.6, colour: '#2a57a3' }] },
      roof: { parapet: 1.5, coping: '#2e5ea9', plant: [{ w: 4, d: 3, h: 2.4 }] },
    } }),
  // A white one-storey gatehouse between the bank and the grey block, flat-roofed (a yellow phone-credit kiosk stands
  // in front). ref: SV Sept 2024 (5.57473,-0.25203 h214) and (5.57459,-0.25179 h270)
  kernel('ob@-3555.5,-3918.1', '', 1, '#ebeae5', '#bdbab3', { roof: 'flat', groundH: 3.6 }),
  // Three storeys in grey render: shops on the ground floor, the first floor set back behind square columns and a
  // white-railed balcony along the front, the top floor a closed band with a long row of wide windows.
  // ref: SV Sept 2024 (5.57463,-0.25186 h226) and (5.57450,-0.25163 h261)
  bld('w1143668714', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#8a8e92', trim: '#a7abae', win: 'clear', winW: 1.8, winH: 1.3, module: 2.6, frame: '#e2e2de',
    front: { facing: 32 }, shops: true, shutters: ['#8e9194', '#6f7377'], balcony: { floors: [1, 1], rail: 'bars', colour: '#dcdcd8', depth: 1.4 }, plant: 1 }),
  // Two storeys in slate blue with buff pilasters and a buff parapet band set with oval medallions: pairs of
  // white-framed windows upstairs, a small balcony with dark rails, shops below (the tyre dealer's sign left out; a
  // house name on the parapet is too faint to read). ref: SV Aug 2024 (5.57476,-0.25166 h11) and (5.57491,-0.25190 h64)
  bld('w1184337981', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#5e6c7d', trim: '#c9b79a', win: 'dark', winW: 0.9, winH: 1.4, perModule: 2, module: 3.4,
    frame: '#e6e2da', pilasters: true, front: { facing: 213 }, shops: true, shutters: ['#8b8e90', '#5e6c7d'], parapet: 1.3,
    balcony: { floors: [1, 1], every: 3, rail: 'bars', colour: '#2e3236', depth: 0.9 } }),
  // A building going up behind blue hoarding and scaffolding: a bare concrete shell with slab edges standing out and
  // open window holes, three storeys at the road with the fourth set back; its rear half (the next outline) carries
  // the fourth storey to the back. ref: SV Sept 2024 (5.57440,-0.25147 h197) and (5.57430,-0.25130 h243)
  bld('w1143668696', '', { floors: 4, groundH: 4.0, floorH: 3.5, wall: '#a9a59c', finish: 'concrete', win: 'dark', winW: 2.2, winH: 1.6, module: 3.6, frame: '#8f8b83',
    ledges: true, front: { facing: 33 }, parapet: 0.3, extra: { tiers: [{ floors: [0, 2] }, { floors: [3, 3], inset: 2.5 }] } }),
  // The rear half of the same concrete shell, four storeys. ref: SV Sept 2024 (5.57440,-0.25147 h201) and
  // (5.57430,-0.25130 h235)
  bld('w1361860216', '', { floors: 4, groundH: 4.0, floorH: 3.5, wall: '#a9a59c', finish: 'concrete', win: 'dark', winW: 2.2, winH: 1.6, module: 3.6, frame: '#8f8b83',
    ledges: true, front: { facing: 34 }, parapet: 0.3 }),
  // Two storeys in white render under a low hipped grey sheet roof: barred windows upstairs, a terracotta-red ground
  // floor of shops (a church's name along the front left out); a flower seller's timber stall with a red gabled roof
  // stands in front. ref: SV Sept 2024 (5.57414,-0.25104 h228) and (5.57398,-0.25077 h265)
  bld('w1143668697', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#e8e6df', base: '#b5654c', win: 'dark', winW: 1.3, winH: 1.3, module: 3.4, frame: '#6a4a33',
    bars: '#4a3a2c', front: { facing: 29 }, shops: true, shutters: ['#8c7a68'], roof: 'hip', roofColour: '#a3a5a2', pitch: 0.12, eaves: 0.5 }),
  // A car dealer's showroom and workshop: one tall storey, the showroom's glass along the east half of the front and
  // dark grey cladding along the workshop's west half, a deep band of light grey panels across the top of the whole
  // front (the brand names left out). ref: SV Aug 2024 (5.57421,-0.25068 h347) and (5.57447,-0.25112 h68)
  {
    id: 'ob@-3403.3,-3900.3', floors: 2, groundH: 4.8, floorH: 2.8,
    skin: [
      { sides: { facing: 213 }, floors: [0, 0], skin: { kind: 'shops', module: 5.0, pier: '#55595d', finish: 'acp', glazed: 0.6, closed: 0.25, shutters: ['#4c5054'], openH: 4.2 } },
      { floors: [1, 1], skin: { kind: 'solid', wall: '#d7d5ce', finish: 'acp', panel: [3.0, 1.4], joint: '#a8a69f' } },
      { skin: { kind: 'solid', wall: '#55595d', finish: 'ribbed' } },
    ],
    roof: { parapet: 0.4, coping: '#d7d5ce' },
  },
  // Obrapa House: four storeys in light grey render with darker grey bands, brown-glazed windows, a recessed middle bay
  // with cream-balustraded balconies on the two top floors; the first floor's white-balustered balcony runs along the
  // front over the bank's red fascia, and white round arches carry the front of the ground floor (the bank's name
  // and the banners left out). ref: SV Sept 2024 (5.57348,-0.24994 h231) and (5.57336,-0.24973 h270)
  bld('w1143668643', 'Obrapa House', { floors: 4, groundH: 4.2, floorH: 3.3, wall: '#c9cbcc', trim: '#ece9e2', win: 'bronze', winW: 1.6, winH: 1.3, module: 3.4,
    frame: '#3d3633', ledges: true, front: { facing: 30 }, shops: true, shopsClosed: 0, shopsGlazed: 0.8, shutters: ['#d8d8d4'],
    extra: {
      ground: {
        arcade: [{ sides: { facing: 30 }, floors: 1, module: 3.6, depth: 1.8, colW: 0.5, colour: '#ece9e2', arch: true }],
        canopies: [{ sides: { facing: 30 }, at: 0.6, w: 11, depth: 2.0, h: 3.5, t: 0.7, colour: '#d6252b' }],
      },
      balconies: [
        { sides: { facing: 30 }, floors: [1, 1], depth: 2.0, slab: '#ece9e2', rail: 'bars', railColour: '#ecebe6' },
        { sides: { facing: 30 }, floors: [2, 3], every: 3, w: 1, depth: 0.9, slab: '#e7dcc0', rail: 'bars', railColour: '#e7dcc0' },
      ],
    } }),
  // A new four-storey block in dark grey: three floors of glazing in a big grid across the front over the shop, the
  // top of the front a dark grey panel wall (covered in the dealer's brand boards, left out), the sides dark grey with
  // a few small windows, floodlights on the parapet. ref: SV Sept 2024 (5.57342,-0.24983 h223) and
  // (5.57328,-0.24959 h258)
  {
    id: 'w1143668637', floors: 4, groundH: 4.6, floorH: 3.6,
    skin: [
      { sides: { facing: 29 }, floors: [0, 2], skin: { kind: 'curtain', module: 1.6, mullion: '#3c3f43', glass: glass('dark', { lit: 'busy' }), transom: 1.8 } },
      { sides: { facing: 29 }, skin: { kind: 'solid', wall: '#3f4246', finish: 'acp', panel: [1.6, 1.2], joint: '#2c2e31' } },
      { skin: { kind: 'punched', wall: '#5a5d61', finish: 'render', module: 6.0, win: [0.9, 0.9], sill: 1.6, reveal: 0.12, frame: '#3c3f43', glass: glass('dark') } },
    ],
    roof: { parapet: 1.0, coping: '#3f4246' },
  },
  // ref: SV Sept 2024 (5.57342,-0.24983 h215) and (5.57324,-0.24952 h263)
  skip('ob@-3316.0,-4070.5', 'a sliver along the east flank of the dark grey block, over its covered side passage: no building of its own'),
  // The sandy forecourt in front of the rose shop row and the buff breeze-block block is open (a kiosk, umbrellas, stalls
  // and a billboard); these two footprints drew a two-storey house and a block there that hid both from the road.
  // ref: SV Aug 2024 (5.57207,-0.24713 h19)
  skip('w731062468', 'stale footprint on the open forecourt by the rose shop row: stalls and a kiosk now'),
  skip('ob@-3014.2,-4147.0', 'stale footprint on the open forecourt by the rose shop row: stalls and a kiosk now'),
  // Four storeys in dirty white render: galleries along the front of all three upper floors between square piers,
  // their rails of curled ironwork, dark-framed windows and doors behind, shops with grey roller shutters below (some
  // piers painted orange), flat roof. ref: SV Sept 2024 (5.57324,-0.24952 h247) and (5.57308,-0.24927 h277)
  bld('w731063421', '', { floors: 4, groundH: 3.8, floorH: 3.2, wall: '#e2ddd0', trim: '#d9d4c7', win: 'dark', winW: 1.3, winH: 1.6, perModule: 2, module: 4.0,
    frame: '#4c3d32', pilasters: true, front: { facing: 28 }, shops: true, shopModule: 4.0, shopsClosed: 0.6, shutters: ['#8e9296', '#a4a7aa'],
    balcony: { floors: [1, 3], rail: 'lattice', colour: '#d6d6d1', depth: 1.4 }, parapet: 0.6 }),
  // w1143668650 (behind the next block, back from the road) is hidden in both pictures and in the neighbours' (behind
  // the white block and the breeze-block building, a container lorry in front): left to the procedural shell.
  // A white three-storey block between the balconied block and the pierced-block building: the top floor behind
  // square columns under a projecting slab, a small white-railed balcony at its east end, shops below (seen over a
  // parked container and from along the road). ref: SV Sept 2024 (5.57314,-0.24936 h230) and (5.57303,-0.24918 h271)
  bld('w1364228906', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#ecebe6', trim: '#e2e1dc', win: 'dark', winW: 1.2, winH: 1.3, module: 3.2, frame: '#55595c',
    ledges: true, front: { facing: 28 }, shops: true, shutters: ['#8e9194'], parapet: 0.6 }),
  // Set back behind an open sandy forecourt: three storeys in warm yellow render, the corner piers and a pier up the
  // middle clad in brown rubble stone, blue-framed windows, glazed doors on the ground floor, a hipped green sheet
  // roof. ref: SV Sept 2024 (5.57303,-0.24918 h230) and (5.57288,-0.24892 h264)
  bld('w1143668649', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#e4c88e', trim: '#9b7d62', win: 'clear', winW: 1.2, winH: 1.4, perModule: 2, module: 6.0,
    frame: '#2f5f9a', pilasters: true, front: { facing: 30 }, roof: 'hip', roofColour: '#5f9672', pitch: 0.35, eaves: 0.7 }),
  // Three storeys in white render under a low hipped sheet roof with wide eaves: lock-ups with grey steel doors (one
  // blue), the first floor set back behind a gallery whose solid parapet is pierced with rows of small vents, the top
  // floor's front a full-height screen of patterned breeze blocks. ref: SV Sept 2024 (5.57303,-0.24918 h242) and
  // (5.57288,-0.24892 h281)
  withRules(bld('w731063420', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#ebe9e3', win: 'dark', winW: 1.2, winH: 1.4, module: 3.4, frame: '#6a6d70',
    front: { facing: 29 }, shops: true, shopsClosed: 0.8, shopsGlazed: 0, shutters: ['#6e7175', '#3c6fa8'],
    balcony: { floors: [1, 1], rail: 'solid', colour: '#ebe9e3', depth: 1.6 }, roof: 'hip', roofColour: '#8a8074', pitch: 0.15, eaves: 0.9 }),
  [{ sides: { facing: 29 }, floors: [2, 2], skin: { kind: 'solid', wall: '#e6e4de', finish: 'louvre' } }]),
  // The Goil filling station's canopy over the pumps: a flat roof with a deep fascia in the brand's orange on orange
  // columns (the logo left out); the station's shop stands behind it. ref: SV Aug 2024 (5.57331,-0.24913 h61) and
  // (5.57343,-0.24937 h95)
  { id: 'w731069262', name: 'BoilMax', floors: 1, groundH: 5.8,
    skin: [{ skin: { kind: 'open', module: 7.5, colW: 0.6, colour: '#e0582f', fascia: 1.1, fasciaColour: '#e8582e' } }],
    roof: { parapet: 0, deck: '#dd6a3a' } },
  // J.C Quaye: two storeys at the back of a paved forecourt, its gable end to the road: salmon-pink render over a grey
  // ground floor with panels of buff breeze blocks either side of a barred door, three windows in grey surrounds
  // upstairs, a gabled brown sheet roof. ref: SV Aug 2024 (5.57270,-0.24866 h218) and (5.57256,-0.24843 h251)
  bld('w731067637', 'J.C Quaye', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#e8b8a2', base: '#a8a8a5', trim: '#9b9a97', win: 'dark', winW: 1.4, winH: 1.2,
    module: 3.6, frame: '#3b3a38', surrounds: true, front: { facing: 29 }, roof: 'gable', roofColour: '#74483a', pitch: 0.35, eaves: 0.7 }),
  // Two storeys: the ground floor clad in cobalt-blue tiles, the upper floor in cream tiles, wide dark windows in blue
  // frames on both, a small gabled porch over the door in the middle, the sheet roof hidden behind a low parapet.
  // ref: SV Aug 2024 (5.57277,-0.24823 h49) and (5.57288,-0.24840 h87)
  bld('ob@-3104.3,-4096.2', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#e7e2d2', finish: 'tile', base: '#4f63ae', win: 'dark', winW: 2.2, winH: 1.4,
    module: 4.0, frame: '#3a4f8c', front: { facing: 210 }, parapet: 0.5,
    extra: { ground: { canopies: [{ sides: { facing: 210 }, at: 0.42, w: 5.5, depth: 1.8, h: 3.0, t: 0.3, colour: '#e7e2d2' }] } } }),
  // Three storeys of unpainted cement render under a low mono-pitch sheet roof with a deep overhang: galleries along
  // the front of both upper floors behind rusty steel rails on concrete brackets, white-framed windows, shops below
  // (some boarded with plywood). ref: SV Aug 2024 (5.57244,-0.24774 h2) and (5.57259,-0.24795 h64)
  bld('w694847209', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#a38f74', finish: 'concrete', win: 'clear', winW: 1.0, winH: 1.2, module: 3.0, frame: '#e4e2dc',
    front: { facing: 212 }, shops: true, shopsClosed: 0.6, shutters: ['#b38a5c', '#e3e1db'],
    balcony: { floors: [1, 2], rail: 'bars', colour: '#6b5442', slab: '#9c8b74', depth: 1.4 }, roof: 'skillion', roofColour: '#7b5c46', pitch: 0.08, eaves: 0.8 }),
  // Two buildings on one outline: along the road a two-storey row of shops in dusky rose with a checkerboard of maroon
  // and pale squares along the upper floor and a gallery with white balusters, and behind it a three-storey block in
  // cream-yellow with a row of white-framed windows under a hipped red sheet roof (its top storey drawn over the rear
  // half). ref: SV Aug 2024 (5.57219,-0.24731 h18) and (5.57231,-0.24751 h47)
  bld('ob@-3004.1,-4118.7', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#b8707a', trim: '#e6dad5', win: 'dark', winW: 1.2, winH: 1.3, module: 3.2, frame: '#5a3a3a',
    front: { facing: 215 }, shops: true, shopsClosed: 0.6, shutters: ['#8d9092'], balcony: { floors: [1, 1], rail: 'bars', colour: '#e6dad5', depth: 1.4 }, parapet: 0.4,
    extra: {
      parts: [{ anchor: { side: { facing: 35 }, at: 0.5, w: 28, d: 12, out: 0 }, floors: [2, 2],
        skin: [{ skin: { kind: 'punched', wall: '#e8d9a8', finish: 'render', module: 2.4, win: [1.1, 1.2], sill: 0.9, reveal: 0.15, frame: '#ecebe6', glass: glass('dark') } }],
        roof: { hip: { pitch: 0.35, overhang: 0.6, colour: '#c55a4e', finish: 'metal' } } }],
    } }),
  // Ghana Police Church: a tall single-storey hall in pale yellow render with its big gable to the road, one window
  // high in the gable over the church's name board (left out), small high windows along the sides, a low columned
  // porch across the front, a red-brown sheet roof. ref: SV Sept 2024 (5.57186,-0.24725 h196) and
  // (5.57173,-0.24704 h228)
  kernel('w642139825', 'Ghana Police Church', 1, '#ece4b4', '#8c4a3a', { roof: 'gable', pitch: 0.45, groundH: 5.8, eaves: 0.5 }),
  // Three storeys of buff render under a low hipped blue sheet roof: the upper floors' front panels of large patterned
  // breeze blocks with short white balustrades between them, shops with blue shutters on the ground floor.
  // ref: SV Aug 2024 (5.57207,-0.24713 h19) and (5.57224,-0.24740 h52)
  withRules(bld('ob@-2989.5,-4137.4', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#c6b092', win: 'dark', winW: 1.0, winH: 1.2, module: 3.6, frame: '#6a5a48',
    front: { facing: 218 }, shops: true, shopsClosed: 0.7, shutters: ['#3a6fb5', '#5d84bf'], roof: 'hip', roofColour: '#3f6db0', pitch: 0.2, eaves: 0.6 }),
  [{ sides: { facing: 218 }, floors: [1, 2], skin: { kind: 'solid', wall: '#cdb999', finish: 'louvre' } }]),
  // Behind a big tree south of the road: four storeys in cream render with a yellow pier at the corner, rows of
  // white-framed windows, a gabled red-brown roof (seen through the leaves). ref: SV Aug 2024 (5.57050,-0.24499 h203)
  // and (5.57040,-0.24480 h236)
  bld('w741753785', '', { floors: 4, groundH: 3.3, floorH: 3.0, wall: '#ece3c4', trim: '#d9a843', win: 'clear', winW: 1.6, winH: 1.5, module: 3.0, frame: '#ecebe6',
    front: { facing: 31 }, roof: 'gable', roofColour: '#8a4a38', pitch: 0.35, eaves: 0.6 }),
  // Three storeys: shops with grey shutters and a glazed front on the ground floor, a white first floor with a long row
  // of round-arched windows, and a top storey still in bare grey blockwork with open holes for windows (the shop signs
  // left out). ref: SV Aug 2024 (5.57011,-0.24434 h232) and (5.56997,-0.24410 h259)
  withRules(bld('w741754063', '', { floors: 3, groundH: 4.0, floorH: 3.4, wall: '#e8e6e0', trim: '#e2e0da', win: 'dark', winW: 1.4, winH: 1.7, module: 2.6, frame: '#3e3a36',
    surrounds: true, front: { facing: 30 }, shops: true, shopModule: 4.2, shutters: ['#8e9194', '#a3a6a8'], parapet: 0.2 }),
  [{ floors: [2, 2], skin: { kind: 'punched', wall: '#9d9a92', finish: 'concrete', module: 3.0, win: [1.1, 1.0], sill: 1.1, reveal: 0.2, frame: '#7d7a73', glass: glass('dark', { lit: 'never' }) } }]),
  // Three storeys in terracotta-pink render with maroon columns: shops on the ground floor, a gallery with silver rails
  // along the first floor, the top floor a loggia of round arches behind rails, a hipped sand-coloured sheet roof with
  // deep eaves (a restaurant's name along the front left out). ref: SV Aug 2024 (5.56983,-0.24386 h200) and SV Sept
  // 2024 (5.56969,-0.24362 h231)
  bld('w642151526', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#e48f6e', trim: '#8f2f2b', win: 'dark', winW: 1.4, winH: 1.7, module: 3.2, frame: '#4a3530',
    pilasters: true, front: { facing: 34 }, shops: true, shopsGlazed: 0.4, shutters: ['#8e9194'],
    balcony: { floors: [1, 2], rail: 'bars', colour: '#cfd1d3', slab: '#e9c5b5', depth: 1.6 }, roof: 'hip', roofColour: '#b3a271', pitch: 0.3, eaves: 0.9 }),
  // Two storeys in peach render with a red coping: small windows under little sheet hoods and a panel of breeze blocks
  // upstairs; the row of shops along its front is the next outline (its front edge counts as shared with that one-storey
  // row, so party walls are off here, or the upper floor's windows would be blanked). ref: SV Aug 2024 (5.56975,-0.24375
  // h195) and SV Sept 2024 (5.56959,-0.24344 h231)
  bld('r15449340', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#e9a586', trim: '#bd4a3c', win: 'dark', winW: 1.2, winH: 1.1, module: 3.4, frame: '#5a3a30',
    front: { facing: 32 }, parapet: 0.6, extra: { party: false } }),
  // Along the front of the peach block: a row of shops under a lean-to of red sheeting.
  // ref: SV Sept 2024 (5.56969,-0.24362 h193) and (5.56954,-0.24334 h236)
  bld('ob@-2625.7,-4496.3', '', { floors: 1, groundH: 3.2, wall: '#e3a384', front: { facing: 30 }, shops: true, shopsClosed: 0.5, shutters: ['#5a4a42', '#8e9194'],
    roof: 'skillion', roofColour: '#b8493b', pitch: 0.12, eaves: 0.8 }),
  // Grace Chapel International: a three-storey front block in light peach render with wide dark-framed windows, a
  // projecting ledge under the top floor and the church's name in raised letters along it (left out), a rounded stair
  // tower of glass blocks at the east end of the front, the auditorium rising a storey higher behind.
  // ref: SV Sept 2024 (5.56959,-0.24344 h194) and (5.56941,-0.24312 h233)
  bld('w1140385604', 'Grace Chapel International', { floors: 3, groundH: 3.8, floorH: 3.4, wall: '#e9c7a9', trim: '#e3bc9b', win: 'dark', winW: 1.8, winH: 1.4,
    module: 3.4, frame: '#3a3533', ledges: true, front: { facing: 31 }, parapet: 1.2,
    extra: {
      parts: [
        { inset: 9, floors: [3, 3], skin: [{ skin: { kind: 'punched', wall: '#e6c3a4', finish: 'render', module: 4.0, win: [2.4, 1.4], sill: 1.0, reveal: 0.15, frame: '#5e5a56', glass: glass('clear') } }],
          roof: { parapet: 0.8, coping: '#e3bc9b' } },
        { anchor: { side: { facing: 31 }, at: 0.04, w: 4.5, d: 3.0, out: 0.6 }, round: 2.0, floors: [0, 3],
          skin: [{ skin: { kind: 'curtain', module: 1.2, mullion: '#e3bc9b', mullionW: 0.12, glass: glass('clear', { tint: '#a9bcc2', refl: 0.2, rooms: false }), transom: 1.1 } }],
          roof: { parapet: 0.5, coping: '#e3bc9b' } },
      ],
    } }),
  // A one-storey lock-up shed at the First Light stop, painted all over with a drinks advert (left out: drawn as plain
  // cream paint). ref: SV Aug 2024 (5.56948,-0.24278 h53) and (5.56962,-0.24304 h104)
  kernel('ob@-2509.8,-4466.7', '', 1, '#dccfae', '#8b8d8c', { roof: 'flat', groundH: 3.6 }),
  // Two storeys in faded yellow render, grimy: the upper floor's panelled brown doors open onto a gallery behind grey
  // steel rails, carried on square pillars in front of the shops below (the shop signs left out).
  // ref: SV Aug 2024 (5.56862,-0.24156 h244) and (5.56844,-0.24133 h280)
  bld('w1148945680', '', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#d6c68e', trim: '#cbbb86', win: 'dark', winW: 1.5, winH: 2.2, sill: 0.1, module: 4.2,
    frame: '#7a5a3c', front: { facing: 29 }, shops: true, shutters: ['#8a8c8a'], arcade: { depth: 1.8, module: 4.2 },
    balcony: { floors: [1, 1], rail: 'bars', colour: '#8a8d8f', depth: 1.8 }, parapet: 0.6 }),
  // Behind a boundary wall well back from the road: a white bungalow with blue window frames and a hipped rusty brown
  // sheet roof, one of a group round a yard. ref: SV Aug 2024 (5.56850,-0.24140 h201); the far view (5.56836,-0.24116
  // h253) shows only the shop block in front of it.
  kernel('w1148945673', '', 1, '#ecebe6', '#7b5a44', { roof: 'hip', pitch: 0.35, groundH: 3.3, eaves: 0.5 }),
  // North of the blue glass corner block across a narrow yard: two storeys in ochre render under a thin flat roof slab
  // that overhangs all round, dark-framed windows (a band of glazing at the south end of the upper floor), shops below
  // under a blue awning (a diaper seller's sign left out). Its own two pictures show it only past the corner block's
  // side; the corner block's far view shows its west and south faces. ref: SV Aug 2024 (5.56847,-0.24108 h33),
  // (5.56842,-0.24099 h36) and (5.56857,-0.24125 h80)
  bld('ob@-2311.3,-4552.4', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#ddac60', win: 'dark', winW: 1.6, winH: 1.3, module: 3.2, frame: '#4a3a2e',
    front: { facing: 211 }, shops: true, shopsClosed: 0.4, shutters: ['#8e9194', '#6f7a86'], awnings: ['#2f5fae'], parapet: 0.2,
    extra: { tiers: [{ floors: [0, 1], cap: { d: 0.7, h: 0.25, colour: '#d6a55a' } }] } }),
  // At the corner of the junction: two storeys of blue glass and white panels on blue steel columns, the ground
  // floor's shops set back beneath; the west face white panels with blue glass at its edges, the south and the cut
  // corner blue glass, a deep white panel band round the top (a billboard on the roof left out).
  // ref: SV Aug 2024 (5.56842,-0.24099 h36) and (5.56857,-0.24125 h80)
  {
    id: 'w746935055', floors: 3, groundH: 4.4, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'shops', module: 4.0, pier: '#2f5d9a', finish: 'acp', glazed: 0.5, closed: 0.2 } },
      { sides: { facing: 263, spread: 35 }, skin: { kind: 'solid', wall: '#dfe0dd', finish: 'acp', panel: [1.6, 1.8], joint: '#a9abaa' } },
      { skin: { kind: 'curtain', module: 1.6, mullion: '#2b4f86', glass: glass('blue'), transom: 1.8 } },
    ],
    ground: { colonnade: { inset: 2.4, module: 4.5, colW: 0.45, colour: '#2f5d9a' } },
    roof: { parapet: 1.4, coping: '#dfe0dd' },
  },
  // Three storeys: shops under a yellow fascia on the ground floor, a gallery with blue rails along the pale green first
  // floor, the pink top floor with a white curled-iron balcony and a pedimented porch on round columns at the east
  // end, a hipped rusty sheet roof. ref: SV Aug 2024 (5.56826,-0.24098 h186) and (5.56813,-0.24074 h262)
  withRules(bld('ob@-2324.5,-4636.7', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#e8cec2', trim: '#e2b83c', win: 'dark', winW: 1.2, winH: 1.3, module: 3.0,
    frame: '#5a4a3e', front: { facing: 32 }, shops: true, shutters: ['#3f7a5a', '#8a8d8f'], roof: 'hip', roofColour: '#7d6a5c', pitch: 0.3, eaves: 0.6,
    extra: {
      balconies: [
        { sides: { facing: 32 }, floors: [1, 1], depth: 1.4, slab: '#e2b83c', rail: 'bars', railColour: '#3b62a8' },
        { sides: { facing: 32 }, floors: [2, 2], depth: 1.3, slab: '#d9d6cf', rail: 'lattice', railColour: '#ecebe6' },
      ],
    } }),
  [{ sides: { facing: 32 }, floors: [1, 1], skin: { kind: 'punched', wall: '#d5d4a2', finish: 'render', module: 3.0, win: [1.2, 1.9], sill: 0.2, reveal: 0.15, frame: '#3b62a8', glass: glass('dark') } }]),
  // Behind the grey two-storey with roller shutters and a curled-iron gallery (that building stands on w1148945668 at
  // the road, busiaHwy9; this spec first described it here): a plain two-storey in grey render, hidden from the road.
  // ref: SV Aug 2024 (5.56813,-0.24074 h205)
  kernel('w1148945669', '', 2, '#a29d92', '#8e8a82', { roof: 'flat', groundH: 3.4, floorH: 3.2 }),
  // A two-storey house faced in crazy-paving stone, its west wing in grey render: wide barred windows on both floors,
  // a low sheet roof with a deep flat overhang. ref: SV Aug 2024 (5.56798,-0.24050 h197) and (5.56784,-0.24025 h256)
  bld('w1148945666', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#d7c6a6', finish: 'stone', win: 'dark', winW: 2.4, winH: 1.4, module: 4.2, frame: '#3a3a38',
    bars: '#3a3a38', front: { facing: 31 }, roof: 'hip', roofColour: '#8e8a82', pitch: 0.08, eaves: 1.0 }),
];
