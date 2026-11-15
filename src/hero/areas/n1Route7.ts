// The N1, George Walker Bush Highway, frontage batch 7 (Tetteh Quarshie to Mallam, Kobina 15 Nov 2026): from the
// west end of Abeka Lapaz through Abrantie Spot and Kwashieman junction (the footbridge) to the Darkuman Road
// junction. Highlights: the brown-roofed glass-fronted block at Abrantie Spot, the mauve Onua DJ House with its
// tower, the blue galleried Mickies plaza, Good Hope Medical Centre and Ocean House at the Kwashieman footbridge, the
// Fidelity Bank building in brown stone tile, the long slate-blue three-storey shop block, the galleried mosque block
// with its two minarets, Motorway Mothercare (half white, half green), the pale green Hotel De Kofce, Naukan Plaza,
// the white and royal-blue Atala Limited block and an unfinished concrete frame behind the kiosks. Between them: market
// sheds behind stalls, roadside kiosks and furniture and cement sellers on the forecourts.
// Street View look-only, Aug 2024 (the eastbound carriageway; the westbound one west of Kwashieman is Mar or May 2016,
// used only to compare). Written from the batch file. Brands, logos, signboards, billboards and painted adverts are
// left out and the walls under them drawn; the GOIL station's orange fascia is kept as the building's paint, and so are
// the Atala block's royal-blue bands. Names are those painted on the buildings (Onua DJ House, Good Hope Medical
// Centre, Ocean House, Motorway Mothercare, Naukan Plaza, Atala Limited), the bank's on its fascia, or OSM's.
import { bld, frame, glass, kernel, skip } from '../kit';
import type { Glass, Hex, HeroSpec, Part, PunchedSkin, ShopsSkin, Side, SkinRule } from '../types';

const F = (deg: number, spread?: number): Side => (spread ? { facing: deg, spread } : { facing: deg });
// openings with nothing in them (unfinished floors, deep loggias): dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };
// breeze-block screens and lattice panels read as panes of their own colour with nothing behind
const PANEL = (tint: Hex): Glass => ({ tint, refl: 0.08, rooms: false, lit: 'never' });
const pw = (wall: Hex, module: number, w: number, h: number, g: Glass, o: Partial<PunchedSkin> = {}): PunchedSkin =>
  ({ kind: 'punched', wall, finish: 'render', module, win: [w, h], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: g, ...o });
const shopsRow = (pier: Hex, shutters: Hex[], o: Partial<ShopsSkin> = {}): ShopsSkin =>
  ({ kind: 'shops', module: 3.4, pier, shutters, openH: 3.0, ...o });
// rules put in front of a helper's own (first match wins)
const pre = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
// a roof on posts (a market shed or stall shelter): the open skin draws the posts
const posts = (id: string, h: number, roof: Hex, o: { module?: number; colW?: number; post?: Hex; fascia?: number; fasciaColour?: Hex } = {}): HeroSpec => ({
  id, floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module: o.module ?? 3.4, colW: o.colW ?? 0.14, colour: o.post ?? '#6e6a62', fascia: o.fascia ?? 0.25, fasciaColour: o.fasciaColour ?? roof } }],
  roof: { parapet: 0, deck: roof },
});

const SHUT: Hex[] = ['#8a8780', '#3f5f8c', '#b9b3a7', '#6f4a3a'];
// a minaret on the north-facing front of the mosque block (`at` along it, 0 east, 1 west): a beige shaft one tall
// storey above the eaves with small openings and a white band, a steep pointed cap
const minaret = (at: number): Part => ({
  anchor: { side: F(353), at, w: 2.8, d: 2.8 }, floors: [3, 3], floorH: 4.2,
  skin: [{ skin: pw('#bbae9f', 1.4, 0.6, 1.2, HOLE, { sill: 2.4, frame: '#efece6', ledge: { d: 0.25, h: 0.3, colour: '#efece6' } }) }],
  roof: { hip: { pitch: 1.5, overhang: 0.25, colour: '#bbae9f', finish: 'metal' } },
});

