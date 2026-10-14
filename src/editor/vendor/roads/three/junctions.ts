/**
 * Junctions: where arms meet, how far each is cut back, and what fills the hole.
 *
 * ## The approach — trim and fill
 *
 * Two ribbons crossing at grade produce a mess: doubled surface, z-fighting, and
 * lane paint running straight through the conflict area. So each arm is **cut
 * back** from the node and the gap is **filled** with one merged pad:
 *
 *  1. **Trim.** Arm *i* is cut back far enough to clear every arm it actually
 *     crosses: `halfWidth(j) / |sin(θi − θj)|`, the standard skew-crossing
 *     distance. Nearly-opposite arms (a through road) are excluded — they do not
 *     cross each other, and including them would send the trim to infinity as
 *     the sine went to zero.
 *  2. **Fill.** The pad is the convex hull of every arm's two surface corners at
 *     its trim station. For 3 and 4 arms at any reasonable angle that hull *is*
 *     the merged surface, with no notches and no gaps against the ribbons.
 *  3. **Marking break.** Nothing special is needed: markings are generated over
 *     the trimmed range, so they stop at the pad by construction. What is added
 *     is the paint a junction actually has — a stop line across every arm that
 *     loses priority, and the through road's centre line carried across the pad.
 *
 * ## Limits, stated rather than discovered
 *
 * - **No kerb radii.** The pad is a straight-edged hull, not a fillet arc. At a
 *   crossroads that is nearly what a real junction looks like; at a very skewed
 *   T the corner reads as a chamfer rather than a curve.
 * - **At grade only.** A junction forms wherever two roads cross in plan. Two
 *   roads at different elevations (a road over a road) will still merge — the
 *   editor has bridges for that, and a grade-separation test would need a
 *   height the route deliberately does not carry.
 * - **No turn lanes, no flares, no traffic-signal furniture.**
 * - **Roundabouts are explicit, not inferred.** An author drops a roundabout
 *   primitive and arms attach to it; the module never promotes a four-way node
 *   to a roundabout on its own, because the radius is a design decision.
 * - **Roads that pass straight through a roundabout** are not auto-split; the
 *   author splits them with the existing break tool. Only arms that *end* near
 *   one attach.
 */
import type { GroundHeightSampler } from '../groundDrape';
import { ROAD_MARKING_LIFT, ROAD_SURFACE_LIFT } from '../groundDrape';
import type { MeshBuilder } from './meshBuilder';
import type { Vec2 } from '../geometry2d';
import { emitDrapedConvexPolygon, emitMarking, emitTransverseBar } from './meshBuilder';
import { convexHull } from '../geometry2d';
import type { RoadProfile } from '../roadClasses';
import { ROAD_CLASSES, markingLayout, resolveRoadProfile, surfaceBands } from '../roadClasses';
import type { JunctionKind, RoadEdge, RoadNetwork } from './network';
import { angleDelta, armHeading } from './network';
import type { PathFrame } from './roadPath';
import { frameAt, framesFromPolyline } from './roadPath';
import { emitBandStrip } from './meshBuilder';

/** Arms closer than this to opposite are a through road, not a crossing pair. */
const COLLINEAR_TOLERANCE = 0.45;
/** Floor on the skew sine so a 5° crossing does not demand a 60 m trim. */
const MIN_SKEW_SINE = 0.34;
/** Breathing room between the pad edge and the arms it merges. */
const TRIM_MARGIN = 0.6;
const STOP_LINE_WIDTH = 0.4;
const STOP_LINE_SETBACK = 0.8;

export interface JunctionArm {
  readonly edgeId: string;
  /** True when the edge *starts* at this node (its frames point away from it). */
  readonly atStart: boolean;
  readonly heading: number;
  readonly profile: RoadProfile;
  /** Arc length removed from this edge's end at the node. */
  readonly trim: number;
}

export interface JunctionPlan {
  readonly nodeId: string;
  readonly kind: JunctionKind;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly arms: readonly JunctionArm[];
  /** Merged surface outline, world XZ. Empty for roundabouts (a ring instead). */
  readonly pad: readonly Vec2[];
  /** Arms that yield: everything below the node's top priority. */
  readonly stopArmEdgeIds: readonly string[];
  /** The two nearly-opposite arms whose centre line runs across the pad. */
  readonly through: readonly [string, string] | null;
}

