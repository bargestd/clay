// The game's tyre marks as they were until 25 Dec 2026, when the loop went to Rust (wasm/accra-ground tyres.rs): kept for
// tools/game/tyrecheck.mjs, which runs both on the same drives. Not in the game.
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
// Cost (perf-gate): main thread, per new snapshot, per game vehicle per wheel a few multiplies (16 vehicles at most);
// per segment or puff begun ten or eight floats written and their range uploaded. GPU: the marks' pixels (strips a
// fifth of a metre wide on the ground, one multiply each) and the puffs' (blended, faded out within 3 m of the camera
// and capped in number); two draws while anything is live, none otherwise. Memory 40 B a segment, 32 B a puff,
// registered. Off (a cap of 0): nothing made.
import * as THREE from 'three';
import { memory } from '../../../src/stream/memory';
import { soundOn } from '../../../src/sound/master';
import { S, V, VEH_OFF, VEH_REC } from '../../../src/game/shared';
/** where worn segments go */
export interface WearSink {
  add(ax: number, az: number, bx: number, bz: number, width: number, strength: number): void;
  reset(ox: number, oz: number): void;
}
export interface GrassWear extends WearSink { frame(x: number, z: number, relay: (sink: WearSink) => void): void }

/** a vehicle model's wheels, as the page has them (vehicles.json) */
export interface WheelModel { axleF: number; axleR: number; r: number; track: number; wid: number }

const SEG = 10;
const PUFF = 8;
/** a tyre leaves a mark past this skid; and a puff of smoke past that one */
const MARK_SKID = 0.18;
const SMOKE_SKID = 0.3;
/** a dust trail behind a tyre rolling on dry, dusty soft ground past this speed (m/s), and how many puffs a second at
 *  most, a rear tyre (a pool of 96 or more: a smaller one gets its share) */
const TRAIL_SPEED = 3;
const TRAIL_RATE = 7;
/** mud thrown from a tyre on ground wetter than this (0 .. 1), and how many clots a second at most, a tyre */
const MUD_WET = 0.35;
const MUD_RATE = 9;

/** the soft ground under a tyre at local (east, north): out[0] how dusty it is, out[1] how wet (each 0 .. 1); dusty under 0:
 *  no dust from it however a tyre slides (the sand the waves wet) */
export type Soil = (east: number, north: number, out: Float32Array) => void;

