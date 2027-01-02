// A panel's parts by where they are in it, changed without touching what was there before (src/game/kit/screens.ts says what a part is). "2.0.1" is the third
// part's first part's second; "3.e0" the first of what a list shows when it is empty; "4#0.1" a part of the piece placed at 4, as it is in that copy.
import { textOf, formula, givenOf, nameKey } from '../../game/kit/panel/formula';
import type { OwnValue, Part, PieceFile, Rule, ScreenFile, Step, Style, Theme } from '../../game/kit/screens';

interface Hop { empty: boolean; i: number }
const hops = (at: string): Hop[] => at.split('.').map((k) => (k[0] === 'e' ? { empty: true, i: Number(k.slice(1)) } : { empty: false, i: Number(k) }));
const word = (h: Hop): string => `${h.empty ? 'e' : ''}${h.i}`, join = (h: Hop[]): string => h.map(word).join('.');
export const partAt = (ps: readonly Part[], at: string): Part | undefined => { let p: Part | undefined; hops(at).forEach((h, n) => { p = (n ? (h.empty ? p?.empty : p?.parts) : ps)?.[h.i]; }); return p; };
/** the list `at` is in, changed by `f`, which is given its place in it */
function inList(ps: readonly Part[], path: Hop[], f: (l: Part[], i: number) => Part[]): Part[] {
  if (path.length === 1) return f([...ps], path[0].i);
  const k = path[1].empty ? 'empty' : 'parts';
  return ps.map((p, i) => (i === path[0].i ? { ...p, [k]: inList(p[k] ?? [], path.slice(1), f) } : p));
}
export const setPart = (ps: readonly Part[], at: string, p: Part): Part[] => inList(ps, hops(at), (l, i) => { l[i] = p; return l; });
export const dropPart = (ps: readonly Part[], at: string): Part[] => inList(ps, hops(at), (l, i) => { l.splice(i, 1); return l; });
export const putPart = (ps: readonly Part[], at: string, p: Part): Part[] => inList(ps, hops(at), (l, i) => { l.splice(i, 0, p); return l; });
export const upOf = (at: string): string => at.split('.').slice(0, -1).join('.');
export const nextTo = (at: string, d: number): string => { const n = hops(at); n[n.length - 1].i += d; return join(n); };
export const lastOf = (at: string): number => hops(at).at(-1)!.i;
export const isIn = (at: string, box: string): boolean => at === box || at.startsWith(`${box}.`) || at.startsWith(`${box}#`);
/** those that hold other parts; and those a new part goes into when one is picked */
export const HOLDS = new Set<Part['kind']>(['box', 'scroll', 'tabs', 'list', 'button', 'ring']);
const TAKES = new Set<Part['kind']>(['box', 'scroll']);
/** where a new part goes with `at` picked: into it when it is a box, else after it, else at the end */
export function placeFor(ps: readonly Part[], at: string): string {
  const p = at ? partAt(ps, at) : undefined;
  // (a list's row, a page of tabs: into the one box that is there)
  const inner = p && (p.kind === 'list' || p.kind === 'tabs') ? p.parts?.[0] : undefined;
  if (inner && TAKES.has(inner.kind)) return `${at}.0.${inner.parts?.length ?? 0}`;
  return p && (TAKES.has(p.kind) || (p.kind === 'list' && !p.parts?.length)) ? `${at}.${p.parts?.length ?? 0}` : p ? nextTo(at, 1) : ps.length === 1 && ps[0].kind === 'box' ? `0.${ps[0].parts?.length ?? 0}` : String(ps.length);
}
/** a part carried to a place, and where it is after: not into itself */
export function movePart(ps: readonly Part[], from: string, to: string): { parts: Part[]; at: string } | null {
  const p = partAt(ps, from);
  if (!p || isIn(to, from)) return null;
  const a = hops(from), b = hops(to), n = a.length - 1;
  // (it is taken out first: what came after it in its own list moves up one)
  if (b.length > n && a.slice(0, n).every((x, i) => word(x) === word(b[i])) && b[n].empty === a[n].empty && b[n].i > a[n].i) b[n].i--;
  const at = join(b);
  return at === from ? null : { parts: putPart(dropPart(ps, from), at, p), at };
}
/** every part, with where it is, from the top down */
export function each(ps: readonly Part[] | undefined, f: (p: Part, at: string) => void, up = ''): void { ps?.forEach((p, i) => { const a = up ? `${up}.${i}` : String(i); f(p, a); each(p.parts, f, a); p.empty?.forEach((q, j) => { f(q, `${a}.e${j}`); each(q.parts, f, `${a}.e${j}`); }); }); }
/** those of several that are in none of the others, in their order on the panel */
export function outermost(ps: readonly Part[], ats: readonly string[]): string[] { const order: string[] = []; each(ps, (_, a) => order.push(a)); return order.filter((a) => ats.includes(a) && !ats.some((b) => b !== a && isIn(a, b))); }
/** several put into a box where the first of them was */
export function boxed(ps: readonly Part[], ats: readonly string[]): { parts: Part[]; at: string } | null {
  const out = outermost(ps, ats); if (!out.length) return null; const up = upOf(out[0]), box: Part = { kind: 'box', way: (up && partAt(ps, up)?.way) || 'down', gap: (up && partAt(ps, up)?.gap) || 8, parts: out.map((a) => partAt(ps, a)!) };
  let next = [...ps]; for (const a of [...out].reverse()) next = dropPart(next, a);
  return { parts: putPart(next, out[0], box), at: out[0] };
}
/** a part without what is `undefined` in it */
export function tidy<T extends object>(o: T): T { const n = { ...o }; for (const k of Object.keys(n) as (keyof T)[]) if (n[k] === undefined) delete n[k]; return n; }
/** a part as it is where `over` lies over it; and what has to lie over `base` for it to be `next`: only what differs */
export const over = (p: Part, b: Partial<Part> | undefined): Part => (b ? tidy({ ...p, ...b, look: b.look || p.look ? { ...p.look, ...b.look } : undefined }) : p);
export function differs(base: Part, next: Part): Partial<Part> | undefined {
  const o: Record<string, unknown> = {}, b = base as unknown as Record<string, unknown>, n = next as unknown as Record<string, unknown>;
  for (const k of Object.keys(n)) if (JSON.stringify(n[k]) !== JSON.stringify(b[k])) o[k] = k === 'look' ? Object.fromEntries(Object.entries(next.look ?? {}).filter(([j, v]) => JSON.stringify(v) !== JSON.stringify((base.look as Record<string, unknown> | undefined)?.[j]))) : n[k];
  // (switched off where it is on underneath; anything else taken away is as it is underneath)
  for (const k of Object.keys(b)) if (!(k in n) && b[k] === true) o[k] = false;
  return Object.keys(o).length ? (o as Partial<Part>) : undefined;
}

