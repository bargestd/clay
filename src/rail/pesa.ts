// Ghana's unit 002 (docs/research/train; Kobina, 29 Dec 2026: "build the outside of train 002"): a Pesa Link of two cars on three bogies, made by formula in
// Rust (wasm/accra-train pesa.rs, src/workers/pesa.worker.ts) at four levels and drawn here: its paint, its glass, its lamps, its doors and wheels.
//
// Cost: made once at load in a worker that then ends. A frame: for each train in range five matrices and five fours of numbers (nothing allocated). Drawn: a
// draw for each model and level in view, their glass at the two near levels, and one plain shell a car for the shadows. Two programs, one 2048 x 1024 picture.
// Paint is chosen a corner at a time in the vertex shader; the wave in the panels and the dirt are the shared noise's, at sizes that do not repeat along a car.
import * as THREE from 'three';
import { NO_PROBE_LAYER } from '../render/lighting/probes';
import { memory } from '../stream/memory';
import { wearNoiseTexture } from '../render/wearNoise';
import type { SharedUniforms } from '../render/materials';
import { marksTexture } from './pesaMarks';
import * as K from '../wasm/train/accra_train.js';
import { floats, type PesaDesk } from './pesaDesk';
import type { PesaLamps } from './pesaLamps';
import type { PesaSaloon } from './pesaSaloon';
import type { PesaModels, PesaPart } from '../workers/pesa.worker';

/** a car's end bogie from the joint (m), its axles' half spacing and the joint's, the wheels' radius (pesa.rs) */
export const BOGIE = 16.82, NOSE = 21.87, WHEEL = 0.39;
const LEVELS = 4;

// a paint each: colour, roughness, metal, how much of the open sky reaches it. (pesa.rs `id`, in its order)
const PAINT: [hex: number, rough: number, metal: number, open: number][] = [
  [0xe9ebea, 0.2, 0, 1], [0x0a7a4c, 0.22, 0, 1], [0xe2b21c, 0.24, 0, 1], [0x9c9a94, 0.27, 0, 1], [0xaeaaa0, 0.24, 0, 1], [0xcfcabd, 0.24, 0, 1],
  [0xce1b2b, 0.22, 0, 1], [0xf6cf14, 0.22, 0, 1], [0x079455, 0.22, 0, 1], [0x0c0d0e, 0.16, 0, 1], [0xe0b010, 0.24, 0, 1], [0x6a635b, 0.5, 0, 1],
  [0x4b4f52, 0.42, 0.1, 1], [0xa9a9a6, 0.26, 0.95, 0.95], [0x7d7063, 0.6, 0.3, 1], [0x1f2123, 0.62, 0, 1], [0xc2c6c7, 0.4, 0.1, 1], [0x15171a, 0.6, 0.1, 0.7],
  [0xf4f4ee, 0.12, 0, 1], [0x9c1016, 0.12, 0, 1], [0xd6d8da, 0.1, 1, 0.8], [0xffffff, 0.35, 0, 1], [0xffffff, 0.4, 0, 1], [0x6d7073, 0.7, 0, 0.35],
  [0xc9c7c1, 0.6, 0, 0.4], [0x33363a, 0.92, 0, 0.45], [0x1c1d20, 0.5, 0, 0.45], [0xffffff, 0.5, 0, 1], [0x2a2c2f, 0.7, 0, 0.5], [0x141516, 0.8, 0, 0.4],
  [0x1a120d, 0.05, 0, 1], [0x0d1113, 0.05, 0, 1], [0x101112, 0.05, 0, 1], [0x2f4a38, 0.3, 0, 1], [0x5a1a08, 0.22, 0, 1],
];
/** a car's state in its instance: how far its left and right doors are open (0 to 1), how far its wheels have turned (rad; a car: how far its wipers have swung, 0 to 1), and its lights: 1 the red car, 2 head
 *  lamps, 4 tail lamps, 8 the saloon's, 16 and 32 its left and right doors released, 64 and 128 closing; over them its cab's outer doors, 0 to 127 each (256 and 32,768 of each; all of it made in stand.rs) */
