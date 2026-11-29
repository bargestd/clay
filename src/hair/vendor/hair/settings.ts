import { hairCollisionSdf } from '../head/headSdf';
import { activeScalp, hairlineY, scalpPoint, type ScalpPoint } from '../head/scalp';
import { mix, smoothstep } from '../math/scalar';
import { braidField, cornrowRows } from './braids';
import { emptySection, sectionGrid } from './sections';
import type { BraidParams, CardLayer, HairStyle, Vec3 } from './style';
import type { StripTag } from './atlas';
import { styleHold } from './swing';

/**
 * What a user can change about a hairstyle without grooming it strand by strand:
 * the fade, the hair's texture (curl, frizz, relaxing), overall length and volume,
 * a part, and razor lines. A style supplies defaults; resolveStyle() folds the
 * settings into the style's own fields, so the generator and the renderer only ever
 * see a plain HairStyle.
 */

/** Clipper work around the sides and back: a gradient from short (or skin) up into the top. */
export interface FadeParams {
  /** Top of the blend above the top of the ear, at the sides (m): ~0.02 low, ~0.04 mid, ~0.06 high. */
  height: number;
  /** Height of the blend below that line (m): the distance the gradient is stretched over. */
  blend: number;
  /** 0 = the line stays level round the head; 1 = it follows the hairline down behind the ear (drop fade). */
  drop: number;
  /** 0 = fade by height; 1 = fade in an arc around the ear (burst fade). */
  burst: number;
  /** Length at the bottom of the gradient (m); 0 = skin. */
  bottom: number;
  /** Length at the top of the gradient (m), where the clippers hand over to the top. */
  top: number;
  /** Height above the blend over which hair reaches the style's own length (m); 0 = disconnected (undercut). */
  connect: number;
  /** Shape of the gradient: 1 = even; above 1 stays short for longer; below 1 lengthens early. */
  curve: number;
}

export interface TextureParams {
  /** Curl pattern: 0 straight, 0.35 wavy, 0.65 curly, 1 coily. */
  curl: number;
  /** Diameter of a curl (m): ~0.03 loose waves, ~0.012 ringlets, ~0.005 tight coils. */
  curlSize: number;
  /** Unruly strands: 0 sleek, 1 frizzy. */
  frizz: number;
  /** How strongly strands gather into separate locks, 0..1. */
  clump: number;
  /** Relaxing (chemical or heat straightening), 0..2: up to 1 it uncoils, lengthens, flattens and glosses the hair; past 1 the hair is pressed sleeker still. */
  relax: number;
}

export interface ShapeParams {
  /** Multipliers on the style's own length and volume. */
  length: number;
  volume: number;
  /** Fullness: how much hair there is. More cards; more locs, braids or twists (smaller sections); a denser coat. */
  density: number;
  /** Hold: how firmly the hair keeps its shape against gravity when the head turns, as a multiple of the style's own (below 1 limp, above 1 stiff). */
  hold: number;
}

/** How the scalp is parted into sections that each gather into one rope (a loc, a braid, a twist). */
export interface SectionParams {
  /** Width of a section (m): about 0.02 for medium box braids, 0.012 for small, 0.03 for jumbo. */
  size: number;
  /** Shape of the parting: square boxes, boxes laid like bricks, diamonds, or uneven (freeform locs). */
  pattern: 'box' | 'brick' | 'diamond' | 'free';
  /** Width of the bare part lines between sections (m). */
  line: number;
}

/** Where the hair starts from on top of the head: the crown hair radiates from, the middle of the parting. */
export interface OriginParams {
  /** Offset from the head's own crown (m): + x = the character's left, + z = forward. */
  x: number;
  z: number;
}

/** Cornrows and braids woven on the scalp. */
export interface BraidSettings {
  /** Number of rows (styles laid out by number only). */
  count: number;
  /** Distance between neighbouring rows (m; styles laid out by number only). */
  spacing: number;
  /** Width of a braid (m). */
  size: number;
  /** Length of the free tail (m). */
  tail: number;
  /** Weave: links per metre along the braid (more = a tighter, finer weave). */
  frequency: number;
  /** How far the braid stands off the scalp, as a share of its width. */
  thickness: number;
  /** How far out from each braid the hair on the scalp at its base grows, as a share of the way to the part. */
  baseLength: number;
  /** How wavy that hair is, 0 (straight) .. 1. */
  baseWave: number;
}

/** A style's braids as settings (its own, with any changes). */
export function resolvedBraids(style: HairStyle, s?: StyleSettings): BraidSettings | null {
  const b = style.braids;
  if (!b) return null;
  return {
    count: b.layout?.count ?? b.rows.length, spacing: b.layout?.spacing ?? 0.0175, size: b.rows[0]?.width ?? 0.013,
    tail: b.tail, frequency: b.frequency, thickness: b.thickness, baseLength: b.baseLength ?? 1, baseWave: b.baseWave ?? 0, ...s?.braids,
  };
}

