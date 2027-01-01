// Nsawam Road (N6) south of Apenkwa through Achimota: Amankwa Plaza and the glass block by the footbridge, Essex House,
// Neoplan station, the banks (Republic, ADB at Instyle House, Access, Zenith), Juliana House and the FirstBank block at
// the Golf Hills turn; batch 2 (the route streets). Street View look-only, Oct 2024 (one kiosk's near view an indoor
// Sept 2019 pano, unusable). Written from the batch file. Brands, logos, billboards, banners and signboards are left
// out; the walls under them are drawn.
//
// Left out (the procedural shell stays), not seen in their own pictures or their neighbours': w608990330 (the
// "Insytle one-touch" warehouse, behind the Republic Bank and Instyle House in every view), w609024617 and w609024618
// (behind block walls and dense trees on the west side; only a scrap of rusty roof shows through the trees) and
// w609024780 (the Church of Christ, behind the arched cream block and Juliana House).
import { bld, kernel, skip, glass } from '../kit';
import type { FrameSkin, HeroSpec, Hex, Skin } from '../types';

const OPEN_FLOOR: FrameSkin = { kind: 'frame', frame: '#8f8a80', finish: 'concrete', module: 4.5, colW: 0.4, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 3.5,
  infill: { kind: 'solid', wall: '#5e5a54', finish: 'concrete' } };
const RAW_BACK: Skin = { kind: 'punched', wall: '#cbbfa4', finish: 'render', module: 4.0, win: [1.2, 1.3], sill: 0.9, reveal: 0.2, frame: '#4a4844', glass: glass('dark') };

/** bld() with its short ends in their own colour (end walls painted apart from the front). */
const withEnds = (s: HeroSpec, wall: Hex): HeroSpec => ({
  ...s,
  skin: [{ sides: 'shortest', skin: { kind: 'punched', wall, finish: 'render', module: 4.5, win: [0.9, 1.1], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } }, ...s.skin],
});

