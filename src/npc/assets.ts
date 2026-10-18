// The street-life models (tools/npc/pack_models.py -> public/data/v1/npc): vehicles, people with their rig and clips,
// the dog. One geometry per model per level of detail, made once here and instanced by src/npc/life.ts; the far
// vehicles of every model share one geometry and one draw. With the near level (lifeDetail 2 and up) come its two
// textures, and only then: the vehicles' atlas (lamp lenses, grilles, number plates) and the people's faces.
import * as THREE from 'three';
import { MAX_VARIANT, MODELS, N_MODEL } from './layout';

/** clips, in the simulation's order (wasm/accra-sim/src/ped.rs C_*, tools/npc/pack_models.py CLIPS) */
export const N_CLIP = 20;

interface LodRec { nv: number; ni?: number; nt?: number; v: number; i: number }
interface VehiclesJson {
  vertex: number;
  /** the near level's vertex size (with the atlas coordinate) and its atlas */
  vertex0?: number; atlas?: { file: string };
  /** `wheels`: for the near and the middle level, the axles' x, the wheel's radius, the front wheels' centre from the
   *  middle and whether they steer (tools/npc/pack_models.py) */
  models: { name: string; len?: number; wid?: number; hgt?: number; lods: LodRec[]; wheels?: ({ axles: number[]; r: number; track: number; steer: number } | null)[] }[];
}
/** the sheets of painted faces (tools/npc/people/faces.py): cells of `px`, men's, women's, boys', girls'; the skin they
 *  are painted in (linear); how a cell is laid round the head (the angle it reaches each way, how much closer its
 *  columns are at the front, the heights of its top and bottom edge); the second sheet (the surface's direction, and
 *  how matt it is as a fraction of `gloss`) */
export interface FaceSheet { file: string; forms?: string; cols: number; rows: number; px: number; men: number; women: number; ref: number[]; thMax: number; warp: number; yTop: number; yBot: number;
  gloss?: number }
interface PeopleJson {
  vertex: number; childUnit?: number; nb: number; bones: { name: string; head: number[] }[]; frames: number; anim: number;
  faces?: FaceSheet;
  /** cropped hair as the shader paints it: ten numbers a style (tools/npc/people/hair.py CROPS), men's eight then women's */
  crops?: number[][];
  variants: { name: string; female: boolean; walk: number; lods: LodRec[]; load: string | null; closed?: string;
    dress?: boolean; skirt?: boolean; suit?: boolean; formal?: boolean; sport?: boolean; print?: boolean;
    /** Kobina's Sketchfab people (tools/npc/people/lowpoly.py): a body of its own (no child of it, no build), the
     *  skeleton whose clips it plays, how far its stride carries it against the rig's, worn at the beach only */
    own?: boolean; skel?: number; stride?: number; beach?: boolean }[];
  /** the skeletons the clips are baked for, side by side in each frame's row (the rig's first) */
  skeletons?: number;
  /** metres to one step of a Sketchfab person's hairstyle vertex's place from the head's centre (in aChild) */
  hairUnit?: number;
  /** and of a Sketchfab dress's skirt's drop from the waist */
  skirtUnit?: number;
  /** the file the close levels are in */
  closeFile?: string;
  /** the Sketchfab heads' landmarks, the man's and the woman's (lowpoly.landmarks: six vec4s each), which the face
   *  library's shapes are laid out from (src/npc/headMorph.ts) */
  heads?: { m: number[]; f: number[] };
  dog: { lods: LodRec[]; parts: Record<string, number>; pivots: Record<string, number[]> };
  clips: { name: string; row: number; len: number; stride: number }[];
}

