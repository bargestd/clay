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
  // The cream block on South Link. ref: Street View 16 South Link Aug 2024 (5.56466,-0.18948 h142): about seven storeys
  // of cream render behind trees; the height data's 32 m is too high.
  flats('w884814651', '', 7, '#ece2c8'),
];

const area: HeroArea = { id: 'osu-labone', name: 'Osu and Labone', bounds: [3320, -6860, 6650, -4200], specs };
export default area;
