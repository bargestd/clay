// Play in the editor: the scripts run as in a game (src/script/run.ts), and besides, one that is saved goes on with what it held, what each
// holds can be looked at, and how long each takes can be measured. Looking and measuring happen only while somebody asks; an exported
// game has none of it, as nothing of this file is in it.
import { isBuilt } from '../../script/files';
import { IN } from '../../script/native';
import { type Going, Run, type ThingFace, thingOf } from '../../script/run';
import { type Fields, fieldsOf, GIVEN, own, putBack } from './keep';

type Own = Record<string, unknown>;
interface Kept { n: number; text: string; fields: Fields; /** what its save() gave */ saved?: unknown; near: { event: string; within: number }[]; /** one that is built (Rust, Zig, C++): what it saved */ bytes?: Uint8Array }
export interface Cost { file: string; /** on so many */ on: number; /** ms a frame, on average, and the worst of the last looks */ ms: number; worst: number }
interface Sum { ms: number; frame: number; worst: number; shown: number; top: number[] }

const native = (g: Going): boolean => isBuilt(g.on.file);
/** what it is to src/script/native.ts */
const its = (g: Going): { kept(): Uint8Array; values(): [string, string][] | null } | undefined => (g.block ? g.self[IN] : g.self) as never;
/** where its keep is said: on the class, or the block's object */
const afresh = (g: Going): boolean => ((g.block ? g.loaded.blocks[g.on.name ?? ''] : g.loaded.thing)?.what as { keep?: unknown } | undefined)?.keep === false;
const sizeOf = (of: object): (() => number) => Object.getOwnPropertyDescriptor(of, 'size')!.get!, MANY = sizeOf(Map.prototype), EACH = sizeOf(Set.prototype);
let read: typeof import('../code/reads') | null = null;
/** before a script is changed the one who reads scripts is there (fetched once) */
export const ready = async (): Promise<void> => { read ??= await import('../code/reads'); };

export class Watched extends Run {
  private readonly lights = new WeakSet<object>();
  private readonly held = new Map<string, Kept>();
  /** being started in the place of an older one: what that held is not yet in it */
  private starting: Going | null = null;
  private readonly ours = (o: object): boolean => !!thingOf(o as ThingFace) || this.lights.has(o);

  override lightsOf(is: (id: string, name: string) => boolean): ReturnType<Run['lightsOf']> { const l = super.lightsOf(is); for (const x of l) this.lights.add(x); return l; }
  protected override blockFace(b: Parameters<Run['blockFace']>[0]): ReturnType<Run['blockFace']> { const f = super.blockFace(b); this.lights.add(f); return f; }

  // ---- one saved while it plays goes on with what it held
  private keep(g: Going): Kept {
    const k: Kept = { n: g.loaded.n, text: g.loaded.text ?? '', fields: new Map(), near: g.heard.filter((h) => h.near).map(({ event, within }) => ({ event, within })) };
    try {
      if (native(g)) { const b = its(g)?.kept(); if (b?.length) k.bytes = b; return k; }
      k.fields = fieldsOf(g.self, this.ours);
      if (!g.block && typeof g.self.save === 'function') k.saved = (g.self.save as () => unknown)();
    } catch (e) { console.warn(`${g.on.file} on ${g.what}: what it held could not all be kept`, e); }
    return k;
  }
  protected override begin(g: Going, old?: Going): void {
    const waits = this.held.get(g.key); this.held.delete(g.key);
    // (only what is set for it changed: one in JavaScript starts afresh, as what it held may come of that)
    if (!native(g) && old?.loaded === g.loaded) { super.begin(g, old); return; }
    if (old && !g.block && !native(g) && typeof g.self.swap === 'function') { this.going.set(g.key, g); this.call(g, 'swap', old.self); return; }
    const k = old ? this.keep(old) : waits && (native(g) || waits.n !== g.loaded.n) ? waits : undefined;
    // (one that is built has stopped as it was kept)
    if (old && !native(g)) this.end(old);
    this.starting = g;
    if (native(g) && k?.bytes) { this.going.set(g.key, g); this.call(g, 'swap', { kept: () => k.bytes! }, g.block); } else super.begin(g);
    if (k && this.going.get(g.key) === g && !native(g) && !afresh(g)) this.safe(g, () => {
      for (const h of g.heard) if (k.near.some((w) => w.event === h.event && w.within === h.within)) h.near = true;
      if (!g.block && k.saved !== undefined && typeof g.self.load === 'function') (g.self.load as (v: unknown) => void)(k.saved);
      else putBack(g.self as Own, k.fields, this.firsts(k.text, g), this.firsts(g.loaded.text ?? '', g), g.loaded.text ?? '', this.ours);
    });
    this.starting = null;
    // (it went wrong at once: what was held waits for the next one)
    if (k && this.going.get(g.key) !== g) this.held.set(g.key, k); else if (k?.bytes) this.last.set(g, k);
  }
  private readonly last = new WeakMap<Going, Kept>();
  private firsts(text: string, g: Going): Map<string, string> { return text && read ? read.startsOf(text, g.on.name) : new Map(); }
  protected override broke(g: Going, e: unknown): void {
    if (this.going.get(g.key) !== g) return;
    super.broke(g, e);
    if (g === this.starting) return;
    const k = native(g) ? this.last.get(g) : this.keep(g);
    if (k) this.held.set(g.key, k);
  }

