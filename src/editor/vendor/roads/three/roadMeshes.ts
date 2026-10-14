/**
 * The whole network → **two** buffer geometries.
 *
 * Every carriageway, shoulder, median, junction pad, roundabout ring, island,
 * car-park surface and apron lands in one `surfaces` buffer; every painted line,
 * stop bar and bay divider lands in one `markings` buffer. Both carry a `color`
 * vertex attribute, so per-class tarmac and per-role paint cost nothing extra.
 *
 * That is the performance story in one sentence: **a town's road network is two
 * draw calls, and adding a road adds vertices, not draw calls.** The alternative
 * — a mesh per road — puts one call on every street, pad and park, which is
 * exactly the draw-call-bound failure mode the game already measured (see the
 * repo's own perf notes: ~4300 draws is the bottleneck, not fill).
 *
 * Picking survives the merge: `surfaceOwners[triangleIndex]` names the entity
 * that emitted each triangle, so a raycast's `faceIndex` resolves to a selection
 * without splitting the buffer into material groups.
 */
import * as THREE from 'three';
import type { GroundDrape, GroundHeightSampler } from '../groundDrape';
import { ROAD_MARKING_LIFT, ROAD_SURFACE_LIFT } from '../groundDrape';
import { MeshBuilder, emitBandStrip, emitDrapedConvexPolygon, emitMarking, emitTransverseBar } from './meshBuilder';
import { clipConvex } from '../geometry2d';
import type { Vec2 } from '../geometry2d';
import { surfaceBands } from '../roadClasses';
import type { RoadProfile } from '../roadClasses';
import { closestPointOnPath, frameAt, framesFromPolyline, pathLength, trimFrames } from './roadPath';
import type { PathFrame } from './roadPath';
import { buildNetwork, closestEdgePoint, toRoadGraph } from './network';
import type { RoadGraph, RoadGraphCarPark, RoadNetwork, RoadNetworkInput } from './network';
import { emitJunction, planJunctions } from './junctions';
import { carParkLayout } from '../carPark';
import type { CarParkSpec } from '../carPark';
import { ROAD_SURFACES, slabGridBars, slabJointStations } from '../surfaces';
import type { RoadSurfaceSpec } from '../surfaces';
import { emitPaintedArea, paintedAreas, styledMarkingLayout } from './markingStyles';
import { edgeStyleWindows, roadStyleWindows } from './markingSpans';
import type { MarkingSpan, StyleWindow } from './markingSpans';
import type { MarkingStyle } from './markingStyles';
import { EMPTY_FURNITURE, buildRoadFurniture } from './furnitureMeshes';
import type { DrawnEdge, FurnitureBuildResult, PropBatch } from './furnitureMeshes';
import type { LimitNote } from '../furnitureLimits';
import type { RoadFurnitureConfig } from './furnitureConfig';
import type { SignalScheme } from './trafficSignals';

/** Bay dividers and outline paint are thinner than road markings. */
const BAY_LINE_WIDTH = 0.12;
const BAY_LINE_COLOR = '#d8d8d2';
/** A car park within this distance of a road gets an apron joining the two. */
const APRON_REACH = 12;

export interface RoadBuildStats {
  readonly nodes: number;
  readonly edges: number;
  readonly junctions: number;
  readonly carParks: number;
  readonly bays: number;
  readonly surfaceVertices: number;
  readonly surfaceTriangles: number;
  readonly markingVertices: number;
  readonly markingTriangles: number;
  /** Street furniture — kerbs, footways, stops, signals, planting. */
  readonly furniture: FurnitureBuildResult['stats'];
  /** Meshes uploaded for the entire network, instanced prop batches included. */
  readonly drawCalls: number;
  /** Every triangle the network puts on screen, props included. */
  readonly triangles: number;
  readonly buildMs: number;
}

export interface RoadBuildResult {
  readonly network: RoadNetwork;
  readonly graph: RoadGraph;
  readonly surfaces: THREE.BufferGeometry;
  readonly markings: THREE.BufferGeometry;
  /** Entity id per surface triangle, for raycast picking. */
  readonly surfaceOwners: readonly string[];
  /** One instanced batch per street-furniture archetype in use. */
  readonly props: readonly PropBatch[];
  /** Generation caps that actually bit, for the panel to surface. */
  readonly notes: readonly LimitNote[];
  readonly stats: RoadBuildStats;
}

