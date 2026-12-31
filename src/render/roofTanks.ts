// The water tanks on the roofs, as Kobina's own tank model (overhead_water_tank.glb, Pixel_Monster, CC BY 4.0;
// tools/houses/tanks.py; Kobina, 11 Dec 2026: "use his tank model for the roof tanks"). The building detail job
// (src/gen/buildingDetail.ts) places them on flat roofs and on secret roofs' open decks, straight on the slab (no
// stand: "only tanks not on roofs stand on a platform"). A record's variant is its look: 0 his worn black tank, 1 his
// worn white one, 2 a new black one (his black tank's geometry and normal map, its colour and roughness clean glossy
// plastic: the research's "new one's look on the old one's geometry"). Within Quality.roofTanks m his model, textured;
// beyond, the plain cylinder of the props (src/render/props.ts tankModel) in the look's mean colour, as before.
// The yard tanks' stands too (Quality.yardTanks, src/render/props.ts standModel): their full models within STAND_NEAR m
// (angle iron, braces, boards, pipes: 300 to 700 triangles), beyond it a far model of legs or piers and a deck (about
// 50), one for the steel stands and towers, one for the block ones; a pad is its own model everywhere.
//
// Cost (perf-gate): one program (a standard material with his three textures, 1024 px KTX2) and the props' program for
// the far ones; three draws at most (black near, white near, far), the near ones shadow casters with the props. His
// tank is 254 triangles against the cylinder's 60. The records of the loaded building-detail chunks sorted into the
// buffers by the core's store of copies (src/core/scene/copies.ts); nothing a frame otherwise. The stands: up to ten more draws (eight near models, two far), with the props' program. Downloads 22 KB of geometry and his three textures (1 MB, KTX2) after the city is ready.
import * as THREE from 'three';
import { loadKtx2 } from './ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { PROP, TANK_FAR, farStandModel, standColour, standModel, tankModel } from './props';
import { DECK, STAND, STAND_H, standScale } from '../gen/stands';
import { memory } from '../stream/memory';
import { CopyStore } from '../core/scene/copies';

const REFRESH = 20;
const TEX_ROOT = `${import.meta.env.BASE_URL}textures/`;
/** the stands' kinds, after the three looks of a tank: what stands under it * 2 + (two tanks) */
const STANDS = 3;
/** a tank's ball about its middle, and its height */
const BALL = { lift: 0.62, ball: 0.9, high: 1.3 };
const C = new THREE.Color();
/** within this (m) a stand is its full model: beyond, its 50 mm angle iron is under a pixel at 1080p */
const STAND_NEAR = 80;

/** his tank's material: his colour, roughness and metalness, and normal map; a new tank (aLook 1) clean glossy black
 *  plastic on his normal map; the street lights' pools at night as the props have them */
