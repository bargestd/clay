// Merging the city's street detail (Kobina, 5 Nov 2026: "some are split are multiple instances even though they follow
// each other and have not space between them. i want to be able to select these and merge them which should make them
// one entity instance and stored in or data as one entity instance not 2 or more. for path only, not closed shape
// entities (walls, curbs and drains), if there is a space between them (one or more paths) join them where the breaks
// are"). The pipeline cuts kerbs, walls, drains and surfaces where they cross a block's edge (src/gen/clip.ts tells
// why), and splits them where a way ends; picked together (Ctrl or Cmd-click, or in Entities) they merge with Clay's Merge (the
// selection's menu, the Layers button: vendor mergeEntities.ts, the `accraMergePlanners` seam), which each module
// registers here:
// - lines (kerbs, walls, road drains): joined end to end in the order that leaves the least ground between them, ends
//   within 15 cm welded into one node and longer gaps bridged by a straight run. A kerb keeps its direction (its road on
//   its left): one running the other way is refused, to be turned round first. A line in parts (src/editor/paths.ts)
//   keeps its own gaps in the merged one.
// - outlines (pavements, medians, lawns and every other surface, grass areas): the one outline round them all, meeting
//   edge to edge or overlapping (unionRings); pieces a few metres apart are joined across the gap where the kind allows
//   it (`bridge`: a footway either side of a crossing); farther apart, or only touching at a corner, they are refused.
// The result is one new row of the editor's own (a drawn kerb, wall, surface or road drain: one record in world.json,
// built by every block it crosses), with the look of the row picked first, in place of the old ones, which are deleted
// (Kobina: "new entity, replaces old ones. delete old ones. we don't need to store what we won't use anywhere"): a drawn
// one's record goes; a city one, which the pipeline still makes, is deleted as Delete deletes it, its edit `hidden` and
// nothing else. One undo step.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { accraMergePlanners, type MergePlan } from '@sculptor/state/mergeEntities';
import type { Pt } from './draw';

/** ends this near (m) are one point: welded, not bridged */
export const WELD = 0.15;

/** how a module's rows merge */
export interface MergeKind {
  /** what one is called, and more than one ('kerb', 'kerbs') */
  noun: readonly [string, string];
  /** a line (joined end to end) or an outline (its rings: the outer first, then its holes); or by what is merged (a
   *  marking: a line, or a hatched area's outline) */
  shape: 'line' | 'area' | ((sources: readonly EntityBase[]) => 'line' | 'area');
  /** a line whose direction matters (a kerb: its road on its left); or by what is merged (a marking: a dashed and solid
   *  line, an arrow) */
  directed?: boolean | ((sources: readonly EntityBase[]) => boolean);
  /** what running the other way means, said when a merge is refused for it ("its road on its other side") */
  turned?: string;
  /** an outline: the widest gap (m) between two of them that a merge joins across (none: they must meet or overlap) */
  bridge?: number;
  /** a line of one node is a point, joined to the others as both its ends (a power line's lone pole: Kobina, 7 Nov
   *  2026, the city's poles standing with no cables between them, each picked as a line of one) */
  points?: boolean;
  /** its line or outline now (local metres) */
  geom(e: EntityBase): Pt[] | Pt[][];
  /** a line's gaps (src/editor/paths.ts: one line in parts) */
  gaps?(e: EntityBase): readonly number[];
  /** why these may not be merged, beyond their shapes (a reason), if they may not */
  refuse?(sources: readonly EntityBase[]): string | undefined;
  /** the one new row they become, of the editor's own, with the look (and a drawn one's name) of `home`, the first
   *  picked, and the merged line (with where it is broken) or outline */
  make(home: EntityBase, geom: Pt[] | Pt[][], gaps: number[]): EntityBase;
  /** whether a row is the city's (deleted by a merge, its edit is `hidden` alone) */
  city(e: EntityBase): boolean;
}

/** a module's rows merge as `k` says */
export function addMergeKind(kind: string, k: MergeKind): void {
  accraMergePlanners.set(kind, (sources) => planOf(k, sources));
}

