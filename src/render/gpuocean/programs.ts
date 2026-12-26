// The sea's programs, one for what there is to draw (24 Dec 2026). The surface's shader can draw anything the sea may have: the eye under water, rain,
// boats, wakes, ponds, water looks. A pixel's program pays for all that is written in it, asked for or not, so a frame takes the smallest one that has
// all of what is there: the same shader, compiled with the rest left out (vendor/shaders/wave_common.wgsl MAY). Each gives the picture
// the whole one gives. They are compiled off the page's thread; till one is ready the whole one, made with the sea, draws in its place, so nothing
// waits for a compiler and nothing is missing.
import type { Ocean, SeaMeshes } from './vendor/ocean';

/** what there may be in a frame, a bit each (wave_common.wgsl MAY) */
export const MAY = { port: 1, rain: 2, deck: 4, looks: 8, hide: 16, bodies: 32, pond: 64, own: 128 } as const;
/** and two that are the shader's own constants: a boat, a wake (a draw's own, wasm/accra-sea lod.rs: 1, 2); and of the wash's ribbon the sheet on the sand, and
 *  that where no wave stands on it (4, 8 with it: ocean.wgsl FILM 1, 2) */
const HULLS = 1 << 8, WAKES = 1 << 9, SECOND = 1 << 10, FILM = 11;

export class Programs {
  private readonly made = new Map<number, SeaMeshes | null>();
  /** the whole one's, with one target and with two (from the first draw on: pipesAhead.ts puts them in the sea after it is made) */
  private whole: [SeaMeshes, SeaMeshes | null] | null = null;
  private waiting: Promise<unknown> = Promise.resolve();
  /** the whole one draws everything (to compare: tools) */
  off = false;

  constructor(private readonly ocean: Ocean, private readonly wakes: boolean, private readonly hulls: boolean, private readonly failed: () => boolean) {}

  private all(second: boolean): SeaMeshes {
    const o = this.ocean;
    return second ? { grid: o.envGridPipeline!, wash: o.envRibbonPipeline!, surf: o.envSheetPipeline, lip: o.envLipPipeline } : { grid: o.fillGridPipeline, wash: o.fillRibbonPipeline, surf: o.fillSheetPipeline, lip: o.fillLipPipeline };
  }

  private frame = 0;
  private now: (SeaMeshes | null)[] = new Array(16).fill(null);
  /** a frame that has `may` in it (MAY); `second`: with the surface's second target */
  begin(may: number, second: boolean): void {
    this.frame = may | (second ? SECOND : 0);
    for (let i = 0; i < 16; i++) this.now[i] = null;
  }
  /** the pipelines for pieces that have `own` in them (1 a boat, 2 a wake, 4 and 8 a part of the wash) */
  take(own: number): SeaMeshes {
    return (this.now[own] ??= this.find(own));
  }
  private find(own: number): SeaMeshes {
    const second = (this.frame & SECOND) !== 0;
    // (read from the sea itself: tools put others in their place. And with parts of it hidden in the editor there is nothing to win)
    if (this.off || this.frame & MAY.hide) return this.all(second);
    const key = this.frame | (own & 1 && this.hulls ? HULLS : 0) | (own & 2 && this.wakes ? WAKES : 0) | (own >> 2) << FILM, p = this.made.get(key);
    if (p === undefined) this.make(key);
    this.whole ??= [this.all(false), this.ocean.envGridPipeline ? this.all(true) : null];
    return p ?? this.whole[second ? 1 : 0]!;
  }

  private make(key: number): void {
    this.made.set(key, null);
    const w = this.ocean.meshes({ MAY: key & 255, WAKES: key & WAKES ? 1 : 0, HULLS: key & HULLS ? 1 : 0, ...(key >> FILM ? { FILM: key >> FILM > 1 ? 2 : 1 } : {}) }, (key & SECOND) !== 0, key >> FILM > 0)
      .then((p) => { this.made.set(key, p); }, (e: unknown) => { if (!this.failed()) console.error('gpuocean: a program', e); });
    this.waiting = Promise.all([this.waiting, w]);
  }

  /** when all that were asked for are there */
  get settled(): Promise<unknown> { return this.waiting; }
}