// ---- what a panel reads and says
export const rulesOf = (d: ScreenFile | PieceFile): Rule[] => { const out = 'screen' in d ? [...(d.logic ?? [])] : []; each(d.parts, (p) => out.push(...(p.logic ?? []))); return out; };
export const stepsIn = (l: readonly Step[] | undefined): Step[] => (l ?? []).flatMap((s) => [s, ...stepsIn(s.then), ...stepsIn(s.else)]);
/** every name its formulas and texts read, the lists it shows, and the messages it tells or asks; those of its pieces too */
export function wantsOf(d: ScreenFile | PieceFile, pieces: readonly PieceFile[], deep = 0): { names: Set<string>; lists: Set<string>; messages: Set<string> } {
  const names = new Set<string>(), lists = new Set<string>(), messages = new Set<string>(), f = (x: string | undefined): void => { if (x) for (const n of formula(x).names) names.add(n); }, t = (x: string | undefined): void => { if (x?.includes('{')) for (const n of textOf(x).names) names.add(n); }, look = (s: Style | undefined): void => s?.if?.forEach((c) => f(c.when));
  each(d.parts, (p) => {
    t(p.text); t(p.src); t(p.path); f(p.when); f(p.off); f(p.on); f(p.only); f(p.sort); look(p.look); look(p.eachLook); if (p.kind === 'bar' || p.kind === 'ring') f(p.bind);
    if (p.kind === 'list' && p.rows) lists.add(nameKey(p.rows)); for (const v of Object.values(p.set ?? {})) for (const n of givenOf(v).names) names.add(n);
    const q = p.kind === 'piece' && deep < 8 ? pieces.find((x) => x.piece === p.piece) : undefined; if (q) { const w = wantsOf(q, pieces, deep + 1); for (const n of w.names) if (!n.startsWith('in.')) names.add(n); for (const n of w.lists) lists.add(n); for (const n of w.messages) messages.add(n); }
  });
  for (const r of rulesOf(d)) { f(r.is); f(r.if); for (const s of stepsIn(r.do)) { f(s.to); f(s.is); if ((s.do === 'tell' || s.do === 'ask') && s.name) messages.add(s.name); } }
  for (const l of lists) names.delete(l); return { names, lists, messages };
}

