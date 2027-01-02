// The engine's kit on the page: saved games, starting at a place, the physics' shapes, areas, tables, the panels on the
// screen, a graph watched as it runs. One for a game (`game.kit`); its worker's half is src/workers/kit.ts, what they say
// to each other ./protocol.ts. Whoever uses the engine reaches all of it three ways: the graphs' nodes, the editor's
// windows, and these methods (docs/game/kit.md says how to wire each in).
//
// Cost: nothing a frame. While a panel shows, its changing texts are looked at ten times a second (src/ui/screens.ts).
import type { Scene, Vector3 } from 'three';
import { shaking } from '../../camera/shake';
import { did } from '../../core/faults';
import type { Animals } from '../../animals/animals';
import { packAreas, type TriggerRec } from './areas';
import { packCameras } from './cameras';
import type { KitRequest, KitResponse, Place, WatchWord } from './protocol';
import { AUTO, dropSave, pageState, putPage, readSave, SAVE_V, saves, slotName, writeSave } from './saves';
import { onSetting } from './settings';
import { onScreens, screenOf, themeNow } from './screens';
import { ALL_SHAPES, ShapeLines } from './shapes';
import { tables, setTables, type TableFile } from './tables';
import { onByHand } from '../params';
import type { Value } from '../graph/types';
import type { Drawn } from '../../ui/screens';
import { menuSays, unheard } from '../../sound/menu';

export interface KitHost {
  send(m: KitRequest): void;
  /** its worker is made */
  up(): boolean;
  running(): boolean;
  start(): void;
  stop(): void;
  hud(text: string, seconds: number): void;
  /** the game stands still, or goes on */
  hold(on: boolean): void;
  /** the mouse is the game's again */
  grab(): void;
  letGo(): void;
  /** where panels are drawn: the view */
  over: HTMLElement;
  scene: Scene;
  /** where the picture is seen from */
  eye(): Vector3;
  /** the engine's own values for the panels (screens.ts LIVE) */
  live(name: string): string | number | undefined;
  /** what the player presses now on a gamepad: up, down, yes, back */
  pad(): number;
}
/** something changed by hand while playing: one of the game's values, one of the physics' numbers, a graph's variable ("graph/name") */
export interface Touch { kind: 'param' | 'tune' | 'var'; key: string; was: Value | undefined; now: Value }
/** what `saved` came back with */
type Answer = Extract<KitResponse, { id: number }>;
type Ask = KitRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id' | 'type'> : never) : never;
const EVERY = [0, 2, 5, 15];

export class GameKit {
  constructor(private readonly h: KitHost) {
    onSetting('save.every', (v) => {
      clearInterval(this.timer);
      const m = EVERY[v] ?? 0;
      if (m) this.timer = window.setInterval(() => { if (h.running() && !this.holding) void this.save(AUTO, true); }, m * 60000);
    });
    onByHand((key, was, now) => this.touch('param', key, was, now));
    onScreens(() => { for (const id of [...this.shown.keys()]) { this.draw(id); } });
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
      case 'watch': this.onWatch?.(m.word); break;
      case 'room': this.onRoom?.(m.shut); break;
    }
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

  // ---------------------------------------------------------------- panels and menus
  private readonly shown = new Map<string, Drawn | null>();
  private readonly given = new Map<string, Record<string, string | number>>();
  private draws: typeof import('../../ui/screens') | null = null;
  private beat = 0;
  /** the menus open, the last on top */
  private menus: string[] = [];
  private readonly showSubs = new Set<() => void>();
  onShown(f: () => void): () => void { this.showSubs.add(f); return () => { this.showSubs.delete(f); }; }
  get holding(): boolean { return this.menus.length > 0 || this.covered === 'still'; }
  private covered: 'still' | 'going' | null = null; private had = false;
  /** something of the page's own over the whole view (the full-screen map): the game stands still behind it, as behind a menu, and no menu comes up for the mouse being let go.
   *  'going': it runs again under it (the player is being taken somewhere); null: gone, and the mouse the game's again if it was */
  cover(how: 'still' | 'going' | null): void {
    const was = this.covered; if (how === was || (!was && (how !== 'still' || !this.h.running()))) return;
    this.covered = how;
    if (!was) { this.had = !!document.pointerLockElement; if (!this.menus.length) this.h.hold(true); this.h.letGo(); return; }
    if (this.menus.length) return;
    if (how === 'going') this.had = true;
    this.h.hold(how === 'still'); if (!how && this.had && this.h.running()) this.h.grab();
  }
  get under(): boolean { return this.covered !== null; }
  showing(id: string): boolean { return this.shown.has(id); }

