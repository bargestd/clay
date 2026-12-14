// The base layer made for a switch of the body's level (7 Dec 2026, Kobina: "move it", a crowd's switch of its body's
// level off the main thread): the parts of figure.ts's layer that are a function of the body, the outfit fitted at the
// level and the level itself (the pants' cover and cut, the layer's field and triangles, the hem's field, the level's
// skin and layer, the outfit's hide over them), made where the figure makes them (the window: figure.ts, as before)
// and, for a person of the crowd, in its body worker ahead of the switch (worker.ts 'form', makeForm), so the page only
// takes the arrays in (figure.ts takeForm) and the switch's pose brings the layer's shape (finish.ts). The figure and
// the worker run these same functions; makeForm does in one go what setLevel, setPantsCover and setGarmentHide leave.
//
// In Rust (wasm/accra-figure form.rs, figureWasm.ts; Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it must
// become rust/wasm"): makeForm runs the whole switch in one call on a FormKernel kept with the hems (FormMemo), the
// body sent once (2.2 times the TypeScript's speed); called on their own, pantsHits, hiddenVerts, fillCover and
// hideAtLevel run in the kernel too. Each one's TypeScript (the `...Ts` twin, the same answer to the bit) runs before
// the kernel is in and under `?figure=ts`, and where it measured faster on its own (said at each: the body's index
// copied across costs more than one pass over it).
import { baseLayerIndicesTs, fieldAtTs, hemFieldTs, rayHits, type LayerShapeSetup } from './baseLayer';
import { FormKernel, figureRs, groupsFlat, levelNo } from './figureWasm';
import type { BodyLevel } from './hair/lod';
import type { LevelTopology } from './protocol';

/** a garment's cloth nearer the skin than the pants' own surface there and this (m): the pants under it cut away
 *  (pantsCover), as they would show through it. (The layer bridges the crotch's hollow higher than its offset: at a
 *  6 mm nearness slivers still showed through booty shorts, at 12 mm the waistband over trousers worn low was notched
 *  where their own band sits close) */
export const PANTS_NEAR = 0.003;

/** a body at rest: its positions and normals a render vertex */
export interface RestBody { position: Float32Array; normal: Float32Array }
/** a garment as fitted to the body at rest, for the pants' cover */
export interface CoverGarment { positions: Float32Array; index: Uint32Array }

/** the triangles (of the body's, the first `bodyTris` indices) the field reaches, by number: the pants' own, which the
 *  cover's rays are cast from */
export function layerTris(field: Float32Array, ix: Uint32Array, bodyTris: number, iso: number): Uint32Array {
  // (called on its own, the page's, it stays in TypeScript: its Rust twin, which makeForm's kernel runs with the index
  // held, measured 0.32 ms against 0.12 here, the index copied across for one pass over it)
  return layerTrisTs(field, ix, bodyTris, iso);
}
export function layerTrisTs(field: Float32Array, ix: Uint32Array, bodyTris: number, iso: number): Uint32Array {
  const tris: number[] = [];
  for (let t = 0; t < bodyTris; t += 3) if (Math.max(field[ix[t]], field[ix[t + 1]], field[ix[t + 2]]) > iso) tris.push(t / 3);
  return Uint32Array.from(tris);
}

/** the layer as built (figure.ts buildBaseLayer): the field a render vertex (the pants' legs cut away where `cut`: the
 *  field under the iso there, the shader's cut following it), the triangles the field reaches before the cut, and the
 *  layer's and the skin's indices */
