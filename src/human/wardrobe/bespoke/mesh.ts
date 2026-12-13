// Bespoke's sheet (ADR-0029, P1.2): the outer surface of a garment as panels (grids of vertices, rows up the
// garment and columns round it), shared where panels meet. `finish` pushes it off the skin with the patches smoothed,
// turns each panel outward, gives every corner its UV in metres (one coordinate along a row from the panel's reference
// column, the seam, the other up its columns), and makes it a closed shell: an inner surface the cloth's thickness in,
// and a rim folded round every opening. A level drawn too far off to look into keeps a facing inside each opening
// instead of a whole inner surface.

import { add, cross, dot, len, lerp3, mul, sub, unit, type Body, type V3 } from './body';
import { drapeCloth, type ClothOptions } from './cloth';
import type { MakeHandle } from './handles';

export interface Panel {
  name: string;
  /** rows of vertex ids; −1 where the panel has none (a column ending below the top) */
  grid: number[][];
  /** the column the row coordinate s is measured from (a seam or the panel's middle) */
  ref: number;
  /** the UV island: panels apart in u by this many metres */
  island: number;
}

/** every panel's weave shifted this far across (m): its u began at its middle, the front's and the back's, on the tile's
 *  corner, and a check's line ran down the front's middle under a French front's buttons as a placket would (Kobina,
 *  26 Nov: the beach shirt "has a button placket") */
export const PANEL_PHASE = 0.085;
export interface Built {
  pos: Float32Array;
  tri: Uint32Array;
  /** two a triangle corner */
  uv: Float32Array;
  /** the openings as the outer surface's loops (vertex ids) */
  openings: { name: string; loop: number[] }[];
  /** the category's openings made one with another (a single strap's bare armhole, part of its neckline) */
  merged?: string[];
  /** what the surface came to before its thickness: its triangles and area (m²) */
  outer: { triangles: number; area: number };
  /** how far the push-out moved the surface: the most and the 90th centile, m */
  pushed: { max: number; p90: number };
  /** with its parts (parts.ts): each vertex's rigid group (0 the cloth), each triangle's material, the groups' names */
  group?: Uint8Array;
  mat?: Uint8Array;
  rigid?: { id: number; name: string }[];
  /** with its parts: the outer surfaces' triangle ranges, the garment's first, then each soft part's (look.ts draws them);
   *  `edge`, a part's one sewn edge (its points): its outline stitched there alone (a pocket mouth's turned edge, its far
   *  side under the front panel unsewn) */
  surfaces?: { first: number; count: number; part: boolean; name?: string; edge?: V3[]; stitch?: number }[];
  /** with its parts: the lines cut into the cloth (a front pocket's mouth: the front panel's edge over the facing behind
   *  it), drawn by the look alone (look.ts CUT): each its points on the outer surface and beside each one across it on
   *  the front panel's side */
  cuts?: { pts: V3[]; front: V3[] }[];
  /** stitching sewn on by hand (copy.ts CopyStitch): each line's points near the surface, closed or not, its rows' code
   *  (look.ts SEWN; a surface's `stitch`, its outline's code in place of its kind's, 0 none) */
  sewn?: { pts: V3[]; closed: boolean; code: number }[];
  /** with its parts: the garment's own triangles (its cloth's: the first, its parts' after them) */
  cloth?: number;
  /** the editor's level: Make's handles for the picture (handles.ts) */
  handles?: MakeHandle[];
}

export interface FinishOptions {
  /** the clearance kept off the skin, m */
  clear: number;
  /** the cloth's thickness, m */
  thick: number;
  /** a whole inner surface (else a facing inside each opening) */
  inner: boolean;
  /** each quad's middle pushed off the skin too (a coarse level: the skin between its rings stood through its faces) */
  faces?: boolean;
  /** the rim's segments round its fold (0: none, the outer surface alone, for a level too far off to see into) */
  rim: 0 | 1 | 2;
  /** a facing's depth inside its opening, m (0: none) */
  facing: number;
  /** rounds of smoothing and push-out */
  relax: number;
  /** the rest drape (ADR-0036): the surface let fall from the sheet's pins under gravity onto the body, its bending
   *  `flat` of the way to lying flat, for `frames` frames of 1/60 s (in Rust: none when the body has no native grid).
   *  `hem`: the hem's height as cut (`y`) and the height under which the cloth is drawn up to put it back there
   *  (`from`, the hip line), as finish's drape lowers it. `cloth` (ADR-0042, a top's): let fall as cloth with a weight
   *  and a bending length instead (cloth.ts; `flat` and `frames` unread), its move smoothed `smooth` rounds */
  drape?: { flat: number; frames: number; hem?: { y: number; from: number }; smooth?: number; cloth?: ClothOptions };
  /** a top cut with room (a mid or an outer layer's, ADR-0040): a fold the unfolding leaves past FOLD bridged */
  bridge?: boolean;
}

