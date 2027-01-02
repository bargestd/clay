// What a panel on the screen knows, and who on it shows which of it (src/game/kit/panel/formula.ts says how values are named). Each thing that shows
// something says what it reads; when one of those changes, it alone is worked out again, once, before the next picture, and written only when it came out
// different. Nothing is asked over and over but the few values the engine alone has (the speed, the hour: LIVE), ten times a second, each once.
import { getParam, onParam } from '../../game/params';
import { PARAM_BY_KEY } from '../../game/graph/params';
import { onSetting, setSetting, setting, settingOf } from '../../game/kit/settings';
import { onSaves } from '../../game/kit/saves';
import { cell, onTables, tableOf, type TableFile } from '../../game/kit/tables';
import { LIVE, type ScreenFile } from '../../game/kit/screens';
import { nameKey, type Formula, type Row, type Scope, type Val } from '../../game/kit/panel/formula';
import { setParam } from '../../game/params';
import { soon } from './beat';

/** one thing shown: worked out when what it reads changes */
export interface Watcher { run(): void; where: Place; dirty: boolean }
/** a part of the panel with things of its own to read: a row of a list, a piece. Asleep while it is not to be seen: it is caught up when it is again */
export class Place {
  asleep = false;
  readonly watchers: Watcher[] = [];
  readonly kids: Place[] = [];
  /** (a row's: those that read the row) */
  readonly row = new Set<Watcher>();
  constructor(readonly scope: Scope, readonly up: Place | null = null, /** a row's own: `item` is found here and no higher */ readonly isRow = false) { up?.kids.push(this); }
  get out(): boolean { for (let p: Place | null = this; p; p = p.up) if (p.asleep) return true; return false; } // eslint-disable-line @typescript-eslint/no-this-alias
  all(): void { if (this.asleep) return; for (const w of this.watchers) w.dirty = true; for (const k of this.kids) k.all(); }
}
export interface Source {
  /** what the game gave it, or has: by the name without "game." */
  value(name: string): Val;
  /** whether that was given by code: then it is told of (wake), and not asked for */
  given?(name: string): boolean;
  list?(name: string): readonly Row[] | undefined;
  asks?(): void;
}

const made = new WeakMap<TableFile, readonly Row[]>();
const rowsOf = (t: TableFile): readonly Row[] => { let r = made.get(t); if (!r) made.set(t, (r = t.rows.map((x) => ({ id: x.id, ...x.cells })))); return r; };
const SAME = Symbol('first');

