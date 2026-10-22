// The street lights' and signals' program (src/render/kit/poles.ts): the props kit's material (material.ts: painted steel
// and the rest from the kit's texture arrays, the city's street light at night) with their lenses lit. A lens carries its
// kind in its vertices' metal byte (poles.ts LENS); every instance carries one vec4, `aInst`:
//   a street light's: its lamps' colour (linear rgb, sodium orange or LED white), dark by day, lit at night;
//   a signal head's: its approach's timing on the signals' clock (cycle, when its green begins, the green's length), and
//   the lit lens chosen in the vertex shader as src/traffic/signalHeads.ts does, so it can never disagree with
//   Signals.state() and the vehicles.
// One program for every pole, arm, lamp and head on High and Ultra; a few instructions a vertex, none more a pixel than
// the kit's own but for the lenses' branch.
import * as THREE from 'three';
import type { SharedUniforms } from '../materials';
import { kitMaterial } from './material';

/** the signals' clock and amber (seconds), shared by every street material */
export const sigClock = { uSigTime: { value: 0 }, uAmber: { value: 3 } };

/** the lamp colours (linear, before intensity): sodium orange as the default, LED white */
export const LAMP = { orange: [1.0, 0.5, 0.16], white: [0.86, 0.92, 1.0] } as const;

export function streetMaterial(shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = kitMaterial(shared, THREE.FrontSide);
  const kit = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (sh, r) => {
    kit(sh, r);
    Object.assign(sh.uniforms, sigClock);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec4 aInst;
        uniform float uSigTime;
        uniform float uAmber;
        varying vec4 vLens;        // rgb: a lamp's colour or a lit signal's; w: 0 not a lens, 1 a dark signal lens, 2 a lit one, 3 a lamp`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vLens = vec4(0.0);
        if (aKit.z > 249.5) {
          if (aKit.z < 250.5) vLens = vec4(aInst.rgb, 3.0);
          else {
            float p = mod(uSigTime - aInst.y, max(aInst.x, 1.0));      // seconds into this head's green
            float lit = aKit.z < 251.5 ? step(aInst.z + uAmber, p) : aKit.z < 252.5 ? step(aInst.z, p) * step(p, aInst.z + uAmber) : step(p, aInst.z);
            vLens = vec4(aKit.z < 251.5 ? vec3(1.0, 0.025, 0.01) : aKit.z < 252.5 ? vec3(1.0, 0.42, 0.0) : vec3(0.02, 1.0, 0.5), 1.0 + lit);
          }
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vLens;')
      .replace('float roughnessFactor = clamp(kO.g, 0.04, 1.0);', 'float roughnessFactor = vLens.w > 0.5 ? 0.14 : clamp(kO.g, 0.04, 1.0);')
      .replace('float metalnessFactor = vKit.z * (1.0 - kPaint);', 'float metalnessFactor = vLens.w > 0.5 ? 0.0 : vKit.z * (1.0 - kPaint);')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        if (vLens.w > 2.5) {
          // a street lamp: a pale frosted lens by day, its colour at night (bloom makes the glare)
          totalEmissiveRadiance += vLens.rgb * uNight * 4.5;
          diffuseColor.rgb = mix(diffuseColor.rgb, vLens.rgb * 0.6, uNight);
        } else if (vLens.w > 1.5) {
          // a lit signal outshines the day, in its own colour
          totalEmissiveRadiance += vLens.rgb * (2.2 + uNight * 0.8);
          diffuseColor.rgb = vLens.rgb * 0.25;
        } else if (vLens.w > 0.5) {
          diffuseColor.rgb *= 0.35;                                       // a dark one is nearly black glass
        }`);
  };
  m.customProgramCacheKey = () => 'propskit-street';
  return m;
}
