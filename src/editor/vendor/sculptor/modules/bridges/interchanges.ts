/**
 * Interchanges — built out of roads, not out of a bespoke mesh.
 *
 * An interchange is a *layout problem*, not a geometry problem. Every piece of
 * one is already a thing the editor can build: the mainline is a road, the cross
 * road is a road, and **every ramp is a road too** — a one-way, single-lane road
 * of the class it serves, which therefore gets its lane markings, its shoulders,
 * its ground drape, its junction pads and its place in the exported network
 * graph for free. Nothing in this file draws a triangle.
 *
 * What it does own is the geometry of the ramps and the rule that keeps them
 * apart:
 *
 *  - a **loop** is a 270° arc tangent to both roads. Centre `(r, r)`, tangent to
 *    the mainline at `(r, 0)` and to the cross road at `(0, r)`, sweeping the
 *    long way round so it stays inside its own quadrant.
 *  - a **corner connector** is the 90° arc through the same two tangent points,
 *    taken the short way. Its closest approach to the crossing is
 *    `R·(√2 − 1)`, which is the number every clearance decision here comes from
 *    ({@link cornerArcRadiusClearing}).
 *
 * Where two ramps *do* cross — a trumpet's outer ramp over its loop — the plan
 * emits a {@link GradeSeparation} rather than pretending they meet, so the
 * junction machinery leaves them alone and the bridges module puts a deck there.
 * That is the whole point of the exercise: interchanges and grade separation are
 * the same feature seen from two ends.
 *
 * Pure: a spec in, a plan out. {@link interchangeEntities} turns the plan into
 * entities, still without touching the store, which is what makes ramp
 * connectivity testable by building the road graph from the result.
 */
import type { EntityBase } from '@sculptor/core/types';
import type { RoadClassId } from '../../../roads/roadClasses';
import { ROAD_CLASSES, ROAD_CLASS_IDS, applyRoadClass } from '../../../roads/roadClasses';
import type { PlanarPoint } from '../../../roads/three/roadPath';
import { recenter } from '../roads/roadEntity';
import { segmentIntersection } from '../../../roads/three/network';
import { COMPOSITE_ROOT_KIND, composeFrames } from '../roads/compositeGroup';
import type { BridgeMaterialId, BridgeStructureId } from './bridgeClasses';
import { BRIDGE_MATERIAL_IDS, BRIDGE_STRUCTURES, BRIDGE_STRUCTURE_IDS } from './bridgeClasses';
import { DEFAULT_MAX_GRADE, overpassHalfLength } from './bridgeEntity';
import { DEFAULT_SEPARATION_RADIUS } from './gradeSeparation';

export const INTERCHANGE_FORMS = ['diamond', 'trumpet', 'cloverleaf'] as const;

export type InterchangeForm = (typeof INTERCHANGE_FORMS)[number];

export const INTERCHANGE_LABELS: Readonly<Record<InterchangeForm, string>> = {
  diamond: 'Diamond',
  trumpet: 'Trumpet',
  cloverleaf: 'Cloverleaf',
};

/**
 * Radius a corner arc needs so that its closest approach to the crossing clears
 * `extent` by `gap`.
 *
 * A corner arc of radius `R` tangent to both axes has its centre at `(R, R)`, so
 * its nearest point to the origin is `|(R, R)| − R = R(√2 − 1)`. Solving
 * `R(√2 − 1) ≥ extent + gap` gives the factor below, since `1/(√2 − 1) = √2 + 1`.
 *
 * The two things it is asked to clear:
 *  - a carriageway, whose extent is its half-width;
 *  - a loop of radius `r`, whose furthest point from the crossing is
 *    `|(r, r)| + r = r(√2 + 1)`.
 */
export const cornerArcRadiusClearing = (extent: number, gap: number): number =>
  (extent + gap) * (Math.SQRT2 + 1);

/** Furthest a loop of radius `r` reaches from the crossing it wraps. */
export const loopOuterExtent = (radius: number): number => radius * (Math.SQRT2 + 1);

/** Arc sample spacing. Catmull-Rom smooths between them; 15° is invisible. */
const ARC_STEP = Math.PI / 12;

