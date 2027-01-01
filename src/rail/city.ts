// The city's railway in the game and the world editor (Kobina, 30 Dec 2026: "station is good, put it into the game and world editor"): the two trains on their timetable
// as the Pesa Link built in the playground (src/rail/pesa.ts), the document of what the editor puts on the city's lines and draws of its own (src/rail/book.ts, world.json
// `rail`), its stations and what stands beside the track, and a train taken from its timetable and driven. The playground runs the same modules on a line of its own.
//
// Cost (Quality.trains, trainLevels, trainDesk, trainSaloon, railSide, station): the routes and the document read after the city is flyable; the train's models fetched when one is first
// within reach and 1.5 km more, a station's when it is. A frame with no train in reach: two lookups in the timetable and two distances. Else what each module says.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { fetchJson } from '../data/manifest';
import type { Lighting } from '../render/lighting';
import type { LocalLights } from '../render/lights';
import type { SharedUniforms } from '../render/materials';
import type { Vegetation } from '../render/vegetation';
import initTrain, { Driving, RailWay, rider_places } from '../wasm/train/accra_train.js';
import { RailBook, type SavedRail } from './book';
import { SEEN, TrainOutside } from './trainView';
import { CabHands, CTL, OUT } from './cab';
import { Crossings, type CrossingFile, type RailMade } from './crossings';
import { RailLaid, TOP } from './laid';
import { DOOR, PesaLink, type PesaState } from './pesa';
import { PesaDesk, floats, useTrain } from './pesaDesk';
import { PesaLamps } from './pesaLamps';
import { PesaOff } from './pesaOff';
import { PesaSaloon, saloonReach } from './pesaSaloon';
import { RailSide } from './side';
import type { Station } from './station';
import { Stations, type Board } from './stations';
import { StationSounds } from './stationSounds';
import type { Due } from './stationSigns';
import { BOGIE, NOSE, timetable, type RouteFile, type Timetable } from './timetable';

/** the railway as world.json keeps it: the document, and what the workers read of it */
export interface SavedCityRail extends SavedRail { made?: RailMade }
export interface CityRailOptions {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; q: Quality; shared: SharedUniforms; root: string; from: readonly [number, number]; chunk: number;
  /** the ground as it is drawn */ ground(x: number, y: number): number; /** the highest roof or deck by a place (-Infinity: none), where the page knows them */ tops?(x: number, y: number): number;
  roadMat: THREE.Material; marks: THREE.Material | null; lights: LocalLights | null; lighting: Lighting | null; sun(): THREE.Vector3; plants(): Promise<Vegetation | null>; night(): number; /** the city's hour of the day (0 to 24) */ hour(): number; canvas: HTMLCanvasElement; sound: boolean;
  /** the document has changed: its new form, for the modelled track */
  changed?(made: RailMade): void;
}
/** one of the two on the timetable */
interface Train { line: string; way: RailWay; gauge: number; /** its line has heights of its own (RailWay.rise) */ up: boolean; q: PesaState; v: number; mid: THREE.Vector3; d: number; ends: [string, string] }
const HELP = 7 & ~4 | 32, title = (t: string): string => t.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
const OFF = ['', 'Too fast for the bend: it has gone over', 'It ran off the end of the rails', 'It went through the buffers', 'It ran off where the rails are taken up', 'Off the rails', 'A heavy lorry on the crossing took it off the rails'];

