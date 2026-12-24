// What lives under the water, drawn (Quality.seaLife, seaLifeCap, fish, seaAmbient, seaChase, plankton): the editor's
// Sea life areas (src/editor/modules/seaLife.tsx) and, everywhere else under the water, the ambient layer laid out by
// seeded rules round the camera (src/gen/place/seaAmbient.ts). The page's part is WebGL and a few uniforms: the models
// (src/render/seaLife/models.ts), the layouts and the choice of what is drawn at which detail (src/gen/place/seaLife.ts)
// are the place worker's.
// - Plants and rock formations: one instanced draw a kind a level of detail (11 kinds x 3 levels), each holding what
//   the worker chose for that level as the camera moved (asked when it has moved 2 m or turned 12 degrees, one ask at a
//   time): in range AND in a cone a little wider than the view, so nothing behind the camera is drawn. Eight numbers a
//   plant. In the vertex shader: its turn, size and stretch, the water's surge (a slow swing towards the shore and a
//   flutter, by how far each vertex is from the root and how deep the plant is), and its weight at its level by the
//   camera's distance now, so two levels cross over by a dithered fade; out of its band, collapsed to a point.
//   Formations' levels end by their size (a 15 m outcrop stays detailed further than a sponge), and their stone is
//   mottled in the fragment shader. In the fragment: the caustic web the terrain's bed has (the same noise, the same
//   clock), its colour times its plant's.
// - Fish: one instanced draw a species a level (near and far), the groups the worker chose (in range and in view), set
//   when the choice changes. Each fish swims in the vertex shader from the clock: its group's path round its point, its
//   place in the group, a little wander of its own, its body bending in its species' wave (a tuna's stiff body and fast
//   tail, a shark's slow sweep, a mudfish's wriggle); in a chase, the bait mills round its ball's axis, squeezes as a
//   predator comes and parts round its path, the predators on a rose through the ball. Their marks (a tuna's golden band,
//   a mackerel's bars, a marlin's stripes, a shark's ragged belly line and gill slits) in the fragment shader.
// - Plankton: plankton.ts.
// Nothing is drawn or asked with the camera out of the water (from above, gpuocean's surface covers what is under it;
// with the Water hidden in the editor it shows from above too); with no area and the ambient layer off nothing is made.
// Each kind has an eye in the editor and numbers of its own (src/render/water/seaParts.ts): the worker leaves a hidden
// kind out of what it sends, and one kind may be held alone for a close look (`hold`: the editor's Inspect).
import * as THREE from 'three';
import type { SeaKindRec, SeaLifeAmbientRec, SeaLifeRec } from '../../data/worldEdits';
import { memory } from '../../stream/memory';
import type { SharedUniforms } from '../materials';
import { place } from '../placeWorker';
import { fishPose, FORMATION_HEIGHT } from '../../gen/place/seaLayout';
import type { NearAns } from '../../gen/place/seaLife';
import { SEA_PART, seaShow } from '../water/seaParts';
import { BED_GLSL, bedLook, lifeEnd } from '../water/bedGlsl';
import type { SeaMesh, SeaModels } from './models';
import { Plankton } from './plankton';
import { FISH, FISH_FADE, FISH_INDEX, FISH_INST, FISH_LODS, FISH_NEAR_LEN, FORMATION_LODS, LIFE_HEAD, PLANTS, PLANT_FADE, PLANT_LODS, plantRoom, SEA_INST, SIZE_FADE, SIZE_LODS, SURGE } from './species';

export interface SeaLifeQuality { range: number; cap: number; fish: number; ambient: number; chase: number; plankton: number }

export interface SeaArea { id: string; box: [number, number, number, number, number]; plants: number; fish: number; water: number }

/** the caustic web and the noise it is made of (as the terrain's: src/render/terrain.ts) */
const CAUSTIC_GLSL = `
  uniform vec2 uCaust;
  float slHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float slNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(slHash(i), slHash(i + vec2(1,0)), u.x), mix(slHash(i + vec2(0,1)), slHash(i + vec2(1,1)), u.x), u.y); }
  float slCaustic(vec3 wp, vec3 n){
    // (too little of it to change a colour: the noise is not worked out)
    float k = uCaust.x * 2.5 * exp(-max(0.0, -wp.y) * 0.12) * clamp(n.y * 0.7 + 0.3, 0.0, 1.0);
    if (k < 0.001) return 1.0;
    vec2 cp = vec2(wp.x, -wp.z) * 0.45;
    float c1 = slNoise(cp + vec2(uCaust.y * 0.31, uCaust.y * 0.17)), c2 = slNoise(cp * 1.37 - vec2(uCaust.y * 0.23, -uCaust.y * 0.29));
    float web = pow(clamp(1.0 - abs(c1 - c2) * 5.0, 0.0, 1.0), 6.0);
    return 1.0 + web * k;
  }
  // a pixel's place in a dithered fade (interleaved gradient noise)
  float slDither(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
  // the light left at a depth under the surface (uWaterY): darker and less red the deeper, as the terrain's bed goes from
  // wet sand to dark silt (terrain.ts), so what lives on it is not lit brighter than it
  // (with step 2's bed, uBedLook, the water over a thing takes its light, over the bed as over what stands on it: the composite's
  // fromIn, gpuocean/composite.ts. Darkened here as well, every rock was a black shape, 23 Dec 2026)
  uniform float uWaterY;
  uniform float uBedLook;
  vec3 slDeep(vec3 wp){ if (uBedLook > 0.5) return vec3(1.0);
    float d = max(0.0, uWaterY - wp.y);
    return mix(1.0, 0.45, smoothstep(1.0, 14.0, d)) * mix(1.0, 0.8, smoothstep(10.0, 45.0, d)) * vec3(max(0.5, exp(-0.035 * d)), max(0.75, exp(-0.01 * d)), 1.0); }`;

export interface PlantUniforms { uSeaLod: { value: THREE.Vector4 }; uSurge: { value: THREE.Vector4 }; uCaust: { value: THREE.Vector2 }; uSeaT: { value: number }; uWaterY: { value: number } }

/** a plant's material: three's standard lighting on its vertices' colour times its plant's, its roughness and metalness
 *  its vertices'; `side`: two-sided for blades and sheets; `rock`: a rock formation's (its levels by its size, its
 *  stone mottled); `sizes`: a plant's levels by its own size as well (species.ts SIZE_LODS), and a loose rock's, whose level is
 *  said four higher in this material, so as not to be taken for a formation's */
