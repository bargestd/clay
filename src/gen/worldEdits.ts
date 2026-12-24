// The editor's block edits on the worker side (runs in the generation workers): which of a chunk's buildings are
// hidden, which are built with changed settings (the authored-building override the M5 shells already take,
// src/gen/buildingsM5.ts applyOverride), which are moved or turned. (Which of its plants are taken out and which
// added: src/gen/worldEditsPlants.ts, beside the vegetation.) The page sends the edits whenever they change (protocol GenEdits), then has the chunks generated again.
// Buildings are named as the authored specs name them: w123 / r123 / p123, or ob@x,y by the area centroid.
import type { ChunkSlice, DecodedPack } from '../data/pack';
import type { BlockEdits, BuildingEdit, CityDrainLine, KerbLine, MarkingLine, SurfArea, WallLine } from '../data/worldEdits';
import { boxMeets, type Rect } from './clip';
import type { HeroSpec, ProceduralOverride } from '../hero/types';
import { centroid, type V2 } from './hero/outline';
import { clearShapesIn } from './footbridgeClear';
import { concreteFar } from './buildingConcrete';

const PREFIX = ['w', 'r', 'ob', 'p'];
/** metres between an ob@ id and a footprint's centroid */
const OB_MATCH = 0.75;
const NO_EDITS: Record<string, BuildingEdit> = {};
/** half a chunk, and a building's reach past it (m) */
const CLEAR_HALF = 300;

let blocks: Record<string, BlockEdits> = {};

export function setWorldEdits(b: Record<string, BlockEdits>): void { blocks = b; crossing = null; views.clear(); }

/** the blocks' frame: the south-west corner of block 0,0 and a block's size (m), for what crosses into which block */
let frame: { x0: number; y0: number; size: number } | null = null;
export function setEditsFrame(x0: number, y0: number, size: number): void { frame = { x0, y0, size }; crossing = null; views.clear(); }

/** the kerbs, walls, surfaces, road drains and road markings drawn or made in the editor, by the blocks they reach into
 *  (a record is kept in one block, and built by each block it crosses, its own part: src/gen/clip.ts) */
interface Drawn { kerbs: KerbLine[]; walls: WallLine[]; surfaces: SurfArea[]; drains: CityDrainLine[]; markings: MarkingLine[] }
let crossing: Map<string, Drawn> | null = null;
const views = new Map<string, BlockEdits | undefined>();

function crossingIndex(): Map<string, Drawn> {
  if (crossing) return crossing;
  const out = new Map<string, Drawn>(), f = frame;
  const put = (pts: readonly (readonly [number, number])[], add: (d: Drawn) => void, home: string): void => {
    if (!f || !pts.length) { const d = out.get(home) ?? { kerbs: [], walls: [], surfaces: [], drains: [], markings: [] }; out.set(home, d); add(d); return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const i0 = Math.floor((x0 - f.x0) / f.size), i1 = Math.floor((x1 - f.x0) / f.size), j0 = Math.floor((y0 - f.y0) / f.size), j1 = Math.floor((y1 - f.y0) / f.size);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const r: Rect = [f.x0 + i * f.size, f.y0 + j * f.size, f.x0 + (i + 1) * f.size, f.y0 + (j + 1) * f.size];
      // (a long line's box reaches blocks it never enters: those are left out)
      if ((i !== i0 || j !== j0 || i0 !== i1 || j0 !== j1) && !crossesRect(pts, r)) continue;
      const k = `${i},${j}`, d = out.get(k) ?? { kerbs: [], walls: [], surfaces: [], drains: [], markings: [] };
      out.set(k, d);
      add(d);
    }
  };
  for (const [home, b] of Object.entries(blocks)) {
    for (const a of b.kerbs?.added ?? []) put(a.pts, (d) => d.kerbs.push(a), home);
    for (const a of b.walls?.added ?? []) put(a.pts, (d) => d.walls.push(a), home);
    for (const a of b.surfaces?.added ?? []) put(a.rings[0] ?? [], (d) => d.surfaces.push(a), home);
    for (const a of b.drains?.added ?? []) put(a.pts, (d) => d.drains.push(a), home);
    // (a hatched area's outline closes: its box is its points' all the same)
    for (const a of b.markings?.added ?? []) put(a.pts, (d) => d.markings.push(a), home);
  }
  crossing = out;
  return out;
}

