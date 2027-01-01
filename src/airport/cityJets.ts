// The jets at Kotoka, in the city itself (docs/worklog/airport-session.md). Kobina, 1 Jan 2027: "i want to play from clay desktop", and yes to the airport and its jets in the game. Three regional jets and the
// jumbo with its stairs truck stand on the apron; F at the foot of a regional jet's stairs boards it, E takes a seat, and it is flown over the city from the real runway 03/21. Everything of a jet is what its
// own page has (plane.ts, jumbo.ts, fly.ts, flyHud.ts, flightDeck.ts, wasm/accra-flight); what is here is the city's side: where they stand, the ground and the roofs under the one that is flown, the player
// carried along with it (as a train carries them, src/rail/city.ts), and back on the ground.
//
// Axes: the city's own, metres east and north, so that the compass and the runway's heading are true.
// Cost (perf-gate; Quality.jets): away from the airport a distance a frame. Within jets[0] of it: about 20 MB fetched once and kept. Drawn: a jet 3 draws, its inside only near it (Quality.plane). Flown: the
// flight (5 us), five heights of the ground and, low down, seven of the roofs a frame. 0: nothing is fetched and nothing is there.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { Flight } from '../wasm/flight/accra_flight.js';
import { FlightDeck } from './flightDeck';
import { Flying, FOOT, OUT } from './fly';
import { flyHands } from './flyHands';
import { FlyHud } from './flyHud';
import type { Jumbo } from './jumbo';
import type { Plane, PlaneSky } from './plane';
import { RunwayLamps, type RunwayAt } from './runwayLamps';

/** how the terminal's own axes lie in the city: where its middle is, the cosine and sine of its turn (docs/worklog/airport-session.md) */
const AT = { c: 0.3866521816, s: 0.922225618, e: 5233.8 - 32.78, n: -894.2 - 180.69, du: 188, dv: 55.28 } as const;
/** the way a jet points that looks at the terminal (rad, clockwise from north) */
const FACES = Math.atan2(-AT.s, AT.c);
export const inCity = (x: number, y: number): [number, number] => { const u = x + AT.du, v = y + AT.dv; return [AT.e + u * AT.c - v * AT.s, AT.n + u * AT.s + v * AT.c]; };
/** nose to the terminal, between its bridges (they come down to 4 m over this apron), and the remote stands */
const STANDS = [{ id: 'harmattan', x: 22, y: -114 }, { id: 'royal', x: 95, y: -114 }, { id: 'trotro', x: 168, y: -114 }] as const, JUMBO = { id: 'royal', x: -150, y: -124 } as const, TRUCK = { x: -160.56, y: -133.18 } as const;
/** the real runway's ends, north and south; 21 is the way the wind asks for nearly all the year, and it goes out over the sea */
const NORTH = [6481, 1007.6] as const, SOUTH = [5186.3, -2135.1] as const, WIDE = 60;
/** the foot of a regional jet's stairs in its model (to its left, aft of the nose), how near one must be, and where one is set down */
const FOOT_AT = [4.6, 3.3] as const, REACH = 2.6;
/** the jets' numbers among what carries the player (the trains' own start at 0) */
const CARRIES = 100, NEAR = 320;
const HAND = Math.PI * 2;

export interface JetsHost {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; q: Quality; over: HTMLElement;
  /** the ground as it is drawn (m) */ ground(x: number, y: number): number;
  /** the highest roof within 3 m (-Infinity none) */ roof(x: number, y: number): number;
  sky(): PlaneSky;
  /** the player on foot: east, north, height, or none */ walker(out: THREE.Vector3): boolean;
  /** the keys and the view are the jet's, or given back */ hands(on: boolean): void;
  /** set down on foot: east, north, height, the way one looks (rad, clockwise from north) */ down(x: number, y: number, z: number, heading: number): void;
  tell(text: string, seconds: number): void;
  /** the game is being played; and it stands still behind a menu */ playing(): boolean; paused(): boolean;
}
interface Stood { plane: Plane; x: number; y: number; z: number; way: number; home: readonly [number, number]; away: boolean }

