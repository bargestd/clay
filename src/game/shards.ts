// Shards of a car's broken lamps and windows (Kobina, 25 Oct 2026: "as regards head and tail lights, they don't deform
// when hit, they break/shutter/ same for window glass"; wasm/accra-phys damage.rs breaks them, src/game/draw.ts darkens
// a broken lens and leaves broken glass out): a pool of small three-cornered pieces, one instanced draw, each thrown
// from where its lamp or pane was, tumbling and glinting as it falls, then lying where it landed on the ground under the
// car, fading after a minute. All of its flight is worked out in the vertex shader from where and when it began.
//
// Cost (perf-gate): main thread, a few floats written per shard when a car's lamps or windows break (a dent is worked
// out at most five times a second a car), nothing a frame but the clock. GPU: one draw of three vertices a shard in the
// pool (Quality.gameShards, 0 none), a few pixels each; drawn only while any is live. Memory 48 B a shard, registered.
import * as THREE from 'three';
import { memory } from '../stream/memory';

const REC = 12;
/** a shard lies this long after it lands (s), fading over the last ten */
const LIE = 60;

const VERT = /* glsl */ `
attribute vec3 corner;
attribute vec4 aP;
attribute vec4 aV;
attribute vec4 aK;
uniform float uTime;
uniform float uLight;
varying vec3 vCol;
mat3 turn(vec3 a, float t) {
  vec3 k = normalize(a); float c = cos(t), s = sin(t);
  return mat3(c + k.x * k.x * (1.0 - c), k.y * k.x * (1.0 - c) + k.z * s, k.z * k.x * (1.0 - c) - k.y * s,
              k.x * k.y * (1.0 - c) - k.z * s, c + k.y * k.y * (1.0 - c), k.z * k.y * (1.0 - c) + k.x * s,
              k.x * k.z * (1.0 - c) + k.y * s, k.y * k.z * (1.0 - c) - k.x * s, c + k.z * k.z * (1.0 - c));
}
void main() {
  float age = uTime - aP.w;
  if (age < 0.0 || age > ${LIE.toFixed(1)} + 4.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec3(0.0); return; }
  // thrown, falling, landing on the ground under the car (aK.x: its height there), sliding a little on
  float g = 9.81, drop = max(aP.y - aK.x, 0.0);
  float land = (aV.y + sqrt(aV.y * aV.y + 2.0 * g * drop)) / g;
  float t = min(age, land), after = max(age - land, 0.0);
  vec3 p = aP.xyz + aV.xyz * t - vec3(0.0, 0.5 * g * t * t, 0.0);
  p.xz += aV.xz * 0.12 * (1.0 - exp(-after * 5.0));
  p.y = max(p.y, aK.x + 0.004);
  // tumbling in the air, flat once down
  float seed = aV.w;
  vec3 axis = vec3(sin(seed * 12.9), cos(seed * 7.7), sin(seed * 3.1) + 0.2);
  mat3 r = after > 0.0 ? mat3(1.0, 0.0, 0.0, 0.0, 0.0, -1.0, 0.0, 1.0, 0.0) * turn(vec3(0.0, 0.0, 1.0), seed * 6.28) : turn(axis, t * (9.0 + 8.0 * seed) + seed * 6.28);
  vec3 w = p + r * (corner * aK.y);
  // a glint now and then as it turns in the air; dimmer at night
  float glint = after > 0.0 ? 0.0 : pow(max(sin(t * 23.0 + seed * 40.0), 0.0), 12.0) * 2.5;
  float fade = clamp((${LIE.toFixed(1)} - after) / 10.0, 0.0, 1.0);
  vec3 col = aK.z < 0.5 ? vec3(0.62, 0.7, 0.72) : aK.z < 1.5 ? vec3(0.85, 0.86, 0.88) : aK.z < 2.5 ? vec3(0.62, 0.05, 0.04) : vec3(0.85, 0.42, 0.06);
  vCol = col * (uLight + glint) * fade;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  if (fade <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec3 vCol;
void main() { gl_FragColor = vec4(vCol, 1.0); }`;

/** what broke: glass, a head lamp's lens, a tail lamp's, a turn signal's (its colour) */
export const SHARD_GLASS = 0, SHARD_HEAD = 1, SHARD_TAIL = 2, SHARD_SIGNAL = 3;

export class Shards {
  private readonly mesh: THREE.Mesh | null = null;
  private readonly buf: THREE.InstancedInterleavedBuffer | null = null;
  private readonly uTime = { value: 0 };
  private readonly uLight = { value: 1 };
  private at = 0;
  private live = 0;
  private seed = 1;
  private readonly t0 = performance.now();
  /** when the last shard lands and has faded (s on the shards' clock): nothing drawn after it */
  private until = 0;

  constructor(scene: THREE.Scene, layer: number, private readonly cap: number) {
    if (cap <= 0) return;
    const g = new THREE.InstancedBufferGeometry();
    // (a small three-cornered piece, about its middle)
    g.setAttribute('corner', new THREE.Float32BufferAttribute([0, 0.6, 0, -0.55, -0.4, 0.05, 0.5, -0.35, -0.05], 3));
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * REC), REC, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute('aV', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    g.setAttribute('aK', new THREE.InterleavedBufferAttribute(this.buf, 4, 8));
    const a = this.buf.array as Float32Array;
    for (let k = 0; k < cap; k++) a[k * REC + 3] = -1e6;
    g.instanceCount = cap;
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: this.uTime, uLight: this.uLight }, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'game_shards';
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.layers.set(layer);
    // (drawn, empty, for the first frames: its program is compiled now, not at the first crash)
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

  /** A shard from (x, y, z) (three.js, world) thrown at (vx, vy, vz), lying at `ground` once down; `kind` SHARD_* */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, ground: number, kind: number): void {
    if (!this.buf) return;
    const a = this.buf.array as Float32Array, o = this.at * REC, now = this.now();
    const s = this.rand();
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = now;
    a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = s;
    a[o + 8] = ground; a[o + 9] = 0.018 + 0.03 * this.rand(); a[o + 10] = kind; a[o + 11] = 0;
    this.buf.addUpdateRange(o, REC);
    this.buf.needsUpdate = true;
    this.at = (this.at + 1) % this.cap;
    this.live = Math.min(this.cap, this.live + 1);
    this.until = now + LIE + 6;
    if (this.mesh) this.mesh.visible = true;
  }

  /** a random number in [0, 1), for the page's spread of a burst */
  random(): number { return this.rand(); }

  private now(): number { return (performance.now() - this.t0) / 1000; }

  /** once a frame: the clock, and night (0 .. 1) */
  update(night: number): void {
    if (!this.mesh) return;
    const now = this.now();
    this.uTime.value = now;
    this.uLight.value = 1 - 0.85 * night;
    this.mesh.visible = now < this.until;
  }

  get count(): number { return this.live; }
}
