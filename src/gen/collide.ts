// A chunk of the city as collision for the game (wasm/accra-phys statics.rs), built in the generation workers, which
// already hold the chunk's packs and the terrain:
//   - the ground as one heightfield a chunk at the terrain mesh's own vertices (7.8125 m, the finest level of detail,
//     on the same grid and split along the same diagonal as src/render/terrain.ts), sampled from the TerrainSampler as
//     the terrain's vertex shader samples it: the ground as drawn, gradings, coast and the editor's sculpting included;
//   - buildings as their footprints extruded from base to top, with the same base and top as the drawn shells
//     (src/gen/buildings.ts), the editor's edits applied;
//   - what the road generators draw standing clear of the ground (decks, their barriers and piers, approaches and
//     banks, raised sidewalks and kerbs), taken from their own meshes (src/gen/roads.ts) by keeping the triangles
//     that rise above the terrain under them, so what a wheel meets is what is drawn;
//   - compound walls and gates from the walls' mesh (src/gen/walls.ts);
//   - street furniture as capsules and boxes sized by kind, a bus shelter as its back, ends, seat and roof, a medium
//     billboard as its legs and board;
//   - the trees' trunks as capsules (the plants the preset draws: a tree the view thins out on Low is not a wall there),
//     to 4 m, as thick as the drawn stem; shrubs and saplings under 10 cm across are passed through;
//   - the carriageways' centre lines, where a spawned vehicle or person is put (on the nearest road);
//   - the open drains (the city's, src/gen/roads.ts channel, and those drawn in the editor, src/gen/drains.ts) as holes
//     in the ground with their walls and floor in them (Kobina, 4 Nov 2026: "I am supposed to fall in them"): the
//     heightfield's triangles an opening crosses are taken out (the game worker does it, wasm/accra-phys statics.rs
//     cut), and the ground of those triangles outside the openings comes back as a mesh on the same planes, so the
//     ground is as it was everywhere but over a drain.
// Everything in metres from the chunk's centre (east, north) with heights absolute. The same on every preset: it is
// gameplay (perf-gate contract), so it never reads Quality. A chunk comes in three parts, three jobs, so each stays
// inside a job's 50 ms: the ground, buildings and walls (part 0), what the road base generator makes (part 1: decks,
// banks) and what the street detail generator makes (part 2: sidewalks, kerbs, furniture).
import earcut from 'earcut';
import type { ChunkSlice, DecodedPack } from '../data/pack';
import type { ChunkMesh } from './buildings';
import type { Pits, SolidMesh } from './roads';
import { MESH_STEP, MeshGround, RoadBed, type GradeField, type TerrainSampler } from './terrainSampler';
import { drawnSculpt, SCULPT_N, SCULPT_P } from './sculpt';
import type { LandmarkMesh } from './landmark';
import { CHUNK, JERSEY, RAIL, TREE, type CollideChunk } from '../game/shared';
import { BARRIER_REC, FENCE_REC } from './walls';
import { GUARD } from './wallStyles';
import { PROP, RAMP_SIGN_VAR } from '../render/props';
import { CITY_LOOKS, CITY_POLE_H, cityLookNo } from '../data/powerLines';
import type { VegChunk } from './vegetation';
import { VEG_ARCH, VEG_HT, VEG_STEM } from '../veg/species';
import { VEG_MODEL_INFO } from '../veg/models.gen';
import { shelterHash, shelterPaint } from '../render/kit/shelterPaint';

/** wasm/accra-phys statics.rs PRIM_JERSEY and PRIM_RAIL */
const PRIM_JERSEY = 6, PRIM_RAIL = 7;
/** a guard rail's depth out from its line on a face: the post's half, the spacer block, the beam's ridges */
const RAIL_DEPTH = GUARD.postW / 2 + GUARD.block + GUARD.ridge;
/** a bus shelter's height (wasm/accra-phys props.rs SHELTER_H: its shape is made there, centred on half of it) */
const SHELTER_H = 2.62;
/** a medium billboard's height, its two legs and board as one shape (props.rs BILLBOARD_H, billboard) */
const BILLBOARD_H = 6.2;



/** heightfield spacing: the terrain mesh's finest (src/gen/terrainSampler.ts MESH_STEP; chunk edges fall on it) */
const CELL = MESH_STEP;
/** a road triangle is kept when a corner stands this far over the ground drawn beneath it (m, MeshGround: the
 *  heightfield's own triangles): base (decks, their approaches from 2 cm up, banks, median islands at 6 cm; the
 *  carriageways and shoulders lie on the ground, within 5 mm of it, and are the heightfield), detail (raised sidewalks
 *  at 0.13, kerbs at 0.15 over the road, which lies on the ground) */
const RISE_BASE = 0.03, RISE_DETAIL = 0.09;

/** a mesh is cut into pieces of at most this many triangles: the game worker puts one into the world in a millisecond
 *  or two (welding a ground mesh's inner edges costs about a microsecond a triangle), a few a step */
const PIECE = 1500;

/** the ground as drawn for a chunk: with its tile of the ground laid flat under its roads (src/gen/roads.ts roadBed) */
function groundOf(t: TerrainSampler, centre: [number, number], chunk: number, bed: Float32Array | null | undefined): MeshGround {
  if (!bed) return new MeshGround(t, null);
  const d = t.t.detail.bounds, rb = new RoadBed(d);
  rb.set(Math.floor((centre[0] - d[0]) / chunk), Math.floor((centre[1] - d[1]) / chunk), bed);
  return new MeshGround(t, rb);
}

