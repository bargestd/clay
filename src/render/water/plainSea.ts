// The plain sea of Low and Medium (Quality.ocean 0), and what is drawn on the others until theirs is there: one sheet
// that follows the camera, the city's haze on it (out of src/main.ts as it was, 23 Dec 2026, so the sea's own test page
// draws the same one: src/playground/surf.ts). It has no waves, foam or reflections of its own to show or hide.
import * as THREE from 'three';
import { HAZE_FOG, HAZE_PARS, type SharedUniforms } from '../materials';
import { HULL_GLSL, type HullUniforms } from './hullGlsl';
import { PLAIN_LIFT, PLAIN_SURF_COLOUR, PLAIN_SURF_NORMAL, PLAIN_SURF_PARS, PLAIN_SURF_ROUGH, PLAIN_SURF_SUN, type PlainSurf } from './plainSurf';

/** `surf` (Quality.surf 1): with the waves, the bed's colour and the wash (plainSurf.ts); null: the flat sheet as it was.
 *  `hulls` (Quality.hulls): the boats near the camera, which it is not drawn in */
export function plainSea(shared: SharedUniforms, curve: { value: number }, order: number, surf: PlainSurf | null = null, hulls: HullUniforms | null = null): THREE.Mesh {
  const seaGeo = new THREE.PlaneGeometry(180000, 180000, 144, 144);
  seaGeo.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(seaGeo);
  plainSeaMaterial(sea, shared, curve, surf, hulls);
  sea.frustumCulled = false;
  sea.matrixAutoUpdate = false;
  sea.renderOrder = order;        // after the terrain: mostly hidden below it, so depth-rejected before shading
  return sea;
}
/** what it is drawn with, again when the waves come to a sheet that is there already (src/main.ts, while the city loads) */
export function plainSeaMaterial(sea: THREE.Mesh, shared: SharedUniforms, curve: { value: number }, surf: PlainSurf | null, hulls: HullUniforms | null): void {
  const m = new THREE.MeshStandardMaterial({ color: 0x1d5566, roughness: 0.12, metalness: 0.0, envMapIntensity: 0.9 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHaze = shared.uHaze;
    sh.uniforms.uCurv = curve;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHazeW;\nuniform float uCurv;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        { vec2 d = vHazeW.xz - cameraPosition.xz; transformed.y -= uCurv * dot(d, d); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vHazeW;\n${HAZE_PARS}`)
      .replace('#include <fog_fragment>', HAZE_FOG);
    if (hulls) {
      Object.assign(sh.uniforms, hulls);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HULL_GLSL}`)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uHullN > 0.5 && inHull(vHazeW)) discard;');
    }
    if (!surf) return;
    Object.assign(sh.uniforms, surf.uniforms);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${PLAIN_SURF_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${PLAIN_SURF_COLOUR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${PLAIN_SURF_ROUGH}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${PLAIN_SURF_NORMAL}`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n${PLAIN_SURF_SUN}`);
  };
  if (surf) {
    // (its shallows are clear: what is under them shows through, and nothing it hides is kept out of the depth buffer)
    m.transparent = true; m.depthWrite = false;
    // (it marks where it is drawn: the boats' wakes lie on it and nowhere else, wakeRibbon.ts)
    m.stencilWrite = true; m.stencilRef = m.stencilWriteMask = 0x20; m.stencilZPass = THREE.ReplaceStencilOp;
    sea.position.y = PLAIN_LIFT;
  }
  if (surf || hulls) m.customProgramCacheKey = () => `plain-sea-${surf ? 1 : 0}${hulls ? 1 : 0}`;
  (sea.material as THREE.Material).dispose();
  sea.material = m;
}
/** where it lies for a camera at (x, z): moved by whole cells, so its corners do not swim */
export function placePlainSea(sea: THREE.Mesh, x: number, z: number): void {
  sea.position.set(Math.round(x / 1250) * 1250, sea.position.y, Math.round(z / 1250) * 1250);
  sea.updateMatrix();
}
/** the weather on it (Quality.surf: Low's and Medium's share of it, two numbers of the material and nothing drawn more).
 *  The light on it is the sun's and the sky's, which the weather dims by itself; rain and an overcast sky break up what it
 *  mirrors: a wide dull sheen in place of a clear reflection. `sun` how much of the sun gets through, `rain` 0 to 1 */
export function plainSeaWeather(sea: THREE.Mesh, sun: number, rain: number): void {
  const m = sea.material as THREE.MeshStandardMaterial, dull = Math.min(1, (1 - sun) * 0.35 + rain * 0.65);
  m.roughness = 0.12 + 0.3 * dull;
  m.envMapIntensity = 0.9 - 0.25 * dull;
}