/** a car's doors in the driving's block (doors.rs `out`): eight numbers a car */
export const DOOR = { left: 0, right: 1, cabL: 2, cabR: 3, inner: 4, toilet: 5, lampL: 6, lampR: 7, each: 8 } as const;

const VERT = /* glsl */`
attribute vec4 aP;
attribute vec4 iState;
uniform vec4 uPaint[${PAINT.length}];
uniform vec2 uLook[${PAINT.length}];
varying vec3 vCol; varying vec4 vLook; varying vec3 vAt; varying vec2 vUvP; flat varying int vId; flat varying float vMode;
// the windscreen's surface, fitted to the body (within 7 mm)
float trGlass(vec2 q) { float z = q.y - 3.0, y = q.x * q.x; return 20.4404 - 0.8947 * z - 0.3934 * z * z - y * (0.0679 + 0.0194 * z + 0.0321 * y); }
void trainMove(inout vec3 p, inout vec3 n) {
  int part = int(aP.y + 0.5);
  if (part == 0) return;
  if (part < 3) {                                   // a door's leaf: out from the side, then along it
    float d = p.z < 0.0 ? iState.x : iState.y;
    p.z += sign(p.z) * 0.085 * smoothstep(0.0, 0.25, d);
    p.x += (part == 1 ? 0.68 : -0.68) * smoothstep(0.2, 1.0, d);
  } else if (part == 12) {                          // the cab's outer door: in, about its back edge (doors.rs HINGE)
    float g = sign(p.z), a = 1.36 * smoothstep(0.0, 1.0, (p.z < 0.0 ? mod(floor(iState.w / 256.0), 128.0) : floor(iState.w / 32768.0)) / 127.0), c = cos(a), s = sin(a);
    vec2 q = vec2(p.x - 18.12, p.z * g - 1.385), m = vec2(n.x, n.z * g); q = vec2(q.x * c + q.y * s, q.y * c - q.x * s); m = vec2(m.x * c + m.y * s, m.y * c - m.x * s);
    p.x = q.x + 18.12; p.z = (q.y + 1.385) * g; n.x = m.x; n.z = m.y * g;
  } else if (part > 9) {                            // a wiper: swung about its foot, its height over the curved glass kept
    vec2 f = part == 10 ? vec2(-0.62, 2.69) : vec2(-0.08, 2.69), q = p.zy - f; float a = iState.z * (part == 10 ? -0.95 : 1.75), c = cos(a), s = sin(a);
    float off = p.x - trGlass(p.zy); p.zy = f + vec2(q.x * c - q.y * s, q.x * s + q.y * c); p.x = trGlass(p.zy) + off;
  } else {                                          // a pair of wheels, turned on its axle
    float x = part < 5 ? 1.05 : 1.3, c = cos(iState.z), s = sin(iState.z);
    if ((part & 1) == 0) x = -x;
    vec2 q = p.xy - vec2(x, ${WHEEL});
    p.xy = vec2(q.x * c + q.y * s, q.y * c - q.x * s) + vec2(x, ${WHEEL});
    n.xy = vec2(n.x * c + n.y * s, n.y * c - n.x * s);
  }
}`;
const VERT_LOOK = /* glsl */`
  int trId = int(aP.x + 0.5);
  vId = trId; vMode = iState.w;
  vec4 trP = uPaint[trId];
  if (trId == 1 && mod(iState.w, 2.0) > 0.5) trP = uPaint[6];
  vCol = trP.rgb; vLook = vec4(trP.a, uLook[trId], 0.0); vAt = transformed; vUvP = aP.zw;`;
