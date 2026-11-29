import { hairCollisionSdf } from '../head/headSdf';
import { scalpPoint } from '../head/scalp';
import { noise3 } from '../math/noise';
import { Random, hash1f, hash2 } from '../math/random';
import { smoothstep } from '../math/scalar';
import { buildBraids } from './braids';
import { buildGuideCard, CardBuilder, type CardMeshData, type GuideSwing } from './cards';
import { buildLoc } from './locs';
import { ballPoint, massBody } from './mass';
import { applyGroom, type GroomOp } from './groom';
import { collisionNormal, curlGuide, growGuide, guideSwing, resample, type Guide } from './guides';
import { sampleRoots } from './sampling';
import type { BunParams, CardLayer, HairStyle, TailParams, Vec3 } from './style';
import { massTurn, styleHold } from './swing';

export const LOD_COUNT = 4;

export interface HairAsset {
  style: HairStyle;
  lods: CardMeshData[];
  guides: number;
  millis: number;
}

/** Scalp candidate points (xyz) and their hair density, from head-mesh vertices. */
export interface ScalpCandidates {
  points: Float32Array;
  density: Float32Array;
}

export function scalpCandidates(positions: Float32Array): ScalpCandidates {
  const pts: number[] = [];
  const dens: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (y < -0.12) continue;
    const d = scalpPoint(x, y, z).density;
    if (d <= 0.01) continue;
    pts.push(x, y, z);
    dens.push(d);
  }
  return { points: new Float32Array(pts), density: new Float32Array(dens) };
}

/** Spherical map of the outer radius of the hair mass, for volumetric ambient occlusion. */
class VolumeMap {
  static readonly AZ = 96;
  static readonly EL = 48;
  static readonly C = [0, -0.005, -0.01] as const;
  readonly r = new Float32Array(VolumeMap.AZ * VolumeMap.EL);

  private bin(x: number, y: number, z: number): [number, number, number] {
    const dx = x - VolumeMap.C[0], dy = y - VolumeMap.C[1], dz = z - VolumeMap.C[2];
    const r = Math.hypot(dx, dy, dz) || 1e-6;
    const az = (Math.atan2(dx, dz) / (2 * Math.PI) + 0.5) * VolumeMap.AZ;
    const el = (Math.asin(Math.max(-1, Math.min(1, dy / r))) / Math.PI + 0.5) * VolumeMap.EL;
    return [az, el, r];
  }

  add(x: number, y: number, z: number) {
    const [az, el, r] = this.bin(x, y, z);
    const i = Math.min(VolumeMap.AZ - 1, Math.floor(az)) + VolumeMap.AZ * Math.min(VolumeMap.EL - 1, Math.floor(el));
    if (r > this.r[i]) this.r[i] = r;
  }

  /** Spread maxima to neighbours, then smooth, so sparse outer cards don't leave holes. */
  finish() {
    const { AZ, EL } = VolumeMap;
    const src = this.r.slice();
    for (let e = 0; e < EL; e++) {
      for (let a = 0; a < AZ; a++) {
        let m = 0;
        for (let de = -1; de <= 1; de++) {
          const ee = Math.min(EL - 1, Math.max(0, e + de));
          for (let da = -1; da <= 1; da++) m = Math.max(m, src[((a + da + AZ) % AZ) + AZ * ee]);
        }
        this.r[a + AZ * e] = m;
      }
    }
    const max = this.r.slice();
    for (let e = 0; e < EL; e++) {
      for (let a = 0; a < AZ; a++) {
        let s = 0, n = 0;
        for (let de = -1; de <= 1; de++) {
          const ee = Math.min(EL - 1, Math.max(0, e + de));
          for (let da = -1; da <= 1; da++) {
            const v = max[((a + da + AZ) % AZ) + AZ * ee];
            if (v > 0) {
              s += v;
              n++;
            }
          }
        }
        this.r[a + AZ * e] = n ? s / n : 0;
      }
    }
  }

