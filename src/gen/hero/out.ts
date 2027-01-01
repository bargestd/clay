// Faces of authored buildings (src/gen/hero/build.ts): opaque surfaces, small parts and glass, a stream each per chunk.
// Every face is flat and has one colour and one surface, so a face is one record: its corners, the uv at two of them
// and its surface values. The record is drawn as an instance of one unit quad (src/render/heroMaterial.ts picks the
// corner in the vertex shader and works the normal out from the corners), which takes 72 bytes where four vertices and
// six indices took 152. A triangle is a face whose last two corners coincide.
// Corners are metres from the chunk's centre (X east, Y up from sea level, Z south), so they keep a fortieth of a
// millimetre where world coordinates in 32 bits keep half of one; the mesh stands at the centre.
//   opaque: colour = [r, g, b, finish] (sRGB), pbr = [roughness, metalness, ambient occlusion, edge wear] (0..255),
//           uv = metres along the facade, metres above the building's ground datum. Finish + 128: the face is part of
//           a flat polygon and its uv is its place on the map (x east, y north), which the shader takes from the position
//   glass:  colour = [tint r, g, b (sRGB), reflectivity], room = [room width (0.1 m), storey height (0.05 m), seed, flags],
//           uv = metres from the room's left wall (seen from outside), metres above the floor
//           flags: bit 0 rooms behind the glass, bits 1-3 panes per room - 1, bit 4 spandrel (dark backing), bit 5 rail glass,
//                  bits 6-7 lights: 0 offices, 1 busy, 2 always, 3 never
// `part()` writes the same faces out as vertices in world axes, the format before (Quality.heroPack off).

import type { ConcMesh } from '../roads';

/** One stream as face records, `count` of them. */
export interface HeroFaces {
  /** corners, counter-clockwise seen from the front: three floats a face in each */
  a: Float32Array;
  b: Float32Array;
  c: Float32Array;
  d: Float32Array;
  /** [u, v at a, u, v at c] a face; b has c's u and a's v, d the other two */
  uvs: Float32Array;
  colors: Uint8Array;
  /** opaque: pbr; glass: room */
  extra: Uint8Array;
  /** glass only: [mullion r, g, b (sRGB), mullion face width in 5 mm units], for the lines drawn beyond the detail range */
  frame?: Uint8Array;
  count: number;
  tris: number;
  /** of the corners: [min x, y, z, max x, y, z], from the chunk's centre like them */
  bounds: Float32Array;
}

export interface HeroMeshPart {
  positions: Float32Array;
  normals: Int8Array;
  uvs: Float32Array;
  colors: Uint8Array;
  /** opaque: pbr; glass: room */
  extra: Uint8Array;
  /** glass only: [mullion r, g, b (sRGB), mullion face width in 5 mm units], for the lines drawn beyond the detail range */
  frame?: Uint8Array;
  indices: Uint32Array | Uint16Array;
}

export interface HeroMesh {
  /** the streams are face records (HeroFaces) about `origin`; otherwise vertices in world axes (HeroMeshPart) */
  packed: boolean;
  /** the chunk's centre in three.js axes: [x, z] */
  origin: [number, number];
  opaque: HeroFaces | HeroMeshPart | null;
  /** small parts (mullions, frames, sills, rails): drawn near the camera only, and built by a job of their own
   *  ('hdetail') when the camera is near enough to see them */
  detail: HeroFaces | HeroMeshPart | null;
  glass: HeroFaces | HeroMeshPart | null;
  /** packed: where the lit ground-floor glass throws light at night, [x, y, z, direction x, z] each in world axes
   *  (src/render/lighting/nightLights.ts makes its lights of them) */
  lobby?: Float32Array;
  /** the walls the editor made concrete, in the concrete program's vertices (Quality.concrete; src/gen/hero/walls.ts) */
  conc?: ConcMesh | null;
  /** the detail pass, with the shop gate models: the shops' gates as Props records (src/render/shopGates.ts) */
  shopGates?: Float32Array;
  /** the detail pass: what stands on the fuel stations' forecourts (src/fuel/forecourt.ts) */
  things?: Float32Array;
  buildings: number;
  tris: number;
  bounds: Float32Array;
  genMs: number;
}

export const FIN = { render: 0, concrete: 1, acp: 2, stone: 3, tile: 4, brick: 5, metal: 6, precast: 7, louvre: 8, glassy: 9, ribbed: 10 } as const;

