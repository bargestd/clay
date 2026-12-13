// A packed garment's level as the fit wants it (Phase I and J, ADR-0025): the cloth under its render vertices, its
// normals, and its rings. Pure: no three, no wasm.
//
// - The cloth: HGLD's render vertices split the cloth's at UV seams and materials, every copy at its cloth vertex's
//   rest position (lod.ts; WardrobeGarment.lod). So the render vertices at one rest position are one cloth vertex
//   again, and the render triangles, renumbered, are the cloth's in the same order.
// - The rings (PROMPT §11: "each imported garment gets rings generated from its openings and landmarks, so the
//   existing sizing tools work on every garment"): a ring per opening, standing where its loop is on the fitted
//   garment, and a whole about the garment's box. Each cloth vertex goes with its two nearest rings along the cloth
//   (Dijkstra over its edges, on the garment as authored: the same shares on every body), by inverse distance; the
//   whole moves all of it. A ring's edit is Clay's RingEdit (src/npc/heroRings.ts), applied as Clay applies it: about
//   the ring's centre, in its frame (u across, n along the garment out through the opening, w across the other way).
import type { GarmentLod, GarmentManifest } from '../format/types';
import type { GarmentRingEdit } from '../../contract';

export interface Cloth {
  /** rest positions on the authoring body, 3 a cloth vertex */
  pos: Float32Array;
  /** the cloth's triangles: render triangle t is cloth triangle t */
  tri: Uint32Array;
  /** rigid group a cloth vertex (0 the deformable cloth) */
  group: Uint8Array;
  /** each render vertex's cloth vertex */
  of: Uint32Array;
  /** each cloth vertex's first render vertex */
  first: Uint32Array;
}

/** the cloth under a level's render vertices */
export function clothOf(lod: GarmentLod): Cloth {
  const n = lod.vertices, P = lod.positions;
  const at = new Map<string, number>(), of = new Uint32Array(n), first: number[] = [];
  const key = (r: number) => `${P[3 * r]},${P[3 * r + 1]},${P[3 * r + 2]}`;
  for (let r = 0; r < n; r++) {
    const k = key(r);
    let c = at.get(k);
    if (c === undefined) { c = first.length; at.set(k, c); first.push(r); }
    of[r] = c;
  }
  const m = first.length, pos = new Float32Array(3 * m), group = new Uint8Array(m);
  first.forEach((r, c) => { pos.set(P.subarray(3 * r, 3 * r + 3), 3 * c); group[c] = lod.rigidGroup[r]; });
  return { pos, tri: Uint32Array.from(lod.indices, (r) => of[r]), group, of, first: Uint32Array.from(first) };
}

/** area-weighted vertex normals of `pos` over `tri` (3 a vertex, unit) */
export function vertexNormals(pos: ArrayLike<number>, tri: ArrayLike<number>, n = pos.length / 3, out = new Float32Array(3 * n)): Float32Array {
  out.fill(0);
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t + 1], c = tri[t + 2];
    const ux = pos[3 * b] - pos[3 * a], uy = pos[3 * b + 1] - pos[3 * a + 1], uz = pos[3 * b + 2] - pos[3 * a + 2];
    const vx = pos[3 * c] - pos[3 * a], vy = pos[3 * c + 1] - pos[3 * a + 1], vz = pos[3 * c + 2] - pos[3 * a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { out[3 * v] += nx; out[3 * v + 1] += ny; out[3 * v + 2] += nz; }
  }
  for (let v = 0; v < n; v++) {
    const l = Math.hypot(out[3 * v], out[3 * v + 1], out[3 * v + 2]) || 1;
    out[3 * v] /= l; out[3 * v + 1] /= l; out[3 * v + 2] /= l;
  }
  return out;
}

/** cloth values (k a vertex) to the render vertices */
export function toRender(c: Cloth, values: ArrayLike<number>, k: number, out = new Float32Array(k * c.of.length)): Float32Array {
  for (let r = 0; r < c.of.length; r++) for (let i = 0; i < k; i++) out[k * r + i] = values[k * c.of[r] + i];
  return out;
}

// ---- the seats
//
// A piece made lying on the cloth (a pocket and its flap, a zip's teeth, a placket, a button) is fitted to the body
// as the cloth under it is, point by point: where the body is bigger than the one it was made on (Adam's chest at
// sex 0.5 under a man's shirt) the cloth is pushed out of it and the piece, already outside, is not, and the cloth
// comes up through it (Kobina, 1 Dec 2026: the police shirt "packed and applied ... go out of shape"; its zip's teeth
// were made 2–3 mm over the shirt and worn 1–4 mm under it). So after the fit each such piece is put back where it
// was made over what it lies on: each point by the nearest point of the nearest triangle under it and its offset
// from there in the triangle's axes (along an edge, across it, up its normal), a rigid group moved whole by its
// points' mean. Only a thin piece (SEAT.thin): a cargo pocket standing 13 mm off a trouser leg, put back so, took the
// leg's wrinkles and crumpled; lifted only where it sank, its points lifted unevenly. The fit places it well, and the
// cloth doesn't come up 13 mm through it.

/** a piece lies on the cloth when this share of its points is this near (m) a larger piece's triangles; a point this
 *  near (m) is flush on it (neither over nor under); it is thin when nine in ten of its points are this near (m) */
export const SEAT = { near: 0.015, share: 0.8, flush: 0.0005, thin: 0.006 };

export interface Seats {
  /** the seated points, piece by piece (a base before what lies on it): the cloth vertex, the base's triangle, and 5
   *  floats: where its nearest point on the triangle is (u along its first edge, v its second), and the point from
   *  there in the triangle's axes (along its first edge, across it, up its normal) */
  vertex: Uint32Array; tri: Uint32Array; at: Float32Array;
  /** each piece's first point (the pieces and one more) */
  start: Uint32Array;
}

/** a cell grid over boxes (cell `s`): each box's ids in every cell it touches */
function boxGrid(s: number) {
  const cells = new Map<string, number[]>();
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  return {
    add(id: number, lo: number[], hi: number[]) {
      for (let x = Math.floor(lo[0] / s); x <= Math.floor(hi[0] / s); x++) for (let y = Math.floor(lo[1] / s); y <= Math.floor(hi[1] / s); y++)
        for (let z = Math.floor(lo[2] / s); z <= Math.floor(hi[2] / s); z++) {
          const k = key(x, y, z);
          (cells.get(k) ?? cells.set(k, []).get(k)!).push(id);
        }
    },
    /** the ids in the cells within `r` cells of a point */
    near(px: number, py: number, pz: number, r: number, out: Set<number>) {
      out.clear();
      const cx = Math.floor(px / s), cy = Math.floor(py / s), cz = Math.floor(pz / s);
      for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) for (const id of cells.get(key(x, y, z)) ?? []) out.add(id);
      return out;
    },
  };
}

/** the closest point of triangle abc to p (Ericson's), into `o` (and its u, v along ab and ac at 3 and 4); the squared
 *  distance */
