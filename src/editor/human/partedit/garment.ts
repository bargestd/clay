// A garment's copy as the model editor's document, and the document back as the copy's hand edits (Kobina, 29 Nov 2026:
// "make me tools to edit the part myself, like we have in clay"). Each piece of the copy's editor level is an object:
// the cloth itself, each pocket, flap, tab, zip and patch, each button (its dome), the buckle. What the editor does to
// them is saved piece by piece (src/human/wardrobe/bespoke/hand.ts): the editor level as the hand left it, the close
// level moved as it moved (each of its points by the editor level's points nearest it), a button or the buckle by the
// move that best takes it where it was put (a turn, a stretch and a move).
import * as THREE from 'three';
import { OP, type MeshArrays } from '../../carMesh';
import { freshObj, meshOf, type Doc, type Group, type Obj } from '../../model/doc';
import { buckle as buckleParts, dome, type Copy, type CopyButton, type CopyLevel, type CopyPiece, type CopyStitch } from '../../../human/wardrobe/bespoke/copy';
import type { Hand, HandLayers, HandLevel, HandLooks } from '../../../human/wardrobe/bespoke/hand';
import type { V3 } from '../../../human/wardrobe/bespoke/body';

type Buckle = NonNullable<CopyLevel['buckle']>;
type Main = CopyLevel['main'];
/** where each object of the document came from */
export type Src =
  | { kind: 'main'; name: string; L: Main; L1: Main | null }
  | { kind: 'part'; name: string; p: CopyPiece; p1: CopyPiece | null }
  | { kind: 'button'; name: string; b: CopyButton; b1: CopyButton | null; base: Float32Array }
  | { kind: 'buckle'; name: string; B: Buckle; B1: Buckle | null; base: Float32Array };

export interface Garment {
  file: string; sex: 'men' | 'women'; kind: 'shirt' | 'trousers';
  /** the copy as it opened: the export with the hand edits saved before laid over it */
  copy: Copy;
  hand0: Hand | null;
  doc: Doc;
  src: Map<string, Src>;
  /** the objects as they opened (an object not the same is one the hand changed) */
  objs0: Record<string, Obj>;
  /** the layers as they opened (as saved: layersOut) */
  layers0: string;
  /** the looks, the stitching and the outlines' stitching as they opened (as saved) */
  looks0: string; stitches0: string; outline0: string;
}

/** what the part editor keeps in the document past its objects (Doc.meta: undone and redone with them): the looks
 *  chosen (the Fabric tab), which objects of lines are stitching and in what stitch (the Stitches tab, by the object's
 *  key), and each piece's outline stitched as chosen (by its name, 'cloth' the garment's own edges) */
export type PartMeta = { looks?: HandLooks; stitches?: Record<string, { code: number }>; outline?: Record<string, number> };
export const metaOf = (doc: Doc | null | undefined): PartMeta => (doc?.meta ?? {}) as PartMeta;
/** a line of stitching's object's key */
export const STITCH = 'stitch:';
/** the stitch a line of stitching is sewn in unless chosen (look.ts STITCH_TYPES: a single heavy row) */
export const STITCH_CODE = 9;
const NO_TRIS = (): MeshArrays => ({ pos: new Float32Array(0), nrm: new Int8Array(0), col: new Uint8Array(0), pm: new Uint8Array(0), uv: null, idx: new Uint32Array(0) });
/** an object of lines alone, a line of stitching: its lines as the editor's own (six numbers a line, the model's frame) */
export function stitchObj(key: string, name: string, lines: readonly { pts: ArrayLike<number>; closed: boolean }[]): Obj {
  const m: number[] = [];
  for (const l of lines) {
    const n = l.pts.length / 3, segs = l.closed ? n : n - 1;
    for (let i = 0; i < segs; i++) { const a = i, b = (i + 1) % n; m.push(l.pts[a * 3], l.pts[a * 3 + 1], l.pts[a * 3 + 2], l.pts[b * 3], l.pts[b * 3 + 1], l.pts[b * 3 + 2]); }
  }
  return { ...freshObj(key, name, NO_TRIS(), [LOOK.stitch]), ops: [{ op: OP.WIRE, ids: [], m }] };
}
/** a key for a new line of stitching, not in use */
export function freeStitchKey(doc: Doc): { key: string; n: number } {
  let n = 1;
  for (const k of Object.keys(doc.objs)) { const m = /^stitch:(\d+)$/.exec(k); if (m) n = Math.max(n, Number(m[1]) + 1); }
  for (const k of Object.keys(metaOf(doc).stitches ?? {})) { const m = /^stitch:(\d+)$/.exec(k); if (m) n = Math.max(n, Number(m[1]) + 1); }
  return { key: `${STITCH}${n}`, n };
}

/** an object's lines (its loose lines still there) chained into runs: each end joined to the line that starts where it
 *  ends (within a hundredth of a millimetre), a run that comes back to its start closed */