/**
 * Points along an elliptical arc centred at `(a, b)` with semi-axes `(a, b)`, so
 * it is tangent to `z = 0` at `(a, 0)` (parameter `−π/2`) and to `x = 0` at
 * `(0, b)` (parameter `π`). `sweep` picks the 90° corner (`'short'`) or the 270°
 * loop (`'long'`). The result is then mirrored into the quadrant `(sx, sz)`.
 */
const tangentArc = (
  a: number,
  b: number,
  sweep: 'short' | 'long',
  sx: number,
  sz: number,
): PlanarPoint[] => {
  const from = -Math.PI / 2;
  const to = sweep === 'short' ? -Math.PI : Math.PI;
  const span = to - from;
  const steps = Math.max(4, Math.ceil(Math.abs(span) / ARC_STEP));
  const out: PlanarPoint[] = [];
  for (let index = 0; index <= steps; index += 1) {
    const angle = from + (span * index) / steps;
    out.push({ x: sx * (a + a * Math.cos(angle)), z: sz * (b + b * Math.sin(angle)) });
  }
  return out;
};

export type InterchangeRole = 'mainline' | 'cross' | 'ramp';

export interface InterchangeRoad {
  /** Stable within a plan; how crossings and separations refer to a road. */
  readonly key: string;
  readonly role: InterchangeRole;
  readonly name: string;
  readonly classId: RoadClassId;
  readonly oneWay: boolean;
  /**
   * `null` keeps the class default. A ramp asks for `1` and gets the class's
   * `minLanes` if that is higher — see {@link rampLaneCount}.
   */
  readonly lanes: number | null;
  readonly points: readonly PlanarPoint[];
}

export interface PlannedCrossing {
  readonly x: number;
  readonly z: number;
  /**
   * How far from `(x, z)` this separation reaches. A pair of roads can cross
   * twice — a trumpet's flyover dips inside its loop and back out — and the two
   * intersections are one elevated section, not two bridges, so they are merged
   * into a single crossing whose radius covers both.
   */
  readonly radius: number;
  /** Road carried over the top. */
  readonly upperKey: string;
  readonly lowerKey: string;
}

export interface InterchangePlan {
  readonly form: InterchangeForm;
  readonly roads: readonly InterchangeRoad[];
  readonly crossings: readonly PlannedCrossing[];
  readonly structure: BridgeStructureId;
  readonly material: BridgeMaterialId;
  readonly clearance: number;
  readonly maxGrade: number;
}

export interface InterchangeSpec {
  readonly form: InterchangeForm;
  readonly center: PlanarPoint;
  /** Heading of the mainline, radians from +X toward +Z. */
  readonly rotation: number;
  readonly mainlineClass: RoadClassId;
  readonly crossClass: RoadClassId;
  /** Radius of a loop ramp, and the scale everything else is derived from. */
  readonly loopRadius: number;
  /** Clear distance kept between ramps that must not touch. */
  readonly rampGap: number;
  /** Vertical clearance at the grade-separated crossing. */
  readonly clearance: number;
  /**
   * Grade limit for the deck at that crossing. Owned by the spec, not left to
   * the bridge's default, because the layout sizes its roads from it — see
   * {@link carriedReachFor}.
   */
  readonly maxGrade: number;
  readonly structure: BridgeStructureId;
  readonly material: BridgeMaterialId;
}

/**
 * Sensible starting spec per form. The radii differ by an order of magnitude
 * between a diamond and a cloverleaf for a real reason: a cloverleaf's outer
 * connectors have to clear its loops, and that clearance is multiplicative
 * (see {@link cornerArcRadiusClearing}), so the whole footprint scales with it.
 * Defaults are chosen to fit inside the editor's default 512 m world.
 */
export const defaultInterchangeSpec = (form: InterchangeForm): InterchangeSpec => ({
  form,
  center: { x: 0, z: 0 },
  rotation: 0,
  mainlineClass: 'motorway',
  // The trumpet's stem is the *terminating* leg, and a narrower class there is
  // not cosmetic: the road network merges two endpoints into one node within
  // `2 · surfaceHalfWidth + slack` of each other, so four ramp terminals on one
  // motorway-width stem collapse into a single node and the layout's topology
  // stops being what it drew.
  crossClass: form === 'cloverleaf' ? 'motorway' : 'arterial',
  loopRadius: form === 'diamond' ? 42 : form === 'trumpet' ? 56 : 22,
  rampGap: 8,
  clearance: 5.5,
  // Ramp-over-ramp is a low-speed structure and takes the ramp grade standard;
  // a road over a mainline takes the mainline's. The difference is the whole
  // reason this is per-form: at 6% the trumpet's flyover would need 320 m of
  // ramp, which does not fit beside a 100 m loop.
  maxGrade: form === 'trumpet' ? 0.08 : DEFAULT_MAX_GRADE,
  structure: 'beam',
  material: 'concrete',
});

