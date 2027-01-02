// The driver at the wheel (Kobina, 20 Oct 2026: "if we can add a togglable realistic, and very high quality in
// appearance yet very cheap driver in car").
//
// Who: Kobina's two Sketchfab people as the street has them (tools/npc/people/lowpoly.py; lp_m_tee and lp_f_casual),
// with the faces, head shapes, hair colours and skin tones of the people's libraries (src/npc/faces.ts, headMorph.ts,
// faceHair.ts, src/hair/scalp.ts): the same programs the street's people are drawn with (materials.ts
// peopleMaterial), given a person's record made in the vertex shader from the vehicle's own (its colour is near unique to
// it, so it keeps the same driver), and a seated pose for its skeleton in place of a clip (tools/npc/cabin.py: reclined,
// hands at ten and two on the wheel the cabin has there). A private car's driver is a woman one time in three; a taxi's,
// a trotro's, a lorry's and a bus's a man. A parked car has nobody in it. The head turns a little now and then (a glance
// to a mirror), from the clock.
//
// Drawing: which vehicles have a driver drawn is the simulation's (wasm/accra-sim out.rs): the moving near vehicles
// (not a parked car, not the okada, whose rider is its own) within the range and in the view's cone, their records
// copied into a man's group and a woman's at each of two levels (the people's near level within their near range, 13 or
// 20 m, the middle level beyond, as the street's people are drawn), at most 48. Each is the person's level over its own
// vertices (the legs below the knee, which the door and the dash hide, and the phone left out of its triangles) in two
// draws (the body; the hair, brows and lashes, cut where they are not hair, as the street's people have it): up to
// eight draws over runs of the snapshot, none for an empty one, nothing per vehicle on the main thread. The sun reaches
// the driver only through the glass (vehicleLook.ts cabinLight).
//
// Each car's driver can be posed again (Kobina, 21 Oct 2026: "re-pose the driver and their arms"; the editor's vehicles'
// viewer): its seat, how far it reclines, where the wheel is and where the hands hold it, made by the packer's own pose
// (src/npc/driverPose.ts) into the poses' texture (a row a car and sex: its bones' matrices and its head's joint), which
// the drivers' program reads for that car (its seat's fourth number 2). A car left as it is has the packer's pose from
// the uniforms, as before: no texture read.
//
// Cost (perf-gate): vertices, a person's near level (about 5,500 of 6,000) for each driver within 13 or 20 m and the
// middle level's (about 2,000) for each beyond (a few to a dozen at a junction); pixels of a few heads and shoulders
// behind glass. Up to eight draws, no texture of its own (the people's), uniforms set once (the poses, 2 x 54 vec4); the
// cars whose drivers are posed again read their poses from a texture (55 x 64 texels, 56 kB; three fetches a bone a
// vertex, theirs only). Memory: index buffers, about 0.1 MB; a snapshot row more for the records. Off
// (Quality.lifeDriver 0): nothing made, no records. The V key hides the draws.
import * as THREE from 'three';
import { N_MODEL } from './layout';
import { CABIN_GLSL, lifeWarm, vehicleRole } from './vehicleLook';
import { DRIVER_CONTROLS, driverFingers, driverPose, type PoseParams } from './driverPose';
import { FINGER_W } from './fingers';
import { N_FINGER, fingerSkins } from './pose';

/** the seated pose (tools/npc/cabin.py, in vehicles.json `driver`): per skeleton (`rig`, the Sketchfab man's `m` and
 *  woman's `f`), the eighteen bones' skinning matrices (a 3 x 4 by rows, twelve numbers a bone) with the hips' joint at
 *  the origin; and where the head's joint is in that pose (the idle turn of the head is about it) */
export interface DriverJson {
  poses: Record<string, number[]>;
  heads: Record<string, number[]>;
  /** each skeleton's rest joints and the pose's numbers, for posing a car's driver again (driverPose.ts) */
  rest?: Record<string, number[]>;
  params?: PoseParams;
}

/** the people variants who drive (a man's, a woman's): Kobina's Sketchfab people */
export const DRIVERS = { m: 'lp_m_tee', f: 'lp_f_casual' } as const;

/** A car's driver's look as driverRecord (the GLSL below) makes it from the vehicle's record, for the one who gets out
 *  of a car the player takes (wasm/accra-phys board.rs jacks; src/game/draw.ts): the person's record's look, height,
 *  cloth colours (four) and skin, face, footwear, build, from the car's paint (the record's colour), its model and their
 *  sex. In single floats as the shader has them, so the same hashes pick the same; keep the two in step. */
