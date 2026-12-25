// The lake, lagoon or river the eye is in or just over, where the water is a plain sheet (Low and Medium: inlandSurface.ts; High and Ultra ask
// gpuocean's own): how high it stands, for what is drawn from inside it (plainUnder.ts), the fish there and the fish on a line. The place worker
// knows the city's waters (place.worker.ts waterAt); it is asked for the one place the eye is over, at most four times a second, only when the eye
// has moved and only within 14 m of the ground. Cost: a few comparisons a frame.
import { place } from '../placeWorker';

/** no water of the city's is deeper than 9 m (pipeline terrain.py INLAND_DEPTH): higher over its bed than this (m) the eye is not near it */
const NEAR = 14;
/** asked again when the eye has gone this far (m), and not sooner than this (ms) */
const STEP = 3, EVERY = 250;

/** the outlines the sheets are laid from, for the worker: sent along with the next question, once (null: it has them). And how many times they changed */
let rows: Float64Array | null = null, told = 0;
/** the waters laid now (inlandSurface.ts): each its level and outline, as wasm/accra-ground lakes.rs reads them */
export function freshRings(rings: readonly { ring: readonly (readonly [number, number])[]; level: number }[]): void {
  rows = Float64Array.from(rings.flatMap((r) => [r.level, r.ring.length, ...r.ring.flat()]));
  told++;
}

export class PlainFresh {
  /** the level of the water there (m; NaN: none, or the sea's) */
  level = NaN;
  private x = 1e9;
  private z = 1e9;
  private at = -1e9;
  private asking = false;
  private had = 0;
  /** a frame: the eye, how high the ground (the bed) is under it, the clock (ms) */
  frame(eye: { x: number; y: number; z: number }, ground: number, now: number): number {
    if (eye.y - ground > NEAR) { this.level = NaN; this.x = 1e9; return NaN; }
    const dx = eye.x - this.x, dz = eye.z - this.z;
    if (!this.asking && now - this.at > EVERY && (dx * dx + dz * dz > STEP * STEP || this.had !== told)) {
      this.asking = true; this.x = eye.x; this.z = eye.z; this.at = now; this.had = told;
      const rings = rows; rows = null;
      void place<number>({ type: 'freshLevel', x: eye.x, y: -eye.z, rings }, rings ? [rings.buffer] : []).then((l) => { if (this.x < 1e8) this.level = l; }, () => { this.x = 1e9; }).finally(() => { this.asking = false; });
    }
    return this.level;
  }
  /** the city's waters were edited: asked again */
  again(): void { this.x = 1e9; }
}
