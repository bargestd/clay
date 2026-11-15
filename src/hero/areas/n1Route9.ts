// The N1, George Walker Bush Highway, frontage batch 9 (Tetteh Quarshie to Mallam, Kobina 15 Nov 2026): Kwashieman to
// Awoshie. From the Kwashieman junction (the three-storey block on the corner of the Kwashieman-Ofankor road, the arcaded
// two-storey block and the grey one behind the taxi station, the kiosks and stalls along the westbound edge) south-west
// past the pink eatery and the red block behind it at Odorkor, the timber and sheet kiosks of the westbound pavement, the
// beige galleried three-storey block opposite the Been-To Complex, the bus shelters and kiosks before Awoshie, to the
// Awoshie junction: the pink microfinance block, the unfinished concrete frame, the long blue shop block, the white
// two-storey with its outside stair, and the cream two-storey with the veranda behind the pub. Most north-side footprints
// between the junctions are one-storey kiosks of timber and painted sheet at the road edge.
// Street View look-only, Aug and Sept 2024, except at the Kwashieman taxi station where the close views are Feb 2016 (said
// in each comment). Written from the batch file. Brands, logos, signboards, billboards, painted adverts and the billboard
// frames on roofs are left out; the walls under them are drawn.
// The kiosks along the road edge were matched to their footprints by bearing from two or three panoramas each; where
// several small footprints stand side by side the match is not certain (said in each comment).
import { bld, glass, kernel, skip } from '../kit';
import type { Glass, Hex, HeroSpec, PunchedSkin, Side, Skin, SkinRule } from '../types';

const F = (deg: number, spread?: number): Side => (spread ? { facing: deg, spread } : { facing: deg });
// openings with nothing in them yet (unfinished floors): dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };
// breeze-block screens and solid doors read as panes of their own colour with nothing behind
const PANEL = (tint: Hex): Glass => ({ tint, refl: 0.08, rooms: false, lit: 'never' });
const pw = (wall: Hex, module: number, w: number, h: number, g: Glass, o: Partial<PunchedSkin> = {}): PunchedSkin =>
  ({ kind: 'punched', wall, finish: 'render', module, win: [w, h], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: g, ...o });
// rules put in front of a helper's own (first match wins)
const pre = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
// an open floor of an unfinished building: columns and slab edges in front of a deep dark recess
const openFloor = (c: Hex): Skin => ({ kind: 'frame', frame: c, finish: 'concrete', module: 4.0, colW: 0.45, colD: 0.05, slabH: 0.35, slabD: 0.05,
  recess: 3.0, infill: { kind: 'solid', wall: '#6a655d', finish: 'concrete' } });
// a roof on posts (a bus shelter, a stall shelter): the open skin draws the posts
const posts = (id: string, h: number, roof: Hex, o: { module?: number; colW?: number; post?: Hex; fascia?: number; fasciaColour?: Hex } = {}): HeroSpec => ({
  id, floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module: o.module ?? 3.4, colW: o.colW ?? 0.14, colour: o.post ?? '#6e6a62', fascia: o.fascia ?? 0.25, fasciaColour: o.fasciaColour ?? roof } }],
  roof: { parapet: 0, deck: roof },
});
// a roadside kiosk of timber or painted sheet under a low sheet roof
const kiosk = (id: string, wall: Hex, roof: Hex, h = 2.8, metal = true): HeroSpec =>
  kernel(id, '', 1, wall, roof, { roof: 'gable', pitch: 0.08, groundH: h, eaves: 0.3, wallMat: metal ? 'metal' : 'render' });

const SHUT: Hex[] = ['#8a8780', '#3f5f8c', '#b9b3a7', '#6f4a3a'];
const RUST: Hex = '#8f5f4c';
const SHEET: Hex = '#8d8f8c';

