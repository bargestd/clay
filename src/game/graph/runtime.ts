// What a compiled graph runs against, in the game worker (src/workers/game.worker.ts): `Ctx`, the game's API as the
// nodes call it (nodes.ts), over the physics (wasm/accra-phys lib.rs); the events the graphs' handlers are filed
// under; timers for delays. Handles are numbers (-1: none). Places are three.js axes, absolute.
//
// Cost: an event is a table lookup and its handlers' calls; nothing is allocated when graphs run (vectors are the
// graphs' own objects, timers a fixed pool, events dispatched from the step's buffer in place).
import { ROLES } from './nodes';
import { PARAMS, PARAM_BY_KEY, clampParam } from './params';
import type { Row } from '../kit/panel/formula';
import { cell, hasRow, rowAt, rowCount, tableOf } from '../kit/tables';
import type { Value } from './types';

/** a bicycle's role in the physics (wasm/accra-phys vehicle.rs ROLE_BIKE: after ROLES) */
const BIKE = 8;

export class V3 {
  constructor(public x = 0, public y = 0, public z = 0) {}
  set(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this; }
}

/** a compiled graph (compile.ts): its id and its handlers, by event and key */
export interface GraphModule {
  id: string;
  on: [string, string, (c: Ctx, ...a: number[]) => void][];
  /** its variables, read and written by name; whether a saved game keeps each */
  vars?: Record<string, { get(): Value; set(v: Value): void; save?: boolean }>;
}

/** told of a graph as it runs (the editor's watched build of the graphs only: compile.ts `watched`; src/workers/kit.ts) */
export interface Watcher { at(graph: string, node: string): void; see(graph: string, pin: string, v: unknown): void }

/** what of the physics the graphs reach (wasm/accra-phys lib.rs Game) */
export interface GameApi {
  possessed(): number;
  player_char(): number;
  char_down(slot: number): boolean;
  char_valid(slot: number): boolean;
  char_pos(slot: number): boolean;
  char_knock(slot: number, ix: number, iy: number, iz: number, vx: number, vy: number, vz: number): void;
  player_spawn(x: number, y: number, z: number, heading: number): number;
  enter_vehicle(slot: number, now: boolean): boolean;
  exit_vehicle(now: boolean): boolean;
  nearest_vehicle(radius: number): number;
  vehicle_valid(slot: number): boolean;
  vehicle_speed(slot: number): number;
  vehicle_pos(slot: number): boolean;
  vehicle_velocity(slot: number): boolean;
  vehicle_upset(slot: number): boolean;
  vehicle_is_bike(slot: number): boolean;
  vehicle_lights(slot: number): boolean;
  set_vehicle_lights(slot: number, on: boolean): void;
  vehicle_spawn(m: number, x: number, y: number, z: number, heading: number): number;
  vehicle_reset(slot: number): void;
  vehicle_remove(slot: number): void;
  camera_hit(): boolean;
  road_near(x: number, y: number, z: number, heading: number, person: boolean): boolean;
  camera_forward(): void;
  camera_eye(): void;
  scratch(i: number): number;
  char_gesture(slot: number, clip: number, secs: number, x: number, y: number, z: number, aim: boolean, queue: boolean): boolean;
  char_gesturing(slot: number): boolean;
  person_near(slot: number, radius: number): number;
}

/** what the gesture `rageAny` picks from (nodes.ts GESTURES) */
const ANY = ['rageArms', 'rageFist', 'rageYell', 'ragePoint'] as const;
/** how long `rageAny`'s yell plays (s): it runs to eight */
const ANY_SECS = 3.5;

