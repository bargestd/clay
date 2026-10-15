// Nsawam Road from Kotobabi to Apenkwa, the low frontage 2 (the route streets): the shacks under the road's embankment
// at Kotobabi, the kiosks and lock-ups of Tesano and Abeka Junction, two bus shelters, two solar-panel canopies, a
// substation and a yard shed by GCTU. Street View look-only, Aug 2024. Written from the batch file. Brands, logos,
// billboards and signboards are left out; the wall under them is drawn. Roofs on posts are open structures, so their
// posts are drawn.
import { bld, kernel, shed } from '../kit';
import type { Hex, HeroSpec } from '../types';

/** A roof on posts (bus shelter, stall canopy, solar-panel frame): posts at `module`, a fascia band, no walls. */
const onPosts = (id: string, name: string, h: number, post: Hex, fascia: Hex, deck: Hex, o: { module?: number; colW?: number; fasciaH?: number } = {}): HeroSpec => ({
  id, ...(name ? { name } : {}), floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module: o.module ?? 4.0, colW: o.colW ?? 0.15, colour: post, fascia: o.fasciaH ?? 0.3, fasciaColour: fascia } }],
  roof: { parapet: 0, deck },
});

/** A shack or kiosk of sheet and timber under a low lean-to sheet roof (drawn by the roof kernel). */
const shack = (id: string, wall: Hex, roof: Hex, h = 2.6, o: { roof?: 'skillion' | 'gable' | 'hip' | 'flat'; pitch?: number; wallMat?: 'render' | 'block' | 'metal' } = {}): HeroSpec =>
  kernel(id, '', 1, wall, roof, { roof: o.roof ?? 'skillion', pitch: o.pitch ?? 0.08, groundH: h, eaves: 0.4, wallMat: o.wallMat ?? 'metal' });