export const specs: HeroSpec[] = [
  // Kwashieman, on the corner of the Kwashieman-Ofankor road and the taxi station: three storeys of cream-yellow render
  // (white in 2016), shops on the ground floor on both fronts, a band of wide clear windows in white frames on the first
  // floor, the second floor of cream breeze-block screens with a railed balcony (blue rails in 2016), a low red sheet
  // roof (the satellite; its edge shows behind the sign band from the highway). The tenants' boards, the sign band across
  // the second floor and the two empty billboard frames on the roof are left out. Its front block towards the road is a
  // separate footprint (ob@-5379.6,-1931.3) not in this batch; drawn alone this one stands back about 5 m.
  // ref: SV Sept 2024 (5.59263,-0.26841 h230), Feb 2016 (5.59249,-0.26840 h259), Aug 2024 (5.59190,-0.26831 h333)
  pre(bld('ob@-5384.2,-1937.5', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#dccb9a', trim: '#cdbb8c', win: 'clear', frame: '#efeee9', winW: 2.2,
    winH: 1.6, sill: 0.6, module: 2.6, front: F(82, 60), shops: F(82, 60), shutters: ['#8a8780', '#b9b3a7'], shopsGlazed: 0.4,
    balcony: { floors: [2, 2], every: 2, depth: 1.0, rail: 'bars', colour: '#3b5f9c', slab: '#cdbb8c' },
    roof: 'hip', roofColour: '#a64a3b', pitch: 0.2, eaves: 0.5 }), [
    { sides: F(82, 60), floors: [2, 2], skin: pw('#dccb9a', 2.6, 1.8, 1.3, PANEL('#e6d9ab'), { frame: '#d4c595', sill: 0.7 }) },
  ]),
  // At the road edge of the taxi station: a low kiosk with a blue-grey corrugated hipped roof among the stalls.
  // ref: SV Aug 2024 (5.59190,-0.26831 h292), (5.59165,-0.26851 h330)
  kernel('ob@-5384.6,-1997.5', '', 1, '#7d6a58', '#7f8a94', { roof: 'hip', pitch: 0.15, groundH: 2.9, eaves: 0.4 }),
  // Stalls under two red umbrellas and a sign board on posts with flags at the road edge; no building stands here.
  // ref: SV Aug 2024 (5.59165,-0.26851 h330), (5.59162,-0.26839 h306)
  skip('ob@-5385.2,-2016.6', 'stalls under umbrellas and a sign board on posts, not a building'),
  // Behind the umbrellas: a kiosk of weathered timber under a grey sheet roof. Which of the small footprints here is
  // which is not certain. Low confidence.
  // ref: SV Aug 2024 (5.59165,-0.26851 h330), (5.59190,-0.26831 h310)
  kiosk('ob@-5388.3,-2002.9', '#6f6455', SHEET, 2.7, false),
  // Facing the taxi station: two storeys of dusty pink-beige render, the long south-east front an arcade of square
  // columns over shops with a first-floor gallery behind brown steel railings, an outside stair at the north-east end
  // under the copy shop's board (left out), a flat roof behind a plain parapet. Seen close only in Feb 2016; in Sept 2024
  // it shows the same over the kiosks.
  // ref: SV Feb 2016 (5.59249,-0.26840 h238), (5.59211,-0.26829 h300), Sept 2024 (5.59263,-0.26841 h230)
  bld('ob@-5393.0,-1957.6', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#c4a896', trim: '#b3a68f', win: 'dark', frame: '#5a4636', winW: 1.2,
    winH: 2.0, sill: 0.2, module: 3.4, front: F(81, 50), shops: F(126, 30), shutters: ['#6f4a3a', '#8a8780'], shopsClosed: 0.4,
    balcony: { sides: F(126, 30), floors: [1, 1], depth: 2.0, rail: 'bars', colour: '#5a3d2c', slab: '#b3a68f' },
    extra: {
      ground: { arcade: [{ sides: F(126, 30), floors: 2, module: 3.4, depth: 2.0, colW: 0.4, colour: '#c9ab9b' }] },
      roof: { parapet: 0.8, coping: '#b3a68f' },
    } }),
  // South side at Odorkor, behind the pink eatery: two storeys, the ground floor painted maroon-red behind a phone shop's
  // sign band (left out), dark openings, a low tan sheet hipped roof (the satellite). Mostly hidden by the eatery and the
  // white three-storey; the 12.5 m of the data is not seen. Low confidence.
  // ref: SV Aug 2024 (5.59064,-0.26913 h135), (5.59093,-0.26889 h160)
  bld('ob@-5398.0,-2169.7', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#a8463c', win: 'dark', winW: 1.4, winH: 1.3, module: 3.4, front: F(340, 60),
    shops: F(340, 60), shutters: ['#8a8780', '#6f4a3a'], shopsClosed: 0.5, roof: 'hip', roofColour: '#a49680', pitch: 0.2, eaves: 0.6 }),
  // Behind the white two-storey fashion shop on the Kwashieman road (that one is ob@-5387.4,-1901.1, not in this batch):
  // a long grey sheet roof (the satellite); its walls are not seen from any road. Low confidence.
  // ref: SV Sept 2024 (5.59289,-0.26854 h240)
  kernel('ob@-5399.7,-1900.5', '', 2, '#d8d0c0', '#6f7275', { roof: 'hip', pitch: 0.2, groundH: 3.2, floorH: 3.0 }),
  // Odorkor, south side: an eatery of two storeys. The front painted magenta-pink upstairs with two big windows in white
  // frames, a dark blue fabric awning along the front, the ground floor an open dining front painted navy behind a black
  // steel fence, the west side orange-red, a flat roof with bare block column stubs standing up from it. The eatery's
  // name and the phone brand's boards are left out.
  // ref: SV Aug 2024 (5.59093,-0.26889 h160), (5.59064,-0.26913 h135)
  {
    id: 'ob@-5403.1,-2153.3', name: '', floors: 2, groundH: 3.8, floorH: 3.4,
    skin: [
      { sides: F(328, 50), floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#2b3550', glass: glass('dark', { lit: 'always' }) } },
      { sides: F(238, 40), skin: { kind: 'solid', wall: '#c4472f', finish: 'render' } },
      { sides: F(328, 50), skin: pw('#c45e78', 4.2, 3.0, 1.8, glass('dark'), { frame: '#f0eeea', sill: 0.7 }) },
      { floors: [0, 0], skin: pw('#2d3a66', 4.5, 1.0, 1.2, glass('dark')) },
      { skin: pw('#c45e78', 4.5, 1.0, 1.2, glass('dark')) },
    ],
    ground: { canopies: [{ sides: F(328, 50), depth: 1.2, h: 3.5, colour: '#2d3f7a', slope: 0.4, finish: 'fabric' }] },
    roof: { parapet: 0.6, coping: '#c45e78', plant: [
      { w: 0.5, d: 0.5, h: 1.4, at: [-4.8, -4.3], colour: '#9a8f80' }, { w: 0.5, d: 0.5, h: 1.4, at: [4.8, -4.3], colour: '#9a8f80' },
      { w: 0.5, d: 0.5, h: 1.4, at: [-4.8, 4.3], colour: '#9a8f80' }, { w: 0.5, d: 0.5, h: 1.4, at: [4.8, 4.3], colour: '#9a8f80' },
    ] },
  },
  // West of the taxi station, behind the arcaded block: two storeys with white-framed windows over shops. Feb 2016 shows
  // it painted crimson with a red parapet band; Sept 2024 shows its upper floor over the kiosks pale grey, as drawn. The
  // satellite shows a light grey-blue hipped sheet roof. Low confidence.
  // ref: SV Sept 2024 (5.59263,-0.26841 h230), Feb 2016 (5.59249,-0.26840 h238), (5.59211,-0.26829 h300), Aug 2024 (5.59190,-0.26831 h292)
  bld('ob@-5409.2,-1980.9', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#c8cdca', win: 'dark', frame: '#efeee9', winW: 1.4, winH: 1.4, module: 3.0,
    front: F(74, 55), shops: F(119, 40), shutters: SHUT, roof: 'hip', roofColour: '#9aa3ab', pitch: 0.2, eaves: 0.3 }),
  // North side, westbound pavement: a row of kiosks, a brown timber one under a grey sheet roof, a red-painted one with
  // its front open, a grey roller-shuttered one.
  // ref: SV Aug 2024 (5.59118,-0.26890 h320)
  kiosk('ob@-5423.0,-2069.5', '#6e5242', '#a3a49a', 2.9, false),
  // The next kiosks along: weathered grey timber with clothes hung on the fronts, rusty sheet roofs.
  // ref: SV Aug 2024 (5.59118,-0.26890 h320)
  kiosk('ob@-5428.1,-2076.9', '#8b785b', '#9a6a5e', 2.8, false),
  // Kiosks of green-painted sheet and timber with clothes on their fronts, flat grey sheet roofs.
  // ref: SV Aug 2024 (5.59079,-0.26918 h320)
  kiosk('ob@-5451.8,-2106.7', '#5f8f63', '#8f908a', 3.0),
  // An ochre-painted timber kiosk with a board on its roof (left out), a white kiosk beside it.
  // ref: SV Aug 2024 (5.59079,-0.26918 h262), (5.59037,-0.26948 h15)
  kiosk('ob@-5466.9,-2129.2', '#b58a52', SHEET, 2.8, false),
  // A grey container kiosk and a green-painted one beside stacked boxes and a white umbrella. Low confidence on the
  // match.
  // ref: SV Aug 2024 (5.59037,-0.26948 h15), (5.59079,-0.26918 h262)
  kiosk('ob@-5473.1,-2138.2', '#4a7f5a', '#7f8a8a', 2.7),
  // A blue mobile money kiosk and a light grey container under a purple-edged roof. Low confidence on the match.
  // ref: SV Aug 2024 (5.59037,-0.26948 h15)
  kiosk('ob@-5476.7,-2142.0', '#3f62a3', '#8c8f90', 2.7),
  // South side, 40 m back behind a row of tyre-shop shacks: two storeys of weathered salmon-pink render with dark
  // windows, a flat roof with old sheets and timber piled on it, no proper roof yet. Medium confidence.
  // ref: SV Aug 2024 (5.58978,-0.26975 h136), (5.58978,-0.26975 h135)
  bld('ob@-5476.8,-2270.6', '', { floors: 2, groundH: 3.4, floorH: 3.1, wall: '#c99886', win: 'dark', frame: '#6b5a4c', winW: 1.2, winH: 1.2, module: 3.2,
    front: F(340, 60), parapet: 0.4 }),
  // North side at the road edge: a kiosk of green-painted sheet under a rusty red corrugated roof, its front open under a
  // dark tarpaulin (a word on its fascia left out).
  // ref: SV Aug 2024 (5.59037,-0.26948 h0)
  kernel('ob@-5490.4,-2163.1', '', 1, '#46a052', '#9b6658', { roof: 'gable', pitch: 0.15, groundH: 2.8, eaves: 0.4, wallMat: 'metal' }),
  // South side, across from the Been-To Complex: three storeys of beige render, galleries along the front on the first
  // and second floors behind square columns and grey steel railings (banners hung on them left out), windows and doors in
  // brown frames behind burglar bars, shops recessed behind the columns on the ground floor, a flat roof with a thin
  // projecting edge, air conditioners on the plain south-west end.
  // ref: SV Aug 2024 (5.58697,-0.27173 h128), (5.58697,-0.27173 h125)
  {
    id: 'ob@-5702.7,-2564.1', name: '', floors: 3, groundH: 3.8, floorH: 3.3,
    skin: [
      { sides: F(337, 50), floors: [0, 0], skin: { kind: 'frame', frame: '#d6bf96', finish: 'render', module: 4.2, colW: 0.5, colD: 0.1, slabH: 0.4, slabD: 0.15,
        recess: 1.8, infill: pw('#cdb48c', 4.2, 3.0, 2.6, PANEL('#3a3430'), { sill: 0.1, frame: '#6a4a35' }) } },
      { sides: F(337, 50), skin: { kind: 'frame', frame: '#d6bf96', finish: 'render', module: 4.2, colW: 0.5, colD: 0.1, slabH: 0.4, slabD: 0.15,
        recess: 1.8, infill: pw('#cdb48c', 4.2, 1.6, 1.4, glass('dark'), { frame: '#6a4a35', bars: '#4a4a4a', sill: 0.8 }) } },
      { skin: pw('#d4bf98', 3.6, 1.0, 1.2, glass('dark'), { frame: '#6a4a35' }) },
    ],
    balconies: [{ sides: F(337, 50), floors: [1, 2], every: 1, w: 1, depth: 0.3, slab: '#c9a874', rail: 'bars', railColour: '#3c3f42' }],
    roof: { parapet: 0.4, coping: '#c9a874', canopy: { overhang: 0.4, t: 0.3, colour: '#c9a874' } },
  },
  // Open ground by the road with bundles of steel rods lying against a yellow compound wall; the satellite shows sand
  // here, no building.
  // ref: SV Aug 2024 (5.58701,-0.27192 h313)
  skip('ob@-5764.8,-2529.9', 'open yard by the road with steel rods stacked, no building'),
  // At the road edge in front of the kiosk cluster: a shed with a back wall of grey corrugated sheet on timber posts, open
  // at the front, under a flat grey sheet roof; a small white block kiosk beside it.
  // ref: SV Aug 2024 (5.58649,-0.27231 h320)
  kernel('ob@-5811.0,-2587.4', '', 1, '#8d9194', '#9a9c9b', { roof: 'gable', pitch: 0.06, groundH: 2.8, eaves: 0.4, wallMat: 'metal' }),
  // Behind the bus shelters: a blue-painted sheet kiosk under a rusty roof. Low confidence on the match.
  // ref: SV Aug 2024 (5.58600,-0.27269 h320)
  kiosk('ob@-5845.6,-2629.8', '#3f5f8f', '#8a5a48', 2.7),
  // A bus shelter on blue steel posts, the advert panels over and behind it left out.
  // ref: SV Aug 2024 (5.58600,-0.27269 h320)
  posts('ob@-5849.2,-2638.9', 2.8, '#7f8488', { module: 2.8, colW: 0.12, post: '#2f4f9a', fascia: 0.35, fasciaColour: '#2f4f9a' }),
  // The second bus shelter, the same.
  // ref: SV Aug 2024 (5.58600,-0.27269 h320), (5.58581,-0.27285 h315)
  posts('ob@-5855.5,-2647.6', 2.8, '#7f8488', { module: 2.8, colW: 0.12, post: '#2f4f9a', fascia: 0.35, fasciaColour: '#2f4f9a' }),
  // Behind the second shelter: a kiosk of rust-red painted sheet with a white board on its roof (left out).
  // ref: SV Aug 2024 (5.58581,-0.27285 h315)
  kiosk('ob@-5862.9,-2650.2', '#8a3f33', '#8f8a84', 2.8),
  // Maroon sheet kiosks with doors under rusty roofs.
  // ref: SV Aug 2024 (5.58581,-0.27285 h315)
  kiosk('ob@-5867.3,-2656.8', '#7a3b30', RUST, 2.8),
  // A blue-painted kiosk with a green roof edge and a white kiosk beside it.
  // ref: SV Aug 2024 (5.58581,-0.27285 h315)
  kiosk('ob@-5871.5,-2662.9', '#3d64a6', '#7d8c84', 2.7),
  // A dark timber shed among stacked tyres, under a grey sheet roof with a blue tarpaulin.
  // ref: SV Aug 2024 (5.58581,-0.27285 h315), (5.58564,-0.27298 h295)
  kiosk('ob@-5877.8,-2670.8', '#5a4636', '#6f6a64', 2.6, false),
  // A dark grey sheet kiosk with a glazed front, a white board on top (left out).
  // ref: SV Aug 2024 (5.58564,-0.27298 h295)
  kiosk('ob@-5883.5,-2681.9', '#4a4e52', '#8a8d8e', 2.8),
  // A stall under a brown tarpaulin on timber posts.
  // ref: SV Aug 2024 (5.58564,-0.27298 h295), (5.58581,-0.27285 h315)
  posts('ob@-5884.5,-2674.4', 2.6, '#6e4f3a', { module: 2.2, colW: 0.12, post: '#6b5844', fascia: 0.2 }),
  // Awoshie junction, by the lorry park: market stalls under a green tent and a timber stall roof, under a steel canopy of
  // solar panels; no building.
  // ref: SV Aug 2024 (5.58439,-0.27371 h119)
  skip('ob@-5943.0,-2842.8', 'market stalls under a tent and a stall roof, not a building'),
  // South of the junction: two storeys (not the bungalow of the data), the upper floor salmon-pink render with windows in
  // white frames, the ground floor painted navy blue with glazed shopfronts (a microfinance office and a shop; their
  // boards left out), a flat roof with a thin cornice.
  // ref: SV Aug 2024 (5.58396,-0.27394 h170)
  bld('ob@-5958.7,-2897.0', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#d6a793', base: '#2b3c78', win: 'dark', frame: '#ece9e2', winW: 1.6, winH: 1.3,
    module: 3.2, front: F(350, 60), shops: F(350, 60), shutters: ['#3a4f8a', '#8a8780'], shopsGlazed: 0.4, parapet: 0.5 }),
  // An unfinished concrete frame of three storeys: the ground floor open between columns with some blockwork, the first
  // floor bare block with a band of blue glass in the middle of the front, the top floor open beams and columns.
  // ref: SV Aug 2024 (5.58396,-0.27394 h170)
  {
    id: 'ob@-5968.9,-2905.4', name: '', floors: 3, groundH: 3.6, floorH: 3.3,
    skin: [
      { floors: [2, 2], skin: openFloor('#a29884') },
      { sides: F(38, 60), floors: [1, 1], skin: { kind: 'frame', frame: '#a29884', finish: 'concrete', module: 4.0, colW: 0.45, colD: 0.1, slabH: 0.35, slabD: 0.1,
        recess: 0.3, infill: { kind: 'curtain', module: 1.6, mullion: '#3d4248', glass: glass('blue', { tint: '#3a5878', rooms: false }) } } },
      { floors: [1, 1], skin: pw('#8f8676', 4.0, 1.2, 1.2, HOLE, { finish: 'concrete' }) },
      { skin: openFloor('#a29884') },
    ],
    roof: { parapet: 0, deck: '#8d887f' },
  },
  // South-west of the junction, 35 m back across a forecourt: a long two-storey shop block painted blue, white-framed
  // windows and air conditioners upstairs, shops with timber doors and shutters below under a thin pale canopy, a flat
  // roof. The house names on it are left out.
  // ref: SV Aug 2024 (5.58354,-0.27459 h115)
  bld('ob@-6005.5,-2944.8', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#4a76b4', trim: '#e6e6e2', win: 'clear', frame: '#f0f0ee', winW: 1.4, winH: 1.2,
    module: 3.6, front: F(314, 50), shops: F(314, 50), shutters: ['#6f4a3a', '#8a8780', '#3f5f8c'], shopsClosed: 0.4, canopy: { depth: 1.0, colour: '#d8d8d4' },
    parapet: 0.5 }),
  // North side by the Awoshie junction, behind heaps of gravel: two storeys of white render (not the bungalow of the data),
  // small high windows, a concrete stair with black steel railings up the front to a first-floor landing, a rusty sheet
  // lean-to on the east, a flat roof. The stair is drawn as a small railed balcony.
  // ref: SV Aug 2024 (5.58465,-0.27388 h303), (5.58465,-0.27388 h298)
  bld('ob@-6006.6,-2783.5', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#e6e5e1', win: 'dark', winW: 1.0, winH: 0.8, sill: 1.4, module: 3.6,
    front: F(145, 60), parapet: 0.8,
    extra: { balconies: [{ sides: F(145, 60), floors: [1, 1], every: 3, w: 1, depth: 1.6, slab: '#dcdbd6', rail: 'bars', railColour: '#2b2b2b' }] } }),
  // The fuel station's canopy beside it.
  // ref: SV Aug 2024 (5.58465,-0.27388 h298)
  skip('ob@-6016.6,-2797.1', 'fuel station canopy, drawn by the stations'),
  // South side, behind the gabled roadside shop and trees: a one-storey house with a dark brown sheet roof (the
  // satellite); not seen from the road. Low confidence.
  // ref: SV Aug 2024 (5.58324,-0.27482 h125) (hidden behind the roadside shop)
  kernel('ob@-6035.0,-2989.2', '', 1, '#d6cdb9', '#5f4a3e', { roof: 'hip', pitch: 0.2, groundH: 3.2, eaves: 0.5 }),
  // Beside it, the same, under a rusty brown sheet roof. Low confidence.
  // ref: SV Aug 2024 (5.58324,-0.27482 h125) (hidden behind the roadside shop)
  kernel('ob@-6041.2,-2981.1', '', 1, '#d6cdb9', '#8a5a44', { roof: 'hip', pitch: 0.2, groundH: 3.4, eaves: 0.5 }),
  // North side behind the roadside pub: a two-storey house of cream render, a first-floor veranda across the front between
  // orange-red columns with a white railing, an olive-green sheet hipped roof with deep eaves. This footprint is its front
  // part; the main body behind is the next.
  // ref: SV Aug 2024 (5.58332,-0.27490 h297), (5.58332,-0.27490 h305)
  bld('ob@-6111.1,-2935.5', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#d2c8b5', trim: '#cfc5b1', win: 'dark', winW: 1.4, winH: 1.4, module: 3.2,
    front: F(140, 60), balcony: { floors: [1, 1], depth: 1.8, rail: 'bars', colour: '#e8e6e0', slab: '#cfc5b1' },
    roof: 'hip', roofColour: '#9c8f60', pitch: 0.25, eaves: 1.4,
    extra: { ground: { arcade: [{ sides: F(140, 60), floors: 2, module: 3.2, depth: 1.8, colW: 0.35, colour: '#b85a44' }] } } }),
  // The main body of the same house: cream render under the olive-green hipped roof.
  // ref: SV Aug 2024 (5.58332,-0.27490 h297), (5.58332,-0.27490 h305)
  kernel('ob@-6119.0,-2928.8', '', 2, '#d2c8b5', '#9c8f60', { roof: 'hip', pitch: 0.25, groundH: 3.4, floorH: 3.2, eaves: 0.9 }),
];
