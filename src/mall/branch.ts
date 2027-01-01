// Branches of Chale City Mall's shops in another building (first the airport: src/airport). The same crate, fronts, fittings, goods, drinks, lettering and furniture as the mall's (src/mall/index.ts); only
// where each stands, how high its ceiling is and which shop it is are the building's own. Nothing of the mall itself is made.
import * as THREE from 'three';
import { mallMaterial } from './material';
import { Sight } from './sight';
import { Fronts, lookOf } from './fronts';
import { Fitout, geometry, kindOf, type PanesQuality } from './fitout';
import { boards } from './boards';
import { Goods, numberOf } from './goods';
import type { Home } from './home';
import { noShine } from './shine';
import { loadRacks, type RacksQuality } from './racks';
import { MallDrinks, type MallDrinksQuality } from './drinks';
import { ROOMS, SHOPS } from './index';
import { never, type Rest } from './staged';
import init, { Mall as Core } from '../wasm/mall/accra_mall.js';

/** a shop: its ring anticlockwise with its front between the third corner and the fourth, its floor, how high its front may go (m), which of the mall's shops it is a branch of (shops.json), and which part of the building it is in */
export interface At { ring: readonly number[]; z: number; tall: number; shop: number; part: number }
const EDGES = [0, 0, 2, 0], FLAT = { scans: null, size: 0, steps: 0, tiles: 0 }, hex = (s: string): number => parseInt(s.slice(1), 16);
export class Branches {
  readonly group = new THREE.Group();
  private constructor(readonly core: Core, readonly at: readonly At[], private readonly sight: Sight, readonly fronts: Fronts, readonly fitout: Fitout, readonly shell: THREE.Mesh, private readonly goods: Goods) { this.group.name = 'branches'; }
  /** `full`, `side`, `drinks`, `racks`: as Mall.make */
  static async make(renderer: THREE.WebGLRenderer, at: readonly At[], home: Home | null, full: number, side: number, drinks: MallDrinksQuality, racks: RacksQuality, panes: PanesQuality, lamps: { value: number }, rest: Rest = never): Promise<Branches> {
    const [, goods, words, art] = await Promise.all([init(), Goods.load(renderer, side, lamps), fetch(`${import.meta.env.BASE_URL}data/v1/mall/letters.bin`).then((r) => r.arrayBuffer()), loadRacks(renderer, racks[1])]);
    const none = new Float32Array(0), f = (v: readonly number[]): Float32Array => new Float32Array(v), core = new Core(none, none, none, none, none, none, none, none, none, none), list = at.map((a) => SHOPS[a.shop]);
    at.forEach(({ ring: r, z, tall, shop, part }) => {
      const s = SHOPS[shop], m = ROOMS.find(([t]) => t.test(s.trade)) ?? [/./, 0xe8e6e1, 0xd8d3c8, 1, 0xe8e6e0], tris = [r[0], r[1], r[2], r[3], r[4], r[5], r[0], r[1], r[4], r[5], r[6], r[7]];
      core.unit(f(r), Uint8Array.from(EDGES), 2, f(tris), m[1], m[2], m[3], hex(s.bg), hex(s.fg), hex(s.accent), lookOf(s.front)); core.ceiling(m[4]); core.at_branch(z, tall, shop, part);
    });
    core.letters(new Uint8Array(words)); core.build(); await rest(); if (home) goods.join(home); core.stock(goods.items, goods.sizes); core.drinks(MallDrinks.rows());
    const made = (glass: boolean): THREE.MeshStandardMaterial => mallMaterial({ glass, lamps, shine: noShine(), level: 0, relief: FLAT }), solid = made(false), pane = made(true), mesh = (glass: boolean): THREE.Mesh => { const m = new THREE.Mesh(geometry(core.positions(glass), core.normals(glass), core.colours(glass), core.index(glass)), glass ? pane : solid); m.name = glass ? 'branches glass' : 'branches shell'; m.matrixAutoUpdate = false; if (glass) m.renderOrder = 6; return m; };
    const sight = new Sight(core), fronts = new Fronts(core, sight), shell = mesh(false), fitout = new Fitout(core, list, solid, pane, goods, full, await MallDrinks.load(renderer, core, drinks), art, racks[0], sight, panes, lamps, { units: at.map((a) => ({ ring: a.ring, edges: EDGES, tall: a.tall })), word: at.map((a) => a.shop) });
    await fronts.fill(solid, pane, home, false, rest); await fitout.fill(rest); const b = new Branches(core, at, sight, fronts, fitout, shell, goods); b.group.add(shell, mesh(true), fronts.group, fitout.group); const signs = await boards(renderer, fitout.boards, lamps, side > 2048); if (signs) b.group.add(signs); return b;
  }
  /** the pictures in their windows from afar (panes.ts), painted from the branches themselves once the lights are up: fitout.ts `paint` */
  paint(renderer: THREE.WebGLRenderer, scene: THREE.Scene, lit: (c: THREE.PerspectiveCamera) => void, done: () => void, hide: readonly THREE.Object3D[]): void { this.fitout.paint(renderer, scene, lit, done, [...this.group.children.filter((o) => o.name === 'branches glass'), ...hide]); }
  private open = -1;
  /** which parts of the building are looked into (a bit each); the nearest shops whole, their doors opening before who is about (x, y, z of their feet each) */
  frame(camera: THREE.PerspectiveCamera, open: number, dt: number, who: Float32Array): void { if (open !== this.open) { this.open = open; this.core.open_parts(open); this.sight.again(); } this.fronts.move(dt, who); this.fronts.frame(camera); this.fitout.frame(camera); }
  /** every lamp: where, and in which shop */
  lampPlaces(): [number, number, number][] { const o: [number, number, number][] = []; this.at.forEach((_, i) => { const own = this.core.hall_lamps(i), l = own.length ? own : this.core.shop_lamps(i), n = own.length ? 4 : 3; for (let k = 0; k < l.length; k += n) o.push([l[k], l[k + 1], l[k + 2] - 0.02]); }); return o; }
  /** one of the mall's models (goods.json) stood elsewhere in the building, `at` a matrix each: the same shape and material, one draw */
  pieces(id: string, at: Float32Array, colour: number): THREE.InstancedMesh {
    const k = numberOf(id), m = new THREE.InstancedMesh(this.goods.near[k], this.goods.own[k] ?? this.goods.things, 0), n = at.length / 16, c = new Uint8Array(n * 4); for (let i = 0; i < n; i++) c.set([colour >> 16, colour >> 8 & 255, colour & 255, 255], i * 4);
    m.instanceMatrix = new THREE.InstancedBufferAttribute(at, 16); m.instanceColor = new THREE.InstancedBufferAttribute(c, 4, true); m.count = n; m.name = id; m.receiveShadow = true; m.matrixAutoUpdate = false; m.computeBoundingSphere(); return m;
  }
  /** its walls and standing things, for the baked light (src/mall/index.ts scene) */
  solids(): THREE.Mesh[] { return [this.shell, ...this.fronts.far, ...this.fitout.shops.flatMap((s) => (s ? [s.group.children[0] as THREE.Mesh] : []))]; }
  kinds(): number { return this.at.filter((a) => kindOf(SHOPS[a.shop])).length; }
}
