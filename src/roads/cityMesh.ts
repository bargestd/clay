// The roads drawn in the editor in the city's own materials (Kobina, 22 Oct 2026: "the road lacks texture material, the
// curbs are basic"; Quality.drawnLook): meshed in the layout of the city's road chunks (src/gen/roads.ts SolidMesh and
// DecalMesh) and drawn with the city's road, kerb and decal materials (src/render/roadMaterial.ts), so they take its
// texture arrays, its road wear, its kerbstones and block paving, its worn paint, and add no program of their own.
// A vertex carries its texture layer, a colour (a tint, or the layer's parameters: wear for asphalt, the pattern for
// pavers, the paint for kerbstones) and, where road wear is on (High, Ultra), its road coordinates (aRd).
// Clay's road system still lays every road out (src/vendor/roads, unchanged): its carriageways, junction pads and
// car parks are taken from its surface mesh (convertClaySurfaces) and its painted lines from its marking mesh
// (markingDecals); the kerbs, footways and verges are laid here, along the stations the road's sides work out
// (src/roads/sideMeshes.ts). Worker code.
import type { PathFrame } from '../vendor/roads/three/roadPath';
import { dustEighths } from './cityLook';
import type { BufferGeometry } from 'three';
import type { DecalMesh, SolidMesh } from '../gen/roads';
import { paverParams } from '../gen/roadKinds';
import { L, type Rgb } from '../gen/roadKinds';
import type { BandStation } from '../vendor/roads/three/curbs';
import { stationAt, stationPoint } from '../vendor/roads/three/curbs';
import { CURB_W, CURB_BACK, type CurbPaint, type CurbStyle } from './sides';
import { PAVER_PATTERNS, PAVER_SCHEMES, isAsphalt, isSealed, MATERIAL_LAYER, type PaverLook, type RoadLook, type RoadMaterial } from './look';

export const WHITE: Rgb = [255, 255, 255];
/** the city's raised sidewalks' side faces (src/gen/roads.ts buildRoadDetail), and its plain kerbs (no road wear) */
const SIDE_RGB: Rgb = [200, 196, 190], KERB_RGB: Rgb = [196, 194, 188], KERB_BLACK: Rgb = [42, 42, 42];
const PAINT_RGB: Record<CurbPaint, Rgb> = { none: [0, 0, 0], yellow: [236, 188, 36], white: [236, 236, 230] };
/** a precast kerbstone's length: the shader's unit (roadMaterial.ts KERB_MAIN) */
const KERB_UNIT = 0.915;
/** the city's kerbstone is 0.15 m tall: the shader's nose, foot and face are drawn to that height */
const SHADER_KERB_H = 0.15;

