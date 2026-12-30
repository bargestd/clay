// The stations of a railway's document (src/rail/book.ts), each built (src/rail/station.ts) and kept as the document is: its boards told of the trains to come, its
// sounds played. The game (src/rail/city.ts) and the train's playground (src/playground/trainStation.tsx, which walks round one and uses it) both run this.
// Cost: a station out of its reach is a distance compared; its boards are written once a second while it is seen.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { LocalLights } from '../render/lights';
import type { SharedUniforms } from '../render/materials';
import type { Vegetation } from '../render/vegetation';
import type { RailBook } from './book';
import type { RailLaid } from './laid';
import { Station, type StationReach } from './station';
import type { Due } from './stationSigns';
import { StationSounds, TOLD } from './stationSounds';

/** what is seen of a station, by preset (m): `Quality.station` is its `far`, the rest goes with it (what each costs: docs/worklog/train-session.md) */
export const STATION: Record<string, StationReach> = {
  low: { whole: 90, rooms: 45, near: 6, things: 26, far: 700, fit: 0, goods: 1024, plants: true, shelves: false, tiles: 0, first: true }, medium: { whole: 130, rooms: 60, near: 9, things: 38, far: 1100, fit: 1, goods: 2048, plants: true, shelves: false, tiles: 1, first: true },
  high: { whole: 220, rooms: 100, near: 14, things: 60, far: 2200, fit: 2, goods: 4096, plants: true, shelves: false, tiles: 8, first: true }, ultra: { whole: 380, rooms: 160, near: 24, things: 100, far: 4000, fit: 2, goods: 4096, plants: true, shelves: true, tiles: 14, first: true } };
/** what its boards say: the trains' clock (s), those to come, and where each train is along its line (0 to 1) */
export interface Board { clock: number; due: Due[]; trains: number[]; /** where the nearest train is, in the scene */ near: THREE.Vector3 | null }
export interface StationsHost { scene: THREE.Scene; renderer: THREE.WebGLRenderer; q: Quality; shared: SharedUniforms; ground(x: number, y: number): number; told(): void; night(): number; /** the city's road paint */ marks(): THREE.Material | null; lights: LocalLights | null; plants(): Promise<Vegetation | null>; board(st: Station, line: string, s: number): Board | null }

