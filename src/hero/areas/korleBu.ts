// Korle Bu: the Teaching Hospital and Bukom (M5 Track B, the next places). Inventory and notes: docs/hero/korle-bu/.
// "ref" in each comment says what the spec rests on; signs and lettering are left out.
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const DARK: Glass = { tint: '#1f262c', refl: 0.5 };
const CREAM: Hex = '#e8dcc0';

/** A hospital block: cream render, bands of windows, white sills. */
const ward = (id: string, name: string, floors: number, wall: Hex = CREAM): HeroSpec => ({
  id, ...(name ? { name } : {}), floors, groundH: 4.0, floorH: 3.4,
  skin: [{ skin: { kind: 'ribbon', band: wall, finish: 'render', glassH: 1.5, sill: 1.0, module: 1.8, mullion: '#6a6f73', glass: DARK, bandD: 0.25 } }],
  roof: { parapet: 1.0, coping: '#d6c9aa' },
});

const specs: HeroSpec[] = [
  // Korle Bu Teaching Hospital, the administration block on Guggisberg Avenue. ref: Commons "Korle-Bu Teaching
  // Hospital.jpg" (Fquasie, CC BY-SA 4.0, 2021) and "Korle Bu 1.jpg" (ItzAbdullahi, CC BY-SA 4.0, 2024): three storeys of
  // cream render with white bands and rows of windows, and in the middle a gabled pavilion with a tall arched window and
  // a clock in its gable, under grey hip roofs.
  {
    id: 'w303162774', name: 'Korle Bu Teaching Hospital', floors: 3, groundH: 4.0, floorH: 3.6,
    skin: [{ skin: { kind: 'punched', wall: CREAM, finish: 'render', module: 3.0, win: [1.6, 1.5], sill: 0.9, reveal: 0.15, frame: '#f2f0ea', glass: DARK, ledge: { d: 0.15, h: 0.3, colour: '#f2f0ea' } } }],
    roof: { parapet: 0, hip: { pitch: 0.35, overhang: 0.8, colour: '#7d7f80', finish: 'metal' } },
  },
  ...['w1297342371', 'w1297342370'].map((id): HeroSpec => ({
    id, name: 'Korle Bu Teaching Hospital', floors: 4, groundH: 4.0, floorH: 3.8,
    skin: [{ skin: { kind: 'curtain', module: 1.2, mullion: '#f2f0ea', mullionW: 0.12, glass: { tint: '#5d7380', refl: 0.4 } } }],
    roof: { parapet: 0, hip: { pitch: 0.6, overhang: 0.6, colour: '#7d7f80', finish: 'metal' } },
  })),
  // The ward blocks round it. ref: Commons "Korle-Bu hospital.jpg" and "KORLE BU Image.jpg" (Fquasie; Leticia Ama Ampah,
  // CC BY-SA 4.0): beige render in bands of windows, a stair tower with a telecom mast on the roof; storeys from the
  // height data.
  { ...ward('w303162762', 'Korle Bu Surgical Department', 8), roof: { parapet: 1.0, coping: '#d6c9aa', antennas: { n: 1, h: 12 } } },
  ward('w298258036', 'Korle Bu Maternity Block', 6),
  ward('w303162783', 'Korle Bu Medical Wards', 5),
  ward('w303162780', '', 5),
  ward('w918183580', '', 5),
  // University of Ghana Medical School, round its courtyard off Alexander Avenue. ref: Street View, Alexander Avenue
  // (5.53963,-0.23011 h139, low resolution): three storeys of pinkish-beige render under deep grey projecting floor
  // slabs, broad fins between the bays, a flat roof behind a deep grey fascia.
  {
    id: 'w781757526', name: 'University of Ghana Medical School', floors: 3, groundH: 4.0, floorH: 3.8,
    skin: [{ skin: { kind: 'frame', frame: '#8d8b87', finish: 'concrete', module: 3.6, colEvery: 2, colW: 0.6, colD: 0.7, slabH: 0.55, slabD: 1.1,
      recess: 0.6, infill: { kind: 'punched', wall: '#d6b4a3', finish: 'render', module: 1.8, win: [1.2, 1.6], sill: 0.9, reveal: 0.1, frame: '#5d6064', glass: DARK } } }],
    // the ground floor set back in shade behind the frame's columns, its windows like the floors above
    ground: {
      colonnade: { inset: 1.6, module: 7.2, colW: 0.6, colour: '#8d8b87' },
      skin: [{ skin: { kind: 'punched', wall: '#c9a797', finish: 'render', module: 1.8, win: [1.2, 1.6], sill: 0.9, reveal: 0.1, frame: '#5d6064', glass: DARK } }],
    },
    roof: { parapet: 1.1, coping: '#8d8b87' },
  },
  // Bukom Boxing Arena (2016). ref: Commons "Bukom Boxing Arena.jpg" (Enock4seth, 2019): a round arena whose drum is
  // painted in orange and yellow patterns, behind a three-storey white front block with blue windows and a red band
  // (its lettering left out).
  {
    id: 'ob@-109.1,-8114.7', name: 'Bukom Boxing Arena', floors: 3, groundH: 4.5, floorH: 3.6, round: 22,
    skin: [{ skin: { kind: 'mosaic', module: 1.2, rows: 3, stagger: true, finish: 'render', colours: ['#e07b2a', '#f2c230', '#c8402e', '#e9a23b'] } }],
    roof: { parapet: 1.0, coping: '#f2f0ea' },
  },
];

const area: HeroArea = { id: 'korle-bu', name: 'Korle Bu and Bukom', bounds: [-2000, -9070, 230, -7070], specs };
export default area;
