import { describe, expect, it } from 'vitest';
import { scalpPoint } from '../../src/head/scalp';
import { hairCollisionSdf } from '../../src/head/headSdf';
import { generateHair, growGuides } from '../../src/hair/generate';
import { FADE_PRESETS, fadeLength, resolveStyle } from '../../src/hair/settings';
import { styleById } from '../../src/hair/styles';
import { emptyFieldSample, hairField } from '../../src/render/scalpMap';
import { loadField, loadScalp } from './helpers';

describe('ponytails', () => {
  it('a tail hangs from its tie, clear of the head, as long as it is asked to be', { timeout: 60_000 }, () => {
    loadField();
    for (const [id, least, most] of [['short-ponytail', 0.07, 0.18], ['long-ponytail', 0.3, 0.6]] as const) {
      const style = resolveStyle(styleById(id)!);
      const tail = style.tails![0];
      const guides = growGuides(style, loadScalp()).guides;
      const hanging = guides.filter((g) => g.loose), wraps = guides.filter((g) => g.fixed);
      expect(hanging).toHaveLength(tail.cards);
      expect(wraps.length).toBeGreaterThan(0);
      let longest = 0, lowest = Infinity;
      for (const g of hanging) {
        longest = Math.max(longest, g.length);
        // It starts on the scalp round the tie (the tail grows out of the hair sleeked to it: no gap)...
        expect(Math.hypot(g.points[0] - tail.tie[0], g.points[1] - tail.tie[1], g.points[2] - tail.tie[2])).toBeLessThan(tail.girth * 1.7);
        expect(hairCollisionSdf(g.points[0], g.points[1], g.points[2])).toBeLessThan(0.0045);
        // ...and never passes through the head or the neck.
        for (let i = 0; i < g.points.length; i += 3) {
          expect(hairCollisionSdf(g.points[i], g.points[i + 1], g.points[i + 2])).toBeGreaterThan(-0.0005);
          lowest = Math.min(lowest, g.points[i + 1]);
        }
      }
      expect(longest).toBeGreaterThan(least);
      expect(longest).toBeLessThan(most);
      // It falls: its end is well below its tie.
      expect(lowest).toBeLessThan(tail.tie[1] - least * 0.6);
      // The rest of the hair is sleeked to the tie: every root's hair is long enough to reach it.
      const sp = scalpPoint(0, 0.09, 0.05);
      expect(style.length(sp)).toBeGreaterThan(Math.hypot(sp.x - tail.tie[0], sp.y - tail.tie[1], sp.z - tail.tie[2]));
    }
  });

  it('a tail swings freely when the head turns, at every level of detail, and takes the length setting', { timeout: 60_000 }, () => {
    loadField();
    const hair = generateHair(resolveStyle(styleById('long-ponytail')!), loadScalp());
    for (const l of hair.lods) {
      let most = 0, held = 0;
      for (let v = 3; v < l.swing.length; v += 4) {
        most = Math.max(most, l.swing[v] / 32767);
        held = Math.max(held, l.held[v] / 32767);
      }
      expect(most).toBeGreaterThan(0.95);
      // Nothing holds a tail up: it swings as freely on a small tip of the head.
      expect(held).toBeGreaterThan(0.95);
    }
    expect(hair.lods[3].cards).toBeLessThan(hair.lods[0].cards * 0.6);
    const base = styleById('long-ponytail')!;
    expect(resolveStyle(base, { shape: { length: 0.5 } }).tails![0].length).toBeCloseTo(base.tails![0].length * 0.5, 6);
  });
});

describe('a fade on hair that is short all over', () => {
  it('a buzz cut fades over the whole height of the blend', () => {
    loadField();
    const fade = FADE_PRESETS.skinMid.fade!;
    const style = resolveStyle(styleById('buzz-cut')!, { fade });
    const plain = resolveStyle(styleById('buzz-cut')!);
    // Up the side of the head, through the blend: the hair grows from skin to its own length all the way up.
    const lengths: number[] = [];
    for (let y = -0.02; y <= 0.075; y += 0.004) {
      const p = [0.0, y, -0.02] as const, sp = scalpPoint(0.075, p[1], p[2]);
      if (sp.density < 0.9) continue;
      lengths.push(style.scalp.shellLength(sp) / Math.max(1e-6, plain.scalp.shellLength(sp)));
    }
    expect(lengths[0]).toBeLessThan(0.1);
    expect(lengths[lengths.length - 1]).toBeGreaterThan(0.95);
    // More than a third of the way up it is still well short of full length (it used to be full by a third).
    const partial = lengths.filter((l) => l > 0.1 && l < 0.9).length;
    expect(partial).toBeGreaterThanOrEqual(4);
    // Longer hair is cut as before: the gradient runs to the fade's own top.
    const sp = scalpPoint(0.075, 0.02, -0.02);
    expect(fadeLength(fade, sp, 0.04)).toBe(fadeLength(fade, sp, 0.04, true));
    expect(fadeLength(fade, sp, 0.003, true)).toBeLessThanOrEqual(fadeLength(fade, sp, 0.003));
  });

  it('the head\'s hair can be shown without the sideburns', () => {
    loadField();
    const style = resolveStyle(styleById('crew-cut')!);
    const s = emptyFieldSample();
    // A point in the sideburn, in front of the ear, and one on top of the head.
    let burn: [number, number, number] | null = null;
    for (let y = -0.03; y < 0.02 && !burn; y += 0.002) {
      for (let z = 0.0; z < 0.05 && !burn; z += 0.002) {
        const sp = scalpPoint(0.072, y, z);
        if (sp.sideburn > 0.95 && sp.edge > 0.5) burn = [0.072, y, z];
      }
    }
    expect(burn).not.toBeNull();
    const edge = (p: readonly [number, number, number], on: Parameters<typeof hairField>[7]) => hairField(style, null, p[0], p[1], p[2], s, false, on, false).edge;
    const top = [0, 0.1, 0] as const;
    expect(edge(burn!, true)).toBeGreaterThan(0);
    expect(edge(burn!, 'hair')).toBeLessThan(0);
    expect(edge(burn!, 'sideburns')).toBeGreaterThan(0);
    expect(edge(top, 'hair')).toBeGreaterThan(0);
    expect(edge(top, 'sideburns')).toBeLessThan(0);
  });
});
