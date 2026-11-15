// The N1, George Walker Bush Highway, frontage batch 6 (Tetteh Quarshie to Mallam, Kobina 15 Nov 2026): Lapaz, from
// the Lapaz Community Senior High School by the Lapaz junction west through the Lapaz market and lorry park, the Stanbic
// Bank corner, the shop blocks either side of the Abeka Road junction (the Las Palmas Food Centre in its black and white
// checkerboard tiles, the arched three-storey with the minaret, Papaye, Meacham House with its masts, the Ecobank block),
// the old balconied block and the trotro station, to Justorch Plaza and the houses past it. Most of the frontage is
// market: stalls, umbrellas and kiosks in front of two- and three-storey blocks that stand 20 to 40 m back; several
// footprints the height data takes for one storey carry two (the Cheezzy Pizza row, the market block by Lapaz Street
// Market), and several it takes for two or three are low sheds under the stalls.
// Street View look-only, Aug and Sept 2024 (overcast: colours lifted to a sunlit read). South of the highway the
// westbound carriageway has only Feb 2016 here, so the south side is seen across the road from the eastbound one, 50 to
// 100 m off; those buildings are drawn from that distance and say so. Written from the batch file. Brands, logos,
// signboards, billboards and painted adverts are left out and the walls under them drawn, except where a building is
// known by its paint (Papaye's yellow and red, the Stanbic branch's blue fascia band).
import { bld, glass, kernel, skip } from '../kit';
import type { Glass, Hex, HeroSpec, PunchedSkin, ShopsSkin, Side, Skin, SkinRule } from '../types';

const F = (deg: number, spread?: number): Side => (spread ? { facing: deg, spread } : { facing: deg });
// openings with nothing in them yet (unfinished floors): dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };
const pw = (wall: Hex, module: number, w: number, h: number, g: Glass, o: Partial<PunchedSkin> = {}): PunchedSkin =>
  ({ kind: 'punched', wall, finish: 'render', module, win: [w, h], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: g, ...o });
const shopsRow = (pier: Hex, shutters: Hex[], o: Partial<ShopsSkin> = {}): ShopsSkin =>
  ({ kind: 'shops', module: 3.4, pier, shutters, openH: 3.0, ...o });
// rules put in front of a helper's own (first match wins), and the helper's windows turned into empty openings
const pre = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
const holes = (s: HeroSpec): HeroSpec => ({ ...s, skin: s.skin.map((r) => (r.skin.kind === 'punched' ? { ...r, skin: { ...r.skin, glass: HOLE } } : r)) });
// black and white checkerboard tiles (the kit's mosaic picks each cell's colour by hash, so the squares fall at random,
// not in a strict checker)
const CHECK: Hex[] = ['#1c1c1e', '#ebebe8'];
const checker = (module: number, rows: number): Skin => ({ kind: 'mosaic', module, rows, colours: CHECK, finish: 'tile' });

const SHUT: Hex[] = ['#8a8780', '#3f5f8c', '#b9b3a7', '#6f4a3a'];
const RUST: Hex = '#86563d';