function closest(P: ArrayLike<number>, a: number, b: number, c: number, px: number, py: number, pz: number, o: number[]): number {
  const ax = P[3 * a], ay = P[3 * a + 1], az = P[3 * a + 2];
  const abx = P[3 * b] - ax, aby = P[3 * b + 1] - ay, abz = P[3 * b + 2] - az, acx = P[3 * c] - ax, acy = P[3 * c + 1] - ay, acz = P[3 * c + 2] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let u = 0, v = 0;
  if (d1 <= 0 && d2 <= 0) { u = 0; v = 0; } else {
    const bpx = px - P[3 * b], bpy = py - P[3 * b + 1], bpz = pz - P[3 * b + 2];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    const cpx = px - P[3 * c], cpy = py - P[3 * c + 1], cpz = pz - P[3 * c + 2];
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) { u = 1; v = 0; }
    else if (d6 >= 0 && d5 <= d6) { u = 0; v = 1; }
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3); v = 0; }
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) { u = 0; v = d2 / (d2 - d6); }
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); u = 1 - w; v = w; }
    else { const den = 1 / (va + vb + vc); u = vb * den; v = vc * den; }
  }
  o[0] = ax + u * abx + v * acx; o[1] = ay + u * aby + v * acy; o[2] = az + u * abz + v * acz; o[3] = u; o[4] = v;
  return (px - o[0]) ** 2 + (py - o[1]) ** 2 + (pz - o[2]) ** 2;
}

/** triangle abc's axes into `o` (9: along ab, across it in the plane, the unit normal); false if degenerate */
function axesOf(P: ArrayLike<number>, a: number, b: number, c: number, o: Float64Array): boolean {
  const ax = P[3 * a], ay = P[3 * a + 1], az = P[3 * a + 2];
  const ex = P[3 * b] - ax, ey = P[3 * b + 1] - ay, ez = P[3 * b + 2] - az, fx = P[3 * c] - ax, fy = P[3 * c + 1] - ay, fz = P[3 * c + 2] - az;
  let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
  const l = Math.hypot(nx, ny, nz), le = Math.hypot(ex, ey, ez);
  if (l < 1e-12 || le < 1e-9) return false;
  nx /= l; ny /= l; nz /= l;
  const tx = ex / le, ty = ey / le, tz = ez / le;
  o[0] = tx; o[1] = ty; o[2] = tz;
  o[3] = ny * tz - nz * ty; o[4] = nz * tx - nx * tz; o[5] = nx * ty - ny * tx;
  o[6] = nx; o[7] = ny; o[8] = nz;
  return true;
}

/** the pieces lying on the cloth as made (`c.pos`), each with its points in the frames of the triangles under it.
 *  The pieces are the cloth's welded parts (a rigid group one with its parts); a piece lies on the larger ones (by
 *  area) when SEAT.share of its points are within SEAT.near of their triangles, and is seated when it is thin on them
 *  (nine in ten of its points within SEAT.thin) and isn't under the cloth itself: with `body` (the reference's
 *  vertices), most of its points nearer the body than the cloth over them (a lining or facing, left to the fit, which
 *  keeps it out of the skin) */
export function seatsOf(c: Cloth, body?: ArrayLike<number>): Seats {
  const P = c.pos, n = P.length / 3, T = c.tri, nt = T.length / 3;
  // the parts: welded by the triangles, a rigid group's together
  const up = Uint32Array.from({ length: n }, (_, i) => i);
  const find = (i: number) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  const join = (a: number, b: number) => { const x = find(a), y = find(b); if (x !== y) up[x] = y; };
  for (let t = 0; t < nt; t++) { join(T[3 * t], T[3 * t + 1]); join(T[3 * t + 1], T[3 * t + 2]); }
  const groupAt = new Map<number, number>();
  for (let v = 0; v < n; v++) if (c.group[v]) { const g = groupAt.get(c.group[v]); if (g === undefined) groupAt.set(c.group[v], v); else join(v, g); }
  const area = new Map<number, number>();
  for (let t = 0; t < nt; t++) {
    const a = T[3 * t], b = T[3 * t + 1], cc = T[3 * t + 2];
    const ex = P[3 * b] - P[3 * a], ey = P[3 * b + 1] - P[3 * a + 1], ez = P[3 * b + 2] - P[3 * a + 2], fx = P[3 * cc] - P[3 * a], fy = P[3 * cc + 1] - P[3 * a + 1], fz = P[3 * cc + 2] - P[3 * a + 2];
    const r = find(a);
    area.set(r, (area.get(r) ?? 0) + Math.hypot(ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx) / 2);
  }
  const empty: Seats = { vertex: new Uint32Array(0), tri: new Uint32Array(0), at: new Float32Array(0), start: Uint32Array.of(0) };
  if (area.size < 2) return empty;
  // larger first (the largest the cloth itself)
  const order = [...area.keys()].sort((x, y) => area.get(y)! - area.get(x)! || x - y), rank = new Map(order.map((r, i) => [r, i]));
  const members = new Map<number, number[]>(order.map((r) => [r, []]));
  for (let v = 0; v < n; v++) members.get(find(v))?.push(v);
  const triRank = Int32Array.from({ length: nt }, (_, t) => rank.get(find(T[3 * t]))!);
  const grid = boxGrid(SEAT.near), ax = new Float64Array(9);
  for (let t = 0; t < nt; t++) {
    // (a degenerate triangle has no frame)
    if (!axesOf(P, T[3 * t], T[3 * t + 1], T[3 * t + 2], ax)) continue;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) { const x = P[3 * T[3 * t + k] + i]; lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], x); }
    grid.add(t, lo, hi);
  }
  // the body's vertices (the outside test)
  let bodyGrid: ReturnType<typeof boxGrid> | null = null;
  if (body) {
    bodyGrid = boxGrid(0.02);
    for (let v = 0; v < body.length / 3; v++) { const p = [body[3 * v], body[3 * v + 1], body[3 * v + 2]]; bodyGrid.add(v, p, p); }
  }
  const nearBody = (x: number, y: number, z: number, ids: Set<number>): number => {
    let best = -1, bd = Infinity;
    for (let r = 1; r <= 3 && best < 0; r++) for (const v of bodyGrid!.near(x, y, z, r, ids)) {
      const d = (body![3 * v] - x) ** 2 + (body![3 * v + 1] - y) ** 2 + (body![3 * v + 2] - z) ** 2;
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  };
  const vs: number[] = [], ts: number[] = [], at: number[] = [], start = [0];
  const ids = new Set<number>(), bids = new Set<number>(), foot = [0, 0, 0], f = [0, 0, 0, 0, 0], near2 = SEAT.near * SEAT.near;
  for (const r of order.slice(1)) {
    const mine = members.get(r)!, k = rank.get(r)!;
    const best = new Int32Array(mine.length).fill(-1), feet: number[] = [];
    let within = 0;
    mine.forEach((v, i) => {
      const px = P[3 * v], py = P[3 * v + 1], pz = P[3 * v + 2];
      let bd = near2;
      for (const t of grid.near(px, py, pz, 1, ids)) {
        if (triRank[t] >= k) continue;
        const d = closest(P, T[3 * t], T[3 * t + 1], T[3 * t + 2], px, py, pz, f);
        if (d < bd) { bd = d; best[i] = t; foot[0] = f[0]; foot[1] = f[1]; foot[2] = f[2]; }
      }
      if (best[i] >= 0) { within++; feet.push(i, foot[0], foot[1], foot[2]); }
    });
    if (within < SEAT.share * mine.length) continue;
    // thin on it (nine in ten of its points this near it)
    let close = 0;
    for (let j = 0; j < feet.length; j += 4) {
      const v = mine[feet[j]];
      if (Math.hypot(P[3 * v] - feet[j + 1], P[3 * v + 1] - feet[j + 2], P[3 * v + 2] - feet[j + 3]) <= SEAT.thin) close++;
    }
    if (close < 0.9 * mine.length) continue;
    // not under the cloth itself (a lining, a facing: most of its points nearer the body than the cloth over them, by
    // more than SEAT.flush), where the fit keeps it out of the skin. Under another piece it is between that piece and
    // the cloth (a zip's teeth under the pocket's flap), and seated with it
    if (bodyGrid) {
      let under = 0;
      for (let j = 0; j < feet.length; j += 4) {
        const v = mine[feet[j]], b = nearBody(feet[j + 1], feet[j + 2], feet[j + 3], bids);
        if (b < 0 || triRank[best[feet[j]]] > 0 || Math.hypot(P[3 * v] - feet[j + 1], P[3 * v + 1] - feet[j + 2], P[3 * v + 2] - feet[j + 3]) <= SEAT.flush) continue;
        const dp = (P[3 * v] - body![3 * b]) ** 2 + (P[3 * v + 1] - body![3 * b + 1]) ** 2 + (P[3 * v + 2] - body![3 * b + 2]) ** 2;
        const df = (feet[j + 1] - body![3 * b]) ** 2 + (feet[j + 2] - body![3 * b + 1]) ** 2 + (feet[j + 3] - body![3 * b + 2]) ** 2;
        if (dp < df) under++;
      }
      if (2 * under > within) continue;
    }
    // the points farther than SEAT.near on the nearest of the triangles the others found
    const found = [...new Set(Array.from(best).filter((t) => t >= 0))];
    const from = vs.length;
    mine.forEach((v, i) => {
      const px = P[3 * v], py = P[3 * v + 1], pz = P[3 * v + 2];
      let t = best[i];
      if (t < 0) {
        let bd = Infinity;
        for (const u of found) { const d = closest(P, T[3 * u], T[3 * u + 1], T[3 * u + 2], px, py, pz, f); if (d < bd) { bd = d; t = u; } }
      }
      if (t < 0 || !axesOf(P, T[3 * t], T[3 * t + 1], T[3 * t + 2], ax)) return;
      closest(P, T[3 * t], T[3 * t + 1], T[3 * t + 2], px, py, pz, f);
      const dx = px - f[0], dy = py - f[1], dz = pz - f[2];
      vs.push(v); ts.push(t);
      at.push(f[3], f[4], dx * ax[0] + dy * ax[1] + dz * ax[2], dx * ax[3] + dy * ax[4] + dz * ax[5], dx * ax[6] + dy * ax[7] + dz * ax[8]);
    });
    if (vs.length > from) start.push(vs.length);
  }
  if (start.length < 2) return empty;
  return { vertex: Uint32Array.from(vs), tri: Uint32Array.from(ts), at: Float32Array.from(at), start: Uint32Array.from(start) };
}

