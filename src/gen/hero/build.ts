// Authored building generator (docs/ARCHITECTURE.md §7.5.1): a spec (src/hero/types.ts) on a footprint -> real geometry.
// Each tier's outline is split into runs (stretches between sharp corners); a run is divided into bays at its facade
// system's module by arc length, so curved facades are faceted at the real panel size. Every bay of every floor is
// built by its facade system: curtain wall (glass, mullions, transoms, spandrels, fins, sunshades), punched windows
// (wall, reveals, frames, sills, surrounds), ribbon windows, an exposed concrete frame with infill, or solid cladding.
// Then the ground floor, setbacks and roof terraces, the roof (deck, parapet, plant, crown, mast), balconies, canopies.
import earcut from 'earcut';
import { rand01 } from '../../core/hash';
import type {
  Arcade, Balconies, Canopy, CurtainSkin, DiagridSkin, Finish, FrameSkin, Glass, HeroSpec, MosaicSkin, OpenSkin, Part, PunchedSkin, RibbonSkin, RoofSpec,
  Hex, ShopsSkin, Side, Skin, SkinRule, SolidSkin, Terrace, Tier,
} from '../../hero/types';
import { shopNumber, shopSells } from '../openings';
import { FIN, rgbHex, type Stream } from './out';
import { bearing, centroid, cleanRing, mainAxis, offsetRing, resample, roundRing, signedArea, splitRuns, type Run, type V2 } from './outline';

export interface Site {
  /** with the shop gate models (Quality.shopGates): a shop's opening gets a gate record in `out` (the detail pass's;
   *  null in the shell pass, which only leaves out the drawn shutter), Props' format (src/gen/buildingDetail.ts
   *  BPROP.shopGate), of the editor's kind and share open if it set them */
  shops?: { out: number[] | null; kind?: number; open?: number; sells?: number; stock?: number };
  /** outer ring, local metres, counter-clockwise */
  ring: V2[];
  /** ground datum (terrain at the centroid) and the lowest terrain point under the footprint */
  g: number;
  gmin: number;
  seed: number;
  /** footprint edges shared with a neighbouring building (the pack's party bits): walls there get no openings */
  party?: [V2, V2][];
}

/** op: structure; dt: small parts (mullions, frames, sills) that fade out with distance; gl: glass */
interface Ctx { op: Stream; dt: Stream; gl: Stream; seed: number; g: number; party?: [V2, V2][]; shops?: Site['shops'] }

const DEF_FLOOR = 3.6, DEF_GROUND = 4.5;
const ROUGH: Record<Finish, [number, number]> = {
  render: [0.88, 0], concrete: [0.92, 0], acp: [0.32, 0.55], stone: [0.55, 0], tile: [0.45, 0], brick: [0.85, 0],
  metal: [0.38, 0.85], precast: [0.8, 0], louvre: [0.5, 0.6], ribbed: [0.45, 0.7],
};
const LOBBY: CurtainSkin = { kind: 'curtain', module: 2.4, mullion: '#3a3d40', mullionW: 0.08, mullionD: 0.1, glass: { tint: '#a9bcc2', refl: 0.15, lit: 'always', roomPanes: 4 } };

// ------------------------------------------------------------------------------------------------ small helpers

