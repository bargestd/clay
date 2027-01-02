// A list on a panel: its rows from a table or from code, those wanted, in order; one picture of a row for each that can be seen, used again as it scrolls.
// A list of a few rows is made whole; past WHOLE only what is seen and a little round it, whatever the length.
import type { Part } from '../../game/kit/screens';
import { formula, nameKey, on, order, type Formula, type Row, type Scope, type Val } from '../../game/kit/panel/formula';
import { quick } from './quick';
import { Place, type Store } from './store';

const WHOLE = 50, ROUND = 4;
export interface How { only?: Formula; by?: Formula; down?: boolean; most?: number }
/** the rows wanted, in order. A row's own values are `item.` in both formulas */
export const arrange = (rows: readonly Row[], h: How, s: Scope): readonly Row[] => quick(rows, h, s) ?? plainly(rows, h, s);
/** a short list, or one that is not numbers all through */
export function plainly(rows: readonly Row[], h: How, s: Scope): readonly Row[] {
  const c: Scope = { ...s };
  let out: Row[] | readonly Row[] = rows;
  if (h.only) { const f = h.only, o: Row[] = []; for (let i = 0; i < rows.length; i++) { c.item = rows[i]; c.n = i + 1; if (on(f.get(c))) o.push(rows[i]); } out = o; }
  if (h.by) {
    const f = h.by, k: Val[] = new Array<Val>(out.length), at: number[] = new Array<number>(out.length), up = h.down ? -1 : 1;
    for (let i = 0; i < out.length; i++) { c.item = out[i]; c.n = i + 1; k[i] = f.get(c); at[i] = i; }
    // (equal ones stay as they came; those with nothing are last either way)
    at.sort((a, b) => { const x = k[a], y = k[b], no = +(x === undefined || x === '') - +(y === undefined || y === ''); return no || order(x, y) * up || a - b; });
    const was = out; out = at.map((i) => was[i]);
  }
  return h.most && out.length > h.most ? out.slice(0, h.most) : out;
}

