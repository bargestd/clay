// The workshops as they stand in the city and the chargers at some pump islands (src/services/places.ts says where). A workshop is one model a trade, made in Rust (wasm/accra-yard yard.rs: its
// slab, its shed over the bay, what the trade needs) in the kit's own material and textures, the container or the kiosk of the kit itself at its back, the kit's water tank at a car wash, and its
// painted sign, one of its own each (src/services/assets/signs.ktx2, tools/services/signs.py). Put in place by the core's store of copies (src/core/scene/copies.ts).
//
// Cost (perf-gate): `range` (Quality.services, metres; 0: none of this is made). There is never more than one workshop and one charger in range, whatever the city has: 4 to 7 draws within a
// quarter of the range (3,000 to 6,900 triangles and the kit's shop), 2 beyond it (about 210 triangles), none past it. What is near is asked twice a second. The signs: 0.67 MB fetched, 7 MB on the
// GPU, and only once a workshop is in range; the yards' ground is laid again only where the terrain under it has changed by more than half a centimetre.
import * as THREE from 'three';
import { CopyStore } from '../core/scene/copies';
import { kitMaterial, kitTextures } from '../render/kit/material';
import { kitModel } from '../render/kit/models';
import { loadKtx2 } from '../render/ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from '../render/materials';
import { memory } from '../stream/memory';
import { modelGeometry } from './model';
import type { ServicePlaces, Workshop } from './places';
import type { LocalLights } from '../render/lights';
import { charger_model, lie, yard_bay, yard_lamps, yard_model, yard_shop, yard_signs, type Model } from './wasm/accra_yard.js';

const SIGNS = new URL('./assets/signs.ktx2', import.meta.url).href, RAD = Math.PI / 180;
/** how much of the range the whole yard is drawn in; past it its far form */
const NEAR = 0.26;
/** the yard's size on the ground and the points it is laid by (wasm/accra-yard yard.rs W, D) */
const W = 13, D = 9.4, /** where its ground is asked, a metre apart (the drawn ground's own triangles are four, and each can have a crease under the slab) */ NX = 14, NZ = 11, /** how far its slab lies over the highest of them (m) */ OVER = 0.03;
/** the kit's own shop at each trade's back, and its tank at the car wash, by its id */
const SHOP = ['accra/kiosk#5', 'accra/container-shop#2', 'accra/container-shop#0', 'accra/container-shop#2'], TANK = 'accra/polytank#1000', TANK_AT: [number, number] = [5.2, 0], WASH = 2;
const YARD = 0, SHOPS = 10, TANKS = 20, SIGN = 21, CHARGER = 22, /** the chunks of the store */ A_YARD = 1, A_CHARGER = 2;

/** a model of the crate's as the kit's material draws it */
export const yardGeometry = (m: Model, kit = true): THREE.BufferGeometry => modelGeometry(m, 'services', kit ? 'kit' : 'sign');

/** the painted boards: each copy its own layer of the signs' texture, its fourth channel how rough it is; lit at night as all street things are */
function signMaterial(shared: SharedUniforms, uSigns: { value: THREE.Texture | null }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSigns, uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSign; varying vec3 vSign; varying vec3 vSW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSign = vec3(uv, aSign);\n#ifdef USE_INSTANCING\n  vSW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2DArray uSigns; uniform float uNight; varying vec3 vSign; varying vec3 vSW;\n${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', 'vec4 kS = texture(uSigns, vSign); diffuseColor.rgb *= kS.rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(kS.a, 0.2, 1.0);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if (uNight > 0.0) totalEmissiveRadiance += uNight * (streetLit(diffuseColor.rgb, streetLight(vSW)) * 0.5 + diffuseColor.rgb * 0.06);');
  };
  m.customProgramCacheKey = () => 'services-sign';
  return m;
}

export interface ServicesDrawOptions {
  renderer: THREE.WebGLRenderer; shared: SharedUniforms; places: ServicePlaces;
  /** Quality.services: how far a workshop is drawn (m) */
  range: number;
  /** Quality.kitTex */
  kitTex: number;
  /** the drawn ground's height (m) */
  ground(x: number, y: number): number;
  /** the local lights, where there are any (Quality.lights): the shed's two tubes, lit at night */
  lights?: LocalLights | null;
}

