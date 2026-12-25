// The water a leaping fish throws up as it comes out and as it falls back: drops that fly and fall, and on still inland water a ring of foam that
// spreads and goes. One instanced draw for all of them, 92 triangles a fish that leaps, a handful at a time; made with the fish (Quality.fish), and
// drawn only while the eye is over the water and one of them leaps.
// There is no list of splashes: each is worked out in the vertex shader from the fish's own numbers and the clock (fishGlsl.ts fLeapAt), so it is
// always where the fish went through the surface, at the height the drawn water stood there (uLeaps).
import * as THREE from 'three';
import { FLOAT_ABOVE } from '../kit/material';
import { FISH_HEAD, fishTold, type FishUniforms } from './fishGlsl';

/** drops a splash; after them its ring */
const DROPS = 22;
/** how long one lasts (s) */
const LASTS = 1.2;
export const SPLASH_TRIS = (DROPS + 1) * 4;

export function splashGeometry(): THREE.InstancedBufferGeometry {
  const n = (DROPS + 1) * 2, a = new Float32Array(n * 12), idx = new Uint16Array(n * 6);
  for (let q = 0; q < n; q++) {
    for (let c = 0; c < 4; c++) a.set([c & 1 ? 1 : -1, c & 2 ? 1 : -1, (q >> 1) + (q & 1) / 2], (q * 4 + c) * 3);
    idx.set([0, 1, 2, 2, 1, 3].map((v) => q * 4 + v), q * 6);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.instanceCount = 0;
  return g;
}

export function splashMaterial(u: FishUniforms): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xeaf1f2, side: THREE.DoubleSide });
  m.defines = { FISH_LEVEL: -1 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fishTold(u));
    // (a place: a corner, and which drop, with a half on it in the second of the two splashes)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', () => `#include <common>
        varying vec3 vDrop;
        ${FISH_HEAD}
        float spHash(float k) { return fract(sin(k * 12.9898 + aFC.w * 78.233) * 43758.5453); }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3(0.0, -1e5, 0.0);
        vDrop = vec3(position.xy, 0.0);
        float drop = floor(position.z), back = fract(position.z) > 0.25 ? 1.0 : 0.0;
        vec4 L = fLeapAt(uSeaT);
        float since = L.x - L.y - back * L.z;
        if (since >= 0.0 && since < ${LASTS.toFixed(1)}) {
          // where it went through the surface, and how it went then
          fishSwims(uSeaT - since);
          vec2 wave = fWaves();
          float W = fWater() + (back > 0.5 ? wave.y : wave.x), big = sqrt(fLen / 0.4) * (0.75 + 0.5 * back) * (0.7 + 0.3 * L.w / 3.4);
          vec3 at = vec3(fPos.x, W, fPos.z), on = normalize(vec3(fFwd.x, 0.0, fFwd.z));
          if (drop < ${DROPS}.0) {
            float h = spHash(drop + 31.0 * back), h2 = spHash(drop * 3.7 + 5.0 + back), a = 6.2831853 * (drop + h) / ${DROPS}.0;
            vec3 v = (vec3(cos(a), 0.0, sin(a)) * (0.35 + 0.75 * h2) + vec3(0.0, 1.1 + 1.9 * h * h, 0.0) + on * 0.45) * big;
            vec3 p = at + v * since + vec3(0.0, -0.05 - 4.905 * since * since, 0.0), go = v - vec3(0.0, 9.81 * since, 0.0);
            // (a drop is drawn out along its way; never under a pixel's width while it is near)
            float off = distance(cameraPosition, p), size = max(min(0.013, fLen * (0.012 + 0.035 * h2 * h2)), 0.0006 * off) * (1.0 - 0.5 * since / ${LASTS.toFixed(1)});
            vec3 way = normalize(go), side = normalize(cross(way, cameraPosition - p) + vec3(1e-5, 0.0, 0.0));
            if (p.y > W - 0.12) transformed = p + way * position.x * size * (1.0 + 0.35 * length(go)) + side * position.y * size;
          } else if (aFD.z < 0.0) {
            transformed = at + vec3(position.x, 0.0, position.y) * fLen * (0.5 + 1.6 * sqrt(since)) + vec3(0.0, 0.015, 0.0);
            vDrop.z = 1.0 - since / ${LASTS.toFixed(1)};
          }
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', () => `#include <common>
        varying vec3 vDrop;`)
      .replace('#include <clipping_planes_fragment>', () => `#include <clipping_planes_fragment>
        float spR = length(vDrop.xy);
        if (spR > 1.0) discard;
        if (vDrop.z > 0.0) {
          float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), a = atan(vDrop.y, vDrop.x);
          float ring = smoothstep(0.55, 0.85, spR + 0.08 * sin(a * 5.0) + 0.05 * sin(a * 11.0 + 2.0)) * (1.0 - smoothstep(0.9, 1.0, spR));
          if (n > ring * vDrop.z * 0.8) discard;
        }`)
      // (out of the water, for the sea's pass: kitFish.ts)
      .replace('#include <dithering_fragment>', () => `#include <dithering_fragment>
        #ifndef TONE_MAPPING
          gl_FragColor.a = ${FLOAT_ABOVE.toFixed(2)};
        #endif`);
  };
  m.customProgramCacheKey = () => 'fishsplash2';
  return m;
}
