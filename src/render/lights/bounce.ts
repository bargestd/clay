// The light that comes back off a room's walls (docs/research/room-light; Kobina, 27 Dec 2026: "a ceiling light will illuminate every part of the room it's
// supposed to, even above it, subtly"). A room is a box; its lamps are traced once in a worker (wasm/accra-bounce) and kept at points in it, each lamp
// apart, so a lamp switched, dimmed, coloured or failing is a sum (the same crate's Mixer, here) and only one moved or put in is traced again.
// The shader (glsl.ts LL_ROOM_GLSL) reads the few rooms nearest the eye out of the lights' own block, and their points from one small 3D texture.
//
// What it costs a frame: nothing outdoors but a branch; indoors four texture reads a pixel (Medium: none, one colour a room); the sum and the upload
// only when a lamp's light changed. Quality.bounce 0: none of this is made.
import * as THREE from 'three';
import { memory } from '../../stream/memory';
import type { BounceIn, BounceOut, SceneMesh } from '../../workers/bounce.worker';
import { DEF, type Vec3 } from './doc';

/** where the rooms are in the block (accra-lights WORDS_ALL), how many of them, words each */
export const ROOMS_AT = 3776;
const MOST = 8, ROOM = 20, INSET = 0.12, KEY = 31, PATHS = 1024;
/** what of a light a trace depends on: where it is, its shape and beam, what its light stops at. Its lumens, colour, hours and ways of burning are not */
const POSE = [0, 1, 2, 3, 10, 11, 12, 13, 14, 15, 16, 17, 20, 21, 22, 23, 24];
/** (1,024 paths a point: with 256 a dark room lit only through its door came out blotched) */
/** a lamp this near a room is traced for it (through its doors and windows) */
const NEAR = 5;

/** a room as it is kept: its least and its most corner, wall to wall (east, north, up) */
export interface RoomDoc { id: string; name: string; low_m: Vec3; high_m: Vec3; /** 1 as in life */ strength: number }
interface Live { doc: RoomDoc; slot: number; box: Float32Array; n: [number, number, number]; at: number; run: number; poses: Map<number, string>; done: number; ms: number; doors: boolean }
type Wasm = typeof import('../../wasm/bounce/accra_bounce.js');

export const roomDefines = (flat: boolean): string => `\n#define LL_ROOMS\n#define LL_ROOM_INSET ${INSET}\n${flat ? '#define LL_ROOM_FLAT\n' : ''}`;

/** A building's two baked volumes read straight from their own uniforms, one after the other: what LL_ROOM_GLSL does for any rooms out of the lights' block, written for these
 *  alone. The block, its loop and the lamps' loop beside it came to 4 ms of Medium's 8 in the mall (30 Dec 2026, docs/worklog/mall-session.md). p, n, r in the building's axes */
export const BAKED_GLSL = /* glsl */ `
uniform highp sampler3D llRoomTex; uniform vec4 uBkM0, uBkM1, uBkN0, uBkN1; uniform vec3 uBkH0, uBkH1, uBkS; uniform float uBkK;
float bkIn(vec3 q, vec3 h) { vec3 o = abs(q) - h; float w = 1.0 - smoothstep(0.0, 0.16, max(o.x, max(o.y, o.z))); return w * w; }
void bkRead(vec3 q, vec3 h, vec4 g, vec3 n, vec3 r, float w, inout vec4 en, inout vec4 er) {
  vec3 t = 0.5 + (clamp(q / max(h - ${INSET}, vec3(0.01)), -1.0, 1.0) * 0.5 + 0.5) * (g.xyz - 1.0); t.z += g.w; t *= uBkS; float up = g.z * uBkS.z; vec4 nn = vec4(1.0, n), rr = vec4(1.0, r);
  vec4 a = textureLod(llRoomTex, t, 0.0), b = textureLod(llRoomTex, vec3(t.xy, t.z + up), 0.0), c = textureLod(llRoomTex, vec3(t.xy, t.z + 2.0 * up), 0.0), s = textureLod(llRoomTex, vec3(t.xy, t.z + 3.0 * up), 0.0);
  vec4 k = vec4(vec3(uBkK * w), w); en += max(vec4(dot(a, nn), dot(b, nn), dot(c, nn), dot(s, nn)), 0.0) * k; er += max(vec4(dot(a, rr), dot(b, rr), dot(c, rr), dot(s, rr)), 0.0) * k;
}
float bakedAt(vec3 p, vec3 n, vec3 r, out vec4 en, out vec4 er) {
  en = er = vec4(0.0); if (uBkK <= 0.0) return 0.0;
  vec3 q = p + n * uBkM0.w - uBkM0.xyz; float w = bkIn(q, uBkH0), all = w;
  if (w > 0.0) bkRead(q, uBkH0, uBkN0, n, r, w, en, er);
  if (all < 0.995) { q = p + n * uBkM1.w - uBkM1.xyz; w = bkIn(q, uBkH1); if (w > 0.0) { bkRead(q, uBkH1, uBkN1, n, r, w, en, er); all += w; } }
  if (all > 1.0) { en /= all; er /= all; } return min(all, 1.0);
}`;

