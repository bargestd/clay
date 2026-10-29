// The editor's block edits on the worker side (runs in the generation workers): which of a chunk's buildings are
// hidden, which are built with changed settings (the authored-building override the M5 shells already take,
// src/gen/buildingsM5.ts applyOverride), which are moved or turned. (Which of its plants are taken out and which
// added: src/gen/worldEditsPlants.ts, beside the vegetation.) The page sends the edits whenever they change (protocol GenEdits), then has the chunks generated again.
// Buildings are named as the authored specs name them: w123 / r123 / p123, or ob@x,y by the area centroid.
import type { ChunkSlice, DecodedPack } from '../data/pack';
import type { BlockEdits, BuildingEdit } from '../data/worldEdits';
import type { HeroSpec, ProceduralOverride } from '../hero/types';
import { centroid, type V2 } from './hero/outline';

const PREFIX = ['w', 'r', 'ob', 'p'];
/** metres between an ob@ id and a footprint's centroid */
const OB_MATCH = 0.75;

let blocks: Record<string, BlockEdits> = {};

export function setWorldEdits(b: Record<string, BlockEdits>): void { blocks = b; }

/** the edits of one block ("ci,cj") as the page last sent them */
export const blockEditsOf = (ci: number, cj: number): BlockEdits | undefined => blocks[`${ci},${cj}`];
/** the edits of a block and the eight about it (what reaches over a block's edge: drawn surfaces, dropped kerbs) */
export const blocksAround = (ci: number, cj: number): (BlockEdits | undefined)[] =>
  [-1, 0, 1].flatMap((di) => [-1, 0, 1].map((dj) => blocks[`${ci + di},${cj + dj}`]));
/** every block's edits as the page last sent them */
export const allBlockEdits = (): Readonly<Record<string, BlockEdits>> => blocks;

/** a moved building: its translation (m), turn (rad, counter-clockwise) and stretch along its own axes (sx east-west
 *  and sz north-south as it stood) about its centroid */
export interface Moved { dx: number; dy: number; turn: number; cx: number; cy: number; sx: number; sz: number }

export interface ChunkBuildingEdits {
  /** hidden */
  skip: Set<number>;
  /** built with changed settings (pack index -> the override, as an authored spec) */
  overrides: Map<number, HeroSpec>;
  moved: Map<number, Moved>;
  /** every edited building (the building detail leaves them bare: its parts would sit on the old shell) */
  edited: Set<number>;
  /** the edits themselves, by pack index (the plain shells and the authored buildings read them: editedPack, hero/chunk.ts) */
  raw: Map<number, BuildingEdit>;
}

/** the chunk's building edits, by pack index, or null when it has none */
export function buildingEditsFor(p: DecodedPack, s: ChunkSlice, centre: [number, number]): ChunkBuildingEdits | null {
  const be = blocks[`${s.ci},${s.cj}`]?.buildings;
  if (!be) return null;
  const ids = Object.keys(be);
  if (!ids.length) return null;
  const ob: { x: number; y: number; e: BuildingEdit }[] = [];
  for (const id of ids) if (id.startsWith('ob@')) { const [x, y] = id.slice(3).split(',').map(Number); ob.push({ x, y, e: be[id] }); }
  const out: ChunkBuildingEdits = { skip: new Set(), overrides: new Map(), moved: new Map(), edited: new Set(), raw: new Map() };
  const q = p.quant, [ox, oy] = centre;
  for (let b = s.first; b < s.first + s.count; b++) {
    const src = p.flags[b] & 3;
    let e: BuildingEdit | undefined;
    let cx = NaN, cy = NaN;
    const ring = (): V2[] => {
      const r0 = p.ringFirst[b], v0 = p.ringVert[r0], nv = p.ringLen[r0], r: V2[] = [];
      for (let k = 0; k < nv; k++) r.push([ox + p.verts[(v0 + k) * 2] * q, oy + p.verts[(v0 + k) * 2 + 1] * q]);
      return r;
    };
    if (src === 2) {
      if (!ob.length) continue;
      [cx, cy] = centroid(ring());
      for (const o of ob) if (Math.abs(o.x - cx) < OB_MATCH && Math.abs(o.y - cy) < OB_MATCH) { e = o.e; break; }
    } else e = be[PREFIX[src] + p.key[b]];
    if (!e) continue;
    out.edited.add(b);
    out.raw.set(b, e);
    if (e.hidden) { out.skip.add(b); continue; }
    if (e.dx || e.dy || e.turn || (e.sx && e.sx !== 1) || (e.sz && e.sz !== 1)) {
      if (Number.isNaN(cx)) [cx, cy] = centroid(ring());
      out.moved.set(b, { dx: e.dx ?? 0, dy: e.dy ?? 0, turn: e.turn ?? 0, cx, cy, sx: e.sx ?? 1, sz: e.sz ?? 1 });
    }
    const pr: ProceduralOverride = {};
    if (e.roof) pr.roof = e.roof as ProceduralOverride['roof'];
    if (e.roofMat) pr.roofMat = e.roofMat as ProceduralOverride['roofMat'];
    if (e.roofColour) pr.roofColour = e.roofColour as ProceduralOverride['roofColour'];
    if (e.wallColour) pr.wall = e.wallColour as ProceduralOverride['wall'];
    if (e.wallMat) pr.wallMat = e.wallMat as ProceduralOverride['wallMat'];
    if (Object.keys(pr).length || e.floors) {
      // floors 0: the kernel keeps the data's height (src/gen/buildingsM5.ts applyOverride)
      out.overrides.set(b, { id: '', floors: e.floors ?? 0, floorH: e.floorH, groundH: e.floors ? 3.2 : undefined, procedural: pr, skin: [] });
    }
  }
  return out.edited.size ? out : null;
}

