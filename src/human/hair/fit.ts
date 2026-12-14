// The hair on any head (ADR-0012): a style grown once on the hair's head (hm08's base mesh, head.ts) is carried onto a
// character's head two ways, both through the universal topology:
//
// - **Bound** (everything rooted on the skin and short: the strands of short hair, the beard, the brows, the lashes):
//   each root is bound, once a style, to the closest point of hm08's triangles on the base head (a triangle, its
//   barycentrics, its height off the skin). On a character it is that point of the same triangle, and the strand is
//   turned with the triangle (its frame's turn) and grown from there in the shader: exact on any head, a lash stays on
//   its lid however the eye is shaped, and moves with the lid (stage.ts EXPR_GLSL at the nearest corner).
// - **Warped** (the cards, which stand off the scalp and hang to the shoulders): a smooth displacement field through
//   the anchors (head.json: hm08 vertices spread over the head, the neck and the shoulders), a polyharmonic radial basis
//   (phi(r) = r, with an affine part), sampled once a bake on a lattice and read trilinearly; directions by the
//   lattice's slope (the warp's Jacobian).
import type { HairHeadJson } from './head';
import { fromHead } from './head';

// ---- the warp: base head -> character, through the anchors

/** the lattice the warp is read on (his head space: down to the chest for long hair), and its step (m) */
const BOX_MIN = [-0.32, -0.62, -0.34], BOX_MAX = [0.32, 0.26, 0.26];
const CELL = 0.02;

/** solve A x = B in place for m right-hand sides (Gaussian elimination, partial pivoting); A n x n row-major, B n x m */
function solve(A: Float64Array, B: Float64Array, n: number, m: number): void {
  for (let c = 0; c < n; c++) {
    let p = c, best = Math.abs(A[c * n + c]);
    for (let r = c + 1; r < n; r++) { const v = Math.abs(A[r * n + c]); if (v > best) { best = v; p = r; } }
    if (p !== c) {
      for (let k = 0; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t; }
      for (let k = 0; k < m; k++) { const t = B[c * m + k]; B[c * m + k] = B[p * m + k]; B[p * m + k] = t; }
    }
    const d = A[c * n + c] || 1e-12;
    for (let r = c + 1; r < n; r++) {
      const f = A[r * n + c] / d;
      if (f === 0) continue;
      for (let k = c; k < n; k++) A[r * n + k] -= f * A[c * n + k];
      for (let k = 0; k < m; k++) B[r * m + k] -= f * B[c * m + k];
    }
  }
  for (let c = n - 1; c >= 0; c--) {
    for (let k = 0; k < m; k++) {
      let s = B[c * m + k];
      for (let j = c + 1; j < n; j++) s -= A[c * n + j] * B[j * m + k];
      B[c * m + k] = s / (A[c * n + c] || 1e-12);
    }
  }
}

export class HeadWarp {
  /** the lattice's displacement (base place -> character place, m), 3 a node */
  private readonly grid: Float32Array;
  private readonly dims: [number, number, number];
  private readonly min: [number, number, number];
  private readonly cell: number;
  /** the point and the Jacobian (rows) last read */
  readonly at = new Float64Array(3);
  readonly J = new Float64Array(9);

