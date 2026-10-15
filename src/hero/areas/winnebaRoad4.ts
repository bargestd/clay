// Winneba Road (N1) from Mallam west towards Gbawe, batch 4 (the route streets): the Jayee University College stretch,
// Masjid Al-Noor, the McCarthy Hill shop blocks (Benjy's Lodge, Good Shepherd Plaza), Faith Chapel, the Ecobank branch
// and the fuel stations at Mallam Junction. Street View look-only, Feb 2016 to Oct 2024 (the west end has only 2016
// imagery, so its buildings are drawn as they stood then). Written from the batch file. Brands, logos, billboards,
// banners and signboards are left out; the walls under them are drawn.
//
// Left out (the procedural shell stays), not seen in their own pictures or their neighbours': w1449539298 (behind the
// west end of Masjid Al-Noor's shop block in both views) and ob@-7545.2,-4870.8 (directly behind Good Shepherd Plaza).
import { bld, kernel, shed, skip, glass } from '../kit';
import type { FrameSkin, HeroSpec, Hex, Part, PunchedSkin, SkinRule } from '../types';

/** A punched wall for skin rules of my own (a storey or a bay in another finish than the rest). */
const punched = (wall: Hex, o: Partial<PunchedSkin> = {}): PunchedSkin => ({
  kind: 'punched', wall, finish: 'render', module: 3.0, win: [1.2, 1.4], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('dark'), ...o,
});

/** bld() with extra skin rules ahead of its own (the first rule that matches wins). */
const over = (s: HeroSpec, ...rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });

/** bld() with the sides away from the street in their own colour (a painted front on a block left in grey render). */
const backWall = (s: HeroSpec, wall: Hex): HeroSpec => {
  const last = s.skin[s.skin.length - 1];
  return last.skin.kind === 'punched' ? { ...s, skin: [...s.skin.slice(0, -1), { ...last, skin: { ...last.skin, wall } }] } : s;
};

/** Open floors of a block still under construction: columns and slab edges, the inside in shadow. */
const OPEN_FLOOR: FrameSkin = { kind: 'frame', frame: '#b3aea4', finish: 'concrete', module: 4.5, colW: 0.4, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 3.5,
  infill: { kind: 'solid', wall: '#6b6760', finish: 'concrete' } };

/** Masjid Al-Noor's two minarets at the east end: pink square shafts with a white coping, slender white tops. */
const MINARETS: Part[] = [0.15, 0.85].flatMap((at): Part[] => [
  { anchor: { side: { facing: 68, spread: 40 }, at, w: 2.0, d: 2.0, out: 0.3 }, floors: [0, 3], floorH: 3.6, base: 0,
    skin: [{ skin: { kind: 'solid', wall: '#d9b3a0', finish: 'render' } }], roof: { parapet: 0.9, coping: '#f2eee6' } },
  { anchor: { side: { facing: 68, spread: 40 }, at, w: 1.1, d: 1.1, out: -0.15 }, floors: [4, 4], floorH: 3.6, base: 0,
    skin: [{ skin: { kind: 'solid', wall: '#f2eee6', finish: 'render' } }], roof: { hip: { pitch: 2.0, overhang: 0, colour: '#f2eee6', finish: 'metal' } } },
]);

/** A fuel-station canopy on posts (the brand's colours on the fascia, the logo left out). */
const canopy = (id: string, name: string, colour: Hex, fasciaColour: Hex, stripe?: Hex): HeroSpec => ({
  id, name, floors: 1, groundH: 5.6,
  skin: [{ skin: { kind: 'open', module: 7.5, colW: 0.5, colour, fascia: 1.0, fasciaColour, ...(stripe ? { stripe } : {}) } }],
  roof: { parapet: 0, deck: fasciaColour },
});