function planOf(k: MergeKind, sources: readonly EntityBase[]): MergePlan {
  const [one, many] = k.noun;
  const why = k.refuse?.(sources);
  if (why) return { ok: false, reason: why };
  let geom: Pt[] | Pt[][], gaps: number[] = [];
  let detail = '';
  const shape = typeof k.shape === 'function' ? k.shape(sources) : k.shape;
  if (shape === 'line') {
    const dir = typeof k.directed === 'function' ? k.directed(sources) : !!k.directed;
    const c = chainLines(sources.map((e) => k.geom(e) as Pt[]), dir, sources.map((e) => e.name), one, sources.map((e) => k.gaps?.(e) ?? []), k.points ? 1 : 2, k.turned);
    if ('error' in c) return { ok: false, reason: c.error };
    geom = c.pts;
    gaps = c.gaps;
    detail = c.bridged ? ` (${c.bridged} gap${c.bridged > 1 ? 's' : ''} joined, ${c.bridgedM.toFixed(1)} m)` : '';
  } else {
    const u = unionRings(sources.map((e) => k.geom(e) as Pt[][]), k.bridge ?? 0);
    if ('error' in u) return { ok: false, reason: u.error.replaceAll('{things}', many) };
    geom = u.rings;
    detail = u.bridged ? ` (${u.bridged} gap${u.bridged > 1 ? 's' : ''} joined, up to ${u.bridgedM.toFixed(1)} m)` : '';
  }
  const home = sources[0], merged = k.make(home, geom, gaps);
  // (the city's rows it takes in, for the session only: the modules' `removed` writes their edits as `hidden` alone)
  merged.data = { ...merged.data, absorbed: sources.filter((e) => e.id !== merged.id && k.city(e)).map((e) => e.id) };
  return {
    ok: true, merged, adopted: [],
    consumedIds: sources.filter((e) => e.id !== merged.id).map((e) => e.id),
    summary: `Merge ${sources.length} ${many} into one${detail}`,
  };
}

/** the row a city row went into, if it went into one (a module's `removed` asks it: its edit is `hidden` alone then) */
export function absorbedInto(id: string): EntityBase | undefined {
  for (const e of Object.values(useEditor.getState().entities)) {
    const a = e.data.absorbed;
    if (Array.isArray(a) && a.includes(id)) return e;
  }
  return undefined;
}

// ------------------------------------------------------------------ lines, end to end
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * Lines joined end to end into one: grown from each line in turn at both its ends, always by the end nearest (a
 * directed line only start to end), the order kept that leaves the least ground bridged. Ends within WELD are one node;
 * farther ones are joined by a straight run (`bridged`, `bridgedM`). A directed line that meets another end to end or
 * start to start (they run opposite ways) is refused, naming it. A line in parts (`gaps`, one list a line) keeps them:
 * where the merged line is broken (`gaps`). With `least` 1 a line of one node is a point, both its ends.
 */
