// A path in parts (Kobina, 6 Nov 2026): a kerb, wall or drain is one entity whose line may be broken into parts, "a path
// has 2 or more disconnected parts". The line is its nodes in order and its gaps (src/gen/clip.ts Gaps: a node listed
// has no run on to the next); every part has two nodes at least. What the node tools do to such a line, kept here in
// one place, pure (no store, no scene): src/editor/draw.ts runs them on the path being edited, src/editor/merge.ts on
// the lines it joins, the modules on their own rows.
//   Break apart   a node becomes two, the line parted between them (each end drawn back a little along its own side,
//                 so the break shows and either end can be picked)
//   Join          two ends: either side of a gap (closed; ends left by a Break apart become one node again), a line's
//                 start and end (a loop), or the ends of two parts (one part)
//   Break away    a part whose two end nodes are picked becomes an entity of its own
//   Delete this stretch   the run between two nodes taken out: a gap there
import type { Pt } from '../gen/place/geom';
import { runsOf, type Gaps } from '../gen/clip';

export type { Gaps };
/** a line and where it is broken */
export interface Path { q: Pt[]; gaps: number[] }

const copy = (q: readonly (readonly [number, number])[]): Pt[] => q.map(([x, y]) => [x, y] as Pt);
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** each end of a Break apart drawn back this far along its own side (m), a quarter of that side at most */
export const BREAK_PULL = 0.2;
/** two ends this near (m) are made one node by Join (as a Break apart left them), not joined by a run */
export const JOIN_WELD = 2 * BREAK_PULL + 0.05;

/** a line's parts, each its own nodes */
export function partsOf(q: readonly Pt[], gaps?: Gaps | null): Pt[][] {
  return runsOf(q.length, gaps).map(([a, b]) => copy(q.slice(a, b + 1)));
}

/** parts made one line again, a gap between each and the next; a part of fewer than two nodes is left out */
export function fromParts(parts: readonly (readonly Pt[])[]): Path {
  const q: Pt[] = [], gaps: number[] = [];
  for (const p of parts) {
    if (p.length < 2) continue;
    if (q.length) gaps.push(q.length - 1);
    q.push(...copy(p));
  }
  return { q, gaps };
}

/** a line's gaps as kept: ascending, each inside the line, every part two nodes at least (nodes left alone dropped) */
export const tidy = (q: readonly Pt[], gaps: readonly number[]): Path =>
  fromParts(partsOf(q, [...new Set(gaps)].filter((k) => k >= 0 && k < q.length - 1).sort((a, b) => a - b)));

/** the part node k is in: its first and last node */
export function partOf(n: number, gaps: Gaps, k: number): [number, number] {
  for (const r of runsOf(n, gaps)) if (k >= r[0] && k <= r[1]) return r;
  return [0, n - 1];
}

/** whether node k is an end of its part (the line's own ends, and the nodes either side of a gap) */
export const isEnd = (n: number, gaps: Gaps, k: number): boolean => k === 0 || k === n - 1 || gaps.includes(k) || gaps.includes(k - 1);

/** whether the run from node k to node k + 1 is there (not a gap) */
export const runs = (n: number, gaps: Gaps, k: number): boolean => k >= 0 && k < n - 1 && !gaps.includes(k);

/** a node put in on the run from node k to node k + 1 */
export function insertNode(p: Path, k: number, at: Pt): Path {
  return { q: [...copy(p.q.slice(0, k + 1)), [at[0], at[1]], ...copy(p.q.slice(k + 1))], gaps: p.gaps.map((g) => (g > k ? g + 1 : g)) };
}

/** nodes taken out, each part closing up over them (a part left with one node goes; a loop's shared corner taken out,
 *  the loop closes again over the corners either side of it) */
export function removeNodes(p: Path, which: ReadonlySet<number>): Path {
  return fromParts(runsOf(p.q.length, p.gaps).map(([a, b]) => {
    const loop = b - a >= 2 && dist(p.q[a], p.q[b]) < 0.01, corner = loop && (which.has(a) || which.has(b));
    const out: Pt[] = [];
    for (let i = a; i <= b; i++) if (!which.has(i) && !(corner && (i === a || i === b))) out.push([p.q[i][0], p.q[i][1]]);
    if (corner && out.length >= 3) out.push([out[0][0], out[0][1]]);
    return out;
  }));
}

/** node `n` drawn back towards `to` by BREAK_PULL, a quarter of the way at most */
function pull(n: Pt, to: Pt): Pt {
  const dx = to[0] - n[0], dy = to[1] - n[1], l = Math.hypot(dx, dy);
  if (l < 1e-6) return [n[0], n[1]];
  const d = Math.min(BREAK_PULL, l * 0.25);
  return [+(n[0] + (dx / l) * d).toFixed(2), +(n[1] + (dy / l) * d).toFixed(2)];
}

