// Nsawam Road (N6) at Tesano and Abeka Junction, between Alajo and Kotobabi: from the Prudential and GCB banks south past
// the Baptist church, the Shell station, Ship House and the Fidelity Bank tower, Ecobank and the Kufuor Avenue corner,
// Ghana Communication Technology University and the warehouses to the National Police Training School gate, batch 4
// (the route streets). Street View look-only, Aug 2024 (one far view of the H&T warehouse from Mar 2016). Written from
// the batch file.
import { bld, frame, kernel, shed, glass } from '../kit';
import type { HeroSpec } from '../types';

// The grey and red block at the corner of J.A. Kufuor Avenue stands on two outlines that overlap a little (w646474563
// to the north, ob@-371.9,-1383.4 at the corner): five storeys clad in dark grey panels with big windows, a red band
// over the glazed shopfronts and a red coping; the corner one carries the curved glass bay framed in red.
const greyRed = (id: string, face: number, corner: boolean): HeroSpec => ({
  id, floors: 5, groundH: 4.4, floorH: 3.4,
  skin: [
    { sides: { facing: face, spread: 100 }, floors: [0, 0], skin: { kind: 'shops', module: 4.2, pier: '#dcdcd9', glazed: 0.75, closed: 0.05, openH: 3.2 } },
    { skin: { kind: 'punched', wall: '#5c5f63', finish: 'acp', module: 3.6, win: [2.4, 2.3], sill: 0.6, reveal: 0.12, frame: '#3a3d40', glass: glass('clear', { tint: '#4c5a62' }) } },
  ],
  tiers: [{ floors: [0, 0], cap: { d: 0.35, h: 1.0, colour: '#d22b2f' } }, { floors: [1, 4], inset: -0.05 }],
  ...(corner
    ? {
      parts: [{ anchor: { side: { facing: face }, at: 0.3, w: 4.5, d: 0.2, out: 0.8 }, round: 0.8, floors: [1, 3] as [number, number],
        skin: [{ skin: { kind: 'curtain' as const, module: 1.2, mullion: '#3a3d40', glass: glass('clear', { tint: '#4c5a62' }), spandrel: { h: 0.7, colour: '#d22b2f' } } }],
        roof: { parapet: 0.4, coping: '#d22b2f' } }],
      blades: [{ side: { facing: face + 90 }, at: 0.96, floors: [1, 4] as [number, number], w: 1.0, d: 0.2, colour: '#d22b2f' as const }],
    }
    : {
      blades: [
        { side: { facing: face }, at: 0.72, floors: [1, 4] as [number, number], w: 1.0, d: 0.2, colour: '#d22b2f' as const },
        { side: { facing: face }, at: 0.96, floors: [1, 4] as [number, number], w: 1.0, d: 0.2, colour: '#d22b2f' as const },
      ],
    }),
  roof: { parapet: 1.3, coping: '#d22b2f' },
});