export function chainLines(lines: readonly Pt[][], directed: boolean, names: readonly string[], noun: string, gapsOf: readonly (readonly number[])[] = [], least = 2,
  turned = 'its road on its other side'):
  { pts: Pt[]; gaps: number[]; bridged: number; bridgedM: number } | { error: string } {
  if (lines.some((q) => q.length < least)) return { error: least > 1 ? `A ${noun} with fewer than two nodes cannot be merged.` : `A ${noun} with no nodes cannot be merged.` };
  const L = lines, n = L.length;
  // (each line's nodes with whether the line runs on from each to the next: false at a gap and at its last node)
  const runOn = L.map((q, i) => q.map((_, k) => k < q.length - 1 && !(gapsOf[i] ?? []).includes(k)));
  if (directed) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = L[i], b = L[j], ae = a[a.length - 1], be = b[b.length - 1];
      const follow = Math.min(dist(ae, b[0]), dist(be, a[0])), facing = Math.min(dist(ae, be), dist(a[0], b[0]));
      if (facing < 0.5 && facing < follow) return { error: `“${names[j]}” runs the other way from “${names[i]}” (${turned}): turn one round first (Properties), or leave it out.` };
    }
  }
  type Node = { p: Pt; on: boolean };
  const nodes = (i: number, rev: boolean): Node[] => {
    const q = L[i], f = runOn[i], m = q.length;
    // (run backwards: the run from node k to k + 1 is the run from m - 2 - k to m - 1 - k)
    return rev ? q.map((_, k) => ({ p: [...q[m - 1 - k]] as Pt, on: k < m - 1 && f[m - 2 - k] })) : q.map((v, k) => ({ p: [...v] as Pt, on: f[k] }));
  };
  let best: { chain: Node[]; bridged: number; bridgedM: number; cost: number } | null = null;
  for (let s0 = 0; s0 < n; s0++) {
    const used = new Array<boolean>(n).fill(false);
    used[s0] = true;
    let chain: Node[] = nodes(s0, false), cost = 0, bridged = 0;
    for (let step = 1; step < n; step++) {
      // the free line whose end is nearest the chain's tail or head, and which way round it goes
      let pick: { i: number; at: 'tail' | 'head'; rev: boolean; d: number } | null = null;
      const head = chain[0].p, tail = chain[chain.length - 1].p;
      for (let i = 0; i < n; i++) {
        if (used[i]) continue;
        const q = L[i], a = q[0], b = q[q.length - 1];
        const offer = (at: 'tail' | 'head', rev: boolean, d: number) => { if (!pick || d < pick.d) pick = { i, at, rev, d }; };
        offer('tail', false, dist(tail, a));
        offer('head', false, dist(head, b));
        if (!directed) { offer('tail', true, dist(tail, b)); offer('head', true, dist(head, a)); }
      }
      const p = pick!;
      used[p.i] = true;
      const q = nodes(p.i, p.rev);
      const weld = p.d < WELD;
      if (!weld) { bridged++; cost += p.d; }
      // (welded where the block's edge cut it: the node there goes too when the line runs straight through it)
      if (p.at === 'tail') {
        chain[chain.length - 1].on = true;
        chain = [...chain, ...(weld ? q.slice(1) : q)];
      } else {
        // (a point welded on is the head already: nothing goes on)
        const add = weld ? q.slice(0, -1) : q;
        if (add.length) add[add.length - 1].on = true;
        chain = [...add, ...chain];
      }
      if (weld) {
        const at = p.at === 'tail' ? chain.length - q.length : q.length - 1;
        if (at > 0 && at < chain.length - 1 && chain[at - 1].on && chain[at].on && straightThrough(chain[at - 1].p, chain[at].p, chain[at + 1].p)) chain.splice(at, 1);
      }
    }
    if (!best || cost < best.cost) best = { chain, bridged, bridgedM: cost, cost };
  }
  const c = best!.chain, gaps: number[] = [];
  c.forEach((v, k) => { if (k < c.length - 1 && !v.on) gaps.push(k); });
  return { pts: c.map(({ p: [x, y] }) => [+x.toFixed(2), +y.toFixed(2)] as Pt), gaps, bridged: best!.bridged, bridgedM: best!.bridgedM };
}

/** whether b lies on the straight run from a to c (within 5 mm, between them: farther, taking it out moves the line) */
function straightThrough(a: Pt, b: Pt, c: Pt): boolean {
  const ex = c[0] - a[0], ey = c[1] - a[1], l = Math.hypot(ex, ey);
  if (l < 1e-6) return false;
  const off = Math.abs((b[0] - a[0]) * ey - (b[1] - a[1]) * ex) / l, t = ((b[0] - a[0]) * ex + (b[1] - a[1]) * ey) / (l * l);
  return off < 0.005 && t > 0 && t < 1;
}

// ------------------------------------------------------------------ outlines, together as one
const areaOf = (r: readonly Pt[]) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };

/**
 * The outline round outlines put together (Kobina, 14 Nov 2026: "i can't merge: grass areas, pavements"; the first
 * version only took outlines that met edge to edge, so pavements drawn over the city's, or two pieces of one footway with
 * a crossing's landing between them, were refused). Their union: every point within 2 cm of another made one, every edge
 * split where another crosses it or a node of another lies on it, the edges inside another outline and the edges two
 * outlines share (run opposite ways) taken out, the edges two have alike kept once, and what is left followed round,
 * keeping the inside on the left (the sharpest left turn where several go on). Pieces that stand apart by no more than
 * `bridge` m are joined across their gap (the outline round what faces each other across it: `bridged`, `bridgedM` the
 * widest), the nearest first; farther, or only touching at a corner, they are refused. One outer ring with its holes, or
 * the reason there is not. `{things}` in a reason is the caller's plural.
 */
