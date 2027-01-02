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
import { shaking } from '../camera/shake';
import { Flight } from '../wasm/flight/accra_flight.js';
import { FlightDeck } from './flightDeck';
import { flightReady, Flying, FOOT, OUT } from './fly';
import { flyHands } from './flyHands';
import { FlyHud } from './flyHud';
import type { Jumbo } from './jumbo';
import type { Plane, PlaneSky } from './plane';
import { apronLights, mastsAt, type MastAt } from './apronLights';
import { JetLamps } from './jetLamps';
import { JetSounds } from './jetSounds';
import type { LocalLights } from '../render/lights';
import { RunwayLamps, type RunwayAt } from './runwayLamps';
import { hazed } from '../render/materials';
import { memory } from '../stream/memory';
import type { SettingValue } from '../data/worldEdits';

/** how the terminal's own axes lie in the city: where its middle is, the cosine and sine of its turn (docs/worklog/airport-session.md) */
const AT = { c: 0.3866521816, s: 0.922225618, e: 5233.8 - 32.78, n: -894.2 - 180.69, du: 188, dv: 55.28 } as const;
/** the way a jet points that looks at the terminal (rad, clockwise from north) */
const FACES = Math.atan2(-AT.s, AT.c);
export const inCity = (x: number, y: number): [number, number] => { const u = x + AT.du, v = y + AT.dv; return [AT.e + u * AT.c - v * AT.s, AT.n + u * AT.s + v * AT.c]; };
/** nose to the terminal, between its bridges (they come down to 4 m over this apron), and the remote stands */
const STANDS = [{ id: 'harmattan', x: 22, y: -114 }, { id: 'royal', x: 95, y: -114 }, { id: 'trotro', x: 168, y: -114 }] as const, JUMBO = { id: 'royal', x: -150, y: -124 } as const, TRUCK = { x: -160.56, y: -133.18 } as const;
/** one of the aircraft as the editor has it (src/editor/modules/jets.tsx): where its nose is, east and north, the way it points (degrees clockwise from north), its airline, whether it is there at all */
export interface JetPlace { key: string; name: string; airline: string; x: number; y: number; faces: number; hidden: boolean; jumbo: boolean }
/** where they stand, with what the editor changed (world.json `settings.jets`: `<key>.x`, `.y`, `.faces`, `.airline`, `.hidden`) */
export function jetPlaces(doc: Record<string, SettingValue> | undefined): JetPlace[] {
  const d = doc ?? {}, num = (k: string, or: number): number => (typeof d[k] === 'number' ? d[k] as number : or), one = (key: string, name: string, o: { id: string; x: number; y: number }, jumbo: boolean): JetPlace => { const [x, y] = inCity(o.x, o.y); return { key, name, airline: String(d[`${key}.airline`] ?? o.id), x: num(`${key}.x`, x), y: num(`${key}.y`, y), faces: num(`${key}.faces`, (THREE.MathUtils.radToDeg(FACES) + 360) % 360), hidden: d[`${key}.hidden`] === true, jumbo }; };
  return [...STANDS.map((s, i) => one(`jet${i + 1}`, `Regional jet ${i + 1}`, s, false)), one('jumbo', 'Jumbo and its stairs', JUMBO, true)];
}
/** the real runway's ends, north and south; 21 is the way the wind asks for nearly all the year, and it goes out over the sea */
const NORTH = [6481, 1007.6] as const, SOUTH = [5186.3, -2135.1] as const, /* (as the city lays it: pipeline roads.py, where the map gives a runway no width) */ WIDE = 45;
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
  /** the city's road paint, its places the world's own */ paint: THREE.Material | null; /** the city's haze */ haze: { value: number }; /** the game's lamps (none: Low) */ lights: LocalLights | null; /** what the editor changed of them */ doc(): Record<string, SettingValue> | undefined;
  /** the game is being played; and it stands still behind a menu */ playing(): boolean; paused(): boolean;
}
interface Stood { plane: Plane; x: number; y: number; z: number; way: number; home: readonly [number, number]; faces: number; hidden: boolean; away: boolean }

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
      const places = jetPlaces(this.h.doc()); for (const s of places) { if (s.jumbo) continue; const { x, y } = s, way = THREE.MathUtils.degToRad(s.faces), plane = new Plane(kit, s.airline, art, q.texAniso, { east: x, north: y, up: this.h.ground(x, y), faces: s.faces }), o: Stood = { plane, x, y, z: 0, way, home: [x, y], faces: way, hidden: s.hidden, away: false }; this.stood.push(o); this.settle(o); made.push(...plane.parts); }
      { const s = places[places.length - 1]; this.jumbo = new Jumbo(await JumboKit.load(renderer, q.texAniso, kit), s.airline, art, q.texAniso, { east: s.x, north: s.y, up: this.h.ground(s.x, s.y), faces: s.faces }); made.push(...this.jumbo.parts);
        this.truck = await truck(renderer, q.texAniso, { east: s.x, north: s.y, up: 0 }); if (this.truck) made.push(this.truck); this.stage(s); }
      await this.runwayIn(); this.glows = [...this.stood.map(() => new JetLamps(false)), new JetLamps(true)]; this.all.forEach((a, i) => { a.group.add(this.glows[i].points); });
      if (this.h.lights) { this.poles = mastsAt(inCity, THREE.MathUtils.radToDeg(FACES), this.h.ground); this.h.lights.setPlaced('apron', apronLights(this.poles, q.lights)); this.stage(this.big!); }
      const r = this.runway, c = fly.core; fly.way = r.way; c.runway(r.east, r.north, r.way, r.long, r.level); /* (no steady wind: the flight's own tests of standing still read the speed through the air) */ c.air(0, 0, 0.2); { const [x, y] = inCity(-20, 60); c.tower(x, y, this.h.ground(x, y) + 45); }
      this.hud = new FlyHud(this.h.over, renderer.domElement, fly, () => { void this.leave(); }); this.hud.boxed = () => this.home; fly.else = { say: 'E: into the captain’s seat', go: () => { if (fly.foot[FOOT.AFT] > 4.6 || fly.foot[FOOT.UP] < 1.5) fly.core.place(0.1, 3.2, 2.32, Math.PI, 0); fly.sit(); } };
      flyHands(renderer.domElement, () => (this.busy || this.h.paused() ? null : fly), { escape: () => { void this.leave(); }, enter: () => { void this.line(); } }, true);
      // (their programs made before they are first drawn, and for the buffer the city is drawn into: warm.ts)
      const sky = this.h.sky(); for (const p of this.all) p.update(camera, sky); const g = new THREE.Group(), met = new Set<THREE.Material>(); g.add(...made); g.traverse((o) => { for (const m of [(o as THREE.Mesh).material ?? []].flat()) if (!(m instanceof THREE.ShaderMaterial) && !met.has(m)) { met.add(m); hazed(m, this.h.haze); } }); await renderer.compileAsync(g, camera, scene); fly.views(); for (const o of made) { o.visible = false; this.group.add(o); } this.parts.push(...made); this.state = 'here';
    } catch (e) { console.error('the jets', e); this.state = 'none'; }
  }
  /** the runway's paint and lamps, which are seen from farther than the jets and from its own far ends: 3.4 km of it, its middle 1.5 km from where they stand */
  private strip: THREE.Object3D[] | null = null; private asked: Promise<void> | null = null; private stripOn = false;
  private runwayIn(): Promise<void> {
    return this.asked ??= flightReady().then(() => {
      // (the ground is not level: 56 to 62 m)
      const w = this.runway; w.level = this.h.ground(NORTH[0] + Math.sin(w.way) * 300, NORTH[1] + Math.cos(w.way) * 300); this.lamps = new RunwayLamps(w, (x, y) => Math.max(0, this.h.ground(x, y))); const marks = this.marks(); this.strip = marks ? [this.lamps.points, marks] : [this.lamps.points];
      for (const o of this.strip) { o.visible = false; this.group.add(o); } this.fly?.views();
    });
  }
  /** how far one is from the runway's middle line (m) */
  private off(x: number, y: number): number { const w = this.runway, e = Math.sin(w.way), n = Math.cos(w.way), a = Math.min(w.long, Math.max(0, (x - w.east) * e + (y - w.north) * n)); return Math.hypot(x - w.east - e * a, y - w.north - n * a); }
  /** what is heard of the one the player is in (Quality.sfxVoices 0: none) */ sounds: JetSounds | null = null; private glows: JetLamps[] = []; private poles: MastAt[] = []; private clock = 0; private ray: Float32Array | null = null;
  /** in the scene from the start: what comes into it later keeps the shadow it says it casts (src/render/lighting) */ private readonly group = new THREE.Group();
  private readonly parts: THREE.Object3D[] = [];
  private get all(): (Plane | Jumbo)[] { return this.jumbo ? [...this.stood.map((s) => s.plane), this.jumbo] : this.stood.map((s) => s.plane); }
  /** the jumbo, and its truck with its stairs at the jumbo's door, where the jumbo is said to be */
  private stage(s: JetPlace): void {
    const j = this.jumbo; if (!j) return; const way = THREE.MathUtils.degToRad(s.faces), up = this.h.ground(s.x, s.y), turn = Math.PI - way; this.big = s; j.place(s.x, s.y, up, turn);
    // (from the jumbo's nose as its page has them: so far to its right, so far aft)
    const [dx, dy] = [TRUCK.x - JUMBO.x, TRUCK.y - JUMBO.y], c = Math.cos(way), n = Math.sin(way), e = s.x + dx * c + dy * n, f = s.y - dx * n + dy * c, t = this.truck, lie = this.h.ground(e, f);
    if (t) { t.position.set(e, lie, -f); t.rotation.y = Math.PI / 2 - way; t.updateMatrixWorld(true); }
    this.boxes = joined(s.hidden ? new Float32Array(0) : joined(Flight.solids(true, s.x, s.y, up, turn), t ? Flight.solids(false, e, f, lie, Math.PI / 2 - way) : new Float32Array(0)), Float32Array.from(this.poles.flatMap((m) => [0, m.x, m.y, m.ground + 9, 0.16, 0.16, 9, 0, 12, 0, 0, 0, 0, 0]))); this.version++;
  }
  private big: JetPlace | null = null; private boxes = new Float32Array(0); /** goes up when what stands still there is somewhere else */ version = 0;
  /** what of the jumbo and its truck is solid, as the physics takes it */ get still(): Float32Array { return this.boxes; }
  /** the editor changed them: each where it now is, in its airline's colours */
  relay(held?: { key: string; x: number; y: number; faces: number }): void {
    if (this.state !== 'here') return; for (const s of jetPlaces(this.h.doc())) { if (held) { if (held.key !== s.key) continue; Object.assign(s, held); } const o = this.stood[Number(s.key.slice(3)) - 1];
      if (s.jumbo) { if (this.jumbo && this.jumbo.airline.id !== s.airline) this.jumbo.paint(s.airline); this.stage(s); continue; } if (!o || (this.aboard && o === this.stood[this.k])) continue;
      const way = THREE.MathUtils.degToRad(s.faces), moved = o.home[0] !== s.x || o.home[1] !== s.y || o.faces !== way; o.hidden = s.hidden; if (o.plane.airline.id !== s.airline) o.plane.paint(s.airline); if (moved) { o.home = [o.x, o.y] = [s.x, s.y]; o.faces = o.way = way; o.away = false; this.settle(o); } }
    this.was = ''; this.seen();
  }
  /** the first of them a ray meets, by the boxes round their bodies and wings */
  pick(ray: THREE.Ray): { key: string; distance: number } | null {
    let best: { key: string; distance: number } | null = null; if (!this.shown) return null;
    const at = (key: string, m: THREE.Matrix4, boxes: readonly (readonly number[])[]): void => { const r = ray.clone().applyMatrix4(this.m.copy(m).invert()); for (const [x0, y0, z0, x1, y1, z1] of boxes) { const p = r.intersectBox(BOX.set(LOW.set(x0, y0, z0), HIGH.set(x1, y1, z1)), this.at); if (p) { const d = p.applyMatrix4(m).distanceTo(ray.origin); if (!best || d < best.distance) best = { key, distance: d }; } } };
    this.stood.forEach((o, i) => { if (!o.hidden) at(`jet${i + 1}`, o.plane.group.matrixWorld, [[-1.6, 1, -35.5, 1.6, 4.6, 0], [-12.4, 1.2, -23, 12.4, 2.6, -14], [-0.4, 4, -36, 0.4, 9.8, -29], [-4.6, 5.4, -36.5, 4.6, 6.6, -31]]); });
    if (this.jumbo && !this.big?.hidden) { at('jumbo', this.jumbo.group.matrixWorld, [[-3.3, 2, -70, 3.3, 10, 0], [-31, 3, -46, 31, 7, -20], [-0.6, 9, -71, 0.6, 19, -58]]); if (this.truck) at('jumbo', this.truck.matrixWorld, [[-1.8, 0, -4.8, 1.8, 6.5, 7.4]]); }
    return best;
  }
  /** where one is, for the editor's box round it */
  box(key: string, out: THREE.Box3): boolean { const big = key === 'jumbo', g = big ? this.jumbo?.group : this.stood[Number(key.slice(3)) - 1]?.plane.group; if (!g) return false; out.set(LOW.set(big ? -32 : -13, 0, big ? -71 : -37), HIGH.set(big ? 32 : 13, big ? 19.4 : 9.9, 0)).applyMatrix4(g.matrixWorld); return true; }
  /** the runway's paint, in the city's own road paint (wasm/accra-flight field.rs says where each piece is): laid on the ground a piece at a time, for the ground is not level. One draw, and only the paint is shaded */
  private marks(): THREE.Mesh | null {
    const mat = this.h.paint; if (!mat) return null; const r = this.runway, all = Flight.paint(r.east, r.north, r.way, r.long, r.wide, 21, 3), n = all.length / 16, pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), prm = new Uint8Array(n * 16), idx = new Uint32Array(n * 6), g = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) { const o = i * 16; for (let k = 0; k < 4; k++) { const e = all[o + k * 2], f = all[o + k * 2 + 1], v = i * 4 + k; pos.set([e, this.h.ground(e, f) + 0.015, -f], v * 3); uv.set([all[o + 8 + k * 2], all[o + 9 + k * 2]], v * 2); prm.set([2, 225, (i * 37) & 255, 0], v * 4); } idx.set([0, 1, 2, 0, 2, 3].map((c) => i * 4 + c), i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aPrm', new THREE.BufferAttribute(prm, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); memory.add('runway', n * 148); const m = new THREE.Mesh(g, mat); m.name = 'runway_marks'; m.renderOrder = 2; m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
  }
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
    if (this.h.q.sfxVoices > 0) (this.sounds ??= new JetSounds()).wake();
    await this.swap(() => { const o = this.stood[k], f = this.fly!; this.k = k; this.settle(o); this.deck ??= new FlightDeck(this.h.renderer, f, o.plane.kit.words, this.h.q.plane[1] > 2048 ? 1 : 0.75, this.h.q.texAniso); this.fov = this.h.camera.fov; this.h.hands(true); f.stand(0.35, 3.3, 2.32, 0, 0); this.hud!.show(true); this.h.tell('', 0); });
  }
  /** out by its door, and down its stairs */
  private out(): void {
    const o = this.stood[this.k], f = this.fly!; if (!f.still) { f.core.place(0.35, 3.3, 2.32, 0, 0); return; } this.keep(o); this.sounds?.hush(); f.on = f.walking = false; f.let(); this.hud!.show(false); this.h.camera.fov = this.fov; this.h.camera.updateProjectionMatrix();
    const [x, y] = this.spot(o, FOOT_AT[0], FOOT_AT[1]); this.k = -1; this.said = -1; this.h.hands(false); this.h.down(x, y, this.h.ground(x, y), o.way - Math.PI / 2);
  }
  /** nobody in it any more */
  private let(): void { const c = this.h.camera; this.sounds?.hush(); this.fly!.on = this.fly!.walking = false; this.fly!.let(); this.hud!.show(false); this.k = -1; c.fov = this.fov; c.updateProjectionMatrix(); this.h.hands(false); }
  /** the player taken somewhere else, from the full-screen map: left where it stands, back at its stand if it was flying */
  quit(): void { if (!this.aboard) return; const o = this.stood[this.k]; if (this.fly!.still) this.keep(o); else { [o.x, o.y] = o.home; o.way = o.faces; o.away = false; this.settle(o); } this.let(); }
  /** where it has been left */
  private keep(o: Stood): void { const e = o.plane.group.matrixWorld.elements; o.x = e[12]; o.y = -e[14]; o.z = e[13]; o.way = this.fly!.out[OUT.HEADING]; o.away = Math.hypot(o.x - o.home[0], o.y - o.home[1]) > 3; }
  /** something changed behind a short dark */
  private async swap(what: () => void): Promise<void> {
    if (this.busy) return; this.busy = true; this.veil.classList.add('on'); await new Promise((d) => { setTimeout(d, 260); });
    try { what(); } catch (e) { console.error('the jets', e); } finally { this.busy = false; setTimeout(() => this.veil.classList.remove('on'), 120); }
  }
  /** back on its stand, one is on foot behind the seats */
  async leave(): Promise<void> { if (!this.aboard) return; await this.swap(() => { const o = this.stood[this.k]; [o.x, o.y] = o.home; o.way = o.faces; o.away = false; this.settle(o); this.fly!.stand(0.1, 3.3, 2.32, 0, 0); this.hud!.show(true); }); }
  /** at the runway's end, ready to go */
  async line(): Promise<void> {
    if (!this.aboard) return; await this.swap(() => { const f = this.fly!, r = this.runway, x = r.east + Math.sin(r.way) * 30, y = r.north + Math.cos(r.way) * 30; this.lay(x, y); f.walking = false; f.core.seat(true); f.core.stand(x, y, r.way); f.thrust = 0; f.door = false; f.cold = false; f.plane!.move(this.m.fromArray(new Float32Array(f.body)), 1, true); this.hud!.show(true); });
  }

  // ---- a frame
  /** after the game has set its own camera, before anything asks where that is */
  frame(dt: number): void {
    const c = this.h.camera, d = Math.hypot(c.position.x - this.mid[0], -c.position.z - this.mid[1]), far = this.h.q.jets[0];
    { const on = this.aboard || this.off(c.position.x, -c.position.z) < far * 2; if (on && !this.asked) void this.runwayIn().catch((e: unknown) => console.error('the runway', e)); if (this.strip) { if (on !== this.stripOn) { this.stripOn = on; for (const o of this.strip) o.visible = on; } if (on) this.lamps!.update(this.h.sky().night, this.h.renderer.domElement.height); } }
    if (this.state === 'off') { if (d < far) void this.bring(); return; } if (this.state !== 'here') return;
    if (this.aboard && !this.h.playing()) { this.keep(this.stood[this.k]); this.let(); }
    const f = this.fly!; if (this.aboard && !this.busy) this.ride(f, dt); else if (!this.aboard) this.ask(dt);
    // (the jets, 36 m long, from as far as they are fetched)
    const p = c.position, show = this.aboard || d < far * 1.15; if (show !== this.shown) { this.shown = show; this.seen(); } if (!show) return;
    const sky = this.h.sky(); for (const a of this.all) { a.lamps = 1; a.update(c, sky); }
    const o = f.out, seated = this.aboard && !f.walking && !f.cold, up = o[OUT.GROUND], lands = seated && f.gear && up < 600, tall = this.h.renderer.domElement.height; this.clock = (this.clock + dt) % 1e4;
    for (let i = 0; i < this.glows.length; i++) { const mine = this.aboard && i === this.k, runs = mine && !f.cold; this.glows[i].update(sky.night, runs, runs && (o[OUT.SPEED] > 6 || up > 3), mine && lands, this.clock, tall); }
    if (lands && sky.night && this.h.lights) { const at = f.core.beam(); this.h.lights.moving(this.ray?.byteLength && this.ray.byteOffset === at ? this.ray : (this.ray = f.numbers(at, 20))); }
    for (const o of this.stood) if (o.away && o !== this.stood[this.k] && Math.hypot(p.x - o.x, p.z + o.y) > 2000) { [o.x, o.y] = o.home; o.way = o.faces; o.away = false; if (!this.aboard) this.settle(o); }
  }
  /** what is drawn: none of it from afar, and not what the editor took away */
  private seen(): void { for (const o of this.parts) o.visible = this.shown; for (const o of this.stood) if (o.hidden) for (const p of o.plane.parts) p.visible = false; if (this.big?.hidden) { for (const p of this.jumbo!.parts) p.visible = false; if (this.truck) this.truck.visible = false; } }
  /** it met something solid, or something of the street's ran into it (wasm/accra-phys train.rs): `kg` of it (0: what stands), how fast they met (m/s) */
  struck(i: number, kg: number, met: number): void { if (this.aboard && i === CARRIES + this.k && !this.busy && (kg === 0 || kg > 400)) this.fly!.core.met(kg ? met * Math.min(1, kg / 1500) : met); }
  private ride(f: Flying, dt: number): void {
    const e = f.plane!.group.matrixWorld.elements, a = Flight.middle()[0], up = f.out[OUT.GROUND]; this.lay(e[12] - e[8] * a, -e[14] + e[10] * a);
    // (the roofs under its nose, tips and tail, while there is anything as tall)
    if (up < 260 && f.out[OUT.SPEED] > 20) { const r = f.core.reach(); for (let i = 0; i < 7; i++) this.low[i] = this.h.roof(r[i * 2], r[i * 2 + 1]); } else this.low.fill(-Infinity); f.core.roofs(this.low);
    const sitting = !f.walking; if (sitting) f.cold = false; f.step(this.h.paused() ? 0 : dt, this.h.camera); this.hud!.update(dt); this.deck?.frame(dt); this.h.camera.updateMatrixWorld();
    // (put down hard, scraped, wrecked; and the shudder of a stall)
    const now = f.happened; if (now & 1) shaking.add(Math.min(1, Math.max(0, f.out[OUT.SINK] - 0.6) / 5)); if (now & 4) shaking.least(0.4); if (now & 8) shaking.add(1); if (f.out[OUT.STALLED] && !this.h.paused()) shaking.least(0.35);
    if (this.sounds) { const w = this.h.camera.matrixWorld.elements; RIGHT[0] = w[0]; RIGHT[1] = w[1]; RIGHT[2] = w[2]; this.sounds.frame(f, this.h.camera.position, RIGHT, f.walking || f.view === 0 || f.view === 2, this.h.paused() ? 0 : dt); }
    if (f.walking && f.foot[FOOT.X] > 0.95 && f.foot[FOOT.UP] > 1.5) this.out();
  }
  /** is the player at the foot of one's stairs? ten times a second */
  private ask(dt: number): void {
    if ((this.wait -= dt) > 0) return; this.wait = 0.1; this.by = -1; if (!this.h.walker(this.at)) return; const p = this.at;
    for (let k = 0; k < this.stood.length; k++) { if (this.stood[k].hidden) continue; const [x, y] = this.spot(this.stood[k], FOOT_AT[0], FOOT_AT[1]); if (Math.hypot(p.x - x, p.y - y) < REACH && Math.abs(p.z - this.stood[k].z) < 4) this.by = k; }
    if (this.by !== this.said) { this.said = this.by; if (this.by >= 0) this.h.tell('{key:use}: board the jet', 3); }
  }
  /** the jets near the player as what carries and what is solid (wasm/accra-phys train.rs: two boxes, here the body before its middle and behind); null: as they were */
  solid(now = false): { r: Float64Array; aboard: number } | null {
    if (this.state !== 'here') return null; if (!now && performance.now() < this.sent) return null; this.sent = performance.now() + 50;
    const c = this.h.camera.position, l: Stood[] = []; for (let k = 0; k < this.stood.length; k++) { const o = this.stood[k]; if (o.hidden) continue; if (k === this.k || Math.hypot(c.x - o.x, c.z + o.y) < NEAR) l.push(o); }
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
const RIGHT: [number, number, number] = [1, 0, 0], BOX = new THREE.Box3(), LOW = new THREE.Vector3(), HIGH = new THREE.Vector3();
const joined = (a: Float32Array, b: Float32Array): Float32Array<ArrayBuffer> => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
interface Still { readonly version: number; solid(): Float32Array; gates(): Float64Array | null }
/** what stands still and is solid, of the railway's stations and the airport */
export function standing(a: () => Still | null, b: () => CityJets | null): Still {
  return { get version() { return (a()?.version ?? 0) * 4096 + (b()?.version ?? 0); }, solid: () => joined(a()?.solid() ?? new Float32Array(0), b()?.still ?? new Float32Array(0)), gates: () => a()?.gates() ?? null };
}
/** what carries the player, of two sources: each told only when something of it changed, the physics always told of all */
export function carried(a: () => { solid(now?: boolean): { r: Float64Array; aboard: number } | null; struck(i: number, kg: number, met: number): void } | null, b: () => CityJets | null): { solid(now?: boolean): { r: Float64Array; aboard: number } | null; struck(i: number, kg: number, met: number): void } {
  const none = { r: new Float64Array(0), aboard: -1 }; let was: { r: Float64Array; aboard: number } = none, has: { r: Float64Array; aboard: number } = none;
  return {
    solid: (now) => { const x = a()?.solid(now) ?? null, y = b()?.solid(now) ?? null; if (!x && !y) return null; if (x) was = { r: x.r.slice(), aboard: x.aboard }; if (y) has = { r: y.r.slice(), aboard: y.aboard }; const r = new Float64Array(was.r.length + has.r.length); r.set(has.r); r.set(was.r, has.r.length); return { r, aboard: has.aboard >= 0 ? has.aboard : was.aboard }; },
    struck: (i, kg, met) => { if (i < CARRIES) a()?.struck(i, kg, met); else b()?.struck(i, kg, met); },
  };
}
