// The hair worker (ADR-0012): Clay's hair system (src/hair/vendor, Kobina's hair project, as it is) grows a style on the
// hair's head (tools/human/hair_head.mjs: hm08 fitted to his reference cranium, its distance field down to the
// shoulders) and builds what it draws, headless, as Clay's own bake does (tools/hair/bake.ts): his cards at a level of
// detail, the stand-ins, an afro's body; his strands for short hair and for the face (beard, moustache, brows,
// sideburns, lashes); his scalp map; and, for the skin's paint, the combing direction at each of hm08's vertices.
// Everything goes back in his head space; fit.ts carries it onto a character.
import * as THREE from 'three';
import { decodeHeadAsset } from '../../hair/vendor/head/headAsset';
import { decodeSdfGrid } from '../../hair/vendor/head/sdfGrid';
import { hairCollisionSdf, setHeadField } from '../../hair/vendor/head/headSdf';
import { CROWN, DEFAULT_SCALP, cloneScalpConfig, normalizeScalpConfig, setScalpConfig, type ScalpConfig } from '../../hair/vendor/head/scalp';
import { FACE_LANDMARKS, emptyFaceSample, faceHair, type BrowParams, type FaceConfig } from '../../hair/vendor/head/face';
import type { GroomOp } from '../../hair/vendor/hair/groom';
import { generateHair, scalpCandidates, type ScalpCandidates } from '../../hair/vendor/hair/generate';
import { resolveStyle } from '../../hair/vendor/hair/settings';
import { HairSystem } from '../../hair/vendor/render/HairSystem';
import { emptyFieldSample, hairField } from '../../hair/vendor/render/scalpMap';
import { readBase, baseTriangles, fromHead, toHead, type HairHeadJson } from './head';
import { ROOTS_OVER, SkinIndex, type Binding, type CardRest } from './fit';
// (the binding, the cards' rest and their anchors by the Rust port, wasm/accra-hair: the same answers to the bit;
// Kobina, 13 Dec 2026, "rust/wasm from TS is very important to me". An init with `ts` keeps fit.ts's, for the A/B)
import initHair, * as hairGlue from '../../wasm/hair/accra_hair.js';
import { GrowKitWasm, PlacingWasm, SkinIndexWasm, nearAnchorsWasm, slimCards, slimStrands, trimAtSlitsWasm, useHairWasm } from './fitWasm';
import { hairStyle } from './styles';
import { scalpConfigOf } from './hairline';
import type { GrowRequest, Grown, GrownCards, GrownStrands, HairPlaced, HairReply, HairRequest, HairScalp, PlaceRequest, PlacedSet } from './protocol';
import { nearAnchors, placeCtx, placeHair, placeMemo, rootSphere, SET_REACH, type PlaceCards, type PlaceCtx, type PlaceMemo, type PlaceSet } from './place';
import type { RootKeep, ShellGarment } from './fit';
import type { HatVolume } from './hat';

interface Ctx {
  json: HairHeadJson;
  hs: HairSystem;
  roots: ScalpCandidates;
  /** hm08's base vertices in his head space, and their normals */
  hp: Float32Array; hn: Float32Array;
  /** hm08's triangles above the cut, for binding the strands' roots (fit.ts; its Rust port unless the init said `ts`) */
  skin: SkinIndex | SkinIndexWasm;
  /** and down to the chest (the warp's box), for the cards that hang onto the body */
  body: SkinIndex | SkinIndexWasm;
  /** each base vertex's neighbours along its triangles' edges (CSR: `nb[at[v]..at[v + 1]]`), to soften the paint (null
   *  with the kit, which keeps its own) */
  ring: { at: Uint32Array; nb: Uint32Array } | null;
  /** grow.ts's own loops in Rust (fitWasm.ts GrowKitWasm: the same answers to the bit); null with init's `ts` */
  kit: GrowKitWasm | null;
  /** his scalp on this head, before a character's own (the ears' zone at hm08's ears) */
  scalp0: ScalpConfig;
  /** the last scalp set (a grow sets it again only when it changes) */
  scalpKey: string;
  /** the scalp map last sent (scalpHash): a grow whose map is the same sends none, the page keeps that one */
  scalpSent: string;
}
let ctx: Ctx | null = null;

