// Breaking a solid along our cracks with three-pinata's slicer (src/destruct/vendor/three-pinata, MIT, Dan Greenheck).
// three-pinata breaks a mesh into Voronoi cells; here the pieces are instead the regions our crack pattern closes off
// (src/destruct/crackPattern.ts), so the pieces that fly are exactly the ones the cracks drew. A piece's outline is
// jagged and not convex: it is split into convex parts (earcut, then Hertel-Mehlhorn: merge triangles across a
// diagonal while the result stays convex), each part is cut out of the solid by the planes through its sides,
// at right angles to the face (three-pinata's sliceFragment, which closes every cut with a face of the inside
// material), and the faces the parts' shared diagonals made inside the piece are dropped. The parts' corners are also
// what the physics wants: a convex hull each, the piece one body made of them.
import earcut from 'earcut';
import { Vector2, Vector3 } from 'three';
import { crackPattern, type Blow, type CrackPattern } from './crackPattern';
import { fractureKernel } from './kernel';
import { Fragment, SlicedMeshSubmesh } from './vendor/three-pinata/entities/Fragment';
import { sliceFragment } from './vendor/three-pinata/fracture/SliceFragment';

/** a closed mesh: its vertices (position, normal, uv) and triangles */
export interface Solid { positions: Float32Array; normals: Float32Array; uvs: Float32Array; indices: Uint32Array; convex: boolean; }

/** the face the cracks are drawn on: a point (u, v) of it is o + u * du + v * dv (du, dv unit, at right angles) */
export interface FaceFrame { o: Vector3; du: Vector3; dv: Vector3; }

/** a piece broken out of a solid */
export interface Broken {
  positions: Float32Array; normals: Float32Array; uvs: Float32Array; indices: Uint32Array;
  /** the indices up to here are the solid's own faces, after it the broken faces (inside material) */
  outer: number;
  /** each convex part's corners (x y z ...), for a convex-hull collider */
  hulls: Float32Array[];
}

const TEX_SCALE = new Vector2(1, 1), TEX_OFFSET = new Vector2(0, 0);

/**
 * The convex parts of a polygon (an outer ring and holes, each (u, v) pairs; the ring anticlockwise): each part a
 * list of point indices, anticlockwise, and for each of its sides whether that side is inside the polygon (a
 * diagonal shared with another part) or on its outline.
 */
export function convexParts(ring: Float32Array, holes: Float32Array[] = []): { pts: Float32Array; parts: number[][]; inner: boolean[][] } {
  const flat: number[] = Array.from(ring), holeAt: number[] = [];
  for (const h of holes) { holeAt.push(flat.length / 2); for (const x of h) flat.push(x); }
  const pts = Float32Array.from(flat);
  const tri = earcut(flat, holeAt.length ? holeAt : undefined, 2);
  const area2 = (p: number[]) => {
    let a = 0;
    for (let k = 0; k < p.length; k++) { const i = p[k], j = p[(k + 1) % p.length]; a += pts[2 * i] * pts[2 * j + 1] - pts[2 * j] * pts[2 * i + 1]; }
    return a;
  };
  // the triangles, anticlockwise; each diagonal (a side two triangles share) with its two owners
  const polys: (number[] | null)[] = [];
  for (let k = 0; k < tri.length; k += 3) {
    const p = [tri[k], tri[k + 1], tri[k + 2]];
    if (area2(p) < 0) p.reverse();
    if (Math.abs(area2(p)) > 1e-12) polys.push(p);
  }
  const owner = new Int32Array(polys.length).map((_, i) => i);
  const find = (i: number): number => { while (owner[i] !== i) { owner[i] = owner[owner[i]]; i = owner[i]; } return i; };
  const key = (a: number, b: number) => (a < b ? a * 1048576 + b : b * 1048576 + a);
  const edges = new Map<number, number[]>();
  polys.forEach((p, i) => { for (let k = 0; k < 3; k++) { const e = key(p![k], p![(k + 1) % 3]); const o = edges.get(e); if (o) o.push(i); else edges.set(e, [i]); } });
  const diag = [...edges.entries()].filter(([, o]) => o.length === 2);
  // longest diagonals first: merging across them makes the fewest, roundest parts
  const len = (e: number) => { const a = Math.floor(e / 1048576), b = e % 1048576; return Math.hypot(pts[2 * a] - pts[2 * b], pts[2 * a + 1] - pts[2 * b + 1]); };
  diag.sort((x, y) => len(y[0]) - len(x[0]));
  const convexAt = (p: number[], k: number) => {
    const a = p[(k + p.length - 1) % p.length], b = p[k], c = p[(k + 1) % p.length];
    return (pts[2 * b] - pts[2 * a]) * (pts[2 * c + 1] - pts[2 * b + 1]) - (pts[2 * b + 1] - pts[2 * a + 1]) * (pts[2 * c] - pts[2 * b]) >= -1e-12;
  };
  const merged = new Set<number>();
  for (const [e, [i0, j0]] of diag) {
    const i = find(i0), j = find(j0);
    if (i === j) continue;
    const A = polys[i]!, B = polys[j]!;
    const a = Math.floor(e / 1048576), b = e % 1048576;
    // A runs ... x, y ... and B ... y, x ... along the diagonal (x, y)
    let ka = A.findIndex((v, k) => (v === a && A[(k + 1) % A.length] === b) || (v === b && A[(k + 1) % A.length] === a));
    if (ka < 0) continue;
    const x = A[ka], y = A[(ka + 1) % A.length];
    const kb = B.findIndex((v, k) => v === y && B[(k + 1) % B.length] === x);
    if (kb < 0) continue;
    // A from y round to x, then B from x round to y (its inside points)
    const Ar = [...A.slice((ka + 1) % A.length), ...A.slice(0, (ka + 1) % A.length)];     // y ... x
    const Br = [...B.slice((kb + 1) % B.length), ...B.slice(0, (kb + 1) % B.length)];     // x ... y
    const m = [...Ar, ...Br.slice(1, -1)];
    const kx = Ar.length - 1, ky = 0;
    if (!convexAt(m, kx) || !convexAt(m, ky)) continue;
    polys[i] = m; polys[j] = null; owner[j] = i; merged.add(e);
  }
  const parts: number[][] = [], inner: boolean[][] = [];
  for (const p of polys) {
    if (!p) continue;
    parts.push(p);
    inner.push(p.map((v, k) => { const e = key(v, p[(k + 1) % p.length]); const o = edges.get(e); return !!o && o.length === 2 && !merged.has(e); }));
  }
  return { pts, parts, inner };
}

/** a solid as three-pinata's fragment, to slice (the same one may be sliced again and again: slicing makes new ones) */
export interface Src { frag: Fragment; convex: boolean }
export const srcOf = (solid: Solid): Src => ({ frag: new Fragment({ positions: solid.positions, normals: solid.normals, uvs: solid.uvs, indices: solid.indices }), convex: solid.convex });

/** the part of `solid` inside the prism through the face over the polygon (ring and holes), with its convex hulls;
 *  `keep` says which of its broken faces to keep (all by default: the corners of each) */
