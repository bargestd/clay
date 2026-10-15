// Dr. Busia High Street, the low frontage 3 (kiosks, sheds, one- and two-storey shops within 12 m of the road), from
// Darkuman Junction east past the Kaneshie Ring Road junction and Kaneshie Market to the tyre sellers before the
// Obetsebi Lamptey end (the route streets). Street View look-only, Feb 2016 (one stall row), Aug and Sept 2024. Written
// from the batch file. Brands, billboards, signboards and painted adverts are left out; the wall under them is drawn,
// except where a wall is known by a brand's paint (the yellow Blue Band walls), which keeps the yellow.
// Not drawn from a spec (the procedural shell stays): w1148945667, behind a corrugated sheet fence by the grey
// two-storey (33): buses hide it in both of its own pictures, and in the neighbour's picture nothing shows over the
// fence where it stands.
// (busiaHwy4.ts gave the grey two-storey with roller shutters and a curled-iron
// gallery to w1148945669, which stands behind it; fixed there: the building at the road is w1148945668, 33 here.)
import { bld, glass, kernel, shophouse, skip } from '../kit';
import type { Hex, HeroSpec } from '../types';

// A roof on posts (lean-to verandahs, stall shelters, canopies over a forecourt): the open skin draws the posts.
const posts = (id: string, h: number, roof: Hex, o: { module?: number; colW?: number; post?: Hex; fascia?: number; fasciaColour?: Hex } = {}): HeroSpec => ({
  id, floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module: o.module ?? 3.4, colW: o.colW ?? 0.14, colour: o.post ?? '#6e6a62', fascia: o.fascia ?? 0.25, fasciaColour: o.fasciaColour ?? roof } }],
  roof: { parapet: 0, deck: roof },
});