export function driverLook(paint: number, kind: number, woman: boolean, out = new Float32Array(10)): Float32Array {
  const f = Math.fround, fr = (x: number) => f(x - Math.floor(x));
  const h1 = fr(f(f(paint * f(0.0001373)) + f(kind * f(0.3183)))), h2 = fr(f(f(paint * f(0.00007919)) + f(kind * f(0.7071))));
  const h3 = fr(f(f(paint * f(0.00011177)) + f(kind * f(0.5772))));
  const h4 = fr(f(f(h1 * f(13.37)) + f(h2 * f(7.31)))), h5 = fr(f(f(h2 * f(17.17)) + f(h3 * f(3.71)))), h6 = fr(f(f(h3 * f(11.13)) + f(h1 * f(5.53))));
  const face = Math.floor(h2 * 7.999) + (woman ? 8 : 0), style = Math.floor(h3 * 7.999) + (woman ? 8 : 0);
  const mask = 32 + (!woman && h4 < 0.1 ? 4 : 0) + (woman && h4 < 0.55 ? 8 : 0) + (h5 > 0.86 ? 1 : 0);
  const hc = h6 < 0.7 ? 0 : h6 < 0.95 ? 1 : 2;
  let pat = 0, garm = 0;
  const r = fr(f(f(h5 * f(7.13)) + h1));
  if (woman) pat = h4 < 0.72 ? 0 : h4 < 0.84 ? 2 : h4 < 0.93 ? 1 : 8 + Math.floor(h6 * 2.99);
  else if (r < 0.52) pat = h4 < 0.62 ? 0 : h4 < 0.84 ? 1 : h4 < 0.94 ? 2 : 4;
  else if (r < 0.72) { garm = 4; pat = h4 < 0.8 ? 0 : 2; }
  else if (r < 0.88) { garm = 6; pat = h4 < 0.55 ? 0 : h4 < 0.8 ? 3 : 14; }
  else if (r < 0.94) { garm = 22; pat = h4 < 0.8 ? 14 : 0; }
  else if (r < 0.97) { garm = 2; pat = 13; }
  else pat = 8 + Math.floor(h6 * 2.99);
  const look = face + style * 32 + mask * 512 + (pat % 8) * 131072 + (pat > 0.5 ? 1 : 0) * 1048576 + hc * 4194304;
  const pack = (c: readonly number[]) => c.reduce((a, x) => a * 256 + Math.floor(Math.sqrt(Math.min(1, Math.max(0, x))) * 255 + 0.5), 0);
  const dye = 0.82 + 0.3 * h6;
  out[0] = look;
  out[1] = woman ? 0.95 + 0.06 * h5 : 0.99 + 0.08 * h5;
  out[2] = pack(driverShirt(h4, woman).map((x) => x * dye));
  out[3] = pack([0.03, 0.035, 0.05]); out[4] = pack([0.05, 0.05, 0.05]); out[5] = pack([0.05, 0.05, 0.05]);
  out[6] = pack(driverSkin(h5, h6));
  out[7] = 1 + 4 * Math.floor(h6 * 7.999) + 32 * Math.floor(h1 * 7.999) + (woman ? 512 : 0) + garm * 1024 + Math.floor(pat / 8) * 262144;
  out[8] = pack([0.03, 0.03, 0.03]); out[9] = 0;
  return out;
}

/** lDrvSkin and lDrvShirt below, for driverLook */
function driverSkin(u: number, w: number): number[] {
  const x = u < 0.14 ? u / 0.14 * 0.6 : u < 0.46 ? 0.6 + (u - 0.14) / 0.32 * 0.9 : u < 0.80 ? 1.5 + (u - 0.46) / 0.34
    : u < 0.95 ? 2.5 + (u - 0.80) / 0.15 * 0.9 : 3.4 + (u - 0.95) / 0.05 * 0.6;
  const S = [[0.100, 0.034, 0.016], [0.150, 0.051, 0.024], [0.200, 0.068, 0.031], [0.245, 0.082, 0.038], [0.300, 0.104, 0.050]];
  const i = Math.min(3, Math.floor(x)), t = Math.min(1, x - i), warm = 0.07 * (w - 0.5);
  return S[i].map((a, k) => (a + (S[i + 1][k] - a) * t) * (k === 0 ? 1 + warm : k === 2 ? 1 - warm : 1));
}
function driverShirt(u: number, woman: boolean): number[] {
  if (woman) {
    return u < 0.2 ? [0.7, 0.68, 0.64] : u < 0.35 ? [0.02, 0.02, 0.025] : u < 0.5 ? [0.45, 0.05, 0.12] : u < 0.62 ? [0.06, 0.12, 0.35]
      : u < 0.74 ? [0.62, 0.32, 0.4] : u < 0.86 ? [0.05, 0.25, 0.2] : [0.75, 0.48, 0.08];
  }
  return u < 0.26 ? [0.72, 0.72, 0.7] : u < 0.42 ? [0.33, 0.45, 0.62] : u < 0.54 ? [0.03, 0.04, 0.09] : u < 0.64 ? [0.02, 0.02, 0.02]
    : u < 0.72 ? [0.22, 0.22, 0.23] : u < 0.8 ? [0.32, 0.04, 0.05] : u < 0.88 ? [0.06, 0.18, 0.08] : u < 0.94 ? [0.6, 0.45, 0.25] : [0.7, 0.42, 0.05];
}

/** the rig's bones (tools/npc/people/rig.py) a vertex is dropped for when it is wholly theirs: the shins, the feet, the
 *  phone's bone */
