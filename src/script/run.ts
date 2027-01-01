// Runs a project's scripts while it is played (docs/research/studio D9). It knows no editor and no city: it is told what stands where
// and is given a few hooks to show what the scripts do (`Stage`). What they change is kept here and never in the project, so ending
// puts everything back. A script that throws is stopped, and the rest go on.
import type { AssetPlace } from '../data/worldEdits';
import { type Kind, type Loaded, type On, kindOf, loadScript, valuesOf } from './files';
import { heldNoMore } from './limit';

export interface LightNow { off?: boolean; power?: number; colour?: string }
export interface Stage {
  /** what stands now, and the scripts on the blocks by the block's id */
  things(): AssetPlace[];
  blocks(): { id: string; x: number; y: number; side: number; on: On[] }[];
  blockAt(x: number, y: number): string;
  hour(): number;
  player(): { x: number; y: number; z: number };
  /** drawn where these say, until the next */
  show(moved: AssetPlace[]): void;
  /** something that changes when everything was drawn afresh, where it is saved to be */
  drawn(): unknown;
  lights(): { id: string; name: string }[];
  light(now: ReadonlyMap<string, LightNow> | null): void;
  say(text: string, seconds: number): void;
  bad(file: string, on: string, e: unknown): void;
}
const HOST = Symbol.for('clay.script'), RAD = Math.PI / 180;
type Fn = (...a: never[]) => unknown;

class Thing {
  /** what it is drawn as while a script has changed it */
  now: AssetPlace;
  grew = 1; seen = true; moved = false;
  constructor(public base: AssetPlace, public label: string, private readonly run: Run) { this.now = { ...base }; behind.set(this.face, this); }
  private set(k: 'x' | 'y' | 'dz' | 'turn', v: number): void { if (!Number.isFinite(v)) throw new Error(`${this.label}: a place, a height or a turn has to be a number, not ${v}`); if (this.now[k] !== v) { this.now[k] = v; this.touch(); } }
  /** into numbers and back, many at a time: what a script in Rust holds them as (public/clay/clay.rs, Place) */
  give(f: Float64Array, k: number): void { const n = this.now; f[k] = n.x; f[k + 1] = n.y; f[k + 2] = n.dz; f[k + 3] = n.turn / RAD; f[k + 4] = this.grew; f[k + 5] = this.seen ? 1 : 0; }
  take(f: Float64Array, k: number): void {
    const n = this.now, x = f[k], y = f[k + 1], z = f[k + 2], turn = f[k + 3], size = f[k + 4], seen = f[k + 5] !== 0;
    if (x === n.x && y === n.y && z === n.dz && turn === n.turn / RAD && size === this.grew && seen === this.seen) return;
    if (!Number.isFinite(x + y + z + turn)) throw new Error(`${this.label}: a place, a height or a turn has to be a number`);
    if (!(size >= 0 && size < 1e4)) throw new Error(`${this.label}: a size has to be a number from 0 up, not ${size}`);
    n.x = x; n.y = y; n.dz = z; if (turn !== n.turn / RAD) n.turn = turn * RAD; this.grew = size; this.seen = seen; this.touch();
  }
  touch(): void { this.moved = true; this.run.dirty.add(this); }
  /** as it is to be drawn */
  drawn(): AssetPlace { const k = this.seen ? this.grew : 0, s = this.base.scale; return { ...this.now, scale: [s[0] * k, s[1] * k, s[2] * k] }; }
  readonly face = ((t: Thing) => ({
    get id() { return t.base.id; }, get name() { return t.label; },
    get x() { return t.now.x; }, set x(v: number) { t.set('x', v); },
    get y() { return t.now.y; }, set y(v: number) { t.set('y', v); },
    get z() { return t.now.dz; }, set z(v: number) { t.set('dz', v); },
    get turn() { return t.now.turn / RAD; }, set turn(v: number) { t.set('turn', v * RAD); },
    get size() { return t.grew; }, set size(v: number) { if (!(v >= 0 && v < 1e4)) throw new Error(`${t.label}: a size has to be a number from 0 up, not ${v}`); if (v !== t.grew) { t.grew = v; t.touch(); } },
    get shown() { return t.seen; }, set shown(v: boolean) { if (!!v !== t.seen) { t.seen = !!v; t.touch(); } },
    get lights() { return t.run.lightsOf((id) => id.startsWith(`${t.base.id}/`)); },
    distanceTo: (o: { x: number; y: number }) => Math.hypot(o.x - t.now.x, o.y - t.now.y),
  }))(this);
}
export type ThingFace = Thing['face'];
const behind = new WeakMap<ThingFace, Thing>();
export const thingOf = (f: ThingFace): Pick<Thing, 'give' | 'take'> => behind.get(f)!;

