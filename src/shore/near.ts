// Whether there is sand round the camera at all: the open coast's beach, ground of the sand class, or a sand patch. Asked
// again only once it has moved 5 m; with none near, nothing of the shore runs (no marks told, kept or drawn).
// (TypeScript: nine reads of tables the page holds, a few times a second at most; a call into wasm would cost more.)
import type { CoastGrid } from '../gen/terrainSampler';
import type { SandPatchRec } from './settings';

const RINGS = [0, 14, 30], SAND = 5, BEACH = 58, SEA = -40;
export class SandNear {
  private x = NaN;
  private y = NaN;
  private on = false;
  private boxes: [number, number, number, number][] = [];
  constructor(private readonly coast: CoastGrid | undefined, private readonly classAt: (x: number, y: number) => number) {}
  /** the patches as they are laid */
  set(patches: readonly SandPatchRec[]): void {
    this.boxes = patches.map((p) => p.ring.reduce<[number, number, number, number]>((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]));
    this.x = NaN;
  }
  private at(x: number, y: number): boolean {
    const c = this.coast;
    if (c) {
      const i = Math.floor((x - c.bounds[0]) / c.res), j = Math.floor((c.bounds[3] - y) / c.res);
      if (i >= 0 && j >= 0 && i < c.w && j < c.h) {
        const a = c.rows[j * 4], b = c.rows[j * 4 + 1];
        if (i >= a && i < b) { const dw = c.data[c.rows[j * 4 + 2] + (i - a) * 4]; if (dw < BEACH && dw > SEA) return true; }
      }
    }
    if ((this.classAt(x, y) & 15) === SAND) return true;
    for (const b of this.boxes) if (x > b[0] && y > b[1] && x < b[2] && y < b[3]) return true;
    return false;
  }
  /** local x, y (m) and how high the eye is over the ground */
  update(x: number, y: number, up: number): boolean {
    if (up > 60) { this.x = NaN; return (this.on = false); }
    if ((x - this.x) ** 2 + (y - this.y) ** 2 < 25) return this.on;
    this.x = x; this.y = y; this.on = false;
    for (const r of RINGS) for (let k = 0; k < (r ? 4 : 1) && !this.on; k++) this.on = this.at(x + (k === 0 ? r : k === 1 ? -r : 0), y + (k === 2 ? r : k === 3 ? -r : 0));
    return this.on;
  }
}
