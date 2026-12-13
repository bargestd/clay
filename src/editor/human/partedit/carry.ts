// An edit carried to the other line's copy (Kobina, 29 Nov 2026, of the men's and women's garments: "Carry to the
// other": an edit on one carries to the other, which can still be fixed on its own). The two reference bodies are one
// mesh at two shapes, so a point near one body has its place near the other (BodyPose: each body point's turn and move
// from one to the other). What is carried is what changed since the editor opened: each piece's points moved as the
// points of the same piece nearest them moved here (the move turned with the body there), the buttons and the buckle by
// their moves, the pieces made here placed on the other body (and the cloth made again, a remesh or a mirror, placed
// there whole), those taken away taken away. The other's own hand edits
// stay under it; faces added or taken away inside a piece are not carried.
import * as THREE from 'three';
import type { Copy, CopyLevel, CopyPiece } from '../../../human/wardrobe/bespoke/copy';
import type { Hand, HandLevel } from '../../../human/wardrobe/bespoke/hand';
import { BodyPose, type BodyFile } from './body';
import { buckleMoved, buttonMoved, handOf, type Changes } from './garment';

/** each of points `pts` moved as points `from` nearest it moved to `to` (null: its nearest is gone), by the nearest four */
function moveAt(from: ArrayLike<number>, to: ArrayLike<number>, x: number, y: number, z: number): [number, number, number] | null {
  const n = from.length / 3, best: [number, number][] = [];
  for (let v = 0; v < n; v++) {
    const d = (from[v * 3] - x) ** 2 + (from[v * 3 + 1] - y) ** 2 + (from[v * 3 + 2] - z) ** 2;
    if (best.length < 4) { best.push([d, v]); best.sort((a, b) => a[0] - b[0]); } else if (d < best[3][0]) { best[3] = [d, v]; best.sort((a, b) => a[0] - b[0]); }
  }
  if (!best.length || Number.isNaN(to[best[0][1] * 3])) return null;
  let s = 0, dx = 0, dy = 0, dz = 0;
  for (const [d, v] of best) {
    if (Number.isNaN(to[v * 3])) continue;
    const w = 1 / (d + 1e-10);
    s += w; dx += w * (to[v * 3] - from[v * 3]); dy += w * (to[v * 3 + 1] - from[v * 3 + 1]); dz += w * (to[v * 3 + 2] - from[v * 3 + 2]);
  }
  return [dx / s, dy / s, dz / s];
}

/** a piece of the other's (`L`, its points in the other's frame) moved as the piece here moved */
function carried<T extends { pos: number[]; tri: number[]; uv: number[] }>(L: T, from: number[], to: Float64Array, back: BodyPose, fwd: BodyPose, openings?: Record<string, number[]>): { piece: T; openings?: Record<string, number[]>; moved: number } {
  const n = L.pos.length / 3, map = new Int32Array(n).fill(-1), pos: number[] = [], q = [0, 0, 0], F = new THREE.Matrix4(), d = new THREE.Vector3(), p = new THREE.Vector3();
  let moved = 0;
  for (let v = 0; v < n; v++) {
    const x = L.pos[v * 3], y = L.pos[v * 3 + 1], z = L.pos[v * 3 + 2];
    // (where it is on this body, the move there, the move turned as the body turns to the other's)
    back.carry(0, x, y, z, back.nearest(x, y, z), q, 0);
    const m = moveAt(from, to, q[0], q[1], q[2]);
    if (!m) continue;
    fwd.frameAt(0, p.set(q[0], q[1], q[2]), F);
    d.set(m[0], m[1], m[2]).transformDirection(F).multiplyScalar(Math.hypot(m[0], m[1], m[2]));
    if (d.lengthSq() > 1e-12) moved++;
    map[v] = pos.length / 3;
    pos.push(x + d.x, y + d.y, z + d.z);
  }
  const tri: number[] = [], uv: number[] = [];
  for (let t = 0; t < L.tri.length / 3; t++) {
    const a = map[L.tri[t * 3]], b = map[L.tri[t * 3 + 1]], c = map[L.tri[t * 3 + 2]];
    if (a < 0 || b < 0 || c < 0) continue;
    tri.push(a, b, c);
    uv.push(...L.uv.slice(t * 6, t * 6 + 6));
  }
  const op = openings ? Object.fromEntries(Object.entries(openings).map(([k, loop]) => [k, loop.map((v) => map[v]).filter((v) => v >= 0)])) : undefined;
  return { piece: { ...L, pos, tri, uv }, ...(op ? { openings: op } : {}), moved };
}