// ------------------------------------------------------------------------------------------------ builders
/** opaque road geometry in the city's layout, with each triangle's owner (a road's id: picking) */
export class CitySolid {
  readonly p: number[] = []; readonly l: number[] = []; readonly c: number[] = []; readonly rd: number[] = []; readonly i: number[] = [];
  readonly owners: string[] = [];
  owner = '';
  /** `road`: every vertex carries road coordinates (road wear is on) */
  constructor(readonly road: boolean) {}
  get nv(): number { return this.l.length; }
  get triangles(): number { return this.i.length / 3; }
  /** a vertex at three.js (x, y, z): its layer, colour and road coordinates */
  v(x: number, y: number, z: number, layer: number, col: Rgb, a = 0, b = 0, c = 0, d = 0): number {
    this.p.push(x, y, z); this.l.push(layer); this.c.push(col[0], col[1], col[2]);
    if (this.road) this.rd.push(a, b, c, d);
    return this.l.length - 1;
  }
  /** the block paving from vertex `n` on laid one way (`way`: paverParams' first number): between two ways the blocks would be drawn out */
  course(n: number, way: number): void { for (let i = n; i < this.l.length; i++) if (this.l[i] === L.pavers) this.c[i * 3] = way; }
  /** the vertices from `n` on moved to or from a line they stand to the right of: `to` is how far out one is to be, from how far it is and where along
   *  the line (a footway that narrows round a corner: src/roads/own/lay.ts). A corner's few dozen at a time */
  pull(n: number, f: readonly PathFrame[], to: (out: number, s: number) => number): void {
    for (let i = n * 3; i < this.p.length; i += 3) {
      const x = this.p[i], z = this.p[i + 2];
      let best = Infinity, bx = 0, bz = 0, s = 0;
      for (let k = 1; k < f.length; k++) {
        const a = f[k - 1], b = f[k], ux = b.x - a.x, uz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz || 1)));
        const px = a.x + ux * t, pz = a.z + uz * t, d = Math.hypot(x - px, z - pz);
        if (d < best) { best = d; bx = px; bz = pz; s = a.s + (b.s - a.s) * t; }
      }
      if (best < 0.01) continue;
      const r = to(best, s) / best;
      this.p[i] = bx + (x - bx) * r; this.p[i + 2] = bz + (z - bz) * r;
    }
  }
  tri(a: number, b: number, c: number): void { this.i.push(a, b, c); this.owners.push(this.owner); }
  /** a quad wound so its front faces up (+y), whatever order its corners came in */
  quadUp(a: number, b: number, c: number, d: number): void {
    const P = this.p, ax = P[a * 3], az = P[a * 3 + 2];
    const cy = (P[b * 3 + 2] - az) * (P[c * 3] - ax) - (P[b * 3] - ax) * (P[c * 3 + 2] - az);     // (b - a) x (c - a), its y
    if (cy >= 0) { this.tri(a, b, c); this.tri(a, c, d); } else { this.tri(a, c, b); this.tri(a, d, c); }
  }
  /** a quad wound so its front faces the map direction (nx, nz) */
  quadFacing(a: number, b: number, c: number, d: number, nx: number, nz: number): void {
    const P = this.p;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const fx = uy * vz - uz * vy, fz = ux * vy - uy * vx;
    if (fx * nx + fz * nz >= 0) { this.tri(a, b, c); this.tri(a, c, d); } else { this.tri(a, c, b); this.tri(a, d, c); }
  }
  /** what a call of the roads' kernel made (src/gen/roadKernel.ts; `M`: its memory, `at`: where its spans lie), its triangles the owner's */
  append(M: ArrayBuffer, at: number): void {
    const s = new Uint32Array(M, at, 14), nv = this.nv;
    const all = (to: number[], a: ArrayLike<number>, add = 0) => { for (let k = 0; k < a.length; k++) to.push(a[k] + add); };
    all(this.p, new Float32Array(M, s[0], s[1])); all(this.l, new Uint8Array(M, s[2], s[3])); all(this.c, new Uint8Array(M, s[4], s[5]));
    if (this.road) for (let k = 0; k < 4 * s[11]; k++) this.rd.push(0);
    all(this.i, new Uint32Array(M, s[8], s[9]), nv);
    for (let k = 0; k < s[9]; k += 3) this.owners.push(this.owner);
  }
  /** the mesh (null: nothing in it), its arrays added to `transfer` */
  out(transfer: Transferable[]): SolidMesh | null {
    if (!this.i.length) return null;
    const positions = Float32Array.from(this.p), layers = Uint8Array.from(this.l), colors = Uint8Array.from(this.c), indices = Uint32Array.from(this.i);
    const bounds = boundsOf(positions);
    transfer.push(positions.buffer, layers.buffer, colors.buffer, indices.buffer, bounds.buffer);
    const m: SolidMesh = { positions, layers, colors, indices, bounds };
    if (this.road) { m.road = Float32Array.from(this.rd); transfer.push(m.road.buffer); }
    return m;
  }
}

