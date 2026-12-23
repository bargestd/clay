// The stands' bottles, glasses, cups and ice as the city draws them (Kobina, 22 Dec 2026: docs/worklog/drinks-session.md):
// which stand where, wasm/accra-trade (drinks.rs), on the stands' own refresh; how they look, src/render/tradeBottles.ts.
//
// Five levels of detail by each bottle's own distance, each one instanced draw, nearest first so the near ones' pixels hide
// the far ones' before they are worked out. Within Quality.drinksReal m a pixel follows its ray through the glass and the
// drink to what stands behind, out of one half-size copy of the scene; past it, and at every distance on Low and Medium, the
// plain ones: the same outlines and labels, the drink's bend worked out as an upright cylinder's, no copy. Past
// Quality.drinks m a stand shows painted faces that are part of its middle mesh (src/render/trade.ts).
import * as THREE from 'three';
import type { Trade as TradeCore } from '../wasm/trade/accra_trade.js';
import { memory } from '../stream/memory';
import { loadKtx2 } from './ktx2';
import { Behind, BOTTLE_REC, BottleSet, bottleGeometry, bottleMaterial, bottleTables, bottleTime, footMaterial, footPlainMaterial, handleGeometry, iceGeometry, iceMaterial, lightAround, plainMaterial, type BottleCarry, type BottleMaps } from './tradeBottles';

/** how the bottles are drawn on a preset (src/core/quality.ts drinks, drinksReal, drinksMost) */
export interface DrinksQuality { reach: number; real: number; most: number }

/** a level: rings along the outline, sides, sides of its cap (a crown cork has 21 teeth: in sevenths of them, or they beat),
 *  how far it reaches (m; REAL: as far as the real ones go), its share of the room. A side of n cuts 5 r / n^2 off a bottle of
 *  radius r, 200 / (d n^2) of a pixel at d metres on a 1080 screen: each level ends where the next one's is half a pixel. (A
 *  plastic bottle's foot has five toes and a square one four corners: 20 serves both; 16 had the toes look torn off) */
const REAL = -1;
export const FINE = [[80, 56, 126, 0.6, 0.02], [40, 32, 63, 1.2, 0.07], [24, 20, 42, 2.6, 0.3], [13, 14, 21, REAL, 0.9], [9, 8, 7, Infinity, 1]];
export const PLAIN = [[56, 36, 84, 0.8, 0.025], [36, 24, 42, 1.75, 0.1], [20, 20, 21, 3.2, 0.35], [12, 12, 21, 9, 0.9], [9, 8, 7, Infinity, 1]];
/** what they do to what they stand on: within (m), the real ones, the plain ones */
const FEET_TO = [7, 5];
/** lumps of ice: within (m), at most */
const ICE_TO = 6, ICE_ROOM = 420;
/** their place in the order of drawing: what they do to the ground, the ice, themselves (after everything solid; the stands' own
 *  glass comes after them: src/render/trade.ts GLASS_ORDER) */
const FEET_ORDER = 4, ICE_ORDER = 4.5, ORDER = 5;
export const GLASS_ORDER = 6;

const ROOT = `${import.meta.env.BASE_URL}textures/trade_bottles`;

export class StandDrinks {
  readonly group = new THREE.Group();
  /** bottles drawn now, and lumps of ice */
  readonly shown = [0, 0];
  private sets: BottleSet[] = [];
  /** the mugs' handles, near and far (drinks.rs GRIPS: at most) */
  private grips: BottleSet[] = [];
  private ice: BottleSet | null = null;
  private sun: THREE.DirectionalLight | null = null;
  private readonly sunDir = new THREE.Vector3(0.3, 0.9, 0.3);
  private readonly behind = new Behind();
  private bubbling = false;
  /** some are carried on heads (src/render/tradeLoads.ts), by the same light */
  private held = false;
  /** whether the scene's map holds the sky alone (the city's), and what stands round a bottle is worked out for it */
  skyAlone = true;

  private constructor(private readonly q: DrinksQuality, readonly maps: BottleMaps) { this.group.name = 'trade_drinks'; }

  /** the tables, the labels and the water, at half the size where nothing is seen through (Low, Medium); `kernel`: once
   *  wasm/accra-trade is in, which makes the meshes; `night`: the city's painted lamps */
  static async load(renderer: THREE.WebGLRenderer, q: DrinksQuality, kernel: Promise<unknown>, night?: BottleMaps['night']): Promise<StandDrinks> {
    const tag = q.real > 0 ? '' : 'small_';
    const [buf, labels, wet] = await Promise.all([
      fetch(`${ROOT}.bin`).then((r) => { if (!r.ok) throw new Error(`trade_bottles.bin: HTTP ${r.status}`); return r.arrayBuffer(); }),
      loadKtx2(renderer, ['albedo', 'print'].map((k) => `${ROOT}_${tag}${k}.ktx2`), { color: [true, false], aniso: q.real > 0 ? 8 : 4 }),
      loadKtx2(renderer, [`${ROOT}_${tag}wet.ktx2`], { repeat: true, color: [false], aniso: 4 }),
    ]);
    memory.add('trade', buf.byteLength + labels.gpuBytes + wet.gpuBytes);
    const d = new StandDrinks(q, { ...bottleTables(buf), ink: labels.textures[0], print: labels.textures[1], wet: wet.textures[0], night });
    await kernel;
    d.make();
    return d;
  }

