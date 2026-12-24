// Body hair (PROMPT §8; ADR-0012): the terminal hair of the chest, the abdomen, the back, the shoulders, the arms, the
// forearms, the legs, the hands and the feet, and the fine vellus everywhere below the neck, drawn as Clay's hair
// system's facial strands (render/strandMaterial.ts FACIAL: each part its own curl, lean, width and colour) and bound
// to the base mesh's triangles as the face's are (fit.ts placeBound): so it is on any body, follows the drag, and is
// turned with the skin under it however the arms hang.
//
// - **Regions** (the universal topology's own map: a share of each region at every base vertex, which is the same as a
//   map on the universal UVs): from the rig's skin weights (rig-weights.bin): the arms', the forearms', the legs' bones;
//   the torso's split front and back by the skin's normal, the front into chest and abdomen by height; the hands' and
//   the feet's on their backs alone; nothing on the head, the neck, the palms, the soles or the fingertips, nor below
//   the abdomen's trail (the base layer's, contract.ts).
// - **Patterns** in a region: the chest's hair along the sternum and over the pectorals, thinning outward and under
//   the collarbones; the abdomen's on its midline (the trail); the forearm's on its back (the extensor side), the upper
//   arm's on its outside.
// - **Flow** (the hair's direction on the skin): the limbs' along their bones, the upper arm's down to the elbow and the
//   forearm's up to it (they meet at the elbow, as Darwin noted), the legs' down, the hands' and the feet's toward the
//   digits; the chest's down and outward, the abdomen's down to the midline, the back's down and outward, the
//   shoulders' out and down. The DNA's `direction` turns it about the skin, a quarter turn either way.
// - **Follicles**: one pool, sampled once on the base mesh at the most hair a region can have (MAX_PER_CM2), each with
//   its region (drawn by the shares where it is), its rank and its random numbers, from a generator seeded by its
//   triangle: the DNA's density keeps those ranked under it, so more hair adds hairs and keeps the ones there, and the
//   same DNA grows the same hairs.
// - **Defaults** by age and sex: a child's vellus alone; terminal hair from puberty (the limbs' from 11, a man's chest
//   from 15 into his thirties, his back and shoulders later still), thinning on the limbs in old age. A region's DNA
//   entry replaces its default.
import type { BodyHairRegion, HumanDNA } from '../dna.gen';
import { BODY_HAIR_REGIONS } from '../dna.gen';
import type { HairColor } from '../../hair/vendor/hair/style';
import type { GrownStrands } from './protocol';
import { hairColourOf } from './dna';
import { hairStyle } from './styles';
import { readWeights } from '../contract';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export const REGIONS = BODY_HAIR_REGIONS;
const R = REGIONS.length;
const RI = Object.fromEntries(REGIONS.map((r, i) => [r, i])) as Record<BodyHairRegion, number>;

/** follicles a cm² at a region's density 1 (terminal hair: a hairy man's chest or shins) */
export const MAX_PER_CM2 = 10;
/** a region's longest hair at length 1 (m) */
export const MAX_LENGTH: Record<BodyHairRegion, number> = {
  chest: 0.035, abdomen: 0.026, back: 0.02, shoulders: 0.016, arms: 0.013, forearms: 0.017, legs: 0.021, hands: 0.009, feet: 0.009,
};
/** the strands' parts (his FACIAL parts' slots, 1-based): the torso's terminal hair, the limbs', the hands' and the
 *  feet's, the vellus */
const PART_TORSO = 1, PART_LIMB = 2, PART_DIGIT = 3, PART_VELLUS = 4;
const partOf = (r: number): number => (r <= RI.shoulders ? PART_TORSO : r <= RI.legs ? PART_LIMB : PART_DIGIT);

// ---- the field: the regions' shares and the flow at each base vertex

