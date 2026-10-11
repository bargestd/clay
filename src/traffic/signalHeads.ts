// The signal heads of every signalised junction (src/traffic/signals.ts), as two instanced meshes: a post and a mast
// with an arm over the carriageway. Each instance carries its approach's timing (cycle, when its green begins, how long
// it lasts); the shader works out which lens is lit from the signals' clock, so nothing is written per frame but that
// one number, and the heads can never disagree with what Signals.state() tells a vehicle.
import * as THREE from 'three';
import { C, Model, V } from '../render/props';
import type { Signals } from './signals';

/** lens ids in aGlow */
const LENS = { red: 1, amber: 2, green: 3 } as const;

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
  readonly count: number;
  private readonly uTime = { value: 0 };

  /** `ground(x, y)`: terrain height at a local point */
  constructor(scene: THREE.Scene, private readonly signals: Signals, ground: (x: number, y: number) => number) {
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

    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    let total = 0;
    for (const mast of [0, 1]) {
      const list: { x: number; y: number; hd: number; sw: number; sig: [number, number, number] }[] = [];
      signals.sites.forEach((s, si) => {
        const cyc = signals.cycle[si];
        let t0 = 0;
        const starts = s.stages.map((g) => { const v = t0; t0 += g + signals.amber + signals.allRed; return v; });
        for (const h of s.heads) {
          if (h.mast !== mast) continue;
          const k = s.approaches[h.a].stage;
          list.push({ x: h.x, y: h.y, hd: h.hd, sw: h.sw, sig: [cyc, (((starts[k] - s.offset) % cyc) + cyc) % cyc, s.stages[k]] });
        }
      });
      if (!list.length) continue;
      const geom = headModel(mast === 1);
      const sig = new Float32Array(list.length * 3);
      const mesh = new THREE.InstancedMesh(geom, material, list.length);
      list.forEach((h, i) => {
        q.setFromAxisAngle(up, (-h.hd * Math.PI) / 180);
        p.set(h.x, ground(h.x, h.y) + (h.sw ? 0.18 : 0), -h.y);
        mesh.setMatrixAt(i, m4.compose(p, q, one));
        sig.set(h.sig, i * 3);
      });
      geom.setAttribute('aSig', new THREE.InstancedBufferAttribute(sig, 3));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;                  // the instances span the city
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = true;
      mesh.name = mast ? 'signals_mast' : 'signals_post';
      this.group.add(mesh);
      total += list.length;
    }
    this.count = total;
    this.group.name = 'signals';
    scene.add(this.group);
  }

  /** call once a frame: the clock for the lenses, and no heads from high up where they are less than a pixel */
  update(agl: number, maxAgl: number): void {
    this.uTime.value = this.signals.time;
    this.group.visible = agl < maxAgl;
  }
}
