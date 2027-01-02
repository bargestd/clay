// Water with no simulation behind it, for a project's lakes, and for its rivers, basins and sea where the preset or the browser has none of the
// better ones: how far one sees into it by how deep it is there (known at the corners, so no depth is read), what it mirrors of the sky, and
// ripples that run with the wind. One material a look, one draw a sheet; three texture reads a pixel, none of them past where a ripple is a pixel.
import * as THREE from 'three';
import { wind, windToward } from '../../core/wind';
import { rippleNormalTexture } from '../fountain/vendor/env/textures';

/** shared by all of it: the clock and the wind's way, set once a frame (`stillFrame`) */
const U = { uStill: { value: new THREE.Vector4() }, uRipple: { value: null as THREE.Texture | null } };
const way = { x: 0, z: 0 };
export function stillFrame(dt: number): void {
  const t = U.uStill.value; windToward(way);
  t.x = (t.x + dt) % 7200; t.y = way.x; t.z = way.z; t.w = Math.min(1.6, 0.35 + wind.speed * 0.09);
}
export interface StillLook { colour: string; /** how far one sees into it (m) */ clear: number; /** 0 still to 1 choppy */ waves: number }

/** `depth`: how deep it is everywhere (m); none: by its corners' `aDepth` */
export function stillWater(l: StillLook, depth?: number): THREE.MeshStandardMaterial {
  U.uRipple.value ??= rippleNormalTexture();
  const m = new THREE.MeshStandardMaterial({ color: l.colour, roughness: 0.07, metalness: 0, transparent: true, side: THREE.FrontSide });
  // (its colour by its depth, what it mirrors in full: so already multiplied)
  Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const own = { uClear: { value: l.clear }, uWaves: { value: l.waves } };
  m.userData.still = own;
  m.defines = { ...m.defines, CLAY_WATER: '' };
  if (depth !== undefined) m.defines = { ...m.defines, DEPTH: depth.toFixed(2) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vStill;\n#ifndef DEPTH\nattribute float aDepth; varying float vDeep;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStill = (modelMatrix * vec4(transformed, 1.0)).xz;\n#ifndef DEPTH\nvDeep = aDepth;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vStill; uniform vec4 uStill; uniform sampler2D uRipple; uniform float uClear, uWaves;
      #ifndef DEPTH
      varying float vDeep;
      #define DEPTH vDeep
      #endif
      // (three sizes of ripple, each turned and carried its own way: no two of them line up again, so no tile shows)
      vec2 rippled(float size, float turn, float speed, float px) {
        float on = 1.0 - smoothstep(0.02, 0.12, px / size); if (on <= 0.0) return vec2(0.0);
        float c = cos(turn), s = sin(turn); mat2 r = mat2(c, s, -s, c);
        vec2 n = texture2D(uRipple, r * (vStill - uStill.yz * uStill.x * speed) / size).rg * 2.0 - 1.0;
        return on * (n * r);
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float stillPx = max(length(dFdx(vStill)), length(dFdy(vStill))), stillFar = smoothstep(0.1, 3.0, stillPx);
      { vec2 n = rippled(2.7, 0.35, 0.32, stillPx) * 0.5 + rippled(7.9, 1.93, 0.55, stillPx) * 0.6 + rippled(31.0, 4.1, 1.1, stillPx) * 0.7;
        n *= uWaves * uStill.w * 0.32;
        normal = normalize((viewMatrix * vec4(normalize(vec3(n.x, 1.0, n.y)), 0.0)).xyz); }`)
      // (ripples too fine to draw still scatter what is mirrored)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.12 + 0.22 * uWaves, smoothstep(0.1, 3.0, max(length(dFdx(vStill)), length(dFdy(vStill)))));`)
      .replace('#include <opaque_fragment>', `
      float stillA = 1.0 - exp(-max(DEPTH, 0.0) * 2.3 / max(uClear, 0.05));
      float stillF = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
      // (far off, where its ripples are under a pixel, their faces turned this way still show the water's own colour: no flat mirror to the horizon)
      float stillM = 1.0 - 0.6 * stillFar * min(uWaves * 2.0, 1.0); stillF *= stillM;
      gl_FragColor = vec4(totalDiffuse * stillA * (1.0 - stillF) + totalSpecular * stillM, stillA + stillF * (1.0 - stillA));`);
  };
  m.customProgramCacheKey = () => `still-${depth === undefined ? 'by-corner' : m.defines!.DEPTH}`;
  return m;
}
export function stillLook(m: THREE.MeshStandardMaterial, l: StillLook): void {
  const u = m.userData.still as { uClear: { value: number }; uWaves: { value: number } };
  m.color.set(l.colour); u.uClear.value = l.clear; u.uWaves.value = l.waves;
}
