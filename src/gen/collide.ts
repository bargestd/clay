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
//   - compound walls, fences and gates from the walls' kernel (src/gen/walls.ts wallSolids);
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
import type { Pits, SolidMesh } from './roads';
import { MESH_STEP, chunkGround, type MeshGround, type TerrainSampler } from './terrainSampler';
import { kernelMemory } from './roadKernel';
import { pit_open, pit_tris, RoadCollide } from '../wasm/pkg/accra_gen.js';
import type { LandmarkMesh } from './landmark';
import { CHUNK, TREE, type CollideChunk } from '../game/shared';
import type { WallSolids } from './walls';
import { PROP, RAMP_SIGN_VAR } from '../render/props';
import { CITY_LOOKS, CITY_POLE_H, cityLookNo } from '../data/powerLines';
import type { VegChunk } from './vegetation';
import { VEG_STEM } from '../veg/species';
import { vegModelH, vegModelOf } from '../veg/dealt';
import { shelterHash, shelterPaint } from '../render/kit/shelterPaint';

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
  const d = t.t.detail.bounds;
  return chunkGround(t, Math.floor((centre[0] - d[0]) / chunk), Math.floor((centre[1] - d[1]) / chunk), bed);
}

class Tris {
  v: number[] = [];
  i: number[] = [];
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
      out.push({ kind, v: new Float32Array(v), i: idx });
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
 *  knocked-down one is drawn by (src/render/vegetation.ts debris): its model as the variant (bit 7: in flower), its
 *  look's third and fourth bytes as one number, its turn (the heading, so its body turns as the plant does), its own
 *  scale (its model taken out) and height */
function trunks(v: VegChunk, out: number[]): void {
  for (let i = 0; i < v.n; i++) {
    const o = i * 4, sp = v.prm[o + 1] & 7;
    if (sp === 5) continue;                                   // shrubs
    const { model, scale } = vegModelOf(v.inst[o + 3]);
    const tall = vegModelH(model) * scale, r = VEG_STEM[sp] * tall;
    if (r < 0.05) continue;
    const h = Math.min(4, tall), yaw = v.prm[o] * ((2 * Math.PI) / 256);
    out.push(1, v.inst[o], -v.inst[o + 2], v.inst[o + 1] + h / 2, r, Math.max(0, h / 2 - r), 0, 0, TREE, model | (((v.prm[o + 1] >> 3) & 7) >= 4 ? 128 : 0), -yaw,
      v.prm[o + 2] + 256 * v.prm[o + 3], scale, tall);
  }
}

// ------------------------------------------------------------------ hand-built models
/**
 * A hand-built model's collision (the registry's `col`: the model's `<id>-col.glb` of blender/lib/accra.py `col_*`
 * objects, or its plain low version, placed as the model is: src/gen/landmark.ts buildLandmark), the triangles whose
 * middles lie in this chunk: the ones painted COL_GROUND (a deck, a ramp, a walkway) or, unpainted, facing up are
 * driven on, the ones painted COL_SOLID or not facing up are solid (piers, parapets, walls). Kobina, 8 Nov 2026, of the
 * bridges: "you can drive through the piers"; the models were drawn and never in the collision. (Read by
 * wasm/accra-gen/src/roads/collide.rs `model`, which has the two colours.)
 */
export const COL_GROUND_RGB = [0, 255, 0] as const;
export const COL_SOLID_RGB = [255, 0, 0] as const;

/** part 0: the ground (`bed`: laid flat under the chunk's roads), the buildings (`skip`: hidden in the editor), the
 *  walls and the trees */
export function collideBase(key: number, centre: [number, number], chunk: number, t: TerrainSampler,
  b: { pack: DecodedPack; slice: ChunkSlice; skip?: Set<number> } | null, walls: WallSolids | null, veg: VegChunk | null,
  bed?: Float32Array | null): CollideChunk {
  const t0 = performance.now();
  const [ox, oy] = centre, half = chunk / 2;
  const n = Math.round(chunk / CELL) + 1;
  // (the corners as drawn: laid flat where the ground nearly is, sculpted, graded; MeshGround)
  const h = groundOf(t, centre, chunk, bed).field(ox - half, oy + half, CELL, n);
  const bld = new Tris();
  if (b) buildings(b.pack, b.slice, centre, t, bld, b.skip);
  const meshes: CollideChunk['meshes'] = [];
  bld.out(1, half, meshes);
  if (walls) meshes.push(...walls.meshes);
  const prims: number[] = [];
  if (veg) trunks(veg, prims);
  if (walls) for (const v of walls.prims) prims.push(v);
  return { key, cx: ox, cy: oy, tiles: [{ nx: n, nz: n, cell: CELL, e0: -half, n0: half, h }], meshes, prims: new Float32Array(prims), roads: new Float32Array(0),
    ms: performance.now() - t0 };
}

/** a chunk's market stands (wasm/accra-trade city_solids: PRIM_REC each in the city's metres, the twelfth whether they
 *  stand on the ground, the last two their foot), stood on the ground as it is drawn */
export function collideStands(key: number, centre: [number, number], chunk: number, t: TerrainSampler, bed: Float32Array | null | undefined, recs: Float32Array): CollideChunk {
  const t0 = performance.now();
  groundOf(t, centre, chunk, bed).k.stand(recs, centre[0], centre[1]);
  return { key, cx: centre[0], cy: centre[1], tiles: [], meshes: [], prims: recs, roads: new Float32Array(0), ms: performance.now() - t0 };
}

/** the road chunks' collision kernel (wasm/accra-gen/src/roads/collide.rs), one a worker: its inputs staged in its memory */
let kernel: RoadCollide | null = null;
const F0 = new Float32Array(0), I0 = new Uint32Array(0), B0 = new Uint8Array(0);
function stage(f: readonly ArrayLike<number>[], i: ArrayLike<number> = I0, d: readonly ArrayLike<number>[] = [], b: ArrayLike<number> = B0): RoadCollide {
  const K = (kernel ??= new RoadCollide()), n = (a: readonly ArrayLike<number>[]) => a.reduce((m, v) => m + v.length, 0);
  const at = K.room(n(f), i.length, n(d), b.length), M = kernelMemory(), [fa, ia, da, ba] = new Uint32Array(M, at, 4);
  let k = fa >>> 2;
  const F = new Float32Array(M), D = new Float64Array(M);
  for (const v of f) { F.set(v, k); k += v.length; }
  k = da >>> 3;
  for (const v of d) { D.set(v, k); k += v.length; }
  new Uint32Array(M).set(i, ia >>> 2);
  new Uint8Array(M).set(b, ba);
  return K;
}

/** part 1 (`detail` null: the road base's decks and banks) or part 2 (`base` null: the street detail's sidewalks and kerbs,
 *  and the furniture; and the open drains, `pits`, cut into the ground): what stands clear of the ground in the road
 *  generators' meshes */
export function collideRoads(key: number, centre: [number, number], t: TerrainSampler, base: { surface: SolidMesh | null; up?: SolidMesh | null } | null,
  detail: { solid: SolidMesh | null; props: Float32Array } | null, roads: Float32Array | null, pits?: Pits | null,
  bed?: Float32Array | null, landmarks?: readonly LandmarkMesh[]): CollideChunk {
  const t0 = performance.now();
  const g = groundOf(t, centre, CHUNK, bed).k;
  stage([F0]).begin(centre[0], centre[1]);
  const raised = (m: SolidMesh | null | undefined, rise: number) => { if (m) stage([m.positions], m.indices).raised(g, m.positions.length, m.indices.length, rise); };
  raised(base?.surface, RISE_BASE);
  // (and the decks over a drain drawn in the lines layer, drawn apart before the drains' mask: src/gen/roads.ts `up`;
  // all of them, however near the ground: the drain's opening cuts the heightfield under them, and a deck laid flush on
  // the ground over it, as the N6's over the Caprice culvert, was a hole the width of the drain (10 Nov 2026))
  raised(base?.up, -Infinity);
  raised(detail?.solid, RISE_DETAIL);
  for (const m of landmarks ?? []) if (m.opaque) stage([m.opaque.positions, m.opaque.normals], I0, [], m.opaque.colors).model(m.opaque.positions.length);
  // The street detail part cuts the heightfield, and lays the ground there itself:
  //   - across a cutting's edge (the grading): the heightfield's corners take one surface or the other, so each triangle
  //     across it was a ramp from the land down to the floor: up to 2.7 m over the road in the outer lanes of the Ako
  //     Adjei cutting, and as much under the service roads on its walls (Kobina, 8 Nov 2026: "invisible blockers and
  //     sinking parts"). Now the land and the floor each on its own plane, and the step between them a wall;
  //   - over the open drains, from the ground as stepped: what is left of each triangle outside the openings, and the
  //     drains' insides;
  //   - where it is sculpted in the editor, drawn at half the heightfield's spacing: the eight triangles drawn in a cell.
  const len = (a: readonly Float64Array[]) => a.reduce((n, v) => n + v.length, 0);
  if (pits) stage([F0], I0, [...pits.open, ...pits.tris]).cuts(g, len(pits.open), len(pits.tris));
  const at = kernel!.finish(), M = kernelMemory(), [pa, pn, va, , ia, , ca, cn] = new Uint32Array(M, at, 8);
  const P = new Uint32Array(M, pa, pn), meshes: CollideChunk['meshes'] = [];
  for (let k = 0; k < pn; k += 5) meshes.push({ kind: P[k], v: new Float32Array(M, va + 4 * P[k + 1], P[k + 2]).slice(), i: new Uint32Array(M, ia + 4 * P[k + 3], P[k + 4]).slice() });
  const cut = cn ? new Uint32Array(M, ca, cn).slice() : null;
  const prims: number[] = [];
  if (detail) furniture(detail.props, centre, prims);
  return { key, cx: centre[0], cy: centre[1], tiles: [], meshes, prims: new Float32Array(prims), roads: roads ?? new Float32Array(0),
    ...(cut ? { cut } : {}), ms: performance.now() - t0 };
}

/** what the drains drawn in the editor (src/gen/drains.ts: their surfaces, three.js axes, and their openings' mask, both
 *  ways up) add to a chunk's pits: their surfaces but the water as what is inside, each opening once */
export function drawnPits(mesh: { positions: Float32Array; surf: Uint8Array; indices: ArrayLike<number> } | null,
  mask: { positions: Float32Array; indices: ArrayLike<number> } | null, water: number, out: Pits): void {
  if (mesh) out.tris.push(pit_tris(mesh.positions, mesh.surf, Uint32Array.from(mesh.indices), water));
  if (mask) out.open.push(pit_open(mask.positions, Uint32Array.from(mask.indices)));
}