const DROP_BONES = new Set([12, 13, 15, 16, 17]);

/** A driver's geometry: the person's near level over its own vertices (no copy of them), its body's triangles and its
 *  hair's cut-out ones (the variant's `cuts` geometry), without the legs below the knee (`legs`: with them) and the phone */
export function driverGeometry(person: THREE.BufferGeometry, cutOf: THREE.BufferGeometry | null, legs = false): { body: THREE.InstancedBufferGeometry; cut: THREE.InstancedBufferGeometry | null; bytes: number } {
  const si = person.attributes.aSI.array as Uint8Array, sw = person.attributes.aSW.array as Uint8Array;
  // (the editor keeps the shins and feet, to pose them: the phone's bone only)
  const dropped = legs ? (i: number) => si[i * 4] === 17 && sw[i * 4] > 160 : (i: number) => DROP_BONES.has(si[i * 4]) && sw[i * 4] > 160;
  let bytes = 0;
  const make = (src: THREE.BufferGeometry | null): THREE.InstancedBufferGeometry | null => {
    if (!src?.index) return null;
    const idx = src.index.array, out: number[] = [];
    for (let t = 0; t < idx.length; t += 3) if (!(dropped(idx[t]) && dropped(idx[t + 1]) && dropped(idx[t + 2]))) out.push(idx[t], idx[t + 1], idx[t + 2]);
    if (!out.length) return null;
    const g = new THREE.InstancedBufferGeometry();
    for (const k in person.attributes) if (k !== 'aStart') g.setAttribute(k, person.attributes[k]);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(out), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
    g.instanceCount = 0;
    bytes += out.length * 2;
    return g;
  };
  return { body: make(person)!, cut: make(cutOf), bytes };
}

/** what the drivers' programs share: the poses (a row a model and sex, the man's then the woman's: 54 texels of the
 *  bones' matrices by rows, then the head's joint), the seats per model (hip point, and 1 where the model has a driver),
 *  and the packer's seats and pose as they came */
export interface DriverData { pose: THREE.DataTexture; flat: Float32Array; head: Float32Array; seat: Float32Array; seat0: Float32Array; json: DriverJson;
  /** per model slot its steering wheel (vehicles.json grips.wheel: middle, the way it faces, radius; null: none) */
  wheels: readonly (readonly number[] | null)[];
  /** the turns of the wheel posed a car and sex (STEPS; 1: Quality.lifeDriverSteer off, the hands still) */
  steps: number;
  /** each car's and sex's hand shape (a row a model and sex: the finger bones' matrices with the hand still,
   *  src/npc/fingers.ts), and the people's rest finger joints it is made on (null: a pack without fingers, the hand
   *  still) */
  fingers: THREE.DataTexture | null; fingerRest: { m: number[] | null; f: number[] | null };
  /** the model slot the poses' first rows are (0: every slot has its rows) */
  first?: number }
const POSE_W = 55;
/** The hands go round with the steering wheel (Kobina, 31 Oct 2026: "I want the driver hands to be steering (moving
 *  around the steering wheel)"): each car's driver posed at STEPS turns of the wheel, from STEER_MAX to the left to as
 *  far to the right (wasm/accra-phys board.rs: the wheel turns STEER_TURN times the road wheels' angle), the arms of the
 *  two nearest to its steering blended in the shader; the hands at RIM_HOLD of the wheel's radius (board.rs). */
const STEPS = 7, STEER_TURN = 2.6, STEER_MAX = 1.75, RIM_HOLD = 0.97;

export function driverData(j: DriverJson, seat: Float32Array, wheels: readonly (readonly number[] | null)[] = [], steer = true,
  fingerRest: { m: number[] | null; f: number[] | null } = { m: null, f: null }): DriverData | null {
  const m = j.poses.m, f = j.poses.f;
  if (!m || !f || m.length !== 216 || f.length !== 216) return null;
  const steps = steer ? STEPS : 1;
  const pose = new THREE.DataTexture(new Float32Array(POSE_W * N_MODEL * 2 * steps * 4), POSE_W, N_MODEL * 2 * steps, THREE.RGBAFormat, THREE.FloatType);
  pose.minFilter = pose.magFilter = THREE.NearestFilter;
  pose.generateMipmaps = false;
  const flat = new Float32Array(432);
  flat.set(m, 0);
  flat.set(f, 216);
  const head = new Float32Array(8);
  head.set([...(j.heads.m ?? [0, 0.55, -0.15]), 0, ...(j.heads.f ?? [0, 0.45, -0.15]), 0]);
  // (none without the people's finger joints, Quality.lifeFingers off: a finger is drawn with its hand)
  const fingers = fingerRest.m || fingerRest.f ? new THREE.DataTexture(new Float32Array(FINGER_W * N_MODEL * 2 * 4), FINGER_W, N_MODEL * 2, THREE.RGBAFormat, THREE.FloatType) : null;
  if (fingers) { fingers.minFilter = fingers.magFilter = THREE.NearestFilter; fingers.generateMipmaps = false; }
  const d: DriverData = { pose, flat, head, seat, seat0: seat.slice(), json: j, wheels, steps, fingers, fingerRest };
  // (every car's driver's fingers round the rim, as DRIVER_CONTROLS' defaults have them, until a car's are posed)
  for (let k = 0; k < N_MODEL; k++) setDriverFingers(d, k, null);
  // (every car's driver at its own wheel, its hands at each turn of it)
  if (steer) for (let k = 0; k < N_MODEL; k++) if (d.seat0[k * 4 + 3] > 0.5) poseDriver(d, k, null);
  return d;
}

