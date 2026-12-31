// Chale City Mall where it stands in the city (docs/worklog/mall-session.md): the same mall as its playground's, fetched when one is near, made a little a
// frame, drawn while one is at its doors or in it, let go when one has gone. What closes its building till then is the `accra-mall-doors` model (dark glass in the
// ways out, the court's paving), which goes while the inside is drawn.
//
// Cost (perf-gate). Quality.mall 0: nothing at all. Away from it: a distance a frame. Near (250 m): 40 to 60 MB fetched once, made on the main thread `SLICE` ms a frame and
// sent `uploadMB` a frame. Drawn: what the playground measures, and where nothing of the open air can be seen from the eye (accra-mall city.rs sees_out) the city, its sky and
// its shadows are not drawn at all. Its GPU memory goes back when one is 480 m off.
import type { Scans } from '../surface/ledge';
import type { Fountains } from '../render/fountain';
import { jets } from './jets';
import { Alive } from './alive';
import { Guests } from './guests';
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import { memory } from '../stream/memory';
import type { Roof } from '../render/rain';
import { mainCull } from '../render/mainCull';
import type { LocalLights } from '../render/lights';
import { geometry } from './fitout';
import { Mall } from './index';
import type { RoomLight } from '../render/lights/bounce';
import { AIR, type CityLight, given, lamps, MALL_AT } from './place';
import { Sending, Slices } from './staged';
import shops from './shops.json';

export { MallPlay } from './play';
const UNITS = shops as { id: string }[];
export const MALL_DOORS = 'accra-mall-doors';
/** metres: fetched within, let go past; drawn within so far of a way in, and until so far; how high over its floors it is still drawn */
const FETCH = 250, DROP = 480, SHOW = 60, HIDE = 70, HIGH = 45, OVER = 220;
/** ms of the main thread a frame while it is made */
const SLICE = 3;
/** drawn after the city's buildings (0) and before the glass (6) and the ground (10), which keeps off what the mall has marked */
const ORDER = 4;
/** and before all of it while one is inside: what of the city stands behind its walls and under its floors is then never shaded (29 Dec 2026, High: 17.3 -> 14.4 ms in the
 *  court, 14.9 -> 13.1 at the main door; Medium about 1.5) */
const FIRST = -50;
/** the exposure its own page has, where its lamps were set */
const OWN = 0.27;
/** the shops' hours, and how the lamps burn after them */
export const HOURS = { opens: 9, shuts: 21 }, AFTER = 0.4;
/** what of the city is not drawn where it cannot be seen (its scene's children by name) */
const CITY = /^(chunk_|roads_|decals_|detail_|landmark|hero|walls_|struct|veg|fallen_|drains_|drainmask_|hedge|cables_|track_|train|rparts_|wire_|debris_|props|trade|sealife_|terrain|sky|sea|surfpatch|signals|power_|masts|aerials|adstands|wastebins|acunits|rooftanks|balconies|gates|wall spikes|shopgates|flags|river|fountains|drawn_|boats|rock shelves|grass|railside|life|river_life)/;
/** and what of it lies on the ground: not seen from in here but through a way out, whatever stands over the court's roofs */
const GROUND = /^(roads_|decals_|walls_|fallen_|drains_|drainmask_|hedge|track_|train|wire_|debris_|props|trade|sealife_|terrain|sea|surfpatch|adstands|wastebins|acunits|gates|wall spikes|shopgates|river|drawn_|boats|rock shelves|grass|railside|life|river_life)/;

/** and what of it is the mall's own building, whose parts stand in the open court too */
const OWN_PARTS = /^landmark[a-z]*_accra-mall/, WHOLE = new Float32Array([0, 0, 1, 1]);

