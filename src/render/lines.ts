// The drains and hedges drawn in the editor, in the game (src/gen/lines.ts builds them chunk by chunk in the generation
// workers): a streamed layer of its own with a site for every chunk of the grid, so a line drawn anywhere is built when
// the camera comes near it; a chunk with none answers empty. Its meshes: the drains' surfaces (one draw a chunk), their
// openings (the stencil mask the city's open drains use, so the terrain is cut over them: one draw a chunk of a few
// triangles, no colour) and the hedges (one draw a chunk). Two programs, compiled while the city loads.
// The look is the shaders', from the surface coordinates the generator gives (along the line, across the section):
//   drains   concrete with stains, rain streaks down the walls, a damp band and algae low down, joints every 1 m
//            (precast U sections), 2 m (V), 3 m (sloped panels) or 4 m (upright walls); flat stones pitched in mortar
//            (each stone its own colour, the mortar dark, a relief); water that flows along the drain, a sky sheen at a
//            grazing look, and rubbish drifting on it; covered drains' slabs, their joints and a grate every third
//   hedges   leaf clusters and leaves from noise, a relief from them (screen-space bump), the gaps dark, the foot in
//            shade, new growth lighter on a clipped top, the flowers of the plants that have them
// Quality.drains and Quality.hedges (m): within that distance of the camera; 0: none drawn, nothing built.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { Frame } from '../geo/frame';
import type { DrainMesh } from '../gen/drains';
import type { HedgeMesh } from '../gen/hedges';
import type { MaskMesh } from '../gen/roads';
import type { LinesChunk, LinesData } from '../gen/lines';
import { HEDGE_PLANTS, type DrainLine } from '../data/worldEdits';
import { LANDMARKS } from '../hero/landmarks.gen';
import type { Attached, Cell, LayerSpec } from '../stream/streaming';
import type { GenChunkResult } from '../workers/protocol';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, wetPatch, type SharedUniforms } from './materials';
import { warmPrograms } from './warm';
import { cardBytes, cardGeometry, type HedgeLeafMaterials } from './hedgeLeaves';
import { concBytes, concGeometry, coverBytes, coverGeometry } from '../stream/layers';
import { ANTI_TILE_GLSL, AT_CELL } from './antiTile';
import { FADE_GLSL, fadeUniform } from './fade';
import type { HeroStone } from './heroMaterial';
import { MORTAR_TILE, STONE_GLSL, STONE_KINDS, STONE_LAYER } from '../surface/stone';

/** render order: the drains with the opaque detail, their openings with the city's (after it, before the terrain) */
const ORDER = { detail: 0, mask: 5 } as const;

const NOISE = /* glsl */ `
  float lnH(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
  float lnN(vec2 p) { vec2 i = floor(p), f = fract(p), s = f * f * (3.0 - 2.0 * f);
    return mix(mix(lnH(i), lnH(i + vec2(1.0, 0.0)), s.x), mix(lnH(i + vec2(0.0, 1.0)), lnH(i + vec2(1.0, 1.0)), s.x), s.y); }
  // cells of p: the distance to the nearest cell's point, and that cell's own number (0..1)
  vec2 lnCell(vec2 p) {
    vec2 ip = floor(p), fp = fract(p);
    float d1 = 8.0, id = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j)), o = vec2(lnH(ip + g), lnH(ip + g + 17.3));
      float d = length(g + o - fp);
      if (d < d1) { d1 = d; id = lnH(ip + g + 5.7); }
    }
    return vec2(d1, id);
  }
  // a relief of height h (m) on the surface, from its screen-space slopes (three's perturbNormalArb)
  vec3 lnBump(vec3 p, vec3 n, float h) {
    vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1);
    vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    return normalize(abs(det) * n - g);
  }`;

/** the common part of every one of these materials: haze, rain, the street lights at night (`vertMain` runs after
 *  `begin_vertex` and may move `transformed`; the haze takes it after) */
