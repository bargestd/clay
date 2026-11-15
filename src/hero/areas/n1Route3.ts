// The N1, George Walker Bush Highway, frontage batch 3 (Tetteh Quarshie to Mallam, Kobina 15 Nov 2026): Akweteyman and
// Apenkwa, from the chop bar west of Wala Plaza to Opsem House by the Universal Merchant Bank, about 270 m, east to
// west. North side: the beige two-storey house behind its compound wall, the light green Vaad block with its bare
// block walls on the roof, Bari House (the green-glass market block of The Modern School) with Wawe Technologies' red
// roof behind it, the catering sheds and the long market shed of stalls, the blue glass National Investment Bank, the
// orange Heletak Food Center, the Positive Gospel church (an unfinished concrete front under a great maroon gable) by
// the footbridge, and Crop Mac. South side, along the service road: the white Calvary Christian Centre with its stone
// tower and coral portal, the shuttered two-storey under a maroon roof, the fuel station, the lock-ups with blue
// awnings, a restaurant and lounge under a brown hipped roof, and Opsem House with its orange-framed blue windows.
// Street View look-only, Aug 2024 (both carriageways and the south service road). Written from the batch file.
// Brands, logos, signboards, banners and billboards are left out; the walls under them are drawn. Several footprints
// are hidden from the road by the buildings in front; they are drawn plainly from the satellite and said so.
import { bld, glass, kernel, office, skip } from '../kit';
import type { Glass, Hex, HeroSpec, PunchedSkin, ShopsSkin, Side, SkinRule } from '../types';

const F = (deg: number, spread?: number): Side => (spread ? { facing: deg, spread } : { facing: deg });
// openings with nothing in them yet (unfinished floors): dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };
const pw = (wall: Hex, module: number, w: number, h: number, g: Glass, o: Partial<PunchedSkin> = {}): PunchedSkin =>
  ({ kind: 'punched', wall, finish: 'render', module, win: [w, h], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: g, ...o });
const shopsRow = (pier: Hex, shutters: Hex[], o: Partial<ShopsSkin> = {}): ShopsSkin =>
  ({ kind: 'shops', module: 3.4, pier, shutters, openH: 3.0, ...o });
// rules put in front of a helper's own (first match wins)
const pre = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
// the shop gate models' kind on every shops rule (src/data/worldEdits.ts SHOP_GATES: 1 roller shutter, 3 steel bar
// grille, 4 ribbed steel doors), in place of the building's by its seed
const gates = (s: HeroSpec, kind: number): HeroSpec => ({ ...s, skin: s.skin.map((r) => (r.skin.kind === 'shops' ? { ...r, skin: { ...r.skin, gates: kind } } : r)) });
// a roof on posts (a lean-to over a shop's front, a stall shelter): the open skin draws the posts
const posts = (id: string, h: number, roof: Hex, o: { module?: number; colW?: number; post?: Hex; fascia?: number } = {}): HeroSpec => ({
  id, floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module: o.module ?? 3.4, colW: o.colW ?? 0.14, colour: o.post ?? '#6e6a62', fascia: o.fascia ?? 0.25, fasciaColour: roof } }],
  roof: { parapet: 0, deck: roof },
});

