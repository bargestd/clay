// The shops' insides (wasm/accra-mall fit.rs): each one's standing things in one mesh, its goods as instances of the few pieces every shop shares.
// Three levels, picked by how far off a shop is (Rust `pick`): whole near by, plain forms further off, and past that a picture of the shop itself in its
// window, with its depths (panes.ts). A shop's places are sent once and never again; what is out of view is dropped by its own bounds.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { Mall as CoreClass, Piece, type Mall as Core } from '../wasm/mall/accra_mall.js';
import plan from './plan.json';
import { numberOf, type Goods } from './goods';
import type { MallDrinks } from './drinks';
import type { Shop } from './signs';
import { Racks, type RackArt } from './racks';
import { never, type Rest } from './staged';
import type { Sight } from './sight';
import { ShopPanes, type Front } from './panes';
import { still } from '../render/stillMatrices';

/** what a trade's shop is fitted as (fit.rs `fit`): the kind and its style; a trade not here has no goods yet */
const KINDS: [RegExp, number, number][] = [
  // (fit.rs and shops.rs `of`, whose first is 10)
  [/sports/, 10, 0], [/photo/, 11, 0], [/souvenirs/, 12, 0], [/appliances/, 13, 0], [/^electronics/, 14, 0], [/tailoring/, 15, 0], [/toys/, 16, 0], [/fine jewellery|^jewellery/, 17, 0], [/accessories/, 18, 0], [/watches/, 19, 0], [/books/, 20, 0], [/home decor/, 21, 0], [/homeware/, 22, 0], [/pharmacy/, 23, 0], [/clinic/, 24, 0], [/beds/, 25, 0], [/forex|bank/, 26, 0], [/bags/, 28, 0], [/^shoes/, 27, 0], [/perfume/, 29, 0], [/make-up/, 30, 0], [/lashes/, 31, 0], [/cosmetics/, 32, 0], [/wigs/, 33, 0], [/salon/, 34, 0], [/^wax print$/, 35, 0], [/empty/, 36, 0],
  [/menswear/, 37, 0], [/jeans/, 38, 0], [/wax-print fashion/, 41, 0], [/shirts/, 42, 0], [/family|trainers/, 39, 0], [/fashion/, 40, 0], [/^phones/, 2, 0], [/computers/, 2, 2],
  [/supermarket|general store/, 3, 0], [/fried chicken|grilled chicken/, 4, 0], [/burgers/, 4, 3], [/pizza/, 4, 1], [/coffee|pastries/, 4, 2], [/chocolate/, 4, 4], [/restaurant/, 4, 5], [/drinks/, 5, 0], [/cinema/, 43, 0],
];
export const kindOf = (s: Shop): [number, number] | null => { const k = KINDS.find(([t]) => t.test(s.trade)); return k ? [k[1], k[2]] : null; };
/** metres to a shop's nearest wall: whole; then plain, and from Quality.mallPanes on a picture of it in its window (Low and Medium: nearer) */
const NEAR = 12;
/** Quality.mallPanes */
export type PanesQuality = readonly [from: number, steps: number];
interface Lot { whole: THREE.Object3D; plain: THREE.Object3D; /** each piece's copies, whole and plain */ of: [THREE.InstancedMesh[], THREE.InstancedMesh[]] }
interface Fitted { group: THREE.Group; lots: Lot[]; first: number; /** its fronts' numbers among the windows' pictures (panes.ts) */ pictures: number[] }

