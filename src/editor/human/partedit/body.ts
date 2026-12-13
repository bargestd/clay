// The part editor's body (Kobina, 29 Nov 2026: a garment's pieces "edited on the body, posable"): a line's reference
// body as its copy was cut on (its rest), and in the QA's poses (tools/human/bespoke/partedit/bodies.mjs). A piece is
// carried into a pose by the body under it: each body point's own turn and move from the rest to the pose (fitted to
// its neighbours), the nearest few blended. The rest is the copy's own frame: what the editor saves.
import * as THREE from 'three';

export const REST = 'as cut';

export interface BodyFile { sex: 'men' | 'women'; rest: Float32Array; tri: Uint32Array; poses: string[]; posed: Float32Array[] }

/** the body file of a sex (the dev server's /__partedit?what=body) */
export async function loadBody(sex: 'men' | 'women'): Promise<BodyFile> {
  const r = await fetch(`/__partedit?what=body&sex=${sex}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`the ${sex}'s body: ${r.status} ${await r.text()}`);
  const b = await r.arrayBuffer(), dv = new DataView(b), n = dv.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as { points: number; triangles: number; poses: string[] };
  let o = 4 + n;
  o += (4 - (o % 4)) % 4;
  const N = head.points * 3, rest = new Float32Array(b, o, N);
  o += N * 4;
  const tri = new Uint32Array(b, o, head.triangles * 3);
  o += head.triangles * 12;
  const posed: Float32Array[] = [];
  for (let i = 0; i < head.poses.length; i++) { posed.push(new Float32Array(b, o, N)); o += N * 4; }
  return { sex, rest, tri, poses: head.poses, posed };
}

const CELL = 0.03;
const K = 4;

/** the body at rest and posed: where a point near it goes in a pose, and the turn there */
export class BodyPose {
  readonly n: number;
  private readonly grid = new Map<number, number[]>();
  private readonly ring: number[][];
  private readonly nrm: Float32Array;
  /** each body point's normal at rest, of length one */
  private readonly nrmU: Float32Array;
  /** each pose's turn at each body point (9 a point, column-major), made when first asked */
  private readonly turns = new Map<number, Float32Array>();

  constructor(readonly f: BodyFile) {
    const P = f.rest, n = this.n = P.length / 3;
    for (let v = 0; v < n; v++) {
      const k = this.key(Math.floor(P[v * 3] / CELL), Math.floor(P[v * 3 + 1] / CELL), Math.floor(P[v * 3 + 2] / CELL));
      let l = this.grid.get(k);
      if (!l) this.grid.set(k, l = []);
      l.push(v);
    }
    const one: Set<number>[] = Array.from({ length: n }, () => new Set());
    const T = f.tri;
    this.nrm = new Float32Array(n * 3);
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2];
      one[a].add(b); one[a].add(c); one[b].add(a); one[b].add(c); one[c].add(a); one[c].add(b);
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
      const wx = P[c * 3] - P[a * 3], wy = P[c * 3 + 1] - P[a * 3 + 1], wz = P[c * 3 + 2] - P[a * 3 + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      for (const v of [a, b, c]) { this.nrm[v * 3] += nx; this.nrm[v * 3 + 1] += ny; this.nrm[v * 3 + 2] += nz; }
    }
    this.nrmU = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) {
      const l = Math.hypot(this.nrm[v * 3], this.nrm[v * 3 + 1], this.nrm[v * 3 + 2]) || 1;
      this.nrmU[v * 3] = this.nrm[v * 3] / l; this.nrmU[v * 3 + 1] = this.nrm[v * 3 + 1] / l; this.nrmU[v * 3 + 2] = this.nrm[v * 3 + 2] / l;
    }
    // (each point's neighbours two rings out: the patch its turn is fitted to)
    this.ring = one.map((s, v) => {
      const out = new Set<number>(s);
      for (const w of s) for (const x of one[w]) out.add(x);
      out.delete(v);
      return [...out];
    });
  }

  private key(i: number, j: number, k: number): number { return ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512); }

  /** the body point under `p` (rest): the nearest, a point whose normal is turned from `n` (the cloth's there, facing
   *  out) counted as farther, so the cloth under an arm goes with the side it lies on, not the arm across from it */
  private seed(x: number, y: number, z: number, n?: ArrayLike<number> | null): number {
    const P = this.f.rest, U = this.nrmU, i0 = Math.floor(x / CELL), j0 = Math.floor(y / CELL), k0 = Math.floor(z / CELL);
    let best = -1, bd = Infinity;
    for (let r = 2; r <= 8 && best < 0; r += 2) {
      for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) for (let k = k0 - r; k <= k0 + r; k++) {
        const l = this.grid.get(this.key(i, j, k));
        if (!l) continue;
        for (const v of l) {
          const dx = P[v * 3] - x, dy = P[v * 3 + 1] - y, dz = P[v * 3 + 2] - z;
          let d = dx * dx + dy * dy + dz * dz;
          if (n) d *= 1 + 2 * (1 - (n[0] * U[v * 3] + n[1] * U[v * 3 + 1] + n[2] * U[v * 3 + 2]));
          if (d < bd) { bd = d; best = v; }
        }
      }
    }
    return Math.max(0, best);
  }

  /** how the normal `n` at `p` faces the body under it (+1 out, -1 in): which way a piece's faces are wound */
  facing(x: number, y: number, z: number, n: ArrayLike<number>): number {
    const v = this.seed(x, y, z), U = this.nrmU;
    return n[0] * U[v * 3] + n[1] * U[v * 3 + 1] + n[2] * U[v * 3 + 2];
  }

  /** the `K` body points nearest `p` (rest), with their weights: all on the patch round the point under it (an arm and
   *  the side beside it are never mixed, which tore the cloth under the arms when they were lifted) */
  nearest(x: number, y: number, z: number, out: { v: number[]; w: number[] } = { v: [], w: [] }, n?: ArrayLike<number> | null): { v: number[]; w: number[] } {
    const P = this.f.rest, s = this.seed(x, y, z, n);
    const best: [number, number][] = [];
    const take = (v: number) => {
      const dx = P[v * 3] - x, dy = P[v * 3 + 1] - y, dz = P[v * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz;
      if (best.length < K) { best.push([d, v]); best.sort((a, b) => a[0] - b[0]); } else if (d < best[K - 1][0]) { best[K - 1] = [d, v]; best.sort((a, b) => a[0] - b[0]); }
    };
    take(s);
    for (const v of this.ring[s]) take(v);
    out.v.length = 0; out.w.length = 0;
    let t = 0;
    for (const [d, v] of best) { const w = 1 / (d + 1e-6); out.v.push(v); out.w.push(w); t += w; }
    for (let i = 0; i < out.w.length; i++) out.w[i] /= t;
    return out;
  }

  /** pose `pi`'s turn at each body point: the rotation that best takes its patch from the rest to the pose */
  private turnsOf(pi: number): Float32Array {
    let R = this.turns.get(pi);
    if (R) return R;
    const A = this.f.rest, B = this.f.posed[pi], n = this.n, N = this.nrm;
    R = new Float32Array(n * 9);
    const M = new THREE.Matrix3(), X = new THREE.Matrix3(), Y = new THREE.Matrix3(), e = M.elements;
    const na = new THREE.Vector3(), nb = new THREE.Vector3();
    for (let v = 0; v < n; v++) {
      e.fill(0);
      const add = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
        // (M += b aᵀ, column-major)
        e[0] += bx * ax; e[1] += by * ax; e[2] += bz * ax;
        e[3] += bx * ay; e[4] += by * ay; e[5] += bz * ay;
        e[6] += bx * az; e[7] += by * az; e[8] += bz * az;
      };
      const ax0 = A[v * 3], ay0 = A[v * 3 + 1], az0 = A[v * 3 + 2], bx0 = B[v * 3], by0 = B[v * 3 + 1], bz0 = B[v * 3 + 2];
      let L = 0;
      for (const w of this.ring[v]) {
        const ax = A[w * 3] - ax0, ay = A[w * 3 + 1] - ay0, az = A[w * 3 + 2] - az0;
        add(ax, ay, az, B[w * 3] - bx0, B[w * 3 + 1] - by0, B[w * 3 + 2] - bz0);
        L += Math.hypot(ax, ay, az);
      }
      // (the point's normal too, as long as its patch is wide: a flat patch alone does not say which way it turned)
      L = L / Math.max(1, this.ring[v].length);
      na.set(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]).normalize().multiplyScalar(L);
      nb.copy(this.normalPosed(pi, v)).multiplyScalar(L);
      add(na.x, na.y, na.z, nb.x, nb.y, nb.z);
      // (the polar factor of M: its nearest rotation, by Newton's steps scaled by the determinant, which reach it in a
      // few steps whatever the patch's size; unscaled, a patch a centimetre across was left a stretch, not a turn)
      X.copy(M);
      for (let it = 0; it < 30; it++) {
        const det = X.determinant();
        if (!(Math.abs(det) > 1e-30)) { X.identity(); break; }
        const gm = Math.cbrt(1 / Math.abs(det));
        Y.copy(X).invert().transpose();
        const x = X.elements, y = Y.elements;
        let d = 0;
        for (let q = 0; q < 9; q++) { const nx = 0.5 * (gm * x[q] + y[q] / gm); d += Math.abs(nx - x[q]); x[q] = nx; }
        if (d < 1e-9) break;
      }
      if (X.determinant() < 0) X.identity();
      R.set(X.elements, v * 9);
    }
    this.turns.set(pi, R);
    return R;
  }

  private posedN: Map<number, Float32Array> = new Map();
  private normalPosed(pi: number, v: number): THREE.Vector3 {
    let N = this.posedN.get(pi);
    if (!N) {
      const P = this.f.posed[pi], T = this.f.tri;
      N = new Float32Array(this.n * 3);
      for (let t = 0; t < T.length; t += 3) {
        const a = T[t], b = T[t + 1], c = T[t + 2];
        const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
        const wx = P[c * 3] - P[a * 3], wy = P[c * 3 + 1] - P[a * 3 + 1], wz = P[c * 3 + 2] - P[a * 3 + 2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        for (const q of [a, b, c]) { N[q * 3] += nx; N[q * 3 + 1] += ny; N[q * 3 + 2] += nz; }
      }
      this.posedN.set(pi, N);
    }
    return _n.set(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]).normalize();
  }

  /** point (x, y, z) of the rest carried into pose `pi` (written to `out` at `o`), through the body points `near` */
  carry(pi: number, x: number, y: number, z: number, near: { v: number[]; w: number[] }, out: Float32Array | number[], o: number): void {
    const R = this.turnsOf(pi), A = this.f.rest, B = this.f.posed[pi];
    let px = 0, py = 0, pz = 0;
    for (let i = 0; i < near.v.length; i++) {
      const v = near.v[i], w = near.w[i], r = v * 9;
      const dx = x - A[v * 3], dy = y - A[v * 3 + 1], dz = z - A[v * 3 + 2];
      px += w * (B[v * 3] + R[r] * dx + R[r + 3] * dy + R[r + 6] * dz);
      py += w * (B[v * 3 + 1] + R[r + 1] * dx + R[r + 4] * dy + R[r + 7] * dz);
      pz += w * (B[v * 3 + 2] + R[r + 2] * dx + R[r + 5] * dy + R[r + 8] * dz);
    }
    out[o] = px; out[o + 1] = py; out[o + 2] = pz;
  }

  /** the rest to pose `pi` round point `p` (rest): its nearest body point's turn, moved so `p` goes where it is carried */
  frameAt(pi: number, p: THREE.Vector3, out: THREE.Matrix4): THREE.Matrix4 {
    const near = this.nearest(p.x, p.y, p.z), R = this.turnsOf(pi), q = [0, 0, 0];
    this.carry(pi, p.x, p.y, p.z, near, q, 0);
    const v = near.v[0] ?? 0, r = v * 9;
    out.set(R[r], R[r + 3], R[r + 6], 0, R[r + 1], R[r + 4], R[r + 7], 0, R[r + 2], R[r + 5], R[r + 8], 0, 0, 0, 0, 1);
    const t = p.clone().applyMatrix4(out);
    return out.setPosition(q[0] - t.x, q[1] - t.y, q[2] - t.z);
  }
}
const _n = new THREE.Vector3();
