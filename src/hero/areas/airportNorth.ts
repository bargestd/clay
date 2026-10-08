// Airport City north to the Tetteh Quarshie Interchange (M5 Track B, street 1 continued; scope extended 8 Oct 2026):
// the Liberation Road frontage from the Airport roundabout to the interchange, and the buildings around the interchange.
// Inventory and map: docs/hero/airport-north/; reference notes: docs/hero/airport-north/notes.md.
import type { Glass, HeroArea, HeroSpec, MosaicSkin, Part, Side } from '../types';

const SKIP = (id: string, why: string): HeroSpec => ({ id, name: why, skip: true, floors: 1, skin: [] });

const RES_GLASS: Glass = { tint: '#4c5f6b', refl: 0.35, lit: 'busy', roomPanes: 2 };

// Villagio Vista's panel mosaics (Street View Liberation Rd 5.61950,-0.17620 h295, Sept 2024)
const VILLAGIO_YELLOW: MosaicSkin = {
  kind: 'mosaic', module: 1.2, rows: 1, stagger: true, finish: 'acp',
  colours: ['#c9a93a', '#b5952c', '#8f8a3c', '#d8c46a', '#c9a93a', '#b8a24a', '#9c8f3e', '#d8c46a', '#e6e2d4'],
  windows: { every: 4, stagger: true, w: 0.9, h: 1.5, sill: 0.8, frame: '#2e2e2c', glass: { tint: '#2f3a40', refl: 0.3, lit: 'busy' } },
};
const VILLAGIO_RED: MosaicSkin = {
  kind: 'mosaic', module: 1.2, rows: 1, stagger: true, finish: 'acp',
  colours: ['#a8322a', '#c4462c', '#8a2622', '#a8322a', '#c86a2e', '#7c2520', '#d9a43a'],
  windows: { every: 4, stagger: true, w: 0.9, h: 1.5, sill: 0.8, frame: '#2e2e2c', glass: { tint: '#2f3a40', refl: 0.3, lit: 'busy' } },
};

// Accra Mall's entrance towers: a steel and glass frame, louvred above, under a wide dark canopy
const mallEntrance = (side: Side, at: number): Part => ({
  anchor: { side, at, w: 12, d: 6, out: 1.5 }, floors: [0, 1], floorH: 7,
  skin: [{ floors: [0, 1], skin: { kind: 'frame', frame: '#7d8287', finish: 'metal', module: 4, colW: 0.35, colD: 0.2, slabH: 0.5, slabD: 0.2, recess: 0.6,
    infill: { kind: 'curtain', module: 2, mullion: '#3e4246', glass: { tint: '#8fa3ab', refl: 0.2, lit: 'always' } } } }],
  roof: { parapet: 0.4, canopy: { overhang: 3.5, t: 0.5, rise: 0.8, colour: '#4e5256', h: 0.6 } },
});