/** the other's hand edits with this session's changes carried to them, and what was carried, in words */
export function carryTo(c: Changes, here: BodyFile, other: { file: string; copy: Copy; hand0: Hand | null; body: BodyFile }): { hand: Hand; said: string[]; missed: string[] } {
  const fwd = new BodyPose({ sex: here.sex, rest: here.rest, tri: here.tri, poses: ['other'], posed: [other.body.rest] });
  const back = new BodyPose({ sex: other.body.sex, rest: other.body.rest, tri: other.body.tri, poses: ['here'], posed: [here.rest] });
  const levels: HandLevel[] = other.copy.levels.map(() => ({ parts: {}, buttons: {} }));
  const said: string[] = [], missed: string[] = [];
  const find = (L: CopyLevel, name: string, kind: 'main' | 'part') => (kind === 'main' ? L.main : L.parts.find((p) => p.name === name) ?? null);
  for (const m of c.moves) {
    let any = false;
    other.copy.levels.forEach((L, li) => {
      const P = find(L, m.name, m.kind);
      if (!P) return;
      any = true;
      if (m.kind === 'main') { const main = P as CopyLevel['main'], r = carried(main, m.from, m.to, back, fwd, main.openings); levels[li].main = { ...r.piece, openings: r.openings ?? {} }; }
      else levels[li].parts![m.name] = carried(P as CopyPiece, m.from, m.to, back, fwd).piece;
    });
    (any ? said : missed).push(m.name);
  }
  const F1 = new THREE.Matrix4(), F2 = new THREE.Matrix4();
  for (const r of c.rigid) {
    let any = false;
    other.copy.levels.forEach((L, li) => {
      // (the move here, seen from the other body: to this body at the piece, moved, back to the other's where it went)
      const at = r.kind === 'button' ? L.buttons.find((b) => b.name === r.name)?.c : L.buckle?.c;
      if (!at) return;
      any = true;
      const p = new THREE.Vector3(...at);
      back.frameAt(0, p, F1);
      const there = p.clone().applyMatrix4(F1).applyMatrix4(r.M);
      fwd.frameAt(0, there, F2);
      const M = F2.clone().multiply(r.M).multiply(F1);
      if (r.kind === 'button') levels[li].buttons![r.name] = buttonMoved(L.buttons.find((b) => b.name === r.name)!, M);
      else levels[li].buckle = buckleMoved(L.buckle!, M);
    });
    (any ? said : missed).push(r.name);
  }
  for (const mk of c.made) {
    const pos = mk.piece.pos.slice(), q = [0, 0, 0];
    for (let v = 0; v < pos.length / 3; v++) { fwd.carry(0, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2], fwd.nearest(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]), q, 0); pos[v * 3] = q[0]; pos[v * 3 + 1] = q[1]; pos[v * 3 + 2] = q[2]; }
    for (const L of levels) L.parts![mk.name] = { ...mk.piece, pos };
    said.push(mk.name);
  }
  if (c.mainMade) {
    // (the cloth made again here: placed on the other body as the pieces made here are, its openings the same points)
    const main = c.mainMade, pos = main.pos.slice(), q = [0, 0, 0];
    for (let v = 0; v < pos.length / 3; v++) { fwd.carry(0, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2], fwd.nearest(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]), q, 0); pos[v * 3] = q[0]; pos[v * 3 + 1] = q[1]; pos[v * 3 + 2] = q[2]; }
    const there = { ...main, pos, openings: Object.fromEntries(Object.entries(main.openings).map(([k, l]) => [k, l.slice()])) };
    for (const L of levels) L.main = there;
    said.push('cloth');
  }
  const removed = c.removed.filter((n) => other.copy.levels[0].parts.some((p) => p.name === n) || other.copy.levels[0].buttons.some((b) => b.name === n) || (n === 'buckle' && !!other.copy.levels[0].buckle));
  if (removed.includes('buckle')) for (const L of levels) L.buckle = null;
  // (the stitching placed on the other body as the pieces made here are; the looks and the outlines' stitching as
  // they are: a piece has the same name on both)
  const stitches = c.stitches?.map((x) => ({ ...x, lines: x.lines.map((l) => {
    const pts = l.pts.slice(), q = [0, 0, 0];
    for (let v = 0; v < pts.length / 3; v++) { fwd.carry(0, pts[v * 3], pts[v * 3 + 1], pts[v * 3 + 2], fwd.nearest(pts[v * 3], pts[v * 3 + 1], pts[v * 3 + 2]), q, 0); pts[v * 3] = q[0]; pts[v * 3 + 1] = q[1]; pts[v * 3 + 2] = q[2]; }
    return { ...l, pts };
  }) }));
  if (c.looks) said.push('the fabrics');
  if (stitches) said.push('the stitching');
  if (c.outline) said.push('the outlines\' stitching');
  const hand = handOf(other.file, other.hand0, { levels, removed, from: c.from, moves: [], rigid: [], made: [], said: [], ...(c.looks ? { looks: c.looks } : {}), ...(stitches ? { stitches } : {}), ...(c.outline ? { outline: c.outline } : {}) });
  return { hand, said: [...said, ...removed], missed };
}
