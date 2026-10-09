// Oxford Street (Cantonments Road), Osu, from Danquah Circle south to the Osu Castle end (M5 Track B, street 5).
// Inventory and notes: docs/hero/oxford-st/. Number One Oxford Street is hand-built (blender/landmarks/
// number_one_oxford.py). "ref" in each comment says what the spec rests on; brands and signs are left out.
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const DARK: Glass = { tint: '#1f262c', refl: 0.5 };
const SHOP: Glass = { tint: '#3b4249', refl: 0.25, lit: 'always' };
const shopfront = (module = 3.0, mullion: Hex = '#55595e') => ({ floors: [0, 0] as [number, number], skin: { kind: 'curtain' as const, module, mullion, glass: SHOP } });

const specs: HeroSpec[] = [
  // 14 Oxford Street (the banks on the ground floors, Penta Hotel above). ref: Street View Oxford St Aug 2024
  // (5.56555,-0.18115 h110): about eleven storeys of aqua-green glass folded into three prismatic bays on the street
  // front (the outline carries the folds), over a two-storey podium of clear glass with blinds (the entrance canopy left
  // out: it would repeat on every fold).
  {
    id: 'w884946432', name: 'Penta Hotel, 14 Oxford Street', floors: 11, groundH: 5.0, floorH: 3.8,
    skin: [
      { floors: [0, 1], skin: { kind: 'curtain', module: 1.5, mullion: '#b9bfc2', glass: { tint: '#9fb8bc', refl: 0.35, lit: 'always' }, transom: 1.2 } },
      { skin: { kind: 'curtain', module: 1.4, mullion: '#6e9a98', mullionW: 0.06, glass: { tint: '#4d8c88', refl: 0.6 }, spandrel: { h: 0.9, colour: '#4a8783', glass: true } } },
    ],
    roof: { parapet: 1.4, coping: '#7fa5a3', plant: [{ w: 8, d: 6, h: 3.0, colour: '#d7d9d8' }] },
  },
  // Oxford Street Mall. ref: Street View Oxford St Aug 2024 (5.56040,-0.18205 h279; 5.56075,-0.18197 h245): three
  // storeys of pale grey panels round a curved corner, a band of glass on the upper floor, the shopfronts below, a
  // glazed entrance tower with an open frame on top; a bare concrete frame of six more storeys going up behind (the
  // height data's 63 m); the ramp to the roof car park on the south side.
  {
    id: 'w887987914', name: 'Oxford Street Mall', floors: 3, groundH: 5.0, floorH: 4.5,
    skin: [
      shopfront(3.0, '#4f5357'),
      { floors: [1, 1], skin: { kind: 'solid', wall: '#d4d7d9', finish: 'acp', panel: [1.5, 0.75], joint: '#b8bcbf' } },
      { skin: { kind: 'ribbon', band: '#d4d7d9', finish: 'acp', glassH: 2.6, sill: 0.9, module: 1.8, mullion: '#8e9396', glass: { tint: '#5d7380', refl: 0.45 } } },
    ],
    parts: [
      // the glazed entrance tower on the street front
      { anchor: { side: { facing: 100 }, at: 0.62, w: 9, d: 5, out: 1.2 }, floors: [0, 4],
        skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#e3e5e6', mullionW: 0.12, glass: { tint: '#a9bfc4', refl: 0.45, lit: 'always' } } }],
        roof: { parapet: 0, crown: { h: 3.0, skin: { kind: 'frame', frame: '#eef0f0', finish: 'acp', module: 1.5, colW: 0.2, colD: 0.2, slabH: 0.25, slabD: 0.2, recess: 0.4, infill: { kind: 'curtain', module: 1.5, mullion: '#e3e5e6', glass: { tint: '#cfe0e3', refl: 0.2 } } } } } },
      // the frame going up behind
      { anchor: { side: { facing: 280 }, at: 0.5, w: 22, d: 14, out: 0 }, floors: [3, 8], floorH: 3.4,
        skin: [{ skin: { kind: 'frame', frame: '#a39d91', finish: 'concrete', module: 5, colW: 0.6, colD: 0.05, slabH: 0.35, slabD: 0.15, recess: 4.0, infill: { kind: 'solid', wall: '#5f5a52', finish: 'concrete' } } }],
        roof: { parapet: 0, deck: '#8d887f' } },
    ],
    roof: { parapet: 1.1, coping: '#c3c6c8' },
  },
  // 37 Oxford Street (First Atlantic Bank on the ground floor). ref: Street View Oxford St Aug 2024 (5.55994,-0.18211
  // h103): seven storeys, thick stone-coloured spandrels with bands of dark glass between them wrapping a rounded
  // corner, a narrow column of windows at the south end; shopfronts below. The height data splits it in two.
  ...['w879761113', 'w879761109'].map((id): HeroSpec => ({
    id, floors: 7, groundH: 4.5, floorH: 3.6, round: 3,
    skin: [shopfront(3.0), { skin: { kind: 'ribbon', band: '#bfb3a0', finish: 'stone', glassH: 2.0, sill: 0.8, module: 1.5, mullion: '#3b4045', glass: DARK, bandD: 0.25 } }],
    roof: { parapet: 0.8, coping: '#bfb6a8' },
  })),
  // Urbano Hotel and the Hemingway block in one footprint. ref: Street View Oxford St Aug 2024 (5.56518,-0.18121 h100):
  // four storeys; the north half terracotta with louvred panels over a band of glass on stone, angled steel struts
  // under it, the south half grey render with punched windows and a row of flags at the first floor (signs left out).
  {
    id: 'w589529404', name: 'Urbano Hotel', floors: 4, groundH: 4.0, floorH: 3.4,
    // the terracotta north half is the main skin; the grey south half (the hotel) a part on the south run of the front
    skin: [
      shopfront(3.0),
      { floors: [1, 1], skin: { kind: 'ribbon', band: '#8b8178', finish: 'stone', glassH: 2.4, sill: 0.5, module: 2.0, mullion: '#3e4246', glass: { tint: '#4f6470', refl: 0.5 } } },
      { skin: { kind: 'solid', wall: '#c8603a', finish: 'louvre' } },
    ],
    parts: [{ anchor: { side: { facing: 281 }, at: 0.66, w: 18, d: 16, out: 0.2 }, floors: [1, 3],
      skin: [{ skin: { kind: 'punched', wall: '#c9c6bf', finish: 'render', module: 3.0, win: [1.4, 1.5], sill: 0.9, reveal: 0.15, frame: '#4b4f53', glass: DARK } }],
      roof: { parapet: 1.0, coping: '#bdbab3' } }],
    roof: { parapet: 0.8, coping: '#b5552f' },
  },
  // At Danquah Circle: about seven storeys hidden behind billboards (left out), the top storey a bare frame. ref: Street
  // View Danquah Circle Aug 2024 (5.56672,-0.18077 h40).
  {
    id: 'ob@4376.7,-4736.6', floors: 7, groundH: 4.5, floorH: 3.5,
    skin: [
      shopfront(3.0),
      { floors: [6, 6], skin: { kind: 'frame', frame: '#a39d91', finish: 'concrete', module: 5, colW: 0.5, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 3.0, infill: { kind: 'solid', wall: '#5f5a52', finish: 'concrete' } } },
      { skin: { kind: 'punched', wall: '#9a9c9e', finish: 'concrete', module: 4.0, win: [1.2, 1.2], sill: 1.0, reveal: 0.15, frame: '#5b5f63', glass: DARK } },
    ],
    roof: { parapet: 0, deck: '#8d887f' },
  },
  // Piccadilly Casino: two storeys, peach render under a brown tile hip roof, a small block on the roof; market stalls in
  // front. ref: Street View Oxford St Aug 2024 (5.56170,-0.18180 h280).
  {
    id: 'w157012447', name: 'Piccadilly Casino', floors: 2, groundH: 3.6, floorH: 3.3, skin: [],
    procedural: { roof: 'hip', roofMat: 'tile', roofColour: '#7a4a3a', wall: '#e8b896', wallMat: 'render', pitch: 0.35 },
  },
  // Mark Cofie House (computer shops), 36 Oxford Street. ref: Street View Oxford St Aug 2024 (5.55912,-0.18225 h277):
  // three storeys of silver panels framing large blue-green glass, a glazed stair at the north corner, a tall parapet
  // (its lettering left out), a car park in front.
  {
    id: 'w235101370', name: 'Mark Cofie House', floors: 3, groundH: 4.5, floorH: 4.0,
    skin: [shopfront(3.0, '#9a9fa3'), { skin: { kind: 'curtain', module: 3.0, mullion: '#cdd0d2', mullionW: 0.35, glass: { tint: '#6f8f98', refl: 0.5 }, spandrel: { h: 1.0, colour: '#d4d7d9' } } }],
    roof: { parapet: 1.8, coping: '#d4d7d9' },
  },
];

const area: HeroArea = { id: 'oxford-st', name: 'Oxford Street, Osu', bounds: [3800, -6550, 4500, -4630], specs };
export default area;
