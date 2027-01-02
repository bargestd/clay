// The animals (Kobina, 22 Dec 2026): horses with their riders, dogs, cats, fowl, doves. Downloaded models (ATTRIBUTION.md)
// remade by Kobina's remesher at four levels (tools/animals), moved on their own joints by wasm/accra-animals in a worker of
// their own. The page puts the worker's lists on the GPU and draws each model's level once, instanced, the pose of every
// animal a row of one small float texture.
//
// Cost (perf-gate): a draw a model and level in view, a program for all of them and one more for their shadow; bounded by
// Quality.animals, whatever the city holds. The pack is loaded when the first animal is placed. Measured numbers:
// docs/worklog/animals-session.md.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { loadKtx2 } from '../render/ktx2';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, wetPatch, type SharedUniforms } from '../render/materials';
import { warmPrograms } from '../render/warm';
import { memory } from '../stream/memory';
import { castFragment, castMaterial } from '../npc/materials';
import type { PeopleLook } from '../npc/assets';
import type { HorsePeople } from './riders';
import type { TouchAsk } from '../shore/touch';
import { HEAD, IN, INST, LEVELS, OUT_AT, PEOPLE_COUNTS, ROW, wordsFor, type AnimalReply, type AnimalRequest } from './wire';

/** one animal placed (docs/worklog/animals-session.md, placement format v1) */
export interface AnimalRecord {
  id?: string; kind: string; coat?: string; x: number; y: number; heading?: number;
  do?: 'stand' | 'graze' | 'lie' | 'wander' | 'path' | 'led' | 'tethered';
  area?: [number, number][] | { r: number }; path?: [number, number][]; loop?: 'loop' | 'back' | 'once'; gait?: 'walk' | 'trot' | 'canter';
  tether?: number; tack?: 'none' | 'halter' | 'saddle'; cloth?: string; tail?: string; mane?: string;
  rider?: boolean | { dna?: unknown; outfit?: unknown }; handler?: boolean; size?: number;
}
export interface AnimalsOptions {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; q: Quality; shared: SharedUniforms; layer: number;
  /** the terrain as drawn at a map place, and the detail domain (west, south, east, north) */
  ground: (x: number, y: number) => number; detail: readonly number[];
  root: string;
  /** towards the sun, for the shadows they cast on the ground */
  sun: () => THREE.Vector3;
  /** what the street's people are drawn with, where there is street life (src/npc/life.ts kit) */
  street?: () => PeopleLook | null;
}
interface PackModel { kind: string; coat: string; kindId: number; plan: string; head: number[][]; tail: number[][]; parent: number[]; belly: number; size: number[]; scale?: number; tack?: PackModel['levels']; ride?: { seat: number[]; hand: number[]; foot: number[][]; lead: number[] }; levels: { v: number; nv: number; i: number; ni: number }[]; layers: Record<string, number> }
interface Pack { models: Record<string, PackModel>; layers: string[]; hair: number; tack: number }

const CORNER = 3.90625, CORNERS = 384, TASKS = ['stand', 'graze', 'lie', 'wander', 'path', 'led', 'tethered'], GAITS = ['walk', 'trot', 'canter'], LOOPS = ['loop', 'back', 'once'];
/** the horses' hair by coat (mane and tail; the feathering is the lower leg's own) */
const HAIR: Record<string, string> = { bay: '#2b1f19', darkbay: '#241b17', black: '#1f1c1c', white: '#dcd5c6', roan: '#aaa59d', pinto: '#2b1f19', chestnut: '#6b3417', poodle: '#d9cbb4' }, FEATHER: Record<string, string> = { bay: '#d8cfc0', darkbay: '#cbc1b0', pinto: '#e2dccf' };

const rgb = (hex: string): number => new THREE.Color(hex).getHex();

