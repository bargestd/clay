// The page's water on its way into the physics' memory, in the game worker (src/game/seaFeed.ts sends it; wasm/accra-phys water.rs has it). What
// comes before the physics is up is kept. (TypeScript: messages, one fetch, one copy between two memories.)
import type { Game } from '../wasm/phys/accra_phys.js';
import { Game as Kernel } from '../wasm/phys/accra_phys.js';
import { SEA_HEAD, type SeaMsg } from '../game/seaFeed';

interface CityBody { osm: string; kind: string; level: number; ring: [number, number][] }

export class SeaIn {
  private g: Game | null = null;
  private m: WebAssembly.Memory | null = null;
  private kept: SeaMsg[] = [];
  private readonly city = new Map<string, Promise<CityBody[]>>();
  private asked = 0;
  constructor(private readonly back: (b: ArrayBuffer) => void, private readonly say: (v: Float32Array) => void) {}

  on(g: Game, m: WebAssembly.Memory): void {
    const [head] = Kernel.sea_sizes();
    if (head !== SEA_HEAD) throw new Error(`the sea is told in ${SEA_HEAD} numbers and read in ${head}: build the physics (node tools/build-wasm.mjs phys)`);
    this.g = g; this.m = m;
    for (const k of this.kept.splice(0)) this.take(k);
  }
  take(m: SeaMsg): void {
    const g = this.g;
    if (!g) {
      if (m.type === 'sea') this.back(m.buf); else this.kept.push(m);
      return;
    }
    if (m.type === 'sea') {
      const at = g.sea_inbox(), to = g.sea_block(), n = Math.min(new Float64Array(m.buf, 0, SEA_HEAD)[SEA_HEAD - 1], (m.buf.byteLength - SEA_HEAD * 8) / 4);
      new Float64Array(this.m!.buffer, at, SEA_HEAD).set(new Float64Array(m.buf, 0, SEA_HEAD));
      if (n > 0) new Float32Array(this.m!.buffer, to, n).set(new Float32Array(m.buf, SEA_HEAD * 8, n));
      g.sea_told();
      this.back(m.buf);
    } else if (m.type === 'waterAsk') this.say(g.waters_here(m.at));
    else if (m.type === 'seaNoise') m.heights.forEach((h, k) => g.sea_noise(k, m.size, h));
    else if (m.type === 'seaBeach') g.sea_beach(m.row);
    else if (m.type === 'seaLean') g.sea_lean(m.lean[0], m.lean[1], m.lean[2], m.lean[3], m.lean[4]);
    else if (m.type === 'seaWindow') {
      const s = m.shore, c = m.calm, none = new Uint16Array(0);
      g.sea_shore(s?.x ?? 0, s?.z ?? 0, s?.res ?? 1, s?.w ?? 1, s?.d ?? none);
      g.sea_calm(c?.x ?? 0, c?.z ?? 0, c?.res ?? 1, c?.w ?? 1, c?.by ?? 1, c?.d ?? none);
    } else {
      const k = ++this.asked, url = `${m.root}water.json`;
      if (!this.city.has(url)) this.city.set(url, fetch(url).then((r) => (r.ok ? r.json() : { bodies: [] })).then((r: { bodies: CityBody[] }) => r.bodies));
      void this.city.get(url)!.then((bodies) => { if (k === this.asked) g.waters(waterRows(bodies, m)); }).catch((e: unknown) => console.warn('the city\'s waters', e));
    }
  }
}

/** the lakes and rivers as rows (inland.rs Inland::read), as the plain sheet has them (src/render/water/inlandSurface.ts): the data's own 0.3 m under
 *  their shore's level, as the pipeline laid them, or as the editor reshaped them; then the ones drawn in it */
function waterRows(bodies: readonly CityBody[], m: Extract<SeaMsg, { type: 'waters' }>): Float64Array {
  const out: number[] = [], edited = new Map((m.city ?? []).map((c) => [c.osm, c]));
  const put = (kind: number, level: number, width: number, pts: readonly (readonly [number, number])[]): void => { out.push(kind, level, width, pts.length); for (const [x, y] of pts) out.push(x, -y); };
  for (const b of bodies) {
    const e = edited.get(b.osm);
    if (!e?.hidden) put(b.kind === 'river' ? 1 : 0, e ? e.level : b.level - 0.3, 0, e ? e.pts : b.ring);
  }
  for (const w of m.own ?? []) if (!w.hidden && w.pts.length > (w.shape === 'lake' ? 2 : 1)) put(w.shape === 'lake' ? 0 : 2, w.level, w.width ?? 14, w.pts);
  return Float64Array.from(out);
}
