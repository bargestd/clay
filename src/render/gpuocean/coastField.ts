// The terrain's coast field on the CPU: signed distance to the smooth waterline of the open sea.
import type { CoastGrid } from '../../gen/terrainSampler';

/** signed distance to the waterline (m, + on land) at world (x, z), bilinear on the stored texels; NaN where none are
 *  (the field holds 60 m either side of the waterline) */
export function coastDistance(c: CoastGrid, x: number, z: number): number {
  const fx = (x - c.bounds[0]) / c.res - 0.5, fy = (c.bounds[3] + z) / c.res - 0.5;
  if (!(fx >= 0 && fy >= 0 && fx < c.w - 1 && fy < c.h - 1)) return NaN;
  const i = Math.floor(fx), j = Math.floor(fy), r0 = j * 4, r1 = r0 + 4, rows = c.rows;
  if (i < rows[r0] || i + 1 >= rows[r0 + 1] || i < rows[r1] || i + 1 >= rows[r1 + 1]) return NaN;
  const tx = fx - i, ty = fy - j, a = rows[r0 + 2] + (i - rows[r0]) * 4, b = rows[r1 + 2] + (i - rows[r1]) * 4, d = c.data;
  return (d[a] * (1 - tx) + d[a + 4] * tx) * (1 - ty) + (d[b] * (1 - tx) + d[b + 4] * tx) * ty;
}
