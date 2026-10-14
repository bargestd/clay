/**
 * The road **network**: authored roads → a nodes-and-edges graph.
 *
 * This is the module's primary output, not a rendering detail. A settlements
 * generator wants "which streets exist, how wide, what class, where do they
 * meet, and where is the kerb I should set plots back from" — it must not have
 * to re-derive any of that from ribbon geometry. So the graph is built first and
 * everything else (junction pads, the merged meshes, the export payload) is
 * derived *from* it.
 *
 * Topology is discovered, not authored. Three things create a node:
 *
 *  1. a road end — degree 1 unless something else lands on it;
 *  2. a road end that lands on another road's flank — a **T**, which splits the
 *     road it hit into two edges;
 *  3. two roads' interiors crossing — a **crossroads**, splitting both.
 *
 * plus roundabouts, which are nodes in their own right.
 *
 * Detection tolerances scale with the roads involved (`halfWidthA + halfWidthB +
 * slack`) rather than using one global radius: a motorway ending near an
 * arterial is touching it, whereas two tracks the same distance apart are not.
 *
 * Nothing here stores a height. Edge centrelines are XZ; consumers drape.
 *
 * ## No editor in here
 *
 * The input is {@link RoadInput}, not the sculptor's `EntityBase`. This module
 * is the most reusable thing the roads package has — the game needs exactly this
 * graph, built from a world document that contains no entities at all — and it
 * used to read `entity.data` itself, which chained the solver to the editor's
 * entity model and its Three.js transform stack. `networkFromEntities.ts` holds
 * that half now.
 */
import type { RoadClassId, RoadProfile } from '../roadClasses';
import type { RoadSurfaceId } from '../surfaces';
import type { PathFrame, PlanarPoint } from './roadPath';
import {
  closestPointOnPath,
  controlPointStations,
  frameAt,
  pathLength,
  resampleCenterline,
  trimFrames,
} from './roadPath';

export type JunctionKind = 'end' | 'link' | 't' | 'cross' | 'roundabout';

export interface RoadNode {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  kind: JunctionKind;
  /** Roundabouts only; 0 otherwise. */
  readonly radius: number;
  /** The roundabout entity this node came from, if any. */
  readonly entityId: string | null;
  readonly edgeIds: string[];
}

export interface RoadEdge {
  readonly id: string;
  /** The authored road entity this edge is a piece of. */
  readonly entityId: string;
  readonly name: string;
  readonly classId: RoadClassId;
  readonly profile: RoadProfile;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  /** Arc-length-uniform XZ stations. Never carries Y. */
  readonly frames: readonly PathFrame[];
  readonly length: number;
  /** True when the whole authored road is one closed loop with no junctions. */
  readonly loop: boolean;
  /**
   * Where this edge starts in the **authored road's** arc length.
   *
   * `frames` are re-based to `s = 0` when a road is split (see `trimFrames`), so
   * without this an edge cannot say which part of its parent it is. Anything
   * authored against the whole road — per-section marking styles today, speed
   * limits or surfacing runs tomorrow — needs it to map onto the edge.
   *
   * Optional only so that a *synthesised* edge (one that no authored road was
   * cut from) need not invent a parent parameterisation; every edge
   * {@link buildRoadNetwork} produces has both. Read it as `?? 0`.
   */
  readonly sourceStartS?: number;
  readonly sourceEndS?: number;
}

/**
 * The authored road behind a set of edges, as opposed to the edges themselves.
 *
 * Exposed because a split road's edges each carry a re-based arc length; a
 * consumer that authored something in *node* indices needs the parent's own
 * parameterisation to place it.
 */
export interface RoadSourceInfo {
  readonly entityId: string;
  readonly closed: boolean;
  readonly length: number;
  /**
   * Arc length of each authored control point, monotone; one extra trailing
   * entry on a closed road. See {@link controlPointStations}.
   */
  readonly controlStations: readonly number[];
}

