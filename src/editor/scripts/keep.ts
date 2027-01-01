// What a script in JavaScript held, kept while a new version takes its place. The rule, as the guide has it (public/clay/scripts.md):
//   the new one is made and its start() runs, so that what it listens to and waits for is its own; then each field the old one had is put
//   back into the field of that name. Not where the new one is written to start as something else, nor where it is of another kind now,
//   nor one the script no longer has. Numbers, texts, yes and no, lists and plain objects of them are kept; things and lights are those the new
//   start() finds, and only where it finds none the old; functions and objects of the script's own classes are the new one's.
/** of the world (a thing, a light): held as it is, never looked into */
export type Ours = (o: object) => boolean;
interface Held { v: unknown; world: boolean }
export type Fields = Map<string, Held>;
/** what Clay gives every script, which is not its own */
export const GIVEN = new Set(['world', 'props', 'thing', 'on', 'after', 'every']);
const NO = Symbol('not to be kept'), plain = (o: object): boolean => { const p: unknown = Object.getPrototypeOf(o); return p === Object.prototype || p === null; };

/** a copy, so that neither version can spoil the other's */
function copy(v: unknown, ours: Ours, been: Map<object, unknown>, seen: { world: boolean }): unknown {
  if (typeof v === 'function' || typeof v === 'symbol') return NO;
  if (!v || typeof v !== 'object') return v;
  if (ours(v)) { seen.world = true; return v; }
  if (been.has(v)) return been.get(v);
  const put = <T extends object>(to: T): T => { been.set(v, to); return to; }, on = (x: unknown): unknown => copy(x, ours, been, seen);
  if (Array.isArray(v)) { const to = put([] as unknown[]); to.length = v.length; for (const k of Object.keys(v)) { const d = Object.getOwnPropertyDescriptor(v, k)!, x = 'value' in d ? on(d.value) : NO; if (x === NO) return NO; (to as unknown as Record<string, unknown>)[k] = x; } return to; }
  if (v instanceof Map && Object.getPrototypeOf(v) === Map.prototype) { const to = put(new Map<unknown, unknown>()); for (const [a, b] of v) { const k = on(a), x = on(b); if (k === NO || x === NO) return NO; to.set(k, x); } return to; }
  if (v instanceof Set && Object.getPrototypeOf(v) === Set.prototype) { const to = put(new Set<unknown>()); for (const a of v) { const k = on(a); if (k === NO) return NO; to.add(k); } return to; }
  if (v instanceof Date || (ArrayBuffer.isView(v) && !(v instanceof DataView))) return put(structuredClone(v));
  if (!plain(v)) return NO;
  const to = put(Object.create(Object.getPrototypeOf(v) as object | null) as Record<string, unknown>);
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(v))) { if (!d.enumerable) continue; const x = 'value' in d ? on(d.value) : NO; if (x === NO) return NO; to[k] = x; }
  return to;
}
/** a script's own fields, as they stand. What is worked out when asked for (a getter) is never asked */
export function own(self: object): [string, unknown][] {
  return Object.entries(Object.getOwnPropertyDescriptors(self)).filter(([k, d]) => d.enumerable && 'value' in d && !GIVEN.has(k)).map(([k, d]) => [k, d.value as unknown]);
}
export function fieldsOf(self: object, ours: Ours): Fields {
  const out: Fields = new Map(), been = new Map<object, unknown>();
  for (const [k, v] of own(self)) { const seen = { world: false }, c = copy(v, ours, been, seen); if (c !== NO) out.set(k, { v: c, world: seen.world }); }
  return out;
}

const kind = (v: unknown): unknown => (v === null ? 'null' : typeof v !== 'object' ? typeof v : plain(v) ? Object.prototype : Object.getPrototypeOf(v));
const empty = (v: unknown): boolean => v === null || v === undefined || (Array.isArray(v) ? !v.length : v instanceof Map || v instanceof Set ? !v.size : typeof v === 'object' && plain(v) && !Object.keys(v).length);
/** into what is there already, as what start() made may hold on to it */
function fill(to: object, v: object): boolean {
  if (Array.isArray(to)) { const l = v as unknown[]; to.length = l.length; for (let i = 0; i < l.length; i++) if (i in l) to[i] = l[i] as never; else delete to[i]; return true; }
  if (to instanceof Map) { to.clear(); for (const [k, x] of v as Map<unknown, unknown>) to.set(k, x); return true; }
  if (to instanceof Set) { to.clear(); for (const x of v as Set<unknown>) to.add(x); return true; }
  if (!plain(to)) return false;
  for (const k of Object.keys(to)) delete (to as Record<string, unknown>)[k];
  Object.assign(to, v); return true;
}
/** what the old one held, into the new one once it has started. `was` and `now`: how the two are written to start; `text`: the new one's */
export function putBack(self: Record<string, unknown>, old: Fields, was: Map<string, string>, now: Map<string, string>, text: string, ours: Ours): void {
  const of = (x: unknown): boolean => !!x && typeof x === 'object' && ours(x);
  for (const [k, { v, world }] of old) {
    if (v === undefined || Number.isNaN(v)) continue;
    const a = was.get(k), b = now.get(k), d = Object.getOwnPropertyDescriptor(self, k);
    if (b !== undefined && a !== b) continue;
    if (!d) { if (new RegExp(`(?<![\\w$])${k.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}(?![\\w$])`).test(text)) self[k] = v; continue; }
    if (!('value' in d) || !d.writable) continue;
    const c = d.value as unknown;
    if (v === null ? c !== null && typeof c !== 'object' : c !== null && c !== undefined && (kind(c) !== kind(v) || (of(c) !== of(v) && !empty(c)))) continue;
    if (world && !empty(c)) continue;
    if (!(c && v && typeof c === 'object' && !of(v) && !Object.isFrozen(c) && fill(c, v))) self[k] = v;
  }
}
