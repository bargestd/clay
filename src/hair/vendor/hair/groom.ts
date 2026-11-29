import { hairCollisionSdf } from '../head/headSdf';
import { collisionNormal, resample, type Guide } from './guides';
import type { Vec3 } from './style';

/**
 * Grooming: edits applied to a style's grown guide strands before cards are built.
 *
 * Edits are data, an ordered list of operations, so they can be undone, saved, mirrored
 * and replayed on a regenerated head of hair. Brush operations are spatial (a brush in
 * world space), so they still apply sensibly after the hairline or ears move; card
 * operations find their card by its root position and layer.
 */

export type BrushTool = 'comb' | 'lift' | 'length' | 'smooth' | 'clump' | 'width' | 'erase';

export interface BrushOp {
  kind: 'brush';
  /** Unique, increasing; ops of one pointer stroke share a stroke number (undo unit). */
  id: number;
  stroke: number;
  tool: BrushTool;
  /** Brush centre, on the hair surface (m). */
  c: Vec3;
  /** Unit view direction: the brush reaches `depth` metres along it, through the hair. */
  a: Vec3;
  r: number;
  depth: number;
  /** Signed strength: comb 0..1; lift/length/width/clump −1..1 (negative = flatten, trim, thin, spread); erase ±1 (−1 restores). */
  s: number;
  /** Comb: how far the brush moved (m). */
  d?: Vec3;
}

export interface CardOp {
  kind: 'card';
  id: number;
  stroke: number;
  /** Identifies the card: its root on the scalp and its layer (253 = locs). */
  root: Vec3;
  layer: number;
  /** New strand shape, xyz per point from root to tip (resampled onto the card). */
  points?: number[];
  /** Width multiplier, roll about the strand (radians), length as a fraction of the grown length. */
  width?: number;
  roll?: number;
  length?: number;
  hidden?: boolean;
}

/** A line shaved into the hair. It changes what grows (and the scalp), so it travels with the style's settings. */
export interface RazorOp {
  kind: 'razor';
  id: number;
  stroke: number;
  /** Points on the scalp, xyz per point. */
  points: number[];
  /** Width of the line (m). */
  width: number;
}

export type GroomOp = BrushOp | CardOp | RazorOp;

/** The razor lines among a list of edits, as style settings take them. */
export function razorCuts(ops: readonly GroomOp[]): Array<{ points: number[]; width: number }> {
  const out: Array<{ points: number[]; width: number }> = [];
  for (const op of ops) if (op.kind === 'razor') out.push({ points: op.points, width: op.width });
  return out;
}

const sdf = hairCollisionSdf;
const tmpN: Vec3 = [0, 0, 0];

export function mirrorOp<T extends GroomOp>(op: T, id: number): T {
  const m = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
  if (op.kind === 'brush') return { ...op, id, c: m(op.c), a: m(op.a), d: op.d ? m(op.d) : undefined };
  const points = op.points?.map((v, i) => (i % 3 === 0 ? -v : v));
  if (op.kind === 'razor') return { ...op, id, points: points! };
  return { ...op, id, root: m(op.root), points };
}

/** Brush falloff at a point: (1 − (d/r)²)² inside a capsule from c − a·r to c + a·depth. */
function brushWeight(op: BrushOp, x: number, y: number, z: number): number {
  const px = x - op.c[0], py = y - op.c[1], pz = z - op.c[2];
  const t = Math.max(-op.r, Math.min(op.depth, px * op.a[0] + py * op.a[1] + pz * op.a[2]));
  const qx = px - op.a[0] * t, qy = py - op.a[1] * t, qz = pz - op.a[2] * t;
  const u = (qx * qx + qy * qy + qz * qz) / (op.r * op.r);
  if (u >= 1) return 0;
  return (1 - u) * (1 - u);
}

