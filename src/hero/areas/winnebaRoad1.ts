// Winneba Road (N1) at Weija, from the Melcom billboard opposite West Hills Mall east past the KFC and Shell corner,
// Akua-Akomah Plaza and the ADB branch to Amalena Plaza and the blocks by Atta Mills Road, batch 1 (the route streets).
// Street View look-only, Oct 2024 (one Mar 2016 view for the first building). Written from the batch file. Brands,
// logos, billboards, banners and murals are left out; the walls under them are drawn. Brand paint is kept on the two
// filling-station canopies (Shell's yellow and red, Petrosol's navy).
//
// Left out (the procedural shell stays): w1450636126 (behind the beige two-storey block w1436010624, hidden by it in
// every view), w1450636135 (behind the west end of the galleried block w1450636136, hidden by it), w1458372744 (behind
// the white arcaded block w1475421916, hidden by it).
// Skipped: ob@-13889.9,-6979.0 (a second outline of the green galleried block's front), w1451118501 (a stall under a
// canvas tent among the roadside stalls), w1432061924 (the ADB branch's forecourt: parked cars and a canopy tent).
import { bld, frame, glass, kernel, shed, skip } from '../kit';
import type { FrameSkin, Hex, HeroSpec, PunchedSkin, ShopsSkin, SkinRule } from '../types';

/** Punched windows in a rendered wall: dark glass in dark frames unless told otherwise. */
const pw = (wall: Hex, module: number, win: [number, number], o: Partial<PunchedSkin> = {}): PunchedSkin => ({
  kind: 'punched', wall, finish: 'render', module, win, sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('dark'), ...o,
});

/** A gallery inside the outline: columns and slab edges on the facade line, the wall with its doors and windows set
 *  back behind them (the rail goes on as a shallow balcony). */
const gallery = (colour: Hex, infill: PunchedSkin, module: number, recess: number): FrameSkin => ({
  kind: 'frame', frame: colour, finish: 'render', module, colW: 0.35, colD: 0.06, slabH: 0.28, slabD: 0.06, recess, infill,
});

/** A row of shops on the ground floor. */
const shopsOf = (pier: Hex, shutters: Hex[], closed: number, glazed: number, module = 3.6, openH = 3.0): ShopsSkin => ({
  kind: 'shops', module, pier, finish: 'render', shutters, closed, glazed, openH,
});

/** A spec from a helper with extra skin rules put first (a bay the helper's sides cannot single out). */
const withRules = (spec: HeroSpec, rules: SkinRule[]): HeroSpec => ({ ...spec, skin: [...rules, ...spec.skin] });

// the green galleried block opposite the West Hills Mall junction
const MINT: Hex = '#a9c4ae';
// the long galleried block at Weija: white walls between tan columns and slab edges
const GAL_WALL: Hex = '#e6e0d4';
const GAL_TAN: Hex = '#c6a983';
// the blue-grey block with the big windows
const SLATE: Hex = '#9eb0c9';
// the KFC and the Melcom building
const KFC_WHITE: Hex = '#eeede9';
const KFC_RED: Hex = '#c4161c';
const MEL: Hex = '#d9a845';
// Akua-Akomah Plaza
const AKUA: Hex = '#ece3a4';
// the charcoal galleried block east of the Ecobank POI
const CHAR: Hex = '#4b5058';

