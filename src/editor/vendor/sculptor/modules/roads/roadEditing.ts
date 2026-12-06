/**
 * Authoring operations: everything that mutates a road entity.
 *
 * Split out from the scene so the geometry files stay pure (no store, no React)
 * and this file stays the only place that pushes history. Every operation here
 * writes **XZ only** — a control point's Y is always 0, because a road's
 * elevation is not authored data (see `groundDrape.ts`).
 */
import * as THREE from 'three';
import { nextId, useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { applyRoadClass, ROAD_CLASSES } from '../../../roads/roadClasses';
import type { RoadClassId } from '../../../roads/roadClasses';
import { DEFAULT_CAR_PARK, carParkSpecFromData, placeCarParkOnRoad, rectPolygon } from '../../../roads/carPark';
import { createGroundDrape, DEFAULT_TILE_SEGMENTS } from '../../../roads/groundDrape';
import { closestEdgePoint } from '../../../roads/three/network';
import { buildRoadNetwork } from './networkFromEntities';
import { entityXZMatrix, recenter } from './roadEntity';
import { compositeWorldMatrix, indexEntities } from './compositeGroup';
import {
  closestInsertion,
  deleteNode,
  insertNodeAt,
  MIN_PATH_NODES,
  segmentDistanceSq,
} from '../shared/pathNodes';
import type { PlanarPoint } from '../../../roads/three/roadPath';
import type { RoadSurfaceId } from '../../../roads/surfaces';
import type { MarkingStyle } from '../../../roads/three/markingStyles';
import { normalizeSpans, readMarkingSpans } from '../../../roads/three/markingSpans';
import { NEW_ROAD_FURNITURE, readSpeedRamps } from '../../../roads/three/furnitureConfig';
import { readBusStops } from '../../../roads/busStops';
import type { BusStopSpec } from '../../../roads/busStops';
import { DEFAULT_SIGNAL_SCHEME } from '../../../roads/three/trafficSignals';

const roadEntity = (
  overrides: Partial<EntityBase> & { data: Record<string, unknown> },
): EntityBase => ({
  id: nextId('road'),
  name: 'Road',
  kind: 'road',
  parentId: null,
  visible: true,
  locked: false,
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  ...overrides,
});

/**
 * Payload for a new road of `classId`. The class-derived half (class, type,
 * lanes, width) comes from {@link applyRoadClass} so creating a road and
 * re-classing one cannot drift apart.
 */
export const roadDataFor = (classId: RoadClassId, points: number[][]): Record<string, unknown> =>
  applyRoadClass(
    {
      primitive: 'road',
      oneWay: false,
      points,
      closed: false,
      // Newly authored streets come kerbed and paved. Roads that already exist
      // (and every test fixture) have no `furniture` key and keep the bare
      // defaults, so this changes nothing that has already been drawn — the same
      // discipline `surfaces.ts` follows for asphalt.
      furniture: { ...NEW_ROAD_FURNITURE },
    },
    classId,
  );

const defaultPoints = (worldSize: number): PlanarPoint[] => {
  const s = worldSize * 0.4;
  return [
    { x: -s, z: -s },
    { x: -s * 0.3, z: s * 0.2 },
    { x: s * 0.4, z: -s * 0.3 },
    { x: s, z: s },
  ];
};

/** Add a default draped spline road centred in the world. */
export const addSplineRoad = (classId: RoadClassId = 'residential'): void => {
  const state = useEditor.getState();
  const { position, points } = recenter(defaultPoints(state.heightfield.size));
  state.addEntity(
    roadEntity({
      name: ROAD_CLASSES[classId].label,
      position,
      data: roadDataFor(classId, points),
    }),
  );
};

/** Drop a roundabout at the world origin (or the centre of the current view). */
export const addRoundabout = (radius = 16): void => {
  const state = useEditor.getState();
  state.addEntity(
    roadEntity({
      name: 'Roundabout',
      data: { primitive: 'roundabout', radius },
    }),
  );
};

/** Drop a rectangular car park; `snapCarParkToNearestRoad` fronts it onto a road. */
export const addCarPark = (halfX = 20, halfZ = 15): void => {
  const state = useEditor.getState();
  state.addEntity(
    roadEntity({
      name: 'Car Park',
      data: {
        primitive: 'carpark',
        polygon: rectPolygon(halfX, halfZ).map((point) => [point.x, 0, point.z]),
        ...DEFAULT_CAR_PARK,
      },
    }),
  );
};

/**
 * Rotate and slide a car park so its near edge fronts the closest road.
 *
 * The network is rebuilt here rather than reused from the renderer: this runs on
 * a button press, and reaching into render state for it would couple the two.
 */
export const snapCarParkToNearestRoad = (carParkId: string): boolean => {
  const state = useEditor.getState();
  const entity = state.entities[carParkId];
  if (!entity) return false;
  const drape = createGroundDrape(
    state.heightfield,
    (state.entities['ground']?.data?.tileSegments as number | undefined) ?? DEFAULT_TILE_SEGMENTS,
  );
  const roads = Object.values(state.entities).filter((candidate) => candidate.kind === 'road');
  const network = buildRoadNetwork(roads, { step: drape.step });
  const hit = closestEdgePoint(network, entity.position[0], entity.position[2]);
  if (!hit || hit.distance < 1e-3) return false;

  const nx = (entity.position[0] - hit.x) / hit.distance;
  const nz = (entity.position[2] - hit.z) / hit.distance;
  const placement = placeCarParkOnRoad(carParkSpecFromData(entity.data), {
    edgeId: hit.edge.id,
    x: hit.x,
    z: hit.z,
    nx,
    nz,
    halfWidth: hit.edge.profile.surfaceHalfWidth,
  });
  state.pushHistory('Snap car park to road');
  state.updateEntity(carParkId, {
    position: placement.position,
    rotation: [0, placement.rotationY, 0],
  });
  return true;
};

/* ------------------------------- surfacing --------------------------------- */

/**
 * Local ↔ world for one road, with any composite root it belongs to folded in.
 *
 * Every operation below that takes a *world* coordinate from a raycast has to go
 * through this, not through the road's own transform: a ramp inside an
 * interchange is authored in the interchange's frame, so its own matrix maps its
 * points to the wrong place by exactly the interchange's placement.
 */
const roadWorldMatrix = (road: EntityBase): THREE.Matrix4 =>
  compositeWorldMatrix(road, indexEntities(Object.values(useEditor.getState().entities)));

/**
 * Merge a patch into a road's `data`, optionally opening an undo step.
 *
 * `label` is nullable, and `null` means **"a gesture already pushed the entry
 * this write belongs to"** — the same shape `patchOcean` uses, and the reason a
 * slider drag costs one undo step instead of sixty. A slider's `onChange` fires
 * on every pointer move, and a snapshot in this editor copies the whole
 * heightfield against a thirty-entry limit, so pushing per change evicts the
 * entire undo stack and replaces it with one gesture. The push belongs on the
 * slider's `onEditStart`, which fires once — see `ui/HistorySlider.tsx`.
 */
const patchRoad = (roadId: string, label: string | null, data: Record<string, unknown>): void => {
  const state = useEditor.getState();
  const road = state.entities[roadId];
  if (!road) return;
  if (label !== null) state.pushHistory(label);
  state.updateEntity(roadId, { data: { ...road.data, ...data } });
};

/** Set what a road or car park is paved with. Applies to the whole entity. */
export const setRoadSurface = (roadId: string, surface: RoadSurfaceId): void =>
  patchRoad(roadId, 'Road surface', { surface });

/** The marking style used wherever no per-section span claims the road. */
export const setDefaultMarkingStyle = (roadId: string, style: MarkingStyle): void =>
  patchRoad(roadId, 'Marking style', { markingStyle: style });

/**
 * Paint nodes `fromNode … toNode` of a road with `style`.
 *
 * Appended rather than merged, because {@link resolveSpanCoverage} resolves
 * overlaps last-wins and appending is exactly what "the author just painted
 * this" means. A span over the *same* two nodes replaces its predecessor
 * instead of stacking, so repeatedly trying styles on one section leaves one
 * span behind rather than a pile of dead ones.
 */
export const assignMarkingSpan = (
  roadId: string,
  fromNode: number,
  toNode: number,
  style: MarkingStyle,
): void => {
  const state = useEditor.getState();
  const road = state.entities[roadId];
  if (!road) return;
  const nodeCount = (road.data.points as number[][] | undefined)?.length ?? 0;
  const [span] = normalizeSpans([{ fromNode, toNode, style }], nodeCount);
  if (!span) return;
  const kept = readMarkingSpans(road.data).filter(
    (existing) => existing.fromNode !== span.fromNode || existing.toNode !== span.toNode,
  );
  patchRoad(roadId, 'Section markings', { markingSpans: [...kept, span] });
};

export const removeMarkingSpan = (roadId: string, index: number): void => {
  const state = useEditor.getState();
  const road = state.entities[roadId];
  if (!road) return;
  const spans = readMarkingSpans(road.data);
  if (index < 0 || index >= spans.length) return;
  patchRoad(roadId, 'Remove section markings', {
    markingSpans: spans.filter((_, position) => position !== index),
  });
};

export const clearMarkingSpans = (roadId: string): void =>
  patchRoad(roadId, 'Clear section markings', { markingSpans: [] });

/* ------------------------------- furniture --------------------------------- */

/**
 * Merge a partial furniture payload into a road.
 *
 * Shallow at the top level and one level down, so a panel control can write
 * `{ planting: { spacing } }` without having to re-send the species — and
 * without the nested spread being written out at every call site, which is
 * where a lost key would come from.
 *
 * `label` is nullable for the reason {@link patchRoad} documents: a slider
 * pushes its history entry once, from `onEditStart`, and passes `null` here for
 * every move of the drag that follows.
 */
export const patchRoadFurniture = (
  roadId: string,
  label: string | null,
  patch: Record<string, unknown>,
): void => {
  const state = useEditor.getState();
  const road = state.entities[roadId];
  if (!road) return;
  const current = (typeof road.data.furniture === 'object' && road.data.furniture !== null
    ? road.data.furniture
    : {}) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(patch)) {
    const existing = next[key];
    if (
      typeof value === 'object' && value !== null && !Array.isArray(value)
      && typeof existing === 'object' && existing !== null && !Array.isArray(existing)
    ) {
      next[key] = { ...(existing as Record<string, unknown>), ...(value as Record<string, unknown>) };
    } else {
      next[key] = value;
    }
  }
  patchRoad(roadId, label, { furniture: next });
};

