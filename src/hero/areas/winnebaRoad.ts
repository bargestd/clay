// Winneba Road (N1) from Mallam west through Gbawe and Weija to West Hills Mall (the route streets, Kobina, 15 Oct
// 2026). Inventory: docs/hero/winneba-road/. Street View 2024 on the road, looked at only. Brands, signs and murals
// are left out.
import type { HeroArea, HeroSpec } from '../types';
import { specs as b1 } from './winnebaRoad1';
import { specs as b2 } from './winnebaRoad2';
import { specs as b3 } from './winnebaRoad3';
import { specs as b4 } from './winnebaRoad4';
import { specs as b5 } from './winnebaRoad5';

const mall: HeroSpec[] = [
  // West Hills Mall (2014), Weija, where the route ends: one long block of shops some 400 m end to end, about eleven
  // metres high, behind its car park off the N1. ref: SV Oct 2024 from the N1 (5.54626,-0.34304 h215, far) and SSNIT
  // Road (5.54442,-0.34202 h265, the east end), the satellite looked at only. The car-park front is a row of glazed
  // shopfronts under a dark canopy below a pale panelled band; the east end is clad in beige square tiles with a few
  // white ones scattered, over a grey service wall with dark louvres; a flat pale roof. The anchors' brand boxes and
  // all signs are left out.
  {
    id: 'w444487588', name: 'West Hills Mall', floors: 2, groundH: 5.5, floorH: 5.5,
    skin: [
      { sides: { facing: 13, spread: 60 }, floors: [0, 0], skin: { kind: 'curtain', module: 3.0, mullion: '#45484c', mullionW: 0.1, glass: { tint: '#3d464c', refl: 0.4, lit: 'always' } } },
      { sides: { facing: 13, spread: 60 }, skin: { kind: 'solid', wall: '#d9d3c6', finish: 'acp', panel: [3.0, 2.75], joint: '#b9b2a4' } },
      { floors: [0, 0], skin: { kind: 'punched', wall: '#c4c6c5', finish: 'render', module: 6.0, win: [4.2, 1.2], sill: 2.6, reveal: 0.2, frame: '#3f4245', glass: { tint: '#2a2e31', refl: 0.2, rooms: false }, louvres: 5 } },
      { skin: { kind: 'mosaic', module: 1.4, rows: 4, colours: ['#d6bb90', '#d6bb90', '#d2b68b', '#d6bb90', '#dac095', '#d6bb90', '#d3b88d', '#d6bb90', '#d6bb90', '#d8bd92', '#d6bb90', '#ece8de'], finish: 'tile' } },
    ],
    ground: { canopies: [{ sides: { facing: 13, spread: 60 }, depth: 3.2, h: 4.4, t: 0.7, colour: '#55595d' }] },
    roof: { parapet: 1.4, coping: '#d9d3c6', deck: '#d6d5cf' },
  },
];

// batches from the reference pass, west (West Hills Mall) to east (Mallam)
const area: HeroArea = { id: 'winneba-road', name: 'Winneba Road', bounds: [-14150, -7300, -7000, -4200], specs: [...mall, ...b1, ...b2, ...b3, ...b4, ...b5] };
export default area;