function hash(a: number, b: number, c = 0, d = 0): number {
  let h = (a * 0x9e3779b1) ^ (b * 0x85ebca77) ^ (c * 0xc2b2ae3d) ^ (d * 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

function setOpaque(st: Stream, hex: string, finish: Finish | 'glassy', ao = 1, wear = 0): void {
  // (a wall the editor gave another colour, or made concrete: src/gen/hero/walls.ts)
  const now = st.swap?.hex.get(hex);
  st.twin = now !== undefined && finish !== 'glassy' ? st.swap!.to : null;
  const c = rgbHex(now ?? hex);
  st.c[0] = c[0]; st.c[1] = c[1]; st.c[2] = c[2]; st.c[3] = FIN[finish];
  const r = finish === 'glassy' ? [0.1, 0.2] : ROUGH[finish];
  st.e[0] = Math.round(r[0] * 255); st.e[1] = Math.round(r[1] * 255); st.e[2] = Math.round(ao * 255); st.e[3] = Math.round(wear * 255);
}

const LIT = { office: 0, busy: 1, always: 2, never: 3 } as const;

/** Mullion colour and face width for the glass shader's distant lines (set per pane by the facade systems). */
function setFrame(st: Stream, hex: string, w: number): void {
  const c = rgbHex(hex);
  st.e2[0] = c[0]; st.e2[1] = c[1]; st.e2[2] = c[2]; st.e2[3] = Math.min(255, Math.round(w / 0.005));
}

function setGlass(st: Stream, g: Glass, roomW: number, floorH: number, seed: number, flags: number): void {
  flags |= LIT[g.lit ?? 'office'] << 6;
  const c = rgbHex(g.tint);
  st.c[0] = c[0]; st.c[1] = c[1]; st.c[2] = c[2]; st.c[3] = Math.round((g.refl ?? 0.45) * 255);
  st.e[0] = Math.min(255, Math.round(roomW * 10)); st.e[1] = Math.min(255, Math.round(floorH * 20)); st.e[2] = seed & 255; st.e[3] = flags;
}

/** A planar facade panel: chord a->b of a run at a given run position, outward normal n. */
class Face {
  ax = 0; ay = 0; tx = 1; ty = 0; nx = 0; ny = -1; len = 1; u0 = 0;
  set(a: V2, b: V2, u0: number): this {
    this.ax = a[0]; this.ay = a[1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    this.len = Math.hypot(dx, dy) || 1e-6;
    this.tx = dx / this.len; this.ty = dy / this.len;
    this.nx = this.ty; this.ny = -this.tx;
    this.u0 = u0;
    return this;
  }
  /** the same panel moved `d` along its normal (negative = set back) */
  shifted(d: number): Face {
    const f = new Face();
    f.ax = this.ax + this.nx * d; f.ay = this.ay + this.ny * d;
    f.tx = this.tx; f.ty = this.ty; f.nx = this.nx; f.ny = this.ny; f.len = this.len; f.u0 = this.u0;
    return f;
  }
  X(s: number, d: number): number { return this.ax + this.tx * s + this.nx * d; }
  Z(s: number, d: number): number { return -(this.ay + this.ty * s + this.ny * d); }
}

/** Facade-plane quad at depth d, facing out (or in, `back`). uv: run metres and height above the datum. */
function fq(st: Stream, f: Face, s0: number, s1: number, h0: number, h1: number, d: number, g: number, back = false): void {
  if (s1 - s0 < 1e-4 || h1 - h0 < 1e-4) return;
  const x0 = f.X(s0, d), z0 = f.Z(s0, d), x1 = f.X(s1, d), z1 = f.Z(s1, d);
  if (!back) st.quad(x0, h0, z0, x1, h0, z1, x1, h1, z1, x0, h1, z0, f.u0 + s0, h0 - g, f.u0 + s1, h1 - g);
  else st.quad(x1, h0, z1, x0, h0, z0, x0, h1, z0, x1, h1, z1, f.u0 + s1, h0 - g, f.u0 + s0, h1 - g);
}

/** Glass pane with room-local uv. */
function gq(st: Stream, f: Face, s0: number, s1: number, h0: number, h1: number, d: number, uRoom: number, vFloor: number): void {
  if (s1 - s0 < 1e-4 || h1 - h0 < 1e-4) return;
  const x0 = f.X(s0, d), z0 = f.Z(s0, d), x1 = f.X(s1, d), z1 = f.Z(s1, d);
  st.quad(x0, h0, z0, x1, h0, z1, x1, h1, z1, x0, h1, z0, uRoom, vFloor, uRoom + (s1 - s0), vFloor + (h1 - h0));
}

// box faces
const F_FRONT = 1, F_LEFT = 2, F_RIGHT = 4, F_TOP = 8, F_BOTTOM = 16, F_BACK = 32;
const F_SIDES = F_FRONT | F_LEFT | F_RIGHT, F_ALL = 63;

/** Box in the facade frame: s along the panel, h height, d out from the facade plane. */
function box(st: Stream, f: Face, s0: number, s1: number, h0: number, h1: number, d0: number, d1: number, g: number, faces = F_ALL): void {
  if (faces & F_FRONT) fq(st, f, s0, s1, h0, h1, d1, g);
  if (faces & F_BACK) fq(st, f, s0, s1, h0, h1, d0, g, true);
  const X = (s: number, d: number) => f.X(s, d), Z = (s: number, d: number) => f.Z(s, d);
  const u = f.u0;
  if (faces & F_LEFT) {   // at s0, facing -t
    st.quad(X(s0, d0), h0, Z(s0, d0), X(s0, d1), h0, Z(s0, d1), X(s0, d1), h1, Z(s0, d1), X(s0, d0), h1, Z(s0, d0), u + s0 - (d1 - d0), h0 - g, u + s0, h1 - g);
  }
  if (faces & F_RIGHT) {  // at s1, facing +t
    st.quad(X(s1, d1), h0, Z(s1, d1), X(s1, d0), h0, Z(s1, d0), X(s1, d0), h1, Z(s1, d0), X(s1, d1), h1, Z(s1, d1), u + s1, h0 - g, u + s1 + (d1 - d0), h1 - g);
  }
  if (faces & F_TOP) {    // at h1, facing up
    st.quad(X(s0, d1), h1, Z(s0, d1), X(s1, d1), h1, Z(s1, d1), X(s1, d0), h1, Z(s1, d0), X(s0, d0), h1, Z(s0, d0), u + s0, d1, u + s1, d0);
  }
  if (faces & F_BOTTOM) { // at h0, facing down
    st.quad(X(s0, d0), h0, Z(s0, d0), X(s1, d0), h0, Z(s1, d0), X(s1, d1), h0, Z(s1, d1), X(s0, d1), h0, Z(s0, d1), u + s0, d0, u + s1, d1);
  }
}

/** Straight member of square section w between two points of the facade frame (s, h, d): four side faces. */
function beam(st: Stream, f: Face, s0: number, h0: number, d0: number, s1: number, h1: number, d1: number, w: number, g: number): void {
  const P = (s: number, h: number, d: number): [number, number, number] => [f.X(s, d), h, f.Z(s, d)];
  const a = P(s0, h0, d0), b = P(s1, h1, d1);
  let ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2];
  const al = Math.hypot(ax, ay, az) || 1;
  ax /= al; ay /= al; az /= al;
  // u: the facade normal made perpendicular to the axis; v = axis x u
  let ux = f.nx, uy = 0, uz = -f.ny;
  const du = ux * ax + uy * ay + uz * az;
  ux -= du * ax; uy -= du * ay; uz -= du * az;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  const vx = ay * uz - az * uy, vy = az * ux - ax * uz, vz = ax * uy - ay * ux;
  const r = w / 2;
  const sides: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (const [cu, cv] of sides) {
    // face centred on direction (cu * u + cv * v), spanned by the perpendicular in-plane direction
    const ox = (cu * ux + cv * vx) * r, oy = (cu * uy + cv * vy) * r, oz = (cu * uz + cv * vz) * r;
    const px = (-cv * ux + cu * vx) * r, py = (-cv * uy + cu * vy) * r, pz = (-cv * uz + cu * vz) * r;
    // corners counter-clockwise seen from outside (normal = o direction)
    const c0: [number, number, number] = [a[0] + ox - px, a[1] + oy - py, a[2] + oz - pz];
    const c1: [number, number, number] = [a[0] + ox + px, a[1] + oy + py, a[2] + oz + pz];
    const c2: [number, number, number] = [b[0] + ox + px, b[1] + oy + py, b[2] + oz + pz];
    const c3: [number, number, number] = [b[0] + ox - px, b[1] + oy - py, b[2] + oz - pz];
    // check winding against the outward direction and flip if needed
    const ex = c2[0] - c0[0], ey = c2[1] - c0[1], ez = c2[2] - c0[2], fx = c3[0] - c1[0], fy = c3[1] - c1[1], fz = c3[2] - c1[2];
    const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
    const u0 = f.u0 + s0;
    if (nx * ox + ny * oy + nz * oz >= 0) st.quad(...c0, ...c1, ...c2, ...c3, u0, h0 - g, u0 + w, h1 - g);
    else st.quad(...c1, ...c0, ...c3, ...c2, u0, h0 - g, u0 + w, h1 - g);
  }
}

/** Horizontal polygon (with holes) at height y, facing up or down; uv = world metres. */
function cap(st: Stream, outer: V2[], holes: V2[][], y: number, up: boolean): void {
  const flat: number[] = [], hi: number[] = [];
  for (const p of outer) flat.push(p[0], p[1]);
  for (const h of holes) { hi.push(flat.length / 2); for (const p of h) flat.push(p[0], p[1]); }
  const tris = earcut(flat, hi.length ? hi : undefined, 2);
  const base = st.vertexCount;
  for (let i = 0; i < flat.length; i += 2) st.vert(flat[i], y, -flat[i + 1]);
  for (let i = 0; i < tris.length; i += 3) {
    // a triangle counter-clockwise in local x, y faces up in three.js axes
    const a = tris[i], b = tris[i + 1], cc = tris[i + 2];
    const ccw = (flat[b * 2] - flat[a * 2]) * (flat[cc * 2 + 1] - flat[a * 2 + 1]) - (flat[b * 2 + 1] - flat[a * 2 + 1]) * (flat[cc * 2] - flat[a * 2]) > 0;
    if (ccw === up) st.tri(base + a, base + b, base + cc);
    else st.tri(base + a, base + cc, base + b);
  }
}

function sideMatches(side: Side | undefined, run: Run, idx: number, runs: Run[]): boolean {
  if (!side || side === 'all') return true;
  if (typeof side === 'object' && 'runs' in side) return side.runs.includes(idx);
  if (side === 'longest') return run.len >= Math.max(...runs.map((r) => r.len)) - 0.01;
  if (side === 'shortest') return run.len <= Math.min(...runs.map((r) => r.len)) + 0.01;
  const nl = Math.hypot(run.normal[0], run.normal[1]);
  if (nl < 0.3) return false;
  const b = bearing(run.normal);
  const COMPASS: Record<string, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };
  const target = typeof side === 'object' ? side.facing : COMPASS[side];
  const spread = typeof side === 'object' ? side.spread ?? 50 : 50;
  const dd = Math.abs(((b - target + 540) % 360) - 180);
  return dd <= spread;
}

function pickSkin(rules: SkinRule[], floor: number, run: Run, idx: number, runs: Run[]): Skin | null {
  for (const r of rules) {
    if (r.floors && (floor < r.floors[0] || floor > r.floors[1])) continue;
    if (!sideMatches(r.sides, run, idx, runs)) continue;
    return r.skin;
  }
  return null;
}

function dominantColour(s: Skin): string {
  switch (s.kind) {
    case 'curtain': return s.mullion;
    case 'punched': return s.wall;
    case 'ribbon': return s.band;
    case 'frame': return s.frame;
    case 'solid': return s.wall;
    case 'diagrid': return s.colour;
    case 'mosaic': return s.colours[0];
    case 'open': return s.fasciaColour;
    case 'shops': return s.pier;
  }
}

// ------------------------------------------------------------------------------------------------ facade systems

interface Bay {
  f: Face;
  /** floor index, floor bottom and top (m), storey height used by the rooms */
  floor: number;
  y0: number;
  y1: number;
  /** half spandrel shares at the bottom and top of this floor (curtain walls) */
  first: boolean;
  last: boolean;
  /** run metres at the start of this bay, and the bay's index along the run */
  uRun: number;
  k: number;
  runIdx: number;
  /** tan(turn / 2) at the run's start corner (first bay) and end corner (last bay), 0 elsewhere: a plane set back by
   *  r is trimmed by r * trim so neighbouring runs' set-back planes meet instead of crossing */
  trimA: number;
  trimB: number;
}

/** One bay rectangle [s0, s1] of one floor, built by its system. Run-level verticals (mullions at bay edges, columns)
 *  are emitted separately by `verticals`. */
function emitBay(c: Ctx, skin: Skin, b: Bay, s0: number, s1: number, h0: number, h1: number): void {
  switch (skin.kind) {
    case 'curtain': return curtainBay(c, skin, b, s0, s1, h0, h1);
    case 'punched': return punchedBay(c, skin, b, s0, s1, h0, h1);
    case 'ribbon': return ribbonBay(c, skin, b, s0, s1, h0, h1);
    case 'frame': return frameBay(c, skin, b, s0, s1, h0, h1);
    case 'solid': return solidBay(c, skin, b, s0, s1, h0, h1);
    case 'diagrid': return diagridBay(c, skin, b, s0, s1, h0, h1);
    case 'mosaic': return mosaicBay(c, skin, b, s0, s1, h0, h1);
    case 'open': return openBay(c, skin, b, s0, s1, h0, h1);
    case 'shops': return shopsBay(c, skin, b, s0, s1, h0, h1);
  }
}

let shopRooms = false;
/** at the worker's init (Quality.shopRoom): an open shop's inside is a stocked room drawn by the glass's shader */
export function setShopRooms(on: boolean): void { shopRooms = on; }
/** a shop's opening [a, e] from its floor h0 to its head as one pane whose pixels look into its stocked room (src/render/
 *  heroMaterial.ts gShop, src/render/shopStock.ts): the spandrel's and the rail's flags together say so, its colour bytes
 *  what it sells, how full, its bay, and whether there is glass in it */
function shopRoomPane(c: Ctx, b: Bay, f: Face, a: number, e: number, h0: number, h1: number, d: number, glazed: boolean): void {
  const num = shopNumber(c.seed), k = (b.runIdx * 5 + b.k) & 63, st = c.gl;
  if (glazed) setFrame(st, '#3b3e42', 0.06); else setFrame(st, '#000000', 0);
  setGlass(st, { tint: '#ffffff', refl: 0, lit: 'always' }, e - a, h1 - h0, num, 48);
  st.c[0] = 20 + 40 * (c.shops?.sells ?? shopSells(num, k)); st.c[1] = Math.round(255 * (c.shops?.stock ?? 0.65 + 0.35 * rand01(c.seed, 311))); st.c[2] = k * 4; st.c[3] = glazed ? 255 : 0;
  gq(st, f, a, e, h0, h1, d, 0, 0);
}

const SHUTTERS = ['#8d9196', '#6f7f8f', '#5f7a62', '#8a4e3f', '#9aa0a6', '#4f6d8f'];
/** a building's shop gates by its seed, as the city's shops' (src/gen/buildingDetail.ts shopKind) */
function shopKindOf(seed: number): number {
  const r = rand01(seed, 177);
  return r < 0.24 ? 0 : r < 0.54 ? 1 : r < 0.64 ? 2 : r < 0.84 ? 3 : 4;
}

/** One shop of a row: piers either side, a lintel band over the opening, and in the opening a roller shutter (part or
 *  all the way down, its coil box at the head), the dark inside of an open shop, or a glazed front. Above the opening
 *  height (a tall ground storey) the pier colour carries on as the sign band. */
function shopsBay(c: Ctx, sk: ShopsSkin, b: Bay, s0: number, s1: number, h0: number, h1: number): void {
  const f = b.f, g = c.g;
  const fin = sk.finish ?? 'render';
  const pw = Math.min(sk.pierW ?? 0.45, (s1 - s0) * 0.3);
  const a = s0 + pw / 2, e = s1 - pw / 2;
  const top = Math.min(h1 - 0.25, b.y0 + (sk.openH ?? 2.9));
  if (e - a < 0.8 || top - h0 < 1.6) { solidBay(c, { kind: 'solid', wall: sk.pier, finish: fin }, b, s0, s1, h0, h1); return; }
  const r = hash(c.seed, b.runIdx * 131 + b.k, 77);
  const pick = (r & 1023) / 1024;
  const closed = sk.closed ?? 0.3, glazed = sk.glazed ?? 0.15;
  const rv = 0.22;
  // piers and the band over the opening
  setOpaque(c.op, sk.pier, fin, 1, 0.45);
  fq(c.op, f, s0, a, h0, h1, 0, g);
  fq(c.op, f, e, s1, h0, h1, 0, g);
  fq(c.op, f, a, e, top, h1, 0, g);
  setOpaque(c.dt, sk.pier, fin, 0.6, 0.45);
  revealQuads(c.dt, f, a, e, h0, top, -rv, g);
  if (pick < glazed) {
    // a glazed shopfront, lit inside (its light reaches the pavement at night)
    if (shopRooms) shopRoomPane(c, b, f, a, e, h0 + 0.35, top - 0.1, -rv + 0.05, true);
    else {
      setFrame(c.gl, '#3b3e42', 0.06);
      setGlass(c.gl, { tint: '#9fb0b4', refl: 0.2, lit: 'always' }, e - a, b.y1 - b.y0, hash(c.seed, b.k, b.runIdx), 1);
      gq(c.gl, f, a, e, h0 + 0.35, top - 0.1, -rv + 0.05, 0, 0.35);
    }
    setOpaque(c.op, '#3b3e42', 'metal', 0.9);
    fq(c.op, f, a, e, h0, h0 + 0.35, -rv + 0.04, g);
    fq(c.op, f, a, e, top - 0.1, top, -rv + 0.04, g);
    return;
  }
  // with the gate models: the opening's gate (its record, in the detail pass), the inside behind it to the head
  if (c.shops) {
    const sh = c.shops, mid = (a + e) / 2, fr = f.shifted(-rv);
    if (sh.out) {
      const kind = sh.kind ?? sk.gates ?? shopKindOf(c.seed), open = sh.open !== undefined ? ((r >>> 12) & 1023) / 1024 < sh.open : pick >= glazed + closed;
      const hc = Math.max(0, Math.min(31, Math.round((top - h0 - 2.0) * 10)));
      sh.out.push(31, fr.X(mid, 0), -fr.Z(mid, 0), h0, Math.atan2(f.nx, f.ny),
        kind | (open ? 8 : 0) | (Math.min(127, Math.round((e - a) * 20)) << 4) | (hc << 11) | ((c.seed & 255) << 16));
    }
    if (shopRooms) { shopRoomPane(c, b, f, a, e, h0, top, -rv - 0.02, false); return; }
    setOpaque(c.op, sk.inside ?? '#3a3532', 'render', 0.35, 0.6);
    fq(c.op, f, a, e, h0, top, -rv - 1.2, g);
    revealQuads(c.dt, f.shifted(-rv), a, e, h0, top, -1.2, g);
    return;
  }
  // how far down the shutter is: shut, or rolled up to somewhere near the head
  const down = pick < glazed + closed ? 1 : 0.06 + ((r >>> 10) & 7) * 0.025;
  const sy = top - (top - h0) * down;
  setOpaque(c.op, sk.inside ?? '#3a3532', 'render', 0.35, 0.6);
  if (sy > h0 + 0.01) fq(c.op, f, a, e, h0, sy, -rv - 1.2, g);
  // the dark inside's side walls and ceiling, so an open shop reads as a room from an angle
  if (sy > h0 + 0.01) revealQuads(c.dt, f.shifted(-rv), a, e, h0, sy, -1.2, g);
  const shutters = sk.shutters ?? SHUTTERS;
  setOpaque(c.op, shutters[(r >>> 14) % shutters.length], 'ribbed', 0.95, 0.5);
  fq(c.op, f, a, e, sy, top, -rv + 0.06, g);
  setOpaque(c.dt, '#5d5f62', 'metal', 0.8);
  box(c.dt, f, a, e, top - 0.32, top, -rv + 0.06, -rv + 0.2, g, F_FRONT | F_BOTTOM);
}

function openBay(c: Ctx, sk: OpenSkin, b: Bay, s0: number, s1: number, h0: number, h1: number): void {
  if (!b.last) return;
  // the fascia band around the top, facing out and in, with its stripe; the underside comes with the roof
  const f = b.f, g = c.g;
  setOpaque(c.op, sk.fasciaColour, 'acp', 1, 0.25);
  box(c.op, f, s0, s1, h1 - sk.fascia, h1, -0.15, 0.05, g, F_FRONT | F_BACK | F_BOTTOM);
  if (sk.stripe) {
    setOpaque(c.op, sk.stripe, 'acp', 1, 0.2);
    fq(c.op, f, s0, s1, h1 - sk.fascia * 0.62, h1 - sk.fascia * 0.38, 0.06, g);
  }
  void h0;
}

function diagridBay(c: Ctx, sk: DiagridSkin, b: Bay, s0: number, s1: number, h0: number, h1: number): void {
  const f = b.f, g = c.g;
  const fin = sk.finish ?? 'concrete';
  const lean = sk.lean ?? 0;
  // slab at the bottom of every floor, projecting, deep enough to show its underside up to the set-back glass
  setOpaque(c.op, sk.colour, fin, 1, 0.55);
  // slab edges run on past convex corners by their projection so neighbouring runs' slabs meet (a mitre)
  const ea = sk.slabD * b.trimA, eb = sk.slabD * b.trimB;
  box(c.op, f, s0 - ea, s1 + eb, h0 - sk.slabH, h0, -sk.recess, sk.slabD, g, F_FRONT | F_TOP | F_BOTTOM);
  if (b.last) box(c.op, f, s0 - ea, s1 + eb, h1 - sk.slabH, h1, -sk.recess + lean, sk.slabD + lean, g, F_FRONT | F_TOP | F_BOTTOM);
  // glass well behind
  emitBay(c, sk.infill, { ...b, f: f.shifted(-sk.recess) }, s0 + sk.recess * b.trimA, s1 - sk.recess * b.trimB, h0, h1 - (b.last ? sk.slabH : 0));
  // one diagonal per bay, alternating with the floor so the struts read as Vs and inverted Vs
  const up = (b.k + b.floor) % 2 === 0;
  const dm = sk.slabD * 0.45;
  setOpaque(c.op, sk.colour, fin, 0.95, 0.5);
  if (up) beam(c.op, f, s0, h0, dm, s1, h1 - sk.slabH, dm + lean, sk.strut, g);
  else beam(c.op, f, s1, h0, dm, s0, h1 - sk.slabH, dm + lean, sk.strut, g);
}

function mosaicBay(c: Ctx, sk: MosaicSkin, b: Bay, s0: number, s1: number, h0: number, h1: number): void {
  const f = b.f, g = c.g;
  const fin = sk.finish ?? 'acp';
  const rows = Math.max(1, sk.rows ?? 2);
  const col = (r: number) => sk.colours[hash(c.seed, b.runIdx * 977 + b.k, b.floor * 7 + r) % sk.colours.length];
  const w = sk.windows;
  const every = w ? Math.max(1, w.every) : 0;
  const hasWin = !!w && ((b.k + (w.stagger ? b.floor * Math.ceil(every / 2) : 0)) % every === 0);
  if (!hasWin) {
    const ch = (h1 - h0) / rows;
    const off = sk.stagger && b.k % 2 === 1 ? ch / 2 : 0;
    for (let r = off > 0 ? -1 : 0; r < rows; r++) {
      const a = Math.max(h0, h0 + off + r * ch), e = Math.min(h1, h0 + off + (r + 1) * ch);
      if (e - a < 0.01) continue;
      setOpaque(c.op, col(r + 1), fin, 1, 0.2);
      // alternate cells stand 15 mm proud so the joints catch the light
      fq(c.op, f, s0, s1, a, e, ((b.k + r + 2) % 2) * 0.015, g);
    }
    return;
  }
  // a window column: one colour around a recessed window
  const ww = Math.min(w!.w, s1 - s0 - 0.1);
  const pun: PunchedSkin = { kind: 'punched', wall: col(0), finish: fin, module: s1 - s0, win: [ww, w!.h], sill: w!.sill, reveal: 0.12, frame: w!.frame, glass: w!.glass, sillBox: false, lights: 1 };
  punchedBay(c, pun, b, s0, s1, h0, h1);
}

function curtainBay(c: Ctx, sk: CurtainSkin, b: Bay, s0: number, s1: number, h0: number, h1: number): void {
  const f = b.f, g = c.g;
  const mw = sk.flush ? 0.025 : sk.mullionW ?? 0.07;
  const md = sk.flush ? 0.012 : sk.mullionD ?? 0.12;
  // each floor carries its own halves of the spandrel bands at its bottom and top slab lines
  const sp = sk.spandrel?.h ?? 0;
  const gb = h0 + (b.first ? 0 : sp / 2), gt = h1 - (b.last ? 0 : sp / 2);
  // panes within the bay at the module (a bay usually is one pane; frame infill subdivides)
  const m = Math.max(1, Math.round((s1 - s0) / sk.module));
  const pw = (s1 - s0) / m;
  const roomPanes = Math.max(1, sk.glass.roomPanes ?? 3);
  const roomW = pw * roomPanes;
  const fh = b.y1 - b.y0;
  const rooms = sk.glass.rooms !== false ? 1 : 0;
  for (let i = 0; i < m; i++) {
    const a = s0 + i * pw, e = a + pw;
    const paneIdx = b.k * m + i;
    const roomIdx = Math.floor(paneIdx / roomPanes);
    const uRoom = (paneIdx - roomIdx * roomPanes) * pw;
    setFrame(c.gl, sk.mullion, mw);
    setGlass(c.gl, sk.glass, roomW, fh, hash(c.seed, b.floor, roomIdx, b.runIdx), rooms | ((roomPanes - 1) << 1));
    gq(c.gl, f, a, e, gb, gt, 0, uRoom, gb - b.y0);
    if (sp > 0) {
      const bands: [number, number][] = [];
      if (gb > h0 + 1e-3) bands.push([h0, gb]);
      if (gt < h1 - 1e-3) bands.push([gt, h1]);
      for (const [q0, q1] of bands) {
        if (sk.spandrel!.glass) {
          setGlass(c.gl, { tint: sk.spandrel!.colour, refl: sk.glass.refl }, roomW, fh, 0, 16);
          gq(c.gl, f, a, e, q0, q1, 0, uRoom, q0 - b.y0);
        } else {
          setOpaque(c.op, sk.spandrel!.colour, 'acp', 1);
          fq(c.op, f, a, e, q0, q1, 0, g);
        }
      }
    }
    // interior mullions (bay-edge mullions come from `verticals`)
    if (i > 0) {
      setOpaque(c.dt, sk.mullion, 'metal');
      box(c.dt, f, a - mw / 2, a + mw / 2, h0, h1, 0, md, g, F_SIDES);
    }
  }
  // transom at the slab line (the top of this floor) and an optional extra transom (detail: fades out with distance,
  // the glass shader draws the lines beyond)
  setOpaque(c.dt, sk.mullion, 'metal');
  if (!b.last) box(c.dt, f, s0, s1, h1 - mw / 2, h1 + mw / 2, 0, md, g, F_FRONT | F_TOP | F_BOTTOM);
  if (b.first) box(c.dt, f, s0, s1, h0, h0 + mw, 0, md, g, F_FRONT | F_TOP);
  if (sk.transom && sk.transom < fh - 0.3) box(c.dt, f, s0, s1, b.y0 + sk.transom - mw / 2, b.y0 + sk.transom + mw / 2, 0, md * 0.8, g, F_FRONT | F_TOP | F_BOTTOM);
  if (sk.shades) {
    const at = b.y0 + (sk.shades.at ?? fh);
    setOpaque(c.op, sk.shades.colour, 'metal', 1);
    box(c.op, f, s0, s1, at - 0.06, at + 0.04, md, md + sk.shades.depth, g, F_FRONT | F_TOP | F_BOTTOM);
  }
}

function punchedBay(c: Ctx, sk: PunchedSkin, b: Bay, s0: number, s1: number, h0: number, h1: number): void {
  const f = b.f, g = c.g;
  const fin = sk.finish ?? 'render';
  const per = Math.max(1, sk.perModule ?? 1);
  const sub = (s1 - s0) / per;
  const [ww0, wh0] = sk.win;
  const ww = Math.min(ww0, sub - 0.3);
  const fh = b.y1 - b.y0;
  const wb = Math.max(h0 + 0.05, b.y0 + sk.sill), wt = Math.min(h1 - 0.15, wb + wh0);
  const rv = sk.reveal ?? 0.18;
  if (ww < 0.25 || wt - wb < 0.3) { solidBay(c, { kind: 'solid', wall: sk.wall, finish: fin }, b, s0, s1, h0, h1); return; }
  let prev = s0;
  for (let i = 0; i < per; i++) {
    const cx = s0 + (i + 0.5) * sub;
    const a = cx - ww / 2, e = cx + ww / 2;
    // wall around the opening
    setOpaque(c.op, sk.wall, fin, 1, 0.3);
    fq(c.op, f, prev, a, h0, h1, 0, g);
    fq(c.op, f, a, e, h0, wb, 0, g);
    fq(c.op, f, a, e, wt, h1, 0, g);
    prev = e;
    // reveals: sides, sill and head, darker inside. Detail: beyond the detail range a recess of 15 cm is under a pixel,
    // and these four quads were half of a punched facade's triangles in every pass and every shadow cascade
    setOpaque(c.dt, sk.wall, fin, 0.62);
    revealQuads(c.dt, f, a, e, wb, wt, -rv, g);
    // frame and glass
    const fw = 0.055;
    setOpaque(c.dt, sk.frame, 'metal', 0.9);
    const fd = -rv + 0.06;
    fq(c.dt, f, a, e, wb, wb + fw, fd, g);
    fq(c.dt, f, a, e, wt - fw, wt, fd, g);
    fq(c.dt, f, a, a + fw, wb + fw, wt - fw, fd, g);
    fq(c.dt, f, e - fw, e, wb + fw, wt - fw, fd, g);
    const lights = Math.max(1, sk.lights ?? (ww > 1.4 ? 2 : 1));
    for (let L = 1; L < lights; L++) {
      const xs = a + ((e - a) * L) / lights;
      fq(c.dt, f, xs - fw / 2, xs + fw / 2, wb + fw, wt - fw, fd, g);
    }
    if (sk.louvres) {
      // glass blades, each tilted out at the bottom: a thin strip catching the sky
      setOpaque(c.dt, '#b9c4c6', 'glassy', 0.9);
      const n = Math.max(2, sk.louvres), bh = (wt - wb - 2 * fw) / n;
      for (let L = 0; L < n; L++) {
        const y = wb + fw + (L + 0.5) * bh;
        fq(c.dt, f, a + fw, e - fw, y - bh * 0.32, y + bh * 0.32, fd + 0.02, g);
      }
    }
    if (sk.bars) {
      setOpaque(c.dt, sk.bars, 'metal', 0.85);
      const nb = Math.max(2, Math.round((e - a) / 0.14));
      for (let L = 1; L < nb; L++) {
        const xs = a + ((e - a) * L) / nb;
        fq(c.dt, f, xs - 0.012, xs + 0.012, wb, wt, 0.04, g);
      }
      fq(c.dt, f, a, e, wb + (wt - wb) * 0.5 - 0.015, wb + (wt - wb) * 0.5 + 0.015, 0.045, g);
    }
    const roomIdx = b.k * per + i;
    setFrame(c.gl, sk.frame, 0);
    setGlass(c.gl, sk.glass, sub, fh, hash(c.seed, b.floor, roomIdx, b.runIdx), (sk.glass.rooms !== false ? 1 : 0));
    gq(c.gl, f, a + fw, e - fw, wb + fw, wt - fw, -rv + 0.04, (sub - ww) / 2 + fw, wb + fw - b.y0);
    if (sk.sillBox !== false) {
      setOpaque(c.dt, sk.surround?.colour ?? sk.wall, fin, 1);
      box(c.dt, f, a - 0.06, e + 0.06, wb - 0.07, wb, -0.02, 0.05, g, F_FRONT | F_TOP | F_LEFT | F_RIGHT);
    }
    if (sk.surround) {
      const sw = sk.surround.w, sd = sk.surround.d ?? 0.05;
      setOpaque(c.op, sk.surround.colour, fin, 1);
      box(c.op, f, a - sw, a, wb, wt + sw, 0, sd, g, F_FRONT | F_LEFT | F_TOP);
      box(c.op, f, e, e + sw, wb, wt + sw, 0, sd, g, F_FRONT | F_RIGHT | F_TOP);
      box(c.op, f, a, e, wt, wt + sw, 0, sd, g, F_FRONT | F_TOP | F_BOTTOM);
    }
  }
  setOpaque(c.op, sk.wall, fin, 1, 0.3);
  fq(c.op, f, prev, s1, h0, h1, 0, g);
  if (sk.ledge && !b.last) {
    const lh = sk.ledge.h ?? 0.2;
    setOpaque(c.op, sk.ledge.colour ?? sk.wall, fin, 1, 0.45);
    box(c.op, f, s0 - sk.ledge.d * b.trimA, s1 + sk.ledge.d * b.trimB, h1 - lh, h1, 0, sk.ledge.d, g, F_FRONT | F_TOP | F_BOTTOM);
  }
}

/** The four inward-facing quads of a rectangular opening recessed to depth d (< 0). */
function revealQuads(st: Stream, f: Face, a: number, e: number, wb: number, wt: number, d: number, g: number): void {
  const X = (s: number, dd: number) => f.X(s, dd), Z = (s: number, dd: number) => f.Z(s, dd);
  const u = f.u0;
  // left jamb faces +t
  st.quad(X(a, 0), wb, Z(a, 0), X(a, d), wb, Z(a, d), X(a, d), wt, Z(a, d), X(a, 0), wt, Z(a, 0), u + a, wb - g, u + a - d, wt - g);
  // right jamb faces -t
  st.quad(X(e, d), wb, Z(e, d), X(e, 0), wb, Z(e, 0), X(e, 0), wt, Z(e, 0), X(e, d), wt, Z(e, d), u + e, wb - g, u + e - d, wt - g);
  // sill faces up
  st.quad(X(a, 0), wb, Z(a, 0), X(e, 0), wb, Z(e, 0), X(e, d), wb, Z(e, d), X(a, d), wb, Z(a, d), u + a, 0, u + e, -d);
  // head faces down
  st.quad(X(a, d), wt, Z(a, d), X(e, d), wt, Z(e, d), X(e, 0), wt, Z(e, 0), X(a, 0), wt, Z(a, 0), u + a, 0, u + e, -d);
}

function ribbonBay(c: Ctx, sk: RibbonSkin, b: Bay, s0: number, s1: number, h0: number, h1: number): void {
  const f = b.f, g = c.g;
  const fin = sk.finish ?? 'acp';
  const bd = sk.bandD ?? 0.08;
  const gb = Math.max(h0, b.y0 + sk.sill), gt = Math.min(h1, gb + sk.glassH);
  const fh = b.y1 - b.y0;
  setOpaque(c.op, sk.band, fin, 1, 0.2);
  if (gb > h0 + 0.01) box(c.op, f, s0, s1, h0, gb, 0, bd, g, F_FRONT | F_TOP);
  if (gt < h1 - 0.01) box(c.op, f, s0, s1, gt, h1, 0, bd, g, F_FRONT | F_BOTTOM);
  const m = Math.max(1, Math.round((s1 - s0) / sk.module));
  const pw = (s1 - s0) / m;
  for (let i = 0; i < m; i++) {
    const a = s0 + i * pw;
    const idx = b.k * m + i;
    const roomIdx = Math.floor(idx / 3);
    setFrame(c.gl, sk.mullion, 0.06);
    setGlass(c.gl, sk.glass, pw * 3, fh, hash(c.seed, b.floor, roomIdx, b.runIdx), (sk.glass.rooms !== false ? 1 : 0) | (2 << 1));
    gq(c.gl, f, a, a + pw, gb, gt, -0.02, (idx - roomIdx * 3) * pw, gb - b.y0);
    if (i > 0) {
      setOpaque(c.dt, sk.mullion, 'metal');
      box(c.dt, f, a - 0.03, a + 0.03, gb, gt, -0.02, 0.05, g, F_SIDES);
    }
  }
}

function frameBay(c: Ctx, sk: FrameSkin, b: Bay, s0: number, s1: number, h0: number, h1: number): void {
  const f = b.f, g = c.g;
  const fin = sk.finish ?? 'concrete';
  const rec = sk.recess ?? 0;
  // slab edge band at the top of this floor (the bottom of the next); the ground's base band comes from the plinth.
  // With a set-back infill the slab runs back to it, so its underside shows.
  setOpaque(c.op, sk.frame, fin, rec > 0.5 ? 0.85 : 1, 0.35);
  const hs = sk.slabH / 2;
  const ea = sk.slabD * b.trimA, eb = sk.slabD * b.trimB;
  if (!b.last) box(c.op, f, s0 - ea, s1 + eb, h1 - hs, h1 + hs, -rec, sk.slabD, g, F_FRONT | F_TOP | F_BOTTOM);
  else box(c.op, f, s0 - ea, s1 + eb, h1 - sk.slabH, h1, -rec, sk.slabD, g, F_FRONT | F_TOP | F_BOTTOM);
  // infill between the columns and slab bands
  const cw = sk.colW / 2;
  const fi = rec > 0 ? { ...b, f: f.shifted(-rec) } : b;
  emitBay(c, sk.infill, fi, s0 + (rec > 0 ? rec * b.trimA : cw), s1 - (rec > 0 ? rec * b.trimB : cw), h0 + (b.first ? 0 : hs), h1 - (b.last ? sk.slabH : hs));
}

function solidBay(c: Ctx, sk: SolidSkin, b: Bay, s0: number, s1: number, h0: number, h1: number): void {
  setOpaque(c.op, sk.wall, sk.finish ?? 'render', 1, 0.25);
  fq(c.op, b.f, s0, s1, h0, h1, 0, c.g);
  if (sk.panel) {
    // recessed joints as thin dark strips just proud of the wall
    const [pw, ph] = sk.panel;
    setOpaque(c.op, sk.joint ?? '#2b2d30', 'metal', 0.6);
    const nH = Math.max(1, Math.round((h1 - h0) / ph));
    for (let k = 1; k < nH; k++) {
      const y = h0 + ((h1 - h0) * k) / nH;
      fq(c.op, b.f, s0, s1, y - 0.008, y + 0.008, 0.003, c.g);
    }
    const nW = Math.max(1, Math.round((s1 - s0) / pw));
    for (let k = 1; k < nW; k++) {
      const x = s0 + ((s1 - s0) * k) / nW;
      fq(c.op, b.f, x - 0.008, x + 0.008, h0, h1, 0.003, c.g);
    }
  }
}

/** Run-level verticals at bay edges: curtain mullions and fins, frame columns. */
function verticals(c: Ctx, skin: Skin, f: Face, k: number, n: number, closed: boolean, h0: number, h1: number, atEnd: boolean, roofTop = false): void {
  const g = c.g;
  const s = atEnd ? f.len : 0;
  if (skin.kind === 'curtain') {
    const mw = skin.flush ? 0.025 : skin.mullionW ?? 0.07;
    const md = skin.flush ? 0.012 : skin.mullionD ?? 0.12;
    setOpaque(c.dt, skin.mullion, 'metal');
    box(c.dt, f, s - mw / 2, s + mw / 2, h0, h1, 0, md, g, F_SIDES);
    if (skin.fins && k % Math.max(1, skin.fins.every) === 0) {
      const fw = skin.fins.w ?? 0.1;
      setOpaque(c.op, skin.fins.colour, 'metal', 1);
      const above = roofTop ? skin.fins.above ?? 0 : 0;
      box(c.op, f, s - fw / 2, s + fw / 2, h0, h1 + above, md, md + skin.fins.depth, g, F_SIDES | (above > 0 ? F_TOP : 0));
      // crown blades rise past the parapet as their own full-depth plates
      if (above > 0) box(c.op, f, s - fw / 2, s + fw / 2, h1, h1 + above, -0.4, md, g, F_LEFT | F_RIGHT | F_TOP);
    }
  } else if (skin.kind === 'open') {
    setOpaque(c.op, skin.colour, 'metal', 1, 0.3);
    const cw = skin.colW;
    box(c.op, f, s - cw / 2, s + cw / 2, h0 - 0.5, h1 - skin.fascia, -cw - 0.4, -0.4, g, F_ALL & ~F_TOP);
  } else if (skin.kind === 'frame') {
    setOpaque(c.op, skin.frame, skin.finish ?? 'concrete', 1, 0.35);
    box(c.op, f, s - skin.colW / 2, s + skin.colW / 2, h0, h1, -(skin.recess ?? 0), skin.colD, g, F_SIDES);
  } else if (skin.kind === 'punched' && skin.pilaster) {
    const p = skin.pilaster;
    setOpaque(c.op, p.colour, skin.finish ?? 'render', 1, 0.35);
    box(c.op, f, s - p.w / 2, s + p.w / 2, h0, h1, 0, p.d ?? 0.08, g, F_SIDES);
  }
  void n; void closed;
}

// ------------------------------------------------------------------------------------------------ building

export interface Built { tris: number }

/** Builds one authored building into the chunk's opaque and glass streams. */
export function buildHero(spec: HeroSpec, site: Site, op: Stream, dt: Stream, gl: Stream): void {
  const c: Ctx = { op, dt, gl, seed: site.seed, g: site.g, party: spec.party === false || !site.party?.length ? undefined : site.party, shops: site.shops };
  const floorH = spec.floorH ?? DEF_FLOOR, groundH = spec.groundH ?? DEF_GROUND;
  const base = site.g + (spec.plinth ?? 0);
  const floorY = (f: number) => (f <= 0 ? base : base + groundH + (f - 1) * floorH);
  const top = floorY(spec.floors);
  let ring = cleanRing(site.ring);
  if (spec.round) ring = roundRing(ring, spec.round);
  const tiers: Tier[] = spec.tiers?.length ? fillTiers(spec.tiers, spec.floors) : [{ floors: [0, spec.floors - 1] }];

  // plinth from below the lowest ground to the ground floor
  const bottomOutline = tierOutline(ring, tiers[0]);
  if (base - site.gmin > -0.2 && !spec.skin.every((r) => r.skin.kind === 'open')) {
    const runs = splitRuns(bottomOutline);
    const f = new Face();
    setOpaque(op, spec.plinthWall?.colour ?? '#8d8a84', spec.plinthWall?.finish ?? 'concrete', 0.9, 0.5);
    for (const r of runs) {
      for (let i = 1; i < r.pts.length; i++) {
        f.set(r.pts[i - 1], r.pts[i], r.cum[i - 1]);
        fq(op, f, 0, f.len, site.gmin - 0.6, base, 0, site.g);
      }
    }
  }

  let prevOutline: V2[] | null = null, prevTop = base;
  tiers.forEach((tier) => {
    const outline = tierOutline(ring, tier);
    const fA = Math.max(0, tier.floors[0]), fB = Math.min(spec.floors - 1, tier.floors[1]);
    const y0 = floorY(fA), y1 = floorY(fB + 1);
    // setback terrace or cantilever soffit where this tier meets the one below
    if (prevOutline && tier.cut) {
      // a terrace: the floor below shows where this tier is cut back; whole caps (the overlap is inside), then a
      // planted deck and a glass rail around the exposed strip (the edges of the lower outline this tier left)
      setOpaque(op, '#a7a39b', 'concrete', 1, 0.4);
      cap(op, prevOutline, [], prevTop, true);
      setOpaque(op, dominantColour(spec.skin[spec.skin.length - 1].skin), 'render', 0.75, 0.4);
      cap(op, outline, [], y0, false);
      terraceStrip(c, prevOutline, outline, prevTop, tier.cut.deck ?? '#6f8c52', tier.cut.rail ?? '#f3f2ee');
    } else if (prevOutline && tier.shift) {
      // a sideways step: the lower tier's roof and this tier's underside, each whole (the overlap is inside the building)
      setOpaque(op, '#a7a39b', 'concrete', 1, 0.4);
      cap(op, prevOutline, [], prevTop, true);
      setOpaque(op, dominantColour(spec.skin[0].skin), 'concrete', 0.7, 0.4);
      cap(op, outline, [], y0, false);
    } else if (prevOutline) {
      const grows = Math.abs(signedArea2(outline)) > Math.abs(signedArea2(prevOutline));
      setOpaque(op, grows ? dominantColour(spec.skin[0].skin) : '#a7a39b', 'concrete', grows ? 0.7 : 1, 0.4);
      if (grows) cap(op, outline, [prevOutline.slice().reverse()], y0, false);
      else {
        cap(op, prevOutline, [outline.slice().reverse()], prevTop, true);
        parapet(c, prevOutline, prevTop, 1.05, '#d8d4cc');
      }
    }
    const col = spec.ground?.colonnade;
    if (col && fA === 0 && col.inset > 0.05) {
      // the ground floor set back behind columns standing on the outline, the floor above's underside between them
      const inner = offsetRing(outline, -col.inset);
      emitVolume(c, spec, inner, tier.skin ?? spec.skin, 0, 0, floorY, fB === 0 && spec.floors === 1);
      colonnade(c, outline, inner, col, floorY(0), floorY(1));
      if (fB >= 1) emitVolume(c, spec, outline, tier.skin ?? spec.skin, 1, fB, floorY, fB === spec.floors - 1);
    } else {
      emitVolume(c, spec, outline, tier.skin ?? spec.skin, fA, fB, floorY, fB === spec.floors - 1);
    }
    if (tier.cap) {
      const capOut = offsetRing(outline, tier.cap.d);
      const h = tier.cap.h ?? 0.35;
      setOpaque(op, tier.cap.colour, 'concrete', 1, 0.3);
      cap(op, capOut, [outline.slice().reverse()], y1, true);
      cap(op, capOut, [outline.slice().reverse()], y1 - h, false);
      ringBand(c, capOut, y1 - h, y1, 0);
    }
    prevOutline = outline;
    prevTop = y1;
  });

  const lastColour = dominantColour(spec.skin[spec.skin.length - 1].skin);
  emitRoof(c, prevOutline ?? ring, top, spec.roof ?? {}, lastColour);
  if (spec.skin.every((r) => r.skin.kind === 'open')) {
    const sk = spec.skin[0].skin as OpenSkin;
    setOpaque(op, '#d9d9d6', 'metal', 0.85, 0.2);
    cap(op, prevOutline ?? ring, [], top - 0.3, false);
    // lights under the canopy at night come with the lighting task; for now a lighter underside
    void sk;
  }

  // extra volumes: towers on podiums, glass blocks, wings
  for (const part of spec.parts ?? []) {
    const outline = partOutline(ring, part);
    const fA = Math.max(0, part.floors[0]), fB = part.floors[1];
    const pb = part.base ?? fA;
    const pY = part.floorH ? (f: number) => (f <= pb ? floorY(f) : floorY(pb) + (f - pb) * part.floorH!) : floorY;
    const ptop = pY(fB + 1);
    emitVolume(c, spec, outline, part.skin ?? spec.skin, fA, fB, pY, true);
    if (fA > 0) {
      setOpaque(op, '#9c9890', 'concrete', 0.8, 0.4);
      cap(op, outline, [], pY(fA), false);
    }
    emitRoof(c, outline, ptop, part.roof ?? { parapet: 0.9 }, part.skin ? dominantColour(part.skin[0].skin) : lastColour);
    for (const bal of part.balconies ?? []) balconiesOn(c, part.skin ?? spec.skin, [{ outline, floors: [fA, fB] }], bal, pY, spec.floors);
  }
  for (const bl of spec.blades ?? []) blade(c, tierOutline(ring, tiers[0]), bl, floorY);
  if (spec.cranes) { const cen = centroid(ring); for (const cr of spec.cranes) crane(c, cen[0] + cr.at[0], cen[1] + cr.at[1], site.gmin, cr); }
  for (const t of spec.ground?.terrace ?? []) terrace(c, tierOutline(ring, tiers[0]), t, base, site.gmin);

  for (const ar of spec.ground?.arcade ?? []) arcade(c, tierOutline(ring, tiers[0]), ar, floorY);
  for (const bal of spec.balconies ?? []) balconies(c, spec, ring, tiers, bal, floorY);
  for (const can of spec.ground?.canopies ?? []) canopy(c, tierOutline(ring, tiers[0]), can, base);
}

/** Columns along an outline at the module, and the soffit over the set-back ground floor (GroundSpec.colonnade). */
function colonnade(c: Ctx, outline: V2[], inner: V2[], col: NonNullable<NonNullable<HeroSpec['ground']>['colonnade']>, y0: number, y1: number): void {
  setOpaque(c.op, col.colour, 'concrete', 0.75, 0.35);
  cap(c.op, outline, [inner.slice().reverse()], y1, false);
  setOpaque(c.op, col.colour, 'render', 1, 0.35);
  const runs = splitRuns(outline);
  const f = new Face();
  const w = col.colW;
  for (const run of runs) {
    const n = Math.max(1, Math.round(run.len / col.module));
    const pts = resample(run, n);
    // a column at every module point, the last one only on an open run (the next run starts with it)
    for (let k = 0; k < (run.closed ? n : n + 1); k++) {
      const p = pts[k], q = pts[Math.min(k + 1, n)], r = pts[Math.max(k - 1, 0)];
      f.set(k < n ? p : r, k < n ? q : p, 0);
      const s = k < n ? 0 : f.len;
      box(c.op, f, s - w / 2, s + w / 2, y0 - 0.3, y1, -w, 0, c.g, F_SIDES | F_BACK);
    }
  }
}

/** Tiers in floor order with any floors they leave out (below the first, between two, above the last) given a plain
 *  tier of their own: a spec that only describes its set-back top floors would otherwise float them over nothing. */
function fillTiers(given: Tier[], floors: number): Tier[] {
  const out: Tier[] = [];
  let next = 0;
  for (const t of [...given].sort((a, b) => a.floors[0] - b.floors[0])) {
    if (t.floors[0] > next) out.push({ floors: [next, t.floors[0] - 1] });
    out.push(t);
    next = Math.max(next, t.floors[1] + 1);
  }
  if (next <= floors - 1) out.push({ floors: [next, floors - 1] });
  return out;
}

function signedPerimeter(r: V2[]): number {
  let l = 0;
  for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; l += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return l;
}

function pointAlong(r: V2[], s: number): V2 {
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= l) return [a[0] + ((b[0] - a[0]) * s) / (l || 1), a[1] + ((b[1] - a[1]) * s) / (l || 1)];
    s -= l;
  }
  return r[0];
}

