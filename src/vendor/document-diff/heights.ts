/**
 * The heights of a grid's lines, so that only the lines near the screen need
 * be on the page: a long document's thousands of rows take seconds to render
 * and hundreds of megabytes to keep. Each line is as tall as it was the last
 * time it was on the page, or as its text is estimated to be until it has
 * been; where each begins is the sum of those before it. A line keeps its
 * measured height, by its key, when the lines change around it (a fold
 * opened, an edit), until the column it was measured in changes width.
 */

/** A stretch of lines [from, to). */
export type Span = readonly [from: number, to: number];

/** What a line is on one side, for its height before it is measured: text, nothing (only the other side has text), a fold, or a page beginning. */
export const TEXT = 0;
export const NONE = 1;
export const FOLD = 2;
export const PAGE = 3;

/** A grid's lines, as its data has them (only some are on the page). */
export interface LineMeta {
  /** Each line's key (as React has it), and its anchor (for keeping the reader's place). */
  keys: string[];
  ids: string[];
  /** eq, mod, del, ins; tcap, teq, tmod, tdel, tins for the parts of a table; fold; page. */
  kinds: string[];
  /** The change each line is part of (-1: none), and its characters of text on each side. */
  hunks: Int32Array;
  ca: Int32Array;
  cb: Int32Array;
  /** What each line is on each side: TEXT, NONE, FOLD or PAGE. */
  sa: Uint8Array;
  sb: Uint8Array;
}

/** Grids of up to this many lines have them all on the page; longer ones, only those near the screen. */
export const ALL_LINES_UP_TO = 600;

export class Heights {
  /** The lines, by key. */
  private keys: readonly string[] = [];
  private h = new Float64Array(0);
  /** Measured (1) or estimated (0). */
  private known = new Uint8Array(0);
  /** Where each line begins, and (last) where the lines end. */
  private tops = new Float64Array(1);
  private stale = false;
  /** The width the measured heights are for. */
  private width = 0;

  get n(): number {
    return this.h.length;
  }

  /**
   * Takes these lines, keeping the measured height of each that was here before (by its key), and
   * estimating the others.
   */
  adopt(keys: readonly string[], estimate: (i: number) => number): void {
    const had = new Map<string, number>();
    for (let i = 0; i < this.keys.length; i++) if (this.known[i]) had.set(this.keys[i]!, this.h[i]!);
    const n = keys.length;
    this.keys = keys;
    this.h = new Float64Array(n);
    this.known = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const m = had.get(keys[i]!);
      if (m === undefined) this.h[i] = estimate(i);
      else {
        this.h[i] = m;
        this.known[i] = 1;
      }
    }
    this.stale = true;
  }

  /** Estimates again the lines not measured (the estimate changed: the text's metrics, say). */
  reestimate(estimate: (i: number) => number): void {
    for (let i = 0; i < this.h.length; i++) {
      if (this.known[i]) continue;
      const e = estimate(i);
      if (e !== this.h[i]) {
        this.h[i] = e;
        this.stale = true;
      }
    }
  }

  /**
   * The column is this wide now. Heights measured at another width are estimates again (the text
   * wraps differently); the lines on the page are measured again straight after.
   */
  widthIs(width: number, estimate: (i: number) => number): void {
    if (width === this.width) return;
    this.width = width;
    this.known.fill(0);
    this.reestimate(estimate);
  }

  /** A line's height as measured on the page. Returns whether it was taken to be different. */
  measured(i: number, height: number): boolean {
    if (i < 0 || i >= this.h.length) return false;
    this.known[i] = 1;
    if (Math.abs(this.h[i]! - height) < 0.01) return false;
    this.h[i] = height;
    this.stale = true;
    return true;
  }

  isMeasured(i: number): boolean {
    return this.known[i] === 1;
  }

  height(i: number): number {
    return this.h[i] ?? 0;
  }

  /** Where each line begins, n + 1 of them: the last is where the lines end. */
  top(): Float64Array {
    if (this.stale) {
      const n = this.h.length;
      const t = new Float64Array(n + 1);
      for (let i = 0; i < n; i++) t[i + 1] = t[i]! + this.h[i]!;
      this.tops = t;
      this.stale = false;
    }
    return this.tops;
  }

  total(): number {
    const t = this.top();
    return t[t.length - 1]!;
  }

  /** The line at `y` px down the column: the last that begins at or above it (0 above the first, n - 1 below the last). */
  at(y: number): number {
    const t = this.top();
    const n = this.h.length;
    if (!n) return 0;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (t[mid]! <= y) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /** The lines that are, at least in part, between `y0` and `y1` px down the column. */
  between(y0: number, y1: number): Span {
    const n = this.h.length;
    if (!n) return [0, 0];
    return [this.at(y0), Math.min(n, this.at(y1) + 1)];
  }

  /** How tall the lines [from, to) are together. */
  sum(from: number, to: number): number {
    const t = this.top();
    return t[Math.max(0, Math.min(to, this.h.length))]! - t[Math.max(0, Math.min(from, this.h.length))]!;
  }
}

/**
 * The lines to render, of `n`, for a screen showing [y0, y1) of a column: those in view and as much
 * again either side (so a scroll of up to a screen needs no rendering), unless what is rendered already
 * covers the screen with half a screen to spare either side. Null (every line) when there are few.
 */
export function windowFor(h: Heights, had: Span | null, y0: number, y1: number, all: boolean): Span | null {
  if (all) return null;
  const screen = Math.max(1, y1 - y0);
  const t = h.top();
  if (had && had[0] < had[1] && had[1] <= h.n) {
    const [from, to] = had;
    const coveredFrom = from <= 0 || t[from]! <= y0 - screen / 2;
    const coveredTo = to >= h.n || t[to]! >= y1 + screen / 2;
    if (coveredFrom && coveredTo && from < to) return had;
  }
  const span = h.between(y0 - screen, y1 + screen);
  return had && had[0] === span[0] && had[1] === span[1] ? had : span;
}
