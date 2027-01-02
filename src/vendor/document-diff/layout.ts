/**
 * Where the comparison grid's rows are on the page: measured for the overview
 * and for stepping between changes, scrolled to, and kept in place when the
 * rows above the reader change. The scroller and the grid are positioned, so
 * rows' offsets are in the scrolled content's coordinates.
 */
import type { LineMeta, Span } from './heights';
import { ALL_LINES_UP_TO, FOLD, Heights, PAGE, TEXT, windowFor } from './heights';

/** One line of the grid as laid out: where it is in the scrolled content and what it shows. */
export interface RowBox {
  /** Offset from the top of the scrolled content, and height, in px. */
  top: number;
  height: number;
  /** eq, mod, del, ins; tcap, teq, tmod, tdel, tins for the parts of a table; fold. */
  kind: string;
  /** The change it belongs to, -1 for unchanged text. */
  hunk: number;
  /** Characters of text on each side; 0 when that side has nothing here. */
  a: number;
  b: number;
}

export interface HunkBox {
  hunk: number;
  top: number;
  bottom: number;
  kind: 'mod' | 'del' | 'ins';
}

export interface Layout {
  /** Changes whenever anything here may have moved. */
  key: string;
  /** Height of the scrolled content, and of the column heads that stay at its top. */
  total: number;
  head: number;
  rows: RowBox[];
  /** Every change, in order. */
  hunks: HunkBox[];
  /** Line height (px) and characters per line of each side's text, for drawing it in miniature. */
  line: Record<'a' | 'b', number>;
  chars: Record<'a' | 'b', number>;
}

/** Anything that can measure the grid: the aligned rows' GridLayout or the ElasticLayout. */
export interface Measures {
  measure(): Layout | null;
}

/**
 * Lays out the aligned grid's lines (a pair of paragraphs, a row of a table,
 * a fold, where a page begins), one under the other: measures those on the
 * page and estimates the rest (heights.ts), says which lines to render (a long
 * document has only those near the screen on the page), and measures the grid
 * for the overview, for stepping between changes and for keeping the reader's
 * place. What the lines are comes from the grid's data, not the page.
 */
export class GridLayout implements Measures {
  private sc: HTMLElement | null = null;
  private grid: HTMLElement | null = null;
  private meta: GridMeta | null = null;
  private given: LineMeta | null = null;
  private h = new Heights();
  /** Every line on the page (a short document). */
  private all = true;
  private win: Span | null = null;
  private readonly listeners = new Set<() => void>();
  /** The screen as last seen, in the grid's own coordinates. */
  private seen = { s: 0, h: 1000 };
  private version = 0;
  private measured: Layout | null = null;
  private gridTop = 0;
  private head = 0;
  private est = { a: { line: 25.3, chars: 70 }, b: { line: 25.3, chars: 70 }, base: 40, fold: 44, page: 64, stacked: false };
  /**
   * The line at the top of the screen, how far down the screen it begins, and the scroll position it was
   * seen at: kept there when lines above change size, unless the page has been scrolled since.
   */
  private at: { i: number; offset: number; top: number } | null = null;
  /**
   * The lines as last laid out on the page. The grid gives new lines as it renders, before the page
   * changes: what is on the screen until then (for keeping the reader's place) is read from these.
   */
  private shown: { tops: Float64Array; m: GridMeta; gridTop: number } | null = null;
  private smoothUntil = 0;
  private ro: ResizeObserver | null = null;
  private readonly onScroll = () => this.sync();

  /** Lays out this grid, in this scroller, from now on. */
  attach(sc: HTMLElement, grid: HTMLElement): void {
    this.detach();
    this.sc = sc;
    this.grid = grid;
    sc.addEventListener('scroll', this.onScroll, { passive: true });
    // The grid changes size as its lines render, as fonts arrive and as the window is resized.
    if (typeof ResizeObserver === 'function') {
      this.ro = new ResizeObserver(() => this.refresh());
      this.ro.observe(grid);
    }
  }

  /** Stops laying out the grid (the lines, and their heights, are kept for the next one). */
  detach(): void {
    this.sc?.removeEventListener('scroll', this.onScroll);
    this.ro?.disconnect();
    this.ro = null;
    this.sc = null;
    this.grid = null;
    this.measured = null;
  }

  /** The lines rendered changed in a way their sizes don't show (another view): measured again. */
  invalidate(): void {
    this.version++;
  }

