import { describe, expect, it } from 'vitest';
import { hairCollisionSdf } from '../../src/head/headSdf';
import { generateHair, LOD_COUNT } from '../../src/hair/generate';
import { growGuide } from '../../src/hair/guides';
import { sampleRoots } from '../../src/hair/sampling';
import { resolveStyle } from '../../src/hair/settings';
import { STYLES, styleById } from '../../src/hair/styles';
import { Random } from '../../src/math/random';
import { loadScalp } from './helpers';

/** Triangle budget per LOD (cards + braids + locs). */
const BUDGET = [65000, 30000, 9000, 3000];

describe('root sampling', () => {
  it('nests LODs and keeps the minimum spacing', () => {
    const scalp = loadScalp();
    const roots = sampleRoots(scalp.points, (i) => scalp.density[i], 1, new Random(7));
    const counts = [0, 1, 2, 3].map((l) => roots.filter((r) => r.lod >= l).length);
    expect(counts[0]).toBeGreaterThan(counts[1]);
    expect(counts[1]).toBeGreaterThan(counts[2]);
    expect(counts[2]).toBeGreaterThan(counts[3]);
    const r0 = Math.sqrt(0.72 / 1e4);
    for (let i = 0; i < roots.length; i += 7) {
      for (let j = i + 1; j < roots.length; j++) {
        const a = roots[i].p, b = roots[j].p;
        expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThan(r0 * 0.999);
      }
    }
  });
});

describe('guide growth', () => {
  it('never grows into the head', () => {
    const scalp = loadScalp();
    for (const id of ['swept-back-taper', 'fringe-skin-fade', 'messy-medium', 'locs-top-fade', 'afro', 'twist-out']) {
      const style = resolveStyle(styleById(id)!);
      const layer = style.cards.layers[1] ?? style.cards.layers[0];
      if (!layer) continue;
      for (let i = 0; i < scalp.points.length; i += 3 * 211) {
        const g = growGuide(style, layer, 1, [scalp.points[i], scalp.points[i + 1], scalp.points[i + 2]], new Random(i));
        if (!g) continue;
        for (let k = 3; k < g.points.length; k += 3) {
          expect(hairCollisionSdf(g.points[k], g.points[k + 1], g.points[k + 2])).toBeGreaterThan(-5e-4);
        }
      }
    }
  });
});

describe.each(STYLES.map((s) => [s.id, s] as const))('%s', (_id, base) => {
  // As the viewer generates them: with the style's own fade, texture and part folded in.
  const style = resolveStyle(base);
  const asset = generateHair(style, loadScalp());

  it('has every LOD with valid, packed buffers', () => {
    expect(asset.lods).toHaveLength(LOD_COUNT);
    for (const l of asset.lods) {
      const vc = l.position.length / 3;
      expect(l.normal.length).toBe(vc * 4);
      expect(l.tangent.length).toBe(vc * 4);
      expect(l.uv.length).toBe(vc * 2);
      expect(l.data.length).toBe(vc * 4);
      expect(l.index.length).toBe(l.triangles * 3);
      let max = 0;
      for (const i of l.index) max = Math.max(max, i);
      if (l.index.length) expect(max).toBeLessThan(vc);
      expect(l.position.every(Number.isFinite)).toBe(true);
      // Per-card index ranges tile the index buffer exactly (needed for sorting).
      let total = 0;
      for (let c = 0; c < l.cards; c++) total += l.ranges[c * 2 + 1];
      expect(total).toBe(l.index.length);
    }
  });

  it('stays within the triangle budget and gets cheaper with every LOD', () => {
    const tris = asset.lods.map((l) => l.triangles);
    tris.forEach((t, i) => expect(t, `LOD${i}`).toBeLessThanOrEqual(BUDGET[i]));
    if (tris[0] > 0) {
      for (let i = 1; i < tris.length; i++) expect(tris[i]).toBeLessThan(tris[i - 1]);
    }
  });

  it('is deterministic', () => {
    const again = generateHair(style, loadScalp());
    expect(again.lods[1].triangles).toBe(asset.lods[1].triangles);
    expect(Array.from(again.lods[1].position.slice(0, 64))).toEqual(Array.from(asset.lods[1].position.slice(0, 64)));
  });
});