export function breakOut(solid: Solid | Src, f: FaceFrame, ring: Float32Array, holes: Float32Array[] = [], extra: [Vector3, Vector3][] = [],
  keep?: (a: Vector3, b: Vector3, c: Vector3) => boolean): Broken | null {
  const src = 'frag' in solid ? solid : srcOf(solid);
  const { pts, parts, inner } = convexParts(ring, holes);
  const P: number[] = [], N: number[] = [], T: number[] = [], outerIdx: number[] = [], cutIdx: number[] = [];
  const hulls: Float32Array[] = [];
  const nrm = new Vector3(), org = new Vector3();
  for (let q = 0; q < parts.length; q++) {
    const part = parts[q];
    let frag = src.frag;
    const planes: [Vector3, Vector3][] = [];
    for (let k = 0; k < part.length && frag.vertexCount; k++) {
      const a = part[k], b = part[(k + 1) % part.length];
      const eu = pts[2 * b] - pts[2 * a], ev = pts[2 * b + 1] - pts[2 * a + 1], L = Math.hypot(eu, ev);
      if (L < 1e-6) continue;
      // the side's outward normal in the face (an anticlockwise polygon: (ev, -eu)), as a plane through the solid
      nrm.copy(f.du).multiplyScalar(ev / L).addScaledVector(f.dv, -eu / L);
      org.copy(f.o).addScaledVector(f.du, pts[2 * a]).addScaledVector(f.dv, pts[2 * a + 1]);
      frag = sliceFragment(frag, nrm, org, TEX_SCALE, TEX_OFFSET, src.convex).bottomSlice;
      if (inner[q][k]) planes.push([nrm.clone(), org.clone()]);
    }
    // (and any planes the caller adds: how deep a chip goes into a barrier, say)
    for (const [pn, po] of extra) if (frag.vertexCount) frag = sliceFragment(frag, pn, po, TEX_SCALE, TEX_OFFSET, src.convex).bottomSlice;
    if (!frag.vertexCount || !frag.triangles[0].length && !frag.triangles[1].length) continue;
    // its vertices: the solid's (and the cuts' corners) then the cut faces', as three-pinata lays them out
    const base = P.length / 3;
    const verts = [...frag.vertices, ...frag.cutVertices];
    for (const vx of verts) { P.push(vx.position.x, vx.position.y, vx.position.z); N.push(vx.normal.x, vx.normal.y, vx.normal.z); T.push(vx.uv.x, vx.uv.y); }
    for (const i of frag.triangles[SlicedMeshSubmesh.Default]) outerIdx.push(base + i);
    const tc = frag.triangles[SlicedMeshSubmesh.CutFace];
    for (let k = 0; k < tc.length; k += 3) {
      // (a face on one of this part's diagonals is inside the piece: dropped)
      let inside = false;
      for (const [pn, po] of planes) {
        let on = true;
        for (let c = 0; c < 3 && on; c++) { const p = verts[tc[k + c]].position; on = Math.abs(pn.x * (p.x - po.x) + pn.y * (p.y - po.y) + pn.z * (p.z - po.z)) < 1e-4; }
        if (on) { inside = true; break; }
      }
      if (!inside && (!keep || keep(verts[tc[k]].position, verts[tc[k + 1]].position, verts[tc[k + 2]].position))) cutIdx.push(base + tc[k], base + tc[k + 1], base + tc[k + 2]);
    }
    const hull = new Float32Array(frag.vertices.length * 3);
    frag.vertices.forEach((vx, i) => { hull[3 * i] = vx.position.x; hull[3 * i + 1] = vx.position.y; hull[3 * i + 2] = vx.position.z; });
    hulls.push(hull);
  }
  if (!P.length) return null;
  return {
    positions: Float32Array.from(P), normals: Float32Array.from(N), uvs: Float32Array.from(T),
    indices: Uint32Array.from([...outerIdx, ...cutIdx]), outer: outerIdx.length, hulls,
  };
}

/** a prism `len` long along x from 0 over a convex section ((z, y) pairs, either way round); each face wound and
 *  given its normal outward; uv: (x, y) on its sides, (z, y) on its ends */
function prism(len: number, sec: [number, number][]): Solid {
  const P: number[] = [], N: number[] = [], T: number[] = [], I: number[] = [];
  // (a triangle wound so its normal is along n)
  const tri = (a: number, b: number, c: number, n: [number, number, number]) => {
    const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2];
    const vx = P[3 * c] - P[3 * a], vy = P[3 * c + 1] - P[3 * a + 1], vz = P[3 * c + 2] - P[3 * a + 2];
    const d = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    if (d >= 0) I.push(a, b, c); else I.push(a, c, b);
  };
  let mz = 0, my = 0;
  for (const [z, y] of sec) { mz += z / sec.length; my += y / sec.length; }
  for (let k = 0; k < sec.length; k++) {
    const [z0, y0] = sec[k], [z1, y1] = sec[(k + 1) % sec.length], L = Math.hypot(z1 - z0, y1 - y0);
    let nz = -(y1 - y0) / L, ny = (z1 - z0) / L;
    if (nz * ((z0 + z1) / 2 - mz) + ny * ((y0 + y1) / 2 - my) < 0) { nz = -nz; ny = -ny; }
    const b = P.length / 3;
    for (const [x, z, y] of [[0, z0, y0], [len, z0, y0], [len, z1, y1], [0, z1, y1]]) { P.push(x, y, z); N.push(0, ny, nz); T.push(x, y); }
    tri(b, b + 1, b + 2, [0, ny, nz]); tri(b, b + 2, b + 3, [0, ny, nz]);
  }
  for (const [x, nx] of [[0, -1], [len, 1]]) {
    const b = P.length / 3;
    for (const [z, y] of sec) { P.push(x, y, z); N.push(nx, 0, 0); T.push(z, y); }
    for (let k = 1; k < sec.length - 1; k++) tri(b, b + k, b + k + 1, [nx, 0, 0]);
  }
  return { positions: Float32Array.from(P), normals: Float32Array.from(N), uvs: Float32Array.from(T), indices: Uint32Array.from(I), convex: true };
}

/** the height of a jersey unit's slope break, where its two convex halves meet */
export const JERSEY_BREAK = 0.33;

/** A jersey unit `len` long along x from 0 (its section, across z and up y, as the physics' jersey_points), as its two
 *  convex halves: the foot and lower slopes up to the slope break, and the upper slopes and top over it. (The whole
 *  section is not convex: it turns in at the slope break, and three-pinata's triangulator for that fails on our cuts.)
 *  Their faces at the slope break are inside the unit: fracture() drops them. */
export function jerseySolids(len: number, top = 0.81, foot = -0.15): Solid[] {
  const xt = 0.125 - 0.05 * Math.min(1, Math.max(0, (top - 0.33) / (0.81 - 0.33)));
  // (from 15 cm into the ground, as the walls job sweeps the barrier: src/gen/walls.ts medianLine)
  return [
    prism(len, [[-0.3, foot], [0.3, foot], [0.3, 0.075], [0.125, JERSEY_BREAK], [-0.125, JERSEY_BREAK], [-0.3, 0.075]]),
    prism(len, [[-0.125, JERSEY_BREAK], [0.125, JERSEY_BREAK], [xt, top], [-xt, top]]),
  ];
}

/** a jersey unit's struck face (its +z side) at height y: how far out it stands (z), as jerseySolid's section */
export const jerseyFaceZ = (y: number, top = 0.81): number => {
  const xt = 0.125 - 0.05 * Math.min(1, Math.max(0, (top - 0.33) / (0.81 - 0.33)));
  return y < 0.075 ? 0.3 : y < 0.33 ? 0.3 - (y - 0.075) / 0.255 * 0.175 : 0.125 - (y - 0.33) / (top - 0.33) * (0.125 - xt);
};

