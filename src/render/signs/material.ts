// The road signs' one material (src/render/signs/signs.ts): the printed face from its inks' distance layers, its
// retroreflective sheeting (src/render/retro.ts), what the years do to it (grime run down by the rain, dust thrown up from
// the road, rust weeping from the bolts, film faded, scuffed and peeled off its plate), and its metal: galvanised or
// banded posts, dull aluminium backs, the rusting angle iron round a street's name, the concrete at the foot.
//
// Each sign wears by its own age and seed (the instance's), its scan read once across the whole sign from a place of its
// own, 2.6 m of it on a plate at most 3 m wide and 5.2 on the overhead board's 5: nothing repeats on a sign, and no two
// signs show the same stain. What lies on the film dims what it sends back twice (in and out), so streaks a day's light
// hardly shows stand dark in a car's lamps.
//
// Cost (perf-gate): one program; a face's pixel reads its layer once or twice and the wear's two layers once each.
import * as THREE from 'three';
import { STREETLIGHT_GLSL, streetLightUniforms, wetPatch, type SharedUniforms } from '../materials';
import { rainThing, rainWet } from '../rainWet';
import { RETRO_PARS, SHEETING, retroPatch } from '../retro';

/** the faces' and the wear's arrays */
export const signU = { uSignBoard: { value: null as THREE.Texture | null }, uSignName: { value: null as THREE.Texture | null }, uSignFixed: { value: null as THREE.Texture | null },
  uSignWear: { value: null as THREE.Texture | null } };

const V3 = (c: number[]) => `vec3(${c.map((x) => x.toFixed(4)).join(', ')})`;
/** the films' colours, linear, new (the plates' ground by GROUND's order; the inks) */
const FILM = { blue: [0.006, 0.072, 0.27], green: [0.004, 0.17, 0.078], red: [0.46, 0.008, 0.012], white: [0.8, 0.8, 0.77], yellow: [0.8, 0.43, 0.018], black: [0.012, 0.012, 0.013] };