export function plantMaterial(u: PlantUniforms, side: THREE.Side, rock = false, sizes = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side, roughness: 1, metalness: 0 });
  const [near, far] = SIZE_LODS[rock ? 1 : 0].map((v) => v.toFixed(2));
  m.defines = { SL_ROCK: rock ? 1 : 0, SL_SIZES: sizes ? 1 : 0 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSeaT: u.uSeaT, uSeaLod: u.uSeaLod, uSurge: u.uSurge, uCaust: u.uCaust, uWaterY: u.uWaterY, uBedLook: bedLook });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aSeaA; attribute vec4 aSeaB; attribute vec4 aExt;
        uniform float uSeaT; uniform vec4 uSeaLod; uniform vec4 uSurge;
        varying float vSeaW; varying float vSeaOdd; varying vec3 vSeaP; varying vec2 vSeaMat; varying float vSeaT2; varying vec3 vSeaL;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        { float c = aSeaB.w; vColor.rgb *= vec3(floor(c / 65536.0), mod(floor(c / 256.0), 256.0), mod(c, 256.0)) / 255.0; }`)
      .replace('#include <beginnormal_vertex>', `
        float slLod = floor(aSeaB.z), slPh = fract(aSeaB.z);
        // its height and turn (one number), its weight at its level by the camera's distance now (the worker chose it a
        // little while ago, with the fades), out to where it ends
        float slSize = floor(aSeaB.x) / 1000.0, slYaw = fract(aSeaB.x) * (6.2831853 / 0.999);
        float slD = distance(cameraPosition, aSeaA.xyz);
        #if SL_ROCK
          // (below 0: one level alone, whatever its size: SeaLife.hold)
          float slB1 = uSeaLod.x < 0.0 ? uSeaLod.x : max(uSeaLod.x, slSize * ${FORMATION_LODS[0].toFixed(2)}), slB2 = uSeaLod.y < 0.0 ? uSeaLod.y : max(uSeaLod.y, slSize * ${FORMATION_LODS[1].toFixed(2)});
        #else
          float slB1 = uSeaLod.x, slB2 = uSeaLod.y;
        #endif
        float slF1 = uSeaLod.w, slF2 = uSeaLod.w;
        #if SL_SIZES
          // (a small plant goes over to its lighter models nearer, where it is as big on the screen as a big one is when that does, and as much
          // quicker. Not one held alone)
          #if SL_ROCK
          if (slLod > 3.5)
          #endif
          {
            if (uSeaLod.z < 9e5) {
              slB1 = min(uSeaLod.x, slSize * ${near}); slB2 = min(uSeaLod.y, slSize * ${far});
              slF1 = min(uSeaLod.w, slB1 * ${SIZE_FADE.toFixed(4)}); slF2 = min(uSeaLod.w, slB2 * ${SIZE_FADE.toFixed(4)});
            }
            slLod = mod(slLod, 4.0);
          }
        #endif
        float slS1 = smoothstep(slB1 - slF1, slB1, slD), slS2 = smoothstep(slB2 - slF2, slB2, slD), slS3 = smoothstep(aSeaA.w - uSeaLod.w, aSeaA.w, slD);
        vSeaW = (slLod < 0.5 ? 1.0 - slS1 : slLod < 1.5 ? slS1 * (1.0 - slS2) : slS2) * (1.0 - slS3);
        vSeaOdd = mod(slLod, 2.0);
        vSeaMat = aExt.zw;
        vSeaT2 = aExt.y;
        #if !SL_ROCK
          // (thinned with distance, those left a little larger)
          slSize *= 1.0 + 0.25 * smoothstep(uSeaLod.x, uSeaLod.z, slD);
        #endif
        float slC = cos(slYaw), slSn = sin(slYaw);
        mat3 slRot = mat3(slC, 0.0, -slSn, 0.0, 1.0, 0.0, slSn, 0.0, slC);
        vec3 objectNormal = slRot * normal;
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position * vec3(slSize / sqrt(aSeaB.y), slSize * aSeaB.y, slSize / sqrt(aSeaB.y));
        transformed = slRot * transformed;
        #if !SL_ROCK
          // the surge: the water swinging to and from the shore near the bed, less the deeper (uSurge: the way, how far,
          // how fast), and a quicker flutter of each blade; the tips most, a little lower as they lean
          float slFlex = aExt.x, slAmp = uSurge.z * exp(-max(0.0, -aSeaA.y) * 0.09) * slFlex * slSize;
          float slT = uSeaT;
          vec2 slDir = uSurge.xy, slAcross = vec2(-slDir.y, slDir.x);
          float slSwing = sin(slT * uSurge.w + dot(aSeaA.xz, slDir) * 0.07 + slPh * 0.8);
          float slFlut = sin(slT * uSurge.w * 3.1 + aExt.y * 6.2832 + slPh * 6.2832);
          vec2 slOff = slDir * slAmp * slSwing + (slDir * 0.35 + slAcross * 0.25) * slAmp * slFlut * 0.35;
          transformed.xz += slOff;
          transformed.y -= 0.3 * length(slOff) * slFlex;
        #endif
        // (out of its band: nothing to draw)
        if (vSeaW <= 0.0) transformed = vec3(0.0);
        // (its own place, for the patterns drawn on it: small numbers, which a float holds exactly, unlike the city's
        // kilometres; offset by its phase so no two look alike)
        vSeaL = transformed + vec3(slPh * 37.0, 0.0, slPh * 53.0);
        transformed += aSeaA.xyz;
        vSeaP = transformed;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vSeaW; varying float vSeaOdd; varying vec3 vSeaP; varying vec2 vSeaMat; varying float vSeaT2; varying vec3 vSeaL;
        ${CAUSTIC_GLSL}
        #if SL_ROCK
          ${BED_GLSL}
          // a noise of three numbers, straight between its points: faces and edges, as a stone breaks. (Whole numbers hashed: so many cells out from
          // 0, slHash has few digits left, and it comes round again every 50)
          float slNoise3(vec3 p){
            const uvec3 K = uvec3(1664525u, 22695477u, 2891336453u);
            vec3 c = floor(p), f = p - c; uvec3 a = uvec3(ivec3(c)) * K, b = a + K;
            uvec4 e = uvec4(a.x ^ a.y, b.x ^ a.y, a.x ^ b.y, b.x ^ b.y), n = e ^ a.z, m = e ^ b.z;
            n = (n ^ (n >> 15u)) * 0x2c1b3c6du; m = (m ^ (m >> 15u)) * 0x2c1b3c6du;
            vec4 u = mix(vec4((n ^ (n >> 13u)) >> 8u), vec4((m ^ (m >> 13u)) >> 8u), f.z) / 16777216.0;
            vec2 v = mix(u.xy, u.zw, f.y);
            return mix(v.x, v.y, f.x);
          }
        #endif`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        { float n = slDither(); if ((vSeaOdd > 0.5 ? 1.0 - n : n) >= vSeaW) discard; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float slSand = 0.0;
        #if SL_ROCK
          float slRel = 0.0; // how high the stone's grain stands (m), for its bump below
          vec3 slNw = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz);
          vec3 slGx = dFdx(vSeaL), slGy = dFdy(vSeaL);
          if (vSeaMat.y > 0.5) {
            // the bed's sand drifted against the rock's foot (the terrain's bed: wet sand going to dark silt with depth,
            // terrain.ts), darker by the rock
            // (its outer edge ragged, a drift's: cut round by the noise, it does not end in a ring)
            // (and none of it where a rock is shown alone, SeaLife.hold: there is no bed there for it to lie on)
            if (uWaterY < -9e4) discard;
            float slEdge = 0.6 * slNoise(vSeaL.xz * 2.3) + 0.4 * slNoise(vSeaL.zx * 7.1 + 4.0);
            if (vSeaT2 > 0.34 + 0.62 * slEdge) discard;
            float slBd = max(0.0, uWaterY - vSeaP.y);
            diffuseColor.rgb = (uBedLook > 0.5 ? seaBedCol(slBd) : seaBedOld(slBd))
              * mix(0.62, 1.0, smoothstep(0.1, 0.6, vSeaT2)) * (0.9 + 0.2 * slNoise(vSeaL.xz * 1.7));
            slSand = 1.0;
          } else {
            // the stone mottled: grains and stains a few decimetres across, and darker pits
            vec3 q = vSeaL;
            float m1 = slNoise(q.xz * 1.3 + q.y * 0.9), m2 = slNoise(q.zx * 4.1 - q.y * 2.7 + 17.0);
            vec3 c = diffuseColor.rgb * (0.8 + 0.32 * m1) * (0.86 + 0.2 * m2) * (1.0 - 0.35 * smoothstep(0.82, 0.95, m2));
            // what grows on it: pink crusts of coralline algae on its sides, in patches; the turf of algae on its tops,
            // green-brown; sponges in spots (orange, ochre, dull purple)
            // (each worked out only where the face is turned so that it grows there)
            if (slNw.y < 0.85) {
              float crust = smoothstep(0.58, 0.72, slNoise(q.xz * 0.8 + q.y * 0.6 + 5.0) * 0.6 + slNoise(q.zx * 2.6 - q.y * 1.3) * 0.4) * (1.0 - smoothstep(0.5, 0.85, slNw.y));
              c = mix(c, vec3(0.42, 0.17, 0.2), crust * 0.85);
            }
            if (slNw.y > 0.45) {
              float turf = smoothstep(0.45, 0.8, slNw.y) * smoothstep(0.3, 0.55, slNoise(q.xz * 0.7 + 3.1));
              c = mix(c, vec3(0.12, 0.13, 0.045), turf * 0.8);
            }
            // (the sponges: a patch in some of the cells of a grid on the face, on its side's own plane, lobed at its rim and pitted: they
            // were flat round discs, 24 Dec 2026)
            vec3 an = abs(slNw);
            bool sy = an.y > max(an.x, an.z), sx = an.x > an.z;
            vec2 suv = (sy ? q.xz : sx ? q.zy : q.xy) * 1.6, scell = floor(suv);
            float sh = slHash(scell + 7.3);
            if (sh <= 0.13) {
              vec2 so = fract(suv) - vec2(0.25 + 0.5 * slHash(scell + 19.1), 0.25 + 0.5 * slHash(scell + 31.7));
              float sd = length(so), sr = 0.1 + 0.16 * slHash(scell + 3.7);
              // (how much of it a pixel spans, by the place's own derivatives: they may not be asked for in here)
              float sw = 1.6 * (abs(dot(so, sy ? slGx.xz : sx ? slGx.zy : slGx.xy)) + abs(dot(so, sy ? slGy.xz : sx ? slGy.zy : slGy.xy))) / max(sd, 1e-4);
              if (sd < 1.5 * sr) {
                float l1 = slNoise(suv * 8.0 + 11.0), l2 = slNoise(suv.yx * 21.0 + 3.0);
                sd += sr * (0.95 * l1 + 0.4 * l2 - 0.45);
                float spot = (1.0 - smoothstep(sr - max(1.5 * sw, 0.02), sr, sd)) * (1.0 - smoothstep(0.85, 1.0, slNw.y));
                float hue = fract(sh * 47.0);
                vec3 sc = hue < 0.4 ? vec3(0.4, 0.13, 0.035) : hue < 0.75 ? vec3(0.34, 0.23, 0.06) : vec3(0.16, 0.07, 0.15);
                // (thinner to its rim, so the stone shows; and its pores)
                sc *= (0.65 + 0.5 * l2) * (1.0 - 0.55 * smoothstep(0.62, 0.8, slNoise(suv * 47.0)) * (1.0 - smoothstep(0.01, 0.03, sw)));
                c = mix(c, sc, spot * mix(0.92, 0.6, smoothstep(0.4 * sr, sr, sd)));
              }
            }
            // its grain, up close: chips and small ledges a hand or two across and pits of a few centimetres, darker in the hollows. Without it the
            // faces of a big rock are smooth from two metres off, since its mesh has a side every 16 cm (23 Dec 2026). The mottling's two noises bend
            // the first of its two sizes and the first bends the second, or their points stood in rows; in the mean it is as bright as the stone
            // without it, and it is gone by 10 m, where a pit is five pixels wide
            float slNear = 1.0 - smoothstep(5.0, 10.0, length(vViewPosition));
            if (slNear > 0.0) {
              vec3 w = q + vec3(m1, 0.5 * m2, m2 - m1) * 0.14;
              float g1 = slNoise3(mat3(2.41, 0.87, -1.75, 0.0, 6.85, 0.63, 1.79, -1.17, 2.35) * w);
              float g2 = abs(2.0 * slNoise3(mat3(-5.64, -7.68, -6.72, 0.0, 13.02, -5.81, 8.26, -5.24, -4.59) * (w + g1 * vec3(0.25, 0.15, -0.2))) - 1.0);
              slRel = 0.055 * g1 + 0.02 * g2;
              c *= mix(1.0, mix(0.72, 1.32, smoothstep(0.01125, 0.05625, slRel)), slNear);
              slRel *= slNear;
            }
            diffuseColor.rgb = c;
          }
        #endif
        #if SL_ROCK
          // (the caustic web brightest where the rock faces up, as the sun's light comes down through the surface)
          diffuseColor.rgb *= slCaustic(vSeaP, slSand > 0.5 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, slNw.y * slNw.y * sign(slNw.y), 0.0)) * (slSand > 0.5 ? vec3(1.0) : slDeep(vSeaP));
        #else
          diffuseColor.rgb *= slCaustic(vSeaP, vec3(0.0, 1.0, 0.0)) * slDeep(vSeaP);
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #if SL_ROCK
          // the rock's grain in its light, up close (a bump from the noise, by the screen's derivatives; none from afar)
          if (vSeaMat.y < 0.5) {
            // (none where the face is seen edge-on: there the screen's derivatives blow up into bright streaks)
            float slBa = 0.07 * (1.0 - smoothstep(8.0, 28.0, length(vViewPosition))) * smoothstep(0.15, 0.4, abs(dot(normal, normalize(vViewPosition))));
            if (slBa > 0.0) {
              vec3 q = vSeaL;
              float bh = (slNoise(q.xz * 2.3 + q.y * 1.7) * 0.6 + slNoise(q.zx * 6.1 - q.y * 4.3 + 3.0) * 0.4 + slRel / 0.07) * slBa;
              vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), r1 = cross(dpy, normal), r2 = cross(normal, dpx);
              float det = dot(dpx, r1);
              vec3 g = sign(det) * (dFdx(bh) * r1 + dFdy(bh) * r2);
              // (and never tipped by more than about 35 degrees)
              normal = normalize(abs(det) * normal - g * min(1.0, 0.7 * abs(det) / max(length(g), 1e-6)));
            }
          }
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(0.05, vSeaMat.x);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = SL_ROCK > 0 ? 0.0 : vSeaMat.y;');
  };
  m.customProgramCacheKey = () => `sealife-plant-${side}-${rock ? 1 : 0}-${sizes ? 1 : 0}`;
  return m;
}

