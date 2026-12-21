// The city's grass as patches, for the editor's picking (Kobina, 9 Nov 2026: "making grass patches (areas) selectable and
// customisable individually / independently"; "a lot of these disjoint patches should be merged, cos there's no space
// between them"): the pipeline's grasspatches stage (public/data/v1/ground/grass_patches.bin, gzipped), each patch a
// stretch of one kind of ground that touches itself, cut only by roads, as runs of 10 m cells. Read the first time the
// editor asks (a click on grass, or the Grass rows), never by the game. A coarse grid of the patches' boxes finds the
// patch under a cell in a few lookups.
import * as THREE from 'three';
import { host } from './host';
import { LANDMARKS } from '../hero/landmarks.gen';
import { flat, f32, freeing, idx32, turfReady, turfRs, u8 } from './turfWasm';

void turfReady();

export interface PatchIndex {
  /** the class grid: cells east and south, its west and north edges (local m), the cell (m) */
  w: number; h: number; x0: number; y1: number; cell: number;
  /** patches and their runs; `tag` tells this file's numbering from another's (a picked patch's row id: its counts and
   *  the file's checksum) */
  n: number; tag: string;
  kind: Uint8Array; box: Uint16Array; area: Uint32Array; start: Uint32Array; runs: Uint16Array;
  bw: number;
  /** the patches under each bucket of cells, in wasm (wasm/accra-turf Patches), made the first time asked */
  rs?: import('../wasm/turf/accra_turf.js').Patches;
}

const BUCKET = 64;
let index: PatchIndex | null = null;
let loading: Promise<PatchIndex | null> | null = null;

async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** the gzip trailer's checksum of the contents (0 for a file not gzipped): the patches' numbering changes whenever the
 *  file does (a delete cleared, one undone put back), and the counts alone can come back the same */
function sumOf(buf: ArrayBuffer): number {
  const b = new Uint8Array(buf);
  return b.length > 18 && b[0] === 0x1f && b[1] === 0x8b ? new DataView(buf).getUint32(b.length - 8, true) : 0;
}

function parse(buf: ArrayBuffer, sum = 0): PatchIndex {
  const head = new Uint32Array(buf, 0, 8);
  if (head[0] !== 0x31505247) throw new Error('grass patches: not a patch file');
  const [, w, h, n, nr] = head;
  const x0 = new Int32Array(buf, 20, 1)[0], y1 = new Int32Array(buf, 24, 1)[0], cell = head[7];
  let o = 32;
  const kind = new Uint8Array(buf, o, n); o += Math.ceil(n / 4) * 4;
  const box = new Uint16Array(buf, o, n * 4); o += n * 8;
  const area = new Uint32Array(buf, o, n); o += n * 4;
  const start = new Uint32Array(buf, o, n + 1); o += (n + 1) * 4;
  const runs = new Uint16Array(buf, o, nr * 3);
  return { w, h, x0, y1, cell, n, tag: `${n.toString(36)}${nr.toString(36)}.${sum.toString(36)}`, kind, box, area, start, runs, bw: Math.ceil(w / BUCKET) };
}

/** the patches, once loaded (null until then: the first call starts loading them) */
export function patchIndex(): PatchIndex | null {
  if (!index && !loading) {
    loading = fetch(`${host().dataRoot}/ground/grass_patches.bin`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
      .then(async (buf) => parse(await gunzip(buf), sumOf(buf)))
      .then((ix) => (index = ix))
      .catch((e: unknown) => { console.warn('grass patches', e); return null; });
  }
  return index;
}
export const patchesLoaded = (): Promise<PatchIndex | null> => { patchIndex(); return loading ?? Promise.resolve(index); };
/** the patches read again at the next ask (the file was written again: grass areas deleted and cleared from it) */
export function forgetPatches(): void { index = null; loading = null; }

/** the cells of the class grid whose middles are inside `ring` (local m), as runs (row, first, past the last) */
export function ringRuns(ring: readonly (readonly [number, number])[], w: number, h: number, x0: number, y1: number, cell: number): Uint16Array {
  const T = turfRs();
  return T ? T.ring_runs(flat(ring), w, h, x0, y1, cell) : new Uint16Array(0);
}
/** a patch's runs (row, first, past the last), in row order */
export function patchRuns(ix: PatchIndex, k: number): Uint16Array {
  return ix.runs.subarray(ix.start[k] * 3, ix.start[k + 1] * 3);
}

/** the patch over cell (i, j) of the class grid (-1: none) */
export function patchAt(ix: PatchIndex, i: number, j: number): number {
  const T = turfRs();
  if (!T) return -1;
  ix.rs ??= new T.Patches(ix.w, ix.h, ix.box, ix.start, ix.runs);
  return ix.rs.at(i, j);
}
/** the nearest point of each line to (cx, cy): for each its distance, its side (1: left of the line's way, -1: right)
 *  and the segment, three numbers a line. (TypeScript: in Rust it lost, 0.093 against 0.082 ms, the lines handed over
 *  again after each edit costing more than the loop, and a delete is an edit; 17 Dec, turfcheck) */
export function nearestOnLines(lines: readonly (readonly (readonly [number, number])[])[], cx: number, cy: number): Float64Array {
  const out = new Float64Array(lines.length * 3);
  lines.forEach((line, q) => {
    let best = Infinity, side = 1, seg = 0;
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, ay] = line[i], [bx, by] = line[i + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / L2)), d = Math.hypot(ax + t * dx - cx, ay + t * dy - cy);
      if (d < best) { best = d; seg = i; side = dx * (cy - ay) - dy * (cx - ax) >= 0 ? 1 : -1; }
    }
    out[q * 3] = best; out[q * 3 + 1] = side; out[q * 3 + 2] = seg;
  });
  return out;
}


