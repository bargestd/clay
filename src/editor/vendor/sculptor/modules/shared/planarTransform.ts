/**
 * The ground-plane half of a flat entity's transform, and the raycast that
 * inverts it.
 *
 * Roads, water outlines and every other authored-in-XZ shape share one
 * convention: the entity's rotation is a Y spin, its scale is XZ, and its
 * elevation is not part of the shape at all. Two helpers follow from that and
 * are wanted by every node editor, so they live here instead of once per
 * module — {@link entityXZMatrix} to draw a handle where a local node is, and
 * {@link rayToPlaneXZ} to turn the pointer back into a local node.
 */
import * as THREE from 'three';

/**
 * XZ-only transform for a flat entity: Y translation dropped, X/Z rotation
 * dropped, Y scale forced to 1.
 *
 * Dropping the Y translation is what makes the matrix safe to use in both
 * directions for node maths. A handle is drawn at a height the *renderer*
 * chooses (the ground drape for a road, the waterline for a lake), and the
 * pointer position that comes back is projected onto a horizontal plane at that
 * same height; folding the entity's own Y into the matrix as well would apply
 * it twice.
 */
export const entityXZMatrix = (entity: {
  position: readonly number[];
  rotation: readonly number[];
  scale: readonly number[];
}): THREE.Matrix4 => {
  const position = new THREE.Vector3(entity.position[0], 0, entity.position[2]);
  const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, entity.rotation[1], 0));
  const scale = new THREE.Vector3(entity.scale[0] || 1, 1, entity.scale[2] || 1);
  return new THREE.Matrix4().compose(position, quaternion, scale);
};

/**
 * Where a pointer ray crosses the horizontal plane at `planeY`.
 *
 * `null` when the ray runs parallel to the plane or would only meet it behind
 * the camera — dragging a handle while looking along the horizon must leave the
 * node where it is rather than fling it to the far edge of the world.
 *
 * `out` is an optional scratch vector: a drag calls this on every pointer move,
 * and the callers that care already own a reusable `Vector3`.
 */
export const rayToPlaneXZ = (
  ray: THREE.Ray,
  planeY: number,
  out: THREE.Vector3 = new THREE.Vector3(),
): THREE.Vector3 | null => {
  const t = (planeY - ray.origin.y) / ray.direction.y;
  if (!isFinite(t) || t < 0) return null;
  return out.copy(ray.origin).addScaledVector(ray.direction, t);
};
