// The worn jewellery on a person (Kobina, 28 Nov 2026: "let's add jewellery c tab to wardrobe d tab. there are some in
// '/Volumes/Arx 1T/clothing/Accesories'"), drawn on any HumanFigure: the Adam window's (its stage) and the
// library's people (spawn.ts).
//
// A piece (jewel.ts; tools/human/wardrobe/jewellery/import.mjs packs the drive's models as made) is drawn
// here as its model, rigid, as the placed shoes are: at its place's frame on the body as baked (jewel.ts placeFrame,
// the body's rest in the base's order), placed there (placement: a ring sized to its finger, an earring at its own
// size, a chain at its rest round the neck, found in rest.ts off the main thread), and carried in a pose
// by its street bone (the figure's posedWatchers: each pose drawn). What is worn is the DNA's (jewelleryOf: its
// wardrobe's JEWELLERY_ID entry); the window's Jewellery tab (src/editor/human/wardrobe/JewelleryPanel.tsx) edits it.
// The maths (the frames, the placements, the body in base order, the ears, a chain's rest, the per-pose placing) is
// the Rust port's (wasm/accra-jewel through jewelWasm.ts, the same numbers to the bit; 13 Dec 2026);
// jewelleryInTs(true) (the street-life playground's ?jewel=ts) keeps jewel.ts's and this file's own, for the A/B.
// A chain rests on the clothes worn (setClothes: the outfit's garments at rest; 14 Dec 2026, a chain over a zip-up's
// collar had rested on the skin under it and stood out through the chest).
import * as THREE from 'three';
import { retireTexture } from '../retire';
import { MAP_LEVELS } from '../mapLevels';
import { PictureLoader } from '../../pictures';
import { loadContract, renderTopology, type BodyContract } from '../../contract';
import { baseTriangles, readBase } from '../../hair/head';
import type { HumanDNA } from '../../dna.gen';
import type { RigInfo } from '../../protocol';
import * as J from './jewel';
import { boneMap, fullMap } from '../shoes/shoe';
import type { HumanFigure, StagePose } from '../../figure';
import type { RestAnswer, RestAsk } from './rest';
import { DRAPE_PARTS, JewelPoserWasm, bodyFromRender, bodyWasm, earsWasm, jewelWasmReady, placeFrameWasm, placementGrowWasm, placementWasm, type JewelBodyWasm } from './jewelWasm';

/** the TypeScript's maths (jewel.ts, this file's loops), not the Rust port's: for the A/B (the playground's ?jewel=ts).
 *  Set before any jewellery is worn */
let jewelTs = false;
export function jewelleryInTs(on: boolean): void { jewelTs = on; }
/** each piece carried by the full rig's bone the skin under it rides, where the body is skinned on the full rig (14 Dec
 *  2026: jewel.ts fullBoneOf); off: by its street bone, as before (the street playground's ?jewelcarry=street, the A/B) */
export const JEWEL_CARRY = { full: true };
/** a chain draped over what it rests on (14 Dec 2026: Kobina, "chains kindof hang not sitting on the wearers body or
 *  cloths"): its rest found whole, then each of its parts brought onto the skin or the clothes under it (wasm/accra-jewel
 *  chain.rs chain_drape, in the rest's worker), the vertex shader moving each vertex by the parts' moves round it
 *  (DRAPE_MAIN). Off: drawn whole at its rest, as before (the street playground's ?jeweldrape=0, the A/B). Set before
 *  any jewellery is worn */
export const JEWEL_DRAPE = { on: true };
/** the drape in the vertex shader: the vertex's angle round the chain's own y (its loop goes once round it) between
 *  the middles of two of the DRAPE_PARTS parts, their moves mixed by it (chain.rs part_of: part k from −π + 2πk/N) */
const DRAPE_PARS = /* glsl */ `uniform vec3 uDrape[${DRAPE_PARTS}];`;
const DRAPE_MAIN = /* glsl */ `{
  float drapeU = (atan(transformed.x, transformed.z) + PI) * ${(DRAPE_PARTS / (2 * Math.PI)).toFixed(9)} - 0.5;
  float drapeF = floor(drapeU);
  int drape0 = int(mod(drapeF, ${DRAPE_PARTS}.0)), drape1 = int(mod(drapeF + 1.0, ${DRAPE_PARTS}.0));
  transformed += mix(uDrape[drape0], uDrape[drape1], drapeU - drapeF);
}`;
/** a chain's material (its main pass's, its shadow's depth) with the drape: one program for every chain (the same
 *  function and key), each material its own moves (userData.drape, the piece's Drawn.drape) */
