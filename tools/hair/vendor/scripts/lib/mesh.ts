/**
 * Triangle-mesh utilities for baking an imported head: welding, hole filling, Loop
 * subdivision (with its limit surface), vertex normals, and an exact signed distance
 * grid (closest-triangle distance through a BVH, sign from ray parity).
 */

export interface TriMesh {
  positions: Float32Array;
  indices: Uint32Array;
}

/** Merges vertices closer than `eps` (UV seams in game meshes split positions). */
export function weld(mesh: TriMesh, eps = 1e-5): TriMesh {
  const map = new Map<string, number>();
  const remap = new Uint32Array(mesh.positions.length / 3);
  const out: number[] = [];
  for (let v = 0; v < remap.length; v++) {
    const p = mesh.positions;
    const key = `${Math.round(p[v * 3] / eps)},${Math.round(p[v * 3 + 1] / eps)},${Math.round(p[v * 3 + 2] / eps)}`;
    let i = map.get(key);
    if (i === undefined) {
      i = out.length / 3;
      map.set(key, i);
      out.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]);
    }
    remap[v] = i;
  }
  const indices: number[] = [];
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const a = remap[mesh.indices[t]], b = remap[mesh.indices[t + 1]], c = remap[mesh.indices[t + 2]];
    if (a !== b && b !== c && c !== a) indices.push(a, b, c);
  }
  return { positions: new Float32Array(out), indices: new Uint32Array(indices) };
}

export function transform(mesh: TriMesh, f: (x: number, y: number, z: number) => [number, number, number]): TriMesh {
  const p = new Float32Array(mesh.positions.length);
  for (let i = 0; i < p.length; i += 3) p.set(f(mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]), i);
  return { positions: p, indices: mesh.indices };
}

/**
 * Closed boundary loops, each oriented to follow the boundary edges' winding
 * (a fan from the loop's centre with the same order closes the hole facing outward
 * once reversed; see capHoles).
 */
export function boundaryLoops(mesh: TriMesh): number[][] {
  const edges = new Map<string, number>();
  const ix = mesh.indices;
  for (let t = 0; t < ix.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = ix[t + e], b = ix[t + ((e + 1) % 3)];
      const rev = `${b}_${a}`;
      if (edges.has(rev)) edges.delete(rev);
      else edges.set(`${a}_${b}`, 1);
    }
  }
  const next = new Map<number, number>();
  for (const k of edges.keys()) {
    const [a, b] = k.split('_').map(Number);
    next.set(a, b);
  }
  const loops: number[][] = [];
  const seen = new Set<number>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop: number[] = [];
    for (let v = start; !seen.has(v); v = next.get(v)!) {
      seen.add(v);
      loop.push(v);
    }
    loops.push(loop);
  }
  return loops;
}

export function loopCentre(mesh: TriMesh, loop: number[]): [number, number, number] {
  const c: [number, number, number] = [0, 0, 0];
  for (const v of loop) for (let a = 0; a < 3; a++) c[a] += mesh.positions[v * 3 + a] / loop.length;
  return c;
}