/** `pos` (a fit) with each seated piece put back over what it lies on, as made (in place; a base before what lies on
 *  it, so a flap rides its pocket where the pocket now is). A rigid group moves whole, by its points' mean */
export function seat(c: Cloth, s: Seats, pos: Float32Array): Float32Array {
  const T = c.tri, tgt: number[] = [], ax = new Float64Array(9), mean = new Map<number, number[]>();
  for (let p = 0; p + 1 < s.start.length; p++) {
    const a0 = s.start[p], a1 = s.start[p + 1];
    tgt.length = 0;
    for (let i = a0; i < a1; i++) {
      const t = s.tri[i], a = T[3 * t], b = T[3 * t + 1], cc = T[3 * t + 2], k = 5 * i, u = s.at[k], v = s.at[k + 1];
      let x = pos[3 * a] + u * (pos[3 * b] - pos[3 * a]) + v * (pos[3 * cc] - pos[3 * a]);
      let y = pos[3 * a + 1] + u * (pos[3 * b + 1] - pos[3 * a + 1]) + v * (pos[3 * cc + 1] - pos[3 * a + 1]);
      let z = pos[3 * a + 2] + u * (pos[3 * b + 2] - pos[3 * a + 2]) + v * (pos[3 * cc + 2] - pos[3 * a + 2]);
      // (a triangle the fit collapsed: the point on it, without its offset)
      if (axesOf(pos, a, b, cc, ax)) {
        const d0 = s.at[k + 2], d1 = s.at[k + 3], d2 = s.at[k + 4];
        x += d0 * ax[0] + d1 * ax[3] + d2 * ax[6]; y += d0 * ax[1] + d1 * ax[4] + d2 * ax[7]; z += d0 * ax[2] + d1 * ax[5] + d2 * ax[8];
      }
      tgt.push(x, y, z);
    }
    // a rigid group's points by their mean move; the cloth's to their seats
    mean.clear();
    for (let i = a0; i < a1; i++) {
      const v = s.vertex[i], g = c.group[v];
      if (!g) continue;
      const m = mean.get(g) ?? mean.set(g, [0, 0, 0, 0]).get(g)!, j = 3 * (i - a0);
      m[0] += tgt[j] - pos[3 * v]; m[1] += tgt[j + 1] - pos[3 * v + 1]; m[2] += tgt[j + 2] - pos[3 * v + 2]; m[3]++;
    }
    for (let i = a0; i < a1; i++) {
      const v = s.vertex[i], g = c.group[v], j = 3 * (i - a0);
      if (g) { const m = mean.get(g)!; pos[3 * v] += m[0] / m[3]; pos[3 * v + 1] += m[1] / m[3]; pos[3 * v + 2] += m[2] / m[3]; }
      else { pos[3 * v] = tgt[j]; pos[3 * v + 1] = tgt[j + 1]; pos[3 * v + 2] = tgt[j + 2]; }
    }
  }
  return pos;
}

// ---- the waist
//
// A waist is fitted point by point as the body under it is, and a body unlike the one it was made on moves its line:
// the police field trousers, made on the man and worn by Adam at sex 0.5, had their waist and belt 1.5 cm higher
// at the hips than at the front and back (as made a smooth tilted line), the belt 37 mm deep at the back and 55 at
// the hips (made 45–47) and twice as crumpled (Kobina, 1 Dec 2026: garments "look good in recipe form but when packed
// and applied in the outfit tab or uniform tab they go out of shape"). So after the fit the line is put back as made:
// through its front and back as fitted (the tilt the body gives it, by a fit weighted cos² round the waist: the sides
// are where bodies differ), its sides at their heights as made from there, and the band under it at its depths as made
// under that, fading out below; each point slides up or down the fitted cloth there (its radius by angle and height),
// so it stays outside what it was fitted over. A stiff band on it (a belt: its material's triangles) then keeps its
// own shape: its move from as made smoothed over it, never inward of where it was put, so it bridges the facets of the
// cloth under it rather than copying them (its crumple as worn p90 10° and as made 5°, now 6°); what lies over it (its
// loops' tops, its buckle) is carried with it.

