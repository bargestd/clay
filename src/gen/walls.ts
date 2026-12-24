// Compound walls, fences and gates of a chunk (generation workers), from the pipeline's plots stage (pipeline/accra_pipeline/
// plots.py) and the editor: what stands where, and in what look. The geometry of every type, what crashes do to them and
// their collision are Rust (wasm/accra-gen src/walls.rs, crash.rs, fence.rs; in TypeScript here until 19 Dec 2026): this
// puts a chunk's walls and gates to it as rows, answers it for the ground, the cuts and the fractures (src/destruct), and
// copies out what it made. The kernel is in the generation workers' module (src/wasm/pkg), which a walls job waits for
// (src/workers/gen.worker.ts). Walls use the building material and attributes (surface class "fence" has no openings but
// gets the dado, dust and mottling of the facade shader), so a wall is painted like the house it belongs to. Two types are
// from Kobina's pictures (src/gen/wallStyles.ts): panels stepped in and out in a rough render, and an old wall with piers,
// a coping and spikes.
import { clearWaysIn, onClearWay } from './footbridgeClear';
import { osmSeed } from '../core/hash';
import type { WallData } from '../data/pack';
import type { BlockEdits } from '../data/worldEdits';
import type { ChunkMesh, FracturePieces } from './buildings';
import type { CollideChunk } from '../game/shared';
import type { TerrainSampler } from './terrainSampler';
import { RES_DULL, SHEET_INFORMAL, type RGB } from './palettes';
import { CLS, TYP, specOf, wallColour } from './typology';
import { BESIDE_EXTRA, PLACED_PAINT, besideSide, cityLook, lookOfStyle, openingOf, pierXs, placedLook, unpackLook } from '../render/kit/gateLook';
import { FENCES, WALL_MAT, cityWallMat, barrierConcrete, cityWallOpts, drawnWallOpts, wallOpts, type WallOpts } from './wallStyles';
import { CONCRETE_NEW, concreteOf, packConcrete, type SurfaceLook } from '../surface/look';
import { fracture, type Fractured } from '../destruct/crackFracture';
import { jerseyFracture, wallFracture, type FractureLook, type Placed } from '../destruct/blows';
import { Walls, wasm_memory } from '../wasm/pkg/accra_gen.js';

/** pipeline plots.py MAT; two the editor alone lays (src/data/worldEdits.ts WALL_MATS): a white balustrade, and white
 *  piers with black arched railings on a white base (the Law Courts' fence: docs/hero/courts/notes.md); and the
 *  staggered and old walls (src/gen/wallStyles.ts) */
const MAT = WALL_MAT;
/** floats a spike run (src/render/wallSpikes.ts): x, y, top height at its start, the same at its end, seed */
export const SPIKE_REC = 7;
/** painted white */
const WHITE: RGB = [236, 234, 228];
/** a placed gate's piers when no wall is near: white render */
const RENDER_WHITE: RGB = [226, 220, 208];
/** a gate's leaf top over the ground (m), as the plots stage's walls stand (2.2 m) */
const GATE_H = 2.1;
/** half a chunk (m): the blocks round one whose placed gates may reach its walls */
const CHUNK_HALF = 250;
/** floats a gate record (src/render/gates.ts): x, y, ground, facing (radians clockwise from north: out of its
 *  compound), width (its opening between the piers' middles, a door beside it not counted), height, look (packed:
 *  src/render/kit/gateLook.ts), paint (0xrrggbb), piers' colour, flags (1 piers, 2 lamps on them), id (its index among
 *  the block's gates in the pack; a placed one's -1 - its index among the block's placed), seed, trim (0xrrggbb) */
export const GATE_REC = 13;
const rgbInt = (c: RGB) => (c[0] << 16) | (c[1] << 8) | c[2];
const intRGB = (v: number): RGB => [(v >> 16) & 255, (v >> 8) & 255, v & 255];

function lighten(c: RGB, k: number): RGB {
  return [Math.round(c[0] + (255 - c[0]) * k), Math.round(c[1] + (255 - c[1]) * k), Math.round(c[2] + (255 - c[2]) * k)];
}