export interface BodyHairField {
  n: number;
  pos: Float32Array;
  nrm: Float32Array;
  tri: Uint32Array;
  /** R shares a vertex (REGIONS' order), each 0..1, summing to at most 1 (the rest: no hair) */
  share: Float32Array;
  /** the flow at a vertex, in the skin's plane (3) */
  flow: Float32Array;
}

interface RigJson {
  joints: { base: number[][] };
  bones: { name: string; head: number; tail: number }[];
}

/** the body's regions and flow (the base mesh's places, normals and triangles; the rig) */
export function bodyHairField(pos: Float32Array, nrm: Float32Array, tri: Uint32Array, rigJson: RigJson, weights: ArrayBuffer): BodyHairField {
  const n = pos.length / 3;
  const W = readWeights(weights, n);
  const J = rigJson.joints.base, bones = rigJson.bones;
  const byName = new Map(bones.map((b, i) => [b.name, i]));
  const head = (name: string) => J[bones[byName.get(name)!].head], tail = (name: string) => J[bones[byName.get(name)!].tail];
  const unit = (v: number[]) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // each bone's kind and its axis (head to tail)
  type Kind = 'none' | 'torso' | 'pelvis' | 'shoulder' | 'arm' | 'forearm' | 'hand' | 'finger' | 'leg' | 'foot' | 'toe';
  const kind: Kind[] = bones.map(({ name }) => {
    const b = name.replace(/\.[LR]$/, '');
    if (/^spine0[1-5]$/.test(b) || b === 'breast') return 'torso';
    if (b === 'pelvis' || b === 'root') return 'pelvis';
    if (b === 'clavicle' || b === 'shoulder01') return 'shoulder';
    if (/^upperarm0[12]$/.test(b)) return 'arm';
    if (/^lowerarm0[12]$/.test(b)) return 'forearm';
    if (b === 'wrist' || /^metacarpal\d$/.test(b)) return 'hand';
    // (the proximal and middle phalanges have hair on their backs; the tips none; the thumb's tip none)
    if (/^finger[2-5]-[12]$/.test(b) || b === 'finger1-2') return 'finger';
    if (/^upperleg0[12]$/.test(b) || /^lowerleg0[12]$/.test(b)) return 'leg';
    if (b === 'foot') return 'foot';
    if (/^toe\d-1$/.test(b)) return 'toe';
    return 'none';
  });
  const axis = bones.map((b) => unit(sub(J[b.tail], J[b.head])));
  // the backs of the hands (pronated, as the base holds them; the forearm's back is the hand's side): across the
  // knuckles from the little finger to the index, crossed with the hand's line
  const dorsal: Record<'L' | 'R', number[]> = { L: [1, 0, 0], R: [-1, 0, 0] };
  for (const s of ['L', 'R'] as const) {
    if (!byName.has(`wrist.${s}`)) continue;
    const a = unit(sub(tail(`metacarpal3.${s}`), head(`wrist.${s}`)));
    const k = sub(head(`finger2-1.${s}`), head(`finger5-1.${s}`));
    const d = k[0] * a[0] + k[1] * a[1] + k[2] * a[2];
    const across = unit([k[0] - a[0] * d, k[1] - a[1] * d, k[2] - a[2] * d]);
    const c = s === 'L' ? cross(across, a) : cross(a, across);
    dorsal[s] = unit(c);
  }
  // heights on the base: the hip joints (the trail ends above the pubis), the chest's lower edge (the pectorals')
  const yHip = byName.has('upperleg01.L') ? head('upperleg01.L')[1] : 0.865;
  const yChest = byName.has('breast.L') ? tail('breast.L')[1] : 1.2;
  const yNeck = byName.has('neck01') ? head('neck01')[1] : 1.406;

  const share = new Float32Array(n * R), flow = new Float32Array(n * 3);
  const limb = [0, 0, 0];
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1];
    const nx = nrm[v * 3], ny = nrm[v * 3 + 1], nz = nrm[v * 3 + 2];
    const side = x >= 0 ? 'L' : 'R', sx = x >= 0 ? 1 : -1, D = dorsal[side];
    const back = dorsalOf(nx, ny, nz, D);
    const front = smooth(-0.35, 0.35, nz);
    const sh = new Float32Array(R);
    let torso = 0;
    limb[0] = limb[1] = limb[2] = 0;
    let limbW = 0;
    for (let k = W.off[v]; k < W.off[v + 1]; k++) {
      const b = W.bone[k], w = W.w[k], kd = kind[b];
      if (kd === 'none' || w <= 0) continue;
      const ax = axis[b];
      switch (kd) {
        case 'torso': case 'pelvis': torso += w; continue;
        case 'shoulder':
          // (the collarbones' front is the chest's upper edge; their top and back, and the deltoids', the shoulders')
          sh[RI.chest] += w * front * smooth(0.55, 0.2, ny); sh[RI.shoulders] += w * (1 - front * smooth(0.55, 0.2, ny)); continue;
        case 'arm': sh[RI.arms] += w * mix(0.4, 1, smooth(-0.5, 0.3, nx * sx)); break;
        case 'forearm': sh[RI.forearms] += w * mix(0.35, 1, smooth(-0.3, 0.45, back)); break;
        case 'hand': case 'finger': sh[RI.hands] += w * smooth(0.05, 0.45, back) * (kd === 'finger' ? 0.8 : 1); break;
        case 'leg': sh[RI.legs] += w; break;
        case 'foot': case 'toe': sh[RI.feet] += w * smooth(0.15, 0.55, ny) * (kd === 'toe' ? 0.8 : 1); break;
      }
      // the limbs' flow along their bones: the forearm's toward the elbow
      const sgn = kd === 'forearm' ? -1 : 1;
      limb[0] += sgn * w * ax[0]; limb[1] += sgn * w * ax[1]; limb[2] += sgn * w * ax[2];
      limbW += w;
    }
    if (torso > 0) {
      const ax = Math.abs(x);
      // front: the chest above the pectorals' lower edge, the abdomen below (down to the trail's end above the pubis);
      // back: the back, down to the top of the buttocks; nothing up the neck
      const neck = smooth(yNeck - 0.02, yNeck - 0.09, y);
      const chestY = smooth(yChest - 0.06, yChest + 0.01, y);
      // (the chest's: over the sternum and the pectorals, thinning to the sides and under the collarbones; the
      // abdomen's: a trail on the midline, a little across the belly)
      const chest = torso * front * chestY * neck * mix(0.08, 1, smooth(0.16, 0.06, ax)) * smooth(yNeck - 0.03, yNeck - 0.13, y);
      const trail = smooth(0.06, 0.012, ax);
      const abdomen = torso * front * (1 - chestY) * smooth(yHip + 0.02, yHip + 0.075, y) * mix(0.1, 1, trail) * mix(1, 0.35, smooth(yChest - 0.06, yChest - 0.16, y) * (1 - trail));
      const backS = torso * (1 - front) * neck * smooth(yHip - 0.02, yHip + 0.08, y);
      sh[RI.chest] += chest; sh[RI.abdomen] += abdomen; sh[RI.back] += backS;
    }
    let sum = 0;
    for (let r = 0; r < R; r++) sum += sh[r];
    if (sum > 1) for (let r = 0; r < R; r++) sh[r] /= sum;
    share.set(sh, v * R);
    // the flow: each region's direction by its share
    const out = (s: number) => clamp(x / s, -1, 1);
    let fx = 0, fy = 0, fz = 0;
    fx += sh[RI.chest] * 0.4 * out(0.08); fy -= sh[RI.chest];
    fx -= sh[RI.abdomen] * 0.3 * out(0.06); fy -= sh[RI.abdomen];
    fx += sh[RI.back] * 0.35 * out(0.1); fy -= sh[RI.back];
    fx += sh[RI.shoulders] * sx; fy -= sh[RI.shoulders] * 0.5;
    const limbS = sh[RI.arms] + sh[RI.forearms] + sh[RI.legs] + sh[RI.hands] + sh[RI.feet];
    if (limbW > 0) { const k = limbS / limbW; fx += limb[0] * k; fy += limb[1] * k; fz += limb[2] * k; }
    if (fx === 0 && fy === 0 && fz === 0) fy = -1;
    // (in the skin's plane)
    const d = fx * nx + fy * ny + fz * nz;
    fx -= nx * d; fy -= ny * d; fz -= nz * d;
    const l = Math.hypot(fx, fy, fz) || 1;
    flow[v * 3] = fx / l; flow[v * 3 + 1] = fy / l; flow[v * 3 + 2] = fz / l;
  }
  return { n, pos, nrm, tri, share, flow };
}
/** how far a normal faces the back of the hand (or the forearm's back) */
function dorsalOf(nx: number, ny: number, nz: number, D: number[]): number { return nx * D[0] + ny * D[1] + nz * D[2]; }