export interface EdgeTrim {
  start: number;
  end: number;
}

export interface JunctionPlanning {
  readonly plans: readonly JunctionPlan[];
  /** Arc length to remove from each edge, keyed by edge id. */
  readonly trims: ReadonlyMap<string, EdgeTrim>;
}

/**
 * Trim distance for one arm: the furthest any crossing arm reaches along it.
 * Pure arithmetic on headings and half-widths — the piece worth unit-testing.
 */
export const armTrimDistance = (
  arm: { heading: number; halfWidth: number },
  others: readonly { heading: number; halfWidth: number }[],
): number => {
  // Zero floor on purpose: the trim exists to clear the arms this one *crosses*.
  // An arm that crosses nothing (two classes meeting end to end) is barely cut
  // back, and the pad is then just the short bridge between two widths.
  let required = 0;
  for (const other of others) {
    const delta = Math.abs(angleDelta(arm.heading, other.heading));
    // Same direction or opposite: not a crossing, no clearance needed.
    if (delta < COLLINEAR_TOLERANCE || delta > Math.PI - COLLINEAR_TOLERANCE) continue;
    const reach = other.halfWidth / Math.max(MIN_SKEW_SINE, Math.abs(Math.sin(delta)));
    if (reach > required) required = reach;
  }
  return required + TRIM_MARGIN;
};

/**
 * How far to cut an arm back so it meets a roundabout's ring.
 *
 * Measured in *distance from the centre*, not arc length from the node: a
 * roundabout node sits at the circle's centre, so an arm that already stops
 * short of the ring must not be cut at all, and one that runs into the middle
 * must lose exactly the part inside. Walking the arm outward from its junction
 * end handles curved approaches too.
 */
export const roundaboutTrim = (
  edge: RoadEdge,
  atStart: boolean,
  centerX: number,
  centerZ: number,
  radius: number,
): number => {
  const target = radius + TRIM_MARGIN;
  const frames = edge.frames;
  const count = frames.length;
  for (let step = 0; step < count; step += 1) {
    const frame = frames[atStart ? step : count - 1 - step];
    if (Math.hypot(frame.x - centerX, frame.z - centerZ) >= target) {
      return atStart ? frame.s : edge.length - frame.s;
    }
  }
  // The whole arm lies inside the ring; it is entirely consumed.
  return edge.length;
};

/** Frame at an arm's trimmed end, oriented pointing *away* from the node. */
const armFrame = (edge: RoadEdge, atStart: boolean, trim: number): PathFrame => {
  if (atStart) return frameAt(edge.frames, Math.min(trim, edge.length));
  const frame = frameAt(edge.frames, Math.max(0, edge.length - trim));
  return { ...frame, tx: -frame.tx, tz: -frame.tz, nx: frame.tz, nz: -frame.tx };
};

/**
 * Plan every junction in the network and return the trims the ribbon builder
 * must apply. Roundabout nodes trim to their ring instead of a hull.
 */
