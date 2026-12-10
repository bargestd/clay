// Compound walls and gates of a chunk (generation workers), from the pipeline's plots stage (pipeline/accra_pipeline/plots.py).
// Walls are boxes along the polylines, draped on the terrain, with pilasters on panel walls; gates are a metal leaf between
// two posts. Two kinds the editor lays are piers with something between them: a balustrade (turned balusters between a
// plinth and a rail) and the Law Courts' fence (a white base, piers with caps, black arched railings with spear points). They use the building material and attributes (surface class "fence" has no openings but gets the dado, dust and
// mottling of the facade shader), so a wall is painted like the house it belongs to. Two more from Kobina's pictures
// (src/gen/wallStyles.ts): panels stepped in and out in a rough render, and an old wall with piers, a coping and spikes.
import { osmSeed } from '../core/hash';
import type { WallData } from '../data/pack';
import type { BlockEdits } from '../data/worldEdits';
import type { ChunkMesh } from './buildings';
import type { TerrainSampler } from './terrainSampler';
import { clipLine } from './clip';
import { RES_DULL, SHEET_INFORMAL, type RGB } from './palettes';
import { CLS, TYP, specOf, wallColour } from './typology';
import { BESIDE_EXTRA, PLACED_PAINT, besideSide, cityLook, lookOfStyle, openingOf, pierXs, placedLook, unpackLook } from '../render/kit/gateLook';
import { BARRIER, CHAIN, GUARD, MEDIAN, PIERED, PLINTH_RANGE, STAGGER, WALL_FINISH, WALL_MAT, WELDED, WIRE, WIRE_ROWS, cityWallMat, cityWallOpts, drawnWallOpts, wallOpts, type WallOpts } from './wallStyles';
import { DMG_REC, chipOf, courses, crackLines, rubble, seedOf, type Chip, type Course } from './wallDamage';
import type { FracturePieces } from './buildings';
import { fracture, jerseyFaceZ, type Broken, type Fractured } from '../destruct/crackFracture';
import { jerseyFracture, wallFracture, type FractureLook, type Placed } from '../destruct/blows';
import { crackStrips } from '../destruct/crackStrips';

/** pipeline plots.py MAT; two the editor alone lays (src/data/worldEdits.ts WALL_MATS): a white balustrade, and white
 *  piers with black arched railings on a white base (the Law Courts' fence: docs/hero/courts/notes.md); and the
 *  staggered and old walls (src/gen/wallStyles.ts) */
const MAT = WALL_MAT;
/** floats a spike run (src/render/wallSpikes.ts): x, y, top height at its start, the same at its end, seed */
export const SPIKE_REC = 7;
/** painted white, and the railings' black */
const WHITE: RGB = [236, 234, 228], IRON: RGB = [18, 18, 20];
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