export class CityRail {
  readonly book: RailBook; readonly laid: RailLaid; trains: Train[] = []; times!: Timetable; made: RailMade | null = null;
  readonly side: RailSide | null; readonly stations: Stations; pesa: PesaLink | null = null; private pesaIn: Promise<void> | null = null;
  private file: CrossingFile | null = null; private stale = false; private staleAt = 0; /** the editor's: told what the workers read of it, once a change has settled (a drag writes it many times a second) */ edited: ((made: RailMade) => void) | null = null; private eye = new THREE.Vector3(1e9, 0, 0); private lookT = 0; private t = 0;
  private readonly near: PesaState[] = []; private readonly of: Train[] = []; private readonly p = new Float64Array(5); private lineOfDesk = '';
  /** the train driven (its number), its driving, and what is felt of it */
  driven = -1; drive: Driving | null = null; hands: CabHands | null = null; off: PesaOff | null = null; private block: Float32Array = new Float32Array(40); private lastOff = 0; private leftAt = 0; private sounds: import('./pesaSounds').PesaSounds | null = null; private mixer: import('../sound/mixer').SoundMixer | null = null;
  private readonly m = new THREE.Matrix4(); private readonly n = new THREE.Matrix4(); private readonly before = new THREE.Vector3(); private wayOf: ReturnType<RailLaid['drive']> | null = null;
  /** what to tell the player (none: '') */
  said = ''; private saidTill = 0;
  /** the train driven or ridden in, from outside (the camera key) */ readonly outside: TrainOutside;
  constructor(private readonly o: CityRailOptions) {
    this.outside = new TrainOutside(o.canvas, (x, y) => Math.max(o.ground(x, y), o.tops?.(x, y) ?? -Infinity));
    this.book = new RailBook({ changed: () => { this.stale = true; this.staleAt = performance.now(); }, onto: (l, p) => this.laid.onto(l, p) }); this.laid = new RailLaid(this.book); const { q, scene, shared } = o;
    this.side = q.railSide[1] > 0 ? new RailSide(scene, shared, o.roadMat, q.texAniso, { near: q.railSide[0], far: q.railSide[1] }) : null;
    this.stations = new Stations({ scene, renderer: o.renderer, q, shared, ground: o.ground, told: () => {}, night: o.night, marks: () => o.marks, lights: o.lights, plants: o.plants, board: (_st, line, s) => this.board(line, s) }, this.book, () => this.laid, o.sound ? new StationSounds() : null);
  }
  static async open(o: CityRailOptions, saved: SavedCityRail | undefined): Promise<CityRail> {
    const [routes, file] = await Promise.all([fetchJson<RouteFile>('rail/routes.json'), o.q.railCrossings > 0 ? Crossings.file(`${o.root}rail/crossings.json`) : null, initTrain().then((w) => useTrain(w.memory))]);
    const r = new CityRail(o); r.begin(routes, file, saved); return r;
  }
  private begin(routes: RouteFile, file: CrossingFile | null, saved: SavedCityRail | undefined): void {
    this.file = file; const { laid } = this;
    for (const r of routes.routes) {
      const line = `city-${r.id}`, way = RailWay.along(r.x0, r.y0, Int32Array.from(r.dx), Int32Array.from(r.dy), 0.1, routes.step); laid.city.set(line, way); laid.routes.push(line);
      const up = r.up.length > 0; if (up) way.rise(routes.step, r.n, Uint32Array.from(r.up.flatMap(([i, cm]) => [i, cm.length])), Int32Array.from(r.up.flatMap(([, cm]) => cm)));
      this.trains.push({ line, way, gauge: r.gauge, up, v: 0, mid: new THREE.Vector3(), d: Infinity, ends: [r.stations[0][0], r.stations[r.stations.length - 1][0]], q: this.standing(r.gauge) });
    }
    const ends = (w: RailWay): [number, number][] => [[...laid.city].find(([, v]) => v === w)![0]].flatMap((id) => [0, w.length()].map((s) => { const a = laid.at(id, s); return [a[0], a[1]] as [number, number]; }));
    this.book.city(routes.routes.map((r, k) => ({ id: laid.routes[k], name: r.name, kind: r.gauge === 1435 ? 'new' : 'old', pts: ends(this.trains[k].way), top_kmh: r.gauge === 1435 ? 100 : 50 })),
      (file?.crossings ?? []).flatMap((c, n) => (c.route && laid.routes[c.route[0]] ? [laid.cityCrossing(c, n, laid.routes[c.route[0]])] : [])),
      routes.routes.flatMap((r, k) => r.stations.map(([name, s], n) => { const a = laid.at(laid.routes[k], s); return { id: `city-stop${k}-${n}`, what: 'stop', name, text: name.toUpperCase(), line: laid.routes[k], at: [+a[0].toFixed(2), +a[1].toFixed(2)] as [number, number] }; })));
    this.book.load(saved ?? { version: 1, lines: [] }); this.made = saved?.made ?? null; this.routesFile = routes; this.times = timetable(routes, this.made); this.drawnTrains(); this.stale = false; this.stand();
  }
  private routesFile!: RouteFile;
  /** the trains on the lines the editor drew, after the city's own two (Kobina, 30 Dec 2026: "Trains don't run on lines you draw. fix it"): a line's keeps its own state while the
   *  line is as it was */
  private drawnTrains(): void {
    const own = this.laid.routes.length, had = new Map(this.trains.slice(own).map((t) => [t.line, t])); this.trains.length = own;
    for (const r of this.made?.trains ?? []) {
      const way = this.laid.way(r.line); if (!way) continue; const w = had.get(r.line), st = this.laid.stops(r.line), name = this.book.lines.find((l) => l.id === r.line)?.name ?? '';
      const ends: [string, string] = [st[0]?.name ?? name, st.length > 1 ? st[st.length - 1].name : name];
      this.trains.push(w && w.way === way && w.gauge === r.g ? Object.assign(w, { ends }) : { line: r.line, way, gauge: r.g, up: false, v: 0, mid: new THREE.Vector3(), d: Infinity, ends, q: this.standing(r.g) });
      if (w && w.way !== way) w.way.free();
    }
    this.laid.held.clear(); for (const t of this.trains.slice(own)) this.laid.held.add(t.way);
  }
  private standing(gauge: number): PesaState { return { s: 0, way: 1, doors: new Float32Array(16), lamps: true, saloon: true, cab: 0, ...(gauge === 1435 ? {} : { gauge: gauge / 1000 }) }; }
  /** the timetable as the document now is. The train being driven keeps its driver while its line is the one it was; else it is let go of first */
  private retime(): void {
    const t = this.driven >= 0 ? this.trains[this.driven] : null, on = this.trains[this.aboard]; this.drawnTrains(); this.aboard = on ? this.trains.indexOf(on) : -1; const i = t ? this.trains.indexOf(t) : -1;
    if (t && i < 0) { this.trains.push(t); this.driven = this.trains.length - 1; this.free(); this.trains.pop(); }
    this.times.free(); this.times = timetable(this.routesFile, this.made); if (i >= 0) { this.driven = i; this.times.hold(i, t!.q.s, t!.v); this.held?.(i, t!.q.s, t!.v); }
  }
  /** what stands on the lines, as the document now is */
  private stand(): void { this.side?.build(this.book, this.laid, this.o.ground, this.driven >= 0 ? this.trains[this.driven].line : ''); this.stations.build(this.eye); this.lineOfDesk = ''; }
  /** the document put in place of the one it has (the editor's undo, a file read again) */
  load(saved: SavedCityRail | undefined): void { this.book.load(saved ?? { version: 1, lines: [] }); }
  /** the document for world.json, or nothing where there is nothing of the editor's */
  save(): SavedCityRail | null { const d = this.book.save(); if (!d.lines.length && !d.crossings && !d.things && !d.city) return null; return { ...d, made: this.lay() }; }
  /** as the workers take it: where the trains stop, too */
  private lay(): RailMade { const m = this.laid.asMade(this.o.from, this.o.chunk, this.file), stops = this.laid.routes.map((l) => this.laid.stops(l).map((s) => +s.s.toFixed(1))); return { ...m, stops: stops.map((s) => (s.length > 1 ? s : null)) }; }

