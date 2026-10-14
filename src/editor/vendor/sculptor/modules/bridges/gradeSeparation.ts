/**
 * Grade separation: two roads that cross **without meeting**.
 *
 * The roads module discovers topology from plan geometry — two centrelines that
 * intersect become a node and both roads are split there (`roads/network.ts`,
 * `findCrossingSplits`). That is right for a town and wrong for a motorway: an
 * overpass crosses in plan and connects in no way at all. Its own source says so
 * explicitly ("At grade only… a grade-separation test would need a height the
 * route deliberately does not carry").
 *
 * That height now exists — it is the bridge's deck alignment — so this file
 * supplies the missing half. It does **not** edit the roads module. Instead:
 *
 *  1. the roads network is built exactly as before, splitting at the crossing;
 *  2. every crossing an author has marked grade-separated is looked up in the
 *     resulting graph, and the node is **dissolved**: the two halves of each
 *     road are stitched back into one edge and the node disappears.
 *
 * The result is a `RoadNetwork` in which the crossing is not a node, so
 * `planJunctions` finds no arms there and emits no pad, no stop line and no
 * merged surface — which is the observable property the tests pin.
 *
 * ### The interface this really wants
 *
 * Dissolving after the fact is correct but does redundant work: the road is
 * resampled, split, and re-joined. The clean version is a predicate on
 * `NetworkOptions`, owned by roads:
 *
 * ```ts
 * interface NetworkOptions {
 *   step: number;
 *   slack?: number;
 *   // Return true to suppress the split two roads would otherwise get here.
 *   isGradeSeparated?: (a: string, b: string, x: number, z: number) => boolean;
 * }
 * ```
 *
 * With that, `findCrossingSplits` skips the `addSplit` pair and nothing
 * downstream changes. Until it exists, {@link mergeGradeSeparatedNodes} is the
 * behaviour-equivalent post-pass and is the only thing bridges depends on.
 */
import type { EntityBase } from '@sculptor/core/types';
import type { JunctionKind, RoadEdge, RoadNetwork, RoadNode, NetworkOptions } from '../../../roads/three/network';
import { armHeading, angleDelta } from '../../../roads/three/network';
import { buildRoadNetwork } from '../roads/networkFromEntities';
import { flattenComposites } from '../roads/compositeGroup';
import type { PlanarPoint } from '../../../roads/three/roadPath';
import { framesFromPolyline, pathLength } from '../../../roads/three/roadPath';

/** How near a marked crossing a node has to be to count as that crossing. */
export const DEFAULT_SEPARATION_RADIUS = 24;

export interface GradeSeparation {
  /** The bridge entity that owns this separation. */
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  /** The road carried over the top — the one that gets the hump alignment. */
  readonly upperEntityId: string;
  /** The road that stays at grade underneath. */
  readonly lowerEntityId: string;
}

/**
 * Degree → node kind. Mirrors `roads/network.ts`'s own private `kindForDegree`;
 * dissolving a node changes its neighbours' degree, so the kinds have to be
 * recomputed with the same rule the roads module used to assign them.
 */
const kindForDegree = (degree: number): JunctionKind => {
  if (degree <= 1) return 'end';
  if (degree === 2) return 'link';
  if (degree === 3) return 't';
  return 'cross';
};

const farNodeOf = (edge: RoadEdge, nodeId: string): string =>
  edge.fromNodeId === nodeId ? edge.toNodeId : edge.fromNodeId;

/** Drop consecutive coincident points so the rejoined polyline has no zero segment. */
const dedupe = (points: readonly PlanarPoint[]): PlanarPoint[] => {
  const out: PlanarPoint[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && Math.hypot(point.x - last.x, point.z - last.z) < 1e-6) continue;
    out.push(point);
  }
  return out;
};

/**
 * Stitch two edges of the same road back into one across the node between them.
 *
 * The frames are rebuilt from the concatenated points rather than spliced:
 * `framesFromPolyline` re-derives arc length and the central-difference tangent,
 * so the joint gets the tangent of the curve *through* it instead of the two
 * one-sided tangents the split left behind. Splicing the frame arrays would
 * leave a kink in the tangent exactly where the deck needs to be smoothest.
 */
export const joinEdges = (a: RoadEdge, b: RoadEdge, nodeId: string): RoadEdge | null => {
  if (a.id === b.id) return null;
  // A closed loop pinned at this node has both ends here; stitching it would
  // produce a path that starts and ends at the same place with no node at all.
  if (a.fromNodeId === a.toNodeId || b.fromNodeId === b.toNodeId) return null;
  const asPoints = (edge: RoadEdge, nodeLast: boolean): PlanarPoint[] => {
    const points = edge.frames.map((frame) => ({ x: frame.x, z: frame.z }));
    const endsAtNode = edge.toNodeId === nodeId;
    return endsAtNode === nodeLast ? points : points.reverse();
  };
  const points = dedupe([...asPoints(a, true), ...asPoints(b, false)]);
  if (points.length < 2) return null;
  const frames = framesFromPolyline(points);
  return {
    id: `${a.id}~${b.id}`,
    entityId: a.entityId,
    name: a.name,
    classId: a.classId,
    profile: a.profile,
    fromNodeId: farNodeOf(a, nodeId),
    toNodeId: farNodeOf(b, nodeId),
    frames,
    length: pathLength(frames),
    loop: false,
  };
};

