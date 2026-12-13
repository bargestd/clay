// Pins by hand on the live cloth (Kobina, 26 Nov: "I see that you placed pins for the draping. I should be able to do
// same. add tools and settings for that to the new tab"). The live cloth carries its cloth by rule (runtime/live.ts:
// the support opening's band where it sits on the body, and cloth resting on skin that faces up); the Garment tab's
// Physics shows those pins on the garments, turns either rule off for a garment, and pins or frees the cloth where the
// picture is clicked (src/editor/human/wardrobe/pins.ts).
//
// A pin is a spot on the garment's pattern: its UVs where it was clicked (a made garment's are metres on the cloth; an
// artist's are measured, uvMetres) and a radius in metres. So it stays where it was put through a refit, another body
// or a top made again: the render vertices within it are found again each time (pinVertices). A pin carries the cloth
// there with the body, as the rules' pins are carried; a freeing pin (`off`) takes the rules' pins there away. In order:
// a later one wins.
//
// Here: a pin's render vertices on a garment as fitted, the window's and a spawned person's (spawn.ts) alike.
import type { GarmentPin } from '../../contract';
import type { FittedGarment } from './fitter';

const metres = new WeakMap<FittedGarment, number>();
/** metres on the cloth a UV unit (the median over its triangles of their area's to their UVs' area, square-rooted; a
 *  made garment's about 1) */
export function uvMetres(g: FittedGarment): number {
  let m = metres.get(g);
  if (m !== undefined) return m;
  const P = g.positions, U = g.uvs, I = g.index, r: number[] = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const e1 = [P[3 * b] - P[3 * a], P[3 * b + 1] - P[3 * a + 1], P[3 * b + 2] - P[3 * a + 2]], e2 = [P[3 * c] - P[3 * a], P[3 * c + 1] - P[3 * a + 1], P[3 * c + 2] - P[3 * a + 2]];
    const A = Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) / 2;
    const Auv = Math.abs((U[2 * b] - U[2 * a]) * (U[2 * c + 1] - U[2 * a + 1]) - (U[2 * c] - U[2 * a]) * (U[2 * b + 1] - U[2 * a + 1])) / 2;
    if (A > 1e-12 && Auv > 1e-14) r.push(Math.sqrt(A / Auv));
  }
  r.sort((x, y) => x - y);
  m = r.length ? r[r.length >> 1] : 1;
  metres.set(g, m);
  return m;
}

/** the render vertex nearest a pin's UVs, if within its radius (else -1) */
export function spotOf(g: FittedGarment, p: { u: number; v: number; r: number }): number {
  const n = g.uvs.length / 2, U = g.uvs;
  let at = -1, best = (p.r / uvMetres(g)) ** 2;
  for (let v = 0; v < n; v++) {
    const du = U[2 * v] - p.u, dv = U[2 * v + 1] - p.v, d = du * du + dv * dv;
    if (d <= best) { best = d; at = v; }
  }
  return at;
}

/** how far apart two spots are on the garment as fitted, in metres (Infinity if either is not found) */
export function spotGap(g: FittedGarment, a: { u: number; v: number; r: number }, b: { u: number; v: number; r: number }): number {
  const i = spotOf(g, a), j = spotOf(g, b), P = g.positions;
  return i < 0 || j < 0 ? Infinity : Math.hypot(P[3 * i] - P[3 * j], P[3 * i + 1] - P[3 * j + 1], P[3 * i + 2] - P[3 * j + 2]);
}

/** a garment's pins as its render vertices: those pinned and those freed, after every pin in order. A pin's spot is
 *  found by its UVs (the vertex nearest them, if within its radius: so it is found again through a refit), and it
 *  takes the vertices within its radius of there on the garment as fitted, so a pin on a seam catches both of its
 *  panels as the ring drew it (their UVs apart) */
export function pinVertices(g: FittedGarment, pins: readonly GarmentPin[]): { pins: Uint32Array; unpins: Uint32Array } {
  const n = g.uvs.length / 2, state = new Int8Array(n), P = g.positions;
  for (const p of pins) {
    const at = spotOf(g, p);
    if (at < 0) continue;
    const x = P[3 * at], y = P[3 * at + 1], z = P[3 * at + 2], r2 = p.r * p.r, mark = p.off ? -1 : 1;
    for (let v = 0; v < n; v++) {
      const dx = P[3 * v] - x, dy = P[3 * v + 1] - y, dz = P[3 * v + 2] - z;
      if (dx * dx + dy * dy + dz * dz <= r2) state[v] = mark;
    }
  }
  const on: number[] = [], off: number[] = [];
  for (let v = 0; v < n; v++) if (state[v] > 0) on.push(v); else if (state[v] < 0) off.push(v);
  return { pins: Uint32Array.from(on), unpins: Uint32Array.from(off) };
}