  /** src: the anchors' base places; dst: the same vertices on the character (3 a vertex) */
  constructor(private readonly json: HairHeadJson, src: ArrayLike<number>, dst: ArrayLike<number>) {
    const n = src.length / 3, N = n + 4;
    const A = new Float64Array(N * N), B = new Float64Array(N * 3);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) A[i * N + j] = Math.hypot(src[i * 3] - src[j * 3], src[i * 3 + 1] - src[j * 3 + 1], src[i * 3 + 2] - src[j * 3 + 2]);
      const row = [src[i * 3], src[i * 3 + 1], src[i * 3 + 2], 1];
      for (let k = 0; k < 4; k++) { A[i * N + n + k] = row[k]; A[(n + k) * N + i] = row[k]; }
      for (let a = 0; a < 3; a++) B[i * 3 + a] = dst[i * 3 + a] - src[i * 3 + a];
    }
    solve(A, B, N, 3);
    const lo = [0, 0, 0], hi = [0, 0, 0];
    fromHead(json, BOX_MIN[0], BOX_MIN[1], BOX_MIN[2], lo);
    fromHead(json, BOX_MAX[0], BOX_MAX[1], BOX_MAX[2], hi);
    this.min = [lo[0], lo[1], lo[2]];
    this.cell = CELL / json.fit.scale;
    this.dims = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / this.cell) + 1) as [number, number, number];
    const [nx, ny, nz] = this.dims;
    const g = (this.grid = new Float32Array(nx * ny * nz * 3));
    const sx = new Float64Array(n), sy = new Float64Array(n), sz = new Float64Array(n);
    for (let c = 0; c < n; c++) { sx[c] = src[c * 3]; sy[c] = src[c * 3 + 1]; sz[c] = src[c * 3 + 2]; }
    for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o += 3) {
      const x = lo[0] + i * this.cell, y = lo[1] + j * this.cell, z = lo[2] + k * this.cell;
      let dx = B[n * 3] * x + B[(n + 1) * 3] * y + B[(n + 2) * 3] * z + B[(n + 3) * 3];
      let dy = B[n * 3 + 1] * x + B[(n + 1) * 3 + 1] * y + B[(n + 2) * 3 + 1] * z + B[(n + 3) * 3 + 1];
      let dz = B[n * 3 + 2] * x + B[(n + 1) * 3 + 2] * y + B[(n + 2) * 3 + 2] * z + B[(n + 3) * 3 + 2];
      for (let c = 0; c < n; c++) {
        const ex = x - sx[c], ey = y - sy[c], ez = z - sz[c];
        const r = Math.sqrt(ex * ex + ey * ey + ez * ez);
        dx += B[c * 3] * r; dy += B[c * 3 + 1] * r; dz += B[c * 3 + 2] * r;
      }
      g[o] = dx; g[o + 1] = dy; g[o + 2] = dz;
    }
  }

  /** a point of his head space onto the character: `at` its place there, `J` the warp's Jacobian at it (I + the
   *  displacement's slope; directions are carried by it) */
  read(hx: number, hy: number, hz: number): void {
    const s = this.json.fit.scale, f = this.json.fit.offset;
    const x = (hx - f[0]) / s, y = (hy - f[1]) / s, z = (hz - f[2]) / s;
    const [nx, ny, nz] = this.dims, c = this.cell;
    const fx = Math.min(Math.max((x - this.min[0]) / c, 0), nx - 1.001);
    const fy = Math.min(Math.max((y - this.min[1]) / c, 0), ny - 1.001);
    const fz = Math.min(Math.max((z - this.min[2]) / c, 0), nz - 1.001);
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
    const u = fx - i, v = fy - j, w = fz - k;
    const g = this.grid, sx = 3, sy = nx * 3, sz = nx * ny * 3, b = i * sx + j * sy + k * sz;
    const P = [x, y, z];
    for (let a = 0; a < 3; a++) {
      const c000 = g[b + a], c100 = g[b + sx + a], c010 = g[b + sy + a], c110 = g[b + sx + sy + a];
      const c001 = g[b + sz + a], c101 = g[b + sx + sz + a], c011 = g[b + sy + sz + a], c111 = g[b + sx + sy + sz + a];
      this.at[a] = P[a] + (1 - w) * ((1 - v) * ((1 - u) * c000 + u * c100) + v * ((1 - u) * c010 + u * c110)) + w * ((1 - v) * ((1 - u) * c001 + u * c101) + v * ((1 - u) * c011 + u * c111));
      this.J[a * 3] = (a === 0 ? 1 : 0) + ((1 - w) * ((1 - v) * (c100 - c000) + v * (c110 - c010)) + w * ((1 - v) * (c101 - c001) + v * (c111 - c011))) / c;
      this.J[a * 3 + 1] = (a === 1 ? 1 : 0) + ((1 - w) * ((1 - u) * (c010 - c000) + u * (c110 - c100)) + w * ((1 - u) * (c011 - c001) + u * (c111 - c101))) / c;
      this.J[a * 3 + 2] = (a === 2 ? 1 : 0) + ((1 - v) * ((1 - u) * (c001 - c000) + u * (c101 - c100)) + v * ((1 - u) * (c011 - c010) + u * (c111 - c110))) / c;
    }
  }
}

/** the character's head against the base's: the first `count` anchors (the head's), their spread about their middle,
 *  as a ratio (a child's head is smaller, and its short hair, brows and lashes with it) */
export function headScale(src: ArrayLike<number>, dst: ArrayLike<number>, count: number): number {
  const spread = (p: ArrayLike<number>) => {
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < count; i++) { cx += p[i * 3]; cy += p[i * 3 + 1]; cz += p[i * 3 + 2]; }
    cx /= count; cy /= count; cz /= count;
    let s = 0;
    for (let i = 0; i < count; i++) s += (p[i * 3] - cx) ** 2 + (p[i * 3 + 1] - cy) ** 2 + (p[i * 3 + 2] - cz) ** 2;
    return Math.sqrt(s / count);
  };
  return spread(dst) / Math.max(1e-6, spread(src));
}

