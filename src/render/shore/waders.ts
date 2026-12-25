// Whoever stands in the wash told to the sea's pass, so that feet and hooves are drawn under the water that is over them (`waders` in
// src/render/gpuocean/composite.ts; High and Ultra: the plain sheet of Low and Medium has a depth of its own). How high the water stands
// there is worked out in wasm/accra-shore wade.rs, from the sea block. Four of them, the nearest to the eye; with nobody by the water
// nothing is asked and nothing copied. (Quality.shoreWater; TypeScript: the hand-over only.)
import { built, loadShore, memoryOf, shoreLoaded } from '../../shore/kernel';

const MOST = 4;

export class Waders {
  private kernel: built.Wade | null = null;
  private size = 0;
  private room = new Float32Array(0);
  private at = new Float32Array(0);
  private out = new Float32Array(0);
  private n = 0;
  private was = 0;
  constructor() { void loadShore(); }
  /** a new frame's list begins; false: not ready yet */
  begin(block: Float32Array | null): boolean {
    this.n = 0;
    if (!block || !shoreLoaded()) return false;
    if (this.size !== block.length) { this.kernel?.free(); this.kernel = new built.Wade(this.size = block.length); this.room = new Float32Array(0); }
    const k = this.kernel!, m = memoryOf().buffer;
    if (this.room.buffer !== m || !this.room.length) { this.room = new Float32Array(m, k.room(), this.size); this.at = new Float32Array(m, k.at(), MOST * 5); this.out = new Float32Array(m, k.out(), MOST * 4); }
    return true;
  }
  /** one who stands at (x, z) (three.js) on ground `y` high, the sea's own level there `sea` (m over the mean sea); `round`: how far it holds (m) */
  add(x: number, y: number, z: number, sea: number, round = 0.9): void {
    if (this.n >= MOST) return;
    const o = this.n++ * 5;
    this.at[o] = x; this.at[o + 1] = y; this.at[o + 2] = z; this.at[o + 3] = sea; this.at[o + 4] = round;
  }
  /** the list done: the pass's own numbers written over; how many of them stand in water */
  end(block: Float32Array | null, to: Float32Array): number {
    if (!this.n || !block) { if (this.was) to.fill(0); return (this.was = 0); }
    this.room.set(block);
    const k = this.kernel!.step(this.n);
    if (k || this.was) to.set(this.out);
    return (this.was = k);
  }
}
