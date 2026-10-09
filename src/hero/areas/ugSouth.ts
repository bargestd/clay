// University of Ghana, south campus (M5 Track B, street 5): the University of Ghana Medical Centre and the halls of
// residence south of the core. Notes: docs/hero/legon-hill/notes.md (campus section). No Street View on the campus
// roads: Commons photos (licences in the notes) and the satellite (look only).
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const DARK: Glass = { tint: '#1f262c', refl: 0.5 };
const FRAME: Hex = '#7d8286';

// UGMC: stone-panel cladding, grey on some blocks and warm sand on others, windows set deep in rows of slots, flat
// roofs with plant (Commons "University of Ghana Medical Centre.jpg" and "... 01.jpg", Jwale2; "... 12.jpg" and
// "... 20.jpg", Amuzujoe; all CC BY-SA 4.0)
const stone = (wall: Hex, win: [number, number] = [1.3, 1.5], module = 2.2) =>
  ({ kind: 'punched' as const, wall, finish: 'stone' as const, module, win, sill: 0.9, reveal: 0.45, frame: FRAME, glass: DARK });
const GREY: Hex = '#b8bbbc';
const SAND: Hex = '#d6bf9b';
const lobby = { floors: [0, 0] as [number, number], skin: { kind: 'curtain' as const, module: 1.8, mullion: '#2f3438' as Hex, glass: { tint: '#1d2328' as Hex, refl: 0.55, lit: 'always' as const } } };

// the halls of residence: white render under red-brown sheet hip roofs round a courtyard (the satellite; Commons
// "Alexander Kwapong Hall.jpg", "Elizabeth Frances Sey Hall.jpg", Nanakwafoa, CC BY-SA 3.0): the procedural kernel draws
// the courtyard rings
const hall = (id: string, name: string, floors: number): HeroSpec => ({
  id, name, floors, groundH: 3.6, floorH: 3.3, skin: [],
  procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#8e4a3a', wall: '#f0eee8', wallMat: 'render', pitch: 0.25 },
});

const specs: HeroSpec[] = [
  // ---------------------------------------------------------------------------------------------- UGMC
  {
    id: 'w1153076179', name: 'University of Ghana Medical Centre', floors: 4, groundH: 4.6, floorH: 4.2,
    skin: [lobby, { skin: stone(GREY) }],
    roof: { parapet: 1.2, coping: '#a9acad', plant: [{ w: 24, d: 14, h: 3.6, colour: '#e3e4e2' }, { w: 10, d: 8, h: 3.0, at: [22, -16], colour: '#d9dad8' }] },
  },
  {
    id: 'w1252865624', name: 'UGMC Women and Children Block', floors: 3, groundH: 4.6, floorH: 4.0,
    skin: [lobby, { skin: { ...stone('#d5d8da', [1.6, 1.4], 3.0), finish: 'acp' as const, reveal: 0.2 } }],
    ground: { canopies: [{ sides: 'longest', at: 0.5, w: 16, depth: 5, h: 4.2, t: 0.5, colour: '#e4e6e7', posts: true }] },
    roof: { parapet: 1.2, coping: '#cfd2d4', plant: [{ w: 16, d: 10, h: 3.2, colour: '#e3e4e2' }] },
  },
  {
    id: 'w1114966057', name: 'UGMC Outpatients and Administration Block', floors: 3, groundH: 4.6, floorH: 4.0,
    skin: [lobby, { skin: stone(SAND) }],
    roof: { parapet: 1.2, coping: '#c8b18c', plant: [{ w: 10, d: 8, h: 3.0, colour: '#e3e4e2' }] },
  },
  {
    id: 'w1114966056', floors: 3, groundH: 4.6, floorH: 4.0,
    skin: [lobby, { skin: stone(GREY) }],
    roof: { parapet: 1.2, coping: '#a9acad', plant: [{ w: 18, d: 10, h: 3.2, colour: '#e3e4e2' }] },
  },
  {
    id: 'w1252865623', name: 'UGMC Surgical Unit', floors: 5, groundH: 4.6, floorH: 4.0,
    skin: [lobby, { floors: [1, 2], skin: stone(SAND) }, { skin: stone(GREY) }],
    roof: { parapet: 1.2, coping: '#a9acad', plant: [{ w: 20, d: 12, h: 3.6, colour: '#e3e4e2' }] },
  },
  // Building 8: a tall two-storey box of large sand panels with a band of louvres (Commons "... 12")
  {
    id: 'w1138714888', name: 'UGMC Building 8', floors: 2, groundH: 5.6, floorH: 5.2,
    skin: [{ skin: { kind: 'solid', wall: '#d4b98e', finish: 'precast', panel: [3.0, 1.75], joint: '#bfa47a' } }],
    roof: { parapet: 0.9, coping: '#c9ae84' },
  },
  // Building 7 and its neighbour: light grey cladding, rows of punched windows (Commons "... 12")
  {
    id: 'w1239491146', name: 'UGMC Building 7', floors: 3, groundH: 4.0, floorH: 3.6,
    skin: [{ skin: { ...stone('#c9cccd', [1.2, 1.3], 2.6), finish: 'acp' as const, reveal: 0.2 } }],
    roof: { parapet: 1.0, coping: '#b9bcbd' },
  },
  {
    id: 'w1239491149', floors: 2, groundH: 4.0, floorH: 3.6,
    skin: [{ skin: { ...stone('#c9cccd', [1.2, 1.3], 2.6), finish: 'acp' as const, reveal: 0.2 } }],
    roof: { parapet: 1.0, coping: '#b9bcbd' },
  },
  // ---------------------------------------------------------------------------------------------- the halls
  // the four halls built in 2010-2014 (one plan: a 158 x 79 m ring of four storeys round a courtyard, a central
  // entrance with a two-storey portico and a tall arched window, recessed balconies)
  hall('r5288831', 'Alexander Kwapong Hall', 4),
  hall('r5288832', 'Jean Nelson Aka Hall', 4),
  hall('r5288833', 'Dr. Hilla Limann Hall', 4),
  hall('r5288834', 'Elizabeth Frances Sey Hall', 4),
  hall('r3697984', 'Jubilee Hall', 4),
  // ---------------------------------------------------------------------------------------------- the UG Stadium
  // hand-built (blender/landmarks/ug_stadium.py); its main stand building is an Open Buildings footprint outside the OSM
  // stands the model replaces
  { id: 'ob@4340.5,3207.5', name: 'replaced by ug-stadium', skip: true, floors: 1, skin: [] },
];

const area: HeroArea = { id: 'ug-south', name: 'University of Ghana, south campus', bounds: [3300, 2100, 4550, 3500], specs };
export default area;
