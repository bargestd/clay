/**
 * Block paving: individual laid blocks, in the road's own (arc length, lateral)
 * space.
 *
 * ## Why not a texture
 *
 * The obvious way to pave a footway is one long quad with a repeating texture.
 * It is also wrong, and visibly so: a ribbon's UVs stretch where the road turns,
 * so the blocks smear round every bend and shear at every width change. A real
 * footway is laid *from the kerb*, course by course, and the courses fan around
 * a curve.
 *
 * So blocks are generated as a grid in **(s, t)** — arc length along the road,
 * metres out from the back of the kerb — and each corner is mapped through the
 * frame at its own `s`. The consequences fall out for free:
 *
 *  - a block on a bend is a slightly curved quad, laid along the arc;
 *  - courses radiate along the road's normals, exactly as laid blocks do;
 *  - a bus bay that pushes the kerb outward carries its paving with it, because
 *    `t` is measured from the kerb and not from the world.
 *
 * ## Why a block is one quad
 *
 * Two triangles per block, with a **joint gap** rather than a joint mesh: each
 * block is inset by half the joint on all sides and the darker base strip
 * underneath shows through. That is one quad for the visual of block + mortar,
 * where drawing the mortar would have cost a second. Blocks are the single
 * biggest triangle consumer in this module, so the constant factor is the
 * design.
 *
 * Everything here is pure arithmetic on plain numbers plus one emitter that
 * appends to a {@link MeshBuilder}; no store, no React, no Three.js types
 * beyond the builder.
 */
import type { MeshBuilder } from './meshBuilder';
import { linearRgb } from './meshBuilder';
import type { BandStation } from './curbs';
import { bandPointAt, stationAt } from './curbs';
import type { FurnitureBudget } from '../furnitureLimits';
import { FurnitureLimitError } from '../furnitureLimits';

export const PAVING_BONDS = ['running', 'stack'] as const;

export type PavingBond = (typeof PAVING_BONDS)[number];

export interface PavingSpec {
  /** Block dimension along the road. */
  readonly blockLength: number;
  /** Block dimension across the footway. */
  readonly blockWidth: number;
  /** Gap between neighbouring blocks; the base colour reads through it. */
  readonly joint: number;
  readonly bond: PavingBond;
  /** Bedding / joint colour, drawn as a continuous strip under the blocks. */
  readonly baseColor: string;
  /** Blocks cycle through these, so a footway is not one flat grey. */
  readonly blockColors: readonly string[];
}

/**
 * 900 × 600 flags on a 30 mm joint — a real municipal footway size, and the
 * largest one that still reads as blocks.
 *
 * The size is a *budget* decision as much as a look: blocks are two triangles
 * each and dominate the network's triangle count, so halving both dimensions
 * quadruples the cost of every footway in the town. At this size a few
 * kilometres of two-sided street fits comfortably inside the block pool; at
 * 600 × 400 the same town saturates it and the last streets come out bare.
 */
export const DEFAULT_PAVING: PavingSpec = {
  blockLength: 0.9,
  blockWidth: 0.6,
  joint: 0.03,
  bond: 'running',
  baseColor: '#4d4b47',
  blockColors: ['#b8b4ac', '#c2bfb6', '#aeaaa2', '#bdb9b0'],
};

/** A laid block, in (arc length, metres from the kerb). */
export interface PavingBlock {
  readonly fromS: number;
  readonly toS: number;
  readonly fromT: number;
  readonly toT: number;
  /** Index into {@link PavingSpec.blockColors}. */
  readonly shade: number;
}

/**
 * Structural bounds on the grid itself.
 *
 * The budget already caps how many blocks are *emitted*; these cap how many
 * cells are *considered*, so a spec with a 1 µm block cannot make the loop spin
 * for a second before the budget stops it.
 */
const MAX_ROWS = 256;
const MAX_COLS = 2048;
/** A clipped block thinner than this is a sliver no one would lay. */
const MIN_BLOCK = 0.06;

/**
 * Deterministic shade for a cell.
 *
 * A hash rather than `Math.random` because a rebuild must reproduce the same
 * footway — otherwise every control-point nudge reshuffles the whole street and
 * the author sees noise instead of the change they made.
 */
const shadeFor = (row: number, col: number, count: number): number => {
  let hash = (row * 73_856_093) ^ (col * 19_349_663);
  hash = (hash ^ (hash >>> 13)) >>> 0;
  return count > 0 ? hash % count : 0;
};

/**
 * Lay out one band's blocks.
 *
 * Rows run outward from the kerb; within a row, blocks step along the road. In
 * `running` bond every other row is shifted half a block along, which is what
 * stops the joints lining up into visible seams down the footway.
 *
 * Blocks are clipped to `[0, length]` rather than dropped at the ends: a real
 * footway ends in cut blocks, and dropping them would leave a bare strip of
 * bedding at every junction.
 */