/** Give a road the standard kerb-and-footway treatment in one press. */
export const applyStreetPreset = (roadId: string): void =>
  patchRoadFurniture(roadId, 'Kerbs and footways', { ...NEW_ROAD_FURNITURE });

/** Strip every piece of furniture off a road. */
export const clearRoadFurniture = (roadId: string): void =>
  patchRoad(roadId, 'Clear road furniture', { furniture: undefined });

const readFurnitureRecord = (data: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  typeof data.furniture === 'object' && data.furniture !== null
    ? (data.furniture as Record<string, unknown>)
    : {};

/**
 * Put a bus stop on a control point.
 *
 * Authored against a **node index**, like a marking span, so the stop travels
 * with the road when the author drags that point. Re-stopping the same node on
 * the same side replaces rather than stacks, matching `assignMarkingSpan`.
 */
export const addBusStop = (roadId: string, node: number, side: -1 | 1): void => {
  const state = useEditor.getState();
  const road = state.entities[roadId];
  if (!road) return;
  const nodeCount = (road.data.points as number[][] | undefined)?.length ?? 0;
  if (node < 0 || node >= nodeCount) return;
  const kept = readBusStops(readFurnitureRecord(road.data)).filter(
    (stop) => stop.node !== node || stop.side !== side,
  );
  const next: BusStopSpec[] = [...kept, { node, side }];
  patchRoadFurniture(roadId, 'Add bus stop', { busStops: next });
};

export const removeBusStop = (roadId: string, index: number): void => {
  const state = useEditor.getState();
  const road = state.entities[roadId];
  if (!road) return;
  const stops = readBusStops(readFurnitureRecord(road.data));
  if (index < 0 || index >= stops.length) return;
  patchRoadFurniture(roadId, 'Remove bus stop', {
    busStops: stops.filter((_, position) => position !== index),
  });
};

/**
 * Put a speed ramp on a control point (Ghana's paved table, kerb to kerb, its warning signs with it: src/workers/
 * drawnRoads.ts). Authored by node index, as a bus stop is; one a node.
 */
export const addSpeedRamp = (roadId: string, node: number): void => {
  const road = useEditor.getState().entities[roadId];
  if (!road) return;
  const nodeCount = (road.data.points as number[][] | undefined)?.length ?? 0;
  if (node < 0 || node >= nodeCount) return;
  const kept = readSpeedRamps(readFurnitureRecord(road.data)).filter((r) => r.node !== node);
  patchRoadFurniture(roadId, 'Add speed ramp', { speedRamps: [...kept, { node }].sort((a, b) => a.node - b.node) });
};

/** a speed ramp's look changed (its height, top width, steepness, width across: unset is Ghana's usual); `label` null
 *  while a slider moves (one undo for the drag) */
export const patchSpeedRamp = (roadId: string, node: number, patch: { high?: number; top?: number; slope?: number; across?: number }, label: string | null): void => {
  const road = useEditor.getState().entities[roadId];
  if (!road) return;
  const ramps = readSpeedRamps(readFurnitureRecord(road.data));
  if (!ramps.some((r) => r.node === node)) return;
  patchRoadFurniture(roadId, label, { speedRamps: ramps.map((r) => (r.node === node ? { ...r, ...patch } : r)) });
};

export const removeSpeedRamp = (roadId: string, node: number): void => {
  const road = useEditor.getState().entities[roadId];
  if (!road) return;
  const ramps = readSpeedRamps(readFurnitureRecord(road.data));
  if (!ramps.some((r) => r.node === node)) return;
  patchRoadFurniture(roadId, 'Remove speed ramp', { speedRamps: ramps.filter((r) => r.node !== node) });
};

/* --------------------------- traffic control scheme ------------------------ */

/**
 * Drop a traffic control scheme.
 *
 * One entity governs the whole network — signals are derived from junction
 * degree, not placed — but it is a real entity so it appears in Layers, can be
 * selected, and is saved and undone like anything else.
 */
export const addSignalScheme = (): void => {
  const state = useEditor.getState();
  state.addEntity(
    roadEntity({
      name: 'Traffic Signals',
      data: { primitive: 'signals', ...DEFAULT_SIGNAL_SCHEME },
    }),
  );
};

/**
 * Edit the scheme's plan. `label` is nullable — see {@link patchRoad} — so the
 * timing sliders can push once per drag rather than once per pointer move.
 */
export const patchSignalScheme = (
  schemeId: string,
  patch: Record<string, unknown>,
  label: string | null = 'Signal timing',
): void => patchRoad(schemeId, label, patch);

/* ------------------------------ control points ----------------------------- */

/**
 * A road's authored control points, or `null` when it has none to speak of.
 *
 * `data.points` is an untyped payload field and is legitimately **absent**: the
 * options bar renders a road whose whole payload is `{ primitive: 'road' }`
 * (`ui/toolOptionsRobustness.test.tsx` holds that line), and a button on that bar
 * has to refuse rather than throw on `undefined.length`. Reading through here is
 * what makes "refuse" the default for every operation below.
 */
const roadPoints = (road: EntityBase): number[][] | null =>
  Array.isArray(road.data.points) ? (road.data.points as number[][]) : null;

/** Append a control point, extrapolating the road's final heading. */
export const addRoadPoint = (roadId: string): void => {
  const state = useEditor.getState();
  const road = state.entities[roadId];
  if (!road) return;
  const source = roadPoints(road);
  if (source === null || source.length === 0) return;
  const points = source.map((point) => [...point]);
  state.pushHistory('Add road point');
  const last = points[points.length - 1];
  const previous = points[points.length - 2] ?? [last[0] - 20, 0, last[2]];
  points.push([last[0] + (last[0] - previous[0]), 0, last[2] + (last[2] - previous[2])]);
  state.updateEntity(roadId, { data: { ...road.data, points } });
};

/** Drop the last control point (keeps at least two). */
export const removeRoadPoint = (roadId: string): void => {
  const state = useEditor.getState();
  const road = state.entities[roadId];
  if (!road) return;
  const points = roadPoints(road);
  if (points === null || points.length <= MIN_PATH_NODES) return;
  state.pushHistory('Remove road point');
  state.updateEntity(roadId, { data: { ...road.data, points: points.slice(0, -1) } });
};

/**
 * Insert a control point on the nearest segment to a world XZ.
 *
 * The point written is the **clicked** position, not its projection onto the
 * segment: a double-click on the ribbon means "put a node here and let me pull
 * the road to it", and snapping it to the centreline first would throw away the
 * lateral half of the gesture. (A water outline wants the opposite — the
 * projection, so the ring's shape does not jump — which is why
 * {@link closestInsertion} hands back both and the caller decides.)
 */
export const insertRoadPointAt = (roadId: string, worldX: number, worldZ: number): void => {
  const state = useEditor.getState();
  const road = state.entities[roadId];
  if (!road) return;
  const points = roadPoints(road);
  if (points === null) return;
  const local = new THREE.Vector3(worldX, 0, worldZ).applyMatrix4(roadWorldMatrix(road).invert());
  const hit = closestInsertion(points, local.x, local.z, road.data.closed === true);
  if (!hit) return;
  state.pushHistory('Add road point');
  state.updateEntity(roadId, {
    data: { ...road.data, points: insertNodeAt(points, hit.index, local.x, local.z) },
  });
};

/** Remove the control point at `index` (keeps at least two). */
export const deleteRoadPoint = (roadId: string, index: number): void => {
  const state = useEditor.getState();
  const road = state.entities[roadId];
  if (!road) return;
  const source = roadPoints(road);
  if (source === null) return;
  const points = deleteNode(source, index, MIN_PATH_NODES);
  if (!points) return;
  state.pushHistory('Delete road point');
  state.updateEntity(roadId, { data: { ...road.data, points } });
};

/**
 * Run one shape pass over a road's own control points, as one undo entry.
 *
 * The two exports below differ by a label and a function; everything that makes
 * them *authoring operations* rather than maths is here, in one place:
 *
 * - **Refused below {@link MIN_PATH_NODES}**, matching {@link deleteRoadPoint} —
 *   and refused outright for a payload carrying no `points`, which is a shape
 *   the options bar really renders.
 * - **One history entry**, through {@link patchRoad}.
 * - **The road's own frame, and nothing but `data.points`.** The points stay in
 *   whatever frame they are authored in and `position` is not touched.
 *   Recentring would turn one edit into a transform change as well — on a
 *   composite's ramp, against the wrong parent, since a part is authored in its
 *   root's frame. (The paint stroke recentres for the opposite reason: it starts
 *   from world points and has no frame of its own yet.)
 *
 * That these exist at all is step 3 of `README.md`'s menu how-to: the pure
 * helpers below had three callers and no store-writing counterpart, so a context
 * menu could only have offered them by editing an entity from the menu layer.
 * The drift that guards against is always the same one — "the panel's version is
 * undoable and the menu's is not".
 */
const reshapeRoad = (
  roadId: string,
  label: string,
  reshape: (points: readonly number[][]) => number[][],
): void => {
  const road = useEditor.getState().entities[roadId];
  if (!road) return;
  const points = roadPoints(road);
  if (points === null || points.length < MIN_PATH_NODES) return;
  patchRoad(roadId, label, { points: reshape(points) });
};

/**
 * Relax a road's control points toward the line through their neighbours.
 *
 * {@link smoothPath} — the Laplacian pass with pinned endpoints that the paint
 * stroke, `river/riverDrawing.ts` and `terrain/landmass/drawCoastline.ts` all
 * run. `amount` ∈ [0, 1] buys iterations, not step size.
 */
export const smoothRoad = (roadId: string, amount = 0.5): void =>
  reshapeRoad(roadId, 'Smooth road', (points) => smoothPath(points, amount));

/**
 * Thin a road down to the control points its shape actually needs.
 *
 * Douglas–Peucker on XZ ({@link simplifyXZ}): a point survives only if dropping
 * it would move the road by more than `tolerance` metres. It is the pass a
 * painted stroke already gets on the way in, offered here for the roads that
 * never had it — one drawn in spline mode, one imported, or one edited into more
 * nodes than it earns. Both ends always survive, so a road that came in at or
 * above {@link MIN_PATH_NODES} cannot be simplified below it.
 *
 * Node-indexed furniture is **renumbered by nobody**: a marking span or a bus
 * stop whose node no longer exists is clamped by `normalizeSpans` and skipped by
 * `busBaysOnRoad`, exactly as after a {@link deleteRoadPoint}. That is part of
 * why the pass is one undo entry — undo is the way back.
 */
export const simplifyRoad = (roadId: string, tolerance = 2): void =>
  reshapeRoad(roadId, 'Simplify road', (points) => simplifyXZ(points, tolerance));

/* ------------------------------- break / split ----------------------------- */

let activeHandle: { roadId: string; index: number } | null = null;

export const setActiveRoadHandle = (roadId: string, index: number): void => {
  activeHandle = { roadId, index };
};

export const getActiveRoadHandle = (): { roadId: string; index: number } | null => activeHandle;

/** Split the road at the active control point into two separate open roads. */
export const breakRoadAtActive = (): void => {
  if (!activeHandle) return;
  const state = useEditor.getState();
  const road = state.entities[activeHandle.roadId];
  if (!road) return;
  let points = (road.data.points as number[][]).map((point) => [...point]);
  if (points.length < 2) return;
  // An endpoint cannot split anything; fall back to the middle, inserting a
  // midpoint first when the road is only two points long.
  let index = activeHandle.index;
  if (index <= 0 || index >= points.length - 1) {
    if (points.length >= 3) {
      index = Math.floor(points.length / 2);
    } else {
      points = [points[0], [(points[0][0] + points[1][0]) / 2, 0, (points[0][2] + points[1][2]) / 2], points[1]];
      index = 1;
    }
  }
  state.pushHistory('Break road');
  // The road's *own* matrix, not the composite one: both halves stay in whatever
  // frame the road was already authored in, so breaking a ramp leaves two ramps
  // inside the interchange rather than two roads that jumped to world space.
  const matrix = entityXZMatrix(road);
  const toWorld = (point: number[]): PlanarPoint => {
    const vector = new THREE.Vector3(point[0], 0, point[2]).applyMatrix4(matrix);
    return { x: vector.x, z: vector.z };
  };
  const head = recenter(points.slice(0, index + 1).map(toWorld));
  const tail = recenter(points.slice(index).map(toWorld));
  state.updateEntity(road.id, {
    position: head.position,
    data: { ...road.data, points: head.points, closed: false },
  });
  state.addEntity(
    roadEntity({
      name: `${road.name} B`,
      // Half of a composite's part is still part of that composite.
      parentId: road.parentId,
      position: tail.position,
      data: { ...road.data, points: tail.points, closed: false },
    }),
  );
};

/* --------------------------- freehand road painting ------------------------ */

let recording: string | null = null;
let rawPath: number[][] = [];
let straightMode = false;
let splineMode = false;

/** The road currently being painted, if any. Read by the scene to skip it. */
export const recordingRoadId = (): string | null => recording;

/** Laplacian smoothing of an XZ polyline; endpoints pinned. `amount` ∈ [0, 1]. */
export const smoothPath = (path: readonly number[][], amount: number): number[][] => {
  const out = path.map((point) => [...point]);
  if (out.length <= 2 || amount <= 0) return out;
  const iterations = Math.max(1, Math.round(amount * 5));
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    for (let index = 1; index < out.length - 1; index += 1) {
      out[index][0] = (out[index - 1][0] + out[index][0] * 2 + out[index + 1][0]) / 4;
      out[index][2] = (out[index - 1][2] + out[index][2] * 2 + out[index + 1][2]) / 4;
    }
  }
  return out;
};