  private make(): void {
    const { q, maps } = this, real = q.real > 0, feet = this.feet;
    const far = plainMaterial(maps, !real), near = real ? bottleMaterial(maps, this.behind) : far, foot = real ? footMaterial(maps, this.sunDir, feet) : footPlainMaterial(maps, feet);
    (real ? FINE : PLAIN).forEach(([rings, segs, caps, , share], k) => {
      const room = Math.max(8, Math.ceil(q.most * share)), s = new BottleSet(bottleGeometry(rings, segs, caps), room, k < 4 ? near : far, k < 4 ? foot : undefined);
      this.add(s, `trade_bottles${k}`, ORDER + k * 0.01, real && k < 4);
      this.sets.push(s);
    });
    [[36, 14, 48], real ? [10, 5, 64] : [18, 7, 64]].forEach(([along, round, room], k) => {
      const s = new BottleSet(handleGeometry(along, round), room, k ? far : near);
      this.add(s, `trade_handles${k}`, ORDER + 0.06 + k * 0.01, real && k === 0);
      this.grips.push(s);
    });
    if (real) {
      this.ice = new BottleSet(iceGeometry(), ICE_ROOM, iceMaterial(this.behind, maps.night));
      this.add(this.ice, 'trade_ice', ICE_ORDER, true);
    }
    this.group.matrixAutoUpdate = false;
  }

  private add(s: BottleSet, name: string, order: number, looks: boolean): void {
    s.mesh.name = name; s.mesh.renderOrder = order; s.mesh.receiveShadow = true;
    if (looks) s.mesh.onBeforeRender = (r, _, cam) => { this.behind.once(r, cam); };
    if (s.feet) { s.feet.name = 'trade_feet'; s.feet.renderOrder = FEET_ORDER; }
    for (const m of [s.mesh, s.feet]) if (m) this.group.add(m);
    memory.add('trade', s.rec.byteLength * 2);
  }

  /** the plain ones' levels closer in on Low, whose screen has fewer pixels for them */
  private get near(): number { return this.q.real > 0 ? 1 : Math.min(1, this.q.reach / 22); }
  private get feet(): number { return FEET_TO[this.q.real > 0 ? 0 : 1] * this.near; }

  /** what the kernel is told of the levels, once */
  tell(core: TradeCore): void {
    const { q, near } = this, L = q.real > 0 ? FINE : PLAIN;
    core.set_drink_reach(q.reach, q.most, new Float32Array(L.map((l) => (l[3] === REAL ? q.real : Math.min(l[3] * near, 1e4)))), new Uint32Array(this.sets.map((s) => s.room)), this.ice ? ICE_TO : 0, this.ice ? ICE_ROOM : 0, this.feet);
  }

  /** after the kernel's lists were made: each level's into its buffer, no more copied than there are */
  show(core: TradeCore, mem: ArrayBuffer, visible: boolean): void {
    let n = 0;
    for (let k = 0; k <= this.sets.length; k++) {
      const s = k < this.sets.length ? this.sets[k] : this.ice;
      if (!s) continue;
      const c = visible ? core.drinks_count(k) : 0;
      if (c) s.rec.set(new Float32Array(mem, core.drinks_ptr(k), c * BOTTLE_REC));
      s.show(c);
      if (s === this.ice) this.shown[1] = c; else n += c;
    }
    this.grips.forEach((s, k) => {
      const at = this.sets.length + 1 + k, c = visible ? core.drinks_count(at) : 0;
      if (c) s.rec.set(new Float32Array(mem, core.drinks_ptr(at), c * BOTTLE_REC));
      s.show(c);
    });
    this.shown[0] = n;
    this.bubbling = this.sets[0].mesh.visible || this.sets[1].mesh.visible;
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
    for (const s of [...new Map([...this.sets, ...(this.ice ? [this.ice] : [])].map((s) => [s.mesh.material, s])).values()]) for (const m of [s.mesh, s.feet]) {
      if (!m || out.some((o) => o.material === m.material)) continue;
      const g = new THREE.InstancedBufferGeometry(), b = new THREE.InstancedInterleavedBuffer(new Float32Array(BOTTLE_REC), BOTTLE_REC, 1);
      for (const [n, a] of Object.entries(m.geometry.attributes)) if (!(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) g.setAttribute(n, a);
      // (row -1 and no size: nothing is drawn, by the program that will draw them)
      b.array.set([0, -50, 0, s === this.ice ? 0 : -1, 0, 0, 0, 1, 0, 0, 0, 4]);
      ['aAt', 'aTurn', 'aHow', 'aLit'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, i < 3 ? 4 : 1, i * 4)));
      g.setIndex(m.geometry.getIndex());
      g.instanceCount = 1;
      const w = new THREE.Mesh(g, m.material);
      w.name = m.name; w.renderOrder = m.renderOrder; w.receiveShadow = true;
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