class Tris {
  v: number[] = [];
  i: number[] = [];
  /** a walls mesh's material per triangle (src/gen/walls.ts WALL_MAT, 255 a gate): wasm/accra-phys lib.rs wall_hit */
  m: number[] | null = null;
  add(e: number, n: number, u: number): number { this.v.push(e, n, u); return this.v.length / 3 - 1; }
  tri(a: number, b: number, c: number): void { this.i.push(a, b, c); }
  /** the triangles as pieces: binned by their centres into squares of the chunk, halved until each has few enough */
  out(kind: number, half: number, out: CollideChunk['meshes']): void {
    const nt = this.i.length / 3;
    if (!nt) return;
    let bins = 1;
    while (nt / (bins * bins) > PIECE && bins < 8) bins *= 2;
    const size = (2 * half) / bins;
    const bin = new Uint8Array(nt), count = new Uint32Array(bins * bins);
    const V = this.v, I = this.i;
    for (let t = 0; t < nt; t++) {
      const a = I[3 * t] * 3, b = I[3 * t + 1] * 3, c = I[3 * t + 2] * 3;
      const e = (V[a] + V[b] + V[c]) / 3, n = (V[a + 1] + V[b + 1] + V[c + 1]) / 3;
      const bi = Math.min(bins - 1, Math.max(0, Math.floor((e + half) / size)));
      const bj = Math.min(bins - 1, Math.max(0, Math.floor((half - n) / size)));
      bin[t] = bj * bins + bi;
      count[bin[t]]++;
    }
    const map = new Int32Array(V.length / 3);
    for (let b = 0; b < bins * bins; b++) {
      if (!count[b]) continue;
      map.fill(-1);
      const v: number[] = [], idx = new Uint32Array(count[b] * 3);
      let k = 0;
      for (let t = 0; t < nt; t++) {
        if (bin[t] !== b) continue;
        for (let c = 0; c < 3; c++) {
          const j = I[3 * t + c];
          if (map[j] < 0) { map[j] = v.length / 3; v.push(V[3 * j], V[3 * j + 1], V[3 * j + 2]); }
          idx[k++] = map[j];
        }
      }
      if (this.m) {
        const mats = new Uint8Array(count[b]);
        let q = 0;
        for (let t = 0; t < nt; t++) if (bin[t] === b) mats[q++] = this.m[t];
        out.push({ kind, v: new Float32Array(v), i: idx, m: mats });
      } else out.push({ kind, v: new Float32Array(v), i: idx });
    }
  }
}

/** the buildings of a chunk's slice, extruded (`skip`: pack indices left out, hidden in the editor) */
function buildings(p: DecodedPack, s: ChunkSlice, centre: [number, number], t: TerrainSampler, out: Tris, skip?: Set<number>): void {
  const q = p.quant, [ox, oy] = centre;
  const ring: number[] = [];
  for (let b = s.first; b < s.first + s.count; b++) {
    if (skip?.has(b)) continue;
    const hgt = Math.max(p.h[b] / 10, 2.5), minh = p.minh[b] / 10;
    const r0 = p.ringFirst[b];
    // the outer ring decides the base and the top, as buildings.ts does: the centroid's ground for the datum, the
    // lowest corner for the base
    const n0 = p.ringLen[r0], v0 = p.ringVert[r0];
    if (n0 < 3) continue;
    let sx = 0, sy = 0;
    for (let k = 0; k < n0; k++) { sx += p.verts[(v0 + k) * 2] * q; sy += p.verts[(v0 + k) * 2 + 1] * q; }
    const cx = ox + sx / n0, cy = oy + sy / n0;
    const g = t.heightAt(cx, cy);
    let gmin = g;
    for (let k = 0; k < n0; k++) gmin = Math.min(gmin, t.heightAt(ox + p.verts[(v0 + k) * 2] * q, oy + p.verts[(v0 + k) * 2 + 1] * q));
    const yt = g + Math.max(hgt, minh + 0.5);
    const yb = p.type[b] === 13 ? yt - 0.6 : minh > 0 ? g + minh : gmin - 0.6;
    // walls round every ring (courtyards too), the roof over the outer ring less its holes
    const holes: number[] = [];
    ring.length = 0;
    for (let r = r0; r < r0 + p.rings[b]; r++) {
      const n = p.ringLen[r], v = p.ringVert[r];
      if (r > r0) holes.push(ring.length / 2);
      const first = out.v.length / 3;
      for (let k = 0; k < n; k++) {
        const e = p.verts[(v + k) * 2] * q, nn = p.verts[(v + k) * 2 + 1] * q;
        ring.push(e, nn);
        out.add(e, nn, yb); out.add(e, nn, yt);
      }
      for (let k = 0; k < n; k++) {
        const a = first + 2 * k, c = first + 2 * ((k + 1) % n);
        out.tri(a, c, c + 1); out.tri(a, c + 1, a + 1);
      }
    }
    const tri = earcut(ring, holes.length ? holes : undefined, 2);
    if (!tri.length) continue;
    const top = out.v.length / 3;
    for (let k = 0; k < ring.length; k += 2) out.add(ring[k], ring[k + 1], yt);
    for (let k = 0; k < tri.length; k += 3) out.tri(top + tri[k], top + tri[k + 2], top + tri[k + 1]);
  }
}

/** the triangles of a drawn mesh (three.js axes, absolute) that rise `rise` over the ground drawn under them (the
 *  heightfield's triangles: what lies on it already collides as the heightfield) */
function raised(m: { positions: Float32Array; indices: ArrayLike<number> } | null, centre: [number, number], g: MeshGround, rise: number, out: Tris): void {
  if (!m) return;
  const P = m.positions, I = m.indices, [ox, oy] = centre;
  const map = new Int32Array(P.length / 3).fill(-1);
  const up = new Float32Array(P.length / 3).fill(NaN);
  const over = (k: number) => {
    if (up[k] !== up[k]) up[k] = P[k * 3 + 1] - g.at(P[k * 3], -P[k * 3 + 2]);
    return up[k];
  };
  for (let k = 0; k + 2 < I.length; k += 3) {
    const a = I[k], b = I[k + 1], c = I[k + 2];
    if (Math.max(over(a), over(b), over(c)) < rise) continue;
    const id = (j: number) => (map[j] >= 0 ? map[j] : (map[j] = out.add(P[j * 3] - ox, -P[j * 3 + 2] - oy, P[j * 3 + 1])));
    out.tri(id(a), id(b), id(c));
  }
}

