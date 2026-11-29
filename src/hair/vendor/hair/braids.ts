import { hairCollisionSdf } from '../head/headSdf';
import { scalpPoint } from '../head/scalp';
import { Random, hash2 } from '../math/random';
import { smoothstep } from '../math/scalar';
import { stripsWith, type StripRect } from './atlas';
import type { CardBuilder, CardRow } from './cards';
import { collisionNormal, looseRest, shoulderRest } from './guides';
import type { BraidParams, BraidRow, GatherSample, Vec3 } from './style';
import { alongStrand, ropeHold, swingAt, swingProfile } from './swing';

/**
 * Cornrows as real woven geometry. Each braid is three strands following the
 * classic braid curve (lateral sin φ, vertical sin 2φ), so strands genuinely pass
 * over and under each other and the depth buffer resolves the weave. Every strand is
 * a ribbon split into lobes at its lowest points (where it is hidden under the
 * others); each lobe maps one braid strip of the atlas, so the strands inside a lobe
 * run along it and catch the chevron highlights of a real braid. The hair between the
 * braids is drawn strand by strand on the scalp (braidField says where it lies), and the
 * tail hangs free below the nape.
 */

const CENTER_Y = 0.0, CENTER_Z = -0.008;
const sdf = hairCollisionSdf;

interface Plane {
  /** Offset axis (unit) and in-plane "up" axis; the in-plane "forward" axis is +z. */
  ex: Vec3;
  ey: Vec3;
}

function plane(tilt: number): Plane {
  const c = Math.cos(tilt), s = Math.sin(tilt);
  return { ex: [c, s, 0], ey: [-s, c, 0] };
}

/** Point on the scalp in the slicing plane at offset x, at angle θ (0 = forward, π/2 = plane-up, π = back). */
function surfaceAt(pl: Plane, x: number, theta: number, out: Vec3): Vec3 | null {
  const sy = Math.sin(theta), cz = Math.cos(theta);
  const ox = pl.ex[0] * x, oy = CENTER_Y + pl.ex[1] * x, oz = CENTER_Z;
  const dx = pl.ey[0] * sy, dy = pl.ey[1] * sy, dz = cz;
  const at = (r: number) => sdf(ox + r * dx, oy + r * dy, oz + r * dz);
  if (at(0) >= 0) return null;
  let lo = 0, hi = 0.2;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid) < 0) lo = mid;
    else hi = mid;
  }
  out[0] = ox + hi * dx;
  out[1] = oy + hi * dy;
  out[2] = oz + hi * dz;
  return out;
}

/** Angle where the hairline is crossed in a slice, searching from start towards end. */
function hairlineAngle(pl: Plane, x: number, start: number, end: number, margin: number): number {
  const p: Vec3 = [0, 0, 0];
  const steps = 400;
  for (let i = 0; i <= steps; i++) {
    const th = start + ((end - start) * i) / steps;
    if (!surfaceAt(pl, x, th, p)) continue;
    if (scalpPoint(p[0], p[1], p[2]).aboveHairline > margin) return th;
  }
  return end;
}

interface PathSample {
  p: Vec3;
  n: Vec3;
  t: Vec3;
  w: Vec3;
  /** Arc length from the start, metres. */
  arc: number;
  /** 0..1 along the whole braid including the tail. */
  s: number;
}

