// From the terminal into a jet, and away (playground/airport.html). Kobina, 1 Jan 2027: "i want to enter and fly from the airport playground". The jets at the gates and the one on its own stairs can be boarded:
// past the door one walks by the jet's own rules (wasm/accra-flight aboard.rs), in the hall's picture still, since its bridge and its gate are seen through the door. In a pilot's seat the picture changes, behind a
// short fade, to the outdoors: the game's sky and light, the runway along the pier, the terminal from outside (field.ts, terminal.ts), the same jets in the same places. Everything keeps the terminal's axes.
// Back on its stand, or left (Esc), the jet is at its gate again and one is in the hall's picture.
// Cost: one flight (5 us a frame) while one is in a jet, nothing else indoors. The outdoors is made the first time it is needed and is the only thing drawn while it is.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { fillCopies } from '../core/scene/copies';
import { viewCull } from '../render/viewCull';
import { Flight } from '../wasm/flight/accra_flight.js';
import { solid_boxes } from '../wasm/airport/accra_airport.js';
import { Field, type Lie } from './field';
import { FlightDeck } from './flightDeck';
import { Flying, FOOT, OUT } from './fly';
import { flyHands } from './flyHands';
import { FlyHud } from './flyHud';
import type { Jumbo } from './jumbo';
import type { Plane } from './plane';
import { terminal } from './terminal';

const APRON = -7.5, SILL = APRON + 2.32, R = 180 / Math.PI;
/** the runway lies along the pier, 340 m out, as 03/21 does; the apron reaches the taxiway before it */
const LIE: Lie = { turn: -Math.PI / 2, east: 0, north: -80, level: APRON };
export interface Walker { x: number; y: number; z: number; up: number; yaw: number; pitch: number }
export interface Stood { renderer: THREE.WebGLRenderer; canvas: HTMLCanvasElement; camera: THREE.PerspectiveCamera; scene: THREE.Scene; q: Quality; planes: (Plane | Jumbo)[]; others: THREE.Object3D[]; state: Walker; hour: () => number; /** what the page says on its panel */ told: () => void; /** the terminal is walked again */ back: () => void; light?: (camera: THREE.Camera, on: boolean) => void }
interface Stand { plane: Plane; x: number; y: number; docked: boolean }

