// Dr. Busia High Street through Odorkor, from the ASA Savings and Loans head office past Anointed House, the Hindu
// Monastery, Odorkor Post Office and Kpogas Furniture to Darkuman junction, Gloryland Hotel and Marshalls University
// College, batch 2 (the route streets). Street View look-only, Aug and Sept 2024 (Feb 2016 where nothing newer was
// taken). Written from the batch file.
import { bld, office, kernel, frame, glass } from '../kit';
import type { HeroSpec, Hex, PunchedSkin, SkinRule } from '../types';

/** A `bld` spec with extra skin rules put in front of its own (first match wins). */
const withRules = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });

/** Rendered wall with punched windows, for the rules and parts `bld` does not write itself. */
const punched = (wall: Hex, o: Partial<PunchedSkin> = {}): PunchedSkin => ({
  kind: 'punched', wall, finish: 'render', module: 3.0, win: [1.2, 1.4], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('dark'), ...o,
});

/** Anointed House's silver mirror glass. */
const MIRROR = glass('mirror', { tint: '#8ea6bb' });

/** The pink five-storey block of Marshalls University College: blue glass in thick red-brown surrounds, a flat roof. */
const marshalls = (id: string, name: string, extra?: Partial<HeroSpec>): HeroSpec =>
  bld(id, name, { floors: 5, groundH: 3.6, floorH: 3.2, wall: '#ebd5c7', trim: '#b5513a', win: 'blue', winW: 1.9, winH: 1.4, module: 3.3, frame: '#ecebe6',
    surrounds: true, front: { facing: 212 }, parapet: 1.0, extra });

