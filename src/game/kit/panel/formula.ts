// What a panel works out (src/game/kit/screens.ts): names of values, short formulas over them, and how a number is written. One way to name a
// value everywhere:
//   game.cash   what a graph or code gave this panel (kit.set), else what the engine gives (LIVE), else one of the game's values (world.hour).
//               `cash` alone is the same, as {cash} always was
//   table.goods.rice.price   a cell (its table, its row, its column), or cell('goods', panel.pick, 'price') where the row is worked out
//   setting.volume.all   one of the player's settings        panel.tab   the panel's own; panel.pick.price: of the row a list picked into it
//   item.price   of this row of a list (item.id its name, item.n its place from 1)        in.title   what a piece was given where it stands
// Sums: + - * / ( ), = != < <= > >=, and or not, if(a, b, c), min max round floor ceil abs clamp, sum(list, each) count(list, which), and the
// ways of writing a number: number percent time lap clock short, and those a game made of them and named in its theme (money with its own sign, a
// weight, a score). In a text: {item.price | money}. Put spaces round a minus.
//
// Read once into functions, by this file's own reader: nothing of a panel's is ever run as JavaScript.
export type Val = string | number | boolean | undefined;
export type Row = Record<string, Val>;
export interface Scope {
  read(name: string): Val;
  /** a list by its name (game.goods, table.goods), or none */
  rows(name: string): readonly Row[] | undefined;
  cell(table: string, row: string, column: string): Val;
  item?: Row; n?: number;
  /** what a piece was given, each worked out where the piece stands */
  given?: Record<string, Formula>; outer?: Scope;
}
export interface Formula { get: Node; /** the names it reads (a list's too) */ names: readonly string[]; wrong?: string; /** it is one value and nothing more: its name, so it can be set as well as read */ one?: string }

// ---- what a value is worth
export const num = (v: Val): number => { if (typeof v === 'number') return v; if (typeof v === 'boolean') return +v; const n = v ? Number(v) : 0; return Number.isFinite(n) ? n : 0; };
export const on = (v: Val): boolean => v !== undefined && v !== 0 && v !== '' && v !== 'no' && v !== 'false' && v !== false;
/** a value in a text, as it was before there were formats */
export const say = (v: Val): string => (v === undefined ? '' : typeof v === 'number' ? (Number.isInteger(v) ? v.toLocaleString() : v.toFixed(Math.abs(v) < 10 ? 1 : 0)) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : v);
const plain = (v: Val): string => (v === undefined ? '' : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v));
const counts = (v: Val): boolean => typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && v !== '' && Number.isFinite(Number(v)));
const same = (a: Val, b: Val): boolean => (typeof a === 'string' && typeof b === 'string' ? a === b : typeof a === 'boolean' || typeof b === 'boolean' ? on(a) === on(b) : counts(a) && counts(b) ? num(a) === num(b) : plain(a) === plain(b));
/** which comes first: numbers by size, words by the letters, nothing last */
const words = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
export const order = (a: Val, b: Val): number => (a === undefined || a === '' ? (b === undefined || b === '' ? 0 : 1) : b === undefined || b === '' ? -1 : counts(a) && counts(b) ? num(a) - num(b) : words.compare(plain(a), plain(b)));

