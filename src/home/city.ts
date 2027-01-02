// The hero's house and his dock in the city (Kobina, 1 Jan 2027: "our hero needs a house. where the game starts from, I don't like it"): fetched as one comes near, let go of from afar, its walls
// and floors told to the physics, its doors opened by whoever walks up to them, its lamps to the light system, its beds to the plant layer, its ceilings to the rain, its doors heard. Where it stands and what of it
// is hidden are the editor's (world.json `settings.home`: src/editor/modules/home.tsx). Its ground, its way to the sea, its lawn and its boats are things of the city's own (tools/home/plot.mjs).
//
// Cost: a distance a frame until it is fetched (2.5 MB, 10 to 30 ms); then what House and Dock say. Its furniture's models come in within 250 m on High (Quality.heroHouse).
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { LocalLights } from '../render/lights';
import type { SharedUniforms } from '../render/materials';
import type { Roof } from '../render/rain';
import type { Vegetation } from '../render/vegetation';
import { Dock } from './dock';
import { DockPlay, type DockGame } from './dockPlay';
import { doorSounds } from '../rail/stationSounds';
import { House, houseReach, PARTS, type Spot } from './house';
import { HOME } from './place';

/** how he stands as a game begins: in his own room, before the window on the sea (the house's own places; he looks at the sea) */
const WAKES = { x: 5.2, y: -4.2, z: 3.3 };
/** fetched within so many metres (or as far as it is drawn), let go of so much further */
const FETCH = 1600, KEEP = 300;
export interface HomeHost {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; shared: SharedUniforms; q: Quality; lights: LocalLights | null;
  veg(): Vegetation | null; doc(): Record<string, unknown> | undefined;
  /** the player: three's x and z, the way they face, their feet's height; 1 on foot, 0 not playing (src/game/game.ts `where`) */
  where(out: Float32Array): number;
  /** the game, once there is one: what is asked at the dock (dockPlay.ts) */
  game?(): DockGame | null;
}
export interface HomePlace { east: number; north: number; up: number; turn: number; hidden: string[] }
const num = (v: unknown, or: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : or), deg = Math.PI / 180;
/** where the house and the dock stand, as the editor left them (`settings.home`: only what differs from how they were first built); the dock goes with the house until it is moved by itself */
export function homePlaces(doc: Record<string, unknown> | undefined): { house: HomePlace; dock: HomePlace & { own: boolean } } {
  const d = doc ?? {}, hidden = String(d.hidden ?? '').split(',').filter(Boolean), east = num(d.x, HOME[0]), north = num(d.y, HOME[1]), turn = num(d.turn, HOME[3] / deg) * deg, c = Math.cos(turn), s = Math.sin(turn), own = typeof d.dockX === 'number';
  return { house: { east, north, up: num(d.up, HOME[2]), turn, hidden }, dock: { own, east: num(d.dockX, east - 0.5 * c + 161 * s), north: num(d.dockY, north - 0.5 * s - 161 * c), up: 0, turn: own ? num(d.dockTurn, turn / deg) * deg : turn, hidden: hidden.includes('dock') ? ['dock'] : [] } };
}
/** its things that stand elsewhere than they were made, or are taken away (null), as saved in `things`: "bedside.3:1.2,-4,0,90;stool.1:-" */
export function homeThings(doc: Record<string, unknown> | undefined): Map<string, Spot | null> {
  const o = new Map<string, Spot | null>(); for (const one of String(doc?.things ?? '').split(';')) { const [key, at] = one.split(':'); if (!key || !at) continue; if (at === '-') { o.set(key, null); continue; } const v = at.split(',').map(Number); if (v.length === 4 && v.every(Number.isFinite)) o.set(key, v as Spot); } return o;
}
/** the parts the editor hides one by one */
export const HOME_PARTS = PARTS;

export class CityHome {
  house: House | null = null; dock: Dock | null = null; /** goes up when what is solid changed */ version = 0; roof: Roof | null = null; /** the eye is in its rooms */ inside = false;
  private coming: Promise<void> | null = null; private place = homePlaces(undefined); private veg: Vegetation | null = null; private turnNo = 0; private told = 0; private readonly asks: { v: number; done: () => void }[] = [];
  private readonly where4 = new Float32Array(4); private readonly at = new Float32Array(4); private moving = false; private readonly was = { x: 0, y: 0 }; private woken = false; private play: DockPlay | null = null;
  constructor(private readonly h: HomeHost) { this.place = homePlaces(h.doc()); }

