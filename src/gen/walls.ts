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
import { RES_DULL, SHEET_INFORMAL, type RGB } from './palettes';
import { CLS, TYP, specOf, wallColour } from './typology';
import { BESIDE_EXTRA, PLACED_PAINT, besideSide, cityLook, lookOfStyle, openingOf, pierXs, placedLook, unpackLook } from '../render/kit/gateLook';
import { GUARD, MEDIAN, PIERED, STAGGER, WALL_FINISH, WALL_MAT, cityWallMat, cityWallOpts, drawnWallOpts, wallOpts, type WallOpts } from './wallStyles';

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

function lighten(c: RGB, k: number): RGB {
  return [Math.round(c[0] + (255 - c[0]) * k), Math.round(c[1] + (255 - c[1]) * k), Math.round(c[2] + (255 - c[2]) * k)];
}

function wallColourOf(mat: number, typ: number, ctx: number, src: number, pal: number): { c: RGB; cls: number } {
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
/** what the game's crashes did to the barriers this session (src/game/barriers.ts, sent to every generation worker:
 *  protocol GenBarriers): rails bent (x, y, push east, push north, depth, reach: BEND_REC each) and jersey units knocked
 *  out of their line (x, y each: the unit whose middle is within GONE_R is left out) */
export const BEND_REC = 6, GONE_R = 0.8;
let bends: Float32Array = new Float32Array(0), gone: Float32Array = new Float32Array(0);
export function setBarrierDamage(b: Float32Array, g: Float32Array): void { bends = b; gone = g; }
const goneAt = (x: number, y: number): boolean => {
  for (let k = 0; k + 1 < gone.length; k += 2) if (Math.abs(gone[k] - x) < GONE_R && Math.abs(gone[k + 1] - y) < GONE_R) return true;
  return false;
};

/** `cut` leaves out the pieces of wall (and gates) it is true for: the forecourts of the hand-built landmarks (M5).
 *  `block`: the editor's edits of the block (src/data/worldEdits.ts): its walls hidden, changed or moved (`pts`), walls
 *  drawn there, its gates changed and gates placed there; `round`: the blocks about it, whose placed gates near its
 *  edge cut its walls too. `gateKit`: the gates go out as records for the instanced models (src/render/gates.ts,
 *  Quality.gates) rather than as a leaf and two posts in this mesh. `styles` (Quality.wallStyles): the staggered and
 *  old walls as themselves (some of the city's walls among them), their finishes and spike runs; without, those types
 *  draw as plain render and the city's walls keep the pack's types. `piers` (Quality.wallPiers): most of the city's
 *  render and block walls with piers (panel walls keep their pilasters either way; walls given piers in the editor have
 *  them either way). */
export function buildWallMesh(w: WallData, ci: number, cj: number, centre: [number, number], terrain: TerrainSampler,
  cut?: (x: number, y: number) => boolean, block?: BlockEdits, round: readonly (BlockEdits | undefined)[] = [], gateKit = false,
  styles = true, piers = true): ChunkMesh | null {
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
  /** the finish of what is being built now (aWall's fourth byte: src/gen/wallStyles.ts WALL_FINISH), and its wall's
   *  height in 5 cm (aWall's first byte, where a finish is set: the old wall's coping is painted at its top) */
  let fin = 0, finH = 0;
  const idx: number[] = [];
  let nv = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  const vert = (x: number, y: number, z: number, u: number, v: number, c: RGB, cls: number, seed: number, hash: number): number => {
    pos.push(x, y, z); uv.push(u, v); col.push(c[0], c[1], c[2]); sty.push(cls, TYP.hut, 1, seed); wal.push(finH, 0, hash, fin);
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    return nv++;
  };
  /** quad a-b-c-d, wound so its normal faces `out` (three.js axes) */
  const quad = (a: number, b: number, c: number, d: number, out: [number, number, number]): void => {
    const p = pos.a;
    const e1x = p[b * 3] - p[a * 3], e1y = p[b * 3 + 1] - p[a * 3 + 1], e1z = p[b * 3 + 2] - p[a * 3 + 2];
    const e2x = p[c * 3] - p[a * 3], e2y = p[c * 3 + 1] - p[a * 3 + 1], e2z = p[c * 3 + 2] - p[a * 3 + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    if (nx * out[0] + ny * out[1] + nz * out[2] >= 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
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
      const g = terrain.heightAt(x, y);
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
        const ga = terrain.heightAt(ax, ay), gb = terrain.heightAt(bx, by), span = Math.hypot(bx - ax, by - ay);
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

  let lines = 0;
  /**
   * A wall along px, py: its material, height (m), colour and surface class, its look's seed, and its options
   * (src/gen/wallStyles.ts WallOpts): piers (where its type takes them) at both ends, at sharp corners and evenly
   * between at its spacing; spikes along its top (runs for src/render/wallSpikes.ts).
   */
  const wallLine = (px: number[], py: number[], mat: number, hgt: number, c: RGB, cls: number, seed: number, hash: number, o: WallOpts): void => {
    if (mat === MAT.balustrade || mat === MAT.railing) { pierLine(px, py, mat, hgt, c, cls, seed, hash); return; }
    if (mat === MAT.median) { medianLine(px, py, hgt, c, cls, seed, hash, o); return; }
    if (mat === MAT.guardrail) { guardLine(px, py, hgt, c, cls, seed, hash, o.faces); return; }
    if (mat === MAT.staggered) { staggered(px, py, hgt, c, cls, seed, hash, o); return; }
    const old = mat === MAT.old;
    fin = old ? WALL_FINISH.old : 0;
    finH = old ? Math.min(255, Math.round(hgt * 20)) : 0;
    const n = px.length;
    const t = mat === MAT.sheet ? 0.08 : mat === MAT.hoarding ? 0.06 : 0.2;
    let run = 0;
    for (let s = 0; s + 1 < n; s++) {
      const dx = px[s + 1] - px[s], dy = py[s + 1] - py[s];
      const len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const tx = dx / len, ty = dy / len, nx = -ty, ny = tx;
      // a piece every 8 m, so the wall follows the ground; one piece where the ground under the segment is a straight line
      // (most of Accra), which draws the same wall with a fraction of the triangles
      let pieces = Math.max(1, Math.ceil(len / 8));
      if (pieces > 1) {
        const g0 = terrain.heightAt(px[s], py[s]), g1 = terrain.heightAt(px[s + 1], py[s + 1]);
        let straight = true;
        for (let pc = 1; pc < pieces && straight; pc++) {
          const f = pc / pieces;
          straight = Math.abs(terrain.heightAt(px[s] + dx * f, py[s] + dy * f) - (g0 + (g1 - g0) * f)) < 0.05;
        }
        if (straight) pieces = 1;
      }
      for (let pc = 0; pc < pieces; pc++) {
        const f0 = pc / pieces, f1 = (pc + 1) / pieces;
        let ax = px[s] + dx * f0, ay = py[s] + dy * f0, bx = px[s] + dx * f1, by = py[s] + dy * f1;
        if (pc === 0 && s > 0) { ax -= tx * t / 2; ay -= ty * t / 2; }
        if (pc === pieces - 1 && s + 2 < n) { bx += tx * t / 2; by += ty * t / 2; }
        if (cut?.((ax + bx) / 2, (ay + by) / 2)) continue;
        const ga = terrain.heightAt(ax, ay), gb = terrain.heightAt(bx, by);
        const u0 = run + len * f0, u1 = run + len * f1;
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
      }
      run += len;
    }
    if (o.piers && PIERED.has(mat)) piersAlong(px, py, run, hgt, t, mat === MAT.panel ? 0.18 : 0.08, o, mat === MAT.panel ? lighten(c, 0.08) : lighten(c, 0.03), cls, seed, hash);
    fin = 0; finH = 0;
    lines++;
  };
  /**
   * The median barrier (src/gen/wallStyles.ts MEDIAN) along px, py: the New Jersey section swept along the line in its
   * precast units end to end, closed where the barrier stops (its ends, a gate's or a forecourt's cut, a unit a crash
   * knocked out), mitred round the line's corners, on the ground; its ends tapered where the options say (`taperA` at its first point, `taperB` at its last: the top sloping
   * down over that many metres to where the section's lower slope begins, Kobina's picture of 15 Nov 2026); where the
   * wall stands higher than the barrier, a square wire mesh up to its height over the barrier's full-height length (two
   * faces, the mesh finish: the shader keeps the wires and drops the openings) on rusted posts.
   */
  const RUST: RGB = [96, 62, 40];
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
    const section = (h: number, q: number): [number, number] => {
      const xt = 0.125 - 0.05 * (h - TIP) / (MEDIAN.h - TIP);
      switch (q) {
        case 0: return [-F, -0.15]; case 1: return [-F, 0.075]; case 2: return [-0.125, TIP]; case 3: return [-xt, h];
        case 4: return [xt, h]; case 5: return [0.125, TIP]; case 6: return [F, 0.075]; default: return [F, -0.15];
      }
    };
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
      for (let q = 0; q < 7; q++) {
        const [o0, h0] = section(ha, q), [o1, h1] = section(ha, q + 1), [p0, k0] = section(hb, q), [p1, k1] = section(hb, q + 1);
        const om = (o0 + o1) / 2, hm = (h0 + h1) / 2;
        // (the face's outward normal: out from the section's middle, three.js axes)
        const sx = o1 - o0, sy = h1 - h0, sl = Math.hypot(sx, sy) || 1;
        const on = sy / sl, ou = -sx / sl;
        const sgn = on * om + ou * (hm - 0.4) > 0 ? 1 : -1;
        const out: [number, number, number] = [nx * on * sgn, ou * sgn, -ny * on * sgn];
        quad(vert(ax + anx * o0, ga + h0, -(ay + any * o0), ua, h0, c, cls, seed, hash), vert(bx + bnx * p0, gb + k0, -(by + bny * p0), ub, k0, c, cls, seed, hash),
          vert(bx + bnx * p1, gb + k1, -(by + bny * p1), ub, k1, c, cls, seed, hash), vert(ax + anx * o1, ga + h1, -(ay + any * o1), ua, h1, c, cls, seed, hash), out);
      }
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
      // (a unit is left out where a gate or a forecourt cuts the line, and where a crash knocked it out this session)
      const cutAt = (ss: number, k: number, ks: number): boolean => {
        const f = (k + 0.5) / ks, x = px[ss] + (px[ss + 1] - px[ss]) * f, y = py[ss] + (py[ss + 1] - py[ss]) * f;
        return !!cut?.(x, y) || (gone.length > 0 && goneAt(x, y));
      };
      for (let k = 0; k < units; k++) {
        if (cutAt(s, k, units)) continue;
        const f0 = k / units, f1 = (k + 1) / units, ua = at[s] + len * f0, ub = at[s] + len * f1;
        // the stations: the unit's ends and where a taper begins inside it
        const us = [ua];
        if (tA > ua + 0.02 && tA < ub - 0.02) us.push(tA);
        if (total - tB > ua + 0.02 && total - tB < ub - 0.02) us.push(total - tB);
        us.push(ub);
        const st = (u: number): [number, number, number, number, number, number] => {
          const f = (u - at[s]) / len, x = px[s] + dx * f, y = py[s] + dy * f;
          // (the mitre at the segment's own points, the segment's normal between)
          const [ox, oy] = f < 1e-6 ? [mx[s], my[s]] : f > 1 - 1e-6 ? [mx[s + 1], my[s + 1]] : [nx, ny];
          return [x, y, ox, oy, terrain.heightAt(x, y), top(u)];
        };
        // (the unit as the game's collision: its middle, the ground there, its top as the mean of its ends')
        {
          const um = (ua + ub) / 2, f = (um - at[s]) / len, x = px[s] + dx * f, y = py[s] + dy * f;
          brec.push(0, x, y, terrain.heightAt(x, y), (ub - ua) / 2, Math.atan2(ty, tx), (top(ua) + top(ub)) / 2, hgt > MEDIAN.h + 0.2 ? hgt : 0);
        }
        let A = st(us[0]);
        for (let i = 1; i < us.length; i++) {
          const B = st(us[i]);
          piece(A[0], A[1], A[2], A[3], A[4], A[5], us[i - 1], B[0], B[1], B[2], B[3], B[4], B[5], us[i], nx, ny);
          A = B;
        }
        // its ends closed where the barrier stops: the line's ends, and beside a unit cut away or knocked out (the units
        // meet end to end, so a joint needs no faces: 14 triangles a unit, not 26)
        const unitsOf = (ss: number) => Math.max(1, Math.round((at[ss + 1] - at[ss]) / MEDIAN.unit));
        const prevGone = k > 0 ? cutAt(s, k - 1, units) : s === 0 || cutAt(s - 1, unitsOf(s - 1) - 1, unitsOf(s - 1));
        const nextGone = k + 1 < units ? cutAt(s, k + 1, units) : s + 2 >= n || cutAt(s + 1, 0, unitsOf(s + 1));
        if (prevGone) { const S = st(ua); cap(S[0], S[1], S[2], S[3], S[4], S[5], ua, tx, ty, -1); }
        if (nextGone) { const S = st(ub); cap(S[0], S[1], S[2], S[3], S[4], S[5], ub, tx, ty, 1); }
        // the mesh over the barrier's full height: one panel a unit, both faces, the mesh finish (aWall's fourth byte)
        if (hgt > MEDIAN.h + 0.2) {
          const m0 = Math.max(ua, tA), m1 = Math.min(ub, total - tB);
          if (m1 - m0 > 0.05) {
            fin = WALL_FINISH.mesh;
            const P = st(m0), Q = st(m1), z0 = MEDIAN.h, z1 = hgt;
            for (const side of [1, -1]) {
              const ox = nx * 0.006 * side, oy = ny * 0.006 * side;
              quad(vert(P[0] + ox, P[4] + z0, -(P[1] + oy), m0, z0, RUST, cls, seed, hash), vert(Q[0] + ox, Q[4] + z0, -(Q[1] + oy), m1, z0, RUST, cls, seed, hash),
                vert(Q[0] + ox, Q[4] + z1, -(Q[1] + oy), m1, z1, RUST, cls, seed, hash), vert(P[0] + ox, P[4] + z1, -(P[1] + oy), m0, z1, RUST, cls, seed, hash), [nx * side, 0, -ny * side]);
            }
            fin = 0;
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
          box(x, y, tx, ty, 0.05, 0.05, terrain.heightAt(x, y), MEDIAN.h, hgt + 0.03, RUST, cls, seed, hash);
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
        const g = terrain.heightAt(x, y);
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
        brec.push(1, mx, my, terrain.heightAt(mx, my), Math.hypot(fx - sx, fy - sy) / 2, Math.atan2(uy, ux), top, faces);
      }
      // the beams: each face's section swept from station to station, and the turned-back ends
      for (const sd of sides) {
        const ends = (st: St, way: number): St & { back: number } => ({ ...st, x: st.x + st.tx * way * GUARD.flare, y: st.y + st.ty * way * GUARD.flare, m: 1, d: st.d + way * GUARD.flare, back: back * 0.35 });
        const line: (St & { back: number })[] = [ends(r[0], -1), ...r.map((st) => ({ ...st, back })), ends(r[r.length - 1], 1)];
        let prevF: number[] | null = null, prevB: number[] | null = null;
        for (const st of line) {
          const g = terrain.heightAt(st.x, st.y), front: number[] = [], rear: number[] = [];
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
      if (cut?.(x, y)) return;
      const g = terrain.heightAt(x, y), top = g + hgt + over;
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
        const ga = terrain.heightAt(mx - tx * pl / 2, my - ty * pl / 2), gb = terrain.heightAt(mx + tx * pl / 2, my + ty * pl / 2), gm = terrain.heightAt(cx, cy);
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
  const walls: { px: number[]; py: number[]; mat: number; hgt: number; c: RGB; cls: number; seed: number; hash: number; o: WallOpts }[] = [];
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
  // walls drawn in the editor
  for (const a of edits?.added ?? []) {
    if (a.hidden || a.pts.length < 2) continue;
    const look = wallColourOf(a.mat, TYP.bungalow, 0, 0, 0);
    let hs = 0;
    for (let i = 0; i < a.id.length; i++) hs = (hs * 31 + a.id.charCodeAt(i)) >>> 0;
    const seed = hs & 255;
    walls.push({ px: a.pts.map((p) => p[0]), py: a.pts.map((p) => p[1]), mat: plainOf(a.mat), hgt: a.h, c: a.colour ? hexRGB(a.colour) : look.c, cls: look.cls, seed, hash: (seed * 31) & 255,
      o: wallOpts(drawnWallOpts(plainOf(a.mat)), a) });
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
  for (const l of walls) for (const piece of cutLine(l.px, l.py, cutsBy)) wallLine(piece[0], piece[1], l.mat, l.hgt, l.c, l.cls, l.seed, l.hash, l.o);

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
    positions: pos.a.slice(0, pos.n), uvs: uv.a.slice(0, uv.n), colors: col.a.slice(0, col.n), styles: sty.a.slice(0, sty.n), walls: wal.a.slice(0, wal.n),
    indices: nv < 65536 ? new Uint16Array(idx32) : idx32,
    bounds: new Float32Array([minX, minY, minZ, maxX, maxY, maxZ]),
    genMs: performance.now() - t0,
    ...(recs ? { gates: recs } : {}),
    ...(spk.n ? { spikes: spk.a.slice(0, spk.n) } : {}),
    ...(brec.length ? { barriers: new Float32Array(brec), barrierTris: new Uint32Array(barTri) } : {}),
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