/**
 * Douglas–Peucker simplification on XZ: thins a dense stroke down to clean
 * control points so the Catmull-Rom stays tidy.
 */
export const simplifyXZ = (path: readonly number[][], tolerance: number): number[][] => {
  if (path.length <= 2) return path.map((point) => [...point]);
  const toleranceSq = tolerance * tolerance;
  const keep = new Array<boolean>(path.length).fill(false);
  keep[0] = true;
  keep[path.length - 1] = true;
  const stack: [number, number][] = [[0, path.length - 1]];
  while (stack.length) {
    const [lo, hi] = stack.pop()!;
    let maxDistance = 0;
    let pivot = -1;
    for (let index = lo + 1; index < hi; index += 1) {
      const distance = segmentDistanceSq(path[index], path[lo], path[hi]);
      if (distance > maxDistance) {
        maxDistance = distance;
        pivot = index;
      }
    }
    if (maxDistance > toleranceSq && pivot > 0) {
      keep[pivot] = true;
      stack.push([lo, pivot], [pivot, hi]);
    }
  }
  return path.filter((_, index) => keep[index]).map((point) => [...point]);
};

const strokeToControlPoints = (
  raw: readonly number[][],
  straight: boolean,
  smoothing: number,
  spacing: number,
): number[][] => {
  if (straight) return raw.map((point) => [...point]);
  if (splineMode) return smoothPath(raw, smoothing);
  return simplifyXZ(smoothPath(raw, smoothing), Math.max(1.5, spacing * 0.4));
};