export interface RoadNetwork {
  readonly nodes: readonly RoadNode[];
  readonly edges: readonly RoadEdge[];
  readonly nodeById: ReadonlyMap<string, RoadNode>;
  readonly edgeById: ReadonlyMap<string, RoadEdge>;
  /**
   * The authored roads the edges were cut from, keyed by entity id. Optional for
   * the same reason as {@link RoadEdge.sourceStartS}: a network assembled by
   * hand (a test fixture, a virtual crossing) has no authored sources.
   */
  readonly sourceById?: ReadonlyMap<string, RoadSourceInfo>;
  /** Entities that were skipped, with why — surfaced in the panel. */
  readonly skipped: readonly { readonly entityId: string; readonly reason: string }[];
}

export interface NetworkOptions {
  /** Along-path station spacing; normally the ground drape's step. */
  readonly step: number;
  /** Extra tolerance added to the two roads' half-widths when matching ends. */
  readonly slack?: number;
}

const DEFAULT_SLACK = 3;
/** A T is only a T if it lands clear of the through road's own ends. */
const MIN_INTERIOR_MARGIN = 2;

/**
 * One authored road, as this module needs it: an id, a name, world-space XZ
 * control points, and an already-resolved profile.
 *
 * This is the seam that keeps the graph builder free of the editor. It used to
 * take `EntityBase[]` and read `entity.data` itself, which bound the topology
 * solver — the most reusable thing in the module — to the sculptor's entity
 * model and its Three.js transform stack. Resolving an entity into one of these
 * is the *caller's* job (`networkFromEntities.ts` does it for the editor), so
 * the same solver serves a world document with no entities in it at all.
 */
export interface RoadInput {
  readonly id: string;
  readonly name: string;
  /** World space, already lifted out of any composite's frame. */
  readonly points: readonly PlanarPoint[];
  readonly closed: boolean;
  readonly profile: RoadProfile;
}

/** A roundabout: a node in its own right rather than a piece of ribbon. */
export interface RoundaboutInput {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export interface RoadNetworkInput {
  readonly roads: readonly RoadInput[];
  readonly roundabouts: readonly RoundaboutInput[];
}

interface RoadSource {
  readonly entityId: string;
  readonly name: string;
  readonly profile: RoadProfile;
  readonly closed: boolean;
  readonly frames: PathFrame[];
  readonly length: number;
  /** Arc length of each authored control point. */
  readonly controlStations: number[];
  /** Arc lengths this road must be cut at. */
  readonly splits: number[];
}

/** Sample the inputs into frames, reporting what could not be used. */
const collectSources = (
  roads: readonly RoadInput[],
  step: number,
): { sources: RoadSource[]; skipped: { entityId: string; reason: string }[] } => {
  const sources: RoadSource[] = [];
  const skipped: { entityId: string; reason: string }[] = [];
  for (const road of roads) {
    if (road.points.length < 2) {
      skipped.push({ entityId: road.id, reason: 'fewer than two control points' });
      continue;
    }
    const frames = resampleCenterline(road.points, road.closed, step);
    if (frames.length < 2) {
      skipped.push({ entityId: road.id, reason: 'control points collapse to a single position' });
      continue;
    }
    sources.push({
      entityId: road.id,
      name: road.name,
      profile: road.profile,
      closed: road.closed,
      frames,
      length: pathLength(frames),
      controlStations: controlPointStations(frames, road.points, road.closed),
      splits: [],
    });
  }
  return { sources, skipped };
};

/** Record a cut, ignoring one that duplicates a cut already recorded nearby. */
const addSplit = (source: RoadSource, s: number, tolerance: number): void => {
  if (s <= MIN_INTERIOR_MARGIN || s >= source.length - MIN_INTERIOR_MARGIN) return;
  for (const existing of source.splits) {
    if (Math.abs(existing - s) < tolerance) return;
  }
  source.splits.push(s);
};

/**
 * Endpoint-on-flank detection. Only the *ends* of a road can T into another; an
 * interior near-miss is two roads running close together, which is legitimate.
 */
const findTeeSplits = (sources: readonly RoadSource[], slack: number): void => {
  for (const arm of sources) {
    if (arm.closed) continue;
    const ends = [arm.frames[0], arm.frames[arm.frames.length - 1]];
    for (const through of sources) {
      if (through === arm) continue;
      const tolerance = arm.profile.surfaceHalfWidth + through.profile.surfaceHalfWidth + slack;
      for (const end of ends) {
        const hit = closestPointOnPath(through.frames, end.x, end.z);
        if (hit === null || hit.distance > tolerance) continue;
        addSplit(through, hit.s, tolerance);
      }
    }
  }
};

interface Segment {
  readonly source: RoadSource;
  readonly index: number;
}

/**
 * Interior crossings, bucketed on a uniform grid so the pairwise test only ever
 * runs on segments that share a cell. A town's network is thousands of segments;
 * the naive O(n²) pass is the one thing here that would actually be slow.
 */
const findCrossingSplits = (sources: readonly RoadSource[], slack: number): void => {
  const cell = 24;
  const buckets = new Map<string, Segment[]>();
  const key = (cx: number, cz: number) => `${cx}:${cz}`;
  for (const source of sources) {
    for (let index = 0; index < source.frames.length - 1; index += 1) {
      const a = source.frames[index];
      const b = source.frames[index + 1];
      const minCx = Math.floor(Math.min(a.x, b.x) / cell);
      const maxCx = Math.floor(Math.max(a.x, b.x) / cell);
      const minCz = Math.floor(Math.min(a.z, b.z) / cell);
      const maxCz = Math.floor(Math.max(a.z, b.z) / cell);
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        for (let cz = minCz; cz <= maxCz; cz += 1) {
          const id = key(cx, cz);
          const bucket = buckets.get(id);
          if (bucket) bucket.push({ source, index });
          else buckets.set(id, [{ source, index }]);
        }
      }
    }
  }
  for (const bucket of buckets.values()) {
    for (let i = 0; i < bucket.length; i += 1) {
      for (let j = i + 1; j < bucket.length; j += 1) {
        const left = bucket[i];
        const right = bucket[j];
        if (left.source === right.source) continue;
        const hit = segmentIntersection(
          left.source.frames[left.index],
          left.source.frames[left.index + 1],
          right.source.frames[right.index],
          right.source.frames[right.index + 1],
        );
        if (hit === null) continue;
        const tolerance = left.source.profile.surfaceHalfWidth + right.source.profile.surfaceHalfWidth + slack;
        addSplit(left.source, lerpS(left.source.frames, left.index, hit.t), tolerance);
        addSplit(right.source, lerpS(right.source.frames, right.index, hit.u), tolerance);
      }
    }
  }
};