function braidsFor(base: BraidParams, b: BraidSettings): BraidParams {
  const own = base.rows[0]?.width ?? 0.013;
  const rows = base.layout ? cornrowRows(Math.round(b.count), b.spacing, b.size) : base.rows.map((r) => ({ ...r, width: (r.width * b.size) / own }));
  return { ...base, rows, tail: b.tail, frequency: b.frequency, thickness: b.thickness, baseLength: b.baseLength, baseWave: b.baseWave };
}

export const DEFAULT_SECTIONS: SectionParams = { size: 0.02, pattern: 'brick', line: 0.0014 };
export const DEFAULT_ORIGIN: OriginParams = { x: 0, z: 0 };
export const SECTION_PATTERNS: Array<[SectionParams['pattern'], string]> = [['box', 'Box'], ['brick', 'Brick'], ['diamond', 'Diamond'], ['free', 'Freeform']];

/**
 * Strand types, after the usual 1–4 hair typing. Type 4 is Afro-textured hair: each
 * strand is a tight coil or zig-zag a few millimetres across, so hair shrinks to a
 * fraction of its length, stands as a mass and scatters light instead of shining.
 */
export const STRAND_TYPES: Record<string, { name: string; texture: TextureParams; softness: number }> = {
  straight: { name: 'Type 1 · straight', texture: { curl: 0, curlSize: 0.03, frizz: 0.15, clump: 0.5, relax: 0 }, softness: 0.15 },
  wavy: { name: 'Type 2 · wavy', texture: { curl: 0.35, curlSize: 0.03, frizz: 0.3, clump: 0.5, relax: 0 }, softness: 0.25 },
  curly: { name: 'Type 3 · curly', texture: { curl: 0.68, curlSize: 0.014, frizz: 0.45, clump: 0.65, relax: 0 }, softness: 0.45 },
  coily: { name: 'Type 4A · coily', texture: { curl: 0.88, curlSize: 0.008, frizz: 0.6, clump: 0.6, relax: 0 }, softness: 0.7 },
  kinky: { name: 'Type 4C · kinky', texture: { curl: 1, curlSize: 0.0045, frizz: 0.8, clump: 0.4, relax: 0 }, softness: 0.85 },
};

/** A part: a line over the top of the head that hair is combed away from; optionally shaved in (hard part). */
export interface PartParams {
  /** Where it meets the front hairline (m, + = the character's left). */
  x: number;
  /** Direction, radians: 0 runs straight back, + swings outwards towards the back. */
  angle: number;
  /** How far back it runs from the hairline (m); 0 = no part. */
  length: number;
  /** Width of the shaved line (m); 0 = a combed part only. */
  width: number;
  /** How strongly the hair is combed away from it, 0..1. */
  comb: number;
  /** Zig-zag: how far the line swings to each side (m); 0 = straight. */
  zigzag?: number;
}

/** A line shaved into the hair with a razor or trimmer (a "design" or slit). */
export interface RazorCut {
  /** Points on the scalp, xyz per point. */
  points: number[];
  /** Width of the line (m). */
  width: number;
}

export interface StyleSettings {
  /** null removes the style's own fade. */
  fade?: Partial<FadeParams> | null;
  texture?: Partial<TextureParams>;
  shape?: Partial<ShapeParams>;
  part?: Partial<PartParams> | null;
  cuts?: RazorCut[];
  sections?: Partial<SectionParams>;
  braids?: Partial<BraidSettings>;
  origin?: Partial<OriginParams>;
  /** Shading softness, 0 (glossy) .. 1 (matte and soft). */
  softness?: number;
}

export const DEFAULT_SHAPE: ShapeParams = { length: 1, volume: 1, density: 1, hold: 1 };
export const DEFAULT_PART: PartParams = { x: -0.035, angle: 0, length: 0, width: 0, comb: 0.8 };

/** Clipper guards, for labelling lengths. */
export const GUARDS: Array<[string, number]> = [['skin', 0], ['#0', 0.0015], ['#1', 0.003], ['#2', 0.006], ['#3', 0.010], ['#4', 0.013]];

export const FADE_PRESETS: Record<string, { name: string; fade: FadeParams | null }> = {
  none: { name: 'None', fade: null },
  taper: { name: 'Taper (sideburns and nape)', fade: { height: 0.004, blend: 0.03, drop: 1, burst: 0, bottom: 0.0008, top: 0.012, connect: 0.03, curve: 0.9 } },
  low: { name: 'Low fade', fade: { height: 0.02, blend: 0.03, drop: 0.45, burst: 0, bottom: 0.0005, top: 0.01, connect: 0.03, curve: 1 } },
  mid: { name: 'Mid fade', fade: { height: 0.038, blend: 0.04, drop: 0.35, burst: 0, bottom: 0.0005, top: 0.01, connect: 0.028, curve: 1 } },
  high: { name: 'High fade', fade: { height: 0.056, blend: 0.045, drop: 0.25, burst: 0, bottom: 0.0005, top: 0.01, connect: 0.022, curve: 1 } },
  skinLow: { name: 'Low skin fade', fade: { height: 0.024, blend: 0.026, drop: 0.45, burst: 0, bottom: 0, top: 0.009, connect: 0.03, curve: 1.25 } },
  skinMid: { name: 'Mid skin fade', fade: { height: 0.04, blend: 0.034, drop: 0.35, burst: 0, bottom: 0, top: 0.009, connect: 0.026, curve: 1.25 } },
  skinHigh: { name: 'High skin fade', fade: { height: 0.058, blend: 0.04, drop: 0.25, burst: 0, bottom: 0, top: 0.009, connect: 0.02, curve: 1.25 } },
  drop: { name: 'Drop fade', fade: { height: 0.036, blend: 0.038, drop: 1, burst: 0, bottom: 0, top: 0.01, connect: 0.028, curve: 1.1 } },
  burst: { name: 'Burst fade', fade: { height: 0.02, blend: 0.04, drop: 0, burst: 1, bottom: 0, top: 0.012, connect: 0.03, curve: 1.1 } },
  shadow: { name: 'Shadow fade', fade: { height: 0.036, blend: 0.045, drop: 0.35, burst: 0, bottom: 0.0018, top: 0.011, connect: 0.03, curve: 0.9 } },
  undercut: { name: 'Undercut (disconnected)', fade: { height: 0.044, blend: 0.003, drop: 0.3, burst: 0, bottom: 0.003, top: 0.003, connect: 0, curve: 1 } },
};