/** a car's driver's fingers (model slot `m`) from its edit `a` (null: as by default) */
function setDriverFingers(d: DriverData, m: number, a: readonly number[] | null): void {
  if (!d.fingers) return;
  const img = d.fingers.image.data as Float32Array, t = driverFingers(a && a.length >= 7 ? bodyOf(a) : undefined);
  (['m', 'f'] as const).forEach((sex, k) => {
    const rest = d.fingerRest[sex], o = (m * 2 + k) * FINGER_W * 4;
    if (!rest) { for (let b = 0; b < N_FINGER; b++) for (let r = 0; r < 3; r++) img.set(r === 0 ? [1, 0, 0, 0] : r === 1 ? [0, 1, 0, 0] : [0, 0, 1, 0], o + (b * 3 + r) * 4); return; }
    img.set(fingerSkins(rest, t), o);
  });
  d.fingers.needsUpdate = true;
}

/** a car's driver (model slot `m`) posed again: [seat x, y, z (the vehicle's frame, m), recline (degrees), the wheel
 *  forward, up (m from where it is), the grip (degrees from the rim's top)]; null: as packed. The wheel is the model's own
 *  where the packer found it or the editor placed it (vehicles.json grips), the packer's pose's where not; the hands
 *  hold it at each of its turns. */
export function poseDriver(d: DriverData, m: number, a: readonly number[] | null): void {
  const j = d.json, img = d.pose.image.data as Float32Array, p0 = j.params;
  if (d.seat0[m * 4 + 3] > 0.5) setDriverFingers(d, m, a);
  if (!p0 || !j.rest?.m || !j.rest?.f || d.seat0[m * 4 + 3] < 0.5) return;
  const own = !!a && a.length >= 7;
  // (the hands still: a car's driver from the uniforms unless the editor posed it again)
  if (d.steps === 1 && !own) { d.seat.set(d.seat0.subarray(m * 4, m * 4 + 4), m * 4); return; }
  const seat = own ? [a![0], a![1], a![2]] : Array.from(d.seat0.subarray(m * 4, m * 4 + 3));
  // (the wheel in the person's frame from the hips: X their left, Y up, Z forward; its tilt from upright, its size)
  const w = d.wheels[m];
  const base: Pick<PoseParams, 'wheel' | 'wheelR' | 'tilt'> = w && w.length >= 7
    ? { wheel: [-(w[2] - seat[2]), w[1] - seat[1], w[0] - seat[0]], wheelR: w[6] * RIM_HOLD, tilt: (Math.atan2(w[4], -w[3]) * 180) / Math.PI }
    : { wheel: [...p0.wheel], wheelR: p0.wheelR, tilt: p0.tilt };
  const wheel: [number, number, number] = own ? [base.wheel[0], base.wheel[1] + a![5], base.wheel[2] + a![4]] : base.wheel;
  (['m', 'f'] as const).forEach((sex, k) => {
    for (let s = 0; s < d.steps; s++) {
      const turn = d.steps > 1 ? -STEER_MAX + (2 * STEER_MAX * s) / (d.steps - 1) : 0;
      const r = driverPose(j.rest![sex], { ...p0, ...base, wheel, recline: own ? a![3] : p0.recline, grip: own ? a![6] : p0.grip, turn, body: own ? bodyOf(a!) : undefined });
      const row = ((m * 2 + k) * d.steps + s) * POSE_W * 4;
      img.set(r.m.subarray(0, 216), row);
      img.set([...r.head, 0], row + 54 * 4);
    }
  });
  d.pose.needsUpdate = true;
  // (the seat's fourth number: 2, the pose from the texture)
  d.seat.set([seat[0], seat[1], seat[2], 2 + (d.seat0[m * 4 + 3] % 1)], m * 4);
}

/** the driver's controls from a car's driver edit: numbers 7 on, in DRIVER_CONTROLS' order (an edit made before one was
 *  added is shorter: those are as packed) */
export function bodyOf(a: readonly number[]): Record<string, number> {
  const o: Record<string, number> = {};
  DRIVER_CONTROLS.forEach((c, i) => { o[c.key] = typeof a[7 + i] === 'number' ? a[7 + i] : c.def; });
  return o;
}

/** GLSL before the people's vertex main(): the record of a driver made from the vehicle's, the seated skinning, the head's
 *  idle turn */
/** a quad's riders (src/npc/rider.ts): nothing over them, and Adam's own heads: by sex their skeleton (its face and scalp:
 *  the record's clip row is the frame plus `frames` times it) and the hairstyle they wear */
