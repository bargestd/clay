// The N1, George Walker Bush Highway, frontage batch 1 (Tetteh Quarshie to Mallam, Kobina 15 Nov 2026): the eastern
// stretch, from the Asandel Garden Centre near the Tetteh Quarshie end, past the gatehouse between the Tullow and Deloitte
// offices, the SEED tower, Dzorwulu Junction, the Ayawaso West Municipal Assembly and the bare frame on the highway (both
// towers of it are in n1.ts), west to Okuja Street. Highlights: the white church hall with its gable to the road, the
// brick block going up under a tower crane, Grand Pacific and the pink courier block, the Church of the New Testament
// Mission's galleries, the luxury houses on Botwe Dzorwulu Road with their timber-slat roofs, NHIA CPC's red piers, the
// assembly's portico, the ochre Global Summer Hotel and the International Travel and Tourism Institute. The two footprints
// at the Dzorwulu Junction bus stop are not buildings now (skipped).
// Street View look-only, Jul, Aug, Sept and Oct 2024. West of Dzorwulu the highway runs on a raised bank behind a wall and
// its own panoramas there are Mar 2016, so the houses from Botwe Dzorwulu Road west were read from the service roads
// beside it (Aug 2024). Brands, logos, billboards, signboards, painted adverts and murals are left out; the wall under
// them is drawn.
// Review round 1 (game shots beside Street View): roof slabs sit on the walls (`h: 0`; the default lifts them on posts),
// colours matched against the neighbours in each picture, the church hall's gable drawn as a gable, the garden centre's
// hipped roof, and no pure kernel() specs: the rooftop clutter pass does not see a kernel override and left a stair room
// floating at the data's old roof height over one of them.
import { bld, glass, skip } from '../kit';
import type { Glass, Hex, HeroSpec, PunchedSkin, ShopsSkin, Side, Skin, SkinRule } from '../types';

const F = (deg: number, spread?: number): Side => (spread ? { facing: deg, spread } : { facing: deg });
// openings with nothing in them (unfinished walls): dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };
// white blinds drawn down behind the glass
const BLINDS: Glass = { tint: '#f0f0ec', refl: 0.05, rooms: false, lit: 'never' };
const pw = (wall: Hex, module: number, w: number, h: number, g: Glass, o: Partial<PunchedSkin> = {}): PunchedSkin =>
  ({ kind: 'punched', wall, finish: 'render', module, win: [w, h], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: g, ...o });
const shopsRow = (pier: Hex, shutters: Hex[], o: Partial<ShopsSkin> = {}): ShopsSkin =>
  ({ kind: 'shops', module: 3.4, pier, shutters, openH: 3.0, ...o });
// an open floor of a building still going up: columns and slab edges in front of a deep dark recess
const openFloor = (c: Hex): Skin => ({ kind: 'frame', frame: c, finish: 'concrete', module: 4.5, colW: 0.45, colD: 0.05, slabH: 0.35, slabD: 0.05,
  recess: 3.0, infill: { kind: 'solid', wall: '#6a655d', finish: 'concrete' } });
// rules put in front of a helper's own (first match wins)
const pre = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
// the shop gate models' kind for a helper's shops (src/data/worldEdits.ts SHOP_GATES: 1 roller shutter, 2 glass doors,
// 3 steel bar grille)
const gates = (s: HeroSpec, g: number): HeroSpec =>
  ({ ...s, skin: s.skin.map((r) => (r.skin.kind === 'shops' ? { ...r, skin: { ...r.skin, gates: g } } : r)) });

// the Global Summer Hotel: ochre render, dark-framed windows, a blank ground storey (murals on it, left out), a projecting
// slab along the front at the third floor
const HOTEL = '#c9a556' as Hex;
const hotel = (id: string, name: string, extra: Partial<HeroSpec>): HeroSpec => pre(bld(id, name, { floors: 5, groundH: 3.6, floorH: 3.1, wall: HOTEL,
  win: 'dark', frame: '#383838', winW: 1.2, winH: 1.4, module: 3.0, front: F(352),
  balcony: { floors: [3, 3], depth: 1.0, rail: 'solid', colour: HOTEL, slab: '#c19f53' }, extra }), [
  { sides: F(352), floors: [0, 0], skin: { kind: 'solid', wall: '#c2a25c', finish: 'render' } },
]);

// the two new houses behind one wall on Botwe Dzorwulu Road: a grey concrete ground floor, a glazed upper floor set back
// behind a terrace of planters, a deep timber-slat roof fascia sitting on the glass
const glassHouse = (id: string, inset: number, fascia: number, extra: Partial<HeroSpec> = {}): HeroSpec => ({
  id, floors: 2, groundH: 4.0, floorH: 4.0,
  skin: [
    { floors: [1, 1], skin: { kind: 'curtain', module: 1.6, mullion: '#6d6f70', glass: glass('clear') } },
    { skin: pw('#8f8d88', 3.6, 1.8, 1.6, glass('dark'), { finish: 'concrete', frame: '#3a3b3c' }) },
  ],
  tiers: [{ floors: [0, 0] }, { floors: [1, 1], inset }],
  roof: { parapet: 0.2, coping: '#5b3a2c', canopy: { overhang: fascia, t: 0.8, colour: '#5b3a2c', h: 0 } },
  ...extra,
});