/** Longest hair the fur shells draw (m); cards carry anything longer. */
export const SHELL_MAX = 0.0065;
/** Shortest hair that gets cards (m). */
export const CARD_MIN = 0.0045;

const TEXTURE_TAGS: StripTag[] = ['wavy', 'curly', 'spiky'];

/** Curl class of a curl amount: the atlas has straight, wavy and coiled strips. */
export function curlClass(curl: number): 'straight' | 'wavy' | 'curly' {
  return curl < 0.18 ? 'straight' : curl < 0.52 ? 'wavy' : 'curly';
}

/** The texture a style's own card layers depict. */
export function styleTexture(style: HairStyle): TextureParams {
  let curly = 0, wavy = 0, sets = 0;
  for (const l of style.cards.layers) {
    for (const tags of l.strips) {
      sets++;
      if (tags.includes('curly')) curly++;
      else if (tags.includes('wavy')) wavy++;
    }
  }
  const coily = style.locs || style.braids ? 1 : 0;
  const curl = sets ? (curly > sets * 0.4 ? 0.9 : wavy > sets * 0.3 ? 0.35 : 0) : coily;
  const scatter = style.cards.layers[1]?.scatter ?? 0.07;
  const base: TextureParams = {
    curl,
    curlSize: curl > 0.8 ? 0.006 : curl > 0.5 ? 0.014 : 0.03,
    frizz: Math.min(1, Math.max(0, scatter / 0.2)) * 0.6 + (curl > 0.5 ? 0.2 : 0),
    clump: 0.5,
    relax: 0,
  };
  return { ...base, ...style.texture };
}

/** Replace the texture tags of a layer's strip choices with those of a curl class. */
function retexture(layers: CardLayer[], cls: 'straight' | 'wavy' | 'curly'): CardLayer[] {
  return layers.map((l) => {
    const strips = l.strips.map((tags) => {
      const plain = tags.filter((t) => !TEXTURE_TAGS.includes(t) || (t === 'spiky' && cls === 'straight'));
      // Coil strips are all short; long curly cards tile them.
      const kept = cls === 'curly' ? plain.filter((t) => t !== 'long' && t !== 'mid' && t !== 'flyaway') : plain;
      return cls === 'straight' ? plain : ([...kept, cls] as StripTag[]);
    });
    const avoid = (l.avoid ?? []).filter((t) => t !== cls);
    const out: CardLayer = { ...l, strips, avoid: cls === 'straight' ? [...new Set<StripTag>([...avoid, 'wavy', 'curly'])] : avoid };
    if (cls === 'curly') out.tile = l.tile ?? 0.05;
    else delete out.tile;
    return out;
  });
}

/** Height of the head's surface above (x, z), by walking down the distance field. */
function surfaceY(x: number, z: number): number {
  let y = 0.17;
  for (let i = 0; i < 120; i++) {
    const d = hairCollisionSdf(x, y, z);
    if (d < 2e-4) break;
    y -= Math.max(d * 0.9, 2e-4);
  }
  return y;
}

/** The part as a line of points on the scalp, starting just in front of the hairline. */
export function partPolyline(p: PartParams): number[] {
  if (!(p.length > 0.004)) return [];
  // Find where the line meets the front hairline.
  let z0 = 0.09;
  for (let z = 0.1; z > -0.05; z -= 0.003) {
    if (scalpPoint(p.x, surfaceY(p.x, z), z).density > 0.5) {
      z0 = z;
      break;
    }
  }
  const out: number[] = [];
  const side = p.x >= 0 ? 1 : -1;
  const sa = Math.sin(p.angle) * side, ca = Math.cos(p.angle);
  const zig = p.zigzag ?? 0;
  for (let s = -0.012; s <= p.length + 1e-6; s += 0.004) {
    // A zig-zag swings from side to side every 12 mm (a triangle wave across the line).
    const t = s / 0.024, swing = zig > 0 ? zig * (4 * Math.abs(t - Math.floor(t + 0.5)) - 1) : 0;
    const x = p.x + sa * s + ca * swing, z = z0 - ca * s + sa * swing;
    out.push(x, surfaceY(x, z), z);
  }
  return out;
}

