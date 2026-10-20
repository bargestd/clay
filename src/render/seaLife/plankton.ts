// Plankton and the other motes in the water (marine snow, silt): specks drifting round the camera while it is under the
// water (Quality.plankton). gpuocean's own particulate (its `particleDensity`) is a pattern in its land shader, which
// this game does not draw (the bed is the game's terrain), so nothing under the water drew any till now.
// One instanced draw of a quad a mote, opaque (so the water's composite fades each by its own distance, as it does the
// plants and fish: a blended speck would take the distance of whatever is behind it and vanish into open water), lit as
// the scene is (from above). The motes fill a box round the camera that wraps as it moves (each mote's place is fixed
// in the water, drifting slowly and swung by the surge; the box's far side is the near side again), thinned towards the
// box's edge and very near the eye, never drawn above the surface. Each is its true size (a millimetre or few) or a
// pixel and a half at least. In murkier water more of them are drawn. Cost: the quads' vertices (4 a mote) and a few
// pixels each, one draw, while under the water; nothing above it.
import * as THREE from 'three';

export class Plankton {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.InstancedBufferGeometry;
  /** x the box's size (m), y the surface's height, z the share of the motes kept, w metres a pixel at a metre */
  readonly uMote = { value: new THREE.Vector4(12, 0, 1, 0.001) };
  readonly bytes: number;

  constructor(readonly n: number, uSeaT: { value: number }, uSurge: { value: THREE.Vector4 }) {
    const geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    // (each mote: its place in the box (0..1) and a number of its own)
    let s = 0x2545f491;
    const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const a = new Float32Array(n * 4);
    for (let i = 0; i < a.length; i++) a[i] = r();
    geo.setAttribute('aMote', new THREE.InstancedBufferAttribute(a, 4));
    geo.instanceCount = n;
    this.bytes = a.byteLength + 96;
    const m = new THREE.MeshLambertMaterial({ color: 0xc8d2c4 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uMote: this.uMote, uSeaT, uSurge });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 aMote; uniform vec4 uMote; uniform float uSeaT; uniform vec4 uSurge; varying vec2 vMote;`)
        .replace('#include <begin_vertex>', `
          // its place in the water: drifting, swung to and from the shore by the surge, bobbing a little
          vec3 mq = aMote.xyz * uMote.x + vec3(0.06, -0.015, 0.04) * uSeaT;
          mq.xz += uSurge.xy * (0.35 + 0.25 * aMote.w) * sin(uSeaT * uSurge.w + aMote.w * 6.2832);
          mq.y += 0.04 * sin(uSeaT * 0.6 + aMote.w * 40.0);
          // (the box round the camera: wrapped)
          vec3 rel = mod(mq - cameraPosition + 0.5 * uMote.x, uMote.x) - 0.5 * uMote.x;
          float md = length(rel);
          vec3 transformed = cameraPosition + rel;
          // (thinned towards the box's edge and very near the eye; kept by its own number against the share; none above
          // the surface)
          float keep = (1.0 - smoothstep(0.3, 0.5, md / uMote.x)) * smoothstep(0.35, 0.9, md);
          float on = step(fract(aMote.w * 7.13), keep * uMote.z) * step(transformed.y, uMote.y - 0.04);
          vMote = position.xy;`)
        .replace('#include <project_vertex>', `
          vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
          // (its true size, or a pixel and a half across at the least)
          float sz = max(0.0008 + 0.0016 * fract(aMote.w * 3.7), 0.75 * uMote.w * -mvPosition.z);
          mvPosition.xy += position.xy * sz * on;
          gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vMote;`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (dot(vMote, vMote) > 1.0) discard;`);
    };
    m.customProgramCacheKey = () => 'sealife-plankton';
    this.mesh = new THREE.Mesh(geo, m);
    Object.assign(this.mesh, { frustumCulled: false, matrixAutoUpdate: false, visible: false, name: 'sealife_plankton' });
  }

  /** a frame under the water: the surface's height, the water's turbidity (0..1: more motes in murkier water), the
   *  camera's metres a pixel at a metre */
  set(level: number, turbidity: number, perPx: number): void {
    const u = this.uMote.value;
    u.y = level;
    u.z = Math.min(1, 0.45 + 0.75 * Math.max(0, turbidity));
    u.w = perPx;
  }

  dispose(): void { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