export const specs: HeroSpec[] = [
  // Kotobabi, east side: a row of shacks on the low ground under the road's embankment, seen from the road as roofs
  // just below the railing: grey, rusty and blue sheets, some covered with green tarpaulin held down by blocks.
  // A shack under a light grey corrugated sheet roof. ref: SV Aug 2024 (5.60741,-0.22598 h69), (5.60769,-0.22604 h148)
  shack('w651118709', '#8a7f72', '#8f9497'),
  // A shack under rusty brown sheets. ref: SV Aug 2024 (5.60741,-0.22598 h96), (5.60769,-0.22604 h150)
  shack('w651118707', '#7d6a58', '#8a5a40'),
  // A shack under blue and grey sheets. ref: SV Aug 2024 (5.60741,-0.22598 h94), (5.60760,-0.22602 h151)
  shack('w651118705', '#7d7468', '#6f8aa3'),
  // A shack roofed with green tarpaulin weighed down by blocks. ref: SV Aug 2024 (5.60730,-0.22596 h92), (5.60760,-0.22602 h151)
  shack('w651118703', '#7d6a58', '#3f7a6a'),
  // Rusty sheet roofs. ref: SV Aug 2024 (5.60720,-0.22594 h72), (5.60751,-0.22600 h150)
  shack('w651118700', '#7d6a58', '#8d6248'),
  // The widest of the rusty brown sheet roofs. ref: SV Aug 2024 (5.60720,-0.22594 h68), (5.60751,-0.22600 h150)
  shack('w651118698', '#7d6a58', '#87604a', 2.7),
  // Blue-grey corrugated sheets. ref: SV Aug 2024 (5.60712,-0.22593 h71), (5.60741,-0.22598 h151)
  shack('w651118694', '#8a7f72', '#7c8fa2'),
  // Green tarpaulin with stones on it. ref: SV Aug 2024 (5.60712,-0.22593 h88), (5.60741,-0.22598 h153)
  shack('w651118692', '#7d6a58', '#3d7768'),
  // Grey asbestos sheets. ref: SV Aug 2024 (5.60712,-0.22593 h97), (5.60741,-0.22598 h154)
  shack('w651118688', '#8a7f72', '#8e918d'),
  // Rusty corrugated sheets. ref: SV Aug 2024 (5.60712,-0.22593 h97), (5.60741,-0.22598 h154)
  shack('w651118686', '#7d6a58', '#8b5c43'),
  // A rusty brown steel lock-up (an old container) beside the LED billboard's columns.
  // ref: SV Aug 2024 (5.60702,-0.22592 h93), (5.60730,-0.22596 h153)
  shack('w651118682', '#7a4a36', '#7a4a36', 2.6, { roof: 'flat' }),
  // A bigger shed below the road under a grey corrugated roof, a strip of maroon sheet along its front.
  // ref: SV Aug 2024 (5.60690,-0.22590 h73), (5.60662,-0.22588 h15)
  shed('w651118676', '', 2.8, '#8a7d70', '#9a9d9f', { pitch: 0.1 }),

  // West side, in a car dealer's lot behind a tiled planter wall and a blue fence: the low white office at the back,
  // mostly hidden by the cars, under a flat roof. ref: SV Aug 2024 (5.60683,-0.22608 h246), (5.60655,-0.22605 h327)
  kernel('ob@-684.6,-357.8', '', 1, '#e8e6e0', '#a3a4a2', { roof: 'flat', roofMat: 'concrete', groundH: 3.0 }),

  // East side at the corner of the side road: the key cutter's kiosk, cream timber under a rusty gabled sheet roof
  // with a teal fascia. ref: SV Aug 2024 (5.60645,-0.22584 h88), (5.60671,-0.22588 h148)
  shack('w651118674', '#d9cfae', '#9a6448', 2.7, { roof: 'gable', pitch: 0.2, wallMat: 'render' }),
  // Beside it a white block lock-up with grey timber doors under a rusty lean-to roof.
  // ref: SV Aug 2024 (5.60645,-0.22584 h79), (5.60671,-0.22588 h146)
  shack('w651118668', '#e2ded4', '#8c5f47', 2.8, { wallMat: 'render' }),
  // Under the big tree, below the railing: a teal-walled shack under rusty sheets.
  // ref: SV Aug 2024 (5.60635,-0.22584 h75), (5.60662,-0.22588 h150)
  shack('w651118672', '#3f7f78', '#8a5d45'),
  // Two more shacks under the tree, only their grey corrugated roofs showing through the leaves.
  // ref: SV Aug 2024 (5.60635,-0.22584 h77), (5.60662,-0.22588 h151)
  shack('w651118666', '#9a8f82', '#8d9192'),
  // ref: SV Aug 2024 (5.60635,-0.22584 h75), (5.60655,-0.22585 h151)
  shack('w651118667', '#9a8f82', '#8d9192'),

  // At the corner of the side road in front of the yellow hospital block: an electricity substation, white rendered
  // block with green louvred steel doors and a flat concrete roof, behind a timber slat fence.
  // ref: SV Aug 2024 (5.60575,-0.22579 h98), (5.60604,-0.22581 h153)
  kernel('w651118664', '', 1, '#e4e1da', '#9c9a94', { roof: 'flat', roofMat: 'concrete', groundH: 3.0 }),

  // Tesano bus stop (its name is on the shelter's fascia): a long shelter, a flat roof with a red fascia on dark steel
  // posts, advertising panels and benches at the back. ref: SV Aug 2024 (5.60436,-0.22574 h106), (5.60471,-0.22576 h157)
  onPosts('w651124997', 'Tesano bus stop', 2.9, '#4d5052', '#cf5a55', '#c45a52', { module: 4.4, colW: 0.12, fasciaH: 0.35 }),
  // The ticket kiosk beside it: a small coral-red rendered block with a barred window under a flat slab.
  // ref: SV Aug 2024 (5.60425,-0.22573 h81), (5.60459,-0.22576 h153)
  kernel('w651124995', '', 1, '#d8655e', '#c95a52', { roof: 'flat', roofMat: 'concrete', groundH: 2.5 }),
  // A second shelter: a white fascia board on dark posts over a grey back panel and benches.
  // ref: SV Aug 2024 (5.60425,-0.22573 h99), (5.60459,-0.22576 h155)
  onPosts('w651124996', '', 2.8, '#4d5052', '#e7e7ec', '#9fa2a4', { module: 2.8, colW: 0.12, fasciaH: 0.6 }),

  // West side: a frame of solar panels on two steel posts about 4 m up, over a fenced yard with a grey switch box.
  // ref: SV Aug 2024 (5.60343,-0.22583 h263), (5.60313,-0.22579 h329)
  onPosts('ob@-656.5,-728.6', '', 4.2, '#b7babd', '#3d4652', '#2f3a48', { module: 4.5, colW: 0.25, fasciaH: 0.15 }),

  // East side by the gate of Prudential Bank's yard: a small white pavilion (the ATM lobby and a guard room) under a
  // dark slate-blue hipped roof of tile sheets with a blue fascia. ref: SV Aug 2024 (5.60334,-0.22567 h99), (5.60353,-0.22568 h155)
  kernel('w651125008', '', 1, '#ebeae5', '#4d5664', { roof: 'hip', roofMat: 'tile', pitch: 0.4, groundH: 3.0, eaves: 0.6 }),
  // Between Prudential Bank and GCB: a single-storey shack with an open shop front and a satellite dish under a low
  // rusty gabled sheet roof. ref: SV Aug 2024 (5.60304,-0.22564 h100), (5.60334,-0.22567 h158)
  kernel('w651125000', '', 1, '#a8968a', '#8b5a43', { roof: 'gable', pitch: 0.15, groundH: 2.9, eaves: 0.6 }),
  // One storey of white render: a blue sheet awning across the front over two pairs of blue steel doors, a low grey
  // sheet roof behind the parapet (the billboard on the roof left out).
  // ref: SV Aug 2024 (5.60279,-0.22560 h72), (5.60304,-0.22564 h141)
  bld('w644518753', '', { floors: 1, groundH: 3.6, wall: '#e4e1da', front: { facing: 262 }, shops: true, shopModule: 3.4, shutters: ['#4f7fae', '#3f6f9e'],
    shopsClosed: 0.8, shopsGlazed: 0, awnings: ['#2f5f9a'], roof: 'hip', roofColour: '#8f918f', pitch: 0.12, eaves: 0.3 }),
  // A tyre shop: one storey of white render with blue posts and doors under two blue awnings, tyres stacked in front,
  // a low rusty sheet roof. ref: SV Aug 2024 (5.60263,-0.22556 h67), (5.60293,-0.22562 h141)
  bld('w644518332', '', { floors: 1, groundH: 3.6, wall: '#dedbd3', front: { facing: 264 }, shops: true, shopModule: 4.0, shutters: ['#2f4f8a'],
    shopsClosed: 0.4, shopsGlazed: 0, awnings: ['#3b6fb6', '#2f5fa8'], roof: 'hip', roofColour: '#8a6a52', pitch: 0.12, eaves: 0.4 }),
  // A shop of cream render with orange panelled double doors behind orange railings, under a grey corrugated lean-to
  // roof with a white fascia. ref: SV Aug 2024 (5.60256,-0.22555 h63), (5.60279,-0.22560 h146)
  bld('w644518331', '', { floors: 1, groundH: 3.0, wall: '#e2d6bf', front: { facing: 261 }, shops: true, shopModule: 2.8, shutters: ['#d9822f'],
    shopsClosed: 0.6, shopsGlazed: 0, roof: 'hip', roofColour: '#6f726f', pitch: 0.15, eaves: 0.8 }),
  // The single-storey front of the three-storey block behind: grey render, lock-ups behind grey steel doors under a
  // deep box fascia, a flat roof (the billboard over it left out). ref: SV Aug 2024 (5.60247,-0.22553 h77), (5.60279,-0.22560 h149)
  bld('w644518329', '', { floors: 1, groundH: 4.0, wall: '#7f868d', front: { facing: 261 }, shops: true, shopModule: 3.2, shutters: ['#7b8288', '#6e757b'],
    shopsClosed: 1, shopsGlazed: 0, canopy: { depth: 0.8, colour: '#6f777e' }, parapet: 0.6 }),
  // A row of lock-ups: a pink shop with grey doors, then green steel doors, then a glazed shop with green walls, all
  // under a sheet lean-to on thin posts and a low sheet roof. ref: SV Aug 2024 (5.60238,-0.22550 h53), (5.60263,-0.22556 h140)
  bld('w644518328', '', { floors: 1, groundH: 3.2, wall: '#cdbfb2', front: { facing: 263 }, shops: true, shopModule: 3.0, shutters: ['#7e9a46', '#8aa24f', '#8a8f94'],
    shopsClosed: 0.8, shopsGlazed: 0.1, canopy: { depth: 1.5, colour: '#8c8f8d' }, roof: 'hip', roofColour: '#8b7b6b', pitch: 0.1, eaves: 0.5 }),
  // An electrical goods shop: a tiled forecourt with a water tank under a rusty sheet roof on timber posts, brown
  // doors behind it and a shop with blue doors (the big signboard left out). ref: SV Aug 2024 (5.60227,-0.22547 h57), (5.60247,-0.22553 h132)
  bld('w644457831', '', { floors: 1, groundH: 3.2, wall: '#c4c0b6', front: { facing: 266 }, shops: true, shopModule: 3.6, shutters: ['#4a78a8', '#7a4a3a'],
    shopsClosed: 0.5, shopsGlazed: 0.1, roof: 'hip', roofColour: '#8a6248', pitch: 0.12, eaves: 1.2 }),
  // At the corner of the side road: a laundry and a herbal clinic in one storey of glazed shopfronts and pale render
  // under a tan hipped sheet roof (the posters and signs that cover the front left out).
  // ref: SV Aug 2024 (5.60179,-0.22529 h59), (5.60204,-0.22539 h129)
  bld('w647501527', '', { floors: 1, groundH: 3.2, wall: '#d8d4c8', front: { facing: 272 }, shops: true, shopModule: 2.8, shopsClosed: 0.2, shopsGlazed: 0.5,
    roof: 'hip', roofColour: '#c39a6e', pitch: 0.3, eaves: 0.6 }),

  // Kiosks by the traffic lights at Abeka Junction, north to south. A white kiosk with a glazed food counter under a
  // rusty sheet canopy. ref: SV Aug 2024 (5.60150,-0.22514 h60), (5.60174,-0.22526 h131)
  shack('w647477320', '#e9e8e3', '#8f6a52', 2.7, { wallMat: 'render' }),
  // A dark grey steel kiosk with a juice cabinet. ref: SV Aug 2024 (5.60150,-0.22514 h69), (5.60174,-0.22526 h134)
  shack('w647477318', '#4f5356', '#6d6a66', 2.7),
  // A yellow-orange timber kiosk with a shutter of planks under a green sheet roof.
  // ref: SV Aug 2024 (5.60144,-0.22511 h71), (5.60174,-0.22526 h135)
  shack('w647477315', '#d99a3a', '#5f8a55', 2.7, { wallMat: 'render' }),
  // The timber stall beside it, the green sheet roof carried on posts over a counter.
  // ref: SV Aug 2024 (5.60144,-0.22511 h66), (5.60168,-0.22523 h133)
  onPosts('w647477314', '', 2.5, '#7a6248', '#5f8a55', '#5f8a55', { module: 2.4, colW: 0.1, fasciaH: 0.15 }),
  // A grey-white mobile-money kiosk under a blue sheet roof. ref: SV Aug 2024 (5.60144,-0.22511 h66), (5.60168,-0.22523 h131)
  shack('w647477317', '#dfe0dc', '#4f78b0', 2.7),
  // Further south, in front of the tyre yard: a kiosk of blue corrugated sheet under a blue gabled roof (the food
  // signboard on it left out). ref: SV Aug 2024 (5.60121,-0.22498 h56), (5.60144,-0.22511 h127)
  shack('w647477307', '#3f78b8', '#3f72ad', 2.8, { roof: 'gable', pitch: 0.2 }),
  // Beside it a rusty sheet roof on timber posts over a shop counter and a blue and white booth.
  // ref: SV Aug 2024 (5.60121,-0.22498 h55), (5.60144,-0.22511 h122)
  onPosts('w647477308', '', 2.8, '#6b5844', '#8a5a40', '#8a5a40', { module: 3.8, colW: 0.15, fasciaH: 0.25 }),

  // West side, opposite the Shell station: a mobile-money kiosk with a red framed glazed front under a rusty red
  // sheet roof. ref: SV Aug 2024 (5.60052,-0.22480 h237), (5.60027,-0.22468 h309)
  shack('w647467826', '#c8473d', '#a8584a', 2.8, { wallMat: 'render' }),
  // A row of shacks under rusty red sheet roofs: a food cart, a timber kiosk, a front of white steel grilles, a shop
  // with boxes stacked outside, an orange timber shed at the north end. ref: SV Aug 2024 (5.60044,-0.22476 h252), (5.60020,-0.22464 h312)
  shack('w647467825', '#b08a60', '#9b5546', 2.8),
  // A frame of solar panels on steel posts over a fenced yard with a switch box, behind the hedge of the median.
  // ref: SV Aug 2024 (5.60009,-0.22434 h263), (5.60028,-0.22451 h165)
  onPosts('w647467837', '', 4.2, '#b7babd', '#3d4652', '#2f3a48', { module: 4.5, colW: 0.25, fasciaH: 0.15 }),
  // South of Abeka Junction: a food kiosk glazed all round in white timber frames over a low wall, under a rusty sheet
  // roof (the menu posters left out). ref: SV Aug 2024 (5.59990,-0.22449 h260), (5.59973,-0.22440 h314)
  bld('w647467840', '', { floors: 1, groundH: 2.9, wall: '#e6e3dc', front: { facing: 61 }, shops: true, shopModule: 2.2, shopsClosed: 0, shopsGlazed: 0.9,
    roof: 'hip', roofColour: '#8c5e46', pitch: 0.1, eaves: 0.5 }),
  // A beige timber kiosk and a blue sheet one side by side under sheet roofs. ref: SV Aug 2024 (5.59990,-0.22449 h255), (5.59963,-0.22435 h311)
  shack('w647467842', '#d9c7a4', '#8c7a68', 2.8, { roof: 'gable', pitch: 0.15 }),
  // A grey shack of patched timber under rusty sheets. ref: SV Aug 2024 (5.59984,-0.22445 h252), (5.59963,-0.22435 h312)
  shack('w647467844', '#a8acae', '#8a6a56', 2.6),
  // A container kiosk in a drinks brand's red, under a pale grey sheet roof (the logo left out).
  // ref: SV Aug 2024 (5.59984,-0.22445 h238), (5.59963,-0.22435 h311)
  shack('w647467845', '#b8302b', '#cfcac0', 2.9, { roof: 'gable', pitch: 0.2 }),
  // A lock-up of green corrugated sheet with a green awning over a shoe stall, under rusty sheets.
  // ref: SV Aug 2024 (5.59984,-0.22445 h232), (5.60000,-0.22454 h172)
  shack('w647467846', '#8fa262', '#8a6450', 3.0),

  // East side near Ghana Communication Technology University, north to south. A clothes stall: a red canopy on a
  // steel frame over the racks. ref: SV Aug 2024 (5.59809,-0.22334 h65), (5.59837,-0.22348 h132)
  onPosts('w646474626', '', 2.6, '#5a5d60', '#d0604f', '#d0604f', { module: 2.4, colW: 0.1, fasciaH: 0.3 }),
  // A dress shop: a pink-red timber kiosk with a gabled rusty sheet roof and a blue awning over the mannequins.
  // ref: SV Aug 2024 (5.59809,-0.22334 h72), (5.59837,-0.22348 h133)
  bld('w646474628', '', { floors: 1, groundH: 3.0, wall: '#c9787f', front: { facing: 241 }, shops: true, shopModule: 3.0, shopsClosed: 0, shopsGlazed: 0,
    awnings: ['#3d5f9e'], roof: 'gable', roofColour: '#9a7a5c', pitch: 0.25, eaves: 0.4 }),
  // A teal timber kiosk with a grille window under a pale sheet roof. ref: SV Aug 2024 (5.59799,-0.22329 h57), (5.59828,-0.22344 h130)
  shack('w646474627', '#3f8a7a', '#bdbdb8', 2.8, { roof: 'gable', pitch: 0.2 }),
  // Past the gate of the vacant plot: a lock-up of teal steel doors under a rusty sheet overhang.
  // ref: SV Aug 2024 (5.59799,-0.22329 h71), (5.59828,-0.22344 h132)
  shack('w646474630', '#4fa08c', '#8a6a54', 3.0),
  // A bag shop: purple walls hung with luggage under a white gabled sheet roof.
  // ref: SV Aug 2024 (5.59790,-0.22324 h52), (5.59818,-0.22339 h130)
  shack('w646474629', '#7a6a9a', '#c6c7c3', 2.9, { roof: 'gable', pitch: 0.2 }),
  // A glazed boutique under a blue awning and a maroon steel lock-up under a red awning, one sheet roof over both.
  // ref: SV Aug 2024 (5.59790,-0.22324 h44), (5.59809,-0.22334 h129)
  bld('w646474631', '', { floors: 1, groundH: 3.2, wall: '#e9e7e2', front: { facing: 244 }, shops: true, shopModule: 3.6, shutters: ['#7a3a32'],
    shopsClosed: 0.5, shopsGlazed: 0.5, awnings: ['#3c6fb0', '#c84a48'], roof: 'gable', roofColour: '#b9bab6', pitch: 0.15, eaves: 0.4 }),
  // A shack of maroon steel sheets on timber poles under a rusty roof, next to the CBG branch.
  // ref: SV Aug 2024 (5.59780,-0.22318 h52), (5.59809,-0.22334 h131)
  shack('w644507129', '#7d3f36', '#8b5e46', 3.0),

  // West side: a gravestone maker's display yard: a rusty sheet roof on timber posts over the samples, behind a
  // rendered block wall carrying its signboard (left out). ref: SV Aug 2024 (5.59745,-0.22314 h231), (5.59725,-0.22304 h313)
  onPosts('w684179157', '', 3.2, '#7a6248', '#7b5a40', '#8a5a40', { module: 3.2, colW: 0.15, fasciaH: 0.3 }),

  // East side, in the yard of a trading company: an open-sided shed, cream rendered block to sill height and steel
  // bars above it to the eaves, under a gabled grey-brown sheet roof with a brown fascia (the painted name on the yard
  // wall left out). ref: SV Aug 2024 (5.59654,-0.22251 h49), (5.59684,-0.22267 h122)
  bld('w655101961', '', { floors: 1, groundH: 3.2, wall: '#d9c99a', front: { facing: 244 }, win: 'dark', winW: 2.2, winH: 1.6, module: 2.6, sill: 1.2,
    bars: '#5a5048', frame: '#5a5048', roof: 'gable', roofColour: '#8b7f74', pitch: 0.25, eaves: 0.5 }),
];
