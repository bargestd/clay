// The water the boats under way throw up (Quality.wakeSpray): what is thrown, where and how high is wasm/accra-sea spray.rs; it is
// drawn as the shore's splashes are, by their own class (src/render/shore/splash.ts), in rows of the boats' own, so that a jet ski
// takes none of the drops from under somebody's feet. After the sea's pass, against the scene's depth: a hull hides what is behind it.
//
// Cost: nothing with no boat near: no pass, no draw. Else one instanced draw of `wakeSpray` small quads, most of them of no size. (TypeScript:
// the drawing's set-up, and one hand-over some sixteen times a second.)
import * as THREE from 'three';
import { EffectPass, type EffectComposer } from 'postprocessing';
import * as built from '../../wasm/sea/accra_sea.js';
import type { SplashLight, Splashes } from '../shore/splash';
import { initSea } from '../gpuocean/sea';
import { memory } from '../../stream/memory';

export interface SprayView {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; view: THREE.PerspectiveCamera;
  /** null: there are no passes (Low), they are drawn with the scene */
  composer: EffectComposer | null;
  light: () => SplashLight; fog: () => THREE.Color | null;
}
/** a telling reaches this far ahead of the clock (s): a drop is told before it is seen */
const AHEAD = 0.06;
const GROUP = 12;
interface Kernel { spray(t: number, ox: number, oz: number, x: number, z: number, flat: number, room: number): number; spray_ptr(): number }

let one: THREE.DataTexture | null = null;
/** the picture of torn water the white of it is drawn with, made in Rust (froth.rs film), with its smaller copies: one for the boats'
 *  and the shore's (render/shore/beach.ts); the sea's module is loaded before it is asked for */
export function torn(): THREE.DataTexture {
  if (one) return one;
  const all = built.froth_plate(2), side = built.froth_sizes()[3], maps: { data: Uint8Array; width: number; height: number }[] = [];
  for (let at = 0, s = side; s >= 1; at += s * s * 4, s >>= 1) maps.push({ data: all.subarray(at, at + s * s * 4), width: s, height: s });
  const t = new THREE.DataTexture(maps[0].data, side, side);
  t.mipmaps = maps as unknown as THREE.DataTexture['mipmaps'];
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  memory.add('water', all.byteLength);
  return (one = t);
}

export class BoatSpray {
  private s: Splashes | null = null;
  private many = 0;
  private upto = -1;
  private readonly data = new Float32Array(128 * GROUP);
  private readonly sheet = { type: 'splash' as const, zero: 0, n: [0, 0, 0, 0] as [number, number, number, number], ox: 0, oz: 0, data: this.data.buffer };
  /** how many groups of sixteen are drawn at once: Rust gives them to the nearest boats */
  private readonly room: number;

  /** `drops`: Quality.wakeSpray; `clock`: the boats' own (s) */
  constructor(private readonly o: SprayView, drops: number, clock: () => number) {
    this.room = Math.floor(drops / 16);
    void Promise.all([import('../shore/splash'), initSea()]).then(([m]) => {
      const s = new m.Splashes(o.renderer, o.view, o.light, o.fog, drops, 0, 0, torn(), o.composer ? null : o.scene, 0);
      s.now = clock;
      s.glow = 1.4;
      s.clear = 2.6;
      if (o.composer && s.pass) {
        // (in its place at once: put last and moved up after, the frame no longer reached the screen)
        const first = o.composer.passes.findIndex((p) => p instanceof EffectPass);
        o.composer.addPass(s.pass, first < 0 ? undefined : first);
      }
      this.s = s;
    }).catch((e: unknown) => console.error('the boats\' spray', e));
  }
  /** a frame at `t` (the boats' clock) seen from `eye`; `heap`: the kernel's memory; `flat`: the level of a sheet without waves; `any`: a
   *  boat goes at all */
  frame(t: number, eye: { x: number; z: number }, k: Kernel, heap: () => ArrayBufferLike, flat: number, any: boolean): void {
    const s = this.s;
    if (!s) return;
    this.order(s);
    if (!any || (t < this.upto - 0.01 && this.upto - t < 1)) { s.still(); return; }
    this.upto = t + AHEAD;
    const at = s.from(eye), n = k.spray(t + AHEAD, at.x, at.y, eye.x, eye.z, flat, this.room);
    if (n) {
      const p = k.spray_ptr(), h = heap();
      if (this.view?.buffer !== h || this.view.byteOffset !== p) this.view = new Float32Array(h, p, this.data.length);
      this.data.set(this.view);
      this.sheet.n[0] = n; this.sheet.ox = at.x; this.sheet.oz = at.y;
      s.put(this.sheet, true);
    }
    s.still();
  }
  private view: Float32Array | null = null;
  /** just before the first of the effects, over the sea's frame, looked at again when a pass has come or gone (as Beach.order) */
  private order(s: Splashes): void {
    const l = this.o.composer?.passes;
    if (!l || !s.pass || l.length === this.many) return;
    this.many = l.length;
    l.splice(l.indexOf(s.pass), 1);
    const k = l.findIndex((p) => p instanceof EffectPass);
    l.splice(k < 0 ? l.length : k, 0, s.pass);
  }
}