  depth(x: number, y: number, z: number): number {
    const { AZ, EL } = VolumeMap;
    const [az, el, r] = this.bin(x, y, z);
    const a0 = Math.floor(az - 0.5), e0 = Math.max(0, Math.min(EL - 2, Math.floor(el - 0.5)));
    const fa = az - 0.5 - a0, fe = Math.max(0, Math.min(1, el - 0.5 - e0));
    const at = (a: number, e: number) => this.r[((a + AZ) % AZ) + AZ * e];
    const outer =
      (at(a0, e0) * (1 - fa) + at(a0 + 1, e0) * fa) * (1 - fe) +
      (at(a0, e0 + 1) * (1 - fa) + at(a0 + 1, e0 + 1) * fa) * fe;
    return Math.max(0, outer - r);
  }
}

/** A style's grown guide strands: the input to grooming and to card building. */
export interface GuideSet {
  /** Card guides, then loc guides, then clumps of coils. */
  guides: Guide[];
  /** Roots per layer that each LOD keeps (widens cards on coarser LODs). */
  lodCounts: number[][];
  /** Clumps of coils that each LOD keeps. */
  tuftCounts?: number[];
}

const MIN_LENGTH = 0.004;

/** Sample roots per layer (nested across LODs) and grow one guide per root. */
export function growGuides(style: HairStyle, scalp: ScalpCandidates): GuideSet {
  const guides: Guide[] = [];
  const lodCounts = style.cards.layers.map(() => [0, 0, 0, 0]);

  style.cards.layers.forEach((layer, li) => {
    // A layer without roots only lends its strips to buns, knots and puffs.
    if (!(layer.density > 0)) return;
    const rng = new Random(hash2(style.seed, li + 1));
    const roots = sampleRoots(scalp.points, (i) => {
      const x = scalp.points[i * 3], y = scalp.points[i * 3 + 1], z = scalp.points[i * 3 + 2];
      const sp = scalpPoint(x, y, z);
      if (style.cutEdge && style.cutEdge(x, y, z) < 0.3) return 0;
      return style.length(sp) * layer.lengthScale > MIN_LENGTH ? scalp.density[i] : 0;
    }, layer.density, rng);
    roots.forEach((r, ri) => {
      const g = growGuide(style, layer, li, r.p, new Random(hash2(hash2(style.seed, li), ri)));
      if (!g) return;
      g.lod = r.lod;
      guides.push(g);
      for (let l = 0; l <= r.lod; l++) lodCounts[li][l]++;
    });
  });

  // Locs: one guide per rope, grown with the style's own fields.
  if (style.locs) {
    const layer = locLayer(style.locs);
    const rng = new Random(hash2(style.seed, 99));
    // Parted styles root one rope in the middle of every section; freeform ones are scattered.
    const cells = style.sectionCells?.();
    const roots: Array<{ p: Vec3; lod: number; corners?: Vec3[] }> = cells
      ? cells.flatMap((c) => {
          const sp = scalpPoint(c.point[0], c.point[1], c.point[2]);
          if (sp.density < 0.5 || !(style.length(sp) > MIN_LENGTH)) return [];
          if (style.cutEdge && style.cutEdge(c.point[0], c.point[1], c.point[2]) < 0.3) return [];
          const h = hash1f(c.id);
          return [{ p: c.point, lod: h < 0.3 ? 3 : h < 0.55 ? 2 : h < 0.8 ? 1 : 0, corners: c.corners }];
        })
      : sampleRoots(scalp.points, (i) => {
          const sp = scalpPoint(scalp.points[i * 3], scalp.points[i * 3 + 1], scalp.points[i * 3 + 2]);
          return style.length(sp) > MIN_LENGTH ? scalp.density[i] : 0;
        }, style.locs.density, rng);
    roots.forEach((r, ri) => {
      const g = growGuide(style, layer, LOC_LAYER, r.p, new Random(hash2(hash2(style.seed, 99), ri)));
      if (!g) return;
      // A few thick locs all stay at every LOD (coarser LODs just use fewer sides). Many
      // thin or long ropes (twists, braids, coils) thin out at the two coarsest LODs,
      // where the ones that stay are drawn thicker.
      g.lod = lightRope(style.locs!, g.length) ? Math.max(1, r.lod) : 3;
      if (r.corners) g.knot = { corners: r.corners };
      guides.push(g);
    });
  }
  const buns = [...(style.bun ? [style.bun] : []), ...(style.buns ?? [])];
  buns.forEach((bun, bi) => {
    const rng = new Random(hash2(style.seed, 77 + bi * 13));
    for (let i = 0; i < bun.cards; i++) guides.push(bunGuide(bun, i, rng));
  });
  (style.tails ?? []).forEach((tail, ti) => {
    for (const g of tailGuides(style, tail, ti)) {
      guides.push(g);
      // (Counted with its layer, so the cards that stay at a coarser LOD are drawn wider.)
      if (!g.fixed && lodCounts[g.layer]) for (let l = 0; l <= g.lod; l++) lodCounts[g.layer][l]++;
    }
  });
  const tufts = growTufts(style, scalp);
  guides.push(...tufts.guides);
  return { guides, lodCounts, tuftCounts: tufts.counts };
}