export function signMaterial(shared: SharedUniforms, retro: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, signU, { uNight: shared.uNight }, streetLightUniforms(shared));
    wetPatch(sh, shared);
    if (rainWet() > 0) rainThing(sh as unknown as Parameters<typeof rainThing>[0]);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec4 aFace;      // u, v, the part (0 galvanised, 1 printed, 2 a plate's back, 3 concrete, 4 angle iron, 5 a fixing), how much of the layer's height is drawn
        attribute vec4 aPlate;     // a printed face: its uv's size (m), its bolts' columns either side of the middle, their rows in from top and bottom
        attribute vec4 aSign;      // the layer (-1 none), ground colour + 4 x the kind of layer, seed, age
        varying vec2 vSUv; varying vec3 vSO, vSW;
        flat varying vec4 vSP, vSS; flat varying vec3 vSG, vSK;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vSUv = aFace.xy; vSO = position; vSP = aPlate;
        float sKind = floor(aSign.y * 0.25 + 0.01), sGr = aSign.y - 4.0 * sKind;
        vSS = vec4(aSign.x, sKind, aSign.zw);
        vSK = vec3(aFace.zw, aFace.w < 0.99 ? 5.2 : 2.6);
        vSG = sGr < 0.5 ? ${V3(FILM.blue)} : sGr < 1.5 ? ${V3(FILM.green)} : sGr < 2.5 ? ${V3(FILM.red)} : ${V3(FILM.white)};
        vSW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform highp sampler2DArray uSignBoard, uSignName, uSignFixed;
        uniform sampler2DArray uSignWear;
        uniform float uNight;
        varying vec2 vSUv; varying vec3 vSO, vSW;
        flat varying vec4 vSP, vSS; flat varying vec3 vSG, vSK;
        ${STREETLIGHT_GLSL}
        // a face's inks at uv (red, white, yellow, black): near, their edges from the distance, as sharp as the screen; where
        // the layer is finer than the pixels, how much of each the pixel holds (wasm/accra-signs face.rs)
        #define SIGN_INKS(T) { vec2 z = vec2(textureSize(T, 0).xy); float px = sqrt(length(dx * z) * length(dy * z)) + 1e-4; float far = smoothstep(1.0, 2.0, px); \\
          if (far < 1.0) i = clamp((textureLod(T, vec3(uv, L), 0.0) - 0.5) * (8.0 / max(px, 0.02)) + 0.5, 0.0, 1.0); \\
          if (far > 0.0) i = mix(i, textureGrad(T, vec3(uv, L), dx, dy), far); }
        float sgH(float x) { return fract(sin(x * 91.17) * 43758.5453); }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float sRough = 0.5, sMetal = 0.0;
        int sPart = int(vSK.x + 0.5);
        bool sPrinted = sPart == 1;
        {
          float seed = vSS.z, age = vSS.w;
          vec2 uv = vec2(vSUv.x, vSUv.y * vSK.y), dx = dFdx(uv), dy = dFdy(uv);
          vec2 p = vSUv * vSP.xy;                                        // metres right and down from the plate's top left
          vec2 q = sPrinted ? p : vec2(vSO.x + 0.7 * vSO.z, 4.0 - vSO.y);
          q = q / (sPrinted ? vSK.z : 3.1) + vec2(sgH(seed), sgH(seed + 0.37));
          if (sgH(seed + 0.71) > 0.5) q.x = -q.x;
          vec4 g = texture(uSignWear, vec3(q, 0.0)), k = texture(uSignWear, vec3(q * (sPrinted ? 1.0 : 1.7), 1.0));
          const vec3 SOOT = vec3(0.045, 0.039, 0.032), EARTH = vec3(0.27, 0.145, 0.08), RUST = vec3(0.17, 0.055, 0.016);
          vec3 c;
          if (sPrinted) {
            float L = vSS.x; vec4 i = vec4(0.0);
            if (L > -0.5) { if (vSS.y < 0.5) SIGN_INKS(uSignBoard) else if (vSS.y < 1.5) SIGN_INKS(uSignName) else SIGN_INKS(uSignFixed) }
            c = mix(vSG, ${V3(FILM.red)}, i.r); c = mix(c, ${V3(FILM.white)}, i.g); c = mix(c, ${V3(FILM.yellow)}, i.b); c = mix(c, ${V3(FILM.black)}, i.a);
            // the sun's bleaching: paler and greyer, red the most
            float old = smoothstep(0.3, 1.0, age) * (0.75 + 0.5 * g.a), lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
            c = mix(c, vec3(lum * 0.6 + 0.07) * vec3(1.0, 0.98, 0.95) + c * 0.55, 0.32 * old);
            // (a coloured film lets the light through twice: white against blue sends back some ten to one, against green six)
            vec3 film = pow(max(c - 0.014, 0.0) * 1.22, vec3(1.5));
            // prismatic film close to: its sealed cells, a lattice of 4 mm lines
            float mpp = max(length(dFdx(p)), length(dFdy(p))), cell = 1.0 - smoothstep(0.0006, 0.0018, mpp);
            if (cell > 0.0) {
              vec2 h = p / 0.0042, a = abs(fract(vec2(h.x + h.y * 0.577, h.x - h.y * 0.577)) - 0.5);
              float ln = smoothstep(0.42, 0.49, max(a.x, a.y)) * cell;
              c *= 1.0 - 0.13 * ln; film *= 1.0 - 0.6 * ln;
            }
            // what lies on it: a veil of dust; grime the rain has run down it, thicker the older; clean runs' dark edges;
            // the road's earth thrown up its lower part
            float veil = 0.02 + 0.13 * age;
            float grime = smoothstep(1.02 - 0.55 * age, 1.32 - 0.5 * age, g.r * 0.75 + g.a * 0.5) * (0.25 + 0.6 * age);
            float runs = smoothstep(0.42, 0.92, g.g) * smoothstep(0.12, 0.6, age) * 0.62;
            float splash = smoothstep(0.45, 1.05, vSUv.y + 0.25 * g.r - 0.1) * age * 0.5;
            // rust from the bolts: a halo, and a weep down from each, wandering with the grain of the runs
            float ax = abs(p.x - 0.5 * vSP.x + (g.r - 0.5) * 0.02), weep = 0.0;
            ax = vSP.z > 0.0 ? abs(ax - vSP.z) : ax;
            for (int r = 0; r < 3; r++) {
              if (r == 2 && vSP.x < 2.0) break;
              float dy2 = p.y - (r == 0 ? vSP.w : r == 1 ? vSP.y - vSP.w : 0.5 * vSP.y), wd = 0.011 + 0.03 * max(dy2, 0.0), ln = (0.05 + 0.42 * age * sgH(seed + float(r) + (p.x > 0.5 * vSP.x ? 0.5 : 0.0)));
              weep = max(weep, exp(-ax * ax / (wd * wd)) * (dy2 > 0.0 ? exp(-dy2 / ln) : exp(-dy2 * dy2 / 4e-4)));
            }
            weep *= smoothstep(0.25, 0.75, age) * (0.55 + 0.6 * g.r);
            // a flat plate with corners rusts and wears in from its edge
            float ed = vSS.y < 1.5 ? min(min(p.x, vSP.x - p.x), min(p.y, vSP.y - p.y)) : 1.0;
            float rim = (1.0 - smoothstep(0.0, 0.012 + 0.05 * age * g.r, ed)) * smoothstep(0.35, 0.9, age);
            // the film gone: scuffed through, or peeled off the plate in patches
            float bare = smoothstep(0.0, 0.03, g.a * 0.55 + g.b * 0.35 + g.r * 0.35 - mix(1.32, 0.86, smoothstep(0.55, 1.0, age)));
            float scuff = smoothstep(0.35, 0.95, g.b) * (0.1 + 0.5 * age);
            c = mix(c, vec3(0.31, 0.31, 0.3) * (0.7 + 0.6 * k.b), bare);
            c = mix(c, c * 0.6 + vec3(0.13), scuff * 0.6);
            c = mix(c, EARTH * 0.8 + 0.03, veil * 0.7);
            c = mix(c, SOOT, clamp(grime + runs * 0.8, 0.0, 0.9));
            c = mix(c, EARTH, clamp(splash, 0.0, 0.8));
            c = mix(c, RUST, clamp(max(weep, rim * 0.85), 0.0, 0.92));
            float clear = (1.0 - veil * 0.8) * (1.0 - clamp(grime + runs, 0.0, 0.95)) * (1.0 - splash) * (1.0 - scuff * 0.5) * (1.0 - clamp(max(weep, rim), 0.0, 1.0));
            rtFilm = film * mix(clear, clear * clear, 0.6) * (1.0 - bare) * (1.0 - 0.3 * uWet);
            sRough = mix(0.75, 0.34, clear * (1.0 - bare));
          } else {
            float foot = exp(-max(vSO.y, 0.0) * 2.6);
            if (sPart == 3) { c = vec3(0.3, 0.285, 0.26) * (0.55 + 0.75 * g.r + 0.2 * k.b); c = mix(c, EARTH, 0.35 + 0.3 * g.a); sRough = 0.95; }
            else if (sPart == 2) { c = vec3(0.47, 0.47, 0.46) * (0.75 + 0.5 * k.b); c = mix(c, SOOT * 2.0, smoothstep(0.5, 1.1, g.r + 0.4 * g.g) * age * 0.7); sRough = 0.55; sMetal = 0.12; }
            else {
              // zinc: grey and spangled, dulled, rust coming through where it is thin, at the foot first
              c = vec3(0.43, 0.445, 0.455) * (0.55 + 0.9 * k.b); sRough = 0.52; sMetal = 0.25;
              bool angle = sPart == 4;
              if (angle) { c = vec3(0.5, 0.49, 0.46); sMetal = 0.0; sRough = 0.6; }
              // (boards' posts banded black and white, one in three)
              bool band = sPart == 0 && vSS.y < 0.5 && vSK.y > 0.99 && sgH(seed + 0.9) < 0.34 && vSO.y < 2.1;
              if (band) {
                float b = step(0.5, fract(vSO.y / 0.84)), chip = smoothstep(0.62, 0.7, g.r * 0.7 + g.b * 0.6);
                c = mix(mix(vec3(0.02), vec3(0.62, 0.61, 0.57), b), c, chip); sMetal *= chip;
              }
              float rust = smoothstep(1.18 - 0.62 * age, 1.45 - 0.62 * age, g.a * 0.45 + g.r * 0.45 + (angle ? 0.62 : sPart == 5 ? 0.42 : 0.55 * foot));
              c = mix(c, RUST * (0.7 + 0.9 * g.r), rust); sMetal *= 1.0 - rust; sRough = mix(sRough, 0.9, rust);
              c = mix(c, SOOT * 1.6, smoothstep(0.5, 1.0, g.g) * age * 0.4);
            }
            // the road's dust, thick at the foot
            c = mix(c, EARTH, clamp(foot * (0.25 + 0.5 * age) * (0.6 + 0.7 * g.r) + 0.06 * age, 0.0, 0.8));
          }
          diffuseColor.rgb = c;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vSW)) * 0.6 + rtFilm * uNight * (0.03 + 0.5 * dot(streetLight(vSW), vec3(0.3333)));`);
    if (retro) retroPatch(sh, SHEETING);
    else sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${RETRO_PARS}`);
  };
  m.customProgramCacheKey = () => `roadsigns2-${retro}-${rainWet()}`;
  return m;
}