/**
 * Transverse contraction joints across a concrete carriageway.
 *
 * They go in the *markings* buffer, not the surface one: a joint is a thin dark
 * line drawn over the slab at the same lift as the paint, so it composes with
 * whatever markings the section carries instead of fighting them for depth. A
 * no-op on asphalt (`slabLength === 0`), which is what keeps the default road
 * byte-identical to before surfaces existed.
 */
const emitSlabJoints = (
  markings: MeshBuilder,
  frames: readonly PathFrame[],
  profile: RoadProfile,
  surface: RoadSurfaceSpec,
  ground: GroundHeightSampler,
  lift: number,
): void => {
  if (!(surface.slabLength > 0) || !(surface.jointWidth > 0)) return;
  const half = profile.surfaceHalfWidth;
  for (const s of slabJointStations(pathLength(frames), surface.slabLength)) {
    emitTransverseBar(
      markings,
      frameAt(frames, s),
      -half,
      half,
      surface.jointWidth,
      surface.jointColor,
      ground,
      lift,
    );
  }
};

const localBounds = (polygon: readonly Vec2[]) => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const point of polygon) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.z < minZ) minZ = point.z;
    if (point.z > maxZ) maxZ = point.z;
  }
  return { minX, maxX, minZ, maxZ };
};

const worldPolygon = (local: readonly Vec2[], matrix: THREE.Matrix4): Vec2[] => {
  const scratch = new THREE.Vector3();
  return local.map((point) => {
    scratch.set(point.x, 0, point.z).applyMatrix4(matrix);
    return { x: scratch.x, z: scratch.z };
  });
};

/**
 * Build the network and its geometry. Called on an edit (entity change, terrain
 * change, quality change) — never per frame.
 */
/** Marking overrides a road carries, resolved out of wherever they were authored. */
export interface RoadStyleInput {
  readonly markingSpans: readonly MarkingSpan[];
  readonly defaultMarkingStyle: MarkingStyle;
}

/** A car park, already resolved into world space. */
export interface CarParkInput {
  readonly id: string;
  readonly spec: CarParkSpec;
  /** Places the park's local polygon in the world. */
  readonly matrix: THREE.Matrix4;
  readonly surface: RoadSurfaceSpec;
}

/**
 * Everything the geometry pass needs, with nothing left to look up.
 *
 * The editor resolves this from its entities (`roadMeshesFromEntities.ts`); the
 * game resolves it from a world document. Same reason `network.ts` takes
 * `RoadInput`: the mesh builder is shared, and a document has no entities in it.
 */
export interface RoadMeshInput {
  readonly network: RoadNetworkInput;
  /** Keyed by road id. A road with no entry gets the class's own markings. */
  readonly styles: ReadonlyMap<string, RoadStyleInput>;
  /** Keyed by road id. A road with no entry gets no street furniture. */
  readonly furniture: ReadonlyMap<string, RoadFurnitureConfig>;
  readonly signalScheme: SignalScheme | null;
  readonly carParks: readonly CarParkInput[];
}