export class RoomLight {
  readonly defines: string;
  readonly flat: boolean;
  private readonly live = new Map<string, Live>();
  private worker: Worker | null = null;
  private mixer: InstanceType<Wasm['Mixer']> | null = null;
  private mem: WebAssembly.Memory | null = null;
  private defs: Float32Array = new Float32Array(0);
  private tex: WebGLTexture | null = null;
  private readonly unit: number;
  private size: [number, number, number] = [0, 0, 0];
  private slots = 0;
  private runs = 0;
  private sceneIn = false;
  private readonly asked = new Map<number, (b: Float32Array) => void>();
  private readonly waiting: Exclude<BounceOut, { propose: number }>[] = [];
  /** 0 the doors open, 1 shut */
  door = 0;
  on = true;
  /** look-dev: the bounced light alone */
  alone = false;
  /** times the kept light was summed and sent, and how long the last took (ms) */
  sums = 0;
  sumMs = 0;
  /** a trace's step is in */
  heard: () => void = () => {};

  constructor(private readonly renderer: THREE.WebGLRenderer, kind: number, private readonly spacing: number, traced = true) {
    this.flat = kind < 2;
    this.defines = roomDefines(this.flat);
    const gl = renderer.getContext() as WebGL2RenderingContext;
    this.unit = (gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number) - 3;
    if (!this.flat) { this.make([1, 1, 4]); this.tell(gl); }
    if (traced) this.start();
  }
  private start(): void {
    this.worker = new Worker(new URL('../../workers/bounce.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<BounceOut>) => { const m = e.data; if ('propose' in m) { this.asked.get(m.propose)?.(m.box); this.asked.delete(m.propose); } else if (this.mixer) this.took(m); else this.waiting.push(m); };
    void import('../../wasm/bounce/accra_bounce.js').then(async (m) => {
      this.mem = (await m.default()).memory;
      this.mixer = new m.Mixer();
      for (const r of this.live.values()) this.mixer.room(r.slot, this.flat ? 1 : r.n[0] * r.n[1] * r.n[2], this.flat);
      for (const w of this.waiting.splice(0)) this.took(w);
    }).catch((e: unknown) => { console.error('room light', e); });
  }
  /** each program told once of the texture's unit (as shadowPool.ts does) */
  private tell(gl: WebGL2RenderingContext): void {
    const told = new WeakSet<WebGLProgram>(), use = gl.useProgram.bind(gl);
    gl.useProgram = (p: WebGLProgram | null) => { use(p); if (!p || told.has(p)) return; told.add(p); const at = gl.getUniformLocation(p, 'llRoomTex'); if (at) gl.uniform1i(at, this.unit); };
  }
  private bound(f: (gl: WebGL2RenderingContext) => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, s = this.renderer.state;
    s.activeTexture(gl.TEXTURE0 + this.unit);
    gl.bindTexture(gl.TEXTURE_3D, this.tex);
    // (three's own ways of unpacking put back after: it remembers what it set)
    const keep = [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_ALIGNMENT].map((k) => [k, gl.getParameter(k) as number | boolean] as const);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    f(gl);
    for (const [k, v] of keep) gl.pixelStorei(k, v);
  }
  private make(size: [number, number, number]): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (this.tex) { gl.deleteTexture(this.tex); memory.add('room light', -this.size[0] * this.size[1] * this.size[2] * 8); }
    this.tex = gl.createTexture();
    this.size = size;
    memory.add('room light', size[0] * size[1] * size[2] * 8);
    this.bound((g) => {
      g.texStorage3D(g.TEXTURE_3D, 1, g.RGBA16F, ...size);
      for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_R, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_3D, k, v);
    });
  }

