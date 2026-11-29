import { describe, expect, it } from 'vitest';
import { decodeHeadAsset, encodeHeadAsset } from '../../src/head/headAsset';
import { craniumSdf, hairCollisionSdf } from '../../src/head/headSdf';
import { scalpPoint } from '../../src/head/scalp';
import { decodeSdfGrid, encodeSdfGrid, SdfGrid } from '../../src/head/sdfGrid';
import { loadField, loadHead } from './helpers';

describe('baked head', () => {
  it('round-trips through the binary codec within quantization error', () => {
    const positions = new Float32Array([0, 0, 0, 0.1, -0.2, 0.05, -0.08, 0.1, 0.12]);
    const normals = new Float32Array([0, 1, 0, 1, 0, 0, 0, 0, 1]);
    const ao = new Float32Array([1, 0.5, 0]);
    const back = decodeHeadAsset(encodeHeadAsset({ positions, normals, ao, indices: new Uint16Array([0, 1, 2]) }));
    back.positions.forEach((v, i) => expect(v).toBeCloseTo(positions[i], 5));
    back.normals.forEach((v, i) => expect(v).toBeCloseTo(normals[i], 2));
    expect(Array.from(back.indices)).toEqual([0, 1, 2]);
  });

  it('is fitted to the reference cranium', () => {
    const h = loadHead();
    let top = -Infinity, n = 0, sq = 0;
    for (let v = 0; v < h.positions.length; v += 3) {
      const x = h.positions[v], y = h.positions[v + 1], z = h.positions[v + 2];
      top = Math.max(top, y);
      if (y > 0.005 && scalpPoint(x, y, z).aboveHairline > 0.01) {
        sq += craniumSdf(x, y, z) ** 2;
        n++;
      }
    }
    expect(top).toBeGreaterThan(0.095);
    expect(top).toBeLessThan(0.11);
    expect(Math.sqrt(sq / n)).toBeLessThan(0.005);
  });

  it('collision field is zero on the scalp, negative inside and positive outside', () => {
    const h = loadHead();
    for (let v = 0; v < h.positions.length; v += 3) {
      const x = h.positions[v], y = h.positions[v + 1], z = h.positions[v + 2];
      if (scalpPoint(x, y, z).density <= 0) continue;
      const nx = h.normals[v], ny = h.normals[v + 1], nz = h.normals[v + 2];
      expect(Math.abs(hairCollisionSdf(x, y, z))).toBeLessThan(5e-4);
      expect(hairCollisionSdf(x + nx * 0.003, y + ny * 0.003, z + nz * 0.003)).toBeGreaterThan(0.002);
      expect(hairCollisionSdf(x - nx * 0.003, y - ny * 0.003, z - nz * 0.003)).toBeLessThan(-0.002);
    }
  });

  it('extends the field continuously outside its grid', () => {
    const f = loadField();
    const [x1, y1] = f.max;
    const inside = f.sample(x1, y1, 0), outside = f.sample(x1 + 0.05, y1, 0);
    expect(outside - inside).toBeCloseTo(0.05, 4);
    expect(f.sample(x1 + 1e-6, y1, 0)).toBeCloseTo(inside, 5);
  });

  it('round-trips the distance grid within quantization error', () => {
    const values = new Float32Array(2 * 3 * 2).map((_, i) => (i - 6) * 0.01);
    const grid = new SdfGrid([-0.1, 0, 0.05], 0.004, [2, 3, 2], values);
    const back = decodeSdfGrid(encodeSdfGrid(grid));
    expect(back.cell).toBeCloseTo(0.004, 7);
    back.values.forEach((v, i) => expect(v).toBeCloseTo(values[i], 5));
    expect(back.sample(-0.098, 0.005, 0.052)).toBeCloseTo(grid.sample(-0.098, 0.005, 0.052), 5);
  });

  it('puts the hairline above the brows and below the crown, clear of the ears', () => {
    expect(scalpPoint(0, 0.09, 0.05).density).toBe(1); // top of the head
    expect(scalpPoint(0, 0.0, 0.095).density).toBe(0); // forehead
    expect(scalpPoint(0.08, -0.023, -0.026).density).toBe(0); // ear
  });
});
