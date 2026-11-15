// The N1, George Walker Bush Highway, frontage batch 2 (Tetteh Quarshie to Mallam, Kobina 15 Nov 2026), east to west:
// the Abelemkpe service road beside 20 N1 (F&D Court's tan front and mauve columns, the tiled block behind it on Osabu
// Lake), the house over the plant yard at Achimota, then from the Perfect Light clinic and Coptic church at Abofu west
// through the maroon arcaded block, Royal Sue's Inn, the Star Oil station, the pink three-storey with a tiled roof, the
// Crossover Chapel and the Synergies Institute, to Akweteyman: the City of Lights Hotel over the Ecobank branch, the
// Advance Institute of Multimedia, Wala Plaza, the Minerals Centre's blue glass and the CBG branch. Street View
// look-only, Aug and Sept 2024 (Oct 2024 for the house at Achimota). Written from the batch file. Brands, banners,
// billboards and signs are left out and the wall under them drawn; Ecobank's ATM kiosk keeps its blue paint.
import { bld, glass, kernel, office, skip } from '../kit';
import type { Glass, Hex, HeroSpec, Part, PunchedSkin, RoofSpec, ShopsSkin, Side, SkinRule } from '../types';

const F = (deg: number, spread?: number): Side => (spread ? { facing: deg, spread } : { facing: deg });
const pw = (wall: Hex, module: number, w: number, h: number, g: Glass, o: Partial<PunchedSkin> = {}): PunchedSkin =>
  ({ kind: 'punched', wall, finish: 'render', module, win: [w, h], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: g, ...o });
const shopsRow = (pier: Hex, shutters: Hex[], o: Partial<ShopsSkin> = {}): ShopsSkin => ({ kind: 'shops', module: 3.4, pier, shutters, openH: 3.0, ...o });
// rules put in front of a helper's own (the first rule that matches wins)
const pre = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
// solid doors and timber screens read as panes of their own colour with nothing behind
const PANEL = (tint: Hex): Glass => ({ tint, refl: 0.08, rooms: false, lit: 'never' });
// the shop gate models' roller shutter (src/data/worldEdits.ts SHOP_GATES), where the street shows grey roller shutters
const ROLLER = 1;
// an open roof storey: timber posts and a fascia under a hipped sheet roof steep enough to show from the street, set in
// from the roof edge (the roof pavilions of the church at Abofu and of Royal Sue's Inn)
const pavilion = (floor: number, post: Hex, roof: Hex, inset = 0.5): Part => ({
  inset, floors: [floor, floor],
  skin: [{ skin: { kind: 'open', module: 4.6, colW: 0.3, colour: post, fascia: 0.35, fasciaColour: post } }],
  roof: { hip: { pitch: 0.42, overhang: 0.7, colour: roof, finish: 'metal' } },
});
// a sheet roof on posts over an open stall or shed (the furniture shed, the roadside stall, the red shed)
const posts = (id: string, h: number, post: Hex, roof: RoofSpec, module = 3.0): HeroSpec => ({
  id, floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module, colW: 0.14, colour: post, fascia: 0.25, fasciaColour: post } }],
  roof,
});

const SHUT: Hex[] = ['#8a8780', '#3f5f8c', '#b9b3a7', '#6f4a3a'];