  show(id: string): boolean {
    const s = screenOf(id);
    if (!s) { console.warn(`there is no panel "${id}" (src/game/screens)`); return false; }
    if (this.shown.has(id)) return true;
    this.shown.set(id, null);
    if (s.hold) { if (!this.menus.length) { if (this.covered !== 'still') this.h.hold(true); this.h.letGo(); } this.menus.push(id); menuSays('open'); }
    this.beat ||= window.setInterval(this.tick, 100);
    this.draw(id);
    for (const f of this.showSubs) f();
    return true;
  }
  hide(id: string, play = true): void {
    if (!this.shown.has(id)) return;
    this.shown.get(id)?.el.remove();
    this.shown.delete(id);
    if (this.menus.includes(id)) {
      this.menus = this.menus.filter((m) => m !== id); menuSays('shut');
      if (!this.menus.length) { if (this.covered !== 'still') { this.h.hold(false); if (play && this.h.running() && !this.covered) this.h.grab(); } } else this.focus();
    }
    if (!this.shown.size) { clearInterval(this.beat); this.beat = 0; }
    for (const f of this.showSubs) f();
  }
  closeMenus(play = true): void { for (const m of [...this.menus].reverse()) this.hide(m, play); }
  /** every panel away: the game stopped */
  clear(): void { for (const id of [...this.shown.keys()]) this.hide(id, false); this.given.clear(); if (this.covered === 'still') this.h.hold(false); this.covered = null; }
  set(id: string, name: string, v: string | number): void { let g = this.given.get(id); if (!g) this.given.set(id, (g = {})); g[name] = v; }

  /** Esc in play: the top menu closed, or the pause menu opened; whether it did anything */
  escape(): boolean {
    const top = this.menus.at(-1);
    if (top) { if (screenOf(top)?.esc !== false) this.hide(top); return true; }
    return this.h.running() && !!screenOf('pause') && this.show('pause');
  }
  private readonly tick = (): void => { for (const [id, d] of this.shown) if (d) d.refresh(); else if (this.draws) this.draw(id); if (this.menus.length) this.steer(); };
  private draw(id: string): void {
    const s = screenOf(id);
    if (!s) { this.hide(id); return; }
    if (!this.draws) { void import('../../ui/screens').then((m) => { this.draws = m; if (this.shown.has(id)) this.draw(id); }); return; }
    this.shown.get(id)?.el.remove();
    const d = this.draws.drawScreen(s, themeNow(), {
      value: (n) => this.given.get(id)?.[n] ?? this.h.live(n), saves, drop: dropSave,
      press: (name, action) => this.press(id, name, action),
    });
    this.shown.set(id, d);
    this.h.over.append(d.el);
    if (s.hold) this.focus();
  }
  private readonly pressSubs = new Set<(screen: string, button: string) => void>();
  /** a panel's button pressed, for code (the graphs have their own node) */
  onPress(f: (screen: string, button: string) => void): () => void { this.pressSubs.add(f); return () => { this.pressSubs.delete(f); }; }
  private press(screen: string, name: string, action: string): void {
    if (name) for (const f of this.pressSubs) f(screen, name);
    if (name) this.tell({ type: 'kit', op: 'button', screen, button: name });
    const [what, ...rest] = action.split(':'), arg = rest.join(':');
    if (what === 'close') this.hide(screen);
    else if (what === 'resume') this.closeMenus();
    else if (what === 'open') this.show(arg);
    else if (what === 'save') void this.save(arg || AUTO);
    else if (what === 'load') this.load(arg || AUTO);
    else if (what === 'quit') { this.closeMenus(false); this.h.stop(); }
  }

  // the keys and the gamepad through a menu: up and down from part to part, left and right on a slider are the browser's own
  private stops(): HTMLElement[] { const d = this.shown.get(this.menus.at(-1) ?? ''); return d ? [...d.el.querySelectorAll<HTMLElement>('button, input, select, .gs-page')].filter((e) => e.offsetParent !== null) : []; }
  private focus(): void { requestAnimationFrame(() => { const l = this.stops(); if (l.length && !l.includes(document.activeElement as HTMLElement)) unheard(() => l[0].focus({ preventScroll: true })); }); }
  private step(n: number): void {
    // (a page of text scrolls first, and is left at its end)
    const t = document.activeElement; if (t?.classList.contains('gs-page')) { const was = t.scrollTop; t.scrollTop += n * 72; if (t.scrollTop !== was) return; }
    const l = this.stops(), i = l.indexOf(document.activeElement as HTMLElement); l[(i + n + l.length) % l.length]?.focus();
  }
  /** a key while a menu is up; whether it was the menu's */
  key(e: KeyboardEvent): boolean {
    if (!this.menus.length) return false;
    if (e.code === 'Escape') { this.escape(); e.preventDefault(); }
    else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { if (document.activeElement?.tagName !== 'SELECT') { this.step(e.code === 'ArrowDown' ? 1 : -1); e.preventDefault(); } }
    return true;
  }
  private pad = 0;
  private steer(): void {
    const now = this.h.pad(), hit = now & ~this.pad;
    this.pad = now;
    if (hit & 1) this.step(-1);
    if (hit & 2) this.step(1);
    if (hit & 4) (document.activeElement as HTMLElement | null)?.click();
    if (hit & 8) this.escape();
  }
}