/** the line's angles (bins round the waist); the band kept as made (m) under the line besides the category's
 *  waistband, and the fade under it (m); the rows of the fitted cloth's radius (m) and how finely its triangles are
 *  sampled for it (m); the most a point moves (m); how near the main part (m) another piece's point moves with it; the
 *  stiff band's smoothing passes and rate; how near it (m) a point over it rides it wholly, and fades to nothing */
export const WAIST = { bins: 36, band: 0.03, fade: 0.08, row: 0.01, sample: 0.008, most: 0.04, onto: 0.03, passes: 24, rate: 0.5, ride: [0.006, 0.012] };

export interface Waist {
  /** the opening's cloth vertices */
  loop: Uint32Array;
  /** each cloth vertex's angle about the waist's centre as made (rad), and its depth under the line there (m) */
  theta: Float32Array; depth: Float32Array;
  /** the line's height as made, a bin */
  made: Float64Array;
  /** the band's depth (m): the category's waistband and WAIST.band */
  band: number;
  /** the cloth's largest welded part (1 its vertices): the surface the points slide on */
  main: Uint8Array;
  /** the other pieces' points near the waist, each on its nearest triangle of the main part as made (-1 none) and
   *  where on it (u, v): they move as it does there */
  on: Int32Array; at: Float32Array;
  /** the stiff band's cloth vertices (not a rigid group's), each one's neighbours along its edges; the points over it
   *  (not the main part's), each with its nearest of them (an index into `vertex`) and its share of that one's move */
  stiff: { vertex: Uint32Array; start: Uint32Array; nbr: Uint32Array; rider: Uint32Array; on: Uint32Array; share: Float32Array } | null;
}

const TAU = 2 * Math.PI;
/** an angle's two bins and the share of the second */
function binsOf(t: number, nb: number): [number, number, number] {
  const f = ((t + Math.PI) / TAU) * nb - 0.5, i = Math.floor(f);
  return [((i % nb) + nb) % nb, (((i + 1) % nb) + nb) % nb, f - i];
}
const lineAt = (line: Float64Array, t: number) => { const [i, j, f] = binsOf(t, line.length); return line[i] * (1 - f) + line[j] * f; };

/** the loop's heights a bin (its vertices by their angles `th`, each shared between its two bins), an empty bin's
 *  between its neighbours round the loop */
function lineOf(loop: Uint32Array, th: Float32Array, P: ArrayLike<number>, nb: number): Float64Array {
  const s = new Float64Array(nb), k = new Float64Array(nb), out = new Float64Array(nb).fill(NaN);
  for (const v of loop) { const [i, j, f] = binsOf(th[v], nb); s[i] += (1 - f) * P[3 * v + 1]; k[i] += 1 - f; s[j] += f * P[3 * v + 1]; k[j] += f; }
  for (let i = 0; i < nb; i++) if (k[i] > 1e-6) out[i] = s[i] / k[i];
  for (let i = 0; i < nb; i++) if (Number.isNaN(out[i])) {
    let a = 1, b = 1;
    while (a < nb && Number.isNaN(out[(i - a + nb) % nb])) a++;
    while (b < nb && Number.isNaN(out[(i + b) % nb])) b++;
    if (a >= nb) return out.fill(0);
    const ya = out[(i - a + nb) % nb], yb = out[(i + b) % nb];
    out[i] = ya + ((yb - ya) * a) / (a + b);
  }
  return out;
}

/** the line's tilt: a + b sin θ + c cos θ fitted to it, weighted cos² θ (and a little everywhere) */
function tiltOf(line: Float64Array): [number, number, number] {
  const nb = line.length, A = new Float64Array(9), r = [0, 0, 0];
  for (let i = 0; i < nb; i++) {
    const t = ((i + 0.5) / nb) * TAU - Math.PI, row = [1, Math.sin(t), Math.cos(t)], w = Math.cos(t) ** 2 + 0.05;
    for (let p = 0; p < 3; p++) { r[p] += w * row[p] * line[i]; for (let q = 0; q < 3; q++) A[3 * p + q] += w * row[p] * row[q]; }
  }
  const det = (m: ArrayLike<number>) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const D = det(A), out: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 3; k++) { const M = A.slice(); for (let p = 0; p < 3; p++) M[3 * p + k] = r[p]; out[k] = det(M) / D; }
  return out;
}

/** a garment's waist as made (`loop` its opening's cloth vertices, `width` its category's waistband), its stiff band
 *  the triangles `stiff` ([first, count] ranges: a belt's material's) */
