// Hedges drawn in the editor (Kobina, 16 Oct 2026: "hedges drawing, adding, editing using paths, with reasonable
// customisations; procedural and very cheap"; and then: "fake leaves like the trees do, and look really good on High
// and Ultra without sacrificing performance"; src/gen/lines.ts cuts them by chunk). A hedge is built as the trees'
// canopies are (src/render/vegetation.ts): a solid lumpy core with leaf cards over it.
//   core   its section (a clipped box, rounded, or wider at the foot than the top) swept along the ground, its foot in
//          the ground on both sides, pushed in and out by a noise along it (a loose hedge's lumps are big, a clipped
//          one's a centimetre or two). Drawn with the trees' leaf atlas as their cores are (leaf coverage on the solid
//          mass, a ragged silhouette), or, where the atlas is not loaded, with a noise shader.
//   cards  (High and Ultra) leaf-spray quads fixed over the core's surface, facing out of it with a tilt and a roll of
//          their own, a few centimetres in or out of it, each a tile of the leaf atlas; ranked so the shader shows
//          fewer, larger ones further away (and none on the far side); some in the plant's flower colour. 24 bytes a
//          card, instanced: one draw a chunk.
// A section every 50 cm (every 1.5 m on a hedge clipped flat): 9 to 11 vertices each, about 20 to 36 triangles a
// metre; cards about 85 a metre on a 1.2 x 0.8 m hedge.
import type { HedgeLine } from '../data/worldEdits';
import { HEDGE_PLANTS } from '../data/worldEdits';
import type { TerrainSampler } from './terrainSampler';
import { boundsOf, f32, i8, runsIn, u8, type Indexed, type Station } from './lines';

export interface HedgeMesh {
  positions: Float32Array; normals: Int8Array; uvs: Float32Array;
  /** plant (src/data/worldEdits.ts HEDGE_PLANTS), flowers, trim (0..255), and the height up the hedge (0..255 = 0..1) */
  attrs: Uint8Array;
  indices: Uint16Array | Uint32Array; bounds: Float32Array;
  /** the leaf cards, one record each (null: none asked for) */
  cards: HedgeCards | null;
}

/** leaf cards: their centres (three.js axes); facing (int8 x, y, z) and roll (int8, x pi); size (x 200 m),
 *  tile | bloom << 2 | plant << 3, exposure and rank (0..255); variation, height up the hedge (0..255) */
export interface HedgeCards { centre: Float32Array; facing: Int8Array; prm: Uint8Array; vary: Uint8Array; count: number; bounds: Float32Array }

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

/** a small deterministic random stream (mulberry32) */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** the outline's own normals (o, z), each the mean of its two edges', going over the top from the left foot */
function outlineNormals(shape: readonly (readonly [number, number])[], hw: number, H: number): [number, number][] {
  const P = shape.length;
  return shape.map((_, k) => {
    let no = 0, nz = 0;
    for (const [a, b] of [[k - 1, k], [k, k + 1]]) {
      if (a < 0 || b >= P) continue;
      const dO = (shape[b][0] - shape[a][0]) * hw, dZ = (shape[b][1] - shape[a][1]) * H, len = Math.hypot(dO, dZ) || 1;
      no += dZ / len; nz += -dO / len;
    }
    const len = Math.hypot(no, nz) || 1;
    return [no / len, nz / len];
  });
}