export interface VehicleWheels { axle: Float32Array; wheel: Float32Array }
export interface VehicleModels {
  /** per model: near and middle geometry (null where the preset does not draw that level or the model is missing) */
  near: (THREE.BufferGeometry | null)[];
  mid: (THREE.BufferGeometry | null)[];
  /** every model's far level in one geometry: `aModel` says whose a vertex is */
  far: THREE.BufferGeometry;
  /** length, width and wheel radius per model (for the simulation) and half length, half width, height (for the shaders) */
  sizes: Float32Array;
  /** the wheels of the near level and of the middle one, for the programs that turn them: per model the axles' x (four
   *  floats), then radius, the front wheels' centre from the middle, whether they steer (four floats) */
  wheels: VehicleWheels[];
  half: Float32Array; halfW: Float32Array; height: Float32Array;
  /** lamp lenses, grilles and number plates for the near level (null where the preset has no near level) */
  atlas: THREE.Texture | null;
  bytes: number; download: number;
}
/** what the people's shaders need beyond the models: the sheet of faces (the texture on the presets that draw it, and
 *  within how many metres: the paint fades out just short of that) and at which level it is drawn (0 the near one; 1 on
 *  the preset whose nearest level is the middle one), the cropped hairstyles, and whether prints are drawn */
export interface PeopleLook {
  /** frames of clips a skeleton has (a record's clip row is the frame plus this times its skeleton) */
  frames: number;
  /** metres to a step of a Sketchfab hairstyle's place from the head's centre (0: none in the pack) */
  hairUnit: number;
  /** and of a Sketchfab skirt's drop from the waist */
  skirtUnit: number;
  sheet: FaceSheet | null; faces: THREE.Texture | null; forms: THREE.Texture | null; faceFar: number; faceLevel: number; crops: number[][]; prints: boolean;
  /** metres to one step of a vertex's aChild (where it moves to on a child) */
  childUnit: number;
  /** the Sketchfab heads' landmarks (null: no shapes, Quality.faceShapes 0, or a pack without them) */
  heads: { m: number[]; f: number[] } | null;
  /** and their fine grooves drawn per pixel (Quality.faceShapes 2) */
  grooves: boolean }

export interface PeopleModels {
  /** [variant][level]; level 0 only where the preset draws it */
  lods: (THREE.BufferGeometry | null)[][];
  /** [variant][level]: the hair's layers' triangles (src/npc/hairShell.ts) at the close level, the only one that has
   *  them: the near level's hair's triangles over the near level's vertices; null where there are none or none are drawn */
  shells: (THREE.InstancedBufferGeometry | null)[][];
  dog: THREE.BufferGeometry[];
  dogParts: Record<string, number>; dogPivots: Record<string, number[]>;
  anim: THREE.DataTexture;
  /** row, frames, stride per clip, and per variant woman / walk clip / what it wears / its closed shoe / its stride
   *  against the rig's / its skeleton's first row (VTAB numbers each): the simulation's tables */
  clips: Float32Array; variants: Float32Array;
  /** the variants' names, in the simulation's order */
  names: string[];
  look: PeopleLook;
  bytes: number; download: number;
}

async function bin(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.arrayBuffer();
}
async function json<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return (await r.json()) as T;
}
/** A colour texture with its mipmaps (v runs down, as the packer's coordinates do). `bytes`: what it holds on the GPU.
 *  Null when it cannot be had: the models are then drawn as they are without it. */
async function image(url: string, anisotropy: number, colour = true): Promise<{ tex: THREE.Texture; bytes: number; download: number } | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const blob = await r.blob();
    const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const tex = new THREE.Texture(bmp);
    tex.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.flipY = false;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return { tex, bytes: Math.round((bmp.width * bmp.height * 4 * 4) / 3), download: blob.size };
  } catch (e) {
    console.warn(`street life: ${url} is missing (${e instanceof Error ? e.message : String(e)})`);
    return null;
  }
}

/** 20-byte vertices: position, normal + part, colour + occlusion. The near level's are 24: with the atlas coordinate
 *  (two normalised u16; 0, 0 where the colour is the vertex's own) */
