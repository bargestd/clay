/**
 * Bus stops: a **layby cut into the road edge**, plus the structures that make
 * it read as a stop.
 *
 * ## How a bay is modelled
 *
 * Not as a separate slab bolted onto the road. A bay is a *displacement of the
 * kerb line*: over its length the kerb moves outward by `bayDepth`, ramping in
 * and out over a taper at each end.
 *
 * ```
 *   carriageway ─────────────────────────────────────────────
 *   kerb        ─────╲___________________________╱──────────
 *                taper      bay length      taper
 * ```
 *
 * That single function ({@link bayDepthAt}) is the whole feature. The kerb
 * follows it because the kerb is built from the displaced line; the footway
 * follows because its `t` is measured *from* the kerb; the block paving follows
 * because its corners resolve through the same stations. Nothing else in the
 * module needs to know a bus stop exists — which is also why a bay survives the
 * road being edited: it is authored against a control-point index, converted to
 * arc length by the same `controlPointStations` that per-section markings use.
 *
 * ## Authored against nodes, like everything else the author places on a road
 *
 * A stop is `{ node, side }`. Node indices are the vocabulary the author already
 * clicks in (`nodeSelection.ts`), and they are stable under exactly the edits
 * that should preserve a stop: dragging a control point moves the stop with the
 * road, changing a road's class re-widens the bay, and re-sampling the
 * centreline at a different step does not move it at all.
 *
 * Pure data and arithmetic: no store, no Three.js.
 */
import type { FurnitureBudget } from './furnitureLimits';

export interface BusStopSpec {
  /** Control-point index of the authored road the stop sits at. */
  readonly node: number;
  /** Which flank: `-1` / `+1` in the road's own lateral sign convention. */
  readonly side: -1 | 1;
}

export interface BusStopConfig {
  /** How far the kerb is pushed out of the carriageway. */
  readonly bayDepth: number;
  /** Straight length at full depth — one 12 m bus by default. */
  readonly bayLength: number;
  /** Ramp length at each end. Real bays taper in faster than they taper out;
   *  keeping them equal costs nothing visually and halves the parameters. */
  readonly taper: number;
  readonly shelter: boolean;
  readonly flag: boolean;
}

export const DEFAULT_BUS_STOP_CONFIG: BusStopConfig = {
  bayDepth: 3,
  bayLength: 13,
  taper: 9,
  shelter: true,
  flag: true,
};

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/**
 * Read authored stops off an entity payload, dropping anything malformed.
 *
 * Tolerant for the same reason `readMarkingSpans` is: this round-trips through
 * a saved project, and a file written by an older build must open.
 */
export const readBusStops = (data: Readonly<Record<string, unknown>>): BusStopSpec[] => {
  if (!Array.isArray(data.busStops)) return [];
  const out: BusStopSpec[] = [];
  for (const raw of data.busStops as unknown[]) {
    if (typeof raw !== 'object' || raw === null) continue;
    const record = raw as Record<string, unknown>;
    const node = record.node;
    if (typeof node !== 'number' || !Number.isFinite(node)) continue;
    out.push({ node: Math.round(node), side: record.side === -1 ? -1 : 1 });
  }
  return out;
};

export const readBusStopConfig = (data: Readonly<Record<string, unknown>>): BusStopConfig => {
  const raw = (typeof data.busStop === 'object' && data.busStop !== null
    ? data.busStop
    : {}) as Record<string, unknown>;
  return {
    bayDepth: Math.max(1, finite(raw.bayDepth, DEFAULT_BUS_STOP_CONFIG.bayDepth)),
    bayLength: Math.max(4, finite(raw.bayLength, DEFAULT_BUS_STOP_CONFIG.bayLength)),
    taper: Math.max(1, finite(raw.taper, DEFAULT_BUS_STOP_CONFIG.taper)),
    shelter: raw.shelter !== false,
    flag: raw.flag !== false,
  };
};

/**
 * A bay as four arc-length stations: taper start, full depth, full depth ends,
 * taper end. Expressed in whatever arc length the caller is holding — the
 * authored road's, or one edge's after {@link clipBayToEdge}.
 */