function signedArea2(r: V2[]): number {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; }
  return a;
}

/** Moves the run facing `side` inwards by d: its end vertices slide along the neighbouring edges (exact for the
 *  rectangles and convex plans this is used on), interior points of a curved run move along the run's normal. */
function cutRing(ring: V2[], side: Side, d: number): V2[] {
  if (d <= 0) return ring;
  const n = ring.length;
  const runs = splitRuns(ring);
  let best = -1;
  runs.forEach((r, i) => { if (sideMatches(side, r, i, runs) && (best < 0 || r.len > runs[best].len)) best = i; });
  if (best < 0) return ring;
  const run = runs[best];
  const out = ring.map((p) => [p[0], p[1]] as V2);
  const count = run.closed ? n : run.pts.length;
  const [nx, ny] = run.normal, nl = Math.hypot(nx, ny) || 1;
  for (let k = 0; k < count; k++) {
    const i = (run.start + k) % n;
    const p = ring[i];
    if (k === 0 || k === count - 1) {
      // slide along the edge that leaves the run here
      const q = k === 0 ? ring[(i + n - 1) % n] : ring[(i + 1) % n];
      const ex = q[0] - p[0], ey = q[1] - p[1], el = Math.hypot(ex, ey) || 1;
      const cos = -((ex / el) * (nx / nl) + (ey / el) * (ny / nl));
      const t = d / Math.max(cos, 0.2);
      out[i] = [p[0] + (ex / el) * Math.min(t, el * 0.98), p[1] + (ey / el) * Math.min(t, el * 0.98)];
    } else {
      out[i] = [p[0] - (nx / nl) * d, p[1] - (ny / nl) * d];
    }
  }
  return out;
}

