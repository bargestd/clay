// Nsawam Road, the low frontage 1 (kiosks, sheds, one- and two-storey shops within 12 m of the road), from the Golf Hills
// turn north of Apenkwa past the Achimota interchange to the Achimota old station (the route streets). Street View
// look-only, Mar 2016 (one view), Aug, Sept and Oct 2024. Written from the batch file. Brands, banners, painted adverts
// and food posters are left out; the wall or panel under them is drawn.
// Not drawn from a spec (the procedural shell stays): w609024631, behind the stone-clad compound wall and its trees in
// both pictures; ob@-980.9,482.5, its only picture blocked by a parked lorry.
import { bld, glass, kernel, skip } from '../kit';
import type { Hex, HeroSpec } from '../types';

/** A roof on posts (a shelter, a gate canopy, an open market shed): posts at the module, a fascia, the deck. */
const onPosts = (id: string, h: number, o: { module: number; colW: number; posts: Hex; fascia: number; fasciaColour: Hex; deck: Hex }): HeroSpec => ({
  id, floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module: o.module, colW: o.colW, colour: o.posts, fascia: o.fascia, fasciaColour: o.fasciaColour } }],
  roof: { parapet: 0, deck: o.deck },
});

/** The four-storey block of bare grey blockwork at Achimota (Genesis Kloset on its first floor), drawn on its two outlines:
 *  a bare concrete frame, steel-railed balconies across the upper floors of the front, wide glazed openings behind them,
 *  a shuttered shop below. */
const greyBlock = (id: string, front: number, blank: number, lattice?: number): HeroSpec => bld(id, '', {
  floors: 4, groundH: 3.8, floorH: 3.2, wall: '#928b81', finish: 'concrete', trim: '#a39e95', front: { facing: front }, blank: { facing: blank },
  win: 'clear', winW: 2.4, winH: 2.1, sill: 0.4, module: 3.6, frame: '#a7aaac', shops: true, shopModule: 3.6, shopsClosed: 0.8, shopsGlazed: 0,
  shutters: ['#9da0a2', '#a88a68'], balcony: { floors: [1, 3], every: 1, w: 1, depth: 0.9, rail: 'bars', colour: '#c9ccce', slab: '#a39e95' }, parapet: 0.9,
  ...(lattice !== undefined ? { extra: { blades: [{ side: { facing: front }, at: lattice, floors: [1, 3] as [number, number], w: 1.1, d: 0.1, colour: '#ebebe7' as Hex }] } } : {}),
});

