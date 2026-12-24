// Grass worn by tyres (Kobina, 25 Oct 2026: "what about grass wear and tear"): where a game vehicle has driven on soft
// ground (src/game/tyres.ts), the grass blades (src/render/grass.ts, High and Ultra) lie down, shorter and darker. On
// the presets without blades the tyres' own worn tracks on the ground carry it (tyres.ts).
//
// What the blades read: a wear map round the player, 64 m across at a quarter of a metre a texel (RGBA bytes, wear in
// red), kept on the CPU and stamped with each worn segment as it is made; the rows a frame's stamps touched are
// uploaded as one range. When the player has gone 16 m from its middle it is laid again round them from the worn
// segments the tyres still keep (the blades reach 28 to 32 m: no wear beyond that is seen on them).
//
// The map and its stamping are Rust (wasm/accra-ground wear.rs, 21 Dec 2026): a byte a texel in the kernel's memory, the
// texture sent from there; the worn segments written into that memory as they come and stamped in one call a frame (a
// re-lay in one call too). (The TypeScript it was, an RGBA map stamped a segment at a time, was removed on 21 Dec 2026
// after this measured faster with the same map.)
//
// Cost (perf-gate): main thread, per worn segment six numbers written, per frame with any one call that stamps them (a
// few tens of texels each, the rows clipped to the segment) and one upload of the rows touched (a few hundred bytes to
// a few kB); a re-lay every 16 m driven while there is wear (the map cleared, the kept segments stamped in one call,
// 64 kB uploaded). GPU: one texture fetch per blade vertex while there is any wear (a uniform says so; none
// otherwise). Memory: 64 kB, registered. Nothing made until the game makes the first worn track.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { groundApi, groundMemory } from '../gen/groundKernel';
import type { Wear } from '../wasm/ground/accra_ground.js';

const N = 256;
const TEXEL = 0.25;
const SIZE = N * TEXEL;
const RELAY = 16;

/** what the grass blades' program reads (grass.ts BLADE_PARS): the map, and its west and north edges (three.js x, z),
 *  1 / its size (m) and 1 while there is any wear to read */
export const grassWearUniforms = {
  uWearTex: { value: null as THREE.Texture | null },
  uWearRect: { value: new THREE.Vector4(0, 0, 1 / SIZE, 0) },
};

/** where worn segments go (tyres.ts) */
export interface WearSink {
  /** a worn segment from (ax, az) to (bx, bz) (three.js x, z), `width` m wide, as deep as `strength` (0 .. 1) */
  add(ax: number, az: number, bx: number, bz: number, width: number, strength: number): void;
  /** the marks have been cleared (the tyres' origin moved): no wear */
  reset(ox: number, oz: number): void;
}

/** the map in Rust (wear.rs): a byte a texel, sent from the kernel's memory */
export class GrassWear implements WearSink {
  private w: Wear | null = null;
  private tex: THREE.DataTexture | null = null;
  /** the map and the segments waiting, as views of the kernel's memory (made again when it has grown) */
  private view = new Uint8Array(0);
  private segs = new Float64Array(0);
  private cap = 0;
  private n = 0;
  private cx = NaN;
  private cz = NaN;
  private any = false;

  private make(): void {
    if (this.tex) return;
    this.w = new (groundApi().Wear)();
    this.cap = this.w.segs_cap();
    this.views();
    const t = new THREE.DataTexture(this.view, N, N, THREE.RedFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.tex = t;
    grassWearUniforms.uWearTex.value = t;
    memory.add('game', N * N);
  }

  /** the views, made again when the kernel's memory has grown (a view of the old memory is empty) */
  private views(): void {
    if (this.view.length && this.segs.length) return;
    const buf = groundMemory();
    this.view = new Uint8Array(buf, this.w!.data_ptr(), N * N);
    this.segs = new Float64Array(buf, this.w!.segs_ptr(), this.cap * 6);
    if (this.tex) this.tex.image.data = this.view;
  }

  private centre(x: number, z: number): void {
    this.cx = Math.round(x / TEXEL) * TEXEL;
    this.cz = Math.round(z / TEXEL) * TEXEL;
    const r = grassWearUniforms.uWearRect.value;
    r.x = this.cx - SIZE / 2;
    r.y = this.cz - SIZE / 2;
  }

  /** rows written and not yet sent (first, last; first past last: none) */
  private row0 = N;
  private row1 = -1;
  /** the segments waiting stamped, in one call, and the rows it wrote kept to send */
  private flush(): void {
    const rows = this.w!.stamp(this.n, this.cx - SIZE / 2, this.cz - SIZE / 2);
    this.n = 0;
    if (rows) { this.row0 = Math.min(this.row0, rows >>> 16); this.row1 = Math.max(this.row1, (rows & 0xffff) - 1); }
  }

  add(ax: number, az: number, bx: number, bz: number, width: number, strength: number): void {
    // (the first since there was any: the map laid round it)
    if (!this.any) {
      this.make();
      if (this.cx !== this.cx || Math.abs(ax - this.cx) > RELAY || Math.abs(az - this.cz) > RELAY) this.centre(ax, az);
      this.any = true;
    }
    // (a view of memory that has grown since is empty: made again)
    if (this.n === this.cap || this.segs.length === 0) { this.flush(); this.views(); }
    const s = this.segs, o = this.n++ * 6;
    s[o] = ax; s[o + 1] = az; s[o + 2] = bx; s[o + 3] = bz; s[o + 4] = width; s[o + 5] = strength;
  }

  reset(): void {
    if (!this.w) return;
    this.n = 0;
    this.w.clear();
    this.row0 = 0; this.row1 = N - 1;
    this.any = false;
  }

  /** Once a frame, where the player is (three.js x, z): laid again round them when they have gone RELAY m from the
   *  middle (`relay` gives the worn segments still kept), the segments stamped and the rows written sent */
  frame(x: number, z: number, relay: (sink: WearSink) => void): void {
    if (!this.tex || !this.w) return;
    if (this.any && (Math.abs(x - this.cx) > RELAY || Math.abs(z - this.cz) > RELAY)) {
      this.n = 0;
      this.w.clear();
      this.row0 = 0; this.row1 = N - 1;
      this.centre(x, z);
      this.any = false;
      relay(this);
    }
    if (this.n) this.flush();
    if (this.row1 >= this.row0) {
      this.views();
      const r0 = this.row0, r1 = this.row1;
      this.tex.clearUpdateRanges();
      // (three counts four to a texel whatever the format, and sends one row a range: a range over several rows is
      // refused by GL, and the marks then never reached the grass. Past a few rows the whole map goes, 64 kB)
      if (r1 - r0 < 16) for (let j = r0; j <= r1; j++) this.tex.addUpdateRange(j * N * 4, N * 4);
      this.tex.needsUpdate = true;
      this.row0 = N; this.row1 = -1;
    }
    grassWearUniforms.uWearRect.value.w = this.any ? 1 : 0;
  }
}
