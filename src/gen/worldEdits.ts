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

/** a moved building: its translation (m) and turn (rad, counter-clockwise) about its centroid */
export interface Moved { dx: number; dy: number; turn: number; cx: number; cy: number }

export interface ChunkBuildingEdits {
  /** hidden */
  skip: Set<number>;
  /** built with changed settings (pack index -> the override, as an authored spec) */
  overrides: Map<number, HeroSpec>;
  moved: Map<number, Moved>;
  /** every edited building (the building detail leaves them bare: its parts would sit on the old shell) */
  edited: Set<number>;
}

/** the chunk's building edits, by pack index, or null when it has none */
export function buildingEditsFor(p: DecodedPack, s: ChunkSlice, centre: [number, number]): ChunkBuildingEdits | null {
  const be = blocks[`${s.ci},${s.cj}`]?.buildings;
  if (!be) return null;
  const ids = Object.keys(be);
  if (!ids.length) return null;
  const ob: { x: number; y: number; e: BuildingEdit }[] = [];
  for (const id of ids) if (id.startsWith('ob@')) { const [x, y] = id.slice(3).split(',').map(Number); ob.push({ x, y, e: be[id] }); }
  const out: ChunkBuildingEdits = { skip: new Set(), overrides: new Map(), moved: new Map(), edited: new Set() };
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
    if (e.hidden) { out.skip.add(b); continue; }
    if (e.dx || e.dy || e.turn) {
      if (Number.isNaN(cx)) [cx, cy] = centroid(ring());
      out.moved.set(b, { dx: e.dx ?? 0, dy: e.dy ?? 0, turn: e.turn ?? 0, cx, cy });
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
        const x = ox + out[o] * q - m.cx, y = oy + out[o + 1] * q - m.cy;
        out[o] = Math.round((m.cx + m.dx + x * c - y * sn - ox) / q);
        out[o + 1] = Math.round((m.cy + m.dy + x * sn + y * c - oy) / q);
      }
    }
  }
  return out;
}