export class Stations {
  stations = new Map<string, { key: string; told: string; line: string; s: number; st: Station }>(); hidden = new Set<string>();
  protected veg: Vegetation | null = null; private boardT = 0;
  /** goes up as they are put up and taken down; what is solid of them, for the game (src/game/game.ts `rail`) */
  version = 0; solid(): Float32Array { const all = [...this.stations.values()].map((s) => s.st.solids()), o = new Float32Array(all.reduce((n, a) => n + a.length, 0)); let k = 0; for (const a of all) { o.set(a, k); k += a.length; } return o; }
  /** the ticket gates of the station the player is by, when one has opened or shut since last asked (null: as they were): solid to the game while shut (stationwork.rs `gates`) */
  private gateWas = -1; gates(): Float64Array | null {
    let st: Station | null = null; if (this.walker) for (const q of this.stations.values()) if (q.st.ready && q.st.root.position.distanceToSquared(this.walker) < 70 * 70) st = q.st;
    if (!st) { if (this.gateWas < 0) return null; this.gateWas = -1; return new Float64Array(0); }
    const now = st.work.shut() + 64 * this.version; if (now === this.gateWas) return null; this.gateWas = now; return st.work.gates(st.at[0], st.at[1], st.at[2], st.at[3]);
  }
  /** who is in the stations within `r` m, for the street's people (src/npc/life.ts setStands), when that has changed: 20 m on, a quarter of an hour on, one put up or taken down */
  private crowdAt = [1e9, 0, -99, -1]; crowd(x: number, y: number, r: number, hour: number): Float32Array | null {
    if (this.host.q.stationPeople <= 0) return null;
    const c = this.crowdAt; if (Math.abs(x - c[0]) < 20 && Math.abs(y - c[1]) < 20 && Math.abs(hour - c[2]) < 0.25 && c[3] === this.version) return null; this.crowdAt = [x, y, hour, this.version];
    if (this.host.q.passengers > 0) this.plans = this.planned(x, y, r, hour);
    const all = [...this.stations.values()].filter((q) => Math.hypot(q.st.at[0] - x, q.st.at[1] - y) < r + 60).slice(0, 4).map((q) => q.st.work.crowd(q.st.at[0], q.st.at[1], q.st.at[2], q.st.at[3], 0x70_0000 + 64 * (Math.round(q.s) & 0x1fff), hour, this.host.q.stationPeople, this.host.q.passengers <= 0)), o = new Float32Array(all.reduce((n, a) => n + a.length, 0)); let k = 0; for (const a of all) { o.set(a, k); k += a.length; } return o;
  }
  /** The same stations for the trains' passengers (wasm/accra-sim board.rs), changed with them: taken once */
  plans: Float32Array | null = null;
  private planned(x: number, y: number, r: number, hour: number): Float32Array { const all = [...this.stations.values()].filter((q) => Math.hypot(q.st.at[0] - x, q.st.at[1] - y) < r + 60).slice(0, 4).map((q) => q.st.work.plan(q.st.at[0], q.st.at[1], q.st.at[2], q.st.at[3], this.keyOf(q.s), hour, 1)), o = new Float32Array(all.reduce((n, a) => n + a.length, 0)); let k = 0; for (const a of all) { o.set(a, k); k += a.length; } return o; }
  private readonly keyOf = (s: number): number => 0x70_0000 + 64 * (Math.round(s) & 0x1fff);
  /** a passenger at a sliding door or a gate: three numbers each, the station's key, which door (-1 and below: a gate's lane), where they stand */
  asked(d: Float32Array): void { for (let i = 0; i < d.length; i += 3) for (const q of this.stations.values()) if (this.keyOf(q.s) === d[i]) { if (d[i + 1] < 0) q.st.work.gate_for(-1 - d[i + 1], d[i + 2]); else q.st.work.slide_for(d[i + 1]); } }
  /** the player on foot, in place of the eye, for the doors and the gates (null: nobody) */
  walker: THREE.Vector3 | null = null;
  constructor(protected readonly host: StationsHost, protected readonly book: RailBook, protected readonly laid: () => RailLaid, readonly sounds: StationSounds | null) {}
  /** one is taken down (null: put up) */
  protected changed(_gone: Station | null): void {}
  /** the document's stations, each built anew only when what it is made of has changed; `eye`: only those near enough to be seen */
  build(eye?: THREE.Vector3): void {
    const seen = new Set<string>(), { q, lights, scene, renderer, shared } = this.host, far = q.station;
    if (far > 0) for (const t of this.book.things) {
      if (t.what !== 'station' || t.hidden) continue; const laid = this.laid(), way = laid.way(t.line), at = way && laid.near(t.line, t.at); if (!at) continue; seen.add(t.id);
      const had = this.stations.get(t.id); if (!had && eye && Math.hypot(t.at[0] - eye.x, t.at[1] + eye.z) > far * 1.15) continue;
      const stops = laid.stops(t.line), names = stops.map((s) => s.name), here = Math.max(0, stops.reduce((b, s, i) => (Math.abs(s.s - at[0]) < Math.abs((stops[b]?.s ?? 1e9) - at[0]) ? i : b), 0)), [x, y, a] = laid.at(t.line, at[0]), told = JSON.stringify([t.text, names, here]), key = JSON.stringify([t.drive_out_m >= 1 && [t.drive_out_m, t.drive_along_m], t.long_m, t.wide_m, t.top_m, t.side, t.off_m, x, y, a]);
      if (had?.key === key) { if (had.told !== told) { had.told = told; had.st.named(t.text, names, here); } continue; }
      lights?.set(`station:${t.id}`, null); this.version++; if (had) { had.st.dispose(); this.changed(had.st); }
      const reach = STATION[q.preset] ?? STATION.high, st = new Station(scene, renderer, shared, { name: t.text, way, s: at[0], long: t.long_m, wide: t.wide_m, side: t.side === 'right' ? 1 : -1, off: t.off_m, top: t.top_m, drive: t.drive_out_m >= 1 ? [t.drive_along_m, t.drive_out_m] : null, ground: this.host.ground, stops: names, here }, far === reach.far ? reach : { ...reach, far }, q.texAniso, q.shadowCascades > 0, this.host.marks());
      st.hidden = this.hidden as never; this.stations.set(t.id, { key, told, line: t.line, s: at[0], st });
      void st.load().then(() => { lights?.set(`station:${t.id}`, st.lights()); this.host.told(); }).catch((e: unknown) => console.error('station', e)); if (this.veg) st.plant(this.veg); this.changed(null);
    }
    for (const [id, { st }] of this.stations) if (!seen.has(id)) { lights?.set(`station:${id}`, null); st.dispose(); this.version++; this.stations.delete(id); this.changed(st); }
    if (this.first && !this.veg) void this.host.plants().then((v) => { if (v && !this.veg) { this.veg = v; for (const { st } of this.stations.values()) st.plant(v); } });
  }
  get first(): Station | null { return [...this.stations.values()][0]?.st ?? null; }
  /** a frame; `inside`: the one walked in, whose doors open to the walker */
  frame(c: THREE.Camera, dt: number, inside: Station | null = null): void {
    if (!this.stations.size) return; this.boardT -= dt; const say = this.boardT <= 0, night = this.host.night(); if (say) this.boardT = 1;
    for (const { st, line, s } of this.stations.values()) {
      const B = say ? this.host.board(st, line, s) : null; if (say) st.lampsAbout = night > 0.05 && B?.near && B.near.distanceToSquared(st.root.position) < 160 * 160 ? 1 : 0;
      const w = this.walker && !inside ? st.local(this.walker.x, -this.walker.z, this.walker.y) : null; st.walked = st === inside || !!w;
      if (w && Math.abs(w[0]) < 60 && w[1] > -4 && w[1] < 50) { st.work.eye(w[0], w[1], w[2]); }
      st.warm(c); st.update(c, dt, night);
      if (st.work.heard()) { const l = st.work.take_heard(), [ex, ey] = st.local(c.position.x, -c.position.z, c.position.y); if (this.sounds) for (let i = 0; i < l.length; i += 3) this.sounds.play(TOLD[l[i]], Math.hypot(l[i + 1] - ex, l[i + 2] - ey)); }
      if (B && B.clock > 0 && st.root.visible) st.board(B.clock, B.due, B.trains);
    }
  }
}
