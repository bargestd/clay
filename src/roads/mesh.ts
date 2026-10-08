// Small mesh builders for the placed road structures (footbridges, interchanges). Geometry is built in a structure's
// own axes: u along it, v to its left, h up (metres), stored as three.js local axes (X = u, Y = h, Z = -v), and placed
// in the world by its root object (position, heading). Three kinds of surface:
//   Solid  concrete, asphalt and the like: the road material's texture layers plus a colour multiplier (flat shaded);
//   Paint  painted steel: vertex colour, smooth normals where tubes share vertices;
//   Fence  welded-mesh panels: a procedural see-through grid on quads (u along, v up, in metres).

export type Rgb = [number, number, number];

class Grow {
  f = new Float32Array(1024); n = 0;
  push(...v: number[]): void {
    if (this.n + v.length > this.f.length) { const b = new Float32Array(Math.max(this.f.length * 2, this.n + v.length)); b.set(this.f); this.f = b; }
    for (const x of v) this.f[this.n++] = x;
  }
  out(): Float32Array { return this.f.slice(0, this.n); }
}
class GrowU8 {
  a = new Uint8Array(1024); n = 0;
  push(...v: number[]): void {
    if (this.n + v.length > this.a.length) { const b = new Uint8Array(Math.max(this.a.length * 2, this.n + v.length)); b.set(this.a); this.a = b; }
    for (const x of v) this.a[this.n++] = x;
  }
  out(): Uint8Array { return this.a.slice(0, this.n); }
}
class GrowU32 {
  a = new Uint32Array(2048); n = 0;
  push(a: number, b: number, c: number): void {
    if (this.n + 3 > this.a.length) { const x = new Uint32Array(this.a.length * 2); x.set(this.a); this.a = x; }
    this.a[this.n++] = a; this.a[this.n++] = b; this.a[this.n++] = c;
  }
  out(): Uint32Array { return this.a.slice(0, this.n); }
}

export interface MeshData { positions: Float32Array; colors: Uint8Array; layers?: Uint8Array; uvs?: Float32Array; indices: Uint32Array }

/** base: positions (u, h, v) -> three local (u, h, -v), colours, optional texture layer, indices */
export class Builder {
  p = new Grow(); c = new GrowU8(); l = new GrowU8(); uv = new Grow(); i = new GrowU32();
  nv = 0;
  constructor(readonly withLayer = false, readonly withUv = false) {}
  v(u: number, v: number, h: number, col: Rgb, layer = 0, tu = 0, tv = 0): number {
    this.p.push(u, h, -v);
    this.c.push(col[0], col[1], col[2]);
    if (this.withLayer) this.l.push(layer);
    if (this.withUv) this.uv.push(tu, tv);
    return this.nv++;
  }
  tri(a: number, b: number, c: number): void { this.i.push(a, b, c); }
  /** quad a-b-c-d counter-clockwise seen from its front */
  quad(a: number, b: number, c: number, d: number): void { this.i.push(a, b, c); this.i.push(a, c, d); }
  get tris(): number { return this.i.n / 3; }
  out(): MeshData | null {
    if (!this.i.n) return null;
    return { positions: this.p.out(), colors: this.c.out(), layers: this.withLayer ? this.l.out() : undefined,
      uvs: this.withUv ? this.uv.out() : undefined, indices: this.i.out() };
  }

  /**
   * A box between two points in plan (u, v) with a width, from h0 to h1 at the start and h2 to h3 at the end (sloping
   * boxes: stringers, ramps). Every face has its own vertices (hard edges).
   */
  beam(u0: number, v0: number, u1: number, v1: number, w: number, h0: number, h1: number, col: Rgb, layer = 0, h2 = h0, h3 = h1, caps = true): void {
    const du = u1 - u0, dv = v1 - v0, l = Math.hypot(du, dv) || 1;
    const nu = (-dv / l) * w / 2, nv = (du / l) * w / 2;          // to the left
    // corners: start/end x left/right x bottom/top
    const P = [
      [u0 + nu, v0 + nv, h0], [u0 - nu, v0 - nv, h0], [u1 - nu, v1 - nv, h2], [u1 + nu, v1 + nv, h2],     // bottom 0-3
      [u0 + nu, v0 + nv, h1], [u0 - nu, v0 - nv, h1], [u1 - nu, v1 - nv, h3], [u1 + nu, v1 + nv, h3],     // top 4-7
    ];
    const face = (a: number, b: number, c: number, d: number) => {
      const ids = [a, b, c, d].map((k) => this.v(P[k][0], P[k][1], P[k][2], col, layer));
      this.quad(ids[0], ids[1], ids[2], ids[3]);
    };
    face(4, 5, 6, 7);                // top (seen from above: left-start, right-start, right-end, left-end is clockwise in u,v)
    face(3, 2, 1, 0);                // bottom
    face(0, 1, 5, 4);                // start
    face(2, 3, 7, 6);                // end
    face(1, 2, 6, 5);                // right side
    face(3, 0, 4, 7);                // left side
    if (!caps) return;
  }

