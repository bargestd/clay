// Authored buildings of one chunk (runs in the generation workers): finds the pack's buildings that have a spec,
// builds them, and returns their indices so the procedural shell leaves them out (docs/ARCHITECTURE.md §7.5.1).
// Specs match by OSM id (w123, r123, p123); Open Buildings footprints carry no id in the packs, so their specs are
// written as `ob@x,y` (local metres near the footprint's centroid, as tools/hero/inventory.py prints them).
// A chunk's buildings are built by two jobs: 'shell' with the buildings layer (the opaque surfaces and the glass, seen
// from as far as the city loads) and 'detail' when the camera is near enough to see the small parts (Quality.heroDetailR).
import { locationSeed, osmSeed } from '../../core/hash';
import type { ChunkSlice, DecodedPack } from '../../data/pack';
import type { HeroSpec } from '../../hero/types';
import type { TerrainSampler } from '../terrainSampler';
import { buildHero } from './build';
import { Stream, type HeroFaces, type HeroMesh, type HeroMeshPart } from './out';
import { centroid, type V2 } from './outline';
import { wallSwap } from './walls';
import { structsReady, wallFaces } from '../structs';
import { buildingConcrete } from '../buildingConcrete';
import { LOOK_BYTES, concreteOf, packConcrete } from '../../surface/look';
import type { ChunkBuildingEdits } from '../worldEdits';
import { stationFaces, stationThings } from '../fuel/faces';
import type { StationRow } from '../../fuel/types';

const PREFIX = ['w', 'r', 'ob', 'p'];
/** faces stacked on one another are joined (Stream.merge) */
const MERGE = true;
const OB_MATCH = 3.0;   // metres between an ob@ spec point and the footprint centroid

export interface HeroChunk { mesh: HeroMesh | null; skip: Set<number>; /** pack index -> spec for buildings the procedural kernel draws with authored settings */ overrides: Map<number, HeroSpec> }

/** `want`: which streams to build. `packed`: as face records about the chunk's centre (Quality.heroPack), not vertices.
 *  `edits`: the editor's (src/gen/worldEdits.ts): an authored building hidden is left out, one moved or turned is built
 *  where it now stands, and its floors can change. `stations`: the fuel stations whose canopy centre is in the chunk
 *  (src/fuel, Quality.fuel), built into the same streams (src/gen/fuel/faces.ts); `zones`: the stations whose
 *  canopy could cover this chunk's footprints, which are left out under it. */
/** `concrete`: the walls the editor made concrete go to a mesh of their own (Quality.concrete, the module loaded:
 *  src/gen/structs.ts); without it they are its plain colour */
/** `shops`: with the shop gate models (Quality.shopGates): the shops' openings get gate records (the detail pass's
 *  `shopGates`) in place of their drawn shutters */
/** `want`: 'shell' the authored buildings' shells, 'detail' their small parts, 'plan' nothing built (only which
 *  buildings are skipped and which are built by the roof kernel with authored settings: the roofs' parts, Quality.roofParts) */
