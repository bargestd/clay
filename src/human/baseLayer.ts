// The built-in base layer (PROMPT §2's minors safeguard, §10; ADR-0012; contract.ts): every character under 18 wears a
// plain knit vest and shorts, drawn on the skin from the contract's field, in the editor and at runtime. Nothing turns
// it off: the stage puts it on whenever the age is under 18 (baseLayerRequired), and there is no toggle for it
// anywhere. The skin wholly under it is not drawn (a hide mask, baseLayerFaces' rule), and no body hair grows there.
//
// The layer is the body's own triangles (those the field reaches) on the body's drag slopes and expressions, so it moves
// with every drag and expression as the skin does; its shape is made at every bake (BaseLayerShape): the skin lifted
// along the normal by the offset and by an outward-only smoothing, so the knit bridges the skin's hollows and small
// bumps as a stretched cloth does (it is not painted on: no anatomy reads through it), with that shape's own normals.
// The material cuts it at the field's iso line, with a darker band at the hem.
//
// fieldAt and hemField run in Rust once it is in (wasm/accra-figure form.rs, figureWasm.ts; the same answer to the
// bit), their `...Ts` twins before that and under `?figure=ts`. baseLayerIndices stays in TypeScript called on its
// own (its Rust twin measured slower, the index copied across dearer than the loop) and runs in Rust inside makeForm's
// kernel; pantsField's loop, once a person, stays in TypeScript (the same reason). BaseLayerShape's twin is
// accra-human's finish.rs Layer (the body worker's PoseFinish; the figure's own shape on the page, figureWasm.ts
// shapeLayerRs).
import * as THREE from 'three';
import { landmarkAt, loadContract, renderTopology, type BodyContract } from './contract';
import { figureRs } from './figureWasm';

export interface BaseLayerData {
  contract: BodyContract;
  /** each render vertex's base vertex (the body's render vertices; the parts' come after) */
  src: Uint32Array;
  /** the adults' pants: the layer's shorts alone, a base vertex (pantsField) */
  pants: Float32Array;
}

/** the adults' pants (Kobina's 26 Nov: "the subjects should always by default wear pants … like boxer shorts"): the
 *  layer's shorts without its vest, their waistband `rise` of the way from the crotch up to the waist (a boxer's sits
 *  on the hip bones, under the natural waist), and above that line a ramp `ramp` m to the iso: the line is where the
 *  field crosses the iso, exact on any triangle, and the hem's darker band (patchBaseLayer) about 2 cm deep reads as
 *  the elastic */
export const PANTS = { rise: 0.55, ramp: 0.3 };

/** the pants' field a base vertex: the layer's own (its shorts' hem down the thighs) under the waistband's line, on
 *  the base mesh so it follows every body as the layer does */
export function pantsField(c: BodyContract, base: Float32Array): Float32Array {
  const L = c.json.landmarks, yC = landmarkAt(L.crotch, base)[1];
  const yW = (landmarkAt(L['waist.L'], base)[1] + landmarkAt(L['waist.R'], base)[1]) / 2, top = yC + PANTS.rise * (yW - yC);
  // (the loop stays in TypeScript: misc.rs pants_field measured 0.10 ms against 0.05, once a person)
  return pantsFieldTs(c.baseLayer, base, c.json.baseLayer.iso, top, PANTS.ramp);
}
export function pantsFieldTs(f: Float32Array, base: Float32Array, iso: number, top: number, ramp: number): Float32Array {
  const out = new Float32Array(f.length);
  for (let v = 0; v < f.length; v++) out[v] = Math.min(f[v], Math.max(0, iso + (top - base[3 * v + 1]) / ramp));
  return out;
}

/** the contract and the render topology, from the pack (null when the pack has no contract) */
export async function loadBaseLayer(packUrl: string): Promise<BaseLayerData | null> {
  const contract = await loadContract(packUrl);
  if (!contract) return null;
  const at = new URL(packUrl || '/', location.href);
  const r = await fetch(new URL(contract.json.base.file, at));
  if (!r.ok) throw new Error(`${contract.json.base.file}: HTTP ${r.status}`);
  const buf = await r.arrayBuffer();
  const dv = new DataView(buf);
  if (dv.getUint32(20, true) !== contract.json.base.check) throw new Error('contract: made for another base mesh');
  const base = new Float32Array(buf.slice(24, 24 + 12 * dv.getUint32(8, true)));
  return { contract, src: renderTopology(buf).src, pants: pantsField(contract, base) };
}