export const planJunctions = (network: RoadNetwork): JunctionPlanning => {
  const trims = new Map<string, EdgeTrim>();
  for (const edge of network.edges) trims.set(edge.id, { start: 0, end: 0 });
  const plans: JunctionPlan[] = [];

  for (const node of network.nodes) {
    const isRoundabout = node.kind === 'roundabout';
    if (node.edgeIds.length < 2 && !isRoundabout) continue;

    const incident = node.edgeIds
      .map((edgeId) => network.edgeById.get(edgeId))
      .filter((edge): edge is RoadEdge => edge !== undefined);
    // A roundabout with nothing attached is still a thing the author placed.
    if (incident.length === 0 && !isRoundabout) continue;

    const headings = incident.map((edge) => ({
      edge,
      atStart: edge.fromNodeId === node.id,
      heading: armHeading(edge, node.id),
      halfWidth: edge.profile.surfaceHalfWidth,
    }));

    const arms: JunctionArm[] = headings.map((entry, index) => {
      const others = headings.filter((_, other) => other !== index);
      const trim = isRoundabout
        ? roundaboutTrim(entry.edge, entry.atStart, node.x, node.z, node.radius)
        : armTrimDistance(entry, others);
      return {
        edgeId: entry.edge.id,
        atStart: entry.atStart,
        heading: entry.heading,
        profile: entry.edge.profile,
        trim,
      };
    });

    // A degree-2 node is two roads simply continuing into each other; only
    // merge them when they are genuinely different widths or classes, otherwise
    // a pad would appear in the middle of a straight street.
    if (!isRoundabout && arms.length === 2 && isContinuation(headings[0], headings[1])) {
      continue;
    }

    for (const arm of arms) {
      const trim = trims.get(arm.edgeId);
      if (!trim) continue;
      if (arm.atStart) trim.start = Math.max(trim.start, arm.trim);
      else trim.end = Math.max(trim.end, arm.trim);
    }

    const topPriority = Math.max(...arms.map((arm) => arm.profile.priority));
    const through = findThroughPair(arms);
    const pad = isRoundabout ? [] : padOutline(node, arms, incident);

    plans.push({
      nodeId: node.id,
      kind: node.kind,
      x: node.x,
      z: node.z,
      radius: node.radius,
      arms,
      pad,
      // Who yields. Everything entering a roundabout does. Otherwise the through
      // road keeps priority and every arm turning off it stops — which is the
      // rule that makes a T of three same-class streets mark correctly, where a
      // pure class comparison would have nobody stopping.
      stopArmEdgeIds: arms
        .filter((arm) => {
          if (isRoundabout) return true;
          if (through) return !isThrough(through, arm.edgeId);
          return arm.profile.priority < topPriority;
        })
        .map((arm) => arm.edgeId),
      through,
    });
  }

  clampTrims(network, trims);
  return { plans, trims };
};

const isContinuation = (
  a: { heading: number; halfWidth: number; edge: RoadEdge },
  b: { heading: number; halfWidth: number; edge: RoadEdge },
): boolean =>
  Math.abs(angleDelta(a.heading, b.heading)) > Math.PI - COLLINEAR_TOLERANCE
  && a.edge.classId === b.edge.classId
  && Math.abs(a.halfWidth - b.halfWidth) < 0.1;

const isThrough = (through: readonly [string, string] | null, edgeId: string): boolean =>
  through !== null && (through[0] === edgeId || through[1] === edgeId);

/**
 * The straightest, highest-class opposing pair — the road that keeps its
 * centre line (and its right of way) across the junction.
 */
const findThroughPair = (arms: readonly JunctionArm[]): readonly [string, string] | null => {
  let best: readonly [string, string] | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < arms.length; i += 1) {
    for (let j = i + 1; j < arms.length; j += 1) {
      const straightness = Math.abs(angleDelta(arms[i].heading, arms[j].heading));
      if (straightness < Math.PI - COLLINEAR_TOLERANCE) continue;
      if (arms[i].profile.classId !== arms[j].profile.classId) continue;
      const score = arms[i].profile.priority * 10 + straightness;
      if (score > bestScore) {
        bestScore = score;
        best = [arms[i].edgeId, arms[j].edgeId];
      }
    }
  }
  return best;
};

/** Convex hull of every arm's surface corners at its trim station. */
const padOutline = (
  node: { x: number; z: number },
  arms: readonly JunctionArm[],
  incident: readonly RoadEdge[],
): Vec2[] => {
  const corners: Vec2[] = [{ x: node.x, z: node.z }];
  for (const arm of arms) {
    const edge = incident.find((candidate) => candidate.id === arm.edgeId);
    if (!edge) continue;
    const frame = armFrame(edge, arm.atStart, arm.trim);
    const half = arm.profile.surfaceHalfWidth;
    corners.push(
      { x: frame.x + frame.nx * half, z: frame.z + frame.nz * half },
      { x: frame.x - frame.nx * half, z: frame.z - frame.nz * half },
    );
  }
  return convexHull(corners);
};

