// Who rides the horses and who leads them: Adam's street people as Adam packs them (public/data/v1/npc/humans, drawn by the
// street's own material, src/npc/materials.ts peopleMaterial, and hair), in the poses tools/animals/ridepose.mjs baked with
// the people's own posing. Nothing of a person is made here. Who they are, where and in which frame of which clip is
// worked out in Rust (wasm/accra-animals riders.rs); the page puts its records on the GPU. With them the ropes: the reins
// from the rider's hands and the lead from the handler's, to the halter.
//
// Cost (perf-gate): a draw a person's outfit and level in view (four outfits, at most twelve), one a outfit for the
// shadows, one for the hair and one for the ropes; at most Quality.animalRiders people. Fetched with the first ridden horse.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { hairMaterial, loadStreetHair } from '../hair/street';
import { fetchOutfit, humanGeometry, loadHumans, type PeopleLook } from '../npc/assets';
import { fingerTexture, type FingerMeta } from '../npc/fingers';
import { peopleMaterial, type LifeUniforms } from '../npc/materials';
import { HAZE_FOG, HAZE_PARS, type SharedUniforms } from '../render/materials';
import { warmPrograms } from '../render/warm';
import { memory } from '../stream/memory';
import { OUTFITS, PEOPLE_LEVELS, PEOPLE_WORDS, ROPE } from './wire';

/** the two who ride (a man, a woman: riders.rs), then the two who lead, in the yellow vest the record dyes */
const WEAR = ['man-1.w.unisex-tee-crew.men-shorts-baggy', 'woman.w.unisex-vest.women-shorts-denim', 'man-2.w.unisex-vest.men-trousers-cargo', 'man-1.w.unisex-vest.men-shorts-threequarter'] as const;
const NB = 18, TEX_W = 256, NOBODY = 240, WOMAN = 9;
interface Poses { rows: number; who: { body: string; skel: number; kind: string; clips: [number, number][]; hands: number[]; stride?: number }[] }
interface Group { mesh: THREE.Mesh; geom: THREE.InstancedBufferGeometry; start: THREE.InstancedBufferAttribute; list: number; span: number }

export class HorsePeople {
  readonly group = new THREE.Group();
  readonly st = { people: 0, ropes: 0, draws: 0, tris: 0, downloadKB: 0 };
  /** what the worker is told (riders.rs Riders::set) */
  tell!: Float32Array;
  private readonly u: LifeUniforms;
  private readonly groups: Group[] = [];
  private readonly tex: THREE.DataTexture;
  private hair: Group | null = null;
  private rope!: { mesh: THREE.Mesh; geom: THREE.InstancedBufferGeometry; buf: THREE.InstancedInterleavedBuffer };
  private readonly warmGroup = new THREE.Group();
  private warm: (() => boolean) | null = null;

  constructor(sun: THREE.Vector3) {
    this.group.name = 'horse-people'; this.group.visible = false;
    // (a row holds every person's six texels and the hair's list; its last ones a person of no size, for the warm-up)
    const d = new Float32Array(TEX_W * 4); d.fill(NOBODY, (NOBODY + 7) * 4, (NOBODY + 8) * 4);
    this.tex = new THREE.DataTexture(d, TEX_W, 1, THREE.RGBAFormat, THREE.FloatType);
    this.tex.needsUpdate = true;
    this.u = { uSun: { value: sun }, uLife: { value: this.tex }, uAlpha: { value: 1 }, uLifeTime: { value: 0 } };
  }