/** every triangle of a drawn mesh (three.js axes, absolute) */
function all(m: ChunkMesh | null, centre: [number, number], out: Tris): void {
  if (!m) return;
  const P = m.positions, I = m.indices, [ox, oy] = centre;
  const base = out.v.length / 3;
  for (let k = 0; k < P.length; k += 3) out.add(P[k] - ox, -P[k + 2] - oy, P[k + 1]);
  // (a walls mesh's median barriers and guard rails go as their own pieces: barrierPrims; every other triangle with its
  // wall's material, which says how it breaks: src/gen/walls.ts wallTris)
  const skip = m.barrierTris, mt = m.wallTris;
  if (mt) out.m ??= [];
  let r = 0, w = 0;
  for (let k = 0; k < I.length; k += 3) {
    if (skip) {
      while (r + 1 < skip.length && k >= skip[r + 1]) r += 2;
      if (r + 1 < skip.length && k >= skip[r]) continue;
    }
    out.i.push(base + I[k], base + I[k + 1], base + I[k + 2]);
    if (out.m && mt) {
      while (w + 2 < mt.length && k >= mt[w + 1]) w += 3;
      out.m.push(w + 2 < mt.length && k >= mt[w] && k < mt[w + 1] ? mt[w + 2] : 255);
    }
  }
  // (the mesh fences' panels: two triangles each, of their fence's type; their wires are drawn on some presets only)
  const f = m.fenceCol;
  for (let k = 0; f && k + FENCE_REC - 1 < f.length; k += FENCE_REC) {
    const ax = f[k] - ox, ay = f[k + 1] - oy, bx = f[k + 3] - ox, by = f[k + 4] - oy, h = f[k + 6];
    const a = out.add(ax, ay, f[k + 2]), b = out.add(bx, by, f[k + 5]), c = out.add(bx, by, f[k + 5] + h), d = out.add(ax, ay, f[k + 2] + h);
    out.tri(a, b, c); out.tri(a, c, d);
    out.m?.push(f[k + 7], f[k + 7]);
  }
}

/** the walls' median barriers and guard rails (src/gen/walls.ts BARRIER_REC) as pieces of their own, each its own
 *  collider a crash can move (wasm/accra-phys lib.rs jersey_hit, rail_hit): a jersey unit as its section swept along it
 *  (PRIM_JERSEY: its foot on the ground, its top, its mesh in the variant), a rail's span post to post as a capsule lying
 *  along it at its beams (PRIM_RAIL: as deep as the rail, both faces or the one, its top at the beams' top) */
function barrierPrims(b: Float32Array, centre: [number, number], out: number[]): void {
  const [ox, oy] = centre;
  for (let k = 0; k + BARRIER_REC - 1 < b.length; k += BARRIER_REC) {
    const x = b[k + 1] - ox, y = b[k + 2] - oy, g = b[k + 3], half = b[k + 4], dir = b[k + 5], top = b[k + 6];
    // (heading clockwise from north, as the furniture's; yaw as statics.rs turns a box)
    const hd = Math.PI / 2 - dir;
    if (b[k] === 0) out.push(PRIM_JERSEY, x, y, g, half, top, b[k + 7], dir, JERSEY, b[k + 7] > 0 ? 1 : 0, hd, 0, 0, 0);
    else {
      // (a capsule as deep as the rail, its top at the beam's: round ends, so a car slides over the joints)
      const both = b[k + 7] === 0, r = (both ? RAIL_DEPTH * 2 : RAIL_DEPTH + 0.075) / 2;
      out.push(PRIM_RAIL, x, y, g + top - r, Math.max(0.05, half - r), r, 0, dir, RAIL, b[k + 7], hd, 0, 0, 0);
    }
  }
}

/** street furniture from the detail's instance list (per instance: type, x, y, ground, heading clockwise from north,
 *  variant) as capsules (radius, half the straight part) and boxes (half length along the heading, across, up), fourteen
 *  numbers each (wasm/accra-phys statics.rs PRIM_REC: the last three a tree's) */
function furniture(props: Float32Array, centre: [number, number], out: number[]): void {
  const [ox, oy] = centre;
  for (let k = 0; k + 5 < props.length; k += 6) {
    const type = props[k], x = props[k + 1] - ox, y = props[k + 2] - oy, g = props[k + 3], hd = props[k + 4], variant = props[k + 5];
    const yaw = Math.PI / 2 - hd;
    // (and what it is: its type, variant and heading, so a hit that knocks it loose knows what to draw: statics.rs)
    const cap = (r: number, h: number) => out.push(1, x, y, g + h / 2, r, Math.max(0, h / 2 - r), 0, 0, type, variant, hd, 0, 0, 0);
    const box = (l: number, w: number, h: number) => out.push(0, x, y, g + h / 2, l / 2, w / 2, h / 2, yaw, type, variant, hd, 0, 0, 0);
    switch (type) {
      case PROP.streetlight: case PROP.streetlightDouble: case PROP.streetlightSolar: cap(0.12, 8); break;
      // (the city's pole as it is drawn where it stands, src/data/powerLines.ts cityLookNo: timber in the low bit (it gives
      // sooner: wasm/accra-phys lib.rs pole_hit), 2: one of the power lines' looks, its number from bit 2 for its fall:
      // src/render/powerLines.ts debrisMesh)
      case PROP.utilityPole: case PROP.utilityPoleLamp: {
        const no = cityLookNo(props[k + 1], props[k + 2]), v = (CITY_LOOKS[no].kind === 'wood' ? 1 : 0) | 2 | (no << 2);
        out.push(1, x, y, g + CITY_POLE_H / 2, 0.15, CITY_POLE_H / 2 - 0.15, 0, 0, type, v, hd, 0, 0, 0);
        break;
      }
      case PROP.trafficLight: cap(0.14, 5); break;
      case PROP.stopSign: case PROP.giveWaySign: case PROP.speedSign: case PROP.nameSign: case PROP.busStopPole: cap(0.05, 2.6); break;
      // (a speed ramp's sign: knocked down as a speed sign is, its own variant telling what to draw: src/render/props.ts)
      case PROP.rampSign: out.push(1, x, y, g + 1.3, 0.05, 1.25, 0, 0, PROP.speedSign, RAMP_SIGN_VAR, hd, 0, 0, 0); break;
      // (a large one on its steel mast as drawn, src/render/props.ts billboard: it stops a car; a medium one on its two
      // legs 4 m apart under its board, as one shape that comes down whole: props.rs billboard. It was one pole at its
      // middle, which is not drawn, and a car between the legs stopped dead against it)
      case PROP.billboardLarge: cap(0.35, 8.2); break;
      case PROP.billboardMedium: out.push(4, x, y, g + BILLBOARD_H / 2, 0, 0, 0, 0, type, variant, hd, 0, 0, 0); break;
      case PROP.kioskContainer: box(3, 2.4, 2.6); break;
      case PROP.kioskSmall: box(1.2, 1.0, 2.2); break;
      case PROP.umbrellaStall: box(1.2, 0.8, 0.9); break;
      case PROP.palm: cap(0.2, 8); break;
      // (its back, ends, seat and roof as one shape, props.rs shelter; its variant its paint, so it falls in it)
      case PROP.busShelter: out.push(3, x, y, g + SHELTER_H / 2, 0, 0, 0, 0, type, shelterPaint(shelterHash(props[k + 1], props[k + 2])), hd, 0, 0, 0); break;
      case PROP.bollard: cap(0.1, 0.9); break;
      default: break;                     // speed bumps (later, as low ramps), and the building detail on roofs
    }
  }
}