export function unionRings(polys: readonly Pt[][][], bridge = 0): { rings: Pt[][]; bridged: number; bridgedM: number } | { error: string } {
  const first = traceUnion(polys);
  if ('error' in first) return first;
  if (first.outers.length === 1) return { rings: first.rings(0), bridged: 0, bridgedM: 0 };
  if (!(bridge > 0)) return { error: 'These {things} stand apart (or only touch at a corner): merge needs them to meet or overlap.' };
  // the gaps between the pieces, joined nearest first while every piece is not yet reached (a spanning tree)
  const parts = first.outers, n = parts.length, joins: { a: number; b: number; d: number }[] = [];
  const reached = new Set([0]);
  while (reached.size < n) {
    let best: { a: number; b: number; d: number } | null = null;
    for (const a of reached) for (let b = 0; b < n; b++) {
      if (reached.has(b)) continue;
      const d = ringGap(parts[a], parts[b]);
      if (!best || d < best.d) best = { a, b, d };
    }
    if (!best || best.d > bridge) {
      return { error: best && best.d < 1e6 ? `These {things} stand ${best.d.toFixed(1)} m apart at the nearest: merge joins gaps up to ${bridge} m (move one nearer first).` : 'These {things} could not be merged.' };
    }
    reached.add(best.b);
    joins.push(best);
  }
  const bridges: Pt[][][] = [];
  for (const j of joins) {
    const hull = gapHull(parts[j.a], parts[j.b], j.d);
    if (!hull) return { error: `The gap of ${j.d.toFixed(1)} m between these {things} could not be closed.` };
    bridges.push([hull]);
  }
  const all = traceUnion([...polys, ...bridges]);
  if ('error' in all) return all;
  if (all.outers.length !== 1) return { error: 'These {things} could not be joined across the gaps between them.' };
  return { rings: all.rings(0), bridged: joins.length, bridgedM: Math.max(...joins.map((j) => j.d)) };
}

/** the nearest two rings come (m): their edges' least distance, 0 where they cross */
function ringGap(a: readonly Pt[], b: readonly Pt[]): number {
  let d = Infinity;
  for (let i = 0; i < a.length; i++) {
    const p = a[i], q = a[(i + 1) % a.length];
    for (let k = 0; k < b.length; k++) d = Math.min(d, segGap(p, q, b[k], b[(k + 1) % b.length]));
  }
  return d;
}
const near = (p: Pt, a: Pt, b: Pt): Pt => {
  const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey;
  const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / l2)) : 0;
  return [a[0] + ex * t, a[1] + ey * t];
};
function segGap(a: Pt, b: Pt, c: Pt, d: Pt): number {
  const cr = (o: Pt, p: Pt, q: Pt) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  if (cr(a, b, c) * cr(a, b, d) < 0 && cr(c, d, a) * cr(c, d, b) < 0) return 0;
  return Math.min(dist(a, near(a, c, d)), dist(b, near(b, c, d)), dist(c, near(c, a, b)), dist(d, near(d, a, b)));
}
/** the nearest point of a ring's outline to p */
function nearOn(r: readonly Pt[], p: Pt): Pt {
  let best: Pt = r[0], bd = Infinity;
  for (let i = 0; i < r.length; i++) { const q = near(p, r[i], r[(i + 1) % r.length]), d = dist(p, q); if (d < bd) { bd = d; best = q; } }
  return best;
}
/**
 * What faces each other across the gap of `d` m between two rings, as one convex outline: each ring's nodes within a
 * little more than the gap of the other, and where each comes nearest the other (two footway pieces either side of a
 * crossing: the four corners of their cut ends; two strips side by side: the strip of ground between them)
 */