/**
 * A short edge trimmed at both ends can be consumed entirely. Scaling both
 * trims back proportionally keeps the pads meeting rather than leaving a hole
 * where the ribbon used to be.
 */
const clampTrims = (network: RoadNetwork, trims: Map<string, EdgeTrim>): void => {
  for (const edge of network.edges) {
    const trim = trims.get(edge.id);
    if (!trim) continue;
    const budget = edge.length * 0.9;
    const total = trim.start + trim.end;
    if (total > budget && total > 0) {
      const scale = budget / total;
      trim.start *= scale;
      trim.end *= scale;
    }
  }
};

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

export interface JunctionEmitOptions {
  readonly surfaces: MeshBuilder;
  readonly markings: MeshBuilder;
  readonly ground: GroundHeightSampler;
  readonly step: number;
  /** Grid used when draping pads and roundabout islands. */
  readonly cell: number;
}

/** Colour of a junction pad: the busiest arm's tarmac, so the merge reads as one road. */
const padColor = (arms: readonly JunctionArm[]): string => {
  let best = arms[0];
  for (const arm of arms) if (arm.profile.priority > best.profile.priority) best = arm;
  return best.profile.surfaceColor;
};

export const emitJunction = (
  plan: JunctionPlan,
  network: RoadNetwork,
  options: JunctionEmitOptions,
): void => {
  const { surfaces, markings, ground, step, cell } = options;
  if (plan.kind === 'roundabout') {
    // A roundabout renders even with nothing attached yet — the author has to be
    // able to see and size it before dragging roads into it.
    emitRoundabout(plan, network, options);
  } else if (plan.arms.length === 0) {
    return;
  } else if (plan.pad.length >= 3) {
    emitDrapedConvexPolygon(surfaces, plan.pad, padColor(plan.arms), ground, ROAD_SURFACE_LIFT, cell);
  }

  // Stop / give-way bars, on the approach half of every arm that yields.
  for (const arm of plan.arms) {
    if (!plan.stopArmEdgeIds.includes(arm.edgeId)) continue;
    const edge = network.edgeById.get(arm.edgeId);
    if (!edge) continue;
    const frame = armFrame(edge, arm.atStart, arm.trim + STOP_LINE_SETBACK);
    const profile = arm.profile;
    if (!profile.marked) continue;
    const from = profile.lanes === 1 || profile.oneWay
      ? -profile.carriagewayHalfWidth
      : Math.max(profile.medianWidth / 2, 0);
    emitTransverseBar(
      markings,
      frame,
      from,
      profile.carriagewayHalfWidth,
      STOP_LINE_WIDTH,
      ROAD_CLASSES[profile.classId].markingColor,
      ground,
      ROAD_SURFACE_LIFT + ROAD_MARKING_LIFT,
    );
  }

  // The through road's centre line continues across the pad, solid (no
  // overtaking through a junction) — the marking break applies to everything
  // else, not to the road with priority.
  if (plan.through && plan.kind !== 'roundabout') {
    const [aId, bId] = plan.through;
    const a = plan.arms.find((arm) => arm.edgeId === aId);
    const b = plan.arms.find((arm) => arm.edgeId === bId);
    const edgeA = network.edgeById.get(aId);
    const edgeB = network.edgeById.get(bId);
    if (a && b && edgeA && edgeB && a.profile.marked) {
      const frameA = armFrame(edgeA, a.atStart, a.trim);
      const frameB = armFrame(edgeB, b.atStart, b.trim);
      const bridge = framesFromPolyline([
        { x: frameA.x, z: frameA.z },
        { x: plan.x, z: plan.z },
        { x: frameB.x, z: frameB.z },
      ]);
      for (const marking of markingLayout(a.profile)) {
        if (marking.role !== 'centre') continue;
        emitMarking(
          markings,
          bridge,
          { ...marking, dash: null },
          ground,
          ROAD_SURFACE_LIFT + ROAD_MARKING_LIFT,
          step,
        );
      }
    }
  }
};

