// What the player does in Chale City Mall (./city.ts): F opens and shuts a shop's door, calls the lift and sends it to the other floor,
// takes up a loose thing and puts it down again (the left hand button throws it, or presses the lift's button looked at) and, at a till, opens what that shop sells
// (the engine kit's panel src/game/screens/till.screen.json over its table src/game/tables/mall-goods.table.json: both edited in the editor's Panels and Tables
// windows). Money and what was bought are kept with the saved game. Things are bought at the till only: taking them off a shelf comes later.
//
// Cost: while the player is in the mall, four questions to the core five times a second; nothing elsewhere.
import { Vector3 } from 'three';
import { BTN, HAND } from '../game/shared';
import { tableOf } from '../game/kit/tables';
import { savesToo } from '../game/kit/saves';
import type { GameKit } from '../game/kit';
import type { CityMall } from './city';
import shops from './shops.json';

/** cedis in the pocket the first time one plays */
const START = 500;
/** the court's own till and the kiosks come after the shops (accra-mall city.rs till_near), each with what it sells and its name */
const MORE: [string, string][] = [['food court', 'The food court'], ['make-up', 'Make-up kiosk'], ['phone cases', 'Phone cases'], ['phones', 'African Star'], ['perfume', 'Perfume kiosk'], ['toys', 'Toys and books'], ['electronics', 'Speakers']];
const PANEL = 'till', ROWS = 6, /** the lift's buttons from here on are in its cabin, the lower floor's first (accra-mall lift.rs) */ GO = 2, /** m/s */ THROW = 8;
const money = (n: number): string => `₵${n.toLocaleString('en', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export class MallPlay {
  cash = START;
  /** what was bought, by name, and how many */
  readonly bag: Record<string, number> = {};
  private readonly at = new Float32Array(4);
  /** a roof of the mall's is over the player: no sun on them */
  roofed = false;
  private near: 'door' | 'lift' | 'till' | '' = '';
  private wait = 0; private told = ''; private till = -1; private button = -1;
  /** the hand's buttons are the mall's until they are let go */
  private grip = false;
  private stock: { name: string; price: number }[] = [];

  constructor(private readonly city: () => CityMall | null, private readonly game: { where(o: Float32Array): number; kit: GameKit; tell(text: string, seconds: number): void }) {
    savesToo('mall', () => ({ cash: this.cash, bag: { ...this.bag } }), (v: { cash?: number; bag?: Record<string, number> }) => {
      this.cash = Number.isFinite(v?.cash) ? v.cash! : START; for (const k of Object.keys(this.bag)) delete this.bag[k]; Object.assign(this.bag, v?.bag);
    });
    game.kit.onPress((screen, name) => { if (screen === PANEL && name.startsWith('buy')) this.buy(Number(name.slice(3)) - 1); });
  }

  /** once a frame, before the mall's own: where the player is, and what is in reach */
  frame(dt: number): void {
    const c = this.city(); if (!c) return;
    const p = c.player, mode = c.shown ? this.game.where(this.at) : 0; p.on = mode === 1;
    if (!p.on) { this.roofed = false; this.near = ''; this.told = ''; return; }
    c.stand(this.at[0], this.at[3], this.at[1]);
    if ((this.wait -= dt) > 0) return; this.wait = 0.2;
    const core = c.mall?.core; if (!core) return;
    this.roofed = p.z < 12 && core.roofed(p.x, p.y);
    const fx = Math.sin(this.at[2]), fy = -Math.cos(this.at[2]);   // (the record's turn is about up, from the south)
    const [leaf, open] = core.door_near(p.x, p.y, p.z, fx, fy), ahead = core.shop_at(p.x + fx * 1.2, p.y + fy * 1.2, p.z), d = ahead >= 0 && c.isDown(ahead) ? -1 : leaf /* (behind a shutter: none) */, t = c.shut ? -1 : core.till_near(p.x, p.y, p.z);
    this.near = d >= 0 ? 'door' : (this.button = core.lift_near(p.x, p.y, p.z)) >= 0 ? 'lift' : t >= 0 ? 'till' : ''; this.till = t;
    const say = this.near === 'door' ? (open ? '' : '{key:use}: open the door') : this.near === 'lift' ? (this.button < GO ? '{key:use}: call the lift' : this.button > GO ? '{key:use}: go up' : '{key:use}: go down') : this.near === 'till' ? '{key:use}: buy something' : '';
    if (say !== this.told) { this.told = say; if (say) this.game.tell(say, 2.5); }
  }

  /** the buttons pressed, on their way to the physics: F is the mall's where it has a use for it */
  presses(bits: number): number {
    const c = this.city(), core = c?.mall?.core;
    if (!(bits & BTN.use) || !c || !core || !c.player.on) return bits;
    const p = c.player, a = c.alive, loose = a?.loose;
    if (loose?.holding) { loose.letGo(a!.hand); return bits & ~BTN.use; }
    if (!this.near) { if (!loose?.ready || core.from_in(p.x, p.y) > 0) return bits; void a!.take().then((on) => { if (on) this.game.tell('Click: throw it.  {key:use}: put it down', 3); }); return bits & ~BTN.use; }
    if (this.near === 'door') { const [i] = core.door_near(p.x, p.y, p.z, Math.sin(this.at[2]), -Math.cos(this.at[2])); if (i >= 0) core.use_door(i, p.x, p.y); }
    else if (this.near === 'lift') core.lift_press(this.button);
    else this.open(this.till);
    this.told = ''; this.wait = 0.4;
    return bits & ~BTN.use;
  }

  /** the hands' buttons (HAND), held and just pressed: true while the mall has them */
  hands(held: number, pressed: number): boolean {
    const c = this.city(), core = c?.mall?.core, a = c?.alive; if (!held && !pressed) { this.grip = false; return false; }
    if (this.grip) return true;
    if (!c?.player.on || !core || !a || !(pressed & (HAND.hit | HAND.guard))) return false;
    if (a.loose?.holding) { a.loose.letGo(a.hand, pressed & HAND.hit ? THROW : 0); return (this.grip = true); }
    if (!(pressed & HAND.hit)) return false;
    const h = a.hand.position, v = a.hand.getWorldDirection(this.look), i = core.lift_aim(h.x, -h.z, h.y, v.x, -v.z, v.y); if (i < 0) return false;
    core.lift_press(i); return (this.grip = true);
  }
  private readonly look = new Vector3();

  private open(i: number): void {
    const s = (shops as { name: string; trade: string }[])[i], [trade, name] = s ? [s.trade, s.name] : MORE[i - shops.length] ?? ['', ''];
    this.stock = (tableOf('mall-goods')?.rows ?? []).filter((r) => r.cells.trade === trade).slice(0, ROWS).map((r) => ({ name: String(r.cells.name), price: Number(r.cells.price) }));
    if (!this.stock.length) { this.game.tell('Nothing for sale at this counter', 2.5); return; }
    const k = this.game.kit; k.set(PANEL, 'shop', name); k.set(PANEL, 'note', '');
    for (let j = 0; j < ROWS; j++) { const g = this.stock[j]; k.set(PANEL, `i${j + 1}`, g ? `${g.name}   ${money(g.price)}` : ''); }
    k.set(PANEL, 'cash', money(this.cash)); k.show(PANEL);
  }
  private buy(j: number): void {
    const g = this.stock[j], k = this.game.kit; if (!g) return;
    if (g.price > this.cash) { k.set(PANEL, 'note', `That is ${money(g.price - this.cash)} more than you have`); return; }
    this.cash = Math.round((this.cash - g.price) * 100) / 100; this.bag[g.name] = (this.bag[g.name] ?? 0) + 1;
    k.set(PANEL, 'cash', money(this.cash)); k.set(PANEL, 'note', `Bought: ${g.name}${this.bag[g.name] > 1 ? ` (${this.bag[g.name]} now)` : ''}`);
  }
}