export interface LayerBuilt { field: Float32Array; baseTris: Uint32Array; layer: Uint32Array; skin: Uint32Array; exposed: Uint8Array }
export function buildLayer(src: Uint32Array, base: Float32Array, vertices: number, ix: Uint32Array, bodyTris: number, iso: number, cut: Uint8Array | null): LayerBuilt {
  // (on its own, the page's figure.ts buildBaseLayer before a switch's form, it stays in TypeScript: form.rs
  // build_layer measured 1.19 ms against 0.55, the index copied in and five arrays out for two passes; makeForm's
  // kernel runs it in Rust with the index held)
  return buildLayerTs(src, base, vertices, ix, bodyTris, iso, cut);
}
export function buildLayerTs(src: Uint32Array, base: Float32Array, vertices: number, ix: Uint32Array, bodyTris: number, iso: number, cut: Uint8Array | null): LayerBuilt {
  const field = fieldAtTs(src, base, vertices);
  const baseTris = layerTrisTs(field, ix, bodyTris, iso);
  if (cut) for (let v = 0; v < Math.min(cut.length, field.length); v++) if (cut[v]) field[v] = 0;
  const { layer, skin, exposed } = baseLayerIndicesTs(ix, bodyTris, field, iso);
  return { field, baseTris, layer, skin, exposed };
}

/** how far out from the skin at rest each of the pants' triangles (`t`) meets the outfit's garments (Infinity: not) */
export function pantsHits(cover: CoverGarment[], t: Uint32Array, rest: RestBody, ix: Uint32Array): Float32Array {
  const rs = figureRs();
  if (!rs) return pantsHitsTs(cover, t, rest, ix);
  const m = new rs.RayMeshes();
  for (const g of cover) m.add(g.positions, g.index);
  const h = rs.pants_hits(m, t, rest.position, rest.normal, ix);
  m.free();
  return h;
}
export function pantsHitsTs(cover: CoverGarment[], t: Uint32Array, rest: RestBody, ix: Uint32Array): Float32Array {
  const pts = new Float32Array(3 * t.length), nrm = new Float32Array(3 * t.length), P = rest.position, N = rest.normal;
  t.forEach((k, i) => {
    for (let a = 0; a < 3; a++) {
      const v0 = 3 * ix[3 * k], v1 = 3 * ix[3 * k + 1], v2 = 3 * ix[3 * k + 2];
      pts[3 * i + a] = (P[v0 + a] + P[v1 + a] + P[v2 + a]) / 3;
      nrm[3 * i + a] = N[v0 + a] + N[v1 + a] + N[v2 + a];
    }
    const l = Math.hypot(nrm[3 * i], nrm[3 * i + 1], nrm[3 * i + 2]) || 1;
    for (let a = 0; a < 3; a++) nrm[3 * i + a] /= l;
  });
  return rayHits(pts, nrm, cover);
}

/** the pants against the outfit's cover (figure.ts coverPants, which says why): hidden all round, or the render
 *  vertices cut away (null: none). `hits` pantsHits's (null: no cover), `lift` the pants' own surface off the skin a
 *  triangle (figure.ts liftPants; null: 6 mm) */
