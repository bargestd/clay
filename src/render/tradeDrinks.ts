// The stands' bottles, glasses, cups and ice as the city draws them (Kobina, 22 Dec 2026: docs/worklog/drinks-session.md):
// which stand where, wasm/accra-trade (drinks.rs), on the stands' own refresh; how they look, src/render/tradeBottles.ts.
//
// Six meshes (2,744 triangles to 48), each bottle on the leanest that looks as the finest does from where the eye is, by its own shape
// and by how large it is seen; each mesh one instanced draw, nearest first so the near ones' pixels hide the far ones' before they are
// worked out. None is drawn that is out of view, or in a fridge seen from behind. Within Quality.drinksReal m a pixel follows its ray through the glass and the
// drink to what stands behind, out of one half-size copy of the scene; past it, and at every distance on Low and Medium, the
// plain ones: the same outlines and labels, the drink's bend worked out as an upright cylinder's, no copy. Past
// Quality.drinks m a stand shows painted faces that are part of its middle mesh (src/render/trade.ts).
import * as THREE from 'three';
import type { Trade as TradeCore } from '../wasm/trade/accra_trade.js';
import { memory } from '../stream/memory';
import { loadKtx2 } from './ktx2';
import { Behind, BOTTLE_REC, BottleSet, bottleMaterial, bottleMesh, bottleTables, bottleTime, footMaterial, footPlainMaterial, footSet, handleGeometry, iceGeometry, iceMaterial, depthFirst, lightAround, MESHES, plainMaterial, type BottleCarry, type BottleMaps } from './tradeBottles';

/** how the bottles are drawn on a preset (src/core/quality.ts drinks, drinksReal, drinksMost) */
export interface DrinksQuality { reach: number; real: number; most: number }

/** a kernel that deals the bottles to their meshes: the stands', or a mall's shelves (wasm/accra-trade lib.rs `Shelf`) */
export type DrinksCore = Pick<TradeCore, 'set_drink_needs' | 'set_drink_reach' | 'drinks_count' | 'drinks_ptr' | 'drinks_nearest'>;

/** the kernel's lists (wasm/accra-trade drinks.rs `list`): the bottles that are seen through, a mesh each, the finest first; the plain
 *  ones; the ice near and further; the mugs' handles near, further and plain; what the bottles do to what they stand on */
const M = MESHES.length, PLAIN = M, ICE = 2 * M, GRIPS = ICE + 2, FEET = GRIPS + 3;
/** room on the two finest meshes, as a share of all there are: what is over goes to the next. (The finest is for the ribs and toes of a
 *  plastic bottle within a metre, or a glass within 20 cm) */
const ROOM = [0.06, 0.15];
/** the mugs' handles: along, round, at most; as drinks.rs GRIPS has them */
const HANDLES = [[24, 6, 48], [8, 3, 64], [8, 3, 64]];
/** nearer than this (m) the bubbles in a drink are seen to rise */
const BUBBLES = 1.6;
/** what they do to what they stand on: within (m), the real ones, the plain ones */
const FEET_TO = [7, 5];
/** lumps of ice: within (m), at most */
const ICE_TO = 6, ICE_ROOM = 420;
/** their place in the order of drawing: what they do to the ground, the ice, themselves (after everything solid; the stands' own
 *  glass comes after them: src/render/trade.ts GLASS_ORDER) */
const FEET_ORDER = 4, ICE_ORDER = 4.5, DEPTH_ORDER = 4.8, ORDER = 5;
export const GLASS_ORDER = 6;

const ROOT = `${import.meta.env.BASE_URL}textures/trade_bottles`;

export class StandDrinks {
  readonly group = new THREE.Group();
  /** bottles drawn now, and lumps of ice */
  readonly shown = [0, 0];
  /** the bottles' meshes that this preset draws; and all that is drawn, by its list's number */
  private readonly sets: BottleSet[] = [];
  private readonly lists: { at: number; set: BottleSet }[] = [];
  private sun: THREE.DirectionalLight | null = null;
  private readonly sunDir = new THREE.Vector3(0.3, 0.9, 0.3);
  private readonly behind = new Behind();
  private bubbling = false;
  /** some are carried on heads (src/render/tradeLoads.ts), by the same light */
  private held = false;
  /** whether the scene's map holds the sky alone (the city's), and what stands round a bottle is worked out for it */
  skyAlone = true;