export function buildHeroChunk(p: DecodedPack, s: ChunkSlice, centre: [number, number], terrain: TerrainSampler, specs: Map<string, HeroSpec>,
  want: 'shell' | 'detail' | 'plan' = 'shell', packed = true, edits?: ChunkBuildingEdits | null, stations?: StationRow[], zones?: StationRow[], shops = false, concrete = false): HeroChunk {
  const t0 = performance.now();
  const shopRecs: number[] | null = shops && want === 'detail' ? [] : null;
  const q = p.quant;
  const [ox, oy] = centre;
  const oqx = Math.round(ox / q), oqy = Math.round(oy / q);
  const skip = new Set<number>();
  const overrides = new Map<number, HeroSpec>();
  // Open Buildings specs by position, only those near this chunk (a long street's area holds hundreds of them, and
  // each footprint is tested against every one kept here)
  const obSpecs: { x: number; y: number; spec: HeroSpec }[] = [];
  for (const [id, spec] of specs) {
    if (!id.startsWith('ob@')) continue;
    const [x, y] = id.slice(3).split(',').map(Number);
    if (Math.abs(x - ox) > 320 || Math.abs(y - oy) > 320) continue;
    obSpecs.push({ x, y, spec });
  }
  const op = new Stream(ox, -oy), dt = new Stream(ox, -oy), gl = new Stream(ox, -oy);
  if (want === 'detail') op.off = gl.off = true; else dt.off = true;
  // the walls made concrete: their faces, each with its building's number in its extra bytes, the buildings' ground
  // heights and looks
  const kn = concrete && want === 'shell' && structsReady() ? new Stream(ox, -oy) : null;
  const knG: number[] = [], knL: number[] = [];
  let n = 0;
  for (let b = s.first; b < s.first + s.count; b++) {
    const src = p.flags[b] & 3;
    const r0 = p.ringFirst[b];
    const v0 = p.ringVert[r0], nv = p.ringLen[r0];
    let spec: HeroSpec | undefined;
    const ring: V2[] = [];
    for (let k = 0; k < nv; k++) ring.push([ox + p.verts[(v0 + k) * 2] * q, oy + p.verts[(v0 + k) * 2 + 1] * q]);
    // area centroid, as tools/hero/inventory.py prints it for ob@ ids
    let [cx, cy] = centroid(ring);
    // under a fuel station's canopy: the kit stands there (its footprint, a second outline of it, a booth under it)
    if (zones?.length && underCanopy(cx, cy, zones)) { skip.add(b); continue; }
    if (src === 2) {
      for (const o of obSpecs) if (Math.hypot(o.x - cx, o.y - cy) < OB_MATCH) { spec = o.spec; break; }
    } else {
      spec = specs.get(PREFIX[src] + p.key[b]);
    }
    if (!spec) continue;
    if (spec.skip) { skip.add(b); continue; }
    const ed = edits?.raw.get(b);
    if (ed?.hidden) { skip.add(b); continue; }
    if (ed?.floors && !spec.procedural) spec = { ...spec, floors: ed.floors, floorH: ed.floorH ?? spec.floorH };
    // where the editor moved, turned or reshaped it: its outline as it now stands (src/gen/worldEdits.ts outlinesPack;
    // its spec builds on whatever outline it is given, its sides found again on the new one)
    const geo = edits?.geo, edited = !!geo && (edits!.moved.has(b) || edits!.shaped.has(b));
    if (edited) {
      const gr = geo!.ringFirst[b], gv = geo!.ringVert[gr], gn = geo!.ringLen[gr];
      ring.length = 0;
      for (let k = 0; k < gn; k++) ring.push([ox + geo!.verts[(gv + k) * 2] * q, oy + geo!.verts[(gv + k) * 2 + 1] * q]);
      [cx, cy] = centroid(ring);
    }
    if (spec.procedural) {
      overrides.set(b, spec);
      if (!spec.procedural.roofOnly) continue;
    }
    if (want === 'plan') { if (!spec.procedural?.roofOnly) skip.add(b); continue; }
    const g = terrain.heightAt(cx, cy);
    let gmin = g;
    for (const [x, y] of ring) gmin = Math.min(gmin, terrain.heightAt(x, y));
    const seed = src === 2 ? locationSeed(oqx + p.verts[v0 * 2], oqy + p.verts[v0 * 2 + 1]) : osmSeed(p.key[b], src);
    // edges shared with a neighbour (bit k: ring edge k, k < 16), in the ring's own coordinates (moved with it)
    const pp = edited ? geo! : p, pm = pp.party ? pp.party[b] : 0, nr = ring.length;
    let party: [V2, V2][] | undefined;
    if (pm) {
      party = [];
      for (let k = 0; k < Math.min(16, nr); k++) if (pm & (1 << k)) party.push([ring[k], ring[(k + 1) % nr]]);
    }
    // (its walls as the editor has them: src/gen/hero/walls.ts)
    const ov = edits?.overrides.get(b)?.procedural, sw = wallSwap(spec, ov, kn);
    op.swap = sw; dt.swap = sw && { hex: sw.hex, to: null };
    if (sw?.to) {
      kn!.e[0] = knG.length & 255; kn!.e[1] = knG.length >> 8;
      knG.push(g);
      knL.push(...packConcrete(concreteOf(ov!.surfaceLook, buildingConcrete(ov!.concId ?? spec.id)), new Uint8Array(LOOK_BYTES)));
    }
    try {
      buildHero(spec, { ring, g, gmin, seed, party, shops: shops ? { out: shopRecs, kind: ed?.shopGate, open: ed?.shopOpen, sells: ed?.shopSells, stock: ed?.shopStock } : undefined }, op, dt, gl);
      if (!spec.procedural?.roofOnly) skip.add(b);
      n++;
    } catch (e) {
      console.error(`hero ${spec.id}:`, e);
    }
    op.swap = dt.swap = op.twin = dt.twin = null;
  }
  if (want === 'plan') return { mesh: null, skip, overrides };
  if (stations?.length) { stationFaces(stations, terrain, ox, oy, op, dt, gl); n += stations.length; }
  if (!n || op.count + dt.count + gl.count + (kn?.count ?? 0) === 0) return { mesh: null, skip, overrides };
  if (MERGE) { op.merge(); dt.merge(); kn?.merge(); }
  const kf = kn?.faces(), conc = kf ? wallFaces(kf, knG, Uint8Array.from(knL), ox, -oy) : undefined;
  const faces = [op.faces(), dt.faces(), gl.faces(true)];
  // in world axes, for all three
  const bounds = new Float32Array([
    Math.min(op.minX, dt.minX, gl.minX) + ox, Math.min(op.minY, dt.minY, gl.minY), Math.min(op.minZ, dt.minZ, gl.minZ) - oy,
    Math.max(op.maxX, dt.maxX, gl.maxX) + ox, Math.max(op.maxY, dt.maxY, gl.maxY), Math.max(op.maxZ, dt.maxZ, gl.maxZ) - oy,
  ]);
  const tris = faces.reduce((a, f) => a + (f?.tris ?? 0), 0);
  const lobby = packed && faces[2] ? lobbyPicks(faces[2], ox, -oy, terrain) : undefined;
  const [opaque, detail, glass] = packed ? faces : [op.part(), dt.part(), gl.part(true)];
  const shopGates = shopRecs?.length ? new Float32Array(shopRecs) : undefined;
  return { mesh: { packed, origin: [ox, -oy], opaque, detail, glass, lobby, conc, shopGates, things: want === 'detail' && stations?.length ? stationThings(stations, terrain) : undefined, buildings: n, tris: tris + (kf?.tris ?? 0), bounds, genMs: performance.now() - t0 }, skip, overrides };
}

