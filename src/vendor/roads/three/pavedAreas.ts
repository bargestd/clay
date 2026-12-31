/**
 * Elevated, kerb-bounded paved areas: footways beside the carriageway and
 * raised medians down the middle of it.
 *
 * ## One shape, two uses
 *
 * A footway and a median are the same object — a kerb line with paving behind
 * it — differing only in which way the kerb faces. So a median is emitted as
 * *two* mirrored half-bands meeting at the centreline, and every line of
 * geometry below is shared. Adding a third kind (a build-out, a splitter
 * island) would be a new entry in {@link pavedBandPlans} and nothing else.
 *
 * ## Placement versus grounding, again
 *
 * `groundDrape.ts` states the rule: the analytic field decides what exists and
 * where; the height a thing *stands* at comes from the drawn surface. Every
 * height here is a `drape.sample` — the same sampler the carriageway uses — and
 * nothing reads `heightfield.sampleWorld`.
 *
 * A footway is wide enough that one datum is not enough, though, so the band is
 * a **ruled surface between two rails**:
 *
 *  - the *inner* rail is rigid with the kerb (one drape sample at the kerb
 *    line, plus the kerb's own reveal), because a kerb is a poured line and
 *    must not ripple;
 *  - the *outer* rail takes the drape at the band's outer edge, but is never
 *    allowed **below** the inner one.
 *
 * That last clamp is the whole trick. On flat ground the two rails coincide and
 * the footway is level. Against a rising bank the outer rail climbs and the
 * footway stays out of the hillside. Falling away, the clamp holds it level and
 * it reads as a retained footway rather than a slab tipping into the ditch —
 * which is what a real one is. See {@link pavedHeightAt}.
 *
 * Pure geometry plus emitters; no store, no React.
 */
import type { GroundHeightSampler } from '../groundDrape';
import { ROAD_SURFACE_LIFT } from '../groundDrape';
import type { MeshBuilder } from './meshBuilder';
import { linearRgb } from './meshBuilder';
import type { PathFrame } from './roadPath';
import { frameAt, pathLength } from './roadPath';
import type { RoadProfile } from '../roadClasses';
import type { BandStation, CurbSpec } from './curbs';
import { DEFAULT_CURB, emitCurb, pavedTopHeight, stationPoint } from './curbs';
import type { PavingSpec } from './paving';
import { emitPavedBase, emitPavingBlocks, pavingBlocks } from './paving';
import type { BusBay } from '../busStops';
import { bayBreakStations, bayDepthAt } from '../busStops';
import type { FurnitureBudget } from '../furnitureLimits';
import { stepsAcross } from '../furnitureLimits';

export const SIDE_MODES = ['none', 'left', 'right', 'both'] as const;

export type SideMode = (typeof SIDE_MODES)[number];

export const isSideMode = (value: unknown): value is SideMode =>
  typeof value === 'string' && (SIDE_MODES as readonly string[]).includes(value);

/**
 * `+1` is the driver's right when travelling along the frame tangent (see
 * `roadPath.ts`), so "left" and "right" in the UI are the author's, looking
 * along the road as they drew it.
 */