export const specs: HeroSpec[] = [
  // --- south side, opposite West Hills Mall ---

  // Two storeys of pale grey-beige render under a tall parapet, white-framed windows, its narrow end to the road (the
  // 2016 shell had a curved bay at that end, not drawn); in 2024 only its north corner shows beside a big billboard.
  // ref: SV Mar 2016 (5.54671,-0.34614 h199) and Oct 2024 (5.54657,-0.34592 h235)
  bld('w1095941442', '', { floors: 2, groundH: 3.6, floorH: 3.2, parapet: 1.2, wall: '#d6d0c2', trim: '#e4e0d6', front: { facing: 25 },
    win: 'clear', frame: '#eeeeea', winW: 1.4, winH: 1.4, module: 3.0, plant: 1 }),

  // --- north side, Ngleshi Amanfro ---

  // Two storeys of grimy beige render under a low hipped sheet roof gone grey-green: dark-framed windows and two
  // panels of breeze blocks upstairs, two small balconies with dark bars, shops below a rusty lean-to sheet awning.
  // ref: SV Oct 2024 (5.54678,-0.34595 h5) and (5.54684,-0.34611 h54)
  bld('w1436010624', '', { floors: 2, groundH: 3.6, floorH: 3.1, wall: '#dccdb4', front: { facing: 202 },
    win: 'dark', frame: '#4f4338', winW: 1.2, winH: 1.3, module: 3.2,
    shops: true, shopModule: 3.6, shutters: ['#3b4e8c', '#8e9294'], shopsClosed: 0.3, shopsGlazed: 0.3, awnings: ['#7a5638'], awningD: 2.2,
    balcony: { floors: [1, 1], every: 3, w: 1, depth: 0.7, rail: 'bars', colour: '#3a3c3e', slab: '#cdbfa6' },
    roof: 'hip', roofColour: '#8f9b8d', pitch: 0.15, eaves: 0.6 }),
  // Two storeys of pale sage-green render under a brown concrete-tile hipped roof: dark-framed casements, two recessed
  // balconies with white bars, open shops and a cement store on the ground floor.
  // ref: SV Oct 2024 (5.54674,-0.34584 h40) and (5.54684,-0.34611 h73)
  bld('w1450636127', '', { floors: 2, groundH: 3.6, floorH: 3.1, wall: '#b8c4b7', front: { facing: 199 },
    win: 'dark', frame: '#4a3d33', winW: 1.4, winH: 1.3, module: 3.2,
    shops: true, shopModule: 3.8, shutters: ['#8e9294', '#9fb7c9'], shopsClosed: 0.2, shopsGlazed: 0.25,
    balcony: { floors: [1, 1], every: 3, w: 1, depth: 0.6, rail: 'bars', colour: '#e8e8e4', slab: '#c9d2c8' },
    roof: 'hip', roofMat: 'tile', roofColour: '#6e5444', pitch: 0.4, eaves: 0.6 }),
  // Three storeys of mint-green render on an L plan: a row of lock-ups with orange and purple painted doors, all shut,
  // and two floors of galleries behind white bar railings between square columns, a flat roof with a thin edge. (Two
  // stale outlines overlap its front, so the pack marks that wall shared: `party: false` keeps its openings.)
  // ref: SV Oct 2024 (5.54658,-0.34532 h359) and (5.54664,-0.34558 h40)
  {
    id: 'w1450636128', floors: 3, groundH: 3.8, floorH: 3.1, party: false,
    skin: [
      { sides: { facing: 202 }, floors: [0, 0], skin: shopsOf(MINT, ['#d98a3a', '#5a3f9a'], 0.95, 0, 4.2) },
      { sides: { facing: 202 }, skin: gallery(MINT, pw(MINT, 4.2, [1.2, 1.3], { perModule: 2, frame: '#4a4d50' }), 4.2, 1.5) },
      { skin: pw(MINT, 4.0, [1.0, 1.2]) },
    ],
    balconies: [{ sides: { facing: 202 }, floors: [1, 2], every: 1, w: 1, depth: 0.12, slab: MINT, rail: 'bars', railColour: '#eceee9' }],
    roof: { parapet: 0.4, coping: '#b9cfbd' },
  },
  skip('ob@-13889.9,-6979.0', 'duplicate of the green galleried block w1450636128 (an outline of its front, about 4 m nearer the road)'),
  // (in no batch; flagged by this batch's check shots: a white box over the green block's front)
  skip('ob@-13899.2,-6982.9', 'stale outline in front of the green galleried block w1450636128'),
  // Only its west end shows, behind the green block: two storeys of pale green under a dark low roof.
  // ref: SV Oct 2024 (5.54658,-0.34532 h16)
  kernel('w1452444114', '', 2, '#b4c6b3', '#55575a', { roof: 'hip', pitch: 0.25 }),
  // Behind bushes and a tree from the road: two storeys of red render with white-framed windows under a pale green
  // hipped sheet roof.
  // ref: SV Oct 2024 (5.54653,-0.34513 h34)
  kernel('w1452444131', '', 2, '#c8434b', '#8cc29a', { roof: 'hip', pitch: 0.3, eaves: 0.6 }),
  // Three storeys of slate blue-grey render: recessed balconies with white balustrades between square piers on the
  // upper floors, dark windows, shops with maroon doors below, the flat roof's slab projecting as a thin brown edge.
  // ref: SV Oct 2024 (5.54636,-0.34437 h358) and (5.54642,-0.34470 h35)
  bld('w1450636130', '', { floors: 3, groundH: 3.8, floorH: 3.1, wall: '#a3adb7', trim: '#d9dde0', front: { facing: 203 },
    win: 'dark', frame: '#3a3d40', winW: 1.3, winH: 1.4, module: 3.0,
    shops: true, shopModule: 3.6, shutters: ['#6b2f2a', '#5a4a3e', '#8e9294'], shopsClosed: 0.5, shopsGlazed: 0.15,
    balcony: { floors: [1, 2], every: 2, w: 1, depth: 0.9, rail: 'bars', colour: '#eeeeea', slab: '#d9dde0' },
    extra: { tiers: [{ floors: [0, 2], cap: { d: 0.5, h: 0.25, colour: '#7a6a5c' } }], roof: { parapet: 0.3, coping: '#7a6a5c' } } }),
  // Three storeys on a stepped plinth, some 37 m along the road: white walls between tan columns and slab edges,
  // galleries along both upper floors (grey bar railings on the first, brown lattice on the second) with dark wooden
  // doors and windows, lock-ups below with green, yellow and grey doors, a low rusty sheet roof reaching over the
  // galleries.
  // ref: SV Oct 2024 (5.54629,-0.34377 h337) and (5.54632,-0.34405 h27)
  {
    id: 'w1450636136', floors: 3, groundH: 3.6, floorH: 3.1, plinth: 0.7, plinthWall: { colour: '#bfb3a0', finish: 'concrete' },
    skin: [
      { sides: { facing: 185 }, floors: [0, 0], skin: shopsOf(GAL_WALL, ['#7fa57d', '#c4ae62', '#9a9c94', '#4f8a5b'], 0.55, 0.05, 3.9) },
      { sides: { facing: 185 }, skin: pw(GAL_WALL, 3.9, [1.1, 1.8], { perModule: 2, sill: 0.3, frame: '#4a3a2e' }) },
      { skin: pw('#d2bd9c', 4.5, [0.9, 1.1]) },
    ],
    balconies: [
      { sides: { facing: 185 }, floors: [1, 1], every: 1, w: 1, depth: 1.6, slab: GAL_TAN, rail: 'bars', railColour: '#8a8c8e' },
      { sides: { facing: 185 }, floors: [2, 2], every: 1, w: 1, depth: 1.6, slab: GAL_TAN, rail: 'lattice', railColour: '#6b4a34' },
    ],
    ground: { arcade: [{ sides: { facing: 185 }, floors: 3, module: 3.9, depth: 1.6, colW: 0.35, colour: GAL_TAN }] },
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#6f6a62', wall: GAL_WALL, pitch: 0.12, overhang: 2.1, roofOnly: true },
  },
  // Three storeys faced in red-brown brick with white-framed windows, small projecting bays and balconies with dark
  // bar railings, under a slate-grey hipped sheet roof.
  // ref: SV Oct 2024 (5.54626,-0.34315 h357) and (5.54627,-0.34295 h351)
  bld('w1447902301', '', { floors: 3, groundH: 3.4, floorH: 3.1, wall: '#a45e46', finish: 'brick', trim: '#b98a74', front: { facing: 204 },
    win: 'dark', frame: '#e9e9e5', winW: 1.2, winH: 1.5, module: 3.0,
    balcony: { floors: [1, 2], every: 3, w: 1, depth: 1.0, rail: 'bars', colour: '#2f3133', slab: '#b98a74' },
    roof: 'hip', roofColour: '#6f7f8b', pitch: 0.3, eaves: 0.5 }),
  // Three storeys of periwinkle-blue render with a white east side under a low red-brown hipped sheet roof: four big
  // windows across the first floor, four small dark openings above, the ground floor behind a red awning and a fence.
  // ref: SV Oct 2024 (5.54627,-0.34295 h351) and (5.54626,-0.34315 h357)
  {
    id: 'w1447904503', floors: 3, groundH: 3.6, floorH: 3.2,
    skin: [
      { sides: { facing: 201 }, floors: [0, 0], skin: pw(SLATE, 3.4, [1.6, 2.4], { sill: 0.2 }) },
      { sides: { facing: 201 }, floors: [1, 1], skin: pw(SLATE, 3.4, [2.6, 1.9], { sill: 0.5, frame: '#2e3134', glass: glass('dark', { lit: 'always' }) }) },
      { sides: { facing: 201 }, floors: [2, 2], skin: pw(SLATE, 3.4, [1.3, 1.2], { sill: 1.0, frame: '#2e3134' }) },
      { skin: pw('#e3e6ea', 4.5, [1.0, 1.1]) },
    ],
    ground: { canopies: [{ sides: { facing: 201 }, depth: 2.5, h: 3.2, colour: '#a8352f', slope: 0.3, finish: 'fabric' }] },
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#93584a', wall: SLATE, pitch: 0.18, overhang: 0.5, roofOnly: true },
  },
  // A single-storey timber-clad bar on the side road, open at the front, under a flat roof.
  // ref: SV Oct 2024 (5.54634,-0.34218 h346) and (5.54630,-0.34248 h32)
  kernel('w1451118557', '', 1, '#7c5a3e', '#5e4a3a', { roof: 'flat', groundH: 3.4 }),
  skip('w1451118501', 'a roadside stall under a canvas tent'),

  // --- south side, the KFC and Shell corner ---

  // KFC: a white ground floor with big black-framed windows, its east end in the brand's red, and a smaller upper floor
  // of dark grey with dark glass (a games lounge) set back on its roof; the graphics and signs are left out.
  // ref: SV Oct 2024 (5.54612,-0.34205 h162) and (5.54614,-0.34195 h158)
  {
    id: 'w1451118570', name: 'KFC', floors: 2, groundH: 4.4, floorH: 3.6,
    skin: [
      { sides: { facing: 84 }, floors: [0, 0], skin: pw(KFC_RED, 4.0, [3.0, 2.8], { sill: 0.2, frame: '#1e1f21', glass: glass('dark', { lit: 'always' }) }) },
      { sides: { facing: 354 }, floors: [0, 0], skin: pw(KFC_WHITE, 6.0, [2.6, 2.8], { sill: 0.2, frame: '#1e1f21', glass: glass('dark', { lit: 'always' }) }) },
      { sides: { facing: 264 }, floors: [0, 0], skin: pw(KFC_WHITE, 6.0, [2.6, 2.8], { sill: 0.2, frame: '#1e1f21', glass: glass('dark', { lit: 'always' }) }) },
      { floors: [1, 1], skin: pw('#3b3d41', 3.0, [2.2, 2.0], { sill: 0.6, frame: '#1f2022' }) },
      { skin: { kind: 'solid', wall: KFC_WHITE, finish: 'render' } },
    ],
    tiers: [{ floors: [0, 0] }, { floors: [1, 1], inset: 2.0 }],
    roof: { parapet: 1.0, coping: '#3b3d41' },
  },
  // The Shell station's canopy over the pumps: a white underside on white columns, the deep fascia in the brand's
  // yellow with a red stripe (the logos left out).
  // ref: SV Oct 2024 (5.54614,-0.34195 h158) and (5.54626,-0.34167 h214)
  { id: 'w1452376553', name: 'Snail', floors: 1, groundH: 5.6,
    skin: [{ skin: { kind: 'open', module: 8.5, colW: 0.6, colour: '#efeeea', fascia: 1.2, fasciaColour: '#f2b51c', stripe: '#d63a2a' } }],
    roof: { parapet: 0, deck: '#e8e8e5' } },
  // The Melcom building (the store has moved to West Hills Mall): two tall storeys of mustard-yellow render, a row of
  // glazed shops along the road and the side street, square windows with teal glass upstairs, a bay of teal curtain
  // glass in the middle of the front, and a blank stretch west of it where the restaurant's sign box hangs (left out).
  // ref: SV Oct 2024 (5.54622,-0.34176 h155), (5.54637,-0.34130 h199) and (5.54622,-0.34176 h192)
  {
    id: 'w215548929', name: 'Melcom', floors: 2, groundH: 4.6, floorH: 4.0,
    skin: [
      { sides: { facing: 352 }, floors: [0, 0], skin: shopsOf(MEL, ['#8e9294', '#3f4245'], 0.15, 0.6, 4.6, 3.4) },
      { sides: { facing: 262 }, floors: [0, 0], skin: shopsOf(MEL, ['#8e9294', '#3f4245'], 0.2, 0.5, 4.6, 3.4) },
      { sides: { runs: [5] }, floors: [1, 1], skin: { kind: 'curtain', module: 1.6, mullion: '#e6e4dc', mullionW: 0.1, glass: { tint: '#5f8f8c', refl: 0.45 } } },
      { sides: { runs: [7] }, floors: [1, 1], skin: { kind: 'solid', wall: MEL, finish: 'render' } },
      { sides: { facing: 352 }, floors: [1, 1], skin: pw(MEL, 3.6, [1.5, 1.6], { sill: 1.0, frame: '#e9e9e4', glass: { tint: '#6e9a98', refl: 0.4 } }) },
      { sides: { facing: 262 }, floors: [1, 1], skin: pw(MEL, 3.6, [1.5, 1.6], { sill: 1.0, frame: '#e9e9e4', glass: { tint: '#6e9a98', refl: 0.4 } }) },
      { skin: pw(MEL, 5.0, [1.0, 1.0]) },
    ],
    roof: { parapet: 1.2, coping: '#cfa040', plant: [{ w: 5, d: 3.5, h: 2.4, colour: '#cfa040' }] },
  },

  // --- Weija junction ---

  // Four storeys of bare grey-beige plaster on an L plan under a terracotta hipped sheet roof: small white-framed
  // windows, recessed balconies with solid upstands, the stair wing at the east end rising a little higher (not drawn).
  // ref: SV Oct 2024 (5.54711,-0.33919 h163) and (5.54724,-0.33892 h193)
  bld('w1432061852', '', { floors: 4, groundH: 3.2, floorH: 3.0, wall: '#ccbfa7', front: { facing: 341 },
    win: 'dark', frame: '#eeeeea', winW: 1.2, winH: 1.2, module: 3.0,
    balcony: { floors: [1, 3], every: 3, w: 1, depth: 0.4, rail: 'solid', colour: '#ccbfa7', slab: '#c2b59d' },
    roof: 'hip', roofColour: '#b95b49', pitch: 0.3, eaves: 0.6 }),
  // A row of market stalls under one rusty sheet roof on timber posts.
  // ref: SV Oct 2024 (5.54748,-0.33867 h323)
  { id: 'ob@-13167.6,-6887.3', floors: 1, groundH: 3.0,
    skin: [{ skin: { kind: 'open', module: 4.0, colW: 0.15, colour: '#6e5a46', fascia: 0.25, fasciaColour: '#8a5a3a' } }],
    roof: { parapet: 0, deck: '#8d6446' } },
  // Akua-Akomah Plaza (the name is on its gable): three storeys of pale yellow render some 68 m long, its gable end to
  // the road, galleries with white bar railings along both long sides on white columns, shops all round the ground
  // floor, a green sheet roof reaching over the galleries.
  // ref: SV Oct 2024 (5.54720,-0.33901 h153), (5.54739,-0.33855 h200) and (5.54711,-0.33919 h163)
  {
    id: 'w765938404', name: 'Akua-Akomah Plaza', floors: 3, groundH: 3.8, floorH: 3.2,
    skin: [
      { floors: [0, 0], skin: shopsOf(AKUA, ['#8e9294', '#c33a2e', '#3f6fa8'], 0.35, 0.3, 4.0) },
      { sides: 'longest', skin: pw(AKUA, 4.0, [1.3, 1.5], { perModule: 2, frame: '#5a4a3c' }) },
      { skin: pw(AKUA, 3.0, [1.3, 1.4]) },
    ],
    balconies: [{ sides: 'longest', floors: [1, 2], every: 1, w: 1, depth: 1.6, slab: '#efece0', rail: 'bars', railColour: '#f2f2ee' }],
    ground: { arcade: [{ sides: 'longest', floors: 3, module: 4.0, depth: 1.6, colW: 0.35, colour: '#f2efe4' }] },
    roof: { parapet: 0 },
    procedural: { roof: 'gable', roofMat: 'sheet', roofColour: '#4f9a62', wall: AKUA, pitch: 0.3, overhang: 2.0, roofOnly: true },
  },

  // --- north side, east of the junction ---

  // Two storeys of cream render under a row of three gables facing the road (part of the roof is red sheet, the rest
  // tan): a gallery with brown railings across the first floor, glazed shops below a grey lean-to awning.
  // ref: SV Oct 2024 (5.54791,-0.33777 h324) and (5.54781,-0.33802 h360)
  bld('w1432061974', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#e8dcc6', front: { facing: 163 },
    win: 'dark', frame: '#3c3a38', winW: 1.4, winH: 1.4, module: 3.4,
    shops: true, shopModule: 3.8, shutters: ['#8e9294'], shopsClosed: 0.15, shopsGlazed: 0.5, awnings: ['#7d8c99'], awningD: 1.8,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.4, rail: 'bars', colour: '#4a3c32', slab: '#e8dcc6' },
    gables: { n: 3, pitch: 0.4, colour: '#c9a57c', overhang: 0.5 } }),

  // --- south side ---

  // A bank branch: two storeys of white render with dark windows under a dark grey standing-seam hipped roof, a glazed
  // entrance under a small canopy (its sign left out).
  // ref: SV Oct 2024 (5.54760,-0.33806 h178) and (5.54771,-0.33781 h208)
  bld('w765938397', '', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#f1f0ec', front: { facing: 338 },
    win: 'dark', frame: '#3a3c3e', winW: 1.6, winH: 1.4, module: 3.4, roof: 'hip', roofColour: '#3c4044', pitch: 0.35, eaves: 0.6,
    extra: { ground: { canopies: [{ sides: { facing: 338 }, at: 0.4, w: 6, depth: 1.5, h: 3.4, t: 0.3, colour: '#e9e9e6' }] } } }),
  // A modern villa behind a lawn: two storeys of white render between sea-green pilasters, big dark windows, a balcony
  // with a glass balustrade at the middle, a flat roof under a white cornice.
  // ref: SV Oct 2024 (5.54771,-0.33781 h164)
  bld('w1458372771', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#efefeb', trim: '#2f8a86', pilasters: true, front: { facing: 337 },
    win: 'dark', frame: '#2f3133', winW: 2.0, winH: 1.6, module: 4.0,
    balcony: { floors: [1, 1], every: 3, w: 1, depth: 1.2, rail: 'glass', colour: '#f2f2ee', slab: '#efefeb' },
    extra: { roof: { parapet: 0.8, coping: '#f4f4f0' } } }),

  // --- north side ---

  // An unfinished two-storey concrete frame among the scrap yards, a white equipment hut on its roof (the lattice mast
  // beside it is not drawn).
  // ref: SV Oct 2024 (5.54824,-0.33683 h334) and (5.54835,-0.33656 h325)
  frame('ob@-12964.9,-6792.1', 2, { floorH: 3.0, extra: { roof: { parapet: 0, deck: '#8d887f', plant: [{ w: 2.6, d: 2.4, h: 2.4, colour: '#e3e3df' }] } } }),
  // ADB's Weija branch: a box of white panels over a ground floor of grey wall and green-tinted glass doors under a
  // thin canopy (the bank's green sign band left out).
  // ref: SV Oct 2024 (5.54835,-0.33656 h325) and (5.54824,-0.33683 h358)
  {
    id: 'w1432061930', name: 'ADB, Weija branch', floors: 2, groundH: 3.6, floorH: 2.8,
    skin: [
      { sides: { facing: 166 }, floors: [0, 0], skin: pw('#c9cccd', 3.0, [2.0, 2.4], { sill: 0.3, frame: '#2f6e3c', glass: { tint: '#3e7d55', refl: 0.35, lit: 'always' } }) },
      { skin: { kind: 'solid', wall: '#f1f1ef', finish: 'acp', panel: [2.4, 2.8], joint: '#d9dad8' } },
    ],
    ground: { canopies: [{ sides: { facing: 166 }, depth: 1.0, h: 3.4, t: 0.35, colour: '#cfd3d2' }] },
    roof: { parapet: 0.4, coping: '#f1f1ef' },
  },
  skip('w1432061924', 'the ADB branch forecourt: parked cars and a canopy tent'),

  // --- south side ---

  // A hotel behind its scalloped green boundary wall: three storeys of mint-green render under a pale green hipped
  // sheet roof, wide windows of light blue glass, a white railing round the top floor, a gold-brown canopy over the
  // entrance between two curved stairs (not drawn). Its name on the wall is partly hidden.
  // ref: SV Oct 2024 (5.54803,-0.33703 h171) and (5.54814,-0.33676 h198)
  bld('w1458372777', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#a9d3bb', trim: '#e8ece6', front: { facing: 336 },
    win: 'blue', frame: '#e8ece6', winW: 2.2, winH: 1.6, module: 3.2,
    balcony: { sides: { runs: [7] }, floors: [2, 2], every: 1, w: 1, depth: 1.0, rail: 'bars', colour: '#f0f0ec', slab: '#e8ece6' },
    roof: 'hip', roofColour: '#86b98f', pitch: 0.28, eaves: 0.8,
    extra: { ground: { canopies: [{ sides: { runs: [7] }, at: 0.5, w: 7, depth: 3.5, h: 3.4, t: 0.5, colour: '#8a6b3c', posts: true }] } } }),
  // Two storeys of white render under a low tan sheet hipped roof: an arcaded loggia across the first floor with a
  // white balustrade (the round arches are not drawn), shops below with glazed, red and grey fronts.
  // ref: SV Oct 2024 (5.54805,-0.33696 h138) and (5.54814,-0.33676 h186)
  bld('w1475421916', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#efefeb', front: { facing: 339 },
    win: 'dark', frame: '#3a3c3e', winW: 2.4, winH: 2.3, sill: 0.15, module: 3.4,
    shops: true, shopModule: 4.2, shutters: ['#4f5357', '#6b6e72'], shopsClosed: 0.45, shopsGlazed: 0.35,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 0.4, rail: 'bars', colour: '#f2f2ee', slab: '#efefeb' },
    roof: 'hip', roofColour: '#cfa66c', pitch: 0.18, eaves: 0.8 }),
  // Two storeys of weathered beige render behind its boundary wall and trees: a gallery across the first floor with a
  // balustrade of breeze-block panels on square columns, dark windows, a flat roof.
  // ref: SV Oct 2024 (5.54828,-0.33642 h182) and (5.54830,-0.33636 h155)
  bld('w1475421917', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#ddd0b4', trim: '#d2c4a6', front: { facing: 341 },
    win: 'dark', frame: '#4a4440', winW: 1.2, winH: 1.4, module: 3.4, parapet: 0.5,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.6, rail: 'lattice', colour: '#e3d8c0', slab: '#d2c4a6' },
    extra: { ground: { arcade: [{ sides: { facing: 341 }, floors: 2, module: 3.4, depth: 1.6, colW: 0.35, colour: '#d6c9ad' }] } } }),
  // A big two-storey house of bare sand-coloured plaster behind a car lot: a two-storey portico of round columns (its
  // pediment with a fanlight is not drawn), dark windows, a pale blue-grey hipped sheet roof.
  // ref: SV Oct 2024 (5.54830,-0.33636 h155) and (5.54819,-0.33662 h126)
  bld('w1436007085', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#cdb894', front: { facing: 339 },
    win: 'dark', frame: '#3a3631', winW: 1.3, winH: 1.5, module: 3.4, roof: 'hip', roofColour: '#a8b4b8', pitch: 0.3, eaves: 0.6,
    extra: { ground: { arcade: [{ sides: { runs: [11] }, floors: 2, module: 3.2, depth: 1.5, colW: 0.5, colour: '#d3bf9c' }] } } }),

  // --- north side, Petrosol and Amalena Plaza ---

  // A grey shipping container used as a kiosk at the roadside.
  // ref: SV Oct 2024 (5.54876,-0.33556 h352)
  shed('ob@-12802.8,-6757.5', '', 2.6, '#8f9597', '#7c8184', { roof: 'flat', wallMat: 'metal' }),
  // The Petrosol station's canopy: a white underside on two white columns, the deep fascia in the brand's navy (logo
  // and coloured badge left out).
  // ref: SV Oct 2024 (5.54899,-0.33500 h331) and (5.54887,-0.33528 h14)
  { id: 'w1475421905', name: 'Petrosorry', floors: 1, groundH: 5.6,
    skin: [{ skin: { kind: 'open', module: 7.0, colW: 0.6, colour: '#efeeea', fascia: 1.1, fasciaColour: '#1f3b7d' } }],
    roof: { parapet: 0, deck: '#e8e8e5' } },
  // Amalena Plaza (the name is on its roof frame): four storeys, the front a glass curtain wall in a grey frame banded
  // with yellow slab edges (green on its east wing), a glazed shop floor, white rendered sides with windows, and an
  // open frame of white columns and a roof slab on top. The billboards and the mural panel are left out.
  // ref: SV Oct 2024 (5.54907,-0.33482 h334), (5.54895,-0.33510 h3) and (5.54926,-0.33435 h321)
  {
    id: 'w1436506503', name: 'Amalena Plaza', floors: 5, groundH: 4.4, floorH: 3.5,
    skin: [
      { sides: { facing: 158 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.0, mullion: '#8d9296', glass: glass('dark', { lit: 'always' }) } },
      { sides: { facing: 158 }, floors: [1, 3], skin: { kind: 'curtain', module: 1.5, mullion: '#8d9296', mullionW: 0.1, glass: { tint: '#53707e', refl: 0.5 }, spandrel: { h: 0.7, colour: '#dcae3c' } } },
      { skin: pw('#efefec', 3.4, [1.3, 1.5], { frame: '#3a3d40' }) },
    ],
    tiers: [
      { floors: [0, 3] },
      { floors: [4, 4], inset: 0.6, skin: [{ skin: { kind: 'frame', frame: '#ededea', finish: 'render', module: 4.5, colW: 0.45, colD: 0.05, slabH: 0.35, slabD: 0.1, recess: 3.0,
        infill: { kind: 'solid', wall: '#d9d9d5', finish: 'render' } } }] },
    ],
    roof: { parapet: 0.3, coping: '#ededea' },
  },
  // Two storeys of cream render under a red hipped sheet roof with a gable over the middle: blue-glass windows in tan
  // surrounds, a recessed balcony with blue-grey railings at the middle (not drawn), lock-ups with maroon shutters.
  // ref: SV Oct 2024 (5.54926,-0.33435 h321) and (5.54914,-0.33463 h359)
  bld('w1436506507', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#e8dcc3', trim: '#c49e72', surrounds: true, front: { facing: 163 },
    win: 'blue', frame: '#3a4a5a', winW: 1.5, winH: 1.3, module: 3.6,
    shops: true, shopModule: 3.8, shutters: ['#8a2e2a', '#7a2a27'], shopsClosed: 0.85, shopsGlazed: 0,
    roof: 'hip', roofColour: '#c2564b', pitch: 0.3, eaves: 0.7 }),
  // Two storeys of bare grey-beige plaster under an unpainted pale sheet hipped roof: blue-glass windows in plain
  // openings, teal and brown doors on the ground floor behind three blue awnings.
  // ref: SV Oct 2024 (5.54930,-0.33426 h337) and (5.54922,-0.33444 h13)
  bld('w1436506506', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#c9c1ae', front: { facing: 162 },
    win: 'blue', frame: '#5a5f63', winW: 1.3, winH: 1.3, module: 3.6,
    shops: true, shopModule: 3.8, shutters: ['#3f8e8a', '#5a3f30'], shopsClosed: 0.7, shopsGlazed: 0.1, awnings: ['#2f5fb0'], awningD: 1.8,
    roof: 'hip', roofColour: '#d6d0bd', pitch: 0.28, eaves: 0.6 }),

  // --- south side ---

  // Three storeys of pale yellow render with peach columns and slab edges under a red hipped sheet roof: white-framed
  // windows, a bay that steps forward at the middle with two-bay balconies on both upper floors behind dark railings,
  // shops along the ground floor.
  // ref: SV Oct 2024 (5.54915,-0.33432 h154) and (5.54925,-0.33406 h192)
  withRules(bld('w1475226185', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#efd995', trim: '#e7b47c', front: { facing: 339 },
    win: 'dark', frame: '#f2f2ee', winW: 1.3, winH: 1.3, module: 3.4,
    shops: true, shopModule: 4.0, shutters: ['#4a4c4f', '#6b6e70'], shopsClosed: 0.3, shopsGlazed: 0.15,
    roof: 'hip', roofColour: '#c2504a', pitch: 0.3, eaves: 0.6,
    extra: { balconies: [{ sides: { runs: [9] }, floors: [1, 2], every: 1, w: 1, depth: 0.12, slab: '#e7b47c', rail: 'bars', railColour: '#2f3133' }] } }),
  [{ sides: { runs: [9] }, floors: [1, 2], skin: gallery('#e7b47c', pw('#efd995', 3.4, [1.2, 2.1], { sill: 0.2, frame: '#f2f2ee' }), 3.4, 1.2) }]),

  // --- north side ---

  // Three storeys of cream render under a pale green hipped sheet roof: green-tinted glass in white frames, a recessed
  // balcony with dark railings across the west end of the top floor, shops between square piers below with glazed
  // fronts, brown grille gates and a grey shutter.
  // ref: SV Oct 2024 (5.54949,-0.33378 h323) and (5.54942,-0.33397 h360)
  bld('w765938401', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#efe0cf', front: { facing: 163 },
    win: 'green', frame: '#f2f2ee', winW: 1.4, winH: 1.3, module: 3.4,
    shops: true, shopModule: 4.0, shutters: ['#6e4a32', '#8e9294'], shopsClosed: 0.35, shopsGlazed: 0.3,
    balcony: { floors: [2, 2], every: 8, w: 3, depth: 0.6, rail: 'bars', colour: '#2f3133', slab: '#efe0cf' },
    roof: 'hip', roofColour: '#93c79a', pitch: 0.22, eaves: 0.7 }),

  // --- south side ---

  // Three storeys painted charcoal grey: lock-ups with grey shutters on the ground floor, a gallery of shops behind
  // grey steel railings on the first, white-framed windows in twos and threes on the top floor, a flat roof.
  // ref: SV Oct 2024 (5.54933,-0.33386 h139) and (5.54944,-0.33362 h178)
  {
    id: 'w1475226188', floors: 3, groundH: 3.6, floorH: 3.2,
    skin: [
      { sides: { facing: 338 }, floors: [0, 0], skin: shopsOf(CHAR, ['#8e9294', '#a3a6a8'], 0.8, 0.05, 3.6) },
      { sides: { facing: 338 }, floors: [1, 1], skin: gallery(CHAR, pw(CHAR, 3.6, [1.8, 2.2], { sill: 0.2, frame: '#2f3133', glass: glass('dark', { lit: 'busy' }) }), 3.6, 1.5) },
      { sides: { facing: 338 }, skin: pw(CHAR, 2.6, [1.1, 1.3], { frame: '#f0f0ee' }) },
      { skin: pw(CHAR, 4.5, [0.9, 1.1], { frame: '#f0f0ee' }) },
    ],
    balconies: [{ sides: { facing: 338 }, floors: [1, 1], every: 1, w: 1, depth: 0.12, slab: CHAR, rail: 'bars', railColour: '#b7babd' }],
    roof: { parapet: 0.6, coping: '#45494f' },
  },
  // Two storeys of weathered cream render with a deep salmon fascia round the flat roof: groups of tall round-headed
  // windows, a first-floor balcony with a pierced concrete balustrade, shops below with blue-painted bases.
  // ref: SV Oct 2024 (5.54961,-0.33320 h174) and (5.54975,-0.33287 h203)
  bld('w1475226192', '', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#e2d3b8', front: { facing: 333 },
    win: 'dark', frame: '#4a4440', winW: 1.0, winH: 1.7, module: 2.4,
    shops: true, shopModule: 3.6, shutters: ['#3a5fa0', '#8e9294'], shopsClosed: 0.6, shopsGlazed: 0.05,
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.0, rail: 'solid', colour: '#e6d8bf', slab: '#e2d3b8' },
    extra: { tiers: [{ floors: [0, 1], cap: { d: 0.5, h: 0.9, colour: '#c8775c' } }], roof: { parapet: 0.2, coping: '#c8775c' } } }),

  // --- north side ---

  // An unfinished concrete frame of four storeys and a roof slab, its narrow end to the road, a red steel stair
  // tower on its east side (not drawn).
  // ref: SV Oct 2024 (5.54992,-0.33280 h332) and (5.54973,-0.33322 h14)
  frame('w1436052706', 4, { floorH: 3.3 }),

  // --- south side ---

  // Two storeys of weathered cream render behind a red sheet hoarding, the same build as its western neighbour but
  // with a grey fascia round the flat roof: round-headed windows upstairs, open bays below, a stone-clad pillar at the
  // front.
  // ref: SV Oct 2024 (5.54975,-0.33287 h174) and (5.54985,-0.33262 h200)
  bld('w1475226194', '', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#d8ccb2', front: { facing: 339 },
    win: 'dark', frame: '#4a4440', winW: 1.0, winH: 1.7, module: 2.4,
    shops: true, shopModule: 3.6, shutters: ['#6b6e70'], shopsClosed: 0.4, shopsGlazed: 0,
    extra: { tiers: [{ floors: [0, 1], cap: { d: 0.5, h: 0.8, colour: '#a39c90' } }], roof: { parapet: 0.2, coping: '#a39c90' },
      blades: [{ side: { facing: 339 }, at: 0.75, floors: [0, 1], w: 1.4, d: 0.8, colour: '#8f877b' }] } }),
  // Two storeys of salmon-pink render: an arched gallery across the first floor behind a cream balustrade, shops with
  // grey shutters below, a flat roof.
  // ref: SV Oct 2024 (5.55007,-0.33207 h170), (5.55018,-0.33179 h201) and (5.55013,-0.33192 h170)
  {
    id: 'w765938398', floors: 2, groundH: 3.6, floorH: 3.3,
    skin: [
      { sides: { facing: 339 }, floors: [0, 0], skin: shopsOf('#e3b49c', ['#8e9294', '#6b6e70'], 0.7, 0.05, 3.6) },
      { sides: { facing: 339 }, skin: gallery('#e3b49c', pw('#e8c2ae', 3.4, [1.3, 1.6], { frame: '#4a4440' }), 3.4, 1.5) },
      { skin: pw('#e3b49c', 4.5, [1.0, 1.2]) },
    ],
    balconies: [{ sides: { facing: 339 }, floors: [1, 1], every: 1, w: 1, depth: 0.12, slab: '#e3b49c', rail: 'solid', railColour: '#eadcc4' }],
    roof: { parapet: 0.7, coping: '#e6d8c2' },
  },
  // Two storeys of cream render trimmed in royal blue (a blue fascia round the flat roof, blue end panels): an arched
  // loggia across the first floor behind a cream balustrade, glazed shopfronts in blue frames below.
  // ref: SV Oct 2024 (5.55013,-0.33192 h170) and (5.55021,-0.33171 h202)
  {
    id: 'w765938399', floors: 2, groundH: 3.6, floorH: 3.3,
    skin: [
      { sides: { facing: 339 }, floors: [0, 0], skin: shopsOf('#ece6d6', ['#2f4a9a'], 0.15, 0.7, 4.0) },
      { sides: { facing: 339 }, skin: gallery('#ece6d6', pw('#ece6d6', 3.4, [1.3, 1.6], { frame: '#2f3133' }), 3.4, 1.5) },
      { skin: pw('#ece6d6', 4.5, [1.0, 1.2], { frame: '#2f4a9a' }) },
    ],
    balconies: [{ sides: { facing: 339 }, floors: [1, 1], every: 1, w: 1, depth: 0.12, slab: '#ece6d6', rail: 'solid', railColour: '#f0ebdd' }],
    tiers: [{ floors: [0, 1], cap: { d: 0.3, h: 0.9, colour: '#2f4a9a' } }],
    roof: { parapet: 0.2, coping: '#2f4a9a' },
  },
];
