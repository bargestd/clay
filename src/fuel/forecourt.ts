// What stands on the fuel stations' forecourts: the pumps with their hoses and nozzles, in each company's colours, and the fire points, bins, oil, cones and air posts. The models are
// made in Rust (wasm/accra-yard pump.rs); where each stands comes with its chunk from the generation worker (wasm/accra-gen fuelfaces.rs station_things, by the layout of
// wasm/accra-fuel), so a station changed in the editor has its pumps moved by the same job that lays it again. Put in place by the core's store of copies (src/core/scene/copies.ts).
//
// Cost (perf-gate): Quality.forecourt says how far each level goes (m). It grows with the stations within the last of them, three or four at most, never with the city: a pump is 1,660
// triangles near, 384 across the forecourt, 52 beyond; two draws a company in range for its pumps, one a kind of small thing. Models are made the first time one is near. 185 KB of
// wasm, which the workshops use too (src/services), and the signs' sheet, which the stations have.
import * as THREE from 'three';
import { CopyStore } from '../core/scene/copies';
import { kitMaterial } from '../render/kit/material';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from '../render/materials';
import type { LocalLights } from '../render/lights';
import type { KitModelBuffers } from '../services/model';
import { COMPANIES } from './atlas';
import { SHELVES, Shelves, shelfBox, shelfGoods } from './shelves';

/** kinds of the worker's records (fuelfaces.rs station_things) */
const SIGNS = 16, THING = 32, BOARD = 40, FLOOD = 48, /** and the design */ RACKS = 50, GLASS = 60, /** station.rs `Thing` and its size: the ball round it, its middle's height, how high it casts from */ THINGS: readonly [number, number, number, number][] = [[1, 0.75, 0.6, 1.25], [2, 0.5, 0.36, 0.7], [3, 0.8, 0.7, 1.4], [4, 0.45, 0.35, 0.7], [5, 0.95, 0.85, 1.65]];
/** numbers a record (the store's nine and a colour) */
export const RECORD = 12;

/** the pumps' pictures: the sheet of signs at their own uv, lit from behind as far as the vertex says; by day and by night as all street things are */
function signMaterial(shared: SharedUniforms, sheet: { value: THREE.Texture }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.42, alphaTest: 0.5 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSheet: sheet, uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying vec3 vSheet; varying vec3 vSW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = vec3(uv, aGlow);\n#ifdef USE_INSTANCING\n  vSW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uSheet; uniform float uNight; varying vec3 vSheet; varying vec3 vSW;\n${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', 'vec4 kS = texture2D(uSheet, vSheet.xy); kS.rgb = pow(kS.rgb, vec3(2.2)); diffuseColor.rgb *= kS.rgb; diffuseColor.a = kS.a;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += kS.rgb * vSheet.z * (0.25 + uNight);\n  if (uNight > 0.0) totalEmissiveRadiance += uNight * (streetLit(diffuseColor.rgb, streetLight(vSW)) * 0.5 + diffuseColor.rgb * 0.06);');
  };
  m.customProgramCacheKey = () => 'forecourt-sign';
  return m;
}

/** a shop's pane from near, what is behind it seen through: a little of the sky on it */
const paneMaterial = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: 0x0c1412, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });

export interface ForecourtOptions {
  shared: SharedUniforms;
  /** Quality.forecourt: how far the whole models go, those for across the forecourt, the boxes (m) */
  far: readonly [number, number, number];
  /** the sheet of signs, a blank until it is in (src/render/heroMaterial.ts loadFuelSigns); null: no pictures on the pumps (Low and Medium, which do not load it) */
  sheet: { value: THREE.Texture } | null;
  /** the shops one walks into: what fetches the pictures of their racks, whether their colour and their depth at full size, and how near their fronts' glass gives way to what is in them (set once the pictures are in;
   *  src/render/heroMaterial.ts fuelIn). None on Low and Medium, whose shops have plain shelves in their own mesh */
  inside?: { renderer: THREE.WebGLRenderer; full: readonly [boolean, boolean]; /** Quality.mallGoods */ side: number; near: { value: number } } | null;
  /** the local lights, which the canopies' lamps go to (Quality.lights); none on Low */
  lights?: LocalLights | null;
}

/** one for the page: told each chunk's things as the chunk comes and goes, before and after the models are in */
export class Forecourts {
  readonly group = new THREE.Group();
  private readonly early = new Map<number, Float32Array>();
  /** the chunks with lamps sent */
  private readonly lit = new Set<number>();
  private store: CopyStore | null = null;
  /** what is in the shops one walks into */
  private shops: CopyStore | null = null; private readonly earlyShops = new Map<number, Float32Array>();
  constructor(private readonly o: ForecourtOptions) { this.group.name = 'forecourts'; }

