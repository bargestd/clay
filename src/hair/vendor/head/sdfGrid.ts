/**
 * Signed distance to the head, baked from the head mesh onto a regular grid
 * (scripts/bake-head.ts) and sampled with trilinear interpolation.
 *
 *   u32 magic 'SDF1' | u32 nx, ny, nz | f32 min[3] | f32 cell | f32 scale
 *   i16 value[nx * ny * nz]   (x fastest; metres = value * scale)
 *
 * Outside the grid the field continues as the distance to the grid box plus the
 * nearest boundary value: a smooth, slightly conservative estimate where no hair
 * reaches anyway.
 */
export class SdfGrid {
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  private readonly inv: number;

  constructor(
    readonly min: readonly [number, number, number],
    readonly cell: number,
    dims: readonly [number, number, number],
    /** Signed distance per node, metres, x fastest. */
    readonly values: Float32Array,
  ) {
    [this.nx, this.ny, this.nz] = dims;
    this.inv = 1 / cell;
    if (values.length !== this.nx * this.ny * this.nz) throw new Error('SDF grid size mismatch');
  }

  get max(): [number, number, number] {
    return [this.min[0] + (this.nx - 1) * this.cell, this.min[1] + (this.ny - 1) * this.cell, this.min[2] + (this.nz - 1) * this.cell];
  }

  sample(x: number, y: number, z: number): number {
    const nx = this.nx, ny = this.ny, nz = this.nz;
    let fx = (x - this.min[0]) * this.inv, fy = (y - this.min[1]) * this.inv, fz = (z - this.min[2]) * this.inv;
    // Distance from the grid box, added to the clamped sample when outside.
    let ox = 0, oy = 0, oz = 0;
    if (fx < 0) { ox = -fx; fx = 0; } else if (fx > nx - 1) { ox = fx - (nx - 1); fx = nx - 1; }
    if (fy < 0) { oy = -fy; fy = 0; } else if (fy > ny - 1) { oy = fy - (ny - 1); fy = ny - 1; }
    if (fz < 0) { oz = -fz; fz = 0; } else if (fz > nz - 1) { oz = fz - (nz - 1); fz = nz - 1; }
    const i = Math.min(nx - 2, fx | 0), j = Math.min(ny - 2, fy | 0), k = Math.min(nz - 2, fz | 0);
    const tx = fx - i, ty = fy - j, tz = fz - k;
    const v = this.values;
    const o = i + nx * (j + ny * k);
    const sy = nx, sz = nx * ny;
    const c00 = v[o] + (v[o + 1] - v[o]) * tx;
    const c10 = v[o + sy] + (v[o + sy + 1] - v[o + sy]) * tx;
    const c01 = v[o + sz] + (v[o + sz + 1] - v[o + sz]) * tx;
    const c11 = v[o + sy + sz] + (v[o + sy + sz + 1] - v[o + sy + sz]) * tx;
    const c0 = c00 + (c10 - c00) * ty;
    const c1 = c01 + (c11 - c01) * ty;
    const d = c0 + (c1 - c0) * tz;
    return ox + oy + oz > 0 ? d + Math.hypot(ox, oy, oz) * this.cell : d;
  }
}

const MAGIC = 0x31464453; // 'SDF1'
const HEADER = 40;

export function encodeSdfGrid(grid: SdfGrid): ArrayBuffer {
  let peak = 0;
  for (const v of grid.values) peak = Math.max(peak, Math.abs(v));
  const scale = Math.max(peak / 32767, 1e-7);
  const buf = new ArrayBuffer(HEADER + grid.values.length * 2);
  const dv = new DataView(buf);
  dv.setUint32(0, MAGIC, true);
  dv.setUint32(4, grid.nx, true);
  dv.setUint32(8, grid.ny, true);
  dv.setUint32(12, grid.nz, true);
  for (let a = 0; a < 3; a++) dv.setFloat32(16 + a * 4, grid.min[a], true);
  dv.setFloat32(28, grid.cell, true);
  dv.setFloat32(32, scale, true);
  const q = new Int16Array(buf, HEADER, grid.values.length);
  for (let i = 0; i < q.length; i++) q[i] = Math.round(grid.values[i] / scale);
  return buf;
}

export function decodeSdfGrid(buf: ArrayBuffer): SdfGrid {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== MAGIC) throw new Error('Not an SDF grid');
  const dims: [number, number, number] = [dv.getUint32(4, true), dv.getUint32(8, true), dv.getUint32(12, true)];
  const min: [number, number, number] = [dv.getFloat32(16, true), dv.getFloat32(20, true), dv.getFloat32(24, true)];
  const cell = dv.getFloat32(28, true), scale = dv.getFloat32(32, true);
  const q = new Int16Array(buf, HEADER, dims[0] * dims[1] * dims[2]);
  const values = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) values[i] = q[i] * scale;
  return new SdfGrid(min, cell, dims, values);
}