function tierOutline(ring: V2[], tier: Tier): V2[] {
  let o = tier.inset ? offsetRing(ring, -tier.inset) : ring;
  if (tier.cut) o = cutRing(o, tier.cut.side, tier.cut.d);
  if (tier.shift) {
    const run = pickRun(ring, tier.shift.side);
    const [nx, ny] = run.normal, nl = Math.hypot(nx, ny) || 1;
    const dx = (nx / nl) * tier.shift.d, dy = (ny / nl) * tier.shift.d;
    o = o.map(([x, y]) => [x + dx, y + dy] as V2);
  }
  if (tier.round) o = roundRing(o, tier.round);
  return o;
}

function floorSkin(spec: HeroSpec, rules: SkinRule[], floor: number, run: Run, ri: number, runs: Run[]): Skin {
  if (floor === 0) {
    const gs = spec.ground?.skin;
    if (gs) { const s = pickSkin(gs, 0, run, ri, runs); if (s) return s; }
    const s = pickSkin(rules, 0, run, ri, runs) ?? rules[0].skin;
    // explicit ground-floor rules win; glass and frame buildings otherwise get lobby glazing, the rest carry on down
    if (rules.some((r) => r.floors && r.floors[0] === 0)) return s;
    return s.kind === 'curtain' || s.kind === 'frame' || s.kind === 'diagrid' ? LOBBY : s;
  }
  return pickSkin(rules, floor, run, ri, runs) ?? pickSkin(rules.filter((r) => !r.sides || r.sides === 'all'), floor, run, ri, runs) ?? rules[0].skin;
}

