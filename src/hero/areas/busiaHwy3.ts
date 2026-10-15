// Dr. Busia High Street through Darkuman Junction, from Marshalls University College and the Accra Funeral Centre past
// the Kolatcon block, Larteley House, the banks at the junction (KAAF University College with Ecobank, CBG, Bank Sahel)
// and the TotalEnergies station to the Dukes Petroleum station, batch 3 (the route streets). Street View look-only,
// Aug and Sept 2024 (one Feb 2016 view). Written from the batch file.
import { bld, office, kernel, shed, glass } from '../kit';
import type { HeroSpec, SkinRule } from '../types';

/** A `bld` spec with extra skin rules put in front of its own (first match wins). */
const withRules = (s: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });

export const specs: HeroSpec[] = [
  // --- the north side, west end ---
  // Marshalls University College: three storeys behind a railing, painted all over in murals on a yellow ground (the
  // murals, the name board and the banners left out), wide dark-framed sliding windows, an open stair and gallery at the
  // east end, a hipped roof of brown tile-profile sheet with a small gable over the middle of the front.
  // ref: SV Aug 2024 (5.57806,-0.25714 h354) and (5.57815,-0.25731 h81)
  bld('w621523793', 'Marshalls University College', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#dbc363', win: 'clear', winW: 1.7, winH: 1.2,
    module: 3.6, frame: '#2e3134', front: { facing: 213 }, roof: 'hip', roofMat: 'tile', roofColour: '#6a4232', pitch: 0.4, eaves: 0.6 }),
  // Behind Marshalls' east end: three storeys in cream render, dark windows, a gallery and an outside stair at the east
  // end, a flat roof with a stair head and a black water tank (only its east end shows past Marshalls).
  // ref: SV Aug 2024 (5.57801,-0.25706 h28) and (5.57806,-0.25714 h15)
  bld('w1362955030', '', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#d9c690', win: 'dark', winW: 1.2, winH: 1.3, module: 3.2, plant: 2, parapet: 0.6 }),
  // (w1365548388 and w1365548389, two slivers against that block's east corner, cannot be told apart behind the fence:
  // perhaps its outside stair; left to the procedural shell.)

  // --- the south side, west end ---
  // A kiosk in the yard west of the funeral centre: one storey, yellow walls with a green base, a rusty lean-to sheet
  // roof on timber. ref: SV Sept 2024 (5.57786,-0.25721 h204) and (5.57780,-0.25713 h196)
  kernel('w1365548394', '', 1, '#d8c27a', '#86705c', { roof: 'skillion', pitch: 0.1, groundH: 2.8, eaves: 0.5 }),
  // Accra Funeral Centre (Gillman & Abbey Funeral Service, both names on the fascias): four storeys in white render, a
  // glazed showroom between black piers on the ground floor, projecting galleries with solid white upstands along the
  // first and second floors of the front and round the east side, wide dark-framed windows behind them, a flat roof (the
  // signs and the billboard on the east end left out). ref: SV Sept 2024 (5.57780,-0.25713 h196) and
  // (5.57767,-0.25690 h240)
  bld('w1362956072', 'Accra Funeral Centre, Gillman & Abbey', { floors: 4, groundH: 4.2, floorH: 3.3, wall: '#eeeeea', win: 'clear', winW: 2.6, winH: 1.3,
    module: 3.4, frame: '#3c3f42', front: { facing: 33 }, shops: true, shopModule: 4.0, shopsClosed: 0, shopsGlazed: 0.9,
    balcony: { sides: { facing: 78 }, floors: [1, 2], rail: 'solid', colour: '#eeeeea', depth: 1.4 }, plant: 1 }),
  // Odorkor Police Station: a long single storey in cream with a blue dado and blue doors, a low hipped roof of
  // weathered grey sheet over a blue fascia, in a yard of parked cars. ref: SV Sept 2024 (5.57767,-0.25690 h191) and
  // (5.57750,-0.25662 h240)
  kernel('w1365548397', 'Odorkor Police Station', 1, '#e6d9ad', '#8e8a82', { roof: 'hip', pitch: 0.18, groundH: 3.4, eaves: 0.7 }),

  // --- the north side: the Kolatcon block ---
  // Three storeys in beige render: shops along the ground floor (an insurance office's glazed front among them), a
  // balcony along the front on each upper floor behind white lattice rails, white-framed windows, the flat roof slab
  // overhanging. ref: SV Aug 2024 (5.57786,-0.25682 h57) and (5.57801,-0.25706 h94)
  bld('w1362951677', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#c2ab84', trim: '#bca680', win: 'clear', winW: 1.6, winH: 1.4, module: 3.2,
    frame: '#e8e6de', front: { facing: 210 }, shops: true, shopsClosed: 0.2, shopsGlazed: 0.5,
    balcony: { floors: [1, 2], rail: 'lattice', colour: '#ecebe5', slab: '#bca680', depth: 1.3 }, parapet: 0.2,
    extra: { tiers: [{ floors: [0, 2], cap: { d: 0.8, h: 0.3, colour: '#bca680' } }] } }),
  // The Kolatcon block (with the next footprint): five storeys in khaki render, shops under brown and blue awnings, a
  // balcony along the whole front and round the ends on every upper floor behind dusty-pink rails, small dark windows in
  // light frames, the top floor under a deep overhanging roof slab, a red-and-white telecom mast on the roof (the
  // tenants' boards left out). ref: SV Aug 2024 (5.57772,-0.25659 h38) and (5.57786,-0.25682 h90)
  bld('w1365548390', '', { floors: 5, groundH: 4.0, floorH: 3.1, wall: '#ab9c7e', trim: '#a8705f', win: 'dark', winW: 1.1, winH: 1.2, module: 2.8,
    frame: '#d9d6cc', front: { facing: 208 }, shops: true, shopsClosed: 0.4, awnings: ['#9a5b4b', '#7d8fa6'],
    balcony: { sides: { facing: 208, spread: 95 }, floors: [1, 4], rail: 'solid', colour: '#a8705f', depth: 1.3 }, parapet: 0.2,
    extra: { tiers: [{ floors: [0, 4], cap: { d: 1.6, h: 0.35, colour: '#9c6d60' } }] } }),
  // The Kolatcon block's main part: as above. ref: SV Aug 2024 (5.57772,-0.25659 h57) and (5.57786,-0.25682 h95)
  bld('w1362951679', '', { floors: 5, groundH: 4.0, floorH: 3.1, wall: '#ab9c7e', trim: '#a8705f', win: 'dark', winW: 1.1, winH: 1.2, module: 2.8,
    frame: '#d9d6cc', front: { facing: 210 }, shops: true, shopsClosed: 0.4, awnings: ['#9a5b4b', '#7d8fa6'],
    balcony: { sides: { facing: 210, spread: 95 }, floors: [1, 4], rail: 'solid', colour: '#a8705f', depth: 1.3 },
    extra: { tiers: [{ floors: [0, 4], cap: { d: 1.6, h: 0.35, colour: '#9c6d60' } }], roof: { parapet: 0.2, coping: '#a8705f', antennas: { n: 1, h: 11 } } } }),
  // (w621523794 and w1365545087 stand behind these two blocks and show in no picture: left to the procedural shell.)

  // --- the south side: the service road ---
  // (w1362953171 stands behind the red-and-cream block and w1362955027 behind the yellow balcony block: neither shows in
  // any picture, left to the procedural shell.)
  // Three storeys in cream with red pilasters between the bays and red bands at the floors and along the parapet, wide
  // glass-louvre windows, a row of small shops under awnings and a lean-to along the ground floor, a breeze-block screen
  // at the east end. ref: SV Sept 2024 (5.57750,-0.25662 h190) and (5.57734,-0.25635 h257)
  bld('w1365548398', '', { floors: 3, groundH: 3.8, floorH: 3.4, wall: '#ebdfc8', trim: '#c95c4c', win: 'louvre', winW: 2.6, winH: 1.3, module: 3.6,
    frame: '#55595c', pilasters: true, ledges: true, front: { facing: 36 }, shops: true, shopsClosed: 0.3, awnings: ['#3c6db0', '#8a6046'],
    extra: { roof: { parapet: 1.0, coping: '#c95c4c' } } }),
  // Three storeys in pale yellow: lock-ups and two glazed shops along the ground floor, a balcony along the front of each
  // upper floor behind pierced concrete balustrades, orange posts between the bays, blue reflective windows in white
  // frames and dark doors, the roof slab overhanging the top balcony with an orange fascia.
  // ref: SV Sept 2024 (5.57728,-0.25626 h234) and (5.57714,-0.25602 h273)
  bld('w1362955026', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#f0d48e', trim: '#e07b4e', win: 'blue', winW: 1.8, winH: 1.6, module: 3.4,
    frame: '#eceae2', pilasters: true, front: { facing: 209 }, shops: true, shopsClosed: 0.5, shopsGlazed: 0.2, shutters: ['#8e9499', '#7a7f84'],
    balcony: { floors: [1, 2], rail: 'solid', colour: '#ecd08a', slab: '#ecd08a', depth: 1.5 }, parapet: 0.3,
    extra: { tiers: [{ floors: [0, 2], cap: { d: 1.6, h: 0.5, colour: '#e07b4e' } }] } }),
  // Two storeys in white, its narrow end on the road and its long side down the lane: glazed shopfronts set back behind
  // square white columns, the upper floor's slab edge over them, recessed balconies with white bar rails and dark-framed
  // louvre windows, a flat roof. ref: SV Sept 2024 (5.57723,-0.25618 h193) and (5.57704,-0.25586 h259)
  bld('w1364483265', '', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#ecebe6', win: 'louvre', winW: 2.2, winH: 1.5, module: 4.5, frame: '#5b4636',
    front: { facing: 32 }, shops: true, shopModule: 4.5, shopsClosed: 0, shopsGlazed: 0.9,
    balcony: { floors: [1, 1], every: 2, rail: 'bars', colour: '#f2f2ee', slab: '#ecebe6', depth: 1.2 }, parapet: 0.9,
    extra: { ground: { colonnade: { inset: 0.6, module: 4.5, colW: 0.4, colour: '#ecebe6' } } } }),
  // Larteley House (its name on a plaque on the fascia): two storeys, cream render, a balcony along the whole upper floor
  // behind a white decorative rail, dark-framed windows, a deep red fascia overhanging the balcony; the insurance office
  // on the ground floor painted in its blue, glazed between blue piers (the brand fascia and the pylon sign left out).
  // ref: SV Sept 2024 (5.57704,-0.25586 h238) and (5.57687,-0.25556 h277)
  bld('w1364483268', 'Larteley House', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#efe5c8', base: '#2c6fc6', win: 'clear', winW: 1.5, winH: 1.5,
    module: 3.2, frame: '#4a3326', front: { facing: 29 }, shops: true, shopModule: 3.6, shopsClosed: 0, shopsGlazed: 0.8,
    balcony: { floors: [1, 1], rail: 'bars', colour: '#f2f1ec', slab: '#efe5c8', depth: 1.5 }, parapet: 0.3, trim: '#c9473a',
    extra: { tiers: [{ floors: [0, 1], cap: { d: 1.6, h: 0.9, colour: '#c9473a' } }] } }),
  // (w1364485764, a small block behind the appliance shop, shows in no picture: left to the procedural shell.)
  // The appliance shop: three storeys, the first floor of the front covered in a blue cladding panel (the brand names on
  // it left out), the top floor in cream with dark windows under a deep red fascia, shops along the ground floor.
  // ref: SV Sept 2024 (5.57697,-0.25574 h226) and (5.57682,-0.25549 h270)
  withRules(bld('w1364485762', '', { floors: 3, groundH: 4.2, floorH: 3.2, wall: '#ead08c', win: 'dark', winW: 1.6, winH: 1.3, module: 3.0, frame: '#3e4246',
    front: { facing: 29 }, shops: true, shopsClosed: 0.2, shopsGlazed: 0.4, parapet: 0.3, trim: '#c94a3c',
    extra: { tiers: [{ floors: [0, 2], cap: { d: 1.0, h: 0.8, colour: '#c94a3c' } }] } }),
  [{ sides: { facing: 29 }, floors: [1, 1], skin: { kind: 'solid', wall: '#2647b2', finish: 'acp', panel: [1.2, 1.1], joint: '#1e3a94' } }]),
  // A narrow three-storey block, its end on the road: the ground and first floors of the front painted in the phone
  // shop's green (a glazed shopfront below, a plain green box above; the name and the rooftop billboard left out), the
  // long east side white with green-framed windows. ref: SV Sept 2024 (5.57693,-0.25567 h216) and
  // (5.57678,-0.25542 h262)
  withRules(bld('w1364485763', '', { floors: 3, groundH: 4.2, floorH: 3.2, wall: '#ecebe5', win: 'clear', winW: 1.2, winH: 1.3, module: 3.2,
    frame: '#3d8c4a', parapet: 0.9 }),
  [
    { sides: { facing: 30 }, floors: [0, 0], skin: { kind: 'shops', module: 4.6, pier: '#3fae4a', finish: 'acp', glazed: 0.9, closed: 0 } },
    { sides: { facing: 30 }, floors: [1, 1], skin: { kind: 'solid', wall: '#3fae4a', finish: 'acp' } },
  ]),
  // KAAF University College, Department of Law, with the Ecobank Darkuman branch on the ground floor: three storeys in
  // white, bands of pale windows in blue frames along each floor, the bank's glazed front in blue frames behind the
  // forecourt railings, a low hipped sheet roof behind a blue fascia (the signs left out).
  // ref: SV Sept 2024 (5.57678,-0.25542 h238) and (5.57663,-0.25518 h270)
  {
    id: 'w1364485766', name: 'KAAF University College, Department of Law (Ecobank Darkuman)', floors: 3, groundH: 4.0, floorH: 3.4,
    skin: [
      { sides: { facing: 31 }, floors: [0, 0], skin: { kind: 'shops', module: 3.6, pier: '#ecebe6', glazed: 0.8, closed: 0.1, openH: 3.0 } },
      { skin: { kind: 'ribbon', band: '#ecebe6', finish: 'render', glassH: 1.6, sill: 0.8, module: 1.3, mullion: '#2f5fae',
        glass: glass('clear'), bandD: 0.15 } },
    ],
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#8d9193', wall: '#ecebe6', pitch: 0.12, overhang: 0.5, roofOnly: true },
    roof: { parapet: 0 },
  },
  // Consolidated Bank Ghana, Darkuman branch (the CBG banking hall, a phone shop above): four storeys of blue glass in
  // light frames with white bands at the floors, a bow-fronted bay on the road between two pairs of tall white round
  // columns, a white parapet band along the top; the bow's lower floors behind an advertising panel, left out with the
  // rooftop name. ref: SV Sept 2024 (5.57678,-0.25542 h202) and (5.57663,-0.25518 h242)
  office('w1364485767', 'Consolidated Bank Ghana, Darkuman branch', { floors: 4, glass: 'blue', mullion: '#c9ced2', module: 1.5, floorH: 3.5, groundH: 4.5,
    spandrel: '#e8e8e4',
    extra: {
      roof: { parapet: 1.6, coping: '#ecebe7' },
      blades: [
        { side: { facing: 33 }, at: 0.05, floors: [0, 2], w: 0.6, d: 1.4, colour: '#e6e6e2' },
        { side: { facing: 33 }, at: 0.14, floors: [0, 2], w: 0.6, d: 1.4, colour: '#e6e6e2' },
        { side: { facing: 33 }, at: 0.86, floors: [0, 2], w: 0.6, d: 1.4, colour: '#e6e6e2' },
        { side: { facing: 33 }, at: 0.95, floors: [0, 2], w: 0.6, d: 1.4, colour: '#e6e6e2' },
      ],
    } }),

  // --- the north side: the church, Bank Sahel ---
  // A church behind railings and palms: a cross plan in pale grey render with tall dark round-headed windows and teal
  // trim, a hipped and gabled roof of buff-orange tiles, and in front of the main gable a bell tower of two tall
  // grey concrete fins leaning together. ref: SV Aug 2024 (5.57748,-0.25620 h20) and (5.57763,-0.25644 h61)
  bld('w1364781443', '', { floors: 1, groundH: 6.5, wall: '#c9cbc7', trim: '#3f99a7', win: 'dark', winW: 1.3, winH: 2.8, sill: 1.4, module: 3.8,
    front: { facing: 213 }, roof: 'hip', roofMat: 'tile', roofColour: '#d4a466', pitch: 0.35, eaves: 0.7,
    extra: {
      parts: [{ anchor: { side: { facing: 213 }, at: 0.5, w: 3.2, d: 2.0, out: 1.5 }, floors: [0, 4], floorH: 3.6,
        skin: [{ skin: { kind: 'solid', wall: '#a8aaa7', finish: 'concrete' } }], roof: { parapet: 0 } }],
    } }),
  // Three storeys: shops along the ground floor under maroon awnings (a builders' merchant's stacks in front), the first
  // floor in pinkish render with big dark openings, the top floor in bare blockwork behind a balcony with brown lattice
  // rails, a low hipped sheet roof with deep eaves (a church's banner and a billboard frame left out).
  // ref: SV Aug 2024 (5.57722,-0.25576 h11) and (5.57732,-0.25592 h79)
  withRules(bld('w1364738961', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#c9a790', win: 'dark', winW: 1.6, winH: 1.5, module: 3.6, frame: '#5a4a40',
    front: { facing: 215 }, shops: true, shopsClosed: 0.5, awnings: ['#7c4038'],
    balcony: { floors: [2, 2], rail: 'lattice', colour: '#8b4a3a', slab: '#b9a28e', depth: 1.0 },
    roof: 'hip', roofColour: '#6d6860', pitch: 0.15, eaves: 1.0 }),
  [{ floors: [2, 2], skin: { kind: 'punched', wall: '#a7a197', finish: 'concrete', module: 3.6, win: [1.6, 1.5], sill: 0.9, reveal: 0.15, frame: '#5a4a40', glass: glass('dark') } }]),
  // Bank Sahel (the OSM point): the two wings either side of the glass bay below, three storeys in light grey render
  // with darker grey bands, dark and green-framed windows, a slab canopy over the ground floor, a low hipped grey roof.
  // ref: SV Aug 2024 (5.57712,-0.25559 h34) and (5.57727,-0.25583 h86)
  bld('w1364737179', 'Bank Sahel', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#bdc0c2', trim: '#a3a7aa', win: 'dark', winW: 1.3, winH: 1.4, module: 3.4,
    frame: '#4a4e52', front: { facing: 218 }, canopy: { depth: 1.2, colour: '#a3a7aa' }, roof: 'hip', roofColour: '#8f9497', pitch: 0.25, eaves: 0.6 }),
  // The glass bay in the front of Bank Sahel: a bow front of blue glass bands (green glass in 2016) between grey bands at
  // the floors, three storeys over a glazed ground floor, a low curved metal roof.
  // ref: SV Feb 2016 (5.57713,-0.25539 h16) and Aug 2024 (5.57722,-0.25576 h95)
  office('ob@-3927.1,-3612.8', '', { floors: 3, glass: 'blue', mullion: '#9aa0a4', module: 1.5, floorH: 3.4, groundH: 4.0, spandrel: '#b8bbbd',
    extra: { roof: { vault: { rise: 1.4, colour: '#8b5e4c', finish: 'metal' } } } }),

  // --- the south side, past the junction ---
  // Set back behind a sheet fence (a plot for sale in front): two storeys in white, flat roofs, windows, balcony rails
  // and panels of breeze blocks on the upper floor (seen only from a distance). ref: SV Sept 2024 (5.57653,-0.25502
  // h207) and (5.57637,-0.25470 h218)
  bld('w1364485789', '', { floors: 2, groundH: 3.4, floorH: 3.1, wall: '#e7e4dc', win: 'dark', winW: 1.2, winH: 1.3, module: 3.4, front: { facing: 35 }, parapet: 0.6 }),
  // The other half of the same white row: as above. ref: SV Sept 2024 (5.57637,-0.25470 h218) and (5.57622,-0.25447
  // h249)
  bld('w1364485790', '', { floors: 2, groundH: 3.4, floorH: 3.1, wall: '#e7e4dc', win: 'dark', winW: 1.2, winH: 1.3, module: 3.4, front: { facing: 30 }, parapet: 0.6 }),
  // A phone shop and a tyre dealer: one finished storey of glazed shopfronts under deep grey cladding fascias (the
  // brands' paint and names left out), and over it an unfinished concrete frame, columns and beams with the rods still
  // standing up. ref: SV Sept 2024 (5.57637,-0.25470 h192) and (5.57622,-0.25447 h252)
  {
    id: 'w1364485793', floors: 2, groundH: 4.6, floorH: 3.6,
    skin: [
      { sides: { facing: 33 }, floors: [0, 0], skin: { kind: 'shops', module: 4.5, pier: '#5b5f63', finish: 'acp', glazed: 0.7, closed: 0.1, openH: 3.2 } },
      { floors: [0, 0], skin: { kind: 'solid', wall: '#8e9296', finish: 'acp', panel: [1.5, 1.0], joint: '#6d7175' } },
      { skin: { kind: 'open', module: 4.5, colW: 0.45, colour: '#a19b90', fascia: 0.6, fasciaColour: '#a19b90' } },
    ],
    roof: { parapet: 0, deck: '#8d887f' },
  },
  // The west end of the pastel shophouse row: three storeys, the lower two in ochre-yellow (shops, then barred windows),
  // the top one and the gable in pale green, balconies with white turned balusters along the first and second floors, a
  // gabled rusty sheet roof with its gable to the road (church banners left out). ref: SV Sept 2024 (5.57622,-0.25447 h219) and (5.57606,-0.25423 h269)
  withRules(bld('w1364485792', '', { floors: 3, groundH: 3.6, floorH: 3.1, wall: '#d6dca8', base: '#e2bb5c', win: 'dark', winW: 1.4, winH: 1.4, module: 3.0,
    frame: '#3b3b3a', front: { facing: 31 }, shops: true, shopsClosed: 0.3, awnings: ['#e8a832'],
    balcony: { floors: [1, 2], rail: 'bars', colour: '#efeee6', slab: '#e8cf8e', depth: 1.4 },
    gables: { n: 1, pitch: 0.7, colour: '#8a6a55', along: true } }),
  [
    { sides: { facing: 31 }, floors: [1, 1], skin: { kind: 'punched', wall: '#e2bb5c', finish: 'render', module: 3.0, win: [1.4, 1.4], sill: 0.9, reveal: 0.15, frame: '#3b3b3a', glass: glass('dark'), bars: '#3b3b3a' } },
    { floors: [1, 1], skin: { kind: 'punched', wall: '#e2bb5c', finish: 'render', module: 4.8, win: [0.9, 1.1], sill: 0.9, reveal: 0.15, frame: '#3b3b3a', glass: glass('dark') } },
  ]),
  // The main part of the row: four storeys, the lower two in ochre-yellow (shops, then a balcony with white turned
  // balusters and barred windows), the upper two in pale green (a loggia of round arches, then arched windows and a round
  // balcony bay), three gables to the road with brown bargeboards over a rusty sheet roof (the shop and church banners
  // left out). ref: SV Sept 2024 (5.57611,-0.25431 h239) and (5.57627,-0.25454 h165)
  withRules(bld('w1364298872', '', { floors: 4, groundH: 3.6, floorH: 3.0, wall: '#cfdcaa', base: '#e2bb5c', win: 'dark', winW: 1.6, winH: 1.8, sill: 0.5,
    module: 3.6, frame: '#3c3f40', front: { facing: 30 }, shops: true, shopsClosed: 0.3, awnings: ['#e8a832'],
    balcony: { floors: [1, 1], rail: 'bars', colour: '#efeee6', slab: '#e8cf8e', depth: 1.4 },
    gables: { n: 3, pitch: 0.65, colour: '#8a6a55' } }),
  [
    { sides: { facing: 30 }, floors: [1, 1], skin: { kind: 'punched', wall: '#e2bb5c', finish: 'render', module: 3.0, win: [1.4, 1.4], sill: 0.9, reveal: 0.15, frame: '#3b3b3a', glass: glass('dark'), bars: '#3b3b3a' } },
    { floors: [1, 1], skin: { kind: 'punched', wall: '#e2bb5c', finish: 'render', module: 4.8, win: [0.9, 1.1], sill: 0.9, reveal: 0.15, frame: '#3b3b3a', glass: glass('dark') } },
  ]),

  // --- the north side: Darkuman Junction ---
  // The TotalEnergies station's shop ("Darkuman Junction" on its wall; a pharmacy inside): one tall storey in taupe render
  // under a light grey parapet band, glazed shopfronts along the front under a sheet canopy on a steel frame, a pier of
  // stacked stone at the end (the brand signs left out). ref: SV Aug 2024 (5.57671,-0.25490 h45) and
  // (5.57666,-0.25455 h354)
  bld('w1364297945', '', { floors: 1, groundH: 4.8, wall: '#8f877d', trim: '#c9c5bd', front: { facing: 211 }, shops: true, shopModule: 4.5,
    shopsClosed: 0, shopsGlazed: 0.85, parapet: 1.2, canopy: { depth: 2.2, colour: '#7f8386' } }),
  // Darkuman Junction TotalEnergies: the canopy over the pumps, grey steel columns, a pale underside and a grey fascia
  // with a red band (the brand left out). ref: SV Aug 2024 (5.57671,-0.25463 h39) and (5.57688,-0.25487 h84)
  { id: 'w1364297946', name: 'Darkuman Junction TotalEnergies', floors: 1, groundH: 5.6,
    skin: [{ skin: { kind: 'open', module: 7.0, colW: 0.45, colour: '#9a9ea2', fascia: 1.0, fasciaColour: '#8e9296', stripe: '#d3232c' } }],
    roof: { parapet: 0, deck: '#d9d9d6' } },
  // A drinking spot east of the station: one storey of steel grilles and glazed panels over a low wall of rough stone
  // render, brown timber fascias, a low hipped roof of rusty brown sheet with deep eaves. ref: SV Aug 2024
  // (5.57646,-0.25422 h7) and (5.57661,-0.25446 h79)
  kernel('w1364297944', '', 1, '#7f5f4e', '#a06e58', { roof: 'hip', pitch: 0.18, groundH: 3.0, eaves: 1.0 }),

  // --- east of the junction ---
  // A long warehouse far back behind a fenced field: white walls with a red door, a low gabled sheet roof in grey-brown,
  // creepers along the front. ref: SV Sept 2024 (5.57573,-0.25370 h236) and (5.57553,-0.25335 h264)
  shed('w1364298869', '', 5.0, '#e3e1da', '#857a6e', { roof: 'gable', wallMat: 'render', pitch: 0.18 }),
  // A row of lock-up kiosks under a big tree on the north side: a blue-painted one, a yellow one with a lattice front,
  // and timber shacks, all one low storey under rusty or grey sheet lean-to roofs (the near views are blocked by a
  // lorry). ref: SV Aug 2024 (5.57615,-0.25372 h88), (5.57615,-0.25372 h68)
  kernel('w1364490843', '', 1, '#3f6fb0', '#8a8f92', { roof: 'skillion', pitch: 0.1, groundH: 2.8, eaves: 0.4 }),
  kernel('w1364490844', '', 1, '#d9b84a', '#8a8f92', { roof: 'skillion', pitch: 0.1, groundH: 2.8, eaves: 0.4 }),
  kernel('w1364490842', '', 1, '#7b6650', '#7f6a58', { roof: 'skillion', pitch: 0.1, groundH: 2.7, eaves: 0.5 }),
  kernel('w1364490841', '', 1, '#7b6650', '#6e5a4a', { roof: 'skillion', pitch: 0.1, groundH: 2.7, eaves: 0.5 }),
  // Dukes Petroleum: the station's canopy over three pump islands, a deep fascia in green and red on white columns
  // painted red at the foot, a white underside (the station's two-storey office beside it is not in this batch).
  // ref: SV Sept 2024 (5.57558,-0.25343 h198) and (5.57542,-0.25319 h269)
  { id: 'w1362113386', name: 'Dukes Petroleum', floors: 1, groundH: 5.4,
    skin: [{ skin: { kind: 'open', module: 7.0, colW: 0.6, colour: '#e9e7e1', fascia: 1.1, fasciaColour: '#24844c', stripe: '#c8343a' } }],
    roof: { parapet: 0, deck: '#eeeeea' } },
];
