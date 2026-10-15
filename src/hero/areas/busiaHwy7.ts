// Dr. Busia High Street, the low frontage 1 (kiosks, sheds, one- and two-storey shops within 12 m of the road), from
// the Mallam footbridge east past the furniture sellers, the steel frame on the Page Centre corner, the tyre and bag
// stalls and the machinery yards to the kiosks in front of the Sika Yepena Memorial House at Odorkor (the route
// streets). Street View look-only, Feb 2016 (two kiosks, checked against Aug 2024 from the neighbours), Aug and Sept
// 2024. Written from the batch file. Brands, banners, billboards and painted adverts are left out; the wall under them
// is drawn.
// Most of these are timber and sheet kiosks of about 3 m: the roof kernel draws them with the colours seen, and a row of
// open stalls gets the shops skin so its fronts read open. The footprints along this road sit a few metres off the
// Street View positions, so a kiosk was matched by its size and its order along the row as well as by the bearing.
import { bld, kernel, skip } from '../kit';
import type { Hex, HeroSpec } from '../types';

/** A row of lock-ups and stalls: one storey of timber or sheet walls, open fronts or shutters along the street, a low
 *  sheet roof over them. */
const stalls = (id: string, facing: number, wall: Hex, roof: Hex, o: { h?: number; module?: number; closed?: number; glazed?: number; shutters?: Hex[];
  awnings?: Hex[]; eaves?: number } = {}): HeroSpec =>
  bld(id, '', { floors: 1, groundH: o.h ?? 3.0, wall, finish: 'ribbed', front: { facing }, shops: true, shopModule: o.module ?? 3.0,
    shopsClosed: o.closed ?? 0.3, shopsGlazed: o.glazed ?? 0, shutters: o.shutters, awnings: o.awnings, awningD: 1.0,
    win: 'dark', winW: 0.9, winH: 1.0, module: 6, roof: 'skillion', roofColour: roof, pitch: 0.08, eaves: o.eaves ?? 0.6 });

/** A kiosk painted in two colours, a band of one below the other (the white lock-ups with a blue base): the lower band
 *  is the plinth. */
const twoTone = (id: string, upper: Hex, lower: Hex, roof: Hex, h: number, band: number): HeroSpec =>
  bld(id, '', { floors: 1, groundH: h - band, wall: upper, finish: 'ribbed', blank: 'all', roof: 'skillion', roofColour: roof, pitch: 0.06, eaves: 0.4,
    extra: { plinth: band, plinthWall: { colour: lower, finish: 'render' } } });

/** A roof on posts (a stall under a stretched sheet or tarpaulin): the open skin draws the posts. */
const posts = (id: string, h: number, roof: Hex, post: Hex, module: number): HeroSpec => ({
  id, floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module, colW: 0.12, colour: post, fascia: 0.35, fasciaColour: roof } }],
  roof: { parapet: 0, deck: roof },
});

/** A low white-walled store behind a compound wall, its roof edge a blue fascia band (the contractor's yard at Yartey Street). */
const whiteStore = (id: string): HeroSpec =>
  bld(id, '', { floors: 1, groundH: 2.6, wall: '#e5e3dd', trim: '#3d62a0', blank: 'all', parapet: 0.35 });

