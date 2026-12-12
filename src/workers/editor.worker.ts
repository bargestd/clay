// The editor's worker: what a block holds, read out of the packs for the Layers tree and for picking, so the main
// thread never decodes a pack. A block's buildings: their names (the authored specs' ids: w123 / r123 / p123 for OSM,
// ob@x,y for Open Buildings, by the area centroid), outlines, heights, levels, roofs and colours. A few packs are kept
// (an LRU), as the generation workers keep theirs. And the Blocks panel's map of the city (src/gen/mapPainter.ts).
// (A block's plants: src/workers/editorPlants.worker.ts.)
import { cityWallMat } from '../gen/wallStyles';
import { fetchContainer } from '../data/container';
import { paintMap } from '../gen/mapPainter';
import type { Bounds } from '../geo/frame';
import { decodePack, decodeWalls, type DecodedPack, type WallData } from '../data/pack';
import { centroid, type V2 } from '../gen/hero/outline';
import { isMarkLine } from '../gen/markings';

export type EditorRequest =
  | { type: 'buildings'; id: number; dataRoot: string; file: string; ci: number; cj: number; centre: [number, number] }
  | { type: 'map'; id: number; dataRoot: string; ground: string; overview: string; width: number; detail: Bounds }
  | { type: 'walls'; id: number; dataRoot: string; file: string; ci: number; cj: number; centre: [number, number] }
  | { type: 'roadbits'; id: number; dataRoot: string; file: string; ci: number; cj: number; centre: [number, number] };

/** a block's compound walls (the pack's, in the block's order: their index is the editor's key), as columns */
export interface BlockWalls {
  n: number;
  /** the first wall's index in its pack (the walls job seeds a wall's look by it: src/gen/wallStyles.ts) */
  first: number;
  /** material (pipeline plots.py MAT), height (m), source (0 generated, 1 mapped in OSM) */
  mat: Uint8Array; h: Float32Array; src: Uint8Array;
  /** what colours it: its building's type, the pack's colour scheme byte (district | source) and palette index (a wall
   *  made of it in the editor keeps them: WallLine.look) */
  typ: Uint8Array; cs: Uint8Array; pal: Uint8Array;
  /** the line, local metres x, y pairs: wall k's from at[k] to at[k + 1] */
  pts: Float32Array; at: Uint32Array;
}

/** a block's kerbs, drains, street furniture, surfaces and road markings (the road pack's, in the block's order: their index
 *  is the editor's key) */
export interface BlockRoadBits {
  /** kerbs: the index among the block's road lines, painted (the pack's kerb_painted), the line (local metres x, y
   *  pairs, the carriageway on its left): kerb k's from at[k] to at[k + 1] */
  kn: number; kIdx: Uint32Array; kPaint: Uint8Array; kPts: Float32Array; kAt: Uint32Array;
  /** drains, as kerbs: the index among the block's road lines, what it is (0 open, 1 covered by slabs, 2 an earth
   *  ditch: worldEdits CITY_DRAIN_KINDS), its width inside (m), the line: drain k's from dAt[k] to dAt[k + 1] */
  dn: number; dIdx: Uint32Array; dKind: Uint8Array; dW: Float32Array; dPts: Float32Array; dAt: Uint32Array;
  /** furniture: type (roads.py F), local metres, heading (radians clockwise from north), variant byte; its index among
   *  the block's furniture is its place here */
  fn: number; fType: Uint8Array; fX: Float32Array; fY: Float32Array; fHead: Float32Array; fVar: Uint8Array;
  /** the cable spans between the utility poles (local metres x0, y0, x1, y1 each; their ends are the poles' places):
   *  a run of poles is picked as one power line along them (src/editor/modules/powerLines.tsx) */
  cn: number; cQ: Float32Array;
  /** surfaces (all of the block's: their index among them is their place here): kind (0 carriageway or paved area, 1
   *  raised sidewalk, 2 shoulder, 3 a ring's surface over a cutting, 4 median island), texture layer, bounding box
   *  (x0, y0, x1, y1), rings (surface k's from sRing[k] to sRing[k + 1], the outer first), each ring's points (local
   *  metres x, y pairs: ring r's from rAt[r] to rAt[r + 1]) */
  sn: number; sKind: Uint8Array; sMat: Uint8Array; sBox: Float32Array; sRing: Uint32Array; rAt: Uint32Array; sPts: Float32Array;
  /** road markings (the pack's centre dashes and solids, lane dashes, edge and stop lines, zebras and arrows: src/gen/markings.ts), as
   *  kerbs: the index among the block's road lines, the pack's line kind (MARK_LK), its width byte (an arrow's type times ten, the
   *  others' width in decimetres), the line: marking k's from mAt[k] to mAt[k + 1]; and the block's first line in its pack (the
   *  city's wear of a line is seeded by its index there: markings.ts cityFade) */
  mn: number; mIdx: Uint32Array; mKind: Uint8Array; mW: Uint8Array; mPts: Float32Array; mAt: Uint32Array; lineFirst: number;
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
  /** the courtyards of those that have any (by building index): each ring local metres x, y pairs */
  holes: Record<number, number[][]>;
}

