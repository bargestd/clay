/**
 * Road classes — the width / lane semantics every other file in this module
 * derives from.
 *
 * A class is a *template*: lane width, a default and legal range of lane counts,
 * shoulder width, and how the carriageway is marked. An authored road stores the
 * class id plus whatever it overrode; {@link resolveRoadProfile} folds the two
 * into a `RoadProfile`, which is the only thing geometry code is allowed to read.
 * That indirection is what makes "markings follow lane count" true by
 * construction — {@link markingLayout} is a pure function of the profile, so a
 * road cannot end up with a two-lane texture over four lanes.
 *
 * Everything here is plain arithmetic on plain data: no Three.js, no store, no
 * React, so all of it is directly unit-testable.
 *
 * What the class does *not* own is the material: see `surfaces.ts`. Class and
 * surface are orthogonal, and the profile carries both.
 */
import { roadSurfaceOf } from './surfaces';
import type { RoadSurfaceId } from './surfaces';

export const ROAD_CLASS_IDS = ['motorway', 'arterial', 'residential', 'lane', 'track', 'trail'] as const;

export type RoadClassId = (typeof ROAD_CLASS_IDS)[number];

/** How the boundary between opposing traffic flows is treated. */
export const CENTRE_TREATMENTS = ['none', 'dashed', 'solid', 'double-solid', 'median'] as const;

export type CentreTreatment = (typeof CENTRE_TREATMENTS)[number];

export interface RoadClassSpec {
  readonly id: RoadClassId;
  readonly label: string;
  readonly surfaceColor: string;
  readonly shoulderColor: string;
  /** Width of one traffic lane, world units. */
  readonly laneWidth: number;
  readonly defaultLanes: number;
  readonly minLanes: number;
  readonly maxLanes: number;
  /** Per side, outside the outermost lane. */
  readonly shoulderWidth: number;
  readonly centre: CentreTreatment;
  /** Only used when `centre === 'median'`. */
  readonly medianWidth: number;
  readonly medianColor: string;
  /** Dashed divider between same-direction lanes, when there is more than one. */
  readonly laneDivider: 'none' | 'dashed';
  /** Solid line just inside each outer lane edge. */
  readonly edgeLine: boolean;
  /** `false` = an unsealed surface that carries no paint at all. */
  readonly marked: boolean;
  /**
   * Junction precedence. The highest-priority arm(s) at a node keep the
   * right of way; everything lower gets a stop line. Also the natural sort key
   * for a settlements generator deciding where the high street is.
   */
  readonly priority: number;
  readonly markingColor: string;
  readonly centreColor: string;
  /** Free-flow speed, world units/s. Carried so the network export is useful. */
  readonly designSpeed: number;
}

/**
 * Widths are the real-world ones (a 3.65 m motorway lane, a 3.0 m residential
 * one) because the editor's world units are metres everywhere else — the
 * heightfield, the vegetation scatter and the game's terrain all treat them so.
 *
 * `trail` is the one deliberate exception, and it is a *game-scale* class rather
 * than a real-world one. See its entry below.
 */