  /**
   * The grid's lines, given as it renders (it renders the lines `windows` says after this). The same
   * lines again change nothing; new ones keep the measured heights of those that were there before.
   */
  setLines(m: LineMeta): void {
    if (m === this.given) return;
    this.given = m;
    this.meta = gridMeta(m);
    this.all = m.keys.length <= ALL_LINES_UP_TO;
    this.h.adopt(m.keys, (i) => this.estimate(i));
    this.version++;
    this.rewindow(false, true);
  }

  /** The lines to render (null: all of them): the same object until they change. */
  readonly windows = (): Span | null => this.win;

  /** Hears the lines to render change (the page scrolled to others). */
  readonly subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  /** How tall the spacers before and after the rendered lines are. */
  space(span: Span): [before: number, after: number] {
    return [this.h.sum(0, span[0]), this.h.sum(span[1], this.h.n)];
  }

  private estimate(i: number): number {
    const m = this.meta;
    if (!m) return 0;
    const sa = m.sa[i]!;
    const sb = m.sb[i]!;
    if (sa === FOLD) return this.est.fold;
    if (sa === PAGE || sb === PAGE) return this.est.page;
    const text = (side: 'a' | 'b', shape: number) => {
      if (shape !== TEXT) return 0;
      const t = this.est[side];
      return this.est.base + Math.max(0, Math.ceil((side === 'a' ? m.ca[i]! : m.cb[i]!) / t.chars) - 1) * t.line;
    };
    const a = text('a', sa);
    const b = text('b', sb);
    // Side by side, a line is as tall as its taller side; one above the other (unified, a phone), as both.
    return Math.max(this.est.base, this.est.stacked ? a + b : Math.max(a, b));
  }

  /** Works out the lines to render for the screen as last seen (`fresh`: for other lines); with `notify`, tells the grid when they change. */
  private rewindow(notify: boolean, fresh = false): void {
    const next = this.all ? null : windowFor(this.h, fresh ? null : this.win, this.seen.s, this.seen.s + this.seen.h, false);
    if (next === this.win) return;
    this.win = next;
    if (notify) for (const fn of this.listeners) fn();
  }

  /* ---------------------------------------------------------- measuring */

  /** The grid rendered again: its lines on the page are measured. */
  rendered(): void {
    this.refresh();
  }

  /** Measures the lines on the page (the others keep their heights), keeping the line at the top of the screen where it was. */
  refresh(keep = true): void {
    const sc = this.sc;
    const grid = this.grid;
    if (!sc || !grid || !this.meta) return;
    const at = keep && !this.all && performance.now() > this.smoothUntil && this.at && Math.abs(this.at.top - sc.scrollTop) < 1 ? this.at : null;
    this.learn(grid);
    let changed = false;
    for (let el = grid.firstElementChild as HTMLElement | null; el; el = el.nextElementSibling as HTMLElement | null) {
      const i = el.dataset.i;
      if (i === undefined) continue;
      const line = Number(i);
      const height = el.offsetHeight;
      if (this.h.measured(line, height)) changed = true;
      const shape = this.meta.sa[line];
      if (shape === FOLD) this.est.fold = height;
      else if (shape === PAGE || this.meta.sb[line] === PAGE) this.est.page = height;
    }
    if (changed) this.version++;
    this.gridTop = grid.offsetTop;
    this.head = headHeight(sc);
    this.fitSpacers(grid);
    // Lines above the screen measured taller or shorter than estimated: the reader stays where they were.
    if (at) {
      const top = this.gridTop + this.h.top()[at.i]! - at.offset;
      if (Math.abs(top - sc.scrollTop) >= 1) sc.scrollTop = top;
    }
    this.sync();
  }

  /** The text's metrics, from the page: when they change (the grid's width, its fonts), the lines not measured since are estimated again. */
  private learn(grid: HTMLElement): void {
    const ma = lineMetrics(grid, 'a');
    const mb = lineMetrics(grid, 'b');
    const e = this.est;
    let base = e.base;
    let stacked = e.stacked;
    let seen = 0;
    for (let el = grid.firstElementChild as HTMLElement | null; el && seen < 200; el = el.nextElementSibling as HTMLElement | null) {
      if (el.dataset.i === undefined || !el.classList.contains('k-eq')) continue;
      seen++;
      const h = el.offsetHeight;
      if (h > 0 && h < base) base = h;
      // Unified, or on a phone, A's cell is above B's (an unchanged line shows only one).
      if (seen === 1) {
        const a = el.querySelector<HTMLElement>(':scope > .cell.a');
        const b = el.querySelector<HTMLElement>(':scope > .cell.b');
        stacked = !!a && !!b && b.offsetHeight > 0 && b.offsetTop >= a.offsetTop + a.offsetHeight - 1;
      }
    }
    const changed = ma.line !== e.a.line || ma.chars !== e.a.chars || mb.line !== e.b.line || mb.chars !== e.b.chars || base !== e.base || stacked !== e.stacked;
    if (changed) {
      this.est = { ...e, a: ma, b: mb, base, stacked };
      this.h.reestimate((i) => this.estimate(i));
    }
    this.h.widthIs(grid.clientWidth, (i) => this.estimate(i));
  }

