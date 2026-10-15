// Ring Road West between Abossey Okai and the Mataheko turn towards Korle Bu, batch 2 (the route streets): the tyre
// dealers' blocks at Abossey Okai, the banks either side of the Total station, an arcaded block at 61 Ring Road West,
// a church and an old corner house south of the side street, a frame going up opposite. Street View look-only, Feb and
// Mar 2016, Aug 2024. Written from the batch file. Brands, logos, billboards (the tyre billboards on several roofs),
// signs and posters are left out; the wall under them is drawn.
// Not drawn from a spec (the procedural shell stays), all hidden behind the buildings on the road in every picture:
// w910488644 behind the three-storey tyre block; w910498415 and w910498414 behind the grey three-storey block opposite
// (the first behind the tyre fitters' canopy); w910490532, w910490530, w910490524, w910490528, w910490523 and
// w910490525, the back lots behind the two banks (only a blue gate and the tops of a tan block show between them);
// w879746619 behind the long two-storey shop row east of the road at the south end; w1290576365, w1290576363 and
// ob@-1371.0,-5946.9 behind the old corner house and the church (the last may carry the church's lilac tower, which is
// drawn here on the church's own outline).
import { bld, frame, glass, kernel } from '../kit';
import type { Glass, HeroSpec, SkinRule } from '../types';

// unglazed openings of an unfinished storey: dark holes, no rooms behind
const HOLE: Glass = { tint: '#1e2124', refl: 0.05, rooms: false, lit: 'never' };
// a banking hall or shop front: clear glass, lit like a shop
const HALL = glass('clear', { lit: 'always' });
// skin rules that win over the helper's own (the first rule that matches wins)
const under = (spec: HeroSpec, ...rules: SkinRule[]): HeroSpec => ({ ...spec, skin: [...rules, ...spec.skin] });