export function lineCommon(sh: THREE.WebGLProgramParametersWithUniforms, shared: SharedUniforms, vertPars: string, vertMain: string, fragPars: string): void {
  Object.assign(sh.uniforms, { uNight: shared.uNight, uHaze: shared.uHaze, uClock: shared.uGrass }, streetLightUniforms(shared));
  wetPatch(sh, shared);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vHazeW;\n${vertPars}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertMain}\nvHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vHazeW;\nuniform float uNight;\nuniform vec4 uClock;\n${HAZE_PARS}\n${STREETLIGHT_GLSL}\n${NOISE}\n${fragPars}`)
    .replace('#include <fog_fragment>', HAZE_FOG)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vHazeW));`);
}

/** the drains' material: every surface of every drain, told apart by the surface number the generator gives */
export function createDrainMaterial(shared: SharedUniforms, stone?: HeroStone): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9, metalness: 0 });
  // the pitched stone drain from scans (src/surface/stone.ts, Quality.stone): the same chunk and arrays as the roads'
  // and the landmarks'; off, the procedural stones below
  const st = stone && stone.opt[0] > 0 ? stone : undefined;
  if (st) m.defines = { STONE: 1, ST_RELIEF: st.opt[1], ST_METHOD: st.opt[2] };
  m.customProgramCacheKey = () => 'lines-drain' + (st ? `-st${st.opt[1]}.${st.opt[2]}` : '');
  m.onBeforeCompile = (sh) => {
    lineCommon(sh, shared,
      'attribute vec2 aUv;\nattribute vec4 aSurf;\nvarying vec2 vLUv;\nflat varying float vSurf;\nvarying float vDepth;\nflat varying float vLitter;\nflat varying float vK;',
      'vLUv = aUv; vSurf = aSurf.x * 255.0; vDepth = aSurf.y; vLitter = aSurf.z; vK = aSurf.w * 255.0;',
      'varying vec2 vLUv;\nflat varying float vSurf;\nvarying float vDepth;\nflat varying float vLitter;\nflat varying float vK;' + (st ? `
      uniform sampler2DArray uStA; uniform sampler2DArray uStN; uniform float uStTex;
      ${ANTI_TILE_GLSL}
      ${FADE_GLSL}
      #define ST_N uStN
      ${STONE_GLSL}` : ''));
    if (st) Object.assign(sh.uniforms, { uStA: st.uA, uStN: st.uN, uStTex: st.uTex, uFade: fadeUniform });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float hB = 0.0, rough = 0.92, sheen = 0.0;
        {
          vec2 q = vec2(mod(vLUv.x, 512.0), vLUv.y);
          float fw = fwidth(vLUv.x) + fwidth(vLUv.y);              // metres a pixel, about
          int s = int(vSurf + 0.5);
          vec3 alb;
          if (s == 2) {
            // water: silty and grey-brown, ripples drifting down the drain; it takes the sky's colour more the flatter
            // it is seen (below, with the normal)
            vec2 f = q * vec2(0.9, 1.7) - vec2(uClock.x * 0.32, 0.0);
            float r = lnN(f * 2.0) * 0.6 + lnN(f * 5.3 + 7.1) * 0.4;
            alb = vec3(0.075, 0.068, 0.048) * (0.8 + 0.4 * lnN(q * 0.21));
            rough = 0.08; sheen = 1.0;
            hB = r * 0.012 * (1.0 - smoothstep(0.05, 0.3, fw));
            if (vLitter > 0.0) {
              // rubbish: bottles, bags, foam boxes and wrappers in rafts, most along the walls, drifting slower than the
              // ripples
              float hw = max(0.2, vK * 0.1), edgeK = smoothstep(0.45, 0.95, abs(vLUv.y) / hw);
              float raft = smoothstep(0.42, 0.7, lnN(q * vec2(0.09, 0.4) + 2.3 - vec2(uClock.x * 0.02, 0.0)) + 0.25 * edgeK);
              vec2 lq = (q - vec2(uClock.x * 0.12, 0.0)) * 2.4, cell = floor(lq), fr = fract(lq) - 0.5;
              if (lnH(cell + 3.7) < vLitter * raft * 1.4) {
                vec2 c = vec2(lnH(cell + 1.3), lnH(cell + 5.9)) - 0.5;
                float rr = 0.14 + 0.26 * lnH(cell + 9.1), ang = lnH(cell + 4.4) * 6.283;
                vec2 d2 = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * (fr - c * 0.3);
                float dd = length(d2 * vec2(1.0, 1.0 + 2.0 * lnH(cell + 2.2)));
                float mk = 1.0 - smoothstep(rr - fw * 2.6, rr, dd), pick = lnH(cell + 11.3);
                vec3 lc = pick < 0.3 ? vec3(0.7, 0.7, 0.66) : pick < 0.42 ? vec3(0.05, 0.14, 0.4) : pick < 0.52 ? vec3(0.42, 0.05, 0.03)
                  : pick < 0.62 ? vec3(0.04, 0.2, 0.08) : pick < 0.8 ? vec3(0.025) : pick < 0.9 ? vec3(0.6, 0.6, 0.62) : vec3(0.5, 0.38, 0.05);
                alb = mix(alb, lc * (0.75 + 0.5 * lnN(lq * 3.1)), mk); rough = mix(rough, 0.6, mk); sheen *= 1.0 - mk; hB += mk * 0.015;
              }
            }
          } else if (s == 1) {
            #ifdef STONE
            // (the stones from scans: drawn in the normal step, which has the face's frame; the channel's darkening
            // below kept as a factor on them)
            alb = vec3(1.0); rough = 0.85;
            #else
            // flat stones pitched in mortar: each stone its own colour (white, pink, grey, buff), the mortar dark
            vec2 p = q / 0.26, ip = floor(p), fp = fract(p), id = ip;
            float d1 = 8.0, d2 = 8.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 g = vec2(float(i), float(j)), o = vec2(lnH(ip + g), lnH(ip + g + 17.3)) * 0.8 + 0.1;
              float d = length(g + o - fp);
              if (d < d1) { d2 = d1; d1 = d; id = ip + g; } else if (d < d2) d2 = d;
            }
            float px = fw / 0.26, edge = d2 - d1;
            float mortar = 1.0 - smoothstep(0.05, 0.07 + px * 1.5, edge), pick = lnH(id + 4.1);
            vec3 sc = pick < 0.38 ? vec3(0.6, 0.58, 0.53) : pick < 0.58 ? vec3(0.55, 0.36, 0.3) : pick < 0.78 ? vec3(0.45, 0.44, 0.41) : vec3(0.52, 0.43, 0.32);
            sc *= 0.78 + 0.4 * lnH(id + 8.8);
            float far = smoothstep(0.25, 0.6, px);
            alb = mix(mix(sc, vec3(0.2, 0.185, 0.16), mortar), vec3(0.42, 0.38, 0.33), far);
            hB = (1.0 - mortar) * 0.025 * min(edge * 4.0, 1.0) * (1.0 - far);
            rough = 0.85;
            #endif
          } else {
            // concrete: walls and floors, the copings and edge beams a little cleaner, slabs
            vec3 base = s == 3 ? vec3(0.4, 0.385, 0.35) : s == 4 ? vec3(0.42, 0.405, 0.37) : vec3(0.33, 0.315, 0.29);
            float st = lnN(q * vec2(0.35, 0.8)) * 0.6 + lnN(q * 2.1 + 3.3) * 0.4;
            alb = base * (0.76 + 0.36 * st);
            // rain's streaks down the walls
            if (s == 0) alb *= 1.0 - 0.24 * smoothstep(0.6, 0.9, lnN(vec2(q.x * 2.6, q.y * 0.12) + 9.0)) * lnN(vec2(q.x * 0.15, 3.0)) * (1.0 - smoothstep(0.85, 1.0, vDepth));
            float fade = 1.0 - smoothstep(0.03, 0.09, fw);
            if (vK > 0.5 && s == 0) {
              // the joints between precast sections or cast panels
              float J = vK * 0.1, dj = abs(fract(vLUv.x / J + 0.5) - 0.5) * J;
              alb *= 1.0 - 0.3 * (1.0 - smoothstep(0.005, 0.005 + fw * 1.2, dj)) * fade;
            }
            if (s == 3) {
              // slabs a metre long, a grate in every third
              float dj = abs(fract(vLUv.x + 0.5) - 0.5);
              alb *= 1.0 - 0.65 * (1.0 - smoothstep(0.01, 0.01 + fw * 1.2, dj)) * fade;
              float slab = floor(vLUv.x) - 3.0 * floor(vLUv.x / 3.0), fu = fract(vLUv.x);
              if (slab > 0.5 && slab < 1.5 && abs(fu - 0.5) < 0.18 && abs(vLUv.y) < vK * 0.0055) {
                alb = mix(vec3(0.012), vec3(0.08, 0.075, 0.07), step(0.5, fract(vLUv.y / 0.045)) * fade);
                rough = 0.6;
              }
            }
            hB = st * 0.005;
          }
          if (s != 2) {
            // down in the channel: darker the deeper and the narrower (vLitter: how shut in it is), damp near the floor,
            // green with algae at the bottom (clamped: under MSAA a pixel on the wall's top edge is shaded just above
            // it, where vDepth is a little below 0, and the root of that drew as black dashes along the coping)
            float dep = clamp(vDepth, 0.0, 1.0);
            alb *= mix(1.0, mix(0.62, 0.16, vLitter), sqrt(dep));
            float damp = smoothstep(0.7, 1.0, dep);
            alb = mix(alb, alb * vec3(0.42, 0.52, 0.32), damp * 0.85);
            rough = mix(rough, 0.55, damp);
          }
          diffuseColor.rgb = alb;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n        roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        normal = lnBump(-vViewPosition, normal, hB);
        #ifdef STONE
        if (int(vSurf + 0.5) == 1) {
          // the face's frame from how vLUv (metres along and across) runs over the screen, as the landmarks' stones
          vec3 sP0 = dFdx(-vViewPosition), sP1 = dFdy(-vViewPosition);
          vec2 sU0 = dFdx(vLUv), sU1 = dFdy(vLUv), sq = vec2(mod(vLUv.x, 512.0), vLUv.y);
          vec3 c1 = cross(sP1, normal), c0 = cross(normal, sP0);
          vec3 sT = c1 * sU0.x + c0 * sU1.x, sB = c1 * sU0.y + c0 * sU1.y;
          sT *= inversesqrt(max(dot(sT, sT), 1e-24));
          sB *= inversesqrt(max(dot(sB, sB), 1e-24));
          vec3 sV = normalize(vViewPosition);
          vec3 sVt = vec3(dot(sV, sT), dot(sV, sB), dot(sV, normal));
          float sDist = length(vViewPosition), sM = lnN(vHazeW.xz * 0.09);
          float sPxM = max(length(sU0), length(sU1));
          float stNear = fadeK(uFade[FADE_STONE], sDist, sM) * (1.0 - smoothstep(0.08, 0.15, sPxM)) * uStTex;
          float stRel = fadeK(uFade[FADE_STONE_RELIEF], sDist, sM);
          vec3 mK = vec3(1.0);
          if (stNear > 0.0) {
            AtS ma = atAt(atHex(sq / ${(MORTAR_TILE * AT_CELL).toFixed(3)}), sq / ${MORTAR_TILE.toFixed(1)}, vec2(0.0), true);
            vec3 mMean = textureLod(uStA, vec3(0.5, 0.5, ${STONE_LAYER.mortar}.0), 16.0).rgb, mSc;
            AT_ALBM(mSc, ma, uStA, ${STONE_LAYER.mortar}.0, sU0 / ${MORTAR_TILE.toFixed(1)}, sU1 / ${MORTAR_TILE.toFixed(1)}, mMean);
            mK = mSc / max(mMean, vec3(0.02));
          }
          StOut so = stoneSurface(${drainStSurf()}, sq, sU0, sU1, sVt, vec3(0.0, 0.0, 1.0), stNear, stRel, mK);
          diffuseColor.rgb *= so.col;
          roughnessFactor *= so.rough / 0.85;
          normal = normalize(sT * so.tn.x + sB * so.tn.y + normal * so.tn.z);
        }
        #endif
        #ifdef USE_FOG
        if (sheen > 0.0) {
          // the sky in the water: the haze's colour at the horizon, bluer looking down (Schlick's Fresnel)
          float cv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), fr = 0.02 + 0.98 * pow(1.0 - cv, 5.0);
          totalEmissiveRadiance += mix(fogColor, fogColor * vec3(0.55, 0.7, 1.0), cv) * sheen * (0.12 + 0.75 * fr) * (1.0 - uNight);
        }
        #endif`);
  };
  return m;
}