export const specs: HeroSpec[] = [
  // North side, in front of Wala Plaza's yard: a kiosk of rusty corrugated sheet, patched grey and white, under a
  // nearly flat sheet roof.
  // ref: SV Aug 2024 (5.60976,-0.23674 h20), (5.60980,-0.23660 h345)
  kernel('w632670948', '', 1, '#7d4e36', '#6f5f52', { roof: 'gable', pitch: 0.08, groundH: 2.6, eaves: 0.2, wallMat: 'metal' }),
  // Wala Plaza's boys' quarters, behind the kiosk and the chop bar: hidden from the highway in every picture. Drawn as
  // the OSM tags and the satellite give it: one storey of grey sandcrete block under a grey sheet roof. Low confidence.
  // ref: SV Aug 2024 (5.60980,-0.23660 h347)
  kernel('w632670946', 'Wala Plaza Boys Quaters', 1, '#a9a49a', '#8f8f8a', { roof: 'gable', pitch: 0.15, groundH: 3.0, eaves: 0.4, wallMat: 'block' }),
  // The chop bar: grey sandcrete walls open along the front, a rusty grey corrugated roof carried out over the cooking
  // pots on timber posts.
  // ref: SV Aug 2024 (5.60980,-0.23660 h345), (5.60976,-0.23674 h20)
  bld('w632670949', 'Mama Adizaa Chop Bar', { floors: 1, groundH: 2.9, wall: '#857e72', finish: 'concrete', front: F(164), shops: F(164), shopModule: 2.6,
    shopsClosed: 0, shopsGlazed: 0, roof: 'gable', roofColour: '#7d756b', pitch: 0.1, eaves: 0.6,
    extra: { ground: { canopies: [{ sides: F(164), depth: 2.2, h: 2.5, colour: '#7d756b', slope: 0.25, finish: 'sheet', posts: true }] } } }),
  // Two storeys of beige render behind a cream compound wall with a brown gate: barred dark windows, a balcony with a
  // solid parapet across most of the first floor, a flat roof under a thick overhanging slab with a dark brown edge.
  // This Open Buildings outline fits the house's front in the pictures; the OSM outline (w632670966) is the same house
  // drawn 5 m further back.
  // ref: SV Aug 2024 (5.60976,-0.23674 h330), (5.60971,-0.23688 h330)
  bld('ob@-1867.3,1.0', '', { floors: 2, groundH: 3.3, floorH: 3.2, wall: '#c6b597', trim: '#bcab8d', win: 'dark', bars: '#3a3a3a', winW: 1.5, winH: 1.3,
    module: 3.0, front: F(176), balcony: { floors: [1, 1], depth: 1.2, rail: 'solid', colour: '#c6b597', slab: '#bcab8d' },
    extra: { roof: { parapet: 0.2, coping: '#5a4232', canopy: { overhang: 0.6, t: 0.6, colour: '#5a4232' } } } }),
  skip('w632670966', 'duplicate of the beige two-storey house drawn on the open buildings outline in front (offset outline)'),
  // Behind the beige house: not seen from the highway. The satellite shows one storey under a rust-brown sheet roof.
  // Low confidence.
  // ref: SV Aug 2024 (5.60976,-0.23674 h330)
  kernel('w632670964', 'Kingsclass Senior High School', 1, '#ddd3bf', '#7d5a45', { roof: 'hip', pitch: 0.2, groundH: 3.4, eaves: 0.5 }),
  // South side, on the service road: the Calvary Christian Centre. A tall white box (two storeys high) with a row of
  // dark strip windows over a glazed entrance, a coral concrete portal on two columns over the doors, a tower of
  // multicoloured sandstone tiles at the east end of the front standing above the roof, a thin dark coping (the CCC
  // letters left out).
  // ref: SV Aug 2024 (5.60937,-0.23710 h165)
  {
    id: 'ob@-1879.8,-108.8', name: 'Calvary Christian Centre - Apenkwa', floors: 2, groundH: 3.9, floorH: 3.4,
    skin: [
      { sides: F(355), floors: [0, 0], skin: pw('#efefec', 3.0, 1.8, 2.3, glass('dark', { lit: 'busy' }), { sill: 0.3, frame: '#35383b' }) },
      { sides: F(355), skin: pw('#efefec', 3.0, 2.4, 0.9, glass('dark'), { sill: 1.4, frame: '#35383b' }) },
      { skin: pw('#efefec', 4.5, 1.2, 1.0, glass('dark'), { sill: 1.6 }) },
    ],
    parts: [{ anchor: { side: F(355), at: 0.1, w: 2.8, d: 2.4, out: 0.3 }, floors: [0, 1], floorH: 4.6,
      skin: [{ skin: { kind: 'solid', wall: '#9f8163', finish: 'stone' } }], roof: { parapet: 0.2, coping: '#8a6f55' } }],
    ground: { canopies: [{ sides: F(355), at: 0.5, w: 7.6, depth: 2.2, h: 3.2, t: 0.55, colour: '#df7f63', posts: true }] },
    roof: { parapet: 0.5, coping: '#55585b' },
  },
  // North side: the Vaad block. Two storeys of light green render with paler green bands: golden-yellow steel grilles
  // across the ground-floor shops, barred windows and a balcony with yellow rails upstairs, a steel stair up the east
  // end (not drawn); on the roof's west half a third storey begun in bare brown sandcrete block, open to the sky.
  // ref: SV Aug 2024 (5.60971,-0.23688 h330), (5.60976,-0.23674 h330), (5.60958,-0.23730 h50)
  gates(bld('w632670951', 'Vaad Teacher Training Center', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#98c67c', trim: '#b3d796', win: 'dark', bars: '#d0a53c',
    frame: '#e8e6dc', winW: 1.6, winH: 1.4, module: 3.2, ledges: true, front: F(182), shops: true, shutters: ['#c9a23a', '#d4b04a'], shopsClosed: 0.6,
    balcony: { floors: [1, 1], every: 2, w: 2, depth: 1.2, rail: 'bars', colour: '#d0a53c', slab: '#b3d796' }, parapet: 0.3,
    extra: { parts: [{ anchor: { side: F(182), at: 0.35, w: 11, d: 9 }, floors: [2, 2], floorH: 2.4,
      skin: [{ skin: pw('#76665a', 3.5, 1.2, 1.0, HOLE, { finish: 'concrete', frame: '#76665a' }) }], roof: { parapet: 0, deck: '#8d887f' } }] } }), 3),
  // A small lock-up in the gap between the Vaad block and Bari House, under the dark brown sheet lean-to that runs along
  // the Vaad block's west front: a truck stands in front of it in every picture, so only the roof shows. Low confidence.
  // ref: SV Aug 2024 (5.60958,-0.23730 h50), (5.60965,-0.23709 h335)
  kernel('w632670958', '', 1, '#8d8f8c', '#6e5048', { roof: 'gable', pitch: 0.1, groundH: 2.7, eaves: 0.3, wallMat: 'metal' }),
  // South side: two storeys of off-white render under a maroon hipped sheet roof with deep eaves; the upper floor is
  // shops too, two grey roller shutters and an open door behind a steel balcony rail; shops below behind a stall
  // shelter (not part of the building).
  // ref: SV Aug 2024 (5.60930,-0.23732 h160), (5.60937,-0.23710 h165)
  pre(bld('ob@-1905.6,-100.9', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#e9e5da', win: 'dark', module: 3.4, front: F(350), shops: true,
    shutters: ['#9a9a95', '#6f4a3a'], shopsClosed: 0.3, balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#6d7073', slab: '#dedad0' },
    roof: 'hip', roofColour: '#6a2824', pitch: 0.25, eaves: 0.9 }), [
    { sides: F(350), floors: [1, 1], skin: shopsRow('#e9e5da', ['#8e9192', '#a3a6a6'], { closed: 0.7, glazed: 0, openH: 2.6, gates: 1 }) },
  ]),
  // Bari House, raised a step above the road: a market of open shops and stalls under a deep dark-green canopy on thin
  // posts right across the front; upstairs a cream loggia with painted panels on the west and a projecting box of
  // pale green glass in a white grid on the east (The Modern School's, its banner left out); a small room on the roof.
  // ref: SV Aug 2024 (5.60962,-0.23716 h330), (5.60965,-0.23709 h335)
  {
    id: 'w632670959', name: 'Bari House', floors: 2, groundH: 4.2, floorH: 3.4, plinth: 0.9, plinthWall: { colour: '#b9b4a8', finish: 'concrete' },
    skin: [
      { sides: F(163), floors: [0, 0], skin: shopsRow('#cfd3c8', ['#7b8a8c', '#a9a7a0'], { closed: 0.3, glazed: 0.05 }) },
      { sides: F(163), skin: pw('#e6e1d4', 3.4, 2.6, 1.8, glass('dark'), { sill: 0.6, frame: '#cfc9bb' }) },
      { skin: pw('#e6e1d4', 4.5, 1.0, 1.1, glass('dark')) },
    ],
    parts: [{ anchor: { side: F(163), at: 0.73, w: 10.5, d: 8, out: 0.4 }, floors: [1, 1], floorH: 3.6,
      skin: [{ sides: F(163), skin: { kind: 'curtain', module: 1.2, mullion: '#e6ece2', mullionW: 0.12, mullionD: 0.05, transom: 1.7,
        glass: { tint: '#a3d4b0', refl: 0.12, rooms: false, lit: 'never' } } },
        { skin: pw('#e6e1d4', 4.5, 1.0, 1.1, glass('dark')) }],
      roof: { parapet: 0.6, coping: '#2f6b55' } }],
    ground: { canopies: [{ sides: F(163), depth: 3.5, h: 3.4, t: 0.3, colour: '#2f7a5c', posts: true }] },
    roof: { parapet: 0.6, coping: '#e6e1d4', plant: [{ w: 6, d: 4, h: 2.8, at: [-6, 0], colour: '#d8d6cf' }] },
  },
  // Wawe Technologies, behind Bari House: only its brick-red roof edge shows over the market block; the satellite
  // gives a big red hipped sheet roof. Two storeys by the OSM tags. Low confidence.
  // ref: SV Aug 2024 (5.60965,-0.23709 h335)
  kernel('w632670957', 'Wawe Technologies', 2, '#d9cbb3', '#a8473a', { roof: 'hip', pitch: 0.25, groundH: 3.4, floorH: 3.1, eaves: 0.6 }),
  // The raised terrace in front of Bari House's west end: steps and stall tables under its canopy, no building.
  // ref: SV Aug 2024 (5.60962,-0.23716 h330)
  skip('w632670961', 'raised front terrace and steps with stall tables under bari house canopy, not a building'),
  // The catering sheds west of Bari House: a lean-to of grey and white sheet walls with a dark open front under a rusty
  // sheet roof (a billboard frame on its roof left out).
  // ref: SV Aug 2024 (5.60956,-0.23737 h340), (5.60962,-0.23716 h330)
  kernel('w632670926', '', 1, '#a19e96', '#7f6d5f', { roof: 'gable', pitch: 0.12, groundH: 3.0, eaves: 0.5, wallMat: 'metal' }),
  // A small kiosk shop of cream-painted walls hung with signboards (left out), a low sheet roof.
  // ref: SV Aug 2024 (5.60956,-0.23737 h340)
  kernel('ob@-1933.7,-10.6', '', 1, '#d8d2c4', '#8a7563', { roof: 'gable', pitch: 0.1, groundH: 2.8, eaves: 0.4 }),
  // Behind the kiosk among the umbrellas: a timber shed (OSM: wood walls, sheet roof), mostly hidden. Low confidence.
  // ref: SV Aug 2024 (5.60956,-0.23737 h340)
  kernel('w632670927', '', 1, '#7a5a40', '#8a6a52', { roof: 'gable', pitch: 0.12, groundH: 2.8, eaves: 0.4 }),
  // A low row of shops in terracotta-brown render, open fronts with goods and chairs, under a rusty grey corrugated
  // roof carried out over the pavement on posts.
  // ref: SV Aug 2024 (5.60956,-0.23737 h340), (5.60935,-0.23772 h345)
  bld('ob@-1940.6,-23.2', '', { floors: 1, groundH: 3.0, wall: '#8c5e45', front: F(168), shops: true, shopModule: 3.0, shopsClosed: 0.2, shutters: ['#5c4a3c', '#3f5f8c'],
    roof: 'gable', roofColour: '#8e8174', pitch: 0.1, eaves: 0.6,
    extra: { ground: { canopies: [{ sides: F(168), depth: 2.0, h: 2.7, colour: '#8e8174', slope: 0.3, finish: 'sheet', posts: true }] } } }),
  // South side: the fuel station's canopy and forecourt.
  // ref: SV Aug 2024 (5.60919,-0.23771 h165)
  skip('ob@-1951.1,-128.5', 'fuel station canopy, drawn by the stations'),
  // Bakery House, behind the market sheds: hidden from the highway in every picture; one storey of rendered block under
  // a sheet roof (OSM tags, satellite). Low confidence.
  // ref: SV Aug 2024 (5.60935,-0.23772 h345)
  kernel('w631998534', 'Bakery House', 1, '#d6cdb9', '#7d6b5c', { roof: 'hip', pitch: 0.2, groundH: 3.2, eaves: 0.5 }),
  // A shed of white-painted sheet walls with an open front of shelves under a light grey corrugated roof, behind the
  // red-brown kiosk. A container truck stands in front of it in the near pictures.
  // ref: SV Aug 2024 (5.60935,-0.23772 h345), (5.60941,-0.23789 h40)
  kernel('w670985738', '', 1, '#c9c7c0', '#9a9a95', { roof: 'gable', pitch: 0.15, groundH: 3.0, eaves: 0.5, wallMat: 'metal' }),
  // A small kiosk shop at the roadside: red-brown painted walls with a white-framed serving hatch, a low reddish sheet
  // roof.
  // ref: SV Aug 2024 (5.60935,-0.23772 h345), (5.60945,-0.23774 h0)
  kernel('ob@-1963.9,-34.2', '', 1, '#7e3e2e', '#86493a', { roof: 'gable', pitch: 0.12, groundH: 2.8, eaves: 0.5 }),
  // The long market shed: a row of stalls and lock-ups with terracotta and brown walls and blue doors, under a light
  // rusty corrugated roof that runs out over the stalls on timber posts.
  // ref: SV Aug 2024 (5.60935,-0.23772 h345), (5.60945,-0.23774 h0), (5.60941,-0.23789 h40)
  bld('w631998536', '', { floors: 1, groundH: 3.2, wall: '#8a5c48', front: F(170, 30), shops: true, shopModule: 3.0, shopsClosed: 0.15, shutters: ['#6b4a35', '#2f5c9a'],
    roof: 'gable', roofColour: '#ad977f', pitch: 0.1, eaves: 0.8,
    extra: { ground: { canopies: [{ sides: F(170, 30), depth: 3.0, h: 2.8, colour: '#a2845f', slope: 0.45, finish: 'sheet', posts: true }] } } }),
  // The National Investment Bank: four storeys of blue reflective glass in a silver grid wrapped round the faceted
  // south front, the south-east corner a rounded glass bay; the east side light blue-grey render with windows; the
  // bank's sign over the ground floor left out.
  // ref: SV Aug 2024 (5.60943,-0.23781 h335), (5.60935,-0.23772 h345), (5.60945,-0.23774 h0)
  pre(office('w670928160', 'National Investment Bank', { floors: 4, glass: glass('blue', { tint: '#4f86b8', refl: 0.6 }), mullion: '#7a8590', module: 1.5,
    groundH: 4.2, floorH: 3.5 }), [
    { floors: [0, 0], skin: pw('#dcdfe0', 3.0, 2.2, 2.6, glass('dark', { lit: 'always' }), { sill: 0.3, frame: '#5a6068' }) },
    { sides: F(181, 45), skin: { kind: 'curtain', module: 1.5, mullion: '#7a8590', mullionW: 0.05, glass: glass('blue', { tint: '#4f86b8', refl: 0.6 }) } },
    { skin: pw('#aebdcb', 3.0, 1.4, 1.4, glass('blue', { tint: '#4f86b8' }), { frame: '#d8dde2' }) },
  ]),
  // South side: a single storey of white render behind the white compound wall west of Addae House, a flat roof. (The
  // height data's 10.9 m is not this building's.) Low confidence.
  // ref: SV Aug 2024 (5.60915,-0.23789 h205), (5.60915,-0.23789 h190)
  kernel('ob@-1994.7,-134.9', '', 1, '#e6e4de', '#8d8b86', { roof: 'flat', groundH: 3.4 }),
  // Heletak Food Center: two storeys painted bright orange with red trim, the upper front a wall of blue glass in a
  // grid, shops and food stalls below under red awnings (the big signboard on the roof left out).
  // ref: SV Aug 2024 (5.60936,-0.23804 h320), (5.60943,-0.23781 h335)
  pre(bld('w631998540', 'Heletak Food Center', { floors: 2, groundH: 4.0, floorH: 3.6, wall: '#e98a2b', trim: '#b5342b', win: 'blue', winW: 1.4, winH: 1.6,
    module: 3.0, front: F(182), shops: true, shutters: ['#8a8780', '#c9c4b8'], shopsClosed: 0.2, awnings: ['#c8352e'], awningD: 1.5, parapet: 1.0 }), [
    { sides: F(182), floors: [1, 1], skin: { kind: 'curtain', module: 1.3, mullion: '#2c3f8a', glass: glass('blue', { tint: '#2f4fb0' }) } },
  ]),
  // South side: a single storey of lock-up shops in tan render with brown timber doors under blue fabric awnings, a low
  // rusty sheet roof.
  // ref: SV Aug 2024 (5.60901,-0.23837 h170)
  gates(bld('ob@-2025.7,-136.2', '', { floors: 1, groundH: 3.3, wall: '#c4a47c', front: F(353), shops: true, shopsClosed: 0.6, shopsGlazed: 0, shutters: ['#6b4a35', '#7a5640'],
    awnings: ['#2f5fa8'], roof: 'gable', roofColour: '#7d5f4c', pitch: 0.1, eaves: 0.5 }), 4),
  // The Positive Gospel International Church by the footbridge: an unfinished concrete front block, four storeys of
  // open floors between bare grey columns and slabs over a yellow-painted ground floor of shops, and behind it the hall
  // under one great maroon sheet gable with its end to the road (the satellite's roof; the Easter banner left out).
  // ref: SV Aug 2024 (5.60923,-0.23853 h25), (5.60936,-0.23804 h320)
  {
    id: 'w631998538', name: 'Positive Gospel International Church', floors: 4, groundH: 4.2, floorH: 3.4,
    skin: [
      { sides: F(174), floors: [0, 0], skin: shopsRow('#e3c35d', ['#8a8780'], { closed: 0.3, glazed: 0.5 }) },
      // the open floors: wide empty bays between the bare columns and slab edges (a punched wall, not a recessed frame,
      // so the corners stay closed where the front meets the plain sides)
      { sides: F(174, 60), skin: pw('#a39a8b', 4.5, 3.9, 2.6, HOLE, { finish: 'concrete', sill: 0.35, reveal: 0.4, frame: '#958d80', pilaster: { w: 0.45, d: 0.08, colour: '#958d80' } }) },
      { floors: [0, 0], skin: pw('#a39a8b', 4.5, 1.4, 1.4, HOLE, { finish: 'concrete' }) },
      { skin: pw('#a39a8b', 4.0, 1.6, 1.6, HOLE, { finish: 'concrete' }) },
    ],
    roof: { parapet: 0.3, coping: '#958d80', deck: '#8d887f' },
    parts: [{ anchor: { side: F(174), at: 0.5, w: 40, d: 34, out: -12 }, floors: [4, 4], floorH: 1.0,
      skin: [{ skin: { kind: 'solid', wall: '#a39a8b', finish: 'concrete' } }],
      roof: { gables: { n: 1, pitch: 0.55, colour: '#7b2f2c', finish: 'metal', overhang: 0.4 } } }],
  },
  // South side: two storeys of pale blue-grey render under a dark hipped sheet roof; the ground floor an open shop
  // front behind the green-roofed lean-to (next), the upper front hidden by a white banner (left out).
  // ref: SV Aug 2024 (5.60895,-0.23863 h175), (5.60901,-0.23837 h170)
  bld('ob@-2049.1,-141.3', '', { floors: 2, groundH: 3.4, floorH: 3.1, wall: '#d8dbd8', win: 'dark', winW: 1.3, winH: 1.3, module: 3.2, front: F(358),
    shops: true, shopsClosed: 0.2, shutters: ['#8a8780'], roof: 'hip', roofColour: '#4e4237', pitch: 0.35, eaves: 0.8 }),
  // In front of it: a green corrugated sheet roof on timber posts over a display of furniture.
  // ref: SV Aug 2024 (5.60895,-0.23863 h175)
  posts('ob@-2049.6,-133.8', 2.7, '#6f8f6a', { module: 3.0, colW: 0.12, post: '#6b5844' }),
  // North side: a small shop container of rust-red sheet behind a blue tent.
  // ref: SV Aug 2024 (5.60921,-0.23862 h320)
  kernel('ob@-2066.3,-63.6', '', 1, '#7e3a2c', '#6f5f52', { roof: 'gable', pitch: 0.08, groundH: 2.6, eaves: 0.2, wallMat: 'metal' }),
  // South side: a single storey of grey render with dark doors under a low pinkish-brown sheet roof, a grey box (an
  // upper room begun) on its roof (not drawn).
  // ref: SV Aug 2024 (5.60895,-0.23863 h175), (5.60891,-0.23885 h185)
  kernel('ob@-2070.7,-154.5', '', 1, '#b9b6af', '#a0675c', { roof: 'gable', pitch: 0.12, groundH: 3.2, eaves: 0.4 }),
  // Crop Mac: a single-storey shop of white walls with a barred front under a pale green gabled sheet roof.
  // ref: SV Aug 2024 (5.60921,-0.23862 h320)
  bld('w631998503', 'Crop Mac', { floors: 1, groundH: 3.4, wall: '#e6e3da', win: 'dark', bars: '#3a3a3a', winW: 2.0, winH: 1.6, module: 3.0, front: F(168),
    roof: 'gable', roofColour: '#5f8a5a', pitch: 0.25, eaves: 0.6 }),
  // South side: a narrow two-storey of sand-coloured render with dark windows under a flat roof slab with a dark brown
  // edge, behind a stall umbrella.
  // ref: SV Aug 2024 (5.60891,-0.23885 h185), (5.60895,-0.23863 h175)
  bld('ob@-2076.6,-154.8', '', { floors: 2, groundH: 3.3, floorH: 3.1, wall: '#bfa57e', win: 'dark', winW: 1.2, winH: 1.3, module: 3.0, front: F(4),
    extra: { roof: { parapet: 0.2, coping: '#5a4535', canopy: { overhang: 0.6, t: 0.3, colour: '#5a4535' } } } }),
  // North side: a small grey sheet booth by a gateway in the compound wall. Low confidence.
  // ref: SV Aug 2024 (5.60921,-0.23862 h320)
  kernel('ob@-2080.6,-67.8', '', 1, '#8f9294', '#8a8d8c', { roof: 'gable', pitch: 0.1, groundH: 2.7, eaves: 0.3, wallMat: 'metal' }),
  // South side: a restaurant and lounge (its sign left out) behind a black boundary wall: one storey, the east part
  // cream render with timber screens on a raised front terrace, the west part white with a dark grille door, under a
  // dark brown hipped sheet roof with deep eaves.
  // ref: SV Aug 2024 (5.60891,-0.23885 h185)
  bld('ob@-2086.5,-148.2', '', { floors: 1, groundH: 3.4, wall: '#d6c8ad', win: 'dark', frame: '#5a3f2c', winW: 1.6, winH: 1.6, sill: 0.6, module: 3.0,
    front: F(4), roof: 'hip', roofColour: '#33251e', pitch: 0.3, eaves: 0.9 }),
  // Behind the restaurant: only a slate-blue sheet roof shows over it and the car park; one storey. Low confidence.
  // ref: SV Aug 2024 (5.60891,-0.23885 h185), (5.60883,-0.23919 h165)
  kernel('ob@-2088.8,-165.2', '', 1, '#d9d4c8', '#5b6f86', { roof: 'hip', pitch: 0.2, groundH: 3.2, eaves: 0.5 }),
  // North side, behind the trees and the blue three-storey block: a cream two-storey with a sheet roof, its corner
  // only. Low confidence.
  // ref: SV Aug 2024 (5.60913,-0.23897 h340), (5.60921,-0.23862 h320)
  kernel('w633108252', '', 2, '#b8b2a6', '#8d8f8c', { roof: 'hip', pitch: 0.2, groundH: 3.2, floorH: 3.0, eaves: 0.5 }),
  // A white fabric canopy on posts in the forecourt of the blue three-storey block: a tent, not a building.
  // ref: SV Aug 2024 (5.60913,-0.23897 h340)
  skip('ob@-2109.9,-70.8', 'white fabric canopy (tent) in the forecourt of the blue block, not a building'),
  // Opsem House (its name on the parapet): three storeys of off-white render scored in panels, blue glass windows in
  // thick orange-brown frames on the front and the side, a flat roof (the bank's pylon sign in front left out).
  // ref: SV Aug 2024 (5.60883,-0.23919 h165), (5.60891,-0.23885 h185)
  pre(bld('w666785985', 'Opsem House', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#e6e4de', trim: '#c4572f', win: 'blue', frame: '#c4572f', surrounds: true,
    winW: 1.8, winH: 1.7, module: 3.2, parapet: 1.0, extra: { roof: { parapet: 1.0, coping: '#d9d6cf' } } }), [
    { skin: pw('#e6e4de', 3.2, 1.8, 1.7, glass('blue', { tint: '#3f74c4', refl: 0.55 }), { frame: '#c4572f', surround: { w: 0.18, d: 0.06, colour: '#c4572f' }, lights: 2 }) },
  ]),
];