/** the cards' vertices onto the character: places, and the normal and the strand's direction (i8, w kept) */
export function warpCards(warp: HeadWarp, pos: Float32Array, nrm: Int8Array, tan: Int8Array, outPos: Float32Array, outNrm: Int8Array, outTan: Int8Array): void {
  const J = warp.J, at = warp.at, n = pos.length / 3;
  const turn = (src: Int8Array, out: Int8Array, v: number) => {
    const x = src[v * 4], y = src[v * 4 + 1], z = src[v * 4 + 2];
    const a = J[0] * x + J[1] * y + J[2] * z, b = J[3] * x + J[4] * y + J[5] * z, c = J[6] * x + J[7] * y + J[8] * z;
    const l = Math.hypot(a, b, c) || 1;
    out[v * 4] = Math.round((a / l) * 127); out[v * 4 + 1] = Math.round((b / l) * 127); out[v * 4 + 2] = Math.round((c / l) * 127);
    out[v * 4 + 3] = src[v * 4 + 3];
  };
  for (let v = 0; v < n; v++) {
    warp.read(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    outPos[v * 3] = at[0]; outPos[v * 3 + 1] = at[1]; outPos[v * 3 + 2] = at[2];
    turn(nrm, outNrm, v);
    turn(tan, outTan, v);
  }
}

/** the cards' rest on the body: the vertices near the skin (on the scalp, the neck, the shoulders and the back), each
 *  bound to its closest base triangle with its height off the skin on the hair's head */
export interface CardRest {
  /** the card vertices bound */
  vertex: Uint32Array;
  bind: Binding;
}

/** the most (m) a card is kept off the skin under it: hair that hung free on the hair's head is kept this far off a
 *  skin that has risen into it */
const REST_FREE = 0.006;

/** how far (m) a card that rests on the clothes is kept off their surface: about a lock's own thickness */
const CLOTH_GAP = 0.003;
/** the most (m) clothes stand off the skin and are still lain on (a puffer's 6 cm); and how far under the skin a ray
 *  starts (a garment pressed a little into the skin by the fit's tolerance) */
const CLOTH_REACH = 0.08, CLOTH_UNDER = 0.004;

/** after the warp: a card vertex the warp left lower over its triangle on the character than it was on the hair's
 *  head (the warp is smooth between its anchors, and broader or higher shoulders than the base's rise into the hair
 *  that lay on them or hung by them) is pushed back out along the triangle's normal: to its height there, at most
 *  REST_FREE. Only out, never in; where the warp is exact (the scalp, near its anchors) nothing moves. With the worn
 *  clothes (`shell`), the same along the same normal onto their outermost surface there (Kobina, 7 Dec 2026: "the hair
 *  doesn't enter the body but it does enter the clothing"): hair that lay on the shoulders lies on the jacket's.
 *  `cpos` the character's base places; returns how many were pushed */
export function restCards(rest: CardRest, cpos: ArrayLike<number>, outPos: Float32Array, shell: ClothesShell | null = null): number {
  const { vertex, bind } = rest, nn = [0, 0, 0], sp = [0, 0, 0];
  const over = shell ? clothesOver(rest, cpos, shell) : null;
  let pushed = 0;
  for (let i = 0; i < vertex.length; i++) {
    const lift = bind.lift[i];
    if (!(lift > -0.002)) continue;
    const a = bind.tri[i * 3], b = bind.tri[i * 3 + 1], c = bind.tri[i * 3 + 2];
    const wa = bind.bary[i * 3], wb = bind.bary[i * 3 + 1], wc = bind.bary[i * 3 + 2];
    triNormal(cpos, a, b, c, nn);
    const v = vertex[i] * 3;
    let h = 0;
    for (let k = 0; k < 3; k++) {
      sp[k] = wa * cpos[a * 3 + k] + wb * cpos[b * 3 + k] + wc * cpos[c * 3 + k];
      h += (outPos[v + k] - sp[k]) * nn[k];
    }
    let want = Math.min(lift, REST_FREE);
    // (the clothes over the skin there: their outermost surface off it, between the triangle's corners' (skin where a
    // corner has none), and the card on top of it)
    if (over) {
      const ha = over[a], hb = over[b], hc = over[c];
      if (ha > -Infinity || hb > -Infinity || hc > -Infinity) {
        const t = wa * Math.max(0, ha) + wb * Math.max(0, hb) + wc * Math.max(0, hc);
        want = Math.max(want, t + CLOTH_GAP);
      }
    }
    if (h >= want - 0.0002) continue;
    for (let k = 0; k < 3; k++) outPos[v + k] += (want - h) * nn[k];
    pushed++;
  }
  return pushed;
}

// ---- the clothes worn, for the cards to rest on

/** a garment as the hair needs it: its category (only what covers the shoulders, the back and the chest is lain on),
 *  its render places and triangles as fitted at rest (the body's rest frame, as the base places), and its triangles
 *  tucked under another (packed bits; not drawn, not lain on) */
export interface ShellGarment {
  manifest: { category: string };
  positions: Float32Array; index: Uint32Array; tucked: Uint32Array | null;
  /** how far it is drawn standing off where it was fitted (m: view.ts garmentPush, a level's and a layer's); the cards
   *  lie on it as drawn (14 Dec 2026: at the middle level a tee drawn 9 mm out over the 3 mm the hair lay on, the hair
   *  went into it). None: 0 */
  push?: number;
}
/** what the hair can lie on: tops, dresses, one-pieces and the base layer's top (exported for the Rust port's wrapper,
 *  fitWasm.ts PlacingWasm, which hands it only these) */
export const UNDER_HAIR = /^(top\.|dress$|onepiece$|base\.top$)/;
/** the grid's cell (m) */
const SHELL_CELL = 0.04;

/** the worn clothes the cards rest on (restCards): the triangles of the garments that can be under hair, at rest, near
 *  where the hair rests (the cards' rest vertices' skin, CLOTH_REACH round it), in a grid for the rays. Made once a fit
 *  (the Wardrobe's), O(triangles) */
export class ClothesShell {
  private readonly tri: Float32Array;
  /** each triangle's garment's push (ShellGarment.push); null: none pushed */
  private readonly push: Float64Array | null;
  private readonly cells = new Map<number, number[]>();
  private readonly stamp: Uint32Array;
  private mark = 0;
  readonly triangles: number;

  private constructor(tri: Float32Array, push: Float64Array | null) {
    this.tri = tri;
    this.push = push;
    this.triangles = tri.length / 9;
    this.stamp = new Uint32Array(this.triangles);
    for (let t = 0; t < this.triangles; t++) {
      const o = t * 9;
      const lo = [0, 1, 2].map((k) => Math.floor(Math.min(tri[o + k], tri[o + 3 + k], tri[o + 6 + k]) / SHELL_CELL));
      const hi = [0, 1, 2].map((k) => Math.floor(Math.max(tri[o + k], tri[o + 3 + k], tri[o + 6 + k]) / SHELL_CELL));
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        const key = cellKey(x, y, z), l = this.cells.get(key);
        if (l) l.push(t); else this.cells.set(key, [t]);
      }
    }
  }

  /** the shell of `garments` (those that can be under hair) within `box` ([min x, y, z, max x, y, z], the hair's rest
   *  round the body), or null when none covers it */
  static of(garments: readonly ShellGarment[], box: ArrayLike<number> | null = null): ClothesShell | null {
    const out: number[] = [], push: number[] = [];
    let pushed = false;
    for (const g of garments) {
      if (!UNDER_HAIR.test(g.manifest.category)) continue;
      const P = g.positions, I = g.index, tk = g.tucked, gp = g.push ?? 0;
      if (gp !== 0) pushed = true;
      for (let t = 0; t < I.length / 3; t++) {
        if (tk && (tk[t >> 5] >>> (t & 31)) & 1) continue;
        const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
        if (box) {
          let off = false;
          for (let k = 0; k < 3 && !off; k++) {
            const mn = Math.min(P[a + k], P[b + k], P[c + k]), mx = Math.max(P[a + k], P[b + k], P[c + k]);
            off = mx < box[k] || mn > box[k + 3];
          }
          if (off) continue;
        }
        out.push(P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]);
        push.push(gp);
      }
    }
    return out.length ? new ClothesShell(Float32Array.from(out), pushed ? Float64Array.from(push) : null) : null;
  }

  /** the outermost of the clothes along the ray from `p` along `n` (unit), as its distance where it is drawn (its
   *  garment's push past where the ray meets it in [lo, hi]); -Infinity where the ray meets none */
  height(p: ArrayLike<number>, n: ArrayLike<number>, lo: number, hi: number): number {
    const T = this.tri, stamp = this.stamp, pu = this.push;
    if (++this.mark === 0xffffffff) { stamp.fill(0); this.mark = 1; }
    const mark = this.mark;
    let best = -Infinity, last = NaN;
    const steps = Math.ceil((hi - lo) / (SHELL_CELL * 0.5));
    for (let s = 0; s <= steps; s++) {
      const d = lo + ((hi - lo) * s) / steps;
      const key = cellKey(Math.floor((p[0] + n[0] * d) / SHELL_CELL), Math.floor((p[1] + n[1] * d) / SHELL_CELL), Math.floor((p[2] + n[2] * d) / SHELL_CELL));
      if (key === last) continue;
      last = key;
      const list = this.cells.get(key);
      if (!list) continue;
      for (const t of list) {
        if (stamp[t] === mark) continue;
        stamp[t] = mark;
        // (Möller and Trumbore, both sides)
        const o = t * 9;
        const e1x = T[o + 3] - T[o], e1y = T[o + 4] - T[o + 1], e1z = T[o + 5] - T[o + 2];
        const e2x = T[o + 6] - T[o], e2y = T[o + 7] - T[o + 1], e2z = T[o + 8] - T[o + 2];
        const px = n[1] * e2z - n[2] * e2y, py = n[2] * e2x - n[0] * e2z, pz = n[0] * e2y - n[1] * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-14) continue;
        const inv = 1 / det, tx = p[0] - T[o], ty = p[1] - T[o + 1], tz = p[2] - T[o + 2];
        const u = (tx * px + ty * py + tz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const w = (n[0] * qx + n[1] * qy + n[2] * qz) * inv;
        if (w < 0 || u + w > 1) continue;
        const d2 = (e2x * qx + e2y * qy + e2z * qz) * inv;
        // (drawn its garment's push further out)
        const h = pu ? d2 + pu[t] : d2;
        if (d2 >= lo && d2 <= hi && h > best) best = h;
      }
    }
    return best;
  }
}