/** how far each point's ray out along its normal goes to meet one of the meshes (m; Infinity: not within `reach`):
 *  the pants hidden under trousers all round, which of them show below a pair of shorts, and where the cloth is so
 *  close they would show through it (the stage's coverPants). (The garments' hide masks say where the skin may go without showing through, a loose leg's
 *  crotch and a waist's edge kept: 399 of the pants' 1071 triangles under loose trousers, so they cannot say this.) The
 *  meshes' triangles in a grid of `cell`, the ray walked a half cell at a time, each cell's triangles tried once */
export function rayHits(pts: ArrayLike<number>, nrm: ArrayLike<number>, meshes: { positions: ArrayLike<number>; index: ArrayLike<number> }[], reach = 0.12, cell = 0.02): Float32Array {
  const grid = new Map<number, number[]>(), key = (x: number, y: number, z: number) => ((Math.floor(x / cell) + 512) * 1024 + (Math.floor(y / cell) + 512)) * 1024 + (Math.floor(z / cell) + 512);
  meshes.forEach((m, mi) => {
    const P = m.positions, T = m.index;
    for (let t = 0; t < T.length; t += 3) {
      const a = 3 * T[t], b = 3 * T[t + 1], c = 3 * T[t + 2], lo = [0, 0, 0], hi = [0, 0, 0];
      for (let k = 0; k < 3; k++) { lo[k] = Math.floor(Math.min(P[a + k], P[b + k], P[c + k]) / cell); hi[k] = Math.floor(Math.max(P[a + k], P[b + k], P[c + k]) / cell); }
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
        const id = ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
        let l = grid.get(id);
        if (!l) grid.set(id, (l = []));
        l.push(mi, t);
      }
    }
  });
  // (Möller–Trumbore, either side: the hit's distance along the ray, or Infinity)
  const along = (o: number[], d: number[], P: ArrayLike<number>, a: number, b: number, c: number): number => {
    const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(det) < 1e-12) return Infinity;
    const s = [o[0] - P[a], o[1] - P[a + 1], o[2] - P[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
    if (u < 0 || u > 1) return Infinity;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (v < 0 || u + v > 1) return Infinity;
    const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    return t > 0 ? t : Infinity;
  };
  const o = [0, 0, 0], d = [0, 0, 0], out = new Float32Array(pts.length / 3);
  for (let p = 0; p < pts.length; p += 3) {
    for (let k = 0; k < 3; k++) { o[k] = pts[p + k]; d[k] = nrm[p + k]; }
    const tried = new Set<number>();
    // (the nearest in the first cell out that has one: a nearer hit a cell further out is not looked for)
    let hit = Infinity;
    for (let s = 0; s <= reach + 1e-9 && hit === Infinity; s += cell / 2) {
      const id = key(o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s);
      if (tried.has(id)) continue;
      tried.add(id);
      const l = grid.get(id);
      if (l) for (let q = 0; q < l.length; q += 2) {
        const m = meshes[l[q]], t = l[q + 1], h = along(o, d, m.positions, 3 * m.index[t], 3 * m.index[t + 1], 3 * m.index[t + 2]);
        if (h <= reach && h < hit) hit = h;
      }
    }
    out[p / 3] = hit;
  }
  return out;
}

/** the field a render vertex (0 for the parts' vertices): the layer's, or `pants` the adults' pants' */
export function baseLayerAttribute(d: BaseLayerData, vertices: number, pants = false): Float32Array {
  return fieldAt(d.src, pants ? d.pants : d.contract.baseLayer, vertices);
}
/** a field over the base vertices (`f`) a render vertex (`src` each one's base vertex; 0 for the parts' vertices) */
export function fieldAt(src: Uint32Array, f: Float32Array, vertices: number): Float32Array {
  const rs = figureRs();
  return rs ? rs.field_at(src, f, vertices) : fieldAtTs(src, f, vertices);
}
export function fieldAtTs(src: Uint32Array, f: Float32Array, vertices: number): Float32Array {
  const out = new Float32Array(vertices);
  for (let r = 0; r < Math.min(vertices, src.length); r++) out[r] = f[src[r]];
  return out;
}

/** the layer's triangles (the body's, the first `bodyTris` indices, that the field reaches) and the skin's index with
 *  the triangles wholly under it made empty (a hide mask: all three corners the first) */