// ---- the follicles

export interface FolliclePool {
  count: number;
  /** its triangle (the first corner's index in the field's `tri`) */
  tri: Uint32Array;
  /** two barycentrics (the first corner's is 1 - both) */
  bary: Float32Array;
  region: Uint8Array;
  /** its rank: kept as terminal hair under the region's density, as vellus under that and the vellus's share */
  rank: Float32Array;
  /** three random numbers (his aRnd.xyz) */
  rnd: Float32Array;
}

/** a small generator (mulberry32), seeded */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** the pool: on each triangle, as many follicles as its area holds at MAX_PER_CM2 where it has the most hair */
export function folliclePool(f: BodyHairField): FolliclePool {
  const { pos: P, tri: T, share: S } = f;
  const cap = 260_000;
  const tri = new Uint32Array(cap), bary = new Float32Array(cap * 2), region = new Uint8Array(cap), rank = new Float32Array(cap), rnd = new Float32Array(cap * 3);
  let c = 0;
  const w = new Float32Array(R);
  for (let t = 0; t < T.length && c < cap; t += 3) {
    const i = T[t], j = T[t + 1], k = T[t + 2];
    let most = 0;
    for (const v of [i, j, k]) { let s = 0; for (let r = 0; r < R; r++) s += S[v * R + r]; most = Math.max(most, s); }
    if (most <= 0.01) continue;
    const ux = P[j * 3] - P[i * 3], uy = P[j * 3 + 1] - P[i * 3 + 1], uz = P[j * 3 + 2] - P[i * 3 + 2];
    const vx = P[k * 3] - P[i * 3], vy = P[k * 3 + 1] - P[i * 3 + 1], vz = P[k * 3 + 2] - P[i * 3 + 2];
    const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const g = rng(Math.imul(t / 3 + 1, 2654435761) ^ 0x5bd1e995);
    const want = area * 1e4 * MAX_PER_CM2 * most;
    const count = Math.floor(want + g());
    for (let q = 0; q < count && c < cap; q++) {
      const r1 = Math.sqrt(g()), r2 = g();
      const b1 = r1 * (1 - r2), b2 = r1 * r2, b0 = 1 - b1 - b2;
      let sum = 0;
      for (let r = 0; r < R; r++) { w[r] = b0 * S[i * R + r] + b1 * S[j * R + r] + b2 * S[k * R + r]; sum += w[r]; }
      // its region, drawn by the shares here (the rest of `most`: no follicle)
      let x = g() * most, pick = -1;
      for (let r = 0; r < R; r++) { if (x < w[r]) { pick = r; break; } x -= w[r]; }
      const rk = g(), a = g(), b = g(), d = g();
      if (pick < 0) continue;
      tri[c] = t; bary[c * 2] = b1; bary[c * 2 + 1] = b2; region[c] = pick; rank[c] = rk;
      rnd[c * 3] = a; rnd[c * 3 + 1] = b * 0.999; rnd[c * 3 + 2] = d;
      c++;
    }
  }
  return { count: c, tri: tri.slice(0, c), bary: bary.slice(0, c * 2), region: region.slice(0, c), rank: rank.slice(0, c), rnd: rnd.slice(0, c * 3) };
}