const post = (r: HairReply, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(r, transfer);

/** the placing kept here (init's `place`: a crowd's person, place.ts): the context, what it keeps between placings, the
 *  style grown last as placing reads it (copies: the grown's own arrays go to the page), and what it is placed on */
interface Placing {
  ctx: PlaceCtx; memo: PlaceMemo;
  kept: { id: number; sets: { bind: GrownStrands['bind']; rnd: Float32Array; count: number; kind: 'head' | 'face'; keep: RootKeep | null }[];
    cards: { pos: Float32Array; nrm: Int8Array; tan: Int8Array; rest: GrownCards['rest'] } | null } | null;
  pos: Float32Array | null; clothes: ShellGarment[] | null; hat: HatVolume | null;
  /** the placing in Rust (wasm/accra-hair, fitWasm.ts PlacingWasm: the same answers to the bit), which keeps its own
   *  copies of the above; null with init's `ts` (fit.ts, place.ts and hat.ts, for the A/B) */
  wasm: PlacingWasm | null;
}
let placing: Placing | null = null;
/** init's `ts`: the placing by place.ts itself, not its Rust port */
let placeTs = false;

async function init(root: string, place = false, ts = false): Promise<void> {
  if (!ts) { const hx = await initHair(); useHairWasm(hairGlue, () => hx.memory); }
  placeTs = ts;
  const Index = ts ? SkinIndex : SkinIndexWasm;
  const get = (f: string) => fetch(root + f).then((r) => { if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.arrayBuffer(); });
  const [jsonText, headBuf, scalpBuf, sdfBuf, baseBuf] = await Promise.all([
    fetch(root + 'head.json').then((r) => { if (!r.ok) throw new Error(`head.json: HTTP ${r.status}`); return r.text(); }),
    get('head.bin'), get('scalp.bin'), get('head_sdf.bin'), get('../base.bin'),
  ]);
  const json = JSON.parse(jsonText) as HairHeadJson;
  setHeadField(decodeSdfGrid(sdfBuf));
  // his scalp on this head: his hairline (hm08's brow is where his reference face's is), the ears' zone moved to hm08's
  const sc = cloneScalpConfig(DEFAULT_SCALP);
  sc.ears = { ...sc.ears, y: json.scalp.ears.y, z: json.scalp.ears.z };
  setScalpConfig(normalizeScalpConfig(cloneScalpConfig(sc)));
  // his face kit on this head: its landmarks are a table his functions read as they run (set them for yours, his
  // README says): hm08's, measured by the head tool
  Object.assign(FACE_LANDMARKS as unknown as Record<string, unknown>, json.face);
  const head = decodeHeadAsset(headBuf), scalp = decodeHeadAsset(scalpBuf);
  const hs = new HairSystem(head, scalp, new THREE.Texture(), new THREE.Texture());
  const base = readBase(baseBuf), { normals } = baseTriangles(base);
  const { tri } = baseTriangles(base);
  // (the base on his head, its rings and his roots' cache made over by the kit in Rust, unless the init said `ts`)
  ctx?.kit?.free();
  const kit = ts ? null : new GrowKitWasm(json, base.pos, base.n, tri);
  overRoots(hs, kit);
  let hp: Float32Array;
  const hn = new Float32Array(base.n * 3);
  if (kit) { hp = kit.hp; hn.set(normals.subarray(0, base.n * 3)); }
  else {
    hp = new Float32Array(base.n * 3);
    for (let v = 0; v < base.n; v++) {
      toHead(json, base.pos[v * 3], base.pos[v * 3 + 1], base.pos[v * 3 + 2], hp, v * 3);
      hn.set(normals.subarray(v * 3, v * 3 + 3), v * 3);
    }
  }
  const chest = [0, 0, 0];
  fromHead(json, 0, -0.62, 0, chest);
  ctx = { json, hs, roots: scalpCandidates(head.positions), hp, hn, skin: new Index(base.pos, tri, json.cut.y), body: new Index(base.pos, tri, chest[1]), ring: kit ? null : ringsOf(base.n, tri), kit, scalp0: sc, scalpKey: '', scalpSent: '' };
  placeFrom = { json, baseBuf };
}

// ---- Adam's pool (13 Dec 2026): a crowd's people share a few of these workers (pool.ts RoutedPool), each person a slot
//      of its own: what is read at init (the head, the scalp, the base, his hair system) once a worker, and a slot's own
//      only what is its person's: its placing (place.ts's context, what it keeps, the style it grew last, what it is
//      placed on) and the scalp map last sent to its page. A slot's state is put in place as its request is answered
//      (one at a time: grow and place run through without waiting), so the code below is as it was for one person.
//      A worker's one person (the window's) is slot 0, as before.
/** what a slot's placing is made from (init's) */
let placeFrom: { json: HairHeadJson; baseBuf: ArrayBuffer } | null = null;
let sharedPlaceCtx: PlaceCtx | null = null;
const slots = new Map<number, { placing: Placing | null; scalpSent: string }>();

/** the style grown (before its arrays go to the page) kept for placing: its sets' bindings, its cards as grown; the
 *  cards' nearest anchors onto it */
function keepGrown(p: Placing, g: Grown): void {
  if (p.wasm) {
    // (the Rust port keeps its copies in its own memory)
    p.wasm.keep(g);
    g.near = g.cards ? nearAnchorsWasm(p.ctx, g.cards.pos) : null;
    return;
  }
  const copy = (b: GrownStrands['bind']) => ({ count: b.count, tri: b.tri.slice(), bary: b.bary.slice(), lift: b.lift.slice(), vertex: b.vertex.slice() });
  const sets: NonNullable<Placing['kept']>['sets'] = [];
  if (g.strands) sets.push({ bind: copy(g.strands.bind), rnd: g.strands.rnd.slice(), count: g.strands.count, kind: 'head', keep: null });
  if (g.face) sets.push({ bind: copy(g.face.bind), rnd: g.face.rnd.slice(), count: g.face.count, kind: 'face', keep: null });
  const c = g.cards;
  p.kept = { id: g.id, sets, cards: c ? { pos: c.pos.slice(), nrm: c.nrm.slice(), tan: c.tan.slice(), rest: c.rest ? { vertex: c.rest.vertex.slice(), bind: copy(c.rest.bind) } : null } : null };
  // (a new style's roots stand on other vertices)
  p.memo.turnVerts = null;
  g.near = c ? (ctx?.skin instanceof SkinIndexWasm ? nearAnchorsWasm(p.ctx, c.pos) : nearAnchors(p.ctx, c.pos)) : null;
}

/** the style kept placed on what was given last (null: nothing grown, or no positions yet), as runtime.ts fit places
 *  it on the page, into new arrays the page takes */
function placeNow(p: Placing, seq: number): { placed: HairPlaced; transfer: Transferable[] } | null {
  if (p.wasm) return p.wasm.place(seq);
  const k = p.kept;
  if (!k || !p.pos) return null;
  const t0 = performance.now(), of = p.ctx.renderOf;
  const sets: PlaceSet[] = k.sets.map((s) => {
    const root = new Float32Array(s.count * 4);
    // (w: the root's render vertex, as StrandMesh.carry writes it)
    for (let r = 0; r < s.count; r++) root[r * 4 + 3] = of[s.bind.vertex[r]];
    return { bind: s.bind, rnd: s.rnd, root, rot: new Float32Array(s.count * 4), keep: s.keep, kind: s.kind };
  });
  const spheres = new Map<PlaceSet, PlacedSet['sphere']>();
  const c = k.cards, n = c ? c.pos.length / 3 : 0;
  const cards: PlaceCards | null = c ? { ...c, outPos: new Float32Array(n * 3), outNrm: new Int8Array(n * 4), outTan: new Int8Array(n * 4) } : null;
  const r = placeHair(p.ctx, p.memo, p.pos, sets, cards, p.clothes, p.hat, (s) => spheres.set(s, rootSphere(s.root, s.bind.count, SET_REACH[s.kind])));
  sets.forEach((s, i) => { k.sets[i].keep = s.keep; });
  const out = (kind: 'head' | 'face'): PlacedSet | null => { const s = sets.find((x) => x.kind === kind); return s ? { root: s.root, rot: s.rot, sphere: spheres.get(s) ?? null } : null; };
  let cs: HairPlaced['cards'] = null;
  if (cards) {
    // (three's sphere over the cards as placed, as the stage makes it, and the swing's and the wind's reach past them)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(cards.outPos, 3));
    g.computeBoundingSphere();
    const b = g.boundingSphere!;
    cs = { pos: cards.outPos, nrm: cards.outNrm, tan: cards.outTan, sphere: [b.center.x, b.center.y, b.center.z, b.radius + 0.15] };
  }
  const placed: HairPlaced = { id: k.id, seq, bScale: r.bScale, strands: out('head'), face: out('face'), cards: cs, rest: r.rest, hat: r.hat, ms: performance.now() - t0 };
  const transfer: Transferable[] = sets.flatMap((s) => [s.root.buffer, s.rot.buffer]);
  if (cs) transfer.push(cs.pos.buffer, cs.nrm.buffer, cs.tan.buffer);
  return { placed, transfer };
}

/** what to place on, as given (each only when it changed) */
function takePlace(p: Placing, m: PlaceRequest): void {
  if (p.wasm) { p.wasm.take(m); return; }
  if (m.pos) p.pos = m.pos;
  if (m.clothes !== undefined) p.clothes = m.clothes;
  if (m.hat !== undefined) p.hat = m.hat;
}

/** his root cache (render/HairSystem.ts rootCache: every root the head can carry, scattered evenly over its triangles,
 *  in the order his levels of detail drop them), with ROOTS_OVER times as many: his first, then as many again over each
 *  triangle less one, each group's his before its new ones. The character stretches each of hm08's triangles its own
 *  way, and the hair on it is thinned to be as thick on every one (fit.ts RootKeep): the roots a stretched triangle
 *  lacks are not there to draw, so there must be more than are drawn. Set once (a private field of his: the cache is
 *  made once and read as it is) */
interface RootCache { tri: Uint32Array; data: Float32Array; start: Uint32Array; perTri: Uint16Array }
function overRoots(hs: HairSystem, kit: GrowKitWasm | null): void {
  const own = hs as unknown as { rootCache(): RootCache; roots: RootCache | null };
  if (kit) { own.roots = kit.overRoots(own.rootCache(), ROOTS_OVER); return; }
  const R = own.rootCache(), groups = R.start.length - 1;
  // (his generator, mulberry32, and his group number: the share a level keeps, from two of the three random numbers)
  const rng = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const groupOf = (r1: number, r3: number) => { const f = Math.fround(Math.fround(Math.fround(r3) * Math.fround(7.31)) + Math.fround(Math.fround(r1) * Math.fround(3.7))); return Math.min(groups - 1, Math.floor((f - Math.floor(f)) * groups)); };
  const tri: number[] = [], data: number[] = [], group: number[] = [];
  const perTri = new Uint16Array(R.perTri.length);
  for (let t = 0; t < R.perTri.length; t++) {
    const r = rng(t * 2246822519 + 31), want = R.perTri[t] * (ROOTS_OVER - 1);
    const n = Math.floor(want) + (r() < want - Math.floor(want) ? 1 : 0);
    perTri[t] = Math.min(65535, R.perTri[t] + n);
    for (let k = 0; k < n; k++) {
      let a = r(), b = r();
      if (a + b > 1) { a = 1 - a; b = 1 - b; }
      const r1 = r(), r2 = r(), r3 = r();
      tri.push(t * 3); data.push(a, b, r1, r2, r3); group.push(groupOf(r1, r3));
    }
  }
  const size = new Uint32Array(groups), start = new Uint32Array(groups + 1);
  for (const g of group) size[g]++;
  for (let g = 0; g < groups; g++) start[g + 1] = start[g] + (R.start[g + 1] - R.start[g]) + size[g];
  const total = start[groups], outTri = new Uint32Array(total), outData = new Float32Array(total * 5);
  const at = start.slice(0, groups);
  for (let g = 0; g < groups; g++) for (let k = R.start[g]; k < R.start[g + 1]; k++) { const o = at[g]++; outTri[o] = R.tri[k]; outData.set(R.data.subarray(k * 5, k * 5 + 5), o * 5); }
  for (let k = 0; k < group.length; k++) { const o = at[group[k]]++; outTri[o] = tri[k]; for (let j = 0; j < 5; j++) outData[o * 5 + j] = data[k * 5 + j]; }
  own.roots = { tri: outTri, data: outData, start, perTri };
}

/** his scalp map's outline is any hair's (the head's, the sideburns', the face's), and his skin paints the brows'
 *  hairs wherever that outline is near their band (render/headMaterial.ts brows: up to 9 mm off it and 6 mm past the
 *  tail), so where the head's hair came that near the brows (a long or tilted brow, the temples brought down or
 *  forward), brow hairs were painted in the head's hair (Kobina, 21 Nov 2026: "the eyebrow sometime draws hair in the
 *  head hair"; the PoC's too). The brows have no cover on the map (the skin paints them itself): near them, a texel
 *  whose outline is not the brows' own is given at least the least cover there is (1 of 255, nothing to see), the
 *  brows' own none, and the paint draws brows only where there is none (paint.ts) */
function ownBrows(hs: HairSystem, faces: Uint8Array, face: FaceConfig): void {
  const b = face.brows;
  if (!(b.density > 0)) return;
  const pts = (hs.scalpMap as unknown as { points: Float32Array | null }).points;
  if (!pts) return;
  const reach = b.spacing * 0.5 + b.length + 0.008, fs = emptyFaceSample();
  for (let t = 0, n = pts.length / 3; t < n; t++) {
    const x = pts[t * 3], y = pts[t * 3 + 1], z = pts[t * 3 + 2];
    // (his paint's zone: the brows' height, the face's front, out to just past the tail)
    if (!(z >= 0.039) || y < -0.013 || y > 0.06 || Math.abs(x) > reach) continue;
    if (faces[t * 4] === 0) continue;
    // (the brows' own, and a texel's width round them (their outline falls from -0.2 to -1 in a millimetre: the map is
    // read filtered, and a flag on the texel next to theirs would eat into their tail), have none, the head's hair's
    // too where it overlaps theirs; every other outline here has some)
    faceHair(face, x, y, z, fs);
    if (fs.part === 3 && fs.edge > -0.95) faces[t * 4 + 2] = 0;
    else if (faces[t * 4 + 2] === 0) faces[t * 4 + 2] = 1;
  }
}

/** his scalp map's faces hashed, two 32-bit lanes and the size: whether a grow's map is the one sent last */
function scalpHash(faces: THREE.DataTexture[], n: number): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (const f of faces) {
    const d = f.image.data as Uint8Array;
    const w = d.byteOffset & 3 ? Uint32Array.from({ length: d.length >> 2 }, (_, i) => d[4 * i] | d[4 * i + 1] << 8 | d[4 * i + 2] << 16 | d[4 * i + 3] << 24)
      : new Uint32Array(d.buffer, d.byteOffset, d.length >> 2);
    for (let i = 0; i < w.length; i++) {
      const x = w[i];
      a = Math.imul(a ^ x, 0x01000193);
      b = Math.imul(b ^ (x >>> 16 | x << 16), 0x85ebca6b) ^ (b >>> 13);
    }
  }
  return `${n}:${a >>> 0}:${b >>> 0}`;
}

