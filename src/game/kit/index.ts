// The engine's kit on the page: saved games, starting at a place, the physics' shapes, areas, tables, the panels on the
// screen, a graph watched as it runs. One for a game (`game.kit`); its worker's half is src/workers/kit.ts, what they say
// to each other ./protocol.ts. Whoever uses the engine reaches all of it three ways: the graphs' nodes, the editor's
// windows, and these methods (docs/game/kit.md says how to wire each in).
//
// Cost: nothing a frame. A panel that shows is told of what changes (src/ui/screens.ts).
import type { Scene, Vector3 } from 'three';
import { shaking } from '../../camera/shake';
import { did } from '../../core/faults';
import type { Animals } from '../../animals/animals';
import { packAreas, type TriggerRec } from './areas';
import { packCameras } from './cameras';
import type { KitRequest, KitResponse, Place, WatchWord } from './protocol';
import { num, type Row, type Val } from './panel/formula';
import type { Answer as Reply } from '../../ui/panel/rules';
import { AUTO, pageState, putPage, readSave, SAVE_V, saves, slotName, writeSave } from './saves';
import { onSetting } from './settings';
import { menuSays } from '../../sound/menu';
import { Menus, type MenuHost } from './menus';
import { ALL_SHAPES, ShapeLines } from './shapes';
import { tables, setTables, type TableFile } from './tables';
import { onByHand } from '../params';
import type { Value } from '../graph/types';

export interface KitHost extends MenuHost {
  send(m: KitRequest): void;
  /** its worker is made */
  up(): boolean;
  start(): void;
  stop(): void;
  hud(text: string, seconds: number): void;
  scene: Scene;
  /** where the picture is seen from */
  eye(): Vector3;
}
/** something changed by hand while playing: one of the game's values, one of the physics' numbers, a graph's variable ("graph/name") */
export interface Touch { kind: 'param' | 'tune' | 'var'; key: string; was: Value | undefined; now: Value }
/** what `saved` came back with */
type Answer = Extract<KitResponse, { id: number }>;
type Ask = KitRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id' | 'type'> : never) : never;
const EVERY = [0, 2, 5, 15];

export class GameKit extends Menus {
  constructor(protected override readonly h: KitHost) {
    super(h);
    this.onPress((screen, button) => this.tell({ type: 'kit', op: 'button', screen, button }));
    onSetting('save.every', (v) => {
      clearInterval(this.timer);
      const m = EVERY[v] ?? 0;
      if (m) this.timer = window.setInterval(() => { if (h.running() && !this.holding) void this.save(AUTO, true); }, m * 60000);
    });
    onByHand((key, was, now) => this.touch('param', key, was, now));
  }
  private timer = 0;
  private seq = 0;
  private readonly asks = new Map<number, (m: Answer) => void>();
  /** what the worker is told when it is made, and asked once it is */
  private areas: { names: string[]; data: Float64Array } | null = null;
  private cameras: ReturnType<typeof packCameras> | null = null;
  private rays = 0;
  private once: KitRequest[] = [];
  /** the place's name on the map, for a save's row */
  placeName: () => string = () => '';
  /** what goes with a change of the world the kit makes: told what was done */
  onLoaded: ((missing: string[]) => void) | null = null;

  /** the worker is made: what it has to know */
  joined(): void {
    if (this.rays) this.h.send({ type: 'kit', op: 'hear', rays: this.rays });
    if (this.areas) this.h.send({ type: 'kit', op: 'areas', ...this.areas });
    if (this.cameras?.views.length) this.h.send({ type: 'kit', op: 'cameras', ...this.cameras });
    if (this.edited) this.h.send({ type: 'kit', op: 'tables', tables: [...tables()] });
    if (this.lines) this.tellShapes();
    if (this.watching) this.h.send(this.watching);
    if (this.heard) this.h.send(this.heard);
    for (const m of this.once.splice(0)) this.h.send(m);
  }
  private tell(m: KitRequest): void { if (this.h.up()) this.h.send(m); }
  /** after the game is up, however long that is */
  private later(m: KitRequest): void { if (this.h.up()) this.h.send(m); else this.once.push(m); }
  private ask(m: Ask): Promise<Answer> { return new Promise((r) => { const id = ++this.seq; this.asks.set(id, r); this.later({ type: 'kit', ...m, id } as KitRequest); }); }