export const specs: HeroSpec[] = [
  // --- the west side north of the Golf Hills turn ---

  // Behind a grey blockwork compound wall with brown steel gates: nothing rises over the wall here but a low rusty sheet
  // roof at the east end, so one low storey (the outline's 6.9 m is too high). Low confidence.
  // ref: SV Oct 2024 (5.62306,-0.23247 h247), (5.62281,-0.23231 h299)
  kernel('w609024619', '', 1, '#d6cfc0', '#7f5b45', { roof: 'hip', pitch: 0.15, eaves: 0.4, groundH: 2.8 }),
  // A lean-to shelter by the kiosk: a green corrugated sheet roof on slanting timber poles, open all round.
  // ref: SV Oct 2024 (5.62297,-0.23223 h49), (5.62323,-0.23239 h124)
  onPosts('w615597504', 2.6, { module: 2.3, colW: 0.12, posts: '#6b5a48', fascia: 0.15, fasciaColour: '#4f7058', deck: '#4f7058' }),
  // A metal food kiosk (its name on the banners round it): white steel grilles over the serving counter, the lower
  // panels covered in food posters (drawn plain), a flat roof under canvas. ref: SV Oct 2024 (5.62297,-0.23223 h50)
  kernel('w628003594', 'Target Joint Food', 1, '#e2e2dc', '#5a6a5c', { roof: 'flat', groundH: 2.8, wallMat: 'metal' }),
  // One storey of cream render with a plain wall to the road, a rusty-brown lean-to sheet roof (an engineering works'
  // name painted on the compound wall beside it, left out). ref: SV Oct 2024 (5.62287,-0.23217 h53), (5.62306,-0.23229 h117)
  kernel('w609024719', '', 1, '#e5dbad', '#7d5a43', { roof: 'skillion', pitch: 0.1, eaves: 0.4, groundH: 3.2 }),
  // Three kiosk outlines along the cream compound wall south of it: in 2024 only the wall and its blue gate stand here.
  // ref: SV Oct 2024 (5.62278,-0.23211 h65, h51, h69), (5.62297,-0.23223 h125)
  skip('w615875868', 'stale kiosk footprint: only the cream compound wall stands here in 2024'),
  skip('w615875867', 'stale kiosk footprint: only the cream compound wall stands here in 2024'),
  // The canopy over the blue steel gate in that wall: a rusty corrugated lean-to on two steel posts with a blue fascia board.
  // ref: SV Oct 2024 (5.62278,-0.23211 h69), (5.62297,-0.23223 h130)
  onPosts('w628003582', 3.1, { module: 3.4, colW: 0.1, posts: '#3a4a7a', fascia: 0.35, fasciaColour: '#2f4f9a', deck: '#8c7a6a' }),
  skip('w628003586', 'stale kiosk footprint: only the cream compound wall stands here in 2024'),
  // Across the road behind a stone-clad compound wall: a shed of teal-green corrugated sheet under a low rusty roof.
  // ref: SV Oct 2024 (5.62269,-0.23224 h225), (5.62245,-0.23208 h301)
  kernel('w615883143', '', 1, '#3f8a6f', '#7b5a45', { roof: 'skillion', pitch: 0.1, eaves: 0.3, groundH: 3.0, wallMat: 'metal' }),
  // Behind the cream compound wall: only a tan hipped sheet roof shows over it, one storey. Low confidence.
  // ref: SV Oct 2024 (5.62269,-0.23204 h66), (5.62287,-0.23217 h124)
  kernel('w615699070', '', 1, '#e4d8b9', '#b49c7a', { roof: 'hip', pitch: 0.3, eaves: 0.5, groundH: 3.0 }),

  // --- the Golf Hills turn, in front of Juliana House and the arcaded Phersons block ---

  // A kiosk of brown-painted planks and sheet with a low grey sheet roof, beside a big signboard.
  // ref: SV Oct 2024 (5.62213,-0.23167 h50), (5.62239,-0.23184 h124)
  kernel('w615535879', '', 1, '#6c4e3a', '#8d8f8c', { roof: 'skillion', pitch: 0.08, eaves: 0.3, groundH: 2.6, wallMat: 'metal' }),
  skip('w632238936', 'stale footprint on the open forecourt in front of the arcaded block: parked cars in 2024'),
  // An open market shed: a low-pitched grey corrugated roof on timber posts and rafters, half walls of white-painted
  // block and sheet, stalls under it and a food kiosk at its south corner. ref: SV Oct 2024 (5.62190,-0.23148 h43),
  // (5.62213,-0.23167 h111)
  { ...onPosts('w609024790', 3.2, { module: 3.0, colW: 0.18, posts: '#7a6650', fascia: 0.25, fasciaColour: '#8f9190', deck: '#8f9190' }),
    roof: { parapet: 0, deck: '#8f9190', gables: { n: 1, pitch: 0.12, colour: '#8f9190', finish: 'ribbed', overhang: 0.4 } } },
  // A row of one-storey lock-up shops painted pale blue-grey: white grille gates and brown steel doors, a white fascia
  // band, a low grey corrugated roof (a jeweller's banner over one door left out).
  // ref: SV Oct 2024 (5.62174,-0.23137 h42), (5.62196,-0.23157 h118)
  bld('w609024785', '', { floors: 1, groundH: 3.2, wall: '#9fb3c0', front: { facing: 240 }, shops: true, shopModule: 2.9, shopsClosed: 0.6, shopsGlazed: 0,
    shutters: ['#e6e6e2', '#8a4f36'], roof: 'hip', roofColour: '#8e908f', pitch: 0.1, eaves: 0.5 }),
  // The next row, painted a deeper blue: maroon steel grille doors, the same white fascia and low grey roof, a small red
  // sheet room on the roof at the back. ref: SV Oct 2024 (5.62164,-0.23136 h41), (5.62190,-0.23148 h121)
  bld('w615535886', '', { floors: 1, groundH: 3.1, wall: '#5a7fa6', front: { facing: 241 }, shops: true, shopModule: 2.9, shopsClosed: 0.7, shopsGlazed: 0,
    shutters: ['#8a3030', '#7a2f2c'], roof: 'hip', roofColour: '#8e908f', pitch: 0.1, eaves: 0.5 }),

  // --- by the filling station south of the Achimota interchange ---

  // A yellow-painted container kiosk with a grey roller shutter and a yellow awning, a rusty pink sheet roof, in front of
  // the two-storey cream block. ref: SV Oct 2024 (5.62115,-0.23106 h48), (5.62105,-0.23099 h61)
  kernel('w609582866', '', 1, '#e0c03c', '#a5675f', { roof: 'skillion', pitch: 0.08, eaves: 0.6, groundH: 2.8, wallMat: 'metal' }),
  // A white steel box (an insulated container) with brown panels, flat-topped, at the foot of the green block's stair.
  // ref: SV Oct 2024 (5.62105,-0.23099 h61), (5.62125,-0.23112 h122)
  kernel('w609582865', '', 1, '#e6e6e1', '#d6d6d1', { roof: 'flat', groundH: 2.6, wallMat: 'metal' }),
  // Under the interchange bridge by its abutment: small timber and sheet kiosks at the foot of the embankment (a glass
  // food cart in 2016). Low confidence. ref: SV Mar 2016 (5.62020,-0.23046 h73), Oct 2024 (5.62049,-0.23064 h137)
  kernel('w615068680', '', 1, '#cfccc4', '#86654f', { roof: 'skillion', pitch: 0.08, eaves: 0.3, groundH: 2.4 }),

  // --- Achimota, north of the interchange ---

  // A row of one-storey lock-ups: weathered grey-brown block, white steel doors, a green door, a pink grille shop at the
  // north end, rusty corrugated roofs with lean-to canopies on thin posts over the doors.
  // ref: SV Oct 2024 (5.61936,-0.23029 h262), (5.61911,-0.23022 h313)
  bld('w745434969', '', { floors: 1, groundH: 3.2, wall: '#9a8e80', front: { facing: 51 }, shops: true, shopModule: 3.0, shopsClosed: 0.9, shopsGlazed: 0,
    shutters: ['#d9d7d1', '#4f7d55', '#b04a45'], roof: 'hip', roofColour: '#8a5e46', pitch: 0.15, eaves: 0.4,
    extra: { ground: { canopies: [{ sides: { facing: 51 }, depth: 1.6, h: 2.6, colour: '#8a5e46', slope: 0.3, finish: 'sheet' }] } } }),
  // Lock-ups behind grey steel doors painted with white triangles and a timber one, a rusty lean-to sheet roof.
  // ref: SV Oct 2024 (5.61936,-0.23029 h257), (5.61911,-0.23022 h318)
  kernel('w745434962', '', 1, '#77695c', '#8a5c45', { roof: 'skillion', pitch: 0.1, eaves: 0.5, groundH: 3.0 }),
  // An orange-painted steel kiosk and a red sheet one, rusty roofs. ref: SV Oct 2024 (5.61928,-0.23027 h257)
  kernel('w745434961', '', 1, '#d5702f', '#8f5a44', { roof: 'skillion', pitch: 0.1, eaves: 0.4, groundH: 2.8, wallMat: 'metal' }),
  // A lock-up of brown timber boards behind a green steel railing on a white kerb, a signboard on its roof (left out).
  // ref: SV Oct 2024 (5.61928,-0.23027 h256)
  kernel('w745434960', '', 1, '#79583d', '#8a5c45', { roof: 'skillion', pitch: 0.1, eaves: 0.4, groundH: 2.8 }),
  // An open drinks kiosk under a pinkish rusty lean-to sheet roof. ref: SV Oct 2024 (5.61928,-0.23027 h246)
  kernel('w745434959', '', 1, '#cbbfa8', '#a5665c', { roof: 'skillion', pitch: 0.1, eaves: 0.6, groundH: 2.8 }),
  // Four storeys of bare grey blockwork on an exposed concrete frame (not a low building: the outline's 3.7 m is wrong):
  // stainless steel balcony rails across the three upper floors, wide glazed openings with grey blinds behind them, white
  // laser-cut lattice panels in the pier between the two bays, a shuttered shop and a boarded one on the ground floor,
  // the side walls blank blockwork. This outline is the north bay; w745434957 (in no batch) is the south bay of the same
  // building and is drawn with it, so the block does not come out half four storeys and half two.
  // ref: SV Oct 2024 (5.61919,-0.23025 h247), (5.61891,-0.23017 h313)
  greyBlock('w745434958', 74, 164, 0.12),
  greyBlock('w745434957', 72, 162),

  // --- the east side at Achimota ---

  // A row of lock-up kiosks of painted sheet and timber, blue, purple and red, under a rusty lean-to on posts.
  // ref: SV Oct 2024 (5.61905,-0.23011 h109), (5.61884,-0.23005 h22)
  bld('w746765298', '', { floors: 1, groundH: 2.9, wall: '#7f7468', front: { facing: 256 }, shops: true, shopModule: 2.8, shopsClosed: 0.6, shopsGlazed: 0,
    shutters: ['#3f63a8', '#6a4a8c', '#b0413a'], roof: 'skillion', roofColour: '#8a5c45', pitch: 0.08, eaves: 0.4,
    extra: { ground: { canopies: [{ sides: { facing: 256 }, depth: 1.5, h: 2.5, colour: '#8a5c45', slope: 0.25, finish: 'sheet' }] } } }),

  // --- the west side towards the old station ---

  // A green timber kiosk under a grey sheet lean-to, a small orange and green box kiosk beside it. Low confidence.
  // ref: SV Oct 2024 (5.61854,-0.23006 h248)
  kernel('ob@-1126.2,938.6', '', 1, '#4e8a50', '#8e908e', { roof: 'skillion', pitch: 0.08, eaves: 0.4, groundH: 2.7 }),
  // An open-sided chop bar: brown chevron-boarded half walls on a grey tiled plinth, green grilles and timber posts above,
  // a low grey sheet roof (drawn as an open front between brown piers all round).
  // ref: SV Oct 2024 (5.61837,-0.23000 h264), (5.61809,-0.22992 h318)
  bld('ob@-1123.4,921.1', '', { floors: 1, groundH: 3.0, wall: '#6b4a32', shops: 'all', shopModule: 2.4, shopsClosed: 0, shopsGlazed: 0,
    roof: 'hip', roofColour: '#857a6e', pitch: 0.12, eaves: 0.6, extra: { plinth: 0.4, plinthWall: { colour: '#9a9a96', finish: 'tile' } } }),
  // Two storeys of white render: lock-up shops behind blue steel double doors on a raised platform with steps, a deep
  // first-floor veranda behind blue steel railings, a low gabled grey sheet roof reaching over it, an outside stair with
  // blue rails up the south end (the red fascia band and the signboards left out).
  // ref: SV Oct 2024 (5.61819,-0.22994 h238), (5.61793,-0.22986 h308)
  bld('w742186350', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#e6e4de', front: { facing: 91 }, win: 'dark', winW: 1.4, winH: 2.1, sill: 0.1, module: 3.4,
    shops: true, shopModule: 3.4, shopsClosed: 0.9, shopsGlazed: 0, shutters: ['#2b4d9e', '#33519a'],
    balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.5, rail: 'bars', colour: '#2d58aa', slab: '#e6e4de' },
    roof: 'gable', roofColour: '#8b8d8b', pitch: 0.18, eaves: 1.6, extra: { plinth: 0.6, plinthWall: { colour: '#bdb9b0', finish: 'concrete' } } }),
  // One storey of bare grey blockwork: yellow collapsible steel gates and stacked crates under a rusty lean-to along the
  // front, a blue sheet roof. ref: SV Oct 2024 (5.61776,-0.22980 h245), (5.61748,-0.22972 h313)
  bld('w742186348', '', { floors: 1, groundH: 3.8, wall: '#9d978d', finish: 'concrete', front: { facing: 90 }, shops: true, shopModule: 3.0, shopsClosed: 0.8,
    shopsGlazed: 0, shutters: ['#d4b03e', '#c9a43a'], roof: 'skillion', roofColour: '#3e5f9c', pitch: 0.08, eaves: 0.6,
    extra: { ground: { canopies: [{ sides: { facing: 90 }, depth: 1.8, h: 2.8, colour: '#7d5f4a', slope: 0.3, finish: 'sheet' }] } } }),

  // --- the east side south of the old station ---

  // A timber stall hung with bags under a green sheet and grey tarpaulin roof. ref: SV Sept 2024 (5.61550,-0.22929 h91)
  kernel('ob@-1016.8,611.8', '', 1, '#7a6049', '#4f7a55', { roof: 'skillion', pitch: 0.08, eaves: 0.5, groundH: 2.8 }),
  skip('ob@-1011.1,567.9', 'two gazebo tents over market tables, not a building'),
  // A row of tyre and parts shacks of timber and sheet, open fronts, a low rusty roof. ref: SV Sept 2024 (5.61459,-0.22917 h242),
  // (5.61438,-0.22910 h313)
  kernel('ob@-1032.5,503.0', '', 1, '#6f6253', '#86604a', { roof: 'skillion', pitch: 0.08, eaves: 0.5, groundH: 3.0 }),

  // --- north of the Apenkwa interchange, the west side ---

  // A green container shop and a drinks shop on a raised concrete platform with steps, a long lean-to sheet roof with a
  // grey-green fascia on steel posts over the platform. ref: SV Aug 2024 (5.61076,-0.22797 h255), (5.61050,-0.22780 h306)
  bld('ob@-892.0,75.5', '', { floors: 1, groundH: 2.8, wall: '#3d7a50', front: { facing: 56 }, shops: true, shopModule: 2.6, shopsClosed: 0.4, shopsGlazed: 0,
    shutters: ['#3d7a50', '#8e9190'], roof: 'skillion', roofColour: '#9b9d99', pitch: 0.08, eaves: 0.4,
    extra: { plinth: 0.6, plinthWall: { colour: '#a9a69e', finish: 'concrete' },
      ground: { canopies: [{ sides: { facing: 56 }, depth: 2.2, h: 2.7, colour: '#9b9d99', posts: true, finish: 'sheet', slope: 0.25 }] } } }),
  // A long one-storey row of shops in dark brown timber boards with white shutter doors, a rusty corrugated roof and a
  // deep veranda on thin steel posts over a raised concrete platform. ref: SV Aug 2024 (5.61066,-0.22791 h264),
  // (5.61035,-0.22771 h307)
  bld('ob@-886.4,67.2', '', { floors: 1, groundH: 3.0, wall: '#5b4535', front: { facing: 55 }, shops: true, shopModule: 3.0, shopsClosed: 0.6, shopsGlazed: 0,
    shutters: ['#e2e1dc', '#cfcdc6'], roof: 'hip', roofColour: '#87644b', pitch: 0.15, eaves: 0.5,
    extra: { plinth: 0.5, plinthWall: { colour: '#a9a69e', finish: 'concrete' },
      ground: { canopies: [{ sides: { facing: 55 }, depth: 2.0, h: 2.6, colour: '#87644b', posts: true, finish: 'sheet', slope: 0.2 }] } } }),
  // A kiosk of cream walls with a blue panel under a pale grey sheet roof with eaves, a solar panel by it.
  // ref: SV Aug 2024 (5.61056,-0.22784 h225), (5.61035,-0.22771 h303)
  kernel('ob@-879.3,58.2', '', 1, '#e2d6b0', '#a9aba8', { roof: 'skillion', pitch: 0.1, eaves: 0.5, groundH: 2.8 }),
  // A grey steel container store under a grey sheet roof overhanging on brackets (the billboard on its roof left out).
  // ref: SV Aug 2024 (5.61050,-0.22780 h215), (5.61026,-0.22765 h295)
  kernel('ob@-874.7,46.0', '', 1, '#8c9094', '#9a9c9b', { roof: 'skillion', pitch: 0.08, eaves: 0.6, groundH: 2.7, wallMat: 'metal' }),

  // --- between the two interchanges ---

  // Green-painted timber lock-up kiosks under a green sheet roof, rusty-roofed timber shacks beside them.
  // ref: SV Aug 2024 (5.60965,-0.22707 h52), (5.60942,-0.22691 h355)
  kernel('ob@-773.8,-30.1', '', 1, '#3f8a4b', '#4d7f53', { roof: 'skillion', pitch: 0.1, eaves: 0.4, groundH: 2.8 }),
  // A corner shop: one storey of grey render with a white grille shopfront and yellow steel doors under a grey fascia
  // slab, and on top an unfinished storey of bare blockwork going up with gaps and rebar, no roof yet.
  // ref: SV Aug 2024 (5.60931,-0.22686 h50), (5.60951,-0.22698 h115)
  ((s: HeroSpec): HeroSpec => ({ ...s, skin: [{ floors: [1, 1], skin: { kind: 'punched', wall: '#9b968c', finish: 'concrete', module: 4.5, win: [1.0, 1.2], sill: 1.0,
    frame: '#6d685f', glass: glass('dark', { rooms: false, lit: 'never' }) } }, ...s.skin], roof: { parapet: 0.7, coping: '#9b968c', deck: '#8d887f' } }))(
    bld('ob@-746.9,-69.0', '', { floors: 2, groundH: 3.4, floorH: 3.0, wall: '#a8a59e', front: { facing: 256 }, shops: true, shopModule: 3.4, shopsClosed: 0.6,
      shopsGlazed: 0.3, shutters: ['#d8b23c'], win: 'dark', winW: 1.0, winH: 1.2, module: 4.5, canopy: { depth: 0.7, colour: '#8f908d' } })),

  // --- Apenkwa, north of the interchange ---

  // The east side: a lean-to of grey sheet on red steel posts and trusses, open underneath (plants and a fence under it).
  // ref: SV Aug 2024 (5.60836,-0.22649 h228), (5.60858,-0.22660 h173)
  onPosts('ob@-733.3,-189.6', 4.2, { module: 3.8, colW: 0.2, posts: '#b0362f', fascia: 0.3, fasciaColour: '#b0362f', deck: '#a3a5a3' }),
  // The west side by the Total station: a kiosk of weathered timber planks under a low grey sheet roof.
  // ref: SV Aug 2024 (5.60835,-0.22629 h56), (5.60864,-0.22645 h132)
  kernel('w651084162', '', 1, '#7d6a55', '#8a8b88', { roof: 'skillion', pitch: 0.08, eaves: 0.3, groundH: 2.6 }),
  // A purple-painted kiosk under a grey corrugated gable roof (election posters on it left out).
  // ref: SV Aug 2024 (5.60835,-0.22629 h69)
  kernel('w651084163', '', 1, '#5e4e8c', '#9a9b98', { roof: 'gable', pitch: 0.2, eaves: 0.3, groundH: 2.6 }),
  // A dark timber shed with a silver corrugated roof. ref: SV Aug 2024 (5.60825,-0.22625 h54)
  kernel('w651084164', '', 1, '#5e4a3a', '#c3c5c3', { roof: 'gable', pitch: 0.15, eaves: 0.4, groundH: 2.6 }),
  // A low shack of white-painted sheet and timber under a rusty grey corrugated roof. ref: SV Aug 2024 (5.60825,-0.22625 h51)
  kernel('w651084165', '', 1, '#cdc8be', '#8e7e6f', { roof: 'skillion', pitch: 0.08, eaves: 0.3, groundH: 2.4 }),
  // The east side, behind a white wall with a timber lattice fence: a house of brown-red timber boards with a white
  // fascia under a low grey sheet roof. ref: SV Aug 2024 (5.60821,-0.22647 h235), (5.60792,-0.22636 h308)
  kernel('w651084181', '', 1, '#7a3f33', '#8e8f8c', { roof: 'hip', pitch: 0.12, eaves: 0.6, groundH: 3.0 }),
  // A chop bar: maroon timber walls behind green railings on a green-painted wall, a rusty grey lean-to sheet roof
  // (its banners left out). ref: SV Aug 2024 (5.60811,-0.22644 h229), (5.60782,-0.22633 h307)
  kernel('w651084182', '', 1, '#7b3c35', '#8a7f74', { roof: 'skillion', pitch: 0.1, eaves: 0.8, groundH: 3.0 }),
  // A room of white sheet metal with a brown-framed window and a red-brown sheet roof, behind white railings.
  // ref: SV Aug 2024 (5.60802,-0.22640 h239), (5.60772,-0.22629 h311)
  kernel('w651084183', '', 1, '#e6e5e0', '#8a4b3d', { roof: 'skillion', pitch: 0.1, eaves: 0.4, groundH: 2.8, wallMat: 'metal' }),

  // --- Apenkwa, the shacks below the road on the west side and the showroom opposite ---

  // Below the road behind its railing, seen from above: a shack with a rusty corrugated gable roof weighted with stones.
  // ref: SV Aug 2024 (5.60769,-0.22604 h92), (5.60798,-0.22614 h147)
  kernel('w651118721', '', 1, '#8a7d6e', '#8b6a55', { roof: 'gable', pitch: 0.15, eaves: 0.3, groundH: 2.4 }),
  // Fashion World boutique (its name on the fascia): one storey on a raised plinth behind a red and green painted
  // retaining wall, navy-blue walls round big glazed windows and doors in white frames, a flat roof slab with a white
  // fascia overhanging the front on slim posts. ref: SV Aug 2024 (5.60757,-0.22625 h246), (5.60750,-0.22623 h239)
  bld('ob@-706.0,-283.2', 'Fashion World', { floors: 1, groundH: 3.4, wall: '#46587a', trim: '#ecebe6', front: { facing: 77 }, win: 'clear', winW: 2.6, winH: 1.9,
    sill: 0.9, module: 3.0, frame: '#eeeeea', parapet: 0.5,
    extra: { plinth: 1.3, plinthWall: { colour: '#a8473f', finish: 'render' },
      ground: { arcade: [{ sides: { facing: 77 }, floors: 1, module: 4.0, depth: 1.8, colW: 0.15, colour: '#e9e8e3' }] } } }),
  // North of it on the same plinth: white walls with blue-framed louvre windows and doors behind blue posts, a low grey
  // hipped sheet roof with deep eaves over the veranda. ref: SV Aug 2024 (5.60757,-0.22625 h246), (5.60733,-0.22618 h304)
  bld('ob@-711.2,-273.4', '', { floors: 1, groundH: 3.4, wall: '#e4e1d8', trim: '#2f5a9a', front: { facing: 76 }, win: 'louvre', winW: 1.2, winH: 1.5, module: 3.0,
    frame: '#2f5a9a', roof: 'hip', roofColour: '#8a8378', pitch: 0.2, eaves: 1.8,
    extra: { plinth: 1.2, plinthWall: { colour: '#4c8a56', finish: 'render' },
      ground: { arcade: [{ sides: { facing: 76 }, floors: 1, module: 3.6, depth: 1.6, colW: 0.15, colour: '#2f5a9a' }] } } }),
  // Below the road: a shack under old sheets and stones over grey corrugated sheet. ref: SV Aug 2024 (5.60769,-0.22604 h85)
  kernel('w651118719', '', 1, '#8a7d6e', '#9a9a94', { roof: 'skillion', pitch: 0.08, eaves: 0.3, groundH: 2.3 }),
  // A shack under grey tarpaulins weighted with blocks. ref: SV Aug 2024 (5.60760,-0.22602 h84)
  kernel('w651118717', '', 1, '#7f7a70', '#5a5f62', { roof: 'gable', pitch: 0.15, eaves: 0.2, groundH: 2.3 }),
  // A rust-red container shack under a rusty red corrugated roof. ref: SV Aug 2024 (5.60760,-0.22602 h93)
  kernel('w651118715', '', 1, '#8c3b2d', '#9a5745', { roof: 'gable', pitch: 0.12, eaves: 0.3, groundH: 2.6, wallMat: 'metal' }),
  // A shack of weathered grey render under a rusty grey corrugated roof. ref: SV Aug 2024 (5.60751,-0.22600 h58)
  kernel('w651118713', '', 1, '#a39d92', '#8c7a68', { roof: 'gable', pitch: 0.12, eaves: 0.3, groundH: 2.5 }),
  // A shack of blue-painted sheet under a rusty corrugated roof. ref: SV Aug 2024 (5.60751,-0.22600 h82), (5.60778,-0.22607 h148)
  kernel('w651118711', '', 1, '#3f6aa8', '#8b6a52', { roof: 'skillion', pitch: 0.1, eaves: 0.3, groundH: 2.4, wallMat: 'metal' }),
];