export const ROAD_CLASSES: Readonly<Record<RoadClassId, RoadClassSpec>> = {
  motorway: {
    id: 'motorway',
    label: 'Motorway',
    surfaceColor: '#26262b',
    shoulderColor: '#3a3a3f',
    laneWidth: 3.65,
    defaultLanes: 4,
    minLanes: 2,
    maxLanes: 8,
    shoulderWidth: 2.5,
    centre: 'median',
    medianWidth: 3,
    medianColor: '#3d4a35',
    laneDivider: 'dashed',
    edgeLine: true,
    marked: true,
    priority: 4,
    markingColor: '#e8e8e4',
    centreColor: '#e8e8e4',
    designSpeed: 33,
  },
  arterial: {
    id: 'arterial',
    label: 'Arterial',
    surfaceColor: '#2c2c31',
    shoulderColor: '#40403f',
    laneWidth: 3.5,
    defaultLanes: 4,
    minLanes: 2,
    maxLanes: 6,
    shoulderWidth: 0.8,
    centre: 'double-solid',
    medianWidth: 0,
    medianColor: '#3d4a35',
    laneDivider: 'dashed',
    edgeLine: true,
    marked: true,
    priority: 3,
    markingColor: '#e8e8e4',
    centreColor: '#e6d24a',
    designSpeed: 22,
  },
  residential: {
    id: 'residential',
    label: 'Residential',
    surfaceColor: '#34343a',
    shoulderColor: '#4a4a48',
    laneWidth: 3,
    defaultLanes: 2,
    minLanes: 1,
    maxLanes: 4,
    shoulderWidth: 0.4,
    centre: 'dashed',
    medianWidth: 0,
    medianColor: '#3d4a35',
    laneDivider: 'dashed',
    edgeLine: false,
    marked: true,
    priority: 2,
    markingColor: '#e8e8e4',
    centreColor: '#e8e8e4',
    designSpeed: 13,
  },
  lane: {
    id: 'lane',
    label: 'Lane',
    surfaceColor: '#3c3a36',
    shoulderColor: '#55503f',
    laneWidth: 2.75,
    defaultLanes: 1,
    minLanes: 1,
    maxLanes: 2,
    shoulderWidth: 0.3,
    centre: 'none',
    medianWidth: 0,
    medianColor: '#3d4a35',
    laneDivider: 'none',
    edgeLine: false,
    marked: true,
    priority: 1,
    markingColor: '#e8e8e4',
    centreColor: '#e8e8e4',
    designSpeed: 9,
  },
  track: {
    id: 'track',
    label: 'Track',
    surfaceColor: '#6b5436',
    shoulderColor: '#7a6746',
    laneWidth: 2.5,
    defaultLanes: 1,
    minLanes: 1,
    maxLanes: 2,
    shoulderWidth: 0,
    centre: 'none',
    medianWidth: 0,
    medianColor: '#3d4a35',
    laneDivider: 'none',
    edgeLine: false,
    marked: false,
    priority: 0,
    markingColor: '#e8e8e4',
    centreColor: '#e8e8e4',
    designSpeed: 6,
  },
  /**
   * The one class drawn at **game scale** rather than real scale.
   *
   * `track` is a correct 2.5 m farm track and it is invisible from a cockpit:
   * `WORLD_LAYOUT_BRIEF.md` §5.3 wants an unsealed route to read from
   * 200–800 m and asks for 10–20 m, against `track`'s 2.5–5 m total. The three
   * ways to get there were to widen `track` (silently changing every track ever
   * authored), to draw dirt roads as `lane` (~6–8 m, still under the brief), or
   * to add a class that says what it is. This is the third.
   *
   * It is the same lesson as the city in `WORLD_LAYOUT_BRIEF.md` §4.4, where a
   * threadable avenue is 400–700 m face to face: real-world widths are wrong for
   * this game at every scale, and a purpose-built class documents that decision
   * instead of hiding it in a tweaked constant every existing road inherits.
   *
   * 6 m lanes with 2 m shoulders: 10 m at one lane, 16 m at two — the brief's
   * range, top to bottom. Unsealed like `track`, so it carries no paint, shares
   * `track`'s earth palette, and pairs with the `gravel` and `dirt` surfaces.
   * Same junction priority as `track` for the same reason: a tie falls through
   * to straightness, which is the right answer for two unsealed routes meeting.
   */
  trail: {
    id: 'trail',
    label: 'Trail',
    surfaceColor: '#6b5436',
    shoulderColor: '#7a6746',
    laneWidth: 6,
    defaultLanes: 2,
    minLanes: 1,
    maxLanes: 2,
    shoulderWidth: 2,
    centre: 'none',
    medianWidth: 0,
    medianColor: '#3d4a35',
    laneDivider: 'none',
    edgeLine: false,
    marked: false,
    priority: 0,
    markingColor: '#e8e8e4',
    centreColor: '#e8e8e4',
    designSpeed: 6,
  },
};

/**
 * The pre-class `data.type` vocabulary, mapped onto the class table.
 *
 * Roads authored before this change stored one of these five strings and a raw
 * `width`. Keeping the alias means an old project opens with sensible lane
 * semantics instead of an unknown-class fallback, and the width it saved still
 * takes effect through the override path in {@link resolveRoadProfile}.
 */
export const LEGACY_ROAD_TYPE_CLASS: Readonly<Record<string, RoadClassId>> = {
  dirt: 'track',
  mountain: 'track',
  rural: 'lane',
  asphalt: 'residential',
  highway: 'motorway',
};

export const isRoadClassId = (value: unknown): value is RoadClassId =>
  typeof value === 'string' && (ROAD_CLASS_IDS as readonly string[]).includes(value);

/** Lanes on the low-offset side of the centreline. Odd counts favour the high side. */
export const lowSideLaneCount = (lanes: number): number => Math.floor(lanes / 2);