interface CutLine {
  points: number[];
  half: number;
  box: [number, number, number, number, number, number];
}

function cutLine(points: number[], width: number): CutLine | null {
  if (points.length < 6 || !(width > 0)) return null;
  const box: CutLine['box'] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      box[a] = Math.min(box[a], points[i + a]);
      box[a + 3] = Math.max(box[a + 3], points[i + a]);
    }
  }
  const m = width * 0.5 + 0.003;
  for (let a = 0; a < 3; a++) {
    box[a] -= m;
    box[a + 3] += m;
  }
  return { points, half: width * 0.5, box };
}

/** Soft edge of a razor line (m). */
const CUT_SOFT = 0.0007;

/** Edge value of a set of razor lines at a point: below 0.8 the hair is thinned, −0.2 and below it is gone. */
function cutEdgeOf(lines: CutLine[]): (x: number, y: number, z: number) => number {
  return (x, y, z) => {
    let e = 4;
    for (const c of lines) {
      const b = c.box;
      if (x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) continue;
      const p = c.points;
      let best = Infinity;
      for (let i = 0; i < p.length - 3; i += 3) {
        const bx = p[i + 3] - p[i], by = p[i + 4] - p[i + 1], bz = p[i + 5] - p[i + 2];
        const px = x - p[i], py = y - p[i + 1], pz = z - p[i + 2];
        const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1e-12)));
        const d = (px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2;
        if (d < best) best = d;
      }
      e = Math.min(e, (Math.sqrt(best) - c.half) / CUT_SOFT - 0.2);
    }
    return e;
  };
}

/** Clipper length at a point for a fade: how long hair of natural length `full` is left. */
/** Height (y) of the top of a fade's blend at a point's side of the head (the burst aside). */
export function fadeLine(f: FadeParams, sp: ScalpPoint): number {
  const ears = activeScalp().ears;
  const level = ears.y + ears.height + f.height;
  const earAz = Math.atan2(0.072, ears.z);
  const behind = smoothstep(earAz - 0.15, earAz + 0.8, Math.abs(sp.azimuth));
  return mix(level, mix(level, hairlineY(Math.PI) + f.height + 0.012, f.drop), behind);
}

/** The head's upright axis, for slices through it (m). */
const AXIS_Z = -0.008;
const slices = new Map<number, Float32Array>();

/** The outline of a level slice through the head: distance from its axis to its surface, by direction (0 = front). */
function sliceRadius(y: number, az: number): number {
  const key = Math.round(y * 1000);
  let table = slices.get(key);
  if (!table) {
    table = new Float32Array(72);
    for (let i = 0; i < 72; i++) {
      const a = (i * 5 * Math.PI) / 180, dx = Math.sin(a), dz = Math.cos(a);
      let t = 0.02;
      for (let k = 0; k < 160 && t < 0.2; k++) {
        const d = hairCollisionSdf(dx * t, key / 1000, AXIS_Z + dz * t);
        if (d > -1e-4) break;
        t += Math.max(-d * 0.9, 3e-4);
      }
      table[i] = t;
    }
    if (slices.size > 96) slices.clear();
    slices.set(key, table);
  }
  const f = ((((az * 180) / Math.PI / 5) % 72) + 72) % 72;
  const i = Math.floor(f), u = f - i;
  return table[i] * (1 - u) + table[(i + 1) % 72] * u;
}

/**
 * How far hair may stand off the scalp at a point (along the scalp's own normal) and
 * still sit on the head: up to a wall that rises from the head's outline at the level
 * `line` (a fade's top), `margin` outside it, leaning out by `flare` per metre of
 * height. Hair above a fade grows out of the scalp there; without this limit a shape
 * wider than the head hangs over the fade as a shelf.
 */
function standToWall(sp: ScalpPoint, line: number, margin: number, flare: number): number {
  const e = 0.003;
  let nx = hairCollisionSdf(sp.x + e, sp.y, sp.z) - hairCollisionSdf(sp.x - e, sp.y, sp.z);
  let ny = hairCollisionSdf(sp.x, sp.y + e, sp.z) - hairCollisionSdf(sp.x, sp.y - e, sp.z);
  let nz = hairCollisionSdf(sp.x, sp.y, sp.z + e) - hairCollisionSdf(sp.x, sp.y, sp.z - e);
  const l = Math.hypot(nx, ny, nz) || 1;
  nx /= l;
  ny /= l;
  nz /= l;
  const px = sp.x, pz = sp.z - AXIS_Z;
  const base = sliceRadius(line, Math.atan2(px, pz)) + margin;
  const outside = (t: number) => Math.hypot(px + nx * t, pz + nz * t) > base + flare * Math.max(0, sp.y + ny * t - line);
  if (outside(0)) return 0;
  let lo = 0, hi = 0.14;
  if (!outside(hi)) return hi;
  for (let k = 0; k < 12; k++) {
    const mid = (lo + hi) / 2;
    if (outside(mid)) hi = mid;
    else lo = mid;
  }
  return lo;
}

