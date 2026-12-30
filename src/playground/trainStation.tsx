// The station in the train's playground: every `station` of the railway's document built (src/rail/station.ts), walked round and used: tickets, gates, the café, seats, water, the cash machine,
// the train itself. Its world is the page's: what it needs of it is `StationHost`.
import { StationSounds } from '../rail/stationSounds';
import { Stations } from '../rail/stations';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { custom, group, note, row, text, toggle, type Items } from '../editor/ui/panel/items';
import type { RailBook } from '../rail/book';
import type { RailLaid } from '../rail/laid';
import { PARTS, SPOT, type Spot, type Station } from '../rail/station';
import type { Due } from '../rail/stationSigns';
import type { LocalLights } from '../render/lights';
import type { SharedUniforms } from '../render/materials';
import type { Vegetation } from '../render/vegetation';

type V3 = [number, number, number];
export interface StationHost { canvas: HTMLCanvasElement; scene: THREE.Scene; renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; orbit: { enabled: boolean; target: THREE.Vector3; update(): void }; shared: SharedUniforms; q: Quality; ground(x: number, y: number): number; say(t: string, s?: number): void; told(): void; night(): number; /** the city's road paint */ marks(): THREE.Material | null; lights: LocalLights | null; busy(): boolean; plants(): Promise<Vegetation | null>;
  /** the train: where a place in it is, whether it stands with its doors open on a side, how far off a stop it is, its clock, and when it is due at each stop */
  train(): { stopped: boolean; open: [boolean, boolean]; s: number; line: string; clock: number; due(cab: number): Float32Array; cab: number; stops: { name: string; s: number }[]; at(x: number, y: number, z: number): THREE.Vector3 | null } | null }
/** the station's own views: from, to (x along, y from the platform's edge, z from its top), field of view */
export const STATION_VIEWS: Record<string, [V3, V3, number?]> = {
  'The station': [[-19, 51, 1.6], [2, 22, 2.3], 62], 'Its front door': [[3.4, 35, 0.6], [0, 20, 2.0], 60], 'Its hall': [[2.6, 19.2, 1.65], [-1.6, 9, 2.1], 74], 'Its gates': [[1.6, 16.6, 1.65], [-0.6, 11, 1.2], 62], 'The ticket office': [[-1.0, 18.4, 1.6], [-6, 15.6, 1.5], 66], 'Its café': [[0.4, 17.6, 1.6], [8, 17.2, 1.4], 66], 'Its platform': [[-15, 4.8, 1.7], [8, 3.4, 1.9], 66], 'Its platform, from the end': [[52, 3.6, 1.7], [0, 3.6, 2.0], 45], 'From the track': [[-24, -9, 2.2], [2, 8, 2.2], 62],
  'The waiting room': [[6.6, 7.4, 1.65], [13, 11, 1.1], 76], 'The control room': [[-12.7, 12.0, 1.65], [-14.8, 7.0, 1.4], 74], 'The stationmaster\u2019s office': [[-12.8, 14.6, 1.65], [-15.2, 18.6, 1.0], 76], 'The staff room': [[-9.9, 12.0, 1.65], [-10.8, 8.0, 0.9], 78], 'First aid': [[-6.5, 11.6, 1.6], [-8.2, 7.4, 0.9], 76], 'The women\u2019s': [[11.9, 14.4, 1.65], [12.0, 19.4, 1.0], 76], 'The men\u2019s': [[15.0, 14.4, 1.65], [15.2, 19.4, 1.0], 76], 'The accessible toilet': [[14.8, 11.9, 1.6], [15.6, 10.2, 0.8], 80],
  'Its steps and ramp': [[-12, 33, 1.4], [0, 23.5, 0.4], 62], 'Its forecourt': [[24, 44, 5], [-4, 28, 0], 62], 'Its roof': [[-30, 44, 17], [0, 14, 4], 50], 'Under its eaves': [[-14, 24.4, 0.7], [-4, 20, 4.6], 72], 'From straight above': [[0, 14.1, 62], [0, 14, 0], 50], 'The station, far off': [[-130, 170, 34], [0, 14, 2], 40], 'Its back corner': [[-36, 2, 3], [-14, 12, 2.4], 60], 'Its other corner': [[36, 38, 3.4], [12, 18, 2.4], 60] };

