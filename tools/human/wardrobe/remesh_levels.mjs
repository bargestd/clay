// A garment's street levels (near, middle, far) made again by Kobina's remesh from its own editor level, as the shoes'
// levels are (shoes/lighten.mjs). Kobina, 14 Dec 2026: "clothing is broken mostly on lower LODs the clothing look
// balloony and unnecessarily bulged. can't we just use re-mesher to remesh them?" (Adam at scale, items 3 and 4.)
//
// Bespoke made each street level on its own, from the recipe, outer surface only, at a spacing of 4 to 18 cm: a tee's
// middle and far levels were 80 and 64 triangles, 22 to 25 mm off its editor level on average and 64 mm at most, a
// box with cones for sleeves. Its code has moved on since the packs were made (today's make is 6 mm off the live
// tee's editor level on average, 45 mm at most), so the levels are made from the pack itself:
//   1. the editor level's outer surface: its soft triangles split into pieces at the openings' loops, the piece
//      bordering half the loops' edges or more that lies farthest from the body (the inside and the rim lie under it;
//      the parts, buttons and drawstrings, are rigid groups and left out, as the street levels always left them);
//   2. with the extras the level's bound needs (those that leaving out would break it), less the layers: an extra
//      lying within LAYER of the main surface all over (a hem's rib band, a cuff, a pocket, a placket; the main surface
//      runs under it) is left out at every level: kept, a closed one a few millimetres thick crossed itself when
//      reduced (the bomber's rib hem and the hoodie's pocket were shards at near), and left out the main surface holds
//      the shape within a pixel. A closed part kept (a hood, a standing collar) is kept whole: taken by its outside
//      alone (the triangles facing away from the body), the cut ran ragged through its rim and wrinkles, and the hood
//      was torn flaps at near and middle (look6, 14 Dec); its pieces turned to face away from the body (outer.rs face_out: eight skirts and dresses have their shell wound to face it), then taken
//      down by remesh's Keep UVs (reduce.ts reduceKeepUvBy: its UVs, seams, openings and materials kept), a step
//      at a time from the step before, each step's shape measured both ways against the outer surface (Rust,
//      wardrobe_shape_distance: every vertex and triangle middle of one to the other surface);
//   3. each level the first step at or under its target (the skin it hides there, at least 24 triangles, as compute
//      sets it) whose shape is within the level's bound; where that one is past it, the last step within it. The
//      bounds are half a pixel at the 99th centile and one pixel at most, at the level's tallest (ladder.ts: near up
//      to 200 px, middle 110, far 35 on a person 1.75 m tall);
//   4. bound and written by compute's own steps (pipeline.ts bindLevel, then X.lod), with the live level's body hide
//      mask kept as it is, its openings found as the importer finds them (levelOpenings). Bound with no two-scale
//      detail (WardrobeGarment.set_detail(0): the cloth itself bound to the cage, not its smoothed self): a level of a
//      few hundred triangles has no folds for it to carry, and the close level's smoothing shrank the broad triangles'
//      smoothed self by 4 cm at the median at the far level, a gap the fit turned on other bodies (a zip jacket's back
//      hem thrown 16 cm on an older woman). --detail <k> binds at k (1 as compute binds the close level).
// The level's earlier file stays beside it for the A/B (the street's ?remesh=0): garment.json's level names the new
// file and keeps the earlier one's entry as `was`, until Kobina's yes takes it away.
//   node tools/human/wardrobe/remesh_levels.mjs [<band>/<id> …] [--all] [--check] [--root <garments dir>] [--only near,middle,far]
// --check: the steps and the choices, nothing written. --root: the garments' folder (public/data/v1/npc/garments).
// The loops over the editor level's triangles (its outer surface and extras, the remesh's input, the remeshed mesh's
// weld, loops and render vertices) are Rust (wardrobe/import/outer.rs: WardrobeOuter, WardrobeSubMesh,
// WardrobeLevelCloth); --js runs the JavaScript they were ported from, for the side-by-side (each level's file's
// sha1 is in the output: the same both ways).
import './../ts_hooks.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { here } from '../../clay.mjs';
import { P } from './import_ctx.mjs';
import * as B from '../bespoke/lib.mjs';

