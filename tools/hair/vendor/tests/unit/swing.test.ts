import { describe, expect, it } from 'vitest';
import { CardBuilder, type CardRow } from '../../src/hair/cards';
import { generateHair } from '../../src/hair/generate';
import { resolveStyle } from '../../src/hair/settings';
import { styleById } from '../../src/hair/styles';
import { ARM_RANGE, massTurn, RIDE_RANGE, rodTurn, ropeHold, styleHold, supportAt, supportLost, swingAt, swingProfile } from '../../src/hair/swing';
import { atlasStrips } from '../../src/hair/atlas';
import { loadField, loadScalp } from './helpers';

/** A straight strand hanging down from the origin: `n` points, `length` long. */
function hanging(length: number, n = 21): Float32Array {
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p[i * 3 + 1] = (-length * i) / (n - 1);
  return p;
}

/** Where a point ends up when "down" has turned by `angle` about the z axis: its arm turned by its share. */
function swung(p: ArrayLike<number>, i: number, arm: ArrayLike<number>, turn: number, angle: number): [number, number, number] {
  const a = angle * turn, c = Math.cos(a), s = Math.sin(a);
  const ax = arm[i * 3], ay = arm[i * 3 + 1];
  return [p[i * 3] - ax + ax * c - ay * s, p[i * 3 + 1] - ay + ax * s + ay * c, p[i * 3 + 2]];
}