export class Fitout {
  private here = -1; private sorted = true;
  readonly group = new THREE.Group();
  readonly shops: (Fitted | null)[] = [];
  /** the menus and aisle signs to paint (boards.ts) */
  readonly boards: number[][] = [];
  /** a lamp under each parasol (east, north, up) */
  courtLamps: Float32Array = new Float32Array(0);
  private readonly at = new THREE.Vector3(1e9, 0, 0);
  private readonly fronts: Front[] = [];
  goods = 0;
  /** the supermarkets' and the bottle shop's racks: near as made, further off as pictures of themselves */
  racks!: Racks;
  /** the near rows' own meshes (stock.rs ROW on), for the racks and their pictures */
  rowsNear: THREE.BufferGeometry[] = []; firstRow = 0;
  /** `full`: how many shops are drawn whole at once at most (Quality.mallShops) */
  constructor(private readonly core: Core, private readonly list: readonly Shop[], solid: THREE.Material, pane: THREE.Material, stock: Goods, private readonly full: number, private readonly drinks: MallDrinks, art: RackArt | null, reach: number, private readonly sight: Sight, private readonly far_: PanesQuality, lamps: { value: number }, /** branches of the mall's shops in another building (branch.ts): where each stands, and which of the mall's it is */ branch: { units: readonly { ring: readonly number[]; edges: readonly number[]; /** how high its front may go (m) */ tall: number }[]; word: readonly number[] } | null = null) {
    // (its goods are instances: none of its things ever changes place; the plants are put in later, within a shop)
    this.group.name = 'mall shops'; still(this.group);
    const geo = (k: number, far: boolean): THREE.BufferGeometry => { const p = new Piece(k, far), g = geometry(p.positions(), p.normals(), p.colours(), p.index()); p.free(); return g; };
    // (what is made here, then the pack's own meshes; the rows are the last of the first: stock.rs FAR_ROW on)
    const made = Piece.count(), rows = made - 6, near = [...Array.from({ length: made }, (_, k) => geo(k, false)), ...stock.near], far = near.map((g, k) => (k < rows ? geo(k, true) : k < made ? g : stock.far[k - made]));
    // (what can lie on its side and is open there is drawn from both sides: the shared material has a second one for those)
    const open = new Set(CoreClass.loose_open()), twoSided = (m: THREE.Material): THREE.Material => { const c = m.clone(); c.side = THREE.DoubleSide; c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c; }, both = twoSided(stock.things), bothMade = twoSided(solid);
    for (const k of open) { const o = stock.own[k - made]; if (o) o.side = THREE.DoubleSide; }
    this.bothSides = (k) => open.has(k);
    const of = (k: number): THREE.Material => (k < rows ? (open.has(k) ? bothMade : solid) : k < made ? stock.rows : stock.own[k - made] ?? (open.has(k) ? both : stock.things));
    this.model = (k) => near[k];
    // (a water bottle's mesh is its form for the physics alone: the drinks draw it, drinks.ts)
    const keg = made + numberOf('bottle');
    let lots = 0;
    const build = (i: number, name: string, ball: THREE.Sphere | null): Fitted => {
      const f: Fitted = { group: new THREE.Group(), lots: [], first: lots, pictures: [] };
      f.group.name = name;
      const room = new THREE.Mesh(geometry(core.room_positions(), core.room_normals(), core.room_colours(), core.room_index()), solid);
      room.name = `${name} room`; room.receiveShadow = true; f.group.add(room);
      const cases = core.pane_index(); if (cases.length) { const p = new THREE.Mesh(geometry(core.pane_positions(), core.pane_normals(), core.pane_colours(), cases), pane); p.name = `${name} cases`; p.renderOrder = 6; f.group.add(p); }
      const b = core.boards(); for (let k = 0; k < b.length; k += 8) { const q = Array.from(b.subarray(k, k + 8)); if (q[7] >= 100 && q[7] < 1100) q[7] += branch?.word[i] ?? i; this.boards.push(q); }
      for (let l = 0; l < core.lots(); l++) {
        const lot: Lot = { whole: new THREE.Group(), plain: new THREE.Group(), of: [[], []] }, [x, y, r] = core.lot(l), round = ball ?? new THREE.Sphere(new THREE.Vector3(x, (i < list.length ? core.unit_level(i) : core.floor(x, y)) + 1.2, -y), r + 1.5);
        for (const plain of [false, true]) {
          const counts = core.goods_counts(l, plain), places = core.goods_places(l, plain), tints = core.goods_colours(l, plain);
          let at = 0;
          memory.add('mall goods', places.byteLength + tints.byteLength);
          counts.forEach((n, k) => {
            if (!n) return;
            const mesh = new THREE.InstancedMesh((plain ? far : near)[k], of(k), 0);
            mesh.instanceMatrix = new THREE.InstancedBufferAttribute(places.slice(at * 16, (at + n) * 16), 16); mesh.instanceColor = new THREE.InstancedBufferAttribute(tints.slice(at * 4, (at + n) * 4), 4, true);
            mesh.count = n; mesh.boundingSphere = round; mesh.receiveShadow = true; lot.of[plain ? 1 : 0][k] = mesh; if (k !== keg) (plain ? lot.plain : lot.whole).add(mesh);
            at += n;
          });
        }
        lot.whole.visible = false; f.group.add(lot.whole, lot.plain); f.lots.push(lot); this.all.push(lot); lots++;
      }
      f.group.traverse((o) => { o.matrixAutoUpdate = false; });
      this.group.add(f.group);
      return f;
    };
    const shop = (s: Shop, i: number): Fitted | null => {
      const kind = kindOf(s);
      if (!kind) return null;
      this.goods += core.fit_shop(i, kind[0], kind[1], i * 7 + 3);
      const u = (branch?.units ?? plan.units)[i], z = core.unit_level(i), box = new THREE.Box3();
      for (let k = 0; k < u.ring.length; k += 2) { box.expandByPoint(new THREE.Vector3(u.ring[k], z, -u.ring[k + 1])); box.expandByPoint(new THREE.Vector3(u.ring[k], z + 3.4, -u.ring[k + 1])); }
      const f = build(i, s.name, core.lots() > 1 || (u as { up?: boolean }).up ? null : box.getBoundingSphere(new THREE.Sphere()));
      u.edges.forEach((e, k) => {
        if (e !== 2) return;
        const n = u.ring.length / 2, j = (k + 1) % n, a: [number, number] = [u.ring[k * 2], u.ring[k * 2 + 1]], b: [number, number] = [u.ring[j * 2], u.ring[j * 2 + 1]];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1.2) { f.pictures.push(this.fronts.length); this.fronts.push({ shop: i, a, b, z: z + 0.12, head: z + Math.min(core.front_top(i), (branch?.units[i].tall ?? 1e9) - 0.1), deep: core.front_deep(i, ...a, ...b) }); }
      });
      return f;
    };
    this.fill = async (rest) => {
    for (let i = 0; i < list.length; i++) { this.shops.push(shop(list[i], i)); await rest(); }
    if (!branch) {
    this.goods += core.fit_court(11);
    this.courtLamps = core.fit_lamps();
    this.shops.push(build(list.length, 'Court', null)); await rest();
    for (let k = 0; k < core.kiosks(); k++) { this.goods += core.fit_kiosk(k); this.shops.push(build(list.length + 1 + k, `Kiosk ${k + 1}`, null)); await rest(); }
    }
    drinks.fill(stock, near[made - 5], near[made - 4]); this.group.add(drinks.group);
    this.firstRow = made - 5; this.rowsNear = near.slice(made - 5, made); this.racks = new Racks(core, solid, stock, this.rowsNear, art, reach); this.group.add(this.racks.group);
    if (this.fronts.length) { this.panes = new ShopPanes(this.fronts, far_[1]); this.group.add(this.panes.mesh); }
    };
  }
  /** every shop fitted, one after another; `rest`: asked between two */
  readonly fill: (rest: Rest) => Promise<void>;

  private readonly all: Lot[] = [];
  /** a lot's copies of one piece, whole (0) or plain (1), in the order the core has them; and a piece's near model (loose.ts) */
  copies(lot: number, plain: number, k: number): THREE.InstancedMesh | undefined { return this.all[lot]?.of[plain][k]; }
  readonly bothSides: (k: number) => boolean;
  readonly model: (k: number) => THREE.BufferGeometry;

  /** the pictures, painted from the shops themselves, lit as they are: once the lights are up. `lit` readies the lights for a camera, `done` puts them away */
  paint(renderer: THREE.WebGLRenderer, scene: THREE.Scene, lit: (c: THREE.PerspectiveCamera) => void, done: () => void, hide: THREE.Object3D[]): void {
    const list = this.list;
    const P = this.panes; if (!P || P.ready) return;
    const seen = hide.map((o) => o.visible); for (const o of hide) o.visible = false;
    this.racks.asPictures(0, 0, 0);
    P.paint(renderer, (i, cam) => {
      const f = P.fronts[i], shop = this.shops[f.shop]!;
      for (const s of this.shops) if (s) s.group.visible = s === shop;
      // (a drinks shop's shelves are full in its plain form alone: near by they are laid from the eye)
      const whole = shop.lots.length === 1 && kindOf(list[f.shop])?.[0] !== 5;
      for (const l of shop.lots) { l.whole.visible = whole; l.plain.visible = !whole; }
      lit(cam); renderer.render(scene, cam); done();
    });
    hide.forEach((o, i) => { o.visible = seen[i]; });
    this.show(this.core.levels());
  }
  /** the pictures from their files (tools/mall/fronts.mjs), kept as the reflections are: the root of c / (c + 8), and their depths. `glow`: how bright they are shown */
  pictures(t: THREE.Texture, deep: THREE.Texture, glow: { value: number }): void { if (this.panes && !this.panes.ready) { this.panes.set(t, deep, true, glow); this.show(this.core.levels()); } }
  /** the windows' pictures (panes.ts), once the shops are fitted */
  panes: ShopPanes | null = null;
  /** From over the roofs only what stands in the open court is drawn (its number among the shops), not the shops under them: 342 draws of the mall's 495 there (30 Dec 2026) */
  private over_ = false;
  over(on: boolean, court: number): void {
    if (on === this.over_) return; this.over_ = on; this.racks.group.visible = this.drinks.group.visible = !on;
    if (on) this.shops.forEach((s, i) => { if (s && i !== court) { s.group.visible = false; for (const p of s.pictures) this.panes?.show(p, false); } }); else this.show(this.core.levels()); this.panes?.flush();
    this.at.x = Infinity;
  }
  private show(v: Uint8Array): void {
    if (this.over_) return;
    // (what is out of sight is left out, its picture too: sight.rs; a shop some of whose aisles are seen keeps the rest of them out)
    const q = this.forced ? null : this.sight.lots, on = (i: number): boolean => !q?.length || q[i] === 1;
    for (let n = 0; n < this.shops.length; n++) {
      const s = this.shops[n]; if (!s) continue; const any = !q?.length || this.sight.rooms[n] !== 0; let far = s.pictures.length > 0 && !!this.panes?.ready;
      for (let k = 0; k < s.lots.length; k++) { const i = s.first + k, l = s.lots[k], w = v[i] === 2, o = on(i); if (v[i]) far = false; l.whole.visible = o && w; l.plain.visible = o && !w; }
      s.group.visible = any && !far; for (const p of s.pictures) this.panes?.show(p, any && far);
    }
    this.panes?.flush();
  }
  /** The shop one stands in is drawn front to back: its goods, its room, then the mall. (three sorts by material before depth: the walls and the floor were
   *  lit first and then painted over by all that stands before them.) Only on going in or out. */
  /** (false: as three sorts them, for tools/mall/time.mjs) */
  frontFirst(on: boolean): void { this.inside(-1); this.sorted = on; this.at.x = Infinity; }
  /** (false: the shops behind the walls of the one stood in are drawn too, for tools/mall/time.mjs) */
  askWalls(on: boolean): void { this.core.ask_walls(on); this.sight.again(); this.at.x = Infinity; }
  private forced = false; private seen = -1;
  /** what its opaque things are drawn at (in the city after its buildings, before its ground: src/mall/city.ts) */
  order = 0;
  private inside(shop: number): void {
    if (!this.sorted) shop = -1;
    if (shop === this.here) return;
    for (const [i, first] of [[this.here, false], [shop, true]] as const) this.shops[i]?.group.traverse((o) => { if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent) o.renderOrder = this.order + (!first ? 0 : o instanceof THREE.InstancedMesh ? -2 : -1); });
    this.here = shop;
  }
  /** each frame: nothing but one call unless a shop changes level */
  frame(camera: THREE.PerspectiveCamera, now = performance.now()): void {
    if (this.over_) return;
    const east = camera.position.x, north = -camera.position.z, level = camera.position.y - 1.6;
    let fresh = false; const seen = this.sight.frame(camera);
    if (Math.hypot(east - this.at.x, north - this.at.y, level - this.at.z) >= 0.4) {
      this.at.set(east, north, level);
      fresh = this.core.pick(east, north, level, NEAR * (this.full < 3 ? 0.6 : this.full < 5 ? 0.75 : 1), this.far_[0], this.full);
      if (fresh) this.levels = this.core.levels();
      this.inside(this.core.shop_at(east, north, level));
    }
    if (seen !== this.seen) { this.seen = seen; fresh = true; }
    if (fresh && !this.forced) this.show(this.levels);
    if (this.racks.frame(camera, fresh)) fresh = true;
    this.drinks.frame(camera, fresh, now);
  }
  /** for the pages: every shop at one level (null: by distance) */
  private levels: Uint8Array = new Uint8Array(0);
  force(level: 0 | 1 | 2 | null): void { this.forced = level !== null; this.show(level === null ? this.core.levels() : new Uint8Array(this.core.levels().length).fill(level)); }
}
export function geometry(pos: Float32Array, nrm: Int8Array, tint: Uint8Array, index: Uint32Array): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), ix = pos.length / 3 < 65536 ? Uint16Array.from(index) : index;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  memory.add('mall', pos.byteLength + nrm.byteLength + tint.byteLength + ix.byteLength);
  return g;
}