const lerpS = (frames: readonly PathFrame[], index: number, t: number): number =>
  frames[index].s + (frames[index + 1].s - frames[index].s) * t;

/** Proper segment intersection on XZ; `null` when parallel or outside both spans. */
export const segmentIntersection = (
  a0: PlanarPoint,
  a1: PlanarPoint,
  b0: PlanarPoint,
  b1: PlanarPoint,
): { t: number; u: number } | null => {
  const ax = a1.x - a0.x;
  const az = a1.z - a0.z;
  const bx = b1.x - b0.x;
  const bz = b1.z - b0.z;
  const denominator = ax * bz - az * bx;
  if (Math.abs(denominator) < 1e-12) return null;
  const dx = b0.x - a0.x;
  const dz = b0.z - a0.z;
  const t = (dx * bz - dz * bx) / denominator;
  const u = (dx * az - dz * ax) / denominator;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u };
};

interface NodeSite {
  x: number;
  z: number;
  count: number;
  readonly id: string;
  readonly radius: number;
  readonly entityId: string | null;
  readonly fixed: boolean;
  readonly edgeIds: string[];
}

/**
 * Node registry: absorbs endpoints into an existing node when one is close
 * enough, otherwise opens a new one. Roundabouts are seeded first and are
 * `fixed`, so an arm attaches to the roundabout's real centre rather than
 * dragging it toward the arm.
 */
class NodeRegistry {
  private readonly sites: NodeSite[] = [];
  private counter = 0;

  seedRoundabout(site: RoundaboutInput): void {
    this.sites.push({
      x: site.x,
      z: site.z,
      count: 1,
      id: `n_ra_${site.id}`,
      radius: site.radius,
      entityId: site.id,
      fixed: true,
      edgeIds: [],
    });
  }

