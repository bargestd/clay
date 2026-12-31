// The hand-built models made ready to draw by the Rust kernel (wasm/accra-gen/src/landmark.rs), in the generation
// workers, on the bars' playground and in the parity check: what src/gen/landmark.ts makes in TypeScript, bit for bit
// (tools/hero/landmark_parity.mjs). Here is what cannot go over: the file's JSON and its names (landmarkScene), laid out
// as the tables of numbers one call a model takes, and the finished meshes copied out of the kernel's memory, once.
import genWasmUrl from '../wasm/pkg/accra_gen_bg.wasm?url';
import { GroundTerrain, Landmark, wasm_memory } from '../wasm/pkg/accra_gen.js';
import { fractureKernel, initFractureKernel } from '../destruct/kernel';
import { isBar } from '../surface/bar';
import { TH_COURSE } from '../surface/thatchSize';
import { buildLandmark as buildInTs, landmarkScene, standing, uvRule, type LandmarkInstances, type LandmarkMesh, type LandmarkPart, type Look, type Obj, type Prim, isLedge } from './landmark';
import type { TerrainSampler } from './terrainSampler';

let inTs = false;
/** ?landmark=ts: the TypeScript's models, for the A/B until it has been benched */
export function setLandmarkTs(on: boolean): void { inTs = on; }

/** the kernel for a page that has no generation worker's (which loads it before its first job) */
export const initLandmarks = (): Promise<void> => initFractureKernel(genWasmUrl);

/** The model in `glb`, set at `anchor` (local metres, x east and y north) on the terrain, or on level ground at this
 *  height. `ground`: where the model's own ground level is taken, in metres from the anchor. `lamps`: its own lamps'
 *  light worked into it (lamplight.rs `LAMP`, rows in the scene; the TypeScript has none of it), `off` how far from
 *  true between two corners, of 1. How the names in Blender
 *  set a part on the ground: src/gen/landmark.ts buildLandmark. */