  /** made, wherever one is */
  come(): Promise<void> { return this.coming ??= this.make(); }
  private async make(): Promise<void> {
    const turn = ++this.turnNo, { scene, renderer, shared, q } = this.h, p = this.place = homePlaces(this.h.doc()), shadows = q.shadowCascades > 0;
    const house = await House.make(scene, renderer, shared, [p.house.east, p.house.north, p.house.up, p.house.turn], houseReach(q), shadows); if (turn !== this.turnNo) { house.dispose(); return; }
    this.house = house; house.arrange(homeThings(this.h.doc())); this.dock = new Dock(scene, shared, house, shadows, [p.dock.east, p.dock.north, p.dock.turn]); this.hide();
    const [e0, n0] = [Math.floor(p.house.east) - 24, Math.floor(p.house.north) - 24], map = new THREE.DataTexture(house.work.roof_map(p.house.east, p.house.north, p.house.turn, e0, n0, 48, 48), 48, 48, THREE.RedFormat); map.unpackAlignment = 1; map.needsUpdate = true; this.roof = { map, x: e0, y: n0, w: 48, h: 48, up: p.house.up };
    this.lamps(); this.version++;
  }
  private lamps(): void { const l = this.h.lights; if (!l) return; const off = this.place.house.hidden; l.set('hero house', this.house && !off.includes('building') ? this.house.lights() : null); l.set('hero dock', this.dock && !off.includes('dock') ? this.dock.lights() : null); }
  private hide(): void { const off = this.place.house.hidden; this.house!.hidden = new Set(PARTS.filter((n) => off.includes(n))); this.dock!.off = off.includes('dock'); }
  private drop(): void {
    this.turnNo++; this.coming = null; this.house?.dispose(); this.dock?.dispose(); this.house = this.dock = null; this.veg = null; this.roof?.map.dispose(); this.roof = null; this.inside = false; this.lamps(); this.version++;
  }
  /** the editor changed it */
  relay(): void {
    const was = this.place, p = homePlaces(this.h.doc()), same = (a: HomePlace, b: HomePlace): boolean => a.east === b.east && a.north === b.north && a.turn === b.turn && a.up === b.up; this.place = p;
    if (!this.coming) return; if (!this.house || !same(was.house, p.house) || !same(was.dock, p.dock)) { this.drop(); void this.come().catch((e: unknown) => console.error('the house', e)); return; }
    this.house.arrange(homeThings(this.h.doc())); this.hide(); this.lamps(); this.version++;
  }

  /** once a frame, before the lights and the picture */
  frame(camera: THREE.Camera, dt: number, night: number): void {
    const c = camera.position, p = this.place.house, d = Math.hypot(c.x - p.east, c.z + p.north), from = Math.min(FETCH, this.h.q.heroHouse[4]), h = this.house;
    if (!h) { this.inside = false; if (d < from && !this.coming) void this.come().catch((e: unknown) => console.error('the house', e)); return; }
    if (d > from + KEEP && !this.asks.length) { this.drop(); return; }
    const veg = this.h.veg(); if (veg !== this.veg) { this.veg = veg; void h.plant(veg); }
    // (its doors, heard from a street's width; the recordings come once one is there and has touched a key: the browser lets no sound start before)
    if (h.work.heard()) { const l = h.work.take_heard(); if (d < 60 && this.h.q.sfxVoices > 0 && navigator.userActivation?.hasBeenActive) { const S = doorSounds(), e = camera.matrixWorld.elements; S.wake(); for (let i = 0; i < l.length; i += 5) { const w = h.world(l[i + 2], l[i + 3], l[i + 4] + 1), dx = w[0] - c.x, dz = -w[1] - c.z, far = Math.hypot(dx, w[2] - c.y, dz); S.play(l[i + 1] === 2 ? (l[i] === 1 ? 'slide_open' : 'slide_shut') : l[i] === 1 ? 'push' : 'latch', far, far > 0.3 ? (dx * e[0] + dz * e[2]) / far : 0); } } }
    else if (d < 25 && !this.woken && this.h.q.sfxVoices > 0 && navigator.userActivation?.hasBeenActive) { this.woken = true; doorSounds().wake(); }
    // (on the dock he is asked what he will do)
    if (!this.play) { const g = this.h.game?.(); if (g) this.play = new DockPlay(g); }
    this.play?.frame(this.place.house.hidden.includes('dock') ? null : this.dock!.at, this.where4, this.h.where(this.where4), dt);
    // (who walks there opens its doors: the player, or the camera where nobody plays)
    if (d < 120) {
      const a = this.at, on = this.h.where(a), [x, y, z] = on ? h.local(a[0], -a[1], a[3]) : h.local(c.x, -c.z, c.y - 1.6), near = on <= 1 && Math.abs(x) < 24 && Math.abs(y) < 24, dx = x - this.was.x, dy = y - this.was.y, go = Math.hypot(dx, dy); this.was.x = x; this.was.y = y;
      if (near) h.work.here(x, y, z, go > 0.002 && go < 3 ? dx / go : 0, go > 0.002 && go < 3 ? dy / go : 0); else h.work.here(0, 0, -99, 0, 0);
    }
    h.update(camera, dt, night); this.dock!.update(camera, night); const [x, y, z] = h.local(c.x, -c.z, c.y); this.inside = h.room(x, y, z) !== null; h.reflect(camera, this.h.lights);
  }

