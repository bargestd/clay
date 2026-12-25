// The water the boats under way throw up (Quality.wakeSpray): what is thrown, where and how high is wasm/accra-sea spray.rs; it is
// drawn as the shore's splashes are, by their own class (src/render/shore/splash.ts), in rows of the boats' own, so that a jet ski
// takes none of the drops from under somebody's feet. After the sea's pass, against the scene's depth: a hull hides what is behind it.
//
// Cost: nothing with no boat near: no pass, no draw. Else one instanced draw of as many small quads as are in the air, `wakeSpray` at most.
// Out of the picture: nothing is thrown, and with none left in the air there is no pass. (TypeScript: the drawing's set-up, and the hand-over.)
import * as THREE from 'three';
import { EffectPass, type EffectComposer } from 'postprocessing';
import type { SplashLight, Splashes } from '../shore/splash';
import { initSea, seaPictures } from '../gpuocean/sea';
import { memory } from '../../stream/memory';

export interface SprayView {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; view: THREE.PerspectiveCamera;
  /** null: there are no passes (Low), they are drawn with the scene */
  composer: EffectComposer | null;
  light: () => SplashLight; fog: () => THREE.Color | null;
}
/** a telling reaches this far ahead of the clock (s): a drop is told before it is seen */
const AHEAD = 0.06;
interface Kernel { spray(t: number, ox: number, oz: number, x: number, z: number, flat: number, room: number): number; spray_ptr(): number }

let one: THREE.DataTexture | null = null;
/** the picture of torn water the white of it is drawn with, made in Rust (froth.rs film) by the water worker, with its smaller copies: one for the
 *  boats' and the shore's (render/shore/beach.ts). An empty texel until it comes, some tens of ms after it is first asked for */
export function torn(): THREE.DataTexture {
  if (one) return one;
  const t = (one = new THREE.DataTexture(new Uint8Array(4), 1, 1));
  t.needsUpdate = true;
  void seaPictures({ film: true }).then(({ film }) => {
    const { side, data } = film!, maps: { data: Uint8Array; width: number; height: number }[] = [];
    for (let at = 0, s = side; s >= 1; at += s * s * 4, s >>= 1) maps.push({ data: data.subarray(at, at + s * s * 4), width: s, height: s });
    // (another size: its place on the card is made again)
    t.dispose();
    t.image = { data: maps[0].data as Uint8Array<ArrayBuffer>, width: side, height: side };
    t.mipmaps = maps as unknown as THREE.DataTexture['mipmaps'];
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    memory.add('water', data.byteLength);
  }).catch((e: unknown) => console.error('the spray\'s picture', e));
  return t;
}

export class BoatSpray {
  private s: Splashes | null = null;
  private many = 0;
  private upto = -1;
  /** how many groups of sixteen are drawn at once: Rust gives them to the nearest boats */
  private readonly room: number;

  /** `drops`: Quality.wakeSpray; `clock`: the boats' own (s) */
  constructor(private readonly o: SprayView, drops: number, clock: () => number) {
    this.room = Math.floor(drops / 16);
    void Promise.all([import('../shore/splash'), initSea()]).then(([m]) => {
      const s = new m.Splashes(o.renderer, o.view, o.light, o.fog, drops, 0, 0, torn(), o.composer ? null : o.scene, 0);
      s.now = clock;
      // (as white as the foam it falls in: torn and half in its own shade it comes to three fifths of this)
      s.glow = o.composer ? 1.4 : 1.7;
      s.clear = 2.6;
      if (o.composer && s.pass) {
        // (in its place at once: put last and moved up after, the frame no longer reached the screen)
        const first = o.composer.passes.findIndex((p) => p instanceof EffectPass);
        o.composer.addPass(s.pass, first < 0 ? undefined : first);
      }
      this.s = s;
    }).catch((e: unknown) => console.error('the boats\' spray', e));
  }
  /** a frame at `t` (the boats' clock) seen from `eye`; `flat`: the level of a sheet without waves; `any`: a boat goes at all */
  frame(t: number, eye: { x: number; z: number }, k: Kernel, flat: number, any: boolean): void {
    const s = this.s;
    if (!s) return;
    this.order(s);
    if (!any || (t < this.upto - 0.01 && this.upto - t < 1)) { s.still(); return; }
    this.upto = t + AHEAD;
    const at = s.from(eye), n = k.spray(t + AHEAD, at.x, at.y, eye.x, eye.z, flat, this.room);
    // (from one part of the kernel to the other: the page has none of it in its hands)
    if (n) s.fly(k.spray_ptr(), n, at.x, at.y);
    s.still();
  }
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
