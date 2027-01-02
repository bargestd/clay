// Prefabs in the world: one master, many copies (docs/research/prefabs, docs/game/kit.md). The file keeps each master once and of each copy
// where it stands and how it differs; the world in memory has every copy's pieces as the plain things they are (a model, a light, an area),
// among the others in their own lists, so what draws, lights or scripts things needs to know nothing of prefabs. A piece is told by the `~`
// in its id (`copy~piece`): those are taken out again before anything is written (`packed`). The laying out is Rust's (wasm/clay-doc
// prefab.rs). A world with no copy in it fetches and does nothing.
import type { Prefabs } from '../wasm/doc/clay_doc.js';
import type { Hook, WorldEditsData } from '../data/worldEdits';

/** the lists of the world a piece can be in. A new kind of thing joins with a line in prefab.rs `shape` and its four answers in src/editor/prefab/piecers.ts */
export const LISTS = ['assets', 'lights', 'triggers', 'fx', 'sounds', 'texts', 'cars', 'people'] as const;
export type ListId = (typeof LISTS)[number];
export type Rec = { id: string; hidden?: boolean } & Record<string, unknown>;
export const isPiece = (id: string): boolean => id.includes('~');
/** the copy a piece is of, and the way down to it from there */
export const copyIdOf = (piece: string): string => piece.slice(0, piece.indexOf('~'));
export const wayOf = (piece: string): string => piece.slice(piece.indexOf('~') + 1);

export interface Piece { id: string; list: ListId | 'copies'; rec: Record<string, unknown> }
export type SettingKind = 'number' | 'colour' | 'text' | 'switch' | 'choice';
/** what whoever places a copy may set by name: one value, given to one or more fields of its pieces */
export interface Setting { key: string; label: string; kind: SettingKind; def?: unknown; min?: number; max?: number; step?: number; options?: string[]; to: [piece: string, path: string][] }
/** a copy's (or a variant's) differences: settings by name, fields by piece (null: a field it has no more), pieces taken out and put in */
export interface Differs { set?: Record<string, unknown>; changes?: Record<string, Record<string, unknown>>; removed?: string[]; added?: Piece[] }
export interface PrefabRec extends Differs { name: string; pieces: Piece[]; settings?: Setting[]; base?: string }
/** where a copy stands: local metres, its lift over the ground, the ground's own height there (lights are kept by height), turn in radians */
export interface CopyRec extends Differs { id: string; prefab: string; name?: string; x: number; y: number; dz: number; g: number; turn: number; size: number; hidden?: boolean }

const HOOKED: Partial<Record<ListId | 'copies', string>> = { lights: 'lgt:', sounds: 'snd:', fx: 'fx:', texts: 'txt:', triggers: '' };
/** the key scripts on a thing of a list are kept by (src/editor/scripts/hooks.ts), where the thing does not carry them itself */
export const hookKey = (list: ListId | 'copies', id: string): string | null => (HOOKED[list] === undefined ? null : HOOKED[list] + id);

interface Told { lists: Partial<Record<ListId | 'copies', Rec[]>>; bad: [string, string][]; asleep: [string, string][] }
let core: typeof import('../wasm/doc/clay_doc.js') | null = null;
/** the Rust fetched: before the first copy is laid out */
export async function prefabCore(): Promise<void> { if (core) return; const m = await import('../wasm/doc/clay_doc.js'); await m.default(); core = m; }

export class Laying {
  private rust: Prefabs | null = null;
  private masters = new Map<string, string>();
  /** each copy as it was laid out, and what came of it */
  private readonly copies = new Map<string, { text: string; prefab: string; lists: Map<ListId | 'copies', Rec[]> }>();
  hooks: Record<string, Hook> = {};
  /** what is wrong with a copy, and its changes with nothing to change any more, by copy */
  readonly bad = new Map<string, string>();
  readonly asleep = new Map<string, string[]>();

  get size(): number { return this.copies.size; }
  /** every piece of a list, of all copies */
  of(list: ListId | 'copies'): Rec[] { const out: Rec[] = []; for (const c of this.copies.values()) { const l = c.lists.get(list); if (l) out.push(...l); } return out; }
  /** one copy's pieces, by list ("copies": the prefabs within it) */
  piecesOf(id: string): ReadonlyMap<ListId | 'copies', Rec[]> { return this.copies.get(id)?.lists ?? new Map(); }
  /** a list with the pieces that are not in it already (those of a copy open in the editor are rows, and are) */
  full<T extends { id: string }>(list: ListId, recs: readonly T[]): T[] {
    if (!this.copies.size) return recs as T[];
    const has = new Set<string>();
    for (const r of recs) if (isPiece(r.id)) has.add(r.id);
    const mine = this.of(list) as unknown as T[];
    return [...recs, ...(has.size ? mine.filter((r) => !has.has(r.id)) : mine)];
  }

