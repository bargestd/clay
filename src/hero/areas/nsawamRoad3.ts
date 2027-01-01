// Nsawam Road (N6) from the Achimota end (the Accra-Kumasi road slip at GH Media School) south through Achimota Old
// Station, Abeka and Apenkwa to Tesano (the police station), batch 3 (the route streets). Street View look-only, Aug to
// Oct 2024. Written from the batch file. Brands, logos, signboards, billboards, banners and painted wall adverts are
// left out; the walls under them are drawn. Filling-station canopies keep their brand colours, without the logos.
//
// Left out (the procedural shell stays): w748995784 (behind the shoe stalls and kiosks on the east side at Achimota Old
// Station; neither picture shows anything of it above the stalls) and ob@-701.4,-515.5 (behind the high painted wall
// and the trees opposite the AMIC building at Tesano; only a glimpse of a cream wall through the leaves).
import { bld, frame, kernel, shed, glass } from '../kit';
import type { HeroSpec, Hex, SkinRule } from '../types';

/** Prepend a skin rule to a spec made by a helper (an upper floor of shops, a wall that differs). */
const withRule = (s: HeroSpec, r: SkinRule): HeroSpec => ({ ...s, skin: [r, ...s.skin] });

const PRIME_RED: Hex = '#d23b35';
const AMIC_TILE: Hex = '#a0abd8';
const AMIC_GOLD: Hex = '#cf9f3c';
const AMIC_ROOF: Hex = '#8d4634';

/** The AMIC Medicare building at Tesano: lilac-blue tiles with white tile pilasters between the bays, blue glass in
 *  gold frames, a gold band round the top of the fourth storey, a fifth storey of blue glass set back under a thin
 *  red-brown roof edge, the ground floor glazed. */
const amic = (id: string, inset: number): HeroSpec => bld(id, '', {
  floors: 5, groundH: 4.2, floorH: 3.4, wall: AMIC_TILE, finish: 'tile', trim: '#eceef0', pilasters: true,
  win: 'blue', frame: '#c99a3a', winW: 2.2, winH: 1.7, module: 3.6, front: { facing: 87 },
  shops: true, shopsClosed: 0, shopsGlazed: 0.9,
  extra: {
    tiers: [
      { floors: [0, 3], cap: { d: 0.2, h: 1.1, colour: AMIC_GOLD } },
      { floors: [4, 4], inset, skin: [{ skin: { kind: 'curtain', module: 1.6, mullion: '#23408f', glass: glass('blue') } }] },
    ],
    roof: { parapet: 0.3, coping: AMIC_ROOF, canopy: { overhang: 0.7, t: 0.3, colour: AMIC_ROOF } },
  },
});

