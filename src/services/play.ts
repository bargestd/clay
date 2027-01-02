// What the player does at a pump and in a workshop's bay. At a pump, a vehicle stopped beside it: hold E and it fills (on foot by the pump too, for a vehicle near it); with no vehicle
// near, E fills a can, and the can is poured into any vehicle with a tank by holding E beside it. In a workshop's bay, stopped: its panel (./panel.ts), with Repair, Tyres, Wash and Respray.
// Everything is asked of the physics as `service` messages (docs/game/vehicle-life.md); how the vehicle stands is read off its record in the snapshot.
//
// The can is not seen in the hand: what the hands hold is src/game/held.ts and wasm/accra-phys hands.rs, which know six things of their own.
//
// Cost (perf-gate): nothing but one comparison a frame, and two questions to the grids a second; near a station or a workshop five a second; while filling, a step in Rust a frame and the
// reading written ten times a second.
import type { PerspectiveCamera } from 'three';
import { Quaternion, Vector3 } from 'three';
import { BTN, HEALTH_OFF, HEALTH_REC, HL, S, V, VEH_OFF, VEH_REC } from '../game/shared';
import { paintOf } from '../game/draw';
import { savesToo } from '../game/kit/saves';
import { bay, type ServicesDraw } from './draw';
import { stationName } from './map';
import { Cover, PumpPanel, ShopPanel, type Condition, type Job } from './panel';
import { finishNumber, finishOf, packHex, unpackHex, type Finish } from './paints';
import { TRADES, type ServicePlaces, type Workshop } from './places';
import { Filling, from_box, in_bay } from './wasm/accra_yard.js';

/** what each costs, in cedis: free for now. Anything above nothing is asked of `pay` first */
export const PRICES: Record<Job | 'fuel' | 'charge' | 'can', number> = { repair: 0, tyres: 0, wash: 0, paint: 0, /** a litre */ fuel: 0, /** a kWh */ charge: 0, can: 0 };
export type Sound = 'spray' | 'wrench' | 'compressor' | 'wash' | 'pump_run' | 'pump_clunk';
export interface Asked { type: 'service'; slot: number; what: 'fuel' | 'repair' | 'wash' | 'tyres' | 'paint'; value?: number; value2?: number }
/** the game round it (src/game/game.ts, or the playground) */
export interface ServicesHost {
  /** the newest snapshot of the physics, or none yet */
  snap(): Float32Array | null;
  ask(m: Asked): void;
  /** the vehicle models' names and sizes, in vehicles.json's order */
  model(i: number): { name: string; len: number; wid: number } | null;
  /** one of the game's sounds: `on` false ends one that runs */
  play(name: Sound, on: boolean): void;
  tell(text: string, seconds: number): void;
  /** a respray looked at on the vehicle itself (src/game/draw.ts `trying`) */
  trying(t: { slot: number; paint: number; finish: number } | null): void;
  /** the workshop has the pointer and the keys (true), or the game has them back */
  hold(on: boolean): void;
  /** money, once there is some: false where there is not enough */
  pay?(cedis: number, what: string): boolean;
  /** where the panels go */
  dom: HTMLElement;
}

/** the vehicles that run on a battery, by their models, and how much it holds (kWh): a charge in place of petrol */
const ELECTRIC: Readonly<Record<string, number>> = { 'tesla-cybertruck': 123 };
const /** s for a whole tank, a whole battery, a can filled or poured out */ TANK_S = 12, CHARGE_S = 16, CAN_S = 3.5, /** litres in a can */ CAN = 10;
const /** m from a dispenser's middle to a vehicle's side */ REACH = 1.95, /** and to somebody on foot */ HAND = 1.9, /** how near the pump their vehicle must be */ ROPE = 3.3, /** how near the vehicle to pour */ POUR = 1.1;
const /** m/s: stopped */ STILL = 0.45, /** the longest vehicle that goes in the bay (m): a longer one is done at the yard's edge */ BAY_LONG = 6.6, EDGE = 8.5, /** m, up or down, from the ground at a pump or a bay to the middle of what stands there */ LEVEL = 2.2;
const WORK: Record<Job, { says: string; sound: Sound; seconds: number }> = {
  repair: { says: 'Beating the panels straight', sound: 'wrench', seconds: 4.2 }, tyres: { says: 'Wheels off, wheels on', sound: 'compressor', seconds: 3.4 }, wash: { says: 'Soap and water', sound: 'wash', seconds: 3.6 }, paint: { says: 'Two coats and a polish', sound: 'spray', seconds: 4.8 },
};
const FIRST: Job[] = ['tyres', 'paint', 'wash', 'repair'];
const USE = BTN.horn | BTN.lid;
type At = '' | 'pump' | 'wrong' | 'can' | 'pour' | 'bay';

