// Vertex streams for authored buildings (src/gen/hero/build.ts). Two meshes per chunk: opaque surfaces and glass.
// Positions are world three.js axes (X east, Y up, Z south); normals are per face, as signed bytes.
//   opaque: colour = [r, g, b, finish] (sRGB), pbr = [roughness, metalness, ambient occlusion, edge wear] (0..255),
//           uv = metres along the facade, metres above the building's ground datum
//   glass:  colour = [tint r, g, b (sRGB), reflectivity], room = [room width (0.1 m), storey height (0.05 m), seed, flags],
//           uv = metres from the room's left wall (seen from outside), metres above the floor
//           flags: bit 0 rooms behind the glass, bits 1-3 panes per room - 1, bit 4 spandrel (dark backing), bit 5 rail glass,
//                  bits 6-7 lights: 0 offices, 1 busy, 2 always, 3 never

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
  opaque: HeroMeshPart | null;
  /** small parts (mullions, frames, sills, rails): drawn near the camera only */
  detail: HeroMeshPart | null;
  glass: HeroMeshPart | null;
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
class GrowI8 {
  f: Int8Array;
  n = 0;
  constructor(cap: number) { this.f = new Int8Array(cap); }
  need(k: number): void {
    if (this.n + k <= this.f.length) return;
    const g = new Int8Array(Math.max(this.f.length * 2, this.n + k));
    g.set(this.f.subarray(0, this.n));
    this.f = g;
  }
}
class GrowU32 {
  f: Uint32Array;
  n = 0;
  constructor(cap: number) { this.f = new Uint32Array(cap); }
  need(k: number): void {
    if (this.n + k <= this.f.length) return;
    const g = new Uint32Array(Math.max(this.f.length * 2, this.n + k));
    g.set(this.f.subarray(0, this.n));
    this.f = g;
  }
}

/** One vertex stream. Every face is written with its own vertices (flat normals, per-face attributes). */
export class Stream {
  readonly pos = new Grow(3 * 4096);
  readonly nrm = new GrowI8(4 * 4096);
  readonly uv = new Grow(2 * 4096);
  readonly col = new GrowU8(4 * 4096);
  readonly ext = new GrowU8(4 * 4096);
  readonly ext2 = new GrowU8(4 * 4096);
  readonly idx = new GrowU32(6 * 4096);
  minX = Infinity; minY = Infinity; minZ = Infinity; maxX = -Infinity; maxY = -Infinity; maxZ = -Infinity;
  /** current per-face attributes, set before emitting */
  readonly c = new Uint8Array(4);
  readonly e = new Uint8Array(4);
  readonly e2 = new Uint8Array(4);

  get vertexCount(): number { return this.pos.n / 3; }

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number {
    const i = this.pos.n / 3;
    this.pos.need(3); this.nrm.need(4); this.uv.need(2); this.col.need(4); this.ext.need(4); this.ext2.need(4);
    const p = this.pos.f, o = this.pos.n;
    p[o] = x; p[o + 1] = y; p[o + 2] = z; this.pos.n += 3;
    const nn = this.nrm.f, no = this.nrm.n;
    nn[no] = Math.round(nx * 127); nn[no + 1] = Math.round(ny * 127); nn[no + 2] = Math.round(nz * 127); nn[no + 3] = 0; this.nrm.n += 4;
    this.uv.f[this.uv.n] = u; this.uv.f[this.uv.n + 1] = v; this.uv.n += 2;
    const cc = this.col.f, co = this.col.n;
    cc[co] = this.c[0]; cc[co + 1] = this.c[1]; cc[co + 2] = this.c[2]; cc[co + 3] = this.c[3]; this.col.n += 4;
    const ee = this.ext.f, eo = this.ext.n;
    ee[eo] = this.e[0]; ee[eo + 1] = this.e[1]; ee[eo + 2] = this.e[2]; ee[eo + 3] = this.e[3]; this.ext.n += 4;
    const e2 = this.ext2.f, e2o = this.ext2.n;
    e2[e2o] = this.e2[0]; e2[e2o + 1] = this.e2[1]; e2[e2o + 2] = this.e2[2]; e2[e2o + 3] = this.e2[3]; this.ext2.n += 4;
    if (x < this.minX) this.minX = x; if (x > this.maxX) this.maxX = x;
    if (y < this.minY) this.minY = y; if (y > this.maxY) this.maxY = y;
    if (z < this.minZ) this.minZ = z; if (z > this.maxZ) this.maxZ = z;
    return i;
  }

  tri(a: number, b: number, c: number): void {
    this.idx.need(3);
    const f = this.idx.f, o = this.idx.n;
    f[o] = a; f[o + 1] = b; f[o + 2] = c;
    this.idx.n += 3;
  }

  /** Quad from four world corners, counter-clockwise seen from the front; uv per corner. */
  quad(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number, u0: number, v0: number, u1: number, v1: number): void {
    // face normal from the diagonals
    const ex = cx - ax, ey = cy - ay, ez = cz - az, fx = dx - bx, fy = dy - by, fz = dz - bz;
    let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const i = this.vert(ax, ay, az, nx, ny, nz, u0, v0);
    this.vert(bx, by, bz, nx, ny, nz, u1, v0);
    this.vert(cx, cy, cz, nx, ny, nz, u1, v1);
    this.vert(dx, dy, dz, nx, ny, nz, u0, v1);
    this.tri(i, i + 1, i + 2);
    this.tri(i, i + 2, i + 3);
  }

  part(withFrame = false): HeroMeshPart | null {
    const nv = this.pos.n / 3;
    if (nv === 0) return null;
    const idx = this.idx.f.slice(0, this.idx.n);
    return {
      positions: this.pos.f.slice(0, this.pos.n),
      normals: this.nrm.f.slice(0, this.nrm.n),
      uvs: this.uv.f.slice(0, this.uv.n),
      colors: this.col.f.slice(0, this.col.n),
      extra: this.ext.f.slice(0, this.ext.n),
      frame: withFrame ? this.ext2.f.slice(0, this.ext2.n) : undefined,
      indices: nv < 65536 ? new Uint16Array(idx) : idx,
    };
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
