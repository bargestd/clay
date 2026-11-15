// Lines and outlines cut to a block (worker-safe). What the editor draws or merges is one record however many blocks it
// crosses (src/editor/merge.ts; Kobina, 5 Nov 2026: "stored in our data as one entity instance"), and every block it
// crosses builds its own part of it (src/gen/worldEdits.ts blockEditsOf, src/gen/roads.ts, src/gen/walls.ts): so the
// street detail of the block the camera is in has it, whichever block keeps the record, and no part is built twice.

/** x0, y0, x1, y1 */
export type Rect = readonly [number, number, number, number];

/** a piece of a line inside a rect: its points, how far along the whole line it starts (m), and whether its first and
 *  last points are the line's own ends (not a cut at the rect's edge: a kerb or a drain is capped only there) */
export interface LinePiece { pts: [number, number][]; along0: number; start: boolean; end: boolean }

/** whether the box of points lies inside the rect (nothing to cut) */
function within(pts: readonly (readonly [number, number])[], r: Rect): boolean {
  for (const [x, y] of pts) if (x < r[0] || x > r[2] || y < r[1] || y > r[3]) return false;
  return true;
}

/** whether the points' box meets the rect */
export function boxMeets(pts: readonly (readonly [number, number])[], r: Rect): boolean {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 >= r[0] && x0 <= r[2] && y1 >= r[1] && y0 <= r[3];
}

/**
 * Where an open line is broken (Kobina, 6 Nov 2026: a kerb, wall or drain may be one entity in several parts, "a path
 * has 2 or more disconnected parts"): a node listed has no run on to the next one. Ascending, each from 0 to the
 * line's node count - 2; none (or empty): the line runs through every node. Each part has two nodes at least.
 */
export type Gaps = readonly number[];

/** a line's parts: the first and last node of each run between its gaps (one run, the whole line, with none) */
export function runsOf(n: number, gaps?: Gaps | null): [number, number][] {
  if (!gaps?.length) return n ? [[0, n - 1]] : [];
  const out: [number, number][] = [];
  let from = 0;
  for (const k of gaps) {
    if (k < from || k >= n - 1) continue;
    out.push([from, k]);
    from = k + 1;
  }
  out.push([from, n - 1]);
  return out;
}

/** the parts of a polyline inside a rect (Liang-Barsky on each segment, joined while they run on); with `gaps`, each
 *  part of the line clipped on its own (its ends are the line's own, capped; how far along it is counts the gaps) */
export function clipLine(pts: readonly (readonly [number, number])[], r: Rect, gaps?: Gaps | null): LinePiece[] {
  if (pts.length < 2) return [];
  if (gaps?.length) {
    const out: LinePiece[] = [];
    let along = 0, at = 0;
    for (const [a, b] of runsOf(pts.length, gaps)) {
      for (; at < a; at++) along += Math.hypot(pts[at + 1][0] - pts[at][0], pts[at + 1][1] - pts[at][1]);
      if (b > a) for (const p of clipLine(pts.slice(a, b + 1), r)) out.push({ ...p, along0: p.along0 + along });
    }
    return out;
  }
  if (within(pts, r)) return [{ pts: pts.map(([x, y]) => [x, y]), along0: 0, start: true, end: true }];
  const out: LinePiece[] = [];
  let cur: LinePiece | null = null, along = 0;
  const last = pts.length - 2;
  for (let s = 0; s + 1 < pts.length; s++) {
    const [ax, ay] = pts[s], [bx, by] = pts[s + 1], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let t0 = 0, t1 = 1;
    const edge = (p: number, q: number): boolean => {
      if (Math.abs(p) < 1e-12) return q >= 0;
      const t = q / p;
      if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
      return true;
    };
    const keep = edge(-dx, ax - r[0]) && edge(dx, r[2] - ax) && edge(-dy, ay - r[1]) && edge(dy, r[3] - ay) && t1 - t0 > 1e-9;
    if (!keep) { if (cur) { out.push(cur); cur = null; } along += len; continue; }
    const p0: [number, number] = [ax + dx * t0, ay + dy * t0], p1: [number, number] = [ax + dx * t1, ay + dy * t1];
    if (!cur || t0 > 1e-9) {
      if (cur) out.push(cur);
      cur = { pts: [p0], along0: along + len * t0, start: s === 0 && t0 <= 1e-9, end: false };
    }
    cur.pts.push(p1);
    if (t1 < 1 - 1e-9) { out.push(cur); cur = null; }
    else if (s === last) { cur.end = true; out.push(cur); cur = null; }
    along += len;
  }
  if (cur) out.push(cur);
  return out.filter((p) => p.pts.length >= 2);
}

/** a ring cut to a rect (Sutherland-Hodgman: the rect is convex, so one pass an edge); [] when nothing of it is inside */
function clipRing(ring: readonly (readonly [number, number])[], r: Rect): [number, number][] {
  let q: [number, number][] = ring.map(([x, y]) => [x, y]);
  const sides: [(p: readonly number[]) => number, number, number][] = [
    [(p) => p[0] - r[0], 0, r[0]], [(p) => r[2] - p[0], 0, r[2]], [(p) => p[1] - r[1], 1, r[1]], [(p) => r[3] - p[1], 1, r[3]]];
  for (const [inside, axis, at] of sides) {
    if (!q.length) break;
    const out: [number, number][] = [];
    for (let i = 0; i < q.length; i++) {
      const a = q[i], b = q[(i + 1) % q.length], da = inside(a), db = inside(b);
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db), p: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        p[axis] = at;
        out.push(p);
      }
    }
    q = out;
  }
  return q.length >= 3 ? q : [];
}

/** an outline (the outer ring, then its holes) cut to a rect: [] when its outer ring has nothing inside */
export function clipRings(rings: readonly (readonly (readonly [number, number])[])[], r: Rect): [number, number][][] {
  if (!rings.length) return [];
  if (within(rings[0], r)) return rings.map((g) => g.map(([x, y]) => [x, y] as [number, number]));
  const outer = clipRing(rings[0], r);
  if (!outer.length) return [];
  const out = [outer];
  for (let i = 1; i < rings.length; i++) { const h = clipRing(rings[i], r); if (h.length) out.push(h); }
  return out;
}
