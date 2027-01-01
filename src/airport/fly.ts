// The regional jet flown (docs/research/flying): the hands on it, and what of it goes to the picture. How it flies, its help and its cameras are wasm/accra-flight; nothing is worked out here but which key
// is down. Kobina, 1 Jan 2027: "since it's a game we should[n't] take too long on tarmac to lift off".
import * as THREE from 'three';
import init, { Flight } from '../wasm/flight/accra_flight.js';
import type { Plane } from './plane';

export const OUT = { SPEED: 0, CLIMB: 1, HEIGHT: 2, GROUND: 3, HEADING: 4, PITCH: 5, BANK: 6, ALPHA: 7, SLIP: 8, LOAD: 9, PATH: 10, ENGINE: 11, GEAR: 13, FLAPS: 14, SPOILERS: 15, AILERON: 16, ELEVATOR: 17, RUDDER: 18, TRIM: 19, WHEELS: 20, SQUASH: 21, ROLLED: 24, STEER: 25, STALLED: 26, WRECKED: 27, SINK: 28, THRUST: 29, PHASE: 30, LIFTOFF: 31, FLAPS_MOST: 32, ACROSS: 33, ALONG: 34, GLIDE: 35, TRACK: 36, REVERSE: 37, LEVER: 38, N: 40 } as const;
export const CTL = { PARK: 8, PILOT: 10, DIM: 31, FLOOD: 32, DOME: 33 } as const;
/** what the flight deck tells the page (wasm/accra-flight hands.rs `told`) */
export const TOLD = { LET_GO: 1, WARNS: 2, CLICK: 4, REFUSED: 8 } as const;
const IN = { BANK: 0, PITCH: 1, RUDDER: 2, THRUST: 3, BRAKE: 4, GEAR: 5, FLAPS: 6, SPOILERS: 7, REVERSE: 8, TRIM: 9, N: 10 } as const;
export const HELP = { STICK: 1, FLAPS: 2, LAND: 4, LIFT: 8, PATH: 16, MOST: 31 } as const;
export const EVENT = { TOUCH: 1, LIFT: 2, SCRAPE: 4, CRASH: 8, GEAR: 16, STALL: 32 } as const;
/** on foot: where one is (wasm/accra-flight aboard.rs) */
export const FOOT = { X: 0, AFT: 1, UP: 2, YAW: 3, PITCH: 4, EYE: 5, HAND: 6, N: 7 } as const;
export const HAND = { NONE: 0, LEFT: 1, RIGHT: 2, DOOR: 3 } as const;
const ON_FOOT = 5, TUG = 2.5;
export const VIEWS = ['Seat', 'Behind', 'Wing window', 'Cinematic', 'Tower'] as const;
const HELD = new Set(['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyB', 'Space', 'PageUp', 'PageDown']);
const PAD = { view: 3, gear: 0, flaps: 13, flapsUp: 12, brake: 1 } as const;
let mem: WebAssembly.Memory | null = null;