/** a box solid (a wall's run): `len` along x from 0, `hgt` up y from 0, `thick` across z centred; uv in metres */
export function boxSolid(len: number, hgt: number, thick: number): Solid {
  const t = thick / 2, P: number[] = [], N: number[] = [], T: number[] = [], I: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[], uv: (p: number[]) => [number, number]) => {
    const k = P.length / 3;
    for (const p of [a, b, c, d]) { P.push(...p); N.push(...n); T.push(...uv(p)); }
    I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  quad([0, 0, t], [len, 0, t], [len, hgt, t], [0, hgt, t], [0, 0, 1], (p) => [p[0], p[1]]);
  quad([len, 0, -t], [0, 0, -t], [0, hgt, -t], [len, hgt, -t], [0, 0, -1], (p) => [len - p[0], p[1]]);
  quad([0, hgt, t], [len, hgt, t], [len, hgt, -t], [0, hgt, -t], [0, 1, 0], (p) => [p[0], p[2]]);
  quad([0, 0, -t], [len, 0, -t], [len, 0, t], [0, 0, t], [0, -1, 0], (p) => [p[0], p[2]]);
  quad([0, 0, -t], [0, 0, t], [0, hgt, t], [0, hgt, -t], [-1, 0, 0], (p) => [p[2], p[1]]);
  quad([len, 0, t], [len, 0, -t], [len, hgt, -t], [len, hgt, t], [1, 0, 0], (p) => [p[2], p[1]]);
  return { positions: Float32Array.from(P), normals: Float32Array.from(N), uvs: Float32Array.from(T), indices: Uint32Array.from(I), convex: true };
}

// ---------- rough broken faces ----------
// Kobina, 15 Nov 2026: "three-pinata uses voronoi for it's destruction, but that doesn't look natural enough for cement
// based structures, as the breaking happens all on simple straight lines but real life has more detail that makes
// broken things have rough edges". The cuts above are planes; a broken face of concrete or sandcrete is a self-affine
// surface (roughness exponent about 0.8: Bouchaud; Ponson et al.), wavy at the scale of a few centimetres and grainy at
// the aggregate's. So, as film tools do for concrete (Houdini's RBD Material Fracture, "edge detail"), the broken faces
// are split down to `len` and every point on them moved by one 3D noise field of the solid's own space: the faces of two
// pieces that met along a crack are moved alike and still fit, and the crack's line on the solid's own faces wanders
// with them (those points move only along those faces, which stay flat).

function h3(ix: number, iy: number, iz: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2246822519 | 0) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffff) / 32767.5 - 1;
}
function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10), sz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(h3(ix, iy, iz, seed), h3(ix + 1, iy, iz, seed), sx), l(h3(ix, iy + 1, iz, seed), h3(ix + 1, iy + 1, iz, seed), sx), sy),
    l(l(h3(ix, iy, iz + 1, seed), h3(ix + 1, iy, iz + 1, seed), sx), l(h3(ix, iy + 1, iz + 1, seed), h3(ix + 1, iy + 1, iz + 1, seed), sx), sy), sz);
}
/** self-affine fBm: wavelengths from `big` down to `small` (m), each octave's amplitude 2^-H of the last; unit-ish spread */
function fbm3(x: number, y: number, z: number, big: number, small: number, H: number, seed: number): number {
  let a = 1, sum = 0, tot = 0, k = 0;
  for (let wl = big; wl >= small * 0.999; wl /= 2, k++) { sum += a * noise3(x / wl, y / wl, z / wl, seed + 97 * k); tot += a * a; a *= Math.pow(2, -H); }
  return sum / Math.sqrt(tot) * 1.6;
}

export interface Rough {
  /** the longest edge left on a broken face (m) */
  len: number;
  /** how far the broken faces move, about (m) */
  amp: number;
  /** the noise's longest and shortest wavelengths (m) */
  big: number; small: number;
  seed: number;
}

/** a hash table from an unordered pair of ints (each under 2^30) to an int, open addressing on typed arrays: the
 *  bisection below looks edges up millions of times, and a Map or Set of large number keys is several times slower */
class PairTable {
  private a: Int32Array; private b: Int32Array; private v: Int32Array; private stamp: Uint32Array; private gen = 1; private mask: number; n = 0;
  constructor(cap: number) {
    let c = 1024;
    while (c < cap * 2) c <<= 1;
    this.a = new Int32Array(c); this.b = new Int32Array(c); this.v = new Int32Array(c); this.stamp = new Uint32Array(c); this.mask = c - 1;
  }
  clear(): void { this.gen++; this.n = 0; }
  private slot(x: number, y: number): number {
    const p = x < y ? x : y, q = x < y ? y : x;
    let h = (Math.imul(p, 0x9e3779b1) ^ Math.imul(q, 0x85ebca77)) & this.mask;
    while (this.stamp[h] === this.gen && (this.a[h] !== p || this.b[h] !== q)) h = (h + 1) & this.mask;
    return h;
  }
  get(x: number, y: number): number { const h = this.slot(x, y); return this.stamp[h] === this.gen ? this.v[h] : -1; }
  set(x: number, y: number, val: number): void {
    if (this.n * 2 > this.mask) this.grow();
    const h = this.slot(x, y);
    if (this.stamp[h] !== this.gen) { this.stamp[h] = this.gen; this.a[h] = x < y ? x : y; this.b[h] = x < y ? y : x; this.n++; }
    this.v[h] = val;
  }
  private grow(): void {
    const { a, b, v, stamp, gen } = this;
    const c = (this.mask + 1) * 2;
    this.a = new Int32Array(c); this.b = new Int32Array(c); this.v = new Int32Array(c); this.stamp = new Uint32Array(c); this.mask = c - 1; this.gen = 1; this.n = 0;
    for (let k = 0; k < stamp.length; k++) if (stamp[k] === gen) this.set(a[k], b[k], v[k]);
  }
}

/** `b` with its broken faces split and roughened (its own faces untouched but where they meet a broken face): the Rust
 *  kernel's (wasm/accra-gen fracture.rs) once it is loaded, this TypeScript before (the same method) */
export function roughen(b: Broken, o: Rough): Broken {
  const k = fractureKernel();
  if (!k) return roughenTs(b, o);
  const r = k.roughen(b.positions, b.normals, b.uvs, b.indices, b.outer, o.len, o.amp, o.big, o.small, o.seed | 0);
  try {
    return { positions: r.positions(), normals: r.normals(), uvs: r.uvs(), indices: r.indices(), outer: r.outer(), hulls: b.hulls };
  } finally { r.free(); }
}