export class Sheet {
  P: V3[] = [];
  /** the smoothing may move it (a patch's inside, a seam joining two); a tube's rings and the openings stay */
  free: boolean[] = [];
  /** the body regions the push-out keeps it off (all of them when empty) */
  zone: (Set<number> | null)[] = [];
  /** its own clearance off the skin, when not the sheet's (a patch's inside: its edges' blended) */
  clear: (number | undefined)[] = [];
  /** its clearance off the skin when nearer than the sheet's (a waist taken in onto the skin, `waistSize` under 0):
   *  the push-out holds it there and no further out */
  close: (number | undefined)[] = [];
  panels: Panel[] = [];
  openings: { name: string; loop: number[] }[] = [];
  /** the category's openings this sheet makes part of another (a single strap's bare armhole, part of its neckline) */
  merged: string[] = [];
  /** runs of vertices (a patch's column, its ends fixed) kept evenly spaced along themselves after each push-out: in a
   *  hollow the push-out moves a patch's inside along normals that meet, and its rows bunched (a sleeve's cap by the
   *  back of the armpit, its triangles' strain past 4 on another body) */
  runs: number[][] = [];
  /** what holds the cloth up in its rest drape (ADR-0036: a top's neckline and shoulder seams, a bottom's waist) */
  pins = new Set<number>();

  add(p: V3, free = false, zone: Set<number> | null = null, clear?: number): number { this.P.push(p); this.free.push(free); this.zone.push(zone); this.clear.push(clear); return this.P.length - 1; }
  /** how far p is off the skin of `zone` (its tangent plane's height), m */
  static off(body: Body, p: V3, zone: Set<number> | null): number { return body.nearest(p, 0.1, zone ?? undefined)?.d ?? 0.1; }
  row(pts: V3[], free = false, zone: Set<number> | null = null): number[] { return pts.map((p) => this.add(p, free, zone)); }
  panel(name: string, grid: number[][], ref: number, island: number) { this.panels.push({ name, grid, ref, island }); }
  opening(name: string, loop: number[]) { this.openings.push({ name, loop }); }
  run(ids: number[]) { if (ids.length > 2) this.runs.push(ids); }
}

type Quad = [number, number, number, number];

/** how far apart two triangles on an edge may face before the cloth counts as folded back there (°: the two within 20°
 *  of lying on each other; the checks' measure). The folds found were 161–179° */
export const FOLD = 160;
/** what the unfolding takes them back to (°: under FOLD by a margin. A tee's underarm seam, where the sleeve's underside
 *  meets the torso's side, is about 180° less the arm's angle off the body: 150–152° on the child, the cloth's shape) */
export const UNFOLD = 150;
/** rounds of the unfolding */
const UNFOLD_ROUNDS = 6;
/** a fold a top with room is left with near FOLD: the rings of cloth round it relaxed, the relaxation's steps, and how
 *  far under FOLD it is taken (°) */
const BRIDGE = 2, BRIDGE_ITERATIONS = 8, BRIDGE_MARGIN = 5;

/** the vertices of the triangles that face apart past `deg` (UNFOLD) across an edge, the quads split as `finish` splits them */
function folded(quads: { q: Quad; panel: number }[], P: V3[], flip: number[], deg = UNFOLD): Set<number> {
  const tris: [number, number, number][] = [], ns: V3[] = [];
  for (const { q, panel } of quads) {
    let vs = [...q];
    if (flip[panel] < 0) vs = [vs[0], vs[3], vs[2], vs[1]];
    const two: [number, number, number][] = len(sub(P[vs[0]], P[vs[2]])) <= len(sub(P[vs[1]], P[vs[3]])) ? [[vs[0], vs[1], vs[2]], [vs[0], vs[2], vs[3]]] : [[vs[0], vs[1], vs[3]], [vs[1], vs[2], vs[3]]];
    for (const t of two) if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) { tris.push(t); ns.push(unit(cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]])))); }
  }
  const edges = new Map<string, number[]>();
  tris.forEach((t, i) => { for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3], k = a < b ? `${a},${b}` : `${b},${a}`; (edges.get(k) ?? edges.set(k, []).get(k)!).push(i); } });
  const lim = Math.cos((deg * Math.PI) / 180), bad = new Set<number>();
  for (const ts of edges.values()) if (ts.length === 2 && dot(ns[ts[0]], ns[ts[1]]) < lim) for (const i of ts) for (const v of tris[i]) bad.add(v);
  return bad;
}

/** the faces' push-out leaves the skin that faces up alone (its normal's height over this): a shoulder's top. Pushed
 *  out there, a near level's quads over the shoulder's curve stood its ridge up 1 cm in a square, raised shoulder
 *  (Phase 7's look, the men's tees and shirts); the bust and the seat, which face out, still push */