function braidPath(row: BraidRow, tail: number): PathSample[] {
  const pl = plane(row.tilt ?? 0);
  const th0 = row.thetaStart ?? hairlineAngle(pl, row.xFront, -0.5, 1.4, 0.004);
  const th1 = row.thetaEnd ?? hairlineAngle(pl, row.xBack, Math.PI + 1.1, Math.PI - 0.2, -0.004);
  // Dense polyline on the scalp, then the tail continues down the neck.
  const raw: Vec3[] = [];
  const q: Vec3 = [0, 0, 0];
  const N = 220;
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const x = (1 - s) * (1 - s) * row.xFront + 2 * s * (1 - s) * row.xCrown + s * s * row.xBack;
    const th = th0 + (th1 - th0) * s;
    if (surfaceAt(pl, x, th, q)) raw.push([q[0], q[1], q[2]]);
  }
  if (raw.length < 2) return [];
  // Tail: keep going in the travel direction, bending down the neck and lifting off it.
  const last = raw[raw.length - 1];
  const prev = raw[raw.length - 4] ?? raw[0];
  let dir: Vec3 = [last[0] - prev[0], last[1] - prev[1], last[2] - prev[2]];
  let len = Math.hypot(...dir) || 1;
  dir = [dir[0] / len, dir[1] / len, dir[2] / len];
  const n: Vec3 = [0, 0, 0];
  const p: Vec3 = [...last];
  const tailSteps = Math.ceil(tail / 0.002);
  for (let i = 1; i <= tailSteps; i++) {
    const t = i / tailSteps;
    dir[1] -= 0.08;
    len = Math.hypot(...dir);
    dir = [dir[0] / len, dir[1] / len, dir[2] / len];
    p[0] += dir[0] * (tail / tailSteps);
    p[1] += dir[1] * (tail / tailSteps);
    p[2] += dir[2] * (tail / tailSteps);
    collisionNormal(p[0], p[1], p[2], n);
    const minH = 0.001 + 0.006 * t;
    const h = sdf(p[0], p[1], p[2]);
    if (h < minH) for (let a = 0; a < 3; a++) p[a] += n[a] * (minH - h);
    raw.push([p[0], p[1], p[2]]);
  }
  const scalpCount = raw.length - tailSteps;

  // Arc length, frames.
  const out: PathSample[] = [];
  let arc = 0;
  for (let i = 0; i < raw.length; i++) {
    if (i > 0) arc += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1], raw[i][2] - raw[i - 1][2]);
    const a = raw[Math.max(0, i - 1)], b = raw[Math.min(raw.length - 1, i + 1)];
    const t: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const tl = Math.hypot(...t) || 1;
    t[0] /= tl;
    t[1] /= tl;
    t[2] /= tl;
    const nn = collisionNormal(raw[i][0], raw[i][1], raw[i][2], [0, 0, 0]);
    // Re-orthogonalize n against t.
    const d = nn[0] * t[0] + nn[1] * t[1] + nn[2] * t[2];
    nn[0] -= t[0] * d;
    nn[1] -= t[1] * d;
    nn[2] -= t[2] * d;
    const nl = Math.hypot(...nn) || 1;
    nn[0] /= nl;
    nn[1] /= nl;
    nn[2] /= nl;
    const w: Vec3 = [nn[1] * t[2] - nn[2] * t[1], nn[2] * t[0] - nn[0] * t[2], nn[0] * t[1] - nn[1] * t[0]];
    out.push({ p: raw[i], n: nn, t, w, arc, s: 0 });
  }
  for (const o of out) o.s = o.arc / arc;
  (out as PathSample[] & { scalpEnd?: number }).scalpEnd = out[scalpCount - 1]?.arc ?? arc;
  return out;
}

function sampleAt(path: PathSample[], arc: number): PathSample {
  let lo = 0, hi = path.length - 1;
  arc = Math.min(path[hi].arc, Math.max(0, arc));
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path[mid].arc < arc) lo = mid;
    else hi = mid;
  }
  const a = path[lo], b = path[hi];
  const f = (arc - a.arc) / ((b.arc - a.arc) || 1);
  const lerp = (u: Vec3, v: Vec3): Vec3 => [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f, u[2] + (v[2] - u[2]) * f];
  return { p: lerp(a.p, b.p), n: lerp(a.n, b.n), t: lerp(a.t, b.t), w: lerp(a.w, b.w), arc, s: a.s + (b.s - a.s) * f };
}

/** Piecewise-linear interpolation through (x, y) knots. */
function lerpTable(xs: number[], ys: number[], x: number): number {
  let i = 0;
  while (i < xs.length - 2 && x > xs[i + 1]) i++;
  return ys[i] + ((ys[i + 1] - ys[i]) * (x - xs[i])) / (xs[i + 1] - xs[i]);
}