const url = (p) => new URL(`file://${here(p)}`).href;
const RED = await import(url('src/human/wardrobe/bespoke/reduce.ts'));
const LOD = await import(url('src/human/wardrobe/format/lod.ts'));
const SH = await import(here('tools/human/wardrobe/shoes/lighten.mjs'));

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const ROOT = opt('--root') ?? here('public/data/v1/npc/garments');
const CHECK = args.includes('--check');
const IN_JS = args.includes('--js');
const ONLY = (opt('--only') ?? 'near,middle,far').split(',');
const DETAIL = Number(opt('--detail') ?? 0);
/** the remesh's input turned to face out: the triangles nearer the body than this leave the vote (m) */
const FACE_NEAR = 0.002;
/** an extra lying within this of the main surface all over is a layer over it, left out at every level (m) */
const LAYER = 0.009;
const BACKUP = here('.cache/garments-before-remesh');

const LEVELS = ['editor', 'close', 'near', 'middle', 'far'];
/** each street level's bound on the shape, m: [the 99th centile, the most], half a pixel and a pixel at its tallest */
export const BOUND = { near: [0.004, 0.009], middle: [0.008, 0.016], far: [0.025, 0.05] };
/** the steps, each a share of the outer surface's triangles, taken from the step before */
const STEPS = [0.7, 0.5, 0.35, 0.25, 0.18, 0.13, 0.09, 0.065, 0.045, 0.032, 0.022, 0.016, 0.011, 0.008, 0.006, 0.004];
const CAP = 0.2;

