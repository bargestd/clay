// The editor's worker: what a block holds, read out of the packs for the Layers tree and for picking, so the main
// thread never decodes a pack. A block's buildings: their names (the authored specs' ids: w123 / r123 / p123 for OSM,
// ob@x,y for Open Buildings, by the area centroid), outlines, heights, levels, roofs and colours. A few packs are kept
// (an LRU), as the generation workers keep theirs. And the Blocks panel's map of the city (src/gen/mapPainter.ts).
// (A block's plants: src/workers/editorPlants.worker.ts.)
import { fetchContainer } from '../data/container';
import { paintMap } from '../gen/mapPainter';
import type { Bounds } from '../geo/frame';
import { decodePack, decodeWalls, type DecodedPack, type WallData } from '../data/pack';
import { centroid, type V2 } from '../gen/hero/outline';

export type EditorRequest =
  | { type: 'buildings'; id: number; dataRoot: string; file: string; ci: number; cj: number; centre: [number, number] }
  | { type: 'map'; id: number; dataRoot: string; ground: string; overview: string; width: number; detail: Bounds }
  | { type: 'walls'; id: number; dataRoot: string; file: string; ci: number; cj: number; centre: [number, number] };

/** a block's compound walls (the pack's, in the block's order: their index is the editor's key), as columns */
export interface BlockWalls {
  n: number;
  /** material (pipeline plots.py MAT), height (m), source (0 generated, 1 mapped in OSM) */
  mat: Uint8Array; h: Float32Array; src: Uint8Array;
  /** the line, local metres x, y pairs: wall k's from at[k] to at[k + 1] */
  pts: Float32Array; at: Uint32Array;
}

/** a block's buildings, as columns (one entry per building; outlines flattened, `ringAt` indexes them) */
export interface BlockBuildings {
  n: number;
  ids: string[];
  /** pack index of each (the generation workers' key while the pack is the same) */
  idx: Uint32Array;
  /** area centroid (local metres) */
  cx: Float32Array; cy: Float32Array;
  /** height and base above the ground (m), levels (0 unknown), OSM type, M5 typology (255 unknown) */
  h: Float32Array; minh: Float32Array; levels: Uint8Array; type: Uint8Array; typ: Uint8Array;
  /** roof shape tag (low nibble of the pack's roof byte) and material (high nibble) */
  roof: Uint8Array;
  /** colours from the data ('' when the data has none), as #rrggbb */
  roofColour: string[]; wallColour: string[];
  /** the outer ring, local metres x, y pairs: building k's from ringAt[k] to ringAt[k + 1] */
  ring: Float32Array; ringAt: Uint32Array;
}

export type EditorResponse =
  | { type: 'buildings'; id: number; data: BlockBuildings | null; ms: number }
  | { type: 'map'; id: number; image: ImageBitmap; ms: number; bytes: number }
  | { type: 'walls'; id: number; data: BlockWalls | null; ms: number }
  | { type: 'error'; id: number; message: string };

const PREFIX = ['w', 'r', 'ob', 'p'];
const MAX = 6;
const packs = new Map<string, Promise<DecodedPack>>();