export function baseLayerIndices(index: Uint32Array, bodyTris: number, field: Float32Array, iso: number, inside = 0.7): { layer: Uint32Array; skin: Uint32Array; exposed: Uint8Array } {
  // (on its own it stays in TypeScript: form.rs base_layer_indices measured 0.76 ms against 0.33, the index copied in
  // and the skin's copied out for one pass; makeForm's kernel runs it in Rust with the index held)
  return baseLayerIndicesTs(index, bodyTris, field, iso, inside);
}
export function baseLayerIndicesTs(index: Uint32Array, bodyTris: number, field: Float32Array, iso: number, inside = 0.7): { layer: Uint32Array; skin: Uint32Array; exposed: Uint8Array } {
  const layer: number[] = [], skin = index.slice(), exposed = new Uint8Array(field.length);
  for (let t = 0; t < bodyTris; t += 3) {
    const a = field[index[t]], b = field[index[t + 1]], c = field[index[t + 2]];
    if (Math.max(a, b, c) > iso - 0.05) layer.push(index[t], index[t + 1], index[t + 2]);
    if (Math.min(a, b, c) > inside) skin[t + 1] = skin[t + 2] = skin[t];
    else exposed[index[t]] = exposed[index[t + 1]] = exposed[index[t + 2]] = 1;
  }
  return { layer: Uint32Array.from(layer), skin, exposed };
}

/** the field for a street level: each render vertex's signed distance to the hem (the iso line on the editor's own
 *  triangles, the first `bodyTris` indices), iso at the hem and `reach` inside it 1. A level's long triangles,
 *  interpolating it, cut the hem where the editor's does; interpolating the field itself, a step from 0 to 1 within a
 *  centimetre or so, they cut it in a saw's teeth */
export function hemField(field: Float32Array, pos: ArrayLike<number>, index: Uint32Array, bodyTris: number, iso: number, reach = 0.08): Float32Array {
  const rs = figureRs();
  return rs && pos instanceof Float32Array ? rs.hem_field(field, pos, index, bodyTris, iso, reach) : hemFieldTs(field, pos, index, bodyTris, iso, reach);
}
export function hemFieldTs(field: Float32Array, pos: ArrayLike<number>, index: Uint32Array, bodyTris: number, iso: number, reach = 0.08): Float32Array {
  const pts: number[] = [];
  for (let t = 0; t < bodyTris; t += 3) for (let e = 0; e < 3; e++) {
    const a = index[t + e], b = index[t + (e + 1) % 3];
    if (a > b) continue; // (each edge once, from its lower end; a seam's or a border's twice at most, harmless)
    const fa = field[a] - iso, fb = field[b] - iso;
    if (fa * fb >= 0) continue;
    const u = fa / (fa - fb);
    for (let k = 0; k < 3; k++) pts.push(pos[3 * a + k] + (pos[3 * b + k] - pos[3 * a + k]) * u);
  }
  // (the hem's points in cells of half the reach, keyed by a number: the cell's three coordinates offset into 10 bits
  // each, a body's few metres well inside them. A text key a cell looked up 125 times a vertex was 100 ms a person, made
  // at each switch of its level; the same points and distances)
  const cell = reach / 2, O = 512, cellKey = (cx: number, cy: number, cz: number) => ((cx + O) * 1024 + (cy + O)) * 1024 + (cz + O);
  const grid = new Map<number, number[]>();
  for (let i = 0; i < pts.length; i += 3) {
    const k = cellKey(Math.floor(pts[i] / cell), Math.floor(pts[i + 1] / cell), Math.floor(pts[i + 2] / cell));
    let l = grid.get(k);
    if (!l) grid.set(k, (l = []));
    l.push(i);
  }
  // (the cells within two of one that has points: a vertex in any other has none within reach, and its 125 cells are
  // not looked in. Most of the body is that far from the hem: 30 of a form's 50 ms went on looking, 7 Dec 2026)
  const near = new Set<number>();
  for (const k of grid.keys()) {
    const cz = (k % 1024) - O, cy = (Math.floor(k / 1024) % 1024) - O, cx = Math.floor(k / 1048576) - O;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let l = -2; l <= 2; l++) near.add(cellKey(cx + i, cy + j, cz + l));
  }
  const out = new Float32Array(field.length);
  for (let v = 0; v < field.length; v++) {
    const x = pos[3 * v], y = pos[3 * v + 1], z = pos[3 * v + 2], cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let d2 = reach * reach;
    if (near.has(cellKey(cx, cy, cz))) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) {
      const l = grid.get(cellKey(cx + i, cy + j, cz + k));
      if (l) for (const p of l) d2 = Math.min(d2, (pts[p] - x) ** 2 + (pts[p + 1] - y) ** 2 + (pts[p + 2] - z) ** 2);
    }
    const d = Math.sqrt(d2) / reach;
    out[v] = Math.min(1, Math.max(0, field[v] >= iso ? iso + (1 - iso) * d : iso * (1 - d)));
  }
  return out;
}