function wallColourOf(mat: number, typ: number, ctx: number, src: number, pal: number): { c: RGB; cls: number } {
  // (a fence's coat is its type's, whatever wall it was made of)
  if (mat === MAT.chain || mat === MAT.welded) src = 0;
  if (src === 1) return mat === MAT.sheet ? { c: [96, 98, 100], cls: CLS.metal } : { c: [170, 163, 150], cls: CLS.fence };
  const spec = specOf(typ);
  switch (mat) {
    case MAT.panel: return { c: lighten(wallColour(spec, ctx, pal), 0.4), cls: CLS.fence };
    case MAT.render: { const c = wallColour(spec, ctx, pal); return { c: [Math.round(c[0] * 0.94), Math.round(c[1] * 0.94), Math.round(c[2] * 0.94)], cls: CLS.fence }; }
    case MAT.block: return { c: RES_DULL[5], cls: CLS.block };
    case MAT.sheet: return { c: SHEET_INFORMAL[pal % SHEET_INFORMAL.length], cls: CLS.metal };
    case MAT.balustrade: case MAT.railing: return { c: WHITE, cls: CLS.fence };
    case MAT.median: return { c: [150, 147, 140], cls: CLS.fence };      // (grimy precast concrete)
    case MAT.guardrail: return { c: [118, 123, 127], cls: CLS.fence };   // (galvanised steel, weathered dull grey)
    case MAT.barrier: return { c: [46, 24, 14], cls: CLS.fence };        // (steel painted brown, weathered: Street View's dark rust brown, as linear bytes)
    case MAT.chain: return { c: [4, 4, 4], cls: CLS.fence };             // (black coated steel: his picture's (30, 30, 30))
    case MAT.welded: return { c: [4, 29, 12], cls: CLS.fence };          // (powder-coated moss green: his picture's (35, 95, 62))
    // (picture 7's sand render, lighter than the house's; picture 8's faded cream)
    // (the walls' vertex colours are read as linear: the photos' sand (205, 180, 140) and pale yellow (222, 212, 165)
    // are these bytes)
    case MAT.staggered: { const c = wallColour(spec, ctx, pal); return { c: [Math.round(c[0] * 0.15 + 158 * 0.85), Math.round(c[1] * 0.15 + 118 * 0.85), Math.round(c[2] * 0.15 + 70 * 0.85)], cls: CLS.fence }; }
    case MAT.old: { const c = wallColour(spec, ctx, pal); return { c: [Math.round(c[0] * 0.2 + 188 * 0.8), Math.round(c[1] * 0.2 + 170 * 0.8), Math.round(c[2] * 0.2 + 98 * 0.8)], cls: CLS.fence }; }
    default: return { c: [46, 78, 44], cls: CLS.metal };           // site hoarding: green sheet
  }
}

/** what the game's crashes did this session (src/game/barriers.ts, sent to every generation worker: protocol
 *  GenBarriers): guard rails bent (x, y, push east, push north, depth, reach: BEND_REC each), and compound walls and
 *  jersey units damaged (src/gen/wallDamage.ts DMG_REC each: cracked, holed or broken off, broken through) */
export const BEND_REC = 6;
let bends: Float32Array = new Float32Array(0), damage: Float32Array = new Float32Array(0);
/** the records (by serial) whose pieces are to be made, once (the page asks: src/game/barriers.ts want) */
let want: ReadonlySet<number> = new Set();
export function setBarrierDamage(b: Float32Array, d: Float32Array, w?: Float32Array): void { bends = b; damage = d; want = new Set(w ?? []); }

/** how much of a fracture is made (Quality.fractureBodies, fractureRubble, fractureRough, crackMin) */
let fLook: FractureLook = { cap: 20, rubbleCap: 24, rough: 0.04, minCrack: 0.00015 };
export function setFractureLook(l: FractureLook): void { fLook = l; fractures.clear(); }
/** fractures made in this worker, by record and wall (a chunk made again, streamed back or beside another blow, uses
 *  them again), the 24 last used */
const fractures = new Map<string, Fractured>();
function fractured(key: string, make: () => Fractured): Fractured {
  let f = fractures.get(key);
  if (f) { fractures.delete(key); fractures.set(key, f); return f; }
  f = make();
  fractures.set(key, f);
  if (fractures.size > 24) fractures.delete(fractures.keys().next().value!);
  return f;
}