  /** The spacers stand for their lines' heights as they are now (some may have been estimated again). */
  private fitSpacers(grid: HTMLElement): void {
    const win = this.win;
    if (!win) return;
    const set = (el: Element | null, px: number) => {
      if (!(el instanceof HTMLElement) || !el.classList.contains('gspace')) return;
      const v = `${px}px`;
      if (el.style.height !== v) el.style.height = v;
    };
    set(grid.firstElementChild, this.h.sum(0, win[0]));
    set(grid.lastElementChild, this.h.sum(win[1], this.h.n));
  }

  private view(sc: HTMLElement): { s: number; h: number } {
    return { s: sc.scrollTop + this.head - this.gridTop, h: Math.max(1, sc.clientHeight - this.head) };
  }

  /** The page scrolled: the line at the top of the screen is noted, and the lines coming into view rendered. */
  sync(): void {
    const sc = this.sc;
    if (!sc || !this.meta || !this.h.n) return;
    const { s, h } = this.view(sc);
    this.seen = { s, h };
    const i = this.h.at(s);
    this.at = { i, offset: this.gridTop + this.h.top()[i]! - sc.scrollTop, top: sc.scrollTop };
    this.shown = { tops: this.h.top(), m: this.meta, gridTop: this.gridTop };
    this.rewindow(true);
  }

  /** The grid's lines as laid out, for the overview and for stepping between changes. */
  measure(): Layout | null {
    const sc = this.sc;
    const grid = this.grid;
    const m = this.meta;
    if (!sc || !grid || !m) return null;
    const key = `${this.version}:${sc.scrollHeight}:${sc.clientWidth}`;
    if (this.measured?.key === key) return this.measured;
    const t = this.h.top();
    const top = (i: number) => this.gridTop + t[i]!;
    const rows: RowBox[] = [];
    for (let i = 0; i < this.h.n; i++) rows.push({ top: top(i), height: this.h.height(i), kind: m.kinds[i]!, hunk: m.hunks[i]!, a: m.ca[i]!, b: m.cb[i]! });
    const hunks = m.ranges.map((r) => ({ hunk: r.hunk, top: top(r.first), bottom: top(r.last + 1), kind: r.kind }));
    const ma = lineMetrics(grid, 'a');
    const mb = lineMetrics(grid, 'b');
    this.measured = { key, total: sc.scrollHeight, head: this.head, rows, hunks, line: { a: ma.line, b: mb.line }, chars: { a: ma.chars, b: mb.chars } };
    return this.measured;
  }

  /**
   * Scrolls a change into view: a short one a third of the way down, a long one to the top. Lines on the
   * way may have had estimated heights, and been measured as the page scrolled: once it has settled, it
   * is aimed again, a few times at most. A change far away in a long document is jumped to.
   */
  scrollToHunk(hunk: number, smooth: boolean, tries = 3): void {
    const sc = this.sc;
    const m = this.meta;
    const r = m?.ranges[m.byHunk.get(hunk) ?? -1];
    if (!sc || !r) return;
    const t = this.h.top();
    const top = this.gridTop + t[r.first]!;
    const bottom = this.gridTop + t[r.last + 1]!;
    const head = headHeight(sc);
    const avail = sc.clientHeight - head;
    const target = Math.max(0, bottom - top < avail * 0.8 ? top - head - (avail - (bottom - top)) / 3 : top - head - 12);
    if (Math.abs(target - sc.scrollTop) < 2) return;
    const glide = smooth && (this.all || Math.abs(target - sc.scrollTop) < 3 * avail);
    if (tries > 0) {
      const started = Date.now();
      const settle = () => {
        this.smoothUntil = 0;
        if (Date.now() - started > 2500 || this.sc !== sc) return;
        const y = this.gridTop + this.h.top()[r.first]!;
        if (y < sc.scrollTop + head || y > sc.scrollTop + sc.clientHeight - 60) this.scrollToHunk(hunk, false, tries - 1);
      };
      // After the scroll, and the lines it brought onto the page, are measured.
      const later = () => requestAnimationFrame(() => requestAnimationFrame(settle));
      if (glide && 'onscrollend' in sc) sc.addEventListener('scrollend', later, { once: true });
      else setTimeout(later, glide ? 500 : 0);
    }
    if (glide) this.smoothUntil = performance.now() + 1500;
    sc.scrollTo({ top: target, behavior: glide ? 'smooth' : 'auto' });
  }