  /** What the light bounces off: the meshes under these, each of its material's colour. `userData.bounce` false: left out; `userData.doorAt` [open, shut]:
   *  a door's two places (matrices), and it is there both ways */
  setScene(roots: readonly THREE.Object3D[]): void {
    const out: SceneMesh[] = [], c = new THREE.Color();
    for (const r of roots) { r.updateMatrixWorld(true); r.traverse((o) => {
      const m = o as THREE.Mesh, mat = m.material as THREE.MeshStandardMaterial | undefined;
      if (!m.isMesh || !m.visible || m.userData.bounce === false || Array.isArray(mat) || !mat?.color || mat.transparent) return;
      const g = m.geometry, pos = g.attributes.position.array as Float32Array, index = g.index ? Uint32Array.from(g.index.array) : new Uint32Array(0);
      c.copy(mat.color).multiplyScalar(1 - 0.5 * mat.metalness);
      const rgb = new Float32Array([c.r, c.g, c.b]), doors = m.userData.doorAt as [THREE.Matrix4, THREE.Matrix4] | undefined;
      if (doors) doors.forEach((d, i) => out.push({ pos, index, mat: new Float32Array(d.elements), rgb, when: i + 1 }));
      else out.push({ pos, index, mat: new Float32Array(m.matrixWorld.elements), rgb, when: 0 });
    }); }
    this.send({ scene: out });
    this.sceneIn = true;
    this.hasDoors = out.some((s) => s.when > 0);
    // (a trace under way is of the scene as it was: begun again)
    for (const l of this.live.values()) { l.poses.clear(); this.pending.delete(l.slot); this.traced.delete(l.slot); }
    this.trace();
  }
  private hasDoors = false;
  private send(m: BounceIn): void { this.worker?.postMessage(m); }

  /** the rooms there are; one whose walls did not move keeps what was traced */
  setRooms(docs: readonly RoomDoc[]): void {
    for (const [id, l] of [...this.live]) if (!docs.some((d) => d.id === id)) { this.live.delete(id); this.send({ stop: l.slot }); this.mixer?.room(l.slot, 0, this.flat); }
    let moved = false;
    for (const d of docs) {
      const box = new Float32Array([d.low_m[0], d.low_m[2], -d.high_m[1], d.high_m[0], d.high_m[2], -d.low_m[1]]), was = this.live.get(d.id);
      if (was?.box.every((v, i) => v === box[i])) { was.doc = d; continue; }
      const n = [0, 1, 2].map((k) => Math.max(2, Math.min(64, Math.round((box[k + 3] - box[k] - 2 * INSET) / this.spacing) + 1))) as [number, number, number];
      const l: Live = { doc: d, slot: was?.slot ?? this.slots++, box, n, at: 0, run: 0, poses: new Map(), done: 0, ms: 0, doors: false };
      this.live.set(d.id, l);
      this.mixer?.room(l.slot, this.flat ? 1 : n[0] * n[1] * n[2], this.flat);
      moved = true;
    }
    if (!moved) return;
    if (!this.flat) {
      // (one after another up the texture: its floor plan is the widest room's)
      let z = 0;
      const all = [...this.live.values()];
      for (const l of all) { l.at = z; z += l.n[2] * 4; }
      const want: [number, number, number] = [Math.max(1, ...all.map((l) => l.n[0])), Math.max(1, ...all.map((l) => l.n[1])), Math.max(4, z)];
      if (want.some((v, i) => v !== this.size[i])) this.make(want);
      for (const l of all) this.sent.delete(l.slot);
    }
    this.trace();
  }
  private readonly sent = new Set<number>();