/** the layer's shape over a bake, per base vertex (render vertices on a seam share one, so no crack opens):
 *  1. the hollows filled: a height off the skin h >= 0 relaxed as h_v = max(0, mean over the neighbours of
 *     h_u + (p_u - p_v).n_v) (a hollow fills; a convex limb stays at 0);
 *  2. its curvature limited, as a compressive knit's is: anything rounder than a sphere of radius `round` is
 *     flattened toward it (a bump's top pressed in, a crease filled), each vertex moved along its normal by the
 *     umbrella Laplacian's excess over that sphere's (e^2 / 2r); the torso's own curves are gentler and stay. So no
 *     anatomy reads through it. Inside, the cloth may pass under a bump's top, since the skin wholly under the layer is
 *     not drawn (baseLayerIndices); near the edges, where the skin is drawn, it stays outside;
 *  2b. the drape: on the front, cloth hangs from what is above it, falling away no faster than `slope` (z by y, a
 *     column 1.2 cm wide, 12 cm up), so it does not wrap into a crease under a fullness (then the flow again, to round
 *     where it meets the skin);
 *  3. the height off the skin brought down to nothing at the drawn edge (over `edge`, 3 cm, from edgeDistance): a hem
 *     lies on the skin, so the cloth bridges a hollow only inside it. Else its edge stood up to 9 mm off the skin over
 *     a hollow (the one between the chest and the shoulder under a strap, the throat's under the neckline), and from
 *     the side the background showed through under the strap, a dark sliver;
 *  4. the offset off the skin, down to `rest` (0.7 mm) over the last `seat` (4 mm) to the edge, and the corners just
 *     outside the edge (cut away by the shader) set so the edge drawn between them and the corners inside is `rest`
 *     off the skin too: not more, so no gap to see under by at a slant; not less, or the skin would cut it ragged;
 *     and that shape's own normals */
export class BaseLayerShape {
  private readonly rep: Uint32Array;
  private readonly local: Int32Array;
  private readonly tri: Uint32Array;
  private readonly off: Uint32Array;
  private readonly nbr: Uint32Array;
  /** the field a local vertex: under 0.55 pinned in the smoothing */
  private readonly field: Float32Array;
  /** a local vertex free to pass under the skin (1), or kept outside it (0): a corner of a drawn skin triangle, or a
   *  neighbour of one */
  private readonly free: Float32Array;
  /** the layer's edges the field's iso line crosses (the drawn edge), each once: its ends (local), and how far along
   *  from the first the line crosses it */
  private readonly cross: Uint32Array;
  private readonly crossAt: Float32Array;
  /** a local vertex inside the drawn edge (the field at the iso or over) */
  private readonly inside: Uint8Array;
  constructor(d: Pick<BaseLayerData, 'src'>, layer: Uint32Array, vertices: number, field: Float32Array, exposed: Uint8Array, iso = 0.5) {
    const ofBase = new Map<number, number>(), rep: number[] = [];
    this.local = new Int32Array(vertices).fill(-1);
    for (const r of layer) {
      const b = d.src[r];
      let l = ofBase.get(b);
      if (l === undefined) { l = rep.length; ofBase.set(b, l); rep.push(r); }
      this.local[r] = l;
    }
    this.rep = Uint32Array.from(rep);
    this.field = Float32Array.from(rep, (r) => field[r]);
    this.tri = Uint32Array.from(layer, (r) => this.local[r]);
    const sets = rep.map(() => new Set<number>());
    for (let t = 0; t < this.tri.length; t += 3) for (let a = 0; a < 3; a++) {
      const i = this.tri[t + a], j = this.tri[t + (a + 1) % 3];
      sets[i].add(j); sets[j].add(i);
    }
    this.off = new Uint32Array(rep.length + 1);
    sets.forEach((x, i) => { this.off[i + 1] = this.off[i] + x.size; });
    this.nbr = new Uint32Array(this.off[rep.length]);
    sets.forEach((x, i) => { let k = this.off[i]; for (const u of x) this.nbr[k++] = u; });
    const out = new Uint8Array(rep.length);
    for (let r = 0; r < vertices; r++) if (this.local[r] >= 0 && exposed[r]) out[this.local[r]] = 1;
    this.free = new Float32Array(rep.length).fill(1);
    for (let v = 0; v < rep.length; v++) {
      if (out[v]) { this.free[v] = 0; continue; }
      for (let k = this.off[v]; k < this.off[v + 1]; k++) if (out[this.nbr[k]]) { this.free[v] = 0; break; }
    }
    const ends: number[] = [], at: number[] = [];
    for (let t = 0; t < this.tri.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = this.tri[t + e], b = this.tri[t + (e + 1) % 3];
      if (a > b) continue; // (an edge inside the layer is in two triangles, once each way; the line crosses none on its border)
      const fa = this.field[a] - iso, fb = this.field[b] - iso;
      if (fa * fb >= 0) continue;
      ends.push(a, b);
      at.push(fa / (fa - fb));
    }
    this.cross = Uint32Array.from(ends);
    this.crossAt = Float32Array.from(at);
    this.inside = Uint8Array.from(this.field, (f) => (f >= iso ? 1 : 0));
  }

