// What the player does in the city's stations and aboard its trains (Kobina, 30 Dec 2026: "you can't buy tickets or ride as a passenger. add that"): F at a ticket machine, a window, the cash
// machine, the café or the vending machine opens what it offers (the engine kit's panel src/game/screens/station.screen.json over its table src/game/tables/station-goods.table.json, both
// edited in the editor's Panels and Tables windows); a gate reads the ticket as one walks up to it and is shut to who has none; F at a train's open door boards it, F at a stop gets off.
// The money is the one the mall's tills take (src/mall/play.ts). The playground (src/playground/trainStation.tsx) walks the same station with no game round it.
//
// Cost: away from every station, one comparison each a frame. In one, the gates' lanes compared a frame and what is in reach asked of Rust five times a second.
import * as THREE from 'three';
import type { GameKit } from '../game/kit';
import { tableOf } from '../game/kit/tables';
import { savesToo } from '../game/kit/saves';
import { BTN } from '../game/shared';
import { SEEN } from './trainView';
import type { CityRail } from './city';
import type { Station } from './station';

export interface Purse { cash: number; readonly bag: Record<string, number> }
export interface RailPlayHost {
  rail(): CityRail | null; camera: THREE.PerspectiveCamera; dom: HTMLElement;
  /** the player on foot (three.js), and the way they look (a unit vector), or none */ walker(at: THREE.Vector3, look: THREE.Vector3): boolean;
  kit: GameKit; tell(text: string, seconds: number): void; purse(): Purse | null;
  /** the player set down here, on foot (three.js; heading clockwise from north, rad) */ down(x: number, y: number, z: number, heading: number): void;
}
const PANEL = 'station', ROWS = 6, START = 500, NAMES = ['Ticket machine', 'Ticket window', 'Cash machine', 'Mocha Chale', '', '', '', '', 'Komkom vending machine'], USES = ['buy a ticket', 'buy a ticket', 'take out money', 'buy something', '', 'drink', '', '', 'buy something'], SPOT_WATER = 5;
const money = (n: number): string => `\u20b5${n.toLocaleString('en', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`, cap = (t: string): string => t.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
interface Offer { text: string; price: number; cash?: number; to?: string }

