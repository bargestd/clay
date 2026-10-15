// Ring Road West at Abossey Okai, the low frontage 3 (kiosks, sheds, one- and two-storey shops within 12 m of the road),
// from the Oblogo Road junction north past the Giti tyre building towards Obetsebi Lamptey Circle (the route streets).
// Street View look-only, Aug 2024 up to the Giti building, Feb 2016 north of it (the only imagery there). Written from
// the batch file. Brands, billboards and painted adverts are left out; the wall under them is drawn.
// Not drawn from a spec (the procedural shell stays):
//   w1299595616, w1289218500: kiosks south of the Oblogo Road corner; their own pictures failed and no other picture
//     looks their way.
//   ob@-1272.6,-5770.0, w1299596891, w1299596892: kiosks by the arcaded block south of the circle; only 2016 imagery
//     covers them and in 2016 their places were an open forecourt and a compound wall (built since).
//   w879757414: the row of tyre shops under the flyover, already authored in graphicRoad3.ts.
import { bld, glass, kernel, skip } from '../kit';
import type { Hex, HeroSpec } from '../types';

// Closed timber shutters over the windows of the old bungalows: the louvre blades in the shutters' paint, no rooms
// behind them.
const shuttered = (s: HeroSpec, paint: Hex): HeroSpec => {
  for (const r of s.skin) if (r.skin.kind === 'punched') r.skin.glass = glass('louvre', { tint: paint, refl: 0.08, rooms: false });
  return s;
};

// A row of lock-ups along the road: steel doors or shutters between piers, a low sheet roof that runs out over the front
// on timber or steel posts. A hipped roof of low pitch stands in for the lean-to where the kernel's skillion would rise
// the wrong way (it rises away from the longest wall, which is the back on some of these).
const lockups = (id: string, o: { wall: Hex; facing: number; shutters: Hex[]; roof: Hex; groundH?: number; depth?: number; closed?: number;
  module?: number; lean?: boolean }): HeroSpec => {
  const h = o.groundH ?? 3.0;
  return bld(id, '', { floors: 1, groundH: h, wall: o.wall, front: { facing: o.facing }, shops: true, shopModule: o.module ?? 3.0, shutters: o.shutters,
    shopsClosed: o.closed ?? 0.8, shopsGlazed: 0, roof: o.lean ? 'skillion' : 'hip', roofColour: o.roof, pitch: 0.12, eaves: 0.4,
    extra: { ground: { canopies: [{ sides: { facing: o.facing }, depth: o.depth ?? 1.2, h: h - 0.3, t: 0.08, colour: o.roof, finish: 'sheet', slope: 0.25, posts: true }] } } });
};

// The pink shop block with a hall on its roof (2016): one storey of mauve-pink render with teal steel doors, and on top
// an open storey under a low hipped sheet roof carried on red-painted steel columns (drawn as a frame with the hall's
// shadowed inside set well back). Its fascia says "Joeregi Hotel", but the hotel looks to be the arcaded block next
// door, so no name is given.
const joeregi = bld('w1299596898', '', { floors: 2, groundH: 3.6, floorH: 3.0, wall: '#c793a5', front: { facing: 120 }, shops: true, shopModule: 3.6,
  shutters: ['#4f9d90', '#5da89b'], shopsClosed: 0.85, shopsGlazed: 0, win: 'dark', winW: 1.0, winH: 1.2, roof: 'hip', roofColour: '#8d8983',
  pitch: 0.18, eaves: 0.7 });
joeregi.skin.unshift({ floors: [1, 1], skin: { kind: 'frame', frame: '#a94d55', finish: 'metal', module: 4.0, colW: 0.25, colD: 0.05, slabH: 0.3,
  slabD: 0.05, recess: 1.2, infill: { kind: 'solid', wall: '#57514d', finish: 'concrete' } } });