/** decals in the city's layout: u along (m) or 0..1, w across, and kind, fade, seed, size (DK in src/gen/roadKinds.ts) */
export class CityDecals {
  readonly p: number[] = []; readonly uv: number[] = []; readonly prm: number[] = []; readonly i: number[] = [];
  v(x: number, y: number, z: number, u: number, w: number, kind: number, fade: number, seed: number, size: number): number {
    this.p.push(x, y, z); this.uv.push(u, w); this.prm.push(kind, fade, seed & 255, size);
    return this.uv.length / 2 - 1;
  }
  quadUp(a: number, b: number, c: number, d: number): void {
    const P = this.p, ax = P[a * 3], az = P[a * 3 + 2];
    const cy = (P[b * 3 + 2] - az) * (P[c * 3] - ax) - (P[b * 3] - ax) * (P[c * 3 + 2] - az);     // (b - a) x (c - a), its y
    if (cy >= 0) this.i.push(a, b, c, a, c, d); else this.i.push(a, c, b, a, d, c);
  }
  /** a quad lying on the road, centred at (x, y, z), `hl` along (tx, tz) and `hw` across, uv 0..1 */
  blob(x: number, y: number, z: number, tx: number, tz: number, hl: number, hw: number, kind: number, fade: number, seed: number, size = 0): void {
    const nx = -tz, nz = tx;
    const ids = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]].map(([a, b, u, w]) =>
      this.v(x + tx * a * hl + nx * b * hw, y, z + tz * a * hl + nz * b * hw, u, w, kind, fade, seed, size));
    this.quadUp(ids[0], ids[1], ids[2], ids[3]);
  }
  get count(): number { return this.i.length / 3; }
  out(transfer: Transferable[]): DecalMesh | null {
    if (!this.i.length) return null;
    const positions = Float32Array.from(this.p), uvs = Float32Array.from(this.uv), params = Uint8Array.from(this.prm), indices = Uint32Array.from(this.i);
    const bounds = boundsOf(positions);
    transfer.push(positions.buffer, uvs.buffer, params.buffer, indices.buffer, bounds.buffer);
    return { positions, uvs, params, indices, bounds };
  }
}

function boundsOf(p: Float32Array): Float32Array {
  const b = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  for (let k = 0; k < p.length; k += 3) {
    for (let j = 0; j < 3; j++) { const v = p[k + j]; if (v < b[j]) b[j] = v; if (v > b[3 + j]) b[3 + j] = v; }
  }
  return b;
}

// ------------------------------------------------------------------------------------------------ what a vertex carries
/** the colour of an asphalt vertex with road wear: lanes and one-way (the street lights' bit) and traffic, wear, seed
 *  (roadMaterial.ts WEAR_MAIN decodes it) */
export function wearParams(look: RoadLook, lanes: number, oneWay: boolean): Rgb {
  const l = Math.max(1, Math.min(15, Math.round(lanes)));
  return [l | (oneWay ? 16 : 0) | (Math.round(look.traffic * 7) << 5), Math.round(look.wear * 255), look.seed];
}
/**
 * A road's dust for the road-wear shader (roadMaterial.ts WEAR_MAIN), carried in the fourth road coordinate on top of
 * what it already says (an axis vertex's inset of the real edge, an off-axis vertex's flag 1): 64 times a code, the
 * amount in eighths (0..16: none to twice the city's) plus 32 where the edge dust is off. The city's roads carry none
 * (a small number there): their dust is as it always was.
 */
export function dustCode(look: Pick<RoadLook, 'dust' | 'dustAmount'>): number {
  return dustEighths(look.dustAmount, look.dust);
}

export const paverOf = (p: PaverLook, angle: number): Rgb =>
  paverParams(angle, PAVER_PATTERNS.indexOf(p.pattern), PAVER_SCHEMES.indexOf(p.scheme), p.tone);

/**
 * How a surface of a material is drawn: its layer, its colour at a vertex (the laying direction there, for pavers:
 * the map angle along the road), and whether it takes the wear parameters with the no-axis flag (asphalt away from a
 * road's centre line: junction pads, car parks, bus bays) when road wear is on.
 */
export interface Paint { layer: number; col: (angle: number) => Rgb; flagged: boolean;
  /** a flagged vertex's fourth road coordinate: the flag and the road's dust (dustCode; none: the flag alone) */
  flag?: number }