export interface MallHost {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; q: Quality; lights: LocalLights | null;
  /** the city's lighting is on (High, Ultra): its reflections leave the mall out */
  lit: boolean; probeLayer: number;
  /** the arrays the straw and the stacked stone share (src/surface/ledge.ts) */
  stone: Scans;
  /** the city's fountains, for the food court's jets (jets.ts); null where the preset has none */
  water(): Promise<Fountains | null>;
  /** is there a placed light at a place that answers (east, north, up): src/render/lights/gameLights.ts */
  lamp(at: (x: number, y: number, z: number) => boolean): boolean;
  /** the picture's exposure now */
  exposure(): number;
  /** the building has been moved by hand (its inside then stays shut: its ground opening does not move with it) */
  moved(): boolean;
  /** what the editor changed: the hours, the shops shut whatever the hour (by unit, with commas: src/editor/modules/mallShops.tsx) */
  doc(): Record<string, unknown> | undefined;
  /** put the camera there (three's axes), looking so far clockwise from north (rad) */
  stand(x: number, y: number, z: number, heading: number): void;
}

export class CityMall {
  mall: Mall | null = null;
  /** the building's doors' model, and where its floors are counted from */
  private doors: { objects: THREE.Object3D[]; g0: number; x: number; y: number } | null = null;
  private state: 'off' | 'making' | 'sending' | 'ready' = 'off';
  private readonly root = new THREE.Group();
  private readonly slices = new Slices(SLICE);
  private sending: Sending | null = null;
  private wait = 0; private gone = 0; private run = 0;
  /** the inside is drawn; the eye is in it; and nothing outside can be seen from there */
  shown = false; inside = false; sealed = false;
  /** turns the food court's water off */
  private dry: (() => void) | null = null;
  /** shops shut */
  shut = false;
  private shutters: THREE.Group | null = null;
  private readonly eye = new THREE.PerspectiveCamera();
  private readonly at = new THREE.Vector3(1e9, 0, 0);
  private off = 1e9; private out = true; private seat = 0;
  /** who opens doors: east, north, level of each, in the mall's axes */
  private who = new Float32Array(3);
  /** the player, in the mall's axes; `on` false: nobody (the camera flies: it opens the doors itself) */
  readonly player = { on: false, x: 0, y: 0, z: 0 };
  private guests: Guests | null = null;
  /** the things that move and what is heard, once the player has walked in */
  alive: Alive | null = null;
  /** the solid shutters changed (the physics asks: src/game/game.ts) */
  version = 1;
  /** ms and MB of the last making, for the worklog */
  readonly made = { ms: 0, longest: 0, mb: 0, frames: 0 };
  private last = 0;
  private before: Record<string, number> = {};

  constructor(private readonly h: MallHost) { this.root.name = 'mall'; this.root.matrixAutoUpdate = false; this.root.visible = false; h.scene.add(this.root); }

  /** its doors' model came into the city */
  attach(anchor: readonly number[], g0: number, objects: THREE.Object3D[]): void {
    this.doors = { objects, g0, x: anchor[0], y: anchor[1] };
    this.root.matrix.makeTranslation(anchor[0], g0, -anchor[1]); this.root.matrixWorldNeedsUpdate = true;
    MALL_AT.uMallAt.value.set(anchor[0], g0, -anchor[1]);
    if (this.shown) for (const o of objects) o.visible = false;
  }
  detach(): void { this.doors = null; this.show(false); }

