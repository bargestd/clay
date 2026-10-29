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
//   - the screech of the player's own tyres: a WebAudio voice (a band of noise and a squealing tone) as loud as its
//     hardest-sliding tyre on a road, silent with the game's sound off (src/sound/master.ts).
//
// Cost (perf-gate): main thread, per new snapshot, per game vehicle per wheel a few multiplies (16 vehicles at most);
// per segment or puff begun ten or eight floats written and their range uploaded. GPU: the marks' pixels (strips a
// fifth of a metre wide on the ground, one multiply each) and the puffs' (blended, faded out within 3 m of the camera
// and capped in number); two draws while anything is live, none otherwise. Memory 40 B a segment, 32 B a puff,
// registered. Off (a cap of 0): nothing made.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { soundOn } from '../sound/master';
import { S, V, VEH_OFF, VEH_REC } from './shared';
import type { GrassWear, WearSink } from '../render/grassWear';

/** a vehicle model's wheels, as the page has them (vehicles.json) */
export interface WheelModel { axleF: number; axleR: number; r: number; track: number; wid: number }

const SEG = 10;
const PUFF = 8;
/** a tyre leaves a mark past this skid; and a puff of smoke past that one */
const MARK_SKID = 0.18;
const SMOKE_SKID = 0.3;

const MARK_VERT = /* glsl */ `
attribute vec2 corner;
attribute vec4 aA;
attribute vec4 aB;
attribute vec2 aC;
uniform float uTime;
varying float vA;
varying vec2 vUv;
varying float vKind;
void main() {
  vec3 a = aA.xyz, b = aB.xyz, d = b - a;
  vec2 n = normalize(vec2(-d.z, d.x) + vec2(1e-6, 0.0)) * aA.w * 0.5;
  // (a little over the drawn surface, which the page gives: tyres.ts update)
  vec3 p = mix(a, b, corner.x) + vec3(n.x, 0.0, n.y) * corner.y + vec3(0.0, 0.03, 0.0);
  float age = uTime - aC.y;
  // rubber fades over two minutes, a worn track over four
  vA = aC.x * clamp(1.0 - age / mix(120.0, 240.0, aB.w), 0.0, 1.0);
  vUv = vec2(corner.x * length(d) + aC.y * 7.0, corner.y);
  vKind = aB.w;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vA *= clamp(1.0 - (-mv.z - 60.0) / 30.0, 0.0, 1.0);
  gl_Position = projectionMatrix * mv;
  if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const MARK_FRAG = /* glsl */ `