export function buildLandmark(glb: ArrayBuffer, anchor: [number, number], ground: [number, number], terrain: TerrainSampler | number, lamps?: Float32Array | null, off = 0.06): LandmarkMesh {
  const level = typeof terrain === 'number' ? terrain : null, t = typeof terrain === 'number' ? null : terrain.k as unknown as GroundTerrain;
  // (the ground in the page's own small module, where the generation kernel would not load: not this kernel's to read)
  if (inTs || !fractureKernel() || (t && !(t instanceof GroundTerrain))) return buildInTs(glb, anchor, ground, level === null ? terrain as TerrainSampler : { heightAt: () => level } as unknown as TerrainSampler);
  const t0 = performance.now(), { parts, shapes, binAt, at, copies } = landmarkScene(glb);

  // ---- the tables (landmark.rs OBJ, PRIM, SHAPE): an object after its parent, only those something hangs on
  const objs: number[] = [], prims: number[] = [], rows: number[] = [], mid: number[] = [], known = new Map<Obj, number>(), groups = new Map<string, number>();
  const obj = (o: Obj): number => {
    if (!o.parent) return -1;
    let k = known.get(o);
    if (k === undefined) {
      const p = obj(o.parent), T = o.t, R = o.r, S = o.s;
      known.set(o, k = known.size);
      objs.push(p, T ? T[0] : 0, T ? T[1] : 0, T ? T[2] : 0, R ? R[0] : 0, R ? R[1] : 0, R ? R[2] : 0, R ? R[3] : 1, S ? S[0] : 1, S ? S[1] : 1, S ? S[2] : 1);
    }
    return k;
  };
  const four = new Uint8Array(4), word32 = new Int32Array(four.buffer);
  const word = (a: number, b: number, c: number, d: number): number => { four[0] = a; four[1] = b; four[2] = c; four[3] = d; return word32[0]; };
  /** `as`: the look its texture coordinates are had by (a repeated part's are worked out where it stands, in the vertex
   *  shader, but for the beach bars' own: src/render/heroMaterial.ts INSTANCED_WORLD) */
  const prim = (p: Prim, kind: number, as: Look | undefined, drape: boolean, group: number): number => {
    const A = p.def.attributes, how = uvRule(as);
    if (A.NORMAL === undefined) throw new Error('glTF: a primitive has no normals');
    const pos = at(A.POSITION, 'VEC3', true), nrm = at(A.NORMAL, 'VEC3', true), uv = how & 1 && A.TEXCOORD_0 !== undefined ? at(A.TEXCOORD_0, 'VEC2', true) : null;
    if (nrm.count !== pos.count) throw new Error('glTF: positions and normals differ in count');
    const idx = p.def.indices !== undefined ? at(p.def.indices, 'SCALAR', false) : null, { rgb, a, e } = p.look;
    prims.push(obj(p.obj), kind, pos.at - binAt, nrm.at - binAt, uv ? uv.at - binAt : -1, pos.count, idx ? idx.at - binAt : -1, idx ? idx.count : 0, idx ? idx.bytes : 0,
      word(rgb[0], rgb[1], rgb[2], a), word(e[0], e[1], e[2], e[3]), (drape ? 1 : 0) | (how & 6), group);
    return how;
  };
  let thatch = false, bar = false;
  for (const p of parts) {
    let g = 0;
    // (a group named mid*: a building on a steep slope, its walls run deep, stands on the mean ground under it)
    if (p.group) { g = groups.get(p.group) ?? 0; if (!g) { groups.set(p.group, g = groups.size + 1); mid.push(p.group.startsWith('mid') ? 1 : 0); } }
    if (prim(p, p.look.glass ? 1 : p.look.clear ? 2 : 0, p.look, p.drape, g) & 4 || isLedge(p.look)) thatch = true;
    if (!p.look.glass && !p.look.clear && isBar(p.look.a)) bar = true;
  }
  const stands = shapes.map((ps) => {
    const s = ps[0], how = standing(s.obj), first = prims.length / 13;
    for (const p of ps) { const own = isBar(p.look.a) && !p.look.glass; if (own) bar = true; if (isLedge(p.look)) thatch = true; prim(p, 0, own ? p.look : undefined, false, 0); }
    const list = (name: string, type: string): number => (s.trs[name] !== undefined ? at(s.trs[name], type, true).at - binAt : -1);
    rows.push(first, ps.length, obj(s.obj), list('TRANSLATION', 'VEC3'), list('ROTATION', 'VEC4'), list('SCALE', 'VEC3'), copies(s), (how.perch ? 1 : 0) | (how.onTerrain ? 2 : 0));
    return { glass: s.look.glass, near: how.near && !s.look.glass };
  });

  // ---- the call, and what it made
  const args = [new Uint8Array(glb, binAt), Float64Array.from(objs), Int32Array.from(prims), Int32Array.from(rows), Uint8Array.from(mid),
    Float64Array.of(anchor[0], anchor[1], ground[0], ground[1], TH_COURSE)] as const;
  const built = t ? Landmark.on(...args, t) : Landmark.level(...args, level!);
  try {
    if (lamps?.length) built.lamps(lamps, off);
    // (the memory as it is after the last call, which may have grown it)
    const o = built.info(), mem = (wasm_memory() as WebAssembly.Memory).buffer as ArrayBuffer;
    const part = (k: number, glass: boolean): LandmarkPart => {
      const n = o[k], p: LandmarkPart = { positions: new Float32Array(mem, o[k + 1], n * 3).slice(), normals: new Float32Array(mem, o[k + 2], n * 3).slice(), uvs: new Float32Array(mem, o[k + 3], n * 2).slice(),
        colors: new Uint8Array(mem, o[k + 4], n * 4).slice(), extra: new Uint8Array(mem, o[k + 5], n * 4).slice(), sphere: [o[k + 6], o[k + 7], o[k + 8], o[k + 9]] };
      if (glass) p.frame = new Uint8Array(n * 4);
      return p;
    };
    const instanced = stands.map(({ glass, near }, i): LandmarkInstances => {
      const k = 32 + i * 16, count = o[k + 10];
      return { glass, near, shape: part(k, glass), matrices: new Float32Array(mem, o[k + 11], count * 16).slice(), count, sphere: [o[k + 12], o[k + 13], o[k + 14], o[k + 15]] };
    });
    return { opaque: o[2] ? part(2, false) : null, glass: o[12] ? part(12, true) : null, clear: o[22] ? part(22, false) : null, instanced, g0: o[0], tris: o[1],
      genMs: performance.now() - t0, thatch, bar };
  } finally { built.free(); }
}
