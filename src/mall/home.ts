// The shops' furniture, machines, clothes and shoes from outside models (tools/mall/home.py, homepack.py): each brought down by his remesher with its look baked,
// so a few thousand triangles carry the folds, seams and grain of the hundred thousand they came from. One material for all of them: a colour, a normal and a shine
// picture, each a few sheets of one array; what they are lies in goods.json's meshes where the name is there already, and after them where it is new (stock.rs).
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { loadKtx2 } from '../render/ktx2';
import { FILM, FILM_GLSL } from './material';
import { localOf, MALL_AT } from './place';
import { SHINE_GLSL, type Shine } from './shine';
import list from './home.json';

const HEAD = /* glsl */ `varying vec2 hUv; varying vec3 hDye; varying vec4 hSurf; varying vec3 mWp;`;
// (a copy with no colour of its own, stock.rs BARE, is left as it is painted)
const AT = /* glsl */ `
  hUv = uv; hSurf = tint; vec3 hc = instanceColor.rgb; hDye = hc.r + hc.g + hc.b > 0.0 ? mix(hc / 12.92, pow((hc + 0.055) / 1.055, vec3(2.4)), step(0.04045, hc)) : vec3(1.0); mWp = ${localOf('(instanceMatrix * vec4(transformed, 1.0)).xyz')};`;

/** the holes pressed through the seats' backs (their pans are cushioned): 7 mm across in staggered rows 11 mm apart, a rim left whole round each panel; they draw in as
 *  the screen grows too coarse for them, the panel a little paler for the light that comes between. Five panels 0.5465 m apart, the backs' height, as homepicks' level has them */
const PIERCED = /* glsl */`if (hMetal < 0.5) {
  float hx = hP.x + 1.095, hc = hx - 0.5465 * clamp(floor(hx / 0.5465 + 0.5), 0.0, 4.0); vec2 hq = vec2(hc, hP.y - 0.585), hr = abs(hq) - vec2(0.166, 0.128);
  vec2 hg = hq / vec2(0.011, 0.0190526); vec2 ha = fract(hg) - 0.5, hb = fract(hg + 0.5) - 0.5; ha *= vec2(0.011, 0.0190526); hb *= vec2(0.011, 0.0190526);
  float hd = sqrt(min(dot(ha, ha), dot(hb, hb))) - 0.0034, hw = length(fwidth(hq)), hs = smoothstep(0.0012, 0.0036, hw); hd += 0.0036 * hs;
  if (hP.y > 0.445 && max(hr.x, hr.y) < 0.0) { if (hd < 0.0) discard; diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.55, 1.0, smoothstep(0.0, 0.0012, hd)), diffuseColor.rgb * 1.25 + 0.035, hs); } }`;