export class RailPlay {
  /** where the ticket in the pocket goes (null: none), and whether it has been ridden on */
  ticket: string | null = null; private used = false; private readonly own: Purse = { cash: START, bag: {} };
  private readonly at = new THREE.Vector3(); private readonly look = new THREE.Vector3(); private readonly m = new THREE.Matrix4(); private readonly p = new THREE.Vector3(); private readonly to = new THREE.Vector3();
  private st: Station | null = null; private y = 0; private wait = 0; private told = ''; private spot = -1; private door = -1; private offers: Offer[] = []; private refusedAt = -1; private yaw = 0; private pitch = 0; private next = ''; private nextT = 0;
  constructor(private readonly h: RailPlayHost) {
    savesToo('rail', () => ({ cash: this.own.cash, bag: { ...this.own.bag }, ticket: this.ticket, used: this.used }), (v: { cash?: number; bag?: Record<string, number>; ticket?: string | null; used?: boolean }) => { this.own.cash = Number.isFinite(v?.cash) ? v.cash! : START; for (const k of Object.keys(this.own.bag)) delete this.own.bag[k]; Object.assign(this.own.bag, v?.bag); this.ticket = v?.ticket ?? null; this.used = !!v?.used; });
    h.kit.onPress((screen, name) => { if (screen === PANEL && name.startsWith('buy')) this.buy(Number(name.slice(3)) - 1); });
    addEventListener('mousemove', (e) => { if (!this.riding || (document.pointerLockElement === null && !(e.buttons & 1))) return; this.yaw -= e.movementX * 0.0023; this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - e.movementY * 0.0023)); });
  }
  private get purse(): Purse { return this.h.purse() ?? this.own; }
  get riding(): boolean { const r = this.h.rail(); return !!r && r.aboard >= 0 && !r.hands; }
  /** F has a use here that is not the driver's desk (src/rail/cabHud.ts asks) */
  get wants(): boolean { return this.riding || this.door >= 0; }

  /** once a frame, after the railway has moved and the game has set its camera */
  frame(dt: number): void {
    const r = this.h.rail(); if (!r) return; if (this.riding) { this.ride(r, dt); return; }
    if (r.aboard >= 0 || !this.h.walker(this.at, this.look)) { this.st = null; this.door = this.spot = -1; this.told = ''; return; }
    let st: Station | null = null, w = [0, 0, 0]; for (const q of r.stations.stations.values()) { const o = q.st.root.position; if (Math.abs(o.x - this.at.x) > 120 || Math.abs(o.z - this.at.z) > 120) continue; w = q.st.local(this.at.x, -this.at.z, this.at.y); if (Math.abs(w[0]) < 60 && w[1] > -4 && w[1] < 50 && Math.abs(w[2]) < 5) { st = q.st; break; } }
    // (the panels' code fetched on the way in, so that the first one opens at once)
    if (st !== this.st) { this.st = st; this.y = w[1]; if (st) void import('../ui/screens'); }
    if (st) this.gates(st, w); if ((this.wait -= dt) > 0) return; this.wait = 0.2; this.door = r.doorBy(this.at); this.spot = -1; let say = '';
    if (this.door >= 0) say = '{key:use}: board the train';
    else if (st) { const [fx, fy] = this.facing(st), k = st.work.near(w[0], w[1], fx, fy), what = k >= 0 ? st.spots[k].what : -1; if (USES[what]) { this.spot = k; say = `{key:use}: ${USES[what]}`; } }
    if (say !== this.told) { this.told = say; if (say) this.h.tell(say, 2.5); }
  }
  /** the way they look, in the station's own axes */
  private facing(st: Station): [number, number] { const a = st.at[3], c = Math.cos(a), s = Math.sin(a), x = this.look.x, y = -this.look.z; return [x * c + y * s, -x * s + y * c]; }
  /** A lane as one comes up to it. In, towards the trains, it wants a ticket; out it opens for anybody, and keeps the ticket that has been ridden on */
  private gates(st: Station, w: number[]): void {
    const vy = w[1] - this.y; this.y = w[1]; let by = false;
    for (const g of st.gatesAt) {
      const dx = Math.abs(w[0] - g[1]), dy = w[1] - g[2]; if (dx > 0.5 || Math.abs(dy) > 1.15) continue; by = true; if (st.work.lanes() >> g[0] & 1 || Math.abs(vy) < 1e-4) continue;
      const out = dy < 0; if (out ? vy <= 0 : vy >= 0) continue; const s = r_sounds(this.h.rail());
      if (out) { st.gate(g[0], true); s?.play('scan'); if (this.used) { this.ticket = null; this.used = false; } }
      else if (this.ticket) { st.gate(g[0], true); s?.play('scan'); } else if (this.refusedAt !== g[0]) { this.refusedAt = g[0]; st.gate(g[0], false); s?.play('bell'); this.h.tell('No ticket. The machine and the windows in the hall sell them', 4); }
    }
    if (!by) this.refusedAt = -1;
  }

  /** the buttons pressed, on their way to the physics: F is the railway's where it has a use for it */
  presses(bits: number): number {
    if (bits & BTN.camera && this.riding) { const o = this.h.rail()!.outside; o.next(); this.h.tell(SEEN[o.mode] || 'Your seat', 1.5); bits &= ~BTN.camera; }
    if (!(bits & BTN.use)) return bits; const r = this.h.rail(); if (!r) return bits; r.stations.sounds?.wake();
    if (this.riding) { this.off(r); return bits & ~BTN.use; }
    if (this.door >= 0) { r.outside.to(0); r.aboard = this.door; this.door = -1; this.used = true; this.yaw = this.pitch = 0; this.next = ''; this.nextT = 0; this.told = ''; this.h.tell(this.ticket ? `Aboard, to ${cap(this.ticket)}. The mouse looks round; {key:use} gets off at a stop` : 'Aboard. The mouse looks round; {key:use} gets off at a stop', 6); return bits & ~BTN.use; }
    if (this.spot >= 0 && this.st) { this.open(this.st, this.st.spots[this.spot].what); this.told = ''; this.wait = 0.4; return bits & ~BTN.use; }
    return bits;
  }
  private open(st: Station, what: number): void {
    if (what === SPOT_WATER) { this.h.tell('Cold water', 2); return; } const rows = tableOf('station-goods')?.rows ?? [], sold = (at: string): Offer[] => rows.filter((q) => q.cells.at === at).map((q) => ({ text: String(q.cells.name), price: Number(q.cells.price) })), fare = sold('fare')[0]?.price ?? 5;
    // (a panel has six rows: of a longer line its two ends and the nearest stops)
    const stops = st.spec.stops.map((t, i) => ({ t, far: i === 0 || i === st.spec.stops.length - 1 ? 0 : Math.abs(i - st.spec.here), i })).filter((q) => q.i !== st.spec.here).sort((a, b) => a.far - b.far).slice(0, ROWS).sort((a, b) => a.i - b.i);
    this.offers = (what < 2 ? stops.map((q) => ({ text: cap(q.t), price: fare, to: q.t })) : what === 2 ? [50, 100, 200].map((n) => ({ text: `Take out ${money(n)}`, price: 0, cash: n })) : sold(what === 3 ? 'café' : 'vending')).slice(0, ROWS);
    if (!this.offers.length) { this.h.tell(what < 2 ? 'No other stop on this line yet' : 'Nothing for sale here', 2.5); return; }
    const k = this.h.kit; k.set(PANEL, 'shop', NAMES[what]); k.set(PANEL, 'note', what < 2 && this.ticket ? `You have a ticket to ${cap(this.ticket)}` : ''); k.set(PANEL, 'cash', money(this.purse.cash));
    for (let j = 0; j < ROWS; j++) { const o = this.offers[j]; k.set(PANEL, `i${j + 1}`, o ? (o.price ? `${o.text}   ${money(o.price)}` : o.text) : ''); } k.show(PANEL);
  }
  private buy(j: number): void {
    const o = this.offers[j], k = this.h.kit, p = this.purse, s = r_sounds(this.h.rail()); if (!o) return; if (o.price > p.cash) { k.set(PANEL, 'note', `That is ${money(o.price - p.cash)} more than you have`); return; }
    p.cash = Math.round((p.cash - o.price + (o.cash ?? 0)) * 100) / 100; k.set(PANEL, 'cash', money(p.cash)); s?.play(o.cash ? 'cash' : 'paid');
    if (o.to) { this.ticket = o.to; this.used = false; k.set(PANEL, 'note', `A ticket to ${cap(o.to)}: the gates let you through`); } else if (o.cash) k.set(PANEL, 'note', `${money(o.cash)} taken out`); else { p.bag[o.text] = (p.bag[o.text] ?? 0) + 1; k.set(PANEL, 'note', `Bought: ${o.text}`); }
  }

  /** aboard: the view from a seat by the window, the mouse turning it, and which stop comes next */
  private ride(r: CityRail, dt: number): void {
    const c = this.h.camera, t = r.trains[r.aboard]; if (!t || !r.carOf(r.aboard, 0, this.m)) { r.aboard = -1; return; }
    if (!r.outside.mode || !r.seenFrom(r.aboard, dt, c)) { this.p.set(7.6, 3.05, -0.1).applyMatrix4(this.m); this.to.set(Math.cos(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.sin(this.yaw) * Math.cos(this.pitch)).transformDirection(this.m).add(this.p); c.position.copy(this.p); c.up.set(0, 1, 0); c.lookAt(this.to); if (Math.abs(c.fov - 70) > 0.1) { c.fov = 70; c.updateProjectionMatrix(); } c.updateMatrixWorld(); } else this.p.set(7.6, 3.05, -0.1).applyMatrix4(this.m);
    if ((this.nextT -= dt) > 0) return; this.nextT = 0.5; const open = r.doorOut(r.aboard, this.p); let say = '';
    if (open) say = `F: get off${open.name ? ` at ${cap(open.name)}` : ''}`; else if (Math.abs(t.v) > 1) { const q = r.nextStop(r.aboard); if (q) say = `Next stop: ${cap(q)}`; }
    if (say && say !== this.next) { this.next = say; this.h.tell(say, 6); }
  }
  private off(r: CityRail): void { r.outside.to(0); const w = r.trains[r.aboard].q.off, o = r.doorOut(r.aboard, this.p) ?? (w ? { heading: 0, name: '' } : null); if (o && w) this.p.set(w[12] + w[8] * 4, w[13] + 1.5, w[14] + w[10] * 4); if (!o) { this.h.tell('Wait until it stands at a stop with its doors open', 3); return; } /* (turned along the train: the camera behind them then stands beside it, not in it) */ this.h.down(this.p.x, this.p.y, this.p.z, o.heading + Math.PI / 2); this.next = ''; this.wait = 1; }
}
const r_sounds = (r: CityRail | null) => r?.stations.sounds;
