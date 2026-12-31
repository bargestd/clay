// The mall where it stands: its own axes (metres from its anchor, heights over its datum) laid into a world, and what the city's sun and sky do in it.
// On its own page (playground/mall.html) it stands at nothing under nothing, and none of `inCity` is asked for.
import * as THREE from 'three';
import { BAKED_GLSL, type RoomLight } from '../render/lights/bounce';
import plan from './plan.json';

/** where the mall's origin is in the world: its shaders work in its own axes, so what they draw is the same wherever it stands */
export const MALL_AT = { uMallAt: { value: new THREE.Vector3() } };
/** a corner's place in the mall's own axes. (The big numbers are taken off one another before the small one is added: nothing is lost) */
export const localOf = (p: string): string => `(mat3(modelMatrix) * ${p} + (modelMatrix[3].xyz - uMallAt))`;

/** how far from the court or a way out the sun is asked about at all: with the city's shadows they draw the edge, without them this is it */
export interface CityLight { /** the preset's sun casts shadows */ shadows: boolean; /** the baked light, where it is read (the local lights are on) */ baked: RoomLight | null }
/** without baked light: what the air in the mall gives, from above and from below (as the playground's sky lamp on Low) */
export const AIR = { uMallAir: { value: new THREE.Color(0) }, uMallAirLow: { value: new THREE.Color(0) } };

/** what the shaders read rather than work out at each pixel (wasm/accra-mall fields.rs): the noise of the mall's stuffs, and how far in the sun comes (mallOpen below) */
export const FIELDS = { uMallNoise: { value: null as THREE.DataTexture | null }, uMallOpen: { value: null as THREE.DataTexture | null } };
const OPEN = { n: 512, x: -132, y: -112, side: 246 };
export function setFields(core: { open_field(n: number, x: number, y: number, side: number): Uint8Array }, noise: Uint8Array): void {
  for (const t of Object.values(FIELDS)) t.value?.dispose();
  const a = new THREE.DataTexture(noise as Uint8Array<ArrayBuffer>, 512, 512, THREE.RGBAFormat), b = new THREE.DataTexture(core.open_field(OPEN.n, OPEN.x, OPEN.y, OPEN.side) as Uint8Array<ArrayBuffer>, OPEN.n, OPEN.n, THREE.RedFormat);
  b.magFilter = b.minFilter = THREE.LinearFilter; for (const t of [a, b]) { t.unpackAlignment = 1; t.needsUpdate = true; } FIELDS.uMallNoise.value = a; FIELDS.uMallOpen.value = b;
}

const n = (v: number): string => v.toFixed(4);
/** the court's four sides and the ways out, from the plan: how far outside them a place is (m) */
function openGlsl(o: CityLight): string {
  // (with the city's shadows its edges are soft and wide: read from the map of them; without, they are all there is, and sharp)
  if (o.shadows) return `\nuniform sampler2D uMallOpen;\nfloat mallOpen(vec3 p) { return textureLod(uMallOpen, (vec2(p.x, -p.z) - vec2(${n(OPEN.x)}, ${n(OPEN.y)})) / ${n(OPEN.side)}, 0.0).r; }`;
  const r = plan.courtRing, k = r.length / 2, sides: string[] = [];
  let area = 0; for (let i = 0; i < k; i++) { const j = (i + 1) % k; area += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; }
  const s = Math.sign(area);
  for (let i = 0; i < k; i++) { const j = (i + 1) % k, dx = r[j * 2] - r[i * 2], dy = r[j * 2 + 1] - r[i * 2 + 1], l = Math.hypot(dx, dy), nx = (s * dy) / l, ny = (-s * dx) / l; sides.push(`vec3(${n(nx)}, ${n(ny)}, ${n(nx * r[i * 2] + ny * r[i * 2 + 1])})`); }
  // (a gate's own middle, its way out, half its width)
  const gates = plan.gates.map(([ax, ay, bx, by]) => { const l = Math.hypot(bx - ax, by - ay), c = [(ax + bx) / 2, (ay + by) / 2]; let nx = (by - ay) / l, ny = (ax - bx) / l; if (nx * (c[0] + 10) + ny * (c[1] - 15) < 0) { nx = -nx; ny = -ny; } return [c[0], c[1], nx, ny, l / 2] as const; });
  const [lo, hi] = [0, 0.4], [gl, gh] = [-0.1, 0.2];
  return /* glsl */ `
float mallOpen(vec3 p) {
  vec2 q = vec2(p.x, -p.z); float d = -1e9;
  ${sides.map((v) => `{ vec3 e = ${v}; d = max(d, dot(e.xy, q) - e.z); }`).join('\n  ')}
  float k = 1.0 - smoothstep(${n(lo)}, ${n(hi)}, d);
  ${gates.map(([x, y, nx, ny, w]) => `{ vec2 g = q - vec2(${n(x)}, ${n(y)}); float out_ = dot(g, vec2(${n(nx)}, ${n(ny)})), by = abs(dot(g, vec2(${n(-ny)}, ${n(nx)}))); k = max(k, step(by, ${n(w + 2)}) * step(out_, 8.0) * smoothstep(${n(-gh)}, ${n(-gl)}, out_)); }`).join('\n  ')}
  return k;
}`;
}