export const specs: HeroSpec[] = [
  // --- the west side, south of the Apenkwa end ---

  // Two storeys: the upper floor white render under a gable end to the road (brown sheet roof, dark brown fascia
  // boards), a row of blue glass windows in white frames, a balcony with a white balustrade across the front; the
  // ground floor peach with glazed shopfronts. ref: SV Oct 2024 (5.62908,-0.23648 h249; 5.62892,-0.23637 h283)
  bld('w611255420', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#eeede8', front: { facing: 56 }, win: 'blue', frame: '#f2f2ee', winW: 1.2, winH: 1.6,
    module: 2.0, base: '#e7a47c', shops: true, shopModule: 3.6, shopsClosed: 0.2, shopsGlazed: 0.5, shutters: ['#9a9c9c'],
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.4, rail: 'bars', colour: '#f4f3ee', slab: '#eeede8' },
    roof: 'gable', roofColour: '#87513c', pitch: 0.55, eaves: 0.7 }),
  // Amankwa Plaza: four storeys of pale yellow render, galleries with white balusters along the first to third floors
  // between cream columns, dark windows behind, shops on the ground floor, a railed flat roof with two telecom masts.
  // ref: SV Oct 2024 (5.62892,-0.23637 h251; 5.62868,-0.23621 h279)
  bld('w556807739', 'Amankwa Plaza', { floors: 4, groundH: 4.0, floorH: 3.3, wall: '#e5d49f', trim: '#f0ede4', front: { facing: 53 }, pilasters: true,
    win: 'dark', winW: 1.4, winH: 1.4, module: 3.4, shops: true, shopModule: 3.6, shutters: ['#9a9c9c', '#c8c9c6'],
    balcony: { floors: [1, 3], every: 1, w: 1, depth: 1.5, rail: 'bars', colour: '#f2f0ea', slab: '#ece6d2' },
    extra: { roof: { parapet: 1.0, coping: '#f0ede4', antennas: { n: 2, h: 10 } } } }),
  // Four storeys of white render with a royal-blue band at every floor line and a blue coping, wide blue glass
  // windows with arched heads (the arches not drawn), a glazed banking hall under a white canopy on the ground floor.
  // The Open Buildings footprint sits about 5 m north-west of the building. ref: SV Oct 2024 (5.62884,-0.23632 h229;
  // 5.62859,-0.23616 h263)
  bld('ob@-1847.2,2050.7', '', { floors: 4, groundH: 4.0, floorH: 3.3, wall: '#eef0f0', trim: '#2c56a6', ledges: true, front: { facing: 59 },
    win: 'blue', frame: '#2c56a6', winW: 2.4, winH: 1.5, module: 4.6, shops: true, shopModule: 4.6, shopsClosed: 0, shopsGlazed: 0.8,
    canopy: { depth: 1.2, colour: '#e8e8e4' }, parapet: 0.8 }),

  // --- the east side: the kiosk row ---

  // A timber kiosk with a teal-green slatted front and glass doors under a low gable of rusty sheet.
  // ref: SV Oct 2024 (5.62878,-0.23618 h61; 5.62898,-0.23632 h93)
  kernel('w609149463', 'Appointed Time Barbering Shop', 1, '#3e7c74', '#8a6a4e', { roof: 'gable', pitch: 0.2, groundH: 3.0, eaves: 0.5, wallMat: 'metal' }),
  // A small kiosk with a green mesh front (a red and white striped awning over it) under a rusty sheet roof. Its own
  // near view is an indoor pano; seen in the kiosk row's views. ref: SV Oct 2024 (5.62891,-0.23627 h106; 5.62878,-0.23618 h61)
  kernel('w615392935', 'Rich Food Joint', 1, '#3f7a52', '#8a5a44', { roof: 'gable', pitch: 0.15, groundH: 2.8, eaves: 0.4, wallMat: 'metal' }),

  // --- by the Achimota footbridge ---

  // The Open Buildings outline of the glass block below, drawn about 8 m nearer the road and 7 m further south-east
  // than the building stands in both pictures; the OSM outline w615395138 (not in the batch) fits it, so the block is
  // built on that one. ref: SV Oct 2024 (5.62808,-0.23572 h66; 5.62829,-0.23586 h94)
  skip('ob@-1696.5,2017.6', 'a duplicate of the OSM outline w615395138, offset towards the road'),
  // Four storeys: the three upper floors a blue reflective curtain wall on a square grid, a red cladding band along
  // the top, a red band over the ground floor, lock-up shops with grey shutters between beige piers below. Its street
  // edge touches the Open Buildings duplicate in the pack, so its party walls are switched off.
  // ref: SV Oct 2024 (5.62808,-0.23572 h66; 5.62829,-0.23586 h94)
  {
    id: 'w615395138', floors: 4, groundH: 4.2, floorH: 3.4, party: false,
    skin: [
      { sides: { facing: 236 }, floors: [0, 0], skin: { kind: 'shops', module: 3.6, pier: '#d9cfb8', shutters: ['#8f9295', '#b9bbba'], openH: 3.0, closed: 0.6, glazed: 0.1 } },
      { floors: [0, 0], skin: { kind: 'solid', wall: '#d9cfb8', finish: 'render' } },
      { skin: { kind: 'curtain', module: 1.4, mullion: '#8d969d', glass: glass('blue', { refl: 0.6 }), transom: 1.7 } },
    ],
    ground: { canopies: [{ sides: { facing: 236 }, depth: 0.3, h: 3.7, t: 0.5, colour: '#c8403a' }] },
    roof: { parapet: 0.3, coping: '#d44a3c', crown: { h: 1.3, inset: 0, skin: { kind: 'solid', wall: '#d44a3c', finish: 'acp', panel: [1.4, 1.3], joint: '#a9372e' } } },
  },
  // Four storeys clad in mid-grey panels, paired windows in white frames along each upper floor, a thin white coping;
  // the ground floor a showroom of glass and white piers set back behind white columns. The ground floor is a
  // showroom now; the name is OSM's. ref: SV Oct 2024 (5.62747,-0.23530 h21; 5.62781,-0.23553 h86)
  bld('w609027392', 'Worldwide Ministry Of Heavenly Vision', { floors: 4, groundH: 4.2, floorH: 3.3, wall: '#6d7276', finish: 'acp', trim: '#e6e6e2',
    front: { facing: 238 }, win: 'dark', frame: '#ecece8', winW: 1.4, winH: 1.3, module: 5.0, perModule: 2, sill: 1.0,
    shops: true, shopModule: 4.8, shopsClosed: 0, shopsGlazed: 0.85, base: '#ecebe6', parapet: 0.6,
    extra: { ground: { colonnade: { inset: 0.9, module: 5.0, colW: 0.5, colour: '#ecebe6' } } } }),
  // Essex House (its name across the top): three storeys of cream render, grey roller shutters on the ground floor, a
  // gallery with stainless railings along the first floor, a solid top floor with windows and two railed loggias, a
  // deep flat parapet. ref: SV Oct 2024 (5.62707,-0.23503 h74; 5.62734,-0.23521 h103)
  bld('w1212230263', 'Essex House', { floors: 3, groundH: 4.0, floorH: 3.4, wall: '#e8dfc4', front: { facing: 233 }, win: 'clear', frame: '#d9d6cf',
    winW: 1.5, winH: 1.3, module: 3.6, shops: true, shopModule: 3.8, shopsClosed: 0.8, shopsGlazed: 0.2, shutters: ['#9a9c9b'],
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.6, rail: 'bars', colour: '#c9ccce', slab: '#e8dfc4' }, parapet: 1.1 }),
  // The filling station's canopy across the road: a long hipped roof of terracotta-red sheet over a cream fascia on
  // cream columns (the brand's signs left out). ref: SV Oct 2024 (5.62693,-0.23504 h238; 5.62669,-0.23488 h268)
  {
    id: 'w612123803', name: 'Sonnidom', floors: 1, groundH: 5.2,
    skin: [{ skin: { kind: 'open', module: 7.4, colW: 0.5, colour: '#e3d8bd', fascia: 0.9, fasciaColour: '#e6dcc2' } }],
    roof: { parapet: 0, hip: { pitch: 0.3, overhang: 0.5, colour: '#b5553c', finish: 'ribbed' } },
  },
  // A block kiosk of dirty grey render under a low gable of grey sheet. ref: SV Oct 2024 (5.62628,-0.23450 h55;
  // 5.62647,-0.23463 h97)
  kernel('w610218769', 'Urban Grooming Barbering Shop', 1, '#b7aea0', '#8c8d88', { roof: 'gable', pitch: 0.15, groundH: 3.0, eaves: 0.5 }),
  // A two-storey showroom on a raised plinth: the upper floor a band of dark glass wrapping the angled front under a
  // silver panel fascia, the ground floor grey render with wide windows behind white grilles, a roller shutter and a
  // glass door; the block behind grey render with small blue windows. ref: SV Oct 2024 (5.62573,-0.23413 h52;
  // 5.62597,-0.23429 h91)
  {
    id: 'w608924169', floors: 2, groundH: 4.0, floorH: 3.8, plinth: 0.6,
    skin: [
      { sides: { facing: 214, spread: 36 }, floors: [1, 1], skin: { kind: 'curtain', module: 1.5, mullion: '#3a3d40', glass: glass('dark') } },
      { sides: { facing: 214, spread: 36 }, floors: [0, 0], skin: { kind: 'punched', wall: '#8e9397', finish: 'render', module: 3.2, win: [2.6, 2.4], sill: 0.4, reveal: 0.1,
        frame: '#55595c', glass: glass('dark'), bars: '#d8d8d4' } },
      { skin: { kind: 'punched', wall: '#8e9397', finish: 'render', module: 4.5, win: [1.0, 1.4], sill: 0.9, reveal: 0.12, frame: '#3e4246', glass: glass('blue') } },
    ],
    roof: { parapet: 0.3, coping: '#b5b9bc', crown: { h: 1.2, inset: 0, skin: { kind: 'solid', wall: '#b5b9bc', finish: 'acp', panel: [1.2, 1.2], joint: '#8f9396' } } },
  },
  // A row of two-storey shops on a plinth with steps: grey shutters and glazed fronts below, the upper floor light blue
  // render with white-barred windows behind a balcony with a white railing (the south end cream). ref: SV Oct 2024
  // (5.62484,-0.23379 h274; 5.62506,-0.23384 h240)
  bld('ob@-1581.2,1643.1', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#86b7d9', trim: '#e6e6e0', front: { facing: 54 }, win: 'dark', bars: '#e8e8e4',
    winW: 1.6, winH: 1.4, module: 3.4, shops: true, shopModule: 3.6, shutters: ['#9a9d9e', '#c5c7c4'],
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.0, rail: 'bars', colour: '#e8e8e4', slab: '#d9d6cc' }, parapet: 0.6, extra: { plinth: 0.6 } }),

  // --- Neoplan and the Achimota banks ---

  // Neoplan station: the bus park's long shed, a low hipped roof of orange-red sheet on columns over the buses, and
  // set into its front a three-storey office with continuous orange-red spandrel bands and dark window bands.
  // ref: SV Oct 2024 (5.62461,-0.23341 h24; 5.62518,-0.23378 h83)
  {
    id: 'w127315438', name: 'Neoplan', floors: 1, groundH: 5.5, floorH: 3.4,
    skin: [{ skin: { kind: 'open', module: 6.5, colW: 0.4, colour: '#c9c6bd', fascia: 0.6, fasciaColour: '#c8553a' } }],
    roof: { parapet: 0, hip: { pitch: 0.14, overhang: 0.8, colour: '#c8553a', finish: 'ribbed' } },
    parts: [{
      anchor: { side: { facing: 237 }, at: 0.64, w: 14, d: 14 }, floors: [0, 2], floorH: 3.4,
      skin: [
        { floors: [1, 2], skin: { kind: 'ribbon', band: '#cf4a32', finish: 'render', glassH: 1.4, sill: 1.0, module: 1.6, mullion: '#3a2a26', glass: glass('dark'), bandD: 0.15 } },
        { skin: { kind: 'punched', wall: '#ddd6c6', finish: 'render', module: 3.4, win: [2.2, 2.2], sill: 0.3, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } },
      ],
      roof: { parapet: 1.0, coping: '#cf4a32' },
    }],
  },
  // A narrow glass box behind a gate, its narrow end to the road: four storeys of dark reflective glass on a square
  // grid in thin silver frames; the long sides grey cladding with small windows. ref: SV Oct 2024 (5.62422,-0.23331
  // h240; 5.62406,-0.23318 h260)
  {
    id: 'w746778675', floors: 4, groundH: 3.8, floorH: 3.6,
    skin: [
      { sides: { facing: 57 }, skin: { kind: 'curtain', module: 1.8, mullion: '#a3a7aa', glass: glass('dark', { refl: 0.6 }) } },
      { skin: { kind: 'punched', wall: '#a7abae', finish: 'acp', module: 5.0, win: [0.9, 0.9], sill: 1.2, reveal: 0.1, frame: '#55595c', glass: glass('dark') } },
    ],
    roof: { parapet: 0.6, coping: '#c5c8ca' },
  },
  // Republic Bank (Achimota on its sign): four storeys, the upper three a blue reflective curtain wall with two
  // recessed tan slots (not drawn) between cream end piers; a glazed banking hall behind steel-clad round columns on a
  // plinth with steps; the side walls cream with tan spandrel bands and big blue windows. ref: SV Oct 2024
  // (5.62409,-0.23298 h33; 5.62427,-0.23317 h90)
  {
    id: 'w609024574', name: 'Republic Bank, Achimota', floors: 4, groundH: 4.6, floorH: 3.6, plinth: 1.0,
    skin: [
      { sides: { facing: 237 }, floors: [1, 3], skin: { kind: 'curtain', module: 1.5, mullion: '#d9d3bf', glass: glass('blue', { refl: 0.6 }) } },
      { sides: { facing: 237 }, floors: [0, 0], skin: { kind: 'punched', wall: '#e6dfc8', finish: 'render', module: 3.4, win: [2.6, 2.8], sill: 0.3, reveal: 0.2,
        frame: '#5d6166', glass: glass('dark', { lit: 'always' }) } },
      { skin: { kind: 'punched', wall: '#e6dfc8', finish: 'render', module: 3.6, win: [2.4, 1.6], sill: 0.9, reveal: 0.15, frame: '#ece8dc', glass: glass('blue'),
        ledge: { d: 0.1, h: 0.9, colour: '#c9ab80' } } },
    ],
    ground: { arcade: [{ sides: { facing: 237 }, floors: 1, module: 3.4, depth: 1.6, colW: 0.5, colour: '#b9bdc0' }] },
    roof: { parapet: 1.0, coping: '#e6dfc8' },
  },
  // Behind the gate beside the glass box: a low open shed, a dark gabled sheet roof on timber posts, its gable end to
  // the road (the lime-green house in front of it stands on w746778677, the OSM outline behind Amadak).
  // ref: SV Oct 2024 (5.62422,-0.23331 h231; 5.62422,-0.23331 h240)
  {
    id: 'ob@-1516.8,1542.2', floors: 1, groundH: 2.8,
    skin: [{ skin: { kind: 'open', module: 4.0, colW: 0.15, colour: '#5f5244', fascia: 0.25, fasciaColour: '#55524c' } }],
    roof: { gables: { n: 1, pitch: 0.35, colour: '#5d5f60', along: true, overhang: 0.4 } },
  },
  // Right behind Amadak Enterprise, seen over the gate beside it: a lime-green house of two storeys, two windows on the
  // upper floor of its front, under steep green sheet roofs, a hipped wing with its end to the road and a higher hip
  // behind. ref: SV Oct 2024 (5.62422,-0.23331 h240; 5.62414,-0.23324 h234)
  kernel('w746778677', '', 2, '#8cc63f', '#4e8a5e', { roof: 'hip', pitch: 0.9, groundH: 3.4, floorH: 3.2, eaves: 0.5 }),
  // Amadak Enterprise (its name on the front and its pylon): two storeys of white render on a plinth with blue-tiled
  // steps, three wide shopfronts with grey roller shutters below a blue band, curtained windows above, a deep blue
  // fascia under a low pale hipped sheet roof. ref: SV Oct 2024 (5.62406,-0.23318 h245; 5.62414,-0.23324 h234)
  bld('w746778676', 'Amadak Enterprise', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#efefeb', trim: '#2457a8', ledges: true, front: { facing: 55 },
    win: 'clear', frame: '#d8d8d4', winW: 1.6, winH: 1.6, module: 3.6, shops: true, shopModule: 4.2, shopsClosed: 0.9, shopsGlazed: 0.1, shutters: ['#b9bcbd'],
    roof: 'hip', roofColour: '#b8b6ae', pitch: 0.15, eaves: 0.6, extra: { plinth: 0.8 } }),
  // An unfinished block of four storeys and an open top storey under a gabled roof frame: floor bands of yellow, grey
  // and white panels in a checker (drawn as yellow bands and grey piers), beige sheeting over the openings below, the
  // upper floors open frame. ref: SV Oct 2024 (5.62400,-0.23313 h234; 5.62371,-0.23291 h271)
  {
    id: 'w746778678', floors: 5, groundH: 4.4, floorH: 3.4,
    skin: [
      { floors: [3, 4], skin: OPEN_FLOOR },
      { sides: { facing: 56, spread: 50 }, skin: { kind: 'punched', wall: '#d6ccb0', finish: 'render', module: 4.2, win: [2.6, 2.0], sill: 0.5, reveal: 0.3,
        frame: '#55585b', glass: glass('dark'), ledge: { d: 0.15, h: 0.8, colour: '#d9a730' }, pilaster: { w: 0.7, d: 0.12, colour: '#8a8d90' } } },
      { skin: RAW_BACK },
    ],
    roof: { gables: { n: 1, pitch: 0.45, colour: '#8b8d8c', along: true, overhang: 0.8 } },
  },
  // Instyle House (its name on the roof), the ADB Achimota branch on the ground floor: three storeys on a plinth, the
  // two upper floors and the parapet a green glass curtain wall in dark green frames, the banking hall below glazed
  // in white frames; the north-west end cream render. ref: SV Oct 2024 (5.62377,-0.23278 h32; 5.62401,-0.23293 h82)
  {
    id: 'w607135460', name: 'Instyle House, ADB Achimota branch', floors: 3, groundH: 4.2, floorH: 3.4, plinth: 0.8,
    skin: [
      { sides: { facing: 235 }, floors: [1, 2], skin: { kind: 'curtain', module: 1.5, mullion: '#2f5e43', glass: glass('green', { refl: 0.55 }), transom: 1.7 } },
      { sides: { facing: 235 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.0, mullion: '#e8ece6', glass: glass('green', { lit: 'always' }) } },
      { skin: { kind: 'punched', wall: '#e3dccb', finish: 'render', module: 4.5, win: [1.2, 1.3], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('green') } },
    ],
    roof: { parapet: 0.2, coping: '#2f5e43', crown: { h: 1.3, inset: 0, skin: { kind: 'curtain', module: 1.5, mullion: '#2f5e43', glass: glass('green', { rooms: false }) } } },
  },
  // A complex of four storeys, mostly unfinished: the road front in two wings, the south one (an optician's on the
  // ground floor, a glazed first floor, open floors above) banded in yellow, green and peach checks, the north one
  // with blue glass on the first floor and blue, yellow and grey bands, red columns below, and an open top storey
  // under a gabled roof frame over the north wing and the back; the back raw render with open window holes.
  // ref: SV Oct 2024 (5.62371,-0.23291 h255; 5.62341,-0.23270 h287)
  {
    id: 'w746778674', floors: 4, groundH: 4.4, floorH: 3.4,
    skin: [
      { sides: { facing: 50 }, floors: [0, 0], skin: { kind: 'shops', module: 4.0, pier: '#b8403a', shutters: ['#8f9295'], openH: 3.2, closed: 0.3, glazed: 0.5 } },
      { sides: { facing: 50 }, floors: [1, 1], skin: { kind: 'curtain', module: 1.6, mullion: '#6f8fae', glass: glass('blue') } },
      { sides: { facing: 50 }, skin: { ...OPEN_FLOOR, frame: '#79a5d2', slabH: 0.8, colW: 0.5, recess: 2.5 } },
      { skin: RAW_BACK },
    ],
    roof: { parapet: 0.6, coping: '#79a5d2' },
    parts: [
      // the south wing's checkered front, a shallow slab standing just proud of the main front
      { anchor: { side: { facing: 50 }, at: 0.23, w: 14, d: 0.5, out: 0.25 }, floors: [0, 3],
        skin: [
          { floors: [0, 0], skin: { kind: 'shops', module: 4.6, pier: '#d9b13a', openH: 3.2, closed: 0, glazed: 0.9 } },
          { floors: [1, 1], skin: { kind: 'curtain', module: 1.6, mullion: '#d9b13a', glass: glass('clear') } },
          { skin: { ...OPEN_FLOOR, frame: '#d9b13a', slabH: 1.0, colW: 1.0, module: 7.0, recess: 2.5 } },
        ],
        roof: { parapet: 1.0, coping: '#7aa64f' } },
      // the open top storey and the gabled roof frame over the north wing and the back
      { anchor: { side: { facing: 50 }, at: 0.73, w: 17, d: 30 }, floors: [4, 4], skin: [{ skin: OPEN_FLOOR }],
        roof: { gables: { n: 1, pitch: 0.35, colour: '#5f6266', along: true, overhang: 0.8 } } },
    ],
  },

  // --- the east side, south of the banks ---

  // Access Bank: a tall single storey of white render, blue glass windows in big framed panels, a projecting white
  // fascia and a deep parapet, the entrance bay raised in the middle. ref: SV Oct 2024 (5.62353,-0.23261 h55;
  // 5.62377,-0.23278 h107)
  bld('w607135462', 'Access Bank', { floors: 1, groundH: 5.2, wall: '#ecebe6', front: { facing: 233 }, win: 'blue', winW: 3.6, winH: 2.6, sill: 0.5, module: 5.5,
    frame: '#3a3f45', canopy: { depth: 0.5 }, parapet: 1.4 }),
  // Zenith Bank: a tall box clad in white panels, no windows on its sides, a red-clad portal in the middle of the
  // front framing a three-storey glass wall over the entrance. ref: SV Oct 2024 (5.62330,-0.23244 h40; 5.62353,-0.23261 h88)
  {
    id: 'w607135463', name: 'Zenith Bank', floors: 3, groundH: 4.0, floorH: 3.4,
    skin: [{ skin: { kind: 'solid', wall: '#ecedeb', finish: 'acp', panel: [1.2, 0.9], joint: '#c4c6c6' } }],
    roof: { parapet: 0.5, coping: '#ecedeb' },
    parts: [
      { anchor: { side: { facing: 241 }, at: 0.45, w: 9.6, d: 0.5, out: 0.25 }, floors: [0, 2],
        skin: [{ skin: { kind: 'solid', wall: '#c9343a', finish: 'acp', panel: [1.2, 0.9], joint: '#a32a30' } }], roof: { parapet: 0.5, coping: '#c9343a' } },
      { anchor: { side: { facing: 241 }, at: 0.45, w: 6.4, d: 0.5, out: 0.35 }, floors: [0, 2], floorH: 3.0,
        skin: [{ skin: { kind: 'curtain', module: 1.3, mullion: '#b9bdc0', glass: glass('dark', { refl: 0.55, lit: 'busy' }) } }], roof: { parapet: 0 } },
    ],
  },
  // A single storey behind the sheet-metal fence south of the Zenith Bank: its street end white render under a flat
  // roof with a parapet, its north side painted pink with razor wire along the top, a bit of raw block under a green
  // sheet roof at the south corner. ref: SV Oct 2024 (5.62314,-0.23234 h58; 5.62339,-0.23251 h102)
  kernel('w609024671', 'Rain Super Natural', 1, '#e2ddd1', '#a9a59c', { roof: 'flat', groundH: 3.8 }),
  // Behind the billboard wall: a red kiosk with a window, a big signboard in a red frame on its roof (left out).
  // ref: SV Oct 2024 (5.62339,-0.23251 h102; 5.62339,-0.23251 h116; 5.62314,-0.23234 h52)
  kernel('w614929127', 'Freshlife Authorized Distributor', 1, '#c4473f', '#7a776f', { roof: 'flat', groundH: 3.0, wallMat: 'metal' }),
  // The food stalls at the Achimota junction's corner: a stall of white panels in a blue steel frame; an open timber
  // lean-to under dark sheets; the food kiosk, white-barred above and boarded below (its painted adverts left out)
  // under a flat sheet roof; two small timber stalls, one painted green. ref: SV Oct 2024 (5.62297,-0.23223 h52;
  // 5.62314,-0.23234 h106)
  kernel('w614929126', '', 1, '#e1e3e2', '#7f7d78', { roof: 'flat', groundH: 2.8 }),
  {
    id: 'w615597505', floors: 1, groundH: 2.8,
    skin: [{ skin: { kind: 'open', module: 2.0, colW: 0.15, colour: '#6a5644', fascia: 0.2, fasciaColour: '#5f5a52' } }],
    roof: { parapet: 0, deck: '#5f5d58' },
  },
  kernel('w615597506', 'Target Fast Food', 1, '#dcdcd6', '#7a7a74', { roof: 'flat', groundH: 3.0, wallMat: 'metal' }),
  kernel('w628003602', '', 1, '#7b6650', '#6e5a48', { roof: 'skillion', groundH: 2.6, wallMat: 'block' }),
  kernel('w628003598', '', 1, '#4f7a4a', '#6e5a48', { roof: 'skillion', groundH: 2.6, wallMat: 'block' }),
  // Asante Home Affairs (OSM): the shop's awning of maroon-pink sheet on white posts over the forecourt at the north
  // end of the white shop row (its signboard left out). ref: SV Oct 2024 (5.62239,-0.23184 h21; 5.62278,-0.23211 h119)
  {
    id: 'w615699071', name: 'Asante Home Affairs', floors: 1, groundH: 3.0,
    skin: [{ skin: { kind: 'open', module: 3.3, colW: 0.15, colour: '#e0e0dc', fascia: 0.5, fasciaColour: '#b5565f' } }],
    roof: { parapet: 0, deck: '#a8545c' },
  },
  // A two-storey row of lock-up shops in white render: sky-blue steel doors between white piers, a blue awning, the
  // upper floor with a few dark windows and a railed balcony at the north-east end, a flat parapet roof.
  // ref: SV Oct 2024 (5.62239,-0.23184 h21; 5.62269,-0.23204 h94)
  bld('w609024796', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#e8e6df', front: { facing: 235 }, win: 'dark', frame: '#5a4a3c', winW: 1.6, winH: 1.3,
    module: 4.4, shops: true, shopModule: 3.3, shopsClosed: 0.95, shopsGlazed: 0, shutters: ['#5f9dc9', '#3f86b8', '#77aac9'], parapet: 0.8 }),

  // --- the west side at the Golf Hills turn ---

  // A long two-storey shop block on a plinth with steps: grey steel shutters behind white columns, a gallery with a
  // steel railing along the whole first floor (purple paint on a few piers), rebar stubs on the flat roof.
  // ref: SV Oct 2024 (5.62224,-0.23194 h279; 5.62257,-0.23216 h201)
  bld('w609024776', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#ddd9ce', trim: '#d6d2c6', front: { facing: 57 }, win: 'dark', winW: 1.2, winH: 2.1,
    sill: 0.1, module: 3.4, shops: true, shopModule: 3.6, shopsClosed: 0.85, shopsGlazed: 0, shutters: ['#8a8d8f', '#6e7174'],
    arcade: { depth: 1.8, module: 3.6, colour: '#e3e0d8' },
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.8, rail: 'bars', colour: '#c9ccce', slab: '#d6d2c6' }, parapet: 0.5, extra: { plinth: 0.8 } }),

  // --- the east side at the Golf Hills turn ---

  // Juliana House (its name on its two gables): three storeys of cream render with tan tile bands, white-railed
  // galleries along the first and second floors, blue glass in white frames, two gables to the road on a maroon sheet
  // roof; peach arches, brown steel doors and grey shutters on the ground floor. ref: SV Oct 2024 (5.62228,-0.23177
  // h78; 5.62259,-0.23198 h113)
  bld('r8736963', 'Juliana House', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#e2cda4', trim: '#f0eee8', front: { facing: 233 }, win: 'blue', frame: '#eeeeea',
    winW: 1.4, winH: 1.5, module: 3.0, shops: true, shopModule: 3.6, shopsClosed: 0.8, shutters: ['#7a4032', '#9a9c9c'], base: '#e39a62',
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.3, rail: 'bars', colour: '#f0eee8', slab: '#d9b99a' },
    gables: { n: 2, pitch: 0.55, colour: '#8e3b36', overhang: 0.7 } }),
  // Two storeys of pale yellow render: blue and maroon steel doors of lock-up shops below, a deep balcony behind round
  // arches with cream balusters above (the arches not drawn), a red-brown eaves band and a low grey hipped sheet roof
  // with a gable at the north end. ref: SV Oct 2024 (5.62196,-0.23157 h37; 5.62222,-0.23170 h89)
  bld('w609024782', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#e5d4a6', trim: '#ece6d4', front: { facing: 238 }, win: 'dark', winW: 1.6, winH: 2.0, sill: 0.4,
    module: 3.6, shops: true, shopModule: 3.4, shopsClosed: 0.9, shopsGlazed: 0, shutters: ['#2e5aa8', '#6b3a34'],
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.0, rail: 'bars', colour: '#ece6d4', slab: '#e5d4a6' },
    roof: 'hip', roofColour: '#8a8a84', pitch: 0.2, eaves: 0.8 }),
  // A car showroom at the corner, its narrow end to the road: three storeys of bright red tiles with stepped white tile
  // panels (drawn as white piers), green glass in white frames, a big arched window over the showroom glass, two white
  // round columns with red bands in front, a red sheet hipped roof. ref: SV Oct 2024 (5.62188,-0.23169 h238;
  // 5.62162,-0.23153 h276)
  bld('w609024778', '', { floors: 3, groundH: 4.2, floorH: 3.4, wall: '#d63a3c', finish: 'tile', trim: '#efefea', pilasters: true,
    win: 'green', frame: '#e8e8e4', winW: 1.6, winH: 1.6, module: 3.6, shops: { facing: 45 }, shopModule: 4.0, shopsClosed: 0, shopsGlazed: 1,
    roof: 'hip', roofColour: '#b8423e', pitch: 0.3, eaves: 0.6,
    extra: { ground: { arcade: [{ sides: { facing: 45 }, floors: 2, module: 9, depth: 1.0, colW: 0.6, colour: '#efefea' }] } } }),
  // A green and white striped steel kiosk under a sheet roof. ref: SV Oct 2024 (5.62164,-0.23136 h52; 5.62190,-0.23148 h121)
  kernel('w615883145', 'Confidence Auto Parts', 1, '#6f9a70', '#7a6f62', { roof: 'flat', groundH: 2.8, wallMat: 'metal' }),
  // A three-storey block (the FirstBank branch at its south end): the ground floor white render with shopfronts behind
  // steel grilles over planters and steps, a dark navy canopy band, the upper floors apricot render with bowed
  // balconies between recessed bays of blue-framed windows and navy fins, the end walls terracotta, rebar stubs on
  // the roof. ref: SV Oct 2024 (5.62145,-0.23143 h262; 5.62172,-0.23159 h205)
  withEnds(bld('w609024777', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#d9a679', trim: '#2b3348', front: { facing: 46 }, pilasters: true,
    win: 'blue', frame: '#3b5c8a', winW: 1.8, winH: 1.4, module: 3.8, shops: true, shopModule: 3.8, shopsClosed: 0.2, shopsGlazed: 0.4, shutters: ['#a3a39e'],
    base: '#ecebe6', canopy: { depth: 1.0, colour: '#2b3348' },
    balcony: { floors: [1, 2], every: 2, w: 1, depth: 1.2, rail: 'solid', colour: '#d9a679', slab: '#d9a679', round: 1.0 }, parapet: 0.6,
    extra: { plinth: 0.6 } }), '#b9553f'),
  // The Goil filling station's canopy: a flat roof with a deep rounded orange fascia and a white underside on orange-red
  // columns. ref: SV Oct 2024 (5.62147,-0.23125 h69; 5.62174,-0.23137 h107)
  {
    id: 'w609024580', name: 'BoilMax', floors: 1, groundH: 5.6, round: 2.5,
    skin: [{ skin: { kind: 'open', module: 7.0, colW: 0.45, colour: '#d4573f', fascia: 0.9, fasciaColour: '#e5765f' } }],
    roof: { parapet: 0 },
  },
];
