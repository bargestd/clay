// Airport Residential Area and Roman Ridge (M5 Track B, the next places). Inventory and notes:
// docs/hero/airport-residential/. The new apartment towers between villas in gardens; the Open Buildings heights run
// high here (blocks of eight storeys read 50 m), so storeys come from Street View. "ref" in each comment says what the
// spec rests on; brands and signs are left out.
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const DARK: Glass = { tint: '#1f262c', refl: 0.5 };

/** An apartment block: punched windows, balconies on the long sides (rounded ones for the older blocks). */
const flats = (id: string, name: string, floors: number, wall: Hex, rail: 'glass' | 'solid' = 'glass', round = 0): HeroSpec => ({
  id, ...(name ? { name } : {}), floors, groundH: 3.8, floorH: 3.2, ...(round ? { round } : {}),
  skin: [{ skin: { kind: 'punched', wall, finish: 'render', module: 3.0, win: [1.5, 1.6], sill: 0.9, reveal: 0.15, frame: '#5b5f63', glass: DARK } }],
  balconies: [{ sides: 'longest', floors: [1, floors - 1], every: 2, w: 1, depth: 1.4, slab: wall, rail, railColour: rail === 'glass' ? '#c8cdd1' : wall }],
  roof: { parapet: 1.1, coping: '#dcdad4' },
});