/** what the vending machine has on its shelves (tools/train/station.mjs VEND) */
const VEND = [['Water', 3], ['Sobolo', 6], ['Kola', 7], ['Tantriba crisps', 9], ['Kaya gummy bears', 8], ['Bremfa chocolate', 12]] as const;
const SOLD = [['A bottle of water', 3], ['Coffee', 12], ['A doughnut', 8], ['Popcorn', 10]] as const;
export class StationPlay extends Stations {
  walking = false; private readonly me = { x: 2.4, y: 31, z: -1.11, yaw: Math.PI, pitch: 0, bob: 0 }; private readonly keys = new Set<string>(); private fast = false; private st: Station | null = null; seated: Spot | null = null; riding = 0; cash = 50; ticket: string | null = null; menu: { title: string; rows: [string, () => void][] } | null = null;
  private taken = false; private lanes: { lane: number; x: number; y: number }[] = []; private hint = '';
  constructor(private readonly h: StationHost, book: RailBook, laid: () => RailLaid) {
    super({ scene: h.scene, renderer: h.renderer, q: h.q, shared: h.shared, ground: h.ground, told: h.told, night: h.night, marks: h.marks, lights: h.lights, plants: h.plants, board: () => { const T = h.train(); if (!T) return null; const n = T.stops.length, a = T.stops[0]?.s ?? 0, b = T.stops[n - 1]?.s ?? 1; return { clock: n > 1 ? T.clock : 0, due: this.next(), trains: [Math.max(0, Math.min(1, (T.s - a) / (b - a || 1)))], near: T.at(0, 0, 0) }; } }, book, laid,
      new URLSearchParams(location.search).get('mute') === '1' ? null : new StationSounds());
    const field = (e: Event): boolean => !!(e.target as HTMLElement).closest?.('input,select,textarea');
    addEventListener('keydown', (e) => { if (!this.walking || field(e)) return; this.fast = e.shiftKey; this.sounds?.wake(); if (WAYS[e.code]) { this.keys.add(e.code); e.preventDefault(); e.stopImmediatePropagation(); } else if (e.code === 'KeyE' && !e.repeat) { this.use(); e.stopImmediatePropagation(); } else if (e.code === 'Escape') this.menu = null; else if (this.menu && /^Digit[1-9]$/.test(e.code)) { this.menu.rows[+e.code.slice(5) - 1]?.[1](); this.h.told(); e.stopImmediatePropagation(); } }, true);
    addEventListener('keyup', (e) => { this.fast = e.shiftKey; this.keys.delete(e.code); }, true); addEventListener('blur', () => this.keys.clear());
// (a click, not a drag: a door it meets opens or shuts, a gate reads the ticket. Walking, it is the middle of the view once the mouse looks round)
    const c = this.h.canvas; let px = 0, py = 0; c.addEventListener('pointerdown', (e) => { px = e.clientX; py = e.clientY; });
    c.addEventListener('click', (e) => { if (!this.first || Math.hypot(e.clientX - px, e.clientY - py) > 4 || this.h.busy()) return; const held = document.pointerLockElement === c, b = c.getBoundingClientRect(); this.ray.setFromCamera(held ? this.at.set(0, 0) : this.at.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.h.camera); this.click(); if (this.walking && !held) void Promise.resolve(c.requestPointerLock()).catch(() => {}); });
    addEventListener('mousemove', (e) => { if (!this.walking || document.pointerLockElement !== this.h.canvas) return; this.me.yaw -= e.movementX * 0.0023; this.me.pitch = Math.max(-1.4, Math.min(1.4, this.me.pitch - e.movementY * 0.0023)); });
  }
  private readonly ray = new THREE.Raycaster(); private readonly at = new THREE.Vector2();
  private click(): void { for (const { st } of this.stations.values()) { const w = st.press(this.ray.ray, this.walking ? 2.4 : 14); if (w < 0) continue; this.sounds?.wake(); if (w === 4) this.h.say('Somebody is in there', 2); if (w >= 10) this.tap(st, w - 10); return; } }
  /** a card or a ticket laid on a gate's pad: it opens. Flying about there is nobody to pay */
  private tap(s: Station, lane: number): void {
    if (this.walking && !this.ticket && this.me.y > 14) { if (this.cash < 5) { s.gate(lane, false); this.sounds?.play('bell'); this.h.say('Not enough on the card: a trip is \u20b55', 4); return; } this.cash -= 5; this.ticket = s.spec.stops.filter((_, i) => i !== s.spec.here).at(-1) ?? 'the line'; this.h.say(`Card read: \u20b55, you have \u20b5${this.cash}. Go through`, 4); } else if (this.walking) this.h.say('Go through', 2);
    s.gate(lane, true); this.sounds?.play('scan'); this.h.told(); }
  protected override changed(gone: Station | null): void { if (gone && this.st === gone) this.st = null; if (!this.st) { this.st = this.first; if (this.st) this.lanes = lanesOf(this.st); } }
  view(n: string): [V3, V3, number?] | null { const v = STATION_VIEWS[n], s = this.first; return v && s ? [s.world(...v[0]), s.world(...v[1]), v[2]] : null; }
  walk(on: boolean, at?: [number, number, number]): void { if (on && !this.first) return; this.st = this.first; this.walking = on; this.seated = null; this.riding = 0; this.menu = null; this.keys.clear(); this.h.orbit.enabled = !on; if (on) { const m = this.me; [m.x, m.y, m.yaw] = at ?? [2.4, 31, -Math.PI / 2]; m.pitch = 0; this.st!.work.walk(m.x, m.y, 0, 0, 0.24, true); this.h.say('Walking: arrows or W A S D, Shift runs, the mouse looks after a click, a door opens as you walk into it, E or a click uses what is in front', 8); } else { if (document.pointerLockElement) document.exitPointerLock(); const c = this.h.camera, d = c.getWorldDirection(new THREE.Vector3()); this.h.orbit.target.copy(c.position).addScaledVector(d, 6); this.h.orbit.update(); } this.h.told(); }
  /** its name, everywhere it is written; the row in the lists goes by it too */
  rename(id: string, to: string): void { const name = to.trim(); if (!name) return; const w = this.book.set([{ id, text: name.toUpperCase(), name: `${cap(name)} station` }]); if (w.refused.length) this.h.say(w.refused.join(' '), 5); this.h.told(); }
  private pay(n: number, what: string): boolean { if (this.cash < n) { this.h.say(`Not enough: ${what} is \u20b5${n}, you have \u20b5${this.cash}. The cash machine is in the hall`, 5); return false; } this.cash -= n; return true; }
  /** E, or a click on the prompt */
  use(): void {
    const s = this.st, m = this.me, T = this.h.train(); if (!s) return; if (this.menu) { this.menu = null; this.h.told(); return; } if (this.seated) { this.seated = null; return; }
    if (this.riding) { const d = this.platformDoor(); if (d) { this.riding = 0; [m.x, m.y] = d; if (this.ticket) this.ticket = null; this.h.say('Off the train', 2); } else this.h.say(T?.stopped ? 'Its doors are shut on this side' : 'Wait until it stands at a platform with its doors open', 3); return; }
    const fx = Math.cos(m.yaw), fy = Math.sin(m.yaw), d = this.trainDoor(); if (d) { this.riding = d; this.h.say('Aboard. E at a platform, with the doors open, to get off', 5); return; }
    const k = s.work.near(m.x, m.y, fx, fy); if (k < 0) { const r = s.work.door(m.x, m.y, fx, fy); if (r === 3) this.h.say('Somebody is in there', 2); else if (!r) this.h.say('Nothing to use here', 1.5); return; } const p = s.spots[k];
    const list = (title: string, rows: [string, () => void][]): void => { this.menu = { title, rows }; this.h.told(); };
    switch (p.what) {
      case 0: case 1: list(p.what ? 'Ticket window: where to?' : 'Ticket machine: where to?', s.spec.stops.filter((_, i) => i !== s.spec.here).map((t) => [`${cap(t)}, \u20b55`, () => { if (this.pay(5, 'a ticket')) { this.ticket = t; this.menu = null; this.sounds?.play('paid'); this.h.say(`A ticket to ${cap(t)}. The gates let you through`, 4); } }])); break;
      case 2: list('Cash machine', [50, 100, 200].map((n) => [`\u20b5${n}`, () => { this.cash += n; this.menu = null; this.sounds?.play('cash'); this.h.say(`\u20b5${n}: you have \u20b5${this.cash}`, 3); }])); break;
      case 3: list('Mocha Chale', SOLD.map(([w, c]) => [`${w}, \u20b5${c}`, () => { if (this.pay(c, w.toLowerCase())) { this.menu = null; this.sounds?.play('paid'); this.h.say(`${w}. You have \u20b5${this.cash}`, 3); } }])); break;
      case 4: this.seated = p; break; case 5: this.h.say('Cold water', 2); break; case 6: this.h.say(this.next().slice(0, 3).map((d) => `${hm(d.at)} ${d.to}`).join('   '), 6); break; case 7: this.tap(s, p.n); break;
      case 8: list('Komkom vending machine', VEND.map(([w, c]) => [`${w}, \u20b5${c}`, () => { if (this.pay(c, w.toLowerCase())) { this.menu = null; this.sounds?.play('paid'); this.h.say(`${w}. You have \u20b5${this.cash}`, 3); } }])); break; }
  }
  /** beside a train's open door on the platform: which (1 the left side's, 2 the right's), 0 none */
  private trainDoor(): number { const T = this.h.train(), s = this.st!, m = this.me; if (!T?.stopped || m.y > 1.3 || m.y < 0) return 0; for (const sd of [0, 1]) if (T.open[sd]) for (const x of [-9.4, 9.4]) { const p = T.at(x, sd ? 1.5 : -1.5, 2); if (!p) continue; const [a, b] = s.local(p.x, -p.z, p.y); if (Math.abs(a - m.x) < 1.2 && b > -1.2 && b < 1) return sd + 1; } return 0; }
  /** aboard, at this station with a door open towards it: the place on the platform before it */
  private platformDoor(): [number, number] | null { const T = this.h.train(); if (!T?.stopped) return null; for (const { st } of this.stations.values()) for (const sd of [0, 1]) if (T.open[sd]) { const p = T.at(9.4, sd ? 1.5 : -1.5, 2); if (!p) continue; const [a, b] = st.local(p.x, -p.z, p.y); if (Math.abs(a) < st.spec.long / 2 && b > -1.2 && b < 1) { this.st = st; return [a, 0.8]; } } return null; }
  /** the trains to come here: this one's own times, there and back all day */
  next(): Due[] {
    const T = this.h.train(), s = this.first; if (!T || !s || T.stops.length < 2) return []; const out: Due[] = [], n = T.stops.length, here = Math.max(0, T.stops.findIndex((q) => q.name === s.spec.stops[s.spec.here])), due = [T.due(0), T.due(1)], span = (c: number): number => Math.abs(due[c][n - 1] - due[c][0]); let start = 0, cab = T.cab;
    const first = Math.min(due[cab][0], due[cab][n - 1]); for (let k = 0; k < 8 && out.length < 4; k++) { const at = first + start + (Math.abs(due[cab][here] - Math.min(due[cab][0], due[cab][n - 1]))), end = cab ? 0 : n - 1; if (here !== end && at > T.clock - 40) { const now = k === 0 && T.stopped && Math.abs(T.s - T.stops[here].s) < 30; out.push({ at, to: cap(T.stops[end].name), status: now ? 'At the platform' : k === 0 && T.clock > at + 60 ? `${Math.floor((T.clock - at) / 60)} min late` : 'On time', now }); } start += span(cab) + 600; cab = 1 - cab; }
    return out; }
  update(dt: number): void {
    const s = this.st, m = this.me, c = this.h.camera; if (this.walking && s) {
      if (this.riding) { const T = this.h.train(), p = T?.at(7.6, 0.1, 3.05); if (p) { c.position.copy(p); const a = T!.at(12, 0.1, 3.0)!; c.lookAt(a); c.rotateY(this.me.yaw + Math.PI / 2); } }
      else { let f = 0, r = 0; for (const k of this.keys) { r += WAYS[k][0]; f += WAYS[k][1]; } const v = (this.fast ? 4.2 : 1.55) * dt, l = Math.hypot(f, r) || 1, fx = Math.cos(m.yaw), fy = Math.sin(m.yaw);
        if (this.seated && (f || r)) this.seated = null; if (!this.seated) { const q = s.work.walk(m.x, m.y, ((fx * f + fy * r) / l) * v * (f || r ? 1 : 0), ((fy * f - fx * r) / l) * v * (f || r ? 1 : 0), 0.24, true); [m.x, m.y] = q; m.z += (q[2] - m.z) * Math.min(1, dt * 12); if (f || r) m.bob += v; }
        this.lanesFor(s); const p = this.seated, eye = p ? s.world(p.x, p.y, p.z + 1.2) : s.world(m.x, m.y, m.z + 1.66 + 0.018 * Math.sin(m.bob * 7.5)); c.position.set(eye[0], eye[2], -eye[1]); const to = s.world(m.x * (p ? 0 : 1) + (p?.x ?? 0) + fx * Math.cos(m.pitch), (p ? p.y : m.y) + fy * Math.cos(m.pitch), 0), hy = eye[2] + Math.sin(m.pitch); c.lookAt(to[0], hy, -to[1]); this.prompt(s, fx, fy); }
      if (Math.abs(c.fov - 70) > 0.1) { c.fov = 70; c.updateProjectionMatrix(); } c.updateMatrixWorld(); }
    this.frame(c, dt, this.walking && !this.riding ? s : null);
  }
  /** each lane as one comes up to it: with a ticket, or on the way out, it opens; else it shows red */
  private lanesFor(s: Station): void { const m = this.me; for (const g of this.lanes) { if (Math.abs(m.x - g.x) > 0.45 || Math.abs(m.y - g.y) > 1.0 || s.work.lanes() & (1 << g.lane)) continue; const going = Math.sin(m.yaw) < 0; if (m.y < g.y ? !going : going && !!this.ticket) { s.gate(g.lane, true); this.sounds?.play('scan'); } else if (going && m.y > g.y && this.hint !== 'gate') { this.h.say('No ticket. E pays \u20b55 with your card here; the machines and the windows sell them too', 4); this.hint = 'gate'; setTimeout(() => { this.hint = ''; }, 3000); s.gate(g.lane, false); this.sounds?.play('bell'); } } }
  private last = ''; private prompt(s: Station, fx: number, fy: number): void { const m = this.me, k = s.work.near(m.x, m.y, fx, fy), t = this.menu || this.seated ? '' : this.trainDoor() ? 'E: board' : k >= 0 ? (s.spots[k].what === 7 ? (this.ticket || m.y < 14 ? 'E: tap your ticket' : 'E: tap your card, \u20b55') : `E: ${SPOT[s.spots[k].what].toLowerCase()}`) : s.work.door_near(m.x, m.y, fx, fy) >= 0 ? 'Walk on to push the door, or E' : ''; if (t !== this.last) { this.last = t; this.h.say(t, t ? 600 : 0.01); } }
  items(view: (n: string) => void): Items {
    const s = this.first; if (!s) return [group('Station', [note('None on the railway: put one down from the Line tab.', { inline: true })])]; const i = s.stats();
    return [group('Station', [
      custom('walk', () => <div className="li-views"><button type="button" className="btn" onClick={() => this.walk(!this.walking)}>{this.walking ? 'Stop walking' : 'Walk round it'}</button><button type="button" className="btn" onClick={() => this.walk(true, [-9.4, 3.2, -Math.PI / 2])}>Walk on the platform</button></div>),
      row('In your pocket', `\u20b5${this.cash}${this.ticket ? `, a ticket to ${cap(this.ticket)}` : ', no ticket'}`),
      custom('seen', () => <div className="li-views">{Object.keys(STATION_VIEWS).map((n) => <button key={n} type="button" className="btn" onClick={() => view(n)}>{n}</button>)}</div>),
      ...this.book.things.filter((t) => t.what === 'station' && !t.hidden).map((t, _, all) => text(all.length > 1 ? `Name, ${cap(t.name)}` : 'Its name', t.text, (x) => this.rename(t.id, x))),
      note('Its length and height over the rails are set with it picked, in the Line tab.', { inline: true }) ]),
    group('Its parts', [...PARTS.map((p) => toggle(cap(p), !this.hidden.has(p), (x) => { if (x) this.hidden.delete(p); else this.hidden.add(p); for (const { st } of this.stations.values()) st.plant(this.hidden.has('plants') ? null : this.veg); this.h.told(); })), toggle('Somebody in a cubicle', this.taken, (x) => { this.taken = x; for (const { st } of this.stations.values()) st.take(1, x); this.h.told(); }), row('Drawn now', `${i.triangles.toLocaleString('en')} triangles in ${i.draws} draws`)])];
  }
  /** over the view: what is offered at a counter or a machine */
  hud(): ReactNode { const n = this.menu; return n && <div className="li-menu" role="dialog" aria-label={n.title}><b>{n.title}</b>{n.rows.map(([t, go], i) => <button key={t} type="button" className="btn" onClick={() => { go(); this.h.told(); }}>{i + 1}. {t}</button>)}<button type="button" className="btn" onClick={() => { this.menu = null; this.h.told(); }}>Leave it</button></div>; }
}
const cap = (t: string): string => t.split(' ').map((w) => w[0]?.toUpperCase() + w.slice(1).toLowerCase()).join(' ');
const hm = (s: number): string => `${`${Math.floor(s / 3600) % 24}`.padStart(2, '0')}:${`${Math.floor(s / 60) % 60}`.padStart(2, '0')}`;
const WAYS: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
function lanesOf(s: Station): { lane: number; x: number; y: number }[] { const by = new Map<number, number[][]>(); for (const d of s.gatesAt) { const l = by.get(d[0]) ?? []; l.push(d); by.set(d[0], l); } return [...by].map(([lane, d]) => ({ lane, x: d.reduce((n, q) => n + q[1], 0) / d.length, y: d[0][2] })); }