export const specs: HeroSpec[] = [
  // Behind F&D Court on the Abelemkpe service road, its east side on Osabu Lake (hidden from the highway by
  // the block in front): three storeys of cream square tiles with grey-blue panels framing dark windows, a white
  // columned porch with curved balconies on steel rails in the middle of the east side, a blue-grey hipped roof (the
  // satellite: the hip over the middle of a flat roof). The name board over the porch is cut off. Medium confidence.
  // ref: SV Aug 2024 (5.61336,-0.22235 h260)
  // (review 15 Nov: the panels drawn as grey-blue strips through each column of windows between cream tile piers, the
  // porch's white columns added, the tile darkened; it read near white in the game)
  {
    id: 'w1244085025', floors: 3, groundH: 3.6, floorH: 3.3,
    skin: [
      { sides: F(72, 60), skin: pw('#7f8ea6', 3.4, 1.4, 1.5, glass('dark'), { finish: 'tile', frame: '#d9dde0', pilaster: { w: 1.9, d: 0.04, colour: '#d3c5a6' } }) },
      { skin: pw('#d3c5a6', 3.4, 1.3, 1.4, glass('dark'), { finish: 'tile', frame: '#d9dde0', surround: { w: 0.14, d: 0.05, colour: '#8394ab' } }) },
    ],
    ground: { arcade: [{ sides: F(72), at: 0.35, w: 7, floors: 3, module: 3.5, depth: 2.4, colW: 0.75, colour: '#efeee9' }] },
    balconies: [{ sides: F(72), floors: [1, 2], every: 2, w: 1, depth: 1.4, slab: '#8a98ad', rail: 'bars', railColour: '#c9ccce', round: 0.9 }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#5f6f86', wall: '#d3c5a6', pitch: 0.25, overhang: 0.5, roofOnly: true },
  },
  // F&D Court (the name on its roof slab) on the Abelemkpe service road, next to the Skones Security block (which has no
  // footprint of its own): three storeys of tan render behind four bays of full-height round columns painted mauve-brown,
  // each bay a wide window in a brown frame over a tan panel on the upper floors, the ground floor glazed in dark glass,
  // a deep flat roof slab. Its outline and the 2.5D height (11.8 m) fit this block; the bank point in it is the Fidelity
  // agent in the Skones block's front.
  // ref: SV Sept 2024 (5.61389,-0.22266 h171), Sept 2024 (5.61395,-0.22242 h196), Aug 2024 (5.61362,-0.22267 h150),
  // Sept 2024 (5.61395,-0.22242 h212)
  {
    id: 'w1244085024', name: 'F&D Court', floors: 3, groundH: 4.0, floorH: 3.4,
    skin: [
      { sides: F(344), floors: [0, 0], skin: { kind: 'curtain', module: 1.5, mullion: '#5a4034', glass: glass('dark', { lit: 'busy' }) } },
      { sides: F(344), skin: pw('#c3a37b', 4.6, 3.2, 1.5, glass('dark'), { frame: '#5e4236', sill: 0.8, lights: 3, surround: { w: 0.25, d: 0.2, colour: '#cdae86' } }) },
      { skin: pw('#c3a37b', 3.6, 2.2, 1.5, glass('dark'), { frame: '#5e4236', lights: 2 }) },
    ],
    ground: { arcade: [{ sides: F(344), floors: 3, module: 4.6, depth: 0.45, colW: 0.7, colour: '#8c6e66' }] },
    // (review 15 Nov: the deep tan roof slab now swallows the columns' mauve lintel, which read as a mauve band along the
    // top; the tan warmed, it read olive in the game's sun)
    roof: { parapet: 0, canopy: { overhang: 0.9, t: 1.3, h: -1.05, colour: '#c8a981' } },
  },
  // An Open Buildings outline over the west end of the 20 N1 office block (w1131101039, drawn in n1.ts) and the open
  // used-car yard beside it: the yard has only parked cars, a wall and sheds under tarpaulins.
  // ref: SV Sept 2024 (5.61370,-0.22334 h175)
  skip('ob@-369.0,353.3', 'duplicate of the 20 n1 office block west end and its open car yard'),
  // North side over a yard of excavators and rollers: a two-storey house of peach render with dark windows, its middle
  // bay salmon pink and brought forward under a raised hip, a blue-grey hipped sheet roof.
  // ref: SV Oct 2024 (5.61379,-0.22348 h8)
  // (review 15 Nov: the peach warmed, it read cream; the main roof darkened and the bay's roof lightened so the two read
  // as one blue-grey sheet)
  bld('ob@-383.9,464.3', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#dfbd95', win: 'dark', frame: '#efe9df', winW: 1.3, winH: 1.4, module: 3.4, front: F(164),
    roof: 'hip', roofColour: '#5f7186', pitch: 0.3, eaves: 0.6,
    extra: { parts: [{ anchor: { side: F(164), at: 0.5, w: 5.5, d: 4, out: 0.8 }, floors: [0, 1],
      skin: [{ skin: pw('#d99c86', 2.6, 1.6, 1.5, glass('dark'), { frame: '#efe9df' }) }],
      roof: { hip: { pitch: 0.6, overhang: 0.5, colour: '#8193a7', finish: 'ribbed' } } }] } }),
  // North side at Abofu: three storeys of cream render (a clinic's banner across the top floor, left out; the upper
  // front windows behind it drawn as the floor below), brown-framed windows below and white-framed above, and on the
  // roof an open storey on red-brown posts under a green hipped sheet roof, a cross on its west gable. The west end is a
  // storey lower (not drawn).
  // ref: SV Aug 2024 (5.61158,-0.23079 h347), (5.61158,-0.23079 h352)
  {
    id: 'w746765390', name: 'Saint Mark Coptic Christian Church of Egypt', floors: 3, groundH: 3.6, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: pw('#e0d4b4', 3.6, 1.6, 1.0, glass('dark'), { frame: '#6b4a35', sill: 1.2 }) },
      { skin: pw('#e0d4b4', 3.6, 1.2, 1.3, glass('clear'), { frame: '#f2f0ea', lights: 3 }) },
    ],
    // (review 15 Nov: the cream darkened, it read white; the pavilion's roof steeper and its posts fewer and thicker: at
    // 0.2 its underside read as a flat pale sheet over stubs of posts)
    roof: { parapet: 0.4, coping: '#d8cba9' },
    parts: [pavilion(3, '#8a4a32', '#3e6b50')],
  },
  // South side: the middle of a long maroon arcade, three storeys of dusty maroon render, piers up through the floors,
  // shops below, glazed office fronts behind white-railed balconies on both upper floors, a brown hipped sheet roof with
  // deep eaves (the pediment over the front not drawn). The two-storey wing east of it and the blue block west of it are
  // other outlines.
  // ref: SV Aug 2024 (5.61111,-0.23187 h162), (5.61111,-0.23187 h157), (5.61119,-0.23161 h189)
  // (review 15 Nov: the maroon turned browner, it read raspberry in the shade; the roof darkened, it read tan)
  bld('ob@-1297.6,75.4', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#a3625a', trim: '#8c4f4a', pilasters: true, win: 'clear', frame: '#e6e4de',
    winW: 2.4, winH: 2.0, sill: 0.4, module: 3.4, front: F(346), shops: true, shutters: SHUT, shopsGlazed: 0.4,
    balcony: { floors: [1, 2], depth: 1.4, rail: 'bars', colour: '#ecebe6', slab: '#a3625a' },
    roof: 'hip', roofColour: '#54453e', pitch: 0.3, eaves: 0.9 }),
  // South side, a car dealer's: two storeys of pinkish-beige render, the upper windows behind grilles in thick blue
  // frames, the ground floor open behind a blue tarpaulin awning, a blue-grey hipped sheet roof with two small gables on
  // the front (not drawn). The bank point in it does not show.
  // ref: SV Aug 2024 (5.61084,-0.23240 h159)
  // (review 15 Nov: the walls warmed, they read white; the roof darkened, it read near white)
  bld('ob@-1357.6,59.3', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#d6b39b', trim: '#3c5e95', surrounds: true, win: 'dark', frame: '#3b5d93', bars: '#3b5d93',
    winW: 1.6, winH: 1.3, module: 4.2, front: F(345), shops: true, shutters: ['#8d8f91'], shopsClosed: 0.2, awnings: ['#3a62a8'], awningD: 2.0,
    roof: 'hip', roofColour: '#5d7b9a', pitch: 0.25, eaves: 0.6 }),
  // North side at the road edge (the northbound pictures are Feb 2016; this from the other carriageway): a furniture
  // seller's timber shed, open at the front, under a grey pitched sheet roof, in front of the green two-storey.
  // ref: SV Aug 2024 (5.61097,-0.23237 h3), (5.61097,-0.23237 h355)
  // (review 15 Nov: drawn open on posts, as it stands; the kernel's closed box read as a store)
  posts('w751408678', 2.8, '#6b5844', { gables: { n: 1, pitch: 0.3, colour: '#8c837a', finish: 'ribbed', along: true, overhang: 0.5 } }, 2.8),
  // South side behind a big tree: Royal Sue's Inn, three storeys clad in cream square tiles, dark windows in brown frames
  // in pairs, a red steel stair up the east end (not drawn), and on the roof an open storey behind a brown balustrade under
  // a brown hipped sheet roof with deep eaves.
  // ref: SV Aug 2024 (5.61084,-0.23240 h215), (5.61074,-0.23266 h185), (5.61077,-0.23303 h150), (5.61077,-0.23303 h140)
  {
    id: 'ob@-1405.8,45.9', name: "Royal Sue's Inn", floors: 3, groundH: 3.6, floorH: 3.2,
    // (review 15 Nov: the tile darkened to the cream-beige of the picture, it read white; the pavilion's roof steeper)
    skin: [{ skin: pw('#d2c2a3', 3.2, 0.9, 1.4, glass('dark'), { finish: 'tile', frame: '#6b4532', perModule: 2 }) }],
    roof: { parapet: 0.9, coping: '#6b4532' },
    parts: [pavilion(3, '#6b4532', '#6e4636', 0.6)],
  },
  // South side behind the yellow kiosks: a long single storey of cream render under a low hipped sheet roof gone grey
  // brown (the height data's 7.3 m is the trees).
  // ref: SV Aug 2024 (5.61077,-0.23303 h170)
  kernel('ob@-1427.1,26.0', '', 1, '#ddd0b4', '#72665c', { roof: 'hip', pitch: 0.25, groundH: 3.6, eaves: 0.6 }),
  // The Star Oil station's canopy.
  // ref: SV Aug 2024 (5.61057,-0.23324 h185)
  skip('ob@-1456.0,35.4', 'fuel station canopy, drawn by the stations'),
  // North side, 40 m up the side street among stalls and a big tree: three small sheet-metal lock-ups (blue sheet,
  // rusty roofs in 2016), hidden from the highway in 2024. Low confidence.
  // ref: SV Aug 2024 (5.61072,-0.23354 h345), Feb 2016 (5.61092,-0.23345 h342)
  kernel('w631562730', '', 1, '#5e7896', '#8a6b55', { roof: 'skillion', pitch: 0.12, groundH: 2.8, eaves: 0.3, wallMat: 'metal' }),
  // ref: SV Aug 2024 (5.61072,-0.23354 h345), Feb 2016 (5.61092,-0.23345 h342)
  kernel('w631562731', '', 1, '#5e7896', '#8a6b55', { roof: 'skillion', pitch: 0.12, groundH: 2.8, eaves: 0.3, wallMat: 'metal' }),
  // ref: SV Aug 2024 (5.61072,-0.23354 h345), Feb 2016 (5.61092,-0.23345 h342)
  kernel('w631562732', '', 1, '#7d7f80', '#8a6b55', { roof: 'skillion', pitch: 0.12, groundH: 2.8, eaves: 0.3, wallMat: 'metal' }),
  // South side: three storeys of pale pink render, shops with wooden and tan shutters below (a pharmacy), a first-floor
  // gallery behind black iron railings, green glass in brown frames on the top floor over a ledge, a brown clay-tile
  // hipped roof on bracketed eaves, a steel stair at the west end (not drawn). The height data's "unfinished" is wrong.
  // ref: SV Aug 2024 (5.61021,-0.23442 h148)
  // (review 15 Nov: the pink deepened, it read white; the frames pale as in the picture; the first floor's wide glazed
  // fronts behind the gallery; the tiles darkened, they read orange)
  pre(bld('ob@-1581.4,-2.3', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#e0b4a2', trim: '#d6a896', ledges: true, win: 'green', frame: '#ece6dc', winW: 1.6, winH: 1.3,
    module: 3.6, front: F(355), shops: true, shutters: ['#8b6a4c', '#c4a47c', '#6f4a3a', '#8a8780'],
    balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#2b2b2b', slab: '#d6a896' },
    roof: 'hip', roofColour: '#7c4536', roofMat: 'tile', pitch: 0.4, eaves: 0.8 }), [
    { sides: F(355), floors: [1, 1], skin: pw('#e0b4a2', 3.6, 2.8, 2.1, glass('dark', { lit: 'busy' }), { sill: 0.3, frame: '#4a4d52' }) },
  ]),
  // North side at the road: a stall of red-brown timber posts and shelving, open at the front, under a grey-blue sheet
  // roof; this outline is its front half, the next its back.
  // ref: SV Aug 2024 (5.61036,-0.23472 h34), (5.61036,-0.23472 h30)
  // (review 15 Nov: drawn open on its posts, as it stands; the closed box read brick red)
  posts('ob@-1606.5,73.4', 2.7, '#8a3a2c', { parapet: 0, deck: '#7d8a96' }, 2.8),
  // The back of the stall: plank walls under a blue sheet roof.
  // ref: SV Aug 2024 (5.61036,-0.23472 h34), (5.61036,-0.23472 h30)
  kernel('w631562652', '', 1, '#6f5a4a', '#6f8aa6', { roof: 'skillion', pitch: 0.12, groundH: 2.9, eaves: 0.4 }),
  // Behind the Crossover Chapel's north end, not seen from the highway: timber walls and a thatch roof (as OSM has it).
  // Low confidence.
  // ref: SV Aug 2024 (5.61036,-0.23472 h360)
  kernel('w631562634', 'No Size', 1, '#7a5a3c', '#8d7a52', { roof: 'hip', pitch: 0.6, groundH: 2.8, eaves: 0.8 }),
  // North side: the Crossover Chapel, a long single-storey hall of salmon render with its gable end to the highway (a
  // grey vent panel in the gable, posters on the front left out), a brown sheet roof along it, a porch roof over the
  // front, louvred windows down the sides, lock-up kiosks against the front.
  // ref: SV Aug 2024 (5.61036,-0.23472 h360), (5.61036,-0.23472 h328)
  // (review 15 Nov: the kernel's gable over the whole plan ran the ridge along the highway and put small gables on the
  // kiosks; now the hall alone carries the gable, its end to the highway, and the kiosks and porch are a storey of 3.2 m
  // in front)
  {
    id: 'w631562656', name: 'Crossover Chapel International', floors: 1, groundH: 3.2,
    skin: [
      { sides: F(182), skin: shopsRow('#cf957f', ['#7a3f30', '#5a6a7a', '#8a8780'], { module: 2.8, openH: 2.5, closed: 0.6, glazed: 0 }) },
      { skin: pw('#cf957f', 3.6, 1.4, 1.3, glass('louvre'), { louvres: 6, frame: '#6b4a3a' }) },
    ],
    ground: { canopies: [{ sides: F(182), depth: 1.8, h: 2.8, colour: '#7a5040', slope: 0.3, finish: 'sheet' }] },
    roof: { parapet: 0 },
    parts: [{ anchor: { side: F(2), at: 0.5, w: 16.6, d: 25.8 }, floors: [1, 1], floorH: 1.5,
      skin: [{ sides: F(182), skin: pw('#cf957f', 4.0, 1.6, 0.7, glass('dark'), { sill: 0.4 }) }, { skin: { kind: 'solid', wall: '#cf957f', finish: 'render' } }],
      roof: { gables: { n: 1, pitch: 0.3, colour: '#7f5a48', along: true, overhang: 0.5 } } }],
  },
  // A small kiosk among the stalls in front of the Synergies Institute: timber walls under a grey sheet roof.
  // ref: SV Aug 2024 (5.61036,-0.23472 h328), (5.61036,-0.23472 h318)
  kernel('w750092430', '', 1, '#a88c5a', '#a3a3a0', { roof: 'skillion', pitch: 0.12, groundH: 2.6, eaves: 0.3 }),
  // The thin five-storey slab behind the Synergies Institute: salmon pink render, small dark windows, a water tank on
  // the roof; it shows over the institute's east end.
  // ref: SV Aug 2024 (5.61036,-0.23472 h328)
  bld('w632214531', '', { floors: 5, groundH: 3.4, floorH: 3.1, wall: '#e2b2a0', win: 'dark', frame: '#f0ede6', winW: 1.0, winH: 1.2, module: 3.0, parapet: 0.8, plant: 1 }),
  // North side: the Synergies Institute, five storeys of steel-blue render, each upper floor ringed by a projecting slab
  // with a solid blue upstand, recessed dark windows between terracotta piers, shops (a water depot) below, a water tank
  // on the flat roof.
  // ref: SV Aug 2024 (5.61036,-0.23472 h328), (5.61036,-0.23472 h318), (5.61023,-0.23517 h8)
  // (review 15 Nov: the blue greyed and darkened, it read sky blue in the game; the slab bands blue-grey, they read white)
  bld('w632214532', 'Synergies Institute-Ghana', { floors: 5, groundH: 3.8, floorH: 3.1, wall: '#72899b', trim: '#9c4c3c', pilasters: true, win: 'dark',
    winW: 1.5, winH: 1.4, module: 3.0, front: F(179), shops: true, shutters: ['#8a8780', '#3f5f8c'], shopsGlazed: 0.4,
    balcony: { sides: 'all', floors: [1, 4], depth: 0.9, rail: 'solid', colour: '#778d9e', slab: '#8395a3' },
    extra: { roof: { parapet: 0.4, coping: '#778d9e', plant: [{ w: 2.2, d: 2.2, h: 1.8, at: [3, 1], colour: '#2a2b2c' }] } } }),
  // In front of the institute: a white kiosk with a glass display under a green sheet roof.
  // ref: SV Aug 2024 (5.61023,-0.23517 h0), (5.61023,-0.23517 h8), (5.61019,-0.23531 h53)
  kernel('w632214530', '', 1, '#ecebe7', '#2f7a4f', { roof: 'hip', pitch: 0.25, groundH: 2.7, eaves: 0.5, wallMat: 'metal' }),
  // Behind the green-roofed kiosk: a timber stall shed under a grey sheet roof. Low confidence.
  // ref: SV Aug 2024 (5.61023,-0.23517 h0), (5.61023,-0.23517 h8)
  kernel('w632214529', '', 1, '#7a5e45', '#8b8a86', { roof: 'skillion', pitch: 0.12, groundH: 2.6, eaves: 0.3 }),
  // A grey sheet-metal booth with windows all round and a flat roof.
  // ref: SV Aug 2024 (5.61023,-0.23517 h0), (5.61023,-0.23517 h8)
  kernel('w632317753', '', 1, '#c4c8ca', '#d2d3d1', { roof: 'skillion', pitch: 0.06, groundH: 2.6, eaves: 0.2, wallMat: 'metal' }),
  // North side: the City of Lights Hotel over the Ecobank branch (its blue fascia left out), three storeys of sand-beige
  // render with darker tan piers between the bays, dark windows in white frames, the bank's glazed front below, a glazed
  // bay at the west end of the upper floors (not drawn), solar panels over most of the flat roof (the satellite).
  // ref: SV Aug 2024 (5.61017,-0.23538 h353), (5.61017,-0.23538 h345), (5.61023,-0.23517 h330)
  // (review 15 Nov: the sand darkened, it read cream beside the white kiosk roof)
  bld('w632214525', 'City of Lights Hotel', { floors: 3, groundH: 4.2, floorH: 3.4, wall: '#c4a884', trim: '#a88b68', pilasters: true, win: 'dark', frame: '#f1f0eb',
    winW: 1.5, winH: 1.5, module: 3.2, front: F(168), shops: true, shopsGlazed: 0.8, shopsClosed: 0, shutters: ['#8a8780'],
    extra: { roof: { parapet: 0.6, coping: '#a88b68', solar: { rows: 3, cols: 14 } } } }),
  // Behind the Ecobank ATM kiosk and joined to it: a small blue-walled room under a flat white roof. Low confidence.
  // ref: SV Aug 2024 (5.61017,-0.23538 h353), (5.61017,-0.23538 h345)
  kernel('w632317749', '', 1, '#2d5b9a', '#d9d9d6', { roof: 'flat', groundH: 3.2 }),
  // Ecobank's ATM kiosk in front of the hotel: one storey painted the bank's blue, the ATMs and dark glass along the
  // front, a deep white roof edge.
  // ref: SV Aug 2024 (5.61017,-0.23538 h353), (5.61017,-0.23538 h345)
  // (review 15 Nov: this outline also covers the front of the red-gabled room west of the kiosk, which the game hid
  // behind a blue box: that room's gable front is now drawn on the west end; the blue darkened to the bank's, it read
  // sky blue)
  {
    id: 'ob@-1706.8,46.8', floors: 1, groundH: 3.2,
    skin: [
      { sides: F(170), skin: pw('#1f4c8a', 2.4, 0.9, 1.7, glass('dark', { lit: 'always' }), { sill: 0.7, frame: '#c9ccd0' }) },
      { skin: { kind: 'solid', wall: '#1f4c8a', finish: 'render' } },
    ],
    roof: { parapet: 0.9, coping: '#eeeeec' },
    parts: [{ anchor: { side: F(170), at: 0.2, w: 3.4, d: 5.5, out: 0.15 }, floors: [0, 0], floorH: 4.3,
      skin: [{ sides: F(170), skin: pw('#3a5f8f', 3.4, 1.3, 2.4, PANEL('#1e2a36'), { sill: 0.1, frame: '#2a3440' }) }, { skin: { kind: 'solid', wall: '#3a5f8f', finish: 'render' } }],
      roof: { gables: { n: 1, pitch: 0.6, colour: '#a33a2f', finish: 'tile', along: true, overhang: 0.3 } } }],
  },
  // West of the ATM kiosk: a narrow room of blue-grey render with an arched dark doorway under a red tiled gable roof,
  // its gable to the highway.
  // ref: SV Aug 2024 (5.61017,-0.23538 h353), (5.61017,-0.23538 h345)
  kernel('w632317748', '', 1, '#355a8a', '#a33a2f', { roof: 'gable', roofMat: 'tile', pitch: 0.8, groundH: 3.4, eaves: 0.4 }),
  // A small shed of red-painted posts and sheet under a grey sheet roof, by the red-gabled room.
  // ref: SV Aug 2024 (5.61017,-0.23538 h353), (5.61017,-0.23538 h345)
  // (review 15 Nov: drawn open on its posts; the closed box read as a red wall)
  posts('w670985739', 2.6, '#9a3a30', { parapet: 0, deck: '#8a4038' }, 2.5),
  // North side west of the hotel: two storeys of cream render, grey roller shutters below, the upper floor a big window
  // behind a white grille and a white-railed balcony, a deep roof slab (the roof behind it red, from the satellite).
  // ref: SV Aug 2024 (5.61017,-0.23538 h345), (5.61017,-0.23538 h353)
  // (review 15 Nov: no red roof shows from the highway, only the roof slab: drawn flat with the slab; grey roller
  // shutters, the game's gates read maroon steel doors; the cream darkened)
  pre(bld('w632214524', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#d3c09c', trim: '#c4b08e', win: 'clear', bars: '#e8e8e4', frame: '#e8e8e4', winW: 2.6, winH: 1.6,
    module: 4.0, front: F(166), shops: true, shutters: ['#8f8f8b', '#a7a7a2'], shopsClosed: 0.6,
    balcony: { floors: [1, 1], depth: 1.0, rail: 'bars', colour: '#ecebe7', slab: '#c4b08e' },
    extra: { roof: { parapet: 0.3, coping: '#c4b08e', canopy: { overhang: 0.6, t: 0.45, h: 0, colour: '#d6c4a2' } } } }), [
    { sides: F(166), floors: [0, 0], skin: shopsRow('#d3c09c', ['#8f8f8b', '#a7a7a2'], { module: 4.0, closed: 0.6, glazed: 0, gates: ROLLER }) },
  ]),
  // 38 m back behind the cream two-storey, not seen from the highway: a barber's timber shed (OSM: wood walls, sheet
  // roof). Low confidence.
  // ref: SV Aug 2024 (5.61017,-0.23538 h345)
  kernel('w632214459', 'Pozzo Hair cut', 1, '#7a5e45', '#8a6a55', { roof: 'skillion', pitch: 0.12, groundH: 2.7, eaves: 0.4 }),
  // North side at Akweteyman: three storeys of cream-beige render, glazed shopfronts below (an office furniture
  // seller's), dark windows in pale frames between piers, the tall windows of the top floor in pairs, the west bay set
  // back, a flat roof behind a parapet (the sign on the roof left out).
  // ref: SV Aug 2024 (5.60999,-0.23595 h14), (5.60999,-0.23595 h350)
  // (review 15 Nov: the beige darkened, it read cream)
  bld('w632214522', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#cfb894', trim: '#bea67f', pilasters: true, win: 'dark', frame: '#e9e6df', winW: 1.6, winH: 1.8,
    module: 3.0, front: F(169), shops: true, shopsGlazed: 0.7, shopsClosed: 0.1, shutters: ['#8a8780'], parapet: 1.0 }),
  // Three storeys of tan render: silver roller shutters along the ground floor, two floors of galleries behind brown
  // steel railings with arched windows and shopfronts behind, a green awning on the top floor (not drawn), a brown
  // hipped sheet roof; a bare concrete stair core at the east end (not drawn).
  // ref: SV Aug 2024 (5.60999,-0.23595 h344), (5.60999,-0.23595 h350)
  // (review 15 Nov: the tan darkened, it read pale yellow; grey roller shutters, the game's gates read navy; the roof
  // steeper, it hardly showed)
  pre(bld('w632317744', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#c7aa82', trim: '#ad9170', win: 'dark', frame: '#6b4a35', winW: 1.6, winH: 1.8, sill: 0.5,
    module: 3.6, front: F(163), shops: true, shutters: ['#a9abac', '#b9bbbc'], shopsClosed: 0.8,
    balcony: { floors: [1, 2], depth: 1.4, rail: 'bars', colour: '#5a3d2c', slab: '#ad9170' },
    roof: 'hip', roofColour: '#7c513f', pitch: 0.38, eaves: 0.8 }), [
    { sides: F(163), floors: [0, 0], skin: shopsRow('#c7aa82', ['#a9abac', '#b9bbbc'], { module: 3.6, closed: 0.8, glazed: 0, gates: ROLLER }) },
  ]),
  // A grey sheet-metal box kiosk in front of the institute's gate.
  // ref: SV Aug 2024 (5.60999,-0.23595 h344), (5.60999,-0.23595 h350)
  kernel('w632317754', '', 1, '#8d969c', '#9fa6aa', { roof: 'skillion', pitch: 0.06, groundH: 2.6, eaves: 0.2, wallMat: 'metal' }),
  // The Advance Institute of Multimedia: four storeys of off-white render, a terracotta band at the first floor, white
  // columns and black railings along the first-floor balcony, bronze-tinted windows in brown frames, a red-brown hipped
  // sheet roof with small gables at the corners (not drawn), a maroon compound wall in front.
  // ref: SV Aug 2024 (5.60999,-0.23595 h344), (5.60999,-0.23595 h350)
  // (review 15 Nov: the white toned down, it read paper white; the terracotta band brought out past the balcony, it hid
  // under it; the roof steeper, it showed only as a line)
  bld('w632317743', 'Advance Institute of Multimedia', { floors: 4, groundH: 3.6, floorH: 3.2, wall: '#e2ded3', win: 'bronze', frame: '#7a5a42', winW: 1.6, winH: 1.3,
    module: 3.2, front: F(169), canopy: { depth: 1.35, colour: '#b55e50' },
    balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#2b2b2b', slab: '#b55e50' },
    roof: 'hip', roofColour: '#84463a', pitch: 0.5, eaves: 0.7 }),
  // South side: the Minerals Centre, three storeys of blue glass in dark blue mullions framed in silver-grey cladding,
  // white columns two storeys high carrying the top floor over the front, grey clad end walls (the company boards and the
  // name letters on the roof left out).
  // ref: SV Aug 2024 (5.60964,-0.23627 h195), (5.60946,-0.23677 h150)
  office('ob@-1816.0,-84.1', 'Minerals Centre', { floors: 3, glass: glass('blue', { tint: '#2b4f8f' }), mullion: '#22345e', module: 1.6, groundH: 4.4, floorH: 3.6,
    ends: '#b7bbc0', endsSide: 'shortest',
    extra: { ground: { arcade: [{ sides: F(358), floors: 2, module: 3.4, depth: 1.4, colW: 0.6, colour: '#efefec' }] }, roof: { parapet: 1.4, coping: '#b7bbc0' } } }),
  // North side: Wala Plaza, a U of three storeys of off-white render round a recessed middle, galleries with pale rails
  // on both upper floors (the billboards along them left out), shops with roller shutters below, a red hipped sheet
  // roof over the middle; the end blocks rise to sign panels (left out), the east one painted beige-yellow (not drawn).
  // ref: SV Aug 2024 (5.60992,-0.23617 h325)
  // (review 15 Nov: the red roof steeper, it did not show from the highway; the walls toned down from white; roller
  // shutters)
  pre(bld('w632670970', 'Wala Plaza', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#dcd5c4', trim: '#c9c2b1', win: 'dark', winW: 1.4, winH: 1.4, module: 3.4,
    front: F(167), shops: true, shutters: ['#a3a5a6', '#8a8780', '#6f4a3a'], shopsClosed: 0.5,
    balcony: { floors: [1, 2], depth: 1.5, rail: 'bars', colour: '#d9d9d5', slab: '#c9c2b1' },
    roof: 'hip', roofColour: '#a0403a', pitch: 0.42, eaves: 0.6 }), [
    { sides: F(167), floors: [0, 0], skin: shopsRow('#dcd5c4', ['#a3a5a6', '#8a8780'], { closed: 0.5, glazed: 0.1, gates: ROLLER }) },
  ]),
  // South side: the CBG branch (Consolidated Bank Ghana), three storeys of white render, wide windows in dark grey
  // surrounds, a steel stair up the west side to the entrance (not drawn, nor the bank's red canopy), a flat roof.
  // ref: SV Aug 2024 (5.60946,-0.23677 h150), (5.60964,-0.23627 h195)
  bld('ob@-1836.8,-92.9', 'Consolidated Bank Ghana', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#efefec', trim: '#55585c', surrounds: true, win: 'dark', frame: '#4a4d52',
    winW: 2.2, winH: 1.4, module: 3.6, front: F(356), extra: { roof: { parapet: 1.0, coping: '#efefec' } } }),
];
