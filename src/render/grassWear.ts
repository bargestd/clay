// Grass worn by tyres (Kobina, 25 Oct 2026: "what about grass wear and tear"): where a game vehicle has driven on soft
// ground (src/game/tyres.ts), the grass blades (src/render/grass.ts, High and Ultra) lie down, shorter and darker. On
// the presets without blades the tyres' own worn tracks on the ground carry it (tyres.ts).
//
// What the blades read: a wear map round the player, 64 m across at a quarter of a metre a texel (RGBA bytes, wear in
// red), kept on the CPU and stamped with each worn segment as it is made; the rows a frame's stamps touched are
// uploaded as one range. When the player has gone 16 m from its middle it is laid again round them from the worn
// segments the tyres still keep (the blades reach 28 to 32 m: no wear beyond that is seen on them).
//
// Cost (perf-gate): main thread, per worn segment a few tens of texels written; per frame with any, one upload of the
// rows touched (a few kB); a re-lay every 16 m driven while there is wear (the map cleared, the kept segments stamped,
// 256 kB uploaded). GPU: one texture fetch per blade vertex while there is any wear (a uniform says so; none
// otherwise). Memory: 256 kB, registered. Nothing made until the game makes the first worn track.
import * as THREE from 'three';
import { memory } from '../stream/memory';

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

export class GrassWear implements WearSink {
  private tex: THREE.DataTexture | null = null;
  private data: Uint8Array | null = null;
  /** the map's middle (three.js x, z), and the rows written since the last upload */
  private cx = NaN;
  private cz = NaN;
  private row0 = N;
  private row1 = -1;
  private any = false;

  private make(): void {
    if (this.tex) return;
    this.data = new Uint8Array(N * N * 4);
    const t = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    this.tex = t;
    grassWearUniforms.uWearTex.value = t;
    memory.add('game', N * N * 4);
  }

  add(ax: number, az: number, bx: number, bz: number, width: number, strength: number): void {
    this.make();
    // (the first since there was any: the map laid round it)
    if (this.cx !== this.cx || (!this.any && (Math.abs(ax - this.cx) > RELAY || Math.abs(az - this.cz) > RELAY))) this.centre(ax, az);
    const d = this.data!, x0 = this.cx - SIZE / 2, z0 = this.cz - SIZE / 2;
    const r = width * 0.5 + TEXEL * 0.5, v = Math.round(strength * 255);
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - x0) / TEXEL)), i1 = Math.min(N - 1, Math.floor((Math.max(ax, bx) + r - x0) / TEXEL));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - r - z0) / TEXEL)), j1 = Math.min(N - 1, Math.floor((Math.max(az, bz) + r - z0) / TEXEL));
    if (i0 > i1 || j0 > j1) return;
    const dx = bx - ax, dz = bz - az, l2 = Math.max(1e-6, dx * dx + dz * dz);
    for (let j = j0; j <= j1; j++) {
      const pz = z0 + (j + 0.5) * TEXEL;
      for (let i = i0; i <= i1; i++) {
        const px = x0 + (i + 0.5) * TEXEL;
        const u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
        const qx = ax + dx * u - px, qz = az + dz * u - pz;
        const e = Math.sqrt(qx * qx + qz * qz) / r;
        if (e >= 1) continue;
        const k = (j * N + i) * 4, w = Math.round(v * (1 - e * e));
        if (w > d[k]) d[k] = w;
      }
    }
    this.row0 = Math.min(this.row0, j0);
    this.row1 = Math.max(this.row1, j1);
    this.any = true;
  }

  reset(): void {
    if (!this.data) return;
    this.data.fill(0);
    this.any = false;
    this.row0 = 0;
    this.row1 = N - 1;
  }

  private centre(x: number, z: number): void {
    this.cx = Math.round(x / TEXEL) * TEXEL;
    this.cz = Math.round(z / TEXEL) * TEXEL;
    const r = grassWearUniforms.uWearRect.value;
    r.x = this.cx - SIZE / 2;
    r.y = this.cz - SIZE / 2;
  }

  /** Once a frame, where the player is (three.js x, z): laid again round them when they have gone RELAY m from the
   *  middle (`relay` stamps the worn segments still kept), and the rows written uploaded */
  frame(x: number, z: number, relay: (sink: WearSink) => void): void {
    if (!this.tex || !this.data) return;
    if (this.any && (Math.abs(x - this.cx) > RELAY || Math.abs(z - this.cz) > RELAY)) {
      this.data.fill(0);
      this.centre(x, z);
      this.any = false;
      relay(this);
      this.row0 = 0;
      this.row1 = N - 1;
    }
    if (this.row1 >= this.row0) {
      this.tex.clearUpdateRanges();
      if (this.row0 > 0 || this.row1 < N - 1) this.tex.addUpdateRange(this.row0 * N * 4, (this.row1 - this.row0 + 1) * N * 4);
      this.tex.needsUpdate = true;
      this.row0 = N;
      this.row1 = -1;
    }
    grassWearUniforms.uWearRect.value.w = this.any ? 1 : 0;
  }
}