/** a character's scalp over his on this head: the hairline (a preset, his sliders over it), the ears' zone, the
 *  sideburns; set before a grow when it changed (his generator reads the scalp it was last given) */
function applyScalp(c: Ctx, own: HairScalp | undefined): void {
  const key = JSON.stringify(own ?? {});
  if (key === c.scalpKey) return;
  c.scalpKey = key;
  setScalpConfig(scalpConfigOf(c.scalp0, own));
}

/** each vertex's neighbours along the triangles' edges (an edge two triangles share is listed twice) */
function ringsOf(n: number, tri: Uint32Array): { at: Uint32Array; nb: Uint32Array } {
  const at = new Uint32Array(n + 1);
  for (let i = 0; i < tri.length; i++) at[tri[i] + 1] += 2;
  for (let v = 0; v < n; v++) at[v + 1] += at[v];
  const nb = new Uint32Array(at[n]), fill = at.slice(0, n);
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = tri[t + k], b = tri[t + (k + 1) % 3];
    nb[fill[a]++] = b; nb[fill[b]++] = a;
  }
  return { at, nb };
}

/** the cards' vertices within 8 cm of the skin, bound to the base body (fit.ts restCards): the hair that lies on the
 *  scalp, the neck, the shoulders and the back, or hangs by them, rests on any body's */
function restOf(c: Ctx, pos: Float32Array): CardRest | null {
  if (c.body instanceof SkinIndexWasm) return c.body.restOf(c.json, pos, 0.08);
  const n = pos.length / 3;
  if (!n) return null;
  const bind = c.body.bind(c.json, pos, 0.08), ids = Array.from({ length: n }, (_, v) => v);
  const keep = ids.filter((i) => !Number.isNaN(bind.lift[i]));
  const pick = <T extends Float32Array | Uint32Array>(a: T, k: number, make: (n: number) => T): T => {
    const o = make(keep.length * k);
    keep.forEach((i, j) => { for (let q = 0; q < k; q++) o[j * k + q] = a[i * k + q]; });
    return o;
  };
  return {
    vertex: Uint32Array.from(keep.map((i) => ids[i])),
    bind: { count: keep.length, tri: pick(bind.tri, 3, (m) => new Uint32Array(m)), bary: pick(bind.bary, 3, (m) => new Float32Array(m)), lift: pick(bind.lift, 1, (m) => new Float32Array(m)), vertex: pick(bind.vertex, 1, (m) => new Uint32Array(m)) },
  };
}