/** how far the clothes stand off the skin at each base vertex under the cards' rest (-Infinity: none there, or not
 *  under the hair): a ray from the vertex along its normal (its rest triangles' normals, summed) to the outermost
 *  garment. One ray a vertex, not a card vertex: a few thousand, the card vertices between them interpolated */
function clothesOver(rest: CardRest, cpos: ArrayLike<number>, shell: ClothesShell): Float32Array {
  const { bind } = rest, nv = cpos.length / 3, vn = new Float32Array(nv * 3), nn = [0, 0, 0];
  for (let i = 0; i < bind.count; i++) {
    if (!(bind.lift[i] > -0.002)) continue;
    const a = bind.tri[i * 3], b = bind.tri[i * 3 + 1], c = bind.tri[i * 3 + 2];
    triNormal(cpos, a, b, c, nn);
    for (const v of [a, b, c]) { vn[v * 3] += nn[0]; vn[v * 3 + 1] += nn[1]; vn[v * 3 + 2] += nn[2]; }
  }
  const out = new Float32Array(nv).fill(-Infinity), p = [0, 0, 0], d = [0, 0, 0];
  for (let v = 0; v < nv; v++) {
    const l = Math.hypot(vn[v * 3], vn[v * 3 + 1], vn[v * 3 + 2]);
    if (!(l > 0)) continue;
    for (let k = 0; k < 3; k++) { p[k] = cpos[v * 3 + k]; d[k] = vn[v * 3 + k] / l; }
    out[v] = shell.height(p, d, -CLOTH_UNDER, CLOTH_REACH);
  }
  return out;
}

/** a grid cell's key (cells within ±1000 of the origin: ±40 m) */
const cellKey = (x: number, y: number, z: number) => ((x + 1024) * 2048 + (y + 1024)) * 2048 + (z + 1024);

/** the box round where the cards rest (their rest vertices' skin), CLOTH_REACH out: what of the clothes is kept */
export function restBox(rest: CardRest, cpos: ArrayLike<number>): number[] | null {
  const { bind } = rest, box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < bind.count; i++) {
    if (!(bind.lift[i] > -0.002)) continue;
    for (let k = 0; k < 3; k++) {
      const x = bind.bary[i * 3] * cpos[bind.tri[i * 3] * 3 + k] + bind.bary[i * 3 + 1] * cpos[bind.tri[i * 3 + 1] * 3 + k] + bind.bary[i * 3 + 2] * cpos[bind.tri[i * 3 + 2] * 3 + k];
      if (x < box[k]) box[k] = x;
      if (x > box[k + 3]) box[k + 3] = x;
    }
  }
  if (!(box[0] <= box[3])) return null;
  for (let k = 0; k < 3; k++) { box[k] -= CLOTH_REACH; box[k + 3] += CLOTH_REACH; }
  return box;
}

