// What the footbridges' ways up keep clear of (src/roads/footbridges.gen.ts): generated compound walls and gates stop
// either side of a stairs or a ramp where it comes down among them, and the satellite-traced shapes it runs through (most
// of them the stairs itself, seen from above) are not drawn. The sites as mapped: a bridge moved in the editor keeps its
// old place clear, as the pipeline's decks under it stay out (src/roads/structures.ts zones). Walls, gates and buildings
// Kobina changed or placed himself are left as he has them.
import { FOOTBRIDGE_SITES } from '../roads/footbridges.gen';

/** a stretch kept clear: its line and half its width (m) */
export interface ClearWay { ax: number; ay: number; bx: number; by: number; hw: number }

/** the low part of a way up, where a wall would stand in it: this share of its length from the foot (a deck 6.4 m up
 *  comes under 2.8 m there) */
const LOW = 0.45;
const ways: ClearWay[] = [], shapes: [number, number][] = [];
for (const s of FOOTBRIDGE_SITES) {
  const c = Math.cos(s.heading), n = Math.sin(s.heading);
  shapes.push(...s.clear);
  for (const w of s.ways) {
    const q = w.line.map(([u, v]) => [s.x + u * c - v * n, s.y + u * n + v * c]);
    let total = 0;
    for (let i = 1; i < q.length; i++) total += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
    // from the foot up, and 1.5 m of open ground before it
    let left = total * LOW;
    for (let i = q.length - 1; i > 0 && left > 0; i--) {
      const [fx, fy] = q[i], [tx, ty] = q[i - 1], d = Math.hypot(tx - fx, ty - fy);
      if (d < 0.01) continue;
      const ux = (tx - fx) / d, uy = (ty - fy) / d, m = Math.min(left, d), out = i === q.length - 1 ? 1.5 : 0;
      ways.push({ ax: fx - ux * out, ay: fy - uy * out, bx: fx + ux * m, by: fy + uy * m, hw: 2.1 });
      left -= d;
    }
  }
}

const NONE: ClearWay[] = [];
/** the ways up that come down in a chunk */
export function clearWaysIn([cx, cy]: [number, number], size: number): ClearWay[] {
  const h = size / 2 + 4;
  const out = ways.filter((w) => Math.min(w.ax, w.bx) < cx + h && Math.max(w.ax, w.bx) > cx - h && Math.min(w.ay, w.by) < cy + h && Math.max(w.ay, w.by) > cy - h);
  return out.length ? out : NONE;
}

/** the middles of the traced shapes not drawn in a box */
export const clearShapesIn = (x0: number, y0: number, x1: number, y1: number): [number, number][] => shapes.filter(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1);

export const onClearWay = (list: ClearWay[], x: number, y: number): boolean => list.some((w) => {
  const dx = w.bx - w.ax, dy = w.by - w.ay, l = Math.hypot(dx, dy) || 1, t = ((x - w.ax) * dx + (y - w.ay) * dy) / l;
  return t > 0 && t < l && Math.abs(((x - w.ax) * -dy + (y - w.ay) * dx) / l) < w.hw;
});

/** the part of a segment a clear way takes (fractions along it), or null */
export function clearSpan(w: ClearWay, ax: number, ay: number, bx: number, by: number): [number, number] | null {
  const dx = w.bx - w.ax, dy = w.by - w.ay, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
  let t0 = 0, t1 = 1;
  const clip = (a: number, b: number, lo: number, hi: number): boolean => {          // where a..b lies between lo and hi
    const d = b - a;
    if (Math.abs(d) < 1e-6) return a > lo && a < hi;
    const p = (lo - a) / d, q = (hi - a) / d;
    t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    return t1 > t0;
  };
  const along = (x: number, y: number) => (x - w.ax) * ux + (y - w.ay) * uy, across = (x: number, y: number) => (x - w.ax) * -uy + (y - w.ay) * ux;
  return clip(along(ax, ay), along(bx, by), 0, l) && clip(across(ax, ay), across(bx, by), -w.hw, w.hw) ? [t0, t1] : null;
}
