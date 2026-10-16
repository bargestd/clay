// Hedges drawn in the editor (Kobina, 16 Oct 2026: "hedges drawing, adding, editing using paths, with reasonable
// customisations; procedural and very cheap"; src/gen/lines.ts cuts them by chunk). A hedge is its section (a clipped
// box, rounded, or wider at the foot than the top) swept along the ground, its foot in the ground on both sides. What
// makes it a hedge and not a green wall is in two places, both nearly free: here, the section is pushed in and out by
// a noise along the hedge (a loose hedge's lumps are big, a clipped one's a centimetre or two), so its outline is not
// a ruler's; and in the shader (src/render/lines.ts), the leaves: clusters and leaves from noise on the surface, a
// relief from them, shade in the gaps, the darker foot, the new growth on top and the flowers.
// A section every 50 cm (every 1.5 m on a hedge clipped flat): 9 to 11 vertices each, about 20 to 36 triangles a metre.
import type { HedgeLine } from '../data/worldEdits';
import type { TerrainSampler } from './terrainSampler';
import { boundsOf, f32, i8, runsIn, u8, type Indexed } from './lines';

export interface HedgeMesh {
  positions: Float32Array; normals: Int8Array; uvs: Float32Array;
  /** plant (src/data/worldEdits.ts HEDGE_PLANTS), flowers, trim (0..255), and the height up the hedge (0..255 = 0..1) */
  attrs: Uint8Array;
  indices: Uint16Array | Uint32Array; bounds: Float32Array;
}

/** a section's outline (o across from the left, z up), as shares of the half-width and the height, foot to foot */
const SHAPES: readonly (readonly [number, number])[][] = [
  // clipped box, its shoulders just rounded
  [[1, -0.08], [1, 0.45], [1, 0.86], [0.86, 1], [0.32, 1], [-0.32, 1], [-0.86, 1], [-1, 0.86], [-1, 0.45], [-1, -0.08]],
  // rounded
  [[0.88, -0.08], [1, 0.36], [0.95, 0.66], [0.76, 0.88], [0.42, 0.98], [0, 1], [-0.42, 0.98], [-0.76, 0.88], [-0.95, 0.66], [-1, 0.36], [-0.88, -0.08]],
  // wider at the foot (clipped so the light reaches its lower leaves)
  [[1, -0.08], [0.86, 0.48], [0.72, 0.88], [0.6, 1], [0.2, 1], [-0.2, 1], [-0.6, 1], [-0.72, 0.88], [-0.86, 0.48], [-1, -0.08]],
];

/** smooth value noise along the hedge, -1..1, its own for each `salt` */
function noise1(x: number, salt: number): number {
  const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
  const h = (k: number) => { let v = Math.imul((k + salt * 7919) | 0, 2654435761) >>> 0; v ^= v >>> 15; v = Math.imul(v, 2246822519) >>> 0; v ^= v >>> 13; return (v / 4294967296) * 2 - 1; };
  return h(i) + (h(i + 1) - h(i)) * s;
}