export const sidesOf = (mode: SideMode): (-1 | 1)[] => {
  switch (mode) {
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

export interface PavedBandPlan {
  readonly kind: 'sidewalk' | 'median';
  /** Which flank of the centreline the band sits on. */
  readonly side: -1 | 1;
  /** Signed lateral of the kerb line, before any bus-bay displacement. */
  readonly kerbLateral: number;
  /** Which way the paving lies from the kerb line. */
  readonly outward: 1 | -1;
  /** Paved width behind the kerb; `0` for a bare kerb with no footway. */
  readonly width: number;
  readonly curb: boolean;
}

/** A median narrower than this cannot hold two kerbs and any paving worth laying. */
export const MIN_MEDIAN_WIDTH = 1.2;

export interface PavedAreaConfig {
  readonly curbs: SideMode;
  readonly sidewalks: SideMode;
  readonly sidewalkWidth: number;
  readonly median: boolean;
}

/**
 * Which bands a road carries.
 *
 * Kerbs and footways are independent settings: a rural lane can have a kerb and
 * no footway, and a shared surface can have footway paving with no upstand. The
 * plan list is what every later stage iterates, so anything that decides
 * *whether* a band exists belongs here and nowhere else.
 */
export const pavedBandPlans = (
  profile: RoadProfile,
  config: PavedAreaConfig,
  curb: CurbSpec = DEFAULT_CURB,
): PavedBandPlan[] => {
  const out: PavedBandPlan[] = [];
  const curbSides = new Set(sidesOf(config.curbs));
  const walkSides = new Set(sidesOf(config.sidewalks));
  const width = Math.max(0, config.sidewalkWidth);
  for (const side of [-1, 1] as const) {
    const hasCurb = curbSides.has(side);
    const hasWalk = walkSides.has(side) && width > 0;
    if (!hasCurb && !hasWalk) continue;
    out.push({
      kind: 'sidewalk',
      side,
      kerbLateral: side * profile.surfaceHalfWidth,
      outward: side,
      width: hasWalk ? width : 0,
      curb: hasCurb,
    });
  }
  if (config.median && profile.medianWidth >= MIN_MEDIAN_WIDTH) {
    // Two mirrored halves meeting on the centreline. Paving stops where the
    // other half's begins, so the island is fully paved with no overlap.
    const half = profile.medianWidth / 2;
    const paved = Math.max(0, half - curb.topWidth);
    for (const side of [-1, 1] as const) {
      out.push({
        kind: 'median',
        side,
        kerbLateral: side * half,
        outward: side === -1 ? 1 : -1,
        width: paved,
        curb: true,
      });
    }
  }
  return out;
};

export interface BandStationOptions {
  readonly frames: readonly PathFrame[];
  readonly plan: PavedBandPlan;
  /** Bays on this edge; only a `sidewalk` band responds to them. */
  readonly bays: readonly BusBay[];
  readonly bayDepth: number;
  readonly curb: CurbSpec;
  readonly ground: GroundHeightSampler;
  readonly step: number;
  readonly budget: FurnitureBudget;
  readonly what: string;
}

/** Merge, sort and de-duplicate the arc lengths a band needs a section at. */
const stationList = (
  length: number,
  step: number,
  extra: readonly number[],
  budget: FurnitureBudget,
  what: string,
): number[] => {
  const count = stepsAcross(length, step, 'stations', what, budget);
  const values: number[] = [];
  for (let index = 0; index <= count; index += 1) values.push((length * index) / Math.max(1, count));
  for (const s of extra) {
    if (s > 1e-6 && s < length - 1e-6) values.push(s);
  }
  values.sort((a, b) => a - b);
  const out: number[] = [];
  for (const value of values) {
    if (out.length === 0 || value - out[out.length - 1] > 1e-4) out.push(value);
  }
  return out;
};

/**
 * Resolve a band into world cross-sections.
 *
 * This is where the drape is consulted — twice per station, at the kerb line
 * and at the outer edge — and nowhere else in the paved-area path.
 */
export const bandStations = (options: BandStationOptions): BandStation[] => {
  const { frames, plan, bays, bayDepth, curb, ground, step, budget, what } = options;
  if (frames.length < 2) return [];
  const length = pathLength(frames);
  const top = pavedTopHeight(curb);
  const breaks = plan.kind === 'sidewalk' ? bayBreakStations(bays, plan.side) : [];
  const out: BandStation[] = [];
  for (const s of stationList(length, step, breaks, budget, what)) {
    const frame = frameAt(frames, s);
    const displacement = plan.kind === 'sidewalk'
      ? bayDepthAt(s, bays, plan.side, bayDepth)
      : 0;
    const kerbLateral = plan.kerbLateral + plan.outward * displacement;
    const partial: BandStation = {
      s,
      x: frame.x,
      z: frame.z,
      nx: frame.nx,
      nz: frame.nz,
      kerbLateral,
      datumY: 0,
      innerY: 0,
      outerY: 0,
      pavedWidth: plan.width,
    };
    const kerb = stationPoint(partial, plan.outward, 0);
    const datumY = ground(kerb.x, kerb.z) + ROAD_SURFACE_LIFT;
    const innerY = datumY + top;
    const outer = stationPoint(partial, plan.outward, curb.topWidth + plan.width);
    const outerY = plan.width > 0
      ? Math.max(innerY, ground(outer.x, outer.z) + ROAD_SURFACE_LIFT + top)
      : innerY;
    out.push({ ...partial, datumY, innerY, outerY });
  }
  return out;
};

export interface PavedBandEmitOptions {
  readonly surfaces: MeshBuilder;
  readonly stations: readonly BandStation[];
  readonly plan: PavedBandPlan;
  readonly curb: CurbSpec;
  readonly paving: PavingSpec;
  readonly budget: FurnitureBudget;
  readonly what: string;
}

/** Kerb, bedding and blocks for one band. */
export const emitPavedBand = (options: PavedBandEmitOptions): void => {
  const { surfaces, stations, plan, curb, paving, budget, what } = options;
  if (stations.length < 2) return;
  if (plan.curb) emitCurb(surfaces, stations, plan.outward, curb);
  if (!(plan.width > 0)) return;
  emitPavedBase(surfaces, stations, plan.outward, curb.topWidth, paving.baseColor);
  const length = stations[stations.length - 1].s - stations[0].s;
  const blocks = pavingBlocks(length, plan.width, paving, budget, what);
  emitPavingBlocks(surfaces, stations, blocks, plan.outward, curb.topWidth, paving);
};

/**
 * The carriageway-level hardstanding a bus bay leaves behind the running lane.
 *
 * Emitted per bay rather than as one strip along the whole band: outside a bay
 * the kerb sits on the carriageway edge and there is nothing to fill, so a
 * continuous strip would be a ribbon of zero-area quads down the entire street.
 */
export const emitBayFill = (
  surfaces: MeshBuilder,
  stations: readonly BandStation[],
  plan: PavedBandPlan,
  bay: BusBay,
  carriagewayHalfWidth: number,
  curb: CurbSpec,
  color: string,
): void => {
  const rgb = linearRgb(color);
  const inner = plan.side * carriagewayHalfWidth;
  let prevInner = -1;
  let prevOuter = -1;
  for (const station of stations) {
    if (station.s < bay.startS - 1e-6 || station.s > bay.endS + 1e-6) continue;
    // The kerb's own gutter already paves the strip immediately in front of the
    // face, so the fill stops there instead of overlapping it.
    const gutter = station.kerbLateral - plan.outward * curb.gutterWidth;
    const outer = plan.side > 0 ? Math.max(inner, gutter) : Math.min(inner, gutter);
    const a = station.x + station.nx * inner;
    const b = station.z + station.nz * inner;
    const c = station.x + station.nx * outer;
    const d = station.z + station.nz * outer;
    const low = surfaces.pushVertex(a, station.datumY, b, rgb);
    const high = surfaces.pushVertex(c, station.datumY, d, rgb);
    if (prevInner >= 0) {
      if (plan.side > 0) surfaces.pushQuad(prevInner, prevOuter, high, low);
      else surfaces.pushQuad(low, high, prevOuter, prevInner);
    }
    prevInner = low;
    prevOuter = high;
  }
};
