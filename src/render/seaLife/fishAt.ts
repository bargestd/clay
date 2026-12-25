// Where a fish of the sea life is, for the page's editor (Inspect, a click) and the look-dev pictures: the kernel's own sums on one fish or a list
// of them (wasm/accra-sea/src/life.rs `pose`, `life_fish_pick`), the same as the fish's vertex shader (fishGlsl.ts).
import { Leaps, life_fish_at, life_fish_pick } from '../../wasm/sea/accra_sea.js';
import type { Camera } from 'three';
import { pageSound } from '../../sound/page';
import { initSea, seaMemory } from '../gpuocean/sea';

/** the kernel on this thread: before any of the calls here */
export const fishReady = initSea;
export interface FishPose { p: [number, number, number]; fwd: [number, number, number] }
/** where a fish is at time `t` (s) and which way it heads (three.js): `a` its FISH_INST numbers; `sea`: how high the sea stands (m) */
export function fishAt(a: Float32Array, t: number, sea: number): FishPose {
  const [x, y, z, fx, fy, fz] = life_fish_at(a, t, sea);
  return { p: [x, y, z], fwd: [fx, fy, fz] };
}
/** the first of a list of fish a ray meets nearer than `within`: how far off, or Infinity */
export function fishMet(rows: Float32Array, t: number, sea: number, ray: Float64Array, within: number): number {
  const [which, at] = life_fish_pick(rows, t, sea, ray, within);
  return which >= 0 ? at : Infinity;
}

/** the fish in their leaps, and how high the drawn water stands where each goes through it (life.rs Leaps): a handful of calls while one leaps,
 *  one otherwise. Only once the kernel is there (it is the sea's own, on this thread: `fishReady`) */
export class Leaping {
  private readonly k = new Leaps();
  private row: Float32Array | null = null;
  private said: Float32Array | null = null;
  set(rows: Float32Array): void { this.k.set(rows); }
  /** `mean`: the water's height the shader takes; `level`: the drawn one's at a place; `out`: the shader's uLeaps; `eye`: who hears them */
  frame(t: number, mean: number, level: (x: number, z: number) => number, out: Float32Array, eye: Camera): void {
    const n = this.k.tick(t, mean), heard = pageSound.on ? this.k.heard() : 0;
    for (let i = 0; i < n; i++) { const x = this.k.x(i); if (x === x) { const h = level(x, this.k.z(i)) - mean; this.k.stands(i, h === h ? h : 0); } }
    const memory = seaMemory().buffer;
    if (!this.row || this.row.buffer !== memory) { this.row = new Float32Array(memory, this.k.row(), out.length); this.said = new Float32Array(memory, this.k.heard_at(), 5 * Leaps.most()); }
    out.set(this.row);
    // (out of the water and back into it with a splash)
    for (let i = 0; i < heard; i++) { const s = this.said!, o = i * 5; pageSound.splash(eye, s[o], s[o + 1], s[o + 2], s[o + 3], s[o + 4]); }
  }
}