interface WorkNode {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly entityId: string | null;
  readonly edgeIds: Set<string>;
}

/**
 * Dissolve every marked crossing. Pure: a network in, a network out.
 *
 * Only a node where **both** named roads contribute exactly two edges is
 * dissolved. That is the definition of "they cross here and nothing else
 * happens": a road that ends at the node (one edge) is a T, and a T is a real
 * connection which no amount of deck height makes go away.
 */
export const mergeGradeSeparatedNodes = (
  network: RoadNetwork,
  separations: readonly GradeSeparation[],
): RoadNetwork => {
  if (separations.length === 0) return network;

  const edges = new Map<string, RoadEdge>(network.edges.map((edge) => [edge.id, edge]));
  const nodes = new Map<string, WorkNode>(
    network.nodes.map((node) => [
      node.id,
      { id: node.id, x: node.x, z: node.z, radius: node.radius, entityId: node.entityId, edgeIds: new Set(node.edgeIds) },
    ]),
  );

  for (const separation of separations) {
    // Every qualifying node in reach, not just the nearest: one elevated section
    // can span two intersections of the same pair (a flyover that dips inside a
    // loop ramp and back out), and leaving the second one as a junction would
    // put a give-way line in mid-air.
    const targets = [...nodes.values()].filter(
      (node) =>
        // A roundabout is an authored object, not an incidental crossing.
        node.entityId === null && Math.hypot(node.x - separation.x, node.z - separation.z) <= separation.radius,
    );
    for (const target of targets) dissolve(target, separation, nodes, edges);
  }

  const outNodes: RoadNode[] = [...nodes.values()].map((node) => ({
    id: node.id,
    x: node.x,
    z: node.z,
    kind: node.entityId !== null ? 'roundabout' : kindForDegree(node.edgeIds.size),
    radius: node.radius,
    entityId: node.entityId,
    edgeIds: [...node.edgeIds],
  }));
  const outEdges = [...edges.values()];

  return {
    nodes: outNodes,
    edges: outEdges,
    nodeById: new Map(outNodes.map((node) => [node.id, node])),
    edgeById: new Map(outEdges.map((edge) => [edge.id, edge])),
    skipped: network.skipped,
  };
};

/**
 * Stitch both roads back together across one node and delete it if nothing is
 * left attached. Mutates the working maps in place — this is the inner loop of
 * {@link mergeGradeSeparatedNodes} and nothing else may call it.
 */
const dissolve = (
  target: WorkNode,
  separation: GradeSeparation,
  nodes: Map<string, WorkNode>,
  edges: Map<string, RoadEdge>,
): void => {
  const incident = (entityId: string): RoadEdge[] =>
    [...target.edgeIds]
      .map((id) => edges.get(id))
      .filter((edge): edge is RoadEdge => edge !== undefined && edge.entityId === entityId);

  // Both roads must pass straight *through* before either is stitched. If one of
  // them only ends here it is a T — a real connection — and dissolving the other
  // road's half would leave that arm hanging off a node that no longer exists.
  const groups = [separation.upperEntityId, separation.lowerEntityId].map(incident);
  if (!groups.every((group) => group.length === 2)) return;

  for (const own of groups) {
    const [first, second] = own;
    const merged = joinEdges(first, second, target.id);
    if (merged === null) continue;

    const farFirst = nodes.get(farNodeOf(first, target.id));
    const farSecond = nodes.get(farNodeOf(second, target.id));
    if (!farFirst || !farSecond) continue;

    edges.delete(first.id);
    edges.delete(second.id);
    edges.set(merged.id, merged);
    target.edgeIds.delete(first.id);
    target.edgeIds.delete(second.id);
    farFirst.edgeIds.delete(first.id);
    farSecond.edgeIds.delete(second.id);
    farFirst.edgeIds.add(merged.id);
    farSecond.edgeIds.add(merged.id);
  }

  if (target.edgeIds.size === 0) nodes.delete(target.id);
};

/** Read the overpass bridge entities into separations. */
export const collectGradeSeparations = (entities: readonly EntityBase[]): GradeSeparation[] => {
  const out: GradeSeparation[] = [];
  for (const entity of entities) {
    if (entity.kind !== 'bridge' || !entity.visible) continue;
    const upperEntityId = entity.data.upperEntityId;
    const lowerEntityId = entity.data.lowerEntityId;
    if (typeof upperEntityId !== 'string' || typeof lowerEntityId !== 'string') continue;
    const radius = entity.data.separationRadius;
    out.push({
      id: entity.id,
      x: entity.position[0],
      z: entity.position[2],
      radius: typeof radius === 'number' && radius > 0 ? radius : DEFAULT_SEPARATION_RADIUS,
      upperEntityId,
      lowerEntityId,
    });
  }
  return out;
};