class Grow {
  f: Float32Array;
  n = 0;
  constructor(cap: number) { this.f = new Float32Array(cap); }
  need(k: number): void {
    if (this.n + k <= this.f.length) return;
    const g = new Float32Array(Math.max(this.f.length * 2, this.n + k));
    g.set(this.f.subarray(0, this.n));
    this.f = g;
  }
}
class GrowU8 {
  f: Uint8Array;
  n = 0;
  constructor(cap: number) { this.f = new Uint8Array(cap); }
  need(k: number): void {
    if (this.n + k <= this.f.length) return;
    const g = new Uint8Array(Math.max(this.f.length * 2, this.n + k));
    g.set(this.f.subarray(0, this.n));
    this.f = g;
  }
}

/** One stream of faces. Each face is written with the colour and surface values current when it is emitted. */
/** a building's walls as edited: each wall colour of its spec and what it is now, and (concrete) where its faces go */
export interface WallSwap { hex: Map<string, string>; to: Stream | null }

export class Stream {
  /** the walls of the building being made, where the editor gave them another colour or made them concrete
   *  (src/gen/hero/walls.ts): read by setOpaque (src/gen/hero/build.ts) */
  swap: WallSwap | null = null;
  /** the stream the faces go to instead while the surface set is a wall made concrete */
  twin: Stream | null = null;
  /** nothing is recorded: the job is for other streams (emitting then costs one test) */
  off = false;
  private readonly fa = new Grow(3 * 2048);
  private readonly fb = new Grow(3 * 2048);
  private readonly fc = new Grow(3 * 2048);
  private readonly fd = new Grow(3 * 2048);
  private readonly uv = new Grow(4 * 2048);
  private readonly col = new GrowU8(4 * 2048);
  private readonly ext = new GrowU8(4 * 2048);
  private readonly ext2 = new GrowU8(4 * 2048);
  /** faces so far, and how many of them are triangles */
  count = 0;
  private nTri = 0;
  /** corners of the polygons being cut into triangles (vert, then tri) */
  private readonly loose = new Grow(3 * 256);
  minX = Infinity; minY = Infinity; minZ = Infinity; maxX = -Infinity; maxY = -Infinity; maxZ = -Infinity;
  /** current per-face attributes, set before emitting */
  readonly c = new Uint8Array(4);
  readonly e = new Uint8Array(4);
  readonly e2 = new Uint8Array(4);

  /** `ox`, `oz`: the chunk's centre in three.js axes; what is emitted is in world axes and is stored from there */
  constructor(private readonly ox = 0, private readonly oz = 0) {}

  get vertexCount(): number { return this.loose.n / 3; }

  /** A corner of a flat polygon, for `tri` (its uv is its place on the map, its normal the triangle's own). */
  vert(x: number, y: number, z: number): number {
    const i = this.loose.n / 3;
    if (this.off) return i;
    this.loose.need(3);
    const p = this.loose.f, o = this.loose.n;
    p[o] = x; p[o + 1] = y; p[o + 2] = z;
    this.loose.n += 3;
    return i;
  }

  /** Triangle of three `vert` corners, counter-clockwise seen from the front. */
  tri(a: number, b: number, c: number): void {
    if (this.off) return;
    const p = this.loose.f;
    this.face(p[a * 3], p[a * 3 + 1], p[a * 3 + 2], p[b * 3], p[b * 3 + 1], p[b * 3 + 2], p[c * 3], p[c * 3 + 1], p[c * 3 + 2],
      p[c * 3], p[c * 3 + 1], p[c * 3 + 2], 0, 0, 0, 0, this.c[3] | 128);
    (this.twin ?? this).nTri++;
  }

  /** Quad from four world corners, counter-clockwise seen from the front; uv at the first and the third. */
  quad(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number, u0: number, v0: number, u1: number, v1: number): void {
    if (this.off) return;
    // nothing for a face with no area (its normal comes from the diagonals)
    const ex = cx - ax, ey = cy - ay, ez = cz - az, fx = dx - bx, fy = dy - by, fz = dz - bz;
    if (Math.hypot(ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx) < 1e-9) return;
    this.face(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, u0, v0, u1, v1, this.c[3]);
  }