const readLod = (f) => { const b = readFileSync(f); return LOD.readLod(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const bits = (w) => { let n = 0; for (let x of w) { while (x) { x &= x - 1; n++; } } return n; };

/** the body's distance at a point (the band's reference at the garment's sex), m */
function farOf(body) {
  const g = SH.grid(body.pos, body.tri);
  return (p) => { for (let reach = g.size; ; reach *= 2) { const n = SH.near(g, p, reach); if (n.length) return Math.sqrt(n[0][0]); if (reach > 0.4) return 0.4; } };
}

/** the editor level's outer surface and its extras (see outerOfJs and extrasOf), in Rust */
function outerRust(js, lod, openings, body) {
  const loops = Uint32Array.from(openings.flatMap((o) => o.loopVertexIds)), lens = Uint32Array.from(openings.map((o) => o.loopVertexIds.length));
  const O = new js.WardrobeOuter(lod.positions, lod.indices, lod.rigidGroup ?? new Uint8Array(0), loops, lens, body.pos, body.tri);
  try {
    const st = O.extra_stats(), pieces = [];
    for (let i = 0; i < O.extras(); i++) pieces.push({ tris: Array.from(O.extra_tris(i)), share: st[3 * i], p99: st[3 * i + 1], most: st[3 * i + 2] });
    return { outer: { tris: O.main_tris(), pieces: O.pieces(), off: O.off() }, extra: { pieces, scraps: O.scraps(), scrapShare: O.scrap_share() } };
  } finally { O.free(); }
}

/** the editor level's outer surface, its triangles' ids (see the head) and the pieces found (the JavaScript the Rust
 *  was ported from: --js) */
export function outerOfJs(lod, openings, far) {
  const P3 = lod.positions, T = lod.indices, nv = P3.length / 3, nt = T.length / 3;
  const key = new Map(), weld = new Int32Array(nv);
  for (let v = 0; v < nv; v++) { const k = `${P3[3 * v]},${P3[3 * v + 1]},${P3[3 * v + 2]}`; let w = key.get(k); if (w === undefined) { w = key.size; key.set(k, w); } weld[v] = w; }
  const ek = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
  const barrier = new Set();
  for (const o of openings) { const L = o.loopVertexIds; for (let i = 0; i < L.length; i++) barrier.add(ek(weld[L[i]], weld[L[(i + 1) % L.length]])); }
  const rigid = lod.rigidGroup;
  const edges = new Map();
  for (let t = 0; t < nt; t++) for (let j = 0; j < 3; j++) { const k = ek(weld[T[3 * t + j]], weld[T[3 * t + (j + 1) % 3]]); (edges.get(k) ?? edges.set(k, []).get(k)).push(t); }
  const soft = (t) => !rigid || (rigid[T[3 * t]] === 0 && rigid[T[3 * t + 1]] === 0 && rigid[T[3 * t + 2]] === 0);
  const cen = (t) => [0, 1, 2].map((k) => (P3[3 * T[3 * t] + k] + P3[3 * T[3 * t + 1] + k] + P3[3 * T[3 * t + 2] + k]) / 3);
  const piece = new Int32Array(nt).fill(-1), pieces = [];
  for (let s0 = 0; s0 < nt; s0++) {
    if (piece[s0] >= 0 || !soft(s0)) continue;
    const id = pieces.length, q = [s0], ts = []; piece[s0] = id;
    while (q.length) { const t = q.pop(); ts.push(t); for (let j = 0; j < 3; j++) { const k = ek(weld[T[3 * t + j]], weld[T[3 * t + (j + 1) % 3]]); if (barrier.has(k)) continue; for (const s of edges.get(k)) if (piece[s] < 0 && soft(s)) { piece[s] = id; q.push(s); } } }
    pieces.push(ts);
  }
  const loopEdges = pieces.map(() => 0);
  for (const [k, ts] of edges) if (barrier.has(k)) for (const id of new Set(ts.map((t) => piece[t]).filter((x) => x >= 0))) loopEdges[id]++;
  let pick = -1, bestD = -Infinity;
  pieces.forEach((ts, id) => {
    if (loopEdges[id] < 0.5 * barrier.size) return;
    const step = Math.max(1, Math.floor(ts.length / 400));
    let d = 0, n = 0;
    for (let i = 0; i < ts.length; i += step) { d += far(cen(ts[i])); n++; }
    if (d / n > bestD) { bestD = d / n; pick = id; }
  });
  if (pick < 0) throw new Error('no outer surface: no piece borders half the openings');
  return { tris: Uint32Array.from(pieces[pick]), pieces: pieces.length, off: bestD, soft };
}

/** the main piece's extras: the soft triangles off it by more than EXTRA_OFF that can be seen from outside the person
 *  (a hood's shell, a collar's top, a pocket's face, a hem's band; their linings and undersides left), by
 *  wardrobe_seen_from_outside: EXTRA_SEEN of its rays escaping, past the garment and the body. In pieces (welded by
 *  position), each with its share of the main piece's area and how far it stands off it (the 99th centile and the
 *  most, m); the scraps, under EXTRA_SHARE each (a zip's teeth, a stitch's tab: 1.3 % of a jacket's area in 330
 *  pieces), left out: no level shows them */
const EXTRA_OFF = 0.003, EXTRA_SEEN = 2, EXTRA_RAYS = 48, EXTRA_SHARE = 0.005;
export function extrasOf(js, lod, main, body) {
  const P3 = lod.positions, T = lod.indices, nt = T.length / 3;
  const inMain = new Uint8Array(nt); for (const t of main.tris) inMain[t] = 1;
  const mainIdx = Uint32Array.from([...main.tris].flatMap((t) => [T[3 * t], T[3 * t + 1], T[3 * t + 2]]));
  const midsOf = (ts) => { const m = new Float32Array(3 * ts.length); ts.forEach((t, i) => { for (let k = 0; k < 3; k++) m[3 * i + k] = (P3[3 * T[3 * t] + k] + P3[3 * T[3 * t + 1] + k] + P3[3 * T[3 * t + 2] + k]) / 3; }); return m; };
  const cand = [];
  for (let t = 0; t < nt; t++) if (!inMain[t] && main.soft(t)) cand.push(t);
  const none = { pieces: [], scraps: 0, scrapShare: 0 };
  if (!cand.length) return none;
  const off = js.wardrobe_point_distances(midsOf(cand), P3, mainIdx, CAP);
  const far = cand.filter((_, i) => off[i] > EXTRA_OFF), offOf = new Map(cand.map((t, i) => [t, off[i]]));
  if (!far.length) return none;
  const seen = js.wardrobe_seen_from_outside(P3, T, Uint32Array.from(far), body.pos, body.tri, EXTRA_RAYS, 1.0);
  const tris = far.filter((_, i) => seen[i] >= EXTRA_SEEN);
  // (in pieces: welded by position)
  const key = new Map(), parent = new Map();
  const weld = (v) => { const k = `${P3[3 * v]},${P3[3 * v + 1]},${P3[3 * v + 2]}`; let w = key.get(k); if (w === undefined) { w = key.size; key.set(k, w); parent.set(w, w); } return w; };
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  for (const t of tris) { const a = find(weld(T[3 * t])); for (let k = 1; k < 3; k++) { const c = find(weld(T[3 * t + k])); if (c !== a) parent.set(c, a); } }
  const groups = new Map();
  for (const t of tris) { const r = find(weld(T[3 * t])); (groups.get(r) ?? groups.set(r, []).get(r)).push(t); }
  const area = (t) => { const a = 3 * T[3 * t], b = 3 * T[3 * t + 1], c = 3 * T[3 * t + 2]; const e = [P3[b] - P3[a], P3[b + 1] - P3[a + 1], P3[b + 2] - P3[a + 2]], f = [P3[c] - P3[a], P3[c + 1] - P3[a + 1], P3[c + 2] - P3[a + 2]]; return 0.5 * Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]); };
  const aMain = [...main.tris].reduce((q, t) => q + area(t), 0);
  const { compOf, closed, members } = closedParts(lod, cand, weld);
  const pieces = [], owner = new Map();
  let scraps = 0, scrapShare = 0;
  for (const g of groups.values()) {
    const share = g.reduce((q, t) => q + area(t), 0) / aMain;
    if (share < EXTRA_SHARE) { scraps++; scrapShare += share; continue; }
    // (the closed parts it is seen on, whole; a piece seen on a part another piece is seen on joins it)
    const parts = [...new Set(g.map((t) => compOf.get(t)).filter((c) => closed[c]))];
    const into = parts.map((c) => owner.get(c)).find((p) => p !== undefined);
    const p = into ?? { seen: [], share: 0, parts: new Set() };
    p.seen.push(...g); p.share += share;
    for (const c of parts) { p.parts.add(c); owner.set(c, p); }
    if (!into) pieces.push(p);
  }
  const out = pieces.map((p) => {
    const d = p.seen.map((t) => offOf.get(t)).sort((a, b) => a - b);
    const tris = [...new Set([...p.seen, ...[...p.parts].flatMap((c) => members[c])])].sort((a, b) => a - b);
    return { tris, share: p.share, p99: d[Math.floor(0.99 * (d.length - 1))], most: d.at(-1) };
  });
  out.sort((a, b) => b.share - a.share);
  return { pieces: out, scraps, scrapShare };
}