export class CityJets {
  private state: 'off' | 'coming' | 'here' | 'none' = 'off'; private fly: Flying | null = null; private hud: FlyHud | null = null; private deck: FlightDeck | null = null; private lamps: RunwayLamps | null = null;
  private readonly stood: Stood[] = []; private jumbo: Jumbo | null = null; private truck: THREE.Group | null = null; private k = -1; private by = -1; private said = -1; private shown = false; private busy = false; private wait = 0; private fov = 60;
  private readonly veil = document.createElement('div'); private readonly at = new THREE.Vector3(); private readonly runway: RunwayAt; private readonly low = new Float32Array(7); private sent = 0; private was = '';
  private readonly mid = inCity(22, -114);
  constructor(private readonly h: JetsHost) {
    const long = Math.hypot(SOUTH[0] - NORTH[0], SOUTH[1] - NORTH[1]); this.runway = { east: NORTH[0], north: NORTH[1], way: Math.atan2(SOUTH[0] - NORTH[0], SOUTH[1] - NORTH[1]) + HAND, long, wide: WIDE, level: 0 }; this.group.name = 'jets'; h.scene.add(this.group); this.veil.className = 'fly-veil'; document.body.append(this.veil);
  }
  /** the player is in one */ get aboard(): boolean { return this.fly?.on === true; }
  /** and at its controls */ get seated(): boolean { return this.busy || (this.aboard && !this.fly!.walking); }
  /** the eye's near plane, which aboard is a hand away */ get near(): number { return this.aboard ? 0.05 : Infinity; }

  // ---- what stands there
  private async bring(): Promise<void> {
    this.state = 'coming'; const { q, scene, renderer, camera } = this.h, art = [q.plane[0], Math.min(q.plane[1], q.jets[1]), q.plane[2], q.plane[3], q.plane[4]] as const;
    try {
      const [{ Plane, PlaneKit }, { Jumbo, JumboKit }, { truck }] = await Promise.all([import('./plane'), import('./jumbo'), import('./truck')]), kit = await PlaneKit.load(renderer, q.texAniso), fly = this.fly = await Flying.make(null), made: THREE.Object3D[] = [];
      for (const s of STANDS) { const [x, y] = inCity(s.x, s.y), plane = new Plane(kit, s.id, art, q.texAniso, { east: x, north: y, up: this.h.ground(x, y), faces: THREE.MathUtils.radToDeg(FACES) }), o: Stood = { plane, x, y, z: 0, way: FACES, home: [x, y], away: false }; this.stood.push(o); this.settle(o); made.push(...plane.parts); }
      { const [x, y] = inCity(JUMBO.x, JUMBO.y), [tx, ty] = inCity(TRUCK.x, TRUCK.y), up = this.h.ground(x, y); this.jumbo = new Jumbo(await JumboKit.load(renderer, q.texAniso, kit), JUMBO.id, art, q.texAniso, { east: x, north: y, up, faces: THREE.MathUtils.radToDeg(FACES) }); made.push(...this.jumbo.parts);
        this.truck = await truck(renderer, q.texAniso, { east: tx, north: ty, up: this.h.ground(tx, ty) }); if (this.truck) { this.truck.rotation.y += -FACES; this.truck.updateMatrixWorld(true); made.push(this.truck); } }
      // (its lamps lie on the ground, which is not level: 56 to 62 m)
      this.runway.level = this.h.ground(NORTH[0] + Math.sin(this.runway.way) * 300, NORTH[1] + Math.cos(this.runway.way) * 300); this.lamps = new RunwayLamps(this.runway, (x, y) => Math.max(0, this.h.ground(x, y))); made.push(this.lamps.points);
      const r = this.runway, c = fly.core; fly.way = r.way; c.runway(r.east, r.north, r.way, r.long, r.level); /* (no steady wind: the flight's own tests of standing still read the speed through the air) */ c.air(0, 0, 0.2); { const [x, y] = inCity(-20, 60); c.tower(x, y, this.h.ground(x, y) + 45); }
      this.hud = new FlyHud(this.h.over, renderer.domElement, fly, () => { void this.leave(); }); this.hud.boxed = () => this.home; fly.else = { say: 'E: into the captain’s seat', go: () => { if (fly.foot[FOOT.AFT] > 4.6 || fly.foot[FOOT.UP] < 1.5) fly.core.place(0.1, 3.2, 2.32, Math.PI, 0); fly.sit(); } };
      flyHands(renderer.domElement, () => (this.busy || this.h.paused() ? null : fly), { escape: () => { void this.leave(); }, enter: () => { void this.line(); } }, true);
      // (their programs made before they are first drawn, and for the buffer the city is drawn into: warm.ts)
      const sky = this.h.sky(); for (const p of this.all) p.update(camera, sky); const g = new THREE.Group(); g.add(...made); await renderer.compileAsync(g, camera, scene); for (const o of made) { o.visible = false; this.group.add(o); } this.parts.push(...made); this.state = 'here';
    } catch (e) { console.error('the jets', e); this.state = 'none'; }
  }
  /** in the scene from the start: what comes into it later keeps the shadow it says it casts (src/render/lighting) */ private readonly group = new THREE.Group();
  private readonly parts: THREE.Object3D[] = [];
  private get all(): (Plane | Jumbo)[] { return this.jumbo ? [...this.stood.map((s) => s.plane), this.jumbo] : this.stood.map((s) => s.plane); }
  /** the flight's ground is the city's where the jet is: a plane through four heights round it, the sea at nought */
  private lay(x: number, y: number): void { const g = (a: number, b: number): number => Math.max(0, this.h.ground(a, b)), d = 9, e = g(x + d, y), w = g(x - d, y), n = g(x, y + d), s = g(x, y - d); this.fly!.core.ground((g(x, y) * 2 + e + w + n + s) / 6, (e - w) / (2 * d), (n - s) / (2 * d)); }
  /** a jet put down on its wheels where it is said to be, with its nose at x, y */
  private settle(o: Stood): void {
    const f = this.fly!, a = Flight.middle()[0], x = o.x - Math.sin(o.way) * a, y = o.y - Math.cos(o.way) * a; f.plane = o.plane; this.lay(x, y); f.core.stand(x, y, o.way); f.core.hands(1, false, 0, 0, 0, 0, 1, 0); for (let i = 0; i < 8; i++) f.core.run(0.2); f.thrust = 0; f.views(); f.door = true; f.cold = true; o.plane.docked = false; o.plane.move(this.m.fromArray(new Float32Array(f.body)), 1, true); o.z = o.plane.group.matrixWorld.elements[13];
  }
  private readonly m = new THREE.Matrix4();
  private get home(): boolean { const o = this.stood[this.k], f = this.fly; if (!o || !f?.still) return false; const e = o.plane.group.matrixWorld.elements; return Math.hypot(e[12] - o.home[0], -e[14] - o.home[1]) < 3; }

