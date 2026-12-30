// The heights street life stands at, a batch a call (wasm/accra-ground/src/street.rs): the points the simulation asks for
// (wasm/accra-sim: the roads that come into use, the far traffic's pieces, people's feet and shadows, stalls, parking spots) are
// copied from its memory into the ground's module and their heights back, two copies a batch and one call, where each point was three
// calls and a look-up in a map. What a point stands on is decided there: a bridge's deck, a deck of the lane data, the ground as
// drawn with a level crossing's table on it. The bridges' lines are still worked out here, once at the start, by what the editor and
// the road chunks' workers have them from (src/bridges/path.ts).
import { joined, stationsOf, type Stations } from '../bridges/path';
import { extentsOf, type BridgeDef } from '../bridges/types';
import { groundApi, groundMemory, type StreetGround as Kernel } from '../gen/groundKernel';
import type { MeshGround } from '../gen/terrainSampler';
import type { Crossings } from '../rail/crossings';

export class StreetGround {
  private readonly k: Kernel;

  /** `each`: told each bridge's stations and its road's reach left and right too (the simulation's: where a bridge has no footway) */
  constructor(g: MeshGround, xings: Crossings | null, bridges: readonly BridgeDef[], each?: (t: Stations, eL: number, eR: number) => void) {
    const k = this.k = new (groundApi().StreetGround)(g.k);
    if (xings) k.crossings(xings.w);
    for (const d of joined(bridges)) {
      const t = d.hidden ? null : stationsOf(d);
      if (!t) continue;
      const { eL, eR } = extentsOf(d);
      k.bridge(t.x, t.y, t.z, t.z0, t.nx, t.ny, eL, eR);
      each?.(t, eL, eR);
    }
    k.ready();
  }

  dispose(): void { this.k.free(); }

  /** `n` points of roads in another module's memory `m` (where their east, north and height lie, and a byte each: 1 where the ground
   *  as it was beside a cutting is meant): each brings its own height, NaN if it is on the ground, and is given the one it stands
   *  on; `bare`: none brings one */
  road(m: ArrayBuffer, n: number, x: number, y: number, z: number, high: number, bare = false): void { this.batch(m, n, x, y, z, high, bare, false); }

  /** the same for stations of roads, three points each (left, right, centre): a bridge is level across, both edges have its
   *  centre's height */
  stations(m: ArrayBuffer, n: number, x: number, y: number, z: number, high: number): void { this.batch(m, n, x, y, z, high, false, true); }

  private batch(m: ArrayBuffer, n: number, x: number, y: number, z: number, high: number, bare: boolean, across: boolean): void {
    const k = this.k;
    k.room(n);
    const g = groundMemory();
    new Float32Array(g, k.x_ptr(), n).set(new Float32Array(m, x, n));
    new Float32Array(g, k.y_ptr(), n).set(new Float32Array(m, y, n));
    if (!bare) new Float32Array(g, k.z_ptr(), n).set(new Float32Array(m, z, n));
    new Uint8Array(g, k.high_ptr(), n).set(new Uint8Array(m, high, n));
    if (across) k.stations(n); else k.road(n, bare);
    // (the memory asked for again: the ground may have made something of its own on the way, and grown)
    new Float32Array(m, z, n).set(new Float32Array(groundMemory(), k.z_ptr(), n));
  }

  /** `n` points on the ground as drawn */
  stand(m: ArrayBuffer, n: number, x: number, y: number, z: number): void {
    const k = this.k;
    k.room(n);
    const g = groundMemory();
    new Float32Array(g, k.x_ptr(), n).set(new Float32Array(m, x, n));
    new Float32Array(g, k.y_ptr(), n).set(new Float32Array(m, y, n));
    k.stand(n);
    new Float32Array(m, z, n).set(new Float32Array(groundMemory(), k.z_ptr(), n));
  }

  /** the editor's street paths (wasm/accra-sim lib.rs paths_near; `lines`: paths_lines) with the heights they leave to the ground */
  paths(raw: Float32Array, lines: boolean): Float32Array { return raw.subarray(0, this.k.paths(raw, lines)); }
}