export interface RiderLook { frames: number; skel: readonly number[]; style: readonly number[] }
export function driverGlsl(steps: number, fingers: boolean, first = 0, open: RiderLook | null = null): string {
  return /* glsl */ `
  uniform float uDrvSex;
  uniform vec4 uDrvPose[108];
  uniform vec4 uDrvHead[2];
  uniform highp sampler2D uDrvPoses;
  ${fingers ? 'uniform highp sampler2D uDrvFingers;' : ''}
  int lDrvRow = 0, lDrvFRow = 0;
  bool lDrvOwn = false;
  // (the hands round the wheel: the two poses nearest its turn, and how far between them)
  int lDrvStep = 0;
  float lDrvStepF = 0.0;
  uniform vec4 uSeat[${N_MODEL}];
  uniform float uRole[${N_MODEL}];                // the role each model plays (layout.ts MODELS)
  uniform float uLifeWarm;
  ${CABIN_GLSL}
  varying float vDrvSun;
  float lDrvSk = 0.0, lDrvYaw = 0.0, lDrvPitch = 0.0;
  float lDrvPack(vec3 c) { vec3 q = floor(sqrt(clamp(c, 0.0, 1.0)) * 255.0 + 0.5); return q.r * 65536.0 + q.g * 256.0 + q.b; }
  // a skin from deep to light, most people in the middle (wasm/accra-sim ped.rs dress: SKIN and its scale)
  vec3 lDrvSkin(float u, float w) {
    float x = u < 0.14 ? u / 0.14 * 0.6 : u < 0.46 ? 0.6 + (u - 0.14) / 0.32 * 0.9 : u < 0.80 ? 1.5 + (u - 0.46) / 0.34
      : u < 0.95 ? 2.5 + (u - 0.80) / 0.15 * 0.9 : 3.4 + (u - 0.95) / 0.05 * 0.6;
    const vec3 S0 = vec3(0.100, 0.034, 0.016), S1 = vec3(0.150, 0.051, 0.024), S2 = vec3(0.200, 0.068, 0.031), S3 = vec3(0.245, 0.082, 0.038), S4 = vec3(0.300, 0.104, 0.050);
    vec3 c = x < 1.0 ? mix(S0, S1, x) : x < 2.0 ? mix(S1, S2, x - 1.0) : x < 3.0 ? mix(S2, S3, x - 2.0) : mix(S3, S4, min(x - 3.0, 1.0));
    float warm = 0.07 * (w - 0.5);
    return c * vec3(1.0 + warm, 1.0, 1.0 - warm);
  }
  // what a driver in Accra wears: white and pale shirts most, then dark ones and a few colours
  vec3 lDrvShirt(float u, bool woman) {
    if (woman) {
      return u < 0.2 ? vec3(0.7, 0.68, 0.64) : u < 0.35 ? vec3(0.02, 0.02, 0.025) : u < 0.5 ? vec3(0.45, 0.05, 0.12) : u < 0.62 ? vec3(0.06, 0.12, 0.35)
        : u < 0.74 ? vec3(0.62, 0.32, 0.4) : u < 0.86 ? vec3(0.05, 0.25, 0.2) : vec3(0.75, 0.48, 0.08);
    }
    return u < 0.26 ? vec3(0.72, 0.72, 0.7) : u < 0.42 ? vec3(0.33, 0.45, 0.62) : u < 0.54 ? vec3(0.03, 0.04, 0.09) : u < 0.64 ? vec3(0.02, 0.02, 0.02)
      : u < 0.72 ? vec3(0.22, 0.22, 0.23) : u < 0.8 ? vec3(0.32, 0.04, 0.05) : u < 0.88 ? vec3(0.06, 0.18, 0.08) : u < 0.94 ? vec3(0.6, 0.45, 0.25) : vec3(0.7, 0.42, 0.05);
  }
  // the driver of a vehicle's record (three texels: places, colour / flags + kind / climb + steering / wheels' turn), as a
  // person's (six: places, clip, look, cloth, skin): who by the vehicle's numbers, where by its seat
  void driverRecord(vec4 VA, vec4 VB, vec4 VM, out vec4 A, out vec4 B, out vec4 C, out vec4 D, out vec4 E, out vec4 F, out bool hide) {
    float kind = mod(floor(VM.y / 8.0), 64.0), fl = mod(VM.y, 8.0);
    int m = int(kind + 0.5);
    vec4 seat = uSeat[m];
    float role = uRole[m];
    bool taxi = mod(floor(fl * 0.5), 2.0) > 0.5, com = role > 3.5 && role < 6.5;
    float h1 = fract(VM.x * 0.0001373 + kind * 0.3183), h2 = fract(VM.x * 0.00007919 + kind * 0.7071), h3 = fract(VM.x * 0.00011177 + kind * 0.5772);
    float h4 = fract(h1 * 13.37 + h2 * 7.31), h5 = fract(h2 * 17.17 + h3 * 3.71), h6 = fract(h3 * 11.13 + h1 * 5.53);
    bool woman = uDrvSex > 0.5;
    lDrvSk = uDrvSex;
    lDrvOwn = seat.w > 1.5;
    // (the wheel turned clockwise as the driver sees it for the steering to the right: the record's is to the left)
    ${steps > 1 ? /* glsl */ `float turn = clamp(-(fract(VM.z) - 0.5) * 1.4 * ${STEER_TURN.toFixed(2)}, -${STEER_MAX.toFixed(2)}, ${STEER_MAX.toFixed(2)});
    float st = (turn + ${STEER_MAX.toFixed(2)}) / ${(2 * STEER_MAX / (steps - 1)).toFixed(4)};
    lDrvStep = int(min(floor(st), ${(steps - 2).toFixed(1)}));
    lDrvStepF = st - float(lDrvStep);` : ''}
    lDrvRow = ((m - ${first}) * 2 + (woman ? 1 : 0)) * ${steps};
    lDrvFRow = m * 2 + (woman ? 1 : 0);
    // the seat's hip point on the vehicle, as its body is turned and tilted
    vec3 sc = vec3(seat.x, seat.y + seat.x * (floor(VM.z) / 4000.0 - 0.5), seat.z);
    float ya = VA.w - 1.5707963, yb = VB.w - 1.5707963;
    // (the whole turns in a person's heading say how their ground lies, materials.ts lifeTilt: none of the vehicle's own${open ? `, and a quad's rider's lies as
    // the quad climbs` : ''})
    float lie = clamp(VA.w - 6.2831853 * floor(VA.w * 0.15915494 + 0.5), -3.1396, 3.1396) - VA.w;${open ? /* glsl */ `
    vec2 rise = clamp(floor((floor(VM.z) / 4000.0 - 0.5) * vec2(cos(ya), -sin(ya)) * 50.0 + 0.5), -15.0, 15.0) + 15.0;
    lie += 6.2831853 * (rise.x * 31.0 + rise.y - 480.0);` : ''}
    A = vec4(VA.xyz + turnY(sc, cos(ya), sin(ya)), VA.w + lie);
    B = vec4(VB.xyz + turnY(sc, cos(yb), sin(yb)), VB.w + lie);
    // (which vehicles have a driver drawn, and whose, is the simulation's: wasm/accra-sim out.rs; a model without a seat
    // has none)
    hide = seat.w < 0.5 || uLifeWarm > 0.5;
    C = vec4(0.0, 1.0, 0.0, 0.0);
    // face (one of the sex's eight), hairstyle, what is worn (closed shoes; a cap on some men, earrings on most women,
    // sunglasses on a few), a print on a few shirts, the hair's colour (black most, then a softer black, brown)
    float face = floor(h2 * 7.999) + (woman ? 8.0 : 0.0);
    float style = floor(h3 * 7.999) + (woman ? 8.0 : 0.0);
    ${open ? `C.x = woman ? ${(open.frames * open.skel[1]).toFixed(1)} : ${(open.frames * open.skel[0]).toFixed(1)}; style = woman ? ${open.style[1].toFixed(1)} : ${open.style[0].toFixed(1)};` : ''}
    // (no cap under a low roof, the seat's number a quarter over: its crown stood out through a GT86's)
    float mask = 32.0 + (!woman && h4 < 0.1 && fract(seat.w) < 0.1 ? 4.0 : 0.0) + (woman && h4 < 0.55 ? 8.0 : 0.0) + (h5 > 0.86 ? 1.0 : 0.0);
    float hc = h6 < 0.7 ? 0.0 : h6 < 0.95 ? 1.0 : 2.0;
    // what they wear, as the street's outfits have it (wasm/accra-sim ped.rs): a man in a tee most often, plain, a
    // graphic, stripes or a football shirt; a polo, an office shirt (a tie on some), a suit, a kaftan's top; an African
    // print now and then; a woman in a top, plain mostly. The garments a seated person shows: a collar, long sleeves, a
    // jacket. The patterns: src/npc/clothLook.ts PAT
    float pat = 0.0, garm = 0.0;
    float r = fract(h5 * 7.13 + h1);
    if (woman) pat = h4 < 0.72 ? 0.0 : h4 < 0.84 ? 2.0 : h4 < 0.93 ? 1.0 : 8.0 + floor(h6 * 2.99);
    else if (r < 0.52) pat = h4 < 0.62 ? 0.0 : h4 < 0.84 ? 1.0 : h4 < 0.94 ? 2.0 : 4.0;
    else if (r < 0.72) { garm = 4.0; pat = h4 < 0.8 ? 0.0 : 2.0; }
    else if (r < 0.88) { garm = 6.0; pat = h4 < 0.55 ? 0.0 : h4 < 0.8 ? 3.0 : 14.0; }
    else if (r < 0.94) { garm = 22.0; pat = h4 < 0.8 ? 14.0 : 0.0; }
    else if (r < 0.97) { garm = 2.0; pat = 13.0; }
    else pat = 8.0 + floor(h6 * 2.99);
    ${open ? '// (no cap over the hair)\n    if (mod(floor(mask / 4.0), 2.0) > 0.5) mask -= 4.0;\n    // (a rider at the beach: a tee or a vest, no collar, tie or jacket: src/npc/rider.ts)\n    garm = 0.0; if (pat > 12.5) pat = 0.0;' : ''}
    float look = face + style * 32.0 + mask * 512.0 + mod(pat, 8.0) * 131072.0 + (pat > 0.5 ? 1.0 : 0.0) * 1048576.0 + hc * 4194304.0;
    D = vec4(0.0, look, woman ? 0.95 + 0.06 * h5 : 0.99 + 0.08 * h5, -1000.0);
    float dye = 0.82 + 0.3 * h6;
    E = vec4(lDrvPack(lDrvShirt(h4, woman) * dye), ${open ? 'lDrvPack(h2 < 0.3 ? vec3(0.05, 0.09, 0.2) : h2 < 0.5 ? vec3(0.4, 0.31, 0.19) : h2 < 0.65 ? vec3(0.03) : h2 < 0.8 ? vec3(0.45, 0.06, 0.05) : vec3(0.06, 0.24, 0.3))' : 'lDrvPack(vec3(0.03, 0.035, 0.05))'}, lDrvPack(vec3(0.05)), lDrvPack(vec3(0.05)));
    F = vec4(lDrvPack(lDrvSkin(h5, h6)), 1.0 + 4.0 * floor(h6 * 7.999) + 32.0 * floor(h1 * 7.999)
      + (woman ? 512.0 : 0.0) + garm * 1024.0 + floor(pat / 8.0) * 262144.0, ${open ? 'lDrvPack(h3 < 0.45 ? vec3(0.6) : h3 < 0.7 ? vec3(0.04) : vec3(0.25, 0.27, 0.3))' : 'lDrvPack(vec3(0.03))'}, 0.0);
    // the head: a slow drift, and now and then a look to a mirror and back
    float t = uLifeTime + h1 * 97.0;
    float glance = smoothstep(0.82, 0.97, sin(t * 0.21 + h2 * 6.28)) * (h3 < 0.5 ? 1.0 : -1.0);
    lDrvYaw = 0.07 * sin(t * 0.37) + 0.5 * glance;
    lDrvPitch = 0.04 * sin(t * 0.53 + 1.3) - 0.03;
  }
  mat4 lDrvRows(int i) {
    vec4 r0, r1, r2;
    if (lDrvOwn) {
      // (an arm's bones, 5 to 10, between the two nearest turns of the wheel; the rest are the same in every one)
      int row = lDrvRow + lDrvStep;
      r0 = texelFetch(uDrvPoses, ivec2(i, row), 0); r1 = texelFetch(uDrvPoses, ivec2(i + 1, row), 0); r2 = texelFetch(uDrvPoses, ivec2(i + 2, row), 0);
      if (i >= 15 && i <= 30 && lDrvStepF > 0.001) {
        r0 = mix(r0, texelFetch(uDrvPoses, ivec2(i, row + 1), 0), lDrvStepF);
        r1 = mix(r1, texelFetch(uDrvPoses, ivec2(i + 1, row + 1), 0), lDrvStepF);
        r2 = mix(r2, texelFetch(uDrvPoses, ivec2(i + 2, row + 1), 0), lDrvStepF);
      }
    }
    else { int o = int(lDrvSk + 0.5) * 54 + i; r0 = uDrvPose[o]; r1 = uDrvPose[o + 1]; r2 = uDrvPose[o + 2]; }
    return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
  }
  mat4 lDrvBone0(float b) {
    mat4 m = lDrvRows(int(b + 0.5) * 3);
    if (b > 2.5 && b < 4.5) {
      // the neck takes a little of the head's turn, the head the rest, about the head's joint
      float k = b < 3.5 ? 0.35 : 1.0;
      float cy = cos(lDrvYaw * k), sy = sin(lDrvYaw * k), cp = cos(lDrvPitch * k), sp = sin(lDrvPitch * k);
      mat3 R = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp);
      vec3 p = lDrvOwn ? texelFetch(uDrvPoses, ivec2(54, lDrvRow + lDrvStep), 0).xyz : uDrvHead[int(lDrvSk + 0.5)].xyz;
      m = mat4(vec4(R[0], 0.0), vec4(R[1], 0.0), vec4(R[2], 0.0), vec4(p - R * p, 1.0)) * m;
    }
    return m;
  }
  // a finger bone (18 on): its hand's matrix over its place in this car's hand shape (src/npc/fingers.ts)
  mat4 lDrvBone(float b) {
    if (b < 17.5) return lDrvBone0(b);
    int f = int(b + 0.5) - 18;
    ${fingers ? `ivec2 c = ivec2(f * 3, lDrvFRow);
    vec4 r0 = texelFetch(uDrvFingers, c, 0), r1 = texelFetch(uDrvFingers, c + ivec2(1, 0), 0), r2 = texelFetch(uDrvFingers, c + ivec2(2, 0), 0);
    return lDrvBone0(f < 15 ? 7.0 : 10.0) * mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);`
    : 'return lDrvBone0(f < 15 ? 7.0 : 10.0);'}
  }
  mat4 lDrvSkinM() {
    mat4 m = lDrvBone(aSI.x) * aSW.x;
    if (aSW.y > 0.0) m += lDrvBone(aSI.y) * aSW.y;
    if (aSW.z > 0.0) m += lDrvBone(aSI.z) * aSW.z;
    if (aSW.w > 0.0) m += lDrvBone(aSI.w) * aSW.w;
    return m;
  }`;
}

const RECORD = /float lBase = aStart \+ float\(gl_InstanceID\) \* 6\.0;\s*vec4 lA = lifeAt\(lBase\), lB = lifeAt\(lBase \+ 1\.0\), lC = lifeAt\(lBase \+ 2\.0\), lD = lifeAt\(lBase \+ 3\.0\), lE = lifeAt\(lBase \+ 4\.0\), lF = lifeAt\(lBase \+ 5\.0\);/;
const SKIN = 'mat4 lSk = lHide ? mat4(0.0) : skin(lC, lD);';
const HIDE = 'bool lHide = (aRA.z > 0.5';
const WORLD = 'vLWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;';

/** The people's material `mat` (materials.ts peopleMaterial, the near level) made a driver's: its record from the
 *  vehicle's, its pose the seat's, its light what comes in through the glass. Changes the shader at named places only;
 *  if one of them is not where it was (the people's shader changed), the material says so and draws nothing rather than
 *  something wrong. `open`: no cabin round them (a quad's rider: src/npc/rider.ts), the light is the street's. */
export function driverMaterial(mat: THREE.Material, d: DriverData, sex: number, cabin: { box: Float32Array; cabin: Float32Array }, open: RiderLook | null = null): THREE.Material {
  const prev = mat.onBeforeCompile.bind(mat);
  const key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    Object.assign(sh.uniforms, { uDrvPose: { value: d.flat }, uDrvHead: { value: d.head }, uDrvPoses: { value: d.pose }, uDrvFingers: { value: d.fingers }, uSeat: { value: d.seat }, uRole: vehicleRole, uDrvSex: { value: sex },
      uBox: { value: cabin.box }, uCabin: { value: cabin.cabin }, uLifeWarm: lifeWarm });
    let v = sh.vertexShader;
    const ok = RECORD.test(v) && v.includes(SKIN) && v.includes(HIDE) && v.includes(WORLD) && v.includes('void main() {');
    if (!ok) {
      console.error('street life: the people\'s shader has changed where the drivers patch it; drivers are not drawn');
      sh.vertexShader = v.replace('void main() {', 'void main() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return;');
      return;
    }
    v = v.replace('void main() {', `${driverGlsl(d.steps, !!d.fingers, d.first ?? 0, open)}\nvoid main() {`)
      .replace(RECORD, /* glsl */ `float lBase = aStart + float(gl_InstanceID) * 3.0;
        vec4 lA, lB, lC, lD, lE, lF;
        bool lDrvHide;
        driverRecord(lifeAt(lBase), lifeAt(lBase + 1.0), lifeAt(lBase + 2.0), lA, lB, lC, lD, lE, lF, lDrvHide);`)
      .replace(HIDE, 'bool lHide = lDrvHide || (aRA.z > 0.5')
      .replace(SKIN, 'mat4 lSk = lHide ? mat4(0.0) : lDrvSkinM();')
      .replace(WORLD, /* glsl */ `${WORLD}
        {
          // the sun in the cabin: the vertex and the sun in the vehicle's frame, out of the cabin's box (vehicleLook.ts)
          vec4 lVA = lifeAt(lBase), lVB = lifeAt(lBase + 1.0), lVM = lifeAt(lBase + 2.0);
          float lVy = mix(lVA.w, lVB.w, uAlpha) - 1.5707963, lVc = cos(lVy), lVs = sin(lVy);
          vec3 lPm = turnY(transformed - mix(lVA.xyz, lVB.xyz, uAlpha), lVc, -lVs);
          vDrvSun = lHide || ${!!open} ? 1.0 : cabinLight(lPm, int(mod(floor(lVM.y / 8.0), 64.0) + 0.5), turnY(uSun, lVc, -lVs));
        }`);
    sh.vertexShader = v;
    if (open) return;      // (nothing over them: lit as anybody in the street)
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vDrvSun;\nvoid main() {')
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        reflectedLight.directDiffuse *= vDrvSun; reflectedLight.directSpecular *= vDrvSun;
        reflectedLight.indirectDiffuse *= 0.5 + 0.3 * vDrvSun; reflectedLight.indirectSpecular *= 0.3 + 0.3 * vDrvSun;
        totalEmissiveRadiance *= 0.3;`);
  };
  mat.customProgramCacheKey = () => `${key()}-drv2-${d.steps}${d.fingers ? 'f' : ''}${d.first ? `-r${d.first}` : ''}${open ? 'o' : ''}`;
  return mat;
}
