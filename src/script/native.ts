// A script that was built to WebAssembly (public/clay/clay.rs is its other end, and says the boundary; clay.zig and clay.hpp are the same
// for Zig and C++). To Run (./run.ts) it is a script as any other: a class made for each thing it is on, or what onBlock gives. All of a file's
// run in one memory of their own, new for each Play; what goes wrong in one stops the file's others too, as what they hold may be half written.
import { bring, Placed, sayFrom, type Prop } from './files';
import { type Going, thingOf, type ThingFace } from './run';

interface Out {
  memory: WebAssembly.Memory;
  clay_version(): number; clay_room(n: number): number; clay_about(): number; clay_start(id: number, n: number): number; clay_update(at: number, dt: number): void;
  clay_heard(at: number, n: number, data: number): void; clay_stop(at: number): void; clay_save(at: number): number; clay_load(at: number, n: number): void;
  /** not in those built before it was there */ clay_values?(at: number): number; /** what C++ sets up first */ _initialize?(): void;
}
type BlockFace = NonNullable<Going['block']>;
interface World { time: number; hour: number; player: { x: number; y: number; z: number }; find(name?: string): ThingFace[]; light(name: string): { on: boolean; power: number } | undefined; shake(s?: number): void; say(t: string, s: number): void; send(e: string, d: number): void }
/** where a block's own keeps it */
export const IN = Symbol.for('clay.native');
const HOST = Symbol.for('clay.script'), enc = new TextEncoder(), dec = new TextDecoder();

/** one memory, and the things it knows by number */
class Up {
  readonly out: Out;
  ended = '';
  private readonly things: ReturnType<typeof thingOf>[] = [];
  private readonly ids = new Map<ThingFace, number>();
  private readonly blocks: BlockFace[] = [];
  private fell: { text: string; line: number } | null = null;
  private f: Float64Array; private u: Uint32Array;
  constructor(private readonly m: WebAssembly.Module, private readonly file: string, readonly world: World | null) {
    const text = (at: number, n: number): string => dec.decode(new Uint8Array(this.out.memory.buffer, at, n)),
      put = (l: ThingFace[], to: number, room: number): number => { this.look(); for (let i = 0; i < Math.min(room, l.length); i++) this.u[(to >> 2) + i] = this.id(l[i]); return l.length; }, w = (): World => { if (!world) throw new Error('nothing can be asked before start()'); return world; };
    this.out = new WebAssembly.Instance(m, { clay: {
      clay_say: (t: number, n: number, s: number) => w().say(text(t, n), s),
      clay_shake: (s: number) => w().shake(s),
      clay_log: (t: number, n: number, line: number) => sayFrom(file, line || this.line(new Error()), text(t, n)),
      clay_fail: (t: number, n: number, line: number) => { this.fell = { text: text(t, n), line }; },
      clay_find: (t: number, n: number, to: number, room: number) => put(w().find(n ? text(t, n) : undefined), to, room),
      clay_read: (ids: number, n: number, to: number) => {
        this.look(); const { f, u } = this;
        for (let i = 0, k = to >> 3; i < n; i++, k += 6) this.things[u[(ids >> 2) + i]].give(f, k);
      },
      clay_write: (ids: number, n: number, from: number) => {
        this.look(); const { f, u } = this;
        for (let i = 0, k = from >> 3; i < n; i++, k += 6) this.things[u[(ids >> 2) + i]].take(f, k);
      },
      clay_now: (to: number) => { const x = w(), p = x.player; this.look(); this.f.set([x.time, x.hour, p.x, p.y, p.z], to >> 3); },
      clay_send: (t: number, n: number, d: number) => { const e = text(t, n); queueMicrotask(() => w().send(e, d)); },
      clay_light: (t: number, n: number, power: number) => { const l = w().light(text(t, n)); if (l) { l.on = power > 0; if (power > 0) l.power = power; } },
      clay_ground: (b: number, to: number) => { const { x, y, side } = this.blocks[b]; this.look(); this.f.set([x, y, side], to >> 3); },
      clay_inside: (b: number, t: number, n: number, to: number, room: number) => put(this.blocks[b].find(n ? text(t, n) : undefined), to, room),
    } }).exports as unknown as Out;
    bring.made?.(this.out as unknown as WebAssembly.Exports);
    this.f = new Float64Array(this.out.memory.buffer); this.u = new Uint32Array(this.out.memory.buffer);
    this.call((o) => o._initialize?.());
  }
  /** its memory is another once it has grown */
  private look(): void { const b = this.out.memory.buffer; if (this.f.buffer !== b) { this.f = new Float64Array(b); this.u = new Uint32Array(b); } }
  id(t: ThingFace): number { let i = this.ids.get(t); if (i === undefined) { i = this.things.length; this.things.push(thingOf(t)); this.ids.set(t, i); } return i; }
  block(b: BlockFace): number { const i = this.blocks.indexOf(b); return i < 0 ? this.blocks.push(b) - 1 : i; }
  /** the line of the script something went wrong at, where only the browser knows (the editor: in a game nobody is told) */
  private line(e: unknown): number { return e instanceof Error ? bring.line?.(this.m, e.stack ?? '') ?? 0 : 0; }
  put(b: Uint8Array): number { const at = this.out.clay_room(b.length); new Uint8Array(this.out.memory.buffer, at, b.length).set(b); return b.length; }
  span(at: number): Uint8Array<ArrayBuffer> { this.look(); return new Uint8Array(this.out.memory.buffer).slice(this.u[at >> 2], this.u[at >> 2] + this.u[(at >> 2) + 1]); }
  /** into it: what goes wrong there is said with its line */
  call<T>(f: (o: Out) => T): T {
    if (this.ended) throw new Placed(this.file, 0, `stopped with the others of ${this.file}: ${this.ended}`);
    try { return f(this.out); } catch (e) {
      const why = this.fell; this.fell = null; this.ended = why?.text ?? (e instanceof WebAssembly.RuntimeError && /unreachable/.test(e.message) ? 'it stopped itself' : e instanceof Error ? e.message : String(e));
      throw new Placed(this.file, why?.line || (e instanceof Placed ? e.line : 0) || this.line(e), this.ended);
    }
  }
}