export const specs: HeroSpec[] = [
  // South side at Lapaz, 36 m back: hidden from the highway behind the salmon two-storey shop block with the flags
  // (ob@-3500.1,-554.4, not in this batch); nothing of it shows over that block's parapet. The satellite shows a long
  // light grey sheet roof on the west and a maroon one in the middle. Drawn plainly at the height data's two storeys.
  // Low confidence.
  // ref: SV Aug 2024 (5.60547,-0.25154 h191), (5.60533,-0.25186 h159)
  kernel('ob@-3502.5,-579.3', '', 2, '#d9cfc2', '#b5aaa2', { roof: 'hip', pitch: 0.15, groundH: 3.4, floorH: 3.1, eaves: 0.5 }),
  // North side behind the green-roofed lock-up row at the road edge (that row has no footprint): a finished two-storey
  // house (the data's "unfinished" is wrong) of cream-beige render, brown-framed windows, a pier clad in brown stone
  // left of centre, an arched porch on the east with a black iron balcony rail upstairs, a dark slate-grey sheet roof of
  // several hips.
  // ref: SV Aug 2024 (5.60567,-0.25141 h322), (5.60567,-0.25141 h317)
  bld('ob@-3504.3,-451.2', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#cfc19a', win: 'dark', frame: '#6b4a35', winW: 1.4, winH: 1.5, module: 3.4,
    front: F(189), balcony: { floors: [1, 1], every: 4, w: 2, depth: 1.4, rail: 'bars', colour: '#2b2b2b', slab: '#c7b98f' },
    roof: 'hip', roofColour: '#4f5559', pitch: 0.3, eaves: 0.6,
    extra: { blades: [{ side: F(189), at: 0.75, floors: [0, 1], w: 1.1, d: 0.2, colour: '#8d7552' }] } }),
  // At the road edge (the data's 3.8 m bungalow is wrong): three storeys of pink render, a furniture shop open under
  // the first-floor slab, a gallery with cream balusters along the first floor, white-framed windows on the second, a
  // low grey hipped sheet roof.
  // ref: SV Aug 2024 (5.60557,-0.25162 h305), (5.60553,-0.25169 h20)
  bld('ob@-3517.7,-469.4', '', { floors: 3, groundH: 3.8, floorH: 3.1, wall: '#d9ab9b', win: 'dark', frame: '#efede8', winW: 1.3, winH: 1.4, module: 3.2,
    front: F(159), shops: true, shutters: SHUT, shopsClosed: 0.2, shopsGlazed: 0.1,
    balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#e6e0d2', slab: '#e3ddd0' }, roof: 'hip', roofColour: '#868a84', pitch: 0.2, eaves: 0.6 }),
  // South side at Abrantie Spot, behind the taxi rank: two storeys under a long brown hipped sheet roof. The upper floor
  // of the front is floor-to-ceiling dark glass between white mullions with a red band along its top (its west end is a
  // white wall with one window in the real building; drawn as glass, see the report); the ground floor is a row of
  // shops behind black steel grille doors between piers clad in sandstone tile, under a cream band and a thin steel
  // canopy on posts. Grey render on the sides.
  // ref: SV Aug 2024 (5.60522,-0.25212 h152), (5.60522,-0.25212 h150), (5.60533,-0.25186 h159)
  {
    id: 'ob@-3536.1,-569.1', floors: 2, groundH: 4.2, floorH: 3.6,
    skin: [
      { sides: F(7), floors: [0, 0], skin: shopsRow('#b39b7c', ['#1e1e1e', '#2a2a2a'], { finish: 'tile', module: 4.0, openH: 3.3, closed: 0.8, glazed: 0 }) },
      { sides: F(7), floors: [1, 1], skin: { kind: 'curtain', module: 2.4, mullion: '#e8e6e2', mullionW: 0.12, glass: glass('dark') } },
      { skin: pw('#b7ad9d', 4.5, 1.1, 1.2, glass('dark')) },
    ],
    ground: { canopies: [
      { sides: F(7), depth: 2.0, h: 3.7, t: 0.15, colour: '#6b6e70', posts: true },
      { sides: F(7), depth: 0.12, h: 4.2, t: 0.35, colour: '#dcd3c8' },
      { sides: F(7), depth: 0.15, h: 7.2, t: 0.5, colour: '#b8372f' },
    ] },
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#8a6f63', wall: '#b7ad9d', pitch: 0.3, overhang: 0.7, roofOnly: true },
  },
  // North side east of Onua DJ House: Palm Plaza (the POI; "...Plaza" on its gate sign), a one-storey compound of cream
  // walls under a rust-red sheet roof behind green steel gates. Its west part runs behind the DJ House and is not seen;
  // the satellite shows brown and rust sheet roofs there. Low confidence for the back.
  // ref: SV Aug 2024 (5.60538,-0.25203 h35), (5.60541,-0.25196 h10)
  kernel('ob@-3544.3,-466.9', 'Palm Plaza', 1, '#cfc3a5', '#9a5a48', { roof: 'hip', pitch: 0.2, groundH: 3.6, eaves: 0.5 }),
  // Onua DJ House (its name painted on the second floor; the data's 6.1 m is wrong): three storeys of dusty mauve
  // render with a west wing stepping forward. Shops behind grey steel doors under green awnings; a long first-floor
  // gallery with steel rails (blue tarpaulins hung on it) in front of grey breeze-block lattice panels; cream-framed
  // windows on the second floor; a fourth-storey room over the set-back east part under a projecting roof slab (a rust
  // sheet roof over the stair beside it is left out).
  // ref: SV Aug 2024 (5.60538,-0.25203 h355), (5.60532,-0.25216 h346)
  {
    id: 'ob@-3557.5,-487.1', name: 'Onua DJ House', floors: 3, groundH: 4.0, floorH: 3.2,
    skin: [
      { sides: F(191), floors: [0, 0], skin: shopsRow('#a8958f', ['#8f9194', '#7d8083', '#5e6266'], { closed: 0.6, glazed: 0.1 }) },
      { sides: F(191), floors: [1, 1], skin: pw('#a8958f', 3.4, 2.4, 1.7, PANEL('#7a7a78'), { sill: 0.5, frame: '#6f6f6d' }) },
      { sides: F(191), skin: pw('#a8958f', 3.0, 1.3, 1.4, glass('dark'), { frame: '#ece6d8' }) },
      { skin: pw('#a8958f', 4.5, 1.0, 1.2, glass('dark'), { frame: '#ece6d8' }) },
    ],
    balconies: [{ sides: F(191), floors: [1, 1], every: 1, w: 1, depth: 1.4, slab: '#9a8a84', rail: 'bars', railColour: '#5d6064' }],
    ground: { canopies: [{ sides: F(191), depth: 1.2, h: 3.1, colour: '#3f7a4a', colours: ['#3f7a4a', '#35693f'], slope: 0.4, finish: 'sheet' }] },
    parts: [{ anchor: { side: F(101), at: 0.3, w: 5.5, d: 5.3 }, floors: [3, 3],
      skin: [{ skin: pw('#a8958f', 3.0, 1.2, 1.4, glass('dark'), { frame: '#ece6d8' }) }],
      roof: { parapet: 0.3, coping: '#a8958f', canopy: { overhang: 0.5, t: 0.25, colour: '#b9aaa4' } } }],
    roof: { parapet: 0.8, coping: '#9a8a84' },
  },
  // South side behind the market stalls west of Abrantie Spot: low sheds under rust-brown corrugated roofs, seen only
  // over the blue stall tents. Low confidence.
  // ref: SV Aug 2024 (5.60522,-0.25212 h205), (5.60514,-0.25231 h178)
  kernel('ob@-3564.1,-571.4', '', 1, '#b5ab9c', '#9a7255', { roof: 'gable', pitch: 0.15, groundH: 3.2, eaves: 0.4 }),
  // ref: SV Aug 2024 (5.60522,-0.25212 h205), (5.60514,-0.25231 h172)
  kernel('ob@-3565.0,-580.2', '', 1, '#b5ab9c', '#9a7255', { roof: 'hip', pitch: 0.15, groundH: 3.2, eaves: 0.4 }),
  // The long market shed in front of them: a faded green corrugated roof on posts over stalls, blue tents in front.
  // ref: SV Aug 2024 (5.60514,-0.25231 h178), (5.60522,-0.25212 h205)
  posts('ob@-3573.0,-567.9', 3.3, '#7d9a80', { module: 3.0, post: '#5e5a54', fascia: 0.35, fasciaColour: '#5f8a6a' }),
  // North side west of the DJ House, set back behind a forecourt of furniture sellers (OSM names it after the barber
  // inside): an L-shaped three-storey block in periwinkle blue with a chamfered corner, lavender piers and pillars, a
  // first-floor gallery with white-grey balusters along both wings, second-floor windows between blue piers, shops below
  // (the rooftop sign left out).
  // ref: SV Aug 2024 (5.60532,-0.25216 h325), (5.60532,-0.25216 h346)
  bld('w1459874248', 'Mickies Barbering Salon', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#7f9bb8', trim: '#9a86b8', base: '#9a86b8', pilasters: true,
    win: 'dark', frame: '#e8e8e6', winW: 1.6, winH: 1.5, module: 3.4, front: F(170, 70), shops: true, shutters: SHUT, shopsGlazed: 0.3,
    balcony: { floors: [1, 1], depth: 1.5, rail: 'bars', colour: '#d8d8d6', slab: '#7a95b0' }, parapet: 1.0 }),
  // North side at Kwashieman junction, behind a red stall canopy and a billboard: a narrow two-storey of muted mauve
  // render with a first-floor balcony behind white bar rails, brown-framed windows, a screen of terracotta perforated
  // blocks at the stair, a low faded-green sheet roof. Its ground floor is hidden by the stalls; the wall colour is read
  // in shade (medium confidence).
  // ref: SV Aug 2024 (5.60514,-0.25254 h345), (5.60514,-0.25254 h341)
  bld('ob@-3617.5,-494.2', '', { floors: 2, groundH: 3.6, floorH: 3.1, wall: '#8c7489', win: 'dark', frame: '#6b4a35', winW: 1.4, winH: 1.4, module: 3.0,
    front: F(163, 70), shops: true, shutters: SHUT, balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#ecebe6', slab: '#9c8c8c' },
    roof: 'hip', roofColour: '#7a8370', pitch: 0.12, eaves: 0.7 }),
  // South side at the Kwashieman footbridge: Good Hope Medical Centre (its name on the maroon roof fascia), two storeys of
  // pale buff-yellow render with its narrow end to the highway: three deep arched openings in the middle of the upper
  // floor over a slab with a solid balustrade (drawn as square openings), dark windows in white frames, a maroon hipped
  // sheet roof. Its ground floor is hidden by the grey shed in front; an orange awning on the west side.
  // ref: SV Aug 2024 (5.60484,-0.25304 h153), (5.60484,-0.25304 h160)
  pre(bld('ob@-3637.8,-624.4', 'Good Hope Medical Centre', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#e8cc96', win: 'dark', frame: '#f2f0ea', winW: 1.5, winH: 1.5,
    module: 3.2, front: F(326, 60), shops: true, shutters: SHUT, awnings: ['#e0912f'], roof: 'hip', roofColour: '#8c3f3a', pitch: 0.25, eaves: 0.7,
    extra: { balconies: [{ sides: F(11), floors: [1, 1], every: 1, w: 1, depth: 0.8, slab: '#e3c890', rail: 'solid', railColour: '#e8cc96' }] } }), [
    { sides: F(11), floors: [1, 1], skin: pw('#e8cc96', 4.2, 2.6, 2.2, HOLE, { sill: 0.5, frame: '#e8cc96' }) },
  ]),
  // Ocean House (the name on its parapet), across the footbridge stair: two storeys of terracotta-tan render under a
  // scalloped brown parapet, dark windows upstairs, a peach canopy slab over shops with red-orange awnings (an empty
  // billboard frame on the roof left out). Furniture sellers fill the forecourt.
  // ref: SV Aug 2024 (5.60479,-0.25316 h174), (5.60479,-0.25316 h190)
  bld('ob@-3673.9,-625.7', 'Ocean House', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#b98c75', trim: '#7d6c5a', base: '#d6a48b', win: 'dark', frame: '#4a3c32',
    winW: 1.6, winH: 1.4, module: 3.2, front: F(7), shops: true, shutters: SHUT, awnings: ['#d9614d'], canopy: { depth: 1.2, colour: '#d6a48b' }, parapet: 1.2 }),
  // North side: the Fidelity Bank branch (the bank's name on the ground-floor fascia; the data's "unfinished" is wrong),
  // three storeys clad in brown-pink stone tile, two upper floors of wide three-pane windows in white frames, the banking
  // hall glazed below with a white-rendered bay at the east end, a terracotta hipped sheet roof (a small front gable
  // at its west end not drawn). The "office space to let" posters are left out.
  // ref: SV Aug 2024 (5.60456,-0.25396 h330), (5.60456,-0.25396 h335)
  {
    id: 'ob@-3782.8,-567.9', name: 'Fidelity Bank', floors: 3, groundH: 4.2, floorH: 3.4,
    skin: [
      { sides: F(164), floors: [0, 0], skin: { kind: 'curtain', module: 1.8, mullion: '#6f7477', glass: glass('green', { lit: 'always' }) } },
      { sides: F(164), skin: pw('#aa836e', 4.6, 3.6, 1.9, glass('clear', { refl: 0.55 }), { finish: 'tile', frame: '#ecebe6', lights: 3, sill: 0.7 }) },
      { floors: [0, 0], skin: pw('#e4e4dc', 4.5, 1.2, 1.2, glass('dark'), { bars: '#3a3a3a' }) },
      { skin: pw('#aa836e', 4.6, 1.6, 1.6, glass('clear', { refl: 0.55 }), { finish: 'tile', frame: '#ecebe6' }) },
    ],
    blades: [{ side: F(164), at: 0.85, floors: [0, 0], w: 5.0, d: 0.08, colour: '#e4e4dc' }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#a65a48', wall: '#aa836e', pitch: 0.3, overhang: 0.6, roofOnly: true },
  },
  // The rear wing of the same bank building (OSM: commercial, three levels), hidden behind it; the satellite shows one
  // terracotta hipped roof over both outlines. Same walls and roof.
  // ref: SV Aug 2024 (5.60456,-0.25396 h330)
  {
    id: 'w1245791796', floors: 3, groundH: 4.2, floorH: 3.4,
    skin: [{ skin: pw('#aa836e', 4.6, 1.6, 1.6, glass('clear', { refl: 0.55 }), { finish: 'tile', frame: '#ecebe6' }) }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#a65a48', wall: '#aa836e', pitch: 0.3, overhang: 0.6, roofOnly: true },
  },
  // South side, a long two-storey of off-white render behind roadside stalls and kiosks: wide windows with horizontal
  // blinds in dark grey frames upstairs (the west third is a veranda behind square columns and dark rails in the real
  // building, drawn as windows), shops under a grey canopy and a blue awning, a low dark brown-grey hipped sheet roof.
  // ref: SV Aug 2024 (5.60419,-0.25486 h138), (5.60419,-0.25486 h150)
  bld('ob@-3831.7,-680.1', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#e3ded3', win: 'dark', frame: '#4a4d50', bars: '#2b2b2b', winW: 2.4, winH: 1.4,
    module: 3.6, front: F(344), shops: true, shutters: SHUT, awnings: ['#8f9294', '#2f5fae'], awningD: 1.6, roof: 'hip', roofColour: '#6f6563', pitch: 0.15, eaves: 0.7 }),
  // North side: a long three-storey block of light slate-blue render: shopfronts with glazed doors under a projecting
  // slab, a continuous ribbon of windows on the first floor and another on the second (covered by tuition-school
  // posters, left out), a flat roof behind a parapet (a raised tan parapet block at the east end not drawn).
  // ref: SV Aug 2024 (5.60441,-0.25441 h328), (5.60441,-0.25441 h320)
  {
    id: 'ob@-3836.6,-585.3', floors: 3, groundH: 4.0, floorH: 3.3,
    skin: [
      { sides: F(171), floors: [0, 0], skin: shopsRow('#9aa8ae', ['#8a8780', '#b9b3a7'], { closed: 0.2, glazed: 0.5 }) },
      { sides: F(171), skin: { kind: 'ribbon', band: '#9aa8ae', finish: 'render', glassH: 1.3, sill: 0.9, module: 1.2, mullion: '#4a5258', glass: glass('dark'), bandD: 0.15 } },
      { skin: pw('#9aa8ae', 4.5, 1.0, 1.2, glass('dark')) },
    ],
    ground: { canopies: [{ sides: F(171), depth: 1.0, h: 3.7, t: 0.3, colour: '#8f9ca2' }] },
    roof: { parapet: 1.0, coping: '#8f9ca2' },
  },
  // Behind that block and hidden by it from the highway: drawn plainly from the satellite (a slate blue-grey hipped
  // roof) at the data's two storeys. Low confidence.
  // ref: SV Aug 2024 (5.60441,-0.25441 h320)
  kernel('ob@-3847.0,-568.0', '', 2, '#d8cfbf', '#7a7a86', { roof: 'hip', pitch: 0.25, groundH: 3.2, floorH: 3.1, eaves: 0.5 }),
  // The GOIL station's canopy.
  // ref: SV Aug 2024 (5.60411,-0.25511 h165)
  skip('ob@-3871.3,-691.9', 'fuel station canopy, drawn by the stations'),
  // Behind the GOIL forecourt: the station's single-storey shop block of grey render under an orange fascia band (GOIL's
  // paint, kept), orange-red lattice steel gates over the shop openings, a white-framed shop window at the west end.
  // ref: SV Aug 2024 (5.60411,-0.25511 h170), (5.60411,-0.25511 h165)
  bld('ob@-3875.4,-704.1', '', { floors: 1, groundH: 4.0, wall: '#8e9090', front: F(5), shops: true, shutters: ['#c4462e', '#b8402a'], shopsClosed: 0.8, shopsGlazed: 0.15,
    extra: { ground: { canopies: [{ sides: F(5), depth: 0.15, h: 3.25, t: 0.75, colour: '#e0642a' }] }, roof: { parapet: 0.6, coping: '#e0642a' } } }),
  // South side: a three-storey shop and office block with a mosque ("MASJID ..." on the board under its front gable; the
  // rest not legible) and two minarets: shops below, galleries with white rails along the first and second floors
  // between pillars and slab edges clad in tan stone tile, walls of mauve-beige render behind, a green hipped sheet roof.
  // The minarets (beige shafts with a white balcony band and a spire) rise from the corners; drawn from the roof up.
  // ref: SV Aug 2024 (5.60395,-0.25560 h138), (5.60395,-0.25560 h150)
  {
    id: 'ob@-3914.3,-704.1', floors: 3, groundH: 4.0, floorH: 3.3,
    skin: [
      { sides: F(353), floors: [0, 0], skin: shopsRow('#c4a68c', SHUT, { closed: 0.4, glazed: 0.3 }) },
      { sides: F(353), skin: pw('#b7a196', 3.0, 1.4, 2.1, glass('dark'), { sill: 0.3, frame: '#e8e6e0',
        pilaster: { w: 0.5, d: 0.15, colour: '#c4a68c' }, ledge: { d: 0.2, h: 0.35, colour: '#c4a68c' } }) },
      { skin: pw('#b7a196', 4.5, 1.0, 1.2, glass('dark')) },
    ],
    balconies: [{ sides: F(353), floors: [1, 2], every: 1, w: 1, depth: 1.5, slab: '#c4a68c', rail: 'bars', railColour: '#efeee9' }],
    parts: [minaret(0.04), minaret(0.96)],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#6f8f6a', wall: '#b7a196', pitch: 0.25, overhang: 0.6, roofOnly: true },
  },
  // South side: a weathered two-storey of buff render: a first-floor gallery with a dark steel rail along the front,
  // white-framed windows, its west third boarded with rust-brown panels; dark shops between cream piers under a rusty
  // corrugated lean-to; a flat roof (a small shed and an empty billboard frame on it left out). The Peace Chapel and a
  // red-and-grey four-storey stand behind it (not in this batch).
  // ref: SV Aug 2024 (5.60384,-0.25594 h150), (5.60384,-0.25594 h155)
  bld('ob@-3956.5,-724.7', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#cbb48e', base: '#d8c9a8', win: 'dark', frame: '#efede8', winW: 1.6, winH: 1.4,
    module: 3.2, front: F(342), shops: true, shutters: SHUT, shopsClosed: 0.3, parapet: 0.6,
    balcony: { floors: [1, 1], depth: 1.4, rail: 'bars', colour: '#3a3a3a', slab: '#c4ae8a' },
    extra: {
      ground: { canopies: [{ sides: F(342), depth: 2.0, h: 3.3, colour: '#7d6b51', slope: 0.4, finish: 'sheet' }] },
      blades: [{ side: F(342), at: 0.8, floors: [1, 1], w: 7, d: 0.06, colour: '#6b4a35' }],
    } }),
  // North side at the road edge: a stall shelter, a low faded rust-grey corrugated roof on posts over goods and
  // umbrellas, a red tent beside it.
  // ref: SV Aug 2024 (5.60400,-0.25571 h300), (5.60388,-0.25606 h48)
  posts('ob@-3973.3,-653.6', 2.8, '#9a8a7e', { module: 3.0, post: '#5e5a54' }),
  // South side: an unfinished building of bare sandcrete block, two storeys with a steel-grille opening and a corrugated
  // sheet gate below, a room of dark timber planks on top under a flat overhanging sheet roof.
  // ref: SV Aug 2024 (5.60376,-0.25616 h163), (5.60376,-0.25616 h160)
  {
    id: 'ob@-3996.1,-720.6', floors: 3, groundH: 3.4, floorH: 3.0,
    skin: [
      { floors: [2, 2], skin: pw('#4a463c', 2.4, 1.2, 1.0, HOLE, { finish: 'concrete', frame: '#4a463c', sill: 1.0 }) },
      { sides: F(344), floors: [0, 0], skin: pw('#a39a86', 4.0, 2.2, 2.2, HOLE, { finish: 'concrete', frame: '#a39a86', sill: 0.3, bars: '#5a5a58' }) },
      { skin: pw('#a39a86', 4.0, 1.2, 1.2, HOLE, { finish: 'concrete', frame: '#a39a86' }) },
    ],
    roof: { parapet: 0, canopy: { overhang: 0.7, t: 0.15, colour: '#7f8572' } },
  },
  // North side: Motorway Mothercare (the clinic's name on its boards), two storeys under one outline: the west half white
  // render with three dark brown louvred windows upstairs and starter bars on the roof, the east half painted light
  // green with a grid of light green glass upstairs and a slightly higher parapet; shops along the ground floor under a
  // long grey canopy slab and red awnings. Furniture sellers in front.
  // ref: SV Aug 2024 (5.60388,-0.25606 h330), (5.60388,-0.25606 h335)
  {
    id: 'ob@-4016.3,-640.1', name: 'Motorway Mothercare', floors: 2, groundH: 4.0, floorH: 3.4,
    skin: [
      { sides: F(162), floors: [0, 0], skin: shopsRow('#ece9e3', SHUT, { closed: 0.3, glazed: 0.25 }) },
      { sides: F(162), skin: pw('#e2dcd8', 3.6, 1.8, 1.4, glass('louvre', { tint: '#4a3a2e' }), { louvres: 6, frame: '#4a3a2e' }) },
      { skin: pw('#e2dcd8', 4.5, 1.0, 1.2, glass('dark')) },
    ],
    ground: { canopies: [
      { sides: F(162), depth: 1.6, h: 3.6, t: 0.3, colour: '#d9d6cf' },
      { sides: F(162), at: 0.3, w: 12, depth: 2.2, h: 3.2, colour: '#c8483f', slope: 0.6, finish: 'fabric' },
      { sides: F(162), at: 0.93, w: 5, depth: 2.2, h: 3.2, colour: '#c8483f', slope: 0.6, finish: 'fabric' },
    ] },
    parts: [{ anchor: { side: F(162), at: 0.75, w: 17, d: 16.15, out: 0.15 }, floors: [0, 1], base: 1, floorH: 3.8,
      skin: [
        { sides: F(162), floors: [0, 0], skin: shopsRow('#7fb06a', ['#8a8780', '#b9b3a7'], { closed: 0.1, glazed: 0.6 }) },
        { sides: F(162), skin: { kind: 'curtain', module: 1.5, mullion: '#5c9a55', glass: { tint: '#6e9a72', refl: 0.35 }, spandrel: { h: 0.6, colour: '#7fb06a' } } },
        { skin: { kind: 'solid', wall: '#7fb06a', finish: 'render' } },
      ],
      roof: { parapet: 1.1, coping: '#6fa05c' } }],
    roof: { parapet: 0.3, coping: '#d8d2cc' },
  },
  // South side on the corner of a side road: a long two-storey of cream render, a first-floor balcony with a white
  // balustrade along the front, white-framed dark windows, shops below (blue-painted front and shutters at the west, a
  // grey corrugated canopy at the east), a low terracotta-brown hipped sheet roof.
  // ref: SV Aug 2024 (5.60356,-0.25670 h170), (5.60356,-0.25670 h168)
  bld('ob@-4054.1,-757.9', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#ece6da', win: 'dark', frame: '#efede8', winW: 1.4, winH: 1.4, module: 3.0,
    front: F(337), shops: true, shutters: ['#20306a', '#2a3c78', '#8a8780'], awnings: ['#938a7f'],
    balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#f0efea', slab: '#e3ddd0' }, roof: 'hip', roofColour: '#b07a5c', pitch: 0.2, eaves: 0.6 }),
  // Behind it, its narrow end to the highway: a cream house under a maroon hipped sheet roof with a grey block stair
  // tower and a black water tank. Two storeys going by its eaves (could be three). Medium-low confidence.
  // ref: SV Aug 2024 (5.60356,-0.25670 h170)
  kernel('ob@-4062.2,-771.2', '', 2, '#e4dac6', '#7d4a40', { roof: 'hip', pitch: 0.3, groundH: 3.2, floorH: 3.1, eaves: 0.5 }),
  // North side: the front and west part of Hotel De Kofce ("HOTEL DE KOFCE" on its first floor). The hotel is drawn
  // here from this outline, whose front matches the real one; the OSM outline w276971956 (n1.ts, two storeys) sits about
  // 8 m behind it, see the report. Three storeys of pale green render: green glass in white frames on the second floor,
  // a first-floor balcony with steel rails along the front, shops under blue and green awnings, a pinkish-tan hipped
  // sheet roof (a stair head with water tanks on it not drawn). Its name stays with the n1.ts spec.
  // ref: SV Aug 2024 (5.60356,-0.25670 h345), (5.60356,-0.25670 h343); Mar 2016 (5.60374,-0.25670 h335)
  bld('ob@-4080.3,-664.3', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#a9bda5', win: 'green', frame: '#f0efea', winW: 1.6, winH: 1.4, module: 3.0,
    front: F(159), shops: true, shutters: SHUT, awnings: ['#2f62b0', '#3c8a52'], balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#6b6e70', slab: '#9fb39b' },
    roof: 'hip', roofColour: '#c9a896', pitch: 0.2, eaves: 0.6 }),
  // South side: Naukan Plaza (the name on its front gable), two storeys: the ground floor a glazed banking hall under a
  // white fascia (the bank's red and black livery and name left out), the upper floor a band of dark tinted glass
  // between grey piers, light grey render at the sides, a light grey hipped sheet roof with a small gable over the front.
  // ref: SV Aug 2024 (5.60330,-0.25730 h180), (5.60330,-0.25730 h170)
  {
    id: 'w1376101430', name: 'Naukan Plaza', floors: 2, groundH: 4.2, floorH: 3.6,
    skin: [
      { sides: F(334), floors: [0, 0], skin: { kind: 'curtain', module: 2.0, mullion: '#d9d9d6', glass: glass('dark', { lit: 'always' }) } },
      { sides: F(334), skin: { kind: 'curtain', module: 1.5, mullion: '#6b6e70', glass: glass('dark'), spandrel: { h: 0.6, colour: '#7f7f78' } } },
      { skin: pw('#aaaca8', 4.5, 1.2, 1.3, glass('dark')) },
    ],
    ground: { canopies: [{ sides: F(334), depth: 0.3, h: 3.6, t: 0.7, colour: '#e6e2da' }] },
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#9a9e9c', wall: '#aaaca8', pitch: 0.25, overhang: 0.7, roofOnly: true },
  },
  // Beside it (the data's "unfinished" is wrong): three storeys of buff-yellow render, brown-framed windows, balconies
  // with dark rails stacked in the middle of the front, shops behind a blue canopy, a maroon-brown hipped sheet roof.
  // ref: SV Aug 2024 (5.60330,-0.25730 h180), (5.60330,-0.25730 h170)
  bld('ob@-4140.7,-802.9', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#d8b986', win: 'dark', frame: '#6b4a35', winW: 1.4, winH: 1.4, module: 3.2,
    front: F(333), shops: true, shutters: SHUT, awnings: ['#2f5fa8'], balcony: { floors: [1, 2], every: 3, w: 1, depth: 1.0, rail: 'bars', colour: '#3a3a3a', slab: '#cdb07e' },
    roof: 'hip', roofColour: '#94605a', pitch: 0.28, eaves: 0.7 }),
  // North side: roadside stalls under a blue tarpaulin on poles behind the median fence (kiosks in 2016).
  // ref: SV Aug 2024 (5.60284,-0.25824 h28); May 2016 (5.60306,-0.25799 h330)
  skip('ob@-4217.4,-751.7', 'roadside stalls under a blue tarpaulin, not a building'),
  // South side: a long 1970s-style two-storey: the upper floor of weathered grey-cream render with panels of hexagonal
  // breeze-block lattice between the windows and a brick-red tiled section in the middle (the stair), shops behind grey
  // roller shutters, a grey canopy over the east part, a flat roof. Cement and rebar sellers in front.
  // ref: SV Aug 2024 (5.60268,-0.25849 h128), (5.60268,-0.25849 h150)
  pre(bld('ob@-4230.8,-839.3', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#c4bdb0', win: 'dark', front: F(330), shops: true, shutters: ['#9a958a', '#8a8580'],
    shopsClosed: 0.5, parapet: 0.8,
    extra: {
      blades: [{ side: F(330), at: 0.5, floors: [1, 1], w: 3.0, d: 0.1, colour: '#a8704f' }],
      ground: { canopies: [{ sides: F(330), at: 0.25, w: 12, depth: 1.8, h: 3.4, colour: '#8f8c85', slope: 0.3, finish: 'sheet' }] },
    } }), [
    { sides: F(330), floors: [1, 1], skin: pw('#c4bdb0', 4.6, 3.0, 1.6, PANEL('#d6d0c4'), { sill: 0.6, frame: '#b3ab9e' }) },
  ]),
  // North side behind the median fence: a tall single-storey store of cream-grey render with a band of breeze blocks
  // under the eaves and a barred window, a low grey sheet roof. A white and a brown two-storey stand behind it (not in
  // this batch).
  // ref: SV Aug 2024 (5.60284,-0.25824 h8), (5.60284,-0.25824 h345)
  kernel('ob@-4240.3,-739.4', '', 1, '#cfc5ad', '#8d918f', { roof: 'hip', pitch: 0.15, groundH: 4.6, eaves: 0.7 }),
  // Atala Limited (the company's name on its front; the Diamond Cement board and the blue diamond logos on the parapet
  // left out): four storeys of white render with royal-blue bands at the floor lines, dark windows in blue frames, the
  // ground floor painted royal blue, deep openings on the top floor, a high parapet (an empty billboard panel at the top
  // of the east face left out). The building stands over two outlines: this one (the rear, south-east part) and
  // w980568390 (the front).
  // ref: SV Aug 2024 (5.60279,-0.25832 h200), (5.60268,-0.25849 h150)
  {
    id: 'ob@-4254.5,-855.3', floors: 4, groundH: 3.6, floorH: 3.1,
    skin: [
      { floors: [0, 0], skin: pw('#2c4fa8', 3.6, 1.6, 1.8, glass('dark'), { frame: '#ecebe6', sill: 0.6 }) },
      { floors: [3, 3], skin: pw('#eceae6', 3.0, 2.0, 1.9, HOLE, { frame: '#eceae6', sill: 0.9 }) },
      { skin: pw('#eceae6', 3.0, 1.4, 1.3, glass('dark'), { frame: '#2c4fa8', ledge: { d: 0.1, h: 0.45, colour: '#2c4fa8' } }) },
    ],
    roof: { parapet: 1.4, coping: '#eceae6' },
  },
  // The front part of Atala Limited, as above.
  // ref: SV Aug 2024 (5.60268,-0.25849 h150), (5.60279,-0.25832 h200)
  {
    id: 'w980568390', name: 'Atala Limited', floors: 4, groundH: 3.6, floorH: 3.1,
    skin: [
      { floors: [0, 0], skin: pw('#2c4fa8', 3.6, 1.6, 1.8, glass('dark'), { frame: '#ecebe6', sill: 0.6 }) },
      { floors: [3, 3], skin: pw('#eceae6', 3.0, 2.0, 1.9, HOLE, { frame: '#eceae6', sill: 0.9 }) },
      { skin: pw('#eceae6', 3.0, 1.4, 1.3, glass('dark'), { frame: '#2c4fa8', ledge: { d: 0.1, h: 0.45, colour: '#2c4fa8' } }) },
    ],
    roof: { parapet: 1.4, coping: '#eceae6' },
  },
  // South side behind the roadside kiosks (Josephine's Kitchen and others): an unfinished concrete frame, the first floor
  // an open slab on columns with formwork timber stacked on it, starter bars on the roof slab (an empty billboard frame
  // on top left out); its ground floor is hidden by the kiosks and plants.
  // ref: SV Aug 2024 (5.60236,-0.25905 h150), (5.60236,-0.25905 h165)
  frame('w980568396', 2, { frame: '#9a958b', infill: '#6e695f' }),
  // North side, seen only through the median fence among parked pickups: a small kiosk of dark navy-painted sheet (in
  // 2016 painted kiosks stood here). Low confidence.
  // ref: SV Aug 2024 (5.60236,-0.25905 h16); May 2016 (5.60257,-0.25891 h337)
  kernel('ob@-4314.3,-803.4', '', 1, '#2f3550', '#7c7f80', { roof: 'flat', groundH: 2.7, wallMat: 'metal' }),
  // South side behind a used-car lot and its trees, 50 m back: a salmon-pink building under a red-brown hipped sheet
  // roof, two storeys going by what shows over the trees. Low confidence.
  // ref: SV Aug 2024 (5.60199,-0.25962 h184), (5.60199,-0.25962 h185)
  kernel('ob@-4392.6,-947.6', '', 2, '#d6a19b', '#8c4a3e', { roof: 'hip', pitch: 0.3, groundH: 3.2, floorH: 3.1, eaves: 0.6 }),
  // North side: a single-storey white annex east of the white two-storey glass-fronted building, glazed shopfronts in
  // white frames under a blue corrugated lean-to roof.
  // ref: SV Aug 2024 (5.60160,-0.26017 h6); May 2016 (5.60177,-0.26012 h355)
  bld('ob@-4442.0,-872.2', '', { floors: 1, groundH: 3.6, wall: '#e4e2dc', front: F(178), shops: true, shopsGlazed: 0.7, shopsClosed: 0.1, shutters: SHUT,
    roof: 'skillion', roofColour: '#4f6a8f', pitch: 0.12, eaves: 0.8 }),
];
