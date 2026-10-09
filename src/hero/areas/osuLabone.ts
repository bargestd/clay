// Osu (north of Oxford Street, Ringway) and Labone (M5 Track B, the next places). Inventory and notes:
// docs/hero/osu-labone/. Oxford Street itself is its own area. Mostly apartment towers among compounds; storeys from
// Street View, as the Open Buildings heights run high. "ref" in each comment says what the spec rests on; brands, signs
// and lettering are left out.
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const DARK: Glass = { tint: '#1f262c', refl: 0.5 };

/** An apartment tower: punched windows with a surround, stacked balconies on the long sides. */
const flats = (id: string, name: string, floors: number, wall: Hex, opts: { rail?: 'glass' | 'solid'; frame?: Hex; slab?: Hex; round?: number } = {}): HeroSpec => ({
  id, ...(name ? { name } : {}), floors, groundH: 4.0, floorH: 3.2, ...(opts.round ? { round: opts.round } : {}),
  skin: [{ skin: { kind: 'punched', wall, finish: 'render', module: 3.0, win: [1.5, 1.7], sill: 0.8, reveal: 0.15, frame: opts.frame ?? '#5b5f63', glass: DARK } }],
  balconies: [{ sides: 'longest', floors: [1, floors - 1], every: 2, w: 1, depth: 1.4, slab: opts.slab ?? wall, rail: opts.rail ?? 'glass', railColour: opts.rail === 'solid' ? (opts.slab ?? wall) : '#c8cdd1' }],
  roof: { parapet: 1.2, coping: '#dcdad4' },
});

const PINK = '#e6a9a2', TRIM = '#f4efe6';

const specs: HeroSpec[] = [
  // The apartment tower on Gamel Abdul Nasser Avenue (Ringway). ref: Street View 30 Gamel Abdul Nasser Ave Aug 2024
  // (5.56730,-0.18949 h116): about sixteen storeys of white and grey render with stacked balconies, the stair core
  // beside it (the lettering at the top left out).
  flats('w879759815', '', 16, '#e9e8e4'),
  flats('w879759816', '', 16, '#cfcfcb'),
  // The pink towers on Asafoatse Tempong Street. ref: Street View Aug 2024 (5.56140,-0.18594 h311): four apartment
  // towers of twelve to sixteen storeys in pink render, white pilasters and window surrounds, white balconies with solid
  // fronts, stepped tops.
  ...([['w889592302', 16], ['w889593540', 14], ['w902204108', 13], ['w889592301', 12]] as [string, number][]).map(([id, floors]) => ({
    ...flats(id, '', floors, PINK, { rail: 'solid', frame: TRIM, slab: TRIM }),
    skin: [{ skin: { kind: 'punched' as const, wall: PINK as Hex, finish: 'render' as const, module: 2.8, win: [1.4, 1.7] as [number, number], sill: 0.8, reveal: 0.15, frame: '#4b4f53' as Hex, glass: DARK, surround: { w: 0.2, d: 0.08, colour: TRIM as Hex } } }],
    roof: { parapet: 1.6, coping: TRIM as Hex },
  })),
  // The white block on Asafoatse Odweni Lane. ref: Street View Aug 2024 (5.56643,-0.18669 h235): about eleven storeys of
  // white render, stacks of rounded balconies with glass rails, a terrace on the roof.
  flats('w907803794', '', 11, '#f1f0ec', { round: 2 }),
  // The tower on stilts on Nii Nortey Omaboe Street. ref: Street View Aug 2024 (5.55797,-0.18307 h322): about nine
  // storeys of beige render with balconies behind glass rails, standing on round columns over an open ground floor.
  {
    ...flats('w918341669', '', 9, '#d8cfbf'),
    groundH: 5.5,
    ground: { colonnade: { inset: 4.0, module: 6.0, colW: 0.9, colour: '#c9c2b4' } },
  },
  // Access Bank's office on Starlets '91 Road at Rev. Hesse Street. ref: Street View Starlets '91 Road (5.55243,-0.19031
  // h100): six storeys of blue glass on a white base, a broad white frame round a glazed panel on the front, a dark
  // entrance portal; a steel lattice on the roof (its lettering and brand colour left out). The height data's 47 m is
  // too high.
  {
    id: 'w889488318', floors: 6, groundH: 4.5, floorH: 3.6,
    skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#8a99a8', mullionW: 0.08, glass: { tint: '#2f63b0', refl: 0.55 } } }],
    // the white frame: one storey three floors high, its border the frame's columns and slab bands round the glass
    parts: [{ anchor: { side: 'W', at: 0.3, w: 12, d: 0.4, out: 0.5 }, floors: [2, 2], floorH: 10.8,
      skin: [{ skin: { kind: 'frame', frame: '#f2f2ef', finish: 'acp', module: 12, colW: 1.0, colD: 0.15, slabH: 1.0, slabD: 0.15,
        recess: 0.3, infill: { kind: 'curtain', module: 1.5, mullion: '#8a99a8', mullionW: 0.08, glass: { tint: '#2f63b0', refl: 0.55 } } } }],
      roof: { parapet: 0 } }],
    ground: { skin: [{ skin: { kind: 'solid', wall: '#f2f2ef', finish: 'acp', panel: [1.5, 4.5] } }] },
    roof: { parapet: 1.0, coping: '#d9dcdf', antennas: { n: 1, h: 8 } },
  },
  // The slim tower on Nmetsobu Crescent. ref: Street View 59 Nmetsobu Street Aug 2024 (5.55628,-0.17801 h344): about
  // twelve storeys of grey render, windows in white frames in pairs, a red stripe running up the west end of the south
  // face, a white band at the top.
  {
    id: 'w1536959403', floors: 12, groundH: 4.0, floorH: 3.1,
    skin: [{ skin: { kind: 'punched', wall: '#7f8489', finish: 'render', module: 2.6, win: [1.0, 1.6], sill: 0.9, reveal: 0.12, frame: '#f2f2ef', glass: DARK, perModule: 2, surround: { w: 0.12, d: 0.05, colour: '#f2f2ef' } } }],
    parts: [{ anchor: { side: 'S', at: 0.06, w: 0.9, d: 0.2, out: 0.25 }, floors: [0, 11],
      skin: [{ skin: { kind: 'solid', wall: '#c7302b', finish: 'render' } }], roof: { parapet: 0 } }],
    roof: { parapet: 1.2, coping: '#f2f2ef' },
  },
  // The cream block on South Link. ref: Street View 16 South Link Aug 2024 (5.56466,-0.18948 h142): about seven storeys
  // of cream render behind trees; the height data's 32 m is too high.
  flats('w884814651', '', 7, '#ece2c8'),
];

const area: HeroArea = { id: 'osu-labone', name: 'Osu and Labone', bounds: [3320, -6860, 6650, -4200], specs };
export default area;