// ---- what grows: the DNA's, or the age's and the sex's

export interface RegionHair { density: number; length: number; direction: number }
export interface BodyHairOrder {
  regions: Record<BodyHairRegion, RegionHair>;
  /** the share of the follicles that carry vellus (under the terminal hair's) */
  vellus: number;
  /** the vellus's length (m) */
  vellusLength: number;
  /** the hair coils (afro-textured): the torso's tight, the limbs' curled */
  coily: boolean;
  /** the most hairs drawn (none: all that grow): fewer, picked evenly over the skin, and wider (lod.ts) */
  most?: number;
}

/** a region's hair by the age and the sex alone (0 female .. 1 male) */
export function bodyHairDefault(region: BodyHairRegion, age: number, sex: number): RegionHair {
  const m = smooth(0.35, 0.85, sex);
  const limbs = smooth(11, 18, age) * mix(1, 0.75, smooth(60, 85, age));
  const late = smooth(28, 55, age);
  const table: Record<BodyHairRegion, [number, number]> = {
    chest: [0.45 * m * smooth(15, 30, age), 0.45],
    abdomen: [(0.35 * m + 0.03) * smooth(13, 25, age), 0.4],
    back: [m * (0.03 + 0.12 * late) * smooth(16, 30, age), 0.3],
    shoulders: [m * (0.02 + 0.1 * late) * smooth(16, 30, age), 0.3],
    arms: [(0.18 * m + 0.04) * limbs, 0.35],
    forearms: [(0.5 * m + 0.18) * limbs, 0.4],
    legs: [(0.55 * m + 0.12) * limbs, 0.4],
    hands: [(0.2 * m + 0.05) * limbs, 0.3],
    feet: [(0.2 * m + 0.05) * limbs, 0.3],
  };
  const [density, length] = table[region];
  return { density: clamp(density), length: length * mix(0.55, 1, smooth(12, 22, age)), direction: 0 };
}

