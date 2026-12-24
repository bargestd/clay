// The sea's gpuocean parameters (host.ts runs them; inland.ts and the editor start looks from them), apart from the
// renderer so that what only needs the numbers does not bring the renderer with it.
import type { OceanParams } from './vendor/types';

/**
 * gpuocean's panel parameters at their defaults (src/ui.js SPEC), except where Accra's sea differs from its scene:
 * - waveDir: the swell runs in from the south-west;
 * - wavelength 22 (10), amplitude 0.3 (0.2), layers 8 (5): gpuocean's camera sat a few metres above a cove, this one
 *   flies; a longer sea keeps its waves and whitecaps readable from a few hundred metres up (10 m waves are under a
 *   pixel from there, and the whitecaps stopped at a line 1 km out);
 * - cloudCover 0: the sky above this sea is the game's, which the reflections take (vendor ocean.wgsl accraSky); a
 *   deck of gpuocean's own would not be the one overhead, and its march is most of the shader's cost;
 * - sCaustics and uwCaustics 0 (1, 1.2): no net of light on the bed, from above or from under the water (Kobina, 22 Dec
 *   2026: "our current water has caustics at the shore. which does't make sens"). At 0 the shaders do not fetch it. The
 *   sliders stay in the Sea's and each water body's Properties. The new look (Quality.surf) has it back: SEA_NET.
 */
export const OCEAN_PARAMS: OceanParams = {
  quality: 'high',
  skyTurbidity: 2.6, rayleigh: 1.1, intensity: 1,
  cloudCover: 0, cloudAltitude: 1800, cloudThickness: 700, cloudDensity: 0.04, cloudScale: 1400, cloudSoftness: 0.2, cloudDetail: 0.6,
  cloudAnvil: 0.2, cloudAbsorption: 0.15, cloudAmbient: 1, cloudWindSpeed: 7, cloudWindDir: 0, cloudShear: 0.25, cloudShadow: 0.7,
  edgeOffset: 0,
  windSpeed: 1, wavelength: 22, amplitude: 0.3, choppiness: 1.5, layers: 8, spread: 40, waveDir: -70, dispersion: 1, lean: 0.5,
  ripple: 0.2, rippleScale: 0.5, rippleAniso: 0.8, rippleBias: 0.8,
  sCaustics: 0, sChlorophyll: 1, sTurbidity: 0.12, sss: 1.5, depth: 8,
  uwTurbidity: 0.35, uwFog: 1, uwCaustics: 0, godRays: 1, distortionStrength: 1, distortionScale: 1, particleDensity: 0.35, rippleStrength: 0.6, waterlineThickness: 0.3,
  chlorophyll: 0.4,
  plate: 'sparse', foam: 0.6, foamLife: 4, shoreWidth: 1, lapOvershoot: 0.6, noiseScale: 1, noiseSpeed: 1, laceLow: 0.12, laceHigh: 0.35,
  crestStart: 0.72, crestFull: 0.97, opacity: 1, crestScale: 1, surgeRate: 1, contactWidth: 0.5, streaks: 0.5, persistence: 1,
  pause: false, wireframe: false,
};

/** the net of light with the new look (Quality.surf from 2): gpuocean's own strengths again (Kobina, 23 Dec 2026: "I no more see caustics"), on the open
 *  water's bed and all that stands in it, and none where the waves break and the wash runs (composite.ts, surfGlsl.ts SEA_LIGHT) */
export const SEA_NET = { sCaustics: 1, uwCaustics: 1.2 } as const;