  /** faces made whole by a kernel (wasm/accra-gen fuelfaces.rs): where its a, b, c, d, uv, colour, surface and frame lie, how many faces, how many of them triangles, where
   *  their bounds lie; about this stream's own middle */
  take(M: ArrayBuffer, s: Uint32Array): void {
    const n = s[8], at = this.count; if (this.off || !n) return;
    [this.fa, this.fb, this.fc, this.fd].forEach((g, k) => { g.need(3 * n); g.f.set(new Float32Array(M, s[k], 3 * n), 3 * at); g.n = 3 * (at + n); });
    this.uv.need(4 * n); this.uv.f.set(new Float32Array(M, s[4], 4 * n), 4 * at); this.uv.n = 4 * (at + n);
    [this.col, this.ext, this.ext2].forEach((g, k) => { g.need(4 * n); g.f.set(new Uint8Array(M, s[5 + k], 4 * n), 4 * at); g.n = 4 * (at + n); });
    const b = new Float32Array(M, s[10], 6); this.count += n; this.nTri += s[9];
    this.minX = Math.min(this.minX, b[0]); this.minY = Math.min(this.minY, b[1]); this.minZ = Math.min(this.minZ, b[2]);
    this.maxX = Math.max(this.maxX, b[3]); this.maxY = Math.max(this.maxY, b[4]); this.maxZ = Math.max(this.maxZ, b[5]);
  }

  private face(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number, u0: number, v0: number, u1: number, v1: number, c3: number): void {
    if (this.twin) { this.twin.face(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, u0, v0, u1, v1, c3 & 128); return; }
    const o3 = this.count * 3, o4 = this.count * 4, ox = this.ox, oz = this.oz;
    this.fa.need(3); this.fb.need(3); this.fc.need(3); this.fd.need(3); this.uv.need(4); this.col.need(4); this.ext.need(4); this.ext2.need(4);
    let p = this.fa.f; p[o3] = ax - ox; p[o3 + 1] = ay; p[o3 + 2] = az - oz;
    p = this.fb.f; p[o3] = bx - ox; p[o3 + 1] = by; p[o3 + 2] = bz - oz;
    p = this.fc.f; p[o3] = cx - ox; p[o3 + 1] = cy; p[o3 + 2] = cz - oz;
    p = this.fd.f; p[o3] = dx - ox; p[o3 + 1] = dy; p[o3 + 2] = dz - oz;
    this.fa.n = this.fb.n = this.fc.n = this.fd.n = o3 + 3;
    p = this.uv.f; p[o4] = u0; p[o4 + 1] = v0; p[o4 + 2] = u1; p[o4 + 3] = v1;
    const cc = this.col.f, c = this.c;
    cc[o4] = c[0]; cc[o4 + 1] = c[1]; cc[o4 + 2] = c[2]; cc[o4 + 3] = c3;
    const ee = this.ext.f, e = this.e;
    ee[o4] = e[0]; ee[o4 + 1] = e[1]; ee[o4 + 2] = e[2]; ee[o4 + 3] = e[3];
    const e2 = this.ext2.f, f2 = this.e2;
    e2[o4] = f2[0]; e2[o4 + 1] = f2[1]; e2[o4 + 2] = f2[2]; e2[o4 + 3] = f2[3];
    this.uv.n = this.col.n = this.ext.n = this.ext2.n = o4 + 4;
    this.count++;
    const x0 = Math.min(ax, bx, cx, dx) - ox, x1 = Math.max(ax, bx, cx, dx) - ox;
    const y0 = Math.min(ay, by, cy, dy), y1 = Math.max(ay, by, cy, dy);
    const z0 = Math.min(az, bz, cz, dz) - oz, z1 = Math.max(az, bz, cz, dz) - oz;
    if (x0 < this.minX) this.minX = x0; if (x1 > this.maxX) this.maxX = x1;
    if (y0 < this.minY) this.minY = y0; if (y1 > this.maxY) this.maxY = y1;
    if (z0 < this.minZ) this.minZ = z0; if (z1 > this.maxZ) this.maxZ = z1;
  }

