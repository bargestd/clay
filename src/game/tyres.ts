// Tyres on the ground (Kobina, 25 Oct 2026: "Tyre screech marks burning rubber smoke", "what about grass wear and tear"),
// for the game's vehicles, from what the physics says of each tyre (wasm/accra-phys vehicle.rs skid, surface.rs: how
// hard it slides, whether it stands on soft ground: the terrain off the carriageways):
//   - marks: where a tyre slides on a road, a dark strip of rubber; where one rolls or slides on soft ground, a worn
//     track, browner and deeper the harder it was driven. A ring of segments (Quality.tyreMarks), one instanced draw
//     multiplied onto what is under it (it darkens the lit ground, so it needs no lighting of its own), fading over
//     minutes, and out beyond 60 m where it would darken the haze. The grass blades over a worn track lie down
//     (src/render/grassWear.ts, which takes the worn segments from here);
//   - smoke from a tyre sliding on a road, dust from one on soft ground: a pool of soft puffs (Quality.tyreSmoke), one
//     instanced draw, each placed, grown, carried on and faded in the vertex shader from where and when it began;
//   - (Kobina, 3 Dec 2026: "when you drive on dirt ground, some places show tire marks, but no place shows deformations,
//     dust, mud (very watery of almost dry)") what the soft ground is made of comes from the page (Soil: the ground's
//     class, the look painted on it, the rain): a track on it is drawn pressed in (its floor down, a lip of earth pushed
//     up each side, lit by the sun from its slopes; the tread printed in its floor when dry), darker and smoother the
//     wetter the ground, with water standing in it when soaked; a tyre rolling on dry, dusty ground past a walking
//     pace leaves a trail of dust that hangs and swells behind it; on wet ground it throws clots of mud instead, which
//     fly, fall and spread. Both from the same pool of puffs, at a rate scaled to the pool so a small one is not
//     overrun;
//   - the screech of the player's own tyres: a WebAudio voice (a band of noise and a squealing tone) as loud as its
//     hardest-sliding tyre on a road, silent with the game's sound off (src/sound/master.ts).
//
// Where each tyre stands, what it leaves and the rings of marks and puffs are Rust (wasm/accra-ground tyres.rs, 25 Dec
// 2026: there because that is where the page's ground is), in the kernel's memory; the TypeScript it was is
// tools/game/ts/tyres.ts, proved and timed against it by tools/game/tyrecheck.mjs. Here: the draws, sent from that
// memory, what the soft ground under a tyre is (the page's own: its painted classes, the rain, the waves), the sound.
//
// Cost (perf-gate): main thread, per new snapshot two calls and the vehicles' records copied over (16 at most, 2 kB), and
// the soil under each tyre on soft ground; per snapshot with marks or puffs begun their range uploaded. GPU: the marks'
// pixels (strips a fifth of a metre wide on the ground, one multiply each) and the puffs' (blended, faded out within 3 m
// of the camera and capped in number); two draws while anything is live, none otherwise. Memory 40 B a segment, 32 B a
// puff, registered. Off (a cap of 0): nothing made.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { soundOn } from '../sound/master';
import { S, VEH_CAP, VEH_OFF, VEH_REC } from './shared';
import { groundApi, groundMemory, initGround, smallGround, type GroundTerrain } from '../gen/groundKernel';
import { GrassWear } from '../render/grassWear';
import { winU } from '../render/shore/sandGlsl';
import type { Tyres as TyreKernel } from '../wasm/ground/accra_ground.js';

/** a vehicle model's wheels, as the page has them (vehicles.json) */
export interface WheelModel { axleF: number; axleR: number; r: number; track: number; wid: number }

/** floats a segment of mark (from x, y, z, width; to x, y, z, kind; strength, start) and a puff (x, y, z, start; way, kind) */
const SEG = 10;
const PUFF = 8;
/** what the kernel tells of a frame (tyres.rs `o`) */
const O = { segAt: 0, segNew: 1, segN: 2, puffAt: 3, puffNew: 4, puffT: 5, loud: 6, ox: 7, oz: 8, wearX: 9, wearZ: 10, wearAny: 11, wearR0: 12, wearR1: 13, n: 14 } as const;
/** tyres at most, and numbers asked and answered of each (east, north, the ground's height; how dusty, how wet) */
const ASKS = VEH_CAP * 4;
const ASK = 5;