/** Median only exists on a two-way road with at least one lane each way. */
export const medianWidthFor = (spec: RoadClassSpec, lanes: number, oneWay: boolean): number =>
  spec.centre === 'median' && lanes >= 2 && !oneWay ? spec.medianWidth : 0;

/** Total paved width a class produces at its default lane count. */
export const defaultSurfaceWidth = (spec: RoadClassSpec): number =>
  spec.defaultLanes * spec.laneWidth + medianWidthFor(spec, spec.defaultLanes, false) + spec.shoulderWidth * 2;

/**
 * A resolved road: every number geometry needs, with nothing left to look up.
 * Offsets are signed lateral distances from the authored centreline; positive is
 * the `(-tz, tx)` side (see `roadPath.ts`).
 */
export interface RoadProfile {
  readonly classId: RoadClassId;
  readonly label: string;
  readonly lanes: number;
  readonly laneWidth: number;
  readonly medianWidth: number;
  readonly shoulderWidth: number;
  /** `lanes * laneWidth + medianWidth` — the carriageway, shoulders excluded. */
  readonly laneSpan: number;
  readonly carriagewayHalfWidth: number;
  /** Half the full paved width, shoulders included. What the ribbon is built to. */
  readonly surfaceHalfWidth: number;
  readonly oneWay: boolean;
  /** The material the carriageway is built of; see `surfaces.ts`. */
  readonly surface: RoadSurfaceId;
  readonly surfaceColor: string;
  readonly shoulderColor: string;
  readonly medianColor: string;
  readonly marked: boolean;
  readonly priority: number;
  readonly designSpeed: number;
}

/**
 * A lane narrower than this stops being a road and starts being a stripe, and
 * the geometry downstream assumes a positive half-width.
 *
 * Exported because {@link resolveRoadProfile} *clamps* to it rather than
 * failing, which is right for an editor slider and wrong for a document: a
 * width the author cannot see being ignored is exactly the class of silent loss
 * the world format's validator exists to turn into an error.
 */
export const MIN_LANE_WIDTH = 1.5;

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** The class an entity payload names, tolerating the legacy `type` vocabulary. */
export const roadClassOf = (data: Readonly<Record<string, unknown>>): RoadClassSpec => {
  if (isRoadClassId(data.class)) return ROAD_CLASSES[data.class];
  if (isRoadClassId(data.type)) return ROAD_CLASSES[data.type];
  const legacy = typeof data.type === 'string' ? LEGACY_ROAD_TYPE_CLASS[data.type] : undefined;
  return ROAD_CLASSES[legacy ?? 'residential'];
};

/**
 * Fold an entity payload into a {@link RoadProfile}.
 *
 * Lane width resolves in three steps, most specific first:
 *  1. an explicit `data.laneWidth`;
 *  2. a `data.width` that differs from the class's own default total width — the
 *     legacy width slider, reinterpreted as "same lanes, squeezed or widened";
 *  3. the class default.
 *
 * Step 2 is what keeps the pre-existing Width control meaningful without letting
 * it decouple the paint from the lanes: the markings are still laid out from the
 * resolved lane width, so a narrowed road gets narrowed lanes, not a wrong
 * number of them.
 */
export const resolveRoadProfile = (data: Readonly<Record<string, unknown>>): RoadProfile => {
  const spec = roadClassOf(data);
  const oneWay = data.oneWay === true;
  const requested = finite(data.lanes) ?? spec.defaultLanes;
  const lanes = Math.min(spec.maxLanes, Math.max(spec.minLanes, Math.round(requested)));
  const medianWidth = medianWidthFor(spec, lanes, oneWay);
  const shoulderWidth = Math.max(0, finite(data.shoulderWidth) ?? spec.shoulderWidth);

  let laneWidth = spec.laneWidth;
  const explicitLaneWidth = finite(data.laneWidth);
  const totalWidth = finite(data.width);
  if (explicitLaneWidth !== null && explicitLaneWidth > 0) {
    laneWidth = explicitLaneWidth;
  } else if (totalWidth !== null && Math.abs(totalWidth - defaultSurfaceWidth(spec)) > 0.05) {
    laneWidth = (totalWidth - medianWidth - shoulderWidth * 2) / lanes;
  }
  laneWidth = Math.max(MIN_LANE_WIDTH, laneWidth);

  const laneSpan = lanes * laneWidth + medianWidth;
  const surface = roadSurfaceOf(data);
  return {
    classId: spec.id,
    label: spec.label,
    lanes,
    laneWidth,
    medianWidth,
    shoulderWidth,
    laneSpan,
    carriagewayHalfWidth: laneSpan / 2,
    surfaceHalfWidth: laneSpan / 2 + shoulderWidth,
    oneWay,
    surface: surface.id,
    // Precedence: an explicit authored colour beats the surface material, which
    // beats the class's own tarmac. Without the middle term "concrete" would be
    // a no-op on any road whose colour had ever been touched.
    surfaceColor: typeof data.color === 'string' ? data.color : surface.surfaceColor ?? spec.surfaceColor,
    shoulderColor: surface.shoulderColor ?? spec.shoulderColor,
    medianColor: spec.medianColor,
    marked: spec.marked,
    priority: spec.priority,
    designSpeed: spec.designSpeed,
  };
};