/** whether the hair coils (as dna.ts's: an afro-textured style on the head, or the skin's guess without one) */
function coilyOf(dna: HumanDNA): boolean {
  const e = (dna.hair ?? {}) as Record<string, unknown>;
  const id = typeof e.style === 'string' && e.style ? e.style : dna.hair.slot;
  const s = id ? hairStyle(id) : undefined;
  if (s?.category === 'afro-men' || s?.category === 'afro-women' || id === 'baby-curls') return true;
  return !s && dna.skin.melanin > 0.55;
}

/** the body's hair for this DNA */
export function bodyHairOrderOf(dna: HumanDNA): BodyHairOrder {
  const age = dna.body.age, sex = dna.body.sex;
  const regions = {} as Record<BodyHairRegion, RegionHair>;
  for (const r of REGIONS) {
    const own = dna.bodyHair?.[r];
    regions[r] = own ? { density: clamp(own.density), length: clamp(own.length), direction: clamp(own.direction ?? 0, -1, 1) } : bodyHairDefault(r, age, sex);
  }
  // (a newborn's lanugo is a little longer and more of it; a child's down; thinning in old age)
  return {
    regions,
    vellus: mix(0.2, 0.14, smooth(0, 2, age)) * mix(1, 0.7, smooth(65, 90, age)),
    vellusLength: mix(0.0032, 0.0024, smooth(0, 4, age)),
    coily: coilyOf(dna),
  };
}

/** the body hair's colour: the beard's own when the parts have their own, else the hair's; greying later than the
 *  head */