  /** a place of the city's (three's axes) in the mall's: east, north, up */
  local(p: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 { const d = this.doors; return d ? to.set(p.x - d.x, -p.z - d.y, p.y - d.g0) : to.set(1e9, 0, 0); }

  /** where the player's record is (three's x and height, z), put into the mall's axes: the level of the floor under them */
  stand(x: number, y: number, z: number): void { const d = this.doors, p = this.player; if (!d) return; p.x = x - d.x; p.y = -z - d.y; p.z = y - d.g0; }
  /** a place of the mall's (east, north, up) in the city's, three's axes */
  world(e: number, n: number, up: number): [number, number, number] | null { const d = this.doors; return d ? [d.x + e, d.g0 + up, -(d.y + n)] : null; }

  /** the floor there, in the city's heights (the ground stands over it in places), or NaN outside it: the flying camera's */
  floorAt(x: number, y: number): number { const d = this.doors, m = this.mall; if (!d || !m || !this.shown) return NaN; const e = x - d.x, n = y - d.y; return m.core.from_in(e, n) === 0 ? d.g0 + m.core.floor(e, n) : NaN; }

  /** once a frame, before the lights and the picture */
  frame(camera: THREE.PerspectiveCamera, dt: number, hour: number): void {
    this.sealed = mainCull.sealed = mainCull.indoors = false; mainCull.way = mainCull.air = mainCull.past = mainCull.sunlit = null;
    const d = this.doors;
    if (!d) { if (this.state !== 'off' && (this.gone += dt) > 5) this.drop(); return; }
    this.slices.frame();
    // (the longest a frame has stood while it was made and sent)
    const now = performance.now(), took = now - this.last; this.last = now; if (this.state === 'making' || this.state === 'sending') this.made.longest = Math.max(this.made.longest, Math.round(took * 10) / 10);
    const p = camera.position, e = p.x - d.x, n = -p.z - d.y, up = p.y - d.g0, far = Math.hypot(e, n);
    if (this.state === 'off') {
      // (not for who flies past: near it for a second)
      this.wait = far < FETCH && up < 200 && !this.h.moved() ? this.wait + dt : 0;
      if (this.wait > 1) { this.wait = 0; this.made.longest = 0; void this.make(); }
      return;
    }
    this.gone = far > DROP ? this.gone + dt : 0;
    if (this.gone > 5) { this.drop(); return; }
    if (this.state === 'sending') { this.made.frames++; if (this.sending!.frame(this.h.renderer, this.h.q.uploadMB * 1048576, camera, this.h.scene)) { this.sending!.stager.mesh.removeFromParent(); this.sending = null; this.state = 'ready'; } }
    if (this.state !== 'ready' || !this.mall) return;
    const { mall } = this, core = mall.core;
    // (what depends on where the eye is: asked again after 0.4 m)
    if (Math.abs(e - this.at.x) + Math.abs(n - this.at.y) + Math.abs(up - this.at.z) > 0.4) {
      this.at.set(e, n, up); this.off = far < 180 ? core.from_in(e, n) : 1e9;
      this.inside = this.off === 0 && up < 12 && up > -3; this.order(this.inside ? FIRST : ORDER);
      this.air_ = this.inside ? this.airSeen(e, n, up - 1.6) : -1; this.out = this.air_ !== 0;
    }
    this.lookOver(e, n, up, dt);
    // (from over its roofs the open court is seen from further off, and nothing else of it is)
    const low = this.off < (this.shown ? HIDE : SHOW) && up < (this.over ? HIGH : HIGH + 8);
    this.show(low || core.court_seen(e, n, up, this.shown ? OVER + 15 : OVER));
    if (this.shown && this.over === low) { this.over = !low; mall.fitout?.over(this.over, UNITS.length); }
    if (!this.shown) return;
    const doc = this.h.doc(), shut = hour >= Number(doc?.shuts ?? HOURS.shuts) || hour < Number(doc?.opens ?? HOURS.opens), by = String(doc?.shut ?? ''); if (shut !== this.shut || by !== this.byHand) this.close(shut, by);
    if ((this.look -= dt) < 0) { this.look = 2; this.lampsHere(); }
    // the mall works in its own axes: the same eye, there
    const c = this.eye; c.fov = camera.fov; c.aspect = camera.aspect; c.near = camera.near; c.far = camera.far;
    c.position.set(e, up, -n); c.quaternion.copy(camera.quaternion); c.projectionMatrix.copy(camera.projectionMatrix); c.projectionMatrixInverse.copy(camera.projectionMatrixInverse); c.updateMatrix(); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    const w = this.who, o = this.player; if (o.on) { w[0] = o.x; w[1] = o.y; w[2] = o.z; } else { w[0] = e; w[1] = n; w[2] = up - 1.62; }
    mall.fronts.move(dt, w); mall.fitout?.frame(c); mall.fronts.frame(c, this.over); mall.cinema.frame(c);
    const k = OWN / Math.max(0.05, this.h.exposure()), lit = this.shut ? AFTER : 1; mall.gain(k, lit);
    if (this.h.lights?.rooms) this.h.lights.rooms.bakedStrength = k * lit; else { AIR.uMallAir.value.setHex(0xf2f6ff).multiplyScalar(15 * k * lit); AIR.uMallAirLow.value.setHex(0xd8d2c8).multiplyScalar(15 * k * lit); }
    const near = o.on && o.z < 12 && core.from_in(o.x, o.y) < 5; this.guests?.frame(near, camera);
    if (near && !this.alive) this.alive = new Alive(mall, this.h.q, this.h.renderer, this.h.scene, c, this.light, (x) => { this.dress(x); });
    this.alive?.frame(dt, near, o.x, o.y, o.z, hour);
    this.sealed = this.inside && !this.out;
    // (with no way out in sight, or in the picture, the ground outside is left out too: it cost 2 ms of Medium's picture under the mall's own floor)
    if (this.sealed) mainCull.sealed = true; else if (this.inside) { const m = this.seen.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).toArray(this.seenAs) as Float32Array, w = core.ways_in_view(m, e, n, this.air_ >>> 0), a = core.air_in_view(m, e, n, this.air_ >>> 0); mainCull.indoors = !w.length; mainCull.eye = camera; if (w.length) mainCull.way = w; if (a.length < 4 || a[0] > 0 || a[1] > 0 || a[2] < 1 || a[3] < 1) mainCull.air = a; { const z = up > 5 ? 0xffffffff : this.air_ >>> 0, b = core.past_in_view(m, e, n, z); if (b.length < 4 || b[0] > 0 || b[1] > 0 || b[2] < 1 || b[3] < 1) { mainCull.past = b; mainCull.air ??= WHOLE; } } mainCull.sunlit = core.sun_in_view(m, e, n, this.air_ >>> 0); }
    if (this.inside) { mainCull.city = CITY; mainCull.ground = GROUND; mainCull.own = OWN_PARTS; mainCull.scene = this.h.scene; }
  }
  /** what of the city's buildings stays under the roofs seen from in here (accra-mall city.rs under_roofs): asked where the eye has moved 0.4 m, and twice a second for what has come in since */
  private readonly overAt = new THREE.Vector3(1e9, 0, 0);
  private overIn = 0;
  private boxes = new Float32Array(5 * 256);
  private readonly boxOf: THREE.Object3D[] = [];
  private readonly box = new THREE.Box3();
  private lookOver(e: number, n: number, up: number, dt: number): void {
    const u = mainCull.under; if (!this.inside || !(this.air_ & 1) || this.air_ === -1) { if (u.size) { u.clear(); this.overAt.x = 1e9; } return; }
    const p = this.overAt; if ((this.overIn -= dt) > 0 && Math.abs(e - p.x) + Math.abs(n - p.y) + Math.abs(up - p.z) < 0.4) return;
    this.overIn = 0.5; p.set(e, n, up); const d = this.doors!, l = this.boxOf; l.length = 0;
    const take = (o: THREE.Object3D): void => {
      const m = o as THREE.InstancedMesh, b = m.isMesh ? (m.isInstancedMesh ? m.boundingBox : m.geometry.boundingBox) : null;
      if (b && !b.isEmpty()) {
        if (l.length * 5 + 5 > this.boxes.length) { const w = new Float32Array(this.boxes.length * 2); w.set(this.boxes); this.boxes = w; }
        const q = this.box.copy(b).applyMatrix4(m.matrixWorld), i = l.length * 5, B = this.boxes; B[i] = q.min.x - d.x; B[i + 1] = -q.max.z - d.y; B[i + 2] = q.max.x - d.x; B[i + 3] = -q.min.z - d.y; B[i + 4] = q.max.y - d.g0; l.push(o); return;
      }
      for (const c of o.children) take(c);
    };
    for (const o of this.h.scene.children) if (CITY.test(o.name) && !GROUND.test(o.name)) take(o);
    const hid = this.mall!.core.under_roofs(e, n, up, this.boxes.subarray(0, l.length * 5)); u.clear(); for (let i = 0; i < hid.length; i++) if (hid[i]) u.add(l[i]); l.length = 0;
  }
  /** is the open air seen from there: asked about the place and half a metre round it, so it is drawn before it comes in sight; each place once */
  private readonly air = new Map<number, number>();
  /** what of the open air is seen from the eye now: 1 the sky, then a bit for each way out (accra-mall city.rs sees) */
  private air_ = -1;
  private readonly seen = new THREE.Matrix4();
  private readonly seenAs = new Float32Array(16);
  private airSeen(e: number, n: number, z: number): number {
    const i = Math.round(e * 2), j = Math.round(n * 2), l = z > 2.4 ? 1 : 0, key = ((i + 512) * 1024 + j + 512) * 2 + l; let v = this.air.get(key);
    if (v === undefined) { const c = this.mall!.core, x = i / 2, y = j / 2; v = c.sees(x, y, z) | c.sees(x + 0.5, y, z) | c.sees(x - 0.5, y, z) | c.sees(x, y + 0.5, z) | c.sees(x, y - 0.5, z); if (this.air.size > 20000) this.air.clear(); this.air.set(key, v); }
    return v;
  }
  /** its ceilings, for the rain to stop at (src/render/rain.ts), while it is drawn */
  roof: Roof | null = null;
  private roofs: Roof | null = null;
  private ceilings(): Roof {
    const d = this.doors!, [x, y, w, h] = [-130, -130, 224, 280], map = new THREE.DataTexture(this.mall!.core.roof_map(x, y, 1, w, h), w, h, THREE.RedFormat); map.unpackAlignment = 1; map.needsUpdate = true;
    return { map, x: d.x + x, y: d.y + y, w, h, up: d.g0 };
  }
  private drawnAt = ORDER;
  private order(v: number): void {
    const by = v - this.drawnAt; if (!by) return; this.drawnAt = v; if (this.mall!.fitout) this.mall!.fitout.order = v;
    this.mall!.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !m.transparent) o.renderOrder += by; });
  }
  private show(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on; this.root.visible = on; this.roof = on ? (this.roofs ??= this.ceilings()) : null; for (const o of this.doors?.objects ?? []) o.visible = !on;
    if (!on) { this.inside = false; this.out = true; }
  }
  /** the shutters that are down, 1 a shop; those shut by hand, as the editor has them */
  private readonly downs = new Uint8Array(UNITS.length);
  private byHand = '';
  isDown(i: number): boolean { return this.downs[i] === 1; }
  /** the shops shut or open: their shutters down, and what they bar */
  private close(shut: boolean, by: string): void {
    const m = this.mall!, core = m.core, hand = new Set(by.split(',')); this.shut = shut; this.byHand = by;
    // (who is in a shop as it shuts is let out: its own stays up)
    this.seat = this.player.on ? core.shop_at(this.player.x, this.player.y, this.player.z) : -1;
    let any = false; UNITS.forEach((u, i) => { const d = i !== this.seat && (shut || hand.has(u.id)); this.downs[i] = d ? 1 : 0; any ||= d; });
    if (any && !this.shutters) {
      const g = (this.shutters = new THREE.Group()); g.name = 'mall shutters'; const mat = m.shell.material as THREE.Material;
      for (let i = 0; i < 66; i++) { const p = core.shutter(i), ix = p.index(); if (ix.length) { const o = new THREE.Mesh(geometry(p.positions(), p.normals(), p.colours(), ix), mat); o.name = `shutter ${i}`; o.renderOrder = this.drawnAt; o.matrixAutoUpdate = false; o.receiveShadow = true; if (this.h.lit) o.layers.set(this.h.probeLayer); g.add(o); } p.free(); }
      m.group.add(g);
    }
    if (this.shutters) for (const o of this.shutters.children) o.visible = this.isDown(Number(o.name.slice(8)));
    this.version++;
  }
  /** what the shut shops bar (wasm/accra-phys statics.rs PRIM_REC) */
  solid(): Float32Array { const d = this.doors, m = this.mall; return d && m && this.downs.includes(1) ? m.core.shutter_solids(d.x, d.y, d.g0, this.downs) : new Float32Array(0); }
  private still = true;
  /** the lift as the physics has it (wasm/accra-phys movers.rs): told when something of it moved, once empty when the mall is gone, else null */
  movers(): Float64Array | null {
    const d = this.doors, m = this.mall;
    if (!d || !m || !this.shown) { if (this.still) return null; this.still = true; return new Float64Array(0); }
    const moved = m.core.lift_stirs(); if (!moved && !this.still) return null; this.still = false; return m.core.lift_movers(d.x, d.y, d.g0);
  }
  /** seen from over its roofs */
  private over = false;
  private get light(): CityLight { const h = this.h; return { shadows: h.lit && h.q.shadowCascades > 0, baked: this.baked }; }
  private baked: RoomLight | null = null;
  /** does a placed light stand in here: only then do its materials ask the city's lamps (place.ts `lamps`). Looked for every other second, and before it is made */
  private look = 0;
  private lampsHere(): void { const d = this.doors!; lamps.set(this.h.lamp((x, y, z) => { const e = x - d.x, n = y - d.y, up = z - d.g0; return up > -3 && up < 14 && Math.abs(e) < 200 && Math.abs(n) < 200 && this.mall!.core.from_in(e, n) < 3; })); }
  /** a thing of the mall's as all of it is drawn: out of the city's reflections, no shadow of its own, before or after the city as the rest */
  private dress(o: THREE.Object3D): void { if (this.h.lit) o.layers.set(this.h.probeLayer); o.castShadow = false; const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !m.transparent) o.renderOrder = this.drawnAt; }
  /** what a ray (three's axes) meets first of the inside while it is drawn: a shop, or -1 for the mall itself */
  pick(r: THREE.Ray): { shop: number; distance: number } | null {
    const d = this.doors, m = this.mall; if (!d || !m || !this.shown) return null;
    const o = r.origin, v = r.direction, a = m.core.look(o.x - d.x, -o.z - d.y, o.y - d.g0, v.x, -v.z, v.y, 160); return a.length ? { shop: a[0], distance: a[1] } : null;
  }
  /** the camera before a shop's door, or inside the main door (-1) */
  view(i: number): void {
    const [x, y, dx, dy] = i < 0 ? [2, 82.6, -Math.sin(2.53), -Math.cos(2.53)] : this.mall?.core.door_of(i) ?? [0, 0, 0, 0], d = this.doors; if (!d || (!dx && !dy)) { this.h.stand(5178.9, 62, -1437.8, Math.PI); return; }
    const o = i < 0 ? 0 : 3.2, e = x + dx * o, n = y + dy * o, up = (i >= 0 && this.mall!.core.unit_level(i)) || (this.mall?.core.floor(e, n) ?? 1), w = this.world(e, n, up + 1.62)!; this.h.stand(...w, Math.atan2(-dx, -dy));
  }

  private async make(): Promise<void> {
    const { q, renderer, lights, lit } = this.h, run = ++this.run, t0 = performance.now(); this.state = 'making'; this.before = memory.byKind();
    try {
      const light = lights?.indoors(true) ? (await Promise.all(['light-up', 'light'].map((f) => fetch(`${import.meta.env.BASE_URL}data/v1/mall/${f}.bin`).then((r) => (r.ok ? r.arrayBuffer() : null))))).filter((b): b is ArrayBuffer => !!b) : [];
      const mall = await Mall.make(renderer, q.mallShops, q.mallGoods, q.mallDrinks, q.mallShine, q.mallFilm, q.mallRacks, q.mallFit, { light: { shadows: lit && q.shadowCascades > 0, baked: light.length === 2 ? lights!.rooms : null }, rest: this.slices.rest }, { scans: q.thatch > 0 ? this.h.stone : null, size: q.thatch, steps: q.thatchRelief, tiles: q.mallRelief }, q.mallGreen, q.mallPanes);
      if (run !== this.run) { mall.dispose(); return; }
      if (light.length === 2) await lights!.rooms!.setBaked(light, lights!.units, MALL_AT.uMallAt.value, this.slices.rest);
      if (run !== this.run) { mall.dispose(); return; }
      this.mall = mall; this.over = false; this.lampsHere(); mall.group.updateMatrixWorld(true); this.baked = light.length === 2 ? lights!.rooms : null; this.guests = new Guests(renderer, this.h.scene, this.light);
      if (q.fountains > 0 && mall.fitout) void this.h.water().then((f) => { const d = this.doors; if (f && d && run === this.run) { f.bring('mall', jets(mall.core, d.x, d.y, d.g0)); this.dry = () => f.bring('mall', null); } });
      this.drawnAt = ORDER; if (mall.fitout) mall.fitout.order = ORDER;
      mall.group.traverse((o) => { this.dress(o); });
      this.root.add(mall.group);
      this.sending = new Sending(mall.group, () => { const art = new Set<THREE.Texture>(mall.sheets()); for (const m of mall.materials()) for (const t of given.get(m) ?? []) art.add(t); return art; }); this.h.scene.add(this.sending.stager.mesh);
      const now = memory.byKind(); let mb = 0; for (const k of Object.keys(now)) if (KINDS.test(k)) mb += (now[k] - (this.before[k] ?? 0)) / 1048576;
      Object.assign(this.made, { ms: Math.round(performance.now() - t0), mb: Math.round(mb), frames: 0 });
      this.at.x = 1e9; this.shut = false; this.byHand = ''; this.downs.fill(0); this.shutters = null; this.state = 'sending';
    } catch (e) { console.error('the mall', e); this.state = 'off'; this.wait = -60; }
  }
  private drop(): void {
    this.run++; this.gone = 0; this.wait = 0; this.show(false); this.air.clear();
    this.dry?.(); this.dry = null; this.sending?.stager.mesh.removeFromParent(); this.sending = null; this.shutters = null; this.shut = false; this.byHand = ''; this.downs.fill(0); this.version++;
    this.alive?.dispose(); this.alive = null; this.guests?.dispose(); this.guests = null; this.roofs?.map.dispose(); this.roofs = null; this.mall?.dispose(); this.mall = null; this.h.lights?.indoors(false); this.state = 'off';
    const now = memory.byKind(); for (const k of Object.keys(now)) if (KINDS.test(k)) memory.remove(k, now[k] - (this.before[k] ?? 0));
  }
  stats(): Record<string, unknown> { return { state: this.state, shown: this.shown, inside: this.inside, sealed: this.sealed, indoors: mainCull.indoors, under: mainCull.under.size, sun: mainCull.sunlit && [...mainCull.sunlit].map((v) => +v.toFixed(2)).join(' '), air: mainCull.air && [...mainCull.air].map((v) => +v.toFixed(2)).join(' '), way: mainCull.way && [...mainCull.way].map((v) => +v.toFixed(2)).join(' '), shut: this.shut, off: Math.round(this.off * 10) / 10, ...this.made }; }
}
const KINDS = /^mall/;