/** the soft triangles off the main piece (`cand`) in parts, joined through shared edges (welded by position), and
 *  which parts are closed (each edge of it shared by two or more of its triangles: a hood made as a ring of shell,
 *  rim and lining, a hem's band, a pocket's box). An extra seen on a closed part takes the part whole: taking only
 *  its triangles seen from outside left the part's edge ragged where the shell turns into the lining, and the remesh
 *  carried it as a crown of flaps (Adam at scale, items 3 and 4: 717's hood at near, middle and far, 14 Dec 2026) */
function closedParts(lod, cand, weld) {
  const T = lod.indices, parent = new Map(), edges = new Map();
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  for (const t of cand) {
    parent.set(t, t);
    for (let k = 0; k < 3; k++) {
      const a = weld(T[3 * t + k]), b = weld(T[3 * t + (k + 1) % 3]), key = a < b ? `${a},${b}` : `${b},${a}`;
      (edges.get(key) ?? edges.set(key, []).get(key)).push(t);
    }
  }
  for (const ts of edges.values()) for (let i = 1; i < ts.length; i++) { const a = find(ts[0]), b = find(ts[i]); if (a !== b) parent.set(b, a); }
  const compOf = new Map(), members = [], slot = new Map();
  for (const t of cand) {
    const r = find(t);
    if (!slot.has(r)) { slot.set(r, members.length); members.push([]); }
    compOf.set(t, slot.get(r));
    members[slot.get(r)].push(t);
  }
  const closed = members.map(() => true);
  for (const ts of edges.values()) if (ts.length === 1) closed[compOf.get(ts[0])] = false;
  return { compOf, closed, members };
}

