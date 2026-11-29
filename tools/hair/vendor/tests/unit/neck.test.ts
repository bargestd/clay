import { describe, expect, it } from 'vitest';
import { CardBuilder, type CardRow } from '../../src/hair/cards';
import { atlasStrips } from '../../src/hair/atlas';
import { generateHair } from '../../src/hair/generate';
import { resolveStyle } from '../../src/hair/settings';
import { styleById } from '../../src/hair/styles';
import { restAt, shoulderShare } from '../../src/hair/swing';
import { NECK, neckShare, skinAfterTurn, turnAboutNeck } from '../../src/head/neck';
import { loadField, loadHead, loadScalp } from './helpers';

describe('the neck: the head turns on the shoulders', () => {
  it('the head keeps its place, the shoulders turn, and the neck twists between them', () => {
    const head = loadHead().positions;
    const scalp = loadScalp();
    // Everywhere hair grows on the head goes with the head (roots do not slide on the skin).
    let most = 0;
    for (let i = 0; i < scalp.points.length; i += 3) most = Math.max(most, neckShare([scalp.points[i], scalp.points[i + 1], scalp.points[i + 2]]));
    expect(most).toBe(0);
    let face = 0, chin = 0, low = 0, between = 0;
    for (let i = 0; i < head.length; i += 3) {
      const p = [head[i], head[i + 1], head[i + 2]], w = neckShare(p);
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThanOrEqual(1);
      // The face, the ears and the chin are the head's...
      if (p[1] > -0.05) face = Math.max(face, w);
      if (p[2] > 0.045 && p[1] > -0.12) chin = Math.max(chin, w);
      // ...the shoulders and the chest are not...
      if (p[1] < -0.16) low = Math.max(low, 1 - w);
      // ...and there is neck between them.
      if (w > 0.1 && w < 0.9) between++;
    }
    expect(face).toBe(0);
    expect(chin).toBe(0);
    expect(low).toBe(0);
    expect(between).toBeGreaterThan(500);
  });

  it('skin turns about the neck by its share, and nothing turns when the head faces forward', () => {
    const turn = (60 * Math.PI) / 180;
    // A point of the scalp stays; a point of a shoulder goes round the neck's axis the other way.
    expect(skinAfterTurn([0.05, 0.06, 0.02], turn)).toEqual([0.05, 0.06, 0.02]);
    const shoulder: [number, number, number] = [0.1, -0.17, -0.06];
    const after = skinAfterTurn(shoulder, turn);
    expect(after).toEqual(turnAboutNeck(shoulder, -turn));
    expect(after[1]).toBe(shoulder[1]);
    // (The same distance from the axis.)
    const r = (p: number[]) => Math.hypot(p[0] - NECK.axis[0], p[2] - NECK.axis[1]);
    expect(r(after)).toBeCloseTo(r(shoulder), 9);
    // Anticlockwise seen from above: the face (+z) goes to the head's left (+x).
    const nose = turnAboutNeck([0, 0, 0.1], Math.PI / 2);
    expect(nose[0]).toBeGreaterThan(0.1);
    expect(nose[2]).toBeCloseTo(NECK.axis[1], 9);
    expect(skinAfterTurn(shoulder, 0)).toEqual(shoulder);
  });

  it('hair rests on what is under it, on the shoulders', () => {
    expect(restAt(0.005, 0.9, 1)).toBeGreaterThan(0.95); // lying on a shoulder
    expect(restAt(0.005, 0.9, 0)).toBe(0); // lying on the head
    expect(restAt(0.005, 0, 1)).toBe(0); // against an upright surface: it slides
    expect(restAt(0.1, 0.9, 1)).toBe(0); // hanging clear
  });

  it('a strand stays on the shoulders from where it comes to rest, and goes over smoothly from the head', () => {
    // 5 cm on the head, 15 cm hanging, then lying on a shoulder for 10 cm: 5 mm between points.
    const n = 61, p = new Float32Array(n * 3), resting = new Float32Array(n), onHead = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      p[i * 3 + 1] = -0.005 * i;
      onHead[i] = i <= 10 ? 1 : 0;
      resting[i] = i >= 40 ? 1 : 0;
    }
    const share = shoulderShare(p, resting, onHead);
    // With the head where it lies on it; with the shoulders from where it rests on them, and on to its end.
    for (let i = 0; i <= 10; i++) expect(share[i]).toBe(0);
    for (let i = 40; i < n; i++) expect(share[i]).toBe(1);
    // Between, it goes over without a step.
    for (let i = 11; i <= 40; i++) {
      expect(share[i]).toBeGreaterThanOrEqual(share[i - 1]);
      expect(share[i] - share[i - 1]).toBeLessThan(0.08);
    }
    expect(share[25]).toBeGreaterThan(0.3);
    expect(share[25]).toBeLessThan(0.7);

    // What hangs below where it rests hangs from there: it stays, even where it no longer touches.
    const leaves = resting.slice();
    for (let i = 50; i < n; i++) leaves[i] = 0;
    expect(shoulderShare(p, leaves, onHead)[n - 1]).toBe(1);
    // A strand that rests lightly stays that much.
    expect(shoulderShare(p, resting.map((r) => r * 0.4), onHead)[n - 1]).toBeCloseTo(0.4, 6);
    // A strand that never comes to rest goes with the head.
    expect(Math.max(...shoulderShare(p, new Float32Array(n), onHead))).toBe(0);
    // One that comes to rest right where it leaves the head still takes a hand's breadth to go over (no kink).
    const short = new Float32Array(n);
    for (let i = 12; i < n; i++) short[i] = 1;
    const over = shoulderShare(p, short, onHead);
    expect(over[12]).toBe(1);
    expect(over[2]).toBeGreaterThan(0);
    for (let i = 1; i <= 12; i++) expect(over[i] - over[i - 1]).toBeLessThan(0.15);
    // Nothing before the first point that is free to move (a braid is fixed to the scalp up to there).
    expect(shoulderShare(p, short, onHead, 8)[7]).toBe(0);
  });

  it('cards carry each vertex its share', () => {
    const strip = atlasStrips()[0];
    const row = (y: number, rest?: number): CardRow => ({ p: [0, y, 0], t: [0, -1, 0], w: [1, 0, 0], n: [0, 0, 1], vn: [0, 0, 1], width: 0.01, v: 0.5, s: -y / 0.2, rest });
    const b = new CardBuilder();
    b.addCard([row(0), row(-0.1, 0.5), row(-0.2, 1)], 2, 0, strip, 0.5, 0);
    const m = b.finish();
    expect(Array.from(m.rest)).toEqual([0, 0, 128, 128, 255, 255]);
  });

  it('grown hair: long braids and locs rest on the shoulders, short and stiff hair goes with the head', { timeout: 180_000 }, () => {
    loadField();
    const scalp = loadScalp();
    const shares = (id: string) => {
      const l = generateHair(resolveStyle(styleById(id)!), scalp).lods[0];
      expect(l.rest).toHaveLength(l.position.length / 3);
      let resting = 0, onHead = 0, low = 0;
      for (let v = 0; v < l.rest.length; v++) {
        const y = l.position[v * 3 + 1], r = l.rest[v] / 255;
        if (r > 0.9) resting++;
        // Nothing above the ears is held by the shoulders.
        if (y > 0) onHead = Math.max(onHead, r);
        if (y < -0.2) low++;
      }
      return { resting, onHead, low, count: l.rest.length };
    };
    for (const id of ['box-braids', 'long-locs', 'long-straight-centre']) {
      const s = shares(id);
      expect(s.resting, id).toBeGreaterThan(s.count * 0.15);
      expect(s.onHead, id).toBeLessThan(0.05);
    }
    // A tail hangs clear of the back: most of it swings round with the head.
    const tail = shares('long-ponytail');
    expect(tail.low).toBeGreaterThan(500);
    expect(tail.resting).toBeLessThan(tail.count * 0.3);
    for (const id of ['crew-cut', 'afro', 'afro-big', 'short-ponytail']) expect(shares(id).resting, id).toBe(0);
  });
});