  // ---- what is solid
  solid(): Float32Array<ArrayBuffer> {
    const v = this.version; this.told = v; queueMicrotask(() => { for (let i = this.asks.length - 1; i >= 0; i--) if (this.asks[i].v <= v) this.asks.splice(i, 1)[0].done(); });
    const off = this.place.house.hidden, a = this.house && !off.includes('building') ? this.house.solids() : [], b = this.dock && !off.includes('dock') ? this.dock.solids() : []; const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o;
  }
  /** its doors near the player as the physics has them (wasm/accra-phys movers.rs), told when one moved; once empty when one has gone away; null: as they were */
  movers(): Float64Array<ArrayBuffer> | null {
    const h = this.house, c = this.at, p = this.place.house, near = !!h && !p.hidden.includes('doors') && Math.hypot(c[0] - p.east, c[1] + p.north) < 40;
    if (!near) { if (!this.moving) return null; this.moving = false; return new Float64Array(0); }
    const n = h.bars(); if (!n && this.moving) return null; this.moving = true; return h.barsNow();
  }
  get doors(): boolean { return this.moving; }

  // ---- where the game begins
  /** his place in it as a game begins, as the kit takes one: three's axes, the heading clockwise from north */
  wakes(): { x: number; y: number; z: number; heading: number } { const p = this.place.house, c = Math.cos(p.turn), s = Math.sin(p.turn), { x, y, z } = WAKES; return { x: p.east + x * c - y * s, y: p.up + z, z: -(p.north + x * s + y * c), heading: Math.atan2(s, -c) }; }
  /** the house made, and its floors on their way to the physics: who is put there then stands on them */
  async ready(): Promise<void> { await this.come(); if (this.told >= this.version) return; await new Promise<void>((done) => this.asks.push({ v: this.version, done })); }

  // ---- the editor
  /** the first of its parts a ray meets */
  pick(ray: THREE.Raycaster): { key: string; distance: number } | null {
    let o: { key: string; distance: number } | null = null; for (const [key, root] of [['house', this.house?.root], ['dock', this.dock?.root]] as const) { if (!root?.visible) continue; const h = this.house!, hits = ray.intersectObject(root, true).filter((q) => q.object.visible && q.object.parent?.visible), hit = hits[0]; if (!hit || (o && hit.distance >= o.distance)) continue;
      // (through its glass one means what stands behind it)
      const first = key === 'house' ? hits.find((q) => !h.isGlass(q.object)) : undefined, thing = first ? h.thingOf(first.object, first.instanceId) : null; o = thing ? { key: `thing:${thing}`, distance: first!.distance } : { key, distance: hit.distance }; } return o;
  }
  box(key: string, out: THREE.Box3): boolean { if (key.startsWith('thing:')) return this.house?.boxOf(key.slice(6), out) ?? false; const r = key === 'dock' ? this.dock?.root : this.house?.root; if (!r) return false; const [x0, y0, z0, x1, y1, z1] = key === 'dock' ? [-4, 0, -44, 4, 5.2, 44] : [-13, -0.5, -6, 11, 7.6, 10.4]; out.set(LOW.set(x0, y0, z0), HIGH.set(x1, y1, z1)).applyMatrix4(r.matrixWorld); return true; }
  stats(): Record<string, unknown> { return { made: !!this.house, inside: this.inside, version: this.version, told: this.told, doors: this.moving, ...(this.house?.stats() ?? {}) }; }
}
const LOW = new THREE.Vector3(), HIGH = new THREE.Vector3();

interface Still { readonly version: number; solid(): Float32Array; gates(): Float64Array | null }
/** what stands still and is solid: `a`'s, and the house's */
export function besides(a: () => Still | null, h: () => CityHome | null): Still {
  return { get version() { return (a()?.version ?? 0) * 1024 + (h()?.version ?? 0); }, solid: () => { const x = a()?.solid() ?? new Float32Array(0), y = h()?.solid() ?? new Float32Array(0), o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; }, gates: () => a()?.gates() ?? null };
}
interface Lift { readonly version: number; solid(): Float32Array; movers(): Float64Array | null }
/** what moves and is solid: the mall's lift, and the house's doors (the physics holds one list; they are 7 km apart) */
export function doorsToo(a: () => Lift | null, h: () => CityHome | null): Lift {
  return { get version() { return a()?.version ?? 0; }, solid: () => a()?.solid() ?? new Float32Array(0), movers: () => { const own = h()?.movers() ?? null; if (own?.length || h()?.doors) return own; return a()?.movers() ?? own; } };
}
