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
import { warmPrograms } from './warm';
import { SPIKE_REC } from '../gen/walls';
import { viewCull } from './viewCull';

const REFRESH = 8;
/** instances at most (metres of spiked wall in range) */
const CAP = 1024;
const UP = new THREE.Vector3(0, 1, 0);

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
  readonly group = new THREE.Group();
  /** instances drawn now */
  shown = 0;
  private readonly chunks = new Map<number, Float32Array>();
  private readonly mesh: THREE.InstancedMesh;
  private dirty = false;
  private lastX = Infinity; private lastY = Infinity;
  /** the view's version the instances were written for (Quality.viewCull) */
  private cullVersion = -1;
  private warmed: (() => boolean) | null;
  private readonly m4 = new THREE.Matrix4(); private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3();

  /** `range`: Quality.wallSpikes (m) */
  constructor(scene: THREE.Scene, shared: SharedUniforms, private readonly range: number) {
    void kitMeans();
    const geo = strip(), material = kitMaterial(shared, THREE.FrontSide);
    this.mesh = new THREE.InstancedMesh(geo, material, CAP);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    // (no shadow and out of the probes: the lighting's names, src/render/lighting)
    this.mesh.name = 'detail_spikes';
    memory.add('spikes', geo.getAttribute('position').count * 36 + CAP * 64);
    this.group.name = 'wall spikes';
    this.group.add(this.mesh);
    scene.add(this.group);
    // (its program made while the city loads: one of no size, with the real buffers)
    const w = new THREE.InstancedMesh(geo, material, 1);
    w.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0));
    w.name = 'detail_spikes';
    this.warmed = warmPrograms(scene, [w], true);
  }

  /** a chunk's runs (the walls job's records), or null */
  set(chunkKey: number, recs: Float32Array | null): void {
    if (recs?.length) this.chunks.set(chunkKey, recs);
    else if (!this.chunks.delete(chunkKey)) return;
    this.dirty = true;
  }

  /** once a frame: the camera's local position (x east, y north) */
  update(x: number, y: number): void {
    if (this.warmed?.()) this.warmed = null;
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    const r2 = this.range * this.range, arr = this.mesh.instanceMatrix.array as Float32Array;
    let n = 0;
    for (const r of this.chunks.values()) {
      for (let i = 0; i < r.length && n < CAP; i += SPIKE_REC) {
        const ax = r[i], ay = r[i + 1], bx = r[i + 3], by = r[i + 4];
        // (the run's nearest point within range)
        const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)) : 0;
        const dx = ax + ex * t - x, dy = ay + ey * t - y;
        if (dx * dx + dy * dy > r2) continue;
        const len = Math.sqrt(l2), k = Math.max(1, Math.round(len)), step = len / k, seed = r[i + 6] | 0;
        // (the view's choice, Quality.viewCull: the whole run's sphere first, then each strip's, half its length and a
        // little round the coping's top; they cast nothing)
        const za = r[i + 2], zb = r[i + 5];
        if (!viewCull.keeps((ax + bx) * 0.5, (za + zb) * 0.5, -(ay + by) * 0.5, Math.hypot(len, zb - za) * 0.5 + 0.3)) continue;
        this.q.setFromAxisAngle(UP, Math.atan2(ey, ex));
        for (let j = 0; j < k && n < CAP; j++) {
          const f = (j + 0.5) / k, px = ax + ex * f, py = ay + ey * f;
          if ((px - x) * (px - x) + (py - y) * (py - y) > r2) continue;
          if (!viewCull.keeps(px, za + (zb - za) * f, -py, step * 0.5 + 0.3)) continue;
          const flip = ((j + seed) & 1) ? -1 : 1;
          this.m4.compose(this.p.set(px, r[i + 2] + (r[i + 5] - r[i + 2]) * f, -py), this.q, this.s.set(step * flip, 1, flip));
          this.m4.toArray(arr, n * 16);
          n++;
        }
      }
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n) this.mesh.instanceMatrix.needsUpdate = true;
    this.shown = n;
  }
}
