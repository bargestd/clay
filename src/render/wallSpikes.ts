// The spikes set along old compound walls' tops (Kobina's picture 8, 6 Nov 2026: src/gen/wallStyles.ts), near the
// camera only (Quality.wallSpikes m): beyond a few tens of metres a spike is under a pixel, and as geometry in every
// wall chunk they would cost triangles city-wide. The walls job (src/gen/walls.ts) sends each chunk's runs (SPIKE_REC:
// start, end, top heights, seed); here a strip a metre long (a mortar bed and eleven spikes of iron and broken glass,
// the kit's) is instanced along each run within range, stretched to a whole number of metres, turned end for end in
// turn so the pattern does not repeat at a glance.
//
// Cost (perf-gate): one program (the kit's, instanced), one draw, no shadow (thin; out of the reflection probes).
// Instances rewritten when the chunks change or the camera has moved REFRESH m (a pass over the loaded runs, a few
// hundred a chunk); nothing a frame otherwise. 41 triangles an instance; at most CAP instances.
import * as THREE from 'three';
import { Kit, L, at, type Surf } from './kit/build';
import { kitMaterial, kitMeans } from './kit/material';
import type { SharedUniforms } from './materials';
import { memory } from '../stream/memory';
import { SPIKE_REC } from '../gen/walls';
import { CopyStore } from '../core/scene/copies';

const REFRESH = 8;

const IRON: Surf = { layer: L.steelRusty, paint: 0.4, tint: 0x3a3430, metal: 0.5 };
const GLASS: Surf = { layer: L.plastic, paint: 0, tint: 0x5f7a52, metal: 0.2 };
const MORTAR: Surf = { layer: L.concrete, tint: 0xb8b2a6 };

/** the metre of spikes: x along the wall (-0.5..0.5), standing on y = 0 (the coping's top) */
function strip(): THREE.BufferGeometry {
  const k = new Kit();
  k.box(0, 0, 0, 1.0, 0.025, 0.11, MORTAR);
  // (fixed jitter: the strip is one of each; turning it end for end in turn breaks the repeat)
  const J = [0.13, 0.71, 0.37, 0.92, 0.05, 0.58, 0.26, 0.84, 0.47, 0.66, 0.19];
  for (let i = 0; i < J.length; i++) {
    const x = -0.46 + (i / (J.length - 1)) * 0.92 + (J[(i + 3) % J.length] - 0.5) * 0.05;
    const h = 0.08 + J[i] * 0.09, lean = (J[(i + 5) % J.length] - 0.5) * 0.6, side = (J[(i + 7) % J.length] - 0.5) * 0.5;
    const glass = i % 4 === 2;
    k.add(new THREE.ConeGeometry(glass ? 0.018 : 0.008, h, 3, 1, true), at(x, 0.02 + h / 2, (J[(i + 2) % J.length] - 0.5) * 0.06, side, J[i] * 2, lean), glass ? GLASS : IRON);
  }
  return k.done().single!;
}

export class WallSpikes {
  private readonly store = new CopyStore('wall spikes', { step: REFRESH });
  readonly group = this.store.group;

  /** `range`: Quality.wallSpikes (m) */
  constructor(scene: THREE.Scene, shared: SharedUniforms, range: number) {
    void kitMeans(); const geometry = strip(); memory.add('spikes', geometry.getAttribute('position').count * 36);
    // (no shadow and out of the probes: the lighting's names, src/render/lighting)
    const m = this.store.mesh({ geometry, material: kitMaterial(shared, THREE.FrontSide), name: 'detail_spikes' });
    this.store.kind(0, { levels: [[m, range]], lift: 0, ball: 0.8 }); scene.add(this.group);
  }

  /** a chunk's runs (the walls job's records), or null: a strip a metre, turned end for end in turn so that its one jitter does not repeat */
  set(chunkKey: number, recs: Float32Array | null): void {
    if (recs) for (let i = 0; i < recs.length; i += SPIKE_REC) {
      const ax = recs[i], ay = recs[i + 1], az = recs[i + 2], ex = recs[i + 3] - ax, ey = recs[i + 4] - ay, ez = recs[i + 5] - az, len = Math.hypot(ex, ey), k = Math.max(1, Math.round(len)), seed = recs[i + 6] | 0, way = -Math.atan2(ey, ex);
      for (let j = 0; j < k; j++) { const f = (j + 0.5) / k; this.store.put(ax + ex * f, ay + ey * f, az + ez * f, (j + seed) & 1 ? way + Math.PI : way, len / k, 1, 1, 0); }
    }
    this.store.end(chunkKey);
  }
  /** strips in the list now */
  get shown(): number { return this.store.count(0); }
}