/** what the graphs send the page (sounds, HUD lines) */
export type GraphPost = { type: 'sound'; sound: string; x: number; y: number; z: number; volume: number } | { type: 'hud'; text: string; seconds: number }
  /** a live value set (src/game/graph/params.ts; the page writes it into its system: src/game/params.ts) */
  | { type: 'param'; key: string; value: number }
  /** the picture and the gamepad shaken (src/camera/shake.ts) */
  | { type: 'cameraShake'; strength: number }
  /** a save or a load asked for, a panel shown, hidden or told something (src/game/kit) */
  | { type: 'kit'; op: 'ask'; what: 'save' | 'load'; slot: string }
  | { type: 'kit'; op: 'screen'; screen: string; show: boolean }
  | { type: 'kit'; op: 'screenSet'; screen: string; name: string; value: string | number }
  | { type: 'kit'; op: 'screenList'; screen: string; name: string; rows: Row[] }
  | { type: 'kit'; op: 'answer'; id: number; yes: boolean; words: string };
/** the page's live values, for the graphs' param.get (src/game/params.ts paramValues; sent at the start and on a change) */
export type ParamsMsg = { type: 'params'; values: Record<string, number> };

const TIMERS = 64;

export class Ctx {
  /** game seconds, and the step's length */
  time = 0;
  /** the way along the road the last nearestRoad found (radians clockwise from north) */
  roadHeading = 0;
  dt = 1 / 120;
  night = false;
  private readonly due = new Float64Array(TIMERS);
  private readonly fns: (((c: Ctx) => void) | null)[] = new Array(TIMERS).fill(null);
  /** vehicles.json's names and each model's role, to spawn by name or kind */
  private names: string[] = [];
  private roles: Int32Array = new Int32Array(0);

  constructor(private readonly g: GameApi, private readonly post: (m: GraphPost) => void, private readonly dev: boolean) {}

  setModels(names: string[], roles: Int32Array): void { this.names = names; this.roles = roles; }
  /** every clip the game has, by name (src/workers/game.worker.ts setAnim) */
  private clips: ReadonlyMap<string, number> = new Map();
  setClips(c: ReadonlyMap<string, number>): void { this.clips = c; }

  // ---- maths the nodes use
  div(a: number, b: number): number { return b === 0 ? 0 : a / b; }
  random(): number { return Math.random(); }
  v3(o: V3, x: number, y: number, z: number): V3 { return o.set(x, y, z); }
  v3add(o: V3, a: V3, b: V3): V3 { return o.set(a.x + b.x, a.y + b.y, a.z + b.z); }
  v3scale(o: V3, a: V3, s: number): V3 { return o.set(a.x * s, a.y * s, a.z * s); }
  dist(a: V3, b: V3): number { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }
  /** radians clockwise from north (north is -z) */
  heading(v: V3): number { return Math.atan2(v.x, -v.z); }
  /** `ahead` along heading `h` (clockwise from north: north is -z) and `right` to its right, along the ground */
  along(o: V3, h: number, ahead: number, right: number): V3 {
    const s = Math.sin(h), k = Math.cos(h);
    return o.set(ahead * s + right * k, 0, -ahead * k + right * s);
  }
  private take(o: V3): V3 { return o.set(this.g.scratch(0), this.g.scratch(1), this.g.scratch(2)); }

  // ---- the player
  playerVehicle(): number { return this.g.possessed(); }
  playerPerson(): number { return this.g.player_char(); }
  playerOnFoot(): boolean { const p = this.g.player_char(); return p >= 0 && this.g.possessed() < 0 && !this.g.char_down(p); }
  playerPosition(o: V3): V3 {
    const v = this.g.possessed();
    if (v >= 0 ? this.g.vehicle_pos(v) : this.g.char_pos(this.g.player_char())) return this.take(o);
    return o;
  }
  spawnPlayer(at: V3, heading: number): number { return this.g.player_spawn(at.x, at.y, at.z, heading); }
  enterVehicle(v: number, now = false): boolean { return this.g.enter_vehicle(v, now); }
  exitVehicle(now = false): boolean { return this.g.exit_vehicle(now); }