/** a mesh for remesh from some of a level's triangles (see remeshMeshOfJs), in Rust */
function remeshMeshOf(js, lod, groups, tris) {
  if (IN_JS) return remeshMeshOfJs(lod, groups, tris);
  const S = new js.WardrobeSubMesh(lod.positions, lod.uvs, lod.indices, Uint32Array.from((groups ?? []).flatMap((g) => [g.material, g.first, g.count])), tris);
  try { return { pos: S.pos(), uv: S.uv(), tri: S.tri(), mat: S.mat() }; } finally { S.free(); }
}

/** a mesh for remesh from some of a level's triangles: its render vertices (split at UV seams already), their UVs,
 *  each triangle's material (the level's groups) (--js) */
function remeshMeshOfJs(lod, groups, tris) {
  const matOf = new Uint32Array(lod.indices.length / 3);
  for (const g of groups ?? [{ material: 0, first: 0, count: matOf.length }]) matOf.fill(g.material, g.first, g.first + g.count);
  const map = new Map(), pos = [], uv = [], tri = new Uint32Array(3 * tris.length), mat = new Uint32Array(tris.length);
  tris.forEach((t, i) => {
    mat[i] = matOf[t];
    for (let k = 0; k < 3; k++) {
      const v = lod.indices[3 * t + k];
      let j = map.get(v);
      if (j === undefined) { j = pos.length / 3; map.set(v, j); pos.push(lod.positions[3 * v], lod.positions[3 * v + 1], lod.positions[3 * v + 2]); uv.push(lod.uvs[2 * v], lod.uvs[2 * v + 1]); }
      tri[3 * i + k] = j;
    }
  });
  return { pos: Float32Array.from(pos), uv: Float32Array.from(uv), tri, mat };
}

/** a step's shape against the outer surface, both ways: [mean, p99, most] of the larger way's, m */
function shapeOf(js, m, fine) {
  const a = js.wardrobe_shape_distance(m.pos, m.tri, fine.pos, fine.tri, CAP);
  const b = js.wardrobe_shape_distance(fine.pos, fine.tri, m.pos, m.tri, CAP);
  return { mean: Math.max(a[0], b[0]), p99: Math.max(a[1], b[1]), most: Math.max(a[2], b[2]), out: [a[0], a[1], a[2]], back: [b[0], b[1], b[2]] };
}

/** a remeshed mesh as a level's cloth (see clothOfJs), in Rust */
function clothOf(js, m, edPos, openings) {
  if (IN_JS) return clothOfJs(m, edPos, openings);
  const loops = Uint32Array.from(openings.flatMap((o) => o.loopVertexIds)), lens = Uint32Array.from(openings.map((o) => o.loopVertexIds.length));
  const C = new js.WardrobeLevelCloth(m.pos, m.uv, Uint32Array.from(m.tri), Uint32Array.from(m.mat), edPos, loops, lens);
  try {
    const which = C.loop_openings(), flat = C.loops(), n = C.loop_lens(), named = [];
    for (let i = 0, at = 0; i < which.length; at += n[i], i++) named.push({ name: openings[which[i]].name, loop: Array.from(flat.subarray(at, at + n[i])) });
    const g = C.groups(), groups = [];
    for (let i = 0; i < g.length; i += 3) groups.push({ material: g[i], first: g[i + 1], count: g[i + 2] });
    return { pos: C.pos(), tri: C.tri(), loops: named, unmatched: C.unmatched(), split: C.split(), uvs: C.uvs(), indices: C.indices(), groups };
  } finally { C.free(); }
}

/** a remeshed mesh as a level's cloth: its vertices welded by position, the openings' loops in them (matched to the
 *  editor level's openings as levelOpenings matches them), and its render vertices with their UVs, by material (--js) */