/** A patch's outline from its cells: the edges between its cells and others traced into loops (rows north to south,
 *  the class grid's corners), the loop round its largest stretch kept (its holes and the scraps it took in are not
 *  outlined: inside the outline its ground decides where grass grows), simplified (Douglas-Peucker, by its size: a
 *  hectare to about 4 m, a forest to some tens of metres) to at most 300 nodes (wasm/accra-turf). Local m, east and north,
 *  anticlockwise. */
export function patchRing(runs: Uint16Array, x0: number, y1: number, cell: number, o: { minTol?: number; at?: [number, number] } = {}): [number, number][] {
  const T = turfRs();
  if (!T) return [];
  const f = T.patch_ring(runs, x0, y1, cell, o.minTol ?? NaN, o.at ? new Float64Array(o.at) : new Float64Array(0)), out: [number, number][] = [];
  for (let i = 0; i + 1 < f.length; i += 2) out.push([f[i], f[i + 1]]);
  return out;
}
/** The grass of the roads or a hand-built site under (x, y) (local m) as a patch's outline (Kobina, 9 Nov 2026: "for
 *  median grass the shape no longer shows"): the triangles marked as grass (a road's grass layer, 11: a median, an island,
 *  a verge; a site's made ground's grass finish, 13: a cutting's bank) in the road and site meshes round it, the one
 *  under the point and every one joined to it by a corner (across the meshes' seams), their outer edges traced into a
 *  loop and simplified (to 0.2 m, at most 300 nodes). Null: no such grass there. A click's work, never a frame's. */
export function turfRingAt(x: number, y: number): TurfPick | null {
  const T = turfRs();
  if (!T) return null;
  const wx = x, wz = -y, REACH = 1500, t = new T.Turf(), road: boolean[] = [];
  const sph = new THREE.Sphere();
  try {
    host().scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const isRoad = m.name.startsWith('roads_') || m.parent?.name === 'drawn_roads', site = m.name.startsWith('landmark_');
      if (!isRoad && !site) return;
      const g = m.geometry, mark = g.getAttribute(isRoad ? 'aLayer' : 'aCol') as THREE.BufferAttribute | undefined, pos = g.getAttribute('position');
      if (!mark || !pos || !mark.array.length) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      sph.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld);
      if (Math.hypot(sph.center.x - wx, sph.center.z - wz) > sph.radius + REACH) return;
      t.add(f32(pos.array), idx32(g.index?.array), u8(mark.array), isRoad ? 1 : 4, isRoad ? 0 : 3, isRoad ? 11 : 13, !isRoad,
        new Float64Array(m.matrixWorld.elements), road.length, wx, wz);
      road.push(isRoad);
    });
    const s = t.seed_src();
    if (s < 0) return null;
    const runs = t.runs(60000);
    if (!runs.length) return null;
    const [gx0, gz0, cell] = t.grid();
    const ring = patchRing(runs, gx0, -gz0, cell, { minTol: 0.3, at: [x, y] });
    if (ring.length < 3) return null;
    const surf = t.surface();
    const heightAt = (px: number, py: number) => { const h = surf.height_at(px, py); return Number.isNaN(h) ? null : h; };
    freeing?.register(heightAt, surf);
    return { ring, kind: road[s] ? 4 : 5, heightAt };
  } finally {
    t.free();
  }
}
type TurfPick = { ring: [number, number][]; kind: number; heightAt: (x: number, y: number) => number | null };
/** how full of grass the ground of a patch's cells is, as All grass grows it (0..1: the classes' "grows on" weights over
 *  its cells, a few thousand of them at most) */