/**
 * Re-class an existing road payload — the write side of {@link roadClassOf}.
 *
 * Two traps make this worth a named helper rather than an inline spread:
 *
 *  1. `class` and `type` must move **together**. `roadClassOf` prefers `class`,
 *     so writing `type` alone leaves the road on its old class while every other
 *     field claims otherwise; writing `class` alone strands any consumer still
 *     reading the legacy key.
 *  2. Every override the *old* class contributed has to go. A residential
 *     road's `width` of 6.8 left in place on a motorway is not "a motorway" —
 *     `resolveRoadProfile` reads it as a lane-width squeeze and hands back
 *     4 lanes of 1.5 m. The same applies to `laneWidth`, `shoulderWidth` and
 *     `color`, all of which default off the class.
 *
 * `points`, `closed`, `oneWay` and anything else the author owns survive.
 */
export const applyRoadClass = (
  data: Readonly<Record<string, unknown>>,
  classId: RoadClassId,
): Record<string, unknown> => {
  const spec = ROAD_CLASSES[classId];
  const next: Record<string, unknown> = { ...data };
  delete next.laneWidth;
  delete next.shoulderWidth;
  delete next.color;
  next.class = classId;
  next.type = classId;
  next.lanes = spec.defaultLanes;
  next.width = defaultSurfaceWidth(spec);
  return next;
};

/**
 * Signed centre offset of each lane, ordered from the low-offset side up.
 *
 * The carriageway is centred on the authored line, so the ribbon stays symmetric
 * about the route the author drew even when an odd lane count splits the
 * directions unevenly.
 */
export const laneCenterOffsets = (profile: RoadProfile): number[] => {
  const low = lowSideLaneCount(profile.lanes);
  const start = -profile.laneSpan / 2;
  const offsets: number[] = [];
  for (let lane = 0; lane < profile.lanes; lane += 1) {
    offsets.push(start + (lane + 0.5) * profile.laneWidth + (lane >= low ? profile.medianWidth : 0));
  }
  return offsets;
};

/**
 * Signed offset of every boundary *between* adjacent lanes, low side up.
 * `lanes - 1` of them; the one at index `lowSideLaneCount - 1` is the boundary
 * between the two directions (or the median's low edge).
 */
export const laneBoundaryOffsets = (profile: RoadProfile): number[] => {
  const low = lowSideLaneCount(profile.lanes);
  const start = -profile.laneSpan / 2;
  const offsets: number[] = [];
  for (let boundary = 0; boundary < profile.lanes - 1; boundary += 1) {
    offsets.push(start + (boundary + 1) * profile.laneWidth + (boundary >= low ? profile.medianWidth : 0));
  }
  return offsets;
};

export type MarkingRole = 'centre' | 'lane' | 'edge' | 'median';

export interface DashPattern {
  /** Painted length. */
  readonly on: number;
  /** Gap length. */
  readonly off: number;
}

export interface RoadMarking {
  readonly offset: number;
  readonly width: number;
  readonly color: string;
  readonly role: MarkingRole;
  /** `null` = a continuous line. */
  readonly dash: DashPattern | null;
}

const LINE_WIDTH = 0.15;
const EDGE_LINE_WIDTH = 0.12;
/** Gap between the two lines of a double-solid centre. */
const DOUBLE_LINE_GAP = 0.2;
const CENTRE_DASH: DashPattern = { on: 3, off: 6 };
const LANE_DASH: DashPattern = { on: 3, off: 9 };

/**
 * Every painted line on a road, derived from its profile.
 *
 * This is the function the "markings follow lane count" requirement lives in:
 * add a lane and a divider appears, make the road one-way and the centre line
 * becomes a plain divider, drop to one lane and the paint disappears entirely.
 * Nothing here reads a texture or a fixed offset table.
 */