/** whether a line or ring through `pts` passes into the rect (a point in it, or a segment through it) */
function crossesRect(pts: readonly (readonly [number, number])[], r: Rect): boolean {
  if (!boxMeets(pts, r)) return false;
  for (const [x, y] of pts) if (x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]) return true;
  for (let s = 0; s < pts.length; s++) {
    const [ax, ay] = pts[s], [bx, by] = pts[(s + 1) % pts.length];
    let t0 = 0, t1 = 1;
    const dx = bx - ax, dy = by - ay;
    const ok = [[-dx, ax - r[0]], [dx, r[2] - ax], [-dy, ay - r[1]], [dy, r[3] - ay]].every(([p, q]) => {
      if (Math.abs(p) < 1e-12) return q >= 0;
      const t = q / p;
      if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
      return true;
    });
    if (ok && t1 >= t0) return true;
  }
  return false;
}

/** the edits of one block ("ci,cj") as the page last sent them, with the kerbs, walls, surfaces, road drains and road
 *  markings drawn in the editor that cross it, from whichever block keeps them (each builder builds its part of them) */
export function blockEditsOf(ci: number, cj: number): BlockEdits | undefined {
  const key = `${ci},${cj}`;
  if (views.has(key)) return views.get(key);
  const own = blocks[key], d = crossingIndex().get(key);
  const same = (a: readonly unknown[] | undefined, b: readonly unknown[]) => (a?.length ?? 0) === b.length && (!a || a.every((x, i) => x === b[i]));
  let v: BlockEdits | undefined = own;
  if (d && !(same(own?.kerbs?.added, d.kerbs) && same(own?.walls?.added, d.walls) && same(own?.surfaces?.added, d.surfaces) && same(own?.drains?.added, d.drains)
    && same(own?.markings?.added, d.markings))) {
    v = { ...own };
    if (d.kerbs.length || own?.kerbs) v.kerbs = { ...own?.kerbs, added: d.kerbs };
    if (d.walls.length || own?.walls) v.walls = { ...own?.walls, added: d.walls };
    if (d.surfaces.length || own?.surfaces) v.surfaces = { ...own?.surfaces, added: d.surfaces };
    if (d.drains.length || own?.drains) v.drains = { ...own?.drains, added: d.drains };
    if (d.markings.length || own?.markings) v.markings = { ...own?.markings, added: d.markings };
  } else if (!d && own && (own.kerbs?.added?.length || own.walls?.added?.length || own.surfaces?.added?.length || own.drains?.added?.length || own.markings?.added?.length) && frame) {
    // (its own drawn ones all lie in other blocks: none of them here)
    v = { ...own, kerbs: own.kerbs && { ...own.kerbs, added: [] }, walls: own.walls && { ...own.walls, added: [] },
      surfaces: own.surfaces && { ...own.surfaces, added: [] }, drains: own.drains && { ...own.drains, added: [] }, markings: own.markings && { ...own.markings, added: [] } };
  }
  views.set(key, v);
  return v;
}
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
  /** reshaped in the editor (BuildingEdit.shape): its rings in metres about `centre`, the area centroid as the data has it */
  shaped: Map<number, { rings: number[][]; cx: number; cy: number }>;
  /** the pack with the edited outlines, reshaped and moved (null: none is), for whatever builds on a building's rings
   *  as it now stands (the roof kernel's input, the plain shells, the collision, the detail, the authored buildings);
   *  what a building looks like is still planned from the data's outline (its seed, its area) */
  geo: DecodedPack | null;
}

