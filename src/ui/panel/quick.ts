// A long list's rows chosen and put in order in Rust (wasm/clay-panel): the same as ./rows.ts `arrange`, which stays for a short list (as quick there), and for
// what is not numbers all through: a formula with a call in it, names in their language's own order (the browser's Intl), values of mixed kinds.
// Cost: fetched (the size of a small picture) the first time a list is that long; then once whenever the rows or what is asked of them change.
import { on, type Node, type Row, type Scope } from '../../game/kit/panel/formula';
import type { How } from './rows';

/** rows: under this there is nothing to gain */
export const LONG = 200;
type Kernel = { rows: import('../../wasm/panel/clay_panel.js').Rows; memory: WebAssembly.Memory };
let kernel: Kernel | null = null, coming: Promise<void> | null = null;
/** it is here (the checks) */
export const quickReady = (): Promise<void> => (coming ??= import('../../wasm/panel/clay_panel.js').then(async (m) => { const memory = (await m.default()).memory; kernel = { rows: new m.Rows(), memory }; }).catch((e: unknown) => { console.warn('long lists are put in order without Rust', e); }));

const TWO: Record<string, number> = { '+': 4, '-': 5, '*': 6, '/': 7, '<': 8, '<=': 9, '>': 10, '>=': 11, '==': 12, '!=': 13, and: 14, or: 15 };
type Kind = 'number' | 'boolean' | 'string';
/** the columns in the memory now, and whose they are */
let whose: readonly Row[] | null = null, cols: string[] = []; const kinds = new Map<string, Kind>(), texts = new Map<string, number>();
const idOf = (t: string): number => { let i = texts.get(t); if (i === undefined) texts.set(t, (i = texts.size)); return i; };

const colsOf = (n: Node | undefined, out: Set<string>): Set<string> => { if (n?.col) out.add(n.col); n?.of?.forEach((x) => colsOf(x, out)); return out; };
function pack(rows: readonly Row[], want: Set<string>): boolean {
  if (whose === rows && [...want].every((c) => kinds.has(c))) return true;
  const n = rows.length, k = kernel!; whose = null; cols = [...want]; kinds.clear(); texts.clear();
  const at = k.rows.room(n, cols.length), to = new Float64Array(k.memory.buffer, at, n * cols.length);
  for (let j = 0; j < cols.length; j++) {
    const c = cols[j], kind = typeof rows[0][c]; if (kind !== 'number' && kind !== 'boolean' && kind !== 'string') return false;
    for (let i = 0; i < n; i++) { const v = rows[i][c]; if (typeof v !== kind || v !== v) return false; to[j * n + i] = kind === 'string' ? idOf(v as string) : +(v as number); } // eslint-disable-line no-self-compare
    kinds.set(c, kind);
  }
  whose = rows; return true;
}
/** a formula as steps; what kind of value it comes to, or null: it is not for here */
function steps(n: Node, s: Scope, out: number[]): Kind | null {
  if (!n.row) { const v = n(s), k = typeof v; if ((k !== 'number' && k !== 'boolean' && k !== 'string') || v !== v) return null; out.push(0, k === 'string' ? idOf(v as string) : +(v as number)); return k; } // eslint-disable-line no-self-compare
  if (n.col) { out.push(1, cols.indexOf(n.col)); return kinds.get(n.col) ?? null; }
  if (!n.op || !n.of) return null;
  const a = steps(n.of[0], s, out); if (!a || (a === 'string' && n.op !== '==' && n.op !== '!=')) return null;
  if (n.op === 'not') { out.push(2, 0); return 'boolean'; } if (n.op === 'neg') { out.push(3, 0); return 'number'; }
  const b = steps(n.of[1], s, out), op = TWO[n.op]; if (!b || !op) return null;
  // (what is alike between two kinds has rules of its own)
  if (op === 12 || op === 13 ? a !== b : b === 'string') return null;
  out.push(op, 0); return op < 8 ? 'number' : 'boolean';
}
/** the rows wanted, in order; null: not by this way */
export function quick(rows: readonly Row[], h: How, s: Scope): readonly Row[] | null {
  if (rows.length < LONG || (!h.only && !h.by)) return null;
  if (!kernel) { void quickReady(); return null; }
  const c: Scope = { ...s, item: undefined }, p: number[] = [], want = colsOf(h.by?.get, colsOf(h.only?.get, new Set()));
  if (!want.size || !pack(rows, want)) return null;
  // (a text alone is so when there is one: not a number to ask of)
  if (h.only) { if (!h.only.get.row) { if (!on(h.only.get(c))) return []; } else { const k = steps(h.only.get, c, p); if (!k || k === 'string') return null; } }
  const only = p.length; if (h.by?.get.row) { const k = steps(h.by.get, c, p); if (!k || k === 'string') return null; }
  const k = kernel; if (!k.rows.ask(new Float64Array(p), only)) return null;
  const n = k.rows.arrange(!!h.down), at = new Uint32Array(k.memory.buffer, k.rows.found(), n), most = h.most ? Math.min(h.most, n) : n, out = new Array<Row>(most);
  for (let i = 0; i < most; i++) out[i] = rows[at[i]]; return out;
}