export const specs: HeroSpec[] = [
  // North side at the Lapaz junction, behind a row of single-storey shops and the market stalls: three storeys, its
  // name across the front on a board (left out; OSM still has it as 1st Grade Institute). Salmon-pink render, the window
  // bays painted green between pink piers and sill bands, wide dark sliding windows, a brown sheet roof hipped low with
  // deep eaves; the east end pink with one window a floor.
  // ref: SV Sept 2024 (5.60809,-0.24605 h329), (5.60809,-0.24605 h330), Aug 2024 (5.60778,-0.24653 h23)
  pre(bld('w632872034', 'Lapaz Community Senior High School', { floors: 3, groundH: 3.4, floorH: 3.2, wall: '#d6a898', win: 'dark', frame: '#3a3a36', winW: 2.2,
    winH: 1.4, module: 3.6, front: F(186), roof: 'hip', roofColour: '#5a4032', pitch: 0.15, eaves: 0.9 }), [
    { sides: F(186), skin: { kind: 'frame', frame: '#d6a898', finish: 'render', module: 3.6, colW: 0.6, colD: 0.1, slabH: 1.0, slabD: 0.06, recess: 0.15,
      infill: pw('#7fa04a', 3.6, 2.4, 1.4, glass('dark'), { frame: '#3a3a36', sill: 0.45 }) } },
  ]),
  // Behind the market umbrellas at the road edge: low kiosks, one of blue-painted boards, under grey corrugated sheet.
  // Only their roofs show between the umbrellas (the near picture is blocked by a concrete pump). Low confidence.
  // ref: SV Aug 2024 (5.60778,-0.24653 h23), (5.60778,-0.24653 h36)
  kernel('ob@-2925.5,-211.8', '', 1, '#5f7c99', '#8c8f8e', { roof: 'gable', pitch: 0.1, groundH: 2.7, eaves: 0.4 }),
  // South side, at the edge of the lorry park: a long tan canvas tent and a maroon one over stalls (tents here in 2016
  // too), not a building.
  // ref: SV Aug 2024 (5.60775,-0.24663 h188), Feb 2016 (5.60743,-0.24679 h114)
  skip('ob@-2951.4,-289.3', 'canvas tents over stalls at the lorry park edge, not a building'),
  // North side, behind the shop row and a billboard frame: a two-storey house clad in beige stone-pattern tiles, dark
  // windows upstairs, white burglar bars on the ground floor, a light grey hipped sheet roof. Matched to the footprint by
  // bearing only. Medium-low confidence.
  // ref: SV Aug 2024 (5.60780,-0.24645 h326)
  pre(bld('ob@-2953.7,-199.9', '', { floors: 2, groundH: 3.2, floorH: 3.0, wall: '#cbbba3', finish: 'stone', win: 'dark', frame: '#3a3a36', winW: 1.2, winH: 1.3,
    module: 3.0, front: F(179), roof: 'hip', roofColour: '#9a968c', pitch: 0.25, eaves: 0.6 }), [
    { sides: F(179), floors: [0, 0], skin: pw('#cbbba3', 3.0, 1.2, 1.3, glass('dark'), { finish: 'stone', frame: '#3a3a36', bars: '#e8e8e4' }) },
  ]),
  // South side, 60 m off across the lorry park: a two-storey house of beige render under a cornflower-blue hipped sheet
  // roof (the satellite shows the blue roof on this outline), its ground floor hidden by the stalls. Two storeys, not the
  // one of the data.
  // ref: SV Aug 2024 (5.60775,-0.24663 h188)
  bld('ob@-2955.6,-316.6', '', { floors: 2, groundH: 3.2, floorH: 3.0, wall: '#cfc6ad', win: 'dark', frame: '#4a4a46', winW: 1.2, winH: 1.3, module: 3.0,
    front: F(13), roof: 'hip', roofColour: '#7f98c0', pitch: 0.3, eaves: 0.6 }),
  // Beside it, behind the maroon stall canvas: a low single-storey row under a rusty sheet roof, mostly hidden.
  // Low confidence.
  // ref: SV Aug 2024 (5.60775,-0.24663 h188)
  kernel('ob@-2967.2,-313.0', '', 1, '#cbbfa8', '#8a6a55', { roof: 'gable', pitch: 0.12, groundH: 3.0, eaves: 0.5 }),
  // South side, 80 m back behind the lorry park: a cream two-storey house with dark windows under an overhanging flat
  // roof slab. (The satellite shows a red roof on this outline; Street View shows the slab.) Medium-low confidence.
  // ref: SV Aug 2024 (5.60763,-0.24697 h174), (5.60763,-0.24697 h178)
  bld('ob@-2975.9,-347.7', '', { floors: 2, groundH: 3.4, floorH: 3.1, wall: '#d9d2bc', win: 'dark', winW: 1.4, winH: 1.3, module: 3.2, front: F(16),
    extra: { roof: { parapet: 0.3, coping: '#d0c9b3', canopy: { overhang: 0.8, t: 0.3, colour: '#d6cfb9' } } } }),
  // North side, behind the market umbrellas (Miloo's Pub, the map's point; its name left out as not seen): a single
  // storey under a low grey-green sheet roof, only the roof showing. One storey, not the two of the data. Low confidence.
  // ref: SV Aug 2024 (5.60771,-0.24673 h333), (5.60771,-0.24673 h345)
  kernel('ob@-2977.8,-219.3', '', 1, '#9a9488', '#6f7a72', { roof: 'hip', pitch: 0.12, groundH: 3.2, eaves: 0.5 }),
  // South side, behind the Stanbic branch: a two-storey with white walls under a terracotta hipped sheet roof; only the
  // roof and the top of the walls show. Low confidence.
  // ref: SV Aug 2024 (5.60763,-0.24697 h174), (5.60763,-0.24697 h178)
  bld('ob@-2985.7,-348.0', '', { floors: 2, groundH: 3.4, floorH: 3.1, wall: '#e8e6df', win: 'dark', winW: 1.2, winH: 1.3, module: 3.2, front: F(16),
    roof: 'hip', roofColour: '#b5634f', pitch: 0.3, eaves: 0.6 }),
  // South side, facing the highway across the lorry park: the Stanbic Bank branch's front block, two storeys of white
  // render with big windows on the ground floor, the bank's royal-blue fascia band right across the top (the bank's
  // colour, kept; its name and logo left out), a flat roof.
  // ref: SV Aug 2024 (5.60763,-0.24697 h178), (5.60763,-0.24697 h174), (5.60763,-0.24697 h192)
  {
    id: 'ob@-2990.5,-325.2', name: '', floors: 2, groundH: 4.0, floorH: 3.0,
    skin: [
      { sides: F(13), floors: [0, 0], skin: pw('#ebe8e0', 3.2, 2.2, 2.2, glass('clear', { lit: 'always' }), { sill: 0.5, frame: '#c9cbcc' }) },
      { sides: F(13), skin: pw('#ebe8e0', 3.2, 1.4, 1.2, glass('dark'), { frame: '#c9cbcc' }) },
      { skin: pw('#ebe8e0', 4.5, 1.0, 1.1, glass('dark')) },
    ],
    roof: { parapet: 0, crown: { h: 1.4, skin: { kind: 'solid', wall: '#2c3d8c', finish: 'acp' } } },
  },
  // Behind the Stanbic front block: three storeys of white render under a terracotta hipped sheet roof; its top floor and
  // roof show over the front block. Medium-low confidence.
  // ref: SV Aug 2024 (5.60763,-0.24697 h178), (5.60763,-0.24697 h192)
  bld('ob@-2994.7,-342.2', '', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#e8e6df', win: 'dark', winW: 1.2, winH: 1.3, module: 3.0, front: F(15),
    roof: 'hip', roofColour: '#b5634f', pitch: 0.3, eaves: 0.6 }),
  // South side, its narrow end to the highway: three storeys of grey-blue render with white-framed windows, a bank's
  // glazed front on the ground floor under a red-brown sign band (the band and sign left out), a light grey hipped sheet
  // roof.
  // ref: SV Aug 2024 (5.60763,-0.24697 h192), (5.60744,-0.24748 h165)
  bld('ob@-3004.4,-340.9', '', { floors: 3, groundH: 3.8, floorH: 3.1, wall: '#a3a6a9', win: 'dark', frame: '#e6e6e2', winW: 1.3, winH: 1.3, module: 3.0,
    shops: F(6), shutters: ['#9a9ca0'], shopsGlazed: 0.6, shopsClosed: 0.1, roof: 'hip', roofColour: '#8e928f', pitch: 0.2, eaves: 0.6 }),
  // South side: a long three-storey of cream render, shops under signboards on the ground floor (a forex bureau, a
  // pharmacy; their boards left out), big clear windows in white frames on the first floor, fewer blue-glass windows on
  // the second, a grey hipped sheet roof with eaves.
  // ref: SV Aug 2024 (5.60744,-0.24748 h165), (5.60763,-0.24697 h192), (5.60753,-0.24724 h200)
  pre(bld('ob@-3024.0,-349.7', '', { floors: 3, groundH: 4.0, floorH: 3.2, wall: '#e2cfa6', win: 'blue', frame: '#efede8', winW: 1.3, winH: 1.4, module: 4.2,
    front: F(356), shops: F(356), shutters: SHUT, roof: 'hip', roofColour: '#8e8c8a', pitch: 0.22, eaves: 0.7 }), [
    { sides: F(356), floors: [1, 1], skin: pw('#e2cfa6', 3.4, 2.4, 1.6, glass('clear'), { frame: '#efede8', sill: 0.7 }) },
  ]),
  // Behind the single-storey shops at the road edge: a two-storey block, only its top showing over them. Low confidence.
  // ref: SV Aug 2024 (5.60744,-0.24748 h165), (5.60753,-0.24724 h210)
  kernel('ob@-3043.3,-341.3', '', 2, '#c9bba3', '#8a8780', { roof: 'flat', groundH: 3.4, floorH: 3.0 }),
  // At the road edge: a single-storey row of shops under signboards (left out), open fronts and shutters, a flat roof.
  // ref: SV Aug 2024 (5.60744,-0.24748 h165), (5.60753,-0.24724 h200)
  bld('ob@-3048.9,-333.3', '', { floors: 1, groundH: 3.6, wall: '#d8d0c0', front: F(344), shops: true, shutters: SHUT, shopsClosed: 0.2, parapet: 0.4 }),
  // South side: a 49 m row of two-storey shops (one storey in the data): shops on the ground floor (a chemist, a pizza
  // place), the upper floor windows in white frames between signboards, pale pink render (peach at the west end), a flat
  // roof behind a parapet. The pizza place's magenta paint and yellow frame at the east end are its livery, left out.
  // ref: SV Aug 2024 (5.60725,-0.24789 h192), (5.60725,-0.24789 h195), Sept 2024 (5.60720,-0.24833 h180)
  bld('ob@-3105.5,-374.0', '', { floors: 2, groundH: 4.2, floorH: 3.6, wall: '#d8b6b4', win: 'dark', frame: '#efede8', winW: 1.6, winH: 1.5, module: 3.4,
    front: F(333), shops: true, shutters: SHUT, shopsGlazed: 0.3, parapet: 1.0 }),
  // North side by Lapaz Street Market: two storeys of dusty beige-pink render, blue roller shutters and a blue awning on
  // the ground floor, two windows upstairs, a low hipped roof. Two storeys, not the one of the data.
  // ref: SV Sept 2024 (5.60739,-0.24791 h330)
  bld('ob@-3108.4,-276.2', '', { floors: 2, groundH: 3.6, floorH: 3.1, wall: '#dcc0a8', win: 'dark', frame: '#6a6e72', winW: 1.2, winH: 1.3, module: 3.4,
    front: F(161), shops: true, shutters: ['#2f5f9e', '#3a6aa8'], shopsClosed: 0.6, awnings: ['#2f62b0'], roof: 'hip', roofColour: '#7d7468', pitch: 0.2,
    eaves: 0.6 }),
  // Behind the two-storey shop row: hidden by it from the highway (the glass pharmacy block that shows over the row stands
  // further back). A plain single storey. Low confidence.
  // ref: SV Sept 2024 (5.60720,-0.24833 h180), Aug 2024 (5.60725,-0.24789 h192)
  kernel('ob@-3116.4,-393.5', '', 1, '#d2c6b2', '#8a8780', { roof: 'hip', pitch: 0.15, groundH: 3.2 }),
  // At the road edge: a stall shed of dark boards under a rust-red sheet lean-to.
  // ref: SV Sept 2024 (5.60720,-0.24833 h180), (5.60720,-0.24833 h190)
  kernel('ob@-3138.2,-373.4', '', 1, '#6f5a48', '#8a4f3a', { roof: 'gable', pitch: 0.12, groundH: 2.6, eaves: 0.5 }),
  // 40 m back behind the stall shed: an unfinished two-storey of bare grey-brown blockwork with empty openings, solar
  // panels on a steel frame over its roof. Low confidence.
  // ref: SV Sept 2024 (5.60720,-0.24833 h180)
  holes(bld('ob@-3139.8,-419.4', '', { floors: 2, groundH: 3.4, floorH: 3.0, wall: '#9d8c71', finish: 'concrete', win: 'dark', winW: 1.2, winH: 1.2, module: 3.4,
    front: F(20), extra: { roof: { parapet: 0.6, coping: '#9d8c71', deck: '#8d887f', solar: { rows: 2, cols: 6 } } } })),
  // South side at the Abeka Road junction: four storeys of beige-pink render, grid windows in white frames on the three
  // upper floors, a bank's dark glazed front under blue sign bands on the ground floor (the boards left out), a flat roof.
  // ref: SV Sept 2024 (5.60696,-0.24885 h186), (5.60696,-0.24885 h195)
  bld('ob@-3189.8,-437.8', '', { floors: 4, groundH: 3.8, floorH: 3.2, wall: '#d6c8b4', trim: '#cdbfab', ledges: true, win: 'dark', frame: '#efede8', winW: 1.6,
    winH: 1.5, module: 3.2, front: F(14), shops: F(14), shutters: ['#9a9ca0'], shopsGlazed: 0.6, shopsClosed: 0.1, parapet: 0.8 }),
  // North side, behind the arched block's east end (its outline overlaps the block's notch): hidden from the highway. A
  // plain two-storey. Low confidence.
  // ref: SV Sept 2024 (5.60708,-0.24859 h325)
  kernel('ob@-3190.2,-288.4', '', 2, '#e0cdb0', '#8a8780', { roof: 'flat', groundH: 3.4, floorH: 3.1 }),
  // North side: three storeys of sandy peach render. A supermarket and shops behind grey roller shutters on the ground
  // floor, windows between signboards on the first, pointed-arch windows in cream surrounds on the second, and at the
  // east end of the front a slender cream minaret with a small dome rising a storey over the flat roof (drawn as a square
  // turret with a steep pyramid cap).
  // ref: SV Sept 2024 (5.60708,-0.24859 h318), (5.60708,-0.24859 h325)
  {
    id: 'w687776430', name: '', floors: 3, groundH: 4.2, floorH: 3.3,
    skin: [
      { sides: F(163), floors: [0, 0], skin: shopsRow('#e2c39c', ['#b9bcbf', '#9a9ca0', '#d0d2d2'], { closed: 0.6, glazed: 0.15 }) },
      { sides: F(163), floors: [2, 2], skin: pw('#e2c39c', 3.0, 1.1, 1.8, glass('green'), { frame: '#e8e0d0', sill: 0.8, surround: { w: 0.15, d: 0.06, colour: '#ece4d4' } }) },
      { sides: F(163), skin: pw('#e2c39c', 3.0, 1.4, 1.4, glass('dark'), { frame: '#e8e0d0' }) },
      { skin: pw('#e2c39c', 4.5, 1.0, 1.2, glass('dark')) },
    ],
    roof: { parapet: 0.8, coping: '#e6d6c0' },
    parts: [{ anchor: { side: F(163), at: 0.97, w: 2.6, d: 2.6, out: 0.1 }, floors: [3, 3], floorH: 4.0,
      skin: [{ skin: pw('#e6d6c0', 2.6, 0.5, 1.6, glass('dark'), { sill: 1.2 }) }], roof: { hip: { pitch: 0.9, overhang: 0.1, colour: '#e6d6c0' } } }],
  },
  // South side at the junction: Papaye (the restaurant), two storeys in its yellow-orange and red (the chain's colours,
  // kept; the name boards left out): red bands at the floor line and under the eaves, red-framed windows, a dark brown
  // hipped roof.
  // ref: SV Sept 2024 (5.60696,-0.24885 h186), (5.60696,-0.24885 h195)
  bld('ob@-3203.7,-425.0', 'Papaye', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#e3a33a', trim: '#c0463e', ledges: true, win: 'dark', frame: '#c0463e', winW: 1.6,
    winH: 1.4, module: 3.2, front: F(14), roof: 'hip', roofColour: '#5c4f49', pitch: 0.35, eaves: 0.6 }),
  // Meacham House (its name on the parapet): four storeys, the north front ribbon windows between salmon-brown bands
  // framed by cream end piers, the east side cream with narrow windows, an eye clinic's blue band and glazing on the
  // ground floor (the boards left out), four telecom masts and a stair room on the flat roof.
  // ref: SV Sept 2024 (5.60696,-0.24885 h186), (5.60696,-0.24885 h210)
  {
    id: 'ob@-3222.3,-441.8', name: 'Meacham House', floors: 4, groundH: 4.0, floorH: 3.3,
    skin: [
      { sides: F(350), floors: [0, 0], skin: shopsRow('#cfc2a8', ['#9a9ca0'], { closed: 0.2, glazed: 0.6 }) },
      { sides: F(350), skin: { kind: 'ribbon', band: '#b98a68', finish: 'render', glassH: 1.5, sill: 0.9, module: 1.6, mullion: '#4a3a30', glass: glass('dark'), bandD: 0.1 } },
      { skin: pw('#cfc2a8', 3.6, 0.8, 1.4, glass('dark')) },
    ],
    blades: [
      { side: F(350), at: 0.06, floors: [1, 3], w: 1.6, d: 0.15, colour: '#cfc2a8' },
      { side: F(350), at: 0.94, floors: [1, 3], w: 1.6, d: 0.15, colour: '#cfc2a8' },
    ],
    roof: { parapet: 1.0, coping: '#cfc2a8', antennas: { n: 4, h: 6 }, plant: [{ w: 3.0, d: 3.0, h: 2.6, colour: '#cfc2a8' }] },
  },
  // North side, behind the Las Palmas Food Centre and running back along the side lane: two storeys of dusty cream
  // render; only its south end (a shop's boards, left out) shows beside the Food Centre. Low-medium confidence.
  // ref: SV Sept 2024 (5.60689,-0.24902 h335)
  bld('w687776431', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#cfc2ae', win: 'dark', winW: 1.2, winH: 1.3, module: 3.2, front: F(165), shops: F(75),
    shutters: SHUT, parapet: 0.6 }),
  // South side, west of Meacham House: three storeys of pale olive-cream render, dark-framed grid windows, a dark
  // brown-mauve hipped roof.
  // ref: SV Sept 2024 (5.60696,-0.24885 h210), (5.60696,-0.24885 h195)
  bld('ob@-3239.0,-440.3', '', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#cbc8a1', win: 'dark', frame: '#3a3a36', winW: 1.6, winH: 1.4, module: 2.8,
    front: F(352), roof: 'hip', roofColour: '#6d5b5e', pitch: 0.3, eaves: 0.6 }),
  // North side: the Las Palmas Food Centre, three storeys clad in black and white checkerboard tiles: a continuous row
  // of blue-glass windows (grey hoods over them, not drawn) on each upper floor between checkered bands, a checkered
  // parapet band (the restaurant's red letters left out), glazed shopfronts behind the stalls and their red sheet canopy
  // on the ground floor, the east end rounded.
  // ref: SV Sept 2024 (5.60674,-0.24935 h30), (5.60689,-0.24902 h335)
  {
    id: 'w687776434', name: 'Las Palmas Food Centre', floors: 3, groundH: 4.0, floorH: 3.4,
    skin: [
      { sides: F(160, 60), floors: [0, 0], skin: shopsRow('#ebebe8', ['#8a8780'], { glazed: 0.7, closed: 0.1 }) },
      { floors: [0, 0], skin: checker(1.2, 3) },
      { skin: { kind: 'mosaic', module: 1.6, colours: CHECK, finish: 'tile', windows: { every: 1, w: 1.45, h: 1.5, sill: 1.0, frame: '#e8e8e6', glass: glass('blue') } } },
    ],
    roof: { parapet: 0, crown: { h: 1.3, skin: checker(0.8, 2) } },
  },
  // North side, 40 m back behind the Food Centre: hidden from the highway. A plain two-storey under a grey hipped roof.
  // Low confidence.
  // ref: SV Sept 2024 (5.60689,-0.24902 h335)
  kernel('ob@-3248.6,-300.3', '', 2, '#d8cbb3', '#8a8780', { roof: 'hip', pitch: 0.25, groundH: 3.2, floorH: 3.0 }),
  // North side at the road edge: the market's stall complex, kiosks and lean-tos under low rusty sheet roofs among the
  // umbrellas, one storey.
  // ref: SV Sept 2024 (5.60670,-0.24944 h330)
  kernel('ob@-3260.9,-344.5', '', 1, '#8a7a66', RUST, { roof: 'gable', pitch: 0.12, groundH: 2.7, eaves: 0.5 }),
  // Behind the stalls: an old three-storey of weathered grey-beige render, steel grilles across the first floor, a
  // second-floor balcony with a breeze-block balustrade between its columns, an overhanging flat roof slab. The ground
  // floor is hidden by the stalls. Medium-low confidence.
  // ref: SV Sept 2024 (5.60670,-0.24944 h330)
  bld('ob@-3281.8,-326.8', '', { floors: 3, groundH: 3.6, floorH: 3.1, wall: '#a39684', win: 'dark', bars: '#5a5c5e', winW: 1.6, winH: 1.5, module: 3.2,
    front: F(167), balcony: { floors: [2, 2], depth: 1.4, rail: 'lattice', colour: '#a39684', slab: '#9a8d7b' },
    extra: { roof: { parapet: 0.2, coping: '#9a8d7b', canopy: { overhang: 0.8, t: 0.3, colour: '#9a8d7b' } } } }),
  // North side at the road edge: a row of timber stall kiosks under low brown sheet lean-tos.
  // ref: SV Aug 2024 (5.60627,-0.25009 h18)
  kernel('ob@-3335.1,-390.4', '', 1, '#6f5f4e', '#7d5a45', { roof: 'gable', pitch: 0.1, groundH: 2.6, eaves: 0.5 }),
  // South side, 75 m off behind a truck yard: two storeys, salmon-pink walls with shop openings and a rust-brown band on
  // the ground floor, pale grey walls with windows upstairs under a low turquoise sheet roof. Low-medium confidence.
  // ref: SV Aug 2024 (5.60612,-0.25041 h184), (5.60612,-0.25041 h200)
  bld('ob@-3358.3,-518.0', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#c9c6c0', base: '#d0a090', win: 'dark', winW: 1.3, winH: 1.3, module: 3.2,
    front: F(23), shops: true, shutters: SHUT, roof: 'hip', roofColour: '#3f8f88', pitch: 0.12, eaves: 0.8 }),
  // North side, behind the blue stall sheds of the trotro station: a two-storey with a flat roof, its upper walls
  // painted teal green (an ochre panel at one end, not drawn), a steel billboard frame on the roof (left out).
  // Medium-low confidence.
  // ref: SV Aug 2024 (5.60618,-0.25028 h312), (5.60618,-0.25028 h335)
  bld('ob@-3378.8,-386.2', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#56806a', win: 'dark', winW: 1.2, winH: 1.2, module: 3.4, front: F(168), shops: true,
    shutters: SHUT, parapet: 0.5 }),
  // North side: a two-storey house of brownish cream render with shops on the ground floor (a yellow signboard, left
  // out) and a grey hipped sheet roof. It may be the house just behind it. Low-medium confidence.
  // ref: SV Aug 2024 (5.60618,-0.25028 h312), (5.60618,-0.25028 h335)
  bld('ob@-3396.6,-405.8', '', { floors: 2, groundH: 3.8, floorH: 3.1, wall: '#c9b49c', win: 'dark', winW: 1.3, winH: 1.3, module: 3.2, front: F(163), shops: true,
    shutters: SHUT, roof: 'hip', roofColour: '#848b8a', pitch: 0.25, eaves: 0.6 }),
  // South side, 90 m off: Alpha Citadel (its name on the roof sign), four storeys of tan render with rows of dark
  // windows at the road end, the far half a storey lower (cream, with balconies, seen from the west). Four storeys, not
  // the two to three of the data. Medium confidence on the plan.
  // ref: SV Aug 2024 (5.60612,-0.25041 h184), (5.60612,-0.25041 h200), (5.60587,-0.25097 h185)
  bld('ob@-3403.9,-530.3', 'Alpha Citadel', { floors: 4, groundH: 3.6, floorH: 3.2, wall: '#cdb48e', win: 'dark', winW: 1.6, winH: 1.4, module: 3.0, front: F(21),
    parapet: 1.0, extra: { tiers: [{ floors: [0, 2] }, { floors: [3, 3], cut: { side: F(201), d: 10, deck: '#8d887f', rail: '#cdb48e' } }] } }),
  // South side, 80 m off: an unfinished three-storey of bare grey blockwork with empty window openings, no roof yet.
  // ref: SV Aug 2024 (5.60587,-0.25097 h185)
  holes(bld('ob@-3443.8,-540.1', '', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#9a948a', finish: 'concrete', win: 'dark', winW: 1.4, winH: 1.3, module: 3.0,
    front: F(12), extra: { roof: { parapet: 0.3, coping: '#9a948a', deck: '#8d887f' } } })),
  // North side: Justorch Plaza (its name on the roof sign), a 63 m two-storey shopping plaza in slate blue-grey: banks and
  // shops behind glass on the ground floor (their orange, red and blue signs and ATMs left out), a first-floor gallery
  // with grey-blue railings in front of dark blue glazing between square columns, an ochre-cream entrance tower with a
  // tall arch in the middle rising a storey over the flat roof. The fast-food unit at the east end is painted in its
  // red livery (left out, drawn in the plaza's colours).
  // ref: SV Aug 2024 (5.60577,-0.25119 h10), (5.60596,-0.25076 h290), (5.60577,-0.25119 h40)
  {
    id: 'ob@-3449.1,-431.3', name: 'Justorch Plaza', floors: 2, groundH: 4.2, floorH: 3.6,
    skin: [
      { sides: F(155), floors: [0, 0], skin: shopsRow('#64748a', ['#9a9ca0', '#c9cbcc'], { closed: 0.15, glazed: 0.6 }) },
      { sides: F(155), skin: { kind: 'frame', frame: '#64748a', finish: 'render', module: 4.0, colW: 0.6, colD: 0.15, slabH: 0.6, slabD: 0.15, recess: 1.5,
        infill: { kind: 'curtain', module: 1.3, mullion: '#3d4652', glass: glass('blue', { tint: '#2a3f6a' }) } } },
      { skin: pw('#64748a', 4.5, 1.2, 1.2, glass('dark')) },
    ],
    balconies: [{ sides: F(155), floors: [1, 1], every: 1, w: 1, depth: 0.15, slab: '#64748a', rail: 'bars', railColour: '#8fa0b0' }],
    roof: { parapet: 1.0, coping: '#64748a' },
    parts: [{ anchor: { side: F(155), at: 0.47, w: 6, d: 6, out: 0.3 }, floors: [0, 2],
      skin: [{ skin: pw('#d9b88a', 6, 2.4, 3.0, glass('dark'), { sill: 0.3, frame: '#b89a70' }) }], roof: { parapet: 0.6, coping: '#d9b88a' } }],
  },
  // North side, behind a row of single-storey shops under a green sheet roof: a two-storey house of beige render with
  // brown trim, a balcony behind arches in the middle of the front, a dark slate-grey shingle hipped roof. It may be the
  // house beside it. Medium-low confidence.
  // ref: SV Aug 2024 (5.60567,-0.25141 h340)
  bld('ob@-3502.2,-429.4', '', { floors: 2, groundH: 3.4, floorH: 3.1, wall: '#d8c8a8', trim: '#7a5a42', win: 'dark', frame: '#7a5a42', winW: 1.3, winH: 1.4,
    module: 3.2, front: F(188), balcony: { floors: [1, 1], every: 3, w: 2, depth: 1.5, rail: 'solid', colour: '#d8c8a8', slab: '#d8c8a8' },
    roof: 'hip', roofColour: '#4f5654', roofMat: 'tile', pitch: 0.4, eaves: 0.6 }),
];