/** three's lights, the sun asked for only where it can come in */
function sunOnly(): string {
  const c = THREE.ShaderChunk.lights_fragment_begin, a = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', i = c.indexOf(a), j = c.indexOf('#pragma unroll_loop_end', i);
  if (i < 0 || j < 0) throw new Error('three\'s lights_fragment_begin changed');
  const at = i + a.length, end = j + '#pragma unroll_loop_end'.length; return `${c.slice(0, at)}\nif (mSun > 0.0) {\n${c.slice(at, end)}\n}\n${c.slice(end)}`;
}

/** The city's lamps in the mall: its materials are made without their loop, which costs whether or not one is lit, while no placed light stands in here (city.ts looks) */
export const lamps = {
  on: false, all: new Set<THREE.Material>(),
  set(on: boolean): void { if (on === this.on) return; this.on = on; for (const m of this.all) { const d = { ...m.defines }; if (on) delete d.LL_NONE; else d.LL_NONE = ''; m.defines = d; m.needsUpdate = true; } },
};

/** The textures a material's shader was given, for letting go of them (`Mall.dispose`) */
export const given = new WeakMap<THREE.Material, Set<THREE.Texture>>();
const THREES = new Set(Object.keys(THREE.ShaderLib.standard.uniforms));

/** A material of the mall under the city's sky: the sun only where it can come in, the ambient light the baked one's (or `AIR`), and its mark on the picture, which the
 *  ground keeps off (the ground stands over the mall's floors in places: src/render/roadMaterial.ts stencilCut); `mark` false: none (who comes in: ./guests.ts) */
export function inCity(m: THREE.Material, o: CityLight, mark = true): void {
  if (given.has(m)) return;
  const held = new Set<THREE.Texture>(); given.set(m, held);
  const keep = (u: Record<string, THREE.IUniform>): void => { for (const [k, v] of Object.entries(u)) { const t = v?.value as THREE.Texture | undefined; if (!THREES.has(k) && t?.isTexture && !(t as { isRenderTargetTexture?: boolean }).isRenderTargetTexture) held.add(t); } };
  if (mark && !m.transparent) { m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = THREE.AlwaysStencilFunc; m.stencilZPass = THREE.ReplaceStencilOp; }
  const lit = (m as THREE.MeshStandardMaterial).isMeshStandardMaterial === true, was = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  if (lit) { if (!lamps.on) m.defines = { ...m.defines, LL_NONE: '' }; lamps.all.add(m); m.addEventListener('dispose', () => lamps.all.delete(m)); }
  m.onBeforeCompile = (s, r) => {
    was(s, r); keep(s.uniforms);
    if (!lit) return;
    Object.assign(s.uniforms, MALL_AT, AIR, o.baked?.own); if (o.shadows) s.uniforms.uMallOpen = FIELDS.uMallOpen;
    const f = s.fragmentShader, once = f.includes('uniform vec3 uMallAt');
    s.fragmentShader = f
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${once ? '' : 'uniform vec3 uMallAt;'} uniform vec3 uMallAir, uMallAirLow;\n${openGlsl(o)}${o.baked ? BAKED_GLSL : ''}`)
      // (three asks each light "receiveShadow ?": where the sun cannot come its shadows are not read)
      .replace('#include <lights_fragment_begin>', `vec3 mAt = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz + (cameraPosition - uMallAt); float mSun = mallOpen(mAt);
        #ifdef USE_SHADOWMAP
          #define receiveShadow (receiveShadow && mSun > 0.0)
        #endif
        ${sunOnly()}
        #ifdef USE_SHADOWMAP
          #undef receiveShadow
        #endif
        reflectedLight.directDiffuse *= mSun; reflectedLight.directSpecular *= mSun;`)
      .replace('#include <lights_fragment_maps>', `${o.baked ? `
        { vec4 bn, br; float k = bakedAt(mAt, inverseTransformDirection(geometryNormal, viewMatrix), inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), bn, br);
          float a = 1.0 - k + min(bn.w, k), b = 1.0 - k + min(br.w, k);
          // (the sky's own picture is only read where a hundredth of it comes in: 0.75 ms of High's frame in the walkways)
          if (max(a, b) > 0.01) {
            #include <lights_fragment_maps>
          }
          if (k > 0.0) { irradiance = irradiance * a + bn.rgb; iblIrradiance *= a; radiance = radiance * b + br.rgb * RECIPROCAL_PI;
            #ifdef USE_CLEARCOAT
              clearcoatRadiance = clearcoatRadiance * b + br.rgb * RECIPROCAL_PI;
            #endif
          } }` : `#include <lights_fragment_maps>
        { vec3 mUp = inverseTransformDirection(geometryNormal, viewMatrix); irradiance = mix(mix(uMallAirLow, uMallAir, 0.5 + 0.5 * mUp.y), irradiance, mSun); }
        #ifdef USE_ENVMAP
          iblIrradiance *= mSun; radiance *= mSun;
        #endif`}`);
  };
  m.customProgramCacheKey = () => `${key()}-city2${o.shadows ? 1 : 0}${o.baked ? 1 : 0}`;
  m.needsUpdate = true;
}