  // ---- vehicles
  nearestVehicle(radius: number): number { return this.g.nearest_vehicle(radius); }
  vehicleValid(v: number): boolean { return this.g.vehicle_valid(v); }
  vehicleSpeed(v: number): number { return this.g.vehicle_speed(v); }
  vehiclePosition(o: V3, v: number): V3 { return this.g.vehicle_pos(v) ? this.take(o) : o; }
  vehicleVelocity(o: V3, v: number): V3 { return this.g.vehicle_velocity(v) ? this.take(o) : o.set(0, 0, 0); }
  vehicleUpset(v: number): boolean { return this.g.vehicle_upset(v); }
  vehicleIsBike(v: number): boolean { return this.g.vehicle_is_bike(v); }
  vehicleLights(v: number): boolean { return this.g.vehicle_lights(v); }
  setVehicleLights(v: number, on: boolean): void { this.g.set_vehicle_lights(v, on); }
  /** by vehicles.json name, else by role (a converted car of it where there is one, as the street's traffic has) */
  spawnVehicle(model: string, at: V3, heading: number): number {
    // a kind (sedan, moto ...) is a converted car of it where there is one: on High and Ultra those replace the built
    // models, which are then not loaded to draw (Quality.lifeCars); a model's own name is that model
    // (a bicycle: one of the game's at random, the street has none: tools/npc/bikes.py)
    const role = model === 'bicycle' ? BIKE : ROLES.indexOf(model as (typeof ROLES)[number]);
    let m = role < 0 ? this.names.indexOf(model) : -1;
    if (role === BIKE) {
      let n = 0;
      for (let i = 0; i < this.roles.length; i++) if (this.roles[i] === BIKE && Math.random() * ++n < 1) m = i;
      return m < 0 ? -1 : this.g.vehicle_spawn(m, at.x, at.y + 0.3, at.z, heading);
    }
    if (role >= 0) {
      for (let i = this.roles.length - 1; i >= 0; i--) if (this.roles[i] === role && (m < 0 || i >= ROLES.length)) m = i;
    }
    // (a little over the ground, so it settles onto its wheels)
    return m < 0 ? -1 : this.g.vehicle_spawn(m, at.x, at.y + 0.3, at.z, heading);
  }
  resetVehicle(v: number): void { this.g.vehicle_reset(v); }
  removeVehicle(v: number): void { this.g.vehicle_remove(v); }
  horn(v: number): void {
    if (!this.g.vehicle_pos(v)) return;
    this.post({ type: 'sound', sound: 'horn', x: this.g.scratch(0), y: this.g.scratch(1), z: this.g.scratch(2), volume: 1 });
  }

  // ---- people
  personValid(p: number): boolean { return this.g.char_valid(p); }
  personDown(p: number): boolean { return this.g.char_down(p); }
  personPosition(o: V3, p: number): V3 { return this.g.char_pos(p) ? this.take(o) : o; }
  knock(p: number, push: V3, vel: V3): void { this.g.char_knock(p, push.x, push.y, push.z, vel.x, vel.y, vel.z); }
  /** person `p` plays gesture `name` (GESTURES) for `secs` (0: once), facing `at` (none when it is the origin);
   *  `queue`: after the one they play */
  gesture(p: number, name: string, at: V3, secs: number, queue: boolean): boolean {
    let clip = name;
    if (name === 'rageAny') {
      clip = ANY[Math.floor(Math.random() * ANY.length)];
      if (!(secs > 0) && clip === 'rageYell') secs = ANY_SECS;
    }
    const c = this.clips.get(clip);
    if (c === undefined) return false;
    const aim = at.x !== 0 || at.y !== 0 || at.z !== 0;
    const ok = this.g.char_gesture(p, c, secs, at.x, at.y, at.z, aim, queue);
    // (what goes with it, heard: src/game/sound.ts; one queued after another is not, for now)
    if (ok && !queue) this.onGesture?.(p, clip, secs);
    return ok;
  }
  /** told of each gesture begun (the game worker's sounds) */
  onGesture: ((p: number, clip: string, secs: number) => void) | null = null;
  gesturing(p: number): boolean { return this.g.char_gesturing(p); }
  personNear(p: number, radius: number): number { return this.g.person_near(p, radius); }

