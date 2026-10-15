// Winneba Road (N1), the low frontage 1 (kiosks, sheds, stalls and one- and two-storey shops within 12 m of the road),
// from West Hills Mall and the KFC corner at Weija east through Ngleshie Amanfro and the Weija junction to the Mallam
// end (the route streets). Street View look-only, Oct 2024 (Sept 2024 for one view, May 2016 where nothing newer
// exists). Written from the batch file. Brands, billboards, banners and painted adverts are left out; the walls under
// them are drawn.
//
// Most of this frontage is market stalls under tents and tarpaulins, parked cars and open forecourts that the building
// data mistook for buildings: those are skipped. Roofs on posts (stall shelters, the furniture market's sheds, the taxi
// rank and the bus shelter) use the open skin so their posts are drawn.
//
// Left out (the procedural shell stays): ob@-11300.7,-6257.1 (only May 2016 imagery, when the plot was bush and
// stacked blocks; whatever stands there now is not seen), w1470406044 (only May 2016 imagery, when the spot in front of
// the orange shop block was open ground), w1470406045 (only May 2016 imagery, when it was the paved forecourt of the
// lock-up row), ob@-9756.4,-6137.9 (no imagery from either pano).
// Not drawn although specified: the road clearance (pipeline/accra_pipeline/clearance.py) drops three outlines as standing
// on the carriageway: the car-parts stall ob@-13105.5,-6880.4, the food stall ob@-11602.9,-6298.9 and the green
// container ob@-11583.7,-6295.3. They stand on the pavement's outer edge; their specs take effect if that changes.
import { bld, kernel, skip } from '../kit';
import type { Hex, HeroSpec } from '../types';

/** A roof on posts (stall shelters, market sheds, the taxi rank, the bus shelter): posts at `module`, a fascia band, the
 *  roof deck in the sheet's colour. */
const shelter = (id: string, name: string, h: number, posts: Hex, roof: Hex,
  o: { module?: number; colW?: number; fascia?: number; fasciaColour?: Hex } = {}): HeroSpec => ({
  id, ...(name ? { name } : {}), floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module: o.module ?? 3.0, colW: o.colW ?? 0.15, colour: posts, fascia: o.fascia ?? 0.25, fasciaColour: o.fasciaColour ?? roof } }],
  roof: { parapet: 0, deck: roof },
});