  /** the world's masters and copies as they now are: only what changed is laid out again. Which lists are different for it */
  update(masters: Readonly<Record<string, PrefabRec>> = {}, copies: readonly CopyRec[] = []): Set<ListId> {
    const out = new Set<ListId>();
    if (!copies.length && !this.copies.size) { this.masters.clear(); this.rust?.free(); this.rust = null; return out; }
    const now = new Map(Object.entries(masters).map(([k, v]) => [k, JSON.stringify(v)])), changed = new Set<string>();
    if (!this.rust) { this.rust = new core!.Prefabs(JSON.stringify(masters)); for (const k of now.keys()) changed.add(k); } else {
      for (const [k, t] of now) if (this.masters.get(k) !== t) { this.rust.set(k, t); changed.add(k); }
      for (const k of this.masters.keys()) if (!now.has(k)) { this.rust.set(k, undefined); changed.add(k); }
    }
    this.masters = now;
    const hit = new Map<string, boolean>(), stale = (k: string): boolean => { let v = hit.get(k); if (v === undefined) hit.set(k, v = changed.size > 0 && this.rust!.within(k).some((x) => changed.has(x))); return v; };
    const gone = new Set(this.copies.keys()), due: CopyRec[] = [], texts = new Map<string, string>();
    for (const c of copies) {
      gone.delete(c.id);
      const text = JSON.stringify(c);
      if (this.copies.get(c.id)?.text === text && !stale(c.prefab)) continue;
      due.push(c); texts.set(c.id, text);
    }
    const note = (id: string): void => { for (const k of this.copies.get(id)?.lists.keys() ?? []) if (k !== 'copies') out.add(k); };
    for (const id of gone) { note(id); this.copies.delete(id); this.bad.delete(id); this.asleep.delete(id); }
    if (due.length) {
      for (const c of due) { note(c.id); this.bad.delete(c.id); this.asleep.delete(c.id); this.copies.set(c.id, { text: texts.get(c.id)!, prefab: c.prefab, lists: new Map() }); }
      const told = JSON.parse(this.rust.lay(`[${due.map((c) => texts.get(c.id)).join()}]`)) as Told;
      for (const [k, l] of Object.entries(told.lists) as [ListId | 'copies', Rec[]][]) for (const r of l) {
        const c = this.copies.get(copyIdOf(r.id))!.lists, at = c.get(k);
        if (at) at.push(r); else c.set(k, [r]);
      }
      for (const [id, why] of told.bad) this.bad.set(copyIdOf(`${id}~`), why);
      for (const [id, piece] of told.asleep) { const top = copyIdOf(`${id}~`); this.asleep.set(top, [...this.asleep.get(top) ?? [], id === top ? piece : `${wayOf(id)}~${piece}`]); }
      for (const c of due) note(c.id);
    }
    if (due.length || gone.size) this.hooked();
    return out;
  }
  /** the scripts on pieces that do not carry them themselves, as the world keeps them */
  private hooked(): void {
    this.hooks = {};
    for (const c of this.copies.values()) for (const [list, l] of c.lists) for (const r of l) {
      const h = r.hook as Hook | undefined, key = h && hookKey(list, r.id);
      if (h && key) this.hooks[key] = { ...h, name: String(r.name ?? h.name ?? ''), at: (r.ring as [number, number][] | undefined)?.[0] ?? (r.at_m as [number, number] | undefined)?.slice(0, 2) as [number, number] | undefined ?? [Number(r.x), Number(r.y)] };
    }
  }
  /** a copy laid out as it would be there, and nothing kept: while it is dragged */
  trial(c: CopyRec): Partial<Record<ListId | 'copies', Rec[]>> { return this.rust ? (JSON.parse(this.rust.lay(JSON.stringify([c]))) as Told).lists : {}; }
  /** what a piece as it now is has of its own (null: it is as its master says) */
  own(c: CopyRec, way: string, now: object): Record<string, unknown> | null { const t = this.rust?.own(JSON.stringify(c), way, JSON.stringify(now)); return t ? JSON.parse(t) as Record<string, unknown> : null; }
  loops(outer: string, inner: string): boolean { return outer === inner || !!this.rust?.loops(outer, inner); }
}
/** a thing of the world measured from where a copy stands, as a piece of its master is kept */
export const localTo = (c: CopyRec, list: ListId | 'copies', rec: object): Record<string, unknown> => JSON.parse(core!.Prefabs.local(JSON.stringify(c), list, JSON.stringify(rec))) as Record<string, unknown>;

type Lists = Record<string, unknown>;
const listOf = (w: Lists, k: ListId): readonly Rec[] => (k === 'lights' ? (w.lights as { lights?: Rec[] } | undefined)?.lights : w[k] as Rec[] | undefined) ?? [];
function put(w: Lists, k: ListId, l: readonly Rec[]): void {
  if (k === 'lights') {
    const was = w.lights as { version: number; lights: readonly Rec[]; models: object } | undefined, models = was?.models ?? {};
    if (l.length || Object.keys(models).length) w.lights = { ...was, version: 1, lights: l, models }; else delete w.lights;
  } else if (l.length) w[k] = l; else delete w[k];
}
/** the copies' pieces put in the world's lists, in place of those there */
export function lay(w: WorldEditsData, by: Laying, lists: Iterable<ListId> = LISTS): void {
  for (const k of lists) { const own = listOf(w as unknown as Lists, k).filter((r) => !isPiece(r.id)), mine = by.of(k); if (mine.length || own.length !== listOf(w as unknown as Lists, k).length) put(w as unknown as Lists, k, [...own, ...mine]); }
  const own = Object.fromEntries(Object.entries(w.hooks ?? {}).filter(([k]) => !isPiece(k))), all = { ...own, ...by.hooks };
  if (Object.keys(all).length) w.hooks = all; else delete w.hooks;
}
/** the world as the file keeps it: with no piece of a copy in it (the same object where there are none) */
export function packed(w: WorldEditsData): WorldEditsData {
  if (!w.copies?.length && !LISTS.some((k) => listOf(w as unknown as Lists, k).some((r) => isPiece(r.id)))) return w;
  const out = { ...w };
  lay(out, NONE);
  return out;
}
const NONE = new Laying();
/** a world read from a file, its copies laid out in it: an exported game's */
export async function unpacked(w: WorldEditsData): Promise<Laying | null> {
  if (!w.copies?.length) return null;
  await prefabCore();
  const l = new Laying();
  l.update(w.prefabs, w.copies); lay(w, l);
  for (const [id, why] of l.bad) console.warn(`prefab copy ${id}: ${why}`);
  return l;
}
