import { describe, expect, it } from 'vitest';
import { atlasStrips, stripsWith } from '../../src/hair/atlas';

describe('strand atlas layout', () => {
  const strips = atlasStrips();

  it('keeps every strip inside the texture', () => {
    for (const s of strips) {
      expect(s.u0).toBeGreaterThanOrEqual(0);
      expect(s.v0).toBeGreaterThanOrEqual(0);
      expect(s.u1).toBeLessThanOrEqual(1);
      expect(s.v1).toBeLessThanOrEqual(1);
      expect(s.u1).toBeGreaterThan(s.u0);
      expect(s.v1).toBeGreaterThan(s.v0);
    }
  });

  it('never overlaps two strips (mip bleeding needs a gutter)', () => {
    const gutter = 8 / 2048;
    for (let i = 0; i < strips.length; i++) {
      for (let j = i + 1; j < strips.length; j++) {
        const a = strips[i], b = strips[j];
        const apart = a.u1 + gutter <= b.u0 || b.u1 + gutter <= a.u0 || a.v1 + gutter <= b.v0 || b.v1 + gutter <= a.v0;
        expect(apart, `${a.name} / ${b.name}`).toBe(true);
      }
    }
  });

  it('offers strips for every layer role the styles use', () => {
    for (const tags of [['base'], ['mid'], ['top'], ['flyaway'], ['braid'], ['curly'], ['spiky'], ['wavy'], ['base', 'short'], ['base', 'long']] as const) {
      expect(stripsWith(...tags).length, tags.join('+')).toBeGreaterThan(0);
    }
  });
});