function moduleOf(s: Skin): number {
  return s.kind === 'solid' ? 3 : s.module;
}

/** Whether most of a run lies along footprint edges shared with a neighbour (terraced shophouses: their side walls). */
function partyRun(run: Run, segs: [V2, V2][]): boolean {
  let on = 0;
  for (let i = 1; i < run.pts.length; i++) {
    const a = run.pts[i - 1], b = run.pts[i];
    const ex = b[0] - a[0], ey = b[1] - a[1], el = Math.hypot(ex, ey);
    if (el < 1e-3) continue;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    for (const [p, q] of segs) {
      const sx = q[0] - p[0], sy = q[1] - p[1], sl = Math.hypot(sx, sy);
      if (sl < 1e-3 || Math.abs(ex * sy - ey * sx) > 0.1 * el * sl) continue;
      const t = ((mx - p[0]) * sx + (my - p[1]) * sy) / (sl * sl);
      if (t < -0.05 || t > 1.05) continue;
      if (Math.abs((mx - p[0]) * sy - (my - p[1]) * sx) / sl < 0.35) { on += el; break; }
    }
  }
  return on > 0.6 * run.len;
}

const PARTY = new WeakMap<Skin, Skin>();
/** A party wall: the skin's wall colour, no openings (one per skin, so floors still group). */
function partySkin(s: Skin): Skin {
  const known = PARTY.get(s);
  if (known) return known;
  const fin = 'finish' in s && s.finish ? s.finish : 'render';
  const p: Skin = { kind: 'solid', wall: (s.kind === 'shops' ? s.pier : dominantColour(s)) as Hex, finish: s.kind === 'curtain' ? 'concrete' : fin };
  PARTY.set(s, p);
  return p;
}

/** Floors fs..fe of every run of an outline, grouped by skin. */
function emitVolume(c: Ctx, spec: HeroSpec, outline: V2[], rules: SkinRule[], fA: number, fB: number, floorY: (f: number) => number, topOfBuilding: boolean): void {
  const runs = splitRuns(outline);
  runs.forEach((run, ri) => {
    if (run.len < 0.3) return;
    const party = !!c.party && partyRun(run, c.party);
    const skinAt = (fl: number) => { const s = floorSkin(spec, rules, fl, run, ri, runs); return party ? partySkin(s) : s; };
    let fs = fA;
    while (fs <= fB) {
      const skin = skinAt(fs);
      let fe = fs;
      while (fe + 1 <= fB && skinAt(fe + 1) === skin) fe++;
      emitRunGroup(c, skin, run, ri, runs, fs, fe, floorY, fA, fB, topOfBuilding && fe === fB);
      fs = fe + 1;
    }
  });
}

/** Roof of a volume: deck, parapet, canopy, crown, plant rooms, mast. */
/** A hipped roof over the outline's oriented bounding rectangle: the eaves `overhang` out and as far below the wall top
 *  as the slope falls over it, the ridge along the longer side; a fascia round the eaves and a soffit under them. */
function hipRoof(c: Ctx, outline: V2[], top: number, hip: NonNullable<RoofSpec['hip']>): void {
  const op = c.op;
  const axis = mainAxis(outline), ca = Math.cos(axis), sa = Math.sin(axis);
  const cen = centroid(outline);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const p of outline) {
    const dx = p[0] - cen[0], dy = p[1] - cen[1];
    const u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const ov = hip.overhang ?? 0.6;
  u0 -= ov; u1 += ov; v0 -= ov; v1 += ov;
  const alongU = u1 - u0 >= v1 - v0;
  const half = (alongU ? v1 - v0 : u1 - u0) / 2;
  const yE = top - ov * hip.pitch, yR = yE + half * hip.pitch;
  const P = (u: number, v: number, y: number) => [cen[0] + ca * u - sa * v, y, -(cen[1] + sa * u + ca * v)];
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
  const r0 = alongU ? P(u0 + half, vm, yR) : P(um, v0 + half, yR);
  const r1 = alongU ? P(u1 - half, vm, yR) : P(um, v1 - half, yR);
  const e = [P(u0, v0, yE), P(u1, v0, yE), P(u1, v1, yE), P(u0, v1, yE)];
  const face = (a: number[], b: number[], cc: number[], d: number[]) => {
    op.quad(a[0], a[1], a[2], b[0], b[1], b[2], cc[0], cc[1], cc[2], d[0], d[1], d[2], 0, 0, 1, 1);
    op.quad(d[0], d[1], d[2], cc[0], cc[1], cc[2], b[0], b[1], b[2], a[0], a[1], a[2], 0, 0, 1, 1);
  };
  setOpaque(op, hip.colour, hip.finish ?? 'tile', 1, 0.35);
  if (alongU) {
    face(e[0], e[1], r1, r0); face(e[2], e[3], r0, r1); face(e[3], e[0], r0, r0); face(e[1], e[2], r1, r1);
  } else {
    face(e[1], e[2], r1, r0); face(e[3], e[0], r0, r1); face(e[0], e[1], r0, r0); face(e[2], e[3], r1, r1);
  }
  // fascia and soffit
  const f = (u: number, v: number, y: number) => P(u, v, y);
  const eb = [f(u0, v0, yE - 0.22), f(u1, v0, yE - 0.22), f(u1, v1, yE - 0.22), f(u0, v1, yE - 0.22)];
  for (let i = 0; i < 4; i++) face(e[i], e[(i + 1) % 4], eb[(i + 1) % 4], eb[i]);
  setOpaque(op, '#d9d4c8', 'render', 0.8);
  face(eb[0], eb[1], eb[2], eb[3]);
}

/** The outline's oriented bounding rectangle in its main-axis frame: centre, axis cos and sin, extents along (u) and
 *  across (v), and a point maker from (u, v, height) to three.js axes. */
function obbFrame(outline: V2[], ov: number) {
  const axis = mainAxis(outline), ca = Math.cos(axis), sa = Math.sin(axis);
  const cen = centroid(outline);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const p of outline) {
    const dx = p[0] - cen[0], dy = p[1] - cen[1];
    const u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  u0 -= ov; u1 += ov; v0 -= ov; v1 += ov;
  const P = (u: number, v: number, y: number): number[] => [cen[0] + ca * u - sa * v, y, -(cen[1] + sa * u + ca * v)];
  return { u0, u1, v0, v1, P };
}

/** Both windings of a quad (roof sheets are seen from above and, at the eaves, from below). */
function twoSided(st: Stream, a: number[], b: number[], cc: number[], d: number[]): void {
  st.quad(a[0], a[1], a[2], b[0], b[1], b[2], cc[0], cc[1], cc[2], d[0], d[1], d[2], 0, 0, 1, 1);
  st.quad(d[0], d[1], d[2], cc[0], cc[1], cc[2], b[0], b[1], b[2], a[0], a[1], a[2], 0, 0, 1, 1);
}

/** A barrel vault on the outline's bounding rectangle: ten facets across the span, the arched ends filled in the wall
 *  colour down to the wall top. */
function vaultRoof(c: Ctx, outline: V2[], top: number, vt: NonNullable<RoofSpec['vault']>, wall: string): void {
  const ov = vt.overhang ?? 0.3;
  const fr = obbFrame(outline, ov);
  const n = Math.max(1, Math.round(vt.n ?? 1));
  if (n > 1) {
    // bays along the longer side, each vault spanning its bay and running across (`across`: bays along the shorter
    // side, the vaults running the long way, their arches to the short ends)
    const longU = (fr.u1 - fr.u0 >= fr.v1 - fr.v0) !== !!vt.across;
    const [b0, b1] = longU ? [fr.u0, fr.u1] : [fr.v0, fr.v1], bw = (b1 - b0) / n;
    for (let k = 0; k < n; k++) vaultBay(c, fr, top, vt, wall, longU, b0 + k * bw, b0 + (k + 1) * bw);
    return;
  }
  const along = (fr.u1 - fr.u0 >= fr.v1 - fr.v0) !== !!vt.across;
  if (along) vaultBay(c, fr, top, vt, wall, false, fr.v0, fr.v1);
  else vaultBay(c, fr, top, vt, wall, true, fr.u0, fr.u1);
}

/** One vault spanning s0..s1 (along u when `spanU`, else along v), running the full length the other way. */
function vaultBay(c: Ctx, fr: ReturnType<typeof obbFrame>, top: number, vt: NonNullable<RoofSpec['vault']>, wall: string, spanU: boolean, s0: number, s1: number): void {
  const { u0, u1, v0, v1, P } = fr;
  const [l0, l1] = spanU ? [v0, v1] : [u0, u1];
  const Q = (l: number, s: number, y: number) => (spanU ? P(s, l, y) : P(l, s, y));
  const N = 10, half = (s1 - s0) / 2;
  const prof: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const t = -1 + (2 * i) / N;
    prof.push([s0 + (t + 1) * half, top + vt.rise * (1 - t * t)]);   // a low segmental arch: a parabola is close enough
  }
  setOpaque(c.op, vt.colour, vt.finish ?? 'ribbed', 1, 0.4);
  for (let i = 0; i < N; i++) {
    const [sa, ya] = prof[i], [sb, yb] = prof[i + 1];
    twoSided(c.op, Q(l0, sa, ya), Q(l0, sb, yb), Q(l1, sb, yb), Q(l1, sa, ya));
  }
  // the lunettes at both ends, set in a little under the overhang
  setOpaque(c.op, wall, 'render', 0.9, 0.35);
  for (const l of [l0 + (vt.overhang ?? 0.3), l1 - (vt.overhang ?? 0.3)]) {
    for (let i = 0; i < N; i++) {
      const [sa, ya] = prof[i], [sb, yb] = prof[i + 1];
      twoSided(c.op, Q(l, sa, top), Q(l, sb, top), Q(l, sb, yb), Q(l, sa, ya));
    }
  }
}

/** A row of gabled bays on the outline's bounding rectangle: each bay two sheets from its ridge down to the valleys,
 *  with gable triangles at both ends. */
function gablesRoof(c: Ctx, outline: V2[], top: number, gb: NonNullable<RoofSpec['gables']>, wall: string): void {
  const ov = gb.overhang ?? 0.3;
  const { u0, u1, v0, v1, P } = obbFrame(outline, ov);
  // bays split b (the longer side, or the shorter with `along`); ridges run along r
  const longU = u1 - u0 >= v1 - v0;
  const splitU = longU !== !!gb.along;
  const [b0, b1, r0, r1] = splitU ? [u0, u1, v0, v1] : [v0, v1, u0, u1];
  const Q = (b: number, r: number, y: number) => (splitU ? P(b, r, y) : P(r, b, y));
  const n = Math.max(1, Math.round(gb.n)), bw = (b1 - b0) / n, rise = (bw / 2) * gb.pitch;
  const yE = top - ov * gb.pitch;
  for (let k = 0; k < n; k++) {
    const a = b0 + k * bw, m = a + bw / 2, e = a + bw;
    setOpaque(c.op, gb.colour, gb.finish ?? 'ribbed', 1, 0.4);
    twoSided(c.op, Q(a, r0, yE), Q(m, r0, yE + rise), Q(m, r1, yE + rise), Q(a, r1, yE));
    twoSided(c.op, Q(m, r0, yE + rise), Q(e, r0, yE), Q(e, r1, yE), Q(m, r1, yE + rise));
    // the end triangles: the wall's render, or sheet cladding of their own colour (`ends`)
    if (gb.ends) setOpaque(c.op, gb.ends, gb.finish ?? 'ribbed', 1, 0.4);
    else setOpaque(c.op, wall, 'render', 0.9, 0.35);
    for (const r of [r0 + ov, r1 - ov]) twoSided(c.op, Q(a, r, top), Q(e, r, top), Q(m, r, yE + rise), Q(m, r, yE + rise));
  }
}

