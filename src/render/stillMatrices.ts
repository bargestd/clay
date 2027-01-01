// Only what moved has its place in the world worked out again. three does it for every object every frame as soon as one thing above it looks after its own matrix (its updateMatrix
// raises the flag whether or not anything changed), and the scene itself does: some 0.9 ms of the main thread a frame on High for a city that stands still (30 Dec 2026,
// tools/perf/cpuprof.mjs). Here one that looks after its own counts as moved only when its matrix came out another; one written by hand raises its flag, as three asks. And what is
// under a group said to be still (`still`) is not even visited while the group itself stands: the mall is 4,500 of the scene's 5,900 objects, and none of its goods ever move.
import * as THREE from 'three';

type Kept = THREE.Object3D & { kept_?: Float64Array; still_?: number; loose_?: boolean; under_?: THREE.Object3D | null };
/** the scene it is for (the game's): the editors' own scenes, and whatever is asked by itself, go three's way */
let of: THREE.Object3D | null = null, within = false;
let was: ((this: THREE.Object3D, force?: boolean) => void) | null = null;

function changed(o: Kept): boolean {
  const e = o.matrix.elements, k = o.kept_;
  if (!k) { o.kept_ = Float64Array.from(e); return true; }
  for (let i = 0; i < 16; i++) if (e[i] !== k[i]) { k.set(e); return true; }
  return false;
}

/** told of each thing whose place in the world was just worked out (src/core/scene: its boxes), by the scene's round or by its own `updateMatrixWorld`: a flown jet is placed that way, and
 *  its lamps were left out of the picture from the tower, their box still at the stand it had left (1 Jan 2027) */
let placed: ((o: THREE.Object3D) => void) | null = null;
export function onPlaced(f: (o: THREE.Object3D) => void): void { placed = f; }

/** nothing under it moves but with it: its things are placed once, and again if one is put in or `still` is said again */
export function still(o: THREE.Object3D): void {
  const k = o as Kept; if (k.still_ === undefined) o.addEventListener('childadded', () => { k.still_ = 1; });
  k.still_ = 1;
}

/** what is under it is written by hand without a flag (the model editor's drawings): all of it is worked out again every time, as three does */
export function loose(o: THREE.Object3D): void { (o as Kept).loose_ = true; }

/** in place of three's own for that scene; null gives three's back */
export function stillMatrices(scene: THREE.Object3D | null): void {
  const P = THREE.Object3D.prototype; of = scene;
  if (!scene) { if (was) P.updateMatrixWorld = was; was = null; return; }
  if (was) return;
  was = P.updateMatrixWorld;
  const three = was;
  P.updateMatrixWorld = function (this: Kept, force?: boolean): void {
    if (!within) { if (this !== of) { three.call(this, force); placed?.(this); return; } within = true; try { this.updateMatrixWorld(force); } finally { within = false; } return; }
    // (put in, or put under another: its first time there)
    let moved = this.matrixWorldNeedsUpdate || this.under_ !== this.parent; this.under_ = this.parent;
    if (this.matrixAutoUpdate) { this.updateMatrix(); moved = changed(this) || moved; }
    // (updateMatrix raised it whether or not anything changed: left up, the next time round would be forced)
    this.matrixWorldNeedsUpdate = false;
    if (moved || force || this.loose_) {
      if (this.matrixWorldAutoUpdate) { if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); }
      force = true; placed?.(this);
    }
    if (this.still_ !== undefined) { if (this.still_ === 0 && !force) return; this.still_ = 0; force = true; }
    const c = this.children;
    // (most of the scene is single things that stand: passed over here, without a call each)
    for (let i = 0, n = c.length; i < n; i++) { const k = c[i] as Kept; if (force || k.matrixAutoUpdate || k.matrixWorldNeedsUpdate || k.children.length !== 0 || k.under_ !== this || k.loose_) k.updateMatrixWorld(force); }
  };
}