/** the trunks of a chunk's plants (src/gen/vegetation.ts VegChunk, its centre the chunk's) as capsules; with what a
 *  knocked-down one is drawn by (src/render/vegetation.ts debris): its look's bytes (the second as the variant, the
 *  third and fourth as one number), its turn (the heading, so its body turns as the plant does), scale and height */
function trunks(v: VegChunk, out: number[]): void {
  for (let i = 0; i < v.n; i++) {
    const o = i * 4, sp = v.prm[o + 1] & 7;
    if (sp === 5) continue;                                   // shrubs
    const info = VEG_MODEL_INFO[VEG_ARCH[sp]] ?? VEG_MODEL_INFO[0];
    const tall = info.height * v.inst[o + 3] * (VEG_HT[(v.prm[o + 1] >> 6) & 3] ?? 1), r = VEG_STEM[sp] * tall;
    if (r < 0.05) continue;
    const h = Math.min(4, tall), yaw = v.prm[o] * ((2 * Math.PI) / 256);
    out.push(1, v.inst[o], -v.inst[o + 2], v.inst[o + 1] + h / 2, r, Math.max(0, h / 2 - r), 0, 0, TREE, v.prm[o + 1], -yaw,
      v.prm[o + 2] + 256 * v.prm[o + 3], v.inst[o + 3], tall);
  }
}

// ------------------------------------------------------------------ the ground cut over open drains
/** pieces smaller than this (m²) are slivers of the clipping, left out */
const SLIVER = 1e-4;

/** a polygon's signed area (x, y pairs; positive: anticlockwise seen from above) */
function area(p: readonly number[]): number {
  let a = 0;
  for (let k = 0, n = p.length; k < n; k += 2) { const k2 = (k + 2) % n; a += p[k] * p[k2 + 1] - p[k2] * p[k + 1]; }
  return a / 2;
}

/** the part of convex polygon `p` on the left of a -> b (`left`), or on its right */
function halfOf(p: readonly number[], ax: number, ay: number, bx: number, by: number, left: boolean): number[] {
  const out: number[] = [], ex = bx - ax, ey = by - ay, s = left ? 1 : -1;
  // (a point on the line, or a crossing at a corner, is kept once)
  const put = (x: number, y: number) => { const m = out.length; if (!m || Math.abs(out[m - 2] - x) > 1e-7 || Math.abs(out[m - 1] - y) > 1e-7) out.push(x, y); };
  for (let k = 0, n = p.length; k < n; k += 2) {
    const k2 = (k + 2) % n, px = p[k], py = p[k + 1], qx = p[k2], qy = p[k2 + 1];
    const dp = s * (ex * (py - ay) - ey * (px - ax)), dq = s * (ex * (qy - ay) - ey * (qx - ax));
    if (dp >= 0) put(px, py);
    if ((dp >= 0) !== (dq >= 0)) { const f = dp / (dp - dq); put(px + (qx - px) * f, py + (qy - py) * f); }
  }
  const m = out.length;
  if (m >= 4 && Math.abs(out[0] - out[m - 2]) <= 1e-7 && Math.abs(out[1] - out[m - 1]) <= 1e-7) out.length = m - 2;
  return out;
}

/** whether an edge of convex `a` (anticlockwise) has all of `b` outside it */
function outsideOf(a: readonly number[], b: readonly number[]): boolean {
  for (let k = 0, n = a.length; k < n; k += 2) {
    const k2 = (k + 2) % n, ex = a[k2] - a[k], ey = a[k2 + 1] - a[k + 1];
    let all = true;
    for (let m = 0; m < b.length && all; m += 2) all = ex * (b[m + 1] - a[k + 1]) - ey * (b[m] - a[k]) <= 1e-9;
    if (all) return true;
  }
  return false;
}

/** convex `p` less convex `q` (both anticlockwise): the convex pieces of `p` outside `q` into `out`; false (and nothing
 *  into `out`) when they do not meet */
function less(p: number[], q: readonly number[], out: number[][]): boolean {
  if (outsideOf(q, p) || outsideOf(p, q)) return false;
  let rest = p;
  for (let k = 0, n = q.length; k < n; k += 2) {
    const k2 = (k + 2) % n;
    const o = halfOf(rest, q[k], q[k + 1], q[k2], q[k2 + 1], false);
    if (o.length >= 6 && area(o) > SLIVER) out.push(o);
    rest = halfOf(rest, q[k], q[k + 1], q[k2], q[k2 + 1], true);
    if (rest.length < 6 || area(rest) <= SLIVER) break;
  }
  // (what is left of p is inside q: the opening)
  return true;
}

/** a piece of ground: a convex polygon (chunk-local east, north pairs, anticlockwise) on a plane h = A x + B y + C */
interface Piece { poly: number[]; plane: [number, number, number] }

/** the plane through three points (east, north, height) */
function plane(a: ArrayLike<number>, b: ArrayLike<number>, d: ArrayLike<number>): [number, number, number] {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  const nz = ux * vy - uy * vx, A = -(uy * vz - uz * vy) / nz, B = -(uz * vx - ux * vz) / nz;
  return [A, B, a[2] - A * a[0] - B * a[1]];
}

