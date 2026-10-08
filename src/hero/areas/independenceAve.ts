// Independence Avenue (M5 Track B, street 3): the Octagon to the 37 junction. Inventory, map and reference notes:
// docs/hero/independence-ave/. The distinctive buildings are hand-built models (blender/landmarks/: CalBank, Ecobank,
// Standard Chartered, the Temple; the Octagon, the National Theatre and the World Trade Centre are landmarks); these
// are the authored specs for the rest. "ref" in each comment says what the spec rests on.
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const DARK_GREEN: Glass = { tint: '#2f4a46', refl: 0.4 };
const BLUE_REFL: Glass = { tint: '#2f5f9a', refl: 0.62 };
const OFFICE: Glass = { tint: '#30444f', refl: 0.38 };
const STONE_GREEN: Glass = { tint: '#3c5a52', refl: 0.42 };

const punched = (wall: Hex, module: number, win: [number, number], glass: Glass, frame: Hex = '#4b4f53', extra = {}) =>
  ({ kind: 'punched' as const, wall, finish: 'render' as const, module, win, sill: 0.9, reveal: 0.16, frame, glass, ...extra });

const specs: HeroSpec[] = [
  // Accra City Hotel (formerly the Novotel). ref: Street View Barnes Rd Sept 2024 (5.55249,-0.20381 h7; 5.55275,-0.20330
  // h300). A white slab of eight storeys: columns of paired dark windows in bronze frames between white piers, a teal
  // band under the roof, a peach bay in the middle of the south front, rooftop plant.
  {
    id: 'w169866135', name: 'Accra City Hotel', floors: 8, groundH: 4.2, floorH: 3.2,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#6b5a45', glass: { tint: '#3d4a4c', refl: 0.3, lit: 'always' } } },
      { floors: [7, 7], skin: { kind: 'ribbon', band: '#4f9e98', finish: 'acp', glassH: 1.5, sill: 0.9, module: 1.6, mullion: '#6b5a45', glass: DARK_GREEN, bandD: 0.12 } },
      { skin: punched('#efeee9', 3.4, [1.3, 1.5], DARK_GREEN, '#6b5a45', { perModule: 2, lights: 2 }) },
    ],
    parts: [
      { anchor: { side: 'S', at: 0.5, w: 13, d: 1.0, out: 0.4 }, floors: [1, 6],
        skin: [{ skin: punched('#e8b99a', 3.2, [1.4, 1.5], DARK_GREEN, '#6b5a45') }], roof: { parapet: 0.6, coping: '#e8b99a' } },
    ],
    roof: { parapet: 1.0, coping: '#4f9e98', plant: [{ w: 12, d: 7, h: 3.2, colour: '#e9e8e3' }] },
  },

  // Ministry of Roads and Highways. ref: Commons "Ministry of roads and highways ghana.jpg" (Amuzujoe, CC BY-SA 4.0).
  // Five storeys: bays of blue glass curtain in a white frame, a white vertical strip down the middle of the front,
  // a rooftop box.
  {
    id: 'r8406754', name: 'Ministry of Roads and Highways', floors: 5, groundH: 4.5, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: punched('#f2f1ed', 3.6, [2.4, 2.6], OFFICE, '#5a6168') },
      { skin: { kind: 'frame', frame: '#f2f1ed', finish: 'acp', module: 7.2, colW: 0.9, colD: 0.25, slabH: 0.7, slabD: 0.2, recess: 0.3,
        infill: { kind: 'curtain', module: 1.2, mullion: '#9fb0c0', glass: BLUE_REFL, spandrel: { h: 0.9, colour: '#2f5f9a', glass: true } } } },
    ],
    roof: { parapet: 1.1, coping: '#f2f1ed', plant: [{ w: 9, d: 7, h: 3.0, colour: '#f2f1ed' }] },
  },

  // GCB Bank head office, by the National Theatre. ref: Commons "GCB, Accra Street.jpg" (jbdodane, CC BY 2.0); Street
  // View from the National Theatre, Nov 2016. A slab of blue mirror glass, nine storeys, a cream band at the top, its
  // side stepping down; the low blue-glass banking hall in front.
  {
    id: 'w601404739', name: 'GCB Bank head office', floors: 9, groundH: 5.0, floorH: 3.6,
    skin: [
      { floors: [8, 8], skin: { kind: 'solid', wall: '#e6dcc4', finish: 'acp' } },
      { skin: { kind: 'curtain', module: 1.5, mullion: '#3a5f8c', mullionW: 0.05, glass: BLUE_REFL } },
    ],
    roof: { parapet: 1.3, coping: '#e6dcc4', plant: [{ w: 10, d: 6, h: 3.0 }] },
  },
  {
    id: 'w882483759', name: 'GCB Bank head office, stair tower', floors: 7, groundH: 5.0, floorH: 3.6,
    skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#3a5f8c', mullionW: 0.05, glass: BLUE_REFL } }],
    roof: { parapet: 1.0, coping: '#e6dcc4' },
  },

  // ADB House (Agricultural Development Bank), beside the World Trade Centre. ref: Commons "ADB Building.jpg" (public
  // domain): grey granite with an arched entrance and green glass. A ten-storey tower on a five-storey block.
  {
    id: 'p775642518', name: 'ADB House', floors: 10, groundH: 4.8, floorH: 3.6,
    skin: [{ skin: punched('#9b9894', 3.2, [1.6, 1.9], STONE_GREEN, '#3f4a46', { finish: 'stone', ledge: { d: 0.12, h: 0.2, colour: '#8a8783' } }) }],
    roof: { parapet: 1.2, coping: '#8a8783', plant: [{ w: 8, d: 6, h: 3.0, colour: '#9b9894' }] },
  },
  {
    id: 'p775642519', name: 'ADB House', floors: 5, groundH: 4.8, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: punched('#9b9894', 4.0, [2.4, 3.2], STONE_GREEN, '#3f4a46', { finish: 'stone' }) },
      { skin: punched('#9b9894', 3.2, [1.6, 1.9], STONE_GREEN, '#3f4a46', { finish: 'stone' }) },
    ],
    roof: { parapet: 1.0, coping: '#8a8783' },
  },

  // The long sand-coloured slab west of the National Theatre (11 storeys in OSM). ref: Street View Independence Ave
  // Sept 2024 (5.55325,-0.20195 h320, distant): blank end walls, rows of windows along the long sides. Name unknown.
  {
    id: 'w169866119', floors: 11, groundH: 4.2, floorH: 3.5,
    skin: [
      { sides: 'shortest', skin: { kind: 'solid', wall: '#d8cbb0', finish: 'render' } },
      { skin: punched('#d8cbb0', 3.0, [1.6, 1.4], OFFICE, '#5a5248', { lights: 2 }) },
    ],
    roof: { parapet: 1.0, coping: '#cbbd9f', plant: [{ w: 8, d: 6, h: 3.0, colour: '#d8cbb0' }, { w: 8, d: 6, h: 3.0, colour: '#d8cbb0', at: [40, 0] }] },
  },

  // Accra Metropolitan Assembly. ref: satellite and the shipped height (3 storeys); low confidence.
  {
    id: 'w613271739', name: 'Accra Metropolitan Assembly', floors: 3, groundH: 4.0, floorH: 3.6,
    skin: [{ skin: punched('#ece6d6', 3.4, [1.8, 1.6], OFFICE, '#4b4f53', { lights: 2 }) }],
    roof: { parapet: 1.0, coping: '#d9d1bd' },
  },
];

const area: HeroArea = { id: 'independence-ave', name: 'Independence Avenue', bounds: [1450, -6750, 4450, -2050], specs };
export default area;