class F32 {
  a = new Float32Array(8192); n = 0;
  push(...v: number[]): void {
    if (this.n + v.length > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    for (const x of v) this.a[this.n++] = x;
  }
}
class U8 {
  a = new Uint8Array(8192); n = 0;
  push(...v: number[]): void {
    if (this.n + v.length > this.a.length) { const b = new Uint8Array(this.a.length * 2); b.set(this.a); this.a = b; }
    for (const x of v) this.a[this.n++] = x;
  }
}

/** a wall colour (its bytes linear, as the walls' vertex colours are read) as the wire panels take one (sRGB bytes:
 *  src/render/wireMesh.ts), so a fence's mesh is its posts' colour */
function srgbOf(c: RGB): RGB {
  return [Math.round(255 * (c[0] / 255) ** (1 / 2.2)), Math.round(255 * (c[1] / 255) ** (1 / 2.2)), Math.round(255 * (c[2] / 255) ** (1 / 2.2))];
}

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

/** a median barrier's unit or a guard rail's span as the game's collision (src/gen/collide.ts barrierPrims, wasm/accra-phys
 *  statics.rs PRIM_JERSEY and RAIL): kind (0 a jersey unit, 1 a rail span), its middle (east, north, local metres), the
 *  ground there, half its length, its direction (radians from east, anticlockwise), its top (the barrier's, the rail's
 *  beam's), and then a jersey's mesh top (0 none) or a rail's beams (WallOpts.faces) */
export const BARRIER_REC = 8;
/** what the game's crashes did this session (src/game/barriers.ts, sent to every generation worker: protocol
 *  GenBarriers): guard rails bent (x, y, push east, push north, depth, reach: BEND_REC each), and compound walls and
 *  jersey units damaged (src/gen/wallDamage.ts DMG_REC each: cracked, holed or broken off, broken through) */
export const BEND_REC = 6;
/** a mesh fence's panel as the game's collision (src/gen/collide.ts: two triangles of the wall's material, on every
 *  preset, the wires drawn or not): its foot's ends (east, north, local metres, height), its height (m), its type */
export const FENCE_REC = 8;
let bends: Float32Array = new Float32Array(0), damage: Float32Array = new Float32Array(0);
/** the records (by serial) whose pieces are to be made, once (the page asks: src/game/barriers.ts want) */
let want: ReadonlySet<number> = new Set();
export function setBarrierDamage(b: Float32Array, d: Float32Array, w?: Float32Array): void { bends = b; damage = d; want = new Set(w ?? []); }
/** whether a crash has damaged any wall or jersey unit this session */
export const damaged = (): boolean => damage.length > 0;

// ---- crashes drawn by their fracture (src/destruct: Kobina, 15 Nov 2026, "build our cracking method into
// [three-pinata] for the destruction"; "broken things have rough edges"): each damage record's span of the wall or the
// jersey unit is what stays of it after the crack pattern's pieces came away, its broken faces rough, its cracks drawn
// as strips the facade shader shades (src/destruct/crackStrips.ts); the pieces themselves are made once, in the chunk the
// blow was in, for the page to throw (src/destruct/pieces.ts).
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
/** at most this many quads of crack strips a record, on each face */
const CRACK_QUADS = 6000;
/** a breach's half width at the ground (m) by the blow (kJ): a car's width and more, the harder the wider (the physics
 *  cuts its collision the same: wasm/accra-phys lib.rs wall_hit) */
const breachHalf = (kJ: number): number => 1.4 + Math.min(0.8, kJ / 150);
const NONE: never[] = [], NO_GONE: never[] = [], NO_GAPS: never[] = [], NO_SPANS: never[] = [];
/** the inside of broken sandcrete or concrete */
const BROKEN: RGB = [140, 135, 126];
/** a crack's line */
const CRACK: RGB = [46, 43, 40];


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
export function buildWallMesh(w: WallData, ci: number, cj: number, centre: [number, number], terrain: TerrainSampler,
  cut?: (x: number, y: number) => boolean, block?: BlockEdits, round: readonly (BlockEdits | undefined)[] = [], gateKit = false, size = 500,
  styles = true, piers = true, plain = false, wires = true): ChunkMesh | null {
  const t0 = performance.now();
  const ch = w.chunks.find((c) => c.ci === ci && c.cj === cj);
  const edits = block?.walls;
  if (!ch && !edits?.added?.length && !block?.gates?.added?.length) return null;
  const [ox, oy] = centre;
  const q = w.quant;
  const pos = new F32(), uv = new F32(), col = new U8(), sty = new U8(), wal = new U8(), spk = new F32();
  /** the barriers as collision records (BARRIER_REC each), and the index ranges their drawn triangles take (the
   *  collision leaves those out: the records stand for them) */
  const brec: number[] = [], barTri: number[] = [];
  /** the mesh fences' panels as collision (FENCE_REC each) */
  const fcol: number[] = [];
  /** each wall's triangles and its material (start, end in `idx`, WALL_MAT): the collision breaks it by its material */
  const wallTri: number[] = [];
  /** the finish of what is being built now (aWall's fourth byte: src/gen/wallStyles.ts WALL_FINISH), and its wall's
   *  height in 5 cm (aWall's first byte, where a finish is set: the old wall's coping is painted at its top) */
  let fin = 0, finH = 0;
  const idx: number[] = [];
  let nv = 0;
  /** the wire mesh panels (`wires`: Quality.wireMesh; none in the plain form) */
  const wv = new F32(), widx: number[] = [];
  let wn = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  const vert = (x: number, y: number, z: number, u: number, v: number, c: RGB, cls: number, seed: number, hash: number): number => {
    pos.push(x, y, z); col.push(c[0], c[1], c[2]);
    if (plain) uv.push(u + 10000, v);
    else { uv.push(u, v); sty.push(cls, TYP.hut, 1, seed); wal.push(finH, 0, hash, fin); }
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    return nv++;
  };
  /** the ground a wall stands on: the terrain, or along a wall laid with its own heights (WallLine zs: on an
   *  embankment or a structure a landmark's model draws) those, by the nearest point of its line */
  let lineZ: ((x: number, y: number) => number) | null = null;
  const gh = (x: number, y: number): number => (lineZ ? lineZ(x, y) : terrain.heightAt(x, y));
  const zAlong = (xs: number[], ys: number[], zs: number[]) => (x: number, y: number): number => {
    let bd = Infinity, bz = zs[0];
    for (let i = 0; i + 1 < xs.length; i++) {
      const ex = xs[i + 1] - xs[i], ey = ys[i + 1] - ys[i], l2 = ex * ex + ey * ey;
      const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((x - xs[i]) * ex + (y - ys[i]) * ey) / l2)) : 0;
      const d = (xs[i] + ex * t - x) ** 2 + (ys[i] + ey * t - y) ** 2;
      if (d < bd) { bd = d; bz = zs[i] + (zs[i + 1] - zs[i]) * t; }
    }
    return bz;
  };
  /** quad a-b-c-d, wound so its normal faces `out` (three.js axes) */
  const quad = (a: number, b: number, c: number, d: number, out: [number, number, number]): void => {
    const p = pos.a;
    const e1x = p[b * 3] - p[a * 3], e1y = p[b * 3 + 1] - p[a * 3 + 1], e1z = p[b * 3 + 2] - p[a * 3 + 2];
    const e2x = p[c * 3] - p[a * 3], e2y = p[c * 3 + 1] - p[a * 3 + 1], e2z = p[c * 3 + 2] - p[a * 3 + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    if (nx * out[0] + ny * out[1] + nz * out[2] >= 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
  };
  /** a wire mesh panel (src/render/wireMesh.ts) from (ax, ay) to (bx, by), its foot at za and zb, `h` high, `u0` and
   *  `u1` its distance along its wall at each end; `kind` WIRE, its height in its uv rounded to the kind's rows (a wire
   *  along its top) */
  const wirePanel = (ax: number, ay: number, za: number, bx: number, by: number, zb: number, h: number, u0: number, u1: number, kind: number, c: RGB): void => {
    if (!wires || plain) return;
    const r = WIRE_ROWS[kind], top = r > 0 ? Math.max(1, Math.round(h / r)) * r : h, rgb = c[0] * 65536 + c[1] * 256 + c[2];
    wv.push(ax, za, -ay, u0, 0, kind, rgb, bx, zb, -by, u1, 0, kind, rgb, bx, zb + h, -by, u1, top, kind, rgb, ax, za + h, -ay, u0, top, kind, rgb);
    widx.push(wn, wn + 1, wn + 2, wn, wn + 2, wn + 3);
    wn += 4;
  };
  /** an upright box (x, y in local metres of the chunk's world frame), tangent direction (tx, ty), size along / across, base to top height */
  const box = (cx: number, cy: number, tx: number, ty: number, la: number, wa: number, g: number, h0: number, h1: number, c: RGB, cls: number, seed: number, hash: number): void => {
    const nx = -ty, ny = tx;
    const corner = (sa: number, sb: number, y: number, v: number) => vert(cx + tx * sa * la / 2 + nx * sb * wa / 2, y, -(cy + ty * sa * la / 2 + ny * sb * wa / 2), 0, v, c, cls, seed, hash);
    const yb = g + h0, yt = g + h1;
    const f = (sa: number, sb: number, sa2: number, sb2: number, out: [number, number, number]) =>
      quad(corner(sa, sb, yb, h0), corner(sa2, sb2, yb, h0), corner(sa2, sb2, yt, h1), corner(sa, sb, yt, h1), out);
    f(-1, 1, 1, 1, [nx, 0, -ny]); f(1, 1, 1, -1, [tx, 0, -ty]); f(1, -1, -1, -1, [-nx, 0, ny]); f(-1, -1, -1, 1, [-tx, 0, ty]);
    quad(corner(-1, -1, yt, h1), corner(1, -1, yt, h1), corner(1, 1, yt, h1), corner(-1, 1, yt, h1), [0, 1, 0]);
  };

  /** a triangle a-b-c, wound so its normal faces `out` */
  const tri = (a: number, b: number, c: number, out: [number, number, number]): void => {
    const p = pos.a;
    const e1x = p[b * 3] - p[a * 3], e1y = p[b * 3 + 1] - p[a * 3 + 1], e1z = p[b * 3 + 2] - p[a * 3 + 2];
    const e2x = p[c * 3] - p[a * 3], e2y = p[c * 3 + 1] - p[a * 3 + 1], e2z = p[c * 3 + 2] - p[a * 3 + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    if (nx * out[0] + ny * out[1] + nz * out[2] >= 0) idx.push(a, b, c); else idx.push(a, c, b);
  };
  /** a bar from (ax, ay) to (bx, by), `t` thick, between heights h0 and h1 over the ground at each end (ga, gb), so it
   *  follows the slope: its sides, top and underside (its ends meet a pier or another bar) */
  const bar = (ax: number, ay: number, bx: number, by: number, ga: number, gb: number, h0a: number, h1a: number, h0b: number, h1b: number,
    t: number, c: RGB, cls: number, seed: number, hash: number): void => {
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 0.01) return;
    const tx = (bx - ax) / len, ty = (by - ay) / len, nx = -ty * t / 2, ny = tx * t / 2;
    const v = (x: number, y: number, z: number, h: number) => vert(x, z, -y, 0, h, c, cls, seed, hash);
    const a0l = v(ax + nx, ay + ny, ga + h0a, h0a), a1l = v(ax + nx, ay + ny, ga + h1a, h1a), b0l = v(bx + nx, by + ny, gb + h0b, h0b), b1l = v(bx + nx, by + ny, gb + h1b, h1b);
    const a0r = v(ax - nx, ay - ny, ga + h0a, h0a), a1r = v(ax - nx, ay - ny, ga + h1a, h1a), b0r = v(bx - nx, by - ny, gb + h0b, h0b), b1r = v(bx - nx, by - ny, gb + h1b, h1b);
    quad(a0l, b0l, b1l, a1l, [-ty, 0, -tx]); quad(b0r, a0r, a1r, b1r, [ty, 0, tx]);
    quad(a1l, b1l, b1r, a1r, [0, 1, 0]); quad(a0r, b0r, b0l, a0l, [0, -1, 0]);
  };
  /** a turned upright (a baluster) at (x, y): rings of [height over its foot, radius], six sides */
  const lathe = (x: number, y: number, g: number, h0: number, rings: readonly (readonly [number, number])[], c: RGB, cls: number, seed: number, hash: number): void => {
    const S = 6, first = nv;
    for (const [h, r] of rings) for (let k = 0; k < S; k++) { const a = (k / S) * Math.PI * 2; vert(x + Math.cos(a) * r, g + h0 + h, -(y + Math.sin(a) * r), 0, h0 + h, c, cls, seed, hash); }
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < S; k++) {
      const k1 = (k + 1) % S, am = ((k + 0.5) / S) * Math.PI * 2;
      quad(first + i * S + k, first + i * S + k1, first + (i + 1) * S + k1, first + (i + 1) * S + k, [Math.cos(am), 0, -Math.sin(am)]);
    }
  };
  /** a square pyramid (a pier's cap, a spear's point) on (x, y), its base `w` wide at h0 over the ground g, its point at h1 */
  const pyramid = (x: number, y: number, tx: number, ty: number, w: number, g: number, h0: number, h1: number, c: RGB, cls: number, seed: number, hash: number): void => {
    const nx = -ty, ny = tx, hw = w / 2, top = vert(x, g + h1, -y, 0, h1, c, cls, seed, hash);
    const cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => vert(x + (tx * a + nx * b) * hw, g + h0, -(y + (ty * a + ny * b) * hw), 0, h0, c, cls, seed, hash));
    for (let k = 0; k < 4; k++) {
      const [a, b] = [[1, 1], [1, -1], [-1, -1], [-1, 1]][k], [a2, b2] = [[1, 1], [1, -1], [-1, -1], [-1, 1]][(k + 1) % 4];
      const ox = tx * (a + a2) + nx * (b + b2), oy = ty * (a + a2) + ny * (b + b2);
      tri(cs[k], cs[(k + 1) % 4], top, [ox, 0.5, -oy]);
    }
  };

  /**
   * A box along (tx, ty) centred on (cx, cy), `la` long and `wa` across, from world height yb up to yt at its start and
   * yt1 at its end (a coping on a slope), its faces' u running along it from u0 (the finishes' noise follows the wall),
   * v the height over `g`: four sides, the top, both ends.
   */
  const prism = (cx: number, cy: number, tx: number, ty: number, la: number, wa: number, g: number, yb: number, yt: number, yt1: number, u0: number,
    c: RGB, cls: number, seed: number, hash: number): void => {
    const nx = -ty, ny = tx, hl = la / 2, hw = wa / 2;
    const P = (sa: number, sb: number) => [cx + tx * sa * hl + nx * sb * hw, cy + ty * sa * hl + ny * sb * hw] as const;
    const ytop = (sa: number) => (sa < 0 ? yt : yt1);
    const face = (a: number, b: number, a2: number, b2: number, ua: number, ub: number, out: [number, number, number]) => {
      const [x0, y0] = P(a, b), [x1, y1] = P(a2, b2);
      quad(vert(x0, yb, -y0, ua, yb - g, c, cls, seed, hash), vert(x1, yb, -y1, ub, yb - g, c, cls, seed, hash),
        vert(x1, ytop(a2), -y1, ub, ytop(a2) - g, c, cls, seed, hash), vert(x0, ytop(a), -y0, ua, ytop(a) - g, c, cls, seed, hash), out);
    };
    face(-1, 1, 1, 1, u0, u0 + la, [nx, 0, -ny]); face(1, -1, -1, -1, u0 + la, u0, [-nx, 0, ny]);
    face(1, 1, 1, -1, u0 + la, u0 + la + wa, [tx, 0, -ty]); face(-1, -1, -1, 1, u0 - wa, u0, [-tx, 0, ty]);
    const t = (sa: number, sb: number, u: number) => { const [x, y] = P(sa, sb); return vert(x, ytop(sa), -y, u, ytop(sa) - g, c, cls, seed, hash); };
    quad(t(-1, -1, u0), t(1, -1, u0 + la), t(1, 1, u0 + la), t(-1, 1, u0), [0, 1, 0]);
  };

  /** the balustrade's proportions, as shares of its height (to the top of the rail; 1 m as drawn): the plinth's top,
   *  the rail's underside; its piers' spacing and width, the balusters' spacing (m) and their profile (over their own
   *  height: a foot, a belly low down, a neck, a head) */
  const BAL = { plinth: 0.2, rail: 0.86, bay: 2.6, pier: 0.36, every: 0.26, t: 0.3,
    profile: [[0, 0.055], [0.1, 0.04], [0.34, 0.072], [0.66, 0.032], [0.86, 0.05], [1, 0.055]] as const };
  /** the railing's: its base wall's top, the railings' bottom rail and arched top (at the piers, at the middle of a bay),
   *  the piers' cap; spacing and width of the piers, the bars' spacing (m) */
  const RAIL = { base: 0.27, ends: 0.72, mid: 0.84, cap: 0.9, bay: 3.0, pier: 0.46, every: 0.12 };

  /**
   * A wall of piers and what stands between them (the balustrade, the railing) along px, py: a pier at every corner and
   * end and at even bays between; each bay's infill follows the ground from pier to pier.
   */
  const pierLine = (px: number[], py: number[], mat: number, hgt: number, c: RGB, cls: number, seed: number, hash: number): void => {
    const bal = mat === MAT.balustrade, n = px.length;
    const H = bal ? Math.min(2, Math.max(0.6, hgt)) : Math.min(3.2, Math.max(1.4, hgt));
    const bayLen = bal ? BAL.bay : RAIL.bay, pw = bal ? BAL.pier : RAIL.pier;
    const pier = (x: number, y: number, tx: number, ty: number) => {
      if (cut?.(x, y)) return;
      const g = gh(x, y);
      if (bal) { box(x, y, tx, ty, pw, pw, g, -0.2, H, c, cls, seed, hash); return; }
      box(x, y, tx, ty, pw, pw, g, -0.2, RAIL.cap * H, c, cls, seed, hash);
      box(x, y, tx, ty, pw + 0.1, pw + 0.1, g, RAIL.cap * H, RAIL.cap * H + 0.07, c, cls, seed, hash);
      pyramid(x, y, tx, ty, pw + 0.04, g, RAIL.cap * H + 0.07, H, c, cls, seed, hash);
    };
    for (let s = 0; s + 1 < n; s++) {
      const dx = px[s + 1] - px[s], dy = py[s + 1] - py[s], len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const tx = dx / len, ty = dy / len, bays = Math.max(1, Math.round(len / bayLen));
      for (let b = 0; b < bays; b++) {
        const f0 = b / bays, f1 = (b + 1) / bays;
        const x0 = px[s] + dx * f0, y0 = py[s] + dy * f0, x1 = px[s] + dx * f1, y1 = py[s] + dy * f1;
        pier(x0, y0, tx, ty);
        if (cut?.((x0 + x1) / 2, (y0 + y1) / 2)) continue;
        // the infill between the piers' faces
        const ax = x0 + tx * pw / 2, ay = y0 + ty * pw / 2, bx = x1 - tx * pw / 2, by = y1 - ty * pw / 2;
        const ga = gh(ax, ay), gb = gh(bx, by), span = Math.hypot(bx - ax, by - ay);
        if (span < 0.05) continue;
        if (bal) {
          const p0 = BAL.plinth * H, r0 = BAL.rail * H;
          bar(ax, ay, bx, by, ga, gb, -0.2, p0, -0.2, p0, BAL.t, c, cls, seed, hash);
          bar(ax, ay, bx, by, ga, gb, r0, H, r0, H, BAL.t - 0.02, c, cls, seed, hash);
          const k = Math.max(1, Math.round(span / BAL.every)), hb = r0 - p0;
          const rings = BAL.profile.map(([h, r]) => [h * hb, r * Math.min(1.4, Math.max(0.8, H))] as const);
          for (let i = 0; i < k; i++) {
            const f = (i + 0.5) / k, x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
            lathe(x, y, ga + (gb - ga) * f, p0, rings, c, cls, seed, hash);
          }
        } else {
          const top = RAIL.base * H;
          bar(ax, ay, bx, by, ga, gb, -0.2, top, -0.2, top, 0.28, c, cls, seed, hash);
          // the railings: a bottom rail, an arched top rail in six pieces, bars through it with spear points
          const lo = top + 0.06, endH = RAIL.ends * H, midH = RAIL.mid * H;
          const arch = (u: number) => endH + (midH - endH) * (1 - (2 * u - 1) * (2 * u - 1));
          bar(ax, ay, bx, by, ga, gb, lo, lo + 0.04, lo, lo + 0.04, 0.03, IRON, CLS.metal, seed, hash);
          for (let i = 0; i < 6; i++) {
            const u0 = i / 6, u1 = (i + 1) / 6, g0 = ga + (gb - ga) * u0, g1 = ga + (gb - ga) * u1;
            bar(ax + (bx - ax) * u0, ay + (by - ay) * u0, ax + (bx - ax) * u1, ay + (by - ay) * u1, g0, g1,
              arch(u0) - 0.04, arch(u0), arch(u1) - 0.04, arch(u1), 0.03, IRON, CLS.metal, seed, hash);
          }
          const k = Math.max(2, Math.round(span / RAIL.every));
          for (let i = 0; i < k; i++) {
            const u = (i + 0.5) / k, x = ax + (bx - ax) * u, y = ay + (by - ay) * u, g = ga + (gb - ga) * u, tipH = arch(u) + 0.08;
            box(x, y, tx, ty, 0.022, 0.022, g, lo, tipH, IRON, CLS.metal, seed, hash);
            pyramid(x, y, tx, ty, 0.05, g, tipH, tipH + 0.09, IRON, CLS.metal, seed, hash);
          }
        }
      }
      // the last pier: at the line's end (a corner's is the next segment's first)
      if (s + 2 === n) pier(px[s + 1], py[s + 1], tx, ty);
    }
    lines++;
  };

  /**
   * A metal barrier along px, py (src/gen/wallStyles.ts BARRIER): posts at both ends and evenly between, about
   * BARRIER.post apart; between them a top rail, a second rail under it and a bottom rail, following the line's points
   * and the ground; close upright bars from the bottom rail to the second. Painted steel (its finish).
   */
  const barrierLine = (px: number[], py: number[], hgt: number, c: RGB, cls: number, seed: number, hash: number): void => {
    const H = Math.min(2, Math.max(0.6, hgt)), B = BARRIER, n = px.length;
    const f0 = fin;
    fin = WALL_FINISH.paint;
    const r1 = H - B.rail, r2 = H - B.second - B.rail / 2, rb = B.bottom - B.rail / 2;
    // (each point's distance along the line)
    const at: number[] = [0];
    for (let s = 0; s + 1 < n; s++) at.push(at[s] + Math.hypot(px[s + 1] - px[s], py[s + 1] - py[s]));
    const L = at[n - 1];
    if (L < 0.1) { fin = f0; return; }
    const pointAt = (d: number): [number, number, number, number] => {
      let s = 0;
      while (s + 2 < n && at[s + 1] < d) s++;
      const len = at[s + 1] - at[s] || 1, f = Math.max(0, Math.min(1, (d - at[s]) / len));
      return [px[s] + (px[s + 1] - px[s]) * f, py[s] + (py[s + 1] - py[s]) * f, (px[s + 1] - px[s]) / len, (py[s + 1] - py[s]) / len];
    };
    // the rails, segment by segment (a gate or a forecourt that cuts the line leaves its segments out)
    for (let s = 0; s + 1 < n; s++) {
      const ax = px[s], ay = py[s], bx = px[s + 1], by = py[s + 1];
      if (at[s + 1] - at[s] < 0.02 || cut?.((ax + bx) / 2, (ay + by) / 2)) continue;
      const ga = gh(ax, ay), gb = gh(bx, by);
      bar(ax, ay, bx, by, ga, gb, r1, H, r1, H, B.rail, c, cls, seed, hash);
      bar(ax, ay, bx, by, ga, gb, r2, r2 + B.rail, r2, r2 + B.rail, B.rail, c, cls, seed, hash);
      bar(ax, ay, bx, by, ga, gb, rb, rb + B.rail, rb, rb + B.rail, B.rail, c, cls, seed, hash);
    }
    // the posts, and the upright bars between them
    const np = Math.max(1, Math.round(L / B.post)), step = L / np;
    for (let i = 0; i <= np; i++) {
      const [x, y, tx, ty] = pointAt(i * step);
      if (!cut?.(x, y)) box(x, y, tx, ty, B.postW, B.postW, gh(x, y), -0.15, H + 0.01, c, cls, seed, hash);
    }
    const k = Math.max(1, Math.round(L / B.every));
    for (let i = 0; i < k; i++) {
      const d = (i + 0.5) * (L / k), off = d % step;
      if (off < B.postW || step - off < B.postW) continue;          // (a post stands there)
      const [x, y, tx, ty] = pointAt(d);
      if (cut?.(x, y)) continue;
      // (an upright: its two broad faces only, 4 triangles; its 16 mm sides and top do not show, and a box of 10 a bar
      // made the barrier 77 triangles a metre: 118k over Alajo's, +0.4 ms from the air)
      const g = gh(x, y), nx = -ty * B.bar / 2, ny = tx * B.bar / 2, hx = tx * B.bar / 2, hy = ty * B.bar / 2;
      for (const sd of [1, -1]) {
        const ox = nx * sd, oy = ny * sd;
        quad(vert(x - hx + ox, g + rb + B.rail, -(y - hy + oy), 0, rb + B.rail, c, cls, seed, hash), vert(x + hx + ox, g + rb + B.rail, -(y + hy + oy), 0, rb + B.rail, c, cls, seed, hash),
          vert(x + hx + ox, g + r2, -(y + hy + oy), 0, r2, c, cls, seed, hash), vert(x - hx + ox, g + r2, -(y - hy + oy), 0, r2, c, cls, seed, hash), [-ty * sd, 0, -tx * sd]);
      }
    }
    fin = f0;
    lines++;
  };

  // ------------------------------------------------------------------ mesh fences (Kobina, 10 Dec 2026)
  /** a round bar, six sides, from (ax, ay, za) to (bx, by, zb) (local metres, heights absolute), `r` in radius (a
   *  fence's rail): its sides share their vertices round it, so it shades round; its ends meet posts */
  const tube = (ax: number, ay: number, za: number, bx: number, by: number, zb: number, r: number, c: RGB, cls: number, seed: number, hash: number): void => {
    const dx = bx - ax, dy = by - ay, dz = zb - za, len = Math.hypot(dx, dy, dz), hl = Math.hypot(dx, dy);
    if (len < 0.01 || hl < 1e-6) return;
    // (across it level to its left, and up out of it: t x that)
    const n1x = -dy / hl, n1y = dx / hl, tx = dx / len, ty = dy / len, tz = dz / len;
    const n2x = -tz * n1y, n2y = tz * n1x, n2z = tx * n1y - ty * n1x;
    const S = 6, A = nv;
    for (const [x0, y0, z0, u] of [[ax, ay, za, 0], [bx, by, zb, len]]) for (let k = 0; k < S; k++) {
      const t = (k / S) * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
      vert(x0 + (cs * n1x + sn * n2x) * r, z0 + sn * n2z * r, -(y0 + (cs * n1y + sn * n2y) * r), u, t * r, c, cls, seed, hash);
    }
    for (let k = 0; k < S; k++) {
      const k1 = (k + 1) % S, t = ((k + 0.5) / S) * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
      quad(A + k, A + S + k, A + S + k1, A + k1, [cs * n1x + sn * n2x, sn * n2z, -(cs * n1y + sn * n2y)]);
    }
  };
  /** a wire panel as wirePanel lays one, its uv's height from v0 at its foot to v1 at its top as given (a welded panel's
   *  uprights standing past its top and bottom wires) */
  const wireRaw = (ax: number, ay: number, za: number, bx: number, by: number, zb: number, h: number, u0: number, u1: number, v0: number, v1: number, kind: number, c: RGB): void => {
    if (!wires || plain) return;
    const rgb = c[0] * 65536 + c[1] * 256 + c[2];
    wv.push(ax, za, -ay, u0, v0, kind, rgb, bx, zb, -by, u1, v0, kind, rgb, bx, zb + h, -by, u1, v1, kind, rgb, ax, za + h, -ay, u0, v1, kind, rgb);
    widx.push(wn, wn + 1, wn + 2, wn, wn + 2, wn + 3);
    wn += 4;
  };
  /** a station of a run that follows the ground: x, y, its offset to the left (the unit normal over the cosine of half
   *  the turn at a corner, so a side keeps its width round it), the ground there, metres along */
  type St = [number, number, number, number, number, number];
  /** a line's stations: each point, mitred at a corner, and every `every` m between */
  const stationsOf = (px: number[], py: number[], every: number): St[] => {
    const xs: number[] = [], ys: number[] = [];
    for (let k = 0; k < px.length; k++) if (!xs.length || Math.hypot(px[k] - xs[xs.length - 1], py[k] - ys[ys.length - 1]) > 0.01) { xs.push(px[k]); ys.push(py[k]); }
    const n = xs.length, out: St[] = [];
    if (n < 2) return out;
    let u = 0;
    for (let k = 0; k < n; k++) {
      const ia = Math.max(0, k - 1), ib = Math.min(n - 1, k + 1);
      const l1 = k > 0 ? Math.hypot(xs[k] - xs[k - 1], ys[k] - ys[k - 1]) : 0, l2 = k + 1 < n ? Math.hypot(xs[k + 1] - xs[k], ys[k + 1] - ys[k]) : 0;
      const t1x = k > 0 ? (xs[k] - xs[ia]) / l1 : (xs[ib] - xs[k]) / l2, t1y = k > 0 ? (ys[k] - ys[ia]) / l1 : (ys[ib] - ys[k]) / l2;
      const t2x = k + 1 < n ? (xs[ib] - xs[k]) / l2 : t1x, t2y = k + 1 < n ? (ys[ib] - ys[k]) / l2 : t1y;
      let mx = -(t1y + t2y), my = t1x + t2x;
      const ml = Math.hypot(mx, my) || 1;
      mx /= ml; my /= ml;
      const cosH = Math.max(0.35, mx * -t1y + my * t1x);
      out.push([xs[k], ys[k], mx / cosH, my / cosH, gh(xs[k], ys[k]), u]);
      if (k + 1 < n) {
        const m = Math.max(1, Math.ceil(l2 / every));
        for (let i = 1; i < m; i++) {
          const f = i / m, x = xs[k] + (xs[k + 1] - xs[k]) * f, y = ys[k] + (ys[k + 1] - ys[k]) * f;
          out.push([x, y, -t2y, t2x, gh(x, y), u + l2 * f]);
        }
        u += l2;
      }
    }
    return out;
  };
  /** a straight-sided run along stations, `w` either side of its line, from h0 to h1 over the ground at each: its two
   *  faces (u along, v up), its top where `topFace`, its ends closed */
  const strip = (st: St[], w: number, h0: number, h1: number, c: RGB, cls: number, seed: number, hash: number, topFace: boolean): void => {
    if (st.length < 2) return;
    for (const sd of [1, -1]) {
      let pa = -1, pb = -1;
      for (const [x, y, mx, my, g, u] of st) {
        const X = x + mx * w * sd, Y = y + my * w * sd, a = vert(X, g + h0, -Y, u, h0, c, cls, seed, hash), b = vert(X, g + h1, -Y, u, h1, c, cls, seed, hash);
        if (pa >= 0) quad(pa, a, b, pb, [mx * sd, 0, -my * sd]);
        pa = a; pb = b;
      }
    }
    if (topFace) {
      let pl = -1, pr = -1;
      for (const [x, y, mx, my, g, u] of st) {
        const l = vert(x + mx * w, g + h1, -(y + my * w), u, w, c, cls, seed, hash), r = vert(x - mx * w, g + h1, -(y - my * w), u, -w, c, cls, seed, hash);
        if (pl >= 0) quad(pl, l, r, pr, [0, 1, 0]);
        pl = l; pr = r;
      }
    }
    const end = (s: St, tx: number, ty: number) => {
      const [x, y, mx, my, g] = s, v = (sd: number, h: number) => vert(x + mx * w * sd, g + h, -(y + my * w * sd), sd * w, h, c, cls, seed, hash);
      quad(v(1, h0), v(-1, h0), v(-1, h1), v(1, h1), [tx, 0, -ty]);
    };
    const a = st[0], b = st[1], y = st[st.length - 2], z = st[st.length - 1];
    end(a, a[0] - b[0], a[1] - b[1]);
    end(z, z[0] - y[0], z[1] - y[1]);
  };
  /** a line's runs between the stretches `cut` takes out (a forecourt's mouth): each a list of points, its segments
   *  split evenly into pieces at most `every` m long (a fence's bays), so the cut takes bays, not whole segments */
  const uncut = (px0: number[], py0: number[], every: number): [number[], number[]][] => {
    const px: number[] = [px0[0]], py: number[] = [py0[0]];
    for (let s = 0; s + 1 < px0.length; s++) {
      const m = Math.max(1, Math.ceil(Math.hypot(px0[s + 1] - px0[s], py0[s + 1] - py0[s]) / every - 0.05));
      for (let i = 1; i <= m; i++) { px.push(px0[s] + (px0[s + 1] - px0[s]) * (i / m)); py.push(py0[s] + (py0[s + 1] - py0[s]) * (i / m)); }
    }
    if (!cut) return [[px, py]];
    const out: [number[], number[]][] = [];
    let rx = [px[0]], ry = [py[0]];
    for (let s = 0; s + 1 < px.length; s++) {
      if (cut((px[s] + px[s + 1]) / 2, (py[s] + py[s + 1]) / 2)) { if (rx.length > 1) out.push([rx, ry]); rx = [px[s + 1]]; ry = [py[s + 1]]; continue; }
      rx.push(px[s + 1]); ry.push(py[s + 1]);
    }
    if (rx.length > 1) out.push([rx, ry]);
    return out;
  };
  /** where a fence's posts stand: each point of its line (an end or a corner the heavier, `end`), and evenly between at
   *  about `every` m; with the line's direction there and its distance along */
  const postsOf = (px: number[], py: number[], every: number): { x: number; y: number; tx: number; ty: number; end: boolean }[] => {
    const out: { x: number; y: number; tx: number; ty: number; end: boolean }[] = [], n = px.length;
    for (let s = 0; s + 1 < n; s++) {
      const len = Math.hypot(px[s + 1] - px[s], py[s + 1] - py[s]);
      if (len < 0.02) continue;
      const tx = (px[s + 1] - px[s]) / len, ty = (py[s + 1] - py[s]) / len, k = Math.max(1, Math.round(len / every));
      for (let i = out.length ? 1 : 0; i <= k; i++) {
        // (a corner's post where the next segment turns off this one by more than 10 degrees)
        const last = i === k, nxt = last && s + 2 < n ? Math.hypot(px[s + 2] - px[s + 1], py[s + 2] - py[s + 1]) : 0;
        const turn = last && nxt > 0.02 ? (tx * (px[s + 2] - px[s + 1]) + ty * (py[s + 2] - py[s + 1])) / nxt < 0.985 : false;
        out.push({ x: px[s] + (px[s + 1] - px[s]) * (i / k), y: py[s] + (py[s + 1] - py[s]) * (i / k), tx, ty, end: (s === 0 && i === 0) || (last && s + 2 >= n) || turn });
      }
    }
    return out;
  };

  /** the chain-link fence (src/gen/wallStyles.ts CHAIN; Kobina's picture of one round a court): round black posts at its
   *  ends and corners (heavier) and every 3 m or so between, each capped; a top rail and a mid rail post to post; the
   *  chain-link from just over the ground to the top rail, a panel a bay, so it follows the ground post to post. Its
   *  panels as collision whatever is drawn */
  const chainLine = (px0: number[], py0: number[], hgt: number, c: RGB, cls: number, seed: number, hash: number): void => {
    const H = Math.min(4, Math.max(0.9, hgt)), C = CHAIN, f0 = fin, wireRGB = srgbOf(c);
    fin = WALL_FINISH.paint;
    const top = H - C.rail, mid = H * C.mid;
    for (const [px, py] of uncut(px0, py0, C.post)) {
      const posts = postsOf(px, py, C.post);
      let u = 0;
      for (let i = 0; i + 1 < posts.length; i++) {
        const a = posts[i], b = posts[i + 1], ga = gh(a.x, a.y), gb = gh(b.x, b.y), len = Math.hypot(b.x - a.x, b.y - a.y);
        tube(a.x, a.y, ga + top, b.x, b.y, gb + top, C.rail, c, cls, seed, hash);
        tube(a.x, a.y, ga + mid, b.x, b.y, gb + mid, C.rail, c, cls, seed, hash);
        wirePanel(a.x, a.y, ga + C.foot, b.x, b.y, gb + C.foot, top - C.foot, u, u + len, WIRE.chain, wireRGB);
        fcol.push(a.x, a.y, ga, b.x, b.y, gb, H, MAT.chain);
        u += len;
      }
      for (const p of posts) {
        const r = p.end ? C.endR : C.postR, t = H + 0.17;
        lathe(p.x, p.y, gh(p.x, p.y), -0.15, [[0, r], [t, r], [t + 0.004, r * 1.25], [t + 0.03, r * 1.15], [t + 0.045, 0.003]], c, cls, seed, hash);
      }
    }
    fin = f0;
    lines++;
  };

  /** the welded mesh fence (src/gen/wallStyles.ts WELDED; Kobina's second picture): twin-wire panels a bay each on the
   *  posts' left face (looking from its first point), square posts at its ends, corners and about every 2.5 m, black
   *  clamps holding the panels; on a low brick wall under a precast coping where `plinth` (m) says, its posts on base
   *  plates there. Its height (`hgt`, over the ground) is the panels' top, their wires in whole 200 mm rows */
  const weldedLine = (px0: number[], py0: number[], hgt: number, c: RGB, cls: number, seed: number, hash: number, plinth: number): void => {
    const W = WELDED, f0 = fin, BLACK: RGB = [3, 3, 3], BRICK: RGB = [84, 20, 11], COPING: RGB = [116, 113, 102];
    const p = plinth > 0.05 ? Math.min(PLINTH_RANGE[1], Math.max(PLINTH_RANGE[0], plinth)) : 0, wireRGB = srgbOf(c);
    const base = p > 0 ? p + W.copingT : 0, foot = base + W.foot;
    const rows = Math.max(2, Math.round((Math.min(4, Math.max(0.6, hgt)) - foot - 2 * W.tips) / 0.2)), ph = rows * 0.2 + 2 * W.tips;
    for (const [px, py] of uncut(px0, py0, W.panel)) {
      // (the low wall, one brick thick, and its coping over it, both following the ground)
      if (p > 0) {
        const st = stationsOf(px, py, 2);
        fin = WALL_FINISH.brick;
        strip(st, W.brick / 2, -0.12, p, BRICK, cls, seed, hash, false);
        // (the roofs' class would shade its top as a roof: a wall's, with the precast finish)
        fin = WALL_FINISH.precast;
        strip(st, W.coping / 2, p, base, COPING, cls, seed, hash, true);
      }
      fin = WALL_FINISH.paint;
      const posts = postsOf(px, py, W.panel), off = W.post / 2 + 0.004;
      let u = 0;
      for (let i = 0; i + 1 < posts.length; i++) {
        const a = posts[i], b = posts[i + 1], ga = gh(a.x, a.y), gb = gh(b.x, b.y), len = Math.hypot(b.x - a.x, b.y - a.y);
        const nx = -a.ty * off, ny = a.tx * off;
        wireRaw(a.x + nx, a.y + ny, ga + foot, b.x + nx, b.y + ny, gb + foot, ph, u, u + len, -W.tips, rows * 0.2 + W.tips, WIRE.panel, wireRGB);
        fcol.push(a.x, a.y, ga + base, b.x, b.y, gb + base, W.foot + ph, MAT.welded);
        u += len;
      }
      const clamps = Math.max(2, Math.round(ph / W.clampEvery));
      for (const q of posts) {
        const g = gh(q.x, q.y), cx = -q.ty * (W.post / 2 + W.clamp[1] / 2), cy = q.tx * (W.post / 2 + W.clamp[1] / 2);
        box(q.x, q.y, q.tx, q.ty, W.post, W.post, g, p > 0 ? base - 0.01 : -0.3, foot + ph + 0.02, c, cls, seed, hash);
        if (p > 0) box(q.x, q.y, q.tx, q.ty, W.plate, W.plate, g, base, base + 0.008, c, cls, seed, hash);
        for (let j = 0; j < clamps; j++) {
          const hc = foot + W.tips + (rows * 0.2) * (j + 0.5) / clamps;
          box(q.x + cx, q.y + cy, q.tx, q.ty, W.clamp[0], W.clamp[1], g, hc - W.clamp[2] / 2, hc + W.clamp[2] / 2, BLACK, cls, seed, hash);
        }
      }
    }
    fin = f0;
    lines++;
  };

  // ------------------------------------------------------------------ crash damage (src/gen/wallDamage.ts)
  type Dm = { s: number; x: number; y: number; tx: number; ty: number; h: number; level: number; kJ: number; side: number; seed: number; serial: number };
  /** the damage records of `what` (0 walls, 1 jersey units) on a line: each one's distance along it, the point and the
   *  direction there, its height over the ground, which side was struck (1: the left of the line) */
  const damageOn = (px: number[], py: number[], what: number): Dm[] => {
    const out: Dm[] = [];
    for (let k = 0; k + DMG_REC - 1 < damage.length; k += DMG_REC) {
      if (damage[k + 6] !== what) continue;
      const x = damage[k], y = damage[k + 1];
      let best = what ? 0.75 : 0.6, hit: Dm | null = null, run = 0;
      for (let s = 0; s + 1 < px.length; s++) {
        const ex = px[s + 1] - px[s], ey = py[s + 1] - py[s], el = Math.hypot(ex, ey);
        if (el < 1e-3) continue;
        const f = Math.min(1, Math.max(0, ((x - px[s]) * ex + (y - py[s]) * ey) / (el * el)));
        const qx = px[s] + ex * f, qy = py[s] + ey * f, dd = Math.hypot(x - qx, y - qy);
        if (dd < best) {
          best = dd;
          const tx = ex / el, ty = ey / el;
          // (pushed towards the left of the line: struck on its right)
          const side = damage[k + 3] * -ty + damage[k + 4] * tx > 0 ? -1 : 1;
          hit = { s: run + el * f, x: qx, y: qy, tx, ty, h: Math.max(0.15, damage[k + 2] - gh(qx, qy)), level: damage[k + 5], kJ: damage[k + 7], side, seed: seedOf(x, y), serial: damage[k + 8] };
        }
        run += el;
      }
      if (hit) out.push(hit);
    }
    return out;
  };
  /** the point, direction and ground at `s` along a line */
  const pointAt = (px: number[], py: number[], s: number): [number, number, number, number] => {
    let run = 0;
    for (let k = 0; k + 1 < px.length; k++) {
      const ex = px[k + 1] - px[k], ey = py[k + 1] - py[k], el = Math.hypot(ex, ey);
      if (run + el >= s || k + 2 === px.length) { const f = el > 1e-6 ? Math.min(1, Math.max(0, (s - run) / el)) : 0; return [px[k] + ex * f, py[k] + ey * f, ex / (el || 1), ey / (el || 1)]; }
      run += el;
    }
    return [px[0], py[0], 1, 0];
  };
  /** a crack's lines on one face (`side`: 1 the left) of a wall, `off` out from its line; none over blocks gone */
  const crackOn = (px: number[], py: number[], d: Dm, off: number, side: number, gone: readonly { d: Dm; cs: Course[] }[]): void => {
    const size = (d.level >= 2 ? 0.8 : 0.4) + Math.min(1.2, d.kJ / 25);
    const [cx, cy, tx, ty] = pointAt(px, py, d.s), nx = -ty * side, ny = tx * side;
    const g0 = gh(cx, cy);
    const inGap = (u: number, v: number) => gone.some((q) => q.cs.some((k) => d.s + u > q.d.s + k.a && d.s + u < q.d.s + k.b && v > k.v0 && v < k.v1));
    const f0 = fin;
    fin = 0;
    for (const line of crackLines(d.seed + (side > 0 ? 0 : 7), size)) {
      for (let k = 0; k + 5 < line.length; k += 3) {
        const u0 = line[k], v0 = line[k + 1] + d.h, w0 = line[k + 2], u1 = line[k + 3], v1 = line[k + 4] + d.h, w1 = line[k + 5];
        if (v0 < 0.02 || v1 < 0.02 || inGap((u0 + u1) / 2, (v0 + v1) / 2)) continue;
        const su = u1 - u0, sv = v1 - v0, sl = Math.hypot(su, sv) || 1, pu = -sv / sl, pv = su / sl;
        const P = (u: number, v: number) => vert(cx + tx * u + nx * off, g0 + v, -(cy + ty * u + ny * off), d.s + u, v, CRACK, CLS.fence, 0, 0);
        quad(P(u0 + pu * w0, v0 + pv * w0), P(u1 + pu * w1, v1 + pv * w1), P(u1 - pu * w1, v1 - pv * w1), P(u0 - pu * w0, v0 - pv * w0), [nx, 0, -ny]);
      }
    }
    fin = f0;
  };
  /** the rubble of a breach: blocks on the ground in the gap and spilled the way the car went */
  const rubbleAt = (d: Dm, half: number, block: [number, number], c: RGB, cls: number, seed: number, hash: number): void => {
    const push = (damage.length && 1) * (d.side > 0 ? -1 : 1), nx = -d.ty * push, ny = d.tx * push;
    const col: RGB = [Math.round(c[0] * 0.5 + BROKEN[0] * 0.5), Math.round(c[1] * 0.5 + BROKEN[1] * 0.5), Math.round(c[2] * 0.5 + BROKEN[2] * 0.5)];
    const f0 = fin;
    fin = WALL_FINISH.rough;
    for (const b of rubble(d.seed, half, d.kJ, block)) {
      const x = d.x + d.tx * b.u + nx * b.w, y = d.y + d.ty * b.u + ny * b.w, ct = Math.cos(b.turn), st = Math.sin(b.turn);
      box(x, y, d.tx * ct - d.ty * st, d.ty * ct + d.tx * st, b.l, b.d, gh(x, y), -0.03, b.h * 0.7, b.turn > 1.5 ? BROKEN : col, cls, seed, hash);
    }
    fin = f0;
  };
  /** a record drawn by its fracture: the record, its fracture as placed, where its span runs along the line (s0 to s1)
   *  from (ax, ay) along (tx, ty), its struck side (+z of the solid: 1 the line's left) */
  type Span = { d: Dm; f: Fractured; pl: Placed; seg: number; s0: number; s1: number; ax: number; ay: number; tx: number; ty: number; side: number };
  /** each record's room either side along its line: what it wants, but where two neighbours' spans would overlap, each
   *  only to halfway between them (spans never overlap: each draws the solid whole but for its own break, so two over
   *  each other filled each other's holes; a record with no neighbour that close keeps its span as it was) */
  const roomsOf = (all: readonly Dm[], make: (d: Dm, room: [number, number]) => Placed): Map<Dm, [number, number]> => {
    const out = new Map<Dm, [number, number]>();
    if (all.length < 2) return out;
    const by = [...all].sort((p, q) => p.s - q.s), want = by.map((d) => { const p = make(d, [Infinity, Infinity]); return [p.at, p.len - p.at]; });
    for (const d of by) out.set(d, [Infinity, Infinity]);
    for (let i = 0; i + 1 < by.length; i++) {
      const a = by[i], b = by[i + 1];
      if (a.s + want[i][1] <= b.s - want[i + 1][0]) continue;
      const mid = (b.s - a.s) / 2;
      out.get(a)![1] = Math.min(out.get(a)![1], mid);
      out.get(b)![0] = Math.min(out.get(b)![0], mid);
    }
    return out;
  };
  /** the blow's span on its segment of the line (as much as the segment has either side, and no more than `lim`, from
   *  roomsOf), fractured (cached), or null where the segment is too short to hold one (the record is drawn the old way;
   *  every record, for the plain walls) */
  const spanOf = (px: number[], py: number[], at: number[], d: Dm, lim: [number, number] | undefined, make: (room: [number, number]) => Placed, tag: string): Span | null => {
    if (plain) return null;
    const before = lim?.[0] ?? Infinity, after = lim?.[1] ?? Infinity;
    for (let s = 0; s + 1 < px.length; s++) {
      const el = at[s + 1] - at[s];
      if (d.s < at[s] - 1e-6 || d.s > at[s + 1] + 1e-6 || el < 0.6) continue;
      const tx = (px[s + 1] - px[s]) / el, ty = (py[s + 1] - py[s]) / el;
      const pl = make([Math.max(0, Math.min(d.s - at[s], before) - 0.02), Math.max(0, Math.min(at[s + 1] - d.s, after) - 0.02)]);
      if (pl.len < 0.6) return null;
      // (its pieces only in the chunk the blow was in, and only while the page wants them)
      const pieces = want.has(d.serial) && Math.abs(d.x - ox) <= size / 2 && Math.abs(d.y - oy) <= size / 2;
      pl.spec.pieces = pieces;
      const f = fractured(`${tag}|${d.serial}|${d.level}|${d.kJ.toFixed(1)}|${pl.len.toFixed(3)}|${pl.at.toFixed(3)}|${pieces ? 1 : 0}`, () => fracture(pl.spec));
      const s0 = d.s - pl.at;
      return { d, f, pl, seg: s, s0, s1: s0 + pl.len, ax: px[s] + tx * (s0 - at[s]), ay: py[s] + ty * (s0 - at[s]), tx, ty, side: d.side };
    }
    return null;
  };
  /** a crack strip's vertex: the wall's own (its colour and finish), but aWall carries the crack's half width (0.02 mm
   *  steps), which side of the strip it is (0, 255) and the crack flag (the finish + 8: src/render/materials.ts) */
  const vertCrack = (x: number, y: number, z: number, u: number, v: number, c: RGB, cls: number, seed: number, hash: number, w: number, side: number): number => {
    pos.push(x, y, z); uv.push(u, v); col.push(c[0], c[1], c[2]); sty.push(cls, TYP.hut, 1, seed);
    wal.push(Math.min(255, Math.max(1, Math.round(w / 0.00002))), side ? 255 : 0, hash, fin + 8);
    return nv++;
  };
  /** A span's fracture drawn: what stays of it (its own faces in the wall's colour and finish, its broken ones the
   *  inside's, rough), the cracks on its faces (`faces`: the solid's z of each face at a height, +z the struck side), and
   *  its pieces (once, where asked). `foot`: how far under the ground its solid's y = 0 is. */
  const spanMesh = (sp: Span, faces: ((v: number) => number)[], c: RGB, cls: number, seed: number, hash: number, what: number): void => {
    const { f, pl, ax, ay, tx, ty, side } = sp, L = pl.len, foot = pl.foot;
    const nx = -ty * side, ny = tx * side;
    const g0 = gh(ax, ay), g1 = gh(ax + tx * L, ay + ty * L);
    // (the solid's frame to the world's: x along the line, z to the struck side, y up from its foot; three.js axes)
    const X = (x: number, z: number) => ax + tx * x + nx * z, Y = (x: number, z: number) => ay + ty * x + ny * z, H = (x: number, y: number) => g0 + (g1 - g0) * (x / L) + y - foot;
    // (the frame turns the solid inside out on the line's left: then each triangle is wound the other way)
    const flip = side > 0;
    // (the inside is the block or the concrete, mid grey whatever the face was painted; the walls' bytes are linear, so
    // sandcrete's grey is about 70 and fresh concrete's lighter grey about 100: 130 and then 90 read as white in the sun)
    const inner: RGB = what === 0 ? [100, 97, 90] : [72, 70, 65];
    const f0 = fin;
    if (f.rest) {
      const b = f.rest, P = b.positions, n = P.length / 3, base = nv, brk = new Uint8Array(n);
      for (let k = b.outer; k < b.indices.length; k++) brk[b.indices[k]] = 1;
      for (let i = 0; i < n; i++) {
        const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
        fin = brk[i] ? WALL_FINISH.rough : f0;
        // (a broken face's u runs across the wall too, so the rough finish's grain is not drawn out along it)
        vert(X(x, z), H(x, y), -Y(x, z), sp.s0 + x + (brk[i] ? z * 0.7 : 0), y - foot, brk[i] ? inner : c, cls, seed, hash);
      }
      const I = b.indices;
      for (let k = 0; k < I.length; k += 3) idx.push(base + I[k], base + I[k + (flip ? 2 : 1)], base + I[k + (flip ? 1 : 2)]);
    }
    fin = f0;
    // the cracks on what stays
    if (f.lines.length) {
      const st = crackStrips(f.lines, CRACK_QUADS);
      for (const zAt of faces) {
        const base = nv, n = st.side.length;
        for (let i = 0; i < n; i++) {
          const u = st.uv[2 * i], v = st.uv[2 * i + 1], z = zAt(v);
          vertCrack(X(u, z), H(u, v), -Y(u, z), sp.s0 + u, v - foot, c, cls, seed, hash, st.half[i], st.side[i]);
        }
        const sg = zAt(1) > 0 ? 1 : -1, out: [number, number, number] = [nx * sg, 0, -ny * sg];
        for (let k = 0; k < st.index.length; k += 3) tri(base + st.index[k], base + st.index[k + 1], base + st.index[k + 2], out);
      }
    }
    // its pieces, once
    if (sp.pl.spec.pieces && (f.bodies.length || f.rubble.length)) {
      // (laid out as the physics takes them, so the page only fills in each one's slot, velocity and spin:
      // src/destruct/pieces.ts; its meshes' colours here too, so the page only copies them into its batch)
      const bod: number[] = [], P: number[] = [], N: number[] = [], C: number[] = [], I: number[] = [], A: number[] = [];
      // (a vector of the solid's frame in three.js axes)
      const vx = (x: number, z: number) => tx * x + nx * z, vz = (x: number, z: number) => -(ty * x + ny * z);
      for (const b of f.bodies) {
        const [cx, cy, cz] = b.c;
        bod.push(0, b.mass, X(cx, cz), Y(cx, cz), H(cx, cy), 0, 0, 0, 0, 0, 0, b.mesh.hulls.length);
        for (const h of b.mesh.hulls) { bod.push(h.length / 3); for (let k = 0; k < h.length; k += 3) bod.push(vx(h[k], h[k + 2]), h[k + 1], vz(h[k], h[k + 2])); }
        const v0 = P.length / 3, i0 = I.length, M = b.mesh, brk = new Uint8Array(M.positions.length / 3);
        for (let k = M.outer; k < M.indices.length; k++) brk[M.indices[k]] = 1;
        for (let k = 0; k < M.positions.length; k += 3) {
          P.push(vx(M.positions[k], M.positions[k + 2]), M.positions[k + 1], vz(M.positions[k], M.positions[k + 2]));
          N.push(vx(M.normals[k], M.normals[k + 2]), M.normals[k + 1], vz(M.normals[k], M.normals[k + 2]));
          C.push(...(brk[k / 3] ? inner : c));
        }
        for (let k = 0; k < M.indices.length; k += 3) I.push(M.indices[k], M.indices[k + (flip ? 2 : 1)], M.indices[k + (flip ? 1 : 2)]);
        A.push(v0, i0, M.indices.length, M.outer);
      }
      const rub: number[] = [], R = f.rubble, turn = Math.atan2(ty, tx), density = what === 1 ? 1500 : 2300;
      for (let k = 0; k + 5 < R.length; k += 6) {
        rub.push(what, Math.max(0.3, 8 * R[k + 3] * R[k + 4] * R[k + 5] * density), X(R[k], R[k + 2]), Y(R[k], R[k + 2]), H(R[k], R[k + 1]),
          0, 0, 0, 0, 0, 0, R[k + 3], R[k + 4], R[k + 5], turn);
      }
      fractureOut.push({ serial: sp.d.serial, what, bodies: Float32Array.from(bod), pos: Float32Array.from(P), nrm: Float32Array.from(N),
        col: Uint8Array.from(C), idx: Uint32Array.from(I), at: Uint32Array.from(A), rubble: Float32Array.from(rub) });
    }
  };
  /** the pieces made in this chunk (FracturePieces each) */
  const fractureOut: FracturePieces[] = [];

  /** a piece of plain wall (from a to b, u0 to u1 along its line, `t` thick) with the blocks of `gone` taken out: row by
   *  row between the courses' heights, each row's faces over what is left of it, the broken ends of what is left, and
   *  the broken tops and undersides where a course above or below goes further */
  const damagedPiece = (ax: number, ay: number, bx: number, by: number, ga: number, gb: number, u0: number, u1: number, nx: number, ny: number, t: number, hgt: number,
    gone: readonly { d: Dm; cs: Course[] }[], c: RGB, cls: number, seed: number, hash: number, spikes = false): void => {
    const tx = (bx - ax) / Math.max(1e-6, u1 - u0), ty = (by - ay) / Math.max(1e-6, u1 - u0);
    const vs = [-0.2, hgt];
    for (const g of gone) for (const k of g.cs) if (g.d.s + k.b > u0 && g.d.s + k.a < u1) vs.push(Math.max(-0.2, Math.min(hgt, k.v0)), Math.max(-0.2, Math.min(hgt, k.v1)));
    const rows = [...new Set(vs.map((v) => Math.round(v * 1000) / 1000))].sort((p, q) => p - q);
    // what is left of the piece in a row: [u0, u1] less the spans gone over the row's middle
    const left = (vm: number): [number, number][] => {
      const cut: [number, number][] = [];
      for (const g of gone) for (const k of g.cs) if (vm > k.v0 && vm < k.v1) cut.push([g.d.s + k.a, g.d.s + k.b]);
      cut.sort((p, q) => p[0] - q[0]);
      const out: [number, number][] = [];
      let at = u0;
      for (const [a, b] of cut) { if (a > at) out.push([at, Math.min(a, u1)]); at = Math.max(at, b); if (at >= u1) break; }
      if (at < u1) out.push([at, u1]);
      return out.filter(([a, b]) => b - a > 0.01);
    };
    const P = (u: number, v: number, o: number, col: RGB): number => {
      const f = (u - u0) / Math.max(1e-6, u1 - u0), x = ax + tx * (u - u0) + nx * o, y = ay + ty * (u - u0) + ny * o, g = ga + (gb - ga) * f;
      return vert(x, g + v, -y, u, v, col, cls, seed, hash);
    };
    const f0 = fin, h = t / 2;
    for (let r = 0; r + 1 < rows.length; r++) {
      const v0 = rows[r], v1 = rows[r + 1];
      if (v1 - v0 < 0.005) continue;
      const keep = left((v0 + v1) / 2);
      for (const [p, q] of keep) {
        fin = f0;
        quad(P(p, v0, h, c), P(q, v0, h, c), P(q, v1, h, c), P(p, v1, h, c), [nx, 0, -ny]);
        quad(P(q, v0, -h, c), P(p, v0, -h, c), P(p, v1, -h, c), P(q, v1, -h, c), [-nx, 0, ny]);
        if (v1 >= hgt - 1e-3) {
          quad(P(p, v1, h, c), P(q, v1, h, c), P(q, v1, -h, c), P(p, v1, -h, c), [0, 1, 0]);
          // (its spikes over what is left of its top, none across a gap)
          if (spikes) {
            const fp = (p - u0) / Math.max(1e-6, u1 - u0), fq = (q - u0) / Math.max(1e-6, u1 - u0);
            spk.push(ax + tx * (p - u0), ay + ty * (p - u0), ga + (gb - ga) * fp + hgt, ax + tx * (q - u0), ay + ty * (q - u0), ga + (gb - ga) * fq + hgt, seed);
          }
        }
        // (its broken ends, where blocks went beside it)
        fin = WALL_FINISH.rough;
        if (p > u0 + 1e-3) quad(P(p, v0, -h, BROKEN), P(p, v0, h, BROKEN), P(p, v1, h, BROKEN), P(p, v1, -h, BROKEN), [-tx, 0, ty]);
        if (q < u1 - 1e-3) quad(P(q, v0, h, BROKEN), P(q, v0, -h, BROKEN), P(q, v1, -h, BROKEN), P(q, v1, h, BROKEN), [tx, 0, -ty]);
      }
      // (between this row and the next: the broken top of what is left here under a gap, the underside of what is left
      // there over one)
      if (r + 2 < rows.length) {
        const up = left((rows[r + 1] + rows[r + 2]) / 2);
        const minus = (A: [number, number][], B: [number, number][]) => A.flatMap(([a, b]) => {
          let parts: [number, number][] = [[a, b]];
          for (const [c0, c1] of B) parts = parts.flatMap(([x0, x1]) => (c1 <= x0 || c0 >= x1 ? [[x0, x1]] : [[x0, Math.max(x0, c0)], [Math.min(x1, c1), x1]]).filter(([y0, y1]) => y1 - y0 > 0.01) as [number, number][]);
          return parts;
        });
        fin = WALL_FINISH.rough;
        for (const [p, q] of minus(keep, up)) quad(P(p, v1, h, BROKEN), P(q, v1, h, BROKEN), P(q, v1, -h, BROKEN), P(p, v1, -h, BROKEN), [0, 1, 0]);
        for (const [p, q] of minus(up, keep)) quad(P(p, v1, -h, BROKEN), P(q, v1, -h, BROKEN), P(q, v1, h, BROKEN), P(p, v1, h, BROKEN), [0, -1, 0]);
      }
    }
    fin = f0;
  };
  /** the breaches of the line being built now, where its piers are left out */
  let gapsNow: { x: number; y: number; r: number }[] = NO_GAPS;

  let lines = 0;
  /**
   * A wall along px, py: its material, height (m), colour and surface class, its look's seed, and its options
   * (src/gen/wallStyles.ts WallOpts): piers (where its type takes them) at both ends, at sharp corners and evenly
   * between at its spacing; spikes along its top (runs for src/render/wallSpikes.ts).
   */
  const wallLine = (px: number[], py: number[], mat: number, hgt: number, c: RGB, cls: number, seed: number, hash: number, o: WallOpts, whole = false): void => {
    // damaged by a crash (src/gen/wallDamage.ts): a sheet, a hoarding, a railing or the staggered panels broken through
    // are gone over the gap (cleanly); a plain wall is drawn with its damage below
    const dm = !whole && damage.length && mat !== MAT.median && mat !== MAT.guardrail ? damageOn(px, py, 0) : NONE;
    if (dm.length && (mat === MAT.balustrade || mat === MAT.railing || mat === MAT.barrier || mat === MAT.chain || mat === MAT.welded || mat === MAT.staggered || mat === MAT.sheet || mat === MAT.hoarding)) {
      const gaps = dm.filter((d) => d.level >= 3).map((d) => ({ x: d.x, y: d.y, tx: d.tx, ty: d.ty, hw: breachHalf(d.kJ) }));
      for (const pc of gaps.length ? cutLine(px, py, gaps) : [[px, py]]) wallLine(pc[0], pc[1], mat, hgt, c, cls, seed, hash, o, true);
      return;
    }
    if (mat === MAT.balustrade || mat === MAT.railing) { pierLine(px, py, mat, hgt, c, cls, seed, hash); return; }
    if (mat === MAT.barrier) { barrierLine(px, py, hgt, c, cls, seed, hash); return; }
    if (mat === MAT.chain) { chainLine(px, py, hgt, c, cls, seed, hash); return; }
    if (mat === MAT.welded) { weldedLine(px, py, hgt, c, cls, seed, hash, o.plinth); return; }
    if (mat === MAT.median) { medianLine(px, py, hgt, c, cls, seed, hash, o); return; }
    if (mat === MAT.guardrail) { guardLine(px, py, hgt, c, cls, seed, hash, o.faces); return; }
    if (mat === MAT.staggered) { staggered(px, py, hgt, c, cls, seed, hash, o); return; }
    const old = mat === MAT.old;
    fin = old ? WALL_FINISH.old : 0;
    finH = old ? Math.min(255, Math.round(hgt * 20)) : 0;
    const n = px.length;
    const t = mat === MAT.sheet ? 0.08 : mat === MAT.hoarding ? 0.06 : 0.2;
    // (the blocks a crash took out, course by course, along this line: holes and breaches)
    const block: [number, number] = mat === MAT.panel ? [0.6, 1.2] : [0.225, 0.45];
    // (each point's distance along the line, as damageOn measures it)
    const A: number[] = [0];
    for (let k = 0; k + 1 < n; k++) { const el = Math.hypot(px[k + 1] - px[k], py[k + 1] - py[k]); A.push(A[k] + (el < 1e-3 ? 0 : el)); }
    // the records drawn by their fracture (src/destruct), each over its span of the line; the rest the old way
    const wallAt = (d: Dm, room: [number, number]) => wallFracture({ level: d.level, kJ: d.kJ, h: d.h, seed: d.seed }, hgt, t, mat === MAT.panel ? null : [block[1], block[0]], fLook, room);
    const rooms = !plain && dm.length > 1 ? roomsOf(dm, wallAt) : null;
    const fx = dm.length ? dm.map((d) => spanOf(px, py, A, d, rooms?.get(d), (room) => wallAt(d, room), `w${mat}|${hgt.toFixed(2)}|${t}`)).filter((f): f is Span => !!f) : NO_SPANS;
    const oldWay = fx.length ? dm.filter((d) => !fx.some((f) => f.d === d)) : dm;
    const gone = oldWay.length ? oldWay.filter((d) => d.level >= 2).map((d) => ({ d, cs: courses(d.seed, d.level, d.kJ, d.h, hgt, breachHalf(d.kJ), block) })) : NO_GONE;
    gapsNow = [...oldWay.filter((d) => d.level >= 3).map((d) => ({ x: d.x, y: d.y, r: breachHalf(d.kJ) + 0.6 })),
      ...fx.filter((f) => f.f.rest).map((f) => ({ x: f.ax + f.tx * f.pl.len / 2, y: f.ay + f.ty * f.pl.len / 2, r: f.pl.len / 2 + 0.3 }))];
    /** a piece of the plain wall: its two faces and its top (and its spikes) */
    const plainPiece = (ax: number, ay: number, bx: number, by: number, ga: number, gb: number, u0: number, u1: number, nx: number, ny: number): void => {
      const ha = hgt, hb = hgt;
      const L = (x: number, y: number, sgn: number) => [x + nx * t / 2 * sgn, y + ny * t / 2 * sgn];
      const [alx, aly] = L(ax, ay, 1), [blx, bly] = L(bx, by, 1), [arx, ary] = L(ax, ay, -1), [brx, bry] = L(bx, by, -1);
      // left face, right face, top
      quad(vert(alx, ga - 0.2, -aly, u0, -0.2, c, cls, seed, hash), vert(blx, gb - 0.2, -bly, u1, -0.2, c, cls, seed, hash),
        vert(blx, gb + hb, -bly, u1, hb, c, cls, seed, hash), vert(alx, ga + ha, -aly, u0, ha, c, cls, seed, hash), [nx, 0, -ny]);
      quad(vert(brx, gb - 0.2, -bry, u1, -0.2, c, cls, seed, hash), vert(arx, ga - 0.2, -ary, u0, -0.2, c, cls, seed, hash),
        vert(arx, ga + ha, -ary, u0, ha, c, cls, seed, hash), vert(brx, gb + hb, -bry, u1, hb, c, cls, seed, hash), [-nx, 0, ny]);
      quad(vert(alx, ga + ha, -aly, u0, ha, c, cls, seed, hash), vert(blx, gb + hb, -bly, u1, hb, c, cls, seed, hash),
        vert(brx, gb + hb, -bry, u1, hb, c, cls, seed, hash), vert(arx, ga + ha, -ary, u0, ha, c, cls, seed, hash), [0, 1, 0]);
      // spikes set along its top (picture 8)
      if (o.spikes) spk.push(ax, ay, ga + hgt, bx, by, gb + hgt, seed);
    };
    for (let s = 0; s + 1 < n; s++) {
      const dx = px[s + 1] - px[s], dy = py[s + 1] - py[s];
      const len = Math.hypot(dx, dy);
      const run = A[s];
      if (len < 0.05) continue;
      const tx = dx / len, ty = dy / len, nx = -ty, ny = tx;
      // a piece every 8 m, so the wall follows the ground; one piece where the ground under the segment is a straight line
      // (most of Accra), which draws the same wall with a fraction of the triangles
      let pieces = Math.max(1, Math.ceil(len / 8));
      if (pieces > 1) {
        const g0 = gh(px[s], py[s]), g1 = gh(px[s + 1], py[s + 1]);
        let straight = true;
        for (let pc = 1; pc < pieces && straight; pc++) {
          const f = pc / pieces;
          straight = Math.abs(gh(px[s] + dx * f, py[s] + dy * f) - (g0 + (g1 - g0) * f)) < 0.05;
        }
        if (straight) pieces = 1;
      }
      for (let pc = 0; pc < pieces; pc++) {
        const f0 = pc / pieces, f1 = (pc + 1) / pieces;
        let ax = px[s] + dx * f0, ay = py[s] + dy * f0, bx = px[s] + dx * f1, by = py[s] + dy * f1;
        if (pc === 0 && s > 0) { ax -= tx * t / 2; ay -= ty * t / 2; }
        if (pc === pieces - 1 && s + 2 < n) { bx += tx * t / 2; by += ty * t / 2; }
        if (cut?.((ax + bx) / 2, (ay + by) / 2)) continue;
        const ga = gh(ax, ay), gb = gh(bx, by);
        const u0 = run + len * f0, u1 = run + len * f1;
        // (a piece a crash took blocks out of: drawn course by course round them)
        if (gone.length && gone.some((g) => g.cs.some((k) => g.d.s + k.b > u0 && g.d.s + k.a < u1))) {
          damagedPiece(ax, ay, bx, by, ga, gb, u0, u1, nx, ny, t, hgt, gone, c, cls, seed, hash, o.spikes);
          continue;
        }
        // (a piece a fractured span runs into: the plain wall either side of it; the span is drawn below)
        const spans = fx.length ? fx.filter((f) => f.f.rest && f.seg === s && f.s0 < u1 && f.s1 > u0).sort((p, q) => p.s0 - q.s0) : NO_SPANS;
        if (spans.length) {
          const P = (u: number): [number, number] => [px[s] + tx * (u - run), py[s] + ty * (u - run)];
          let from = u0;
          for (const f of [...spans, null]) {
            const to = f ? f.s0 : u1;
            if (to > from + 0.005) {
              const [x0, y0] = from === u0 ? [ax, ay] : P(from), [x1, y1] = to === u1 ? [bx, by] : P(to);
              plainPiece(x0, y0, x1, y1, gh(x0, y0), gh(x1, y1), from, to, nx, ny);
            }
            if (f) from = Math.max(from, f.s1);
          }
          continue;
        }
        plainPiece(ax, ay, bx, by, ga, gb, u0, u1, nx, ny);
      }
    }
    const run = A[n - 1];
    if (o.piers && PIERED.has(mat)) piersAlong(px, py, run, hgt, t, mat === MAT.panel ? 0.18 : 0.08, o, mat === MAT.panel ? lighten(c, 0.08) : lighten(c, 0.03), cls, seed, hash);
    gapsNow = NO_GAPS;
    // the fractured spans: what stays, the cracks on both faces, the pieces (once)
    for (const f of fx) spanMesh(f, [() => t / 2, () => -t / 2], c, cls, seed, hash, mat === MAT.panel ? 2 : 1);
    // the rest's cracks, on both faces, and the rubble of a breach
    for (const d of oldWay) {
      if (mat === MAT.sheet || mat === MAT.hoarding) break;
      crackOn(px, py, d, t / 2 + 0.004, 1, gone);
      crackOn(px, py, d, t / 2 + 0.004, -1, gone);
      if (d.level >= 3) rubbleAt(d, breachHalf(d.kJ), block, c, cls, seed, hash);
    }
    fin = 0; finH = 0;
    lines++;
  };
  /**
   * The median barrier (src/gen/wallStyles.ts MEDIAN) along px, py: the New Jersey section swept along the line in its
   * precast units end to end, closed where the barrier stops (its ends, a gate's or a forecourt's cut, a unit a crash
   * knocked out), mitred round the line's corners, on the ground; its ends tapered where the options say (`taperA` at its first point, `taperB` at its last: the top sloping
   * down over that many metres to where the section's lower slope begins, Kobina's picture of 15 Nov 2026); where the
   * wall stands higher than the barrier, a square wire mesh up to its height over the barrier's full-height length (a
   * wire panel a unit: src/render/wireMesh.ts) on rusted posts.
   */
  const RUST: RGB = [96, 62, 40], RUST_LIN: RGB = [30, 12, 5];
  const medTop = new Float64Array(2);            // (a station's section: the top's half width and height, reused)
  const medianLine = (px0: number[], py0: number[], hgt: number, c: RGB, cls: number, seed: number, hash: number, o: WallOpts): void => {
    // the line without its doubled points, and each point's distance along it
    const px: number[] = [], py: number[] = [], at: number[] = [];
    for (let i = 0; i < px0.length; i++) {
      if (px.length && Math.hypot(px0[i] - px[px.length - 1], py0[i] - py[py.length - 1]) < 0.05) continue;
      at.push(px.length ? at[at.length - 1] + Math.hypot(px0[i] - px[px.length - 1], py0[i] - py[py.length - 1]) : 0);
      px.push(px0[i]); py.push(py0[i]);
    }
    const n = px.length, total = at[n - 1] ?? 0;
    if (n < 2 || total < 0.05) return;
    const i0 = idx.length;
    let tA = Math.max(0, o.taperA), tB = Math.max(0, o.taperB);
    if (tA + tB > total) { const f = total / (tA + tB); tA *= f; tB *= f; }
    const F = MEDIAN.foot / 2, TIP = MEDIAN.tip;
    // the barrier's top at a distance along the line, and the section there: its top's half width
    const top = (u: number): number => {
      let h: number = MEDIAN.h;
      if (tA > 0 && u < tA) h = TIP + (MEDIAN.h - TIP) * (u / tA);
      if (tB > 0 && u > total - tB) h = Math.min(h, TIP + (MEDIAN.h - TIP) * ((total - u) / tB));
      return h;
    };
    // (with a piece broken off its top on one side, `ch`: that side's top corner knocked down and in; a large piece takes
    // that side's upper face down past its slope break, and the other corner a little)
    const section = (h: number, q: number, ch: Chip | null = null): [number, number] => {
      const xt = 0.125 - 0.05 * (h - TIP) / (MEDIAN.h - TIP);
      if (ch) {
        const sd = ch.side, big = ch.inset < 0.3;
        if ((q === 4 && sd > 0) || (q === 3 && sd < 0)) return [sd * Math.max(0.02, xt * ch.inset), Math.max(TIP - 0.06, h - ch.drop)];
        if (big && ((q === 5 && sd > 0) || (q === 2 && sd < 0))) return [sd * 0.105, TIP - 0.05];
        if (big && ((q === 3 && sd > 0) || (q === 4 && sd < 0))) return [-sd * xt, h - ch.drop * 0.3];
      }
      switch (q) {
        case 0: return [-F, -0.15]; case 1: return [-F, 0.075]; case 2: return [-0.125, TIP]; case 3: return [-xt, h];
        case 4: return [xt, h]; case 5: return [0.125, TIP]; case 6: return [F, 0.075]; default: return [F, -0.15];
      }
    };
    // pieces broken off by crashes (src/gen/wallDamage.ts chipOf), and where along the line a station is in one
    const dmJ = damage.length ? damageOn(px, py, 1) : NONE;
    // (those drawn by their fracture, src/destruct: each over its span, clear of the tapers; the rest the old way)
    const jerseyAt = (d: Dm, room: [number, number]) => jerseyFracture({ level: d.level, kJ: d.kJ, h: d.h, seed: d.seed }, fLook, MEDIAN.h, room);
    const roomsJ = !plain && dmJ.length > 1 ? roomsOf(dmJ, jerseyAt) : null;
    const fxJ = dmJ.length ? dmJ.map((d) => spanOf(px, py, at, d, roomsJ?.get(d), (room) => jerseyAt(d, room), `j${MEDIAN.h}`))
      .filter((f): f is Span => !!f && f.s0 >= tA - 1e-3 && f.s1 <= total - tB + 1e-3) : NO_SPANS;
    const oldJ = fxJ.length ? dmJ.filter((d) => !fxJ.some((f) => f.d === d)) : dmJ;
    const inSpan = (u: number) => fxJ.some((f) => f.f.rest && u > f.s0 && u < f.s1);
    const chips = oldJ.filter((d) => d.level >= 2).map((d) => chipOf(d.seed, d.level, d.kJ, d.s, d.side));
    const chipAt = (u: number): Chip | null => chips.find((k) => u >= k.s0 + k.ea - 1e-4 && u <= k.s1 - k.eb + 1e-4) ?? null;
    // each point's offset direction: the segment's normal at the ends, the mitre (bisector, lengthened) at a corner
    const mx: number[] = [], my: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const s0 = i > 0 ? i - 1 : 0, s1 = i < n - 1 ? i : n - 2;
      const l0 = at[s0 + 1] - at[s0], l1 = at[s1 + 1] - at[s1];
      const n0x = -(py[s0 + 1] - py[s0]) / l0, n0y = (px[s0 + 1] - px[s0]) / l0, n1x = -(py[s1 + 1] - py[s1]) / l1, n1y = (px[s1 + 1] - px[s1]) / l1;
      let bx = n0x + n1x, by = n0y + n1y;
      const bl = Math.hypot(bx, by);
      if (bl < 1e-6 || a === b) { mx.push(n1x); my.push(n1y); continue; }
      bx /= bl; by /= bl;
      const m = 1 / Math.max(0.5, bx * n1x + by * n1y);
      mx.push(bx * m); my.push(by * m);
    }
    // one piece of the sweep between two stations (x, y, the offset direction, the ground, the top, u along)
    const piece = (ax: number, ay: number, anx: number, any: number, ga: number, ha: number, ua: number,
      bx: number, by: number, bnx: number, bny: number, gb: number, hb: number, ub: number, nx: number, ny: number): void => {
      const cA = chips.length ? chipAt(ua) : null, cB = chips.length ? chipAt(ub) : null, ck = cA ?? cB;
      for (let q = 0; q < 7; q++) {
        const [o0, h0] = section(ha, q, cA), [o1, h1] = section(ha, q + 1, cA), [p0, k0] = section(hb, q, cB), [p1, k1] = section(hb, q + 1, cB);
        // (the faces a break went through: rough, the concrete's inside)
        const broke = !!ck && (q === 3 || (ck.side > 0 ? q === 4 || (ck.inset < 0.3 && q === 5) : q === 2 || (ck.inset < 0.3 && q === 1)));
        const col = broke ? BROKEN : c;
        fin = broke ? WALL_FINISH.rough : 0;
        const om = (o0 + o1) / 2, hm = (h0 + h1) / 2;
        // (the face's outward normal: out from the section's middle, three.js axes)
        const sx = o1 - o0, sy = h1 - h0, sl = Math.hypot(sx, sy) || 1;
        const on = sy / sl, ou = -sx / sl;
        const sgn = on * om + ou * (hm - 0.4) > 0 ? 1 : -1;
        const out: [number, number, number] = [nx * on * sgn, ou * sgn, -ny * on * sgn];
        quad(vert(ax + anx * o0, ga + h0, -(ay + any * o0), ua, h0, col, cls, seed, hash), vert(bx + bnx * p0, gb + k0, -(by + bny * p0), ub, k0, col, cls, seed, hash),
          vert(bx + bnx * p1, gb + k1, -(by + bny * p1), ub, k1, col, cls, seed, hash), vert(ax + anx * o1, ga + h1, -(ay + any * o1), ua, h1, col, cls, seed, hash), out);
      }
      fin = 0;
    };
    // a unit's end closed: the section in three bands, facing along the line (sgn -1 at its start, 1 at its end)
    const cap = (x: number, y: number, nx: number, ny: number, g: number, h: number, u: number, tx: number, ty: number, sgn: number): void => {
      const out: [number, number, number] = [tx * sgn, 0, -ty * sgn];
      const V = (q: number) => { const [oo, hh] = section(h, q); return vert(x + nx * oo, g + hh, -(y + ny * oo), u + oo, hh, c, cls, seed, hash); };
      quad(V(0), V(1), V(6), V(7), out); quad(V(1), V(2), V(5), V(6), out); quad(V(2), V(3), V(4), V(5), out);
    };
    for (let s = 0; s + 1 < n; s++) {
      const len = at[s + 1] - at[s], dx = px[s + 1] - px[s], dy = py[s + 1] - py[s];
      const tx = dx / len, ty = dy / len, nx = -ty, ny = tx;
      const units = Math.max(1, Math.round(len / MEDIAN.unit));
      // (a unit is left out where a gate or a forecourt cuts the line)
      const cutAt = (ss: number, k: number, ks: number): boolean => {
        const f = (k + 0.5) / ks;
        return !!cut?.(px[ss] + (px[ss + 1] - px[ss]) * f, py[ss] + (py[ss + 1] - py[ss]) * f);
      };
      for (let k = 0; k < units; k++) {
        if (cutAt(s, k, units)) continue;
        const f0 = k / units, f1 = (k + 1) / units, ua = at[s] + len * f0, ub = at[s] + len * f1;
        // the stations: the unit's ends and where a taper begins inside it
        const us = [ua];
        if (tA > ua + 0.02 && tA < ub - 0.02) us.push(tA);
        if (total - tB > ua + 0.02 && total - tB < ub - 0.02) us.push(total - tB);
        // (and where a broken-off piece begins and ends: its broken faces over the few centimetres either side)
        for (const k of chips) for (const u of [k.s0, k.s0 + k.ea, k.s1 - k.eb, k.s1]) if (u > ua + 0.005 && u < ub - 0.005) us.push(u);
        // (and where a fractured span begins and ends: its own mesh between)
        for (const f of fxJ) if (f.f.rest) for (const u of [f.s0, f.s1]) if (u > ua + 0.005 && u < ub - 0.005) us.push(u);
        us.push(ub);
        us.sort((p, q) => p - q);
        const st = (u: number): [number, number, number, number, number, number] => {
          const f = (u - at[s]) / len, x = px[s] + dx * f, y = py[s] + dy * f;
          // (the mitre at the segment's own points, the segment's normal between)
          const [ox, oy] = f < 1e-6 ? [mx[s], my[s]] : f > 1 - 1e-6 ? [mx[s + 1], my[s + 1]] : [nx, ny];
          return [x, y, ox, oy, gh(x, y), top(u)];
        };
        // (the unit as the game's collision: its middle, the ground there, its top as the mean of its ends')
        {
          const um = (ua + ub) / 2, f = (um - at[s]) / len, x = px[s] + dx * f, y = py[s] + dy * f;
          brec.push(0, x, y, gh(x, y), (ub - ua) / 2, Math.atan2(ty, tx), (top(ua) + top(ub)) / 2, hgt > MEDIAN.h + 0.2 ? hgt : 0);
        }
        let A = st(us[0]);
        for (let i = 1; i < us.length; i++) {
          const B = st(us[i]);
          if (!fxJ.length || !inSpan((us[i - 1] + us[i]) / 2)) piece(A[0], A[1], A[2], A[3], A[4], A[5], us[i - 1], B[0], B[1], B[2], B[3], B[4], B[5], us[i], nx, ny);
          A = B;
        }
        // its ends closed where the barrier stops: the line's ends, and beside a unit cut away or knocked out (the units
        // meet end to end, so a joint needs no faces: 14 triangles a unit, not 26)
        const unitsOf = (ss: number) => Math.max(1, Math.round((at[ss + 1] - at[ss]) / MEDIAN.unit));
        const prevGone = k > 0 ? cutAt(s, k - 1, units) : s === 0 || cutAt(s - 1, unitsOf(s - 1) - 1, unitsOf(s - 1));
        const nextGone = k + 1 < units ? cutAt(s, k + 1, units) : s + 2 >= n || cutAt(s + 1, 0, unitsOf(s + 1));
        if (prevGone) { const S = st(ua); cap(S[0], S[1], S[2], S[3], S[4], S[5], ua, tx, ty, -1); }
        if (nextGone) { const S = st(ub); cap(S[0], S[1], S[2], S[3], S[4], S[5], ub, tx, ty, 1); }
        // the mesh over the barrier's full height: one wire panel a unit, on the line (src/render/wireMesh.ts: drawn
        // from both sides, as thick as its wires cover it from where it is seen)
        if (hgt > MEDIAN.h + 0.2) {
          const m0 = Math.max(ua, tA), m1 = Math.min(ub, total - tB);
          if (m1 - m0 > 0.05) {
            const P = st(m0), Q = st(m1);
            wirePanel(P[0], P[1], P[4] + MEDIAN.h, Q[0], Q[1], Q[4] + MEDIAN.h, hgt - MEDIAN.h, m0, m1, WIRE.square, RUST);
          }
        }
      }
      // the mesh's posts along it (and at its ends)
      if (hgt > MEDIAN.h + 0.2) {
        const posts = Math.max(1, Math.round(len / MEDIAN.post)), m0 = tA, m1 = total - tB;
        for (let k = 0; k <= posts; k++) {
          if (k === posts && s + 2 < n) continue;
          let u = at[s] + len * (k / posts);
          if (u < m0 - 0.01 || u > m1 + 0.01) {
            // (the post where the mesh begins or ends over a taper)
            if (m0 > at[s] && m0 < at[s + 1] && u < m0 && at[s] + len * ((k + 1) / posts) > m0) u = m0;
            else if (m1 > at[s] && m1 < at[s + 1] && u > m1 && at[s] + len * ((k - 1) / posts) < m1) u = m1;
            else continue;
          }
          const x = px[s] + dx * ((u - at[s]) / len), y = py[s] + dy * ((u - at[s]) / len);
          if (cut?.(x, y)) continue;
          // (rusted as the wires are: the walls' program takes a vertex colour as linear, the wires' as sRGB; the
          // painted-steel finish, its rust in patches, and no dado or dust)
          fin = WALL_FINISH.paint;
          box(x, y, tx, ty, 0.05, 0.05, gh(x, y), MEDIAN.h, hgt + 0.03, RUST_LIN, cls, seed, hash);
          fin = 0;
        }
      }
    }
    // the fractured spans: what stays of each, the cracks on its struck face, its pieces (once)
    for (const f of fxJ) spanMesh(f, [(v) => jerseyFaceZ(v, MEDIAN.h)], c, cls, seed, hash, 0);
    // the old way's cracks: on the struck side's upper face (from its slope break to its top), from where it was struck
    for (const d of oldJ) {
      const [cx, cy, tx, ty] = pointAt(px, py, d.s), g0 = gh(cx, cy), hTop = top(d.s), sd = d.side;
      const nx = -ty, ny = tx;
      for (const line of crackLines(d.seed, 0.25 + Math.min(0.7, d.kJ / 80) + (d.level >= 2 ? 0.2 : 0))) {
        for (let k = 0; k + 5 < line.length; k += 3) {
          const v0 = Math.min(hTop - 0.02, Math.max(TIP + 0.02, d.h + line[k + 1])), v1 = Math.min(hTop - 0.02, Math.max(TIP + 0.02, d.h + line[k + 4]));
          const u0 = line[k], u1 = line[k + 3], w0 = line[k + 2], w1 = line[k + 5];
          if (Math.abs(v1 - v0) + Math.abs(u1 - u0) < 0.005) continue;
          // (on the face: out from the line by the section's half width at that height, a few millimetres proud of it)
          const off = (v: number) => sd * (0.125 - 0.05 * (v - TIP) / (MEDIAN.h - TIP) + 0.004);
          const su = u1 - u0, sv = v1 - v0, sl = Math.hypot(su, sv) || 1, pu = -sv / sl, pv = su / sl;
          const P = (u: number, v: number) => vert(cx + tx * u + nx * off(v), g0 + v, -(cy + ty * u + ny * off(v)), d.s + u, v, CRACK, cls, 0, 0);
          quad(P(u0 + pu * w0, v0 + pv * w0), P(u1 + pu * w1, v1 + pv * w1), P(u1 - pu * w1, v1 - pv * w1), P(u0 - pu * w0, v0 - pv * w0), [nx * sd, 0.1, -ny * sd]);
        }
      }
    }
    barTri.push(i0, idx.length);
    lines++;
  };
  /**
   * The steel guard rail (src/gen/wallStyles.ts GUARD) along px, py: galvanised W-beams, their top at the wall's height,
   * on both faces of the posts (a median's) or on one (`faces`), bolted through spacer blocks to posts about 2 m apart;
   * the beams in panels of about 4 m that follow the ground, mitred at the line's corners, each run's ends turned back
   * past its last post towards the line (on a median the two beams' ends close up). Every part takes the galvanised
   * finish (aWall's fourth byte: the facade shader's zinc).
   */
  const guardLine = (px: number[], py: number[], hgt: number, c: RGB, cls: number, seed: number, hash: number, faces: number): void => {
    const top = Math.min(1.5, Math.max(0.45, hgt)), bot = top - GUARD.depth, back = GUARD.postW / 2 + GUARD.block;
    const i0 = idx.length;
    const sides = faces === 1 ? [1] : faces === 2 ? [-1] : [1, -1];
    const W = GUARD.w, post = c, blk: RGB = [Math.round(c[0] * 0.82), Math.round(c[1] * 0.82), Math.round(c[2] * 0.82)];
    fin = WALL_FINISH.galv;
    // the stations along it: every corner and a panel's end about every GUARD.unit between (their along-distance, the
    // line's mitred normal there); a stretch a gate or a landmark's forecourt takes out parts it into runs
    type St = { x: number; y: number; nx: number; ny: number; tx: number; ty: number; m: number; d: number };
    const runs: St[][] = [];
    let cur: St[] = [], dist = 0;
    const n = px.length;
    for (let s = 0; s + 1 < n; s++) {
      const dx = px[s + 1] - px[s], dy = py[s + 1] - py[s], len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const tx = dx / len, ty = dy / len;
      const k = Math.max(1, Math.round(len / GUARD.unit));
      for (let i = 0; i <= k; i++) {
        if (i === 0 && cur.length) continue;                 // (a corner's station is the segment before's last)
        const f = i / k, x = px[s] + dx * f, y = py[s] + dy * f;
        if (i > 0 && cut?.(x - dx / k / 2, y - dy / k / 2)) { if (cur.length > 1) runs.push(cur); cur = []; continue; }
        if (!cur.length && i > 0) cur.push({ x: x - dx / k, y: y - dy / k, nx: -ty, ny: tx, tx, ty, m: 1, d: dist + len * (f - 1 / k) });
        cur.push({ x, y, nx: -ty, ny: tx, tx, ty, m: 1, d: dist + len * f });
      }
      dist += len;
    }
    if (cur.length > 1) runs.push(cur);
    for (const r of runs) {
      // (at a corner the beams meet on the bisector: the normal there the two segments' between, lengthened)
      for (let i = 1; i + 1 < r.length; i++) {
        const a = r[i - 1], b = r[i + 1], ax = r[i].x - a.x, ay = r[i].y - a.y, bx = b.x - r[i].x, by = b.y - r[i].y;
        const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1;
        const t1x = ax / la + bx / lb, t1y = ay / la + by / lb, tl = Math.hypot(t1x, t1y);
        if (tl < 1e-3) continue;
        const nx = -t1y / tl, ny = t1x / tl, cosh = nx * -(ay / la) + ny * (ax / la);
        r[i].nx = nx; r[i].ny = ny; r[i].m = 1 / Math.max(0.5, cosh);
      }
      // bent by a crash this session: stations every half metre along the bend, each pushed the way the car went by
      // the bend's depth, eased to nothing at its reach (src/game/barriers.ts); the posts and beams follow them
      if (bends.length) bend(r);
      const L = r[r.length - 1].d - r[0].d;
      // the posts: one inside each end, evenly between about GUARD.post apart
      const np = Math.max(1, Math.round(Math.max(0, L - 0.5) / GUARD.post));
      const postAt: number[] = [];
      let j = 0;
      for (let i = 0; i <= np; i++) {
        const d = r[0].d + 0.25 + (Math.max(0, L - 0.5) * i) / np;
        while (j + 2 < r.length && r[j + 1].d < d) j++;
        const A = r[j], B = r[j + 1], f = Math.min(1, Math.max(0, (d - A.d) / Math.max(1e-6, B.d - A.d)));
        const x = A.x + (B.x - A.x) * f, y = A.y + (B.y - A.y) * f, tx = B.x - A.x, ty = B.y - A.y, tl = Math.hypot(tx, ty) || 1;
        const g = gh(x, y);
        postAt.push(x, y, g, d);
        box(x, y, tx / tl, ty / tl, GUARD.postT, GUARD.postW, g, -0.25, top - 0.03, post, cls, seed, hash);
        for (const sd of sides) {
          const o = sd * (GUARD.postW / 2 + GUARD.block / 2), bxx = x + (-ty / tl) * o, byy = y + (tx / tl) * o;
          box(bxx, byy, tx / tl, ty / tl, GUARD.postT, GUARD.block, g, bot + 0.03, top - 0.05, blk, cls, seed, hash);
        }
      }
      // the spans between the posts (the end ones out to the beams' turned-back ends) as the game's collision: a span
      // from post to post, its middle across the line where the beams are (both faces: on the line; one: towards it)
      const across = faces === 1 ? 1 : faces === 2 ? -1 : 0, depthC = across ? (back + GUARD.ridge - GUARD.postW / 2) / 2 : 0;
      const P = postAt.length / 4;
      for (let k = 0; k + 1 < P; k++) {
        const ax = postAt[k * 4], ay = postAt[k * 4 + 1], bx = postAt[k * 4 + 4], by = postAt[k * 4 + 5];
        let ux = bx - ax, uy = by - ay;
        const ul = Math.hypot(ux, uy);
        if (ul < 0.05) continue;
        ux /= ul; uy /= ul;
        // (the end spans run on past their outer post to where the beam turns back)
        const ea = k === 0 ? 0.25 + GUARD.flare : 0, eb = k + 2 === P ? 0.25 + GUARD.flare : 0;
        const sx = ax - ux * ea, sy = ay - uy * ea, fx = bx + ux * eb, fy = by + uy * eb;
        const mx = (sx + fx) / 2 - uy * depthC * across, my = (sy + fy) / 2 + ux * depthC * across;
        brec.push(1, mx, my, gh(mx, my), Math.hypot(fx - sx, fy - sy) / 2, Math.atan2(uy, ux), top, faces);
      }
      // the beams: each face's section swept from station to station, and the turned-back ends
      for (const sd of sides) {
        const ends = (st: St, way: number): St & { back: number } => ({ ...st, x: st.x + st.tx * way * GUARD.flare, y: st.y + st.ty * way * GUARD.flare, m: 1, d: st.d + way * GUARD.flare, back: back * 0.35 });
        const line: (St & { back: number })[] = [ends(r[0], -1), ...r.map((st) => ({ ...st, back })), ends(r[r.length - 1], 1)];
        let prevF: number[] | null = null, prevB: number[] | null = null;
        for (const st of line) {
          const g = gh(st.x, st.y), front: number[] = [], rear: number[] = [];
          for (const [o, z] of W) {
            const off = sd * (st.back + o) * st.m, offB = sd * (st.back + o - 0.004) * st.m;
            front.push(vert(st.x + st.nx * off, g + bot + z, -(st.y + st.ny * off), st.d, bot + z, c, cls, seed, hash));
            rear.push(vert(st.x + st.nx * offB, g + bot + z, -(st.y + st.ny * offB), st.d, bot + z, c, cls, seed, hash));
          }
          if (prevF && prevB) for (let q = 0; q + 1 < W.length; q++) {
            // (the face's outward normal in the section, out from the posts on this side: three.js axes)
            const so = W[q + 1][0] - W[q][0], sz = W[q + 1][1] - W[q][1], sl = Math.hypot(so, sz) || 1;
            const on = sz / sl, oz = -so / sl;
            const out: [number, number, number] = [st.nx * on * sd, oz, -st.ny * on * sd];
            quad(prevF[q], front[q], front[q + 1], prevF[q + 1], out);
            quad(prevB[q], rear[q], rear[q + 1], prevB[q + 1], [-out[0], -out[1], -out[2]]);
          }
          prevF = front; prevB = rear;
        }
      }
    }
    fin = 0;
    barTri.push(i0, idx.length);
    lines++;
  };
  /** a run of a guard rail's stations bent where a crash bent it (BEND_REC: x, y, push, depth, reach): stations added
   *  every half metre over each bend's reach, each moved the way the car pushed by the depth eased to its reach */
  type BendSt = { x: number; y: number; nx: number; ny: number; tx: number; ty: number; m: number; d: number };
  const bend = (r: BendSt[]): void => {
    for (let b = 0; b + BEND_REC - 1 < bends.length; b += BEND_REC) {
      const bx = bends[b], by = bends[b + 1], px_ = bends[b + 2], py_ = bends[b + 3], depth = bends[b + 4], reach = bends[b + 5];
      // the nearest point of the run to the bend, as a distance along it
      let best = Infinity, bd = 0;
      for (let i = 0; i + 1 < r.length; i++) {
        const A = r[i], B = r[i + 1], ex = B.x - A.x, ey = B.y - A.y, el = ex * ex + ey * ey || 1;
        const f = Math.min(1, Math.max(0, ((bx - A.x) * ex + (by - A.y) * ey) / el)), qx = A.x + ex * f - bx, qy = A.y + ey * f - by;
        const q = qx * qx + qy * qy;
        if (q < best) { best = q; bd = A.d + (B.d - A.d) * f; }
      }
      if (best > 2.5 * 2.5) continue;
      // (the stations over its reach, half a metre apart, each where the run is)
      for (let d = bd - reach + 0.25; d < bd + reach; d += 0.5) {
        if (d <= r[0].d + 0.05 || d >= r[r.length - 1].d - 0.05) continue;
        let i = 0;
        while (i + 2 < r.length && r[i + 1].d < d) i++;
        const A = r[i], B = r[i + 1];
        if (Math.abs(A.d - d) < 0.1 || Math.abs(B.d - d) < 0.1) continue;
        const f = (d - A.d) / (B.d - A.d);
        r.splice(i + 1, 0, { x: A.x + (B.x - A.x) * f, y: A.y + (B.y - A.y) * f, nx: A.tx === B.tx && A.ty === B.ty ? A.nx : -B.ty, ny: A.tx === B.tx && A.ty === B.ty ? A.ny : B.tx, tx: B.tx, ty: B.ty, m: 1, d });
      }
      for (const st of r) {
        const u = Math.abs(st.d - bd) / reach;
        if (u >= 1) continue;
        const w = depth * (0.5 + 0.5 * Math.cos(Math.PI * u));
        st.x += px_ * w; st.y += py_ * w;
      }
    }
  };
  /**
   * A wall's piers: `o.pierW` along it, `o.pierD` proud of each face of a wall `t` thick, `over` above its top, centred
   * on its ends, its corners sharper than 35 degrees and evenly between them about `o.pierEvery` apart (`total`: its
   * length). A pier where a gate cut the wall stands inside the gate's own pier.
   */
  const piersAlong = (px: number[], py: number[], total: number, hgt: number, t: number, over: number, o: WallOpts, c: RGB, cls: number, seed: number, hash: number): void => {
    const n = px.length;
    if (total < 0.3) return;
    // (the line's anchors: its ends and sharp corners, as distances along it)
    const at: number[] = [0];
    let d = 0;
    for (let s = 0; s + 1 < n; s++) {
      d += Math.hypot(px[s + 1] - px[s], py[s + 1] - py[s]);
      if (s + 2 < n) {
        const a0 = Math.atan2(py[s + 1] - py[s], px[s + 1] - px[s]), a1 = Math.atan2(py[s + 2] - py[s + 1], px[s + 2] - px[s + 1]);
        if (Math.abs(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0))) > 0.61 && d - at[at.length - 1] > 0.5) at.push(d);
      }
    }
    if (total - at[at.length - 1] < 0.5) at[at.length - 1] = total; else at.push(total);
    const fin0 = finH;
    finH = 0;
    let s = 0, s0 = 0;
    const place = (pos: number) => {
      // (the segment it falls in, walking on: positions come in order)
      while (s + 2 < n && s0 + Math.hypot(px[s + 1] - px[s], py[s + 1] - py[s]) < pos - 1e-6) { s0 += Math.hypot(px[s + 1] - px[s], py[s + 1] - py[s]); s++; }
      const dx = px[s + 1] - px[s], dy = py[s + 1] - py[s], len = Math.hypot(dx, dy) || 1, f = Math.min(1, Math.max(0, (pos - s0) / len));
      const x = px[s] + dx * f, y = py[s] + dy * f;
      if (cut?.(x, y) || gapsNow.some((q) => Math.hypot(q.x - x, q.y - y) < q.r)) return;
      const g = gh(x, y), top = g + hgt + over;
      prism(x, y, dx / len, dy / len, o.pierW, t + 2 * o.pierD, g, g - 0.2, top, top, pos - o.pierW / 2, c, cls, seed, hash);
    };
    for (let i = 0; i + 1 < at.length; i++) {
      const a = at[i], b = at[i + 1], k = Math.max(1, Math.round((b - a) / Math.max(0.5, o.pierEvery)));
      for (let j = 0; j < k; j++) place(a + ((b - a) * j) / k);
    }
    place(total);
    finH = fin0;
  };
  /**
   * Picture 7's wall: panels of about 1.9 m along the line, each stood `o.stagger` out of it or back from it in turn and
   * level on top (stepping down a slope), in a rough sprayed render. Their ends show where one stands out of the next.
   * With spikes, a run along each panel's top.
   */
  const staggered = (px: number[], py: number[], hgt: number, c: RGB, cls: number, seed: number, hash: number, o: WallOpts): void => {
    fin = WALL_FINISH.rough;
    const t = 0.2;
    let run = 0, k = seed & 1;
    for (let s = 0; s + 1 < px.length; s++) {
      const dx = px[s + 1] - px[s], dy = py[s + 1] - py[s], len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const tx = dx / len, ty = dy / len, nx = -ty, ny = tx, np = Math.max(1, Math.round(len / STAGGER.panel)), pl = len / np;
      for (let p = 0; p < np; p++, k++) {
        const f = (p + 0.5) / np, mx = px[s] + dx * f, my = py[s] + dy * f;
        if (cut?.(mx, my)) continue;
        const off = (k & 1 ? 1 : -1) * o.stagger, cx = mx + nx * off, cy = my + ny * off;
        const ga = gh(mx - tx * pl / 2, my - ty * pl / 2), gb = gh(mx + tx * pl / 2, my + ty * pl / 2), gm = gh(cx, cy);
        // (each panel a little longer than its share, so the steps close up: the ends show only where it stands out)
        const top = Math.max(ga, gb, gm) + hgt - 0.5 * Math.abs(ga - gb), hl = (pl + t * 0.5) / 2;
        prism(cx, cy, tx, ty, pl + t * 0.5, t, gm, Math.min(ga, gb) - 0.2, top, top, run + len * f - pl / 2, c, cls, seed, hash);
        if (o.spikes) spk.push(cx - tx * hl, cy - ty * hl, top, cx + tx * hl, cy + ty * hl, top, seed);
      }
      run += len;
    }
    fin = 0;
    lines++;
  };
  /** without Quality.wallStyles the staggered and old walls are plain render */
  const plainOf = (m: number) => (!styles && (m === MAT.staggered || m === MAT.old) ? MAT.render : m);
  const hexRGB = (h: string): RGB => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  /** every wall to build: its line, look and seeds (the city's as the editor left them, then those drawn there) */
  const walls: { px: number[]; py: number[]; mat: number; hgt: number; c: RGB; cls: number; seed: number; hash: number; o: WallOpts;
    /** its own foot heights (WallLine zs), along its whole line */
    zl?: (x: number, y: number) => number }[] = [];
  for (let k = ch ? ch.wl.first : 0; ch && k < ch.wl.first + ch.wl.count; k++) {
    const n = w.len[k], v0 = w.vert[k];
    if (n < 2) continue;
    // (the editor's change to it, by its index among the block's walls)
    const ed = edits?.edits?.[k - ch.wl.first];
    if (ed?.hidden) continue;
    // (the city's own type, or one of the two from his pictures for some: src/gen/wallStyles.ts)
    const cs = w.cs[k], cityMat = styles ? cityWallMat(w.mat[k], w.typ[k], cs, k, ci, cj) : w.mat[k], mat = plainOf(ed?.mat ?? cityMat), hgt = ed?.h ?? w.h[k] / 10;
    const look = wallColourOf(mat, w.typ[k], cs & 15, cs >> 4, w.pal[k]);
    const seed = osmSeed(k * 7919 + ci * 131 + cj, 0) & 255, hash = (seed * 31) & 255;
    const px: number[] = [], py: number[] = [];
    if (ed?.pts && ed.pts.length >= 2) for (const [x, y] of ed.pts) { px.push(x); py.push(y); }
    else for (let s = 0; s < n; s++) { px.push(ox + w.verts[(v0 + s) * 2] * q); py.push(oy + w.verts[(v0 + s) * 2 + 1] * q); }
    // (its piers, spikes and stagger: the city's for the type the city gave it, as edited (the editor saves what differs
    // from those): src/gen/wallStyles.ts)
    const o = wallOpts(cityWallOpts(cityMat, cs, k, ci, cj, piers), ed);
    walls.push({ px, py, mat, hgt, c: ed?.colour ? hexRGB(ed.colour) : look.c, cls: look.cls, seed, hash, o });
  }
  // walls drawn in the editor, or made there of the city's (merged or broken apart: coloured as the city's they were
  // made of), that cross this chunk, wherever they are kept: their part here
  const bounds = [ox - size / 2, oy - size / 2, ox + size / 2, oy + size / 2] as const;
  for (const a of edits?.added ?? []) {
    if (a.hidden || a.pts.length < 2) continue;
    const look = a.look ? wallColourOf(a.mat, a.look[0], a.look[1] & 15, a.look[1] >> 4, a.look[2]) : wallColourOf(a.mat, TYP.bungalow, 0, 0, 0);
    let hs = 0;
    for (let i = 0; i < a.id.length; i++) hs = (hs * 31 + a.id.charCodeAt(i)) >>> 0;
    const seed = hs & 255;
    const zl = a.zs && a.zs.length === a.pts.length ? zAlong(a.pts.map((q) => q[0]), a.pts.map((q) => q[1]), a.zs) : undefined;
    for (const p of clipLine(a.pts, bounds, a.gaps))
      walls.push({ px: p.pts.map((q) => q[0]), py: p.pts.map((q) => q[1]), mat: plainOf(a.mat), hgt: a.h, c: a.colour ? hexRGB(a.colour) : look.c, cls: look.cls, seed, hash: (seed * 31) & 255,
        o: wallOpts(drawnWallOpts(plainOf(a.mat)), a), zl });
  }

  /** the wall segment nearest (x, y) within `r` m: its direction (radians from east) and the point on it */
  const nearestWall = (x: number, y: number, r: number): { a: number; x: number; y: number; wall: number } | null => {
    let best: { a: number; x: number; y: number; wall: number } | null = null, bd = r;
    walls.forEach((l, wi) => {
      for (let s = 0; s + 1 < l.px.length; s++) {
        const ax = l.px[s], ay = l.py[s], ex = l.px[s + 1] - ax, ey = l.py[s + 1] - ay, l2 = ex * ex + ey * ey;
        if (l2 < 1e-4) continue;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)), qx = ax + ex * t, qy = ay + ey * t, d = Math.hypot(qx - x, qy - y);
        if (d < bd) { bd = d; best = { a: Math.atan2(ey, ex), x: qx, y: qy, wall: wi }; }
      }
    });
    return best;
  };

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
    if (cut?.(x, y)) continue;
    const j = k - ch.gt.first, ed = ge?.edits?.[j], src = w.gCs[k] >> 4;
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
    let hs = 0;
    for (let i = 0; i < g.id.length; i++) hs = (hs * 31 + g.id.charCodeAt(i)) >>> 0;
    // (its piers in the colour of the wall it stands in)
    const nw = nearestWall(g.x, g.y, 1.5);
    const c = g.colour ? hexRGB(g.colour) : intRGB(PLACED_PAINT);
    gates.push({ x: g.x, y: g.y, a: (-g.hd * Math.PI) / 180, face: (g.hd * Math.PI) / 180, w: g.w, h: g.h, look: placedLook(g), c, trim: g.trim ? hexRGB(g.trim) : c,
      pier: nw ? lighten(walls[nw.wall].c, 0.2) : RENDER_WHITE, piers: g.piers !== false, lamps: !!g.lamps, seed: hs & 255, id: -1 - n, cuts: true });
  });
  // what the gates cut out of the walls: each gate that stands where no gap was cut for it, and the gates placed in the
  // blocks round this one (near its edge)
  // (a door beside a gate lengthens its opening on that side: src/render/kit/gateLook.ts openingOf)
  const cutsBy: { x: number; y: number; tx: number; ty: number; hw: number }[] = [];
  const cutOf = (x: number, y: number, a: number, face: number, gw: number, look: number) => {
    const o = openingOf(gw, unpackLook(look).door), ex = Math.cos(face), ey = -Math.sin(face);
    cutsBy.push({ x: x + ex * o.shift, y: y + ey * o.shift, tx: Math.cos(a), ty: Math.sin(a), hw: o.half - 0.05 });
  };
  for (const g of gates) if (g.cuts) cutOf(g.x, g.y, g.a, g.face, g.w, g.look);
  for (const b of round) for (const g of b?.gates?.added ?? []) {
    if (g.hidden || Math.abs(g.x - ox) > CHUNK_HALF + 6 || Math.abs(g.y - oy) > CHUNK_HALF + 6) continue;
    cutOf(g.x, g.y, (-g.hd * Math.PI) / 180, (g.hd * Math.PI) / 180, g.w, placedLook(g));
  }
  // gaps walled up, in the look of the wall that ends at them
  for (const f of fills) {
    const tx = Math.cos(f.a), ty = Math.sin(f.a), hw = f.w / 2;
    const nw = nearestWall(f.x + tx * (hw + 0.3), f.y + ty * (hw + 0.3), 1.2) ?? nearestWall(f.x - tx * (hw + 0.3), f.y - ty * (hw + 0.3), 1.2);
    if (!nw) continue;
    const l = walls[nw.wall];
    walls.push({ px: [f.x - tx * (hw + 0.1), f.x + tx * (hw + 0.1)], py: [f.y - ty * (hw + 0.1), f.y + ty * (hw + 0.1)], mat: l.mat, hgt: l.hgt, c: l.c, cls: l.cls, seed: l.seed, hash: l.hash,
      o: { ...l.o, piers: false } });
  }
  for (const l of walls) for (const piece of cutLine(l.px, l.py, cutsBy)) {
    const i0 = idx.length;
    lineZ = l.zl ?? null;
    wallLine(piece[0], piece[1], l.mat, l.hgt, l.c, l.cls, l.seed, l.hash, l.o);
    lineZ = null;
    if (l.mat !== MAT.median && l.mat !== MAT.guardrail && idx.length > i0) wallTri.push(i0, idx.length, l.mat);
  }

  // the gates themselves: records for the instanced models, or a metal leaf between two posts here
  // (with the models, the piers are built here, in the walls' render: a plinth, the shaft, a band, a cap, its top
  // chamfered or, with a lamp (the models'), flat)
  const recs = gateKit ? new Float32Array(gates.length * GATE_REC) : null;
  gates.forEach((g, n) => {
    const tx = Math.cos(g.a), ty = Math.sin(g.a), ex = Math.cos(g.face), ey = -Math.sin(g.face);
    const ground = terrain.heightAt(g.x, g.y), door = unpackLook(g.look).door, piers = pierXs(g.w, besideSide(door) ? door : 0);
    if (recs) {
      recs.set([g.x, g.y, ground, g.face, g.w, g.h, g.look, rgbInt(g.c), rgbInt(g.pier), (g.piers ? 1 : 0) | (g.lamps ? 2 : 0), g.id, g.seed, rgbInt(g.trim)], n * GATE_REC);
      if (g.piers) for (const o of piers) {
        const x = g.x + ex * o, y = g.y + ey * o, gp = terrain.heightAt(x, y), top = g.h + 0.25;
        box(x, y, tx, ty, 0.48, 0.48, gp, -0.2, 0.22, lighten(g.pier, 0.04), CLS.fence, g.seed, g.seed);
        box(x, y, tx, ty, 0.4, 0.4, gp, 0.22, top, g.pier, CLS.fence, g.seed, g.seed);
        box(x, y, tx, ty, 0.43, 0.43, gp, top - 0.21, top - 0.16, g.pier, CLS.fence, g.seed, g.seed);
        box(x, y, tx, ty, 0.5, 0.5, gp, top, top + 0.07, lighten(g.pier, 0.06), CLS.fence, g.seed, g.seed);
        if (!g.lamps) pyramid(x, y, tx, ty, 0.46, gp, top + 0.07, top + 0.2, lighten(g.pier, 0.06), CLS.fence, g.seed, g.seed);
      }
      lines++;
      return;
    }
    box(g.x, g.y, tx, ty, Math.max(g.w - 0.3, 0.8), 0.07, ground, 0.05, g.h, g.c, CLS.metal, g.seed, g.seed);
    // (a door beside it: its leaf between the second and third piers)
    const bs = besideSide(door);
    if (bs) { const o = bs * (g.w / 2 + BESIDE_EXTRA / 2 - 0.06); box(g.x + ex * o, g.y + ey * o, tx, ty, BESIDE_EXTRA - 0.4, 0.07, ground, 0.05, g.h, g.c, CLS.metal, g.seed, g.seed); }
    if (g.piers) for (const o of piers) box(g.x + ex * o, g.y + ey * o, tx, ty, 0.4, 0.4, ground, -0.2, g.h + 0.25, g.pier, CLS.fence, g.seed, g.seed);
    lines++;
  });
  if (nv === 0 && !recs?.length) return null;
  const idx32 = new Uint32Array(idx);
  return {
    ci, cj, buildings: lines,
    positions: pos.a.slice(0, pos.n), uvs: uv.a.slice(0, uv.n), colors: col.a.slice(0, col.n),
    // (the plain walls have neither: src/render/materials.ts M0 reads position, uv and colour)
    ...(plain ? {} : { styles: sty.a.slice(0, sty.n), walls: wal.a.slice(0, wal.n) }),
    indices: nv < 65536 ? new Uint16Array(idx32) : idx32,
    bounds: new Float32Array([minX, minY, minZ, maxX, maxY, maxZ]),
    genMs: performance.now() - t0,
    ...(recs ? { gates: recs } : {}),
    ...(spk.n && !plain ? { spikes: spk.a.slice(0, spk.n) } : {}),
    ...(wn ? { wire: wv.a.slice(0, wv.n), wireIdx: wn < 65536 ? new Uint16Array(widx) : new Uint32Array(widx) } : {}),
    ...(brec.length ? { barriers: new Float32Array(brec), barrierTris: new Uint32Array(barTri) } : {}),
    ...(fcol.length ? { fenceCol: new Float32Array(fcol) } : {}),
    ...(wallTri.length ? { wallTris: new Uint32Array(wallTri) } : {}),
    ...(fractureOut.length ? { fracture: fractureOut } : {}),
  };
}

