// The terminal's plants, none made for it: the hedges are the mall's food court's (src/mall/green.ts), what grows in the pots the city's own garden plants (public/veg/shrubs.bin and their
// photographed leaves: src/render/shrubs.ts), and the monstera in its own pot is Kobina's model (tools/airport/monsterapack.py). Where each stands the hall's core says (terminal.rs `greens`). Indoors: no wind, one draw a kind.
import * as THREE from 'three';
import { CopyStore } from '../core/scene/copies';
import { memory } from '../stream/memory';
import { fetchContainer } from '../data/container';
import { loadKtx2 } from '../render/ktx2';
import { HEDGE_TINT, hedgeMetre, leaves } from '../mall/green';
import { gather, type Hall as Core } from '../wasm/airport/accra_airport.js';

const BASE = import.meta.env.BASE_URL, KINDS = ['strelitzia', 'strelitzia-2', 'fern'], SIDE = 256;
/** every model near and far (the same one where the preset draws the light form only) */
type Two = [THREE.BufferGeometry, THREE.BufferGeometry];
interface Kit { hedge: Two; spray: THREE.Material; pots: Two[]; leaf: THREE.Material; monstera: { g: Two; m: THREE.Material } | null }
let kit: Promise<Kit> | null = null;
/** the pots' leaves: layers of the atlas, tinted petals in the plant's own colour, darker deep in it */
function leafMaterial(map: THREE.DataArrayTexture): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tLeaf = { value: map };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv; attribute vec4 aLeaf; attribute float layer; varying vec3 vAt; varying vec3 vShade;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position / 1024.0; vAt = vec3(aUv / vec2(65535.0, 4096.0), layer); vShade = aLeaf.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray tLeaf; varying vec3 vAt; varying vec3 vShade;')
      .replace('#include <map_fragment>', `{ vec4 c = texture(tLeaf, vAt); vec2 p = vAt.xy * ${SIDE}.0; float l = max(0.0, 0.5 * log2(max(dot(dFdx(p), dFdx(p)), dot(dFdy(p), dFdy(p))))); if (c.a * (1.0 + 0.3 * l) < 0.5) discard;
        diffuseColor.rgb *= c.rgb * (0.88 + 0.24 * vShade.y) * mix(0.3, 1.0, vShade.x); }`);
  };
  m.customProgramCacheKey = () => 'airport-pots'; return m;
}
/** the monstera, pot, stand and all: one mesh, one picture (its leaves cut out of it), its two levels, the lighter alone where plants are few */
async function monstera(renderer: THREE.WebGLRenderer, light: boolean): Promise<Kit['monstera']> {
  const at = `${BASE}models/airport/monstera`;
  try {
    const [b, art] = await Promise.all([fetch(`${at}.bin`).then((r) => { if (!r.ok) throw new Error(`monstera.bin: HTTP ${r.status}`); return r.arrayBuffer(); }), loadKtx2(renderer, [`${at}.ktx2`], { color: [true], aniso: 4 })]), v = new DataView(b), both: THREE.BufferGeometry[] = []; if (v.getUint32(0, true) !== 0x314e4f4d) throw new Error('monstera.bin: not one'); // ('MON1')
    for (let o = 8, k = 0; k < 2; k++) { const n = v.getUint32(o, true), i = v.getUint32(o + 4, true), g = new THREE.BufferGeometry(); o += 8; if (k || !light) { g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.slice(o, o + n * 12)), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b.slice(o + n * 12, o + n * 16)), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b.slice(o + n * 16, o + n * 20)), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(o + n * 20, o + n * 20 + i * 2)), 1)); g.computeBoundingSphere(); both.push(g); memory.add('airport plants', n * 20 + i * 2 + (k ? art.gpuBytes : 0)); } o += n * 20 + ((i * 2 + 3) & ~3); }
    const m = new THREE.MeshStandardMaterial({ map: art.textures[0], side: THREE.DoubleSide, roughness: 0.5, metalness: 0, alphaTest: 0.45 });
    // (a leaf's splits stay open and its edge stays whole as the picture shrinks; the pot is dull, its wood waxed)
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '{ vec2 p = vMapUv * vec2(2048.0, 1024.0); float l = max(0.0, 0.5 * log2(max(dot(dFdx(p), dFdx(p)), dot(dFdy(p), dFdy(p))))); if (diffuseColor.a * (1.0 + 0.25 * l) < 0.45) discard; diffuseColor.a = 1.0; }').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMapUv.x < 0.5 ? 0.46 : vMapUv.y > 0.75 ? 0.6 : mix(0.9, 0.5, smoothstep(0.02, 0.10, diffuseColor.r - diffuseColor.b));'); };
    m.customProgramCacheKey = () => 'airport-monstera'; return { g: [both[0], both[both.length - 1]], m };
  } catch (e) { console.warn('the monstera is not here:', e); return null; }
}
async function load(renderer: THREE.WebGLRenderer, share: number): Promise<Kit> {
  const picture = (f: string): Promise<ImageBitmap> => fetch(BASE + f).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  const [own, { container: c }, sheet, green] = await Promise.all([monstera(renderer, share < 0.6), fetchContainer(`${BASE}veg/shrubs.bin`), picture('veg/shrub_col.webp'), new THREE.TextureLoader().loadAsync(`${BASE}mall/green.webp`)]);
  green.colorSpace = THREE.SRGBColorSpace; green.anisotropy = 4; renderer.initTexture(green); const few = share < 0.6, [hedge, size] = hedgeMetre(share), [thin, less] = few ? [hedge, 0] : hedgeMetre(0.3), used: number[] = []; let bytes = size + less + 768 * 256 * 5.4;
  const pot = (k: string, level: string): THREE.BufferGeometry => {
    const key = `${k}_${level}`, g = new THREE.BufferGeometry(), pos = c.i16(`${key}_pos`), leaf = c.u8(`${key}_leaf`), own = new Float32Array(leaf.length / 4);
    for (let i = 0; i < own.length; i++) { const l = leaf[i * 4 + 3]; let at = used.indexOf(l); if (at < 0) at = used.push(l) - 1; own[i] = at; } // (only the layers these have: four kinds of sixty pictures)
    const index = c.dtype(`${key}_idx`) === 'u32' ? c.u32(`${key}_idx`) : c.u16(`${key}_idx`);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(k.startsWith('strelitzia') ? gather(pos, 0.15) : pos, 4), 3, 0)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(c.i8(`${key}_nrm`), 4), 3, 0, true));
    g.setAttribute('aUv', new THREE.BufferAttribute(c.u16(`${key}_uv`), 2)); g.setAttribute('aLeaf', new THREE.BufferAttribute(leaf, 4, true)); g.setAttribute('layer', new THREE.BufferAttribute(own, 1)); g.setIndex(new THREE.BufferAttribute(index, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 1.3); bytes += pos.byteLength * 3; return g;
  }, pots = KINDS.map((k): Two => { const far = pot(k, 'far'); return [few ? far : pot(k, 'near'), far]; });
  const cv = new OffscreenCanvas(SIDE, SIDE * used.length), x = cv.getContext('2d', { willReadFrequently: true })!; used.forEach((l, i) => x.drawImage(sheet, 0, l * SIDE, SIDE, SIDE, 0, i * SIDE, SIDE, SIDE)); sheet.close();
  const map = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, SIDE, SIDE * used.length).data.buffer), SIDE, SIDE, used.length); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.anisotropy = 4; map.needsUpdate = true; renderer.initTexture(map);
  memory.add('airport plants', bytes + SIDE * SIDE * 5.4 * used.length); return { hedge: [hedge, thin], spray: leaves(green, 'vec2(768.0, 256.0)', `(0.62 * ${HEDGE_TINT})`), pots, leaf: leafMaterial(map), monstera: own };
}
/** the plants of one part of the terminal; `share`: Quality.mallGreen. The core's store draws those in the picture, whole near by and lighter from `TURN` m */
const TURN = [9, 11, 11, 9, 12];
let count = 0;
export async function plants(renderer: THREE.WebGLRenderer, core: Core, share: number): Promise<THREE.Group & { /** they stand where the core now has them (src/airport/edit.ts) */ again?: () => void }> {
  const k = await (kit ??= load(renderer, Math.max(0.3, share))), store = new CopyStore(`airport plants ${count++}`, { whole: true, step: 1, up: true }), kinds: number[] = [];
  [k.hedge, ...k.pots, ...(k.monstera ? [k.monstera.g] : [])].forEach(([near, far], i) => {
    if (!core.greens(i).length) return; const name = i ? KINDS[i - 1] ?? 'monstera' : 'hedge', material = i > KINDS.length ? k.monstera!.m : i ? k.leaf : k.spray; if (!near.boundingSphere) near.computeBoundingSphere(); const s = near.boundingSphere!;
    const a = store.mesh({ geometry: near, material, name }), b = far === near ? -1 : store.mesh({ geometry: far, material, name: `${name}, far`, cold: true });
    store.kind(i, { levels: b < 0 ? [[a, Infinity]] : [[a, TURN[i]], [b, Infinity]], lift: s.center.y, ball: Math.hypot(s.center.x, s.center.z) + s.radius }); kinds.push(i);
  });
  const again = (): void => { for (const i of kinds) { const at = core.greens(i); for (let o = 0; o < at.length; o += 16) store.putWhole(at, o, i); store.end(i); } }; again(); return Object.assign(store.group, { again });
}