export interface HomeArt { color: THREE.Texture; normal: THREE.Texture | null; orm: THREE.Texture | null }
/** `fit`: Quality.mallFit; `polish`: Quality.mallShine */
export function homeMaterial(art: HomeArt, fit: number, lamps: { value: number }, shine: Shine, polish: number, /** the waiting seats: their pressed holes cut (PIERCED) */ pierced = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff }), full = fit > 0 && !!art.normal && !!art.orm, shines = full ? polish : 0;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, FILM, MALL_AT, { uHome: { value: art.color }, uMallLamps: lamps });
    if (full) Object.assign(s.uniforms, { uHomeN: { value: art.normal }, uHomeS: { value: art.orm } });
    if (pierced) { s.vertexShader = `varying vec3 hP;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nhP = position;'); s.fragmentShader = `varying vec3 hP;\n${s.fragmentShader}`.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${PIERCED}`); }
    if (shines) { Object.assign(s.uniforms, shine); s.fragmentShader = `#define MALL_SHINE ${shines}\n${s.fragmentShader}`; }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 tint; uniform vec3 uMallAt; ${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${AT}`).replace('#include <color_vertex>', '');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform highp sampler2DArray uHome; uniform float uMallLamps; ${full ? 'uniform highp sampler2DArray uHomeN; uniform highp sampler2DArray uHomeS;' : ''} ${HEAD}\nuniform vec3 uMallAt; uniform vec4 uFilmAt; uniform vec3 uFilmWay; uniform vec2 uFilmSize; uniform vec3 uFilmLight; ${shines ? SHINE_GLSL : ''}`)
      // (blue: under a half its copy's own colour, a half as painted, over it metal; without the picture, what its corners say)
      .replace('#include <color_fragment>', `vec3 hAt = vec3(fract(hUv.x), hUv.y, floor(hUv.x)); vec3 hO = ${full ? 'texture(uHomeS, hAt).rgb' : 'vec3(1.0, hSurf.g, hSurf.a > 0.5 ? 0.0 : 0.5 + 0.5 * hSurf.b)'};
        float hOwn = clamp(1.35 - hO.b * 2.7, 0.0, 1.0), hMetal = clamp(hO.b * 2.0 - 1.02, 0.0, 1.0); vec3 hC = texture(uHome, hAt).rgb; float hLit = smoothstep(0.4, 0.6, hSurf.r);${pierced ? `${full ? '' : ' hMetal *= smoothstep(0.08, 0.3, hC.g);'} hO.g = mix(0.66, hO.g, hMetal);` : ''}
        diffuseColor.rgb = hC * mix(vec3(1.0), hDye, hOwn) * (1.0 - hLit * 0.9);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(0.06, hO.g);').replace('#include <metalnessmap_fragment>', `float metalnessFactor = hMetal * ${shines ? '1.0' : '0.2'};`) // (with no room to mirror, steel is a grey paint)
     
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += hC * hLit * uMallLamps * 2.4;')
      .replace('#include <opaque_fragment>', `${shines ? `if (hO.g < 0.6${shines > 1 ? '' : ' && hMetal > 0.5'} && hLit < 0.5) { vec3 n = inverseTransformDirection(normal, viewMatrix), v = normalize(cameraPosition - uMallAt - mWp); float e = 1.0 - max(0.0, dot(n, v)), k = 1.0 - smoothstep(0.35, 0.6, hO.g); vec3 f0 = mix(vec3(0.04), diffuseColor.rgb, hMetal), f = f0 + (max(vec3(1.0 - hO.g), f0) - f0) * e * e * e * e * e; outgoingLight += k * f * hO.r * mallShine(mWp, n, reflect(-v, n), hO.g); }` : ''}\n#include <opaque_fragment>`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FILM_GLSL.replaceAll('normalize(mWn)', 'inverseTransformDirection(normal, viewMatrix)')}\n${full ? 'reflectedLight.indirectDiffuse *= hO.r; reflectedLight.directDiffuse *= 0.6 + 0.4 * hO.r;' : ''}`);
    if (full) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { // (its bumps, the way its picture runs over it found from the pixels beside this one; a pixel that spans many of them keeps the plain face)
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 t0 = dFdx(hUv), t1 = dFdy(hUv); vec3 N = normal, a = cross(q1, N), b = cross(N, q0), T = a * t0.x + b * t1.x, B = a * t0.y + b * t1.y; float d = max(dot(T, T), dot(B, B));
        vec2 hN = texture(uHomeN, hAt).xy * 2.0 - 1.0; if (d > 0.0 && max(abs(t0.x) + abs(t1.x), abs(t0.y) + abs(t1.y)) < 0.25) { float k = inversesqrt(d); normal = normalize(T * k * hN.x - B * k * hN.y + N * sqrt(max(0.05, 1.0 - dot(hN, hN)))); } }`);
  };
  if (pierced) m.side = THREE.DoubleSide; // (its backs are one sheet, seen from behind too)
  m.customProgramCacheKey = () => `mall-home-${full ? 1 : 0}-${shines}${pierced ? '-pierced' : ''}`;
  return m;
}

export class Home {
  readonly near = new Map<string, THREE.BufferGeometry>();
  readonly far = new Map<string, THREE.BufferGeometry>();
  private constructor(pack: ArrayBuffer, readonly material: THREE.MeshStandardMaterial, /** the waiting seats, their holes cut */ readonly pierced: THREE.MeshStandardMaterial, fit: number) {
    const v = new DataView(pack);
    if (v.getUint32(0, true) !== 0x3144484d || v.getUint32(4, true) !== list.meshes.length) throw new Error('mall_home.bin and home.json are not of one making: run tools/mall/homepack.py');
    let o = 8;
    for (const q of list.meshes) for (const to of [this.near, this.far]) {
      const nv = v.getUint32(o, true), ni = v.getUint32(o + 4, true), g = new THREE.BufferGeometry(); o += 8;
      const cut = (b: number): ArrayBuffer => { const s = pack.slice(o, o + b); o += b; return s; };
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cut(nv * 12)), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(cut(nv * 4)), 4, true));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cut(nv * 8)), 2)); g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(cut(nv * 4)), 4, true));
      g.setIndex(new THREE.BufferAttribute(Uint16Array.from(new Uint32Array(cut(ni * 4))), 1)); to.set(q.id, g);
    }
    if (!fit) for (const [id, g] of this.far) this.near.set(id, g); // (Low: the lighter level at every distance)
    memory.add('mall furniture', pack.byteLength);
  }
  static async load(renderer: THREE.WebGLRenderer, fit: number, lamps: { value: number }, shine: Shine, polish: number): Promise<Home> {
    const at = `${import.meta.env.BASE_URL}textures/mall_home`, tag = fit > 1 ? '' : '_small', names = fit > 0 ? ['color', 'normal', 'orm'] : ['color'];
    const [pack, art] = await Promise.all([fetch(`${at}.bin`).then((r) => { if (!r.ok) throw new Error(`mall_home.bin: HTTP ${r.status}`); return r.arrayBuffer(); }), loadKtx2(renderer, names.map((n) => `${at}_${n}${tag}.ktx2`), { color: names.map((n) => n === 'color'), aniso: fit > 1 ? 4 : 2 })]);
    memory.add('mall furniture', art.gpuBytes);
    const made = (holes = false): THREE.MeshStandardMaterial => homeMaterial({ color: art.textures[0], normal: art.textures[1] ?? null, orm: art.textures[2] ?? null }, fit, lamps, shine, polish, holes);
    return new Home(pack, made(), made(true), fit);
  }
}
/** the names after goods.json's own, in stock.rs's order, and their sizes */
export const NEW = (known: Set<string>): { id: string; size: number[] }[] => list.meshes.filter((q) => !known.has(q.id));
export const SIZES = new Map(list.meshes.map((q) => [q.id, q.size]));
