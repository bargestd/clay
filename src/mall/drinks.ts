// The drinks on the mall's nearest shelves: the city's own bottles, seen through (Kobina, 28 Dec 2026: "the bottles shots I'm seeing aren't like they should look").
// Which stand where is worked out from the shelves in Rust (wasm/accra-mall stock.rs `Near`), dealt to their meshes in Rust (wasm/accra-trade `Shelf`) and
// drawn by the bars' renderer (src/render/tradeDrinks.ts), with the shop round them in place of a beach. Past their reach a row is painted (goods.ts).
// The water dispensers' bottles are drawn so too, wherever they roll (loose.rs `kegs`), at every distance their shop is.
// Cost: laid again after 0.4 m, when a shop changes level or a water bottle moves, dealt again as the view turns by 12 degrees: nothing on any other frame.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { DRINKS, drinkRow } from '../render/tradeBottles';
import { StandDrinks } from '../render/tradeDrinks';
import { ViewCull } from '../render/viewCull';
import initTrade, { Shelf } from '../wasm/trade/accra_trade.js';
import type { Mall as Core } from '../wasm/mall/accra_mall.js';
import list from './goods.json';
import type { Goods } from './goods';

export type MallDrinksQuality = readonly [reach: number, most: number, real: number];
/** within this of the eye a row's second line is real too (m) */
const TWO = 2.6;

export class MallDrinks {
  readonly group = new THREE.Group();
  /** each thing for sale: its row among the city's drinks (-1: none) */
  static rows(): Int32Array { const at = new Map(DRINKS.map((d, i) => [d.id, i])); return Int32Array.from(list.items, (q) => at.get(q.id) ?? -1); }
  /** real bottles laid now */
  laid = 0;
  private readonly shelf = new Shelf();
  private readonly painted: THREE.InstancedMesh[] = [];
  private readonly view = new ViewCull();
  private readonly pack = new Float32Array(33);
  private readonly at = new THREE.Vector3(1e9, 0, 0);
  private readonly dealt = new THREE.Vector3(1e9, 0, 0);
  private version = -1;
  private constructor(private readonly core: Core, private readonly real: StandDrinks | null, private readonly mem: () => ArrayBuffer, private readonly q: MallDrinksQuality) { this.group.name = 'mall drinks'; this.view.setMargin(24); real?.tell(this.shelf); if (real) this.group.add(real.group); }

  static async load(renderer: THREE.WebGLRenderer, core: Core, q: MallDrinksQuality): Promise<MallDrinks> {
    const kernel = initTrade(), [reach, most, real] = q, [w, d] = await Promise.all([kernel, reach > 0 && most > 0 ? StandDrinks.load(renderer, { reach, real, most }, kernel, undefined, true) : null]);
    core.kegs(drinkRow('water-keg'), drinkRow('water-keg-turned'));
    return new MallDrinks(core, d, () => w.memory.buffer as ArrayBuffer, q);
  }
  /** the painted rows, once every shop is fitted */
  fill(goods: Goods, tin: THREE.BufferGeometry, bottle: THREE.BufferGeometry): void {
    const most = this.core.drink_rows();
    [tin, bottle].forEach((g, k) => {
      const m = new THREE.InstancedMesh(g, goods.drinks, 0), n = Math.max(1, most[k]);
      m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); m.instanceColor = new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.name = 'mall drinks painted'; m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.count = 0; m.visible = false;
      memory.add('mall goods', n * 68); this.painted.push(m); this.group.add(m);
    });
  }
  /** once a frame; `fresh`: a shop changed level */
  frame(camera: THREE.PerspectiveCamera, fresh: boolean, now: number): void {
    const p = camera.position, { real, core, shelf } = this;
    let deal = fresh;
    if (fresh || core.kegs_moved() || p.distanceToSquared(this.at) > 0.16) {
      this.at.copy(p); deal = true;
      this.laid = core.near_drinks(p.x, p.y, p.z, real ? this.q[0] : 0, this.q[1], TWO);
      if (real) shelf.put(core.near_bottles());
      this.painted.forEach((m, k) => {
        const at = core.near_places(k), n = at.length / 16, c = m.instanceColor!;
        m.count = n; m.visible = n > 0;
        if (!n) return;
        m.instanceMatrix.array.set(at); m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, at.length); m.instanceMatrix.needsUpdate = true;
        c.array.set(core.near_looks(k)); c.clearUpdateRanges(); c.addUpdateRange(0, n * 4); c.needsUpdate = true;
      });
    }
    if (!real) return;
    if (this.laid) {
      this.view.update(camera, null);
      if (deal || this.view.version !== this.version || p.distanceTo(this.dealt) > shelf.drinks_step()) { this.version = this.view.version; this.dealt.copy(p); this.view.pack(this.pack, 0); shelf.deal(this.pack, p.x, p.y, p.z); real.show(shelf, this.mem()); }
    } else if (deal) { shelf.deal(this.pack, p.x, p.y, p.z); real.show(shelf, this.mem()); }
    real.frame(this.group as unknown as THREE.Scene, now);
  }
}