export function buildHedges(list: Indexed<HedgeLine>[], rect: readonly [number, number, number, number], terrain: TerrainSampler): HedgeMesh | null {
  const pos = f32(), nrm = i8(), uv = f32(), att = u8(), idx: number[] = [];
  let nv = 0;
  for (const il of list) {
    const l = il.line, shape = SHAPES[Math.min(SHAPES.length - 1, Math.max(0, l.shape | 0))];
    const hw = Math.max(0.15, l.w / 2), H = Math.max(0.3, l.h), trim = Math.min(1, Math.max(0, l.trim));
    const every = trim > 0.92 ? 1.5 : 0.5;
    const runs = runsIn(il, rect, (_x0, _y0, _x1, _y1, len) => { const n = Math.ceil(len / every), o: number[] = []; for (let k = 1; k < n; k++) o.push((len * k) / n); return o; });
    if (!runs.length) continue;
    // lumps: the hedge's height and its sides' bulges wander along it, as much as it is let grow
    const lump = (1 - trim) * 0.16 * Math.min(H, 2 * hw) + 0.012, seed = il.seed % 10007;
    const P = shape.length, u0 = (seed % 997) * 0.53;
    // the outline's own normals (o, z), each the mean of its two edges'
    const n2: [number, number][] = shape.map((_, k) => {
      let no = 0, nz = 0;
      for (const [a, b] of [[k - 1, k], [k, k + 1]]) {
        if (a < 0 || b >= P) continue;
        const dO = (shape[b][0] - shape[a][0]) * hw, dZ = (shape[b][1] - shape[a][1]) * H, len = Math.hypot(dO, dZ) || 1;
        // (going over the top from the left foot: the outside is on the right of the way)
        no += dZ / len; nz += -dO / len;
      }
      const len = Math.hypot(no, nz) || 1;
      return [no / len, nz / len];
    });
    const attrs = [Math.min(255, l.plant | 0), Math.round(Math.min(1, Math.max(0, l.flowers)) * 255), Math.round(trim * 255)];
    for (const run of runs) {
      let prev = -1;
      for (const st of run) {
        const gl = terrain.heightAt(st.x + st.nx * st.m * hw, st.y + st.ny * st.m * hw), gr = terrain.heightAt(st.x - st.nx * st.m * hw, st.y - st.ny * st.m * hw);
        const g = terrain.heightAt(st.x, st.y), foot = Math.min(gl, gr, g);
        const u = st.u + u0;
        const tall = 1 + (lump / H) * noise1(u * 0.9, seed) * 1.4;
        const base = nv;
        let v = 0;
        for (let k = 0; k < P; k++) {
          const [so, sz] = shape[k];
          // the foot at the ground on its own side (a hedge across a slope stands into it), the top over the middle
          const ground = so > 0 ? gl + (g - gl) * (1 - so) : gr + (g - gr) * (1 + so);
          const bulge = sz > 0.05 ? lump * noise1(u * 1.6 + k * 3.7, seed + k) : 0;
          const o = so * hw + n2[k][0] * bulge, z = sz < 0 ? Math.min(foot, ground) + sz * H : ground + sz * H * tall + n2[k][1] * bulge;
          pos.push(st.x + st.nx * st.m * o, z, -(st.y + st.ny * st.m * o));
          // normal: the outline's, turned to the line's way (three.js axes)
          nrm.push(Math.round(st.nx * n2[k][0] * 127), Math.round(n2[k][1] * 127), Math.round(-st.ny * n2[k][0] * 127));
          if (k > 0) v += Math.hypot((shape[k][0] - shape[k - 1][0]) * hw, (shape[k][1] - shape[k - 1][1]) * H);
          uv.push(u, v);
          att.push(attrs[0], attrs[1], attrs[2], Math.round(Math.min(1, Math.max(0, sz)) * 255));
          nv++;
        }
        if (prev >= 0) {
          // (left foot over the top to the right foot, with the line's way: wound counter-clockwise seen from outside)
          for (let k = 0; k + 1 < P; k++) idx.push(prev + k, base + k + 1, base + k, prev + k, prev + k + 1, base + k + 1);
        }
        // the hedge's ends: its outline closed round the middle of its section
        if (st.end !== 0) {
          const c = nv, tx = st.ny, ty = -st.nx, sgn = st.end < 0 ? -1 : 1;
          pos.push(st.x, g + H * 0.45, -st.y);
          nrm.push(Math.round(tx * sgn * 127), 0, Math.round(-ty * sgn * 127));
          uv.push(u, v * 0.5);
          att.push(attrs[0], attrs[1], attrs[2], 115);
          nv++;
          for (let k = 0; k + 1 < P; k++) {
            if (sgn < 0) idx.push(c, base + k + 1, base + k); else idx.push(c, base + k, base + k + 1);
          }
        }
        prev = base;
      }
    }
  }
  if (!nv) return null;
  const positions = pos.out();
  return { positions, normals: nrm.out(), uvs: uv.out(), attrs: att.out(), indices: nv < 65536 ? new Uint16Array(idx) : new Uint32Array(idx), bounds: boundsOf(positions) };
}
