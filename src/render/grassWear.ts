// Grass worn by tyres (Kobina, 25 Oct 2026: "what about grass wear and tear"): where a game vehicle has driven on soft
// ground (src/game/tyres.ts), the grass blades (src/render/grass.ts, High and Ultra) lie down, shorter and darker. On
// the presets without blades the tyres' own worn tracks on the ground carry it (tyres.ts).
//
// What the blades read: a wear map round the player, 64 m across at a quarter of a metre a texel (a byte each), in the
// ground kernel's memory (wasm/accra-ground wear.rs), stamped there with each worn segment as the tyres make it and laid
// again round the player when they have gone 16 m from its middle, from the worn segments the tyres still keep (the
// blades reach 28 to 32 m: no wear beyond that is seen on them): tyres.rs, 25 Dec 2026. Here is only its texture, sent
// from that memory, the rows touched alone.
//
// Cost (perf-gate): main thread, per frame with new wear one upload of the rows touched (a few hundred bytes to a few
// kB), 64 kB every 16 m driven while there is wear. GPU: one texture fetch per blade vertex while there is any wear (a
// uniform says so; none otherwise). Memory: 64 kB, registered. Nothing made until the game makes the first worn track.
import * as THREE from 'three';
import { memory } from '../stream/memory';

const N = 256;
const TEXEL = 0.25;
const SIZE = N * TEXEL;

/** what the grass blades' program reads (grass.ts BLADE_PARS): the map, and its west and north edges (three.js x, z),
 *  1 / its size (m) and 1 while there is any wear to read */
export const grassWearUniforms = {
  uWearTex: { value: null as THREE.Texture | null },
  uWearRect: { value: new THREE.Vector4(0, 0, 1 / SIZE, 0) },
};

/** the map's texture (wear.rs: a byte a texel, sent from the kernel's memory) */
export class GrassWear {
  private tex: THREE.DataTexture | null = null;
  /** the rows written and not yet sent (first past last: none): kept while no grass is drawn to send them for */
  private row0 = N;
  private row1 = -1;

  /** `map`: the map where it lies now (the kernel's memory may have moved since: asked for at every sending) */
  constructor(private readonly map: () => Uint8Array) {}

  private make(): THREE.DataTexture {
    const t = new THREE.DataTexture(this.map(), N, N, THREE.RedFormat, THREE.UnsignedByteType);
    Object.defineProperty(t.image, 'data', { get: this.map });
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.unpackAlignment = 1;
    t.onUpdate = () => { this.row0 = N; this.row1 = -1; };
    grassWearUniforms.uWearTex.value = t;
    memory.add('game', N * N);
    return t;
  }

  /** the map's west and north edges (three.js x, z), whether there is wear in it, and its rows written since (first, last;
   *  first past last: none) */
  frame(x: number, z: number, any: boolean, r0: number, r1: number): void {
    const r = grassWearUniforms.uWearRect.value;
    if (any) { r.x = x; r.y = z; }
    r.w = any ? 1 : 0;
    if (r1 < r0 || (!any && !this.tex)) return;
    const t = (this.tex ??= this.make());
    this.row0 = Math.min(this.row0, r0);
    this.row1 = Math.max(this.row1, r1);
    t.clearUpdateRanges();
    // (three counts four to a texel whatever the format, and sends one row a range: a range over several rows is
    // refused by GL, and the marks then never reached the grass. Past a few rows the whole map goes, 64 kB)
    if (this.row1 - this.row0 < 16) for (let j = this.row0; j <= this.row1; j++) t.addUpdateRange(j * N * 4, N * 4);
    t.needsUpdate = true;
  }
}
