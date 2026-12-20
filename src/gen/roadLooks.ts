// The looks set on the city's roads in the editor, for the road chunks (src/roads/cityLook.ts has what a look is and how
// it is kept; wasm/accra-gen/src/roadlook.rs finds which road a point, a line or a kerb belongs to). Set by the page
// (src/workers/protocol.ts GenRoadLooks), read by src/gen/roads.ts as it makes a chunk. With none near a chunk nothing
// here runs.
import { RoadLooks } from '../wasm/pkg/accra_gen.js';
import { MATERIAL_LAYER, MEDIAN_FILLS, PAVER_PATTERNS, PAVER_SCHEMES, type MedianFill, type PaverLook } from '../roads/look';
import type { LiveLook, LiveLooks, SideLook } from '../roads/cityLook';
import { L } from './roadKinds';

/** what is asked about (roadlook.rs) */
export const ASK = { axis: 0, along: 1, on: 2, kerb: 3, walk: 4, median: 5 } as const;

export class ChunkLooks {
  constructor(private readonly w: RoadLooks, private readonly looks: readonly LiveLook[]) {}
  private readonly sideOf = (code: number): SideLook | null => (code < 0 ? null : (code & 1 ? this.looks[code >> 1].r : this.looks[code >> 1].l) ?? null);
  at(x: number, y: number, mode: number): LiveLook | null { const code = this.w.at(x, y, mode); return code < 0 ? null : this.looks[code >> 1]; }

  /** what the kernel reads (roads/surf.rs Paint::Looks): the looks, and for each answer of theirs a row: the layer (-1: the
   *  surface's own), and its paving's pattern, scheme and tone (NaN: the surface's own) */
  get kernel(): RoadLooks { return this.w; }
  rows(of: (look: LiveLook, side: SideLook | null) => { layer?: number | null; pave?: { pattern: number; scheme: number; tone: number } } | null): Float64Array {
    const out = new Float64Array(8 * this.looks.length).fill(NaN);
    for (let code = 0; code < 2 * this.looks.length; code++) {
      const r = of(this.looks[code >> 1], this.sideOf(code));
      out[4 * code] = r?.layer ?? -1;
      if (r?.pave) { out[4 * code + 1] = r.pave.pattern; out[4 * code + 2] = r.pave.scheme; out[4 * code + 3] = r.pave.tone; }
    }
    return out;
  }
  private readonly asked = new Map<unknown, Float64Array>();
  private once(of: unknown, make: () => number[]): Float64Array {
    let r = this.asked.get(of);
    if (!r) this.asked.set(of, (r = Float64Array.from(make())));
    return r;
  }
  /** a number of each look's, for the kernel (roads/deco.rs) ... */
  row(of: (look: LiveLook) => number): Float64Array { return this.once(of, () => this.looks.map(of)); }
  /** ... several of each look's, or of each of its two sides' (the left first), one look after another (roads/street.rs) */
  table(of: (look: LiveLook) => readonly number[]): Float64Array { return this.once(of, () => this.looks.flatMap(of)); }
  sides(of: (side: SideLook | null) => readonly number[]): Float64Array { return this.once(of, () => this.looks.flatMap((o) => [...of(o.l ?? null), ...of(o.r ?? null)])); }
  /** the planes surfaces are cut on, so a look stops square across its road at its ends: x, y, the way along, reach */
  ends(b: readonly number[]): Float64Array { return this.w.ends(b[0], b[1], b[2], b[3]); }
}

let SET: { w: RoadLooks; looks: LiveLook[] } | null = null;
/** the looks from now on (the wasm module must be in: gen.worker.ts waits for it) */
export function setRoadLooks(m: LiveLooks): void {
  SET?.w.free();
  SET = m.looks.length ? { w: new RoadLooks(m.lines, m.starts, m.hw), looks: m.looks } : null;
}
/** the looks near a chunk, or null */
export function looksNear(b: readonly number[]): ChunkLooks | null {
  return SET && SET.w.near(b[0] - 16, b[1] - 16, b[2] + 16, b[3] + 16) ? new ChunkLooks(SET.w, SET.looks) : null;
}

/** a paving's pattern, scheme and tone as the shader's parameters take them */
export const paveOf = (p: PaverLook): { pattern: number; scheme: number; tone: number } =>
  ({ pattern: PAVER_PATTERNS.indexOf(p.pattern), scheme: PAVER_SCHEMES.indexOf(p.scheme), tone: p.tone });
const MEDIAN_LAYER: Record<MedianFill, number> = { grass: L.turf, earth: L.laterite, pavers: L.pavers, concrete: MATERIAL_LAYER.concrete };
export const medianLayer = (m: MedianFill | undefined): number | null => (m && MEDIAN_FILLS.includes(m) ? MEDIAN_LAYER[m] : null);