export const specs: HeroSpec[] = [
  // --- the Accra-Kumasi road slip by GH Media School (Achimota) ---

  // A grey block of four storeys: light grey render, dark windows under small grey hoods, a deep balcony with a solid
  // brown-tiled front across the third storey, the top storey set back behind the roof terrace with an orange box at
  // one end, a home-decor shop glazed on the ground floor. ref: SV Oct 2024 (5.62137,-0.23139 h242; 5.62115,-0.23118 h284)
  bld('w743332693', '', { floors: 4, groundH: 4.0, floorH: 3.2, wall: '#c9cac6', trim: '#e3e3df', win: 'dark', frame: '#3a3d40',
    winW: 1.6, winH: 1.4, module: 3.0, front: { facing: 85, spread: 60 }, shops: { facing: 36, spread: 20 }, shopsClosed: 0, shopsGlazed: 0.8,
    balcony: { floors: [2, 2], every: 1, w: 1, depth: 1.2, rail: 'solid', colour: '#9b6a55', slab: '#9b6a55' },
    extra: {
      tiers: [{ floors: [0, 2] }, { floors: [3, 3], inset: 2.0,
        skin: [{ skin: { kind: 'punched', wall: '#e39a3c', finish: 'render', module: 3.0, win: [1.4, 1.4], sill: 0.9, reveal: 0.15, frame: '#3a3d40', glass: glass('dark') } }] }],
      roof: { parapet: 0.9, coping: '#e3e3df' },
    } }),
  // In front of it, the insurance office: one tall storey of cream walls behind a red frame, the red piers curving out
  // into arches under a deep red fascia, a glazed door; a white stair climbs onto its roof.
  // ref: SV Sept 2024 (5.62127,-0.23127 h239; 5.62108,-0.23113 h286)
  bld('w743332681', '', { floors: 1, groundH: 5.0, wall: '#ece6d6', trim: PRIME_RED, win: 'dark', winW: 1.8, winH: 2.6, sill: 0.4,
    module: 3.6, front: { facing: 80, spread: 55 }, arcade: { depth: 1.2, module: 3.8, colour: PRIME_RED, arch: true }, parapet: 1.4 }),
  // Its south end, the same red arches and cream wall, the stair against it. ref: SV Sept 2024 (5.62127,-0.23127 h245)
  bld('w743332690', '', { floors: 1, groundH: 5.0, wall: '#ece6d6', trim: PRIME_RED, win: 'dark', winW: 1.8, winH: 2.6, sill: 0.4,
    module: 3.6, front: { facing: 127 }, arcade: { depth: 1.2, module: 3.7, colour: PRIME_RED, arch: true }, parapet: 1.4 }),

  // --- Achimota Old Station, the east side ---

  // Three storeys of mint-green render along the road: green roller shutters on the ground floor, galleries the whole
  // length on both upper floors (green railings on the first, white on the second), windows with curtains behind
  // them, steel stairs up at the ends, a low brown sheet roof on deep eaves.
  // ref: SV Oct 2024 (5.62095,-0.23093 h71; 5.62115,-0.23106 h116)
  bld('w608908603', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#88c292', trim: '#78b383', win: 'clear', frame: '#eef0ec',
    winW: 1.2, winH: 1.4, module: 3.2, front: { facing: 239 }, shops: true, shutters: ['#2f9b55', '#3a8f58'], shopsClosed: 0.7, shopsGlazed: 0,
    roof: 'hip', roofColour: '#7a5a4c', pitch: 0.12, eaves: 0.8,
    extra: { balconies: [
      { sides: { facing: 239 }, floors: [1, 1], every: 1, w: 1, depth: 1.5, slab: '#86bd90', rail: 'bars', railColour: '#3f9e5e' },
      { sides: { facing: 239 }, floors: [2, 2], every: 1, w: 1, depth: 1.5, slab: '#86bd90', rail: 'bars', railColour: '#e9ece6' },
    ] } }),
  // A big warehouse behind a wall and the roadside kiosks: grey block walls under a long hipped roof of tan-brown sheet.
  // ref: SV Oct 2024 (5.62059,-0.23070 h48)
  shed('w610859163', 'Cheng Gong Ghana Limited', 5.5, '#9a968e', '#b8876a', { roof: 'hip', wallMat: 'block', pitch: 0.2 }),

  // --- Achimota Old Station, the west side ---

  // An old arcaded building of two storeys in weathered salmon render: round arches along the front, a balustraded
  // loggia behind the upper ones (drawn as two-storey arches), a flat roof; its north end a plainer yellow block a
  // little taller, with one row of windows. ref: SV Oct 2024 (5.61999,-0.23052 h223; 5.61973,-0.23041 h291)
  bld('w745435013', '', { floors: 2, groundH: 3.8, floorH: 3.6, wall: '#dc9c7a', trim: '#e6b896', win: 'dark', winW: 1.2, winH: 1.6,
    module: 4.6, front: { facing: 81 }, parapet: 0.8,
    extra: {
      ground: { arcade: [{ sides: { facing: 81 }, at: 0.36, w: 16.5, floors: 2, module: 4.1, depth: 2.2, colW: 0.6, colour: '#dc9c7a', arch: true }] },
      parts: [{ anchor: { side: { facing: 351 }, at: 0.5, w: 11.8, d: 6.5 }, floors: [0, 1], floorH: 3.9,
        skin: [{ skin: { kind: 'punched', wall: '#e3b640', finish: 'render', module: 3.4, win: [1.2, 1.5], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } }],
        roof: { parapet: 0.8, coping: '#d9a936' } }],
    } }),
  // Naa-Densua Plaza (its name on the front gable): three storeys of ochre-yellow render, tall windows behind grid
  // bars, the middle bay recessed between round blue columns under a front gable, a grey-green hipped sheet roof.
  // ref: SV Oct 2024 (5.61956,-0.23035 h265; 5.61928,-0.23027 h301)
  bld('w745435014', 'Naa-Densua Plaza', { floors: 3, groundH: 3.6, floorH: 3.4, wall: '#e2b764', trim: '#d4a24c', win: 'clear',
    winW: 1.6, winH: 1.9, module: 3.4, bars: '#4a4a48', front: { facing: 51 }, roof: 'hip', roofColour: '#56695f', pitch: 0.3, eaves: 0.6 }),
  // The filling station's small canopy on its forecourt by the tyre shed: an orange fascia on grey columns.
  // ref: SV Oct 2024 (5.61871,-0.23011 h314; 5.61891,-0.23017 h242)
  {
    id: 'ob@-1140.9,984.2', name: 'Subtotal', floors: 1, groundH: 5.0,
    skin: [{ skin: { kind: 'open', module: 6.6, colW: 0.5, colour: '#dcdad6', fascia: 1.0, fasciaColour: '#e4572a' } }],
    roof: { parapet: 0 },
  },
  // Two storeys of yellow render: shops on the ground floor behind a timber kiosk, a row of upper windows (one behind
  // bars, the others pasted with posters), a long signboard along the top (left out), a flat roof.
  // ref: SV Oct 2024 (5.61837,-0.23000 h267; 5.61809,-0.22992 h299)
  bld('w742972670', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#e8c75c', trim: '#d9b84e', win: 'clear', frame: '#e8e6e0', bars: '#55524c',
    winW: 1.2, winH: 1.4, module: 3.6, front: { facing: 73 }, shops: true, parapet: 0.6 }),

  // --- Abeka, the east side ---

  // 70 Nsawam Road: three storeys of beige and salmon render, deep galleries with dark steel railings on round columns
  // across both upper floors (the first floor's wall yellow behind them), shops below behind banners, a deep parapet
  // band and a water tank on the flat roof. ref: SV Oct 2024 (5.61862,-0.22999 h94; 5.61894,-0.23008 h139)
  bld('w746765286', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#e2c7a4', trim: '#d8cdb5', win: 'clear', frame: '#5a4a3c',
    winW: 1.4, winH: 1.6, module: 3.2, front: { facing: 246 }, shops: true, shutters: ['#7d8287', '#5f6f8a'],
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.8, rail: 'bars', colour: '#55585a', slab: '#d8cdb5' }, parapet: 1.2, plant: 1 }),
  // The Shell station's canopy: white under a yellow fascia with a red line, in two parts at slightly different heights.
  // ref: SV Oct 2024 (5.61831,-0.22990 h74; 5.61852,-0.22996 h116)
  {
    id: 'w742357042', name: 'Snail', floors: 1, groundH: 5.6,
    skin: [{ skin: { kind: 'open', module: 7.5, colW: 0.5, colour: '#e9e9e6', fascia: 1.0, fasciaColour: '#f2c230', stripe: '#d8312a' } }],
    roof: { parapet: 0 },
  },
  // CalBank: two storeys, the road front a grid of dark glass framed in yellow, the other walls cream render with a few
  // windows, a deep yellow-orange fascia round the top. ref: SV Oct 2024 (5.61799,-0.22981 h93; 5.61831,-0.22990 h134)
  {
    id: 'w746765283', name: 'CalBank', floors: 2, groundH: 4.2, floorH: 3.8,
    skin: [
      { sides: { facing: 254 }, skin: { kind: 'curtain', module: 1.5, mullion: '#2b2b2b', glass: glass('dark'), transom: 2.2 } },
      { skin: { kind: 'punched', wall: '#ece6d8', finish: 'render', module: 4.5, win: [1.6, 1.4], sill: 0.9, reveal: 0.15, frame: '#3a3a3a', glass: glass('dark') } },
    ],
    roof: { parapet: 0, crown: { h: 1.1, inset: 0, skin: { kind: 'solid', wall: '#f0b323', finish: 'acp' } } },
  },
  // A workshop painted sky blue all over: a tall front storey with a blue steel gate and a sheet-clad upper part, a two-
  // storey hall behind under a grey-blue sheet gable whose end faces the road.
  // ref: SV Oct 2024 (5.61772,-0.22973 h62; 5.61792,-0.22975 h112)
  kernel('w746765273', '', 2, '#76ace0', '#7d8c96', { roof: 'gable', pitch: 0.3, groundH: 4.0, floorH: 3.4 }),
  // Las Palmas: three storeys clad in grey and white tiles in a chequer, on the road front a wide window of blue glass
  // in a white grid on each upper floor, a glazed ground floor, a steel spiral stair at the side, a white sign panel on
  // top (left out). ref: SV Oct 2024 (5.61761,-0.22970 h65; 5.61783,-0.22976 h121)
  {
    id: 'w746765272', name: 'Las Palmas', floors: 3, groundH: 4.2, floorH: 3.6,
    skin: [
      { sides: { facing: 260 }, floors: [0, 0], skin: { kind: 'shops', module: 3.2, pier: '#5d6064', finish: 'tile', closed: 0, glazed: 0.9 } },
      { sides: { facing: 260 }, floors: [1, 2], skin: { kind: 'punched', wall: '#9a9c9e', finish: 'tile', module: 9.0, win: [6.4, 2.0], sill: 0.7, reveal: 0.15,
        frame: '#eceae6', glass: glass('blue'), lights: 6 } },
      { skin: { kind: 'mosaic', module: 1.2, rows: 3, colours: ['#5b5e62', '#e9e8e4'], finish: 'tile',
        windows: { every: 4, w: 1.0, h: 1.3, sill: 0.9, frame: '#eceae6', glass: glass('blue') } } },
    ],
    roof: { parapet: 1.4, coping: '#e9e8e4' },
  },
  // Two storeys of white render: shops on the ground floor under a green sheet awning on posts, an upper floor of shop
  // units behind grey roller shutters along a gallery with a blue steel railing and blue posts, a long signboard
  // along the top (left out), the north end bare brown block.
  // ref: SV Oct 2024 (5.61743,-0.22962 h45; 5.61761,-0.22970 h127)
  withRule(bld('w746765271', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#e6e3dc', trim: '#d8d4cb', win: 'clear', winW: 1.4, winH: 1.4,
    module: 3.4, front: { facing: 260 }, shops: true, shutters: ['#8d9196', '#6f7a86'], awnings: ['#4f8a5a'], awningD: 2.4,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.6, rail: 'bars', colour: '#2f55a0', slab: '#cfcac0' }, parapet: 1.3 }),
    { sides: { facing: 260 }, floors: [1, 1], skin: { kind: 'shops', module: 3.4, pier: '#e6e3dc', shutters: ['#9a9c9e', '#8d9093'], openH: 2.6, closed: 0.6, glazed: 0.15 } }),

  // --- Abeka, the west side ---

  // Three storeys of weathered grey-beige concrete: shops along the ground floor under rusty sheet awnings, a gallery
  // with crossed-flat railings on each upper floor, rows of windows, a low rusty sheet roof on deep eaves.
  // ref: SV Oct 2024 (5.61748,-0.22972 h274; 5.61721,-0.22964 h313)
  bld('w745434997', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#bfb6a2', trim: '#a9a090', win: 'clear', frame: '#5a5550',
    winW: 1.4, winH: 1.5, module: 3.2, front: { facing: 85 }, shops: true, shopsClosed: 0.4, awnings: ['#8a5a3c', '#7d7f80'], awningD: 2.0,
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.2, rail: 'lattice', colour: '#5b5650', slab: '#b3ab9a' },
    roof: 'hip', roofColour: '#6f6258', pitch: 0.12, eaves: 0.8 }),
  // The second filling station's canopy in the middle of its forecourt: a dark grey fascia with a red edge on pale
  // columns, the shop behind it. ref: SV Oct 2024 (5.61721,-0.22964 h253; 5.61693,-0.22959 h291)
  {
    id: 'w745434950', name: 'Achimota Subtotal', floors: 1, groundH: 5.4,
    skin: [{ skin: { kind: 'open', module: 7.9, colW: 0.6, colour: '#d8d7d3', fascia: 1.1, fasciaColour: '#55585c', stripe: '#d7312a' } }],
    roof: { parapet: 0 },
  },
  // Set back behind the roadside stalls: three storeys of white render with dark windows in white frames and rows of
  // air-conditioners, shops on the ground floor, a deep parapet band (a sign along it, left out) and a railed roof
  // terrace with a small room. ref: SV Oct 2024 (5.61635,-0.22952 h278; 5.61603,-0.22952 h304)
  bld('w745434949', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#ecebe7', trim: '#dcdad4', win: 'dark', frame: '#e8e8e6',
    winW: 1.8, winH: 1.3, module: 3.6, front: { facing: 84 }, shops: true, ledges: true, parapet: 1.6, plant: 1 }),

  // --- Abeka, the east side, south of the junction ---

  // Two storeys of salmon-pink render: shops on the ground floor (a pharmacy among them) under red awnings, the upper
  // floor's windows, a small railed balcony, a hipped brown sheet roof. ref: SV Oct 2024 (5.61623,-0.22942 h91)
  bld('w746765232', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#e7a99a', trim: '#e3d9cf', win: 'clear', frame: '#e8e6e0',
    winW: 1.4, winH: 1.4, module: 3.4, front: { facing: 250 }, shops: true, awnings: ['#d9472b'], roof: 'hip', roofColour: '#8d5a45', pitch: 0.2, eaves: 0.6 }),
  // Behind the stalls and the truck yard: two storeys of pale pink render under a hipped red sheet roof.
  // ref: SV Sept 2024 (5.61595,-0.22939 h79; 5.61568,-0.22933 h48)
  kernel('w746765226', '', 2, '#e6d2c4', '#a5473b', { roof: 'hip', pitch: 0.25 }),

  // --- Achimota Old Station bus stop to the lorry park ---

  // Behind the bus stop: three storeys of light grey render, white-framed windows, a glazed top-floor room and a
  // projecting balcony with glass rails at one end, a flat roof. ref: SV Sept 2024 (5.61536,-0.22937 h269)
  bld('w745593541', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#cbc6ba', trim: '#d9d5cc', win: 'clear', frame: '#eeeeec',
    winW: 1.3, winH: 1.3, module: 3.4, front: { facing: 73 },
    balcony: { floors: [1, 2], every: 5, w: 1, depth: 1.2, rail: 'glass', colour: '#d9d5cc', slab: '#d9d5cc' }, parapet: 1.0 }),
  // A row of single-storey lock-up shops by the road, timber and sheet under rusty sheet roofs (tyres, phones, a
  // lattice gate). ref: SV Sept 2024 (5.61490,-0.22926 h236; 5.61459,-0.22917 h314)
  bld('ob@-1038.2,527.8', '', { floors: 1, groundH: 3.2, wall: '#b3a58c', front: { facing: 82 }, shops: true, shopsClosed: 0.5, shopsGlazed: 0,
    roof: 'hip', roofColour: '#7c6553', pitch: 0.12, eaves: 0.8 }),
  // Across the truck park: an unfinished building, the ground floor rendered white, the upper storey bare grey
  // blockwork with empty window openings and starter bars sticking up from it.
  // ref: SV Sept 2024 (5.61452,-0.22901 h69)
  bld('w748995791', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#b8b3a8', base: '#e6e3dc', finish: 'concrete', win: 'dark',
    winW: 1.5, winH: 1.1, module: 3.2, front: { facing: 267 }, parapet: 0.3 }),
  // The Unity Oil station's canopy: a navy fascia with a white band on white columns.
  // ref: SV Sept 2024 (5.61375,-0.22873 h71; 5.61403,-0.22886 h105)
  {
    id: 'w936528563', name: 'Unity Oil', floors: 1, groundH: 5.8,
    skin: [{ skin: { kind: 'open', module: 7.8, colW: 0.6, colour: '#e8e8e6', fascia: 1.3, fasciaColour: '#2a3d8b', stripe: '#eef0f3' } }],
    roof: { parapet: 0 },
  },

  // --- Kotobabi and Apenkwa ---

  // A single-storey shop of green-painted sheet walls on a raised concrete step, under a long rusty sheet roof carried
  // forward on posts as a veranda. ref: SV Aug 2024 (5.61076,-0.22797 h242)
  kernel('ob@-918.9,70.5', '', 1, '#8ea477', '#8b5e44', { roof: 'gable', pitch: 0.15, groundH: 3.0, eaves: 1.4 }),
  // A car dealer's showroom: one tall storey of white render with blue pilaster strips and blue edges, high vent
  // openings along the top of the walls, a long tan-brown sheet roof with blue verges.
  // ref: SV Aug 2024 (5.61007,-0.22733 h51; 5.61032,-0.22748 h98)
  bld('w651084919', '', { floors: 1, groundH: 4.6, wall: '#e3e3e0', trim: '#2c49a6', pilasters: true, win: 'dark', winW: 2.2, winH: 0.6,
    sill: 3.0, module: 6.0, perModule: 2, roof: 'gable', roofColour: '#a88a68', pitch: 0.18, eaves: 0.6 }),
  // Roadside lock-ups: a long open-fronted shed of timber and green sheet under one low rusty roof on posts.
  // ref: SV Aug 2024 (5.60980,-0.22717 h38 and h44)
  kernel('ob@-787.5,-5.0', '', 1, '#8b8975', '#7c6450', { roof: 'skillion', pitch: 0.08, groundH: 3.0, eaves: 1.2 }),
  // Its back half under the same rusty roof. ref: SV Aug 2024 (5.60980,-0.22717 h44)
  kernel('w651084915', '', 1, '#8b8975', '#7c6450', { roof: 'skillion', pitch: 0.08, groundH: 2.8, eaves: 0.8 }),
  // A pale green sheet-metal shop with double doors under a small rusty gable roof. ref: SV Aug 2024 (5.60980,-0.22717 h55)
  kernel('w651084913', '', 1, '#93a88a', '#8a6a52', { roof: 'gable', pitch: 0.35, groundH: 2.9 }),
  // Papaye (the restaurant's own building): two storeys of pale pink render, red-framed windows, the corners glazed in
  // yellow frames, a glazed ground floor up a flight of steps, a grey metal fascia round the flat roof.
  // ref: SV Aug 2024 (5.60896,-0.22681 h228; 5.60873,-0.22668 h268)
  bld('w697388427', 'Papaye Tesano (Apenkwa)', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#e8cfc6', trim: '#e8b830', surrounds: true,
    win: 'clear', frame: '#c9302c', winW: 1.8, winH: 1.4, module: 3.2, front: { facing: 68 }, shops: true, shopsClosed: 0, shopsGlazed: 0.8,
    shopModule: 3.2, extra: { roof: { parapet: 1.0, coping: '#9ea3a7' } } }),
  // The Apenkwa filling station's canopy: a white fascia with a red line on white columns, the station's shop behind.
  // ref: SV Aug 2024 (5.60871,-0.22649 h60; 5.60888,-0.22660 h100)
  {
    id: 'w651084153', name: 'Total Apenkwa', floors: 1, groundH: 5.6,
    skin: [{ skin: { kind: 'open', module: 7.7, colW: 0.6, colour: '#e4e4e2', fascia: 1.2, fasciaColour: '#ebebea', stripe: '#d7262c' } }],
    roof: { parapet: 0 },
  },
  // Two storeys of cream render behind the tyre yard: shops below, a gallery with a white balustrade along the upper
  // floor, a flat roof. ref: SV Aug 2024 (5.60836,-0.22649 h234)
  bld('w697388424', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#e2d2a6', trim: '#ece6d6', win: 'clear', frame: '#6b5a45',
    winW: 1.3, winH: 1.4, module: 3.4, front: { facing: 91 }, shops: true,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.6, rail: 'bars', colour: '#e9e5dc', slab: '#e2d2a6' }, parapet: 0.9 }),
  // An unfinished concrete frame of two storeys behind a blue sheet hoarding, open floors, starter bars on the top slab.
  // ref: SV Aug 2024 (5.60816,-0.22621 h65; 5.60847,-0.22635 h100)
  frame('ob@-633.5,-182.3', 2, { floorH: 3.6, frame: '#a9a398', infill: '#8e887e' }),

  // --- Tesano ---

  // The north block of the AMIC Medicare building (see amic above). ref: SV Aug 2024 (5.60596,-0.22600 h259; 5.60623,-0.22602 h220)
  amic('w697388423', 1.0),
  // The AMIC Medicare building's main block; a full-height bay of blue glass between it and the north block (not
  // drawn). ref: SV Aug 2024 (5.60558,-0.22597 h290)
  amic('w651118633', 2.5),
  // Global Office Complex (the eye and general hospitals in it): five storeys of peach render over an open car park on
  // columns, white-framed windows behind white grilles, the middle bay stepped forward, a blue-grey sheet roof on top
  // (the sign on the stair head left out). ref: SV Aug 2024 (5.60623,-0.22583 h99; 5.60655,-0.22585 h135)
  bld('w644481274', 'Global Office Complex', { floors: 5, groundH: 3.0, floorH: 3.3, wall: '#e3c4a1', trim: '#d6b590', win: 'clear',
    frame: '#efeee9', bars: '#efeee9', winW: 1.5, winH: 1.3, module: 3.4, front: { facing: 265 },
    roof: 'gable', roofColour: '#8e9aa8', pitch: 0.2, eaves: 0.5,
    extra: { ground: { colonnade: { inset: 3.5, module: 6.0, colW: 0.6, colour: '#dcbd99' } } } }),
  // The restaurant's front pavilion by the road: one storey walled in dark glass under a flat sheet roof with a beige
  // fascia. ref: SV Aug 2024 (5.60583,-0.22580 h108 and h92)
  {
    id: 'w651118665', floors: 1, groundH: 3.6,
    skin: [{ skin: { kind: 'curtain', module: 2.4, mullion: '#3a3a3a', glass: glass('dark', { refl: 0.6, lit: 'busy' }) } }],
    roof: { parapet: 0, canopy: { overhang: 0.6, t: 0.4, colour: '#d8c7a8' } },
  },
  // Aladdin Restaurant: a long three-storey block of stained cream-yellow render with small windows and a ledge along
  // the first floor, its road end a taller narrow wing with a big window, all under hipped red-brown sheet roofs.
  // ref: SV Aug 2024 (5.60583,-0.22580 h92; 5.60614,-0.22582 h158)
  bld('w651118661', 'Aladdin Restaurant', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#e7d39b', trim: '#d9c58c', win: 'dark',
    winW: 1.2, winH: 1.2, module: 3.6, front: { facing: 272 }, ledges: true, roof: 'hip', roofColour: '#97402f', pitch: 0.3, eaves: 0.7 }),
  // Tesano Police Station: two storeys of pale blue render with white-framed windows under a grey hipped sheet roof,
  // behind the trees and the car park. ref: SV Aug 2024 (5.60532,-0.22580 h99; 5.60557,-0.22582 h131)
  bld('w651118640', 'Tesano Police Station', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#b2cde8', trim: '#eef1f3', win: 'clear',
    frame: '#f0f0ee', winW: 1.2, winH: 1.3, module: 3.2, front: { facing: 264 }, roof: 'hip', roofColour: '#70767c', pitch: 0.25, eaves: 0.7 }),
  // The police divisional headquarters (DOVVSU's office on its ground floor): two storeys, the ground floor pale blue
  // with white-framed windows, the upper floor navy blue with a wide dark window (its cream south bay with a balcony
  // not drawn), a flat roof. ref: SV Aug 2024 (5.60496,-0.22578 h99; 5.60523,-0.22580 h133)
  bld('w644499951', 'DOVVSU Tesano Division', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#2f4a9c', base: '#a9c2e5', trim: '#e9e4d8',
    win: 'dark', frame: '#e8e8e6', winW: 1.6, winH: 1.3, module: 3.0, front: { facing: 266 }, parapet: 0.9 }),
  // An empty single-storey building set back behind a bare forecourt: grey-white render framed in red-brown strips,
  // windows behind white grilles, wide steps, a low rusty sheet roof. ref: SV Aug 2024 (5.60351,-0.22584 h289)
  bld('w1395542176', '', { floors: 1, groundH: 4.0, wall: '#d9d6cc', trim: '#a0523e', pilasters: true, win: 'clear', bars: '#e8e6e0',
    winW: 1.6, winH: 1.4, module: 3.4, front: { facing: 72 }, roof: 'hip', roofColour: '#7a6a5e', pitch: 0.12, eaves: 0.6 }),
];