/** Where lit lobbies and shopfronts spill light at night: the ground-floor panes whose rooms are always lit (flags
 *  bits 6-7 = 2), one place every ~4 m along the facade, as [x, y, z, direction x, z] in world axes. (The lighting
 *  used to read this out of the glass mesh on the main thread when the chunk appeared.) */
function lobbyPicks(gl: HeroFaces, ox: number, oz: number, terrain: TerrainSampler): Float32Array {
  const picks: number[] = [];
  const P = [gl.a, gl.b, gl.c, gl.d];
  for (let i = 0; i < gl.count; i++) {
    if ((gl.extra[i * 4 + 3] >> 6) !== 2) continue;
    const o = i * 3;
    const ex = gl.c[o] - gl.a[o], ey = gl.c[o + 1] - gl.a[o + 1], ez = gl.c[o + 2] - gl.a[o + 2];
    const fx = gl.d[o] - gl.b[o], fy = gl.d[o + 1] - gl.b[o + 1], fz = gl.d[o + 2] - gl.b[o + 2];
    const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
    if (Math.abs(ny) > 0.3 * Math.hypot(nx, ny, nz)) continue;
    const hl = Math.hypot(nx, nz) || 1;
    // the pane's two triangles in turn, as the mesh had them: a b c, then a c d
    for (let t = 0; t < 2; t++) {
      const B = P[1 + t], C = P[2 + t];
      const minY = Math.min(gl.a[o + 1], B[o + 1], C[o + 1]);
      const cx = (gl.a[o] + B[o] + C[o]) / 3 + ox, cz = (gl.a[o + 2] + B[o + 2] + C[o + 2]) / 3 + oz;
      const ground = terrain.heightAt(cx, -cz);
      if (minY - ground > 3.5) continue;         // ground-floor glass only
      const x = cx + (nx / hl) * 0.4, y = ground + 2.4, z = cz + (nz / hl) * 0.4;
      let near = false;
      for (let k = 0; k < picks.length && !near; k += 5) near = (picks[k] - x) ** 2 + (picks[k + 1] - y) ** 2 + (picks[k + 2] - z) ** 2 < 16;
      if (!near) picks.push(x, y, z, nx / hl, nz / hl);
    }
  }
  return new Float32Array(picks);
}