  /** Attach `(x, z)` to a node within `tolerance`, creating one if needed. */
  attach(x: number, z: number, tolerance: number): NodeSite {
    let best: NodeSite | null = null;
    let bestDistance = Infinity;
    for (const site of this.sites) {
      const distance = Math.hypot(site.x - x, site.z - z);
      // A roundabout captures anything that reaches its circulation ring.
      const reach = site.fixed ? Math.max(tolerance, site.radius + tolerance) : tolerance;
      if (distance <= reach && distance < bestDistance) {
        best = site;
        bestDistance = distance;
      }
    }
    if (best) {
      if (!best.fixed) {
        // Running mean keeps a four-way node centred on all four arms.
        best.x = (best.x * best.count + x) / (best.count + 1);
        best.z = (best.z * best.count + z) / (best.count + 1);
        best.count += 1;
      }
      return best;
    }
    this.counter += 1;
    const created: NodeSite = {
      x,
      z,
      count: 1,
      id: `n_${this.counter}`,
      radius: 0,
      entityId: null,
      fixed: false,
      edgeIds: [],
    };
    this.sites.push(created);
    return created;
  }

  all(): readonly NodeSite[] {
    return this.sites;
  }
}

const kindForDegree = (degree: number): JunctionKind => {
  if (degree <= 1) return 'end';
  if (degree === 2) return 'link';
  if (degree === 3) return 't';
  return 'cross';
};

/**
 * Build the graph. Pure: roads in, graph out — no entity model, no store, no
 * Three.js scene, which is what makes the topology directly testable and what
 * lets the game build a network from a world document.
 *
 * Composite flattening happens in the caller (see `networkFromEntities.ts`):
 * a part authored in its root's frame must be in world space before a single
 * centreline is sampled, and that is an editor concern.
 */
export const buildNetwork = (
  input: RoadNetworkInput,
  options: NetworkOptions,
): RoadNetwork => {
  const slack = options.slack ?? DEFAULT_SLACK;
  const { sources, skipped } = collectSources(input.roads, options.step);
  const roundabouts = input.roundabouts;

  findTeeSplits(sources, slack);
  findCrossingSplits(sources, slack);

  const registry = new NodeRegistry();
  for (const site of roundabouts) registry.seedRoundabout(site);

  const edges: RoadEdge[] = [];
  let edgeCounter = 0;

  for (const source of sources) {
    const cuts = [...source.splits].sort((a, b) => a - b);
    const bounds = [0, ...cuts, source.length];
    const tolerance = source.profile.surfaceHalfWidth * 2 + slack;
    // A closed road with no junction on it stays one loop edge; cutting it at an
    // arbitrary parameter would invent a node the author never drew.
    const loop = source.closed && cuts.length === 0;

    for (let index = 0; index < bounds.length - 1; index += 1) {
      const frames = trimFrames(source.frames, bounds[index], bounds[index + 1]);
      if (frames.length < 2) continue;
      const head = frames[0];
      const tail = frames[frames.length - 1];
      const fromSite = registry.attach(head.x, head.z, tolerance);
      const toSite = loop ? fromSite : registry.attach(tail.x, tail.z, tolerance);
      edgeCounter += 1;
      const edge: RoadEdge = {
        id: `e_${edgeCounter}`,
        entityId: source.entityId,
        name: source.name,
        classId: source.profile.classId,
        profile: source.profile,
        fromNodeId: fromSite.id,
        toNodeId: toSite.id,
        frames,
        length: pathLength(frames),
        loop,
        sourceStartS: bounds[index],
        sourceEndS: bounds[index + 1],
      };
      edges.push(edge);
      fromSite.edgeIds.push(edge.id);
      if (toSite !== fromSite) toSite.edgeIds.push(edge.id);
    }
  }

  const nodes: RoadNode[] = registry.all().map((site) => ({
    id: site.id,
    x: site.x,
    z: site.z,
    kind: site.entityId !== null ? 'roundabout' : kindForDegree(site.edgeIds.length),
    radius: site.radius,
    entityId: site.entityId,
    edgeIds: site.edgeIds,
  }));

  return {
    nodes,
    edges,
    nodeById: new Map(nodes.map((node) => [node.id, node])),
    edgeById: new Map(edges.map((edge) => [edge.id, edge])),
    sourceById: new Map(
      sources.map((source) => [
        source.entityId,
        {
          entityId: source.entityId,
          closed: source.closed,
          length: source.length,
          controlStations: source.controlStations,
        },
      ]),
    ),
    skipped,
  };
};

