// The food court's plants. Its clipped figs are Eden Tree's (tools/mall/trees.mjs: its generator, its photo leaves, a scanned bark; public/mall/trees.bin, each of the three near and
// mid); the hedges are leaves alone, a metre of them made in Rust (wasm/accra-mall court.rs). Where each stands the crate says; a matrix each, two draws a tree of the three and one for
// the hedges. Lit as a whole plant is, not as cards: each corner has the way the plant faces there.
// Quality.mallGreen: from 0.6 the near trees, under it the mid ones; and so many of the hedges' leaves, each larger the fewer; 0 none.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { hedge, type Mall as Core } from '../wasm/mall/accra_mall.js';

/** a hedge's leaves, by the plant */
export const HEDGE_TINT = 'mix(vec3(1.62, 1.66, 1.45), vec3(1.95, 1.84, 1.60), vOwn)';
const TREES = 3, ROOT = `${import.meta.env.BASE_URL}mall/`;

/** leaves cut out of a picture `size` texels large; `light`: their tint, by how much light reaches them (vDeep, 0 to 1 a corner) and by the plant (vOwn) */
export function leaves(map: THREE.Texture, size: string, light: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.62, metalness: 0, alphaTest: 0.4 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float deep; varying float vDeep; flat varying float vOwn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeep = deep; vOwn = fract(dot(instanceMatrix[3].xz, vec2(0.371, 0.733)));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDeep; flat varying float vOwn;')
      // (further off the leaves run together: what is left of a spray's cover is lifted, so a plant does not go thin)
      .replace('#include <alphatest_fragment>', `{ vec2 t = vMapUv * ${size}; float l = max(0.0, 0.5 * log2(max(dot(dFdx(t), dFdx(t)), dot(dFdy(t), dFdy(t))))); diffuseColor.a *= 1.0 + 0.28 * l; if (diffuseColor.a < 0.42) discard; }
        diffuseColor.rgb *= vDeep * ${light};`)
      // (the plant's way, whichever side of a card is seen)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => `mall-green-${size}-${light}`;
  return m;
}
/** instances of one plant at the places the crate gives */
function set(g: THREE.BufferGeometry, m: THREE.Material, places: Float32Array, name: string, bytes: number): THREE.InstancedMesh {
  const o = new THREE.InstancedMesh(g, m, 0); o.instanceMatrix = new THREE.InstancedBufferAttribute(places, 16); o.count = places.length / 16; o.name = name;
  o.receiveShadow = true; o.matrixAutoUpdate = false; o.computeBoundingSphere(); memory.add('mall green', bytes + places.byteLength); return o;
}

/** a metre of clipped hedge, its foot at the middle below (wasm/accra-mall court.rs): its shape and bytes */
export function hedgeMetre(share: number): [THREE.BufferGeometry, number] {
  const v = hedge(share), b = new THREE.InterleavedBuffer(v, 9), quads = v.length / 36, ix = new Uint16Array(quads * 6), g = new THREE.BufferGeometry();
  for (let q = 0; q < quads; q++) ix.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
  ([['position', 3, 0], ['normal', 3, 3], ['uv', 2, 6], ['deep', 1, 8]] as const).forEach(([name, size, at]) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(b, size, at)));
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  return [g, v.byteLength + ix.byteLength];
}

export async function plants(renderer: THREE.WebGLRenderer, core: Core, share: number): Promise<THREE.Group | null> {
  if (!share) return null;
  const loader = new THREE.TextureLoader(), group = new THREE.Group(); group.name = 'mall plants';
  const art = async (file: string, side: number, tall: number, colour = true, turns = 0): Promise<THREE.Texture | null> => {
    const t = await loader.loadAsync(ROOT + file).catch(() => null); if (!t) return null;
    if (colour) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (turns) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(turns, turns); }
    renderer.initTexture(t); memory.add('mall green', (side * tall * 4 * 4) / 3); return t;
  };
  const [sprays, twigs, bark, rough, bin] = await Promise.all([art('green.webp', 768, 256), art('trees_twigs.webp', 512, 512), art('trees_bark.webp', 512, 512, true, 16), art('trees_bark_nrm.webp', 512, 512, false, 16),
    fetch(`${ROOT}trees.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)]);
  const hedges = core.green_places(TREES);
  if (sprays && hedges.length) {
    const [g, size] = hedgeMetre(share);
    group.add(set(g, leaves(sprays, 'vec2(768.0, 256.0)', HEDGE_TINT), hedges, 'court hedges', size));
  }
  if (!bin || !twigs || !bark || new Uint8Array(bin, 0, 4).join() !== '70,73,71,49') return group;
  // (a fig's leaves: yellower where the light is, as the clipped tops of them are)
  const leaf = leaves(twigs, 'vec2(512.0)', 'mix(vec3(2.1, 2.2, 1.7), vec3(2.45, 2.40, 1.40), smoothstep(0.55, 1.0, vDeep)) * mix(0.92, 1.08, vOwn)');
  const wood = new THREE.MeshStandardMaterial({ map: bark, normalMap: rough, roughness: 0.88, metalness: 0 }); wood.color.setRGB(3.6, 3.5, 3.3); // (pale and grey, as theirs are)
  wood.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float deep; varying float vDeep;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeep = deep;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDeep;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = min(mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), 0.55), 0.75) * vDeep;');
  };
  wood.customProgramCacheKey = () => 'mall-bark';
  const d = new DataView(bin); let at = 4;
  for (let t = 0; t < TREES; t++) {
    const places = core.green_places(t);
    for (const level of [0, 1]) for (const part of [leaf, wood]) {
      const n = d.getUint32(at, true), k = d.getUint32(at + 4, true), v = at + 8, i = v + n * 16; at = i + ((k * 2 + 3) & ~3);
      if (level !== (share < 0.6 ? 1 : 0) || !places.length) continue;
      // (quantised as it comes: 1/4096 m, bytes for the way it faces)
      const g = new THREE.BufferGeometry(), short = new THREE.InterleavedBuffer(new Int16Array(bin.slice(v, i)), 8), byte = new THREE.InterleavedBuffer(new Int8Array(short.array.buffer), 16), word = new THREE.InterleavedBuffer(new Uint16Array(short.array.buffer), 8);
      const pos = new Float32Array(n * 3), deep = new Float32Array(n); for (let q = 0; q < n; q++) { for (let c = 0; c < 3; c++) pos[q * 3 + c] = short.array[q * 8 + c] / 4096; deep[q] = short.array[q * 8 + 3] / 255; }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('deep', new THREE.BufferAttribute(deep, 1));
      g.setAttribute('normal', new THREE.InterleavedBufferAttribute(byte, 3, 8, true)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(word, 2, 6, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.slice(i, i + k * 2)), 1));
      group.add(set(g, part, places, `court ${part === leaf ? 'crowns' : 'trunks'} ${t}`, n * 48 + k * 2));
    }
  }
  return group;
}
