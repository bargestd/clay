// The signal heads of the signalised junctions (src/traffic/signals.ts): two instanced meshes, a post and a mast with
// an arm over the carriageway. Each instance carries its approach's timing (cycle, when its green begins, how long it
// lasts) and the shader picks the lit lens from the signals' clock, so the heads can never disagree with what
// Signals.state() tells a vehicle.
//
// Cost (perf-gate): only the heads within Quality.signalRadius of the camera are in the instance buffers (a junction
// has 2 to 15), found through a 256 m grid and rewritten when the camera has moved 60 m; per frame it is one distance
// test and one uniform. Two draw calls while any head is in range, none otherwise; no shadows (a 13 cm post); the
// program is used at load (two more draws of nothing for the first seconds). Nothing is allocated after construction,
// but when the sites change (a light placed in the editor: Signals.version), when every head is gathered again.
import * as THREE from 'three';
import { ROAD_Y, SIDEWALK_UP } from '../gen/roadKinds';
import { C, Model, V } from '../render/props';
import { warmPrograms } from '../render/warm';
import type { Signals } from './signals';
import { broken } from '../game/broken';
import { viewCull } from '../render/viewCull';

/** lens ids in aGlow */
const LENS = { red: 1, amber: 2, green: 3 } as const;
/** heads a mesh can show at once: the busiest junction has 15, and a radius rarely holds more than three junctions */
const CAPACITY = 64;
const CELL = 256;
/** the camera moves this far (m) before the heads in range are gathered again */
const REFRESH = 60;

function headModel(mast: boolean): THREE.BufferGeometry {
  const m = new Model();
  const head = (x: number, y: number, z: number) => {
    m.box(x, y, z + 0.06, 0.52, 1.15, 0.05, C.black);                        // backplate
    m.box(x, y, z, 0.3, 0.95, 0.26, C.darkGrey);
    ([[C.sigRed, 0.3, LENS.red], [C.amber, 0, LENS.amber], [C.sigGreen, -0.3, LENS.green]] as const).forEach(([c, dy, id]) => {
      m.box(x, y + dy, z - 0.14, 0.2, 0.2, 0.03, c, { glow: id });
      m.box(x, y + dy + 0.12, z - 0.2, 0.24, 0.03, 0.12, C.black);            // visor
    });
  };
  if (!mast) {
    m.box(0, 0.12, 0, 0.3, 0.24, 0.3, C.concrete);
    m.tube(V(0, 0.24, 0), V(0, 3.3, 0), 0.065, 0.06, 6, C.darkGrey, true);
    head(0, 2.75, -0.1);
  } else {
    m.box(0, 0.15, 0, 0.42, 0.3, 0.42, C.concrete);
    m.tube(V(0, 0.3, 0), V(0, 6.2, 0), 0.13, 0.1, 8, C.darkGrey, true);
    m.tube(V(0, 5.9, 0), V(4.6, 5.9, 0), 0.07, 0.05, 6, C.darkGrey, true);   // over the carriageway (+X)
    head(3.2, 5.25, -0.1);
    head(0, 2.75, -0.15);
  }
  return m.geometry();
}

export class SignalHeads {
  readonly group = new THREE.Group();
  /** heads in the data, and in range now (in the instance buffers or not: the view chooses, Quality.viewCull) */
  count = 0;
  shown = 0;
  private readonly uTime = { value: 0 };
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly sig: THREE.InstancedBufferAttribute[] = [];
  // every head, flat: 16 floats of matrix, 3 of timing, and which mesh it belongs to; a grid of indices over them
  private mat = new Float32Array(0);
  private tim = new Float32Array(0);
  private kind = new Uint8Array(0);
  private pos = new Float32Array(0);
  private cellStart = new Uint32Array(1);
  private cellItems = new Uint32Array(0);
  private gx0 = 0; private gy0 = 0; private gw = 1; private gh = 1;
  private lastX = Infinity; private lastY = Infinity;
  /** the view's version the heads were gathered for (Quality.viewCull) */
  private cullVersion = -1;
  /** the Signals.version the heads were gathered at */
  private built = -1;
  /** takes the warm-up heads away once the program has been drawn (null from then on) */
  private warmed: (() => boolean) | null;