// ---- bound: a root on hm08's triangles

/** each root's triangle (its corners: hm08 vertices), barycentrics and height off the skin, on the base head */
export interface Binding {
  count: number;
  tri: Uint32Array;
  bary: Float32Array;
  /** along the triangle's normal (m, base places) */
  lift: Float32Array;
  /** the corner nearest the root: whose expression lists move it */
  vertex: Uint32Array;
}

/** closest point of triangle abc to p, as barycentrics (Ericson, Real-Time Collision Detection 5.1.5) */
function closestBary(p: number[], a: number[], b: number[], c: number[], out: number[]): void {
  const ab0 = b[0] - a[0], ab1 = b[1] - a[1], ab2 = b[2] - a[2], ac0 = c[0] - a[0], ac1 = c[1] - a[1], ac2 = c[2] - a[2];
  const ap0 = p[0] - a[0], ap1 = p[1] - a[1], ap2 = p[2] - a[2];
  const d1 = ab0 * ap0 + ab1 * ap1 + ab2 * ap2, d2 = ac0 * ap0 + ac1 * ap1 + ac2 * ap2;
  if (d1 <= 0 && d2 <= 0) { out[0] = 1; out[1] = 0; out[2] = 0; return; }
  const bp0 = p[0] - b[0], bp1 = p[1] - b[1], bp2 = p[2] - b[2];
  const d3 = ab0 * bp0 + ab1 * bp1 + ab2 * bp2, d4 = ac0 * bp0 + ac1 * bp1 + ac2 * bp2;
  if (d3 >= 0 && d4 <= d3) { out[0] = 0; out[1] = 1; out[2] = 0; return; }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); out[0] = 1 - v; out[1] = v; out[2] = 0; return; }
  const cp0 = p[0] - c[0], cp1 = p[1] - c[1], cp2 = p[2] - c[2];
  const d5 = ab0 * cp0 + ab1 * cp1 + ab2 * cp2, d6 = ac0 * cp0 + ac1 * cp1 + ac2 * cp2;
  if (d6 >= 0 && d5 <= d6) { out[0] = 0; out[1] = 0; out[2] = 1; return; }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); out[0] = 1 - w; out[1] = 0; out[2] = w; return; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); out[0] = 0; out[1] = 1 - w; out[2] = w; return; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  out[0] = 1 - v - w; out[1] = v; out[2] = w;
}

function triNormal(P: ArrayLike<number>, i: number, j: number, k: number, out: number[] | Float64Array, o = 0): void {
  const ux = P[j * 3] - P[i * 3], uy = P[j * 3 + 1] - P[i * 3 + 1], uz = P[j * 3 + 2] - P[i * 3 + 2];
  const vx = P[k * 3] - P[i * 3], vy = P[k * 3 + 1] - P[i * 3 + 1], vz = P[k * 3 + 2] - P[i * 3 + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
  out[o] = nx / l; out[o + 1] = ny / l; out[o + 2] = nz / l;
}

/** hm08's triangles above the cut, hashed on a lattice, for the closest-point search (base places) */
export class SkinIndex {
  private readonly cells = new Map<number, number[]>();
  private readonly cell = 0.01;
  constructor(readonly pos: Float32Array, readonly tri: Uint32Array, minY: number) {
    const P = pos;
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
      if (P[a + 1] < minY && P[b + 1] < minY && P[c + 1] < minY) continue;
      const lo = [0, 1, 2].map((k) => Math.floor(Math.min(P[a + k], P[b + k], P[c + k]) / this.cell));
      const hi = [0, 1, 2].map((k) => Math.floor(Math.max(P[a + k], P[b + k], P[c + k]) / this.cell));
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
        const key = SkinIndex.key(i, j, k);
        let l = this.cells.get(key);
        if (!l) this.cells.set(key, (l = []));
        l.push(t);
      }
    }
  }
  private static key(i: number, j: number, k: number): number { return ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512); }

  /** bind roots given in his head space (3 a root). With `reach` (m), a root farther than that from the skin is left
   *  unbound: its lift NaN */
  bind(json: HairHeadJson, roots: Float32Array, reach = Infinity): Binding {
    const n = roots.length / 3, P = this.pos, T = this.tri;
    const out: Binding = { count: n, tri: new Uint32Array(n * 3), bary: new Float32Array(n * 3), lift: new Float32Array(n), vertex: new Uint32Array(n) };
    const p = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], w = [0, 0, 0], best = [0, 0, 0], nn = [0, 0, 0];
    const rings = Number.isFinite(reach) ? Math.min(10, Math.ceil(reach / this.cell)) : 6;
    for (let r = 0; r < n; r++) {
      fromHead(json, roots[r * 3], roots[r * 3 + 1], roots[r * 3 + 2], p);
      const ci = Math.floor(p[0] / this.cell), cj = Math.floor(p[1] / this.cell), ck = Math.floor(p[2] / this.cell);
      let bestD = Infinity, bestT = -1;
      // (shells of cells, the root's own first, then wider until a triangle is found, and one more after that, so a
      // nearer triangle a cell over is not missed)
      for (let ring = 0, stop = rings; ring <= stop; ring++) {
        for (let i = ci - ring; i <= ci + ring; i++) for (let j = cj - ring; j <= cj + ring; j++) for (let k = ck - ring; k <= ck + ring; k++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj), Math.abs(k - ck)) < ring) continue;
          const l = this.cells.get(SkinIndex.key(i, j, k));
          if (!l) continue;
          for (const t of l) {
            const ia = T[t] * 3, ib = T[t + 1] * 3, ic = T[t + 2] * 3;
            a[0] = P[ia]; a[1] = P[ia + 1]; a[2] = P[ia + 2];
            b[0] = P[ib]; b[1] = P[ib + 1]; b[2] = P[ib + 2];
            c[0] = P[ic]; c[1] = P[ic + 1]; c[2] = P[ic + 2];
            closestBary(p, a, b, c, w);
            const x = w[0] * a[0] + w[1] * b[0] + w[2] * c[0] - p[0], y = w[0] * a[1] + w[1] * b[1] + w[2] * c[1] - p[1], z = w[0] * a[2] + w[1] * b[2] + w[2] * c[2] - p[2];
            const d = x * x + y * y + z * z;
            if (d < bestD) { bestD = d; bestT = t; best[0] = w[0]; best[1] = w[1]; best[2] = w[2]; }
          }
        }
        if (bestT >= 0 && stop === rings) stop = Math.min(rings, ring + 1);
      }
      if (Number.isFinite(reach) && (bestT < 0 || bestD > reach * reach)) { out.lift[r] = NaN; continue; }
      if (bestT < 0) bestT = 0;
      const i0 = T[bestT], i1 = T[bestT + 1], i2 = T[bestT + 2];
      out.tri[r * 3] = i0; out.tri[r * 3 + 1] = i1; out.tri[r * 3 + 2] = i2;
      out.bary[r * 3] = best[0]; out.bary[r * 3 + 1] = best[1]; out.bary[r * 3 + 2] = best[2];
      triNormal(P, i0, i1, i2, nn);
      let lift = 0;
      for (let q = 0; q < 3; q++) lift += (p[q] - (best[0] * P[i0 * 3 + q] + best[1] * P[i1 * 3 + q] + best[2] * P[i2 * 3 + q])) * nn[q];
      out.lift[r] = lift;
      out.vertex[r] = best[0] >= best[1] && best[0] >= best[2] ? i0 : best[1] >= best[2] ? i1 : i2;
    }
    return out;
  }
}