function roughenTs(b: Broken, o: Rough): Broken {
  const P: number[] = Array.from(b.positions), N: number[] = Array.from(b.normals), T: number[] = Array.from(b.uvs);
  const tris: number[] = Array.from(b.indices), brk: number[] = [];
  for (let t = 0; t < tris.length / 3; t++) brk.push(t * 3 >= b.outer ? 1 : 0);
  // each vertex's place (copies of a point share it: the solid's face and a broken face meeting there, say)
  const pid: number[] = [], qx: number[] = [], qy: number[] = [], qz: number[] = [], buckets = new Map<number, number[]>();
  // (to 0.05 mm, and a point within one step of a place already there is that place: two copies of a corner computed
  // by different cuts may round either side of a step)
  const find = (X: number, Y: number, Z: number): number => {
    const l = buckets.get((Math.imul(X, 73856093) ^ Math.imul(Y, 19349663) ^ Math.imul(Z, 83492791)) >>> 0);
    if (l) for (const k of l) if (qx[k] === X && qy[k] === Y && qz[k] === Z) return k;
    return -1;
  };
  const placeOf = (x: number, y: number, z: number): number => {
    const fx = x * 2e4, fy = y * 2e4, fz = z * 2e4, X = Math.round(fx), Y = Math.round(fy), Z = Math.round(fz);
    let k = find(X, Y, Z);
    if (k >= 0) return k;
    // (only the steps it is near the edge of: a copy computed a hair away rounds there)
    const sx = fx - X > 0.3 ? 1 : fx - X < -0.3 ? -1 : 0, sy = fy - Y > 0.3 ? 1 : fy - Y < -0.3 ? -1 : 0, sz = fz - Z > 0.3 ? 1 : fz - Z < -0.3 ? -1 : 0;
    if (sx || sy || sz) for (let a = 0; a <= Math.abs(sx); a++) for (let b = 0; b <= Math.abs(sy); b++) for (let c = 0; c <= Math.abs(sz); c++) {
      if ((a || b || c) && (k = find(X + a * sx, Y + b * sy, Z + c * sz)) >= 0) return k;
    }
    const h = (Math.imul(X, 73856093) ^ Math.imul(Y, 19349663) ^ Math.imul(Z, 83492791)) >>> 0;
    let l = buckets.get(h);
    if (!l) buckets.set(h, (l = []));
    k = qx.length; qx.push(X); qy.push(Y); qz.push(Z); l.push(k);
    return k;
  };
  for (let i = 0; i < P.length / 3; i++) pid.push(placeOf(P[3 * i], P[3 * i + 1], P[3 * i + 2]));
  // T-junctions: where the parts of what stays meet (a jersey unit's break floor against its walls), one side's edge
  // may run past a corner of the other's. Moved apart, the two would open a slit: each such edge (one triangle on it)
  // is split at every other place lying on it first
  {
    const cnt = new PairTable(tris.length * 2);
    for (let k = 0; k < tris.length; k += 3) for (let e = 0; e < 3; e++) {
      const a = pid[tris[k + e]], c = pid[tris[k + (e + 1) % 3]];
      cnt.set(a, c, Math.max(0, cnt.get(a, c)) + 1);
    }
    // the places on a grid of 15 cm cells, to find those near an edge
    const G = 0.15, cells = new Map<number, number[]>(), at = new Int32Array(qx.length);
    for (let i = 0; i < pid.length; i++) at[pid[i]] = i;
    const ck = (x: number, y: number, z: number) => (Math.floor(x / G) * 73856093) ^ (Math.floor(y / G) * 19349663) ^ (Math.floor(z / G) * 83492791);
    // (only the broken faces' places: those move, so one lying on another face's edge would leave it; a T-junction
    // among the solid's own faces stays closed, as they do not move)
    const bp = new Uint8Array(qx.length);
    for (let t = 0; t < brk.length; t++) if (brk[t]) { bp[pid[tris[3 * t]]] = 1; bp[pid[tris[3 * t + 1]]] = 1; bp[pid[tris[3 * t + 2]]] = 1; }
    for (let q = 0; q < qx.length; q++) { if (!bp[q]) continue; const k = ck(qx[q] / 2e4, qy[q] / 2e4, qz[q] / 2e4); const l = cells.get(k); if (l) l.push(q); else cells.set(k, [q]); }
    const on: [number, number][] = [], seen = new Set<number>();
    // (the triangles a split makes are looked at in turn: a triangle may have more than one such edge)
    for (let t = 0; t < tris.length / 3; t++) {
      for (let e = 0; e < 3; e++) {
        const ia = tris[3 * t + e], ib = tris[3 * t + (e + 1) % 3], ix = tris[3 * t + (e + 2) % 3];
        if (cnt.get(pid[ia], pid[ib]) !== 1) continue;
        const ax = P[3 * ia], ay = P[3 * ia + 1], az = P[3 * ia + 2], dx = P[3 * ib] - ax, dy = P[3 * ib + 1] - ay, dz = P[3 * ib + 2] - az;
        const L2 = dx * dx + dy * dy + dz * dz;
        if (L2 < 1e-10) continue;
        // (the cells along it)
        on.length = 0;
        // (samples every half cell: a place on the edge is within half a cell of one, so in the 2 x 2 x 2 cells about it)
        const steps = Math.ceil(Math.sqrt(L2) / (G / 2)) + 1;
        seen.clear();
        for (let s = 0; s <= steps; s++) for (let ox = 0; ox < 2; ox++) for (let oy = 0; oy < 2; oy++) for (let oz = 0; oz < 2; oz++) {
          const f = s / steps, k = ck(ax + dx * f + (ox - 0.5) * G, ay + dy * f + (oy - 0.5) * G, az + dz * f + (oz - 0.5) * G);
          if (seen.has(k)) continue;
          seen.add(k);
          for (const q of cells.get(k) ?? []) {
            if (q === pid[ia] || q === pid[ib]) continue;
            const px = qx[q] / 2e4 - ax, py = qy[q] / 2e4 - ay, pz = qz[q] / 2e4 - az, f2 = (px * dx + py * dy + pz * dz) / L2;
            if (f2 <= 1e-4 || f2 >= 1 - 1e-4) continue;
            const ex = px - dx * f2, ey = py - dy * f2, ez = pz - dz * f2;
            if (ex * ex + ey * ey + ez * ez < 1e-9 && !on.some(([qq]) => qq === q)) on.push([q, f2]);
          }
        }
        if (!on.length) continue;
        on.sort((u, w) => u[1] - w[1]);
        // the triangle as a fan from its far corner over the edge's new points (each a vertex of this face's own)
        let prev = ia;
        const out: number[] = [];
        for (const [q, f] of on) {
          const v = P.length / 3, src = at[q];
          P.push(P[3 * src], P[3 * src + 1], P[3 * src + 2]);
          N.push(N[3 * ia] + (N[3 * ib] - N[3 * ia]) * f, N[3 * ia + 1] + (N[3 * ib + 1] - N[3 * ia + 1]) * f, N[3 * ia + 2] + (N[3 * ib + 2] - N[3 * ia + 2]) * f);
          T.push(T[2 * ia] + (T[2 * ib] - T[2 * ia]) * f, T[2 * ia + 1] + (T[2 * ib + 1] - T[2 * ia + 1]) * f);
          pid.push(q);
          out.push(prev, v, ix);
          prev = v;
        }
        out.push(prev, ib, ix);
        tris[3 * t] = out[0]; tris[3 * t + 1] = out[1]; tris[3 * t + 2] = out[2];
        for (let k = 3; k < out.length; k += 3) { tris.push(out[k], out[k + 1], out[k + 2]); brk.push(brk[t]); }
        break;
      }
    }
  }
  const len2 = o.len * o.len;
  const d2 = (i: number, j: number) => (P[3 * i] - P[3 * j]) ** 2 + (P[3 * i + 1] - P[3 * j + 1]) ** 2 + (P[3 * i + 2] - P[3 * j + 2]) ** 2;
  // (an edge's middle, by its two vertices: the same middle for every triangle along it)
  const mids = new PairTable(tris.length);
  const mid = (i: number, j: number) => {
    let m = mids.get(i, j);
    if (m < 0) {
      m = P.length / 3;
      // (from the two places, not the vertices: every copy of the edge has the same middle)
      const a = pid[i], c = pid[j];
      const x = (qx[a] + qx[c]) / 4e4, y = (qy[a] + qy[c]) / 4e4, z = (qz[a] + qz[c]) / 4e4;
      P.push(x, y, z);
      N.push((N[3 * i] + N[3 * j]) / 2, (N[3 * i + 1] + N[3 * j + 1]) / 2, (N[3 * i + 2] + N[3 * j + 2]) / 2);
      T.push((T[2 * i] + T[2 * j]) / 2, (T[2 * i + 1] + T[2 * j + 1]) / 2);
      pid.push(placeOf(x, y, z));
      mids.set(i, j, m);
    }
    return m;
  };
  // longest-edge bisection of the broken faces; every triangle along a split edge (either side of it, its own face
  // or a broken one) is split there too, so no edge is left with a point in its middle (edges by their places: the
  // two sides of a seam have vertices of their own)
  const split = new PairTable(tris.length);
  for (let pass = 0; pass < 12; pass++) {
    split.clear();
    for (let t = 0; t < brk.length; t++) {
      if (!brk[t]) continue;
      const a = tris[3 * t], c = tris[3 * t + 1], e = tris[3 * t + 2];
      const l0 = d2(a, c), l1 = d2(c, e), l2 = d2(e, a), m = Math.max(l0, l1, l2);
      if (m > len2) { if (m === l0) split.set(pid[a], pid[c], 1); else if (m === l1) split.set(pid[c], pid[e], 1); else split.set(pid[e], pid[a], 1); }
    }
    if (!split.n) break;
    const n0 = brk.length;
    for (let t = 0; t < n0; t++) {
      const v0 = tris[3 * t], v1 = tris[3 * t + 1], v2 = tris[3 * t + 2];
      let best = -1, bl = -1;
      if (split.get(pid[v0], pid[v1]) > 0) { bl = d2(v0, v1); best = 0; }
      if (split.get(pid[v1], pid[v2]) > 0) { const l = d2(v1, v2); if (l > bl) { bl = l; best = 1; } }
      if (split.get(pid[v2], pid[v0]) > 0) { const l = d2(v2, v0); if (l > bl) { bl = l; best = 2; } }
      if (best < 0) continue;
      const a = best === 0 ? v0 : best === 1 ? v1 : v2, c = best === 0 ? v1 : best === 1 ? v2 : v0, e = best === 0 ? v2 : best === 1 ? v0 : v1;
      const m = mid(a, c);
      tris[3 * t] = a; tris[3 * t + 1] = m; tris[3 * t + 2] = e;
      tris.push(m, c, e); brk.push(brk[t]);
    }
  }
  // which places lie on the solid's own faces (up to three of their normals there): those move only along them
  const nP = qx.length, nV = P.length / 3;
  const ownN = new Float32Array(nP * 9), ownC = new Uint8Array(nP), onBroken = new Uint8Array(nP);
  for (let t = 0; t < brk.length; t++) for (let k = 0; k < 3; k++) {
    const i = tris[3 * t + k], q = pid[i];
    if (brk[t]) { onBroken[q] = 1; continue; }
    const c = ownC[q], nx = N[3 * i], ny = N[3 * i + 1], nz = N[3 * i + 2];
    let dup = false;
    for (let m = 0; m < c; m++) if (Math.abs(ownN[q * 9 + 3 * m] * nx + ownN[q * 9 + 3 * m + 1] * ny + ownN[q * 9 + 3 * m + 2] * nz) > 0.999) dup = true;
    if (!dup && c < 3) { ownN[q * 9 + 3 * c] = nx; ownN[q * 9 + 3 * c + 1] = ny; ownN[q * 9 + 3 * c + 2] = nz; ownC[q] = c + 1; }
  }
  // how far each broken place is from the solid's own faces, in rings of the broken faces' triangles: those faces stay
  // flat and whole (a point of theirs moved would fold the long thin triangles there over), so the roughness grows
  // from nothing at them to its full depth two rings in
  const ring = new Uint8Array(nP).fill(255);
  // (and any place on an edge that has a triangle on one side only: a mismatch the splitting above did not mend, among
  // slivers where several cuts meet. Held still, it stays closed as the plain cut was)
  const held = new Uint8Array(nP);
  {
    const cnt = new PairTable(tris.length * 2);
    for (let k = 0; k < tris.length; k += 3) for (let e = 0; e < 3; e++) { const a = pid[tris[k + e]], c = pid[tris[k + (e + 1) % 3]]; if (a !== c) cnt.set(a, c, Math.max(0, cnt.get(a, c)) + 1); }
    for (let t = 0; t < brk.length; t++) {
      if (!brk[t]) continue;
      for (let e = 0; e < 3; e++) { const a = pid[tris[3 * t + e]], c = pid[tris[3 * t + (e + 1) % 3]]; if (a !== c && cnt.get(a, c) === 1) { held[a] = 1; held[c] = 1; } }
    }
  }
  for (let q = 0; q < nP; q++) if (onBroken[q] && (ownC[q] || held[q])) ring[q] = 0;
  for (let r = 0; r < 3; r++) for (let t = 0; t < brk.length; t++) {
    if (!brk[t]) continue;
    const a = pid[tris[3 * t]], c = pid[tris[3 * t + 1]], e = pid[tris[3 * t + 2]], m = Math.min(ring[a], ring[c], ring[e]);
    if (m === r) { if (ring[a] > r + 1) ring[a] = r + 1; if (ring[c] > r + 1) ring[c] = r + 1; if (ring[e] > r + 1) ring[e] = r + 1; }
  }
  // each touched place's move: one 3D noise field (so two pieces that met still meet)
  const D = new Float32Array(nP * 3);
  const basis: number[] = [];
  for (let q = 0; q < nP; q++) {
    if (!onBroken[q] || ownC[q] || held[q]) continue;
    const ramp = Math.min(1, ring[q] / 2);
    const x = qx[q] / 2e4, y = qy[q] / 2e4, z = qz[q] / 2e4;
    const A = o.amp * ramp;
    let dx = A * fbm3(x, y, z, o.big, o.small, 0.8, o.seed), dy = A * fbm3(x, y, z, o.big, o.small, 0.8, o.seed + 1), dz = A * fbm3(x, y, z, o.big, o.small, 0.8, o.seed + 2);
    basis.length = 0;
    for (let m = 0; m < ownC[q]; m++) {
      let nx = ownN[q * 9 + 3 * m], ny = ownN[q * 9 + 3 * m + 1], nz = ownN[q * 9 + 3 * m + 2];
      for (let k = 0; k < basis.length; k += 3) { const dq = nx * basis[k] + ny * basis[k + 1] + nz * basis[k + 2]; nx -= dq * basis[k]; ny -= dq * basis[k + 1]; nz -= dq * basis[k + 2]; }
      const L = Math.hypot(nx, ny, nz);
      if (L < 1e-3) continue;
      nx /= L; ny /= L; nz /= L; basis.push(nx, ny, nz);
      const dd = dx * nx + dy * ny + dz * nz;
      dx -= dd * nx; dy -= dd * ny; dz -= dd * nz;
    }
    D[3 * q] = dx; D[3 * q + 1] = dy; D[3 * q + 2] = dz;
  }
  const Q = new Float32Array(P.length);
  for (let i = 0; i < nV; i++) { const q = pid[i]; Q[3 * i] = P[3 * i] + D[3 * q]; Q[3 * i + 1] = P[3 * i + 1] + D[3 * q + 1]; Q[3 * i + 2] = P[3 * i + 2] + D[3 * q + 2]; }
  // the broken faces' normals, smooth over them
  const acc = new Float32Array(nP * 3);
  for (let t = 0; t < brk.length; t++) {
    if (!brk[t]) continue;
    const a = tris[3 * t], c = tris[3 * t + 1], e = tris[3 * t + 2];
    const ux = Q[3 * c] - Q[3 * a], uy = Q[3 * c + 1] - Q[3 * a + 1], uz = Q[3 * c + 2] - Q[3 * a + 2];
    const vx = Q[3 * e] - Q[3 * a], vy = Q[3 * e + 1] - Q[3 * a + 1], vz = Q[3 * e + 2] - Q[3 * a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, c, e]) { const q = pid[i]; acc[3 * q] += nx; acc[3 * q + 1] += ny; acc[3 * q + 2] += nz; }
  }
  const NN = Float32Array.from(N);
  const used = new Uint8Array(nV);
  for (let t = 0; t < brk.length; t++) if (brk[t]) { used[tris[3 * t]] = 1; used[tris[3 * t + 1]] = 1; used[tris[3 * t + 2]] = 1; }
  for (let i = 0; i < nV; i++) {
    if (!used[i]) continue;
    const q = pid[i], L = Math.hypot(acc[3 * q], acc[3 * q + 1], acc[3 * q + 2]) || 1;
    NN[3 * i] = acc[3 * q] / L; NN[3 * i + 1] = acc[3 * q + 1] / L; NN[3 * i + 2] = acc[3 * q + 2] / L;
  }
  const idx = new Uint32Array(tris.length);
  let w = 0;
  for (let t = 0; t < brk.length; t++) if (!brk[t]) { idx[w++] = tris[3 * t]; idx[w++] = tris[3 * t + 1]; idx[w++] = tris[3 * t + 2]; }
  const outer = w;
  for (let t = 0; t < brk.length; t++) if (brk[t]) { idx[w++] = tris[3 * t]; idx[w++] = tris[3 * t + 1]; idx[w++] = tris[3 * t + 2]; }
  return { positions: Q, normals: NN, uvs: Float32Array.from(T), indices: idx, outer, hulls: b.hulls };
}