function drapeCompile(this: THREE.Material, sh: THREE.WebGLProgramParametersWithUniforms): void {
  sh.uniforms.uDrape = this.userData.drape as THREE.IUniform;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${DRAPE_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${DRAPE_MAIN}`);
}
const drapeKey = (): string => 'jewel-drape-1';
function drapeOn(mats: readonly THREE.Material[], drape: THREE.IUniform | null): void {
  if (!drape) return;
  for (const m of mats) { m.userData.drape = drape; m.onBeforeCompile = drapeCompile; m.customProgramCacheKey = drapeKey; }
}
/** a ring's hole grown to its finger (14 Dec 2026: Kobina, "scale is down so it circles the finger not exist around
 *  it"; jewel.ts ringGrow): each vertex moved out from the ring's own axis (its y) by the grow at its way round, between
 *  two of the HOLE_WAYS ways (from -pi, x toward z), so the band keeps its own thickness and its stone its size. Its
 *  cost: an atan and two reads a ring vertex, in its main pass and its shadow's */
const RING_PARS = /* glsl */ `uniform float uRingGrow[${J.HOLE_WAYS}];`;
const RING_MAIN = /* glsl */ `{
  float ringL = length(transformed.xz);
  if (ringL > 1e-7) {
    float ringU = (atan(transformed.z, transformed.x) + PI) * ${(J.HOLE_WAYS / (2 * Math.PI)).toFixed(9)} - 0.5;
    float ringF = floor(ringU);
    int ring0 = int(mod(ringF, ${J.HOLE_WAYS}.0)), ring1 = int(mod(ringF + 1.0, ${J.HOLE_WAYS}.0));
    transformed.xz += transformed.xz * (mix(uRingGrow[ring0], uRingGrow[ring1], ringU - ringF) / ringL);
  }
}`;
/** a ring's material (its main pass's, its shadow's depth) with its hole grown: one program for every ring, each
 *  material its own grows (userData.ringGrow, the piece's Drawn.ring) */
function ringCompile(this: THREE.Material, sh: THREE.WebGLProgramParametersWithUniforms): void {
  sh.uniforms.uRingGrow = this.userData.ringGrow as THREE.IUniform;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${RING_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${RING_MAIN}`);
}
const ringKey = (): string => 'jewel-ring-1';
function ringOn(mats: readonly THREE.Material[], grow: THREE.IUniform | null): void {
  if (!grow) return;
  for (const m of mats) { m.userData.ringGrow = grow; m.onBeforeCompile = ringCompile; m.customProgramCacheKey = ringKey; }
}

import { JEWELLERY_URL } from '../../roots';
export { JEWELLERY_URL };

/** what the jewellery asks of the one wearing it */
export interface JewelWearer {
  /** the DNA the figure's body was baked from (null: none yet) */
  baked(): HumanDNA | null;
  /** that body's rig (the human worker's 'rig') */
  rig(dna: HumanDNA): Promise<RigInfo>;
}

/** the pieces being loaded and placed (a chain's rest being found), and the last error */
export interface JewelState { busy: boolean; error: string }

export const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const inPack = (path: string) => new URL(path, new URL(JEWELLERY_URL, location.href));
const toM = (m: ArrayLike<number>) => new THREE.Matrix4().fromArray(Array.from(m));

