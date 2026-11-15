// The N1, George Walker Bush Highway, frontage batch 5 (Tetteh Quarshie to Mallam, Kobina 15 Nov 2026): Akweteyman and
// Abeka Lapaz, from House of Laine and the Access Bank branch west past the roadside kiosks and stalls of Akweteyman, the
// Delicious Hostel behind them, the long ochre shop block with its first-floor gallery, the Fraga Oil station with the
// First Atlantic Bank branch behind it, the Lapaz market strip (the unfinished frame block, the gabled shop building)
// and the Talents Resto Academy block at Lapaz junction. Most of the north side between the bank and the station is
// one-storey kiosks of timber and corrugated sheet; the south side drops away behind the road to shacks with rusty roofs.
// Street View look-only, Aug and Sept 2024 (the Talents block also Feb 2016, when it was two storeys). Written from the
// batch file. Brands, logos, signboards, billboards and painted adverts are left out; the walls under them are drawn,
// except the First Atlantic Bank's purple fascia, kept as the building's colour.
// The kiosks along the road edge were matched to their footprints by bearing from two or three panoramas each; where
// two small footprints stand one behind the other the match is not certain (said in each comment).
import { bld, glass, kernel, skip } from '../kit';
import type { Glass, Hex, HeroSpec, PunchedSkin, ShopsSkin, Side, Skin, SkinRule } from '../types';

const F = (deg: number, spread?: number): Side => (spread ? { facing: deg, spread } : { facing: deg });
// openings with nothing in them yet (unfinished floors): dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };
// breeze-block screens and solid doors read as panes of their own colour with nothing behind
const PANEL = (tint: Hex): Glass => ({ tint, refl: 0.08, rooms: false, lit: 'never' });
const pw = (wall: Hex, module: number, w: number, h: number, g: Glass, o: Partial<PunchedSkin> = {}): PunchedSkin =>
  ({ kind: 'punched', wall, finish: 'render', module, win: [w, h], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: g, ...o });
const shopsRow = (pier: Hex, shutters: Hex[], o: Partial<ShopsSkin> = {}): ShopsSkin =>
  ({ kind: 'shops', module: 3.4, pier, shutters, openH: 3.0, ...o });
// an open floor of an unfinished building: columns and slab edges in front of a deep dark recess
const openFloor = (c: Hex): Skin => ({ kind: 'frame', frame: c, finish: 'concrete', module: 4.5, colW: 0.45, colD: 0.05, slabH: 0.35, slabD: 0.05,
  recess: 3.0, infill: { kind: 'solid', wall: '#6a655d', finish: 'concrete' } });
// rules put in front of a helper's own (first match wins)
const pre = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
// a roof on posts (a stall shelter): the open skin draws the posts
const posts = (id: string, h: number, roof: Hex, o: { module?: number; colW?: number; post?: Hex; fascia?: number; fasciaColour?: Hex } = {}): HeroSpec => ({
  id, floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module: o.module ?? 3.4, colW: o.colW ?? 0.14, colour: o.post ?? '#6e6a62', fascia: o.fascia ?? 0.25, fasciaColour: o.fasciaColour ?? roof } }],
  roof: { parapet: 0, deck: roof },
});

const SHUT: Hex[] = ['#8a8780', '#3f5f8c', '#b9b3a7', '#6f4a3a'];
const RUST: Hex = '#86563d';

