// Ring Road West from Obetsebi Lamptey Circle south through Abossey Okai, batch 1 (the route streets): tyre and spare
// parts shops under billboards, workshops, a fuel station, a bank and the new office tower at the junction. Street View
// look-only, Feb 2016 (the west side and the south end) and Aug 2024 (the east side, under the new flyover). Written from
// the batch file. Brands, logos, billboards and painted adverts are left out; the wall or roof under them is drawn.
import { bld, glass, kernel } from '../kit';
import type { HeroSpec } from '../types';

// the Bridgestone tyre workshop of 2016: one tall open storey on red steel posts, block walls behind, a gabled sheet roof
const workshop = (id: string, street: number): HeroSpec => ({
  id, floors: 1, groundH: 5.0,
  skin: [
    { sides: { facing: street }, skin: { kind: 'shops', module: 4.2, pier: '#a8392e', closed: 0.1, glazed: 0, openH: 4.0 } },
    { skin: { kind: 'solid', wall: '#b9b3a8', finish: 'concrete' } },
  ],
  roof: { gables: { n: 1, pitch: 0.25, colour: '#8d8a83' } },
});
// lock-up shops of boards and sheet: their fronts shut or open, never glazed
const shut = (s: HeroSpec, closed: number): HeroSpec => ({
  ...s, skin: s.skin.map((r) => (r.skin.kind === 'shops' ? { ...r, skin: { ...r.skin, closed, glazed: 0 } } : r)),
});