/** Bounding spheres of guides, recomputed after a guide changes. */
const bounds = new WeakMap<Guide, [number, number, number, number]>();
function guideBounds(g: Guide) {
  let b = bounds.get(g);
  if (!b) {
    const p = g.points, n = p.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < n; i++) {
      cx += p[i * 3];
      cy += p[i * 3 + 1];
      cz += p[i * 3 + 2];
    }
    cx /= n;
    cy /= n;
    cz /= n;
    let r = 0;
    for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(p[i * 3] - cx, p[i * 3 + 1] - cy, p[i * 3 + 2] - cz));
    bounds.set(g, (b = [cx, cy, cz, r]));
  }
  return b;
}

function touches(op: BrushOp, g: Guide): boolean {
  const [cx, cy, cz, r] = guideBounds(g);
  const px = cx - op.c[0], py = cy - op.c[1], pz = cz - op.c[2];
  const t = Math.max(-op.r, Math.min(op.depth, px * op.a[0] + py * op.a[1] + pz * op.a[2]));
  const d = Math.hypot(px - op.a[0] * t, py - op.a[1] * t, pz - op.a[2] * t);
  return d < op.r + r;
}

/** Root-pinned weight along the strand: roots stay planted, the rest follows the brush. */
const ramp = (s: number) => {
  const t = Math.min(1, s / 0.3);
  return t * t * (3 - 2 * t);
};

/**
 * Restore even segment lengths from the root outwards (follow-the-leader), keep the
 * strand above its layer and out of the head, and recompute the head normals the
 * cards are oriented by.
 */
export function settleGuide(g: Guide) {
  const p = g.points, n = p.length / 3;
  const seg = g.length / (n - 1);
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 1; k < n; k++) {
      let dx = p[k * 3] - p[k * 3 - 3], dy = p[k * 3 + 1] - p[k * 3 - 2], dz = p[k * 3 + 2] - p[k * 3 - 1];
      const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l;
      dy /= l;
      dz /= l;
      p[k * 3] = p[k * 3 - 3] + dx * seg;
      p[k * 3 + 1] = p[k * 3 - 2] + dy * seg;
      p[k * 3 + 2] = p[k * 3 - 1] + dz * seg;
      const minH = g.rootHeight * (1 - 0.35 * (k / (n - 1))) + 0.0006;
      const h = sdf(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
      if (h < minH) {
        collisionNormal(p[k * 3], p[k * 3 + 1], p[k * 3 + 2], tmpN);
        p[k * 3] += tmpN[0] * (minH - h);
        p[k * 3 + 1] += tmpN[1] * (minH - h);
        p[k * 3 + 2] += tmpN[2] * (minH - h);
      }
    }
  }
  for (let k = 0; k < n; k++) {
    collisionNormal(p[k * 3], p[k * 3 + 1], p[k * 3 + 2], tmpN);
    g.normals.set(tmpN, k * 3);
  }
  bounds.delete(g);
}

/** Replace a guide's polyline (any point count), keeping its own point count. */
function reshape(g: Guide, pts: Float32Array) {
  const segments = g.points.length / 3 - 1;
  // Normals are recomputed by settleGuide; resample only needs placeholders.
  const r = resample(pts, new Float32Array(pts.length).fill(1), segments);
  g.points = r.points;
  g.normals = r.normals;
  g.length = r.length;
  settleGuide(g);
}