// Where a row over the top crosses the front and the back, by where it crosses the crown (m from the middle).
const TOP_C = [0, 0.009, 0.028, 0.046, 0.06, 0.069, 0.0745], TOP_F = [0, 0.009, 0.027, 0.043, 0.056, 0.066, 0.071], TOP_B = [0, 0.006, 0.018, 0.03, 0.041, 0.051, 0.056];

/**
 * Straight-back cornrows by number: rows `spacing` apart, counted out from the middle of
 * the head, over the top and then down the sides to above the ears.
 */
export function cornrowRows(count: number, spacing: number, width: number): BraidRow[] {
  const rows: BraidRow[] = [];
  const w = Math.min(width, spacing * 0.94);
  for (let k = 0; k < count; k++) {
    const d = (k - (count - 1) / 2) * spacing, a = Math.abs(d), side = d >= 0 ? 1 : -1;
    if (a <= 0.066) rows.push({ xFront: side * lerpTable(TOP_C, TOP_F, a), xCrown: d, xBack: side * lerpTable(TOP_C, TOP_B, a), width: w });
    else {
      // Along the side: near-level slices from the temple back over the ear, dipping towards the nape.
      const mid = 0.03 - (a - 0.0865) * 1.143;
      if (mid < 0.008) continue;
      rows.push({ tilt: (-side * Math.PI) / 2, xFront: -side * (0.034 + 0.9 * (mid - 0.03)), xCrown: -side * mid, xBack: -side * (-0.012 + 1.1 * (mid - 0.03)), width: w * 0.95, thetaEnd: Math.PI - 0.32 });
    }
  }
  return rows;
}

const fields = new Map<string, (x: number, y: number, z: number, out: GatherSample) => boolean>();

/**
 * The hair between cornrows: every point of the scalp near a braid gives its hair to the
 * nearest one, drawn in slantwise along the way the braid runs. Half way between two
 * braids the hair divides: a part line.
 */
export function braidField(params: BraidParams): (x: number, y: number, z: number, out: GatherSample) => boolean {
  const key = JSON.stringify(params.rows) + params.tail;
  const hit = fields.get(key);
  if (hit) return hit;
  const CELL = 0.028, REACH = 0.028;
  // Points along every braid where it lies on the scalp: xyz, tangent, row, half width.
  const pts: number[] = [];
  const grid = new Map<number, number[]>();
  const cellKey = (i: number, j: number, k: number) => ((i + 64) * 128 + (j + 64)) * 128 + (k + 64);
  params.rows.forEach((row, ri) => {
    const path = braidPath(row, params.tail);
    if (path.length < 2) return;
    const scalpEnd = (path as PathSample[] & { scalpEnd?: number }).scalpEnd ?? path[path.length - 1].arc;
    for (let a = 0; a <= scalpEnd; a += 0.003) {
      const f = sampleAt(path, a);
      const id = pts.length / 8;
      pts.push(f.p[0], f.p[1], f.p[2], f.t[0], f.t[1], f.t[2], ri, row.width * 0.5);
      const k = cellKey(Math.floor(f.p[0] / CELL), Math.floor(f.p[1] / CELL), Math.floor(f.p[2] / CELL));
      const list = grid.get(k);
      if (list) list.push(id);
      else grid.set(k, [id]);
    }
  });
  const field = (x: number, y: number, z: number, out: GatherSample): boolean => {
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), ck = Math.floor(z / CELL);
    let best = -1, d1 = REACH * REACH, d2 = Infinity;
    const rowBest = new Map<number, number>();
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) {
        for (let k = ck - 1; k <= ck + 1; k++) {
          const list = grid.get(cellKey(i, j, k));
          if (!list) continue;
          for (const id of list) {
            const o = id * 8;
            const d = (pts[o] - x) ** 2 + (pts[o + 1] - y) ** 2 + (pts[o + 2] - z) ** 2;
            const r = pts[o + 6];
            if (d < (rowBest.get(r) ?? Infinity)) rowBest.set(r, d);
            if (d < d1) {
              d1 = d;
              best = id;
            }
          }
        }
      }
    }
    if (best < 0) return false;
    const o = best * 8, row = pts[o + 6];
    for (const [r, d] of rowBest) if (r !== row && d < d2) d2 = d;
    // Across the braid (the tangent's share taken out), then slanted along it.
    let vx = pts[o] - x, vy = pts[o + 1] - y, vz = pts[o + 2] - z;
    const tx = pts[o + 3], ty = pts[o + 4], tz = pts[o + 5];
    const along = vx * tx + vy * ty + vz * tz;
    vx -= tx * along;
    vy -= ty * along;
    vz -= tz * along;
    const d = Math.hypot(vx, vy, vz);
    const under = d < pts[o + 7] * 0.5;
    const k = under ? 0 : 1 / d;
    out.dx = vx * k + tx * 0.75;
    out.dy = vy * k + ty * 0.75;
    out.dz = vz * k + tz * 0.75;
    // Under the braid itself only a little shows; elsewhere the hair reaches in to the braid's middle.
    out.length = under ? 0.003 : d * 1.25;
    out.part = Math.max(0, Math.min(1, ((Math.sqrt(d2) - Math.sqrt(d1)) * 0.5 - 0.0003) / 0.0006));
    // How far out from its braid this hair grows: 0 at the braid, 1 at the part half way to the next one.
    const n1 = Math.sqrt(d1), n2 = Math.sqrt(d2);
    out.reach = n2 < 1 ? n1 / Math.max(1e-5, (n1 + n2) * 0.5) : n1 / REACH;
    return true;
  };
  if (fields.size > 8) fields.clear();
  fields.set(key, field);
  return field;
}