  /**
   * Joins faces that stand on one another into one face: two upright rectangles of the same colour and surface, the
   * upper's bottom edge the lower's top edge to the bit, their uv running on at the same scale. A wall strip is then
   * one face for the height of the building instead of one a storey, the piece over a window and the piece under the
   * next are one, and so is a mullion built a storey at a time. The surface is the same surface (the same points,
   * colour and uv everywhere on it), drawn with fewer faces. Only upwards: the joined face's long edges are vertical,
   * so the corners of its neighbours lie on them exactly, as they did on the shorter ones. Not for glass, whose panes
   * each have a room of their own. The lower face must have been emitted first (storeys are, bottom up).
   */
  merge(): void {
    const n = this.count;
    if (n < 2) return;
    const A = this.fa.f, B = this.fb.f, C = this.fc.f, D = this.fd.f, uv = this.uv.f;
    // the same numbers as bit patterns: joined edges must match exactly, and they hash
    const ua = new Uint32Array(A.buffer, 0, n * 3), ub = new Uint32Array(B.buffer, 0, n * 3);
    const uc = new Uint32Array(C.buffer, 0, n * 3), ud = new Uint32Array(D.buffer, 0, n * 3);
    const col = new Uint32Array(this.col.f.buffer, 0, n), ext = new Uint32Array(this.ext.f.buffer, 0, n);
    let size = 64;
    while (size < n * 2) size *= 2;
    const mask = size - 1, table = new Int32Array(size).fill(-1), dead = new Uint8Array(n);
    // an edge (two corners of face i) with the face's colour and surface
    const key = (p: Uint32Array, q: Uint32Array, i: number): number => {
      const o = i * 3;
      let h = Math.imul(p[o] ^ 0x9e3779b9, 0x85ebca6b);
      h = Math.imul(h ^ p[o + 1], 0xc2b2ae35); h = Math.imul(h ^ p[o + 2], 0x27d4eb2f);
      h = Math.imul(h ^ q[o], 0x165667b1); h = Math.imul(h ^ q[o + 1], 0x85ebca6b); h = Math.imul(h ^ q[o + 2], 0xc2b2ae35);
      h = Math.imul(h ^ col[i], 0x27d4eb2f) ^ ext[i];
      return (h ^ (h >>> 15)) & mask;
    };
    let live = n;
    for (let i = 0; i < n; i++) {
      const o = i * 3, o4 = i * 4;
      // upright rectangle: a and d on one vertical, b and c on another, level bottom and top (and not a triangle)
      if (this.col.f[o4 + 3] >= 128 || ua[o] !== ud[o] || ua[o + 2] !== ud[o + 2] || ub[o] !== uc[o] || ub[o + 2] !== uc[o + 2]
        || ua[o + 1] !== ub[o + 1] || uc[o + 1] !== ud[o + 1] || !(D[o + 1] > A[o + 1])) continue;
      let into = i;
      for (let s = key(ua, ub, i); table[s] >= 0; s = (s + 1) & mask) {
        const j = table[s], p = j * 3, p4 = j * 4;
        if (dead[j] || ud[p] !== ua[o] || ud[p + 1] !== ua[o + 1] || ud[p + 2] !== ua[o + 2] || uc[p] !== ub[o] || uc[p + 1] !== ub[o + 1] || uc[p + 2] !== ub[o + 2]
          || col[j] !== col[i] || ext[j] !== ext[i] || uv[p4] !== uv[o4] || uv[p4 + 2] !== uv[o4 + 2] || uv[p4 + 3] !== uv[o4 + 1]) continue;
        // v must rise at one rate through both (it does wherever it is height above the datum)
        const hj = D[p + 1] - A[p + 1], hi = D[o + 1] - A[o + 1];
        if (Math.abs((uv[p4 + 3] - uv[p4 + 1]) * hi - (uv[o4 + 3] - uv[o4 + 1]) * hj) > 1e-4 * hi * hj) continue;
        C[p] = C[o]; C[p + 1] = C[o + 1]; C[p + 2] = C[o + 2];
        D[p] = D[o]; D[p + 1] = D[o + 1]; D[p + 2] = D[o + 2];
        uv[p4 + 3] = uv[o4 + 3];
        dead[i] = 1; live--;
        into = j;
        break;
      }
      // found again by its top edge (an entry under a face's earlier top edge no longer matches it, and is passed over)
      let s = key(ud, uc, into);
      while (table[s] >= 0) s = (s + 1) & mask;
      table[s] = into;
    }
    if (live === n) return;
    let k = 0;
    const c8 = this.col.f, e8 = this.ext.f, f8 = this.ext2.f;
    for (let i = 0; i < n; i++) {
      if (dead[i]) continue;
      if (k !== i) {
        const o = i * 3, t = k * 3, o4 = i * 4, t4 = k * 4;
        for (let q = 0; q < 3; q++) { A[t + q] = A[o + q]; B[t + q] = B[o + q]; C[t + q] = C[o + q]; D[t + q] = D[o + q]; }
        for (let q = 0; q < 4; q++) { uv[t4 + q] = uv[o4 + q]; c8[t4 + q] = c8[o4 + q]; e8[t4 + q] = e8[o4 + q]; f8[t4 + q] = f8[o4 + q]; }
      }
      k++;
    }
    this.count = k;
    this.fa.n = this.fb.n = this.fc.n = this.fd.n = k * 3;
    this.uv.n = this.col.n = this.ext.n = this.ext2.n = k * 4;
  }