function emitRoof(c: Ctx, outline: V2[], top: number, roof: RoofSpec, colour: string): void {
  const op = c.op;
  setOpaque(op, roof.deck ?? '#9c9890', 'concrete', 1, 0.6);
  cap(op, outline, [], top, true);
  if (roof.hip) hipRoof(c, outline, top, roof.hip);
  if (roof.vault) vaultRoof(c, outline, top, roof.vault, colour);
  if (roof.gables) gablesRoof(c, outline, top, roof.gables, colour);
  const par = roof.hip || roof.vault || roof.gables ? 0 : roof.parapet ?? 1.0;
  if (par > 0) parapet(c, outline, top, par, roof.coping ?? colour);
  if (roof.canopy) {
    const cn = roof.canopy;
    const y = top + (cn.h ?? par + 0.6), t = cn.t ?? 0.45, rise = cn.rise ?? 0;
    const outer = offsetRing(outline, cn.overhang);
    setOpaque(op, cn.colour, 'acp', 1, 0.3);
    // inner deck, then a sloped strip out to the upturned edge, top and underside
    cap(op, outline, [], y + t, true);
    cap(op, outline, [], y, false);
    const f = new Face();
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i], b2 = outline[(i + 1) % outline.length], oa = outer[i], ob = outer[(i + 1) % outline.length];
      op.quad(a[0], y + t, -a[1], b2[0], y + t, -b2[1], ob[0], y + t + rise, -ob[1], oa[0], y + t + rise, -oa[1], 0, 0, 1, 1);
      op.quad(oa[0], y + rise, -oa[1], ob[0], y + rise, -ob[1], b2[0], y, -b2[1], a[0], y, -a[1], 0, 0, 1, 1);
      f.set(oa, ob, 0);
      fq(op, f, 0, f.len, y + rise, y + rise + t, 0, c.g);
    }
    // a few slender posts carry it
    setOpaque(op, '#6d6e70', 'metal');
    for (let i = 0; i < outline.length; i += Math.max(1, Math.floor(outline.length / 6))) {
      const p = outline[i];
      const sq: V2[] = [[p[0] - 0.15, p[1] - 0.15], [p[0] + 0.15, p[1] - 0.15], [p[0] + 0.15, p[1] + 0.15], [p[0] - 0.15, p[1] + 0.15]];
      ringBand(c, sq, top, y, 0);
    }
  }
  if (roof.crown) {
    const out = roof.crown.inset ? offsetRing(outline, -roof.crown.inset) : outline;
    const runs = splitRuns(out);
    const fy = (f: number) => (f <= 0 ? top : top + roof.crown!.h);
    runs.forEach((run, ri) => emitRunGroup(c, roof.crown!.skin, run, ri, runs, 0, 0, fy, 0, 0, false));
    setOpaque(op, '#3a3c3f', 'concrete', 0.5);
    ringBand(c, out, top, top + roof.crown.h, -0.05, true);
  }
  const axis = mainAxis(outline);
  const cen = centroid(outline);
  const ca = Math.cos(axis), sa = Math.sin(axis);
  for (const p of roof.plant ?? []) {
    const [ox, oy] = p.at ?? [0, 0];
    const px = cen[0] + ca * ox - sa * oy, py = cen[1] + sa * ox + ca * oy;
    const hw = p.w / 2, hd = p.d / 2;
    const corners: V2[] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, y]) => [px + ca * x - sa * y, py + sa * x + ca * y] as V2);
    setOpaque(op, p.colour ?? '#c9c6bf', p.screen ? 'louvre' : 'render', 1, 0.4);
    ringBand(c, corners, top, top + p.h, 0);
    setOpaque(op, '#8e8b85', 'concrete', 1, 0.5);
    cap(op, corners, [], top + p.h, true);
  }
  if (roof.sail) sail(c, outline, top, roof.sail);
  if (roof.solar) {
    // rows along the main axis, panels tilted ~10 degrees towards the equator side of the row (looks right from any side)
    const tilt = ((roof.solar.tilt ?? 10) * Math.PI) / 180;
    const pw = 1.0, pl = 1.7, gap = 0.25, rowGap = 0.9;
    const W = roof.solar.cols * (pw + gap), D = roof.solar.rows * (pl * Math.cos(tilt) + rowGap);
    const y0 = top + 0.35;
    setOpaque(op, '#1d2738', 'glassy', 1, 0.05);
    for (let r = 0; r < roof.solar.rows; r++) {
      for (let k = 0; k < roof.solar.cols; k++) {
        const lx = -W / 2 + k * (pw + gap), ly = -D / 2 + r * (pl * Math.cos(tilt) + rowGap);
        const corners = [[lx, ly, 0], [lx + pw, ly, 0], [lx + pw, ly + pl * Math.cos(tilt), pl * Math.sin(tilt)], [lx, ly + pl * Math.cos(tilt), pl * Math.sin(tilt)]]
          .map(([x, y, z]) => [cen[0] + ca * x - sa * y, y0 + z, -(cen[1] + sa * x + ca * y)]);
        op.quad(corners[0][0], corners[0][1], corners[0][2], corners[1][0], corners[1][1], corners[1][2], corners[2][0], corners[2][1], corners[2][2], corners[3][0], corners[3][1], corners[3][2], 0, 0, 1, 1);
        op.quad(corners[1][0], corners[1][1], corners[1][2], corners[0][0], corners[0][1], corners[0][2], corners[3][0], corners[3][1], corners[3][2], corners[2][0], corners[2][1], corners[2][2], 0, 0, 1, 1);
      }
    }
  }
  if (roof.antennas) {
    // lattice masts read as thin dark posts with a ring of panel antennas, spread around the inside of the parapet
    const inner = offsetRing(outline, -1.5);
    const per = signedPerimeter(inner);
    for (let k = 0; k < roof.antennas.n; k++) {
      const p = pointAlong(inner, (per * (k + 0.37)) / roof.antennas.n);
      const h = roof.antennas.h * (0.75 + 0.25 * ((hash(c.seed, k) & 255) / 255));
      const r = 0.18;
      setOpaque(op, '#9a9c9e', 'metal', 1);
      ringBand(c, [[p[0] - r, p[1] - r], [p[0] + r, p[1] - r], [p[0] + r, p[1] + r], [p[0] - r, p[1] + r]], top, top + h, 0);
      setOpaque(op, '#e4e4e2', 'acp', 1);
      const q = 0.55, y0 = top + h - 2.2;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cx = p[0] + dx * q, cy = p[1] + dy * q;
        ringBand(c, [[cx - 0.15, cy - 0.15], [cx + 0.15, cy - 0.15], [cx + 0.15, cy + 0.15], [cx - 0.15, cy + 0.15]], y0, y0 + 1.6, 0);
      }
    }
  }
  if (roof.mast) {
    const [ox, oy] = roof.mast.at ?? [0, 0];
    const px = cen[0] + ca * ox - sa * oy, py = cen[1] + sa * ox + ca * oy;
    const r = 0.25;
    const sq: V2[] = [[px - r, py - r], [px + r, py - r], [px + r, py + r], [px - r, py + r]];
    setOpaque(op, '#b8b8b8', 'metal', 1);
    ringBand(c, sq, top, top + roof.mast.h, 0);
  }
}

/** Outline of a part: a rectangle in the footprint's main-axis frame, or the footprint inset. */
function partOutline(ring: V2[], part: Part): V2[] {
  let o: V2[];
  if (part.anchor) {
    const an = part.anchor;
    const runs = splitRuns(ring);
    let best: Run | null = null;
    runs.forEach((r, i) => { if (sideMatches(an.side, r, i, runs) && (!best || r.len > best.len)) best = r; });
    const run: Run = best ?? runs.reduce((a, b) => (b.len > a.len ? b : a));
    const sMid = Math.min(Math.max(an.at * run.len, an.w / 2), run.len - an.w / 2);
    const pts = resample(run, 64);
    const ia = Math.max(0, Math.floor(((sMid - an.w / 2) / run.len) * 64)), ib = Math.min(64, Math.ceil(((sMid + an.w / 2) / run.len) * 64));
    const a = pts[ia], b = pts[ib];
    const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tx = (b[0] - a[0]) / tl, ty = (b[1] - a[1]) / tl, nx = ty, ny = -tx;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, out = an.out ?? 0;
    const P = (s: number, d: number): V2 => [mx + tx * s + nx * d, my + ty * s + ny * d];
    o = [P(-an.w / 2, -an.d), P(an.w / 2, -an.d), P(an.w / 2, out), P(-an.w / 2, out)];
  } else if (part.rect) {
    const axis = mainAxis(ring), cen = centroid(ring);
    const ca = Math.cos(axis), sa = Math.sin(axis);
    const [ox, oy, w, d] = part.rect;
    const px = cen[0] + ca * ox - sa * oy, py = cen[1] + sa * ox + ca * oy;
    o = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) => [px + ca * x - sa * y, py + sa * x + ca * y] as V2);
  } else {
    o = offsetRing(ring, -(part.inset ?? 0));
  }
  if (signedArea(o) < 0) o.reverse();
  if (part.round) o = roundRing(o, part.round);
  return o;
}

/** Columns, lintel and arches in front of the ground floors. */
function arcade(c: Ctx, outline: V2[], ar: Arcade, floorY: (f: number) => number): void {
  const runs = splitRuns(outline);
  const base = floorY(0), topY = floorY(ar.floors ?? 2);
  const lintel = Math.min(1.0, (topY - base) * 0.15);
  runs.forEach((run, ri) => {
    if (!sideMatches(ar.sides, run, ri, runs)) return;
    if (c.party && partyRun(run, c.party)) return;
    const w = Math.min(ar.w ?? run.len, run.len);
    const mid = (ar.at ?? 0.5) * run.len;
    const n = Math.max(1, Math.round(w / ar.module));
    // the arcade's chord around its centre
    const sA = Math.max(0, mid - w / 2), sB = Math.min(run.len, mid + w / 2);
    const k0 = resample(run, 64);
    const p0 = k0[Math.round((sA / run.len) * 64)], p1 = k0[Math.round((sB / run.len) * 64)];
    const f = new Face().set(p0, p1, 0);
    const bw = f.len / n;
    const d = ar.depth, cw = ar.colW;
    setOpaque(c.op, ar.colour, 'render', 1, 0.3);
    for (let k = 0; k <= n; k++) {
      const sc = k * bw;
      box(c.op, f, sc - cw / 2, sc + cw / 2, base - 0.2, topY - lintel, d - cw, d, c.g, F_ALL & ~F_TOP & ~F_BOTTOM);
    }
    // lintel and the arcade's ceiling
    box(c.op, f, -cw / 2, f.len + cw / 2, topY - lintel, topY, 0, d, c.g, F_FRONT | F_TOP | F_BOTTOM | F_LEFT | F_RIGHT);
    if (ar.arch) {
      // spandrel panels with a round arch cut out of each bay, in the column front plane
      const spring = topY - lintel - (bw - cw) / 2 - 0.1;
      for (let k = 0; k < n; k++) {
        const a = k * bw + cw / 2, e = (k + 1) * bw - cw / 2, r = (e - a) / 2, cx = (a + e) / 2;
        const steps = 10;
        const pts: [number, number][] = [];
        for (let i = 0; i <= steps; i++) {
          const ang = Math.PI - (Math.PI * i) / steps;
          pts.push([cx + Math.cos(ang) * r, spring + Math.sin(ang) * r]);
        }
        const yT = topY - lintel;
        for (let i = 0; i < steps; i++) {
          const [sx0, hy0] = pts[i], [sx1, hy1] = pts[i + 1];
          // quad from the arc segment up to the lintel underside
          const X = (s: number) => f.X(s, d), Z = (s: number) => f.Z(s, d);
          c.op.quad(X(sx0), hy0, Z(sx0), X(sx1), hy1, Z(sx1), X(sx1), yT, Z(sx1), X(sx0), yT, Z(sx0), sx0, hy0 - c.g, sx1, yT - c.g);
          // the arch's soffit, back to the facade
          const X0 = (s: number, dd: number) => f.X(s, dd), Z0 = (s: number, dd: number) => f.Z(s, dd);
          c.op.quad(X0(sx1, d), hy1, Z0(sx1, d), X0(sx0, d), hy0, Z0(sx0, d), X0(sx0, d - cw), hy0, Z0(sx0, d - cw), X0(sx1, d - cw), hy1, Z0(sx1, d - cw), 0, 0, 1, 1);
        }
      }
    }
  });
}

