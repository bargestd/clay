// Where the water meets the land: what the water's shader, the ground's and the rocks' must agree on. The water's edge
// is not a line ruled where a flat sheet cuts the ground: small waves run up the bank and back (`lapDepth`: the water
// is only there where it is deeper than this, so its edge moves in and out), leaving the ground and the rocks dark and
// glossy a hand's breadth above it; and round a fall's foot the whole surface surges (`heave`: the water's vertices
// rise and fall with it, so there the edge climbs the banks and the rocks).
import * as THREE from 'three';

export const SHORE_GLSL = /* glsl */ `
  // how deep the water must be to be there now (m, about 0 to 0.04): three small waves along the shore
  float lapDepth(vec2 p, float t) {
    return 0.02 + 0.011 * sin(p.x * 2.3 + p.y * 1.1 + t * 2.1) + 0.007 * sin(p.y * 3.9 - p.x * 1.7 - t * 2.9) + 0.004 * sin(p.x * 7.1 - p.y * 5.3 + t * 4.3);
  }
  // the surge round a fall's foot (-1.6 to 1.6; the caller's amplitude in metres): slow swells a few metres long
  float heave(vec2 p, float t) {
    return sin(p.x * 0.9 + t * 1.7) * sin(p.y * 0.8 - t * 1.3) + 0.6 * sin(p.x * 1.9 - p.y * 1.4 + t * 2.6);
  }
`;

/** a rock standing in water (an instance's `aWaterY`: the level, -1e4 for none): wet, dark and glossy from the
 *  water's moving edge to a hand's breadth above it. Chained after the material's other patches (which give vTriPos) */
export function wetLine(mat: THREE.MeshStandardMaterial, uTime: THREE.IUniform): THREE.MeshStandardMaterial {
  const before = mat.onBeforeCompile.bind(mat), key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    before(sh, r);
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aWaterY; varying float vWaterY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n        vWaterY = aWaterY;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; varying float vWaterY;${SHORE_GLSL}\nfloat wetBand;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          // (wettest at the edge, drying upward; the splash line uneven)
          float edge = vWaterY - lapDepth(vTriPos.xz, uTime);
          wetBand = smoothstep(edge + 0.1 + 0.05 * sin(vTriPos.x * 9.0 + vTriPos.z * 7.0), edge + 0.012, vTriPos.y);
          diffuseColor.rgb *= 1.0 - 0.5 * wetBand;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n        roughnessFactor = mix(roughnessFactor, 0.14, wetBand);');
  };
  mat.customProgramCacheKey = () => `${key()}-wetline`;
  return mat;
}