/** the fish's marks, by species (FISH's order), in linear colour: drawn on the body (not the fins or eyes) from where the
 *  pixel is along it (u) and round it (phi, 0 the back .. pi the belly) */
const MARKS_GLSL = `
  vec3 fishMarks(vec3 c, vec3 b, float sp) {
    float u = b.x, phi = b.y * 3.14159;
    if (b.z > 0.25) return c;
    int s = int(sp + 0.5);
    if (s == ${FISH_INDEX.sardinella} || s == ${FISH_INDEX.maderensis}) {
      // the sardines: the round sardinella's golden stripe along its middle and a dark spot at its gill cover's top; the
      // Madeiran's a faint stripe, a dark spot at its gill cover's back edge and one at its dorsal fin's front
      bool r = s == ${FISH_INDEX.sardinella};
      float stripe = (1.0 - smoothstep(0.035, 0.07, abs(phi - 1.32))) * smoothstep(0.14, 0.2, u) * (1.0 - smoothstep(0.7, 0.78, u));
      c = mix(c, vec3(0.62, 0.48, 0.16), stripe * (r ? 0.8 : 0.3));
      float spot = 1.0 - smoothstep(0.012, 0.02, length(vec2((u - (r ? 0.19 : 0.205)) * 1.6, (phi - (r ? 0.9 : 1.05)) * 0.12)));
      float dor = r ? 0.0 : 1.0 - smoothstep(0.012, 0.02, length(vec2((u - 0.37) * 1.4, phi * 0.12)));
      c = mix(c, vec3(0.03, 0.04, 0.05), max(spot, dor) * 0.85);
    } else if (s == ${FISH_INDEX.mackerel}) {
      // the chub mackerel's back: dark wavy bars, slanting, above the lateral line (the "tiger")
      float z = sin(u * 92.0 + 3.2 * sin(phi * 8.0 + u * 26.0));
      float on = smoothstep(0.1, 0.45, z) * (1.0 - smoothstep(0.95, 1.2, phi)) * smoothstep(0.06, 0.12, u) * (1.0 - smoothstep(0.76, 0.82, u));
      c = mix(c, c * vec3(0.12, 0.16, 0.16), on * 0.9);
    } else if (s == ${FISH_INDEX.tuna}) {
      // the yellowfin's golden band along its flank, the rows of pale spots and bars on its belly
      float band = (1.0 - smoothstep(0.05, 0.13, abs(phi - 1.18))) * smoothstep(0.06, 0.12, u) * (1.0 - smoothstep(0.55, 0.72, u));
      c = mix(c, vec3(0.78, 0.48, 0.03), band * 0.9);
      float spots = step(0.72, sin(u * 125.0)) * step(0.45, fract(phi * 5.0)) * smoothstep(1.85, 2.1, phi) * smoothstep(0.25, 0.3, u) * (1.0 - smoothstep(0.7, 0.75, u));
      c = mix(c, vec3(0.92, 0.94, 0.96), spots * 0.55);
    } else if (s == ${FISH_INDEX.mudfish}) {
      // the mudfish's marbling
      float m = slNoise(vec2(u * 26.0, phi * 4.0)) * 0.65 + slNoise(vec2(u * 61.0, phi * 9.0)) * 0.35;
      c *= mix(1.0, 0.42, smoothstep(0.45, 0.7, m) * (1.0 - smoothstep(1.9, 2.3, phi)));
    } else if (s == ${FISH_INDEX.white} || s == ${FISH_INDEX.hammerhead}) {
      // a shark: the grey back meets the white belly on a sharp, ragged line; five gill slits
      bool w = s == ${FISH_INDEX.white};
      float edge = (w ? 1.6 : 1.68) + 0.16 * (slNoise(vec2(u * 15.0, 1.3)) - 0.5) + 0.05 * sin(u * 37.0);
      float belly = smoothstep(edge - 0.03, edge + 0.03, phi);
      c = mix(w ? vec3(0.1, 0.123, 0.14) : vec3(0.15, 0.138, 0.098), w ? vec3(0.8, 0.83, 0.83) : vec3(0.77, 0.75, 0.7), belly);
      float g = step(0.165, u) * step(u, 0.255) * step(0.78, fract((u - 0.165) / 0.018)) * step(0.95, phi) * step(phi, 1.85);
      c *= 1.0 - 0.65 * g;
    } else if (s == ${FISH_INDEX.marlin}) {
      // the blue marlin's pale cobalt stripes down its flanks
      float bar = smoothstep(0.55, 0.85, sin(u * 6.2832 * 15.0)) * smoothstep(0.45, 0.7, phi) * (1.0 - smoothstep(1.65, 1.95, phi)) * smoothstep(0.14, 0.2, u) * (1.0 - smoothstep(0.72, 0.8, u));
      c = mix(c, vec3(0.18, 0.4, 0.82), bar * 0.8);
    }
    return c;
  }`;