function vehicleGeometry(buf: ArrayBuffer, L: LodRec, model: number, size = 20): { pos: Float32Array; nrm: Int8Array; col: Uint8Array; part: Uint8Array; uv: Uint16Array | null; idx: Uint16Array; model: number } {
  const n = L.nv, u8 = new Uint8Array(buf, L.v, n * size), f32 = new DataView(buf, L.v, n * size);
  const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 3), col = new Uint8Array(n * 4), part = new Uint8Array(n);
  const uv = size >= 24 ? new Uint16Array(n * 2) : null;
  for (let i = 0; i < n; i++) {
    const o = i * size;
    pos[i * 3] = f32.getFloat32(o, true); pos[i * 3 + 1] = f32.getFloat32(o + 4, true); pos[i * 3 + 2] = f32.getFloat32(o + 8, true);
    nrm[i * 3] = (u8[o + 12] << 24) >> 24; nrm[i * 3 + 1] = (u8[o + 13] << 24) >> 24; nrm[i * 3 + 2] = (u8[o + 14] << 24) >> 24;
    part[i] = u8[o + 15];
    col[i * 4] = u8[o + 16]; col[i * 4 + 1] = u8[o + 17]; col[i * 4 + 2] = u8[o + 18]; col[i * 4 + 3] = u8[o + 19];
    if (uv) { uv[i * 2] = f32.getUint16(o + 20, true); uv[i * 2 + 1] = f32.getUint16(o + 22, true); }
  }
  return { pos, nrm, col, part, uv, idx: new Uint16Array(buf.slice(L.i, L.i + (L.ni ?? 0) * 2)), model };
}

function toGeometry(parts: ReturnType<typeof vehicleGeometry>[], radius: number): { geom: THREE.BufferGeometry; bytes: number } {
  let nv = 0, ni = 0;
  for (const p of parts) { nv += p.part.length; ni += p.idx.length; }
  const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), col = new Uint8Array(nv * 4), pm = new Uint8Array(nv * 2);
  const idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
  let v0 = 0, i0 = 0;
  for (const p of parts) {
    pos.set(p.pos, v0 * 3); nrm.set(p.nrm, v0 * 3); col.set(p.col, v0 * 4);
    for (let i = 0; i < p.part.length; i++) { pm[(v0 + i) * 2] = p.part[i]; pm[(v0 + i) * 2 + 1] = p.model; }
    for (let i = 0; i < p.idx.length; i++) idx[i0 + i] = p.idx[i] + v0;
    v0 += p.part.length; i0 += p.idx.length;
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('aPM', new THREE.BufferAttribute(pm, 2));
  // the near level alone: where in the atlas (a model on its own, so the one array is the geometry's)
  const uv = parts.length === 1 ? parts[0].uv : null;
  if (uv) g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
  g.instanceCount = 0;
  return { geom: g, bytes: pos.byteLength + nrm.byteLength + col.byteLength + pm.byteLength + idx.byteLength + (uv?.byteLength ?? 0) };
}