/** Heading (radians) of an edge leaving `nodeId`, measured from +X toward +Z. */
export const armHeading = (edge: RoadEdge, nodeId: string): number => {
  const atStart = edge.fromNodeId === nodeId;
  const frame = atStart ? edge.frames[0] : edge.frames[edge.frames.length - 1];
  // Always point *away* from the node.
  return atStart ? Math.atan2(frame.tz, frame.tx) : Math.atan2(-frame.tz, -frame.tx);
};

/** Signed smallest angle between two headings, in `(-π, π]`. */
export const angleDelta = (a: number, b: number): number => {
  let delta = a - b;
  while (delta <= -Math.PI) delta += Math.PI * 2;
  while (delta > Math.PI) delta -= Math.PI * 2;
  return delta;
};

// ---------------------------------------------------------------------------
// Consumer-facing export
// ---------------------------------------------------------------------------

/** Serializable node. Matches {@link RoadNode} minus the live profile objects. */
export interface RoadGraphNode {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly kind: JunctionKind;
  readonly radius: number;
  readonly edges: readonly string[];
}

export interface RoadGraphEdge {
  readonly id: string;
  readonly entityId: string;
  readonly from: string;
  readonly to: string;
  readonly roadClass: RoadClassId;
  /** Material the carriageway is built of — a consumer may want to match it. */
  readonly surface: RoadSurfaceId;
  readonly lanes: number;
  readonly laneWidth: number;
  /** Full paved width including shoulders — what a plot must clear. */
  readonly surfaceWidth: number;
  readonly shoulderWidth: number;
  readonly oneWay: boolean;
  readonly priority: number;
  readonly designSpeed: number;
  readonly length: number;
  /**
   * XZ centreline, decimated. **No Y**: the consumer resolves height from its own
   * ground, exactly as the game does for props.
   */
  readonly centerline: readonly PlanarPoint[];
}

export interface RoadGraphCarPark {
  readonly id: string;
  readonly polygon: readonly PlanarPoint[];
  readonly bays: number;
  readonly accessEdgeId: string | null;
}

/**
 * The payload another track consumes — the settlements generator, which wants
 * "which streets exist, how wide, where do they meet, and where is the kerb I
 * should set plots back from" without re-deriving any of it from ribbons.
 *
 * Versioned from day one because it crosses a team boundary; `formatVersion`
 * costs one integer and saves an archaeology session later.
 *
 * **It is not what a world document carries, though this comment used to say it
 * would be.** A `RoadGraph` is the *derived* network — roads already split at
 * their junctions, centrelines already decimated — and a document that stored
 * one would be storing the solver's output, which is the same defect as
 * shipping a baked heightfield: it drifts the moment the solver is tuned. The
 * document carries the *authored* form (`RoadsDocument` in
 * `src/world-format/types.ts`: control points, class, surface) and the graph is
 * rebuilt from it on load.
 */
export interface RoadGraph {
  readonly formatVersion: number;
  readonly nodes: readonly RoadGraphNode[];
  readonly edges: readonly RoadGraphEdge[];
  readonly carParks: readonly RoadGraphCarPark[];
}

export const ROAD_GRAPH_FORMAT_VERSION = 1;

/** Decimate a station list to roughly `spacing` apart, keeping both ends. */
export const decimateCenterline = (frames: readonly PathFrame[], spacing: number): PlanarPoint[] => {
  if (frames.length === 0) return [];
  const out: PlanarPoint[] = [{ x: frames[0].x, z: frames[0].z }];
  let lastS = frames[0].s;
  for (let index = 1; index < frames.length - 1; index += 1) {
    if (frames[index].s - lastS < spacing) continue;
    out.push({ x: frames[index].x, z: frames[index].z });
    lastS = frames[index].s;
  }
  const last = frames[frames.length - 1];
  out.push({ x: last.x, z: last.z });
  return out;
};