export class ServicesPlay {
  /** litres in the can the player carries (0: none, or empty), and whether the attendant has had his joke */
  can = 0; private joked = false;
  readonly pump: PumpPanel; readonly panel: ShopPanel; readonly cover: Cover;
  private readonly fill = new Filling(); private readonly face = { place: '', what: '', n: null as number | null, unit: '', share: -1, say: '', cap: true };
  private at: At = ''; private slot = -1; private o = -1; private wait = 0; private tick = 0; private told = ''; private held = false; private using = false; private running = false;
  private due = 0; private tank = 0; private units = 0; private seconds = TANK_S; private full = false; private spill = 0;
  private near = -1; private charger = false;
  private shop: Workshop | null = null; private inside = false; private away = false; private still = 0; /** it was burnt out when it came in */ private wreck = false;
  private job: { what: Job; t: number; asked: boolean; paint: number; finish: number } | null = null;
  private view = 0; private orbit = 0; private readonly p = new Vector3(); private readonly to = new Vector3(); private readonly q = new Quaternion(); private readonly eye = new Vector3(); private readonly right = new Vector3();
  private readonly you = { x: 0, y: 0, h: 0, up: 0, long: 4.4, wide: 1.8, model: -1 }; private readonly bayAt = bay();

  constructor(private readonly places: ServicePlaces, private readonly draw: ServicesDraw | null, private readonly host: ServicesHost) {
    this.pump = new PumpPanel(host.dom); this.cover = new Cover(host.dom);
    this.panel = new ShopPanel(host.dom, {
      price: (j) => PRICES[j], job: (j) => this.start(j), leave: () => this.leave(),
      look: (t) => host.trying(t && { slot: this.slot, ...t }), spray: (hex, f) => this.start('paint', hex, f),
    });
    savesToo('services', () => ({ can: this.can, joked: this.joked }), (v: { can?: number; joked?: boolean }) => { this.can = Math.max(0, Math.min(CAN, Number(v?.can) || 0)); this.joked = !!v?.joked; });
  }

  /** the workshop's panel is open or something is being done: the game's own keys and view wait */
  get busy(): boolean { return this.panel.open || this.job !== null; }

  /** the buttons pressed and held, on their way to the physics: E is this one's where it has a use for it. Called before the game's own, each frame, `pressed` first */
  presses(bits: number): number {
    if (!(bits & USE) || !this.at) return bits;
    if (this.at === 'bay') { this.away = false; this.open(); } else this.held = true;
    return bits & ~USE;
  }
  holds(bits: number): number { this.held = this.at !== '' && this.at !== 'bay' && (bits & USE) !== 0; return this.at ? bits & ~USE : bits; }

  /** once a frame, after the game has its snapshot */
  frame(dt: number): void {
    const c = this.host.snap(); if (!c) { if (this.busy) this.drop(); else this.quiet(); return; }
    if (this.job) this.work(dt, c);
    if ((this.wait -= dt) <= 0) this.look(c);
    if (this.at && this.at !== 'bay' && this.at !== 'wrong') this.pour(dt, c);
  }