// ---------- a blow broken: what flies off, what stays, the cracks left to draw ----------

export interface FractureSpec {
  /** the solid, or its convex parts with the planes where they meet (`seams`: their faces there are inside it) */
  solid: Solid | Solid[]; seams?: [Vector3, Vector3][]; frame: FaceFrame; blow: Blow;
  /** (a jersey unit) what comes away is only on the side of this plane (normal, a point) its normal points to; without,
   *  the pieces go right through the solid */
  depth?: [Vector3, Vector3] | null;
  /** at most this many pieces as bodies of their own (the largest: sliced out of the solid, roughened), this many more
   *  small ones (their outlines pushed through: prismOf); the rest is dust */
  cap: number; rubbleCap: number;
  /** a small piece's half depth into the solid from its face (m), and how far that face is from the frame's plane at
   *  height v (a jersey unit's sloping side; none for a wall, whose small pieces go right through it) */
  rubbleDepth: number; faceOff?: (v: number) => number;
  /** rough broken faces on what stays, and on the pieces (null: the plain cuts) */
  rough: Rough | null; roughPieces?: Rough | null;
  /** cracks thinner than this (half width, m) are not drawn */
  minCrack: number;
  /** kg/m³ */
  density: number;
  /** make the pieces (false: only what stays and the cracks, for a wall made again after its pieces flew) */
  pieces?: boolean;
}
/** a piece flying off as a body of its own */
export interface Body {
  /** its mesh, its points from its middle (the solid's axes) */
  mesh: Broken;
  /** its middle (centre of mass) in the solid's frame */
  c: [number, number, number];
  mass: number;
  /** its face's area (m²) */
  area?: number;
}
export interface Fractured {
  pattern: CrackPattern;
  /** what stays of the solid (null: all of it, cracked at most) */
  rest: Broken | null;
  bodies: Body[];
  /** (none now: the small pieces are bodies too, after the large ones; kept for the boxes' path, 6 floats each: middle,
   *  half sizes along du, dv and the face's normal) */
  rubble: Float32Array;
  /** the cracks on what stays, to draw: (u, v, half width) triples, each run its own line */
  lines: Float32Array[];
  ms: { pattern: number; pieces: number; rest: number; rough: number };
}

