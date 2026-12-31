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
import type { Signals } from './signals';
import { broken } from '../game/broken';
import { CopyStore } from '../core/scene/copies';

/** lens ids in aGlow */
const LENS = { red: 1, amber: 2, green: 3 } as const;
const CELL = 256;
/** the camera moves this far (m) before the heads in range are gathered again */
const REFRESH = 20;
/** drawn so much farther than the preset's radius (m), as ever */
const REACH = 90;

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
  private readonly store = new CopyStore('signals', { own: 3, step: REFRESH });
  readonly group = this.store.group;
  /** heads in the data */
  count = 0;
  private readonly uTime = { value: 0 };
  /** the Signals.version the heads were gathered at */
  private built = -1;
  private readonly squares = new Set<number>();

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
    // (a mast's ball 6 m round a point 3 m up, its arm 4.6 m over the road, 6.2 m high; a post's 2 m round a point 1.7 m up; they cast nothing)
    for (const mast of [0, 1]) this.store.kind(mast, { levels: [[this.store.mesh({ geometry: headModel(mast === 1), material, name: mast ? 'signals_mast' : 'signals_post', own: { aSig: [0, 3] } }), radius + REACH]], lift: mast ? 3 : 1.7, ball: mast ? 6 : 2 });
    scene.add(this.group); this.build(); broken.onChange(() => { this.built = -1; });
  }

  /** every head into the store, by squares of CELL m (at construction, when the sites change, when one is knocked down) */
  private build(): void {
    const signals = this.signals, bySquare = new Map<number, (() => void)[]>(); this.built = signals.version; this.count = 0;
    signals.sites.forEach((s, si) => {
      const cyc = signals.cycle[si];
      for (const h of s.heads) {
        this.count++;
        // (a pole the game knocked down: a mast stood at its head, a post within 2.5 m of the heads it gathered)
        if (broken.count && broken.near(h.x, h.y, h.mast ? 0.6 : 2.6)) continue;
        const a = s.approaches[h.a], start = signals.greenStart(si, a.stage), k = (Math.floor(h.x / CELL) + 4096) * 8192 + Math.floor(h.y / CELL) + 4096; let l = bySquare.get(k); if (!l) bySquare.set(k, l = []);
        l.push(() => this.store.put(h.x, h.y, this.ground(h.x, h.y) + (h.sw ? ROAD_Y + SIDEWALK_UP : ROAD_Y), (h.hd * Math.PI) / 180, 1, 1, 1, h.mast ? 1 : 0, cyc, (((start - s.offset) % cyc) + cyc) % cyc, s.stages[a.stage]));
      }
    });
    for (const k of this.squares) if (!bySquare.has(k)) this.store.set(k, null);
    this.squares.clear(); for (const [k, l] of bySquare) { for (const f of l) f(); this.squares.add(k); this.store.end(k); }
  }

  /** the ground under the heads changed (a road chunk's ground laid flat under its roads): stood again at the next update */
  reground(): void { this.built = -1; }
  /** heads in the lists now */
  get shown(): number { return this.store.counts([0, 1]); }

  /** once a frame: the camera's height above ground */
  update(agl: number, maxAgl: number): void {
    if (this.built !== this.signals.version) this.build();
    this.uTime.value = this.signals.time; this.store.setShown(this.radius > 0 && agl < maxAgl);
  }
}