/** Ramps are one lane wide but a touch fatter than a running lane. */
const RAMP_LANE_WIDTH_BONUS = 0.9;

/**
 * Half the length the road that goes **over** must have, for the deck the
 * crossing will grow to fit.
 *
 * The bridge derives its own length from the clearance and the grade
 * ({@link overpassHalfLength}); if the road it rides on is shorter than that,
 * the deck is clipped to the road and the grade blows past the limit — a
 * cloverleaf whose cross road stopped 20 m short shipped an 11% ramp. So the
 * layout asks the bridge how long it needs to be and lays that much road.
 */
const carriedReachFor = (spec: InterchangeSpec, lowerClass: RoadClassId): number => {
  // Square crossing: the layouts here only cross at 90°, and a skew would only
  // ask for more, so this is the floor the roads must satisfy.
  const clearHalf = ROAD_CLASSES[lowerClass].laneWidth * 2 + ROAD_CLASSES[lowerClass].shoulderWidth + 2.5;
  return overpassHalfLength(BRIDGE_STRUCTURES[spec.structure], spec.clearance, clearHalf, spec.maxGrade);
};

/**
 * Lane count a ramp of `classId` actually gets.
 *
 * A ramp asks for one lane, and `resolveRoadProfile` clamps that into the
 * class's own `[minLanes, maxLanes]` band — a motorway's floor is two. That is
 * the class model working correctly (a motorway-grade carriageway *is* at least
 * two lanes), so the ramp takes the floor rather than fighting it. What it must
 * not do is *keep* the one-lane arithmetic afterwards: `width` derived for one
 * lane and `lanes` resolved to two makes `resolveRoadProfile` read the width as
 * a lane-width squeeze and hand back two 1.5 m lanes — a 3 m motorway ramp.
 */
export const rampLaneCount = (classId: RoadClassId): number => Math.max(1, ROAD_CLASSES[classId].minLanes);

const straight = (from: PlanarPoint, to: PlanarPoint): PlanarPoint[] => {
  // Three points, not two: a Catmull-Rom through two points is fine, but the
  // mid point keeps the resampled station count honest on a long stub.
  const mid = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
  return [from, mid, to];
};

const QUADRANTS: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

const QUADRANT_NAMES = ['NE', 'SE', 'NW', 'SW'] as const;