/** Floors fs..fe of one run with one skin: bays by arc length, each floor's bays, then the verticals. */
function emitRunGroup(c: Ctx, skin: Skin, run: Run, ri: number, runs: Run[], fs: number, fe: number, floorY: (f: number) => number, fA: number, fB: number, roofTop = false): void {
  const n = Math.max(1, Math.round(run.len / moduleOf(skin)));
  const pts = resample(run, n);
  const f = new Face();
  let u = 0;
  const h0 = floorY(fs), h1 = floorY(fe + 1);
  for (let k = 0; k < n; k++) {
    f.set(pts[k], pts[k + 1], u);
    for (let fl = fs; fl <= fe; fl++) {
      const y0 = floorY(fl), y1 = floorY(fl + 1);
      const trimA = k === 0 && !run.closed ? Math.tan(Math.max(0, run.turnIn) / 2) : 0;
      const trimB = k === n - 1 && !run.closed ? Math.tan(Math.max(0, run.turnOut) / 2) : 0;
      const bay: Bay = { f, floor: fl, y0, y1, first: fl === fA, last: fl === fB, uRun: u, k, runIdx: ri, trimA, trimB };
      emitBay(c, skin, bay, 0, f.len, y0, y1);
    }
    verticals(c, skin, f, k, n, run.closed, h0, h1, false, roofTop);
    if (k === n - 1 && !run.closed) verticals(c, skin, f, k + 1, n, run.closed, h0, h1, true, roofTop);
    u += f.len;
  }
  void runs;
}

/** Vertical band around a ring between two heights at offset d (outward faces; `inward` adds the inner faces). */
function ringBand(c: Ctx, ring: V2[], y0: number, y1: number, d: number, inward = false): void {
  const f = new Face();
  let u = 0;
  for (let i = 0; i < ring.length; i++) {
    f.set(ring[i], ring[(i + 1) % ring.length], u);
    fq(c.op, f, 0, f.len, y0, y1, d, c.g, false);
    if (inward) fq(c.op, f, 0, f.len, y0, y1, d - 0.2, c.g, true);
    u += f.len;
  }
}

function parapet(c: Ctx, outline: V2[], y: number, h: number, colour: string): void {
  const inner = offsetRing(outline, -0.25);
  setOpaque(c.op, colour, 'render', 1, 0.5);
  ringBand(c, outline, y, y + h, 0);
  setOpaque(c.op, colour, 'render', 0.8, 0.5);
  const f = new Face();
  for (let i = 0; i < inner.length; i++) {
    f.set(inner[i], inner[(i + 1) % inner.length], 0);
    fq(c.op, f, 0, f.len, y, y + h, 0, c.g, true);
  }
  setOpaque(c.op, '#c8c4bc', 'concrete', 1, 0.6);
  cap(c.op, outline, [inner.slice().reverse()], y + h, true);
}

function balconies(c: Ctx, spec: HeroSpec, ring: V2[], tiers: Tier[], bal: Balconies, floorY: (f: number) => number): void {
  for (const tier of tiers) balconiesOn(c, tier.skin ?? spec.skin, [{ outline: tierOutline(ring, tier), floors: tier.floors }], bal, floorY, spec.floors);
}

function balconiesOn(c: Ctx, rules: SkinRule[], vols: { outline: V2[]; floors: [number, number] }[], bal: Balconies, floorY: (f: number) => number, nFloors: number): void {
  const every = Math.max(1, bal.every ?? 1), w = Math.max(1, bal.w ?? 1);
  const [fa, fb] = bal.floors ?? [1, nFloors + 40];
  for (const vol of vols) {
    const outline = vol.outline;
    const runs = splitRuns(outline);
    const tf0 = Math.max(fa, vol.floors[0], 1), tf1 = Math.min(fb, vol.floors[1]);
    if (tf1 < tf0) continue;
    runs.forEach((run, ri) => {
      if (!sideMatches(bal.sides, run, ri, runs)) return;
      if (c.party && partyRun(run, c.party)) return;     // no balconies against a neighbour
      const skin = pickSkin(rules, tf0, run, ri, runs) ?? rules[0].skin;
      const n = Math.max(1, Math.round(run.len / moduleOf(skin)));
      const pts = resample(run, n);
      const f = new Face();
      for (let k = 0; k + w <= n; k += every) {
        // the balcony spans w bays: use the chord from the first to the last point
        f.set(pts[k], pts[k + w], 0);
        if (bal.round && bal.round > 0.05) {
          for (let fl = tf0; fl <= tf1; fl++) roundBalcony(c, f, floorY(fl), bal);
          continue;
        }
        for (let fl = tf0; fl <= tf1; fl++) {
          const y = floorY(fl);
          setOpaque(c.op, bal.slab, 'concrete', 1, 0.4);
          box(c.op, f, 0.05, f.len - 0.05, y - 0.22, y, 0, bal.depth, c.g, F_FRONT | F_LEFT | F_RIGHT | F_TOP | F_BOTTOM);
          const rh = 1.05;
          if (bal.rail === 'glass') {
            setFrame(c.gl, bal.railColour, 0);
            setGlass(c.gl, { tint: '#b9cfd3', refl: 0.12 }, 1, 1, 0, 32);
            gq(c.gl, f, 0.1, f.len - 0.1, y, y + rh - 0.05, bal.depth - 0.04, 0, 0);
            setOpaque(c.dt, bal.railColour, 'metal');
            box(c.dt, f, 0.05, f.len - 0.05, y + rh - 0.05, y + rh, bal.depth - 0.07, bal.depth - 0.01, c.g, F_FRONT | F_TOP | F_BOTTOM | F_LEFT | F_RIGHT);
          } else if (bal.rail === 'solid') {
            setOpaque(c.op, bal.railColour, 'render', 1, 0.3);
            box(c.op, f, 0.05, f.len - 0.05, y, y + rh, bal.depth - 0.1, bal.depth, c.g, F_FRONT | F_TOP | F_BACK);
          } else {
            openRail(c, f, 0.05, f.len - 0.05, y, bal.depth - 0.05, bal.railColour, bal.rail === 'lattice');
          }
        }
      }
    });
  }
}

/** A balcony with rounded outer corners: the slab's outline in the facade frame (s along, d out), its edge band and
 *  the rail standing on it. */
function roundBalcony(c: Ctx, f: Face, y: number, bal: Balconies): void {
  const d = bal.depth, r = Math.min(bal.round!, d - 0.05, f.len / 2 - 0.1);
  const a = 0.05, e = f.len - 0.05;
  const line: [number, number][] = [[a, 0]];
  const STEPS = 6;
  for (let i = 0; i <= STEPS; i++) { const t = Math.PI - (Math.PI / 2) * (i / STEPS); line.push([a + r + Math.cos(t) * r, d - r + Math.sin(t) * r]); }
  for (let i = 0; i <= STEPS; i++) { const t = Math.PI / 2 - (Math.PI / 2) * (i / STEPS); line.push([e - r + Math.cos(t) * r, d - r + Math.sin(t) * r]); }
  line.push([e, 0]);
  const W = (p: [number, number]): V2 => [f.X(p[0], p[1]), -f.Z(p[0], p[1])];
  const outline = line.map(W);
  // the slab: top and underside, then its edge band along the curve
  setOpaque(c.op, bal.slab, 'concrete', 1, 0.4);
  cap(c.op, outline, [], y, true);
  cap(c.op, outline, [], y - 0.22, false);
  // (s, d) -> plan flips handedness (Face's normal is the panel's tangent turned clockwise), so walking the line from
  // the wall out and round, a segment's Face normal points away from the balcony
  const fc = new Face();
  for (let i = 0; i + 1 < line.length; i++) {
    fc.set(W(line[i]), W(line[i + 1]), 0);
    setOpaque(c.op, bal.slab, 'concrete', 1, 0.4);
    fq(c.op, fc, 0, fc.len, y - 0.22, y, 0, c.g);
    if (bal.rail === 'solid' || bal.rail === 'glass') {
      setOpaque(c.op, bal.railColour, 'render', 1, 0.3);
      fq(c.op, fc, 0, fc.len, y, y + 1.05, 0, c.g);
      fq(c.op, fc, 0, fc.len, y, y + 1.05, -0.04, c.g, true);
    } else {
      openRail(c, fc, 0, fc.len, y, -0.03, bal.railColour, bal.rail === 'lattice');
    }
  }
}

/** A see-through railing on a panel from s0 to s1, standing at depth d from its plane: a handrail and a bottom rail
 *  (kept at every distance), and between them balusters every 0.25 m or a lattice of crossed flats (detail: fades out
 *  with distance). Both faces of each member, so it reads from inside the balcony too. */
function openRail(c: Ctx, f: Face, s0: number, s1: number, y: number, d: number, colour: string, lattice: boolean): void {
  const g = c.g, h = 1.05, t = 0.05;
  setOpaque(c.op, colour, 'metal', 0.9, 0.35);
  box(c.op, f, s0, s1, y + h - 0.06, y + h, d - t, d, g, F_FRONT | F_BACK | F_TOP | F_BOTTOM);
  box(c.op, f, s0, s1, y + 0.08, y + 0.13, d - t, d, g, F_FRONT | F_BACK | F_TOP);
  setOpaque(c.dt, colour, 'metal', 0.85, 0.35);
  const len = s1 - s0;
  if (!lattice) {
    const n = Math.max(1, Math.round(len / 0.25));
    for (let k = 1; k < n; k++) {
      const x = s0 + (len * k) / n;
      fq(c.dt, f, x - 0.012, x + 0.012, y + 0.13, y + h - 0.06, d, g);
      fq(c.dt, f, x - 0.012, x + 0.012, y + 0.13, y + h - 0.06, d - t, g, true);
    }
    return;
  }
  // diamonds: flats rising and falling across panels about 0.9 m wide, with a post between panels
  const n = Math.max(1, Math.round(len / 0.9)), pw = len / n, y0 = y + 0.13, y1 = y + h - 0.06;
  const X = (sv: number, dd: number) => f.X(sv, dd), Z = (sv: number, dd: number) => f.Z(sv, dd);
  const flat = (sa: number, ya: number, sb: number, yb: number) => {
    // a thin strip from (sa, ya) to (sb, yb) in the rail's plane, 3 cm wide, both faces
    const dx = sb - sa, dy = yb - ya, l = Math.hypot(dx, dy) || 1, ox = (-dy / l) * 0.015, oy = (dx / l) * 0.015;
    for (const [dd, back] of [[d, false], [d - t, true]] as const) {
      const a = [X(sa - ox, dd), ya - oy, Z(sa - ox, dd)], b2 = [X(sb - ox, dd), yb - oy, Z(sb - ox, dd)], cc = [X(sb + ox, dd), yb + oy, Z(sb + ox, dd)], e = [X(sa + ox, dd), ya + oy, Z(sa + ox, dd)];
      if (!back) c.dt.quad(a[0], a[1], a[2], b2[0], b2[1], b2[2], cc[0], cc[1], cc[2], e[0], e[1], e[2], f.u0 + sa, ya - g, f.u0 + sb, yb - g);
      else c.dt.quad(e[0], e[1], e[2], cc[0], cc[1], cc[2], b2[0], b2[1], b2[2], a[0], a[1], a[2], f.u0 + sa, ya - g, f.u0 + sb, yb - g);
    }
  };
  for (let k = 0; k < n; k++) {
    const a = s0 + k * pw, e = a + pw;
    flat(a, y0, e, y1);
    flat(a, y1, e, y0);
    if (k > 0) flat(a, y0, a, y1);
  }
}

/** The chord of a run around `at` (0..1) spanning `w` metres, as a facade panel. */
function runPanel(run: Run, at: number, w: number): Face {
  const pts = resample(run, 64);
  const mid = Math.min(Math.max(at * run.len, w / 2), run.len - w / 2);
  const ia = Math.max(0, Math.floor(((mid - w / 2) / run.len) * 64)), ib = Math.min(64, Math.ceil(((mid + w / 2) / run.len) * 64));
  return new Face().set(pts[ia], pts[Math.max(ib, ia + 1)], 0);
}

function pickRun(outline: V2[], side: Side): Run {
  const runs = splitRuns(outline);
  let best: Run | null = null;
  runs.forEach((r, i) => { if (sideMatches(side, r, i, runs) && (!best || r.len > best.len)) best = r; });
  return best ?? runs.reduce((a, b) => (b.len > a.len ? b : a));
}

function blade(c: Ctx, outline: V2[], bl: NonNullable<HeroSpec['blades']>[number], floorY: (f: number) => number): void {
  const run = pickRun(outline, bl.side);
  const f = runPanel(run, bl.at, Math.min(run.len, bl.w + 0.5));
  const sm = f.len / 2;
  setOpaque(c.op, bl.colour, 'acp', 1, 0.2);
  box(c.op, f, sm - bl.w / 2, sm + bl.w / 2, floorY(bl.floors[0]), floorY(bl.floors[1] + 1), 0, bl.d, c.g, F_ALL & ~F_BACK);
}

function terrace(c: Ctx, outline: V2[], t: Terrace, base: number, gmin: number): void {
  const runs = splitRuns(outline);
  runs.forEach((run, ri) => {
    if (!sideMatches(t.sides, run, ri, runs)) return;
    const pts = resample(run, Math.max(1, Math.round(run.len / 4)));
    const f = new Face();
    let u = 0;
    for (let k = 0; k + 1 < pts.length; k++) {
      f.set(pts[k], pts[k + 1], u);
      const ea = k === 0 ? t.d * Math.tan(Math.max(0, run.turnIn) / 2) : 0, eb = k === pts.length - 2 ? t.d * Math.tan(Math.max(0, run.turnOut) / 2) : 0;
      // retaining wall and paving
      setOpaque(c.op, t.wall ?? '#5e4a3c', 'stone', 0.95, 0.5);
      box(c.op, f, -ea, f.len + eb, gmin - 0.8, base, 0, t.d, c.g, F_FRONT | F_LEFT | F_RIGHT);
      setOpaque(c.op, '#b9b1a3', 'concrete', 1, 0.5);
      box(c.op, f, -ea, f.len + eb, base - 0.05, base, 0, t.d, c.g, F_TOP);
      if (t.rail) {
        setOpaque(c.dt, t.rail, 'metal', 1);
        box(c.dt, f, -ea, f.len + eb, base + 1.0, base + 1.06, t.d - 0.06, t.d, c.g, F_FRONT | F_TOP | F_BOTTOM);
        setOpaque(c.op, t.rail, 'louvre', 1, 0.2);
        box(c.op, f, -ea, f.len + eb, base, base + 1.0, t.d - 0.04, t.d - 0.02, c.g, F_FRONT | F_BACK);
      }
      u += f.len;
    }
  });
}

