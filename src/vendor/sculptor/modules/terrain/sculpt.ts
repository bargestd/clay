/** Brush kernels operating directly on a Heightfield in world space. */
import { Heightfield } from '@sculptor/math/heightfield';
import { Noise2D } from '@sculptor/math/noise';
import type { BrushSettings, ToolId } from '@sculptor/core/types';
import { smoothstep } from '@sculptor/math/prng';

const noise = new Noise2D(99);

export type SculptTool = Extract<ToolId, `sculpt.${string}`>;

/**
 * Widest brush, in **world units** — so a hillside goes down in a couple of
 * strokes instead of thirty.
 *
 * Safe at any grid size: `cellsUnderBrush` clamps its loop bounds to the
 * heightfield's own resolution, so an oversized radius costs at most one pass
 * over the whole lattice, never an unbounded one.
 *
 * Worth knowing that this is an absolute distance, not a fraction of the world:
 * on the default 512-unit scene 1000 covers everything, while on a 92 km world
 * (node spacing ~359 m) it spans roughly three grid nodes.
 */
export const SCULPT_RADIUS_MAX = 1000;

/** Track shaping for the radius slider — see `ui/sliderCurve.ts`. */
export const SCULPT_RADIUS_CURVE = 3;

interface Cell {
  ix: number;
  iz: number;
  w: number; // falloff weight 0..1
}

/**
 * Accra Flight (Kobina, 17 Oct 2026: "when falloff (which I assume is equivalent to feather) is 0, I expect a raise or
 * lower to have sharp edges, but they slope"): a brush's falloff is its feather, as `BrushSettings` says ("1 = soft"):
 * the share of the radius over which it fades out, 0 a sharp edge, 1 fading all the way from the middle. Clay's kernel
 * had it the other way round (`1 - smoothstep(falloff, 1, d / r)`: 0 faded from the middle and 1 was the sharp edge).
 * An edge is no sharper than the lattice it is made on, so a fade narrower than one `cell` is made one cell wide,
 * linear (the share of a cell the brush covers) and about where the fade would be: a sharp brush's circle is round
 * rather than a staircase of whole cells, and a brush smaller than a cell still has its middle point at full weight.
 * The weight at distance `d` from the brush's middle (0 from `featherReach` out).
 */
export function featherWeight(d: number, r: number, feather: number, cell: number): number {
  const f = Math.min(1, Math.max(0, feather)), inner = r * (1 - f);
  if (r - inner >= cell) return d <= inner ? 1 : d >= r ? 0 : 1 - smoothstep(inner, r, d);
  const a = Math.max(0, (inner + r) / 2 - cell / 2);
  return Math.min(1, Math.max(0, (a + cell - d) / cell));
}

/** Accra Flight: how far a brush reaches with its feather on a lattice of `cell` (a sharp one half a cell past its radius) */
export function featherReach(r: number, feather: number, cell: number): number {
  const f = Math.min(1, Math.max(0, feather));
  return r * f >= cell ? r : Math.max(0, r * (1 - f / 2) - cell / 2) + cell;
}

/** Collect affected grid cells under the brush + their falloff weight. */
function cellsUnderBrush(hf: Heightfield, wx: number, wz: number, b: BrushSettings): Cell[] {
  const half = hf.size / 2;
  const cellSize = hf.size / (hf.resolution - 1);
  // Accra Flight: the feather's reach and weight (featherWeight, above)
  const r = featherReach(b.radius, b.falloff, cellSize);
  const minX = Math.max(0, Math.floor((wx - r + half) / cellSize));
  const maxX = Math.min(hf.resolution - 1, Math.ceil((wx + r + half) / cellSize));
  const minZ = Math.max(0, Math.floor((wz - r + half) / cellSize));
  const maxZ = Math.min(hf.resolution - 1, Math.ceil((wz + r + half) / cellSize));
  const cells: Cell[] = [];
  for (let iz = minZ; iz <= maxZ; iz++) {
    for (let ix = minX; ix <= maxX; ix++) {
      const cwx = ix * cellSize - half;
      const cwz = iz * cellSize - half;
      const d = Math.hypot(cwx - wx, cwz - wz);
      if (d > r) continue;
      const w = featherWeight(d, b.radius, b.falloff, cellSize);
      if (w > 0) cells.push({ ix, iz, w });
    }
  }
  return cells;
}