/** the nodes of `at` a Break apart can part the line at: those between the ends of their part, and a loop's shared
 *  corner (either of its two nodes: the loop opens there) */
export const breakable = (p: Path, at: Iterable<number>): number[] =>
  [...new Set(at)].filter((k) => !isEnd(p.q.length, p.gaps, k) || loopPartner(p, k) >= 0).sort((a, b) => a - b);

/** the line broken apart at nodes `at` (each between the ends of its part, or a loop's shared corner): each becomes
 *  two ends, the line parted between them (a loop opened at its corner) */
export function breakAt(p: Path, at: Iterable<number>): Path {
  const ok = breakable(p, at), parts: Pt[][] = [];
  const corner = new Set(ok.filter((k) => loopPartner(p, k) >= 0)), cut = new Set(ok.filter((k) => loopPartner(p, k) < 0));
  for (const [a, b] of runsOf(p.q.length, p.gaps)) {
    const q = copy(p.q.slice(a, b + 1));
    // (a loop opened at its shared corner: its two nodes drawn apart, each along its own side)
    if (corner.has(a) || corner.has(b)) { q[0] = pull(p.q[a], p.q[a + 1]); q[q.length - 1] = pull(p.q[b], p.q[b - 1]); }
    let cur: Pt[] = [q[0]];
    for (let i = 1; i < q.length; i++) {
      if (i < q.length - 1 && cut.has(a + i)) {
        cur.push(pull(q[i], q[i - 1]));
        parts.push(cur);
        cur = [pull(q[i], q[i + 1])];
      } else cur.push(q[i]);
    }
    parts.push(cur);
  }
  return fromParts(parts);
}

/** the gaps two picked nodes are either side of (k and k + 1 both picked, k a gap) */
export const gapsBetween = (p: Path, picked: ReadonlySet<number>): number[] => p.gaps.filter((k) => picked.has(k) && picked.has(k + 1));

/** where the lines through a -> b and d -> c meet (null: they run side by side) */
function meet(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - d[0], vy = c[1] - d[1], den = ux * vy - uy * vx;
  if (Math.abs(den) < 1e-9 * (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1)) return null;
  const t = ((d[0] - a[0]) * vy - (d[1] - a[1]) * vx) / den;
  return [a[0] + ux * t, a[1] + uy * t];
}

/** the gaps `ks` closed: the line runs on across each. Two ends within JOIN_WELD become one node: where their parts'
 *  sides meet, which is where the node was that a Break apart parted (on a straight run, halfway between them) */
export function joinAt(p: Path, ks: Iterable<number>): Path {
  const shut = new Set([...ks].filter((k) => p.gaps.includes(k)));
  if (!shut.size) return { q: copy(p.q), gaps: [...p.gaps] };
  let q = copy(p.q), gaps = p.gaps.filter((g) => !shut.has(g));
  for (const k of [...shut].sort((a, b) => b - a)) {
    const A = q[k], B = q[k + 1];
    if (dist(A, B) > JOIN_WELD) continue;
    // (the node before A on A's part, and after B on B's)
    const before = k > 0 && !gaps.includes(k - 1) ? q[k - 1] : null, after = k + 2 < q.length && !gaps.includes(k + 1) ? q[k + 2] : null;
    q.splice(k, 2, weldAt(before, A, B, after));
    gaps = gaps.map((g) => (g > k ? g - 1 : g));
  }
  return tidy(q, gaps);
}

/** whether a part closes on itself (its last node on its first, within a centimetre): a loop */
export const closesOn = (q: readonly Pt[]): boolean => q.length > 2 && dist(q[0], q[q.length - 1]) < 0.01;

/** where two ends become one node: where the sides they end meet (`before` A and B `after`), when that is within
 *  JOIN_WELD of halfway between them (as a Break apart left them), else halfway */
function weldAt(before: Pt | null, A: Pt, B: Pt, after: Pt | null): Pt {
  const mid: Pt = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const m = before && after ? meet(before, A, B, after) : null;
  const at = m && dist(m, mid) <= JOIN_WELD ? m : mid;
  return [+at[0].toFixed(2), +at[1].toFixed(2)];
}

/**
 * Two picked nodes, each an end of the line or of one of its parts, joined (Kobina, 6 Nov 2026: "2 disconnected but
 * contiguous node[s]": a compound wall's two ends a step apart, the two sides of a gap): the start and the end of one
 * part close it into a loop (its start repeated at its end); the ends of two parts make them one part, the one ending
 * at its picked node running on into the one starting at its picked node (a part turned round where that needs it;
 * `directed`, a kerb's road on its left: never, refused instead). Ends within JOIN_WELD become one node where their
 * sides meet, farther ones are joined by a straight run. The reason when they cannot be.
 */