  private constructor(private readonly q: DrinksQuality, readonly maps: BottleMaps, private readonly needs: Float32Array) { this.group.name = 'trade_drinks'; }

  /** the tables, the labels and the water, at half the size where nothing is seen through (Low, Medium); `kernel`: once
   *  wasm/accra-trade is in, which makes the meshes; `night`: the city's painted lamps */
  static async load(renderer: THREE.WebGLRenderer, q: DrinksQuality, kernel: Promise<unknown>, night?: BottleMaps['night'], room = false): Promise<StandDrinks> {
    const tag = q.real > 0 ? '' : 'small_';
    const [buf, labels, wet] = await Promise.all([
      fetch(`${ROOT}.bin`).then((r) => { if (!r.ok) throw new Error(`trade_bottles.bin: HTTP ${r.status}`); return r.arrayBuffer(); }),
      loadKtx2(renderer, ['albedo', 'print'].map((k) => `${ROOT}_${tag}${k}.ktx2`), { color: [true, false], aniso: q.real > 0 ? 8 : 4 }),
      loadKtx2(renderer, [`${ROOT}_${tag}wet.ktx2`], { repeat: true, color: [false], aniso: 4 }),
      kernel,
    ]);
    memory.add('trade', buf.byteLength + labels.gpuBytes + wet.gpuBytes);
    const { needs, ...tables } = bottleTables(buf);
    const d = new StandDrinks(q, { ...tables, ink: labels.textures[0], print: labels.textures[1], wet: wet.textures[0], night, room }, needs);
    d.make();
    return d;
  }

  /** how many each of the bottles' lists holds at most. Past `real` none is near enough for the three finest */
  private get rooms(): Uint32Array {
    const { most, real } = this.q, of = (k: number) => Math.ceil(most * (ROOM[k] ?? 1));
    return Uint32Array.from({ length: 2 * M }, (_, i) => (i < PLAIN ? (real > 0 ? of(i) : 0) : real > 0 && i < PLAIN + 3 ? 0 : of(i - PLAIN)));
  }

  private make(): void {
    const { q, maps, feet } = this, real = q.real > 0;
    const plain = plainMaterial(maps, !real), near = real ? bottleMaterial(maps, this.behind) : plain;
    // (a shop's shelves stand behind one another by the hundred; a stand's few do not pay for it)
    const first = maps.room ? new Map<THREE.Material, THREE.Material>([near, plain].map((m) => [m, depthFirst(m)])) : null;
    this.rooms.forEach((room, i) => {
      if (!room) return;
      const s = new BottleSet(bottleMesh(i % M), room, i < PLAIN ? near : plain);
      this.add(i, s, `trade_bottles${i % M}${real && i >= PLAIN ? 'p' : ''}`, ORDER + i * 0.005, i < PLAIN);
      this.sets.push(s);
      if (first) {
        const d = new THREE.Mesh(s.mesh.geometry, first.get(s.mesh.material)!);
        d.name = 'trade_bottles_depth'; d.renderOrder = DEPTH_ORDER; d.frustumCulled = false; d.matrixAutoUpdate = false;
        s.mesh.add(d);
      }
    });
    HANDLES.forEach(([along, round, room], k) => {
      if (k === 2 && !real) return;
      this.add(GRIPS + k, new BottleSet(handleGeometry(along, round), room, k === 2 ? plain : near), `trade_handles${k}`, ORDER + 0.07 + k * 0.005, real && k < 2);
    });
    this.add(FEET, footSet(q.most, real ? footMaterial(maps, this.sunDir, feet) : footPlainMaterial(maps, feet)), 'trade_feet', FEET_ORDER, false);
    if (real) {
      const ice = iceMaterial(this.behind, maps.night);
      [4, 2].forEach((n, k) => this.add(ICE + k, new BottleSet(iceGeometry(n), ICE_ROOM, ice), 'trade_ice', ICE_ORDER, true));
    }
    this.group.matrixAutoUpdate = false;
  }

