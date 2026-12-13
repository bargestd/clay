// Bespoke's hang (Phase 5, D2): the skirt, and the skirt of a dress under its bodice. Cloth that hangs from a support
// ring at the waist and doesn't follow the legs. Each ring is the hull of the body's section at its height (the torso,
// then both legs together), never narrower than the rings above it but by a tight cut's taper: a straight cut falls
// from the hips, the belly and the seat; a tight one (a dress's) comes in toward the legs no faster than TAPER. Below
// the hip line each ring is grown by the flare, the further below the more. Its seams are the four meridians (the left
// side, the front, the right side, the back), a panel between each two; a slit is a narrow V cut up one of them from
// the hem, its two edges and the hem one opening. The rows are tube rings: the push-out keeps them off the skin, and
// nothing smooths them.

import type { Body, V3 } from './body';
import { extents, hull2, offset2, resample, type V2 } from './tube';
import type { Sheet } from './mesh';

export type Slit = 'none' | 'left' | 'right' | 'front' | 'back';
/** a slit's V: its width at the hem (m, an adult's); none at its top */
export const SLIT_GAP = 0.03;
/** how much each ring is grown on each side per metre under the hip line, at flare 1 */
export const FLARE = 1;
/** a tight cut's ring comes in toward the legs by no more than this a metre down (a pencil's line from the seat) */
export const TAPER = 0.12;
/** a bodycon's (a stretch knit's, skin-tight): it comes in to the thighs as fast as they do from the seat, the cloth
 *  across between them (Kobina, 27 Nov: "add support for these styles to our mini skirts") */
export const BODYCON_TAPER = 0.6;
/** a slit's meridian: its quarter round the ring (0 the left side, 1 the front, 2 the right side, 3 the back) */
export const SLIT_QUARTER: Record<Exclude<Slit, 'none'>, number> = { left: 0, front: 1, right: 2, back: 3 };
const PI = Math.PI;

export interface HangSpec {
  /** the support ring's height, and (a dress) the ring its bodice made there: M ids round from the left side */
  top: { y: number; ids?: number[] };
  hemY: number;
  /** the hip line: the flare grows from it */
  hipY: number;
  /** points a ring, a multiple of four (a dress's its bodice's); else made from the rings' girth */
  M?: number;
  clear: number;
  /** the clearance at the support ring when nearer the skin (a waist taken in, `waistSize` under 0), blended back to
   *  `clear` by the hip line, the push-out holding the rings there (mesh.ts Sheet.close) */
  topClear?: number;
  /** each side's ease at the support ring, and from the hip line down (blended between) */
  easeTop: number;
  ease: number;
  flare: number;
  tight: boolean;
  /** a tight cut's taper, per metre down (TAPER's unless given: a bodycon's BODYCON_TAPER) */
  taper?: number;
  /** the height under which a given taper gives way to TAPER's: a long bodycon's crotch, where the thighs part
   *  (brought in round each leg below it, the cloth across the gap between them sagged and folded: a knee dress's back
   *  vent hung under its hem as a tab, a full one's back crumpled at the ankles); make.ts bodyconTaper */
  taperTo?: number;
  slit: Slit;
  /** the slit's top's height (none: the hem's) */
  slitY: number;
  /** the panels' UV islands from this one, and their names' stem */
  island: number;
  prefix: string;
  scale: number;
}

const perimeter = (h: V2[]) => h.reduce((s, q, i) => s + Math.hypot(h[(i + 1) % h.length][0] - q[0], h[(i + 1) % h.length][1] - q[1]), 0);

/** the hang's rings on the sheet, its four panels and its openings (the hem, and the waist when it has no bodice);
 *  { top, M, hem }: the support ring's ids, the ring's count and the hem's loop */
