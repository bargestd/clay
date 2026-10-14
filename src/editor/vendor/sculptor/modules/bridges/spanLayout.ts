/**
 * Where the piers go, and how tall each one is.
 *
 * Two questions, deliberately kept apart:
 *
 *  1. **Spacing** is a property of the structure and its material — a timber
 *    beam wants a pier every ~11 m, a steel truss every ~90 m. It is decided
 *    from {@link BridgeProfile.preferredSpan}, rounded to a whole number of
 *    equal spans, then *forced* under the structure's `maxSpan`. Rounding
 *    without that clamp is the classic off-by-one that leaves a 100 m span on a
 *    structure rated for 90.
 *
 *  2. **Height** is a property of the ground. Every pier's foot is sampled from
 *    the caller's ground function, which must be the **drawn** surface (the
 *    drape, `roads/groundDrape.ts`), never the analytic heightfield — a pier
 *    anchored to the analytic field on curved ground hangs in the air by the
 *    tile chord error, which is this project's most-repeated defect.
 *
 * A pier that would be shorter than a kerb is **suppressed** rather than drawn
 * as a stub: where the deck has come back down to the ground (either end of an
 * overpass hump) the structure below it is the abutment, not a column.
 *
 * Keep-clear corridors are how grade separation stays honest: an overpass must
 * not drop a pier into the carriageway it is crossing, so the crossing road's
 * corridor is passed in and any pier landing inside it is moved to the nearest
 * clear station — or dropped if moving it would crowd its neighbour.
 */
import type { BridgeProfile } from './bridgeClasses';
import { deckDepthFor } from './bridgeClasses';
import { MAX_SUPPORTS, cappedCount } from './limits';

export type PierKind = 'abutment' | 'pier' | 'tower';

export interface Pier {
  /** Station along the deck. */
  readonly s: number;
  readonly kind: PierKind;
  /** Drawn-ground height under the pier. */
  readonly groundY: number;
  /** Deck running surface directly above. */
  readonly deckY: number;
  /** Top of the shaft — the deck soffit, i.e. under the girders. */
  readonly topY: number;
  readonly height: number;
  /** True when the deck is on the ground here and no shaft should be drawn. */
  readonly suppressed: boolean;
}

export interface KeepClear {
  readonly from: number;
  readonly to: number;
}

export interface SpanLayout {
  readonly piers: readonly Pier[];
  /** Number of clear spans between supports. */
  readonly spanCount: number;
  /** Length of one span; every span is equal unless a corridor moved a pier. */
  readonly spanLength: number;
  readonly deckDepth: number;
  /** Distance between the towers. `0` for an untowered structure. */
  readonly mainSpan: number;
  /** Tower height above the deck. `0` for an untowered structure. */
  readonly towerRise: number;
}

/** A shaft shorter than this is not a pier, it is a bearing pad. */
export const MIN_PIER_HEIGHT = 0.6;
/**
 * Clearance kept between a shifted pier and the corridor it was moved out of.
 *
 * Exported because it is part of the span an overpass actually has to bridge:
 * a pier pushed to the edge of a corridor of half-width `h` leaves a clear span
 * of `2(h + CORRIDOR_MARGIN)`, and that — not the deck's average span — is what
 * sets the girder depth over the road below.
 */
export const CORRIDOR_MARGIN = 1.5;

/**
 * Interior stations that divide `[from, to]` into equal spans of about `target`,
 * never longer than `maxSpan` and — where that leaves room — never shorter than
 * `minSpan`.
 *
 * Returns `[]` for a run that wants a single span, which is the common case for
 * the side span of a suspension bridge and for any short overpass.
 *
 * The count is **solved, not searched.** `count ≥ run / maxSpan` is what keeps
 * every span under the structure's rating and `count ≤ run / minSpan` is what
 * keeps them off each other, so both bounds are one division each and the
 * preferred count is simply clamped between them. The two `while` loops this
 * replaced walked to the same place one pier at a time — unbounded on a large
 * `run`, and, worse, in the wrong order: the min-span pull-back ran second and
 * could undo the max-span push, handing back a span over the rating the
 * docstring promises. Where the two bounds genuinely conflict (a structure whose
 * legal span band is narrower than the rounding error) **`maxSpan` wins**: a
 * span longer than the structure can carry is a broken bridge, whereas a span
 * shorter than `minSpan` is only an ungainly one.
 */
export const evenStations = (
  from: number,
  to: number,
  target: number,
  maxSpan: number,
  minSpan: number,
): number[] => {
  const run = to - from;
  if (!Number.isFinite(run) || !(run > 0) || !(target > 0)) return [];
  const atMostMax = maxSpan > 0 ? cappedCount(run / maxSpan, MAX_SUPPORTS, 'span count') : 1;
  const atLeastMin = minSpan > 0 ? Math.max(1, Math.floor(run / minSpan)) : Number.MAX_SAFE_INTEGER;
  const preferred = cappedCount(Math.round(run / target), MAX_SUPPORTS, 'span count');
  // `atMostMax` is the floor and is applied last, so it survives the min clamp.
  const count = Math.max(atMostMax, Math.min(preferred, Math.max(1, atLeastMin)));
  const out: number[] = [];
  for (let index = 1; index < count; index += 1) out.push(from + (run * index) / count);
  return out;
};