  /** the rails' top `s` m along a train's line */
  private top(t: Train, s: number, out: THREE.Vector3): THREE.Vector3 {
    this.laid.atInto(t.way, s, this.p); const x = this.p[0], y = this.p[1], z = this.p[4];
    return out.set(x, (z === z ? z : this.o.ground(x, y)) + TOP, -y);
  }
  /** (below 0: the one asked about by itself, not one of the frame's) */ private mine!: Train;
  private readonly railAt = (k: number, s: number, out: THREE.Vector3): THREE.Vector3 => this.top(k < 0 ? this.mine : this.of[k], s, out);
  /** the train's models, its desk and its saloon: fetched the first time one comes near */
  private fetch(): Promise<void> {
    return (this.pesaIn ??= (async () => {
      const { q, scene, shared, renderer, lights, lighting } = this.o, t = this.trains[1] ?? this.trains[0], w = this.laid.drive(t.line, 0, this.o.ground), names = w.names.length > 1 ? w.names : t.ends.map((e) => e.toUpperCase());
      const p = new PesaLink(scene, shared, q.trainLevels, 2, q.texAniso); if (q.trainDesk[1] > 0) p.desk = new PesaDesk(scene, shared, renderer, [q.trainDesk[0], q.trainDesk[1]], q.trainDesk[2], q.texAniso, { ...w, names, due: new Float32Array(names.length) });
      if (q.trainSaloon[0] > 0) p.saloon = new PesaSaloon(scene, shared, renderer, saloonReach(q), q.texAniso, names); if (lights) p.lamps = new PesaLamps(lights);
      await p.load(lighting?.probe ? (m) => lighting.probe!.addTarget(m) : undefined); this.pesa = p;
    })().catch((e: unknown) => { console.error('trains', e); }));
  }
  /** the cab and the saloon say the stops of the line the nearest train is on */
  private words(t: Train): void {
    if (this.lineOfDesk === t.line || !this.pesa?.ready) return; this.lineOfDesk = t.line; const w = this.laid.drive(t.line, 0, this.o.ground); if (w.names.length < 2) return;
    this.pesa.desk?.stops({ ...w, due: this.driven >= 0 && this.drive ? this.drive.plan(t.q.cab ?? 0, 27030, 13.9, 45) : new Float32Array(w.names.length) }); this.pesa.saloon?.stops(w.names);
  }