export interface BusBay {
  readonly side: -1 | 1;
  readonly startS: number;
  readonly fullFromS: number;
  readonly fullToS: number;
  readonly endS: number;
  /** Where the shelter and flag go: the middle of the full-depth run. */
  readonly centreS: number;
}

/**
 * Place stops on the authored road, converting node indices to arc length.
 *
 * `stations` is `controlPointStations(...)` — the single conversion between the
 * author's node indices and the geometry's arc length. Stops outside the node
 * range are dropped rather than clamped: clamping would silently move a stop to
 * the end of the road after a control point was deleted.
 */
export const busBaysOnRoad = (
  stops: readonly BusStopSpec[],
  stations: readonly number[],
  config: BusStopConfig,
  budget: FurnitureBudget,
  what: string,
): BusBay[] => {
  if (stations.length < 2) return [];
  const allowed = budget.take('structures', stops.length, what);
  const out: BusBay[] = [];
  for (let index = 0; index < allowed; index += 1) {
    const stop = stops[index];
    if (stop.node < 0 || stop.node >= stations.length) continue;
    const centre = stations[stop.node];
    const half = config.bayLength / 2;
    out.push({
      side: stop.side,
      startS: centre - half - config.taper,
      fullFromS: centre - half,
      fullToS: centre + half,
      endS: centre + half + config.taper,
      centreS: centre,
    });
  }
  return out;
};

/**
 * Re-base a bay onto one edge, or reject it.
 *
 * A bay is kept only when it fits **entirely** within the edge's drawn range. A
 * bay clipped by a junction pad would leave the kerb stepping outward with no
 * taper to bring it back, which is worse than no bay — and a bus stop inside a
 * junction is not a thing anyway.
 */
export const clipBayToEdge = (bay: BusBay, baseS: number, length: number): BusBay | null => {
  const startS = bay.startS - baseS;
  const endS = bay.endS - baseS;
  if (startS < 0 || endS > length) return null;
  return {
    side: bay.side,
    startS,
    fullFromS: bay.fullFromS - baseS,
    fullToS: bay.fullToS - baseS,
    endS,
    centreS: bay.centreS - baseS,
  };
};

/**
 * How far the kerb is displaced at arc length `s`, on `side`.
 *
 * A straight linear taper, because that is what a real bay is built to and
 * because it makes the function exactly testable at its four corners. Bays on
 * the same side that overlap take the deeper displacement rather than summing,
 * so two stops placed on adjacent nodes merge into one long bay instead of
 * pushing the kerb into the next street.
 */
export const bayDepthAt = (
  s: number,
  bays: readonly BusBay[],
  side: -1 | 1,
  depth: number,
): number => {
  let deepest = 0;
  for (const bay of bays) {
    if (bay.side !== side) continue;
    if (s <= bay.startS || s >= bay.endS) continue;
    let fraction: number;
    if (s < bay.fullFromS) {
      const ramp = bay.fullFromS - bay.startS;
      fraction = ramp > 1e-9 ? (s - bay.startS) / ramp : 1;
    } else if (s > bay.fullToS) {
      const ramp = bay.endS - bay.fullToS;
      fraction = ramp > 1e-9 ? (bay.endS - s) / ramp : 1;
    } else {
      fraction = 1;
    }
    const value = depth * Math.min(1, Math.max(0, fraction));
    if (value > deepest) deepest = value;
  }
  return deepest;
};

/**
 * Extra stations a bay needs on the band.
 *
 * The drape step is 1–4 m; a taper corner landing between two stations would be
 * rounded off into a curve. Pinning the four corners keeps the bay's outline
 * crisp no matter how coarse the sampling is.
 */
export const bayBreakStations = (bays: readonly BusBay[], side: -1 | 1): number[] => {
  const out: number[] = [];
  for (const bay of bays) {
    if (bay.side !== side) continue;
    out.push(bay.startS, bay.fullFromS, bay.fullToS, bay.endS);
  }
  return out;
};