function gapHull(a: readonly Pt[], b: readonly Pt[], d: number): Pt[] | null {
  // (at least half a metre: two areas touching at a corner get a small wedge there)
  const reach = Math.max(0.5, d + 0.25 * d + 0.1), pts: Pt[] = [];
  for (const [r, o] of [[a, b], [b, a]] as const) for (let i = 0; i < r.length; i++) {
    const p = r[i], s = r[(i + 1) % r.length];
    const q = nearOn(o, p);
    if (dist(p, q) <= reach) pts.push(p, q);
    // (along an edge that comes that near: where it does, a point every 25 cm)
    const l = dist(p, s);
    if (l < 0.3 || ringGap([p, s], o) > reach) continue;
    const n = Math.min(400, Math.ceil(l / 0.25));
    for (let k = 1; k < n; k++) {
      const m: Pt = [p[0] + ((s[0] - p[0]) * k) / n, p[1] + ((s[1] - p[1]) * k) / n], mq = nearOn(o, m);
      if (dist(m, mq) <= reach) pts.push(m, mq);
    }
  }
  if (pts.length < 3) return null;
  // (the convex hull, counter-clockwise: Andrew's monotone chain)
  const s = [...pts].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cr = (o: Pt, p: Pt, q: Pt) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const lo: Pt[] = [], hi: Pt[] = [];
  for (const p of s) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 1e-9) lo.pop(); lo.push(p); }
  for (let i = s.length - 1; i >= 0; i--) { const p = s[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 1e-9) hi.pop(); hi.push(p); }
  const h = [...lo.slice(0, -1), ...hi.slice(0, -1)];
  return h.length >= 3 && areaOf(h) > 0.01 ? h : null;
}

/**
 * The union of outlines (each an outer ring and its holes), traced: its outer rings (the pieces it falls into) and a
 * function giving piece k's rings (its outer, then the holes inside it), tidied: the nodes the union left on a straight
 * edge (where outlines were cut, met or crossed) taken out, the outlines' own kept.
 */