/** the flight's program, fetched once */
export async function flightReady(): Promise<void> { mem ??= (await init()).memory; }
export class Flying {
  readonly core: Flight; out!: Float32Array; foot!: Float32Array; /** how each part of the flight deck stands: four numbers each */ parts!: Float32Array; private input!: Float32Array; private mat!: Float32Array; private cam!: Float32Array; private readonly keys = new Set<string>(); private readonly m = new THREE.Matrix4();
  /** the jet is drawn from here; `walking`: one is on foot in it or by it, not in a pilot's seat */ on = false; walking = false; private open = true; private run = false; /** why what was asked was not done; the page says it */ no = ''; view = 1; /** what E does with nothing at hand, where the page has something (and how it says so) */ else: { say: string; go: () => void } | null = null; /** ↓ lifts the nose, as a yoke pulled does */ pulls = true; private lookX = 0; private lookY = 0; private far = 1; private idle = 0; private held = 0; private tug = false; /** the pointer has a control in its hand */ holds = false; happened = 0; told = 0; /** touch: bank, pitch, -1 to 1 */ readonly stick: [number, number] = [0, 0];
  static async make(plane: Plane | null): Promise<Flying> { await flightReady(); return new Flying(plane); }
  /** the jet being flown or walked; another can be taken while nobody is in one */ plane: Plane | null;
  private constructor(plane: Plane | null) {
    this.plane = plane;
    this.core = new Flight(); this.views();
  }
  /** what is read straight out of the flight's memory: again when that has grown (another flight made, the deck's letters handed over) */
  views(): void {
    const b = mem!.buffer, at = (p: number, n: number): Float32Array => new Float32Array(b, p, n), c = this.core; this.out = at(c.out(), OUT.N); this.input = at(c.input(), IN.N); this.foot = at(c.foot(), FOOT.N); this.mat = at(c.body(), 16); this.cam = at(c.view(), 16); this.parts = at(c.parts(), 47 * 4);
  }
  /** the list the deck's screens are written into */ written(n: number): Float32Array { return new Float32Array(mem!.buffer, this.core.written(), n * 16); }
  /** `n` numbers of the flight's own, where they are */ numbers(at: number, n: number): Float32Array { return new Float32Array(mem!.buffer, at, n); }
  private get live(): boolean { return this.out.buffer === mem!.buffer; }
  /** its body's matrix as the flight has it */ get body(): Float32Array { return this.mat; }
  get thrust(): number { return this.input[IN.THRUST]; } set thrust(v: number) { this.input[IN.THRUST] = Math.min(1, Math.max(0, v)); }
  get gear(): boolean { return this.input[IN.GEAR] > 0.5; } set gear(on: boolean) { this.input[IN.GEAR] = on ? 1 : 0; }
  get help(): number { return this.core.help(); } set help(bits: number) { if (!(bits & HELP.FLAPS) && this.help & HELP.FLAPS) this.input[IN.FLAPS] = this.out[OUT.LEVER]; this.core.set_help(bits); }
  /** the flap lever by a stop; it is then the player's own */
  flaps(by: number): void { this.help &= ~HELP.FLAPS; this.input[IN.FLAPS] = Math.min(5, Math.max(0, this.input[IN.FLAPS] + by)); }
  /** the camera key, as everywhere in the game: the pilot's eyes, from behind, cinematic (and back to the eyes from the other views) */
  camera(): void { this.view = this.view === 0 ? 1 : this.view === 1 ? 3 : 0; this.lookX = this.lookY = 0; }
  /** round every view there is, the wing's window and the tower too */
  next(): void { this.view = (this.view + 1) % VIEWS.length; this.lookX = this.lookY = 0; }
  turn(x: number, y: number): void { if (this.walking) { this.core.turn(x, y); return; } this.lookX += x; this.lookY = Math.max(-1.2, Math.min(1.2, this.lookY + y)); this.idle = 0; }
  nearer(k: number): void { this.far = Math.max(0.5, Math.min(4, this.far * k)); }
  /** the way its runway runs (rad) */ way = 0; /** its engines are off: on its stand, nobody in a seat */ cold = false;
  get door(): boolean { return this.open; } set door(on: boolean) { this.open = on; this.plane?.door(on); this.core.door(on); }
  /** it stands still on its wheels */
  get still(): boolean { return this.out[OUT.SPEED] < 1 && this.out[OUT.WHEELS] >= 2; }
  /** on foot at a place of the jet: x to its left, aft of the nose, the floor there, the way one looks (rad, 0 aft, pi to the nose) */
  stand(x: number, aft: number, up: number, yaw: number, pitch: number): void { this.let(); this.on = this.walking = true; this.core.place(x, aft, up, yaw, pitch); }
  /** into a pilot's seat, from behind it */
  sit(left = true): void { this.let(); this.on = true; this.walking = false; this.core.seat(left); this.view = 0; this.lookX = this.lookY = 0; }
  /** out of it: standing still, or while the help holds the jet level, high enough */
  rise(): boolean {
    if (!this.still && !(this.out[OUT.GROUND] > 150 && this.help & HELP.STICK)) { this.no = this.out[OUT.WHEELS] ? 'Stop first' : this.help & HELP.STICK ? 'Too low to leave the seat' : 'Nobody would be flying: switch the help on first'; return false; }
    this.let(); if (this.view !== 0) this.lookX = this.lookY = 0; this.core.watch(0, this.lookX, this.lookY, 1); this.core.rise(); this.walking = true; return true;
  }
  /** what is at hand, used */
  use(): void { if (!this.walking) { this.rise(); return; } const h = this.foot[FOOT.HAND]; if (h === HAND.LEFT || h === HAND.RIGHT) this.sit(h === HAND.LEFT); else if (h === HAND.DOOR) { if (this.still) this.door = !this.open; else this.no = 'The door stays shut while it moves'; } else if (this.else) this.else.go(); else this.no = 'Nothing to use here'; }
  let(): void { this.keys.clear(); this.stick[0] = this.stick[1] = 0; this.pull(false); this.drop(); }
  private pull(on: boolean): void { if (on !== this.tug) { this.tug = on; this.core.tug(on ? TUG : 0); } }
  /** the tug has it */ get pushed(): boolean { return this.core.pushed(); }
  // ---- the pointer over the flight deck (wasm/accra-flight hands.rs): -1 to 1 across and up the view
  /** the control there, or -1 */ point(x: number, y: number, wide: number): number { return this.on && !this.walking && this.view === 0 ? this.core.point(x, y, wide) : -1; }
  grab(): boolean { if (!this.on || this.walking || this.view !== 0) return false; this.holds = this.core.grab() >= 0; return this.holds; }
  drag(x: number, y: number): void { if (this.holds) this.core.drag(x, y); }
  drop(): void { if (this.holds) { this.holds = false; this.core.drop_it(); } }
  /** the wheel: a notch of the control under the pointer, else nearer or farther */
  roll(y: number): void { if (this.view === 0) { if (!this.core.notch(y < 0 ? 1 : -1)) this.core.zoom(Math.exp(y * 0.001)); } else this.nearer(Math.exp(y * 0.001)); }
  press(control: number): void { this.core.press(control); }
  /** a key down or up; true: it was one of ours */
  key(code: string, down: boolean, shift: boolean): boolean {
    this.run = shift; if (code === 'KeyE') { if (down) this.use(); return true; } if (this.walking && /^Key[GFVC]$/.test(code)) return false;
    if (code === 'KeyS' && !this.walking) { if (down && !this.keys.has(code) && this.still && this.thrust <= 0) this.pull(true); else if (!down) this.pull(false); }
    if (HELD.has(code)) { if (down) this.keys.add(code); else this.keys.delete(code); return true; }
    if (!down) return code === 'KeyG' || code === 'KeyF' || code === 'KeyV' || code === 'KeyC';
    if (code === 'KeyG') this.gear = !this.gear; else if (code === 'KeyF') this.flaps(shift ? -1 : 1); else if (code === 'KeyC') this.camera(); else if (code === 'KeyV') this.next(); else if (code === 'KeyZ') this.press(CTL.PILOT); else return false; return true;
  }
  private strides(dt: number, has: (a: string) => number): void { const a = Math.sign(has('KeyD') + has('ArrowRight') - has('KeyA') - has('ArrowLeft')), b = Math.sign(has('KeyW') + has('ArrowUp') - has('KeyS') - has('ArrowDown')); if (a || b) { const s = ((this.run ? 3.4 : 1.5) * dt) / Math.hypot(a, b); this.core.stride(a * s, b * s); } }
  /** once a frame: the hands, the flight, the jet where it is, the camera */
  step(dt: number, camera: THREE.PerspectiveCamera): void {
    if (!this.live) this.views(); const k = this.keys, has = (a: string): number => (k.has(a) ? 1 : 0), o = this.out;
    if (this.walking) this.strides(dt, has);
    const walking = this.walking; let bank = has('ArrowRight') - has('ArrowLeft') + this.stick[0], pitch = (has('ArrowDown') - has('ArrowUp')) * (this.pulls ? 1 : -1) + this.stick[1], rudder = has('KeyD') - has('KeyA'), lever = has('KeyW') - has('KeyS'), brake = Math.max(has('KeyB'), has('Space'));
    const p = navigator.getGamepads?.()[0]; if (p) { const dz = (v = 0): number => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88), b = p.buttons; bank += dz(p.axes[0]); pitch += dz(p.axes[1]); rudder += (b[5]?.value ?? 0) - (b[4]?.value ?? 0); lever += (b[7]?.value ?? 0) - (b[6]?.value ?? 0); brake = Math.max(brake, b[PAD.brake]?.value ?? 0); this.turn(dz(p.axes[2]) * dt * 2, -dz(p.axes[3]) * dt * 1.5); let now = 0; for (const [n, i] of Object.entries(PAD)) if (b[i]?.pressed) { now |= 1 << i; if (!(this.held & (1 << i))) { if (n === 'view') this.camera(); else if (n === 'gear') this.gear = !this.gear; else if (n === 'flaps') this.flaps(1); else if (n === 'flapsUp') this.flaps(-1); } } this.held = now; }
    // (what the keys ask goes to the pilot's hands in Rust: how fast a stick goes over, the brakes, the autopilot, the mouse's own hand)
    this.core.hands(dt, !walking, bank, pitch, rudder, lever, brake, has('PageDown') - has('PageUp')); if (this.tug && !this.core.pushed()) this.tug = false;
    if (this.open && ((o[OUT.SPEED] > 0.4 && this.core.pushed()) || o[OUT.SPEED] > 1 || this.thrust > 0.05)) { this.door = false; this.no = 'Door shut'; }
    this.core.run(dt); this.happened = this.core.events(); this.told = this.core.told(); if (this.plane) { this.plane.move(this.m.fromArray(this.mat), o[OUT.GEAR]); if (!this.cold) this.plane.turn(dt * (2 + 46 * o[OUT.ENGINE])); }
    // (the view looks ahead again by itself a while after it was turned, but not from the windows)
    this.idle += dt; if (this.idle > 2.5 && this.view === 1) { const e = Math.exp(-dt * 2); this.lookX *= e; this.lookY *= e; }
    this.core.watch(walking ? ON_FOOT : this.view, this.lookX, this.lookY, this.far); const fov = this.core.look(dt); camera.matrix.fromArray(this.cam); camera.matrix.decompose(camera.position, camera.quaternion, camera.scale); if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
}