function material(shared: SharedUniforms, u: Record<string, { value: unknown }>, hair: number, tack: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, streetLightUniforms(shared), { uNight: shared.uNight, uHaze: shared.uHaze }, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${SKIN}
        varying vec2 vUVa; varying vec3 vPW; varying vec3 vTn; flat varying vec4 vWho; varying float vHair;`)
      .replace('#include <beginnormal_vertex>', `
        mat4 anM = anBones(); float anC = cos(iB.x), anS = sin(iB.x);
        vec3 anN = mat3(anM) * aNrm.xyz; vec3 objectNormal = normalize(anTurn(anN, anC, anS));`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = anPlace(anM, anC, anS);
        vPW = (modelMatrix * vec4(transformed, 1.0)).xyz; vUVa = aUv;
        float anPart = aPos.w; vHair = anPart > 3.5 ? -anPart : anPart < -1.5 ? anPart - 10.0 : anPart > 0.5 || anPart < -0.5 ? aNrm.w : -1.0;
        float anDye = anPart > 3.5 ? iC.x : anPart > 2.5 ? iC.z : anPart > 1.5 ? iC.x : iC.y;
        vWho = vec4(anPart > 3.5 ? ${tack.toFixed(1)} : anPart > 0.5 ? ${hair.toFixed(1)} : anPart < -0.5 && anPart > -1.5 ? ${(tack + 1).toFixed(1)} : iB.y, floor(anDye / 65536.0) / 255.0, floor(mod(anDye, 65536.0) / 256.0) / 255.0, mod(anDye, 256.0) / 255.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uCol, uNrm; uniform float uNight;
        varying vec2 vUVa; varying vec3 vPW; varying vec3 vTn; flat varying vec4 vWho; varying float vHair;
        ${HAZE_PARS}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', `
        vec4 anT = texture(uCol, vec3(vUVa, vWho.x)); bool anHair = vHair > -0.5, anWet = vHair < -11.0; // (wet: an eyeball, a nose)
        if (anHair) {
          vec2 px = vUVa * vec2(textureSize(uCol, 0).xy); float lod = 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))) + 1e-6);
          if (anT.a * (1.0 + max(lod, 0.0) * 0.35) < 0.4) discard;
          diffuseColor.rgb = pow(vWho.yzw, vec3(2.2)) * (0.45 + 0.9 * anT.r) * (0.55 + 0.6 * vHair) * (vWho.x > ${(tack + 0.5).toFixed(1)} && vHair < 0.62 ? vec3(1.22, 1.03, 0.80) : vec3(1.0)); // (a poodle's ears, warmer)
        } else diffuseColor.rgb = anWet ? (vHair < -12.5 ? vec3(0.016, 0.014, 0.014) : vec3(0.014, 0.008, 0.005)) : anT.rgb;
        // (tack: the cloth in its record's colour, leather, a halter of dark webbing, steel)
        if (vHair < -3.5 && !anWet) { if (vHair > -4.5) diffuseColor.rgb = pow(vWho.yzw, vec3(2.2)) * (0.62 + 1.25 * anT.g); else if (vHair < -6.5 && vHair > -7.5) diffuseColor.rgb = vec3(0.30); else if (vHair < -5.5) diffuseColor.rgb *= 0.45; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = anHair ? 0.72 : anWet ? (vHair < -12.5 ? 0.38 : 0.16) : 0.5 + 0.5 * anT.a;')
      .replace('#include <normal_fragment_begin>', `
        float faceDirection = 1.0; vec3 normal = normalize(vNormal);
        if (!anHair && !anWet) { // the baked relief, its frame from the picture's own directions
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUVa), s1 = dFdy(vUVa);
          vec3 a = cross(q1, normal), b = cross(normal, q0); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float k = max(dot(T, T), dot(B, B));
          if (k > 0.0) { k = inversesqrt(k); vec3 n = texture(uNrm, vec3(vUVa, vWho.x)).xyz * 2.0 - 1.0; normal = normalize(T * k * n.x - B * k * n.y + normal * n.z); }
        }
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <normal_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // (a coat's hairs shine far less all together than a smooth skin of the same gloss would)
        { float k = anHair ? 0.25 : anWet ? 1.0 : 0.55; reflectedLight.directSpecular *= k; reflectedLight.indirectSpecular *= k; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`)
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, 'vPW'));
    wetPatch(sh as never, shared);
  };
  m.customProgramCacheKey = () => 'animal';
  return m;
}
/** an animal's vertex where its bones put it, turned and set on its place */
const SKIN = /* glsl */ `
  attribute vec4 aPos; attribute vec4 aNrm; attribute vec2 aUv; attribute vec4 aBi; attribute vec4 aBw;
  attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
  uniform highp sampler2D uBones;
  mat4 anBone(float b) { ivec2 t = ivec2(int(b + 0.5) * 3, int(iB.z + 0.5)); vec4 x = texelFetch(uBones, t, 0), y = texelFetch(uBones, t + ivec2(1, 0), 0), z = texelFetch(uBones, t + ivec2(2, 0), 0);
    return transpose(mat4(x, y, z, vec4(0.0, 0.0, 0.0, 1.0))); }
  mat4 anBones() { mat4 m = anBone(aBi.x) * aBw.x; if (aBw.y > 0.0) m += anBone(aBi.y) * aBw.y; if (aBw.z > 0.0) m += anBone(aBi.z) * aBw.z; if (aBw.w > 0.0) m += anBone(aBi.w) * aBw.w; return m; }
  vec3 anTurn(vec3 v, float c, float s) { return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }
  // (a led horse wears its halter alone: the rest of the tack drawn as nothing)
  float anWorn() { return aPos.w > 3.5 && aPos.w != 6.0 && iC.y < 1.5 ? 0.0 : 1.0; }
  vec3 anPlace(mat4 m, float c, float s) { return iA.xyz + anTurn((m * vec4(aPos.xyz * 0.0001, 1.0)).xyz, c, s) * iA.w * iB.w * anWorn(); }`;