export function paintOf(m: RoadMaterial, look: RoadLook, wear: boolean, pavers: PaverLook = look.pavers): Paint {
  const flag = 1 + dustCode(look);
  if (m === 'pavers') return { layer: L.pavers, col: (a) => paverOf(pavers, a), flagged: false, flag };
  if (wear && isAsphalt(m)) { const p = wearParams(look, 2, false); return { layer: MATERIAL_LAYER[m], col: () => p, flagged: true, flag }; }
  return { layer: MATERIAL_LAYER[m], col: () => WHITE, flagged: false, flag };
}

/** a map angle (laying direction along a road) from a station's normal: the tangent's angle, which is all pavers need
 *  (their direction is taken modulo half a turn) */
export const angleOfNormal = (nx: number, nz: number): number => Math.atan2(nx, nz);

// ------------------------------------------------------------------------------------------------ kerbs
/** a kerb's section: metres back from the road face, metres above the road, for a kerb of reveal h; it ends at the
 *  paving behind it (h - CURB_BACK), as Clay's does (src/vendor/roads/three/curbs.ts curbProfile) */
export function curbSection(style: CurbStyle, h: number): [number, number][] {
  const W = CURB_W, back = h - CURB_BACK;
  switch (style) {
    case 'bullnose': {
      // a quarter round of radius r on the road side of the top
      const r = Math.min(0.05, h * 0.4), arc: [number, number][] = [];
      for (let k = 0; k <= 4; k++) { const a = Math.PI * (1 - k / 8); arc.push([r + r * Math.cos(a), h - r + r * Math.sin(a)]); }
      return [[0, -0.02], ...arc, [W, h], [W, back]];
    }
    case 'square': return [[0, -0.02], [0, h - 0.012], [0.012, h], [W, h], [W, back]];
    case 'splayed': return [[0, -0.02], [0.012, Math.min(0.025, h * 0.3)], [Math.min(0.11, W - 0.03), h], [W, h], [W, back]];
    default: {
      // the city's half-battered kerbstone (src/gen/roads.ts KERB_PROFILE), to this height
      const k = h / SHADER_KERB_H;
      return [[0, -0.02], [0.004, 0.072 * k], [0.02, 0.122 * k], [0.036, 0.143 * k], [0.058, h], [W, h], [W, back]];
    }
  }
}

/** the stations of a run with one added at every kerbstone joint (s along it from `s0`), for the plain kerbs' paint */
function atJoints(stations: readonly BandStation[], s0: number): BandStation[] {
  const out: BandStation[] = [];
  const first = stations[0].s, last = stations[stations.length - 1].s;
  let k = Math.floor((s0 + first) / KERB_UNIT) + 1;
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    while (i > 0 && k * KERB_UNIT - s0 < st.s - 1e-4) {
      const s = k * KERB_UNIT - s0;
      if (s > first + 1e-4 && s < last - 1e-4) out.push(stationAt(stations, s));
      k++;
    }
    out.push(st);
  }
  return out;
}

export interface CurbLook { h: number; style: CurbStyle; paint: CurbPaint }
/**
 * A kerb along its stations (Clay's BandStation: a station's kerbLateral is the road face, `outward` the way its section
 * runs back from it). With road wear: precast kerbstones (layer 10) with their coordinates for the shader (metres
 * along from `s0`, back from the face, up its section at the shader's height), the paint as its colour. Without: the
 * clean concrete scan, the paint as a tint kerbstone by kerbstone (every other one black) on the city's plain box
 * section, as the city's plain kerbs. Its two ends are capped.
 */