/** the drain's pitching: the banks' kind (src/surface/stone.ts) */
function drainStSurf(): string {
  const k = STONE_KINDS.pitch, f = (v: number) => v.toFixed(3);
  return `StSurf(${f(k.kind)}, ${f(k.shape)}, ${f(k.size)}, ${f(k.depth)}, ${f(k.joint)}, ${f(k.mortar)}, ${f(k.round)})`;
}

const lin = (hex: number) => { const c = new THREE.Color().setHex(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

/** the hedges' material: every plant's, by the plant number the generator gives */
export function createHedgeMaterial(shared: SharedUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  m.customProgramCacheKey = () => 'lines-hedge';
  const P = HEDGE_PLANTS;
  const plants = /* glsl */ `
    const vec3 H_LEAF[${P.length}] = vec3[](${P.map((p) => lin(p.leaf)).join(', ')});
    const vec3 H_DARK[${P.length}] = vec3[](${P.map((p) => lin(p.dark)).join(', ')});
    const vec3 H_FLOWER[${P.length}] = vec3[](${P.map((p) => lin(p.flower ?? 0)).join(', ')});`;
  m.onBeforeCompile = (sh) => {
    lineCommon(sh, shared,
      'attribute vec2 aUv;\nattribute vec4 aHedge;\nvarying vec2 vLUv;\nflat varying vec3 vPlant;\nvarying float vHf;\nvarying float vNy;',
      'vLUv = aUv; vPlant = aHedge.xyz * vec3(255.0, 1.0, 1.0); vHf = aHedge.w; vNy = normal.y;',
      `varying vec2 vLUv;\nflat varying vec3 vPlant;\nvarying float vHf;\nvarying float vNy;\n${plants}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float hB = 0.0;
        {
          int pi = min(int(vPlant.x + 0.5), ${P.length - 1});
          float flowers = vPlant.y, trim = vPlant.z;
          vec2 q = vec2(mod(vLUv.x, 512.0), vLUv.y);
          float fw = fwidth(vLUv.x) + fwidth(vLUv.y);
          // leaves (cells about 7 cm, each its own shade, bright at its middle, dark where they overlap) on clusters
          // (value noise, 25 cm), both turned off the surface's axes so no grid shows; the leaves fade into the
          // clusters before they could shimmer
          float k2 = 1.0 - smoothstep(0.035, 0.11, fw);
          const mat2 R = mat2(0.8, 0.6, -0.6, 0.8);
          float n1 = lnN(R * q * 4.0);
          vec2 lc = k2 > 0.0 ? lnCell(R * R * q * 13.0 + n1 * 0.7) : vec2(0.4, 0.5);
          float leaf = mix(0.55, 1.0 - smoothstep(0.08, 0.78, lc.x), k2), tone = mix(0.5, lc.y, k2);
          float fill = n1 * 0.5 + leaf * 0.33 + tone * 0.17;
          vec3 c = mix(H_DARK[pi], H_LEAF[pi], smoothstep(0.24, 0.8, fill));
          // a croton's leaves are splashed red and yellow
          if (pi == 6) c = mix(c, vec3(0.5, 0.06, 0.02), step(0.62, tone) * smoothstep(0.45, 0.6, lnN(q * 3.0 + 9.0)) * 0.8);
          // new growth on a clipped top, lighter and yellower
          c = mix(c, H_LEAF[pi] * vec3(1.18, 1.22, 0.75) + vec3(0.02, 0.03, 0.0), smoothstep(0.55, 0.9, vNy) * trim * 0.45 * tone);
          // the foot in shade, its stems showing through
          c *= mix(0.4, 1.0, smoothstep(0.0, 0.45, vHf));
          if (flowers > 0.0 && dot(H_FLOWER[pi], vec3(1.0)) > 0.0) {
            // bougainvillea's bracts in masses over the top; ixora's and hibiscus's heads, croton's yellow, in spots;
            // within them leaf by leaf, so they are speckled, not painted on
            bool masses = pi == 3;
            float fl = masses ? lnN(R * q * 1.8 + 31.0) * 0.7 + n1 * 0.3 : lnN(R * q * 5.0 + 31.0) * 0.75 + n1 * 0.25;
            float th = 1.0 - flowers * (masses ? 0.6 : 0.4);
            float mk = smoothstep(th, th + 0.06 + fw * 0.5, fl) * smoothstep(0.25, 0.6, vHf) * mix(1.0, step(masses ? 0.22 : 0.45, lc.y), k2);
            c = mix(c, H_FLOWER[pi] * (0.7 + 0.5 * tone) * (0.75 + 0.35 * leaf), mk);
          }
          diffuseColor.rgb = c;
          hB = fill * 0.06 * (1.0 - smoothstep(0.08, 0.3, fw));
        }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n        normal = lnBump(-vViewPosition, normal, hB);');
  };
  return m;
}

// ------------------------------------------------------------------ the layer

function drainGeometry(m: DrainMesh, bufs: THREE.BufferAttribute[]): THREE.BufferGeometry {
  return geometry(bufs, m.indices, m.bounds, [['position', m.positions, 3, false], ['aUv', m.uvs, 2, false], ['aSurf', m.surf, 4, true]]);
}
function hedgeGeometry(m: HedgeMesh, bufs: THREE.BufferAttribute[]): THREE.BufferGeometry {
  return geometry(bufs, m.indices, m.bounds, [['position', m.positions, 3, false], ['normal', m.normals, 3, true], ['aUv', m.uvs, 2, false], ['aHedge', m.attrs, 4, true]]);
}
function maskGeometry(m: MaskMesh, bufs: THREE.BufferAttribute[]): THREE.BufferGeometry {
  return geometry(bufs, m.indices, m.bounds, [['position', m.positions, 3, false]]);
}
function geometry(bufs: THREE.BufferAttribute[], indices: Uint16Array | Uint32Array, b: Float32Array, attrs: [string, THREE.TypedArray, number, boolean][]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, array, size, norm] of attrs) { const a = new THREE.BufferAttribute(array, size, norm); g.setAttribute(name, a); bufs.push(a); }
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}
const bytesOf = (l: LinesChunk | null | undefined): number => {
  if (!l) return 0;
  let n = 0;
  if (l.drains) n += l.drains.positions.byteLength + l.drains.uvs.byteLength + l.drains.surf.byteLength + l.drains.indices.byteLength;
  if (l.mask) n += l.mask.positions.byteLength + l.mask.indices.byteLength;
  n += concBytes(l.conc) + coverBytes(l.cover);
  if (l.hedges) n += l.hedges.positions.byteLength + l.hedges.normals.byteLength + l.hedges.uvs.byteLength + l.hedges.attrs.byteLength + l.hedges.indices.byteLength + cardBytes(l.hedges.cards);
  return n;
};
function named<T extends THREE.Object3D>(o: T, name: string, order: number): T {
  o.name = name;
  o.renderOrder = order;
  o.matrixAutoUpdate = false;
  return o;
}

/** `hedge`: the hedges' noise shader; `leaves`: their leaf materials (src/render/hedgeLeaves.ts: the trees' atlas, once
 *  it is in), null where the trees' cards are off */
export interface LineMaterials { drain: THREE.Material; hedge: THREE.Material; mask: THREE.Material; leaves: HedgeLeafMaterials | null;
  /** the concrete library's program and the covered drains' traced top (High and Ultra: src/gen/drainConc.ts; warmed
   *  by the roads' layers, whose they are) */
  conc?: THREE.Material | null; cover?: THREE.Material | null }

/**
 * The streamed layer of the drains and hedges: a site for every chunk of the grid (`ci` the site's index, `cj` the
 * chunk's key for the worker), wanted within the farther of the two distances (less from high up), each chunk's drains
 * and hedges shown within their own (checked with every streaming update, a few times a second).
 */
export function linesLayer(q: Quality, frame: Frame, mats: LineMaterials, scene: THREE.Scene, drains: readonly DrainLine[] = []): LayerSpec {
  // (a chunk that holds a storm drain stands its site out by the storm drains' extra range: it is wanted, and its drains
  // shown, that much farther; Quality.stormDrains)
  const grow = q.drains > 0 ? Math.max(0, q.stormDrains - q.drains) : 0;
  const far = new Set<number>();
  if (grow > 0) for (const l of drains) {
    if (l.kind !== 'storm' || l.hidden) continue;
    for (let i = 0; i + 1 < l.pts.length; i++) {
      const [ax, ay] = l.pts[i], [bx, by] = l.pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 50) + 1;
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n;
        far.add(Math.floor((x - frame.detail[0]) / frame.chunk) * 4096 + Math.floor((y - frame.detail[1]) / frame.chunk));
      }
    }
  }
  const sites: Cell[] = [];
  for (let cj = 0; cj < frame.chunksY; cj++) for (let ci = 0; ci < frame.chunksX; ci++) {
    const [x0, y0, x1, y1] = frame.chunkBounds(ci, cj), g = far.has(ci * 4096 + cj) ? grow : 0;
    sites.push({ ci: sites.length, cj: ci * 4096 + cj, key: ci * 4096 + cj, x0: x0 - g, y0: y0 - g, x1: x1 + g, y1: y1 + g, file: 'lines', roadFile: null, wallFile: null,
      affinity: (cj >> 2) * 64 + (ci >> 2), dist: Infinity });
  }
  const R = Math.max(q.drains, q.hedges);
  // the programs, used while the city loads (one of each vertex layout, under the real meshes' names)
  const z = new Uint16Array([0, 1, 2]), zb = new Float32Array(6);
  const warmed = R > 0 ? warmPrograms(scene, [
    named(new THREE.Mesh(drainGeometry({ positions: new Float32Array(9), uvs: new Float32Array(6), surf: new Uint8Array(12), indices: z, bounds: zb }, []), mats.drain), 'drains_warm', ORDER.detail),
    named(new THREE.Mesh(maskGeometry({ positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]), bounds: zb }, []), mats.mask), 'drainmask_lwarm', ORDER.mask),
    named(new THREE.Mesh(hedgeGeometry({ positions: new Float32Array(9), normals: new Int8Array(9), uvs: new Float32Array(6), attrs: new Uint8Array(12), indices: z, bounds: zb, cards: null }, []), mats.hedge), 'hedges_warm', ORDER.detail),
    ...(mats.leaves ? [
      named(new THREE.Mesh(hedgeGeometry({ positions: new Float32Array(9), normals: new Int8Array(9), uvs: new Float32Array(6), attrs: new Uint8Array(12), indices: z, bounds: zb, cards: null }, []), mats.leaves.core), 'hedges_lwarm', ORDER.detail),
      named(new THREE.Mesh(cardGeometry({ centre: new Float32Array(3), facing: new Int8Array(4), prm: new Uint8Array(4), vary: new Uint8Array(4), count: 1, bounds: zb }, []), mats.leaves.cards), 'hedgecards_warm', ORDER.detail),
    ] : []),
  ]) : () => true;
  const leaves = mats.leaves;
  /** the hedges' look now: their leaves once the trees' atlas is in */
  let leafy = false;
  const made = new WeakMap<GenChunkResult, { objects: THREE.Object3D[]; bufs: THREE.BufferAttribute[] }>();
  /** what is shown, by site: its rectangle, and its drains (with their opening), hedges and the hedges' cards */
  const shown = new Map<number, { c: Cell; drains: THREE.Object3D[]; hedges: THREE.Mesh[]; cards: THREE.Object3D[] }>();
  const build = (c: Cell, r: GenChunkResult) => {
    const l = r.lines, objects: THREE.Object3D[] = [], bufs: THREE.BufferAttribute[] = [];
    const k = c.cj, ci = k >> 12, cj = k & 4095;
    if (l?.drains) objects.push(named(new THREE.Mesh(drainGeometry(l.drains, bufs), mats.drain), `drains_${ci}_${cj}`, ORDER.detail));
    if (l?.mask) objects.push(named(new THREE.Mesh(maskGeometry(l.mask, bufs), mats.mask), `drainmask_l_${ci}_${cj}`, ORDER.mask));
    // (their concrete in the library's look, a covered one's top traced: shown and hidden with the drains)
    if (l?.conc && mats.conc) objects.push(named(new THREE.Mesh(concGeometry(l.conc, bufs), mats.conc), `drainsconc_${ci}_${cj}`, ORDER.detail));
    if (l?.cover && mats.cover) objects.push(named(new THREE.Mesh(coverGeometry(l.cover, bufs), mats.cover), `drainscover_${ci}_${cj}`, ORDER.detail));
    if (l?.hedges) objects.push(named(new THREE.Mesh(hedgeGeometry(l.hedges, bufs), leafy && leaves ? leaves.core : mats.hedge), `hedges_${ci}_${cj}`, ORDER.detail));
    if (l?.hedges?.cards && leaves) objects.push(named(new THREE.Mesh(cardGeometry(l.hedges.cards, bufs), leaves.cards), `hedgecards_${ci}_${cj}`, ORDER.detail));
    return { objects, bufs };
  };
  let cx = 0, cy = 0;
  const near = (c: Cell, d: number) => Math.hypot(Math.max(c.x0 - cx, 0, cx - c.x1), Math.max(c.y0 - cy, 0, cy - c.y1)) <= d;
  return {
    kind: 'lines', memKind: 'lines', bias: 0.6, sites,
    radius: (agl) => (R > 0 ? Math.max(0, R - agl * 0.5) : 0),
    bytes: (r) => bytesOf(r.lines),
    gen: (r) => (r.lines ? { ms: r.lines.genMs, items: r.lines.items } : null),
    stage(c, r) { const b = build(c, r); made.set(r, b); return b.bufs; },
    unstage(_c, r) { made.delete(r); },
    attach(c, r): Attached | null {
      const b = made.get(r) ?? build(c, r);
      made.delete(r);
      if (!b.objects.length) return null;
      const s = { c, drains: b.objects.filter((o) => /^drain/.test(o.name)), hedges: b.objects.filter((o) => o.name.startsWith('hedges_')) as THREE.Mesh[],
        cards: b.objects.filter((o) => o.name.startsWith('hedgecards_')) };
      for (const o of s.drains) o.visible = near(c, q.drains);
      for (const o of s.hedges) { o.visible = near(c, q.hedges); if (leafy && leaves) o.material = leaves.core; }
      for (const o of s.cards) o.visible = leafy && near(c, q.hedgeCards);
      shown.set(c.ci, s);
      let tris = 0;
      for (const o of b.objects) {
        const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry & { instanceCount?: number };
        tris += ((g.index?.count ?? 0) / 3) * (g.instanceCount !== undefined && Number.isFinite(g.instanceCount) ? g.instanceCount : 1);
      }
      return { objects: b.objects, bytes: bytesOf(r.lines), tris, items: r.lines?.items ?? 0 };
    },
    // (a chunk made again shows its new objects before the old go: only its own leave the list)
    detach(c, a) { const s = shown.get(c.ci); if (s && [...s.drains, ...s.hedges, ...s.cards].some((o) => a.objects.includes(o))) shown.delete(c.ci); },
    update(camera) {
      warmed();
      cx = camera.position.x; cy = -camera.position.z;
      // (the trees' atlas came in: the hedges take their leaves)
      const swap = !leafy && !!leaves?.ready;
      if (swap) leafy = true;
      leaves?.update();
      for (const s of shown.values()) {
        const d = near(s.c, q.drains), h = near(s.c, q.hedges), k = leafy && near(s.c, q.hedgeCards);
        for (const o of s.drains) o.visible = d;
        for (const o of s.hedges) { o.visible = h; if (swap && leaves) o.material = leaves.core; }
        for (const o of s.cards) o.visible = k;
      }
    },
  };
}

/** the hand-built landmarks' hedges (their scripts lay them out; tools/hero/landmark_registry.py), drawn with the
 *  editor's where the full models are (High and Ultra: src/main.ts heroMats) */
const LANDMARK_HEDGES = LANDMARKS.flatMap((l) => l.hedges ?? []);

/** the drains and hedges the workers build on this page: the world edits', those this quality draws */
export function linesFor(d: { drains?: LinesData['drains']; hedges?: LinesData['hedges'] }, q: Quality): LinesData {
  const hedges = q.hedges > 0 ? [...(d.hedges ?? []), ...(q.m5 && q.hero ? LANDMARK_HEDGES : [])] : [];
  // (a storm drain's water is the rivers' where Quality.stormRiver has it (src/data/drainRivers.ts): not its own too)
  const drains = q.drains > 0 ? d.drains ?? [] : [], river = q.stormRiver > 0 && q.fountains > 0;
  return { drains: river ? drains.map((l) => (l.kind === 'storm' && (l.water ?? 0) > 0 ? { ...l, water: 0 } : l)) : drains, hedges, cards: q.hedges > 0 && q.hedgeCards > 0 && q.vegCardPx > 0 };
}