  /** `street`: what the street's people are drawn with, where there is street life (its finger and face textures are used) */
  async load(o: { q: Quality; shared: SharedUniforms; layer: number; root: string; scene: THREE.Scene; street?: PeopleLook | null }): Promise<void> {
    const { q, shared } = o, npc = `${o.root}/npc/`, near = q.lifeDetail >= 2, get = async (f: string) => { const r = await fetch(f); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r; };
    const [poses, bin, hs, own, hair] = await Promise.all([get(`${o.root}/animals/riders.json`).then((r) => r.json() as Promise<Poses>), get(`${o.root}/animals/riders.bin`).then((r) => r.arrayBuffer()),
      loadHumans(npc, 0, q.lifeDetail, false, q.humanFaces > 0, 0),
      o.street ? null : get(`${npc}people.json`).then((r) => r.json() as Promise<{ fingers?: FingerMeta; skeletons?: number; skirtUnit?: number; childUnit?: number; lengths?: PeopleLook['lengths']; cloth?: PeopleLook['cloth']; hair?: PeopleLook['hair'] }>),
      q.hairCards > 0 ? loadStreetHair(npc, false) : null]);
    const outfits = WEAR.map((f) => { const x = hs.meta.outfits.find((v) => v.file === f); if (!x) throw new Error(`no outfit ${f}`); return x; });
    const files = await Promise.all(outfits.map((x) => fetchOutfit(npc, x, near)));
    let bytes = this.tex.image.data!.byteLength, down = bin.byteLength;
    // ---- the clips: the baked rows as the people's shader reads a skeleton's (its turns, then where its bones are)
    const F = poses.rows, skels = Math.max(...poses.who.map((w) => w.skel)), W = NB * 3 + NB * skels, src = new Uint16Array(bin), dst = new Uint16Array(W * F * 4);
    for (const w of poses.who) for (const [row, n] of w.clips) for (let f = row; f < row + n; f++) {
      dst.set(src.subarray(f * 216, (f + 1) * 216), f * W * 4);
      const t = (f * W + NB * 3 + (w.skel - 1) * NB) * 4;
      for (let b = 0; b < NB; b++) for (let a = 0; a < 3; a++) dst[t + b * 4 + a] = src[f * 216 + b * 12 + a * 4 + 3];
    }
    const anim = new THREE.DataTexture(dst, W, F, THREE.RGBAFormat, THREE.HalfFloatType); anim.needsUpdate = true; bytes += dst.byteLength;
    const grips = poses.who.flatMap((w) => w.clips.map(([row]) => [row, w.kind === 'rider' ? 3 : 2] as [number, number])), fingers = o.street ? o.street.fingers?.tex ?? null : own?.fingers ? fingerTexture(own.fingers, own.skeletons ?? 1) : null;
    const base: PeopleLook = o.street ?? { frames: F, skirtUnit: own?.skirtUnit ?? 0, sheet: null, faces: null, forms: null, faceFar: near ? 13 : 9, faceLevel: near ? 0 : 1, prints: q.lifeArt, childUnit: own?.childUnit ?? 0.0005, heads: null, grooves: false,
      hair: own?.hair ?? null, lengths: own?.lengths ?? null, cloth: own?.cloth ?? null, fingerBones: !!own?.fingers };
    const look: PeopleLook = { ...base, frames: F, animW: 0, faces: null, forms: null, fingers: fingers ? { tex: fingers, grips } : null, dm: { ...hs.dm, cloth: null, clothN: null, marks: null } };
    const own1 = (m: THREE.Material, k: string): THREE.Material => { const key = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => `${key()}-horse${k}`; return m; };
    const mats = [0, 1, 2].map((l) => own1(peopleMaterial(this.u, shared, anim, l, false, look), '')), cast = q.animalShadow > 0 ? own1(peopleMaterial(this.u, shared, anim, 2, true, look), 'c') : null;
    if (cast) { // (laid on the ground, which a rider's record has in its first place's height: riders.rs; the street's lie at their own feet)
      const prev = cast.onBeforeCompile.bind(cast);
      cast.onBeforeCompile = (sh, r) => { prev(sh, r); const a = 'vec3 lG = mix(lA.xyz, lB.xyz, uAlpha);'; if (!sh.vertexShader.includes(a)) console.error('horse riders: the people\'s shadow has changed; theirs is wrong'); sh.vertexShader = sh.vertexShader.replace(a, 'vec3 lG = vec3(lB.x, lA.y, lB.z);'); };
    }
    const add = (name: string, geom: THREE.InstancedBufferGeometry, mat: THREE.Material, list: number, span = 1): Group => {
      const start = new THREE.InstancedBufferAttribute(new Float32Array(1), 1, false, 1e9), mesh = new THREE.Mesh(geom, mat);
      start.setUsage(THREE.DynamicDrawUsage); geom.setAttribute('aStart', start); geom.instanceCount = 0;
      mesh.name = `life_horse_${name}`; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.layers.set(o.layer); mesh.raycast = () => {};
      this.group.add(mesh); return { mesh, geom, start, list, span };
    };
    outfits.forEach((x, k) => {
      const f = files[k], levels = [f.near ? humanGeometry(f.near, x.lods[0]) : humanGeometry(f.rest, x.lods[1]), humanGeometry(f.rest, x.lods[1]), humanGeometry(f.rest, x.lods[2])];
      down += (f.near?.byteLength ?? 0) + f.rest.byteLength;
      levels.forEach((g, l) => { bytes += g.bytes; this.groups.push(add(`${k}_${l}`, g.geom, mats[f.near || l ? l : 1], k * PEOPLE_LEVELS + l)); });
      if (cast) { const c = add(`cast${k}`, alias(levels[2].geom), cast, k * PEOPLE_LEVELS, PEOPLE_LEVELS); c.mesh.renderOrder = 19; this.groups.push(c); }
    });
    const cards = hair && (hair.light[WOMAN] ?? hair.geoms[WOMAN]);
    if (hair && cards) this.hair = add('hair', alias(cards), own1(hairMaterial(this.u, shared, anim, look, hair, q.hairCards), 'h'), -1);
    this.rope = ropes(shared, q.animalRiders * 3, o.layer); this.group.add(this.rope.mesh);
    const all = [...this.groups, ...(this.hair ? [this.hair] : [])];
    this.warmGroup.layers.set(o.layer); this.group.matrixAutoUpdate = false; o.scene.add(this.group, this.warmGroup);
    this.warm = warmPrograms(this.warmGroup, [...all.map((g) => { const a = alias(g.geom); a.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array([g === this.hair ? NOBODY + 7 : NOBODY]), 1, false, 1e9)); a.instanceCount = 1; a.setDrawRange(0, 3); const m = new THREE.Mesh(a, g.mesh.material); m.name = g.mesh.name; m.layers.set(o.layer); return m; }),
      (() => { const a = alias(this.rope.geom); a.instanceCount = 1; a.setDrawRange(0, 3); const m = new THREE.Mesh(a, this.rope.mesh.material); m.layers.set(o.layer); return m; })()], true);
    memory.add('animals', bytes); this.st.downloadKB = Math.round(down / 1024);
    // (what Rust needs: reaches, the cap, a skeleton's rows, the clips, the hands)
    this.tell = Float32Array.from([near ? (q.lifeDetail >= 3 ? 20 : 13) : 0, q.animalReach * 0.35, this.hair ? q.hairCards : 0, q.animalRiders, F,
      ...poses.who.flatMap((w) => [w.skel, w.stride ?? 1, ...[0, 1, 2, 3].flatMap((c) => w.clips[Math.min(c, w.clips.length - 1)])]), ...poses.who.flatMap((w) => w.hands)]);
  }

  /** once a reply: the counts at `c`, the records from `at` on; gives back where they end */
  put(f: Float32Array, c: number, at: number, time: number): number {
    const lists = OUTFITS * PEOPLE_LEVELS, starts: number[] = this.starts; let n = 0;
    for (let k = 0; k < lists; k++) { starts[k] = n; n += f[c + k]; }
    const cards = f[c + lists], rp = f[c + lists + 1], words = n * PEOPLE_WORDS + Math.ceil(cards / 4) * 4, st = this.st;
    st.people = n; st.ropes = rp; st.draws = st.tris = 0; this.u.uLifeTime.value = time;
    if (words) { (this.tex.image.data as unknown as Float32Array).set(f.subarray(at, at + words)); this.tex.needsUpdate = true; }
    for (const g of this.groups) {
      let k = 0; for (let s = 0; s < g.span; s++) k += f[c + g.list + s];
      this.show(g, starts[g.list] * 6, k);
    }
    if (this.hair) this.show(this.hair, n * 6, cards);
    at += words; const r = this.rope;
    r.mesh.visible = rp > 0; r.geom.instanceCount = rp;
    if (rp) { (r.buf.array as Float32Array).set(f.subarray(at, at + rp * ROPE)); r.buf.clearUpdateRanges(); r.buf.addUpdateRange(0, rp * ROPE); r.buf.needsUpdate = true; st.draws++; }
    return at + rp * ROPE;
  }
  private readonly starts: number[] = [];
  private show(g: Group, start: number, n: number): void {
    if (n && g.start.array[0] !== start) { g.start.array[0] = start; g.start.needsUpdate = true; }
    g.geom.instanceCount = n; g.mesh.visible = n > 0;
    if (n) { this.st.draws++; this.st.tris += (n * g.geom.index!.count) / 3; }
  }
  update(on: boolean, matrix: THREE.Matrix4): void {
    if (this.warm?.()) { this.warm = null; this.warmGroup.removeFromParent(); }
    this.group.visible = on && !this.warm;
    if (!this.group.matrix.equals(matrix)) { this.group.matrix.copy(matrix); this.group.matrixWorldNeedsUpdate = true; }
  }
}

