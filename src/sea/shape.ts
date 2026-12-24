// The sea's things (objects.ts) in force: the rows of the world file, or of the editor while it is open, packed for the kernels
// and handed to all that reads them: the waves' (WebGPU's sea or the plain sheet), the ground's, the terrain's shader, the
// rock's mesh, the boats under way; then the shelf under them in the heightmaps, a moment after the last change (the water
// worker), but not for the boats, which nothing of the bed or the waves depends on. One pass over the
// rows when one of them changes; a frame only asks for the tide (Quality.surf; docs/research/sea-shore/06-editable.md).
import type { WorldEditsData } from '../data/worldEdits';
import { beachRow, type Beach } from '../render/water/beach';
import { beachOf, boatRunRow, SEA_KINDS, seaObj, seaOwn, tideAt, waveStyle, type SeaObj, type SeaOwn, type SeaPt, type SeaThings, type WaveStyle } from './objects';

export interface SeaNow { things: SeaThings; styles: WaveStyle[]; own: SeaOwn }
/** the keys of the Sea's row (world.json `settings.sea`) that are the sea's own waves, bars and tide */
export const OWN_KEYS = { tide: ['tideOn', 'tideHigh', 'tideLow', 'tideHighs', 'tideFirst', 'tideHeld', 'tideAt'], bars: 'ownBars', waves: 'swell_' } as const;
export function ownOf(d: Record<string, unknown> | undefined): SeaOwn {
  const waves: Record<string, number> = {};
  for (const [k, v] of Object.entries(d ?? {})) if (k.startsWith(OWN_KEYS.waves)) waves[k.slice(OWN_KEYS.waves.length)] = Number(v);
  const t = (k: string) => d?.[k] as never;
  return seaOwn({ waves, bars: t('ownBars'), tide: { on: t('tideOn'), high: t('tideHigh'), low: t('tideLow'), highs: t('tideHighs'), first: t('tideFirst'), held: t('tideHeld'), at: t('tideAt') } });
}

/** what is saved in the world file */
export function seaOf(w: Partial<WorldEditsData>): SeaNow {
  const things = {} as SeaThings;
  for (const d of SEA_KINDS) things[d.kind] = ((w[d.key] ?? []) as (Partial<SeaObj> & { pts: SeaPt[] })[]).filter((r) => Array.isArray(r.pts) && r.pts.length >= (d.closed ? 3 : 2)).map((r) => seaObj(d, r));
  return { things, styles: (w.waveStyles ?? []).map(waveStyle), own: ownOf(w.settings?.sea) };
}

/** the fastest the sea may rise or fall, m/s */
const TIDE_RATE = 0.12;
/** two rows the same, value by value */
const same = (a: Float64Array, b: Float64Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

export interface SeaOuts {
  /** m off the shore, more than 0 at sea (NaN: too far from it to be known) */
  out(x: number, y: number): number;
  /** to the waves, the ground, the terrain's shader */
  beach(b: Beach, row: Float64Array): void;
  /** the shelf laid again under it all (the water worker: some hundreds of ms) */
  shelf(): Promise<void>;
  /** the rock shelves' meshes */
  rocks(b: Beach): void;
  /** the boat runs (objects.ts boatRunRow): once at the start, then whenever they change; after `beach` where both did */
  boats?(row: Float64Array): void;
}

export class SeaShape {
  now: SeaNow;
  beach: Beach;
  row: Float64Array;
  /** the boat runs as last handed on */
  boats: Float64Array;
  /** counts the changes that were laid (the page's checks wait on it) */
  laid = 0;
  private due = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private under = '';
  private rock = '';
  private outs: SeaOuts | null = null;
  constructor(w: Partial<WorldEditsData>, private readonly out: (x: number, y: number) => number) {
    this.now = seaOf(w);
    this.beach = this.make();
    this.row = beachRow(this.beach);
    this.boats = boatRunRow(this.now.things.boatrun);
    this.under = this.bedOnly();
  }
  private make(): Beach { return beachOf(this.now.things, this.now.own, this.now.styles, (x, y) => { const d = this.out(x, y); return d === d ? d : 1e4; }); }
  /** what the shelf in the heightmaps depends on */
  private bedOnly(): string { const { bars, beds, rips, rocks, harbours, ownBars } = this.beach; return JSON.stringify([ownBars, bars, beds, rips, rocks, harbours]); }
  /** everything that reads it is there: the rocks are made, the boats go, and changes go out from now on */
  start(o: SeaOuts): void { this.outs = o; this.rocks(); o.boats?.(this.boats); }
  private rocks(): void { const r = JSON.stringify(this.beach.rocks); if (r !== this.rock) { this.rock = r; this.outs?.rocks(this.beach); } }

  /** some of it changed (the editor); laid once for all that changed together */
  change(n: Partial<SeaNow>): void {
    this.now = { ...this.now, ...n };
    if (this.due) return;
    this.due = true;
    queueMicrotask(() => {
      this.due = false;
      this.beach = this.make();
      const row = beachRow(this.beach), boats = boatRunRow(this.now.things.boatrun), went = !same(boats, this.boats);
      this.boats = boats;
      // (the tide alone, or a name: nothing to lay; nor for the boats alone)
      if (same(row, this.row)) { if (went) { this.outs?.boats?.(boats); this.laid++; } return; }
      this.row = row;
      this.outs?.beach(this.beach, row);
      if (went) this.outs?.boats?.(boats);
      this.rocks();
      const u = this.bedOnly();
      if (u === this.under) { this.laid++; return; }
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        this.under = this.bedOnly();
        void this.outs?.shelf().then(() => { this.laid++; }).catch((e: unknown) => console.warn('sea bed', e));
      }, 160);
    });
  }
  /** m over the mean sea now: where the hour of the day has it, gone to over some seconds when the clock was moved */
  tide = NaN;
  step(dt: number, hour: number): number {
    const to = tideAt(this.now.own.tide, hour);
    return (this.tide = this.tide !== this.tide ? to : this.tide + Math.min(TIDE_RATE * dt, Math.max(-TIDE_RATE * dt, to - this.tide)));
  }
}