function clothOfJs(m, edPos, openings) {
  const key = new Map(), weld = new Uint32Array(m.pos.length / 3), pos = [];
  for (let v = 0; v < weld.length; v++) {
    const k = `${m.pos[3 * v]},${m.pos[3 * v + 1]},${m.pos[3 * v + 2]}`;
    let w = key.get(k);
    if (w === undefined) { w = key.size; key.set(k, w); pos.push(m.pos[3 * v], m.pos[3 * v + 1], m.pos[3 * v + 2]); }
    weld[v] = w;
  }
  const P3 = Float32Array.from(pos), tri = Uint32Array.from(m.tri, (v) => weld[v]);
  const loops = P.boundaryLoops(tri).filter((l) => l.length >= 3);
  const pts = openings.map((o) => o.loopVertexIds.map((r) => [edPos[3 * r], edPos[3 * r + 1], edPos[3 * r + 2]]));
  const d = (v, p) => Math.hypot(P3[3 * v] - p[0], P3[3 * v + 1] - p[1], P3[3 * v + 2] - p[2]);
  const cost = pts.map((ps) => loops.map((L) => {
    let a = 0, b = 0;
    for (const p of ps) { let q = Infinity; for (const v of L) q = Math.min(q, d(v, p)); a += q; }
    for (const v of L) { let q = Infinity; for (const p of ps) q = Math.min(q, d(v, p)); b += q; }
    return a / ps.length + b / L.length;
  }));
  const got = openings.map(() => null), used = new Set();
  for (;;) {
    let bo = -1, bl = -1, bc = Infinity;
    cost.forEach((row, o) => { if (!got[o]) row.forEach((x, l) => { if (!used.has(l) && x < bc) { bc = x; bo = o; bl = l; } }); });
    if (bo < 0) break;
    got[bo] = loops[bl]; used.add(bl);
  }
  const named = openings.flatMap((o, k) => (got[k] ? [{ name: o.name, loop: got[k] }] : []));
  // the render vertices: a welded vertex with its UV, the triangles by material (as compute's renderSplit orders them)
  const nt = m.tri.length / 3;
  const order = Array.from({ length: nt }, (_, t) => t).sort((a, b) => m.mat[a] - m.mat[b] || a - b);
  const ids = new Map(), split = [], uvs = [], indices = [], groups = [];
  for (const t of order) {
    if (!groups.length || groups.at(-1).material !== m.mat[t]) groups.push({ material: m.mat[t], first: indices.length / 3, count: 0 });
    groups.at(-1).count++;
    for (let k = 0; k < 3; k++) {
      const v = m.tri[3 * t + k], c = weld[v], u = m.uv[2 * v], w = m.uv[2 * v + 1], kk = `${c},${u},${w}`;
      let r = ids.get(kk);
      if (r === undefined) { r = split.length; ids.set(kk, r); split.push(c); uvs.push(u, w); }
      indices.push(r);
    }
  }
  return { pos: P3, tri, loops: named, unmatched: loops.length - used.size, split: Uint32Array.from(split), uvs: Float32Array.from(uvs), indices: Uint32Array.from(indices), groups };
}

