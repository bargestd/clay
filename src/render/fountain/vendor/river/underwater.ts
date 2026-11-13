// What drifts in the water when the camera is under it: fine particles in a box round the camera, placed and moved
// in the vertex shader from the instance's number and the clock (no buffer but a quad), lit by the water's light,
// none above the surface. Nothing is drawn while the camera is dry (the mesh is hidden). Cost: one draw of tiny quads
// (Medium 700, High and Ultra 1,400), only under water.
import * as THREE from 'three';

const BOX = 7;

export class Particles {
  readonly mesh: THREE.Mesh;
  private readonly u = {
    uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uLevel: { value: 0 }, uLight: { value: new THREE.Color() }, uAmount: { value: 1 },
  };

  constructor(n: number) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        uniform vec3 uCam; uniform float uTime; uniform float uLevel; uniform float uAmount;
        varying vec2 vQ; varying float vA;
        vec3 h3(float n) { return fract(sin(vec3(n, n + 17.13, n + 41.71)) * vec3(43758.5453, 22578.1459, 19642.349)); }
        void main() {
          vec3 h = h3(float(gl_InstanceID) * 1.618 + 0.5);
          float B = ${BOX.toFixed(1)};
          // a slow drift and a little wander each, wrapped in a box round the camera
          vec3 p = h * B + vec3(0.11, 0.02, 0.07) * uTime + 0.15 * sin(uTime * (0.3 + h.yzx) + h.zxy * 6.28);
          p = uCam + (fract((p - uCam) / B) - 0.5) * B;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float d = -mv.z, size = 0.004 + 0.006 * h.x;
          // (at least a pixel, fainter when smaller; gone near and far, and above the water)
          mv.xy += position.xy * max(size, d * 0.0012);
          vA = smoothstep(0.15, 0.6, d) * (1.0 - smoothstep(B * 0.3, B * 0.5, d)) * step(p.y, uLevel) * (0.35 + 0.65 * h.y) * step(h.z, uAmount);
          vQ = position.xy;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight;
        varying vec2 vQ; varying float vA;
        void main() { float a = vA * (1.0 - smoothstep(0.3, 1.0, length(vQ))) * 0.55; gl_FragColor = vec4(uLight * a, a); }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 40;
    this.mesh.visible = false;
    this.mesh.name = 'underwater-particles';
  }

  /** a frame: shown only with the camera under water (level NaN: dry); lit as the water's own haze is (its colour
   *  there: motes in muddy water are brown), as many as `amount` (1 all of them) */
  update(cam: THREE.Vector3, level: number, time: number, haze: THREE.Color, amount: number): void {
    const under = !Number.isNaN(level) && amount > 0 && (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount > 0;
    this.mesh.visible = under;
    if (!under) return;
    this.u.uCam.value.copy(cam);
    this.u.uTime.value = time % 1000;
    this.u.uLevel.value = level;
    this.u.uAmount.value = amount;
    this.u.uLight.value.copy(haze).multiplyScalar(4.5);
  }
}
