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
//   - the carriageways' centre lines, where a spawned vehicle or person is put (on the nearest road).
// Everything in metres from the chunk's centre (east, north) with heights absolute. The same on every preset: it is
// gameplay (perf-gate contract), so it never reads Quality. A chunk comes in three parts, three jobs, so each stays
// inside a job's 50 ms: the ground, buildings and walls (part 0), what the road base generator makes (part 1: decks,
// banks) and what the street detail generator makes (part 2: sidewalks, kerbs, furniture).
import earcut from 'earcut';
import type { ChunkSlice, DecodedPack } from '../data/pack';
import type { ChunkMesh } from './buildings';
import type { SolidMesh } from './roads';
import { MESH_STEP, MeshGround, RoadBed, type TerrainSampler } from './terrainSampler';
import { CHUNK, JERSEY, RAIL, TREE, type CollideChunk } from '../game/shared';
import { BARRIER_REC } from './walls';
import { GUARD } from './wallStyles';
import { PROP } from '../render/props';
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
      case PROP.utilityPole: case PROP.utilityPoleLamp: cap(0.15, 9); break;
      case PROP.trafficLight: cap(0.14, 5); break;
      case PROP.stopSign: case PROP.giveWaySign: case PROP.speedSign: case PROP.nameSign: case PROP.busStopPole: cap(0.05, 2.6); break;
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

/** part 1 (`detail` null: the road base's decks and banks) or part 2 (`base` null: the street detail's sidewalks and kerbs,
 *  and the furniture): what stands clear of the ground in the road generators' meshes */
export function collideRoads(key: number, centre: [number, number], t: TerrainSampler, base: { surface: SolidMesh | null } | null,
  detail: { solid: SolidMesh | null; props: Float32Array } | null, roads: Float32Array | null,
  bed?: Float32Array | null): CollideChunk {
  const t0 = performance.now();
  const ground = new Tris(), drawn = groundOf(t, centre, CHUNK, bed);
  raised(base?.surface ?? null, centre, drawn, RISE_BASE, ground);
  raised(detail?.solid ?? null, centre, drawn, RISE_DETAIL, ground);
  const meshes: CollideChunk['meshes'] = [];
  ground.out(0, CHUNK / 2, meshes);
  const prims: number[] = [];
  if (detail) furniture(detail.props, centre, prims);
  return { key, cx: centre[0], cy: centre[1], tiles: [], meshes, prims: new Float32Array(prims), roads: roads ?? new Float32Array(0),
    ms: performance.now() - t0 };
}