export const specs: HeroSpec[] = [
  // Two storeys in faded salmon-pink render behind the tyre fitters' steel canopy, a red-brown balcony rail on the upper
  // floor; only its top shows over the canopy. ref: SV Feb 2016 (5.55994,-0.23005 h152)
  bld('w910500664', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#d3a08f', win: 'dark', winW: 1.2, winH: 1.4, module: 3.2,
    front: { facing: 300 }, balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#9a4d3d' }, parapet: 0.6 }),
  // A long two-storey block of bare grey render set back from the road, its long south side a gallery: columns on both
  // floors carrying the roof slab, a walkway with a grey rail upstairs, red-brown shop doors behind the columns below.
  // ref: SV Feb 2016 (5.55904,-0.23072 h351)
  bld('w910488643', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#a8a399', finish: 'concrete', win: 'dark', winW: 1.2, winH: 2.0, sill: 0.3,
    module: 3.2, front: { facing: 215 }, shops: true, shopModule: 3.2, shutters: ['#8e3b2f', '#7a5a3a'],
    balcony: { floors: [1, 1], depth: 1.8, rail: 'bars', colour: '#7f7a73', slab: '#a8a399' }, parapet: 0.3,
    extra: { ground: { arcade: [{ sides: { facing: 215 }, floors: 2, module: 3.2, depth: 1.9, colW: 0.35, colour: '#aaa59b' }] } } }),
  // A single-storey shop on the corner of the fuel station forecourt: white walls, a glazed front with posters in it
  // (the blue fascia under its tyre brand left out). ref: SV Feb 2016 (5.55953,-0.23043 h291)
  bld('ob@-1171.4,-5575.2', '', { floors: 1, groundH: 4.2, wall: '#eeeeea', front: { facing: 122 }, shops: true, shopModule: 3.2,
    shutters: ['#c9ccce'], parapet: 0.8 }),
  // Three storeys of bare grey concrete on the east side: shops in shallow arches on the ground floor with salmon-pink
  // piers, tyres stacked out front; two floors of openings and doors behind continuous balconies with salmon-red rails
  // (blue at the south end); the roof slab overhangs as a deep eave, a stair head on top. In 2024 the south end is
  // painted red and green; drawn as in 2016. ref: SV Feb 2016 (5.55960,-0.23025 h88) and (5.55982,-0.23012 h152);
  // Aug 2024 (5.55953,-0.23027 h103)
  bld('w910498416', '', { floors: 3, groundH: 4.2, floorH: 3.2, wall: '#a9a59b', finish: 'concrete', base: '#d39d86', win: 'dark', winW: 1.6, winH: 2.0,
    sill: 0.4, module: 3.4, front: { facing: 298 }, shops: true, shopModule: 3.4, shutters: ['#7a4a35', '#3d5f8f'],
    balcony: { floors: [1, 2], depth: 1.5, rail: 'bars', colour: '#b46a55', slab: '#a9a59b' },
    extra: { roof: { parapet: 0.2, coping: '#a9a59b', canopy: { overhang: 1.2, t: 0.25, colour: '#b0aca2' }, plant: [{ w: 3.5, d: 3.0, h: 2.6, colour: '#a9a59b' }] } } }),
  // Behind the tyre block: three storeys of grey render with a few small windows, its south end seen over the sheds.
  // ref: SV Feb 2016 (5.55904,-0.23072 h351)
  bld('w910488642', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#a9a59c', finish: 'concrete', win: 'dark', winW: 1.0, winH: 1.2, module: 3.6,
    front: { facing: 209 }, parapet: 0.5 }),
  // The tyre dealers' block at Abossey Okai: three storeys of white render, red and yellow steel doors to the shops on
  // the ground floor, the two floors above behind continuous balconies with red lattice rails on thin red-painted
  // posts; its south end salmon with an outside stair, a spiral stair at the north end; tyre billboards on the roof
  // (left out). ref: SV Feb 2016 (5.55944,-0.23049 h281) and Mar 2016 (5.55928,-0.23053 h319)
  under(bld('ob@-1179.4,-5587.1', '', { floors: 3, groundH: 4.0, floorH: 3.2, wall: '#e9e7e1', trim: '#e2dfd8', win: 'dark', winW: 1.4, winH: 1.6,
    module: 3.4, front: { facing: 121 }, shops: true, shopModule: 3.4, shutters: ['#9b3a2c', '#c9a52a'],
    balcony: { floors: [1, 2], depth: 1.5, rail: 'bars', colour: '#b8433a', slab: '#e2dfd8' }, parapet: 0.6 }),
  { sides: { facing: 211 }, skin: { kind: 'punched', wall: '#c98b6c', finish: 'render', module: 4.5, win: [0.9, 1.1], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } }),
  // A single-storey row of shops in salmon-orange render, maroon steel doors, under a lean-to of grey sheets on timber
  // posts with a parapet over it. ref: SV Aug 2024 (5.55938,-0.23035 h96) and (5.55929,-0.23038 h108)
  bld('w879763115', '', { floors: 1, groundH: 3.6, wall: '#d99a77', front: { facing: 302 }, shops: true, shopModule: 3.0,
    shutters: ['#6d2b33', '#7b3b36'], parapet: 0.7,
    extra: { ground: { canopies: [{ sides: { facing: 302 }, depth: 2.6, h: 2.6, t: 0.08, colour: '#8e8a82', finish: 'sheet', slope: 0.35, posts: true }] } } }),
  // A bank branch of 2024 (GTBank by its signs): three storeys clad in grey panels with a few dark windows, an orange
  // band round the top, a glazed hall and ATM on the road end, a strip of orange-red render beside it; the billboard on
  // the long side left out. ref: SV Aug 2024 (5.55929,-0.23038 h108) and (5.55938,-0.23035 h96)
  {
    id: 'ob@-1108.4,-5625.0', floors: 3, groundH: 4.5, floorH: 3.5,
    skin: [
      { sides: { facing: 308 }, floors: [0, 0], skin: { kind: 'curtain', module: 1.8, mullion: '#5d6266', mullionW: 0.12, glass: HALL } },
      { skin: { kind: 'punched', wall: '#8f969b', finish: 'acp', module: 3.6, win: [1.3, 1.5], sill: 0.9, reveal: 0.1, frame: '#4a4f54', glass: glass('dark') } },
    ],
    roof: { parapet: 0, crown: { h: 1.6, skin: { kind: 'solid', wall: '#e0632c', finish: 'acp', panel: [1.2, 1.6], joint: '#b44e22' } } },
  },
  // A bank branch (Barclays in 2016) of two storeys: white walls of rough-textured render, the upper floor's windows in
  // pairs set in deep box reveals, under a roof slab that overhangs with a row of shallow arches cut into its fascia;
  // the ground floor a glazed banking hall under a white band, an ATM and a roller shutter at the south end, a stair
  // head on the roof. The OSM point inside it says UniCredit Ghana Limited, which the pictures do not show, so no name.
  // ref: SV Feb 2016 (5.55856,-0.23098 h341), (5.55864,-0.23094 h283) and (5.55848,-0.23103 h330)
  under(bld('w910490527', '', { floors: 2, groundH: 4.4, floorH: 3.6, wall: '#ecebe6', finish: 'stone', trim: '#f1f0ec', win: 'dark', winW: 1.0, winH: 1.4,
    sill: 1.0, module: 4.6, perModule: 2, surrounds: true, front: { facing: 118 },
    extra: { roof: { parapet: 0.3, coping: '#f1f0ec', canopy: { overhang: 1.0, t: 0.5, colour: '#efeeea' }, plant: [{ w: 3.5, d: 3.0, h: 2.6, colour: '#ecebe6' }] } } }),
  { sides: { facing: 118 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.2, mullion: '#e6e5e0', mullionW: 0.3, mullionD: 0.15, glass: HALL } }),
  // Bank of Africa, Abossey Okai (the name on its pylon): two storeys of white render framed by green pilasters at the
  // corners and round the middle bay, big windows in a grid of white frames upstairs, a glazed ground floor with a green
  // canopy over the door, a deep white fascia overhanging at the top; small windows and air conditioners on the sides.
  // ref: SV Feb 2016 (5.55840,-0.23108 h326) and (5.55816,-0.23122 h10)
  under(bld('w910490526', 'Bank of Africa, Abossey Okai branch', { floors: 2, groundH: 4.4, floorH: 3.6, wall: '#f0f0ee', trim: '#2f9a4c', pilasters: true,
    win: 'dark', winW: 2.2, winH: 2.2, sill: 0.6, module: 3.2, frame: '#e9e9e7', front: { facing: 120 },
    extra: {
      roof: { parapet: 0.2, coping: '#f2f2f0', canopy: { overhang: 0.9, t: 1.0, colour: '#f2f2f0' } },
      ground: { canopies: [{ sides: { facing: 120 }, at: 0.45, w: 4.5, depth: 1.3, h: 3.6, t: 0.5, colour: '#2f9a4c' }] },
    } }),
  { sides: { facing: 120 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.0, mullion: '#2f9a4c', mullionW: 0.35, mullionD: 0.15, glass: HALL } }),
  // The fuel station's shop beside its canopy: one storey of white walls with a glazed front, a flat canopy edged in
  // the station's red. Low confidence: seen small, past the canopy. ref: SV Feb 2016 (5.55798,-0.23132 h354)
  bld('w910491651', '', { floors: 1, groundH: 4.0, wall: '#efefed', front: { facing: 118 }, shops: true, shopModule: 3.0, shutters: ['#d8d8d4'],
    canopy: { depth: 1.5, colour: '#cf3a2f' }, parapet: 0.5 }),
  // Two storeys of cream render on the left of a cream house with red-pink verandas, behind its wall and blue-and-white
  // gate, under a low dark sheet roof. ref: SV Feb 2016 (5.55782,-0.23138 h295) and (5.55761,-0.23153 h342)
  kernel('w1299596895', '', 2, '#e4dab4', '#3f4a58', { roof: 'hip', pitch: 0.12, eaves: 0.4 }),
  // A small single-storey store with blue doors between the green arcaded block and the cream house, a rusty lean-to.
  // ref: SV Feb 2016 (5.55782,-0.23138 h298)
  kernel('w1299596894', '', 1, '#e2d8b8', '#7b6b5b', { roof: 'skillion', pitch: 0.12, groundH: 2.8 }),
  // A concrete frame going up in 2024: four storeys of columns and slabs, open floors, blockwork on the ground floor,
  // props standing on the top slab for the next one, shipping containers stacked along the road with a red container
  // office on top. The frame is far larger than this outline (it spans this one, w879762978 and the outline between).
  // ref: SV Aug 2024 (5.55805,-0.23107 h113) and (5.55830,-0.23091 h166)
  frame('w1299595932', 5, { frame: '#a8a296', infill: '#6f6a62', floorH: 3.3 }),
  // The back wing of the green arcaded block at 61 Ring Road West: two storeys of pale mint render, a row of small
  // windows along its north side. ref: SV Feb 2016 (5.55782,-0.23138 h294)
  bld('ob@-1291.3,-5765.6', '', { floors: 2, groundH: 4.0, floorH: 3.6, wall: '#d2ddd3', win: 'dark', winW: 1.0, winH: 1.3, module: 2.6,
    front: { facing: 31 }, parapet: 0.9 }),
  // The same frame as w1299595932, its south end. ref: SV Aug 2024 (5.55799,-0.23112 h116) and (5.55821,-0.23096 h168)
  frame('w879762978', 5, { frame: '#a8a296', infill: '#6f6a62', floorH: 3.3 }),
  // 61 Ring Road West: two storeys of pale mint-green render behind a colonnade of tall square columns rising the full
  // height to round arches under the roof; a beige parapet along the upper gallery, barred windows behind it; teal
  // steel doors to the shops below. ref: SV Feb 2016 (5.55769,-0.23148 h319), (5.55782,-0.23138 h295) and (5.55761,
  // -0.23153 h342)
  bld('w1299596890', '', { floors: 2, groundH: 4.0, floorH: 3.6, wall: '#d2ddd3', trim: '#d8cdb0', win: 'dark', winW: 1.6, winH: 1.6, module: 3.0,
    bars: '#3c4a46', front: { facing: 120 }, shops: true, shopModule: 3.0, shutters: ['#3f9993', '#4aa39b'],
    balcony: { floors: [1, 1], depth: 1.7, rail: 'solid', colour: '#d8cdb0', slab: '#c9d9cc' }, parapet: 0.9,
    extra: { ground: { arcade: [{ sides: { facing: 120 }, floors: 2, module: 3.0, depth: 1.8, colW: 0.45, colour: '#bccdbf', arch: true }] } } }),
  // A row of shops of two storeys with a third going up in bare blockwork (window holes, no roof yet): roller doors in
  // teal, grey and green between piers painted ochre and yellow, a first floor of grey render behind a white lattice
  // balcony rail with barred windows; a billboard on top left out. ref: SV Feb 2016 (5.55743,-0.23162 h258) and
  // (5.55718,-0.23173 h344)
  under(bld('ob@-1305.8,-5817.4', '', { floors: 3, groundH: 4.0, floorH: 3.2, wall: '#a9a59c', finish: 'concrete', base: '#cdb57c', win: 'dark',
    winW: 1.4, winH: 1.5, module: 3.2, bars: '#4a4d4f', front: { facing: 120 }, shops: true, shopModule: 3.2, shutters: ['#3e8f8b', '#8e9396', '#5f9a6b'],
    balcony: { floors: [1, 1], depth: 1.3, rail: 'bars', colour: '#e6e6e0', slab: '#a9a59c' },
    extra: { roof: { parapet: 0, deck: '#8d887f' } } }),
  { floors: [2, 2], skin: { kind: 'punched', wall: '#9c978c', finish: 'concrete', module: 3.2, win: [1.6, 1.4], sill: 0.9, reveal: 0.2, frame: '#5a5650', glass: HOLE } }),
  // Set back behind a wall and gate: two-storey houses of pale yellow render (1960s or 70s), the upper floor with
  // panels of decorative breeze blocks and a balcony with a breeze-block balustrade, under hipped roofs of dark sheets.
  // ref: SV Aug 2024 (5.55681,-0.23184 h273) and (5.55662,-0.23189 h320)
  bld('w1290420628', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#e5d393', trim: '#dcc888', win: 'louvre', winW: 1.3, winH: 1.4, module: 3.2,
    front: 'all', roof: 'hip', roofColour: '#6e675e', pitch: 0.25, eaves: 0.6 }),
  // An old two-storey corner house: a grey-brown rendered ground floor with small windows under little awnings; the
  // upper floor paler, a band of glazed louvre windows in sage-green frames and green concrete grilles round its rounded
  // north-east corner, a green ledge at the floor line; a hipped roof of red-painted sheets with a raised middle.
  // ref: SV Aug 2024 (5.55628,-0.23193 h251) and (5.55597,-0.23194 h322)
  bld('w1286343681', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#b3aba1', base: '#958d84', trim: '#93aa7d', ledges: true, win: 'louvre',
    winW: 1.8, winH: 1.3, module: 2.4, frame: '#7f9a6c', front: { facing: 57, spread: 50 }, roof: 'hip', roofColour: '#b65a4b', pitch: 0.25, eaves: 0.5 }),
  // A single-storey row of small shops in cream, green and yellow paint under lean-to roofs of grey sheets on timber
  // posts, a low wall along the front. ref: SV Aug 2024 (5.55620,-0.23193 h256) and (5.55588,-0.23194 h316)
  bld('w1286343684', '', { floors: 1, groundH: 3.2, wall: '#d8ceb3', front: { facing: 95 }, shops: true, shopModule: 3.0,
    shutters: ['#c9a34c', '#6f9468', '#7a6a55'], roof: 'skillion', roofColour: '#8e8b84', pitch: 0.1, eaves: 0.5,
    extra: { ground: { canopies: [{ sides: { facing: 95 }, depth: 2.2, h: 2.5, t: 0.08, colour: '#8e8b84', finish: 'sheet', slope: 0.3, posts: true }] } } }),
  // Bethel Prayer Ministry International: a long hall of three storeys in periwinkle-lilac render with tall paired
  // windows in cream frames on two rows, and at its north end a lighter lilac block one storey higher. ref: SV Aug 2024
  // (5.55620,-0.23193 h250) and (5.55588,-0.23194 h293)
  bld('w879392590', 'Bethel Prayer Ministry International', { floors: 3, groundH: 4.0, floorH: 3.6, wall: '#a6abd2', trim: '#b9b6d8', win: 'clear',
    frame: '#d6bf73', winW: 0.75, winH: 1.8, perModule: 2, module: 3.4, sill: 0.8, front: { facing: 99 }, parapet: 0.8,
    extra: { parts: [{ anchor: { side: 'N', at: 0.25, w: 11, d: 11 }, floors: [3, 3],
      skin: [{ skin: { kind: 'punched', wall: '#b7b4d8', finish: 'render', module: 3.4, perModule: 2, win: [0.75, 1.5], sill: 0.9, reveal: 0.15, frame: '#d6bf73', glass: glass('clear') } }],
      roof: { parapet: 0.6, coping: '#b7b4d8' } }] } }),
  // First Atlantic Bank: two storeys of white render behind a white wall with purple gates, a glazed banking hall, a band
  // of windows upstairs under a deep band of aubergine-purple panels round the top (the bank's paint; its diagonal
  // stripe, logo box and billboard left out). ref: SV Aug 2024 (5.55588,-0.23194 h255) and (5.55608,-0.23193 h213)
  {
    id: 'w1286343691', name: 'First Atlantic Bank', floors: 2, groundH: 4.2, floorH: 3.0,
    skin: [
      { sides: { facing: 102 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.0, mullion: '#d9d9d6', mullionW: 0.25, glass: HALL } },
      { sides: { facing: 102 }, skin: { kind: 'punched', wall: '#f1f1ef', finish: 'render', module: 3.0, win: [2.4, 1.3], sill: 1.0, reveal: 0.12, frame: '#8a8c8f', glass: glass('dark') } },
      { skin: { kind: 'punched', wall: '#f1f1ef', finish: 'render', module: 4.5, win: [1.2, 1.2], sill: 1.0, reveal: 0.12, frame: '#8a8c8f', glass: glass('dark') } },
    ],
    roof: { parapet: 0, crown: { h: 1.6, skin: { kind: 'solid', wall: '#5b2d6c', finish: 'acp', panel: [1.2, 1.6], joint: '#3f1e4c' } } },
  },
  // Two storeys of cream render on the east side: shops with yellow walls set back under the upper floor, which stands
  // on columns and has a veranda behind three round arches and a solid balustrade pierced with small slots; hipped roofs
  // of brown concrete tiles with deep eaves, the middle raised. ref: SV Aug 2024 (5.55526,-0.23177 h76) and (5.55547,
  // -0.23180 h126)
  bld('w881017869', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#ded4bc', trim: '#d8cdb3', win: 'dark', winW: 1.3, winH: 1.6, module: 4.0,
    front: { facing: 284 }, shops: true, shopModule: 3.4, shutters: ['#d4b03e'],
    balcony: { floors: [1, 1], depth: 2.0, rail: 'solid', colour: '#dbd1ba', slab: '#d4c9b1' },
    roof: 'hip', roofMat: 'tile', roofColour: '#7c6b5c', pitch: 0.35, eaves: 0.8,
    extra: { ground: { arcade: [{ sides: { facing: 284 }, floors: 2, module: 4.5, depth: 2.0, colW: 0.4, colour: '#dcd2bb', arch: true }] } } }),
];
