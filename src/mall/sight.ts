// What of the mall is in sight of the eye, from the crate (wasm/accra-mall sight.rs): asked once a frame however many ask for it.
import * as THREE from 'three';
import type { Mall as Core } from '../wasm/mall/accra_mall.js';

export class Sight {
  /** goes up each time something came into sight or went out of it */
  version = 0;
  /** 1 where in sight: the lots, the shops' rooms (then the court's and the kiosks'), the fronts (the shops', then the gates'), the doors' leaves */
  lots: Uint8Array = new Uint8Array(0); rooms: Uint8Array = new Uint8Array(0); fronts: Uint8Array = new Uint8Array(0); leaves: Uint8Array = new Uint8Array(0);
  private readonly was = new Float64Array(8).fill(NaN);
  private readonly to = new THREE.Vector3();
  constructor(private readonly core: Core) {}
  frame(c: THREE.PerspectiveCamera): number {
    const p = c.position, d = c.getWorldDirection(this.to), e = c.projectionMatrix.elements, w = this.was;
    if (w[0] === p.x && w[1] === p.y && w[2] === p.z && w[3] === d.x && w[4] === d.y && w[5] === d.z && w[6] === e[0] && w[7] === e[5]) return this.version;
    w[0] = p.x; w[1] = p.y; w[2] = p.z; w[3] = d.x; w[4] = d.y; w[5] = d.z; w[6] = e[0]; w[7] = e[5];
    if (this.core.sight(p.x, -p.z, p.y - 1.6, d.x, -d.z, d.y, 1 / e[0], 1 / e[5])) {
      const v = this.core.sights(), a = this.core.levels().length, b = v.length - this.core.leaves(), r = a + this.core.rooms(); this.lots = v.subarray(0, a); this.rooms = v.subarray(a, r); this.fronts = v.subarray(r, b); this.leaves = v.subarray(b); this.version++;
    }
    return this.version;
  }
  /** asked anew at the next frame */
  again(): void { this.was.fill(NaN); }
}