function tankMaterial(shared: SharedUniforms, t: THREE.Texture[]): THREE.MeshStandardMaterial {
  const [albedo, orm, normal] = t;
  // (double-sided, as his file's material is: the walls under the shoulder's notches face in, and Blender and his
  // viewer draw them from behind; three lights a back face with its normal turned)
  const m = new THREE.MeshStandardMaterial({ map: albedo, roughnessMap: orm, metalnessMap: orm, normalMap: normal, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  // (no tangents: three's derivative frame wants glTF's normal maps' green flipped, as its glTF loader does)
  m.normalScale.set(1, -1);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLook;\nvarying float vNew;\nvarying vec3 vPW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vNew = aLook;
        vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight;\nvarying float vNew;\nvarying vec3 vPW;\n${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        // (a new tank: clean black plastic, a little of his texture's grain kept in it)
        if (vNew > 0.5) diffuseColor.rgb = vec3(0.016, 0.017, 0.018) * (0.85 + 0.3 * diffuseColor.g);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        if (vNew > 0.5) roughnessFactor = 0.33;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        if (vNew > 0.5) metalnessFactor = 0.0;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'roof-tank';
  return m;
}

/** tanks.bin (tools/houses/tanks.py): his two tanks' geometries, black then white */
function parseTanks(buf: ArrayBuffer): THREE.BufferGeometry[] {
  const dv = new DataView(buf);
  const n = dv.getUint32(4, true);
  const sizes: [number, number][] = [];
  for (let i = 0; i < n; i++) sizes.push([dv.getUint32(8 + i * 8, true), dv.getUint32(12 + i * 8, true)]);
  let o = 8 + n * 8;
  return sizes.map(([nv, ni]) => {
    const v = new Float32Array(buf, o, nv * 8); o += nv * 32;
    const idx = new Uint16Array(buf.slice(o, o + ni * 2)); o += ni * 2; o += (4 - (o % 4)) % 4;
    const ib = new THREE.InterleavedBuffer(new Float32Array(v), 8);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    g.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 6));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  });
}

export class RoofTanks {
  private readonly store = new CopyStore('rooftanks', { own: 4, step: REFRESH });
  readonly group = this.store.group;
  private readonly tanks: number[] = [];
  private readonly near8: number[] = [];
  private readonly far2: number[] = [];

  /** `near`: Quality.roofTanks (m of his model); `farMaterial`: the props' (its instance colour tints the cylinder) */
  constructor(scene: THREE.Scene, private readonly shared: SharedUniforms, farMaterial: THREE.Material, private readonly near: number) {
    scene.add(this.group); const own = { color: [0, 3] as [number, number] }, s = this.store;
    this.tanks.push(s.mesh({ geometry: tankModel().geometry(), material: farMaterial, name: 'detail_tanks', own }));
    for (let k = 0; k < 4; k++) for (const two of [false, true]) this.near8.push(s.mesh({ geometry: standModel(k, two).geometry(), material: farMaterial, name: 'props', casts: true, own }));
    for (const block of [false, true]) this.far2.push(s.mesh({ geometry: farStandModel(block).geometry(), material: farMaterial, name: 'detail_stands', own }));
    for (const look of [0, 1, 2]) s.kind(look, { levels: [[this.tanks[0], Infinity]], ...BALL });
    for (let k = 0; k < 4; k++) for (const two of [0, 1]) {
      const h = STAND_H[k], d = two ? DECK.double : DECK.single, whole = this.near8[k * 2 + two];
      // (a far model is a unit one: its deck and height from here; a pad is itself everywhere)
      s.kind(STANDS + k * 2 + two, { levels: k === STAND.plinth ? [[whole, Infinity]] : [[whole, STAND_NEAR], [this.far2[k === STAND.block ? 1 : 0], Infinity]], lift: h / 2, ball: 1.2 + h / 2, high: h, stretch: [[1, 1, 1], [d[0], h, d[1]]] });
    }
  }

  /** his model and textures, after the city is ready; until then every tank is the cylinder */
  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    const [bin, tex] = await Promise.all([
      fetch(`${TEX_ROOT}tanks.bin`).then((r) => { if (!r.ok) throw new Error(`tanks.bin: HTTP ${r.status}`); return r.arrayBuffer(); }),
      loadKtx2(renderer, ['albedo', 'orm', 'normal'].map((k) => `${TEX_ROOT}tank_${k}.ktx2`), { color: [true, false, false], aniso: 4 }),
    ]);
    memory.add('rooftanks', tex.gpuBytes + bin.byteLength);
    const material = tankMaterial(this.shared, tex.textures);
    for (const geometry of parseTanks(bin)) this.tanks.push(this.store.mesh({ geometry, material, name: 'props', casts: true, own: { aLook: [3, 1] } }));
    for (const look of [0, 1, 2]) this.store.kind(look, { levels: [[this.tanks[look === 1 ? 2 : 1], this.near], [this.tanks[0], Infinity]], ...BALL });
  }

  /** the tanks and the yard tanks' stands among a chunk's building detail (Props.set's array: type, x, y, z, heading, variant), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    const s = this.store;
    if (props) for (let i = 0; i < props.length; i += 6) {
      const t = props[i], v = props[i + 5] | 0;
      if (t === PROP.tank) {
        // (the look in the low bits; the size in bits 2 to 5: 1000 L as his file is, up to about 1500 L)
        const look = Math.min(2, v & 3), k = 1 + ((v >> 2) & 15) * 0.01; C.setHex(TANK_FAR[look]);
        s.put(props[i + 1], props[i + 2], props[i + 3], props[i + 4], k, k, k, look, C.r, C.g, C.b, look === 2 ? 1 : 0);
      } else if (t === PROP.tankStand || t === PROP.tankStand2) {
        standColour(v, C); s.put(props[i + 1], props[i + 2], props[i + 3], props[i + 4], 1, standScale(v), 1, STANDS + (v & 3) * 2 + (t === PROP.tankStand2 ? 1 : 0), C.r, C.g, C.b);
      }
    }
    s.end(chunkKey);
  }

  /** shown or hidden with the buildings (the editor's Layers eye) */
  setShown(on: boolean): void { this.store.setShown(on); }
  /** tanks in the lists now: near (his model), far (the cylinder) */
  get shown(): [number, number] { return [this.store.counts(this.tanks.slice(1)), this.store.count(this.tanks[0])]; }
  /** stands in the lists now: near, far */
  get standsShown(): [number, number] { return [this.store.counts(this.near8), this.store.counts(this.far2)]; }
  get draws(): number { return this.store.draws; }
}