/** a piece into `ground` as a fan (a corner in line with its neighbours makes a triangle of no area, left out: its
 *  normal would be NaN) */
function layPiece(pc: Piece, ground: Tris): void {
  const p = pc.poly, [A, B, C] = pc.plane;
  if (p.length < 6) return;
  const first = ground.v.length / 3;
  for (let v = 0; v < p.length; v += 2) ground.add(p[v], p[v + 1], A * p[v] + B * p[v + 1] + C);
  for (let v = 2; v < p.length / 2; v++) {
    const ax = p[2 * v - 2] - p[0], ay = p[2 * v - 1] - p[1], bx = p[2 * v] - p[0], by = p[2 * v + 1] - p[1];
    if (ax * by - ay * bx > 2e-6) ground.tri(first, first + v - 1, first + v);
  }
}

/**
 * The heightfield's triangles (collideBase's, cut along parry's diagonal: a cell's left triangle its north-west,
 * south-west and north-east corners, its right one south-west, south-east and north-east) that the drains' openings
 * cross: what is left of each outside them into `ground`, on the triangle's own plane, and the drains' insides with
 * it. Returns the triangles to take out of the chunk's heightfield, a cell's row, column and which (1 left, 2 right)
 * as ((row << 8 | column) << 2 | which).
 */
function cutGround(pits: Pits, centre: [number, number], chunk: number, t: TerrainSampler, ground: Tris, drawn: MeshGround,
  steps: Map<number, Piece[]>): Uint32Array {
  const [ox, oy] = centre, half = chunk / 2, n = Math.round(chunk / CELL) + 1, cells = n - 1;
  // the openings, chunk-local and anticlockwise, binned by the cells their boxes cover
  const polys: number[][] = [], bins = new Map<number, number[]>();
  for (let k = 0; k < pits.open.length;) {
    const m = pits.open[k++], p: number[] = [];
    for (let v = 0; v < m; v++) p.push(pits.open[k + 2 * v] - ox, pits.open[k + 2 * v + 1] - oy);
    k += 2 * m;
    const a = area(p);
    if (Math.abs(a) <= SLIVER) continue;
    if (a < 0) for (let i = 0, j = p.length - 2; i < j; i += 2, j -= 2) { [p[i], p[j]] = [p[j], p[i]]; [p[i + 1], p[j + 1]] = [p[j + 1], p[i + 1]]; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let v = 0; v < p.length; v += 2) { x0 = Math.min(x0, p[v]); x1 = Math.max(x1, p[v]); y0 = Math.min(y0, p[v + 1]); y1 = Math.max(y1, p[v + 1]); }
    const j0 = Math.max(0, Math.floor((x0 + half) / CELL)), j1 = Math.min(cells - 1, Math.floor((x1 + half) / CELL));
    const i0 = Math.max(0, Math.floor((half - y1) / CELL)), i1 = Math.min(cells - 1, Math.floor((half - y0) / CELL));
    if (j0 > j1 || i0 > i1) continue;
    const id = polys.push(p) - 1;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = i * cells + j; const b = bins.get(c); if (b) b.push(id); else bins.set(c, [id]); }
  }
  // the heightfield's corners as collideBase samples them
  const hs = new Float32Array(n * n).fill(NaN);
  const hAt = (i: number, j: number) => {
    const k = i * n + j;
    if (hs[k] !== hs[k]) hs[k] = drawn.at(ox - half + j * CELL, oy + half - i * CELL);
    return hs[k];
  };
  const cut: number[] = [];
  for (const [c, ids] of bins) {
    const i = Math.floor(c / cells), j = c % cells;
    const xw = -half + j * CELL, xe = xw + CELL, yn = half - i * CELL, ys = yn - CELL;
    const nw = [xw, yn, hAt(i, j)], sw = [xw, ys, hAt(i + 1, j)], ne = [xe, yn, hAt(i, j + 1)], se = [xe, ys, hAt(i + 1, j + 1)];
    let bits = 0;
    // (each anticlockwise seen from above)
    for (const [which, a, b, d] of [[1, nw, sw, ne], [2, sw, se, ne]] as const) {
      // (the triangle on its plane, or, across a cutting's edge, its two sides on theirs: cutSteps)
      const key = c * 4 + which, start = steps.get(key) ?? [{ poly: [a[0], a[1], b[0], b[1], d[0], d[1]], plane: plane(a, b, d) }];
      let hit = false;
      const out: Piece[] = [];
      for (const pc of start) {
        let pieces = [pc.poly];
        for (const id of ids) {
          const next: number[][] = [];
          for (const p of pieces) if (less(p, polys[id], next)) hit = true; else next.push(p);
          pieces = next;
        }
        for (const p of pieces) out.push({ poly: p, plane: pc.plane });
      }
      if (!hit) continue;
      bits |= which;
      steps.delete(key);
      for (const p of out) layPiece(p, ground);
    }
    if (bits) cut.push((((i << 8) | j) << 2) | bits);
  }
  // what is inside the openings
  const T = pits.tris;
  for (let k = 0; k + 8 < T.length; k += 9) {
    const ux = T[k + 3] - T[k], uy = T[k + 4] - T[k + 1], uz = T[k + 5] - T[k + 2], vx = T[k + 6] - T[k], vy = T[k + 7] - T[k + 1], vz = T[k + 8] - T[k + 2];
    if ((uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2 < 1e-10) continue;
    const a = ground.add(T[k] - ox, T[k + 1] - oy, T[k + 2]), b = ground.add(T[k + 3] - ox, T[k + 4] - oy, T[k + 5]);
    ground.tri(a, b, ground.add(T[k + 6] - ox, T[k + 7] - oy, T[k + 8]));
  }
  return new Uint32Array(cut);
}

// ------------------------------------------------------------------ the ground at a cutting's edge
/** a step lower than this (m) between a cutting's floor and the land beside it gets no wall */
const STEP_WALL = 0.05;