/** the cards: his level's, the stand-ins asked for, an afro's body (tools/hair/bake.ts build(), kept in head space) */
/** the face's strands Clay's stand-in cards are made from: those of the parts asked for (STRAND_PARTS' order, 1-based in
 *  aRnd.w: 1 the beard, 2 the moustache, 4 the sideburns), as one group with no lashes (faceCum) */
function faceStrandsOf(geo: THREE.InstancedBufferGeometry, parts: number[]): { geo: THREE.InstancedBufferGeometry; cum: Uint32Array } {
  const out = new THREE.InstancedBufferGeometry(), rnd = geo.getAttribute('aRnd') as THREE.InstancedBufferAttribute | undefined;
  const keep: number[] = [];
  if (rnd && parts.length) for (let i = 0; i < rnd.count; i++) if (parts.includes(Math.round(rnd.array[4 * i + 3]))) keep.push(i);
  if (keep.length) {
    for (const [k, a] of Object.entries(geo.attributes)) {
      if (!(a instanceof THREE.InstancedBufferAttribute)) { out.setAttribute(k, a); continue; }
      const w = a.itemSize, src = a.array as Float32Array, dst = new Float32Array(keep.length * w);
      keep.forEach((i, j) => { for (let c = 0; c < w; c++) dst[j * w + c] = src[i * w + c]; });
      out.setAttribute(k, new THREE.InstancedBufferAttribute(dst, w));
    }
    out.instanceCount = keep.length;
  }
  const cum = new Uint32Array(65).fill(keep.length);
  cum[0] = 0;
  return { geo: out, cum };
}

function cardsOf(hs: HairSystem, asset: ReturnType<typeof generateHair>, lod: number, as: 'strands' | 'cards', faceCards: boolean): GrownCards | null {
  const cards = asset.lods[lod];
  // Clay's stand-in cards carry the face's hair too; the brows and the lashes are ours (strands, or the skin's paint),
  // and so are the beard and the moustache wherever their strands are drawn: only what the level asks for goes in
  const h = hs as unknown as {
    faceStrandGeometry: THREE.InstancedBufferGeometry; faceCum: Uint32Array; dropStandIns(): void;
    standIn(l: number): { opaque: THREE.BufferGeometry; cards: number } | null;
    hasMass: boolean; hairVisibleValue: boolean; parts: { hair: boolean }; massGeometry: THREE.BufferGeometry;
  };
  const faceGeo = h.faceStrandGeometry, faceCum = h.faceCum, only = faceStrandsOf(faceGeo, faceCards ? [1, 2, 4] : []);
  h.faceStrandGeometry = only.geo;
  h.faceCum = only.cum;
  h.dropStandIns();
  let stand: { opaque: THREE.BufferGeometry; cards: number } | null;
  try { stand = h.standIn(lod); } finally { h.faceStrandGeometry = faceGeo; h.faceCum = faceCum; }
  // (an afro's body, as exportStandIns gives it, without making every level's stand-ins for it)
  const body = h.hasMass && h.hairVisibleValue && h.parts.hair ? h.massGeometry : null;
  type Part = { pos: ArrayLike<number>; nrm: ArrayLike<number> | null; nrmF?: ArrayLike<number>; tan: ArrayLike<number> | null; uv: ArrayLike<number> | null;
    data: ArrayLike<number> | null; kind: (v: number) => number; index: ArrayLike<number>; count: number; keep?: (v: number) => boolean;
    swing?: { swing: Int16Array; held: Int16Array; ride: Int16Array; rest: Uint8Array } };
  const parts: Part[] = [];
  if (cards && cards.index.length) parts.push({ pos: cards.position, nrm: cards.normal, tan: cards.tangent, uv: cards.uv, data: cards.data, kind: () => 0, index: cards.index, count: cards.index.length,
    swing: { swing: cards.swing, held: cards.held, ride: cards.ride, rest: cards.rest } });
  let standCards = 0;
  if (stand && (stand.opaque.getIndex()?.count ?? 0) > 0) {
    const g = stand.opaque;
    const tint = g.getAttribute('hTint').array as Uint8Array;
    const kind = (v: number) => (tint[v * 4 + 3] < 64 ? 2 : 1);
    // (with short hair as strands, only an afro's coat stands in: the strands are the short hair)
    const idx = g.getIndex()!.array as ArrayLike<number>, kept: number[] = [];
    for (let t = 0; t < idx.length; t += 3) if (as === 'cards' || kind(idx[t]) === 2) kept.push(idx[t], idx[t + 1], idx[t + 2]);
    standCards = as === 'cards' ? stand.cards : Math.round((stand.cards * kept.length) / Math.max(1, idx.length));
    if (kept.length) parts.push({ pos: g.getAttribute('position').array as Float32Array, nrm: g.getAttribute('hNormal').array as Int8Array, tan: g.getAttribute('hTangent').array as Int8Array,
      uv: g.getAttribute('uv').array as Float32Array, data: g.getAttribute('hData').array as Uint8Array, kind, index: kept, count: kept.length });
  }
  let bodyTris = 0;
  if (body && (body.getIndex()?.count ?? 0) > 0) {
    const n = body.getAttribute('normal').array as Float32Array;
    const ao = body.getAttribute('aAO')?.array as Float32Array | undefined;
    const comb = body.getAttribute('aComb')?.array as Float32Array | undefined;
    const vc = body.getAttribute('position').count;
    const bp = body.getAttribute('position').array as Float32Array;
    const root = body.getAttribute('aRoot')?.array as Float32Array | undefined, len = body.getAttribute('aLen')?.array as Float32Array | undefined;
    const data = new Uint8Array(vc * 4);
    // (low down the body ends on the hair's outline, as his mass material cuts it: Clay's bake keeps the share per vertex)
    const sm = [0, 0, 0, 0];
    for (let v = 0; v < vc; v++) {
      data[v * 4 + 1] = (v * 97) % 255; data[v * 4 + 2] = Math.round((ao ? ao[v] : 1) * 255);
      let keep = 1;
      if (root && len && len[v] < 0) {
        const lift = Math.hypot(bp[v * 3] - root[v * 3], bp[v * 3 + 1] - root[v * 3 + 1], bp[v * 3 + 2] - root[v * 3 + 2]);
        if (lift < 0.004) { hs.scalpMap.sample(root[v * 3], root[v * 3 + 1], root[v * 3 + 2], sm); keep = Math.min(1, Math.max(0, 0.5 + (sm[0] - 0.25) * 2)); }
      }
      data[v * 4 + 3] = Math.round(keep * 255);
    }
    const bi = body.getIndex()!.array as ArrayLike<number>, kept: number[] = [];
    for (let t = 0; t < bi.length; t += 3) if (data[bi[t] * 4 + 3] > 0 || data[bi[t + 1] * 4 + 3] > 0 || data[bi[t + 2] * 4 + 3] > 0) kept.push(bi[t], bi[t + 1], bi[t + 2]);
    bodyTris = kept.length / 3;
    const tan = new Int8Array(vc * 4);
    if (comb) for (let v = 0; v < vc; v++) {
      const l = Math.hypot(comb[v * 3], comb[v * 3 + 1], comb[v * 3 + 2]) || 1;
      for (let a = 0; a < 3; a++) tan[v * 4 + a] = Math.round((comb[v * 3 + a] / l) * 127);
    }
    parts.push({ pos: bp, nrm: null, nrmF: n, tan, uv: null, data, kind: () => 3, index: kept, count: kept.length });
  }
  let vcount = 0;
  const maps = parts.map((p) => {
    const map = new Int32Array(p.pos.length / 3).fill(-1);
    for (let i = 0; i < p.count; i++) { const v = p.index[i]; if (map[v] < 0) map[v] = vcount++; }
    return map;
  });
  if (!vcount) return null;
  const pos = new Float32Array(vcount * 3), nrm = new Int8Array(vcount * 4), tan = new Int8Array(vcount * 4), uv = new Uint16Array(vcount * 2), data = new Uint8Array(vcount * 4);
  const swing = new Int16Array(vcount * 4), held = new Int16Array(vcount * 4), ride = new Int16Array(vcount * 4), rest8 = new Uint8Array(vcount);
  const index = new Uint32Array(parts.reduce((n, p) => n + p.count, 0));
  let io = 0;
  parts.forEach((p, k) => {
    const map = maps[k];
    for (let v = 0; v < map.length; v++) {
      const d = map[v];
      if (d < 0) continue;
      for (let a = 0; a < 3; a++) pos[d * 3 + a] = p.pos[v * 3 + a];
      if (p.nrm) for (let a = 0; a < 3; a++) nrm[d * 4 + a] = p.nrm[v * 4 + a];
      else if (p.nrmF) for (let a = 0; a < 3; a++) nrm[d * 4 + a] = Math.round(p.nrmF[v * 3 + a] * 127);
      nrm[d * 4 + 3] = p.kind(v);
      if (p.tan) for (let a = 0; a < 4; a++) tan[d * 4 + a] = p.tan[v * 4 + a];
      if (p.uv) for (let a = 0; a < 2; a++) uv[d * 2 + a] = Math.round(Math.min(1, Math.max(0, p.uv[v * 2 + a])) * 65535);
      if (p.data) for (let a = 0; a < 4; a++) data[d * 4 + a] = p.data[v * 4 + a];
      if (p.swing) {
        for (let a = 0; a < 4; a++) { swing[d * 4 + a] = p.swing.swing[v * 4 + a]; held[d * 4 + a] = p.swing.held[v * 4 + a]; ride[d * 4 + a] = p.swing.ride[v * 4 + a]; }
        rest8[d] = p.swing.rest[v];
      }
    }
    for (let i = 0; i < p.count; i++) index[io++] = map[p.index[i]];
  });
  return { pos, nrm, tan, uv, data, index, swing, held, ride, rest8, cards: cards?.cards ?? 0, standIns: standCards, body: bodyTris, rest: null };
}