/** a fish's material (near or far level): its swimming in the vertex shader from the clock */
export function fishMaterial(u: { uFishLod: { value: THREE.Vector4 }; uCaust: { value: THREE.Vector2 }; uSeaT: { value: number }; uSwim: { value: THREE.Vector4[] }; uWaterY: { value: number } }, far: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
  m.defines = { FISH_FAR: far ? 1 : 0, FISH_SPECIES: FISH.length };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSeaT: u.uSeaT, uFishLod: u.uFishLod, uCaust: u.uCaust, uSwim: u.uSwim, uWaterY: u.uWaterY, uBedLook: bedLook });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aFA; attribute vec4 aFB; attribute vec4 aFC; attribute vec4 aFD; attribute vec4 aExt; attribute vec2 aBody;
        uniform float uSeaT; uniform vec4 uFishLod; uniform vec4 uSwim[FISH_SPECIES];
        varying float vSeaW; varying vec3 vSeaP; varying vec2 vSeaMat; varying vec3 vBody; varying float vSp;
        // a group's path round its point, and its rate of change
        vec3 fPath(float a, vec3 c, float R, float bob, float ph) {
          return c + vec3(R * (cos(a) + 0.25 * cos(2.0 * a + ph)), bob * sin(1.3 * a + ph * 2.0), R * (0.75 * sin(a) + 0.25 * sin(2.0 * a + 1.7))); }
        vec3 fPathD(float a, float R, float bob, float ph) {
          return vec3(R * (-sin(a) - 0.5 * sin(2.0 * a + ph)), bob * 1.3 * cos(1.3 * a + ph * 2.0), R * (0.75 * cos(a) + 0.5 * cos(2.0 * a + 1.7))); }
        // a predator round its bait ball: a four-petalled rose through it, turned by rot, rising to it from below; and
        // its rate of change with the angle
        void fRose(float th, float rot, float A, float vA, out vec3 p, out vec3 d) {
          float c2 = cos(2.0 * th), s2 = sin(2.0 * th), r = A * c2, dr = -2.0 * A * s2, cr = cos(th + rot), sr = sin(th + rot);
          p = vec3(r * cr, -vA * c2 * c2, r * sr);
          d = vec3(dr * cr - r * sr, 2.0 * vA * sin(4.0 * th), dr * sr + r * cr); }`)
      .replace('#include <beginnormal_vertex>', `
        float fT = uSeaT, fR = max(aFA.w, 1.0), fOm = aFB.x, fLen = aFB.w;
        float fSpI = mod(aFD.w, 16.0), fRole = mod(floor(aFD.w / 16.0), 4.0), fNP = floor(aFD.w / 64.0);
        vec3 fPos = vec3(0.0), fFwd = vec3(1.0, 0.0, 0.0);
        float fBeatK = 1.0, fAmpK = 1.0;
        // first where it is roughly (its place on its group's path, or its ball's middle) and how far from there it can
        // be: none of the rest is worked out for a fish out of this level's band, or behind the camera
        float fA0 = fOm * fT + aFB.y + (fRole < 0.5 ? aFC.x / fR * sign(fOm) : 0.0);
        vec3 fAnchor = fPath(fA0, aFA.xyz, fR, fRole < 0.5 ? aFB.z : 0.25, aFB.y);
        float fMargin = fLen + (fRole < 0.5 ? abs(aFC.y) + abs(aFC.z) + 0.5 : fRole < 1.5 ? aFC.x + abs(aFC.y) + 0.15 * aFD.x : aFD.x + 1.0);
        float fD0 = distance(cameraPosition, fAnchor), fB1 = max(uFishLod.x, fLen * uFishLod.w);
        vec3 fCamFwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        #if FISH_FAR
          bool fCull = fD0 + fMargin < fB1 - uFishLod.z || fD0 - fMargin > uFishLod.y;
        #else
          bool fCull = fD0 - fMargin > fB1;
        #endif
        fCull = fCull || dot(fAnchor - cameraPosition, fCamFwd) < -fMargin;
        if (fCull) {
          fPos = fAnchor;
        } else if (fRole < 0.5) {
          // a shoal's or a lone fish: where it is on its group's path, earlier for those behind (x: m forward)
          float fA = fOm * fT + aFB.y + aFC.x / fR * sign(fOm);
          vec3 fP = fPath(fA, aFA.xyz, fR, aFB.z, aFB.y), fV = fPathD(fA, fR, aFB.z, aFB.y) * fOm;
          // (its heading: along the path, never steeper than it is level)
          float fH = length(fV.xz) + 0.001;
          fFwd = normalize(vec3(fV.x + 0.001, clamp(fV.y, -0.5 * fH, 0.5 * fH), fV.z));
          vec3 fS0 = normalize(cross(fFwd, vec3(0.0, 1.0, 0.0))), fU0 = cross(fS0, fFwd);
          // its own wander about its place, and its heading turned with it
          float fW1 = sin(fT * 0.71 + aFC.w), fW2 = sin(fT * 0.53 + aFC.w * 1.7);
          fPos = fP + fS0 * (aFC.z + 0.35 * fW1) + fU0 * (aFC.y + 0.15 * fW2);
          fFwd = normalize(fFwd + fS0 * 0.18 * cos(fT * 0.71 + aFC.w));
        } else {
          // a chase: the ball's middle on its slow path; the predators' rose (reach, turn rate, phase) round it
          float fA = fOm * fT + aFB.y, A = aFD.x, w = aFD.y, phi = aFD.z, vA = aFB.z;
          vec3 C = fPath(fA, aFA.xyz, fR, 0.25, aFB.y), CV = fPathD(fA, fR, 0.25, aFB.y) * fOm, rp, rd;
          if (fRole > 1.5) {
            float j = aFC.x, th = w * fT + phi + j * 1.9;
            fRose(th, phi * 1.7 + j * 0.8, A, vA, rp, rd);
            fPos = C + rp + vec3(0.0, aFC.y, 0.0);
            vec3 v = rd * w + CV;
            float h = length(v.xz) + 0.001;
            fFwd = normalize(vec3(v.x + 0.001, clamp(v.y, -0.6 * h, 0.6 * h), v.z));
            // (a hard beat through the ball, easing at the turns)
            fAmpK = 0.8 + 0.6 * smoothstep(0.4 * A * w, 1.6 * A * w, length(rd * w));
            fBeatK = 1.25;
          } else {
            // the bait: milling round the ball's axis; the ball squeezed as a predator comes, parted round its path
            float rh = aFC.x, th = aFC.z + 1.1 / max(rh, 0.35) * fT, rf = 0.2 * A, nearP = 0.0, flee = 0.0;
            vec3 off = vec3(cos(th) * rh, aFC.y, sin(th) * rh), fw = vec3(-sin(th), 0.0, cos(th)), push = vec3(0.0);
            for (int k = 0; k < 7; k++) {
              if (float(k) >= fNP) break;
              float pk = float(k);
              fRose(w * fT + phi + pk * 1.9, phi * 1.7 + pk * 0.8, A, vA, rp, rd);
              vec3 H = normalize(rd * w + CV + vec3(0.0, 1e-4, 0.0)), d = off - rp;
              nearP = max(nearP, 1.0 - smoothstep(rf, 3.5 * rf, length(rp)));
              float al = dot(d, H);
              vec3 pp = d - H * al;
              float pr = length(pp), wk = (1.0 - smoothstep(0.0, rf, pr)) * (1.0 - smoothstep(0.4 * rf, 2.0 * rf, abs(al - 0.3 * rf)));
              vec3 pn = pr > 1e-3 ? pp / pr : vec3(0.0, 1.0, 0.0);
              push += pn * wk * rf * 0.75;
              fw += (pn * 2.5 + H * 0.6) * wk;
              flee = max(flee, wk);
            }
            fPos = C + off * (1.0 - 0.28 * nearP) + push;
            fFwd = normalize(fw + vec3(0.0, 1e-4, 0.0));
            fAmpK = 1.0 + 0.8 * flee;
            fBeatK = 1.35;
          }
        }
        vec3 fSide = normalize(cross(fFwd, vec3(0.0, 1.0, 0.0)));
        vec3 fUp = cross(fSide, fFwd);
        // its level by its distance: the near one to at least so many of its own lengths
        float fD = distance(cameraPosition, fPos);
        float fS1 = smoothstep(fB1 - uFishLod.z, fB1, fD), fS2 = smoothstep(uFishLod.y - uFishLod.z, uFishLod.y, fD);
        #if FISH_FAR
          vSeaW = fS1 * (1.0 - fS2);
        #else
          vSeaW = 1.0 - fS1;
        #endif
        if (fCull) vSeaW = 0.0;
        vSeaMat = aExt.zw;
        vBody = vec3(aExt.x, aBody.x, aBody.y);
        vSp = fSpI;
        mat3 fRot = mat3(fFwd, fUp, fSide);
        vec3 objectNormal = fRot * normal;
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif`)
      .replace('#include <begin_vertex>', `
        // swimming: the body bent side to side in its species' wave running to the tail (uSwim: the wave's radians along
        // the body, the beat's rate), each fish its own phase and a little of its own rate
        vec4 fSw = uSwim[int(fSpI + 0.5)];
        float fBeat = sin(aExt.x * fSw.x - fT * fSw.y * fBeatK * (0.9 + 0.2 * fract(aFC.w * 1.7)) - aFC.w * 3.0);
        vec3 transformed = position;
        transformed.z += aExt.y * 0.2 * fAmpK * fBeat;
        transformed = fRot * (transformed * fLen) + fPos;
        if (vSeaW <= 0.0) transformed = fPos;
        vSeaP = transformed;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vSeaW; varying vec3 vSeaP; varying vec2 vSeaMat; varying vec3 vBody; varying float vSp;
        ${CAUSTIC_GLSL}
        ${MARKS_GLSL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        { float n = slDither(); if ((FISH_FAR > 0 ? 1.0 - n : n) >= vSeaW) discard; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = fishMarks(diffuseColor.rgb, vBody, vSp);
        diffuseColor.rgb *= slCaustic(vSeaP, vec3(0.0, 1.0, 0.0)) * slDeep(vSeaP);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(0.05, vSeaMat.x);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSeaMat.y;');
  };
  m.customProgramCacheKey = () => `sealife-fish-${far ? 1 : 0}`;
  return m;
}

/** a model's arrays as a geometry for instancing */
export function geometryOf(g: SeaMesh): THREE.InstancedBufferGeometry {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3, true));
  geo.setAttribute('color', new THREE.BufferAttribute(g.col, 3, true));
  geo.setAttribute('aExt', new THREE.BufferAttribute(g.ext, 4, true));
  if (g.body) geo.setAttribute('aBody', new THREE.BufferAttribute(g.body, 2, true));
  geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
  geo.instanceCount = 0;
  return geo;
}