/** a mesh's volume and its middle (a closed, outward-wound mesh: the sum of the tetrahedra from the origin) */
function volumeOf(b: Broken): { v: number; c: [number, number, number] } {
  const P = b.positions, I = b.indices;
  let V = 0, cx = 0, cy = 0, cz = 0;
  for (let k = 0; k < I.length; k += 3) {
    const a = 3 * I[k], e = 3 * I[k + 1], q = 3 * I[k + 2];
    const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[e], by = P[e + 1], bz = P[e + 2], qx = P[q], qy = P[q + 1], qz = P[q + 2];
    const v = (ax * (by * qz - bz * qy) - ay * (bx * qz - bz * qx) + az * (bx * qy - by * qx)) / 6;
    V += v; cx += v * (ax + bx + qx) / 4; cy += v * (ay + by + qy) / 4; cz += v * (az + bz + qz) / 4;
  }
  if (Math.abs(V) > 1e-9) return { v: Math.abs(V), c: [cx / V, cy / V, cz / V] };
  let sx = 0, sy = 0, sz = 0;
  const n = P.length / 3;
  for (let i = 0; i < P.length; i += 3) { sx += P[i]; sy += P[i + 1]; sz += P[i + 2]; }
  return { v: 0, c: [sx / n, sy / n, sz / n] };
}

/** a closed ring of (u, v) pairs with its points within `tol` of the line through their neighbours left out */
export function simplifyRing(ring: Float32Array, tol: number): Float32Array {
  const n = ring.length / 2;
  if (n <= 4) return ring;
  const tri: number[] = [];
  for (let k = 0; k < n; k++) tri.push(ring[2 * k], ring[2 * k + 1], 0);
  // (split at the point farthest from the first: two open lines)
  let far = 0, fd = -1;
  for (let k = 1; k < n; k++) { const d = Math.hypot(ring[2 * k] - ring[0], ring[2 * k + 1] - ring[1]); if (d > fd) { fd = d; far = k; } }
  const a = simplifyLine(tri.slice(0, 3 * (far + 1)), tol), b = simplifyLine([...tri.slice(3 * far), tri[0], tri[1], 0], tol);
  const out: number[] = [];
  for (let k = 0; k < a.length; k += 3) out.push(a[k], a[k + 1]);
  for (let k = 3; k + 3 < b.length; k += 3) out.push(b[k], b[k + 1]);
  return out.length >= 6 ? Float32Array.from(out) : ring;
}

/**
 * A small piece as its outline (`ring`: (u, v) pairs on the face) pushed through the solid from `d0` to `d1` along the
 * face's normal `nrm` (no slicing: a breach's small pieces cost a few hundredths of a millisecond each this way, not the
 * millisecond or two a cut takes): faceted, its front its own face, its back too when `backOwn` (it went through a
 * wall), its sides broken; one convex hull round all its corners for the physics. Null when the ring has no area.
 */