/** a strand mesh's instances and its material's numbers, copied out of his geometry */
function strandsOf(c: Ctx, mesh: THREE.Mesh, segments: number, facial: boolean): GrownStrands | null {
  const g = mesh.geometry as THREE.InstancedBufferGeometry;
  const a = (k: string) => g.getAttribute(k) as THREE.InstancedBufferAttribute | undefined;
  const root = a('aRoot');
  const count = root?.count ?? 0;
  if (!count) return null;
  const copy = (k: string) => { const at = a(k); return at ? Float32Array.from(at.array as Float32Array) : undefined; };
  const u = (mesh.material as THREE.ShaderMaterial).uniforms;
  const uniforms: Record<string, number | number[]> = {};
  const keys = facial ? ['uStrandBend', 'uStrandWidth', 'uPartCurl', 'uPartBody', 'uPartFlags', 'uPartColor', 'uFaceTurns'] : ['uStrandBend', 'uStrandWidth', 'uShellLean', 'uShellWaves', 'uGatherWave', 'uCrown', 'uEdgeNoise'];
  for (const k of keys) {
    const v = u[k]?.value;
    if (v === undefined) continue;
    if (typeof v === 'number') uniforms[k] = v;
    else if (Array.isArray(v)) uniforms[k] = v.flatMap((x: THREE.Vector4) => [x.x, x.y, x.z, x.w]);
    else if (v instanceof THREE.Vector3) uniforms[k] = [v.x, v.y, v.z];
  }
  const root0 = copy('aRoot')!, rnd = copy('aRnd')!;
  let bind: Binding;
  if (c.skin instanceof SkinIndexWasm) bind = c.skin.bindOnSkin(c.json, root0, facial ? rnd : null);
  else { bind = c.skin.bind(c.json, root0); onTheSkin(bind.lift, facial ? rnd : null); }
  return {
    count, segments, uniforms, bind,
    root: root0, nrm: copy('aNrm')!, comb: copy('aComb')!, rnd, map: copy('aMap')!,
    gather: facial ? undefined : copy('aGather'),
    len: facial ? copy('aLen') : undefined, lift: facial ? copy('aLift') : undefined, pull: facial ? copy('aPull') : undefined,
  };
}

/** the roots onto the character's skin. His strands grow on the hair's head, hm08's limit surface (hair_head.mjs: two
 *  Loop subdivisions), and are bound to hm08's base triangles with their lift off them; the character's skin is drawn
 *  on those triangles, and where it is convex the limit surface lies inside them: on the crown by 0.2 to 2.4 mm (median
 *  0.9), changing over each triangle. Kept, the lift buried each root that deep under the skin, and short hair lying
 *  along the scalp (a buzz cut's, lean 0.9: it rises 0.4 mm a millimetre) showed only where it came out, in patches
 *  as the triangles run, rows and columns (Kobina, 21 Nov 2026: "the chequer board pattern on the head"). A root under
 *  the skin is put on it; one above stays. Not the lashes' (parts 5 and 6, `rnd` w): they are set on the lids' rims as
 *  his face kit sets them */
function onTheSkin(lift: Float32Array, rnd: Float32Array | null): void {
  for (let r = 0; r < lift.length; r++) {
    if (!(lift[r] < 0)) continue;
    if (rnd && rnd[r * 4 + 3] > 4.5) continue;
    lift[r] = 0;
  }
}

/** where the brows' slits are (his face.ts faceHair: notches at 0.78, 0.64 and 0.5 of the brow's length, by |x|), the
 *  middle of each in x in his head space: both brows', or one's (`slitSide`, the character's own left or right; + x
 *  is the left) */
function slitPlaces(b: BrowParams & { slitSide?: unknown }): number[] {
  const out: number[] = [];
  if (!(b.slits > 0) || !(b.density > 0)) return out;
  const sides = b.slitSide === 'left' ? [1] : b.slitSide === 'right' ? [-1] : [1, -1];
  for (let i = 0; i < Math.round(b.slits); i++) for (const sx of sides) out.push(sx * (b.spacing * 0.5 + (0.78 - i * 0.14) * b.length));
  return out;
}

