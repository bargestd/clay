import { afterEach, describe, expect, it } from 'vitest';
import { applyBeardPreset, cloneFaceConfig, DEFAULT_FACE } from '../../src/head/face';
import { hairCollisionSdf } from '../../src/head/headSdf';
import { cloneScalpConfig, DEFAULT_SCALP, scalpPoint, setScalpConfig } from '../../src/head/scalp';
import { CardBuilder, type CardRow } from '../../src/hair/cards';
import { resolveStyle } from '../../src/hair/settings';
import { styleById } from '../../src/hair/styles';
import { noise3 } from '../../src/math/noise';
import { hash2 } from '../../src/math/random';
import { quadEdges, shortEdges } from '../../src/render/cardView';
import { emptyFieldSample, hairField, ScalpMap } from '../../src/render/scalpMap';
import { loadHead } from './helpers';

afterEach(() => setScalpConfig(DEFAULT_SCALP));

/** A point of the head's surface in a direction from the middle of the head. */
const onHead = (dx: number, dy: number, dz: number): [number, number, number] => {
  loadHead();
  const l = Math.hypot(dx, dy, dz);
  let t = 0.03;
  for (let i = 0; i < 400 && hairCollisionSdf((dx / l) * t, -0.01 + (dy / l) * t, (dz / l) * t) < -1e-4; i++) t += 3e-4;
  return [(dx / l) * t, -0.01 + (dy / l) * t, (dz / l) * t];
};

describe('the cards view', () => {
  const row = (y: number): CardRow => ({ p: [0, y, 0], t: [0, 1, 0], w: [1, 0, 0], n: [0, 0, 1], vn: [0, 0, 1], width: 0.01, v: y, s: y });
  const strip = { u0: 0, u1: 1, v0: 0, v1: 1, tags: [] } as never;

  it('outlines the quads of a card: every edge once, no diagonals', () => {
    for (const cross of [2, 3] as const) {
      const b = new CardBuilder();
      b.addCard([row(0), row(0.01), row(0.02), row(0.03)], cross, 0, strip, 0.5, 0);
      b.addCard([row(0.1), row(0.11)], cross, 0, strip, 0.5, 0);
      const mesh = b.finish();
      const edges = quadEdges(mesh.index, mesh.index.length);
      // Rows of (cross − 1) quads: an edge across at every row, an edge along at every vertex column.
      const expected = (rows: number) => (rows + 1) * (cross - 1) + rows * cross;
      expect(edges.length / 2).toBe(expected(3) + expected(1));
      const seen = new Set<string>();
      for (let i = 0; i < edges.length; i += 2) {
        const a = edges[i], c = edges[i + 1];
        const key = `${Math.min(a, c)}-${Math.max(a, c)}`;
        expect(seen.has(key)).toBe(false);
        seen.add(key);
        // An edge of a quad runs along a row (neighbours across) or between rows (the same column): never both.
        const dx = Math.abs(mesh.position[a * 3] - mesh.position[c * 3]), dy = Math.abs(mesh.position[a * 3 + 1] - mesh.position[c * 3 + 1]);
        expect(dx < 1e-9 || dy < 1e-9).toBe(true);
      }
    }
  });

  it('outlines a mesh made of quads cut in two without the cuts', () => {
    // Two triangles of a unit square, cut along 0–2.
    const positions = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0];
    const edges = Array.from(shortEdges([0, 1, 2, 0, 2, 3], positions));
    expect(edges.length).toBe(8);
    for (let i = 0; i < edges.length; i += 2) expect([edges[i], edges[i + 1]].sort().join()).not.toBe('0,2');
  });
});