export function chained(o: Obj): { pts: number[]; closed: boolean }[] {
  const L = meshOf(o).loose.filter((x) => x.alive), key = (p: readonly number[]) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)},${Math.round(p[2] * 1e5)}`;
  const at = new Map<string, number>(), pt: (readonly number[])[] = [], adj: number[][] = [], seg: [number, number][] = [];
  const id = (p: readonly number[]) => { const k = key(p); let v = at.get(k); if (v === undefined) { v = pt.length; at.set(k, v); pt.push(p); adj.push([]); } return v; };
  for (const l of L) { const a = id(l.a), b = id(l.b); if (a === b) continue; const e = seg.length; seg.push([a, b]); adj[a].push(e); adj[b].push(e); }
  const used = new Uint8Array(seg.length), out: { pts: number[]; closed: boolean }[] = [];
  const walk = (v0: number) => {
    const run = [v0];
    let v = v0;
    for (;;) {
      const e = adj[v].find((x) => !used[x]);
      if (e === undefined) break;
      used[e] = 1;
      v = seg[e][0] === v ? seg[e][1] : seg[e][0];
      run.push(v);
      if (v === v0) break;
    }
    return run;
  };
  // (open runs from their ends first, then what is left: loops)
  for (let v = 0; v < pt.length; v++) if (adj[v].length % 2 === 1) while (adj[v].some((e) => !used[e])) { const r = walk(v); if (r.length > 1) out.push({ pts: r.flatMap((w) => [pt[w][0], pt[w][1], pt[w][2]]), closed: false }); }
  for (let v = 0; v < pt.length; v++) while (adj[v].some((e) => !used[e])) {
    const r = walk(v), closed = r.length > 2 && r[r.length - 1] === r[0];
    if (closed) r.pop();
    if (r.length > 1) out.push({ pts: r.flatMap((w) => [pt[w][0], pt[w][1], pt[w][2]]), closed });
  }
  return out;
}

/** the document's lines of stitching as the hand saves them: each object of lines marked stitching, its lines chained */
export function stitchesOf(doc: Doc): CopyStitch[] {
  const st = metaOf(doc).stitches ?? {}, out: CopyStitch[] = [];
  for (const k of doc.order) {
    const o = doc.objs[k], s = st[k];
    if (!o || !s) continue;
    const lines = chained(o);
    if (lines.length) out.push({ name: o.name, code: s.code, lines });
  }
  return out;
}

// ---- the looks: each kind of piece a colour of its own in the editor (the fabric's own is the packer's)
const LOOK = {
  main: 'op_panel_4c5b78_r85_w0', part: 'op_panel_6f84a8_r85_w0', zip: 'op_panel_2a2a2e_r80_w0', teeth: 'op_metal_3a3a3c_r40_m80',
  hardware: 'op_metal_b4b4b8_r30_m100', flag: 'op_panel_c8372d_r80_w0', belt: 'op_panel_1e1e22_r85_w0', button: 'op_panel_18181a_r50_w0',
  metal: 'op_metal_c9a94a_r30_m100', buckle: 'op_metal_d2b04c_r25_m100', stitch: 'op_panel_f0c419_r70_w0',
} as const;
const lookOfRole = (role: string): string => (LOOK as Record<string, string>)[role] ?? LOOK.part;
const hexOf = (look: string): [number, number, number] => { const h = /_([0-9a-f]{6})_/.exec(look)?.[1] ?? '808080'; return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };

/** arrays for the editor of a surface (points, triangles, two UVs a corner): a drawn point each corner, smooth normals */
export function arraysOf(pos: ArrayLike<number>, tri: ArrayLike<number>, uv: ArrayLike<number> | null, look: string): { base: MeshArrays; uvBox: [number, number, number, number] | null } {
  const nv = pos.length / 3, nt = tri.length / 3, N = new Float32Array(nv * 3);
  for (let t = 0; t < nt; t++) {
    const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const wx = pos[c * 3] - pos[a * 3], wy = pos[c * 3 + 1] - pos[a * 3 + 1], wz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    for (const v of [a, b, c]) { N[v * 3] += nx; N[v * 3 + 1] += ny; N[v * 3 + 2] += nz; }
  }
  let box: [number, number, number, number] | null = null;
  if (uv && uv.length >= nt * 6) {
    box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < nt * 3; i++) { box[0] = Math.min(box[0], uv[i * 2]); box[1] = Math.min(box[1], uv[i * 2 + 1]); box[2] = Math.max(box[2], uv[i * 2]); box[3] = Math.max(box[3], uv[i * 2 + 1]); }
    if (box[2] - box[0] < 1e-6) box[2] = box[0] + 1e-6;
    if (box[3] - box[1] < 1e-6) box[3] = box[1] + 1e-6;
  }
  const n = nt * 3, P = new Float32Array(n * 3), nrm = new Int8Array(n * 3), col = new Uint8Array(n * 4), pm = new Uint8Array(n * 2), U = box ? new Uint16Array(n * 2) : null, idx = new Uint32Array(n);
  const [r, g, b] = hexOf(look);
  for (let i = 0; i < n; i++) {
    const v = tri[i];
    P[i * 3] = pos[v * 3]; P[i * 3 + 1] = pos[v * 3 + 1]; P[i * 3 + 2] = pos[v * 3 + 2];
    const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1;
    nrm[i * 3] = Math.round((N[v * 3] / l) * 127); nrm[i * 3 + 1] = Math.round((N[v * 3 + 1] / l) * 127); nrm[i * 3 + 2] = Math.round((N[v * 3 + 2] / l) * 127);
    col[i * 4] = r; col[i * 4 + 1] = g; col[i * 4 + 2] = b; col[i * 4 + 3] = 255;
    if (U && box && uv) for (let q = 0; q < 2; q++) U[i * 2 + q] = Math.round(((uv[i * 2 + q] - box[q]) / (box[q + 2] - box[q])) * 65535);
    idx[i] = i;
  }
  return { base: { pos: P, nrm, col, pm, uv: U, idx }, uvBox: box };
}

const objOf = (key: string, name: string, pos: ArrayLike<number>, tri: ArrayLike<number>, uv: ArrayLike<number> | null, look: string): Obj => {
  const { base, uvBox } = arraysOf(pos, tri, uv, look);
  return { ...freshObj(key, name, base, [look]), uvBox };
};

const MAIN_KEY = 'cloth', BUCKLE_KEY = 'buckle';
const buttonKey = (name: string) => `button ${name}`;
/** a piece's name as the list shows it: the model's, without the uniform's prefix and its style's suffix */
export const shortName = (name: string): string => name.replace(/^GPS_|^GPT_|^GP[A-Z]?_/, '').replace(/_(GD|Office|Field|Buttoned|Concealed|Tucked|Untucked|Out|Plain|Women|Men|Belt)(_[A-Za-z]+)*$/, '').replace(/_/g, ' ');

/** the document of a copy (with its hand edits, as they are laid over the export) */
export function garmentOf(file: string, sex: 'men' | 'women', copy: Copy, hand0: Hand | null): Garment {
  const L = copy.levels[0], L1 = copy.levels[1] ?? null, src = new Map<string, Src>(), objs: Record<string, Obj> = {}, order: string[] = [];
  const add = (o: Obj, s: Src) => { objs[o.key] = o; order.push(o.key); src.set(o.key, s); };
  add(objOf(MAIN_KEY, copy.kind === 'shirt' ? 'Shirt' : 'Trousers', L.main.pos, L.main.tri, L.main.uv, LOOK.main), { kind: 'main', name: MAIN_KEY, L: L.main, L1: L1?.main ?? null });
  for (const p of L.parts) add(objOf(p.name, shortName(p.name), p.pos, p.tri, p.uv, lookOfRole(p.role)), { kind: 'part', name: p.name, p, p1: L1?.parts.find((q) => q.name === p.name) ?? null });
  for (const b of L.buttons) {
    const d = dome(b, 20), o = objOf(buttonKey(b.name), shortName(b.name), d.pos, d.tri, d.uv, b.metal ? LOOK.metal : LOOK.button);
    add(o, { kind: 'button', name: b.name, b, b1: L1?.buttons.find((q) => q.name === b.name) ?? null, base: o.base.pos.slice() });
  }
  if (L.buckle) {
    const web = L.parts.filter((p) => p.role === 'belt'), belt: V3[] = web.flatMap((p) => Array.from({ length: p.pos.length / 3 }, (_, i): V3 => [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]));
    const pieces = buckleParts(L.buckle, 36, belt, web[0]?.thick ?? 0.003);
    const pos: number[] = [], tri: number[] = [], uv: number[] = [];
    for (const pc of pieces) { const o0 = pos.length / 3; pos.push(...pc.built.pos); for (const t of pc.built.tri) tri.push(t + o0); uv.push(...pc.built.uv); }
    const o = objOf(BUCKLE_KEY, 'Buckle', pos, tri, uv.length === tri.length * 2 ? uv : null, LOOK.buckle);
    add(o, { kind: 'buckle', name: BUCKLE_KEY, B: L.buckle, B1: L1?.buckle ?? null, base: o.base.pos.slice() });
  }
  // (the stitching sewn by hand: an object of lines each, on top)
  const stitches: Record<string, { code: number }> = {}, sewn: string[] = [];
  (hand0?.stitches ?? []).forEach((x, i) => { const key = `${STITCH}${i + 1}`; objs[key] = stitchObj(key, x.name, x.lines); stitches[key] = { code: x.code }; sewn.push(key); });
  // (the layers, the list from the top as Photoshop's: the stitching, the buckle and the buttons over the pieces, the
  // cloth at the bottom, for what sits on it; as saved, where they were)
  const stack = [...sewn, ...order.filter((k) => src.get(k)?.kind === 'buckle' || src.get(k)?.kind === 'button'), ...order.filter((k) => src.get(k)?.kind === 'part'), MAIN_KEY];
  const meta: PartMeta = { ...(hand0?.looks ? { looks: hand0.looks } : {}), ...(sewn.length ? { stitches } : {}), ...(hand0?.outline ? { outline: hand0.outline } : {}) };
  const doc: Doc = { order: stack, objs, deleted: [], ...(Object.keys(meta).length ? { meta } : {}) };
  const laid = layersIn(doc, hand0?.layers);
  return {
    file, sex, kind: copy.kind, copy, hand0, doc: laid, src, objs0: { ...laid.objs }, layers0: JSON.stringify(layersOut(laid)),
    looks0: JSON.stringify(hand0?.looks ?? {}), stitches0: JSON.stringify(stitchesOf(laid)), outline0: JSON.stringify(hand0?.outline ?? {}),
  };
}

/** the document's layers as saved: each object by its saved name (its key; one made here, its name) */
export function layersOut(doc: Doc, keyOf: (k: string) => string = (k) => k): HandLayers {
  const sit: Record<string, string> = {}, named = (l: string) => (l.startsWith('group:') ? l : keyOf(l));
  for (const k of doc.order) { const s = doc.objs[k].sit; if (s) sit[keyOf(k)] = named(s); }
  const groups = Object.values(doc.groups ?? {}).map((g) => ({ key: g.key, name: g.name, members: g.members.map(keyOf), ...(g.sit ? { sit: named(g.sit) } : {}), ...(g.shut ? { shut: true } : {}) }));
  const locked = doc.order.filter((k) => doc.objs[k].locked).map(keyOf);
  return { order: doc.order.map(keyOf), ...(groups.length ? { groups } : {}), ...(Object.keys(sit).length ? { sit } : {}), ...(locked.length ? { locked } : {}) };
}

/** `doc` with the layers `L` saved before laid over it (what is not there any more left out; what is new on top) */
function layersIn(doc: Doc, L: HandLayers | undefined): Doc {
  if (!L) return doc;
  const has = (k: string) => !!doc.objs[k], saved = (L.order ?? []).filter(has);
  const order = [...doc.order.filter((k) => !saved.includes(k)), ...saved];
  const groups: Record<string, Group> = {};
  for (const g of L.groups ?? []) {
    const members = g.members.filter(has);
    if (members.length && g.key.startsWith('group:')) groups[g.key] = { key: g.key, name: g.name, members, ...(g.sit ? { sit: g.sit } : {}), ...(g.shut ? { shut: true } : {}) };
  }
  const there = (l: string) => (l.startsWith('group:') ? !!groups[l] : has(l));
  for (const g of Object.values(groups)) if (g.sit && !there(g.sit)) delete g.sit;
  const objs = { ...doc.objs };
  for (const [k, on] of Object.entries(L.sit ?? {})) if (has(k) && there(on) && on !== k) objs[k] = { ...objs[k], sit: on };
  for (const k of L.locked ?? []) if (has(k)) objs[k] = { ...objs[k], locked: true };
  return { ...doc, order, objs, ...(Object.keys(groups).length ? { groups } : {}) };
}

// ---- the document back as a copy's pieces

/** an edited object's surface: its points welded (a source point stays one point, a new one joins a point it is on),
 *  its triangles, two UVs a corner, and where each source triangle's corners went */
interface Surface { pos: number[]; tri: number[]; uv: number[]; at: (t: number, c: number) => number }
function surfaceOf(o: Obj, srcTri: ArrayLike<number> | null): Surface {
  const m = meshOf(o), box = o.uvBox, nSrc = o.nSrc, pos: number[] = [], tri: number[] = [], uv: number[] = [];
  const bySrc = new Map<string, number>(), byPos = new Map<string, number>(), drawn = new Int32Array(m.pos.length / 3).fill(-1);
  const nt = m.idx.length / 3;
  const corner = new Map<number, number>();
  for (let k = 0; k < nt; k++) {
    const t = m.id[k];
    if (t < 0) continue;
    for (let c = 0; c < 3; c++) {
      const d = m.idx[k * 3 + c];
      if (drawn[d] < 0) {
        const x = m.pos[d * 3], y = m.pos[d * 3 + 1], z = m.pos[d * 3 + 2], pk = `${x},${y},${z}`;
        const sv = t < nSrc && srcTri ? srcTri[t * 3 + c] : -1;
        let v = sv >= 0 ? bySrc.get(`${sv}|${pk}`) : undefined;
        if (v === undefined && sv < 0) v = byPos.get(pk);
        if (v === undefined) { v = pos.length / 3; pos.push(x, y, z); if (sv >= 0) bySrc.set(`${sv}|${pk}`, v); if (!byPos.has(pk)) byPos.set(pk, v); }
        drawn[d] = v;
      }
      tri.push(drawn[d]);
      if (m.uv && box) uv.push(box[0] + (m.uv[d * 2] / 65535) * (box[2] - box[0]), box[1] + (m.uv[d * 2 + 1] / 65535) * (box[3] - box[1]));
      else uv.push(0, 0);
      if (t < nSrc) corner.set(t * 3 + c, drawn[d]);
    }
  }
  return { pos, tri, uv, at: (t, c) => corner.get(t * 3 + c) ?? -1 };
}

/** where each source point is now (NaN where its triangles are all gone) */
function movedPoints(n: number, srcTri: ArrayLike<number>, s: Surface): Float64Array {
  const out = new Float64Array(n * 3).fill(NaN);
  for (let t = 0; t < srcTri.length / 3; t++) for (let c = 0; c < 3; c++) {
    const v = srcTri[t * 3 + c], w = s.at(t, c);
    if (w < 0 || !Number.isNaN(out[v * 3])) continue;
    out[v * 3] = s.pos[w * 3]; out[v * 3 + 1] = s.pos[w * 3 + 1]; out[v * 3 + 2] = s.pos[w * 3 + 2];
  }
  return out;
}

/** a move of points `from` (the editor level's, as they were) to `to` (NaN: gone), carried to the points `pos` of
 *  another level of the same piece: each by the move of the nearest four (null where its nearest is gone) */
export function carryMove(from: ArrayLike<number>, to: ArrayLike<number>, pos: ArrayLike<number>): (number | null)[] {
  const n = from.length / 3, out: (number | null)[] = [];
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], best: [number, number][] = [];
    for (let v = 0; v < n; v++) {
      const d = (from[v * 3] - x) ** 2 + (from[v * 3 + 1] - y) ** 2 + (from[v * 3 + 2] - z) ** 2;
      if (best.length < 4) { best.push([d, v]); best.sort((a, b) => a[0] - b[0]); } else if (d < best[3][0]) { best[3] = [d, v]; best.sort((a, b) => a[0] - b[0]); }
    }
    if (!best.length || Number.isNaN(to[best[0][1] * 3])) { out.push(null, null, null); continue; }
    let s = 0, dx = 0, dy = 0, dz = 0;
    for (const [d, v] of best) {
      if (Number.isNaN(to[v * 3])) continue;
      const w = 1 / (d + 1e-10);
      s += w; dx += w * (to[v * 3] - from[v * 3]); dy += w * (to[v * 3 + 1] - from[v * 3 + 1]); dz += w * (to[v * 3 + 2] - from[v * 3 + 2]);
    }
    out.push(x + dx / s, y + dy / s, z + dz / s);
  }
  return out;
}

/** a level's surface moved by `moved` (carryMove's): its gone points and the triangles on them taken out, its openings
 *  kept on the points left */
function movedLevel<T extends { pos: number[]; tri: number[]; uv: number[] }>(L: T, moved: (number | null)[], openings?: Record<string, number[]>): { piece: T; openings?: Record<string, number[]> } {
  const n = L.pos.length / 3, map = new Int32Array(n).fill(-1), pos: number[] = [];
  for (let v = 0; v < n; v++) if (moved[v * 3] !== null) { map[v] = pos.length / 3; pos.push(moved[v * 3]!, moved[v * 3 + 1]!, moved[v * 3 + 2]!); }
  const tri: number[] = [], uv: number[] = [];
  for (let t = 0; t < L.tri.length / 3; t++) {
    const a = map[L.tri[t * 3]], b = map[L.tri[t * 3 + 1]], c = map[L.tri[t * 3 + 2]];
    if (a < 0 || b < 0 || c < 0) continue;
    tri.push(a, b, c);
    uv.push(...L.uv.slice(t * 6, t * 6 + 6));
  }
  const op = openings ? Object.fromEntries(Object.entries(openings).map(([k, loop]) => [k, loop.map((v) => map[v]).filter((v) => v >= 0)])) : undefined;
  return { piece: { ...L, pos, tri, uv }, ...(op ? { openings: op } : {}) };
}

/** the turn, stretch and move that best take points `a` to `b` (Umeyama's), as a matrix */
export function similarity(a: ArrayLike<number>, b: ArrayLike<number>): THREE.Matrix4 {
  const n = Math.min(a.length, b.length) / 3, ma = new THREE.Vector3(), mb = new THREE.Vector3();
  if (n < 3) return new THREE.Matrix4();
  for (let i = 0; i < n; i++) { ma.x += a[i * 3]; ma.y += a[i * 3 + 1]; ma.z += a[i * 3 + 2]; mb.x += b[i * 3]; mb.y += b[i * 3 + 1]; mb.z += b[i * 3 + 2]; }
  ma.divideScalar(n); mb.divideScalar(n);
  const S = new THREE.Matrix3(), e = S.elements;
  e.fill(0);
  let va = 0;
  for (let i = 0; i < n; i++) {
    const ax = a[i * 3] - ma.x, ay = a[i * 3 + 1] - ma.y, az = a[i * 3 + 2] - ma.z, bx = b[i * 3] - mb.x, by = b[i * 3 + 1] - mb.y, bz = b[i * 3 + 2] - mb.z;
    e[0] += bx * ax; e[1] += by * ax; e[2] += bz * ax; e[3] += bx * ay; e[4] += by * ay; e[5] += bz * ay; e[6] += bx * az; e[7] += by * az; e[8] += bz * az;
    va += ax * ax + ay * ay + az * az;
  }
  const R = S.clone(), Y = new THREE.Matrix3();
  for (let it = 0; it < 30; it++) {
    if (Math.abs(R.determinant()) < 1e-24) { R.identity(); break; }
    Y.copy(R).invert().transpose();
    let d = 0;
    for (let q = 0; q < 9; q++) { const x = 0.5 * (R.elements[q] + Y.elements[q]); d += Math.abs(x - R.elements[q]); R.elements[q] = x; }
    if (d < 1e-10) break;
  }
  // (the stretch: trace(Rᵀ S) over a's spread)
  let tr = 0;
  for (let q = 0; q < 9; q++) tr += R.elements[q] * S.elements[q];
  const s = va > 1e-20 ? tr / va : 1;
  const M = new THREE.Matrix4().setFromMatrix3(R).multiplyScalar(1);
  M.elements[0] *= s; M.elements[1] *= s; M.elements[2] *= s; M.elements[4] *= s; M.elements[5] *= s; M.elements[6] *= s; M.elements[8] *= s; M.elements[9] *= s; M.elements[10] *= s;
  M.elements[15] = 1;
  const t = ma.clone().applyMatrix4(M);
  return M.setPosition(mb.x - t.x, mb.y - t.y, mb.z - t.z);
}
const scaleOf = (M: THREE.Matrix4) => Math.cbrt(Math.abs(M.determinant()));
const pt = (M: THREE.Matrix4, p: V3): V3 => { const v = new THREE.Vector3(...p).applyMatrix4(M); return [v.x, v.y, v.z]; };
const dir = (M: THREE.Matrix4, d: V3): V3 => { const v = new THREE.Vector3(...d).transformDirection(M); return [v.x, v.y, v.z]; };
export const buttonMoved = (b: CopyButton, M: THREE.Matrix4): CopyButton => { const s = scaleOf(M); return { ...b, c: pt(M, b.c), n: dir(M, b.n), r: b.r * s, h: b.h * s }; };
export const buckleMoved = (B: Buckle, M: THREE.Matrix4): Buckle => {
  const s = scaleOf(M);
  return { ...B, c: pt(M, B.c), n: dir(M, B.n), r: B.r * s, h: B.h * s, frames: B.frames.map((f) => ({ ...f, c: pt(M, f.c), ax: dir(M, f.ax), ay: dir(M, f.ay), az: dir(M, f.az), w: f.w * s, h: f.h * s, t: f.t * s })) };
};

/** a surface's open loops, each in order round it (export_copy.py's loops_of: walked by the edges used once, then
 *  turned the way most of its edges go) */
function loopsOf(n: number, tri: ArrayLike<number>): number[][] {
  const cnt = new Map<number, number>(), key = (a: number, b: number) => Math.min(a, b) * n + Math.max(a, b);
  for (let t = 0; t < tri.length / 3; t++) for (let c = 0; c < 3; c++) { const k = key(tri[t * 3 + c], tri[t * 3 + (c + 1) % 3]); cnt.set(k, (cnt.get(k) ?? 0) + 1); }
  const nxt = new Map<number, number>(), adj = new Map<number, number[]>();
  for (let t = 0; t < tri.length / 3; t++) for (let c = 0; c < 3; c++) {
    const a = tri[t * 3 + c], b = tri[t * 3 + (c + 1) % 3];
    if (cnt.get(key(a, b)) !== 1) continue;
    nxt.set(a, b);
    (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
    (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
  }
  const seen = new Set<number>(), loops: number[][] = [];
  for (const v0 of adj.keys()) {
    if (seen.has(v0)) continue;
    let lp = [v0], v = v0;
    seen.add(v0);
    for (;;) { const w = adj.get(v)!.find((u) => !seen.has(u)); if (w === undefined) break; seen.add(w); lp.push(w); v = w; }
    let fwd = 0;
    for (let i = 0; i < lp.length; i++) if (nxt.get(lp[i]) === lp[(i + 1) % lp.length]) fwd++;
    if (fwd * 2 < lp.length) lp = lp.reverse();
    loops.push(lp);
  }
  return loops;
}

/** the openings of a main cloth made again (a remesh, a mirror: its points all new), found again on its open loops:
 *  each opening it had by the loop nearest it (on average, both ways, under 4 cm), started at the point nearest its
 *  first; with none to go by, named as the export names them (export_copy.py's name_loops) */
function openingsAgain(was: Main, sf: Surface, kind: Garment['kind'], file: string): { openings: Record<string, number[]>; lost: string[] } {
  const P = sf.pos, loops = loopsOf(P.length / 3, sf.tri).filter((l) => l.length >= 12);
  const d2 = (a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number) => (a[i * 3] - b[j * 3]) ** 2 + (a[i * 3 + 1] - b[j * 3 + 1]) ** 2 + (a[i * 3 + 2] - b[j * 3 + 2]) ** 2;
  const near = (a: ArrayLike<number>, la: number[], b: ArrayLike<number>, lb: number[]) => { let s = 0; for (const i of la) { let m = Infinity; for (const j of lb) m = Math.min(m, d2(a, i, b, j)); s += Math.sqrt(m); } return s / la.length; };
  const openings: Record<string, number[]> = {}, lost: string[] = [];
  const old = Object.entries(was.openings).filter(([, l]) => l.length);
  if (old.length) {
    const pairs: [number, string, number][] = [];
    for (const [name, l] of old) loops.forEach((lp, k) => pairs.push([Math.max(near(was.pos, l, P, lp), near(P, lp, was.pos, l)), name, k]));
    pairs.sort((a, b) => a[0] - b[0]);
    const used = new Set<number>();
    for (const [d, name, k] of pairs) {
      if (d > 0.04 || used.has(k) || openings[name]) continue;
      used.add(k);
      const lp = loops[k], first = was.openings[name][0];
      let at = 0, bd = Infinity;
      lp.forEach((v, i) => { const e = d2(P, v, was.pos, first); if (e < bd) { bd = e; at = i; } });
      openings[name] = [...lp.slice(at), ...lp.slice(0, at)];
    }
    for (const [name] of old) if (!openings[name]) lost.push(name);
    return { openings, lost };
  }
  if (!loops.length) return { openings, lost: kind === 'shirt' ? ['neck', 'hem'] : ['waist'] };
  const L = loops.map((lp) => { const c = [0, 0, 0]; for (const v of lp) for (let q = 0; q < 3; q++) c[q] += P[v * 3 + q] / lp.length; return { lp, c }; });
  const top = L.reduce((a, b) => (b.c[1] > a.c[1] ? b : a));
  if (kind === 'shirt') {
    openings.neck = top.lp;
    const rest = L.filter((x) => x !== top), sleeve = file.startsWith('police-shirt-concealed') ? 'cuff' : 'sleeve';
    for (const x of rest) if (Math.abs(x.c[0]) > 0.15) openings[`${sleeve}.${x.c[0] > 0 ? 'L' : 'R'}`] = x.lp;
    const hem = rest.filter((x) => Math.abs(x.c[0]) <= 0.15);
    if (hem.length) openings.hem = hem.reduce((a, b) => (b.c[1] < a.c[1] ? b : a)).lp; else lost.push('hem');
  } else {
    openings.waist = top.lp;
    for (const x of L) if (x !== top && x.c[1] <= 0.5) openings[`ankle.${x.c[0] > 0 ? 'L' : 'R'}`] = x.lp;
  }
  return { openings, lost };
}

/** UVs for a surface made again (a remesh carries none, a mirror the other side's): each triangle's corners laid on the
 *  old surface's triangle nearest them (of the twelve with the nearest middles: by its three corners, facing as it
 *  faces, so the layers of a placket a few millimetres apart are told apart), with that triangle's UVs there, so the
 *  fabric runs on as it ran (a triangle kept keeps its own) */
function uvOn(old: { pos: ArrayLike<number>; tri: ArrayLike<number>; uv: ArrayLike<number> }, sf: Surface): number[] {
  const P = old.pos, T = old.tri, nt = T.length / 3, C = new Float64Array(nt * 3), out: number[] = [];
  if (!nt || old.uv.length < nt * 6) return sf.uv;
  for (let t = 0; t < nt; t++) for (let q = 0; q < 3; q++) C[t * 3 + q] = (P[T[t * 3] * 3 + q] + P[T[t * 3 + 1] * 3 + q] + P[T[t * 3 + 2] * 3 + q]) / 3;
  const tr = new THREE.Triangle(), mid = new THREE.Vector3(), cp = new THREE.Vector3(), p = new THREE.Vector3(), w = new THREE.Vector3(), nk = new THREE.Vector3(), nt0 = new THREE.Vector3(), e = new THREE.Vector3();
  const K = 12;
  const set = (t: number) => { const at = (c: number, v: THREE.Vector3) => v.set(P[T[t * 3 + c] * 3], P[T[t * 3 + c] * 3 + 1], P[T[t * 3 + c] * 3 + 2]); at(0, tr.a); at(1, tr.b); at(2, tr.c); };
  const Q = sf.pos, best: [number, number][] = [];
  for (let k = 0; k < sf.tri.length / 3; k++) {
    mid.set(0, 0, 0);
    for (let c = 0; c < 3; c++) { const v = sf.tri[k * 3 + c]; mid.x += Q[v * 3] / 3; mid.y += Q[v * 3 + 1] / 3; mid.z += Q[v * 3 + 2] / 3; }
    best.length = 0;
    for (let t = 0; t < nt; t++) {
      const d = (C[t * 3] - mid.x) ** 2 + (C[t * 3 + 1] - mid.y) ** 2 + (C[t * 3 + 2] - mid.z) ** 2;
      if (best.length < K) { best.push([d, t]); best.sort((x, y) => x[0] - y[0]); } else if (d < best[K - 1][0]) { best[K - 1] = [d, t]; best.sort((x, y) => x[0] - y[0]); }
    }
    const v0 = sf.tri[k * 3], v1 = sf.tri[k * 3 + 1], v2 = sf.tri[k * 3 + 2];
    nk.set(Q[v1 * 3] - Q[v0 * 3], Q[v1 * 3 + 1] - Q[v0 * 3 + 1], Q[v1 * 3 + 2] - Q[v0 * 3 + 2]).cross(e.set(Q[v2 * 3] - Q[v0 * 3], Q[v2 * 3 + 1] - Q[v0 * 3 + 1], Q[v2 * 3 + 2] - Q[v0 * 3 + 2])).normalize();
    let at = best[0][1], bd = Infinity;
    for (const [, t] of best) {
      set(t);
      let d = 0;
      for (const v of [v0, v1, v2]) { tr.closestPointToPoint(p.set(Q[v * 3], Q[v * 3 + 1], Q[v * 3 + 2]), cp); d += cp.distanceToSquared(p); }
      tr.closestPointToPoint(mid, cp); d += cp.distanceToSquared(mid);
      tr.getNormal(nt0);
      d *= 1 + 2 * (1 - nk.dot(nt0));
      if (d < bd) { bd = d; at = t; }
    }
    set(at);
    for (let c = 0; c < 3; c++) {
      const v = sf.tri[k * 3 + c];
      const b = tr.getBarycoord(p.set(Q[v * 3], Q[v * 3 + 1], Q[v * 3 + 2]), w);
      if (!b || !Number.isFinite(b.x)) { out.push(old.uv[at * 6], old.uv[at * 6 + 1]); continue; }
      out.push(b.x * old.uv[at * 6] + b.y * old.uv[at * 6 + 2] + b.z * old.uv[at * 6 + 4], b.x * old.uv[at * 6 + 1] + b.y * old.uv[at * 6 + 3] + b.z * old.uv[at * 6 + 5]);
    }
  }
  return out;
}

/** a source point's first corner: its triangle and which corner */
function firstCorners(n: number, tri: ArrayLike<number>): Int32Array {
  const out = new Int32Array(n).fill(-1);
  for (let i = 0; i < tri.length; i++) if (out[tri[i]] < 0) out[tri[i]] = i;
  return out;
}

/** the corners of an object's dome or buckle as they were made, and as they are (by triangle and corner) */
function cornersNow(o: Obj, base: Float32Array): { a: number[]; b: number[] } {
  const m = meshOf(o), a: number[] = [], b: number[] = [];
  for (let k = 0; k < m.idx.length / 3; k++) {
    const t = m.id[k];
    if (t < 0 || t >= o.nSrc) continue;
    for (let c = 0; c < 3; c++) { const d = m.idx[k * 3 + c], s = t * 3 + c; a.push(base[s * 3], base[s * 3 + 1], base[s * 3 + 2]); b.push(m.pos[d * 3], m.pos[d * 3 + 1], m.pos[d * 3 + 2]); }
  }
  return { a, b };
}

/** what the hand changed, as it is now: each object not as it opened (or new), and those taken away */
export interface Changes {
  /** per level: what to lay over the copy */
  levels: HandLevel[];
  removed: string[];
  from: Record<string, string>;
  /** the editor level's points of each changed source piece as they opened and as they are now (the carry's) */
  moves: { name: string; kind: 'main' | 'part'; from: number[]; to: Float64Array }[];
  /** each changed button's and the buckle's move */
  rigid: { name: string; kind: 'button' | 'buckle'; M: THREE.Matrix4 }[];
  /** objects made in the editor: their surfaces */
  made: { name: string; piece: CopyPiece }[];
  /** the main cloth made again (a remesh, a mirror), with its openings found again: carried as it is */
  mainMade?: Main;
  /** what was changed, in words */
  said: string[];
  /** the layers as they are (src/editor/model/layers.ts), where they are not as they opened */
  layers?: HandLayers;
  /** the looks, the stitching and the outlines' stitching as they are, where they are not as they opened */
  looks?: HandLooks; stitches?: CopyStitch[]; outline?: Record<string, number>;
}

export function changesOf(g: Garment, doc: Doc): Changes {
  const L0: HandLevel = { parts: {}, buttons: {} }, L1: HandLevel = { parts: {}, buttons: {} };
  const out: Changes = { levels: [L0, L1], removed: [], from: {}, moves: [], rigid: [], made: [], said: [] };
  const has1 = g.copy.levels.length > 1;
  for (const [key, s] of g.src) if (!doc.objs[key]) { out.removed.push(s.name); out.said.push(`${shortName(s.name)} taken away`); }
  const sewn = metaOf(doc).stitches ?? {};
  for (const key of doc.order) {
    const o = doc.objs[key], s = g.src.get(key), o0 = g.objs0[key];
    // (a line of stitching: the stitching's, below)
    if (!s && sewn[key]) continue;
    // (its points as they opened: only its place in the list, or what it sits on, or its name may have changed)
    if (s && o0 && o.ops === o0.ops && o.base === o0.base) continue;
    if (!s) {
      // (an object made here: a part of the cloth's, as it is, at both levels)
      const sf = surfaceOf(o, null), piece: CopyPiece = { name: o.name, role: 'part', thick: 0.0008, pos: sf.pos, tri: sf.tri, uv: sf.uv };
      if (!sf.tri.length) continue;
      L0.parts![o.name] = piece;
      if (has1) L1.parts![o.name] = piece;
      out.made.push({ name: o.name, piece });
      out.said.push(`${o.name} made`);
      continue;
    }
    if ((s.kind === 'main' || s.kind === 'part') && o.base !== g.objs0[key]?.base) {
      // (made again whole, a mirror of its other side: as it is now at both levels, carried as a piece made here)
      // (the cloth's openings found again on its open loops, by the ones it had; the cloth carried as it is now)
      const sf0 = surfaceOf(o, null), sf = { ...sf0, uv: uvOn(s.kind === 'main' ? s.L : s.p, sf0) };
      if (s.kind === 'main') {
        const { openings, lost } = openingsAgain(s.L, sf, g.kind, g.file);
        L0.main = { pos: sf.pos, tri: sf.tri, uv: sf.uv, openings };
        if (has1) L1.main = L0.main;
        out.mainMade = L0.main;
        for (const n of lost) out.said.push(`the ${n} opening not found again`);
      }
      else { const piece = { ...s.p, pos: sf.pos, tri: sf.tri, uv: sf.uv }; L0.parts![s.name] = piece; if (has1) L1.parts![s.name] = piece; out.made.push({ name: s.name, piece }); }
      out.said.push(`${shortName(s.name)} made again`);
      continue;
    }
    if (s.kind === 'main' || s.kind === 'part') {
      const P = s.kind === 'main' ? s.L : s.p, sf = surfaceOf(o, P.tri), to = movedPoints(P.pos.length / 3, P.tri, sf);
      out.moves.push({ name: s.name, kind: s.kind, from: P.pos, to });
      if (s.kind === 'main') {
        // (the openings on the points they were on, wherever those went; a point gone, the nearest left)
        const first = firstCorners(P.pos.length / 3, P.tri), openings: Record<string, number[]> = {};
        for (const [name, loop] of Object.entries(s.L.openings)) {
          const l: number[] = [];
          for (const v of loop) {
            let w = first[v] >= 0 ? sf.at(Math.floor(first[v] / 3), first[v] % 3) : -1;
            if (w < 0) { let bd = Infinity; for (let u = 0; u < sf.pos.length / 3; u++) { const d = (sf.pos[u * 3] - P.pos[v * 3]) ** 2 + (sf.pos[u * 3 + 1] - P.pos[v * 3 + 1]) ** 2 + (sf.pos[u * 3 + 2] - P.pos[v * 3 + 2]) ** 2; if (d < bd) { bd = d; w = u; } } }
            if (w >= 0 && l[l.length - 1] !== w) l.push(w);
          }
          openings[name] = l;
        }
        L0.main = { pos: sf.pos, tri: sf.tri, uv: sf.uv, openings };
        if (has1 && s.L1) { const r = movedLevel({ pos: s.L1.pos, tri: s.L1.tri, uv: s.L1.uv }, carryMove(P.pos, to, s.L1.pos), s.L1.openings); L1.main = { ...r.piece, openings: r.openings ?? {} }; }
      } else {
        L0.parts![s.name] = { ...s.p, pos: sf.pos, tri: sf.tri, uv: sf.uv };
        if (has1 && s.p1) L1.parts![s.name] = movedLevel(s.p1, carryMove(P.pos, to, s.p1.pos)).piece;
      }
      out.said.push(`${shortName(s.name)} reshaped`);
      continue;
    }
    const { a, b } = cornersNow(o, s.base), M = similarity(a, b);
    out.rigid.push({ name: s.name, kind: s.kind, M });
    if (s.kind === 'button') {
      L0.buttons![s.name] = buttonMoved(s.b, M);
      if (has1 && s.b1) L1.buttons![s.name] = buttonMoved(s.b1, M);
    } else {
      L0.buckle = buckleMoved(s.B, M);
      if (has1 && s.B1) L1.buckle = buckleMoved(s.B1, M);
    }
    out.said.push(`${shortName(s.name)} moved`);
  }
  if (out.removed.includes(BUCKLE_KEY)) { L0.buckle = null; L1.buckle = null; }
  // (the layers: each object by its saved name, a piece made here by its name)
  const layers = layersOut(doc, (k) => (g.src.has(k) || sewn[k] ? k : doc.objs[k]?.name ?? k));
  if (JSON.stringify(layers) !== g.layers0) { out.layers = layers; out.said.push('the layers'); }
  // (the looks, the stitching and the outlines, each whole where it changed)
  const M = metaOf(doc), looks = M.looks ?? {}, stitches = stitchesOf(doc), outline = M.outline ?? {};
  if (JSON.stringify(looks) !== g.looks0) { out.looks = looks; out.said.push('the fabrics'); }
  if (JSON.stringify(stitches) !== g.stitches0) { out.stitches = stitches; out.said.push(stitches.length ? `the stitching (${stitches.length} line${stitches.length === 1 ? '' : 's'})` : 'the stitching taken away'); }
  if (JSON.stringify(outline) !== g.outline0) { out.outline = outline; out.said.push('the outlines\' stitching'); }
  return out;
}

/** the hand edits as saved: those saved before, with these over them */
export function handOf(file: string, was: Hand | null, c: Changes): Hand {
  const levels: HandLevel[] = [];
  const n = Math.max(c.levels.length, was?.levels.length ?? 0);
  for (let li = 0; li < n; li++) {
    const a = was?.levels[li] ?? {}, b = c.levels[li] ?? {};
    const L: HandLevel = { parts: { ...(a.parts ?? {}), ...(b.parts ?? {}) }, buttons: { ...(a.buttons ?? {}), ...(b.buttons ?? {}) } };
    const main = b.main ?? a.main;
    if (main) L.main = main;
    const buckle = b.buckle !== undefined ? b.buckle : a.buckle;
    if (buckle !== undefined) L.buckle = buckle;
    levels.push(L);
  }
  const layers = c.layers ?? was?.layers, looks = c.looks ?? was?.looks, stitches = c.stitches ?? was?.stitches, outline = c.outline ?? was?.outline;
  return {
    version: 1, file, saved: new Date().toISOString(), levels, removed: [...new Set([...(was?.removed ?? []), ...c.removed.filter((x) => x !== BUCKLE_KEY)])], from: { ...(was?.from ?? {}), ...c.from },
    ...(layers ? { layers } : {}), ...(looks && Object.keys(looks).length ? { looks } : {}), ...(stitches?.length ? { stitches } : {}), ...(outline && Object.keys(outline).length ? { outline } : {}),
  };
}

export { MAIN_KEY, BUCKLE_KEY, buttonKey };