export function joinEnds(p: Path, a: number, b: number, directed = false): Path | { error: string } {
  if (a === b) return { error: 'Pick two nodes to join' };
  const runs = runsOf(p.q.length, p.gaps), find = (k: number) => runs.findIndex(([s, e]) => k >= s && k <= e);
  const ra = find(a), rb = find(b);
  const endOf = (r: number, k: number): 'start' | 'end' | null => (k === runs[r][0] ? 'start' : k === runs[r][1] ? 'end' : null);
  const ea = endOf(ra, a), eb = endOf(rb, b);
  if (!ea || !eb) return { error: `Join joins ends: node ${(!ea ? a : b) + 1} has a run on either side of it` };
  const parts = partsOf(p.q, p.gaps);
  if (ra === rb) {
    // (its start and its end: a loop)
    const q = parts[ra];
    if (q.length < 3) return { error: 'Two nodes cannot close into a loop' };
    if (closesOn(q)) return { error: 'It closes on itself already' };
    const A = q[q.length - 1], B = q[0];
    if (dist(A, B) <= JOIN_WELD) { const m = weldAt(q[q.length - 2], A, B, q[1]); q[0] = m; q[q.length - 1] = [m[0], m[1]]; }
    else q.push([B[0], B[1]]);
    return fromParts(parts);
  }
  // (the part ending at its picked node first, the one starting at its picked node after it; turned round as few times
  // as it can be, a directed line not at all)
  const turns = (fe: 'start' | 'end', se: 'start' | 'end') => (fe === 'start' ? 1 : 0) + (se === 'end' ? 1 : 0);
  let [first, fe, second, se] = [ra, ea, rb, eb] as [number, 'start' | 'end', number, 'start' | 'end'];
  if (turns(eb, ea) < turns(ea, eb)) [first, fe, second, se] = [rb, eb, ra, ea];
  if (directed && turns(fe, se) > 0) return { error: 'These run opposite ways (their road on different sides): turn one round first' };
  const P = fe === 'start' ? [...parts[first]].reverse() : parts[first], Q = se === 'end' ? [...parts[second]].reverse() : parts[second];
  const A = P[P.length - 1], B = Q[0];
  const merged = dist(A, B) <= JOIN_WELD ? [...P.slice(0, -1), weldAt(P[P.length - 2] ?? null, A, B, Q[1] ?? null), ...Q.slice(1)] : [...P, ...Q];
  const out = parts.filter((_, i) => i !== first && i !== second);
  out.splice(Math.min(first, second), 0, merged);
  return fromParts(out);
}

/** the other end of a loop's shared node: node k's partner when its part closes on itself (-1: none) */
export function loopPartner(p: Path, k: number): number {
  const [a, b] = partOf(p.q.length, p.gaps, k);
  if (b - a < 2 || dist(p.q[a], p.q[b]) >= 0.01) return -1;
  return k === a ? b : k === b ? a : -1;
}

/** the parts (by their order) whose first and last nodes are both picked */
export function partsPicked(p: Path, picked: ReadonlySet<number>): number[] {
  const out: number[] = [];
  runsOf(p.q.length, p.gaps).forEach(([a, b], i) => { if (b > a && picked.has(a) && picked.has(b)) out.push(i); });
  return out;
}

/** parts `which` broken away: the line keeps the rest (or, when every part goes, the first), each one broken away its
 *  own line */
export function breakAway(p: Path, which: readonly number[]): { keep: Path; away: Pt[][] } {
  const parts = partsOf(p.q, p.gaps), go = new Set(which);
  if (go.size >= parts.length) go.delete(0);
  return { keep: fromParts(parts.filter((_, i) => !go.has(i))), away: parts.filter((_, i) => go.has(i)) };
}

/** the run from node k to node k + 1 taken out: a gap there (an end left alone goes with it) */
export const cutAt = (p: Path, k: number): Path => tidy(p.q, [...p.gaps, k]);

/** the line run the other way */
export function reversed(p: Path): Path {
  const n = p.q.length;
  return { q: copy(p.q).reverse(), gaps: p.gaps.map((g) => n - 2 - g).sort((a, b) => a - b) };
}

/**
 * Corner k of an outline rounded (Kobina, 25 Oct 2026: "I started rounding the corners of raised pavement"): the node
 * replaced by an arc of radius `r` (m) tangent to its two sides, a point every 15 degrees or so, the tangent points
 * kept within 45% of each side (the radius made smaller when a side is too short for it). Null where it cannot be (a
 * line's end, a straight run). `turn`: +1 where the outline turns left there, -1 right.
 */
