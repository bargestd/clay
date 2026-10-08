// The N1, George Walker Bush Highway, from the Tetteh Quarshie Interchange west to Mallam Junction (M5 Track B, street
// 4). Inventory, map and notes: docs/hero/n1/. Only what was seen is authored; most of the 8,000 buildings along the
// highway are low and stay procedural. Several of the tallest footprints in the height data are building sites or
// bare frames (Street View 2024). "ref" in each comment says what the spec rests on.
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const OFFICE: Glass = { tint: '#30444f', refl: 0.38 };
const DARK: Glass = { tint: '#1f262c', refl: 0.5 };
const punched = (wall: Hex, module: number, win: [number, number], glass: Glass, frame: Hex = '#4b4f53', extra = {}) =>
  ({ kind: 'punched' as const, wall, finish: 'render' as const, module, win, sill: 0.9, reveal: 0.16, frame, glass, ...extra });
// a bare concrete frame (abandoned or still going up): slab edges and columns, open floors, a few shuttered bays
const frame = (id: string, floors: number, extra: Partial<HeroSpec> = {}): HeroSpec => ({
  id, floors, groundH: 4.0, floorH: 3.3,
  skin: [{ skin: { kind: 'frame', frame: '#a39d91', finish: 'concrete', module: 6, colW: 0.6, colD: 0.05, slabH: 0.35, slabD: 0.15, recess: 4.5,
    infill: { kind: 'solid', wall: '#5f5a52', finish: 'concrete' } } }],
  roof: { parapet: 0, deck: '#8d887f' }, ...extra,
});

// a pitched-roof block drawn by the procedural kernel with the colours, roof and height seen
const pitched = (id: string, floors: number, wall: Hex, roofColour: Hex, extra: Partial<HeroSpec['procedural']> = {}): HeroSpec => ({
  id, floors, groundH: 3.6, floorH: 3.2, skin: [],
  procedural: { roof: 'hip', roofMat: 'sheet', roofColour, wall, wallMat: 'render', pitch: 0.25, ...extra },
});