export const FACES_UP = 0.6;

/** a cut's mirror vertices (x negated, within MIRROR_TOL; a vertex on the midline its own), or null when it isn't its own
 *  mirror (a side slit, a single strap: more than MIRROR_OUT of its vertices with none). Only pairs each other's */
export const MIRROR_TOL = 0.001, MIRROR_OUT = 0.02;
/** rounds of Taubin's smoothing over the rest drape's move (finish) */
export const DRAPE_SMOOTH = 12;
function mirrorOf(X: Float32Array, n: number): Int32Array | null {
  const cell = 0.01, grid = new Map<string, number[]>(), key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let v = 0; v < n; v++) { const k = key(X[3 * v], X[3 * v + 1], X[3 * v + 2]); (grid.get(k) ?? grid.set(k, []).get(k)!).push(v); }
  const m = new Int32Array(n).fill(-1);
  let off = 0;
  for (let v = 0; v < n; v++) {
    const x = -X[3 * v], y = X[3 * v + 1], z = X[3 * v + 2], cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let best = -1, bd = MIRROR_TOL;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const u of grid.get(`${cx + i},${cy + j},${cz + k}`) ?? []) {
      const d = Math.hypot(X[3 * u] - x, X[3 * u + 1] - y, X[3 * u + 2] - z);
      if (d <= bd) { bd = d; best = u; }
    }
    m[v] = best;
    if (best < 0) off++;
  }
  if (off > MIRROR_OUT * n) return null;
  for (let v = 0; v < n; v++) if (m[v] >= 0 && m[m[v]] !== v) m[v] = -1;
  return m;
}

