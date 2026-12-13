// The posed body's frame (moved from the Adam window's poser, src/editor/human/pose.ts, 6 Dec 2026, so a person
// posed outside the window stands and turns its head as it does in the window): the posed head's map from the rest, a
// street pose stood where the rest stands, and whether a pose moves the head.
import * as THREE from 'three';
import { B } from '../../npc/pose';
import { restPose } from '../../editor/rig/skeleton';
import { streetMatrices } from './ik';

/** the head moved from where the rest has it (1 mm or half a degree): its map from the rest is not the identity */
export function headMoved(m: THREE.Matrix4): boolean {
  const e = m.elements;
  const turn = Math.acos(Math.min(1, Math.max(-1, (e[0] + e[5] + e[10] - 1) / 2)));
  return Math.hypot(e[12], e[13], e[14]) > 0.001 || turn > Math.PI / 360;
}

/** a street pose moved as the street skeleton's rest stands from the bake's (its head's map from the rest at the rest
 *  pose, its move alone): every bone's matrix (3 × 4 by rows) the same move, the skin, the garments and the hair with
 *  it (the shoes' lift is the pose's own, kept) */
export function onRest(street: Float32Array, rest48: Float32Array, fromRest: Float32Array): Float32Array {
  const e = headMatrix(streetMatrices(rest48, restPose()), fromRest).elements;
  const out = street.slice();
  for (let o = 0; o + 11 < out.length; o += 12) { out[o + 3] -= e[12]; out[o + 7] -= e[13]; out[o + 11] -= e[14]; }
  return out;
}

/** the posed head's map from the rest: its street matrix after its rest-to-street map (both 3 × 4 by rows) */
export function headMatrix(street: Float32Array, fromRest: Float32Array, m = new THREE.Matrix4()): THREE.Matrix4 {
  const o = B.head * 12, S = new THREE.Matrix4(), F = new THREE.Matrix4();
  S.set(street[o], street[o + 1], street[o + 2], street[o + 3], street[o + 4], street[o + 5], street[o + 6], street[o + 7], street[o + 8], street[o + 9], street[o + 10], street[o + 11], 0, 0, 0, 1);
  F.set(fromRest[o], fromRest[o + 1], fromRest[o + 2], fromRest[o + 3], fromRest[o + 4], fromRest[o + 5], fromRest[o + 6], fromRest[o + 7], fromRest[o + 8], fromRest[o + 9], fromRest[o + 10], fromRest[o + 11], 0, 0, 0, 1);
  return m.multiplyMatrices(S, F);
}