/** the brows' slits on one side (Kobina, 20 Nov 2026). His slits are both brows' (faceHair, by |x|), so one side's
 *  are his face groom's razor lines instead (faceCutEdge), down the brow at the same places and the same width, on
 *  his head's skin where his scalp map meets it (the distance field's surface): the map's outline, which the skin's
 *  paint draws the brows by, and the brows' strands' roots both lose them there and only there. */
function slitSides(f: FaceConfig): FaceConfig {
  const b = f.brows as BrowParams & { slitSide?: unknown };
  if (!(b.slits > 0) || (b.slitSide !== 'left' && b.slitSide !== 'right')) return f;
  const browY = FACE_LANDMARKS.browY as number;
  const cuts: GroomOp[] = slitPlaces(b).flatMap((x, i) => {
    const points: number[] = [];
    for (let y = browY - 0.016; y <= browY + 0.032; y += 0.001) {
      const z = frontZ(x, y);
      if (z !== null) points.push(x, y, z);
    }
    // (his slit: gone within 1.1 mm of its middle; this line's 1.9 mm and its soft edge, the same)
    return points.length >= 6 ? [{ kind: 'razor' as const, id: -1 - i, stroke: -1, points, width: 0.0019 }] : [];
  });
  return { ...f, brows: { ...b, slits: 0 }, groom: [...(f.groom ?? []), ...cuts] };
}

/** the brow hairs cut where they cross a slit: a razor down the brow takes every hair over its line, but his brow
 *  hairs lie along the brow from roots before the slit and, kept whole, cover it (his own slits read only from an
 *  angle). Each stops at the slit's edge: its reach along the brow (his strand shader: 0.94 of its length along the
 *  grain at the brows' lean, 0.72 to 1 of it by its random length) no further than the room before it. */
function trimAtSlits(f: GrownStrands, slits: number[]): void {
  if (!slits.length || !f.len) return;
  const HALF = 0.0011;
  for (let i = 0; i < f.count; i++) {
    if (Math.round(f.rnd[i * 4 + 3]) !== 3) continue;
    const x = f.root[i * 3], cx = f.comb[i * 3];
    const along = 0.94 * Math.abs(cx) * (0.72 + 0.28 * f.rnd[i * 4]);
    if (along < 1e-3) continue;
    for (const sx of slits) {
      const dx = sx - x;
      // (the other brow's, or behind the hair, or under its root)
      if (sx * x <= 0 || dx * cx <= 0 || Math.abs(dx) <= HALF) continue;
      const room = (Math.abs(dx) - HALF) / along;
      if (f.len[i] > room) f.len[i] = Math.max(0.0003, room);
    }
  }
}
/** his head's skin met from in front at (x, y): the distance field's surface, z in his head space (null: none there) */
function frontZ(x: number, y: number): number | null {
  let z = 0.16;
  for (let s = 0; s < 80 && z > 0; s++) {
    const d = hairCollisionSdf(x, y, z);
    if (d < 1e-4) return z;
    z -= Math.max(d, 1e-4);
  }
  return null;
}