describe('faster fields, same hair', () => {
  it('noise is what it was', () => {
    // The lattice value as first written: three hashes per corner, asked corner by corner.
    const lattice = (ix: number, iy: number, iz: number, seed: number) => hash2(hash2(hash2(ix, iy), iz), seed) / 2147483648 - 1;
    const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
    const reference = (x: number, y: number, z: number, seed: number) => {
      const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
      const u = fade(x - ix), v = fade(y - iy), w = fade(z - iz);
      const l = (dx: number, dy: number, dz: number) => lattice(ix + dx, iy + dy, iz + dz, seed);
      const x00 = l(0, 0, 0) + (l(1, 0, 0) - l(0, 0, 0)) * u, x10 = l(0, 1, 0) + (l(1, 1, 0) - l(0, 1, 0)) * u;
      const x01 = l(0, 0, 1) + (l(1, 0, 1) - l(0, 0, 1)) * u, x11 = l(0, 1, 1) + (l(1, 1, 1) - l(0, 1, 1)) * u;
      const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
      return y0 + (y1 - y0) * w;
    };
    for (let i = 0; i < 200; i++) {
      const x = Math.sin(i * 12.9898) * 43.7, y = Math.cos(i * 78.233) * 17.3, z = Math.sin(i * 3.7) * 91.1;
      expect(noise3(x, y, z, i % 7)).toBe(reference(x, y, z, i % 7));
    }
  });

  it('a scalp point asked twice is the same answer, and a new one after the hairline changes', () => {
    loadHead();
    const p = onHead(0.2, 1, 0.3);
    const a = scalpPoint(...p);
    expect(scalpPoint(...p)).toBe(a);
    expect(scalpPoint(p[0], p[1], p[2] + 0.001)).not.toBe(a);
    const c = cloneScalpConfig(DEFAULT_SCALP);
    c.hairline.forehead = 0.02;
    setScalpConfig(c);
    const b = scalpPoint(...p);
    expect(b).not.toBe(a);
    // Along the forehead the outline has moved: the same points now lie elsewhere in it.
    const points = [0.5, 0.6, 0.7, 0.8, 0.9].map((y) => onHead(0, y, 0.8));
    setScalpConfig(DEFAULT_SCALP);
    const before = points.map((q) => scalpPoint(...q).edge);
    setScalpConfig(c);
    expect(points.map((q) => scalpPoint(...q).edge)).not.toEqual(before);
  });

  it('leaving out the height of a mass changes nothing else in the field', () => {
    loadHead();
    const style = resolveStyle(styleById('afro-taper')!);
    const a = emptyFieldSample(), b = emptyFieldSample();
    let masses = 0;
    for (const dir of [[0, 1, 0], [0.3, 0.8, 0.5], [-0.6, 0.5, -0.4], [0.9, 0.2, 0.1], [0, 0.3, -1]] as const) {
      const p = onHead(dir[0], dir[1], dir[2]);
      hairField(style, DEFAULT_FACE, ...p, a, true);
      hairField(style, DEFAULT_FACE, ...p, b, true, true, false);
      if (a.mass > 0) masses++;
      expect(b.mass).toBe(0);
      expect({ ...b, mass: a.mass }).toEqual(a);
    }
    expect(masses).toBeGreaterThan(0);
  });
});

describe('the scalp map', () => {
  it('read on the CPU, it gives the field at the point asked for, on every side of the head', () => {
    loadHead();
    const style = resolveStyle(styleById('buzz-cut')!);
    const map = new ScalpMap(128);
    map.bake(style, DEFAULT_FACE);
    const s = emptyFieldSample(), m = [0, 0, 0, 0];
    let hairy = 0, bare = 0;
    // Well inside the hair (top, back, both sides) and well outside it (the face, the neck): each side of the cube is read.
    for (const dir of [[0, 1, 0.05], [0.05, 0.9, -0.5], [0, 0.35, -1], [1, 0.55, -0.25], [-1, 0.55, -0.25], [0.1, 0.75, 0.6], [0, -0.3, 1], [0.3, -0.2, 0.9], [0, -1, 0.2]] as const) {
      const p = onHead(dir[0], dir[1], dir[2]);
      hairField(style, DEFAULT_FACE, ...p, s);
      map.sample(...p, m);
      if (s.edge > 1.2) {
        hairy++;
        expect(m[0]).toBeGreaterThan(0.8);
        expect(m[1]).toBeCloseTo(Math.min(0.0128, s.shell), 3);
        expect(m[3]).toBeCloseTo(s.density, 1);
      } else if (s.edge < -0.9) {
        bare++;
        expect(m[0]).toBeLessThan(-0.2);
        expect(m[3]).toBeLessThan(0.05);
      }
    }
    expect(hairy).toBeGreaterThanOrEqual(5);
    expect(bare).toBeGreaterThanOrEqual(2);
  });

  it('baked again after a change, it is what a fresh bake gives', () => {
    loadHead();
    const style = resolveStyle(styleById('afro-taper')!);
    const data = (map: ScalpMap) => (map as unknown as { faces: Array<{ image: { data: Uint8Array } }> }).faces.map((f) => Array.from(f.image.data));
    const map = new ScalpMap(48);
    map.bake(style, DEFAULT_FACE);
    // The face changes: the scalp's outline, kept from the first bake, still holds.
    const bearded = cloneFaceConfig(DEFAULT_FACE);
    applyBeardPreset(bearded, 'full');
    map.bake(style, bearded);
    const fresh = new ScalpMap(48);
    fresh.bake(style, bearded);
    expect(data(map)).toEqual(data(fresh));
    expect(data(map).flat().some((v) => v > 0)).toBe(true);
    // The hairline changes: what was kept is asked for again.
    const c = cloneScalpConfig(DEFAULT_SCALP);
    c.hairline.forehead = 0.02;
    setScalpConfig(c);
    const moved = resolveStyle(styleById('afro-taper')!);
    map.bake(moved, bearded);
    const fresh2 = new ScalpMap(48);
    fresh2.bake(moved, bearded);
    expect(data(map)).toEqual(data(fresh2));
    expect(data(fresh2)).not.toEqual(data(fresh));
    // One kind of hair alone: the head's own hair left out, the sideburns alone.
    for (const shown of [false, 'sideburns'] as const) {
      map.bake(moved, bearded, 1, shown);
      const alone = new ScalpMap(48);
      alone.bake(moved, bearded, 1, shown);
      expect(data(map)).toEqual(data(alone));
    }
  });
});