interface BlockFace { readonly id: string; readonly x: number; readonly y: number; readonly side: number; find(name?: string): ThingFace[] }
/** one script on one thing or block */
export interface Going {
  key: string; on: On; said: string; what: string; loaded: Loaded; thing: Thing | null; block: BlockFace | null;
  self: Record<string | symbol, unknown>; update: ((dt: number) => void) | null;
  heard: { event: string; then: Fn; within: number; near: boolean }[];
  waits: { at: number; every: number; then: Fn }[];
}

export class Run {
  readonly dirty = new Set<Thing>();
  protected readonly things = new Map<string, Thing>();
  protected readonly going = new Map<string, Going>();
  /** stopped by what they did wrong: not started again until they are changed */
  private readonly broken = new Map<string, string>();
  private readonly lit = new Map<string, LightNow>();
  private lightsNew = false; private time = 0; private looked = -1; private drawn: unknown; private over = false; private turn = Promise.resolve();
  private readonly world;

  constructor(private readonly s: Stage) {
    const by = (name: string): Thing | undefined => this.things.get(name) ?? [...this.things.values()].find((t) => t.label === name), run = this;
    this.world = Object.freeze({
      get time() { return run.time; }, get hour() { return s.hour(); }, get player() { return s.player(); },
      thing: (name: string) => by(name)?.face,
      find: (name?: string) => [...run.things.values()].filter((t) => name === undefined || t.label === name).map((t) => t.face),
      light: (name: string) => run.lightsOf((id, n) => n === name || id === name)[0],
      say: (text: string, seconds = 3) => s.say(String(text), seconds),
      send: (event: string, data?: unknown) => { for (const g of [...run.going.values()]) for (const h of g.heard) if (h.event === event) run.safe(g, () => (h.then as (d: unknown) => void)(data)); },
    });
    this.drawn = s.drawn();
  }
  /** how many are running */
  get count(): number { return this.going.size; }