function grow(req: GrowRequest): { grown: Grown; mapKey: string } {
  const c = ctx!;
  const t0 = performance.now();
  const hs = c.hs;
  applyScalp(c, req.scalp);
  hs.show(req.show);
  const slits = slitPlaces(req.face.brows);
  req = { ...req, face: slitSides(req.face as FaceConfig) };
  hs.setFace(req.face as FaceConfig);
  const base = req.style ? hairStyle(req.style) : undefined;
  if (req.style && !base) throw new Error(`no hairstyle ${req.style}`);
  // (no style: his buzz cut's field with the head's own hair hidden, so the face's hair still has a field to grow in)
  const style = resolveStyle(base ?? hairStyle('buzz-cut')!, base ? req.settings : {});
  if (!base) hs.show({ ...req.show, hair: false, sideburns: false });
  const asset = generateHair(style, c.roots, req.edits);
  hs.setStyle(asset);
  const priv = hs as unknown as { strandDetail: number; faceDetail: number; edgeNoise: { value: number } };
  // (within the level's cost: his cards as one quad a row, a level coarser when that is far over it still, and the rest
  // of the way by leaving cards out)
  const most = req.most;
  let lod = req.lod, cards = base ? cardsOf(hs, asset, lod, req.as, !!req.faceCards) : null;
  if (cards && most) {
    // (a cut keeps two cards in three at least before the next level is taken)
    for (let c: GrownCards | null = cards; ; c = cardsOf(hs, asset, ++lod, req.as, !!req.faceCards)) {
      if (!c) { cards = null; break; }
      const whole = slimCards(c, 1e9);
      if (!whole) { cards = null; break; }
      if (whole.index.length / 3 > most.cards * 1.5 && lod < most.coarsest) continue;
      cards = whole.index.length / 3 > most.cards ? slimCards(c, most.cards) : whole;
      break;
    }
  }
  if (cards) cards.rest = restOf(c, cards.pos);
  let strands = base && req.as === 'strands' ? strandsOf(c, hs.strands, priv.strandDetail, false) : null;
  let face = strandsOf(c, hs.faceStrands, priv.faceDetail, true);
  if (most) {
    if (strands) strands = slimStrands(strands, most.strands, most.segments, most.wider);
    if (face) face = slimStrands(face, most.strands, most.segments, most.wider);
  }
  if (face && req.show.brows) (c.kit ? trimAtSlitsWasm : trimAtSlits)(face, slits);
  if (strands) strands.uniforms.uEdgeNoise = priv.edgeNoise.value;
  // his scalp map's six faces, one after another; none when they are the ones sent last (the page keeps those on the GPU,
  // runtime.ts take: a person's map comes out the same at each grow of the same scalp and style, a level's switch's)
  const sm = hs.scalpMap as unknown as { size: number; faces: THREE.DataTexture[]; centre: THREE.Vector3 };
  const n = sm.size, mapKey = c.kit ? c.kit.hash(sm.faces, n) : scalpHash(sm.faces, n), mapSame = mapKey === c.scalpSent;
  // (the whole map made either way when grows are kept, growCached: a later person's or switch's copy may need it)
  const whole = !mapSame || growCache.most > 0;
  const faces = new Uint8Array(whole ? 6 * n * n * 4 : 0);
  if (whole) sm.faces.forEach((f, i) => faces.set(f.image.data as Uint8Array, i * n * n * 4));
  // the skin's paint at hm08's vertices: the combing direction in the skin's plane, the stretch, the part (as his head
  // material's aComb and aEdit, HairSystem.applyScalp)
  const nv = c.hp.length / 3, comb = new Float32Array(nv * 3), edit = new Float32Array(nv * 4), s = emptyFieldSample();
  const shown = base ? (req.show.hair ? (req.show.sideburns ? true : 'hair') : req.show.sideburns ? 'sideburns' : false) : false;
  const faceOn: FaceConfig = {
    ...req.face,
    beard: req.show.beard ? req.face.beard : { ...req.face.beard, length: 0 },
    moustache: req.show.moustache ? req.face.moustache : { ...req.face.moustache, length: 0 },
    brows: req.show.brows ? req.face.brows : { ...req.face.brows, density: 0 },
  };
  for (let v = 0; v < nv; v++) {
    const x = c.hp[v * 3], y = c.hp[v * 3 + 1], z = c.hp[v * 3 + 2];
    if (y < -0.2 || y > 0.3 || Math.abs(x) > 0.2 || Math.abs(z) > 0.2) { comb[v * 3 + 1] = -1; edit[v * 4] = 0.45; continue; }
    hairField(style, faceOn, x, y, z, s, true, shown);
    const nx = c.hn[v * 3], ny = c.hn[v * 3 + 1], nz = c.hn[v * 3 + 2];
    const d = s.dx * nx + s.dy * ny + s.dz * nz;
    const tx = s.dx - nx * d, ty = s.dy - ny * d, tz = s.dz - nz * d;
    const l = Math.hypot(tx, ty, tz) || 1;
    comb[v * 3] = tx / l; comb[v * 3 + 1] = ty / l; comb[v * 3 + 2] = tz / l;
    // (y: the coverage here, for where the map's lookup from the centre grazes the skin, the throat, and for the face's
    // hair; w: the hair's length here, for the face's hair: paint.ts)
    const e = Math.min(1, Math.max(0, (s.edge + 0.2) / 1.0));
    edit[v * 4] = s.stretch; edit[v * 4 + 1] = s.cover * e * e * (3 - 2 * e); edit[v * 4 + 2] = s.part; edit[v * 4 + 3] = s.shell;
  }
  // the beard's and the moustache's coverage is the vertices' alone (paint.ts): his field's ragged line, sampled at
  // hm08's vertices some 5 mm apart, comes out blotched; two passes over the rings soften it to his line's shape
  if (c.kit) c.kit.smooth(edit);
  else for (let pass = 0, cov = new Float32Array(nv), { at, nb } = c.ring!; pass < 2; pass++) {
    for (let v = 0; v < nv; v++) cov[v] = edit[v * 4 + 1];
    for (let v = 0; v < nv; v++) {
      const part = edit[v * 4 + 2];
      if (part < 0.5 || part > 2.5 || at[v + 1] === at[v]) continue;
      let sum = 0;
      for (let i = at[v]; i < at[v + 1]; i++) sum += cov[nb[i]];
      edit[v * 4 + 1] = 0.5 * cov[v] + 0.5 * sum / (at[v + 1] - at[v]);
    }
  }
  ownBrows(hs, faces, faceOn);
  const b = req.face.brows;
  const grown: Grown = {
    id: req.id,
    style: base ? { id: style.id, name: style.name, roughness: style.roughness, softness: style.softness ?? 0.2, color: style.color, hold: style.holdLength ?? 0.1 } : null,
    cards, strands, face,
    scalp: { size: n, faces, centre: [sm.centre.x, sm.centre.y, sm.centre.z], edgeNoise: priv.edgeNoise.value },
    shell: { lean: style.shell?.lean ?? 0.9, waves: base ? style.shell?.waves ?? 0 : 0, crown: [CROWN[0] + (style.origin?.x ?? 0), CROWN[1], CROWN[2] + (style.origin?.z ?? 0)] },
    comb, edit,
    brows: {
      a: [b.spacing * 0.5, b.length, b.thickness, b.arch], b: [b.tail, Math.tan(b.tilt), req.show.brows ? b.density : 0, b.slits],
      c: [b.innerAngle ?? 0, b.innerRound ?? 0, b.innerFade ?? 0, b.outerFade ?? 0], h: b.innerHeight ?? 1,
      y: (FACE_LANDMARKS.browY as number) + 0.0015 + (b.raise ?? 0), relax: b.relax, up: 2 * Math.min(1, b.brushUp ?? 0),
    },
    ms: performance.now() - t0,
  };
  return { grown, mapKey };
}
/** the buffers a grown style is sent with (moved to the page) */
function transferOf(g: Grown): Transferable[] {
  const transfer: Transferable[] = [g.scalp.faces.buffer, g.comb.buffer, g.edit.buffer];
  const cards = g.cards;
  if (cards) transfer.push(cards.pos.buffer, cards.nrm.buffer, cards.tan.buffer, cards.uv.buffer, cards.data.buffer, cards.index.buffer, cards.swing.buffer, cards.held.buffer, cards.ride.buffer, cards.rest8.buffer);
  if (cards?.rest) transfer.push(cards.rest.vertex.buffer, cards.rest.bind.tri.buffer, cards.rest.bind.bary.buffer, cards.rest.bind.lift.buffer, cards.rest.bind.vertex.buffer);
  for (const st of [g.strands, g.face]) if (st) for (const arr of [st.root, st.nrm, st.comb, st.rnd, st.map, st.gather, st.len, st.lift, st.pull, st.bind.tri, st.bind.bary, st.bind.lift, st.bind.vertex]) if (arr) transfer.push(arr.buffer);
  return transfer;
}