export function finish(S: Sheet, body: Body, o: FinishOptions): Built {
  const n = S.P.length;
  const P = S.P.map((p) => [p[0], p[1], p[2]] as V3);
  const start = P.map((p) => [...p] as V3);
  // the quads, a panel's own, and the neighbours their edges give
  const quads: { q: Quad; panel: number; at: [number, number] }[] = [];
  S.panels.forEach((pn, pi) => {
    const g = pn.grid;
    for (let k = 0; k + 1 < g.length; k++) for (let j = 0; j + 1 < g[k].length; j++) {
      const a = g[k][j], b = g[k][j + 1], c = g[k + 1]?.[j + 1], d = g[k + 1]?.[j];
      if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      quads.push({ q: [a, b, c, d], panel: pi, at: [k, j] });
    }
  });
  const nb: Set<number>[] = Array.from({ length: n }, () => new Set());
  for (const { q } of quads) for (let e = 0; e < 4; e++) { const a = q[e], b = q[(e + 1) % 4]; if (a !== b) { nb[a].add(b); nb[b].add(a); } }
  // the push-out: a vertex nearer its zone's skin than the clearance (or inside it) moved out along the skin's normal
  // (and on a coarse level each quad's middle too: the skin between its rings, a bust or a seat, stood through its faces)
  // (each vertex's query its own: one batch a pass, body.deepestAll, in Rust when the body has it)
  const pts = new Float64Array(3 * n), hit = new Float64Array(4 * n), zones = Array.from({ length: n }, (_, v) => S.zone[v] ?? undefined);
  // (`own`: each vertex at least its own clearance, a patch's inside its edges' blended. Not after a top's drape: there a
  // yoke row's own clearance, blended up from the torso's ring with its ease, pushed it back out 2 cm over the chest the
  // ring had settled onto, and a crease ran round the chest at the ring)
  const push = (own = true) => {
    for (let pass = 0; pass < 2; pass++) {
      for (let v = 0; v < n; v++) { pts[3 * v] = P[v][0]; pts[3 * v + 1] = P[v][1]; pts[3 * v + 2] = P[v][2]; }
      body.deepestAll(pts, zones, hit);
      for (let v = 0; v < n; v++) {
        const d = hit[4 * v], c = S.close[v] ?? (own ? Math.max(o.clear, S.clear[v] ?? 0) : o.clear);
        if (d < c) P[v] = add(P[v], mul([hit[4 * v + 1], hit[4 * v + 2], hit[4 * v + 3]], c - d));
      }
      // (nine points a quad, each pushed out by moving the corners by their weights, so the point moves its whole way)
      if (o.faces) for (const { q } of quads) for (const u of [0.25, 0.5, 0.75]) for (const t of [0.25, 0.5, 0.75]) {
        const w = [(1 - u) * (1 - t), u * (1 - t), u * t, (1 - u) * t];
        const m = w.reduce((a, wi, i) => add(a, mul(P[q[i]], wi)), [0, 0, 0] as V3);
        const h = body.deepest(m, S.zone[q[0]] ?? undefined), c = q.every((v) => S.close[v] !== undefined) ? Math.max(...q.map((v) => S.close[v]!)) : Math.max(o.clear, ...q.map((v) => S.clear[v] ?? 0));
        if (!h || h.d >= c || h.n[1] > FACES_UP) continue;
        const w2 = w.reduce((a, wi) => a + wi * wi, 0);
        for (let i = 0; i < 4; i++) P[q[i]] = add(P[q[i]], mul(h.n, ((c - h.d) * w[i]) / w2));
      }
    }
  };
  // Taubin's smoothing (λ then μ, so it doesn't shrink the cloth), the free vertices only
  const smooth = (w: number) => {
    const D = P.map((p, v) => {
      if (!S.free[v] || !nb[v].size) return null;
      let x = 0, y = 0, z = 0;
      for (const u of nb[v]) { x += P[u][0]; y += P[u][1]; z += P[u][2]; }
      const m = nb[v].size;
      return [(x / m - p[0]) * w, (y / m - p[1]) * w, (z / m - p[2]) * w] as V3;
    });
    D.forEach((d, v) => { if (d) P[v] = add(P[v], d); });
  };
  // each run's inside put back evenly along it, by arc length
  const respace = () => {
    for (const ids of S.runs) {
      const pts = ids.map((v) => P[v]), cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1])));
      const L = cum[cum.length - 1];
      if (L < 1e-6) continue;
      const at = pts.map((p) => [...p] as V3);
      let i = 0;
      for (let k = 1; k + 1 < ids.length; k++) {
        const s = (L * k) / (ids.length - 1);
        while (i < pts.length - 2 && cum[i + 1] < s) i++;
        const f = (s - cum[i]) / Math.max(1e-12, cum[i + 1] - cum[i]);
        at[k] = add(pts[i], mul(sub(pts[i + 1], pts[i]), f));
      }
      for (let k = 1; k + 1 < ids.length; k++) if (S.free[ids[k]]) P[ids[k]] = at[k];
    }
  };
  push(); respace(); push();
  for (let r = 0; r < o.relax; r++) { smooth(0.5); smooth(-0.53); push(); respace(); push(); }
  // the rest drape (ADR-0036): let fall from its pins under gravity, kept off the body, then held at the clearance
  const native = body.native?.drape ? body.native : null, cloth = o.drape?.cloth;
  if (o.drape && S.pins.size && (cloth || (o.drape.flat > 0 && native))) {
    const tris: number[] = [];
    for (const { q } of quads) {
      const two = len(sub(P[q[0]], P[q[2]])) <= len(sub(P[q[1]], P[q[3]])) ? [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] : [[q[0], q[1], q[3]], [q[1], q[2], q[3]]];
      for (const t of two) if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) tris.push(...t);
    }
    const rest = new Float32Array(3 * n), pinned = new Uint8Array(n), height = new Float32Array(n), masks = new Uint32Array(n);
    for (let v = 0; v < n; v++) { pts[3 * v] = rest[3 * v] = P[v][0]; pts[3 * v + 1] = rest[3 * v + 1] = P[v][1]; pts[3 * v + 2] = rest[3 * v + 2] = P[v][2]; }
    body.deepestAll(pts, zones, hit);
    for (let v = 0; v < n; v++) { pinned[v] = S.pins.has(v) ? 1 : 0; height[v] = Number.isFinite(hit[4 * v]) ? Math.max(0, hit[4 * v]) : 0.02; masks[v] = body.maskOf(zones[v]); }
    // (a top's as cloth, ADR-0042: the body's planes each frame from the same query as the push-out's. A sleeve kept its
    // thickness nearer than its clearance, the push-out after taking it there: at its clearance the sleeve, its stretch
    // hard, was pushed out round the arm wider than it was cut, and slid down the arm into rings of creases. The front and
    // back `lift` further: fallen nearer, the push-out moved each point out on its own, and a muscular man's back
    // strained single triangles past the gate, the men's hoodie 0.66 % of its area and the zip jacket 0.79)
    let clearAt: Float64Array | null = null;
    if (cloth) {
      clearAt = new Float64Array(n).fill(o.clear - o.thick);
      for (const pn of S.panels) if (pn.name === 'front' || pn.name === 'back') for (const row of pn.grid) for (const v of row) clearAt[v] = o.clear - o.thick + (cloth.lift ?? 0);
    }
    const x = cloth ? drapeCloth(Float64Array.from(pts), tris, pinned, (q, out) => body.deepestAll(q, zones, out, 0.06, 0.04), clearAt!, cloth, mirrorOf(rest, n))
      : native!.drape!(rest, Uint32Array.from(tris), pinned, height, masks, o.drape.flat, o.drape.frames);
    for (let v = 0; v < n; v++) P[v] = [x[3 * v], x[3 * v + 1], x[3 * v + 2]];
    // the drape's move smoothed over the cloth (Taubin's, on the move from the cut and not on the cut): in the gap
    // between the thighs a mini's front fell 3.5 cm back either side of its midline and not on it, a beak at its hem
    // (47.6°) and a ridge up its front; a move one or two vertices wide is taken out, a flute's stays
    for (let round = 0; round < (o.drape.smooth ?? DRAPE_SMOOTH); round++) for (const f of [0.5, -0.53]) {
      const D = P.map((p, v) => [p[0] - rest[3 * v], p[1] - rest[3 * v + 1], p[2] - rest[3 * v + 2]]);
      for (let v = 0; v < n; v++) {
        if (S.pins.has(v) || !nb[v].size) continue;
        let a = 0, b = 0, c = 0;
        for (const u of nb[v]) { a += D[u][0]; b += D[u][1]; c += D[u][2]; }
        const m = nb[v].size;
        P[v] = [P[v][0] + f * (a / m - D[v][0]), P[v][1] + f * (b / m - D[v][1]), P[v][2] + f * (c / m - D[v][2])];
      }
    }
    // a cut that is its own mirror draped as one: the solver's order left a hang up to 1 cm off its mirror (6–47 % of
    // its vertices past 2 mm), so its own correctives were fitted each side apart and a mini's hem kinked at its front
    const mir = mirrorOf(rest, n);
    if (mir) for (let v = 0; v < n; v++) {
      const u = mir[v];
      if (u < v) continue;
      const a = P[v], b = P[u], x0 = (a[0] - b[0]) / 2, y0 = (a[1] + b[1]) / 2, z0 = (a[2] + b[2]) / 2;
      P[v] = [u === v ? 0 : x0, y0, z0];
      if (u !== v) P[u] = [-x0, y0, z0];
    }
    // the hem back at its length: let fall, a hang's hem came down 0.4 cm (a straight skirt) to 1.2 cm (a flared one,
    // its columns laid nearer upright), past Phase 5's 1 cm. The cloth under the hip line is drawn up by its height
    // over the hem, so the hem's mean is where it was cut and the hip line stays
    const hem = o.drape.hem, ring = hem ? (S.openings.find((op) => op.name === 'hem')?.loop ?? []).filter((v) => rest[3 * v + 1] < hem.y + 0.002) : [];
    if (hem && ring.length) {
      const m = ring.reduce((s, v) => s + P[v][1], 0) / ring.length;
      if (m < hem.y && hem.from > hem.y) {
        const k = (hem.from - hem.y) / (hem.from - m);
        for (let v = 0; v < n; v++) if (!S.pins.has(v) && P[v][1] < hem.from) P[v] = [P[v][0], hem.from - (hem.from - P[v][1]) * k, P[v][2]];
      }
    }
    push(!cloth);
  }
  // each panel turned outward: its quads' normals against the way off the skin, by a vote
  const flip = S.panels.map(() => 0);
  for (const { q, panel } of quads) {
    const c = mul(add(add(P[q[0]], P[q[1]]), add(P[q[2]], P[q[3]])), 0.25);
    const nq = cross(sub(P[q[2]], P[q[0]]), sub(P[q[3]], P[q[1]]));
    const h = body.nearest(c, 0.2);
    if (h) flip[panel] += Math.sign(dot(nq, sub(c, body.at(h.v))));
  }
  // the folds undone: two triangles on an edge facing apart past UNFOLD (the cloth folded back on itself where
  // the skin is a crease tighter than the clearance: pushed out along the normals either side of it, neighbours
  // crossed, as under the child's arm, the sleeve cap over the back panel), their corners moved halfway to their
  // neighbours' middle, bridging the crease, and out of the skin only (to the clearance, the push folded them again), a
  // few rounds
  for (let round = 0; round < UNFOLD_ROUNDS; round++) {
    const bad = folded(quads, P, flip);
    if (!bad.size) break;
    for (let pass = 0; pass < 2; pass++) {
      const to = [...bad].map((v) => { let m: V3 = [0, 0, 0]; for (const u of nb[v]) m = add(m, P[u]); return [v, mul(m, 1 / Math.max(1, nb[v].size))] as const; });
      for (const [v, m] of to) if (nb[v].size) P[v] = lerp3(P[v], m, 0.5);
    }
    for (const v of bad) {
      const h = body.deepest(P[v], S.zone[v] ?? undefined);
      if (h && h.d < 0) P[v] = add(P[v], mul(h.n, -h.d));
    }
  }
  // a fold the rounds leave near FOLD, the checks' measure: the underarm of a top cut with room (a layer's, ADR-0040),
  // the cloth pushed into the armpit from the torso's side and the arm's, so the sleeve's underside hung against the
  // torso's (the men's teen zip jacket 161°, the child's hoodie 164°, its zip jacket 168°). The rounds move the fold's
  // own corners, and the crease moves to the edge of what they moved: here the cloth round it, BRIDGE rings out, is
  // relaxed toward its neighbours with its edge held (a crease rounded over several rows, as cloth spans an armpit),
  // and out of the skin only, until none is within BRIDGE_MARGIN of FOLD (the women's teen zip jacket was 159.3°, the
  // unisex teen's 159.8°). A top without room never comes here: a cut that passed is made as it was (and a coarse
  // level's folds were never measured)
  if (o.bridge) for (let round = 0; round < UNFOLD_ROUNDS; round++) {
    const bad = folded(quads, P, flip, FOLD - BRIDGE_MARGIN);
    if (!bad.size) break;
    const zone = new Set(bad);
    for (let ring = 0; ring < BRIDGE; ring++) for (const v of [...zone]) for (const u of nb[v]) zone.add(u);
    const inside = [...zone].filter((v) => [...nb[v]].every((u) => zone.has(u)));
    for (let it = 0; it < BRIDGE_ITERATIONS; it++) {
      const to = inside.map((v) => { let m: V3 = [0, 0, 0]; for (const u of nb[v]) m = add(m, P[u]); return [v, mul(m, 1 / nb[v].size)] as const; });
      for (const [v, m] of to) P[v] = lerp3(P[v], m, 0.5);
    }
    for (const v of inside) {
      const h = body.deepest(P[v], S.zone[v] ?? undefined);
      if (h && h.d < 0) P[v] = add(P[v], mul(h.n, -h.d));
    }
  }
  const moved = P.map((p, v) => len(sub(p, start[v]))).sort((a, b) => a - b);
  // the UVs: s along a row from the reference column, t up a column from the first row, in metres
  const uvOf = S.panels.map((pn) => {
    const g = pn.grid, t: number[][] = g.map((r) => r.map(() => 0)), s: number[][] = g.map((r) => r.map(() => 0));
    for (let k = 1; k < g.length; k++) for (let j = 0; j < g[k].length; j++) {
      const a = g[k][j], b = g[k - 1]?.[j];
      if (a < 0) continue;
      t[k][j] = b !== undefined && b >= 0 ? t[k - 1][j] + len(sub(P[a], P[b])) : t[k][pn.ref] ?? 0;
    }
    for (let k = 0; k < g.length; k++) {
      const r = g[k];
      for (let j = pn.ref + 1; j < r.length; j++) if (r[j] >= 0 && r[j - 1] >= 0) s[k][j] = s[k][j - 1] + len(sub(P[r[j]], P[r[j - 1]]));
      for (let j = pn.ref - 1; j >= 0; j--) if (r[j] >= 0 && r[j + 1] >= 0) s[k][j] = s[k][j + 1] - len(sub(P[r[j]], P[r[j + 1]]));
    }
    return { s, t };
  });
  // the UVs relaxed toward each quad's own shape (shape matching: each quad's flat shape turned to fit its UVs, no
  // scale, each corner the mean of its quads' wishes), so they stay in metres. (s and t alone, along the rows and up the
  // columns, were sheared where the columns lean: the yokes over the shoulder, 5 % of a tee's area off its scale by a
  // quarter or more)
  S.panels.forEach((pn, pi) => {
    const { s, t } = uvOf[pi], wide = Math.max(...pn.grid.map((r) => r.length)) + 1;
    const qs = quads.filter((x) => x.panel === pi).flatMap(({ q, at: [k, j] }) => {
      const p = q.map((v) => P[v]), c = mul(add(add(p[0], p[1]), add(p[2], p[3])), 0.25);
      const r1 = add(sub(p[1], p[0]), sub(p[2], p[3])), c1 = add(sub(p[3], p[0]), sub(p[2], p[1]));
      if (len(r1) < 1e-6 || len(c1) < 1e-6) return [];
      const e1 = unit(r1), e2 = unit(sub(c1, mul(e1, dot(c1, e1))));
      return [{ cells: [k * wide + j, k * wide + j + 1, (k + 1) * wide + j + 1, (k + 1) * wide + j], X: p.map((x) => [dot(sub(x, c), e1), dot(sub(x, c), e2)]) }];
    });
    // (flat: each cell's s and t, and each round's sums, in arrays by cell; the same sums in the same order as a map's)
    const cellsN = pn.grid.length * wide, sF = new Float64Array(cellsN), tF = new Float64Array(cellsN);
    const ax = new Float64Array(cellsN), ay = new Float64Array(cellsN), aw = new Float64Array(cellsN);
    const used = [...new Set(qs.flatMap((x) => x.cells))];
    for (const id of used) { sF[id] = s[Math.floor(id / wide)][id % wide]; tF[id] = t[Math.floor(id / wide)][id % wide]; }
    // (a point in a run of cells along its row, a level yoke's row padded with its first, one UV: the cells' mean, each
    // round. A ring's first point closing it at its last cell keeps its two: that is its seam)
    const isUsed = new Set(used), tied: number[][] = [];
    pn.grid.forEach((r, k) => {
      for (let j = 0; j < r.length; ) {
        let e = j + 1;
        while (e < r.length && r[e] === r[j]) e++;
        const c = Array.from({ length: e - j }, (_, i) => k * wide + j + i).filter((id) => isUsed.has(id));
        if (c.length > 1) tied.push(c);
        j = e;
      }
    });
    const tie = () => { for (const c of tied) { let a = 0, b = 0; for (const id of c) { a += sF[id]; b += tF[id]; } for (const id of c) { sF[id] = a / c.length; tF[id] = b / c.length; } } };
    tie();
    const u0 = new Float64Array(4), u1 = new Float64Array(4);
    for (let it = 0; it < 40; it++) {
      for (const id of used) { ax[id] = 0; ay[id] = 0; aw[id] = 0; }
      for (const { cells, X } of qs) {
        for (let i = 0; i < 4; i++) { u0[i] = sF[cells[i]]; u1[i] = tF[cells[i]]; }
        const c0 = (u0[0] + u0[1] + u0[2] + u0[3]) / 4, c1 = (u1[0] + u1[1] + u1[2] + u1[3]) / 4;
        let a = 0, b = 0;
        for (let i = 0; i < 4; i++) { const y0 = u0[i] - c0, y1 = u1[i] - c1; a += X[i][0] * y0 + X[i][1] * y1; b += X[i][0] * y1 - X[i][1] * y0; }
        const r = Math.hypot(a, b) || 1, ca = a / r, sa = b / r;
        for (let i = 0; i < 4; i++) {
          const id = cells[i];
          ax[id] += c0 + ca * X[i][0] - sa * X[i][1]; ay[id] += c1 + sa * X[i][0] + ca * X[i][1]; aw[id]++;
        }
      }
      for (const id of used) { sF[id] = ax[id] / aw[id]; tF[id] = ay[id] / aw[id]; }
      tie();
    }
    for (const id of used) { s[Math.floor(id / wide)][id % wide] = sF[id]; t[Math.floor(id / wide)][id % wide] = tF[id]; }
  });
  // triangles, each quad split along its shorter diagonal, with their corners' UVs
  const tri: number[] = [], uv: number[] = [];
  const put = (vs: number[], us: [number, number][]) => {
    if (vs[0] === vs[1] || vs[1] === vs[2] || vs[0] === vs[2]) return;
    tri.push(...vs); for (const u of us) uv.push(u[0], u[1]);
  };
  for (const { q, panel, at } of quads) {
    const pn = S.panels[panel], { s, t } = uvOf[panel], [k, j] = at;
    let vs: number[] = [...q];
    const u0 = 3 * pn.island + PANEL_PHASE;
    let us: [number, number][] = [[s[k][j] + u0, t[k][j]], [s[k][j + 1] + u0, t[k][j + 1]], [s[k + 1][j + 1] + u0, t[k + 1][j + 1]], [s[k + 1][j] + u0, t[k + 1][j]]];
    if (flip[panel] < 0) { vs = [vs[0], vs[3], vs[2], vs[1]]; us = [us[0], us[3], us[2], us[1]]; }
    if (len(sub(P[vs[0]], P[vs[2]])) <= len(sub(P[vs[1]], P[vs[3]]))) { put([vs[0], vs[1], vs[2]], [us[0], us[1], us[2]]); put([vs[0], vs[2], vs[3]], [us[0], us[2], us[3]]); }
    else { put([vs[0], vs[1], vs[3]], [us[0], us[1], us[3]]); put([vs[1], vs[2], vs[3]], [us[1], us[2], us[3]]); }
  }
  const outerT = tri.length / 3;
  let area = 0;
  for (let i = 0; i < tri.length; i += 3) area += len(cross(sub(P[tri[i + 1]], P[tri[i]]), sub(P[tri[i + 2]], P[tri[i]]))) / 2;
  // the outer surface's normals, and a corner's UV for each vertex (the rim's and the facing's)
  const N: V3[] = P.map(() => [0, 0, 0]);
  const vuv: ([number, number] | null)[] = P.map(() => null);
  for (let i = 0; i < tri.length; i += 3) {
    const c = cross(sub(P[tri[i + 1]], P[tri[i]]), sub(P[tri[i + 2]], P[tri[i]]));
    for (let k = 0; k < 3; k++) { N[tri[i + k]] = add(N[tri[i + k]], c); vuv[tri[i + k]] ??= [uv[2 * (i + k)], uv[2 * (i + k) + 1]]; }
  }
  for (let v = 0; v < n; v++) N[v] = unit(N[v]);
  // an opening's edge: the way into the cloth from each loop vertex (the third corner of its edges' triangles)
  const third = new Map<string, number>();
  for (let i = 0; i < outerT; i++) for (let k = 0; k < 3; k++) third.set(`${tri[3 * i + k]},${tri[3 * i + (k + 1) % 3]}`, tri[3 * i + (k + 2) % 3]);
  const inward = (loop: number[]): V3[] => loop.map((v, i) => {
    let d: V3 = [0, 0, 0];
    for (const w of [loop[(i + 1) % loop.length], loop[(i - 1 + loop.length) % loop.length]]) {
      const x = third.get(`${v},${w}`) ?? third.get(`${w},${v}`);
      if (x === undefined) continue;
      const e = unit(sub(P[w], P[v])), f = sub(P[x], P[v]);
      d = add(d, unit(sub(f, mul(e, dot(f, e)))));
    }
    return unit(d);
  });
  const out = P.map((p) => [...p] as V3);
  const outUv = [...uv];
  const addV = (p: V3) => { out.push(p); return out.length - 1; };
  const face = (vs: number[], us: [number, number][], want: V3) => {
    const c = cross(sub(out[vs[1]], out[vs[0]]), sub(out[vs[2]], out[vs[0]]));
    if (dot(c, want) < 0) { vs = [vs[0], vs[2], vs[1]]; us = [us[0], us[2], us[1]]; }
    if (vs[0] === vs[1] || vs[1] === vs[2] || vs[0] === vs[2]) return;
    tri.push(...vs); for (const u of us) outUv.push(u[0], u[1]);
  };
  const quad = (a: number, b: number, c: number, d: number, ua: [number, number], ub: [number, number], uc: [number, number], ud: [number, number], want: V3) => {
    face([a, b, c], [ua, ub, uc], want); face([a, c, d], [ua, uc, ud], want);
  };
  const uvv = (v: number, dt = 0): [number, number] => { const u = vuv[v] ?? [0, 0]; return [u[0], u[1] + dt]; };
  if (o.inner) {
    const inner = P.map((p, v) => addV(sub(p, mul(N[v], o.thick))));
    for (let i = 0; i < outerT; i++) {
      const a = tri[3 * i], b = tri[3 * i + 1], c = tri[3 * i + 2];
      tri.push(inner[a], inner[c], inner[b]);
      outUv.push(uv[6 * i], uv[6 * i + 1], uv[6 * i + 4], uv[6 * i + 5], uv[6 * i + 2], uv[6 * i + 3]);
    }
    for (const op of S.openings) {
      const L = op.loop, U = inward(L);
      const mid = L.map((v, i) => (o.rim === 2 ? addV(add(mul(add(P[v], out[inner[v]]), 0.5), mul(U[i], -0.4 * o.thick))) : -1));
      for (let i = 0; i < L.length; i++) {
        const a = L[i], b = L[(i + 1) % L.length], ia = inner[a], ib = inner[b];
        const want = mul(add(U[i], U[(i + 1) % L.length]), -1);
        if (o.rim === 2) {
          const ma = mid[i], mb = mid[(i + 1) % L.length];
          quad(a, b, mb, ma, uvv(a), uvv(b), uvv(b, 0.002), uvv(a, 0.002), want);
          quad(ma, mb, ib, ia, uvv(a, 0.002), uvv(b, 0.002), uvv(b, 0.004), uvv(a, 0.004), want);
        } else quad(a, b, ib, ia, uvv(a), uvv(b), uvv(b, 0.003), uvv(a, 0.003), want);
      }
    }
  } else if (o.rim) {
    for (const op of S.openings) {
      const L = op.loop, U = inward(L);
      const edge = L.map((v) => addV(sub(P[v], mul(N[v], o.thick))));
      const deep = L.map((v, i) => addV(add(sub(P[v], mul(N[v], o.thick)), mul(U[i], o.facing))));
      for (let i = 0; i < L.length; i++) {
        const j = (i + 1) % L.length, a = L[i], b = L[j];
        quad(a, b, edge[j], edge[i], uvv(a), uvv(b), uvv(b, 0.003), uvv(a, 0.003), mul(add(U[i], U[j]), -1));
        if (o.facing > 0) quad(edge[i], edge[j], deep[j], deep[i], uvv(a, 0.003), uvv(b, 0.003), uvv(b, o.facing), uvv(a, o.facing), mul(add(N[a], N[b]), -1));
      }
    }
  }
  const pos = new Float32Array(3 * out.length);
  out.forEach((p, i) => pos.set(p, 3 * i));
  return {
    pos, tri: Uint32Array.from(tri), uv: Float32Array.from(outUv),
    openings: S.openings.map((op) => ({ name: op.name, loop: [...op.loop] })),
    ...(S.merged.length ? { merged: [...S.merged] } : {}),
    outer: { triangles: outerT, area },
    pushed: { max: moved[n - 1] ?? 0, p90: moved[Math.floor(0.9 * (n - 1))] ?? 0 },
  };
}
