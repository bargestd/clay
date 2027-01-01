// Chale City Mall (docs/research/accra-mall; wasm/accra-mall): the inside of the mall by the airport, its real plan with our own shops. Made once at load;
// the playground (playground/mall.html) and, once Kobina has seen it, the game both make it here.
import * as THREE from 'three';
import { still } from '../render/stillMatrices';
import plan from './plan.json';
import shopList from './shops.json';
import { mallMaterial } from './material';
import type { Shop } from './signs';
import { Sight } from './sight';
import { Fronts, lookOf } from './fronts';
import { Fitout, geometry, kindOf, type PanesQuality } from './fitout';
import { loadDeep } from './panes';
import { boards } from './boards';
import { Goods } from './goods';
import { Home } from './home';
import { Cinema } from './cinema';
import { loadShine, noShine, type Shine } from './shine';
import goodsList from './goods.json';
import { loadRacks, type RackArt, type RacksQuality } from './racks';
import { MallDrinks, type MallDrinksQuality } from './drinks';
import { given, inCity, setFields, type CityLight } from './place';
import { never, type Rest } from './staged';
import { loadKtx2 } from '../render/ktx2';
import type { Relief } from './relief';
import { plants } from './green';
import { memory } from '../stream/memory';
import init, { Mall as Core, noise_tile } from '../wasm/mall/accra_mall.js';

export const SHOPS = shopList as Shop[];
/** a trade's room: its walls, its floor, the floor's finish (accra-mall `finish`) and its ceiling (a dark one is bare paint) */
export const ROOMS: [RegExp, number, number, number, number][] = [
  [/supermarket|general store/, 0xe6e5df, 0xa9a8a2, 1, 0xe8e6e0],
  [/menswear|shirts/, 0xb9ab97, 0x7a5a40, 4, 0x2a2a2c], [/tailor/, 0xc4b08e, 0x8f6b48, 4, 0xe8e6e0], [/jeans/, 0x9a5c46, 0x6d5a4a, 4, 0x1f2022], [/wax/, 0xf0e4cc, 0xa06c42, 4, 0xe8e2d4], [/family/, 0xd6d2c8, 0xb3ab9c, 1, 0xd8d6d0], [/trainers/, 0xe6e2e4, 0xb9b4b2, 1, 0x26262a], [/fashion/, 0xdcd0c0, 0xb39470, 4, 0x34322f],
  [/^shoes/, 0xe6ded0, 0x9d7650, 4, 0xe8e2d6], [/bags/, 0xc9ab84, 0x6f4e36, 4, 0x3a2c22], [/fine jewellery|^jewellery/, 0x3f3631, 0x55483f, 9, 0x241f1d], [/watches/, 0x49505e, 0x3c4048, 9, 0x1e2126], [/access/, 0xcfc2ae, 0xb9ad9b, 17, 0xd8d2c8],
  [/perfume/, 0x2b2430, 0x2a262c, 17, 0x19161c], [/make-up/, 0x3a3438, 0x1f1d20, 1, 0x1c1a1d], [/lash/, 0xd9bcc6, 0xb9a9aa, 1, 0xd8cace], [/wig/, 0xd9aebd, 0xb7aaa6, 1, 0xd8ccd0], [/salon/, 0xd9b48c, 0xa6907a, 1, 0xd6cabb], [/cosm/, 0xb4c49e, 0xb39a76, 4, 0xd4d9ca],
  [/^phones/, 0xeef0f1, 0xcfd2d3, 1, 0xe8e9ea], [/computer/, 0xdfe3e6, 0x9da2a6, 1, 0x2a2e33], [/^electronic/, 0x4a4d52, 0x8a8c90, 1, 0x1d1e21], [/appliance/, 0x5a5c61, 0xb4b6b8, 1, 0x232427],
  [/chicken/, 0xcfc1a8, 0x9a9084, 1, 0xd2cabc], [/burger/, 0xcdb798, 0x8f8a84, 1, 0x2b2826], [/pizza/, 0xcfbfa2, 0xaca79c, 1, 0xd2c8b6], [/pastr|coffee/, 0xcdbca2, 0x9a7350, 4, 0x3a322b], [/chocolate/, 0xd2b592, 0x6d4a32, 4, 0x33231a], [/restaurant/, 0xdccbb4, 0x94704f, 4, 0x2f2925], [/drinks/, 0xd9c6a8, 0x8f7a64, 1, 0x2e2622],
  [/bank/, 0xe2dccf, 0x9c9488, 1, 0xc8c8c4], [/forex/, 0xdfe5dc, 0x586069, 9, 0xe4e8e2], [/pharm/, 0xc4dacd, 0xb4bab8, 1, 0xd8dad8], [/clinic/, 0xb4cbd9, 0x93a3ad, 1, 0xd8dada],
  [/toy/, 0x6fc2ea, 0xf0c95c, 1, 0x2f86c4], [/book/, 0xe6dcc6, 0x8f653f, 4, 0xe6dfd0], [/sport/, 0xd6d8d9, 0x5a5e62, 9, 0x222427], [/souvenir/, 0xb98f64, 0x7b5230, 4, 0x4a3322], [/photo/, 0xc9c4b8, 0x8f8b84, 1, 0xd6d4ce],
  [/bed/, 0xd9dde6, 0xb8976c, 4, 0xe8e6e2], [/decor/, 0xd6cab6, 0x9c7c58, 4, 0xe6dfd2], [/homeware/, 0xf2e8d6, 0xb58f62, 4, 0xe8e2d4], [/empty/, 0xb7b5af, 0x9a9894, 1, 0x8d8c88],
];
const hex = (s: string): number => parseInt(s.slice(1), 16);