  // ---- the physics' numbers (tune.rs), by key: the index the physics knows them by, from its own table (tune_info)
  private tunes: { index: ReadonlyMap<string, number>; set: (k: number, v: number) => unknown; get: (k: number) => number } | null = null;
  setTunables(index: ReadonlyMap<string, number>, set: (k: number, v: number) => unknown, get: (k: number) => number): void {
    this.tunes = { index, set, get };
  }
  setTune(key: string, v: number): void {
    const k = this.tunes?.index.get(key);
    if (k !== undefined) this.tunes!.set(k, v);
  }
  tune(key: string): number {
    const k = this.tunes?.index.get(key);
    return k === undefined ? 0 : this.tunes!.get(k);
  }

  // ---- the game's live values (params.ts): a mirror of the page's, so a read costs a map lookup and no message
  private readonly params = new Map<string, number>(PARAMS.map((d) => [d.key, d.def]));
  /** the page's values (ParamsMsg) */
  takeParams(values: Record<string, number>): void { for (const k in values) if (this.params.has(k)) this.params.set(k, values[k]); }
  param(key: string): number { return this.params.get(key) ?? 0; }
  /** kept to its range; sent to the page only when it changes (a graph may set it every step) */
  setParam(key: string, v: number): void {
    const d = PARAM_BY_KEY.get(key);
    if (!d) return;
    const x = clampParam(d, v);
    if (this.params.get(key) === x) return;
    this.params.set(key, x);
    this.post({ type: 'param', key, value: x });
  }

  // ---- the camera, the world
  cameraTrace(point: V3, normal: V3): boolean {
    if (!this.g.camera_hit()) return false;
    this.take(point);
    normal.set(this.g.scratch(3), this.g.scratch(4), this.g.scratch(5));
    return true;
  }
  cameraForward(o: V3): V3 { this.g.camera_forward(); return this.take(o); }
  cameraPosition(o: V3): V3 { this.g.camera_eye(); return this.take(o); }
  nearestRoad(at: V3, heading: number, person: boolean, o: V3): boolean {
    if (!this.g.road_near(at.x, at.y, at.z, heading, person)) { o.set(at.x, at.y, at.z); this.roadHeading = heading; return false; }
    this.take(o);
    this.roadHeading = this.g.scratch(3);
    return true;
  }
  isNight(): boolean { return this.night; }

  // ---- tables of values, words, saved games, panels (src/game/kit)
  cell(table: string, row: string, column: string): never { return cell(table, row, column) as never; }
  hasRow(table: string, row: string): boolean { return hasRow(table, row); }
  rows(table: string): number { return rowCount(table); }
  rowAt(table: string, k: number): string { return rowAt(table, k); }
  say(v: number, places: number): string { return v.toFixed(Math.max(0, Math.min(6, Math.round(places)))); }
  save(slot: string): void { this.post({ type: 'kit', op: 'ask', what: 'save', slot }); }
  load(slot: string): void { this.post({ type: 'kit', op: 'ask', what: 'load', slot }); }
  screen(screen: string, show: boolean): void { this.post({ type: 'kit', op: 'screen', screen, show }); }
  /** (sent when it changes: a graph may say it every step) */
  screenSet(screen: string, name: string, value: string | number): void {
    const k = `${screen}.${name}`;
    if (this.told.get(k) === value) return;
    this.told.set(k, value);
    this.post({ type: 'kit', op: 'screenSet', screen, name, value });
  }
  private readonly told = new Map<string, string | number>();
  /** what a panel said or asked last, and in which row of its list */
  private word = ''; private wordRow = '';
  heard(text: string, row: string): void { this.word = text; this.wordRow = row; }
  panelWord(row: boolean): string { return row ? this.wordRow : this.word; }
  answer(id: number, yes: boolean, words: string): void { this.post({ type: 'kit', op: 'answer', id, yes, words }); }
  /** the lists the graphs made for the panels: changed here, sent once when the graph is done with them */
  private readonly lists = new Map<string, { rows: Row[]; due: boolean }>();
  private listOf(screen: string, name: string): Row[] {
    const k = `${screen}.${name}`; let l = this.lists.get(k); if (!l) this.lists.set(k, (l = { rows: [], due: false }));
    if (!l.due) { l.due = true; const at = l; queueMicrotask(() => { at.due = false; this.post({ type: 'kit', op: 'screenList', screen, name, rows: at.rows }); }); }
    return l.rows;
  }
  /** the rows of a table whose `column` is `is` (none named: all) */
  listTable(screen: string, name: string, table: string, column: string, is: string): void {
    const l = this.listOf(screen, name); l.length = 0;
    for (const r of tableOf(table)?.rows ?? []) if (!column || String(r.cells[column] ?? '') === is) l.push({ id: r.id, ...r.cells });
  }
  listSet(screen: string, name: string, row: string, column: string, value: string | number): void { const l = this.listOf(screen, name); let r = l.find((x) => x.id === row); if (!r) l.push((r = { id: row })); r[column] = value; }
  /** one row, or with none named all of them */
  listDrop(screen: string, name: string, row: string): void { const l = this.listOf(screen, name); if (!row) { l.length = 0; return; } const i = l.findIndex((x) => x.id === row); if (i >= 0) l.splice(i, 1); }

