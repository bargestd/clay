// The surface under the pointer (the game's depth picker: one pixel read back), shared by every module's hit test
// for one click: each asks, the GPU is asked once.
import * as THREE from 'three';
import { host } from './host';

let last = { x: NaN, y: NaN, t: 0, p: null as THREE.Vector3 | null };

export function pickPoint(x: number, y: number): THREE.Vector3 | null {
  const now = performance.now();
  if (x === last.x && y === last.y && now - last.t < 250) return last.p;
  last = { x, y, t: now, p: host().pick(x, y) };
  return last.p;
}

/** the ground in the middle of the view (three.js coordinates), or 150 m ahead where it looks at none */
export function viewPoint(): [number, number, number] {
  const h = host(), r = h.canvas.getBoundingClientRect(), p = h.pick(r.left + r.width / 2, r.top + r.height / 2), c = h.camera.position, d = new THREE.Vector3();
  h.camera.getWorldDirection(d);
  const x = p?.x ?? c.x + d.x * 150, z = p?.z ?? c.z + d.z * 150;
  return [x, h.terrain.heightAt(x, -z), z];
}
