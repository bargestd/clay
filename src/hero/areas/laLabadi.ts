// La and Labadi, the beach hotels and La Road (M5 Track B, the next places). Inventory and notes: docs/hero/la-labadi/.
// "ref" in each comment says what the spec rests on; brands and signs are left out.
import type { HeroArea, HeroSpec, Hex } from '../types';

/** A low resort building: white render under tile hip roofs (the kernel draws the roofs over the whole plan). */
const resort = (id: string, name: string, roofColour: Hex, floors = 3): HeroSpec => ({
  id, name, floors, groundH: 4.0, floorH: 3.4, skin: [],
  procedural: { roof: 'hip', roofMat: 'tile', roofColour, wall: '#f2f0ea', wallMat: 'render', pitch: 0.42 },
});

/** A bare concrete frame going up. */
const frame = (id: string, floors: number): HeroSpec => ({
  id, floors, groundH: 4.0, floorH: 3.2,
  skin: [{ skin: { kind: 'frame', frame: '#a39d91', finish: 'concrete', module: 5, colW: 0.5, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 3.0, infill: { kind: 'solid', wall: '#5f5a52', finish: 'concrete' } } }],
  roof: { parapet: 0, deck: '#8d887f' },
});

const specs: HeroSpec[] = [
  // La-Palm Royal Beach Hotel. ref: Commons "La-Palm Royal Beach Hotel 01.jpg" to "04.jpg" (daSupremo, CC BY-SA 4.0,
  // 2022): two and three storeys of white render under terracotta tile hip roofs, bands of glass in grey frames.
  resort('w175996170', 'La-Palm Royal Beach Hotel', '#b5583a'),
  // Labadi Beach Hotel. ref: Commons "Labadi Beach Hotel - panoramio.jpg" (seppotuomas, CC BY-SA 3.0) and "Labadi Beach
  // Hotel pool 2015.jpg" (Mina Legend, CC BY 2.0): low white blocks under dark brown tile roofs in a garden.
  resort('w527598411', 'Labadi Beach Hotel', '#5a3d33'),
  resort('w527598412', 'Labadi Beach Hotel', '#5a3d33'),
  resort('w527598413', 'Labadi Beach Hotel', '#5a3d33'),
  // La Beach Towers, La Road. ref: Street View La Rd Aug 2024 (5.56192,-0.14558 h225): two bare concrete towers going up,
  // about sixteen and fourteen storeys.
  { ...frame('w380585207', 16), name: 'La Beach Towers' },
  frame('ob@8093.1,-5487.2', 14),
  // Artists Alliance Gallery (Omanye House), La Road. ref: Street View La Rd Aug 2024 (5.55729,-0.15612 h176): three
  // storeys of maroon render, a gabled middle with a tall arched window over the door, arched openings along the ground
  // floor, dark windows above (the lettering left out).
  {
    id: 'w477638315', name: 'Artists Alliance Gallery', floors: 3, groundH: 4.5, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'punched', wall: '#7a2e35', finish: 'render', module: 3.4, win: [2.0, 3.0], sill: 0.3, reveal: 0.3, frame: '#3b2c27', glass: { tint: '#2f3a40', refl: 0.3, lit: 'always' } } },
      { skin: { kind: 'punched', wall: '#7a2e35', finish: 'render', module: 3.4, win: [1.6, 1.8], sill: 0.9, reveal: 0.25, frame: '#3b2c27', glass: { tint: '#2f3a40', refl: 0.4 } } },
    ],
    // its low hip roofs as a dark parapet: the outline is irregular, and a hip over its bounding box overhangs the street
    roof: { parapet: 1.2, coping: '#5b4a44' },
  },
  // Zenith University College on the Lagoon Bypass (La). ref: Street View Aug 2024 (5.57301,-0.14463 h54): five storeys of
  // concrete painted pale green, deep projecting floor bands over ribbons of windows, a telecom mast on the roof.
  {
    id: 'w293833407', name: 'Zenith University College', floors: 5, groundH: 3.8, floorH: 3.3,
    skin: [{ skin: { kind: 'ribbon', band: '#a9bd86', finish: 'concrete', glassH: 1.4, sill: 1.0, module: 1.8, mullion: '#4b4f53', glass: { tint: '#2a3135', refl: 0.35 }, bandD: 0.7 } }],
    roof: { parapet: 1.0, coping: '#a9bd86', antennas: { n: 1, h: 14 } },
  },
];

const area: HeroArea = { id: 'la-labadi', name: 'La and Labadi', bounds: [5540, -6640, 9640, -3750], specs };
export default area;
