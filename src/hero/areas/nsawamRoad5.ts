// Nsawam Road (N6) from the Alajo embankment south through Kokomlemle and Avenor to Accra New Town (Priority House),
// batch 5 (the route streets). Street View look-only, Aug 2024. Written from the batch file. Brands, logos,
// billboards, banners and murals are left out; the walls under them are drawn.
//
// Left out (the procedural shell stays), not seen in their own pictures or their neighbours': w1377457399 (the small
// block behind the blue office at Alajo), and ob@322.8,-3318.3, ob@302.6,-3330.5 and ob@318.9,-3368.4 (behind the long
// three-storey shop block on the west side at Avenor; every view of them shows only that block).
import { bld, kernel, shed, skip, glass } from '../kit';
import type { HeroSpec, Hex } from '../types';

const BLUE_ACP: Hex = '#2340b8';
const GREY_ACP: Hex = '#8d939a';
const ZEUS_TRIM: Hex = '#ece8df';
const RED_BLOCK: Hex = '#c8705f';
const PRIORITY_ORANGE: Hex = '#e3572b';
const NAVY: Hex = '#2c3168';
const ATINKA_BLUE: Hex = '#2d3f8f';

export const specs: HeroSpec[] = [
  // --- the Alajo stretch, below the N6 embankment (the road runs above the ground floors here) ---

  // A big low commercial building below the embankment, seen almost only from above: two storeys of pale render with
  // blue doors and shutters at the bottom, the north-west half under two long green sheet roofs whose ridges run with
  // the road, the south-east half a flat concrete deck with column stubs (and billboard frames, left out).
  // ref: SV Aug 2024 (5.59287,-0.22015 h81; 5.59317,-0.22035 h110)
  bld('w388245692', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#d9d4c8', trim: '#bdb8ad', front: { facing: 232 },
    win: 'dark', winW: 1.2, winH: 1.2, module: 3.6, shops: true, shutters: ['#3f5f9a', '#8a8f93'],
    extra: {
      roof: { parapet: 0.4, coping: '#bdb8ad', deck: '#9a958b' },
      parts: [{ anchor: { side: { facing: 323 }, at: 0.5, w: 31.8, d: 26, out: -0.3 }, floors: [1, 1],
        roof: { gables: { n: 2, pitch: 0.18, colour: '#4f8a72', overhang: 0.4 } } }],
    } }),
  // Behind the blue office: a three-storey block of blue-grey render with rows of dark windows, its long north-west
  // side seen past the office's yellow end, a flat roof. ref: SV Aug 2024 (5.59251,-0.21992 h92)
  bld('w1377457398', '', { floors: 3, groundH: 3.6, floorH: 3.3, wall: '#808893', trim: '#c9ccce', win: 'dark', winW: 1.4, winH: 1.3,
    module: 3.4, parapet: 0.8 }),
  // A three-storey office clad in panels: on the road side two blocks of royal-blue cladding with two windows each on the
  // top floor, a recessed grey middle bay with one wide window, a dark window band over
  // a blue spandrel on the first floor, grey cladding and dark glass below, an orange edge along the top; the north-west
  // end wall is yellow. ref: SV Aug 2024 (5.59221,-0.21973 h75 and h65)
  {
    id: 'w1377457400', floors: 3, groundH: 3.6, floorH: 3.4,
    skin: [
      { sides: { runs: [7] }, skin: { kind: 'solid', wall: '#e3b22e', finish: 'acp', panel: [1.2, 1.0], joint: '#b88f22' } },
      { sides: { runs: [2] }, floors: [1, 2], skin: { kind: 'punched', wall: GREY_ACP, finish: 'acp', module: 2.5, win: [2.0, 1.5], sill: 0.8, reveal: 0.3,
        frame: '#2b2b2b', glass: glass('dark') } },
      { sides: { facing: 234 }, floors: [2, 2], skin: { kind: 'punched', wall: BLUE_ACP, finish: 'acp', module: 3.8, win: [1.6, 1.5], sill: 0.8, reveal: 0.12,
        frame: '#2b2b2b', glass: glass('dark') } },
      { sides: { facing: 234 }, floors: [1, 1], skin: { kind: 'ribbon', band: BLUE_ACP, finish: 'acp', glassH: 1.6, sill: 0.9, module: 1.6, mullion: '#2b2b2b',
        glass: glass('dark'), bandD: 0.1 } },
      { sides: { facing: 234 }, floors: [0, 0], skin: { kind: 'punched', wall: GREY_ACP, finish: 'acp', module: 3.0, win: [2.2, 2.4], sill: 0.4, reveal: 0.15,
        frame: '#2b2b2b', glass: glass('dark') } },
      { skin: { kind: 'punched', wall: GREY_ACP, finish: 'acp', module: 4.0, win: [1.2, 1.3], sill: 0.9, reveal: 0.12, frame: '#2b2b2b', glass: glass('dark') } },
    ],
    roof: { parapet: 0.6, coping: '#e0892a' },
  },
  // Behind the blue-posted wall on the west side, a single-storey cream bungalow with small dark windows, a blue-painted
  // base and a low pale sheet roof with a lean-to; its narrow end faces the road. ref: SV Aug 2024 (5.59141,-0.21947 h249)
  kernel('ob@22.5,-2068.7', '', 1, '#e3d7b5', '#9a958a', { roof: 'hip', pitch: 0.2, groundH: 3.4, eaves: 0.5 }),
  // Its neighbour: a single-storey cream bungalow with three small dark windows under a grey-beige hipped sheet roof.
  // ref: SV Aug 2024 (5.59141,-0.21947 h249; 5.59130,-0.21942 h250, behind palms)
  kernel('ob@20.8,-2078.8', '', 1, '#e0d4b0', '#a39b8a', { roof: 'hip', pitch: 0.25, groundH: 3.3, eaves: 0.5 }),

  // --- Kokomlemle, the west side ---

  // A workshop yard's open steel shed: a long green sheet gable roof on steel posts, its gable end to the road, open on
  // every side (containers and pipes under it). ref: SV Aug 2024 (5.58714,-0.21756 h251)
  {
    id: 'ob@245.3,-2532.5', floors: 1, groundH: 5.0,
    skin: [{ skin: { kind: 'open', module: 6.5, colW: 0.3, colour: '#5f6366', fascia: 0.4, fasciaColour: '#4e7d63' } }],
    roof: { gables: { n: 1, pitch: 0.28, colour: '#4e7d63', along: true, overhang: 0.6 } },
  },
  // Three storeys of pale blue render: shops in the ground floor below the road's level, a gallery with a white railing
  // along the whole first floor, recessed balconies with white railings on the second, mint-green walls inside them, an
  // olive-green sheet roof hipped with two gables to the road. ref: SV Aug 2024 (5.58686,-0.21753 h236; 5.58658,-0.21751 h309)
  bld('w649537637', '', { floors: 3, groundH: 3.4, floorH: 3.2, wall: '#a9c7dc', trim: '#e6ebe6', front: { facing: 103 },
    win: 'clear', frame: '#e9ece8', winW: 1.2, winH: 1.4, module: 3.6, shops: true, shutters: ['#5f86a8', '#8a8f93'],
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.5, rail: 'bars', colour: '#e6ebe6', slab: '#a9c7dc' },
    roof: 'hip', roofColour: '#8b9467', pitch: 0.35, eaves: 0.6 }),
  // Hotel Zeus (its name over the top floor): two storeys in pinkish-tan brick-pattern tiles, dark windows in brown
  // frames, balconies with white lattice balustrades, a roof terrace with sun shelters and, at the north-east corner, a
  // third-floor room with a water tank. ref: SV Aug 2024 (5.58623,-0.21747 h249; 5.58593,-0.21742 h288)
  bld('w685021318', 'Hotel Zeus', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#d2b3a1', finish: 'tile', trim: ZEUS_TRIM,
    front: { facing: 98 }, win: 'dark', frame: '#6b4a32', winW: 1.4, winH: 1.3, module: 3.2,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.2, rail: 'solid', colour: ZEUS_TRIM },
    extra: {
      roof: { parapet: 1.0, coping: ZEUS_TRIM },
      parts: [{ anchor: { side: { facing: 7 }, at: 0.3, w: 9, d: 8, out: -0.2 }, floors: [2, 2],
        roof: { parapet: 1.0, coping: ZEUS_TRIM, plant: [{ w: 2.4, d: 2.4, h: 1.8, colour: '#2a2b2c' }] } }],
    } }),
  // South of the hotel, three storeys of salmon-pink render with beige panels, dark windows, a few balconies with
  // white lattice fronts, a flat roof. ref: SV Aug 2024 (5.58566,-0.21738 h284; 5.58623,-0.21747 h249)
  bld('ob@236.1,-2676.6', '', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#dcae9e', trim: '#e6dfd0', front: { facing: 104 },
    win: 'dark', frame: '#5a4636', winW: 1.3, winH: 1.3, module: 3.2,
    balcony: { floors: [1, 2], every: 3, w: 1, depth: 1.0, rail: 'solid', colour: '#ece6da' }, parapet: 0.9 }),

  // --- Kokomlemle, the east side, at J.A. Kufuor Avenue ---

  // The corner of J.A. Kufuor Avenue: a single-storey enclosure of grey render with a rounded corner, two small high
  // windows and a low rusty sheet roof (its walls hung with banners, left out). ref: SV Aug 2024 (5.58427,-0.21690 h85;
  // 5.58436,-0.21692 h99)
  kernel('w1474265498', '', 1, '#cfccc4', '#86634e', { roof: 'hip', pitch: 0.12, groundH: 3.8, eaves: 0.4 }),
  // Behind it, three storeys of hot-pink render: a dark band under the top-floor windows and a dark coping, few windows
  // lower down, kiosks along the ground floor, a round stair tower at the south end of the road side.
  // ref: SV Aug 2024 (5.58402,-0.21684 h59; 5.58427,-0.21690 h85)
  bld('w1474265499', '', { floors: 3, groundH: 3.6, floorH: 3.1, wall: '#df5b6c', trim: '#3a3b3e', ledges: true, front: { facing: 265 },
    win: 'dark', frame: '#e8e6e0', winW: 1.5, winH: 1.2, module: 3.0, shops: true, shutters: ['#6c6f72', '#8a5a44'],
    extra: {
      roof: { parapet: 0.8, coping: '#3a3b3e' },
      parts: [{ anchor: { side: { facing: 265 }, at: 0.92, w: 3.4, d: 1.7, out: 1.7 }, round: 1.65, floors: [0, 2],
        skin: [{ skin: { kind: 'solid', wall: '#df5b6c', finish: 'render' } }], roof: { parapet: 1.4, coping: '#df5b6c' } }],
    } }),
  // Behind the black gate, a cream house of two low storeys under a dark brown-grey hipped sheet roof.
  // ref: SV Aug 2024 (5.58402,-0.21684 h78)
  kernel('ob@393.9,-2867.6', '', 2, '#e2d4b6', '#5f5a55', { roof: 'hip', pitch: 0.3, groundH: 3.0, floorH: 3.0, eaves: 0.6 }),
  // Bray Memorial Childhood Learning Center (its name on the front wall): a two-storey cream house, casement windows in
  // brown, green and blue frames, balconies with yellow and blue railings on the first floor, a dark grey hipped sheet
  // roof on deep eaves. ref: SV Aug 2024 (5.58380,-0.21678 h57; 5.58402,-0.21684 h115)
  bld('w1474265500', 'Bray Memorial Childhood Learning Center', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#e6d9bf', front: { facing: 264 },
    win: 'dark', frame: '#6b4a32', winW: 1.4, winH: 1.5, module: 3.6,
    balcony: { floors: [1, 1], every: 2, w: 1, depth: 1.3, rail: 'bars', colour: '#d9b44a', slab: '#e6d9bf' },
    roof: 'hip', roofColour: '#5e6266', pitch: 0.25, eaves: 1.2 }),
  // Three storeys of terracotta-red render (this footprint is the front, the next one the back): deep balconies on
  // corbelled slabs along the road side with ornamental iron railings, a cantilevered roof slab over the top, shops with
  // awnings below. ref: SV Aug 2024 (5.58324,-0.21671 h73; 5.58352,-0.21671 h143)
  bld('ob@379.7,-2952.6', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: RED_BLOCK, trim: '#d9b9aa', front: { facing: 267 },
    shops: true, shutters: ['#3c5f8f', '#8a8f93'], awnings: ['#3d6fa8', '#b8432f'], awningD: 1.8,
    win: 'dark', frame: '#6b4a32', winW: 1.4, winH: 1.5, module: 3.4,
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 2.0, rail: 'bars', colour: '#7a4a3a', slab: '#d9b9aa' },
    extra: { roof: { parapet: 1.0, coping: '#7a4a3a', canopy: { overhang: 1.8, t: 0.3, h: 0, colour: '#d9b9aa' } } } }),
  // The back of the same red building (no pictures of its own; seen from the north): small dark windows, a stair head
  // and a telecom mast on the roof. ref: SV Aug 2024 (5.58352,-0.21671 h143)
  bld('ob@389.7,-2952.1', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: RED_BLOCK, win: 'dark', frame: '#6b4a32', winW: 1.2, winH: 1.3,
    module: 3.4, extra: { roof: { parapet: 0.9, coping: RED_BLOCK, plant: [{ w: 3.0, d: 3.4, h: 2.8, colour: RED_BLOCK }], antennas: { n: 1, h: 9 } } } }),

  // --- Kokomlemle, the west side ---

  // Three storeys clad in small cream tiles, salmon-orange pilasters every two windows, an orange band under the first
  // floor and along the top, pairs of dark windows in brown frames, shopfronts behind black grilles.
  // ref: SV Aug 2024 (5.58281,-0.21681 h302)
  bld('ob@333.9,-2999.0', '', { floors: 3, groundH: 4.2, floorH: 3.3, wall: '#ddd3ba', finish: 'tile', trim: '#cd8a63', pilasters: true, ledges: true,
    front: { facing: 88 }, win: 'dark', frame: '#5a4232', winW: 1.6, winH: 1.5, module: 4.6, perModule: 2,
    shops: true, shopModule: 4.6, shutters: ['#2e3133'], parapet: 1.0 }),
  // Three storeys repainted in patches of blue-grey and peach (drawn blue-grey), white-framed sliding windows, shops
  // under sheet awnings, a grey hipped sheet roof. ref: SV Aug 2024 (5.58241,-0.21677 h304; 5.58208,-0.21676 h337)
  bld('w1474265524', '', { floors: 3, groundH: 3.6, floorH: 3.1, wall: '#97adb7', trim: '#e9e9e5', front: { facing: 88 },
    win: 'clear', frame: '#eeeeea', winW: 1.3, winH: 1.1, module: 3.4, shops: true, shutters: ['#8a8f93', '#3f6f9a'],
    awnings: ['#d6d8d4', '#3f6fa0'], awningD: 2.2, roof: 'hip', roofColour: '#7d8388', pitch: 0.3, eaves: 0.5 }),

  // --- Avenor ---

  // Set far back behind a compound wall: a long low warehouse, only its pale sheet roof showing over the wall.
  // ref: SV Aug 2024 (5.58113,-0.21675 h313)
  shed('ob@299.8,-3142.6', '', 5.0, '#d8d0bc', '#b5b6b1', { roof: 'gable', wallMat: 'render', pitch: 0.12 }),
  // Royal Bliss (the restaurant's name on its porch): a single storey of white render under a teal-green hipped sheet
  // roof, an orange gabled porch over the glass front on the road (drawn as an orange canopy).
  // ref: SV Aug 2024 (5.58182,-0.21671 h109; 5.58215,-0.21672 h156)
  bld('ob@383.4,-3117.3', 'Royal Bliss', { floors: 1, groundH: 3.8, wall: '#e9e4da', trim: '#d4612f', front: { facing: 267 },
    shops: true, shutters: ['#d4612f'], canopy: { depth: 2.0, colour: '#d4612f' }, roof: 'hip', roofColour: '#5a978a', pitch: 0.35, eaves: 0.6 }),
  // Three storeys clad in mottled red-brown brick tiles: shops (a red-painted motorcycle shop) on the ground floor,
  // arched windows on the first, a balcony with a blue railing along the second, a cantilevered roof slab with a railing
  // round a roof terrace, a grey rendered room at the north end of the roof. ref: SV Aug 2024 (5.58148,-0.21675 h302 and h281)
  bld('ob@332.4,-3137.6', '', { floors: 3, groundH: 4.2, floorH: 3.3, wall: '#a7725e', finish: 'brick', trim: '#9b978f', front: { facing: 89 },
    shops: true, shutters: ['#c8302c', '#6d6f71'], win: 'dark', frame: '#4a4a48', winW: 1.6, winH: 1.6, module: 3.6,
    balcony: { floors: [2, 2], every: 1, w: 1, depth: 1.2, rail: 'bars', colour: '#4f6f9a', slab: '#9b978f' },
    extra: {
      roof: { parapet: 1.0, coping: '#7a4436', canopy: { overhang: 1.2, t: 0.25, h: 0, colour: '#9b978f' } },
      parts: [{ anchor: { side: 'N', at: 0.5, w: 5.7, d: 5.5, out: -0.3 }, floors: [3, 3],
        skin: [{ skin: { kind: 'punched', wall: '#aaa69d', finish: 'render', module: 3.0, win: [1.0, 1.1], sill: 1.0, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } }],
        roof: { parapet: 0.3, coping: '#aaa69d' } }],
    } }),
  // The single-storey shop that juts out in front of its south end, painted red all over. ref: SV Aug 2024 (5.58148,-0.21675 h278)
  kernel('ob@338.0,-3149.8', '', 1, '#c4372f', '#8d8a84', { roof: 'flat', groundH: 3.6 }),
  // Princeway Hotel (its name on a board on the front): two storeys of peach render, wide windows with bars in brown
  // frames, a red-brown sheet canopy along the ground floor, a brown hipped sheet roof on deep eaves.
  // ref: SV Aug 2024 (5.58170,-0.21671 h110; 5.58182,-0.21671 h109)
  bld('ob@392.2,-3133.6', 'Princeway Hotel', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#e2b597', trim: '#c78d6c', front: { facing: 268 },
    win: 'clear', frame: '#6b4a32', winW: 2.2, winH: 1.4, module: 3.6, bars: '#4a3a30', canopy: { depth: 1.2, colour: '#a0473a' },
    roof: 'hip', roofColour: '#8b6450', pitch: 0.25, eaves: 0.8 }),
  // A car-parts showroom behind the fuel station: a tall two-storey box in light grey panels with a charcoal band along
  // the top, the north block stepping forward to the road, a big dark showroom window on the front (its signs and
  // banner left out). ref: SV Aug 2024 (5.58102,-0.21675 h263; 5.58080,-0.21674 h299)
  {
    id: 'ob@310.9,-3207.7', floors: 2, groundH: 5.5, floorH: 4.5,
    skin: [
      { sides: { facing: 85 }, floors: [0, 0], skin: { kind: 'punched', wall: '#d4d6d6', finish: 'acp', module: 7.5, win: [4.0, 3.2], sill: 0.8, reveal: 0.15,
        frame: '#2e3135', glass: glass('dark', { lit: 'always' }) } },
      { skin: { kind: 'solid', wall: '#d4d6d6', finish: 'acp', panel: [1.2, 0.9], joint: '#a4a8aa' } },
    ],
    roof: { parapet: 1.8, coping: '#3a3d41' },
  },
  // The Shell station's shop: a single storey of white render with a raised parapet and a glass shop front (a blue ATM
  // kiosk in front of it). ref: SV Aug 2024 (5.58104,-0.21670 h84; 5.58132,-0.21670 h148)
  bld('ob@386.5,-3200.5', '', { floors: 1, groundH: 4.2, wall: '#efeee9', front: { facing: 284 }, win: 'clear', winW: 2.6, winH: 2.4,
    sill: 0.3, module: 3.2, parapet: 0.9 }),
  // Total Avenor: the fuel station's canopy on pale grey columns, a grey fascia (the logos and the red bar left out).
  // ref: SV Aug 2024 (5.58091,-0.21674 h255; 5.58061,-0.21674 h331)
  {
    id: 'ob@342.3,-3219.1', name: 'Total Avenor', floors: 1, groundH: 5.6,
    skin: [{ floors: [0, 0], skin: { kind: 'open', module: 7, colW: 0.5, colour: '#d6d7d5', fascia: 1.0, fasciaColour: '#c9cbca' } }],
    roof: { parapet: 0, deck: '#d4d5d3' },
  },
  // Behind trees south of the showroom, a cream house of two low storeys under a grey hipped sheet roof.
  // ref: SV Aug 2024 (5.58061,-0.21674 h283)
  kernel('ob@310.7,-3238.4', '', 2, '#ddd3bd', '#7e807e', { roof: 'hip', pitch: 0.3, groundH: 3.2, floorH: 3.0, eaves: 0.5 }),
  // The Shell station's canopy: pale columns, a yellow fascia with a red stripe (the logos left out).
  // ref: SV Aug 2024 (5.58090,-0.21670 h87; 5.58132,-0.21670 h148)
  {
    id: 'ob@387.3,-3220.1', name: 'Shell, Avenor', floors: 1, groundH: 5.4,
    skin: [{ floors: [0, 0], skin: { kind: 'open', module: 7, colW: 0.5, colour: '#e9e9e6', fascia: 1.1, fasciaColour: '#f2c230', stripe: '#d42a16' } }],
    roof: { parapet: 0, deck: '#e6e6e3' },
  },
  // Three storeys of cream render (a salmon panel high up on the north side): balconies with white and rust-red
  // railings along both upper floors, brown doors and barred windows behind them, a low roof on deep eaves with a
  // timber soffit, shops under rusty and green sheet lean-tos. ref: SV Aug 2024 (5.58042,-0.21668 h112; 5.58069,-0.21669 h150)
  bld('ob@391.7,-3279.2', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#e5dcc6', trim: '#d8cdb5', front: { facing: 267 },
    win: 'dark', frame: '#6b4a32', winW: 1.3, winH: 1.4, module: 3.4, shops: true, shutters: ['#8a5a44', '#6c6f72'],
    awnings: ['#8a5a44', '#5f7f6f'], awningD: 2.4,
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.5, rail: 'bars', colour: '#d9d4c8' },
    roof: 'hip', roofColour: '#857a6d', pitch: 0.12, eaves: 1.4 }),

  // --- Accra New Town ---

  // The long shop block on the west side, sixty metres along the road: three storeys of light grey render, balconies
  // with maroon railings along both upper floors, brown-framed windows, shops behind a canopy and a long sign band (the
  // signs left out); a grey portal frame stands at its north end. ref: SV Aug 2024 (5.58000,-0.21673 h209;
  // 5.57950,-0.21673 h324; 5.57963,-0.21673 h263)
  bld('ob@341.2,-3349.0', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#dcdcd8', trim: '#c4c4bf', front: { facing: 91 },
    win: 'dark', frame: '#6b4a32', winW: 1.5, winH: 1.4, module: 3.6, shops: true, shutters: ['#9a9d9f', '#7b7f83'],
    canopy: { depth: 2.0, colour: '#e8e8e4' }, balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.3, rail: 'bars', colour: '#8a3f35' },
    parapet: 0.6 }),
  // An electrical goods shop: two storeys of off-white render, the front hidden behind its signboards (left out), an
  // open shop under a deep concrete canopy on a raised forecourt. ref: SV Aug 2024 (5.57986,-0.21665 h117; 5.58010,-0.21667 h155)
  bld('ob@390.9,-3348.3', '', { floors: 2, groundH: 4.2, floorH: 3.4, wall: '#d9d5cb', front: { facing: 267 }, shops: true,
    shutters: ['#8a3a34', '#6c6f72'], canopy: { depth: 2.2, colour: '#cfcbc2' }, win: 'dark', module: 3.2, parapet: 1.2 }),
  // An old two-storey house behind a high wall: weathered off-white render, grey casement windows with glazing bars, a
  // balcony with a concrete balustrade at the south end, a balustraded terrace at the north, a grey hipped sheet roof on
  // deep eaves with an open soffit. ref: SV Aug 2024 (5.57962,-0.21664 h106)
  bld('ob@394.5,-3370.6', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#e4e0d4', trim: '#dad5c8', front: { facing: 267 },
    win: 'clear', frame: '#7a807d', winW: 1.6, winH: 1.5, module: 3.8,
    balcony: { floors: [1, 1], every: 3, w: 1, depth: 1.8, rail: 'solid', colour: '#e4e0d4' },
    roof: 'hip', roofColour: '#76726b', pitch: 0.25, eaves: 1.2 }),
  // A generator dealer's building past the footbridge: two storeys of white render, dark windows, a deep canopy along
  // the front with lime-green generators displayed on it (not drawn). ref: SV Aug 2024 (5.57860,-0.21674 h317)
  bld('w312375193', '', { floors: 2, groundH: 4.0, floorH: 3.5, wall: '#ecebe6', front: { facing: 89 }, win: 'dark', winW: 1.6, winH: 1.4,
    module: 3.6, canopy: { depth: 3.0, colour: '#e6e5e0' }, parapet: 1.2 }),
  // A 1960s house on a raised plinth: cream render, a deep first-floor balcony with a concrete balustrade (its rounded
  // corner drawn square) under a cantilevered roof edge, brown timber louvred windows, a glazed shop below (its long signboard left
  // out), a red-brown hipped roof. ref: SV Aug 2024 (5.57916,-0.21662 h116)
  bld('ob@392.1,-3422.5', '', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#e8dec3', trim: '#e3d9bf', front: { facing: 267 },
    shops: true, shopModule: 3.0, shutters: ['#5b5f63'], win: 'dark', frame: '#6e3a2a', winW: 1.3, winH: 1.6, module: 3.4,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.8, rail: 'solid', colour: '#e8dfc6' },
    roof: 'hip', roofColour: '#7c4c3c', pitch: 0.3, eaves: 1.8, extra: { plinth: 1.0, plinthWall: { colour: '#5d6a77' } } }),
  // The generator dealer's other building: two storeys of white render under a dark maroon hipped roof, generators on a
  // raised platform in front, behind a red-brick wall with black railings. ref: SV Aug 2024 (5.57887,-0.21673 h246;
  // 5.57860,-0.21674 h283)
  bld('w312375192', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#ecebe6', front: { facing: 87 }, win: 'dark', winW: 1.5, winH: 1.4,
    module: 3.6, roof: 'hip', roofColour: '#6e4c43', pitch: 0.3, eaves: 0.6 }),
  // Bruwa House (its name on the top): three storeys of white render, bronze-tinted windows in white frames, blue bands
  // at the floor lines, and a blue tower block at the north end of the front rising a storey higher.
  // ref: SV Aug 2024 (5.57904,-0.21661 h129)
  bld('ob@425.2,-3457.7', 'Bruwa House', { floors: 3, groundH: 3.8, floorH: 3.4, wall: '#efeeea', trim: '#2c5fb3', ledges: true,
    front: { facing: 269 }, win: 'bronze', frame: '#efeeea', winW: 1.8, winH: 1.6, module: 2.6, parapet: 1.1,
    extra: {
      parts: [{ anchor: { side: { facing: 269 }, at: 0.2, w: 7, d: 8, out: 0.4 }, floors: [0, 3],
        skin: [{ skin: { kind: 'punched', wall: '#2c5fb3', finish: 'render', module: 3.4, win: [1.3, 1.6], sill: 0.9, reveal: 0.15, frame: '#4a3a2c', glass: glass('bronze') } }],
        roof: { parapet: 0.8, coping: '#2c5fb3' } }],
    } }),
  // Priority House: three storeys clad in orange panels with navy edges, the road front a gently bowed blue glass
  // curtain wall (drawn flat; the printed wrap over it left out) between orange piers, a glazed banking hall on the
  // ground floor, a blue arched steel canopy over the entrance at the south end. ref: SV Aug 2024 (5.57829,-0.21675 h291;
  // 5.57799,-0.21674 h325)
  {
    id: 'w719448733', name: 'Priority House', floors: 3, groundH: 4.5, floorH: 3.6,
    skin: [
      { sides: { facing: 87 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: NAVY, glass: glass('clear', { lit: 'always' }) } },
      { sides: { facing: 87 }, skin: { kind: 'curtain', module: 1.5, mullion: NAVY, glass: glass('blue'), spandrel: { h: 0.9, colour: '#2f5b86', glass: true } } },
      { skin: { kind: 'punched', wall: PRIORITY_ORANGE, finish: 'acp', module: 4.5, win: [1.1, 1.3], sill: 1.0, reveal: 0.1, frame: NAVY, glass: glass('dark') } },
    ],
    blades: [0.03, 0.97].map((at) => ({ side: { facing: 87 }, at, floors: [1, 2] as [number, number], w: 2.0, d: 0.3, colour: PRIORITY_ORANGE })),
    ground: { canopies: [{ sides: { facing: 87 }, at: 0.12, w: 8, depth: 6, h: 4.0, t: 0.3, colour: '#2c5fb0', posts: true, finish: 'sheet' }] },
    roof: { parapet: 1.6, coping: PRIORITY_ORANGE },
  },
  // Atinka Media Village: five storeys faced in a patchwork of coloured tiles (red, orange, yellow, blue, purple,
  // green, cream), navy blue piers running the full height, small dark windows set in the patchwork (the billboard on the
  // roof left out). ref: SV Aug 2024 (5.57789,-0.21673 h311; 5.57829,-0.21675 h291)
  {
    id: 'ob@314.3,-3512.2', name: 'Atinka Media Village', floors: 5, groundH: 4.2, floorH: 3.5,
    skin: [{ skin: { kind: 'mosaic', module: 1.2, rows: 2, stagger: true, finish: 'tile',
      colours: ['#d8452f', '#e98a2c', '#efc23a', '#3a62b0', '#7a4f9e', '#4f9e5a', '#e6e1d4', '#c8384f', '#e98a2c', '#3a62b0'],
      windows: { every: 4, stagger: true, w: 1.0, h: 1.2, sill: 1.0, frame: NAVY, glass: glass('dark') } } }],
    blades: [88, 178].flatMap((facing) => [0.08, 0.36, 0.64, 0.92].map((at) => ({ side: { facing }, at, floors: [0, 4] as [number, number], w: 0.8, d: 0.35, colour: ATINKA_BLUE }))),
    roof: { parapet: 1.0, coping: ATINKA_BLUE },
  },
  // On the east side at the corner, a savings and loans office: three storeys of olive-green render, white-framed
  // windows in cream surrounds, a cream bay, a railed roof terrace with a stair head and water tanks (the company's signs
  // left out). ref: SV Aug 2024 (5.57843,-0.21661 h77; 5.57868,-0.21661 h132)
  bld('ob@402.9,-3484.2', '', { floors: 3, groundH: 3.6, floorH: 3.3, wall: '#7a8448', trim: '#e2d8bd', surrounds: true, front: 'all',
    win: 'green', frame: '#f0f0ec', winW: 1.1, winH: 1.3, module: 3.4, parapet: 1.1, plant: 2 }),
  skip('ob@343.9,-3513.8', 'a container kiosk and the end of priority house\'s arched entrance canopy (drawn with it), no building'),
];