/** where a chunk's compound walls and gates are left out: the hand-built landmarks' forecourts (setForecourts) and the
 *  fuel stations' (`stations`: src/fuel/index.ts fuelCutRows; null: none near), both held and tested in Rust
 *  (wasm/accra-gen forecourts.rs) while `forecourts`, and where `rail` says so: a level crossing's track, asked only in
 *  the few chunks by one (its tables are src/rail/crossings.ts's, shared with the street life and the road builders) */
export interface WallCuts { forecourts: boolean; stations: Float64Array | null; rail?: (x: number, y: number) => boolean }
/** the landmarks' forecourts through the city (west, south, east, north each), once a worker */
export function setForecourts(r: Float64Array): void { (kernel ??= new Walls()).forecourts(r); }
const NO_STATIONS = new Float64Array(0);

/** The page's side of a build (walls.rs Site): its ground (where the terrain is not the kernel's own: the checks'), its cuts, and a crash's fracture, made by src/destruct and
 *  handed over as flat arrays. A method's array from Rust lies in its memory: read before anything else is called. */
class Page {
  private made: Fractured[] = [];
  constructor(private t: TerrainSampler, private c?: (x: number, y: number) => boolean) {}
  heightAt(x: number, y: number): number { return this.t.heightAt(x, y); }
  cut(x: number, y: number): boolean { return this.c!(x, y); }
  private place(hit: Float64Array, room: [number, number]): Placed {
    const [jersey, level, kJ, h, seed, hgt, t, panel] = hit;
    return jersey ? jerseyFracture({ level, kJ, h, seed }, fLook, hgt, room) : wallFracture({ level, kJ, h, seed }, hgt, t, panel ? null : [0.45, 0.225], fLook, room);
  }
  placed(hit: Float64Array): Float64Array { const p = this.place(hit, [Infinity, Infinity]); return Float64Array.of(p.at, p.len); }
  span(hit: Float64Array): Float64Array {
    const [jersey, level, kJ, , , hgt, t, , before, after, serial, mat, here] = hit, pl = this.place(hit, [before, after]);
    if (pl.len < 0.6) return new Float64Array(0);
    // (its pieces only in the chunk the blow was in, and only while the page wants them)
    const pieces = !!here && want.has(serial);
    pl.spec.pieces = pieces;
    const f = fractured(`${jersey ? `j${hgt}` : `w${mat}|${hgt.toFixed(2)}|${t}`}|${serial}|${level}|${kJ.toFixed(1)}|${pl.len.toFixed(3)}|${pl.at.toFixed(3)}|${pieces ? 1 : 0}`, () => fracture(pl.spec));
    this.made.push(f);
    return Float64Array.of(pl.at, pl.len, pl.foot, +!!f.rest, +pieces);
  }
  restAt(n: number): Float32Array { return this.made[n].rest!.positions; }
  restIdx(n: number): Uint32Array { const r = this.made[n].rest!, o = new Uint32Array(r.indices.length + 1); o[0] = r.outer; o.set(r.indices, 1); return o; }
  cracksOf(n: number): Float32Array { const l = this.made[n].lines; return joined([Float32Array.of(l.length, ...l.map((q) => q.length / 3)), ...l]); }
  bodiesOf(n: number): Float64Array {
    const b = this.made[n].bodies;
    return Float64Array.from([b.length, ...b.flatMap(({ mass, c, mesh: m }) => [mass, ...c, m.positions.length / 3, m.indices.length, m.outer, m.hulls.length, ...m.hulls.map((h) => h.length / 3)])]);
  }
  bodiesAt(n: number): Float32Array { return joined(this.made[n].bodies.flatMap(({ mesh: m }) => [m.positions, m.normals, ...m.hulls])); }
  bodiesIdx(n: number): Uint32Array { return Uint32Array.from(this.made[n].bodies.flatMap((b) => [...b.mesh.indices])); }
  rubbleOf(n: number): Float32Array { return this.made[n].rubble; }
}
function joined(a: readonly Float32Array[]): Float32Array {
  const out = new Float32Array(a.reduce((n, q) => n + q.length, 0));
  let n = 0;
  for (const q of a) { out.set(q, n); n += q.length; }
  return out;
}

/** whether a block has a mesh fence to build: one drawn, or a wall of the city's made one */
export const hasFence = (b: BlockEdits | undefined): boolean =>
  !!b?.walls?.added?.some((a) => FENCES.has(a.mat) && !a.hidden) || cityFence(b);