  /** each local vertex inside the drawn edge: how far inside it (positions P), up to `reach`; 0 outside. The distance
   *  is to the edge's points on the layer's edges, in a grid of `reach` */
  private edgeDistance(P: Float32Array, reach: number): Float32Array {
    const n = this.rep.length, m = this.crossAt.length, X = new Float32Array(3 * m), dist = new Float32Array(n);
    const key = (x: number, y: number, z: number) => ((Math.floor(x / reach) + 512) * 1024 + (Math.floor(y / reach) + 512)) * 1024 + (Math.floor(z / reach) + 512);
    const grid = new Map<number, number[]>();
    for (let i = 0; i < m; i++) {
      const a = 3 * this.cross[2 * i], b = 3 * this.cross[2 * i + 1], u = this.crossAt[i];
      for (let k = 0; k < 3; k++) X[3 * i + k] = P[a + k] + (P[b + k] - P[a + k]) * u;
      const id = key(X[3 * i], X[3 * i + 1], X[3 * i + 2]);
      let l = grid.get(id);
      if (!l) grid.set(id, (l = []));
      l.push(i);
    }
    for (let v = 0; v < n; v++) {
      if (!this.inside[v]) continue;
      const x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2];
      const cx = Math.floor(x / reach), cy = Math.floor(y / reach), cz = Math.floor(z / reach);
      let d2 = reach * reach;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        for (const p of grid.get(((cx + i + 512) * 1024 + (cy + j + 512)) * 1024 + (cz + k + 512)) ?? []) {
          d2 = Math.min(d2, (X[3 * p] - x) ** 2 + (X[3 * p + 1] - y) ** 2 + (X[3 * p + 2] - z) ** 2);
        }
      }
      dist[v] = Math.sqrt(d2);
    }
    return dist;
  }
  /** the layer's positions and normals (render vertices; the others' left as they are) from a bake's; and, into
   *  `outside`, the same shape kept wholly outside the skin, for the street's levels: a coarse level draws skin the
   *  editor hides (its triangles span more of the field), so its layer may not pass under the skin anywhere */
  apply(pos: ArrayLike<number>, nrm: ArrayLike<number>, outPos: Float32Array, outNrm: Float32Array, offset: number, outside?: { pos: Float32Array; nrm: Float32Array }, fill = 16, flow = 60, round = 0.12, slope = 0.35, edge = 0.03, seat = 0.004, rest = 0.0007): void {
    const n = this.rep.length, P = new Float32Array(3 * n), N = new Float32Array(3 * n), F = this.field;
    for (let l = 0; l < n; l++) for (let a = 0; a < 3; a++) { P[3 * l + a] = pos[3 * this.rep[l] + a]; N[3 * l + a] = nrm[3 * this.rep[l] + a]; }
    // (every move is along the skin's normal smoothed over some rings, the shape's at a larger scale: a small
    // protrusion's sides face sideways, and moving along their own normals would thin it, not lower it)
    for (let pass = 0; pass < 8; pass++) {
      const S = new Float32Array(3 * n);
      for (let v = 0; v < n; v++) {
        for (let a = 0; a < 3; a++) S[3 * v + a] = N[3 * v + a];
        for (let k = this.off[v]; k < this.off[v + 1]; k++) { const u = 3 * this.nbr[k]; for (let a = 0; a < 3; a++) S[3 * v + a] += N[u + a]; }
        const l = Math.hypot(S[3 * v], S[3 * v + 1], S[3 * v + 2]) || 1;
        for (let a = 0; a < 3; a++) S[3 * v + a] /= l;
      }
      N.set(S);
    }
    // 1. the hollows
    let h = new Float32Array(n), next = new Float32Array(n);
    for (let it = 0; it < fill; it++) {
      for (let v = 0; v < n; v++) {
        let s = 0;
        const k0 = this.off[v], k1 = this.off[v + 1];
        for (let k = k0; k < k1; k++) {
          const u = this.nbr[k];
          s += h[u] + (P[3 * u] - P[3 * v]) * N[3 * v] + (P[3 * u + 1] - P[3 * v + 1]) * N[3 * v + 1] + (P[3 * u + 2] - P[3 * v + 2]) * N[3 * v + 2];
        }
        next[v] = k1 > k0 ? Math.min(0.012, Math.max(0, s / (k1 - k0))) : 0;
      }
      [h, next] = [next, h];
    }
    let Q = new Float32Array(3 * n), T = new Float32Array(3 * n);
    for (let v = 0; v < n; v++) for (let a = 0; a < 3; a++) Q[3 * v + a] = P[3 * v + a] + N[3 * v + a] * h[v];
    // 2. the curvature limited (the hem's vertices pinned)
    const tau = new Float32Array(n);
    for (let v = 0; v < n; v++) {
      let e = 0;
      for (let k = this.off[v]; k < this.off[v + 1]; k++) {
        const u = 3 * this.nbr[k];
        e += (P[u] - P[3 * v]) ** 2 + (P[u + 1] - P[3 * v + 1]) ** 2 + (P[u + 2] - P[3 * v + 2]) ** 2;
      }
      tau[v] = e / Math.max(1, this.off[v + 1] - this.off[v]) / (2 * round);
    }
    const limit = (iterations: number) => {
      for (let it = 0; it < iterations; it++) {
        for (let v = 0; v < n; v++) {
          const k0 = this.off[v], k1 = this.off[v + 1];
          T[3 * v] = Q[3 * v]; T[3 * v + 1] = Q[3 * v + 1]; T[3 * v + 2] = Q[3 * v + 2];
          if (F[v] < 0.55 || k1 === k0) continue;
          let x = 0, y = 0, z = 0;
          for (let k = k0; k < k1; k++) { const u = 3 * this.nbr[k]; x += Q[u]; y += Q[u + 1]; z += Q[u + 2]; }
          const m = 1 / (k1 - k0);
          const ln = (x * m - Q[3 * v]) * N[3 * v] + (y * m - Q[3 * v + 1]) * N[3 * v + 1] + (z * m - Q[3 * v + 2]) * N[3 * v + 2];
          const ex = ln < -tau[v] ? ln + tau[v] : ln > tau[v] ? ln - tau[v] : 0;
          if (ex) for (let a = 0; a < 3; a++) T[3 * v + a] += 0.5 * ex * N[3 * v + a];
        }
        [Q, T] = [T, Q];
      }
    };
    limit(flow);
    // 2b. the drape (front-facing vertices bucketed by x, 1 cm cells)
    const cells = new Map<number, number[]>();
    for (let v = 0; v < n; v++) {
      if (N[3 * v + 2] < 0.35 || F[v] < 0.55) continue;
      const c = Math.floor(P[3 * v] / 0.01);
      let l = cells.get(c);
      if (!l) cells.set(c, (l = []));
      l.push(v);
    }
    // (top down and in place, so a lift carries on down the column)
    const order = [...cells.values()].flat().sort((a, b) => Q[3 * b + 1] - Q[3 * a + 1]);
    for (const v of order) {
      const c = Math.floor(P[3 * v] / 0.01);
      let zt = Q[3 * v + 2];
      for (let dc = -1; dc <= 1; dc++) for (const u of cells.get(c + dc) ?? []) {
        const dy = Q[3 * u + 1] - Q[3 * v + 1];
        if (dy <= 0 || dy > 0.12 || Math.abs(Q[3 * u] - Q[3 * v]) > 0.012) continue;
        zt = Math.max(zt, Q[3 * u + 2] - slope * dy);
      }
      const lift = Math.min(0.02, (zt - Q[3 * v + 2]) / N[3 * v + 2]);
      if (lift > 0) for (let a = 0; a < 3; a++) Q[3 * v + a] += lift * N[3 * v + a];
    }
    limit(flow >> 2);
    // 3. the height off the skin: free inside, outside near the edges, down to nothing at the edge (its share 1 at
    // `edge` inside it and on, eased in); 4. the offset, down to `rest` over the last `seat` to the edge, so a corner
    // by the edge is near the skin and the edge between it and one cut away can be too
    const O = outside ? new Float32Array(3 * n) : null, near = this.edgeDistance(P, edge), height = new Float32Array(n);
    for (let v = 0; v < n; v++) {
      let d = (Q[3 * v] - P[3 * v]) * N[3 * v] + (Q[3 * v + 1] - P[3 * v + 1]) * N[3 * v + 1] + (Q[3 * v + 2] - P[3 * v + 2]) * N[3 * v + 2];
      const s = 1 - near[v] / edge, w = 1 - s * s, sat = this.inside[v] ? Math.min(1, near[v] / seat) : 1;
      if (O) for (let a = 0; a < 3; a++) O[3 * v + a] = P[3 * v + a] + N[3 * v + a] * (offset + Math.max(0, d) * w);
      d = this.free[v] ? Math.max(-0.008, d) : Math.max(0, d);
      height[v] = rest + (offset - rest) * sat + d * w;
      for (let a = 0; a < 3; a++) Q[3 * v + a] = P[3 * v + a] + N[3 * v + a] * height[v];
    }
    // the shape's normals (area-weighted), smoothed twice over the neighbours
    let M = new Float32Array(3 * n);
    for (let t = 0; t < this.tri.length; t += 3) {
      const i = 3 * this.tri[t], j = 3 * this.tri[t + 1], k = 3 * this.tri[t + 2];
      const ux = Q[j] - Q[i], uy = Q[j + 1] - Q[i + 1], uz = Q[j + 2] - Q[i + 2], vx = Q[k] - Q[i], vy = Q[k + 1] - Q[i + 1], vz = Q[k + 2] - Q[i + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      for (const c of [i, j, k]) { M[c] += cx; M[c + 1] += cy; M[c + 2] += cz; }
    }
    for (let pass = 0; pass < 2; pass++) {
      const S = new Float32Array(3 * n);
      for (let v = 0; v < n; v++) {
        const l = Math.hypot(M[3 * v], M[3 * v + 1], M[3 * v + 2]) || 1;
        for (let a = 0; a < 3; a++) S[3 * v + a] = 2 * M[3 * v + a] / l;
        for (let k = this.off[v]; k < this.off[v + 1]; k++) {
          const u = this.nbr[k], lu = Math.hypot(M[3 * u], M[3 * u + 1], M[3 * u + 2]) || 1;
          for (let a = 0; a < 3; a++) S[3 * v + a] += M[3 * u + a] / lu;
        }
      }
      M = S;
    }
    // (a corner just outside the edge is cut away, so its height is free: each the one that brings the edge's points on
    // its edges nearest to `rest` off the skin, least squares, so the edge drawn between it and a corner inside lies
    // there, as the street's hem lies on the skin, with next to no gap to see under the cloth by at a slant. Not on the
    // skin itself: what the fit leaves over (half a millimetre) would put the edge under it in places, and the skin
    // would cut it ragged. Its normal the one made with it at the offset, so the cut-away corner does not tilt the
    // shading at the edge. The street's shape keeps them at the offset, never under the skin)
    const num = new Float32Array(n), den = new Float32Array(n);
    for (let i = 0; i < this.crossAt.length; i++) {
      const p = this.cross[2 * i], q = this.cross[2 * i + 1], u = this.crossAt[i];
      const [o, c, k] = this.inside[p] ? [q, u, (1 - u) * height[p]] : [p, 1 - u, u * height[q]];
      num[o] += c * (k - rest);
      den[o] += c * c;
    }
    for (let v = 0; v < n; v++) {
      if (den[v] > 0) for (let a = 0; a < 3; a++) Q[3 * v + a] = P[3 * v + a] + N[3 * v + a] * Math.max(-0.03, -num[v] / den[v]);
    }
    for (let r = 0; r < this.local.length; r++) {
      const v = this.local[r];
      if (v < 0) continue;
      const l = Math.hypot(M[3 * v], M[3 * v + 1], M[3 * v + 2]) || 1;
      for (let a = 0; a < 3; a++) { outPos[3 * r + a] = Q[3 * v + a]; outNrm[3 * r + a] = M[3 * v + a] / l; }
      if (O) for (let a = 0; a < 3; a++) { outside!.pos[3 * r + a] = O[3 * v + a]; outside!.nrm[3 * r + a] = M[3 * v + a] / l; }
    }
  }
}