  /** a frame: `now` the trains' clock (ms) */
  update(now: number, camera: THREE.PerspectiveCamera, dt: number): void {
    const t = this.t = now / 1000, eye = camera.position, { q } = this.o, reach = Math.min(q.trains, q.trainLevels[3]); this.near.length = this.of.length = 0;
    if ((this.lookT -= dt) <= 0 || (this.stale && (!this.edited || performance.now() - this.staleAt > 180))) {
      this.lookT = 0.5; const far = this.eye.distanceToSquared(eye) > 200 * 200; if (far) this.eye.copy(eye);
      if (this.stale) { this.stale = false; this.made = this.lay(); this.retime(); this.stand(); this.o.changed?.(this.made); this.edited?.(this.made); } else if (far) this.stations.build(eye);
      // (a train left standing goes back to its timetable once nobody is by it)
      if (this.driven >= 0 && !this.hands && this.leftAt && this.trains[this.driven].d > 1200) this.free();
    }
    for (let i = 0; i < this.trains.length; i++) {
      const r = this.trains[i], s = r.q; if (i === this.driven) this.driving(r, dt, camera); else {
        const at = this.times.place(i, t), step = at - s.s; r.v = dt > 0 && Math.abs(step) < 50 * dt + 1 ? step / dt : 0; s.s = at; s.way = this.times.way(i, t) as 1 | -1; s.cab = s.way > 0 ? 0 : 1;
        // (the doors on the platform's side open at a stop: a car's own left is the other's right)
        const open = this.times.doors(i, t), right = open > 0 ? this.platformOn(r) : 0; if (open > 0 || s.doors[0] + s.doors[1] + s.doors[8] + s.doors[9] > 0) for (let c = 0; c < 2; c++) { const g = c ? 1 - right : right; for (let sd = 0; sd < 2; sd++) { const o = sd === g ? open : 0; s.doors[c * 8 + (sd ? DOOR.right : DOOR.left)] = o; s.doors[c * 8 + (sd ? DOOR.lampR : DOOR.lampL)] = o > 0 ? 1 : 0; } }
      }
      if (s.off) r.mid.set(s.off[12], s.off[13], s.off[14]); else this.top(r, s.s, r.mid); r.d = r.mid.distanceTo(eye);
      this.side?.train(r.line, s.off ? null : s.s, r.v);
      if (reach > 0 && r.d < reach + 1500 && !this.pesaIn) void this.fetch();
      if (r.d < reach + NOSE) { this.near.push(s); this.of.push(r); }
    }
    if (this.pesa?.ready) { let a: Train | null = null; for (const r of this.of) if (!a || r.d < a.d) a = r; if (a && a.d < 60) this.words(this.driven >= 0 ? this.trains[this.driven] : a); this.pesa.update(this.near, this.railAt, camera); }
    this.side?.update(eye, dt); this.stations.frame(camera, dt);
    if (this.said && performance.now() > this.saidTill) this.said = '';
  }
  /** which side the platform is at the stop it stands at: 1 right going up the line, 0 left */
  private side1 = new Map<string, number>();
  private platformOn(r: Train): number { const key = `${r.line}|${Math.round(r.q.s)}`; let v = this.side1.get(key); if (v === undefined || this.stale) { v = 1; let best = 150; for (const t of this.book.things) if (t.line === r.line && !t.hidden && (t.what === 'station' || t.what === 'platform')) { const d = Math.abs(this.laid.near(t.line, t.at)![0] - r.q.s); if (d < best) { best = d; v = t.side === 'right' ? 1 : 0; } } if (this.side1.size > 64) this.side1.clear(); this.side1.set(key, v); } return v; }