/** the chunk's footprint vertices with the moved buildings moved (quantised, about the chunk centre, as the pack's) */
export function movedVerts(p: DecodedPack, s: ChunkSlice, centre: [number, number], moved: Map<number, Moved>): Int32Array {
  const r0 = p.ringFirst[s.first];
  const last = s.first + s.count;
  const r1 = last < p.rings.length ? p.ringFirst[last] : p.ringLen.length;
  const v0 = p.ringVert[r0];
  const v1 = r1 < p.ringLen.length ? p.ringVert[r1] : p.verts.length / 2;
  const out = p.verts.slice(v0 * 2, v1 * 2);
  const q = p.quant, [ox, oy] = centre;
  for (const [b, m] of moved) {
    const c = Math.cos(m.turn), sn = Math.sin(m.turn);
    const rf = p.ringFirst[b];
    for (let r = rf; r < rf + p.rings[b]; r++) {
      for (let k = 0; k < p.ringLen[r]; k++) {
        const o = (p.ringVert[r] + k) * 2 - v0 * 2;
        const x = (ox + out[o] * q - m.cx) * m.sx, y = (oy + out[o + 1] * q - m.cy) * m.sz;
        out[o] = Math.round((m.cx + m.dx + x * c - y * sn - ox) / q);
        out[o + 1] = Math.round((m.cy + m.dy + x * sn + y * c - oy) / q);
      }
    }
  }
  return out;
}

// roof:shape and roof:material codes of the pack (pipeline common.py ROOF_SHAPE, ROOF_MATERIAL)
const ROOF_SHAPE: Record<string, number> = { flat: 1, gable: 2, hip: 3, skillion: 1 };
const ROOF_MAT: Record<string, number> = { sheet: 1, concrete: 2, tile: 3 };

/** '#rrggbb' as RGB565 */
function hex565(hex: string): number {
  const v = parseInt(hex.slice(1), 16);
  return (((v >> 19) & 31) << 11) | (((v >> 10) & 63) << 5) | ((v >> 3) & 31);
}

/**
 * The pack as the edits change it, for the generators that read a building's numbers straight from the pack (the plain
 * shells on Low and Medium; the M5 shells for the height): copies of the arrays an edit touches (height, roof shape and
 * material, colours and their flags, the moved outlines), the rest shared. Hidden buildings are the caller's `skip`.
 */
export function editedPack(p: DecodedPack, s: ChunkSlice, centre: [number, number], ed: ChunkBuildingEdits, moveVerts = true): DecodedPack {
  const out: DecodedPack = { ...p };
  let h: Uint16Array | null = null, roof: Uint8Array | null = null, col: Uint16Array | null = null, rcol: Uint16Array | null = null, flags: Uint8Array | null = null;
  for (const [b, e] of ed.raw) {
    if (e.hidden) continue;
    if (e.floors) { h ??= p.h.slice(); h[b] = Math.round((3.2 + (e.floors - 1) * (e.floorH ?? 3.1) + 0.25) * 10); }
    if (e.sh && e.sh !== 1) { h ??= p.h.slice(); h[b] = Math.min(65535, Math.round(h[b] * e.sh)); }
    if (e.roof || e.roofMat) {
      roof ??= p.roof.slice();
      const shape = e.roof ? ROOF_SHAPE[e.roof] ?? (roof[b] & 15) : roof[b] & 15, mat = e.roofMat ? ROOF_MAT[e.roofMat] ?? (roof[b] >> 4) : roof[b] >> 4;
      roof[b] = (mat << 4) | shape;
    }
    if (e.wallColour) { col ??= p.col.slice(); flags ??= p.flags.slice(); col[b] = hex565(e.wallColour); flags[b] |= 1 << 6; }
    if (e.roofColour) { rcol ??= p.rcol.slice(); flags ??= p.flags.slice(); rcol[b] = hex565(e.roofColour); flags[b] |= 1 << 5; }
  }
  if (h) out.h = h;
  if (roof) out.roof = roof;
  if (col) out.col = col;
  if (rcol) out.rcol = rcol;
  if (flags) out.flags = flags;
  // (the M5 shells move the outlines themselves, keeping the seed: `moveVerts` false)
  if (moveVerts && ed.moved.size) {
    const r0 = p.ringFirst[s.first];
    const verts = p.verts.slice();
    verts.set(movedVerts(p, s, centre, ed.moved), p.ringVert[r0] * 2);
    out.verts = verts;
  }
  return out;
}
