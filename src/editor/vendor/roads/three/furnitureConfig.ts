/**
 * What furniture a road carries — read off the entity payload, one tolerant
 * function.
 *
 * Everything a road can be given (kerbs, footways, a raised median, block
 * paving, planting, bus stops) lives under a single `data.furniture` object.
 * One key rather than eight loose ones because it round-trips through a saved
 * project: a nested object is one thing to migrate, and one thing to strip if
 * the shape ever changes.
 *
 * ## Off by default, on for new roads
 *
 * {@link DEFAULT_ROAD_FURNITURE} is *nothing* — no kerbs, no footway, no
 * planting. That is the same discipline `surfaces.ts` follows ("asphalt, which
 * changes nothing"): a road authored before this feature, or by a test, or by
 * another module, renders exactly as it did. What changed is
 * {@link NEW_ROAD_FURNITURE}, which `roadEditing.roadDataFor` stamps onto roads
 * the author creates from now on, so a freshly drawn street comes with kerbs
 * and footways without retro-fitting them onto anything that already exists.
 *
 * Pure data: no store, no Three.js.
 */
import type { PavedAreaConfig, SideMode } from './pavedAreas';
import { isSideMode } from './pavedAreas';
import type { PavingSpec } from './paving';
import { DEFAULT_PAVING, PAVING_BONDS } from './paving';
import type { PlantingConfig } from './planting';
import { DEFAULT_PLANTING, readPlantingConfig } from './planting';
import type { BusStopConfig, BusStopSpec } from '../busStops';
import { DEFAULT_BUS_STOP_CONFIG, readBusStopConfig, readBusStops } from '../busStops';

export interface RoadFurnitureConfig extends PavedAreaConfig {
  readonly paving: PavingSpec;
  readonly planting: PlantingConfig;
  readonly busStops: readonly BusStopSpec[];
  readonly busStop: BusStopConfig;
}

export const DEFAULT_ROAD_FURNITURE: RoadFurnitureConfig = {
  curbs: 'none',
  sidewalks: 'none',
  sidewalkWidth: 2.4,
  median: false,
  paving: DEFAULT_PAVING,
  planting: DEFAULT_PLANTING,
  busStops: [],
  busStop: DEFAULT_BUS_STOP_CONFIG,
};

/** What a newly authored road gets: kerbs and footways, nothing planted. */
export const NEW_ROAD_FURNITURE = {
  curbs: 'both',
  sidewalks: 'both',
  sidewalkWidth: 2.4,
  median: true,
} as const;

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const side = (value: unknown, fallback: SideMode): SideMode => (isSideMode(value) ? value : fallback);

const readPaving = (raw: Readonly<Record<string, unknown>>): PavingSpec => {
  const colors = Array.isArray(raw.blockColors)
    ? (raw.blockColors as unknown[]).filter((entry): entry is string => typeof entry === 'string')
    : [];
  return {
    // A zero or negative block size would make the paving loop's pitch
    // non-positive, which `pavingBlocks` throws on; clamp it at the boundary
    // instead of letting a slider write an unusable spec.
    blockLength: Math.max(0.1, finite(raw.blockLength, DEFAULT_PAVING.blockLength)),
    blockWidth: Math.max(0.1, finite(raw.blockWidth, DEFAULT_PAVING.blockWidth)),
    joint: Math.max(0, finite(raw.joint, DEFAULT_PAVING.joint)),
    bond: (PAVING_BONDS as readonly string[]).includes(raw.bond as string)
      ? (raw.bond as PavingSpec['bond'])
      : DEFAULT_PAVING.bond,
    baseColor: typeof raw.baseColor === 'string' ? raw.baseColor : DEFAULT_PAVING.baseColor,
    blockColors: colors.length > 0 ? colors : DEFAULT_PAVING.blockColors,
  };
};

/**
 * Fold an entity payload into a furniture config.
 *
 * Tolerant in the same way `readMarkingSpans` is: a project written by an older
 * build, or hand-edited, must open rather than throw.
 */
export const readRoadFurniture = (
  data: Readonly<Record<string, unknown>>,
): RoadFurnitureConfig => {
  const raw = record(data.furniture);
  return {
    curbs: side(raw.curbs, DEFAULT_ROAD_FURNITURE.curbs),
    sidewalks: side(raw.sidewalks, DEFAULT_ROAD_FURNITURE.sidewalks),
    sidewalkWidth: Math.max(0, finite(raw.sidewalkWidth, DEFAULT_ROAD_FURNITURE.sidewalkWidth)),
    median: raw.median === true,
    paving: readPaving(record(raw.paving)),
    planting: readPlantingConfig(record(raw.planting)),
    busStops: readBusStops(raw),
    busStop: readBusStopConfig(raw),
  };
};

/** True when a road carries nothing this module needs to build. */
export const isBareRoad = (config: RoadFurnitureConfig): boolean =>
  config.curbs === 'none'
  && (config.sidewalks === 'none' || config.sidewalkWidth <= 0)
  && !config.median
  && config.planting.species === 'none'
  && config.busStops.length === 0;

/**
 * Which flanks of a road have a paved area a pedestrian could stand on.
 *
 * Used by the signal planner to decide where a pedestrian head can go; a head
 * on a grass verge is a defect, so the question is asked of the road's own
 * furniture rather than assumed.
 */
export const pavedSidesOf = (config: RoadFurnitureConfig): (-1 | 1)[] => {
  if (!(config.sidewalkWidth > 0)) return [];
  switch (config.sidewalks) {
    case 'left':
      return [-1];
    case 'right':
      return [1];
    case 'both':
      return [-1, 1];
    default:
      return [];
  }
};