/**
 * Run one brush stamp.
 *
 * `sign` is the Alt-inversion channel (see `sculptModifiers.ts`): −1 runs the
 * kernel backwards where that means something, and is ignored by the two tools
 * that have no meaningful inverse (`flatten`, and `applyErosion` below). Alt
 * swaps raise↔lower by passing the *other tool* rather than a sign, so the two
 * paths stay bit-identical instead of merely equivalent.
 */
export function applySculpt(
  hf: Heightfield,
  tool: SculptTool,
  wx: number,
  wz: number,
  brush: BrushSettings,
  sign: 1 | -1 = 1,
  level?: number,
  only?: 'up' | 'down' | null,
) {
  const cells = cellsUnderBrush(hf, wx, wz, brush);
  if (cells.length === 0) return;
  const s = brush.strength;

  switch (tool) {
    case 'sculpt.raise':
    case 'sculpt.lower': {
      const dir = tool === 'sculpt.raise' ? 1 : -1;
      for (const c of cells) {
        hf.data[hf.idx(c.ix, c.iz)] += dir * sign * s * c.w;
      }
      break;
    }
    case 'sculpt.flatten': {
      // No `sign`: pushing *away* from the target level has no fixed point, so a
      // held brush would grow the deviation exponentially. See SCULPT_ALT_INVERSE.
      // Accra Flight (Kobina, 16 Oct 2026: "it seems to be lifting"): the level is the one the stroke began at
      // (`level`, held for the whole stroke by src/gen/place/strokes.ts), not the ground under each stamp, which pulled
      // the ground round a rise up to the rise; and a stamp moves a point at most all the way to it (at a strength
      // over 1 it overshot, over 2 it grew without end)
      // (and with `only`, Shift's 'up' or Alt's 'down', a point only comes up to the level or down to it)
      const target = level ?? hf.sampleWorld(wx, wz);
      for (const c of cells) {
        const i = hf.idx(c.ix, c.iz);
        const d = (target - hf.data[i]) * Math.min(1, s * c.w);
        if ((only === 'up' && d < 0) || (only === 'down' && d > 0)) continue;
        hf.data[i] += d;
      }
      break;
    }
    case 'sculpt.smooth': {
      for (const c of cells) {
        let sum = 0;
        let n = 0;
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            sum += hf.get(c.ix + dx, c.iz + dz);
            n++;
          }
        const avg = sum / n;
        const i = hf.idx(c.ix, c.iz);
        // Clamped to [0, 1]: at a factor above 1 the node overshoots the mean
        // and the brush oscillates instead of settling — and the sharpen
        // direction (sign −1) diverges outright. One fence serves both.
        const k = Math.min(1, Math.max(0, s * c.w));
        hf.data[i] += sign * (avg - hf.data[i]) * k;
      }
      break;
    }
    case 'sculpt.noise': {
      const cellSize = hf.size / (hf.resolution - 1);
      for (const c of cells) {
        // Deterministic in the *node index*, which is what lets sign −1 remove
        // exactly the bumps a previous pass at the same settings added.
        const n = noise.fbm(c.ix * cellSize * 0.05, c.iz * cellSize * 0.05, 4);
        hf.data[hf.idx(c.ix, c.iz)] += n * s * 2 * c.w * sign;
      }
      break;
    }
  }
}

/**
 * Hydraulic-ish erosion smoothing pass — drags material downhill.
 *
 * Takes no `sign`: reversing it would pump material *uphill* into the node that
 * is already highest, which spikes the field rather than depositing sediment.
 * Deposition is a different algorithm, not this one negated.
 */
export function applyErosion(hf: Heightfield, wx: number, wz: number, brush: BrushSettings) {
  const cells = cellsUnderBrush(hf, wx, wz, brush);
  for (const c of cells) {
    const h = hf.get(c.ix, c.iz);
    let lowest = h;
    let li = -1;
    let lj = -1;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const nh = hf.get(c.ix + dx, c.iz + dz);
        if (nh < lowest) {
          lowest = nh;
          li = c.ix + dx;
          lj = c.iz + dz;
        }
      }
    if (li >= 0) {
      const move = (h - lowest) * 0.25 * brush.strength * c.w;
      hf.data[hf.idx(c.ix, c.iz)] -= move;
      hf.data[hf.idx(li, lj)] += move;
    }
  }
}
