// Central Accra: High Street, Makola and the old CBD (M5 Track B, street 5). "ref" in each comment says what the spec
// rests on; signs and brands are left out.
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const DARK: Glass = { tint: '#1f262c', refl: 0.5 };
const stone = (wall: Hex, module: number, win: [number, number], glass: Glass, frame: Hex = '#5b5f63', extra = {}) =>
  ({ kind: 'punched' as const, wall, finish: 'stone' as const, module, win, sill: 0.9, reveal: 0.3, frame, glass, ...extra });

const specs: HeroSpec[] = [
  // Bank of Ghana head office. ref: Commons "Bank of Ghana High Street.jpg" (Natsubee, CC BY-SA 3.0): the tower, twelve
  // storeys (OSM) of glass behind full-height white concrete fins on its long sides, solid beige ends with small square
  // windows; in front of it the annex, white stone panels with grids of glass block, brick-red bands at the top and tall
  // grey steel gates; the satellite for which footprint is which.
  {
    id: 'w775888064', name: 'Bank of Ghana', floors: 12, groundH: 4.5, floorH: 3.5,
    skin: [
      { sides: 'shortest', skin: stone('#d9cdb4', 3.0, [1.0, 1.0], DARK, '#6b6458', { finish: 'render' }) },
      { skin: { kind: 'curtain', module: 1.2, mullion: '#5d656c', glass: { tint: '#2c3d48', refl: 0.45 }, fins: { every: 1, depth: 0.9, w: 0.22, colour: '#e9e7e2' } } },
    ],
    roof: { parapet: 1.4, coping: '#e2ddd2', plant: [{ w: 10, d: 7, h: 3.2, colour: '#d9cdb4' }] },
  },
  {
    id: 'w775929486', name: 'Bank of Ghana annex', floors: 9, groundH: 5.0, floorH: 3.4,
    skin: [
      { floors: [0, 1], skin: { kind: 'solid', wall: '#d6d4cf', finish: 'stone', panel: [1.8, 0.9], joint: '#bdbab3' } },
      { skin: stone('#d6d4cf', 6.0, [3.6, 2.8], { tint: '#b9c7c9', refl: 0.25 }, '#c9cccc', { ledge: { d: 0.1, h: 0.6, colour: '#9c4f3a' } }) },
    ],
    roof: { parapet: 1.2, coping: '#9c4f3a' },
  },
  // Cathedral Church of the Most Holy Trinity (1894), High Street. ref: Commons "Anglican Holy Trinity Cathedral
  // Accra.jpg" (Guido Sohne, CC BY-SA 2.0): warm sandstone rubble walls with dressed quoins, narrow lancet windows, a
  // deep arched recess in the west gable, small gabled bays along the aisles; steep roofs of green-grey shingles (drawn
  // by the kernel over the authored walls). OSM maps it as building parts: the nave and the tower.
  {
    id: 'p775888068', name: 'Holy Trinity Cathedral', floors: 2, groundH: 4.5, floorH: 3.5,
    skin: [{ skin: stone('#b98a5a', 3.2, [0.7, 2.8], DARK, '#7a5a3c', { surround: { w: 0.18, d: 0.08, colour: '#d2b48a' } }) }],
    roof: { parapet: 0 },
    procedural: { roof: 'gable', roofMat: 'tile', roofColour: '#6f8478', wall: '#b98a5a', pitch: 1.0, roofOnly: true },
  },
  {
    id: 'p1443189771', name: 'Holy Trinity Cathedral, tower', floors: 3, groundH: 4.5, floorH: 3.8,
    skin: [{ skin: stone('#b98a5a', 2.4, [0.6, 2.0], DARK, '#7a5a3c', { surround: { w: 0.18, d: 0.08, colour: '#d2b48a' } }) }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'tile', roofColour: '#6f8478', wall: '#b98a5a', pitch: 1.4, roofOnly: true },
  },
];

const area: HeroArea = { id: 'cbd', name: 'Central Accra', bounds: [900, -8200, 2300, -6600], specs };
export default area;