  /** What the trains' clock stands at in the city's day (s): put to the sun's hour whenever that is moved, and running on from there */
  private hourAt = -1; private dayAt = 0; private day(): number { const h = this.o.hour(); if (Math.abs(h - this.hourAt) > 1e-3) { this.hourAt = h; this.dayAt = h * 3600 - this.t + 86400; } return this.dayAt; }
  /** what a station's boards say: the calls to come, from the timetable */
  private board(line: string, s: number): Board | null {
    const i = this.trains.findIndex((r) => r.line === line), r = this.trains[i]; if (!r) return null; const st = this.laid.stops(line); if (st.length < 2) return null;
    const DAY = this.day(), c = this.times.calls(i, s, this.t, 4), due: Due[] = [], a = st[0].s, b = st[st.length - 1].s;
    for (let k = 0; k < c.length; k += 3) due.push({ at: DAY + c[k], to: title(c[k + 2] > 0 ? st[st.length - 1].name : st[0].name), status: c[k] <= this.t ? 'At the platform' : 'On time', now: c[k] <= this.t });
    return { clock: DAY + this.t, due, trains: [Math.max(0, Math.min(1, (r.q.s - a) / (b - a || 1)))], near: r.mid };
  }

  // ---------------------------------------------------------------- driven
  /** the train to be got into from here: its doors or its cab within `r` m */
  within(eye: THREE.Vector3, r = 9): number { let best = -1, d = r; for (let i = 0; i < this.trains.length; i++) { const t = this.trains[i]; if (t.d > NOSE + r || !this.pesa?.ready || !this.pesa.desk) continue; for (let k = -1; k <= 1; k += 0.25) { this.top(t, t.q.s + k * (BOGIE + 3), this.before); const g = Math.hypot(this.before.x - eye.x, this.before.z - eye.z); if (g < d && Math.abs(this.before.y - eye.y) < 8) { d = g; best = i; } } } return best; }
  // ---------------------------------------------------------------- solid to the game, and with passengers
  /** the train the player is on, at its desk or on a seat (-1: none) */
  aboard = -1; private solidT = 0; private solidN = 0; private solidWas = '';
  /** a car of a train as it stands now (three's matrix), or null while its model is not in */
  carOf(i: number, car: 0 | 1, out: THREE.Matrix4): THREE.Matrix4 | null { const t = this.trains[i]; if (!t || !this.pesa?.ready) return null; this.mine = t; return this.pesa.carAt(t.q, car, this.railAt, -1, out); }
  /** the trains near the eye as the game's physics takes them (accra-phys train.rs TRAIN_REC) and the one the player is on, twenty times a second while one moves; null: as last told */
  solid(now = false): { r: Float64Array; aboard: number } | null {
    if (!now && performance.now() < this.solidT) return null; const l: number[] = []; for (let i = 0; i < this.trains.length && l.length < 4; i++) if (i === this.aboard || this.trains[i].d < 260) l.push(i);
    if (!l.length && !this.solidN) return null; this.solidT = performance.now() + 50; let moves = now; for (const i of l) if (this.trains[i].v !== 0 || this.trains[i].q.off) moves = true;
    const key = `${this.aboard}|${l.map((i) => `${i}:${this.trains[i].q.s.toFixed(2)}`)}`; if (!moves && key === this.solidWas) return null; const r = new Float64Array(l.length * 34);
    for (let k = 0; k < l.length; k++) { const t = this.trains[l[k]]; for (const c of [0, 1] as const) { if (!this.carOf(l[k], c, this.m)) return null; r.set(this.m.elements, k * 34 + c * 16); } r[k * 34 + 32] = t.v; r[k * 34 + 33] = l[k]; }
    this.solidWas = key; this.solidN = l.length; return { r, aboard: this.aboard };
  }
  /** Train `i` ran into a vehicle of `kg` that it met at `met` m/s (the game's physics says). Kobina, 30 Dec 2026: "yes, heavy lorries only": a lorry or a bus takes it off its rails, whoever
   *  drives it; one on its timetable shrugs the rest off */
  struck(i: number, kg: number, met: number): void {
    if (i !== this.driven) { if (!Driving.throws(kg, met) || (this.driven >= 0 && this.hands) || !this.hold(i)) return; this.leftAt = performance.now(); void this.off!.load(); }
    this.drive?.struck(kg, met);
  }
  /** a point of a train's car in the scene: x to its nose from the joint, y up, z to its right */
  private readonly door = new THREE.Vector3(); private doorOf(i: number, k: number): boolean { const c = (k >> 1) as 0 | 1, sd = k & 1; if (!(this.trains[i].q.doors[c * 8 + (sd ? DOOR.right : DOOR.left)] > 0.6) || !this.carOf(i, c, this.m)) return false; this.door.set(9.4, 1.0, sd ? 1.5 : -1.5).applyMatrix4(this.m); return true; }
  private standsOpen(i: number): boolean { const t = this.trains[i]; return !!t && Math.abs(t.v) < 0.1 && !t.q.off; }
  /** the train whose open door somebody is at (-1: none) */
  doorBy(p: THREE.Vector3): number { for (let i = 0; i < this.trains.length; i++) { if (this.trains[i].d > 40 || !this.standsOpen(i)) continue; for (let k = 0; k < 4; k++) if (this.doorOf(i, k) && Math.hypot(this.door.x - p.x, this.door.z - p.z) < 1.7 && Math.abs(this.door.y - p.y) < 2) return i; } return -1; }
  /** the place outside an open door of train `i`, into `out`, the way out of it, and the stop's name; null while none is open */
  doorOut(i: number, out: THREE.Vector3): { heading: number; name: string } | null { if (!this.standsOpen(i)) return null; for (let k = 0; k < 4; k++) if (this.doorOf(i, k)) { const e = this.m.elements, w = k & 1 ? 1 : -1; out.copy(this.door); out.x += e[8] * w * 1.1; out.z += e[10] * w * 1.1; out.y += 0.35; const t = this.trains[i], st = this.laid.stops(t.line).find((q) => Math.abs(q.s - t.q.s) < 60); return { heading: Math.atan2(e[8] * w, -e[10] * w), name: st?.name ?? '' }; } return null; }
  /** the stop train `i` comes to next */
  nextStop(i: number): string { const t = this.trains[i], l = this.laid.stops(t.line), way = Math.sign(t.v); let b = '', d = Infinity; for (const q of l) { const g = (q.s - t.q.s) * way; if (g > 0 && g < d) { d = g; b = q.name; } } return b; }
  /** taken from its timetable by the driver, where it is and as fast as it goes */
  async take(i: number): Promise<boolean> {
    const t = this.trains[i], P = this.pesa; if (!t || !P?.ready || !P.desk) return false; if (!this.hold(i)) return false;
    this.leftAt = 0; this.words(t); this.hands = new CabHands(this.o.canvas, P.desk, this.drive!, (s) => this.say(s, 2.5), (w) => { if (w === 'seat') this.nextView(); else if (w === 'rerail') this.rerail(); else this.ends(); }); this.outside.to(0); this.hands.sit(true);
    await this.hear(t); return true;
  }
  private async hear(t: Train): Promise<void> {
    if (!this.o.sound || this.o.q.engineVoices <= 0 || this.sounds) return; const [S, M] = await Promise.all([import('./pesaSounds'), import('../sound/mixer')]); this.sounds = new S.PesaSounds(); this.mixer = new M.SoundMixer(this.o.q.engineVoices, this.o.q.engineReach, Math.max(8, this.o.q.sfxVoices)); this.mixer.attach(this.sounds, true); this.sounds.rails(t.gauge === 1435 ? 0 : 18.3);
  }
  /** off its timetable, moving by its own driving from here on: with a driver (`take`), or struck and with none */
  private hold(i: number): boolean {
    const t = this.trains[i]; if (!t || !this.pesa?.ready) return false; if (this.driven >= 0 && this.driven !== i) this.free();
    if (this.driven !== i || !this.drive) {
      this.drive ??= new Driving(); this.driven = i; const d = this.drive, w = this.wayOf = this.laid.drive(t.line, 0, this.o.ground), q = t.q;
      if (t.up) for (let k = 0; k < w.z.length; k++) w.z[k] = this.top(t, k * w.step, this.before).y - TOP;
      d.set_line(w.s0, w.step, w.z, w.bend, w.limit, w.at, new Float32Array(w.at.length)); d.set_rails(w.gauge, w.gaps, w.buffers[0], w.buffers[1]); d.set_due(d.plan(q.cab ?? 0, 27030, 13.9, 45));
      const v = t.v; d.stand(q.s, q.cab ?? 0); d.ready(); d.set(CTL.power, v ? 0 : -1); d.set(CTL.head, 1); d.clock((this.day() + this.t) % 86400); d.help(HELP); d.roll(v); this.lineOfDesk = '';
      this.off ??= new PesaOff(this.o.scene, { ground: (x, y) => this.o.ground(x, y), lines: (x, y, r) => this.laid.bedsBy(x, y, r, this.o.ground), blocks: (x, y, r) => this.laid.blocksBy(x, y, r, this.o.ground) }, () => this.o.sun(), { marks: this.o.q.tyreMarks, puffs: this.o.q.tyreSmoke });
    }
    return true;
  }
  /** The two trains nearest, for the street's people who board and ride them (wasm/accra-sim board.rs TRAIN_F each: its number, its doors, whether they stay open six seconds yet (1) and it is at the end of its line (2), its speed, its cars'
   *  places): a train keeps its place in the list while it is near */
  places(): Float32Array { return rider_places(); }
  readonly carried = new Float32Array(78).fill(-1); private readonly slots = [-1, -1]; private readonly carM = new THREE.Matrix4();
  fillAboard(reach: number): void {
    const a = this.carried, S = this.slots; for (let k = 0; k < 2; k++) if (S[k] >= 0 && (this.trains[S[k]]?.d ?? 1e9) > reach + 60) S[k] = -1;
    for (let i = 0; i < this.trains.length; i++) if (this.trains[i].d < reach && !S.includes(i)) { const k = S.indexOf(-1); if (k >= 0) S[k] = i; }
    for (let k = 0; k < 2; k++) {
      const o = k * 39, i = S[k], r = this.trains[i]; if (!r || !this.pesa?.ready) { a[o] = -1; continue; }
      const d = r.q.doors; a[o] = i; for (let c = 0; c < 2; c++) { a[o + 1 + c * 2] = d[c * 8 + DOOR.left]; a[o + 2 + c * 2] = d[c * 8 + DOOR.right]; this.carOf(i, c as 0 | 1, this.carM); a.set(this.carM.elements, o + 7 + c * 16); }
      const l = this.laid.stops(r.line), end = l.length > 0 && Math.min(Math.abs(r.q.s - l[0].s), Math.abs(r.q.s - l[l.length - 1].s)) < 40;
      a[o + 5] = (i === this.driven || this.times.doors(i, this.t + 6) > 0.9 ? 1 : 0) + (end ? 2 : 0); a[o + 6] = r.v;
    }
  }
  /** a car of a train of that list, where it is drawn now */
  aboardCar(k: number, car: 0 | 1, out: THREE.Matrix4): boolean {
    const i = this.slots[k]; if (i < 0 || !this.carOf(i, car, out)) return false;
    // (the saloon's lamps on them, as its own walls and seats have it: pesaSaloon.ts `totalEmissiveRadiance`)
    out.elements[3] = this.trains[i].q.saloon ? THREE.MathUtils.lerp(0.4 * (this.pesa?.saloon?.eye.value ?? 1), 0.62, this.o.night()) : 0; return true;
  }
  /** the driven train's heading (deg, clockwise from north) */
  get heading(): number { const t = this.trains[this.driven]; if (!t) return 0; this.laid.atInto(t.way, t.q.s, this.p); return 90 - (this.p[2] * 180) / Math.PI; }
  /** the driver's next view: the desk, from behind, cinematic */
  nextView(): void { const h = this.hands; if (!h) return; this.outside.next(); h.sit(this.outside.mode === 0); if (this.outside.mode) this.say(SEEN[this.outside.mode], 1.5); }
  /** train `i` from outside, for somebody in it; false: it is not there */
  seenFrom(i: number, dt: number, camera: THREE.PerspectiveCamera): boolean { const t = this.trains[i], back = t && (t.v < -0.1 || (Math.abs(t.v) <= 0.1 && t.q.way < 0)); if (!t || !this.carOf(i, back ? 1 : 0, this.m)) return false; this.outside.step(dt, camera, this.m, Math.abs(t.v)); return true; }
  get seated(): boolean { return !!this.hands?.seated; }
  /** the driver gets up and out: the train stands where it is till nobody is near, then goes back to its timetable */
  leave(): void { this.outside.to(0); this.hands?.dispose(); this.hands = null; this.leftAt = performance.now(); if (this.drive && !this.trains[this.driven]?.q.off) this.drive.set(CTL.power, -1); }
  /** back to its timetable */
  free(): void { const t = this.trains[this.driven]; this.hands?.dispose(); this.hands = null; this.off?.back(); if (t) t.q.off = null; this.lastOff = 0; this.driven = -1; this.leftAt = 0; this.times.hold(-1, 0, 0); this.held?.(-1, 0, 0); this.lineOfDesk = ''; }
  /** told where the driven train is, for the streets' crossings (src/npc/life.ts); -1: all on their timetable */
  held: ((i: number, s: number, v: number) => void) | null = null; private heldT = 0;
  say(t: string, s = 4): void { this.said = t; this.saidTill = performance.now() + s * 1000; }
  /** driven from its other end */
  ends(): void { const d = this.drive, t = this.trains[this.driven]; if (!d || !t) return; if (t.q.off) { this.say('It is off the rails: N puts it back on them', 3); return; } if (!d.change_ends()) { this.say('Stop first: ends are changed standing', 3); return; } this.block = floats(d.block_ptr(), 40); t.q.cab = this.block[OUT.cab] as 0 | 1; t.q.way = t.q.cab ? -1 : 1; d.set_due(d.plan(t.q.cab, 27030, 13.9, 45)); this.lineOfDesk = ''; }
  rerail(): void { const t = this.trains[this.driven], d = this.drive; if (!t?.q.off || !d) return; const f = t.q.off, n = this.laid.near(t.line, [f[12], -f[14]])!, s = Math.min(t.way.length() - 23, Math.max(23, n[0])); this.off!.back(); t.q.off = null; d.rerail(); d.shift(s); d.run(0.02); t.q.s = d.place(); this.lastOff = 0; this.say('Back on the rails', 2); }
  private driving(t: Train, dt: number, camera: THREE.PerspectiveCamera): void {
    const d = this.drive!, q = t.q, P = this.pesa!, off = this.off!; this.mine = t; if (q.off) this.before.set(q.off[12], q.off[13], q.off[14]); else this.top(t, q.s, this.before);
    d.run(dt); const b = this.block = floats(d.block_ptr(), 40), c = floats(d.controls_ptr(), 29); if (!off.on && b[OUT.kmh] > 8) void off.load();
    const o = d.off(); if (o && !this.lastOff && off.start(P.carAt(q, 0, this.railAt, -1, this.m), P.carAt(q, 1, this.railAt, -1, this.n), d, this.laid.at(t.line, q.s)[3])) { q.off = off.cars; this.lastOff = o; this.say(OFF[o] ?? 'Off the rails', 5); }
    off.step(dt, d, this.o.night(), camera.position); if (!q.off) q.s = d.place(); t.v = d.velocity(); q.doors.set(floats(d.doors_ptr(), 16)); q.wipe = b[OUT.wiper]; q.lamps = b[OUT.live] > 0.5 && c[CTL.head] > 0; q.high = c[CTL.head] > 1.5; q.saloon = b[OUT.live] > 0.5 && c[CTL.saloon] > 0;
    const seat = P.carAt(q, q.cab ?? 0, this.railAt, -1, this.m);
    // (the keys drive from outside as they do from the seat; the camera is the desk's only in it)
    if (this.hands) { this.hands.update(dt, camera, seat); if (this.outside.mode) this.outside.step(dt, camera, seat, q.cab ? -t.v : t.v); }
    P.desk?.update(b, c, this.hands?.seated ? this.hands.under : -1, dt); if (this.sounds) { camera.updateMatrixWorld(); this.sounds.step(d, P.carAt(q, 0, this.railAt, -1, this.m), P.carAt(q, 1, this.railAt, -1, this.n), camera.matrixWorld, dt); }
    if ((this.heldT -= dt) <= 0) { this.heldT = 0.25; this.times.hold(this.driven, q.s, t.v); this.held?.(this.driven, q.s, t.v); }
  }
  private readonly off1 = new THREE.Vector3();
  /** what the driver is shown (src/rail/cabHud.ts) */
  get told(): { block: Float32Array; hint: string; next: string; power: number; reverse: boolean; running: boolean; off: boolean } | null { const d = this.drive; if (!this.hands || !d) return null; const c = floats(d.controls_ptr(), 29); return { block: floats(d.block_ptr(), 40), hint: this.said || d.hint(), next: this.wayOf?.names[this.block[21]] ?? '', power: c[CTL.power], reverse: c[CTL.reverser] < 0, running: d.engines_on(), off: !!this.trains[this.driven].q.off }; }

  /** where train `i` will be when the camera gets there */
  ahead(i: number, from: THREE.Vector3, wait: (d: number) => number): { x: number; y: number; heading: number } | null {
    const r = this.trains[i]; if (!r) return null; const t = this.t + wait(this.top(r, r.q.s, this.before).distanceTo(from)), s = this.times.place(i, t), a = this.laid.at(r.line, s), way = this.times.way(i, t);
    return { x: a[0], y: a[1], heading: 90 - (a[2] * 180) / Math.PI + (way > 0 ? 0 : 180) + 120 };
  }
  stats(): { route: string; s: number; length: number; x: number; y: number; heading: number }[] { return this.trains.map((r) => { const a = this.laid.at(r.line, r.q.s); return { route: `${r.gauge}`, s: Math.round(r.q.s), length: Math.round(r.way.length()), x: a[0], y: a[1], heading: 90 - (a[2] * 180) / Math.PI }; }); }
}
export type { Station };
