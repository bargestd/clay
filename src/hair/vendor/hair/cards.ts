import { atlasStrips, stripsWith, type StripRect, type StripTag } from './atlas';
import type { Guide } from './guides';
import { Random } from '../math/random';
import type { CardLayer, CardParams, Vec3 } from './style';
import { alongStrand, packRide, packSwing, swingAt, type Swing, type SwingProfile } from './swing';

/**
 * GPU-ready card mesh for one LOD. Attributes are packed to 57 bytes per vertex:
 *   position  f32 x3
 *   normal    i8 x4 (normalized) — "volume" normal: the outward normal of the hair mass
 *   tangent   i8 x4 (normalized) — strand direction, root to tip
 *   uv        f32 x2             — atlas coordinates
 *   data      u8 x4 (normalized) — x: root-to-tip along the card, y: card random,
 *                                  z: ambient occlusion, w: position across the card
 *   swing     i16 x4 (normalized) — how the line of the vertex's strand gives way to gravity: xyz
 *                                  the arm it swings on (over ARM_RANGE metres), w the share of
 *                                  gravity's turn it takes
 *   held      i16 x4 (normalized) — the same while the head holds the hair up (a small tip of the head)
 *   ride      i16 x4 (normalized) — how the vertex rides on that line: xyz where it sits from it
 *                                  (over RIDE_RANGE metres), w half of how much further the strand's
 *                                  own direction turns there than its arm
 *   rest      u8 (normalized)     — how far the vertex stays with the shoulders when the head turns
 *                                  on them: 0 it goes with the head, 1 it stays where it lies
 */
export interface CardMeshData {
  position: Float32Array;
  normal: Int8Array;
  tangent: Int8Array;
  uv: Float32Array;
  data: Uint8Array;
  swing: Int16Array;
  held: Int16Array;
  ride: Int16Array;
  rest: Uint8Array;
  index: Uint16Array | Uint32Array;
  /** Per card: centroid xyz, for view-dependent sorting. */
  centroids: Float32Array;
  /** Per card: first index and index count. */
  ranges: Uint32Array;
  /** Per card: layer (braids use 255). */
  layers: Uint8Array;
  cards: number;
  triangles: number;
}

export interface CardRow {
  p: Vec3;
  /** Strand tangent. */
  t: Vec3;
  /** Card width direction (unit). */
  w: Vec3;
  /** Card normal (unit, perpendicular to t and w). */
  n: Vec3;
  /** Volume normal for shading (unit). */
  vn: Vec3;
  width: number;
  /** Atlas v at this row. */
  v: number;
  /** Root-to-tip parameter 0..1. */
  s: number;
  /** For one side of a tube: the angle it spans round the tube (radians), so its shading normal turns across its width. */
  round?: number;
  /** How the strand's line gives way to gravity at this row (see swing.ts); none: the row stays where it is. */
  swing?: Swing;
  /** The same while the head holds the hair up (default: as `swing`: nothing holds it). */
  held?: Swing;
  /** The point of the strand's line the row rides on, when that is not its own middle (one side of a rope rides on the rope's middle). */
  spine?: Vec3;
  /** How far the row stays with the shoulders when the head turns on them, 0..1 (see swing.ts: shoulderShare); none: it goes with the head. */
  rest?: number;
}

export class CardBuilder {
  private pos: number[] = [];
  private nrm: number[] = [];
  private tan: number[] = [];
  private uvs: number[] = [];
  private dat: number[] = [];
  private swg: number[] = [];
  private hld: number[] = [];
  private rid: number[] = [];
  private rst: number[] = [];
  private idx: number[] = [];
  private cent: number[] = [];
  private rng: number[] = [];
  private lay: number[] = [];

  get vertexCount() {
    return this.pos.length / 3;
  }

