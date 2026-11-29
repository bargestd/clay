import * as THREE from 'three';
import { hairCollisionSdf } from '../head/headSdf';

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

/** World-space ray under a pointer event. */
export function eventRay(e: { clientX: number; clientY: number }, camera: THREE.Camera, canvas: HTMLCanvasElement): THREE.Ray {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray.clone();
}

/** First hit of a ray on meshes (three.js raycasting), or null. */
export function raycastMeshes(ray: THREE.Ray, objects: THREE.Object3D[]): THREE.Vector3 | null {
  raycaster.ray.copy(ray);
  raycaster.near = 0;
  raycaster.far = 10;
  const hit = raycaster.intersectObjects(objects, false)[0];
  return hit ? hit.point.clone() : null;
}

/** Sphere-trace a ray against the head's distance field. Returns the surface point or null. */
export function traceHead(origin: THREE.Vector3, dir: THREE.Vector3, maxDist = 3): THREE.Vector3 | null {
  let t = 0;
  const p = new THREE.Vector3();
  for (let i = 0; i < 160 && t < maxDist; i++) {
    p.copy(dir).multiplyScalar(t).add(origin);
    const d = hairCollisionSdf(p.x, p.y, p.z);
    if (d < 2e-4) return p;
    t += Math.max(d * 0.9, 2e-4);
  }
  return null;
}

/** Where the head surface is at a hairline coordinate: |azimuth| side `side` (±1), height y. */
export function headPointAt(azimuth: number, y: number, side = 1): THREE.Vector3 | null {
  const dir = new THREE.Vector3(-Math.sin(azimuth) * side, 0, -Math.cos(azimuth));
  const origin = dir.clone().multiplyScalar(-0.25).setY(y);
  return traceHead(origin, dir, 0.3);
}

/** Outward unit normal of the head surface at a point. */
export function headNormal(p: THREE.Vector3): THREE.Vector3 {
  const h = 3e-4;
  return new THREE.Vector3(
    hairCollisionSdf(p.x + h, p.y, p.z) - hairCollisionSdf(p.x - h, p.y, p.z),
    hairCollisionSdf(p.x, p.y + h, p.z) - hairCollisionSdf(p.x, p.y - h, p.z),
    hairCollisionSdf(p.x, p.y, p.z + h) - hairCollisionSdf(p.x, p.y, p.z - h),
  ).normalize();
}