export function waistOf(c: Cloth, loop: ArrayLike<number>, width: number, stiff: [number, number][] = []): Waist {
  const P = c.pos, n = P.length / 3, T = c.tri, L = Uint32Array.from(loop);
  let cx = 0, cz = 0;
  for (const v of L) { cx += P[3 * v]; cz += P[3 * v + 2]; }
  cx /= L.length; cz /= L.length;
  const theta = new Float32Array(n), depth = new Float32Array(n);
  for (let v = 0; v < n; v++) theta[v] = Math.atan2(P[3 * v] - cx, P[3 * v + 2] - cz);
  const made = lineOf(L, theta, P, WAIST.bins);
  for (let v = 0; v < n; v++) depth[v] = lineAt(made, theta[v]) - P[3 * v + 1];
  // the largest welded part
  const up = Uint32Array.from({ length: n }, (_, i) => i);
  const find = (i: number) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  const join = (a: number, b: number) => { const x = find(a), y = find(b); if (x !== y) up[x] = y; };
  for (let t = 0; t < T.length; t += 3) { join(T[t], T[t + 1]); join(T[t + 1], T[t + 2]); }
  const count = new Map<number, number>();
  for (let v = 0; v < n; v++) { const r = find(v); count.set(r, (count.get(r) ?? 0) + 1); }
  let root = -1, most = -1;
  for (const [r, k] of count) if (k > most) { most = k; root = r; }
  const main = Uint8Array.from({ length: n }, (_, v) => (find(v) === root ? 1 : 0));
  // the other pieces' points near the waist on the main part's triangles (within WAIST.onto)
  const on = new Int32Array(n).fill(-1), at = new Float32Array(2 * n), zone = width + WAIST.band + WAIST.fade + 0.03;
  {
    const grid = boxGrid(WAIST.onto), ids = new Set<number>(), f = [0, 0, 0, 0, 0];
    for (let t = 0; t < T.length / 3; t++) {
      const a = T[3 * t];
      if (!main[a]) continue;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) { const x = P[3 * T[3 * t + k] + i]; lo[i] = Math.min(lo[i], x); hi[i] = Math.max(hi[i], x); }
      if (lineAt(made, theta[a]) - hi[1] > zone + 0.05) continue;
      grid.add(t, lo, hi);
    }
    for (let v = 0; v < n; v++) {
      if (main[v] || depth[v] > zone) continue;
      let bd = WAIST.onto * WAIST.onto;
      for (const t of grid.near(P[3 * v], P[3 * v + 1], P[3 * v + 2], 1, ids)) {
        const d = closest(P, T[3 * t], T[3 * t + 1], T[3 * t + 2], P[3 * v], P[3 * v + 1], P[3 * v + 2], f);
        if (d < bd) { bd = d; on[v] = t; at[2 * v] = f[3]; at[2 * v + 1] = f[4]; }
      }
    }
  }
  // the stiff band's edges
  const nb = new Map<number, Set<number>>();
  for (const [first, k] of stiff) for (let t = first; t < first + k; t++) for (let e = 0; e < 3; e++) {
    const a = T[3 * t + e], b = T[3 * t + ((e + 1) % 3)];
    if (c.group[a] || c.group[b] || a === b) continue;
    (nb.get(a) ?? nb.set(a, new Set()).get(a)!).add(b);
    (nb.get(b) ?? nb.set(b, new Set()).get(b)!).add(a);
  }
  let st: Waist['stiff'] = null;
  if (nb.size) {
    const vertex = Uint32Array.from(nb.keys()), at = new Map(Array.from(vertex, (v, i) => [v, i])), start = [0], nbr: number[] = [];
    for (const v of vertex) { for (const u of nb.get(v)!) nbr.push(at.get(u)!); start.push(nbr.length); }
    // the riders: a point of another piece (or a rigid group) near it as made and no nearer the waist's axis
    const [r0, r1] = WAIST.ride, cell = new Map<string, number[]>(), key = (x: number, y: number, z: number) => `${Math.floor(x / r1)},${Math.floor(y / r1)},${Math.floor(z / r1)}`;
    vertex.forEach((v, i) => { const k = key(P[3 * v], P[3 * v + 1], P[3 * v + 2]); (cell.get(k) ?? cell.set(k, []).get(k)!).push(i); });
    const rider: number[] = [], on: number[] = [], share: number[] = [];
    for (let v = 0; v < n; v++) {
      if (main[v] || at.has(v)) continue;
      const x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2], X = Math.floor(x / r1), Y = Math.floor(y / r1), Z = Math.floor(z / r1);
      let best = -1, bd = r1;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) for (const i of cell.get(`${X + a},${Y + b},${Z + e}`) ?? []) {
        const u = vertex[i], d = Math.hypot(P[3 * u] - x, P[3 * u + 1] - y, P[3 * u + 2] - z);
        if (d < bd) { bd = d; best = i; }
      }
      if (best < 0) continue;
      const u = vertex[best];
      if (Math.hypot(x - cx, z - cz) < Math.hypot(P[3 * u] - cx, P[3 * u + 2] - cz) - 0.001) continue;
      rider.push(v); on.push(best); share.push(bd <= r0 ? 1 : 1 - (bd - r0) / (r1 - r0));
    }
    st = { vertex, start: Uint32Array.from(start), nbr: Uint32Array.from(nbr), rider: Uint32Array.from(rider), on: Uint32Array.from(on), share: Float32Array.from(share) };
  }
  return { loop: L, theta, depth, made, band: width + WAIST.band, main, on, at, stiff: st };
}

/** the waist's centre as fitted (its loop's mean, across) */
function centreOf(w: Waist, pos: ArrayLike<number>): [number, number] {
  let cx = 0, cz = 0;
  for (const v of w.loop) { cx += pos[3 * v]; cz += pos[3 * v + 2]; }
  return [cx / w.loop.length, cz / w.loop.length];
}

/** `pos` (a fit) with its waist's line as made (in place; before the seats, which put the pieces back over it) */
export function level(c: Cloth, w: Waist, pos: Float32Array): void {
  const n = pos.length / 3, nb = WAIST.bins, B = w.band, F = WAIST.fade;
  const tw = tiltOf(lineOf(w.loop, w.theta, pos, nb)), tm = tiltOf(w.made);
  const [cx, cz] = centreOf(w, pos);
  // the fitted cloth's radius by angle (bins) and height (rows): its largest part's outermost, its triangles sampled
  // every WAIST.sample (its points are centimetres apart: most cells had none, and a point slid down a hip kept its
  // radius, 3 mm into a woman's)
  let y0 = Infinity, y1 = -Infinity;
  for (const v of w.loop) { y0 = Math.min(y0, pos[3 * v + 1]); y1 = Math.max(y1, pos[3 * v + 1]); }
  y0 -= B + F + 0.06; y1 += 0.06;
  const rows = Math.ceil((y1 - y0) / WAIST.row) + 1, R = new Float64Array(nb * rows).fill(NaN), T = c.tri;
  const put = (x: number, y: number, z: number) => {
    if (y < y0 || y > y1) return;
    const ox = x - cx, oz = z - cz, r = Math.hypot(ox, oz);
    const k = Math.round((y - y0) / WAIST.row) * nb + Math.min(nb - 1, Math.floor(((Math.atan2(ox, oz) + Math.PI) / TAU) * nb));
    if (!(R[k] >= r)) R[k] = r;
  };
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t], b = T[t + 1], d = T[t + 2];
    if (!w.main[a]) continue;
    const ya = pos[3 * a + 1], yb = pos[3 * b + 1], yd = pos[3 * d + 1];
    if (Math.max(ya, yb, yd) < y0 || Math.min(ya, yb, yd) > y1) continue;
    const e = Math.max(Math.hypot(pos[3 * b] - pos[3 * a], yb - ya, pos[3 * b + 2] - pos[3 * a + 2]), Math.hypot(pos[3 * d] - pos[3 * a], yd - ya, pos[3 * d + 2] - pos[3 * a + 2]), Math.hypot(pos[3 * d] - pos[3 * b], yd - yb, pos[3 * d + 2] - pos[3 * b + 2]));
    const k = Math.min(40, Math.ceil(e / WAIST.sample));
    for (let i = 0; i <= k; i++) for (let j = 0; i + j <= k; j++) {
      const u = i / k, v = j / k, s = 1 - u - v;
      put(s * pos[3 * a] + u * pos[3 * b] + v * pos[3 * d], s * ya + u * yb + v * yd, s * pos[3 * a + 2] + u * pos[3 * b + 2] + v * pos[3 * d + 2]);
    }
  }
  // (NaN where a cell has none of it: the point slides without a change of radius. Where it starts, on the cloth, from
  // the corners that have some: the cloth's top edge has none above it, and its points at a man's hips, slid 3.5 cm
  // down a woman's, kept their radius and went 3–7 mm into her. Where it ends, all four: a woman's waist raised on a
  // man's side past the cloth's top took the top row's radius, narrower than him there, and went into him)
  const radius = (t: number, y: number, some: boolean): number => {
    const [i, i2, f] = binsOf(t, nb), g = (y - y0) / WAIST.row, j = Math.floor(g), h = g - j;
    if (j < 0 || j + 1 >= rows) return NaN;
    let s = 0, k = 0;
    for (const [r, q] of [[R[j * nb + i], (1 - f) * (1 - h)], [R[j * nb + i2], f * (1 - h)], [R[(j + 1) * nb + i], (1 - f) * h], [R[(j + 1) * nb + i2], f * h]]) {
      if (Number.isFinite(r)) { s += r * q; k += q; } else if (!some) return NaN;
    }
    return k > 1e-6 ? s / k : NaN;
  };
  const dy = new Float64Array(n), dr = new Float64Array(n);
  for (let v = 0; v < n; v++) {
    const h = w.depth[v];
    if (h >= B + F) continue;
    const t = w.theta[v], x = h <= B ? 0 : (h - B) / F, keep = 1 - x * x * (3 - 2 * x);
    const line = tw[0] + tw[1] * Math.sin(t) + tw[2] * Math.cos(t) + lineAt(w.made, t) - (tm[0] + tm[1] * Math.sin(t) + tm[2] * Math.cos(t));
    const d = Math.max(-WAIST.most, Math.min(WAIST.most, (line - h - pos[3 * v + 1]) * keep));
    if (Math.abs(d) < 1e-5) continue;
    const ox = pos[3 * v] - cx, oz = pos[3 * v + 2] - cz, tv = Math.atan2(ox, oz);
    const r = radius(tv, pos[3 * v + 1] + d, false) - radius(tv, pos[3 * v + 1], true);
    dy[v] = d;
    if (Number.isFinite(r)) dr[v] = Math.max(-Math.abs(d), Math.min(Math.abs(d), r));
  }
  // the moves: each point's own; another piece's point on the main part as the main's triangle under it moves there
  // (its points' moves across it: by its own, a piece's point beside the coarse cloth's flat triangles went through
  // them), a rigid group's by its points' mean
  const D = new Float64Array(3 * n);
  for (let v = 0; v < n; v++) {
    if (dy[v] === 0 && dr[v] === 0) continue;
    const ox = pos[3 * v] - cx, oz = pos[3 * v + 2] - cz, l = Math.hypot(ox, oz) || 1;
    D[3 * v] = (ox / l) * dr[v]; D[3 * v + 1] = dy[v]; D[3 * v + 2] = (oz / l) * dr[v];
  }
  for (let v = 0; v < n; v++) {
    const t = w.on[v];
    if (t < 0) continue;
    const a = T[3 * t], b = T[3 * t + 1], d = T[3 * t + 2], u = w.at[2 * v], s = w.at[2 * v + 1], r = 1 - u - s;
    for (let i = 0; i < 3; i++) D[3 * v + i] = r * D[3 * a + i] + u * D[3 * b + i] + s * D[3 * d + i];
  }
  const g = new Map<number, number[]>();
  for (let v = 0; v < n; v++) if (c.group[v]) { const m = g.get(c.group[v]) ?? g.set(c.group[v], [0, 0, 0, 0]).get(c.group[v])!; m[0] += D[3 * v]; m[1] += D[3 * v + 1]; m[2] += D[3 * v + 2]; m[3]++; }
  for (let v = 0; v < n; v++) {
    const m = c.group[v] ? g.get(c.group[v])! : null;
    for (let i = 0; i < 3; i++) pos[3 * v + i] += m ? m[i] / m[3] : D[3 * v + i];
  }
}