/**
 * One wrap of a bun: an arc of 0.6–1.1 turns around the bun's ellipsoid in a random
 * plane, at a radius that grows with the card index so later wraps lie on top.
 */
function bunGuide(b: BunParams, i: number, rng: Random): Guide {
  const k = [rng.gauss(), rng.gauss() + 1.2, rng.gauss()];
  const kl = Math.hypot(k[0], k[1], k[2]);
  for (let a = 0; a < 3; a++) k[a] /= kl;
  const ref = Math.abs(k[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
  const u = [k[1] * ref[2] - k[2] * ref[1], k[2] * ref[0] - k[0] * ref[2], k[0] * ref[1] - k[1] * ref[0]];
  const ul = Math.hypot(u[0], u[1], u[2]);
  for (let a = 0; a < 3; a++) u[a] /= ul;
  const v = [k[1] * u[2] - k[2] * u[1], k[2] * u[0] - k[0] * u[2], k[0] * u[1] - k[1] * u[0]];
  const puff = b.puff ?? 0;
  // A puff is a ball of short coils at every depth; a bun is long wraps, later ones on top.
  const r = puff > 0 ? 0.55 + 0.5 * Math.sqrt(rng.next()) + rng.gauss() * 0.03 : 0.72 + 0.3 * (i / Math.max(1, b.cards - 1)) + rng.gauss() * 0.03;
  const a0 = rng.range(0, Math.PI * 2), turns = puff > 0 ? rng.range(0.1, 0.24) / Math.max(0.4, puff) : rng.range(0.6, 1.1);
  const N = 24;
  const points = new Float32Array((N + 1) * 3), normals = new Float32Array((N + 1) * 3);
  for (let j = 0; j <= N; j++) {
    const th = a0 + (j / N) * turns * Math.PI * 2;
    const d = [Math.cos(th) * u[0] + Math.sin(th) * v[0], Math.cos(th) * u[1] + Math.sin(th) * v[1], Math.cos(th) * u[2] + Math.sin(th) * v[2]];
    for (let a = 0; a < 3; a++) points[j * 3 + a] = b.centre[a] + d[a] * b.radius[a] * r;
    const n = [d[0] / b.radius[0], d[1] / b.radius[1], d[2] / b.radius[2]];
    const nl = Math.hypot(n[0], n[1], n[2]);
    for (let a = 0; a < 3; a++) normals[j * 3 + a] = n[a] / nl;
  }
  const res = resample(points, normals, N);
  const f = i / b.cards;
  return {
    ...res, root: scalpPoint(points[0], points[1], points[2]), layer: b.layer,
    lod: f < 0.3 ? 3 : f < 0.5 ? 2 : f < 0.75 ? 1 : 0,
    random: rng.next(), rootHeight: 0, baseLength: res.length, fixed: true,
  };
}

/**
 * A ponytail: a bundle of strands that rises off the head into its tie, leaves the tie the
 * way it was tied and falls under its own weight, kept clear of the head and the neck. The
 * bundle has a line of its own; every strand keeps its place across the bundle along it:
 * spread over the scalp round the tie where it starts (so the tail grows out of the hair
 * sleeked to it, with no gap), gathered tight at the tie, fullest a few centimetres on,
 * thinning to the tips (the strands are of uneven length). A few strands are wound round
 * the tie itself.
 */
function tailGuides(style: HairStyle, tail: TailParams, index: number): Guide[] {
  const rng = new Random(hash2(style.seed, 311 + index * 29));
  const STEP = 0.004;
  // The scalp under the tie, and how far off it the tie sits.
  const nrm: Vec3 = [0, 0, 0], up: Vec3 = [0, 0, 0];
  collisionNormal(tail.tie[0], tail.tie[1], tail.tie[2], up);
  const off = hairCollisionSdf(tail.tie[0], tail.tie[1], tail.tie[2]);
  const rise = Math.max(0.008, tail.girth * 0.6);
  const n = Math.max(6, Math.ceil((rise + tail.length) / STEP));
  const gathered = 0.34;
  const girthAt = (s: number) =>
    s < rise
      ? tail.girth * (gathered + (1.15 - gathered) * Math.pow(1 - s / rise, 1.3))
      : tail.girth * (gathered + (1 - gathered) * smoothstep(0, 0.04, s - rise)) * (1 - 0.5 * smoothstep(tail.length * 0.45, tail.length, s - rise));
  // The bundle's line, with a frame across it carried along from point to point.
  const axis = new Float32Array((n + 1) * 3), across = new Float32Array((n + 1) * 3), up2 = new Float32Array((n + 1) * 3);
  const ol = Math.hypot(tail.out[0], tail.out[1], tail.out[2]) || 1;
  const out: Vec3 = [tail.out[0] / ol, tail.out[1] / ol, tail.out[2] / ol];
  const p: Vec3 = [tail.tie[0] - up[0] * (off - 0.002), tail.tie[1] - up[1] * (off - 0.002), tail.tie[2] - up[2] * (off - 0.002)];
  let side: Vec3 = Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  for (let k = 0; k <= n; k++) {
    const s = k * STEP;
    // Straight up off the scalp to the tie; from there the way it is tied, giving in to gravity over its carry.
    const fall = 1 - Math.exp(-Math.max(0, s - rise) / Math.max(0.005, tail.carry));
    const turn = smoothstep(0, 0.008, s - rise);
    let dx = up[0] + (out[0] * (1 - fall) - up[0]) * turn, dy = up[1] + (out[1] * (1 - fall) - fall - up[1]) * turn, dz = up[2] + (out[2] * (1 - fall) - up[2]) * turn;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl;
    dy /= dl;
    dz /= dl;
    if (k > 0) {
      p[0] += dx * STEP;
      p[1] += dy * STEP;
      p[2] += dz * STEP;
      // Past the tie, clear of the head and the neck by its own thickness.
      const clear = girthAt(s) + 0.004, h = hairCollisionSdf(p[0], p[1], p[2]);
      if (s > rise && h < clear) {
        collisionNormal(p[0], p[1], p[2], nrm);
        for (let a = 0; a < 3; a++) p[a] += nrm[a] * (clear - h);
      }
    }
    axis.set(p, k * 3);
    // Across the bundle: the last frame, squared up to the new direction.
    const d = side[0] * dx + side[1] * dy + side[2] * dz;
    side = [side[0] - dx * d, side[1] - dy * d, side[2] - dz * d];
    const sl = Math.hypot(side[0], side[1], side[2]) || 1;
    side = [side[0] / sl, side[1] / sl, side[2] / sl];
    across.set(side, k * 3);
    up2.set([dy * side[2] - dz * side[1], dz * side[0] - dx * side[2], dx * side[1] - dy * side[0]], k * 3);
  }
  const root = scalpPoint(tail.tie[0], tail.tie[1], tail.tie[2]);
  const guides: Guide[] = [];
  for (let i = 0; i < tail.cards; i++) {
    // Half of the strands make the bundle's outside, the rest fill it.
    const outer = i % 2 === 0;
    const r = outer ? 1 - 0.18 * rng.next() : 0.85 * Math.sqrt(rng.next()), a = rng.range(0, Math.PI * 2);
    const length = rise + tail.length * (outer ? rng.range(0.82, 1) : rng.range(0.6, 0.97));
    const count = Math.max(3, Math.min(n, Math.round(length / STEP)));
    const points = new Float32Array((count + 1) * 3), normals = new Float32Array((count + 1) * 3);
    const seed = rng.int(1 << 20), wander = tail.girth * 0.35;
    for (let k = 0; k <= count; k++) {
      const s = k * STEP, g = girthAt(s) * r, o = k * 3;
      const ca = Math.cos(a), sa = Math.sin(a);
      // A strand drifts a little within the bundle on its way down.
      const q = 28, w = wander * smoothstep(0.02, 0.1, s - rise);
      for (let c = 0; c < 3; c++) {
        const radial = across[o + c] * ca + up2[o + c] * sa;
        points[o + c] = axis[o + c] + radial * g + w * noise3(axis[o] * q, axis[o + 1] * q, axis[o + 2] * q, seed + c * 13);
        normals[o + c] = radial;
      }
      const h = hairCollisionSdf(points[o], points[o + 1], points[o + 2]);
      // Below the tie the strand comes up off the scalp: it starts on it, and leaves it on its way to the tie.
      const lie = s < rise ? Math.pow(1 - s / rise, 2) : 0;
      const move = h < 0.002 ? 0.002 - h : (0.0025 - h) * lie;
      if (move !== 0) {
        collisionNormal(points[o], points[o + 1], points[o + 2], nrm);
        for (let c = 0; c < 3; c++) points[o + c] += nrm[c] * move;
      }
    }
    const res = resample(points, normals, Math.min(64, count));
    const f = i / tail.cards;
    const g: Guide = {
      ...res, root, layer: tail.layer, lod: f < 0.3 ? 3 : f < 0.5 ? 2 : f < 0.75 ? 1 : 0,
      random: rng.next(), rootHeight: 0, baseLength: res.length, loose: true,
    };
    if (style.guideCurl && res.length > 0.012) {
      curlGuide(res.points, res.normals, res.length, style.guideCurl, [points[0], points[1], points[2]], rng, 0);
      g.curled = true;
    }
    guides.push(g);
  }
  // Hair wound round the tie: a few turns about the bundle where it is gathered.
  const WRAPS = 3, TURN = 20;
  for (let j = 0; j < WRAPS; j++) {
    const k = Math.min(n, Math.round(rise / STEP) + j), o = k * 3, radius = tail.girth * gathered + 0.0016, a0 = rng.range(0, Math.PI * 2);
    const points = new Float32Array((TURN + 1) * 3), normals = new Float32Array((TURN + 1) * 3);
    for (let t = 0; t <= TURN; t++) {
      const th = a0 + (t / TURN) * Math.PI * 2.15, ca = Math.cos(th), sa = Math.sin(th);
      for (let c = 0; c < 3; c++) {
        const radial = across[o + c] * ca + up2[o + c] * sa;
        points[t * 3 + c] = axis[o + c] + radial * radius;
        normals[t * 3 + c] = radial;
      }
    }
    const res = resample(points, normals, TURN);
    guides.push({ ...res, root, layer: tail.layer, lod: 3, random: rng.next(), rootHeight: 0, baseLength: res.length, fixed: true, widthScale: 0.5 });
  }
  return guides;
}

/** Many thin or very long ropes get a lighter tube each, and thin out with distance. */
export function lightRope(lp: NonNullable<HairStyle['locs']>, length: number): boolean {
  return lp.radius < 0.0045 || length > 0.14;
}

/** Layer index that marks loc guides. */
export const LOC_LAYER = 253;

function locLayer(lp: NonNullable<HairStyle['locs']>): CardLayer {
  return {
    name: 'locs', density: lp.density, width: lp.radius * 2, rootHeight: lp.radius * 0.8, lengthScale: 1, lengthJitter: 0.15,
    strips: [lp.strips], scatter: lp.scatter, twist: 0, liftScale: 1, maxLod: 3,
  };
}

/**
 * Build every LOD from (possibly groomed) guides: cards per guide, braids, locs, and
 * per-vertex ambient occlusion from the hair volume. Hidden guides draw nothing.
 */
export function buildHair(style: HairStyle, set: GuideSet): CardMeshData[] {
  const visible = set.guides.filter((g) => !g.hidden);
  const volume = new VolumeMap();
  for (const g of visible) {
    for (let i = 0; i < g.points.length; i += 3) volume.add(g.points[i], g.points[i + 1], g.points[i + 2]);
  }
  const braidPoints = style.braids ? buildBraids(null, style.braids, 0, style.seed) : [];
  for (const p of braidPoints) volume.add(p[0], p[1], p[2]);
  volume.finish();

  const occlusion = (x: number, y: number, z: number, s: number) => {
    const depth = volume.depth(x, y, z);
    const h = hairCollisionSdf(x, y, z);
    const vol = Math.exp(-depth / 0.016);
    const scalpShadow = 0.55 + 0.45 * smoothstep(0, 0.009, h);
    return Math.max(0.12, Math.min(1, vol * scalpShadow * (0.85 + 0.15 * s)));
  };

  // How each guide gives way to gravity when the head turns: worked out once, so every LOD agrees.
  const hold = style.holdLength ?? styleHold(style, style.texture?.curl ?? 0);
  const ropes = style.shape?.hold ?? 1;
  const swings = new Map<Guide, GuideSwing>();
  for (const g of visible) {
    if (g.fixed || g.layer === LOC_LAYER) continue;
    swings.set(g, g.layer === TUFT_LAYER ? tuftSwing(g, hold) : guideSwing(g, g.loose ? (style.holdLoose ?? hold) : hold));
  }

  const lods: CardMeshData[] = [];
  const tuft = tuftLayer(style);
  for (let lod = 0; lod < LOD_COUNT; lod++) {
    const b = new CardBuilder();
    for (const g of visible) {
      if (g.layer === LOC_LAYER) continue;
      if (g.layer === TUFT_LAYER) {
        if (g.lod < lod) continue;
        const tc = set.tuftCounts ?? [1, 1, 1, 1];
        buildGuideCard(b, g, tuft, TUFT_PARAMS, lod, Math.min(2.2, Math.max(1, Math.sqrt(tc[0] / Math.max(1, tc[lod])))), swings.get(g));
        continue;
      }
      const layer = style.cards.layers[g.layer];
      if (g.lod < lod || layer.maxLod < lod) continue;
      const counts = set.lodCounts[g.layer];
      const widthScale = Math.min(2.2, Math.max(1, Math.pow(counts[0] / Math.max(1, counts[lod]), 0.5)));
      buildGuideCard(b, g, layer, style.cards, lod, widthScale, swings.get(g));
    }
    if (style.braids) buildBraids(b, style.braids, lod, style.seed, ropes);
    if (style.locs) {
      for (const g of visible) {
        if (g.layer !== LOC_LAYER || g.lod < lod) continue;
        buildLoc(b, g, style.locs, lod, ropes);
      }
    }
    b.applyOcclusion(occlusion);
    lods.push(b.finish());
  }
  return lods;
}

/**
 * A clump of coils lies on the body of a mass of hair and moves with it: every point turns
 * about the scalp under it, as far as the body's surface does there (see massTurn; the
 * renderer moves the body itself by the same rule).
 */
function tuftSwing(g: Guide, hold: number): GuideSwing {
  const n = g.points.length / 3;
  const arm = new Float32Array(n * 3), turn = new Float32Array(n), local = new Float32Array(n);
  const nrm: Vec3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const x = g.points[i * 3], y = g.points[i * 3 + 1], z = g.points[i * 3 + 2];
    const h = hairCollisionSdf(x, y, z);
    const w = massTurn(h, hold);
    if (!(h > 0) || w < 0.004) continue;
    collisionNormal(x, y, z, nrm);
    arm[i * 3] = nrm[0] * h;
    arm[i * 3 + 1] = nrm[1] * h;
    arm[i * 3 + 2] = nrm[2] * h;
    turn[i] = local[i] = w;
  }
  const profile = { arm, turn, local };
  return { free: profile, held: profile };
}

/** Generate every LOD of a hairstyle, optionally groomed. */
export function generateHair(style: HairStyle, scalp: ScalpCandidates, edits: readonly GroomOp[] = []): HairAsset {
  const t0 = performance.now();
  const set = growGuides(style, scalp);
  if (edits.length) applyGroom(set.guides, edits);
  const lods = buildHair(style, set);
  return { style, lods, guides: set.guides.length, millis: performance.now() - t0 };
}

/** Layer index that marks clumps of coils on a hair mass. */
export const TUFT_LAYER = 252;

const TUFT_PARAMS = { layers: [], bend: 0.34, taper: 0.05, segment: 0.006 };

/** The card layer clumps of coils are built with: size follows the curl. */
export function tuftLayer(style: HairStyle): CardLayer {
  const size = Math.max(0.014, Math.min(0.06, (style.texture?.curlSize ?? 0.0065) * 3.4));
  return {
    name: 'tuft', density: 0, width: size * 0.72, rootHeight: 0, lengthScale: 1, lengthJitter: 0.2,
    // A clump of springs lying every which way (bigger clumps of bigger coils for looser curls).
    strips: [['tuft']], scatter: 0, twist: 0.9, liftScale: 1, maxLod: 3,
  };
}

const up: Vec3 = [0, 0, 0];

/**
 * Clumps of coils over a hair mass: short cards lying on the surface of the hair's body,
 * each arched (its ends tucked in, its middle proud) and turned its own way, so the
 * surface reads as hundreds of separate curls rather than a sheet. Returns the clumps
 * and how many each LOD keeps.
 */
export function growTufts(style: HairStyle, scalp: ScalpCandidates): { guides: Guide[]; counts: number[] } {
  const guides: Guide[] = [];
  const counts = [0, 0, 0, 0];
  const mass = style.mass;
  // Clumps are for curls that gather into defined coils: the more the hair clumps, the more
  // of them. Tight, even coils (the default) have none: their strands alone are the surface.
  const clumps = smoothstep(0.5, 0.72, style.texture?.clump ?? 0.5);
  const density = (mass?.tufts ?? 3.4) * clumps * Math.min(1.6, Math.max(0.4, style.shape?.density ?? 1));
  const size = tuftLayer(style).width / 0.72;
  const seed = hash2(style.seed, 4242);
  const add = (g: Guide, lod: number) => {
    g.lod = lod;
    guides.push(g);
    for (let l = 0; l <= lod; l++) counts[l]++;
  };
  if (mass && style.massHeight && density > 0) {
    const lumps = mass.lumps ?? 0.5;
    const body = (x: number, y: number, z: number) => massBody(style.massHeight!(scalpPoint(x, y, z)), x, y, z, lumps, style.seed);
    const roots = sampleRoots(scalp.points, (i) => (body(scalp.points[i * 3], scalp.points[i * 3 + 1], scalp.points[i * 3 + 2]) > 0.003 ? scalp.density[i] : 0), density, new Random(seed));
    roots.forEach((r, ri) => {
      const rng = new Random(hash2(seed, ri));
      const g = surfaceTuft(rng, size, mass.shell, r.p, (q, n) => {
        // Down onto the scalp, then up to the surface of the hair's body.
        collisionNormal(q[0], q[1], q[2], n);
        const d = hairCollisionSdf(q[0], q[1], q[2]);
        for (let a = 0; a < 3; a++) q[a] -= n[a] * d;
        return body(q[0], q[1], q[2]);
      }, 0.09);
      if (g) add(g, r.lod);
    });
  }
  // Balls of hair (puffs): clumps spread evenly over each.
  (style.balls ?? []).forEach((ball, bi) => {
    const r = (ball.radius[0] + ball.radius[1] + ball.radius[2]) / 3;
    const count = Math.round(4 * Math.PI * r * r * 1e4 * 1.05 * clumps);
    const p: Vec3 = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      const rng = new Random(hash2(hash2(seed, 900 + bi), i));
      // Fibonacci sphere: evenly spread directions.
      const y = 1 - (2 * (i + 0.5)) / count, rad = Math.sqrt(1 - y * y), th = i * 2.399963;
      const start: Vec3 = [Math.cos(th) * rad, y, Math.sin(th) * rad];
      const g = surfaceTuft(rng, size, ball.shell, start, (q, n) => {
        const l = Math.hypot(q[0], q[1], q[2]) || 1;
        for (let a = 0; a < 3; a++) q[a] /= l;
        n[0] = q[0] / ball.radius[0];
        n[1] = q[1] / ball.radius[1];
        n[2] = q[2] / ball.radius[2];
        const nl = Math.hypot(n[0], n[1], n[2]) || 1;
        for (let a = 0; a < 3; a++) n[a] /= nl;
        return 0;
      }, r, (q) => ballPoint(ball, q[0], q[1], q[2], style.seed + bi * 17, p));
      if (g) {
        // (A puff is a ball of hair on a tie: it keeps its shape.)
        g.fixed = true;
        add(g, i % 7 === 0 ? 3 : i % 3 === 0 ? 2 : i % 2 === 0 ? 1 : 0);
      }
    }
  });
  return { guides, counts };
}