  /** a chunk's things (the worker's records), or none of them any more */
  set(chunk: number, all: Float32Array | null | undefined): void {
    // (the lights lie last, before them what is in the shops)
    const back = (from: number, is: (kind: number) => boolean): number => { while (from && is(all![from - RECORD + 8])) from -= RECORD; return from; };
    const n = all ? back(all.length, (k) => k === FLOOD) : 0, s = all ? back(n, (k) => k >= RACKS) : 0, recs = s ? all!.subarray(0, s) : null, shops = s < n ? all!.subarray(s, n) : null, lamps = all && n < all.length ? all.subarray(n) : null;
    if (this.o.inside) { if (this.shops) this.shops.set(chunk, shops); else if (shops) this.earlyShops.set(chunk, shops); else this.earlyShops.delete(chunk); }
    if (this.o.lights && (lamps || this.lit.has(chunk))) { this.o.lights.set(`forecourt:${chunk}`, lamps ? (m) => m.canopy_lamps(lamps) : null); if (lamps) this.lit.add(chunk); else this.lit.delete(chunk); }
    if (this.store) this.store.set(chunk, recs ?? null); else if (recs) this.early.set(chunk, recs); else this.early.delete(chunk);
  }
  setShown(on: boolean): void { this.group.visible = on; this.store?.setShown(on); this.shops?.setShown(on); }
  get draws(): number { return this.store?.draws ?? 0; }

  async load(): Promise<void> {
    const [Y, { modelGeometry, yardReady }] = await Promise.all([import('../services/wasm/accra_yard.js'), import('../services/model')]); await yardReady;
    const { shared, far: [a, b, c], sheet } = this.o, s = new CopyStore('forecourt', { own: 3, step: 6 }), own: Record<string, [number, number]> = { color: [0, 3] }, mat = kitMaterial(shared, THREE.FrontSide), signs = sheet ? signMaterial(shared, sheet) : null;
    const mesh = (make: () => KitModelBuffers, casts: boolean, name = 'forecourt_kit'): number => s.mesh({ geometry: () => modelGeometry(make(), 'forecourt'), material: mat, name, casts, own, cold: this.warmed++ > 0 });
    COMPANIES.forEach((_, k) => {
      const l = [0, 1, 2].map((n) => mesh(() => Y.pump_model(k, n), true, 'forecourt_pump'));
      s.kind(k, { levels: a > 0 ? [[l[0], a], [l[1], b], [l[2], c]] : [[l[1], b], [l[2], c]], lift: 1.05, ball: 1.3, high: 2.1 });
      if (!signs) return;
      const p = s.mesh({ geometry: () => modelGeometry(Y.pump_signs(k), 'forecourt', 'glow'), material: signs, name: 'forecourt_signs', own, cold: k > 0 }); s.kind(SIGNS + k, { levels: [[p, b]], lift: 1.1, ball: 1 });
    });
    for (const [k, ball, lift, high] of THINGS) { const l = [true, false].map((near) => mesh(() => Y.forecourt_model(k, 0, near), near)); s.kind(THING + k, { levels: a > 0 ? [[l[0], a], [l[1], b]] : [[l[1], b]], lift, ball, high }); }
    if (signs) { const board = s.mesh({ geometry: () => modelGeometry(Y.forecourt_signs(), 'forecourt', 'glow'), material: signs, name: 'forecourt_signs', own, cold: true }); s.kind(BOARD, { levels: [[board, b]], lift: 1.5, ball: 0.4 }); }
    if (this.o.inside) {
      // what is in the shops one walks into: one draw for all the goods' pictures in reach, one for the panes; near the eye a draw a design for the goods as they are made
      const { renderer, full, near, side } = this.o.inside, reach = b * 0.6, hand = a * 0.15, k = new CopyStore('fuel shops', { own: 3, step: 0.5 }), as = { aDesign: [0, 1] as [number, number] };
      const sh = new Shelves(renderer, full, shared.uNight, () => { near.value = reach - 3; });
      const r = k.mesh({ geometry: () => { sh.ask(); if (hand > 2) void real(); return shelfBox(); }, material: sh.material, name: 'forecourt_racks', own: as, cold: true });
      SHELVES.forEach((_, i) => k.kind(RACKS + i, { levels: [[r, reach]], lift: 1.1, ball: 1.4 }));
      const pane = k.mesh({ geometry: () => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), material: paneMaterial(), name: 'forecourt_panes', cold: true }); k.kind(GLASS, { levels: [[pane, reach]], lift: 0.5, ball: 1 });
      const real = async (): Promise<void> => { const g = await shelfGoods(renderer, side, shared.uNight); g.meshes.forEach((m, i) => { const l = k.mesh({ geometry: m, material: g.material, name: 'forecourt_goods', own: as, cold: true }); k.kind(RACKS + i, { levels: [[l, hand], [r, reach]], lift: 1.1, ball: 1.4 }); }); };
      this.shops = k; this.group.add(k.group); for (const [c, q] of this.earlyShops) k.set(c, q); this.earlyShops.clear();
    }
    this.store = s; this.group.add(s.group); for (const [k, r] of this.early) s.set(k, r); this.early.clear();
  }
  private warmed = 0;
  dispose(): void { this.store?.dispose(); this.shops?.dispose(); this.group.removeFromParent(); }
}