export function emitCurb(m: CitySolid, stations: readonly BandStation[], outward: 1 | -1, c: CurbLook, wear: boolean, s0: number,
  dropAt?: (st: BandStation) => number): void {
  if (stations.length < 2) return;
  const painted = c.paint !== 'none';
  // (painted without road wear, a stone at a time: the city's plain kerb's box, which keeps Low and Medium's triangles
  // near the unpainted kerb's)
  const sec: [number, number][] = !wear && painted ? [[0, -0.02], [0, c.h], [CURB_W, c.h], [CURB_W, c.h - CURB_BACK]] : curbSection(c.style, c.h);
  const zk = SHADER_KERB_H / c.h;
  const run = !wear && painted ? atJoints(stations, s0) : stations;
  // (`dropAt`: how far down a dropped kerb brings it at a station, 0 .. 1 flush: its section comes down to a 12 mm
  // upstand, its shader coordinates staying the stone's)
  const ring = (st: BandStation, col: Rgb) => {
    const f = dropAt ? dropAt(st) : 0;
    return sec.map(([o, z]) => {
      const { x, z: pz } = stationPoint(st, outward, o), zz = f > 0 && z > 0 ? z * (1 - f) + Math.min(z, 0.012) * f : z;
      return wear ? m.v(x, st.datumY + zz, pz, L.kerb, col, s0 + st.s, o, Math.max(-0.02, z * zk), 0) : m.v(x, st.datumY + zz, pz, L.concreteClean, col);
    });
  };
  const quads = (a: number[], b: number[]) => {
    for (let j = 0; j + 1 < a.length; j++) {
      if (outward > 0) { m.tri(a[j], a[j + 1], b[j + 1]); m.tri(a[j], b[j + 1], b[j]); }
      else { m.tri(b[j], b[j + 1], a[j + 1]); m.tri(b[j], a[j + 1], a[j]); }
    }
  };
  const cap = (r: number[]) => { for (let j = 1; j + 1 < r.length; j++) { m.tri(r[0], r[j], r[j + 1]); m.tri(r[0], r[j + 1], r[j]); } };
  let first: number[] | null = null, prev: number[] | null = null;
  if (wear || !painted) {
    const col = wear ? PAINT_RGB[c.paint] : KERB_RGB;
    for (const st of run) { const r = ring(st, col); if (prev) quads(prev, r); else first = r; prev = r; }
  } else {
    // a stone at a time: each segment takes its stone's colour (the stations fall on the joints)
    for (let i = 0; i + 1 < run.length; i++) {
      const unit = Math.floor((s0 + (run[i].s + run[i + 1].s) / 2) / KERB_UNIT);
      const col = unit % 2 ? KERB_BLACK : PAINT_RGB[c.paint];
      const a = ring(run[i], col), b = ring(run[i + 1], col);
      quads(a, b);
      first ??= a; prev = b;
    }
  }
  if (first && prev && first !== prev) { cap(first); cap(prev); }
}

// ------------------------------------------------------------------------------------------------ paved strips
/**
 * A strip across a band of stations, from `from` to `to` metres out from each station's kerbLateral (Clay's footway
 * bedding: src/vendor/roads/three/paving.ts emitPavedBase), at the band's heights (`y(station, out)`), split
 * across into `cols` (draped on the ground where the strip lies on it). Laid with `paint`; a paver colour that wraps
 * round (its direction is stored modulo half a turn) is held at the end of its range for the step where it does, so a
 * quad never sweeps through every angle.
 */
export function emitStrip(m: CitySolid, stations: readonly BandStation[], outward: 1 | -1, from: number, to: number, cols: number,
  y: (st: BandStation, out: number) => number, paint: Paint): void {
  if (stations.length < 2) return;
  let prev: number[] | null = null, prevR = -1;
  for (const st of stations) {
    const ang = angleOfNormal(st.nx, st.nz);
    const col = paint.col(ang);
    const push = (cc: Rgb) => {
      const r: number[] = [];
      for (let k = 0; k <= cols; k++) {
        const o = from + ((to - from) * k) / cols, { x, z } = stationPoint(st, outward, o);
        r.push(paint.flagged ? m.v(x, y(st, o), z, paint.layer, cc, 0, 0, 0, paint.flag ?? 1) : m.v(x, y(st, o), z, paint.layer, cc));
      }
      return r;
    };
    if (prev && paint.layer === L.pavers && Math.abs(col[0] - prevR) > 128) {
      // the direction wrapped: close the step with this station at the end of the previous one's range
      const held = push([prevR > 128 ? 255 : 0, col[1], col[2]]);
      for (let k = 0; k < cols; k++) m.quadUp(prev[k], prev[k + 1], held[k + 1], held[k]);
      prev = null;
    }
    const ring = push(col);
    if (prev) for (let k = 0; k < cols; k++) m.quadUp(prev[k], prev[k + 1], ring[k + 1], ring[k]);
    prev = ring; prevR = col[0];
  }
}