  // ---- a graph watched (only the editor's build of the graphs calls these)
  watcher: Watcher | null = null;
  at(graph: string, node: string): void { this.watcher?.at(graph, node); }
  see<T>(graph: string, pin: string, v: T): T { this.watcher?.see(graph, pin, v); return v; }

  // ---- the page
  shake(strength: number): void { this.post({ type: 'cameraShake', strength }); }
  message(text: string, seconds: number): void { this.post({ type: 'hud', text, seconds }); }
  sound(name: string, at: V3, volume: number): void { this.post({ type: 'sound', sound: name, x: at.x, y: at.y, z: at.z, volume }); }
  print(label: string, value: number): void { if (this.dev) console.log(`[graph] ${label}`, value); }

  // ---- time
  /** `fn` once `seconds` from now (a delay's continuation); quietly dropped when every timer is taken */
  after(seconds: number, fn: (c: Ctx) => void): void {
    for (let i = 0; i < TIMERS; i++) if (!this.fns[i]) { this.fns[i] = fn; this.due[i] = this.time + seconds; return; }
  }
  /** the timers that are due */
  run(): void {
    for (let i = 0; i < TIMERS; i++) {
      const f = this.fns[i];
      if (f && this.due[i] <= this.time) { this.fns[i] = null; f(this); }
    }
  }
}

/** the graphs' handlers by event and key, and the events dispatched to them */
export class Graphs {
  private readonly table = new Map<string, ((c: Ctx, ...a: number[]) => void)[]>();
  private readonly every: { period: number; acc: number; fns: ((c: Ctx) => void)[] }[] = [];
  readonly ids: string[];

  constructor(readonly ctx: Ctx, readonly modules: readonly GraphModule[]) {
    this.ids = modules.map((m) => m.id);
    for (const m of modules) {
      for (const [ev, key, fn] of m.on) {
        if (ev === 'every') {
          const period = Math.max(1 / 120, Number(key) || 1);
          let e = this.every.find((x) => x.period === period);
          if (!e) { e = { period, acc: 0, fns: [] }; this.every.push(e); }
          e.fns.push(fn);
          continue;
        }
        const k = `${ev}|${key}`;
        const l = this.table.get(k) ?? [];
        l.push(fn);
        this.table.set(k, l);
      }
    }
  }

  has(ev: string, key = ''): boolean { return this.table.has(`${ev}|${key}`); }

  fire(ev: string, key = '', a0 = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0, a5 = 0, a6 = 0): void {
    const l = this.table.get(`${ev}|${key}`);
    if (!l) return;
    for (let i = 0; i < l.length; i++) l[i](this.ctx, a0, a1, a2, a3, a4, a5, a6);
  }

  /** a step's worth of the clock: tick, the "every" handlers that are due, the timers */
  step(dt: number): void {
    const c = this.ctx;
    c.time += dt;
    c.dt = dt;
    this.fire('tick', '', dt);
    for (const e of this.every) {
      e.acc += dt;
      if (e.acc >= e.period) { e.acc -= e.period; for (const f of e.fns) f(c); }
    }
    c.run();
  }
}