/** Roads of a plan in the interchange's own frame (mainline along +X). */
const layoutRoads = (spec: InterchangeSpec): InterchangeRoad[] => {
  const r = Math.max(8, spec.loopRadius);
  const gap = Math.max(2, spec.rampGap);
  const mainHalf = ROAD_CLASSES[spec.mainlineClass].laneWidth * 2;
  const roads: InterchangeRoad[] = [];

  const ramp = (key: string, name: string, classId: RoadClassId, points: PlanarPoint[]): InterchangeRoad => ({
    key,
    role: 'ramp',
    name,
    classId,
    oneWay: true,
    lanes: 1,
    points,
  });

  if (spec.form === 'diamond') {
    // A diamond ramp is a corner connector stretched along the mainline: it
    // leaves the freeway on a shallow taper and meets the cross road square.
    const along = r * 2.4;
    const across = Math.max(r, cornerArcRadiusClearing(mainHalf, gap) * 0.5);
    const mainlineLength = along * 1.4;
    // The cross road is the one that goes over, so it must be long enough for
    // the deck the clearance and the grade will demand — not merely long enough
    // to look like a road.
    const crossLength = Math.max(across * 2.6, carriedReachFor(spec, spec.mainlineClass) * 1.05);
    roads.push(
      {
        key: 'mainline',
        role: 'mainline',
        name: 'Mainline',
        classId: spec.mainlineClass,
        oneWay: false,
        lanes: null,
        points: straight({ x: -mainlineLength, z: 0 }, { x: mainlineLength, z: 0 }),
      },
      {
        key: 'cross',
        role: 'cross',
        name: 'Cross Road',
        classId: spec.crossClass,
        oneWay: false,
        lanes: null,
        points: straight({ x: 0, z: -crossLength }, { x: 0, z: crossLength }),
      },
    );
    QUADRANTS.forEach(([sx, sz], index) => {
      roads.push(
        ramp(
          `ramp_${QUADRANT_NAMES[index]}`,
          `Ramp ${QUADRANT_NAMES[index]}`,
          spec.mainlineClass,
          tangentArc(along, across, 'short', sx, sz),
        ),
      );
    });
    return roads;
  }

  if (spec.form === 'cloverleaf') {
    const outer = cornerArcRadiusClearing(loopOuterExtent(r), gap);
    const reach = Math.max(outer * 1.3, carriedReachFor(spec, spec.mainlineClass) * 1.05);
    roads.push(
      {
        key: 'mainline',
        role: 'mainline',
        name: 'Mainline',
        classId: spec.mainlineClass,
        oneWay: false,
        lanes: null,
        points: straight({ x: -reach, z: 0 }, { x: reach, z: 0 }),
      },
      {
        key: 'cross',
        role: 'cross',
        name: 'Cross Road',
        classId: spec.crossClass,
        oneWay: false,
        lanes: null,
        points: straight({ x: 0, z: -reach }, { x: 0, z: reach }),
      },
    );
    QUADRANTS.forEach(([sx, sz], index) => {
      const name = QUADRANT_NAMES[index];
      roads.push(
        ramp(`loop_${name}`, `Loop ${name}`, spec.mainlineClass, tangentArc(r, r, 'long', sx, sz)),
        ramp(`outer_${name}`, `Connector ${name}`, spec.mainlineClass, tangentArc(outer, outer, 'short', sx, sz)),
      );
    });
    return roads;
  }

  // ---------------------------------------------------------------------
  // Trumpet: a three-leg interchange. The stem terminates at the loop's own
  // tangent point and never reaches the mainline, so all four movements are
  // ramps.
  //
  // ### Where the bridge is, and why the first layout had none
  //
  // Modelling roads as single centrelines means an interchange's only genuine
  // plan crossings are ramp-over-ramp: every ramp *terminus* sits on the road it
  // serves, and a terminus is a merge, not a crossing. A trumpet's one real
  // crossing is therefore the semi-direct ramp over the loop.
  //
  // Getting that crossing to *exist in the graph* is the hard part, and the
  // previous layout did not. It paired the loop with a plain corner connector of
  // radius `1.75r`, and two arcs tangent to the same two roads cross **twice**,
  // both times near their shared tangent points — where the road network has
  // already merged every terminal within `2 · halfWidth + slack` into one node.
  // Both crossings were swallowed by the merge nodes, so the plan emitted an
  // overpass at a place the graph had no crossing at, and three unrelated
  // junctions were left looking separable.
  //
  // The fix is topological, not a tolerance tweak. The loop, the mainline
  // segment `[-r, 0]` and the stem segment `[0, r]` bound a closed region; a
  // curve that starts strictly **inside** it and ends strictly outside crosses
  // the loop an *odd* number of times — once, for a curve this simple. The only
  // road inside that region is the mainline between the loop's tangent point and
  // the origin, so the flyover starts there, sweeps out over the loop's far
  // shoulder, and lands on the stem well above the loop's top at `z = 2r`.
  // That puts the single crossing on the loop's upper sweep, roughly `1.9r` from
  // every terminus in the layout, which is far outside any merge tolerance.
  const needed = carriedReachFor(spec, spec.mainlineClass);
  // Two terminals on the same road must not merge into one node. The registry's
  // reach is the *carrying* road's own width, so ask that road, and take a
  // healthy multiple rather than sitting on the boundary.
  const stemSep = (ROAD_CLASSES[spec.crossClass].laneWidth * 2 + ROAD_CLASSES[spec.crossClass].shoulderWidth) * 2 + 24;
  const mainSep = (ROAD_CLASSES[spec.mainlineClass].laneWidth * 2 + ROAD_CLASSES[spec.mainlineClass].shoulderWidth) * 2 + 24;

  // The flyover's shape in units of `r`. The waypoint at `2.35r` is above the
  // loop's crown, the one at `1.5r` is inside it: the crossing lies between them.
  const flyover: PlanarPoint[] = [
    { x: -r * 0.2, z: 0 },
    { x: -r * 1.15, z: r * 0.55 },
    { x: -r * 1.55, z: r * 1.5 },
    { x: -r * 1.15, z: r * 2.35 },
    { x: -r * 0.5, z: r * 2.9 },
  ];
  // Approach length is fixed south of the crossing (it is pinned between the
  // loop's throat and the loop's crown) and free north of it, so the north leg
  // is stretched until the deck the bridge derives fits on the ramp.
  const flyoverFixedNorth = r * 1.95;
  // A margin over `needed` so the ramp is comfortably longer than the deck
  // rather than exactly as long: the deck window is centred on the crossing, and
  // a ramp clipped by even a few metres shortens the approach and pushes the
  // grade back over the limit. Kept modest because every metre here also pushes
  // the stem's far end outward, and the whole layout has to fit the world.
  const stemJoinFly = r * 2.9 + Math.max(r * 0.4, needed * 1.08 - flyoverFixedNorth);
  const directAlong = r * 1.75;
  const directAcross = r + stemSep;
  const sweepAlong = directAlong + mainSep;
  // Nested outside `direct_NE` but *inside* the flyover's terminal, which keeps
  // the stem short enough to stay inside the editor's default world.
  const stemJoinSweep = directAcross + stemSep;
  const mainlineLength = Math.max(sweepAlong, r * 2) * 1.25;
  // Enough tail past the last terminal that the stem's own end does not merge
  // into it, and no more.
  const stemEnd = Math.max(stemJoinFly, stemJoinSweep) + stemSep * 0.6;

  roads.push(
    {
      key: 'mainline',
      role: 'mainline',
      name: 'Mainline',
      classId: spec.mainlineClass,
      oneWay: false,
      lanes: null,
      points: straight({ x: -mainlineLength, z: 0 }, { x: mainlineLength, z: 0 }),
    },
    {
      key: 'cross',
      role: 'cross',
      name: 'Stem',
      classId: spec.crossClass,
      oneWay: false,
      lanes: null,
      // Starts at the loop's tangent point, so the loop's far end *is* the stem's
      // end and the stem never crosses the mainline at grade.
      points: straight({ x: 0, z: r }, { x: 0, z: stemEnd }),
    },
    ramp('loop_NW', 'Loop NW', spec.mainlineClass, tangentArc(r, r, 'long', -1, 1)),
    ramp('flyover_NW', 'Flyover NW', spec.mainlineClass, [...flyover, { x: 0, z: stemJoinFly }]),
    // Two corner arcs on the east side. They are nested — `sweepAlong > directAlong`
    // and `stemJoinSweep > directAcross` — and a nested pair of these arcs cannot
    // intersect: written as `z(x)`, the outer one is strictly above the inner one
    // over the inner one's whole `x` range. So the east side needs no clearance
    // arithmetic at all, only distinct terminals.
    ramp('direct_NE', 'Ramp NE', spec.mainlineClass, tangentArc(directAlong, directAcross, 'short', 1, 1)),
    ramp('sweep_NE', 'Sweep NE', spec.mainlineClass, tangentArc(sweepAlong, stemJoinSweep, 'short', 1, 1)),
  );
  return roads;
};