/**
 * The length a fade leaves at a point of hair `full` long. `short`: the hair is clipper-short
 * all over (a buzz cut): the gradient then ends at the hair's own length where that is shorter
 * than the fade's top, so it is spread over the whole height of the blend instead of being
 * over within its first few millimetres.
 */
export function fadeLength(f: FadeParams, sp: ScalpPoint, full: number, short = false): number {
  const ears = activeScalp().ears;
  const earTop = ears.y + ears.height;
  const level = earTop + f.height;
  const az = Math.abs(sp.azimuth);
  // Behind the ear the line may drop towards the nape hairline.
  const earAz = Math.atan2(0.072, ears.z);
  const behind = smoothstep(earAz - 0.15, earAz + 0.8, az);
  const line = mix(level, mix(level, hairlineY(Math.PI) + f.height + 0.012, f.drop), behind);
  let above = sp.y - line;
  if (f.burst > 0) {
    // An arc around the ear: only the side of the head near it is clipped.
    const r = Math.hypot(sp.y - ears.y, sp.z - ears.z);
    const side = smoothstep(0.02, 0.045, Math.abs(sp.x));
    const arc = mix(0.06, r - (ears.height + f.height * 0.5) - f.blend, side);
    above = mix(above, arc, f.burst);
  }
  if (above >= 0) {
    if (full <= f.top || f.connect <= 1e-5) return full;
    return f.top + (full - f.top) * smoothstep(0, f.connect, above);
  }
  const t = Math.max(0, 1 + above / Math.max(1e-4, f.blend));
  const top = short ? Math.min(f.top, full) : f.top, bottom = Math.min(f.bottom, top);
  return Math.min(full, bottom + (top - bottom) * Math.pow(t, f.curve));
}

/** How a resolved style's very short hair is drawn by the fur shells. */
export interface ShellLook {
  /** 0 = straight bristles, 1 = tight coils. */
  curl: number;
  /** How far strands lean along the combing direction (0 upright, 1 lying down). */
  lean: number;
  /** 360 waves: ripples radiating from the crown, 0..1. */
  waves: number;
}

/** Curl applied to grown guides: a helix (curly) or a flat wave (wavy) around the strand's path. */
export interface GuideCurl {
  radius: number;
  pitch: number;
  /** 0 = round helix, 1 = flat S-wave. */
  flat: number;
  /** Cell size over which neighbouring strands share a phase (m). */
  clump: number;
}

/** Styles written before the scalp map multiply by sp.density themselves: give them 1, the map applies the edge. */
const scratch = {} as ScalpPoint;
const edgeFree = (sp: ScalpPoint): ScalpPoint => {
  if (sp.density === 1) return sp;
  Object.assign(scratch, sp);
  scratch.density = 1;
  return scratch;
};

/** True if the settings change nothing. */
export function isDefaultSettings(s: StyleSettings | undefined): boolean {
  return !s || Object.keys(s).every((k) => {
    const v = (s as Record<string, unknown>)[k];
    return v === undefined || (Array.isArray(v) && v.length === 0) || (v !== null && typeof v === 'object' && Object.keys(v as object).length === 0);
  });
}

/** The fade a style ends up with: its own, overridden, or none. */
export function resolvedFade(style: HairStyle, s?: StyleSettings): FadeParams | null {
  if (s?.fade === null) return null;
  const base = style.fade ?? null;
  if (!s?.fade) return base;
  return { ...(base ?? FADE_PRESETS.mid.fade!), ...s.fade };
}

export function resolvedPart(style: HairStyle, s?: StyleSettings): PartParams | null {
  if (s?.part === null) return null;
  if (!s?.part && !style.part) return null;
  return { ...DEFAULT_PART, ...style.part, ...s?.part };
}

/**
 * Fold settings into a style. Call after the scalp configuration and the head's
 * distance field are installed (a part is traced over the head).
 */