/** the same vertex buffers under another count and start */
function alias(g: THREE.InstancedBufferGeometry): THREE.InstancedBufferGeometry {
  const a = new THREE.InstancedBufferGeometry();
  for (const k in g.attributes) if (k !== 'aStart') a.setAttribute(k, g.attributes[k]);
  a.setIndex(g.index); a.boundingSphere = g.boundingSphere; a.instanceCount = 0;
  return a;
}

/** cords, each from one point to another by a bow between (riders.rs): twelve pieces of four sides, bent by the vertex shader */
function ropes(shared: SharedUniforms, n: number, layer: number): { mesh: THREE.Mesh; geom: THREE.InstancedBufferGeometry; buf: THREE.InstancedInterleavedBuffer } {
  const S = 12, R = 4, p: number[] = [], idx: number[] = [];
  for (let i = 0; i <= S; i++) for (let k = 0; k < R; k++) p.push(i / S, Math.cos((k / R) * Math.PI * 2), Math.sin((k / R) * Math.PI * 2));
  for (let i = 0; i < S; i++) for (let k = 0; k < R; k++) { const a = i * R + k, b = i * R + ((k + 1) % R); idx.push(a, b, a + R, b, b + R, a + R); }
  const geom = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(n * ROPE), ROPE);
  buf.setUsage(THREE.DynamicDrawUsage); geom.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geom.setAttribute('normal', geom.getAttribute('position')); geom.setIndex(idx);
  ['rA', 'rB', 'rC'].forEach((k, i) => geom.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
  geom.instanceCount = 0; geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uHaze: shared.uHaze });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 rA; attribute vec4 rB; attribute vec4 rC; varying vec3 vPW; flat varying float vRope; varying float vAlong;`)
      .replace('#include <beginnormal_vertex>', `
        float rT = position.x; vec3 rD = rB.xyz - rA.xyz, rG = normalize(rD + rC.xyz * (4.0 - 8.0 * rT) + 1e-5), rX = normalize(cross(rG, vec3(0.31, 0.93, 0.17))), rY = cross(rG, rX);
        vec3 rO = rX * position.y + rY * position.z; vec3 objectNormal = rO;`)
      .replace('#include <begin_vertex>', `vec3 transformed = rA.xyz + rD * rT + rC.xyz * (4.0 * rT * (1.0 - rT)) + rO * rB.w;
        vRope = rA.w; vAlong = rT * length(rD); vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vPW; flat varying float vRope; varying float vAlong;
        ${HAZE_PARS}`)
      .replace('#include <map_fragment>', 'diffuseColor.rgb = vRope > 0.5 ? vec3(0.36, 0.30, 0.21) * (0.8 + 0.2 * sin(vAlong * 420.0) * (1.0 - smoothstep(0.3, 1.0, fwidth(vAlong) * 140.0))) : vec3(0.035, 0.024, 0.018);')
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, 'vPW'));
  };
  mat.customProgramCacheKey = () => 'animal-rope';
  const mesh = new THREE.Mesh(geom, mat); mesh.name = 'life_horse_ropes'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.layers.set(layer); mesh.raycast = () => {};
  return { mesh, geom, buf };
}