/** Begin a freehand road. `straight` (Ctrl/⌘ held) makes it a single segment. */
export const roadPaintStart = (straight = false): void => {
  const state = useEditor.getState();
  recording = nextId('road');
  rawPath = [];
  straightMode = straight;
  // "spline" mode keeps every sampled point so the curve hugs the mouse path.
  splineMode = !straight && state.roadPaint.spline;
  state.addEntity(
    roadEntity({
      id: recording,
      name: straight ? 'Straight Road' : 'Painted Road',
      data: roadDataFor('residential', []),
    }),
  );
};

/** Append a sampled world point (throttled by `roadPaint.spacing`). */
export const roadPaintAppend = (x: number, z: number): void => {
  if (!recording) return;
  const state = useEditor.getState();
  const { spacing, smoothing } = state.roadPaint;
  if (straightMode) {
    if (rawPath.length === 0) rawPath.push([x, 0, z]);
    rawPath = [rawPath[0], [x, 0, z]];
  } else {
    const last = rawPath[rawPath.length - 1];
    if (last && Math.hypot(x - last[0], z - last[2]) < spacing) return;
    rawPath.push([x, 0, z]);
  }
  const entity = state.entities[recording];
  if (!entity) return;
  state.updateEntity(recording, {
    data: { ...entity.data, points: strokeToControlPoints(rawPath, straightMode, smoothing, spacing) },
  });
};

/** Finish recording: recentre the cleaned control points, or discard the stroke. */
export const roadPaintEnd = (): void => {
  if (!recording) return;
  const state = useEditor.getState();
  const { spacing, smoothing } = state.roadPaint;
  const id = recording;
  recording = null;
  if (rawPath.length < 2) {
    state.removeEntities([id]);
    rawPath = [];
    return;
  }
  const control = strokeToControlPoints(rawPath, straightMode, smoothing, spacing);
  const { position, points } = recenter(control.map((point) => ({ x: point[0], z: point[2] })));
  const entity = state.entities[id];
  if (entity) state.updateEntity(id, { position, data: { ...entity.data, points } });
  rawPath = [];
};
