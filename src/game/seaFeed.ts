// The water the page draws, told to the physics (wasm/accra-phys water.rs), so that whoever swims, floats or rides is in the water one sees:
// after each frame's sea its few numbers (how its waves have scrolled, the surf's clock and tide, the wind's waves, the wash along the shore as
// numbers) and which moment of the physics was drawn with it. The physics does the sums, and runs on by itself to its own time.
//
// Asked for by the physics itself (S.sea: 0 no sea about, 1 its waves, 2 the wash too), so that away from the shore nothing is read, copied or
// sent. Near it a frame: 1.3 kB, by the wash 88 kB more, in one buffer that goes to and fro. The noise, the beaches, the lakes' outlines once;
// a window of the shore's fields (24 kB) when the player has gone 250 m.
//
// (TypeScript: it reads the page's own objects and posts messages; every sum is in Rust.)
import type { WorldEditsData } from '../data/worldEdits';
import type { CoastGrid } from '../gen/terrainSampler';
import type { GpuSea } from '../render/gpuocean';
import type { Shore } from '../sea/live';

/** the telling's places (wasm/accra-phys water/sea.rs) */
const AT = 1, TIDE = 2, LIFT = 3, SURF = 4, WIND = 12, OPEN = 18, INLAND = OPEN + 71, BLOCK_N = INLAND + 71;
export const SEA_HEAD = BLOCK_N + 1;
/** a side of the windows, their texels; and how far the player goes before they are cut again, m */
const SIDE = 64, STEP = 250;

/** a window of a grid of half floats: its first texel's corner in the world (x, z), a texel's size, how many in a row */
export interface SeaWindow { x: number; z: number; res: number; w: number; by: number; d: Uint16Array }
/** to the game worker (src/workers/seaIn.ts) */
export type SeaMsg =
  | { type: 'sea'; buf: ArrayBuffer }
  | { type: 'seaNoise'; size: number; heights: Float32Array[] }
  | { type: 'seaBeach'; row: Float64Array }
  /** how its waves lean (gpuocean host.ts tellLean), when that changes */
  | { type: 'seaLean'; lean: Float64Array }
  | { type: 'seaWindow'; shore: SeaWindow | null; calm: SeaWindow | null }
  /** the city's lakes and rivers: the worker reads the data's own (water.json), and lays the editor's over them */
  | { type: 'waterAsk'; at: Float64Array }
  | { type: 'waters'; root: string; city: WorldEditsData['cityWater']; own: WorldEditsData['water'] };

interface Grid { data: Uint16Array; w: number; h: number; bounds: readonly number[]; res: number }
/** what is drawn with the frame just done: the physics' time, what it asks for, where the player is (world x, z) */
export interface SeaAsk { time: number; want: number; x: number; z: number }

export class SeaFeed {
  /** the wash is wanted: whoever else asks the sea for its block must not switch it off */
  close = false;
  private post: ((m: SeaMsg, t: Transferable[]) => void) | null = null;
  private readonly spare: ArrayBuffer[] = [];
  private noise = false;
  private readonly lean = new Float64Array(5);
  private readonly leant = new Float64Array(5);
  private row: Float64Array | null = null;
  private at: [number, number] | null = null;
  private lakes: unknown[] = [];

  /** `coast`: the coast field, `root`: where the data is, `edits`: world.json as it is now */
  constructor(private readonly o: { coast: CoastGrid | undefined; root: string; sea: () => GpuSea | null; shore: () => Shore | null; edits: () => Partial<WorldEditsData> }) {}

  /** the game's worker is up (again): it knows nothing yet */
  join(post: (m: SeaMsg, t: Transferable[]) => void): void {
    this.post = post;
    this.noise = false; this.leant.fill(0); this.row = null; this.at = null; this.lakes = [];
    this.close = false;
  }
  /** a buffer back from the worker */
  back(b: ArrayBuffer): void { if (this.spare.length < 4) this.spare.push(b); }