/** Move a station out of any corridor it lands in; `null` if it cannot be saved. */
const clearCorridors = (
  s: number,
  corridors: readonly KeepClear[],
  span: number,
  length: number,
): number | null => {
  let station = s;
  for (const corridor of corridors) {
    if (station <= corridor.from || station >= corridor.to) continue;
    const before = corridor.from - CORRIDOR_MARGIN;
    const after = corridor.to + CORRIDOR_MARGIN;
    // Nearest clear side. A pier moved more than half a span has stopped being
    // "this pier" and is better dropped — the deck simply spans further.
    station = station - corridor.from < corridor.to - station ? before : after;
    if (Math.abs(station - s) > span * 0.5) return null;
    // A corridor wider than the approach can push a pier off the end of the
    // deck. `frameAt` would clamp it back onto the abutment and draw a column
    // standing inside the abutment wall, so drop it instead.
    if (station <= CORRIDOR_MARGIN || station >= length - CORRIDOR_MARGIN) return null;
  }
  return station;
};

export interface SpanOptions {
  readonly length: number;
  readonly profile: BridgeProfile;
  /** Deck running-surface height at a station. */
  readonly deckHeightAt: (s: number) => number;
  /** **Drawn**-ground height at a station. */
  readonly groundAt: (s: number) => number;
  readonly keepClear?: readonly KeepClear[];
  /**
   * Girder depth, when the caller has already decided it.
   *
   * An overpass has to: its crest is placed at `ground + clearance + depth`, and
   * if the geometry then used a *different* depth the promised clearance is
   * quietly not delivered. Its binding span is the clear one over the road
   * below, not the deck's average, so it computes the depth from that and hands
   * the same number in here. A level bridge leaves it out and gets the depth of
   * its own spans.
   */
  readonly deckDepth?: number;
}

/**
 * Plan the supports for one deck. Pure: numbers in, numbers out, no geometry
 * and no scene — which is what makes pier spacing and pier height testable
 * against a synthetic ground profile.
 */
export const planSpans = (options: SpanOptions): SpanLayout => {
  const { length, profile } = options;
  const structure = profile.structure;
  const corridors = options.keepClear ?? [];

  const towered = structure.towers !== 'none';
  let mainSpan = 0;
  let towerStations: number[] = [];
  if (towered) {
    // The main span is the middle of the crossing; the rest is side span. Both
    // ends of that clamp matter: too small and the towers sit on top of each
    // other, too large and there is no side span to anchor the cable to.
    mainSpan = Math.min(structure.maxSpan, Math.max(structure.minSpan, length * 0.62));
    mainSpan = Math.min(mainSpan, length * 0.92);
    const side = (length - mainSpan) / 2;
    towerStations = [side, side + mainSpan];
  }

  const target = profile.preferredSpan;
  const interior = towered
    ? [
        ...evenStations(0, towerStations[0], target, structure.maxSpan, structure.minSpan),
        ...evenStations(towerStations[1], length, target, structure.maxSpan, structure.minSpan),
      ]
    : evenStations(0, length, target, structure.maxSpan, structure.minSpan);

  const supports: { s: number; kind: PierKind }[] = [{ s: 0, kind: 'abutment' }];
  const nominalSpan = length / (interior.length + towerStations.length + 1);
  const placed: number[] = [];
  for (const station of interior) {
    const cleared = clearCorridors(station, corridors, nominalSpan, length);
    if (cleared === null) continue;
    // A corridor can push two neighbours onto the same side; keep the first.
    if (placed.some((existing) => Math.abs(existing - cleared) < structure.minSpan * 0.4)) continue;
    placed.push(cleared);
    supports.push({ s: cleared, kind: 'pier' });
  }
  for (const station of towerStations) supports.push({ s: station, kind: 'tower' });
  supports.push({ s: length, kind: 'abutment' });
  supports.sort((a, b) => a.s - b.s);

  const spanCount = supports.length - 1;
  const spanLength = length / spanCount;
  const deckDepth =
    options.deckDepth !== undefined && Number.isFinite(options.deckDepth) && options.deckDepth > 0
      ? options.deckDepth
      : deckDepthFor(structure, towered ? mainSpan : spanLength);

  const piers: Pier[] = supports.map((support) => {
    const deckY = options.deckHeightAt(support.s);
    const groundY = options.groundAt(support.s);
    const topY = deckY - deckDepth;
    const height = topY - groundY;
    return {
      s: support.s,
      kind: support.kind,
      groundY,
      deckY,
      topY,
      height,
      suppressed: height < MIN_PIER_HEIGHT,
    };
  });

  return {
    piers,
    spanCount,
    spanLength,
    deckDepth,
    mainSpan,
    towerRise: towered ? Math.max(6, mainSpan * structure.towerRiseRatio) : 0,
  };
};
