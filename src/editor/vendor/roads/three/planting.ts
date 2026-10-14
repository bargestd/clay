/**
 * Roadside planting: street trees, shrubs and hedges laid out along the network.
 *
 * Like every other piece of furniture in this module, a plant is stored as
 * **(edge, arc length, lateral offset)** and never as a world position. Move a
 * control point and the whole avenue slides along with the road, because the
 * only thing that was ever recorded is "every 12 m, 0.8 m behind the footway".
 *
 * Three shapes, and they are genuinely different geometry problems:
 *
 *  - **trees and shrubs** are discrete objects at a spacing — instanced, one
 *    draw call per species however many there are;
 *  - **a hedge** is continuous. Instancing short segments along a curve leaves
 *    gaps on the outside of every bend and overlaps on the inside, so a hedge
 *    is emitted as a swept solid instead (see {@link hedgeRuns}), which follows
 *    the curvature exactly and costs no extra draw call because it lands in the
 *    shared surface buffer.
 *
 * Jitter is hashed from the placement's own identity rather than drawn from
 * `Math.random`, so a rebuild reproduces the same street. A randomised avenue
 * that reshuffles on every edit makes it impossible to see what an edit did.
 *
 * Pure arithmetic: no store, no Three.js.
 */
import type { SideMode } from './pavedAreas';
import { sidesOf } from './pavedAreas';
import type { FurnitureBudget } from '../furnitureLimits';
import { stepsAcross } from '../furnitureLimits';

export const PLANT_SPECIES = ['none', 'streetTree', 'ornamental', 'conifer', 'shrub', 'hedge'] as const;

export type PlantSpecies = (typeof PLANT_SPECIES)[number];

export const PLANT_SPECIES_LABELS: Readonly<Record<PlantSpecies, string>> = {
  none: 'None',
  streetTree: 'Street trees',
  ornamental: 'Ornamental trees',
  conifer: 'Conifers',
  shrub: 'Shrubs',
  hedge: 'Hedge',
};

export const isPlantSpecies = (value: unknown): value is PlantSpecies =>
  typeof value === 'string' && (PLANT_SPECIES as readonly string[]).includes(value);

export interface PlantingConfig {
  readonly species: PlantSpecies;
  readonly sides: SideMode;
  /** Distance between plants along the road; hedges ignore it. */
  readonly spacing: number;
  /** Distance beyond the outer paved edge (or the kerb, if there is no footway). */
  readonly offset: number;
  readonly scale: number;
  /** `0` = a perfect avenue, `1` = a metre of slop in both position and size. */
  readonly jitter: number;
}

export const DEFAULT_PLANTING: PlantingConfig = {
  species: 'none',
  sides: 'both',
  spacing: 12,
  offset: 0.9,
  scale: 1,
  jitter: 0.35,
};

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

export const readPlantingConfig = (raw: Readonly<Record<string, unknown>>): PlantingConfig => ({
  species: isPlantSpecies(raw.species) ? raw.species : DEFAULT_PLANTING.species,
  sides: raw.sides === 'none' || raw.sides === 'left' || raw.sides === 'right' || raw.sides === 'both'
    ? raw.sides
    : DEFAULT_PLANTING.sides,
  spacing: Math.max(2, finite(raw.spacing, DEFAULT_PLANTING.spacing)),
  offset: Math.max(0, finite(raw.offset, DEFAULT_PLANTING.offset)),
  scale: Math.max(0.2, finite(raw.scale, DEFAULT_PLANTING.scale)),
  jitter: Math.min(1, Math.max(0, finite(raw.jitter, DEFAULT_PLANTING.jitter))),
});

export interface PlantPlacement {
  readonly edgeId: string;
  readonly species: PlantSpecies;
  readonly s: number;
  readonly lateral: number;
  readonly side: -1 | 1;
  readonly scale: number;
  readonly rotationY: number;
}

/** An arc-length range a plant may not occupy — a bus bay, a crossing. */
export interface KeepOut {
  readonly fromS: number;
  readonly toS: number;
  readonly side: -1 | 1 | 0;
}

const blocked = (s: number, side: -1 | 1, keepOut: readonly KeepOut[]): boolean => {
  for (const range of keepOut) {
    if (range.side !== 0 && range.side !== side) continue;
    if (s >= range.fromS && s <= range.toS) return true;
  }
  return false;
};

/** 32-bit string hash; stable across runs, unlike anything seeded from time. */
const hashString = (value: string): number => {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
};