export function patchFill(runs: Uint16Array, x0: number, y1: number, cell: number, weights: readonly number[]): number {
  const T = turfRs(), G = T ? host().groundClassGrid() : null;
  if (!T || !G) return patchFillTs(runs, x0, y1, cell, weights);
  // (the class grid's cells under the patch's box, a cell spare each side, copied a row at a time; a patch of fewer
  //  than 500 cells in TypeScript, which is faster there: 0.13 against 0.93 us at 10 cells, 3.7 against 3.0 at 1000)
  let ra = Infinity, rb = -Infinity, ca = Infinity, cb = -Infinity, cells = 0;
  for (let s = 0; s < runs.length; s += 3) { ra = Math.min(ra, runs[s]); rb = Math.max(rb, runs[s]); ca = Math.min(ca, runs[s + 1]); cb = Math.max(cb, runs[s + 2]); cells += runs[s + 2] - runs[s + 1]; }
  if (cells < 500) return patchFillTs(runs, x0, y1, cell, weights);
  const ja = Math.max(0, Math.floor((G.y1 - (y1 - (ra + 0.5) * cell)) / 10) - 1), jb = Math.min(G.h - 1, Math.floor((G.y1 - (y1 - (rb + 0.5) * cell)) / 10) + 1);
  const ia = Math.max(0, Math.floor((x0 + (ca + 0.5) * cell - G.x0) / 10) - 1), ib = Math.min(G.w - 1, Math.floor((x0 + (cb - 0.5) * cell - G.x0) / 10) + 1);
  const rw = Math.max(0, ib - ia + 1), rect = new Uint8Array(rw * Math.max(0, jb - ja + 1));
  if (rw) for (let j = ja; j <= jb; j++) rect.set(G.classes.subarray(j * G.w + ia, j * G.w + ib + 1), (j - ja) * rw);
  return T.patch_fill(runs, x0, y1, cell, new Float64Array(16).map((_v, i) => weights[i] ?? 0), rect, ia, ja, rw, G.w, G.h, G.x0, G.y1);
}
/** (the TypeScript: faster for a patch of fewer than 500 cells, and before the module is in) */
export function patchFillTs(runs: Uint16Array, x0: number, y1: number, cell: number, weights: readonly number[]): number {
  const n = runs.length / 3;
  let cells = 0;
  for (let s = 0; s < n; s++) cells += runs[s * 3 + 2] - runs[s * 3 + 1];
  const step = Math.max(1, Math.floor(cells / 3000));
  let sum = 0, k = 0, c = 0;
  for (let s = 0; s < n; s++) for (let i = runs[s * 3 + 1]; i < runs[s * 3 + 2]; i++, c++) {
    if (c % step) continue;
    const cls = host().groundClassAt(x0 + (i + 0.5) * cell, y1 - (runs[s * 3] + 0.5) * cell);
    sum += cls === null ? 0 : weights[cls & 15] ?? 0;
    k++;
  }
  return k ? +(sum / k).toFixed(3) : 0;
}

/** A hand-built site's grass under an area deleted in the editor (Kobina, 17 Dec 2026: bare earth, "apply on site
 *  rebuild"): a point on each stretch of it (the turf finish, 13, in the site's model; stretches joined by a corner)
 *  whose middle is inside `ring` (local m), by site, in the site's own coordinates as its Blender script has them (east
 *  and north of its anchor, up from its ground level), then where it is in the city (x, y): what blender/lib/accra.py
 *  bare_grass lays in bare earth of the ground beside it when the site is built again. A click's work, never a frame's. */
export function siteTurfSeeds(ring: readonly (readonly [number, number])[]): Map<string, number[][]> {
  const T = turfRs();
  if (!T) return new Map();
  const out = new Map<string, number[][]>();
  if (ring.length < 3) return out;
  const fr = flat(ring);
  host().scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.name.startsWith('landmark_') || m.name.endsWith('_inst') || (m as THREE.InstancedMesh).isInstancedMesh) return;
    const lid = m.name.slice('landmark_'.length), entry = LANDMARKS.find((l) => l.id === lid);
    const g = m.geometry, col = g.getAttribute('aCol') as THREE.BufferAttribute | undefined, pos = g.getAttribute('position');
    if (!entry || !col || !pos) return;
    const c = T.site_seeds(f32(pos.array), idx32(g.index?.array), u8(col.array), new Float64Array(m.matrixWorld.elements), fr);
    if (!c.length) return;
    const [ax, ay] = entry.anchor, g0 = host().terrain.heightAt(ax + (entry.ground?.[0] ?? 0), ay + (entry.ground?.[1] ?? 0));
    const pts = out.get(lid) ?? [];
    for (let k = 0; k < c.length; k += 3) {
      const gx = c[k], gy = c[k + 1], gz = c[k + 2];
      pts.push([+(gx - ax).toFixed(2), +(-gz - ay).toFixed(2), +(gy - g0).toFixed(2), +gx.toFixed(1), +(-gz).toFixed(1)]);
    }
    out.set(lid, pts);
  });
  return out;
}