  /** The stream as face records (`withFrame`: the glass, with its mullion colours). */
  faces(withFrame = false): HeroFaces | null {
    const n = this.count;
    if (n === 0) return null;
    return {
      a: this.fa.f.slice(0, n * 3), b: this.fb.f.slice(0, n * 3), c: this.fc.f.slice(0, n * 3), d: this.fd.f.slice(0, n * 3),
      uvs: this.uv.f.slice(0, n * 4), colors: this.col.f.slice(0, n * 4), extra: this.ext.f.slice(0, n * 4),
      frame: withFrame ? this.ext2.f.slice(0, n * 4) : undefined,
      count: n, tris: n * 2 - this.nTri,
      bounds: new Float32Array([this.minX, this.minY, this.minZ, this.maxX, this.maxY, this.maxZ]),
    };
  }

  /** The stream as vertices in world axes, four to a face (three to a triangle), with indices. */
  part(withFrame = false): HeroMeshPart | null {
    const n = this.count;
    if (n === 0) return null;
    const nv = n * 4 - this.nTri, ni = n * 6 - this.nTri * 3;
    const positions = new Float32Array(nv * 3), normals = new Int8Array(nv * 4), uvs = new Float32Array(nv * 2);
    const colors = new Uint8Array(nv * 4), extra = new Uint8Array(nv * 4), frame = withFrame ? new Uint8Array(nv * 4) : undefined;
    const indices = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
    const corners = [this.fa.f, this.fb.f, this.fc.f, this.fd.f], uv = this.uv.f, col = this.col.f, ext = this.ext.f, ext2 = this.ext2.f;
    const ox = this.ox, oz = this.oz;
    let v = 0, k = 0;
    for (let i = 0; i < n; i++) {
      const o3 = i * 3, o4 = i * 4;
      const [A, B, C, D] = corners;
      const ex = C[o3] - A[o3], ey = C[o3 + 1] - A[o3 + 1], ez = C[o3 + 2] - A[o3 + 2];
      const fx = D[o3] - B[o3], fy = D[o3 + 1] - B[o3 + 1], fz = D[o3 + 2] - B[o3 + 2];
      let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      // only the opaque streams hold polygons (tri), and their finishes stay under 128
      const flat = !withFrame && col[o4 + 3] >= 128;
      const nc = flat ? 3 : 4;
      for (let q = 0; q < nc; q++) {
        const P = corners[q], x = P[o3] + ox, z = P[o3 + 2] + oz;
        positions[v * 3] = x; positions[v * 3 + 1] = P[o3 + 1]; positions[v * 3 + 2] = z;
        normals[v * 4] = Math.round(nx * 127); normals[v * 4 + 1] = Math.round(ny * 127); normals[v * 4 + 2] = Math.round(nz * 127);
        uvs[v * 2] = flat ? x : uv[o4 + (q === 1 || q === 2 ? 2 : 0)];
        uvs[v * 2 + 1] = flat ? -z : uv[o4 + (q >= 2 ? 3 : 1)];
        colors[v * 4] = col[o4]; colors[v * 4 + 1] = col[o4 + 1]; colors[v * 4 + 2] = col[o4 + 2]; colors[v * 4 + 3] = flat ? col[o4 + 3] - 128 : col[o4 + 3];
        extra[v * 4] = ext[o4]; extra[v * 4 + 1] = ext[o4 + 1]; extra[v * 4 + 2] = ext[o4 + 2]; extra[v * 4 + 3] = ext[o4 + 3];
        if (frame) { frame[v * 4] = ext2[o4]; frame[v * 4 + 1] = ext2[o4 + 1]; frame[v * 4 + 2] = ext2[o4 + 2]; frame[v * 4 + 3] = ext2[o4 + 3]; }
        v++;
      }
      const i0 = v - nc;
      indices[k++] = i0; indices[k++] = i0 + 1; indices[k++] = i0 + 2;
      if (!flat) { indices[k++] = i0; indices[k++] = i0 + 2; indices[k++] = i0 + 3; }
    }
    return { positions, normals, uvs, colors, extra, frame, indices };
  }
}

/** sRGB hex -> sRGB bytes (the hero shaders decode to linear; 8-bit linear would band in dark glass tints). */
const hexCache = new Map<string, [number, number, number]>();
export function rgbHex(hex: string): [number, number, number] {
  let c = hexCache.get(hex);
  if (c) return c;
  const v = parseInt(hex.slice(1), 16);
  c = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  hexCache.set(hex, c);
  return c;
}