  hear(m: KitResponse): void {
    switch (m.op) {
      case 'saved': case 'vars': case 'tunes': case 'spawned': case 'arrived': this.asks.get(m.id)?.(m); this.asks.delete(m.id); break;
      case 'loaded':
        if (m.missing.length) this.h.hud(`Loaded, without ${m.missing.join(', ')}: not in the game any more`, 6);
        this.onLoaded?.(m.missing);
        break;
      case 'shapes': this.lines?.take(m.at, m.v, m.ms); break;
      case 'area': for (const f of this.areaSubs) f(m.name, m.inside, m.player, m.person, m.vehicle, m.animal ?? -1, m.kind ?? ''); break;
      case 'happened': this.onHappened?.(m.event, m.a); break;
      case 'ask': if (m.what === 'save') void this.save(m.slot || AUTO); else this.load(m.slot || AUTO); break;
      case 'screen': if (m.show) this.show(m.screen); else this.hide(m.screen); break;
      case 'screenSet': this.set(m.screen, m.name, m.value); break;
      case 'screenList': this.list(m.screen, m.name, m.rows); break;
      case 'answer': this.replies.get(m.id)?.({ yes: m.yes, words: m.words }); this.replies.delete(m.id); break;
      case 'watch': this.onWatch?.(m.word); break;
      case 'room': this.onRoom?.(m.shut); break;
    }
  }

  // ---------------------------------------------------------------- what a panel's rules tell and ask, for the graphs (code hears it first: Menus.on)
  private readonly replies = new Map<number, (a: Reply) => void>();
  protected override said(screen: string, message: string, v: Val, row: Row | undefined): void { this.tell({ type: 'kit', op: 'says', screen, message, number: num(v), text: v === undefined ? '' : String(v), row: String(row?.id ?? '') }); }
  /** nobody answers within three seconds: no */
  protected override asked(screen: string, message: string, v: Val, row: Row | undefined): Promise<Reply> {
    if (!this.h.up()) return super.asked(screen, message, v, row);
    const id = ++this.seq;
    return new Promise((r) => {
      const late = window.setTimeout(() => { this.replies.delete(id); console.warn(`the panel "${screen}" asked "${message}", and no graph answered`); r({ yes: false }); }, 3000);
      this.replies.set(id, (a) => { clearTimeout(late); r(a); });
      this.h.send({ type: 'kit', op: 'asks', screen, message, number: num(v), text: v === undefined ? '' : String(v), row: String(row?.id ?? ''), id });
    });
  }