const MARK_VERT = /* glsl */ `
attribute vec2 corner;
attribute vec4 aA;
attribute vec4 aB;
attribute vec2 aC;
uniform float uTime;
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
  vA = aC.x * clamp(1.0 - age / (aB.w < 0.5 ? 120.0 : 240.0 + 120.0 * clamp(aB.w - 1.0, 0.0, 1.0)), 0.0, 1.0);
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

export class Tyres {
  private readonly marks: THREE.Mesh | null = null;
  private readonly puffs: THREE.Mesh | null = null;
  private readonly segBuf: THREE.InstancedInterleavedBuffer | null = null;
  private readonly puffBuf: THREE.InstancedInterleavedBuffer | null = null;
  private readonly uTime = { value: 0 };
  private readonly uLight = { value: 1 };
  private segAt = 0;
  private segN = 0;
  private puffAt = 0;
  /** the marks' and puffs' origin (three.js x, z): positions are kept relative to it */
  private ox = NaN;
  private oz = NaN;
  /** per vehicle slot and wheel: the last point marked (x, y, z), whether one is, what it was (1 wear), the puffs owed */
  private readonly last = new Float32Array(16 * 4 * 3);
  private readonly lastOn = new Uint8Array(16 * 4);
  private readonly lastKind = new Uint8Array(16 * 4);
  /** what each wheel's last mark was of (1 .. 2: a dry track to a wet one), eased from one ground to the next */
  private readonly lastMk = new Float32Array(16 * 4);
  private readonly owed = new Float32Array(16 * 4);
  /** per vehicle slot and wheel: the trail's dust and the mud owed */
  private readonly owedT = new Float32Array(16 * 4);
  private readonly owedM = new Float32Array(16 * 4);
  /** the soil under a tyre (Soil's out), and the sun's way for the tracks */
  private readonly sv = new Float32Array(2);
  private readonly uSun = { value: new THREE.Vector3(0.3, 0.9, 0.3).normalize() };
  private lastT = -1;
  /** frames left drawn empty, for the programs' compile */
  private warm = 3;
  private readonly t0 = performance.now();
  private readonly v = new THREE.Vector3();
  private readonly f = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly screech = new Screech();
  private seed = 0;
  /** the worn segments still kept, stamped again into the grass's wear map when it is laid round the camera anew */
  private readonly relay = (sink: WearSink): void => {
    if (!this.segBuf) return;
    const a = this.segBuf.array as Float32Array, now = this.uTime.value;
    for (let k = 0; k < this.segN; k++) {
      const o = k * SEG;
      if (a[o + 7] < 0.5) continue;
      const left = 1 - (now - a[o + 9]) / 240;
      if (left > 0) sink.add(a[o] + this.ox, a[o + 2] + this.oz, a[o + 4] + this.ox, a[o + 6] + this.oz, a[o + 3], a[o + 8] * left);
    }
  };

  private readonly wear: WearSink | null;
  constructor(scene: THREE.Scene, layer: number, private readonly segCap: number, private readonly puffCap: number,
    private readonly wearSink: GrassWear | null, private readonly ground: (east: number, north: number) => number,
    private readonly soil: Soil | null = null, private readonly sun: (() => THREE.Vector3) | null = null) {
    this.wear = wearSink;
    if (segCap > 0) {
      const g = quad();
      this.segBuf = new THREE.InstancedInterleavedBuffer(new Float32Array(segCap * SEG), SEG, 1).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aA', new THREE.InterleavedBufferAttribute(this.segBuf, 4, 0));
      g.setAttribute('aB', new THREE.InterleavedBufferAttribute(this.segBuf, 4, 4));
      g.setAttribute('aC', new THREE.InterleavedBufferAttribute(this.segBuf, 2, 8));
      // (both faces: a strip's winding seen from above depends on which way it was laid)
      const m = new THREE.ShaderMaterial({ vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, uniforms: { uTime: this.uTime, uSun: this.uSun }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      this.marks = this.make('game_tyremarks', g, m, layer, scene, 2);
      memory.add('game', segCap * SEG * 4);
    }
    if (puffCap > 0) {
      const g = quad();
      g.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
      this.puffBuf = new THREE.InstancedInterleavedBuffer(new Float32Array(puffCap * PUFF), PUFF, 1).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aP', new THREE.InterleavedBufferAttribute(this.puffBuf, 4, 0));
      g.setAttribute('aV', new THREE.InterleavedBufferAttribute(this.puffBuf, 4, 4));
      const m = new THREE.ShaderMaterial({ vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, uniforms: { uTime: this.uTime, uLight: this.uLight }, transparent: true,
        depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
      this.puffs = this.make('game_tyresmoke', g, m, layer, scene, 22);
      // (every puff's start "never": the pool is drawn whole, a dead puff collapses in the vertex shader)
      const a = this.puffBuf.array as Float32Array;
      for (let k = 0; k < puffCap; k++) a[k * PUFF + 3] = -1e6;
      memory.add('game', puffCap * PUFF * 4);
    }
  }

  private make(name: string, g: THREE.InstancedBufferGeometry, m: THREE.Material, layer: number, scene: THREE.Scene, order: number): THREE.Mesh {
    const mesh = new THREE.Mesh(g, m);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.layers.set(layer);
    mesh.renderOrder = order;
    // (drawn, with nothing to show, for the first frames: its program is compiled now, not on the first skid)
    mesh.visible = true;
    g.instanceCount = 1;
    scene.add(mesh);
    return mesh;
  }

  /** where the marks and puffs are kept from: a new one when a vehicle is 2 km from it (the old marks go) */
  private origin(x: number, z: number): void {
    // (NaN at first: compared, it is never near)
    if (Math.abs(x - this.ox) < 2000 && Math.abs(z - this.oz) < 2000) return;
    this.ox = Math.round(x / 256) * 256;
    this.oz = Math.round(z / 256) * 256;
    for (const m of [this.marks, this.puffs]) if (m) { m.position.set(this.ox, 0, this.oz); m.updateMatrix(); m.matrixWorldNeedsUpdate = true; }
    this.segN = 0;
    this.segAt = 0;
    if (this.marks) (this.marks.geometry as THREE.InstancedBufferGeometry).instanceCount = 0;
    this.lastOn.fill(0);
    this.wear?.reset(this.ox, this.oz);
  }

  /** a segment of mark from (ax, ay, az) to (bx, by, bz), relative to the origin */
  private segment(ax: number, ay: number, az: number, bx: number, by: number, bz: number, width: number, kind: number, strength: number, t: number): void {
    const buf = this.segBuf!, a = buf.array as Float32Array, k = this.segAt, o = k * SEG;
    a[o] = ax; a[o + 1] = ay; a[o + 2] = az; a[o + 3] = width;
    a[o + 4] = bx; a[o + 5] = by; a[o + 6] = bz; a[o + 7] = kind;
    a[o + 8] = strength; a[o + 9] = t;
    buf.addUpdateRange(o, SEG);
    buf.needsUpdate = true;
    this.segAt = (k + 1) % this.segCap;
    this.segN = Math.min(this.segCap, this.segN + 1);
    if (kind > 0.5) this.wear?.add(ax + this.ox, az + this.oz, bx + this.ox, bz + this.oz, width, strength);
  }

  /** a puff (kind: 0 smoke, 1 a slide's dust, 2 a trail's dust, 3 mud) */
  private puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, kind: number, t: number): void {
    const buf = this.puffBuf!, a = buf.array as Float32Array, k = this.puffAt, o = k * PUFF;
    const h = (this.seed = (this.seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = t;
    a[o + 4] = vx + (h - 0.5) * 1.2; a[o + 5] = vy + 0.2 + (kind === 3 ? ((h * 3.17) % 1) * 1.6 : 0); a[o + 6] = vz + (((h * 7.31) % 1) - 0.5) * 1.2; a[o + 7] = kind + h * 0.5;
    buf.addUpdateRange(o, PUFF);
    buf.needsUpdate = true;
    this.puffAt = (k + 1) % this.puffCap;
  }

  /** once a frame, with the newest snapshot (its vehicles' tyres), the vehicle models, night (0 .. 1), where the camera
   *  is (three.js x, z: the grass's wear is round it) */
  update(c: Float32Array, models: WheelModel[] | null, night: number, camX: number, camZ: number): void {
    if (this.warm > 0) { this.warm--; return; }
    const now = (performance.now() - this.t0) / 1000;
    this.uTime.value = now;
    this.uLight.value = 1 - 0.85 * night;
    if (this.sun) this.uSun.value.copy(this.sun());
    let loud = 0;
    const fresh = c[S.time] !== this.lastT;
    const dt = fresh && this.lastT >= 0 ? Math.min(0.1, c[S.time] - this.lastT) : 0;
    this.lastT = c[S.time];
    if (fresh && models) {
      const ox = c[S.ox], oy = c[S.oy];
      for (let i = 0; i < c[S.nVeh]; i++) {
        const o = VEH_OFF + i * VEH_REC, slot = c[o + V.slot], m = models[c[o + V.model]];
        if (!m || slot >= 16) continue;
        const px = c[o] + ox, py = c[o + 1], pz = c[o + 2] - oy;
        this.origin(px, pz);
        this.q.set(c[o + 3], c[o + 4], c[o + 5], c[o + 6]);
        const wheels = c[o + V.wheels], bits = c[o + V.tyres + 4], speed = Math.abs(c[o + V.speed]);
        const heavy = c[o + V.role] >= 4 && c[o + V.role] <= 6, moto = wheels === 2;
        const width = moto ? 0.12 : heavy ? 0.3 : 0.2;
        const player = (c[o + V.flags] & 4) !== 0;
        for (let w = 0; w < wheels; w++) {
          const skid = c[o + V.tyres + w], soft = ((bits >> w) & 1) === 1, onGround = ((bits >> (4 + w)) & 1) === 1;
          const k = slot * 4 + w;
          const front = moto ? w === 0 : w < 2;
          // the tyre's foot: its axle, its side, under its centre
          this.v.set(front ? m.axleF : m.axleR, c[o + V.wheelY + w] - m.r, moto ? 0 : (w % 2 ? 1 : -1) * m.track).applyQuaternion(this.q);
          const x = px + this.v.x - this.ox, z = pz + this.v.z - this.oz;
          // on the drawn surface: the terrain's own height on soft ground (its mesh is finer than the collision's
          // heightfield), on a road no lower than the road laid on it (a deck's is where the wheel stands)
          const gr = this.ground(px + this.v.x, -(pz + this.v.z));
          const y = soft ? gr : Math.max(py + this.v.y, gr + 0.05);
          const kind = soft ? 1 : 0;
          // what the soft ground is: dusty, wet (a track in it 1 .. 2 by how wet, past a damp start)
          let dusty = 0, wet = 0;
          if (soft && onGround && this.soil) { this.soil(px + this.v.x, -(pz + this.v.z), this.sv); dusty = this.sv[0]; wet = this.sv[1]; }
          const mk = soft && wet > 0.25 ? 1 + Math.min(1, wet) : kind;
          const marking = onGround && (skid > MARK_SKID || (soft && speed > 1.0));
          if (player && onGround && !soft) loud = Math.max(loud, skid);
          if (this.marks && marking) {
            const l = k * 3;
            if (this.lastOn[k] && this.lastKind[k] === kind) {
              const d = Math.hypot(x - this.last[l], z - this.last[l + 2]);
              // (moved, not driven: further than it goes in 0.4 s. A plain 3 m broke a fast car's track at every slow frame)
              if (d > 3 + speed * 0.4) { this.last[l] = x; this.last[l + 1] = y; this.last[l + 2] = z; }
              else if (d > Math.max(0.3, speed * 0.03)) {
                const strength = soft ? Math.min(0.95, 0.45 + 0.45 * skid + 0.015 * speed + 0.2 * wet) : 0.35 + 0.65 * skid;
                // (from one ground to the next over a couple of metres: the classes are 10 m cells, and a track ended square at each)
                if (kind) this.lastMk[k] += (mk - this.lastMk[k]) * Math.min(1, d / 1.5);
                this.segment(this.last[l], this.last[l + 1], this.last[l + 2], x, y, z, soft ? width * 1.35 : width, kind ? this.lastMk[k] : mk, strength, now);
                this.last[l] = x; this.last[l + 1] = y; this.last[l + 2] = z;
              }
            } else {
              this.last[l] = x; this.last[l + 1] = y; this.last[l + 2] = z;
              this.lastOn[k] = 1;
              this.lastKind[k] = kind;
              this.lastMk[k] = mk;
            }
          } else this.lastOn[k] = 0;
          // smoke from a road, dust from soft ground: puffs owed by how hard it slides
          if (this.puffs && onGround && skid > SMOKE_SKID && dt > 0 && dusty >= 0) {
            this.owed[k] += dt * (soft ? 14 : 22) * (skid - SMOKE_SKID) / (1 - SMOKE_SKID) * (heavy ? 1.4 : 1);
            // (carried on a little the way the car goes)
            this.f.set(1, 0, 0).applyQuaternion(this.q);
            const vx = this.f.x * c[o + V.speed] * 0.25, vz = this.f.z * c[o + V.speed] * 0.25;
            while (this.owed[k] >= 1) { this.owed[k] -= 1; this.puff(x, y + 0.15, z, vx, 0, vz, soft ? 1 : 0, now); }
          } else this.owed[k] = 0;
          // rolling on soft ground: a trail of dust behind a rear tyre where it is dry and dusty, clots of mud from
          // every tyre where it is wet
          if (this.puffs && soft && onGround && dt > 0) {
            const share = Math.min(1, this.puffCap / 96), vs = c[o + V.speed];
            this.f.set(1, 0, 0).applyQuaternion(this.q);
            if (wet < MUD_WET) {
              this.owedM[k] = 0;
              if ((moto ? w === 1 : w >= 2) && dusty > 0.15 && speed > TRAIL_SPEED) {
                this.owedT[k] += dt * TRAIL_RATE * share * dusty * (1 - wet / MUD_WET) * Math.min(1, (speed - TRAIL_SPEED) / 8);
                while (this.owedT[k] >= 1) { this.owedT[k] -= 1; this.puff(x, y + 0.1, z, this.f.x * vs * 0.08, 0, this.f.z * vs * 0.08, 2, now); }
              } else this.owedT[k] = 0;
            } else {
              this.owedT[k] = 0;
              if (speed > 2.5) {
                this.owedM[k] += dt * MUD_RATE * share * Math.min(1, wet) * Math.min(1, speed / 12);
                while (this.owedM[k] >= 1) { this.owedM[k] -= 1; this.puff(x - this.f.x * 0.3, y + 0.25, z - this.f.z * 0.3, this.f.x * vs * 0.35, 1.8, this.f.z * vs * 0.35, 3, now); }
              } else this.owedM[k] = 0;
            }
          } else { this.owedT[k] = 0; this.owedM[k] = 0; }
        }
      }
      if (this.marks) {
        (this.marks.geometry as THREE.InstancedBufferGeometry).instanceCount = this.segN;
        this.marks.visible = this.segN > 0;
      }
    }
    if (this.puffs) {
      (this.puffs.geometry as THREE.InstancedBufferGeometry).instanceCount = this.puffCap;
      this.puffs.visible = now - this.lastPuffT() < 3.5;
    }
    this.screech.level(loud);
    this.wearSink?.frame(camX, camZ, this.relay);
  }

  /** when the newest puff began (s on this clock) */
  private lastPuffT(): number {
    if (!this.puffBuf) return -1e6;
    const a = this.puffBuf.array as Float32Array, k = (this.puffAt + this.puffCap - 1) % this.puffCap;
    return a[k * PUFF + 3];
  }
}

/** The player's tyres squealing: a band of noise and a tone with a shake in it, as loud as `level` (0 .. 1). The audio
 *  context is made on the first key or pointer press, as the horns' is (browsers allow sound only after one) */
class Screech {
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