export function pantsCover(hits: Float32Array | null, t: Uint32Array | null, ix: Uint32Array | null, r: RestBody | null, trim: boolean, lift: Float32Array | null): { hidden: boolean; cut: Uint8Array | null } {
  // (on its own, the page's coverPants, it stays in TypeScript: form.rs pants_cover measured 0.16 ms against 0.04, the
  // index and the rest copied in for a loop over the pants' thousand triangles; makeForm's kernel runs it in Rust)
  return pantsCoverTs(hits, t, ix, r, trim, lift);
}
export function pantsCoverTs(hits: Float32Array | null, t: Uint32Array | null, ix: Uint32Array | null, r: RestBody | null, trim: boolean, lift: Float32Array | null): { hidden: boolean; cut: Uint8Array | null } {
  let hidden = false, cut: Uint8Array | null = null;
  if (hits && t && ix && r) {
    let n = 0;
    for (const h of hits) if (h < Infinity) n++;
    hidden = n >= 0.99 * hits.length;
    if (!hidden) {
      // (below the hips: under the middle of the pants' height, the crotch's about)
      const y = (k: number) => (r.position[3 * ix[3 * k] + 1] + r.position[3 * ix[3 * k + 1] + 1] + r.position[3 * ix[3 * k + 2] + 1]) / 3;
      let lo = Infinity, hi = -Infinity;
      for (const k of t) { const h = y(k); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const mid = (lo + hi) / 2, n3 = r.position.length / 3;
      // (a corner of a triangle that shows is never cut for the cloth's nearness: the field's fall to it reached into
      // the waistband over trousers worn low, in shards; and a ring of them more: a triangle at its edge whose ray
      // grazes the trousers' band was notched)
      const shows = new Uint8Array(n3);
      t.forEach((k, i) => { if (hits[i] === Infinity && !(trim && y(k) < mid)) for (let a = 0; a < 3; a++) shows[ix[3 * k + a]] = 1; });
      const by = shows.slice();
      for (const k of t) if (by[ix[3 * k]] || by[ix[3 * k + 1]] || by[ix[3 * k + 2]]) for (let a = 0; a < 3; a++) shows[ix[3 * k + a]] = 1;
      t.forEach((k, i) => {
        const below = trim && hits[i] === Infinity && y(k) < mid, near = hits[i] < (lift?.[i] ?? 0.006) + PANTS_NEAR;
        if (!below && !near) return;
        cut ??= new Uint8Array(n3);
        for (let a = 0; a < 3; a++) if (below || !shows[ix[3 * k + a]]) cut[ix[3 * k + a]] = 1;
      });
    }
  }
  return { hidden, cut };
}

/** packed triangle masks (a bit a triangle of the body's) laid on an index: a hidden triangle's corners all its first */
export function maskTris(a: Uint32Array, masks: readonly (Uint32Array | null)[], bodyTris: number): void {
  // (on its own, the page's applyBaseLayer, it stays in TypeScript: form.rs mask_tris measured 0.11 ms against 0.10,
  // the level's index across and back; makeForm's kernel runs it in Rust)
  maskTrisTs(a, masks, bodyTris);
}
export function maskTrisTs(a: Uint32Array, masks: readonly (Uint32Array | null)[], bodyTris: number): void {
  for (const m of masks) if (m) for (let t = 0, n = Math.min(bodyTris / 3, m.length * 32); t < n; t++) if ((m[t >>> 5] >>> (t & 31)) & 1) a[3 * t + 1] = a[3 * t + 2] = a[3 * t];
}

/** the render vertices an editor's-level hide mask covers all round (every body triangle at them hidden) */
export function hiddenVerts(m: Uint32Array, f: Uint32Array, bodyTris: number, n: number): Uint8Array {
  const rs = figureRs();
  return rs ? rs.hidden_verts(m, f, bodyTris, n) : hiddenVertsTs(m, f, bodyTris, n);
}
export function hiddenVertsTs(m: Uint32Array, f: Uint32Array, bodyTris: number, n: number): Uint8Array {
  const shown = new Uint8Array(n), v = new Uint8Array(n);
  for (let t = 0; t < bodyTris / 3; t++) {
    const hid = t < m.length * 32 && ((m[t >>> 5] >>> (t & 31)) & 1);
    for (let k = 0; k < 3; k++) { const x = f[3 * t + k]; if (hid) v[x] |= 1; else shown[x] = 1; }
  }
  for (let x = 0; x < n; x++) if (shown[x]) v[x] = 0;
  return v;
}

/** the render vertices the outfit hides at its street level, over the editor's mesh (`f`, its first `bodyTris`
 *  indices; the body hair's cover): a vertex the level hasn't takes the state of the nearest it has, across the
 *  editor's triangles */
export function fillCover(f: Uint32Array, bodyTris: number, hid: Uint8Array, shown: Uint8Array): Uint8Array {
  const rs = figureRs();
  return rs ? rs.fill_cover(f, bodyTris, hid, shown) : fillCoverTs(f, bodyTris, hid, shown);
}
export function fillCoverTs(f: Uint32Array, bodyTris: number, hid: Uint8Array, shown: Uint8Array): Uint8Array {
  const n = hid.length, lab = new Int8Array(n).fill(-1), queue = new Int32Array(n);
  let qh = 0, qt = 0;
  for (let x = 0; x < n; x++) if (shown[x] || hid[x]) { lab[x] = hid[x] ? 1 : 0; queue[qt++] = x; }
  // (the editor's edges, each vertex's neighbours in one array)
  const deg = new Int32Array(n + 1), nt = bodyTris;
  for (let i = 0; i < nt; i++) deg[f[i] + 1] += 2;
  for (let x = 0; x < n; x++) deg[x + 1] += deg[x];
  const at = deg.slice(0, n), nb = new Int32Array(deg[n]);
  for (let i = 0; i < nt; i += 3) for (let k = 0; k < 3; k++) { const p = f[i + k], q = f[i + (k + 1) % 3], r = f[i + (k + 2) % 3]; nb[at[p]++] = q; nb[at[p]++] = r; }
  while (qh < qt) {
    const x = queue[qh++];
    for (let j = deg[x]; j < deg[x + 1]; j++) { const y = nb[j]; if (lab[y] < 0) { lab[y] = lab[x]; queue[qt++] = y; } }
  }
  const out = new Uint8Array(n);
  for (let x = 0; x < n; x++) out[x] = lab[x] === 1 ? 1 : 0;
  return out;
}

/** the outfit's hide (`m`, fitted at `hideLevel`) on a street level's index (`a`: the level's triangles, the body's
 *  group first as levels.rs writes it; `full` the same untouched, the base layer's skin aside): the render vertices it
 *  hides all round (null: none), and at the level it was fitted at the cover over the editor's mesh (fillCover; null:
 *  none). `editorHid` the editor's mask's hiddenVerts (null: not the editor's) */
export function hideAtLevel(level: BodyLevel, groups: LevelTopology['groups'] | undefined, a: Uint32Array, full: Uint32Array, n: number, m: Uint32Array | null,
  hideLevel: BodyLevel, editorHid: () => Uint8Array | null, f: Uint32Array | null, bodyTris: number): { hid: Uint8Array | null; cover: Uint8Array | null } {
  const rs = figureRs();
  if (!rs) return hideAtLevelTs(level, groups, a, full, n, m, hideLevel, editorHid, f, bodyTris);
  if (!m || !groups || !n) return { hid: null, cover: null };
  // (the editor's hiddenVerts where the TypeScript asks for it: another level's hide)
  const eh = hideLevel !== level ? editorHid() : null;
  if (hideLevel !== level && !eh) return { hid: null, cover: null };
  const h = rs.hide_at_level(levelNo(level), groupsFlat(groups), a, full, n, m, levelNo(hideLevel), eh ?? undefined, f ?? undefined, bodyTris);
  const out = { hid: h.has_hid() ? h.take_hid() : null, cover: h.has_cover() ? h.take_cover() : null };
  h.free();
  return out;
}
export function hideAtLevelTs(level: BodyLevel, groups: LevelTopology['groups'] | undefined, a: Uint32Array, full: Uint32Array, n: number, m: Uint32Array | null,
  hideLevel: BodyLevel, editorHid: () => Uint8Array | null, f: Uint32Array | null, bodyTris: number): { hid: Uint8Array | null; cover: Uint8Array | null } {
  if (!m || !groups || !n) return { hid: null, cover: null };
  const body = groups.filter((x) => x.part < 0);
  const hide: number[] = [];
  if (hideLevel === level) {
    // (the mask's bits are the level's body triangles in order, group after group)
    let t = 0;
    for (const gr of body) for (let i = gr.first; i < gr.first + gr.count; i += 3, t++) if (t < m.length * 32 && ((m[t >>> 5] >>> (t & 31)) & 1)) hide.push(i);
    // at middle and far also each triangle with two corners on the hidden skin or its edge: a coarse level's broad
    // triangles reach from under the cloth to a neckline or a cuff (a far chest's from the armpits to the neck),
    // the mask keeps them for the corner left bare, and they came through the coarse cloth over them. What they
    // leave open is the cloth's inside, a pixel or two at the level's distance
    if (level === 'middle' || level === 'far') {
      const on = new Uint8Array(n), was = new Uint8Array(full.length);
      for (const i of hide) { was[i] = 1; on[full[i]] = on[full[i + 1]] = on[full[i + 2]] = 1; }
      for (const gr of body) for (let i = gr.first; i < gr.first + gr.count; i += 3) if (!was[i] && on[full[i]] + on[full[i + 1]] + on[full[i + 2]] >= 2) hide.push(i);
    }
  } else {
    const hid = editorHid();
    if (!hid) return { hid: null, cover: null };
    for (const gr of body) for (let i = gr.first; i < gr.first + gr.count; i += 3) if (hid[full[i]] && hid[full[i + 1]] && hid[full[i + 2]]) hide.push(i);
  }
  if (!hide.length) return { hid: null, cover: null };
  for (const i of hide) a[i + 1] = a[i + 2] = a[i];
  // (the vertices hidden all round: every body triangle at them hidden)
  const v = new Uint8Array(n), shown = new Uint8Array(n), set = new Uint8Array(full.length);
  for (const i of hide) set[i] = 1;
  for (const gr of body) for (let i = gr.first; i < gr.first + gr.count; i += 3) {
    const h = set[i];
    for (let k = 0; k < 3; k++) if (h) v[full[i + k]] = 1; else shown[full[i + k]] = 1;
  }
  for (let x = 0; x < n; x++) if (shown[x]) v[x] = 0;
  return { hid: v, cover: level === hideLevel && f ? fillCoverTs(f, bodyTris, v, shown) : null };
}

/** a street level's skin and layer over the hem's field (figure.ts levelGeometry): every layer triangle of the level's,
 *  and each of its corners past the editor's layer (`verts` 1 at a vertex of it) marked 2 and added to `outer`: set on
 *  the skin by the offset, so the triangle is whole and the shader's cut at the iso is the hem */
export function levelLayer(full: Uint32Array, body: number, hem: Float32Array, iso: number, verts: Uint8Array, outer: number[]): { skin: Uint32Array; layer: Uint32Array; more: boolean } {
  // (on its own, the page's levelGeometry, it stays in TypeScript: form.rs level_layer measured 0.32 ms against 0.16,
  // four arrays across for one pass over a level's triangles; makeForm's kernel runs it in Rust)
  return levelLayerTs(full, body, hem, iso, verts, outer);
}
export function levelLayerTs(full: Uint32Array, body: number, hem: Float32Array, iso: number, verts: Uint8Array, outer: number[]): { skin: Uint32Array; layer: Uint32Array; more: boolean } {
  const r = baseLayerIndicesTs(full, body, hem, iso);
  let more = false;
  for (const v of r.layer) if (!verts[v]) { verts[v] = 2; outer.push(v); more = true; }
  return { skin: r.skin, layer: r.layer, more };
}

/** what a form is made from that changes only with the body (figure.ts formBody): the layer's and the pants' fields a
 *  base vertex, each render vertex's base vertex, the iso and the offset, the body's index (its first `bodyTris` the
 *  body's) and its bake at rest */
export interface FormBody {
  src: Uint32Array; layer: Float32Array; pants: Float32Array; iso: number; offset: number;
  vertices: number; index: Uint32Array; bodyTris: number; rest: RestBody;
}
/** a street level's triangles in render vertices (levels.ts renderIndex) and its groups */
export interface FormLevel { name: BodyLevel; full: Uint32Array; groups: LevelTopology['groups'] }
/** what a switch asks (figure.ts formAsk): the level, the layer wanted (the minors') or the pants, the garments as
 *  fitted at rest and whether their legs cut the pants' (null: none worn), the pants' lift, the outfit's hide and the
 *  level it was fitted at, the placed shoes' hide */
export interface FormAsk {
  level: BodyLevel; baseWanted: boolean; pantsWanted: boolean;
  cover: CoverGarment[] | null; trim: boolean; lift: Float32Array | null;
  hide: Uint32Array | null; hideLevel: BodyLevel; shoeHide: Uint32Array | null;
  /** made by the TypeScript (the page's `?figure=ts`, carried to the body worker) */
  ts?: boolean;
}
/** the hem fields made last (the same layer's field gives the same hem; four kept), for the body they were made on;
 *  in Rust the kernel that keeps them with the body and the levels it was sent (formMemoDrop lets it go) */
export interface FormMemo { hems: { field: Float32Array; hem: Float32Array }[]; rs?: { k: FormKernel; body: FormBody | null; levels: readonly FormLevel[] | null } }
export const formMemo = (): FormMemo => ({ hems: [] });
export function formMemoDrop(m: FormMemo): void { m.rs?.k.free(); m.rs = undefined; }

/** a switch's layer made: the pants' state, the layer as built, whether it is drawn, the editor's index under it with
 *  the hides, the editor's hiddenVerts, the level's (its triangles, hem, skin, layer, its index with the hides and the
 *  vertices they hide all round), the corners past the editor's layer, the outfit's cover over the editor's mesh, and
 *  for the body worker the layer's shape setup (not sent: the worker keeps it for 'finish') */
export interface LayerForm extends LayerBuilt {
  level: BodyLevel; pantsMode: boolean; hidden: boolean; cut: Uint8Array | null; shown: boolean;
  index: Uint32Array; editorHid: Uint8Array | null;
  lvl: { full: Uint32Array; hem: Float32Array; skin: Uint32Array; layer: Uint32Array; index: Uint32Array; hid: Uint8Array | null } | null;
  outer: Uint32Array; cover: Uint8Array | null;
  setup: LayerShapeSetup | null;
  ms: number;
}

/** the switch's layer, as the figure would leave it after setLevel(level), setPantsCover and setGarmentHide: the pants'
 *  cover, the layer built with its cut, the level's layer and the hides, all at once */
export function makeForm(b: FormBody, a: FormAsk, levels: readonly FormLevel[], memo: FormMemo): LayerForm {
  const rs = a.ts ? null : figureRs();
  return rs ? makeFormRs(b, a, levels, memo) : makeFormTs(b, a, levels, memo);
}
/** makeForm's bits from the kernel (accra-figure lib.rs FormKernel::make) */
const PANTS_MODE = 1, HIDDEN = 2, SHOWN = 4, HAS_CUT = 8, HAS_EDITOR_HID = 16, HAS_LVL = 32, HAS_LVL_HID = 64, HAS_COVER = 128;
function makeFormRs(b: FormBody, a: FormAsk, levels: readonly FormLevel[], memo: FormMemo): LayerForm {
  const t0 = performance.now();
  const r = (memo.rs ??= { k: new FormKernel(), body: null, levels: null }), k = r.k;
  if (r.body !== b) {
    k.set_body(b.src, b.layer, b.pants, b.iso, b.vertices, b.index, b.bodyTris, b.rest.position, b.rest.normal);
    r.body = b;
  }
  if (r.levels !== levels) {
    k.clear_levels();
    for (const l of levels) k.add_level(levelNo(l.name), l.full, groupsFlat(l.groups));
    r.levels = levels;
  }
  k.cover_clear();
  if (a.cover) for (const g of a.cover) k.cover_add(g.positions, g.index);
  const bits = k.make(levelNo(a.level), a.baseWanted, a.pantsWanted, !!a.cover?.length, a.trim, a.lift ?? undefined, a.hide ?? undefined, levelNo(a.hideLevel), a.shoeHide ?? undefined);
  const field = k.take_field(), baseTris = k.take_base_tris(), layer = k.take_layer(), skin = k.take_skin(), exposed = k.take_exposed();
  const cut = bits & HAS_CUT ? k.take_cut() : null, index = k.take_index(), editorHid = bits & HAS_EDITOR_HID ? k.take_editor_hid() : null;
  const outer = k.take_outer(), cover = bits & HAS_COVER ? k.take_cover() : null;
  const lvl: LayerForm['lvl'] = bits & HAS_LVL
    ? { full: k.take_lvl_full(), hem: k.take_lvl_hem(), skin: k.take_lvl_skin(), layer: k.take_lvl_layer(), index: k.take_lvl_index(), hid: bits & HAS_LVL_HID ? k.take_lvl_hid() : null }
    : null;
  k.done();
  const shown = !!(bits & SHOWN);
  const setup: LayerShapeSetup | null = shown ? { src: b.src, layer, vertices: b.vertices, field, exposed, offset: b.offset, outer, outside: true } : null;
  return { field, baseTris, layer, skin, exposed, level: a.level, pantsMode: !!(bits & PANTS_MODE), hidden: !!(bits & HIDDEN), cut, shown, index, editorHid, lvl,
    outer: outer.slice(), cover, setup, ms: performance.now() - t0 };
}
export function makeFormTs(b: FormBody, a: FormAsk, levels: readonly FormLevel[], memo: FormMemo): LayerForm {
  const t0 = performance.now();
  const n = b.vertices, ix = b.index, iso = b.iso, pantsMode = !a.baseWanted && a.pantsWanted, base = pantsMode ? b.pants : b.layer;
  // (the pants against the outfit: their triangles as built, before any cut; coverPants)
  let hidden = false, cut: Uint8Array | null = null;
  if (pantsMode && a.cover?.length) {
    const t = layerTrisTs(fieldAtTs(b.src, base, n), ix, b.bodyTris, iso);
    if (t.length) ({ hidden, cut } = pantsCoverTs(pantsHitsTs(a.cover, t, b.rest, ix), t, ix, b.rest, a.trim, a.lift?.length === t.length ? a.lift : null));
  }
  const built = buildLayerTs(b.src, base, n, ix, b.bodyTris, iso, pantsMode ? cut : null);
  const shown = a.baseWanted || (a.pantsWanted && pantsMode && !hidden);
  const verts = new Uint8Array(n);
  for (const v of built.layer) verts[v] = 1;
  const outer: number[] = [];
  const editorHid = a.hide && a.hideLevel === 'editor' ? hiddenVertsTs(a.hide, ix, b.bodyTris, n) : null;
  // (the level's: levelGeometry, then applyBaseLayer's hide on it)
  let lvl: LayerForm['lvl'] = null, cover: Uint8Array | null = null;
  const L = a.level === 'editor' ? undefined : levels.find((x) => x.name === a.level);
  if (L) {
    const body = L.groups.find((x) => x.part < 0)?.count ?? L.full.length, f = built.field;
    let hem = memo.hems.find((h) => h.field.length === f.length && h.field.every((x, i) => x === f[i]))?.hem;
    if (!hem) {
      hem = hemFieldTs(f, b.rest.position, ix, b.bodyTris, iso);
      memo.hems.unshift({ field: f.slice(), hem });
      if (memo.hems.length > 4) memo.hems.pop();
    }
    const r = levelLayerTs(L.full, body, hem, iso, verts, outer);
    const index = (shown ? r.skin : L.full).slice();
    const h = hideAtLevelTs(a.level, L.groups, index, L.full, n, a.hide, a.hideLevel, () => editorHid, ix, b.bodyTris);
    cover = h.cover;
    lvl = { full: L.full.slice(), hem: hem.slice(), skin: r.skin, layer: r.layer, index, hid: h.hid };
  }
  // (the editor's index: the skin under the layer or the whole, the outfit's hide at the editor's level, the shoes')
  const index = (shown ? built.skin : ix).slice();
  maskTrisTs(index, [a.hideLevel === 'editor' ? a.hide : null, a.shoeHide], b.bodyTris);
  const outerA = Uint32Array.from(outer);
  const setup: LayerShapeSetup | null = shown ? { src: b.src, layer: built.layer, vertices: n, field: built.field, exposed: built.exposed, offset: b.offset, outer: outerA, outside: true } : null;
  return { ...built, level: a.level, pantsMode, hidden, cut, shown, index, editorHid, lvl, outer: outerA.slice(), cover, setup, ms: performance.now() - t0 };
}

/** a form's buffers, to transfer (each its own) */
export function formTransfer(f: LayerForm): ArrayBuffer[] {
  const l = f.lvl;
  return [f.field, f.baseTris, f.layer, f.skin, f.exposed, f.cut, f.index, f.editorHid, f.outer, f.cover, l?.full, l?.hem, l?.skin, l?.layer, l?.index, l?.hid]
    .filter((x): x is NonNullable<typeof x> => !!x).map((x) => x.buffer as ArrayBuffer);
}