  /**
   * Append a card made of rows across a strand. cross = vertices per row (2 = flat,
   * 3 = bent: the middle vertex bulges outward by bend × width, which makes cards
   * read as volume from grazing angles).
   */
  addCard(rows: CardRow[], cross: 2 | 3, bend: number, strip: StripRect, random: number, layer: number) {
    const base = this.vertexCount;
    const start = this.idx.length;
    let cx = 0, cy = 0, cz = 0;
    for (const r of rows) {
      for (let c = 0; c < cross; c++) {
        const a = c / (cross - 1); // 0..1 across
        const off = (a - 0.5) * r.width;
        const bulge = cross === 3 && c === 1 ? bend * r.width : 0;
        const x = r.p[0] + r.w[0] * off + r.n[0] * bulge;
        const y = r.p[1] + r.w[1] * off + r.n[1] * bulge;
        const z = r.p[2] + r.w[2] * off + r.n[2] * bulge;
        this.pos.push(x, y, z);
        cx += x;
        cy += y;
        cz += z;
        if (r.round) {
          const tilt = (a - 0.5) * r.round, ct = Math.cos(tilt), st = Math.sin(tilt);
          this.nrm.push(r.vn[0] * ct + r.w[0] * st, r.vn[1] * ct + r.w[1] * st, r.vn[2] * ct + r.w[2] * st);
        } else this.nrm.push(r.vn[0], r.vn[1], r.vn[2]);
        this.tan.push(r.t[0], r.t[1], r.t[2]);
        this.uvs.push(strip.u0 + (strip.u1 - strip.u0) * a, r.v);
        this.dat.push(r.s, random, 1, a);
        this.rst.push(r.rest ?? 0);
        const sw = r.swing;
        if (sw && sw.turn > 0) {
          // The strand's line swings on its arm; the vertex rides on the line, turning as the strand does there.
          const on = r.spine ?? r.p;
          const held = r.held ?? sw;
          this.swg.push(sw.arm[0], sw.arm[1], sw.arm[2], sw.turn);
          this.hld.push(held.arm[0], held.arm[1], held.arm[2], held.turn);
          this.rid.push(x - on[0], y - on[1], z - on[2], sw.local / sw.turn);
        } else {
          this.swg.push(0, 0, 0, 0);
          this.hld.push(0, 0, 0, 0);
          this.rid.push(0, 0, 0, 0);
        }
      }
    }
    for (let i = 0; i < rows.length - 1; i++) {
      for (let c = 0; c < cross - 1; c++) {
        const a = base + i * cross + c;
        const b = a + 1;
        const d = a + cross;
        const e = d + 1;
        this.idx.push(a, d, b, b, d, e);
      }
    }
    const n = rows.length * cross;
    this.cent.push(cx / n, cy / n, cz / n);
    this.rng.push(start, this.idx.length - start);
    this.lay.push(layer);
  }

  /** Multiply the AO channel of every vertex by f(position). */
  applyOcclusion(f: (x: number, y: number, z: number, s: number) => number) {
    for (let v = 0; v < this.vertexCount; v++) {
      this.dat[v * 4 + 2] *= f(this.pos[v * 3], this.pos[v * 3 + 1], this.pos[v * 3 + 2], this.dat[v * 4]);
    }
  }