  /** the lights as they are now (LightBook.defs) */
  setLights(defs: Float32Array): void { this.defs = defs; this.trace(); }
  /** only the lamps that moved, or are new, are traced */
  private trace(): void {
    if (!this.sceneIn) return;
    for (const l of this.live.values()) {
      const want: Float32Array[] = [], keys: number[] = [], all: number[] = [], b = l.box;
      for (let i = 0; i < this.defs.length; i += DEF) {
        const d = this.defs.subarray(i, i + DEF);
        if ([0, 1, 2].some((k) => d[k] < b[k] - NEAR || d[k] > b[k + 3] + NEAR)) continue;
        const pose = POSE.map((k) => d[k]).join();
        all.push(d[KEY]);
        if (l.poses.get(d[KEY]) !== pose) { want.push(d); keys.push(d[KEY]); l.poses.set(d[KEY], pose); }
        else if (l.done < 1 && this.pending.get(l.slot)?.includes(d[KEY])) { want.push(d); keys.push(d[KEY]); }
      }
      for (const k of l.poses.keys()) if (!all.includes(k)) l.poses.delete(k);
      this.keep.set(l.slot, new Float32Array(all));
      this.mixer?.keep(l.slot, new Float32Array(all));
      if (!want.length || (l.done < 1 && this.pending.get(l.slot)?.join() === keys.join() && !this.changedPose(l, want))) continue;
      const defs = new Float32Array(want.length * DEF);
      want.forEach((d, i) => defs.set(d, i * DEF));
      l.run = ++this.runs; l.done = 0;
      this.pending.set(l.slot, keys);
      this.traced.set(l.slot, want.map((d) => POSE.map((k) => d[k]).join()).join('|'));
      this.send({ trace: l.slot, run: l.run, room: b, n: l.n, inset: INSET, defs, keys: new Float32Array(keys), doors: this.hasDoors, paths: PATHS });
    }
    this.heard();
  }
  private readonly pending = new Map<number, number[]>();
  private readonly traced = new Map<number, string>();
  private readonly keep = new Map<number, Float32Array>();
  private changedPose(l: Live, want: Float32Array[]): boolean { return this.traced.get(l.slot) !== want.map((d) => POSE.map((k) => d[k]).join()).join('|'); }
  private took(m: Exclude<BounceOut, { propose: number }>): void {
    const l = [...this.live.values()].find((x) => x.slot === m.room);
    if (!l || l.run !== m.run) return;
    this.mixer!.put(m.room, m.shut, m.keys, m.data);
    const all = this.keep.get(m.room);
    if (all) this.mixer!.keep(m.room, all);
    if (m.shut === (this.hasDoors ? 1 : 0)) { l.done = m.paths / m.of; l.ms = m.ms; if (l.done >= 1) this.pending.delete(l.slot); }
    this.heard();
  }