export function heroTransfer(m: HeroMesh | null): ArrayBufferLike[] {
  if (!m) return [];
  const out: ArrayBufferLike[] = [m.bounds.buffer];
  if (m.lobby) out.push(m.lobby.buffer);
  if (m.shopGates) out.push(m.shopGates.buffer);
  if (m.things) out.push(m.things.buffer);
  if (m.conc) for (const a of Object.values(m.conc) as ArrayBufferView[]) out.push(a.buffer);
  for (const part of [m.opaque, m.detail, m.glass]) {
    if (!part) continue;
    if (m.packed) {
      const f = part as HeroFaces;
      out.push(f.a.buffer, f.b.buffer, f.c.buffer, f.d.buffer, f.uvs.buffer, f.colors.buffer, f.extra.buffer, f.bounds.buffer, ...(f.frame ? [f.frame.buffer] : []));
    } else {
      const v = part as HeroMeshPart;
      out.push(v.positions.buffer, v.normals.buffer, v.uvs.buffer, v.colors.buffer, v.extra.buffer, v.indices.buffer, ...(v.frame ? [v.frame.buffer] : []));
    }
  }
  return out;
}

/** Is a footprint's centre under one of these stations' canopies (their rectangle and a metre round it)? */
export function underCanopy(x: number, y: number, stations: StationRow[]): boolean {
  for (const st of stations) {
    if (!(st.L > 0)) continue;
    const t = (st.h * Math.PI) / 180, ux = Math.sin(t), uy = Math.cos(t);
    const dx = x - st.x, dy = y - st.y;
    if (Math.abs(dx * ux + dy * uy) <= st.L / 2 + 1 && Math.abs(dx * uy - dy * ux) <= st.D / 2 + 1) return true;
  }
  return false;
}

/** Pack indices of the slice's authored buildings (the same matching as buildHeroChunk, without building them), and
 *  those under a fuel station's canopy (`zones`). Buildings the roof kernel draws from a spec (`kernel()`: procedural
 *  without roofOnly) go into `bare` instead when it is given: their shell is still the generated one, but with the
 *  spec's storeys and roof, so clutter planned from the pack's height and roof (tanks, stair rooms, wall units) would
 *  float or sink (N1 frontage, 15 Nov 2026: a stair room hanging 6 m over a one-storey kernel house). */
export function heroIndices(p: DecodedPack, s: ChunkSlice, centre: [number, number], specs: Map<string, HeroSpec>, zones?: StationRow[],
  bare?: Set<number>): Set<number> {
  const q = p.quant;
  const out = new Set<number>();
  const obs: [number, number, boolean][] = [];
  const authored = (sp: HeroSpec) => !sp.procedural || !!sp.procedural.roofOnly;
  for (const [id, sp] of specs) {
    if (!id.startsWith('ob@')) continue;
    const a = authored(sp);
    if (!a && !bare) continue;
    const xy = id.slice(3).split(',').map(Number) as [number, number];
    if (Math.abs(xy[0] - centre[0]) <= 320 && Math.abs(xy[1] - centre[1]) <= 320) obs.push([xy[0], xy[1], a]);
  }
  for (let b = s.first; b < s.first + s.count; b++) {
    const src = p.flags[b] & 3;
    if (zones?.length) {
      const r0 = p.ringFirst[b], v0 = p.ringVert[r0], nv = p.ringLen[r0];
      const ring: V2[] = [];
      for (let k = 0; k < nv; k++) ring.push([centre[0] + p.verts[(v0 + k) * 2] * q, centre[1] + p.verts[(v0 + k) * 2 + 1] * q]);
      const [cx, cy] = centroid(ring);
      if (underCanopy(cx, cy, zones)) { out.add(b); continue; }
    }
    if (src !== 2) {
      const sp = specs.get(PREFIX[src] + p.key[b]);
      if (sp) (authored(sp) ? out : bare)?.add(b);
      continue;
    }
    if (!obs.length) continue;
    const r0 = p.ringFirst[b], v0 = p.ringVert[r0], nv = p.ringLen[r0];
    const ring: V2[] = [];
    for (let k = 0; k < nv; k++) ring.push([centre[0] + p.verts[(v0 + k) * 2] * q, centre[1] + p.verts[(v0 + k) * 2 + 1] * q]);
    const [cx, cy] = centroid(ring);
    const hit = obs.find(([x, y]) => Math.hypot(x - cx, y - cy) < OB_MATCH);
    if (hit) (hit[2] ? out : bare)?.add(b);
  }
  return out;
}