interface Slot { el: HTMLElement; place: Place; row: Row | undefined; n: number }
export interface Maker {
  /** one row's picture, its parts drawn in `place` */
  slot(place: Place, first: boolean): HTMLElement;
  empty(place: Place): HTMLElement | null;
  /** a row was chosen by the player */
  picked(place: Place): void;
}
export class List {
  readonly el = document.createElement('div');
  private readonly all = document.createElement('div');
  private none: HTMLElement | null = null;
  private readonly slots: Slot[] = [];
  private data: readonly Row[] = [];
  private high = 0; private cols = 1; private long = false;
  readonly pick: string;
  constructor(private readonly p: Part, private readonly where: Place, private readonly store: Store, private readonly mk: Maker) {
    this.el.className = 'gs-list'; this.all.className = 'gs-rows'; this.el.append(this.all);
    this.pick = p.pick?.replace(/^panel\./, '') ?? '';
    const src = nameKey(p.rows ?? ''), only = p.only ? formula(p.only) : undefined, by = p.sort ? formula(p.sort) : undefined;
    const names = [src, ...[...(only?.names ?? []), ...(by?.names ?? [])].filter((n) => n !== 'item')], key = this.pick && `panel.${this.pick}`;
    this.el.addEventListener('scroll', () => { if (this.long) this.seen(); }, { passive: true });
    if (key) this.el.setAttribute('role', 'listbox'); else this.el.setAttribute('role', 'list');
    // (its width tells how many stand beside each other, and its height how many are seen)
    new ResizeObserver(() => { if (this.long) this.measure(); }).observe(this.el);
    store.watch(where, names, () => { this.data = arrange(store.rows(src) ?? [], { only, by, down: p.down, most: p.most }, where.scope); return this.data; }, () => this.fill());
  }
  get length(): number { return this.data.length; }
  private slot(k: number): Slot {
    let s = this.slots[k]; if (s) return s;
    const scope: Scope = { ...this.where.scope, item: this.data[k] ?? {}, n: k + 1 }, place = new Place(scope, this.where, true);
    s = this.slots[k] = { el: this.mk.slot(place, k === 0), place, row: scope.item, n: k + 1 };
    const el = s.el, pick = this.pick; el.classList.add('gs-li');
    if (pick) {
      el.setAttribute('role', 'option');
      this.store.watch(place, [`panel.${pick}`, 'item'], (c) => c.item?.id !== undefined && this.store.own.get(pick) === c.item.id, (v) => { el.classList.toggle('gs-chosen', v); el.setAttribute('aria-selected', String(v)); });
      const take = (): void => { const id = place.scope.item?.id; if (id === undefined || el.classList.contains('gs-no') || this.store.own.get(pick) === id) return; this.store.set(pick, id); this.mk.picked(place); };
      el.addEventListener('click', take);
      if (this.p.follow) { el.addEventListener('focusin', take); el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') take(); }); }
    } else el.setAttribute('role', 'listitem');
    this.all.append(el); return s;
  }
  private put(s: Slot, i: number): void {
    const r = this.data[i], new_ = s.row !== r || s.n !== i + 1;
    if (new_) { s.row = r; s.n = i + 1; s.place.scope.item = r; s.place.scope.n = i + 1; }
    if (this.long) { const y = Math.floor(i / this.cols) * this.high, x = i % this.cols; s.el.style.top = `${y}px`; s.el.style.left = this.cols > 1 ? `calc((100% + ${this.p.gap ?? 4}px) / ${this.cols} * ${x})` : '0'; s.el.setAttribute('aria-posinset', String(i + 1)); s.el.setAttribute('aria-setsize', String(this.data.length)); }
    if (s.place.asleep) { s.el.hidden = false; this.store.awake(s.place); } else if (new_) { this.store.wakeRow(s.place); this.store.flush(); }
  }
  private rest(s: Slot): void { if (!s.place.asleep) { s.place.asleep = true; s.el.hidden = true; } }
  private fill(): void {
    const n = this.data.length, long = n > WHOLE && this.p.way !== 'across';
    if (!n && this.p.empty?.length && !this.none) { this.none = this.mk.empty(this.where); if (this.none) this.el.append(this.none); }
    if (this.none) this.none.hidden = n > 0;
    this.all.hidden = n === 0;
    if (long !== this.long) { this.long = long; this.el.classList.toggle('gs-long', long); this.high = 0; if (!long) { this.all.style.height = ''; for (const s of this.slots) { s.el.style.cssText = s.el.style.cssText.replace(/(top|left|width): [^;]+;?/g, ''); s.el.removeAttribute('aria-posinset'); s.el.removeAttribute('aria-setsize'); } } }
    if (this.p.first && this.pick) { const now = this.store.own.get(this.pick); if (!this.data.some((r) => r.id === now)) this.store.set(this.pick, this.data[0]?.id ?? ''); }
    if (long) { this.measure(); return; }
    for (let i = 0; i < n; i++) this.put(this.slot(i), i);
    for (let i = n; i < this.slots.length; i++) this.rest(this.slots[i]);
  }
  /** a long list: how high a row is, how many stand beside each other */
  private measure(): void {
    if (!this.el.isConnected || !this.el.clientWidth) { queueMicrotask(() => { if (this.el.isConnected && this.long && !this.high) this.measure(); }); if (!this.el.isConnected) return; }
    const gap = this.p.gap ?? 4, w = this.all.clientWidth;
    this.cols = this.p.colMin ? Math.max(1, Math.floor((w + gap) / (this.p.colMin + gap))) : Math.max(1, this.p.cols ?? 1);
    this.el.style.setProperty('--gs-w', this.cols > 1 ? `calc((100% - ${gap * (this.cols - 1)}px) / ${this.cols})` : '100%');
    const s = this.slot(0); this.put(s, 0); this.high = s.el.offsetHeight + gap; if (this.high <= gap) { this.high = 0; return; }
    this.all.style.height = `${Math.ceil(this.data.length / this.cols) * this.high - gap}px`;
    this.seen();
  }
  /** the rows that can be seen, each in the picture its number always has: the one with the keys keeps them as the list goes by */
  private seen(): void {
    if (!this.high) return;
    const view = this.el.clientHeight, top = Math.max(0, Math.floor(this.el.scrollTop / this.high) - ROUND), rows = Math.ceil(view / this.high) + ROUND * 2 + 1, n = this.data.length, cap = rows * this.cols, from = Math.min(top * this.cols, Math.max(0, n - 1)), to = Math.min(n, from + cap);
    while (this.slots.length < Math.min(cap, n)) this.slot(this.slots.length);
    const size = this.slots.length;
    const used = new Uint8Array(size);
    for (let i = from; i < to && i < from + size; i++) { used[i % size] = 1; this.put(this.slots[i % size], i); }
    for (let k = 0; k < size; k++) if (!used[k]) this.rest(this.slots[k]);
  }
  /** the chosen row, or the first, where it can be seen */
  get chosen(): HTMLElement | null { return this.all.querySelector<HTMLElement>('.gs-chosen') ?? null; }
}