/** a triangle's frame: its first edge, its normal, their cross (rows) */
function frame(P: ArrayLike<number>, i: number, j: number, k: number, F: Float64Array): void {
  let ex = P[j * 3] - P[i * 3], ey = P[j * 3 + 1] - P[i * 3 + 1], ez = P[j * 3 + 2] - P[i * 3 + 2];
  const l = Math.hypot(ex, ey, ez) || 1;
  ex /= l; ey /= l; ez /= l;
  triNormal(P, i, j, k, F, 3);
  const nx = F[3], ny = F[4], nz = F[5];
  F[0] = ex; F[1] = ey; F[2] = ez;
  F[6] = ny * ez - nz * ey; F[7] = nz * ex - nx * ez; F[8] = nx * ey - ny * ex;
}

/** a rotation matrix (row-major, applied as R d) as a quaternion (x, y, z, w) into `q` at `o` (Shepperd's way: from
 *  the largest of the four) */
function toQuat(R: ArrayLike<number>, q: Float32Array | number[], o = 0): void {
  let qx: number, qy: number, qz: number, qw: number;
  const tr = R[0] + R[4] + R[8];
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    qw = 0.25 * s; qx = (R[7] - R[5]) / s; qy = (R[2] - R[6]) / s; qz = (R[3] - R[1]) / s;
  } else if (R[0] > R[4] && R[0] > R[8]) {
    const s = Math.sqrt(1 + R[0] - R[4] - R[8]) * 2;
    qw = (R[7] - R[5]) / s; qx = 0.25 * s; qy = (R[1] + R[3]) / s; qz = (R[2] + R[6]) / s;
  } else if (R[4] > R[8]) {
    const s = Math.sqrt(1 + R[4] - R[0] - R[8]) * 2;
    qw = (R[2] - R[6]) / s; qx = (R[1] + R[3]) / s; qy = 0.25 * s; qz = (R[5] + R[7]) / s;
  } else {
    const s = Math.sqrt(1 + R[8] - R[0] - R[4]) * 2;
    qw = (R[3] - R[1]) / s; qx = (R[2] + R[6]) / s; qy = (R[5] + R[7]) / s; qz = 0.25 * s;
  }
  const l = Math.hypot(qx, qy, qz, qw) || 1;
  q[o] = qx / l; q[o + 1] = qy / l; q[o + 2] = qz / l; q[o + 3] = qw / l;
}

/** each base vertex's triangles (CSR: `tri[at[v]..at[v + 1]]`, each a triangle's first index in the triangle list) */
export interface VertexTris { at: Uint32Array; tri: Uint32Array }
export function vertexTris(n: number, tri: Uint32Array): VertexTris {
  const at = new Uint32Array(n + 1);
  for (let i = 0; i < tri.length; i++) at[tri[i] + 1]++;
  for (let v = 0; v < n; v++) at[v + 1] += at[v];
  const out = new Uint32Array(at[n]), fill = at.slice(0, n);
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) out[fill[tri[t + k]]++] = t;
  return { at, tri: out };
}

const _polarC = new Float64Array(9);
/** the polar part of a 3×3 (row-major, in place): the rotation nearest it (Higham's scaled Newton iteration,
 *  X <- (gX + X^-T / g) / 2). False where it is degenerate or a reflection */