export const specs: HeroSpec[] = [
  // North side near the Tetteh Quarshie end: the Asandel Garden Centre, one tall storey of mustard-yellow render on a
  // raised base with steps, under a terracotta sheet hipped roof that shows over its west end; along the rest of the
  // front a tall parapet band carries its name (the sign left out), over shop openings full of plants and pots under flat
  // green sheet awnings. The parapet is a deep fascia slab in front of the eaves.
  // ref: SV Sept 2024 (5.62212,-0.17979 h15), (5.62212,-0.17979 h353), (5.62203,-0.18003 h25)
  bld('w1179762301', 'Asandel Garden Centre', { floors: 1, groundH: 4.2, wall: '#d4a849', trim: '#cfa445', win: 'dark', front: F(146),
    shops: F(146), shopModule: 3.6, shutters: ['#8a8780'], shopsClosed: 0, shopsGlazed: 0.2,
    roof: 'hip', roofColour: '#b4603f', pitch: 0.3, eaves: 0.3,
    extra: { plinth: 0.6, plinthWall: { colour: '#bfb6a4', finish: 'concrete' },
      ground: { canopies: [
        { sides: F(146), at: 0.67, w: 11, depth: 0.6, h: 3.4, t: 1.6, colour: '#d4a849' },
        { sides: F(146), at: 0.67, w: 10, depth: 1.2, h: 3.0, colour: '#3d7346', colours: ['#3d7346'], slope: 0.25, finish: 'sheet' },
      ] } } }),
  // At the back of the car park between the Tullow and Deloitte offices (n1.ts): a white single-storey lodge (the data's
  // 12.8 m is a guess; it is one storey), dark-framed windows, a thin dark grey roof slab overhanging all round, a porch on
  // square columns at its east end, steel railings in front.
  // ref: SV Sept 2024 (5.62169,-0.18105 h346), (5.62169,-0.18105 h344)
  bld('ob@4301.6,1338.3', '', { floors: 1, groundH: 3.8, wall: '#eeeeeb', win: 'dark', frame: '#3a3d40', winW: 1.4, winH: 1.5, module: 3.2, front: F(156),
    extra: { roof: { parapet: 0.3, coping: '#4b4e52', canopy: { overhang: 0.9, t: 0.35, colour: '#55585c', h: 0 } } } }),
  // East of the dark glass tower: one tall storey of bare grey cement render, flat-roofed, a raised parapet over its east
  // half, tall windows of brown glass in dark grids, a dark door, a steel gate at the east end. OSM calls it "335 Place"
  // and Google puts Crown University College on it, but "335 Place" is Google's name for the big office next door, so no
  // name is given. Its back half is hidden by trees.
  // ref: SV Aug 2024 (5.62039,-0.18478 h333), (5.62039,-0.18478 h339), (5.62029,-0.18509 h12)
  {
    id: 'w652491743', floors: 1, groundH: 4.8,
    skin: [
      { sides: F(161), skin: pw('#8d8b86', 3.6, 1.6, 2.6, glass('bronze', { tint: '#7a5f40', refl: 0.3 }), { sill: 0.4, frame: '#2f2b27', lights: 2 }) },
      { skin: pw('#8d8b86', 5.0, 1.0, 1.2, glass('bronze', { tint: '#7a5f40', refl: 0.3 }), { frame: '#2f2b27' }) },
    ],
    roof: { parapet: 0.6, coping: '#8d8b86' },
  },
  // South side: a church hall (its banners left out), one tall storey of white render with its gable end to the road, a
  // long red sheet roof running back from it, a porch across the front on white columns, white-framed windows behind.
  // ref: SV Aug 2024 (5.61976,-0.18639 h163), (5.61976,-0.18639 h174)
  bld('w1245608395', '', { floors: 1, groundH: 5.0, wall: '#eeede9', trim: '#efeeea', win: 'clear', frame: '#e6e6e2', winW: 1.6, winH: 2.4, sill: 0.6,
    module: 3.6, front: F(338), gables: { n: 1, pitch: 0.3, colour: '#b4584a', finish: 'metal', along: true, overhang: 0.6 },
    // the porch slab kept under the roof's eaves (4.45 m against 4.8 m), its columns and lintel out in front
    extra: { ground: {
      arcade: [{ sides: F(338), floors: 1, module: 4.2, depth: 2.6, colW: 0.4, colour: '#efeeea' }],
      canopies: [{ sides: F(338), depth: 2.6, h: 4.2, t: 0.25, colour: '#efeeea' }],
    } } }),
  // Going up behind the palms: five storeys of orange-brown brick with white concrete bands at each floor, small dark
  // windows, air conditioners and an orange steel fire stair on the west side, a sixth storey still an open frame over the
  // back, a tower crane beside it.
  // ref: SV Jul 2024 (5.61866,-0.18980 h145), (5.61866,-0.18980 h157)
  {
    ...bld('w665125379', '', { floors: 5, groundH: 3.6, floorH: 3.2, wall: '#b8774f', finish: 'brick', trim: '#e3ded4', ledges: true, win: 'dark',
      frame: '#3a3836', winW: 1.2, winH: 1.4, module: 3.0, parapet: 0.4 }),
    parts: [{ anchor: { side: F(178), at: 0.5, w: 16.6, d: 17 }, floors: [5, 5], skin: [{ skin: openFloor('#a7a196') }], roof: { parapet: 0, deck: '#8d887f' } }],
    cranes: [{ at: [6, -2], h: 32, jib: 30, heading: 200 }],
  },
  // In front of the pink seven-storey apartment block: two storeys of warm grey-pink render, big dark windows in pairs
  // upstairs on the road front and the east side, glazed shopfronts below (the billboard on the roof left out).
  // ref: SV Jul 2024 (5.61848,-0.19047 h189), (5.61848,-0.19047 h191)
  bld('ob@3262.3,879.5', '', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#c8b6af', win: 'dark', frame: '#2c2c2e', winW: 1.5, winH: 1.9, sill: 0.7,
    module: 2.8, front: F(31, 60), shops: true, shopModule: 3.2, shopsGlazed: 0.85, shopsClosed: 0, parapet: 0.6 }),
  // Dzorwulu Junction bus stop, north verge: hedges, a flag pole and people waiting; no building (Sept 2024).
  // ref: SV Sept 2024 (5.61850,-0.19107 h51)
  skip('ob@3229.7,950.5', 'no building here in 2024: the verge at the dzorwulu junction bus stop, hedges and a flag pole'),
  // The bus stop itself: a long tiled bench in front of the hedge; no building.
  // ref: SV Sept 2024 (5.61847,-0.19115 h311)
  skip('ob@3187.8,938.2', 'no building here in 2024: the tiled bench of the dzorwulu junction bus stop'),
  // South side: three storeys clad in silver-grey panels, the top floor's wide windows with white blinds drawn, the first
  // floor's dark, a black fascia over the glazed ground floor (its signs left out).
  // ref: SV Jul 2024 (5.61719,-0.19658 h181)
  {
    id: 'w1234972579', name: '', floors: 3, groundH: 4.2, floorH: 3.6,
    skin: [
      { sides: F(344), floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#3a3d40', glass: glass('dark', { lit: 'busy' }) } },
      { sides: F(344), floors: [2, 2], skin: pw('#9fa2a4', 3.6, 3.1, 2.0, BLINDS, { finish: 'acp', frame: '#5b5f62', sill: 0.7, reveal: 0.1 }) },
      { sides: F(344), skin: pw('#9fa2a4', 3.6, 3.1, 2.0, glass('dark'), { finish: 'acp', frame: '#5b5f62', sill: 0.7, reveal: 0.1 }) },
      { skin: { kind: 'solid', wall: '#9fa2a4', finish: 'acp', panel: [1.2, 1.2], joint: '#7e8183' } },
    ],
    ground: { canopies: [{ sides: F(344), depth: 0.5, h: 3.9, t: 0.7, colour: '#232426' }] },
    roof: { parapet: 1.0, coping: '#a6a9ab' },
  },
  // Two storeys of unpainted grey cement render: round-arched openings with glazed fanlights on the ground floor, arched
  // and square windows above, a slab ledge between, and a tall parapet cut into battlements with arched holes. The arches
  // and battlements cannot be drawn: square openings and a plain tall parapet stand for them.
  // ref: SV Jul 2024 (5.61699,-0.19827 h150), (5.61699,-0.19827 h167)
  bld('ob@2436.3,727.5', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#93918b', trim: '#a2a09a', ledges: true, win: 'dark', frame: '#3a3c3e',
    winW: 2.0, winH: 2.2, sill: 0.5, module: 3.6, front: F(354), parapet: 1.6 }),
  // A generator showroom: two storeys of white render, wide dark windows upstairs in white frames, a glazed showroom
  // below between white piers, a red sheet hipped roof with deep eaves.
  // ref: SV Jul 2024 (5.61699,-0.19827 h178)
  bld('ob@2414.4,728.8', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#eceae5', win: 'dark', frame: '#e8e6e0', winW: 2.4, winH: 1.6, module: 3.2,
    front: F(353), shops: true, shopModule: 3.6, shopsGlazed: 0.8, shopsClosed: 0, roof: 'hip', roofColour: '#a93a35', pitch: 0.3, eaves: 0.9 }),
  // Grand Pacific Limited: three storeys of white render, glazed shops below, barred windows above, the top floor's front
  // covered by a painted advert and a blue name band on the parapet (both left out), windows and small balconies down the
  // east side.
  // ref: SV Jul 2024 (5.61699,-0.19827 h203)
  bld('ob@2397.8,719.1', 'Grand Pacific Limited', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#efefec', win: 'dark', bars: '#3a3c3e', frame: '#cfd0cf',
    winW: 1.6, winH: 1.5, module: 2.8, front: F(351), shops: true, shopModule: 3.2, shopsGlazed: 0.7, shopsClosed: 0.1, parapet: 1.6 }),
  // A courier's block: three storeys of salmon-pink render, glazed shopfronts (posters inside) and one blue awning over the
  // door, glazed windows upstairs, a small railed balcony on the top floor, a projecting roof slab (the name board across
  // the top floor left out).
  // ref: SV Jul 2024 (5.61694,-0.19886 h180), (5.61694,-0.19886 h190)
  bld('ob@2340.7,721.5', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#e9aba1', trim: '#e3b2a9', win: 'dark', frame: '#e2e2df', winW: 2.2, winH: 1.6,
    module: 3.6, front: F(350), shops: true, shopModule: 3.6, shopsGlazed: 0.8, shopsClosed: 0,
    extra: {
      ground: { canopies: [{ sides: F(350), at: 0.5, w: 4.5, depth: 1.2, h: 3.5, colour: '#2a5bb5', slope: 0.5, finish: 'fabric' }] },
      roof: { parapet: 0.3, coping: '#e9aba1', canopy: { overhang: 0.6, t: 0.35, colour: '#e7b0a7', h: 0 } },
    } }),
  // Church of the New Testament Mission (OSM): three storeys. Lock-ups with brown roller shutters behind a covered walk on
  // columns, a first-floor gallery whose balustrade carries a long painted mural (left out, the wall drawn plain), the top
  // floor glazed in teal frames behind dark railings, a deep roof slab.
  // ref: SV Jul 2024 (5.61694,-0.19886 h207), (5.61694,-0.19886 h190)
  {
    id: 'w642127874', name: 'Church Of The New Testament Mission', floors: 3, groundH: 3.8, floorH: 3.3,
    skin: [
      { sides: F(354), floors: [0, 0], skin: shopsRow('#cbc4b6', ['#6e3b2c', '#7c4a36', '#5d3427'], { closed: 0.8, glazed: 0, gates: 1 }) },
      { sides: F(354), floors: [2, 2], skin: pw('#d4cdbf', 2.6, 2.2, 2.0, glass('dark'), { frame: '#3f6f75', sill: 0.3 }) },
      { sides: F(354), skin: pw('#d4cdbf', 3.4, 1.6, 1.4, glass('dark'), { frame: '#4a4d50' }) },
      { skin: pw('#d4cdbf', 4.5, 1.0, 1.1, glass('dark')) },
    ],
    balconies: [
      { sides: F(354), floors: [1, 1], every: 1, w: 1, depth: 1.8, slab: '#cdc6b8', rail: 'solid', railColour: '#d9d3c6' },
      { sides: F(354), floors: [2, 2], every: 1, w: 1, depth: 1.2, slab: '#cdc6b8', rail: 'bars', railColour: '#4a3a33' },
    ],
    ground: { arcade: [{ sides: F(354), floors: 1, module: 3.6, depth: 1.8, colW: 0.4, colour: '#cbc4b6' }] },
    roof: { parapet: 0.3, coping: '#c6bfb1', canopy: { overhang: 1.0, t: 0.35, colour: '#c6bfb1', h: 0 } },
  },
  // North side, in a tractor dealer's yard: a two-storey house of white render, a front bay faced in red-brown brick under
  // its own little hipped roof, a balcony on white posts at the east end, white-framed windows, a maroon sheet hipped roof.
  // ref: SV Aug 2024 (5.61686,-0.20043 h1)
  {
    ...bld('ob@2164.8,812.4', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#ebe9e3', win: 'dark', frame: '#f0efea', winW: 1.3, winH: 1.5, module: 3.2,
      front: F(158), roof: 'hip', roofColour: '#7a382f', pitch: 0.35, eaves: 0.6,
      balcony: { floors: [1, 1], every: 4, depth: 1.4, rail: 'bars', colour: '#f2f1ec', slab: '#e6e4de' } }),
    parts: [{ anchor: { side: F(158), at: 0.6, w: 4.5, d: 4, out: 0.6 }, floors: [0, 1],
      skin: [{ skin: pw('#8d4b3c', 2.4, 1.2, 1.5, glass('dark'), { finish: 'brick', frame: '#f0efea' }) }],
      roof: { hip: { pitch: 0.45, overhang: 0.4, colour: '#7a382f', finish: 'metal' } } }],
  },
  // South side: a long three-storey block of white render with open galleries along both upper floors (white balustrades
  // with dark iron grilles over them), offices and shops below, a red sheet hipped roof whose front slope shows over the
  // eaves (the data's 7.9 m is far too low).
  // ref: SV Jul 2024 (5.61677,-0.20035 h205)
  gates(bld('ob@2148.6,692.0', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#ecebe6', win: 'dark', frame: '#3d4044', winW: 1.4, winH: 1.5, module: 3.4,
    front: F(353), shops: true, shopModule: 3.4, shutters: ['#9a9a96', '#6f6f6c'], shopsGlazed: 0.4, shopsClosed: 0.2,
    balcony: { floors: [1, 2], depth: 1.6, rail: 'solid', colour: '#f1f0ec', slab: '#e6e5e0' }, roof: 'hip', roofColour: '#b4503e', pitch: 0.3, eaves: 1.0 }), 1),
  // North side: seven storeys not quite finished. The front of patchy brown-grey render with green glass windows and a
  // full-height strip of green glass for the stair; the west side bare plaster with small empty openings; a roof slab
  // overhanging and a stair head on top; a blue sheet hoarding round the base (not drawn).
  // ref: SV Aug 2024 (5.61679,-0.20104 h349)
  {
    id: 'ob@2093.1,793.5', name: '', floors: 7, groundH: 3.6, floorH: 3.2,
    skin: [
      { sides: F(159), skin: pw('#9c8a72', 3.0, 1.4, 1.6, glass('green'), { frame: '#c9c4b8' }) },
      { skin: pw('#a49a88', 3.6, 0.8, 0.9, HOLE, { frame: '#a49a88' }) },
    ],
    parts: [{ anchor: { side: F(159), at: 0.6, w: 2.6, d: 2.0, out: 0.8 }, floors: [0, 6],
      skin: [{ skin: { kind: 'curtain', module: 0.9, mullion: '#2c5650', glass: glass('green', { rooms: false }) } }], roof: { parapet: 0.2, coping: '#8f8a80' } }],
    roof: { parapet: 0.3, coping: '#958c7c', canopy: { overhang: 0.7, t: 0.35, colour: '#8f8a80', h: 0 }, plant: [{ w: 5, d: 4, h: 3.0, at: [2, 0], colour: '#9c8a72' }] },
  },
  // South side: two storeys of ochre render, four barred windows upstairs, the ground floor's wide openings behind black
  // steel grilles and a red-brown steel door, a red sheet hipped roof (a steel sign frame along the front not drawn).
  // ref: SV Jul 2024 (5.61655,-0.20193 h165), (5.61655,-0.20193 h172)
  gates(bld('ob@2013.4,683.9', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#d0a04a', win: 'dark', bars: '#2a2a2a', frame: '#3a3631', winW: 1.4, winH: 1.3,
    module: 4.6, front: F(354), shops: true, shopModule: 3.8, shutters: ['#8a2c22'], shopsClosed: 0.25, shopsGlazed: 0.3,
    roof: 'hip', roofColour: '#b8402f', pitch: 0.25, eaves: 0.4 }), 3),
  // A gym in a big shed: a front of dark grey cladding with wide glazing under a band of pale grey sheet (the painted
  // names left out), sides of pale grey ribbed sheet, a low pale grey sheet roof.
  // ref: SV Jul 2024 (5.61646,-0.20264 h182)
  {
    id: 'ob@1917.5,657.1', name: '', floors: 2, groundH: 4.6, floorH: 2.4,
    skin: [
      { sides: F(344), floors: [0, 0], skin: pw('#3b3d40', 6.0, 4.6, 3.4, glass('dark', { lit: 'busy' }), { finish: 'acp', frame: '#222325', sill: 0.3, reveal: 0.1 }) },
      { skin: { kind: 'solid', wall: '#b7babb', finish: 'ribbed' } },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'gable', roofMat: 'sheet', roofColour: '#b5b9bb', wall: '#b7babb', pitch: 0.12, overhang: 0.4, roofOnly: true },
  },
  // A new four-storey office (the 2016 panoramas show a carpenters' yard here): bands of warm dark grey cladding between
  // ribbons of blue glass, a glazed ground floor partly open on columns at the east end, a tall clad pier up the front.
  // ref: SV Aug 2024 (5.61568,-0.20801 h180)
  {
    id: 'ob@1335.3,582.4', name: '', floors: 4, groundH: 4.2, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.6, mullion: '#55585b', glass: glass('clear', { lit: 'busy' }) } },
      { skin: { kind: 'ribbon', band: '#6b655f', finish: 'acp', glassH: 2.2, sill: 0.6, module: 2.6, mullion: '#45474a', glass: glass('blue', { tint: '#4f7394', refl: 0.45 }), bandD: 0.15 } },
    ],
    blades: [{ side: F(351), at: 0.25, floors: [0, 3], w: 2.8, d: 0.6, colour: '#6b655f' }],
    roof: { parapet: 1.0, coping: '#6b655f' },
  },
  // Botwe Dzorwulu Road, behind a high grey concrete wall with planters: a new two-storey house, a block of smooth white
  // render and a block clad in brown timber boards with a big dark window, dark louvres between, a black water tank on the
  // roof. Its ground floor is hidden by the wall.
  // ref: SV Aug 2024 (5.61555,-0.20862 h158), (5.61555,-0.20862 h190)
  {
    ...bld('ob@1270.5,577.6', '', { floors: 2, groundH: 3.4, floorH: 3.4, wall: '#e9e9e7', win: 'dark', frame: '#2b2c2e', winW: 2.4, winH: 1.8, module: 4.5,
      front: F(351), parapet: 0.5, plant: 2 }),
    parts: [{ anchor: { side: F(351), at: 0.8, w: 4.5, d: 10, out: 0.2 }, floors: [0, 1],
      skin: [{ skin: pw('#8b6347', 3.6, 2.6, 1.8, glass('dark'), { finish: 'acp', frame: '#2b2c2e', sill: 0.6 }) }], roof: { parapet: 0.3, coping: '#7a563d' } }],
  },
  // Next door: a new two-storey house of dark grey stone, the upper floor a box clad in vertical brown timber slats with
  // wide windows and a glass-railed terrace, a black steel stair up the outside, timber boards lower down.
  // ref: SV Aug 2024 (5.61555,-0.20862 h205)
  {
    id: 'ob@1248.7,579.9', name: '', floors: 2, groundH: 3.4, floorH: 3.4,
    skin: [
      { sides: F(351), floors: [1, 1], skin: pw('#7a4c37', 3.4, 2.6, 1.9, glass('dark'), { finish: 'ribbed', frame: '#2b2c2e', sill: 0.5 }) },
      { sides: F(351), skin: pw('#8b6347', 3.4, 2.0, 1.6, glass('dark'), { finish: 'acp', frame: '#2b2c2e' }) },
      { skin: pw('#5f5d59', 4.5, 1.2, 1.4, glass('dark'), { finish: 'stone', frame: '#2b2c2e' }) },
    ],
    roof: { parapet: 0.4, coping: '#4a4845' },
  },
  // Behind a wall of timber gates: a big new house (OSM: apartments), a grey concrete ground floor, the upper floor glazed
  // floor to ceiling and set back behind a terrace of planters, a deep fascia of dark brown timber slats as its roof, a
  // grey stone stair core rising a storey higher. Two storeys, not the data's 13 m.
  // ref: SV Aug 2024 (5.61547,-0.20898 h178), (5.61547,-0.20898 h190)
  glassHouse('w1327176996', 1.5, 1.6, { parts: [{ anchor: { side: F(350), at: 0.85, w: 4, d: 6 }, floors: [0, 2],
    skin: [{ skin: { kind: 'solid', wall: '#9a9893', finish: 'stone' } }], roof: { parapet: 0.3, coping: '#8f8d88' } }] }),
  // Its west wing, built the same: glazed upper floor behind planters under the timber-slat fascia.
  // ref: SV Aug 2024 (5.61547,-0.20898 h208)
  glassHouse('ob@1213.5,574.3', 1.0, 1.2),
  // South of the raised highway, on a lane: a white two-storey house with small windows under a low dark grey hipped roof,
  // behind a gatehouse with a terracotta tiled roof.
  // ref: SV Aug 2024 (5.61522,-0.21088 h135)
  bld('ob@1028.7,544.5', '', { floors: 2, groundH: 3.3, floorH: 3.1, wall: '#ecebe7', win: 'dark', frame: '#3a3c3e', winW: 1.0, winH: 1.2, module: 3.4,
    front: F(354), roof: 'hip', roofColour: '#55585b', pitch: 0.25, eaves: 0.5 }),
  // A wide single-storey house of cream render with barred windows under a big terracotta tiled hipped roof, behind its
  // wall (OSM: apartments).
  // ref: SV Aug 2024 (5.61522,-0.21088 h190), (5.61522,-0.21088 h215)
  bld('w1327177008', '', { floors: 1, groundH: 3.4, wall: '#efe4d0', win: 'dark', bars: '#3a3a3a', frame: '#e9e6df', winW: 1.2, winH: 1.3, module: 3.6,
    roof: 'hip', roofMat: 'tile', roofColour: '#a95c49', pitch: 0.45, eaves: 0.6 }),
  // NHIA CPC (OSM calls it apartments of three levels; it is four storeys): bays of cream render with bands of
  // white-framed windows between wide red-orange piers on a many-sided plan, a dark maroon hipped roof with gablets.
  // ref: SV Aug 2024 (5.61522,-0.21088 h215), (5.61568,-0.21110 h200)
  {
    id: 'w663813452', name: 'NHIA CPC', floors: 4, groundH: 3.4, floorH: 3.2,
    skin: [{ skin: pw('#e6dcc4', 4.8, 1.6, 1.5, glass('dark'), { perModule: 2, frame: '#d9d9d5', pilaster: { w: 1.1, d: 0.1, colour: '#c4513d' } }) }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'tile', roofColour: '#5e2c22', wall: '#e6dcc4', pitch: 0.4, overhang: 0.6, roofOnly: true },
  },
  // The Ayawaso West Municipal Assembly (its name on the curved board over the entrance): three storeys of weathered
  // grey-white render, ribbons of glass in blue frames, a portico of tall round white columns in the middle carrying a
  // curved balcony with white railings and a curved canopy slab with the name, lock-ups with grey roller shutters on the
  // ground floor either side.
  // ref: SV Aug 2024 (5.61515,-0.21162 h160), (5.61515,-0.21162 h178), (5.61515,-0.21162 h210)
  {
    id: 'w1327176986', name: 'Ayawaso West Municipal Assembly', floors: 3, groundH: 4.2, floorH: 3.8,
    skin: [
      { sides: F(353), floors: [0, 0], skin: shopsRow('#c4c0b7', ['#a3a29d', '#b9b7b1', '#8d8c88'], { closed: 0.6, glazed: 0.25, gates: 1 }) },
      { sides: F(353), skin: { kind: 'ribbon', band: '#bdb9b0', finish: 'render', glassH: 1.9, sill: 0.8, module: 1.6, mullion: '#3b5fa5', glass: glass('blue', { tint: '#3d5f86' }), bandD: 0.1 } },
      { skin: pw('#bdb9b0', 3.6, 1.6, 1.5, glass('dark'), { frame: '#3b5fa5' }) },
    ],
    ground: {
      arcade: [{ sides: F(353), at: 0.5, w: 13, floors: 2, module: 3.0, depth: 3.0, colW: 0.9, colour: '#eceae4' }],
      canopies: [
        { sides: F(353), at: 0.5, w: 11, depth: 2.2, h: 8.0, t: 0.4, colour: '#d4d1ca' },
        { sides: F(353), at: 0.5, w: 12, depth: 1.8, h: 11.6, t: 0.6, colour: '#e3e1db' },
      ],
    },
    roof: { parapet: 1.0, coping: '#b2aea5' },
  },
  // Behind the assembly's car shelter and trees: a warehouse under a pale grey metal gable roof, its ridge running back
  // from the road, seen from the satellite only; its walls are hidden in every panorama. Low confidence.
  // ref: SV Aug 2024 (5.61515,-0.21162 h210)
  {
    id: 'w1327176991', floors: 1, groundH: 6.5,
    skin: [{ skin: pw('#c9c6bd', 6.0, 2.4, 1.2, glass('dark'), { finish: 'concrete', sill: 3.0 }) }],
    roof: { gables: { n: 1, pitch: 0.18, colour: '#a7aeb1', finish: 'metal', along: true, overhang: 0.4, ends: '#c9c6bd' } },
  },
  // The east bay of the bare concrete frame on the highway (the frame and its tower are in n1.ts): seven storeys of
  // columns and slab edges, open floors (Oct 2024).
  // ref: SV Oct 2024 (5.61490,-0.21404 h200), (5.61490,-0.21404 h180)
  {
    id: 'w1355768214', name: '', floors: 7, groundH: 4.0, floorH: 3.3,
    skin: [{ skin: { kind: 'frame', frame: '#a39d91', finish: 'concrete', module: 5.8, colW: 0.6, colD: 0.05, slabH: 0.35, slabD: 0.15, recess: 2.0,
      infill: { kind: 'solid', wall: '#3e3b36', finish: 'concrete' } } }],
    roof: { parapet: 0, deck: '#8d887f' },
  },
  // On Yiyiwa Link: a single-storey house of pale yellow render under a green sheet hipped roof, behind a low wall.
  // ref: SV Aug 2024 (5.61469,-0.21612 h240)
  bld('w1361261983', '', { floors: 1, groundH: 3.4, wall: '#dcc994', win: 'dark', frame: '#f0efe8', winW: 1.2, winH: 1.4, module: 3.4,
    roof: 'hip', roofColour: '#4a7656', pitch: 0.3, eaves: 0.6 }),
  // The big house beside it: two storeys of the same pale yellow render, a hipped bay at the east end, a small balcony with
  // white balusters, white-framed windows, green sheet hipped roofs (the data's 4 m is one storey short).
  // ref: SV Aug 2024 (5.61464,-0.21653 h160), (5.61469,-0.21612 h240)
  bld('ob@385.9,476.6', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#dcc994', win: 'dark', frame: '#f0efe8', winW: 1.4, winH: 1.5, module: 3.4,
    front: F(355), roof: 'hip', roofColour: '#4a7656', pitch: 0.3, eaves: 0.7,
    balcony: { floors: [1, 1], every: 4, depth: 1.2, rail: 'bars', colour: '#f2f1ec', slab: '#e3d6aa' } }),
  // The Global Summer Hotel's east block, on a raised stone-walled site: five storeys of ochre render, the top floor set
  // back behind a terrace under a deep roof slab (the data's 5.7 m is far too low).
  // ref: SV Aug 2024 (5.61455,-0.21725 h185)
  hotel('ob@305.2,461.4', '', {
    tiers: [{ floors: [0, 3] }, { floors: [4, 4], cut: { side: F(350), d: 1.8, deck: '#9a948a', rail: HOTEL } }],
    roof: { parapet: 0.2, coping: HOTEL, canopy: { overhang: 2.0, t: 0.35, colour: HOTEL, h: 0 } },
  }),
  // The Global Summer Hotel's west block: five storeys, a thin blue fascia at the roof edge.
  // ref: SV Aug 2024 (5.61455,-0.21725 h185), (5.61455,-0.21725 h200)
  hotel('w1457988925', 'Global Summer Hotel', { roof: { parapet: 0.4, coping: '#3f6aa6' } }),
  // Behind a car dealer's yard and a high wall: the top floors of a grey rendered block with small dark windows. Three
  // storeys going by the height; the lower floors are hidden. Low confidence.
  // ref: SV Aug 2024 (5.61449,-0.21776 h212), (5.61446,-0.21797 h195)
  bld('ob@219.8,456.9', '', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#9fa1a2', win: 'dark', frame: '#2f3133', winW: 1.2, winH: 1.3, module: 3.2,
    front: F(352), parapet: 0.6 }),
  // Behind it: a lower grey block, only its top seen over the wall. Low confidence.
  // ref: SV Aug 2024 (5.61446,-0.21797 h195)
  bld('w1457988920', '', { floors: 2, groundH: 3.4, floorH: 3.1, wall: '#a3a4a2', win: 'dark', frame: '#2f3133', winW: 1.2, winH: 1.3, module: 3.4,
    front: F(352), parapet: 0.6 }),
  // Behind a high brick wall: nothing of it shows over the wall from the service road, so it is two storeys at most; a
  // flat roof of pale tan concrete from the satellite. Low confidence.
  // ref: SV Aug 2024 (5.61439,-0.21869 h170)
  bld('w1424426387', '', { floors: 2, groundH: 3.4, floorH: 3.1, wall: '#d8d0bf', win: 'dark', frame: '#3a3c3e', winW: 1.2, winH: 1.3, module: 3.6,
    parapet: 0.6, extra: { roof: { parapet: 0.6, coping: '#cfc6b3', deck: '#b5a58a' } } }),
  // North side: the International Travel and Tourism Institute (its name on the board between the towers): two storeys of
  // off-white render, recessed first-floor balconies with brown arcaded balustrades, two flat-topped towers standing out
  // of the front and rising above the eaves, barred windows below, a brown sheet hipped roof with deep eaves.
  // ref: SV Oct 2024 (5.61412,-0.22230 h2), (5.61412,-0.22230 h5)
  {
    ...bld('ob@-251.1,494.9', 'International Travel and Tourism Institute', { floors: 2, groundH: 3.4, floorH: 3.3, wall: '#ece8df', win: 'dark',
      bars: '#3a3a3a', frame: '#e9e7e0', winW: 1.4, winH: 1.5, module: 3.4, front: F(159),
      balcony: { floors: [1, 1], every: 1, depth: 1.2, rail: 'lattice', colour: '#8a4b3a', slab: '#e2ddd2' },
      roof: 'hip', roofColour: '#6b3f2f', pitch: 0.3, eaves: 0.8 }),
    parts: [0.37, 0.8].map((at) => ({ anchor: { side: F(159), at, w: 3.5, d: 3.0, out: 1.0 }, floors: [0, 1] as [number, number],
      skin: [{ skin: pw('#ece8df', 3.5, 1.2, 1.5, glass('dark'), { frame: '#e9e7e0' }) }], roof: { parapet: 1.8, coping: '#e4e0d6' } })),
  },
  // West of it, behind a car dealer's yard and a row of trees: a two-storey house under a brown hipped roof, its walls
  // barely seen through the trees; roof and plan from the satellite. Low confidence.
  // ref: SV Oct 2024 (5.61406,-0.22255 h355)
  bld('ob@-284.7,496.2', '', { floors: 2, groundH: 3.3, floorH: 3.1, wall: '#e6dccb', win: 'dark', frame: '#3a3c3e', winW: 1.2, winH: 1.4, module: 3.4,
    roof: 'hip', roofColour: '#7d4c3e', pitch: 0.3, eaves: 0.6 }),
];