/** the waist's stiff band (in place; after the seats) with its move from as made smoothed over it, never inward of
 *  where it is, and its riders carried by its nearest point's change (a rigid group by its points' mean) */
export function stiffen(c: Cloth, w: Waist, pos: Float32Array): void {
  const s = w.stiff;
  if (!s) return;
  const V = s.vertex, k = V.length, M = c.pos, [cx, cz] = centreOf(w, pos);
  const D = new Float64Array(3 * k), N = new Float64Array(3 * k), r0 = new Float64Array(k);
  for (let i = 0; i < k; i++) {
    const v = V[i];
    for (let a = 0; a < 3; a++) D[3 * i + a] = pos[3 * v + a] - M[3 * v + a];
    r0[i] = Math.hypot(pos[3 * v] - cx, pos[3 * v + 2] - cz);
  }
  for (let p = 0; p < WAIST.passes; p++) {
    for (let i = 0; i < k; i++) {
      const j0 = s.start[i], j1 = s.start[i + 1];
      if (j1 === j0) { for (let a = 0; a < 3; a++) N[3 * i + a] = D[3 * i + a]; continue; }
      for (let a = 0; a < 3; a++) {
        let m = 0;
        for (let j = j0; j < j1; j++) m += D[3 * s.nbr[j] + a];
        N[3 * i + a] = (1 - WAIST.rate) * D[3 * i + a] + (WAIST.rate * m) / (j1 - j0);
      }
      const v = V[i], ox = M[3 * v] + N[3 * i] - cx, oz = M[3 * v + 2] + N[3 * i + 2] - cz, r = Math.hypot(ox, oz);
      if (r < r0[i] && r > 1e-9) { N[3 * i] += (ox / r) * (r0[i] - r); N[3 * i + 2] += (oz / r) * (r0[i] - r); }
    }
    D.set(N);
  }
  // (the change: N, by its points)
  for (let i = 0; i < k; i++) { const v = V[i]; for (let a = 0; a < 3; a++) { const x = M[3 * v + a] + D[3 * i + a]; N[3 * i + a] = x - pos[3 * v + a]; pos[3 * v + a] = x; } }
  const g = new Map<number, number[]>(), mv = new Float64Array(3 * s.rider.length);
  s.rider.forEach((v, j) => {
    for (let a = 0; a < 3; a++) mv[3 * j + a] = N[3 * s.on[j] + a] * s.share[j];
    if (c.group[v]) { const m = g.get(c.group[v]) ?? g.set(c.group[v], [0, 0, 0, 0]).get(c.group[v])!; m[0] += mv[3 * j]; m[1] += mv[3 * j + 1]; m[2] += mv[3 * j + 2]; m[3]++; }
  });
  // (a rigid group's points: all of them by the mean of those riding)
  for (let v = 0; v < pos.length / 3; v++) { const m = c.group[v] ? g.get(c.group[v]) : undefined; if (m) for (let a = 0; a < 3; a++) pos[3 * v + a] += m[a] / m[3]; }
  s.rider.forEach((v, j) => { if (!c.group[v]) for (let a = 0; a < 3; a++) pos[3 * v + a] += mv[3 * j + a]; });
}

// ---- the rings

export interface RingDef {
  /** the opening's name, or 'whole' */
  name: string;
  /** the opening's cloth vertices (none for the whole) */
  loop: Uint32Array;
}

/** where a ring stands on a fitted garment: its centre, its frame by rows (u, n, w) and its radii along u and w; a
 *  whole's box sides too */
export interface RingPlace { name: string; centre: [number, number, number]; frame: number[]; radii: [number, number]; box?: [number, number, number] }

export interface Rings {
  defs: RingDef[];
  /** two rings a cloth vertex (indices into defs; the whole is never one of them) and their shares (summing to 1; both
   *  0 where the garment has no opening: the vertex takes the whole's edit alone) */
  ring: Uint8Array;
  share: Float32Array;
}