/** what the layer's shape over a pose needs, all of it plain data (a person's body worker shapes its poses with it:
 *  src/human/finish.ts, the crowd's): the BaseLayerShape's making (the render vertices' base vertices, the layer's
 *  triangles, the field, the skin left exposed), the offset, and the corners a street level reaches past the shape
 *  (`outer`) with whether the shape kept outside the skin is wanted */
export interface LayerShapeSetup {
  src: Uint32Array; layer: Uint32Array; vertices: number; field: Float32Array; exposed: Uint8Array;
  offset: number; outer: Uint32Array; outside: boolean;
}

/** the layer's shape over a pose's skin (`pos`, `nrm`: render vertices) into its own positions and normals and, into
 *  `outside`, the shape kept outside the skin with the `outer` corners set on the skin by the offset: the figure's
 *  shapeBaseLayer and a person's worker, the same */
export function shapeOver(shape: BaseLayerShape, pos: ArrayLike<number>, nrm: ArrayLike<number>, outPos: Float32Array, outNrm: Float32Array, offset: number,
  outside: { pos: Float32Array; nrm: Float32Array } | undefined, outer: ArrayLike<number>): void {
  shape.apply(pos, nrm, outPos, outNrm, offset, outside);
  if (outside) for (let i = 0; i < outer.length; i++) {
    const v = outer[i];
    for (let a = 0; a < 3; a++) { outside.pos[3 * v + a] = pos[3 * v + a] + nrm[3 * v + a] * offset; outside.nrm[3 * v + a] = nrm[3 * v + a]; }
  }
}