// ---- names changed everywhere they are used
type Json = unknown;
/** every text in it put through `f`, which is told under which key it stands */
const through = (v: Json, f: (s: string, key: string) => string, key = ''): Json => (typeof v === 'string' ? f(v, key) : Array.isArray(v) ? v.map((x) => through(x, f, key)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, through(x, f, k)])) : v);
const PROSE = new Set(['doc', 'title', 'screen', 'piece', 'kind', 'name', 'hint']);
/** a value of a panel's own, or a setting of a piece (`root` panel or in), by another name */
export const renameValue = <T extends ScreenFile | PieceFile>(d: T, root: 'panel' | 'in', from: string, to: string): T => { const re = new RegExp(`\\b${root}\\.${from}\\b`, 'g'); return through(d, (s, k) => (k === 'name' ? (s === `${root}.${from}` ? `${root}.${to}` : s) : PROSE.has(k) ? s : s.replace(re, `${root}.${to}`))) as T; };
/** a part's name in the rules that show it, hide it or go to it */
export const renamePart = <T extends ScreenFile | PieceFile>(d: T, from: string, to: string): T => { const go = (v: Json): Json => (Array.isArray(v) ? v.map(go) : v && typeof v === 'object' ? (() => { const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, go(x)])) as Record<string, Json>; if (['show', 'hide', 'focus', 'move'].includes(o.do as string) && o.name === from) o.name = to; return o; })() : v); return go(d) as T; };
/** a style, a colour, a move or a way of writing, in everything that names it */
export function renameOf<T extends ScreenFile | PieceFile | Theme>(d: T, what: 'style' | 'colour' | 'move' | 'format', from: string, to: string): T {
  const esc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), put = new RegExp(`(\\|\\s*)${esc}\\b`, 'g'), call = new RegExp(`\\b${esc}(\\s*\\()`, 'g'), colour = new RegExp(`^${esc}(?=$|\\s)`);
  return through(d, (s, k) => (what === 'style' ? (k === 'style' || k === 'each' ? (s === from ? to : s) : s) : what === 'move' ? (k === 'how' && s === from ? to : s) : what === 'colour' ? (['bg', 'ink', 'edge', 'colour', 'tint'].includes(k) ? s.replace(colour, to) : s) : PROSE.has(k) ? s : s.replace(put, `$1${to}`).replace(call, `${to}$1`))) as T;
}
/** how many parts use a style, a colour, a move or a way of writing */
export function usesOf(d: ScreenFile | PieceFile | Theme, what: 'style' | 'colour' | 'move' | 'format', name: string): number { let n = 0; const a = JSON.stringify(d), b = JSON.stringify(renameOf(d, what, name, '\u0001')); for (let i = b.indexOf('\\u0001'); i >= 0; i = b.indexOf('\\u0001', i + 1)) n++; return a === b ? 0 : n; }

/** a part as a piece of its own, and the copy that takes its place: what it read of the panel's, or of its row, is now given to it */
export function pieceFrom(p: Part, id: string, own: readonly OwnValue[] | undefined, piece = false): { file: PieceFile; copy: Part } {
  const settings: OwnValue[] = [], set: Record<string, string> = {}, { pin, when, w, h, start, ...rest } = p, re = piece ? /\b(item|in)\.([A-Za-z_]\w*)()/g : /\b(panel|item)\.([A-Za-z_]\w*)(?:\.([A-Za-z_]\w*))?/g;
  const inner = (q: Part, inRow: boolean): Part => { const { parts, empty, ...o } = q, row = inRow || q.kind === 'list';
    const k = through(o, (s, key) => (PROSE.has(key) && !/^(panel|in)\./.test(s) ? s : s.replace(re, (all, root: string, n: string, col: string) => {
      if (root === 'item' && row) return all; const name = col ? `${n}_${col}` : n, v = own?.find((x) => x.name === n);
      if (!settings.some((x) => x.name === name)) settings.push(root === 'panel' && v && !col ? { name, kind: v.kind, value: v.value } : { name, kind: 'text', value: '' }); set[name] = `{${all}}`; return `in.${name}`;
    }))) as Part; return tidy({ ...k, parts: parts?.map((x) => inner(x, row)), empty: empty?.map((x) => inner(x, inRow)) }); };
  const file: PieceFile = { piece: id, title: id[0].toUpperCase() + id.slice(1).replace(/[.-]/g, ' '), settings, parts: [inner(tidy({ ...rest, w, h } as Part), false)] };
  if (!settings.length) delete file.settings;
  return { file, copy: tidy({ kind: 'piece', piece: id, pin, when, start, set: settings.length ? set : undefined } as Part) };
}