/** its shadow: the model laid flat on the ground along the sun's rays, as the street's people's are (src/npc/materials.ts):
 *  no shadow map, none of the sun's kept cascades drawn again */
function shadeMaterial(shared: SharedUniforms, u: Record<string, { value: unknown }>, sun: { value: THREE.Vector3 }): THREE.ShadowMaterial {
  const m = castMaterial(); m.side = THREE.DoubleSide;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uSun: sun, uNight: shared.uNight });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform vec3 uSun;\n${SKIN}`).replace('#include <begin_vertex>', `
      vec3 transformed = anPlace(anBones(), cos(iB.x), sin(iB.x));
      float anGround = iA.y + min(iC.z, 0.0); // (a flying bird's height comes below nought in its third dye)
      vec2 anLean = vec2(floor(iC.w / 2048.0), mod(iC.w, 2048.0)) * 0.001 - 1.0; // (the ground's slope)
      transformed.xz -= uSun.xz / max(uSun.y, 0.24) * max(transformed.y - anGround - dot(transformed.xz - iA.xz, anLean), 0.0); 
      // (over uneven ground a little above it; close to the animal lower than a small dog's paws are thick)
      transformed.y = anGround + dot(transformed.xz - iA.xz, anLean) + 0.012 + 0.028 * smoothstep(0.25, 0.9, length(transformed.xz - iA.xz));`);
    castFragment(sh);
  };
  m.customProgramCacheKey = () => 'animal-shade';
  return m;
}

/** how near a placement file's animals the camera is when they are fetched (m) */
const NEAR = 1500;
interface Draw { mesh: THREE.Mesh; geom: THREE.InstancedBufferGeometry; buf: THREE.InstancedInterleavedBuffer; shade: THREE.Mesh | null }

export class Animals {
  readonly group = new THREE.Group();
  readonly st = { drawn: 0, near: 0, all: 0, reach: 0, ms: 0, tris: 0, draws: 0, frames: 0, levels: [0, 0, 0, 0] };
  enabled = true;
  /** once the pack and pictures are in */
  ready: Promise<void> | null = null;
  readonly names: string[] = [];
  pack: Pack | null = null;
  /** who rides and leads the horses (src/animals/riders.ts), once one is ridden or led */
  people: HorsePeople | null = null;
  private asked = false;
  private readonly sun = { value: new THREE.Vector3(0.4, 0.8, 0.3) };
  private worker: Worker | null = null;
  private draws: Draw[] = [];
  private buf: ArrayBuffer | null = null;
  private tex: THREE.DataTexture | null = null;
  private readonly u: Record<string, { value: unknown }> = { uBones: { value: null }, uCol: { value: null }, uNrm: { value: null } };
  private warm: (() => boolean) | null = null;
  private readonly warmGroup = new THREE.Group();
  private readonly recs = new Map<number, AnimalRecord>();
  private nextId = 1;
  private waiting: Float64Array[] = [];
  private owed = 0;
  private asking = 0;
  private readonly org = [0, 0];
  private readonly ask: number[] = [];
  private readonly warned = new Set<string>();
  private readonly m4 = new THREE.Matrix4();
  private readonly size = new THREE.Vector2();

  constructor(private readonly o: AnimalsOptions) {
    this.group.name = 'animals'; this.group.visible = false; this.group.matrixAutoUpdate = false; this.warmGroup.name = 'animals_warm';
  }
  /** the placement files listed in index.json, if there are any */
  async placements(): Promise<void> {
    if (this.o.q.animals <= 0) return;
    const get = async (f: string) => { const r = await fetch(`${this.o.root}/animals/${f}`); return r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null; };
    const ix = (await get('index.json').catch(() => null)) as { files?: string[] } | null;
    for (const f of ix?.files ?? []) { const d = (await get(f).catch(() => null)) as { animals?: AnimalRecord[] } | null; if (d?.animals?.length) { const a = d.animals; this.far.push({ x0: Math.min(...a.map((r) => r.x)), x1: Math.max(...a.map((r) => r.x)), y0: Math.min(...a.map((r) => r.y)), y1: Math.max(...a.map((r) => r.y)), recs: a }); } else console.warn(`animals: ${f} could not be read`); }
  }
  /** the placement files not come near yet: each added (and with the first, the pack and the worker fetched) once the
   *  camera is within NEAR of its animals */
  private readonly far: { x0: number; x1: number; y0: number; y1: number; recs: AnimalRecord[] }[] = [];
  private approach(x: number, y: number): void {
    for (let i = this.far.length - 1; i >= 0; i--) { const f = this.far[i]; if (Math.max(f.x0 - x, x - f.x1, f.y0 - y, y - f.y1) < NEAR) { this.far.splice(i, 1); this.add(f.recs); } }
  }
  /** put animals in the world; `remove` takes them out again */
  add(records: AnimalRecord[]): { remove: () => void; ids: number[] } {
    if (this.o.q.animals <= 0 || !records.length) return { remove: () => {}, ids: [] };
    const ids = records.map((r) => { const id = this.nextId++; this.recs.set(id, r); return id; });
    this.ready ??= this.boot();
    if (!this.asked && this.o.q.animalRiders > 0 && records.some((r) => r.rider || r.handler || r.do === 'led')) {
      this.asked = true;
      void Promise.all([import('./riders'), this.ready]).then(async ([m]) => {
        const p = new m.HorsePeople(this.sun.value); await p.load({ q: this.o.q, shared: this.o.shared, layer: this.o.layer, root: this.o.root, scene: this.o.scene, street: this.o.street?.() }); this.people = p; this.tell({ type: 'people', v: p.tell });
      }).catch((e: unknown) => console.error('horse riders:', e));
    }
    void this.ready.then(() => { const out = ids.filter((id) => this.recs.has(id)).map((id) => this.record(id, this.recs.get(id)!)).filter((x) => !!x); this.tell({ type: 'add', recs: out }); }).catch((e: unknown) => console.error('animals:', e));
    return { ids, remove: () => { for (const id of ids) { if (this.watched?.data.length) this.gone.set(id, this.recs.get(id)?.kind ?? ''); this.recs.delete(id); } void this.ready!.then(() => this.tell({ type: 'remove', ids })); } };
  }
  private record(id: number, r: AnimalRecord): Float64Array | null {
    const p = this.pack!, say = (s: string) => { if (!this.warned.has(s)) { this.warned.add(s); console.warn(`animals: ${s}`); } };
    const of = this.names.filter((n) => p.models[n].kind === r.kind && !n.endsWith('_fly'));
    if (!of.length) { say(`no ${r.kind} yet`); return null; }
    let name = of.find((n) => r.coat !== undefined && r.coat in p.models[n].layers);
    if (!name) { if (r.coat) say(`no ${r.kind} with the coat ${r.coat} yet`); name = of[0]; }
    const m = p.models[name], coat = r.coat && r.coat in m.layers ? r.coat : m.coat, fly = this.names.indexOf(`${name}_fly`);
    const yaw = Math.PI - ((r.heading ?? 0) * Math.PI) / 180, hair = HAIR[coat] ?? '#1d1512', a = Array.isArray(r.area) ? r.area : [], path = r.path ?? [];
    const rad = r.do === 'tethered' ? r.tether ?? 4 : r.area && !Array.isArray(r.area) ? r.area.r : 0, tack = r.rider || r.tack === 'saddle' ? 2 : r.tack === 'halter' || r.do === 'led' ? 1 : 0;
    return Float64Array.from([id, this.names.indexOf(name), fly, m.layers[coat], Math.max(0, TASKS.indexOf(r.do ?? 'stand')), r.x, -r.y, yaw, (r.size ?? 1) * (m.scale ?? 1), rgb(r.tail ?? hair), rgb(r.mane ?? hair), rgb(FEATHER[coat] ?? hair), tack, rgb(r.cloth ?? '#e0ad1c'),
      r.rider ? 1 : 0, r.handler ?? r.do === 'led' ? 1 : 0, rad, LOOPS.indexOf(r.loop ?? 'back'), GAITS.indexOf(r.gait ?? 'walk'), a.length, path.length, ...[...a, ...path].flatMap(([x, y]) => [x, -y])]);
  }
  /** the marks their feet leave asked for (src/shore/touch.ts Touchers; Quality.shorePrints), once their worker is up */
  private touchers: ((post: (m: TouchAsk, t: Transferable[]) => void) => void) | null = null;
  touch(join: (post: (m: TouchAsk, t: Transferable[]) => void) => void): void {
    this.touchers = join;
    if (this.worker) join((m, t) => this.tell(m, t));
  }

  /** the areas that notice animals (src/game/kit/areas.ts packAreas; the worker looks ten times a second, at those near enough to be moved), and
   *  who is told: an area's number, in or out, the animal's. None: nothing is looked at */
  private watched: { data: Float64Array; f: (area: number, inside: boolean, animal: number, kind: string) => void } | null = null;
  /** what those were that were taken away since anybody was last told */
  private readonly gone = new Map<number, string>();
  areas(data: Float64Array, f: (area: number, inside: boolean, animal: number, kind: string) => void): void {
    if (!data.length && !this.watched) return;
    this.watched = { data, f };
    if (this.worker) this.tell({ type: 'areas', data });
  }

  private tell(m: AnimalRequest, t: Transferable[] = []): void { this.worker!.postMessage(m, t); }

  private async boot(): Promise<void> {
    const { q, renderer, shared } = this.o, root = `${this.o.root}/animals`;
    const [pack, bin] = await Promise.all([fetch(`${root}/animals.json`).then((r) => r.json() as Promise<Pack>), fetch(`${root}/animals.bin`).then((r) => r.arrayBuffer())]);
    this.pack = pack; this.names.push(...Object.keys(pack.models));
    // (the finest pictures left out on the lower presets, and the finest shapes with them: a level's picture is laid out for
    // its own shape and fits no other)
    const first = q.animalTex, urls: string[] = [];
    for (let n = first; n < LEVELS; n++) urls.push(`${root}/animals_${n}c.ktx2`, `${root}/animals_${n}n.ktx2`);
    const pics = await loadKtx2(renderer, urls, { color: urls.map((_, i) => i % 2 === 0), aniso: 4 });
    memory.add('animals', pics.gpuBytes);
    const cap = q.animals, tex = this.tex = new THREE.DataTexture(new Float32Array(ROW * cap * 4), ROW, cap, THREE.RGBAFormat, THREE.FloatType);
    tex.needsUpdate = true; this.u.uBones.value = tex;
    let bytes = ROW * cap * 16;
    const mats: THREE.MeshStandardMaterial[] = [], cast = q.animalShadow > 0 ? shadeMaterial(shared, this.u, this.sun) : null;
    for (let n = 0; n < LEVELS; n++) mats.push(material(shared, { uBones: this.u.uBones, uCol: { value: pics.textures[Math.max(0, n - first) * 2] }, uNrm: { value: pics.textures[Math.max(0, n - first) * 2 + 1] } }, pack.hair, pack.tack));
    mats.forEach((m) => { m.side = THREE.DoubleSide; });
    const geometry = (l: PackModel['levels'][0], n: number): [THREE.InstancedBufferGeometry, THREE.InstancedInterleavedBuffer] => {
      const g = new THREE.InstancedBufferGeometry(), at = (a: typeof Int16Array | typeof Int8Array | typeof Uint16Array | typeof Uint8Array, k: number) => new THREE.InterleavedBuffer(new a(bin, l.v, (l.nv * 24) / a.BYTES_PER_ELEMENT), 24 / a.BYTES_PER_ELEMENT) as THREE.InterleavedBuffer & { k?: typeof k };
      g.setAttribute('aPos', new THREE.InterleavedBufferAttribute(at(Int16Array, 0), 4, 0, false));
      g.setAttribute('aNrm', new THREE.InterleavedBufferAttribute(at(Int8Array, 0), 4, 8, true));
      g.setAttribute('aUv', new THREE.InterleavedBufferAttribute(at(Uint16Array, 0), 2, 6, true));
      g.setAttribute('aBi', new THREE.InterleavedBufferAttribute(at(Uint8Array, 0), 4, 16, false));
      g.setAttribute('aBw', new THREE.InterleavedBufferAttribute(at(Uint8Array, 0), 4, 20, true));
      // (three asks for these two: a triangle's worth, never read)
      g.setAttribute('position', g.getAttribute('aPos')); g.setAttribute('normal', g.getAttribute('aNrm'));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, l.i, l.ni), 1));
      const b = new THREE.InstancedInterleavedBuffer(new Float32Array(n * INST), INST); b.setUsage(THREE.DynamicDrawUsage);
      ['iA', 'iB', 'iC'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4)));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); g.instanceCount = 0;
      return [g, b];
    };
    const lay = (name: string, l: PackModel['levels'][0], n: number, low: PackModel['levels'][0]) => {
      const [g, b] = geometry(l, cap), mesh = new THREE.Mesh(g, mats[n]);
      mesh.name = `animal_${name}_${n}`; mesh.frustumCulled = false; mesh.visible = false; mesh.raycast = () => {};
      mesh.receiveShadow = true; mesh.layers.set(this.o.layer);
      this.group.add(mesh); bytes += cap * INST * 4;
      // (its shadow: the third level's shape laid on the ground along the sun, over the same animals)
      let shade: THREE.Mesh | null = null;
      if (cast && n < q.animalShadow) {
        const c = geometry(low, 0)[0]; ['iA', 'iB', 'iC'].forEach((k) => c.setAttribute(k, g.getAttribute(k)));
        shade = new THREE.Mesh(c, cast); shade.name = `animal_shade_${name}_${n}`; shade.frustumCulled = false; shade.visible = false; shade.raycast = () => {}; shade.renderOrder = 19; shade.layers.set(this.o.layer); this.group.add(shade);
      }
      this.draws.push({ mesh, geom: g, buf: b, shade });
    };
    for (const name of this.names) pack.models[name].levels.forEach((_, n, a) => lay(name, a[Math.max(first, n)], n, a[Math.max(2, n)]));
    // (the tack's lists come after the models': a set for each horse that has its own)
    for (const name of this.names) pack.models[name].tack?.forEach((_, n, a) => lay(`tack_${name}`, a[Math.max(first, n)], n, a[Math.max(2, n)]));
    memory.add('animals', bytes + bin.byteLength);
    const w = this.worker = new Worker(new URL('../workers/animals.worker.ts', import.meta.url), { type: 'module', name: 'animals' });
    w.onmessage = (ev: MessageEvent<AnimalReply>) => this.heard(ev.data);
    this.tell({ type: 'start', cap, reach: q.animalReach, bias: q.animalDetail, x0: this.o.detail[0], z0: -this.o.detail[3], models: this.names.map((n) => {
      const m = pack.models[n]; return { kind: m.kindId, nb: m.head.length, f: Float32Array.from([...m.head.flatMap((h, i) => [...h, ...m.tail[i]]), m.belly, Math.max(...m.size), Math.min(...Object.values(m.layers)), ...m.parent]), ...(m.ride ? { ride: Float32Array.from([...m.ride.seat, ...m.ride.lead]) } : {}) };
    }) });
    this.touchers?.((m, t) => this.tell(m, t));
    if (this.watched) this.tell({ type: 'areas', data: this.watched.data });
    this.buf = new ArrayBuffer(Math.ceil(wordsFor(cap, this.names.length) / 2) * 8);
    this.o.scene.add(this.group, this.warmGroup);
    this.warm = warmPrograms(this.warmGroup, mats.map((m, n) => { const [g] = geometry({ ...pack.models[this.names[0]].levels[3], ni: 3 }, 1); g.instanceCount = 1; const x = new THREE.Mesh(g, m); x.name = `animal_${n}`; x.receiveShadow = true; x.layers.set(this.o.layer); return x; }).concat(cast ? [(() => { const [g] = geometry({ ...pack.models[this.names[0]].levels[3], ni: 3 }, 1); g.instanceCount = 1; const x = new THREE.Mesh(g, cast); x.name = 'animal_shade'; x.layers.set(this.o.layer); return x as unknown as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>; })()] : []));
  }
  /** the ground was changed somewhere: its heights asked for again, at most once a second */
  groundMoved(): void { this.moved = true; }
  private moved = false;
  private movedAt = 0;
  /** every animal at one level (the playground's `level`) */
  hold(level: number): void { void this.ready?.then(() => this.tell({ type: 'hold', level })); }
  freeze(on: boolean): void { void this.ready?.then(() => this.tell({ type: 'freeze', on })); }

  private heard(r: AnimalReply): void {
    if (r.type === 'came') { for (let k = 0; k < r.v.length; k += 3) { const id = r.v[k + 2], kind = this.recs.get(id)?.kind ?? this.gone.get(id) ?? ''; this.watched?.f(r.v[k], r.v[k + 1] === 1, id, kind); } this.gone.clear(); return; }
    if (r.type === 'error') { console.error('animals worker:', r.message); this.enabled = false; this.group.visible = false; return; }
    const f = new Float32Array(r.buf), d = new Float64Array(r.buf, 0, 2), h = OUT_AT, st = this.st;
    st.drawn = f[h]; st.near = f[h + 1]; st.all = f[h + 2]; st.reach = f[h + 3]; st.ms = r.ms; st.frames++; st.tris = st.draws = 0; st.levels.fill(0);
    const asks = f[h + 4], nl = f[h + 5], counts = h + HEAD; let at = counts + nl + PEOPLE_COUNTS;
    for (let k = 0; k < nl; k++) {
      const n = f[counts + k], w = this.draws[k];
      if (w) {
        w.geom.instanceCount = n; w.mesh.visible = n > 0; if (w.shade) { (w.shade.geometry as THREE.InstancedBufferGeometry).instanceCount = n; w.shade.visible = n > 0; if (n) st.draws++; }
        if (n) { (w.buf.array as Float32Array).set(f.subarray(at, at + n * INST)); w.buf.clearUpdateRanges(); w.buf.addUpdateRange(0, n * INST); w.buf.needsUpdate = true; st.draws++; st.tris += (n * w.geom.index!.count) / 3; st.levels[k % LEVELS] += n; }
      }
      at += n * INST;
    }
    for (let k = 0; k < asks * 2; k++) this.ask.push(f[at + k]);
    at += asks * 2; this.org[0] = d[0]; this.org[1] = d[1];
    // (the people's records and ropes are passed over until they can be drawn: there are none before they are)
    if (this.people) at = this.people.put(f, counts + nl, at, f[h + 6]);
    const t = this.tex!, n = st.drawn * ROW * 4;
    if (n) { (t.image.data as unknown as Float32Array).set(f.subarray(at, at + n)); t.needsUpdate = true; }
    if (this.group.matrix.elements[12] !== d[0] || this.group.matrix.elements[14] !== d[1]) { this.group.matrix.makeTranslation(d[0], 0, d[1]); this.group.matrixWorldNeedsUpdate = true; }
    this.buf = r.buf;
  }

  /** the place the lists are about (three's x, z) */
  get origin(): readonly number[] { return this.org; }

  /** `dt` the game's seconds since the last frame; `agl` the camera over the ground */
  update(camera: THREE.PerspectiveCamera, dt: number, agl: number): void {
    if (this.far.length) this.approach(camera.position.x, -camera.position.z);
    if (!this.worker) return;
    if (this.warm?.()) { this.warm = null; this.o.scene.remove(this.warmGroup); }
    const on = this.enabled && agl < this.o.q.animalReach;
    this.sun.value.copy(this.o.sun()); this.people?.update(on, this.group.matrix);
    this.group.visible = on && !this.warm; this.owed = Math.min(this.owed + dt, 0.1);
    if (this.ask.length) {
      const n = Math.min(this.ask.length / 2, CORNERS), v = new Float32Array(n * 3), [x0, , , y1] = this.o.detail;
      for (let k = 0; k < n; k++) { const i = this.ask[k * 2], j = this.ask[k * 2 + 1]; v[k * 3] = i; v[k * 3 + 1] = j; v[k * 3 + 2] = this.o.ground(x0 + i * CORNER, y1 - j * CORNER); }
      this.ask.splice(0, n * 2); this.tell({ type: 'corners', v }, [v.buffer]);
    }
    // (none near: asked a few times a second, not a frame)
    const now = performance.now();
    if (!this.buf || !on || (!this.st.near && now - this.asking < 100)) return;
    this.asking = now;
    if (this.moved && now - this.movedAt > 1000) { this.moved = false; this.movedAt = now; this.tell({ type: 'ground' }); }
    const buf = this.buf, d = new Float64Array(buf, 0, IN), p = camera.position;
    d[0] = p.x; d[1] = p.y; d[2] = p.z; d[3] = this.owed; this.owed = 0;
    d[4] = this.o.renderer.getDrawingBufferSize(this.size).y * 0.5 * camera.projectionMatrix.elements[5];
    d[5] = Math.round(p.x / 64) * 64; d[6] = Math.round(p.z / 64) * 64;
    // (the view a little wide: the lists are drawn a frame or two after they are asked for)
    this.m4.copy(camera.matrixWorldInverse); const v = this.m4.elements; v[12] = v[13] = v[14] = 0;
    this.m4.premultiply(camera.projectionMatrix);
    for (let k = 0; k < 16; k++) d[7 + k] = v[k] * (k % 4 < 2 ? 0.85 : 1);
    this.buf = null; this.tell({ type: 'frame', buf }, [buf]);
  }
}
