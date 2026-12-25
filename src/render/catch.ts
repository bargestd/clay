// The catch, as the canoes bring it in: head pans heaped with fish, a heap on the sand, one in the bottom of a canoe, the big ones laid out on a
// sheet, a seller's table with three of the pans. Library models like the canoes themselves (the editor's Accra coast), so they are placed, moved, hidden and taken away there. Their
// shapes are laid out in Rust from the sea's own fish (wasm/accra-sea/src/catch.rs, public/fish/fish.bin) in the place worker; this is the
// hand-over (the one in a canoe is placed where the 14 m canoe is, turned and stretched as she is), and the material they are drawn with, on the page: the fish's own pictures, of the preset's size (Quality.fishPictures).
// Cost: one draw a kind a block and level, 9 to 25 thousand triangles near, 1 to 3 thousand past 22 m; nothing a frame. The file and the
// pictures are the sea's fish's, fetched with the first of these if the sea has not had them yet.
import * as THREE from 'three';
import type { PartData, TemplateData } from './assetGeo';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';

/** what catch.rs makes, by its numbers: what the library says of each, and the fish a level of the pack's nearer and further off */
export const CATCHES = [
  'Pan of sardinella', 'Pan of mixed fish', 'Pan of mackerel', 'Heap of fish on the sand', 'Catch in a canoe', 'Big fish on a sheet', 'Fresh fish stand',
].map((name, i) => ({ id: `accra/catch#${i}`, name, category: 'Accra coast', icon: '🐟', tags: 'fish catch pan basin heap sardinella mackerel tuna market landing canoe stand table seller stall' }));
export const isCatch = (id: string): boolean => id.startsWith('accra/catch');
/** catch.rs `fish`: in its order, a kind and the levels of it (public/fish: 0 near .. 3) near and further off */
const KINDS: [string, number, number][] = [['sardinella', 2, 3], ['pandora', 2, 3], ['grunt', 2, 3], ['croaker', 2, 3], ['mackerel', 2, 3], ['bonga', 2, 3],
  ['tuna', 1, 2], ['barracuda', 1, 2], ['amberjack', 1, 2], ['grouper', 1, 2], ['dolphinfish', 1, 2]];

interface Run { corners: number; arrays: { at: number }[]; index: [number, number] }
let made: Promise<import('../wasm/sea/accra_sea.js').Catch> | null = null;
/** the kernel with the fish it lays out in it, once */
const kernel = () => (made ??= (async () => {
  const [w, buf] = await Promise.all([import('../wasm/sea/accra_sea.js').then(async (m) => { await m.default(); return m; }),
    fetch(`${import.meta.env.BASE_URL}fish/fish.bin`).then((r) => { if (!r.ok) throw new Error(`fish.bin: HTTP ${r.status}`); return r.arrayBuffer(); })]);
  const n = new DataView(buf).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as { kinds: Record<string, { layer: number; levels: [number, number][] }>; near: Run; far: Run }, from = 8 + n, c = new w.Catch();
  for (const [id, ...levels] of KINDS) for (const l of levels) {
    const k = head.kinds[id], s = l < 2 ? head.near : head.far, [first, count] = k.levels[l], at = (i: number) => from + s.arrays[i].at;
    c.fish(k.layer, new Int16Array(buf, at(0), s.corners * 4), new Int8Array(buf, at(1), s.corners * 4), new Uint16Array(buf, at(2), s.corners * 2), new Uint16Array(buf, from + s.index[0] + first * 2, count));
  }
  return c;
})().catch((e: unknown) => { made = null; throw e; }));

/** one of them, near to far (in the place worker) */
export async function catchTemplate(id: string): Promise<TemplateData> {
  const k = await kernel(), which = Number(id.split('#')[1] ?? 0), far = [...(k.constructor as unknown as { far(): Float32Array }).far()], levels: PartData[] = [];
  const box = new THREE.Box3();
  let bytes = 0;
  for (let l = 0; l <= far.length; l++) {
    const m = k.make(which, l), position = m.places(), index = m.indices();
    const attrs: PartData['attrs'] = { position: { array: position, itemSize: 3, normalized: false }, normal: { array: m.normals(), itemSize: 4, normalized: true },
      aFUv: { array: m.uvs(), itemSize: 2, normalized: true }, aFish: { array: m.looks(), itemSize: 4, normalized: false } };
    m.free();
    if (!l) box.setFromArray(position);
    for (const a of Object.values(attrs)) bytes += a.array.byteLength;
    bytes += index.byteLength;
    levels.push({ slot: 'fish', attrs, index });
  }
  return { parts: [levels[0]], box: [...box.min.toArray(), ...box.max.toArray()], fit: 1, bytes, lods: { far, parts: levels.slice(1).map((p) => [p]) } };
}

/** the sea's fish's pictures (none yet: a texel), and those of a size loaded, once */
export const fishMap: { value: THREE.Texture } = { value: ((): THREE.Texture => { const t = new THREE.DataArrayTexture(new Uint8Array([150, 155, 160, 255]), 1, 1, 1); t.needsUpdate = true; return t; })() };
let pictured: Promise<void> | null = null;
export const catchPictures = (renderer: THREE.WebGLRenderer, size: number): Promise<void> => (pictured ??= import('./seaLife/kitFish').then((m) => m.loadKitFish(renderer, size))
  .then((k) => { fishMap.value = k.uniforms.uFishMap.value; }).catch((e: unknown) => { console.warn('the catch\'s pictures', e); pictured = null; }));

/** wet fish, and the pan or sheet they lie in: one material for all of them. `pictures`: the sea's fish's (src/render/seaLife/kitFish.ts) */
export function catchMaterial(shared: SharedUniforms, pictures: { value: THREE.Texture }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.34, metalness: 0, alphaTest: 0.5 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uFishMap: pictures, uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', () => '#include <common>\nattribute vec4 aFish;\nattribute vec2 aFUv;\nvarying vec4 vFish;\nvarying vec2 vFUv;\nvarying vec3 vPW;')
      .replace('#include <begin_vertex>', () => `#include <begin_vertex>
        vFish = aFish * vec4(vec3(1.0 / 255.0), 1.0); vFUv = aFUv;
        #ifdef USE_INSTANCING
          vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', () => `#include <common>
        uniform mediump sampler2DArray uFishMap;
        uniform float uNight;
        varying vec4 vFish; varying vec2 vFUv; varying vec3 vPW;
        ${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', () => `{
          vec4 fP = texture(uFishMap, vec3(vFUv, min(floor(vFish.w + 0.5), 64.0)));
          // (the shade is how much of the sky reaches it, as the eye reads it)
          diffuseColor *= vFish.w > 200.0 ? vec4(vFish.rgb, 1.0) : vec4(fP.rgb * vFish.r * vFish.r, fP.a);
        }`)
      // (wet fish and an enamel pan shine, the cloth they lie on does not: catch.rs CLOTH)
      .replace('#include <roughnessmap_fragment>', () => `#include <roughnessmap_fragment>
        if (vFish.w > 200.0 && vFish.w < 254.5) roughnessFactor = 0.82;
        // (what lies in the dark under the others has no sun to shine back: catch.rs, the hump)
        else if (vFish.w < 200.0) roughnessFactor = mix(0.95, roughnessFactor, smoothstep(0.50, 0.64, vFish.r));`)
      .replace('#include <emissivemap_fragment>', () => `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'catch';
  return m;
}