export type EditorResponse =
  | { type: 'buildings'; id: number; data: BlockBuildings | null; ms: number }
  | { type: 'map'; id: number; image: ImageBitmap; ms: number; bytes: number }
  | { type: 'walls'; id: number; data: BlockWalls | null; ms: number }
  | { type: 'roadbits'; id: number; data: BlockRoadBits | null; ms: number }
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
    ring: new Float32Array(0), ringAt: new Uint32Array(n + 1), holes: {},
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
    if (p.rings[b] > 1) {
      const hs: number[][] = [];
      for (let r = r0 + 1; r < r0 + p.rings[b]; r++) {
        const h: number[] = [];
        for (let k = 0; k < p.ringLen[r]; k++) h.push(ox + p.verts[(p.ringVert[r] + k) * 2] * q, oy + p.verts[(p.ringVert[r] + k) * 2 + 1] * q);
        hs.push(h);
      }
      out.holes[i] = hs;
    }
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
  const out: BlockWalls = { n, first: ch.wl.first, mat: new Uint8Array(n), h: new Float32Array(n), src: new Uint8Array(n), typ: new Uint8Array(n), cs: new Uint8Array(n), pal: new Uint8Array(n),
    pts: new Float32Array(0), at: new Uint32Array(n + 1) };
  for (let i = 0; i < n; i++) {
    const k = ch.wl.first + i, v0 = w.vert[k];
    // (as the walls job draws it: some of the city's become the staggered or old walls, src/gen/wallStyles.ts)
    out.mat[i] = cityWallMat(w.mat[k], w.typ[k], w.cs[k], k, m.ci, m.cj); out.h[i] = w.h[k] / 10; out.src[i] = w.cs[k] >> 4;
    out.typ[i] = w.typ[k]; out.cs[i] = w.cs[k]; out.pal[i] = w.pal[k];
    out.at[i] = pts.length;
    for (let s = 0; s < w.len[k]; s++) pts.push(ox + w.verts[(v0 + s) * 2] * q, oy + w.verts[(v0 + s) * 2 + 1] * q);
  }
  out.at[n] = pts.length;
  out.pts = new Float32Array(pts);
  return out;
}

/** pack.py LINE_KIND kerb, kerb_painted, and the drains: open, slab, ditch (src/gen/roads.ts LK) */
const KERB = 0, KERB_PAINTED = 1, DRAIN_OPEN = 10, DRAIN_SLAB = 11, DITCH = 12;