const specs: HeroSpec[] = [
  // IRIS Boutique Apartments, Volta Street. ref: Street View 4 Volta St Aug 2024 (5.61035,-0.18289 h224): about fifteen
  // storeys of light grey render, a drum of close terracotta fins up the lower half of the front, a round glazed
  // pavilion on the roof.
  {
    id: 'w311373313', name: 'IRIS Boutique Apartments', floors: 15, groundH: 4.2, floorH: 3.4,
    skin: [{ skin: { kind: 'punched', wall: '#d2d2ce', finish: 'render', module: 2.8, win: [1.6, 1.7], sill: 0.8, reveal: 0.15, frame: '#4b5258', glass: DARK } }],
    parts: [
      { anchor: { side: { facing: 44 }, at: 0.5, w: 14, d: 8, out: 1.8 }, round: 6, floors: [0, 8],
        skin: [{ skin: { kind: 'curtain', module: 0.9, mullion: '#3b3f44', glass: DARK, fins: { every: 1, depth: 0.45, w: 0.18, colour: '#c97a5a' } } }],
        roof: { parapet: 0.8, coping: '#c97a5a' } },
      { inset: 9, round: 5, floors: [15, 15], floorH: 3.6, base: 15,
        skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#cfd1d2', glass: { tint: '#7c98a0', refl: 0.45, lit: 'always' } } }],
        roof: { parapet: 0.6, coping: '#e9e9e6' } },
    ],
    roof: { parapet: 1.2, coping: '#e2e2de' },
  },
  // The Lennox, Patrice Lumumba Street. ref: Street View Jul 2024 (5.60624,-0.18596 h306): about eleven storeys of grey
  // panels, the street end a face of terracotta panels in a pattern of diagonal lines, white slab edges along the
  // balconies on the long side; a podium of dark glass behind bronze fins.
  {
    id: 'ob@3744.2,-393.8', name: 'The Lennox', floors: 11, groundH: 5.0, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 1.2, mullion: '#2e2a26', glass: { tint: '#2a3238', refl: 0.4, lit: 'always' }, fins: { every: 1, depth: 0.5, w: 0.12, colour: '#8a6a45' } } },
      { sides: 'shortest', skin: { kind: 'solid', wall: '#9a5b40', finish: 'acp', panel: [1.2, 3.3], joint: '#7a4630' } },
      { skin: { kind: 'ribbon', band: '#8e9397', finish: 'acp', glassH: 2.0, sill: 0.9, module: 1.8, mullion: '#3f454a', glass: DARK, bandD: 0.3 } },
    ],
    balconies: [{ sides: 'longest', floors: [1, 10], every: 1, w: 1, depth: 1.2, slab: '#f0f0ec', rail: 'glass', railColour: '#c8cdd1' }],
    roof: { parapet: 1.4, coping: '#8e9397' },
  },
  // The blocks on Mankata Avenue. ref: Street View 12 Mankata Ave Aug 2024 (5.60811,-0.18049 h173): about eight storeys of
  // white render with taupe bands at the top and ends, small balconies; the height data's 51 m is too high.
  {
    ...flats('ob@4384.1,-249.9', '', 8, '#efefeb'),
    skin: [
      { floors: [7, 7], skin: { kind: 'punched', wall: '#8c7b6e', finish: 'render', module: 3.0, win: [1.5, 1.6], sill: 0.9, reveal: 0.15, frame: '#5b5f63', glass: DARK } },
      { sides: 'shortest', skin: { kind: 'solid', wall: '#8c7b6e', finish: 'render' } },
      { skin: { kind: 'punched', wall: '#efefeb', finish: 'render', module: 3.0, win: [1.5, 1.6], sill: 0.9, reveal: 0.15, frame: '#5b5f63', glass: DARK } },
    ],
  },
  flats('ob@4318.8,-254.1', '', 8, '#efefeb'),
  // Astoria Palms and Meridian 2 Apartments, Alema Avenue. ref: Street View 5 and 17 Alema Ave Aug 2024 (5.60222,-0.18178
  // h6; 5.60418,-0.18093 h300): cream and peach render, stacks of rounded balconies with solid fronts.
  flats('ob@4200.9,-812.0', 'Astoria Palms', 9, '#e8dcc4', 'solid', 2),
  flats('ob@4175.4,-841.3', 'Astoria Palms', 8, '#e8dcc4', 'solid', 2),
  flats('ob@4237.8,-652.5', 'Meridian 2 Apartments', 8, '#efd5bf', 'solid', 2),
  flats('ob@4249.2,-622.7', 'Meridian 2 Apartments', 7, '#efd5bf', 'solid', 2),
  flats('ob@4204.7,-638.0', 'Meridian 2 Apartments', 7, '#efd5bf', 'solid', 2),
  // Tower Cascades, Odotei Tsui Avenue (Roman Ridge). ref: Street View Aug 2024 (5.61250,-0.20145 h214): about ten storeys,
  // bands of dark grey cladding and glass between white slab edges, a strip of brown timber-look panels up one end.
  {
    id: 'w1199459417', name: 'Tower Cascades', floors: 10, groundH: 4.0, floorH: 3.2,
    skin: [
      { sides: 'shortest', skin: { kind: 'solid', wall: '#7a5a42', finish: 'acp', panel: [0.6, 3.2], joint: '#5f4533' } },
      { skin: { kind: 'ribbon', band: '#2f3338', finish: 'acp', glassH: 1.6, sill: 0.8, module: 1.8, mullion: '#cfd1d2', glass: { tint: '#5d7380', refl: 0.45 }, bandD: 0.1 } },
    ],
    balconies: [{ sides: 'longest', floors: [1, 9], every: 1, w: 1, depth: 0.9, slab: '#f2f2ef', rail: 'glass', railColour: '#c8cdd1' }],
    roof: { parapet: 1.2, coping: '#f2f2ef' },
  },
  // The tower going up on Yooyi Loop (Roman Ridge). ref: Street View Aug 2024 (5.60488,-0.20171 h228): about eighteen
  // storeys in scaffolding over an unfinished podium.
  {
    id: 'ob@1981.1,-605.8', floors: 18, groundH: 4.0, floorH: 3.3,
    skin: [{ skin: { kind: 'frame', frame: '#a39d91', finish: 'concrete', module: 5, colW: 0.5, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 2.0, infill: { kind: 'solid', wall: '#6d675e', finish: 'concrete' } } }],
    roof: { parapet: 0, deck: '#8d887f' },
  },
  // The cluster by the Airport junction on Agostinho Neto Road (Airport Residential). ref: Street View 13 Agostinho Neto
  // Road Aug 2024 (5.60033,-0.18710 h250 and h320); the height data's 68 to 72 m is half again too high:
  // - an unfinished concrete frame of about twelve storeys, open floors on bare columns, its stair core a little taller;
  // - a tower of about fourteen storeys in ochre render with recessed balconies down its face, a crane beside it;
  // - a lower ochre block of four storeys with an external stair.
  {
    id: 'ob@3582.1,-1111.5', floors: 12, groundH: 4.0, floorH: 3.3,
    skin: [{ skin: { kind: 'frame', frame: '#a8a296', finish: 'concrete', module: 5, colW: 0.55, colD: 0.05, slabH: 0.35, slabD: 0.3, recess: 4.0, infill: { kind: 'solid', wall: '#6f6a62', finish: 'concrete' } } }],
    ground: { skin: [{ skin: { kind: 'frame', frame: '#a8a296', finish: 'concrete', module: 5, colW: 0.55, colD: 0.05, slabH: 0.35, slabD: 0.3, recess: 4.0, infill: { kind: 'solid', wall: '#6f6a62', finish: 'concrete' } } }] },
    roof: { parapet: 0, deck: '#8d887f' },
  },
  {
    id: 'w1311489612', floors: 14, groundH: 4.0, floorH: 3.3,
    skin: [{ skin: { kind: 'punched', wall: '#a8a296', finish: 'concrete', module: 4.0, win: [0.7, 2.2], sill: 0.6, reveal: 0.3, frame: '#3a3d40', glass: { tint: '#24292d', refl: 0.2 } } }],
    roof: { parapet: 0.8, coping: '#a8a296' },
  },
  {
    id: 'ob@3610.7,-1019.6', floors: 14, groundH: 4.0, floorH: 3.2,
    skin: [{ skin: { kind: 'punched', wall: '#d6aa5c', finish: 'render', module: 3.0, win: [1.4, 1.6], sill: 0.8, reveal: 0.15, frame: '#5b5f63', glass: DARK, surround: { w: 0.15, d: 0.05, colour: '#e9d3a4' } } }],
    balconies: [{ sides: 'longest', floors: [1, 13], every: 2, w: 1, depth: 1.2, slab: '#e9d3a4', rail: 'solid', railColour: '#d6aa5c' }],
    roof: { parapet: 1.2, coping: '#e9d3a4' },
    cranes: [{ at: [-14, 6], h: 58, jib: 40, heading: 210 }],
  },
  {
    id: 'ob@3625.2,-1052.2', floors: 4, groundH: 3.6, floorH: 3.2,
    skin: [{ skin: { kind: 'punched', wall: '#d6aa5c', finish: 'render', module: 3.0, win: [1.4, 1.5], sill: 0.9, reveal: 0.15, frame: '#5b5f63', glass: DARK } }],
    roof: { parapet: 1.0, coping: '#e9d3a4' },
  },
];

const area: HeroArea = { id: 'airport-residential', name: 'Airport Residential Area and Roman Ridge', bounds: [1550, -1660, 4440, 560], specs };
export default area;