const specs: HeroSpec[] = [
  // ---------------------------------------------------------------------------------------------- Tetteh Quarshie to Dzorwulu
  // The dark glass tower on the highway at Dzorwulu (the SEED innovation centre in the data). ref: Street View
  // Accra-Tema Mwy Sept 2024 (5.62035,-0.18518 h342): about thirteen storeys of near-black glass in a fine grid, the
  // lower half a checkerboard of black and dark-grey panes, a lighter band of glass across the middle, a white crown
  // of vertical louvres.
  {
    id: 'w1245609716', name: 'Stanford SEED Innovation Center', floors: 13, groundH: 5.0, floorH: 3.7,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#3a4046', glass: { tint: '#33424c', refl: 0.35, lit: 'always' } } },
      { floors: [1, 5], skin: { kind: 'mosaic', module: 1.6, rows: 2, stagger: true, colours: ['#15191d', '#2c3237', '#1c2126', '#383e44'], finish: 'acp' } },
      { floors: [6, 6], skin: { kind: 'curtain', module: 1.5, mullion: '#4a525a', glass: { tint: '#5d7a8a', refl: 0.5 } } },
      { skin: { kind: 'curtain', module: 1.5, mullion: '#2a2f34', mullionW: 0.05, glass: DARK } },
    ],
    roof: { parapet: 0.6, crown: { h: 4.0, inset: 0.2, skin: { kind: 'curtain', module: 0.8, mullion: '#eceae5', mullionW: 0.25, mullionD: 0.4, glass: { tint: '#cfd6da', refl: 0.1, rooms: false } } } },
  },
  // the car park in front of it: Street View shows it open; the footprint here is stale
  { id: 'ob@3851.9,1183.8', name: 'car park in front of the Stanford SEED Innovation Center', skip: true, floors: 1, skin: [] },
  // Tullow Ghana's offices. ref: Street View Accra-Tema Mwy Sept 2024 (5.62158,-0.18139 h330): six storeys, a white
  // frame round a recessed block of dark glass, a white wing with punched windows to the east, a white top band.
  {
    id: 'w444487593', name: 'Tullow Ghana offices', floors: 6, groundH: 4.5, floorH: 3.6,
    skin: [{ skin: { kind: 'frame', frame: '#efeee9', finish: 'acp', module: 9, colW: 1.2, colD: 0.4, slabH: 0.6, slabD: 0.3, recess: 1.2,
      infill: { kind: 'curtain', module: 1.5, mullion: '#2f353b', glass: DARK } } }],
    parts: [
      { anchor: { side: { facing: 75 }, at: 0.5, w: 18, d: 14, out: 0.5 }, floors: [0, 6],
        skin: [{ skin: punched('#f1efe8', 3.0, [1.8, 1.2], DARK, '#3a4046', { perModule: 1 }) }], roof: { parapet: 1.2, coping: '#e3e1da' } },
    ],
    roof: { parapet: 1.4, coping: '#efeee9', plant: [{ w: 10, d: 6, h: 3.0, colour: '#efeee9' }] },
  },
  // The curved building beside it (Deloitte's sign). ref: as Tullow: curved white bands with dark ribbon glazing.
  {
    id: 'w444487590', name: 'Deloitte Ghana offices', floors: 5, groundH: 4.2, floorH: 3.6, round: 10,
    skin: [{ skin: { kind: 'ribbon', band: '#f0efea', finish: 'acp', glassH: 2.0, sill: 0.9, module: 1.5, mullion: '#2f353b', glass: DARK, bandD: 0.3 } }],
    roof: { parapet: 1.2, coping: '#f0efea' },
  },
  // A bare frame of about ten storeys going up across the highway (Jul 2024). ref: Street View (5.62163,-0.18050 h164).
  frame('w1245608384', 10),
  // The unfinished apartment block behind a hoarding (Sept 2024). ref: Street View (5.61963,-0.18741 h340).
  frame('w1245607707', 8),
  // The tower behind Nestle Ghana. ref: Street View Accra-Tema Mwy Sept 2024 (5.61883,-0.18987 h343): nine storeys of
  // brown-beige render with bands of windows, a white top storey and a white core block.
  {
    id: 'ob@3317.8,1105.9', floors: 9, groundH: 4.0, floorH: 3.3,
    skin: [
      { floors: [8, 8], skin: punched('#efeee9', 3.0, [1.6, 1.4], OFFICE, '#5a6168') },
      { skin: { kind: 'ribbon', band: '#b49470', finish: 'render', glassH: 1.5, sill: 1.0, module: 1.5, mullion: '#5b4c3d', glass: OFFICE, bandD: 0.1 } },
    ],
    roof: { parapet: 1.0, coping: '#e9e7e1' },
  },
  { id: 'ob@3301.2,1113.6', floors: 10, groundH: 4.0, floorH: 3.3, skin: [{ skin: punched('#efeee9', 3.0, [0.9, 1.2], OFFICE) }], roof: { parapet: 1.0 } },
  // Nestle Ghana (signage on its top band left out). ref: as above: a low white building.
  {
    id: 'r20305859', name: 'Nestle Ghana', floors: 2, groundH: 4.5, floorH: 4.0,
    skin: [{ skin: punched('#f2f1ec', 3.6, [2.0, 1.6], OFFICE, '#6a6f74') }],
    roof: { parapet: 2.2, coping: '#c23a2e' },
  },
  // The curved glass office by the Petroleum Commission, and the frame going up beside it (crane up, Jul 2024). ref:
  // Street View N1 Jul 2024 (5.61760,-0.19396 h170): five storeys of glass with rounded corners and white floor bands.
  // Its small front footprints carry the 44-51 m of the height data (the crane next door): drawn at its height.
  ...['ob@2890.2,759.4', 'ob@2895.6,777.1', 'ob@2893.2,787.3'].map((id): HeroSpec => ({
    id, floors: 5, groundH: 4.5, floorH: 3.7, round: 6,
    skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#a9b4bc', glass: { tint: '#5d7f95', refl: 0.55 }, spandrel: { h: 0.6, colour: '#eceeed' } } }],
    roof: { parapet: 1.4, coping: '#e6e9ea' },
  })),
  frame('ob@2856.3,738.0', 8, { cranes: [{ at: [6, 4], h: 40, jib: 35, heading: 20 }] }),
  frame('ob@2839.6,734.3', 8),
  // ---------------------------------------------------------------------------------------------- Abelemkpe and Achimota
  // The office at 20 N1, Achimota. ref: Street View N1 Sept 2024 (5.61372,-0.22325 h164): seven storeys, white and
  // grey panel piers between bays of blue glass, the top storey rounded with a grey band, a stepped entrance.
  {
    id: 'w1131101039', floors: 7, groundH: 4.5, floorH: 3.5,
    tiers: [{ floors: [0, 5] }, { floors: [6, 6], inset: 0.8, round: 9 }],
    skin: [
      { floors: [6, 6], skin: { kind: 'curtain', module: 1.4, mullion: '#8f9aa3', glass: { tint: '#3b6f9e', refl: 0.5 }, spandrel: { h: 0.5, colour: '#9aa1a7' } } },
      { skin: { kind: 'frame', frame: '#e9e9e6', finish: 'acp', module: 4.2, colW: 1.4, colD: 0.35, slabH: 0.45, slabD: 0.1, recess: 0.4,
        infill: { kind: 'curtain', module: 1.4, mullion: '#4a6d8c', glass: { tint: '#2f6aa8', refl: 0.5 } } } },
    ],
    roof: { parapet: 1.2, coping: '#9aa1a7' },
  },
  // A bare frame of ten storeys with a six-storey wing on the highway at Abelemkpe (Aug 2024). ref: Street View
  // (5.61489,-0.21452 h160).
  frame('ob@614.6,482.4', 10),
  frame('ob@637.0,470.5', 6),
  // ---------------------------------------------------------------------------------------------- Achimota west to Mallam
  // Assemblies of God, Liberty Centre, Akweteyman. ref: Street View George W. Bush Hwy Aug 2024 (5.60892,-0.23997 h355):
  // a grey-beige stone front with a tall arched window of blue glass, a square tower to its west with a white cross, a
  // white hall behind. (Open Buildings' 28.8 m is the tower's top.)
  {
    id: 'w633108239', name: 'Assemblies of God, Liberty Centre', floors: 3, groundH: 5.0, floorH: 4.2,
    skin: [{ skin: { kind: 'solid', wall: '#b4aa98', finish: 'stone', panel: [1.2, 0.6], joint: '#9d9483' } }],
    parts: [
      // the arched window: blue glass in the middle of the front, a stone surround
      { anchor: { side: { facing: 170 }, at: 0.5, w: 9, d: 0.5, out: 0.2 }, floors: [0, 2],
        skin: [{ skin: { kind: 'curtain', module: 1.0, mullion: '#d8dcdf', glass: { tint: '#2f6fb4', refl: 0.5, lit: 'always' } } }], roof: { parapet: 0 } },
      // the tower with the cross
      { anchor: { side: { facing: 170 }, at: 0.1, w: 6, d: 6, out: 0.4 }, floors: [0, 4], floorH: 4.2,
        skin: [{ skin: { kind: 'solid', wall: '#7f7a70', finish: 'stone', panel: [1.2, 0.6], joint: '#6c675e' } }], roof: { parapet: 0.6, coping: '#efeee9' } },
    ],
    blades: [{ side: { facing: 170 }, at: 0.1, floors: [3, 4], w: 0.6, d: 0.6, colour: '#f4f4f1' }],
    roof: { parapet: 1.0, coping: '#efeee9' },
  },
  // Akro-Gate Towers (OSM's name; Street View shows the louvred building as the western of the pair), Achimota. ref:
  // Street View George W. Bush Hwy Aug 2024 (5.60875,-0.24112 h0): to the west, four storeys of tan render banded with
  // vertical louvre fins over glass shopfronts under a red canopy (the bank's sign left out); to the east, four beige
  // storeys with punched windows over the same canopy.
  {
    id: 'w633139380', floors: 4, groundH: 4.2, floorH: 3.4,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#4d5258', glass: { tint: '#3d5566', refl: 0.35, lit: 'always' } } },
      { skin: { kind: 'curtain', module: 0.9, mullion: '#c9b48e', mullionW: 0.14, glass: { tint: '#2f3a40', refl: 0.35 }, fins: { every: 1, depth: 0.5, w: 0.14, colour: '#cdb894' }, spandrel: { h: 1.4, colour: '#c8b089' } } },
    ],
    ground: { canopies: [{ sides: { facing: 175 }, depth: 2.2, h: 4.0, t: 0.6, colour: '#c8302c' }] },
    roof: { parapet: 1.2, coping: '#b9a27c' },
  },
  {
    id: 'w633139379', name: 'Akro-Gate Towers', floors: 4, groundH: 4.2, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#4d5258', glass: { tint: '#3d5566', refl: 0.35, lit: 'always' } } },
      { skin: punched('#d9c6a3', 3.0, [1.5, 1.4], OFFICE, '#5a4f45') },
    ],
    ground: { canopies: [{ sides: { facing: 175 }, depth: 2.0, h: 4.0, t: 0.5, colour: '#c8302c' }] },
    roof: { parapet: 1.0, coping: '#c7b48f' },
  },
  // Kwashieman: a four-storey market block on the highway (the shops' signs and the billboard left out). ref: Street
  // View George W. Bush Hwy Aug 2024 (5.60618,-0.24995 h157): beige render, galleries with railings along the front on
  // the upper floors, small blue-framed windows, open shopfronts and a passage on the ground; its green two-storey
  // neighbour to the west with white window surrounds over shops.
  {
    id: 'ob@-3289.7,-480.9', floors: 4, groundH: 4.2, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#55595e', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } },
      { skin: punched('#c9b48e', 3.0, [1.2, 1.2], OFFICE, '#3a64a8') },
    ],
    balconies: [{ sides: { facing: 337 }, floors: [1, 3], every: 1, w: 1, depth: 1.4, slab: '#cbb994', rail: 'bars', railColour: '#5b5f63' }],
    roof: { parapet: 1.2, coping: '#bba680' },
  },
  {
    id: 'ob@-3316.8,-467.9', floors: 2, groundH: 3.8, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.6, mullion: '#4f5357', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } },
      { skin: punched('#2f8a4e', 2.8, [1.2, 1.3], OFFICE, '#e9e9e4', { surround: { w: 0.2, d: 0.06, colour: '#f1f1ec' } }) },
    ],
    roof: { parapet: 0.8, coping: '#f1f1ec' },
  },
  // Kwashieman, north of the highway: a five-storey block still under scaffolding in Aug 2024, built here as finished.
  // ref: Street View (5.60086,-0.26065 h170): a grey frame infilled with warm stone-pattern tiles, arched windows with
  // yellow surrounds (square-headed here), yellow vertical strips, a yellow roof edge.
  {
    id: 'ob@-4487.2,-1049.5', floors: 5, groundH: 3.8, floorH: 3.4,
    skin: [{ skin: punched('#9d8a76', 3.6, [1.4, 2.0], OFFICE, '#7b7f84', { finish: 'tile', surround: { w: 0.14, d: 0.06, colour: '#d6b52a' }, ledge: { d: 0.12, h: 0.45, colour: '#86898c' } }) }],
    blades: [
      { side: { facing: 350 }, at: 0.36, floors: [1, 4], w: 0.6, d: 0.12, colour: '#d6b52a' },
      { side: { facing: 350 }, at: 0.64, floors: [1, 4], w: 0.6, d: 0.12, colour: '#d6b52a' },
    ],
    roof: { parapet: 1.0, coping: '#d6b52a' },
  },
  // ---------------------------------------------------------------------------------------------- Kwashieman to Mallam
  // West of Kwashieman the westbound carriageway has only 2016 Street View, but the eastbound one has Aug/Sept 2024:
  // everything below is from those panos (each given). Pitched-roof blocks of two and three storeys go through the
  // procedural kernel with the roof, colours and height seen (`pitched`).
  // Kwashieman, south side: four storeys of blue glass in a blue-grey frame, the east end grey panels with windows,
  // open ground floor. ref: Street View N1 Aug 2024 (5.60502,-0.25279 h345).
  {
    id: 'ob@-3646.4,-522.2', floors: 4, groundH: 4.2, floorH: 3.6,
    skin: [{ skin: { kind: 'curtain', module: 1.6, mullion: '#5d6f86', mullionW: 0.12, glass: { tint: '#2d5fa8', refl: 0.5 }, spandrel: { h: 0.5, colour: '#6f7f93' } } }],
    parts: [{ anchor: { side: { facing: 105 }, at: 0.35, w: 8, d: 6, out: 0.2 }, floors: [0, 3],
      skin: [{ skin: punched('#8d949b', 3.5, [1.3, 1.6], { tint: '#2d5fa8', refl: 0.45 }, '#d9dde0', { finish: 'acp' }) }], roof: { parapet: 1.0, coping: '#8d949b' } }],
    roof: { parapet: 1.0, coping: '#5d6f86' },
  },
  // Famous Hotel: three teal storeys over open shops, two wide blue windows a floor on the front (its rooftop sign
  // left out). ref: Street View N1 Aug 2024 (5.60463,-0.25375 h24).
  {
    id: 'ob@-3712.4,-540.5', name: 'Famous Hotel', floors: 4, groundH: 4.0, floorH: 3.5,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#55595e', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } },
      { skin: punched('#2f8f86', 4.6, [2.6, 1.6], { tint: '#3f6fb8', refl: 0.45 }, '#eef0ee', { lights: 3 }) },
    ],
    roof: { parapet: 1.0, coping: '#2a7f77' },
  },
  // Across the highway from it: three storeys of galleries with railings over green-columned shops, the top storey a
  // bare frame; a green three-storey house with a gable roof; a beige block, unfinished, under a hip roof. ref: as above
  // (h150-h190).
  {
    id: 'ob@-3711.0,-643.1', floors: 4, groundH: 4.0, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: { kind: 'frame', frame: '#4f9a5e', module: 4.0, colW: 0.5, colD: 0.2, slabH: 0.4, slabD: 0.1, recess: 0.6, infill: { kind: 'curtain', module: 2.0, mullion: '#4f5357', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } } },
      { floors: [1, 2], skin: punched('#bdb5a6', 3.0, [1.2, 1.3], OFFICE, '#e9e9e4') },
      { floors: [3, 3], skin: { kind: 'frame', frame: '#a39d91', finish: 'concrete', module: 4.0, colW: 0.45, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 4.0, infill: { kind: 'solid', wall: '#6a655d', finish: 'concrete' } } },
    ],
    balconies: [{ sides: { facing: 331 }, floors: [1, 2], every: 1, w: 1, depth: 1.5, slab: '#b9b1a2', rail: 'bars', railColour: '#5b5f63' }],
    roof: { parapet: 0, deck: '#8d887f' },
  },
  pitched('ob@-3722.7,-679.9', 3, '#4da35a', '#7a4a36', { roof: 'gable' }),
  pitched('ob@-3748.5,-655.2', 3, '#d8cbb0', '#66756c'),
  // Hotel De Kofcee: two storeys of shops, pale green-grey with green windows above, a low hip roof. ref: Street View
  // N1 Aug 2024 (5.60359,-0.25661 h338).
  { ...pitched('w276971956', 2, '#a9c2ae', '#7d5b48', { pitch: 0.2 }), id: 'w276971956', name: 'Hotel De Kofcee' },
  // Kata Hostel: five storeys of dun render, galleries with brown parapets along every upper floor, blue-grey walls
  // behind them, a stair shaft of perforated brick-red blocks, an arcade on the ground floor. ref: Street View N1 Aug
  // 2024 (5.60204,-0.25955 h327).
  {
    id: 'w310082431', name: 'Kata Hostel', floors: 5, groundH: 3.8, floorH: 3.0,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 3.2, mullion: '#4f5357', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } },
      { skin: punched('#9fa7ae', 3.2, [1.0, 1.2], DARK, '#ecebe6') },
    ],
    balconies: [{ sides: { facing: 147 }, floors: [1, 4], every: 1, w: 1, depth: 1.6, slab: '#7a6553', rail: 'solid', railColour: '#7d6856' }],
    parts: [{ anchor: { side: { facing: 147 }, at: 0.62, w: 4.5, d: 3, out: 1.8 }, floors: [0, 4],
      skin: [{ skin: { kind: 'solid', wall: '#9a5b43', finish: 'brick' } }], roof: { parapet: 0.8, coping: '#8a5a44' } }],
    ground: { arcade: [{ sides: { facing: 147 }, floors: 1, module: 3.6, depth: 1.8, colW: 0.5, colour: '#7d6856', arch: true }] },
    roof: { parapet: 1.0, coping: '#7d6856' },
  },
  // Sakaman: four storeys of charcoal render with a red band at every floor over grouped dark windows, red fascia over
  // the shops, a low grey roof; its salmon neighbour under a tile hip roof. ref: Street View N1 Aug 2024 (5.59802,-0.26384
  // h315, h295).
  {
    id: 'ob@-4898.2,-1288.6', floors: 4, groundH: 4.0, floorH: 3.4,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#4f5357', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } },
      { skin: punched('#62656a', 3.0, [2.2, 1.4], DARK, '#7a7d82', { lights: 4, ledge: { d: 0.08, h: 0.9, colour: '#b8323a' } }) },
    ],
    ground: { canopies: [{ sides: { facing: 131 }, depth: 1.2, h: 3.8, t: 0.6, colour: '#b8323a' }] },
    roof: { parapet: 1.0, coping: '#5d5f63' },
  },
  pitched('ob@-4908.2,-1311.6', 3, '#e9a77d', '#a5553a', { roofMat: 'tile', pitch: 0.4 }),
  // Across the highway at the junction: a red three-storey block with balconies and white-framed windows under a beige
  // top band, a pink-mauve block and a yellow one under hip roofs. ref: Street View N1 Aug 2024 (5.59795,-0.26389 h100-h150).
  {
    id: 'w1454029835', floors: 3, groundH: 3.8, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#4f5357', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } },
      { skin: punched('#a8443a', 3.0, [1.3, 1.4], OFFICE, '#f2f1ec') },
    ],
    balconies: [{ sides: { facing: 300 }, floors: [1, 2], every: 2, w: 1, depth: 1.2, slab: '#a8443a', rail: 'bars', railColour: '#3f4246' }],
    roof: { parapet: 1.2, coping: '#d9cba8' },
  },
  pitched('ob@-4831.6,-1387.3', 3, '#c98a7f', '#7a4a36', { roofMat: 'tile', pitch: 0.4 }),
  pitched('ob@-4775.7,-1338.9', 3, '#e9c75a', '#7a4a36'),
  // An unfinished institutional block of three storeys in bare blocks under a maroon sheet roof with three front gables.
  // ref: Street View N1 Aug 2024 (5.59567,-0.26553 h306).
  pitched('ob@-5095.8,-1534.9', 3, '#9c9a94', '#8a3a3a', { wallMat: 'block', pitch: 0.35 }),
  // Odorkor: three storeys, white render over shops, a glass shopfront floor under a band, the top storey bare blocks
  // under a sheet roof on posts. ref: Street View N1 Aug 2024 (5.59054,-0.26920 h110).
  {
    id: 'ob@-5413.3,-2173.8', floors: 3, groundH: 3.8, floorH: 3.4,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#4f5357', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } },
      { floors: [1, 1], skin: { kind: 'curtain', module: 1.5, mullion: '#eeeeea', glass: { tint: '#4a6070', refl: 0.4 }, spandrel: { h: 0.9, colour: '#5d4f86' } } },
      { floors: [2, 2], skin: punched('#8e8a82', 3.0, [1.2, 1.2], DARK, '#6a655d', { finish: 'concrete' }) },
    ],
    roof: { parapet: 0.3, canopy: { overhang: 0.8, t: 0.15, colour: '#8f9190', h: 2.2 } },
  },
  // Been-To Complex: three storeys, pink, green balcony fronts and green glass, a red roof edge. ref: Street View N1 Aug
  // 2024 (5.58733,-0.27152 h323).
  {
    id: 'w657940510', name: 'Been-To Complex', floors: 3, groundH: 3.6, floorH: 3.2,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#4f5357', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } },
      { skin: punched('#e3a9b5', 3.0, [1.4, 1.4], { tint: '#3f7a5a', refl: 0.4 }, '#4f9a5e') },
    ],
    balconies: [{ sides: { facing: 150 }, floors: [1, 2], every: 2, w: 1, depth: 1.2, slab: '#e3a9b5', rail: 'solid', railColour: '#58a86a' }],
    roof: { parapet: 0.9, coping: '#b8423a' },
  },
  // Across from it: a bare frame of three storeys with a hip roof already on it, and a beige galleried block. ref: as
  // above (h149, h166).
  frame('ob@-5679.3,-2562.9', 3),
  {
    id: 'ob@-5675.0,-2589.5', floors: 3, groundH: 3.6, floorH: 3.2,
    skin: [{ skin: punched('#d9c497', 3.0, [1.2, 1.3], OFFICE, '#ecebe6') }],
    balconies: [{ sides: { facing: 346 }, floors: [1, 2], every: 1, w: 1, depth: 1.4, slab: '#d4bf92', rail: 'bars', railColour: '#5b5f63' }],
    roof: { parapet: 1.0, coping: '#cdb98c' },
  },
  // Awoshie: four storeys clad in brick-brown tiles, white-framed windows, balconies with grey rails, a louvred top
  // storey and a brick corner tower. ref: Street View N1 Aug 2024 (5.58383,-0.27445 h317).
  {
    id: 'ob@-6062.8,-2861.9', floors: 5, groundH: 3.6, floorH: 3.0,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#4f5357', glass: { tint: '#3b4249', refl: 0.25, lit: 'always' } } },
      { floors: [4, 4], skin: { kind: 'solid', wall: '#6e4a37', finish: 'louvre' } },
      { skin: punched('#a0674a', 3.0, [1.2, 1.3], DARK, '#f2f2ee', { finish: 'brick' }) },
    ],
    balconies: [{ sides: { facing: 137 }, floors: [1, 3], every: 2, w: 1, depth: 1.2, slab: '#9b9187', rail: 'bars', railColour: '#6b7075' }],
    parts: [{ anchor: { side: { facing: 137 }, at: 0.93, w: 4, d: 4, out: 0.3 }, floors: [0, 4],
      skin: [{ skin: punched('#8f5a40', 2.0, [0.9, 1.2], DARK, '#f2f2ee', { finish: 'brick' }) }], roof: { parapet: 0.8, coping: '#7d4f3a' } }],
    roof: { parapet: 0.8, coping: '#6e4a37' },
  },
  // Victory Bible Church International, Awoshie: the hall in sandstone tiles under a band of dark slate panels (wavy in
  // the original), a taller block beside it with a dark top storey and a projecting roof, a grey bay with white-framed
  // windows (the sign and cross left out). ref: Street View N1 Aug 2024 (5.58493,-0.27363 h310).
  {
    id: 'w615840843', name: 'Victory Bible Church International', floors: 2, groundH: 5.0, floorH: 4.5,
    skin: [{ skin: punched('#d2b49a', 4.0, [2.4, 1.2], DARK, '#e9e9e4', { finish: 'stone' }) }],
    roof: { parapet: 0, crown: { h: 4.0, skin: { kind: 'solid', wall: '#4c545e', finish: 'acp' } } },
  },
  {
    id: 'w615840837', floors: 4, groundH: 4.5, floorH: 3.6,
    skin: [
      { floors: [3, 3], skin: { kind: 'ribbon', band: '#4a5260', finish: 'acp', glassH: 1.6, sill: 1.0, module: 1.8, mullion: '#2f353b', glass: DARK } },
      { skin: punched('#d2b49a', 3.2, [1.5, 1.4], DARK, '#e9e9e4', { finish: 'stone' }) },
    ],
    roof: { parapet: 0.3, canopy: { overhang: 1.2, t: 0.3, colour: '#5a626b' } },
  },
  {
    id: 'w615840838', floors: 2, groundH: 3.6, floorH: 3.4,
    skin: [{ skin: punched('#55606e', 3.0, [1.2, 1.4], DARK, '#f4f4f0', { finish: 'acp', surround: { w: 0.2, d: 0.08, colour: '#f4f4f0' } }) }],
    roof: { parapet: 1.0, coping: '#55606e' },
  },
  // Mallam: an L of four storeys, cream with orange pilasters and coping, dark stone-clad stair towers, recessed
  // balconies, a band of windows over roller-shuttered shops (the tenants' signs left out). ref: Street View George
  // Bush Hwy Aug 2024 (5.57316,-0.28367 h307).
  ...['ob@-7076.5,-4059.2', 'ob@-7067.2,-4035.8'].map((id): HeroSpec => ({
    id, floors: 4, groundH: 4.0, floorH: 3.5,
    skin: [
      { floors: [0, 0], skin: { kind: 'solid', wall: '#9a9ea3', finish: 'ribbed' } },
      { floors: [1, 1], skin: { kind: 'ribbon', band: '#efe6d6', glassH: 1.8, sill: 0.9, module: 1.5, mullion: '#d9dcde', glass: { tint: '#5d7f95', refl: 0.45 } } },
      { skin: punched('#efe6d6', 3.2, [1.4, 1.4], OFFICE, '#f4f4f0') },
    ],
    balconies: [{ sides: { facing: 127 }, floors: [2, 3], every: 3, w: 1, depth: 0.2, slab: '#efe6d6', rail: 'solid', railColour: '#efe6d6' }],
    parts: [{ anchor: { side: { facing: 127 }, at: 0.3, w: 3.5, d: 3.5, out: 0.3 }, floors: [0, 3],
      skin: [{ skin: { kind: 'solid', wall: '#5d5a57', finish: 'stone', panel: [0.6, 0.3], joint: '#4a4744' } }], roof: { parapet: 1.0, coping: '#d9682f' } }],
    blades: [0.12, 0.55, 0.8].map((at) => ({ side: { facing: 127 }, at, floors: [1, 3] as [number, number], w: 0.5, d: 0.25, colour: '#d9682f' })),
    roof: { parapet: 1.0, coping: '#d9682f' },
  })),
  // Mallam bus stop: three storeys of sand-coloured tiles with blue-framed windows under a low blue-green sheet roof.
  // ref: Street View Sept 2024 (5.56868,-0.28720 h311).
  pitched('w666131927', 3, '#d6c29c', '#4f7f86', { pitch: 0.2 }),
  // South of Mallam Junction: a salmon block of galleries under a tile hip roof, and a cream-yellow one under a green
  // sheet roof. ref: Street View Sept 2024 (5.56688,-0.28829 h106).
  pitched('w594130414', 3, '#e1a98a', '#b5532f', { roofMat: 'tile', pitch: 0.4 }),
  pitched('w594130412', 3, '#ecd99a', '#4f8a5a'),
  pitched('w594130416', 3, '#ecd99a', '#4f8a5a'),
];

const area: HeroArea = { id: 'n1', name: 'N1, George Walker Bush Highway', bounds: [-7700, -4900, 4600, 1500], specs };
export default area;
