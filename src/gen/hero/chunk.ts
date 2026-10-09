// Authored buildings of one chunk (runs in the generation workers): finds the pack's buildings that have a spec,
// builds them, and returns their indices so the procedural shell leaves them out (docs/ARCHITECTURE.md §7.5.1).
// Specs match by OSM id (w123, r123, p123); Open Buildings footprints carry no id in the packs, so their specs are
// written as `ob@x,y` (local metres near the footprint's centroid, as tools/hero/inventory.py prints them).
import { locationSeed, osmSeed } from '../../core/hash';
import type { ChunkSlice, DecodedPack } from '../../data/pack';
import type { HeroSpec } from '../../hero/types';
import type { TerrainSampler } from '../terrainSampler';
import { buildHero } from './build';
import { Stream, type HeroMesh } from './out';
import { centroid, type V2 } from './outline';

const PREFIX = ['w', 'r', 'ob', 'p'];
const OB_MATCH = 3.0;   // metres between an ob@ spec point and the footprint centroid

export interface HeroChunk { mesh: HeroMesh | null; skip: Set<number>; /** pack index -> spec for buildings the procedural kernel draws with authored settings */ overrides: Map<number, HeroSpec> }

export function buildHeroChunk(p: DecodedPack, s: ChunkSlice, centre: [number, number], terrain: TerrainSampler, specs: Map<string, HeroSpec>): HeroChunk {
  const t0 = performance.now();
  const q = p.quant;
  const [ox, oy] = centre;
  const oqx = Math.round(ox / q), oqy = Math.round(oy / q);
  const skip = new Set<number>();
  const overrides = new Map<number, HeroSpec>();
  // Open Buildings specs by position
  const obSpecs: { x: number; y: number; spec: HeroSpec }[] = [];
  for (const [id, spec] of specs) {
    if (!id.startsWith('ob@')) continue;
    const [x, y] = id.slice(3).split(',').map(Number);
    obSpecs.push({ x, y, spec });
  }
  const op = new Stream(), dt = new Stream(), gl = new Stream();
  let n = 0;
  for (let b = s.first; b < s.first + s.count; b++) {
    const src = p.flags[b] & 3;
    const r0 = p.ringFirst[b];
    const v0 = p.ringVert[r0], nv = p.ringLen[r0];
    let spec: HeroSpec | undefined;
    const ring: V2[] = [];
    for (let k = 0; k < nv; k++) ring.push([ox + p.verts[(v0 + k) * 2] * q, oy + p.verts[(v0 + k) * 2 + 1] * q]);
    // area centroid, as tools/hero/inventory.py prints it for ob@ ids
    const [cx, cy] = centroid(ring);
    if (src === 2) {
      for (const o of obSpecs) if (Math.hypot(o.x - cx, o.y - cy) < OB_MATCH) { spec = o.spec; break; }
    } else {
      spec = specs.get(PREFIX[src] + p.key[b]);
    }
    if (!spec) continue;
    if (spec.skip) { skip.add(b); continue; }
    if (spec.procedural) {
      overrides.set(b, spec);
      if (!spec.procedural.roofOnly) continue;
    }
    const g = terrain.heightAt(cx, cy);
    let gmin = g;
    for (const [x, y] of ring) gmin = Math.min(gmin, terrain.heightAt(x, y));
    const seed = src === 2 ? locationSeed(oqx + p.verts[v0 * 2], oqy + p.verts[v0 * 2 + 1]) : osmSeed(p.key[b], src);
    try {
      buildHero(spec, { ring, g, gmin, seed }, op, dt, gl);
      if (!spec.procedural?.roofOnly) skip.add(b);
      n++;
    } catch (e) {
      console.error(`hero ${spec.id}:`, e);
    }
  }
  if (!n) return { mesh: null, skip, overrides };
  const opaque = op.part(), detail = dt.part(), glass = gl.part(true);
  const bounds = new Float32Array([
    Math.min(op.minX, dt.minX, gl.minX), Math.min(op.minY, dt.minY, gl.minY), Math.min(op.minZ, dt.minZ, gl.minZ),
    Math.max(op.maxX, dt.maxX, gl.maxX), Math.max(op.maxY, dt.maxY, gl.maxY), Math.max(op.maxZ, dt.maxZ, gl.maxZ),
  ]);
  const tris = ((opaque?.indices.length ?? 0) + (detail?.indices.length ?? 0) + (glass?.indices.length ?? 0)) / 3;
  return { mesh: { opaque, detail, glass, buildings: n, tris, bounds, genMs: performance.now() - t0 }, skip, overrides };
}

export function heroTransfer(m: HeroMesh | null): ArrayBufferLike[] {
  if (!m) return [];
  const out: ArrayBufferLike[] = [m.bounds.buffer];
  for (const part of [m.opaque, m.detail, m.glass]) {
    if (part) out.push(part.positions.buffer, part.normals.buffer, part.uvs.buffer, part.colors.buffer, part.extra.buffer, part.indices.buffer, ...(part.frame ? [part.frame.buffer] : []));
  }
  return out;
}

/** Pack indices of the slice's authored buildings (the same matching as buildHeroChunk, without building them). */
export function heroIndices(p: DecodedPack, s: ChunkSlice, centre: [number, number], specs: Map<string, HeroSpec>): Set<number> {
  const q = p.quant;
  const out = new Set<number>();
  const obs: [number, number][] = [];
  const authored = (sp: HeroSpec) => !sp.procedural || !!sp.procedural.roofOnly;
  for (const [id, sp] of specs) if (id.startsWith('ob@') && authored(sp)) obs.push(id.slice(3).split(',').map(Number) as [number, number]);
  for (let b = s.first; b < s.first + s.count; b++) {
    const src = p.flags[b] & 3;
    if (src !== 2) { const sp = specs.get(PREFIX[src] + p.key[b]); if (sp && authored(sp)) out.add(b); continue; }
    if (!obs.length) continue;
    const r0 = p.ringFirst[b], v0 = p.ringVert[r0], nv = p.ringLen[r0];
    const ring: V2[] = [];
    for (let k = 0; k < nv; k++) ring.push([centre[0] + p.verts[(v0 + k) * 2] * q, centre[1] + p.verts[(v0 + k) * 2 + 1] * q]);
    const [cx, cy] = centroid(ring);
    if (obs.some(([x, y]) => Math.hypot(x - cx, y - cy) < OB_MATCH)) out.add(b);
  }
  return out;
}