export const specs: HeroSpec[] = [
  // --- West Hills and the KFC corner (Ngleshie Amanfro) ---
  // A cream pagoda tent over a lottery stall at the side-road corner opposite the A-mart.
  // ref: SV Oct 2024 (5.54632,-0.34230 h346) and (5.54629,-0.34257 h57)
  skip('w1451118522', 'a pagoda tent over a stall at the corner, not a building'),
  // An egg seller's stall under a purple tarpaulin on poles, among the food stalls under the billboards.
  // ref: SV Oct 2024 (5.54636,-0.34201 h343) and (5.54632,-0.34230 h56)
  skip('w1451118502', 'a stall under a purple tarpaulin on poles, not a building'),
  // The clothes sellers' row under a long green marquee tent on a steel frame, dresses hung along its front.
  // ref: SV Oct 2024 (5.54637,-0.34195 h321) and (5.54634,-0.34218 h57)
  skip('w1451118523', 'clothes stalls under a green marquee tent, not a building'),
  // A chop bar: one storey of orange-brown stained timber with carved fretwork bands, a band of big glazed windows in
  // the upper half over a solid dado (its food banner left out), a near-flat sheet roof behind a white fascia.
  // ref: SV Oct 2024 (5.54640,-0.34179 h322) and (5.54637,-0.34204 h57)
  kernel('w1451118524', '', 1, '#9a5a36', '#8d8478', { roof: 'skillion', pitch: 0.06, eaves: 0.4, groundH: 3.0 }),
  // A tilapia stall: a small box kiosk under a salmon-pink tarpaulin on poles, on the open ground by the pallet yard.
  // ref: SV Oct 2024 (5.54644,-0.34161 h4) and (5.54639,-0.34187 h64)
  skip('w1451118525', 'a food stall under a pink tarpaulin on poles, not a building'),
  // South side, by the lorry station in front of the yellow office block: a blue tarpaulin stretched over a frame, the
  // yellow railings of the stalls under it. ref: SV Oct 2024 (5.54631,-0.34150 h180) and (5.54640,-0.34120 h235)
  skip('w1451118507', 'stalls under a blue tarpaulin by the lorry station, not a building'),
  // A precast-concrete yard: balustrades, columns and paving blocks stacked in the open round a billboard's mast, with
  // only a low open shelter for the workers at its east end; the church behind stands far back.
  // ref: SV Oct 2024 (5.54650,-0.34135 h321), (5.54644,-0.34161 h44) and (5.54653,-0.34126 h3)
  skip('w1451118499', 'a precast-concrete yard with a billboard, no building on this outline'),
  // The car wash's open concrete forecourt in front of the Moments Memories block: only parked cars stand here.
  // ref: SV Oct 2024 (5.54653,-0.34126 h3), (5.54657,-0.34111 h336) and (5.54657,-0.34111 h2)
  skip('ob@-13435.2,-7004.5', 'parked cars on a car wash forecourt, no building'),
  skip('ob@-13427.2,-7002.9', 'parked cars on a car wash forecourt, no building'),
  skip('ob@-13421.2,-6999.5', 'parked cars on a car wash forecourt, no building'),
  // South side: taxis waiting on the open ground among banana plants, nothing built.
  // ref: SV Oct 2024 (5.54640,-0.34120 h177) and (5.54650,-0.34088 h233)
  skip('ob@-13423.8,-7045.5', 'taxis parked on open ground, no building'),
  // In the middle of the road: the grassy median between the carriageways.
  // ref: SV Oct 2024 (5.54643,-0.34109 h61) and (5.54653,-0.34078 h255)
  skip('ob@-13407.2,-7026.5', 'the grassy median between the carriageways, no building'),
  // A drinks kiosk: a white steel frame round red-painted grilles, a red sheet roof sloping to the road, drinks stacked
  // in front under a red pagoda tent. ref: SV Oct 2024 (5.54689,-0.34024 h347) and (5.54697,-0.34003 h274)
  kernel('w1458850502', '', 1, '#c9615a', '#c8584c', { roof: 'skillion', pitch: 0.08, eaves: 0.3, groundH: 2.6, wallMat: 'metal' }),
  // South side: two cars parked at the gap in a building site's rusty sheet hoarding, nothing built.
  // ref: SV Oct 2024 (5.54697,-0.33953 h151) and (5.54708,-0.33928 h224)
  skip('ob@-13236.5,-6976.5', 'cars parked by a building site hoarding, no building'),

  // --- east of the KFC: the kiosk rows ---
  // Two steel container kiosks side by side: a rusty red-brown one with a yellow fabric awning and a dark brown one, low
  // sheet roofs. ref: SV Oct 2024 (5.54762,-0.33836 h329) and (5.54753,-0.33858 h44)
  kernel('ob@-13120.9,-6886.8', '', 1, '#7a4a3c', '#86705e', { roof: 'skillion', pitch: 0.05, eaves: 0.5, groundH: 2.8, wallMat: 'metal' }),
  // A car-parts stall: a faded mauve corrugated roof on timber posts in two steps, open sides, timber cabinets under it.
  // ref: SV Oct 2024 (5.54773,-0.33821 h332) and (5.54756,-0.33848 h44)
  shelter('ob@-13105.5,-6880.4', '', 2.6, '#6e604f', '#9c7a86', { module: 2.5, colW: 0.12, fascia: 0.2 }),
  // A shop front of weathered timber boards with a run of dark steel grille panels, a phone stall in its doorway, a
  // near-flat sheet roof (the pub with its sign stands well behind). ref: SV Oct 2024 (5.54817,-0.33701 h345) and
  // (5.54810,-0.33729 h42)
  kernel('w1475421902', '', 1, '#7f7262', '#857d72', { roof: 'skillion', pitch: 0.05, eaves: 0.3, groundH: 3.2 }),
  // On the carriageway by the Nii Kwatei junction: traffic and the median, nothing built.
  // ref: SV Oct 2024 (5.54847,-0.33596 h46) and (5.54858,-0.33570 h253)
  skip('ob@-12845.2,-6801.8', 'on the carriageway and the median, no building'),
  // A stall shelter: a sloping roof of rusty brown sheet on timber poles beside a scaffold tower, boxes and cabinets under
  // it. ref: SV Oct 2024 (5.54868,-0.33574 h326) and (5.54857,-0.33601 h44)
  shelter('w1475421897', '', 2.9, '#6b5a47', '#7a5a42'),
  // Food kiosks under one flat sheet roof: a blue steel-framed stall and a white glass-fronted kiosk (their food posters
  // left out). ref: SV Oct 2024 (5.54872,-0.33565 h330) and (5.54861,-0.33592 h44)
  kernel('ob@-12820.6,-6763.5', '', 1, '#d6d4cd', '#8c8984', { roof: 'skillion', pitch: 0.04, eaves: 0.5, groundH: 2.8, wallMat: 'metal' }),

  // --- Atta Mills Road and Sampa Valley ---
  // South side, under the big tree: a high lean-to roof of rusty brown sheet with a timber fascia on two posts, tyres
  // stacked and stalls under it. ref: SV Oct 2024 (5.55088,-0.32997 h149) and (5.55099,-0.32971 h221)
  shelter('ob@-12179.3,-6549.8', '', 3.6, '#5c5145', '#6f5644', { module: 4.0, colW: 0.18, fascia: 0.4, fasciaColour: '#6b5240' }),
  // The furniture market on the south side: a long row of rusty sheet roofs on timber posts with a timber fascia, wardrobes
  // and cabinets along the front behind the guard rail (the painted phone numbers left out). Two outlines, one row.
  // ref: SV Oct 2024 (5.55159,-0.32833 h174), (5.55167,-0.32812 h200) and (5.55178,-0.32781 h231)
  shelter('w1442782360', '', 3.2, '#6a5947', '#7f6450', { module: 3.5, fascia: 0.35, fasciaColour: '#7d6853' }),
  shelter('ob@-11982.1,-6465.3', '', 3.2, '#6a5947', '#7f6450', { module: 3.5, fascia: 0.35, fasciaColour: '#7d6853' }),
  // The Sampa Valley taxi rank's shelter: a flat roof on slim navy steel posts with a deep navy fascia carrying the name,
  // benches under it, a pink kiosk at its end. ref: SV Oct 2024 (5.55219,-0.32667 h163) and (5.55228,-0.32638 h227)
  shelter('ob@-11816.3,-6402.4', 'Sampa Valley Taxi Rank', 2.8, '#2d3652', '#8e9193', { module: 3.5, colW: 0.12, fascia: 0.5, fasciaColour: '#2f3a5c' }),
  // The municipal assembly's revenue kiosk: a maroon steel box with a flat roof and a blue and white fascia with its name
  // (the sanitary-ware poster on its front left out). ref: SV Oct 2024 (5.55222,-0.32657 h157) and (5.55228,-0.32638
  // h228)
  kernel('ob@-11808.7,-6398.6', 'G.S.M.A. Revenue Paypoint', 1, '#7b3b36', '#8a8d8f', { roof: 'flat', roofMat: 'sheet', groundH: 2.8, wallMat: 'metal' }),
  // A fenced gravel car park of vans and cars beside the hotel, a shed far back behind it.
  // ref: SV Oct 2024 (5.55264,-0.32594 h332) and (5.55257,-0.32616 h42)
  skip('ob@-11745.1,-6330.2', 'a fenced car park of vans and cars beside the hotel, no building'),
  // A food stall: a rusty corrugated roof on timber posts sloping to the road, counters under it (a van in front of the
  // near view). ref: SV Oct 2024 (5.55292,-0.32471 h342) and (5.55289,-0.32497 h52)
  shelter('ob@-11602.9,-6298.9', '', 2.6, '#6b5a48', '#7b5f48', { module: 2.8, colW: 0.12, fascia: 0.2 }),
  // A bright green steel container with its doors to the road and a grey corrugated-sheet shack beside it, one rusty
  // sheet roof overhanging both on a tiled step. ref: SV Oct 2024 (5.55297,-0.32453 h0) and (5.55291,-0.32478 h57)
  kernel('ob@-11583.7,-6295.3', '', 1, '#4f9a3e', '#7d6452', { roof: 'skillion', pitch: 0.05, eaves: 0.5, groundH: 2.7, wallMat: 'metal' }),

  // --- towards the Weija junction ---
  // A water point (May 2016): a small box of grey rendered blockwork with a barred vent, a black water tank on its flat
  // roof, in front of the lock-up row. Low confidence (nothing newer). ref: SV May 2016 (5.55370,-0.31102 h349) and
  // (5.55368,-0.31122 h62)
  kernel('w1470406046', '', 1, '#cdc8bd', '#9a958c', { roof: 'flat', roofMat: 'concrete', groundH: 2.6, wallMat: 'block' }),
  // South side: stalls under a blue and white tarpaulin and a pink one beside the road (the near view is blocked by a
  // trotro). ref: SV Oct 2024 (5.55356,-0.31141 h189) and (5.55357,-0.31118 h243)
  skip('ob@-10131.5,-6257.4', 'stalls under blue and pink tarpaulins, not a building'),
  // A long row of low shops on a gravel apron: a shed of white and grey corrugated sheet under a gabled roof, a shop
  // behind a steel lattice, an open shop under a red awning, tiles stacked for show, and long low rusty sheet roofs
  // behind. ref: SV Oct 2024 (5.55478,-0.30707 h18) and (5.55471,-0.30727 h50)
  bld('w1476542064', '', { floors: 1, groundH: 3.0, wall: '#9e9a92', finish: 'metal', front: { facing: 161 }, shops: true, shopModule: 4.0, shopsClosed: 0.3, shopsGlazed: 0,
    roof: 'hip', pitch: 0.12, roofColour: '#7f6a58', eaves: 0.6 }),
  // Open ground by the cement sellers: low bare concrete slabs where kiosks stood, a pale grey block wall, trees.
  // ref: SV Oct 2024 (5.55491,-0.30667 h332), (5.55481,-0.30697 h46) and (5.55484,-0.30687 h47)
  skip('ob@-9611.7,-6085.8', 'a bare concrete slab on open ground, no building'),
  skip('ob@-9603.1,-6083.2', 'a bare concrete slab and a low block wall, no building'),

  // --- the Weija junction ---
  // A row of kiosks along the road west of the junction: a red one, glass-fronted food counters, a water seller's stall,
  // under purple sheet canopies and fascias (the signs left out). ref: SV Oct 2024 (5.55595,-0.30380 h305) and
  // (5.55582,-0.30414 h26)
  bld('w1476970017', '', { floors: 1, groundH: 3.2, wall: '#d6cfc0', trim: '#6c4f9e', front: { facing: 175 }, shops: true, shopModule: 3.0,
    shopsClosed: 0.2, shopsGlazed: 0.35, awnings: ['#6c4f9e', '#7b5cab'], awningD: 1.6, parapet: 0.3 }),
  // Lean-to stalls along the front of the two-storey shop block: corrugated roofs, green-painted and rusty, on timber
  // posts over the shopfronts and counters. ref: SV Oct 2024 (5.55607,-0.30350 h322) and (5.55598,-0.30372 h44)
  shelter('w1476970019', '', 2.8, '#6e5e4c', '#6f7a62', { module: 3.0, fascia: 0.25, fasciaColour: '#78836a' }),
  // The east end of that block: two storeys of white render under a flat roof with a parapet, a window and an air
  // conditioner upstairs, a shop below (its painted advert left out), electricity poles in front.
  // ref: SV Oct 2024 (5.55610,-0.30343 h335) and (5.55601,-0.30363 h43)
  bld('w1476970022', '', { floors: 2, groundH: 3.6, floorH: 3.1, wall: '#e5e2db', win: 'dark', winW: 1.0, winH: 1.2, module: 3.4, front: { facing: 188 },
    shops: true, shopsClosed: 0.5, shopsGlazed: 0, parapet: 0.6 }),
  // South side east of the junction: a bus shelter, a yellow sheet roof and deep yellow fascia on blue end walls, a blue
  // and yellow back panel and a bench (its donor's lettering left out). ref: SV Oct 2024 (5.55636,-0.30208 h143) and
  // (5.55644,-0.30186 h228)
  shelter('ob@-9087.9,-5941.3', '', 2.8, '#2f62b0', '#e0c040', { module: 3.0, colW: 0.3, fascia: 0.6, fasciaColour: '#e8c23a' }),
  // A kiosk row on the bank above the road (May 2016): a grey sheet kiosk with a lattice front and a lime-green painted
  // one, low sheet roofs. Low confidence (nothing newer). ref: SV May 2016 (5.55663,-0.30171 h335) and (5.55652,-0.30200
  // h44)
  kernel('ob@-9060.5,-5889.6', '', 1, '#79a84a', '#8e8a84', { roof: 'skillion', pitch: 0.06, eaves: 0.3, groundH: 2.6, wallMat: 'metal' }),
  // South side: a tile seller's row of timber stalls with open fronts, tiles propped up in front under a green fabric
  // awning on a steel frame, a cream one and a brown one, low sheet roofs. ref: SV Oct 2024 (5.55660,-0.30138 h137) and
  // (5.55668,-0.30115 h226)
  bld('ob@-9008.9,-5912.8', '', { floors: 1, groundH: 3.0, wall: '#7c6b58', front: { facing: 344 }, shops: true, shopModule: 3.4, shopsClosed: 0.1, shopsGlazed: 0,
    awnings: ['#3f8a52', '#3f8a52', '#d9c9a0', '#6b5747'], awningD: 1.8, roof: 'skillion', pitch: 0.06, roofColour: '#85786a', eaves: 0.3 }),

  // --- Mallam ---
  // The corner plot at the junction has been cleared: rubble and broken slabs behind the drain wall, stalls only at the
  // island's tip. ref: SV Sept 2024 (5.56621,-0.28859 h323) and Oct 2024 (5.56594,-0.28866 h358)
  skip('ob@-7607.0,-4823.8', 'demolished: rubble on the cleared corner plot (Sept 2024), no building'),
  // A furniture seller's display under a blue and white tarpaulin canopy on poles, wardrobes wrapped in plastic.
  // ref: SV Oct 2024 (5.56881,-0.28667 h125) and (5.56861,-0.28686 h67)
  skip('ob@-7376.9,-4561.2', 'a furniture stall under a tarpaulin canopy, not a building'),
];
