// The surface under the pointer (the game's depth picker: one pixel read back), shared by every module's hit test
// for one click: each asks, the GPU is asked once.
import type * as THREE from 'three';
import { host } from './host';

let last = { x: NaN, y: NaN, t: 0, p: null as THREE.Vector3 | null };

export function pickPoint(x: number, y: number): THREE.Vector3 | null {
  const now = performance.now();
  if (x === last.x && y === last.y && now - last.t < 250) return last.p;
  last = { x, y, t: now, p: host().pick(x, y) };
  return last.p;
}