// ---- what the frames are found from: the base mesh, the contract, the face's landmarks and ears (once)
interface FaceJson { landmarks: { id: string; vertex: number }[]; regions: { names: string[]; at: [number, number] } }
interface Statics { contract: BodyContract; base: Float32Array; tri: Uint32Array; src: Uint32Array; face: Record<string, number>; ears: Uint32Array }
const staticsLoads = new Map<string, Promise<Statics>>();
/** (by the body's pack: the window's, a page's kit) */
function statics(PACK_URL: string): Promise<Statics> {
  let staticsLoad = staticsLoads.get(PACK_URL);
  if (!staticsLoad) staticsLoads.set(PACK_URL, staticsLoad = (async () => {
    const pack = new URL(PACK_URL, location.href);
    const get = async (file: string) => { const r = await fetch(new URL(file, pack)); if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`); return r; };
    const contract = await loadContract(PACK_URL);
    if (!contract) throw new Error('the pack has no contract');
    const [baseBuf, face, parts] = await Promise.all([
      get(contract.json.base.file).then((r) => r.arrayBuffer()),
      get('face.json').then((r) => r.json() as Promise<FaceJson>),
      get('face-parts.bin').then((r) => r.arrayBuffer()),
    ]);
    const b = readBase(baseBuf);
    // (the ears: face.json's region 'ears', a byte a base vertex)
    const [off, n] = face.regions.at, k = face.regions.names.indexOf('ears'), bytes = new Uint8Array(parts, off, n);
    let ears: Uint32Array;
    if (!jewelTs) { await jewelWasmReady(); ears = earsWasm(bytes, k); }
    else {
      const e: number[] = [];
      for (let v = 0; v < n; v++) if (bytes[v] === k) e.push(v);
      ears = Uint32Array.from(e);
    }
    return {
      contract, base: b.pos, tri: baseTriangles(b).tri, src: renderTopology(baseBuf).src,
      face: Object.fromEntries(face.landmarks.map((l) => [l.id, l.vertex])), ears,
    };
  })().catch((e: unknown) => { staticsLoads.delete(PACK_URL); throw e; }));
  return staticsLoad;
}

// ---- Kobina's fits (the pack's fits.json: a piece's at each spot he fitted it, for everyone who wears it; read once)
const NO_FITS = (): J.JewelFits => ({ version: 1, pieces: {} });
let fitsLoad: Promise<J.JewelFits> | null = null;
export function jewelFits(): Promise<J.JewelFits> {
  fitsLoad ??= fetch(inPack('fits.json')).then(async (r) => {
    const t = r.ok ? ((await r.json()) as J.JewelFits) : null;
    return t?.version === 1 && t.pieces ? t : NO_FITS();
  }).catch(() => NO_FITS());
  return fitsLoad;
}
/** the fits as the window has them now (its Jewellery tab's, as a field is dragged or saved or put back): each piece
 *  loaded, and those loaded later, placed by them at their next wear */
export async function putFits(t: J.JewelFits): Promise<void> {
  const now = await jewelFits();
  now.pieces = structuredClone(t.pieces);
  for (const [id, p] of pieces) void p.then((pc) => { pc.m.fit = now.pieces[id]; }, () => {});
}

// ---- the pieces' models (once each)
interface Piece { m: J.JewelManifest; mesh: J.JewelMesh; geo: THREE.BufferGeometry; pts: Float32Array | null }
const pieces = new Map<string, Promise<Piece>>();
// (decoded off the page and sent a few a frame: pictures.ts)
const loader = new PictureLoader();
function pieceOf(id: string): Promise<Piece> {
  let p = pieces.get(id);
  if (!p) {
    p = (async () => {
      const [mr, br, fits] = await Promise.all([fetch(inPack(`${id}/piece.json`)), fetch(inPack(`${id}/mesh.bin`)), jewelFits()]);
      if (!mr.ok || !br.ok) throw new Error(`the piece ${id}: HTTP ${mr.status}/${br.status}`);
      const m = (await mr.json()) as J.JewelManifest, mesh = J.readJewelMesh(await br.arrayBuffer(), m);
      // (Kobina's fit over its seats)
      m.fit = fits.pieces[id];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(mesh.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(mesh.nrm, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(mesh.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(mesh.index, 1));
      for (const g of m.groups) geo.addGroup(3 * g.first, 3 * g.count, g.material);
      geo.computeBoundingSphere();
      // (a chain's points: jewel.ts's in both ways, faster than the copy into the module: 4 against 11 µs a piece)
      return { m, mesh, geo, pts: m.kind === 'chain' ? J.chainPoints(mesh.pos) : null };
    })();
    p.catch(() => pieces.delete(id));
    pieces.set(id, p);
  }
  return p;
}
// ---- the made parts' maps (once each by file: a pack's maps are drawn by all its pieces, five earrings and four rings
// pointing at the same nine; each loaded once a piece till 13 Dec 2026, and kept for good)
interface JewelMap { t: Promise<THREE.Texture | null>; users: number; bye: ReturnType<typeof setTimeout> | null }
const jewelMaps = new Map<string, JewelMap>();
/** how long a map is kept after the last material drawing it goes (ms): one who crosses back soon does not load it
 *  again */
const JEWEL_MAPS_KEEP_MS = 8000;
/** the copies drawn from map level 1 (tools/human/wardrobe/mapLevels.mjs: `<pack>/256/<file>`) */
const JEWEL_SMALL_PX = 256;
const loadMap = (href: string, colour: boolean) => loader.loadAsync(href).then((x) => {
  if (colour) x.colorSpace = THREE.SRGBColorSpace;
  x.wrapS = x.wrapT = THREE.RepeatWrapping;
  return x;
});
/** a piece's map (its own path, from its folder) at a map level (0 as made, 1 its small copy, the one as made where the
 *  copy did not load), taken by one more material: its key, to let it go (dropJewelMap) */
function takeJewelMap(pc: Piece, file: string, colour: boolean, lv: number): { key: string; t: Promise<THREE.Texture | null> } {
  const href = inPack(`${pc.m.id}/${file}`).href, at = lv ? href.replace(/\/([^/]+)$/, `/${JEWEL_SMALL_PX}/$1`) : href, key = `${at}|${colour}`;
  let e = jewelMaps.get(key);
  if (!e) {
    const made: JewelMap = { t: Promise.resolve(null), users: 0, bye: null };
    made.t = loadMap(at, colour).catch(() => (at !== href ? loadMap(href, colour) : null)).catch(() => null);
    jewelMaps.set(key, (e = made));
  }
  if (e.bye) { clearTimeout(e.bye); e.bye = null; }
  e.users++;
  return { key, t: e.t };
}
function dropJewelMap(key: string): void {
  const e = jewelMaps.get(key);
  if (!e || --e.users > 0) return;
  e.bye = setTimeout(() => {
    if (e.users > 0 || jewelMaps.get(key) !== e) return;
    jewelMaps.delete(key);
    void e.t.then((t) => { if (t) retireTexture(t); });
  }, JEWEL_MAPS_KEEP_MS);
}

/** whether a piece has made parts drawn with maps (its materials made again at a map level crossed) */
const mapped = (pc: Piece) => pc.m.materials.some((mt) => mt.role !== 'stone' && mt.role !== 'metal' && !!(mt.map || mt.normalMap || mt.roughnessMap || mt.metalnessMap || mt.aoMap));
/** a worn piece's materials: its metal and its stones in the colours worn (else as made), its made parts' maps at the
 *  map level `lv` (each material's maps' keys in its userData.jewelMaps, let go with it: disposeMats) */
async function materialsOf(pc: Piece, w: J.WornJewel, lv: number): Promise<THREE.Material[]> {
  return Promise.all(pc.m.materials.map(async (mt) => {
    if (mt.role === 'stone') {
      const c = w.stone ?? mt.color;
      const s = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, roughness: 0.02, metalness: 0, ior: 2.42, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1 });
      s.color.setRGB(c[0], c[1], c[2]);
      s.specularColor.setRGB(c[0], c[1], c[2]);
      return s;
    }
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: mt.role === 'metal' ? 0.22 : mt.roughness, metalness: mt.role === 'metal' ? 1 : mt.metalness });
    if (mt.role === 'metal') {
      const c = w.metal ?? mt.color;
      mat.color.setRGB(c[0], c[1], c[2]);
      return mat;
    }
    // (made: its maps as made, the metal worn tinting them)
    const c = w.metal ?? [1, 1, 1];
    mat.color.setRGB(c[0], c[1], c[2]);
    const keys: string[] = (mat.userData.jewelMaps = []);
    const take = (file: string | undefined, colour: boolean) => {
      if (!file) return Promise.resolve(null);
      const e = takeJewelMap(pc, file, colour, lv);
      keys.push(e.key);
      return e.t;
    };
    const [map, normalMap, roughnessMap, metalnessMap, aoMap] = await Promise.all([
      take(mt.map, true), take(mt.normalMap, false), take(mt.roughnessMap, false), take(mt.metalnessMap, false), take(mt.aoMap, false),
    ]);
    mat.map = map; mat.normalMap = normalMap; mat.roughnessMap = roughnessMap; mat.metalnessMap = metalnessMap; mat.aoMap = aoMap;
    if (normalMap) mat.normalScale.set(1, mt.normalY ?? 1);
    if (roughnessMap) mat.roughness = 1;
    if (metalnessMap) mat.metalness = 1;
    return mat;
  }));
}

// ---- the chains' rests, off the main thread
let restWorker: Worker | null = null, restSeq = 0;
/** the skin the worker was told last (its key: the body's and its clothes'; one worker for every person) */
let skinTold = '';
const restWaits = new Map<number, { ok: (r: J.ChainRest) => void; no: (e: Error) => void }>();
function rester(): Worker {
  if (!restWorker) {
    restWorker = new Worker(new URL('./rest.ts', import.meta.url), { type: 'module' });
    restWorker.onmessage = (e: MessageEvent<RestAnswer>) => {
      const a = e.data, w = restWaits.get(a.id);
      if (!w) return;
      restWaits.delete(a.id);
      if ('rest' in a) w.ok(a.rest); else w.no(new Error(a.error));
    };
  }
  return restWorker;
}
const ask = (m: RestAsk) => rester().postMessage(m);

/** the body baked last, as the jewellery reads it: its rest in the base's order, the rig's maps from the rest, each
 *  place's frame and each chain's rest found on it */
interface Body {
  key: string; rest: Float32Array;
  jb: J.JewelBody; fromRest: Float32Array;
  /** the full rig's bones' names (rig.json's order: Posed.bones'), a piece's full rig bone looked up there */
  bones: readonly string[];
  frames: Map<string, J.PlaceFrame>;
  /** the body in the Rust port's memory while its frames are found (a wear's; let go at its end), null else */
  wasm: JewelBodyWasm | null;
}
/** a piece worn at a place, drawn */
interface Drawn {
  place: J.PlaceDef; w: J.WornJewel; look: string; pc: Piece; mesh: THREE.Mesh; M: J.M4 | null; bone: number; /** its materials' map level */ lv: number;
  /** its full rig bone (its place in Posed.bones; -1 none): what carries it where the body is skinned on the full rig */
  full: number;
  /** its place's index in J.PLACES: its slot in the poser */
  slot: number;
  /** a chain's drape (JEWEL_DRAPE): its parts' moves, the uniform its materials and its shadow's depth read; null: none */
  drape: THREE.IUniform<Float32Array> | null;
  /** a ring's hole grown to its finger (jewel.ts ringGrow, each way round): the uniform its materials and its shadow's
   *  depth read; null: not a ring */
  ring: THREE.IUniform<Float32Array> | null;
}

export class PlacedJewellery {
  readonly group = new THREE.Group();
  private stage: HumanFigure | null = null;
  private body: Body | null = null;
  private bodyLoad: { rest: Float32Array; p: Promise<Body | null> } | null = null;
  private drawn = new Map<string, Drawn>();
  /** the last pose drawn's street (null: the rest; undefined: none seen since the stage was taken) */
  private street: Float32Array | null | undefined = undefined;
  /** the last pose drawn's full rig bones (Posed.bones; null: none, the body skinned on the street rig) */
  private bones: Float32Array | null = null;
  private wearSeq = 0;
  /** the map level the pieces are drawn at (setLevel: 0 their maps as made, 1 the small copies) */
  private mapLevel = 0;
  /** the chains' rests found, by the body (its DNA's) and how the chain is worn: kept across bakes of the same body */
  private readonly rests = new Map<string, Promise<J.ChainRest>>();
  /** each chain's last rest found on a body (a drag's stand-in) */
  private readonly lastRest = new Map<string, J.ChainRest>();
  private readonly watch = (p: StagePose | null) => { this.street = p?.street ?? null; this.bones = p?.bones ?? null; this.place(); };
  /** the per-pose placing in Rust (jewelWasm.ts; made at the first wear, not with jewelleryInTs) */
  private poser: JewelPoserWasm | null = null;
  /** the clothes the chains rest on (setClothes: the outfit's garments at rest, and a key for them); null: the skin */
  private clothes: { list: readonly ClothesAtRest[]; push: number[]; key: string } | null = null;
  /** said to be coming (clothesComing) and not told yet: the chains' rests wait for them */
  private clothesWait: { p: Promise<void>; ok: () => void } | null = null;
  /** what the last wear was asked for (undefined: the DNA's), worn again when the clothes change */
  private lastList: readonly J.WornJewel[] | undefined = undefined;

  /** `packUrl`: the body's pack (the contract, the base, the face's landmarks and ears are read from it) */
  constructor(protected readonly wearer: JewelWearer, private readonly packUrl: string) {
    this.group.name = 'jewellery';
  }

  protected readonly state: JewelState = { busy: false, error: '' };
  protected set(patch: Partial<JewelState>): void { Object.assign(this.state, patch); }
  get error(): string { return this.state.error; }
  get busy(): boolean { return this.state.busy; }

  /** the figure it is drawn on (again after the window's stage is made again) */
  attach(st: HumanFigure): void {
    if (this.stage === st) return;
    this.detach();
    this.stage = st;
    st.garments.add(this.group);
    st.posedWatchers.add(this.watch);
    this.street = st.posed ? undefined : null;
  }
  private detach(): void {
    if (!this.stage) return;
    this.stage.garments.remove(this.group);
    this.stage.posedWatchers.delete(this.watch);
    this.stage = null;
  }

  /** the wearer's clothes are on their way (its fit): a chain's rest waits for them (setClothes), not found first on
   *  the skin and then again */
  clothesComing(): void {
    if (this.clothesWait) return;
    let ok!: () => void;
    const p = new Promise<void>((r) => { ok = r; });
    this.clothesWait = { p, ok };
  }
  /** the clothes worn as fitted at the body's rest (the Wardrobe's fit, as the hair is told them; null: none): a chain
   *  rests on them (jewel.ts dressedSkin), found again when they change (by their sizes and a few of their points: a
   *  level's fit has its own); `pushOf` how far each stands off where it is drawn (view.ts garmentPush) */
  setClothes(garments: readonly ClothesAtRest[] | null, pushOf: (g: ClothesAtRest) => number = () => 0): void {
    const list = (garments ?? []).filter((g) => !g.slot || !NOT_UNDER_CHAIN.has(g.slot)), push = list.map(pushOf);
    const key = list.map((g, i) => `${push[i]}:${clothesKey(g)}`).join('|');
    const was = this.clothes?.key ?? '', wait = this.clothesWait;
    this.clothes = list.length ? { list, push, key } : null;
    this.clothesWait = null;
    if (wait) { wait.ok(); return; }
    if (key !== was && [...this.drawn.values()].some((d) => d.place.spot === 'neck' && d.pc.pts)) void this.wear(this.lastList);
  }

  /** the jewellery the baked DNA wears (or `list`: the panel's, as it is set), placed on its body (the pieces loaded
   *  once, the body measured once a bake); `live`: a field's drag, a chain at its last rest found rather than waiting
   *  for its own */
  async wear(list?: readonly J.WornJewel[], live = false): Promise<void> {
    const dna = this.wearer.baked(), seq = ++this.wearSeq;
    this.lastList = list;
    const worn = list ?? (dna ? J.jewelleryOf(dna.wardrobe) : []);
    if (!worn.length) { this.clear(); return; }
    this.set({ busy: true, error: '' });
    let body: Body | null = null;
    try {
      if (!jewelTs) { await jewelWasmReady(); this.poser ??= new JewelPoserWasm(); }
      body = await this.bodyOf();
      if (!body || seq !== this.wearSeq || body !== this.body) return;
      const pcs = await Promise.all(worn.map((w) => pieceOf(w.piece).catch((e: unknown) => { this.set({ error: msg(e) }); return null; })));
      if (seq !== this.wearSeq) return;
      // (what is no longer worn, or another piece now at its place, put away)
      const keep = new Set(worn.map((w, i) => (pcs[i] ? `${w.place}|${w.piece}` : '')));
      for (const [k, d] of this.drawn) if (!keep.has(`${k}|${d.w.piece}`)) this.drop(k);
      const chains: Promise<void>[] = [];
      for (let i = 0; i < worn.length; i++) {
        const w = worn[i], pc = pcs[i], place = J.placeOf(w.place);
        if (!pc || !place) continue;
        let d = this.drawn.get(w.place);
        const look = JSON.stringify([w.metal, w.stone]);
        if (!d) {
          const lv = this.mapLevel, mesh = new THREE.Mesh(pc.geo, await materialsOf(pc, w, lv));
          if (seq !== this.wearSeq) { disposeMats(mesh); return; }
          // (a chain draped: its materials and its shadow's depth read its parts' moves, none till its rest is found)
          const drape = JEWEL_DRAPE.on && place.spot === 'neck' && pc.pts ? { value: new Float32Array(3 * DRAPE_PARTS) } : null;
          if (drape) {
            drapeOn(mesh.material as THREE.Material[], drape);
            const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
            drapeOn([depth], drape);
            mesh.customDepthMaterial = depth;
          }
          // (a ring: its materials and its shadow's depth grow its hole to the finger, as made till it is placed)
          const ring = pc.m.kind === 'ring' && pc.m.hole ? { value: new Float32Array(J.HOLE_WAYS) } : null;
          if (ring) {
            ringOn(mesh.material as THREE.Material[], ring);
            const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
            ringOn([depth], ring);
            mesh.customDepthMaterial = depth;
          }
          mesh.matrixAutoUpdate = false;
          mesh.castShadow = this.shadows;
          mesh.visible = false;
          mesh.name = `${pc.m.id} @${w.place}`;
          this.group.add(mesh);
          d = { place, w, look, pc, mesh, M: null, bone: -1, lv, slot: J.PLACES.indexOf(place), full: -1, drape, ring };
          this.drawn.set(w.place, d);
        } else if (d.look !== look) {
          const lv = this.mapLevel, mats = await materialsOf(pc, w, lv);
          if (seq !== this.wearSeq) { disposeList(mats); return; }
          disposeMats(d.mesh);
          drapeOn(mats, d.drape);
          ringOn(mats, d.ring);
          d.mesh.material = mats;
          d.look = look;
          d.lv = lv;
        }
        d.w = w;
        const f = this.frameOf(body, place);
        d.bone = f.bone;
        // (carried by the full rig's bone the skin under it rides, where the body is skinned on the full rig)
        d.full = JEWEL_CARRY.full ? body.bones.indexOf(J.fullBoneOf(place)) : -1;
        const stand = place.spot === 'neck' && pc.pts && live ? this.standIn(body, f, pc, w) : null;
        if (stand) { this.setM(d, placementOf(f, pc.m, w, place.spot, stand)); this.drapeTo(d, stand); }
        else if (place.spot === 'neck' && pc.pts) {
          // (on the clothes: once they are in, when they are coming)
          const dd = d, b = body, wait = this.clothesWait?.p ?? Promise.resolve();
          chains.push(wait.then(() => (seq === this.wearSeq ? this.restOf(b, f, pc, w) : null)).then((rest) => {
            if (!rest || seq !== this.wearSeq || this.drawn.get(w.place) !== dd) return;
            this.setM(dd, placementOf(f, pc.m, w, place.spot, rest));
            this.drapeTo(dd, rest);
            this.place();
          }, (e: unknown) => this.set({ error: msg(e) })));
        } else {
          const p = placeOf(f, pc.m, w, place.spot);
          this.setM(d, p.M);
          if (d.ring) d.ring.value.set(p.grow ?? ZERO_GROW);
        }
      }
      // (the body's copy in the Rust port's memory let go once its frames are found: found again from jb if another
      // place is worn later)
      if (body.wasm) { body.wasm.free(); body.wasm = null; }
      this.place();
      await Promise.all(chains);
    } catch (e) {
      this.set({ error: msg(e) });
    } finally {
      // (and when the wear stopped before)
      if (body?.wasm) { body.wasm.free(); body.wasm = null; }
      if (seq === this.wearSeq) this.set({ busy: false });
    }
  }

  /** a chain's parts' moves, from its rest (none: whole) */
  private drapeTo(d: Drawn, r: J.ChainRest): void {
    if (!d.drape) return;
    if (r.drape?.length === d.drape.value.length) d.drape.value.set(r.drape);
    else d.drape.value.fill(0);
  }
  /** a piece's placement, and the poser told it */
  private setM(d: Drawn, M: J.M4): void {
    d.M = M;
    this.poser?.set(d.slot, M, d.bone, d.full);
  }

  /** the ladder's level (ladder.ts; 0 or less: the editor's and the window's): from 1 on, the made parts drawn by their
   *  maps' small copies (an earring a few pixels there), the copies kept while the rung hides the jewellery. Each worn
   *  piece's materials made again at the level and swapped in once its maps are in (the same maps in each, so the same
   *  programs: nothing compiled at a switch) */
  /** whether the pieces cast shadows (its wearer's level: ladder.ts SMALL_SHADOWS), for those made later too */
  private shadows = true;
  castShadows(on: boolean): void {
    this.shadows = on;
    for (const d of this.drawn.values()) d.mesh.castShadow = on;
  }
  setLevel(level: number): void {
    const lv = MAP_LEVELS.on && level >= 1 ? 1 : 0;
    if (lv === this.mapLevel) return;
    this.mapLevel = lv;
    for (const [k, d] of this.drawn) {
      if (d.lv === lv || !mapped(d.pc)) continue;
      void materialsOf(d.pc, d.w, lv).then((mats) => {
        // (put away, made again by a wear, or another level asked meanwhile: these let go)
        if (this.drawn.get(k) !== d || d.lv === lv || this.mapLevel !== lv) { disposeList(mats); return; }
        disposeMats(d.mesh);
        drapeOn(mats, d.drape);
        ringOn(mats, d.ring);
        d.mesh.material = mats;
        d.lv = lv;
        this.stage?.redraw();
      });
    }
  }

  /** all put away */
  clear(): void {
    this.wearSeq++;
    for (const k of [...this.drawn.keys()]) this.drop(k);
    this.set({ busy: false });
    this.stage?.redraw();
  }

  private drop(place: string): void {
    const d = this.drawn.get(place);
    if (!d) return;
    this.group.remove(d.mesh);
    disposeMats(d.mesh);
    d.mesh.customDepthMaterial?.dispose();
    this.poser?.off(d.slot);
    this.drawn.delete(place);
  }

  /** each piece where its bone has it in the last pose drawn (at the rest: where it was placed) */
  private place(): void {
    const body = this.body, street = this.street, bones = this.bones;
    if (!body) return;
    // (the Rust port: every piece's matrix in this pose in one call, read through a view; with the full rig's bones,
    // each by its full rig bone)
    const out = street && this.poser && !jewelTs ? (bones ? this.poser.placeFull(street, bones, body.fromRest) : this.poser.place(street, body.fromRest)) : null;
    for (const d of this.drawn.values()) {
      if (!d.M || street === undefined) { d.mesh.visible = false; continue; }
      if (out || (!jewelTs && !street)) {
        const e = d.mesh.matrix.elements, W = out ?? d.M, o = out ? 16 * d.slot : 0;
        for (let k = 0; k < 16; k++) e[k] = W[o + k];
      } else {
        const W = street ? J.mul(bones && d.full >= 0 ? fullMap(bones, d.full, body.fromRest, d.bone) : boneMap(street, body.fromRest, d.bone), d.M) : d.M;
        d.mesh.matrix.copy(toM(W));
      }
      d.mesh.matrixWorldNeedsUpdate = true;
      d.mesh.visible = true;
    }
    this.stage?.redraw();
    this.onPlaced?.();
  }
  /** told when the pieces are placed again (the window's fit gizmo follows them) */
  onPlaced: (() => void) | null = null;
  /** a piece drawn at a place, as the window's fit gizmo reads it: its mesh (its matrix the pose's), its placement, the
   *  place's frame, the piece and how it is worn; null: none placed there */
  drawnAt(place: string): { mesh: THREE.Mesh; M: J.M4; f: J.PlaceFrame; m: J.JewelManifest; w: J.WornJewel } | null {
    const d = this.drawn.get(place), f = d && this.body?.frames.get(place);
    return d?.M && f && d.mesh.visible ? { mesh: d.mesh, M: d.M, f, m: d.pc.m, w: d.w } : null;
  }

  private frameOf(body: Body, place: J.PlaceDef): J.PlaceFrame {
    let f = body.frames.get(place.id);
    if (!f) {
      if (jewelTs) f = J.placeFrame(body.jb, place);
      else f = placeFrameWasm(body.jb, place, (body.wasm ??= bodyWasm(body.jb)));
      body.frames.set(place.id, f);
    }
    return f;
  }

  /** a chain's rest as worn if found already, else its last found on this body at another size or turn (its size
   *  over that one's as worn) */
  private standIn(body: Body, f: J.PlaceFrame, pc: Piece, w: J.WornJewel): J.ChainRest | null {
    if (this.rests.has(this.restKey(body, pc, w))) return null;
    return this.lastRest.get(`${body.key}|${pc.m.id}`) ?? null;
  }
  private restKey(body: Body, pc: Piece, w: J.WornJewel): string { return JSON.stringify([body.key, this.clothes?.key ?? '', pc.m.id, w.size ?? 1, w.turn ?? [0, 0, 0], pc.m.fit?.neck ?? null]); }

  /** a chain's rest round this body's neck as worn (its size and turn; its move is over the rest), found once */
  private restOf(body: Body, f: J.PlaceFrame, pc: Piece, w: J.WornJewel): Promise<J.ChainRest> {
    const key = this.restKey(body, pc, w);
    let r = this.rests.get(key);
    if (!r) {
      // (the skin and the clothes on it told again when the worker has another's: it keeps one)
      const skin = JSON.stringify([body.key, this.clothes?.key ?? '']);
      if (skinTold !== skin) {
        const jb = body.jb, cl = this.clothes;
        ask({ type: 'skin', key: skin, pos: jb.skin.pos as Float32Array, tri: jb.skin.tri as Uint32Array, labels: jb.labels as Uint8Array, regions: [...jb.regions], o: f.o, nrm: jb.nrm as Float32Array, clothes: cl ? cl.list.map((g, i) => ({ pos: g.positions, tri: g.index, push: cl.push[i] })) : [], ts: jewelTs });
        skinTold = skin;
      }
      const id = ++restSeq;
      r = new Promise<J.ChainRest>((ok, no) => restWaits.set(id, { ok, no }));
      const { id: pid, kind, hole, sit, fit } = pc.m;
      ask({ type: 'rest', id, key: skin, pts: pc.pts!, f, m: { id: pid, kind, hole, sit, ...(fit?.neck ? { fit: { neck: fit.neck } } : {}) }, w: { size: w.size, turn: w.turn }, ts: jewelTs, drape: JEWEL_DRAPE.on });
      r.then((x) => this.lastRest.set(`${body.key}|${pc.m.id}`, x), () => this.rests.delete(key));
      if (this.rests.size > 64) this.rests.delete(this.rests.keys().next().value!);
      this.rests.set(key, r);
    }
    return r;
  }

  /** the body baked last: its rest in the base's order, its rig (once a bake) */
  private bodyOf(): Promise<Body | null> {
    const st = this.stage, dna = this.wearer.baked(), cb = st?.clothBody();
    if (!st || !dna || !cb) return Promise.resolve(null);
    const key = JSON.stringify(dna.body);
    if (this.body?.key === key && this.body.rest === cb.rest.pos) return Promise.resolve(this.body);
    if (this.bodyLoad?.rest === cb.rest.pos) return this.bodyLoad.p;
    const p = (async () => {
      const [s, rig] = await Promise.all([statics(this.packUrl), this.wearer.rig(dna)]);
      const n = s.base.length / 3, rest = cb.rest.pos, rn = cb.rest.nrm;
      let pos: Float32Array, nrm: Float32Array, wasm: JewelBodyWasm | null = null;
      if (!jewelTs) ({ wasm, pos, nrm } = bodyFromRender(rest, rn, s.src, n));
      else {
        pos = new Float32Array(3 * n); nrm = new Float32Array(3 * n);
        const seen = new Uint8Array(n);
        for (let v = 0; v < Math.min(rest.length / 3, s.src.length); v++) {
          const b = s.src[v];
          if (b >= n || seen[b]) continue;
          seen[b] = 1;
          pos.set(rest.subarray(3 * v, 3 * v + 3), 3 * b);
          nrm.set(rn.subarray(3 * v, 3 * v + 3), 3 * b);
        }
      }
      const j = s.contract.json;
      const jb: J.JewelBody = {
        pos, nrm, labels: s.contract.labels, regions: j.regions, base: s.base,
        sockets: j.sockets as J.JewelBody['sockets'], landmarks: j.landmarks as J.JewelBody['landmarks'],
        face: s.face, ears: s.ears, tri: s.tri, skin: { pos, tri: s.tri },
      };
      const body: Body = { key, rest, jb, fromRest: rig.fromRest, bones: rig.bones, frames: new Map(), wasm };
      // (a body baked since: not this one kept)
      if (this.stage?.clothBody()?.rest.pos === rest) this.body = body;
      return body;
    })().catch((e: unknown) => { this.set({ error: msg(e) }); return null; }).finally(() => { if (this.bodyLoad?.p === p) this.bodyLoad = null; });
    this.bodyLoad = { rest: cb.rest.pos, p };
    return p;
  }

  dispose(): void {
    this.clear();
    this.clothesWait?.ok();
    this.clothesWait = null;
    this.detach();
    this.poser?.dispose();
    this.poser = null;
  }
}

/** a garment as a chain rests on it: the fit's at the body's rest (FittedGarment's) */
export interface ClothesAtRest { positions: Float32Array; index: Uint32Array; slot?: string; under?: number }
/** what a chain does not lie on: the shoes, a hat, glasses */
const NOT_UNDER_CHAIN = new Set(['feet', 'head', 'face']);
/** a garment's key: its sizes and eight of its numbers (a fit at another level, or another garment, differs) */
function clothesKey(g: ClothesAtRest): string {
  const P = g.positions, n = P.length, at: number[] = [];
  for (let k = 0; k < 8 && n; k++) at.push(P[Math.floor((k * (n - 1)) / 7)]);
  return `${n}/${g.index.length}/${at.join(',')}`;
}

/** jewel.ts placement, or its Rust port's */
function placementOf(f: J.PlaceFrame, m: J.JewelManifest, w: J.WornJewel, spot: J.Spot, extra?: J.ChainRest): J.M4 {
  return jewelTs ? J.placement(f, m, w, spot, extra) : placementWasm(f, m, w, spot, extra);
}
/** jewel.ts placement and ringGrow, or their Rust port's (one call): the matrix and a ring's grows (null: not a ring) */
function placeOf(f: J.PlaceFrame, m: J.JewelManifest, w: J.WornJewel, spot: J.Spot): { M: J.M4; grow: Float64Array | null } {
  return jewelTs ? { M: J.placement(f, m, w, spot), grow: J.ringGrow(f, m, w, spot) } : placementGrowWasm(f, m, w, spot);
}
const ZERO_GROW = new Float64Array(J.HOLE_WAYS);

function disposeMats(mesh: THREE.Mesh): void {
  disposeList(Array.isArray(mesh.material) ? mesh.material : [mesh.material]);
}
/** materials gone, and the maps they took let go */
function disposeList(mats: readonly THREE.Material[]): void {
  for (const m of mats) {
    for (const k of (m.userData.jewelMaps as string[] | undefined) ?? []) dropJewelMap(k);
    m.userData.jewelMaps = [];
    m.dispose();
  }
}