varying float vA;
varying vec2 vUv;
varying float vKind;
void main() {
  float edge = 1.0 - smoothstep(0.55, 1.0, abs(vUv.y));
  // (the tread's grain, along the strip)
  float g = fract(sin(dot(floor(vec2(vUv.x * 5.0, vUv.y * 2.5)), vec2(12.9898, 78.233))) * 43758.5453);
  float a = vA * edge * (0.72 + 0.28 * g);
  vec3 tint = vKind > 0.5 ? vec3(0.56, 0.48, 0.34) : vec3(0.16, 0.16, 0.17);
  gl_FragColor = vec4(mix(vec3(1.0), tint, a), 1.0);
}`;

const PUFF_VERT = /* glsl */ `
attribute vec2 corner;
attribute vec4 aP;
attribute vec4 aV;
uniform float uTime;
varying vec2 vUv;
varying float vA;
varying float vDust;
void main() {
  float dust = step(0.5, aV.w);
  float life = mix(2.4, 1.7, dust);
  float age = uTime - aP.w, t = age / life;
  vUv = corner;
  vDust = dust;
  if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
  // carried on by the tyre's way and slowed by the air, rising, growing
  float size = mix(0.5, mix(3.4, 2.4, dust), sqrt(t)) * (0.85 + 0.3 * fract(aV.w * 7.13));
  // (its middle as high as half of it, so the ground never cuts its foot off square)
  vec3 p = aP.xyz + aV.xyz * (1.0 - exp(-age * 1.6)) / 1.6 + vec3(0.0, 0.45 * age + size * 0.42, 0.0);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec4 mv = viewMatrix * vec4((modelMatrix * vec4(p, 1.0)).xyz + (right * corner.x + up * corner.y) * size * 0.5, 1.0);
  // (thin close to the camera: a puff through the lens is a screen of pixels for nothing)
  vA = pow(1.0 - t, 1.5) * mix(0.42, 0.5, dust) * smoothstep(1.0, 4.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const PUFF_FRAG = /* glsl */ `
uniform float uLight;
varying vec2 vUv;
varying float vA;
varying float vDust;
void main() {
  // a soft round puff, its edge broken a little by its angle round the middle
  float ang = atan(vUv.y, vUv.x);
  float d = length(vUv) * (1.0 + 0.12 * sin(ang * 3.0 + vA * 9.0) + 0.08 * sin(ang * 5.0 - vA * 5.0));
  float a = vA * pow(1.0 - smoothstep(0.0, 1.0, d), 1.6);
  if (a < 0.004) discard;
  vec3 col = mix(vec3(0.84, 0.84, 0.86), vec3(0.58, 0.50, 0.39), vDust) * uLight;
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
  private readonly owed = new Float32Array(16 * 4);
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
    private readonly wearSink: GrassWear | null, private readonly ground: (east: number, north: number) => number) {
    this.wear = wearSink;
    if (segCap > 0) {
      const g = quad();
      this.segBuf = new THREE.InstancedInterleavedBuffer(new Float32Array(segCap * SEG), SEG, 1).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aA', new THREE.InterleavedBufferAttribute(this.segBuf, 4, 0));
      g.setAttribute('aB', new THREE.InterleavedBufferAttribute(this.segBuf, 4, 4));
      g.setAttribute('aC', new THREE.InterleavedBufferAttribute(this.segBuf, 2, 8));
      // (both faces: a strip's winding seen from above depends on which way it was laid)
      const m = new THREE.ShaderMaterial({ vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, uniforms: { uTime: this.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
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

  private puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, dust: boolean, t: number): void {
    const buf = this.puffBuf!, a = buf.array as Float32Array, k = this.puffAt, o = k * PUFF;
    const h = (this.seed = (this.seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = t;
    a[o + 4] = vx + (h - 0.5) * 1.2; a[o + 5] = vy + 0.2; a[o + 6] = vz + (((h * 7.31) % 1) - 0.5) * 1.2; a[o + 7] = (dust ? 1 : 0) + h * 0.5;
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
          const marking = onGround && (skid > MARK_SKID || (soft && speed > 1.0));
          if (player && onGround && !soft) loud = Math.max(loud, skid);
          if (this.marks && marking) {
            const l = k * 3;
            if (this.lastOn[k] && this.lastKind[k] === kind) {
              const d = Math.hypot(x - this.last[l], z - this.last[l + 2]);
              if (d > 3) { this.last[l] = x; this.last[l + 1] = y; this.last[l + 2] = z; }
              else if (d > Math.max(0.3, speed * 0.03)) {
                const strength = soft ? Math.min(0.9, 0.45 + 0.45 * skid + 0.015 * speed) : 0.35 + 0.65 * skid;
                this.segment(this.last[l], this.last[l + 1], this.last[l + 2], x, y, z, soft ? width * 1.35 : width, kind, strength, now);
                this.last[l] = x; this.last[l + 1] = y; this.last[l + 2] = z;
              }
            } else {
              this.last[l] = x; this.last[l + 1] = y; this.last[l + 2] = z;
              this.lastOn[k] = 1;
              this.lastKind[k] = kind;
            }
          } else this.lastOn[k] = 0;
          // smoke from a road, dust from soft ground: puffs owed by how hard it slides
          if (this.puffs && onGround && skid > SMOKE_SKID && dt > 0) {
            this.owed[k] += dt * (soft ? 14 : 22) * (skid - SMOKE_SKID) / (1 - SMOKE_SKID) * (heavy ? 1.4 : 1);
            // (carried on a little the way the car goes)
            this.f.set(1, 0, 0).applyQuaternion(this.q);
            const vx = this.f.x * c[o + V.speed] * 0.25, vz = this.f.z * c[o + V.speed] * 0.25;
            while (this.owed[k] >= 1) { this.owed[k] -= 1; this.puff(x, y + 0.15, z, vx, 0, vz, soft, now); }
          } else this.owed[k] = 0;
        }
      }
      if (this.marks) {
        (this.marks.geometry as THREE.InstancedBufferGeometry).instanceCount = this.segN;
        this.marks.visible = this.segN > 0;
      }
    }
    if (this.puffs) {
      (this.puffs.geometry as THREE.InstancedBufferGeometry).instanceCount = this.puffCap;
      this.puffs.visible = now - this.lastPuffT() < 2.5;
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