// ---- how a number is written
const two = (n: number): string => String(n).padStart(2, '0'), fixed = (v: number, p: number): string => v.toLocaleString('en', { minimumFractionDigits: p, maximumFractionDigits: p });
/** the ways there are */
export const WAYS: Record<string, { says: string; doc: string; put(v: number, places: number): string }> = {
  number: { says: '1,250', doc: 'a number', put: fixed },
  percent: { says: '64%', doc: '0 to 1 as a share of a hundred', put: (v, p) => `${fixed(v * 100, p)}%` },
  time: { says: '2:05', doc: 'seconds as minutes and seconds', put: (v) => { const t = Math.max(0, Math.floor(v)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60; return h ? `${h}:${two(m)}:${two(t % 60)}` : `${m}:${two(t % 60)}`; } },
  lap: { says: '1:23.456', doc: 'seconds to the thousandth', put: (v) => { const t = Math.max(0, Math.round(v * 1000)); return `${Math.floor(t / 60000)}:${two(Math.floor(t / 1000) % 60)}.${String(t % 1000).padStart(3, '0')}`; } },
  clock: { says: '14:20', doc: 'an hour of the day (14.33)', put: (v) => { const t = ((Math.round(v * 60) % 1440) + 1440) % 1440; return `${two(Math.floor(t / 60))}:${two(t % 60)}`; } },
  short: { says: '12.4k', doc: 'a large number made short', put: (v) => { const a = Math.abs(v), [d, s] = a >= 1e6 ? [1e6, 'm'] : a >= 1e3 ? [1e3, 'k'] : [1, '']; return `${Number((v / d).toFixed(a >= 1e3 ? 1 : 0))}${s}`; } },
};
/** one a game made (theme.json `formats`): one of the ways, what stands before and after it, how many places, and whether a whole number goes without them */
export interface Format { way: string; before?: string; after?: string; places?: number; whole?: boolean }
/** what there is before a game says anything: each of the ways by its own name, and money as a plain number, with no sign until the game gives it one */
const START: Record<string, Format> = { ...Object.fromEntries(Object.keys(WAYS).map((k) => [k, { way: k }])), money: { way: 'number', places: 2, whole: true } };
let formats: Record<string, Format> = START;
export const formatsNow = (): Readonly<Record<string, Format>> => formats;
const LETTERS = /^[A-Za-z][A-Za-z0-9_]*$/;
/** the game's own, over those (src/game/kit/screens.ts setScreens) */
export function setFormats(f: Record<string, Format> | undefined): void { formats = { ...START, ...f }; kept.clear(); texts.clear(); }
export function writeAs(name: string, v: number, places?: number): string {
  const f = Object.hasOwn(formats, name) ? formats[name] : undefined, w = f && Object.hasOwn(WAYS, f.way) ? WAYS[f.way] : WAYS.number; if (!f) return say(v);
  const p = Math.max(0, Math.min(8, places ?? f.places ?? 0)), r = Math.round(Math.abs(v) * 10 ** p) / 10 ** p, n = w.put(f.way === 'number' ? r : Math.abs(v), f.whole && Number.isInteger(r) ? 0 : p);
  return `${v < 0 && (f.way !== 'number' || r) && f.way !== 'time' && f.way !== 'lap' && f.way !== 'clock' ? '-' : ''}${f.before ?? ''}${n}${f.after ?? ''}`;
}
export const formatName = (n: string): boolean => LETTERS.test(n) && !Object.hasOwn(CALLS, n);

// ---- reading one
/** a piece of a formula; `op` and `of` say what it is for one that would run it elsewhere (src/ui/panel/quick.ts), `col` the row's own value it is */
export interface Node { (s: Scope): Val; op?: string; of?: readonly Node[]; col?: string; /** it reads the row */ row?: boolean }
const mark = (f: Node, op: string, ...of: Node[]): Node => { f.op = op; f.of = of; f.row = of.some((n) => n.row); return f; };
type Tok = { t: 'n'; v: number } | { t: 's'; v: string } | { t: 'i'; v: string } | { t: 'o'; v: string } | { t: 'e'; v: '' };
// (a dash is part of a name only in a table's, where ids and rows have them)
const TOKEN = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|'([^']*)'|"([^"]*)"|(table\.[A-Za-z0-9_]+(?:[.-][A-Za-z0-9_]+)*|[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)*)|(<=|>=|!=|==|&&|\|\||[-+*/()<>=,!]))/y;
function split(src: string): Tok[] {
  const out: Tok[] = []; let at = 0;
  while (src.slice(at).trim()) {
    TOKEN.lastIndex = at; const m = TOKEN.exec(src); if (!m) throw new Error(`"${src.slice(at).trim().slice(0, 12)}" is not understood`);
    at = TOKEN.lastIndex;
    out.push(m[1] !== undefined ? { t: 'n', v: Number(m[1]) } : m[2] !== undefined ? { t: 's', v: m[2] } : m[3] !== undefined ? { t: 's', v: m[3] } : m[4] !== undefined ? { t: 'i', v: m[4] } : { t: 'o', v: m[5] });
  }
  out.push({ t: 'e', v: '' }); return out;
}
const CALLS: Record<string, [least: number, most: number, f: (a: Val[]) => Val]> = {
  if: [3, 3, () => undefined], min: [1, 9, (a) => Math.min(...a.map(num))], max: [1, 9, (a) => Math.max(...a.map(num))],
  round: [1, 2, ([v, p]) => { const k = 10 ** num(p); return Math.round(num(v) * k) / k; }], floor: [1, 1, ([v]) => Math.floor(num(v))], ceil: [1, 1, ([v]) => Math.ceil(num(v))], abs: [1, 1, ([v]) => Math.abs(num(v))],
  clamp: [3, 3, ([v, a, b]) => Math.max(num(a), Math.min(num(b), num(v)))], upper: [1, 1, ([v]) => plain(v).toUpperCase()], cell: [3, 3, () => undefined], sum: [2, 2, () => undefined], count: [1, 2, () => undefined],
};
export const CALL_NAMES = Object.keys(CALLS);
const ROOTS = /^(game|table|setting|panel|item|in)\./;
/** a name as it is kept: `cash` and `game.cash` are one */
export const nameKey = (n: string): string => (n === 'item' || ROOTS.test(n) ? n : `game.${n}`);

