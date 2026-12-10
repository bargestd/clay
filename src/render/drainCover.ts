// Covered drains' tops (Quality.drainCover, High and Ultra, with the concrete library; Kobina, 10 Dec 2026: "some parts
// are fully covered and some with slabs ... a flat sheet of triangle and get the brushed texture and the separations
// and depth at the top with PBR textures and ... parallax occlusion mapping"). One sheet over the channel (src/gen/
// roads.ts coveredDrain: CoverMesh), its concrete the library's precast at the drains' age (src/gen/drainLook.ts), and:
//   slab sections: precast slabs the drain's own length (0.5 to 0.75 m), the joints between them, lifting slots in each
//     (two small, or one long drainage slot across, the drain's own), each slab a little lighter or darker and tilted
//     its own way, its edges worn round;
//   cast sections: the cover cast over the channel and brushed across with a broom (fine grooves, a little wavy, in
//     strokes), saw cuts every 3 m or so, its long edges tooled round.
// The joints, slots and cuts have depth: the view ray is followed down into each (parallax occlusion, exactly: the holes
// are boxes, so where it meets a side or goes through is worked out, not stepped), and what it meets is drawn: the hole's
// side, darker the deeper; under a joint at the sheet's edge, the wall the slab bears on; anywhere else under a slab,
// the dark of the channel, which reflects nothing. Where a joint is under a pixel, its share of the pixel darkens the
// slab instead (box-filtered, so it neither shimmers nor vanishes far off).
//
// Vertex format: position; aCv (slabs along the drain from its start, metres across from its centre line, its left +);
// aCp (u8 x 4: section, src/gen/roads.ts COVER; slab length, cm; the drain's number; the channel's half-width, cm).
import * as THREE from 'three';
import { ANTI_TILE_GLSL } from './antiTile';
import { FADE_GLSL, fadeUniform } from './fade';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms, wetPatch } from './materials';
import { NOISE_CELLS } from './wearNoise';
import type { RoadUniforms } from './roadMaterial';
import { CONC_GLSL } from '../surface/glsl';
import { concUniforms } from '../surface/library';
import { LOOK_BYTES, packConcrete } from '../surface/look';
import { DRAIN_AGE, DRAIN_AGE_SPREAD, DRAIN_TONE, DRAIN_TONE_SPREAD, drainLookAt } from '../gen/drainLook';

/** the drains' look at their middle age and tone, as the shader's three vec4s (each drain's own drawn about it) */
function lookVecs(): THREE.Vector4[] {
  const b = packConcrete(drainLookAt(DRAIN_AGE, DRAIN_TONE), new Uint8Array(LOOK_BYTES));
  return [0, 4, 8].map((i) => new THREE.Vector4(b[i], b[i + 1], b[i + 2], b[i + 3]));
}

const COVER_GLSL = /* glsl */ `
  // the share of [x - w/2, x + w/2] inside pulses of width d centred on the multiples of s
  float dcPulseF(float y, float s, float d) { return floor(y / s) * d + min(fract(y / s) * s, d); }
  float dcPulse(float x, float s, float d, float w) {
    w = max(w, 1e-5);
    float y = x + d * 0.5;
    return (dcPulseF(y + w * 0.5, s, d) - dcPulseF(y - w * 0.5, s, d)) / w;
  }
  // where the view ray, met at the top at p (m: along the slab from its start, across from the centre line), goes in a
  // hole (u0, u1, v0, v1: a box, deep D): t the distance across to the side it meets (or to depth D), the side's normal
  // on the sheet (u, v), the depth it meets it at
  float dcTrace(vec2 p, vec3 r, vec4 box, float D, out vec2 side) {
    float tu = r.x > 0.0 ? (box.y - p.x) / r.x : r.x < 0.0 ? (box.x - p.x) / r.x : 1e9;
    float tv = r.y > 0.0 ? (box.w - p.y) / r.y : r.y < 0.0 ? (box.z - p.y) / r.y : 1e9;
    float t = min(tu, tv);
    side = tu < tv ? vec2(-sign(r.x), 0.0) : vec2(0.0, -sign(r.y));
    return t * max(-r.z, 1e-4);
  }`;