async function roadBits(m: Extract<EditorRequest, { type: 'roadbits' }>): Promise<BlockRoadBits | null> {
  const p = await lru(packs, m.file, () => fetchContainer(m.dataRoot + m.file).then(({ container, bytes }) => decodePack(container, bytes)));
  const s = p.chunks.find((c) => c.ci === m.ci && c.cj === m.cj), rd = p.roads;
  if (!s || !rd) return null;
  const q = p.quant, [ox, oy] = m.centre;
  const kIdx: number[] = [], kPaint: number[] = [], kAt: number[] = [], pts: number[] = [];
  const dIdx: number[] = [], dKind: number[] = [], dW: number[] = [], dAt: number[] = [], dp: number[] = [];
  const mIdx: number[] = [], mKind: number[] = [], mW: number[] = [], mAt: number[] = [], mp: number[] = [];
  for (let j = 0; j < s.line.count; j++) {
    const k = s.line.first + j, kind = rd.lnKind[k], v0 = rd.lnVert[k];
    if (kind === KERB || kind === KERB_PAINTED) {
      kIdx.push(j); kPaint.push(kind === KERB_PAINTED ? 1 : 0); kAt.push(pts.length);
      for (let i = 0; i < rd.lnLen[k]; i++) pts.push(ox + rd.lnVerts[(v0 + i) * 2] * q, oy + rd.lnVerts[(v0 + i) * 2 + 1] * q);
    } else if (kind === DRAIN_OPEN || kind === DRAIN_SLAB || kind === DITCH) {
      // (its width as roads.ts builds it: at least 0.4 m)
      dIdx.push(j); dKind.push(kind - DRAIN_OPEN); dW.push(Math.max(0.4, rd.lnW[k] / 10)); dAt.push(dp.length);
      for (let i = 0; i < rd.lnLen[k]; i++) dp.push(ox + rd.lnVerts[(v0 + i) * 2] * q, oy + rd.lnVerts[(v0 + i) * 2 + 1] * q);
    } else if (isMarkLine(kind)) {
      mIdx.push(j); mKind.push(kind); mW.push(rd.lnW[k]); mAt.push(mp.length);
      for (let i = 0; i < rd.lnLen[k]; i++) mp.push(ox + rd.lnVerts[(v0 + i) * 2] * q, oy + rd.lnVerts[(v0 + i) * 2 + 1] * q);
    }
  }
  kAt.push(pts.length);
  dAt.push(dp.length);
  mAt.push(mp.length);
  const fn = s.furn.count;
  const out: BlockRoadBits = {
    kn: kIdx.length, kIdx: new Uint32Array(kIdx), kPaint: new Uint8Array(kPaint), kPts: new Float32Array(pts), kAt: new Uint32Array(kAt),
    dn: dIdx.length, dIdx: new Uint32Array(dIdx), dKind: new Uint8Array(dKind), dW: new Float32Array(dW), dPts: new Float32Array(dp), dAt: new Uint32Array(dAt),
    fn, fType: new Uint8Array(fn), fX: new Float32Array(fn), fY: new Float32Array(fn), fHead: new Float32Array(fn), fVar: new Uint8Array(fn),
    cn: s.cable.count, cQ: new Float32Array(s.cable.count * 4),
    sn: 0, sKind: new Uint8Array(0), sMat: new Uint8Array(0), sBox: new Float32Array(0), sRing: new Uint32Array(1), rAt: new Uint32Array(1), sPts: new Float32Array(0),
    mn: mIdx.length, mIdx: new Uint32Array(mIdx), mKind: new Uint8Array(mKind), mW: new Uint8Array(mW), mPts: new Float32Array(mp), mAt: new Uint32Array(mAt), lineFirst: s.line.first,
  };
  for (let j = 0; j < fn; j++) {
    const k = s.furn.first + j;
    out.fType[j] = rd.fxType[k]; out.fX[j] = ox + rd.fxQ[2 * k] * q; out.fY[j] = oy + rd.fxQ[2 * k + 1] * q;
    out.fHead[j] = (rd.fxHead[k] / 256) * Math.PI * 2; out.fVar[j] = rd.fxVar[k];
  }
  for (let j = 0; j < s.cable.count; j++) {
    const k = s.cable.first + j;
    out.cQ.set([ox + rd.cbQ[4 * k] * q, oy + rd.cbQ[4 * k + 1] * q, ox + rd.cbQ[4 * k + 2] * q, oy + rd.cbQ[4 * k + 3] * q], j * 4);
  }
  const sn = s.surf.count, sp: number[] = [], rAt: number[] = [];
  out.sn = sn; out.sKind = new Uint8Array(sn); out.sMat = new Uint8Array(sn); out.sBox = new Float32Array(sn * 4); out.sRing = new Uint32Array(sn + 1);
  for (let j = 0; j < sn; j++) {
    const k = s.surf.first + j;
    out.sKind[j] = rd.rsKind[k]; out.sMat[j] = rd.rsMat[k]; out.sRing[j] = rAt.length;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let r = 0; r < rd.rsRings[k]; r++) {
      const ri = rd.rsRingFirst[k] + r, v0 = rd.rsRingVert[ri];
      rAt.push(sp.length);
      for (let i = 0; i < rd.rsRingLen[ri]; i++) {
        const x = ox + rd.rsVerts[(v0 + i) * 2] * q, y = oy + rd.rsVerts[(v0 + i) * 2 + 1] * q;
        sp.push(x, y);
        if (r === 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      }
    }
    out.sBox.set([x0, y0, x1, y1], j * 4);
  }
  out.sRing[sn] = rAt.length;
  rAt.push(sp.length);
  out.rAt = new Uint32Array(rAt); out.sPts = new Float32Array(sp);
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
  } else if (m.type === 'roadbits') {
    roadBits(m).then((data) => post({ type: 'roadbits', id: m.id, data, ms: performance.now() - t0 },
      data ? [data.kIdx.buffer, data.kPaint.buffer, data.kPts.buffer, data.kAt.buffer, data.dIdx.buffer, data.dKind.buffer, data.dW.buffer, data.dPts.buffer, data.dAt.buffer, data.fType.buffer, data.fX.buffer, data.fY.buffer, data.fHead.buffer, data.fVar.buffer,
        data.cQ.buffer, data.sKind.buffer, data.sMat.buffer, data.sBox.buffer, data.sRing.buffer, data.rAt.buffer, data.sPts.buffer,
        data.mIdx.buffer, data.mKind.buffer, data.mW.buffer, data.mPts.buffer, data.mAt.buffer] : []))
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