/**
 * The network a bridge-aware consumer should use: roads' own graph with every
 * marked crossing dissolved.
 */
export const buildSeparatedRoadNetwork = (
  entities: readonly EntityBase[],
  options: NetworkOptions,
): RoadNetwork => {
  // Flatten *before* the kind filter: the filter would otherwise drop the
  // composite roots and leave every interchange part sitting at its root's local
  // origin. Both halves — the roads and the separations — must read the same
  // world-space list, or a deck would dissolve a crossing that is not there.
  const world = flattenComposites(entities);
  return mergeGradeSeparatedNodes(
    buildRoadNetwork(
      world.filter((entity) => entity.kind === 'road'),
      options,
    ),
    collectGradeSeparations(world),
  );
};

export interface CrossingSite {
  readonly nodeId: string;
  readonly x: number;
  readonly z: number;
  /** Smallest angle between the two roads, radians in `(0, π/2]`. */
  readonly angle: number;
  /** Suggested carried road — see the rule below. */
  readonly upperEntityId: string;
  readonly lowerEntityId: string;
  readonly upperName: string;
  readonly lowerName: string;
}

/**
 * Crossings in the graph that *could* be grade-separated: a node where exactly
 * two roads meet and **both** pass straight through.
 *
 * "Exactly two" is as load-bearing as "pass through". A node where two roads
 * cross *and* a third one ends is not a crossing, it is a junction that happens
 * to have a crossing inside it: separating the pair would leave the third road's
 * arm attached to a node that no longer carries the surface it merges onto.
 * {@link dissolve} already refuses those — it only stitches when both named
 * roads contribute two edges, and leaves the node in place for the leftover arm
 * — so listing them here offered the author a button that quietly did nothing.
 * A generated trumpet produced three such offers.
 *
 * The suggested upper road is the **lower-priority** one. A motorway wants a
 * flat alignment far more than a residential street does, so the street takes
 * the hump. Ties break on the road that crosses more squarely staying below.
 * The author can swap them; this is a default, not a law.
 */
export const findSeparableCrossings = (network: RoadNetwork): CrossingSite[] => {
  const out: CrossingSite[] = [];
  for (const node of network.nodes) {
    if (node.entityId !== null || node.edgeIds.length !== 4) continue;
    const byEntity = new Map<string, RoadEdge[]>();
    for (const edgeId of node.edgeIds) {
      const edge = network.edgeById.get(edgeId);
      if (!edge) continue;
      const list = byEntity.get(edge.entityId);
      if (list) list.push(edge);
      else byEntity.set(edge.entityId, [edge]);
    }
    if (byEntity.size !== 2) continue;
    const through = [...byEntity.entries()].filter(([, list]) => list.length === 2);
    if (through.length !== 2) continue;
    const [[entityA, edgesA], [entityB, edgesB]] = through;
    const headingA = armHeading(edgesA[0], node.id);
    const headingB = armHeading(edgesB[0], node.id);
    const delta = Math.abs(angleDelta(headingA, headingB));
    const angle = Math.min(delta, Math.PI - delta);
    const aOnTop = edgesA[0].profile.priority <= edgesB[0].profile.priority;
    out.push({
      nodeId: node.id,
      x: node.x,
      z: node.z,
      angle,
      upperEntityId: aOnTop ? entityA : entityB,
      lowerEntityId: aOnTop ? entityB : entityA,
      upperName: aOnTop ? edgesA[0].name : edgesB[0].name,
      lowerName: aOnTop ? edgesB[0].name : edgesA[0].name,
    });
  }
  return out;
};

/**
 * Crossings the author could separate, in the scene as it is actually **drawn**.
 *
 * Visibility is the filter `buildRoadNetwork` deliberately leaves to its caller
 * (a test builds a graph with no store behind it), and this is the caller for
 * which it matters most: the Bridges panel turns every result into a button, and
 * a button that would drop an overpass onto roads nobody can see is an offer to
 * edit something invisible. Hiding an interchange produced exactly that — its
 * own deck stopped counting as a separation (decks already honour `visible`)
 * while its roads went on crossing, so the panel re-offered the crossing the
 * hidden overpass was already carrying.
 *
 * One function rather than the same three calls in the panel and in the scene:
 * those two must not be able to disagree about what is offerable.
 */
export const separableCrossings = (
  entities: readonly EntityBase[],
  options: NetworkOptions,
): CrossingSite[] =>
  findSeparableCrossings(
    buildSeparatedRoadNetwork(
      flattenComposites(entities).filter((entity) => entity.visible),
      options,
    ),
  );
