// The program that draws concrete with a look of its own (Quality.concrete): the bridges' decks, piers, caps, walls and
// parapets on High and Ultra, each bridge as old as it is (src/bridges/build.ts puts its concrete in a mesh of its own,
// `roads_conc_<i>_<j>`, with its look in every vertex). Lit as the roads are (three's standard lighting with the
// city's haze, rain and street light), its colour, roughness, occlusion and normal from src/surface/glsl.ts.
//
// Vertex format: position, colour (the part's tint: the bridge builder's CONCRETE is 1), aSurfA/B/C (the look, twelve
// bytes, src/surface/look.ts packConcrete), aSurfH (metres over the ground under it, metres under its face's top). The
// faces are flat-shaded; their places on the face are laid by the worker (aSurfU, metres): upright faces along them and
// up, tops and soffits the world's turned to their strip's direction (a deck's or a cap's way).
import * as THREE from 'three';
import { ANTI_TILE_GLSL } from '../render/antiTile';
import { FADE_GLSL, fadeUniform } from '../render/fade';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms, wetPatch } from '../render/materials';
import { NOISE_CELLS } from '../render/wearNoise';
import type { RoadUniforms } from '../render/roadMaterial';
import { CONC_GLSL } from './glsl';
import { concUniforms } from './library';

/** `u`: the roads' uniforms (their floating origin and their noise texture are this program's too) */
export function createConcreteMaterial(u: RoadUniforms, shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.86, metalness: 0 });
  m.customProgramCacheKey = () => 'surface-concrete';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, concUniforms, { uOrigin: u.uOrigin, uWearNoise: u.uWearNoise, uFade: fadeUniform, uNight: shared.uNight, uHaze: shared.uHaze },
      streetLightUniforms(shared));
    wetPatch(sh, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec4 aSurfA; attribute vec4 aSurfB; attribute vec4 aSurfC; attribute vec2 aSurfH; attribute vec2 aSurfU;
        flat varying vec4 vSA; flat varying vec4 vSB; flat varying vec4 vSC; varying vec2 vSH; varying vec2 vSU;
        varying vec3 vRel;
        uniform vec3 uOrigin;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vSA = aSurfA; vSB = aSurfB; vSC = aSurfC; vSH = aSurfH * 0.01; vSU = aSurfU;      // (centimetres; metres)
        vRel = (modelMatrix * vec4(transformed, 1.0)).xyz - uOrigin;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform mediump sampler2DArray uCA; uniform mediump sampler2DArray uCN; uniform mediump sampler2DArray uCO;
        uniform vec4 uCMean[5];
        uniform sampler2D uWearNoise;
        uniform vec3 uOrigin;
        uniform float uNight;
        ${HAZE_PARS}
        flat varying vec4 vSA; flat varying vec4 vSB; flat varying vec4 vSC; varying vec2 vSH; varying vec2 vSU;
        varying vec3 vRel;
        float sAO = 1.0;
        vec4 nz4(vec2 p, int salt){ return textureLod(uWearNoise, (p + vec2(float(salt) * 7.31, float(salt) * 3.17)) * ${(1 / NOISE_CELLS).toFixed(6)}, 0.0); }
        ${ANTI_TILE_GLSL}
        ${FADE_GLSL}
        ${CONC_GLSL}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 nWf = inverseTransformDirection(normal, viewMatrix);
          bool cUp = nWf.y > 0.7, cDown = nWf.y < -0.7;
          // (a face's place on itself is the mesh's, laid in the worker: src/gen/roads.ts ConcSolid. The flat normal wavers
          // a little from pixel to pixel, and a direction from it times the origin's kilometres scattered the scan. Up is
          // the world's on an upright face; a top's or soffit's axes, for its relief, from how its metres run on the screen)
          vec3 q1 = dFdx(vRel), q2 = dFdy(vRel); vec2 s1 = dFdx(vSU), s2 = dFdy(vSU);
          vec3 cU, cV; vec2 pR, pO;
          if (!cUp && !cDown) {
            vec2 nh = normalize(nWf.xz + vec2(1e-5, 0.0)); cU = vec3(nh.y, 0.0, -nh.x); cV = vec3(0.0, 1.0, 0.0);
            pR = vec2(vSU.x, vRel.y); pO = vec2(0.0, uOrigin.y);
          } else {
            float sd = sign(s1.x * s2.y - s1.y * s2.x);
            cU = normalize((q1 * s2.y - q2 * s1.y) * sd + vec3(1e-9, 0.0, 0.0)); cV = normalize((q2 * s1.x - q1 * s2.x) * sd + vec3(0.0, 0.0, 1e-9));
            pR = vSU; pO = vec2(0.0);
          }
          vec3 wp = vRel + uOrigin;
          float cDist = length(cameraPosition - wp);
          float cPx = max(length(dFdx(vRel)), length(dFdy(vRel)));
          float cFm = nz4(wp.xz * 0.09, 53).g;
          vec3 cAlb; float cRough, cAo; vec2 cSl;
          concSurface(vSA, vSB, vSC, pR, pO, vSH, nWf, cUp, cDown, cDist, cPx, cFm, cAlb, cRough, cAo, cSl);
          // (a face seen edge on: its relief laid down, a normal map's bumps there read as scales, not concrete)
          cSl *= mix(0.25, 1.0, smoothstep(0.1, 0.55, abs(dot(nWf, (cameraPosition - wp) / max(cDist, 1e-3)))));
          // (the part's tint: the bridge builder's concrete is 1, its darker parts and steel below it)
          diffuseColor.rgb = cAlb * diffuseColor.rgb * vec3(${(255 / 214).toFixed(4)}, ${(255 / 212).toFixed(4)}, ${(255 / 206).toFixed(4)});
          roughnessFactor = cRough;
          sAO = cAo;
          vec3 nW2 = normalize(nWf + (cU * cSl.x + cV * cSl.y) * 0.9);
          normal = normalize((viewMatrix * vec4(nW2, 0.0)).xyz);
        }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= sAO;
        reflectedLight.indirectSpecular *= mix(1.0, sAO, 0.6);`)
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, '(vRel + uOrigin)'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vRel + uOrigin));`);
  };
  return m;
}