/** Closes every boundary loop with a triangle fan around a new vertex at `centre(loop)`. */
export function capHoles(mesh: TriMesh, centre: (loop: number[]) => [number, number, number] = (l) => loopCentre(mesh, l)): TriMesh {
  const pos = Array.from(mesh.positions);
  const idx = Array.from(mesh.indices);
  for (const loop of boundaryLoops(mesh)) {
    const c = pos.length / 3;
    pos.push(...centre(loop));
    // Boundary edges a→b belong to a face wound a→b, so the cap uses b→a.
    for (let i = 0; i < loop.length; i++) idx.push(loop[(i + 1) % loop.length], loop[i], c);
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
}

export function append(a: TriMesh, b: TriMesh): TriMesh {
  const base = a.positions.length / 3;
  const positions = new Float32Array(a.positions.length + b.positions.length);
  positions.set(a.positions);
  positions.set(b.positions, a.positions.length);
  const indices = new Uint32Array(a.indices.length + b.indices.length);
  indices.set(a.indices);
  for (let i = 0; i < b.indices.length; i++) indices[a.indices.length + i] = b.indices[i] + base;
  return { positions, indices };
}

/** Unit UV sphere, outward-facing. */
export function sphere(centre: readonly number[], radius: number, rings = 16, segments = 24): TriMesh {
  const pos: number[] = [], idx: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const th = (r / rings) * Math.PI;
    for (let s = 0; s <= segments; s++) {
      const ph = (s / segments) * Math.PI * 2;
      pos.push(centre[0] + radius * Math.sin(th) * Math.sin(ph), centre[1] + radius * Math.cos(th), centre[2] + radius * Math.sin(th) * Math.cos(ph));
    }
  }
  const w = segments + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * w + s, b = a + w;
      if (r > 0) idx.push(a, b, a + 1);
      if (r < rings - 1) idx.push(a + 1, b, b + 1);
    }
  }
  return weld({ positions: new Float32Array(pos), indices: new Uint32Array(idx) }, 1e-7);
}

interface Adjacency {
  /** Edge key → index of the new (odd) vertex, and the opposite vertices. */
  edges: Map<number, { id: number; a: number; b: number; opp: number[] }>;
  /** Vertex → neighbours. */
  ring: Set<number>[];
  /** Vertex → boundary neighbours (empty for interior vertices). */
  boundary: number[][];
}

function adjacency(mesh: TriMesh): Adjacency {
  const n = mesh.positions.length / 3;
  const edges: Adjacency['edges'] = new Map();
  const ring = Array.from({ length: n }, () => new Set<number>());
  const ix = mesh.indices;
  for (let t = 0; t < ix.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = ix[t + e], b = ix[t + ((e + 1) % 3)], c = ix[t + ((e + 2) % 3)];
      const key = Math.min(a, b) * n + Math.max(a, b);
      let edge = edges.get(key);
      if (!edge) edges.set(key, (edge = { id: -1, a, b, opp: [] }));
      edge.opp.push(c);
      ring[a].add(b);
      ring[b].add(a);
    }
  }
  const boundary = Array.from({ length: n }, () => [] as number[]);
  for (const e of edges.values()) {
    if (e.opp.length === 1) {
      boundary[e.a].push(e.b);
      boundary[e.b].push(e.a);
    }
  }
  return { edges, ring, boundary };
}

function loopBeta(k: number): number {
  const c = 3 / 8 + Math.cos((2 * Math.PI) / k) / 4;
  return (5 / 8 - c * c) / k;
}

/** One level of Loop subdivision (boundaries use the cubic B-spline rules). */
export function loopSubdivide(mesh: TriMesh): TriMesh {
  const n = mesh.positions.length / 3;
  const P = mesh.positions;
  const { edges, ring, boundary } = adjacency(mesh);
  const out = new Float32Array((n + edges.size) * 3);
  for (let v = 0; v < n; v++) {
    const b = boundary[v];
    let w0: number, nb: number[], w: number;
    if (b.length === 2) {
      w0 = 3 / 4;
      nb = b;
      w = 1 / 8;
    } else {
      const k = ring[v].size;
      const beta = loopBeta(k);
      w0 = 1 - k * beta;
      nb = [...ring[v]];
      w = beta;
    }
    for (let a = 0; a < 3; a++) {
      let s = P[v * 3 + a] * w0;
      for (const u of nb) s += P[u * 3 + a] * w;
      out[v * 3 + a] = s;
    }
  }
  let next = n;
  for (const e of edges.values()) {
    e.id = next++;
    for (let a = 0; a < 3; a++) {
      out[e.id * 3 + a] = e.opp.length === 2
        ? (3 / 8) * (P[e.a * 3 + a] + P[e.b * 3 + a]) + (1 / 8) * (P[e.opp[0] * 3 + a] + P[e.opp[1] * 3 + a])
        : 0.5 * (P[e.a * 3 + a] + P[e.b * 3 + a]);
    }
  }
  const mid = (a: number, b: number) => edges.get(Math.min(a, b) * n + Math.max(a, b))!.id;
  const ix = mesh.indices;
  const tris = new Uint32Array(ix.length * 4);
  for (let t = 0, o = 0; t < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2];
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    tris.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], o);
    o += 12;
  }
  return { positions: out, indices: tris };
}

