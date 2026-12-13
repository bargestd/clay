// Make's handles in the picture (Kobina, 25 Nov: "add gizmos where necessary for me to use in editing the shape of
// things (like collars) in 3 dimensions"). A handle is one or two of a recipe's lengths where they show on the garment
// as made, each with the way it moves the cloth: dragged, the value changes by the distance along that way over `per`
// (the metres the cloth moves a unit of the value: each of these lengths is used times the body's scale, so `per` is
// the scale; a collar's tip moves as its point length and its spread move it). Pure: the parts record theirs as they
// are made (parts.ts, where a collar's tip is known), the block's are found here from its openings and the landmarks.
import { add, dot, len, mul, sub, unit, type Body, type V3 } from './body';
import type { Built } from './mesh';
import { applies, blockSpec, paramsOf, type Recipe } from './recipe';
import { cuffHeight } from './parts';

/** what a handle changes: one of the recipe's parameters, or a field of one of its parts */
export type HandleTarget = { param: string } | { part: string; field: string };

export interface HandleAxis {
  target: HandleTarget;
  /** its name, as the Make section's control for it is named */
  label: string;
  /** the way the cloth moves as the value grows (unit) */
  dir: V3;
  /** metres the cloth moves a unit of the value */
  per: number;
  /** the value as made, and the range Make offers */
  value: number; min: number; max: number;
}

export interface MakeHandle {
  /** where it stands on the garment as made */
  at: V3;
  /** its colour: a length (green), a width (red), a height (blue), a collar's tip (yellow: its point and its spread) */
  kind: 'length' | 'width' | 'height' | 'tip';
  axes: HandleAxis[];
}

/** a block's own handles (its sleeves' length and width, a hem's length, a leg's, a waist's height) on its level as
 *  made, `b` the garment before its parts are merged (its openings its own; a sleeve already gathered into its cuff) */
export function blockHandles(r: Recipe, b: Built, B: Body): MakeHandle[] {
  const spec = blockSpec(r.block), p = paramsOf(r), s = B.scale, out: MakeHandle[] = [];
  const axis = (k: string, label: string, dir: V3): HandleAxis | null => {
    const ps = spec.params[k];
    if (!ps || ps.is || !applies(ps, r)) return null;
    return { target: { param: k }, label, dir: unit(dir), per: s, value: Number(p[k] ?? ps.default ?? 0), min: ps.min ?? 0, max: ps.max ?? 1 };
  };
  const put = (at: V3 | null, kind: MakeHandle['kind'], a: HandleAxis | null) => { if (at && a) out.push({ at, kind, axes: [a] }); };
  const at = (v: number): V3 => [b.pos[3 * v], b.pos[3 * v + 1], b.pos[3 * v + 2]];
  const loop = (name: string) => b.openings.find((o) => o.name === name)?.loop.map(at) ?? null;
  const centre = (L: V3[]) => mul(L.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / L.length);
  /** a loop's front: its point nearest the camera's usual view, in front of the middle (a hem's, a waist's) */
  const front = (L: V3[]) => {
    const near = L.filter((q) => Math.abs(q[0] - centre(L)[0]) < 0.03 * s);
    return (near.length ? near : L).reduce((m, q) => (q[2] > m[2] ? q : m));
  };
  /** the cloth's furthest `o` out in a slice across `ax` at c (a sleeve's outer side at a station down the arm) */
  const outerAt = (c: V3, ax: V3, o: V3): V3 | null => {
    let best: V3 | null = null, bd = -Infinity;
    for (let v = 0; v < b.pos.length / 3; v++) {
      const d = sub(at(v), c);
      if (Math.abs(dot(d, ax)) > 0.012 * s || len(d) > 0.25 * s) continue;
      const x = dot(d, o);
      if (x > bd) { bd = x; best = at(v); }
    }
    return best;
  };
  /** v with its part along `ax` taken off, unit */
  const across = (v: V3, ax: V3) => unit(sub(v, mul(ax, dot(v, ax))));
  const down: V3 = [0, -1, 0], up: V3 = [0, 1, 0];

  if (r.block === 'bodice') {
    const cuff = r.parts?.find((x) => x.kind === 'cuffs');
    for (const sd of ['L', 'R'] as const) {
      const L = loop(`cuff.${sd}`) ?? loop(`sleeve.${sd}`);
      if (!L) continue;
      const sg = sd === 'L' ? 1 : -1, tip = B.lm(`shoulderTip.${sd}`), el = B.lm(`elbow.${sd}`), wr = B.lm(`wrist.${sd}`);
      const c = centre(L), fore = dot(sub(c, el), sub(wr, el)) > 0, ax = unit(fore ? sub(wr, el) : sub(el, tip));
      const o = across([sg, 0, 0], ax);
      // (its length at its end's front; the end's width a little up from it, above its cuff)
      put(L.reduce((m, q) => (q[2] > m[2] ? q : m)), 'length', axis('sleeveLength', 'Sleeve length', ax));
      const upEnd = (cuff ? cuffHeight(cuff) + 0.03 : 0.015) * s;
      put(outerAt(sub(c, mul(ax, upEnd)), ax, o), 'width', axis('sleeveEnd', 'Sleeve end', o));
      const axU = unit(sub(el, tip));
      put(outerAt(mul(add(tip, el), 0.5), axU, across([sg, 0, 0], axU)), 'width', axis('sleeveWidth', 'Sleeve width', across([sg, 0, 0], axU)));
    }
    const hem = loop('hem');
    if (hem) put(front(hem), 'length', axis('hemLength', 'Hem length', down));
  } else if (r.block === 'trouser') {
    for (const sd of ['L', 'R'] as const) {
      const L = loop(`ankle.${sd}`) ?? loop(`leg.${sd}`);
      if (L) put(L.reduce((m, q) => (q[2] > m[2] ? q : m)), 'length', axis('legLength', 'Leg length', down));
    }
    const W = loop('waist');
    if (W) put(front(W), 'height', axis('waistHeight', 'Waist height', up));
    // (its waist's size at its left side: a girth, its side out by a 2π-th of it)
    const ws = axis('waistSize', 'Waist size', [1, 0, 0]);
    if (W && ws) put(W.reduce((m, q) => (q[0] > m[0] ? q : m)), 'width', { ...ws, per: s / (2 * Math.PI) });
  } else if (r.block === 'skirt' || r.block === 'dress') {
    const hem = loop('hem');
    if (hem) put(front(hem), 'length', axis('hemLength', 'Hem length', down));
    const W = loop('waist');
    if (W) put(front(W), 'height', axis('waistHeight', 'Waist height', up));
    // (a skirt's waist's size at its left side, as a trouser's; a dress's waist is a seam, not an opening: its sliders)
    const ws = axis('waistSize', 'Waist size', [1, 0, 0]);
    if (W && ws) put(W.reduce((m, q) => (q[0] > m[0] ? q : m)), 'width', { ...ws, per: s / (2 * Math.PI) });
  }
  return out;
}