export function resolveStyle(base: HairStyle, settings?: StyleSettings): HairStyle {
  const s = settings ?? {};
  const fade = resolvedFade(base, s);
  const tex0 = styleTexture(base);
  const tex: TextureParams = { ...tex0, ...s.texture };
  const shape: ShapeParams = { ...DEFAULT_SHAPE, ...base.shape, ...s.shape };
  const part = resolvedPart(base, s);
  // Relaxing runs to 2: up to 1 it takes the curl out; past 1 the hair is pressed as well (flat-ironed): sleeker, flatter and glossier still, straight hair included.
  const open0 = Math.min(1, tex0.relax), open = Math.min(1, tex.relax);
  const pressed = Math.max(0, Math.max(0, tex.relax - 1) - Math.max(0, tex0.relax - 1));
  const curl0 = tex0.curl * (1 - open0), curl = tex.curl * (1 - open);
  // Relaxed coils hang longer and lie flatter; newly curled hair draws up.
  const stretch = (1 + 0.9 * tex.curl * open) / (1 + 0.9 * tex0.curl * open0) * (1 - 0.25 * Math.max(0, curl - curl0)) * (1 + 0.08 * pressed);
  const lengthK = shape.length * stretch;
  const relaxed = Math.max(0, curl0 - curl);
  const volumeK = shape.volume * (1 - 0.7 * relaxed) * (1 + 0.5 * Math.max(0, curl - curl0)) * (1 - 0.3 * pressed);
  const frizzK = (0.35 + 1.65 * tex.frizz) / (0.35 + 1.65 * tex0.frizz);
  const sleek = Math.max(0.15, 1 - 0.6 * relaxed - 0.25 * pressed);

  // Coily hair stands as a mass; once it is relaxed out of its coil it falls as cards instead.
  const cls = curlClass(curl), cls0 = curlClass(curl0);
  const mass = base.mass && cls === 'curly' ? base.mass : null;
  const massShell = mass ? Math.min(0.012, mass.shell) : 0;
  const hasCards = !mass && (base.cards.layers.length > 0 || !!base.locs);
  const baseLength = (sp: ScalpPoint) => base.length(sp) * lengthK;
  const baseShell = (sp: ScalpPoint) => base.scalp.shellLength(edgeFree(sp));
  /** Natural hair length at a point, whichever of the mass, cards or shells carries it. */
  const natural = mass
    ? (sp: ScalpPoint) => Math.max(mass.height(sp) * shape.volume, baseShell(sp))
    : (sp: ScalpPoint) => Math.max(baseLength(sp), baseShell(sp));
  // The same point is asked for its length several times in a row (coverage, shells, density).
  let lastSp: ScalpPoint | null = null, lastCut = 0;
  const cut = (sp: ScalpPoint) => {
    if (sp !== lastSp) {
      lastSp = sp;
      // (A style with neither cards nor a mass of coils is clipper-short all over.)
      lastCut = (fade ? fadeLength(fade, sp, natural(sp), !hasCards && !mass) : natural(sp)) * sp.trim;
    }
    return lastCut;
  };

  const style: HairStyle = { ...base, fade: fade ?? undefined, part: part ?? undefined, mass: mass ?? undefined, shape };

  if (mass) {
    // The body of the hair is everything under the last few millimetres; those are the coiling strands.
    style.length = () => 0;
    // It rises from the outline (a dome, not a cliff), and stays off the sideburns.
    style.massHeight = (sp) => {
      const rise = Math.min(Math.pow(smoothstep(0, 0.018, sp.aboveHairline), 0.7), smoothstep(-0.2, 0.9, sp.edge)) * (1 - sp.sideburn);
      let h = Math.max(0, cut(sp) - massShell);
      // Above a fade the hair stands up out of the scalp: no further out than a wall rising from the fade's top.
      // (More volume moves the wall out with the hair, so the sides fill out with the top.)
      if (fade && h > 0.004) {
        const margin = 0.004 + 0.6 * Math.max(0, shape.volume - 1) * mass.height(sp);
        h = Math.min(h, Math.max(standToWall(sp, fadeLine(fade, sp), margin, mass.flare ?? 0.2), Math.max(0, fade.top - massShell)));
      }
      return h * rise;
    };
    style.scalp = {
      coverage: (sp) => smoothstep(0, 0.0006, cut(sp)) * (0.3 + 0.7 * smoothstep(0.0004, 0.005, cut(sp))),
      shellLength: (sp) => Math.min(cut(sp), massShell),
      shellDensity: (sp) => smoothstep(0, 0.0014, cut(sp)) * Math.min(1, 0.55 + 0.45 * shape.density),
    };
  } else if (fade) {
    style.length = (sp) => {
      if (!hasCards || baseLength(sp) <= 0) return 0;
      const l = Math.min(baseLength(sp), cut(sp));
      return l >= CARD_MIN ? l : 0;
    };
    style.scalp = {
      // Skin shows through short hair: the painted layer thins with length.
      coverage: (sp) => {
        const l = cut(sp);
        return base.scalp.coverage(edgeFree(sp)) * smoothstep(0, 0.0006, l) * (0.3 + 0.7 * smoothstep(0.0004, 0.005, l));
      },
      shellLength: (sp) => {
        const l = cut(sp);
        // Under longer hair the shells stay as an undercoat, then give way to cards.
        return Math.min(l, SHELL_MAX) * (1 - smoothstep(SHELL_MAX * 2.2, SHELL_MAX * 4, l));
      },
      shellDensity: (sp) => smoothstep(0, 0.0014, cut(sp)),
    };
  } else {
    style.length = (sp) => baseLength(sp) * sp.trim;
    style.scalp = {
      coverage: (sp) => base.scalp.coverage(edgeFree(sp)),
      shellLength: (sp) => baseShell(sp) * sp.trim,
      shellDensity: base.scalp.shellDensity ? (sp) => base.scalp.shellDensity!(edgeFree(sp)) : undefined,
    };
  }

  // Texture.
  let layers = base.cards.layers;
  if (cls !== cls0) layers = retexture(layers, cls);
  const widthK = 1.15 - 0.3 * tex.clump - (1.15 - 0.3 * tex0.clump) + 1;
  if (frizzK !== 1 || sleek !== 1 || shape.density !== 1 || widthK !== 1 || layers !== base.cards.layers) {
    layers = layers.map((l) => ({
      ...l,
      density: l.density * shape.density * (l.name === 'flyaway' ? frizzK : 1),
      width: l.width * widthK,
      scatter: l.scatter * frizzK * sleek,
      twist: l.twist * frizzK * sleek,
    }));
  }
  style.cards = { ...base.cards, layers };
  const g = base.growth;
  style.growth = {
    ...g,
    volume: g.volume * volumeK,
    gravity: Math.min(1, g.gravity + 0.4 * relaxed + 0.25 * pressed),
    // Frizz is what bends a strand off its combed path: sleek hair runs straight.
    wander: g.wander * (1 - 0.7 * relaxed) * (1 - 0.6 * pressed) * Math.min(2.5, frizzK),
    liftHold: g.liftHold * (1 - 0.5 * relaxed) * (1 - 0.4 * pressed),
  };
  if (relaxed > 0.25) {
    // Hair that stood out as a mass now falls: down and back, clear of the face, hanging free below the ears.
    const k = Math.min(1, (relaxed - 0.25) / 0.5) * 0.85;
    if (style.growth.hang === undefined) style.growth.hang = mix(0.06, -0.01, k);
    style.growth.stand = mix(style.growth.stand ?? 0.45, 0.45, k);
    style.direction = (sp, out) => {
      base.direction(sp, out);
      const l = Math.hypot(out[0], out[1], out[2]) || 1;
      out[0] += (sp.x * 2.2 * l - out[0]) * k;
      out[1] += (-1 * l - out[1]) * k;
      out[2] += ((-0.7 + sp.z * 1.5) * l - out[2]) * k;
      return out;
    };
    style.growth.fieldFollow = mix(g.fieldFollow, 0.85, k);
  }
  style.lift = (sp) => base.lift(sp);
  // How long a strand can be before it hangs: coils and held hair keep their shape, relaxed hair falls.
  style.holdLength = styleHold(style, curl);
  // Hair that hangs loose from a tie is not held by whatever sleeks the rest back.
  style.holdLoose = styleHold({ growth: { ...style.growth, gravity: 1 }, shape }, curl);
  style.roughness = Math.max(0.14, base.roughness - 0.16 * relaxed - 0.08 * pressed);
  style.texture = tex;
  // Coily hair scatters light and reads matte and soft; straight hair shows clean highlights.
  style.softness = Math.max(0, Math.min(1, s.softness ?? (base.softness ?? 0.15 + 0.65 * Math.min(1, tex.curl / 0.9)) * (1 - 0.6 * relaxed) * (1 - 0.4 * pressed)));
  // The coat's strands are as far apart as the coil is wide: fine fuzz for kinky hair, chunky coils for looser curls.
  if (curl > 0.5 && (mass || s.texture?.curlSize !== undefined || base.shellCell === undefined)) {
    // (Drawn coil by coil, a coil takes a cell to itself; wound strands on the follicle grid sit closer.)
    const byCoil = (base.shell?.curl ?? (curl - 0.3) / 0.6) > 0.7;
    style.shellCell = byCoil ? Math.max(0.0016, Math.min(0.006, tex.curlSize * 0.4)) : Math.max(0.0007, Math.min(0.006, tex.curlSize * 0.3));
  }
  // Fullness: more ropes from smaller sections.
  if (base.locs) style.locs = { ...base.locs, density: base.locs.density * shape.density };
  if (base.sections || s.sections) {
    const sec = { ...DEFAULT_SECTIONS, ...base.sections, ...s.sections };
    style.sections = { ...sec, size: sec.size / Math.sqrt(Math.max(0.2, shape.density)) };
  }
  // A ponytail takes the style's length, volume and fullness.
  if (base.tails) {
    style.tails = base.tails.map((t) => ({ ...t, length: t.length * lengthK, girth: t.girth * Math.sqrt(Math.max(0.2, shape.volume)), cards: Math.max(8, Math.round(t.cards * shape.density)) }));
  }
  if (base.balls) {
    const k = Math.sqrt(shape.volume);
    style.balls = base.balls.map((b) => ({ ...b, radius: [b.radius[0] * k, b.radius[1] * k, b.radius[2] * k] as Vec3 }));
  }
  const origin = { ...DEFAULT_ORIGIN, ...base.origin, ...s.origin };
  style.origin = origin;
  if (style.locs && style.sections && style.sections.pattern !== 'free') {
    const grid = sectionGrid(style.sections as SectionParams, origin);
    style.sectionAt = (x, y, z, out) => grid.at(x, y, z, out);
    style.sectionCells = () => grid.cells();
    // The hair of each section lies on the scalp, drawn in to the rope at its middle.
    const sec = emptySection(), half = (style.sections.line ?? 0.0014) * 0.5;
    style.gatherAt = (x, y, z, out) => {
      if (!(style.length(scalpPoint(x, y, z)) > 0.004)) return false;
      grid.at(x, y, z, sec);
      out.dx = sec.cx - x;
      out.dy = sec.cy - y;
      out.dz = sec.cz - z;
      out.length = Math.hypot(out.dx, out.dy, out.dz) + 0.002;
      out.part = Math.min(1, Math.max(0, (sec.edge - half) / 0.0004));
      out.cover = false;
      return true;
    };
  }
  if (base.braids) {
    style.braids = braidsFor(base.braids, resolvedBraids(base, s)!);
    const field = braidField(style.braids);
    // Only where the hair is long enough to reach a braid: not in a fade.
    const reach = style.braids.baseLength ?? 1;
    style.gatherAt = (x, y, z, out) => {
      if (fade && scalpPoint(x, y, z).y < fadeLine(fade, scalpPoint(x, y, z))) return false;
      if (!field(x, y, z, out)) return false;
      // Hair further out than the base hair's length is not there: the part between braids widens.
      out.part *= Math.max(0, Math.min(1, (reach - (out.reach ?? 0)) / 0.05 + 1));
      out.cover = false;
      return true;
    };
  }

  if (origin.x !== 0 || origin.z !== 0) {
    // Moving the start point moves the crown the hair radiates from (and any part it falls from).
    const inner = style.direction;
    const moved = {} as ScalpPoint;
    style.direction = (sp, out) => {
      Object.assign(moved, sp);
      moved.x = sp.x - origin.x;
      moved.z = sp.z - origin.z;
      return inner(moved, out);
    };
  }

  // Curl on the guides themselves: only where it was asked for (the style declares a
  // texture, or the user changed it), so plain styles keep their combed paths.
  const explicit = !!base.texture || !!s.texture;
  if (explicit && curl > 0.1) {
    const size = Math.max(0.003, tex.curlSize);
    const wavy = cls === 'wavy';
    style.guideCurl = {
      radius: (wavy ? 0.28 : 0.42) * size * Math.min(1, curl / (wavy ? 0.35 : 0.65)),
      pitch: size * (wavy ? 2.4 : 2.8),
      flat: wavy ? 0.8 : 0.15,
      clump: size * mix(0.6, 2.5, tex.clump),
    };
  } else style.guideCurl = undefined;

  const shell: ShellLook = {
    curl: base.shell?.curl ?? Math.max(0, Math.min(1, (curl - 0.3) / 0.6)),
    lean: base.shell?.lean ?? mix(0.9, 0.25, Math.min(1, curl)),
    waves: base.shell?.waves ?? 0,
  };
  style.shell = shell;

  // Part and razor lines.
  const lines: CutLine[] = [];
  if (part && part.length > 0.004) {
    const pts = partPolyline(part);
    if (part.width > 0) {
      const c = cutLine(pts, part.width);
      if (c) lines.push(c);
    }
    if (part.comb > 0 && pts.length >= 6) {
      const side = part.x >= 0 ? 1 : -1;
      const sa = Math.sin(part.angle) * side, ca = Math.cos(part.angle);
      const x0 = pts[0], z0 = pts[2];
      const tmp: Vec3 = [0, 0, 0];
      const combed = style.direction;
      style.direction = (sp, out) => {
        combed(sp, out);
        // Along and across the part line, seen from above.
        const dx = sp.x - x0, dz = sp.z - z0;
        const along = dx * sa - dz * ca, across = dx * ca + dz * sa;
        const w = part.comb * (1 - smoothstep(0.035, 0.08, Math.abs(across))) * smoothstep(part.length + 0.03, part.length - 0.01, along) * smoothstep(0.02, 0.05, sp.y);
        if (w <= 0) return out;
        const l = Math.hypot(out[0], out[1], out[2]) || 1;
        const away = across >= 0 ? 1 : -1;
        const near = 0.45 + 0.55 * smoothstep(0, 0.02, Math.abs(across));
        tmp[0] = (ca * away * near + sa * 0.35) * l;
        tmp[1] = -0.2 * l;
        tmp[2] = (sa * away * near - ca * 0.35) * l;
        out[0] += (tmp[0] - out[0]) * w;
        out[1] += (tmp[1] - out[1]) * w;
        out[2] += (tmp[2] - out[2]) * w;
        return out;
      };
    }
  }
  for (const c of s.cuts ?? []) {
    const line = cutLine(c.points, c.width);
    if (line) lines.push(line);
  }
  style.cutEdge = lines.length ? cutEdgeOf(lines) : undefined;
  if (!style.gatherAt) {
    // Under longer hair (cards, which start a little above the skin) every follicle still grows a
    // hair: root hairs lying on the scalp the way the hair is combed, so no bare scalp shows at
    // the hairline, along a part or under hair pulled back.
    const d: Vec3 = [0, 0, 0];
    style.gatherAt = (x, y, z, out) => {
      const sp = scalpPoint(x, y, z);
      const len = style.length(sp);
      if (!(len > 0.015) || style.scalp.shellLength(sp) > 0.001 || (style.massHeight && style.massHeight(sp) > 0)) return false;
      style.direction(sp, d);
      out.dx = d[0];
      out.dy = d[1];
      out.dz = d[2];
      out.length = Math.min(0.022, len * 0.6);
      out.part = 1;
      out.cover = true;
      return true;
    };
  }
  return style;
}