/** Moves every vertex to its position on the Loop limit surface. */
export function loopLimit(mesh: TriMesh): TriMesh {
  const n = mesh.positions.length / 3;
  const P = mesh.positions;
  const { ring, boundary } = adjacency(mesh);
  const out = new Float32Array(P.length);
  for (let v = 0; v < n; v++) {
    const b = boundary[v];
    let w0: number, nb: number[], w: number;
    if (b.length === 2) {
      w0 = 2 / 3;
      nb = b;
      w = 1 / 6;
    } else {
      const k = ring[v].size;
      const beta = loopBeta(k);
      const chi = 1 / (3 / (8 * beta) + k);
      w0 = 1 - k * chi;
      nb = [...ring[v]];
      w = chi;
    }
    for (let a = 0; a < 3; a++) {
      let s = P[v * 3 + a] * w0;
      for (const u of nb) s += P[u * 3 + a] * w;
      out[v * 3 + a] = s;
    }
  }
  return { positions: out, indices: mesh.indices };
}

/** Area-weighted vertex normals. */
export function vertexNormals(mesh: TriMesh): Float32Array {
  const P = mesh.positions, ix = mesh.indices;
  const N = new Float32Array(P.length);
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, b, c]) {
      N[i] += nx;
      N[i + 1] += ny;
      N[i + 2] += nz;
    }
  }
  for (let i = 0; i < N.length; i += 3) {
    const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
    N[i] /= l;
    N[i + 1] /= l;
    N[i + 2] /= l;
  }
  return N;
}

/** Keeps the triangles that touch a kept vertex, and compacts the vertex list. */
export function crop(mesh: TriMesh, keep: (v: number) => boolean): { mesh: TriMesh; source: Uint32Array } {
  const remap = new Int32Array(mesh.positions.length / 3).fill(-1);
  const pos: number[] = [], src: number[] = [], idx: number[] = [];
  const ix = mesh.indices;
  for (let t = 0; t < ix.length; t += 3) {
    const tri = [ix[t], ix[t + 1], ix[t + 2]];
    if (!tri.some(keep)) continue;
    for (const v of tri) {
      if (remap[v] < 0) {
        remap[v] = src.length;
        src.push(v);
        pos.push(mesh.positions[v * 3], mesh.positions[v * 3 + 1], mesh.positions[v * 3 + 2]);
      }
      idx.push(remap[v]);
    }
  }
  return { mesh: { positions: new Float32Array(pos), indices: new Uint32Array(idx) }, source: new Uint32Array(src) };
}

// ---------------------------------------------------------------------------------
// Signed distance.


/** Squared distance from p to triangle abc (Ericson, Real-Time Collision Detection 5.1.5). */
function triangleDistance2(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
): number {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let qx: number, qy: number, qz: number;
  if (d1 <= 0 && d2 <= 0) {
    qx = ax; qy = ay; qz = az;
  } else {
    const bpx = px - bx, bpy = py - by, bpz = pz - bz;
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) {
      qx = bx; qy = by; qz = bz;
    } else if (vc <= 0 && d1 >= 0 && d3 <= 0) {
      const v = d1 / (d1 - d3);
      qx = ax + abx * v; qy = ay + aby * v; qz = az + abz * v;
    } else if (d6 >= 0 && d5 <= d6) {
      qx = cx; qy = cy; qz = cz;
    } else if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      const w = d2 / (d2 - d6);
      qx = ax + acx * w; qy = ay + acy * w; qz = az + acz * w;
    } else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      qx = bx + (cx - bx) * w; qy = by + (cy - by) * w; qz = bz + (cz - bz) * w;
    } else {
      const denom = 1 / (va + vb + vc);
      const v = vb * denom, w = vc * denom;
      qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w;
    }
  }
  return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
}