export const specs: HeroSpec[] = [
  // South side, facing the highway: House of Laine, three storeys (the 16.3 m of the height data takes in the roof).
  // Shops and a church's entrance between mint-green columns on the ground floor; the first floor all green glass
  // between mint-green mullions and slab bands, a small railed balcony in the middle (not drawn); the top floor still
  // bare sandcrete block with wide white breeze-block screens for windows; a slate-grey hipped sheet roof. The church's
  // and the shops' boards and the empty billboard frame in front are left out.
  // ref: SV Aug 2024 (5.60835,-0.24218 h205), (5.60833,-0.24249 h153)
  {
    id: 'w752906397', name: 'House of Laine', floors: 3, groundH: 4.0, floorH: 3.4,
    skin: [
      { sides: F(4), floors: [0, 0], skin: shopsRow('#8fcfa8', ['#8a8780', '#b9b3a7'], { openH: 3.1, closed: 0.2, glazed: 0.35 }) },
      { floors: [0, 0], skin: pw('#e4e2da', 4.5, 1.0, 1.2, glass('dark')) },
      { floors: [1, 1], skin: { kind: 'curtain', module: 1.6, mullion: '#8fcfa8', glass: glass('green'), spandrel: { h: 0.5, colour: '#8fcfa8' } } },
      { skin: pw('#a49b8b', 4.0, 2.6, 1.1, PANEL('#e8e6e0'), { finish: 'concrete', frame: '#dcd9d2', sill: 1.0 }) },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#6b737a', wall: '#a49b8b', pitch: 0.25, overhang: 0.6, roofOnly: true },
  },
  // North side, set back behind its car park: the Access Bank branch (OSM's name), two storeys of white render with wide
  // royal-blue glass windows in white frames on both floors, glazed blue doors, a grey-blue band round the parapet, a
  // flat roof. The bank's orange and lime fascia panel and its pylon sign are left out.
  // ref: SV Sept 2024 (5.60870,-0.24245 h3), (5.60870,-0.24245 h10)
  bld('w633139184', 'Access Bank', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#efefed', win: 'blue', winW: 2.4, winH: 1.6, module: 3.6, frame: '#e9e9e7',
    front: F(164, 60), extra: { roof: { parapet: 1.0, coping: '#97a3ad' } } }),
  // In the yard west of the bank, 26 m off the road: Victor Water (OSM), a small kiosk of rust-red painted sheet with a
  // door, a low sheet roof. Seen only between tyre stacks and containers. Low confidence.
  // ref: SV Sept 2024 (5.60870,-0.24245 h310)
  kernel('w633139204', 'Victor Water', 1, '#9c4a36', '#7d6656', { roof: 'gable', pitch: 0.08, groundH: 2.7, eaves: 0.3, wallMat: 'metal' }),
  // At the road edge: a kiosk of weathered grey timber planks with a purple-painted door, a flat sheet roof behind a
  // white fascia board (a clothes stall).
  // ref: SV Sept 2024 (5.60865,-0.24275 h320)
  kernel('ob@-2520.7,-143.7', '', 1, '#8e877b', '#a3a39e', { roof: 'gable', pitch: 0.06, groundH: 2.8, eaves: 0.4 }),
  // Beside it: rust-red container shops under one low rusty pitched sheet roof (a billboard on top left out).
  // ref: SV Sept 2024 (5.60866,-0.24288 h38)
  kernel('ob@-2527.8,-143.8', '', 1, '#a2472f', '#7d5a45', { roof: 'gable', pitch: 0.15, groundH: 2.8, eaves: 0.5, wallMat: 'metal' }),
  // A glazed boutique kiosk on the service road, its name on the box sign over the door: a shopfront of glass in grey
  // aluminium frames, silver panel sides, a red band under the (left out) sign box, a flat roof. The data calls it a
  // roof on posts; the street shows a closed glass kiosk.
  // ref: SV Aug 2024 (5.60846,-0.24315 h350)
  {
    id: 'w633139218', name: 'Frimpong Closet', floors: 1, groundH: 3.2,
    skin: [
      { sides: F(170), skin: { kind: 'curtain', module: 1.2, mullion: '#9ea3a8', glass: glass('clear', { lit: 'always' }) } },
      { skin: { kind: 'solid', wall: '#b9bcbf', finish: 'acp' } },
    ],
    roof: { parapet: 0.6, coping: '#c8423a' },
  },
  // 11 m behind the boutique: Crown Star Auto Works (OSM). Hidden by it; what shows over the boutique where it stands
  // is a cream single-storey wall with a flat top. Low confidence.
  // ref: SV Aug 2024 (5.60846,-0.24315 h350)
  kernel('w633139221', 'Crown Star Auto Works', 1, '#ddd3bd', '#8d8a85', { roof: 'flat', groundH: 3.0 }),
  // West of the boutique: an ochre canvas pyramid tent with a blue-purple tent in front of it, over a stall.
  // ref: SV Aug 2024 (5.60846,-0.24315 h350)
  skip('w633139216', 'canvas tents over a stall, not a building'),
  // A public toilet block (the OSM point's), 20 m off the road behind plants: one storey, its walls hidden by banana
  // plants and shrubs, a teal-green fascia board along the front (its words left out), a low grey sheet roof, black
  // water tanks up on a steel stand. The walls are drawn plain render with small high windows.
  // ref: SV Aug 2024 (5.60843,-0.24336 h338), (5.60843,-0.24336 h335)
  bld('w633139214', '', { floors: 1, groundH: 3.0, wall: '#cfcac0', win: 'dark', winW: 0.8, winH: 0.6, sill: 1.7, module: 3.0, front: F(179),
    extra: { roof: { parapet: 0.7, coping: '#2f8a7a', plant: [{ w: 2.0, d: 2.0, h: 1.8, colour: '#262729' }] } } }),
  // Along the road edge west of the toilet, behind a hedge: low lean-to rooms with faded teal walls and grey-green sheet
  // roofs, a black tank on a stand behind. One storey, not the unfinished block the type guess took it for.
  // Low confidence on the walls (hidden by the hedge).
  // ref: SV Aug 2024 (5.60843,-0.24336 h338)
  kernel('ob@-2599.1,-154.5', '', 1, '#5f9e93', '#8f9a96', { roof: 'hip', pitch: 0.12, groundH: 2.7, eaves: 0.4 }),
  // Behind those rooms: a drinking spot (the OSM point's) under grey-blue corrugated roofs with satellite dishes, one
  // storey. Only the roofs show over the hedge. Low confidence.
  // ref: SV Aug 2024 (5.60843,-0.24336 h338)
  kernel('w633496963', '', 1, '#d2ccbf', '#7f8a93', { roof: 'hip', pitch: 0.12, groundH: 3.0, eaves: 0.5 }),
  // At the road edge: an open stall of timber posts under a blue tarpaulin roof (empty in the picture).
  // ref: SV Aug 2024 (5.60838,-0.24370 h0), (5.60838,-0.24370 h345)
  posts('w750275433', 2.6, '#2f5fae', { module: 2.2, colW: 0.12, post: '#6b5844', fascia: 0.2 }),
  // 22 m back, behind the kiosks and under the big tree: a one-storey shop under a grey sheet roof (the satellite). Not
  // seen from the road. Low confidence.
  // ref: SV Aug 2024 (5.60838,-0.24370 h0) (hidden behind the kiosks)
  kernel('w633496980', '', 1, '#d6cfc0', '#8c8c88', { roof: 'hip', pitch: 0.15, groundH: 3.0 }),
  // Next to it, 23 m back: Keteke (OSM), the same, one storey under a grey sheet roof. Not seen from the road. Low
  // confidence.
  // ref: SV Aug 2024 (5.60837,-0.24376 h355) (hidden behind the kiosks)
  kernel('w633496981', 'Keteke', 1, '#d6cfc0', '#8c8c88', { roof: 'hip', pitch: 0.15, groundH: 3.0 }),
  // At the road edge: a kiosk of grey-blue painted block under a grey sheet roof, a blue fabric awning over its open
  // front (a food stand).
  // ref: SV Aug 2024 (5.60837,-0.24376 h355), (5.60838,-0.24370 h0)
  bld('ob@-2629.5,-160.2', '', { floors: 1, groundH: 2.9, wall: '#8995a3', front: F(185), shops: true, shopModule: 2.2, shutters: ['#8a8780'], shopsClosed: 0.2,
    awnings: ['#2f5fae'], awningD: 1.6, parapet: 0.3 }),
  // Insha Allahu Special (OSM), a small timber kiosk just behind and west of the food stand: ochre-painted planks, a
  // pink-red awning, a low sheet roof. Which of the two tiny kiosks here is which is not certain. Low confidence.
  // ref: SV Aug 2024 (5.60837,-0.24376 h355)
  bld('w633496966', 'Insha Allahu Special', { floors: 1, groundH: 2.7, wall: '#c9a25a', front: F(174), shops: true, shopModule: 2.4, shutters: ['#8a6e4e'],
    shopsClosed: 0.1, awnings: ['#cf5f5a'], awningD: 1.2, parapet: 0.2 }),
  // South side, below the road where the ground falls away: a low shack with mauve-pink walls and a rusty sheet roof (a
  // pub's yard and a raised timber deck with a gazebo in front of it, not drawn).
  // ref: SV Aug 2024 (5.60816,-0.24359 h220), (5.60812,-0.24388 h175)
  kernel('ob@-2634.8,-233.4', '', 1, '#c79aa5', RUST, { roof: 'gable', pitch: 0.15, groundH: 2.8, eaves: 0.4 }),
  // North side at the road edge: a shed of brown timber planks under a low grey-brown pyramid roof, with an open
  // shelter under a grey tarpaulin on its east.
  // ref: SV Aug 2024 (5.60837,-0.24376 h345)
  kernel('ob@-2637.4,-161.3', '', 1, '#6f5643', '#857c70', { roof: 'hip', pitch: 0.2, groundH: 2.6, eaves: 0.5 }),
  // Behind the timber shed: a small kiosk of green-painted planks under a grey sheet roof. Low confidence on which
  // footprint it is.
  // ref: SV Aug 2024 (5.60837,-0.24376 h345)
  kernel('w750275414', '', 1, '#3f8a55', '#8b8d8a', { roof: 'gable', pitch: 0.1, groundH: 2.5, eaves: 0.3 }),
  // South side, further down the slope: a low shack of grey-white walls under a rusty sheet roof. Low confidence.
  // ref: SV Aug 2024 (5.60816,-0.24359 h220)
  kernel('ob@-2638.1,-242.4', '', 1, '#cbc7bf', RUST, { roof: 'gable', pitch: 0.15, groundH: 2.8, eaves: 0.4 }),
  // 45 m back behind the kiosks, its narrow end to the highway: the Delicious Hostel (the OSM point's; its rooftop sign,
  // left out, offers a hotel and restaurant), three storeys of charcoal-grey render with small white-framed windows and
  // an orange-red parapet band, a flat roof. Three storeys, not the one of the data.
  // ref: SV Aug 2024 (5.60836,-0.24383 h350)
  bld('w633496983', 'Delicious Hostel', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#55585c', trim: '#d0532f', win: 'dark', frame: '#f0f0ee', winW: 1.0, winH: 1.2,
    module: 3.0, front: F(159, 60), parapet: 0.9 }),
  // Ayisha (the OSM point's), 18 m back behind a yard of parked excavators: one storey of cream-white walls under a grey
  // corrugated hipped roof; only the roof and the top of the walls show.
  // ref: SV Aug 2024 (5.60836,-0.24383 h350), (5.60836,-0.24383 h355)
  kernel('w633496978', '', 1, '#ddd6c6', '#8f918e', { roof: 'hip', pitch: 0.18, groundH: 3.0, eaves: 0.5 }),
  // West of the excavator yard: a low shed of cream-grey walls and a door under a dark grey sheet roof.
  // ref: SV Aug 2024 (5.60836,-0.24383 h355)
  kernel('w633496977', '', 1, '#cfc9bb', '#6d6e6c', { roof: 'gable', pitch: 0.15, groundH: 2.8, eaves: 0.4 }),
  // Maphi Enterprise (OSM), a mobile money kiosk: a small box of pale yellow-green painted planks covered in posters (left
  // out), a low sheet roof.
  // ref: SV Aug 2024 (5.60832,-0.24408 h0)
  kernel('w750275402', 'Maphi Enterprise', 1, '#c9cc8c', '#8d8f8b', { roof: 'gable', pitch: 0.1, groundH: 2.5, eaves: 0.3 }),
  // Behind the roadside kiosks: a cluster of timber stalls and sheet rooms (an open stall of timber and wire mesh at its
  // front) under low rusty-grey sheet roofs, one storey.
  // ref: SV Aug 2024 (5.60832,-0.24408 h0), (5.60832,-0.24408 h355)
  kernel('w633496972', '', 1, '#7a6a58', '#8a7b6c', { roof: 'hip', pitch: 0.12, groundH: 2.7, eaves: 0.4 }),
  // At the road edge: a dark grey corrugated sheet kiosk.
  // ref: SV Aug 2024 (5.60832,-0.24408 h0)
  kernel('w633496968', '', 1, '#5d6266', '#8b8d8c', { roof: 'gable', pitch: 0.1, groundH: 2.5, eaves: 0.3, wallMat: 'metal' }),
  // A kiosk of grey-silver corrugated sheet with clothes hung across its open front (a key-cutting sign on top, left
  // out), a low sheet roof.
  // ref: SV Aug 2024 (5.60832,-0.24408 h335), (5.60832,-0.24408 h0)
  kernel('w633496969', '', 1, '#a7aaac', '#8e8f8d', { roof: 'gable', pitch: 0.1, groundH: 2.7, eaves: 0.3, wallMat: 'metal' }),
  // West of it: a small kiosk with a dark blue door and plank walls under a rusty corrugated roof.
  // ref: SV Aug 2024 (5.60832,-0.24408 h335)
  kernel('w633496967', '', 1, '#5a6b80', RUST, { roof: 'gable', pitch: 0.12, groundH: 2.6, eaves: 0.3 }),
  // Further west at the road edge: a shed of grey corrugated sheet walls under a grey sheet roof.
  // ref: SV Aug 2024 (5.60832,-0.24408 h335)
  kernel('ob@-2692.0,-161.1', '', 1, '#9a9d9e', '#878a89', { roof: 'gable', pitch: 0.1, groundH: 2.6, eaves: 0.3, wallMat: 'metal' }),
  // A long two-storey shop block at the side lane: ochre-yellow render, a first-floor gallery right across the front
  // with dark brown steel railings, doors and white-framed windows behind it, shops below under blue awnings (a few
  // green), a low green sheet roof hipped at both ends. Its boards and the urinal sign on the lane wall are left out.
  // ref: SV Aug 2024 (5.60826,-0.24453 h345), Sept 2024 (5.60843,-0.24474 h15)
  bld('w632858877', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#dcbc6e', trim: '#d4b468', win: 'dark', frame: '#efede6', winW: 1.3, winH: 1.9, sill: 0.3,
    module: 3.4, front: F(169), shops: true, shutters: SHUT, shopsClosed: 0.25, awnings: ['#2f62b0', '#3a6cc0', '#4a8a5a'],
    balcony: { floors: [1, 1], depth: 1.5, rail: 'bars', colour: '#5b3b2c', slab: '#d4b468' }, roof: 'hip', roofColour: '#5d8b57', pitch: 0.2, eaves: 0.6 }),
  // The Fraga Oil station's canopy.
  // ref: SV Aug 2024 (5.60822,-0.24472 h330)
  skip('w631672471', 'fuel station canopy, drawn by the stations'),
  // Behind the station's canopy: a long single-storey block, the First Atlantic Bank branch at its west end and a
  // pharmacy at its east end. White render, a deep purple fascia band round the top (the bank's colour, kept; its name
  // and logo left out), wide blue-glazed windows and doors, a blue fabric awning over the bank's door, a flat roof.
  // ref: SV Aug 2024 (5.60815,-0.24511 h10), (5.60815,-0.24511 h30), (5.60822,-0.24472 h318)
  {
    id: 'w631672472', name: '', floors: 1, groundH: 4.2,
    skin: [
      { sides: F(160, 60), skin: pw('#eeeeec', 3.2, 2.2, 2.3, glass('blue', { tint: '#2d4f8f', lit: 'always' }), { sill: 0.3, frame: '#d9dadb' }) },
      { skin: pw('#eeeeec', 4.5, 1.0, 1.2, glass('dark')) },
    ],
    ground: { canopies: [{ sides: F(160), at: 0.5, w: 4, depth: 1.6, h: 2.9, colour: '#2f63b0', slope: 0.5, finish: 'fabric' }] },
    roof: { parapet: 1.1, coping: '#5b2e83' },
  },
  // Behind the market umbrellas, 40 m off the road: Mommy's Kitchen (the OSM point's), low chop-bar sheds of timber
  // and sheet under rusty roofs. Only the roofs show over the umbrellas. Low confidence.
  // ref: SV Aug 2024 (5.60810,-0.24534 h15)
  kernel('w632858884', '', 1, '#8f7a62', RUST, { roof: 'gable', pitch: 0.12, groundH: 2.6, eaves: 0.4 }),
  // Its neighbour, the same. Low confidence.
  // ref: SV Aug 2024 (5.60810,-0.24534 h15)
  kernel('w632858885', '', 1, '#8f7a62', RUST, { roof: 'gable', pitch: 0.12, groundH: 2.6, eaves: 0.4 }),
  // Behind the market's sheet fence: an unfinished two-storey block. Dark weathered lock-ups on the ground floor under a
  // rusty sheet lean-to; the first floor an open concrete frame of bare columns under the roof slab, starter bars
  // sticking up from it (not drawn). Two storeys, not a finished residence.
  // ref: SV Aug 2024 (5.60807,-0.24544 h332), (5.60807,-0.24544 h345), (5.60798,-0.24580 h15)
  {
    id: 'w631672470', name: '', floors: 2, groundH: 3.8, floorH: 3.4,
    skin: [
      { floors: [1, 1], skin: openFloor('#a29b8f') },
      { sides: F(172), floors: [0, 0], skin: shopsRow('#8f8a82', ['#5f5d5a', '#7a6f63', '#8a8780'], { closed: 0.6, glazed: 0.05 }) },
      { skin: pw('#8f8a82', 4.5, 1.0, 1.0, HOLE, { finish: 'concrete' }) },
    ],
    ground: { canopies: [{ sides: F(172), depth: 2.2, h: 3.5, colour: RUST, slope: 0.5, finish: 'sheet' }] },
    roof: { parapet: 0.15, coping: '#a29b8f', deck: '#8d887f' },
  },
  // Between the unfinished block and the gabled building: two storeys of white render, shops below (a grey roller
  // shutter, an open shop hung with pots), the upper floor a long band of dark slatted windows, a flat roof.
  // ref: SV Aug 2024 (5.60798,-0.24580 h15)
  bld('ob@-2850.1,-193.5', '', { floors: 2, groundH: 3.6, floorH: 3.0, wall: '#e9e8e3', win: 'louvre', frame: '#8a8178', winW: 3.0, winH: 0.9, sill: 1.0, module: 3.4,
    front: F(177), shops: true, shutters: ['#9c9e9f', '#8a8780'], parapet: 0.5 }),
  // Its gable end to the highway: two storeys of pale grey render, plywood-boarded shops under a grey sheet lean-to,
  // the upper front covered by a betting shop's board (left out, the wall under it drawn), a steep old grey corrugated
  // gabled roof, the gable clad in grey sheet over a band of timber slats.
  // ref: SV Aug 2024 (5.60798,-0.24580 h348), (5.60798,-0.24580 h340)
  bld('w632858891', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#d6d1c6', win: 'dark', frame: '#6b5a48', winW: 1.2, winH: 1.2, module: 3.4, front: F(178),
    shops: true, shutters: ['#8b7356', '#9c9e9f'], shopsClosed: 0.7, gables: { n: 1, pitch: 0.45, colour: '#7d807e', along: true, ends: '#b9bab5', overhang: 0.5 },
    extra: { ground: { canopies: [{ sides: F(178), depth: 1.8, h: 3.5, colour: '#8e918f', slope: 0.4, finish: 'sheet' }] } } }),
  // West of the gabled building, by a market umbrella: a small kiosk of cream-painted planks under a grey sheet roof.
  // Low confidence.
  // ref: SV Aug 2024 (5.60798,-0.24580 h340)
  kernel('w632858890', '', 1, '#c9b48a', '#8a8b88', { roof: 'gable', pitch: 0.1, groundH: 2.6, eaves: 0.3 }),
  // South side at Lapaz junction: the Talents Resto Academy block (its name across the front on a board, left out with
  // the betting and pharmacy boards). Three storeys: salmon-pink render with shops (a pharmacy) on the ground floor and
  // railed balconies on the first, the top floor painted pale blue-grey with dark windows, a dark brown hipped sheet
  // roof with deep eaves. In Feb 2016 it was two storeys under a flat roof; drawn as in Aug 2024.
  // ref: SV Aug 2024 (5.60794,-0.24598 h197), Feb 2016 (5.60775,-0.24582 h217)
  pre(bld('w638112192', 'Talents Resto Academy', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#d8a291', win: 'dark', frame: '#e8e6e0', winW: 1.4, winH: 1.4,
    module: 3.2, front: F(4, 60), shops: true, shutters: SHUT,
    balcony: { floors: [1, 1], every: 2, depth: 1.2, rail: 'bars', colour: '#4a4d50', slab: '#cf9a88' }, roof: 'hip', roofColour: '#5a4236', pitch: 0.3, eaves: 0.8 }), [
    { sides: F(4, 60), floors: [2, 2], skin: pw('#a9b8c6', 3.2, 1.4, 1.4, glass('dark'), { frame: '#e8e6e0' }) },
    { floors: [2, 2], skin: pw('#a9b8c6', 4.5, 1.0, 1.2, glass('dark')) },
  ]),
];
