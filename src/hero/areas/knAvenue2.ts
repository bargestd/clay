// Kwame Nkrumah Avenue through Adabraka, from the police station south past Castle Road to North Liberia Road, batch 2
// (the route streets). Street View look-only, Sept 2024, and Feb 2016 for the near views at the Castle Road junction.
// Written from the batch file. Brands, signs, billboards and painted adverts are left out: the wall under them is drawn.
// Left out (the procedural shell stays), because nothing of them shows from the avenue: w879763897 (behind the north
// end of the blue-framed block), w879763909 and ob@784.1,-5389.2 (back lots east of the avenue), w881703511 (behind
// Zagloul House), w895804362 and ob@725.0,-5536.6 (behind the new grey and white block), w883919838 (behind the yellow
// balcony block), w907803220 and w776801324 (behind the east frontage), ob@841.5,-5619.7 (the back half of the Halko
// block, behind its avenue front), w890328247 (a thin strip behind the clinic).
import { bld, shophouse, kernel, glass } from '../kit';
import type { HeroSpec } from '../types';

export const specs: HeroSpec[] = [
  // Three storeys of pale grey render with a dusty pink band between the floors, blue glass upstairs and brown louvres
  // on the first floor, a low brown sheet roof with eaves, shops on the ground floor behind kiosks.
  // ref: SV Sept 2024 (5.56305,-0.21382 h93; 5.56278,-0.21375 h31)
  {
    id: 'w884930323', floors: 3, groundH: 4.2, floorH: 3.2,
    skin: [
      { sides: { facing: 273 }, floors: [0, 0], skin: { kind: 'shops', module: 3.4, pier: '#c98d84', finish: 'render', shutters: ['#8d9196', '#a33b33', '#6f7f8f'], openH: 3.0 } },
      { sides: { facing: 273 }, floors: [1, 1], skin: { kind: 'punched', wall: '#d9d7d1', finish: 'render', module: 3.2, win: [1.5, 1.2], sill: 0.3, reveal: 0.15, frame: '#5a4232', glass: glass('louvre'), louvres: 6, ledge: { d: 0.04, h: 1.6, colour: '#c98d84' } } },
      { sides: { facing: 273 }, skin: { kind: 'punched', wall: '#d9d7d1', finish: 'render', module: 3.2, win: [1.5, 1.2], sill: 0.3, reveal: 0.15, frame: '#3e4246', glass: glass('blue'), ledge: { d: 0.04, h: 1.6, colour: '#c98d84' } } },
      { skin: { kind: 'punched', wall: '#d9d7d1', finish: 'render', module: 5.0, win: [1.0, 1.1], sill: 0.3, reveal: 0.15, frame: '#3e4246', glass: glass('blue'), ledge: { d: 0.04, h: 1.6, colour: '#c98d84' } } },
    ],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#6f5b4d', wall: '#d9d7d1', pitch: 0.18, overhang: 0.7, roofOnly: true },
  },
  // An unfinished block beside the police station: an open ground floor on concrete stilts, two storeys of bare grey
  // blockwork over it with openings left for windows, no roof yet. Its narrow end on the avenue is the Open Buildings
  // footprint ob@673.3,-5219.6 (not in the batch, drawn here so the front matches); the OSM footprint w457039139 runs
  // 40 m back behind it, only its end showing past the police station. (The UMB Bank point belongs to the glass tower
  // next door.) ref: SV Sept 2024 (5.56286,-0.21377 h249; 5.56251,-0.21368 h295)
  ...['ob@673.3,-5219.6', 'w457039139'].map((id): HeroSpec => ({
    id, floors: 3, groundH: 3.6, floorH: 3.0,
    skin: [
      { floors: [0, 0], skin: { kind: 'frame', frame: '#a39e94', finish: 'concrete', module: 4.0, colW: 0.45, colD: 0.05, slabH: 0.3, slabD: 0.05, recess: 3.0, infill: { kind: 'solid', wall: '#6f6b64', finish: 'concrete' } } },
      { skin: { kind: 'punched', wall: '#b2ada3', finish: 'concrete', module: 4.0, win: [1.8, 1.4], sill: 0.9, reveal: 0.2, frame: '#4a4844', glass: { tint: '#2a2c2e', refl: 0.05, rooms: false } } },
    ],
    roof: { parapet: 0.2, coping: '#a39e94', deck: '#8d887f' },
  })),
  // Adabraka Police Station: two storeys of cream render framed by navy pilasters and a navy band at the floor line,
  // navy columns before a yellow ground-floor veranda, dark windows, a hipped grey sheet roof with eaves.
  // ref: SV Sept 2024 (5.56268,-0.21372 h265; 5.56241,-0.21365 h308)
  bld('w457039140', 'Adabraka Police Station', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#ece5d0', trim: '#2b3a5a', pilasters: true, ledges: true,
    win: 'dark', winW: 1.1, winH: 1.3, module: 3.2, frame: '#2a2d33', base: '#d9b55e', front: { facing: 85 },
    arcade: { depth: 1.2, module: 3.2, colour: '#2b3a5a' }, roof: 'hip', roofColour: '#7a756c', eaves: 0.8, pitch: 0.25 }),
  // An old two-storey shophouse at the corner of Tackie Tawiah Avenue: dirty cream render, dark timber louvred
  // shutters upstairs, a low hipped grey sheet roof with deep eaves, cream steel shop doors under a grey awning.
  // ref: SV Sept 2024 (5.56262,-0.21369 h232; 5.56230,-0.21362 h296)
  shophouse('w457039142', '', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#e3dcc7', trim: '#d8d0b8', frame: '#4a3b30', winW: 1.4, winH: 1.5, module: 3.3,
    pilasters: false, front: 'all', shops: { facing: 100, spread: 90 }, shutters: ['#ddd8cb', '#cfc9ba', '#9a9790'], awnings: ['#8c8a82'], roofColour: '#8b8d8c' }),
  // A 1960s block of four storeys: a blue-painted frame of columns and slab edges round white spandrels and wide
  // steel-framed windows, a stair hall of white pierced screen blocks at each end of the front, flat roof.
  // ref: SV Sept 2024 (5.56213,-0.21358 h36; 5.56241,-0.21365 h65)
  bld('w879763896', '', { floors: 4, groundH: 3.6, floorH: 3.3, wall: '#ebe9e3', trim: '#5d78bf', pilasters: true, ledges: true,
    win: 'clear', winW: 3.0, winH: 1.7, module: 4.4, frame: '#cfd3d4', front: { facing: 256 }, parapet: 0.9,
    extra: { parts: [0.05, 0.95].map((at) => ({ anchor: { side: { facing: 256 }, at, w: 5, d: 0.8, out: 0.3 }, floors: [0, 3] as [number, number],
      skin: [{ skin: { kind: 'solid' as const, wall: '#e0ded8', finish: 'concrete' as const, panel: [0.6, 0.6] as [number, number], joint: '#6f6d68' as const } }],
      roof: { parapet: 1.0, coping: '#e0ded8' as const } })) } }),
  // Atta Quarshie Merton Memorial Hospital (its H sign on the compound wall): three storeys of white render between
  // plain pilasters, bands of steel windows set high, a low gable roof behind white gable ends.
  // ref: SV Sept 2024 (5.56188,-0.21351 h286; 5.56166,-0.21345 h316)
  bld('w457039148', 'Atta Quarshie Merton Memorial Hospital', { floors: 3, groundH: 3.4, floorH: 3.2, wall: '#ecebe6', trim: '#e2e1dc', pilasters: true,
    win: 'clear', winW: 3.0, winH: 1.1, sill: 1.3, module: 4.0, front: { facing: 73 }, roof: 'gable', roofColour: '#8d8f8e', pitch: 0.15, eaves: 0.3 }),
  // The north half of a three-storey warehouse and showroom whose front is all billboards: white walls above a red
  // ground floor (the boards left out), small high windows, and a two-storey portico of round columns at the entrance.
  // ref: SV Sept 2024 (5.56196,-0.21353 h97; 5.56170,-0.21346 h23)
  bld('w879763908', '', { floors: 3, groundH: 4.4, floorH: 3.3, wall: '#e8e7e2', base: '#c8463f', win: 'dark', winW: 0.9, winH: 0.7, sill: 2.0, module: 4.5,
    front: { facing: 275 }, parapet: 1.0,
    extra: { ground: { canopies: [{ sides: { facing: 275 }, at: 0.72, w: 6.5, depth: 2.6, h: 6.2, t: 0.5, colour: '#ebeae6', posts: true }] } } }),
  // The south half of the same warehouse: white walls over a red ground floor behind billboards, a flat roof.
  // ref: SV Sept 2024 (5.56179,-0.21349 h104; 5.56157,-0.21343 h27)
  bld('w482522341', '', { floors: 3, groundH: 4.4, floorH: 3.3, wall: '#e8e7e2', base: '#c8463f', win: 'dark', winW: 0.9, winH: 0.7, sill: 2.0, module: 4.5,
    front: { facing: 280 }, parapet: 1.0 }),
  // A plain white two-storey block with a stair head on its flat roof, seen over the shophouse at the corner.
  // ref: SV Sept 2024 (5.56179,-0.21349 h246)
  kernel('w457039152', '', 2, '#e8e6e0', '#9c9890', { roof: 'flat', groundH: 3.6, floorH: 3.3 }),
  // The corner shophouse at Hartfield Street: two storeys of white render, louvred windows in maroon frames, a pierced
  // screen-block balustrade on the first-floor veranda, a hipped grey sheet roof with deep eaves, shops between blue
  // piers. ref: SV Sept 2024 (5.56179,-0.21349 h236; 5.56157,-0.21343 h293)
  shophouse('w457039151', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#ebe9e3', trim: '#7a3b34', frame: '#7a3b34', pilasters: false, ledges: false,
    surrounds: true, winW: 1.2, winH: 1.3, module: 3.0, base: '#2f62b8', shutters: ['#8d9196', '#e8e6e0'], front: { facing: 56 }, roofColour: '#7d776e', eaves: 1.0 }),
  // Two storeys of dirty white render under a tall maroon hipped sheet roof, along Hartfield Street behind the corner.
  // ref: SV Sept 2024 (5.56141,-0.21338 h294)
  kernel('w457039153', '', 2, '#dcd8ce', '#7c3b36', { roof: 'hip', groundH: 3.6, floorH: 3.4, pitch: 0.35, eaves: 0.5 }),
  // The corner end of the Hartfield Street shophouse (same walls, windows, roof and shops).
  // ref: SV Sept 2024 (5.56166,-0.21345 h249; 5.56141,-0.21338 h292)
  shophouse('ob@693.1,-5360.5', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#ebe9e3', trim: '#7a3b34', frame: '#7a3b34', pilasters: false, ledges: false,
    surrounds: true, winW: 1.2, winH: 1.3, module: 3.0, base: '#2f62b8', shutters: ['#8d9196', '#e8e6e0'], front: { facing: 120, spread: 80 }, roofColour: '#7d776e', eaves: 1.0 }),
  // A four-storey bank block on the corner: piers of silver cladding between bays of blue panels, each with a wide
  // window, a glazed banking hall on the ground floor, plain grey ends, flat roof.
  // ref: SV Sept 2024 (5.56111,-0.21328 h286); Feb 2016 (5.56079,-0.21323 h316)
  {
    id: 'w881703506', floors: 4, groundH: 4.6, floorH: 3.4,
    skin: [
      { sides: { facing: 72 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.5, mullion: '#b9bcc0', mullionW: 0.25, glass: glass('clear', { lit: 'always' }) } },
      { sides: { facing: 72 }, skin: { kind: 'frame', frame: '#c5c8cc', finish: 'acp', module: 5.0, colW: 1.8, colD: 0.15, slabH: 0.12, slabD: 0.04, recess: 0.12,
        infill: { kind: 'punched', wall: '#4b6cc0', finish: 'acp', module: 3.2, win: [2.3, 1.1], sill: 0.9, reveal: 0.08, frame: '#e8e8e8', glass: glass('clear') } } },
      { skin: { kind: 'punched', wall: '#c5c8cc', finish: 'acp', module: 5.5, win: [1.0, 1.1], sill: 0.9, reveal: 0.1, frame: '#9a9da1', glass: glass('dark') } },
    ],
    roof: { parapet: 1.0, coping: '#c5c8cc' },
  },
  // Three storeys: slate-grey window bands between broad white bands, a glazed banking hall below (in 2016 The Royal
  // Bank); at its south end a block of blue cladding and big windows, the bank next to it (hfc then, Republic Bank now).
  // ref: SV Feb 2016 (5.56079,-0.21323 h51; 5.56057,-0.21317 h15); Sept 2024 (5.56050,-0.21318 h37)
  {
    id: 'w749857127', floors: 3, groundH: 4.2, floorH: 3.3,
    skin: [
      { sides: { facing: 255 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.0, mullion: '#d8d8d6', mullionW: 0.12, glass: glass('clear', { lit: 'always' }) } },
      { sides: { facing: 255 }, skin: { kind: 'punched', wall: '#4f5869', finish: 'render', module: 3.4, win: [1.7, 1.4], sill: 0.25, reveal: 0.12, frame: '#eeeeec', glass: glass('clear'), ledge: { d: 0.08, h: 1.5, colour: '#ecebe7' } } },
      { skin: { kind: 'punched', wall: '#e9e8e4', finish: 'render', module: 4.5, win: [0.9, 1.1], sill: 0.9, reveal: 0.12, frame: '#9a9d9f', glass: glass('dark') } },
    ],
    parts: [{ anchor: { side: { facing: 255 }, at: 0.8, w: 9, d: 12, out: 0.3 }, floors: [0, 2],
      skin: [
        { floors: [0, 0], skin: { kind: 'curtain', module: 1.8, mullion: '#e8e8e6', mullionW: 0.12, glass: glass('clear', { lit: 'always' }) } },
        { skin: { kind: 'punched', wall: '#2f6cb5', finish: 'acp', module: 3.0, win: [2.4, 2.0], sill: 0.6, reveal: 0.1, frame: '#f0f0ee', glass: glass('dark') } },
      ],
      roof: { parapet: 1.4, coping: '#f0efeb' } }],
    roof: { parapet: 1.2, coping: '#ecebe7' },
  },
  // Zagloul House (the name stood on its roof in 2016): four storeys of beige render round the Castle Road corner, a
  // deep slab at every floor, pilasters between the bays, louvred shutters behind grilles, a pierced parapet, a
  // pavilion with a hipped sheet roof in the middle of the roof, shops on a raised plinth.
  // ref: SV Feb 2016 (5.56079,-0.21323 h243); Sept 2024 (5.56050,-0.21318 h311)
  {
    id: 'w881703512', name: 'Zagloul House', floors: 4, groundH: 4.2, floorH: 3.3,
    skin: [
      { sides: { facing: 110, spread: 60 }, floors: [0, 0], skin: { kind: 'shops', module: 3.6, pier: '#d4c5a8', finish: 'render', shutters: ['#3d74b0', '#6e5a48', '#8c8f92'], openH: 3.0 } },
      { skin: { kind: 'punched', wall: '#e3d5b9', finish: 'render', module: 3.6, win: [1.6, 1.3], sill: 0.9, reveal: 0.15, frame: '#5c4a3a', glass: glass('louvre'), louvres: 6,
        bars: '#3f3a35', ledge: { d: 0.8, h: 0.25, colour: '#d4c5a8' }, pilaster: { w: 0.4, d: 0.12, colour: '#d4c5a8' } } },
    ],
    parts: [{ rect: [0, 0, 12, 7], floors: [4, 4], floorH: 3.0,
      skin: [{ skin: { kind: 'open', module: 3.0, colW: 0.35, colour: '#d4c5a8', fascia: 0.5, fasciaColour: '#d4c5a8' } }],
      roof: { hip: { pitch: 0.2, overhang: 0.8, colour: '#6f6a63', finish: 'ribbed' } } }],
    roof: { parapet: 1.0, coping: '#d4c5a8' },
  },
  // The corner building at Castle Road: two storeys painted light blue (yellow in 2016) with white pilasters and bands,
  // windows behind white grilles, a hipped grey sheet roof, shops with steel grilles on both streets.
  // ref: SV Feb 2016 (5.56079,-0.21323 h98); Sept 2024 (5.56050,-0.21318 h37)
  bld('w749857129', '', { floors: 2, groundH: 4.2, floorH: 3.5, wall: '#a9c3db', trim: '#f0efea', pilasters: true, ledges: true,
    win: 'clear', bars: '#f2f2f0', winW: 1.6, winH: 1.4, module: 3.6, front: 'all', shops: { facing: 210, spread: 60 }, shutters: ['#e8e8e6', '#8c9196'],
    roof: 'hip', roofColour: '#8b8d8c', eaves: 0.8, pitch: 0.2 }),
  // Blue Royal Hotel: three storeys of white render with a blue band at each floor, blue glass, on Castle Road behind
  // the corner building. ref: SV Sept 2024 (5.56043,-0.21308 h50; 5.56050,-0.21318 h37)
  bld('w749857131', 'Blue Royal Hotel', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#eeede8', trim: '#2f57a8', ledges: true,
    win: 'blue', winW: 1.6, winH: 1.5, module: 3.0, front: { facing: 170 }, parapet: 1.2, plant: 1 }),
  // A new four-storey block on Castle Road (a building site in 2016): dark maroon render, white surrounds round
  // white-framed windows, a white ground floor with a glazed shopfront.
  // ref: SV Sept 2024 (5.56035,-0.21306 h294; 5.56050,-0.21318 h289)
  bld('w881703513', '', { floors: 4, groundH: 4.0, floorH: 3.1, wall: '#5c3431', trim: '#f0eee9', surrounds: true,
    win: 'clear', frame: '#f4f4f2', winW: 1.4, winH: 1.3, module: 3.0, front: 'all', shops: { facing: 165 }, base: '#ecebe7', shutters: ['#e9e9e7', '#c9ccd0'], parapet: 1.0 }),
  // A new commercial block: a row of glazed shops behind grey grilles, a band of white cladding over them under a
  // projecting slab, then three storeys of tall grey cladding strips alternating with white strips of pierced screens
  // (drawn as panels), a big grey panel framed in white on the Castle Road end; its scalloped coping is not drawn. ref: SV Sept 2024 (5.56005,-0.21299 h299; 5.56043,-0.21308 h210)
  {
    id: 'w881703515', floors: 5, groundH: 4.4, floorH: 3.0,
    skin: [
      { sides: { facing: 120, spread: 50 }, floors: [0, 0], skin: { kind: 'shops', module: 4.0, pier: '#7b7f85', finish: 'acp', shutters: ['#5f6469', '#6d7277'], openH: 3.4, closed: 0.8 } },
      { floors: [0, 0], skin: { kind: 'solid', wall: '#7b7f85', finish: 'acp', panel: [1.5, 1.5], joint: '#5f6469' } },
      { floors: [1, 1], skin: { kind: 'solid', wall: '#ecebe8', finish: 'acp', panel: [1.2, 0.6], joint: '#b9b9b6' } },
      { sides: { facing: 346, spread: 30 }, skin: { kind: 'solid', wall: '#7b7f85', finish: 'acp', panel: [1.5, 1.5], joint: '#ecebe8' } },
      { skin: { kind: 'frame', frame: '#7b7f85', finish: 'acp', module: 4.0, colW: 2.3, colD: 0.25, slabH: 0.05, slabD: 0, recess: 0.05,
        infill: { kind: 'solid', wall: '#ecebe8', finish: 'acp', panel: [1.7, 1.0], joint: '#9a9a97' } } },
    ],
    tiers: [{ floors: [0, 1], cap: { d: 0.7, h: 0.45, colour: '#ecebe8' } }, { floors: [2, 4], inset: -0.02 }],
    roof: { parapet: 1.2, coping: '#f0efec' },
  },
  // Five storeys of curtain wall on the corner: pale green glass on aluminium mullions on the avenue and side-street
  // fronts, a recessed lobby at the corner, plain beige render behind. ref: SV Sept 2024 (5.55995,-0.21298 h227;
  // 5.55969,-0.21285 h307)
  {
    id: 'w880253934', floors: 5, groundH: 4.6, floorH: 3.5,
    skin: [
      { sides: 'E', skin: { kind: 'curtain', module: 1.5, mullion: '#b5b9bc', glass: glass('green', { tint: '#7d9a99', refl: 0.5 }) } },
      { sides: 'N', skin: { kind: 'curtain', module: 1.5, mullion: '#b5b9bc', glass: glass('green', { tint: '#7d9a99', refl: 0.5 }) } },
      { skin: { kind: 'punched', wall: '#d2bf9c', finish: 'render', module: 3.6, win: [1.0, 1.2], sill: 0.9, reveal: 0.15, frame: '#6b6660', glass: glass('dark') } },
    ],
    roof: { parapet: 1.0, coping: '#b5b9bc', plant: [{ w: 5, d: 4, h: 2.6 }] },
  },
  // A 1960s block of four storeys along the avenue, painted yellow: projecting balconies with solid parapets and
  // rounded ends every other bay, hoods over timber-framed windows, a row of shops under it.
  // ref: SV Sept 2024 (5.55969,-0.21285 h45; 5.55995,-0.21298 h103)
  bld('w907803414', '', { floors: 4, groundH: 4.0, floorH: 3.1, wall: '#e2c46e', trim: '#ebd9a0', ledges: true,
    win: 'dark', frame: '#5e4630', winW: 1.4, winH: 1.2, module: 3.0, front: { facing: 300, spread: 60 }, shops: { facing: 255 },
    shutters: ['#7a3a2e', '#8a8d88', '#c9b99a', '#5d6a5a'], parapet: 0.7,
    balcony: { floors: [1, 3], every: 2, w: 1, depth: 1.1, rail: 'solid', colour: '#e2c46e', slab: '#ebd9a0', round: 0.5 } }),
  // Ecobank, Kwame Nkrumah Avenue branch: four storeys of tan render, the front in deep fins with pairs of narrow
  // windows between them, short wide windows on the side, the banking hall glazed behind grilles on a plinth of steps.
  // ref: SV Sept 2024 (5.55959,-0.21283 h280; 5.55987,-0.21292 h206)
  {
    id: 'w880253933', name: 'Ecobank, Kwame Nkrumah Avenue branch', floors: 4, groundH: 4.4, floorH: 3.3,
    skin: [
      { sides: { facing: 80 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.2, mullion: '#5c6168', mullionW: 0.1, glass: glass('clear', { lit: 'always' }) } },
      { sides: { facing: 80 }, skin: { kind: 'punched', wall: '#d8bb8c', finish: 'render', module: 3.2, perModule: 2, win: [0.7, 1.7], sill: 0.7, reveal: 0.15, frame: '#eeeeec',
        glass: glass('clear'), pilaster: { w: 0.45, d: 0.6, colour: '#d2b585' } } },
      { sides: 'S', skin: { kind: 'punched', wall: '#d8bb8c', finish: 'render', module: 4.0, win: [3.0, 0.7], sill: 1.4, reveal: 0.12, frame: '#d9d9d6', glass: glass('dark') } },
      { skin: { kind: 'punched', wall: '#d8bb8c', finish: 'render', module: 4.5, win: [0.9, 1.1], sill: 0.9, reveal: 0.12, frame: '#8e8a84', glass: glass('dark') } },
    ],
    roof: { parapet: 1.0, coping: '#cfb282' },
  },
  // Two storeys of pink render with cream quoins and window surrounds, a hipped sheet roof on a brown fascia, brown
  // roller shutters on the ground floor. ref: SV Sept 2024 (5.55924,-0.21275 h66; 5.55933,-0.21278 h80)
  bld('w907803221', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#dcb1aa', trim: '#efe2cd', surrounds: true,
    win: 'dark', winW: 1.1, winH: 1.4, module: 2.8, shops: true, shutters: ['#6b3a2e'], front: { facing: 250 },
    roof: 'hip', roofColour: '#6e6259', eaves: 0.6 }),
  // The back of the same pink house. ref: SV Sept 2024 (5.55933,-0.21278 h80; 5.55904,-0.21270 h32)
  kernel('w907803223', '', 2, '#dcb1aa', '#6e6259', { roof: 'hip', groundH: 3.8, floorH: 3.3 }),
  // Total Liberty Avenue: the fuel station's canopy on grey columns, a white fascia with a red stripe (the logos left
  // out). ref: SV Sept 2024 (5.55933,-0.21278 h237; 5.55904,-0.21270 h294)
  {
    id: 'w880253919', name: 'Total Liberty Avenue', floors: 1, groundH: 5.6,
    skin: [{ floors: [0, 0], skin: { kind: 'open', module: 6, colW: 0.5, colour: '#8f9397', fascia: 1.0, fasciaColour: '#e3e3e1', stripe: '#c8262c' } }],
    roof: { parapet: 0, deck: '#dcdcda' },
  },
  // An old two-storey office and shop block with tall storeys: weathered white render, glass louvre windows in grey
  // frames, a raised parapet, shops and doors below, a rusty sheet lean-to over part of the ground floor.
  // ref: SV Sept 2024 (5.55904,-0.21270 h47; 5.55924,-0.21275 h109)
  bld('w883919843', '', { floors: 2, groundH: 4.4, floorH: 3.8, wall: '#dedad0', trim: '#cfcabd', surrounds: true,
    win: 'louvre', frame: '#4f5a52', winW: 1.6, winH: 1.5, module: 3.8, front: 'all', shops: { facing: 230, spread: 70 },
    shutters: ['#9a9d9f', '#6c9fb3', '#a8a49a'], awnings: ['#8a5a44'], awningD: 2.0, parapet: 1.3 }),
  // A two-storey white house with green glass in brown timber frames, a balustraded veranda on the first floor, a low
  // hipped grey sheet roof, shops under a rusty sheet lean-to (the chemist's sign left out).
  // ref: SV Sept 2024 (5.56026,-0.21304 h102; 5.56050,-0.21318 h136)
  bld('ob@793.4,-5510.2', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#ebeae4', trim: '#d9d6cc', ledges: true,
    win: 'green', frame: '#6b4a32', winW: 1.2, winH: 1.5, module: 3.0, front: { facing: 282 }, shops: true, shutters: ['#3f55a6', '#7a6a55'],
    awnings: ['#8a5a44'], awningD: 2.0, roof: 'hip', roofColour: '#8e9090', eaves: 0.7 }),
  // An unfinished concrete frame of five storeys with cantilevered slabs and some grey blockwork, behind a hoarding.
  // ref: SV Sept 2024 (5.55866,-0.21259 h244; 5.55839,-0.21252 h304)
  {
    id: 'w776796005', floors: 5, groundH: 3.4, floorH: 3.0,
    skin: [{ floors: [0, 4], skin: { kind: 'frame', frame: '#8f8a80', finish: 'concrete', module: 4.2, colW: 0.45, colD: 0.05, slabH: 0.35, slabD: 0.6, recess: 2.5,
      infill: { kind: 'solid', wall: '#5e5a54', finish: 'concrete' } } }],
    roof: { parapet: 0, deck: '#8d887f' },
  },
  // A two-storey cream shophouse: brown timber windows with top lights, a ledge at the first floor, a hipped grey sheet
  // roof with deep boarded eaves and a small gable, two shops behind black grilles.
  // ref: SV Sept 2024 (5.55857,-0.21257 h83; 5.55882,-0.21264 h120)
  shophouse('w890328246', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#ecdeb2', trim: '#e2d2a2', win: 'clear', frame: '#6b4a2e', winW: 1.0, winH: 1.5,
    module: 2.6, pilasters: false, shutters: ['#2f2f2d', '#6b4a2e'], front: { facing: 263 }, roofColour: '#8a8c8a', eaves: 0.8 }),
  // Five storeys clad in royal-blue panels with a grid of white-framed windows; at the corner on the avenue a rounded
  // bay of gold cladding banded with blue glass. ref: SV Sept 2024 (5.55866,-0.21259 h236; 5.55839,-0.21252 h275)
  bld('w776790130', '', { floors: 5, groundH: 4.0, floorH: 3.3, wall: '#2f46b6', finish: 'acp', trim: '#c9b27a',
    win: 'clear', frame: '#f0f0f0', winW: 1.3, winH: 1.3, module: 2.6, front: 'all', parapet: 1.0,
    extra: { parts: [{ anchor: { side: { facing: 56 }, at: 0.15, w: 6, d: 5, out: 0.8 }, round: 2.8, floors: [0, 4],
      skin: [{ skin: { kind: 'ribbon', band: '#c9b27a', finish: 'acp', glassH: 1.6, sill: 0.9, module: 1.5, mullion: '#2a3048', glass: glass('blue'), bandD: 0.1 } }],
      roof: { parapet: 1.3, coping: '#c9b27a' } }] } }),
  // A 1960s three-storey block of weathered grey render: slab edges at each floor, wide white steel windows, a rounded
  // corner, blue-grey roller shutters below. ref: SV Sept 2024 (5.55821,-0.21247 h250; 5.55794,-0.21239 h295)
  bld('w776790128', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#bfbcb4', trim: '#d6d3cb', ledges: true,
    win: 'clear', frame: '#e6e6e4', winW: 2.4, winH: 1.5, module: 3.2, front: { facing: 70 }, shops: true, shutters: ['#4c5d72', '#5a6a7e'], parapet: 0.9 }),
  // Five storeys of pale cream render with strip windows between slab ledges, a rust-brown coping and a rail on the
  // roof, brown roller shutters under red awnings. ref: SV Sept 2024 (5.55812,-0.21244 h88; 5.55794,-0.21239 h33)
  bld('w776796000', '', { floors: 5, groundH: 4.0, floorH: 3.1, wall: '#e6dccd', trim: '#dccfbd', ledges: true,
    win: 'dark', frame: '#4a3e34', winW: 2.6, winH: 1.3, module: 3.0, front: { facing: 268 }, shops: true, shutters: ['#7a3a2c', '#8a4434'], awnings: ['#c8483e'],
    extra: { roof: { parapet: 1.0, coping: '#b5744c' } } }),
  // An old two-storey corner building in faded ochre render: steel windows with louvre panes under hoods, a stepped
  // parapet, doors and shutters below. ref: SV Sept 2024 (5.55776,-0.21234 h263; 5.55751,-0.21227 h314)
  bld('w890328245', '', { floors: 2, groundH: 4.0, floorH: 3.6, wall: '#c9a961', trim: '#bb9b56', ledges: true,
    win: 'louvre', frame: '#4a4a46', winW: 1.6, winH: 1.4, module: 3.0, front: 'all', shops: { facing: 83 }, shutters: ['#9a9a94', '#6e6a60'], parapet: 1.0 }),
  // Fidelity Bank, Kwame Nkrumah Avenue: four storeys of silver cladding with deep-set blue-glass windows, the upper
  // floors over a glazed banking hall under a projecting fascia (its brand colour left out).
  // ref: SV Sept 2024 (5.55759,-0.21230 h52; 5.55732,-0.21222 h15)
  {
    id: 'w776795998', name: 'Fidelity Bank, Kwame Nkrumah Avenue', floors: 4, groundH: 4.6, floorH: 3.4,
    skin: [
      { sides: { facing: 240 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.2, mullion: '#6b6f75', mullionW: 0.12, glass: glass('clear', { lit: 'always' }) } },
      { skin: { kind: 'punched', wall: '#c9ccd0', finish: 'acp', module: 2.6, win: [1.5, 1.6], sill: 0.8, reveal: 0.35, frame: '#9fa3a8', glass: glass('blue') } },
    ],
    ground: { canopies: [{ sides: { facing: 240 }, depth: 1.0, h: 4.2, t: 0.6, colour: '#d6d8db' }] },
    roof: { parapet: 1.0, coping: '#c9ccd0' },
  },
];