/**
 * Rotate + translate a planar point out of the interchange's own frame.
 *
 * Goes through {@link composeFrames} rather than its own pair of sin/cos terms so
 * that `spec.rotation` and a composite root's `rotation[1]` mean the *same turn*.
 * They did not, and could not have been noticed by reading either file: the
 * editor's entity transform is a left-handed yaw (`entityXZMatrix` builds a
 * `THREE.Euler`), whereas the obvious `x·cos − z·sin` is the right-handed one. A
 * grouped interchange would then have swung the opposite way from an ungrouped
 * one placed with the same spec.
 */
const place = (point: PlanarPoint, spec: InterchangeSpec): PlanarPoint => {
  const placed = composeFrames(
    { x: spec.center.x, y: 0, z: spec.center.z, rotationY: spec.rotation },
    { x: point.x, y: 0, z: point.z, rotationY: 0 },
  );
  return { x: placed.x, z: placed.z };
};

/**
 * Every place two planned roads cross in their interiors.
 *
 * Endpoint-on-road contacts (a ramp terminal merging onto the mainline) are
 * *not* crossings — they are the connections the interchange is made of, and the
 * roads module is right to turn them into junctions. Only an interior-to-interior
 * intersection needs a deck, so the test excludes segments that touch either
 * polyline's own ends.
 */