export const specs: HeroSpec[] = [
  // A two-storey row of shops: cream render, the upper floor's barred windows set back between square columns, a deep
  // red-painted fascia all along the roof edge; shops below between green and white piers (the church and pharmacy
  // banners left out). ref: SV Aug 2024 (5.60383,-0.22570 h106) and (5.60414,-0.22572 h144)
  bld('w651125013', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#e4dfd2', trim: '#c4553b', win: 'dark', winW: 2.0, winH: 1.4, module: 4.0,
    bars: '#3d3d3b', front: { facing: 265 }, shops: true, shutters: ['#5f8f6a', '#a3a7a8'], parapet: 1.3 }),
  // The Prudential Bank compound's hall and the back of the bank: the hall two tall storeys of white render with panels
  // of breeze-block vents up high and blue roller doors, a deep flat canopy on two posts over the car park and a blue
  // fascia; at its south end the back wing of the three-storey bank block, white with small dark windows.
  // ref: SV Aug 2024 (5.60322,-0.22566 h109) and (5.60353,-0.22568 h141)
  bld('w651124998', '', { floors: 2, groundH: 4.4, floorH: 3.8, wall: '#ebebe8', trim: '#2f62ad', win: 'dark', winW: 1.8, winH: 1.0, module: 4.5,
    sill: 1.6, front: { facing: 262 }, parapet: 0.8,
    // its road wall is flagged as shared with the bank's along its whole length (the bank covers only its south half)
    extra: {
      party: false,
      ground: { canopies: [{ sides: { facing: 262 }, at: 0.28, w: 13, depth: 4.0, h: 7.6, t: 0.5, colour: '#2f62ad', posts: true }] },
      parts: [{ anchor: { side: { facing: 172 }, at: 0.5, w: 19.3, d: 12.5, out: 0.1 }, floors: [0, 2], floorH: 3.6,
        skin: [{ skin: { kind: 'punched', wall: '#ecebe7', finish: 'render', module: 3.4, win: [1.2, 1.4], sill: 0.9, reveal: 0.15, frame: '#5a4a3a', glass: glass('dark') } }],
        roof: { parapet: 0.9, coping: '#ecebe7' } }],
    } }),
  // Prudential Bank: a white three-storey block, its front a projecting frame in the middle with narrow brown-framed
  // windows between deep fins on the two upper floors, plain white panels either side; the banking hall's dark glazing
  // set under a slab on the ground floor (the name on the parapet left out). ref: SV Aug 2024 (5.60313,-0.22565 h110)
  // and (5.60343,-0.22567 h153)
  {
    id: 'w651125007', name: 'Prudential Bank', floors: 3, groundH: 4.0, floorH: 3.4,
    skin: [
      { sides: { facing: 263 }, floors: [0, 0], skin: { kind: 'punched', wall: '#ecebe7', finish: 'render', module: 3.0, win: [2.4, 1.8], sill: 0.8, reveal: 0.2, frame: '#3a3d40', glass: glass('dark', { lit: 'busy' }) } },
      { sides: { facing: 263 }, skin: { kind: 'solid', wall: '#ecebe7', finish: 'render' } },
      { skin: { kind: 'punched', wall: '#ecebe7', finish: 'render', module: 4.5, win: [0.9, 1.4], sill: 1.0, reveal: 0.15, frame: '#5a4a3a', glass: glass('dark') } },
    ],
    parts: [{ anchor: { side: { facing: 263 }, at: 0.58, w: 7.5, d: 0.3, out: 0.5 }, floors: [1, 2],
      skin: [{ skin: { kind: 'punched', wall: '#ecebe7', finish: 'render', module: 1.3, win: [0.8, 2.0], sill: 0.6, reveal: 0.35, frame: '#6a4a32', glass: glass('dark'),
        pilaster: { w: 0.25, d: 0.35, colour: '#ecebe7' } } }],
      roof: { parapet: 0.9, coping: '#ecebe7' } }],
    ground: { canopies: [{ sides: { facing: 263 }, depth: 0.9, h: 3.7, t: 0.3, colour: '#ecebe7' }] },
    roof: { parapet: 0.9, coping: '#ecebe7' },
  },
  // GCB Bank, Tesano branch (the branch on its pylon): three storeys, the front a curved wall of grey-blue reflective
  // glass between light grey panelled ends with small blue-framed windows, a dark grey band under an orange coping at
  // the top, the ground floor glazed under a white band. ref: SV Aug 2024 (5.60293,-0.22562 h91) and
  // (5.60322,-0.22566 h143)
  {
    id: 'w651124999', name: 'GCB Bank, Tesano branch', floors: 3, groundH: 4.4, floorH: 3.8,
    skin: [
      { sides: { facing: 263, spread: 45 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.0, mullion: '#d9dcde', glass: glass('dark', { lit: 'always' }), spandrel: { h: 0.9, colour: '#eceeee' } } },
      { sides: { facing: 263, spread: 45 }, skin: { kind: 'curtain', module: 1.6, mullion: '#a9b0b5', glass: glass('mirror', { tint: '#7f98a6' }) } },
      { skin: { kind: 'punched', wall: '#dfe2e3', finish: 'acp', module: 3.4, win: [1.2, 1.5], sill: 1.0, reveal: 0.1, frame: '#2e4f86', glass: glass('blue') } },
    ],
    tiers: [{ floors: [0, 2], cap: { d: 0.1, h: 0.8, colour: '#3d4147' } }],
    roof: { parapet: 0.45, coping: '#e8952a' },
  },
  // Billion Restaurant & Bar: a white two-storey house under a green hipped sheet roof, a row of wide dark-framed windows
  // upstairs, a pergola and open sheds of brown sheet in front behind the iron fence. ref: SV Aug 2024
  // (5.60225,-0.22562 h258) and (5.60196,-0.22553 h290)
  kernel('w697388421', 'Billion Restaurant & Bar', 2, '#ecebe6', '#2f7a5a', { roof: 'hip', pitch: 0.3, eaves: 0.6, groundH: 3.4, floorH: 3.2 }),
  // Pizzaman Chickenman: a two-storey glass box on the corner, its front to the road all dark glass in red frames, the
  // side half glass and half white render with one window, a deep red fascia round the top (the brand's red kept, the
  // names and logos left out). ref: SV Aug 2024 (5.60198,-0.22537 h68) and (5.60227,-0.22547 h122)
  {
    id: 'w644457834', name: 'Pizzaman Chickenman', floors: 2, groundH: 4.2, floorH: 3.6,
    skin: [
      { sides: { facing: 295 }, skin: { kind: 'curtain', module: 1.6, mullion: '#c62a2a', glass: glass('dark', { lit: 'always' }), spandrel: { h: 0.6, colour: '#c62a2a' } } },
      { skin: { kind: 'punched', wall: '#ecebe8', finish: 'render', module: 5.0, win: [1.6, 1.6], sill: 0.9, reveal: 0.12, frame: '#3e4246', glass: glass('dark') } },
    ],
    roof: { parapet: 1.4, coping: '#d12f2b' },
  },
  // A two-storey house behind the stone-based compound wall: cream render, barred windows, a low hipped roof of
  // terracotta-coloured sheet. ref: SV Aug 2024 (5.60187,-0.22549 h262) and (5.60159,-0.22537 h291)
  kernel('w697388422', '', 2, '#e3ddcf', '#c58a5f', { roof: 'hip', pitch: 0.22, eaves: 0.6, groundH: 3.3, floorH: 3.1 }),
  // Tesano Baptist Church: a tall nave of cream face brick under a steep tan sheet gable, its gable end to the road with
  // a big pointed window of dark glass (not drawn) in a red frame, red fins up the corners and along the side walls
  // between tall slit windows; a lower annex at the back. ref: SV Aug 2024 (5.60159,-0.22537 h235) and
  // (5.60127,-0.22521 h283)
  bld('w357122698', 'Tesano Baptist Church', { floors: 1, groundH: 5.2, wall: '#e6d3b2', finish: 'brick', trim: '#a8452f', win: 'dark', winW: 0.6, winH: 3.0,
    module: 4.2, sill: 1.0, pilasters: true, front: 'all', roof: 'gable', roofColour: '#c39b68', pitch: 0.6, eaves: 0.5 }),
  // The church's three-storey block round the courtyard behind it: cream walls framed in red-brown brick piers and
  // bands, a walkway behind brick piers along the ground floor facing the courtyard, red steel stairs, a low hipped
  // sheet roof. ref: SV Aug 2024 (5.60134,-0.22525 h249) and (5.60112,-0.22512 h275)
  bld('w697388396', '', { floors: 3, groundH: 3.6, floorH: 3.3, wall: '#e8dcc2', trim: '#ac5a3c', win: 'dark', winW: 1.4, winH: 1.4, module: 3.4,
    pilasters: true, ledges: true, front: { facing: 85 }, arcade: { depth: 2.0, module: 3.4 }, roof: 'hip', roofColour: '#9b8a74', pitch: 0.2, eaves: 0.7 }),
  // The fuel station's shop row behind the pumps: a single storey of white render with a flat roof and a deep fascia,
  // glazed shopfronts and an open service bay (the shop, lubricant, butchery and water-depot signs left out).
  // ref: SV Aug 2024 (5.60089,-0.22498 h230) and (5.60060,-0.22484 h271)
  {
    id: 'w697391827', floors: 1, groundH: 4.6,
    skin: [
      { sides: { facing: 67 }, skin: { kind: 'shops', module: 5.0, pier: '#ecebe8', glazed: 0.6, closed: 0.1, openH: 3.0 } },
      { skin: { kind: 'solid', wall: '#ecebe8', finish: 'render' } },
    ],
    roof: { parapet: 0.6, coping: '#ecebe8' },
  },
  // The Shell station's canopy over the pumps: a flat white roof on white columns, its deep fascia in the brand's
  // yellow with a red stripe along the bottom (the logos left out). ref: SV Aug 2024 (5.60069,-0.22489 h257) and
  // (5.60044,-0.22476 h304)
  {
    id: 'w647467824', name: 'Shell', floors: 1, groundH: 5.8,
    skin: [{ skin: { kind: 'open', module: 7.5, colW: 0.6, colour: '#eeeeeb', fascia: 1.1, fasciaColour: '#f2c21b', stripe: '#d3262c' } }],
    roof: { parapet: 0, deck: '#dcdcd8' },
  },
  // A three-storey block of shops and offices along the side street, one of a pair facing each other across it: white
  // render over a lilac-grey ground floor, galleries along both upper floors facing the street behind white lattice
  // balustrades, another across the end facing Nsawam Road at the top, the flat roof slab projecting as a deep eave
  // (the plasterboard shop's shed in front is another building; signs left out). ref: SV Aug 2024
  // (5.60077,-0.22476 h65) and (5.60098,-0.22486 h93)
  bld('w647473754', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#eae9eb', base: '#bdb6c2', trim: '#f1f0ed', win: 'dark', winW: 1.4, winH: 1.4,
    module: 3.4, front: 'all', shops: { facing: 331 }, parapet: 0.3,
    extra: {
      tiers: [{ floors: [0, 2], cap: { d: 0.9, h: 0.3, colour: '#f1f0ed' } }],
      balconies: [
        { sides: { facing: 331 }, floors: [1, 2], every: 1, w: 1, depth: 1.4, slab: '#f1f0ed', rail: 'bars', railColour: '#f4f4f1' },
        { sides: { facing: 241 }, floors: [2, 2], every: 1, w: 1, depth: 1.2, slab: '#f1f0ed', rail: 'bars', railColour: '#f4f4f1' },
      ],
    } }),
  // A four-storey block behind the kiosks on the road: weathered grey render, never painted, three small windows to a
  // floor, the top floor half open under the roof slab. ref: SV Aug 2024 (5.60052,-0.22480 h241) and
  // (5.60027,-0.22468 h284)
  bld('w647467832', '', { floors: 4, groundH: 3.2, floorH: 3.0, wall: '#cbc4b6', finish: 'concrete', win: 'dark', winW: 1.4, winH: 1.2, module: 3.6,
    frame: '#4a4844', front: { facing: 78 }, parapet: 0.9 }),
  // Best Point Savings And Loans: a four-storey block set back behind a car park, salmon-pink render with cream bands,
  // continuous balconies with solid cream balustrades along the front on every upper floor, wide barred windows, a
  // balustraded roof; the ground floor shut behind grey sheet panels. ref: SV Aug 2024 (5.60037,-0.22450 h65); the far
  // view (5.60058,-0.22467 h97) shows only the MTN building in front of it
  bld('w388245707', 'Best Point Savings And Loans', { floors: 4, groundH: 3.4, floorH: 3.2, wall: '#d9ab97', trim: '#e2d7bf', win: 'dark', winW: 2.4,
    winH: 1.3, module: 4.0, bars: '#4a4a48', front: { facing: 241 }, base: '#bfb5a6',
    balcony: { floors: [1, 3], every: 1, w: 1, depth: 1.3, rail: 'solid', colour: '#e2d7bf' }, parapet: 1.0 }),
  // An unfinished block behind the kiosks (building=construction in the data): two storeys of bare grey render with a
  // thick roof slab projecting over them, and the columns and slab of a third storey begun on top. ref: SV Aug 2024
  // (5.60000,-0.22454 h236) and (5.59984,-0.22445 h285)
  bld('w647467841', '', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#a8a49b', finish: 'concrete', win: 'dark', winW: 1.2, winH: 1.3, module: 3.6,
    front: { facing: 80 },
    extra: {
      tiers: [
        { floors: [0, 1], cap: { d: 0.8, h: 0.35, colour: '#a19d94' } },
        { floors: [2, 2], inset: -0.05, skin: [{ skin: { kind: 'frame', frame: '#a39d91', finish: 'concrete', module: 4.5, colW: 0.4, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 3.5,
          infill: { kind: 'solid', wall: '#7d776d', finish: 'concrete' } } }] },
      ],
      roof: { parapet: 0, deck: '#8d887f' },
    } }),
  // A four-storey block of shops and offices: shops on the ground floor, a gallery with green railings along the grey
  // first floor, and the top two floors a box clad in salmon-pink panels standing out over it, a band of green glass
  // under small hoods in its middle; an outside stair at the north end (the pharmacy, forex and other signs left out).
  // ref: SV Aug 2024 (5.60018,-0.22439 h88) and (5.60037,-0.22450 h118)
  {
    id: 'w388245651', floors: 4, groundH: 3.8, floorH: 3.2,
    skin: [
      { sides: { facing: 242 }, floors: [0, 0], skin: { kind: 'shops', module: 3.4, pier: '#cfcbc3', shutters: ['#8f9599', '#5f7f6a'], openH: 2.9 } },
      { floors: [2, 3], skin: { kind: 'solid', wall: '#e39b8b', finish: 'acp', panel: [1.5, 1.2], joint: '#c9877a' } },
      { skin: { kind: 'punched', wall: '#c9c6bf', finish: 'render', module: 3.4, win: [1.6, 1.5], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } },
    ],
    tiers: [{ floors: [0, 1] }, { floors: [2, 3], inset: -0.5 }],
    balconies: [{ sides: { facing: 242 }, floors: [1, 1], every: 1, w: 1, depth: 1.4, slab: '#c9c6bf', rail: 'bars', railColour: '#3f8a5a' }],
    parts: [{ anchor: { side: { facing: 242 }, at: 0.58, w: 13, d: 0.3, out: 0.65 }, floors: [2, 3],
      skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#5f8f7b', glass: glass('green'), shades: { depth: 0.6, at: 2.2, colour: '#5f8f7b' } } }],
      roof: { parapet: 0 } }],
    roof: { parapet: 0.4, coping: '#e39b8b' },
  },
  // A three-storey house behind the kiosks and its wall: cream render, balconies on both upper floors faced in brown
  // crazy-paving stone under iron railings, brown-framed barred windows, a stone-faced parapet. ref: SV Aug 2024
  // (5.59990,-0.22449 h233) and (5.59963,-0.22435 h280)
  bld('w647467847', '', { floors: 3, groundH: 3.4, floorH: 3.2, wall: '#e8dcc5', trim: '#b89a7a', win: 'dark', winW: 1.6, winH: 1.4, module: 3.4,
    frame: '#6a4f3a', bars: '#5a4636', front: { facing: 83 }, balcony: { floors: [1, 2], every: 2, w: 2, depth: 1.3, rail: 'solid', colour: '#b5977a', slab: '#e8dcc5' },
    parapet: 0.9 }),
  // Ship House, home of Peace FM: a postmodern tower of grey tiles and white bands, five storeys and a dark cornice
  // with projecting corners, the upper floors standing out over the lower ones; on its front a big drum of glass blocks
  // under striped soffits between two pairs of round steel columns, ribbon windows above, the radio mast on the roof.
  // The drum is a rounded box here. ref: SV Aug 2024 (5.59981,-0.22418 h61) and (5.59999,-0.22428 h103)
  {
    id: 'w647467858', name: 'Ship House', floors: 5, groundH: 4.2, floorH: 3.5,
    skin: [
      { floors: [0, 1], skin: { kind: 'curtain', module: 1.8, mullion: '#4a4d52', glass: glass('dark') } },
      { skin: { kind: 'ribbon', band: '#8d8f92', finish: 'tile', glassH: 1.4, sill: 1.0, module: 1.6, mullion: '#2f3236', glass: glass('dark'), bandD: 0.1 } },
    ],
    tiers: [{ floors: [0, 2], inset: 0.8 }, { floors: [3, 4], inset: -0.4, cap: { d: 0.6, h: 0.8, colour: '#3f4246' } }],
    parts: [{ anchor: { side: { facing: 246 }, at: 0.5, w: 5.5, d: 2.5, out: 0.6 }, round: 1.5, floors: [1, 2],
      skin: [{ skin: { kind: 'curtain', module: 1.2, mullion: '#d6dbdc', glass: glass('clear', { tint: '#9fbccb', refl: 0.2, rooms: false }), spandrel: { h: 0.6, colour: '#d6dbdc' } } }],
      roof: { parapet: 0, deck: '#e6e6e2' } }],
    blades: [
      { side: { facing: 246 }, at: 0.04, floors: [0, 3], w: 1.4, d: 1.2, colour: '#c7cacd' },
      { side: { facing: 246 }, at: 0.96, floors: [0, 3], w: 1.4, d: 1.2, colour: '#c7cacd' },
    ],
    roof: { parapet: 1.0, coping: '#e9e9e5', mast: { h: 24 } },
  },
  // A three-storey block of shops: pink render, shops under blue awnings, a gallery with green lattice railings along
  // the first floor, a balcony with steel tube rails along the second, brown-framed windows, a hipped roof of dark
  // brown sheet on deep eaves, an outside stair at the north end. ref: SV Aug 2024 (5.59952,-0.22403 h75) and
  // (5.59925,-0.22390 h21)
  bld('w644498422', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#e2b3ab', trim: '#d2a49c', win: 'clear', frame: '#6b5a48', winW: 1.2, winH: 1.3,
    module: 3.4, front: { facing: 242 }, shops: true, awnings: ['#3c5f9c', '#3c5f9c', '#c9762f'], roof: 'hip', roofColour: '#5f4d42', pitch: 0.25, eaves: 0.8,
    extra: { balconies: [
      { sides: { facing: 242 }, floors: [1, 1], every: 1, w: 1, depth: 1.5, slab: '#d2a49c', rail: 'bars', railColour: '#8fd1a0' },
      { sides: { facing: 242 }, floors: [2, 2], every: 1, w: 1, depth: 1.2, slab: '#d2a49c', rail: 'bars', railColour: '#9ea3a6' },
    ] } }),
  // A long three-storey block of shops clad in beige tiles, a row of gables with grey sheet roofs along its front, pairs
  // of dark windows in brown frames; the shops set back behind white square columns on a raised walk with steps (the
  // shoe shop's sign left out). The front gables stand between flat stretches of eaves; drawn as a row of gables.
  // ref: SV Aug 2024 (5.59939,-0.22424 h211) and (5.59906,-0.22405 h301)
  bld('w448200167', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#dcc39d', finish: 'tile', trim: '#ecebe6', win: 'dark', frame: '#6e5238', winW: 1.8,
    winH: 1.0, sill: 1.1, module: 5.0, front: { facing: 63 }, shops: true,
    gables: { n: 4, pitch: 0.45, colour: '#8e9091', finish: 'metal', overhang: 0.4 },
    extra: { ground: { colonnade: { inset: 1.6, module: 5.0, colW: 0.5, colour: '#ecebe6' } } } }),
  // A three-storey block of shops: dirty white render, shops under blue and red awnings, a gallery with a white
  // balustrade along the first floor (its shops painted green and pink), wide brown wooden-framed windows on the second
  // floor, a low hipped sheet roof on deep eaves with a brown fascia. ref: SV Aug 2024 (5.59906,-0.22382 h40) and
  // (5.59932,-0.22393 h101)
  bld('w644498424', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#e3e0d7', trim: '#e9e7e1', win: 'clear', frame: '#7a5a3c', winW: 2.2, winH: 1.3,
    module: 4.0, front: { facing: 242 }, shops: true, awnings: ['#3e6aa8', '#b8322d', '#b8322d', '#2f5e9e'],
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.5, rail: 'bars', colour: '#eeeeea' }, roof: 'hip', roofColour: '#6f5444', pitch: 0.15, eaves: 1.0 }),
  // An unfinished, empty four-storey block: grey-blue mosaic tiles, arched and square openings without glass, a curved
  // slab jutting out over each bay at every floor (the scalloped outline is these slabs), steel lattice gates shut along
  // the ground floor; a blank billboard frame over the first floor (left out). ref: SV Aug 2024 (5.59895,-0.22376 h50)
  // and (5.59919,-0.22387 h99)
  bld('w644498429', '', { floors: 4, groundH: 4.0, floorH: 3.3, wall: '#7c8791', finish: 'tile', trim: '#8d7b67', win: 'dark', winW: 1.3, winH: 2.0,
    module: 2.6, sill: 0.6, front: { facing: 200, spread: 80 }, shops: { facing: 238 }, shopModule: 2.6, shutters: ['#9a9d9f'],
    balcony: { sides: { facing: 238, spread: 60 }, floors: [1, 3], every: 1, w: 1, depth: 1.0, rail: 'solid', colour: '#8d7b67', round: 0.9 }, parapet: 0.6 }),
  // Fidelity Bank: an eleven-storey tower, its slightly bowed front of thick white panel bands sloping out over ribbons
  // of dark windows, at the south end a full-height bay of blue glass framed in orange-red, a two-storey glazed banking
  // hall at the foot and a flared orange-red crown on posts at the top (the logos left out). The data's 22.7 m is far
  // too low for what stands. ref: SV Aug 2024 (5.59859,-0.22359 h51) and (5.59883,-0.22371 h105)
  {
    id: 'w644502905', name: 'Fidelity Bank', floors: 11, groundH: 4.6, floorH: 3.4,
    skin: [
      { floors: [0, 1], skin: { kind: 'curtain', module: 1.8, mullion: '#cfd3d6', glass: glass('blue', { tint: '#2c4f78', lit: 'busy' }), spandrel: { h: 0.8, colour: '#e8e9e7' } } },
      { sides: { facing: 233, spread: 8 }, skin: { kind: 'curtain', module: 1.5, mullion: '#9aa7b1', glass: glass('blue', { tint: '#3a6a9e' }) } },
      { skin: { kind: 'ribbon', band: '#e8e9e7', finish: 'acp', glassH: 1.1, sill: 1.1, module: 1.6, mullion: '#3a3f44', glass: glass('dark'), bandD: 0.35 } },
    ],
    blades: [
      { side: { facing: 233, spread: 8 }, at: 0.03, floors: [2, 10], w: 1.2, d: 0.5, colour: '#c8432b' },
      { side: { facing: 233, spread: 8 }, at: 0.97, floors: [2, 10], w: 1.2, d: 0.5, colour: '#c8432b' },
    ],
    roof: { parapet: 1.2, coping: '#e8e9e7', canopy: { overhang: 1.5, t: 0.45, rise: 0.8, colour: '#c9502e', h: 2.0 } },
  },
  // A three-storey white block on a raised walk with steps: open galleries with solid white balustrades along both upper
  // floors between columns, louvre windows, shops on the ground floor, a gable roof of dark brown sheet with its gable
  // ends north and south (The Mega Church and the other tenants' signs left out). ref: SV Aug 2024
  // (5.59839,-0.22367 h213) and (5.59810,-0.22351 h288)
  bld('w646474580', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#e9e7e0', trim: '#e2dfd6', win: 'louvre', winW: 1.2, winH: 1.4, module: 3.4,
    front: { facing: 61 }, shops: true, balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.6, rail: 'solid', colour: '#ecebe6' },
    roof: 'gable', roofColour: '#5f4e44', pitch: 0.3, eaves: 0.8, extra: { plinth: 1.0, plinthWall: { colour: '#b4b0a6', finish: 'concrete' } } }),
  // A three-storey block on a raised walk: beige render, glazed shopfronts on the ground floor, deep balconies along
  // both upper floors with brown slab edges and iron lattice balustrades, barred windows, a hipped sheet roof on wide
  // eaves (the parlour and the advocacy centre's signs left out). ref: SV Aug 2024 (5.59801,-0.22345 h272) and
  // (5.59774,-0.22330 h307)
  bld('w646474579', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#dccfb5', trim: '#8d6e50', win: 'dark', bars: '#4a4a48', winW: 1.6, winH: 1.5,
    module: 3.4, front: { facing: 57 }, shops: true, balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.6, rail: 'bars', colour: '#5e5a54', slab: '#8d6e50' },
    roof: 'hip', roofColour: '#5c5048', pitch: 0.25, eaves: 1.0, extra: { plinth: 0.9, plinthWall: { colour: '#b4b0a6', finish: 'concrete' } } }),
  // Ecobank, Tesano branch (on its pylon; the bank's point lies in the next outline north): four storeys of peach render
  // with dark grey string courses, arched windows in dark surrounds, a curved bay over the entrance porch on the two
  // middle floors, the banking hall glazed behind white columns over a blue base, all on a raised white plinth with
  // blue-edged steps; a steep gable roof of brown sheet, its gable end to the road. ref: SV Aug 2024 (5.59774,-0.22330 h269) and
  // (5.59745,-0.22314 h303)
  bld('w646474584', 'Ecobank, Tesano branch', { floors: 4, groundH: 4.2, floorH: 3.3, wall: '#e6c8ae', trim: '#5d5550', win: 'clear', frame: '#4a3f36',
    winW: 1.2, winH: 1.6, module: 3.2, surrounds: true, ledges: true, front: { facing: 57 },
    gables: { n: 1, pitch: 0.45, colour: '#5a4337', finish: 'metal', overhang: 0.9 },
    extra: {
      ground: {
        skin: [{ sides: { facing: 57 }, skin: { kind: 'curtain', module: 2.2, mullion: '#e9e9e6', glass: glass('dark', { lit: 'always' }), spandrel: { h: 0.6, colour: '#2d5fa8' } } }],
        colonnade: { inset: 1.2, module: 4.0, colW: 0.5, colour: '#f1f0eb' },
      },
      parts: [{ anchor: { side: { facing: 57 }, at: 0.5, w: 9, d: 0.2, out: 2.4 }, round: 1.2, floors: [1, 2],
        skin: [{ skin: { kind: 'punched', wall: '#ece8e1', finish: 'render', module: 3.0, win: [1.8, 1.4], sill: 0.9, reveal: 0.15, frame: '#4a3f36', glass: glass('dark') } }],
        roof: { parapet: 0.4, coping: '#5d5550' } }],
      plinth: 1.0, plinthWall: { colour: '#ebebe7', finish: 'render' },
    } }),
  // Consolidated Bank Ghana (CBG): a white two-storey block with a flat roof and parapet, its windows behind grey-white
  // horizontal louvres, the entrance under a dark grey porch fascia (the bank's sign left out). ref: SV Aug 2024
  // (5.59780,-0.22318 h74) and (5.59809,-0.22334 h109)
  bld('w644504178', 'Consolidated Bank Ghana', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#eeeeeb', win: 'louvre', frame: '#a5a8a8', winW: 1.6, winH: 1.2,
    module: 3.6, front: { facing: 241 }, parapet: 1.0,
    extra: { ground: { canopies: [{ sides: { facing: 241 }, at: 0.5, w: 4.5, depth: 1.2, h: 3.3, t: 0.6, colour: '#3c3e42' }] } } }),
  // Mensfam Hostel: a three-storey block of pale green render with white bands and frames under a hipped grey sheet
  // roof, standing behind the grey and red corner block; seen only in part, from J.A. Kufuor Avenue and over the sheds.
  // ref: SV Aug 2024 (5.59745,-0.22314 h282) and (5.59735,-0.22309 h302, from its neighbour's view)
  bld('w646474591', 'Mensfam Hostel', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#a9cbb6', trim: '#eceee9', win: 'dark', frame: '#e8ebe6', winW: 1.2, winH: 1.4,
    module: 3.2, ledges: true, roof: 'hip', roofColour: '#6e7a74', pitch: 0.25, eaves: 0.7 }),
  // The grey and red block, its north part (see greyRed above; the legal chambers' sign left out). ref: SV Aug 2024
  // (5.59764,-0.22325 h250) and (5.59735,-0.22309 h302)
  greyRed('w646474563', 60, false),
  // A two-storey block: white piers and grilled shopfronts on the ground floor, the upper floor a band of dark blue
  // glass with a few panes tilted open, a low hipped sheet roof (the oil brand's sign left out). ref: SV Aug 2024
  // (5.59770,-0.22313 h77) and (5.59790,-0.22324 h110)
  bld('w644504180', '', { floors: 2, groundH: 4.0, floorH: 3.6, wall: '#efefec', front: { facing: 241 }, roof: 'hip', roofColour: '#a48f77', pitch: 0.22, eaves: 0.6,
    extra: { skin: [
      { sides: { facing: 241 }, floors: [0, 0], skin: { kind: 'shops', module: 4.2, pier: '#efefec', glazed: 0.4, shutters: ['#c9cbcc'], openH: 3.0 } },
      { sides: { facing: 241 }, skin: { kind: 'curtain', module: 1.4, mullion: '#d9dcdf', glass: glass('blue', { tint: '#21416f' }) } },
      { skin: { kind: 'punched', wall: '#efefec', finish: 'render', module: 4.0, win: [1.2, 1.3], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } },
    ] } }),
  // The grey and red block, its corner on J.A. Kufuor Avenue with the curved glass bay (see greyRed above). ref: SV Aug
  // 2024 (5.59764,-0.22325 h227) and (5.59735,-0.22309 h290)
  greyRed('ob@-371.9,-1383.4', 64, true),
  // Henry Djaba House (the name on its stair head): a 1960s three-storey block of ochre render behind a high white wall,
  // two bays of balconies with thin white rails and hood slabs, concrete fins over the stairs between them, small
  // windows in surrounds at the ends, a flat roof. ref: SV Aug 2024 (5.59707,-0.22279 h60) and (5.59737,-0.22295 h103)
  bld('w644504182', 'Henry Djaba House', { floors: 3, groundH: 3.4, floorH: 3.3, wall: '#d7be8c', trim: '#cbb17f', win: 'dark', frame: '#3e3a36', winW: 1.4,
    winH: 1.4, module: 3.4, surrounds: true, front: { facing: 242 }, balcony: { floors: [1, 2], every: 2, w: 2, depth: 1.3, rail: 'bars', colour: '#ebe9e4' },
    parapet: 0.5, plant: 1 }),
  // A new university building going up behind the sheet fence of Ghana Communication Technology University: a concrete
  // frame of three storeys under props and formwork, a concrete pump and a tower crane beside it (not drawn).
  // ref: SV Aug 2024 (5.59689,-0.22286 h270) and (5.59656,-0.22269 h295)
  frame('w609835628', 3, { floorH: 3.4, frame: '#aaa69d', infill: '#7d776d' }),
  // H&T Company Ltd (its name on the gable and the compound wall): a big warehouse of cream-yellow walls under a low
  // gable roof of pale sheet, blue tarpaulin sheds along its front behind the wall. ref: SV Aug 2024
  // (5.59664,-0.22256 h42) and Mar 2016 (5.59691,-0.22271 h87)
  shed('w644507128', 'H&T Company Ltd', 7.0, '#e2d5a4', '#b6b2a6', { roof: 'gable', wallMat: 'block', pitch: 0.18 }),
  // The gate of Ghana Communication Technology University (its name on the portal): two two-storey towers of white
  // render framed in blue, joined by a portico on white columns whose deep white fascia carries the name and a blue
  // stripe (the crests left out). ref: SV Aug 2024 (5.59656,-0.22269 h269) and (5.59639,-0.22260 h305)
  {
    id: 'w1548788296', name: 'Ghana Communication Technology University', floors: 1, groundH: 8.0,
    skin: [{ skin: { kind: 'open', module: 3.6, colW: 0.6, colour: '#f2f2ee', fascia: 1.8, fasciaColour: '#f2f2ee', stripe: '#2f6fc0' } }],
    roof: { parapet: 0, deck: '#dcdcd8' },
    parts: [151, 331].map((f) => ({
      anchor: { side: { facing: f }, at: 0.5, w: 7.3, d: 5.0, out: 0.1 }, floors: [0, 1] as [number, number], floorH: 4.4,
      skin: [{ skin: { kind: 'punched' as const, wall: '#f0f0ec', finish: 'render' as const, module: 3.0, win: [0.9, 1.8] as [number, number], sill: 0.8, reveal: 0.12, frame: '#2f5fae', glass: glass('blue') } }],
      roof: { parapet: 0.6, coping: '#2f6fc0' },
    })),
  },
  // A university block of four storeys: white render, cantilevered balconies with solid yellow fronts and railings, a
  // tall screen of white blocks pierced with slots in blue frames over the stairs (not drawn), white-framed windows,
  // a flat roof with blue edges (the banners left out). ref: SV Aug 2024 (5.59607,-0.22243 h241) and
  // (5.59577,-0.22228 h285)
  bld('w655101816', '', { floors: 4, groundH: 3.6, floorH: 3.3, wall: '#eeeeea', trim: '#e6c057', win: 'clear', frame: '#e6e6e2', winW: 1.4, winH: 1.4,
    module: 3.2, front: { facing: 58 }, balcony: { floors: [1, 3], every: 2, w: 2, depth: 1.4, rail: 'solid', colour: '#e6c057' },
    extra: { roof: { parapet: 0.9, coping: '#3f6fb8' } } }),
  // Ellebal House (its name on the sign at the entrance): a two-storey shopping court round a car park, cream render
  // with a maroon fascia, shops behind square columns on the ground floor, a gallery with railings along the first,
  // hipped roofs of dark sheet; a three-storey block at the south end of the road front not drawn apart (estate
  // agent's billboard left out). ref: SV Aug 2024 (5.59580,-0.22212 h48) and (5.59612,-0.22229 h97)
  bld('w609835632', 'Ellebal House', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#e5d8bc', trim: '#8a4b3c', win: 'dark', bars: '#4a4440', winW: 1.4, winH: 1.4,
    module: 3.4, front: 'all', shops: 'all', balcony: { sides: 'all', floors: [1, 1], every: 1, w: 1, depth: 1.6, rail: 'bars', colour: '#5a4a44', slab: '#e5d8bc' },
    roof: 'hip', roofColour: '#5e4a42', pitch: 0.2, eaves: 0.8 }),
  // Resitech (its name on the gable): a long warehouse of grey-white render, its gable end to the road, small barred
  // windows along the side, a rusty red sheet roof; a green steel carport beside it (another outline).
  // ref: SV Aug 2024 (5.59528,-0.22181 h47) and (5.59558,-0.22200 h103)
  shed('w644510546', 'Resitech', 6.5, '#dedbd2', '#b4704c', { roof: 'gable', wallMat: 'block', pitch: 0.25 }),
  // The lower warehouse beside it: grey-white render, a red door and windows in the gable end to the road, a rusty red
  // sheet gable roof. ref: SV Aug 2024 (5.59518,-0.22175 h48) and (5.59548,-0.22194 h103)
  shed('w644510547', '', 4.5, '#dcd8ce', '#b06c48', { roof: 'gable', wallMat: 'block', pitch: 0.2 }),
  // A three-storey block of ochre render below the raised road, a few small windows, a flat stained roof. ref: SV Aug
  // 2024 (5.59416,-0.22103 h58) and (5.59439,-0.22119 h90)
  bld('w609835633', '', { floors: 3, groundH: 3.3, floorH: 3.1, wall: '#d6b45e', win: 'dark', winW: 1.0, winH: 1.1, module: 4.5, parapet: 0.6 }),
  // The bank booths at the National Police Training School gate: a dark grey cash-machine kiosk under a flat blue
  // canopy, an orange one beside it (drawn grey; the banks' signs left out). ref: SV Aug 2024 (5.59368,-0.22086 h230)
  // and (5.59343,-0.22070 h286)
  bld('ob@-110.9,-1820.6', '', { floors: 1, groundH: 3.0, wall: '#3a3c40', trim: '#2c5fae', blank: 'all', parapet: 0.4, canopy: { depth: 1.2 } }),
  // The National Police Training School gatehouse: a single storey of white render with a blue base under a red hipped
  // roof, a porch at the front. ref: SV Aug 2024 (5.59368,-0.22086 h231) and (5.59343,-0.22070 h277)
  kernel('ob@-117.7,-1824.1', '', 1, '#f0f0ec', '#b0443a', { roof: 'hip', pitch: 0.45, eaves: 0.6, groundH: 3.2 }),
  // A long two-storey block below the raised road: white render, doors and windows along it, an outside stair at the
  // north end, a low green sheet roof. ref: SV Aug 2024 (5.59299,-0.22023 h60) and (5.59322,-0.22038 h93)
  kernel('w644483083', '', 2, '#e3e0d6', '#4f8a6e', { roof: 'hip', pitch: 0.15, eaves: 0.6, groundH: 3.0, floorH: 2.9 }),
];
