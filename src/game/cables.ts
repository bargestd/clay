// The overhead cables of a utility pole the game knocked down come down with it (docs/game/plan.md P5). Each detail
// chunk's cables (src/gen/roads.ts: per span three wires of eight segments, sixteen vertices a wire, three.js axes) are
// handed over as the chunk arrives (src/stream/layers.ts watchCables); a wire with an end where a pole stood that is
// now down (src/game/broken.ts) is hung again: from the end still up, down to the ground at the fallen pole's foot, as
// a slack wire lies (low most of the way, on the ground at the end); with both ends down, along the ground.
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
  const redo = (a: THREE.BufferAttribute) => {
    if (!drop(a.array as Float32Array, ground)) return;
    a.needsUpdate = true;
  };
  watchCables((key, a) => {
    if (!a) { held.delete(key); return; }
    held.set(key, a);
    if (broken.count) redo(a);
  });
  broken.onChange(() => {
    const r = 600 + CHUNK;
    for (const [key, a] of held) {
      const [cx, cy] = centreOf(key);
      if (Math.abs(cx - broken.lastX) < r && Math.abs(cy - broken.lastY) < r) redo(a);
    }
  });
}