export function bodyHairColourOf(dna: HumanDNA): HairColor {
  const own = !dna.colorFromHair && dna.facialHair?.colour;
  const c = own && own.length >= 3 ? { melanin: own[0], redness: own[1], grey: own[2] } : hairColourOf(dna);
  return { ...c, grey: c.grey * 0.6 };
}

// ---- the strands

/** the strands for an order, from the pool (base places; bound to the base's triangles): null when nothing grows.
 *  `cover`, a base vertex's cover by a garment (0..1; the built-in base layer's field): no hair grows where it is
 *  over `under`, so none pokes through the cloth */
export function growBody(f: BodyHairField, pool: FolliclePool, order: BodyHairOrder, cover: Float32Array | null = null, under = 0.45): GrownStrands | null {
  const { pos: P, nrm: N, tri: T, flow: F } = f;
  const dens = new Float32Array(R), len = new Float32Array(R), turnC = new Float32Array(R), turnS = new Float32Array(R);
  REGIONS.forEach((r, i) => {
    const o = order.regions[r];
    dens[i] = o.density; len[i] = MAX_LENGTH[r] * (0.12 + 0.88 * o.length);
    turnC[i] = Math.cos(o.direction * Math.PI / 2); turnS[i] = Math.sin(o.direction * Math.PI / 2);
  });
  // which follicles carry a hair, and which kind
  const keep = new Int8Array(pool.count);
  let count = 0, terminal = 0, torso = 0;
  for (let q = 0; q < pool.count; q++) {
    const r = pool.region[q], d = dens[r], rk = pool.rank[q];
    if (cover) {
      const t = pool.tri[q], b1 = pool.bary[q * 2], b2 = pool.bary[q * 2 + 1];
      if ((1 - b1 - b2) * cover[T[t]] + b1 * cover[T[t + 1]] + b2 * cover[T[t + 2]] > under) continue;
    }
    if (rk < d) { keep[q] = 1; terminal++; if (partOf(r) === PART_TORSO) torso++; } else if (rk < d + order.vellus * (1 - d)) keep[q] = 2;
    else continue;
    count++;
  }
  if (!count) return null;
  // (over the most: each hair kept by its own number, the same ones each time, the kept ones wider)
  const share = order.most && count > order.most ? order.most / count : 1;
  if (share < 1) {
    count = 0;
    for (let q = 0; q < pool.count; q++) if (keep[q]) { if ((pool.rnd[q * 3 + 2] * 7919) % 1 < share) count++; else keep[q] = 0; }
    if (!count) return null;
  }
  const wider = Math.min(2.5, 1 / Math.sqrt(share));
  const root = new Float32Array(count * 3), nrm = new Float32Array(count * 3), comb = new Float32Array(count * 3), rnd = new Float32Array(count * 4);
  const map = new Float32Array(count * 3), aLen = new Float32Array(count), lift = new Float32Array(count), pull = new Float32Array(count * 3);
  const btri = new Uint32Array(count * 3), bary = new Float32Array(count * 3), blift = new Float32Array(count), vertex = new Uint32Array(count);
  let o = 0;
  for (let q = 0; q < pool.count; q++) {
    if (!keep[q]) continue;
    const t = pool.tri[q], i = T[t], j = T[t + 1], k = T[t + 2];
    const b1 = pool.bary[q * 2], b2 = pool.bary[q * 2 + 1], b0 = 1 - b1 - b2;
    let nx = 0, ny = 0, nz = 0, fx = 0, fy = 0, fz = 0;
    for (let a = 0; a < 3; a++) {
      root[o * 3 + a] = b0 * P[i * 3 + a] + b1 * P[j * 3 + a] + b2 * P[k * 3 + a];
    }
    nx = b0 * N[i * 3] + b1 * N[j * 3] + b2 * N[k * 3]; ny = b0 * N[i * 3 + 1] + b1 * N[j * 3 + 1] + b2 * N[k * 3 + 1]; nz = b0 * N[i * 3 + 2] + b1 * N[j * 3 + 2] + b2 * N[k * 3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    fx = b0 * F[i * 3] + b1 * F[j * 3] + b2 * F[k * 3]; fy = b0 * F[i * 3 + 1] + b1 * F[j * 3 + 1] + b2 * F[k * 3 + 1]; fz = b0 * F[i * 3 + 2] + b1 * F[j * 3 + 2] + b2 * F[k * 3 + 2];
    const d = fx * nx + fy * ny + fz * nz;
    fx -= nx * d; fy -= ny * d; fz -= nz * d;
    const fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl; fy /= fl; fz /= fl;
    // turned about the skin by the region's direction
    const r = pool.region[q], c = turnC[r], s = turnS[r];
    const cx = ny * fz - nz * fy, cy = nz * fx - nx * fz, cz = nx * fy - ny * fx;
    comb[o * 3] = fx * c + cx * s; comb[o * 3 + 1] = fy * c + cy * s; comb[o * 3 + 2] = fz * c + cz * s;
    nrm[o * 3] = nx; nrm[o * 3 + 1] = ny; nrm[o * 3 + 2] = nz;
    const vel = keep[q] === 2;
    rnd[o * 4] = pool.rnd[q * 3]; rnd[o * 4 + 1] = pool.rnd[q * 3 + 1]; rnd[o * 4 + 2] = pool.rnd[q * 3 + 2];
    rnd[o * 4 + 3] = vel ? PART_VELLUS : partOf(r);
    aLen[o] = vel ? order.vellusLength : len[r];
    map[o * 3] = 1.5; map[o * 3 + 2] = 1;
    btri[o * 3] = i; btri[o * 3 + 1] = j; btri[o * 3 + 2] = k;
    bary[o * 3] = b0; bary[o * 3 + 1] = b1; bary[o * 3 + 2] = b2;
    vertex[o] = b0 >= b1 && b0 >= b2 ? i : b1 >= b2 ? j : k;
    o++;
  }
  // the parts' looks (his uPartCurl, uPartBody, uPartFlags: unmapped, so every strand is drawn and hangs straight down)
  const coil = order.coily;
  const curl = [
    [coil ? 0.8 : 0.22, coil ? 0.0014 : 0.005, coil ? 0.55 : 0.25, 0],
    [coil ? 0.55 : 0.12, coil ? 0.0016 : 0.005, 0.3, 0],
    [coil ? 0.4 : 0.08, coil ? 0.002 : 0.005, 0.25, 0],
    [0, 0.0015, 0.2, 0],
    [0, 0.0015, 0, 0], [0, 0.0015, 0, 0],
  ];
  const body = [[0.88, 0.55, 0.2, 1.0], [0.9, 0.5, 0.15, 0.85], [0.85, 0.6, 0.1, 0.75], [0.7, 1.2, 0, 0.32], [0.7, 1, 0, 1], [0.7, 1, 0, 1]];
  const flags = [[1, 0.04, 0, 0.12], [1, 0, 0, 0], [1, 0, 0, 0], [1, 0, 0, 0], [1, 0, 0, 0], [1, 0, 0, 0]];
  // (a coil needs more segments than a hook; vellus alone, the fewest)
  const segments = share < 1 ? 3 : terminal === 0 ? 3 : coil ? 8 : torso > 0 ? 6 : 4;
  return {
    count, segments,
    uniforms: { uStrandBend: 0.6, uStrandWidth: 0.00012 * wider, uPartCurl: curl.flat(), uPartBody: body.flat(), uPartFlags: flags.flat(), uFaceTurns: 3 },
    bind: { count, tri: btri, bary, lift: blift, vertex },
    root, nrm, comb, rnd, map, len: aLen, lift, pull,
  };
}

/** a key for an order (a change of it alone needs new strands) */
export function bodyHairKey(o: BodyHairOrder | null): string { return JSON.stringify(o); }