export const specs: HeroSpec[] = [
  // Behind the kiosks on the corner of the side road: a peach two-storey house under a dark grey hipped sheet roof, seen
  // end-on over the shop roofs. Low confidence: only its upper floor and roof show.
  // ref: SV Feb 2016 (5.56054,-0.22985 h295), (5.56038,-0.22994 h318)
  kernel('ob@-1131.5,-5450.5', '', 2, '#d9b4a0', '#5f5e5a', { roof: 'hip', pitch: 0.25, eaves: 0.6, groundH: 3.4, floorH: 3.1 }),
  // A small tower of raw blockwork behind the tyre shops: two closed storeys and an open top floor behind an orange rail.
  // ref: SV Aug 2024 (5.56071,-0.22964 h112, h128)
  bld('w927257130', '', { floors: 3, groundH: 3.0, floorH: 2.9, wall: '#8c857a', finish: 'concrete', trim: '#b8532f', win: 'dark', winW: 0.8, winH: 0.9,
    module: 2.0, front: { facing: 301 }, parapet: 1.0 }),
  // On the road: a row of single-storey tyre and phone shops in red-brown painted boards and sheet, roller doors and plank
  // doors under a low sheet roof; the big billboards standing on its roof are left out.
  // ref: SV Aug 2024 (5.56071,-0.22964 h132, h128)
  shut(bld('w879762291', '', { floors: 1, groundH: 3.4, wall: '#94503f', front: { facing: 296 }, shops: true, shopModule: 3.0,
    shutters: ['#8e3129', '#3f6b4c', '#6a5a4b'], roof: 'hip', roofColour: '#7c6656', pitch: 0.12, eaves: 0.6 }), 0.6),
  // w879757415: hidden behind the mint-green two-storey (in graphicRoad1.ts) and the shop row with billboards in both
  // pictures; left out.
  // Behind the shop row: a pink-peach two-storey house with a few windows under a rusty brown hipped sheet roof.
  // ref: SV Aug 2024 (5.56071,-0.22964 h128), (5.56063,-0.22968 h130), (5.56096,-0.22950 h171)
  kernel('w879762290', '', 2, '#d8b0a2', '#7d5a45', { roof: 'hip', pitch: 0.25, eaves: 0.6, groundH: 3.4, floorH: 3.1 }),
  // On the corner of the side road: an L of single-storey kiosks and lock-up shops, metal doors painted in the telecom's
  // yellow (kept, without the logo), lilac and grey, posters, low rusty sheet roofs.
  // ref: SV Feb 2016 (5.56038,-0.22994 h318), (5.56013,-0.23008 h360)
  shut(bld('ob@-1113.9,-5472.1', '', { floors: 1, groundH: 3.2, wall: '#d9bf4a', front: { facing: 74, spread: 60 }, shops: { facing: 74, spread: 60 }, shopModule: 3.0,
    shutters: ['#d7b532', '#a99db2', '#8d8f8c'], roof: 'hip', roofColour: '#7f6a58', pitch: 0.1, eaves: 0.5 }), 0.8),
  // A single tall storey under a big rusty hipped sheet roof with a small gable over the front; its cream walls are hidden
  // behind the sheds and billboard frames on the road. (The small front gable is not drawn.)
  // ref: SV Aug 2024 (5.56063,-0.22968 h130), (5.56088,-0.22953 h180)
  kernel('w879762289', '', 1, '#e0d4bd', '#8a5c40', { roof: 'hip', pitch: 0.35, eaves: 0.7, groundH: 3.8 }),
  // Prudential Bank (its name on the front in 2016): three storeys of white render with dusty mauve pilasters and bands,
  // the banking hall behind white grilles, a walkway balcony with a dark steel rail along the first floor, the top floor
  // stepping out over it, white-framed sash windows, a low hipped roof with a dark fascia.
  // ref: SV Feb 2016 (5.56038,-0.22994 h291), (5.56013,-0.23008 h332), (5.56018,-0.22991 h292)
  bld('w746615624', 'Prudential Bank', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#ebe7de', trim: '#ab7790', pilasters: true, ledges: true,
    win: 'clear', winW: 1.2, winH: 1.5, module: 3.0, frame: '#e4e2dc', bars: '#e0dfda', front: { facing: 120 },
    balcony: { floors: [1, 1], depth: 1.4, rail: 'bars', colour: '#3f3d3c' },
    extra: {
      tiers: [{ floors: [0, 1] }, { floors: [2, 2], shift: { side: { facing: 120 }, d: 1.4 } }],
      roof: { hip: { pitch: 0.28, overhang: 0.8, colour: '#5d4d49' } },
    } }),
  // w879757416: behind the rusty-roofed house (w879762289) from the road and behind the shops in the far picture; left out.
  // The office tower at the junction, Stanbic Bank's branch on its ground floor: seven storeys. Two storeys of beige
  // cladding with small square windows, the bank's dark glass on the road; above, five floors of dark grey panels with
  // continuous blue-glass windows, thin orange-red stripes and an orange-red edge to the roof, a lift and stair head on
  // top (the steel pergola and the sign on the roof are left out). Its light grey wing behind is w927257132. In 2016 the
  // site was the Samir Engineering yard behind a hoarding.
  // ref: SV Aug 2024 (5.56096,-0.22950 h186), (5.56071,-0.22964 h163, h186)
  {
    id: 'w746949820', name: 'Stanbic Bank', floors: 7, groundH: 4.8, floorH: 3.7,
    skin: [
      { sides: { facing: 302 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#3b3e42', mullionW: 0.12, glass: glass('dark', { lit: 'always' }) } },
      { floors: [0, 1], skin: { kind: 'punched', wall: '#d6c39e', finish: 'acp', module: 3.0, win: [1.0, 1.0], sill: 1.3, reveal: 0.12, frame: '#76797c', glass: glass('dark') } },
      { skin: { kind: 'ribbon', band: '#6e7278', finish: 'acp', glassH: 1.6, sill: 0.9, module: 1.6, mullion: '#2f3236', glass: glass('blue'), bandD: 0.08 } },
    ],
    blades: [
      { side: { facing: 302 }, at: 0.3, floors: [2, 6], w: 0.25, d: 0.15, colour: '#cf5532' },
      { side: { facing: 302 }, at: 0.75, floors: [2, 5], w: 0.25, d: 0.15, colour: '#cf5532' },
      { side: { facing: 31 }, at: 0.55, floors: [2, 6], w: 0.25, d: 0.15, colour: '#cf5532' },
    ],
    roof: { parapet: 1.4, coping: '#cf5532', plant: [{ w: 5, d: 4, h: 3, colour: '#5d6167' }] },
  },
  // The tower's wing behind: six storeys of light grey render, windows framed in orange-red with air conditioners under
  // them.
  // ref: SV Aug 2024 (5.56096,-0.22950 h186), (5.56071,-0.22964 h163)
  bld('w927257132', '', { floors: 6, groundH: 4.8, floorH: 3.7, wall: '#b9babb', trim: '#cf5532', surrounds: true, win: 'dark', winW: 1.5, winH: 1.5, module: 3.6,
    front: { facing: 31 }, extra: { roof: { parapet: 1.0, coping: '#b9babb' } } }),
  // Two storeys of cream render beside the bank: tyre shops open on the ground floor, maroon roller doors on both floors
  // of the long side, a walkway balcony with a rusty rail and an outside steel stair, a flat roof with a thin slab edge.
  // ref: SV Feb 2016 (5.56018,-0.22991 h292), (5.56013,-0.23008 h332), (5.56038,-0.22994 h291)
  {
    id: 'ob@-1130.2,-5493.1', name: '', floors: 2, groundH: 3.6, floorH: 3.2,
    skin: [
      { sides: { facing: 211 }, skin: { kind: 'shops', module: 3.6, pier: '#e4ddcc', finish: 'render', shutters: ['#7b3b2d', '#87442f'], closed: 0.75, glazed: 0, openH: 2.6 } },
      { sides: { facing: 121 }, floors: [0, 0], skin: { kind: 'shops', module: 3.0, pier: '#e4ddcc', finish: 'render', shutters: ['#7b3b2d'], closed: 0.2, glazed: 0, openH: 3.0 } },
      { skin: { kind: 'punched', wall: '#e4ddcc', finish: 'render', module: 3.2, win: [1.0, 1.2], sill: 1.0, reveal: 0.15, frame: '#5b4b40', glass: glass('dark') } },
    ],
    balconies: [{ sides: { facing: 166, spread: 50 }, floors: [1, 1], every: 1, w: 1, depth: 1.5, slab: '#d4ccbb', rail: 'bars', railColour: '#7a4b34' }],
    roof: { parapet: 0.3, coping: '#d4ccbb' },
  },
  // w927257131: open sky behind the Samir hoarding in 2016 and hidden behind the tower in 2024 (its height suggests a
  // part of the tower built since); left out.
  // A single storey of peach render under a weathered grey-green hipped sheet roof with gabled ends; kiosks in front.
  // ref: SV Feb 2016 (5.56005,-0.23013 h317), (5.56013,-0.23008 h332)
  kernel('ob@-1137.1,-5507.1', '', 1, '#e0c3a8', '#8f9489', { roof: 'hip', pitch: 0.3, eaves: 0.6, groundH: 4.0 }),
  // On the Samir Engineering yard in 2016: a small two-storey pavilion of white render with a blue band under a terracotta
  // tile hipped roof. Not seen since (the tower stands in front of it).
  // ref: SV Feb 2016 (5.56035,-0.22982 h124), (5.56027,-0.22986 h127)
  kernel('w879762288', '', 2, '#e8e5dd', '#a2583b', { roof: 'hip', roofMat: 'tile', pitch: 0.45, eaves: 0.6, groundH: 3.4, floorH: 3.0 }),
  // Samir Engineering & Trading (its name on the building in 2016 and 2024): three storeys over the road, in 2016 blue
  // steel and white render under tall billboards, by 2024 clad in dark grey panels with the firm's name in red along a
  // tall parapet; spare-parts shops on the ground floor. The 2024 look, from the far pictures only.
  // ref: SV Feb 2016 (5.56018,-0.22991 h104), (5.56045,-0.22977 h165); Aug 2024 (5.56071,-0.22964 h163, h186)
  bld('w746949819', 'Samir Engineering & Trading', { floors: 3, groundH: 4.4, floorH: 3.6, wall: '#56595e', finish: 'acp', trim: '#4a4d51', win: 'dark',
    winW: 2.2, winH: 1.6, module: 3.2, front: { facing: 300 }, shops: true, shutters: ['#3d5f9a', '#8c8f92'], parapet: 2.0 }),
  // ob@-1152.1,-5518.0: behind the lube bay and the car-repair block in every picture; left out.
  // On the road: a single-storey tyre shop in red-painted sheet with red and blue roller doors under a low sheet roof; the
  // tall sign boards on its roof are left out.
  // ref: SV Aug 2024 (5.56014,-0.22992 h131); Feb 2016 (5.56018,-0.22991 h138)
  shut(bld('w927257133', '', { floors: 1, groundH: 3.6, wall: '#b3392f', front: { facing: 298 }, shops: true, shopModule: 3.4, shutters: ['#b53a30', '#2f4f8d'],
    roof: 'hip', roofColour: '#8a857b', pitch: 0.1, eaves: 0.5 }), 0.7),
  // ob@-1140.8,-5524.5: behind the Sronko lube bay (a smaller footprint on the road) in every picture; left out.
  // w879762287: behind the Samir buildings in 2016, nothing of it in 2024; left out.
  // ob@-1175.5,-5527.6: behind the car-repair block and the fuel station's back wall; left out.
  // A tyre-fixing and wheel-balancing works (OSM: car repair): two storeys of maroon-rose render with a cream end, louvre
  // windows in dark red frames, a grey-brown hipped sheet roof; in front, two barrel-vaulted sheet canopies on red steel
  // posts over the bays, and a red-framed glass front under them.
  // ref: SV Feb 2016 (5.55974,-0.23016 h322), (5.55988,-0.23023 h290), (5.55952,-0.23029 h3)
  {
    id: 'w879392588', name: '', floors: 2, groundH: 3.8, floorH: 3.2,
    tiers: [{ floors: [0, 1], cut: { side: { facing: 119 }, d: 6 } }],
    skin: [
      { sides: { facing: 119 }, floors: [0, 0], skin: { kind: 'curtain', module: 2.2, mullion: '#a3302a', mullionW: 0.12, glass: glass('dark', { lit: 'always' }) } },
      { sides: { facing: 32 }, skin: { kind: 'punched', wall: '#e5dbc4', finish: 'render', module: 3.0, win: [1.4, 1.3], sill: 0.9, reveal: 0.15, frame: '#7a2f2a', glass: glass('louvre'), louvres: 6 } },
      { skin: { kind: 'punched', wall: '#a3555a', finish: 'render', module: 3.0, win: [1.4, 1.3], sill: 0.9, reveal: 0.15, frame: '#7a2f2a', glass: glass('louvre'), louvres: 6 } },
    ],
    parts: [{
      anchor: { side: { facing: 119 }, at: 0.5, w: 14, d: 6 }, floors: [0, 0], floorH: 3.2,
      skin: [{ skin: { kind: 'open', module: 4.6, colW: 0.3, colour: '#b0322b', fascia: 0.4, fasciaColour: '#a19e97' } }],
      roof: { vault: { rise: 1.3, colour: '#a6a39b', finish: 'ribbed', n: 2, overhang: 0.4 } },
    }],
    roof: { hip: { pitch: 0.3, overhang: 0.7, colour: '#7b7267' } },
  },
  // Two storeys of dusty beige render under a big grey hipped sheet roof, its ground floor lost behind lean-to shops
  // (battery and spare-parts dealers) under deep sheet roofs.
  // ref: SV Feb 2016 (5.56003,-0.23000 h117), (5.56027,-0.22986 h176), (5.56018,-0.22991 h138)
  bld('w879391531', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#bba790', win: 'dark', winW: 1.2, winH: 1.3, module: 3.2, front: { facing: 295 },
    shops: true, shopModule: 3.2, shutters: ['#6f6a62', '#3f6e9e', '#8a8d8f'], roof: 'hip', roofColour: '#868279', pitch: 0.25, eaves: 0.8,
    extra: { ground: { canopies: [{ sides: { facing: 295 }, depth: 3.0, h: 3.0, colour: '#8f8c85', slope: 0.5, finish: 'sheet' }] } } }),
  // ob@-1077.8,-5538.6: behind the red tyre shop (w927257133) and the beige block in every picture; left out.
  // Two storeys of beige render, dirtier by 2024: a walkway balcony with a white tube rail along the first floor, wide
  // windows behind cream decorative grilles, tyre shops below under lean-to sheet roofs, a brown-grey hipped roof with
  // deep eaves (the billboard frame on it is left out).
  // ref: SV Feb 2016 (5.56003,-0.23000 h143), (5.56018,-0.22991 h184); Aug 2024 (5.56005,-0.22997 h163)
  bld('w878770202', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#c3b49b', trim: '#d8d0c0', win: 'clear', winW: 2.2, winH: 1.5, module: 3.2, frame: '#d9d2c4',
    bars: '#e4dfd3', front: { facing: 300 }, shops: true, shutters: ['#6e6a62', '#3f6e9e'], balcony: { floors: [1, 1], depth: 1.2, rail: 'bars', colour: '#e0dbd0' },
    roof: 'hip', roofColour: '#71665c', pitch: 0.25, eaves: 0.9,
    extra: { ground: { canopies: [{ sides: { facing: 300 }, depth: 2.6, h: 3.0, colour: '#8f8c85', slope: 0.5, finish: 'sheet' }] } } }),
  // Behind the fuel station: a plain three-storey block of grey render with rows of small windows and a flat roof, seen
  // over the forecourt canopy and the station shop. Low confidence on the storeys.
  // ref: SV Feb 2016 (5.55960,-0.23025 h294), (5.55988,-0.23023 h264)
  bld('w910488648', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#c7c4bc', win: 'dark', winW: 1.2, winH: 1.2, module: 3.0, front: { facing: 122 }, parapet: 0.6 }),
  // The fuel station's shop: a single storey of white render, a glazed front, a red band along the top.
  // ref: SV Feb 2016 (5.55960,-0.23025 h295), (5.55963,-0.23038 h312)
  {
    id: 'w910488649', name: '', floors: 1, groundH: 3.6,
    skin: [
      { sides: { facing: 121 }, skin: { kind: 'shops', module: 3.2, pier: '#ecebe6', closed: 0, glazed: 0.85, openH: 2.8 } },
      { skin: { kind: 'solid', wall: '#e9e8e3', finish: 'render' } },
    ],
    roof: { parapet: 0.9, coping: '#c8262c' },
  },
  // The Bridgestone tyre-fixing workshop (2016): one tall open storey on red posts under a big sign board (left out), a
  // gabled sheet roof; still sheds and scaffolding in 2024.
  // ref: SV Feb 2016 (5.55982,-0.23012 h135); Aug 2024 (5.56005,-0.22997 h186)
  workshop('ob@-1108.9,-5556.4', 299),
  // Total Abossey Okai (the station's name on the fascia): the forecourt canopy, a flat roof on grey columns, a light
  // fascia with a red stripe (the logos left out).
  // ref: SV Feb 2016 (5.55963,-0.23038 h312), (5.55982,-0.23012 h244)
  {
    id: 'ob@-1160.7,-5560.6', name: 'Total Abossey Okai', floors: 1, groundH: 5.2,
    skin: [{ floors: [0, 0], skin: { kind: 'open', module: 8, colW: 0.6, colour: '#8f9397', fascia: 1.0, fasciaColour: '#dedbd4', stripe: '#c8262c' } }],
    roof: { parapet: 0, deck: '#d6d4cf' },
  },
  // The south end of the same tyre workshop.
  // ref: SV Feb 2016 (5.55982,-0.23012 h131), (5.56003,-0.23000 h178)
  workshop('ob@-1106.0,-5564.1', 291),
  // w878770208: deep behind the tyre workshop in 2016 and behind it again in 2024; left out.
  // Behind the tyre and auto shop south of the fuel station: two storeys of grey render with small windows and a flat
  // roof. Low confidence.
  // ref: SV Feb 2016 (5.55945,-0.23033 h307)
  bld('w910488645', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#c9c6be', win: 'dark', winW: 1.2, winH: 1.2, module: 3.0, front: { facing: 119 }, parapet: 0.6 }),
];
