// Outlines' geometry (local metres, y north): a point in a ring, distances to a ring and a line, boxes, lengths, areas.
// Plain functions for the page and the place worker alike.

export type Pt = [number, number];

export function segDist(x: number, y: number, a: readonly number[], b: readonly number[]): number {
  const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / l2));
  return Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y);
}

/** whether a point is inside a ring */
export function inside(x: number, y: number, ring: readonly Pt[]): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** distance from a point to a ring's edge, negative inside */
export function ringDist(x: number, y: number, ring: readonly Pt[]): number {
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) d = Math.min(d, segDist(x, y, ring[i], ring[(i + 1) % ring.length]));
  return inside(x, y, ring) ? -d : d;
}

/** distance from a point to a line, and the distance along the line to the nearest point */
export function lineDist(x: number, y: number, q: readonly Pt[]): { d: number; s: number } {
  let best = { d: Infinity, s: 0 }, acc = 0;
  for (let i = 0; i + 1 < q.length; i++) {
    const a = q[i], b = q[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (l * l)));
    const d = Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y);
    if (d < best.d) best = { d, s: acc + t * l };
    acc += l;
  }
  return best;
}

export function bboxOf(q: readonly Pt[], pad: number): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of q) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
}

export function lengthOf(q: readonly Pt[]): number {
  let l = 0;
  for (let i = 1; i < q.length; i++) l += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
  return l;
}

export function areaOf(ring: readonly Pt[]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(a / 2);
}

/** a point inside a closed ring (its centroid when that is inside, else just in from its first corner), or along an
 *  open line (its middle point): where a body of water is, for its level */
export function pointIn(q: readonly Pt[], closed = true): Pt {
  if (!closed) return q[Math.floor(q.length / 2)];
  const cx = q.reduce((a, p) => a + p[0], 0) / q.length, cy = q.reduce((a, p) => a + p[1], 0) / q.length;
  if (inside(cx, cy, q)) return [cx, cy];
  for (const t of [0.02, 0.05, 0.1, 0.2, 0.4]) {
    const x = q[0][0] + (cx - q[0][0]) * t, y = q[0][1] + (cy - q[0][1]) * t;
    if (inside(x, y, q)) return [x, y];
  }
  return q[0];
}