function traceUnion(polys: readonly Pt[][][]): { outers: Pt[][]; rings(k: number): Pt[][] } | { error: string } {
  const TOL = 0.02;
  // outer rings counter-clockwise, holes clockwise: the area always on an edge's left
  const rings: { r: Pt[]; poly: number }[] = [];
  polys.forEach((p, pi) => p.forEach((r, i) => {
    if (r.length < 3) return;
    const a = areaOf(r), want = i === 0 ? a > 0 : a < 0;
    rings.push({ r: want ? [...r] : [...r].reverse(), poly: pi });
  }));
  if (!rings.length) return { error: 'These {things} have no outline to merge.' };
  // (points made one, through a grid of TOL cells; `own`: a node an outline had, not one the union made)
  const vx: number[] = [], vy: number[] = [], own: boolean[] = [], grid = new Map<number, number[]>();
  const gk = (gx: number, gy: number) => gx * 1048576 + gy;
  const vid = (x: number, y: number, mine: boolean): number => {
    const gx = Math.floor(x / TOL), gy = Math.floor(y / TOL);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const id of grid.get(gk(gx + dx, gy + dy)) ?? []) {
      if (Math.hypot(vx[id] - x, vy[id] - y) <= TOL) { if (mine) own[id] = true; return id; }
    }
    const id = vx.length;
    vx.push(x); vy.push(y); own.push(mine);
    const k = gk(gx, gy);
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(id);
    return id;
  };
  const loops = rings.map(({ r, poly }) => {
    const out: number[] = [];
    for (const [x, y] of r) { const id = vid(x, y, true); if (out[out.length - 1] !== id) out.push(id); }
    while (out.length > 1 && out[0] === out[out.length - 1]) out.pop();
    return { ids: out, poly };
  }).filter((l) => l.ids.length >= 3);
  // the edges, each with the outline it is of
  const E: { a: number; b: number; poly: number }[] = [];
  for (const l of loops) for (let k = 0; k < l.ids.length; k++) E.push({ a: l.ids[k], b: l.ids[(k + 1) % l.ids.length], poly: l.poly });
  // (a sweep along x: the edges whose spans in x meet)
  const box = (e: { a: number; b: number }) => [Math.min(vx[e.a], vx[e.b]) - TOL, Math.min(vy[e.a], vy[e.b]) - TOL, Math.max(vx[e.a], vx[e.b]) + TOL, Math.max(vy[e.a], vy[e.b]) + TOL];
  const boxes = E.map(box), order = E.map((_, i) => i).sort((p, q) => boxes[p][0] - boxes[q][0]);
  // where edges cross: a node there on both
  const extra: number[][] = E.map(() => []);
  for (let oi = 0; oi < order.length; oi++) {
    const i = order[oi], bi = boxes[i];
    for (let oj = oi + 1; oj < order.length; oj++) {
      const j = order[oj], bj = boxes[j];
      if (bj[0] > bi[2]) break;
      if (bj[1] > bi[3] || bj[3] < bi[1]) continue;
      const e = E[i], f = E[j];
      if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
      const x1 = vx[e.a], y1 = vy[e.a], x2 = vx[e.b], y2 = vy[e.b], x3 = vx[f.a], y3 = vy[f.a], x4 = vx[f.b], y4 = vy[f.b];
      const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
      if (Math.abs(den) < 1e-12) continue;
      const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den, u = ((x1 - x3) * (y1 - y2) - (y1 - y3) * (x1 - x2)) / den;
      if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue;
      const id = vid(x1 + t * (x2 - x1), y1 + t * (y2 - y1), false);
      extra[i].push(id); extra[j].push(id);
    }
  }
  // every edge split at those and where any node lies on it (within TOL, not at its ends)
  const N = vx.length, cell = 2, vgrid = new Map<number, number[]>();
  for (let v = 0; v < N; v++) { const k = gk(Math.floor(vx[v] / cell), Math.floor(vy[v] / cell)); (vgrid.get(k) ?? vgrid.set(k, []).get(k)!).push(v); }
  const subs: { a: number; b: number; poly: number }[] = [];
  E.forEach((e, i) => {
    const a = e.a, b = e.b, ex = vx[b] - vx[a], ey = vy[b] - vy[a], l2 = ex * ex + ey * ey;
    const on: { t: number; id: number }[] = [];
    if (l2 > 1e-8) {
      const [x0, y0, x1, y1] = boxes[i], seen = new Set<number>(extra[i]);
      const cand = (v: number) => {
        if (v === a || v === b) return;
        const t = ((vx[v] - vx[a]) * ex + (vy[v] - vy[a]) * ey) / l2;
        if (t <= 0 || t >= 1) return;
        if (Math.hypot(vx[a] + ex * t - vx[v], vy[a] + ey * t - vy[v]) <= TOL) on.push({ t, id: v });
      };
      for (const v of extra[i]) cand(v);
      const cx0 = Math.floor(x0 / cell), cx1 = Math.floor(x1 / cell), cy0 = Math.floor(y0 / cell), cy1 = Math.floor(y1 / cell);
      // (a long edge: walk the cells along it, not its whole box)
      const steps = Math.max(1, Math.ceil(Math.sqrt(l2) / cell));
      const cells = new Set<number>();
      if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) <= 64) { for (let gx = cx0; gx <= cx1; gx++) for (let gy = cy0; gy <= cy1; gy++) cells.add(gk(gx, gy)); }
      else for (let s = 0; s <= steps; s++) {
        const px = vx[a] + (ex * s) / steps, py = vy[a] + (ey * s) / steps, gx = Math.floor(px / cell), gy = Math.floor(py / cell);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) cells.add(gk(gx + dx, gy + dy));
      }
      for (const k of cells) for (const v of vgrid.get(k) ?? []) {
        if (seen.has(v) || vx[v] < x0 || vx[v] > x1 || vy[v] < y0 || vy[v] > y1) continue;
        seen.add(v);
        cand(v);
      }
    }
    on.sort((p, q) => p.t - q.t);
    let from = a;
    for (const o of on) { if (o.id !== from) subs.push({ a: from, b: o.id, poly: e.poly }); from = o.id; }
    if (b !== from) subs.push({ a: from, b, poly: e.poly });
  });
  // which outlines hold a point (inside an outer ring and none of its holes)
  const byPoly = new Map<number, Pt[][]>();
  for (const { r, poly } of rings) (byPoly.get(poly) ?? byPoly.set(poly, []).get(poly)!).push(r);
  const holds = (poly: number, x: number, y: number) => {
    const rs = byPoly.get(poly)!;
    return inRing(x, y, rs[0]) && !rs.slice(1).some((h) => inRing(x, y, h));
  };
  const polyBox = new Map<number, number[]>();
  for (const [p, rs] of byPoly) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of rs[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } polyBox.set(p, [x0, y0, x1, y1]); }
  // the edges kept: on the outline of the union. Edges alike (both ways) by their ends: run opposite ways by two
  // outlines, the boundary between them (out); the same way, the edge of both (once); alone, out where another holds it
  const key = (a: number, b: number) => a * N + b;
  const byKey = new Map<number, { a: number; b: number; polys: number[] }>();
  for (const s of subs) { const k = key(s.a, s.b), c = byKey.get(k); if (c) { if (!c.polys.includes(s.poly)) c.polys.push(s.poly); } else byKey.set(k, { a: s.a, b: s.b, polys: [s.poly] }); }
  const kept: [number, number][] = [], seam = new Set<number>();
  for (const [k, s] of byKey) {
    const back = byKey.get(key(s.b, s.a));
    if (back) { seam.add(s.a); seam.add(s.b); continue; }
    const mx = (vx[s.a] + vx[s.b]) / 2, my = (vy[s.a] + vy[s.b]) / 2;
    let inside = false;
    for (const [p, bb] of polyBox) {
      if (s.polys.includes(p) || mx < bb[0] || mx > bb[2] || my < bb[1] || my > bb[3]) continue;
      if (holds(p, mx, my)) { inside = true; break; }
    }
    if (inside) { seam.add(s.a); seam.add(s.b); continue; }
    void k;
    kept.push([s.a, s.b]);
  }
  if (!kept.length) return { error: 'These {things} could not be merged.' };
  const out = new Map<number, number[]>();
  for (const [a, b] of kept) (out.get(a) ?? out.set(a, []).get(a)!).push(b);
  const used = new Set<number>(), cycles: number[][] = [];
  for (const [a0, b0] of kept) {
    if (used.has(key(a0, b0))) continue;
    used.add(key(a0, b0));
    const cyc = [a0];
    let a = a0, b = b0;
    while (b !== a0) {
      cyc.push(b);
      if (cyc.length > kept.length + 1) return { error: 'These {things} could not be followed round as one outline.' };
      const dx = vx[b] - vx[a], dy = vy[b] - vy[a];
      let next = -1, turn = -Infinity;
      for (const w of out.get(b) ?? []) {
        if (used.has(key(b, w))) continue;
        const ox = vx[w] - vx[b], oy = vy[w] - vy[b], t = Math.atan2(dx * oy - dy * ox, dx * ox + dy * oy);
        if (t > turn) { turn = t; next = w; }
      }
      if (next < 0) return { error: 'These {things} could not be followed round as one outline.' };
      used.add(key(b, next));
      a = b; b = next;
    }
    cycles.push(cyc);
  }
  const tidy = (c: number[]): Pt[] => {
    const q = [...c];
    for (let changed = true; changed && q.length > 3;) {
      changed = false;
      for (let i = 0; i < q.length && q.length > 3; i++) {
        if (own[q[i]] && !seam.has(q[i])) continue;
        const p = q[(i - 1 + q.length) % q.length], m = q[i], r = q[(i + 1) % q.length];
        const ex = vx[r] - vx[p], ey = vy[r] - vy[p], l = Math.hypot(ex, ey);
        const off = l > 1e-9 ? Math.abs((vx[m] - vx[p]) * ey - (vy[m] - vy[p]) * ex) / l : 0;
        const ahead = (vx[m] - vx[p]) * ex + (vy[m] - vy[p]) * ey > 0 && (vx[r] - vx[m]) * ex + (vy[r] - vy[m]) * ey > 0;
        // (5 mm: farther, taking it out would move the outline off the kerb beside it)
        if (off < 0.005 && ahead) { q.splice(i, 1); changed = true; i--; }
      }
    }
    return q.map((id) => [+vx[id].toFixed(2), +vy[id].toFixed(2)] as Pt);
  };
  const traced = cycles.map((c) => { const pts = c.map((id) => [vx[id], vy[id]] as Pt); return { c, pts, a: areaOf(pts) }; });
  const outers = traced.filter((t) => t.a > 1e-4), holes = traced.filter((t) => t.a < -1e-4);
  if (!outers.length) return { error: 'These {things} could not be merged.' };
  return {
    outers: outers.map((o) => o.pts),
    rings: (k) => {
      const o = outers[k];
      // (a hole is the piece's whose outer ring holds it and is the smallest that does)
      const mine = holes.filter((h) => {
        const [x, y] = h.pts[0];
        let best = -1, ba = Infinity;
        outers.forEach((oo, i) => { if (oo.a < ba && inRing(x + (h.pts[1][0] - x) * 0.5, y + (h.pts[1][1] - y) * 0.5, oo.pts)) { ba = oo.a; best = i; } });
        return best === k;
      });
      return [tidy(o.c), ...mine.map((h) => tidy(h.c))];
    },
  };
}

/** whether (x, y) is inside a ring (even-odd) */
function inRing(x: number, y: number, r: readonly Pt[]): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