export const specs: HeroSpec[] = [
  // East side, opposite the Oblogo Road corner: a water depot's shed, one storey of white render (its front painted all
  // over with the depot's advert, left out) under a low rusty sheet roof with a blue-grey fascia.
  // ref: SV Aug 2024 (5.55501,-0.23171 h50) and (5.55526,-0.23177 h135)
  kernel('w881017868', '', 1, '#e5e2db', '#8c5341', { roof: 'hip', pitch: 0.15, eaves: 0.6, groundH: 3.2 }),
  skip('ob@-1284.4,-6077.6', 'duplicate outline of the water depot shed (w881017868), shifted 3.5 m towards the road'),
  // West side at the Oblogo Road corner: two storeys of salmon-pink render, the ground floor's dark grey steel doors
  // under a roof on posts (w1293698170), a balcony with a steel rail along the upper floor, big aluminium windows, a low
  // hipped grey sheet roof with deep eaves.
  // ref: SV Aug 2024 (5.55532,-0.23189 h276) and (5.55511,-0.23184 h320)
  bld('w1293698168', '', { floors: 2, groundH: 3.4, floorH: 3.0, wall: '#d9836b', trim: '#cbc2b6', win: 'clear', winW: 1.6, winH: 1.5, module: 3.2,
    frame: '#8c8f92', front: { facing: 103 }, shops: true, shopModule: 3.6, shutters: ['#5a5856', '#47494b'], shopsClosed: 0.85, shopsGlazed: 0,
    balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#3b3c3d', slab: '#cbc2b6' }, roof: 'hip', roofColour: '#7e7d79', pitch: 0.15, eaves: 1.0 }),
  // In front of it: a lean-to sheet roof on thin dark posts over the pavement, a food stall and chairs under it.
  // ref: SV Aug 2024 (5.55532,-0.23189 h276) and (5.55511,-0.23184 h320)
  { id: 'w1293698170', floors: 1, groundH: 3.3, skin: [{ skin: { kind: 'open', module: 3.1, colW: 0.12, colour: '#5d5853', fascia: 0.25, fasciaColour: '#7b7066' } }],
    roof: { parapet: 0, deck: '#7c7166' } },
  skip('w1293698169', 'the corner of oblogo road is open pavement with a signboard and a steel box in aug 2024'),
  // East side: the front of a tyre shop, steel bars all round with tyres stacked behind them, under a low hipped roof of
  // rusty brown sheets. ref: SV Aug 2024 (5.55565,-0.23181 h73) and (5.55595,-0.23183 h149)
  kernel('w881017874', '', 1, '#5f5c57', '#86584a', { roof: 'hip', pitch: 0.2, eaves: 0.5, groundH: 2.7, wallMat: 'metal' }),
  skip('ob@-1298.1,-5986.1', 'market tents over a motorbike stand in front of the pharmacy, not a building'),
  // West side by the First Atlantic Bank's gate: a sky-blue shipping container used as a shop.
  // ref: SV Aug 2024 (5.55597,-0.23194 h240) and (5.55628,-0.23193 h192)
  kernel('w1286343687', '', 1, '#4a83c2', '#77818a', { roof: 'flat', wallMat: 'metal', groundH: 2.6 }),
  // A small white gatehouse with a flat roof behind the bank's white wall and purple gates. Low confidence: only its top
  // shows over the wall. ref: SV Aug 2024 (5.55597,-0.23194 h240)
  kernel('w1286343686', '', 1, '#e8e7e2', '#a8a6a0', { roof: 'flat', roofMat: 'concrete', groundH: 2.6 }),
  // A row of single-storey lock-ups under one long lean-to of weathered grey sheets on timber posts, a raised concrete
  // step in front. This end: grey-white walls (a car maker's badge painted on one door, left out), yellow doors and a
  // timber-slatted shopfront.
  // ref: SV Aug 2024 (5.55597,-0.23194 h240) and (5.55608,-0.23193 h253)
  lockups('w1286343685', { wall: '#d2cec6', facing: 94, shutters: ['#c99a3e', '#8d6b45', '#b9b5ad'], roof: '#9b978e' }),
  // The row's middle: sage-green walls and green steel doors.
  // ref: SV Aug 2024 (5.55608,-0.23193 h265) and (5.55628,-0.23193 h204)
  lockups('w1286343683', { wall: '#8ea275', facing: 92, shutters: ['#6f8f5e'], roof: '#9b978e' }),
  // The row's north end: ochre walls with cream steel double doors.
  // ref: SV Aug 2024 (5.55608,-0.23193 h253) and (5.55640,-0.23192 h202)
  lockups('w1286343682', { wall: '#c9a560', facing: 91, shutters: ['#d9c99c'], roof: '#9b978e', lean: true }),
  // A rust-brown sheet-steel kiosk with a barred front, a flat sheet roof. ref: SV Aug 2024 (5.55628,-0.23193 h251, h267)
  kernel('w1286343680', '', 1, '#6c4a3b', '#7b5646', { roof: 'skillion', pitch: 0.08, eaves: 0.3, groundH: 2.6, wallMat: 'metal' }),
  // A purple-blue shipping container set at an angle, its doors towards the road, a rusty lean-to sheet over it and a
  // food stall in front. ref: SV Aug 2024 (5.55628,-0.23193 h267) and (5.55640,-0.23192 h202)
  kernel('w1286343679', '', 1, '#54518b', '#7d5a48', { roof: 'skillion', pitch: 0.08, eaves: 0.4, groundH: 2.7, wallMat: 'metal' }),
  // A timber kiosk painted in red, yellow and green bands (drawn green, its largest band), a rusty sheet roof.
  // ref: SV Aug 2024 (5.55628,-0.23193 h335) and (5.55640,-0.23192 h202)
  kernel('w1286343678', '', 1, '#56804c', '#7d5a48', { roof: 'skillion', pitch: 0.1, eaves: 0.3, groundH: 2.6 }),
  // An old bungalow behind a pink compound wall: pale yellow render, blue timber louvred shutters and blue doors, a blue
  // fascia board, a hipped roof of dark grey sheets with a small gable over the south wing.
  // ref: SV Aug 2024 (5.55652,-0.23191 h274) and (5.55628,-0.23193 h335)
  shuttered(bld('w1290420630', '', { floors: 1, groundH: 3.6, wall: '#ebd795', win: 'louvre', winW: 1.1, winH: 1.5, module: 3.2, frame: '#3c72b3',
    front: { facing: 101 }, roof: 'hip', roofColour: '#74726d', pitch: 0.3, eaves: 0.6 }), '#3a6fae'),
  // In front of it, its gable end to the road: a small house of the same pale yellow, grey sheet gable roof with blue
  // bargeboards, louvre windows. ref: SV Aug 2024 (5.55662,-0.23189 h269) and (5.55640,-0.23192 h341)
  kernel('w1290420629', '', 1, '#e9d58f', '#7b7975', { roof: 'gable', pitch: 0.35, eaves: 0.4, groundH: 3.2 }),
  // A red-painted timber kiosk (its noodle adverts left out) under rusty lean-to sheets, a table under a sheet on posts.
  // ref: SV Aug 2024 (5.55662,-0.23189 h320) and (5.55640,-0.23192 h341)
  kernel('w1290420612', '', 1, '#b23b34', '#7c5644', { roof: 'skillion', pitch: 0.12, eaves: 0.5, groundH: 2.6 }),
  // A small white booth with a flat roof by the Giti building's forecourt. Low confidence.
  // ref: SV Aug 2024 (5.55681,-0.23184 h273) and (5.55640,-0.23192 h341)
  kernel('w1290420611', '', 1, '#e2dfd7', '#9a978f', { roof: 'flat', roofMat: 'concrete', groundH: 2.6 }),
  // North of the Giti building, three small shops on the road: a dark blue sheet-steel lock-up under pale sheets...
  // ref: SV Aug 2024 (5.55706,-0.23171 h287) and (5.55691,-0.23180 h5)
  kernel('w1290420626', '', 1, '#2d4b7b', '#aaa9a3', { roof: 'skillion', pitch: 0.1, eaves: 0.4, groundH: 2.7, wallMat: 'metal' }),
  // ...a blue-painted workshop (a car maker's badge painted on its doors and a sign board on posts, left out) under a
  // pale grey sheet roof...
  kernel('w1290420615', '', 1, '#2f5e9e', '#b3b2ac', { roof: 'hip', pitch: 0.2, eaves: 0.6, groundH: 3.0 }),
  // ...and a cream-rendered shop with a timber door under a rusty brown hipped roof.
  kernel('w1290420610', '', 1, '#d9cdb3', '#7b5a46', { roof: 'hip', pitch: 0.25, eaves: 0.5, groundH: 3.0 }),
  // Behind them: a bungalow whose hipped grey sheet roof shows over the shops; its walls are hidden. Low confidence.
  // ref: SV Aug 2024 (5.55706,-0.23171 h287)
  kernel('w1290420616', '', 1, '#d9d0be', '#7a7873', { roof: 'hip', pitch: 0.25, eaves: 0.5, groundH: 3.2 }),
  // A cluster of timber shacks under rusty lean-to sheets sloping to the road, stacked blocks for sale in front.
  // ref: SV Aug 2024 (5.55706,-0.23171 h287) and (5.55691,-0.23180 h5)
  kernel('w1290420617', '', 1, '#857160', '#7c5642', { roof: 'hip', pitch: 0.12, eaves: 0.6, groundH: 2.7 }),
  // Two small lock-up shops with maroon roller shutters between beige piers, grey sheet roofs (the second with grey and
  // maroon shutters), next to the unfinished three-storey block.
  // ref: SV Aug 2024 (5.55706,-0.23171 h287) and (5.55691,-0.23180 h5)
  bld('w1290420619', '', { floors: 1, groundH: 3.0, wall: '#bba08a', front: { facing: 115 }, shops: true, shopModule: 3.0, shutters: ['#7b2f2c', '#8a3a33'],
    shopsClosed: 0.9, shopsGlazed: 0, roof: 'hip', roofColour: '#8b8984', pitch: 0.2, eaves: 0.5 }),
  bld('w1290420618', '', { floors: 1, groundH: 3.0, wall: '#bba08a', front: { facing: 117 }, shops: true, shopModule: 3.0, shutters: ['#7b2f2c', '#c9c6bd'],
    shopsClosed: 0.9, shopsGlazed: 0, roof: 'hip', roofColour: '#8b8984', pitch: 0.2, eaves: 0.5 }),
  // ref: SV Feb 2016 (5.55761,-0.23153 h270) and (5.55735,-0.23166 h334)
  joeregi,
  // North of the Barclays branch (2016): a small sheet-steel lean-to painted blue under rusty sheets, at the south end of
  // the tyre sheds. Low confidence. ref: SV Feb 2016 (5.55864,-0.23094 h5) and (5.55872,-0.23090 h290)
  kernel('w910490534', '', 1, '#30598a', '#7f5a47', { roof: 'skillion', pitch: 0.1, eaves: 0.4, groundH: 2.6, wallMat: 'metal' }),
  // Behind a blue steel gate: a small white house with a blue door and blue bargeboards, a grey sheet gable roof.
  // ref: SV Feb 2016 (5.55872,-0.23090 h290) and (5.55864,-0.23094 h5)
  kernel('w910490535', '', 1, '#e8e6e0', '#8d8b85', { roof: 'gable', pitch: 0.3, eaves: 0.4, groundH: 2.8 }),
  // A long row of tyre stores and lock-ups under one grey sheet lean-to with a pale fascia, run out two metres over the
  // front on steel posts, tyres stacked under it; brown-red, blue and yellow doors behind.
  // ref: SV Feb 2016 (5.55888,-0.23081 h261) and (5.55864,-0.23094 h5)
  lockups('w910490538', { wall: '#b9a98c', facing: 120, shutters: ['#8c4636', '#d4b13f', '#2f5d8c'], roof: '#8f8b84', closed: 0.45, depth: 2.0, module: 4.0 }),
  // The row's north end, its narrow end on the road: a yellow lock-up (its sign left out) and a brown-red door.
  // ref: SV Feb 2016 (5.55895,-0.23077 h289) and (5.55872,-0.23090 h7)
  lockups('w910490539', { wall: '#d6b545', facing: 120, shutters: ['#d6b545', '#8c4636'], roof: '#8f8b84', depth: 2.0, module: 2.4 }),
  // An old bungalow behind a yellow compound wall: pale yellow render, grey-blue timber louvred shutters, a hipped roof of
  // grey sheets. ref: SV Feb 2016 (5.55895,-0.23077 h318) and (5.55872,-0.23090 h5)
  shuttered(bld('w910488631', '', { floors: 1, groundH: 3.6, wall: '#e4cf8a', win: 'louvre', winW: 1.3, winH: 1.7, module: 2.8, frame: '#4e7181',
    front: { facing: 117 }, roof: 'hip', roofColour: '#8f8c85', pitch: 0.3, eaves: 0.6 }), '#4e7181'),
  // A lube bay (Sronko 2006 Ltd in 2016, not named here as the picture is old): one tall storey with two big galvanised
  // roller shutters under a deep fascia (its sign and the billboard on the roof left out).
  // ref: SV Feb 2016 (5.55994,-0.23005 h277) and (5.55982,-0.23012 h5)
  bld('ob@-1134.5,-5528.2', '', { floors: 1, groundH: 4.6, wall: '#d7d4cd', front: { facing: 121 }, shops: true, shopModule: 4.6, shutters: ['#a4a7a6', '#b6b9b7'],
    shopsClosed: 0.5, shopsGlazed: 0, parapet: 0.4 }),
  // Next to it, a tyre stall: a low pale green-grey sheet roof on thin posts over racks of tyres. Low confidence (2016).
  // ref: SV Feb 2016 (5.56003,-0.23000 h276) and (5.55982,-0.23012 h5)
  { id: 'ob@-1129.6,-5519.0', floors: 1, groundH: 2.9, skin: [{ skin: { kind: 'open', module: 3.4, colW: 0.12, colour: '#6b6862', fascia: 0.25, fasciaColour: '#a3aa9c' } }],
    roof: { parapet: 0, deck: '#a3aa9c' } },
  // East side, on the Samir Engineering yard (2016): a single storey of white render behind the hoardings, the firm's
  // sign band along its top (left out), a flat roof. Only its top shows over the boards. Low confidence.
  // ref: SV Feb 2016 (5.56035,-0.22982 h134) and (5.56054,-0.22972 h186)
  kernel('w879762292', '', 1, '#e3e2de', '#8e8b85', { roof: 'flat', roofMat: 'concrete', groundH: 4.0 }),
];