export const planCrossings = (roads: readonly InterchangeRoad[], minRadius = 14): PlannedCrossing[] => {
  const out: PlannedCrossing[] = [];
  const endpointOf = (road: InterchangeRoad) => [road.points[0], road.points[road.points.length - 1]];
  for (let i = 0; i < roads.length; i += 1) {
    for (let j = i + 1; j < roads.length; j += 1) {
      const a = roads[i];
      const b = roads[j];
      const ends = [...endpointOf(a), ...endpointOf(b)];
      const hits: PlanarPoint[] = [];
      for (let s = 0; s < a.points.length - 1; s += 1) {
        for (let t = 0; t < b.points.length - 1; t += 1) {
          const hit = segmentIntersection(a.points[s], a.points[s + 1], b.points[t], b.points[t + 1]);
          if (hit === null) continue;
          const x = a.points[s].x + (a.points[s + 1].x - a.points[s].x) * hit.t;
          const z = a.points[s].z + (a.points[s + 1].z - a.points[s].z) * hit.t;
          // Within a metre of somebody's terminus this is a merge, not a crossing.
          if (ends.some((end) => Math.hypot(end.x - x, end.z - z) < 1)) continue;
          hits.push({ x, z });
        }
      }
      if (hits.length === 0) continue;
      const cx = hits.reduce((sum, hit) => sum + hit.x, 0) / hits.length;
      const cz = hits.reduce((sum, hit) => sum + hit.z, 0) / hits.length;
      const spread = hits.reduce((worst, hit) => Math.max(worst, Math.hypot(hit.x - cx, hit.z - cz)), 0);
      // The lower-priority road takes the hump; a motorway keeps its flat grade.
      // Same class is a genuine tie (two ramps), broken on plan order so the
      // result is deterministic rather than dependent on iteration accidents.
      const priorityA = ROAD_CLASSES[a.classId].priority;
      const priorityB = ROAD_CLASSES[b.classId].priority;
      const bOnTop = priorityB < priorityA || (priorityB === priorityA && j > i);
      out.push({
        x: cx,
        z: cz,
        radius: Math.max(minRadius, spread + minRadius * 0.5),
        upperKey: bOnTop ? b.key : a.key,
        lowerKey: bOnTop ? a.key : b.key,
      });
    }
  }
  return out;
};

/** Lay out an interchange. Pure; nothing here reads or writes the store. */
export const planInterchange = (spec: InterchangeSpec): InterchangePlan => {
  const local = layoutRoads(spec);
  const crossings = planCrossings(local);
  return {
    form: spec.form,
    roads: local.map((road) => ({ ...road, points: road.points.map((point) => place(point, spec)) })),
    crossings: crossings.map((crossing) => ({ ...crossing, ...place(crossing, spec) })),
    structure: spec.structure,
    material: spec.material,
    clearance: spec.clearance,
    maxGrade: spec.maxGrade,
  };
};

/**
 * Road entity payload for one planned road.
 *
 * A ramp is a **one-way road of the class it serves, at that class's narrowest
 * legal carriageway**, with the lane widened a little (real ramps are). Because
 * it goes through `applyRoadClass` and then only overrides
 * `lanes`/`oneWay`/`laneWidth`, it resolves through `resolveRoadProfile` exactly
 * like any authored road — which is what gives it edge lines, shoulders, drape
 * and a place in the graph without one line of ramp-specific geometry.
 *
 * The lane count is put through {@link rampLaneCount} *before* the width is
 * derived from it, so the two agree by construction. They did not: the request
 * was a hard-coded `1`, the resolver clamped it to the class minimum, and the
 * width left behind was read back as a lane squeeze.
 */
