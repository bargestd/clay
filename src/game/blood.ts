// Blood oozing from under someone struck hard, run over or killed (Kobina, 1 Nov 2026: "add blood ooze when vehicle
// strongly hits NPC or drives on them"; wasm/accra-phys injury.rs says where, once the body lies still): a pool of
// pools, one instanced draw, each a quad on the ground whose shape is worked out in the fragment shader: a ragged round
// edge (a few waves about its middle, different for each pool) spreading out over the first half minute, fast at
// first and slower as it goes, as far as how badly they bleed; dark and wet in the middle, a thin lighter rim where it
// is shallow, a sheen from the sky. Pools lie two minutes, fading over the last twenty seconds.
//
// Cost (perf-gate): main thread, a few floats written when someone bleeds (at most a few a minute), the clock a frame.
// GPU: one draw of four vertices a pool in the pool (Quality.gameBlood, 0 none), each pool's pixels under a body (a
// metre or so across), alpha blended; drawn only while any lies. Memory 32 B a pool, registered.
import * as THREE from 'three';
import { memory } from '../stream/memory';

const REC = 8;
/** a pool lies this long (s), fading over its last twenty; spreads over SPREAD (s, to 95 %) */
const LIE = 120;
const SPREAD = 28;

const VERT = /* glsl */ `
attribute vec2 corner;
attribute vec4 aP;
attribute vec4 aK;
uniform float uTime;
varying vec2 vUv;
varying float vF;
varying float vSeed;
varying float vFade;
void main() {
  float age = uTime - aP.w;
  if (age < 0.0 || age > ${LIE.toFixed(1)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // how far it has spread, of its full size: quick at first, slower as it goes (95 % at SPREAD seconds)
  vF = 0.04 + 0.96 * (1.0 - exp(-age * ${(3 / SPREAD).toFixed(4)}));
  vSeed = aK.y;
  vFade = clamp((${LIE.toFixed(1)} - age) / 20.0, 0.0, 1.0);
  // the quad (its full size and its ragged edge's reach) turned by the pool's own angle
  float c = cos(aK.z), s = sin(aK.z);
  vUv = corner * 1.6;
  vec2 q = vUv * aK.x;
  vec3 w = aP.xyz + vec3(c * q.x - s * q.y, 0.0, s * q.x + c * q.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FRAG = /* glsl */ `
uniform float uLight;
varying vec2 vUv;
varying float vF;
varying float vSeed;
varying float vFade;
void main() {
  // the edge (in the pool's full size): as far as it has spread, ragged by a few waves round it, a lobe running out;
  // a little longer than wide
  float a = atan(vUv.y, vUv.x), d = length(vUv * vec2(0.85, 1.0));
  float edge = vF * (1.0 + 0.12 * sin(3.0 * a + vSeed * 6.3) + 0.08 * sin(5.0 * a + vSeed * 17.0)
    + 0.05 * sin(9.0 * a + vSeed * 41.0) + 0.03 * sin(17.0 * a + vSeed * 73.0) + 0.25 * pow(max(sin(2.0 * a + vSeed * 3.1), 0.0), 6.0));
  float inside = (edge - d) / max(vF, 0.05);
  if (inside <= 0.0) discard;
  // deep and dark in the middle, a thinner lighter rim, soft at the very edge, a little of the sky in the wet
  vec3 col = mix(vec3(0.30, 0.025, 0.022), vec3(0.17, 0.012, 0.012), smoothstep(0.0, 0.1, inside));
  col += vec3(0.03, 0.026, 0.03) * smoothstep(0.15, 0.6, inside);
  gl_FragColor = vec4(col * uLight, (0.55 + 0.35 * smoothstep(0.0, 0.08, inside)) * vFade);
}`;

export class Blood {
  private readonly mesh: THREE.Mesh | null = null;
  private readonly buf: THREE.InstancedInterleavedBuffer | null = null;
  private readonly uTime = { value: 0 };
  private readonly uLight = { value: 1 };
  private at = 0;
  private seed = 7;
  private readonly t0 = performance.now();
  /** when the last pool has faded (s on the pools' clock): nothing drawn after it */
  private until = 0;

  constructor(scene: THREE.Scene, layer: number, private readonly cap: number) {
    if (cap <= 0) return;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * REC), REC, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute('aK', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    const a = this.buf.array as Float32Array;
    for (let k = 0; k < cap; k++) a[k * REC + 3] = -1e6;
    g.instanceCount = cap;
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: this.uTime, uLight: this.uLight },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'game_blood';
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.layers.set(layer);
    // (drawn, empty, for the first frames: its program is compiled now, not at the first blow)
    mesh.visible = true;
    this.until = 0.5;
    scene.add(mesh);
    this.mesh = mesh;
    memory.add('game', cap * REC * 4);
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** A pool under someone at (x, y, z) (three.js, world: y the ground's), `amount` 0 .. 1 how badly they bleed */
  add(x: number, y: number, z: number, amount: number): void {
    if (!this.buf) return;
    const a = this.buf.array as Float32Array, o = this.at * REC, now = this.now();
    a[o] = x; a[o + 1] = y + 0.012; a[o + 2] = z; a[o + 3] = now;
    // its full size (m, the radius), its shape's seed, its turn
    a[o + 4] = 0.18 + 0.42 * Math.min(1, Math.max(0, amount)) * (0.8 + 0.4 * this.rand()); a[o + 5] = this.rand(); a[o + 6] = this.rand() * Math.PI * 2; a[o + 7] = 0;
    this.buf.addUpdateRange(o, REC);
    this.buf.needsUpdate = true;
    this.at = (this.at + 1) % this.cap;
    this.until = now + LIE;
    if (this.mesh) this.mesh.visible = true;
  }

  private now(): number { return (performance.now() - this.t0) / 1000; }

  /** once a frame: the clock, and night (0 .. 1) */
  update(night: number): void {
    if (!this.mesh) return;
    const now = this.now();
    this.uTime.value = now;
    this.uLight.value = 1 - 0.8 * night;
    this.mesh.visible = now < this.until;
  }
}
