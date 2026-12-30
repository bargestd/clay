// The shrubs' material (28 Oct 2026; remade 4 Nov 2026 for the thirty kinds of tools/veg/shrubs.mjs, textured from the
// painted atlas of tools/veg/shrubtex.ts; tables src/veg/shrubs.ts). One material draws a kind's near model and its far
// one: on the near rung the level of detail inside the rung is continuous (each leaf, spray or flower has a rank; a
// shrub shows the share its height on screen calls for, the rest shrink onto their attach points, the ones kept widen
// and never go under `clod.z` pixels across); on the far rung the model is drawn whole. Cost (perf-gate):
// `Quality.shrubPx`, `shrubMax`, `shrubFarPx`, `shrubFarMax`.
import * as THREE from 'three';
import { FRAG_FADE, FRAG_HAZE, FRAG_PARS, UNIT, VERT_END, VERT_PARS, lightsWithSunCapture, type U } from './vegetation';
import { SHRUB_BANANA, SHRUB_SCALE, SHRUB_SLOTS } from '../veg/shrubs';


/** the palette as a texture: SHRUB_SLOTS wide, a row a kind and tone, read texel by texel */
export function shrubPaletteTexture(data: Uint8Array): THREE.DataTexture {
  const t = new THREE.DataTexture(data, SHRUB_SLOTS, data.length / 4 / SHRUB_SLOTS, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * The thirty shrubs' material (4 Nov 2026; models tools/veg/shrubs.mjs, atlas tools/veg/shrubtex.ts): every leaf, spray,
 * frond, petal and stem is textured from the painted atlas (`tex.col`: colour, alpha the outline; `tex.nrm`: the painted
 * relief as normal x and y, gloss, and the tint flag in alpha), two-sided. The outline is cut where alpha falls under a
 * half, with alpha raised as the mip shrinks so a far leaf keeps its coverage. Petals and bracts (tint flag) take the
 * tone's flower colour (palette slot 4) at their painted shading; leaves take the tone's leaf tint (slot 0). Exposure
 * (deep in the crown, near the ground) darkens; sprays (volume > 0.4) keep their outward normal on both faces, so a
 * crown is lit as a mass; leaves are lit as leaves, with the sun through them towards the camera. The near rung's
 * continuous level of detail is the old material's: leaves shrink onto their attach points by rank.
 */
export function shrubMaterial(common: U, clod: THREE.Vector4, pal: THREE.Texture, tex: { col: { value: THREE.Texture }; nrm: { value: THREE.Texture } }, key: string,
  /** 'pre' its depth alone, cut out; 'eq' its colour where that depth stands, no cut-out: a pixel is shaded once, for its front leaf (Quality.vegPrepass 2; the trees' own way, vegetation.ts LeafPass) */ pass: 'one' | 'pre' | 'eq' = 'one'): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
  if (pass === 'pre') mat.colorWrite = false; if (pass === 'eq') { mat.depthFunc = THREE.EqualDepth; mat.depthWrite = false; }
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common, { uShrubClod: { value: clod }, uShrubPal: { value: pal }, tShrC: tex.col, tShrN: tex.nrm });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `${pass === 'one' ? '' : 'invariant gl_Position;\n'}#include <common>${VERT_PARS}
      attribute vec4 aLeaf; attribute vec3 aCard; attribute float aRank; attribute vec2 aUv; attribute float aVol;
      uniform vec4 uShrubClod;
      flat varying int vShrRow; flat varying float vShrLayer; varying vec2 vShrUv; varying vec3 vShr; varying float vShrVol;`)
      .replace('#include <beginnormal_vertex>', `vegInstance();
      #include <beginnormal_vertex>
      objectNormal = vegTurn(objectNormal);`)
      .replace('#include <begin_vertex>', `
      vec3 vgp = position * ${UNIT}, cc = aCard * ${UNIT};
      bool shrNear = aInst.w < 4.0 && aRank >= 0.0;
      float k = 1.0, keep = 1.0;
      if (shrNear) {
        keep = clamp(vgPx * uShrubClod.x, uShrubClod.y, 1.0);
        k = 1.0 - smoothstep(keep - 0.03, keep + 0.03, aRank * (1.0 / 32767.0));
      }
      if (k <= 0.0 || vgGone) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vShrUv = vec2(aUv.x * (1.0 / 65535.0), aUv.y * (1.0 / 4096.0));
      vShrLayer = floor(aLeaf.w * 255.0 + 0.5);
      vShr = aLeaf.xyz; vShrVol = aVol;
      vShrRow = max(vgKind, 0) * 8 + int(vgTone + 0.5);
      if (shrNear) {
        // (the leaves kept widen as others go, and none goes under clod.z pixels across)
        float mpp = uShrubH[max(vgKind, 0)] * vgS / max(vgPx, 1.0);
        float hw = length(vgp - cc) * vgScale.x;
        float wide = max(mix(1.0, inversesqrt(keep), 0.6), uShrubClod.z * mpp / max(2.0 * hw, 1e-3));
        vgp = cc + (vgp - cc) * (k * min(wide, 4.0));
      }
      // leaves flutter, more towards their tips; the plant bends with the wind, more the higher
      float lh = fract(sin(dot(cc, vec3(12.9898, 78.233, 45.164))) * 43758.5453), t = uVegLod.z;
      if (aRank >= 0.0) vgp += vec3(sin(t * 5.1 + lh * 40.0), 0.5 * cos(t * 4.3 + lh * 31.0), sin(t * 4.6 + lh * 23.0)) * (0.012 * uVegLod.w * aLeaf.z);
      // (the plant bends as one, its top moving a share of its height: 3.5 %, a banana's stiff pseudostem 2 % and
      // slower. Until 11 Dec 2026 the bend went as the model's height squared with the height in its phase: a tall
      // banana swung metres in an S up its stem, Kobina's "wavy dance")
      float ph = vgSeed * 6.2831853 + aInst.x * 0.13 + aInst.z * 0.17;
      bool shrBan = vgKind == ${SHRUB_BANANA};
      float hm = uShrubH[max(vgKind, 0)] / ${SHRUB_SCALE.toFixed(3)}, yn = clamp(vgp.y / max(hm, 0.05), 0.0, 1.2);
      float fq = shrBan ? 0.8 : 1.6;
      vgp.xz += vec2(sin(t * fq + ph), cos(t * fq * 0.83 + ph)) * ((shrBan ? 0.02 : 0.035) * uVegLod.w * yn * yn * hm);
      vec3 transformed = vegPlace(vgp);`)
      .replace('#include <project_vertex>', VERT_END);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_PARS}
      uniform sampler2D uShrubPal; uniform vec2 uVegSeason; uniform float uVegSky;
      uniform highp sampler2DArray tShrC; uniform highp sampler2DArray tShrN;
      flat varying int vShrRow; flat varying float vShrLayer; varying vec2 vShrUv; varying vec3 vShr; varying float vShrVol;
      vec3 shrC(int slot) { vec3 c = texelFetch(uShrubPal, ivec2(slot, vShrRow), 0).rgb; return c * c; }
      float shrRough = 0.6; float shrThin = 1.0; vec4 shrN = vec4(0.5, 0.5, 0.5, 1.0);`)
      .replace('#include <clipping_planes_fragment>', `${pass === 'eq' ? '' : FRAG_FADE}
        vec3 shrUvl = vec3(vShrUv, vShrLayer);
        vec4 shrCol = texture(tShrC, shrUvl);
        ${pass === 'eq' ? '' : `{
          // the outline: alpha raised with the mip level, so far leaves keep their coverage
          vec2 tp = vShrUv * float(textureSize(tShrC, 0).x);
          float lod = max(0.0, 0.5 * log2(max(dot(dFdx(tp), dFdx(tp)), dot(dFdy(tp), dFdy(tp)))));
          if (shrCol.a * (1.0 + 0.3 * lod) < 0.5) discard;
        }`}${pass === 'pre' ? ' gl_FragColor = vec4(0.0); return;' : ''}
        shrN = texture(tShrN, shrUvl);`)
      .replace('#include <map_fragment>', `
        {
          vec3 c = shrCol.rgb;
          float tint = step(shrN.a, 0.75);
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          // a petal or bract: the tone's colour at the painted shading; a leaf: the tone's own tint
          c = tint > 0.5 ? shrC(4) * min(l * 1.45, 1.25) : c * shrC(0) * 1.6;
          // the harmattan's dust, leaf to leaf, deep in the crown, the underside paler
          float ll = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(c, mix(c, vec3(ll), 0.25) * vec3(1.22, 1.02, 0.84), uVegSeason.x * 0.7 * (1.0 - tint));
          c *= 0.88 + 0.24 * vShr.y;
          c *= mix(0.3, 1.0, vShr.x);
          if (!gl_FrontFacing && vShrVol < 0.4) c = mix(c, vec3(ll) * vec3(0.95, 1.08, 0.9), 0.2) * 1.05;
          diffuseColor.rgb *= c;
          shrRough = mix(0.92, 0.3, shrN.b);
          shrThin = tint > 0.5 ? 0.8 : 1.0;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = shrRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // a spray is lit as part of the crown's mass on both faces; a leaf as a leaf
        if (vShrVol > 0.4 && !gl_FrontFacing) normal = -normal;
        { // the painted relief, in the derivative tangent frame (no tangent attribute)
          vec3 mapN = vec3(shrN.xy * 2.0 - 1.0, 1.0); mapN.xy *= vShrVol > 0.4 ? 0.6 : 1.0;
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vShrUv), st1 = dFdy(vShrUv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 Tt = q1p * st0.x + q0p * st1.x, Bt = q1p * st0.y + q0p * st1.y;
          float det = max(dot(Tt, Tt), dot(Bt, Bt));
          float sc = det == 0.0 ? 0.0 : inversesqrt(det);
          normal = normalize(Tt * (mapN.x * sc) + Bt * (mapN.y * sc) + normal * mapN.z);
        }`)
      .replace('#include <lights_fragment_begin>', lightsWithSunCapture())
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          // sun through the leaves towards the camera, and onto their shaded faces
          vec3 V = normalize(vViewPosition);
          float thr = pow(clamp(dot(-V, leafSunDir), 0.0, 1.0), 3.0);
          float back = clamp(dot(-normal, leafSunDir), 0.0, 1.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * leafSun * RECIPROCAL_PI * clamp(vShr.x, 0.0, 1.0) * shrThin * (thr * 1.5 + back * 0.45);
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.1, 0.09, 0.05) * clamp(vShr.x, 0.0, 1.0) * uVegSky;')
      .replace('#include <fog_fragment>', FRAG_HAZE);
  };
  mat.customProgramCacheKey = () => `veg-shrub-${pass}`;
  mat.name = key;
  return mat;
}