  // ---------------------------------------------------------------- where the player is, and what is there
  private look(c: Float32Array): void {
    const mode = c[S.mode]; this.wait = 1; if (this.busy) { this.wait = 0.4; if (!this.here(c)) this.drop(); else if (!this.job) this.panel.now(this.condition()); return; }
    if (mode === 0) return this.quiet();
    // the vehicle driven, or the nearest to somebody on foot; and where the player is
    const foot = mode === 1, P = S.player, px = c[P] + c[S.ox], py = c[S.oy] - c[P + 2]; let o = -1, d = foot ? 9 : Infinity;
    for (let i = 0, n = c[S.nVeh]; i < n; i++) {
      const r = VEH_OFF + i * VEH_REC; if (!foot) { if ((c[r + V.flags] & 4) !== 0) { o = r; break; } continue; }
      const e = this.reach(c, r, px, py); if (e < d) { d = e; o = r; }
    }
    const x = foot || o < 0 ? px : (this.pose(c, o), this.you.x), y = foot || o < 0 ? py : this.you.y;
    const i = this.places.pumpNear(x, y, 60), k = this.places.chargerNear(x, y, 60), w = this.places.shopNear(x, y, 40); this.wait = i >= 0 || k >= 0 || w || this.can > 0 ? 0.2 : 1;
    if (o >= 0) this.pose(c, o);
    this.o = o; this.slot = o < 0 ? -1 : c[o + V.slot]; const h = o < 0 ? -1 : HEALTH_OFF + this.slot * HEALTH_REC, tank = h < 0 ? 0 : c[h + HL.tank], kwh = ELECTRIC[this.host.model(this.you.model)?.name ?? ''] ?? 0;
    this.shop = w; if (w && !foot && o >= 0) { if (this.bays(w, c, o)) return; } else { this.inside = this.away = false; this.still = 0; }

    const stopped = foot || Math.abs(c[S.speed]) < STILL; let at: At = '', n = -1, charge = false;
    if (stopped && foot && this.can > 0 && o >= 0 && tank > 0 && !kwh && d < POUR && c[h + HL.fuel] < 0.97) at = 'pour';
    else if (stopped && (i >= 0 || k >= 0)) {
      // (a charger first for what charges; both are asked from where the player stands, or from the vehicle's middle)
      const from = foot ? HAND : this.you.long / 2 + REACH + 0.4, up = foot ? c[P + 1] : this.you.up, gone = h >= 0 && c[h + HL.burnt] > 0.9;
      let pn = this.places.pumpNear(x, y, from), cn = this.places.chargerNear(x, y, from); if (pn >= 0 && !this.level(this.places.pumpX(pn), this.places.pumpY(pn), up)) pn = -1; if (cn >= 0) { const a = this.places.chargerAt(cn); if (!this.level(a.x, a.y, up)) cn = -1; }
      const by = (qx: number, qy: number): boolean => o >= 0 && tank > 0 && !gone && (!foot || this.level(qx, qy, this.you.up)) && from_box(qx, qy, this.you.x, this.you.y, this.you.h, this.you.long, this.you.wide) < (foot ? ROPE : REACH);
      const ca = cn >= 0 ? this.places.chargerAt(cn) : null, atC = !!ca && by(ca.x, ca.y), atP = pn >= 0 && by(this.places.pumpX(pn), this.places.pumpY(pn));
      if (kwh && atC) { at = 'pump'; n = cn; charge = true; } else if (atP) { at = kwh ? 'wrong' : 'pump'; n = pn; } else if (foot && pn >= 0 && this.can < CAN) { at = 'can'; n = pn; }
    }
    if (at === this.at && n === this.near && charge === this.charger) return;
    this.end(); this.spill = 0; this.at = at; this.near = n; this.charger = charge; this.full = false; this.fill.start(); this.told = '';
    if (!at) { this.pump.hide(); return; }
    const f = this.face, s = n < 0 ? null : charge ? this.places.chargerAt(n).station : this.places.stationOf(n); f.place = s ? stationName(s) : 'Your can'; f.n = null; f.cap = true;
    this.tank = at === 'can' ? CAN : tank; this.units = charge ? kwh : this.tank; this.seconds = charge ? CHARGE_S : at === 'pump' ? TANK_S : at === 'can' ? CAN_S : (CAN_S * this.tank) / CAN; f.unit = charge ? 'kWh' : 'litres'; f.what = charge ? 'Charger' : at === 'can' ? 'A can' : at === 'pour' ? `${this.can.toFixed(0)} litres in it` : 'Petrol';
    this.fill.share = at === 'can' ? this.can / CAN : h < 0 ? 0 : c[h + HL.fuel]; f.share = at === 'wrong' ? -1 : this.fill.share; this.full = this.fill.share > 0.985;
    if (at === 'wrong') { const t = this.places.nearest(x, y).charge, m = t ? Math.hypot(t.x - x, t.y - y) : 0; f.cap = false; f.what = 'Petrol'; f.say = t && m < 60 ? 'This one charges. The charger is on this forecourt, by itself' : t ? `This one charges. Nearest charger: ${stationName(t.station)}, ${m < 950 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(1)} km`}` : 'This one charges, it takes no petrol'; }
    else { f.cap = !this.full; f.say = this.full ? (at === 'can' ? 'The can is full' : charge ? 'Fully charged' : 'The tank is full') : at === 'can' ? 'Hold to fill the can' : at === 'pour' ? 'Hold to pour it in' : charge ? 'Hold to charge' : 'Hold to fill'; }
    this.pump.show(f);
  }
  /** the vehicle the panel is open for is still there, still the player's (they are in it) and still at the yard. Its record may be another now than it was: the next one is kept */
  private here(c: Float32Array): boolean {
    if (c[S.mode] < 2) return false; const w = this.shop, v = this.you;
    for (let i = 0, n = c[S.nVeh]; i < n; i++) { const o = VEH_OFF + i * VEH_REC; if ((c[o + V.flags] & 4) === 0) continue; if (c[o + V.slot] !== this.slot || c[o + V.model] !== v.model || (!this.wreck && c[HEALTH_OFF + this.slot * HEALTH_REC + HL.burnt] > 0.9)) return false; this.o = o; this.pose(c, o); return !w || from_box(w.x, w.y, v.x, v.y, v.h, v.long, v.wide) < EDGE + 1; }
    return false;
  }
  /** left at once, whatever was under way: the vehicle blew up, was cleared away or the player is out of it. What stands in the bay then is asked, not opened on: it comes back by E, or by driving out and in */
  private drop(): void { const j = this.job; if (j) { this.job = null; this.cover.end(); this.host.play(WORK[j.what].sound, false); this.panel.working(false); } this.leave(); }
  /** on the ground at a place, not on a canopy's roof or a bridge over it (`up`: a vehicle's or a person's middle) */
  private level(x: number, y: number, up: number): boolean { const g = this.draw?.ground(x, y); return g === undefined || !(Math.abs(up - g) > LEVEL); }
  private quiet(): void { if (this.at || this.inside) { this.end(); this.at = ''; this.near = -1; this.inside = this.away = false; this.pump.hide(); } }
  /** a vehicle's place, turn and size, off its record */
  private pose(c: Float32Array, r: number): void {
    const y = this.you, qx = c[r + 3], qy = c[r + 4], qz = c[r + 5], qw = c[r + 6]; y.x = c[r] + c[S.ox]; y.y = c[S.oy] - c[r + 2]; y.up = c[r + 1]; y.h = Math.atan2(1 - 2 * (qy * qy + qz * qz), -2 * (qx * qz - qw * qy));
    y.model = c[r + V.model]; const m = this.host.model(y.model); y.long = m?.len ?? 4.4; y.wide = m?.wid ?? 1.9;
  }
  private reach(c: Float32Array, r: number, x: number, y: number): number { this.pose(c, r); const v = this.you; return from_box(x, y, v.x, v.y, v.h, v.long, v.wide); }

  // ---------------------------------------------------------------- at the pump
  private pour(dt: number, c: Float32Array): void {
    const f = this.fill, can = this.at === 'can', out = this.at === 'pour', on = this.held && !this.full && (!out || this.can > 0.01);
    if (on && !this.using) {
      const each = PRICES[can ? 'can' : this.charger ? 'charge' : 'fuel'], need = (1 - f.share) * this.units * each; if (need > 0 && this.host.pay && !this.host.pay(need, can ? 'can' : 'fuel')) { this.held = false; return; }
      this.using = true; if (!this.running) { this.running = true; if (!out) this.host.play('pump_run', true); }
      if (!this.joked && !can && !out && !this.charger && c[S.mode] > 1 && c[S.rpm] > 0) { this.joked = true; this.host.tell('“Boss, off your engine! This is petrol, not Milo.”', 4); }
    } else if (!on && this.using) this.end();
    if (!this.using) return;
    let now = f.step(dt, true, this.tank, f.share, this.seconds);
    if (out) { now = Math.min(now, this.can); this.can -= now; } else if (can) this.can = Math.min(CAN, this.can + now);
    if (!can) this.due += now; this.spill += now; this.full = f.share > 0.9993 || (out && this.can <= 0.01);
    if ((this.tick -= dt) <= 0 || this.full) { this.tick = 0.1; this.send(); this.read(); }
    if (this.full) { this.face.cap = false; this.face.say = can ? 'Ten litres. Pour it in beside a vehicle' : out && f.share < 0.99 ? 'The can is empty' : this.charger ? 'Fully charged' : 'Full'; this.pump.show(this.face); this.end(); }
  }
  private read(): void {
    const f = this.face; f.n = this.charger ? (this.spill / Math.max(1e-3, this.tank)) * this.units : this.spill; f.share = this.fill.share; f.say = this.at === 'pour' ? 'Pouring' : this.charger ? 'Charging' : 'Filling'; if (this.at === 'pour') f.what = `${this.can.toFixed(1)} litres left in the can`; this.pump.show(f);
  }
  private send(): void { if (this.due > 0 && this.slot >= 0) this.host.ask({ type: 'service', slot: this.slot, what: 'fuel', value: this.due }); this.due = 0; }
  /** the nozzle let go: what is owed is sent, its sound ends with a clunk. What has gone in stays on the reading */
  private end(): void {
    this.send(); if (this.using && !this.full) { const f = this.face; f.say = this.at === 'pour' ? 'Hold to pour the rest' : 'Hold to go on'; this.pump.show(f); }
    if (this.running) { this.running = false; this.host.play('pump_run', false); this.host.play('pump_clunk', true); } this.using = false; if (this.at !== '' && this.wait > 0.2) this.wait = 0.2;
  }

  // ---------------------------------------------------------------- in the bay
  /** true where the workshop has the player's attention */
  private bays(w: Workshop, c: Float32Array, o: number): boolean {
    const v = this.you, h = (w.h * Math.PI) / 180, big = v.long > BAY_LONG, inside = big ? from_box(w.x, w.y, v.x, v.y, v.h, v.long, v.wide) < EDGE : in_bay(v.x, v.y, v.h, w.x, w.y, h), on = inside && this.level(w.x, w.y, v.up);
    if (!on) { if (this.inside) { this.inside = this.away = false; this.still = 0; if (this.at === 'bay') { this.at = ''; this.pump.hide(); } } return false; }
    this.inside = true; if (Math.abs(c[S.speed]) > STILL) { this.still = 0; if (this.at === 'bay') { this.at = ''; this.pump.hide(); } return false; }
    // (a long one, at the yard's edge, may only be passing or waiting: it asks; in the bay, the panel comes by itself)
    if (!this.away && !big) { if (++this.still >= 2) { this.o = o; this.open(); } return true; }
    if (this.at !== 'bay') { this.end(); this.at = 'bay'; const f = this.face; f.place = w.name; f.what = TRADES[w.trade]; f.n = null; f.share = -1; f.cap = true; f.say = 'The workshop'; this.pump.show(f); } return true;
  }
  private open(): void {
    const w = this.shop; if (!w || this.slot < 0) return; this.end(); this.at = ''; this.pump.hide(); this.still = 0; this.orbit = 0; this.host.hold(true); const c = this.host.snap(); this.wreck = !!c && c[HEALTH_OFF + this.slot * HEALTH_REC + HL.burnt] > 0.9;
    this.panel.show(w.name, `${TRADES[w.trade]}, ${w.at}`, FIRST[w.trade], this.condition());
  }
  private leave(): void { this.host.trying(null); this.panel.hide(); this.away = true; this.at = ''; this.wait = 0.4; this.host.hold(false); }

  /** how the vehicle stands, off its record */
  condition(): Condition {
    const c = this.host.snap()!, h = HEALTH_OFF + this.slot * HEALTH_REC, bits = c[h + HL.wheels] | 0, n = Math.max(2, Math.min(8, c[this.o + V.wheels] || 4)); let flat = 0, bent = 0, gone = 0;
    for (let i = 0; i < n; i++) { const b = (bits >> (i * 3)) & 7; if (b & 4) gone++; else if (b & 2) bent++; else if (b & 1) flat++; }
    return { body: c[h + HL.body], engine: c[h + HL.engine], motor: c[h + HL.tank] > 0, flat, bent, gone, wheels: n, dirt: c[h + HL.dirt], mud: c[h + HL.mud], burnt: c[h + HL.burnt], paint: unpackHex(c[h + HL.paint] || paintOf(c, this.o, this.slot)), finish: finishOf(c[h + HL.finish]), own: !c[h + HL.paint] };
  }

  private start(what: Job, hex = '', finish: Finish = 'solid'): void {
    if (this.job) return; const price = PRICES[what]; if (price > 0 && this.host.pay && !this.host.pay(price, what)) return;
    const w = WORK[what]; this.job = { what, t: 0, asked: false, paint: hex ? packHex(hex) : 0, finish: finishNumber(finish) };
    this.panel.working(true); this.cover.start(w.says, what === 'paint' ? `color-mix(in srgb, ${hex} 34%, #0a0c0f)` : what === 'wash' ? '#1b2a33' : '#0a0c0f'); this.host.play(w.sound, true);
  }
  /** a service: the view held on the vehicle, dark for the middle of it, when it is done to the vehicle; then the light comes back on what was done */
  private work(dt: number, c: Float32Array): void {
    const j = this.job!, w = WORK[j.what], was = j.t; j.t += dt; this.cover.at(Math.min(1, j.t / w.seconds));
    if (was < 0.5 && j.t >= 0.5) this.cover.dark(true);
    if (!j.asked && j.t > 1.1) { if (!this.here(c)) { this.drop(); return; } j.asked = true; /* (nobody sprays over mud) */ if (j.what === 'paint') this.host.ask({ type: 'service', slot: this.slot, what: 'wash' }); this.host.ask(j.what === 'paint' ? { type: 'service', slot: this.slot, what: 'paint', value: j.paint, value2: j.finish } : { type: 'service', slot: this.slot, what: j.what }); this.host.trying(null); }
    if (was < w.seconds && j.t >= w.seconds) { this.cover.end(); this.host.play(w.sound, false); }
    if (j.t > w.seconds + 0.45) { this.job = null; this.panel.now(this.condition()); this.panel.working(false); }
  }

  /** the view while the workshop has it, after the game's own is set: from the road side, going slowly round the front of the vehicle, the vehicle left of the panel. True while it is not the game's */
  camera(cam: PerspectiveCamera, dt: number): boolean {
    const on = this.busy ? 1 : 0; if (!on && this.view <= 0) return false; this.view = Math.max(0, Math.min(1, this.view + (on ? dt : -dt) / 0.7));
    const k = this.view * this.view * (3 - 2 * this.view), w = this.shop, d = this.draw, v = this.you; if (!w || !d?.shop) return false; this.orbit += dt;
    const s = 0.5 - 0.5 * Math.cos(this.orbit * 0.16), big = v.long > BAY_LONG, r = big ? 1.2 + v.long * 0.2 : 1;
    if (big) { const a = (w.h * Math.PI) / 180 + 0.9 - s * 1.5; this.p.set(v.x + Math.sin(a) * v.long * r * 0.9, v.up + 2.2, -v.y - Math.cos(a) * v.long * r * 0.9); this.to.set(v.x, v.up + 0.3, -v.y); }
    else { d.world(this.bayAt[0] + 2.9 - s * 4.7, 1.7 + s * 0.3, this.bayAt[1] - 6.3 - Math.sin(s * Math.PI) * 0.5, this.p); this.to.set(v.x, v.up + 0.1, -v.y); }
    // (the vehicle left of the middle, by as much as the panel has of the screen)
    this.eye.copy(this.to).sub(this.p); const far = this.eye.length(); this.right.set(-this.eye.z, 0, this.eye.x).normalize(); this.to.addScaledVector(this.right, far * (cam.aspect > 1.2 ? 0.16 : 0));
    this.q.copy(cam.quaternion); const e = this.eye.copy(cam.position); cam.position.copy(this.p); cam.lookAt(this.to); this.q.slerp(cam.quaternion, k); cam.quaternion.copy(this.q); cam.position.lerpVectors(e, this.p, k);
    const fov = cam.fov + (44 - cam.fov) * k; if (Math.abs(fov - cam.fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); } return true;
  }
  dispose(): void { this.end(); this.pump.dispose(); this.panel.dispose(); this.cover.dispose(); this.fill.free(); }
}
