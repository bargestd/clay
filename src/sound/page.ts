// What the page itself has to say to the ear: only what is worked out here and nowhere else (the sea life's leaps: src/render/seaLife). A ring of its own in the
// sound bus (src/sound/bus.ts), set by the mixer while sound runs; nothing otherwise. A record a splash, nothing a frame.
import type { Camera } from 'three';
import { BusWriter, SH } from './bus';

/** so many a second at most, and a few at once: true if one more may be heard now (`t`: s) */
export class Spare {
  private left = 0;
  private at = 0;
  constructor(public most: number) {}
  one(t: number): boolean {
    this.left = Math.min(Math.max(2, this.most / 3), this.left + (t - this.at) * this.most);
    this.at = t;
    if (this.left < 1) return false;
    this.left--;
    return true;
  }
}

let out: BusWriter | null = null, seed = 1;
const spare = new Spare(0);
export const pageSound = {
  /** `most`: how many a second (Quality.splashSounds) */
  set(sab: SharedArrayBuffer | null, most: number): void { out = sab && most > 0 ? new BusWriter(sab, false, true) : null; spare.most = most; },
  get on(): boolean { return out !== null; },
  /** something into the water at a place (three.js) as `eye` hears it: `s` how loud (0 .. 1), `big` how big (wasm/accra-sea heard.rs) */
  splash(eye: Camera, x: number, y: number, z: number, s: number, big: number): void {
    if (!out) return;
    const m = eye.matrixWorld.elements, dx = x - m[12], dy = y - m[13], dz = z - m[14], d = Math.max(0.5, Math.hypot(dx, dy, dz));
    // (one that could not be heard over the sea takes nobody's place)
    if (!(d <= 40 + 160 * s) || !spare.one(performance.now() / 1000)) return;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    // (its side: along the eye's own x axis)
    out.shot(big < 1 ? SH.plop : SH.splash, s, d, (dx * m[0] + dy * m[1] + dz * m[2]) / d, seed >>> 8, 0, big < 1 ? big : big - 1);
  },
  /** a thing knocked, slid or broken (src/mall/loose.ts) at a place in the axes `eye` stands in: `set` of the materials' sounds (wasm/accra-phys matter/table.rs), the harder ones, its pitch */
  knock(eye: Camera, x: number, y: number, z: number, set: number, loud: number, hard: boolean, pitch: number): void {
    if (!out || !spare.one(performance.now() / 1000)) return;
    const m = eye.matrixWorld.elements, dx = x - m[12], dy = y - m[13], dz = z - m[14], d = Math.max(0.6, Math.hypot(dx, dy, dz)); seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    out.shot(SH.matter + set, loud, d * 0.45, Math.max(-1, Math.min(1, (dx * m[0] + dy * m[1] + dz * m[2]) / d)), seed >>> 8, 0, pitch + (hard ? 10 : 0));
  },
};