/**
 * The heightfield's triangles across a cutting's edge (the grading, src/gen/terrainSampler.ts GradeField: `sd` changes
 * sign between a triangle's corners), as pieces to take their place (by cell * 4 + 1 left, 2 right): the part outside
 * the edge on the ground as it was (`hi`), the part inside it on the cutting's floor (`lo`), each linear on the triangle
 * as the drawn mesh is; and between them the step as a wall into `walls`. The heightfield's corners take one surface or the other,
 * so each such triangle was a ramp from the land down to the floor: up to 2.7 m over the road in the outer lanes of
 * the Ako Adjei cutting, and as much under the service roads on its walls (Kobina, 8 Nov 2026: "invisible blockers and
 * sinking parts"). The grading's patches are on the terrain mesh's vertices, which the heightfield's are. A drain over
 * one of them is cut out of its pieces (cutGround).
 */
function cutSteps(g: GradeField, centre: [number, number], chunk: number, drawn: MeshGround, walls: Tris): Map<number, Piece[]> {
  const steps = new Map<number, Piece[]>();
  if (Math.abs(g.res - CELL) > 1e-6) return steps;
  const [ox, oy] = centre, half = chunk / 2, cells = Math.round(chunk / CELL);
  const gu0 = Math.round((ox - half - g.x0) / g.res), gv0 = Math.round((g.y1 - (oy + half)) / g.res);
  // the cells under any patch
  let ca = cells, cb = -1, ra = cells, rb = -1;
  for (const p of g.patches) {
    ca = Math.min(ca, Math.max(0, p.i0 - gu0 - 1)); cb = Math.max(cb, Math.min(cells - 1, p.i0 + p.w - 1 - gu0));
    ra = Math.min(ra, Math.max(0, p.j0 - gv0 - 1)); rb = Math.max(rb, Math.min(cells - 1, p.j0 + p.h - 1 - gv0));
  }
  if (ca > cb || ra > rb) return steps;
  // A corner of a cell: chunk-local east, north, the ground before grading, the two surfaces, the signed distance to the
  // edge (no patch: no grading), and the heightfield's own height there. gradeAt takes for each point the first patch
  // holding it: inside a cell that is the first patch holding the whole cell, while at a corner on a patch's border it
  // can be another one (the heightfield's corner). The cell is laid with its inside's patch.
  const first = (gu: number, gv: number, whole: boolean) => {
    for (const p of g.patches) {
      const pu = gu - p.i0, pv = gv - p.j0, e = whole ? 2 : 1;
      if (pu >= 0 && pv >= 0 && pu <= p.w - e && pv <= p.h - e) return p;
    }
    return null;
  };
  const corner = (o: Float64Array, p: GradeField['patches'][number] | null, i: number, j: number) => {
    const gu = gu0 + j, gv = gv0 + i, e = -half + j * CELL, n = half - i * CELL;
    o[0] = e; o[1] = n; o[2] = drawn.flatAt(ox + e, oy + n, true); o[3] = 0; o[4] = 0; o[5] = 1;
    const q = p ?? first(gu, gv, false);
    if (q) { const k = (gv - q.j0) * q.w + (gu - q.i0); o[3] = q.hi[k]; o[4] = q.lo[k]; o[5] = q.sd[k]; }
    // (the heightfield's: its corner's first patch)
    const h = p ? first(gu, gv, false) : q;
    if (h === q) o[6] = o[2] + (o[5] >= 0 ? o[3] : o[4]);
    else if (h) { const k = (gv - h.j0) * h.w + (gu - h.i0); o[6] = o[2] + (h.sd[k] >= 0 ? h.hi[k] : h.lo[k]); }
    else o[6] = o[2];
  };
  const own = (o: Float64Array) => o[2] + (o[5] >= 0 ? o[3] : o[4]);
  const off = (o: Float64Array) => Math.abs(own(o) - o[6]) > 0.01;
  const nw = new Float64Array(7), ne = new Float64Array(7), sw = new Float64Array(7), se = new Float64Array(7);
  const X = [0, 0, 0, 0, 0];
  const at = (q: ArrayLike<number>, hi: boolean) => [q[0], q[1], q[2] + (hi ? q[3] : q[4])];
  for (let i = ra; i <= rb; i++) {
    for (let j = ca; j <= cb; j++) {
      const cp = first(gu0 + j, gv0 + i, true);
      corner(nw, cp, i, j); corner(ne, cp, i, j + 1); corner(sw, cp, i + 1, j); corner(se, cp, i + 1, j + 1);
      const s0 = nw[5] >= 0, mixed = s0 !== (ne[5] >= 0) || s0 !== (sw[5] >= 0) || s0 !== (se[5] >= 0);
      if (!mixed && !off(nw) && !off(ne) && !off(sw) && !off(se)) continue;
      const c = i * cells + j;
      // the left triangle (north-west, south-west, north-east) and the right (south-west, south-east, north-east)
      for (const [which, A, B, C] of [[1, nw, sw, ne], [2, sw, se, ne]] as const) {
        const split = (A[5] >= 0) !== (B[5] >= 0) || (A[5] >= 0) !== (C[5] >= 0);
        if (!split && !off(A) && !off(B) && !off(C)) continue;
        // each side on its own plane: the land's (hi) through the corners' land heights, the floor's (lo) likewise
        const land: number[] = [], floor: number[] = [], cross: number[] = [];
        for (const [P, Q] of [[A, B], [B, C], [C, A]] as const) {
          (P[5] >= 0 ? land : floor).push(P[0], P[1]);
          if ((P[5] >= 0) !== (Q[5] >= 0)) {
            const f = P[5] / (P[5] - Q[5]);
            for (let k = 0; k < 5; k++) X[k] = P[k] + (Q[k] - P[k]) * f;
            land.push(X[0], X[1]); floor.push(X[0], X[1]);
            cross.push(X[0], X[1], X[2] + X[4], X[2] + X[3]);
          }
        }
        const pieces: Piece[] = [];
        if (land.length >= 6) pieces.push({ poly: land, plane: plane(at(A, true), at(B, true), at(C, true)) });
        if (floor.length >= 6) pieces.push({ poly: floor, plane: plane(at(A, false), at(B, false), at(C, false)) });
        steps.set(c * 4 + which, pieces);
        if (cross.length === 8 && Math.max(cross[3] - cross[2], cross[7] - cross[6]) > STEP_WALL) {
          const a = walls.add(cross[0], cross[1], cross[2]), b = walls.add(cross[4], cross[5], cross[6]);
          const d = walls.add(cross[4], cross[5], cross[7]), e = walls.add(cross[0], cross[1], cross[3]);
          walls.tri(a, b, d); walls.tri(a, d, e);
        }
      }
    }
  }
  return steps;
}

