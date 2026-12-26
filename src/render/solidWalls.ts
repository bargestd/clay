// The solid walls a vehicle can stand behind (Quality.lifeCull 2): the buildings' outlines, a chunk at a time, and the upright walls of the hand-built models
// (a beach bar's back wall, a stadium's), handed to the street life's simulation, which leaves the vehicles behind them out of the picture
// (src/npc/life.ts, wasm/accra-sim walls.rs). Only what is drawn hides anything: a building chunk's come and go with its mesh (src/render/occlusion.ts has
// the same ones from src/gen/occluders.ts), a model's once it has been drawn (src/render/landmarks.ts), and go as it is moved in the editor.
//
// Cost: a copy of a chunk's outlines as it arrives (some tens of kB, then held in the simulation's worker, and only there); nothing a frame.

/** a building chunk's outlines about its middle (east, north, m), or a model's uprights (wasm/accra-tops uprights.rs) */
export type SolidWall = { ox: number; oy: number; rings: Int16Array } | { uprights: Float32Array };

class SolidWalls {
  /** wanted at all: set once, before the city streams in (src/main.ts) */
  on = false;
  /** not to be gone by just now: the editor is open, or the buildings are out of the view (src/main.ts, each frame) */
  off = false;
  /** how often one has gone: what was found behind walls before the last time is not behind them for certain (src/npc/life.ts cut) */
  gone = 0;
  /** what they hold together (bytes) */
  bytes = 0;
  private readonly size = new Map<number, number>();
  /** those that came before the simulation did */
  private readonly early = new Map<number, SolidWall>();
  private to: ((key: number, w: SolidWall | null) => void) | null = null;

  get count(): number { return this.size.size; }

  /** a wall, or walls, by the key of what draws them (chunks 0 and up, models below); the arrays go with them */
  add(key: number, w: SolidWall): void {
    if (!this.on) return;
    this.remove(key);
    const n = 'rings' in w ? w.rings.byteLength : w.uprights.byteLength;
    this.size.set(key, n);
    this.bytes += n;
    if (this.to) this.to(key, w); else this.early.set(key, w);
  }

  remove(key: number): void {
    const n = this.size.get(key);
    if (n === undefined) return;
    this.size.delete(key);
    this.bytes -= n;
    this.gone++;
    if (!this.early.delete(key)) this.to?.(key, null);
  }

  /** the simulation is there: those so far now, the rest as they come (null: gone) */
  follow(to: (key: number, w: SolidWall | null) => void): void {
    this.to = to;
    for (const [key, w] of this.early) to(key, w);
    this.early.clear();
  }
}

/** the one the game uses */
export const solidWalls = new SolidWalls();