/** the garment's rings: one per opening of the level (openingsAt, in the manifest's order), then the whole */
export function ringsOf(openings: GarmentManifest['openings'], c: Cloth): Rings {
  const defs: RingDef[] = openings.map((o) => ({ name: o.name, loop: Uint32Array.from(new Set(o.loopVertexIds.map((r) => c.of[r]))) }));
  defs.push({ name: 'whole', loop: new Uint32Array(0) });
  const n = c.pos.length / 3, open = defs.length - 1;
  const ring = new Uint8Array(2 * n), share = new Float32Array(2 * n);
  // (no opening: no ring a vertex, the whole's edit alone; K4 found it applied twice when the whole stood in for one)
  if (!open) return { defs, ring, share };
  // the cloth's edges, by length, and its vertices at one place joined (a seam the cloth is split along for its UVs or
  // its normals: K4 found a hoodie's openings reaching 48 of its 6054 vertices without)
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (let t = 0; t < c.tri.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = c.tri[t + k], b = c.tri[t + ((k + 1) % 3)];
    adj[a].push(b); adj[b].push(a);
  }
  const at = new Map<string, number>();
  for (let v = 0; v < n; v++) {
    const key = `${Math.round(c.pos[3 * v] * 1e5)},${Math.round(c.pos[3 * v + 1] * 1e5)},${Math.round(c.pos[3 * v + 2] * 1e5)}`, u = at.get(key);
    if (u === undefined) at.set(key, v); else { adj[u].push(v); adj[v].push(u); }
  }
  const len = (a: number, b: number) => Math.hypot(c.pos[3 * a] - c.pos[3 * b], c.pos[3 * a + 1] - c.pos[3 * b + 1], c.pos[3 * a + 2] - c.pos[3 * b + 2]);
  const dist = defs.slice(0, open).map((d) => dijkstra(n, adj, len, d.loop));
  const far: number[] = [];
  for (let v = 0; v < n; v++) {
    let i0 = 0, i1 = 0, d0 = Infinity, d1 = Infinity;
    for (let i = 0; i < open; i++) {
      const d = dist[i][v];
      if (d < d0) { d1 = d0; i1 = i0; d0 = d; i0 = i; } else if (d < d1) { d1 = d; i1 = i; }
    }
    if (!Number.isFinite(d0)) { far.push(v); continue; }
    if (!Number.isFinite(d1) || open < 2) { ring[2 * v] = ring[2 * v + 1] = i0; share[2 * v] = 1; continue; }
    const w0 = 1 / (d0 + 0.01) ** 2, w1 = 1 / (d1 + 0.01) ** 2;
    ring[2 * v] = i0; ring[2 * v + 1] = i1; share[2 * v] = w0 / (w0 + w1); share[2 * v + 1] = w1 / (w0 + w1);
  }
  // a piece the cloth's edges don't reach from any opening (a button, a shoe's separate sole) takes the rings of its
  // nearest reached vertex in space (a cell grid of 2 cm, searched outwards)
  if (far.length && far.length < n) {
    const cell = 0.02, grid = new Map<string, number[]>(), key = (i: number, j: number, k: number) => `${i},${j},${k}`;
    const reached = new Uint8Array(n).fill(1);
    for (const v of far) reached[v] = 0;
    for (let v = 0; v < n; v++) {
      if (!reached[v]) continue;
      const k = key(Math.floor(c.pos[3 * v] / cell), Math.floor(c.pos[3 * v + 1] / cell), Math.floor(c.pos[3 * v + 2] / cell));
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(v);
    }
    for (const v of far) {
      const ci = Math.floor(c.pos[3 * v] / cell), cj = Math.floor(c.pos[3 * v + 1] / cell), ck = Math.floor(c.pos[3 * v + 2] / cell);
      let best = -1, bd = Infinity;
      for (let r = 0; best < 0 || r <= Math.ceil(Math.sqrt(bd) / cell); r++) {
        for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
          if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
          for (const u of grid.get(key(ci + i, cj + j, ck + k)) ?? []) {
            const d = (c.pos[3 * u] - c.pos[3 * v]) ** 2 + (c.pos[3 * u + 1] - c.pos[3 * v + 1]) ** 2 + (c.pos[3 * u + 2] - c.pos[3 * v + 2]) ** 2;
            if (d < bd) { bd = d; best = u; }
          }
        }
        if (r > 200) break;
      }
      if (best < 0) continue;
      ring[2 * v] = ring[2 * best]; ring[2 * v + 1] = ring[2 * best + 1]; share[2 * v] = share[2 * best]; share[2 * v + 1] = share[2 * best + 1];
    }
  }
  return { defs, ring, share };
}

function dijkstra(n: number, adj: number[][], len: (a: number, b: number) => number, from: ArrayLike<number>): Float64Array {
  const d = new Float64Array(n).fill(Infinity);
  // a binary heap of [distance, vertex]
  const h: [number, number][] = [];
  const push = (x: [number, number]) => { h.push(x); let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } };
  const pop = (): [number, number] => {
    const top = h[0], last = h.pop()!;
    if (h.length) { h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } }
    return top;
  };
  for (let i = 0; i < from.length; i++) { d[from[i]] = 0; push([0, from[i]]); }
  while (h.length) {
    const [dv, v] = pop();
    if (dv > d[v]) continue;
    for (const u of adj[v]) { const nd = dv + len(v, u); if (nd < d[u]) { d[u] = nd; push([nd, u]); } }
  }
  return d;
}

/** where each ring stands on `pos` (a fit of the cloth) */
export function placeRings(r: Rings, pos: ArrayLike<number>): RingPlace[] {
  const n = pos.length / 3;
  const all = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], c: [0, 0, 0] };
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { const x = pos[3 * v + k]; all.lo[k] = Math.min(all.lo[k], x); all.hi[k] = Math.max(all.hi[k], x); all.c[k] += x / n; }
  return r.defs.map((d) => {
    if (!d.loop.length) {
      const centre = [0, 1, 2].map((k) => (all.lo[k] + all.hi[k]) / 2) as [number, number, number];
      const box = [0, 1, 2].map((k) => all.hi[k] - all.lo[k]) as [number, number, number];
      return { name: d.name, centre, frame: [1, 0, 0, 0, 1, 0, 0, 0, 1], radii: [box[0] / 2, box[2] / 2], box };
    }
    const m = d.loop.length, c = [0, 0, 0];
    for (const v of d.loop) for (let k = 0; k < 3; k++) c[k] += pos[3 * v + k] / m;
    // the loop's plane: the covariance's smallest axis is n, out through the opening (away from the garment's middle)
    const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const v of d.loop) {
      const p = [pos[3 * v] - c[0], pos[3 * v + 1] - c[1], pos[3 * v + 2] - c[2]];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[3 * i + j] += p[i] * p[j];
    }
    const [ax] = eigenSym3(C);
    let nn = ax[0];
    const out = [c[0] - all.c[0], c[1] - all.c[1], c[2] - all.c[2]];
    if (nn[0] * out[0] + nn[1] * out[1] + nn[2] * out[2] < 0) nn = nn.map((x) => -x) as typeof nn;
    // u, the ring's width, the body's across in its plane (a waist's, a hem's, an ankle's, a hat's rim: side to side);
    // for a ring facing sideways (a cuff, a sleeve's end) its front to back. w = n × u, its depth. (Not the loop's own
    // long axis: that is side to side on one ankle and front to back on the other, so a pair's widths differed)
    const ref = Math.abs(nn[0]) < 0.7 ? [1, 0, 0] : [0, 0, 1];
    const dn = ref[0] * nn[0] + ref[1] * nn[1] + ref[2] * nn[2];
    const u0 = [ref[0] - dn * nn[0], ref[1] - dn * nn[1], ref[2] - dn * nn[2]], lu = Math.hypot(u0[0], u0[1], u0[2]) || 1;
    const u = [u0[0] / lu, u0[1] / lu, u0[2] / lu];
    const w = [nn[1] * u[2] - nn[2] * u[1], nn[2] * u[0] - nn[0] * u[2], nn[0] * u[1] - nn[1] * u[0]];
    let su = 0, sw = 0;
    for (const v of d.loop) {
      const p = [pos[3 * v] - c[0], pos[3 * v + 1] - c[1], pos[3 * v + 2] - c[2]];
      su += (p[0] * u[0] + p[1] * u[1] + p[2] * u[2]) ** 2;
      sw += (p[0] * w[0] + p[1] * w[1] + p[2] * w[2]) ** 2;
    }
    return { name: d.name, centre: c as [number, number, number], frame: [...u, ...nn, ...w], radii: [Math.sqrt((2 * su) / m), Math.sqrt((2 * sw) / m)] };
  });
}