// ------------------------------------------------------------------ hand-built models
/**
 * A hand-built model's collision (the registry's `col`: the model's `<id>-col.glb` of blender/lib/accra.py `col_*`
 * objects, or its plain low version, placed as the model is: src/gen/landmark.ts buildLandmark), the triangles whose
 * middles lie in this chunk: the ones painted COL_GROUND (a deck, a ramp, a walkway) or, unpainted, facing up are
 * driven on, the ones painted COL_SOLID or not facing up are solid (piers, parapets, walls). Kobina, 8 Nov 2026, of the
 * bridges: "you can drive through the piers"; the models were drawn and never in the collision.
 */
export const COL_GROUND_RGB = [0, 255, 0] as const;
export const COL_SOLID_RGB = [255, 0, 0] as const;
/** an unpainted triangle whose normal's up part is over this is driven on */
const COL_UP = 0.7;
function landmarkSolids(m: LandmarkMesh, centre: [number, number], chunk: number, ground: Tris, solid: Tris): void {
  const p = m.opaque;
  if (!p) return;
  const [ox, oy] = centre, half = chunk / 2, P = p.positions, N = p.normals, K = p.colors;
  const is = (c: number, rgb: readonly number[]) => K[c] === rgb[0] && K[c + 1] === rgb[1] && K[c + 2] === rgb[2];
  for (let k = 0; k + 8 < P.length; k += 9) {
    const e = (P[k] + P[k + 3] + P[k + 6]) / 3 - ox, n = -(P[k + 2] + P[k + 5] + P[k + 8]) / 3 - oy;
    if (e < -half || e >= half || n < -half || n >= half) continue;
    const c = (k / 3) * 4;
    const out = is(c, COL_GROUND_RGB) ? ground : is(c, COL_SOLID_RGB) ? solid : N[k + 1] > COL_UP ? ground : solid;
    const a = out.add(P[k] - ox, -P[k + 2] - oy, P[k + 1]), b = out.add(P[k + 3] - ox, -P[k + 5] - oy, P[k + 4]);
    out.tri(a, b, out.add(P[k + 6] - ox, -P[k + 8] - oy, P[k + 7]));
  }
}

/** part 0: the ground (`bed`: laid flat under the chunk's roads), the buildings (`skip`: hidden in the editor), the
 *  walls and the trees */
export function collideBase(key: number, centre: [number, number], chunk: number, t: TerrainSampler,
  b: { pack: DecodedPack; slice: ChunkSlice; skip?: Set<number> } | null, wallMesh: ChunkMesh | null, veg: VegChunk | null,
  bed?: Float32Array | null): CollideChunk {
  const t0 = performance.now();
  const [ox, oy] = centre, half = chunk / 2;
  const n = Math.round(chunk / CELL) + 1;
  const h = new Float32Array(n * n), drawn = groundOf(t, centre, chunk, bed);
  // (the corners as drawn: laid flat where the ground nearly is, sculpted, graded; MeshGround)
  for (let i = 0; i < n; i++) {
    const y = oy + half - i * CELL;
    for (let j = 0; j < n; j++) h[i * n + j] = drawn.at(ox - half + j * CELL, y);
  }
  const bld = new Tris(), walls = new Tris();
  if (b) buildings(b.pack, b.slice, centre, t, bld, b.skip);
  all(wallMesh, centre, walls);
  const meshes: CollideChunk['meshes'] = [];
  bld.out(1, half, meshes);
  walls.out(2, half, meshes);
  const prims: number[] = [];
  if (veg) trunks(veg, prims);
  if (wallMesh?.barriers) barrierPrims(wallMesh.barriers, centre, prims);
  return { key, cx: ox, cy: oy, tiles: [{ nx: n, nz: n, cell: CELL, e0: -half, n0: half, h }], meshes, prims: new Float32Array(prims), roads: new Float32Array(0),
    ms: performance.now() - t0 };
}

/** a walls chunk's collision alone, as collideBase makes it (its triangles but its barriers', with their materials, in
 *  pieces): sent again after a crash's fracture changed the walls (src/destruct/pieces.ts) */
export function collideWalls(wallMesh: ChunkMesh, centre: [number, number], chunk: number): CollideChunk['meshes'] {
  const walls = new Tris(), meshes: CollideChunk['meshes'] = [];
  all(wallMesh, centre, walls);
  walls.out(2, chunk / 2, meshes);
  return meshes;
}

/** how far the sculpting between a heightfield cell's corners may stand off the cell's two triangles (m) before the cell
 *  is replaced */
const SCULPT_OFF = 0.02;

/**
 * The heightfield has the terrain's finest spacing; sculpted ground is drawn at half that (src/render/terrain.ts
 * fineNode). A chunk with sculpting: each cell whose lattice points between its corners stand off its triangles is taken
 * out of the heightfield (`cells`, as for a drain) and laid in `ground` as the eight triangles drawn there. The other
 * cells stay in the heightfield. A point on an edge within SCULPT_OFF of it is laid on the edge, so a laid cell meets a
 * cell left in the heightfield, and another laid cell, without a gap.
 */
