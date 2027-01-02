// Runs a project's scripts while it is played (docs/research/studio D9). It knows no editor and no city: it is told what stands where
// and is given a few hooks to show what the scripts do (`Stage`). What they change is kept here and never in the project, so ending
// puts everything back. A script that throws is stopped, and the rest go on.
import type { AssetPlace, Hook } from '../data/worldEdits';
import { contains, middle, type Area } from './area';
import { type Kind, type Loaded, type On, kindOf, loadScript, valuesOf } from './files';
import { heldNoMore } from './limit';
import { HERE, MOMENTS } from './moments';

export interface LightNow { off?: boolean; power?: number; colour?: string }
/** something that stands in the world and is no placed model: a sound, an effect, a text, a light, or anything a script was put on (./kinds.ts) */
export interface Other { /** as the scripts on it are kept by */ key: string; name: string; kind: string; x: number; y: number; z?: number; words?: string; /** what a script may change of it */ can?: readonly (keyof Now)[] }
export interface Now { shown?: boolean; power?: number; color?: string; words?: string }
/** who came into an area or went out of it: whoever plays (or the vehicle they are in), or the number of one of the game's people or vehicles,
 *  or of an animal and what it is */
export interface Who { player: boolean; person?: number; car?: number; animal?: number; kind?: string }
/** (all from hooks on may be left out: a world that has none of it) */
/** a door to a system of the world, as a script has it (src/systems/door.ts) */
export interface DoorOf { readonly asked: string; use(id: string): void; put(prop: string, v: unknown): void; value(prop: string): unknown; letGo(): void }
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
  /** the scripts on what is no placed model: on the game itself (`game`), on one thing by its key, on each of a kind (`every …`) */
  hooks?(): Readonly<Record<string, Hook>>;
  others?(): readonly Other[];
  /** the others as they are now, by their keys; null: as they were */
  change?(now: ReadonlyMap<string, Now> | null): void;
  areas?(): readonly Area[];
  /** told who comes and goes, by whoever watches the areas (none: whoever plays is looked for here). Both give back what ends it */
  entered?(f: (area: string, inside: boolean, who: Who) => void): () => void;
  /** told when one of these happens in the game */
  moments?(names: readonly string[], f: (event: string, data: object) => void): () => void;
  rain?(): number;
  say(text: string, seconds: number): void;
  /** the world's sky, clouds and weather, where it has them (src/systems): which is in use, and what is set for it */
  doors?: Readonly<Partial<Record<'sky' | 'clouds' | 'weather', DoorOf>>>;
  /** the picture shaken, 0 to 1; `kind`: one of the game's own by its name (none: the plain one) */
  shake?(strength: number, kind?: string): void;
  bad(file: string, on: string, e: unknown): void;
}
/** a light's row in the editor is its id after this */
export const LIGHT = 'lgt:';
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
  /** nothing of a script on it any more */
  back(): void { this.now = { ...this.base }; this.grew = 1; this.seen = true; if (this.moved) { this.touch(); this.moved = false; } }
  readonly face = ((t: Thing) => ({
    get id() { return t.base.id; }, get name() { return t.label; }, kind: 'model',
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
/** one that is no placed model: where it is can be read, and of what it does what its kind lets a script change */
class Else {
  readonly now: { x: number; y: number }; readonly base: { id: string };
  constructor(public of: Other, private readonly run: Run) { this.now = { x: of.x, y: of.y }; this.base = { id: of.key }; behind.set(this.face as unknown as ThingFace, this); }
  get held(): Now { return this.run.changed.get(this.of.key) ?? {}; }
  private no(what: string): never { throw new Error(`${this.of.name}: a script cannot change ${what} of ${/^[aeiou]/.test(this.of.kind) ? 'an' : 'a'} ${this.of.kind}`); }
  put(k: keyof Now, v: never): void {
    if (!this.of.can?.includes(k)) this.no(k === 'shown' ? 'whether it is there' : `the ${k}`);
    if (k === 'power' && !(v >= 0 && v < 1e4)) throw new Error(`${this.of.name}: a power has to be a number from 0 up, not ${String(v)}`);
    if (k === 'color' && v && !/^#[0-9a-f]{6}$/i.test(v)) throw new Error(`a colour is written #rrggbb, not ${String(v)}`);
    if (this.held[k] !== v) this.run.put(this.of.key, { ...this.held, [k]: v });
  }
  give(f: Float64Array, k: number): void { f[k] = this.now.x; f[k + 1] = this.now.y; f[k + 2] = this.of.z ?? 0; f[k + 3] = 0; f[k + 4] = 1; f[k + 5] = this.held.shown === false ? 0 : 1; }
  take(f: Float64Array, k: number): void {
    if (f[k] !== this.now.x || f[k + 1] !== this.now.y || f[k + 2] !== (this.of.z ?? 0) || f[k + 3] !== 0 || f[k + 4] !== 1) this.no('the place, the turn or the size');
    const seen = f[k + 5] !== 0; if (seen !== (this.held.shown !== false)) this.put('shown', seen as never);
  }
  readonly face = ((t: Else) => ({
    get id() { return t.of.key; }, get name() { return t.of.name; }, get kind() { return t.of.kind; },
    get x() { return t.now.x; }, set x(_: number) { t.no('the place'); }, get y() { return t.now.y; }, set y(_: number) { t.no('the place'); },
    get z() { return t.of.z ?? 0; }, set z(_: number) { t.no('the height'); }, get turn() { return 0; }, set turn(_: number) { t.no('the turn'); }, get size() { return 1; }, set size(_: number) { t.no('the size'); },
    get shown() { return t.held.shown !== false; }, set shown(v: boolean) { t.put('shown', !!v as never); },
    get power() { return t.held.power ?? 1; }, set power(v: number) { t.put('power', v as never); },
    get color() { return t.held.color ?? ''; }, set color(v: string) { t.put('color', v as never); },
    get words() { return t.held.words ?? t.of.words ?? ''; }, set words(v: string) { t.put('words', String(v) as never); },
    lights: [] as never[],
    distanceTo: (o: { x: number; y: number }) => Math.hypot(o.x - t.now.x, o.y - t.now.y),
  }))(this);
}
export type ThingFace = Thing['face'];
const behind = new WeakMap<ThingFace, Thing | Else>();
export const thingOf = (f: ThingFace): Pick<Thing, 'give' | 'take'> => behind.get(f)!;
const faceOf = (t: Thing | Else): ThingFace => t.face as ThingFace;
/** of a script on each of a kind: those this near whoever plays run (m), and never more than so many of one script; one that runs goes on a little further */
export const EVERY = { near: 150, far: 175, most: 24 };

/** what a script that is an object is on: a block, an area, the game */
interface BlockFace { readonly id: string; readonly x: number; readonly y: number; readonly side: number; find(name?: string): ThingFace[] }
/** one script on one thing, block, area or the game */
export interface Going {
  key: string; on: On; said: string; what: string; loaded: Loaded; thing: Thing | Else | null; block: BlockFace | null; area: (Area & { inside: boolean }) | null;
  self: Record<string | symbol, unknown>; update: ((dt: number) => void) | null;
  heard: { event: string; then: Fn; within: number; near: boolean }[];
  waits: { at: number; every: number; then: Fn }[];
}
interface Want { key: string; on: On; what: string; thing?: string; block?: Going['block']; area?: Area; /** it is there only while whoever plays is near */ near?: true }

export class Run {
  readonly dirty = new Set<Thing>();
  protected readonly things = new Map<string, Thing>();
  protected readonly going = new Map<string, Going>();
  private others = new Map<string, Else>();
  readonly changed = new Map<string, Now>(); private othersNew = false;
  /** what is to run wherever whoever plays is, and what runs on each of a kind: those of it, and which are near now */
  private always: Want[] = []; private every: { on: On[]; of: (Thing | Else)[]; near: Set<Thing | Else> }[] = [];
  private files = new Map<string, Loaded>();
  private offAreas: (() => void) | null = null; private offMoments: (() => void) | null = null;
  private readonly wants = new Set<string>(); private day: boolean | null = null; private wet: boolean | null = null;
  /** stopped by what they did wrong: not started again until they are changed */
  private readonly broken = new Map<string, string>();
  private readonly lit = new Map<string, LightNow>();
  private lightsNew = false; private time = 0; private looked = -1; private walked = 0; private drawn: unknown; private over = false; private turn = Promise.resolve();
  private readonly world;

  constructor(private readonly s: Stage) {
    const by = (name: string): Thing | Else | undefined => this.things.get(name) ?? this.others.get(name) ?? [...this.things.values()].find((t) => t.label === name) ?? [...this.others.values()].find((t) => t.of.name === name), run = this;
    const door = (k: 'sky' | 'clouds' | 'weather') => Object.freeze({
      get name() { return s.doors?.[k]?.asked ?? ''; }, use: (name: string) => s.doors?.[k]?.use(String(name)), get: (what: string) => s.doors?.[k]?.value(String(what)),
      set: (what: string, v: unknown) => { if (['number', 'string', 'boolean'].includes(typeof v)) s.doors?.[k]?.put(String(what), v); },
    });
    this.world = Object.freeze({
      sky: door('sky'), clouds: door('clouds'), weather: door('weather'),
      get time() { return run.time; }, get hour() { return s.hour(); }, get player() { return s.player(); },
      thing: (name: string) => { const t = by(name); return t && faceOf(t); },
      find: (name?: string) => run.found(name),
      light: (name: string) => run.lightsOf((id, n) => n === name || id === name)[0],
      say: (text: string, seconds = 3) => s.say(String(text), seconds),
      shake: (strength = 0.6, kind?: string) => s.shake?.(Number(strength), kind === undefined ? undefined : String(kind)),
      lights: (name?: string) => run.lightsOf((id, n) => name === undefined || n === name || id === name),
      send: (event: string, data?: unknown) => run.tell(event, data),
    });
    this.drawn = s.drawn();
  }
  private found(name?: string): ThingFace[] {
    const l = [...this.things.values()].filter((t) => name === undefined || t.label === name).map((t) => t.face);
    if (name !== undefined) for (const o of this.others.values()) if (o.of.name === name) l.push(faceOf(o));
    return l;
  }
  private tell(event: string, data?: unknown): void { for (const g of [...this.going.values()]) for (const h of g.heard) if (h.event === event) this.safe(g, () => (h.then as (d: unknown) => void)(data)); }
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
  /** one of the others as it is now; null: as it was. (A light is one of them too, and is changed as lights are) */
  put(key: string, now: Now | null): void {
    if (now) this.changed.set(key, now); else if (!this.changed.delete(key)) return;
    if (!key.startsWith(LIGHT)) { this.othersNew = true; return; }
    const id = key.slice(LIGHT.length); this.lightsNew = true;
    if (now) this.lit.set(id, { off: now.shown === false, power: now.power, colour: now.color || undefined }); else this.lit.delete(id);
  }
  protected blockFace(b: { id: string; x: number; y: number; side: number }): BlockFace {
    return Object.freeze({ id: b.id, x: b.x, y: b.y, side: b.side,
      find: (name?: string) => [...this.things.values()].filter((t) => (name === undefined || t.label === name) && this.s.blockAt(t.base.x, t.base.y) === b.id).map((t) => t.face) });
  }
  /** an area as a script has it: its middle, as wide as a square of its size, and what stands in it */
  private areaFace(a: Area): BlockFace {
    const m = middle(a.ring);
    return Object.freeze({ id: a.id, name: a.name, x: m.x, y: m.y, side: m.side, find: (name?: string) => this.found(name).filter((t) => contains(a.ring, t.x, t.y)) });
  }
  private came(name: string, inside: boolean, who: Who): void {
    for (const g of [...this.going.values()]) if (g.area?.name === name) {
      if (who.player) { if (g.area.inside === inside) continue; g.area.inside = inside; }
      this.call(g, inside ? 'enter' : 'leave', who, g.block);
    }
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
  private make(key: string, on: On, said: string, what: string, loaded: Loaded, kind: Kind, thing: Going['thing'], block: Going['block'], area: Area | null): Going {
    const g: Going = { key, on, said, what, loaded, thing, block, area: area && { ...area, inside: false }, self: {}, update: null, heard: [], waits: [] }, values = valuesOf(kind, on.props), things = this.things;
    const props = Object.freeze(Object.defineProperties({}, Object.fromEntries(Object.entries(values).map(([k, v]) => [k, kind.props[k].type === 'thing' ? { enumerable: true, get: () => things.get(String(v))?.face } : { enumerable: true, value: v }]))));
    const host = {
      on: (event: string, then: Fn, how?: { within?: number }) => { if (typeof then !== 'function') throw new Error(`on('${event}') needs a function to call`); g.heard.push({ event, then, within: how?.within ?? 3, near: false }); this.listen(event); },
      wait: (seconds: number, then: Fn, again: boolean) => {
        if (!(seconds >= 0)) throw new Error(`${again ? 'every' : 'after'} needs a number of seconds`);
        const w = { at: this.time + seconds, every: again ? Math.max(seconds, 1e-3) : 0, then }; g.waits.push(w);
        return () => { const i = g.waits.indexOf(w); if (i >= 0) g.waits.splice(i, 1); };
      },
    };
    const given = { world: this.world, props };
    if (block) {
      const w = kind.what as { update?(...a: unknown[]): void }, own = kind.for === 'block';
      g.self = { ...given, ...(area && { area: block }), on: host.on, after: (t: number, f: Fn) => host.wait(t, f, false), every: (t: number, f: Fn) => host.wait(t, f, true) };
      if (typeof w.update === 'function') g.update = own ? (dt) => w.update!.call(g.self, block, dt) : (dt) => w.update!.call(g.self, dt);
    } else {
      const self = new (kind.what as new () => Record<string | symbol, unknown>)();
      for (const [k, value] of Object.entries({ ...given, thing: faceOf(thing!) })) Object.defineProperty(self, k, { value, configurable: true });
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
    this.call(g, this.onBlock(g) ? 'load' : 'start', ...(g.block ? [g.block] : []));
  }
  private onBlock(g: Going): boolean { return !!g.block && kindOf(g.loaded, g.on)?.for === 'block'; }
  protected end(g: Going): void { if (this.onBlock(g)) this.call(g, 'unload', g.block); else this.call(g, 'stop'); this.going.delete(g.key); }

  /** the game is asked for what a script waits for, once somebody does */
  private listen(event: string): void {
    if (!(event in MOMENTS) || this.wants.has(event)) return;
    this.wants.add(event);
    if (HERE.has(event)) return;
    this.offMoments?.();
    this.offMoments = this.s.moments?.([...this.wants].filter((e) => !HERE.has(e)), (e, d) => this.tell(e, d)) ?? null;
  }
  /** what can be told from here: the sun and the rain, as they turn */
  private sky(): void {
    if (this.wants.has('day:started') || this.wants.has('night:started')) { const h = this.s.hour(), d = h >= 6 && h < 18; if (this.day !== null && d !== this.day) this.tell(d ? 'day:started' : 'night:started', { hour: h }); this.day = d; }
    if (this.wants.has('rain:started') || this.wants.has('rain:stopped')) { const k = this.s.rain?.() ?? 0, w = k > 0.02; if (this.wet !== null && w !== this.wet) this.tell(w ? 'rain:started' : 'rain:stopped', { rain: k }); this.wet = w; }
  }

  /** after anything changed: things, what is on them, what was set, a script's own text. One at a time */
  sync(): Promise<void> { return (this.turn = this.turn.then(() => this.look())); }
  private async look(): Promise<void> {
    if (this.over) return;
    const list = this.s.things(), have = new Set(list.map((p) => p.id)), hooks = this.s.hooks?.() ?? {}, want: Want[] = [];
    const add = (id: string, l: On[] | undefined, more: Omit<Want, 'key' | 'on'>): void => { want.push(...wanted(id, l, more)); };
    for (const p of list) add(p.id, p.scripts, { what: p.name ?? p.asset, thing: p.id });
    for (const b of this.s.blocks()) add(`block ${b.id}`, b.on, { what: `block ${b.id}`, block: this.blockFace(b) });
    add('game', hooks.game?.on, { what: 'the game', block: this.whole });
    // (what is no placed model: named once, so that a script finds it; and the areas, which are things to a script that is for things)
    const others = new Map((this.s.others?.() ?? []).map((o) => [o.key, o])), areas = this.s.areas?.() ?? [];
    for (const a of areas) { const m = middle(a.ring); others.set(a.id, { key: a.id, name: a.name, kind: 'area', x: m.x, y: m.y }); add(a.id, hooks[a.id]?.on, { what: a.name, thing: a.id, block: this.areaFace(a), area: a }); }
    for (const [key, h] of Object.entries(hooks)) if (key !== 'game' && !key.startsWith('every ') && !areas.some((a) => a.id === key)) {
      if (!others.has(key)) { if (!h.at) continue; others.set(key, { key, name: h.name ?? key, kind: h.kind ?? 'thing', x: h.at[0], y: h.at[1] }); }
      add(key, h.on, { what: others.get(key)!.name, thing: key });
    }
    const every = Object.entries(hooks).filter(([k, h]) => k.startsWith('every ') && h.on.length);
    const files = new Map(await Promise.all([...new Set([...want.map((w) => w.on.file), ...every.flatMap(([, h]) => h.on.map((o) => o.file))])].map(async (f) => [f, await loadScript(f)] as const)));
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
    for (const k of [...this.others.keys()]) if (!others.has(k)) this.others.delete(k);
    for (const [k, o] of others) { const t = this.others.get(k); if (t) { t.of = o; t.now.x = o.x; t.now.y = o.y; } else this.others.set(k, new Else(o, this)); }
    this.files = files; this.always = want;
    this.every = every.map(([k, h]) => { const of = k.slice(6), is = [...this.things.values()].filter((t) => `asset:${t.base.asset}` === of), all = is.length ? is : [...this.others.values()].filter((t) => t.of.kind === of); return { on: h.on, of: all, near: new Set() }; });
    this.around();
    if (areas.length && want.some((w) => w.area)) this.offAreas ??= this.s.entered?.((n, i, w) => this.came(n, i, w)) ?? null;
    this.settle();
  }
  /** of each of a kind, those near whoever plays; true: others than before */
  private around(): boolean {
    let other = false; const p = this.s.player();
    for (const e of this.every) {
      const l: { t: Thing | Else; d: number }[] = [];
      for (const t of e.of) { const d = Math.hypot(p.x - t.now.x, p.y - t.now.y); if (d <= (e.near.has(t) ? EVERY.far : EVERY.near)) l.push({ t, d: e.near.has(t) ? d - 10 : d }); }
      if (l.length > EVERY.most) { l.sort((a, b) => a.d - b.d); l.length = EVERY.most; }
      if (l.length !== e.near.size || l.some((x) => !e.near.has(x.t))) { e.near = new Set(l.map((x) => x.t)); other = true; }
    }
    return other;
  }
  /** what is to run now runs, and nothing else */
  private settle(): void {
    const { files } = this, want = [...this.always];
    for (const e of this.every) for (const t of e.near) want.push(...wanted(`every ${t.base.id}`, e.on, { what: t instanceof Thing ? t.label : t.of.name, thing: t.base.id, near: true }));
    const keys = new Set(want.map((w) => w.key));
    for (const g of [...this.going.values()]) if (!keys.has(g.key)) {
      this.end(g);
      // (gone out of reach: as it was, unless another is still on it)
      const t = g.thing; if (g.key.startsWith('every ') && t && ![...this.going.values()].some((o) => o.thing === t)) { if (t instanceof Thing) t.back(); else this.put(t.of.key, null); }
    }
    for (const w of want) {
      const loaded = files.get(w.on.file)!, said = JSON.stringify(w.on.props ?? {}), old = this.going.get(w.key), mark = `${loaded.n} ${said}`;
      if (old && old.loaded === loaded && old.said === said || this.broken.get(w.key) === mark) continue;
      const kind = kindOf(loaded, w.on), at = w.thing ? this.things.get(w.thing) ?? this.others.get(w.thing) ?? null : null, place = kind?.for !== 'thing';
      const no = (e: unknown): void => { this.broken.set(w.key, mark); this.s.bad(w.on.file, w.what, e); };
      // (one that cannot be read, or made, now: what was running goes on)
      if (loaded.bad || !kind) { no(loaded.bad ?? new Error(w.on.name ? `there is no “${w.on.name}” in it` : 'it has nothing in it for one thing')); continue; }
      const fits = kind.for === 'thing' ? !!at : kind.for === 'area' ? !!w.area : kind.for === 'game' ? w.block === this.whole : !!w.block && !w.area && w.block !== this.whole;
      if (!fits) { no(new Error(`it is for ${FOR[kind.for]}, and this is not`)); continue; }
      let g: Going;
      try { g = this.make(w.key, w.on, said, w.what, loaded, kind, place ? null : at, place ? w.block ?? null : null, kind.for === 'area' ? w.area! : null); } catch (e) { no(e); continue; }
      this.broken.delete(w.key);
      this.begin(g, old);
      // (whoever plays may stand in it already)
      if (g.area) { const p = this.s.player(); if (contains(g.area.ring, p.x, p.y)) this.came(g.area.name, true, { player: true }); }
    }
  }
  private readonly whole: BlockFace = Object.freeze({ id: 'game', x: 0, y: 0, side: 0, find: (name?: string) => this.found(name) });

  frame(dt: number): void {
    if (this.over) return;
    this.time += dt;
    const p = this.s.player();
    // (who is near is looked at ten times a second)
    const look = this.time - this.looked >= 0.1;
    if (look) {
      this.looked = this.time;
      if (this.wants.size) this.sky();
      if (!this.s.entered) for (const g of [...this.going.values()]) if (g.area) { const i = contains(g.area.ring, p.x, p.y); if (i !== g.area.inside) this.came(g.area.name, i, { player: true }); }
      if (this.every.length && this.time - this.walked >= 0.5) { this.walked = this.time; if (this.around()) this.settle(); }
    }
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
    if (this.othersNew) { this.othersNew = false; this.s.change?.(this.changed); }
    if (this.lightsNew) { this.lightsNew = false; this.s.light(this.lit); }
  }
  stop(): void {
    if (this.over) return;
    for (const g of [...this.going.values()]) this.end(g);
    this.over = true;
    this.offAreas?.(); this.offMoments?.();
    if (this.changed.size) this.s.change?.(null);
    const back = [...this.things.values()].filter((t) => t.moved).map((t) => t.base);
    if (back.length) this.s.show(back);
    if (this.lit.size) this.s.light(null);
  }
}
const FOR: Record<Kind['for'], string> = { thing: 'one thing', block: 'a block of the floor', area: 'an area', game: 'the whole game' };
/** a list of scripts on one thing, each under a key that stays its own */
function wanted(id: string, l: On[] | undefined, more: Omit<Want, 'key' | 'on'>): Want[] {
  const n = new Map<string, number>();
  return (l ?? []).map((on) => { const k = `${id} ${on.file} ${on.name ?? ''}`, i = n.get(k) ?? 0; n.set(k, i + 1); return { key: `${k} ${i}`, on, ...more }; });
}