/** an upright face along a run of steps (from height a to b at each), facing the lower side: cast concrete (the city's
 *  sidewalk sides take the old concrete scan, which reads black in shade on a face this tall) */
export function emitRiser(m: CitySolid, run: readonly { a: number; b: number; x: number; z: number; nx: number; nz: number }[], side: -1 | 1): void {
  let prev: [number, number] | null = null, prevFace = 0;
  for (const p of run) {
    if (!Number.isFinite(p.a) || !Number.isFinite(p.b) || Math.abs(p.a - p.b) < 0.01) { prev = null; continue; }
    const face = p.a > p.b ? side : -side;
    const top = m.v(p.x, Math.max(p.a, p.b), p.z, L.concreteClean, SIDE_RGB), bot = m.v(p.x, Math.min(p.a, p.b), p.z, L.concreteClean, SIDE_RGB);
    if (prev && face === prevFace) m.quadFacing(prev[1], prev[0], top, bot, p.nx * face, p.nz * face);
    prev = [top, bot]; prevFace = face;
  }
}

// ------------------------------------------------------------------------------------------------ Clay's meshes
/** a vertex of Clay's carriageway, as the replicated build found it: its strip's road, metres along, offset, half width
 *  of the lanes, the inset of the real edge, and its band */
export interface CarriagewayVertex { owner: string; s: number; t: number; hw: number; inset: number; band: 'shoulder' | 'carriageway' | 'median'; lanes: number; oneWay: boolean; angle: number }

const isGreen = (r: number, g: number, b: number) => g > r * 1.12 && g > b * 1.12;

/**
 * Clay's surface mesh (carriageways first, then junction pads, car parks and aprons: src/vendor/roads/three/
 * roadMeshes.ts) in the city's layout. `cw` is its carriageway vertices, one each, in order (empty when the replicated
 * build did not match: then every vertex is laid as a pad is); `dropMedian` names the roads whose median band a raised
 * island covers. Anything green (a roundabout's island, a flush median, a hedge) is grass.
 */
export function convertClaySurfaces(m: CitySolid, g: BufferGeometry, owners: readonly string[], cw: readonly CarriagewayVertex[],
  looks: (id: string) => RoadLook, wear: boolean, dropMedian: ReadonlySet<string>): void {
  const pos = g.getAttribute('position'), col = g.getAttribute('color'), idx = g.index;
  if (!pos || !idx) return;
  const P = pos.array as Float32Array, C = col.array as Float32Array, I = idx.array;
  const map = new Int32Array(pos.count).fill(-1);
  const at = (k: number, owner: string): number => {
    if (map[k] >= 0) return map[k];
    const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
    let v: number;
    if (k < cw.length) {
      const c = cw[k], look = looks(c.owner);
      // (a median's band: grass, or bare earth where its grass was deleted in the editor)
      if (c.band === 'median') v = m.v(x, y, z, look.median === 'earth' ? L.laterite : L.turf, WHITE);
      else {
        const mat = c.band === 'shoulder' && look.shoulder !== 'same' ? look.shoulder : look.material;
        if (mat === 'pavers') v = m.v(x, y, z, L.pavers, paverOf(look.pavers, c.angle));
        else if (wear && isAsphalt(mat)) v = m.v(x, y, z, MATERIAL_LAYER[mat], wearParams(look, c.lanes, c.oneWay), c.s, c.t, c.hw, c.inset + dustCode(look));
        else v = m.v(x, y, z, MATERIAL_LAYER[mat], WHITE);
      }
    } else if (isGreen(C[k * 3], C[k * 3 + 1], C[k * 3 + 2])) v = m.v(x, y, z, L.turf, WHITE);
    else {
      const look = looks(owner), p = paintOf(look.material, look, wear);
      v = p.flagged ? m.v(x, y, z, p.layer, p.col(0), 0, 0, 0, p.flag ?? 1) : m.v(x, y, z, p.layer, p.col(0));
    }
    map[k] = v;
    return v;
  };
  for (let t = 0; t * 3 < I.length; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    if (a < cw.length && cw[a].band === 'median' && dropMedian.has(cw[a].owner)) continue;
    m.owner = owners[t] ?? '';
    m.tri(at(a, m.owner), at(b, m.owner), at(c, m.owner));
  }
}