export const toRoadGraph = (
  network: RoadNetwork,
  carParks: readonly RoadGraphCarPark[] = [],
  centerlineSpacing = 4,
): RoadGraph => ({
  formatVersion: ROAD_GRAPH_FORMAT_VERSION,
  nodes: network.nodes.map((node) => ({
    id: node.id,
    x: node.x,
    z: node.z,
    kind: node.kind,
    radius: node.radius,
    edges: [...node.edgeIds],
  })),
  edges: network.edges.map((edge) => ({
    id: edge.id,
    entityId: edge.entityId,
    from: edge.fromNodeId,
    to: edge.toNodeId,
    roadClass: edge.classId,
    surface: edge.profile.surface,
    lanes: edge.profile.lanes,
    laneWidth: edge.profile.laneWidth,
    surfaceWidth: edge.profile.surfaceHalfWidth * 2,
    shoulderWidth: edge.profile.shoulderWidth,
    oneWay: edge.profile.oneWay,
    priority: edge.profile.priority,
    designSpeed: edge.profile.designSpeed,
    length: edge.length,
    centerline: decimateCenterline(edge.frames, centerlineSpacing),
  })),
  carParks,
});

export interface ClosestEdgeHit {
  readonly edge: RoadEdge;
  readonly s: number;
  readonly distance: number;
  readonly x: number;
  readonly z: number;
}

/**
 * Nearest point on any edge's centreline. Used to front a car park onto a road
 * and, for a settlements generator, to ask which street an arbitrary plot faces.
 */
export const closestEdgePoint = (network: RoadNetwork, x: number, z: number): ClosestEdgeHit | null => {
  let best: ClosestEdgeHit | null = null;
  for (const edge of network.edges) {
    const hit = closestPointOnPath(edge.frames, x, z);
    if (hit === null) continue;
    if (best === null || hit.distance < best.distance) {
      best = { edge, s: hit.s, distance: hit.distance, x: hit.x, z: hit.z };
    }
  }
  return best;
};

/**
 * A point on a road's kerb with the outward normal — the primitive a settlements
 * generator lays plots along. Provided here rather than left to the consumer so
 * "how far out is the kerb" has exactly one answer.
 */
export interface FrontageSample {
  readonly edgeId: string;
  readonly roadClass: RoadClassId;
  /** Arc length along the edge. */
  readonly s: number;
  readonly x: number;
  readonly z: number;
  /** Unit vector pointing away from the carriageway. */
  readonly nx: number;
  readonly nz: number;
  /** `-1` / `+1`: which flank of the centreline this sample is on. */
  readonly side: -1 | 1;
}

export interface FrontageOptions {
  /** Distance between samples along the road. */
  readonly spacing: number;
  /** Extra distance beyond the paved edge (pavement / verge). */
  readonly setback: number;
  /** Skip roads below this class priority (e.g. don't front onto a track). */
  readonly minPriority?: number;
}

export const sampleFrontages = (
  network: RoadNetwork,
  options: FrontageOptions,
): FrontageSample[] => {
  const minPriority = options.minPriority ?? 0;
  const spacing = Math.max(1, options.spacing);
  const out: FrontageSample[] = [];
  for (const edge of network.edges) {
    if (edge.profile.priority < minPriority) continue;
    const offset = edge.profile.surfaceHalfWidth + options.setback;
    const count = Math.floor(edge.length / spacing);
    for (let step = 0; step <= count; step += 1) {
      const frame = frameAt(edge.frames, Math.min(edge.length, step * spacing));
      for (const side of [-1, 1] as const) {
        out.push({
          edgeId: edge.id,
          roadClass: edge.classId,
          s: frame.s,
          x: frame.x + frame.nx * offset * side,
          z: frame.z + frame.nz * offset * side,
          nx: frame.nx * side,
          nz: frame.nz * side,
          side,
        });
      }
    }
  }
  return out;
};