export const pavingBlocks = (
  length: number,
  width: number,
  spec: PavingSpec,
  budget: FurnitureBudget,
  what: string,
): PavingBlock[] => {
  if (!Number.isFinite(length) || !Number.isFinite(width)) {
    throw new FurnitureLimitError(what, `band size must be finite (${length} × ${width})`);
  }
  if (!(spec.blockLength > 0) || !(spec.blockWidth > 0)) {
    throw new FurnitureLimitError(
      what,
      `block size must be positive (${spec.blockLength} × ${spec.blockWidth})`,
    );
  }
  if (length <= 0 || width <= 0) return [];

  const joint = Math.max(0, spec.joint);
  const pitchAlong = spec.blockLength + joint;
  const pitchAcross = spec.blockWidth + joint;
  const rows = Math.min(MAX_ROWS, Math.ceil(width / pitchAcross));
  // One extra column: a running-bond row starts half a block behind zero, so it
  // needs one more cell to reach the far end.
  const cols = Math.min(MAX_COLS, Math.ceil(length / pitchAlong) + 1);
  const allowed = budget.take('blocks', rows * cols, what);
  if (allowed === 0) return [];

  const out: PavingBlock[] = [];
  const shades = spec.blockColors.length;
  for (let row = 0; row < rows; row += 1) {
    const t0 = row * pitchAcross;
    const fromT = t0 + joint / 2;
    const toT = Math.min(width, t0 + spec.blockWidth + joint / 2);
    if (toT - fromT < MIN_BLOCK) continue;
    const shift = spec.bond === 'running' && row % 2 === 1 ? -pitchAlong / 2 : 0;
    for (let col = 0; col < cols; col += 1) {
      // Returning (not breaking) the moment the budget is spent is what makes
      // the nested loop terminate on a pathological spec.
      if (out.length >= allowed) return out;
      const s0 = shift + col * pitchAlong;
      const fromS = Math.max(0, s0 + joint / 2);
      const toS = Math.min(length, s0 + spec.blockLength + joint / 2);
      if (toS - fromS < MIN_BLOCK) continue;
      out.push({ fromS, toS, fromT, toT, shade: shadeFor(row, col, shades) });
    }
  }
  return out;
};

/**
 * The continuous bedding strip a band's blocks are laid on.
 *
 * Drawn first and at the band's own height, so the joints between blocks are
 * this colour rather than a hole through to the terrain.
 */
export const emitPavedBase = (
  builder: MeshBuilder,
  stations: readonly BandStation[],
  outward: 1 | -1,
  topWidth: number,
  color: string,
): void => {
  if (stations.length < 2) return;
  const rgb = linearRgb(color);
  let prevInner = -1;
  let prevOuter = -1;
  for (const station of stations) {
    const inner = bandPointAt(station, outward, topWidth, 0);
    const outer = bandPointAt(station, outward, topWidth, station.pavedWidth);
    const a = builder.pushVertex(inner.x, inner.y, inner.z, rgb);
    const b = builder.pushVertex(outer.x, outer.y, outer.z, rgb);
    if (prevInner >= 0) {
      if (outward > 0) builder.pushQuad(prevInner, prevOuter, b, a);
      else builder.pushQuad(a, b, prevOuter, prevInner);
    }
    prevInner = a;
    prevOuter = b;
  }
};

/** Blocks are lifted clear of the bedding so the two do not z-fight. */
export const BLOCK_LIFT = 0.008;

/**
 * Draw the blocks.
 *
 * Each corner is resolved through the station at its **own** arc length, which
 * is what makes the course follow the curve instead of chording across it. A
 * block whose row has run past the local paved width — the narrow end of a bus
 * bay taper, say — is skipped rather than drawn hanging over the kerb.
 */
export const emitPavingBlocks = (
  builder: MeshBuilder,
  stations: readonly BandStation[],
  blocks: readonly PavingBlock[],
  outward: 1 | -1,
  topWidth: number,
  spec: PavingSpec,
): void => {
  if (stations.length < 2) return;
  const palette = spec.blockColors.map((color) => linearRgb(color));
  if (palette.length === 0) return;
  for (const block of blocks) {
    const head = stationAt(stations, block.fromS);
    const tail = stationAt(stations, block.toS);
    // A tapered band narrows along its length; the block only exists where both
    // of its ends still have footway under them.
    if (block.toT > Math.min(head.pavedWidth, tail.pavedWidth) + 1e-6) continue;
    const rgb = palette[block.shade % palette.length];
    const corners = [
      bandPointAt(head, outward, topWidth, block.fromT),
      bandPointAt(head, outward, topWidth, block.toT),
      bandPointAt(tail, outward, topWidth, block.toT),
      bandPointAt(tail, outward, topWidth, block.fromT),
    ];
    const ring = corners.map((corner) =>
      builder.pushVertex(corner.x, corner.y + BLOCK_LIFT, corner.z, rgb),
    );
    // Same winding rule as every other band: mirroring the section across the
    // road mirrors its faces too.
    if (outward > 0) builder.pushQuad(ring[0], ring[1], ring[2], ring[3]);
    else builder.pushQuad(ring[3], ring[2], ring[1], ring[0]);
  }
};
