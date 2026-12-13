// The hair placed on a character (moved out of runtime.ts fit, 7 Dec 2026, unchanged), so the page (the window's stage)
// and the hair's worker (grow.ts: a crowd's person, Kobina: "move it", the level switch's work off the main thread) run
// the same code: the bound roots onto hm08's triangles as the character has them, as thick on each, the cards warped
// through the anchors and laid back out on the body and on the clothes worn, the rule of a hat over both. What it
// places on is the base mesh's places on the character (from its render positions) and what the hair keeps between
// placings (the warp, the roots' vertices and turns).
import { ClothesShell, HeadWarp, RootKeep, boundVertices, headScale, placeBound, restBox, restCards, vertexTris, vertexTurns, warpCards, type Binding, type CardRest, type ShellGarment, type VertexTris } from './fit';
import { baseTriangles, readBase, toHead, type HairHeadJson } from './head';
import { hatOverHair, type HatVolume } from './hat';
import { renderTopology } from '../contract';

/** what every placing reads, made once from the pack's hair head and base mesh (runtime.ts start, grow.ts init) */
export interface PlaceCtx {
  json: HairHeadJson;
  /** hm08's base places, and each base vertex's render vertex */
  basePos: Float32Array; renderOf: Uint32Array; renderSrc: Uint32Array;
  /** the anchors (base vertices, the head's first), their base places, how many are the head's, their places in his
   *  head space */
  anchorIds: Uint32Array; anchorSrc: Float32Array; anchorHead: number; anchorAt: Float32Array;
  /** the base's triangles and each vertex's triangles */
  baseTri: Uint32Array; baseVt: VertexTris;
}

/** the context from the hair head's json and the pack's base.bin */
export function placeCtx(json: HairHeadJson, base: ArrayBuffer): PlaceCtx {
  const bm = readBase(base);
  const basePos = bm.pos;
  const bt = baseTriangles(bm);
  const rt = renderTopology(base);
  const headY = (v: number) => json.fit.scale * basePos[v * 3 + 1] + json.fit.offset[1];
  // the anchors' base places; the head's first (above the neck: his head space's y > -0.12)
  const ids = [...json.anchors].sort((a, b) => headY(a) < headY(b) ? 1 : -1);
  const anchorHead = ids.filter((v) => headY(v) > -0.12).length;
  const anchorSrc = new Float32Array(ids.length * 3);
  ids.forEach((v, i) => anchorSrc.set(basePos.subarray(v * 3, v * 3 + 3), i * 3));
  const anchorAt = new Float32Array(ids.length * 3);
  ids.forEach((v, i) => toHead(json, basePos[v * 3], basePos[v * 3 + 1], basePos[v * 3 + 2], anchorAt, i * 3));
  return { json, basePos, renderOf: rt.of, renderSrc: rt.src, anchorIds: Uint32Array.from(ids), anchorSrc, anchorHead, anchorAt, baseTri: bt.tri, baseVt: vertexTris(bm.n, bt.tri) };
}

/** what the hair keeps from one placing to the next: the warp last made and the anchors it was made through (the same
 *  head places it again: a dense solve over every anchor and a lattice through them, ~100 ms), and the vertices the
 *  bound roots stand on (null: to find again, after a new grow or body hair) with their turns */
export interface PlaceMemo {
  warpMade: { src: Float32Array; dst: Float32Array; warp: HeadWarp } | null;
  turnVerts: Uint32Array | null;
  turns: Float32Array | null;
}
export const placeMemo = (): PlaceMemo => ({ warpMade: null, turnVerts: null, turns: null });

/** a set of bound roots (the head's short hair, the face's, the body's): its binding and randoms as grown, where its
 *  roots and turns go (aBRoot 4 a root: xyz and its render vertex, left as it is; aBRot 4), its share kept (made at the
 *  first placing) */
export interface PlaceSet { bind: Binding; rnd: ArrayLike<number>; root: Float32Array; rot: Float32Array; keep: RootKeep | null; kind: 'head' | 'face' | 'body' }
/** the cards as grown (his head space) and where they go placed */
export interface PlaceCards { pos: Float32Array; nrm: Int8Array; tan: Int8Array; rest: CardRest | null; outPos: Float32Array; outNrm: Int8Array; outTan: Int8Array }
export interface Placed {
  /** the head's size against the base's, over his head's scale (the strands' uBScale) */
  bScale: number;
  /** cards pushed back out (restCards), the clothes' time and triangles (null: no cards) */
  rest: { rested: number; clothesMs: number; clothesTris: number } | null;
  hat: { hidden: number; inside: number; pressed: number } | null;
}

/** each base vertex's place on the character, from its render positions (3 a render vertex) */
export function basePlaces(c: PlaceCtx, renderPos: ArrayLike<number>): Float32Array {
  const of = c.renderOf, nv = c.basePos.length / 3, cpos = new Float32Array(nv * 3);
  for (let v = 0; v < nv; v++) { const r = of[v] * 3; cpos[v * 3] = renderPos[r]; cpos[v * 3 + 1] = renderPos[r + 1]; cpos[v * 3 + 2] = renderPos[r + 2]; }
  return cpos;
}

/** the hair onto the character (its render positions): the sets' roots and turns, each set handed to `placedSet` as
 *  soon as it is placed (before the hat's rule: its bounds are its roots as bound), the cards, the hat */