/**
 * One clump: walk a short way over a surface in a random direction. `settle` puts the
 * walker back on the base surface, writes its normal and returns the height of the
 * hair's body there; `place` (for a ball) maps the walker to a point in space.
 */
function surfaceTuft(
  rng: Random, size: number, shell: number, start: Vec3,
  settle: (q: Vec3, n: Vec3) => number, radius: number, place?: (q: Vec3) => Vec3,
): Guide | null {
  const steps = 5;
  const length = size * rng.range(0.8, 1.3);
  const q: Vec3 = [start[0], start[1], start[2]];
  const n: Vec3 = [0, 0, 0];
  let h = settle(q, n);
  // A random direction along the surface.
  const t: Vec3 = [rng.gauss(), rng.gauss(), rng.gauss()];
  const points = new Float32Array((steps + 1) * 3), normals = new Float32Array((steps + 1) * 3);
  const level = rng.next() < 0.3 ? rng.range(0.7, 0.9) : 1;
  const proud = rng.range(0.35, 0.75);
  for (let k = 0; k <= steps; k++) {
    const d = t[0] * n[0] + t[1] * n[1] + t[2] * n[2];
    for (let a = 0; a < 3; a++) t[a] -= n[a] * d;
    const tl = Math.hypot(t[0], t[1], t[2]) || 1;
    for (let a = 0; a < 3; a++) t[a] /= tl;
    // Ends tucked into the coat, the middle standing proud of it.
    const arch = Math.sin((Math.PI * k) / steps);
    const lift = h * level + shell * (0.15 + proud * arch);
    const base = place ? place(q) : q;
    for (let a = 0; a < 3; a++) {
      points[k * 3 + a] = base[a] + n[a] * lift;
      normals[k * 3 + a] = n[a];
    }
    if (k === steps) break;
    // A step on the base surface covers more ground up at the hair's surface.
    const ds = (length / steps) * (place ? 1 / radius : radius / (radius + lift));
    for (let a = 0; a < 3; a++) q[a] += t[a] * ds;
    h = settle(q, n);
  }
  const res = resample(points, normals, steps);
  if (!(res.length > 0.006)) return null;
  up[0] = points[0];
  up[1] = points[1];
  up[2] = points[2];
  return { ...res, root: scalpPoint(up[0], up[1], up[2]), layer: TUFT_LAYER, lod: 0, random: rng.next(), rootHeight: 0, baseLength: res.length };
}

export { TUFT_PARAMS };