/** a kind hidden this long (ms) gives its memory on the graphics chip back */
const FREE_AFTER = 4000;
/** a model's own bytes (its list of instances not counted) */
const bytesOf = (g: THREE.BufferGeometry): number => {
  let b = g.index ? g.index.array.byteLength : 0;
  for (const a of Object.values(g.attributes)) if (!(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) b += (a as THREE.BufferAttribute).array.byteLength;
  return b;
};

/** room for this many of a kind at a level, and of a species of fish, to begin with: a row that needs more is given twice as much. (Room for
 *  the most there may be was 6 MB of plants on Ultra, for the few hundred there are) */
const PLANT_ROOM = 128, FISH_ROOM = 64;
const dynamic = (n: number, stride: number) => new THREE.InstancedInterleavedBuffer(new Float32Array(n * stride), stride).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;

/** `most`: more than this it never holds */
interface PlantDraw { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; buf: THREE.InstancedInterleavedBuffer; most: number; tris: number }
/** a species' fish on one buffer: the near model draws the first of them (its geometry's own count), the far one all `n` */
interface FishDraw { meshes: THREE.Mesh[]; geos: THREE.InstancedBufferGeometry[]; buf: THREE.InstancedInterleavedBuffer; n: number; tris: number[] }
/** src/gen/place/seaLife.ts seaLifeSelect */
interface Answer { rows: Float32Array; no: number; fish: boolean; pending: boolean; ms: number; drawn: number; groups: number; chases: number; cells: [number, number, number, number] }

export class SeaLife {
  readonly group = new THREE.Group();
  private readonly u = {
    uSeaLod: { value: new THREE.Vector4() }, uFishLod: { value: new THREE.Vector4() },
    // (the surge comes in from the south-south-west, as the swell does on Accra's coast: towards -z, a little east)
    uSurge: { value: new THREE.Vector4(SURGE[0], SURGE[1], 0.09, 0.78) },
    uSeaT: { value: 0 },
    /** the surface of the water the camera is in (the sea's 0, or an inland body's level) */
    uWaterY: { value: 0 },
    // (each species' swimming: its body's wave, its beat, its cruising speed in lengths a second)
    uSwim: { value: FISH.map((f) => new THREE.Vector4(f.swim[0], f.swim[1], f.swim[2], 0)) },
  };
  private readonly caust: { value: THREE.Vector2 };
  private plants: PlantDraw[] = [];
  private fish: FishDraw[] = [];
  private plankton: Plankton | null = null;
  private made: Promise<void> | null = null;
  /** the models made and their programs used: answers may be put in */
  private ready = false;
  private areas: SeaArea[] = [];
  private asking = false;
  private readonly askedAt = new THREE.Vector3(1e9, 0, 0);
  private readonly askedFwd = new THREE.Vector3();
  private readonly askedUp = new THREE.Vector3();
  private askedFov = 0;
  private readonly fwd = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  /** the eye is over water it sees down through, the lowest bed that shows there and how high the water stands (three.js y) */
  private above = false;
  private floor = -1e9;
  private tide = 0;
  /** the last answer put in the buffers, by its number: what it has already the worker does not send again */
  private got = 0;
  private askedT = 0;
  private pending = false;
  private forceFish = true;
  private plantsOn = false;
  private fishOn = false;
  private bytes = 0;
  /** the ambient layer's density and chases now (Quality's times the editor's Sea life settings) */
  private amb = 0;
  private chases = 0;
  /** the draw range now (m): Quality's, or less where the water is too murky to see so far (water()) */
  private range: number;
  /** the water the camera is in (main.ts water()): its surface, inland or the sea */
  private wLevel = 0;
  private wInland = false;
  /** the look-dev seam's clock, held (null: the page's) */
  private held: number | null = null;
  /** the plants and fish drawn now, and the worker's last answer, for the readout */
  drawnPlants = 0;
  drawnFish = 0;
  askMs = 0;
  workerMs = 0;
  /** the page's time to put the last answer into the buffers (ms) */
  applyMs = 0;
  last: Omit<Answer, 'rows' | 'fish' | 'no'> | null = null;
  /** what of it is shown (src/render/water/seaParts.ts), as it was last read */
  private shownAt = -1;
  /** one plant, rock or fish on its own (the editor's Inspect): nothing else is drawn or asked */
  private one: { n: NearAns; lod: number; yaw: number } | null = null;
  /** the kinds (plants' index; a fish's 100 on) hidden long enough that their models and lists were taken off the
   *  graphics chip, and the bytes of each: three sends them again when the kind is next drawn */
  private readonly freed = new Map<number, number>();
  /** when to do so (ms, the frame's clock; 0: nothing to do, -1: FREE_AFTER from the next frame) */
  private freeAt = 0;
  private recs: readonly SeaLifeRec[] = [];
  /** the profiler's off (tools/editor/sealifeprof.mjs): nothing drawn or asked, as with the camera out of the water */
  suspended = false;

  constructor(private readonly scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, private readonly camera: THREE.PerspectiveCamera,
    _shared: SharedUniforms, caust: { value: THREE.Vector2 } | null, readonly q: SeaLifeQuality) {
    this.group.name = 'sea_life';
    this.group.matrixAutoUpdate = false;
    this.caust = caust ?? { value: new THREE.Vector2() };
    this.range = q.range;
    this.bands();
    this.amb = q.ambient;
    this.chases = q.chase;
    // (look-dev, dev builds only: a fish of a species, or a chase, pinned in front of the camera and held still for a
    // picture; tools/editor/sealifeshots.mjs)
    if (import.meta.env.DEV) (window as unknown as { __seaShow?: (sp: string) => Promise<unknown> }).__seaShow = (sp: string) => {
      const c = this.camera.position, f = this.camera.getWorldDirection(new THREE.Vector3()), k = sp.startsWith('chase') ? 30 : 10;
      return this.show(sp, [c.x + f.x * k, -(c.z + f.z * k)], sp === 'clear');
    };
  }

  /** the models (once), the meshes round them, their programs used before anything shows */
  private make(): Promise<void> {
    return (this.made ??= (async () => {
      const models = await place<SeaModels>({ type: 'sealifeModels' });
      const pu = { ...this.u, uCaust: this.caust };
      const front = plantMaterial(pu, THREE.FrontSide, false, true), double = plantMaterial(pu, THREE.DoubleSide, false, true), rock = plantMaterial(pu, THREE.FrontSide, true, true);
      const fishMats = [fishMaterial(pu, false), fishMaterial(pu, true)];
      let bytes = models.bytes;
      // the plants: a draw a kind a level
      models.plants.forEach((levels, k) => levels.forEach((g, lod) => {
        const most = plantRoom(this.q.cap, lod), buf = dynamic(Math.min(most, PLANT_ROOM), SEA_INST), geo = geometryOf(g);
        this.setPlantBuffer(geo, buf);
        // (blades, fronds, sheets and fans are seen from both sides; rocks, sponges and whips are closed. The loose rock is of the formations'
        // stone: what grows on it and its grain are that material's)
        const p = PLANTS[k], mesh = new THREE.Mesh(geo, p.formation || p.id === 'rock' ? rock : ['seagrass', 'sargassum', 'ulva', 'seafan', 'tapegrass'].includes(p.id) ? double : front);
        Object.assign(mesh, { frustumCulled: false, matrixAutoUpdate: false, visible: false, name: `sealife_${p.id}_${lod}` });
        // (no shadow received: nothing under the water casts one, and its lookups were a share of the plants' pixels)
        this.plants.push({ mesh, geo, buf, most, tris: g.tris });
        this.group.add(mesh);
        bytes += buf.array.byteLength;
      }));
      // the fish: a draw a species a level, on one buffer of its fish
      const fishCap = Math.max(1, this.q.fish);
      this.fish = models.fish.map((levels, f) => {
        const buf = dynamic(Math.min(fishCap, FISH_ROOM), FISH_INST);
        const geos = levels.map((g) => { const geo = geometryOf(g); this.setFishBuffer(geo, buf); return geo; });
        const meshes = geos.map((geo, lod) => {
          const mesh = new THREE.Mesh(geo, fishMats[lod]);
          Object.assign(mesh, { frustumCulled: false, matrixAutoUpdate: false, visible: false, name: `sealife_${FISH[f].id}_${lod}` });
          this.group.add(mesh);
          return mesh;
        });
        bytes += buf.array.byteLength;
        return { meshes, geos, buf, n: 0, tris: levels.map((g) => g.tris) };
      });
      if (this.q.plankton > 0) {
        this.plankton = new Plankton(this.q.plankton, this.u.uSeaT, this.u.uSurge);
        this.group.add(this.plankton.mesh);
        bytes += this.plankton.bytes;
      }
      this.bytes = bytes;
      memory.add('sealife', bytes);
      // (each program drawn once, with a plant or fish far out of sight, before the first one shows: its first use is
      // then not in flight)
      for (const p of this.plants) { (p.buf.array as Float32Array).set([0, -1e5, 0, 1, 10, 1, 0, 0]); p.geo.instanceCount = 1; p.mesh.visible = true; }
      for (const f of this.fish) { (f.buf.array as Float32Array).set([0, -1e5, 0, 1, 1, 0, 0, 0.01, 0, 0, 0, 0, 0, 0, 0, 0]); for (const g of f.geos) g.instanceCount = 1; }
      for (const f of this.fish) for (const m of f.meshes) m.visible = true;
      if (this.plankton) this.plankton.mesh.visible = true;
      this.scene.add(this.group);
      await this.renderer.compileAsync(this.group, this.camera, this.scene);
      await new Promise((res) => setTimeout(res, 300));
      for (const p of this.plants) { p.geo.instanceCount = 0; p.mesh.visible = false; }
      for (const f of this.fish) { for (const g of f.geos) g.instanceCount = 0; for (const m of f.meshes) m.visible = false; }
      if (this.plankton) this.plankton.mesh.visible = false;
      this.ready = true;
    })());
  }

  private setPlantBuffer(g: THREE.InstancedBufferGeometry, b: THREE.InstancedInterleavedBuffer): void {
    g.setAttribute('aSeaA', new THREE.InterleavedBufferAttribute(b, 4, 0));
    g.setAttribute('aSeaB', new THREE.InterleavedBufferAttribute(b, 4, 4));
  }
  private setFishBuffer(g: THREE.InstancedBufferGeometry, b: THREE.InstancedInterleavedBuffer): void {
    g.setAttribute('aFA', new THREE.InterleavedBufferAttribute(b, 4, 0));
    g.setAttribute('aFB', new THREE.InterleavedBufferAttribute(b, 4, 4));
    g.setAttribute('aFC', new THREE.InterleavedBufferAttribute(b, 4, 8));
    g.setAttribute('aFD', new THREE.InterleavedBufferAttribute(b, 4, 12));
  }

  /** `n` of a row's things of `stride` numbers, from `a` at `at`, put in its buffer: one with room for them (given back: `b`, or a new one,
   *  which `set` puts on the row's geometries, taken off the graphics chip first: three keeps a geometry's most instances, and its old
   *  buffer, until then) */
  private fill(b: THREE.InstancedInterleavedBuffer, a: Float32Array, at: number, n: number, stride: number, most: number, geos: THREE.InstancedBufferGeometry[], set: (g: THREE.InstancedBufferGeometry, b: THREE.InstancedInterleavedBuffer) => void): THREE.InstancedInterleavedBuffer {
    if (n > b.count) {
      const old = b;
      b = dynamic(Math.max(n, Math.min(most, THREE.MathUtils.ceilPowerOfTwo(n))), stride);
      for (const g of geos) { g.dispose(); set(g, b); }
      const more = b.array.byteLength - old.array.byteLength;
      this.bytes += more;
      memory.add('sealife', more);
    }
    if (n) {
      (b.array as Float32Array).set(a.subarray(at, at + n * stride));
      b.clearUpdateRanges();
      b.addUpdateRange(0, n * stride);
      b.needsUpdate = true;
    }
    return b;
  }
  /** a species' two draws shown or not: each when it has fish */
  private fishSeen(f: FishDraw, i: number): void { f.meshes.forEach((m, lod) => { m.visible = this.fishOn && f.geos[lod].instanceCount > 0 && this.fishShown(i); }); }

  /** the levels' bands for the draw range now */
  private bands(): void {
    const r = this.range;
    lifeEnd.value = r;
    this.u.uSeaLod.value.set(PLANT_LODS[0] * r, PLANT_LODS[1] * r, r, PLANT_FADE * r);
    this.u.uFishLod.value.set(FISH_LODS[0] * r, r * FISH_LODS[1], FISH_FADE * r, FISH_NEAR_LEN);
  }

  /** whether anything is to be drawn at all (areas, or the ambient layer) */
  private get any(): boolean { return this.areas.length > 0 || this.amb > 0; }

  /** whether a plant kind's or a fish's draws may show (its eye in the editor) */
  private plantShown(k: number): boolean { return ((seaShow.plants >>> k) & 1) === 1; }
  private fishShown(f: number): boolean { return ((seaShow.fish >>> f) & 1) === 1; }

  /** the parts shown changed: the kinds hidden stop being drawn now, those shown again are asked for (and the models
   *  are made if nothing of this was shown before) */
  private reshow(): void {
    this.shownAt = seaShow.version;
    if (!this.made && this.amb > 0 && (seaShow.plants || seaShow.fish || seaShow.specks)) void this.make();
    this.plants.forEach((p, i) => { p.mesh.visible = this.plantsOn && p.geo.instanceCount > 0 && this.plantShown(Math.floor(i / 3)); });
    this.fish.forEach((f, i) => this.fishSeen(f, i));
    if (this.plankton) this.plankton.mesh.visible = this.plantsOn && this.specksIn && seaShow.specks;
    this.askedAt.set(1e9, 0, 0);
    this.forceFish = true;
    for (const k of [...this.freed.keys()]) if (k < 100 ? this.plantShown(k) : this.fishShown(k - 100)) this.back(k);
    this.freeAt = -1;
  }

  /** a kind's geometries, and its bytes on the graphics chip */
  private kindGeos(k: number): THREE.InstancedBufferGeometry[] { return k < 100 ? this.plants.slice(k * 3, k * 3 + 3).map((p) => p.geo) : this.fish[k - 100]?.geos ?? []; }
  private kindBytes(k: number): number {
    let b = k < 100 ? this.plants.slice(k * 3, k * 3 + 3).reduce((a, p) => a + p.buf.array.byteLength, 0) : this.fish[k - 100].buf.array.byteLength;
    for (const g of this.kindGeos(k)) b += bytesOf(g);
    return b;
  }

  /** the kinds hidden for a while: their memory on the graphics chip given back (Kobina, 23 Dec 2026: a hidden kind held
   *  it). An eye shut and opened again, or a part inspected, costs nothing */
  private release(now: number): void {
    if (this.freeAt < 0 || seaShow.solo) { this.freeAt = now + FREE_AFTER; return; }
    if (now < this.freeAt) return;
    this.freeAt = 0;
    const drop = (k: number) => {
      if (this.freed.has(k)) return;
      const b = this.kindBytes(k);
      for (const g of this.kindGeos(k)) g.dispose();
      this.freed.set(k, b);
      this.bytes -= b;
      memory.remove('sealife', b);
    };
    PLANTS.forEach((_, k) => { if (!this.plantShown(k)) drop(k); });
    FISH.forEach((_, f) => { if (!this.fishShown(f)) drop(100 + f); });
  }

  /** a kind about to be drawn again */
  private back(k: number): void {
    const b = this.freed.get(k);
    if (b === undefined) return;
    this.freed.delete(k);
    this.bytes += b;
    memory.add('sealife', b);
  }

  /** the editor's settings for the ambient layer (world.json `sealifeAmbient`): off, its density and chases against
   *  Quality's */
  async setAmbient(rec: SeaLifeAmbientRec | undefined): Promise<void> {
    this.amb = rec?.off ? 0 : this.q.ambient * Math.max(0, rec?.density ?? 1);
    this.chases = Math.round(this.q.chase * Math.max(0, rec?.chases ?? 1));
    if (this.amb > 0 && (seaShow.plants || seaShow.fish || seaShow.specks)) await this.make();
    this.askedAt.set(1e9, 0, 0);
    this.forceFish = true;
  }

  /** the areas to draw (laid out in the place worker; a newer list replaces one on its way) */
  private setting = 0;
  async set(recs: readonly SeaLifeRec[]): Promise<void> {
    const mine = ++this.setting;
    this.recs = recs;
    const shown = recs.filter((r) => !r.hidden);
    if (!shown.length && !this.made) { this.areas = []; return; }
    await this.make();
    const r = await place<{ areas: SeaArea[] }>({ type: 'sealifeSet', recs: shown, fishCap: this.q.fish });
    if (mine !== this.setting) return;
    this.areas = r.areas;
    // (asked again where the camera is now: the plants and fish changed)
    this.askedAt.set(1e9, 0, 0);
    this.forceFish = true;
  }

  /** each kind's own numbers (world.json `seaParts.kinds`, by its part's id): the worker lays everything out again with
   *  them */
  async setKinds(kinds: Record<string, SeaKindRec>): Promise<void> {
    const plants: Record<number, SeaKindRec> = {}, fish: Record<number, SeaKindRec> = {};
    for (const [id, r] of Object.entries(kinds)) {
      const p = SEA_PART.get(id);
      if (p?.plant !== undefined) plants[p.plant] = r;
      else if (p?.fish !== undefined) fish[p.fish] = r;
    }
    await place({ type: 'sealifeKinds', plants, fish });
    if (this.areas.length) await this.set(this.recs);
    this.askedAt.set(1e9, 0, 0);
    this.forceFish = true;
  }

  private setFishOn(on: boolean): void {
    if (on === this.fishOn) return;
    this.fishOn = on;
    this.fish.forEach((f, i) => this.fishSeen(f, i));
  }

  private setPlantsOn(on: boolean): void {
    if (on === this.plantsOn) return;
    this.plantsOn = on;
    if (!on) for (const p of this.plants) p.mesh.visible = false;
    else this.plants.forEach((p, i) => { p.mesh.visible = p.geo.instanceCount > 0 && this.plantShown(Math.floor(i / 3)); });
    if (this.plankton) this.plankton.mesh.visible = on && this.specksIn && seaShow.specks;
  }

  /** the plankton, only to an eye in the water itself */
  private specksIn = false;
  private setSpecks(on: boolean): void {
    if (on === this.specksIn) return;
    this.specksIn = on;
    if (this.plankton) this.plankton.mesh.visible = on && this.plantsOn && seaShow.specks;
  }

  /** the camera's distance (m) to the nearest area's box (its plants' tops; above the water, from the camera's height) */
  private nearest(c: THREE.Vector3): number {
    let best = Infinity;
    for (const a of this.areas) {
      const b = a.box, dx = Math.max(b[0] - c.x, 0, c.x - b[2]), dz = Math.max(b[1] - c.z, 0, c.z - b[3]), dy = Math.max(0, c.y - Math.max(0, b[4]));
      best = Math.min(best, Math.hypot(dx, dy, dz));
    }
    return best;
  }

  /** a frame: in range of something or not (the draws on or off), and the worker asked again when the camera has moved
   *  or turned. `inWater`: the camera is in the water (or at its surface). `through`: it is over water that is seen through
   *  (the sea's new look, Quality.surf): the bed's grass, rocks and fish are drawn there too, as far as they are in reach;
   *  with neither nothing of this is drawn or asked, the surface covers it. (They were off over the water with the new look
   *  too, and all one saw down there was bare sand: Kobina, 24 Dec 2026, "0 translucency from above".) `vel`: the camera's
   *  velocity (m/s), for the ambient layer's prefetch. With `through`, `floor`: the lowest bed that shows through still water at 0 m (the sea's
   *  `bedCull`), and `tide`: how high the sea stands (m); what lives on or over a lower bed is not laid out, sent or drawn (`floor` not given:
   *  all of it is) */
  update(c: THREE.Vector3, now: number, inWater: boolean, vel: THREE.Vector3, through = false, floor = -1e9, tide = 0): void {
    if (this.one) { this.u.uSeaT.value = now / 1000; return; }
    if (this.shownAt !== seaShow.version) this.reshow();
    if (this.freeAt !== 0 && this.ready) this.release(now);
    // (with the sea's Water hidden nothing covers it from above)
    if (!seaShow.water && c.y < this.q.range) inWater = true;
    this.setSpecks(inWater);
    const above = !inWater && through;
    if (above && c.y < 0.85 * this.range) inWater = true;
    // (into the water or out of it: more of it shows, or less, at once)
    if (above !== this.above) { this.above = above; this.askedAt.set(1e9, 0, 0); }
    this.floor = floor + tide;
    this.tide = tide;
    if (!inWater || !this.ready || !this.any || this.suspended) { this.setPlantsOn(false); this.setFishOn(false); return; }
    const near = this.amb > 0 || this.nearest(c) < this.range;
    this.setFishOn(near);
    this.setPlantsOn(near);
    if (!near) return;
    this.u.uSeaT.value = this.held ?? now / 1000;
    if (this.asking || !(seaShow.plants || seaShow.fish)) return;
    this.camera.getWorldDirection(this.fwd);
    this.up.setFromMatrixColumn(this.camera.matrixWorld, 1).normalize();
    // (turned: either way it looks or over on its side, whichever is more. From over the water what shows of the bed goes by the eye's height)
    const moved = c.distanceToSquared(this.askedAt), turned = Math.min(this.fwd.dot(this.askedFwd), this.up.dot(this.askedUp));
    if (moved < 1 && turned > 0.978 && !this.pending && !(above && Math.abs(c.y - this.askedAt.y) > 0.5) && Math.abs(this.camera.fov - this.askedFov) < 2
      && !(now - this.askedT > 1000 && (moved > 0.09 || turned < 0.9986))) return;
    this.ask(c, vel);
  }

  private ask(c: THREE.Vector3, vel: THREE.Vector3): void {
    this.asking = true;
    this.askedAt.copy(c);
    this.askedFwd.copy(this.fwd);
    this.askedUp.copy(this.up);
    this.askedFov = this.camera.fov;
    this.askedT = performance.now();
    // (the view's cone: half its diagonal and a margin for turning while the answer comes; and its four sides, with the same margin)
    const cam = this.camera, tall = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), wide = tall * cam.aspect, half = Math.atan(tall * Math.hypot(1, cam.aspect)) + 0.35;
    const aw = Math.min(Math.PI / 2, Math.atan(wide) + 0.35), av = Math.min(Math.PI / 2, Math.atan(tall) + 0.35);
    const a = Math.min(half, Math.PI * 0.75), force = this.forceFish;
    this.forceFish = false;
    const t0 = performance.now();
    void place<Answer>({ type: 'sealifeSelect', cam: [c.x, c.y, c.z], fwd: [this.fwd.x, this.fwd.y, this.fwd.z], vel: [vel.x, vel.y, vel.z], cone: [Math.cos(a), Math.sin(a)],
      up: [this.up.x, this.up.y, this.up.z], sides: [Math.sin(aw), Math.cos(aw), Math.sin(av), Math.cos(av)], have: this.got, ...(this.above ? { floor: this.floor } : {}),
      range: this.range, cap: this.q.cap, fishCap: this.q.fish, amb: this.amb, chases: this.chases, force, water: this.above ? [this.tide, 0] : [this.wLevel, this.wInland ? 1 : 0],
      plants: seaShow.plants, fish: seaShow.fish, hunts: seaShow.hunts, shoals: seaShow.shoals }).then((r) => {
      // (one is being inspected: its numbers are in the buffers)
      if (this.one) return;
      const t1 = performance.now();
      this.askMs = t1 - t0;
      this.workerMs = r.ms;
      this.pending = r.pending;
      // (its numbers, one after another: how many of each kind at each level, -1 as they were; of each species, and of it for the near model;
      // then themselves)
      const rows = r.rows, N = this.plants.length, F = this.fish.length;
      let at = LIFE_HEAD, n = 0;
      this.plants.forEach((p, i) => {
        const sent = rows[i];
        if (sent >= 0) {
          p.buf = this.fill(p.buf, rows, at, sent, SEA_INST, p.most, [p.geo], this.setPlantBuffer);
          at += sent * SEA_INST;
          p.geo.instanceCount = sent;
          p.mesh.visible = this.plantsOn && sent > 0 && this.plantShown(Math.floor(i / 3));
        }
        n += p.geo.instanceCount;
      });
      this.drawnPlants = n;
      if (r.fish) {
        this.drawnFish = 0;
        this.fish.forEach((d, f) => {
          d.n = rows[N + f];
          d.buf = this.fill(d.buf, rows, at, d.n, FISH_INST, Math.max(1, this.q.fish), d.geos, this.setFishBuffer);
          at += d.n * FISH_INST;
          d.geos[0].instanceCount = rows[N + F + f];
          d.geos[1].instanceCount = d.n;
          this.fishSeen(d, f);
          this.drawnFish += d.n;
        });
      }
      this.got = r.no;
      const { rows: _r, fish: _f, no: _n, ...rest } = r;
      this.last = rest;
      this.applyMs = performance.now() - t1;
    }).catch(() => { this.forceFish = true; }).finally(() => { this.asking = false; });
  }

  /** a frame under the water (main.ts, where the sea's view from inside is set): the surface's height over the camera,
   *  the water's turbidity, for the plankton */
  water(level: number, p: { uwTurbidity: number; chlorophyll: number; uwFog: number }, inland: boolean): void {
    this.wLevel = level;
    this.wInland = inland;
    if (!this.plantsOn) return;
    this.u.uWaterY.value = level;
    // (nothing is drawn further than the water lets it be seen: where a hundredth of its light is left, by the water's
    // green extinction as the composite takes it, gpuocean's waterSigma; the Quality range the most)
    const t = Math.min(1, Math.max(0, p.uwTurbidity)), sg = (0.04 + 0.004 * p.chlorophyll) * (1 + 3.5 * t) * Math.max(0.05, p.uwFog);
    // (with its haze hidden, as far as the Quality range)
    this.setRange(seaShow.haze || inland ? Math.max(20, Math.min(this.q.range, 4.6 / sg)) : this.q.range);
    if (!this.plankton) return;
    const perPx = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / Math.max(1, this.renderer.domElement.height);
    // (inspected alone they are drawn four times as big: at their own size, a pixel or two, there is nothing to look at)
    // (none in the waves' own height, with the sea's new look: the waterline shows both sides at once, and specks hung in the air)
    this.plankton.set(level - (bedLook.value > 0.5 && !inland ? 0.8 : 0), t, seaShow.solo && !seaShow.haze ? perPx * 4 : perPx);
  }

  /** the draw range now (m): the levels' bands with it, and the worker asked again when it moved by more than a metre */
  private setRange(r: number): void {
    if (Math.abs(r - this.range) < 1) return;
    this.range = r;
    this.bands();
    this.askedAt.set(1e9, 0, 0);
  }

  /** the areas laid out now (for the editor's readout) */
  areaStats(id: string): SeaArea | undefined { return this.areas.find((a) => a.id === id); }

  /** look-dev: a pose beside a fish of `species` (or the predator of a chase), the clock held so it stays there; pinned
   *  in front of the camera by the worker first. `clear`: the pins taken away, the clock let go */
  async show(species: string, at: [number, number], clear = false): Promise<{ cam: number[]; look: number[] } | null> {
    if (clear) { this.held = null; await place({ type: 'sealifeShow', clear: true }); this.forceFish = true; return null; }
    const chase = species === 'chase' || species.startsWith('chase:');
    const pred = chase ? FISH_INDEX[species.split(':')[1] ?? 'white'] : -1;
    const a = await place<Float32Array | null>({ type: 'sealifeShow', at, water: [this.wLevel, this.wInland ? 1 : 0], ...(chase ? { pred, bait: FISH_INDEX.sardinella } : { sp: FISH_INDEX[species], count: FISH[FISH_INDEX[species]]?.habit === 'shoal' ? 40 : 1 }) });
    if (!a) return null;
    this.forceFish = true;
    this.askedAt.set(1e9, 0, 0);
    // (held where it shows best: a predator a little before it reaches the ball; any other now)
    let t = performance.now() / 1000;
    if (chase) {
      const w = a[13], phi = a[14];
      // (th = w t + phi; the ball is crossed where cos 2th = 0, at th = pi/4: hold it a little before)
      const k = Math.ceil((w * t + phi - Math.PI / 4) / (Math.PI / 2));
      t = (k * (Math.PI / 2) + Math.PI / 4 - 0.07 - phi) / w;
    }
    this.held = t;
    this.u.uSeaT.value = t;
    const len = a[7], pose = fishPose(a, t), f = pose.fwd;
    // (a chase: looked at from beside the predator's way through the ball, the ball in the middle)
    const ang = a[4] * t + a[5], R = Math.max(a[3], 1);
    const p = chase ? [a[0] + R * (Math.cos(ang) + 0.25 * Math.cos(2 * ang + a[5])), a[1] + 0.25 * Math.sin(1.3 * ang + a[5] * 2), a[2] + R * (0.75 * Math.sin(ang) + 0.25 * Math.sin(2 * ang + 1.7))] : pose.p;
    // (beside it, a little behind; a hammerhead and the catfish from above and ahead, to see the head; never above the
    // water)
    const [sd, up, fw] = chase ? [9 / len, 1.5 / len, 0] : ({ hammerhead: [0.7, 1.2, 1.3], catfish: [1.0, 0.9, 0.7], mudfish: [1.1, 0.8, 0.4] } as Record<string, number[]>)[species] ?? [2.6, 0.25, -0.65];
    const side = [-f[2], 0, f[0]], sl = Math.hypot(side[0], side[2]) || 1, k = Math.max((FISH[FISH_INDEX[species]]?.water === 1 ? 0.75 : 1.1) / Math.hypot(sd, up, fw), len);
    const cam = [p[0] + (side[0] / sl) * sd * k + f[0] * fw * k, Math.min(this.wLevel - 0.4, p[1] + up * k), p[2] + (side[2] / sl) * sd * k + f[2] * fw * k];
    return { cam, look: [p[0] + f[0] * len * 0.15, p[1], p[2] + f[2] * len * 0.15] };
  }

  // ---- the editor's Inspect: the nearest of some kinds, and one of them held alone

  /** the nearest to the camera of the kinds asked for (bits), wherever it is; null: nowhere */
  async nearestOf(want: { plants: number; fish: number; hunts: boolean; shoals: boolean }): Promise<NearAns | null> {
    await this.make();
    const c = this.camera.position;
    return place<NearAns | null>({ type: 'sealifeNearest', cam: [c.x, c.y, c.z], ...want, amb: Math.max(this.amb, this.q.ambient), chases: Math.max(1, this.chases), fishCap: this.q.fish });
  }

  /** how many levels of detail a kind is drawn at */
  levels(n: NearAns): number { return n.plant >= 0 ? 3 : 2; }

  /** one of them drawn alone at level `lod`, in the light just under the surface (null: everything as it was). A fish
   *  stays where it is, swimming on the spot; the camera goes round it */
  hold(n: NearAns | null, lod = 0): void {
    if (this.one) {
      const w = this.one.n;
      if (w.plant >= 0) { const p = this.plants[w.plant * 3 + this.one.lod]; p.geo.instanceCount = 0; p.mesh.visible = false; }
      else { const f = this.fish[w.fish]; f.n = 0; for (const g of f.geos) g.instanceCount = 0; for (const m of f.meshes) m.visible = false; }
    }
    if (!n) {
      if (!this.one) return;
      this.one = null;
      this.bands();
      this.u.uWaterY.value = this.wLevel;
      this.reshow();
      return;
    }
    for (const p of this.plants) p.mesh.visible = false;
    for (const f of this.fish) for (const m of f.meshes) m.visible = false;
    if (this.plankton) this.plankton.mesh.visible = false;
    this.one = { n, lod, yaw: 0 };
    this.back(n.plant >= 0 ? n.plant : 100 + n.fish);
    // (out of the water's light: its own colours, as they are set)
    this.u.uWaterY.value = -1e5;
    const put = (b: THREE.InstancedInterleavedBuffer, a: Float32Array, k: number) => {
      (b.array as Float32Array).set(a);
      b.clearUpdateRanges(); b.addUpdateRange(0, k); b.needsUpdate = true;
    };
    // (its level alone, at any distance: the bands' ends before the camera or far behind it)
    if (n.plant >= 0) {
      const p = this.plants[n.plant * 3 + lod], a = n.inst.slice();
      a[6] = lod + (a[6] % 1);
      put(p.buf, a, SEA_INST);
      p.geo.instanceCount = 1;
      p.mesh.visible = true;
      this.u.uSeaLod.value.set(lod > 0 ? -1 : 1e5, lod > 1 ? -1 : 1e5, 1e6, 0.5);
    } else {
      const f = this.fish[n.fish], a = n.inst.slice();
      // (a shoal's fish by itself: on its path, all but still, nothing of its group's or a chase's in it)
      a[4] = 1e-4; a[6] = 0; a[8] = a[9] = a[10] = 0; a[12] = a[13] = a[14] = 0; a[15] = n.fish;
      n.inst.set(a);
      put(f.buf, a, FISH_INST);
      f.n = 1;
      for (const g of f.geos) g.instanceCount = 1;
      f.meshes.forEach((m, i) => { m.visible = i === lod; });
      this.u.uFishLod.value.set(lod > 0 ? -1 : 1e5, 1e6, 0.5, 0);
    }
  }

  /** where the one held is now (three.js) and how big it is: its middle, for the camera to go round */
  heldAt(out: THREE.Vector3): number {
    const n = this.one?.n;
    if (!n) return 0;
    if (n.plant >= 0) {
      const p = PLANTS[n.plant], tall = p.formation ? (FORMATION_HEIGHT[p.id] ?? 0.4) : 1;
      out.set(n.at[0], n.at[1] + n.size * tall * 0.5, n.at[2]);
      return n.size;
    }
    this.whereIs(n, out);
    return n.inst[7] * 0.75;
  }

  /** where the fish `nearestOf` gave is now (the first of a group: it swims) */
  whereIs(n: NearAns, out: THREE.Vector3): THREE.Vector3 { const q = fishPose(n.inst, this.u.uSeaT.value).p; return out.set(q[0], q[1], q[2]); }
  /** the yaw of a camera that sees it from the side, its head a little towards it */
  sideOf(n: NearAns): number { const f = fishPose(n.inst, this.u.uSeaT.value).fwd; return Math.atan2(-f[2], f[0]) + 0.35; }

  private probe: { mesh: THREE.Mesh; caster: THREE.Raycaster; hits: THREE.Intersection[]; a: THREE.Vector3; b: THREE.Vector3 } | null = null;
  /** the plant, rock or fish drawn now that a ray meets first (the editor's click): the plants and rocks by their own
   *  faces as they stand (three's ray test, over the few whose ball the ray enters; their sway left out), a fish as a
   *  rod along it. A plant's blades are thin: and sway: with none of them met, the plant whose stem the ray passes by */
  pick(ray: THREE.Ray): { plant: number; fish: number; distance: number } | null {
    const T = (this.probe ??= { mesh: new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), caster: new THREE.Raycaster(), hits: [], a: new THREE.Vector3(), b: new THREE.Vector3() });
    const o = ray.origin, d = ray.direction, m = T.mesh;
    T.caster.ray.copy(ray);
    let at = Infinity, plant = -1, fish = -1, by = Infinity, byPlant = -1;
    this.plants.forEach((p, i) => {
      if (!p.mesh.visible) return;
      const k = Math.floor(i / 3), kind = PLANTS[k], tall = kind.formation ? (FORMATION_HEIGHT[kind.id] ?? 0.4) : 1, a = p.buf.array as Float32Array;
      for (let n = 0, j = 0; n < p.geo.instanceCount; n++, j += SEA_INST) {
        const s = Math.floor(a[j + 4]) / 1000, r = s * 0.75, y = a[j + 1] + s * tall * 0.5;
        const t = (a[j] - o.x) * d.x + (y - o.y) * d.y + (a[j + 2] - o.z) * d.z;
        if (t < -r || t - r >= at) continue;
        const x1 = o.x + d.x * t - a[j], y1 = o.y + d.y * t - y, z1 = o.z + d.z * t - a[j + 2], off = x1 * x1 + y1 * y1 + z1 * z1;
        if (off > r * r) continue;
        const st = a[j + 5], w = s / Math.sqrt(st);
        m.geometry = p.geo;
        m.matrixWorld.makeRotationY((a[j + 4] % 1) * ((2 * Math.PI) / 0.999)).scale(T.a.set(w, s * st, w)).setPosition(a[j], a[j + 1], a[j + 2]);
        T.hits.length = 0;
        m.raycast(T.caster, T.hits);
        for (const h of T.hits) if (h.distance < at) { at = h.distance; plant = k; }
        if (kind.formation || t <= r || t >= by) continue;
        T.a.set(a[j], a[j + 1], a[j + 2]); T.b.set(a[j], a[j + 1] + s * 0.8, a[j + 2]);
        if (ray.distanceSqToSegment(T.a, T.b) < (0.14 * s + 0.004 * t) ** 2) { by = t; byPlant = k; }
      }
    });
    if (by < at) { at = by; plant = byPlant; }
    this.fish.forEach((f, i) => {
      if (!f.n || !f.meshes.some((q) => q.visible)) return;
      const a = f.buf.array as Float32Array;
      for (let n = 0; n < f.n; n++) {
        const one = a.subarray(n * FISH_INST, (n + 1) * FISH_INST), q = fishPose(one, this.u.uSeaT.value), L = one[7] * 0.4;
        T.a.set(q.p[0] - q.fwd[0] * L, q.p[1] - q.fwd[1] * L, q.p[2] - q.fwd[2] * L);
        T.b.set(q.p[0] + q.fwd[0] * L, q.p[1] + q.fwd[1] * L, q.p[2] + q.fwd[2] * L);
        const t = (q.p[0] - o.x) * d.x + (q.p[1] - o.y) * d.y + (q.p[2] - o.z) * d.z;
        if (t <= 0 || t >= at || ray.distanceSqToSegment(T.a, T.b) > (one[7] * 0.14 + 0.004 * t) ** 2) continue;
        at = t; fish = i; plant = -1;
      }
    });
    return at < Infinity ? { plant, fish, distance: at } : null;
  }

  /** how many hunts are drawn now */
  get hunts(): number { return this.last?.chases ?? 0; }

  /** what is drawn now of some kinds (bits), and with `specks` the plankton: how many, their draws, triangles and bytes
   *  (the editor's What is here, while it is open) */
  partCounts(plants: number, fish: number, specks: boolean): { n: number; draws: number; tris: number; bytes: number; kinds: [string, number][] } {
    const o = { n: 0, draws: 0, tris: 0, bytes: 0, kinds: [] as [string, number][] };
    PLANTS.forEach((kind, k) => {
      if (!((plants >>> k) & 1)) return;
      let n = 0;
      if (this.plants.length && !this.freed.has(k)) o.bytes += this.kindBytes(k);
      for (let lod = 0; lod < 3; lod++) {
        const p = this.plants[k * 3 + lod];
        if (!p) continue;
        if (!p.mesh.visible || !p.geo.instanceCount) continue;
        n += p.geo.instanceCount; o.draws++; o.tris += p.tris * p.geo.instanceCount;
      }
      if (n) o.kinds.push([kind.name, n]);
      o.n += n;
    });
    FISH.forEach((kind, k) => {
      const f = this.fish[k];
      if (!((fish >>> k) & 1) || !f) return;
      if (!this.freed.has(100 + k)) o.bytes += this.kindBytes(100 + k);
      let n = 0;
      f.meshes.forEach((m, lod) => { if (m.visible && f.n) { n = f.n; o.draws++; o.tris += f.tris[lod] * f.geos[lod].instanceCount; } });
      if (n) o.kinds.push([kind.name, n]);
      o.n += n;
    });
    if (specks && this.plankton) {
      o.bytes += this.plankton.bytes;
      if (this.plankton.mesh.visible) { o.n += this.plankton.n; o.draws++; o.tris += 2 * this.plankton.n; }
    }
    return o;
  }

  /** draws and triangles now (each draw's instances times its model's), for the readout and the profiler */
  counts(): { draws: number; tris: number } {
    let draws = 0, tris = 0;
    for (const p of this.plants) if (p.mesh.visible && p.geo.instanceCount > 0) { draws++; tris += p.tris * p.geo.instanceCount; }
    this.fish.forEach((f) => f.meshes.forEach((m, lod) => { if (m.visible && f.n > 0) { draws++; tris += f.tris[lod] * f.geos[lod].instanceCount; } }));
    if (this.plankton?.mesh.visible) { draws++; tris += 2 * this.plankton.n; }
    return { draws, tris };
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const p of this.plants) p.geo.dispose();
    for (const f of this.fish) for (const g of f.geos) g.dispose();
    this.plankton?.dispose();
    memory.remove('sealife', this.bytes);
  }
}