export const interchangeRoadData = (road: InterchangeRoad, points: number[][]): Record<string, unknown> => {
  const spec = ROAD_CLASSES[road.classId];
  const data = applyRoadClass({ primitive: 'road', points, closed: false }, road.classId);
  if (road.lanes !== null) {
    const lanes = Math.min(spec.maxLanes, Math.max(spec.minLanes, road.lanes));
    const laneWidth = spec.laneWidth + (road.role === 'ramp' ? RAMP_LANE_WIDTH_BONUS : 0);
    data.lanes = lanes;
    data.laneWidth = laneWidth;
    data.width = lanes * laneWidth + spec.shoulderWidth * 2;
  }
  data.oneWay = road.oneWay;
  return data;
};

export type EntityIdFactory = (key: string) => string;

/**
 * Materialise a plan: one road entity per planned road, plus one bridge entity
 * per crossing, wired to the two roads it separates.
 *
 * Pure, and takes its ids from a factory, so a test can build the same
 * entities the editor would and run them straight through
 * `buildRoadNetwork`.
 */
export const interchangeEntities = (
  plan: InterchangePlan,
  makeId: EntityIdFactory,
  parentId: string | null = null,
): EntityBase[] => {
  const idByKey = new Map<string, string>();
  const entities: EntityBase[] = plan.roads.map((road) => {
    const id = makeId(road.key);
    idByKey.set(road.key, id);
    const { position, points } = recenter(road.points);
    return {
      id,
      name: road.name,
      kind: 'road',
      parentId,
      visible: true,
      locked: false,
      position,
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      data: interchangeRoadData(road, points),
    };
  });

  plan.crossings.forEach((crossing, index) => {
    const upperEntityId = idByKey.get(crossing.upperKey);
    const lowerEntityId = idByKey.get(crossing.lowerKey);
    if (!upperEntityId || !lowerEntityId) return;
    entities.push({
      id: makeId(`overpass_${index}`),
      name: 'Overpass',
      kind: 'bridge',
      parentId,
      visible: true,
      locked: false,
      position: [crossing.x, 0, crossing.z],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      data: {
        primitive: 'overpass',
        structure: plan.structure,
        material: plan.material,
        type: plan.structure,
        roadId: upperEntityId,
        upperEntityId,
        lowerEntityId,
        clearance: plan.clearance,
        // The grade the layout sized its roads against. Leaving it off would let
        // the bridge fall back to its own default and derive a deck longer than
        // the road the layout laid for it.
        maxGrade: plan.maxGrade,
        separationRadius: Math.max(DEFAULT_SEPARATION_RADIUS, crossing.radius),
      },
    });
  });

  return entities;
};

// ---------------------------------------------------------------------------
// The composite
// ---------------------------------------------------------------------------

/**
 * The recipe an interchange is regrown from: everything about its *shape*, and
 * nothing about where it stands.
 *
 * Splitting placement out of the recipe is the whole trick. The root entity's
 * transform is the placement, so moving or rotating the interchange is an
 * ordinary gizmo drag on an ordinary entity — no bespoke "move the group" code
 * anywhere — while the recipe stays a small, stable, JSON-safe object that
 * survives a save, a reload and, crucially, a duplicate.
 */
export type InterchangeRecipe = Omit<InterchangeSpec, 'center' | 'rotation'>;

/** Value {@link CompositeKind} an interchange root declares. */
export const INTERCHANGE_COMPOSITE = 'interchange' as const;

/**
 * Bounds on a recipe read back from a payload.
 *
 * A saved project, an older build's file, or a hand-edited JSON can hand this
 * module any number at all, and the layout it drives feeds `overpassHalfLength`
 * — a quotient of a clearance by a grade. `maxGrade: 1e-9` there is a road two
 * hundred million metres long. Clamping on the way *in* means the generator
 * downstream never sees a value it was not designed for, which is the same
 * "ask for a bounded count before the loop" discipline `furnitureLimits.ts`
 * applies to the density loops.
 */
export const INTERCHANGE_RECIPE_BOUNDS = {
  /** Below 8 m a loop is not a road; above this it leaves any editor world. */
  loopRadius: { min: 8, max: 2_000 },
  rampGap: { min: 2, max: 500 },
  clearance: { min: 2, max: 50 },
  /** 0.5% is already an absurd ramp; 50% is a wall. */
  maxGrade: { min: 0.005, max: 0.5 },
} as const;

const clamp = (value: number, bounds: { readonly min: number; readonly max: number }): number =>
  Math.min(bounds.max, Math.max(bounds.min, value));