  finish(): CardMeshData {
    const vc = this.vertexCount;
    const i8 = (src: number[]) => {
      const out = new Int8Array(vc * 4);
      for (let v = 0; v < vc; v++) {
        const x = src[v * 3], y = src[v * 3 + 1], z = src[v * 3 + 2];
        const l = Math.hypot(x, y, z) || 1;
        out[v * 4] = Math.round((x / l) * 127);
        out[v * 4 + 1] = Math.round((y / l) * 127);
        out[v * 4 + 2] = Math.round((z / l) * 127);
      }
      return out;
    };
    const data = new Uint8Array(vc * 4);
    for (let i = 0; i < data.length; i++) data[i] = Math.round(Math.min(1, Math.max(0, this.dat[i])) * 255);
    const swing = new Int16Array(vc * 4), held = new Int16Array(vc * 4), ride = new Int16Array(vc * 4);
    for (let v = 0; v < vc; v++) {
      packSwing(swing, v * 4, this.swg[v * 4], this.swg[v * 4 + 1], this.swg[v * 4 + 2], this.swg[v * 4 + 3]);
      packSwing(held, v * 4, this.hld[v * 4], this.hld[v * 4 + 1], this.hld[v * 4 + 2], this.hld[v * 4 + 3]);
      packRide(ride, v * 4, this.rid[v * 4], this.rid[v * 4 + 1], this.rid[v * 4 + 2], this.rid[v * 4 + 3]);
    }
    const rest = new Uint8Array(vc);
    for (let v = 0; v < vc; v++) rest[v] = Math.round(Math.min(1, Math.max(0, this.rst[v])) * 255);
    return {
      position: new Float32Array(this.pos),
      normal: i8(this.nrm),
      tangent: i8(this.tan),
      uv: new Float32Array(this.uvs),
      data,
      swing,
      held,
      ride,
      rest,
      index: vc < 65536 ? new Uint16Array(this.idx) : new Uint32Array(this.idx),
      centroids: new Float32Array(this.cent),
      ranges: new Uint32Array(this.rng),
      layers: new Uint8Array(this.lay),
      cards: this.lay.length,
      triangles: this.idx.length / 3,
    };
  }
}

/**
 * How a guide gives way to gravity, point by point: hanging free from its root, and with
 * the head holding it up where it lies on it. `rest`: per point, how far it stays with the
 * shoulders when the head turns on them (none: it goes with the head).
 */
export interface GuideSwing {
  free: SwingProfile;
  held: SwingProfile;
  rest?: Float32Array;
}

/** Nominal length of hair a strip depicts, used to decide how much of a strip a card maps. */
const NOMINAL_LONG = 0.12, NOMINAL_SHORT = 0.055;
const LENGTH_TAGS: StripTag[] = ['long', 'short'];

/** Textures a strip depicts. A card only gets one of these when its layer asks for it by name. */
const TEXTURE_TAGS: StripTag[] = ['wavy', 'curly', 'spiky'];
const SPECIAL_TAGS: StripTag[] = ['braid', 'fuzz', 'loc', 'halo', 'twist', 'plait', 'tuft'];

export function pickStrip(layer: CardLayer, length: number, rng: Random): StripRect {
  const sets = layer.strips;
  const tags = sets[rng.int(sets.length)];
  const cls: StripTag = length > 0.065 ? 'long' : 'short';
  const special = tags.some((t) => SPECIAL_TAGS.includes(t));
  const withClass = tags.some((t) => LENGTH_TAGS.includes(t)) || special ? tags : [...tags, cls];
  const avoid = layer.avoid ?? [];
  // Straight hair never picks up a coiled or wavy strip just because it shares a layer tag.
  const allowed = (s: StripRect) =>
    !s.tags.some((t) => avoid.includes(t)) &&
    !s.tags.some((t) => TEXTURE_TAGS.includes(t) && !tags.includes(t)) &&
    (special || !s.tags.some((t) => SPECIAL_TAGS.includes(t)));
  let pool = stripsWith(...withClass).filter(allowed);
  if (pool.length === 0) pool = stripsWith(...tags).filter(allowed);
  if (pool.length === 0) {
    // Nothing matches every tag: keep the texture and the length class, drop the layer role.
    const texture = tags.filter((t) => TEXTURE_TAGS.includes(t));
    pool = stripsWith(...texture, cls).filter(allowed);
    if (pool.length === 0) pool = stripsWith(...texture).filter(allowed);
  }
  if (pool.length === 0) pool = atlasStrips().filter((s) => !s.tags.some((t) => SPECIAL_TAGS.includes(t) || TEXTURE_TAGS.includes(t)));
  return pool[rng.int(pool.length)];
}