  /** `ground(x, y)`: terrain height at a local point; `radius`: Quality.signalRadius */
  constructor(scene: THREE.Scene, private readonly signals: Signals, private readonly ground: (x: number, y: number) => number, private readonly radius: number) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 });
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uSigTime: this.uTime, uAmber: { value: signals.amber } });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', /* glsl */ `#include <common>
          attribute float aGlow;
          attribute vec3 aSig;             // cycle, when this head's green begins in it, the green's length (seconds)
          uniform float uSigTime;
          uniform float uAmber;
          varying float vLens;             // 0 not a lens, 1 a dark lens, 2 the lit one`)
        .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
          {
            float p = mod(uSigTime - aSig.y, aSig.x);       // seconds into this head's green
            float lit = aGlow < 1.5 ? step(aSig.z + uAmber, p) : aGlow < 2.5 ? step(aSig.z, p) * step(p, aSig.z + uAmber) : step(p, aSig.z);
            vLens = aGlow < 0.5 ? 0.0 : 1.0 + lit;
          }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vLens;')
        .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
          if (vLens > 0.5) {
            // a lit lens outshines the day; a dark one is nearly black glass
            totalEmissiveRadiance += vLens > 1.5 ? diffuseColor.rgb * 5.0 : vec3(0.0);
            diffuseColor.rgb *= vLens > 1.5 ? 1.0 : 0.1;
          }`);
    };
    material.customProgramCacheKey = () => 'signal-heads';
    this.build();

    for (const mast of [0, 1]) {
      const geom = headModel(mast === 1);
      const mesh = new THREE.InstancedMesh(geom, material, CAPACITY);
      const sig = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3);
      sig.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute('aSig', sig);
      mesh.count = 0;
      mesh.visible = false;
      mesh.frustumCulled = false;                  // the heads in range lie all round the camera
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = false;
      mesh.name = mast ? 'signals_mast' : 'signals_post';
      this.group.add(mesh);
      this.meshes.push(mesh);
      this.sig.push(sig);
    }
    this.group.name = 'signals';
    scene.add(this.group);
    // The program is used before the first junction needs it (src/render/warm.ts): one head of no size of each mesh,
    // drawn with the scene for its first seconds. Compiled ahead only, its first use came with the first junction in
    // range and held that frame (0.45 s on Low just as the city appeared, uncapped)
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(scene, this.meshes.map((m) => {
      const w = new THREE.InstancedMesh(m.geometry, material, 1);
      w.setMatrixAt(0, none);
      w.name = m.name;
      return w;
    }), true);
    broken.onChange(() => { this.lastX = Infinity; });
  }

  /** every head, flat, and a grid over them (at construction and when the sites change) */
  private build(): void {
    const signals = this.signals;
    this.built = signals.version;
    this.lastX = Infinity;
    let n = 0;
    for (const s of signals.sites) n += s.heads.length;
    this.count = n;
    this.mat = new Float32Array(n * 16); this.tim = new Float32Array(n * 3); this.kind = new Uint8Array(n); this.pos = new Float32Array(n * 2);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    let k = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    signals.sites.forEach((s, si) => {
      const cyc = signals.cycle[si];
      for (const h of s.heads) {
        const a = s.approaches[h.a];
        q.setFromAxisAngle(up, (-h.hd * Math.PI) / 180);
        p.set(h.x, this.ground(h.x, h.y) + (h.sw ? ROAD_Y + SIDEWALK_UP : ROAD_Y), -h.y);
        m4.compose(p, q, one).toArray(this.mat, k * 16);
        const start = signals.greenStart(si, a.stage);
        this.tim[k * 3] = cyc; this.tim[k * 3 + 1] = (((start - s.offset) % cyc) + cyc) % cyc; this.tim[k * 3 + 2] = s.stages[a.stage];
        this.kind[k] = h.mast ? 1 : 0;
        this.pos[k * 2] = h.x; this.pos[k * 2 + 1] = h.y;
        x0 = Math.min(x0, h.x); y0 = Math.min(y0, h.y); x1 = Math.max(x1, h.x); y1 = Math.max(y1, h.y);
        k++;
      }
    });
    // ---- a grid over them, by counting sort (two flat arrays)
    this.gx0 = n ? x0 : 0; this.gy0 = n ? y0 : 0;
    this.gw = n ? Math.floor((x1 - x0) / CELL) + 1 : 1; this.gh = n ? Math.floor((y1 - y0) / CELL) + 1 : 1;
    this.cellStart = new Uint32Array(this.gw * this.gh + 1);
    this.cellItems = new Uint32Array(n);
    const cellOf = (i: number) => Math.floor((this.pos[i * 2 + 1] - this.gy0) / CELL) * this.gw + Math.floor((this.pos[i * 2] - this.gx0) / CELL);
    for (let i = 0; i < n; i++) this.cellStart[cellOf(i) + 1]++;
    for (let c = 0; c < this.gw * this.gh; c++) this.cellStart[c + 1] += this.cellStart[c];
    const fill = this.cellStart.slice(0, this.gw * this.gh);
    for (let i = 0; i < n; i++) this.cellItems[fill[cellOf(i)]++] = i;
  }

  /** the ground under the heads changed (a road chunk's ground laid flat under its roads): stood again at the next update */
  reground(): void { this.built = -1; }

  /** call once a frame with the camera's local position (x east, y north) and its height above ground */
  update(x: number, y: number, agl: number, maxAgl: number): void {
    if (this.warmed?.()) this.warmed = null;
    if (this.built !== this.signals.version) this.build();
    this.uTime.value = this.signals.time;
    const on = this.radius > 0 && agl < maxAgl;
    this.group.visible = on;
    if (!on) { this.lastX = Infinity; return; }
    if (Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    const R = this.radius + REFRESH * 1.5, R2 = R * R;
    const i0 = Math.max(0, Math.floor((x - R - this.gx0) / CELL)), i1 = Math.min(this.gw - 1, Math.floor((x + R - this.gx0) / CELL));
    const j0 = Math.max(0, Math.floor((y - R - this.gy0) / CELL)), j1 = Math.min(this.gh - 1, Math.floor((y + R - this.gy0) / CELL));
    let n0 = 0, n1 = 0, inRange = 0;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const c = j * this.gw + i;
        for (let q = this.cellStart[c]; q < this.cellStart[c + 1]; q++) {
          const h = this.cellItems[q], dx = this.pos[h * 2] - x, dy = this.pos[h * 2 + 1] - y;
          if (dx * dx + dy * dy > R2) continue;
          const mk = this.kind[h], at = mk ? n1 : n0;
          if (at >= CAPACITY) continue;
          // (a pole the game knocked down: a mast stood at its head, a post within 2.5 m of the heads it gathered)
          if (broken.count && broken.near(this.pos[h * 2], this.pos[h * 2 + 1], mk ? 0.6 : 2.6)) continue;
          inRange++;
          // (the view's choice, Quality.viewCull: a mast's sphere 6 m round a point 3 m up (its arm 4.6 m over the road,
          // 6.2 m high), a post's 2 m round a point 1.7 m up; they cast nothing)
          const m = h * 16;
          if (!viewCull.keeps(this.mat[m + 12], this.mat[m + 13] + (mk ? 3 : 1.7), this.mat[m + 14], mk ? 6 : 2)) continue;
          const im = this.meshes[mk].instanceMatrix.array as Float32Array, sg = this.sig[mk].array as Float32Array;
          for (let e = 0; e < 16; e++) im[at * 16 + e] = this.mat[h * 16 + e];
          sg[at * 3] = this.tim[h * 3]; sg[at * 3 + 1] = this.tim[h * 3 + 1]; sg[at * 3 + 2] = this.tim[h * 3 + 2];
          if (mk) n1++; else n0++;
        }
      }
    }
    for (let mk = 0; mk < 2; mk++) {
      const cnt = mk ? n1 : n0, mesh = this.meshes[mk];
      mesh.count = cnt;
      mesh.visible = cnt > 0;
      if (cnt) { mesh.instanceMatrix.needsUpdate = true; this.sig[mk].needsUpdate = true; }
    }
    this.shown = inRange;
  }
}