export const specs: HeroSpec[] = [
  // At the Mallam footbridge, north side: a stall on a raised floor, its front of green-painted steel bars round a
  // timber frame (clothes and a mannequin inside), a blue-grey painted base, a grey corrugated sheet roof.
  // ref: SV Aug 2024 (5.57299,-0.28038 h326) and Sept 2024 (5.57285,-0.28053 h32)
  stalls('ob@-6691.7,-4083.3', 158, '#5d6c80', '#9ea3a4', { h: 2.9, module: 2.7, closed: 0.1 }),
  // The Mallam footbridge's ramp and landing over a row of stalls: from above one long roof of 54 by 12 m, which a box
  // would fill in under the bridge. ref: SV Aug 2024 (5.57308,-0.28016 h30) and Sept 2024 (5.57285,-0.28053 h49)
  skip('ob@-6648.2,-4058.5', 'the mallam footbridge ramp over a row of stalls, seen from above as one long roof'),
  // South side, at the foot of the compound wall under a big tree: the carpet seller's shed, reddish-brown planks and
  // sheet behind the rolls stacked along its front, a pale grey sheet roof.
  // ref: SV Aug 2024 (5.57422,-0.27788 h132) and Aug 2024 (5.57432,-0.27771 h220)
  kernel('w1363867697', '', 1, '#7d4b3d', '#b6b8b6', { roof: 'skillion', pitch: 0.06, eaves: 0.4, groundH: 3.0, wallMat: 'metal' }),
  // North side, beside the gate of the yellow galleried house: a cream lock-up with red steel doors under a green
  // gabled sheet roof, a lean-to on timber posts in front of it.
  // ref: SV Aug 2024 (5.57466,-0.27741 h342) and Aug 2024 (5.57450,-0.27769 h37)
  kernel('w1363866022', '', 1, '#e2d4ad', '#7f9c88', { roof: 'gable', pitch: 0.18, eaves: 0.6, groundH: 2.9 }),
  // The furniture showroom: a deep shed of dark brown timber planks and maroon sheet, its front open behind steel
  // grilles under a lean-to on white posts with the sofas set out beneath (the long banner along its fascia left out).
  // ref: SV Aug 2024 (5.57471,-0.27732 h358) and Aug 2024 (5.57456,-0.27758 h37)
  bld('w1363866024', '', { floors: 1, groundH: 3.6, wall: '#6e4036', finish: 'ribbed', front: { facing: 150 }, shops: true, shopModule: 4.0,
    shopsClosed: 0.1, shopsGlazed: 0, shutters: ['#8b8f93'], win: 'dark', winW: 0.9, winH: 1.0, module: 6,
    arcade: { depth: 2.2, module: 4.5, colour: '#d6d4cf' }, roof: 'hip', roofColour: '#8a8580', pitch: 0.12, eaves: 2.6 }),
  // South side: two storeys of bare grey render, a row of lock-ups below (timber doors and steel grilles) behind a rusty
  // sheet lean-to on timber posts, the upper floor a frame of square columns with big aluminium windows in some bays and
  // others still open, a flat roof behind a plain parapet band; a concrete stair up the west end.
  // ref: SV Aug 2024 (5.57437,-0.27763 h104) and Aug 2024 (5.57452,-0.27738 h201)
  bld('w1363868648', '', { floors: 2, groundH: 3.5, floorH: 3.2, wall: '#bdb6a8', finish: 'concrete', trim: '#c9c3b6', win: 'clear', winW: 2.2, winH: 1.6,
    module: 3.6, sill: 0.9, frame: '#c9cccc', pilasters: true, front: { facing: 332 }, shops: true, shopModule: 3.6, shopsClosed: 0.5, shopsGlazed: 0,
    shutters: ['#6e5a48', '#8b8f93'], parapet: 0.6,
    extra: { ground: { canopies: [{ sides: { facing: 332 }, depth: 2.4, h: 3.0, colour: '#7b5a46', slope: 0.3, finish: 'sheet', posts: true }] } } }),
  // A curtain seller's kiosk: brown-painted walls round one big glazed front (the curtains hung behind it), a flat sheet
  // roof edged with a blue fascia.
  // ref: SV Aug 2024 (5.57452,-0.27738 h140) and Aug 2024 (5.57437,-0.27763 h81)
  bld('w1363868645', '', { floors: 1, groundH: 3.0, wall: '#6b4a3d', trim: '#3f6aa6', front: { facing: 332 }, shops: true, shopModule: 4.0,
    shopsClosed: 0, shopsGlazed: 1, win: 'dark', winW: 0.9, winH: 1.0, module: 6, parapet: 0.35 }),
  // A chop bar at the corner of the side street: lilac-painted timber and sheet walls with lattice panels and a glazed
  // food counter, a low grey-rust sheet roof running on as a lean-to over the seats on its east side.
  // ref: SV Aug 2024 (5.57461,-0.27721 h168) and Aug 2024 (5.57470,-0.27706 h218)
  kernel('w1363868644', '', 1, '#9585c2', '#8d8378', { roof: 'skillion', pitch: 0.07, eaves: 0.6, groundH: 2.8 }),
  // A building contractor's yard on the corner of Yartey Street: low white walls along the street with a blue fascia
  // band along their top, the stores behind them roofed just below it (the company's blue gate and its lettering left
  // out).
  // ref: SV Aug 2024 (5.57465,-0.27714 h141) and Aug 2024 (5.57480,-0.27689 h214)
  whiteStore('ob@-6317.6,-3918.0'),
  // A glass kiosk by the road: white steel frame and glazed panels all round, a red fabric awning with a scalloped
  // valance round its top.
  // ref: SV Aug 2024 (5.57475,-0.27697 h138) and Aug 2024 (5.57489,-0.27673 h222)
  bld('w1363866644', '', { floors: 1, groundH: 2.7, wall: '#e8e8e4', shops: 'all', shopModule: 3.0, shopsClosed: 0, shopsGlazed: 1,
    awnings: ['#b8403c'], awningD: 0.8, parapet: 0.2 }),
  // The second of the contractor's white stores behind the glass kiosk, the same white wall and blue fascia.
  // ref: SV Aug 2024 (5.57475,-0.27697 h132) and Aug 2024 (5.57489,-0.27673 h213)
  whiteStore('ob@-6302.5,-3908.7'),
  // A timber stall wrapped in tarpaulins, beige canvas round its sides and a red one over the top, printed banners
  // round its base. ref: SV Aug 2024 (5.57480,-0.27689 h157) and Aug 2024 (5.57494,-0.27665 h223)
  kernel('w1363866643', '', 1, '#b7ab93', '#a5463e', { roof: 'hip', pitch: 0.12, eaves: 0.3, groundH: 2.8 }),
  // A small kiosk of cream-painted corrugated sheet, two white-framed windows over a solid base, a grey sheet roof (the
  // mobile money signs left out). ref: SV Aug 2024 (5.57489,-0.27673 h158) and Aug 2024 (5.57504,-0.27649 h225)
  kernel('w1363866641', '', 1, '#d6cca6', '#a2a7a8', { roof: 'skillion', pitch: 0.06, eaves: 0.3, groundH: 2.6, wallMat: 'metal' }),
  // A blue container shop beside it, its side opened up for a provisions shop with a canvas awning on top.
  // ref: SV Aug 2024 (5.57489,-0.27673 h167) and Aug 2024 (5.57504,-0.27649 h224)
  kernel('w1363866642', '', 1, '#3f72b5', '#8d9194', { roof: 'skillion', pitch: 0.03, eaves: 0.3, groundH: 2.7, wallMat: 'metal' }),
  // By the Page Centre corner, south side: a row of single-storey timber lock-ups painted red-brown, rusty sheet roofs,
  // brooms, pipes and wares hung out along the front. (Its own near picture is a blurred photosphere; the neighbour's
  // Aug 2024 view from the same spot shows it.) Its outline lies on the pavement of the game's road, which leaves it
  // undrawn for now; the spec stands for when the outline is drawn.
  // ref: SV Aug 2024 (5.57615,-0.27456 h138) and Aug 2024 (5.57629,-0.27432 h224)
  stalls('w1363552352', 333, '#7b4a3e', '#7d5a45', { closed: 0.25 }),
  // The boutique row under the big tree on the corner: single-storey shops with glazed doors and open fronts, dresses
  // on mannequins along the pavement, rusty sheet roofs over red and purple fascia boards.
  // ref: SV Aug 2024 (5.57615,-0.27456 h138) and Aug 2024 (5.57629,-0.27432 h198)
  stalls('w1363552351', 333, '#cfc6b4', '#7a5a48', { module: 3.4, closed: 0.2, glazed: 0.3, shutters: ['#8b8f93', '#6e5a48'], eaves: 0.8 }),
  // A glass kiosk in front of the boutiques: white aluminium frames and a glazed double door, under a red fabric tent
  // roof with a scalloped valance.
  // ref: SV Aug 2024 (5.57624,-0.27440 h143) and Aug 2024 (5.57638,-0.27416 h220)
  bld('w1363552350', '', { floors: 1, groundH: 2.7, wall: '#e6e6e2', shops: 'all', shopModule: 2.6, shopsClosed: 0, shopsGlazed: 1,
    roof: 'gable', roofColour: '#b8393b', pitch: 0.45, eaves: 0.4 }),
  // Site cabins at the foot of the steel frame, behind the poster-covered sheet hoarding: pale pinkish-grey steel
  // container units with flat roofs. ref: SV Aug 2024 (5.57634,-0.27424 h137) and Aug 2024 (5.57648,-0.27400 h213)
  kernel('w1365324891', '', 1, '#b6a79d', '#a9a39a', { roof: 'skillion', pitch: 0.03, eaves: 0.2, groundH: 3.0, wallMat: 'metal' }),
  // A cluster of lock-ups past the frame: timber walls painted purple, steel grille fronts, rusty and grey sheet roofs, a
  // dark canvas awning at the west end (the height data's 6.8 m is a guess: one storey).
  // ref: SV Aug 2024 (5.57648,-0.27400 h133) and Aug 2024 (5.57662,-0.27375 h213)
  stalls('w1364606926', 331, '#57486a', '#7f6a58', { closed: 0.5, shutters: ['#6d7378'] }),
  // A lock-up of red-painted planks with galvanised sheet doors, a flat rusty sheet roof on timber poles reaching out
  // over the front (a clothes stall under a blue tent stands before it).
  // ref: SV Aug 2024 (5.57657,-0.27383 h168) and Aug 2024 (5.57667,-0.27367 h217)
  kernel('w1364606927', '', 1, '#9a3d36', '#7b5c48', { roof: 'skillion', pitch: 0.05, eaves: 1.2, groundH: 3.0 }),
  // North side: two lock-ups, one of white-painted sheet with a blue band along its foot, one of maroon timber with a
  // grilled door, a low rusty roof over both; a tyre shed and a container beyond.
  // ref: SV Aug 2024 (5.57772,-0.27202 h341) and Aug 2024 (5.57758,-0.27229 h39)
  twoTone('w1365701174', '#e3e3de', '#2f55a8', '#7d5f4c', 3.0, 0.9),
  // A car parts shop: red-brown face brick walls under a red-painted gabled sheet roof, its gable to the road, a dark
  // arched opening in the front; a red tarpaulin canopy on a steel frame and a mesh fence stand before it (the sign
  // left out). ref: SV Aug 2024 (5.57782,-0.27181 h319) and Aug 2024 (5.57772,-0.27202 h39)
  bld('w1365701166', '', { floors: 1, groundH: 3.3, wall: '#a65a44', finish: 'brick', front: { facing: 158 }, shops: true, shopModule: 3.8,
    shopsClosed: 0.3, shopsGlazed: 0, win: 'dark', winW: 0.9, winH: 1.0, module: 6, roof: 'gable', roofColour: '#b9433a', pitch: 0.5, eaves: 0.4 }),
  // A green-painted timber and sheet shed behind a low wall, a rusty sheet roof, between the pink house and the blue
  // warehouse (the outline reaches into the overgrown lot beside it: low confidence).
  // ref: SV Aug 2024 (5.57795,-0.27148 h328) and Aug 2024 (5.57785,-0.27174 h44)
  kernel('ob@-5710.1,-3534.4', '', 1, '#3f8c5c', '#7a5a47', { roof: 'skillion', pitch: 0.08, eaves: 0.4, groundH: 2.8 }),
  skip('ob@-5611.2,-3500.1', 'goods heaped under blue tarpaulins by the roadside, not a building'),
  skip('ob@-5614.8,-3539.8', 'a food cabinet under a gazebo tent and a frame of poles, not a building'),
  // South side at the Tawia Street corner: a cluster of kiosks, a blue-painted sheet one with glass display cabinets
  // before it, a green timber one and a timber stall, rusty sheet roofs.
  // ref: SV Aug 2024 (5.57822,-0.27031 h153) and Aug 2024 (5.57831,-0.27002 h226)
  stalls('ob@-5567.7,-3526.6', 352, '#4f78a6', '#7d5a45', { h: 2.9, closed: 0.4, shutters: ['#3f8a5c', '#c7848c', '#6d655a'] }),
  // An open timber stall under a blue tarpaulin stretched on poles, a scalloped valance along the front, between the
  // green lock-up and the pink kiosk.
  // ref: SV Aug 2024 (5.57827,-0.27013 h173) and Aug 2024 (5.57836,-0.26986 h234)
  posts('w1365936537', 2.6, '#2f61ab', '#6b5a48', 3.6),
  // North side: the furniture makers' workshops, open timber sheds on a raised concrete floor under low rusty and green
  // sheet roofs on timber posts, beds and sofas wrapped in plastic along the pavement.
  // ref: SV Aug 2024 (5.57854,-0.26970 h324) and Aug 2024 (5.57842,-0.27002 h43)
  stalls('ob@-5520.1,-3470.2', 165, '#6c5a48', '#7e6250', { h: 2.8, module: 3.4, closed: 0.05 }),
  // South side, the bag and sandal stalls: a kiosk of maroon corrugated sheet, its front open on a timber frame with
  // bags hung across it, a grey sheet roof.
  // ref: SV Aug 2024 (5.57873,-0.26858 h154) and Aug 2024 (5.57880,-0.26835 h233)
  kernel('w1363877816', '', 1, '#7c3434', '#8f918e', { roof: 'skillion', pitch: 0.06, eaves: 0.4, groundH: 3.0, wallMat: 'metal' }),
  // A green timber stall with a blue fringed awning over its front, dresses on mannequins outside (in 2016 a kiosk
  // under canvas awnings; 2024 from the neighbours' pictures).
  // ref: SV Feb 2016 (5.57878,-0.26842 h153) and Aug 2024 (5.57885,-0.26816 h233), Aug 2024 (5.57880,-0.26835 h233)
  stalls('w1363877817', 346, '#3e8a5e', '#8f918e', { h: 2.8, module: 3.6, closed: 0.2, awnings: ['#2f5fa8'] }),
  // A boutique kiosk: dark blue walls, a glazed door, a light blue sheet awning over its front with sandal racks
  // beneath. ref: SV Aug 2024 (5.57880,-0.26835 h153) (2024), Feb 2016 (5.57878,-0.26842 h158) and Aug 2024 (5.57885,-0.26816 h231)
  stalls('w1363877820', 345, '#34466e', '#8a8b88', { h: 2.8, module: 2.4, closed: 0, glazed: 0.6, awnings: ['#3a7cc0'] }),
  // An open stall of timber posts and lattice with wire mesh between them, a low sheet roof, bags hung on racks before
  // it. ref: SV Aug 2024 (5.57880,-0.26835 h153) and Aug 2024 (5.57888,-0.26807 h234)
  kernel('w1363877819', '', 1, '#7d6a55', '#8e8a82', { roof: 'skillion', pitch: 0.05, eaves: 0.3, groundH: 2.7 }),
  // A kiosk of lilac-painted corrugated sheet under a grey sheet roof with a deep overhang at the front.
  // ref: SV Aug 2024 (5.57880,-0.26835 h157) and Aug 2024 (5.57888,-0.26807 h233)
  kernel('w1363877818', '', 1, '#a99bc4', '#8f918f', { roof: 'skillion', pitch: 0.06, eaves: 0.9, groundH: 2.9, wallMat: 'metal' }),
  // A provisions shop: a timber frame with white-painted concertina grilles across its front, a brown fringed awning
  // along the top. ref: SV Aug 2024 (5.57885,-0.26816 h155) and Aug 2024 (5.57892,-0.26791 h226)
  stalls('w1363874579', 350, '#b7b0a2', '#8a7a6a', { module: 2.6, closed: 0.1, awnings: ['#8e5a50'] }),
  // A machinery repair yard: a rusty sheet roof on timber posts over the compactors and saws, plank walls at the back.
  // ref: SV Aug 2024 (5.57885,-0.26816 h159) and Aug 2024 (5.57892,-0.26791 h228)
  {
    id: 'w1363874580', floors: 1, groundH: 3.0,
    skin: [
      { sides: { facing: 174 }, skin: { kind: 'solid', wall: '#6b5844', finish: 'ribbed' } },
      { skin: { kind: 'open', module: 2.6, colW: 0.15, colour: '#6f5f4c', fascia: 0.3, fasciaColour: '#7a5a45' } },
    ],
    roof: { parapet: 0, deck: '#7a5a45' },
  },
  // A lock-up of grey galvanised sheet with double doors, timber boards round its top and a near-flat sheet roof.
  // ref: SV Aug 2024 (5.57888,-0.26807 h155) and Aug 2024 (5.57894,-0.26785 h227)
  kernel('w1363874578', '', 1, '#a4a49e', '#8d8b85', { roof: 'skillion', pitch: 0.04, eaves: 0.4, groundH: 3.2, wallMat: 'metal' }),
  // A bag stall: blue sheet walls hung with rucksacks, a pale green sheet roof, beside a row of sheet lock-ups.
  // ref: SV Aug 2024 (5.57897,-0.26776 h171) and Aug 2024 (5.57907,-0.26749 h230)
  kernel('w1363869985', '', 1, '#45699a', '#8fa697', { roof: 'skillion', pitch: 0.08, eaves: 0.6, groundH: 2.8, wallMat: 'metal' }),
  // North side by the containers: a kiosk of mint-green corrugated sheet, a rusty sheet roof overhanging its front.
  // ref: SV Aug 2024 (5.57979,-0.26551 h337) and Aug 2024 (5.57972,-0.26576 h50)
  kernel('ob@-5046.0,-3333.5', '', 1, '#7fc2a5', '#76604f', { roof: 'skillion', pitch: 0.08, eaves: 0.5, groundH: 3.0, wallMat: 'metal' }),
  skip('ob@-5006.8,-3316.5', 'a cleared dirt lot and a walled yard in front of the blue tyre dealer block in 2024, only a container kiosk at its edge'),
  // A small cream-walled room under a red and white tent on a steel frame, drinks sold from tables beneath it.
  // ref: SV Aug 2024 (5.58009,-0.26467 h350) and Aug 2024 (5.58000,-0.26491 h36)
  kernel('w1365012876', '', 1, '#e2d3b2', '#b54a40', { roof: 'hip', pitch: 0.3, eaves: 0.6, groundH: 2.6 }),
  // South side at Odorkor, before the Sika Yepena Memorial House: a lock-up of pale blue-green corrugated sheet with
  // satellite dishes on its roof and an open provisions shop of timber beside it, a low rusty sheet roof over both.
  // ref: SV Sept 2024 (5.57988,-0.26435 h168) and Sept 2024 (5.57997,-0.26404 h241)
  stalls('w1365012940', 336, '#9db2b3', '#7c5e4a', { h: 2.9, module: 3.6, closed: 0.5, shutters: ['#9db2b3'], eaves: 0.8 }),
  // A lock-up of corrugated sheet painted white above and blue below, a rusty sheet roof.
  // ref: SV Sept 2024 (5.57991,-0.26424 h181) and Sept 2024 (5.57999,-0.26396 h241)
  twoTone('w1365012939', '#e8e6e0', '#2c4f9e', '#7b5c48', 3.0, 1.2),
  // Behind the lock-ups, seen through the passage between them: a single-storey compound house of yellow-painted
  // render with a green door frame, rusty sheet roofs (low confidence: only glimpsed).
  // ref: SV Sept 2024 (5.57991,-0.26424 h183) and Sept 2024 (5.57999,-0.26396 h228)
  kernel('w1365012941', '', 1, '#e0c779', '#7b5d4a', { roof: 'hip', pitch: 0.2, eaves: 0.5, groundH: 3.2 }),
];