/** a row's own list in hand while sum() and count() go through it: one scope, made once for each place in a formula */
function each(s: Scope, k: Scope, r: Row, n: number): Scope { k.item = r; k.n = n; k.read = s.read; k.rows = s.rows; k.cell = s.cell; k.given = s.given; k.outer = s.outer; return k; }
const nowhere = (): Scope => ({ read: () => undefined, rows: () => undefined, cell: () => undefined });

function build(src: string, names: Set<string>): Node {
  const ts = split(src); let i = 0;
  const is = (v: string): boolean => ts[i].t !== 's' && ts[i].v === v, take = (v: string): boolean => (is(v) ? (i++, true) : false);
  const need = (v: string): void => { if (!take(v)) throw new Error(ts[i].t === 'e' ? `it stops where "${v}" should come` : `"${v}" should come before "${ts[i].v}"`); };
  const name = (n: string): Node => {
    if (n === 'yes' || n === 'true') return () => true; if (n === 'no' || n === 'false') return () => false; if (n === 'nothing') return () => '';
    if (n.startsWith('item.')) { const k = n.slice(5); names.add('item'); const f: Node = (s) => (s.item && Object.hasOwn(s.item, k) ? s.item[k] : k === 'n' ? s.n : undefined); f.row = true; if (k !== 'n') f.col = k; return f; }
    if (n.startsWith('in.')) { const k = n.slice(3); names.add(n); return (s) => { const g = s.given; return g && s.outer && Object.hasOwn(g, k) ? g[k].get(s.outer) : undefined; }; }
    const key = nameKey(n); names.add(key); return (s) => s.read(key);
  };
  const list = (): string => { const t = ts[i++]; if (t.t !== 'i') throw new Error('sum and count want a list\'s name first, like game.goods'); const k = nameKey(t.v); names.add(k); return k; };
  const call = (f: string): Node => {
    const c: (typeof CALLS)[string] = Object.hasOwn(CALLS, f) ? CALLS[f] : [1, 2, ([v, p]) => writeAs(f, num(v), p === undefined ? undefined : num(p))];
    if (!Object.hasOwn(CALLS, f) && !Object.hasOwn(formats, f)) throw new Error(`there is no "${f}(…)"`);
    if (f === 'sum' || f === 'count') {
      const l = list(), had = names.has('item'), e = take(',') ? expr() : null; need(')'); if (!e && f === 'sum') throw new Error('sum wants what to add up: sum(game.cart, item.price)');
      // (the item in here is the list's own, not the row's the formula stands in)
      if (!had) names.delete('item');
      const k = nowhere();
      return (s) => { const rows = s.rows(l); if (!rows) return 0; if (!e) return rows.length; let t = 0; for (let j = 0; j < rows.length; j++) { const v = e(each(s, k, rows[j], j + 1)); t += f === 'sum' ? num(v) : +on(v); } return t; };
    }
    const a: Node[] = []; if (!is(')')) do a.push(expr()); while (take(',')); need(')');
    if (a.length < c[0] || a.length > c[1]) throw new Error(`${f}(…) wants ${c[0] === c[1] ? c[0] : `${c[0]} to ${c[1]}`}, not ${a.length}`);
    if (f === 'if') return (s) => (on(a[0](s)) ? a[1](s) : a[2](s));
    if (f === 'cell') { names.add('table.*'); return (s) => s.cell(plain(a[0](s)), plain(a[1](s)), plain(a[2](s))); }
    const [x, y] = a; if (a.length === 1) { const one: Val[] = [undefined]; return (s) => { one[0] = x(s); return c[2](one); }; } if (a.length === 2) { const two_: Val[] = [undefined, undefined]; return (s) => { const p = x(s), q = y(s); two_[0] = p; two_[1] = q; return c[2](two_); }; }
    return (s) => c[2](a.map((n) => n(s)));
  };
  const atom = (): Node => {
    const t = ts[i++];
    if (t.t === 'n') return () => t.v; if (t.t === 's') return () => t.v;
    if (t.t === 'i') { if (take('(')) { const f = call(t.v); f.row = true; return f; } return name(t.v); }   // (a call: taken to read the row, whatever it does)
    if (t.v === '(') { const e = expr(); need(')'); return e; }
    if (t.v === '-') { const a = atom(); return mark((s) => -num(a(s)), 'neg', a); }
    throw new Error(t.t === 'e' ? 'it stops too soon' : `"${t.v}" has nothing before it`);
  };
  const times = (): Node => { let a = atom(); for (;;) { const b0 = a; if (take('*')) { const b = atom(); a = mark((s) => num(b0(s)) * num(b(s)), '*', b0, b); } else if (take('/')) { const b = atom(); a = mark((s) => { const d = num(b(s)); return d ? num(b0(s)) / d : 0; }, '/', b0, b); } else return a; } };
  const plus = (): Node => { let a = times(); for (;;) { const b0 = a; if (take('+')) { const b = times(); a = mark((s) => { const x = b0(s), y = b(s); return (typeof x === 'string' && !counts(x)) || (typeof y === 'string' && !counts(y)) ? plain(x) + plain(y) : num(x) + num(y); }, '+', b0, b); } else if (take('-')) { const b = times(); a = mark((s) => num(b0(s)) - num(b(s)), '-', b0, b); } else return a; } };
  const than = (): Node => {
    const a = plus();
    if (take('=') || take('==')) { const b = plus(); return mark((s) => same(a(s), b(s)), '==', a, b); } if (take('!=')) { const b = plus(); return mark((s) => !same(a(s), b(s)), '!=', a, b); }
    for (const [o, f] of [['<=', (n: number) => n <= 0], ['>=', (n: number) => n >= 0], ['<', (n: number) => n < 0], ['>', (n: number) => n > 0]] as const) if (take(o)) { const b = plus(); return mark((s) => { const x = a(s), y = b(s); return f(counts(x) || counts(y) ? num(x) - num(y) : order(x, y)); }, o, a, b); }
    return a;
  };
  const not = (): Node => { if (take('not') || take('!')) { const a = not(); return mark((s) => !on(a(s)), 'not', a); } return than(); };
  const and = (): Node => { let a = not(); while (take('and') || take('&&')) { const x = a, b = not(); a = mark((s) => on(x(s)) && on(b(s)), 'and', x, b); } return a; };
  const expr = (): Node => { let a = and(); while (take('or') || take('||')) { const x = a, b = and(); a = mark((s) => on(x(s)) || on(b(s)), 'or', x, b); } return a; };
  const e = expr(); if (ts[i].t !== 'e') throw new Error(`"${ts[i].v}" was not expected`);
  return e;
}