/** Trim or extend a strand to a new length (extensions continue along the tip). */
export function setGuideLength(g: Guide, length: number) {
  const L = Math.max(0.005, Math.min(0.6, length));
  const p = g.points, n = p.length / 3;
  if (Math.abs(L - g.length) < 1e-6) return;
  let pts: Float32Array;
  if (L < g.length) {
    const out: number[] = [p[0], p[1], p[2]];
    let acc = 0;
    for (let k = 1; k < n; k++) {
      const sl = Math.hypot(p[k * 3] - p[k * 3 - 3], p[k * 3 + 1] - p[k * 3 - 2], p[k * 3 + 2] - p[k * 3 - 1]);
      if (acc + sl >= L) {
        const t = (L - acc) / (sl || 1);
        for (let a = 0; a < 3; a++) out.push(p[k * 3 - 3 + a] + (p[k * 3 + a] - p[k * 3 - 3 + a]) * t);
        break;
      }
      acc += sl;
      out.push(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
    }
    pts = new Float32Array(out);
  } else {
    const dx = p[n * 3 - 3] - p[n * 3 - 6], dy = p[n * 3 - 2] - p[n * 3 - 5], dz = p[n * 3 - 1] - p[n * 3 - 4];
    const l = Math.hypot(dx, dy, dz) || 1, e = L - g.length;
    pts = new Float32Array(p.length + 3);
    pts.set(p);
    pts.set([p[n * 3 - 3] + (dx / l) * e, p[n * 3 - 2] + (dy / l) * e, p[n * 3 - 1] + (dz / l) * e], p.length);
  }
  reshape(g, pts);
}

function findCard(guides: Guide[], op: CardOp): Guide | null {
  let best: Guide | null = null, bestD = 0.0015;
  for (const g of guides) {
    if (g.layer !== op.layer) continue;
    const d = Math.hypot(g.root.x - op.root[0], g.root.y - op.root[1], g.root.z - op.root[2]);
    if (d < bestD) [best, bestD] = [g, d];
  }
  return best;
}

/** Point on a guide at parameter s (0 = root, 1 = tip). */
function pointAt(g: Guide, s: number, out: Vec3): Vec3 {
  const p = g.points, n = p.length / 3;
  const f = Math.min(n - 1, Math.max(0, s * (n - 1)));
  const i = Math.min(n - 2, Math.floor(f)), t = f - i;
  for (let a = 0; a < 3; a++) out[a] = p[i * 3 + a] + (p[i * 3 + 3 + a] - p[i * 3 + a]) * t;
  return out;
}

function applyBrush(guides: Guide[], op: BrushOp) {
  const hits: { g: Guide; w: Float32Array; max: number }[] = [];
  for (const g of guides) {
    if (g.hidden && !(op.tool === 'erase' && op.s < 0)) continue;
    if (!touches(op, g)) continue;
    const n = g.points.length / 3;
    const w = new Float32Array(n);
    let max = 0;
    for (let k = 0; k < n; k++) {
      w[k] = brushWeight(op, g.points[k * 3], g.points[k * 3 + 1], g.points[k * 3 + 2]);
      max = Math.max(max, w[k]);
    }
    if (max > 0) hits.push({ g, w, max });
  }
  if (op.tool === 'clump') {
    // Pull every strand towards the hit strands' weighted centre line (or push away).
    const S = 12;
    const centre = new Float32Array((S + 1) * 3);
    let total = 0;
    const q: Vec3 = [0, 0, 0];
    for (const { g, max } of hits) {
      for (let i = 0; i <= S; i++) {
        pointAt(g, i / S, q);
        for (let a = 0; a < 3; a++) centre[i * 3 + a] += q[a] * max;
      }
      total += max;
    }
    if (total <= 0) return;
    for (let i = 0; i < centre.length; i++) centre[i] /= total;
    for (const { g, w } of hits) {
      const p = g.points, n = p.length / 3;
      for (let k = 1; k < n; k++) {
        const s = k / (n - 1), f = Math.min(S, s * S), i = Math.min(S - 1, Math.floor(f)), t = f - i;
        const k3 = op.s * 0.35 * w[k] * ramp(s);
        for (let a = 0; a < 3; a++) {
          const c = centre[i * 3 + a] + (centre[i * 3 + 3 + a] - centre[i * 3 + a]) * t;
          p[k * 3 + a] += (c - p[k * 3 + a]) * k3;
        }
      }
      settleGuide(g);
    }
    return;
  }
  for (const { g, w, max } of hits) {
    const p = g.points, nr = g.normals, n = p.length / 3;
    switch (op.tool) {
      case 'comb': {
        const d = op.d ?? [0, 0, 0];
        for (let k = 1; k < n; k++) {
          const f = w[k] * ramp(k / (n - 1)) * op.s;
          p[k * 3] += d[0] * f;
          p[k * 3 + 1] += d[1] * f;
          p[k * 3 + 2] += d[2] * f;
        }
        settleGuide(g);
        break;
      }
      case 'lift': {
        for (let k = 1; k < n; k++) {
          const f = w[k] * ramp(k / (n - 1)) * op.s * 0.004;
          p[k * 3] += nr[k * 3] * f;
          p[k * 3 + 1] += nr[k * 3 + 1] * f;
          p[k * 3 + 2] += nr[k * 3 + 2] * f;
        }
        settleGuide(g);
        break;
      }
      case 'smooth': {
        for (let it = 0; it < 3; it++) {
          for (let k = 1; k < n - 1; k++) {
            const f = w[k] * Math.abs(op.s) * 0.5;
            for (let a = 0; a < 3; a++) p[k * 3 + a] += ((p[k * 3 - 3 + a] + p[k * 3 + 3 + a]) * 0.5 - p[k * 3 + a]) * f;
          }
        }
        settleGuide(g);
        break;
      }
      case 'length':
        setGuideLength(g, g.length * (1 + op.s * 0.12 * max));
        break;
      case 'width':
        g.widthScale = Math.max(0.2, Math.min(4, (g.widthScale ?? 1) * Math.exp(op.s * 0.25 * max)));
        break;
      case 'erase':
        if (w[0] > 0.05) g.hidden = op.s > 0;
        break;
    }
  }
}

function applyCard(guides: Guide[], op: CardOp) {
  const g = findCard(guides, op);
  if (!g) return;
  if (op.points && op.points.length >= 6) reshape(g, new Float32Array(op.points));
  if (op.length !== undefined) setGuideLength(g, g.baseLength * op.length);
  if (op.width !== undefined) g.widthScale = op.width;
  if (op.roll !== undefined) g.roll = op.roll;
  if (op.hidden !== undefined) g.hidden = op.hidden;
}

/** Apply edits in order. Guides are modified in place. */
export function applyGroom(guides: Guide[], ops: readonly GroomOp[]) {
  for (const op of ops) {
    if (op.kind === 'brush') applyBrush(guides, op);
    else if (op.kind === 'card') applyCard(guides, op);
    // Razor lines act through the style (nothing grows in them), not on grown guides.
  }
}

export function cloneGuide(g: Guide): Guide {
  return { ...g, points: g.points.slice(), normals: g.normals.slice() };
}

/** Flat copy of guide polylines for picking and drawing on the main thread. */
export interface GuideLines {
  points: Float32Array;
  /** Point offset of each guide; guide i spans points offsets[i] .. offsets[i + 1]. */
  offsets: Uint32Array;
  layers: Uint8Array;
  hidden: Uint8Array;
  /** Coarsest LOD that draws each guide. */
  lods: Uint8Array;
  /** Root on the scalp, xyz per guide (identifies a card for card edits). */
  roots: Float32Array;
  /** Grown length, per guide (card length edits are relative to it). */
  baseLengths: Float32Array;
  widths: Float32Array;
  rolls: Float32Array;
}

export function guideLines(guides: Guide[]): GuideLines {
  let total = 0;
  for (const g of guides) total += g.points.length / 3;
  const out: GuideLines = {
    points: new Float32Array(total * 3),
    offsets: new Uint32Array(guides.length + 1),
    layers: new Uint8Array(guides.length),
    hidden: new Uint8Array(guides.length),
    lods: new Uint8Array(guides.length),
    roots: new Float32Array(guides.length * 3),
    baseLengths: new Float32Array(guides.length),
    widths: new Float32Array(guides.length),
    rolls: new Float32Array(guides.length),
  };
  let o = 0;
  guides.forEach((g, i) => {
    out.offsets[i] = o;
    out.points.set(g.points, o * 3);
    o += g.points.length / 3;
    out.layers[i] = g.layer;
    out.hidden[i] = g.hidden ? 1 : 0;
    out.lods[i] = g.lod;
    out.roots.set([g.root.x, g.root.y, g.root.z], i * 3);
    out.baseLengths[i] = g.baseLength;
    out.widths[i] = g.widthScale ?? 1;
    out.rolls[i] = g.roll ?? 0;
  });
  out.offsets[guides.length] = o;
  return out;
}