/** Exact unsigned distance from points to a triangle mesh, through a bounding volume hierarchy. */
export class MeshDistance {
  /** Triangle corners, 9 floats per triangle, in BVH leaf order. */
  private readonly tri: Float64Array;
  /** Per node: min xyz, max xyz. */
  private readonly box: Float64Array;
  /** Per node: [first triangle, -, count] for leaves, [left child, right child, 0] otherwise. */
  private readonly node: Int32Array;
  private readonly stack = new Int32Array(128);

  constructor(mesh: TriMesh) {
    const P = mesh.positions, ix = mesh.indices;
    const tc = ix.length / 3;
    const cen = new Float64Array(tc * 3);
    for (let t = 0; t < tc; t++) {
      for (let a = 0; a < 3; a++) cen[t * 3 + a] = (P[ix[t * 3] * 3 + a] + P[ix[t * 3 + 1] * 3 + a] + P[ix[t * 3 + 2] * 3 + a]) / 3;
    }
    const order = Array.from({ length: tc }, (_, i) => i);
    const boxes: number[] = [], nodes: number[] = [];
    const build = (lo: number, hi: number): number => {
      const id = nodes.length / 3;
      nodes.push(0, 0, 0);
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let i = lo; i < hi; i++) {
        const t = order[i];
        for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) {
          const v = P[ix[t * 3 + c] * 3 + a];
          if (v < mn[a]) mn[a] = v;
          if (v > mx[a]) mx[a] = v;
        }
      }
      boxes.push(...mn, ...mx);
      if (hi - lo <= 6) {
        nodes[id * 3] = lo;
        nodes[id * 3 + 2] = hi - lo;
        return id;
      }
      const ext = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
      const axis = ext.indexOf(Math.max(...ext));
      const part = order.slice(lo, hi).sort((p, q) => cen[p * 3 + axis] - cen[q * 3 + axis]);
      for (let i = lo; i < hi; i++) order[i] = part[i - lo];
      const mid = (lo + hi) >> 1;
      nodes[id * 3] = build(lo, mid);
      nodes[id * 3 + 1] = build(mid, hi);
      return id;
    };
    build(0, tc);
    this.box = new Float64Array(boxes);
    this.node = new Int32Array(nodes);
    this.tri = new Float64Array(tc * 9);
    for (let i = 0; i < tc; i++) {
      const t = order[i];
      for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) this.tri[i * 9 + c * 3 + a] = P[ix[t * 3 + c] * 3 + a];
    }
  }

  private boxDist2(n: number, x: number, y: number, z: number): number {
    const b = this.box, o = n * 6;
    const ex = Math.max(b[o] - x, 0, x - b[o + 3]);
    const ey = Math.max(b[o + 1] - y, 0, y - b[o + 4]);
    const ez = Math.max(b[o + 2] - z, 0, z - b[o + 5]);
    return ex * ex + ey * ey + ez * ez;
  }

  distance(x: number, y: number, z: number): number {
    const T = this.tri, N = this.node, stack = this.stack;
    let best = Infinity, sp = 0;
    stack[sp++] = 0;
    while (sp > 0) {
      const n = stack[--sp];
      if (this.boxDist2(n, x, y, z) >= best) continue;
      const count = N[n * 3 + 2];
      if (count > 0) {
        for (let i = N[n * 3], end = i + count; i < end; i++) {
          const o = i * 9;
          const d = triangleDistance2(x, y, z, T[o], T[o + 1], T[o + 2], T[o + 3], T[o + 4], T[o + 5], T[o + 6], T[o + 7], T[o + 8]);
          if (d < best) best = d;
        }
        continue;
      }
      const l = N[n * 3], r = N[n * 3 + 1];
      const dl = this.boxDist2(l, x, y, z), dr = this.boxDist2(r, x, y, z);
      if (dl < dr) {
        stack[sp++] = r;
        stack[sp++] = l;
      } else {
        stack[sp++] = l;
        stack[sp++] = r;
      }
    }
    return Math.sqrt(best);
  }
}