export const specs: HeroSpec[] = [
  // Two storeys of bare grey cement render: three arched windows with bars along the upper floor, a row of shops behind
  // steel grilles between square columns below, a low hipped roof of dark sheet behind a thin fascia (the red steel
  // stair at the east end and the kiosks and lean-to in front left out).
  // ref: SV Aug 2024 (5.57912,-0.26730 h148) and (5.57918,-0.26709 h195)
  bld('w1363869992', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#b9b4ab', win: 'dark', winW: 1.3, winH: 1.5, module: 5.5, bars: '#3b3d3f',
    front: { facing: 347 }, shops: true, shopModule: 3.6, shutters: ['#5d6063', '#4c4f52'], shopsGlazed: 0, roof: 'hip', roofColour: '#55595b', pitch: 0.15,
    eaves: 0.5 }),
  // ASA Savings and Loans, head office: three storeys set back behind a car park, the front green with yellow round the
  // top floor's windows and a deep yellow parapet band all round (the name on it left out); wide white steel windows of
  // many small panes, four bays a floor, the banking hall glazed behind posters; the sides white.
  // ref: SV Aug 2024 (5.57918,-0.26709 h154) and (5.57923,-0.26689 h190)
  withRules(bld('w1363872064', 'ASA Savings and Loans', { floors: 3, groundH: 4.2, floorH: 3.4, wall: '#e8e7e1', trim: '#e2a93b', win: 'clear', winW: 3.3,
    winH: 1.8, sill: 0.8, module: 4.4, frame: '#e9e9e4', front: { facing: 347 }, parapet: 1.4 }), [
    { sides: { facing: 347 }, floors: [0, 0], skin: { kind: 'shops', module: 4.4, pier: '#2f7d58', finish: 'render', openH: 3.4, closed: 0, glazed: 0.9 } },
    { sides: { facing: 347 }, floors: [1, 1], skin: punched('#2f7d58', { module: 4.4, win: [3.3, 1.8], sill: 0.8, lights: 4, frame: '#e9e9e4', glass: glass('clear') }) },
    { sides: { facing: 347 }, floors: [2, 2], skin: punched('#e2a93b', { module: 4.4, win: [3.3, 1.8], sill: 0.8, lights: 4, frame: '#e9e9e4', glass: glass('clear') }) },
  ]),
  // Three storeys in faded cream render: offices and shops behind dark doors on the ground floor, a balcony with black
  // decorative railings along the first floor, the top floor a row of small arched windows either side of a loggia of
  // two wide arches; flat roof behind a parapet (the banners left out).
  // ref: SV Aug 2024 (5.57923,-0.26689 h154) and (5.57929,-0.26668 h195)
  bld('w1363872063', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#dcc58f', trim: '#cab17f', win: 'dark', winW: 0.9, winH: 1.5, perModule: 2, module: 3.4,
    frame: '#3a3833', front: { facing: 349 }, shops: true, shopsClosed: 0.4, shopsGlazed: 0.2, shutters: ['#3d3b38', '#6d6a63'], ledges: true,
    balcony: { floors: [1, 1], rail: 'lattice', colour: '#2a2a2a', depth: 1.1 }, parapet: 0.8 }),
  // Ernest Chemists: four storeys in cream render across the road, brown-framed windows in pairs, a few small barred
  // balconies, a cornice under the parapet; the pharmacy's glazed shopfronts under a green sheet awning along the
  // ground floor (the company's signs and the tenants' boards left out).
  // ref: SV Aug 2024 (5.57954,-0.26636 h358) and (5.57949,-0.26657 h28)
  bld('w1363873866', 'Ernest Chemists', { floors: 4, groundH: 4.0, floorH: 3.1, wall: '#e8dab4', trim: '#d8c69b', win: 'dark', winW: 1.0, winH: 1.4, perModule: 2,
    module: 3.4, frame: '#6a4a32', front: { facing: 160 }, shops: true, shopModule: 3.8, shopsClosed: 0.1, shopsGlazed: 0.6, awnings: ['#3f7d4f'], awningD: 1.8,
    ledges: true, parapet: 1.0, plant: 1 }),
  // Anointed House: a narrow front of silver mirror glass on the road, framed in deep blue: a glazed lobby between blue
  // columns, two floors of glass, the top floor a glass box standing out between blue bands under a blue parapet (the
  // name on top left out); the long sides white render with blue-framed windows.
  // ref: SV Aug 2024 (5.57966,-0.26597 h336) and (5.57957,-0.26625 h10)
  office('w1363873865', 'Anointed House', { floors: 4, glass: MIRROR, mullion: '#c3cad1', module: 1.6, floorH: 3.3, groundH: 4.0,
    extra: {
      skin: [
        { sides: { facing: 168 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.5, mullion: '#2b3f9e', mullionW: 0.35, glass: glass('dark', { lit: 'always' }) } },
        { sides: { facing: 168 }, skin: { kind: 'curtain', module: 1.6, mullion: '#c3cad1', glass: MIRROR } },
        { skin: punched('#ecebe6', { frame: '#2b3f9e', glass: glass('blue') }) },
      ],
      tiers: [{ floors: [0, 2] }, { floors: [3, 3], inset: -0.6, cap: { d: 0.1, h: 0.6, colour: '#2b3f9e' },
        skin: [{ skin: { kind: 'curtain', module: 1.6, mullion: '#c3cad1', glass: MIRROR, spandrel: { h: 0.9, colour: '#2b3f9e' } } }] }],
      roof: { parapet: 1.3, coping: '#2b3f9e', plant: [{ w: 4, d: 3, h: 2.4 }] },
    } }),
  // Behind the cement depot's open shed on the road: two storeys of white walls under a grey hipped sheet roof, only
  // its top seen over the shed. ref: SV Aug 2024 (5.57946,-0.26610 h160) and (5.57952,-0.26590 h196)
  kernel('w1363872046', '', 2, '#e6e4de', '#7b8086', { roof: 'hip', pitch: 0.25 }),
  // One outline holding two blocks of shops: the east half three storeys in white, lock-ups below, a first floor of
  // glazed shopfronts behind a gallery with black railings, a band of dark windows above; the west half two storeys in
  // beige with a few windows and small balconies, behind the one-storey shops in front of it (the shop boards left out).
  // ref: SV Aug 2024 (5.57964,-0.26551 h192)
  withRules(bld('w1363872039', '', { floors: 2, groundH: 4.2, floorH: 3.6, wall: '#d7c9a8', trim: '#c9b58f', win: 'dark', winW: 1.4, winH: 1.3, module: 3.4,
    front: { facing: 342 }, shops: true, shopsClosed: 0.3, parapet: 0.8,
    extra: {
      parts: [{ anchor: { side: { facing: 342 }, at: 0.296, w: 20.4, d: 9.6, out: 0.15 }, floors: [0, 2],
        skin: [
          { sides: { facing: 342 }, floors: [0, 0], skin: { kind: 'shops', module: 3.4, pier: '#ecebe6', finish: 'render', openH: 3.2, closed: 0.2, glazed: 0.3 } },
          { sides: { facing: 342 }, floors: [1, 1], skin: punched('#ecebe6', { module: 3.4, win: [2.6, 2.3], sill: 0.3, frame: '#4a4d50', glass: glass('clear', { lit: 'always' }) }) },
          { sides: { facing: 342 }, skin: punched('#ecebe6', { module: 2.8, win: [1.8, 0.9], sill: 1.3 }) },
          { skin: punched('#ecebe6', { module: 5.0, win: [0.9, 1.0] }) },
        ],
        balconies: [{ sides: { facing: 342 }, floors: [1, 1], depth: 1.4, slab: '#ecebe6', rail: 'lattice', railColour: '#2b2b2b' }],
        roof: { parapet: 0.8, coping: '#ecebe6' } }],
    } }), [{ sides: { facing: 71 }, skin: punched('#ecebe6', { module: 5.0, win: [0.9, 1.0] }) }]),
  // Admabs, a tyre dealer: two storeys clad in blue panels with red bands at the first floor and along the parapet,
  // red-framed windows upstairs and a glazed showroom bay standing out from the front; workshop bays with grey roller
  // shutters below (the names and the billboard left out). ref: SV Aug 2024 (5.57993,-0.26509 h357) and
  // (5.57984,-0.26534 h31)
  bld('w1365012869', 'Admabs', { floors: 2, groundH: 4.4, floorH: 3.8, wall: '#2c43a6', finish: 'acp', trim: '#cf2a2f', win: 'clear', winW: 1.5, winH: 1.1, sill: 1.2,
    module: 5.0, frame: '#cf2a2f', surrounds: true, front: { facing: 148 }, shops: true, shopModule: 4.2, shutters: ['#b9bcbf', '#a9acaf'], shopsClosed: 0.4,
    shopsGlazed: 0.15, canopy: { depth: 0.5, colour: '#cf2a2f' }, parapet: 0.9,
    extra: {
      parts: [{ anchor: { side: { facing: 148 }, at: 0.5, w: 6.5, d: 1.0, out: 0.7 }, floors: [1, 1],
        skin: [{ skin: { kind: 'curtain', module: 1.3, mullion: '#e6e6e2', glass: glass('clear') } }],
        roof: { parapet: 0.9, coping: '#cf2a2f' } }],
    } }),
  // Three storeys under a red sheet roof with deep eaves: a green ground floor with a red shutter, a white first floor
  // with a white-balustered balcony along the front, the top floor faced in red brick with tall arched windows. Seen
  // finished at the edge of the Aug 2024 view; the Feb 2016 views show it in bare block.
  // ref: SV Feb 2016 (5.57962,-0.26514 h216) and (5.57970,-0.26489 h233), Aug 2024 (5.57964,-0.26551 h192)
  withRules(bld('w1363872038', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#e6e3da', base: '#86b39a', trim: '#ebe9e2', win: 'green', winW: 1.4, winH: 1.6,
    module: 3.6, frame: '#ebe9e2', front: { facing: 341 }, shops: true, shopModule: 4.0, shutters: ['#8a3f2e'], shopsClosed: 0.6, shopsGlazed: 0,
    balcony: { floors: [1, 1], rail: 'bars', colour: '#eeede8', depth: 1.2 }, roof: 'hip', roofColour: '#9c4634', pitch: 0.4, eaves: 0.6 }), [
    { sides: { facing: 341 }, floors: [2, 2], skin: punched('#a65b44', { finish: 'brick', module: 3.6, win: [1.5, 1.9], sill: 0.6, frame: '#e2ded4', glass: glass('clear') }) },
  ]),
  // w1363872037, behind the brick-topped block, and w1365012989, a small hut under the monastery's trees, are hidden in
  // every picture: left to the procedural shell.
  // The Hindu Monastery of Africa's second block, beside the temple: one tall storey in white with a white balustrade
  // round the roof at the height of the temple's terrace, half hidden by the trees and the compound wall.
  // ref: SV Feb 2016 (5.57965,-0.26506 h165), Sept 2024 (5.57974,-0.26480 h208) and (5.57976,-0.26472 h203)
  bld('w1365012980', '', { floors: 1, groundH: 4.0, wall: '#efeee9', win: 'dark', winW: 1.4, winH: 1.8, sill: 0.8, module: 3.4, frame: '#d6d4ce', parapet: 1.0 }),
  // The Hindu Monastery of Africa: the temple, white, a tall ground floor of wide openings under a balustraded
  // terrace, the upper floor set back, a white dome with a gold finial on top (stepped rings stand for the dome).
  // ref: SV Feb 2016 (5.57968,-0.26498 h173), (5.57962,-0.26514 h167), (5.57970,-0.26489 h200); Sept 2024
  // (5.57976,-0.26472 h203)
  bld('w1365012985', 'Hindu Monastery of Africa', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#f1f0eb', win: 'dark', winW: 1.3, winH: 1.6, module: 3.0,
    frame: '#d9d7d1', parapet: 0.6,
    extra: {
      tiers: [{ floors: [0, 0] }, { floors: [1, 1], inset: 1.5 }],
      parts: [
        { rect: [0, 0, 5.6, 5.6], round: 2.8, floors: [2, 2], base: 2, floorH: 0.9, skin: [{ skin: { kind: 'solid', wall: '#f3f2ee' } }], roof: { parapet: 0, deck: '#f3f2ee' } },
        { rect: [0, 0, 4.8, 4.8], round: 2.4, floors: [3, 3], base: 2, floorH: 0.9, skin: [{ skin: { kind: 'solid', wall: '#f3f2ee' } }], roof: { parapet: 0, deck: '#f3f2ee' } },
        { rect: [0, 0, 3.6, 3.6], round: 1.8, floors: [4, 4], base: 2, floorH: 0.9, skin: [{ skin: { kind: 'solid', wall: '#f3f2ee' } }], roof: { parapet: 0, deck: '#f3f2ee' } },
        { rect: [0, 0, 2.2, 2.2], round: 1.1, floors: [5, 5], base: 2, floorH: 0.9, skin: [{ skin: { kind: 'solid', wall: '#f3f2ee' } }], roof: { parapet: 0, deck: '#f3f2ee' } },
        { rect: [0, 0, 0.6, 0.6], round: 0.3, floors: [6, 7], base: 2, floorH: 0.9, skin: [{ skin: { kind: 'solid', wall: '#c9a03c', finish: 'metal' } }],
          roof: { parapet: 0, deck: '#c9a03c' } },
      ],
    } }),
  // Two storeys of shops in mustard-yellow render with white pilasters and a white band under the eaves: big
  // white-framed windows upstairs, lock-ups with brown doors under rusty sheet awnings below, a concrete landing and
  // stair at the east end; a green sheet roof with two small gables over the front.
  // ref: SV Sept 2024 (5.57985,-0.26443 h197) and (5.57994,-0.26414 h233)
  bld('w1365012943', '', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#e7c76a', trim: '#eeede6', win: 'clear', winW: 1.6, winH: 1.3, module: 3.8, frame: '#f0efe9',
    pilasters: true, front: { facing: 337 }, shops: true, shopModule: 3.6, shutters: ['#5c3b2b', '#6b4a33'], shopsClosed: 0.5, shopsGlazed: 0,
    awnings: ['#9a5a3e', '#9b9d9a'], awningD: 1.6, roof: 'hip', roofColour: '#87b889', pitch: 0.3, eaves: 0.7 }),
  // w1365012950 stands behind the yellow block and the electronics shop and is hidden in both pictures; w1365012835 and
  // w1365023909 (the Puma station's outlines) have only Feb 2016 pictures, which show a two-storey depot of another
  // shape where they are now: all three left to the procedural shell.
  // One tall storey in white under a dark blue-grey hipped sheet roof with a small gable over the front, a row of
  // dark-framed windows, behind a wall topped with wire. ref: SV Aug 2024 (5.58060,-0.26304 h358) and
  // (5.58064,-0.26283 h326)
  kernel('ob@-4772.6,-3203.5', '', 1, '#ecebe6', '#4d5b78', { roof: 'hip', pitch: 0.35, groundH: 4.2 }),
  // Odorkor Post Office: one storey in cream render under a low hipped grey-green sheet roof with deep eaves, behind a
  // white fence. ref: SV Aug 2024 (5.58067,-0.26234 h45) and (5.58069,-0.26204 h349)
  kernel('ob@-4668.4,-3219.9', 'Odorkor Post Office', 1, '#e9ddc0', '#8c9d80', { roof: 'hip', pitch: 0.2, groundH: 3.4, eaves: 0.8 }),
  // Seen down the side lane past the yellow shops: two storeys in pale grey under a dark red hipped roof.
  // ref: SV Aug 2024 (5.58034,-0.26207 h218)
  kernel('w1365023991', '', 2, '#dddad2', '#9a3f35', { roof: 'hip', pitch: 0.3 }),
  // A three-storey corner block in stained white render: red roller shutters along the ground floor with the stair door
  // between, balconies with salmon-pink steel railings along the first and second floors, red panels round the top
  // under a brown gabled roof (the paint advert on the east wall left out).
  // ref: SV Aug 2024 (5.58034,-0.26207 h200) and (5.58031,-0.26174 h248)
  bld('w1365023983', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#d8d4cb', trim: '#c8453b', win: 'clear', winW: 1.5, winH: 2.0, sill: 0.2, module: 3.2,
    frame: '#9b4234', front: { facing: 349 }, shops: true, shopModule: 3.2, shutters: ['#b9342e', '#a52f2a'], shopsClosed: 0.9, shopsGlazed: 0,
    balcony: { floors: [1, 2], rail: 'bars', colour: '#c9907e', depth: 1.3 }, roof: 'gable', roofColour: '#8a5f46', pitch: 0.3, eaves: 0.3,
    extra: { tiers: [{ floors: [0, 2], cap: { d: 0.3, h: 0.9, colour: '#c8453b' } }] } }),
  // Two storeys in salmon pink at the back of a yard: barred windows, a brown double door, two big rust-red steel water
  // tanks on a platform on the flat roof (the factory's signboard at the gate left out).
  // ref: SV Aug 2024 (5.58038,-0.26082 h34) and (5.58051,-0.26113 h67)
  bld('w1364303942', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#e8b8a7', win: 'dark', winW: 1.2, winH: 1.2, module: 3.4, bars: '#3d3d3d', front: { facing: 200 },
    extra: { roof: { parapet: 0.6, coping: '#e8b8a7', plant: [
      { w: 4.6, d: 4.6, h: 3.0, at: [-4.5, 0], colour: '#9a3b2b' }, { w: 4.6, d: 4.6, h: 3.0, at: [0.5, 0], colour: '#9a3b2b' }] } } }),
  // w1364303937 stands behind the furniture showroom and is hidden in both pictures: left to the procedural shell.
  // Kpogas Furniture: a long three-storey showroom, orange bands at every floor between continuous blue glass, the
  // ground floor glazed between orange piers with roller shutters at the west end, a red-orange sheet roof with a gable
  // over the middle of the front (the banners left out). ref: SV Sept 2024 (5.57985,-0.26053 h176) and
  // (5.57969,-0.26025 h243)
  { id: 'w621523803', name: 'Kpogas Furniture', floors: 3, groundH: 4.4, floorH: 3.6,
    skin: [
      { sides: { facing: 31 }, floors: [0, 0], skin: { kind: 'shops', module: 4.0, pier: '#e8582c', finish: 'render', openH: 3.4, glazed: 0.65, closed: 0.3, shutters: ['#a5a8aa'] } },
      { skin: { kind: 'ribbon', band: '#e8582c', finish: 'render', glassH: 2.3, sill: 0.5, module: 1.8, mullion: '#d9dcde', glass: glass('blue'), bandD: 0.15 } },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#c4532f', wall: '#e8582c', pitch: 0.22, overhang: 0.6, roofOnly: true } },
  // International Central Gospel Church: two storeys in cream render under a maroon hipped sheet roof with green
  // fascias and a small gable over the middle of the front (the church's board in it left out); bands of
  // white-framed blue windows upstairs; the upper floor carried over the shops on blue square columns, the shops under
  // orange and beige awnings. ref: SV Sept 2024 (5.57964,-0.26018 h187) and (5.57948,-0.25992 h262)
  bld('w1364303939', 'International Central Gospel Church', { floors: 2, groundH: 4.0, floorH: 3.6, wall: '#e6dec8', win: 'blue', winW: 3.0, winH: 1.4, module: 3.8,
    frame: '#ecebe6', front: { facing: 34 }, shops: true, shopModule: 3.8, shutters: ['#2d4f8c', '#5b3a2a'], shopsClosed: 0.4, shopsGlazed: 0.1,
    awnings: ['#e2683e', '#cdbfa4'], arcade: { depth: 1.6, module: 3.8, colour: '#2d4f8c' }, canopy: { depth: 1.6, colour: '#e6dec8' },
    roof: 'hip', roofColour: '#8c3c34', pitch: 0.28, eaves: 0.6 }),
  // Two storeys behind a tree: shops in salmon render on the ground floor, the upper floor faced in grey-buff
  // block-pattern tiles with gridded windows and a balcony with dark railings, a tall plain grey parapet.
  // ref: SV Aug 2024 (5.57968,-0.25955 h19) and (5.57982,-0.25981 h63)
  bld('w1364813335', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#b7ad9a', finish: 'brick', base: '#e2b4a5', trim: '#a8a294', win: 'clear', winW: 2.0,
    winH: 1.4, module: 3.4, frame: '#3a3a38', front: { facing: 212 }, shops: true, shopsClosed: 0.4, balcony: { floors: [1, 1], rail: 'bars', colour: '#2e2e2e', depth: 1.2 },
    parapet: 1.5 }),
  // Hudgsins House (the name on the fascia): two storeys in mustard yellow, shops with glazed fronts and rusty sheet
  // awnings below, brown-shuttered windows and a balcony with black decorative railings upstairs, a deep yellow fascia
  // slab over the first floor; on top a third storey going up in bare sandcrete block with open window holes, steel
  // trusses and rebar above it (the boards left out). ref: SV Aug 2024 (5.57927,-0.25892 h13) and (5.57937,-0.25910 h69)
  withRules(bld('w621523790', 'Hudgsins House', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#e6b53c', trim: '#e3b13a', win: 'dark', winW: 1.6, winH: 1.6,
    module: 3.4, frame: '#6b2f2a', front: { facing: 213 }, shops: true, shopModule: 3.6, shopsClosed: 0.2, shopsGlazed: 0.3, shutters: ['#7a3b2c'],
    awnings: ['#a85a3c'], balcony: { floors: [1, 1], rail: 'lattice', colour: '#2a2a2a', depth: 1.0 },
    extra: { tiers: [{ floors: [0, 1], cap: { d: 0.8, h: 0.7, colour: '#e3b13a' } }, { floors: [2, 2] }], roof: { parapet: 0.3, coping: '#a5a093', deck: '#8d887f' } } }), [
    { floors: [2, 2], skin: punched('#a8a397', { finish: 'concrete', module: 3.0, win: [1.8, 1.8], sill: 0.6, reveal: 0.2, frame: '#55534f',
      glass: { tint: '#1e1f20', refl: 0.05, rooms: false, lit: 'never' } }) },
  ]),
  // Behind Hudgsins House: an unfinished concrete frame of five storeys, open floors between the slabs, timber
  // formwork and props on the top slab. ref: SV Aug 2024 (5.57922,-0.25884 h22)
  frame('w1364813325', 5),
  // w1365966719 stands behind the florist's row and the yellow block on the south road and is hidden in both
  // pictures: left to the procedural shell.
  // Two storeys in lime green under a red-brown hipped sheet roof, behind a building site's hoarding (the slab going up
  // in front is not this outline). ref: SV Aug 2024 (5.57889,-0.25829 h16) and (5.57899,-0.25846 h64)
  kernel('w1362962904', '', 2, '#94d35e', '#9a5546', { roof: 'hip', pitch: 0.28 }),
  // Two storeys of shops: the ground floor in salmon render with brown steel lock-up doors and two open shops under the
  // overhang of the first floor; the first floor in off-white with big windows behind white collapsible grilles between
  // salmon pilasters, flat roof (the boards left out). ref: SV Sept 2024 (5.57846,-0.25821 h245) and
  // (5.57833,-0.25800 h279)
  bld('w1362655244', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#ebe5d6', base: '#e8b597', trim: '#e3a283', win: 'clear', winW: 2.2, winH: 1.7,
    module: 3.0, frame: '#d9d9d4', bars: '#cfd0cc', pilasters: true, front: { facing: 30 }, shops: true, shopModule: 3.4, shutters: ['#8d4a31', '#7c4430'],
    shopsClosed: 0.7, shopsGlazed: 0.1, canopy: { depth: 1.1, colour: '#e8b597' }, parapet: 0.8 }),
  // Three storeys in patchy buff render under a brown hipped roof, small dark windows, seen over the scrub behind the
  // chapel's row. ref: SV Sept 2024 (5.57821,-0.25779 h251)
  kernel('w1362655253', '', 3, '#ded3b6', '#8f4b3d', { roof: 'hip', pitch: 0.25 }),
  // Perez Chapel International, The Fruitful Vine, Odorkor branch: two storeys, lock-up shops with red-brown steel
  // doors under rusty sheet awnings below, the chapel upstairs behind a gallery with cream railings between yellow
  // pillars, a cream parapet band carrying the church's name (left out).
  // ref: SV Sept 2024 (5.57846,-0.25821 h172) and (5.57833,-0.25800 h256)
  bld('w1362955033', 'Perez Chapel International, Odorkor branch', { floors: 2, groundH: 3.8, floorH: 3.8, wall: '#e9d491', trim: '#ece6cf', win: 'dark', winW: 2.4,
    winH: 1.8, module: 3.0, frame: '#5a4636', front: { facing: 32 }, shops: true, shopModule: 3.4, shutters: ['#8f3d2e', '#7a4433'], shopsClosed: 0.6,
    shopsGlazed: 0, awnings: ['#6e7275', '#8b5a41'], awningD: 1.8, balcony: { floors: [1, 1], rail: 'bars', colour: '#dccf9e', depth: 1.6 }, parapet: 1.3 }),
  // w621523791 stands behind the Duke & Duchess shop block and is hidden in both pictures: left to the procedural shell.
  // Three storeys in tan render under a red hipped sheet roof with deep eaves: white-framed windows, balconies along
  // the first and second floors (arched openings on the second), shops under a beige sheet canopy below (the boards
  // left out). ref: SV Aug 2024 (5.57845,-0.25780 h57) and (5.57862,-0.25808 h94)
  bld('w621523792', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#d9a67f', trim: '#d1a07c', win: 'clear', winW: 1.4, winH: 1.3, module: 3.4, frame: '#efeee8',
    front: { facing: 209 }, shops: true, shopsClosed: 0.4, shopsGlazed: 0.1, shutters: ['#6a4a35'], canopy: { depth: 1.6, colour: '#cbbfa8' },
    balcony: { floors: [1, 2], rail: 'bars', colour: '#8f8f8a', depth: 1.3 }, roof: 'hip', roofColour: '#ad4a3e', pitch: 0.3, eaves: 0.7 }),
  // w1362961347 stands behind Gloryland Hotel and the white block and is hidden in both pictures: left to the
  // procedural shell.
  // A low shed of ply and sheet walls under a blue-grey sheet roof at Glory Land junction, behind the college's fence.
  // ref: SV Aug 2024 (5.57825,-0.25747 h22) and (5.57839,-0.25769 h101)
  kernel('w1362955032', '', 1, '#d2c8b4', '#7d8b96', { roof: 'gable', pitch: 0.18, groundH: 2.8 }),
  // Gloryland Hotel: five storeys, a pink ground floor on a stone-faced plinth with the entrance up a flight of steps;
  // four floors of deep tan balconies with solid fronts, strips of dark stone facing between some bays (left out), flat
  // roof (the sign left out). ref: SV Sept 2024 (5.57812,-0.25765 h175), (5.57798,-0.25742 h259) and
  // (5.57803,-0.25750 h217)
  bld('w1365548391', 'Gloryland Hotel', { floors: 5, groundH: 3.8, floorH: 3.0, wall: '#d5b291', base: '#d89e95', trim: '#cfa985', win: 'clear', winW: 1.4,
    winH: 1.3, module: 3.6, frame: '#efeee9', front: { facing: 32 }, balcony: { floors: [1, 4], rail: 'solid', depth: 1.4, colour: '#d2ae8d' }, parapet: 0.9,
    extra: { plinth: 0.9, plinthWall: { colour: '#7a6656', finish: 'stone' } } }),
  // The rear half of Marshalls University College's pink block (the two outlines overlap: OSM's and Open Buildings'
  // strips of one building about 16 m deep). ref: SV Aug 2024 (5.57815,-0.25731 h10) and (5.57830,-0.25755 h53)
  marshalls('w1362955029', ''),
  // Marshalls University College: five storeys in pale pink render, rows of blue glass windows in thick red-brown
  // surrounds, a flat roof with a pipe rail and a stair head at each end (the college's main block with the murals
  // stands east of it, and its banners on the fence are left out).
  // ref: SV Aug 2024 (5.57830,-0.25755 h60) and (5.57815,-0.25731 h9)
  marshalls('ob@-4117.7,-3477.7', 'Marshalls University College', {
    roof: { parapet: 1.0, coping: '#b5513a', plant: [{ w: 3.6, d: 3.6, h: 3.0, at: [-10.5, 0], colour: '#e6d2c4' }, { w: 3.6, d: 3.6, h: 2.6, at: [10.5, 0], colour: '#e6d2c4' }] },
  }),
  // Five storeys in stained off-white render with gold-framed windows in a grid, a glass box standing out at the east
  // end of the first floor under a band carrying the funeral home's name (left out), a black water tank on the roof.
  // ref: SV Sept 2024 (5.57786,-0.25721 h228) and (5.57772,-0.25699 h269)
  bld('w1362955024', '', { floors: 5, groundH: 3.6, floorH: 3.1, wall: '#ddd6c7', trim: '#d3ccbc', win: 'dark', winW: 1.4, winH: 1.3, module: 3.4, frame: '#9a7b3e',
    front: { facing: 24 },
    extra: {
      parts: [{ anchor: { side: { facing: 24 }, at: 0.22, w: 7.0, d: 2.5, out: 0.9 }, floors: [1, 1],
        skin: [{ skin: { kind: 'curtain', module: 1.6, mullion: '#e2e0da', glass: glass('clear') } }],
        roof: { parapet: 0.8, coping: '#e2ddd0' } }],
      roof: { parapet: 0.9, coping: '#d3ccbc', plant: [{ w: 1.6, d: 1.6, h: 1.8, at: [-6, 3], colour: '#232425' }] },
    } }),
];