/** in a city (src/mall/city.ts): its sun and sky, and who is asked between two pieces of the making */
export interface InCity { light: CityLight; rest: Rest }

/** no depth, and the stacked stone its mean colour (src/mall/relief.ts) */
const FLAT: Relief = { scans: null, size: 0, steps: 0, tiles: 0 };
export class Mall {
  readonly group = new THREE.Group();
  /** the shell, for what must know what is solid */
  readonly shell: THREE.Mesh;
  readonly fitout: Fitout | null;
  readonly glass: THREE.Mesh;
  readonly fronts: Fronts;
  readonly cinema: Cinema;
  private constructor(readonly core: Core, full: number, readonly goods: Goods | null, readonly drinks: MallDrinks | null, readonly lamps: { value: number }, readonly shine: Shine, private readonly polish: number, private readonly art: RackArt | null, private readonly reach: number, readonly home: Home | null = null, private readonly relief: Relief = FLAT, far: PanesQuality = [16, 10]) {
    this.group.name = 'mall';
    this.shell = this.mesh(false);
    this.glass = this.mesh(true);
    this.sight = new Sight(core); this.fronts = new Fronts(core, this.sight);
    this.group.add(this.shell, this.glass, this.fronts.group);
    this.cinema = new Cinema(core, this.shell.material as THREE.Material, this.glass.material as THREE.Material, home, polish > 1);
    this.group.add(this.cinema.group);
    this.fitout = goods && drinks ? new Fitout(core, SHOPS, this.shell.material as THREE.Material, this.glass.material as THREE.Material, goods, full, drinks, this.art, this.reach, this.sight, far, lamps) : null;
    if (this.fitout) { this.group.add(this.fitout.group); }
  }
  /** `full`: how many shops are drawn whole at once (Quality.mallShops; 0: empty rooms); `side`: the goods' picture (Quality.mallGoods); `drinks`: Quality.mallDrinks; `polish`: Quality.mallShine; `film`: Quality.mallFilm; `racks`: Quality.mallRacks; `fit`: Quality.mallFit; `relief`: Quality.mallRelief, thatch, thatchRelief; `green`: Quality.mallGreen */
  static async make(renderer: THREE.WebGLRenderer, full: number, side: number, drinks: MallDrinksQuality, polish = 0, film = 1, racks: RacksQuality = [4, 0], fit = 2, city: InCity | null = null, relief: Relief = FLAT, green = 1, far: PanesQuality = [16, 10]): Promise<Mall> {
    relief.scans?.want();
    const rest = city?.rest ?? never;
    const lamps = { value: 1 }, [wasm, goods, words, art] = await Promise.all([init(), full > 0 ? Goods.load(renderer, side, lamps) : null, fetch(`${import.meta.env.BASE_URL}data/v1/mall/letters.bin`).then((r) => r.arrayBuffer()), full > 0 ? loadRacks(renderer, racks[1]) : null]);
    const f = (v: number[]): Float32Array => new Float32Array(v);
    const core = new Core(f(plan.court.flat()), f(plan.hall.flat()), f(plan.ways.flat()), f(plan.courtRing), f(plan.hallRing), f(plan.hallTop), f(plan.tops), f(plan.walls.flat()), f(plan.gates.flat()), f(plan.lamps.flat()));
    plan.units.forEach((u, i) => {
      const s = SHOPS[i], r = ROOMS.find(([t]) => t.test(s.trade)) ?? [/./, 0xe8e6e1, 0xd8d3c8, 1, 0xe8e6e0];
      core.unit(f(u.ring), Uint8Array.from(u.edges), u.door, f(u.tris), r[1], r[2], r[3], hex(s.bg), hex(s.fg), hex(s.accent), lookOf(s.front)); core.ceiling(r[4]); if ((u as { up?: boolean }).up) core.raise();
    });
    setFields(core, noise_tile(512)); core.letters(new Uint8Array(words)); await rest();
    core.build(); await rest();
    core.mirrors(Uint8Array.from(SHOPS, (s) => kindOf(s)?.[0] ?? 255));
    const shine = noShine(), [home] = await Promise.all([goods ? Home.load(renderer, fit, lamps, shine, polish) : null, polish ? loadShine(core, shine, polish < 2) : null]);
    if (goods && home) goods.join(home);
    if (goods) { core.stock(goods.items, goods.sizes); core.drinks(MallDrinks.rows()); }
    const mall = new Mall(core, full, goods, goods ? await MallDrinks.load(renderer, core, drinks) : null, lamps, shine, polish, art, racks[0], home, relief, far);
    mall.wasm = wasm.memory; await rest(); await mall.fronts.fill(mall.shell.material as THREE.Material, mall.glass.material as THREE.Material, home, polish > 0, rest); await mall.fitout?.fill(rest);
    if (mall.fitout) { const p = await plants(renderer, core, green); if (p) { mall.fitout.shops[SHOPS.length]!.group.add(p); still(mall.fitout.group); } }
    if (!film) mall.cinema.glow = 0;
    mall.cinema.outside = { shops: [mall.fronts.group, ...(mall.fitout ? [mall.fitout.group] : [])], shell: [mall.shell, mall.glass] };
    if (mall.fitout) { const ub = core.upper_boards(); for (let k = 0; k < ub.length; k += 8) mall.fitout.boards.push(Array.from(ub.subarray(k, k + 8)));
      const b = await boards(renderer, mall.fitout.boards, lamps, side > 2048); if (b) mall.group.add(b);
      if (city) { const p = await loadKtx2(renderer, [`${import.meta.env.BASE_URL}textures/mall_fronts.ktx2`], { aniso: 4, color: [false] }); memory.add('mall pictures', p.gpuBytes); mall.fitout.pictures(p.textures[0], await loadDeep(), mall.glow); } }
    if (city) { await rest(); for (const m of mall.materials()) inCity(m, city.light); }
    return mall;
  }
  /** what of it the eye can see */
  readonly sight: Sight;
  /** the core's memory, for what is read out of it through a view (sound.ts, loose.ts) */
  wasm!: WebAssembly.Memory;
  /** the pictures in the shops' windows, how bright */
  readonly glow = { value: 1 };
  /** the picture's units against the mall's own page, where all of it is set (1 there): its lamps, its screens and signs, what it reflects. `lit`: how its lamps burn */
  gain(k: number, lit = 1): void {
    this.lamps.value = k * lit; this.shine.uShine.value = this.shine.uShineTex.value ? k * lit : 0; this.glow.value = k * lit; this.cinema.gain = k; this.fronts.glow?.color.setHex(0xffe2b0).multiplyScalar(k * lit);
  }
  materials(): Set<THREE.Material> { const all = new Set<THREE.Material>(); this.group.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) for (const q of Array.isArray(m) ? m : [m]) all.add(q); }); return all; }
  /** the pictures its materials will ask for, to send them beforehand */
  sheets(): THREE.Texture[] { return [this.shine.uShineTex.value, this.shine.uShineMap.value].filter((t): t is THREE.DataArrayTexture => !!t); }
  /** all of it let go: its buffers, its programs, its pictures, the crate's own memory */
  dispose(): void {
    const art = new Set<THREE.Texture>(this.sheets());
    for (const m of this.materials()) { for (const t of given.get(m) ?? []) art.add(t); m.dispose(); }
    this.group.traverse((o) => { const m = o as THREE.InstancedMesh; m.geometry?.dispose(); if (m.isInstancedMesh) m.dispose(); });
    for (const t of art) t.dispose();
    this.group.removeFromParent(); this.core.free();
  }
  private mesh(glass: boolean): THREE.Mesh {
    const c = this.core, g = geometry(c.positions(glass), c.normals(glass), c.colours(glass), c.index(glass));
    const m = new THREE.Mesh(g, mallMaterial({ glass, lamps: this.lamps, shine: this.shine, level: this.polish, relief: this.relief }));
    m.name = glass ? 'mall glass' : 'mall shell'; m.matrixAutoUpdate = false; m.receiveShadow = !glass; m.castShadow = !glass;
    // (after the bottles, which take the place of what is behind them: tradeDrinks.ts GLASS_ORDER)
    if (glass) m.renderOrder = 6;
    return m;
  }
  /** what the light bounces off, for tools/mall/bake.mjs: each triangle's corners (nine numbers) and its colour (three, linear) */
  scene(): { corners: Float32Array; colours: Float32Array } {
    const lin = (v: number): number => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    // (a geometry, where it stands when it is one of many, `flat` its one colour when it has none at its corners, `own` the shop's colour where the corners ask for it)
    // (where a hidden strip shines along the plaster its red is how strongly, not a colour: material.ts 30)
    const PLASTER = [231, 227, 219]; type Bit = { g: THREE.BufferGeometry; m?: ArrayLike<number>; flat?: number[]; own?: ArrayLike<number> };
    const bits: Bit[] = [this.shell, ...this.cinema.parts, ...this.fronts.far, ...(this.fitout?.shops ?? []).flatMap((s) => (s ? [s.group.children[0] as THREE.Mesh] : []))].map((m) => ({ g: m.geometry }));
    if (this.fitout) {
      bits.push(...this.fitout.racks.stands());
      // (the court's parasols, which keep its light off the tables: plain cloth)
      const shades = new Set(this.goods!.far.slice(goodsList.meshes.findIndex((q) => q.id.startsWith('parasol'))));
      for (const l of this.fitout.shops[SHOPS.length]!.lots) for (const o of l.plain.children as THREE.InstancedMesh[]) if (shades.has(o.geometry)) for (let i = 0; i < o.count; i++) bits.push({ g: o.geometry, m: (o.instanceMatrix.array as Float32Array).subarray(i * 16, i * 16 + 16), flat: [0.45, 0.32, 0.24] });
    }
    const total = bits.reduce((n, q) => n + q.g.index!.count, 0), corners = new Float32Array(total * 3), colours = new Float32Array(total);
    let o = 0;
    for (const { g, m, flat, own } of bits) {
      const p = g.getAttribute('position').array, t = g.getAttribute('tint').array, ix = g.index!.array;
      for (let i = 0; i < ix.length; i++) {
        const v = ix[i] * 3, f = ix[i - (i % 3)] * 4, c = own && t[f] === 255 && t[f + 1] === 0 && t[f + 2] === 255 ? own[i % 3] : t[f + 3] === 30 ? PLASTER[i % 3] : t[f + (i % 3)]; for (let k = 0; k < 3; k++) corners[(o + i) * 3 + k] = m ? m[k] * p[v] + m[4 + k] * p[v + 1] + m[8 + k] * p[v + 2] + m[12 + k] : p[v + k];
        colours[o + i] = flat ? flat[i % 3] : lin(c) * (t[f + 3] === 3 ? 0.6 : 1);
      }
      o += ix.length;
    }
    return { corners, colours };
  }
  /** every lamp: east, north, up; in a shop (its number) or on a walkway (-1) */
  lampPlaces(): { at: [number, number, number]; shop: number; /** in a bank's hall: 0 a downlight, 1 a length of the strip hidden in its ceiling, 2 the lamp over a cash machine */ kind?: number }[] {
    const out: { at: [number, number, number]; shop: number; kind?: number }[] = plan.lamps.map(([x, y]) => ({ at: [x, y, this.core.floor(x, y) + 4.28], shop: -1 }));
    const up = this.core.upper_lamps(); for (let k = 0; k < up.length; k += 4) out.push({ at: [up[k], up[k + 1], up[k + 2]], shop: -4 - up[k + 3] });
    SHOPS.forEach((s, i) => { if (/cinema/.test(s.trade)) return; const own = /^bank$/.test(s.trade) ? this.core.hall_lamps(i) : []; if (own.length) { for (let k = 0; k < own.length; k += 4) out.push({ at: [own[k], own[k + 1], own[k + 2]], shop: i, kind: own[k + 3] }); return; } const l = this.core.shop_lamps(i); for (let k = 0; k < l.length; k += 3) out.push({ at: [l[k], l[k + 1], l[k + 2] - 0.02], shop: i }); });
    for (const [x, y] of [[4, -6], [12, 0], [20, -2], [12, -12], [22, -10], [30, -7]]) out.push({ at: [x, y, this.core.floor(x, y) + 8.7], shop: -2 });
    const c = this.fitout?.courtLamps ?? []; for (let k = 0; k < c.length; k += 3) out.push({ at: [c[k], c[k + 1], c[k + 2]], shop: -3 });
    return out;
  }
}