/** ... a wall of the city's (its line is in the wall pack) */
export const cityFence = (b: BlockEdits | undefined): boolean => !!b?.walls?.edits && Object.values(b.walls.edits).some((e) => FENCES.has(e.mat ?? -1) && !e.hidden);

/** a chunk's walls built in the kernel: its gates' records (GATE_REC each), where they go out as those */
interface Built { recs: Float32Array | null; plain: boolean }
/** the worker's kernel: it holds the walls last built until the next chunk's */
let kernel: Walls | null = null;

/** `cut` leaves out the pieces of wall (and gates) it is true for: the forecourts of the hand-built landmarks (M5).
 *  `block`: the editor's edits of the block (src/data/worldEdits.ts): its walls hidden, changed or moved (`pts`), walls
 *  drawn there, its gates changed and gates placed there; `round`: the blocks about it, whose placed gates near its
 *  edge cut its walls too. `gateKit`: the gates go out as records for the instanced models (src/render/gates.ts,
 *  Quality.gates) rather than as a leaf and two posts in this mesh. `size`: the chunk's (m), for the part of each drawn
 *  wall it builds. `styles` (Quality.wallStyles): the staggered and old walls as themselves (some of the city's
 *  walls among them), their finishes and spike runs; without, those types draw as plain render and the city's walls
 *  keep the pack's types. `piers` (Quality.wallPiers): most of the city's render and block walls with piers (panel
 *  walls keep their pilasters either way; walls given piers in the editor have them either way). `plain`
 *  (Quality.plainWalls, where the M5 walls are not drawn): for the buildings' M0 program, which has neither aStyle nor
 *  aWall (left out) and paints windows where uv.x is under 5000 (so 10000 is added to it); no spikes, and a crash's
 *  damage the old way (no fracture spans, no pieces: the physics throws its own there). */
