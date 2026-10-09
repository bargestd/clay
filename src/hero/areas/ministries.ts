// The Ministries and State House district (M5 Track B, street 5): Job 600, the Accra International Conference Centre,
// Kempinski Hotel Gold Coast City and the Galleria beside it. "ref" in each comment says what the spec rests on;
// emblems, signs and brands are left out.
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const DARK: Glass = { tint: '#1f262c', refl: 0.5 };
const OFFICE: Glass = { tint: '#30444f', refl: 0.38 };
const punched = (wall: Hex, module: number, win: [number, number], glass: Glass, frame: Hex = '#4b4f53', extra = {}) =>
  ({ kind: 'punched' as const, wall, finish: 'render' as const, module, win, sill: 0.9, reveal: 0.16, frame, glass, ...extra });

const specs: HeroSpec[] = [
  // Job 600 (Parliament's offices). ref: Commons "Ghana Job 600.jpg" (Fkoku, CC BY-SA 4.0), from State House's gate: a
  // slab of twelve storeys, 152 m long, grey-white with rows of punched windows; three glazed stair towers stand on its
  // front, teal at the ends, blue in the middle (the coat of arms on it left out), a storey higher with grey caps; a
  // telecom mast on the roof. The height data's 77 m is the mast.
  {
    id: 'w25413948', name: 'Job 600', floors: 12, groundH: 4.0, floorH: 3.3,
    skin: [{ skin: punched('#e6e6e2', 2.4, [1.5, 1.3], DARK, '#6b7075') }],
    parts: ([[0.13, 7, '#3f9aa8'], [0.5, 12, '#2f6fb0'], [0.87, 7, '#3f9aa8']] as [number, number, Hex][]).map(([at, w, tint]) => ({
      anchor: { side: { facing: 222 }, at, w, d: 4, out: 2.5 }, floors: [0, 12] as [number, number],
      skin: [{ skin: { kind: 'curtain' as const, module: 1.2, mullion: '#d9dcdd', glass: { tint, refl: 0.5 } } }],
      roof: { parapet: 1.6, coping: '#7d8287' },
    })),
    roof: { parapet: 1.2, coping: '#9a9fa3', mast: { h: 22, at: [8, 0] } },
  },
  // Job 600's stair towers again, detected by Open Buildings as two footprints at the mast's height (72 and 77 m): the
  // spec above draws them as parts.
  { id: 'ob@3397.0,-5796.2', name: 'Job 600 stair tower duplicate', skip: true, floors: 1, skin: [] },
  { id: 'ob@3393.3,-5821.7', name: 'Job 600 stair tower duplicate', skip: true, floors: 1, skin: [] },
  // Accra International Conference Centre. ref: Commons "Accra International Conference Center, Accra.jpg" (Fkoku,
  // CC BY-SA 4.0): salmon-pink render in stepped blocks of three tall storeys, a pale grey band, tall slots of glass,
  // porticoes of square columns and beams at the entrances (the glass lantern on top left out: an inset of the stepped
  // outline that deep crosses itself).
  {
    id: 'w25414035', name: 'Accra International Conference Centre', floors: 3, groundH: 6.0, floorH: 5.0,
    skin: [{ skin: punched('#e8b8a0', 4.0, [1.6, 3.4], OFFICE, '#6b7075', { ledge: { d: 0.1, h: 0.8, colour: '#d8d6d2' } }) }],
    ground: { arcade: [{ sides: { facing: 222 }, floors: 1, module: 6.0, depth: 6.0, colW: 0.8, colour: '#e8b8a0' }] },
    roof: { parapet: 1.2, coping: '#d9a68e' },
  },
  // Kempinski Hotel Gold Coast City. ref: Commons "Kempinski Hotel in Accra.jpg" (daSupremo, CC BY-SA 4.0: cream stone
  // tiles, glass bays, timber louvre panels, a thin white roof edge); Street View Gamel Abdul Nasser Ave Sept 2024
  // (5.55536,-0.19834 h140, through trees); the satellite: an L of wings round the pool court.
  {
    id: 'w601291993', name: 'Kempinski Hotel Gold Coast City', floors: 11, groundH: 5.0, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#8b8f93', glass: { tint: '#5c7380', refl: 0.45, lit: 'always' } } },
      { skin: { kind: 'curtain', module: 1.8, mullion: '#e6dfcf', mullionW: 0.5, glass: { tint: '#7f98a3', refl: 0.5 }, spandrel: { h: 1.2, colour: '#e3dccb' } } },
    ],
    blades: [5, 106, 186, 286].flatMap((facing) => [0.15, 0.85].map((at) => ({ side: { facing }, at, floors: [1, 10] as [number, number], w: 3.0, d: 0.3, colour: '#8a5f3e' as const }))),
    roof: { parapet: 0.6, coping: '#f2f2ef', canopy: { overhang: 1.6, t: 0.5, colour: '#f2f2ef', h: 0.8 } },
  },
  {
    id: 'w601291983', name: 'Kempinski Hotel wing', floors: 8, groundH: 5.0, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#8b8f93', glass: { tint: '#5c7380', refl: 0.45, lit: 'always' } } },
      { skin: { kind: 'curtain', module: 1.8, mullion: '#e6dfcf', mullionW: 0.5, glass: { tint: '#7f98a3', refl: 0.5 }, spandrel: { h: 1.2, colour: '#e3dccb' } } },
    ],
    roof: { parapet: 0.6, coping: '#f2f2ef', canopy: { overhang: 1.6, t: 0.5, colour: '#f2f2ef', h: 0.8 } },
  },
  // The Galleria and the gallery box south of the hotel: four tall storeys of pale grey panels with bands of glass.
  // ref: the satellite only (flat white roof); low confidence.
  {
    id: 'w601291991', floors: 4, groundH: 6.0, floorH: 5.5,
    skin: [{ skin: { kind: 'ribbon', band: '#d9dadb', finish: 'acp', glassH: 2.2, sill: 1.2, module: 2.0, mullion: '#6b7075', glass: OFFICE } }],
    roof: { parapet: 1.0, coping: '#cfd1d2' },
  },
];

const area: HeroArea = { id: 'ministries', name: 'Ministries and State House', bounds: [2300, -6400, 3500, -5600], specs };
export default area;