/** the chunk's building edits, by pack index, or null when it has none */
export function buildingEditsFor(p: DecodedPack, s: ChunkSlice, centre: [number, number]): ChunkBuildingEdits | null {
  const be = blocks[`${s.ci},${s.cj}`]?.buildings ?? NO_EDITS;
  const ids = Object.keys(be);
  // (the shapes a footbridge's stairs or ramps run through are not drawn, unless he changed one)
  const clear = clearShapesIn(centre[0] - CLEAR_HALF, centre[1] - CLEAR_HALF, centre[0] + CLEAR_HALF, centre[1] + CLEAR_HALF);
  if (!ids.length && !clear.length) return null;
  const ob: { x: number; y: number; e: BuildingEdit; id: string }[] = [];
  for (const id of ids) if (id.startsWith('ob@')) { const [x, y] = id.slice(3).split(',').map(Number); ob.push({ x, y, e: be[id], id }); }
  const out: ChunkBuildingEdits = { skip: new Set(), overrides: new Map(), moved: new Map(), edited: new Set(), raw: new Map(), shaped: new Map(), geo: null };
  const q = p.quant, [ox, oy] = centre;
  for (let b = s.first; b < s.first + s.count; b++) {
    const src = p.flags[b] & 3;
    let e: BuildingEdit | undefined, id = '';
    let cx = NaN, cy = NaN;
    const ring = (): V2[] => {
      const r0 = p.ringFirst[b], v0 = p.ringVert[r0], nv = p.ringLen[r0], r: V2[] = [];
      for (let k = 0; k < nv; k++) r.push([ox + p.verts[(v0 + k) * 2] * q, oy + p.verts[(v0 + k) * 2 + 1] * q]);
      return r;
    };
    if (src === 2) {
      if (!ob.length && !clear.length) continue;
      [cx, cy] = centroid(ring());
      for (const o of ob) if (Math.abs(o.x - cx) < OB_MATCH && Math.abs(o.y - cy) < OB_MATCH) { e = o.e; id = o.id; break; }
      if (!e) { if (clear.some(([x, y]) => Math.abs(x - cx) < OB_MATCH && Math.abs(y - cy) < OB_MATCH)) out.skip.add(b); continue; }
    } else e = be[id = PREFIX[src] + p.key[b]];
    if (!e) continue;
    out.edited.add(b);
    out.raw.set(b, e);
    if (e.hidden) { out.skip.add(b); continue; }
    if (e.dx || e.dy || e.turn || (e.sx && e.sx !== 1) || (e.sz && e.sz !== 1)) {
      if (Number.isNaN(cx)) [cx, cy] = centroid(ring());
      out.moved.set(b, { dx: e.dx ?? 0, dy: e.dy ?? 0, turn: e.turn ?? 0, cx, cy, sx: e.sx ?? 1, sz: e.sz ?? 1 });
    }
    if (e.shape && validShape(e.shape)) {
      if (Number.isNaN(cx)) [cx, cy] = centroid(ring());
      out.shaped.set(b, { rings: e.shape, cx, cy });
    }
    const pr: ProceduralOverride = {};
    if (e.roof) pr.roof = e.roof as ProceduralOverride['roof'];
    if (e.roofMat) pr.roofMat = e.roofMat as ProceduralOverride['roofMat'];
    if (e.roofColour) pr.roofColour = e.roofColour as ProceduralOverride['roofColour'];
    if (e.roofKind) pr.roofKind = e.roofKind as ProceduralOverride['roofKind'];
    if (e.roofAge !== undefined) pr.roofAge = e.roofAge;
    if (e.parapet !== undefined) pr.parapet = e.parapet;
    if (e.coping !== undefined) pr.coping = e.coping;
    if (e.tankDeck !== undefined) pr.tankDeck = e.tankDeck;
    if (e.wallColour) pr.wall = e.wallColour as ProceduralOverride['wall'];
    if (e.wallMat) pr.wallMat = e.wallMat as ProceduralOverride['wallMat'];
    if (e.surfaceLook || e.wallMat === 'concrete') { pr.surfaceLook = e.surfaceLook; pr.concId = id; }
    // (concrete walls have the concrete's own colour)
    if (e.wallMat === 'concrete') pr.wall = concreteFar(e.surfaceLook, id);
    if (Object.keys(pr).length || e.floors) {
      // floors 0: the kernel keeps the data's height (src/gen/buildingsM5.ts applyOverride)
      out.overrides.set(b, { id: '', floors: e.floors ?? 0, floorH: e.floorH, groundH: e.floors ? 3.2 : undefined, procedural: pr, skin: [] });
    }
  }
  if (!out.edited.size && !out.skip.size) return null;
  if (out.shaped.size || out.moved.size) out.geo = outlinesPack(p, centre, out);
  return out;
}