  /** A building whose light was baked beforehand (wasm/accra-bounce examples/volume.rs; src/mall): one room or a few (a storey each), whose points are read and
   *  never traced. Where two meet, the first given has the place. `units` what a lux is in the picture; `at` where its own axes stand in the world; `rest`: asked between two
   *  parts of the upload. Not with rooms of their own yet: they would share one texture */
  async setBaked(files: ArrayBuffer[], units: number, at: THREE.Vector3 | null = null, rest: (() => Promise<void>) | null = null): Promise<void> {
    const F = THREE.DataUtils;
    let z = 0;
    // (kept in lux, as the file has it: brought to the picture's units by the strength, so nothing is gone through here)
    const parts = files.map((file) => {
      const h = new Uint32Array(file, 4, 3), n: [number, number, number] = [h[0], h[1], h[2]], box = new Float32Array(file, 16, 6).slice(), pts = n[0] * n[1] * n[2], src = new Uint16Array(file, 40), mean = [0, 0, 0, 0];
      if (at) for (let k = 0; k < 2; k++) { box[k * 3] += at.x; box[k * 3 + 1] += at.y; box[k * 3 + 2] += at.z; }
      if (this.flat) {
        let m = 0;
        for (let p = 0; p < pts; p++) { const l = F.fromHalfFloat(src[(pts + p) * 4]); if (l * units <= 1e-4) continue; m++; for (let c = 0; c < 4; c++) mean[c] += F.fromHalfFloat(src[(c * pts + p) * 4]); }
        for (let c = 0; c < 4; c++) mean[c] /= Math.max(1, m);
      }
      const q = { box, n, at: z, mean, src };
      z += n[2] * 4; return q;
    });
    // (one after another up the texture, as the live rooms are)
    if (!this.flat) {
      this.make([Math.max(...parts.map((q) => q.n[0])), Math.max(...parts.map((q) => q.n[1])), z]);
      const STEP = 24;
      for (const { n, at: from, src } of parts) for (let k = 0; k < n[2] * 4; k += STEP) {
        const deep = Math.min(STEP, n[2] * 4 - k);
        this.bound((gl) => gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, from + k, n[0], n[1], deep, gl.RGBA, gl.HALF_FLOAT, src, k * n[0] * n[1] * 4));
        if (rest) await rest();
      }
    }
    this.bakedStrength = 1; this.bakedUnits = units;
    this.baked = parts.map(({ box, n, at: from, mean }) => ({ box, n, at: from, mean }));
    this.tellOwn(at);
  }
  /** how strong the baked light burns (1: as it was baked) */
  bakedStrength = 1;
  private bakedUnits = 1;
  /** The same volumes for a shader that reads them itself, in the building's own axes (BAKED_GLSL; src/mall/place.ts): their middles and how far out from a surface they are read,
   *  half their size, their points and where they begin in the texture; one part of the texture; how strong */
  readonly own = { uBkM0: { value: new THREE.Vector4() }, uBkM1: { value: new THREE.Vector4() }, uBkH0: { value: new THREE.Vector3() }, uBkH1: { value: new THREE.Vector3() }, uBkN0: { value: new THREE.Vector4() }, uBkN1: { value: new THREE.Vector4() }, uBkS: { value: new THREE.Vector3(1, 1, 1) }, uBkK: { value: 0 } };
  private tellOwn(at: THREE.Vector3 | null): void {
    const u = this.own; let out = 0.1;
    this.baked.slice(0, 2).forEach(({ box: b, n, at: z }, i) => {
      const half = [0, 1, 2].map((k) => (b[k + 3] - b[k]) / 2 + INSET), gap = (2 * half[0]) / Math.max(n[0] - 1, 1); if (gap > 0.8) out = gap * 0.62;
      (i ? u.uBkM1 : u.uBkM0).value.set((b[0] + b[3]) / 2 - (at?.x ?? 0), (b[1] + b[4]) / 2 - (at?.y ?? 0), (b[2] + b[5]) / 2 - (at?.z ?? 0), out);
      (i ? u.uBkH1 : u.uBkH0).value.set(half[0], half[1], half[2]); (i ? u.uBkN1 : u.uBkN0).value.set(n[0], n[1], n[2], z);
    });
    u.uBkS.value.set(1 / this.size[0], 1 / this.size[1], 1 / this.size[2]);
  }
  /** no more of it: its texture goes, and the block says there are no rooms at the next frame */
  dropBaked(): void { this.baked = []; if (!this.flat) this.make([1, 1, 4]); }
  private baked: { box: Float32Array; n: [number, number, number]; at: number; mean: number[] }[] = [];

  /** the room a place is in, as the walls about it say (east, north, up): its least corner and its most */
  propose(at: Vec3): Promise<{ low_m: Vec3; high_m: Vec3 }> {
    const id = ++this.runs, cm = (v: number): number => +v.toFixed(2);
    return new Promise((d) => { this.asked.set(id, (b) => d({ low_m: [cm(b[0]), cm(-b[5]), cm(b[1])], high_m: [cm(b[3]), cm(-b[2]), cm(b[4])] })); this.send({ propose: id, at: [at[0], at[2], -at[1]] }); });
  }

  private readonly m = new THREE.Vector3();
  private readonly near: { l: Live; d: number }[] = [];
  /** once a frame: the rooms near the eye summed if a lamp of theirs changed, and written into the lights' block */
  frame(camera: THREE.Camera, night: boolean, time: number, hour: number, units: number, block: Uint32Array, at: number): void {
    const f = (this.blockF.buffer === block.buffer ? this.blockF : (this.blockF = new Float32Array(block.buffer))), base = block.byteOffset / 4 + at;
    let n = 0;
    if (this.on && this.mixer) {
      const p = camera.matrixWorld.elements, near = this.near;
      near.length = 0;
      for (const l of this.live.values()) {
        const b = l.box;
        let d = 0;
        for (let k = 0; k < 3; k++) { const o = Math.max(b[k] - p[12 + k], p[12 + k] - b[k + 3], 0); d += o * o; }
        near.push({ l, d });
      }
      if (near.length > MOST) near.sort((a, b) => a.d - b.d);
      const v = camera.matrixWorldInverse.elements;
      for (const { l } of near) {
        if (n >= MOST) break;
        const t0 = performance.now(), fresh = !this.sent.has(l.slot);
        if (this.mixer.mix(l.slot, this.defs, time, hour, night, this.door, units) || fresh) {
          const pts = this.flat ? 1 : l.n[0] * l.n[1] * l.n[2], out = new Uint16Array(this.mem!.buffer, this.mixer.ptr(l.slot), pts * 16);
          if (this.flat) this.flats.set(l.slot, [0, 4, 8, 12].map((i) => THREE.DataUtils.fromHalfFloat(out[i])));
          else this.bound((gl) => gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, l.at, l.n[0], l.n[1], l.n[2] * 4, gl.RGBA, gl.HALF_FLOAT, out));
          this.sent.add(l.slot);
          this.sums++;
          this.sumMs = performance.now() - t0;
        }
        const o = base + 4 + n * ROOM, b = l.box;
        // (its axes are the world's: a row of the way back out of view space each, and where its middle is along it)
        const mid = this.m.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2).applyMatrix4(camera.matrixWorldInverse);
        for (let k = 0; k < 3; k++) { const [x, y, z] = [v[k * 4], v[k * 4 + 1], v[k * 4 + 2]]; f[o + k * 4] = x; f[o + k * 4 + 1] = y; f[o + k * 4 + 2] = z; f[o + k * 4 + 3] = -(x * mid.x + y * mid.y + z * mid.z); f[o + 12 + k] = (b[k + 3] - b[k]) / 2; }
        f[o + 15] = l.doc.strength;
        if (this.flat) { const c = this.flats.get(l.slot)!; for (let k = 0; k < 4; k++) f[o + 16 + k] = c[k]; }
        else { f[o + 16] = l.n[0]; f[o + 17] = l.n[1]; f[o + 18] = l.n[2]; f[o + 19] = l.at; }
        n++;
      }
    }
    const kept = this.on && !n ? this.baked : [];
    for (let i = 0; i < kept.length; i++) {
      const { box: b, n: c, at: z0, mean } = kept[i], v = camera.matrixWorldInverse.elements, o = base + 4 + n * ROOM, mid = this.m.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2).applyMatrix4(camera.matrixWorldInverse);
      for (let k = 0; k < 3; k++) { const [x, y, z] = [v[k * 4], v[k * 4 + 1], v[k * 4 + 2]]; f[o + k * 4] = x; f[o + k * 4 + 1] = y; f[o + k * 4 + 2] = z; f[o + k * 4 + 3] = -(x * mid.x + y * mid.y + z * mid.z); f[o + 12 + k] = (b[k + 3] - b[k]) / 2 + INSET; }
      f[o + 15] = this.bakedStrength * this.bakedUnits;
      for (let k = 0; k < 4; k++) f[o + 16 + k] = this.flat ? mean[k] : k < 3 ? c[k] : z0;
      n++;
    }
    this.own.uBkK.value = kept.length ? this.bakedStrength * this.bakedUnits : 0;
    // (baked ones do not add up: the first a place is in has it)
    f[base + 2] = kept.length ? 1 : 0;
    f[base] = n; f[base + 1] = this.alone ? 1 : 0;
  }
  private blockF: Float32Array = new Float32Array(0);
  private readonly flats = new Map<number, number[]>();

  /** for a panel or an agent: each room, its points, how far its trace is, how long it took */
  state(): { id: string; points: number; traced: number; ms: number }[] { return [...this.live.values()].map((l) => ({ id: l.doc.id, points: l.n[0] * l.n[1] * l.n[2], traced: l.done, ms: Math.round(l.ms) })); }
  get textureBytes(): number { return this.flat ? 0 : this.size[0] * this.size[1] * this.size[2] * 8; }
}