/** `detail`: Quality.lifeDetail (0 = far models only, 1 = with the middle ones, 2 and 3 = with the near ones) */
/** `art`: Quality.lifeArt (the atlas on the near vehicles; without it no texture is fetched and their program is the plain one) */
export async function loadVehicles(root: string, detail: number, art: boolean): Promise<VehicleModels> {
  const [meta, buf, buf0] = await Promise.all([json<VehiclesJson>(root + 'vehicles.json'), bin(root + 'vehicles.bin'),
    detail >= 2 ? bin(root + 'vehicles0.bin') : Promise.resolve(null)]);
  // the atlas only with the level that shows it; anisotropy 4 (plates are read along the side of a queue)
  const atlas = art && buf0 && meta.atlas && (meta.vertex0 ?? 20) >= 24 ? await image(root + meta.atlas.file, 4) : null;
  const near: (THREE.BufferGeometry | null)[] = [], mid: (THREE.BufferGeometry | null)[] = [], far: ReturnType<typeof vehicleGeometry>[] = [];
  const sizes = new Float32Array(N_MODEL * 3), half = new Float32Array(N_MODEL), halfW = new Float32Array(N_MODEL), height = new Float32Array(N_MODEL);
  const wheels: VehicleWheels[] = [0, 1].map(() => ({ axle: new Float32Array(N_MODEL * 4), wheel: new Float32Array(N_MODEL * 4) }));
  let bytes = 0;
  MODELS.forEach((name, m) => {
    const rec = meta.models.find((x) => x.name === name);
    // a model not built yet: the simulation still has it as a road user of a plausible size, and nothing is drawn
    const len = rec?.len ?? 2, wid = rec?.wid ?? 0.8;
    // the packed width takes in the mirrors: the body is narrower
    sizes[m * 3] = len; sizes[m * 3 + 1] = name === 'moto' ? wid : wid * 0.84; sizes[m * 3 + 2] = rec?.wheels?.[0]?.r ?? 0.32;
    half[m] = len / 2; halfW[m] = sizes[m * 3 + 1] / 2; height[m] = rec?.hgt ?? 1.4;
    wheels.forEach((w, level) => {
      const k = rec?.wheels?.[level];
      w.wheel.set([k?.r ?? 0.32, k?.track ?? 0.75, k?.steer ?? 0, 0], m * 4);
      (k?.axles ?? []).slice(0, 4).forEach((x, a) => { w.axle[m * 4 + a] = x; });
    });
    if (!rec || rec.lods.length < 3) { near.push(null); mid.push(null); return; }
    const mk = (b: ArrayBuffer, L: LodRec, size = 20) => { const r = toGeometry([vehicleGeometry(b, L, m, size)], len); bytes += r.bytes; return r.geom; };
    near.push(buf0 ? mk(buf0, rec.lods[0], meta.vertex0 ?? meta.vertex) : null);
    mid.push(detail >= 1 ? mk(buf, rec.lods[1]) : null);
    far.push(vehicleGeometry(buf, rec.lods[2], m));
  });
  const f = toGeometry(far, 8);
  return { near, mid, far: f.geom, sizes, half, halfW, height, wheels, atlas: atlas?.tex ?? null, bytes: bytes + f.bytes + (atlas?.bytes ?? 0),
    download: buf.byteLength + (buf0?.byteLength ?? 0) + (atlas?.download ?? 0) };
}

/** `stride`-byte vertices: position, normal + region, bones, weights, occlusion, optional-part bits, the hairstyles it is
 *  part of; and from byte 28 (the people's 32-byte vertices) where the vertex moves to on a child, three signed bytes */
function personGeometry(buf: ArrayBuffer, L: LodRec, stride = 28): { geom: THREE.BufferGeometry; bytes: number } {
  const n = L.nv, u8 = new Uint8Array(buf, L.v, n * stride), dv = new DataView(buf, L.v, n * stride);
  const child = stride >= 32 ? new Int8Array(n * 3) : null;
  const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), ra = new Uint8Array(n * 4);
  const hair = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * stride;
    pos[i * 3] = dv.getFloat32(o, true); pos[i * 3 + 1] = dv.getFloat32(o + 4, true); pos[i * 3 + 2] = dv.getFloat32(o + 8, true);
    for (let k = 0; k < 3; k++) nrm[i * 3 + k] = (u8[o + 12 + k] << 24) >> 24;
    ra[i * 4] = u8[o + 15];
    for (let k = 0; k < 4; k++) { si[i * 4 + k] = u8[o + 16 + k]; sw[i * 4 + k] = u8[o + 20 + k]; }
    ra[i * 4 + 1] = u8[o + 24]; ra[i * 4 + 2] = u8[o + 25];
    // (the spare byte: how much of a Sketchfab hairstyle the hair library resizes)
    if (stride >= 32) ra[i * 4 + 3] = u8[o + 31];
    hair[i] = dv.getUint16(o + 26, true);
    if (child) for (let k = 0; k < 3; k++) child[i * 3 + k] = (u8[o + 28 + k] << 24) >> 24;
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
  g.setAttribute('aSI', new THREE.BufferAttribute(si, 4));
  g.setAttribute('aSW', new THREE.BufferAttribute(sw, 4, true));
  g.setAttribute('aRA', new THREE.BufferAttribute(ra, 4));
  g.setAttribute('aHair', new THREE.BufferAttribute(hair, 1));
  if (child) g.setAttribute('aChild', new THREE.BufferAttribute(child, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(L.i, L.i + (L.nt ?? 0) * 6)), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.3);
  g.instanceCount = 0;
  return { geom: g, bytes: pos.byteLength + nrm.byteLength + si.byteLength * 2 + ra.byteLength + hair.byteLength + (child?.byteLength ?? 0) + (L.nt ?? 0) * 6 };
}