  /** a frame, once its water has been drawn */
  frame(g: SeaAsk): void {
    const post = this.post;
    if (!post) return;
    const e = this.o.edits();
    if (this.lakes[0] !== e.cityWater || this.lakes[1] !== e.water || !this.lakes.length) {
      this.lakes = [e.cityWater, e.water];
      post({ type: 'waters', root: this.o.root, city: e.cityWater, own: e.water }, []);
    }
    const drawn = this.o.sea(), sea = drawn && !drawn.ocean.failed && drawn.on ? drawn : null, shore = this.o.shore(), low = sea ? null : shore?.low ?? null;
    if (!this.at || (g.x - this.at[0]) ** 2 + (g.z - this.at[1]) ** 2 > STEP * STEP) this.window(sea, low ? (i, j, n) => low.shoreWindow(this.o.coast!, i, j, n) : null, g.x, g.z);
    this.close = g.want > 1;
    if (g.want < 1 || !(sea || low)) return;
    if (sea && !this.noise) { this.noise = true; const n = sea.ocean.waveNoise(); post({ type: 'seaNoise', size: n.size, heights: n.heights }, []); }
    if (sea) {
      const a = this.lean, b = this.leant;
      sea.ocean.tellLean(a);
      if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || a[3] !== b[3] || a[4] !== b[4]) { b.set(a); post({ type: 'seaLean', lean: a }, []); }
    }
    const row = shore?.shape.row ?? null;
    if (row && row !== this.row) { this.row = row; post({ type: 'seaBeach', row }, []); }
    const wash = g.want > 1 ? shore?.block(sea, true, g.x, g.z) ?? null : null, n = wash?.length ?? 0;
    let b = this.spare.pop();
    if (!b || b.byteLength < SEA_HEAD * 8 + n * 4) b = new ArrayBuffer(SEA_HEAD * 8 + Math.max(n, 512) * 4);
    const h = new Float64Array(b, 0, SEA_HEAD);
    h[0] = sea ? 1 : 2; h[AT] = g.time; h[BLOCK_N] = n;
    h[OPEN] = h[INLAND] = 0; h[WIND + 3] = 0;
    if (sea) {
      h[TIDE] = shore ? sea.ocean.tide : 0; h[LIFT] = 0;
      h[SURF] = 0; h[SURF + 6] = -2;
      sea.ocean.tellSurf(h, SURF, WIND);
      sea.ocean.tellWaves(h, OPEN);
      if (sea.inland?.on && !sea.inland.ocean.failed) sea.inland.ocean.tellWaves(h, INLAND);
    } else {
      h[TIDE] = low!.tide; h[LIFT] = low!.level - low!.tide;
      h.set(low!.surfState(), SURF);
    }
    if (n) new Float32Array(b, SEA_HEAD * 8, n).set(wash!);
    post({ type: 'sea', buf: b }, [b]);
  }

  /** the shore's fields round the player: gpuocean's own grids, or on the plain sheet what its shader reads */
  private window(sea: GpuSea | null, low: ((i: number, j: number, n: number) => Uint16Array) | null, x: number, z: number): void {
    if (!sea && !low) return;
    this.at = [x, z];
    const from = (g: { w: number; h: number; bounds: readonly number[]; res: number }): [number, number] =>
      [(x - g.bounds[0]) / g.res, (z + g.bounds[3]) / g.res].map((v, k) => Math.max(0, Math.min((k ? g.h : g.w) - SIDE, Math.round(v) - SIDE / 2))) as [number, number];
    const whole = (g: { bounds: readonly number[]; res: number }, [i, j]: [number, number], by: number, d: Uint16Array): SeaWindow => ({ x: g.bounds[0] + i * g.res, z: -g.bounds[3] + j * g.res, res: g.res, w: SIDE, by, d });
    const cut = (g: Grid, by: number): SeaWindow => {
      const at = from(g), d = new Uint16Array(SIDE * SIDE);
      for (let q = 0; q < SIDE; q++) { const o = (at[1] + q) * g.w + at[0]; d.set(g.data.subarray(o, o + SIDE), q * SIDE); }
      return whole(g, at, by, d);
    };
    const c = this.o.coast;
    let shore: SeaWindow | null = null, calm: SeaWindow | null = null;
    if (sea) { const f = sea.ocean.fields; if (f.shore) shore = cut(f.shore, 1); if (f.calm) calm = cut(f.calm, f.calmBy); } else if (low && c) { const at = from(c), d = low(at[0], at[1], SIDE); if (d.length) shore = whole(c, at, 1, d); }
    this.post!({ type: 'seaWindow', shore, calm }, [shore, calm].filter((v) => v !== null).map((v) => v.d.buffer));
  }
}
