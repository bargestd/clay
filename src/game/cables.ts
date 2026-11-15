// The overhead cables of a utility pole the game knocked down come down with it (docs/game/plan.md P5). Each detail
// chunk's cables (src/gen/roads.ts: per span three wires of eight segments, sixteen vertices a wire, three.js axes) are
// handed over as the chunk arrives (src/stream/layers.ts watchCables); a wire with an end where a pole stood that is
// now down (src/game/broken.ts) is hung again: from the end still up, down to the ground at the fallen pole's foot, as
// a slack wire lies (low most of the way, on the ground at the end); with both ends down, along the ground. A wire with
// an end at a pole leant over (src/game/broken.ts leanAt; Kobina, 7 Nov 2026: "with their cable moved to match new
// position") has that end where the pole's top went, turned with it about its foot, and the wire moved with it, less
// and less towards its other end. Worked from the wires as they came each time (a pole leant again is not leant twice).
//
// Cost: nothing per frame. On a break, the wires of the chunks within 600 m of it (a few thousand ends, each a look in
// the broken grid), and those changed uploaded again; on a chunk's arrival while anything is down, its wires once.
import type * as THREE from 'three';
import { broken } from './broken';
import { watchCables } from '../stream/layers';
import { CHUNK } from './shared';

/** vertices a wire, floats a wire */
const WIRE = 16, WF = WIRE * 3;
/** an end this close (m, level) to a fallen pole hangs from it (the outer wires sit 0.62 m off the pole's line) */
const AT = 0.8;
/** a wire lying down: this far over the ground (m) */
const LIE = 0.04;

/** a pole's lean (broken.leanAt) and an end's move (x, y, z) */
const L = { x: 0, y: 0, dx: 0, dy: 0, a: 0 };
const DA = [0, 0, 0], DB = [0, 0, 0];

/** how far the wire's end at a[i] (x, y, z: three.js axes) goes with the pole leant as L says, turned about its foot
 *  (Rodrigues: about the level axis across the way it leant), into `out` */
function moved(a: Float32Array, i: number, ground: (x: number, y: number) => number, out: number[]): void {
  const fx = L.x, fy = ground(L.x, L.y), fz = -L.y;
  const vx = a[i] - fx, vy = a[i + 1] - fy, vz = a[i + 2] - fz;
  // (the axis: up x the way, in three's axes the way is (dx, 0, -dy))
  const kx = -L.dy, kz = -L.dx, c = Math.cos(L.a), s = Math.sin(L.a), kv = kx * vx + kz * vz;
  // k x v, with k = (kx, 0, kz)
  const cx = -kz * vy, cy = kz * vx - kx * vz, cz = kx * vy;
  out[0] = vx * c + cx * s + kx * kv * (1 - c) - vx;
  out[1] = vy * c + cy * s - vy;
  out[2] = vz * c + cz * s + kz * kv * (1 - c) - vz;
}

/** the wires of `a` with an end at a leant pole (not one down), moved with its top; whether any were */
function leanWires(a: Float32Array, ground: (x: number, y: number) => number): boolean {
  let changed = false;
  for (let o = 0; o + WF <= a.length; o += WF) {
    const ax = a[o], ay = -a[o + 2], bx = a[o + WF - 3], by = -a[o + WF - 1];
    const la = !broken.near(ax, ay, AT) && broken.leanAt(ax, ay, L, AT);
    if (la) moved(a, o, ground, DA); else DA.fill(0);
    const lb = !broken.near(bx, by, AT) && broken.leanAt(bx, by, L, AT);
    if (lb) moved(a, o + WF - 3, ground, DB); else DB.fill(0);
    if (!la && !lb) continue;
    for (let v = 0; v < WIRE; v++) {
      const i = o + v * 3, f = ((v + 1) >> 1) / 8;
      a[i] += DA[0] * (1 - f) + DB[0] * f;
      a[i + 1] += DA[1] * (1 - f) + DB[1] * f;
      a[i + 2] += DA[2] * (1 - f) + DB[2] * f;
    }
    changed = true;
  }
  return changed;
}

/** the wires of `a` tied to a fallen pole, hung again; whether any changed */
function drop(a: Float32Array, ground: (x: number, y: number) => number): boolean {
  let changed = false;
  for (let o = 0; o + WF <= a.length; o += WF) {
    // its ends: the first vertex and the last (east, up, -north)
    const ax = a[o], ay = -a[o + 2], bx = a[o + WF - 3], by = -a[o + WF - 1];
    const da = broken.near(ax, ay, AT), db = broken.near(bx, by, AT);
    if (!da && !db) continue;
    const top = da ? a[o + WF - 2] : a[o + 1];
    // the wire's nine points, f from its standing end (from a when b is down)
    for (let v = 0; v < WIRE; v++) {
      const i = o + v * 3, x = a[i], y = -a[i + 2];
      const f = ((v + 1) >> 1) / 8, u = da && !db ? 1 - f : f;
      const g = ground(x, y) + LIE;
      a[i + 1] = da && db ? g : Math.max(g, g + (top - g) * (1 - u) * (1 - u));
    }
    changed = true;
  }
  return changed;
}

/** from the game's start: the cables of the chunks as they come and go, and dropped as poles fall */
export function watchFallenCables(ground: (x: number, y: number) => number, centreOf: (key: number) => [number, number]): void {
  const held = new Map<number, THREE.BufferAttribute>();
  /** the wires as they came, of those changed */
  const orig = new WeakMap<THREE.BufferAttribute, Float32Array>();
  const redo = (a: THREE.BufferAttribute) => {
    const arr = a.array as Float32Array, was = orig.get(a);
    if (was) arr.set(was);
    else {
      const copy = arr.slice();
      const leant = leanWires(arr, ground), dropped = drop(arr, ground);
      if (!leant && !dropped) return;
      orig.set(a, copy);
      a.needsUpdate = true;
      return;
    }
    leanWires(arr, ground);
    drop(arr, ground);
    a.needsUpdate = true;
  };
  watchCables((key, a) => {
    if (!a) { held.delete(key); return; }
    held.set(key, a);
    if (broken.count || broken.leans) redo(a);
  });
  broken.onChange(() => {
    const r = 600 + CHUNK;
    for (const [key, a] of held) {
      const [cx, cy] = centreOf(key);
      if (Math.abs(cx - broken.lastX) < r && Math.abs(cy - broken.lastY) < r) redo(a);
    }
  });
}
