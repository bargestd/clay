// The terminal's security cameras: what each sees, drawn into a square of one small picture, one camera at a time, and only while a screen that shows them is in view and near enough to be read
// (Quality.airportCams). The cameras and the screens stand where wasm/accra-airport puts them (gallery.rs `camera`, `watch_room`). Every screen is one draw together.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { plan } from '../core/frame/plan';

const ACROSS = 3, NEAR = 15;
export class Cams {
  readonly mesh: THREE.Mesh;
  /** broken or unplugged: its screen shows nothing but noise */
  readonly dead: Set<number> = new Set();
  private readonly to: THREE.WebGLRenderTarget; private readonly one: THREE.WebGLRenderTarget; private readonly cell = new THREE.Vector2(); private readonly cam = new THREE.PerspectiveCamera(74, 16 / 9, 0.1, 160); private readonly part: ReturnType<typeof plan.part>;
  private next = 0; private taken = 0; private readonly clock = { value: 0 }; private readonly out = { value: new Float32Array(16) }; private seen = false; private readonly mid = new THREE.Vector3(); private readonly eye_ = new THREE.Vector3();
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly at: Float32Array, screens: Float32Array, private readonly high: number, every: number) {
    const n = screens.length / 5, rows = Math.ceil(this.count / ACROSS), w = Math.round((high * 16) / 9); this.part = plan.part('the airport\'s cameras', { every });
    this.to = new THREE.WebGLRenderTarget(w * ACROSS, high * rows, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.one = new THREE.WebGLRenderTarget(w, high, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.to.depthBuffer = false; memory.add('airport cameras', w * ACROSS * high * rows * 8 + w * high * 12); renderer.initRenderTarget(this.to);
    const pos = new Float32Array(n * 12), uv = new Float32Array(n * 12), index: number[] = []; for (let i = 0; i < n; i++) { const [x, y, z, a, b] = screens.subarray(i * 5, i * 5 + 5); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], k) => { pos.set([x - 0.004, z + (v * b) / 2, -(y - (u * a) / 2)], (i * 4 + k) * 3); uv.set([(u + 1) / 2, (v + 1) / 2, i % this.count], (i * 4 + k) * 3); }); index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('cell', new THREE.BufferAttribute(uv, 3)); g.setIndex(index); g.computeBoundingSphere(); this.mid.copy(g.boundingSphere!.center);
    // (as such a screen is: a little grey, its lines, a dark rim, the light that says it records)
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { pic: { value: this.to.texture }, clock: this.clock, dead: this.out, size: { value: new THREE.Vector2(ACROSS, rows) } }, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 cell; varying vec3 vC; void main() { vC = cell; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec3 vC; uniform sampler2D pic; uniform float clock, dead[16]; uniform vec2 size;
        float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        void main() { int k = int(vC.z + 0.5); vec2 e = clamp(vC.xy, 0.006, 0.994); vec3 c = texture2D(pic, (vec2(float(k % int(size.x)), float(k / int(size.x))) + e) / size).rgb; float n = h(floor(vC.xy * vec2(320.0, 180.0)) + floor(clock * 20.0));
          float g = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(g), c, 0.62) * (0.93 + 0.14 * n); if (dead[k] > 0.5) c = vec3(0.05 + 0.4 * n);
          c *= 0.94 + 0.06 * sin(vC.y * 560.0); vec2 r = abs(vC.xy - 0.5) * 2.0; c *= 1.0 - 0.35 * pow(max(r.x, r.y), 8.0); if (length((vC.xy - vec2(0.955, 0.92)) * vec2(1.78, 1.0)) < 0.018 && fract(clock) < 0.6) c = vec3(1.0, 0.06, 0.04);
          gl_FragColor = vec4(c * 0.75, 1.0); }` })); this.mesh.name = 'security screens'; this.mesh.matrixAutoUpdate = false; this.mesh.onBeforeRender = () => { this.seen = true; };
  }
  get count(): number { return this.at.length / 5; }
  /** a camera's own eye, to look through it: place (hall axes), faces, pitch */
  eye(k: number): [number, number, number, number, number] { return [...this.at.subarray(k * 5, k * 5 + 5)] as [number, number, number, number, number]; }
  /** before the picture: `draw` the place from a camera, without its floor's mirror */
  frame(eye: THREE.PerspectiveCamera, dt: number, draw: (c: THREE.PerspectiveCamera, w: number, h: number) => void): void {
    this.clock.value += dt; this.mesh.visible = this.mid.distanceToSquared(this.eye_.setFromMatrixPosition(eye.matrixWorld)) < NEAR * NEAR;
    // (whether a screen is seen is the renderer's to say: it drew them in the last picture, or it did not)
    const seen = this.seen; this.seen = false; if (!this.mesh.visible || !seen) return;
    // (all of them at first sight, then one in turn)
    const all = this.taken < this.count; if (!all && !this.part.due(0)) return; const was = this.renderer.getRenderTarget(); for (let i = 0; i < 16; i++) this.out.value[i] = this.dead.has(i) ? 1 : 0;
    for (let i = 0; i < (all ? this.count : 1); i++) { const k = this.next++ % this.count; this.taken++; if (this.dead.has(k)) continue; const [x, y, z, faces, pitch] = this.eye(k), h = this.high, w = this.to.width / ACROSS, D = Math.PI / 180; this.cam.position.set(x, z, -y); this.cam.rotation.set(pitch * D, -faces * D, 0, 'YXZ'); this.cam.updateMatrixWorld();
      this.renderer.setRenderTarget(this.one); this.renderer.clear(); this.mesh.visible = false; draw(this.cam, w, h); this.mesh.visible = true; this.renderer.copyTextureToTexture(this.one.texture, this.to.texture, null, this.cell.set((k % ACROSS) * w, Math.floor(k / ACROSS) * h)); } // core: only while a screen is seen, and when its turn in the plan comes
    this.renderer.setRenderTarget(was);
  }
}