  lightsOf(is: (id: string, name: string) => boolean): { id: string; name: string; on: boolean; power: number; color: string }[] {
    const { lit } = this, put = (id: string, c: LightNow): void => { lit.set(id, { ...lit.get(id), ...c }); this.lightsNew = true; };
    return this.s.lights().filter((l) => is(l.id, l.name)).map(({ id, name }) => ({
      id, name,
      get on() { return !lit.get(id)?.off; }, set on(v: boolean) { if (!v !== !!lit.get(id)?.off) put(id, { off: !v }); },
      get power() { return lit.get(id)?.power ?? 1; }, set power(v: number) { if (!(v >= 0 && v < 1e4)) throw new Error(`a light's power has to be a number from 0 up, not ${v}`); if (v !== (lit.get(id)?.power ?? 1)) put(id, { power: v }); },
      get color() { return lit.get(id)?.colour ?? ''; }, set color(v: string) { if (v && !/^#[0-9a-f]{6}$/i.test(v)) throw new Error(`a colour is written #rrggbb, not ${v}`); if (v !== (lit.get(id)?.colour ?? '')) put(id, { colour: v }); },
    }));
  }
  protected blockFace(b: { id: string; x: number; y: number; side: number }): BlockFace {
    return Object.freeze({ id: b.id, x: b.x, y: b.y, side: b.side,
      find: (name?: string) => [...this.things.values()].filter((t) => (name === undefined || t.label === name) && this.s.blockAt(t.base.x, t.base.y) === b.id).map((t) => t.face) });
  }
  /** a script's own code, called: one that throws is stopped there */
  protected safe(g: Going, f: () => unknown): void {
    if (this.going.get(g.key) !== g) return;
    try {
      const r = f();
      if (r instanceof Promise) r.catch((e: unknown) => this.broke(g, e));
    } catch (e) { this.broke(g, e); }
  }
  protected broke(g: Going, e: unknown): void {
    if (this.going.get(g.key) !== g) return;
    this.going.delete(g.key);
    this.broken.set(g.key, `${g.loaded.n} ${g.said}`);
    heldNoMore();
    this.s.bad(g.on.file, g.what, e);
  }
  private make(key: string, on: On, said: string, what: string, loaded: Loaded, kind: Kind, thing: Thing | null, block: Going['block']): Going {
    const g: Going = { key, on, said, what, loaded, thing, block, self: {}, update: null, heard: [], waits: [] }, values = valuesOf(kind, on.props), things = this.things;
    const props = Object.freeze(Object.defineProperties({}, Object.fromEntries(Object.entries(values).map(([k, v]) => [k, kind.props[k].type === 'thing' ? { enumerable: true, get: () => things.get(String(v))?.face } : { enumerable: true, value: v }]))));
    const host = {
      on: (event: string, then: Fn, how?: { within?: number }) => { if (typeof then !== 'function') throw new Error(`on('${event}') needs a function to call`); g.heard.push({ event, then, within: how?.within ?? 3, near: false }); },
      wait: (seconds: number, then: Fn, again: boolean) => {
        if (!(seconds >= 0)) throw new Error(`${again ? 'every' : 'after'} needs a number of seconds`);
        const w = { at: this.time + seconds, every: again ? Math.max(seconds, 1e-3) : 0, then }; g.waits.push(w);
        return () => { const i = g.waits.indexOf(w); if (i >= 0) g.waits.splice(i, 1); };
      },
    };
    const given = { world: this.world, props };
    if (block) {
      const w = kind.what as { update?(b: unknown, dt: number): void };
      g.self = { ...given, on: host.on, after: (t: number, f: Fn) => host.wait(t, f, false), every: (t: number, f: Fn) => host.wait(t, f, true) };
      if (typeof w.update === 'function') g.update = (dt) => w.update!.call(g.self, block, dt);
    } else {
      const self = new (kind.what as new () => Record<string | symbol, unknown>)();
      for (const [k, value] of Object.entries({ ...given, thing: thing!.face })) Object.defineProperty(self, k, { value, configurable: true });
      self[HOST] = host;
      g.self = self;
      if (typeof self.update === 'function') g.update = (dt) => (self.update as (dt: number) => void)(dt);
    }
    return g;
  }
  protected call(g: Going, name: string, ...a: unknown[]): boolean {
    const o = (g.block ? kindOf(g.loaded, g.on)!.what : g.self) as Record<string, unknown>;
    if (typeof o[name] !== 'function') return false;
    this.safe(g, () => (o[name] as (...a: unknown[]) => unknown).call(g.self, ...a));
    return true;
  }
  /** started; in the place of an older one, if there is one. (The editor's goes on with what that held: src/editor/scripts/watched.ts) */
  protected begin(g: Going, old?: Going): void {
    if (old) this.end(old);
    this.going.set(g.key, g);
    this.call(g, g.block ? 'load' : 'start', ...(g.block ? [g.block] : []));
  }
  protected end(g: Going): void { if (g.block) this.call(g, 'unload', g.block); else this.call(g, 'stop'); this.going.delete(g.key); }

  /** after anything changed: things, what is on them, what was set, a script's own text. One at a time */
  sync(): Promise<void> { return (this.turn = this.turn.then(() => this.look())); }
  private async look(): Promise<void> {
    if (this.over) return;
    const list = this.s.things(), have = new Set(list.map((p) => p.id)), want: { key: string; on: On; what: string; thing?: string; block?: Going['block'] }[] = [];
    const add = (id: string, l: On[] | undefined, more: { what: string; thing?: string; block?: Going['block'] }): void => { const n = new Map<string, number>(); for (const on of l ?? []) { const k = `${id} ${on.file} ${on.name ?? ''}`, i = n.get(k) ?? 0; n.set(k, i + 1); want.push({ key: `${k} ${i}`, on, ...more }); } };
    for (const p of list) add(p.id, p.scripts, { what: p.name ?? p.asset, thing: p.id });
    for (const b of this.s.blocks()) add(`block ${b.id}`, b.on, { what: `block ${b.id}`, block: this.blockFace(b) });
    const files = new Map(await Promise.all([...new Set(want.map((w) => w.on.file))].map(async (f) => [f, await loadScript(f)] as const)));
    if (this.over) return;
    for (const id of [...this.things.keys()]) if (!have.has(id)) this.things.delete(id);
    for (const p of list) {
      const t = this.things.get(p.id), label = p.name ?? p.asset;
      if (!t) { this.things.set(p.id, new Thing(p, label, this)); continue; }
      // (moved by hand while it plays: what was changed by hand holds, what a script changed besides stays)
      for (const k of ['x', 'y', 'dz', 'turn'] as const) if (t.base[k] !== p[k]) t.now[k] = p[k];
      t.now = { ...p, x: t.now.x, y: t.now.y, dz: t.now.dz, turn: t.now.turn };
      t.base = p; t.label = label;
      if (t.moved) this.dirty.add(t);
    }
    const keys = new Set(want.map((w) => w.key));
    for (const g of [...this.going.values()]) if (!keys.has(g.key)) this.end(g);
    for (const w of want) {
      const loaded = files.get(w.on.file)!, said = JSON.stringify(w.on.props ?? {}), old = this.going.get(w.key), mark = `${loaded.n} ${said}`;
      if (old && old.loaded === loaded && old.said === said || this.broken.get(w.key) === mark) continue;
      const kind = kindOf(loaded, w.on), thing = w.thing ? this.things.get(w.thing)! : null;
      const no = (e: unknown): void => { this.broken.set(w.key, mark); this.s.bad(w.on.file, w.what, e); };
      // (one that cannot be read, or made, now: what was running goes on)
      if (loaded.bad || !kind) { no(loaded.bad ?? new Error(w.on.name ? `there is no “${w.on.name}” in it` : 'it is for blocks, not for things')); continue; }
      let g: Going;
      try { g = this.make(w.key, w.on, said, w.what, loaded, kind, thing, w.block ?? null); } catch (e) { no(e); continue; }
      this.broken.delete(w.key);
      this.begin(g, old);
    }
  }

  frame(dt: number): void {
    if (this.over) return;
    this.time += dt;
    const p = this.s.player();
    // (who is near is looked at ten times a second)
    const look = this.time - this.looked >= 0.1;
    if (look) this.looked = this.time;
    for (const g of this.going.values()) {
      if (g.waits.length) for (const w of [...g.waits]) if (this.time >= w.at && g.waits.includes(w)) {
        if (w.every) w.at = Math.max(w.at + w.every, this.time); else g.waits.splice(g.waits.indexOf(w), 1);
        this.safe(g, w.then as () => void);
      }
      if (look && g.thing) for (const h of g.heard) if (h.event === 'player:near' || h.event === 'player:far') {
        const near = Math.hypot(p.x - g.thing.now.x, p.y - g.thing.now.y) <= h.within;
        if (near !== h.near) { h.near = near; if (near === (h.event === 'player:near')) this.safe(g, h.then as () => void); }
      }
      if (g.update) this.safe(g, () => g.update!(dt));
    }
    // (all drawn afresh, where they are saved to be: what was moved is moved again)
    const d = this.s.drawn();
    if (d !== this.drawn) { this.drawn = d; for (const t of this.things.values()) if (t.moved) this.dirty.add(t); }
    if (this.dirty.size) { this.s.show([...this.dirty].map((t) => t.drawn())); this.dirty.clear(); }
    if (this.lightsNew) { this.lightsNew = false; this.s.light(this.lit); }
  }
  stop(): void {
    if (this.over) return;
    for (const g of [...this.going.values()]) this.end(g);
    this.over = true;
    const back = [...this.things.values()].filter((t) => t.moved).map((t) => t.base);
    if (back.length) this.s.show(back);
    if (this.lit.size) this.s.light(null);
  }
}