// ---- Grows kept (Adam at scale, 13 Dec 2026). A grow is the request's alone (the style, its settings and edits, the
// face, what is shown, the scalp, the level's detail and form) on his head, the same for every person: the worker's
// hair, its map and its paint come out the same each time it is asked again (proved: ?hairkeepcheck=1 grows each
// answer again and compares it to the byte). Asked again they are: a person crossing a level's line that draws the
// head's hair (L0, L1, L2: hair/lod.ts) and back, 9 in 10 grows of the playground's 60 on High once warm, at some 600
// ms of the worker each. What repeats is a person's own: so each person (a slot) keeps the grows of its last two
// requests, a copy as made before its buffers go to the page (one kept for all who ask the same), and the scalp map
// once for all the grows that drew it (a person's is the same at every level: 1 to 1.5 MB of the 2.3 MB of a near
// grow). A global cap in bytes (`most`, Quality.humanHairKeep) lets the oldest go first. A request kept is answered by
// a copy of it, the map sent only when the person hasn't it, as a grow does; the placing (keepGrown, placeNow) is the
// person's own, done on the copy as on a grow.
interface KeptGrow { grown: Grown; mapKey: string; bytes: number }
/** this worker, told apart in Grown.keep */
const WORKER_ID = Math.floor(Math.random() * 2 ** 30);
/** a person's grows kept: its last two requests' */
const KEEP_A_PERSON = 2;
const growCache = {
  most: 0, bytes: 0, kept: new Map<string, KeptGrow>(), maps: new Map<string, { faces: Uint8Array; refs: number }>(),
  /** each slot's last requests' keys, the newest last */
  bySlot: new Map<number, string[]>(),
  hits: 0, misses: 0, ms: 0, set: false, check: false, checked: 0, bad: 0, badWhat: '',
};
/** where two grows differ ('' the same to the byte; id, ms and keep aside) */
function differ(a: unknown, b: unknown, at: string): string {
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
    if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b)) return at;
    const x = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), y = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    if (x.length !== y.length) return `${at} length`;
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return `${at}[${i}]`;
    return '';
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a as object), kb = Object.keys(b as object);
    if (ka.length !== kb.length) return `${at} keys`;
    for (const k of ka) {
      if (k === 'id' || k === 'ms' || k === 'keep') continue;
      const d = differ((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}.${k}`);
      if (d) return d;
    }
    return '';
  }
  return Object.is(a, b) ? '' : at;
}
/** what a grow is made of (its request less its number) */
function growKey(req: GrowRequest): string {
  const { id: _id, ...rest } = req;
  return JSON.stringify(rest);
}
function bytesOf(g: Grown): number { let n = 0; for (const b of transferOf(g)) n += (b as ArrayBuffer).byteLength; return n; }
/** a kept grow let go, and its map with the last that drew it */
function dropKept(key: string): void {
  const k = growCache.kept.get(key);
  if (!k) return;
  growCache.kept.delete(key);
  growCache.bytes -= k.bytes;
  const m = growCache.maps.get(k.mapKey);
  if (m && --m.refs <= 0) { growCache.maps.delete(k.mapKey); growCache.bytes -= m.faces.byteLength; }
}
/** a slot's request noted (its last KEEP_A_PERSON kept), and the grows no slot holds any more let go */
function noteSlot(slot: number, key: string | null): void {
  const was = growCache.bySlot.get(slot) ?? [];
  const now = key === null ? [] : [...was.filter((k) => k !== key), key].slice(-KEEP_A_PERSON);
  if (now.length) growCache.bySlot.set(slot, now); else growCache.bySlot.delete(slot);
  for (const k of was) if (!now.includes(k) && ![...growCache.bySlot.values()].some((l) => l.includes(k))) dropKept(k);
}
/** a person gone: its grows let go (unless another holds them) */
function dropSlot(slot: number): void { noteSlot(slot, null); }
/** a grow, or a copy of the same asked before (see above) */
function growCached(req: GrowRequest, slot: number): { grown: Grown; transfer: Transferable[]; mapKey: string } {
  const c = ctx!, g = growCache;
  if (g.most <= 0) {
    const { grown, mapKey } = grow(req);
    g.misses++;
    g.ms += grown.ms;
    grown.keep = keepNow();
    return { grown, transfer: transferOf(grown), mapKey };
  }
  const key = growKey(req), hit = g.kept.get(key);
  noteSlot(slot, key);
  if (hit) {
    const t0 = performance.now();
    g.hits++;
    // (the newest again, for the cap)
    g.kept.delete(key);
    g.kept.set(key, hit);
    const grown = structuredClone(hit.grown);
    grown.id = req.id;
    grown.scalp.faces = g.maps.get(hit.mapKey)!.faces.slice();
    if (g.check) {
      // (the proof: grown again, as without the copies, and compared to the byte)
      const fresh = grow(req).grown;
      g.checked++;
      const d = differ(fresh, grown, 'grown');
      if (d) { g.bad++; g.badWhat ||= d; }
    }
    if (hit.mapKey === c.scalpSent) grown.scalp.faces = new Uint8Array(0);
    grown.ms = performance.now() - t0;
    g.ms += grown.ms;
    grown.keep = keepNow();
    return { grown, transfer: transferOf(grown), mapKey: hit.mapKey };
  }
  g.misses++;
  const { grown, mapKey } = grow(req);
  g.ms += grown.ms;
  // (kept: the copy without its map, the map once)
  const faces = grown.scalp.faces;
  grown.scalp.faces = new Uint8Array(0);
  const kept: KeptGrow = { grown: structuredClone(grown), mapKey, bytes: 0 };
  grown.scalp.faces = faces;
  kept.bytes = bytesOf(kept.grown);
  const map = g.maps.get(mapKey);
  if (map) map.refs++;
  else { g.maps.set(mapKey, { faces: faces.slice(), refs: 1 }); g.bytes += faces.byteLength; }
  g.kept.set(key, kept);
  g.bytes += kept.bytes;
  // (over the cap: the oldest let go, whoever holds them)
  for (const k of [...g.kept.keys()]) {
    if (g.bytes <= g.most) break;
    dropKept(k);
    for (const [s, l] of g.bySlot) { const r = l.filter((x) => x !== k); if (r.length) g.bySlot.set(s, r); else g.bySlot.delete(s); }
  }
  // (the map sent only when the person hasn't it, as a grow does)
  if (mapKey === c.scalpSent) grown.scalp.faces = new Uint8Array(0);
  grown.keep = keepNow();
  return { grown, transfer: transferOf(grown), mapKey };
}
function keepNow(): NonNullable<Grown['keep']> {
  const g = growCache;
  return { worker: WORKER_ID, hits: g.hits, misses: g.misses, ms: g.ms, bytes: g.bytes, n: g.kept.size, checked: g.checked, bad: g.bad, badWhat: g.badWhat };
}

let ready: Promise<void> | null = null;
self.onmessage = async (e: MessageEvent<HairRequest>) => {
  const m = e.data as HairRequest & { slot?: number };
  const slot = m.slot ?? 0;
  const out = (r: HairReply, transfer: Transferable[] = []) => post(slot ? ({ ...r, slot } as unknown as HairReply) : r, transfer);
  // (a person gone: its placing's memory in the module let go)
  if (m.type === 'drop') slots.get(slot)?.placing?.wasm?.free();
  if (m.type === 'drop') { slots.delete(slot); dropSlot(slot); return; }
  if (m.type === 'init') {
    // (a pooled worker reads its files once: its later people only get a slot)
    if (!ready || !slot) ready = init(m.root, !!m.place, !!m.ts);
    if (!slot || !growCache.set) { growCache.most = m.keep ?? 0; growCache.check = !!m.keepCheck; growCache.set = true; }
    try {
      await ready;
      // (what placing reads is the pack's, the same for every slot: made once a worker)
      slots.get(slot)?.placing?.wasm?.free();
      const pc = m.place ? (sharedPlaceCtx ??= placeCtx(placeFrom!.json, placeFrom!.baseBuf)) : null;
      slots.set(slot, { placing: pc ? { ctx: pc, memo: placeMemo(), kept: null, pos: null, clothes: null, hat: null, wasm: placeTs ? null : new PlacingWasm(pc) } : null, scalpSent: '' });
      out({ type: 'ready' });
    } catch (err) { out({ type: 'error', id: -1, message: err instanceof Error ? err.message : String(err) }); }
    return;
  }
  try {
    await ready;
    // (this person's own state in place: its placing, its scalp map sent)
    const st = slots.get(slot);
    if (!st) throw new Error(`hair: no person in slot ${slot} (not started, or dropped)`);
    placing = st.placing;
    ctx!.scalpSent = st.scalpSent;
    if (m.type === 'place') {
      const p = placing;
      if (!p) throw new Error("place: the worker wasn't started for placing (init's place)");
      takePlace(p, m);
      const r = placeNow(p, m.seq);
      out({ type: 'placed', seq: m.seq, placed: r?.placed ?? null }, r?.transfer ?? []);
      return;
    }
    const { grown, transfer, mapKey } = growCached(m, slot);
    // (placed here too: kept, and placed on what was given, before it goes)
    const p = placing;
    if (p) {
      keepGrown(p, grown);
      const r = placeNow(p, -1);
      grown.placed = r?.placed ?? null;
      if (grown.near) transfer.push(grown.near.at.buffer, grown.near.w.buffer);
      if (r) transfer.push(...r.transfer);
    }
    out({ type: 'grown', grown }, transfer);
    // (the map sent: the next grow's, if the same, goes without it)
    ctx!.scalpSent = st.scalpSent = mapKey;
  } catch (err) {
    out({ type: 'error', id: m.type === 'place' ? -2 - m.seq : m.id, message: err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err) });
  }
};