/** `u`: the roads' uniforms (their floating origin and their noise texture are this program's too) */
export function createDrainCoverMaterial(u: RoadUniforms, shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.86, metalness: 0 });
  m.customProgramCacheKey = () => 'drain-cover';
  const uLook = { value: lookVecs() };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, concUniforms, { uOrigin: u.uOrigin, uWearNoise: u.uWearNoise, uFade: fadeUniform, uNight: shared.uNight, uHaze: shared.uHaze, uLook },
      streetLightUniforms(shared));
    wetPatch(sh, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec2 aCv; attribute vec4 aCp;
        varying vec2 vCv; flat varying vec4 vCp; varying vec3 vRel;
        uniform vec3 uOrigin;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vCv = aCv; vCp = aCp;
        vRel = (modelMatrix * vec4(transformed, 1.0)).xyz - uOrigin;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform mediump sampler2DArray uCA; uniform mediump sampler2DArray uCN; uniform mediump sampler2DArray uCO;
        uniform vec4 uCMean[5];
        uniform sampler2D uWearNoise;
        uniform vec3 uOrigin;
        uniform float uNight;
        uniform vec4 uLook[3];
        ${HAZE_PARS}
        varying vec2 vCv; flat varying vec4 vCp; varying vec3 vRel;
        float sAO = 1.0;
        vec4 nz4(vec2 p, int salt){ return textureLod(uWearNoise, (p + vec2(float(salt) * 7.31, float(salt) * 3.17)) * ${(1 / NOISE_CELLS).toFixed(6)}, 0.0); }
        ${ANTI_TILE_GLSL}
        ${FADE_GLSL}
        #define CDBG 0
        ${CONC_GLSL}
        ${COVER_GLSL}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 wp = vRel + uOrigin;
          float ls = max(vCp.y, 30.0) * 0.01, hwc = max(vCp.w, 10.0) * 0.01;
          int seed = int(vCp.z + 0.5);
          // the sheet's frame from the screen: along the drain, across it (its left), up; metres on it
          vec2 um = vec2(vCv.x * ls, vCv.y);
          vec3 qx = dFdx(vRel), qy = dFdy(vRel); vec2 ux = dFdx(um), uy = dFdy(um);
          float det = ux.x * uy.y - ux.y * uy.x;
          vec3 Tn = abs(det) > 1e-14 ? normalize((qx * uy.y - qy * ux.y) / det) : vec3(1.0, 0.0, 0.0);
          vec3 Bn = abs(det) > 1e-14 ? normalize((qy * ux.x - qx * uy.x) / det) : vec3(0.0, 0.0, -1.0);
          vec3 Nn = normalize(cross(Tn, Bn));
          if (Nn.y < 0.0) Nn = -Nn;
          vec3 toC = cameraPosition - wp;
          float cDist = length(toC);
          vec3 R = -toC / max(cDist, 1e-4);
          vec3 r = vec3(dot(R, Tn), dot(R, Bn), dot(R, Nn));
          float fwU = max(fwidth(um.x), 1e-5), fwV = max(fwidth(um.y), 1e-5);

          // the library's precast at this drain's age and tone, as a top
          vec4 la = uLook[0], lb = uLook[1], lc = uLook[2];
          float dh = concH(ivec2(seed, 7), 3), dt = concH(ivec2(seed, 7), 5);
          la.y = clamp(la.y + (dh * 2.0 - 1.0) * ${(DRAIN_AGE_SPREAD * 255).toFixed(2)}, 0.0, 255.0);
          // (a top in the sun: the drains' own tone, lighter for their walls in the channel's shade, taken back)
          la.w = clamp(la.w + (dt * 2.0 - 1.0) * ${(DRAIN_TONE_SPREAD * 127).toFixed(2)} - ${(DRAIN_TONE * 127).toFixed(2)}, 0.0, 255.0);
          vec3 cU = vec3(1.0, 0.0, 0.0), cV = vec3(0.0, 0.0, -1.0);
          vec2 pR = vec2(vRel.x, -vRel.z), pO = vec2(uOrigin.x, -uOrigin.z);
          float cPx = max(length(qx), length(qy));
          float cFm = nz4(wp.xz * 0.09, 53).g;
          vec3 alb; float rough, ao; vec2 sl;
          concSurface(la, lb, lc, pR, pO, vec2(0.07, 0.0), vec3(0.0, 1.0, 0.0), true, false, cDist, cPx, cFm, alb, rough, ao, sl);
          vec3 nW = normalize(vec3(0.0, 1.0, 0.0) + (cU * sl.x + cV * sl.y) * 0.9);
          nW = normalize(Nn + (nW - vec3(0.0, 1.0, 0.0)));

          int si = int(floor(vCv.x));
          float fu = fract(vCv.x) * ls, v = um.y, av = abs(v), sgn = v >= 0.0 ? 1.0 : -1.0;
          float spec = 1.0;
          bool isCast = vCp.x > 0.5 && vCp.x < 1.5, inset = vCp.x > 1.5;
          // ---- the holes: which one the pixel is over (none: hz = 0), how wide it is across its short way (hd) and
          // that way's footprint (hf), for its level of detail
          vec4 box = vec4(0.0); float D = 0.0; bool through = false; float hz = 0.0, hd = 1.0, hf = fwU;
          float gw = 0.0;
          // far off (each feature as its share of the pixel, box-filtered: they fade by size, never vanish at a line):
          // the joints, the slots, the gaps beside an inset slab, each with its level of detail
          float covJ = 0.0, covS = 0.0, covG = 0.0, nJ = 1.0, nS = 1.0, nG = 1.0;
          // the rim of the hole nearest (its distance outside it, m, and the way into it on the sheet), for the worn arris
          float rimD = 1.0; vec2 rimG = vec2(0.0);
          bool wallTop = false;
          if (inset) {
            // slabs laid between the channel's walls (Kobina's picture, 10 Dec 2026): each bears on a rebate in the walls'
            // tops, its own gap to them (5 to 13 mm, laid by hand), the walls' tops showing either side; hairline joints
            // across, and at each joint a slot, half of it in each slab's end
            float Ew = hwc + 0.04;
            float gsd = mix(0.005, 0.013, concH(ivec2(si, seed), v >= 0.0 ? 16 : 17)), Es = Ew - gsd;
            gw = mix(0.004, 0.009, concH(ivec2(seed, 3), 21));
            float sw = mix(0.017, 0.024, concH(ivec2(seed, 3), 23)), sv = (hwc + 0.02) * mix(0.52, 0.64, concH(ivec2(seed, 3), 24));
            float hg0 = gw * (0.35 + 0.35 * concH(ivec2(si, seed), 15)), hg1 = gw * (0.35 + 0.35 * concH(ivec2(si + 1, seed), 15));
            bool atStart = fu < ls * 0.5;
            float jc = atStart ? 0.0 : ls, hgj = atStart ? hg0 : hg1, ju = fu - jc;
            D = 0.1; through = true;
            // (far: the joints across the slabs, the slots, the gaps; each by its own width)
            float fv = fwV * 0.5;
            covJ = dcPulse(fu, ls, gw, fwU) * clamp((min(v + fv, Es) - max(v - fv, -Es)) / fwV, 0.0, 1.0);
            covS = dcPulse(fu, ls, 2.0 * sw, fwU) * clamp((min(v + fv, sv) - max(v - fv, -sv)) / fwV, 0.0, 1.0) * 0.9;
            covG = clamp((min(v + fv, Ew) - max(v - fv, Es)) / fwV, 0.0, 1.0) + clamp((min(v + fv, -Es) - max(v - fv, -Ew)) / fwV, 0.0, 1.0);
            nJ = 1.0 - smoothstep(gw * 0.4, gw * 1.3, fwU); nS = 1.0 - smoothstep(sw * 0.8, sw * 2.6, fwU); nG = 1.0 - smoothstep(gsd * 0.4, gsd * 1.3, fwV);
            if (av > Ew) {
              // the wall's top, cast in place: a tone of its own, its arris to the gap worn, its outer edge tooled round
              wallTop = true;
              alb *= 0.88 + 0.08 * concH(ivec2(int(floor(um.x / 1.7)), seed), 19);
              rimD = av - Ew; rimG = vec2(0.0, -sgn);
              float e = hwc + 0.12 - av;
              if (e < 0.025) { float k = 1.0 - e / 0.025; nW = normalize(nW + Bn * sgn * k * k * 0.7); }
            } else if (av > Es) {
              box = sgn > 0.0 ? vec4(-1e3, 1e3, Es, Ew) : vec4(-1e3, 1e3, -Ew, -Es); hz = 1.0; hd = gsd; hf = fwV;
            } else {
              // a slab: its own tone and tilt
              float sh1 = concH(ivec2(si, seed), 11), sh2 = concH(ivec2(si, seed), 12), sh3 = concH(ivec2(si, seed), 13);
              alb *= 0.93 + 0.14 * sh1;
              nW = normalize(nW + Tn * (sh2 - 0.5) * 0.035 + Bn * (sh3 - 0.5) * 0.025);
              // the slot over the joint: a rectangle rounded at its ends (half in this slab), and the joint
              float rr = sw * 0.85;
              vec2 q = vec2(abs(ju), av) - vec2(sw, sv) + rr;
              float sdS = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rr, sdJ = abs(ju) - hgj;
              if (sdS < 0.0) { box = vec4(jc - sw, jc + sw, -sv, sv); hz = 1.0; hd = 2.0 * sw; }
              else if (sdJ < 0.0) { box = vec4(jc - hgj, jc + hgj, -Es, Es); hz = 1.0; hd = 2.0 * hgj; }
              // the nearest rim, and the way into it
              vec2 gq = q.x > 0.0 && q.y > 0.0 ? normalize(q) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
              if (sdS < sdJ) { rimD = sdS; rimG = -vec2(sign(ju) * gq.x, sgn * gq.y); } else { rimD = sdJ; rimG = vec2(-sign(ju), 0.0); }
              // and the slab's long edge, worn round to its gap
              if (Es - av < rimD) { rimD = Es - av; rimG = vec2(0.0, sgn); }
            }
          } else if (!isCast) {
            // slabs over the walls: each its own tone and tilt; the joint at each end; its slots
            float sh1 = concH(ivec2(si, seed), 11), sh2 = concH(ivec2(si, seed), 12), sh3 = concH(ivec2(si, seed), 13);
            alb *= 0.93 + 0.14 * sh1;
            nW = normalize(nW + Tn * (sh2 - 0.5) * 0.035 + Bn * (sh3 - 0.5) * 0.025);
            // (each joint its own width, about the drain's: the slabs laid by hand)
            gw = mix(0.012, 0.022, concH(ivec2(seed, 3), 21));
            float hg0 = gw * (0.35 + 0.35 * concH(ivec2(si, seed), 15)), hg1 = gw * (0.35 + 0.35 * concH(ivec2(si + 1, seed), 15));
            if (fu < hg0) { box = vec4(-hg0, hg0, -1e3, 1e3); hz = 1.0; hd = 2.0 * hg0; }
            else if (fu > ls - hg1) { box = vec4(ls - hg1, ls + hg1, -1e3, 1e3); hz = 1.0; hd = 2.0 * hg1; }
            D = 0.12; through = true;
            covJ = dcPulse(fu, ls, gw, fwU); nJ = 1.0 - smoothstep(gw * 0.4, gw * 1.3, fwU);
            rimD = min(fu - hg0, ls - hg1 - fu); rimG = vec2(fu < ls * 0.5 ? -1.0 : 1.0, 0.0);
            // lifting slots: two short ones, or one long drainage slot across the middle (the drain's own)
            float su = 0.022, fv = fwV * 0.5;
            bool slotted = concH(ivec2(si, seed), 14) > 0.08, two = concH(ivec2(seed, 5), 22) < 0.7;
            float svs = two ? 0.055 : hwc * 0.42, vc = two ? hwc * 0.5 : 0.0;
            if (slotted) {
              float cu = dcPulse(fu - ls * 0.5, ls, 2.0 * su, fwU);
              covS = cu * (clamp((min(v + fv, vc + svs) - max(v - fv, vc - svs)) / fwV, 0.0, 1.0) + (two ? clamp((min(v + fv, -vc + svs) - max(v - fv, -vc - svs)) / fwV, 0.0, 1.0) : 0.0));
              nS = 1.0 - smoothstep(su * 0.8, su * 2.6, fwU);
              float c = two ? sign(v) * vc : 0.0;
              vec2 q = vec2(abs(fu - ls * 0.5) - su, abs(v - c) - svs);
              float sdS = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
              if (hz < 0.5 && sdS < 0.0) { box = vec4(ls * 0.5 - su, ls * 0.5 + su, c - svs, c + svs); hz = 1.0; hd = 2.0 * su; }
              if (sdS < rimD) { rimD = sdS; vec2 gq = q.x > 0.0 && q.y > 0.0 ? normalize(q) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0)); rimG = -vec2(sign(fu - ls * 0.5) * gq.x, sign(v - c) * gq.y); }
            }
          } else {
            // cast and brushed: the broom's grooves across it, a little wavy, in strokes; saw cuts every 3 m or so
            // (a broom drawn across in strokes a broom wide: each stroke its own bristle spacing and pressure, the grooves
            // broken and of uneven depth along their length, two spacings over each other so no comb of even lines shows)
            float stroke = floor(um.x / 0.32), hs = concH(ivec2(int(stroke), seed), 31);
            float ph = um.x + 0.004 * sin(v * 2.3 + float(seed)) + 0.0025 * sin(v * 7.9 + stroke * 1.7);
            float sp = 0.0055 + 0.0045 * concH(ivec2(int(stroke), seed), 33), sp2 = sp * 2.618;
            float gph = fract(ph / sp), gph2 = fract((ph + 0.0013 * sin(v * 13.0)) / sp2);
            vec4 bn = nz4(vec2(um.x * 55.0, v * 1.7), 71);
            float str = (0.35 + 0.65 * hs) * (0.25 + 0.95 * bn.r);
            float gA = (1.0 - smoothstep(sp * 0.35, sp * 1.1, fwU)) * str, gA2 = (1.0 - smoothstep(sp2 * 0.35, sp2 * 1.1, fwU)) * (0.2 + 0.9 * bn.g);
            float slope = cos(gph * 6.2831853) * 0.28 * gA + cos(gph2 * 6.2831853) * 0.22 * gA2;
            nW = normalize(nW + Tn * slope);
            alb *= 1.0 - 0.045 * gA * (0.5 + 0.5 * sin(gph * 6.2831853)) - 0.035 * gA2 * (0.5 + 0.5 * sin(gph2 * 6.2831853)) - 0.04 * (concH(ivec2(int(stroke), seed), 32) - 0.5);
            int every = max(3, int(floor(3.0 / ls + 0.5)));
            gw = 0.005;
            float hg = gw * 0.5;
            if (fu < hg && si - every * (si / every) == 0) { box = vec4(-hg, hg, -1e3, 1e3); hz = 1.0; hd = gw; }
            else if (fu > ls - hg && (si + 1) - every * ((si + 1) / every) == 0) { box = vec4(ls - hg, ls + hg, -1e3, 1e3); hz = 1.0; hd = gw; }
            D = 0.03; through = false;
            covJ = dcPulse(vCv.x * ls, ls * float(every), gw, fwU); nJ = 1.0 - smoothstep(gw * 0.4, gw * 1.3, fwU);
            // its long edges tooled round
            float e = hwc + ${(0.12).toFixed(2)} - abs(v);
            if (e < 0.025) { float k = 1.0 - e / 0.025; nW = normalize(nW + Bn * sign(v) * k * k * 0.7); }
          }
          // ---- a hole's rim: its arris worn round and lighter where it is knocked, chipped back here and there in small
          // spalls (darker, steep), close up only (they are millimetres)
          if (!isCast && hz < 0.5 && rimD < 0.012) {
            float rd = 1.0 - smoothstep(0.003, 0.012, max(fwU, fwV));
            float ch = nz4(vec2(um.x, v) * 41.0 + float(seed), 77).r, ch2 = nz4(vec2(um.x, v) * 113.0, 78).g;
            float spall = step(rimD, (ch - 0.42) * 0.016 + (ch2 - 0.5) * 0.004);
            float k = 1.0 - rimD / 0.012;
            vec3 into = Tn * rimG.x + Bn * rimG.y;
            nW = normalize(nW + into * (k * k * 0.9 + spall * 0.9) * rd);
            alb *= mix(1.0, (1.0 + 0.07 * k) * (1.0 - 0.45 * spall), rd);
            ao *= 1.0 - 0.35 * spall * rd;
          }
          // ---- the red earth the rain and the feet bring onto it: in broad patches, more toward its long edges and
          // drifted into the joints', slots' and cuts' mouths
          {
            float W = hwc + 0.12, ed = 1.0 - smoothstep(0.0, 0.14, W - abs(v));
            float jd = !isCast && !wallTop ? 1.0 - smoothstep(0.0, 0.03, inset ? max(rimD, 0.0) : min(fu, ls - fu)) : 0.0;
            float pch = smoothstep(0.35, 0.8, nz4(wp.xz * 0.7, 61).r);
            float dust = clamp(0.1 + 0.3 * pch + 0.4 * ed + 0.35 * jd, 0.0, 0.75);
            float lum = dot(alb, vec3(0.3, 0.59, 0.11));
            alb = mix(alb, vec3(0.36, 0.2, 0.12) * (0.7 + 0.6 * lum), dust * 0.55);
            rough = mix(rough, 0.95, dust * 0.5);
          }
          // ---- followed into the hole it is over: its side, the wall the slab bears on, or the dark under it
          float near = 1.0 - smoothstep(hd * 0.4, hd * 1.3, hf);
          if (hz > 0.5 && near > 0.0) {
            vec2 side; float d = dcTrace(vec2(fu, v), r, box, D, side);
            vec3 hA; vec3 hN; float hR = 0.95, hAo;
            if (d < D) {
              // (its side: rough, cast against a mould; lit only near its top, the sky and the sun shut out a few
              // millimetres down a slot this narrow, so it falls dark fast: its albedo carries the shade, as the sun's
              // light is not shadowed in it otherwise)
              float sn = nz4(vec2(um.x + v, d) * 37.0, 79).r;
              hN = normalize(Tn * side.x + Bn * side.y + Nn * 0.35); hAo = (0.06 + 0.5 * exp(-d / 0.011)) * (0.85 + 0.3 * sn); hA = alb * hAo;
            } else {
              // under the slab: where it bears on the channel's wall (a joint at the sheet's edge), that wall's top;
              // else the channel, dark (a cast cover's saw cut: its own floor)
              float vD = v + r.y * (D / max(-r.z, 1e-4));
              if (!through || abs(vD) > hwc) { hN = Nn; hAo = through ? 0.22 : 0.3; hA = alb * hAo; }
              else { hN = Nn; hAo = 0.05; hA = vec3(0.012, 0.011, 0.01); hR = 1.0; }
            }
            alb = mix(alb, hA, near); nW = normalize(mix(nW, hN, near)); rough = mix(rough, hR, near); ao = mix(ao, ao * hAo, near);
            spec = 1.0 - near * smoothstep(0.0, 0.08, d);
          }
          // ---- far off, each feature's share of the pixel darkens it (what its trace no longer draws)
          {
            float c = clamp((1.0 - nJ) * covJ + (1.0 - nS) * covS + (1.0 - nG) * covG * 0.7, 0.0, 1.0);
            alb *= 1.0 - c * 0.88; spec *= 1.0 - c * 0.8; ao *= 1.0 - c * 0.5;
          }
          diffuseColor.rgb = alb;
          roughnessFactor = rough;
          sAO = ao;
          accraSpec = spec;
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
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