function sculptedCells(t: TerrainSampler, centre: [number, number], per: number, drawn: MeshGround, cells: Map<number, number>, ground: Tris): void {
  const sc = t.sculpt, d = t.t.detail.bounds;
  const ci = Math.floor((centre[0] - d[0]) / CHUNK), cj = Math.floor((centre[1] - d[1]) / CHUNK);
  const tile = sc?.tile(ci, cj);
  if (!sc || !tile) return;
  const half = CHUNK / 2, h = CELL / 2, P = SCULPT_P, chords = sc.chords(ci, cj);
  // (a cell's middle points as the terrain draws them; its corners have no chord)
  const off = (a: number, b: number, m: number) => Math.abs((chords ? drawnSculpt(tile[m], chords[m]) : tile[m]) - (tile[a] + tile[b]) * 0.5) > SCULPT_OFF;
  const id = [0, 0, 0, 0, 0, 0, 0, 0, 0], z = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < per; i++) {
    for (let j = 0; j < per; j++) {
      const c = i * per + j;
      if (cells.has(c)) continue;              // (a drain's or a cutting's)
      // the cell's nine lattice points, south-west first: rows run north, two lattice cells to a heightfield cell
      const o = (SCULPT_N - 2 * i - 2) * P + 2 * j;
      const sw = o, se = o + 2, nw = o + 2 * P, ne = nw + 2;
      const so = off(sw, se, o + 1), we = off(sw, nw, o + P), ea = off(se, ne, o + P + 2), no = off(nw, ne, nw + 1);
      if (!(so || we || ea || no || off(sw, ne, o + P + 1))) continue;
      cells.set(c, 3);
      const e0 = -half + j * CELL, n0 = half - (i + 1) * CELL;
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) z[r * 3 + q] = drawn.at(centre[0] + e0 + q * h, centre[1] + n0 + r * h);
      if (!so) z[1] = (z[0] + z[2]) * 0.5;
      if (!we) z[3] = (z[0] + z[6]) * 0.5;
      if (!ea) z[5] = (z[2] + z[8]) * 0.5;
      if (!no) z[7] = (z[6] + z[8]) * 0.5;
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) id[r * 3 + q] = ground.add(e0 + q * h, n0 + r * h, z[r * 3 + q]);
      // (each small cell split south-west to north-east, as drawn; anticlockwise from above)
      for (let r = 0; r < 2; r++) {
        for (let q = 0; q < 2; q++) {
          const a = id[r * 3 + q], b = id[r * 3 + q + 1], e = id[(r + 1) * 3 + q + 1], f = id[(r + 1) * 3 + q];
          ground.tri(a, b, e);
          ground.tri(a, e, f);
        }
      }
    }
  }
}

/** part 1 (`detail` null: the road base's decks and banks) or part 2 (`base` null: the street detail's sidewalks and kerbs,
 *  and the furniture; and the open drains, `pits`, cut into the ground): what stands clear of the ground in the road
 *  generators' meshes */
export function collideRoads(key: number, centre: [number, number], t: TerrainSampler, base: { surface: SolidMesh | null; up?: SolidMesh | null } | null,
  detail: { solid: SolidMesh | null; props: Float32Array } | null, roads: Float32Array | null, pits?: Pits | null,
  bed?: Float32Array | null, landmarks?: readonly LandmarkMesh[]): CollideChunk {
  const t0 = performance.now();
  const ground = new Tris(), solid = new Tris(), drawn = groundOf(t, centre, CHUNK, bed);
  raised(base?.surface ?? null, centre, drawn, RISE_BASE, ground);
  // (and the decks over a drain drawn in the lines layer, drawn apart before the drains' mask: src/gen/roads.ts `up`;
  // all of them, however near the ground: the drain's opening cuts the heightfield under them, and a deck laid flush on
  // the ground over it, as the N6's over the Caprice culvert, was a hole the width of the drain (10 Nov 2026))
  raised(base?.up ?? null, centre, drawn, -Infinity, ground);
  raised(detail?.solid ?? null, centre, drawn, RISE_DETAIL, ground);
  for (const m of landmarks ?? []) landmarkSolids(m, centre, CHUNK, ground, solid);
  // (the street detail part cuts the heightfield: across the cuttings' edges, and over the open drains, from the ground
  // as stepped)
  let cut: Uint32Array | null = null;
  if (pits) {
    const cells = new Map<number, number>(), per = Math.round(CHUNK / CELL);
    const steps = t.t.grade ? cutSteps(t.t.grade, centre, CHUNK, drawn, solid) : new Map<number, Piece[]>();
    if (pits.open.length) for (const v of cutGround(pits, centre, CHUNK, t, ground, drawn, steps)) cells.set((v >> 10) * per + ((v >> 2) & 255), v & 3);
    for (const [k, pieces] of steps) {
      for (const pc of pieces) layPiece(pc, ground);
      const c = Math.floor(k / 4);
      cells.set(c, (cells.get(c) ?? 0) | (k & 3));
    }
    sculptedCells(t, centre, per, drawn, cells, ground);
    if (cells.size) {
      cut = new Uint32Array(cells.size);
      let k = 0;
      for (const [c, bits] of cells) cut[k++] = (((Math.floor(c / per) << 8) | (c % per)) << 2) | bits;
    }
  }
  const meshes: CollideChunk['meshes'] = [];
  ground.out(0, CHUNK / 2, meshes);
  solid.out(1, CHUNK / 2, meshes);
  const prims: number[] = [];
  if (detail) furniture(detail.props, centre, prims);
  return { key, cx: centre[0], cy: centre[1], tiles: [], meshes, prims: new Float32Array(prims), roads: roads ?? new Float32Array(0),
    ...(cut?.length ? { cut } : {}), ms: performance.now() - t0 };
}

/** what the drains drawn in the editor (src/gen/drains.ts: their surfaces, three.js axes, and their openings' mask, both
 *  ways up) add to a chunk's pits: their surfaces but the water as what is inside, each opening once */
export function drawnPits(mesh: { positions: Float32Array; surf: Uint8Array; indices: ArrayLike<number> } | null,
  mask: { positions: Float32Array; indices: ArrayLike<number> } | null, water: number, out: Pits): void {
  if (mesh) {
    const P = mesh.positions, I = mesh.indices;
    for (let k = 0; k + 2 < I.length; k += 3) {
      if (mesh.surf[I[k] * 4] === water) continue;
      for (let c = 0; c < 3; c++) out.tris.push(P[I[k + c] * 3], -P[I[k + c] * 3 + 2], P[I[k + c] * 3 + 1]);
    }
  }
  if (mask) {
    const P = mask.positions, I = mask.indices;
    for (let k = 0; k + 2 < I.length; k += 3) {
      const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
      // (east, north: the anticlockwise copy of each)
      const ar = (P[b] - P[a]) * (P[a + 2] - P[c + 2]) - (P[a + 2] - P[b + 2]) * (P[c] - P[a]);
      if (ar > 1e-9) out.open.push(3, P[a], -P[a + 2], P[b], -P[b + 2], P[c], -P[c + 2]);
    }
  }
}
