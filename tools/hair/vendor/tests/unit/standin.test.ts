import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { applyBeardPreset, cloneFaceConfig, DEFAULT_FACE } from '../../src/head/face';
import { decodeHeadAsset } from '../../src/head/headAsset';
import { DEFAULT_SCALP, setScalpConfig } from '../../src/head/scalp';
import { generateHair } from '../../src/hair/generate';
import { resolveStyle } from '../../src/hair/settings';
import { styleById } from '../../src/hair/styles';
import { HairSystem, STAND_IN_FROM } from '../../src/render/HairSystem';
import { STAND_IN_SHARE } from '../../src/render/standIn';
import { readFileSync } from 'node:fs';
import { loadHead, loadScalp } from './helpers';

afterEach(() => setScalpConfig(DEFAULT_SCALP));

/** The renderer's hair, without a GPU: everything it builds is plain geometry. */
function system(styleId: string, beard?: string): HairSystem {
  const head = loadHead();
  const buf = readFileSync(new URL('../../public/assets/scalp.bin', import.meta.url));
  const patch = decodeHeadAsset(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const hair = new HairSystem(head, patch, new THREE.Texture(), new THREE.Texture());
  const face = cloneFaceConfig(DEFAULT_FACE);
  if (beard) applyBeardPreset(face, beard);
  hair.setFace(face);
  const style = resolveStyle(styleById(styleId)!);
  hair.setStyle(generateHair(style, loadScalp()));
  return hair;
}

const cardsOf = (g: THREE.BufferGeometry) => (g.getIndex()?.count ?? 0) / 3;

describe('cards that stand in for strands and coat layers', () => {
  it('short hair and a beard become cards: fewer and wider at each coarser level, in the same places', { timeout: 60_000 }, () => {
    const hair = system('buzz-cut', 'full');
    const whole = hair.stats;
    expect(whole.strands).toBeGreaterThan(100_000);
    expect(whole.cards).toBe(0);
    const { lods, body } = hair.exportStandIns();
    expect(body).toBeNull(); // a buzz cut has no mass of hair
    expect(lods).toHaveLength(4);
    // About one strand in twenty at full detail, and the share each level keeps.
    expect(lods[0].cards).toBeGreaterThan(whole.strands * STAND_IN_SHARE[0] * 0.6);
    expect(lods[0].cards).toBeLessThan(whole.strands * STAND_IN_SHARE[0] * 1.2);
    for (let i = 1; i < 4; i++) {
      expect(lods[i].cards).toBeLessThan(lods[i - 1].cards * 0.75);
      expect(lods[i].cards).toBeGreaterThan(0);
    }
    // Every card of a coarse level stands where a card of the finest does (it is one of them, made wider).
    const roots = (g: THREE.BufferGeometry) => {
      const p = g.getAttribute('position'), d = g.getAttribute('hData'), out = new Set<string>();
      // The middle of a card's first row is its root: two vertices a row, the first two of each card at root-to-tip 0.
      for (let v = 0; v + 1 < p.count; v += 2) {
        if (d.getX(v) > 0.001) continue;
        out.add([p.getX(v) + p.getX(v + 1), p.getY(v) + p.getY(v + 1), p.getZ(v) + p.getZ(v + 1)].map((x) => (x * 500).toFixed(1)).join());
      }
      return out;
    };
    const fine = roots(lods[0].geometry), coarse = roots(lods[3].geometry);
    expect(coarse.size).toBeGreaterThan(100);
    let shared = 0;
    for (const r of coarse) if (fine.has(r)) shared++;
    expect(shared / coarse.size).toBeGreaterThan(0.95);
    // The cards are on the head, where the hair is: the scalp above, the beard below the mouth.
    const p = lods[0].geometry.getAttribute('position');
    let top = 0, chin = 0;
    for (let v = 0; v < p.count; v++) {
      expect(Math.hypot(p.getX(v), p.getY(v), p.getZ(v))).toBeLessThan(0.2);
      if (p.getY(v) > 0.06) top++;
      if (p.getY(v) < -0.07 && p.getZ(v) > 0.03) chin++;
    }
    expect(top).toBeGreaterThan(500);
    expect(chin).toBeGreaterThan(500);
  });

  it('they are drawn in place of the strands where asked: from the coarsest level, at every level, or never', { timeout: 60_000 }, () => {
    const hair = system('buzz-cut', 'full');
    expect(hair.hairAs).toBe('auto');
    expect(hair.lodStats.map((l) => l.standIn)).toEqual([0, 1, 2, 3].map((i) => i >= STAND_IN_FROM));
    // Near: strands. At the coarsest level: cards, and no strands.
    hair.lodOverride = 0;
    expect(hair.stats.strands).toBeGreaterThan(0);
    expect(hair.standOpaque.visible).toBe(false);
    hair.lodOverride = 3;
    expect(hair.stats.strands).toBe(0);
    expect(hair.stats.cards).toBeGreaterThan(200);
    expect(hair.standBlend.visible).toBe(true);
    // Drawn as cards: at every level, the strands at none.
    hair.hairAs = 'cards';
    hair.lodOverride = 0;
    expect(hair.stats.strands).toBe(0);
    expect(hair.stats.cards).toBeGreaterThan(3000);
    expect(hair.strands.visible || hair.faceStrands.visible).toBe(false);
    expect(hair.lodStats.every((l) => l.standIn && l.strands === 0 && l.cards > 0)).toBe(true);
    const cardTris = hair.lodStats.map((l) => l.cardTriangles);
    expect(cardTris[1]).toBeLessThan(cardTris[0]);
    expect(cardTris[3]).toBeLessThan(cardTris[2]);
    // Drawn as strands: no cards anywhere (and, as before, nothing but the skin's painted hair at the coarsest level).
    hair.hairAs = 'strands';
    expect(hair.lodStats.some((l) => l.standIn)).toBe(false);
    hair.lodOverride = 3;
    expect(hair.stats.cards).toBe(0);
    expect(hair.standBlend.visible).toBe(false);
    // The cards view shows the cards whatever is drawn in the finished picture.
    hair.lodOverride = 0;
    hair.debug = 8;
    expect(hair.stats.cards).toBeGreaterThan(3000);
    expect(hair.strands.visible).toBe(false);
  });

  it('an afro gets coil cards over its body, and a beard of its own colour keeps it', { timeout: 60_000 }, () => {
    const hair = system('afro');
    const { lods, body } = hair.exportStandIns();
    expect(body).not.toBeNull();
    expect(cardsOf(body!)).toBeGreaterThan(1000);
    expect(lods[0].cards).toBeGreaterThan(1500);
    expect(lods[3].cards).toBeLessThan(lods[0].cards * 0.3);
    // Coil cards are marked as such (they are cut out and blended, as the hair's own cards are): no colour of their own.
    const tint = lods[0].geometry.getAttribute('hTint');
    let coil = 0;
    for (let v = 0; v < tint.count; v++) if (tint.getW(v) < 0.25) coil++;
    expect(coil).toBeGreaterThan(tint.count * 0.5);
    // They lie on the body: above the scalp, not inside the head.
    const p = lods[0].geometry.getAttribute('position');
    let high = 0;
    for (let v = 0; v < p.count; v++) if (p.getY(v) > 0.11) high++;
    expect(high).toBeGreaterThan(100);

    // A grey beard on dark hair: its cards carry the beard's colour.
    const face = cloneFaceConfig(DEFAULT_FACE);
    applyBeardPreset(face, 'full');
    face.beard.color = { melanin: 0.15, redness: 0.1, grey: 0.6 };
    hair.setFace(face);
    const own = hair.exportStandIns().lods[0].geometry.getAttribute('hTint');
    let coloured = 0;
    for (let v = 0; v < own.count; v++) if (own.getW(v) > 0.75 && own.getX(v) > 0.3) coloured++;
    expect(coloured).toBeGreaterThan(1000);
  });
  it('the hair swings to where gravity pulls and settles there; upright, it is exactly as grown', { timeout: 60_000 }, () => {
    const hair = system('box-braids');
    const swing = (hair as unknown as { swing: Record<string, { value: THREE.Vector4 & number }> }).swing;
    // Upright: no turn at all (the shaders skip the swing).
    hair.settle();
    expect(hair.moving).toBe(false);
    expect(swing.uSwing.value.w).toBe(0);
    expect(swing.uSwingFree.value).toBe(0);
    // The head on its side (its left ear down): "down" is along the head's +x.
    hair.down.set(1, 0, 0);
    expect(hair.moving).toBe(true);
    hair.settle();
    expect(hair.moving).toBe(false);
    expect(swing.uSwing.value.w).toBeCloseTo(Math.PI / 2, 5);
    // (0, −1, 0) turned a quarter turn about this axis is +x.
    expect(swing.uSwing.value.z).toBeCloseTo(1, 5);
    expect(swing.uSwingFree.value).toBeGreaterThan(0.5);
    // Hair that does not answer to gravity goes back to how it was grown, whatever the pose.
    hair.gravityEnabled = false;
    expect(hair.moving).toBe(true);
    hair.settle();
    expect(swing.uSwing.value.w).toBe(0);
    // The hair's own cards carry their swing to the GPU.
    const g = hair.hairOpaque.geometry;
    for (const name of ['hSwing', 'hHeld', 'hRide', 'hRest']) expect(g.getAttribute(name).count).toBe(g.getAttribute('position').count);
  });

  it('the head turns on the shoulders: loose hair trails the turn and comes round; hair on the shoulders says so', { timeout: 60_000 }, () => {
    const hair = system('box-braids');
    const turn = (hair as unknown as { swing: Record<string, { value: THREE.Vector2 }> }).swing.uTurn.value;
    const step = (hair as unknown as { swingTo(time: number): void }).swingTo.bind(hair);
    hair.settle();
    expect(turn.x).toBe(0);
    expect(turn.y).toBe(0);
    // The head looks over its left shoulder, at once: the hair has not followed yet.
    hair.turn = Math.PI / 3;
    expect(hair.moving).toBe(true);
    step(0);
    step(0.02);
    expect(turn.x).toBeCloseTo(Math.PI / 3, 6);
    expect(turn.y).toBeGreaterThan(0.8);
    // It swings round, a little past, and settles: the trail is gone and nothing moves.
    let past = 0;
    for (let t = 0.04; t < 3; t += 0.02) {
      step(t);
      past = Math.min(past, turn.y);
    }
    expect(past).toBeLessThan(-0.02);
    expect(turn.y).toBe(0);
    expect(hair.moving).toBe(false);
    // A turn about the neck leaves gravity alone.
    expect((hair as unknown as { swing: Record<string, { value: THREE.Vector4 }> }).swing.uSwing.value.w).toBe(0);
    // Put where it ends up at once (a still picture): no trail.
    hair.turn = -1;
    hair.settle();
    expect(turn.x).toBe(-1);
    expect(turn.y).toBe(0);
    // Hair that does not answer to gravity has no weight to be left behind with.
    hair.gravityEnabled = false;
    hair.turn = 0.5;
    step(3.02);
    expect(turn.x).toBe(0.5);
    expect(turn.y).toBe(0);
    // The braids that lie on the shoulders are marked as staying on them; the hair on the head is not.
    const g = hair.hairOpaque.geometry, rest = g.getAttribute('hRest'), pos = g.getAttribute('position');
    let staying = 0, onHead = 0;
    for (let v = 0; v < rest.count; v++) {
      if (rest.getX(v) > 0.9) staying++;
      if (pos.getY(v) > 0) onHead = Math.max(onHead, rest.getX(v));
    }
    expect(staying).toBeGreaterThan(rest.count * 0.15);
    expect(onHead).toBeLessThan(0.05);
  });
});