export function buildHedges(list: Indexed<HedgeLine>[], rect: readonly [number, number, number, number], terrain: TerrainSampler, withCards = false): HedgeMesh | null {
  const pos = f32(), nrm = i8(), uv = f32(), att = u8(), idx: number[] = [];
  const cc = f32(), cf = i8(), cp = u8(), cv = u8();
  let nv = 0, nc = 0;
  for (const il of list) {
    const l = il.line, shape = SHAPES[Math.min(SHAPES.length - 1, Math.max(0, l.shape | 0))];
    const hw = Math.max(0.15, l.w / 2), H = Math.max(0.3, l.h), trim = Math.min(1, Math.max(0, l.trim));
    const every = trim > 0.92 && !withCards ? 1.5 : 0.5;
    const runs = runsIn(il, rect, (_x0, _y0, _x1, _y1, len) => { const n = Math.ceil(len / every), o: number[] = []; for (let k = 1; k < n; k++) o.push((len * k) / n); return o; });
    if (!runs.length) continue;
    // lumps: the hedge's height and its sides' bulges wander along it, as much as it is let grow
    const lump = (1 - trim) * 0.16 * Math.min(H, 2 * hw) + 0.012, seed = il.seed % 10007;
    const P = shape.length, u0 = (seed % 997) * 0.53;
    const n2 = outlineNormals(shape, hw, H);
    const plant = Math.min(31, Math.max(0, l.plant | 0)), flowers = Math.min(1, Math.max(0, l.flowers)), lift = l.lift ?? 0;
    const attrs = [plant, Math.round(flowers * 255), Math.round(trim * 255)];
    /** the section at `st` (a station, or a point between two): its outline's points (o, z), and its ground */
    const section = (st: Station) => {
      const gl = terrain.heightAt(st.x + st.nx * st.m * hw, st.y + st.ny * st.m * hw) + lift, gr = terrain.heightAt(st.x - st.nx * st.m * hw, st.y - st.ny * st.m * hw) + lift;
      const g = terrain.heightAt(st.x, st.y) + lift, foot = Math.min(gl, gr, g), u = st.u + u0;
      const tall = 1 + (lump / H) * noise1(u * 0.9, seed) * 1.4;
      const o: number[] = [], z: number[] = [];
      for (let k = 0; k < P; k++) {
        const [so, sz] = shape[k];
        // the foot at the ground on its own side (a hedge across a slope stands into it), the top over the middle
        const ground = so > 0 ? gl + (g - gl) * (1 - so) : gr + (g - gr) * (1 + so);
        const bulge = sz > 0.05 ? lump * noise1(u * 1.6 + k * 3.7, seed + k) : 0;
        o.push(so * hw + n2[k][0] * bulge);
        z.push(sz < 0 ? Math.min(foot, ground) + sz * H : ground + sz * H * tall + n2[k][1] * bulge);
      }
      return { o, z, g };
    };
    const rand = rng(il.seed ^ 0x9e3779b9);
    const flowerRate = HEDGE_PLANTS[plant]?.flower != null ? (plant === 3 ? 0.9 : 0.5) : 0;
    const size0 = 0.42 * Math.min(1.2, Math.max(0.6, Math.min(H, 2 * hw) / 0.8));
    /** a leaf card at (x, y, z), facing (fx, fy, fz) (three.js axes), `hf` up the hedge */
    const card = (x: number, y: number, z: number, fx: number, fy: number, fz: number, hf: number) => {
      // bent: the way out of the hedge, turned a little at random (less on a clipped hedge), a little upward
      const spread = 0.55 - 0.25 * trim;
      let nx = fx + (rand() * 2 - 1) * spread, ny = fy + (rand() * 2 - 1) * spread + 0.15, nz = fz + (rand() * 2 - 1) * spread;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const expo = Math.min(1, Math.max(0, 0.3 + 0.7 * hf + 0.1 * (rand() - 0.5)));
      // rank: a golden-ratio walk through the cards, the outer ones kept longest as the shader thins them
      const rank = Math.min(1, ((nc * 0.618034 + (seed % 89) * 0.013) % 1) * (1.15 - 0.4 * expo));
      const bloom = rand() < flowers * flowerRate * (0.25 + 0.75 * hf) * 0.6 ? 1 : 0;
      const size = size0 * (0.8 + 0.45 * rand());
      cc.push(x, y, z);
      cf.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), Math.round((rand() * 2 - 1) * 127));
      cp.push(Math.min(255, Math.round(size * 200)), (Math.floor(rand() * 4) & 3) | (bloom << 2) | (plant << 3), Math.round(expo * 255), Math.round(rank * 255));
      cv.push(Math.floor(rand() * 256), Math.round(hf * 255), 0, 0);
      nc++;
    };
    for (const run of runs) {
      let prev = -1;
      for (const st of run) {
        const sec = section(st), u = st.u + u0, base = nv;
        let v = 0;
        for (let k = 0; k < P; k++) {
          const o = sec.o[k], z = sec.z[k];
          pos.push(st.x + st.nx * st.m * o, z, -(st.y + st.ny * st.m * o));
          // normal: the outline's, turned to the line's way (three.js axes)
          nrm.push(Math.round(st.nx * n2[k][0] * 127), Math.round(n2[k][1] * 127), Math.round(-st.ny * n2[k][0] * 127));
          if (k > 0) v += Math.hypot((shape[k][0] - shape[k - 1][0]) * hw, (shape[k][1] - shape[k - 1][1]) * H);
          uv.push(u, v);
          att.push(attrs[0], attrs[1], attrs[2], Math.round(Math.min(1, Math.max(0, shape[k][1])) * 255));
          nv++;
        }
        if (prev >= 0) {
          // (left foot over the top to the right foot, with the line's way: wound counter-clockwise seen from outside)
          for (let k = 0; k + 1 < P; k++) idx.push(prev + k, base + k + 1, base + k, prev + k, prev + k + 1, base + k + 1);
        }
        // the hedge's ends: its outline closed round the middle of its section
        if (st.end !== 0) {
          const c = nv, tx = st.ny, ty = -st.nx, sgn = st.end < 0 ? -1 : 1;
          pos.push(st.x, sec.g + H * 0.45, -st.y);
          nrm.push(Math.round(tx * sgn * 127), 0, Math.round(-ty * sgn * 127));
          uv.push(u, v * 0.5);
          att.push(attrs[0], attrs[1], attrs[2], 115);
          nv++;
          for (let k = 0; k + 1 < P; k++) {
            if (sgn < 0) idx.push(c, base + k + 1, base + k); else idx.push(c, base + k, base + k + 1);
          }
          if (withCards) {
            // cards over the end, facing out along the line
            for (let zz = 0.18; zz < 0.95; zz += 0.24 / H) for (let oo = -0.8; oo <= 0.81; oo += 0.26 / hw) {
              const o = oo * hw * (1 - 0.25 * zz), off = (0.02 + 0.06 * rand()) * sgn;
              const x = st.x + st.nx * st.m * o + tx * off, y = st.y + st.ny * st.m * o + ty * off;
              card(x, sec.g + zz * H, -y, tx * sgn, 0, -ty * sgn, zz);
            }
          }
        }
        prev = base;
      }
      if (!withCards) continue;
      // the cards: columns about 18 cm apart along the run, cards about 20 cm apart round the outline (both jittered)
      const ua = run[0].u, ub = run[run.length - 1].u;
      let j = 0;
      for (let uu = ua + 0.09 * rand(); uu < ub; uu += 0.13 + 0.1 * rand()) {
        while (j + 1 < run.length - 1 && run[j + 1].u < uu) j++;
        const a = run[j], b = run[Math.min(j + 1, run.length - 1)], f = b.u > a.u ? (uu - a.u) / (b.u - a.u) : 0;
        const st: Station = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, nx: a.nx + (b.nx - a.nx) * f, ny: a.ny + (b.ny - a.ny) * f, m: a.m + (b.m - a.m) * f, u: uu, end: 0 };
        const sec = section(st);
        // the outline from where it leaves the ground on the left to where it meets it on the right
        const len: number[] = [0];
        for (let k = 1; k < P; k++) len.push(len[k - 1] + Math.hypot(sec.o[k] - sec.o[k - 1], sec.z[k] - sec.z[k - 1]));
        const total = len[P - 1], lo = Math.min(0.1 * H, total * 0.05);
        for (let t = lo + 0.1 * rand(); t < total - lo; t += 0.15 + 0.1 * rand()) {
          let k = 0;
          while (k + 2 < P && len[k + 1] < t) k++;
          const w = (t - len[k]) / ((len[k + 1] - len[k]) || 1);
          const o = sec.o[k] + (sec.o[k + 1] - sec.o[k]) * w, z = sec.z[k] + (sec.z[k + 1] - sec.z[k]) * w;
          const no = n2[k][0] + (n2[k + 1][0] - n2[k][0]) * w, nz = n2[k][1] + (n2[k + 1][1] - n2[k][1]) * w;
          // in or out of the core by a few centimetres (a loose hedge's sprays stand further out)
          const off = (-0.04 + 0.13 * rand()) * (1 - 0.45 * trim);
          const oo = o + no * off, zz = z + nz * off;
          const x = st.x + st.nx * st.m * oo, y = st.y + st.ny * st.m * oo;
          const hf = Math.min(1, Math.max(0, (zz - sec.g) / H));
          card(x, zz, -y, st.nx * no, nz, -st.ny * no, hf);
        }
      }
    }
  }
  if (!nv) return null;
  const positions = pos.out();
  let cards: HedgeCards | null = null;
  if (nc) {
    const centre = cc.out(), b = boundsOf(centre), r = 0.5;
    for (let k = 0; k < 3; k++) { b[k] -= r; b[k + 3] += r; }
    cards = { centre, facing: cf.out(), prm: cp.out(), vary: cv.out(), count: nc, bounds: b };
  }
  return { positions, normals: nrm.out(), uvs: uv.out(), attrs: att.out(), indices: nv < 65536 ? new Uint16Array(idx) : new Uint32Array(idx), bounds: boundsOf(positions), cards };
}