export class Depart {
  /** the outdoors is what is drawn */ outside = false; busy = false; field: Field | null = null; readonly fly: Flying; private readonly hud: FlyHud; private deck: FlightDeck | null = null; private k = 0; private readonly stands: Stand[]; private readonly veil = document.createElement('div'); private building: Promise<Field> | null = null;
  static async make(o: Stood): Promise<Depart> { return new Depart(o, await Flying.make(null)); }
  private constructor(private readonly o: Stood, fly: Flying) {
    this.fly = fly; this.stands = (o.planes.filter((p) => 'deck' in p) as Plane[]).map((plane) => ({ plane, x: plane.group.position.x, y: -plane.group.position.z, docked: plane.docked }));
    fly.core.ground(APRON, 0, 0); fly.cold = true; this.hud = new FlyHud(document.body, o.canvas, fly, () => { void this.leave(); }); this.hud.boxed = () => this.home;
    // (E with nothing at hand: into the captain's seat from anywhere in the jet, as on the jet's own page)
    fly.else = { say: 'E: into the captain’s seat', go: () => { if (fly.foot[FOOT.AFT] > 4.6 || fly.foot[FOOT.UP] < 1.5) fly.core.place(0.1, 3.2, 2.32, Math.PI, 0); fly.sit(); } };
    this.veil.className = 'fly-veil'; document.body.append(this.veil); flyHands(o.canvas, () => (this.busy ? null : fly), { escape: () => { void this.leave(); }, enter: () => { void this.runway(); } });
  }
  /** one is in a jet, or by one that was flown */
  get aboard(): boolean { return this.fly.on; }
  /** it has not left its stand, or is back on it */
  private get home(): boolean { const s = this.stands[this.k], o = this.fly.out, p = this.fly.plane?.group; return !!p && this.fly.still && Math.hypot(p.position.x - s.x, p.position.z + s.y) < 3 && Math.cos(o[OUT.HEADING]) > 0.98; }
  /** the jet of stand `k` in hand, standing there with its door open */
  private take(k: number): void {
    this.k = k; const f = this.fly, s = this.stands[k]; f.plane = s.plane; f.core.stand(s.x, s.y - Flight.middle()[0], 0); f.core.run(0); f.thrust = 0; f.door = true; f.cold = true; s.plane.docked = s.docked; s.plane.park({ east: s.x, north: s.y, up: APRON, faces: 0 });
    this.deck ??= new FlightDeck(this.o.renderer, f, s.plane.kit.words, this.o.q.plane[1] > 2048 ? 1 : 0.75, this.o.q.texAniso);
  }
  /** in the hall, once a frame after one has walked: through a jet's door? */
  enter(): boolean {
    const w = this.o.state; if (this.busy || w.up || Math.abs(w.z - SILL) > 0.3) return false;
    const k = this.stands.findIndex((s) => { const x = s.x - w.x, a = s.y - w.y; return x < 0.75 && x > -1 && a > 2.6 && a < 25; }); if (k < 0) return false;
    this.take(k); const s = this.stands[k]; this.fly.stand(s.x - w.x, s.y - w.y, 2.32, (w.yaw + 180) / R, w.pitch / R); this.hud.show(true); void this.outdoors(); this.o.told(); return true;
  }
  /** once a frame while one is in a jet; true: it has drawn the picture itself */
  frame(dt: number): boolean {
    const { fly: f, o } = this; if (this.busy) { if (this.outside) this.draw(0); return this.outside; }
    f.step(dt, o.camera); this.hud.update(dt); this.deck?.frame(dt);
    if (!this.outside) {
      const s = this.stands[this.k], w = o.state, p = f.foot; w.x = s.x - p[FOOT.X]; w.y = s.y - p[FOOT.AFT]; w.z = APRON + p[FOOT.UP]; w.up = 0; w.yaw = (p[FOOT.YAW] * R + 180) % 360; w.pitch = p[FOOT.PITCH] * R;
      if (!f.walking) void this.go(); else if (p[FOOT.X] > 0.95 && p[FOOT.UP] > 1.5) this.out(); return false;
    }
    if (f.walking && this.home) { void this.go(false); } else if (!this.home) { this.stands[this.k].plane.docked = false; }
    this.draw(dt); return true;
  }
  /** out through its door, into the terminal (or down its stairs) */
  private out(): void { this.fly.on = this.fly.walking = false; this.fly.let(); this.hud.show(false); this.hud.tell(''); this.o.back(); this.o.told(); }
  private draw(dt: number): void {
    const { o, field } = this, f = field!, c = o.camera, h = o.hour(); if (f.hour !== h) f.setHour(h); f.begin(); const sky = { sun: f.sun, hemi: f.sky.hemi, night: f.night, fill: f.fill }; for (const p of o.planes) { p.lamps = 1; p.update(c, sky); }
    viewCull.update(c, o.q.shadowCascades > 0 ? f.sun.position : null); fillCopies(c.position); o.renderer.info.reset(); o.light?.(c, true); f.render(dt); o.light?.(c, false);
  }
  private outdoors(): Promise<Field> {
    return this.building ??= (async () => {
      const { o, fly } = this, f = new Field(o.renderer, o.camera, o.q, [-40, 125, -225, 225], false, LIE); await f.light(); f.scene.add(await terminal(f.shared, o.q)); f.size();
      const r = f.runway; fly.way = r.way; fly.core.runway(r.east, r.north, r.way, r.long, r.level); fly.core.tower(-60, -40, 38); fly.core.air(Math.PI * 1.5, 0, 0.15);
      // (what is solid: the terminal and its links; the jets that are not flown, each a body and a pair of wings)
      fly.core.walls(solid_boxes()); return this.field = f;
    })();
  }
  private async dark(on: boolean): Promise<void> { this.veil.classList.toggle('on', on); await new Promise((d) => { setTimeout(d, 260); }); }
  /** the picture changed for the other one: the jets and what stands by them go along */
  private swap(out: boolean): void {
    const { o } = this, to = out ? this.field!.scene : o.scene; for (const p of o.planes) for (const q of p.parts) { q.visible = true; to.add(q); } for (const q of o.others) { q.visible = true; to.add(q); }
    o.camera.near = out ? 0.05 : 0.08; o.camera.far = out ? 90000 : 400; if (!out) o.camera.fov = 66; o.camera.updateProjectionMatrix(); this.outside = out;
  }
  /** outdoors and back in */
  private async go(out = true, then?: () => void): Promise<void> {
    if (this.busy) return; this.busy = true; this.fly.let(); const dark = this.dark(true);
    try { if (out) await this.outdoors(); await dark; if (!out) { this.take(this.k); } then?.(); if (out !== this.outside) this.swap(out); this.fly.cold = !out; if (out) { this.walls(); this.fly.step(0, this.o.camera); this.draw(0); this.draw(0.016); } } catch (e) { console.error('the outdoors', e); this.fly.no = 'The outdoors did not load'; this.fly.rise(); } finally { this.busy = false; await this.dark(false); this.o.told(); }
  }
  /** the jets left behind are solid too */
  private walls(): void {
    const b: number[] = [...solid_boxes()]; for (const p of this.o.planes) { if (p === this.fly.plane) continue; const x = p.group.position.x, y = -p.group.position.z, big = !('deck' in p), [w, long, wing, at, deep] = big ? [3.2, 72, 30, 22, 26] : [1.5, 35, 12.4, 14, 8]; b.push(x - w, y - long, x + w, y, APRON, APRON + (big ? 9 : 4.5), x - wing, y - at - deep, x + wing, y - at, APRON + (big ? 3 : 1.2), APRON + (big ? 7 : 2.6)); } this.fly.core.walls(new Float32Array(b));
  }
  /** at the runway's end, ready to go */
  async runway(): Promise<void> { const f = this.fly; await this.go(true, () => { const r = this.field!.runway; f.walking = false; f.core.seat(true); f.view = f.view || 0; f.core.stand(r.east + Math.sin(r.way) * 12, r.north + Math.cos(r.way) * 12, r.way); f.thrust = 0; f.door = false; this.stands[this.k].plane.docked = false; this.hud.show(true); }); }
  /** back at its gate, one stands behind the seats */
  async leave(): Promise<void> { if (!this.fly.on) return; await this.go(false, () => { this.fly.stand(0.1, 3.3, 2.32, 0, 0); this.hud.show(true); }); }
  /** to a place of the terminal from wherever one is: nothing is flown any more */
  async drop(): Promise<void> { if (!this.fly.on) return; if (this.outside) await this.go(false); this.out(); }
  size(): void { this.field?.size(); }
}