function prismOf(ring: Float32Array, f: FaceFrame, nrm: Vector3, d0: number, d1: number, backOwn: boolean): Broken | null {
  const n = ring.length / 2;
  if (n < 3) return null;
  let area = 0;
  for (let k = 0; k < n; k++) { const j = (k + 1) % n; area += ring[2 * k] * ring[2 * j + 1] - ring[2 * j] * ring[2 * k + 1]; }
  if (Math.abs(area) < 2e-5) return null;
  const tris = earcut(Array.from(ring));
  if (!tris.length) return null;
  const P: number[] = [], N: number[] = [], own: number[] = [], brk: number[] = [];
  let nv = 0;
  const vert = (u: number, v: number, d: number, m: Vector3): number => {
    P.push(f.o.x + f.du.x * u + f.dv.x * v + nrm.x * d, f.o.y + f.du.y * u + f.dv.y * v + nrm.y * d, f.o.z + f.du.z * u + f.dv.z * v + nrm.z * d);
    N.push(m.x, m.y, m.z);
    return nv++;
  };
  // (each triangle turned to face `m`, whichever way the frame turns)
  const tri = (out: number[], a: number, b: number, c: number, m: Vector3) => {
    const ax = P[3 * b] - P[3 * a], ay = P[3 * b + 1] - P[3 * a + 1], az = P[3 * b + 2] - P[3 * a + 2];
    const bx = P[3 * c] - P[3 * a], by = P[3 * c + 1] - P[3 * a + 1], bz = P[3 * c + 2] - P[3 * a + 2];
    const d = (ay * bz - az * by) * m.x + (az * bx - ax * bz) * m.y + (ax * by - ay * bx) * m.z;
    if (d >= 0) out.push(a, b, c); else out.push(a, c, b);
  };
  const up = nrm.clone().normalize(), down = up.clone().negate();
  const front: number[] = [], back: number[] = [];
  for (let k = 0; k < n; k++) { front.push(vert(ring[2 * k], ring[2 * k + 1], d1, up)); back.push(vert(ring[2 * k], ring[2 * k + 1], d0, down)); }
  for (let k = 0; k < tris.length; k += 3) {
    tri(own, front[tris[k]], front[tris[k + 1]], front[tris[k + 2]], up);
    tri(backOwn ? own : brk, back[tris[k]], back[tris[k + 1]], back[tris[k + 2]], down);
  }
  // the sides, each its own flat face, outward from the ring (anticlockwise or not)
  const s = area > 0 ? 1 : -1, side = new Vector3();
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n, eu = ring[2 * j] - ring[2 * k], ev = ring[2 * j + 1] - ring[2 * k + 1];
    if (Math.abs(eu) + Math.abs(ev) < 1e-6) continue;
    side.copy(f.du).multiplyScalar(s * ev).addScaledVector(f.dv, -s * eu).normalize();
    const a = vert(ring[2 * k], ring[2 * k + 1], d0, side), b = vert(ring[2 * j], ring[2 * j + 1], d0, side);
    const c = vert(ring[2 * j], ring[2 * j + 1], d1, side), e = vert(ring[2 * k], ring[2 * k + 1], d1, side);
    tri(brk, a, b, c, side); tri(brk, a, c, e, side);
  }
  const hull = new Float32Array(6 * n);
  for (let k = 0; k < n; k++) { hull.set(P.slice(3 * front[k], 3 * front[k] + 3), 6 * k); hull.set(P.slice(3 * back[k], 3 * back[k] + 3), 6 * k + 3); }
  return { positions: Float32Array.from(P), normals: Float32Array.from(N), uvs: new Float32Array(2 * nv), indices: Uint32Array.from([...own, ...brk]), outer: own.length, hulls: [hull] };
}

/** several broken meshes as one (their own faces first, then their broken ones) */
export function mergeBroken(list: (Broken | null)[]): Broken | null {
  const L = list.filter((b): b is Broken => !!b && b.indices.length > 0);
  if (!L.length) return null;
  if (L.length === 1) return L[0];
  let nv = 0, ni = 0;
  for (const b of L) { nv += b.positions.length / 3; ni += b.indices.length; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), T = new Float32Array(nv * 2), I = new Uint32Array(ni), hulls: Float32Array[] = [];
  let v = 0, w = 0;
  for (const b of L) { P.set(b.positions, v * 3); N.set(b.normals, v * 3); T.set(b.uvs, v * 2); for (let k = 0; k < b.outer; k++) I[w++] = b.indices[k] + v; v += b.positions.length / 3; hulls.push(...b.hulls); }
  const outer = w;
  v = 0;
  for (const b of L) { for (let k = b.outer; k < b.indices.length; k++) I[w++] = b.indices[k] + v; v += b.positions.length / 3; }
  return { positions: P, normals: N, uvs: T, indices: I, outer, hulls };
}

/** an open line of (u, v, half) triples with its points within `tol` of the line through their neighbours left out */
function simplifyLine(p: number[], tol: number): Float32Array {
  const n = p.length / 3;
  if (n <= 2) return Float32Array.from(p);
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const stack: number[] = [0, n - 1];
  while (stack.length) {
    const b = stack.pop()!, a = stack.pop()!;
    const ax = p[3 * a], ay = p[3 * a + 1], bx = p[3 * b], by = p[3 * b + 1], L = Math.hypot(bx - ax, by - ay) || 1e-9;
    let best = -1, bd = tol;
    for (let k = a + 1; k < b; k++) {
      const d = Math.abs((bx - ax) * (ay - p[3 * k + 1]) - (ax - p[3 * k]) * (by - ay)) / L;
      if (d > bd) { bd = d; best = k; }
    }
    if (best >= 0) { keep[best] = 1; stack.push(a, best, best, b); }
  }
  const out: number[] = [];
  for (let k = 0; k < n; k++) if (keep[k]) out.push(p[3 * k], p[3 * k + 1], p[3 * k + 2]);
  return Float32Array.from(out);
}

/** the cracks left on what stays, as lines to draw: not over what came away (nor within three cells of it), none
 *  thinner than `min`, each simplified to 0.4 mm */
function linesOf(pat: CrackPattern, min: number, w: number, h: number): Float32Array[] {
  const fr = pat.freed;
  let near: Uint8Array | null = null;
  if (fr) {
    // (grown three cells: along the rows, then the columns)
    const { gw, gh } = fr, row = new Uint8Array(gw * gh);
    near = new Uint8Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0, last = -99; x < gw + 3; x++) {
      if (x < gw && fr.mask[y * gw + x]) last = x;
      const t = x - 3;
      if (t >= 0 && t < gw && (last >= t - 3)) row[y * gw + t] = 1;
    }
    for (let x = 0; x < gw; x++) for (let y = 0, last = -99; y < gh + 3; y++) {
      if (y < gh && row[y * gw + x]) last = y;
      const t = y - 3;
      if (t >= 0 && t < gh && (last >= t - 3)) near[t * gw + x] = 1;
    }
  }
  const gone = (u: number, v: number): boolean => {
    if (!fr || !near) return false;
    const i = Math.floor((u - fr.u0) / fr.px), j = Math.floor((v - fr.v0) / fr.px);
    return i >= 0 && j >= 0 && i < fr.gw && j < fr.gh && near[j * fr.gw + i] === 1;
  };
  const out: Float32Array[] = [];
  for (const c of pat.cracks) {
    let mx = 0;
    for (const h of c.half) if (h > mx) mx = h;
    if (mx < min) continue;
    let run: number[] = [];
    const flush = () => {
      if (run.length >= 6) {
        let L = 0;
        for (let k = 3; k < run.length; k += 3) L += Math.hypot(run[k] - run[k - 3], run[k + 1] - run[k - 2]);
        if (L > 0.01) out.push(simplifyLine(run, 0.0004));
      }
      run = [];
    };
    for (let k = 0; k < c.pts.length; k += 2) {
      const u = c.pts[k], v = c.pts[k + 1];
      // (not past the face's edges: an outline that runs over the top or under the foot)
      if (gone(u, v) || u < 0.002 || v < 0.002 || u > w - 0.002 || v > h - 0.002) { flush(); continue; }
      run.push(u, v, c.half[k / 2]);
    }
    flush();
  }
  return out;
}