/** a shape the kernels can take: an outer ring of 3 to 1024 corners, courtyards of 3 or more */
const validShape = (sh: number[][]): boolean =>
  sh.length > 0 && sh.length < 255 && sh[0].length >= 6 && sh[0].length <= 2048 && sh.every((r) => r.length >= 6 && r.length % 2 === 0 && r.every(Number.isFinite));

/**
 * The pack with the chunk's edited outlines (src/data/worldEdits.ts BuildingEdit.shape, then dx, dy, turn and the
 * stretch): the ring arrays made again with the reshaped buildings' rings in place of theirs (a ring count or length
 * may change; the runs between them copied whole), the moved ones' vertices moved, and a reshaped outline's street
 * front and party edges carried onto its new edges (the edge nearest the old front; an edge on an old party edge, both
 * ends within 10 cm). The other columns are shared. Once a job, for the chunks the editor reshaped or moved buildings
 * in; nothing per frame.
 */
export function outlinesPack(p: DecodedPack, centre: [number, number], ed: ChunkBuildingEdits): DecodedPack {
  const out: DecodedPack = { ...p };
  const q = p.quant, [ox, oy] = centre;
  if (ed.shaped.size) {
    const nb = p.rings.length, nr0 = p.ringLen.length, nv0 = p.verts.length / 2;
    let nr = nr0, nv = nv0;
    for (const [b, sh] of ed.shaped) {
      const rf = p.ringFirst[b];
      nr += sh.rings.length - p.rings[b];
      for (let r = rf; r < rf + p.rings[b]; r++) nv -= p.ringLen[r];
      for (const r of sh.rings) nv += r.length / 2;
    }
    const rings = p.rings.slice(), ringFirst = new Uint32Array(nb), ringLen = new Uint16Array(nr), ringVert = new Uint32Array(nr);
    const verts = new Int32Array(nv * 2);
    const front = p.front?.slice(), party = p.party?.slice();
    // (the buildings in order: an unshaped run of them copied whole, a shaped one written)
    const order = [...ed.shaped.keys()].sort((a, b) => a - b);
    let r = 0, v = 0, b0 = 0;
    const copyRun = (b1: number) => {
      // buildings b0 .. b1 - 1 as they are
      if (b1 <= b0) return;
      const ra = p.ringFirst[b0], rb = b1 < nb ? p.ringFirst[b1] : nr0;
      const va = p.ringVert[ra], vb = rb < nr0 ? p.ringVert[rb] : nv0;
      for (let b = b0; b < b1; b++) ringFirst[b] = p.ringFirst[b] - ra + r;
      ringLen.set(p.ringLen.subarray(ra, rb), r);
      for (let k = ra; k < rb; k++) ringVert[r + k - ra] = p.ringVert[k] - va + v;
      verts.set(p.verts.subarray(va * 2, vb * 2), v * 2);
      r += rb - ra; v += vb - va;
    };
    for (const b of order) {
      copyRun(b);
      const sh = ed.shaped.get(b)!;
      rings[b] = sh.rings.length;
      ringFirst[b] = r;
      for (const ring of sh.rings) {
        ringLen[r] = ring.length / 2; ringVert[r] = v;
        for (let k = 0; k < ring.length; k += 2) {
          verts[v * 2] = Math.round((sh.cx + ring[k] - ox) / q);
          verts[v * 2 + 1] = Math.round((sh.cy + ring[k + 1] - oy) / q);
          v++;
        }
        r++;
      }
      if (front && party) carryEdges(p, b, sh.rings[0], sh.cx, sh.cy, ox, oy, front, party);
      b0 = b + 1;
    }
    copyRun(nb);
    Object.assign(out, { rings, ringFirst, ringLen, ringVert, verts });
    if (front) out.front = front;
    if (party) out.party = party;
  } else out.verts = p.verts.slice();
  if (ed.moved.size) moveInPlace(out, centre, ed.moved);
  return out;
}