/** the hem's darker band: from the iso past it to where it ends (in the field), and how dark at the hem; the minors'
 *  layer's, and the pants' broader and darker (their waistband's elastic, about 3 cm) */
export const LAYER_BAND = { layer: [0.015, 0.07, 0.78], pants: [0.012, 0.1, 0.6] } as const;
export interface BaseLayerUniforms { uLayerIso: THREE.IUniform<number>; uLayerBand: THREE.IUniform<THREE.Vector3> }
export function baseLayerUniforms(): BaseLayerUniforms { return { uLayerIso: { value: 0.5 }, uLayerBand: { value: new THREE.Vector3(...LAYER_BAND.layer) } }; }

/** the layer into a material's shaders, after its own (the stage's live slopes and expressions): the cut at the iso
 *  line and, unless `depth`, the hem's darker band */
export function patchBaseLayer(sh: THREE.WebGLProgramParametersWithUniforms, u: BaseLayerUniforms, depth = false): void {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = 'attribute float aBase;\nvarying float vBase;\n' + sh.vertexShader
    .replace('#include <project_vertex>', 'vBase = aBase;\n#include <project_vertex>');
  sh.fragmentShader = 'varying float vBase;\nuniform float uLayerIso;\nuniform vec3 uLayerBand;\n' + sh.fragmentShader
    .replace('void main() {', 'void main() {\n\tif (vBase < uLayerIso) discard;');
  if (!depth) {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n\tdiffuseColor.rgb *= mix(uLayerBand.z, 1.0, smoothstep(uLayerIso + uLayerBand.x, uLayerIso + uLayerBand.y, vBase));');
  }
}

/** the knit's look: a soft heathered grey, matte, with a cloth's sheen */
export function baseLayerMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0x9d9a95, roughness: 0.92, metalness: 0, sheen: 0.7, sheenRoughness: 0.75, sheenColor: new THREE.Color(0xd8d4ce),
  });
}