  // ---------------------------------------------------------------- saved games
  /** the game as it is, into a slot; why not, or null */
  async save(slot: string, quiet = false): Promise<string | null> {
    if (!this.h.running()) return 'the game is not running';
    const a = await this.ask({ op: 'save' });
    if (a.op !== 'saved') return 'no answer';
    if (!a.state.player) return 'the player is not in the game yet';
    const why = writeSave({ v: SAVE_V, slot, at: Date.now(), place: this.placeName(), state: a.state, page: pageState() });
    did(`saved "${slot}"`);
    if (why) this.h.hud(`Not saved: ${why}`, 6); else if (!quiet) { this.h.hud('Saved', 1.5); menuSays('done'); }
    return why;
  }
  /** a slot put back; false when there is nothing in it (or it is from a newer game) */
  load(slot: string): boolean {
    const s = readSave(slot);
    if (!s) { this.h.hud(`Nothing is saved in "${slotName(slot)}"`, 3); return false; }
    did(`loaded "${slot}"`);
    this.closeMenus();
    if (!this.h.running()) this.h.start();
    this.later({ type: 'kit', op: 'load', state: s.state });
    putPage(s.page);
    return true;
  }
  /** the game started, or gone on with, at a place: play from here, the command line's `go` */
  place(at: Place): void {
    did(`put at ${at.x.toFixed(0)}, ${at.z.toFixed(0)}`);
    if (!this.h.running()) this.h.start();
    this.later({ type: 'kit', op: 'place', at });
  }
  /** the player taken to a place at once, with the vehicle they are in (the full-screen map's "Take me there"): told once they stand there, how they came */
  async trip(at: { x: number; z: number; heading: number }, named: boolean): Promise<'foot' | 'vehicle' | null> {
    did(`taken to ${at.x.toFixed(0)}, ${at.z.toFixed(0)}`);
    if (!this.h.running()) this.h.start();
    const a = await this.ask({ op: 'trip', at, named }); return a.op === 'arrived' ? a.by : null;
  }

  // ---------------------------------------------------------------- what a graph and the physics hold now
  async vars(): Promise<Record<string, Record<string, Value>>> { const a = await this.ask({ op: 'vars' }); return a.op === 'vars' ? a.vars : {}; }
  /** what a person changed while playing, by hand (not what the graphs did): the editor asks which to keep */
  readonly touched = new Map<string, Touch>();
  touch(kind: Touch['kind'], key: string, was: Value | undefined, now: Value): void {
    if (!this.h.running()) return;
    const k = `${kind}:${key}`, had = this.touched.get(k), first = had ? had.was : was;
    if (first === now) this.touched.delete(k); else this.touched.set(k, { kind, key, was: first, now });
  }
  setVar(graph: string, name: string, value: Value, was?: Value): void { this.touch('var', `${graph}/${name}`, was, value); this.tell({ type: 'kit', op: 'setVar', graph, name, value }); }
  async tunes(): Promise<Record<string, number>> { const a = await this.ask({ op: 'tunes' }); return a.op === 'tunes' ? a.values : {}; }
  async spawn(model: string, at: Place): Promise<boolean> { const a = await this.ask({ op: 'spawn', model, at }); return a.op === 'spawned' && a.ok; }

  // ---------------------------------------------------------------- shapes, areas, tables, hearing
  private lines: ShapeLines | null = null;
  private kinds = ALL_SHAPES;
  private reach = 40;
  get shapes(): { on: boolean; kinds: number; reach: number; lines: number; ms: number } { return { on: !!this.lines, kinds: this.kinds, reach: this.reach, lines: this.lines?.lines ?? 0, ms: this.lines?.ms ?? 0 }; }
  showShapes(on: boolean, kinds = this.kinds, reach = this.reach): void {
    this.kinds = kinds; this.reach = reach;
    if (on && !this.lines) { this.lines = new ShapeLines(); this.h.scene.add(this.lines.object); }
    if (!on && this.lines) { this.lines.dispose(); this.lines = null; }
    this.tellShapes();
  }
  private tellShapes(): void { this.tell({ type: 'kit', op: 'shapes', on: !!this.lines, reach: this.reach, kinds: this.kinds, cap: 60000 }); }