/** Deterministic `[0, 1)` from an identity triple. */
const noise = (edgeId: string, index: number, side: number, salt: number): number => {
  const hash = hashString(`${edgeId}|${index}|${side}|${salt}`);
  return (hash % 100_000) / 100_000;
};

export interface PlantingOptions {
  readonly edgeId: string;
  /** Drawn length of the edge — already clear of its junction pads. */
  readonly length: number;
  readonly config: PlantingConfig;
  /** Signed lateral the plant stands at, per side. */
  readonly lateralFor: (side: -1 | 1) => number;
  readonly keepOut: readonly KeepOut[];
  readonly budget: FurnitureBudget;
}

/** Extra clearance kept at each end so a tree never stands in a junction pad. */
export const PLANT_END_CLEARANCE = 3;

/**
 * Trees and shrubs along one edge.
 *
 * Positions are struck at a fixed pitch and then jittered, rather than being
 * accumulated by walking a random step: an accumulated walk drifts, so the last
 * tree on a long street ends up wherever the rounding took it, and the whole
 * avenue shifts when a single earlier gap changes.
 */
export const plantPlacements = (options: PlantingOptions): PlantPlacement[] => {
  const { edgeId, length, config, lateralFor, keepOut, budget } = options;
  const species = config.species;
  if (species === 'none' || species === 'hedge') return [];
  const sides = sidesOf(config.sides);
  if (sides.length === 0) return [];
  const usable = length - PLANT_END_CLEARANCE * 2;
  if (!(usable > 0)) return [];

  const out: PlantPlacement[] = [];
  for (const side of sides) {
    const what = `planting on ${edgeId} (${side < 0 ? 'left' : 'right'})`;
    const count = stepsAcross(usable, config.spacing, 'plants', what, budget);
    const lateral = lateralFor(side);
    for (let index = 0; index <= count; index += 1) {
      const nominal = PLANT_END_CLEARANCE + index * config.spacing;
      if (nominal > length - PLANT_END_CLEARANCE) break;
      const slide = (noise(edgeId, index, side, 1) - 0.5) * config.jitter * config.spacing * 0.4;
      const s = Math.min(length - PLANT_END_CLEARANCE, Math.max(PLANT_END_CLEARANCE, nominal + slide));
      if (blocked(s, side, keepOut)) continue;
      const sizeNoise = 1 + (noise(edgeId, index, side, 2) - 0.5) * config.jitter * 0.5;
      out.push({
        edgeId,
        species,
        s,
        lateral: lateral + (noise(edgeId, index, side, 3) - 0.5) * config.jitter * 0.5,
        side,
        scale: Math.max(0.2, config.scale * sizeNoise),
        rotationY: noise(edgeId, index, side, 4) * Math.PI * 2,
      });
    }
  }
  return out;
};

export interface HedgeRun {
  readonly edgeId: string;
  readonly side: -1 | 1;
  readonly fromS: number;
  readonly toS: number;
  readonly lateral: number;
}

/**
 * Continuous hedge runs, split around anything they must not cross.
 *
 * A hedge across a bus bay would wall the stop off, and one through a junction
 * pad would block the sightline the pad exists to give — so the keep-out ranges
 * cut the run rather than being ignored.
 */
export const hedgeRuns = (options: PlantingOptions): HedgeRun[] => {
  const { edgeId, length, config, lateralFor, keepOut } = options;
  if (config.species !== 'hedge') return [];
  const usable = length - PLANT_END_CLEARANCE * 2;
  if (!(usable > 0)) return [];
  const out: HedgeRun[] = [];
  for (const side of sidesOf(config.sides)) {
    const lateral = lateralFor(side);
    const cuts = keepOut
      .filter((range) => range.side === 0 || range.side === side)
      .map((range) => ({ fromS: range.fromS, toS: range.toS }))
      .sort((a, b) => a.fromS - b.fromS);
    let cursor = PLANT_END_CLEARANCE;
    const end = length - PLANT_END_CLEARANCE;
    for (const cut of cuts) {
      if (cut.toS <= cursor) continue;
      if (cut.fromS >= end) break;
      if (cut.fromS - cursor > 1) out.push({ edgeId, side, fromS: cursor, toS: cut.fromS, lateral });
      cursor = Math.max(cursor, cut.toS);
    }
    if (end - cursor > 1) out.push({ edgeId, side, fromS: cursor, toS: end, lateral });
  }
  return out;
};