export class Store {
  readonly own = new Map<string, Val>();
  private readonly subs = new Map<string, Set<Watcher>>();
  private readonly off: (() => void)[] = [];
  private readonly told = new Set<string>();
  /** the engine's own values shown here, and what each was: asked for */
  private readonly asked = new Map<string, Val>();
  private readonly cells = new Map<string, [string, string, string]>();
  /** the lists' choices: the panel's value with the chosen row's id, and whose rows they are */
  private readonly picks = new Map<string, string>();
  private readonly chosen = new Map<string, Row | undefined>();
  private gone = false;
  readonly root: Place;
  constructor(private readonly src: Source, s: Pick<ScreenFile, 'values'>, picks: readonly [pick: string, rows: string][]) {
    for (const v of s.values ?? []) this.own.set(v.name, v.value);
    for (const [p, r] of picks) { this.picks.set(p, r); if (!this.own.has(p)) this.own.set(p, ''); }
    this.root = new Place({ read: this.read, rows: this.rows, cell: (t, r, c) => cell(t, r, c) });
  }
  // ---- read
  readonly read = (n: string): Val => {
    const i = n.indexOf('.'), root = n.slice(0, i), k = n.slice(i + 1);
    if (root === 'panel') {
      if (this.own.has(k)) return this.own.get(k);
      const j = k.indexOf('.'), p = k.slice(0, j); if (j < 0 || !this.picks.has(p)) return undefined;
      const r = this.rowOf(p), c = k.slice(j + 1); return r && Object.hasOwn(r, c) ? r[c] : undefined;
    }
    if (root === 'setting') return settingOf(k) ? setting(k) : undefined;
    if (root === 'table') { const c = this.cellOf(n); return c ? cell(c[0], c[1], c[2]) : undefined; }
    if (root === 'item' || root === 'in') return undefined;
    const v = this.src.value(k); return v !== undefined || !PARAM_BY_KEY.has(k) ? v : getParam(k);
  };
  readonly rows = (n: string): readonly Row[] | undefined => {
    if (n.startsWith('game.')) return this.src.list?.(n.slice(5));
    if (n.startsWith('table.')) { const t = tableOf(n.slice(6)); return t && rowsOf(t); }
    return undefined;
  };
  private cellOf(n: string): [string, string, string] | null {
    let c = this.cells.get(n); if (c) return c;
    // (a table's id has dots too: the longest that is one)
    const ps = n.slice(6).split('.');
    for (let k = ps.length - 2; k > 0; k--) { const id = ps.slice(0, k).join('.'); if (tableOf(id)) { this.cells.set(n, (c = [id, ps.slice(k, -1).join('.'), ps.at(-1)!])); return c; } }
    return null;
  }
  /** the row a list chose, as it is now */
  rowOf(pick: string): Row | undefined {
    if (this.chosen.has(pick)) return this.chosen.get(pick);
    const id = this.own.get(pick), r = id === '' || id === undefined ? undefined : this.rows(this.picks.get(pick)!)?.find((x) => x.id === id);
    this.chosen.set(pick, r); return r;
  }
  // ---- changed
  set(k: string, v: Val): void { if (this.own.get(k) === v) return; this.own.set(k, v); this.chosen.delete(k); this.wake(`panel.${k}`); }
  /** a value set from a rule or a part: the panel's own, a setting, one of the game's. False: there is none such to be set */
  put(name: string, v: Val): boolean {
    const n = nameKey(name), i = n.indexOf('.'), root = n.slice(0, i), k = n.slice(i + 1);
    if (root === 'panel' && this.own.has(k)) { this.set(k, v); return true; }
    if (root === 'setting') return setSetting(k, Number(v));
    return root === 'game' && setParam(k, Number(v));
  }
  /** (a list's rows too: who chose from them has another row in hand) */
  wake(key: string): void {
    for (const [p, r] of this.picks) if (r === key || (key === 'table' && r.startsWith('table.'))) { this.chosen.delete(p); this.mark(this.subs.get(`panel.${p}`)); }
    this.mark(this.subs.get(key));
  }
  wakeRow(p: Place): void { this.mark(p.row); }
  private mark(s: Set<Watcher> | undefined): void { if (!s || !s.size || this.gone) return; for (const w of s) w.dirty = true; this.due.push(s); soon(this.flush); }
  private due: Set<Watcher>[] = [];
  readonly flush = (): void => { if (this.gone) return; const d = this.due; this.due = []; for (const s of d) for (const w of s) if (w.dirty && !w.where.out) { w.dirty = false; w.run(); } };
  /** a place seen again: what changed meanwhile */
  awake(p: Place): void { if (!p.asleep) return; p.asleep = false; p.all(); this.caught(p); }
  private caught(p: Place): void { if (p.out) return; for (const w of p.watchers) if (w.dirty) { w.dirty = false; w.run(); } for (const k of p.kids) this.caught(k); }
  // ---- who shows what
  /** `put` told of what `get` gives, now and whenever it is different */
  watch<T>(where: Place, names: readonly string[], get: (s: Scope) => T, put: (v: T, first: boolean) => void): Watcher {
    let was: T | typeof SAME = SAME;
    const w: Watcher = { where, dirty: false, run: () => { const v = get(where.scope); if (v === was) return; const first = was === SAME; was = v; put(v, first); } };
    where.watchers.push(w); this.hear(where, names, w); w.run(); return w;
  }
  of<T extends Val>(where: Place, f: Formula, put: (v: T, first: boolean) => void): void { this.watch(where, f.names, f.get as (s: Scope) => T, put); }
  hear(where: Place, names: readonly string[], w: Watcher): void { for (const n of names) this.one(where, n, w); }
  private one(where: Place, n: string, w: Watcher): void {
    if (n === 'item') { for (let p: Place | null = where; p; p = p.up) if (p.isRow) { p.row.add(w); return; } return; }
    if (n.startsWith('in.')) { for (let p: Place | null = where; p; p = p.up) { const g = p.scope.given; if (g && p.up && p.up.scope.given !== g) { const f = g[n.slice(3)]; if (f) this.hear(p.up, f.names, w); return; } } return; }
    let key = n;
    if (n.startsWith('panel.')) { const k = n.slice(6), j = k.indexOf('.'); if (!this.own.has(k) && j > 0) key = `panel.${k.slice(0, j)}`; }
    else if (n.startsWith('table.')) key = 'table';
    let s = this.subs.get(key); if (!s) { this.subs.set(key, (s = new Set())); this.tell(key); }
    s.add(w);
  }
  /** the first to read it: where its changes come from */
  private tell(key: string): void {
    if (this.told.has(key)) return; this.told.add(key);
    const i = key.indexOf('.'), root = i < 0 ? key : key.slice(0, i), k = key.slice(i + 1); let first = true;
    if (root === 'setting') { if (settingOf(k)) this.off.push(onSetting(k, () => { if (!first) this.wake(key); first = false; })); }
    else if (root === 'table') this.off.push(onTables(() => { this.cells.clear(); this.wake('table'); }));
    else if (root === '~saves') this.off.push(onSaves(() => this.wake(key)));
    else if (root === 'game') {
      if (PARAM_BY_KEY.has(k)) { if (!this.params) { this.params = new Set(); this.off.push(onParam((p) => { if (this.params!.has(p)) this.wake(`game.${p}`); })); } this.params.add(k); }
      if (!this.src.given || (!this.src.given(k) && (Object.hasOwn(LIVE, k) || this.src.value(k) !== undefined))) { this.asked.set(k, this.src.value(k)); this.src.asks?.(); }
    }
  }
  private params: Set<string> | null = null;
  /** something that can only be looked at (the list of keys): with the rest of what is asked for */
  readonly looks: (() => void)[] = [];
  look(f: () => void): void { this.looks.push(f); this.src.asks?.(); }
  get asks(): boolean { return this.asked.size + this.looks.length > 0; }
  /** the engine's own values asked for; whoever shows a changed one is told */
  poll(): void { for (const [k, was] of this.asked) { const v = this.src.value(k); if (v !== was) { this.asked.set(k, v); this.wake(`game.${k}`); } } for (const f of this.looks) f(); }
  end(): void { this.gone = true; for (const f of this.off) f(); this.off.length = 0; this.due = []; }
}