/** a number for what came with an event: itself, or the first number (or yes) of what was said */
const much = (d: unknown): number => { if (d && typeof d === 'object') d = Object.values(d).find((v) => typeof v === 'number' || typeof v === 'boolean'); return Number(d) || 0; };

export async function native(file: string, url: string): Promise<{ props: Record<string, Prop>; /** for blocks, and by which name it is put on one */ block?: string; for?: 'area' | 'game'; what: unknown }> {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(r.status === 404 ? 'it is not built yet: open it and save it' : await r.text());
  const b = await r.arrayBuffer(), m = await WebAssembly.compile(await bring.built?.(b) ?? b), first = new Up(m, file, null);
  if (first.call((o) => o.clay_version()) !== 1) throw new Error('it was built for another Clay: open it and save it');
  const about = JSON.parse(dec.decode(first.span(first.call((o) => o.clay_about())))) as { props: Record<string, Prop>; hears: string[]; block?: string; for?: 'area' | 'game' };
  interface Host { on(e: string, then: (d: unknown) => void, how?: { within: number }): void }
  let up: Up | null = null;
  class Native {
    declare thing: ThingFace; declare world: World; declare props: Record<string, unknown>;
    /** on a block: that, and who is told what it hears */
    of?: { block: BlockFace; host: Host };
    private up!: Up; private at = 0;
    private begin(): void {
      if (!up || up.ended || up.world !== this.world) { up = new Up(m, file, this.world); up.call((o) => o.clay_about()); }
      this.up = up;
      const n = up.put(enc.encode(Object.entries(this.props).map(([k, v]) => `${k}\x1f${typeof v === 'number' ? `n\x1f${v}` : typeof v === 'boolean' ? `n\x1f${v ? 1 : 0}` : `t\x1f${String(v)}`}`).join('\x1e')));
      this.at = up.call((o) => o.clay_start(this.of ? this.up.block(this.of.block) : this.up.id(this.thing), n));
      const host = this.of?.host ?? (this as unknown as Record<symbol, Host>)[HOST];
      const hear = (e: string, how?: { within: number }): void => host.on(e, (d) => { const l = this.up.put(enc.encode(e)); this.up.call((o) => o.clay_heard(this.at, l, much(d))); }, how);
      for (const e of about.hears) { const near = /^near ([\d.]+)$/.exec(e); if (near) for (const k of ['player:near', 'player:far']) hear(k, { within: Number(near[1]) }); else hear(e); }
    }
    start(): void { this.begin(); }
    /** told of something that no on() asked for: who came in, who went out */
    told(e: string, d: unknown): void { const l = this.up.put(enc.encode(e)); this.up.call((o) => o.clay_heard(this.at, l, much(d))); }
    update(dt: number): void { this.up.call((o) => o.clay_update(this.at, dt)); }
    stop(): void { if (!this.up.ended) this.up.call((o) => o.clay_stop(this.at)); }
    /** in the place of an older one: what that held is given on */
    swap(old: { kept?(): Uint8Array }): void { const b = old.kept?.(); this.begin(); if (b?.length) { const n = this.up.put(b) / 8; this.up.call((o) => o.clay_load(this.at, n)); } }
    kept(): Uint8Array { const b = this.up.ended ? new Uint8Array() : this.up.span(this.up.call((o) => o.clay_save(this.at))); this.stop(); return b; }
    /** what it holds, in words, a field each (none: it says nothing); null: it was built before it could say. Asked only while somebody looks */
    values(): [string, string][] | null {
      if (this.up.ended || !this.up.out.clay_values) return null;
      const t = dec.decode(this.up.span(this.up.call((o) => o.clay_values!(this.at))));
      return t ? t.split('\x1e').map((l) => { const i = l.indexOf('\x1f'); return [l.slice(0, i), l.slice(i + 1)]; }) : [];
    }
  }
  if (!about.block) return { props: about.props, what: Native };
  // (as onBlock has it: functions, called with what they are given as `this`)
  type Self = Host & { world: World; props: Record<string, unknown>; [IN]: Native };
  const on = (s: Self, block: BlockFace): Native => (s[IN] = Object.assign(new Native(), { world: s.world, props: s.props, of: { block, host: s } }));
  if (about.for) return { props: about.props, block: about.block, for: about.for, what: {
    start(this: Self, b: BlockFace) { on(this, b).start(); }, update(this: Self, dt: number) { this[IN].update(dt); }, stop(this: Self) { this[IN]?.stop(); },
    enter(this: Self, who: unknown) { this[IN].told('enter', who); }, leave(this: Self, who: unknown) { this[IN].told('leave', who); },
    swap(this: Self, old: { kept?(): Uint8Array }, b: BlockFace) { on(this, b).swap(old); },
  } };
  return { props: about.props, block: about.block, what: {
    load(this: Self, b: BlockFace) { on(this, b).start(); }, update(this: Self, _: BlockFace, dt: number) { this[IN].update(dt); }, unload(this: Self) { this[IN]?.stop(); },
    swap(this: Self, old: { kept?(): Uint8Array }, b: BlockFace) { on(this, b).swap(old); },
  } };
}