/**
 * A blow on a solid: its crack pattern, the pieces it frees (the largest `cap` as bodies with their own meshes and
 * convex hulls, the next `rubbleCap` as small bodies, their outlines pushed through), what stays of the solid, and the
 * cracks left on it to draw.
 * With a depth plane (a jersey unit's top broken off on its struck side) what comes away is the freed outline's prism
 * on the plane's far side, and what stays is built so the break shows only there: the solid below the plane under the
 * outline (keeping the plane's face), and round it (keeping none of its cuts), and the solid above the plane round the
 * outline (keeping the outline's walls).
 */
/** `b` without its own faces lying on any of `seams` (planes: normal, point) */
function withoutSeams(b: Broken | null, seams: [Vector3, Vector3][] | undefined): Broken | null {
  if (!b || !seams?.length) return b;
  const P = b.positions, on = (i: number) => seams.some(([n, p]) => Math.abs(n.x * (P[3 * i] - p.x) + n.y * (P[3 * i + 1] - p.y) + n.z * (P[3 * i + 2] - p.z)) < 1e-4);
  const keep: number[] = [];
  for (let k = 0; k < b.outer; k += 3) if (!(on(b.indices[k]) && on(b.indices[k + 1]) && on(b.indices[k + 2]))) keep.push(b.indices[k], b.indices[k + 1], b.indices[k + 2]);
  const outer = keep.length;
  for (let k = b.outer; k < b.indices.length; k++) keep.push(b.indices[k]);
  return { ...b, indices: Uint32Array.from(keep), outer };
}

export function fracture(o: FractureSpec): Fractured {
  const t0 = performance.now();
  const pat = crackPattern(o.blow);
  const t1 = performance.now();
  const srcs = (Array.isArray(o.solid) ? o.solid : [o.solid]).map(srcOf);
  let hi: Src[] = srcs, lo: Src[] | null = null;
  let onH: ((a: Vector3, b: Vector3, c: Vector3) => boolean) | null = null;
  if (o.depth) {
    const [n, p] = o.depth;
    hi = []; lo = [];
    for (const s of srcs) {
      const cut = sliceFragment(s.frag, n, p, TEX_SCALE, TEX_OFFSET, s.convex);
      hi.push({ frag: cut.topSlice, convex: s.convex }); lo.push({ frag: cut.bottomSlice, convex: s.convex });
    }
    const d = (v: Vector3) => Math.abs(n.x * (v.x - p.x) + n.y * (v.y - p.y) + n.z * (v.z - p.z)) < 1e-4;
    onH = (a, b, c) => d(a) && d(b) && d(c);
  }
  /** every source's part over the polygon, as one, its seams' faces dropped */
  const cut = (list: Src[], ring: Float32Array, holes: Float32Array[] = [], keep?: (a: Vector3, b: Vector3, c: Vector3) => boolean): Broken | null =>
    withoutSeams(mergeBroken(list.filter((s) => s.frag.vertexCount).map((s) => breakOut(s, o.frame, ring, holes, [], keep))), o.seams);
  // the pieces, the largest first
  const order = pat.pieces.map((_, i) => i).sort((a, b) => pat.pieces[b].area - pat.pieces[a].area);
  const bodies: Body[] = [], small: Body[] = [];
  const nrm = o.frame.du.clone().cross(o.frame.dv);
  for (const i of o.pieces === false ? [] : order) {
    const pc = pat.pieces[i];
    if (pc.area < 0.0015) break;
    if (bodies.length < o.cap) {
      // (its outline to 1.2 cm: it flies off, and its roughened faces put back more detail than that took)
      const b = cut(hi, simplifyRing(pc.outline, 0.012));
      if (b && b.indices.length) { bodies.push({ mesh: b, c: [0, 0, 0], mass: 0, area: pc.area }); continue; }
    }
    if (small.length >= o.rubbleCap) continue;
    // (the smaller pieces: their outline pushed through the solid from its face, not sliced out of it; Kobina, 15 Nov
    // 2026, the open items: "rubble still boxes", a box over each of these drawn as a column a metre long)
    const face = o.faceOff?.(pc.cv) ?? 0;
    const b = prismOf(simplifyRing(pc.outline, 0.008), o.frame, nrm, face - 2 * o.rubbleDepth, face, !o.faceOff);
    if (b) small.push({ mesh: b, c: [0, 0, 0], mass: 0, area: pc.area });
  }
  const t2 = performance.now();
  // what stays
  let rest: Broken | null = null;
  if (pat.holes.length) {
    const pad = 0.05, ring = Float32Array.from([-pad, -pad, o.blow.w + pad, -pad, o.blow.w + pad, o.blow.h + pad, -pad, o.blow.h + pad]);
    if (lo && onH) {
      const H = onH, L = lo;
      rest = mergeBroken([
        ...pat.holes.map((h) => cut(L, h, [], H)),
        cut(L, ring, pat.holes, () => false),
        cut(hi, ring, pat.holes, (a, b, c) => !H(a, b, c)),
      ]);
    } else rest = cut(srcs, ring, pat.holes);
  }
  const t3 = performance.now();
  const rp = o.roughPieces === undefined ? o.rough : o.roughPieces;
  // (a large slab's broken faces to coarser triangles: the same roughness, a fraction of the triangles)
  if (rp) for (const b of bodies) b.mesh = roughen(b.mesh, { ...rp, len: Math.max(rp.len, Math.sqrt(b.area ?? 0) * 0.12) });
  if (o.rough && rest) rest = roughen(rest, o.rough);
  // (the small ones after the large, as they are: their outlines are as jagged as the pattern made them)
  bodies.push(...small);
  // each body's middle and mass, its points (and its hulls') from its middle
  for (const b of bodies) {
    const { v, c } = volumeOf(b.mesh);
    b.c = c; b.mass = Math.max(0.2, v * o.density);
    const P = b.mesh.positions;
    for (let k = 0; k < P.length; k += 3) { P[k] -= c[0]; P[k + 1] -= c[1]; P[k + 2] -= c[2]; }
    for (const h of b.mesh.hulls) for (let k = 0; k < h.length; k += 3) { h[k] -= c[0]; h[k + 1] -= c[1]; h[k + 2] -= c[2]; }
  }
  const t4 = performance.now();
  return { pattern: pat, rest, bodies, rubble: new Float32Array(0), lines: linesOf(pat, o.minCrack, o.blow.w, o.blow.h),
    ms: { pattern: t1 - t0, pieces: t2 - t1, rest: t3 - t2, rough: t4 - t3 } };
}