function polar(X: Float64Array): boolean {
  const C = _polarC;
  for (let it = 0; it < 12; it++) {
    const a = X[0], b = X[1], c = X[2], d = X[3], e = X[4], f = X[5], g = X[6], h = X[7], i = X[8];
    C[0] = e * i - f * h; C[1] = f * g - d * i; C[2] = d * h - e * g;
    C[3] = c * h - b * i; C[4] = a * i - c * g; C[5] = b * g - a * h;
    C[6] = b * f - c * e; C[7] = c * d - a * f; C[8] = a * e - b * d;
    const det = a * C[0] + b * C[1] + c * C[2];
    if (!(det > 1e-30)) return false;
    // (C / det is X^-T; the scale g evens the two norms, for a few steps from any start)
    let nx = 0, nc = 0;
    for (let k = 0; k < 9; k++) { nx += X[k] * X[k]; nc += C[k] * C[k]; }
    const gm = Math.sqrt(Math.sqrt(nc) / det / Math.sqrt(nx)), ig = 1 / (gm * det);
    let moved = 0;
    for (let k = 0; k < 9; k++) { const y = 0.5 * (gm * X[k] + C[k] * ig); moved += Math.abs(y - X[k]); X[k] = y; }
    if (moved < 1e-9) break;
  }
  return true;
}

/** the vertices `verts`' turns from the base to the character (x, y, z, w each, into `out` at the vertex): the rotation
 *  that best carries the edges and the normals of the vertex's triangles (the polar part of their cross-covariance, as
 *  as-rigid-as-possible's local step takes it). A triangle's own frame turns with whichever of its edges is first, so
 *  under a stretch two triangles side by side turn apart by a few degrees, up to tens: a strand turned with its own
 *  triangle lies across its neighbours' (a patchwork in short hair's grain). Blended from the corners by a root's
 *  barycentrics (placeBound), the turn is smooth over the skin */
export function vertexTurns(vt: VertexTris, tri: Uint32Array, bpos: ArrayLike<number>, cpos: ArrayLike<number>, verts: Uint32Array, out: Float32Array): void {
  const S = new Float64Array(9), eb = new Float64Array(9), ec = new Float64Array(9);
  // (the triangle from corner v: its two edges, and its normal at their scale)
  const edges = (P: ArrayLike<number>, v: number, a: number, b: number, E: Float64Array) => {
    for (let q = 0; q < 3; q++) { E[q] = P[a * 3 + q] - P[v * 3 + q]; E[3 + q] = P[b * 3 + q] - P[v * 3 + q]; }
    const nx = E[1] * E[5] - E[2] * E[4], ny = E[2] * E[3] - E[0] * E[5], nz = E[0] * E[4] - E[1] * E[3];
    const s = 1 / Math.sqrt(Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    E[6] = nx * s; E[7] = ny * s; E[8] = nz * s;
  };
  for (let n = 0; n < verts.length; n++) {
    const v = verts[n];
    S.fill(0);
    for (let x = vt.at[v]; x < vt.at[v + 1]; x++) {
      const t = vt.tri[x];
      const k = tri[t] === v ? 0 : tri[t + 1] === v ? 1 : 2, a = tri[t + (k + 1) % 3], b = tri[t + (k + 2) % 3];
      edges(bpos, v, a, b, eb);
      edges(cpos, v, a, b, ec);
      for (let e = 0; e < 9; e += 3) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r * 3 + c] += ec[e + r] * eb[e + c];
    }
    if (vt.at[v + 1] > vt.at[v] && polar(S)) toQuat(S, out, v * 4);
    else { out[v * 4] = 0; out[v * 4 + 1] = 0; out[v * 4 + 2] = 0; out[v * 4 + 3] = 1; }
  }
}

/** the vertices bindings' roots stand on, once each */
export function boundVertices(binds: Binding[], n: number): Uint32Array {
  const mark = new Uint8Array(n);
  for (const b of binds) for (let i = 0; i < b.count * 3; i++) mark[b.tri[i]] = 1;
  const out: number[] = [];
  for (let v = 0; v < n; v++) if (mark[v]) out.push(v);
  return Uint32Array.from(out);
}

/** the bound roots on a character: `bpos` hm08's base places, `cpos` the character's (both 3 a base vertex). Each
 *  root's place (3) into `root`, its turn from the base to the character into `quat` as a quaternion's x, y and z (its
 *  w >= 0, so they say it), blended from its triangle's corners' `turns` (vertexTurns), or, without them, its
 *  triangle's frame's; and in w's place, the root's share kept, all of it (RootKeep's, after: the GPU has no room for
 *  one more attribute on a face's strands) */
