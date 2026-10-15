// Winneba Road (N1) through Gbawe towards Weija, from the Mina Chemicals stretch past the Goil and Palace Home Decor
// corners to the Weija junction's filling stations, Pambros Salt and the EU Chinatown mall, batch 3 (the route
// streets). Street View look-only, Oct 2024 where the car went down this stretch then, Feb, Mar and May 2016 elsewhere
// (the north side west of Weija junction has no newer pictures). Written from the batch file. Brands, logos, signs,
// billboards and painted adverts are left out; the wall or panel under them is drawn.
import { bld, glass, kernel, shed, skip } from '../kit';
import type { Glass, Hex, HeroSpec } from '../types';

// brown timber doors and shutters in the window openings: no glass, no rooms behind
const WOOD: Glass = { tint: '#5e3f2d', refl: 0.05, rooms: false, lit: 'never' };
const doors = (s: HeroSpec, g: Glass): HeroSpec => ({ ...s, skin: s.skin.map((r) => (r.skin.kind === 'punched' ? { ...r, skin: { ...r.skin, glass: g } } : r)) });
// a painted street front over bare blockwork sides and back: the last (away from the street) rule gets the block
const bareSides = (s: HeroSpec, wall: Hex): HeroSpec => ({
  ...s, skin: s.skin.map((r, i) => (i === s.skin.length - 1 && r.skin.kind === 'punched' ? { ...r, skin: { ...r.skin, wall, finish: 'concrete' as const } } : r)),
});

const SALMON: Hex = '#e49a80';
const YELLOW: Hex = '#e3ac4a';