  /** vertical prism (a column) with a polygonal section */
  column(u: number, v: number, r: number, h0: number, h1: number, col: Rgb, sides = 4, layer = 0, rot = Math.PI / 4): void {
    const ring = (h: number) => Array.from({ length: sides }, (_, k) => {
      const a = rot + (k / sides) * Math.PI * 2;
      return this.v(u + Math.cos(a) * r, v + Math.sin(a) * r, h, col, layer);
    });
    const b = ring(h0), t = ring(h1);
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides;
      // sides are separate quads so flat shading reads square columns as square
      const ids = [b[k], b[k2], t[k2], t[k]].map((id) => this.dup(id));
      this.quad(ids[0], ids[1], ids[2], ids[3]);
    }
    const top = t.map((id) => this.dup(id));
    for (let k = 1; k + 1 < sides; k++) this.tri(top[0], top[k], top[k + 1]);
  }

  /** a copy of vertex `id` (for hard edges) */
  dup(id: number): number {
    const p = this.p.f, c = this.c.a;
    this.p.push(p[id * 3], p[id * 3 + 1], p[id * 3 + 2]);
    this.c.push(c[id * 3], c[id * 3 + 1], c[id * 3 + 2]);
    if (this.withLayer) this.l.push(this.l.a[id]);
    if (this.withUv) this.uv.push(this.uv.f[id * 2], this.uv.f[id * 2 + 1]);
    return this.nv++;
  }

  /** a tube along a 3D polyline [u, v, h][] with a constant radius (shared ring vertices: smooth with normals) */
  tube(pts: number[][], r: number, col: Rgb, sides = 6): void {
    if (pts.length < 2) return;
    let prev: number[] | null = null;
    for (let k = 0; k < pts.length; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      // a frame: n1 horizontal (perpendicular to the tangent), n2 = t x n1
      let n1x = -ty, n1y = tx, n1z = 0;
      let nl = Math.hypot(n1x, n1y);
      if (nl < 1e-4) { n1x = 1; n1y = 0; nl = 1; }
      n1x /= nl; n1y /= nl;
      const n2x = ty * n1z - tz * n1y, n2y = tz * n1x - tx * n1z, n2z = tx * n1y - ty * n1x;
      const ring: number[] = [];
      for (let s = 0; s < sides; s++) {
        const ang = (s / sides) * Math.PI * 2, ca = Math.cos(ang) * r, sa = Math.sin(ang) * r;
        ring.push(this.v(pts[k][0] + n1x * ca + n2x * sa, pts[k][1] + n1y * ca + n2y * sa, pts[k][2] + n1z * ca + n2z * sa, col));
      }
      if (prev) for (let s = 0; s < sides; s++) {
        const s2 = (s + 1) % sides;
        this.quad(prev[s], prev[s2], ring[s2], ring[s]);
      }
      prev = ring;
    }
  }
}

/** a see-through mesh panel along a polyline in plan, from its base heights up `height` metres */
export function fencePanel(f: Builder, pts: [number, number, number][], height: number): void {
  let along = 0, prev: [number, number] | null = null;
  for (let k = 0; k < pts.length; k++) {
    if (k) along += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    const [u, v, h] = pts[k];
    const b = f.v(u, v, h, [255, 255, 255], 0, along, 0), t = f.v(u, v, h + height, [255, 255, 255], 0, along, height);
    if (prev) f.quad(prev[0], b, t, prev[1]);
    prev = [b, t];
  }
}