const specs: HeroSpec[] = [
  // #3 KASS Towers. ref: Street View Liberation Rd 5.60900,-0.17680 h333 fov 22, Aug 2024 (a billboard names it).
  // Rounded white balcony bands wrap the tower; a glazed core strip on the east face rises past the roof.
  {
    id: 'w448285307', name: 'KASS Towers', floors: 18, groundH: 5, floorH: 3.3, round: 16,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#3e4246', glass: { tint: '#8fa3ab', refl: 0.18, lit: 'always' } } },
      { skin: { kind: 'curtain', module: 1.8, mullion: '#5a6168', mullionW: 0.06, glass: RES_GLASS } },
    ],
    balconies: [{ sides: 'all', floors: [1, 17], every: 1, w: 1, depth: 1.6, slab: '#f1f0ec', rail: 'solid', railColour: '#f3f2ee' }],
    parts: [
      { anchor: { side: 'E', at: 0.55, w: 9, d: 7, out: 1.8 }, floors: [0, 18],
        skin: [{ floors: [0, 40], skin: { kind: 'curtain', module: 1.5, mullion: '#4c5a66', glass: { tint: '#5b7586', refl: 0.5, rooms: false } } }],
        roof: { parapet: 0, crown: { h: 3.5, skin: { kind: 'frame', frame: '#e8e8e6', module: 3, colW: 0.3, colD: 0.1, slabH: 0.4, slabD: 0.1, infill: { kind: 'solid', wall: '#3d4247' } } } } },
    ],
    roof: { parapet: 1.2, coping: '#f1f0ec', plant: [{ w: 10, d: 7, h: 3.2 }] },
  },

  // #4 the 16-17 storey slab west of Liberation Rd (unnamed in OSM). ref: Street View 5.61240,-0.17600 h322, Aug 2024.
  // White panels with a grid of punched windows on the long faces, orange-edged balcony stacks on the ends, a louvred crown.
  {
    id: 'w1079098324', name: 'Liberation Rd residential slab', floors: 17, groundH: 5, floorH: 3.2,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.6, mullion: '#3e4246', glass: { tint: '#8fa3ab', refl: 0.18, lit: 'always' } } },
      { sides: 'E', skin: { kind: 'curtain', module: 1.8, mullion: '#8a8f94', glass: RES_GLASS } },
      { sides: 'W', skin: { kind: 'curtain', module: 1.8, mullion: '#8a8f94', glass: RES_GLASS } },
      { skin: { kind: 'punched', wall: '#e9e9e6', finish: 'acp', module: 2.6, win: [1.5, 1.6], sill: 0.85, reveal: 0.12, frame: '#7d8287', glass: RES_GLASS, sillBox: false } },
    ],
    balconies: [
      { sides: 'E', floors: [1, 16], every: 1, w: 1, depth: 1.5, slab: '#e3803a', rail: 'glass', railColour: '#d6d9db' },
      { sides: 'W', floors: [1, 16], every: 1, w: 1, depth: 1.5, slab: '#e3803a', rail: 'glass', railColour: '#d6d9db' },
    ],
    roof: { parapet: 1.0, crown: { h: 3.2, skin: { kind: 'solid', wall: '#e9e9e6', finish: 'louvre' } }, plant: [{ w: 12, d: 6, h: 3 }] },
  },

  // #14 Mirage. ref: Street View 5.61240,-0.17600 h280 (behind trees), Aug 2024: stacked rounded balconies, beige and brown.
  {
    id: 'w1245608370', name: 'Mirage Residence', floors: 11, groundH: 4.5, floorH: 3.2, round: 9,
    skin: [{ skin: { kind: 'punched', wall: '#d8c4a4', finish: 'render', module: 2.8, win: [2.0, 2.2], sill: 0.4, reveal: 0.15, frame: '#5a4a3c', glass: RES_GLASS } }],
    balconies: [{ sides: 'all', floors: [1, 10], every: 1, w: 1, depth: 1.5, slab: '#8c6a4c', rail: 'solid', railColour: '#7a5a40' }],
    roof: { parapet: 1.1, coping: '#8c6a4c' },
  },

  // #5 Villagio Vista, the yellow tower, with #7 (its western piece in OSM, "Sky Bar 25"). ref: Street View Liberation Rd
  // 5.61950,-0.17620 h295 fov 30, Sept 2024; satellite (rooftop pools). About 25 floors; a six-storey box cantilevers off
  // the north-east end near the top.
  {
    id: 'w1133326040', name: 'Villagio Vista, yellow tower', floors: 25, groundH: 4.5, floorH: 3.05,
    skin: [{ floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#3e4246', glass: { tint: '#8fa3ab', refl: 0.18, lit: 'always' } } }, { skin: VILLAGIO_YELLOW }],
    parts: [{ anchor: { side: 'NE', at: 0.4, w: 15, d: 9, out: 6 }, floors: [17, 22], skin: [{ skin: VILLAGIO_YELLOW }], roof: { parapet: 1.0 } }],
    roof: { parapet: 1.3, deck: '#5f8fa8', plant: [{ w: 8, d: 6, h: 3.2, at: [-10, 0] }] },
  },
  {
    id: 'p608141166', name: 'Villagio Vista, yellow tower (west piece)', floors: 25, groundH: 4.5, floorH: 3.05,
    skin: [{ floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#3e4246', glass: { tint: '#8fa3ab', refl: 0.18, lit: 'always' } } }, { skin: VILLAGIO_YELLOW }],
    roof: { parapet: 1.3 },
  },
  // #12 Villagio Vista, the red tower. Same refs. About 16 floors; a white band of floors cantilevers off the south-west side.
  {
    id: 'w608141164', name: 'Villagio Vista, red tower', floors: 16, groundH: 4.5, floorH: 3.05,
    skin: [{ floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#3e4246', glass: { tint: '#8fa3ab', refl: 0.18, lit: 'always' } } }, { skin: VILLAGIO_RED }],
    parts: [{ anchor: { side: 'SW', at: 0.5, w: 16, d: 6, out: 4 }, floors: [5, 7],
      skin: [{ skin: { kind: 'ribbon', band: '#f1f0ec', finish: 'render', glassH: 1.8, sill: 1.0, module: 1.8, mullion: '#5a6168', glass: RES_GLASS, bandD: 0.2 } }], roof: { parapet: 1.0 } }],
    roof: { parapet: 1.3, deck: '#5f8fa8' },
  },
  SKIP('ob@4662.2,1101.5', 'sliver over the red Villagio tower (Open Buildings)'),
  SKIP('w608141163', 'sliver beside the red Villagio tower'),

  // #34 African Regent Hotel. ref: Street View Liberation Rd 5.61906,-0.17628 h260, Sept 2024: salmon render, stepped
  // blocks, stair towers rising above the roof, small windows.
  {
    id: 'w512899518', name: 'African Regent Hotel', floors: 5, groundH: 4.2, floorH: 3.3,
    skin: [{ skin: { kind: 'punched', wall: '#e3b49c', finish: 'render', module: 3.4, win: [1.4, 1.5], sill: 0.9, reveal: 0.2, frame: '#6a4636', glass: { tint: '#3a4a52', refl: 0.3, lit: 'busy' }, lights: 2 } }],
    parts: [
      { anchor: { side: 'W', at: 0.3, w: 6, d: 6, out: 0.4 }, floors: [0, 6], skin: [{ floors: [0, 40], skin: { kind: 'punched', wall: '#e3b49c', finish: 'render', module: 3, win: [0.9, 1.2], sill: 1.2, reveal: 0.2, frame: '#6a4636', glass: { tint: '#3a4a52', refl: 0.3 } } }], roof: { parapet: 0.9, coping: '#c9967e' } },
      { anchor: { side: 'S', at: 0.7, w: 6, d: 6, out: 0.4 }, floors: [0, 6], skin: [{ floors: [0, 40], skin: { kind: 'punched', wall: '#e3b49c', finish: 'render', module: 3, win: [0.9, 1.2], sill: 1.2, reveal: 0.2, frame: '#6a4636', glass: { tint: '#3a4a52', refl: 0.3 } } }], roof: { parapet: 0.9, coping: '#c9967e', mast: { h: 6 } } },
    ],
    roof: { parapet: 1.0, coping: '#c9967e' },
  },

  // #59 Accra Mall (relation). ref: Commons "Accra Mall Entrance Panorama.jpg" (looked at only). One tall storey of
  // mustard-tan render, grey metal fascias on angled struts, entrance towers with louvred tops and wide dark canopies,
  // dark red stone piers at the doors.
  {
    id: 'r8418096', name: 'Accra Mall', floors: 1, groundH: 9,
    skin: [{ skin: { kind: 'solid', wall: '#d6b46e', finish: 'render' } }],
    parts: [mallEntrance('W', 0.5), mallEntrance('SW', 0.5), mallEntrance('S', 0.35)],
    ground: { canopies: [
      { sides: 'W', depth: 3, h: 4.5, t: 0.35, colour: '#8d9297' },
      { sides: 'SW', depth: 3, h: 4.5, t: 0.35, colour: '#8d9297' },
    ] },
    roof: { parapet: 1.4, coping: '#8d9297', deck: '#a9a59c', plant: [{ w: 14, d: 8, h: 2.5 }, { w: 10, d: 8, h: 2.5, at: [40, 10] }, { w: 10, d: 8, h: 2.5, at: [-45, -10] }] },
  },

  // #1 and #8: the towers north-east of the interchange. ref: Street View interchange ramp 5.62470,-0.17560 h48 fov 30,
  // Aug 2024. #1: about 20 floors of white balcony bands and grey glass, a railed roof terrace. #8: a long slab whose
  // floors step out towards the north-west one after another, so the whole building leans (towards #1 in the view).
  {
    id: 'w1124774602', name: 'Residential tower (Tetteh Quarshie north)', floors: 21, groundH: 5, floorH: 3.3,
    skin: [{ skin: { kind: 'ribbon', band: '#f2f2f0', finish: 'render', glassH: 2.2, sill: 0.5, module: 1.8, mullion: '#6b7278', glass: RES_GLASS, bandD: 1.2 } }],
    roof: { parapet: 1.2, coping: '#f1f0ec' },
  },
  {
    id: 'w1124774603', name: 'Leaning residential slab (Tetteh Quarshie north)', floors: 16, groundH: 5, floorH: 3.3,
    tiers: Array.from({ length: 16 }, (_, k) => ({ floors: [k, k] as [number, number], shift: { side: 'NW' as const, d: Math.max(0, k - 2) * 0.75 } })),
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#3e4246', glass: { tint: '#8fa3ab', refl: 0.18, lit: 'always' } } },
      { skin: { kind: 'ribbon', band: '#f2f2f0', finish: 'render', glassH: 2.3, sill: 0.4, module: 1.8, mullion: '#6b7278', glass: RES_GLASS, bandD: 0.6 } },
    ],
    roof: { parapet: 1.2, coping: '#f2f2f0' },
  },
  // #6 the dark glass tower beside them (same view, left edge). Low confidence.
  {
    id: 'w444487591', name: 'Dark glass tower (Tetteh Quarshie north)', floors: 15, groundH: 5, floorH: 3.4,
    skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#2b2f33', glass: { tint: '#222a30', refl: 0.5 } } }],
    roof: { parapet: 1.3, coping: '#2b2f33' },
  },

  // #38 Fidelity Bank. ref: Street View Liberation Rd 5.61330,-0.17595 h265, Aug 2024: orange aluminium frames, blue glass.
  {
    id: 'w1452351681', name: 'Fidelity Bank', floors: 4, groundH: 5, floorH: 3.8,
    skin: [{ skin: { kind: 'frame', frame: '#e0672a', finish: 'acp', module: 3.4, colW: 0.45, colD: 0.35, slabH: 0.8, slabD: 0.35,
      infill: { kind: 'curtain', module: 1.7, mullion: '#2d4a6a', glass: { tint: '#2c63a6', refl: 0.55 } } } }],
    roof: { parapet: 1.3, coping: '#e0672a' },
  },
  // Premier Place apartments: the cluster of small blocks beside the 60 m slab. ref: same view (right): six storeys of
  // white and dark grey render with red panels, balconies with glass rails. Heights from the view, not the raster.
  ...(['w1079098326', 'w1079098325', 'w1079098327', 'w1079098332', 'w1079098333', 'w1079098329', 'w1079098328', 'w1079098331', 'w1079098330'] as const)
    .map((id, k): HeroSpec => ({
      id, name: 'Premier Place apartments', floors: [7, 7, 6, 6, 6, 6, 5, 5, 4][k], groundH: 3.8, floorH: 3.1,
      skin: [
        { sides: k % 3 === 0 ? 'S' : 'E', skin: { kind: 'solid', wall: '#c73b3f', finish: 'acp', panel: [1.2, 3.1] } },
        { sides: k % 2 === 0 ? 'N' : 'W', skin: { kind: 'punched', wall: '#4a4d52', finish: 'render', module: 2.8, win: [1.4, 1.5], sill: 0.9, reveal: 0.15, frame: '#2b2d30', glass: RES_GLASS } },
        { skin: { kind: 'punched', wall: '#ecebe8', finish: 'render', module: 3.2, win: [2.0, 2.1], sill: 0.4, reveal: 0.15, frame: '#5f6468', glass: RES_GLASS } },
      ],
      balconies: [{ sides: 'longest', every: 2, w: 1, depth: 1.4, slab: '#ecebe8', rail: 'glass', railColour: '#d8dcde' }],
      roof: { parapet: 1.1 },
    })),

  // Polo Heights: Saddle, Mallet and Chukka blocks (#9, #13, #16). ref: satellite (cream blocks with serrated plans, roof
  // terraces, stair cores); Street View from Liberation Rd only through trees. Medium-low confidence.
  ...([['w490878245', 'Saddle Block', 12], ['w490878243', 'Mallet Block', 11], ['w490878242', 'Chukka Block', 10]] as const).map(([id, name, fl]): HeroSpec => ({
    id, name: `Polo Heights, ${name}`, floors: fl, groundH: 4.5, floorH: 3.2,
    skin: [{ skin: { kind: 'punched', wall: '#e8dfcc', finish: 'render', module: 3.0, win: [1.8, 1.9], sill: 0.6, reveal: 0.15, frame: '#8a8f93', glass: RES_GLASS } }],
    balconies: [{ sides: 'longest', floors: [1, fl - 1], every: 2, w: 1, depth: 1.3, slab: '#efe8d8', rail: 'bars', railColour: '#e9e9e7' }],
    roof: { parapet: 1.1, coping: '#ddd3be', plant: [{ w: 5, d: 5, h: 3.2, colour: '#e3dac6' }] },
  })),
  // #36 the long office block in front of Polo Heights (American Bureau of Shipping, insurers). ref: satellite; trees in
  // Street View. Low confidence.
  {
    id: 'w40650035', name: 'Office block, Liberation Rd (Polo Heights frontage)', floors: 5, groundH: 4.5, floorH: 3.6,
    skin: [{ skin: { kind: 'ribbon', band: '#e4e0d6', finish: 'render', glassH: 1.9, sill: 0.9, module: 1.8, mullion: '#5f6468', glass: { tint: '#3e5363', refl: 0.38 }, bandD: 0.2 } }],
    roof: { parapet: 1.0 },
  },

  // The construction site north of Airport Road between Liberation Rd and the bypass (#10, #17, #18, #21, #24-#27).
  // ref: Street View Airport Bypass 5.60860,-0.17560 h345 fov 45, Aug 2024: low concrete frames going up, four tower
  // cranes. The height raster (26-40 m) is taller than what stood in 2024.
  ...([['ob@4875.6,37.1', 5, true], ['ob@4923.1,76.5', 4, false], ['ob@4959.8,42.4', 4, true], ['ob@4955.6,70.2', 3, false],
    ['ob@4892.3,-38.1', 3, false], ['ob@4864.5,-17.7', 4, true], ['ob@4890.2,-9.8', 3, false], ['ob@4928.8,-51.5', 2, false]] as const)
    .map(([id, fl, crane], k): HeroSpec => ({
      id, name: 'Construction site (north of Airport Rd)', floors: fl, groundH: 4.2, floorH: 3.6,
      skin: [{ floors: [0, 30], skin: { kind: 'frame', frame: '#a39d93', finish: 'concrete', module: 6, colW: 0.5, colD: 0.05, slabH: 0.32, slabD: 0.15, recess: 5,
        infill: { kind: 'solid', wall: '#5e5a54', finish: 'concrete' } } }],
      roof: { parapet: 0, antennas: { n: 6, h: 2.0 } },
      cranes: crane ? [{ at: [4, -3], h: 48 + k * 3, jib: 45, heading: [210, 300, 20][k % 3] }] : undefined,
    })),

  // #33 Aqua Tower with its taller part #22, beside the Villagio towers. ref: satellite only: low confidence.
  {
    id: 'w608141169', name: 'Aqua Tower', floors: 6, groundH: 4.5, floorH: 3.1,
    skin: [{ skin: { kind: 'curtain', module: 1.8, mullion: '#6b7278', glass: { tint: '#3f7d8f', refl: 0.45, lit: 'busy' } } }],
    balconies: [{ sides: 'longest', floors: [1, 5], every: 1, w: 1, depth: 1.4, slab: '#f1f0ec', rail: 'glass', railColour: '#d6dde0' }],
    roof: { parapet: 1.1 },
  },
  {
    id: 'p608141168', name: 'Aqua Tower, upper block', floors: 9, groundH: 4.5, floorH: 3.1,
    skin: [{ skin: { kind: 'curtain', module: 1.8, mullion: '#6b7278', glass: { tint: '#3f7d8f', refl: 0.45, lit: 'busy' } } }],
    balconies: [{ sides: 'longest', floors: [1, 8], every: 1, w: 1, depth: 1.4, slab: '#f1f0ec', rail: 'glass', railColour: '#d6dde0' }],
    roof: { parapet: 1.1, plant: [{ w: 6, d: 5, h: 3 }] },
  },
  // the Villagio podium pieces (#45, #156, #191, #82, #83): low white blocks with glass. Satellite; low confidence.
  ...(['w608141162', 'w1133326039', 'ob@4634.0,1105.1', 'ob@4699.9,1109.1', 'ob@4707.3,1117.1'] as const).map((id): HeroSpec => ({
    id, name: 'Villagio podium', floors: 2, groundH: 4.5, floorH: 3.4,
    skin: [{ floors: [0, 1], skin: { kind: 'ribbon', band: '#f1f0ec', finish: 'render', glassH: 2.4, sill: 0.6, module: 2.2, mullion: '#4b4f53', glass: { tint: '#7d939c', refl: 0.22, lit: 'always' }, bandD: 0.15 } }],
    roof: { parapet: 1.0, deck: '#8b9a7c' },
  })),
];

const area: HeroArea = {
  id: 'airport-north',
  name: 'Airport City north to Tetteh Quarshie',
  bounds: [4357, -639, 5418, 2046],
  specs,
};
export default area;