describe('how far a strand follows gravity', () => {
  it('short hair holds its shape, long hair hangs, and the turn only grows along a strand', () => {
    // 2 cm of straight hair barely moves; 30 cm of it hangs.
    expect(rodTurn(0.02, 0.02, 0.045)).toBeLessThan(0.02);
    expect(rodTurn(0.3, 0.3, 0.045)).toBeGreaterThan(0.95);
    // Long hair hangs from close to its root: the weight of the rest pulls it over.
    expect(rodTurn(0.02, 0.3, 0.045)).toBeGreaterThan(0.8);
    let last = 0;
    for (let s = 0; s <= 0.12; s += 0.01) {
      const t = rodTurn(s, 0.12, 0.06);
      expect(t).toBeGreaterThanOrEqual(last);
      last = t;
    }
    // The same length holds better the longer its hold length (coils, product).
    expect(rodTurn(0.1, 0.1, 0.15)).toBeLessThan(rodTurn(0.1, 0.1, 0.045) * 0.2);
    expect(massTurn(0.1, 0.38)).toBeLessThan(0.01);
  });

  it('a style holds according to its texture and how it was styled', () => {
    const hold = (id: string) => resolveStyle(styleById(id)!).holdLength!;
    loadField();
    // Relaxed long hair is limp; a quiff is held with product; an afro's coils hold longest.
    expect(hold('long-straight-centre')).toBeLessThan(0.06);
    expect(hold('textured-quiff')).toBeGreaterThan(hold('long-straight-centre') * 1.8);
    expect(hold('afro')).toBeGreaterThan(0.3);
    // The Hold setting scales it.
    const base = styleById('curtains')!;
    expect(resolveStyle(base, { shape: { hold: 2 } }).holdLength).toBeCloseTo(resolveStyle(base).holdLength! * 2, 6);
    expect(styleHold({ growth: { ...base.growth, gravity: 0.5 }, shape: { hold: 1 } }, 0)).toBeCloseTo(0.045, 6);
    // A thick rope is stiffer for its weight than a thin one.
    expect(ropeHold(0.006)).toBeGreaterThan(ropeHold(0.003));
  });

  it('a limp strand swings as a whole about its root and keeps its length', () => {
    const L = 0.3, p = hanging(L);
    const f = swingProfile(p, 0.03);
    const tip = 20;
    expect(f.turn[tip]).toBeGreaterThan(0.97);
    // Its arm reaches back nearly to the root.
    expect(Math.hypot(f.arm[tip * 3], f.arm[tip * 3 + 1] + L, f.arm[tip * 3 + 2])).toBeLessThan(0.03);
    // "Down" turned a quarter turn: the tip is out to the side, about as far from the root as it hung below it.
    const [x, y] = swung(p, tip, f.arm, f.turn[tip], Math.PI / 2);
    expect(x).toBeGreaterThan(L * 0.85);
    expect(Math.abs(y)).toBeLessThan(L * 0.15);
    expect(Math.hypot(x, y)).toBeGreaterThan(L * 0.9);
    expect(Math.hypot(x, y)).toBeLessThan(L * 1.05);
    // Every point along it goes the same way, each further than the one before.
    let before = 0;
    for (let i = 2; i <= tip; i += 3) {
      const q = swung(p, i, f.arm, f.turn[i], Math.PI / 2);
      expect(q[0]).toBeGreaterThan(before);
      before = q[0];
    }
  });

  it('a stiff strand stays where it is', () => {
    const f = swingProfile(hanging(0.02), 0.12);
    expect(Math.max(...f.turn)).toBe(0);
    expect(swingAt(f, 10.5).turn).toBe(0);
  });

  it('between the two, a strand bends: a little at the root, most at the tip', () => {
    const L = 0.08, p = hanging(L);
    const f = swingProfile(p, 0.06);
    expect(f.local[5]).toBeLessThan(f.local[20]);
    expect(f.local[20]).toBeGreaterThan(0.15);
    expect(f.local[20]).toBeLessThan(0.6);
    const tip = swung(p, 20, f.arm, f.turn[20], Math.PI / 2), mid = swung(p, 10, f.arm, f.turn[10], Math.PI / 2);
    // The tip moves sideways further than the middle, and neither as far as a limp strand would.
    expect(tip[0]).toBeGreaterThan(mid[0]);
    expect(tip[0]).toBeLessThan(L * 0.6);
    expect(tip[0]).toBeGreaterThan(L * 0.05);
  });

  it('hair the head holds up does not swing: only what hangs free of it, from where it leaves', () => {
    // Over the head for 10 cm (held up), then 20 cm hanging free.
    const n = 31, p = new Float32Array(n * 3), support = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (i <= 10) p[i * 3] = i * 0.01;
      else {
        p[i * 3] = 0.1;
        p[i * 3 + 1] = -(i - 10) * 0.01;
      }
      support[i] = i <= 10 ? 1 : 0;
    }
    const held = swingProfile(p, 0.03, 0, support), free = swingProfile(p, 0.03);
    // On the head: no turn at all while it is held; without the head's support it would go.
    expect(Math.max(...Array.from(held.turn).slice(0, 11))).toBe(0);
    expect(free.turn[8]).toBeGreaterThan(0.9);
    // The tip hangs from the point where the strand leaves the head.
    const tip = 30;
    expect(held.turn[tip]).toBeGreaterThan(0.95);
    expect(Math.hypot(held.arm[tip * 3], held.arm[tip * 3 + 1] + 0.2)).toBeLessThan(0.03);
    // A braid fixed to the scalp up to a point behaves the same from there on.
    const tail = swingProfile(p, 0.03, 10);
    expect(tail.turn[5]).toBe(0);
    expect(tail.arm[tip * 3 + 1]).toBeCloseTo(held.arm[tip * 3 + 1], 2);
  });

  it('the head holds hair up from below, until it is tipped far over', () => {
    expect(supportAt(0.004, 0.95)).toBeGreaterThan(0.95); // lying on top of the head
    expect(supportAt(0.004, 0)).toBe(0); // beside the head
    expect(supportAt(0.004, -0.6)).toBe(0); // under it
    expect(supportAt(0.06, 0.95)).toBe(0); // well clear of it
    expect(supportLost(0)).toBe(0);
    expect(supportLost((35 * Math.PI) / 180)).toBe(0);
    expect(supportLost(Math.PI / 2)).toBeGreaterThan(0.5);
    expect(supportLost(Math.PI)).toBe(1);
  });

  it('cards carry each vertex its swing, and ride on their strand as one piece', () => {
    const strip = atlasStrips()[0];
    const row = (y: number, turn: number): CardRow => ({
      p: [0, y, 0], t: [0, -1, 0], w: [1, 0, 0], n: [0, 0, 1], vn: [0, 0, 1], width: 0.01, v: 0.5, s: -y / 0.2,
      swing: turn > 0 ? { arm: [0, y, 0], turn, local: turn } : undefined,
    });
    const b = new CardBuilder();
    b.addCard([row(0, 0), row(-0.1, 0.8), row(-0.2, 1)], 2, 0, strip, 0.5, 0);
    const m = b.finish();
    expect(m.swing).toHaveLength(6 * 4);
    expect(m.held).toHaveLength(6 * 4);
    expect(m.ride).toHaveLength(6 * 4);
    // The root row is rigid; the others carry the row's arm (the same for both vertices) and turn.
    expect(Array.from(m.swing.slice(0, 8))).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    for (const v of [4, 5]) {
      expect((m.swing[v * 4 + 1] / 32767) * ARM_RANGE).toBeCloseTo(-0.2, 3);
      expect(m.swing[v * 4 + 3] / 32767).toBeCloseTo(1, 3);
      // With nothing said about the head's support, the held swing is the same.
      expect(m.held[v * 4 + 1]).toBe(m.swing[v * 4 + 1]);
    }
    // Each vertex sits half the card's width to one side of the strand's line.
    expect((m.ride[4 * 4] / 32767) * RIDE_RANGE).toBeCloseTo(-0.005, 4);
    expect((m.ride[5 * 4] / 32767) * RIDE_RANGE).toBeCloseTo(0.005, 4);
  });

  it('grown hair: box braids hang, a buzz cut and an afro hold, at every level of detail', { timeout: 120_000 }, () => {
    loadField();
    const most = (id: string) => {
      const hair = generateHair(resolveStyle(styleById(id)!), loadScalp());
      return hair.lods.map((l) => {
        let free = 0, held = 0;
        for (let v = 3; v < l.swing.length; v += 4) {
          free = Math.max(free, l.swing[v] / 32767);
          held = Math.max(held, l.held[v] / 32767);
        }
        return { free, held, vertices: l.swing.length / 4, positions: l.position.length / 3 };
      });
    };
    for (const l of most('box-braids')) {
      expect(l.vertices).toBe(l.positions);
      expect(l.free).toBeGreaterThan(0.9);
      // Their free lengths swing even while the head holds up what lies on it.
      expect(l.held).toBeGreaterThan(0.9);
    }
    for (const l of most('afro')) expect(l.free).toBeLessThan(0.05);
    for (const l of most('buzz-cut')) expect(l.free).toBe(0);
    // A crew cut is too short to move; curtains long enough to give a little.
    expect(most('crew-cut')[0].free).toBeLessThan(0.1);
    expect(most('curtains')[0].free).toBeGreaterThan(0.3);
  });
});