/** the moved buildings' vertices moved, in `p`'s own (copied) vertex array */
function moveInPlace(p: DecodedPack, centre: [number, number], moved: Map<number, Moved>): void {
  const q = p.quant, [ox, oy] = centre, v = p.verts;
  for (const [b, m] of moved) {
    const c = Math.cos(m.turn), sn = Math.sin(m.turn);
    const rf = p.ringFirst[b];
    for (let r = rf; r < rf + p.rings[b]; r++) {
      for (let k = 0; k < p.ringLen[r]; k++) {
        const o = (p.ringVert[r] + k) * 2;
        const x = (ox + v[o] * q - m.cx) * m.sx, y = (oy + v[o + 1] * q - m.cy) * m.sz;
        v[o] = Math.round((m.cx + m.dx + x * c - y * sn - ox) / q);
        v[o + 1] = Math.round((m.cy + m.dy + x * sn + y * c - oy) / q);
      }
    }
  }
}

/** a reshaped outline's street front and party edges from the data's (both by outer-ring edge index): the new edge
 *  nearest the old front edge and most nearly along it; an edge whose two ends lie on an old party edge's (10 cm) */
function carryEdges(p: DecodedPack, b: number, ring: number[], cx: number, cy: number, ox: number, oy: number, front: Uint8Array, party: Uint16Array): void {
  const q = p.quant, r0 = p.ringFirst[b], v0 = p.ringVert[r0], n0 = p.ringLen[r0], n = ring.length / 2;
  const old = (k: number): [number, number] => [ox + p.verts[(v0 + (k % n0)) * 2] * q - cx, oy + p.verts[(v0 + (k % n0)) * 2 + 1] * q - cy];
  const f = p.front![b], pm = p.party![b];
  let bestF = 255, bd = Infinity, bits = 0;
  for (let k = 0; k < n; k++) {
    const ax = ring[k * 2], ay = ring[k * 2 + 1], bx = ring[((k + 1) % n) * 2], by = ring[((k + 1) % n) * 2 + 1];
    const L = Math.hypot(bx - ax, by - ay);
    if (L < 0.05) continue;
    if (f !== 255 && f < n0) {
      const [px, py] = old(f), [qx, qy] = old(f + 1), oL = Math.hypot(qx - px, qy - py) || 1;
      const d = segDist((ax + bx) / 2, (ay + by) / 2, px, py, qx, qy);
      const along = ((bx - ax) * (qx - px) + (by - ay) * (qy - py)) / (L * oL);
      const score = d + 4 * (1 - along) - Math.min(L, 6) * 0.1;
      if (along > 0.5 && score < bd) { bd = score; bestF = k; }
    }
    if (pm && k < 16) {
      for (let j = 0; j < Math.min(16, n0); j++) {
        if (!(pm & (1 << j))) continue;
        const [px, py] = old(j), [qx, qy] = old(j + 1);
        if (segDist(ax, ay, px, py, qx, qy) < 0.1 && segDist(bx, by, px, py, qx, qy) < 0.1) { bits |= 1 << k; break; }
      }
    }
  }
  front[b] = f === 255 ? 255 : bestF;
  party[b] = bits;
}

function segDist(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
  return Math.hypot(ax + dx * t - x, ay + dy * t - y);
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
// (a secret roof is flat on the plain shells: its sheet is behind the parapet)
const ROOF_SHAPE: Record<string, number> = { flat: 1, gable: 2, hip: 3, skillion: 1, secret: 1, secretGable: 1 };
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
    // (concrete walls: the concrete's own colour, worked out with the overrides above)
    const wc = e.wallMat === 'concrete' ? ed.overrides.get(b)?.procedural?.wall : e.wallColour;
    if (wc) { col ??= p.col.slice(); flags ??= p.flags.slice(); col[b] = hex565(wc); flags[b] |= 1 << 6; }
    if (e.roofColour) { rcol ??= p.rcol.slice(); flags ??= p.flags.slice(); rcol[b] = hex565(e.roofColour); flags[b] |= 1 << 5; }
  }
  if (h) out.h = h;
  if (roof) out.roof = roof;
  if (col) out.col = col;
  if (rcol) out.rcol = rcol;
  if (flags) out.flags = flags;
  // (the outlines as they now stand, reshaped and moved; the M5 shells take them from `ed.geo` themselves, planning
  // each building from its data's outline, its seed: `moveVerts` false)
  if (moveVerts && ed.geo) {
    const g = ed.geo;
    Object.assign(out, { rings: g.rings, ringFirst: g.ringFirst, ringLen: g.ringLen, ringVert: g.ringVert, verts: g.verts, front: g.front, party: g.party });
  }
  void s; void centre;
  return out;
}