  // ---- in and out
  /** a place of a jet's model in the city: to its left, aft of its nose */
  private spot(o: Stood, left: number, aft: number): [number, number] { const s = Math.sin(o.way), c = Math.cos(o.way); return [o.x - s * aft - c * left, o.y - c * aft + s * left]; }
  /** F pressed: true, it was for a jet's door */
  use(): boolean { if (this.by < 0 || this.aboard || this.busy) return false; void this.board(this.by); return true; }
  private async board(k: number): Promise<void> {
    await this.swap(() => { const o = this.stood[k], f = this.fly!; this.k = k; this.settle(o); this.deck ??= new FlightDeck(this.h.renderer, f, o.plane.kit.words, this.h.q.plane[1] > 2048 ? 1 : 0.75, this.h.q.texAniso); this.fov = this.h.camera.fov; this.h.hands(true); f.stand(0.35, 3.3, 2.32, 0, 0); this.hud!.show(true); this.h.tell('', 0); });
  }
  /** out by its door, and down its stairs */
  private out(): void {
    const o = this.stood[this.k], f = this.fly!; if (!f.still) { f.core.place(0.35, 3.3, 2.32, 0, 0); return; } this.keep(o); f.on = f.walking = false; f.let(); this.hud!.show(false); this.h.camera.fov = this.fov; this.h.camera.updateProjectionMatrix();
    const [x, y] = this.spot(o, FOOT_AT[0], FOOT_AT[1]); this.k = -1; this.said = -1; this.h.hands(false); this.h.down(x, y, this.h.ground(x, y), o.way - Math.PI / 2);
  }
  /** where it has been left */
  private keep(o: Stood): void { const e = o.plane.group.matrixWorld.elements; o.x = e[12]; o.y = -e[14]; o.z = e[13]; o.way = this.fly!.out[OUT.HEADING]; o.away = Math.hypot(o.x - o.home[0], o.y - o.home[1]) > 3; }
  /** something changed behind a short dark */
  private async swap(what: () => void): Promise<void> {
    if (this.busy) return; this.busy = true; this.veil.classList.add('on'); await new Promise((d) => { setTimeout(d, 260); });
    try { what(); } catch (e) { console.error('the jets', e); } finally { this.busy = false; setTimeout(() => this.veil.classList.remove('on'), 120); }
  }
  /** back on its stand, one is on foot behind the seats */
  async leave(): Promise<void> { if (!this.aboard) return; await this.swap(() => { const o = this.stood[this.k]; [o.x, o.y] = o.home; o.way = FACES; o.away = false; this.settle(o); this.fly!.stand(0.1, 3.3, 2.32, 0, 0); this.hud!.show(true); }); }
  /** at the runway's end, ready to go */
  async line(): Promise<void> {
    if (!this.aboard) return; await this.swap(() => { const f = this.fly!, r = this.runway, x = r.east + Math.sin(r.way) * 30, y = r.north + Math.cos(r.way) * 30; this.lay(x, y); f.walking = false; f.core.seat(true); f.core.stand(x, y, r.way); f.thrust = 0; f.door = false; f.cold = false; f.plane!.move(this.m.fromArray(new Float32Array(f.body)), 1, true); this.hud!.show(true); });
  }