export function hang(S: Sheet, B: Body, o: HangSpec, h: number): { top: number[]; M: number; hem: number[] } {
  const s = o.scale;
  const zone = B.regionsOf(['torso', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R']);
  const sect = (y: number): V2[] => hull2(B.section([0, y, 0], [0, 1, 0], zone).map((q) => [q[0], q[2]] as V2));
  const y0 = o.top.y;
  const n = Math.max(1, Math.ceil((y0 - o.hemY) / h));
  const ys = Array.from({ length: n + 1 }, (_, k) => o.hemY + ((y0 - o.hemY) * k) / n);
  // the hull each ring holds, from the top down: the support's (a dress's bodice's ring brought back in by its
  // clearance and ease), then each height's section with what is above it, a tight cut's taper let in
  const tc = Math.min(o.clear, o.topClear ?? o.clear);
  /** the clearance at y: the support's, back to `clear` by the hip line */
  const clearAt = (y: number) => tc + (o.clear - tc) * Math.min(1, Math.max(0, (y0 - y) / Math.max(1e-3, y0 - o.hipY)));
  let C: V2[] = o.top.ids ? offset2(hull2(o.top.ids.map((v) => [S.P[v][0], S.P[v][2]] as V2)), -(tc + o.easeTop)) : sect(y0);
  const polys: V2[][] = [];
  for (let k = n; k >= 0; k--) {
    if (k < n) {
      const taper = o.taperTo !== undefined && ys[k + 1] <= o.taperTo ? TAPER : (o.taper ?? TAPER);
      const above = o.tight ? offset2(C, -taper * (ys[k + 1] - ys[k])) : C;
      C = hull2([...above, ...sect(ys[k])]);
    }
    const y = ys[k], t = Math.min(1, Math.max(0, (y0 - y) / Math.max(1e-3, y0 - o.hipY)));
    const grow = clearAt(y) + o.easeTop + (o.ease - o.easeTop) * t + o.flare * FLARE * Math.max(0, o.hipY - y);
    polys[k] = offset2(C, grow);
  }
  const M = o.M ?? 4 * Math.max(2, Math.round((perimeter(polys[0]) + perimeter(polys[n])) / 2 / (4 * h)));
  if (M % 4) throw new Error(`a hang's ring of ${M} points (not a multiple of four)`);
  // the slit: its meridian's index, and the row its top is on (the rows under it cut in two there)
  const js = o.slit === 'none' ? -1 : (SLIT_QUARTER[o.slit] * M) / 4;
  const kTop = js < 0 ? 0 : Math.min(n - 1, Math.max(1, Math.round(((o.slitY - o.hemY) / (y0 - o.hemY)) * n)));
  const G = SLIT_GAP * s;
  const ids: number[][] = [], dup: (number | undefined)[] = [];
  for (let k = 0; k <= n; k++) {
    if (k === n && o.top.ids) {
      if (o.top.ids.length !== M) throw new Error(`a dress's bodice ring of ${o.top.ids.length} points, its skirt's ${M}`);
      ids[k] = o.top.ids;
      continue;
    }
    const poly = polys[k], box = extents(poly), c: V2 = [0, (box.lo[1] + box.hi[1]) / 2], y = ys[k];
    const to3 = (q: V2): V3 => [q[0], y, q[1]];
    if (js >= 0 && k < kTop) {
      // the V: the meridian split in two, its edges apart by the gap's angle at the ring's radius there, a point each
      const phi = (SLIT_QUARTER[o.slit as Exclude<Slit, 'none'>] * PI) / 2;
      const r = Math.abs(js === 0 ? box.hi[0] : js === M / 2 ? box.lo[0] : js === M / 4 ? box.hi[1] - c[1] : box.lo[1] - c[1]);
      const d = Math.atan2((G * (kTop - k)) / kTop / 2, Math.max(0.02, r));
      const seq = resample(poly, c, [phi + d, phi + PI / 2, phi + PI, phi + 1.5 * PI, phi + 2 * PI - d], [M / 4, M / 4, M / 4, M / 4, 1], 1);
      const row: number[] = new Array(M);
      for (let i = 0; i < M; i++) row[(js + i) % M] = S.add(to3(seq[i]), false, zone);
      ids[k] = row;
      dup[k] = S.add(to3(seq[M]), false, zone);
    } else {
      ids[k] = resample(poly, c, [0, PI / 2, PI, 1.5 * PI], [M / 4, M / 4, M / 4, M / 4], 1).map((q) => S.add(to3(q), false, zone));
    }
    if (clearAt(y) < o.clear) { for (const v of ids[k]) S.close[v] = clearAt(y); if (dup[k] !== undefined) S.close[dup[k]!] = clearAt(y); }
  }
  // the panels: the front one from side seam to side seam (cut on the fold: no seam down its middle, Kobina's 26 Nov),
  // or two quarters when the slit is there; the back's two quarters, sewn up its middle. The one ending at a slit's
  // ends on its cut edge
  const quarters = js === M / 4 ? [['front.L', 0, 1], ['front.R', 1, 1]] : [['front', 0, 2]];
  for (const [name, q, span] of [...quarters, ['back.R', 2, 1], ['back.L', 3, 1]] as [string, number, number][]) {
    const j0 = (q * M) / 4, cols = (span * M) / 4;
    const grid = ids.map((row, k) => Array.from({ length: cols + 1 }, (_, i) => {
      const j = (j0 + i) % M;
      return i === cols && j === js && dup[k] !== undefined ? dup[k]! : row[j];
    }));
    S.panel(`${o.prefix}${name}`, grid, span === 2 ? M / 4 : 0, o.island + q);
  }
  // the hem: round from the slit's far edge to its near one, up the near edge to its top and down the far one
  let hem = ids[0];
  if (js >= 0) {
    hem = [...Array.from({ length: M }, (_, i) => ids[0][(js + i) % M]), ...Array.from({ length: kTop }, (_, k) => dup[k]!), ids[kTop][js], ...Array.from({ length: kTop - 1 }, (_, k) => ids[kTop - 1 - k][js])];
  }
  S.opening('hem', hem);
  if (!o.top.ids) S.opening('waist', ids[n]);
  return { top: ids[n], M, hem };
}