export const specs: HeroSpec[] = [
  // --- the west end, by Jayee University College (2016 imagery only) ---

  // Three storeys going up in 2016: the ground and first floors still open between their columns, a white steel
  // balustrade along the first-floor slab, the top floor clad in royal-blue panels with a wide band of white-framed
  // windows in the middle and a smaller one each side; bare grey concrete at the ends, flat roof.
  // ref: SV May 2016 (5.55819,-0.29728 h329; 5.55810,-0.29755 h1)
  {
    id: 'ob@-8590.5,-5682.5', floors: 3, groundH: 3.8, floorH: 3.4,
    skin: [
      { sides: { facing: 165 }, floors: [2, 2], skin: punched('#2453b8', { finish: 'acp', module: 3.0, win: [2.2, 1.5], sill: 0.8, frame: '#eef0f0', glass: glass('clear') }) },
      { floors: [0, 1], skin: OPEN_FLOOR },
      { skin: punched('#c3beb3', { finish: 'concrete', module: 5.0, win: [1.0, 1.0] }) },
    ],
    balconies: [{ sides: { facing: 165 }, floors: [1, 1], every: 1, w: 1, depth: 1.2, slab: '#bdb8ad', rail: 'bars', railColour: '#e9e9e6' }],
    roof: { parapet: 0.5, coping: '#c3beb3' },
  },
  // A big six-storey block of bare weathered concrete (unfinished in 2016, scaffolding at the east end): rows of wide
  // steel-framed windows between the columns, the slab edges standing out at each floor, barred windows on the ground
  // floor, an open stair tower at the west end. The top floor overhangs a little (not drawn).
  // ref: SV Mar 2016 (5.55871,-0.29591 h325); the far view (Feb 2016) is all trees.
  bld('r20186287', '', { floors: 6, groundH: 3.6, floorH: 3.3, wall: '#9b9182', finish: 'concrete', trim: '#8c8273', ledges: true, front: { facing: 164 },
    win: 'clear', winW: 2.6, winH: 1.6, module: 3.3, frame: '#3b3c3a', parapet: 0.4 }),
  // A long two-storey shop block: shops below (glazed doors, a pharmacy, a salon), the upper floor in cream render with
  // barred windows and a gallery with white balusters at its west end, an outside stair with white rails at the east
  // end, a flat roof behind a raw concrete upstand. Its east part is painted pale blue-grey (not drawn apart).
  // ref: SV Oct 2024 (5.55882,-0.29529 h188; 5.55892,-0.29500 h217)
  bld('w765938378', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#ece7da', trim: '#8f8170', front: { facing: 337 },
    win: 'clear', winW: 1.2, winH: 1.3, module: 3.0, bars: '#e9e9e6', shops: true, shopModule: 3.6, shopsClosed: 0.2, shopsGlazed: 0.4,
    balcony: { floors: [1, 1], every: 2, w: 1, depth: 1.2, rail: 'bars', colour: '#f2f2ef', slab: '#e6e1d3' }, parapet: 0.7 }),
  // A small timber kiosk with a blue frame under a rusty sheet roof, behind a pile of blocks by the university gate.
  // ref: SV Mar 2016 (5.55900,-0.29506 h344)
  kernel('w1449539202', '', 1, '#c4b49c', '#8a6a4e', { roof: 'gable', pitch: 0.15, groundH: 2.6, eaves: 0.3 }),
  // Three storeys: the street front painted dark slate grey, the ends left in grey-beige render; green-glass windows in
  // pale frames, a stair window of white pierced blocks, flat roof with a low parapet. Stalls in front.
  // ref: SV Oct 2024 (5.55892,-0.29500 h167; 5.55900,-0.29477 h202)
  backWall(bld('w1441893355', '', { floors: 3, groundH: 3.4, floorH: 3.2, wall: '#5e646c', front: { facing: 337 },
    win: 'green', winW: 1.2, winH: 1.3, module: 3.6, frame: '#d9dbd8', parapet: 0.5 }), '#a49f95'),
  // A block-making yard (2016): a long single-storey shed of bare blockwork under a low grey sheet roof, an open lean-to
  // on posts along its front.
  // ref: SV Feb 2016 (5.55952,-0.29381 h311); May 2016 (5.55941,-0.29407 h359)
  shed('w672676191', '', 4.2, '#b8ad9a', '#7c8183', { roof: 'gable', wallMat: 'block', pitch: 0.12 }),
  // Masjid Al-Noor (its name on the front): two storeys of pink-beige render, brown steel shop doors below, an upper
  // gallery with white columns and brown horizontal rails under the red sheet roof (hipped, two gables over the front),
  // dark windows in white frames; two pink minarets with white tops at the east end.
  // ref: SV Oct 2024 (5.55964,-0.29322 h129; 5.55977,-0.29291 h197)
  bld('w1449539297', 'Masjid Al-Noor', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#d8b8a2', trim: '#efe9df', front: { facing: 338 },
    win: 'dark', winW: 1.4, winH: 1.5, module: 3.4, frame: '#f2efe8', shops: true, shopModule: 3.4, shopsClosed: 0.75, shopsGlazed: 0,
    shutters: ['#b4683f', '#a95f3a'], balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.5, rail: 'bars', colour: '#8a5a3c', slab: '#d8b8a2' },
    roof: 'hip', roofColour: '#b65a4f', pitch: 0.3, eaves: 1.7, extra: { parts: MINARETS } }),

  // --- McCarthy Hill (2016 imagery on the east side) ---

  // Three storeys of mint-green render: shops below, galleries on the two floors above behind white lattice screens and
  // balusters, a glazed showroom on the first floor at the north end, a gabled porch in the middle, a low green sheet
  // roof with small gables. ref: SV May 2016 (5.56240,-0.29028 h270; 5.56214,-0.29041 h322)
  bld('w546948730', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#bfd9c8', trim: '#eef0ec', front: { facing: 119 },
    win: 'clear', winW: 1.4, winH: 1.4, module: 3.2, frame: '#e8ece8', shops: true, shopModule: 3.6, shutters: ['#8f9496', '#c7cac8'],
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.0, rail: 'lattice', colour: '#f2f3f0', slab: '#e8ece6' },
    roof: 'hip', roofColour: '#7fa596', pitch: 0.2, eaves: 1.2 }),
  // Three storeys: the first floor painted magenta-pink with wide glazed windows and black railed balconies, the top
  // floor in grey render with barred windows and black railings, a green sheet hipped roof with deep eaves; a pink
  // stair tower at the south end. ref: SV Mar 2016 (5.56260,-0.29015 h280); May 2016 (5.56240,-0.29028 h323)
  over(bld('ob@-7809.2,-5233.7', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#bdb8ae', trim: '#c9c4ba', front: { facing: 117 },
    win: 'clear', winW: 1.2, winH: 1.3, module: 3.0, frame: '#e9e9e6', bars: '#e9e9e6',
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.0, rail: 'bars', colour: '#2b2b2b', slab: '#c9c4ba' },
    roof: 'hip', roofColour: '#5e8f79', pitch: 0.25, eaves: 1.2, extra: { party: false } }),
  { sides: { facing: 117 }, floors: [1, 1], skin: punched('#c46aa6', { module: 3.0, win: [2.2, 1.7], sill: 0.6, frame: '#e9e9e6', glass: glass('clear') }) }),
  // In front of it, a row of chop-bar kiosks: white block half walls and glass counters under a long green sheet roof.
  // ref: SV May 2016 (5.56249,-0.29024 h317; 5.56223,-0.29037 h352)
  kernel('ob@-7801.2,-5237.9', '', 1, '#dcdad3', '#6e9a88', { roof: 'gable', pitch: 0.12, groundH: 2.9, eaves: 0.6 }),
  // A bungalow (ochre since 2016, white then) under a brown tiled hipped roof, a verandah with columns and a white
  // balustrade at its north end. ref: SV Mar 2016 (5.56166,-0.29057 h123); Oct 2024 (5.56190,-0.29042 h163)
  kernel('ob@-7787.8,-5367.0', '', 1, '#d8a35f', '#8b5d4a', { roof: 'hip', roofMat: 'tile', pitch: 0.4, groundH: 3.6, eaves: 0.7 }),
  // A three-storey house of ochre render with white window surrounds and white balustrades round the flat roof; the
  // middle bay stands forward in grey-brown slate, with white columns and balustraded balconies on the two upper
  // floors and a stone parapet above the roof; a small hipped penthouse of brown tile on the roof.
  // ref: SV Oct 2024 (5.56179,-0.29049 h125; 5.56201,-0.29036 h160)
  bld('ob@-7775.8,-5357.2', '', { floors: 3, groundH: 3.6, floorH: 3.3, wall: '#d49c5e', trim: '#efe7d7', surrounds: true, front: { facing: 309 },
    win: 'dark', winW: 1.4, winH: 1.3, module: 3.8, frame: '#3e3a36', parapet: 1.0,
    extra: { parts: [
      { anchor: { side: { facing: 309 }, at: 0.5, w: 6.5, d: 1.0, out: 1.6 }, floors: [0, 2],
        skin: [{ skin: punched('#8f8270', { finish: 'stone', module: 3.0, win: [1.6, 2.0], sill: 0.5, frame: '#efe7d7' }) }],
        roof: { parapet: 1.6, coping: '#efe7d7' },
        balconies: [{ sides: { facing: 309 }, floors: [1, 2], every: 1, w: 1, depth: 1.2, slab: '#efe7d7', rail: 'bars', railColour: '#f2eee6' }] },
      { rect: [3, 0, 6, 5], floors: [3, 3], skin: [{ skin: punched('#d49c5e', { module: 3.0 }) }], roof: { hip: { pitch: 0.4, colour: '#8b5a46', finish: 'tile' } } },
    ] } }),
  // Two storeys finished in 2016 in grey render over a white ground floor, a recessed upper verandah between columns,
  // an arched porch at the south end, a green sheet hipped roof. ref: SV Mar 2016 (5.56288,-0.29002 h340); the near
  // view is blocked by a lorry.
  kernel('ob@-7775.6,-5164.6', '', 2, '#d1cec5', '#5d8b6f', { roof: 'hip', pitch: 0.25, groundH: 3.4, floorH: 3.2, eaves: 0.8 }),
  // The north end of Benjy's Lodge standing forward: beige render, blue-framed windows, under the brown sheet hip.
  // ref: SV Oct 2024 (5.56240,-0.29015 h133; 5.56263,-0.29004 h177)
  kernel('ob@-7755.1,-5282.2', '', 2, '#d3b693', '#7e5a4b', { roof: 'hip', pitch: 0.35, groundH: 4.6, floorH: 3.4, eaves: 0.6 }),
  // Benjy's Lodge (its name on the front): glazed shops on a raised plinth with steps along the front, a deep grey
  // panelled band over them, the first floor clad in brick-patterned tiles with white-barred windows, beige render with
  // blue-framed windows round the ends (three storeys at the north end, where the ground falls), a brown sheet hipped
  // roof with small gables. ref: SV Oct 2024 (5.56240,-0.29015 h153; 5.56274,-0.28999 h180)
  over(bld('ob@-7753.7,-5295.2', "Benjy's Lodge", { floors: 2, groundH: 4.2, floorH: 3.4, wall: '#d3b693', trim: '#e9e3d6', front: { facing: 297 },
    win: 'blue', winW: 1.2, winH: 1.3, module: 3.4, frame: '#2f62b0', shops: true, shopModule: 4.0, shopsClosed: 0.1, shopsGlazed: 0.7,
    extra: { plinth: 1.4, plinthWall: { colour: '#8f4b45' }, roof: { hip: { pitch: 0.35, overhang: 0.7, colour: '#7e5a4b', finish: 'metal' } }, ground: { canopies: [{ sides: { facing: 297 }, depth: 1.6, h: 3.4, t: 1.3, colour: '#5c6362' }] } } }),
  { sides: { facing: 297 }, floors: [1, 1], skin: punched('#a87a6b', { finish: 'brick', module: 3.6, win: [1.6, 1.3], frame: '#f0efea', bars: '#f0efea', glass: glass('clear') }) }),
  // A new two-storey shop and office block in pale grey render: glazed shopfronts behind round columns on a raised
  // plinth (the wall behind painted orange), wide grey-framed windows above, a black-railed balcony at the south end,
  // a deep flat parapet; a basement garage under the north end. ref: SV Oct 2024 (5.56274,-0.28999 h96; 5.56297,-0.28988 h152)
  bld('ob@-7725.2,-5235.6', '', { floors: 2, groundH: 4.0, floorH: 3.6, wall: '#d5d3cd', trim: '#e3e1db', front: { facing: 299 },
    win: 'clear', winW: 2.8, winH: 2.0, sill: 0.5, module: 3.4, frame: '#55595c', shops: true, shopModule: 3.4, shopsClosed: 0.15, shopsGlazed: 0.8,
    base: '#e2a13e', balcony: { floors: [1, 1], every: 4, w: 1, depth: 1.0, rail: 'bars', colour: '#2b2c2d' }, parapet: 1.2,
    extra: { plinth: 1.0, ground: { colonnade: { inset: 1.6, module: 3.4, colW: 0.4, colour: '#dcdad4' } } } }),
  // Two storeys of white render with small dark windows under a blue sheet hipped roof, a lower wing at the back,
  // behind the plant nursery. ref: SV May 2016 (5.56435,-0.28939 h306; 5.56410,-0.28950 h335)
  kernel('w546951651', '', 2, '#e9e8e3', '#2f64b2', { roof: 'hip', pitch: 0.3, groundH: 3.4, floorH: 3.2, eaves: 0.6 }),
  // A bungalow of dirty white render with a pink base under a lime-green sheet hipped roof with a gable to the road,
  // green-framed windows, a wide arched opening in the front. ref: SV Oct 2024 (5.56440,-0.28924 h98; 5.56468,-0.28912 h154)
  kernel('ob@-7639.1,-5045.0', '', 1, '#e4dfd4', '#a9b74a', { roof: 'hip', pitch: 0.45, groundH: 3.6, eaves: 0.6 }),
  // The Union Oil station's canopy: a white fascia on white posts over two pump islands (the shop behind is not in
  // this batch). ref: SV Aug 2024 (5.56688,-0.28822 h298); Sept 2024 (5.56713,-0.28814 h259)
  canopy('ob@-7595.1,-4747.5', 'Union Oil', '#e6e6e2', '#eeeeeb'),
  // Three storeys of beige render on ground falling away from the road, small dark windows in white frames, a grey-blue
  // sheet hipped roof with a gable; behind a billboard. ref: SV Oct 2024 (5.56585,-0.28859 h162); the near view
  // (5.56561,-0.28872 h123) is blocked by a lorry, only the roof shows.
  bld('ob@-7581.9,-4928.2', '', { floors: 3, groundH: 3.2, floorH: 3.0, wall: '#d4c9b1', front: { facing: 299 },
    win: 'dark', winW: 1.0, winH: 1.2, module: 3.4, frame: '#e8e6e0', roof: 'hip', roofColour: '#5d7184', pitch: 0.3, eaves: 0.6 }),

  // --- approaching Mallam ---

  // A lime-green house behind a gate and a block wall, under a grey sheet roof; most of it hidden by a big tree and the
  // kiosks along the road. ref: SV Sept 2024 (5.56729,-0.28805 h308)
  kernel('w666131929', '', 1, '#a9cf6c', '#8d8f8c', { roof: 'hip', pitch: 0.25, groundH: 3.2, eaves: 0.5 }),
  // Good Shepherd Plaza (its name on the front): three storeys of salmon-pink render, bright red columns from the
  // ground to the eaves, galleries with white balusters and grilles behind them, shops below, a beige sheet hipped roof
  // with small gables. ref: SV Oct 2024 (5.56585,-0.28859 h76); Sept 2024 (5.56621,-0.28838 h149)
  bld('w546948724', 'Good Shepherd Plaza', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#e6a48d', trim: '#c8432f', front: { facing: 303 },
    win: 'clear', winW: 1.4, winH: 1.3, module: 4.4, frame: '#f0ede6', bars: '#f0ede6', shops: true, shopModule: 4.4, shutters: ['#8d9092', '#b7b9b8'],
    balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.4, rail: 'bars', colour: '#f2f1ec', slab: '#e6a48d' },
    roof: 'hip', roofColour: '#ccb98d', pitch: 0.25, eaves: 1.6,
    extra: { ground: { arcade: [{ sides: { facing: 303 }, floors: 3, module: 4.4, depth: 1.4, colW: 0.45, colour: '#c8432f' }] } } }),
  // Assemblies of God, Faith Chapel: two storeys of cream render with tall blue glass windows under a maroon sheet
  // hipped roof; a round bay in the middle of the front, columns round its glazed ground floor and a band of blue
  // windows above, its parapet carrying the church's sign (left out). ref: SV Sept 2024 (5.56771,-0.28782 h302; 5.56793,-0.28766 h266)
  bld('w666131928', 'Assemblies of God, Ghana - Faith Chapel', { floors: 2, groundH: 4.2, floorH: 3.6, wall: '#ece1c5', trim: '#f4eedd', front: { facing: 155 },
    win: 'blue', winW: 1.3, winH: 1.8, module: 2.2, frame: '#f2f0ea', roof: 'hip', roofColour: '#8e3a32', pitch: 0.3, eaves: 0.6,
    extra: { parts: [{ anchor: { side: { facing: 155 }, at: 0.5, w: 10, d: 2, out: 3.5 }, round: 2.6, floors: [0, 1],
      skin: [
        { floors: [0, 0], skin: punched('#ece1c5', { module: 1.8, win: [1.2, 2.6], sill: 0.4, frame: '#f2f0ea', glass: glass('blue') }) },
        { skin: punched('#ece1c5', { module: 1.6, win: [1.2, 1.3], sill: 1.0, frame: '#f2f0ea', glass: glass('blue') }) },
      ],
      roof: { parapet: 1.4, coping: '#f4eedd' } }] } }),
  // Three storeys of jade-green render with tan-framed windows, a small barred balcony in the middle, shops set back
  // behind green columns, a green sheet hipped roof with a gable over the front.
  // ref: SV Sept 2024 (5.56621,-0.28838 h102; 5.56646,-0.28827 h145)
  bld('w666131946', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#35a77b', front: { facing: 303 },
    win: 'clear', winW: 1.6, winH: 1.3, module: 3.2, frame: '#b88b56', shops: true, shopModule: 3.4, shutters: ['#8d9092'],
    balcony: { floors: [1, 1], every: 3, w: 1, depth: 0.8, rail: 'bars', colour: '#3a3c3d' },
    roof: 'hip', roofColour: '#4f8d70', pitch: 0.3, eaves: 0.8,
    extra: { ground: { colonnade: { inset: 1.5, module: 3.4, colW: 0.45, colour: '#35a77b' } } } }),
  // A dark brown steel lock-up (a container shop, shut) under a pale blue sheet roof on the corner of a side road.
  // The forex bureau that OSM puts here is in the shop block next door. ref: SV Oct 2024 (5.56717,-0.28789 h136; 5.56742,-0.28775 h176)
  kernel('ob@-7508.2,-4755.3', '', 1, '#433d38', '#a7b8c6', { roof: 'gable', pitch: 0.08, groundH: 3.0, eaves: 0.4, wallMat: 'metal' }),
  // Behind the shop block on the road (the block with the forex bureau, whose footprint is not in this batch: it stays
  // procedural), a three-storey building of salmon-pink render with blue-framed windows under a brown sheet hipped
  // roof, seen past the block's north end from the corner. Its own views show only the shop block in front of it.
  // ref: SV Oct 2024 (5.56717,-0.28789 h136; 5.56742,-0.28775 h176)
  bld('ob@-7497.9,-4779.3', '', { floors: 3, groundH: 3.4, floorH: 3.2, wall: '#e6a68c', front: { facing: 303 },
    win: 'blue', winW: 1.3, winH: 1.4, module: 3.2, frame: '#eeeeea', roof: 'hip', roofColour: '#7d5a52', pitch: 0.3, eaves: 0.6 }),

  // --- Mallam Junction ---

  // A bank's branch: one tall storey clad in beige square tiles, tall windows of small panes in blue frames, an ATM
  // lobby under a blue canopy at the east corner, a low sheet roof behind the fascia (the bank's sign left out).
  // ref: SV Sept 2024 (5.56884,-0.28690 h302; 5.56865,-0.28708 h340)
  bld('w666131925', '', { floors: 1, groundH: 5.2, wall: '#d8cbae', finish: 'tile', front: { facing: 150 },
    win: 'clear', winW: 2.4, winH: 2.6, sill: 0.5, module: 3.2, frame: '#2f62a8', parapet: 1.0 }),
  // Next to it, a tall box in the same beige tiles under a grey-green sheet hipped roof: blank below, a row of
  // blue-framed windows high up between flat pilasters. ref: SV Sept 2024 (5.56884,-0.28690 h308; 5.56871,-0.28703 h348)
  over(bld('w666131926', '', { floors: 2, groundH: 4.6, floorH: 3.6, wall: '#d8cbae', finish: 'tile', trim: '#cbbd9f', pilasters: true, front: { facing: 151 },
    win: 'clear', winW: 2.6, winH: 0.9, sill: 2.2, module: 3.6, frame: '#2f62a8', roof: 'hip', roofColour: '#6e8e86', pitch: 0.3, eaves: 0.6 }),
  { floors: [0, 0], skin: { kind: 'solid', wall: '#d8cbae', finish: 'tile' } }),
  // Three storeys: off-white render over a yellow-ochre ground floor with a dark red base, shop doors below, a balcony
  // of white bellied balusters on brown brackets across the first floor, a railed balcony above, louvred windows with
  // round grilles, a flat roof with a sheet shade on posts over the stair head. ref: SV Oct 2024 (5.56819,-0.28721 h143; 5.56840,-0.28704 h182)
  bld('ob@-7429.0,-4642.0', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#e4dfd2', trim: '#efece5', base: '#d6ad5b', front: { facing: 302 },
    win: 'louvre', winW: 1.4, winH: 1.4, module: 2.6, frame: '#f0efe9', shops: true, shopModule: 3.4, shopsClosed: 0.5, shopsGlazed: 0.1,
    shutters: ['#6e3b2c', '#5a3326'], balcony: { floors: [1, 2], every: 1, w: 1, depth: 1.2, rail: 'bars', colour: '#f2f1ec', slab: '#e4dfd2' },
    parapet: 0.6, plant: 1 }),
  // An older two-storey wing in grey-beige render: a big arched opening and an arched window upstairs behind a white
  // balustrade, an outside stair with white rails, a green steel gate below. ref: SV Oct 2024 (5.56834,-0.28710 h132; 5.56854,-0.28692 h167)
  bld('ob@-7408.1,-4637.3', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#d9cdb5', trim: '#c9bda4', front: { facing: 297 },
    win: 'clear', winW: 1.2, winH: 1.4, module: 3.4, bars: '#f0efea',
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.2, rail: 'bars', colour: '#f0efea' }, parapet: 0.8 }),
  // Two storeys of grey-beige render: three big arched windows upstairs with white fan-shaped grilles, green steel shop
  // doors below under a green and white striped awning, flat roof. ref: SV Oct 2024 (5.56840,-0.28704 h137; 5.56861,-0.28686 h175)
  bld('ob@-7407.4,-4626.0', '', { floors: 2, groundH: 3.8, floorH: 3.6, wall: '#cfc3ab', trim: '#c2b69d', ledges: true, front: { facing: 297 },
    win: 'clear', winW: 3.4, winH: 2.2, sill: 0.6, module: 4.6, frame: '#efeee9', bars: '#f2f1ec',
    shops: true, shopModule: 4.6, shopsClosed: 0.9, shopsGlazed: 0, shutters: ['#2f7a55', '#2b704e'], awnings: ['#2f7a55', '#e9ece6'], awningD: 1.2, parapet: 1.0 }),
  // Two storeys of weathered brown-beige render: shops set back under the first floor, a balcony with white balusters
  // along the front, windows with decorative grilles, white columns at the north end, a flat roof with flagpoles.
  // ref: SV Oct 2024 (5.56854,-0.28692 h143; 5.56874,-0.28673 h176)
  bld('ob@-7392.3,-4615.1', '', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#bba78c', trim: '#c8b89e', front: { facing: 307 },
    win: 'clear', winW: 2.0, winH: 1.5, module: 4.2, frame: '#e9e7e1', bars: '#f0efea', shops: true, shopModule: 4.2, shutters: ['#5d5148'],
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.3, rail: 'bars', colour: '#f2f1ec', slab: '#c8b89e' }, parapet: 1.2,
    extra: { ground: { colonnade: { inset: 1.8, module: 4.2, colW: 0.45, colour: '#bba78c' } } } }),
  // A new block in pale grey render, two storeys at the south end under a mono-pitch roof with brown-red eaves: glazed
  // shops behind steel gates between blue-grey piers, wide white-framed windows above.
  // ref: SV Oct 2024 (5.56868,-0.28679 h143; 5.56854,-0.28692 h88)
  bld('ob@-7388.3,-4589.6', '', { floors: 2, groundH: 4.2, floorH: 3.6, wall: '#dcdddb', base: '#8396aa', front: { facing: 309 },
    win: 'clear', winW: 2.6, winH: 1.6, module: 3.2, frame: '#f2f2f0', shops: true, shopModule: 3.2, shopsClosed: 0, shopsGlazed: 0.6, shutters: ['#9ea3a6'],
    roof: 'skillion', roofColour: '#8a4c3c', pitch: 0.18, eaves: 0.5 }),
  // Its north end, a storey taller under a low gable: the same pale grey walls, glazed shops and wide windows, one
  // window high in the gable wall. ref: SV Oct 2024 (5.56874,-0.28673 h142; 5.56854,-0.28692 h86)
  bld('ob@-7382.1,-4581.9', '', { floors: 3, groundH: 4.2, floorH: 3.4, wall: '#dcdddb', base: '#8396aa', front: { facing: 309 },
    win: 'clear', winW: 2.6, winH: 1.6, module: 3.2, frame: '#f2f2f0', shops: true, shopModule: 3.2, shopsClosed: 0, shopsGlazed: 0.6, shutters: ['#9ea3a6'],
    roof: 'gable', roofColour: '#8a4c3c', pitch: 0.25, eaves: 0.5 }),
  // Behind them, a lower two-storey block in blue-grey render under the same brown-red sheet roof, seen past their
  // south end. ref: SV Oct 2024 (5.56854,-0.28692 h103)
  kernel('ob@-7375.6,-4594.8', '', 2, '#8fa0b3', '#8a4c3c', { roof: 'skillion', pitch: 0.1, groundH: 4.2, floorH: 3.4, eaves: 0.4 }),
  // The Total Mallam 1 station's canopy: a grey fascia with the brand's red line, on grey posts.
  // ref: SV Sept 2024 (5.56933,-0.28638 h316; 5.56920,-0.28653 h358)
  canopy('ob@-7375.4,-4469.4', 'Total Mallam 1', '#cfd2d3', '#d9dbdc', '#c8262c'),
  skip('ob@-7339.8,-4529.7', 'a roadside billboard on steel posts at the Mallam Junction lorry stop, not a building'),
  // A new two-storey market block of white render: a long row of dark louvred windows upstairs, shops below behind the
  // stalls and blue sheet canopies, a dark grey sheet hipped roof with a big gable over the middle of the front.
  // ref: SV Sept 2024 (5.56991,-0.28558 h337; 5.56978,-0.28578 h9)
  bld('ob@-7280.3,-4393.0', '', { floors: 2, groundH: 4.2, floorH: 3.6, wall: '#ecebe6', front: { facing: 151 },
    win: 'louvre', winW: 3.0, winH: 1.4, module: 3.6, frame: '#34373a', shops: true, shopModule: 3.6, shopsClosed: 0.5, awnings: ['#2f5e9f', '#2a5590'],
    roof: 'hip', roofColour: '#4e5559', pitch: 0.35, eaves: 0.9 }),
  // Its twin to the east, joined by a lower white stair block: the same white walls, louvred windows and grey hip.
  // ref: SV Sept 2024 (5.56997,-0.28548 h345; 5.56985,-0.28568 h22)
  bld('ob@-7260.8,-4394.6', '', { floors: 2, groundH: 4.2, floorH: 3.6, wall: '#ecebe6', front: { facing: 149 },
    win: 'louvre', winW: 3.0, winH: 1.4, module: 3.6, frame: '#34373a', shops: true, shopModule: 3.6, shopsClosed: 0.5, awnings: ['#2f5e9f', '#2a5590'],
    roof: 'hip', roofColour: '#4e5559', pitch: 0.35, eaves: 0.9 }),
  // The Goil station's canopy: the brand's orange fascia with rounded ends on orange posts.
  // ref: SV Oct 2024 (5.57002,-0.28517 h156; 5.57017,-0.28493 h192)
  canopy('w536875729', 'Goil', '#e0662f', '#e86a30'),
  // The Total Mallam 2 station's canopy: a grey fascia with the brand's red line over four pump islands.
  // ref: SV Oct 2024 (5.57012,-0.28501 h143; 5.57021,-0.28474 h182)
  canopy('w536875727', 'Total Mallam 2', '#cfd2d3', '#d9dbdc', '#c8262c'),
];