const FRAG = /* glsl */`
varying vec3 vCol; varying vec4 vLook; varying vec3 vAt; varying vec2 vUvP; flat varying int vId; flat varying float vMode;
uniform sampler2D uTrNoise; uniform sampler2D uMarks; uniform float uNight;
float trOpen;
bool trOn(float bit) { return mod(floor(vMode / bit), 2.0) > 0.5; }`;

function material(shared: SharedUniforms, marks: THREE.Texture, glass: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ side: glass ? THREE.FrontSide : THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: 1, metalness: 1, transparent: glass, depthWrite: !glass });
  if (glass) { m.premultipliedAlpha = true; m.forceSinglePass = true; }
  const col = new THREE.Color(), paint = PAINT.map(([h, r]) => { col.setHex(h); return new THREE.Vector4(col.r, col.g, col.b, r); }), look = PAINT.map(([, , metal, open]) => new THREE.Vector2(metal, open));
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uPaint: { value: paint }, uLook: { value: look }, uTrNoise: { value: wearNoiseTexture() }, uMarks: { value: marks }, uNight: shared.uNight });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 trPos = position; trainMove(trPos, objectNormal);')
      .replace('#include <begin_vertex>', `vec3 transformed = trPos;\n${VERT_LOOK}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG}`)
      .replace('#include <color_fragment>', glass ? /* glsl */`
        diffuseColor.rgb = vCol;
        // how much of what is behind each glass is lost: the saloon's copper tint, the cab's screen, the lamps' cover
        diffuseColor.a = vId == 30 ? 0.74 : vId == 31 ? 0.55 : 0.1;
        if (vId == 21 || vId == 22) { vec4 t = texture2D(uMarks, vUvP / vec2(256.0, 128.0)); diffuseColor = vId == 21 ? vec4(t.rgb * 0.5, 1.0) : t; }
        if (vId == 29) { float d = abs(vUvP.x / 255.0 - 0.5) * 0.06, h = vUvP.y / 255.0 * 0.03, f = max(fwidth(vUvP.x) / 255.0 * 0.06, 1e-5); diffuseColor.a = clamp((h - d) / f + 0.5, 0.0, 1.0) * min(1.0, 2.0 * h / f); }
        trOpen = 1.0;` : /* glsl */`
        vec3 trC = vCol; trOpen = vLook.z;
        bool trShell = vId < 12 || vId == 16;
        vec4 trN = textureLod(uTrNoise, vec2(vAt.x * 0.043, (vAt.y + abs(vAt.z)) * 0.081) + vec2(mod(vMode, 2.0) * 0.31, 0.0), 0.0), trF = textureLod(uTrNoise, vec2(vAt.x * 0.31 + vAt.z * 0.17, vAt.y * 0.47 - vAt.z * 0.13), 0.0);
        // laterite thrown up from the track on the skirts and the nose's foot, brake dust under them, soot by the exhausts
        float trDust = trShell ? smoothstep(1.25, 0.3, vAt.y) * (0.10 + 0.32 * trN.r * trF.g) + 0.10 * smoothstep(3.7, 4.0, vAt.y) * trF.b : vLook.y > 0.9 && vId == 13 ? 0.0 : vId < 18 ? (0.12 + 0.30 * trF.r * trF.g) * smoothstep(1.6, 1.1, vAt.y) : 0.0;
        trC = mix(trC, trShell ? vec3(0.27, 0.16, 0.085) : vec3(0.13, 0.085, 0.055), trDust);
        if (trShell) trC *= 1.0 - 0.35 * smoothstep(3.8, 4.0, vAt.y) * smoothstep(1.7, 0.1, abs(vAt.x - 15.6)) * trN.g;
        // the inside of the skin, lined (pesaSaloon.ts): what is left of it to see is the bars across the panes and the doors' edges
        if (!gl_FrontFacing && vId < 12) { trC = vec3(0.03); trOpen = 0.3; }
        // under the floor little sky comes in
        if (vId >= 12 && vId <= 15 && vAt.y < 1.12) trOpen *= mix(0.22, 1.0, smoothstep(0.62, 0.98, abs(vAt.z))) * mix(1.0, 0.6, smoothstep(0.8, 1.05, vAt.y));
        diffuseColor.rgb = trC;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vLook.x;${glass ? 'if (vId == 22) roughnessFactor = 0.3;' : ' roughnessFactor = min(1.0, roughnessFactor + trDust * 0.9); if (!gl_FrontFacing) roughnessFactor = 0.7;'}`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vLook.y${glass ? '' : ' * (1.0 - trDust)'};`)
      .replace('#include <normal_fragment_maps>', glass ? '' : /* glsl */`
        // thin sheet over its frames: long low waves that bend what it mirrors
        if (trShell && gl_FrontFacing && vAt.y > 0.5) {
          float a = textureLod(uTrNoise, vec2(vAt.x * 0.021, vAt.y * 0.034), 0.0).g - 0.5, b = textureLod(uTrNoise, vec2(vAt.x * 0.027 + 0.4, vAt.y * 0.019), 0.0).r - 0.5;
          vec3 w = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, u = normalize(cross(w, normal) + 1e-4);
          normal = normalize(normal + 0.010 * (a * w + b * u));
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glass ? 'if (vId == 21) totalEmissiveRadiance += texture2D(uMarks, vUvP / vec2(256.0, 128.0)).rgb * 2.2;' : /* glsl */`
        if (vId == 18) totalEmissiveRadiance += vec3(1.0, 0.95, 0.86) * (trOn(2.0) ? 14.0 : 0.0);
        if (vId == 19) totalEmissiveRadiance += vec3(1.0, 0.03, 0.02) * (trOn(4.0) ? 5.0 : 0.0);
        if (vId == 33) totalEmissiveRadiance += vec3(0.10, 1.0, 0.25) * (trOn(vAt.z < 0.0 ? 16.0 : 32.0) ? mix(2.6, 1.6, uNight) : 0.0);        // (a door's button, once it may be pressed)
        if (vId == 34) totalEmissiveRadiance += vec3(1.0, 0.16, 0.02) * (trOn(vAt.z < 0.0 ? 64.0 : 128.0) ? 7.0 : 0.0);
        if (trOn(8.0)) { // (the driver keeps the cab dark; far off, the panes are paint and glow themselves)
          float cab = step(17.95, vAt.x);
          if (vId == 27) totalEmissiveRadiance += vec3(1.0, 0.95, 0.88) * mix(2.2, 3.5, uNight); else if ((vId >= 23 && vId <= 28 && vAt.y > (vAt.x < 3.05 ? 0.995 : 0.605))) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.94, 0.86) * mix(0.16, mix(0.85, 0.03, cab), uNight);
          else if (vId == 30) totalEmissiveRadiance += vec3(0.42, 0.37, 0.31) * uNight * (1.0 - cab); }`}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${glass ? `if (vId == 30) { material.specularColor = vec3(0.46, 0.29, 0.215); material.specularColorBlended = material.specularColor; } else if (vId == 31) { material.specularColor = vec3(0.09); material.specularColorBlended = material.specularColor; }
        // (light sent back by glass is all its own; print and lines are only as much there as they cover)
        if (vId >= 30) { material.diffuseColor *= diffuseColor.a; material.diffuseContribution *= diffuseColor.a; }` : ''}`)
      .replace('#include <aomap_fragment>', glass ? '' : `reflectedLight.indirectDiffuse *= trOpen; reflectedLight.indirectSpecular *= trOpen * trOpen;
        // (the skin's inside takes no sun: the shell that casts is coarser than it, and would mark it)
        if (!gl_FrontFacing && vId < 12) { reflectedLight.directDiffuse *= 0.0; reflectedLight.directSpecular *= 0.0; reflectedLight.indirectSpecular *= 0.0; }`)
      .replace('#include <premultiplied_alpha_fragment>', glass ? 'if (vId < 30) gl_FragColor.rgb *= gl_FragColor.a; else gl_FragColor.a = max(gl_FragColor.a, clamp(max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)) * 0.5, 0.0, 1.0));' : '');
  };
  m.defines = { ...m.defines, HERO_PROBE: '' };        // (as the reflection probe will ask, so that its first capture compiles nothing)
  m.customProgramCacheKey = () => (glass ? 'pesa-glass' : 'pesa');
  return m;
}

function geometry(p: PesaPart): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.places, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.normals, 4, true)); g.setAttribute('aP', new THREE.BufferAttribute(p.paint, 4));
  g.setIndex(new THREE.BufferAttribute(p.index, 1));
  memory.add('trains', p.places.byteLength + p.normals.byteLength + p.paint.byteLength + p.index.byteLength);
  return g;
}

/** the models as they ship (tools/train/bake.mjs); none: made afresh by the worker, whole (`?pack=0` in the playground) */
export const pesaPack = { name: 'models/train/pesa' as string | null, url(of: string): string | undefined { return this.name ? new URL(`${import.meta.env.BASE_URL}${this.name}${of}.bin`, location.href).href : undefined; } };
/** one model at one level: its solid and (near) its glass, `cap` of them */
class Kind {
  readonly meshes: THREE.InstancedMesh[] = [];
  private readonly state: THREE.InstancedBufferAttribute;
  private readonly sphere = new THREE.Sphere();
  count = 0;
  constructor(scene: THREE.Scene, parts: [PesaPart, THREE.Material, string][], private readonly cap: number, private readonly reach: number, probed: boolean) {
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.state.setUsage(THREE.DynamicDrawUsage);
    for (const [p, mat, name] of parts) {
      if (!p.index.length) continue;
      const g = geometry(p); g.setAttribute('iState', this.state);
      const m = new THREE.InstancedMesh(g, mat, cap);
      if (probed) m.layers.set(NO_PROBE_LAYER);       // (it moves: the probe would keep it where it stood. Low and Medium have no probe, and their camera does not draw that layer)
      m.name = name; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.visible = false; m.boundingSphere = new THREE.Sphere();
      if (mat.transparent) m.renderOrder = 2;
      scene.add(m); this.meshes.push(m);
    }
    memory.add('trains', cap * 80);
  }
  begin(): void { this.count = 0; this.sphere.makeEmpty(); }
  put(m: THREE.Matrix4, a: number, b: number, c: number, d: number): void {
    if (this.count >= this.cap) return;
    for (const x of this.meshes) x.setMatrixAt(this.count, m);
    this.state.setXYZW(this.count++, a, b, c, d);
    this.sphere.expandByPoint(_p.setFromMatrixPosition(m));
  }
  end(): void {
    if (this.count) this.state.needsUpdate = true;
    for (const x of this.meshes) {
      x.count = this.count; x.visible = this.count > 0;
      if (!this.count) continue;
      x.instanceMatrix.needsUpdate = true; x.boundingSphere!.copy(this.sphere); x.boundingSphere!.radius += this.reach;
    }
  }
}
const _e = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _g = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _car = new Float32Array(32);
/** the rails' top `s` metres along train `t`'s line, in three's axes */
export type RailAt = (t: number, s: number, out: THREE.Vector3) => THREE.Vector3;

/** a train as it stands: how far along its line its joint is, how fast it goes which way (its lamps), doors, saloon lights */
export interface PesaState { /** off the rails: its two cars’ matrices as the wreck has them (accra-phys wreck.rs), in place of `s` */ off?: Float32Array | null; s: number; way: 1 | -1; /** how far each door is open and its lamp (`DOOR`), the green car's then the red's, each by its own left */ doors: Float32Array; lamps: boolean; /** its head lamps at full */ high?: boolean; saloon: boolean; /** how far through a stroke its wipers are (0 to 1; the cab in use) */ wipe?: number; /** the cab it is driven from (0 green, 1 red); none: both desks are dark */ cab?: 0 | 1; /** its bogies drawn in to a line of this gauge (m; none: the 1.435 they are made for) */ gauge?: number }

export class PesaLink {
  /** the cars [green, red][level], the bogies [end, joint][level], the shells that cast the shadows */
  private car: Kind[][] = []; private bogie: Kind[][] = []; private shell: Kind[] = []; private all: Kind[] = [];
  ready = false;
  /** the desks in its cabs, when they are wanted (set before `load`) */
  desk: PesaDesk | null = null;
  /** the saloon, the same way */
  saloon: PesaSaloon | null = null;
  /** what its lamps light at night (nothing when null) */
  lamps: PesaLamps | null = null;
  ms = 0;
  triangles: Record<string, number[]> = {};
  /** `at`: the rails' top at so many metres along the line, in three's axes. `near`: each level's end (m) */
  constructor(private readonly scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly near: [number, number, number, number], private readonly cap = 2, private readonly aniso = 8) {}

  /** `reflect`: the reflection probe's, which gives the paint and the glass the place round the train (Quality.probeRes; none: the sky alone) */
  async load(reflect?: (m: THREE.MeshStandardMaterial) => void, line = 'TEMA HARBOUR'): Promise<void> {
    const w = new Worker(new URL('../workers/pesa.worker.ts', import.meta.url), { type: 'module', name: 'pesa' });
    const d = await new Promise<PesaModels>((ok, no) => { w.onmessage = (e: MessageEvent<PesaModels | { error: string }>) => ('error' in e.data ? no(new Error(e.data.error)) : ok(e.data)); w.onerror = (e) => no(new Error(e.message)); w.postMessage({ levels: LEVELS, pack: pesaPack.url('') }); });
    w.terminate();
    this.ms = d.ms;
    const marks = marksTexture(line, this.aniso), solid = material(this.shared, marks, false), glass = material(this.shared, marks, true);
    reflect?.(solid); reflect?.(glass);
    memory.add('trains', 2048 * 1024 * 5.34);
    const tris = (p: PesaPart): number => p.index.length / 3;
    ['green', 'red'].forEach((n, k) => {
      this.triangles[n] = d.car[k].map(([a, b]) => tris(a) + tris(b)); this.triangles[k ? 'joint bogie' : 'end bogie'] = d.bogie[k].map(tris);
      this.car.push(d.car[k].map(([a, b], l) => new Kind(this.scene, [[a, solid, `train_${n}${l}`], [b, glass, `trainglass_${n}${l}`]], this.cap, 24, !!reflect)));
      this.bogie.push(d.bogie[k].map((a, l) => new Kind(this.scene, [[a, solid, `trainbogie_${k}${l}`]], this.cap * (2 - k), 3, !!reflect)));
      // (the third level's shell alone casts, drawn into nothing in the picture itself; without the lighting nothing casts)
      if (!reflect) return;
      const cast = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
      this.shell.push(new Kind(this.scene, [[d.shell[k], cast, `landmark_trainshell${k}`]], this.cap, 24, true));
    });
    this.desk?.build(d.desk, this.cap * 2, reflect ? NO_PROBE_LAYER : null, reflect);
    await this.saloon?.load(this.cap, marks, reflect ? NO_PROBE_LAYER : null, reflect);
    this.all = [...this.car.flat(), ...this.bogie.flat(), ...this.shell];
    this.ready = true;
  }

  /** where each train stands, at which level its cars and bogies are, what their shader is told: Rust (stand.rs) */
  private stand: K.TrainStand | null = null;
  private place(at: RailAt, t: number, s: number, o: Float64Array, k: number): void { at(t, s, _p); o[k] = _p.x; o[k + 1] = _p.y; o[k + 2] = _p.z; }
  update(trains: readonly PesaState[], at: RailAt, eye: THREE.Camera): void {
    if (!this.ready) return;
    const S = (this.stand ??= new K.TrainStand(...this.near)), camera = _e.setFromMatrixPosition(eye.matrixWorld);
    for (const k of this.all) k.begin();
    this.desk?.begin(); this.saloon?.begin(eye);
    const lamps = this.shared.uNight.value > 0.5 ? this.lamps : null; lamps?.begin(camera);
    for (let t = 0; t < trains.length; t++) {
      const q = trains[t], i = new Float64Array(floats(0, 0).buffer as ArrayBuffer, S.input(), 74);
      if (q.off) i.set(q.off, 42); else for (let k = 0; k < 6; k++) this.place(at, t, q.s + ((k % 3) - 1) * BOGIE + (k > 2 ? 1.2 : 0), i, 3 * k);
      i[18] = camera.x; i[19] = camera.y; i[20] = camera.z; i[21] = q.s; i[22] = q.way; i[23] = q.cab ?? -1; i[24] = q.wipe ?? 0; i[25] = (q.lamps ? 1 : 0) + (q.high ? 2 : 0) + (q.saloon ? 4 : 0) + (this.saloon ? 8 : 0) + (q.off ? 16 : 0); i.set(q.doors, 26);
      S.step();
      // (what is read is copied into the buffers at once: the desk's and the saloon's own Rust may grow the memory between)
      for (let k = 0; k < 2; k++) {
        const o = _car; o.set(floats(S.cars() + k * 128, 32)); const l = o[16];
        if (l < 0) continue;
        _m.fromArray(o); lamps?.car(_m, k === 1, o[28], q.saloon, o[18], o[19]);
        this.car[k][l].put(_m, o[18], o[19], o[20], o[21]);
        if (l < 2) { this.desk?.put(_m, o[24], q.cab === k, o[25], o[26], o[27]); this.saloon?.put(_m, k as 0 | 1, o[17], o[18], o[19], o[23], o[22]); }
        if (l < 3) this.shell[k]?.put(_m, 0, 0, 0, 0);
      }
      for (let k = 0; k < 3; k++) { const o = floats(S.bogies() + k * 80, 20); if (o[16] >= 0) this.bogie[k === 1 ? 0 : 1][o[16]].put(q.gauge ? _m.fromArray(o).multiply(_g.makeScale(1, 1, q.gauge / 1.435)) : _m.fromArray(o), 0, 0, o[17], 0); }
    }
    for (const k of this.all) k.end();
    this.desk?.end(); this.saloon?.end(); lamps?.end();
  }
  /** where a train's car stands (its joint, its nose ahead): the driver's seat goes with it */
  carAt(q: PesaState, red: 0 | 1, at: RailAt, t: number, out: THREE.Matrix4): THREE.Matrix4 { if (q.off) return out.fromArray(q.off, red * 16); const S = (this.stand ??= new K.TrainStand(...this.near)); at(t, q.s, _a); at(t, q.s + (red ? -BOGIE : BOGIE), _b); return out.fromArray(floats(S.one(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z), 16)); }
  /** the door at a place in the view (-1 to 1 each way): its car, its number (doors.rs) */
  doorAt(q: PesaState, drive: K.Driving, at: RailAt, t: number, cam: THREE.PerspectiveCamera, x: number, y: number): [0 | 1, number] | null {
    if (!this.ready) return null;
    for (const c of [0, 1] as const) { this.carAt(q, c, at, t, _m); floats(this.stand!.both() + c * 64, 16).set(_m.elements); }
    const k = this.stand!.door(drive, Float32Array.from(cam.matrixWorld.elements), x, y, Math.tan(cam.fov * Math.PI / 360) / cam.zoom, cam.aspect, 7); return k < 0 ? null : [(k >> 3) as 0 | 1, k & 7];
  }
  stats(): { ms: number; triangles: Record<string, number[]>; drawn: number[] } { return { ms: this.ms, triangles: this.triangles, drawn: this.all.map((k) => k.count) }; }
}