/** Per-LOD reductions: segment length, width boost, and cross-section vertex count. */
export const LOD_SEGMENT_SCALE = [1, 1.6, 2.5, 3.8];
export const LOD_CROSS: Array<2 | 3> = [3, 3, 2, 2];

const tmpT: Vec3 = [0, 0, 0];

function cross(a: Vec3, b: Vec3, out: Vec3): Vec3 {
  const x = a[1] * b[2] - a[2] * b[1];
  const y = a[2] * b[0] - a[0] * b[2];
  const z = a[0] * b[1] - a[1] * b[0];
  const l = Math.hypot(x, y, z) || 1;
  out[0] = x / l;
  out[1] = y / l;
  out[2] = z / l;
  return out;
}

/**
 * Build one card from a guide for the given LOD.
 * widthScale compensates for the roots that coarser LODs drop. `swing`: how the guide
 * gives way to gravity, point by point, without and with the head's support (none: the
 * card holds its place).
 */
export function buildGuideCard(
  builder: CardBuilder,
  guide: Guide,
  layer: CardLayer,
  params: CardParams,
  lod: number,
  widthScale: number,
  swing?: GuideSwing,
) {
  // Everything random about a card derives from the guide, so LODs agree.
  const rng = new Random(Math.floor(guide.random * 4294967295));
  const strip = pickStrip(layer, guide.baseLength, rng);
  // Very short hair gets cards no wider than it is long, so a fade's stubble is tufts, not tiles.
  const width = Math.min(layer.width * widthScale * rng.range(0.85, 1.15), Math.max(0.0035, guide.length * 1.15)) * (guide.widthScale ?? 1);
  const roll = guide.roll ?? 0;
  const twistTip = rng.gauss() * layer.twist + roll;
  const twistRoot = rng.gauss() * layer.twist * 0.25 + roll;
  const random = rng.next();

  const segLen = params.segment * LOD_SEGMENT_SCALE[lod];
  const gp = guide.points, gn = guide.normals;
  const gCount = gp.length / 3;
  // Bend-aware segment count: more rows where the guide curves.
  let turning = 0;
  for (let i = 1; i < gCount - 1; i++) {
    const ax = gp[i * 3] - gp[i * 3 - 3], ay = gp[i * 3 + 1] - gp[i * 3 - 2], az = gp[i * 3 + 2] - gp[i * 3 - 1];
    const bx = gp[i * 3 + 3] - gp[i * 3], by = gp[i * 3 + 4] - gp[i * 3 + 1], bz = gp[i * 3 + 5] - gp[i * 3 + 2];
    const c = (ax * bx + ay * by + az * bz) / ((Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz)) || 1);
    turning += Math.acos(Math.min(1, Math.max(-1, c)));
  }
  // Long hair gets a few more rows so it can drape; curled guides need rows to follow their turns.
  const maxSeg = Math.round(([12, 8, 5, 3][lod] + (guide.length > 0.16 ? [4, 2, 1, 0][lod] : 0)) * (guide.curled ? [1.9, 1.6, 1.3, 1][lod] : 1));
  const segs = Math.min(maxSeg, Math.max(lod >= 2 ? 1 : 2, Math.round(guide.length / segLen), Math.ceil(turning / [0.26, 0.4, 0.6, 0.9][lod])));

  const nominal = strip.tags.includes('long') ? NOMINAL_LONG : NOMINAL_SHORT;
  const frac = strip.tags.includes('braid') || strip.tags.includes('fuzz') ? 1 : Math.min(1, Math.max(0.4, guide.length / nominal));
  const vTip = strip.v1;
  const vRoot = strip.v1 - (strip.v1 - strip.v0) * frac;

  // A stable sideways axis for rows where the head normal can't give one.
  const spin = random * Math.PI * 2;
  const lastW: Vec3 = [Math.cos(spin), 0, Math.sin(spin)];
  const rowAt = (sN: number, v: number): CardRow => {
    const f = sN * (gCount - 1);
    const i = Math.min(gCount - 2, Math.floor(f));
    const u = f - i;
    const p: Vec3 = [0, 0, 0], n: Vec3 = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      p[a] = gp[i * 3 + a] + (gp[(i + 1) * 3 + a] - gp[i * 3 + a]) * u;
      n[a] = gn[i * 3 + a] + (gn[(i + 1) * 3 + a] - gn[i * 3 + a]) * u;
    }
    // Tangent from the guide segment around this row.
    const i0 = Math.max(0, Math.round(f) - 1), i1 = Math.min(gCount - 1, Math.round(f) + 1);
    tmpT[0] = gp[i1 * 3] - gp[i0 * 3];
    tmpT[1] = gp[i1 * 3 + 1] - gp[i0 * 3 + 1];
    tmpT[2] = gp[i1 * 3 + 2] - gp[i0 * 3 + 2];
    const tl = Math.hypot(tmpT[0], tmpT[1], tmpT[2]) || 1;
    const t: Vec3 = [tmpT[0] / tl, tmpT[1] / tl, tmpT[2] / tl];
    // Width lies in the layer (tangent to the head); twist rotates it about the strand.
    // Where the strand stands straight off the head that is undefined: carry the last row's.
    const w: Vec3 = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
    let wl = Math.hypot(w[0], w[1], w[2]);
    if (wl < 0.2) {
      const d = lastW[0] * t[0] + lastW[1] * t[1] + lastW[2] * t[2];
      w[0] = lastW[0] - t[0] * d;
      w[1] = lastW[1] - t[1] * d;
      w[2] = lastW[2] - t[2] * d;
      wl = Math.hypot(w[0], w[1], w[2]) || 1;
    }
    w[0] /= wl;
    w[1] /= wl;
    w[2] /= wl;
    lastW[0] = w[0];
    lastW[1] = w[1];
    lastW[2] = w[2];
    const tw = twistRoot + (twistTip - twistRoot) * sN;
    const c = Math.cos(tw), sn = Math.sin(tw);
    const cn = cross(t, w, [0, 0, 0]);
    const wr: Vec3 = [w[0] * c + cn[0] * sn, w[1] * c + cn[1] * sn, w[2] * c + cn[2] * sn];
    const nr = cross(t, wr, [0, 0, 0]);
    return { p, t, w: wr, n: nr, vn: n, width: width * (1 - params.taper * sN), v, s: sN, swing: swing ? swingAt(swing.free, f) : undefined, held: swing ? swingAt(swing.held, f) : undefined, rest: alongStrand(swing?.rest, f) };
  };

  // Tiled cards: consecutive pieces along the guide, each mapping the whole strip
  // (long curls keep their scale instead of stretching into waves).
  const pieces = layer.tile && guide.length > layer.tile * 1.4 ? Math.round(guide.length / layer.tile) : 1;
  if (pieces > 1) {
    const per = Math.max(lod >= 2 ? 1 : 2, Math.ceil(segs / pieces));
    for (let j = 0; j < pieces; j++) {
      const rows: CardRow[] = [];
      for (let s = 0; s <= per; s++) {
        const local = s / per;
        // Pieces overlap a little so the seams hide under the strands.
        const sN = Math.min(1, (j + local * 1.12) / pieces);
        rows.push(rowAt(sN, strip.v0 + (strip.v1 - strip.v0) * (j === 0 ? local : 0.08 + 0.92 * local)));
      }
      builder.addCard(rows, LOD_CROSS[lod], params.bend, strip, random, guide.layer);
    }
    return;
  }

  const rows: CardRow[] = [];
  for (let s = 0; s <= segs; s++) {
    const sN = s / segs;
    rows.push(rowAt(sN, vRoot + (vTip - vRoot) * sN));
  }
  builder.addCard(rows, LOD_CROSS[lod], params.bend, strip, random, guide.layer);
}