/** the soft ground under a tyre at local (east, north): out[0] how dusty it is, out[1] how wet (each 0 .. 1); dusty under 0:
 *  no dust from it however a tyre slides (the sand the waves wet) */
export type Soil = (east: number, north: number, out: Float32Array) => void;

const MARK_VERT = /* glsl */ `
attribute vec2 corner;
attribute vec4 aA;
attribute vec4 aB;
attribute vec2 aC;
uniform float uTime;
uniform float uSwP;
varying float vA;
varying vec2 vUv;
varying float vKind;
varying vec2 vN;
varying float vW;
void main() {
  vec3 a = aA.xyz, b = aB.xyz, d = b - a;
  vec2 n0 = normalize(vec2(-d.z, d.x) + vec2(1e-6, 0.0)), n = n0 * aA.w * 0.5;
  vN = n0;
  vW = aA.w * 0.5;
  // (a little over the drawn surface, which the page gives: tyres.ts update)
  vec3 p = mix(a, b, corner.x) + vec3(n.x, 0.0, n.y) * corner.y + vec3(0.0, 0.03, 0.0);
  float age = uTime - aC.y;
  // rubber fades over two minutes, a worn track over four, a track in mud over six (aB.w: 0 rubber, 1 .. 2 a track,
  // the wetter the higher)
  // (a track no higher than the last waves came: firm sand takes less of one, and the next wave or two smooth it away. It lay
  // black under the wash for four minutes, 25 Dec 2026. How far up they came: shore/sandGlsl.ts winU, -100 without them)
  float washed = aB.w < 0.5 || uSwP < -50.0 ? 0.0 : 1.0 - smoothstep(uSwP * 0.06 + 0.4, uSwP * 0.06 + 0.7, p.y);
  vA = aC.x * (1.0 - 0.4 * washed) * clamp(1.0 - age / (aB.w < 0.5 ? 120.0 : mix(240.0 + 120.0 * clamp(aB.w - 1.0, 0.0, 1.0), 14.0, washed)), 0.0, 1.0);
  vUv = vec2(corner.x * length(d) + aC.y * 7.0, corner.y);
  vKind = aB.w;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vA *= clamp(1.0 - (-mv.z - 60.0) / 30.0, 0.0, 1.0);
  gl_Position = projectionMatrix * mv;
  if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
// (blended as twice the product with what is under it: 0.5 leaves the ground as it is, under it darkens, over it
// lightens, so a lip catching the sun can be brighter than the ground round it)
const MARK_FRAG = /* glsl */ `
uniform vec3 uSun;
varying float vA;
varying vec2 vUv;
varying float vKind;
varying vec2 vN;
varying float vW;
// a track's section across the strip (|y| 0 .. 1; the tyre's own width the middle three quarters): the floor pressed
// down (-1), the walls, a lip of the earth pushed out of it (up to 0.35), back to the ground at the strip's edge
float sect(float ay) { return mix(-1.0, 0.35, smoothstep(0.55, 0.8, ay)) * (1.0 - smoothstep(0.8, 1.0, ay)); }
void main() {
  float ay = abs(vUv.y);
  // (the tread's grain, along the strip)
  float g = fract(sin(dot(floor(vec2(vUv.x * 5.0, vUv.y * 2.5)), vec2(12.9898, 78.233))) * 43758.5453);
  if (vKind < 0.5) {
    float a = vA * (1.0 - smoothstep(0.55, 1.0, ay)) * (0.72 + 0.28 * g);
    gl_FragColor = vec4(mix(vec3(0.5), vec3(0.08, 0.08, 0.085), a), 1.0);
    return;
  }
  float wet = clamp(vKind - 1.0, 0.0, 1.0);
  // pressed in 3 to 7 cm, deeper the wetter: the section's slope across (metres down a metre) tilts the ground's
  // normal, and the sun lights the walls and the lip by it
  float depth = (0.03 + 0.04 * wet) * min(1.0, vA * 1.4);
  float s = (sect(ay + 0.03) - sect(ay - 0.03)) / 0.06 * sign(vUv.y) * depth / max(vW, 0.05);
  vec3 nrm = normalize(vec3(-s * vN.x, 1.0, -s * vN.y));
  float lit = clamp(clamp(dot(nrm, uSun), 0.0, 1.0) / max(uSun.y, 0.3), 0.6, 1.45);
  float h = sect(ay);
  // the tread printed in the floor (chevrons), smoothed away in mud
  float tread = step(0.5, fract(vUv.x * 12.0 + ay * 1.6)) * (1.0 - smoothstep(0.5, 0.62, ay)) * (1.0 - wet);
  float occ = 1.0 - 0.14 * clamp(-h, 0.0, 1.0) - 0.07 * tread;
  vec3 floorC = mix(vec3(0.76, 0.68, 0.57), vec3(0.4, 0.32, 0.24), wet);
  // (water standing in a soaked track: darker, greyer)
  floorC = mix(floorC, vec3(0.28, 0.28, 0.29), smoothstep(0.75, 1.0, wet) * clamp(-h, 0.0, 1.0));
  vec3 lipC = mix(vec3(1.05, 1.02, 0.98), vec3(0.6, 0.5, 0.4), wet);
  vec3 c = mix(floorC, lipC, smoothstep(-0.2, 0.3, h)) * occ * mix(1.0, lit, 0.85);
  float a = vA * (1.0 - smoothstep(0.92, 1.0, ay)) * (0.85 + 0.15 * g);
  gl_FragColor = vec4(mix(vec3(0.5), c * 0.5, a), 1.0);
}`;

const PUFF_VERT = /* glsl */ `
attribute vec2 corner;
attribute vec4 aP;
attribute vec4 aV;
uniform float uTime;
varying vec2 vUv;
varying float vA;
varying float vKind;
varying float vSeed;
void main() {
  // aV.w: the kind (0 smoke, 1 dust from a slide, 2 a dust trail, 3 mud thrown) and a random half in its fraction
  float kind = floor(aV.w + 1e-3), rnd = fract(aV.w) * 2.0;
  float dust = step(0.5, kind), trail = step(1.5, kind) * step(kind, 2.5), mud = step(2.5, kind);
  float life = mud > 0.5 ? 0.9 : trail > 0.5 ? 3.4 : mix(2.4, 1.7, dust);
  float age = uTime - aP.w, t = age / life;
  vUv = corner;
  vKind = kind;
  vSeed = rnd;
  if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
  float size;
  vec3 p;
  if (mud > 0.5) {
    // clots flung off the tread: thrown, falling, spreading apart, stopped by the ground
    size = mix(0.22, 0.9, sqrt(t)) * (0.8 + 0.4 * rnd);
    p = aP.xyz + aV.xyz * age + vec3(0.0, -4.9 * age * age, 0.0);
    p.y = max(p.y, aP.y - 0.1);
  } else if (trail > 0.5) {
    // dust rolled up behind a tyre: it hangs where it was raised, drifting, rising slowly, swelling
    size = mix(1.2, 5.5, sqrt(t)) * (0.8 + 0.4 * rnd);
    p = aP.xyz + aV.xyz * (1.0 - exp(-age * 0.9)) / 0.9 + vec3(0.0, 0.22 * age + size * 0.36, 0.0);
  } else {
    // carried on by the tyre's way and slowed by the air, rising, growing
    size = mix(0.5, mix(3.4, 2.4, dust), sqrt(t)) * (0.85 + 0.3 * fract(aV.w * 7.13));
    // (its middle as high as half of it, so the ground never cuts its foot off square)
    p = aP.xyz + aV.xyz * (1.0 - exp(-age * 1.6)) / 1.6 + vec3(0.0, 0.45 * age + size * 0.42, 0.0);
  }
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec4 mv = viewMatrix * vec4((modelMatrix * vec4(p, 1.0)).xyz + (right * corner.x + up * corner.y) * size * 0.5, 1.0);
  // (thin close to the camera: a puff through the lens is a screen of pixels for nothing; a trail's large ones from
  // a little further out, the chase camera being in its own car's dust)
  float near = mud > 0.5 ? smoothstep(0.4, 1.5, -mv.z) : trail > 0.5 ? smoothstep(1.2, 5.0, -mv.z) : smoothstep(1.0, 4.0, -mv.z);
  vA = (mud > 0.5 ? 1.0 - smoothstep(0.75, 1.0, t) : trail > 0.5 ? pow(1.0 - t, 1.3) * 0.46 * smoothstep(0.0, 0.08, t) : pow(1.0 - t, 1.5) * mix(0.42, 0.5, dust)) * near;
  gl_Position = projectionMatrix * mv;
}`;
const PUFF_FRAG = /* glsl */ `
uniform float uLight;
varying vec2 vUv;
varying float vA;
varying float vKind;
varying float vSeed;
void main() {
  if (vKind > 2.5) {
    // mud: a few dark clots in the quad, flying apart as it grows
    float m = 0.0;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      vec2 c = vec2(fract(sin(fi * 12.9898 + vSeed * 78.233) * 43758.5453), fract(sin(fi * 39.346 + vSeed * 11.135) * 43758.5453)) * 1.3 - 0.65;
      float r = 0.12 + 0.1 * fract(fi * 0.618 + vSeed);
      m = max(m, 1.0 - smoothstep(r * 0.55, r, length(vUv - c)));
    }
    m *= vA;
    if (m < 0.02) discard;
    gl_FragColor = vec4(vec3(0.2, 0.15, 0.1) * uLight * m, m);
    return;
  }
  // a soft round puff, its edge broken a little by its angle round the middle
  float ang = atan(vUv.y, vUv.x);
  float d = length(vUv) * (1.0 + 0.12 * sin(ang * 3.0 + vA * 9.0) + 0.08 * sin(ang * 5.0 - vA * 5.0));
  float a = vA * pow(1.0 - smoothstep(0.0, 1.0, d), 1.6);
  if (a < 0.004) discard;
  // (smoke grey; a slide's dust brown, a trail's the paler red-brown of dry laterite in the air)
  vec3 col = mix(vec3(0.84, 0.84, 0.86), vKind > 1.5 ? vec3(0.8, 0.66, 0.52) : vec3(0.58, 0.50, 0.39), step(0.5, vKind)) * uLight;
  gl_FragColor = vec4(col * a, a);
}`;

function quad(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('corner', new THREE.Float32BufferAttribute([0, -1, 1, -1, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = 0;
  return g;
}

/** a view of the kernel's memory, made again when that has grown (a view dies then) */
function viewOf<T extends { byteLength: number }>(make: () => T): () => T {
  let v = make();
  return () => (v.byteLength ? v : (v = make()));
}

export class Tyres {
  private marks: THREE.Mesh<THREE.InstancedBufferGeometry> | null = null;
  private puffs: THREE.Mesh<THREE.InstancedBufferGeometry> | null = null;
  private segBuf: THREE.InstancedInterleavedBuffer | null = null;
  private puffBuf: THREE.InstancedInterleavedBuffer | null = null;
  private readonly uTime = { value: 0 };
  private readonly uLight = { value: 1 };
  private readonly uSun = { value: new THREE.Vector3(0.3, 0.9, 0.3).normalize() };
  /** the kernel, once its module is there, and its memory: the vehicles going in, the tyres asked about, the answers */
  private k: TyreKernel | null = null;
  private veh!: () => Float32Array;
  private ask!: () => Float64Array;
  private out!: () => Float64Array;
  private wear: GrassWear | null = null;
  private models: WheelModel[] | null = null;
  /** the vehicles in the snapshot's own memory, and which snapshot's memory that is */
  private from: Float32Array | null = null;
  private vehs: Float32Array = new Float32Array(0);
  private readonly sv = new Float32Array(2);
  private lastT = -1;
  /** the marks' and puffs' origin (three.js x, z): positions are kept relative to it */
  private ox = NaN;
  private oz = NaN;
  /** how hard the player's tyres slide, and when that was told (s) */
  private loud = 0;
  private toldAt = 0;
  /** frames left drawn empty, for the programs' compile */
  private warm = 3;
  private readonly t0 = performance.now();
  private readonly screech = new Screech();

  /** `terrain`: the ground the tyres stand on (none: `ground` is asked for its height, as on the playground's pages) */
  constructor(private readonly scene: THREE.Scene, private readonly layer: number, private readonly segCap: number, private readonly puffCap: number, grass: boolean,
    private readonly terrain: GroundTerrain | null, private readonly ground: (east: number, north: number) => number,
    private readonly soil: Soil | null = null, private readonly sun: (() => THREE.Vector3) | null = null) {
    void initGround().then(async () => { if (!groundApi().Tyres) { const g = await smallGround(); this.start(grass && segCap > 0, g.api.Tyres, g.memory); } else this.start(grass && segCap > 0, groundApi().Tyres, groundMemory); });
  }

  private start(grass: boolean, Kernel: typeof TyreKernel, memory: () => ArrayBuffer): void {
    const { segCap, puffCap } = this, k = new Kernel(segCap, puffCap, grass);
    if (this.terrain) k.on(this.terrain);
    this.veh = viewOf(() => new Float32Array(memory(), k.veh_ptr(), VEH_CAP * VEH_REC));
    this.ask = viewOf(() => new Float64Array(memory(), k.ask_ptr(), ASKS * ASK));
    this.out = viewOf(() => new Float64Array(memory(), k.out_ptr(), O.n));
    if (grass) this.wear = new GrassWear(viewOf(() => new Uint8Array(memory(), k.wear_ptr(), 256 * 256)));
    if (segCap > 0) {
      const g = quad();
      this.segBuf = this.ring(() => new Float32Array(memory(), k.seg_ptr(), segCap * SEG), SEG);
      g.setAttribute('aA', new THREE.InterleavedBufferAttribute(this.segBuf, 4, 0));
      g.setAttribute('aB', new THREE.InterleavedBufferAttribute(this.segBuf, 4, 4));
      g.setAttribute('aC', new THREE.InterleavedBufferAttribute(this.segBuf, 2, 8));
      // (both faces: a strip's winding seen from above depends on which way it was laid)
      const m = new THREE.ShaderMaterial({ vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, uniforms: { uTime: this.uTime, uSun: this.uSun, uSwP: winU.uSwP }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      this.marks = this.make('game_tyremarks', g, m, 2);
    }
    if (puffCap > 0) {
      const g = quad();
      g.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
      this.puffBuf = this.ring(() => new Float32Array(memory(), k.puff_ptr(), puffCap * PUFF), PUFF);
      g.setAttribute('aP', new THREE.InterleavedBufferAttribute(this.puffBuf, 4, 0));
      g.setAttribute('aV', new THREE.InterleavedBufferAttribute(this.puffBuf, 4, 4));
      const m = new THREE.ShaderMaterial({ vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, uniforms: { uTime: this.uTime, uLight: this.uLight }, transparent: true,
        depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
      this.puffs = this.make('game_tyresmoke', g, m, 22);
    }
    this.k = k;
  }

  /** a ring of the kernel's, drawn from where it lies (three.js reads `array` when it sends: the view of then) */
  private ring(make: () => Float32Array<ArrayBuffer>, stride: number): THREE.InstancedInterleavedBuffer {
    const at = viewOf(make), b = new THREE.InstancedInterleavedBuffer(at(), stride, 1).setUsage(THREE.DynamicDrawUsage);
    Object.defineProperty(b, 'array', { get: at });
    memory.add('game', at().byteLength);
    return b;
  }

  private make(name: string, g: THREE.InstancedBufferGeometry, m: THREE.Material, order: number): THREE.Mesh<THREE.InstancedBufferGeometry> {
    const mesh = new THREE.Mesh(g, m);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.layers.set(this.layer);
    mesh.renderOrder = order;
    // (drawn, with nothing to show, for the first frames: its program is compiled now, not on the first skid)
    mesh.visible = true;
    g.instanceCount = 1;
    this.scene.add(mesh);
    return mesh;
  }

  /** the `n` begun from the ring's place `at` on, to be sent: they go round its end */
  private begun(b: THREE.InstancedInterleavedBuffer, at: number, n: number, cap: number): void {
    if (!n) return;
    const first = Math.min(n, cap - at), s = b.stride;
    if (n >= cap) b.addUpdateRange(0, cap * s);
    else {
      b.addUpdateRange(at * s, first * s);
      if (n > first) b.addUpdateRange(0, (n - first) * s);
    }
    b.needsUpdate = true;
  }

  /** once a frame, with the newest snapshot (its vehicles' tyres), the vehicle models, night (0 .. 1), where the camera
   *  is (three.js x, z: the grass's wear is round it) */
  update(c: Float32Array, models: WheelModel[] | null, night: number, camX: number, camZ: number): void {
    const k = this.k;
    if (!k) return;
    if (this.warm > 0) { this.warm--; return; }
    const now = (performance.now() - this.t0) / 1000;
    this.uTime.value = now;
    this.uLight.value = 1 - 0.85 * night;
    if (this.sun) this.uSun.value.copy(this.sun());
    if (models && models !== this.models) {
      this.models = models;
      k.set_models(Float64Array.from(models.flatMap((m) => (m ? [m.axleF, m.axleR, m.r, m.track, 1] : [0, 0, 0, 0, 0]))));
    }
    if (models && c[S.time] !== this.lastT) { this.lastT = c[S.time]; this.snapshot(k, c, now); }
    if (this.puffs) this.puffs.visible = now - this.out()[O.puffT] < 3.5;
    // (between two snapshots as loud as at the last; none for a while: the game stands still)
    this.screech.level(now - this.toldAt < 0.15 ? this.loud : 0);
    if (this.wear) {
      k.wear(camX, camZ, now);
      const o = this.out();
      this.wear.frame(o[O.wearX], o[O.wearZ], o[O.wearAny] > 0, o[O.wearR0], o[O.wearR1]);
    }
  }

  private snapshot(k: TyreKernel, c: Float32Array, now: number): void {
    if (c !== this.from) { this.from = c; this.vehs = c.subarray(VEH_OFF, VEH_OFF + VEH_CAP * VEH_REC); }
    this.veh().set(this.vehs);
    const n = k.feet(c[S.nVeh], c[S.ox], c[S.oy], c[S.time]);
    if (n < 0) return;
    const a = this.ask(), sv = this.sv;
    for (let i = 0, p = 0; i < n; i++, p += ASK) {
      if (!this.terrain) a[p + 2] = this.ground(a[p], a[p + 1]);
      if (this.soil) { this.soil(a[p], a[p + 1], sv); a[p + 3] = sv[0]; a[p + 4] = sv[1]; }
    }
    k.roll(now);
    const o = this.out();
    this.loud = o[O.loud];
    this.toldAt = now;
    if (o[O.ox] === o[O.ox] && (o[O.ox] !== this.ox || o[O.oz] !== this.oz)) {
      this.ox = o[O.ox]; this.oz = o[O.oz];
      for (const m of [this.marks, this.puffs]) if (m) { m.position.set(this.ox, 0, this.oz); m.updateMatrix(); m.matrixWorldNeedsUpdate = true; }
    }
    if (this.marks) {
      this.begun(this.segBuf!, o[O.segAt], o[O.segNew], this.segCap);
      this.marks.geometry.instanceCount = o[O.segN];
      this.marks.visible = o[O.segN] > 0;
    }
    if (this.puffs) {
      this.begun(this.puffBuf!, o[O.puffAt], o[O.puffNew], this.puffCap);
      this.puffs.geometry.instanceCount = this.puffCap;
    }
  }
}

/** The player's tyres squealing: a band of noise and a tone with a shake in it, as loud as `level` (0 .. 1). The audio
 *  context is made on the first key or pointer press, as the horns' is (browsers allow sound only after one) */
export class Screech {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private tone: OscillatorNode | null = null;
  private on = 0;

  constructor() {
    const wake = () => {
      try {
        if (!this.ctx) this.build(new AudioContext());
        if (this.ctx!.state === 'suspended') void this.ctx!.resume();
      } catch { /* no audio on this device */ }
    };
    addEventListener('pointerdown', wake, { passive: true });
    addEventListener('keydown', wake, { passive: true });
  }

  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(ctx.destination);
    this.gain = out;
    // the rubber's hiss: a second of noise looped through a band round 2.4 kHz
    const n = ctx.sampleRate, buf = ctx.createBuffer(1, n, n), d = buf.getChannelData(0);
    let s = 1;
    for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 2400; band.Q.value = 2.5;
    const hiss = ctx.createGain();
    hiss.gain.value = 0.5;
    noise.connect(band).connect(hiss).connect(out);
    // the squeal: a tone near 1 kHz shaken a few times a second
    const tone = ctx.createOscillator();
    tone.type = 'sawtooth'; tone.frequency.value = 980;
    const shake = ctx.createOscillator(), depth = ctx.createGain();
    shake.frequency.value = 7; depth.gain.value = 30;
    shake.connect(depth).connect(tone.frequency);
    const ring = ctx.createBiquadFilter();
    ring.type = 'bandpass'; ring.frequency.value = 1100; ring.Q.value = 6;
    const sq = ctx.createGain();
    sq.gain.value = 0.35;
    tone.connect(ring).connect(sq).connect(out);
    noise.start(); tone.start(); shake.start();
    this.tone = tone;
  }

  /** a frame's level: eased by the audio thread, set only when it changes enough to hear */
  level(l: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.gain || ctx.state !== 'running') return;
    const want = soundOn() && l > 0.15 ? Math.min(1, (l - 0.15) / 0.6) * 0.22 : 0;
    if (Math.abs(want - this.on) < 0.01) return;
    this.on = want;
    this.gain.gain.setTargetAtTime(want, ctx.currentTime, 0.06);
    this.tone!.frequency.setTargetAtTime(900 + 260 * Math.min(1, l), ctx.currentTime, 0.1);
  }
}