  private readonly areaSubs = new Set<(name: string, inside: boolean, player: boolean, person: number, vehicle: number, animal: number, kind: string) => void>();
  /** (the editor's build) told as someone comes in or goes out */
  onArea(f: (name: string, inside: boolean, player: boolean, person: number, vehicle: number, animal: number, kind: string) => void): () => void { this.areaSubs.add(f); return () => { this.areaSubs.delete(f); }; }
  setAreas(list: readonly TriggerRec[], ground: (x: number, y: number) => number): void {
    this.areas = packAreas(list, ground);
    this.tell({ type: 'kit', op: 'areas', ...this.areas });
    const had = !!this.cameras?.views.length;
    this.cameras = packCameras(list, ground);
    if (had || this.cameras.views.length) this.tell({ type: 'kit', op: 'cameras', ...this.cameras });
    this.herd = packAreas(list.filter((a) => a.who.animals), ground);
    this.toAnimals();
  }
  /** the picture and the gamepad shaken (0 .. 1), from code; `at` (three.js axes): a blow from there, a quarter of it `reach` metres off (src/camera/shake.ts) */
  shake(strength: number, at?: { x: number; y: number; z: number }, reach = 15): void { if (at) shaking.add(strength, Math.max(0.01, this.h.eye().distanceTo(at as Vector3)), reach); else shaking.kick(strength); }
  /** the animals (src/animals/animals.ts), where there are any: they are moved in a worker of their own, which looks who of them is in an area
   *  that notices animals. With no such area it looks at nothing */
  private herd: ReturnType<typeof packAreas> | null = null;
  private beasts: Animals | null = null;
  setAnimals(a: Animals): void { this.beasts = a; this.toAnimals(); }
  private toAnimals(): void {
    const h = this.herd; if (!h || !this.beasts) return;
    this.beasts.areas(h.data, (k, inside, animal, kind) => this.tell({ type: 'kit', op: 'animal', name: h.names[k], inside, animal, kind }));
  }
  private heard: KitRequest | null = null;
  private onHappened: ((event: string, a: number[]) => void) | null = null;
  /** what the page's scripts wait for (src/script/city.ts): only that is ever sent from the worker. null: nothing any more */
  listen(events: readonly string[], areas: boolean, f: ((event: string, a: number[]) => void) | null): void {
    this.onHappened = f; this.heard = events.length || areas ? { type: 'kit', op: 'listen', events: [...events], areas } : null;
    this.tell(this.heard ?? { type: 'kit', op: 'listen', events: [], areas: false });
  }
  private edited = false;
  setTables(t: TableFile[]): void { this.edited = true; setTables(t); this.tell({ type: 'kit', op: 'tables', tables: t }); }
  /** rays a tick for what walls do to sound (Quality.hearing), and who dulls the page's own sounds (0 in the open .. 1) */
  setHearing(rays: number, room: (shut: number) => void): void { this.rays = rays; this.onRoom = room; this.tell({ type: 'kit', op: 'hear', rays }); }
  private onRoom: ((shut: number) => void) | null = null;

  // ---------------------------------------------------------------- a graph watched as it runs (the editor's build)
  private watching: KitRequest | null = null;
  private gate: Int32Array | null = null;
  private onWatch: ((w: WatchWord) => void) | null = null;
  /** a graph watched: the nodes it stops at. It can stop only where the page shares memory with its worker */
  watch(graph: string | null, stops: string[] = [], f: ((w: WatchWord) => void) | null = null): void {
    if (graph && !this.gate && typeof SharedArrayBuffer !== 'undefined' && crossOriginIsolated) this.gate = new Int32Array(new SharedArrayBuffer(4));
    // (what it is stopped at now is let go first, or it could not hear this)
    this.go(false);
    this.onWatch = f;
    this.watching = graph ? { type: 'kit', op: 'watch', graph, stops, gate: (this.gate?.buffer as SharedArrayBuffer) ?? null } : null;
    this.tell(this.watching ?? { type: 'kit', op: 'watch', graph: null, stops: [], gate: null });
  }
  /** on from where it stopped: to the next stop, or one node */
  go(step: boolean): void { if (this.gate && Atomics.load(this.gate, 0) === 1) { Atomics.store(this.gate, 0, step ? 2 : 0); Atomics.notify(this.gate, 0); } }

  /** a menu's button that is the game's: save, load, leave */
  protected override does(what: string, arg: string): void {
    if (what === 'save') void this.save(arg || AUTO);
    else if (what === 'load') this.load(arg || AUTO);
    else if (what === 'quit') { this.closeMenus(false); this.h.stop(); }
  }
}
