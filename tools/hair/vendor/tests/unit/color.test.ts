import { describe, expect, it } from 'vitest';
import { COLOR_PRESETS, hairBaseColor } from '../../src/hair/color';

const luma = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe('hair colour', () => {
  it('gets darker with more melanin', () => {
    let prev = Infinity;
    for (let m = 0; m <= 1.0001; m += 0.1) {
      const l = luma(hairBaseColor({ melanin: m, redness: 0.1, grey: 0 }));
      expect(l).toBeLessThan(prev);
      prev = l;
    }
  });

  it('gets redder with more pheomelanin', () => {
    const ratio = (r: number) => {
      const c = hairBaseColor({ melanin: 0.4, redness: r, grey: 0 });
      return c[0] / c[2];
    };
    expect(ratio(0.8)).toBeGreaterThan(ratio(0.4));
    expect(ratio(0.4)).toBeGreaterThan(ratio(0));
  });

  it('keeps every preset a valid transmittance', () => {
    for (const p of COLOR_PRESETS) {
      for (const v of hairBaseColor(p)) {
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThan(1);
      }
    }
  });
});
