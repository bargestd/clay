/**
 * Reading a road entity: which primitive it is, and where its authored route
 * sits in world space.
 *
 * The module owns three primitives and they all ride on the `road` entity kind,
 * discriminated by `data.primitive`. That is deliberate: `EntityKind` lives in
 * the editor core (`core/types.ts`), and a subsystem should not have to widen a
 * core union to add a shape. The hierarchy, gizmos, undo, save/load and
 * selection all work unchanged.
 */
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import { entityXZMatrix } from '../shared/planarTransform';
import type { PlanarPoint } from '../../../roads/three/roadPath';

/**
 * `signals` is not a shape — it is the network-wide **traffic control scheme**
 * (which junctions get signals, and their phase timings). It rides on the same
 * entity kind so that it appears in the Layers list, can be selected, undone
 * and saved like anything else; a config object with no entity behind it would
 * be invisible to the author, which is the bug this editor has already had.
 */
export const ROAD_PRIMITIVES = ['road', 'roundabout', 'carpark', 'signals'] as const;

export type RoadPrimitive = (typeof ROAD_PRIMITIVES)[number];

export const roadPrimitiveOf = (entity: EntityBase): RoadPrimitive => {
  const primitive = entity.data.primitive;
  return typeof primitive === 'string' && (ROAD_PRIMITIVES as readonly string[]).includes(primitive)
    ? (primitive as RoadPrimitive)
    : 'road';
};

/**
 * XZ-only transform for a road entity: Y is locked for move and scale, because
 * a road's elevation is never authored — it follows the ground (see
 * `groundDrape.ts`).
 *
 * Shared with the water-outline editor, which authors its ring under exactly
 * the same rule, so the definition lives in `modules/shared/planarTransform.ts`
 * and is re-exported here for the callers that have always imported it from the
 * roads module.
 */
export { entityXZMatrix };

/** Local `number[][]` control points → world XZ. */
export const localPointsToWorld = (
  points: readonly (readonly number[])[],
  matrix: THREE.Matrix4,
): PlanarPoint[] => {
  const scratch = new THREE.Vector3();
  return points.map((point) => {
    scratch.set(point[0], 0, point[2]).applyMatrix4(matrix);
    return { x: scratch.x, z: scratch.z };
  });
};

export const entityControlPoints = (entity: EntityBase): number[][] =>
  Array.isArray(entity.data.points) ? (entity.data.points as number[][]) : [];

/**
 * World-space control points of a spline road.
 *
 * `matrix` defaults to the entity's own transform, which is the whole story for
 * a free-standing road. A road that is *part of a composite* is authored in its
 * root's frame, so its caller passes `compositeWorldMatrix(...)` instead — see
 * `compositeGroup.ts`. The parameter exists rather than this function reaching
 * for the entity map because `compositeGroup` imports from here, and the reverse
 * import would be a cycle.
 */
export const entityWorldPoints = (
  entity: EntityBase,
  matrix: THREE.Matrix4 = entityXZMatrix(entity),
): PlanarPoint[] => localPointsToWorld(entityControlPoints(entity), matrix);

/**
 * World points → `{ position: centroid, points: local }`, so the transform gizmo
 * pivots at the road's centre. Y is dropped on the way in and out.
 */
export const recenter = (worldPoints: readonly PlanarPoint[]): {
  position: [number, number, number];
  points: number[][];
} => {
  let cx = 0;
  let cz = 0;
  for (const point of worldPoints) {
    cx += point.x;
    cz += point.z;
  }
  cx /= worldPoints.length;
  cz /= worldPoints.length;
  return {
    position: [cx, 0, cz],
    points: worldPoints.map((point) => [point.x - cx, 0, point.z - cz]),
  };
};

/** Uniform world radius of a roundabout entity (its scale is applied). */
export const roundaboutRadius = (entity: EntityBase): number => {
  const raw = typeof entity.data.radius === 'number' && Number.isFinite(entity.data.radius)
    ? entity.data.radius
    : 14;
  const scale = Math.max(Math.abs(entity.scale[0] || 1), Math.abs(entity.scale[2] || 1));
  return Math.max(6, raw * scale);
};
