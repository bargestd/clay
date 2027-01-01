// What stands in the stations' shops that are walked into: the goods of eight of the supermarket's racks (wasm/accra-mall racks.rs) as pictures with depth
// (src/mall/racks.ts, whose material it is). Where each stands, and the boards they stand on: wasm/accra-fuel inside.rs, whose `SIZES` is this order. Taken by tools/fuel/shelves.mjs.
// Within arm's reach the goods are the supermarket's own (src/mall/goods.ts), a design's all in one mesh: a picture does not stand being looked at from a metre.
// Cost (perf-gate): a picture 8 triangles a rack, one draw for all there are; the real ones a draw a design, for the racks within three metres or so (Quality.forecourt's first, a
// seventh of it). All fetched the first time a shop one can walk into is near, nothing before.
import * as THREE from 'three';
import { Goods } from '../mall/goods';
import { INDOORS_GLSL } from '../render/heroMaterial';
import { early, rackBox, rackMaterial } from '../mall/racks';
import { loadKtx2 } from '../render/ktx2';
import { memory } from '../stream/memory';

/** the ways they are taken from (people walk along them), a picture's pixels */
export const SHELF_VIEWS = [-72, -48, -24, 0, 24, 48, 72], SHELF_CELL: [number, number] = [384, 704];
/** each design: the mall's key for it (racks.rs `key`), its width, depth and height (m), how far down it is looked into (degrees) */
export const SHELVES: readonly (readonly [key: number, w: number, d: number, h: number, tilt: number])[] = [
  [0x300, 1.24, 0.485, 1.96, 10], [0x301, 1.24, 0.485, 1.96, 10], [0x400, 1.24, 0.485, 1.96, 10], [0x200, 1.24, 0.485, 1.96, 10], [0x501, 1.24, 0.485, 1.96, 10],
  [0x20000, 1.24, 0.895, 2.3, 7], [0x20002, 1.24, 0.895, 2.3, 7], [0x10000, 1.24, 0.555, 0.98, 32],
];
export const shelfBox = (): THREE.BufferGeometry => rackBox();

/** The racks' material, empty until `ask` has fetched the pictures: nothing is drawn of them before */
export class Shelves {
  readonly material: THREE.MeshStandardMaterial;
  private readonly art: { colour: THREE.Texture; inside: THREE.Texture };
  private uniforms: Record<string, THREE.IUniform> | null = null;
  private asked = false;
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly full: readonly [colour: boolean, depth: boolean], night: { value: number }, private readonly done: () => void) {
    early(renderer.getContext() as WebGL2RenderingContext);
    const n = SHELVES.length, s = new Float32Array(n * 8), blank = (): THREE.Texture => { const t = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; return t; };
    SHELVES.forEach(([, w, d, h, tilt], i) => { const a = (tilt * Math.PI) / 180; s.set([w, d, h, i], i * 4); s.set([Math.cos(a), Math.sin(a)], (n + i) * 4); });
    const sizes = new THREE.DataTexture(s, n, 2, THREE.RGBAFormat, THREE.FloatType); sizes.needsUpdate = true;
    this.art = { colour: blank(), inside: blank() };
    const m = this.material = rackMaterial(sizes, this.art, SHELF_VIEWS, SHELF_CELL), prev = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (q, r) => { prev(q, r); this.uniforms = Object.assign(q.uniforms, { uNight: night }); this.give();
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${INDOORS_GLSL};`); };
    m.customProgramCacheKey = () => `${key()}-fuel`;
  }
  private give(): void { if (this.uniforms) { this.uniforms.uRack.value = this.art.colour; this.uniforms.uRackIn.value = this.art.inside; } }
  ask(): void {
    if (this.asked) return; this.asked = true;
    const B = `${import.meta.env.BASE_URL}models/fuel/shelves`, t = this.full.map((f) => (f ? '' : '_small'));
    loadKtx2(this.renderer, [`${B}${t[0]}.ktx2`, `${B}_in${t[1]}.ktx2`], { aniso: 4, color: [true, false] }).then((art) => { [this.art.colour, this.art.inside] = art.textures; memory.add('fuel shelves', art.gpuBytes); this.give(); this.done(); }).catch((e) => console.warn('fuel shelves', e));
  }
}

/** the racks' goods as they are made, a mesh a design, with the material they all have. tools/fuel/shelves.page.ts `baked` writes them: a design's vertices, indices and rows, then its parts */
export async function shelfGoods(renderer: THREE.WebGLRenderer, side: number, night: { value: number }): Promise<{ meshes: THREE.BufferGeometry[]; material: THREE.MeshStandardMaterial }> {
  const [goods, bin] = await Promise.all([Goods.load(renderer, side, { value: 1 }), fetch(`${import.meta.env.BASE_URL}models/fuel/goods.bin`).then((r) => { if (!r.ok) throw new Error(`fuel goods.bin: HTTP ${r.status}`); return r.arrayBuffer(); })]);
  const n = new Uint32Array(bin, 0, 1)[0], head = new Uint32Array(bin, 4, n * 3), most = Math.max(...Array.from({ length: n }, (_, i) => head[i * 3 + 2])), table = new Float32Array(most * 2 * n * 4), meshes: THREE.BufferGeometry[] = [];
  let o = 4 + n * 12; const next = (bytes: number): number => { const a = o; o += (bytes + 3) & ~3; return a; };
  for (let i = 0; i < n; i++) {
    const [nv, ni, rows] = head.subarray(i * 3, i * 3 + 3), g = new THREE.BufferGeometry(), wide = nv >= 65536;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, next(nv * 12), nv * 3), 3)); const q = new THREE.InterleavedBuffer(new Int8Array(bin, next(nv * 4), nv * 4), 4);
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(q, 3, 0, true)); g.setAttribute('aRow', new THREE.InterleavedBufferAttribute(q, 1, 3, false)); g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(bin, next(nv * 4), nv * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(wide ? new Uint32Array(bin, next(ni * 4), ni) : new Uint16Array(bin, next(ni * 2), ni), 1)); table.set(new Float32Array(bin, next(rows * 32), rows * 8), i * most * 8);
    const [, w, d, h] = SHELVES[i]; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h / 2, -d / 2), Math.hypot(w, d, h) / 2); meshes.push(g);
  }
  const rows = new THREE.DataTexture(table, most * 2, n, THREE.RGBAFormat, THREE.FloatType); rows.needsUpdate = true; memory.add('fuel shelves', bin.byteLength);
  const m = goods.rows, prev = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (s, r) => {
    prev(s, r); s.uniforms.uRows = { value: rows }; s.uniforms.uNight = night;
    // (a row's place and its products from the table, where a mall's row has them from its copy)
    s.vertexShader = s.vertexShader.replace('attribute vec4 tint;', 'attribute vec4 tint; attribute float aRow; attribute float aDesign; uniform highp sampler2D uRows;')
      .replace('ivec3(instanceColor.rgb * 255.0 + 0.5);', 'ivec3(texelFetch(uRows, ivec2(int(aRow) * 2 + 1, int(aDesign + 0.5)), 0).rgb * 255.0 + 0.5); vec3 gOff = texelFetch(uRows, ivec2(int(aRow) * 2, int(aDesign + 0.5)), 0).xyz;')
      .replace('gSide = vec2(1.0, 0.0);', 'gSide = vec2(1.0, 0.0); gE -= gOff;').replace('vec3 transformed = gP;', 'vec3 transformed = gP + gOff;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${INDOORS_GLSL};`);
  };
  m.customProgramCacheKey = () => 'mall-goods-rows-fuel';
  return { meshes, material: m };
}
