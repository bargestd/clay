// Whoever stands in the wash told to the sea's pass, so that feet and hooves are drawn under the water that is over them (`waders` in
// src/render/gpuocean/composite.ts; High and Ultra: the plain sheet of Low and Medium has a depth of its own). How high the water stands
// there is worked out in wasm/accra-shore wade.rs, from the sea block. Eight places, four of them along whoever swims or drives; with nobody by the water
// nothing is asked and nothing copied. (Quality.shoreWater; TypeScript: the hand-over only.)
import { built, loadShore, memoryOf, shoreLoaded } from '../../shore/kernel';

const MOST = 8;

export class Waders {
  private kernel: built.Wade | null = null;
  private size = 0;
  private room = new Float32Array(0);
  private at = new Float32Array(0);
  private out = new Float32Array(0);
  private n = 0;
  private was = 0;
  constructor() { void loadShore(); }
  /** a new frame's list begins; false: not ready yet. `far`: someone swims, who may be where there is no wash (no block then) */
  begin(block: Float32Array | null, far = false): boolean {
    this.n = 0;
    if ((!block && !far) || !shoreLoaded()) return false;
    const size = block?.length ?? 0;
    if (this.size !== size || !this.kernel) { this.kernel?.free(); this.kernel = new built.Wade(this.size = size); this.at = new Float32Array(0); }
    const k = this.kernel, m = memoryOf().buffer;
    if (this.at.buffer !== m || !this.at.length) { this.room = new Float32Array(m, k.room(), this.size); this.at = new Float32Array(m, k.at(), MOST * 5); this.out = new Float32Array(m, k.out(), MOST * 4); }
    return true;
  }
  /** one who stands at (x, z) (three.js) on ground `y` high, the sea's own level there `sea` (m over the mean sea); `round`: how far it holds (m) */
  add(x: number, y: number, z: number, sea: number, round = 0.9): void {
    if (this.n >= MOST) return;
    const o = this.n++ * 5;
    this.at[o] = x; this.at[o + 1] = y; this.at[o + 2] = z; this.at[o + 3] = sea; this.at[o + 4] = round;
  }
  /** one who swims at (x, z), turned by `turn`: four places along them, for a wave leans under a body two metres long. `ground` and `sea` as in `add`, asked at each */
  swims(x: number, z: number, turn: number, ground: (x: number, z: number) => number, sea: (x: number, z: number) => number, apart = 0.8, round = 1.3): void {
    const s = Math.sin(turn), c = Math.cos(turn);
    for (let k = -1.5; k < 2; k++) { const px = x + s * k * apart, pz = z + c * k * apart; this.add(px, ground(px, pz), pz, sea(px, pz), round); }
  }
  /** a car, the same way: told by its two axles the middle of its flank was out of reach of both, and the water's line stood in steps on the doors (25 Dec 2026) */
  drives(x: number, z: number, turn: number, ground: (x: number, z: number) => number, sea: (x: number, z: number) => number): void { this.swims(x, z, turn, ground, sea, 1.35, 2.2); }
  /** the list done: the pass's own numbers written over; how many of them stand in water */
  end(block: Float32Array | null, to: Float32Array): number {
    if (!this.n) { if (this.was) to.fill(0); return (this.was = 0); }
    if (block) this.room.set(block);
    const k = this.kernel!.step(this.n);
    if (k || this.was) to.set(this.out);
    return (this.was = k);
  }
}
