// M0 materials, ported from the reference viewer: procedural window shader on metre-space facade UVs, flat-shaded
// vertex-coloured buildings, painted-ground terrain with fbm micro-variation. All GLSL lives in src/render/ so a WebGPU
// port (TSL) only touches this folder (docs/ARCHITECTURE.md §8.9).
import * as THREE from 'three';

export const BAY = 3.0;      // facade bay width (m)
export const FLOOR = 3.2;    // storey height (m)

export interface SharedUniforms { uNight: { value: number } }

const NOISE_GLSL = /* glsl */ `
  float vhash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(vhash(i), vhash(i + vec2(1,0)), u.x), mix(vhash(i + vec2(0,1)), vhash(i + vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int k = 0; k < 4; k++){ s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }`;

export function createBuildingMaterial(shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = shared.uNight;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform float uNight;
        float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        {
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          float isRoof = step(0.35, dot(normal, upV));
          float noWin = step(5000.0, vUv.x);            // kiosks, sheds, warehouses, gables
          vec2 cellF = vec2(mod(vUv.x, 5000.0), vUv.y) / vec2(${BAY.toFixed(2)}, ${FLOOR.toFixed(2)});
          vec2 cell = fract(cellF), cellId = floor(cellF);
          vec2 aa = fwidth(cellF) * 1.2;
          float win = smoothstep(.2 - aa.x, .2 + aa.x, cell.x) * (1. - smoothstep(.8 - aa.x, .8 + aa.x, cell.x))
                    * smoothstep(.32 - aa.y, .32 + aa.y, cell.y) * (1. - smoothstep(.82 - aa.y, .82 + aa.y, cell.y));
          float wall = (1.0 - isRoof) * step(0.6, vUv.y) * (1.0 - noWin);
          float tiny = smoothstep(0.3, 0.55, max(aa.x, aa.y) / 1.2);
          win *= wall * (1.0 - tiny);
          diffuseColor.rgb *= mix(mix(0.58, 1.0, smoothstep(0.0, 5.0, vUv.y)), 1.0, max(isRoof, step(vUv.y, -0.5)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.06, 0.075), win * 0.85 + wall * tiny * 0.25);
          roughnessFactor = mix(roughnessFactor, 0.14, win);
          float seed = hash12(cellId + vColor.rg * 131.0);
          vec3 warm = mix(vec3(1.0, 0.68, 0.34), vec3(0.78, 0.86, 1.0), step(0.9, seed));
          totalEmissiveRadiance += uNight * (win * step(0.62, seed) * warm * 1.6 + wall * tiny * vec3(1.0, 0.72, 0.42) * 0.16);
        }`);
  };
  return m;
}

export function createTerrainMaterial(shared: SharedUniforms, map: THREE.Texture | null, night: THREE.Texture | null): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : 0xa8805e, map, roughness: 0.97, metalness: 0,
    emissive: 0xffffff, emissiveMap: night, emissiveIntensity: 0,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = shared.uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;' + NOISE_GLSL)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        float nz = fbm(vWPos.xz * 0.045) * 0.6 + fbm(vWPos.xz * 0.37) * 0.4;
        diffuseColor.rgb *= 0.82 + 0.36 * nz;`);
  };
  return m;
}

export function groundTexture(img: ImageBitmap, renderer: THREE.WebGLRenderer, srgb = true): THREE.Texture {
  const t = new THREE.Texture(img);
  t.flipY = false;                       // ImageBitmap rows are north-first; terrain UVs use v = (ymax - y) / height
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}