  private add(at: number, s: BottleSet, name: string, order: number, looks: boolean): void {
    s.mesh.name = name; s.mesh.renderOrder = order;
    if (looks) s.mesh.onBeforeRender = (r, _, cam) => { this.behind.once(r, cam); };
    this.group.add(s.mesh);
    this.lists.push({ at, set: s });
    memory.add('trade', s.rec.byteLength * 2);
  }

  /** the plain ones' meshes changed closer in on Low, whose screen has fewer pixels for them */
  private get near(): number { return this.q.real > 0 ? 1 : Math.min(1, this.q.reach / 22); }
  private get feet(): number { return FEET_TO[this.q.real > 0 ? 0 : 1] * this.near; }

  /** what the kernel is told of them, once */
  tell(core: DrinksCore): void {
    const { q, near, rooms, feet } = this, ice = q.real > 0;
    core.set_drink_needs(this.needs);
    core.set_drink_reach(q.reach, q.most, q.real, near, rooms, ice ? ICE_TO : 0, ice ? ICE_ROOM : 0, feet);
  }

  /** after the kernel's lists were made: each into its buffer, no more copied than there are */
  show(core: DrinksCore, mem: ArrayBuffer): void {
    let n = 0, ice = 0;
    for (const { at, set } of this.lists) {
      const c = core.drinks_count(at);
      if (c) set.rec.set(new Float32Array(mem, core.drinks_ptr(at), c * BOTTLE_REC));
      set.show(c);
      if (at < ICE) n += c; else if (at < GRIPS) ice += c;
    }
    this.shown[0] = n; this.shown[1] = ice;
    this.bubbling = n > 0 && core.drinks_nearest() < BUBBLES;
  }

  /** once a frame: where the sun is and what the ground gives back of it, and the bubbles' clock while any are near enough to see */
  frame(scene: THREE.Scene, now: number): void {
    if (!this.shown[0] && !this.held) return;
    this.sun ??= (scene.children.find((o) => (o as THREE.DirectionalLight).isDirectionalLight || (o as unknown as { isSunLight?: boolean }).isSunLight) as THREE.DirectionalLight | undefined) ?? null;
    if (this.sun) {
      this.sunDir.copy(this.sun.position);
      if (this.sun.target) this.sunDir.sub(this.sun.target.position);
      lightAround(this.sunDir.normalize(), this.sun.color, this.sun.intensity, this.skyAlone);
    }
    if (this.bubbling) bottleTime.value = (now / 1000) % 600;
  }

  /** one of each material on nothing, for the warm-up (src/render/warm.ts), under the names the real ones carry */
  warm(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const { at, set: { mesh } } of new Map(this.lists.map((l) => [l.set.mesh.material, l])).values()) {
      const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(new Float32Array(BOTTLE_REC), BOTTLE_REC, 1);
      g.setAttribute('position', mesh.geometry.getAttribute('position'));
      // (row -1 and no size: nothing is drawn, by the program that will draw them)
      b.array.set([0, -50, 0, at === ICE || at === ICE + 1 ? 0 : -1, 0, 0, 0, 1, 0, 0, 0, 4]);
      ['aAt', 'aTurn', 'aHow', 'aLit'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, i < 3 ? 4 : 1, i * 4)));
      g.setIndex(mesh.geometry.getIndex());
      g.instanceCount = 1;
      const w = new THREE.Mesh(g, mesh.material);
      w.name = mesh.name; w.renderOrder = mesh.renderOrder; w.receiveShadow = true;
      out.push(w);
    }
    return out;
  }

  /** where the carried ones come in the order of drawing */
  readonly order = ORDER;
  /** the material for what is carried on heads: the plain ones' (src/render/tradeLoads.ts), or the real one close by */
  carried(carry: BottleCarry, close: boolean): THREE.MeshStandardMaterial {
    this.held = true;
    return close && this.q.real > 0 ? bottleMaterial(this.maps, this.behind, '', carry) : plainMaterial(this.maps, this.q.real <= 0, carry);
  }
  /** whether a mesh of `carried` looks through itself, and is told so */
  looks(mesh: THREE.Mesh): void { mesh.onBeforeRender = (r, _, cam) => { this.behind.once(r, cam); }; }
}