export function filletCorner(q: readonly Pt[], k: number, r: number, closed: boolean): { q: Pt[]; turn: number; arc: Pt[] } | null {
  const n = q.length;
  if (n < 3 || (!closed && (k === 0 || k === n - 1))) return null;
  const A = q[(k - 1 + n) % n], B = q[k], C = q[(k + 1) % n];
  const ax = A[0] - B[0], ay = A[1] - B[1], cx = C[0] - B[0], cy = C[1] - B[1];
  const la = Math.hypot(ax, ay), lc = Math.hypot(cx, cy);
  if (la < 0.05 || lc < 0.05) return null;
  const ux = ax / la, uy = ay / la, vx = cx / lc, vy = cy / lc;
  const cos = Math.max(-1, Math.min(1, ux * vx + uy * vy)), th = Math.acos(cos);     // the angle between the sides at B
  if (th > Math.PI - 0.03 || th < 0.02) return null;
  const tanH = Math.tan(th / 2);
  let t = r / tanH;
  t = Math.min(t, 0.45 * la, 0.45 * lc);
  const rr = t * tanH;
  // the arc's centre: along the bisector, rr / sin(th / 2) from B
  let bx = ux + vx, by = uy + vy;
  const bl = Math.hypot(bx, by) || 1;
  bx /= bl; by /= bl;
  const d = rr / Math.sin(th / 2), ox = B[0] + bx * d, oy = B[1] + by * d;
  const t1: Pt = [B[0] + ux * t, B[1] + uy * t], t2: Pt = [B[0] + vx * t, B[1] + vy * t];
  const a1 = Math.atan2(t1[1] - oy, t1[0] - ox), a2 = Math.atan2(t2[1] - oy, t2[0] - ox);
  let da = a2 - a1;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  const steps = Math.max(2, Math.ceil(Math.abs(da) / (Math.PI / 12)));
  const arc: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a1 + (da * i) / steps;
    arc.push([+(ox + rr * Math.cos(a)).toFixed(3), +(oy + rr * Math.sin(a)).toFixed(3)]);
  }
  // (as it runs A -> B -> C: the cross product of the two directions, positive turning left)
  const turn = Math.sign((B[0] - A[0]) * (C[1] - B[1]) - (B[1] - A[1]) * (C[0] - B[0])) || 1;
  return { q: [...q.slice(0, k), ...arc, ...q.slice(k + 1)].map((p) => [...p] as Pt), turn, arc };
}

/** corner k of a line in parts rounded within its own part (null where it cannot be: an end of its part, a straight
 *  run); the gaps after it moved along by the arc's added nodes */
export function filletPath(p: Path, k: number, r: number): { path: Path; turn: number; arc: Pt[] } | null {
  const [a, b] = partOf(p.q.length, p.gaps, k);
  const f = filletCorner(p.q.slice(a, b + 1), k - a, r, false);
  if (!f) return null;
  const add = f.arc.length - 1;
  return { path: { q: [...copy(p.q.slice(0, a)), ...f.q, ...copy(p.q.slice(b + 1))], gaps: p.gaps.map((g) => (g >= k ? g + add : g)) }, turn: f.turn, arc: f.arc };
}

/** the nearest run of a line to (x, y) within `reach` (m), and the point on it (null: none): gaps are not runs */
export function nearestRun(q: readonly Pt[], gaps: Gaps, x: number, y: number, reach: number): { k: number; at: Pt } | null {
  let best: { k: number; at: Pt } | null = null, bd = reach;
  for (let k = 0; k + 1 < q.length; k++) {
    if (gaps.includes(k)) continue;
    const a = q[k], b = q[k + 1], ex = b[0] - a[0], ey = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1e-9)));
    const px = a[0] + ex * t, py = a[1] + ey * t, d = Math.hypot(x - px, y - py);
    if (d < bd) { bd = d; best = { k, at: [+px.toFixed(2), +py.toFixed(2)] }; }
  }
  return best;
}

/** how far (m) a point is from a line's runs (Infinity: none); `flat` x y pairs */
export function distToRuns(x: number, y: number, flat: ArrayLike<number>, gaps?: Gaps | null): number {
  let d = Infinity;
  for (let i = 0, k = 0; i + 3 < flat.length; i += 2, k++) {
    if (gaps?.includes(k)) continue;
    const ax = flat[i], ay = flat[i + 1], ex = flat[i + 2] - ax, ey = flat[i + 3] - ay, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
    d = Math.min(d, Math.hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return d;
}

/** a row's gaps as its data keeps them (`data.gaps`), checked against its node count */
export function gapsIn(data: Record<string, unknown>, n: number): number[] {
  const g = data.gaps;
  if (!Array.isArray(g) || !g.length) return [];
  return g.filter((k): k is number => typeof k === 'number' && k >= 0 && k < n - 1);
}