export const specs: HeroSpec[] = [
  // Darkuman Junction, south side, behind a row of kiosks and container shops: one storey of peach-tan render, its gable
  // end to the road, a pale blue-grey corrugated roof.
  // ref: SV Sept 2024 (5.57863,-0.25850 h192) and Sept 2024 (5.57850,-0.25828 h273)
  kernel('w1364882506', '', 1, '#d8b48c', '#98a3a8', { roof: 'gable', pitch: 0.25, groundH: 3.2, eaves: 0.4 }),
  // North side at the junction: the red sheet canopy on thin steel posts in front of the supermarket, over its displays
  // (the signboard on its fascia left out).
  // ref: SV Aug 2024 (5.57862,-0.25808 h11) and Aug 2024 (5.57851,-0.25790 h318)
  posts('w1365548386', 3.0, '#b9473b', { module: 3.8, fascia: 0.4, fasciaColour: '#c4473a' }),
  // Two storeys of grey-cream concrete with a yellow fascia: shops below, the first floor glazed between its columns
  // (the west half; the east half is still an open frame, drawn the same), starter bars on the roof for another storey.
  // ref: SV Aug 2024 (5.57845,-0.25780 h353) and Aug 2024 (5.57862,-0.25808 h80)
  {
    id: 'w1362961355', floors: 2, groundH: 3.8, floorH: 3.4,
    skin: [
      { sides: { facing: 213 }, floors: [0, 0], skin: { kind: 'shops', module: 3.6, pier: '#cfc8b8', finish: 'concrete', openH: 3.0, closed: 0.4, glazed: 0.1 } },
      { sides: { facing: 213 }, floors: [1, 1], skin: { kind: 'frame', frame: '#cfc8b8', finish: 'concrete', module: 4.0, colW: 0.4, colD: 0.1, slabH: 0.45, slabD: 0.15,
        recess: 0.4, infill: { kind: 'curtain', module: 1.3, mullion: '#4a4f55', glass: glass('dark') } } },
      { skin: { kind: 'punched', wall: '#cfc8b8', finish: 'concrete', module: 4.5, win: [0.9, 1.1], sill: 1.0, frame: '#3e4246', glass: glass('dark') } },
    ],
    roof: { parapet: 0.6, coping: '#d8ae35' },
  },
  // The narrow end of a single-storey shop row in rose-brown render with arched openings, a flat roof.
  // ref: SV Aug 2024 (5.57835,-0.25762 h23) and Aug 2024 (5.57851,-0.25790 h101)
  kernel('ob@-4157.0,-3478.9', '', 1, '#b8806f', '#8d8780', { roof: 'flat', groundH: 3.2 }),
  // South side by the funeral home: a kiosk shop of yellow and green painted walls under a rust-brown sheet roof (drawn
  // hipped: on its square plan a gable cannot be turned to run along the road); the roof carries on over the open front
  // on timber posts (the next spec).
  // ref: SV Sept 2024 (5.57786,-0.25721 h197) and Sept 2024 (5.57772,-0.25699 h279)
  kernel('w1365548392', '', 1, '#d6b14e', '#8a6247', { roof: 'hip', pitch: 0.2, groundH: 2.9, eaves: 0.4 }),
  // The front slope of that kiosk's roof on timber posts over the goods laid out on the pavement.
  // ref: SV Sept 2024 (5.57786,-0.25721 h178) and Sept 2024 (5.57772,-0.25699 h288)
  posts('w1365548393', 2.5, '#8a6247', { module: 3.8, colW: 0.12, post: '#6b5844' }),
  // In front of the bank: a blue fabric tent on a steel frame over a few chairs.
  // ref: SV Sept 2024 (5.57678,-0.25542 h203) and Sept 2024 (5.57668,-0.25525 h276)
  skip('w1364485765', 'a blue fabric tent on a steel frame in front of the bank, not a building'),
  // North side, the market by the junction (2016, the only pictures): timber stalls with teal and brown plank walls and
  // open fronts under a low grey sheet roof, a tree in front.
  // ref: SV Feb 2016 (5.57706,-0.25524 h31) and Feb 2016 (5.57713,-0.25539 h93)
  kernel('w1365545063', '', 1, '#7f7364', '#8f8b84', { roof: 'gable', pitch: 0.12, groundH: 2.7, eaves: 0.6 }),
  // A deep open stall shelter: a blue corrugated roof on timber posts over a shop of goods hung up and laid out.
  // ref: SV Sept 2024 (5.57646,-0.25485 h232) and Sept 2024 (5.57632,-0.25463 h283)
  posts('w1364485791', 2.9, '#4f88c9', { module: 3.0, colW: 0.15, post: '#6d5a45' }),
  // A rust-red shipping container shop under a low sheet roof, by the blue stall shelter.
  // ref: SV Sept 2024 (5.57627,-0.25454 h288) (the near view is blocked by a bus)
  kernel('ob@-3857.5,-3724.3', '', 1, '#b5523b', '#8a6e5a', { roof: 'gable', pitch: 0.1, groundH: 2.7, eaves: 0.4, wallMat: 'metal' }),
  // A glazed kiosk office by the tyre sellers: orange lower panels, glass above, a blue end wall, a mauve sheet roof.
  // ref: SV Sept 2024 (5.57600,-0.25415 h223) and Sept 2024 (5.57587,-0.25393 h281)
  kernel('ob@-3795.5,-3766.7', '', 1, '#dd6c3a', '#8b7488', { roof: 'hip', pitch: 0.12, groundH: 2.9, eaves: 0.6 }),
  // North side under the big trees: a small lock-up of blue-painted container sheet and a red wall, a low sheet roof.
  // ref: SV Aug 2024 (5.57621,-0.25380 h101) (the near view is blocked by a truck)
  kernel('w1364490837', '', 1, '#3f67a6', '#8b8a85', { roof: 'gable', pitch: 0.1, groundH: 2.7, eaves: 0.4, wallMat: 'metal' }),
  // South side, the adult education school: one storey of cream-yellow render with orange-pink pilaster strips, dark
  // doors and white-framed windows, a red sheet roof with its gable ends east and west (the signboards left out).
  // ref: SV Sept 2024 (5.57548,-0.25327 h194) and Sept 2024 (5.57533,-0.25303 h269)
  bld('w1364296841', '', { floors: 1, groundH: 3.4, wall: '#e2c27c', trim: '#d6835a', pilasters: true, win: 'dark', winW: 1.2, winH: 1.4, module: 3.0,
    frame: '#e6e5e0', front: { facing: 36 }, gables: { n: 1, pitch: 0.22, colour: '#b4473a', overhang: 0.4 } }),
  // North side: a single-storey shed of blue-painted sheet walls and a blue gate under a rusty brown hipped roof.
  // ref: SV Aug 2024 (5.57557,-0.25301 h45) and Aug 2024 (5.57572,-0.25327 h101)
  kernel('w1364490850', '', 1, '#3e6c9e', '#8a6a52', { roof: 'hip', pitch: 0.15, groundH: 3.0, eaves: 0.5, wallMat: 'metal' }),
  // South side: yellow-painted timber kiosks (a registration office, a phone shop) under light blue corrugated roofs.
  // ref: SV Sept 2024 (5.57528,-0.25296 h194) and Sept 2024 (5.57514,-0.25272 h274)
  kernel('w1362113411', '', 1, '#d8b43e', '#9db2c4', { roof: 'gable', pitch: 0.12, groundH: 2.8, eaves: 0.5 }),
  // North side, in front of the billboard-covered parts block: a single storey of auto-parts shops with glazed and open
  // fronts in grey-white render, under the forecourt canopy (the next spec).
  // ref: SV Aug 2024 (5.57552,-0.25292 h49) and Aug 2024 (5.57567,-0.25318 h101)
  bld('w1364490849', '', { floors: 1, groundH: 3.8, wall: '#cfcbc2', front: { facing: 210 }, shops: true, shopModule: 3.4, shopsClosed: 0.1, shopsGlazed: 0.3,
    parapet: 0.4 }),
  // The flat canopy over the forecourt in front of those shops, on grey columns, a deep fascia (its sign boards left out).
  // ref: SV Aug 2024 (5.57552,-0.25292 h52) and Aug 2024 (5.57567,-0.25318 h107)
  posts('w1364490848', 3.6, '#8e8d88', { module: 3.6, colW: 0.35, post: '#9a9a96', fascia: 0.9, fasciaColour: '#e4e3de' }),
  // South side: a green corrugated container and a blue-painted one side by side, a blue tarpaulin lean-to between them.
  // ref: SV Sept 2024 (5.57524,-0.25288 h196) and Sept 2024 (5.57507,-0.25261 h283)
  kernel('w1362113410', '', 1, '#2f8f4a', '#8d8f90', { roof: 'gable', pitch: 0.08, groundH: 2.7, eaves: 0.3, wallMat: 'metal' }),
  // Behind them: a small single-storey shop of pinkish cream render with a blue front panel behind a steel grille, a
  // corrugated shed and a purple-walled one beside it, rusty low sheet roofs.
  // ref: SV Sept 2024 (5.57514,-0.25272 h211) and Sept 2024 (5.57497,-0.25246 h278)
  kernel('w1362113413', '', 1, '#d8c2b2', '#8a6b55', { roof: 'hip', pitch: 0.12, groundH: 2.9, eaves: 0.4 }),
  // A deep single-storey shop, gable end to the road: grey walls over a yellow base, a glazed and grilled salon front,
  // a dark rusty gabled sheet roof.
  // ref: SV Sept 2024 (5.57463,-0.25186 h203) and Sept 2024 (5.57450,-0.25163 h271)
  kernel('w1143668717', '', 1, '#b0aa9c', '#6e5d4f', { roof: 'gable', pitch: 0.18, groundH: 3.0, eaves: 0.4 }),
  // Stalls by the computer school: an open timber shop front and pale green and blue sheet walls under rusty and grey
  // low sheet roofs.
  // ref: SV Sept 2024 (5.57298,-0.24909 h211) and Sept 2024 (5.57288,-0.24892 h280)
  kernel('w1143668648', '', 1, '#86a98f', '#9b7558', { roof: 'hip', pitch: 0.12, groundH: 2.8, eaves: 0.6 }),
  // Timber kiosks of pale green and brown planks, open counters at the front under a low grey sheet roof with deep
  // eaves on posts.
  // ref: SV Aug 2024 (5.57266,-0.24858 h190) and Aug 2024 (5.57251,-0.24835 h276)
  kernel('ob@-3170.7,-4142.3', '', 1, '#a7b996', '#8e8d86', { roof: 'hip', pitch: 0.08, groundH: 2.8, eaves: 1.0 }),
  // The Blue Band walls: one storey painted all over in the brand's yellow with blue pilaster strips (the adverts left
  // out), small dark vents high up, a low rusty sheet roof behind a timber fascia. This is its side on the lane.
  // ref: SV Aug 2024 (5.57261,-0.24851 h205) and Aug 2024 (5.57246,-0.24827 h274)
  bld('ob@-3160.9,-4151.0', '', { floors: 1, groundH: 3.2, wall: '#dcc032', trim: '#2f4fa0', pilasters: true, win: 'dark', winW: 1.4, winH: 0.4, sill: 2.3,
    module: 3.6, roof: 'hip', roofColour: '#7d6c5c', pitch: 0.1, eaves: 0.3 }),
  // The same yellow and blue painted building along the road front.
  // ref: SV Aug 2024 (5.57256,-0.24843 h198) and Aug 2024 (5.57239,-0.24819 h272)
  bld('w1141753935', '', { floors: 1, groundH: 3.2, wall: '#dcc032', trim: '#2f4fa0', pilasters: true, win: 'dark', winW: 1.4, winH: 0.4, sill: 2.3,
    module: 3.6, roof: 'hip', roofColour: '#7d6c5c', pitch: 0.1, eaves: 0.3 }),
  // North side at the Kaneshie Ring Road junction: a grey sheet lean-to on timber posts along the shop fronts, bags and
  // shoes displayed under it.
  // ref: SV Aug 2024 (5.56913,-0.24218 h356) and Aug 2024 (5.56927,-0.24243 h84) (both mostly blocked by a truck)
  posts('ob@-2455.3,-4500.7', 2.8, '#8f918f', { module: 3.2, post: '#6e6658' }),
  // South side at the junction: an open lot of sofa sellers with a billboard and a palm; nothing stands on the outline.
  // ref: SV Aug 2024 (5.56881,-0.24189 h221) and Aug 2024 (5.56866,-0.24163 h272)
  skip('w1148945682', 'an open lot now: sofa sellers\' yard with a billboard and a palm, no building'),
  // An old two-storey of weathered cream render at the east end (two big dark windows upstairs in khaki frames, a red-
  // brown timber fascia, a grey hipped sheet roof), yellow lock-ups under green and blue sheet lean-tos below; the rest
  // of the plot one storey under a rusty hipped roof, its walls pasted with posters and a rusty gate.
  // ref: SV Aug 2024 (5.56871,-0.24172 h227) and Aug 2024 (5.56856,-0.24148 h272)
  bld('w1148945681', '', { floors: 1, groundH: 3.4, floorH: 3.1, wall: '#d8cfbb', win: 'dark', winW: 1.0, winH: 1.2, module: 3.4, frame: '#6b6a4a',
    front: { facing: 27 }, shops: true, shopModule: 3.4, shopsClosed: 0.9, shopsGlazed: 0, shutters: ['#c9a63c', '#a5843a', '#8e5a3e'],
    roof: 'hip', roofColour: '#86664e', pitch: 0.2, eaves: 0.5,
    extra: { ground: { canopies: [{ sides: { facing: 27 }, at: 0.24, w: 6.6, depth: 1.6, h: 2.9, colour: '#7f9c8e', colours: ['#7f9c8e', '#7d93ad'], slope: 0.4, finish: 'sheet' }] },
      parts: [{ anchor: { side: { facing: 118 }, at: 1, w: 12, d: 6 }, floors: [1, 1],
      skin: [{ skin: { kind: 'punched', wall: '#d8cfbb', finish: 'render', module: 3.6, win: [1.8, 1.3], sill: 0.8, reveal: 0.15, frame: '#7b7550', glass: glass('dark') } }],
      roof: { hip: { pitch: 0.25, overhang: 0.7, colour: '#8c8478', finish: 'metal' } } }] } }),
  // North side at the junction: a row of lock-up appliance shops (fridges and freezers out on the pavement) under green,
  // blue and rusty sheet lean-tos, low sheet roofs behind.
  // ref: SV Aug 2024 (5.56899,-0.24193 h65) and Aug 2024 (5.56884,-0.24170 h345)
  bld('ob@-2406.7,-4527.1', '', { floors: 1, groundH: 3.5, wall: '#cfc6b4', front: { facing: 209 }, shops: true, shopModule: 3.2, shopsClosed: 0.2,
    shutters: ['#8e9093', '#3f6aa6'], awnings: ['#3e8a5f', '#3f69a8', '#8a6a52'], awningD: 2.2, roof: 'hip', roofColour: '#8b6d55', pitch: 0.12, eaves: 0.5 }),
  // The same row going east, its outline turned to the road: lock-ups behind green and blue sheet lean-tos.
  // ref: SV Aug 2024 (5.56884,-0.24170 h41) (blocked by a truck) and Aug 2024 (5.56899,-0.24193 h84)
  bld('ob@-2381.9,-4531.5', '', { floors: 1, groundH: 3.5, wall: '#cfc6b4', front: { facing: 211, spread: 50 }, shops: { facing: 211, spread: 50 }, shopModule: 3.2,
    shopsClosed: 0.2, shutters: ['#8e9093', '#3f6aa6'], awnings: ['#3e8a5f', '#3f69a8', '#8a6a52'], awningD: 2.2, roof: 'hip', roofColour: '#8b6d55', pitch: 0.12, eaves: 0.5 }),
  // South side behind a compound wall: a small white-rendered block with a grille band under the eaves and a mauve
  // sheet roof.
  // ref: SV Aug 2024 (5.56850,-0.24140 h200) and Aug 2024 (5.56839,-0.24125 h276)
  kernel('w1148945675', '', 1, '#e3e0d7', '#7f6872', { roof: 'hip', pitch: 0.15, groundH: 3.0, eaves: 0.4 }),
  // Two storeys painted yellow: shops below a white-painted band, big barred windows upstairs, a low dark sheet roof
  // with deep eaves carried on a post at the west end (the signboard left out).
  // ref: SV Aug 2024 (5.56839,-0.24125 h235) and Aug 2024 (5.56831,-0.24106 h279)
  bld('w1148945674', '', { floors: 2, groundH: 3.6, floorH: 3.0, wall: '#e0b54a', base: '#e9e7e2', win: 'dark', bars: '#2a2a2a', winW: 1.6, winH: 1.4, module: 3.3,
    frame: '#2a2a2a', front: { facing: 29 }, shops: true, shopModule: 3.3, shopsClosed: 0.3, roof: 'hip', roofColour: '#6e6a62', pitch: 0.12, eaves: 1.2 }),
  // Two storeys of white render with blue-painted panels and blue window trims: open shops below, a walkway along the
  // first floor behind blue lattice rails, barred windows, a low sheet roof with a sagging blue-painted eave.
  // ref: SV Aug 2024 (5.56831,-0.24106 h244) and Aug 2024 (5.56818,-0.24083 h280)
  bld('ob@-2352.7,-4616.8', '', { floors: 2, groundH: 3.6, floorH: 3.1, wall: '#e8e6df', base: '#bdb8ad', trim: '#3d67b0', win: 'clear', bars: '#e8e8e6', frame: '#3d67b0',
    surrounds: true, winW: 1.2, winH: 1.3, module: 3.0, front: { facing: 30 }, shops: true, shopModule: 3.4, shopsClosed: 0.15,
    balcony: { floors: [1, 1], depth: 1.4, rail: 'lattice', colour: '#3d67b0', slab: '#bdb8ad' }, roof: 'hip', roofColour: '#7f8182', pitch: 0.1, eaves: 0.8 }),
  // Two storeys of cream render under an eroded flat roof slab that overhangs the front: shops with blue and grey
  // shutters below, a gallery with blue rails along the first floor.
  // ref: SV Aug 2024 (5.56826,-0.24098 h236) (blocked by buses) and Aug 2024 (5.56813,-0.24074 h278)
  bld('w1148945670', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#d9cfb2', trim: '#a29d92', win: 'dark', winW: 1.2, winH: 1.4, module: 3.0, frame: '#5a4a3e',
    front: { facing: 31 }, shops: true, shopsClosed: 0.5, shutters: ['#3f6fae', '#8f9294'], balcony: { floors: [1, 1], depth: 1.3, rail: 'bars', colour: '#3f66ad' },
    parapet: 0.2, extra: { tiers: [{ floors: [0, 1], cap: { d: 0.6, h: 0.3, colour: '#a29d92' } }] } }),
  // Two storeys of weathered grey render: two wide grey roller shutters on the ground floor, the upper floor behind a
  // gallery with black curled-iron rails, brown doors and windows; a red lock-up under a sheet canopy at the west end.
  // ref: SV Aug 2024 (5.56813,-0.24074 h189) and Aug 2024 (5.56798,-0.24050 h263)
  bld('w1148945668', '', { floors: 2, groundH: 4.2, floorH: 3.3, wall: '#9b968b', finish: 'concrete', win: 'dark', winW: 1.0, winH: 1.6, module: 2.6, frame: '#6a4a35',
    front: { facing: 34 }, shops: true, shopModule: 6.0, shopsClosed: 1, shopsGlazed: 0, shutters: ['#8e8d88'],
    balcony: { floors: [1, 1], depth: 1.4, rail: 'lattice', colour: '#2a2a28' }, parapet: 0.9 }),
  // By Kaneshie Market: two storeys, the upper walls painted pale blue with a maroon panel, a first-floor balcony behind
  // dark steel rails, a steel stair up the side, shops below a blue awning, a flat roof slab overhanging the top (its
  // signboard left out).
  // ref: SV Aug 2024 (5.56702,-0.23887 h225) and Aug 2024 (5.56686,-0.23861 h272)
  bld('w1148945652', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#a8b8cf', base: '#cbc6ba', win: 'dark', winW: 1.4, winH: 1.5, module: 3.4, frame: '#3a3a3a',
    front: { facing: 28 }, shops: true, shopsClosed: 0.1, awnings: ['#2f5ea8'], balcony: { floors: [1, 1], depth: 1.4, rail: 'bars', colour: '#33363a' },
    parapet: 0.3, extra: { tiers: [{ floors: [0, 1], cap: { d: 0.9, h: 0.3, colour: '#cfd3d6' } }] } }),
  // Two storeys of white render under a brown-red hipped sheet roof with a green band at the eaves: a wholesale shop
  // with a first-floor balcony behind dark steel rails and an outside stair, shops below a blue awning (signs left out).
  // ref: SV Aug 2024 (5.56646,-0.23788 h186) and Aug 2024 (5.56632,-0.23764 h264)
  bld('w1150255034', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#ecebe5', trim: '#3f7f5c', win: 'dark', winW: 1.2, winH: 1.2, module: 3.4, frame: '#6e4c37',
    front: { facing: 34 }, shops: true, shopsClosed: 0.3, awnings: ['#2f5a9a'], balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#2c2c2c', slab: '#e2e0d9' },
    roof: 'hip', roofColour: '#8a4535', pitch: 0.25, eaves: 0.6 }),
  // A single-storey row of lock-ups in yellowish cream render behind the lorry park, a flat roof with a parapet and a
  // concrete canopy over the shop fronts (the billboard on its roof left out).
  // ref: SV Aug 2024 (5.56458,-0.23479 h230) (no far view)
  bld('ob@-1664.3,-5038.3', '', { floors: 1, groundH: 3.8, wall: '#d8c48e', front: { facing: 30 }, shops: true, shopsClosed: 0.3, canopy: { depth: 1.5 }, parapet: 0.6 }),
  // A long old shophouse: two storeys of peach render, pairs of grey louvred shutters upstairs, auto-parts shops below,
  // a low hipped grey sheet roof with deep eaves.
  // ref: SV Aug 2024 (5.56378,-0.23349 h167) and Aug 2024 (5.56364,-0.23325 h254)
  shophouse('w746935040', '', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#e8c3a2', frame: '#8f9496', winW: 1.4, winH: 1.6, module: 3.6, front: { facing: 32 },
    pilasters: false, ledges: false, roofColour: '#8b8b87', pitch: 0.15, eaves: 1.0, shutters: ['#8f9295', '#6d7073'] }),
  // A tall single storey of bare grey blockwork shops (auto parts, wheels and tyres) behind a long green sheet canopy.
  // ref: SV Aug 2024 (5.56344,-0.23294 h231) and Aug 2024 (5.56359,-0.23317 h159)
  bld('ob@-1446.7,-5166.6', '', { floors: 1, groundH: 4.4, wall: '#bdb6a6', finish: 'concrete', front: { facing: 32 }, shops: true, shopsClosed: 0.2, parapet: 0.3,
    extra: { ground: { canopies: [{ sides: { facing: 32 }, depth: 2.4, h: 3.0, colour: '#3f8a63', slope: 0.3, finish: 'sheet' }] } } }),
  // Tyre sellers' stacks, umbrellas, a kiosk and a hoarding along the road: no building on the outline.
  // ref: SV Aug 2024 (5.56235,-0.23112 h263) and Sept 2024 (5.56213,-0.23095 h287)
  skip('ob@-1255.9,-5274.9', 'tyre sellers\' stacks, umbrellas and a hoarding along the road, no building'),
  // Under the unfinished frame: a tyre store of green corrugated sheet with a tarpaulin lean-to, a low rusty roof.
  // ref: SV Sept 2024 (5.56213,-0.23095 h217) and Aug 2024 (5.56200,-0.23071 h277)
  kernel('ob@-1217.3,-5301.7', '', 1, '#3d7a5a', '#8a7560', { roof: 'gable', pitch: 0.1, groundH: 2.7, eaves: 0.3, wallMat: 'metal' }),
];