function lru<T>(m: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> {
  const hit = m.get(key);
  if (hit) { m.delete(key); m.set(key, hit); return hit; }
  const p = make();
  p.catch(() => m.delete(key));
  m.set(key, p);
  while (m.size > MAX) m.delete(m.keys().next().value as string);
  return p;
}

const hex565 = (v: number): string => {
  const r = ((v >> 11) & 31) * 255 / 31, g = ((v >> 5) & 63) * 255 / 63, b = (v & 31) * 255 / 31;
  return '#' + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
};

async function buildings(m: Extract<EditorRequest, { type: 'buildings' }>): Promise<BlockBuildings | null> {
  const p = await lru(packs, m.file, () => fetchContainer(m.dataRoot + m.file).then(({ container, bytes }) => decodePack(container, bytes)));
  const s = p.chunks.find((c) => c.ci === m.ci && c.cj === m.cj);
  if (!s || !s.count) return null;
  const n = s.count, q = p.quant, [ox, oy] = m.centre;
  const out: BlockBuildings = {
    n, ids: [], idx: new Uint32Array(n), cx: new Float32Array(n), cy: new Float32Array(n), h: new Float32Array(n), minh: new Float32Array(n),
    levels: new Uint8Array(n), type: new Uint8Array(n), typ: new Uint8Array(n).fill(255), roof: new Uint8Array(n), roofColour: [], wallColour: [],
    ring: new Float32Array(0), ringAt: new Uint32Array(n + 1),
  };
  const rings: number[] = [];
  for (let i = 0; i < n; i++) {
    const b = s.first + i;
    const r0 = p.ringFirst[b], v0 = p.ringVert[r0], nv = p.ringLen[r0];
    const ring: V2[] = [];
    out.ringAt[i] = rings.length;
    for (let k = 0; k < nv; k++) {
      const x = ox + p.verts[(v0 + k) * 2] * q, y = oy + p.verts[(v0 + k) * 2 + 1] * q;
      ring.push([x, y]);
      rings.push(x, y);
    }
    const [cx, cy] = centroid(ring);
    const src = p.flags[b] & 3;
    // as src/gen/hero/chunk.ts matches them (and tools/hero/inventory.py prints them)
    out.ids.push(src === 2 ? `ob@${cx.toFixed(1)},${cy.toFixed(1)}` : PREFIX[src] + p.key[b]);
    out.idx[i] = b;
    out.cx[i] = cx; out.cy[i] = cy;
    out.h[i] = p.h[b] / 10; out.minh[i] = p.minh[b] / 10; out.levels[i] = p.levels[b]; out.type[i] = p.type[b];
    if (p.typ) out.typ[i] = p.typ[b];
    out.roof[i] = p.roof[b];
    out.roofColour.push((p.flags[b] >> 5) & 1 ? hex565(p.rcol[b]) : '');
    out.wallColour.push((p.flags[b] >> 6) & 1 ? hex565(p.col[b]) : '');
  }
  out.ringAt[n] = rings.length;
  out.ring = new Float32Array(rings);
  return out;
}

const wallPacks = new Map<string, Promise<WallData>>();

async function walls(m: Extract<EditorRequest, { type: 'walls' }>): Promise<BlockWalls | null> {
  const w = await lru(wallPacks, m.file, () => fetchContainer(m.dataRoot + m.file).then(({ container, bytes }) => decodeWalls(container, bytes)));
  const ch = w.chunks.find((c) => c.ci === m.ci && c.cj === m.cj);
  if (!ch || !ch.wl.count) return null;
  const n = ch.wl.count, q = w.quant, [ox, oy] = m.centre, pts: number[] = [];
  const out: BlockWalls = { n, mat: new Uint8Array(n), h: new Float32Array(n), src: new Uint8Array(n), pts: new Float32Array(0), at: new Uint32Array(n + 1) };
  for (let i = 0; i < n; i++) {
    const k = ch.wl.first + i, v0 = w.vert[k];
    out.mat[i] = w.mat[k]; out.h[i] = w.h[k] / 10; out.src[i] = w.cs[k] >> 4;
    out.at[i] = pts.length;
    for (let s = 0; s < w.len[k]; s++) pts.push(ox + w.verts[(v0 + s) * 2] * q, oy + w.verts[(v0 + s) * 2 + 1] * q);
  }
  out.at[n] = pts.length;
  out.pts = new Float32Array(pts);
  return out;
}

const post = (r: EditorResponse, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);

self.onmessage = (e: MessageEvent<EditorRequest>) => {
  const m = e.data, t0 = performance.now();
  if (m.type === 'buildings') {
    buildings(m).then((data) => post({ type: 'buildings', id: m.id, data, ms: performance.now() - t0 },
      data ? [data.idx.buffer, data.cx.buffer, data.cy.buffer, data.h.buffer, data.minh.buffer, data.levels.buffer, data.type.buffer, data.typ.buffer, data.roof.buffer, data.ring.buffer, data.ringAt.buffer] : []))
      .catch((err: unknown) => post({ type: 'error', id: m.id, message: String(err) }));
  } else if (m.type === 'walls') {
    walls(m).then((data) => post({ type: 'walls', id: m.id, data, ms: performance.now() - t0 },
      data ? [data.mat.buffer, data.h.buffer, data.src.buffer, data.pts.buffer, data.at.buffer] : []))
      .catch((err: unknown) => post({ type: 'error', id: m.id, message: String(err) }));
  } else if (m.type === 'map') {
    // (both files are in the browser's cache by now: the game read them after it became flyable)
    Promise.all([fetchContainer(m.dataRoot + m.ground), fetchContainer(m.dataRoot + m.overview)])
      .then(([g, ov]) => {
        const image = paintMap(g.container, ov.container, m.width, m.detail);
        post({ type: 'map', id: m.id, image, ms: performance.now() - t0, bytes: g.bytes + ov.bytes }, [image]);
      })
      .catch((err: unknown) => post({ type: 'error', id: m.id, message: String(err) }));
  }
};