  // ---- a frame
  /** after the game has set its own camera, before anything asks where that is */
  frame(dt: number): void {
    const c = this.h.camera, d = Math.hypot(c.position.x - this.mid[0], -c.position.z - this.mid[1]), far = this.h.q.jets[0]; if (this.state === 'off') { if (d < far) void this.bring(); return; } if (this.state !== 'here') return;
    if (this.aboard && !this.h.playing()) { const o = this.stood[this.k]; this.keep(o); this.fly!.on = this.fly!.walking = false; this.fly!.let(); this.hud!.show(false); this.k = -1; c.fov = this.fov; c.updateProjectionMatrix(); this.h.hands(false); }
    const f = this.fly!; if (this.aboard && !this.busy) this.ride(f, dt); else if (!this.aboard) this.ask(dt);
    // (the lamps are seen for miles; the jets, 36 m long, from as far as they are fetched)
    const p = c.position, show = this.aboard || d < far * 1.15; if (show !== this.shown) { this.shown = show; for (const o of this.parts) o.visible = show; } if (!show) return;
    const sky = this.h.sky(); for (const a of this.all) { a.lamps = 1; a.update(c, sky); } this.lamps!.update(sky.night, this.h.renderer.domElement.height);
    for (const o of this.stood) if (o.away && o !== this.stood[this.k] && Math.hypot(p.x - o.x, p.z + o.y) > 2000) { [o.x, o.y] = o.home; o.way = FACES; o.away = false; if (!this.aboard) this.settle(o); }
  }
  private ride(f: Flying, dt: number): void {
    const e = f.plane!.group.matrixWorld.elements, a = Flight.middle()[0], up = f.out[OUT.GROUND]; this.lay(e[12] - e[8] * a, -e[14] + e[10] * a);
    // (the roofs under its nose, tips and tail, while there is anything as tall)
    if (up < 260 && f.out[OUT.SPEED] > 20) { const r = f.core.reach(); for (let i = 0; i < 7; i++) this.low[i] = this.h.roof(r[i * 2], r[i * 2 + 1]); } else this.low.fill(-Infinity); f.core.roofs(this.low);
    const sitting = !f.walking; if (sitting) f.cold = false; f.step(this.h.paused() ? 0 : dt, this.h.camera); this.hud!.update(dt); this.deck?.frame(dt); this.h.camera.updateMatrixWorld();
    if (f.walking && f.foot[FOOT.X] > 0.95 && f.foot[FOOT.UP] > 1.5) this.out();
  }
  /** is the player at the foot of one's stairs? ten times a second */
  private ask(dt: number): void {
    if ((this.wait -= dt) > 0) return; this.wait = 0.1; this.by = -1; if (!this.h.walker(this.at)) return; const p = this.at;
    for (let k = 0; k < this.stood.length; k++) { const [x, y] = this.spot(this.stood[k], FOOT_AT[0], FOOT_AT[1]); if (Math.hypot(p.x - x, p.y - y) < REACH && Math.abs(p.z - this.stood[k].z) < 4) this.by = k; }
    if (this.by !== this.said) { this.said = this.by; if (this.by >= 0) this.h.tell('F: board the jet', 3); }
  }
  /** the jets near the player as what carries and what is solid (wasm/accra-phys train.rs: two boxes, here the body before its middle and behind); null: as they were */
  solid(now = false): { r: Float64Array; aboard: number } | null {
    if (this.state !== 'here') return null; if (!now && performance.now() < this.sent) return null; this.sent = performance.now() + 50;
    const c = this.h.camera.position, l: Stood[] = []; for (let k = 0; k < this.stood.length; k++) { const o = this.stood[k]; if (k === this.k || Math.hypot(c.x - o.x, c.z + o.y) < NEAR) l.push(o); }
    const key = l.map((o) => { const e = o.plane.group.matrixWorld.elements; return `${e[12].toFixed(2)},${e[13].toFixed(2)},${e[14].toFixed(2)}`; }).join('|') + this.k; if (key === this.was && !now) return null; this.was = key;
    const r = new Float64Array(l.length * 34); l.forEach((o, i) => { const e = o.plane.group.matrixWorld.elements, at = i * 34, mine = o === this.stood[this.k] && this.aboard;
      // (the model's nose is at 0 and looks along +z; a train's car has x to its own nose)
      for (const s of [1, -1]) { const q = at + (s > 0 ? 0 : 16); for (let j = 0; j < 3; j++) { r[q + j] = e[8 + j] * s; r[q + 4 + j] = e[4 + j]; r[q + 8 + j] = -e[j] * s; r[q + 12 + j] = e[12 + j] - e[8 + j] * 18 + e[4 + j] * 0.9; } r[q + 15] = 1; } r[at + 32] = mine ? this.fly!.out[OUT.SPEED] : 0; r[at + 33] = CARRIES + this.stood.indexOf(o); });
    return { r, aboard: this.aboard ? CARRIES + this.k : -1 };
  }
  /** for the checks (window.__accra.jets) */
  stats(): Record<string, unknown> { return { state: this.state, shown: this.shown, by: this.by, aboard: this.k, at: this.stood.map((s) => [+s.x.toFixed(1), +s.y.toFixed(1), +s.z.toFixed(2)]), out: this.fly ? Array.from(this.fly.out).map((v) => +v.toFixed(2)) : null, walking: this.fly?.walking }; }
  get flight(): Flying | null { return this.fly; }
}
/** what carries the player, of two sources: each told only when something of it changed, the physics always told of all */
export function carried(a: () => { solid(now?: boolean): { r: Float64Array; aboard: number } | null; struck(i: number, kg: number, met: number): void } | null, b: () => CityJets | null): { solid(now?: boolean): { r: Float64Array; aboard: number } | null; struck(i: number, kg: number, met: number): void } {
  const none = { r: new Float64Array(0), aboard: -1 }; let was: { r: Float64Array; aboard: number } = none, has: { r: Float64Array; aboard: number } = none;
  return {
    solid: (now) => { const x = a()?.solid(now) ?? null, y = b()?.solid(now) ?? null; if (!x && !y) return null; if (x) was = { r: x.r.slice(), aboard: x.aboard }; if (y) has = { r: y.r.slice(), aboard: y.aboard }; const r = new Float64Array(was.r.length + has.r.length); r.set(has.r); r.set(was.r, has.r.length); return { r, aboard: has.aboard >= 0 ? has.aboard : was.aboard }; },
    struck: (i, kg, met) => { if (i < CARRIES) a()?.struck(i, kg, met); },
  };
}