export const specs: HeroSpec[] = [
  // South side, west end. Four storeys clad in salmon panels facing the road: two tall bays of green glass from the
  // first floor up between salmon piers and slim round grey columns, a deep salmon band round the top, a tile shop's
  // glazed and shuttered fronts on the ground floor; the sides salmon with a column of small windows. (The bare
  // blockwork frame next door to the west is another footprint.)
  // ref: SV Oct 2024 (5.55318,-0.32168 h163), (5.55319,-0.32144 h204)
  {
    id: 'w1476219460', floors: 4, groundH: 4.2, floorH: 3.4,
    skin: [
      { sides: { facing: 359 }, floors: [0, 0], skin: { kind: 'shops', module: 3.5, pier: SALMON, finish: 'acp', closed: 0.25, glazed: 0.5, shutters: ['#85898c'] } },
      { sides: { facing: 359 }, skin: { kind: 'curtain', module: 1.25, mullion: '#3f5f55', glass: glass('green') } },
      { skin: { kind: 'punched', wall: SALMON, finish: 'acp', module: 4.0, win: [1.2, 1.5], sill: 0.9, reveal: 0.12, frame: '#4a5a55', glass: glass('green') } },
    ],
    blades: [
      { side: { facing: 359 }, at: 0.06, floors: [1, 3], w: 1.4, d: 0.4, colour: SALMON },
      { side: { facing: 359 }, at: 0.45, floors: [1, 3], w: 3.0, d: 0.4, colour: SALMON },
      { side: { facing: 359 }, at: 0.92, floors: [1, 3], w: 1.6, d: 0.4, colour: SALMON },
      { side: { facing: 359 }, at: 0.02, floors: [0, 3], w: 0.6, d: 0.6, colour: '#b6b9ba' },
      { side: { facing: 359 }, at: 0.45, floors: [0, 3], w: 0.6, d: 0.7, colour: '#b6b9ba' },
      { side: { facing: 359 }, at: 0.975, floors: [0, 3], w: 0.6, d: 0.6, colour: '#b6b9ba' },
    ],
    tiers: [{ floors: [0, 3], cap: { d: 0.7, h: 1.2, colour: SALMON } }],
    roof: { parapet: 1.2, coping: SALMON },
  },
  // Four storeys of golden-yellow render, new in 2024: wide blue sliding windows in white surrounds, a recessed middle
  // bay with arched heads under the eaves, blue-grey corner strips, a hipped roof of brown shingles; the ground floor
  // stands open behind blue-grey columns, its shop units not yet fitted out.
  // ref: SV Oct 2024 (5.55319,-0.32152 h158), (5.55320,-0.32128 h207)
  bld('w1476219459', '', { floors: 4, groundH: 3.4, floorH: 3.1, wall: YELLOW, trim: '#f1efe9', surrounds: true, win: 'blue', frame: '#eeeeea', winW: 1.7, winH: 1.4, module: 3.0,
    front: { facing: 357 }, shops: true, shopModule: 4.8, base: '#bdb7ab', shopsClosed: 0.1, shopsGlazed: 0,
    roof: 'hip', roofColour: '#5d4b40', roofMat: 'tile', pitch: 0.35, eaves: 0.6,
    extra: { ground: { colonnade: { inset: 1.6, module: 4.8, colW: 0.45, colour: '#5f7d96' } } } }),
  // Behind it, the same yellow block's back half (its long east side runs some 30 m back from the road in the far
  // view): the same windows and open ground floor between columns, under its own end of the shingle roof.
  // ref: SV Oct 2024 (5.55319,-0.32152 h167), (5.55321,-0.32119 h200)
  bld('w1476219458', '', { floors: 4, groundH: 3.4, floorH: 3.1, wall: YELLOW, trim: '#f1efe9', surrounds: true, win: 'blue', frame: '#eeeeea', winW: 1.5, winH: 1.4, module: 3.2,
    roof: 'hip', roofColour: '#5d4b40', roofMat: 'tile', pitch: 0.35, eaves: 0.6,
    extra: { ground: { colonnade: { inset: 1.6, module: 4.8, colW: 0.45, colour: '#5f7d96' } } } }),
  // A two-storey house in pink render under a green hipped sheet roof: an open-fronted ground floor (a chop bar and
  // shops behind brown doors), a first-floor loggia of two arches behind a dark steel balcony rail across most of the
  // front, barred windows. A third storey of bare block is going up on top (left out). OSM names this footprint Mina
  // Chemicals, but that is the white building with its name in blue letters next door to the east, set back behind a
  // gatehouse; no name here.
  // ref: SV Oct 2024 (5.55320,-0.32128 h163), (5.55322,-0.32102 h210)
  bld('w1245215503', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#e2b2aa', win: 'dark', winW: 1.4, winH: 1.3, module: 3.6, bars: '#3b3b3b',
    front: { facing: 359 }, shops: true, shopModule: 3.6, shutters: ['#6e4b3a'], shopsClosed: 0.4, shopsGlazed: 0,
    balcony: { floors: [1, 1], w: 3, every: 4, depth: 1.2, rail: 'bars', colour: '#2e2e2e', slab: '#e2b2aa' },
    roof: 'hip', roofColour: '#4f9a7d', pitch: 0.25, eaves: 0.6 }),
  // A warehouse of two barrel vaults side by side behind a fence, their arched ends to the road in pinkish render with
  // a row of vents under each arch, a maroon door in one and a grey roller shutter in the other, grey sheet vaults.
  // ref: SV Oct 2024 (5.55323,-0.32094 h168), (5.55325,-0.32069 h200)
  // (The footprint is longer north to south, so the kit's row of vaults would run east to west: each vault is a part of
  // its own instead, running north to south.)
  bld('w1476219454', '', { floors: 1, groundH: 5.0, wall: '#e3c6b1', blank: 'all', parapet: 0,
    extra: { parts: [0.25, 0.75].map((at) => ({
      anchor: { side: { facing: 1 }, at, w: 8.5, d: 18.9 }, floors: [1, 1] as [number, number], floorH: 0.05,
      skin: [{ skin: { kind: 'solid' as const, wall: '#e3c6b1' as Hex, finish: 'render' as const } }],
      roof: { vault: { rise: 2.6, colour: '#b9bcba' as Hex, finish: 'metal' as const, overhang: 0.3 } },
    })), blades: [
      { side: { facing: 1 }, at: 0.27, floors: [0, 0], w: 4.0, d: 0.08, colour: '#7d2b27' },
      { side: { facing: 1 }, at: 0.73, floors: [0, 0], w: 4.0, d: 0.08, colour: '#a1a3a2' },
    ] } }),
  // Two storeys of slate blue-grey render under a green hipped sheet roof, white-framed windows, a recessed first-floor
  // balcony at the west end; a laundry's glazed front and a roller shutter on the ground floor up a few steps.
  // ref: SV Oct 2024 (5.55324,-0.32078 h166), (5.55327,-0.32044 h210)
  bld('w1476219452', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#7f8a95', win: 'dark', frame: '#e8e8e5', winW: 1.2, winH: 1.2, module: 3.2,
    front: { facing: 0 }, shops: true, shopModule: 3.3, shutters: ['#a9abab'], shopsGlazed: 0.4, shopsClosed: 0.3,
    roof: 'hip', roofColour: '#5e9a7b', pitch: 0.3, eaves: 0.5 }),

  // North side, west end (pictures from 2016). The L-shaped footprint w1467884646 is left out: in 2016 the plot was a
  // concrete-pipe yard with a single low workshop at its front, and the 8 m height measured since says something
  // larger stands there now that no picture shows.
  // Two storeys clad in small light grey tiles with dark green bands at the floor line and round the edges: green
  // glazing in white frames (single windows at the west end, a long band in the middle), a big blue door to the
  // warehouse behind at the east end with a blank panel above, flat roof behind a parapet.
  // ref: SV May 2016 (5.55335,-0.32109 h334), (5.55333,-0.32133 h31)
  bld('w1467884644', '', { floors: 2, groundH: 4.4, floorH: 3.6, wall: '#c9c6bc', finish: 'tile', trim: '#2f4d42', ledges: true, win: 'green', frame: '#e6e6e2',
    winW: 2.2, winH: 1.5, module: 3.4, front: { facing: 179 }, parapet: 0.8,
    extra: { blades: [{ side: { facing: 179 }, at: 0.82, floors: [0, 0], w: 4.6, d: 0.1, colour: '#2c4f9c' }] } }),
  // The warehouse behind it: long cream walls with a row of small high windows under a light grey gabled sheet roof
  // (seen over the yard in the far view; the grey block hides it from the road).
  // ref: SV Mar 2016 (5.55331,-0.32163 h18)
  shed('w1467884643', '', 6.0, '#dedad0', '#a7aaa8', { roof: 'gable', wallMat: 'block', pitch: 0.15 }),
  // West African Decor Tiles: a tile showroom of three storeys, its front a frame of tan columns and beams round blue
  // framed glass (showroom below, balconies with rails above), a stair tower clad in red-brown brick tiles at the east
  // end rising into a gable with an arched window, cream rendered sides, a blue-grey hipped sheet roof with a gable
  // over the front. The name is the one on its own sign over the showroom.
  // ref: SV Oct 2024 (5.55340,-0.32067 h342), May 2016 (5.55335,-0.32109 h25)
  {
    id: 'w1431834994', name: 'West African Decor Tiles', floors: 3, groundH: 4.0, floorH: 3.4,
    skin: [
      { sides: { facing: 178 }, skin: { kind: 'frame', frame: '#d49a5e', finish: 'render', module: 4.4, colW: 0.5, colD: 0.2, slabH: 0.45, slabD: 0.2, recess: 1.0,
        infill: { kind: 'curtain', module: 1.45, mullion: '#2f5a9a', glass: glass('blue', { lit: 'busy' }) } } },
      { skin: { kind: 'punched', wall: '#e9dcb4', module: 4.0, win: [1.4, 1.5], sill: 0.9, reveal: 0.15, frame: '#2f5a9a', glass: glass('blue') } },
    ],
    parts: [{
      anchor: { side: { facing: 178 }, at: 0.9, w: 5.5, d: 5.5, out: 0.6 }, floors: [0, 2],
      skin: [{ skin: { kind: 'punched', wall: '#9a5a44', finish: 'brick', module: 5.5, win: [1.4, 2.4], sill: 0.6, reveal: 0.15, frame: '#2f5a9a', glass: glass('blue') } }],
      roof: { gables: { n: 1, pitch: 0.6, colour: '#6e7b86', overhang: 0.4 } },
    }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#6e7b86', wall: '#e9dcb4', pitch: 0.3, overhang: 0.7, roofOnly: true },
  },
  // The Goil filling station's canopy over the pumps: an oval roof whose rim flares up, all in the brand's orange on
  // two orange columns, white underneath (the logo left out). The station shop behind it is another footprint.
  // ref: SV Oct 2024 (5.55340,-0.32067 h3), (5.55338,-0.32085 h39)
  { id: 'w1431834995', name: 'Goil', floors: 1, groundH: 5.6,
    skin: [{ skin: { kind: 'open', module: 8.0, colW: 0.7, colour: '#e0662f', fascia: 1.0, fasciaColour: '#e8692f' } }],
    roof: { parapet: 0, deck: '#dd6a3a' } },
  // A row of some nine barrel-vaulted warehouse bays, their arched ends to the road with vent rows under the arches,
  // roller shutters and steel doors (blue, grey, green) below, dirty grey and cream render, light metal vaults; at the
  // east end, stepped forward towards the road, two storeys of grey render (a church upstairs, a shop below). The
  // vaults stand on the main rectangle only (the vault roof drawn over the whole plan would hang over the forecourt
  // west of the forward step); the east strip keeps a flat roof.
  // ref: SV Oct 2024 (5.55346,-0.31973 h322), (5.55341,-0.32040 h37)
  bld('w1431834996', '', { floors: 1, groundH: 6.0, wall: '#d6d1c4', win: 'dark', winW: 0.9, winH: 0.6, sill: 4.4, module: 6.0, front: { facing: 169 },
    shops: true, shopModule: 4.2, shutters: ['#3a5f9e', '#8f9294', '#2f6e4f'], shopsClosed: 0.6, shopsGlazed: 0.05, parapet: 0,
    extra: { parts: [{
      anchor: { side: { facing: 349 }, at: 0.56, w: 69.3, d: 38.2 }, floors: [1, 1], floorH: 0.05,
      skin: [{ skin: { kind: 'solid', wall: '#d6d1c4', finish: 'render' } }],
      roof: { vault: { rise: 3.2, colour: '#c6c4bc', n: 9, finish: 'metal', overhang: 0.3 } },
    }] } }),

  // South side, past the gap. A two-storey villa in cream render behind its wall: a portico at the front with columns
  // below and a balustraded balcony above, dark windows, a maroon hipped sheet roof with a hipped gable over the porch.
  // ref: SV Oct 2024 (5.55332,-0.31907 h181), (5.55332,-0.31879 h210)
  bld('w1467199008', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#ebe4d1', trim: '#f2efe7', win: 'dark', winW: 1.2, winH: 1.4, module: 3.2,
    front: { facing: 356 }, balcony: { floors: [1, 1], depth: 1.6, rail: 'bars', colour: '#efece4' }, arcade: { depth: 1.6, module: 3.2 },
    roof: 'hip', roofColour: '#8b3a2f', pitch: 0.3, eaves: 0.6 }),
  // North side: a filling station's canopy (Glasark in 2016, Goil in OSM now): a flat roof on dark red columns with a
  // black fascia, topped by a low red gable along its length. Paint as in 2016; it may carry Goil's orange now.
  // ref: SV Mar 2016 (5.55344,-0.31891 h1), (5.55343,-0.31913 h35)
  { id: 'w1476219574', name: 'Goil', floors: 1, groundH: 4.8,
    skin: [{ skin: { kind: 'open', module: 5.3, colW: 0.5, colour: '#8a2b25', fascia: 0.9, fasciaColour: '#2b2c2e' } }],
    roof: { gables: { n: 1, pitch: 0.22, colour: '#a8362d', along: true, overhang: 0.3 } } },
  // South side: three storeys of bare grey blockwork under a coral hipped sheet roof, a short tower at the west end
  // standing forward to the road under its own hip; galleries with light steel rails along the first and second floors
  // (flats to let), white-framed windows and doors, yellow-painted shop fronts under blue and white awnings below.
  // ref: SV Oct 2024 (5.55333,-0.31832 h167), (5.55334,-0.31804 h203)
  bld('w1475019075', '', { floors: 3, groundH: 3.6, floorH: 3.1, wall: '#b9b1a2', finish: 'concrete', win: 'clear', frame: '#e8e8e6', winW: 1.0, winH: 1.3, module: 2.8,
    front: { facing: 1 }, shops: true, shopModule: 3.2, shutters: ['#d9b44a', '#3d6fa6'], awnings: ['#2f5ea8', '#e9e9e6'], awningD: 2.0,
    balcony: { floors: [1, 2], depth: 1.4, rail: 'bars', colour: '#d7d8d6', slab: '#bdb6a8' },
    roof: 'hip', roofColour: '#d97a5f', pitch: 0.25, eaves: 0.6 }),
  // North side (2016): a long single storey under a low brown sheet roof with deep eaves over an open veranda on timber
  // posts (a bar and restaurant with planters in front), a row of small shops with teal and red doors at its east end.
  // ref: SV Feb 2016 (5.55346,-0.31827 h20), Mar 2016 (5.55345,-0.31859 h49)
  kernel('w626035123', '', 1, '#d9d1c0', '#7b5b47', { roof: 'hip', pitch: 0.2, groundH: 3.6, eaves: 1.2 }),
  // South side: three storeys, the street front rendered yellow with white surrounds and the sides left in bare block,
  // a steel balcony rail across the first floor, a coral hipped sheet roof; shops (auto parts) under a deep sheet
  // lean-to on the ground floor.
  // ref: SV Oct 2024 (5.55334,-0.31813 h170), (5.55334,-0.31785 h204)
  bareSides(bld('w1245277185', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#ead08d', trim: '#e8e4d8', surrounds: true, win: 'clear', frame: '#e6e6e2',
    winW: 1.1, winH: 1.3, module: 3.0, front: { facing: 358 }, shops: true, shopModule: 3.2, shutters: ['#3b5f9a', '#c9c9c4'], awnings: ['#bdbbb2'], awningD: 3.0,
    balcony: { floors: [1, 1], depth: 1.0, rail: 'bars', colour: '#e6e6e3' }, roof: 'hip', roofColour: '#d6785e', pitch: 0.25, eaves: 0.6 }), '#b5ad9e'),
  // A two-storey house in lilac-grey render behind a grey wall: arched windows with grilles on the ground floor, white
  // framed windows upstairs, salmon sheet roofs (a tall pyramid hip over the upper floor, a lower skirt round the
  // ground floor, drawn as one hip).
  // ref: SV Oct 2024 (5.55334,-0.31794 h167), (5.55335,-0.31766 h200)
  kernel('w1459813738', '', 2, '#aaa3b3', '#cb735c', { roof: 'hip', pitch: 0.4, eaves: 0.6 }),

  // North side (2016). w626035121 is left out: in 2016 a single-storey hall painted bright green stood there, but the
  // height measured since (nearly 10 m) says it has been rebuilt or added to.
  // Three storeys in pale mint-green render: brown timber doors to lock-ups on the ground floor and to rooms on the
  // first, where a gallery with green rails on slim green columns runs the whole front; one door and a small balcony
  // on the top floor, an outside stair at the east end, a low grey sheet roof. (A newer building on the road hides
  // its lower floors now.)
  // ref: SV May 2016 (5.55355,-0.31569 h347), (5.55354,-0.31589 h19)
  doors(bld('w1475018997', '', { floors: 3, groundH: 3.4, floorH: 3.2, wall: '#a9d8ad', trim: '#93c69b', win: 'dark', frame: '#6b4a35', winW: 1.6, winH: 2.3, sill: 0.1,
    module: 5.0, front: { facing: 179 }, shops: true, shopModule: 5.0, shutters: ['#6b4733'], shopsClosed: 0.85, shopsGlazed: 0,
    balcony: { floors: [1, 1], w: 4, every: 4, depth: 1.8, rail: 'bars', colour: '#3e7d58' }, arcade: { depth: 1.8, module: 5.0, colour: '#9fd0a5' },
    roof: 'hip', roofColour: '#8c8e8c', pitch: 0.15, eaves: 0.5 }), WOOD),
  // w1475018881 is left out: an open lot used as a car park in 2016; whatever stands there now is in no picture.
  // The west end of a long three-storey block in terracotta-orange render (the rest of its front is another footprint):
  // blue-tinted windows, galleries with white balustrades along the front, shops below, a faded pinkish-brown hipped
  // sheet roof with gables over the front.
  // ref: SV May 2016 (5.55367,-0.31153 h18), (5.55365,-0.31193 h53)
  bld('w1470406042', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#e0a072', trim: '#f0ece2', win: 'blue', frame: '#dcdcd8', winW: 2.0, winH: 1.4, module: 3.2,
    front: { facing: 168 }, shops: true, shopModule: 3.2, shutters: ['#8b8e90', '#3d6da8'], roof: 'hip', roofColour: '#a87468', pitch: 0.25, eaves: 0.6 }),
  // w1453909037 is left out: it stands behind the orange block, which hides it from the road.
  // w1453909038 is left out: a grassy lot beside the orange block in 2016, built on since.
  // A furniture showroom of two storeys in white render: the ground floor glazed end to end behind white piers, the
  // upper floor a white wall (its billboards left out) with two big blue-framed windows in the middle, starter bars
  // for another storey on the flat roof (left out). The furniture company's sign of 2016 may have changed; no name.
  // ref: SV May 2016 (5.55377,-0.31034 h338), (5.55374,-0.31063 h11)
  bld('w1479367087', '', { floors: 2, groundH: 4.4, floorH: 3.8, wall: '#efefeb', win: 'clear', frame: '#2f5f9e', winW: 3.2, winH: 2.4, sill: 0.6, module: 9.0,
    front: { facing: 176 }, shops: true, shopModule: 3.6, shopsClosed: 0, shopsGlazed: 0.95, parapet: 0.8 }),
  // Palace Home Decor: one tall storey, a tile and door showroom: the street front clad in grey square panels over a
  // row of glazed shopfronts, the sides white render, a low gabled sheet roof behind (its white gable end shows on the
  // west).
  // ref: SV Oct 2024 (5.55387,-0.30993 h14), May 2016 (5.55377,-0.31034 h44)
  {
    id: 'w585935560', name: 'Palace Home Decor', floors: 2, groundH: 4.0, floorH: 3.2,
    skin: [
      { sides: { facing: 161 }, floors: [0, 0], skin: { kind: 'shops', module: 4.5, pier: '#e4e3df', finish: 'render', closed: 0, glazed: 0.9, openH: 3.2 } },
      { sides: { facing: 161 }, skin: { kind: 'solid', wall: '#7f8286', finish: 'acp', panel: [1.5, 1.6], joint: '#606367' } },
      { skin: { kind: 'punched', wall: '#e9e8e3', module: 6.0, win: [1.0, 1.4], sill: 1.2, reveal: 0.12, frame: '#4a4d50', glass: glass('dark') } },
    ],
    roof: { gables: { n: 1, pitch: 0.12, colour: '#a5a7a5', along: true, overhang: 0.4 } },
  },
  // In Oct 2024 the two-storey church building of 2016 (Strait Gate Ministries) is being pulled down: its front is
  // gone, rubble fills the plot and reinforcement cages for new foundations stand in it.
  skip('w1431586903', 'being demolished in oct 2024, new foundations going in'),
  // Palace (OSM), the Super Save supermarket in 2024, on a lot of kiosks and containers in 2016: two tall storeys clad
  // in grey panels, a glazed shopfront along the ground floor in blue frames, big dark windows above; at each front
  // corner a block clad in blue square tiles under a deep red band (logos left out); long grey ribbed metal sides.
  // ref: SV Oct 2024 (5.55401,-0.30931 h333), (5.55408,-0.30906 h31); Mar 2016 (5.55401,-0.30923 h357)
  {
    id: 'w1245216746', name: 'Palace', floors: 2, groundH: 4.8, floorH: 4.4,
    skin: [
      { sides: { facing: 162 }, floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#2c55a6', mullionW: 0.25, glass: glass('clear', { lit: 'always' }) } },
      { sides: { facing: 162 }, skin: { kind: 'punched', wall: '#8b8e91', finish: 'acp', module: 5.0, win: [4.0, 2.6], sill: 0.8, reveal: 0.1, frame: '#3b3e41', glass: glass('dark') } },
      { skin: { kind: 'solid', wall: '#a9acad', finish: 'ribbed' } },
    ],
    parts: [0.1, 0.87].map((at) => ({
      anchor: { side: { facing: 162 }, at, w: at < 0.5 ? 7 : 10, d: 7, out: 0.3 }, floors: [1, 1] as [number, number],
      skin: [{ skin: { kind: 'solid' as const, wall: '#2c55a6' as Hex, finish: 'tile' as const, panel: [0.6, 0.6] as [number, number], joint: '#22468a' as Hex } }],
      roof: { parapet: 2.0, coping: '#d2352f' as Hex },
    })),
    roof: { parapet: 1.0, coping: '#8b8e91' },
  },
  // Frimps Oil's canopy: a flat roof on white columns with a red fascia (the logo left out), white underneath.
  // ref: SV Oct 2024 (5.55418,-0.30873 h347), (5.55408,-0.30906 h16)
  { id: 'w585935558', name: 'Frimps Oil', floors: 1, groundH: 5.4,
    skin: [{ skin: { kind: 'open', module: 6.0, colW: 0.45, colour: '#e9e9e7', fascia: 1.0, fasciaColour: '#d3262c' } }],
    roof: { parapet: 0, deck: '#dcdcda' } },
  // A row of single-storey lock-up shops under signboards (a chemist among them) with a white first floor of a few
  // dark windows over its west half and the bare block walls and column stubs of an unfinished first floor over the
  // east half; a bar's green tent in front.
  // ref: SV Oct 2024 (5.55447,-0.30792 h315), (5.55433,-0.30827 h6)
  bld('w1476560465', '', { floors: 1, groundH: 3.8, wall: '#e6e3dc', front: { facing: 172 }, shops: true, shopModule: 3.4, shutters: ['#7c7f82', '#3f6e9e', '#2f6a4a'],
    shopsClosed: 0.4, parapet: 0.6,
    extra: { parts: [
      { anchor: { side: { facing: 172 }, at: 0.3, w: 14, d: 9 }, floors: [1, 1],
        skin: [{ skin: { kind: 'punched', wall: '#eeede8', module: 2.8, win: [1.3, 1.3], sill: 0.9, reveal: 0.12, frame: '#3a3d40', glass: glass('dark') } }],
        roof: { parapet: 0.5, coping: '#eeede8' } },
      { anchor: { side: { facing: 172 }, at: 0.78, w: 16, d: 12 }, floors: [1, 1],
        skin: [{ skin: { kind: 'solid', wall: '#d9d6cd', finish: 'concrete' } }], roof: { parapet: 0, deck: '#a9a59c' } },
    ] } }),
  // West African Hardware & Decor (its sign): a showroom of three storeys in beige render framed in grey stone tiles
  // (the columns and floor edges), strips of grey glass blocks, blue-framed windows, a recessed middle bay with steel
  // rails on the upper floors, the ground floor glazed; flat roof.
  // ref: SV Oct 2024 (5.55454,-0.30772 h346), (5.55443,-0.30802 h17)
  bld('w1453909091', 'West African Hardware & Decor', { floors: 3, groundH: 4.2, floorH: 3.5, wall: '#cdbf9f', trim: '#7b7e80', ledges: true, pilasters: true,
    win: 'dark', frame: '#2f5d9a', winW: 1.8, winH: 1.5, module: 4.5, front: { facing: 160 }, shops: true, shopModule: 3.6, shopsClosed: 0, shopsGlazed: 0.85, parapet: 0.9 }),
  // A tyre dealer's sheds in a yard of stacked tyres: a long low row of block and timber under rusty sheet roofs.
  // ref: SV Oct 2024 (5.55507,-0.30620 h333), (5.55500,-0.30640 h22)
  kernel('ob@-9561.2,-6050.2', '', 1, '#c2b9aa', '#8a5b3f', { roof: 'gable', pitch: 0.12, groundH: 3.0, eaves: 0.6, wallMat: 'block' }),
  // Engen's canopy at the Weija junction: a flat roof on white columns with a deep blue fascia (the logo left out),
  // white underneath. (The red and white block behind is another footprint.)
  // ref: SV Oct 2024 (5.55561,-0.30471 h339), (5.55550,-0.30500 h20)
  { id: 'w585935555', name: 'Engen', floors: 1, groundH: 5.4,
    skin: [{ skin: { kind: 'open', module: 6.2, colW: 0.5, colour: '#e6e6e4', fascia: 1.0, fasciaColour: '#1f4f9e' } }],
    roof: { parapet: 0, deck: '#dcdcda' } },
  // Advance Body Sculpture: four storeys, the end to the road all blue reflective glass, a round drum at the west corner
  // with a red band round its top beside a square glass bay; behind them a plain block of white render with punched
  // windows; a glazed lobby on the ground floor.
  // ref: SV Oct 2024 (5.55582,-0.30414 h344), (5.55575,-0.30436 h15)
  {
    id: 'w672670915', name: 'Advance Body Sculpture', floors: 4, groundH: 4.2, floorH: 3.5,
    skin: [
      { sides: { runs: [0, 1, 2, 3] }, floors: [3, 3], skin: { kind: 'solid', wall: '#d8442f', finish: 'acp', panel: [1.2, 3.5], joint: '#b8392a' } },
      { sides: { facing: 200, spread: 75 }, floors: [0, 0], skin: { kind: 'curtain', module: 1.5, mullion: '#8a8f94', glass: glass('clear', { lit: 'always' }) } },
      { sides: { facing: 200, spread: 75 }, skin: { kind: 'curtain', module: 1.25, mullion: '#2c4f86', glass: glass('blue', { refl: 0.6 }) } },
      { skin: { kind: 'punched', wall: '#ebeae5', module: 3.2, win: [1.1, 1.3], sill: 0.9, reveal: 0.12, frame: '#55595d', glass: glass('dark') } },
    ],
    roof: { parapet: 0.5, coping: '#ebeae5' },
  },
  // A filling station's canopy (Petrosol in 2016, Santol in OSM now): a flat roof on white columns with a blue fascia.
  // Paint as in 2016.
  // ref: SV May 2016 (5.55613,-0.30307 h348)
  { id: 'w672443766', name: 'Santol', floors: 1, groundH: 5.0,
    skin: [{ skin: { kind: 'open', module: 6.0, colW: 0.4, colour: '#ebebe9', fascia: 0.8, fasciaColour: '#24509c' } }],
    roof: { parapet: 0, deck: '#dcdcda' } },
  // w672443767 is left out: its 21-point outline wraps some 2,200 m2 like a compound wall; in 2016 only a two-storey
  // grey shop building with a big thatched roof on top stood at its road end (pictures from 2016 only).
  // w1476970029 is left out: in 2016 an open-sided steel shed over a concrete-products yard; the footprint and its
  // 7.7 m height are newer than any picture.
  // Lucky Oil: one outline over the station's canopy and its building. The canopy in front: a flat roof on red columns
  // with a blue fascia; behind it the station building, two storeys of white render under a blue hipped sheet roof,
  // blue-framed glazing below and a first-floor balcony with white rails.
  // ref: SV Oct 2024 (5.55726,-0.29979 h340), May 2016 (5.55718,-0.30015 h12)
  { id: 'ob@-8863.4,-5782.7', name: 'Lucky Oil', floors: 1, groundH: 5.0,
    skin: [{ skin: { kind: 'open', module: 6.0, colW: 0.45, colour: '#c8352d', fascia: 0.9, fasciaColour: '#2a55a3' } }],
    roof: { parapet: 0, deck: '#dcdcda' },
    parts: [{
      anchor: { side: { facing: 355 }, at: 0.5, w: 17.4, d: 15.6, out: 0.1 }, floors: [0, 1], floorH: 3.4,
      skin: [
        { floors: [0, 0], sides: { facing: 175 }, skin: { kind: 'curtain', module: 2.4, mullion: '#2f5fa8', mullionW: 0.12, glass: glass('clear', { lit: 'always' }) } },
        { skin: { kind: 'punched', wall: '#ecebe6', module: 3.4, win: [1.6, 1.5], sill: 0.9, reveal: 0.12, frame: '#2f5fa8', glass: glass('blue') } },
      ],
      balconies: [{ sides: { facing: 175 }, floors: [1, 1], depth: 1.2, slab: '#ecebe6', rail: 'bars', railColour: '#f0f0ee' }],
      roof: { hip: { pitch: 0.3, overhang: 0.6, colour: '#3f72b8', finish: 'metal' } },
    }] },
  // Pambros Salt Industries (its sign): a factory hall of eight barrel vaults side by side, their arched ends to the
  // road; concrete columns with tall grey louvred panels between them, a louvred vent in each arch, tan vaults.
  // ref: SV Oct 2024 (5.55731,-0.29938 h187), (5.55747,-0.29896 h215)
  { id: 'w640298556', name: 'Pambros Salt Industries', floors: 1, groundH: 8.0,
    skin: [{ skin: { kind: 'frame', frame: '#c4c3bd', finish: 'concrete', module: 3.8, colW: 0.6, colD: 0.35, slabH: 0.7, slabD: 0.2, recess: 0.35,
      infill: { kind: 'solid', wall: '#8d9294', finish: 'louvre' } } }],
    roof: { vault: { rise: 3.4, colour: '#b29b7d', n: 8, overhang: 0.4 } } },
  // TotalEnergies' canopy: a flat roof on dark grey columns, a dark grey fascia with a red stripe (logos left out).
  // ref: SV Oct 2024 (5.55765,-0.29877 h333), (5.55754,-0.29903 h27)
  { id: 'w672674945', name: 'TotalEnergies', floors: 1, groundH: 4.8,
    skin: [{ skin: { kind: 'open', module: 5.3, colW: 0.45, colour: '#6b6661', fascia: 0.7, fasciaColour: '#5b5753', stripe: '#d9452f' } }],
    roof: { parapet: 0, deck: '#dcdcda' } },
  // EU Chinatown (the mall's name over its roof), its east block: a tall box clad in dark grey ribbed metal with a row
  // of glazed shops under a yellow fascia (a burger bar) on the ground floor, the long east side a pattern of dark and
  // light grey panels; the roof letters and the posters are left out. The rest of the mall is other footprints.
  // ref: SV Oct 2024 (5.55756,-0.29871 h170), (5.55767,-0.29844 h195)
  {
    id: 'ob@-8707.1,-5861.9', name: 'EU Chinatown', floors: 3, groundH: 5.0, floorH: 4.2,
    skin: [
      { sides: { facing: 338 }, floors: [0, 0], skin: { kind: 'shops', module: 4.0, pier: '#e7b52a', finish: 'acp', closed: 0, glazed: 0.85 } },
      { sides: { facing: 338 }, skin: { kind: 'solid', wall: '#5f6264', finish: 'ribbed' } },
      { sides: { facing: 68 }, skin: { kind: 'mosaic', module: 1.4, rows: 3, stagger: true, colours: ['#4f5356', '#e3e4e2', '#9a9d9f', '#4f5356', '#e3e4e2'], finish: 'acp' } },
      { skin: { kind: 'solid', wall: '#6a6d6f', finish: 'ribbed' } },
    ],
    roof: { parapet: 1.0, coping: '#5f6264' },
  },
  // A black water tank on a concrete stand beside a gate, not a building.
  skip('ob@-8632.3,-5819.2', 'a water tank on a concrete stand beside a gate, not a building'),
  // A two-storey house in cream render behind a cement store, white-framed windows, a small first-floor loggia, a
  // grey-blue hipped sheet roof.
  // ref: SV Oct 2024 (5.55777,-0.29795 h155), (5.55771,-0.29834 h126 from the west)
  kernel('ob@-8619.4,-5816.1', '', 2, '#ece4cc', '#7d8891', { roof: 'hip', pitch: 0.25, eaves: 0.6 }),
  // Four storeys in cream render with dark grey strips between pairs of blue-framed windows, the first floor's wide
  // windows behind blue grilles, roller shutters along the ground floor, a glazed stair strip up the middle under a
  // small gable, a low pale green hipped sheet roof.
  // ref: SV Oct 2024 (5.55781,-0.29783 h133), (5.55800,-0.29757 h184)
  bld('w668071760', '', { floors: 4, groundH: 3.8, floorH: 3.3, wall: '#e5dccb', trim: '#5f6366', pilasters: true, win: 'dark', frame: '#3f6fb0', winW: 1.3, winH: 1.5,
    module: 6.0, perModule: 2, front: { facing: 349 }, shops: true, shopModule: 3.6, shopsClosed: 0.9, shopsGlazed: 0, shutters: ['#b9bab6', '#a8a9a5'],
    roof: 'hip', roofColour: '#a3b4a6', pitch: 0.2, eaves: 0.6,
    extra: { blades: [{ side: { facing: 349 }, at: 0.5, floors: [1, 3], w: 2.2, d: 0.2, colour: '#5c7d99' }] } }),
  // Behind it, a second block (seen from the west past the cement store): white render with dark grey bands at the
  // floor lines, small blue-framed windows, a grey-blue gabled sheet roof with its gable end to the west.
  // ref: SV Oct 2024 (5.55771,-0.29834 h126), (5.55783,-0.29803 h158)
  bld('ob@-8591.6,-5806.7', '', { floors: 4, groundH: 3.6, floorH: 3.3, wall: '#ece9e1', trim: '#55595c', ledges: true, win: 'dark', frame: '#3f6fb0', winW: 1.0, winH: 1.2,
    module: 3.2, front: { facing: 348 }, roof: 'gable', roofColour: '#7b8a97', pitch: 0.25, eaves: 0.5 }),
];