  /** The lines at the top of the screen, to put back where they were after the lines change (as the page shows them: see `shown`). */
  capture(): Anchor {
    const sc = this.sc;
    const shown = this.shown;
    if (!sc || !shown) return [];
    const { tops: t, m, gridTop } = shown;
    const n = t.length - 1;
    const view = sc.scrollTop - gridTop;
    // The first line that ends below the top of the screen.
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (t[mid + 1]! <= view) lo = mid + 1;
      else hi = mid;
    }
    const out: Anchor = [];
    for (let i = lo; i < n && out.length < 12; i++) {
      const y = gridTop + t[i]!;
      if (y > sc.scrollTop + sc.clientHeight) break;
      if (m.ids[i]) out.push({ id: m.ids[i]!, offset: y - sc.scrollTop });
    }
    return out;
  }

  /** Puts the first of the anchor's lines that is still there back where it was. */
  restore(anchor: Anchor): void {
    const sc = this.sc;
    if (!sc || !anchor.length) return;
    this.refresh(false);
    const m = this.meta;
    for (const a of anchor) {
      const i = m?.index.get(a.id);
      if (i === undefined) continue;
      const top = this.gridTop + this.h.top()[i]! - a.offset;
      if (Math.abs(top - sc.scrollTop) > 1) sc.scrollTop = top;
      this.sync();
      return;
    }
  }
}

/** What the layout reads of the grid's lines: their changes' first and last lines too. */
interface GridMeta {
  ids: string[];
  index: Map<string, number>;
  kinds: string[];
  hunks: Int32Array;
  ca: Int32Array;
  cb: Int32Array;
  sa: Uint8Array;
  sb: Uint8Array;
  ranges: Array<{ hunk: number; first: number; last: number; kind: HunkBox['kind'] }>;
  byHunk: Map<number, number>;
}

function gridMeta(m: LineMeta): GridMeta {
  const meta: GridMeta = { ids: m.ids, index: new Map(), kinds: m.kinds, hunks: m.hunks, ca: m.ca, cb: m.cb, sa: m.sa, sb: m.sb, ranges: [], byHunk: new Map() };
  let kinds = new Set<string>();
  const close = () => {
    const r = meta.ranges[meta.ranges.length - 1];
    if (r) r.kind = kinds.size === 1 ? ([...kinds][0] as HunkBox['kind']) : 'mod';
  };
  for (let i = 0; i < m.keys.length; i++) {
    const id = m.ids[i]!;
    if (id && !meta.index.has(id)) meta.index.set(id, i);
    const hunk = m.hunks[i]!;
    if (hunk < 0) continue;
    let r = meta.ranges[meta.ranges.length - 1];
    if (r?.hunk !== hunk) {
      close();
      kinds = new Set();
      r = { hunk, first: i, last: i, kind: 'mod' };
      meta.byHunk.set(hunk, meta.ranges.length);
      meta.ranges.push(r);
    }
    r.last = i;
    const k = m.kinds[i]!.replace(/^t/, '');
    if (k === 'mod' || k === 'del' || k === 'ins') kinds.add(k);
  }
  close();
  return meta;
}

/** Line height and characters per line of one side's body text. */
export function lineMetrics(grid: HTMLElement, side: 'a' | 'b'): { line: number; chars: number } {
  const cell = grid.querySelector<HTMLElement>(`.row > .cell.${side}`);
  if (!cell) return { line: 25, chars: 70 };
  const cs = getComputedStyle(cell);
  const size = parseFloat(cs.fontSize) || 16;
  const line = parseFloat(cs.lineHeight) || size * 1.5;
  const width = cell.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
  const glyph = size * (grid.classList.contains(`mono-${side}`) ? 0.6 : 0.47);
  return { line, chars: Math.max(10, width / glyph) };
}

function headHeight(sc: HTMLElement): number {
  return (sc.querySelector('.colheads') as HTMLElement | null)?.offsetHeight ?? 0;
}

/** A line near the top of the screen and how far down the screen it was. */
export type Anchor = Array<{ id: string; offset: number }>;