  // ---- what each holds
  /** those running, of one file if it is said */
  on(file?: string): { key: string; file: string; name?: string; what: string; thing?: string }[] {
    const out = []; for (const g of this.going.values()) if (!file || g.on.file === file) out.push({ key: g.key, file: g.on.file, name: g.on.name, what: g.what, thing: g.thing?.base.id });
    return out;
  }
  /** its own fields, in words, and its thing's place. `none`: it does not say what it holds (one in Zig always does) */
  values(key: string): { own: [string, string][]; none?: boolean; thing: [string, string][] } | null {
    const g = this.going.get(key); if (!g) return null;
    const t = g.thing?.face, said = native(g) ? its(g)?.values() : undefined;
    return { ...(native(g) && !(said && (said.length || g.on.file.endsWith('.zig'))) && { none: true }), own: native(g) ? (said ?? []).map(([k, v]) => [k, v.replace(/-?\d+\.\d{3,}(?:e[+-]?\d+)?/g, (n) => this.say(Number(n)))]) : own(g.self).filter(([, v]) => typeof v !== 'function').map(([k, v]) => [k, this.say(v)]), thing: t ? (['x', 'y', 'z', 'turn', 'size', 'shown'] as const).map((k) => [k, this.say(t[k])]) : [] };
  }
  /** what this.a.b is, in words; null: it is not there, or only known by asking the script */
  at(key: string, path: string[]): string | null {
    const g = this.going.get(key); if (!g || native(g)) return null;
    let o: unknown = g.self;
    for (const k of path) {
      if (!o || typeof o !== 'object') return null;
      if (o === g.self && GIVEN.has(k) || this.ours(o) || o === g.self.props) { o = (o as Own)[k]; continue; }
      const d = Object.getOwnPropertyDescriptor(o, k); if (!d || !('value' in d)) return null;
      o = d.value;
    }
    return typeof o === 'function' || o === undefined ? null : this.say(o);
  }
  /** short, and never further in than one step */
  private say(v: unknown, deep = 0): string {
    if (typeof v === 'string') return JSON.stringify(v.length > 40 ? `${v.slice(0, 40)}…` : v);
    if (typeof v === 'number') return String(Math.abs(v) < 1e6 ? Math.round(v * 100) / 100 : +v.toPrecision(6));
    if (typeof v === 'function') return 'a function';
    if (!v || typeof v !== 'object') return String(v);
    if (this.ours(v)) { const o = v as { name?: string; id: string }; return o.name || o.id; }
    const some = (n: number, l: string[], a: string, b: string): string => `${a}${l.join(', ')}${n > l.length ? `${l.length ? ', ' : ''}…` : ''}${b}`;
    if (Array.isArray(v)) { const l: string[] = []; if (!deep) for (let i = 0; i < Math.min(4, v.length); i++) { const d = Object.getOwnPropertyDescriptor(v, i); l.push(d && 'value' in d ? this.say(d.value, 1) : '…'); } return deep ? `${v.length} in a list` : `${some(v.length, l, '[', ']')}${v.length > 4 ? ` ${v.length}` : ''}`; }
    // (told by what the browser made it, and never by asking it)
    if (v instanceof Map) return `Map of ${MANY.call(v)}`;
    if (v instanceof Set) return `Set of ${EACH.call(v)}`;
    const of = Object.getPrototypeOf(v) as object | null;
    if (of && of !== Object.prototype) { const c: unknown = Object.getOwnPropertyDescriptor(of, 'constructor')?.value, n: unknown = typeof c === 'function' ? Object.getOwnPropertyDescriptor(c, 'name')?.value : ''; return typeof n === 'string' && n ? n : 'an object'; }
    if (deep) return '{…}';
    const l: string[] = []; let n = 0;
    for (const k in v) { if (!Object.hasOwn(v, k)) continue; if (++n > 4) break; const d = Object.getOwnPropertyDescriptor(v, k)!; l.push(`${k}: ${'value' in d ? this.say(d.value, 1) : '…'}`); }
    return some(n, l, '{', '}');
  }

  // ---- how long each takes
  private timing = false; private frames = 0; private inner = 0;
  private readonly sums = new Map<string, Sum>();
  measure(on: boolean): void { if (on === this.timing) return; this.timing = on; this.sums.clear(); this.frames = 0; this.inner = 0; }
  protected override safe(g: Going, f: () => unknown): void {
    if (!this.timing) { super.safe(g, f); return; }
    // (what it sets going in another by world.send is the other's)
    const outer = this.inner, t = performance.now(); this.inner = 0;
    super.safe(g, f);
    const all = performance.now() - t; let s = this.sums.get(g.on.file);
    if (!s) this.sums.set(g.on.file, s = { ms: 0, frame: 0, worst: 0, shown: -1, top: [] });
    s.frame += all - this.inner; this.inner = outer + all;
  }
  override frame(dt: number): void {
    super.frame(dt);
    if (!this.timing) return;
    this.frames++; this.inner = 0;
    for (const s of this.sums.values()) { s.ms += s.frame; if (s.frame > s.worst) s.worst = s.frame; s.frame = 0; }
  }
  /** since it was asked last, evened out over a few asks, the slowest first; null: not a frame went by */
  costs(): Cost[] | null {
    const n = this.frames, on = new Map<string, number>(); if (!n) return null;
    this.frames = 0;
    for (const g of this.going.values()) on.set(g.on.file, (on.get(g.on.file) ?? 0) + 1);
    for (const f of this.sums.keys()) if (!on.has(f)) this.sums.delete(f);
    return [...on].map(([file, k]): Cost => {
      const s = this.sums.get(file); if (!s) return { file, on: k, ms: 0, worst: 0 };
      const now = s.ms / n; s.shown = s.shown < 0 ? now : s.shown + (now - s.shown) * 0.35; s.top.push(s.worst); if (s.top.length > 6) s.top.shift(); s.ms = s.worst = 0;
      return { file, on: k, ms: s.shown, worst: Math.max(...s.top) };
    }).sort((a, b) => b.ms - a.ms);
  }
}