/** a person's hair's triangles alone (a Sketchfab hairstyle's or beard's: region HAIR, and a style's bit or a beard's
 *  kind), over the person's own vertices: the hair's layers draw them (src/npc/hairShell.ts) */
function shellGeometry(g: THREE.BufferGeometry): THREE.InstancedBufferGeometry | null {
  const ra = g.attributes.aRA.array as Uint8Array, hair = g.attributes.aHair.array as Uint16Array, idx = g.index!.array as Uint16Array;
  const own = (i: number) => {
    const kind = (hair[i] >> 8) & 127;
    return ra[i * 4] === HAIR_REGION && hair[i] >= 0x8000 && ((hair[i] & 255) > 0 || (kind >= 6 && kind <= 8));
  };
  const out: number[] = [];
  for (let t = 0; t < idx.length; t += 3) if (own(idx[t]) && own(idx[t + 1]) && own(idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
  if (!out.length) return null;
  const s = new THREE.InstancedBufferGeometry();
  for (const k in g.attributes) s.setAttribute(k, g.attributes[k]);
  s.setIndex(new THREE.BufferAttribute(new Uint16Array(out), 1));
  s.boundingSphere = g.boundingSphere;
  s.instanceCount = 0;
  return s;
}
/** the people's hair region (tools/npc/people/rig.py HAIR) */
const HAIR_REGION = 4;

/** numbers per variant in PeopleModels.variants */
export const VTAB = 6;

/** `variants`: how many of the people built here the preset shows, `own` how many of Kobina's Sketchfab ones (after
 *  them); `detail` as for the vehicles (the middle level is loaded on every preset: the lowest draws it for whoever is
 *  within a few metres) */
/** `art`: Quality.lifeArt (painted faces on the nearest people, prints at the near and middle levels) */
/** `close`: the Sketchfab people's close level is drawn (Quality.lifeClose): its file is fetched */
/** `shells`: the hair's layers are drawn (Quality.hairShells): the Sketchfab variants' near and close hair alone */
export async function loadPeople(root: string, variants: number, own: number, detail: number, art: boolean, close = false, shapes = 0, shells = false): Promise<PeopleModels> {
  const [meta, buf, buf0] = await Promise.all([json<PeopleJson>(root + 'people.json'), bin(root + 'people.bin'),
    detail >= 2 ? bin(root + 'people0.bin') : Promise.resolve(null)]);
  const buf00 = close && own > 0 && meta.closeFile ? await bin(root + meta.closeFile).catch(() => null) : null;
  // the faces where there is a level close enough to show them: the near one, or the middle one where that is the nearest
  const [faces, forms] = art && detail >= 1 && meta.faces
    ? await Promise.all([image(root + meta.faces.file, 2), meta.faces.forms ? image(root + meta.faces.forms, 2, false) : null]) : [null, null];
  let bytes = (faces?.bytes ?? 0) + (forms?.bytes ?? 0);
  const lods: (THREE.BufferGeometry | null)[][] = [];
  const shellGeoms: (THREE.InstancedBufferGeometry | null)[][] = [];
  const shown = [...meta.variants.filter((V) => !V.own).slice(0, variants), ...meta.variants.filter((V) => V.own).slice(0, own)].slice(0, MAX_VARIANT);
  const vtab = new Float32Array(MAX_VARIANT * VTAB);
  for (let v = 0; v < shown.length; v++) {
    const V = shown[v];
    const mk = (b: ArrayBuffer, L: LodRec) => { const r = personGeometry(b, L, meta.vertex); bytes += r.bytes; return r.geom; };
    const closeGeom = buf00 && V.lods[3] ? mk(buf00, V.lods[3]) : null;
    const nearGeom = buf0 ? mk(buf0, V.lods[0]) : null;
    lods.push([nearGeom, mk(buf, V.lods[1]), mk(buf, V.lods[2]), closeGeom]);
    // (the close level's hair's layers: the near level's hair's triangles, a quarter as many as the close level's, over
    // the near level's vertices; the close level's smoothed hair lies just inside them)
    const hairOf = (g: THREE.BufferGeometry | null) => { const r = shells && V.own && g ? shellGeometry(g) : null; if (r) bytes += r.index!.array.byteLength; return r; };
    shellGeoms.push([null, null, null, closeGeom ? hairOf(nearGeom) : null]);
    // what it wears, as the simulation's bits (wasm/accra-sim ped.rs VK_*), and its closed shoe
    const kind = (V.dress ? 1 : 0) | (V.skirt ? 2 : 0) | (V.suit ? 4 : 0) | (V.formal ? 8 : 0) | (V.sport ? 16 : 0) | (V.load ? 32 : 0) | (V.print ? 64 : 0)
      | (V.beach ? 128 : 0) | (V.own ? 256 : 0) | (closeGeom ? 512 : 0);
    vtab.set([V.female ? 1 : 0, V.walk, kind, V.closed === 'leather' ? 1 : V.closed === 'flat' ? 2 : 0, V.stride ?? 1, (V.skel ?? 0) * meta.frames], v * VTAB);
  }
  const dog = meta.dog.lods.map((L) => { const r = personGeometry(buf, L, meta.vertex); bytes += r.bytes; return r.geom; });
  // the clips: per frame a row of bones, three RGBA half-float texels a bone (a 3 x 4 matrix by rows), then for each
  // other skeleton one texel a bone (where it is: it turns as the rig's does)
  const w = meta.nb * 3 + meta.nb * ((meta.skeletons ?? 1) - 1);
  const anim = new THREE.DataTexture(new Uint16Array(buf.slice(meta.anim, meta.anim + meta.frames * w * 8)), w, meta.frames, THREE.RGBAFormat, THREE.HalfFloatType);
  anim.minFilter = anim.magFilter = THREE.NearestFilter;
  anim.generateMipmaps = false;
  anim.needsUpdate = true;
  bytes += meta.frames * w * 8;
  const clips = new Float32Array(N_CLIP * 3);
  meta.clips.slice(0, N_CLIP).forEach((c, k) => clips.set([c.row, c.len, c.stride], k * 3));
  return { lods, shells: shellGeoms, dog, dogParts: meta.dog.parts, dogPivots: meta.dog.pivots, anim, clips, variants: vtab, names: shown.map((V) => V.name), bytes,
    // (the levels' reach is the simulation's: wasm/accra-sim/src/out.rs. The near level reaches 13 m at detail 2 and 20 m
    // at 3; where the middle level is the nearest, faces are drawn on it within 9 m)
    look: { frames: meta.frames, hairUnit: meta.hairUnit ?? 0, skirtUnit: meta.skirtUnit ?? 0, sheet: meta.faces ?? null, faces: faces?.tex ?? null, forms: faces ? forms?.tex ?? null : null, faceFar: detail >= 3 ? 20 : detail === 2 ? 13 : 9, faceLevel: detail >= 2 ? 0 : 1, crops: meta.crops ?? [], prints: art,
      childUnit: meta.vertex >= 32 ? meta.childUnit ?? 0.0005 : 0, heads: shapes > 0 ? meta.heads ?? null : null, grooves: shapes > 1 },
    download: buf.byteLength + (buf0?.byteLength ?? 0) + (buf00?.byteLength ?? 0) + (faces?.download ?? 0) + (forms?.download ?? 0) };
}