const kept = new Map<string, Formula>(), texts = new Map<string, Text>();
const keep = <T>(m: Map<string, T>, k: string, v: T): T => { if (m.size > 2000) m.clear(); m.set(k, v); return v; };
/** a formula, read once. What is wrong with it is in `wrong`; its value is then nothing */
const ALONE = /^\s*((?:table\.)?[A-Za-z_][A-Za-z0-9_]*(?:[.-][A-Za-z0-9_]+)*)\s*$/, LITERAL = new Set(['yes', 'no', 'true', 'false', 'nothing']);
export function formula(src: string): Formula {
  const had = kept.get(src); if (had) return had;
  const names = new Set<string>();
  try { const get = build(src, names); const only = ALONE.exec(src)?.[1]; return keep(kept, src, { get, names: [...names], one: only && !LITERAL.has(only) ? nameKey(only) : undefined }); } catch (e) { return keep(kept, src, { get: () => undefined, names: [], wrong: (e as Error).message }); }
}

// ---- a text with values in it
/** a value in a text: what is worked out, and how it is written (none: as it is) */
export interface Fill { f: Formula; put?: (v: number) => string }
export interface Text { /** what stands still, and what is filled in, in turn */ bits: readonly (string | Fill)[]; names: readonly string[]; wrong?: string }
const FILL = /\{((?:'[^']*'|"[^"]*"|[^{}'"])*)\}/g;
/** `{item.price | money}`, `{speed}`; what cannot be read stays as it was written. ({key:use} is not this file's: src/game/kit/keys.ts) */
export function textOf(src: string): Text {
  const had = texts.get(src); if (had) return had;
  const bits: (string | Fill)[] = [], names = new Set<string>(); let at = 0, wrong: string | undefined;
  for (const m of src.matchAll(FILL)) {
    if (m[1].startsWith('key:')) continue;
    const [what, how, ...more] = m[1].split(/(?<!\|)\|(?!\|)/), f = formula(what), [name, places] = (how ?? '').trim().split(/\s+/), form = how === undefined ? null : Object.hasOwn(formats, name) ? name : undefined;
    if (f.wrong || form === undefined || more.length) { wrong ??= `{${m[1]}}: ${f.wrong ?? (more.length ? 'one way of writing it at a time' : `"${name}" is no way of writing a number`)}`; continue; }
    if (m.index > at) bits.push(src.slice(at, m.index)); bits.push(form ? { f, put: (v) => writeAs(form, v, places === undefined ? undefined : Number(places)) } : { f }); at = m.index + m[0].length; for (const n of f.names) names.add(n);
  }
  if (at < src.length) bits.push(src.slice(at));
  return keep(texts, src, { bits, names: [...names], wrong });
}
export const put = (b: Fill, v: Val): string => (b.put ? b.put(num(v)) : say(v));
export function fill(t: Text, s: Scope): string { let o = ''; for (const b of t.bits) o += typeof b === 'string' ? b : put(b, b.f.get(s)); return o; }
/** the value a piece's own name stands for, where it stands: "in.amount" set inside a piece sets what the panel gave it, if that is a value and not a sum. '': nothing that can be set */
export function behind(name: string, s: Scope): string { let n = nameKey(name), c: Scope | undefined = s; while (n.startsWith('in.')) { const f: Formula | undefined = c?.given?.[n.slice(3)]; if (!f?.one) return ''; n = f.one; c = c?.outer; } return n; }
/** a setting of a piece as it is written where the piece stands: 5, yes, "Rice", "{item.price}" (the value itself), "{item.n}. {item.name}" (a text) */
export function givenOf(v: Val): Formula {
  if (typeof v !== 'string') return { get: () => v, names: [] };
  const t = textOf(v), [b] = t.bits;
  return t.bits.length === 1 && typeof b !== 'string' && !b.put ? b.f : { get: (s) => fill(t, s), names: t.names, wrong: t.wrong };
}