/** Stations around a circle, closed (last station repeats the first). */
export const circleFrames = (cx: number, cz: number, radius: number, step: number): PathFrame[] => {
  const count = Math.max(16, Math.ceil((Math.PI * 2 * radius) / Math.max(0.5, step)));
  const points: { x: number; z: number }[] = [];
  for (let index = 0; index <= count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    points.push({ x: cx + Math.cos(angle) * radius, z: cz + Math.sin(angle) * radius });
  }
  return framesFromPolyline(points);
};

/**
 * A roundabout: an annular carriageway plus a central island.
 *
 * Built from the same ribbon primitive as a road — the ring is just a closed
 * centreline — so the circulating carriageway gets real lanes and real paint
 * rather than a decal. The island is a draped polygon, so it follows the ground
 * like everything else.
 *
 * Not modelled: flared entries, splitter islands, marked circulating lanes
 * beyond the ring's own dividers, or any deflection geometry.
 */
const emitRoundabout = (
  plan: JunctionPlan,
  network: RoadNetwork,
  options: JunctionEmitOptions,
): void => {
  const { surfaces, markings, ground, step, cell } = options;
  const profile = plan.arms.length > 0
    ? plan.arms.reduce((best, arm) => (arm.profile.priority > best.profile.priority ? arm : best)).profile
    : resolveRoadProfile({ class: 'residential' });
  // Two circulating lanes of the busiest arm's class, but never so wide that the
  // island disappears — and capped so the ring's *outer* edge is exactly
  // `plan.radius`, which is what the arm trims were measured against.
  const ringWidth = Math.min(Math.max(6, profile.laneWidth * 2), plan.radius * 0.6);
  const centreRadius = plan.radius - ringWidth / 2;
  const frames = circleFrames(plan.x, plan.z, centreRadius, step);

  const ringProfile: RoadProfile = {
    ...profile,
    lanes: 2,
    laneWidth: ringWidth / 2,
    medianWidth: 0,
    shoulderWidth: 0,
    laneSpan: ringWidth,
    carriagewayHalfWidth: ringWidth / 2,
    surfaceHalfWidth: ringWidth / 2,
    oneWay: true,
  };
  for (const band of surfaceBands(ringProfile)) {
    emitBandStrip(surfaces, frames, band, ground, ROAD_SURFACE_LIFT);
  }
  for (const marking of markingLayout(ringProfile)) {
    emitMarking(markings, frames, marking, ground, ROAD_SURFACE_LIFT + ROAD_MARKING_LIFT, step);
  }

  // Connector aprons: an arm is trimmed to the ring but never *extended* to it,
  // so an author who stopped a road short would otherwise leave a visible gap.
  // Each arm's end cross-section is joined to the ring along the radial line.
  for (const arm of plan.arms) {
    const edge = network.edgeById.get(arm.edgeId);
    if (!edge) continue;
    const frame = armFrame(edge, arm.atStart, arm.trim);
    const half = arm.profile.surfaceHalfWidth;
    const apron: Vec2[] = [];
    for (const side of [-1, 1]) {
      apron.push({ x: frame.x + frame.nx * half * side, z: frame.z + frame.nz * half * side });
    }
    for (const side of [1, -1]) {
      const cx = frame.x + frame.nx * half * side - plan.x;
      const cz = frame.z + frame.nz * half * side - plan.z;
      const length = Math.max(1e-6, Math.hypot(cx, cz));
      apron.push({ x: plan.x + (cx / length) * plan.radius, z: plan.z + (cz / length) * plan.radius });
    }
    emitDrapedConvexPolygon(surfaces, apron, arm.profile.surfaceColor, ground, ROAD_SURFACE_LIFT, cell);
  }

  const islandRadius = Math.max(1, centreRadius - ringWidth / 2);
  const island: Vec2[] = [];
  const islandSegments = Math.max(12, Math.ceil(islandRadius));
  for (let index = 0; index < islandSegments; index += 1) {
    const angle = (index / islandSegments) * Math.PI * 2;
    island.push({ x: plan.x + Math.cos(angle) * islandRadius, z: plan.z + Math.sin(angle) * islandRadius });
  }
  emitDrapedConvexPolygon(surfaces, island, '#4b6135', ground, ROAD_SURFACE_LIFT * 0.6, cell);
};