/** a grid of the roads' centre-line points, to find which road a painted line belongs to (Clay keeps no owners for them) */
export class NearestRoad {
  private cells = new Map<number, { x: number; z: number; id: string }[]>();
  constructor(private readonly size = 8) {}
  private key(cx: number, cz: number): number { return (cx + 32768) * 65536 + (cz + 32768); }
  add(x: number, z: number, id: string): void {
    const k = this.key(Math.floor(x / this.size), Math.floor(z / this.size));
    let l = this.cells.get(k);
    if (!l) this.cells.set(k, (l = []));
    l.push({ x, z, id });
  }
  /** the nearest road within a cell and a half ('' none) */
  at(x: number, z: number): string {
    const cx = Math.floor(x / this.size), cz = Math.floor(z / this.size);
    let best = Infinity, id = '';
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const p of this.cells.get(this.key(cx + i, cz + j)) ?? []) {
        const d = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d < best) { best = d; id = p.id; }
      }
    }
    return id;
  }
}

/** the yellow of the class's centre lines, as the decal shader paints it (0 white, 1 yellow, 2 a slab joint) */
function paintCode(r: number, g: number, b: number): number {
  if (Math.max(r, g, b) < 0.3) return 2;
  return r > 0.3 && g > 0.2 && b < r * 0.45 ? 1 : 0;
}

/**
 * Clay's painted lines (lane lines, centre lines, stop lines, crossings, hatching, bay lines; concrete's slab joints) as
 * the city's worn paint: solid-paint decals (DK.solid) whose fade is the road's paint condition, whose seed is its
 * variation, and whose size carries the colour (white, yellow, a joint). Clay has already cut the dashes. `off`: where
 * the paint stops (which of its points: on a speed ramp, src/workers/drawnRoads.ts), a triangle with a corner there left out,
 * so a dash goes whole.
 */
export function markingDecals(d: CityDecals, g: BufferGeometry, roads: Pick<NearestRoad, 'at'>, looks: (id: string) => RoadLook,
  off?: (points: Float32Array) => Uint8Array): void {
  const pos = g.getAttribute('position'), col = g.getAttribute('color'), idx = g.index;
  if (!pos || !idx) return;
  const P = pos.array as Float32Array, C = col.array as Float32Array, I = idx.array;
  const map = new Int32Array(pos.count).fill(-1), cut = off?.(P);
  for (let t = 0; t * 3 < I.length; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    if (cut && (cut[a] || cut[b] || cut[c])) continue;
    const id = roads.at((P[a * 3] + P[b * 3] + P[c * 3]) / 3, (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3);
    const look = looks(id);
    if (!isSealed(look.material)) continue;                // (no paint on laterite or gravel)
    const fade = Math.round(40 + 215 * look.paint);
    const v = (k: number) => {
      if (map[k] >= 0) return map[k];
      let code = paintCode(C[k * 3], C[k * 3 + 1], C[k * 3 + 2]);
      if (code === 1 && look.lines === 'white') code = 0;
      return (map[k] = d.v(P[k * 3], P[k * 3 + 1], P[k * 3 + 2], 0, 0, 2, fade, look.seed, code));
    };
    d.i.push(v(a), v(b), v(c));
  }
}