/** a symmetric 3×3's eigenvectors (rows, smallest eigenvalue first) and eigenvalues, by Jacobi */
function eigenSym3(A0: number[]): [[number, number, number][], number[]] {
  const A = [...A0], V = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (let sweep = 0; sweep < 32; sweep++) {
    let off = 0;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) off += A[3 * p + q] ** 2;
    if (off < 1e-30) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      const apq = A[3 * p + q];
      if (Math.abs(apq) < 1e-30) continue;
      const th = (A[3 * q + q] - A[3 * p + p]) / (2 * apq), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const cs = 1 / Math.sqrt(t * t + 1), sn = t * cs;
      for (let k = 0; k < 3; k++) { const akp = A[3 * k + p], akq = A[3 * k + q]; A[3 * k + p] = cs * akp - sn * akq; A[3 * k + q] = sn * akp + cs * akq; }
      for (let k = 0; k < 3; k++) { const apk = A[3 * p + k], aqk = A[3 * q + k]; A[3 * p + k] = cs * apk - sn * aqk; A[3 * q + k] = sn * apk + cs * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = V[3 * k + p], vkq = V[3 * k + q]; V[3 * k + p] = cs * vkp - sn * vkq; V[3 * k + q] = sn * vkp + cs * vkq; }
    }
  }
  const ids = [0, 1, 2].sort((a, b) => A[4 * a] - A[4 * b]);
  return [ids.map((i) => [V[i], V[3 + i], V[6 + i]] as [number, number, number]), ids.map((i) => Math.max(0, A[4 * i]))];
}

export const RING_REST: GarmentRingEdit = [0, 0, 0, 0, 0, 0, 1, 1, 1];
const isRest = (e: GarmentRingEdit | undefined) => !e || e.every((x, i) => x === (RING_REST[i] ?? 1));
/** a garment's ring edits as text (its rings' order, the rest left out), or null when it has none: the fit's key of
 *  the layers over it (fitter.ts) */
export function ringEdits(r: Rings, edits: Record<string, GarmentRingEdit> | undefined): string | null {
  if (!edits) return null;
  const on = r.defs.filter((d) => !isRest(edits[d.name])).map((d) => `${d.name}=${edits[d.name]!.join(',')}`);
  return on.length ? on.join(';') : null;
}

/** ring `p` with edit `e` as a 3×4 affine (rows): Clay's ringMatrix (src/npc/heroRings.ts), the same maths without
 *  three: centre + F d, then F R S Fᵀ about the centre */
export function ringAffine(p: RingPlace, e: GarmentRingEdit): Float64Array {
  const f = p.frame;
  // F's columns are u, n, w
  const F = [f[0], f[3], f[6], f[1], f[4], f[7], f[2], f[5], f[8]];
  const d2r = Math.PI / 180, [x, y, z] = [e[3] * d2r, e[4] * d2r, e[5] * d2r];
  // three's Euler XYZ: R = Rx Ry Rz
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  const R = [cy * cz, -cy * sz, sy, cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy, sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy];
  const S = [e[6] * e[7], p.box ? e[6] * (e[9] ?? 1) : 1, e[6] * e[8]];
  const mul = (a: number[], b: number[]) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j]));
  const FT = [F[0], F[3], F[6], F[1], F[4], F[7], F[2], F[5], F[8]];
  const M = mul(mul(mul(F, R), [S[0], 0, 0, 0, S[1], 0, 0, 0, S[2]]), FT);
  const c = p.centre, dv = [e[1], e[0], e[2]];
  const v = [0, 1, 2].map((i) => F[3 * i] * dv[0] + F[3 * i + 1] * dv[1] + F[3 * i + 2] * dv[2] + c[i]);
  const out = new Float64Array(12);
  for (let i = 0; i < 3; i++) {
    out[4 * i] = M[3 * i]; out[4 * i + 1] = M[3 * i + 1]; out[4 * i + 2] = M[3 * i + 2];
    out[4 * i + 3] = v[i] - (M[3 * i] * c[0] + M[3 * i + 1] * c[1] + M[3 * i + 2] * c[2]);
  }
  return out;
}

const apply = (A: Float64Array, x: number, y: number, z: number, o: number[]) => {
  o[0] = A[0] * x + A[1] * y + A[2] * z + A[3]; o[1] = A[4] * x + A[5] * y + A[6] * z + A[7]; o[2] = A[8] * x + A[9] * y + A[10] * z + A[11];
};

/** `pos` (a fit) moved by the rings' edits (by name; none, or all at rest, gives `pos` back); the places they stood */
export function applyRings(r: Rings, pos: Float32Array, edits: Record<string, GarmentRingEdit> | undefined): { pos: Float32Array; places: RingPlace[] } {
  const places = placeRings(r, pos);
  if (!edits || r.defs.every((d) => isRest(edits[d.name]))) return { pos, places };
  const A = places.map((p) => ringAffine(p, edits[p.name] ?? RING_REST));
  const whole = A[A.length - 1], n = pos.length / 3, out = new Float32Array(pos.length);
  const a = [0, 0, 0], b = [0, 0, 0];
  for (let v = 0; v < n; v++) {
    const x = pos[3 * v], y = pos[3 * v + 1], z = pos[3 * v + 2];
    const s0 = r.share[2 * v], s1 = r.share[2 * v + 1];
    if (s0 + s1 > 0) {
      apply(A[r.ring[2 * v]], x, y, z, a);
      apply(A[r.ring[2 * v + 1]], x, y, z, b);
      apply(whole, s0 * a[0] + s1 * b[0], s0 * a[1] + s1 * b[1], s0 * a[2] + s1 * b[2], a);
    } else apply(whole, x, y, z, a);
    out[3 * v] = a[0]; out[3 * v + 1] = a[1]; out[3 * v + 2] = a[2];
  }
  return { pos: out, places };
}