export function placeHair(c: PlaceCtx, memo: PlaceMemo, renderPos: ArrayLike<number>, sets: PlaceSet[], cards: PlaceCards | null,
  clothes: readonly ShellGarment[] | null, hat: HatVolume | null, placedSet: (s: PlaceSet) => void = () => {}): Placed {
  const { json: j, basePos: bp, anchorSrc: src } = c;
  const nv = bp.length / 3, cpos = basePlaces(c, renderPos);
  const dst = new Float32Array(src.length);
  c.anchorIds.forEach((v, i) => dst.set(cpos.subarray(v * 3, v * 3 + 3), i * 3));
  const bScale = headScale(src, dst, c.anchorHead) / j.fit.scale;
  // (each root turned as the skin round it turns: its corners' turns, blended, so short hair's grain runs on smoothly
  // from one of hm08's triangles to the next)
  let turns: Float32Array | undefined;
  if (sets.length) {
    memo.turnVerts ??= boundVertices(sets.map((s) => s.bind), nv);
    if (!memo.turns || memo.turns.length !== nv * 4) memo.turns = new Float32Array(nv * 4);
    vertexTurns(c.baseVt, c.baseTri, bp, cpos, memo.turnVerts, memo.turns);
    turns = memo.turns;
  }
  for (const s of sets) {
    placeBound(s.bind, bp, cpos, s.root, s.rot, 4, turns);
    // (and as thick on every triangle as the skin round it says: fit.ts RootKeep; the head's hair and the face's, not
    // the body's, whose follicles are its own)
    if (s.kind !== 'body') {
      s.keep ??= new RootKeep(s.bind, c.baseTri, c.baseVt, s.rnd, s.kind === 'face');
      s.keep.apply(s.bind, bp, cpos, s.rot);
    }
    placedSet(s);
  }
  let rest: Placed['rest'] = null;
  if (cards) {
    const w = memo.warpMade, same = !!w && w.src === src && w.dst.length === dst.length && w.dst.every((x, i) => x === dst[i]);
    if (!same) memo.warpMade = { src, dst, warp: new HeadWarp(j, src, dst) };
    warpCards(memo.warpMade!.warp, cards.pos, cards.nrm, cards.tan, cards.outPos, cards.outNrm, cards.outTan);
    // (the hair that lies on the neck, the shoulders and the back: back out onto this body where the warp sank it, and
    // onto the clothes worn over it: Kobina, 7 Dec 2026, "it does enter the clothing")
    const r = cards.rest, tc = performance.now();
    const shell = r && clothes?.length ? ClothesShell.of(clothes, restBox(r, cpos)) : null;
    rest = { rested: r ? restCards(r, cpos, cards.outPos, shell) : 0, clothesMs: performance.now() - tc, clothesTris: shell?.triangles ?? 0 };
  }
  // (under a hat: §15 Q3, hide inside, keep below: the head's strands rooted in the crown, the cards in it and pressed
  // under its rim; the face's and the body's hair are not the hat's)
  const head = sets.find((s) => s.kind === 'head');
  return { bScale, rest, hat: hat ? hatOverHair(hat, head?.root ?? null, cards?.outPos ?? null) : null };
}

/** a set's roots' sphere as placed (`root` 4 a root), and `reach` (m) about it: [x, y, z, radius], or null with none
 *  (StrandMesh.bound's) */
export function rootSphere(br: ArrayLike<number>, n: number, reach: number): [number, number, number, number] | null {
  if (!n) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let r = 0; r < n; r++) for (let k = 0; k < 3; k++) { const x = br[4 * r + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, cz = (lo[2] + hi[2]) / 2;
  let r2 = 0;
  for (let r = 0; r < n; r++) { const dx = br[4 * r] - cx, dy = br[4 * r + 1] - cy, dz = br[4 * r + 2] - cz; r2 = Math.max(r2, dx * dx + dy * dy + dz * dz); }
  return [cx, cy, cz, Math.sqrt(r2) + reach];
}

/** how far (m) each set's strands reach past their roots: the head's to the waist at the longest, the face's a beard's
 *  length, the body's a few centimetres */
export const SET_REACH = { head: 0.75, face: 0.3, body: 0.08 } as const;

/** each card vertex's four nearest of the head's anchors (in his head space; render vertices) and their weights: in a
 *  drag a card moves as the skin near it (the next bake fits it properly) */
export function nearAnchors(c: PlaceCtx, pos: Float32Array): { at: Uint32Array; w: Float32Array } | null {
  const A = c.anchorAt, ids = c.anchorIds, of = c.renderOf, na = c.anchorHead;
  if (na < 4) return null;
  const n = pos.length / 3, at = new Uint32Array(n * 4), w = new Float32Array(n * 4);
  const bd = [0, 0, 0, 0], bi = [0, 0, 0, 0];
  for (let v = 0; v < n; v++) {
    bd.fill(Infinity);
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    for (let a = 0; a < na; a++) {
      const dx = A[a * 3] - x, dy = A[a * 3 + 1] - y, dz = A[a * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz;
      if (d >= bd[3]) continue;
      let k = 3;
      while (k > 0 && bd[k - 1] > d) { bd[k] = bd[k - 1]; bi[k] = bi[k - 1]; k--; }
      bd[k] = d; bi[k] = a;
    }
    let sum = 0;
    for (let k = 0; k < 4; k++) { const q = 1 / (bd[k] + 1e-4); w[v * 4 + k] = q; sum += q; at[v * 4 + k] = of[ids[bi[k]]]; }
    for (let k = 0; k < 4; k++) w[v * 4 + k] /= sum;
  }
  return { at, w };
}