export function placeBound(bind: Binding, bpos: ArrayLike<number>, cpos: ArrayLike<number>, root: Float32Array, quat: Float32Array, rootStride = 3, turns?: Float32Array): void {
  const F0 = new Float64Array(9), F1 = new Float64Array(9), R = new Float64Array(9), q0 = [0, 0, 0, 1];
  let li = -1, lj = -1, lk = -1;
  for (let r = 0; r < bind.count; r++) {
    const i = bind.tri[r * 3], j = bind.tri[r * 3 + 1], k = bind.tri[r * 3 + 2];
    const u = bind.bary[r * 3], v = bind.bary[r * 3 + 1], w = bind.bary[r * 3 + 2];
    if (i !== li || j !== lj || k !== lk) {
      li = i; lj = j; lk = k;
      frame(cpos, i, j, k, F1);
      if (!turns) {
        frame(bpos, i, j, k, F0);
        // R = F1^T F0: a direction in the base triangle's frame, put in the character's
        for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) R[a * 3 + b] = F1[a] * F0[b] + F1[3 + a] * F0[3 + b] + F1[6 + a] * F0[6 + b];
        toQuat(R, q0);
      }
    }
    for (let q = 0; q < 3; q++) root[r * rootStride + q] = u * cpos[i * 3 + q] + v * cpos[j * 3 + q] + w * cpos[k * 3 + q] + F1[3 + q] * bind.lift[r];
    if (turns) {
      // (the corners' turns, each on the first's side of the sphere, weighted and normalised)
      const a = i * 4, b = j * 4, c = k * 4;
      const sb = turns[a] * turns[b] + turns[a + 1] * turns[b + 1] + turns[a + 2] * turns[b + 2] + turns[a + 3] * turns[b + 3] < 0 ? -v : v;
      const sc = turns[a] * turns[c] + turns[a + 1] * turns[c + 1] + turns[a + 2] * turns[c + 2] + turns[a + 3] * turns[c + 3] < 0 ? -w : w;
      let x = 0, l = 0;
      for (let q = 0; q < 4; q++) { x = u * turns[a + q] + sb * turns[b + q] + sc * turns[c + q]; quat[r * 4 + q] = x; l += x * x; }
      l = 1 / (Math.sqrt(l) || 1);
      for (let q = 0; q < 4; q++) quat[r * 4 + q] *= l;
    } else for (let q = 0; q < 4; q++) quat[r * 4 + q] = q0[q];
    const o = r * 4;
    if (quat[o + 3] < 0) { quat[o] = -quat[o]; quat[o + 1] = -quat[o + 1]; quat[o + 2] = -quat[o + 2]; }
    quat[o + 3] = 1;
  }
}

// ---- the share of a set's roots kept, so it is as thick on every triangle

/** the hair worker scatters this many times his roots (grow.ts overRoots), and a character draws as many as he would on
 *  each of hm08's triangles, stretched as it is (RootKeep) */
export const ROOTS_OVER = 1.5;

/** a triangle's area, twice over */
function area2(P: ArrayLike<number>, i: number, j: number, k: number): number {
  const ax = P[j * 3] - P[i * 3], ay = P[j * 3 + 1] - P[i * 3 + 1], az = P[j * 3 + 2] - P[i * 3 + 2];
  const bx = P[k * 3] - P[i * 3], by = P[k * 3 + 1] - P[i * 3 + 1], bz = P[k * 3 + 2] - P[i * 3 + 2];
  return Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
}

/** the share of a bound set's roots kept on a character (into its turns' w, after placeBound), so the hair is as thick
 *  on every one of hm08's triangles. His roots are scattered evenly over the hair's head, and each triangle carries its
 *  own onto the character, which stretches each its own way: on the default man, from 0.7 to 1.5 times the middle one
 *  (2% to 98%), the hair as much thinner or thicker. Short hair showed the triangles, a patchwork of thicker and thinner
 *  patches and rows (Kobina, 21 Nov 2026: "the chequerboard is still there, although less pronounced"; the PoC grows
 *  and draws its hair on the one smooth surface, so it has none). The worker scatters ROOTS_OVER times as many, and a
 *  triangle keeps the share that leaves the hair as thick on it as the head's hair is on the whole (the head's
 *  stretch, over all the set's triangles), as many as before in all; a triangle stretched more than ROOTS_OVER times
 *  that keeps all its roots and is a little thin. Made once a grow (`rnd`: a lash, set on its lid, is always kept);
 *  `apply` at each fit */
export class RootKeep {
  /** each root's triangle (its place in `tris`), or -1: always kept */
  private readonly at: Int32Array;
  /** the set's triangles (their first indices in the triangle list), and each one's stretch at the last fit */
  private readonly tris: Uint32Array;
  private readonly stretch: Float32Array;
  constructor(bind: Binding, private readonly tri: Uint32Array, vt: VertexTris, rnd: ArrayLike<number>, facial: boolean) {
    const n = bind.count, slot = new Map<number, number>(), first: number[] = [];
    this.at = new Int32Array(n).fill(-1);
    for (let r = 0; r < n; r++) {
      if (facial && rnd[r * 4 + 3] > 4.5) continue;
      const i = bind.tri[r * 3], j = bind.tri[r * 3 + 1], k = bind.tri[r * 3 + 2];
      for (let x = vt.at[i]; x < vt.at[i + 1]; x++) {
        const f = vt.tri[x], a = tri[f], b = tri[f + 1], c = tri[f + 2];
        if (!((a === j || b === j || c === j) && (a === k || b === k || c === k))) continue;
        let s = slot.get(f);
        if (s === undefined) { slot.set(f, (s = first.length)); first.push(f); }
        this.at[r] = s;
        break;
      }
    }
    this.tris = Uint32Array.from(first);
    this.stretch = new Float32Array(first.length);
  }

  /** the share kept of each root on the character (`bpos` hm08's base places, `cpos` the character's), into `quat`'s w
   *  (4 a root) */
  apply(bind: Binding, bpos: ArrayLike<number>, cpos: ArrayLike<number>, quat: Float32Array): void {
    const T = this.tri, tris = this.tris;
    let ab = 0, ac = 0;
    for (let s = 0; s < tris.length; s++) {
      const f = tris[s], b = area2(bpos, T[f], T[f + 1], T[f + 2]), c = area2(cpos, T[f], T[f + 1], T[f + 2]);
      this.stretch[s] = b > 0 ? c / b : 1;
      ab += b; ac += c;
    }
    const whole = ab > 0 ? (ac / ab) * ROOTS_OVER : 1;
    for (let r = 0; r < bind.count; r++) {
      const s = this.at[r];
      quat[r * 4 + 3] = s < 0 ? 1 : Math.min(1, this.stretch[s] / whole);
    }
  }
}