export const markingLayout = (profile: RoadProfile): RoadMarking[] => {
  if (!profile.marked) return [];
  const spec = ROAD_CLASSES[profile.classId];
  const markings: RoadMarking[] = [];
  const low = lowSideLaneCount(profile.lanes);
  const boundaries = laneBoundaryOffsets(profile);

  boundaries.forEach((offset, index) => {
    const isDirectionSplit = !profile.oneWay && index === low - 1;
    if (isDirectionSplit && profile.medianWidth > 0) {
      // The median is a surface, not a line: paint its two kerb-side edges.
      markings.push(
        { offset: -profile.medianWidth / 2, width: LINE_WIDTH, color: spec.markingColor, role: 'median', dash: null },
        { offset: profile.medianWidth / 2, width: LINE_WIDTH, color: spec.markingColor, role: 'median', dash: null },
      );
      return;
    }
    if (isDirectionSplit) {
      switch (spec.centre) {
        case 'none':
          return;
        case 'dashed':
          markings.push({ offset, width: LINE_WIDTH, color: spec.centreColor, role: 'centre', dash: CENTRE_DASH });
          return;
        case 'double-solid':
          markings.push(
            { offset: offset - DOUBLE_LINE_GAP / 2, width: LINE_WIDTH, color: spec.centreColor, role: 'centre', dash: null },
            { offset: offset + DOUBLE_LINE_GAP / 2, width: LINE_WIDTH, color: spec.centreColor, role: 'centre', dash: null },
          );
          return;
        default:
          markings.push({ offset, width: LINE_WIDTH, color: spec.centreColor, role: 'centre', dash: null });
          return;
      }
    }
    if (spec.laneDivider === 'dashed') {
      markings.push({ offset, width: LINE_WIDTH, color: spec.markingColor, role: 'lane', dash: LANE_DASH });
    }
  });

  if (spec.edgeLine) {
    const edge = profile.carriagewayHalfWidth - EDGE_LINE_WIDTH;
    markings.push(
      { offset: -edge, width: EDGE_LINE_WIDTH, color: spec.markingColor, role: 'edge', dash: null },
      { offset: edge, width: EDGE_LINE_WIDTH, color: spec.markingColor, role: 'edge', dash: null },
    );
  }
  return markings;
};

/** Lateral colour bands making up the paved surface, low offset first. */
export interface SurfaceBand {
  readonly from: number;
  readonly to: number;
  readonly color: string;
  readonly kind: 'shoulder' | 'carriageway' | 'median';
}

/**
 * The ribbon's cross-section. Emitted as separate bands (rather than one strip
 * with interpolated colour) so the shoulder and median edges stay crisp; each
 * band is a quad strip, so the cost is a handful of extra vertices per section
 * and no extra draw call — they all merge into one buffer.
 */
export const surfaceBands = (profile: RoadProfile): SurfaceBand[] => {
  const bands: SurfaceBand[] = [];
  const half = profile.carriagewayHalfWidth;
  if (profile.shoulderWidth > 0) {
    bands.push({ from: -profile.surfaceHalfWidth, to: -half, color: profile.shoulderColor, kind: 'shoulder' });
  }
  if (profile.medianWidth > 0) {
    const m = profile.medianWidth / 2;
    bands.push(
      { from: -half, to: -m, color: profile.surfaceColor, kind: 'carriageway' },
      { from: -m, to: m, color: profile.medianColor, kind: 'median' },
      { from: m, to: half, color: profile.surfaceColor, kind: 'carriageway' },
    );
  } else {
    bands.push({ from: -half, to: half, color: profile.surfaceColor, kind: 'carriageway' });
  }
  if (profile.shoulderWidth > 0) {
    bands.push({ from: half, to: profile.surfaceHalfWidth, color: profile.shoulderColor, kind: 'shoulder' });
  }
  return bands;
};

/**
 * Compatibility view for the pre-existing tool-options bar, which reads
 * `{ color, width, lanes }` off a type table keyed by the value it writes into
 * `data.type`. Keying it by the new class ids means that dropdown picks up the
 * classes for free; the legacy ids still resolve through
 * {@link LEGACY_ROAD_TYPE_CLASS} when an old project is loaded.
 */
export const ROAD_TYPES: Readonly<Record<string, { color: string; width: number; lanes: boolean }>> =
  Object.fromEntries(
    ROAD_CLASS_IDS.map((id) => {
      const spec = ROAD_CLASSES[id];
      return [id, { color: spec.surfaceColor, width: defaultSurfaceWidth(spec), lanes: spec.marked }];
    }),
  );