export const buildRoadMeshes = (
  input: RoadMeshInput,
  drape: GroundDrape,
): RoadBuildResult => {
  const started = typeof performance !== 'undefined' ? performance.now() : 0;
  const network = buildNetwork(input.network, { step: drape.step });
  const { plans, trims } = planJunctions(network);

  const surfaces = new MeshBuilder();
  const markings = new MeshBuilder();
  const ground = drape.sample;
  const cell = Math.max(2, drape.spacing * 2);

  // --- carriageways -------------------------------------------------------
  // Style windows are a property of the *authored* road, so they are resolved
  // once per entity and then clipped onto each of the edges it was cut into.
  const roadWindows = new Map<string, readonly StyleWindow[]>();
  for (const [roadId, style] of input.styles) {
    // The windows are clipped against the road's *authored* control stations,
    // which only exist once the network has sampled it — so the caller supplies
    // the spans and this resolves them, rather than the other way round.
    const source = network.sourceById?.get(roadId);
    if (!source) continue;
    roadWindows.set(
      roadId,
      roadStyleWindows(style.markingSpans, style.defaultMarkingStyle, source.controlStations),
    );
  }

  const markingLift = ROAD_SURFACE_LIFT + ROAD_MARKING_LIFT;
  // Joints sit between the slab and the paint: a lane line crossing a joint at
  // the same height is two coplanar quads, which z-fights.
  const jointLift = ROAD_SURFACE_LIFT + ROAD_MARKING_LIFT * 0.5;
  // What each edge actually drew, handed to the furniture builder so kerbs and
  // footways run exactly as far as the carriageway does — re-deriving the trim
  // there would be a second copy of a rule that has to agree.
  const drawnEdges = new Map<string, DrawnEdge>();
  for (const edge of network.edges) {
    const trim = trims.get(edge.id) ?? { start: 0, end: 0 };
    const frames = edge.loop
      ? edge.frames
      : trimFrames(edge.frames, trim.start, edge.length - trim.end);
    if (frames.length < 2) continue;
    drawnEdges.set(edge.id, {
      frames,
      baseS: (edge.sourceStartS ?? 0) + (edge.loop ? 0 : trim.start),
    });
    surfaces.setOwner(edge.entityId);
    markings.setOwner(edge.entityId);
    const surface = ROAD_SURFACES[edge.profile.surface];
    surfaces.setRoughness(surface.roughness);
    for (const band of surfaceBands(edge.profile)) {
      emitBandStrip(surfaces, frames, band, ground, ROAD_SURFACE_LIFT);
    }
    emitSlabJoints(markings, frames, edge.profile, surface, ground, jointLift);

    // The drawn frames start `trim.start` past the edge's own start, which is
    // itself `sourceStartS` into the parent road — both offsets have to be
    // applied or a span lands in the wrong place on a trimmed, split road.
    const baseS = drawnEdges.get(edge.id)?.baseS ?? 0;
    const drawnLength = pathLength(frames);
    const windows = edgeStyleWindows(roadWindows.get(edge.entityId) ?? [], baseS, drawnLength);
    for (const window of windows) {
      const whole = window.fromS <= 1e-6 && window.toS >= drawnLength - 1e-6;
      const section = whole ? frames : trimFrames(frames, window.fromS, window.toS);
      if (section.length < 2) continue;
      for (const marking of styledMarkingLayout(edge.profile, window.style)) {
        emitMarking(markings, section, marking, ground, markingLift, drape.step);
      }
      for (const area of paintedAreas(edge.profile, window.style)) {
        emitPaintedArea(markings, section, area, ground, markingLift, drape.step);
      }
    }
  }

  // --- junctions ----------------------------------------------------------
  let junctionCount = 0;
  for (const plan of plans) {
    const node = network.nodeById.get(plan.nodeId);
    // Own the pad with a real entity so clicking a junction selects a road.
    const owner = node?.entityId
      ?? network.edgeById.get(plan.arms[0]?.edgeId ?? '')?.entityId
      ?? plan.nodeId;
    surfaces.setOwner(owner);
    markings.setOwner(owner);
    // A pad takes the surface of the arm whose colour it already takes (the
    // highest-priority one), so a concrete junction does not revert to tarmac's
    // specular half way through the intersection.
    const dominant = plan.arms.reduce<RoadProfile | null>(
      (best, arm) => (best === null || arm.profile.priority > best.priority ? arm.profile : best),
      null,
    );
    surfaces.setRoughness(dominant ? ROAD_SURFACES[dominant.surface].roughness : 1);
    emitJunction(plan, network, { surfaces, markings, ground, step: drape.step, cell });
    if (plan.arms.length >= 3 || plan.kind === 'roundabout') junctionCount += 1;
  }

  // --- car parks ----------------------------------------------------------
  const carParks: RoadGraphCarPark[] = [];
  let bayTotal = 0;
  for (const park of input.carParks) {
    const { id: parkId, spec, matrix, surface } = park;
    const layout = carParkLayout(spec);
    const outline = worldPolygon(spec.polygon, matrix);
    surfaces.setOwner(parkId);
    markings.setOwner(parkId);
    surfaces.setRoughness(surface.roughness);
    emitDrapedConvexPolygon(surfaces, outline, surface.carParkColor, ground, ROAD_SURFACE_LIFT, cell);

    // A car park is a slab *field*, not a ribbon, so its joints run both ways.
    // Each bar is clipped against the real outline before it is drawn, which is
    // what keeps a non-rectangular park's joints inside its own paint.
    for (const bar of slabGridBars(localBounds(spec.polygon), surface.slabLength, surface.jointWidth)) {
      const clipped = clipConvex(bar, spec.polygon);
      if (clipped.length < 3) continue;
      emitDrapedConvexPolygon(
        markings,
        worldPolygon(clipped, matrix),
        surface.jointColor,
        ground,
        ROAD_SURFACE_LIFT + ROAD_MARKING_LIFT * 0.5,
        cell,
      );
    }

    for (const divider of layout.dividers) {
      const line = worldPolygon(divider, matrix);
      emitMarking(
        markings,
        framesFromPolyline(line),
        { offset: 0, width: BAY_LINE_WIDTH, color: BAY_LINE_COLOR, role: 'lane', dash: null },
        ground,
        ROAD_SURFACE_LIFT + ROAD_MARKING_LIFT,
        drape.step,
      );
    }

    // Apron: joins the park to whichever road it fronts, if one is close enough.
    // Measured from the park's *outline*, not its centre — a big park whose edge
    // touches the kerb is adjacent even though its middle is 60 m away.
    // The park's world position is its matrix translation — columns 12 and 14
    // of a column-major 4×4 are x and z.
    const nearest = closestEdgePoint(network, matrix.elements[12], matrix.elements[14]);
    let accessEdgeId: string | null = null;
    if (nearest) {
      const ring = framesFromPolyline([...outline, outline[0]]);
      const anchor = closestPointOnPath(ring, nearest.x, nearest.z);
      const half = nearest.edge.profile.surfaceHalfWidth;
      if (anchor && anchor.distance - half < APRON_REACH) {
        accessEdgeId = nearest.edge.id;
        const reach = Math.max(1e-6, anchor.distance);
        const nx = (anchor.x - nearest.x) / reach;
        const nz = (anchor.z - nearest.z) / reach;
        const tx = nz;
        const tz = -nx;
        const span = Math.min(8, Math.max(3, nearest.edge.profile.laneWidth * 2));
        const apron: Vec2[] = [
          { x: nearest.x + nx * half - tx * span, z: nearest.z + nz * half - tz * span },
          { x: nearest.x + nx * half + tx * span, z: nearest.z + nz * half + tz * span },
          { x: anchor.x + tx * span, z: anchor.z + tz * span },
          { x: anchor.x - tx * span, z: anchor.z - tz * span },
        ];
        // The apron belongs to the park, so it is paved like the park.
        emitDrapedConvexPolygon(surfaces, apron, surface.carParkColor, ground, ROAD_SURFACE_LIFT, cell);
      }
    }

    bayTotal += layout.bayCount;
    carParks.push({ id: parkId, polygon: outline, bays: layout.bayCount, accessEdgeId });
  }

  // --- street furniture -----------------------------------------------------
  // Last, because it reads the drawn extent of every edge: kerbs must stop
  // where the carriageway stops, not where the untrimmed edge does.
  const furniture = buildRoadFurniture({
    furniture: input.furniture,
    signalScheme: input.signalScheme,
    network,
    plans,
    drawn: drawnEdges,
    drape,
    surfaces,
    markings,
  });

  const surfaceGeometry = surfaces.toGeometry();
  const markingGeometry = markings.toGeometry();
  const buildMs = (typeof performance !== 'undefined' ? performance.now() : 0) - started;
  const meshDraws = (surfaces.triangleCount > 0 ? 1 : 0) + (markings.triangleCount > 0 ? 1 : 0);

  return {
    network,
    graph: toRoadGraph(network, carParks),
    surfaces: surfaceGeometry,
    markings: markingGeometry,
    surfaceOwners: surfaces.triangleOwners,
    props: furniture.props,
    notes: furniture.notes,
    stats: {
      nodes: network.nodes.length,
      edges: network.edges.length,
      junctions: junctionCount,
      carParks: carParks.length,
      bays: bayTotal,
      surfaceVertices: surfaces.vertexCount,
      surfaceTriangles: surfaces.triangleCount,
      markingVertices: markings.vertexCount,
      markingTriangles: markings.triangleCount,
      furniture: furniture.stats,
      drawCalls: meshDraws + furniture.stats.propDrawCalls,
      triangles: surfaces.triangleCount + markings.triangleCount + furniture.stats.propTriangles,
      buildMs,
    },
  };
};

/** A build with no furniture at all — the shape tests and panels compare to. */
export const EMPTY_FURNITURE_STATS = EMPTY_FURNITURE.stats;