export class ServicesDraw {
  readonly store: CopyStore;
  get group(): THREE.Group { return this.store.group; }
  /** the ground as it is drawn there (m) */
  ground(x: number, y: number): number { return this.o.ground(x, y); }
  /** the yard's ground with the way in to it, for the grass's field (src/render/grass.ts LIE, and leaves.ts': what is named so lies on the ground and holds the blades out, at every distance): a child of the
   *  scene of its own, beside `group`. Its two triangles write nothing: the slab itself is a copy, which the field cannot place */
  readonly slab = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.7, D + 1.9).rotateX(-Math.PI / 2).translate(0, -0.01, -0.65), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  /** the workshop in range and how it lies: the height of its middle, how it rises along the road and back from it (src/services/play.ts stands its camera by it) */
  shop: Workshop | null = null; readonly lies = new Float32Array(3);
  private readonly hs = new Float32Array(NX * NZ); private readonly m = new Float32Array(16); private readonly at = new THREE.Vector3();
  private wait = 0; private version = -1; private charger = -1; private chargerUp = NaN; private signs: 0 | 1 | 2 = 0;
  private readonly mat: THREE.MeshStandardMaterial; private readonly boards: { value: THREE.Texture | null } = { value: null };

  constructor(private readonly o: ServicesDrawOptions) {
    this.slab.name = 'structures_yard'; this.slab.visible = this.slab.matrixAutoUpdate = false;
    const s = this.store = new CopyStore('services', { own: 1, step: 8, whole: true }), one = this.mat = kitMaterial(o.shared, THREE.FrontSide), two = kitMaterial(o.shared, THREE.DoubleSide), far = o.range, near = far * NEAR;
    // (every model is made the first time it is wanted: src/core/scene/copies.ts)
    for (let k = 0; k < 4; k++) {
      const n = s.mesh({ geometry: () => yardGeometry(yard_model(k, true)), material: one, name: 'services_yard', casts: true, cold: k > 0 }), f = s.mesh({ geometry: () => yardGeometry(yard_model(k, false)), material: one, name: 'services_far', casts: true, cold: true });
      s.kind(YARD + k, { levels: [[n, near], [f, far]], lift: 1.9, ball: 8.6, high: 4.6 });
    }
    const made = new Map<string, number[]>();
    const kit = (id: string, kind: number, lift: number, ball: number, high: number): void => {
      // (a kit model is in two parts, what is drawn from one side and from both)
      let of = made.get(id);
      if (!of) { const g = kitModel(id)?.done(); of = []; for (const [part, mat] of [[g?.single, one], [g?.double, two]] as const) if (part) { memory.add('services', part.getAttribute('position').count * 39); of.push(s.mesh({ geometry: part, material: mat, name: 'services_kit', casts: true, cold: true })); } made.set(id, of); }
      of.forEach((mesh, j) => s.kind(kind + j * 100, { levels: [[mesh, near]], lift, ball, high }));
    };
    SHOP.forEach((id, k) => kit(id, SHOPS + k, 1.4, 3.6, 2.9)); kit(TANK, TANKS, 2, 2.4, 4);
    this.parts = (id) => made.get(id)?.length ?? 0;
    const sign = s.mesh({ geometry: () => yardGeometry(yard_signs(), false), material: signMaterial(o.shared, this.boards), name: 'services_sign', own: { aSign: [0, 1] } });
    s.kind(SIGN, { levels: [[sign, far]], lift: 3.4, ball: 6.5 });
    const ch = s.mesh({ geometry: () => yardGeometry(charger_model()), material: one, name: 'services_charger', casts: true, cold: true });
    s.kind(CHARGER, { levels: [[ch, Math.min(far, 160)]], lift: 0.8, ball: 1, high: 1.6 });
  }
  private readonly parts: (id: string) => number;

  /** once a frame: where the view is (the city's metres) */
  frame(dt: number, x: number, y: number): void {
    if ((this.wait -= dt) > 0) return; this.wait = 0.5;
    const p = this.o.places, w = p.shopNear(x, y, this.o.range + 30), anew = p.version !== this.version; this.version = p.version;
    if (w || this.shop) this.lay(w, anew);
    const c = p.chargerNear(x, y, Math.min(this.o.range, 160) + 30);
    if (c >= 0) {
      const at = p.chargerAt(c), up = this.o.ground(at.x, at.y) + at.up; if (c === this.charger && !anew && Math.abs(up - this.chargerUp) < 0.005) return;
      this.charger = c; this.chargerUp = up; this.put(at.x, at.y, at.h * RAD, up, 0, 0, 0, 0, CHARGER, 0); this.store.end(A_CHARGER); void kitTextures(this.o.renderer, this.o.kitTex);
    } else if (this.charger >= 0) { this.charger = -1; this.store.end(A_CHARGER); }
  }

  /** the workshop in range on its ground: the plane through the heights under it, its slab just over the highest */
  private lay(w: Workshop | null, anew: boolean): void {
    const was = this.shop, l = this.lies; this.shop = w; if (!w) { this.slab.visible = false; this.store.end(A_YARD); this.o.lights?.set('services:shed', null); return; }
    const a = w.h * RAD, c = Math.cos(a), s = Math.sin(a);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const px = W * (i / (NX - 1) - 0.5), pz = D * (j / (NZ - 1) - 0.5); this.hs[j * NX + i] = this.o.ground(w.x + px * c - pz * s, w.y - px * s - pz * c); }
    const now = lie(this.hs, NX, NZ, W, D, OVER);
    if (!anew && was === w && Math.abs(now[0] - l[0]) < 0.005 && Math.abs(now[1] - l[1]) < 5e-4 && Math.abs(now[2] - l[2]) < 5e-4) return;
    l[0] = now[0]; l[1] = now[1]; l[2] = now[2];
    // (taken out and put back: that is how the grass hears that it lies somewhere else)
    const sl = this.slab, on = sl.parent; on?.remove(sl); sl.matrix.set(c, 0, -s, w.x, l[1], 1, l[2], l[0], s, 0, c, -w.y, 0, 0, 0, 1); sl.matrixWorldNeedsUpdate = sl.visible = true; on?.add(sl);
    this.put(w.x, w.y, a, l[0], l[1], l[2], 0, 0, YARD + w.trade, 0);
    const shop = yard_shop(w.trade), id = SHOP[w.trade]; for (let j = 0; j < this.parts(id); j++) this.put(w.x, w.y, a, l[0], l[1], l[2], shop[0], shop[1], SHOPS + w.trade + j * 100, 0);
    if (w.trade === WASH) for (let j = 0; j < this.parts(TANK); j++) this.put(w.x, w.y, a, l[0], l[1], l[2], TANK_AT[0], TANK_AT[1], TANKS + j * 100, 0);
    if (this.signs === 2) this.put(w.x, w.y, a, l[0], l[1], l[2], 0, 0, SIGN, w.sign); this.store.end(A_YARD);
    if (!this.signs) void this.load(); this.lit();
  }
  /** one thing of a yard: the yard's place, turn and lie, the thing's own place in it. What stands on it stands upright: only the ground it is on leans */
  private put(x: number, y: number, a: number, up: number, ax: number, az: number, px: number, pz: number, kind: number, own: number): void {
    const c = Math.cos(a), s = Math.sin(a), m = this.m;
    m[0] = c; m[1] = ax; m[2] = s; m[3] = 0; m[4] = 0; m[5] = 1; m[6] = 0; m[7] = 0; m[8] = -s; m[9] = az; m[10] = c; m[11] = 0;
    m[12] = x + px * c - pz * s; m[13] = up + ax * px + az * pz; m[14] = -y + px * s + pz * c; m[15] = 1; this.store.putWhole(m, 0, kind, own);
  }
  /** the tubes as lights, in the records the bars' bulbs are written in (wasm/accra-lights street.rs bar_lamps: x, y, up, how far, candela, radius, no way it looks, down, kelvin, over what) */
  private lit(): void {
    if (!this.o.lights) return; const at = yard_lamps(), p = this.at, n = at.length / 3, rows = new Float64Array((n + 1) * 10);
    // (the tubes shine down and out, and one weak light lower down gives the sheets over them theirs: a light close under a corrugated roof, with no shadow, lit the flanks of its upper side too)
    for (let k = 0; k < n; k++) { this.world(at[k * 3], at[k * 3 + 1] - 0.08, at[k * 3 + 2], p); rows.set([p.x, -p.z, p.y, 9, 210, 0.05, 0, 90, 5200, 0], k * 10); }
    this.world(at[0], at[1] - 1.1, (at[2] + at[n * 3 - 1]) / 2, p); rows.set([p.x, -p.z, p.y, 7, 34, 0.05, NaN, 0, 5200, 0], n * 10);
    this.o.lights.set('services:shed', (m) => m.bar_lamps(rows, Float64Array.of(0, 0, 0, 0, 0, 0, 1, 1, 1)));
  }
  private async load(): Promise<void> {
    this.signs = 1;
    try {
      const [t] = await Promise.all([loadKtx2(this.o.renderer, [SIGNS], { color: [true], aniso: 8, array: true }), kitTextures(this.o.renderer, this.o.kitTex)]);
      memory.add('services', t.gpuBytes); this.boards.value = t.textures[0]; this.signs = 2; this.version = -1; this.wait = 0; // (the boards stand once they can be read)
    } catch (e) { console.warn('workshop signs', e); }
  }

  /** a place in the yard in range as the world has it (three's axes): along the road, up, back from it (m) */
  world(px: number, up: number, pz: number, out: THREE.Vector3): THREE.Vector3 {
    const w = this.shop!, a = w.h * RAD, c = Math.cos(a), s = Math.sin(a), l = this.lies; return out.set(w.x + px * c - pz * s, l[0] + l[1] * px + l[2] * pz + up, -w.y + px * s + pz * c);
  }
  dispose(): void { this.o.lights?.set('services:shed', null); this.store.dispose(); this.mat.dispose(); this.slab.removeFromParent(); this.slab.geometry.dispose(); (this.slab.material as THREE.Material).dispose(); }
}
/** the bay: the middle of where a vehicle stands (x, z in the yard), its width and depth */
export const bay = (): Float32Array => yard_bay();