function build(w: WallData, ci: number, cj: number, centre: [number, number], terrain: TerrainSampler,
  cuts_?: WallCuts | ((x: number, y: number) => boolean), block?: BlockEdits, round: readonly (BlockEdits | undefined)[] = [], gateKit = false, size = 500,
  styles = true, piers = true, plain = false, wires = true,
  /** the jersey barriers' concrete in a mesh of its own, each with its look (Quality.concrete: src/surface/material.ts) */
  concrete = false,
  /** the mesh fences alone, their wire with them (Quality.fences, where the M5 walls are not drawn): no other wall, no gate */
  fencesOnly = false): Built | null {
  const ch = w.chunks.find((c) => c.ci === ci && c.cj === cj);
  const edits = block?.walls;
  if (!ch && !edits?.added?.length && !block?.gates?.added?.length) return null;
  if (fencesOnly && !hasFence(block)) return null;
  const [ox, oy] = centre;
  const q = w.quant;
  /** the footbridges' ways up: the city's own walls and gates stop either side of them */
  const clear = clearWaysIn(centre, size);
  const K = (kernel ??= new Walls()), conc = concrete && !plain;
  // (the ground read where it lies, when it is in this module's memory: src/gen/groundKernel.ts)
  if (terrain.k) K.stand_on(terrain.k as unknown as Parameters<typeof K.stand_on>[0]); else K.stand_off();
  const at = typeof cuts_ === 'object' ? cuts_ : null, rail = typeof cuts_ === 'function' ? cuts_ : at?.rail;
  K.leave_open(!!at?.forecourts, at?.stations ?? NO_STATIONS);
  const cut = (x: number, y: number) => K.forecourt_at(x, y) || !!rail?.(x, y);
  K.begin(ox, oy, size, plain, wires, conc ? packConcrete({ ...CONCRETE_NEW, tone: 0.15, splash: 0, grime: 0 }) : new Uint8Array(0));
  /** without Quality.wallStyles the staggered and old walls are plain render */
  const plainOf = (m: number) => (!styles && (m === MAT.staggered || m === MAT.old) ? MAT.render : m);
  const hexRGB = (h: string): RGB => intRGB(parseInt(h.slice(1), 16));
  // every wall to build as a row (walls.rs ROW: its line, look and seeds): the city's as the editor left them, then those
  // drawn there
  const rows: number[] = [], pts: number[] = [], zs: number[] = [], gaps: number[] = [], looks: number[] = [];
  const row = (kind: number, first: number, n: number, mat: number, h: number, c: RGB, cls: number, seed: number, own: boolean, o: WallOpts,
    look: Uint8Array | null, paint: string | undefined, zl: readonly number[] | null, gp: readonly number[] | undefined): void => {
    rows.push(kind, first, n, mat, h, rgbInt(c), cls, seed, (seed * 31) & 255, +own, look ? looks.length / 12 : -1,
      // (painted: the concrete tinted towards the paint, as light as its own at most a little more)
      look && paint ? rgbInt(hexRGB(paint).map((v) => Math.min(255, Math.round(214 * Math.pow(v / 255, 2.2) / 0.3))) as RGB) : -1, zl ? zs.length : -1, gaps.length, gp?.length ?? 0,
      o.barbRust, +o.piers, o.pierW, o.pierD, o.pierEvery, +o.spikes, o.stagger, o.faces, o.taperA, o.taperB, o.plinth, +o.rails, o.gate, o.gateAt, o.barb, o.barbLean, o.barbGap, o.barbEvery);
    if (look) looks.push(...look);
    if (zl) zs.push(...zl);
    if (gp) gaps.push(...gp);
  };
  const concOf = (mat: number, id: string, e: { surfaceLook?: SurfaceLook } | undefined): Uint8Array | null =>
    (conc && mat === MAT.median ? packConcrete(concreteOf(e?.surfaceLook, barrierConcrete(id))) : null);
  // (the chunk's part of the pack's corners, read by the kernel where they lie)
  const k1 = ch ? ch.wl.first + ch.wl.count : 0, v0 = ch?.wl.count ? w.vert[ch.wl.first] : 0;
  for (let k = ch ? ch.wl.first : 0; ch && k < k1; k++) {
    const n = w.len[k];
    if (n < 2) continue;
    // (the editor's change to it, by its index among the block's walls)
    const ed = edits?.edits?.[k - ch.wl.first];
    if (ed?.hidden) continue;
    if (fencesOnly && !FENCES.has(ed?.mat ?? -1)) continue;
    // (the city's own type, or one of the two from his pictures for some: src/gen/wallStyles.ts)
    const cs = w.cs[k], cityMat = styles ? cityWallMat(w.mat[k], w.typ[k], cs, k, ci, cj) : w.mat[k], mat = plainOf(ed?.mat ?? cityMat);
    const look = wallColourOf(mat, w.typ[k], cs & 15, cs >> 4, w.pal[k]), moved = ed?.pts && ed.pts.length >= 2 ? ed.pts : null;
    // (its piers, spikes and stagger: the city's for the type the city gave it, as edited (the editor saves what differs
    // from those): src/gen/wallStyles.ts)
    row(moved ? 0 : 1, moved ? pts.length / 2 : w.vert[k] - v0, moved ? moved.length : n, mat, ed?.h ?? w.h[k] / 10, ed?.colour ? hexRGB(ed.colour) : look.c, look.cls,
      osmSeed(k * 7919 + ci * 131 + cj, 0) & 255, !!ed, wallOpts(cityWallOpts(cityMat, cs, k, ci, cj, piers), ed), concOf(mat, `${ci},${cj}:${k - ch.wl.first}`, ed), ed?.colour, null, undefined);
    if (moved) for (const [x, y] of moved) pts.push(x, y);
  }
  // walls drawn in the editor, or made there of the city's (merged or broken apart: coloured as the city's they were
  // made of), that cross this chunk, wherever they are kept: their part here
  for (const a of edits?.added ?? []) {
    if (a.hidden || a.pts.length < 2 || (fencesOnly && !FENCES.has(a.mat))) continue;
    const look = a.look ? wallColourOf(a.mat, a.look[0], a.look[1] & 15, a.look[1] >> 4, a.look[2]) : wallColourOf(a.mat, TYP.bungalow, 0, 0, 0);
    row(2, pts.length / 2, a.pts.length, plainOf(a.mat), a.h, a.colour ? hexRGB(a.colour) : look.c, look.cls, idSeed(a.id), true, wallOpts(drawnWallOpts(plainOf(a.mat)), a),
      concOf(a.mat, a.id, a), a.colour, a.zs && a.zs.length === a.pts.length ? a.zs : null, a.gaps);
    for (const [x, y] of a.pts) pts.push(x, y);
  }
  K.load(Float64Array.from(rows), Float64Array.from(pts), ch?.wl.count ? w.verts.subarray(v0 * 2, (w.vert[k1 - 1] + w.len[k1 - 1]) * 2) : new Int32Array(0), q, Float64Array.from(zs), Float64Array.from(gaps), Uint8Array.from(looks));

  /** the wall segment nearest (x, y) within `r` m: its direction (radians from east) and the point on it */
  const nearestWall = (x: number, y: number, r: number): { a: number; x: number; y: number } | null => (K.near(x, y, r) < 0 ? null : { a: K.near_dir(), x: K.near_x(), y: K.near_y() });

  // ---- gates: the city's (the plots stage cut a gap for each; OSM's barrier=gate stand where they were mapped), as the
  // editor left them, and those placed there
  /** a gate: where it stands, its direction along the wall (radians from east) and the way it faces (radians clockwise
   *  from north: out of its compound, to its street), its look */
  interface Gate { x: number; y: number; a: number; face: number; w: number; h: number; look: number; c: RGB; trim: RGB; pier: RGB; piers: boolean; lamps: boolean; seed: number; id: number; cuts: boolean }
  const gates: Gate[] = [];
  /** gaps walled up: a generated gate's taken out or moved */
  const fills: { x: number; y: number; a: number; w: number }[] = [];
  const ge = block?.gates;
  for (let k = ch ? ch.gt.first : 0; ch && k < ch.gt.first + ch.gt.count; k++) {
    let x = ox + w.gq[2 * k] * q, y = oy + w.gq[2 * k + 1] * q;
    const j = k - ch.gt.first, ed = ge?.edits?.[j], src = w.gCs[k] >> 4;
    if (cut(x, y) || (!ed && onClearWay(clear, x, y))) continue;
    let a = (w.gHead[k] / 256) * Math.PI * 2;
    const head = a, width = w.gW[k] / 10, seed = osmSeed(k * 104729 + ci * 17 + cj, 1) & 255, hash = osmSeed(k * 104729 + ci * 17 + cj, 2);
    if (src === 0 && ed && (ed.hidden || ed.x !== undefined) && ed.fill !== false) fills.push({ x, y, a, w: width });
    if (ed?.hidden) continue;
    let moved = false;
    if (ed?.x !== undefined && ed.y !== undefined) { x = ed.x; y = ed.y; moved = true; }
    if (src === 1 && !moved) {
      // (a mapped gate is mapped as a point: it stands in the wall nearest, along it; with none within 2 m it is a
      // barrier on a road or a path, which is no compound gate, and is left out)
      const nw = nearestWall(x, y, 2);
      if (!nw) continue;
      x = nw.x; y = nw.y; a = nw.a;
    }
    const spec = specOf(w.gTyp[k]);
    // (the pack's head runs along the wall with the street on its left (plots.py), so its street face looks out to the
    // left; a mapped gate takes the line of the wall it stands in and the side its head gives. Until 7 Nov 2026 the
    // side was the seed's lowest bit, and half the city's gates showed the street their back)
    const side = Math.cos(a - head) >= 0 ? 1 : -1, face = ed?.hd !== undefined ? (ed.hd * Math.PI) / 180 : Math.atan2(-Math.sin(a) * side, Math.cos(a) * side);
    // its look: as edited, else one of the city's designs (a door beside it only where its wall goes on past it)
    const gw = ed?.w ?? width, ex = Math.cos(face), ey = -Math.sin(face);
    const city = cityLook(hash, gw, (sd) => {
      const o = sd * (gw / 2 + BESIDE_EXTRA + 0.3), nw = nearestWall(x + ex * o, y + ey * o, 0.4);
      return !!nw && Math.abs(Math.sin(nw.a - Math.atan2(ey, ex))) < 0.5;
    });
    const look = ed?.look ?? (ed?.style !== undefined ? lookOfStyle(ed.style) : city.look);
    gates.push({
      x, y, a: -face + (ed?.hd !== undefined || side > 0 ? 0 : Math.PI), face, w: gw, h: ed?.h ?? GATE_H, look,
      c: ed?.colour ? hexRGB(ed.colour) : intRGB(city.paint), trim: ed?.trim ? hexRGB(ed.trim) : ed?.colour ? hexRGB(ed.colour) : intRGB(city.trim),
      pier: lighten(wallColour(spec, w.gCs[k] & 15, w.gPal[k]), 0.35),
      piers: true, lamps: ed?.lamps ?? ((seed >> 3) % 5 === 0 && width >= 2.4), seed, id: j,
      cuts: moved || src === 1 || ed?.hd !== undefined || gw > width + 0.05 || besideSide(unpackLook(look).door) !== 0,
    });
  }
  (ge?.added ?? []).forEach((g, n) => {
    if (g.hidden) return;
    // (its piers in the colour of the wall it stands in)
    const nw = nearestWall(g.x, g.y, 1.5);
    const c = g.colour ? hexRGB(g.colour) : intRGB(PLACED_PAINT);
    gates.push({ x: g.x, y: g.y, a: (-g.hd * Math.PI) / 180, face: (g.hd * Math.PI) / 180, w: g.w, h: g.h, look: placedLook(g), c, trim: g.trim ? hexRGB(g.trim) : c,
      pier: nw ? lighten(intRGB(K.near_colour()), 0.2) : RENDER_WHITE, piers: g.piers !== false, lamps: !!g.lamps, seed: idSeed(g.id), id: -1 - n, cuts: true });
  });
  // what the gates cut out of the walls (a middle, the direction along the wall, half the opening each): each gate that
  // stands where no gap was cut for it, and the gates placed in the blocks round this one (near its edge)
  // (a door beside a gate lengthens its opening on that side: src/render/kit/gateLook.ts openingOf)
  const cuts: number[] = [];
  const cutOf = (x: number, y: number, a: number, face: number, gw: number, look: number) => {
    const o = openingOf(gw, unpackLook(look).door), ex = Math.cos(face), ey = -Math.sin(face);
    cuts.push(x + ex * o.shift, y + ey * o.shift, Math.cos(a), Math.sin(a), o.half - 0.05);
  };
  for (const g of gates) if (g.cuts) cutOf(g.x, g.y, g.a, g.face, g.w, g.look);
  for (const b of round) for (const g of b?.gates?.added ?? []) {
    if (g.hidden || Math.abs(g.x - ox) > CHUNK_HALF + 6 || Math.abs(g.y - oy) > CHUNK_HALF + 6) continue;
    cutOf(g.x, g.y, (-g.hd * Math.PI) / 180, (g.hd * Math.PI) / 180, g.w, placedLook(g));
  }
  // gaps walled up, in the look of the wall that ends at them
  for (const f of fills) {
    const tx = Math.cos(f.a), ty = Math.sin(f.a), hw = f.w / 2;
    if (nearestWall(f.x + tx * (hw + 0.3), f.y + ty * (hw + 0.3), 1.2) ?? nearestWall(f.x - tx * (hw + 0.3), f.y - ty * (hw + 0.3), 1.2))
      K.fill(f.x - tx * (hw + 0.1), f.y - ty * (hw + 0.1), f.x + tx * (hw + 0.1), f.y + ty * (hw + 0.1));
  }
  K.build(new Page(terrain, rail), !!rail, Float64Array.from(cuts), Float64Array.from(clear.flatMap((c) => [c.ax, c.ay, c.bx, c.by, c.hw])), bends, damage);

  // the gates themselves: records for the instanced models, their piers in the walls' mesh, or a metal leaf between two
  // posts there (walls.rs gates)
  const recs = gateKit ? new Float32Array(gates.length * GATE_REC) : null;
  if (!fencesOnly && gates.length) {
    const G: number[] = [], P: number[] = [];
    for (const g of gates) {
      const door = unpackLook(g.look).door, side = besideSide(door), xs = pierXs(g.w, side ? door : 0);
      G.push(g.x, g.y, Math.cos(g.a), Math.sin(g.a), Math.cos(g.face), -Math.sin(g.face), g.w, g.h, rgbInt(g.c), rgbInt(g.pier), +g.piers, +g.lamps, g.seed, side, P.length, xs.length,
        BESIDE_EXTRA - 0.4, side * (g.w / 2 + BESIDE_EXTRA / 2 - 0.06));
      P.push(...xs);
    }
    const ground = K.gates(Float64Array.from(G), Float64Array.from(P), !!recs);
    if (recs) gates.forEach((g, n) => recs.set([g.x, g.y, ground[n], g.face, g.w, g.h, g.look, rgbInt(g.c), rgbInt(g.pier), (g.piers ? 1 : 0) | (g.lamps ? 2 : 0), g.id, g.seed, rgbInt(g.trim)], n * GATE_REC));
  }
  return { recs, plain };
}
/** a seed (0 to 255) from an id */
function idSeed(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h & 255;
}