/** one garment: its steps, its choices, and (unless --check) its new levels written */
export function remeshGarment(id) {
  const dir = `${ROOT}/${id}`;
  const man = JSON.parse(readFileSync(`${dir}/garment.json`, 'utf8'));
  const band = id.split('/').at(-2);
  const sex = man.authoredOn?.sex ?? 0.5;
  const { ctx, body } = B.referenceOf(band, sex);
  const js = ctx.js;
  const edEntry = man.lods.find((l) => l.level === 'editor');
  const ed = readLod(`${dir}/${edEntry.file}`);
  const t0 = performance.now();
  let outer, extra;
  if (IN_JS) { outer = outerOfJs(ed, man.openings, farOf(body)); extra = extrasOf(js, ed, outer, body); }
  else ({ outer, extra } = outerRust(js, ed, man.openings, body));
  const tOuter = performance.now() - t0;
  let tCloth = 0;
  // each level's outer surface: the main piece, and the extra pieces leaving out would break its bound; and its steps,
  // each from the one before (one chain a surface)
  const chains = new Map();
  let turned = 0;
  const chainOf = (name) => {
    const [b99, bMost] = BOUND[name];
    const keep = extra.pieces.filter((x) => x.most > LAYER && (x.p99 > b99 || x.most > bMost));
    const k = keep.map((x) => extra.pieces.indexOf(x)).join(',');
    if (chains.has(k)) return chains.get(k);
    const fine = remeshMeshOf(js, ed, edEntry.groups, Uint32Array.from([...outer.tris, ...keep.flatMap((x) => x.tris)]));
    // (its pieces turned to face away from the body: eight skirts and dresses have the shell wound to face it, which
    // their double-sided cloth hides; remeshed from the shell alone their levels faced the hips, and the stand-off
    // pushed them in. outer.rs face_out)
    const fo = js.wardrobe_face_out(fine.pos, fine.tri, body.pos, body.tri, FACE_NEAR);
    fine.tri = fo.slice(0, fo.length - 1);
    turned = Math.max(turned, fo[fo.length - 1]);
    const steps = [{ m: fine, n: fine.tri.length / 3, shape: { mean: 0, p99: 0, most: 0 } }];
    let m = fine;
    for (const s of STEPS) {
      const t = Math.round(s * fine.tri.length / 3);
      if (t < 16) break;
      const r = RED.reduceKeepUvBy(m, t, 40);
      const n = r.tri.length / 3;
      if (n >= steps.at(-1).n) break;
      m = { pos: r.pos, uv: r.uv, tri: r.tri, mat: r.mat };
      steps.push({ m, n, shape: shapeOf(js, m, fine) });
      if (n > 1.3 * t) break;
    }
    const c = { fine, steps, pieces: keep.length };
    chains.set(k, c);
    return c;
  };
  for (const name of ONLY) chainOf(name);
  const tRemesh = performance.now() - t0;
  // (compute's landmarks for the skin's transfer, the recipe's hang slit)
  const lm = JSON.stringify(Object.fromEntries(Object.entries(ctx.ref.landmarks).filter(([, p]) => p).map(([k, p]) => [k, Array.from(p)])));
  const recipe = existsSync(`${dir}/recipe.json`) ? B.R.checkRecipe(JSON.parse(readFileSync(`${dir}/recipe.json`, 'utf8'))) : null;
  const hangSlit = recipe ? B.MAKE.hangSlitOf(recipe, body) : undefined;
  const rigidCount = man.rigidGroups.reduce((q, r) => Math.max(q, r.id), 0);
  const out = { id, outer: { main: outer.tris.length, pieces: outer.pieces, offMm: +(1000 * outer.off).toFixed(1), extras: extra.pieces.map((x) => ({ triangles: x.tris.length, share: +(100 * x.share).toFixed(2), p99Mm: +(1000 * x.p99).toFixed(1), mostMm: +(1000 * x.most).toFixed(1) })), scraps: extra.scraps, scrapShare: +(100 * extra.scrapShare).toFixed(2), turned }, levels: [], msRemesh: Math.round(tRemesh) };
  const files = [];
  for (const name of ONLY) {
    const li = LEVELS.indexOf(name), entry = man.lods.find((l) => l.level === name);
    if (!entry) continue;
    const was = entry.was ?? { file: entry.file, vertexCount: entry.vertexCount, triangleCount: entry.triangleCount, groups: entry.groups, openings: entry.openings };
    const live = readLod(`${dir}/${was.file}`);
    // (the hide by base vertex, HGLD_FLAG_HIDE_VERTICES: its triangles on the body's level as cut now)
    const byVertex = live.flags & LOD.HGLD_FLAG_HIDE_VERTICES;
    const mask = byVertex ? js.wardrobe_hide_level(ctx.HL, li, live.bodyHideMask) : live.bodyHideMask;
    const target = Math.max(24, bits(mask));
    const [b99, bMost] = BOUND[name];
    const { steps, fine, pieces } = chainOf(name);
    const fits = (s) => s.shape.p99 <= b99 && s.shape.most <= bMost;
    const at = steps.findIndex((s) => s.n <= target);
    let pick = at >= 0 && fits(steps[at]) ? at : -1;
    if (pick < 0) { for (let i = 0; i < steps.length; i++) if (fits(steps[i])) pick = i; }
    if (pick < 0) pick = 0;
    const s = steps[pick];
    const tc = performance.now(), c = clothOf(js, s.m, ed.positions, man.openings);
    tCloth += performance.now() - tc;
    const t1 = performance.now();
    const X = new js.WardrobeGarment(c.pos, c.tri, new Uint8Array(c.pos.length / 3), new Uint8Array(0), Uint32Array.from(c.loops.flatMap((o) => o.loop)), man.category, man.fitTemplate);
    let bytes;
    try {
      X.set_detail(DETAIL);
      const { cages } = P.bindLevel(ctx, X, { loops: c.loops, hangSlit, made: true, lm });
      bytes = X.lod(ctx.W, li, 2, c.split, c.uvs, c.indices, cages, mask, ctx.bodyTriangles[li], rigidCount);
      if (byVertex) bytes = LOD.hideByVertex(bytes, live.bodyHideMask);
    } finally { X.free(); }
    const lod = LOD.readLod(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const openings = P.levelOpenings(ed.positions, man.openings, lod);
    const file = `${id.split('/').at(-1)}.${name}.remesh.hgld`;
    out.levels.push({
      level: name, surface: fine.tri.length / 3, pieces, steps: steps.map((x) => `${x.n}:${(1000 * x.shape.p99).toFixed(1)}/${(1000 * x.shape.most).toFixed(1)}`).join(' '), target, chosen: s.n, why: pick === at ? 'at its target' : pick > at && at >= 0 ? 'past its target (none at it within the bound)' : 'the last within its bound',
      shapeMm: [+(1000 * s.shape.mean).toFixed(2), +(1000 * s.shape.p99).toFixed(1), +(1000 * s.shape.most).toFixed(1)],
      before: { triangles: was.triangleCount, vertices: was.vertexCount, bytes: readFileSync(`${dir}/${was.file}`).length },
      after: { triangles: c.indices.length / 3, vertices: c.split.length, bytes: bytes.length, sha1: createHash('sha1').update(bytes).digest('hex').slice(0, 16) },
      openings: `${c.loops.length} of ${man.openings.length}${c.unmatched ? `, ${c.unmatched} loops left over` : ''}`, ms: Math.round(performance.now() - t1),
    });
    files.push({ name, file, bytes, entry: { level: name, file, vertexCount: c.split.length, triangleCount: c.indices.length / 3, groups: c.groups, ...(openings.length ? { openings } : {}), detail: DETAIL, was } });
  }
  // (the ported parts' own time: the outer surface and its extras, the remeshed meshes made a level's cloth)
  out.msOuter = +tOuter.toFixed(2);
  out.msCloth = +tCloth.toFixed(2);
  if (!CHECK && files.length) {
    const bk = `${BACKUP}/${id}`;
    if (!existsSync(`${bk}/garment.json`)) { mkdirSync(bk, { recursive: true }); copyFileSync(`${dir}/garment.json`, `${bk}/garment.json`); }
    for (const f of files) {
      writeFileSync(`${dir}/${f.file}`, f.bytes);
      const k = man.lods.findIndex((l) => l.level === f.name);
      man.lods[k] = f.entry;
    }
    writeFileSync(`${dir}/garment.json`, JSON.stringify(man, null, 1) + '\n');
  }
  return out;
}

if (process.argv[1].endsWith('remesh_levels.mjs')) {
  let ids = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--root', '--only', '--detail'].includes(args[i - 1])));
  if (args.includes('--all')) {
    ids = [];
    for (const band of readdirSync(`${ROOT}/bespoke`)) for (const g of readdirSync(`${ROOT}/bespoke/${band}`)) if (existsSync(`${ROOT}/bespoke/${band}/${g}/garment.json`)) ids.push(`${band}/${g}`);
  }
  for (const id of ids) {
    try {
      const r = remeshGarment(`bespoke/${id.replace(/^bespoke\//, '')}`);
      console.log(JSON.stringify(r));
    } catch (e) { console.log(JSON.stringify({ id, error: String(e?.stack ?? e) })); }
  }
}