/** Terrace on the strip between a lower outline and the cut-back one above it: deck and rails along the lower
 *  outline's edges that moved (vertex by vertex: the points that differ). */
function terraceStrip(c: Ctx, lower: V2[], upper: V2[], y: number, deck: string, rail: string): void {
  if (lower.length !== upper.length) return;
  const n = lower.length;
  const moved = lower.map((p, i) => Math.hypot(p[0] - upper[i][0], p[1] - upper[i][1]) > 0.05);
  const f = new Face();
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (!moved[i] && !moved[j]) continue;
    // quad between the lower edge i->j and the upper edge i->j: deck, and a rail on the lower edge where both ends moved
    const a = lower[i], b = lower[j], a2 = upper[i], b2 = upper[j];
    setOpaque(c.op, deck, 'render', 0.95, 0.3);
    c.op.quad(a[0], y + 0.03, -a[1], b[0], y + 0.03, -b[1], b2[0], y + 0.03, -b2[1], a2[0], y + 0.03, -a2[1], a[0], a[1], b[0], b[1]);
    c.op.quad(a2[0], y + 0.03, -a2[1], b2[0], y + 0.03, -b2[1], b[0], y + 0.03, -b[1], a[0], y + 0.03, -a[1], a[0], a[1], b[0], b[1]);
    // rail: on the lower edge, or on the moved side edges (from the old corner to the new one)
    const railEdge = (p: V2, q: V2) => {
      f.set(p, q, 0);
      if (f.len < 0.2) return;
      setOpaque(c.op, rail, 'render', 1, 0.3);
      box(c.op, f, 0, f.len, y, y + 0.35, -0.2, 0, c.g, F_FRONT | F_TOP | F_BACK);
      setGlass(c.gl, { tint: '#b9cfd3', refl: 0.12 }, 1, 1, 0, 32);
      setFrame(c.gl, rail, 0);
      gq(c.gl, f, 0, f.len, y + 0.35, y + 1.1, -0.1, 0, 0);
    };
    if (moved[i] && moved[j]) railEdge(a, b);
    else if (moved[i]) railEdge(a, a2);
    else railEdge(b2, b);
  }
}

/** Tower crane: lattice mast (corner chords and zig-zag bracing), slewing deck and cab, jib and counter-jib with
 *  its ballast, trolley line. Drawn in a facade frame facing the jib heading. */
function crane(c: Ctx, x: number, y: number, g0: number, cr: NonNullable<HeroSpec['cranes']>[number]): void {
  const hd = (cr.heading * Math.PI) / 180;
  const tx = Math.sin(hd), ty = Math.cos(hd);
  const f = new Face().set([x - ty * 0.0001, y + tx * 0.0001], [x + tx, y + ty], 0);
  // the frame: s along the jib, d across it (f's normal), h up; origin at the mast centre
  f.ax = x; f.ay = y; f.tx = tx; f.ty = ty; f.nx = ty; f.ny = -tx; f.len = 1;
  const col = cr.colour ?? '#e2b52b';
  const m = 0.8, top = g0 + cr.h;
  setOpaque(c.op, col, 'metal', 1, 0.3);
  // mast chords
  for (const [ss, dd] of [[-m, -m], [m, -m], [m, m], [-m, m]]) beam(c.op, f, ss, g0, dd, ss, top, dd, 0.14, c.g);
  // bracing: one zig-zag diagonal per face per 3 m panel (detail stream: it fades out with distance)
  setOpaque(c.dt, col, 'metal', 1, 0.3);
  const panels = Math.floor(cr.h / 3);
  for (let k = 0; k < panels; k++) {
    const h0 = g0 + k * 3, h1 = h0 + 3, z = k % 2 === 0;
    beam(c.dt, f, -m, z ? h0 : h1, -m, m, z ? h1 : h0, -m, 0.08, c.g);
    beam(c.dt, f, m, z ? h0 : h1, m, -m, z ? h1 : h0, m, 0.08, c.g);
    beam(c.dt, f, -m, z ? h0 : h1, m, -m, z ? h1 : h0, -m, 0.08, c.g);
    beam(c.dt, f, m, z ? h0 : h1, -m, m, z ? h1 : h0, m, 0.08, c.g);
  }
  // slewing deck, cab, apex
  setOpaque(c.op, col, 'metal', 1, 0.3);
  box(c.op, f, -1.4, 1.4, top, top + 1.2, -1.2, 1.2, c.g, F_ALL);
  setOpaque(c.op, '#e8e8e6', 'metal', 1, 0.2);
  box(c.op, f, 1.0, 2.6, top - 1.6, top + 0.2, 0.9, 2.3, c.g, F_ALL);
  setOpaque(c.op, col, 'metal', 1, 0.3);
  beam(c.op, f, 0, top + 1.2, 0, 0, top + 7, 0, 0.3, c.g);
  // jib (triangular in section: two bottom chords and a top chord), counter-jib, ties to the apex
  const L = cr.jib, cj = Math.max(8, L * 0.3);
  beam(c.op, f, 0, top + 1.2, -0.6, L, top + 1.2, -0.6, 0.12, c.g);
  beam(c.op, f, 0, top + 1.2, 0.6, L, top + 1.2, 0.6, 0.12, c.g);
  beam(c.op, f, 0, top + 2.4, 0, L, top + 2.0, 0, 0.12, c.g);
  beam(c.op, f, -cj, top + 1.2, 0, 0, top + 1.2, 0, 0.5, c.g);
  beam(c.op, f, 0, top + 7, 0, L * 0.6, top + 2.2, 0, 0.06, c.g);
  beam(c.op, f, 0, top + 7, 0, -cj, top + 1.6, 0, 0.06, c.g);
  setOpaque(c.op, '#7d8084', 'concrete', 1, 0.5);
  box(c.op, f, -cj, -cj + 3, top - 1.2, top + 1.2, -1, 1, c.g, F_ALL);
  // trolley and hook line partway out
  setOpaque(c.dt, '#2b2b2b', 'metal', 1, 0.2);
  const tr = L * 0.55;
  beam(c.dt, f, tr, top + 1.1, 0, tr, top - cr.h * 0.45, 0, 0.04, c.g);
}

/** Steel sail canopy over a corner: a slatted kite rising to a tip beyond the facade, its frame and an inclined mast. */
function sail(c: Ctx, outline: V2[], top: number, sl: NonNullable<RoofSpec['sail']>): void {
  const run = pickRun(outline, sl.side);
  const f = runPanel(run, sl.at ?? 0.5, Math.min(run.len, sl.w));
  const sm = f.len / 2;
  const P = (s: number, d: number, h: number): [number, number, number] => [f.X(s, d), h, f.Z(s, d)];
  const back = P(sm, -sl.d, top + sl.h), left = P(sm - sl.w / 2, sl.out * 0.15, top + sl.h + sl.rise * 0.45);
  const tip = P(sm, sl.out, top + sl.h + sl.rise), right = P(sm + sl.w / 2, sl.out * 0.15, top + sl.h + sl.rise * 0.45);
  const col = sl.colour ?? '#eef0f1';
  // slats: thin strips across the kite, both faces
  setOpaque(c.op, col, 'metal', 1, 0.15);
  const n = 16;
  const lerp = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] as [number, number, number];
  for (let i = 0; i < n; i++) {
    const t0 = (i + 0.15) / n, t1 = (i + 0.75) / n;
    // strip between the back-left-tip and back-right-tip edges, at parameter t along back -> tip
    const a0 = t0 < 0.5 ? lerp(back, left, t0 * 2) : lerp(left, tip, t0 * 2 - 1);
    const b0 = t0 < 0.5 ? lerp(back, right, t0 * 2) : lerp(right, tip, t0 * 2 - 1);
    const a1 = t1 < 0.5 ? lerp(back, left, t1 * 2) : lerp(left, tip, t1 * 2 - 1);
    const b1 = t1 < 0.5 ? lerp(back, right, t1 * 2) : lerp(right, tip, t1 * 2 - 1);
    c.op.quad(...a0, ...b0, ...b1, ...a1, 0, 0, 1, 1);
    c.op.quad(...b0, ...a0, ...a1, ...b1, 0, 0, 1, 1);
  }
  // perimeter frame and the mast from the roof edge below the tip
  setOpaque(c.op, col, 'metal', 1, 0.1);
  const tube = (p: [number, number, number], q: [number, number, number], w: number) => {
    // beam() takes facade-frame coordinates; express the points back in that frame
    const toF = (v: [number, number, number]) => {
      const dx = v[0] - f.ax, dy = -v[2] - f.ay;
      return [dx * f.tx + dy * f.ty, v[1], dx * f.nx + dy * f.ny] as [number, number, number];
    };
    const a = toF(p), b = toF(q);
    beam(c.op, f, a[0], a[1], a[2], b[0], b[1], b[2], w, c.g);
  };
  tube(back, left, 0.35); tube(left, tip, 0.35); tube(tip, right, 0.35); tube(right, back, 0.35); tube(back, tip, 0.3);
  tube(P(sm, -1.5, top - 6), tip, 0.55);
  tube(P(sm - sl.w * 0.3, -sl.d * 0.6, top), lerp(back, left, 0.6), 0.25);
  tube(P(sm + sl.w * 0.3, -sl.d * 0.6, top), lerp(back, right, 0.6), 0.25);
}

function canopy(c: Ctx, outline: V2[], can: Canopy, base: number): void {
  const runs = splitRuns(outline);
  runs.forEach((run, ri) => {
    if (!sideMatches(can.sides, run, ri, runs)) return;
    if (c.party && partyRun(run, c.party)) return;
    const mid = (can.at ?? 0.5) * run.len;
    const w = Math.min(can.w ?? run.len, run.len);
    const pts = resample(run, Math.max(1, Math.round(run.len / 0.5)));
    // canopy along the chord around the centre
    const k0 = Math.max(0, Math.floor(((mid - w / 2) / run.len) * (pts.length - 1)));
    const k1 = Math.min(pts.length - 1, Math.ceil(((mid + w / 2) / run.len) * (pts.length - 1)));
    const f = new Face().set(pts[k0], pts[k1], 0);
    const t = can.t ?? 0.3;
    const fin: Finish = can.finish === 'sheet' ? 'ribbed' : can.finish === 'fabric' ? 'render' : 'acp';
    if (can.slope || can.colours) {
      // awnings: sloped pieces with a valance along the front, small gaps between them; with `posts` (and one colour) a
      // lean-to: one sloped sheet carried on posts along its outer edge
      const leanTo = !!can.posts && !can.colours;
      const piece = leanTo ? f.len + 0.16 : can.piece ?? 3.2;
      const n = Math.max(1, Math.round(f.len / piece)), pl = f.len / n;
      const y0 = base + can.h, y1 = y0 - (can.slope ?? 0.6), d = can.depth;
      if (leanTo) {
        setOpaque(c.op, '#9a9a9a', 'metal');
        const p = 0.12, np = Math.max(2, Math.round(f.len / 3.5) + 1), dp = d - 0.4, yp = y0 - (y0 - y1) * (dp / d);
        for (let k = 0; k < np; k++) {
          const s = 0.2 + (k * (f.len - 0.4 - p)) / (np - 1);
          box(c.op, f, s, s + p, base - 0.3, yp, dp, dp + p, c.g, F_ALL);
        }
      }
      const X = (s: number, dd: number) => f.X(s, dd), Z = (s: number, dd: number) => f.Z(s, dd);
      for (let k = 0; k < n; k++) {
        const r = hash(c.seed, ri * 31 + k, 191);
        if (can.colours && (r & 7) === 0) continue;   // now and then a shop with none
        const colour = can.colours ? can.colours[(r >>> 3) % can.colours.length] : can.colour;
        const a = k * pl + 0.08, e = (k + 1) * pl - 0.08;
        setOpaque(c.op, colour, fin, 1, 0.45);
        c.op.quad(X(a, 0), y0, Z(a, 0), X(e, 0), y0, Z(e, 0), X(e, d), y1, Z(e, d), X(a, d), y1, Z(a, d), a, 0, e, d);
        c.op.quad(X(a, d), y1, Z(a, d), X(e, d), y1, Z(e, d), X(e, 0), y0, Z(e, 0), X(a, 0), y0, Z(a, 0), a, d, e, 0);
        fq(c.op, f, a, e, y1 - 0.28, y1, d, c.g);
        fq(c.op, f, a, e, y1 - 0.28, y1, d, c.g, true);
      }
      return;
    }
    setOpaque(c.op, can.colour, fin, 1, 0.2);
    box(c.op, f, 0, f.len, base + can.h, base + can.h + t, 0, can.depth, c.g, F_FRONT | F_LEFT | F_RIGHT | F_TOP | F_BOTTOM);
    if (can.posts) {
      setOpaque(c.op, '#9a9a9a', 'metal');
      const p = 0.12;
      box(c.op, f, 0.2, 0.2 + p, base - 0.3, base + can.h, can.depth - 0.4, can.depth - 0.4 + p, c.g, F_ALL);
      box(c.op, f, f.len - 0.2 - p, f.len - 0.2, base - 0.3, base + can.h, can.depth - 0.4, can.depth - 0.4 + p, c.g, F_ALL);
    }
  });
}