/** a wall's line with the stretches the gates stand in taken out (each gate: its middle, its direction along the wall,
 *  half its width): the pieces left, as x and y lists. A gate cuts a segment running within 30 degrees of its own
 *  direction, within 0.6 m of its middle line */
function cutLine(px: number[], py: number[], cuts: readonly { x: number; y: number; tx: number; ty: number; hw: number }[]): [number[], number[]][] {
  if (!cuts.length) return [[px, py]];
  const out: [number[], number[]][] = [];
  let cx: number[] = [px[0]], cy: number[] = [py[0]];
  const flush = () => { if (cx.length >= 2) out.push([cx, cy]); cx = []; cy = []; };
  for (let s = 0; s + 1 < px.length; s++) {
    const ax = px[s], ay = py[s], bx = px[s + 1], by = py[s + 1], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    // the parts of the segment taken out, as fractions along it
    const gone: [number, number][] = [];
    if (len > 0.01) for (const c of cuts) {
      if (Math.abs((dx * c.tx + dy * c.ty) / len) < 0.866) continue;
      const ua = (ax - c.x) * c.tx + (ay - c.y) * c.ty, ub = (bx - c.x) * c.tx + (by - c.y) * c.ty;
      const va = (ax - c.x) * -c.ty + (ay - c.y) * c.tx, vb = (bx - c.x) * -c.ty + (by - c.y) * c.tx;
      if (Math.abs(ub - ua) < 1e-6) continue;
      let t0 = (-c.hw - ua) / (ub - ua), t1 = (c.hw - ua) / (ub - ua);
      if (t0 > t1) [t0, t1] = [t1, t0];
      t0 = Math.max(0, t0); t1 = Math.min(1, t1);
      if (t1 <= t0) continue;
      const vm = va + (vb - va) * ((t0 + t1) / 2);
      if (Math.abs(vm) > 0.6) continue;
      gone.push([t0, t1]);
    }
    gone.sort((p, r) => p[0] - r[0]);
    let t = 0;
    for (const [g0, g1] of gone) {
      if (g1 <= t) continue;
      if (g0 > t) { cx.push(ax + dx * g0); cy.push(ay + dy * g0); }
      flush();
      t = g1;
      cx.push(ax + dx * t); cy.push(ay + dy * t);
    }
    if (t < 1) { cx.push(bx); cy.push(by); }
  }
  flush();
  return out;
}