/** a chunk's walls as a mesh (build's arguments), or null: none there */
export function buildWallMesh(...of: Parameters<typeof build>): ChunkMesh | null {
  const t0 = performance.now(), b = build(...of), K = kernel;
  if (!b || !K) return null;
  // (the kernel's arrays copied out of its memory, once each, as they are to be sent)
  const s = K.spans(), mem = (wasm_memory() as WebAssembly.Memory).buffer;
  const f32 = (k: number) => new Float32Array(mem, s[2 * k], s[2 * k + 1]).slice(), u8 = (k: number) => new Uint8Array(mem, s[2 * k], s[2 * k + 1]).slice();
  const u32 = (k: number) => new Uint32Array(mem, s[2 * k], s[2 * k + 1]).slice();
  const small = (k: number, verts: number) => (verts < 65536 ? new Uint16Array(mem, s[2 * k], s[2 * k + 1]).slice() : u32(k));
  const has = (k: number) => s[2 * k + 1] > 0;
  if (!has(SPAN.pos) && !b.recs?.length && !has(SPAN.conc)) return null;
  const C = SPAN.conc;
  return {
    ci: of[1], cj: of[2], buildings: K.count(),
    positions: f32(SPAN.pos), uvs: f32(1), colors: u8(2),
    // (the plain walls have neither: src/render/materials.ts M0 reads position, uv and colour)
    ...(b.plain ? {} : { styles: u8(3), walls: u8(4) }),
    indices: small(5, s[1] / 3), bounds: f32(6),
    ...(b.recs ? { gates: b.recs } : {}),
    ...(has(SPAN.spikes) && !b.plain ? { spikes: f32(SPAN.spikes) } : {}),
    ...(has(SPAN.wire) ? { wire: f32(SPAN.wire), wireIdx: small(SPAN.wire + 1, s[2 * SPAN.wire + 1] / 7) } : {}),
    ...(has(C) ? { conc: { positions: f32(C), colors: u8(C + 1), lookA: u8(C + 2), lookB: u8(C + 3), lookC: u8(C + 4), heights: new Uint16Array(mem, s[2 * (C + 5)], s[2 * (C + 5) + 1]).slice(),
      along: f32(C + 6), indices: u32(C + 7), bounds: f32(C + 8) } } : {}),
    // (last: their arrays are made as they are asked for, which may move the kernel's memory)
    ...(K.pieces() ? { fracture: Array.from({ length: K.pieces() }, (_, n): FracturePieces => ({ serial: K.pieces_serial(n), what: K.pieces_what(n), bodies: K.pieces_f(n, 0), pos: K.pieces_f(n, 1),
      nrm: K.pieces_f(n, 2), col: K.pieces_col(n), idx: K.pieces_u(n, 0), at: K.pieces_u(n, 1), rubble: K.pieces_f(n, 3) })) } : {}),
    genMs: performance.now() - t0,
  };
}
/** where each array is in walls.rs `spans` */
const SPAN = { pos: 0, spikes: 7, wire: 8, conc: 10 };

/** the walls last built as the game's collision (src/gen/collide.ts): their triangles in pieces with their materials, and
 *  their barriers as pieces of their own, PRIM_REC numbers each */
export interface WallSolids { meshes: CollideChunk['meshes']; prims: Float64Array }
export function wallSolids(): WallSolids {
  const K = kernel!;
  return { prims: K.barrier_prims(), meshes: Array.from({ length: K.solids() }, (_, n) => { const m = K.solid_m(n); return { kind: 2, v: K.solid_v(n), i: K.solid_i(n), ...(m.length ? { m } : {}) }; }) };
}
/** a chunk's walls as collision alone (build's arguments), or null: none there */
export function buildWallSolids(...of: Parameters<typeof build>): WallSolids | null {
  const s = build(...of) ? wallSolids() : null;
  return s?.meshes.length || s?.prims.length ? s : null;
}