const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const crossN = (a: Vec3, b: Vec3): Vec3 => norm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);

/**
 * Append braid cards for one LOD to builder (if given). Returns sample points of the
 * braid surfaces, which the generator folds into its ambient-occlusion volume. `hold`: how
 * firmly the style's hair keeps its shape against gravity, as a multiple of a rope's own hold.
 */
export function buildBraids(builder: CardBuilder | null, params: BraidParams, lod: number, seed: number, hold = 1): Vec3[] {
  const samples: Vec3[] = [];
  const braidStrips = stripsWith('braid');
  const baseStrips = stripsWith('base', 'short');
  const segsPerLobe = [6, 4, 2, 2][lod];
  const cross: 2 | 3 = lod <= 1 ? 3 : 2;

  params.rows.forEach((row, ri) => {
    const rng = new Random(hash2(seed, 1000 + ri));
    const path = braidPath(row, params.tail);
    if (path.length < 2) return;
    const total = path[path.length - 1].arc;
    const scalpEnd = (path as PathSample[] & { scalpEnd?: number }).scalpEnd ?? total;
    // Braids start thin at the hairline, swell as hair is fed in, and taper along the tail.
    const widthAt = (arc: number) => row.width * (0.45 + 0.55 * smoothstep(0, 0.018, arc)) * (1 - 0.55 * smoothstep(scalpEnd * 0.75, total, arc));
    const k = 2 * Math.PI * params.frequency;
    const phase0 = rng.range(0, Math.PI * 2);

    // Strand centreline j at arc length a.
    const strandPoint = (j: number, a: number) => {
      const f = sampleAt(path, a);
      const b = widthAt(a);
      const h = b * params.thickness;
      const ph = k * a + phase0 + (2 * Math.PI * j) / 3;
      const lat = 0.27 * b * Math.sin(ph);
      const up = h * (0.35 + 0.32 * (1 + Math.sin(2 * ph)));
      return {
        p: [f.p[0] + f.w[0] * lat + f.n[0] * up, f.p[1] + f.w[1] * lat + f.n[1] * up, f.p[2] + f.w[2] * lat + f.n[2] * up] as Vec3,
        f,
        b,
      };
    };

    for (let a = 0; a <= total; a += 0.004) {
      const f = sampleAt(path, a);
      const h = widthAt(a) * params.thickness;
      samples.push([f.p[0] + f.n[0] * h, f.p[1] + f.n[1] * h, f.p[2] + f.n[2] * h]);
    }
    if (!builder) return;

    // A braid is woven to the scalp; its tail hangs free from where it leaves the head, and
    // gives way to gravity as a rope does (the same at every LOD).
    const STEP = 0.004;
    const line: number[] = [];
    for (let a = 0; a < total + STEP; a += STEP) line.push(...sampleAt(path, Math.min(total, a)).p);
    const swing = swingProfile(line, ropeHold(row.width * 0.5 * Math.max(0.5, params.thickness), hold), Math.floor(scalpEnd / STEP));
    // (Its three strands and what lies under them all ride on the braid's own line: it stays woven as it swings.)
    const swingOf = (a: number) => swingAt(swing, a / STEP);
    // (And it stays with the shoulders where it rests on them, when the head turns.)
    const rest = looseRest(shoulderRest(line, Math.floor(scalpEnd / STEP)), swing);
    const restOf = (a: number) => alongStrand(rest, a / STEP);

    // Under-layer along the path fills gaps between the strands and the scalp.
    {
      const strip = baseStrips[rng.int(baseStrips.length)];
      const rows: CardRow[] = [];
      const segs = Math.max(4, Math.round(total / [0.008, 0.012, 0.02, 0.03][lod]));
      for (let i = 0; i <= segs; i++) {
        const a = (total * i) / segs;
        const f = sampleAt(path, a);
        const b = widthAt(a);
        const lift = lod === 3 ? b * params.thickness * 0.7 : b * params.thickness * 0.25;
        const p: Vec3 = [f.p[0] + f.n[0] * lift, f.p[1] + f.n[1] * lift, f.p[2] + f.n[2] * lift];
        rows.push({
          p,
          t: norm(f.t), w: norm(f.w), n: norm(f.n), vn: norm(f.n),
          width: b * (lod === 3 ? 1 : 0.7),
          v: strip.v0 + (strip.v1 - strip.v0) * ((i % 2) === 0 ? 0.05 : 0.95),
          s: Math.min(1, a / total),
          swing: swingOf(a),
          spine: f.p,
          rest: restOf(a),
        });
      }
      builder.addCard(rows, cross, 0.35, lod === 3 ? braidStrips[0] : strip, rng.next(), 255);
    }
    if (lod === 3) return;

    // Woven strands, one card per lobe.
    const lobeLen = Math.PI / k;
    for (let j = 0; j < 3; j++) {
      const strip: StripRect = braidStrips[(ri + j) % braidStrips.length];
      // First lowest point of strand j: sin(2φ) = -1  →  φ = 3π/4 + mπ.
      let a0 = (3 * Math.PI / 4 - phase0 - (2 * Math.PI * j) / 3) / k;
      a0 -= Math.ceil(a0 / lobeLen) * lobeLen;
      for (let start = a0; start < total; start += lobeLen) {
        const rows: CardRow[] = [];
        for (let i = 0; i <= segsPerLobe; i++) {
          const a = Math.min(total, Math.max(0, start + (lobeLen * i) / segsPerLobe));
          const c = strandPoint(j, a);
          const ahead = strandPoint(j, Math.min(total, a + 0.0005)).p, behind = strandPoint(j, Math.max(0, a - 0.0005)).p;
          const t = norm([ahead[0] - behind[0], ahead[1] - behind[1], ahead[2] - behind[2]]);
          const w = crossN(c.f.n, t);
          const n = crossN(t, w);
          rows.push({
            p: c.p, t, w, n, vn: norm([c.f.n[0] + n[0], c.f.n[1] + n[1], c.f.n[2] + n[2]]),
            width: c.b * 0.52,
            v: strip.v0 + (strip.v1 - strip.v0) * (i / segsPerLobe),
            s: Math.min(1, a / total),
            swing: swingOf(a),
            spine: c.f.p,
            rest: restOf(a),
          });
        }
        if (rows[rows.length - 1].s - rows[0].s <= 1e-5) continue;
        builder.addCard(rows, cross, 0.38, strip, rng.next(), 255);
      }
    }

  });
  return samples;
}
