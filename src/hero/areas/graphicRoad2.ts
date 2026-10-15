// Graphic Road, its eastern stretch from the railway yards by Kantamanto west to the Accra Brewery and the Graphic
// press, batch 2 (the route streets). Street View look-only, Aug, Sept and Oct 2024. Written from the batch file.
// Not drawn from a spec (the procedural shell stays): w1318141088, a small block in the inner corner of the long
// three-storey building at the west end, hidden behind it from the road; w1318302161, a small outline behind the
// low white-and-red front building opposite the folded-roof block, not to be told apart in the pictures.
import { bld, frame, kernel, shed, glass } from '../kit';
import type { HeroSpec } from '../types';

export const specs: HeroSpec[] = [
  // A long three-storey works building behind a lawn and a hedge: pale grey concrete walls, a string course at each floor,
  // pairs of dark windows behind white bars with air conditioners under them, the roof slab projecting as a deep eave,
  // a small box on the roof; the ground floor is set back behind grey louvred panels. Lettering on the parapet left out.
  // ref: SV Sept 2024 (5.55605,-0.22073 h175) and (5.55573,-0.22013 h257)
  bld('w770239854', '', { floors: 3, groundH: 3.8, floorH: 3.5, wall: '#d9d8d1', trim: '#c9c8c0', finish: 'concrete', win: 'dark', winW: 1.9, winH: 1.2,
    module: 4.2, sill: 1.0, bars: '#d8d8d2', ledges: true, front: { facing: 34 }, parapet: 0.5, plant: 1,
    extra: { tiers: [{ floors: [0, 2], cap: { d: 0.9, h: 0.35, colour: '#c9c8c0' } }] } }),
  // The south vault of a warehouse of barrel vaults side by side, their arched ends to the west: tan rendered walls about
  // eight metres high with vents in the arches, the long wall to the road painted off-white under the company's name
  // (the brand logos on it left out), dusty sheet vaults. ref: SV Sept 2024 (5.55595,-0.22010 h36) and (5.55603,-0.22028 h64)
  bld('w770239861', 'Auto Center Ghana Ltd.', { floors: 1, groundH: 7.5, wall: '#cbb892',
    extra: { skin: [{ sides: { facing: 181 }, skin: { kind: 'solid', wall: '#dedbd1', finish: 'render' } }, { skin: { kind: 'solid', wall: '#cbb892', finish: 'render' } }],
      roof: { vault: { rise: 3.2, colour: '#a8987e', finish: 'ribbed' } } } }),
  // The next vault north, the same tan walls and sheet vault. ref: SV Sept 2024 (5.55595,-0.22010 h37) and Aug 2024
  // (5.55601,-0.22035 h61)
  bld('w770239860', '', { floors: 1, groundH: 7.5, wall: '#cbb892', blank: 'all', extra: { roof: { vault: { rise: 3.2, colour: '#a8987e', finish: 'ribbed' } } } }),
  // A 1960s block of three storeys under a folded-plate roof (a row of shallow gables running back from the road, deep
  // eaves): the ground floor glazed and open behind columns, painted pale blue; the first floor wrapped in a band of
  // vertical fins, blue at their feet; the top floor set back behind a white upstand with ribbon windows; a stair tower
  // with cantilevered landings at the west end under a flared roof. ref: SV Sept 2024 (5.55576,-0.21957 h50) and
  // (5.55588,-0.21993 h81)
  {
    id: 'p770239864', floors: 3, groundH: 4.0, floorH: 3.6,
    skin: [
      { sides: { facing: 194 }, floors: [0, 0], skin: { kind: 'shops', module: 4.2, pier: '#a9c2dc', shutters: ['#6f8fb3', '#9aa2a8'], glazed: 0.35, openH: 3.0 } },
      { sides: { facing: 194 }, floors: [1, 1], skin: { kind: 'solid', wall: '#c9d0d6', finish: 'ribbed' } },
      { sides: { facing: 194 }, floors: [2, 2], skin: { kind: 'ribbon', band: '#e1e4e5', glassH: 1.7, sill: 0.8, module: 1.6, mullion: '#4a5560', glass: glass('dark'), bandD: 0.08 } },
      { sides: { facing: 14 }, floors: [2, 2], skin: { kind: 'ribbon', band: '#e1e4e5', glassH: 1.7, sill: 0.8, module: 1.6, mullion: '#4a5560', glass: glass('dark'), bandD: 0.08 } },
      { skin: { kind: 'punched', wall: '#dfe3e5', finish: 'concrete', module: 3.2, win: [1.6, 1.4], sill: 0.9, reveal: 0.15, frame: '#4a5560', glass: glass('dark') } },
    ],
    ground: { colonnade: { inset: 1.8, module: 5.0, colW: 0.45, colour: '#a9c2dc' } },
    // the folded-plate roof: eight shallow gables in a row, their ridges running back from the street, deep eaves
    roof: { gables: { n: 8, pitch: 0.4, colour: '#c4c7c6', finish: 'metal', overhang: 1.5 } },
    parts: [
      { anchor: { side: { facing: 282 }, at: 0.5, w: 5, d: 0, out: 3.5 }, floors: [0, 2], skin: [{ skin: { kind: 'solid', wall: '#b9cde0', finish: 'render' } }],
        roof: { parapet: 0.2, coping: '#dfe3e5', canopy: { overhang: 1.2, t: 0.3, rise: 0.6, h: 0.4, colour: '#e3e6e7' } } },
    ],
  },
  // A big warehouse of barrel vaults running east-west, one behind the other: tan rendered walls about eight metres high,
  // a band of dark vent grilles high up and small windows below, the arched end of the south vault to the west; a wing
  // on the east side. A church meets inside (POI); no name on the building. ref: SV Sept 2024 (5.55561,-0.21905 h27)
  {
    id: 'w426158382', floors: 2, groundH: 4.2, floorH: 4.0,
    skin: [{ skin: { kind: 'punched', wall: '#cdb68c', finish: 'render', module: 4.0, win: [2.8, 0.9], sill: 2.4, reveal: 0.15, frame: '#5a5650', glass: glass('dark') } }],
    roof: { vault: { n: 5, rise: 2.6, colour: '#a99c86', finish: 'ribbed', overhang: 0.3 } },
  },
  // An unfinished concrete frame at the corner of Official Street: four storeys of bare columns and slabs over a low wall
  // of kiosks, the middle rising two storeys more. ref: SV Sept 2024 (5.55548,-0.21866 h40) and Oct 2024
  // (5.55532,-0.21820 h337)
  frame('w772710576', 4, { floorH: 3.3, frame: '#a29d93', infill: '#77726a', extra: { parts: [{ rect: [3, 0, 10, 16], floors: [4, 5], roof: { parapet: 0, deck: '#8d887f' } }] } }),
  // A two-storey block behind the compound wall: the ground floor white, the upper floor clad in dark blue with louvre
  // windows in white frames, a deep blue fascia; its neighbours w895805140 and w895805147 are the same building (the
  // company sign left out). ref: SV Sept 2024 (5.55521,-0.21826 h186) and (5.55519,-0.21816 h193)
  bld('w895805146', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#3d5384', base: '#e4e2dc', trim: '#30446e', win: 'louvre', winW: 1.5, winH: 1.2,
    module: 3.4, frame: '#e8e8e4', front: { facing: 31 }, parapet: 1.1 }),
  // The same blue-clad two-storey block. ref: SV Sept 2024 (5.55521,-0.21826 h188)
  bld('w895805140', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#3d5384', base: '#e4e2dc', trim: '#30446e', win: 'louvre', winW: 1.5, winH: 1.2,
    module: 3.4, frame: '#e8e8e4', front: { facing: 31 }, parapet: 1.1 }),
  // A plain white tower of about eleven metres rising behind the blue block (a stair or tank tower, no windows seen).
  // ref: SV Sept 2024 (5.55521,-0.21826 h186), from the neighbour's view
  bld('w1318310010', '', { floors: 3, groundH: 3.8, floorH: 3.6, wall: '#ebe9e3', blank: 'all', parapet: 0.5 }),
  // The same blue-clad two-storey block, its east end. ref: SV Sept 2024 (5.55521,-0.21826 h186)
  bld('w895805147', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#3d5384', base: '#e4e2dc', trim: '#30446e', win: 'louvre', winW: 1.5, winH: 1.2,
    module: 3.4, frame: '#e8e8e4', front: { facing: 31 }, parapet: 1.1 }),
  // The ECG substation building ("Station E, Graphic Road" on its front): two tall storeys clad in salmon-pink fluted
  // panels, windows and the entrance below, a row of small dark windows high up, a flat roof. ref: SV Oct 2024
  // (5.55527,-0.21801 h48) and Aug 2024 (5.55538,-0.21837 h75)
  bld('w770241969', 'ECG Station E Graphic Road', { floors: 2, groundH: 4.2, floorH: 4.4, wall: '#e2bea6', trim: '#d4ae94', finish: 'ribbed', win: 'dark',
    winW: 1.5, winH: 1.0, module: 3.4, sill: 1.4, front: { facing: 195 }, canopy: { depth: 1.5 }, parapet: 0.7 }),
  // A long works building behind the sheds on the road, seen only at its west end: two storeys of cream render with dark
  // vent openings and a flat top. Height and colour only. ref: SV Sept 2024 (5.55521,-0.21826 h186), from the
  // neighbour's view
  kernel('w895805144', '', 2, '#d7cba9', '#a9a39a', { roof: 'flat', groundH: 4.8, floorH: 4.2 }),
  // Graphic Head Office (the name on its parapet): a white tower of five storeys and a tall attic, its front a grid of
  // green glass in three tall bays between white piers, a row of small windows and an arched window at the top; narrow
  // window strips down the west side. ref: SV Sept 2024 (5.55495,-0.21714 h182) and (5.55487,-0.21683 h245)
  {
    id: 'w770241976', name: 'Graphic Head Office', floors: 5, groundH: 4.2, floorH: 3.6,
    skin: [
      { sides: { facing: 15 }, floors: [4, 4], skin: { kind: 'punched', wall: '#ecebe6', finish: 'render', module: 2.8, win: [2.2, 1.6], sill: 1.0, reveal: 0.15, frame: '#8fb5ad', glass: glass('green', { tint: '#5e8f86' }) } },
      { sides: { facing: 15 }, skin: { kind: 'curtain', module: 1.2, mullion: '#8fb5ad', mullionW: 0.06, glass: glass('green', { tint: '#5e8f86' }), fins: { every: 3, depth: 0.25, w: 0.9, colour: '#ecebe6' } } },
      { skin: { kind: 'punched', wall: '#ecebe6', finish: 'render', module: 3.0, win: [1.2, 2.4], sill: 0.6, reveal: 0.15, frame: '#8fb5ad', glass: glass('green', { tint: '#5e8f86' }) } },
    ],
    roof: { parapet: 1.8, coping: '#ecebe6' },
  },
  // The front of the Graphic block beside the head office: a glazed stair between two tall salmon columns rising to a
  // pediment, an entrance porch of salmon columns under a canopy (its small tiled gables left out), white walls with
  // tall arched windows. ref: SV Sept 2024 (5.55492,-0.21704 h175) and (5.55484,-0.21673 h261)
  bld('w1318314969', '', { floors: 4, groundH: 4.0, floorH: 3.4, wall: '#ecebe6', trim: '#e8b99c', win: 'green', winW: 1.4, winH: 2.4, module: 3.6, sill: 0.6,
    frame: '#7fa9a0', pilasters: true, front: { facing: 15 }, arcade: { depth: 3.0, module: 3.6, colour: '#e8b99c' }, canopy: { depth: 3.2, colour: '#ecebe6' },
    extra: { roof: { parapet: 1.6, coping: '#ecebe6' } } }),
  // The Graphic block itself: four storeys of white render with tall, narrow arched windows of green glass, balconies
  // with red-brown rails in two bays on the east side, hipped roofs of brown tile. ref: SV Sept 2024
  // (5.55492,-0.21704 h184) and (5.55484,-0.21673 h250)
  bld('w770241977', '', { floors: 4, groundH: 4.0, floorH: 3.4, wall: '#ecebe6', trim: '#e2ded5', win: 'green', winW: 1.0, winH: 2.0, module: 2.6, sill: 0.7,
    frame: '#7fa9a0', balcony: { sides: { facing: 105 }, floors: [1, 3], every: 2, w: 1, depth: 1.4, rail: 'bars', colour: '#8b3a2e', slab: '#e6e3dc' },
    roof: 'hip', roofMat: 'tile', roofColour: '#8e4c39', pitch: 0.4, eaves: 0.6 }),
  // Its back part, the same white walls with small windows under a second tiled hip. ref: SV Sept 2024
  // (5.55484,-0.21673 h235)
  bld('w1318303422', '', { floors: 4, groundH: 4.0, floorH: 3.4, wall: '#ecebe6', win: 'green', winW: 0.9, winH: 1.2, module: 3.0, frame: '#7fa9a0',
    roof: 'hip', roofMat: 'tile', roofColour: '#8e4c39', pitch: 0.4, eaves: 0.6 }),
  // An old two-storey block behind the pink compound wall: grimy cream render, an open gallery along the first floor
  // facing the road with a breeze-block balustrade between posts, big barred openings in the east gable, a rusty sheet
  // gable roof. ref: SV Oct 2024 (5.55492,-0.21628 h315) and (5.55495,-0.21665 h51)
  bld('w626380526', '', { floors: 2, groundH: 3.8, floorH: 3.6, wall: '#cfc5a8', trim: '#bfb597', win: 'dark', winW: 2.2, winH: 1.6, module: 4.0,
    front: { facing: 196 }, balcony: { floors: [1, 1], every: 1, w: 1, depth: 1.0, rail: 'solid', colour: '#d8d0b9', slab: '#bfb597' },
    roof: 'gable', roofColour: '#7c5a45', pitch: 0.25, eaves: 0.9 }),
  // Accra Brewery Limited: a single storey painted green with a white fascia under a low hipped roof of grey sheets
  // with deep eaves, behind the billboard wall on the road (the boards left out). ref: SV Sept 2024
  // (5.55479,-0.21652 h207) and (5.55471,-0.21621 h247)
  kernel('w597835192', 'Accra Brewery Limited', 1, '#2f8a63', '#7e8180', { roof: 'hip', pitch: 0.25, eaves: 0.9, groundH: 4.0 }),
  // A workshop shed behind the pink compound wall, only its rusty sheet roof seen over the wall. ref: SV Oct 2024
  // (5.55487,-0.21606 h354)
  shed('w888016539', '', 4.2, '#cfc6b0', '#8a6a4f', { roof: 'gable', wallMat: 'block', pitch: 0.2 }),
  // A shed beside it, a dark grey sheet roof with a raised ridge vent seen over the wall. ref: SV Oct 2024
  // (5.55489,-0.21613 h357)
  shed('w888016538', '', 4.0, '#cfc6b0', '#5f6161', { roof: 'gable', wallMat: 'block', pitch: 0.2 }),
  // The press hall on the road: two tall storeys of pale grey concrete almost all horizontal louvre panels, a strip of
  // small windows near the top of each floor, a low roof on deep eaves. ref: SV Sept 2024 (5.55456,-0.21563 h219) and
  // (5.55445,-0.21521 h266)
  bld('w236177457', '', { floors: 2, groundH: 5.0, floorH: 4.6, wall: '#d6d5cf', trim: '#cfcec8', finish: 'louvre', win: 'dark', winW: 2.2, winH: 0.6,
    module: 3.8, sill: 3.8, front: { facing: 59, spread: 50 }, roof: 'gable', roofColour: '#8e9398', pitch: 0.12, eaves: 1.0 }),
  // The Graphic press works: a three-storey front on a raised plinth, white below with orange roller shutters, two bands
  // of dark glass above with a white band between (its adverts left out), a red-brown coping; behind it a tall windowless
  // press hall of cream panels. ref: SV Sept 2024 (5.55438,-0.21494 h186) and (5.55426,-0.21443 h246)
  {
    id: 'w236177461', floors: 3, groundH: 4.0, floorH: 3.4,
    skin: [
      { sides: { facing: 14 }, floors: [0, 0], skin: { kind: 'shops', module: 5.0, pier: '#e9e7e1', shutters: ['#c8692f'], closed: 0.6, glazed: 0.1, openH: 3.0 } },
      { sides: { facing: 14 }, skin: { kind: 'ribbon', band: '#e9e7e1', glassH: 2.2, sill: 0.6, module: 1.6, mullion: '#3a4048', glass: glass('dark', { tint: '#24323f' }), bandD: 0.08 } },
      { skin: { kind: 'punched', wall: '#e6e3da', finish: 'render', module: 6.0, win: [1.2, 1.2], sill: 1.0, reveal: 0.15, frame: '#3e4246', glass: glass('dark') } },
    ],
    roof: { parapet: 0.6, coping: '#8a4a3a' },
    parts: [{ rect: [-11, 6, 20, 32], floors: [3, 5], floorH: 4.0, skin: [{ skin: { kind: 'solid', wall: '#e8e4d8', finish: 'render', panel: [4.5, 12], joint: '#cfcabc' } }],
      roof: { parapet: 0.6, coping: '#8a4a3a' } }],
  },
  // A low classroom block of the school behind the wall (an early childhood centre on its fascia): a single storey of
  // cream render under a grey sheet roof. ref: SV Oct 2024 (5.55454,-0.21309 h339) and (5.55441,-0.21337 h37)
  kernel('ob@757.3,-6122.1', '', 1, '#e3d9bd', '#8f9290', { roof: 'gable', pitch: 0.15, groundH: 3.0 }),
  // Virgo Preparatory School: a three-storey classroom block with open corridors along the road side, a solid
  // balustrade on the first floor and white balusters on the second, blue columns and sky-blue slab edges, pale blue
  // walls, a blue sheet gable roof; a stair tower of breeze blocks at the west end. ref: SV Oct 2024
  // (5.55465,-0.21289 h309) and (5.55451,-0.21316 h17)
  bld('w772863471', 'Virgo Preparatory School', { floors: 3, groundH: 3.4, floorH: 3.3, wall: '#cfdcea', trim: '#3a6db5', win: 'louvre', winW: 1.6, winH: 1.4,
    module: 3.2, frame: '#e8ecee', pilasters: true, front: { facing: 195 }, roof: 'gable', roofColour: '#4f78a8', pitch: 0.18, eaves: 0.9,
    extra: { balconies: [
      { sides: { facing: 195 }, floors: [1, 1], every: 1, w: 1, depth: 1.2, slab: '#7fb0de', rail: 'solid', railColour: '#dde1e4' },
      { sides: { facing: 195 }, floors: [2, 2], every: 1, w: 1, depth: 1.2, slab: '#7fb0de', rail: 'bars', railColour: '#eef0f0' },
    ] } }),
  // First Allied Saving Loan: a white two-storey building under a grey hipped sheet roof, a dark glazed panel on one
  // side (its sign left out). ref: SV Oct 2024 (5.55469,-0.21283 h336)
  kernel('w776719125', 'First Allied Saving Loan', 2, '#e6e8e8', '#8e9395', { roof: 'hip', pitch: 0.3, eaves: 0.5, groundH: 3.4 }),
];
