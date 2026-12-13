// A thing held in a hand (12 Dec 2026: the railway's flagman and his red flag, docs/research/railways README D5): any
// three.js object carried rigidly by a hand's street bone in each pose drawn, as the worn jewellery is carried
// (figure.ts posedWatchers, wardrobe/jewellery/placed.ts), with the hand closed round it over every clip (the rig's
// grip, rig/controller.ts pose.setGrip; Clay's clips have no fingers, so a hand left to them holds a flat palm out).
//
// The grip, found on the body's own street rest (the rig's 48 joints: the wrist, and the knuckles of the index, the
// middle and the little finger): its middle a little in from the knuckles toward the palm, in the closed fingers; the
// held thing's +Y across the knuckles from the little finger toward the index (a stick held in a fist stands out
// past the thumb), its +Z out of the palm, +X along the hand from the wrist. An object made with its handle along +Y
// through its origin is held by that handle; `at` moves it along the handle (m, + toward its +Y end).
//
// Cost: nothing a frame; at each pose drawn, one 4 × 4 product (the hand's matrix by the grip's).
import * as THREE from 'three';
import { B, FINGER_NAMES } from '../npc/pose';
import type { Human } from './spawn';
import type { StagePose } from './figure';

export type Hand = 'handL' | 'handR';
export interface HoldOptions {
  /** the fingers' and the thumb's curl round the handle (°): a fist round a stick by default */
  fingers?: number; thumb?: number;
  /** the held thing moved along its handle (m, + toward its +Y end) */
  at?: number;
}

/** the first street joint of finger `f` (FINGER_NAMES' number) of a side (0 left): the fingers follow Clay's 18 bones,
 *  each side's thumb and four fingers, three joints each (npc/pose.ts) */
const knuckle = (side: number, f: number) => 18 + side * 15 + f * 3;
const INDEX = FINGER_NAMES.indexOf('index'), MIDDLE = FINGER_NAMES.indexOf('middle'), PINKY = FINGER_NAMES.indexOf('pinky'), THUMB = FINGER_NAMES.indexOf('thumb');

export class Held {
  /** the thing's place in the hand at the street rest (the body's own space) */
  private readonly grip = new THREE.Matrix4();
  private readonly hand: Hand;
  private readonly bone: number;
  private readonly watch = (p: StagePose | null) => this.place(p);
  private dead = false;

  constructor(readonly human: Human, readonly object: THREE.Object3D, hand: Hand = 'handR', o: HoldOptions = {}) {
    const info = human.info;
    if (!info) throw new Error('held: the person has no rig yet (hold once spawn has answered)');
    this.hand = hand;
    this.bone = hand === 'handL' ? B.handL : B.handR;
    const side = hand === 'handL' ? 0 : 1, J = info.street;
    const at = (j: number) => new THREE.Vector3(J[j * 3], J[j * 3 + 1], J[j * 3 + 2]);
    const wrist = at(this.bone), index = at(knuckle(side, INDEX)), middle = at(knuckle(side, MIDDLE)), pinky = at(knuckle(side, PINKY)), thumb = at(knuckle(side, THUMB));
    // (along the hand, across the knuckles toward the index, out of the palm: the thumb's root is on the palm's side)
    const x = middle.clone().sub(wrist).normalize();
    const y = index.clone().sub(pinky);
    y.addScaledVector(x, -y.dot(x)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    if (z.dot(thumb.clone().sub(wrist)) < 0) z.negate();
    // (the handle in the closed fingers: a little short of the knuckles, toward the palm)
    const span = middle.distanceTo(wrist);
    const mid = wrist.clone().addScaledVector(x, span * 0.95).addScaledVector(z, span * 0.32).addScaledVector(y, o.at ?? 0);
    this.grip.makeBasis(x, y, z).setPosition(mid);
    human.rig?.pose.setGrip(side ? 'R' : 'L', { fingers: o.fingers ?? 92, thumb: o.thumb ?? 55 });
    object.matrixAutoUpdate = false;
    human.figure.garments.add(object);
    human.figure.posedWatchers.add(this.watch);
    this.place(null);
  }

  private readonly m = new THREE.Matrix4();
  /** carried by the hand's bone in the pose drawn (its street matrix, street rest to pose); at rest, the grip itself */
  private place(p: StagePose | null): void {
    if (this.dead) return;
    const o = this.object;
    const s = p?.street;
    if (!s) o.matrix.copy(this.grip);
    else {
      const k = this.bone * 12;
      this.m.set(s[k], s[k + 1], s[k + 2], s[k + 3], s[k + 4], s[k + 5], s[k + 6], s[k + 7], s[k + 8], s[k + 9], s[k + 10], s[k + 11], 0, 0, 0, 1);
      o.matrix.multiplyMatrices(this.m, this.grip);
    }
    o.matrixWorldNeedsUpdate = true;
  }

  /** let go: the thing taken out of the hand (not disposed: it is the caller's), the hand to the clips again */
  release(): void {
    if (this.dead) return;
    this.dead = true;
    this.human.figure.posedWatchers.delete(this.watch);
    this.object.removeFromParent();
    this.human.rig?.pose.setGrip(this.hand === 'handL' ? 'L' : 'R', null);
  }
}
