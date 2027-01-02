// The driver's seat, the browser's side of it: events in, the camera out. What a key or the mouse does, what is under the pointer and where the eye is are
// decided in Rust (wasm/accra-train hands.rs; it was all here until 29 Dec 2026). The keys drive from the seat and from outside; the mouse works the desk in
// the seat: a lever is dragged, a switch turned a step by a click or the wheel, a button is in while it is held.
import { trainKey } from './keys';
import * as THREE from 'three';
import * as K from '../wasm/train/accra_train.js';
import { floats, type PesaDesk } from './pesaDesk';

/** the controls by number (drive.rs `ctl`) */
export const CTL = { power: 0, valve: 1, reverser: 2, hold: 3, emergency: 4, vigil: 5, desk: 6, start: 7, stop: 8, parkOn: 9, parkOff: 10, mag: 11, sand: 12, doorL: 13, doorShut: 14, doorR: 15, hornHi: 16, hornLo: 17, head: 18, cab: 19, saloon: 20, dim: 21, wiper: 22, heat: 23, test: 24, pedal: 25, speak: 26, wash: 27, blind: 28 } as const;
/** the driving's block (drive.rs `out`) */
export const OUT = { kmh: 0, acc: 1, rpm: 2, gear: 4, pull: 5, brake: 6, cyl: 8, pipe: 10, main: 11, doorL: 12, doorR: 13, doors: 14, lamps: 15, warn: 16, lock: 17, limit: 18, toStop: 22, err: 23, clock: 24, grade: 27, live: 28, late: 32, allowed: 33, cab: 34, wiper: 35 } as const;
/** what a key asks of the page (hands.rs `does`) */
const DOES = { seat: 2, ends: 3, rerail: 4 } as const;
/** the keys, for the page to list */
export const KEYS: [string, string][] = [['\u2191 \u2193 or W S', 'go and stop'], ['\u2193, once stopped', 'go backwards; then \u2191 stops it'], ['\u2190 \u2192', 'look round, in the seat'], ['I', 'stop the engines, or start them'], ['C', 'the camera: the seat, from behind, cinematic'], ['N', 'off the rails: put it back on'], ['T', 'change ends, standing'], ['A D', 'train brake: off, on'], ['R', 'direction, forward or back; W and S then work the lever'], ['1 2 3', 'doors: left, close, right'], ['Q', 'vigilance'], ['E G', 'horn, high and low'], ['H', 'head lamps'], ['X', 'sand'], ['- =', 'speed hold'], ['Backspace', 'emergency brake'], ['B', 'sun blind']];

export class CabHands {
  private readonly core = new K.CabHands();
  private readonly car = this.core.car_ptr(); private readonly view = this.core.view_ptr();
  private readonly codes = new Map(K.cab_keys().split('\n').map((c, k) => [c, k]));
  /** the seat's car, where it stands */
  readonly frame = new THREE.Matrix4(); private readonly eye = new THREE.Matrix4(); private look = '';
  /** `said`: a control was touched and how it stands; `asks`: a key for the page (the seat, the other end) */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly desk: PesaDesk, private readonly drive: K.Driving, private readonly said: (what: string) => void, private readonly asks: (what: 'seat' | 'ends' | 'rerail') => void) {
    canvas.addEventListener('pointerdown', this.down); canvas.addEventListener('pointermove', this.move); canvas.addEventListener('pointerup', this.up); canvas.addEventListener('pointercancel', this.up);
    canvas.addEventListener('wheel', this.wheel, { passive: false });
    addEventListener('keydown', this.key, true); addEventListener('keyup', this.unkey); addEventListener('blur', this.blur);
  }
  dispose(): void { const c = this.canvas; c.removeEventListener('pointerdown', this.down); c.removeEventListener('pointermove', this.move); c.removeEventListener('pointerup', this.up); c.removeEventListener('pointercancel', this.up); c.removeEventListener('wheel', this.wheel); removeEventListener('keydown', this.key, true); removeEventListener('keyup', this.unkey); removeEventListener('blur', this.blur); this.core.free(); }
  get seated(): boolean { return this.core.seated(); }
  /** the control under the pointer (-1: none) */
  get under(): number { return this.core.under(); }
  sit(on: boolean): void { this.core.sit(on); this.canvas.style.cursor = this.look = ''; }
  /** where the driver looks (rad), for a view set by hand */
  aim(yaw: number, pitch: number, fov = 0): void { this.core.aim(yaw, pitch, fov); }
  /** a key as if it were pressed or let go (the buttons on the screen) */
  press(code: string, down: boolean): void { const k = this.codes.get(code); if (k !== undefined) this.core.key(this.drive, k, down); }
  /** the control at a place in the view (-1 to 1 each way) */
  at(x: number, y: number): number { return this.core.at(this.desk.live, x, y); }

  private x = 0; private y = 0;
  private place(ev: PointerEvent): void { const r = this.canvas.getBoundingClientRect(); this.x = ((ev.clientX - r.left) / r.width) * 2 - 1; this.y = 1 - ((ev.clientY - r.top) / r.height) * 2; }
  private readonly down = (ev: PointerEvent): void => { if (!this.seated || ev.button !== 0 || !this.desk.live) return; this.canvas.setPointerCapture(ev.pointerId); this.place(ev); this.core.down(this.drive, this.desk.live, this.x, this.y, ev.clientY); };
  private readonly move = (ev: PointerEvent): void => { if (!this.seated) return; this.place(ev); this.core.moved(this.drive, this.x, this.y, ev.clientY, ev.movementX, ev.movementY, this.canvas.clientHeight); };
  private readonly up = (): void => this.core.up(this.drive);
  private readonly wheel = (ev: WheelEvent): void => { if (!this.seated) return; ev.preventDefault(); this.core.wheel(this.drive, -Math.sign(ev.deltaY)); };
  private readonly key = (ev: KeyboardEvent): void => {
    const t = ev.target as HTMLElement; if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const k = this.codes.get(trainKey(ev.code)); if (k === undefined) return;
    // (taken before the page's own keys: in the game W walks and I takes the phone out)
    ev.preventDefault(); ev.stopImmediatePropagation(); if (ev.repeat) return;
    const does = this.core.key(this.drive, k, true); if (does === DOES.seat) this.asks('seat'); else if (does === DOES.ends) this.asks('ends'); else if (does === DOES.rerail) this.asks('rerail');
  };
  private readonly unkey = (ev: KeyboardEvent): void => { const k = this.codes.get(trainKey(ev.code)); if (k !== undefined) this.core.key(this.drive, k, false); };
  private readonly blur = (): void => this.core.blur(this.drive);

  /** a frame on: the levers the keys move, then the eye put in the cab (`frame`: the car's place) */
  update(dt: number, cam: THREE.PerspectiveCamera, frame: THREE.Matrix4): void {
    if (!this.desk.live) return;   // (the desk is made while the models load)
    this.frame.copy(frame); floats(this.car, 16).set(frame.elements);
    const now = this.core.step(this.drive, this.desk.live, dt, cam.aspect);
    if (now & 2) this.said(this.core.said(this.drive));
    if (!(now & 1)) return;
    this.eye.fromArray(floats(this.view, 16)); cam.position.setFromMatrixPosition(this.eye); cam.quaternion.setFromRotationMatrix(this.eye);
    const f = this.core.fov(); if (cam.fov !== f) { cam.fov = f; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    const c = now & 4 ? 'pointer' : 'grab'; if (c !== this.look) this.canvas.style.cursor = this.look = c;
  }
}