export interface SdfGridData {
  min: [number, number, number];
  cell: number;
  dims: [number, number, number];
  /** Signed distance per node, x fastest, metres. */
  values: Float32Array;
}

/**
 * Exact signed distance to a closed mesh, sampled on a grid. Inside/outside comes from
 * ray parity along y through each (x, z) column, which is robust for a closed mesh and
 * costs one pass over the triangles.
 */
export function bakeSdfGrid(mesh: TriMesh, min: [number, number, number], max: [number, number, number], cell: number): SdfGridData {
  const dims = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k]) / cell) + 1) as [number, number, number];
  const [nx, ny, nz] = dims;
  const values = new Float32Array(nx * ny * nz);

  // Column crossings: for every (x, z) node, the y values where the surface crosses.
  const crossings: number[][] = Array.from({ length: nx * nz }, () => []);
  const P = mesh.positions, ix = mesh.indices;
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    const x0 = Math.min(P[a], P[b], P[c]), x1 = Math.max(P[a], P[b], P[c]);
    const z0 = Math.min(P[a + 2], P[b + 2], P[c + 2]), z1 = Math.max(P[a + 2], P[b + 2], P[c + 2]);
    for (let i = Math.max(0, Math.ceil((x0 - min[0]) / cell)); i <= Math.min(nx - 1, Math.floor((x1 - min[0]) / cell)); i++) {
      for (let k = Math.max(0, Math.ceil((z0 - min[2]) / cell)); k <= Math.min(nz - 1, Math.floor((z1 - min[2]) / cell)); k++) {
        // Nudge the ray off exact vertices/edges to avoid double counting.
        const px = min[0] + i * cell + 1.234e-7, pz = min[2] + k * cell + 2.345e-7;
        const ax = P[a] - px, az = P[a + 2] - pz, bx = P[b] - px, bz = P[b + 2] - pz, cx = P[c] - px, cz = P[c + 2] - pz;
        const w0 = bx * cz - bz * cx, w1 = cx * az - cz * ax, w2 = ax * bz - az * bx;
        if (!((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0))) continue;
        const s = w0 + w1 + w2;
        if (Math.abs(s) < 1e-18) continue;
        crossings[i + nx * k].push((w0 * P[a + 1] + w1 * P[b + 1] + w2 * P[c + 1]) / s);
      }
    }
  }
  for (const c of crossings) c.sort((a, b) => a - b);

  const dist = new MeshDistance(mesh);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const col = crossings[i + nx * k];
      for (let j = 0; j < ny; j++) {
        const x = min[0] + i * cell, y = min[1] + j * cell, z = min[2] + k * cell;
        let below = 0;
        while (below < col.length && col[below] < y) below++;
        const inside = below % 2 === 1;
        const d = dist.distance(x, y, z);
        values[i + nx * (j + ny * k)] = inside ? -d : d;
      }
    }
  }
  return { min, cell, dims, values };
}

/** Ambient occlusion per vertex from a distance field, by marching out along the normal. */
export function sdfAmbientOcclusion(
  sdf: (x: number, y: number, z: number) => number,
  positions: Float32Array,
  normals: Float32Array,
  step = 0.004,
  samples = 5,
): Float32Array {
  const ao = new Float32Array(positions.length / 3);
  const p = positions, n = normals;
  for (let v = 0; v < ao.length; v++) {
    let occ = 0, w = 1;
    for (let s = 1; s <= samples; s++) {
      const h = step * s;
      const d = sdf(p[v * 3] + n[v * 3] * h, p[v * 3 + 1] + n[v * 3 + 1] * h, p[v * 3 + 2] + n[v * 3 + 2] * h);
      occ += w * Math.max(0, h - d) / h;
      w *= 0.6;
    }
    ao[v] = Math.max(0, Math.min(1, 1 - occ * 0.55));
  }
  return ao;
}