const finiteOr = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

/** The shape half of a spec. */
export const recipeFromSpec = (spec: InterchangeSpec): InterchangeRecipe => ({
  form: spec.form,
  mainlineClass: spec.mainlineClass,
  crossClass: spec.crossClass,
  loopRadius: spec.loopRadius,
  rampGap: spec.rampGap,
  clearance: spec.clearance,
  maxGrade: spec.maxGrade,
  structure: spec.structure,
  material: spec.material,
});

/** A recipe as a spec laid out at the origin — the composite's own frame. */
export const specFromRecipe = (recipe: InterchangeRecipe): InterchangeSpec => ({
  ...recipe,
  center: { x: 0, z: 0 },
  rotation: 0,
});

/**
 * Read a recipe off an entity payload, or `null` if there is not one there.
 *
 * Tolerant and clamping, for the same reason `readBusStops` is: this round-trips
 * through a saved project, and a file written by an older build must open. An
 * unrecognised form is the one thing it refuses — regrowing a "diamond" because
 * the file said "clover-leaf" would silently replace the author's interchange
 * with a different one.
 */
export const readInterchangeRecipe = (
  data: Readonly<Record<string, unknown>>,
): InterchangeRecipe | null => {
  const raw = data.interchange;
  if (typeof raw !== 'object' || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.form !== 'string' || !(INTERCHANGE_FORMS as readonly string[]).includes(record.form)) {
    return null;
  }
  const form = record.form as InterchangeForm;
  const defaults = defaultInterchangeSpec(form);
  return {
    form,
    mainlineClass: oneOf(record.mainlineClass, ROAD_CLASS_IDS, defaults.mainlineClass),
    crossClass: oneOf(record.crossClass, ROAD_CLASS_IDS, defaults.crossClass),
    loopRadius: clamp(finiteOr(record.loopRadius, defaults.loopRadius), INTERCHANGE_RECIPE_BOUNDS.loopRadius),
    rampGap: clamp(finiteOr(record.rampGap, defaults.rampGap), INTERCHANGE_RECIPE_BOUNDS.rampGap),
    clearance: clamp(finiteOr(record.clearance, defaults.clearance), INTERCHANGE_RECIPE_BOUNDS.clearance),
    maxGrade: clamp(finiteOr(record.maxGrade, defaults.maxGrade), INTERCHANGE_RECIPE_BOUNDS.maxGrade),
    structure: oneOf(record.structure, BRIDGE_STRUCTURE_IDS, defaults.structure),
    material: oneOf(record.material, BRIDGE_MATERIAL_IDS, defaults.material),
  };
};

export interface InterchangeComposite {
  /** The one row the author sees, and the transform the whole layout hangs off. */
  readonly root: EntityBase;
  /** Roads and overpasses, parented to the root and laid out in *its* frame. */
  readonly parts: readonly EntityBase[];
}

/**
 * An interchange as a root entity and its parts.
 *
 * The parts are planned at the origin with zero rotation and the placement is
 * put on the root, so `flattenComposites(root, ...parts)` reproduces exactly
 * what `planInterchange(spec)` describes — that equality is asserted in
 * `interchanges.test.ts`, and it is what lets every consumer keep reading plain
 * world-space roads while the author manipulates one object.
 */
export const interchangeComposite = (
  spec: InterchangeSpec,
  makeId: EntityIdFactory,
): InterchangeComposite => {
  const recipe = recipeFromSpec(spec);
  const rootId = makeId('root');
  const plan = planInterchange(specFromRecipe(recipe));
  return {
    root: {
      id: rootId,
      name: `${INTERCHANGE_LABELS[spec.form]} Interchange`,
      kind: COMPOSITE_ROOT_KIND,
      parentId: null,
      visible: true,
      locked: false,
      position: [spec.center.x, 0, spec.center.z],
      rotation: [0, spec.rotation, 0],
      scale: [1, 1, 1],
      data: {
        composite: INTERCHANGE_COMPOSITE,
        // A folder icon for something made of roads reads as an empty group; the
        // Layers panel takes `data.icon` ahead of the kind for exactly this.
        icon: 'road',
        interchange: recipe,
      },
    },
    parts: interchangeEntities(plan, makeId, rootId),
  };
};
